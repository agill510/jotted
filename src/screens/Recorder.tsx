import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { interpolate, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { putBlob, putUri } from '../lib/blobs';
import { nowMs, uid } from '../lib/dates';
import { useNav } from '../lib/nav';
import { displayTitle } from '../lib/notes';
import { AFTER_TRANSCRIPT, CAN_TRANSCRIBE, useRecorder } from '../lib/recorder';
import { useStore } from '../lib/store';
import { summarize } from '../lib/summarize';
import type { Attachment } from '../lib/types';
import { Btn, Confirm, Icon, IconBtn, Pill, T } from '../ui/kit';
import { Animated, Press as Pressable, usePresence } from '../ui/motion';
import { C, F, S } from '../ui/theme';

/** Record a voice memo. `target` is the note to add it to, or 'new' for a new note. */
export default function Recorder({ target, onClose }: { target: string | null; onClose: () => void }) {
  const [mounted, p] = usePresence(!!target, 240);
  const [last, setLast] = useState(target);
  if (target && target !== last) setLast(target);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: interpolate(p.value, [0, 1], [60, 0]) }] }));
  if (!mounted || !last) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 70, backgroundColor: C.bg }, style]}>
      <Take key={last} target={last} onClose={onClose} />
    </Animated.View>
  );
}

const two = (n: number) => String(Math.floor(n)).padStart(2, '0');

function Take({ target, onClose }: { target: string; onClose: () => void }) {
  const { state, create, attach } = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const rec = useRecorder();
  const [saving, setSaving] = useState(false);
  const [ask, setAsk] = useState(false);
  const note = target === 'new' ? null : state.notes.find((n) => n.id === target);
  const { start } = rec;

  useEffect(() => {
    start();
  }, [start]);

  // The red dot breathes while recording.
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = rec.status === 'rec' ? withRepeat(withTiming(0.25, { duration: 700 }), -1, true) : withTiming(1);
  }, [rec.status, pulse]);
  const dot = useAnimatedStyle(() => ({ opacity: pulse.value }));

  const save = async () => {
    setSaving(true);
    const take = await rec.stop();
    if (!take || take.duration < 0.5) {
      setSaving(false);
      onClose();
      return;
    }
    const key = 'voice-' + uid();
    let stored = true;
    try {
      if (take.blob) await putBlob(key, take.blob);
      else if (take.uri) await putUri(key, take.uri);
      else stored = false;
    } catch {
      stored = false;
    }
    const memo: Attachment = {
      id: uid(),
      kind: 'voice',
      createdAt: nowMs(),
      blob: stored ? key : undefined,
      mime: take.mime,
      duration: take.duration,
      levels: compress(take.levels, 160),
      segs: take.segs,
      marks: take.marks,
      summary: summarize(take.segs),
    };
    const noteId = note ? note.id : create({ attachments: [memo] });
    if (note) attach(note.id, [memo]);
    onClose();
    nav.openMemo(noteId, memo.id);
  };

  const back = () => {
    if (rec.elapsed > 3) setAsk(true);
    else {
      onClose();
      rec.cancel();
    }
  };

  const e = rec.elapsed;
  const recent = rec.segs.slice(-2);
  const live = rec.status === 'rec' || rec.status === 'paused';
  const words = rec.segs.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0);

 return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={[st.head, { paddingTop: insets.top + S(2) }]}>
        <IconBtn icon="chevron-back" label="Cancel recording" kind="plain" onPress={back} />
        <Pill label={note ? displayTitle(note) : 'New memo'} />
      </View>

      {rec.status === 'denied' || rec.status === 'unsupported' ? (
        <View style={st.blocked}>
          <View style={st.blockIcon}>
            <Icon name="mic-off-outline" size={28} />
          </View>
          <T v="h2" style={{ textAlign: 'center' }}>{rec.status === 'denied' ? 'Microphone is off' : 'Can’t record here'}</T>
          <T v="label" style={{ textAlign: 'center' }}>
            {rec.status === 'denied' ? 'Allow the microphone for Jotted in your phone’s Settings (or your browser), then try again.' : 'This browser can’t record audio. Try Safari or Chrome on your phone.'}
          </T>
          <View style={{ flexDirection: 'row', gap: S(2), marginTop: S(4), alignSelf: 'stretch' }}>
            <Btn label="Close" kind="soft" onPress={onClose} style={{ flex: 1 }} />
            {rec.status === 'denied' ? <Btn label="Try again" onPress={start} style={{ flex: 1 }} /> : null}
          </View>
        </View>
      ) : (
        <>
          <Text style={st.timer}>
            <Text style={{ color: C.faint }}>{two(e / 3600)}:</Text>
            {two((e / 60) % 60)}:{two(e % 60)}
          </Text>
          <View style={st.status}>
            <Animated.View style={[st.red, rec.status === 'paused' && { backgroundColor: C.muted }, dot]} />
            <T v="label">
              {rec.status === 'starting' ? 'Starting…' : rec.status === 'paused' ? 'Paused' : 'Recording'}
              {rec.status === 'starting' ? '' : rec.transcribing ? ' · Live transcript on' : AFTER_TRANSCRIPT ? ' · Transcript when you stop' : CAN_TRANSCRIBE ? ' · Transcript unavailable' : ' · No live transcript here'}
            </T>
          </View>

          <LiveWave levels={rec.levels} marks={rec.marks.length} />

          <View style={st.chips}>
            <View style={st.chip}><T v="label" color={C.text} style={{ fontSize: 13 }}>{words} words</T></View>
            <View style={st.chip}><T v="label" color={C.text} style={{ fontSize: 13 }}>{rec.marks.length} mark{rec.marks.length === 1 ? '' : 's'}</T></View>
          </View>

          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S(5), paddingTop: S(4), paddingBottom: S(40), gap: S(4) }}>
            {recent.map((s, i) => (
              <View key={s.t + s.text} style={{ gap: 3 }}>
                <T v="small">{`${Math.floor(s.t / 60)}:${two(s.t % 60)}`}</T>
                <Text style={[st.line, i < recent.length - 1 || rec.interim ? { color: C.muted } : null]}>{s.text}</Text>
              </View>
            ))}
            {rec.interim ? <Text style={st.line}>{rec.interim}</Text> : null}
            {saving && AFTER_TRANSCRIPT ? <T v="label" style={{ textAlign: 'center' }}>Writing the transcript…</T> : null}
            {!recent.length && !rec.interim && live ? <T v="label" style={{ textAlign: 'center' }}>{AFTER_TRANSCRIPT ? 'Talk away. The transcript is written when you stop.' : rec.transcribing ? 'Start talking. Your words show up here.' : 'Live transcript isn’t available on this phone right now. The recording still saves.'}</T> : null}
          </ScrollView>

          <View style={[st.ctl, { bottom: Math.max(insets.bottom - 6, S(3)) }]}>
            <Pressable onPress={rec.mark} disabled={rec.status !== 'rec'} scale={0.93} style={st.side} accessibilityRole="button" accessibilityLabel="Mark this moment">
              <Icon name="bookmark-outline" size={20} />
              <Text style={st.sideText}>Mark</Text>
            </Pressable>
            <Pressable onPress={rec.status === 'paused' ? rec.resume : rec.pause} disabled={!live} scale={0.96} style={st.main} accessibilityRole="button" accessibilityLabel={rec.status === 'paused' ? 'Resume' : 'Pause'}>
              <Icon name={rec.status === 'paused' ? 'mic' : 'pause'} size={22} color="#fff" />
              <Text style={[st.sideText, { color: '#fff', fontSize: 16 }]}>{rec.status === 'paused' ? 'Resume' : 'Pause'}</Text>
            </Pressable>
            <Pressable onPress={save} disabled={!live || saving} scale={0.93} style={st.side} accessibilityRole="button" accessibilityLabel="Stop and save">
              {saving ? <ActivityIndicator color={C.text} /> : <View style={st.stop} />}
              <Text style={st.sideText}>Stop</Text>
            </Pressable>
          </View>
        </>
      )}

      <Confirm open={ask} title="Throw this recording away?" body="It won’t be saved." yes="Discard" no="Keep recording" danger onYes={() => { onClose(); rec.cancel(); }} onClose={() => setAsk(false)} />
    </View>
  );
}

/** The newest loudness on the left of a red line, ticks still to come on the right. */
function LiveWave({ levels, marks }: { levels: number[]; marks: number }) {
  const n = 46;
  const tail = levels.slice(-n);
  const left = [...Array(Math.max(0, n - tail.length)).fill(0), ...tail];
  return (
    <View style={st.wave}>
      <View style={st.waveRow}>
        {left.map((v, i) => (
          <View key={'l' + i} style={[st.bar, { height: Math.max(3, Math.min(1, v) * 96), backgroundColor: v ? C.text : C.line }]} />
        ))}
        <View style={st.redLine} />
        {Array.from({ length: n }).map((_, i) => (
          <View key={'r' + i} style={[st.bar, { height: i % 4 === 0 ? 10 : 5, backgroundColor: '#D6D6D4' }]} />
        ))}
      </View>
      {marks ? <View style={st.markDot}><Icon name="bookmark" size={10} color={C.red} /></View> : null}
    </View>
  );
}

function compress(levels: number[], n: number) {
  if (levels.length <= n) return levels.map((v) => Math.round(v * 100) / 100);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * levels.length) / n);
    const b = Math.floor(((i + 1) * levels.length) / n);
    let m = 0;
    for (let j = a; j < b; j++) m = Math.max(m, levels[j]);
    out.push(Math.round(m * 100) / 100);
  }
  return out;
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S(3), gap: S(1) },
  timer: { fontFamily: F.display, fontSize: 66, letterSpacing: -3, color: C.text, textAlign: 'center', marginTop: S(12), fontVariant: ['tabular-nums'] },
  status: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, marginTop: S(1) },
  red: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.red },
  wave: { height: 120, marginTop: S(9), justifyContent: 'center' },
  waveRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, height: 120 },
  bar: { width: 2, borderRadius: 1 },
  redLine: { width: 2, height: 120, backgroundColor: C.red, marginHorizontal: 1 },
  markDot: { position: 'absolute', top: -6, alignSelf: 'center' },
  chips: { flexDirection: 'row', gap: 6, paddingHorizontal: S(5), marginTop: S(6) },
  chip: { backgroundColor: C.glass, borderRadius: 20, paddingHorizontal: S(3), height: 32, justifyContent: 'center' },
  line: { fontFamily: F.body, fontSize: 19, lineHeight: 25, letterSpacing: -0.3, color: C.text },
  ctl: { position: 'absolute', left: 8, right: 8, flexDirection: 'row', gap: 6 },
  side: { width: 76, height: 88, borderRadius: 22, backgroundColor: C.glass, alignItems: 'center', justifyContent: 'center', gap: 6 },
  main: { flex: 1, height: 88, borderRadius: 22, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', gap: 6 },
  sideText: { fontFamily: F.bodyMed, fontSize: 12.5, color: C.text },
  stop: { width: 18, height: 18, borderRadius: 4, backgroundColor: C.text },
  blocked: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: S(8), gap: S(2) },
  blockIcon: { width: 64, height: 64, borderRadius: 20, backgroundColor: C.glass, alignItems: 'center', justifyContent: 'center', marginBottom: S(2) },
});
