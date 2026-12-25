import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { saveFile, stamp } from '../lib/backup';
import { APP_NAME } from '../lib/env';
import { displayTitle, live, toMarkdown, trashed, when } from '../lib/notes';
import { useStore } from '../lib/store';
import { AccountCard } from '../ui/Account';
import { Btn, Card, Confirm, Icon, Screen, T, Two } from '../ui/kit';
import { Press as Pressable, Reveal, Rise, Turn } from '../ui/motion';
import { PhotoButton } from '../ui/PhotoPicker';
import { F, R, S, useC } from '../ui/theme';
import { Legal } from '../ui/Legal';

export default function Profile() {
  const { state, set, reset, restore, purge, emptyTrash, cloud } = useStore();
  const c = useC();
  const [confirm, setConfirm] = useState(false);
  const [confirmEmpty, setConfirmEmpty] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const notes = live(state.notes);
  const bin = trashed(state.notes);

  const exp = async () => {
    setMsg(null);
    try {
      if (await saveFile(`jotted-notes-${stamp()}.md`, toMarkdown(state.notes), 'text/markdown', 'net.daringfireball.markdown', 'Your Jotted notes')) setMsg('Exported. Opens in any notes or text app.');
    } catch {
      setMsg('Couldn’t export. Try again.');
    }
  };

  return (
    <Screen title={<Two a="Your" b="profile" />}>
      <Rise style={{ flexDirection: 'row', alignItems: 'center', gap: S(4) }}>
        <PhotoButton photo={state.photo} name={state.name} onChange={(photo) => set((s) => ({ ...s, photo }))} size={84} />
        <View style={{ flex: 1, gap: 2 }}>
          <TextInput value={state.name} onChangeText={(name) => set((s) => ({ ...s, name }))} placeholder="Your name" placeholderTextColor={c.faint} style={[st.name, { color: c.text }]} />
          {cloud.email ? <T v="small">{cloud.email}</T> : null}
        </View>
      </Rise>

      <Card i={3} style={{ gap: S(3) }}>
        <Pressable onPress={() => setTrashOpen((o) => !o)} scale={1} style={st.row} accessibilityRole="button" accessibilityState={{ expanded: trashOpen }}>
          <View style={{ flex: 1 }}>
            <T v="h3">Recently deleted</T>
            <T v="small">{bin.length ? `${bin.length} · kept 30 days` : 'Empty'}</T>
          </View>
          {bin.length ? (
            <Turn open={trashOpen}>
              <Icon name="chevron-down" size={20} color={c.muted} />
            </Turn>
          ) : null}
        </Pressable>
        <Reveal open={trashOpen && bin.length > 0}>
          <View style={{ gap: S(2), paddingTop: S(1) }}>
            {bin.map((n, i) => (
              <Rise key={n.id} i={i} fade style={[st.binRow, { backgroundColor: '#fff' }]}>
                <View style={{ flex: 1 }}>
                  <T style={{ fontFamily: F.bodyBold, color: c.text }} numberOfLines={1}>{displayTitle(n)}</T>
                  <T v="small">Deleted {when(n.deletedAt ?? 0).toLowerCase()}</T>
                </View>
                 <Btn label="Restore" small kind="soft" onPress={() => restore(n.id)} />
                <Pressable onPress={() => purge(n.id)} hitSlop={8} scale={0.85} accessibilityLabel="Delete forever">
                  <Icon name="trash-outline" size={18} color={c.danger} />
                </Pressable>
              </Rise>
            ))}
            <Btn label="Empty Recently deleted" small kind="quiet" onPress={() => setConfirmEmpty(true)} />
          </View>
        </Reveal>
      </Card>

      <Card i={4} style={{ gap: S(3) }}>
        <View>
          <T v="h3">Export</T>
          <T v="small">Every note as one Markdown file, with links and memo transcripts.</T>
        </View>
        <Btn label="Export .md" icon="download-outline" small onPress={exp} disabled={!notes.length} />
        {msg ? <T v="small">{msg}</T> : null}
      </Card>

      <Rise i={5}>
        <AccountCard cloud={cloud} appName={APP_NAME} />
        <Legal />
      </Rise>

      <Btn label="Erase everything" kind="danger" icon="trash-outline" onPress={() => setConfirm(true)} />
      <T v="small" style={{ textAlign: 'center' }}>Recordings, photos and files are kept on this phone. Text, transcripts and thumbnails sync with your account.</T>


      <Confirm open={confirm} title="Erase everything?" body="Every note, recording and file on this phone will be deleted. Your account copy updates too." yes="Erase" danger onYes={reset} onClose={() => setConfirm(false)} />
      <Confirm open={confirmEmpty} title="Delete these for good?" body="Notes in Recently deleted will be gone forever." yes="Delete" danger onYes={emptyTrash} onClose={() => setConfirmEmpty(false)} />
    </Screen>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: S(3) },
  name: { fontFamily: F.display, fontSize: 26, lineHeight: 32, letterSpacing: -0.5, padding: 0, outlineStyle: 'none' } as object,
  binRow: { flexDirection: 'row', alignItems: 'center', gap: S(2), padding: S(3), paddingLeft: S(4), borderRadius: R.md },
});
