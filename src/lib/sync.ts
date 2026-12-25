import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { deleteAccount, pull, push, signOut, supabase } from './cloud';

export type SyncStatus = 'off' | 'syncing' | 'synced' | 'offline' | 'conflict';

export type Cloud<T> = {
  session: Session | null;
  /** The saved sign-in has been looked up (always true when cloud is off). */
  checked: boolean;
  /** The first pull for the signed-in user has finished. */
  pulled: boolean;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  email: string | null;
  status: SyncStatus;
  lastSynced: string | null;
  /** Set when this phone and the account both have different data; the person picks one. */
  conflict: { remote: T; updatedAt: string } | null;
  resolve: (keep: 'cloud' | 'phone') => void;
  syncNow: () => void;
};

type Meta = { syncedAt: string | null; dirty: boolean };

/**
 * Keeps one app's state in step with the signed-in account.
 * - Every local change is pushed about 1.5 s later.
 * - On sign-in and whenever the app comes back to the front, the account copy is pulled:
 *   newer account data replaces the phone's unless the phone has unsynced changes, in which case the person chooses.
 */
export function useCloudSync<T>({ app, state, ready, replace, isEmpty, onSignOut }: { app: string; state: T; ready: boolean; replace: (t: T) => void; isEmpty: (t: T) => boolean; onSignOut: () => void }): Cloud<T> {
  const META = `${app}:sync`;
  const [session, setSession] = useState<Session | null>(null);
  // Accounts are required: until the saved session has been looked up the app shows nothing,
  // and until the first pull for this user finishes it doesn't show onboarding.
  const [checked, setChecked] = useState(!supabase);
  const [pulledFor, setPulledFor] = useState<string | null>(null);
  const uidRef = useRef<string | null>(null);
  const [status, setStatus] = useState<SyncStatus>('off');
  const [lastSynced, setLastSynced] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{ remote: T; updatedAt: string } | null>(null);
  const meta = useRef<Meta>({ syncedAt: null, dirty: false });
  const stateRef = useRef(state);
  const applying = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);

  useEffect(() => {
    stateRef.current = state;
  });

  const saveMeta = useCallback(async (m: Partial<Meta>) => {
    meta.current = { ...meta.current, ...m };
    if (meta.current.syncedAt) setLastSynced(meta.current.syncedAt);
    await AsyncStorage.setItem(META, JSON.stringify(meta.current)).catch(() => {});
  }, [META]);

  const doPush = useCallback(async () => {
    if (!supabase) return;
    setStatus('syncing');
    try {
      const at = await push(app, stateRef.current);
      await saveMeta({ syncedAt: at, dirty: false });
      setStatus('synced');
    } catch {
      setStatus('offline');
    }
  }, [app, saveMeta]);

  const apply = useCallback(
    async (remote: T, at: string) => {
      // Nothing changed: don't re-render the whole app with an identical copy.
      if (JSON.stringify(remote) !== JSON.stringify(stateRef.current)) {
        applying.current = true;
        replace(remote);
      }
      await saveMeta({ syncedAt: at, dirty: false });
      setStatus('synced');
    },
    [replace, saveMeta]
  );

  const reconcile = useCallback(async () => {
    if (!supabase) return;
    setStatus('syncing');
    try {
      const remote = await pull<T>(app);
      const local = stateRef.current;
      const m = meta.current;
      if (!remote) return void (await doPush());
      if (isEmpty(local)) return void (await apply(remote.data, remote.updatedAt));
      const remoteNewer = !m.syncedAt || remote.updatedAt > m.syncedAt;
      if (!remoteNewer) return void (m.dirty ? await doPush() : setStatus('synced'));
      if (!m.dirty && m.syncedAt) return void (await apply(remote.data, remote.updatedAt));
      // Both sides changed (or first sign-in with data on both): ask.
      setConflict({ remote: remote.data, updatedAt: remote.updatedAt });
      setStatus('conflict');
    } catch {
      setStatus('offline');
    } finally {
      setPulledFor(uidRef.current);
    }
  }, [app, apply, doPush, isEmpty]);

  // Load sync bookkeeping and follow the sign-in state.
  useEffect(() => {
    if (!supabase || !ready) return;
    let live = true;
    AsyncStorage.getItem(META)
      .then((raw) => {
        if (raw) meta.current = { ...meta.current, ...JSON.parse(raw) };
        if (meta.current.syncedAt) setLastSynced(meta.current.syncedAt);
      })
      .catch(() => {})
      .finally(async () => {
        // Open straight away with the saved sign-in instead of waiting on a token refresh over the
        // network; getSession below corrects it (and signs out) if the saved one is no longer good.
        try {
          const key = (await AsyncStorage.getAllKeys()).find((k) => k.startsWith('sb-') && k.endsWith('-auth-token'));
          const saved = key ? JSON.parse((await AsyncStorage.getItem(key)) ?? 'null') : null;
          if (live && saved?.user?.id && saved?.access_token) {
            setSession(saved as Session);
            setChecked(true);
          }
        } catch {}
        supabase!.auth.getSession().then(({ data }) => {
          if (!live) return;
          setSession(data.session);
          setChecked(true);
        });
      });
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => live && setSession(s));
    return () => {
      live = false;
      sub.subscription.unsubscribe();
    };
  }, [ready, META]);

  const userId = session?.user.id;
  useEffect(() => {
    uidRef.current = userId ?? null;
  });
  useEffect(() => {
    if (!userId) return;
    const t = setTimeout(reconcile, 0);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && reconcile());
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, [userId, reconcile]);

  // Push local changes shortly after they happen.
  useEffect(() => {
    if (!ready) return;
    if (first.current) {
      first.current = false;
      return;
    }
    if (applying.current) {
      applying.current = false;
      return;
    }
    meta.current.dirty = true;
    AsyncStorage.setItem(META, JSON.stringify(meta.current)).catch(() => {});
    if (!userId || conflict) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(doPush, 1500);
  }, [state, ready, userId, conflict, doPush, META]);

  const resolve = useCallback(
    (keep: 'cloud' | 'phone') => {
      const c = conflict;
      setConflict(null);
      if (!c) return;
      if (keep === 'cloud') apply(c.remote, c.updatedAt);
      else doPush();
    },
    [conflict, apply, doPush]
  );

  /** Sign out (or delete the account) and clear this phone, so the next person starts clean. */
  const leave = useCallback(
    async (deleting: boolean) => {
      if (deleting) await deleteAccount();
      else {
        if (meta.current.dirty) await doPush().catch(() => {});
        await signOut();
      }
      await saveMeta({ syncedAt: null, dirty: false });
      applying.current = true;
      onSignOut();
    },
    [doPush, saveMeta, onSignOut]
  );

  return { session, checked, pulled: !!userId && pulledFor === userId, signOut: () => leave(false), deleteAccount: () => leave(true), email: session?.user.email ?? null, status: userId ? status : 'off', lastSynced, conflict, resolve, syncNow: reconcile };
}
