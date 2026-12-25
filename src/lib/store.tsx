import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { clearBlobs, delBlob } from './blobs';
import { uid } from './dates';
import { demoState } from './demo';
import { DEMO } from './env';
import { cleanTag, isBlank, purgeOld } from './notes';
import { useCloudSync, type Cloud } from './sync';
import type { Attachment, Note, State } from './types';

const KEY = 'jotted:v1';

const initial: State = { onboarded: false, name: '', notes: [] };

export type NewNote = { tag?: string; checklist?: boolean; attachments?: Attachment[]; title?: string };

const dropFiles = (n?: Note) => n?.attachments?.forEach((a) => 'blob' in a && a.blob && delBlob(a.blob));

type Ctx = {
  state: State;
  ready: boolean;
  set: (fn: (s: State) => State) => void;
  /** Make a new empty note and return its id. */
  create: (opts?: NewNote) => string;
  update: (id: string, patch: Partial<Note>) => void;
  /** Star or hide a note without counting it as an edit. */
  mark: (id: string, patch: Pick<Partial<Note>, 'pinned' | 'hidden'>) => void;
  /** Add attachments to the end of a note. */
  attach: (id: string, a: Attachment[]) => void;
  /** Change one attachment (e.g. tick a memo action). */
  patchAttachment: (id: string, aid: string, patch: Partial<Attachment>) => void;
  /** Remove one attachment and its stored file. */
  detach: (id: string, aid: string) => void;
  /** Move to Recently deleted. */
  remove: (id: string) => void;
  /** Bring back from Recently deleted. */
  restore: (id: string) => void;
  /** Delete for good. */
  purge: (id: string) => void;
  emptyTrash: () => void;
  /** Delete a note that was opened and left empty. */
  dropIfBlank: (id: string) => void;
  reset: () => void;
  cloud: Cloud<State>;
};

const StoreCtx = createContext<Ctx | null>(null);

/** Nothing worth keeping yet: an account's data can replace it without asking. */
const isEmpty = (s: State) => s.notes.filter((n) => !isBlank(n)).length === 0;

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [ready, setReady] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      let loaded: State | null = null;
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) loaded = { ...initial, ...JSON.parse(raw) };
        if (loaded) delete (loaded as { look?: unknown }).look;
      } catch {}
      if (!loaded && DEMO) loaded = { ...initial, ...demoState() };
      if (loaded) setState({ ...loaded, notes: purgeOld(loaded.notes) });
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
    }, 300);
  }, [state, ready]);

  const set = useCallback((fn: (s: State) => State) => setState(fn), []);
  const edit = useCallback((fn: (notes: Note[]) => Note[]) => setState((s) => ({ ...s, notes: fn(s.notes) })), []);

  const create = useCallback(
    (opts?: NewNote) => {
      const now = Date.now();
      const tag = opts?.tag ? cleanTag(opts.tag) : '';
      const note: Note = { id: uid(), title: opts?.title ?? '', body: '', items: opts?.checklist ? [{ id: uid(), text: '', done: false }] : null, tags: tag ? [tag] : [], pinned: false, attachments: opts?.attachments ?? [], createdAt: now, updatedAt: now };
      edit((ns) => [note, ...ns]);
      return note.id;
    },
    [edit]
  );

  const update = useCallback((id: string, patch: Partial<Note>) => edit((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n))), [edit]);
  const remove = useCallback((id: string) => edit((ns) => ns.map((n) => (n.id === id ? { ...n, deletedAt: Date.now(), pinned: false } : n))), [edit]);
  const restore = useCallback((id: string) => edit((ns) => ns.map((n) => (n.id === id ? { ...n, deletedAt: null } : n))), [edit]);
  const mark = useCallback((id: string, patch: Pick<Partial<Note>, 'pinned' | 'hidden'>) => edit((ns) => ns.map((n) => (n.id === id ? { ...n, ...patch } : n))), [edit]);
  const attach = useCallback((id: string, a: Attachment[]) => edit((ns) => ns.map((n) => (n.id === id ? { ...n, attachments: [...(n.attachments ?? []), ...a], updatedAt: Date.now() } : n))), [edit]);
  const patchAttachment = useCallback(
    (id: string, aid: string, patch: Partial<Attachment>) =>
      edit((ns) => ns.map((n) => (n.id === id ? { ...n, attachments: (n.attachments ?? []).map((a) => (a.id === aid ? ({ ...a, ...patch } as Attachment) : a)), updatedAt: Date.now() } : n))),
    [edit]
  );
  const detach = useCallback(
    (id: string, aid: string) =>
      edit((ns) =>
        ns.map((n) => {
          if (n.id !== id) return n;
          const a = n.attachments?.find((x) => x.id === aid);
          if (a && 'blob' in a && a.blob) delBlob(a.blob);
          return { ...n, attachments: (n.attachments ?? []).filter((x) => x.id !== aid), updatedAt: Date.now() };
        })
      ),
    [edit]
  );
  const purge = useCallback((id: string) => edit((ns) => (dropFiles(ns.find((n) => n.id === id)), ns.filter((n) => n.id !== id))), [edit]);
  const emptyTrash = useCallback(() => edit((ns) => (ns.filter((n) => n.deletedAt).forEach(dropFiles), ns.filter((n) => !n.deletedAt))), [edit]);
  const dropIfBlank = useCallback((id: string) => edit((ns) => ns.filter((n) => n.id !== id || !isBlank(n))), [edit]);

  const reset = useCallback(() => {
    if (!DEMO) clearBlobs();
    setState(DEMO ? { ...initial, ...demoState() } : initial);
  }, []);

  useEffect(() => {
    // Web preview: the page around the phone can ask the app to start over.
    if (!DEMO || typeof window === 'undefined') return;
    const onMsg = (e: MessageEvent) => {
      if (e.data === 'jotted:reset') reset();
    };
    window.addEventListener('message', onMsg);
    return () => window.removeEventListener('message', onMsg);
  }, [reset]);

  const replace = useCallback((s: State) => setState({ ...initial, ...s, notes: purgeOld(s.notes ?? []) }), []);
  const cloud = useCloudSync({ app: 'jotted', state, ready, replace, isEmpty, onSignOut: reset });

  return <StoreCtx.Provider value={{ state, ready, set, create, update, mark, attach, patchAttachment, detach, remove, restore, purge, emptyTrash, dropIfBlank, reset, cloud }}>{children}</StoreCtx.Provider>;
}

export const useStore = () => {
  const c = useContext(StoreCtx);
  if (!c) throw new Error('useStore outside StoreProvider');
  return c;
};
