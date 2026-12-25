import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { Press as Pressable } from './motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CAN_SKIP } from '../lib/cloud';
import { SignInForm } from './Account';
import { T } from './kit';
import { F, S, useC } from './theme';

/** First screen: an account is required on the web; the phone apps can skip it (App Store 5.1.1). Sign up is the default; sign in is the small link underneath. */
export function AuthScreen({ top , onSkip }: { top: ReactNode ; onSkip?: () => void }) {
  const insets = useSafeAreaInsets();
  const c = useC();
  const [mode, setMode] = useState<'signup' | 'signin'>('signup');
  // Set when sign-up finds the email already has an account: Sign in opens on the code step for it.
  const [handoff, setHandoff] = useState<string | null>(null);
  const up = mode === 'signup';
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: S(6), paddingTop: insets.top + S(10), paddingBottom: insets.bottom + S(6), gap: S(8) }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: S(6) }}>{top}</View>
        <View style={{ gap: S(3) }}>
          <T v="h2">{up ? 'Create your account' : 'Welcome back'}</T>
          <SignInForm key={mode} mode={mode} email0={up ? null : handoff} onTaken={(e) => { setHandoff(e); setMode('signin'); }} />
          <Pressable onPress={() => { setHandoff(null); setMode(up ? 'signin' : 'signup'); }} style={{ alignSelf: 'center', padding: S(2) }} accessibilityRole="button">
            <T v="small">
              {up ? 'Already have an account? ' : 'New here? '}
              <T v="small" color={c.text} style={{ fontFamily: F.bodyBold }}>{up ? 'Sign in' : 'Sign up'}</T>
            </T>
          </Pressable>
          {CAN_SKIP && onSkip && up ? (
            <Pressable onPress={onSkip} style={{ alignSelf: 'center', padding: S(2) }} accessibilityRole="button">
              <T v="small">Skip for now</T>
            </Pressable>
          ) : null}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
