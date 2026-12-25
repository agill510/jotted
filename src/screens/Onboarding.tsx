import { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useStore } from '../lib/store';
import { Btn, T } from '../ui/kit';
import { Logo } from '../ui/Logo';
import { Rise } from '../ui/motion';
import { PhotoCircle } from '../ui/PhotoPicker';
import { F, R, S, useC } from '../ui/theme';

export default function Onboarding() {
  const { set } = useStore();
  const c = useC();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [room, setRoom] = useState(0);
  const go = () => set((s) => ({ ...s, onboarded: true, name: name.trim(), photo }));
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[st.wrap, { paddingTop: insets.top + S(10), paddingBottom: insets.bottom + S(6) }]}>
        <Rise style={{ gap: S(5) }}>
          <Logo size={72} />
          <T v="hero">
            Let’s open<Text style={{ color: c.muted }}> a fresh page.</Text>
          </T>
          <T v="label" style={{ fontSize: 16, lineHeight: 22, color: c.muted }}>Add your name and a photo for your profile.</T>
        </Rise>
        <View style={st.middle} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
          {room > 0 ? (
            <Rise i={2} fade>
              <PhotoCircle photo={photo} onChange={setPhoto} size={Math.max(96, Math.min(room - S(10), 200))} />
            </Rise>
          ) : null}
        </View>
        <Rise i={4} style={{ gap: S(3) }}>
          <T v="label" style={{ color: c.muted }}>What should we call you?</T>
          <TextInput value={name} onChangeText={setName} placeholder="Your first name" placeholderTextColor={c.faint} style={[st.input, { backgroundColor: c.glass, color: c.text }]} returnKeyType="go" onSubmitEditing={go} autoCapitalize="words" />
          <Btn label="Start jotting" icon="arrow-forward" onPress={go} />
        </Rise>
      </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  wrap: { flex: 1, paddingHorizontal: S(6) },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  input: { height: 56, borderRadius: R.pill, paddingHorizontal: S(5), fontFamily: F.body, fontSize: 16 },
});
