import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';

import { pickPhoto, type PhotoSource } from '../lib/photo';
import { Btn, Glass, Icon, Sheet, T } from './kit';
import { Press as Pressable } from './motion';
import { S, useC } from './theme';

/** Round profile photo, or the first initial on grey when there's none. */
export function Avatar({ photo, name, size = 56 }: { photo?: string | null; name?: string; size?: number }) {
  if (photo) return <Image source={{ uri: photo }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" accessibilityLabel="Profile photo" />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E9E9E7' }}>
      {name?.trim() ? <T v="h2" style={{ fontSize: size * 0.42, lineHeight: size * 0.52 }}>{name.trim()[0].toUpperCase()}</T> : <Icon name="person" size={size * 0.45} />}
    </View>
  );
}

function usePicker(photo: string | null | undefined, onChange: (p: string | null) => void) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const run = async (src: PhotoSource) => {
    setOpen(false);
    setBusy(true);
    try {
      const p = await pickPhoto(src);
      if (p) onChange(p);
    } catch {
      // Picker closed or the image couldn't be read: keep what was there.
    } finally {
      setBusy(false);
    }
  };
  // On the web one file input already offers Photo Library / Take Photo / Choose File on a phone.
  const onPress = () => (Platform.OS === 'web' ? run('library') : setOpen(true));
  const sheet = (
    <Sheet open={open} onClose={() => setOpen(false)}>
      <View style={{ gap: S(2), paddingBottom: S(2) }}>
        <T v="h2" style={{ marginBottom: S(2) }}>Profile photo</T>
        <Btn label="Choose from Photos" icon="images-outline" kind="ghost" onPress={() => run('library')} />
        <Btn label="Take a photo" icon="camera-outline" kind="ghost" onPress={() => run('camera')} />
        <Btn label="Choose from Files" icon="folder-outline" kind="ghost" onPress={() => run('files')} />
        {photo ? <Btn label="Remove photo" icon="trash-outline" kind="danger" onPress={() => { setOpen(false); onChange(null); }} /> : null}
      </View>
    </Sheet>
  );
  return { busy, onPress, sheet };
}

/** Big glass circle for signup: tap to add a profile picture. */
export function PhotoCircle({ photo, onChange, size }: { photo: string | null | undefined; onChange: (p: string | null) => void; size: number }) {
  const c = useC();
  const { busy, onPress, sheet } = usePicker(photo, onChange);
  return (
    <View style={{ width: size, height: size }}>
      <Pressable onPress={onPress} scale={0.95} accessibilityRole="button" accessibilityLabel={photo ? 'Change profile photo' : 'Add a profile photo'}>
        <Glass style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? (
            <ActivityIndicator color={c.text} />
          ) : photo ? (
            <Image source={{ uri: photo }} style={{ width: size - 8, height: size - 8, borderRadius: (size - 8) / 2 }} contentFit="cover" />
          ) : (
            <>
              <Icon name="images-outline" size={Math.round(size * 0.22)} />
              <T v="label" style={{ marginTop: S(2) }}>Add a photo</T>
            </>
          )}
        </Glass>
      </Pressable>
      {sheet}
    </View>
  );
}

/** Tappable avatar for the You tab. */
export function PhotoButton({ photo, name, onChange, size = 88 }: { photo: string | null | undefined; name?: string; onChange: (p: string | null) => void; size?: number }) {
  const c = useC();
  const { busy, onPress, sheet } = usePicker(photo, onChange);
  return (
    <>
      <Pressable onPress={onPress} scale={0.93} accessibilityRole="button" accessibilityLabel="Change profile photo">
        {busy ? <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.text} /></View> : <Avatar photo={photo} name={name} size={size} />}
        <View style={{ position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="camera" size={15} color={c.accentInk} />
        </View>
      </Pressable>
      {sheet}
    </>
  );
}
