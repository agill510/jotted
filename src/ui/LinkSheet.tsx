import { useState } from 'react';
import { Platform, StyleSheet, TextInput, View } from 'react-native';

import { linkTitle, normalizeUrl } from '../lib/attach';
import { nowMs, uid } from '../lib/dates';
import type { Attachment } from '../lib/types';
import { Btn, Sheet, T } from './kit';
import { C, F, S } from './theme';

type Link = Extract<Attachment, { kind: 'link' }>;

/** Paste a link (and optionally name it). */
export function LinkSheet({ open, onClose, onAdd }: { open: boolean; onClose: () => void; onAdd: (a: Link) => void }) {
  return (
    <Sheet open={open} onClose={onClose}>
      {open ? <Form onClose={onClose} onAdd={onAdd} /> : null}
    </Sheet>
  );
}

function Form({ onClose, onAdd }: { onClose: () => void; onAdd: (a: Link) => void }) {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [err, setErr] = useState(false);
  const ok = normalizeUrl(url);
  const add = () => {
    if (!ok) return setErr(true);
    onAdd({ id: uid(), kind: 'link', createdAt: nowMs(), url: ok, title: title.trim() || linkTitle(ok) });
    onClose();
  };
  const paste = async () => {
    try {
      const t = await navigator.clipboard.readText();
      if (t) setUrl(t.trim());
    } catch {}
  };
  return (
    <View style={{ gap: S(3) }}>
      <T v="h2">
        Save a <T v="h2" color={C.muted}>link</T>
      </T>
      <TextInput value={url} onChangeText={(v) => { setUrl(v); setErr(false); }} placeholder="Paste or type a link" placeholderTextColor={C.faint} style={st.input} autoFocus autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="next" />
      <TextInput value={title} onChangeText={setTitle} placeholder={ok ? linkTitle(ok) : 'Name (optional)'} placeholderTextColor={C.faint} style={st.input} returnKeyType="done" onSubmitEditing={add} />
      {err ? <T v="small" color={C.red}>That doesn’t look like a link.</T> : null}
      <View style={{ flexDirection: 'row', gap: S(2) }}>
        {Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.clipboard ? <Btn label="Paste" icon="clipboard-outline" kind="soft" onPress={paste} style={{ flex: 1 }} /> : null}
        <Btn label="Add link" onPress={add} disabled={!url.trim()} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  input: { height: 52, borderRadius: 16, paddingHorizontal: S(4), backgroundColor: C.glass, fontFamily: F.body, fontSize: 16, color: C.text, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null) },
});
