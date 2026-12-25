import { Image } from 'expo-image';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { time12 } from '../lib/dates';
import { clock } from '../lib/summarize';
import { attachmentsOf, displayTitle, kindOf, preview, progress, when } from '../lib/notes';
import type { Note } from '../lib/types';
import { Icon, T, type IconName } from './kit';
import { Animated, Pop, Press as Pressable, Rise } from './motion';
import { C, F, R, S } from './theme';
import { Wave } from './Wave';

export const KIND_ICON: Record<ReturnType<typeof kindOf>, IconName> = {
  voice: 'mic-outline',
  image: 'image-outline',
  link: 'link-outline',
  file: 'document-outline',
  list: 'checkbox-outline',
  note: 'create-outline',
};

/** "10:24" today, otherwise "Yesterday", "Mon", "Dec 3". */
export function stamp(ts: number, now = Date.now()) {
  const d = new Date(ts);
  if (d.toDateString() === new Date(now).toDateString()) return time12(d);
  return when(ts, now);
}

/** One note in the feed: an icon tile, title, time, one line of preview, and a peek at what's attached. */
/** Stops the phone's own text-select / link menu from showing when a card is held. */
const noCallout = Platform.OS === 'web' ? ({ userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none' } as object) : null;

/** A quick swell when a card is held (to star it). */
function useBump() {
  const b = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: b.value }] }));
  const bump = () => {
    b.set(withSequence(withTiming(1.035, { duration: 120 }), withSpring(1, { damping: 10, stiffness: 300 })));
  };
  return { style, bump };
}

export function FeedCard({ note, onPress, onLongPress, i = 0 }: { note: Note; onPress: () => void; onLongPress?: () => void; i?: number }) {
  const hold = useBump();
  const kind = kindOf(note);
  const p = progress(note);
  const voice = attachmentsOf(note, 'voice')[0];
  const imgs = attachmentsOf(note, 'image');
  const pv = preview(note);
  const line = p.total ? `${p.done} of ${p.total} done${pv ? ' · ' + pv : ''}` : voice && !pv ? `Voice memo · ${clock(voice.duration)}` : pv;
  return (
    <Rise i={i} still={i > 10}>
      <Animated.View style={hold.style}>
      <Pressable onPress={onPress} onLongPress={onLongPress ? () => { hold.bump(); onLongPress(); } : undefined} delayLongPress={420} scale={0.975} style={noCallout} accessibilityRole="button" accessibilityLabel={displayTitle(note)} accessibilityHint={onLongPress ? (note.pinned ? 'Hold to unstar' : 'Hold to star') : undefined}>
        <View style={st.card}>
          <View style={st.tile}>
            <Icon name={KIND_ICON[kind]} size={19} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={st.row}>
              {note.pinned ? (
                <Pop on={note.pinned}>
                  <Icon name="star" size={11} />
                </Pop>
              ) : null}
              <T v="h3" numberOfLines={1} style={{ flex: 1 }}>{displayTitle(note)}</T>
              <T v="small" style={{ fontSize: 13 }}>{stamp(note.updatedAt)}</T>
            </View>
            {line ? <T v="label" color="#555" numberOfLines={imgs.length || voice ? 1 : 2} style={{ marginTop: 2 }}>{line}</T> : null}
            {voice ? <Wave levels={voice.levels} n={44} height={16} on="#9A9A98" off="#CFCFCD" style={{ marginTop: S(2) }} /> : null}
            {imgs.length ? (
              <View style={[st.row, { gap: 5, marginTop: S(2) }]}>
                {imgs.slice(0, 4).map((a, k) =>
                  k === 3 && imgs.length > 4 ? (
                    <View key={a.id} style={[st.thumb, { backgroundColor: '#E3E3E1', alignItems: 'center', justifyContent: 'center' }]}>
                      <Text style={{ fontFamily: F.bodyMed, fontSize: 12.5, color: '#666' }}>+{imgs.length - 3}</Text>
                    </View>
                  ) : (
                    <Image key={a.id} source={{ uri: a.thumb }} style={st.thumb} contentFit="cover" />
                  )
                )}
              </View>
            ) : null}
          </View>
        </View>
      </Pressable>
      </Animated.View>
    </Rise>
  );
}

/** The black card at the top of the feed for the newest pinned note. */
export function Featured({ note, onPress, onPlay, onLongPress }: { note: Note; onPress: () => void; onPlay?: () => void; onLongPress?: () => void }) {
  const voice = attachmentsOf(note, 'voice')[0];
  const files = (note.attachments ?? []).filter((a) => a.kind !== 'voice').length;
  const pv = preview(note);
  const bits = [when(note.updatedAt), voice ? `Voice memo · ${clock(voice.duration)}` : null, files ? `${files} file${files > 1 ? 's' : ''}` : null, note.items ? `${progress(note).done} of ${progress(note).total} done` : null].filter(Boolean);
  return (
    <Rise>
      <Pressable onPress={onPress} onLongPress={onLongPress} delayLongPress={420} scale={0.98} style={noCallout} accessibilityRole="button" accessibilityLabel={displayTitle(note)} accessibilityHint={onLongPress ? 'Hold to unstar' : undefined}>
        <View style={st.feat}>
          <View style={st.featChip}>
            <Icon name="star" size={10} color="#fff" />
            <Text style={st.featChipText}>PINNED</Text>
          </View>
          <Text style={st.featTitle} numberOfLines={3}>
            {displayTitle(note)}.{pv ? <Text style={{ color: '#7C7C7C' }}>{' ' + pv}</Text> : null}
          </Text>
          <View style={[st.row, { gap: S(3) }]}>
            {voice ? (
              <Pressable onPress={onPlay ?? onPress} scale={0.88} hitSlop={6} accessibilityRole="button" accessibilityLabel="Open voice memo">
                <View style={st.play}>
                  <Icon name="play" size={16} color={C.text} />
                </View>
              </Pressable>
            ) : null}
            <T v="small" color="#BDBDBD" numberOfLines={1} style={{ flex: 1, fontSize: 13 }}>{bits.join(' · ')}</T>
          </View>
        </View>
      </Pressable>
    </Rise>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  card: { flexDirection: 'row', gap: S(3), padding: S(3.5), borderRadius: R.lg, backgroundColor: C.glass },
  tile: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  thumb: { width: 46, height: 46, borderRadius: 10 },
  feat: { backgroundColor: C.ink, borderRadius: 26, padding: S(4.5), gap: S(4) },
  featChip: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', borderRadius: 20, paddingHorizontal: 11, height: 26 },
  featChipText: { fontFamily: F.bodyMed, fontSize: 11, letterSpacing: 1, color: '#fff' },
  featTitle: { fontFamily: F.display, fontSize: 26, lineHeight: 30, letterSpacing: -1, color: '#fff' },
  play: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
});
