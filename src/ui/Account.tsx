import { useState } from 'react';
import { ActivityIndicator, StyleSheet, TextInput, View } from 'react-native';

import { emailTaken, HAS_CLOUD, isReviewEmail, sendCode, signInWithPassword, verifyCode } from '../lib/cloud';
import type { Cloud } from '../lib/sync';
import { Btn, Card, Confirm, T } from './kit';
import { F, R, S, useC } from './theme';

const ago = (iso: string | null) => {
  if (!iso) return null;
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

/** Email → 6-digit code sign-in. Used on the You tab and from signup ("I already have an account"). */
export function SignInForm({ onDone, compact, mode = 'signin', email0, onTaken }: { onDone?: () => void; compact?: boolean; mode?: 'signup' | 'signin'; email0?: string | null; onTaken?: (email: string) => void }) {
  const c = useC();
  const input = [st.input, { backgroundColor: c.glass, color: c.text }];
  const [email, setEmail] = useState(email0 ?? '');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>(email0 ? 'code' : 'email');
  // The App Review account types a password where everyone else types the emailed code.
  const [pw, setPw] = useState(false);
  const [taken, setTaken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const okEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const send = async () => {
    if (isReviewEmail(email)) {
      setPw(true);
      setStep('code');
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      // Sign up with an email that already has an account: offer Sign in instead (its code is already sent).
      if (mode === 'signup' && (await emailTaken(email))) return setTaken(true);
      await sendCode(email, mode === 'signup');
      setStep('code');
    } catch (e) {
      const m = (e as Error).message ?? '';
      setErr(/signups? not allowed|not found/i.test(m) ? 'No account with that email yet. Sign up instead.' : m.includes('rate') ? 'Too many codes asked for. Wait a minute and try again.' : 'Couldn’t send the code. Check the email and your connection.');
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setBusy(true);
    setErr(null);
    try {
      await (pw ? signInWithPassword(email, code) : verifyCode(email, code));
      onDone?.();
    } catch {
      setErr(pw ? 'That password didn’t work.' : 'That code didn’t work. Check it, or ask for a new one.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: S(3) }}>
      {step === 'email' ? (
        <>
          {compact ? null : <T v="label">We’ll email you a 6-digit code. No password needed.</T>}
          <TextInput value={email} onChangeText={setEmail} placeholder="you@email.com" placeholderTextColor={c.faint} style={input} keyboardType="email-address" autoCapitalize="none" autoComplete="email" autoCorrect={false} returnKeyType="send" onSubmitEditing={() => okEmail && send()} />
          <Btn label={busy ? 'Sending…' : mode === 'signup' ? 'Create account' : 'Send code'} icon="mail-outline" onPress={send} disabled={!okEmail || busy} small />
        </>
      ) : (
        <>
          <T v="label">{pw ? `Enter the password for ${email.trim()}.` : `Enter the code we sent to ${email.trim()}.`}</T>
          <TextInput value={code} onChangeText={(t) => setCode(pw ? t : t.replace(/\D/g, '').slice(0, 8))} placeholder={pw ? 'Password' : '123456'} placeholderTextColor={c.faint} style={[input, pw ? null : st.code]} keyboardType={pw ? 'default' : 'number-pad'} secureTextEntry={pw} autoCapitalize="none" autoComplete={pw ? 'current-password' : 'one-time-code'} textContentType={pw ? 'password' : 'oneTimeCode'} returnKeyType="done" onSubmitEditing={() => code.length >= 6 && verify()} />
          <View style={{ flexDirection: 'row', gap: S(2) }}>
            <Btn label="Back" kind="ghost" small onPress={() => { setStep('email'); setCode(''); setErr(null); setPw(false); }} style={{ flex: 1 }} />
            <Btn label={busy ? 'Checking…' : mode === 'signup' ? 'Verify' : 'Sign in'} small onPress={verify} disabled={code.length < 6 || busy} style={{ flex: 2 }} />
          </View>
        </>
      )}
      <Confirm
        open={taken}
        title="Email already in use"
        body={`There’s already an account for ${email.trim()}. Sign in instead, or use a different email.`}
        yes="Sign in"
        no="Use different email"
        stack
        onYes={() => onTaken?.(email.trim())}
        onClose={() => { setTaken(false); setEmail(''); }}
      />
      {err ? <T v="small" color={c.danger}>{err}</T> : null}
    </View>
  );
}

const STATUS: Record<string, string> = { syncing: 'Syncing…', synced: 'Backed up', offline: 'Offline, will sync when you’re back online', conflict: 'Choose which data to keep', off: '' };

/** You tab: sign in to back up and sync, or show the account with its sync state. */
export function AccountCard<T>({ cloud, appName }: { cloud: Cloud<T>; appName: string }) {
  const c = useC();
  const [confirmOut, setConfirmOut] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!HAS_CLOUD) return null;

  if (!cloud.session)
    return (
      <Card style={{ gap: S(3) }}>
        <T v="h3">Back up and sync</T>
        <T v="label">Sign in to keep your {appName} data safe in the cloud and on any phone you sign in on.</T>
        <SignInForm compact />
      </Card>
    );

  return (
    <Card style={{ gap: S(3) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T v="h3">Account</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {cloud.status === 'syncing' ? <ActivityIndicator size="small" color={c.muted} /> : <View style={[st.dot, { backgroundColor: cloud.status === 'synced' ? '#7CF0B5' : cloud.status === 'off' ? c.faint : c.accent }]} />}
          <T v="small">{cloud.status === 'synced' && cloud.lastSynced ? `Backed up ${ago(cloud.lastSynced)}` : STATUS[cloud.status]}</T>
        </View>
      </View>
      <T style={{ fontFamily: F.bodyMed }}>{cloud.email}</T>
      <View style={{ flexDirection: 'row', gap: S(2) }}>
        <Btn label="Sync now" icon="sync-outline" kind="ghost" small onPress={cloud.syncNow} style={{ flex: 1 }} />
        <Btn label="Sign out" icon="log-out-outline" kind="ghost" small onPress={() => setConfirmOut(true)} style={{ flex: 1 }} />
      </View>
      <Btn label="Delete account" kind="quiet" small onPress={() => setConfirmDelete(true)} />
      {err ? <T v="small" color={c.danger}>{err}</T> : null}

      <Confirm open={confirmOut} title="Sign out?" body="Your data stays safe in your account. Sign back in any time to get it." yes="Sign out" onYes={() => cloud.signOut()} onClose={() => setConfirmOut(false)} />
      <Confirm
        open={confirmDelete}
        title="Delete your account?"
        body={`Deletes your account and the cloud copy of your data in every studio app. This can’t be undone.`}
        yes="Delete"
        danger
        onYes={() => cloud.deleteAccount().catch(() => setErr('Couldn’t delete the account. Check your connection and try again.'))}
        onClose={() => setConfirmDelete(false)}
      />
      <Confirm
        open={!!cloud.conflict}
        title="Which data should we keep?"
        body="This phone and your account both have data. Keep the phone’s (it replaces the account copy) or use the account’s (it replaces what’s on this phone)."
        yes="Use account’s"
        no="Keep phone’s"
        onYes={() => cloud.resolve('cloud')}
        onClose={() => cloud.conflict && cloud.resolve('phone')}
      />
    </Card>
  );
}

const st = StyleSheet.create({
  input: { height: 54, borderRadius: R.pill, paddingHorizontal: S(5), fontFamily: F.body, fontSize: 16 },
  code: { letterSpacing: 8, fontSize: 22, textAlign: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
