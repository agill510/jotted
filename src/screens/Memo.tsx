import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { time12, uid } from '../lib/dates';
import { useNav } from '../lib/nav';
import { displayTitle } from '../lib/notes';
import { useStore } from '../lib/store';
import { clock, transcriptText } from '../lib/summarize';
import type { Attachment, Item } from '../lib/types';
import { Btn, Confirm, Icon, IconBtn, Pill, Segment, T, Two } from '../ui/kit';
import { Animated, Pop, Press as Pressable, Rise, Slide, useDismiss, usePresence } from '../ui/motion';
import { C, F, S } from '../ui/theme';
import { useAudio, Wave } from '../ui/Wave';

type Voice = Extract<Attachment, { kind: 'voice' }>;
export type MemoRef = { noteId: string; memoId: string };

/** A voice memo's page: Summary, Actions and Transcript, with the recording to play at the bottom. */
export default function Memo({ at, onClose }: { at: MemoRef | null; onClose: () => void }) {
  const [mounted, p] = usePresence(!!at, 220);
  const [last, setLast] = useState(at);
  if (at && at !== last) setLast(at);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateX: interpolate(p.value, [0, 1], [50, 0]) }] }));
  if (!mounted || !last) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 60, backgroundColor: C.bg }, style]}>
      <Page key={last.memoId} at={last} onClose={onClose} />
    </Animated.View>
  );
}

type Tab = 'summary' | 'actions' | 'transcript';
const ORDER: Tab[] = ['summary', 'actions', 'transcript'];

function Page({ at, onClose }: { at: MemoRef; onClose: () => void }) {
  const { state, patchAttachment, detach, update } = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const note = state.notes.find((n) => n.id === at.noteId);
  const memo = note?.attachments?.find((a): a is Voice => a.id === at.memoId && a.kind === 'voice');
  const [tab, setTab] = useState<Tab>('summary');
  const [dir, setDir] = useState(1);
  const [ask, setAsk] = useState(false);
  const au = useAudio(memo?.blob, memo?.duration ?? 0);
  const swipe = useDismiss('x', onClose);
  if (!note || !memo) return null;

  const sum = memo.summary;
  const actions = sum?.actions ?? [];
  const text = transcriptText(memo.segs);
  const words = text ? text.split(/\s+/).length : 0;
  const go = (t: Tab) => {
    setDir(ORDER.indexOf(t) >= ORDER.indexOf(tab) ? 1 : -1);
    setTab(t);
  };
  const setActions = (xs: Item[]) => sum && patchAttachment(note.id, memo.id, { summary: { ...sum, actions: xs } });
  const toChecklist = () => {
    const xs = actions.map((a) => ({ id: uid(), text: a.text, done: a.done }));
    update(note.id, { items: [...(note.items ?? []).filter((i) => i.text.trim()), ...xs] });
    nav.toast(`Added ${xs.length} item${xs.length > 1 ? 's' : ''} to the note`);
  };
  const share = async () => {
    const body = [sum?.summary ? `Summary: ${sum.summary}` : '', actions.length ? 'Actions:\n' + actions.map((a) => `- ${a.text}`).join('\n') : '', text ? `Transcript: ${text}` : ''].filter(Boolean).join('\n\n');
    if (!body) return nav.toast('Nothing to share yet');
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Voice memo', text: body });
          return;
        } catch (e) {
          if ((e as Error)?.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(body);
        nav.toast('Copied to clipboard');
      } catch {}
    }
  };
  const d = new Date(memo.createdAt);

  return (
    <Animated.View {...swipe.handlers} style={[{ flex: 1, backgroundColor: C.bg }, swipe.style]}>
      <View style={[st.head, { paddingTop: insets.top + S(2) }]}>
        <IconBtn icon="chevron-back" label="Back" kind="plain" onPress={onClose} />
        <Pill label={displayTitle(note)} />
        <View style={{ flex: 1 }} />
        <IconBtn icon="share-outline" label="Share memo" kind="plain" onPress={share} />
        <IconBtn icon="trash-outline" label="Delete memo" kind="plain" onPress={() => setAsk(true)} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S(5), paddingTop: S(3), paddingBottom: insets.bottom + S(30), gap: S(1) }} showsVerticalScrollIndicator={false}>
        <Rise>
          <Two a="Voice" b="Memo" />
        </Rise>
        <T v="small" style={{ marginTop: S(1) }}>
          {d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} · {time12(d)} · {clock(memo.duration)} · {words} words
          {memo.marks.length ? ` · ${memo.marks.length} mark${memo.marks.length > 1 ? 's' : ''}` : ''}
        </T>
        <Segment<Tab>
          value={tab}
          onChange={go}
          style={{ marginTop: S(4) }}
          options={[
            { id: 'summary', label: 'Summary' },
            { id: 'actions', label: actions.length ? `Actions (${actions.length})` : 'Actions' },
            { id: 'transcript', label: 'Transcript' },
          ]}
        />

        <Slide key={tab} dir={dir} style={{ marginTop: S(2) }}>
          {!text ? (
            <View style={st.none}>
              <T v="h3">No transcript</T>
              <T v="label">This browser couldn’t write down this memo while it recorded. The recording is still saved{memo.blob ? '' : ' on the phone it was made on'}.</T>
            </View>
          ) : tab === 'summary' ? (
            <View>
              <T v="caps" style={st.lab}>Summary</T>
              <T style={st.para}>{sum?.summary || text}</T>
              {sum?.points.length ? (
                <>
                  <T v="caps" style={st.lab}>Key points</T>
                  {sum.points.map((x, i) => (
                    <View key={i} style={st.num}>
                      <Text style={[st.numText, { color: C.muted, width: 24 }]}>{String(i + 1).padStart(2, '0')}</Text>
                      <Text style={[st.numText, { flex: 1 }]}>{x}</Text>
                    </View>
                  ))}
                </>
              ) : null}
              <T v="small" style={{ marginTop: S(6) }}>Summary and actions are picked out on your phone from the transcript.</T>
            </View>
          ) : tab === 'actions' ? (
            <View>
              <T v="caps" style={st.lab}>Action items</T>
              {actions.length ? (
                <>
                  {actions.map((a) => (
                    <Pressable key={a.id} onPress={() => setActions(actions.map((x) => (x.id === a.id ? { ...x, done: !x.done } : x)))} scale={0.98} style={st.act} accessibilityRole="checkbox" accessibilityState={{ checked: a.done }}>
                      <Pop on={a.done}>
                        <View style={[st.box, a.done && { backgroundColor: C.ink }]}>{a.done ? <Icon name="checkmark" size={14} color="#fff" /> : null}</View>
                      </Pop>
                      <Text style={[st.actText, a.done && { color: C.muted, textDecorationLine: 'line-through' }]}>{a.text}</Text>
                    </Pressable>
                  ))}
                  <Btn label="Add to note as a checklist" icon="checkbox-outline" kind="soft" small onPress={toChecklist} style={{ marginTop: S(4) }} />
                </>
              ) : (
                <T v="label" style={{ marginTop: S(2) }}>Nothing that sounds like a to-do. Say things like “I need to…” or “Let’s…” and they show up here.</T>
              )}
            </View>
          ) : (
            <View style={{ gap: S(4), marginTop: S(3) }}>
              {memo.segs.map((s, i) => (
                <Pressable key={i} onPress={() => au.ok && au.seek(s.t)} scale={0.99} accessibilityRole="button" accessibilityLabel={`Play from ${clock(s.t)}`}>
                  <T v="small">
                    {clock(s.t)}
                    {memo.marks.some((m) => m >= s.t && m < (memo.segs[i + 1]?.t ?? Infinity)) ? '  ·  Marked' : ''}
                  </T>
                  <Text style={[st.seg, au.playing && au.pos >= s.t && au.pos < (memo.segs[i + 1]?.t ?? Infinity) ? null : au.playing ? { color: C.muted } : null]}>{s.text}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </Slide>
      </ScrollView>

      <View style={[st.player, { bottom: Math.max(insets.bottom - 6, S(3)) }]}>
        <View style={st.bar}>
          <Pressable onPress={au.toggle} disabled={!au.ok} scale={0.88} accessibilityRole="button" accessibilityLabel={au.playing ? 'Pause' : 'Play'}>
            <View style={[st.play, !au.ok && { opacity: 0.35 }]}>
              <Icon name={au.playing ? 'pause' : 'play'} size={15} color="#fff" />
            </View>
          </Pressable>
          <Wave levels={memo.levels} n={34} height={22} progress={au.playing || au.pos ? au.progress : 0} on={C.text} off="#BDBDBB" style={{ flex: 1, justifyContent: 'space-between' }} />
          <Text style={st.time}>{au.playing || au.pos ? clock(au.pos) : clock(memo.duration)}</Text>
        </View>
        <Pressable onPress={onClose} scale={0.92} accessibilityRole="button" accessibilityLabel="Done">
          <View style={st.ok}>
            <Icon name="checkmark" size={22} color="#fff" />
          </View>
        </Pressable>
      </View>

      <Confirm open={ask} title="Delete this voice memo?" body="The recording and its transcript will be deleted." yes="Delete" danger onYes={() => { onClose(); detach(note.id, memo.id); }} onClose={() => setAsk(false)} />
    </Animated.View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S(3), gap: S(1) },
  lab: { marginTop: S(6), marginBottom: S(2) },
  para: { fontFamily: F.body, fontSize: 16.5, lineHeight: 25, color: C.text },
  num: { flexDirection: 'row', gap: S(2), marginTop: S(2) },
  numText: { fontFamily: F.body, fontSize: 15.5, lineHeight: 22, color: C.text },
  act: { flexDirection: 'row', alignItems: 'center', gap: S(3), paddingVertical: S(3.5), borderBottomWidth: 1, borderColor: C.line },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.6, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  actText: { flex: 1, fontFamily: F.bodyMed, fontSize: 15.5, lineHeight: 21, color: C.text },
  seg: { fontFamily: F.body, fontSize: 18, lineHeight: 25, letterSpacing: -0.3, color: C.text, marginTop: 3 },
  none: { marginTop: S(6), padding: S(4), borderRadius: 18, backgroundColor: C.glass, gap: S(1) },
  player: { position: 'absolute', left: 12, right: 12, flexDirection: 'row', gap: 8, alignItems: 'center' },
  bar: { flex: 1, height: 58, borderRadius: 18, backgroundColor: C.glass, flexDirection: 'row', alignItems: 'center', gap: S(3), paddingLeft: 9, paddingRight: S(4) },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  time: { fontFamily: F.bodyMed, fontSize: 13, color: '#555', fontVariant: ['tabular-nums'] },
  ok: { width: 58, height: 58, borderRadius: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
});
