import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Linking, Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fileExt, fileSize, linkParts, openFile } from '../lib/attach';
import { blobUrl } from '../lib/blobs';
import { clock } from '../lib/summarize';
import type { Attachment } from '../lib/types';
import { Btn, Icon, IconBtn, T } from './kit';
import { Animated, Press as Pressable, Rise, usePresence } from './motion';
import { C, F, R, S } from './theme';
import { FadeOut, useAnimatedStyle } from 'react-native-reanimated';
import { useAudio, Wave } from './Wave';

type Voice = Extract<Attachment, { kind: 'voice' }>;
type Img = Extract<Attachment, { kind: 'image' }>;
type Link = Extract<Attachment, { kind: 'link' }>;
type File_ = Extract<Attachment, { kind: 'file' }>;

/** A voice memo in a note: black row with play, waveform and length. Tap to see the summary and transcript. */
export function VoiceCard({ a, onOpen, onLong }: { a: Voice; onOpen: () => void; onLong?: () => void }) {
  const au = useAudio(a.blob, a.duration);
  const words = a.segs.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0);
  return (
    <Pressable onPress={onOpen} onLongPress={onLong} scale={0.98} accessibilityRole="button" accessibilityLabel="Open voice memo">
      <View style={st.voice}>
        <Pressable onPress={au.ok ? au.toggle : onOpen} scale={0.85} hitSlop={6} accessibilityRole="button" accessibilityLabel={au.playing ? 'Pause' : 'Play'}>
          <View style={st.play}>
            <Icon name={au.playing ? 'pause' : 'play'} size={15} color={C.text} />
          </View>
        </Pressable>
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={st.voiceTitle}>Voice memo</Text>
          <Text style={st.voiceSub}>
            {au.playing || au.pos ? `${clock(au.pos)} / ` : ''}
            {clock(a.duration)} · {words ? (a.summary ? 'Summary ready' : 'Transcribed') : 'No transcript'}
          </Text>
        </View>
        <Wave levels={a.levels} n={26} height={22} on="#FFFFFF" off="#5E5E5E" progress={au.playing || au.pos ? au.progress : 1} />
        <Icon name="chevron-forward" size={16} color="#8A8A8A" />
      </View>
    </Pressable>
  );
}

/** Photos in a two-across grid (the first one wide when there's an odd number). */
export function ImageGrid({ imgs, onOpen, onLong }: { imgs: Img[]; onOpen: (a: Img) => void; onLong?: (a: Img) => void }) {
  return (
    <View style={st.grid}>
      {imgs.map((a, i) => {
        const wide = imgs.length % 2 === 1 && i === 0;
        return (
          <Rise key={a.id} i={i} fade exiting={FadeOut.duration(180)} style={{ width: wide ? '100%' : '49%' }}>
            <Pressable onPress={() => onOpen(a)} onLongPress={() => onLong?.(a)} scale={0.97} accessibilityRole="imagebutton" accessibilityLabel="Photo">
              <Sharp a={a} style={[st.img, { aspectRatio: wide ? 16 / 10 : 1 }]} />
            </Pressable>
          </Rise>
        );
      })}
    </View>
  );
}

/** Shows the small synced copy at once, then swaps in the full-size photo when it's on this phone. */
function Sharp({ a, style }: { a: Img; style: object }) {
  const [full, setFull] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (a.blob) blobUrl(a.blob).then((u) => live && setFull(u));
    return () => {
      live = false;
    };
  }, [a.blob]);
  return <Image source={{ uri: full ?? a.thumb }} placeholder={full ? { uri: a.thumb } : undefined} style={style} contentFit="cover" transition={full ? 120 : 0} />;
}

export function LinkRow({ a, onLong }: { a: Link; onLong?: () => void }) {
  const { host } = linkParts(a.url);
  return (
    <Pressable onPress={() => Linking.openURL(a.url).catch(() => {})} onLongPress={onLong} scale={0.98} accessibilityRole="link" accessibilityLabel={a.title || host}>
      <View style={st.row}>
        <View style={st.tile}>
          <Icon name="link-outline" size={19} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="h3" numberOfLines={1} style={{ fontSize: 14.5 }}>{a.title || host}</T>
          <T v="small" numberOfLines={1}>{host}</T>
        </View>
        <Icon name="arrow-up-outline" size={16} color={C.muted} />
      </View>
    </Pressable>
  );
}

export function FileRow({ a, onLong, onMissing }: { a: File_; onLong?: () => void; onMissing?: () => void }) {
  return (
    <Pressable onPress={() => openFile(a).then((ok) => !ok && onMissing?.())} onLongPress={onLong} scale={0.98} accessibilityRole="button" accessibilityLabel={`Open ${a.name}`}>
      <View style={st.row}>
        <View style={st.tile}>
          <Text style={st.ext}>{fileExt(a.name)}</Text>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T v="h3" numberOfLines={1} style={{ fontSize: 14.5 }}>{a.name}</T>
          <T v="small">{fileSize(a.size)}</T>
        </View>
        <Icon name="open-outline" size={16} color={C.muted} />
      </View>
    </Pressable>
  );
}

/** Full-screen photo on black. Shows the full-size copy when it's on this phone, else the thumbnail. */
export function Viewer({ img, onClose, onRemove }: { img: Img | null; onClose: () => void; onRemove: (a: Img) => void }) {
  const insets = useSafeAreaInsets();
  const [mounted, p] = usePresence(!!img, 200);
  const [shown, setShown] = useState(img);
  if (img && img !== shown) setShown(img);
  const [full, setFull] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (img?.blob) blobUrl(img.blob).then((u) => live && setFull(u));
    return () => {
      live = false;
      setFull(null);
    };
  }, [img]);
  const fade = useAnimatedStyle(() => ({ opacity: p.value }));
  if (!mounted || !shown) return null;
  const cur = shown;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#000' }, fade]}>
        <Image source={{ uri: full ?? cur.thumb }} style={{ flex: 1 }} contentFit="contain" transition={150} />
        <View style={[st.viewerBar, { top: insets.top + S(3) }]}>
          <IconBtn icon="close" label="Close photo" kind="soft" onPress={onClose} />
        </View>
        <View style={[st.viewerFoot, { bottom: Math.max(insets.bottom, S(4)) + S(2) }]}>
          {cur.blob ? <Btn label="Open" icon="open-outline" kind="soft" small onPress={() => openFile(cur)} style={{ flex: 1 }} /> : null}
          <Btn label="Remove" icon="trash-outline" kind="soft" small onPress={() => { onClose(); onRemove(cur); }} style={{ flex: 1 }} />
        </View>
      </Animated.View>
    </Modal>
  );
}

const st = StyleSheet.create({
  voice: { flexDirection: 'row', alignItems: 'center', gap: S(3), backgroundColor: C.ink, borderRadius: R.lg, paddingVertical: S(2.5), paddingLeft: S(2.5), paddingRight: S(3.5) },
  play: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  voiceTitle: { fontFamily: F.bodyMed, fontSize: 14.5, color: '#fff' },
  voiceSub: { fontFamily: F.body, fontSize: 12, color: '#9A9A9A' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 6 },
  img: { width: '100%', borderRadius: 16, backgroundColor: C.glass },
  row: { flexDirection: 'row', alignItems: 'center', gap: S(3), backgroundColor: C.glass, borderRadius: 18, padding: S(3) },
  tile: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  ext: { fontFamily: F.bodyBold, fontSize: 10, letterSpacing: 0.4, color: C.text },
  viewerBar: { position: 'absolute', right: S(5) },
  viewerFoot: { position: 'absolute', left: S(5), right: S(5), flexDirection: 'row', gap: S(2) },
});
