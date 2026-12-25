import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pickFiles, pickImages } from './lib/attach';
import { HAS_CLOUD, useGuest } from './lib/cloud';
import { SHORT_WINDOW } from './lib/env';
import { NavCtx, useNav as useNavSafe, type Nav } from './lib/nav';
import { useStore } from './lib/store';
import Memo, { type MemoRef } from './screens/Memo';
import NoteEditor from './screens/NoteEditor';
import Notes from './screens/Notes';
import Onboarding from './screens/Onboarding';
import Profile from './screens/Profile';
import Recorder from './screens/Recorder';
import { AuthScreen } from './ui/AuthScreen';
import { Icon, Sheet, T, type IconName } from './ui/kit';
import { LinkSheet } from './ui/LinkSheet';
import { Logo } from './ui/Logo';
import { Animated, Press as Pressable, Rise, Slide, usePresence } from './ui/motion';
import { C, F, R, S } from './ui/theme';

export default function App() {
  return (
    <View style={{ flex: 1, overflow: 'hidden', backgroundColor: C.bg }}>
      <Body />
    </View>
  );
}

type Tab = 'notes' | 'profile';

function Body() {
  const { state, ready, cloud, create } = useStore();
  // Phone apps only: "Skip for now" on the first screen keeps the app usable without an account.
  const [guest, setGuest] = useGuest();
  useEffect(() => {
    if (cloud.session && guest) setGuest(false);
  }, [cloud.session, guest, setGuest]);
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('notes');
  const [open, setOpen] = useState<string | null>(null);
  const [recording, setRecording] = useState<string | null>(null);
  const [memo, setMemo] = useState<MemoRef | null>(null);
  const [plus, setPlus] = useState(false);
  const [filter, setFilter] = useState('');
  const [toast, setToast] = useState<{ text: string; undo?: () => void; n: number } | null>(null);

  // After erasing everything, go back to the notes tab.
  const [wasOnboarded, setWasOnboarded] = useState(state.onboarded);
  if (wasOnboarded !== state.onboarded) {
    setWasOnboarded(state.onboarded);
    if (!state.onboarded) setTab('notes');
  }

  const nav: Nav = useMemo(
    () => ({
      open: setOpen,
      create: (opts) => {
        const id = create(opts);
        setOpen(id);
        return id;
      },
      record: (noteId) => setRecording(noteId ?? 'new'),
      openMemo: (noteId, memoId) => setMemo({ noteId, memoId }),
      filter,
      setFilter,
      toast: (text, undo) => setToast({ text, undo, n: Date.now() }),
    }),
    [filter, create]
  );

  const blank = (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
      <Logo size={84} />
    </View>
  );
  if (!ready) return blank;
  if (HAS_CLOUD) {
    if (!cloud.checked || guest === null) return blank;
    if (!cloud.session && !guest)
      return (
        <AuthScreen

          onSkip={() => setGuest(true)}
          top={
            <Rise style={{ gap: S(5) }}>
              <Logo size={76} />
              <T v="hero">
                Every thought,<Text style={{ color: C.muted }}> jotted down.</Text>
              </T>
              <T v="label" style={{ fontSize: 16, lineHeight: 22, color: C.muted }}>Write notes, record voice memos, keep lists, photos and links, all in one place.</T>
            </Rise>
          }
        />
      );
    if (!state.onboarded && cloud.session && !cloud.pulled) return blank;
  }
  if (!state.onboarded) return <Onboarding />;

  const barH = 64;
  const padB = SHORT_WINDOW ? 8 : Math.max(insets.bottom - 6, 10);

  return (
    <NavCtx.Provider value={nav}>
      <View style={{ flex: 1 }}>
        <Slide key={tab} dir={tab === 'profile' ? 1 : -1} style={{ flex: 1 }}>
          {tab === 'notes' ? <Notes /> : <Profile />}
        </Slide>
        <View style={[st.nav, { paddingBottom: padB, height: barH + padB }]}>
          <NavItem icon="document-text" off="document-text-outline" label="Notes" on={tab === 'notes'} onPress={() => setTab('notes')} />
          <Pressable onPress={() => setPlus(true)} scale={0.88} accessibilityRole="button" accessibilityLabel="New">
            <View style={st.plus}>
              <Icon name="add" size={28} color="#fff" />
            </View>
          </Pressable>
          <NavItem icon="person" off="person-outline" label="Profile" on={tab === 'profile'} onPress={() => setTab('profile')} />
        </View>
        <NewSheet open={plus} onClose={() => setPlus(false)} filter={filter} />
        <NoteEditor id={open} onClose={() => setOpen(null)} />
        <Memo at={memo} onClose={() => setMemo(null)} />
        <Recorder target={recording} onClose={() => setRecording(null)} />
        <Toast t={toast} onDone={() => setToast(null)} bottom={open || memo ? 96 : barH + padB + S(3)} />
      </View>
    </NavCtx.Provider>
  );
}

function NavItem({ icon, off, label, on, onPress }: { icon: IconName; off: IconName; label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} scale={0.9} style={st.item} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}>
      <Icon name={on ? icon : off} size={23} color={on ? C.text : '#B5B5B3'} />
      <Text style={[st.itemText, { color: on ? C.text : '#B5B5B3' }]}>{label}</Text>
    </Pressable>
  );
}

const OPTIONS: { id: 'note' | 'voice' | 'list' | 'photo' | 'link' | 'file'; icon: IconName; label: string; sub: string }[] = [
  { id: 'note', icon: 'create-outline', label: 'Note', sub: 'Write anything' },
  { id: 'voice', icon: 'mic-outline', label: 'Voice memo', sub: 'Record and transcribe' },
  { id: 'list', icon: 'checkbox-outline', label: 'Checklist', sub: 'Tick things off' },
  { id: 'photo', icon: 'image-outline', label: 'Photo', sub: 'Camera or library' },
  { id: 'link', icon: 'link-outline', label: 'Link', sub: 'Save a page' },
  { id: 'file', icon: 'document-outline', label: 'File', sub: 'PDF, doc, anything' },
];

/** What the + button opens: six ways to start a note. */
function NewSheet({ open, onClose, filter }: { open: boolean; onClose: () => void; filter: string }) {
  const nav = useNavSafe();
  const [link, setLink] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const tag = filter && !['voice', 'lists', 'files', 'pinned', 'hidden'].includes(filter) ? filter : undefined;
  const pick = async (id: (typeof OPTIONS)[number]['id']) => {
    if (id === 'note') return onClose(), nav.create({ tag });
    if (id === 'list') return onClose(), nav.create({ tag, checklist: true });
    if (id === 'voice') return onClose(), nav.record();
    if (id === 'link') return onClose(), setLink(true);
    setBusy(id);
    try {
      if (id === 'photo') {
        const a = await pickImages();
        if (a.length) {
          onClose();
          nav.create({ tag, attachments: a });
        }
      } else {
        const r = await pickFiles();
        if (r.files.length) {
          onClose();
          nav.create({ tag, attachments: r.files });
        }
        if (r.tooBig) nav.toast(`${r.tooBig} file${r.tooBig > 1 ? 's are' : ' is'} over 25 MB`);
      }
    } finally {
      setBusy(null);
    }
  };
  return (
    <>
      <Sheet open={open} onClose={onClose}>
        <T v="h2" style={{ fontSize: 28, lineHeight: 32, letterSpacing: -1 }}>
          New <T v="h2" color={C.muted} style={{ fontSize: 28, lineHeight: 32, letterSpacing: -1 }}>note</T>
        </T>
        <View style={st.grid}>
          {OPTIONS.map((o, i) => {
            const dark = i === 0;
            return (
              <Rise key={o.id} i={i} fade style={{ width: '48.8%' }}>
                <Pressable onPress={() => pick(o.id)} scale={0.95} accessibilityRole="button" accessibilityLabel={o.label}>
                  <View style={[st.opt, dark && { backgroundColor: C.ink }]}>
                    <View>
                      {busy === o.id ? <ActivityIndicator color={dark ? '#fff' : C.text} /> : <Icon name={o.icon} size={22} color={dark ? '#fff' : C.text} />}
                      {o.id === 'voice' ? <View style={st.recDot} /> : null}
                    </View>
                    <View>
                      <Text style={[st.optLabel, dark && { color: '#fff' }]}>{o.label}</Text>
                      <Text style={[st.optSub, dark && { color: '#9A9A9A' }]}>{o.sub}</Text>
                    </View>
                  </View>
                </Pressable>
              </Rise>
            );
          })}
        </View>
        <Pressable onPress={onClose} scale={0.97} style={st.cancel} accessibilityRole="button">
          <Text style={st.cancelText}>Cancel</Text>
        </Pressable>
      </Sheet>
      <LinkSheet open={link} onClose={() => setLink(false)} onAdd={(a) => nav.create({ tag, attachments: [a], title: a.title })} />
    </>
  );
}


/** "Moved to Recently deleted   Undo", floating above the nav bar for four seconds. */
function Toast({ t, onDone, bottom }: { t: { text: string; undo?: () => void; n: number } | null; onDone: () => void; bottom: number }) {
  const [shown, setShown] = useState(t);
  if (t && t !== shown) setShown(t);
  const [mounted, p] = usePresence(!!t, 200);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(onDone, 4000);
    return () => clearTimeout(id);
  }, [t, onDone]);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: interpolate(p.value, [0, 1], [16, 0]) }, { scale: interpolate(p.value, [0, 1], [0.95, 1]) }] }));
  if (!mounted || !shown) return null;
  const cur = shown;
  return (
    <Animated.View style={[st.toastWrap, { bottom }, style]} pointerEvents="box-none">
      <View style={st.toast}>
        <Text style={{ flex: 1, fontFamily: F.bodyMed, fontSize: 14, color: '#fff' }}>{cur.text}</Text>
        {cur.undo ? (
          <Pressable onPress={() => { cur.undo?.(); onDone(); }} hitSlop={10} scale={0.9}>
            <Text style={{ fontFamily: F.bodyBold, fontSize: 14, color: '#fff', textDecorationLine: 'underline' }}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const st = StyleSheet.create({
  nav: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: C.bg, borderTopWidth: 1, borderColor: C.line, paddingTop: 6 },
  item: { width: 96, alignItems: 'center', gap: 3, paddingVertical: 4 },
  itemText: { fontFamily: F.bodyMed, fontSize: 11.5 },
  plus: { width: 62, height: 50, borderRadius: 17, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginTop: S(4) },
  opt: { height: 106, borderRadius: 20, backgroundColor: C.glass, padding: S(3.5), justifyContent: 'space-between' },
  optLabel: { fontFamily: F.bodyBold, fontSize: 15, letterSpacing: -0.2, color: C.text },
  optSub: { fontFamily: F.body, fontSize: 12, color: C.muted, marginTop: 1 },
  recDot: { position: 'absolute', top: -2, left: 18, width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  cancel: { height: 54, borderRadius: 18, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center', marginTop: S(2.5) },
  cancelText: { fontFamily: F.bodyMed, fontSize: 15, color: C.text },
  toastWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: S(5), zIndex: 90 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: S(4), width: '100%', maxWidth: 440, minHeight: 50, borderRadius: R.md, paddingHorizontal: S(5), backgroundColor: C.ink },
});
