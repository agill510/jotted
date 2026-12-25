import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Studio accounts (Supabase): one sign-in shared by all the studio's apps.
 * Sign-in is a 6-digit code sent by email (no passwords). Each app keeps its whole state
 * as one private row in public.app_state (user_id, app), protected by row-level security.
 * Everything still works signed out; signing in adds cloud backup and sync.
 */
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';
export const HAS_CLOUD = URL_.startsWith('https://') && KEY.length > 20;

export const supabase = HAS_CLOUD
  ? createClient(URL_, KEY, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    })
  : null;

export async function sendCode(email: string, create = true) {
  if (!supabase) throw new Error('Cloud not set up');
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: create } });
  if (error) throw error;
}

/**
 * Sign-up check: does this email already have a studio account (from any of the apps)?
 * It asks for a sign-in code without creating anyone. If the account exists, that code is
 * already on its way, ready for when the person picks "Sign in" on the popup.
 */
export async function emailTaken(email: string): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.auth.signInWithOtp({ email: email.trim().toLowerCase(), options: { shouldCreateUser: false } });
  if (!error) return true;
  if (error.code === 'otp_disabled' || /signups? not allowed|not found/i.test(error.message ?? '')) return false;
  throw error;
}

export async function verifyCode(email: string, code: string): Promise<Session> {
  if (!supabase) throw new Error('Cloud not set up');
  const { data, error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
  if (error || !data.session) throw error ?? new Error('No session');
  return data.session;
}

export async function signOut() {
  await supabase?.auth.signOut();
}

export type Remote<T> = { data: T; updatedAt: string } | null;

/** This user's saved state for one app, or null if they have none yet. */
export async function pull<T>(app: string): Promise<Remote<T>> {
  if (!supabase) return null;
  const { data, error } = await supabase.from('app_state').select('data, updated_at').eq('app', app).maybeSingle();
  if (error) throw error;
  return data ? { data: data.data as T, updatedAt: data.updated_at as string } : null;
}

/** Save this app's whole state for the signed-in user. Returns the server's timestamp. */
export async function push<T>(app: string, state: T): Promise<string> {
  if (!supabase) throw new Error('Cloud not set up');
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Signed out');
  const { data, error } = await supabase
    .from('app_state')
    .upsert({ user_id: u.user.id, app, data: state }, { onConflict: 'user_id,app' })
    .select('updated_at')
    .single();
  if (error) throw error;
  return data.updated_at as string;
}

/** Deletes the account and all its data in every studio app (Apple requires this to be in the app). */
export async function deleteAccount() {
  if (!supabase) return;
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut();
}

/**
 * App Review sign-in. Apple's reviewers can't read emailed codes, so this one account (made by hand in
 * Supabase with a password) signs in with a password instead. Every other email still gets a code.
 */
export const REVIEW_EMAIL = (process.env.EXPO_PUBLIC_REVIEW_EMAIL ?? '').toLowerCase();
export const isReviewEmail = (email: string) => !!REVIEW_EMAIL && email.trim().toLowerCase() === REVIEW_EMAIL;

export async function signInWithPassword(email: string, password: string): Promise<Session> {
  if (!supabase) throw new Error('Cloud not set up');
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error || !data.session) throw error ?? new Error('No session');
  return data.session;
}

/**
 * The iPhone and Android apps can be used without an account (App Store guideline 5.1.1): "Skip for now"
 * keeps everything on the phone, and signing in later on the You tab adds backup and sync.
 * The web apps still ask for an account first.
 */
export const CAN_SKIP = Platform.OS !== 'web';
const GUEST_KEY = 'studio-guest';

/** Whether this phone chose "Skip for now" (null while it's being read). */
export function useGuest(): [boolean | null, (on: boolean) => void] {
  const [guest, setGuest] = useState<boolean | null>(CAN_SKIP ? null : false);
  useEffect(() => {
    if (!CAN_SKIP) return;
    AsyncStorage.getItem(GUEST_KEY).then((v) => setGuest(v === '1'), () => setGuest(false));
  }, []);
  const set = useCallback((on: boolean) => {
    setGuest(on);
    if (on) AsyncStorage.setItem(GUEST_KEY, '1').catch(() => {});
    else AsyncStorage.removeItem(GUEST_KEY).catch(() => {});
  }, []);
  return [guest, set];
}
