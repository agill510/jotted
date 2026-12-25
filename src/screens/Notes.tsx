import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { feed } from '../lib/feed';
import { nowMs } from '../lib/dates';
import { tap } from '../lib/haptic';
import { DAY_MS, attachmentsOf, live, tagCounts } from '../lib/notes';
import { useNav } from '../lib/nav';
import { useStore } from '../lib/store';
import type { Note, Sort } from '../lib/types';
import { Caps, Chip, Empty, IconBtn, Screen, Segment, Sheet, T } from '../ui/kit';
import { Press as Pressable, Rise, SwipeRow } from '../ui/motion';
import { FeedCard, Featured } from '../ui/NoteCards';
import { C, F, S } from '../ui/theme';

const SORTS: { id: Sort; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'edited', label: 'Last edited' },
  { id: 'az', label: 'A–Z' },
];

type Kind = '' | 'voice' | 'lists' | 'files';
const KINDS: { id: Kind; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'voice', label: 'Voice' },
  { id: 'lists', label: 'Lists' },
  { id: 'files', label: 'Files' },
];

const greeting = (h: number) => (h < 5 ? 'Up late,' : h < 12 ? 'Good morning,' : h < 18 ? 'Good afternoon,' : 'Good evening,');

/** Today / Yesterday / This week / Earlier, from the time the list is sorted by. */
function bucket(ts: number, now: number) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const t0 = start.getTime();
  if (ts >= t0) return 'Today';
  if (ts >= t0 - DAY_MS) return 'Yesterday';
  if (ts >= t0 - 6 * DAY_MS) return 'This week';
  return 'Earlier';
}

/** The feed: greeting, type filter, the pinned note as a black card, then notes grouped by day. */
export default function Notes() {
  const { state, set, remove, restore, mark } = useStore();
  const nav = useNav();
  const [filterOpen, setFilterOpen] = useState(false);
  const [now] = useState(() => Date.now());
  const sort = state.sort ?? 'newest';
  const f = nav.filter;
  const kind: Kind = f === 'voice' || f === 'lists' || f === 'files' ? f : '';
  const tag = f && !kind ? f : '';
  const tags = useMemo(() => tagCounts(state.notes), [state.notes]);
  const notes = useMemo(() => live(state.notes), [state.notes]);
  const hiddenCount = notes.filter((n) => n.hidden).length;
  // Starring can move a note into the black card on top, so the lift of a finger that just held a card must not open the note under it.
  const heldAt = useRef(0);
  const openNote = (id: string) => {
    if (nowMs() - heldAt.current > 800) nav.open(id);
  };
  const star = (n: Note) => {
    heldAt.current = nowMs();
    tap();
    mark(n.id, { pinned: !n.pinned });
    nav.toast(n.pinned ? 'Unstarred' : 'Starred', () => mark(n.id, { pinned: n.pinned }));
  };
  const hide = (n: Note) => {
    mark(n.id, { hidden: !n.hidden });
    nav.toast(n.hidden ? 'Back in your notes' : 'Hidden. See Filter > Hidden', () => mark(n.id, { hidden: !!n.hidden }));
  };
  const { featured, rest } = useMemo(() => feed(state.notes, sort, f), [state.notes, sort, f]);

  const groups = useMemo(() => {
    if (sort === 'az') return rest.length ? [{ label: 'A–Z', notes: rest }] : [];
    const out: { label: string; notes: Note[] }[] = [];
    for (const n of rest) {
      const label = bucket(sort === 'edited' ? n.updatedAt : n.createdAt, now);
      const g = out.find((x) => x.label === label);
      if (g) g.notes.push(n);
      else out.push({ label, notes: [n] });
    }
    return out;
  }, [rest, sort, now]);

  let idx = 0;
  const label = tag ? (f === 'pinned' ? 'Pinned' : f === 'hidden' ? 'Hidden' : '#' + tag) : null;

  return (
    <Screen
      title={
        <Rise style={{ flex: 1 }}>
          <T v="label" style={{ fontSize: 15 }}>{greeting(new Date(now).getHours())}</T>
          <T v="h1" style={{ fontSize: 30, lineHeight: 34, letterSpacing: -1 }} numberOfLines={1}>{state.name || 'there'}</T>
        </Rise>
      }
      right={<IconBtn icon="options-outline" label="Sort and filter" onPress={() => setFilterOpen(true)} dot={!!tag || sort !== 'newest'} />}>
      <View style={{ gap: S(3), marginTop: -S(1) }}>
        <Segment<Kind> value={kind} options={KINDS} onChange={(k) => nav.setFilter(k)} />
        {label ? (
          <Pressable onPress={() => nav.setFilter('')} scale={0.96} style={st.active} accessibilityRole="button" accessibilityLabel={`Clear filter ${label}`}>
            <T v="label" color={C.text} style={{ fontFamily: F.bodyMed }}>{label}</T>
            <T v="label">Clear</T>
          </Pressable>
        ) : null}
      </View>

      {featured ? <Featured note={featured} onPress={() => openNote(featured.id)} onLongPress={() => star(featured)} onPlay={() => { const v = attachmentsOf(featured, 'voice')[0]; if (v) nav.openMemo(featured.id, v.id); }} /> : null}

      {groups.length ? (
        <View key={`${f}|${sort}`} style={{ gap: S(5) }}>
          {groups.map((g) => (
            <View key={g.label} style={{ gap: S(2) }}>
              <Caps label={g.label} right={`${g.notes.length} note${g.notes.length > 1 ? 's' : ''}`} style={{ marginBottom: S(1) }} />
              {g.notes.map((n) => (
                <SwipeRow key={n.id} onDelete={() => { remove(n.id); nav.toast('Moved to Recently deleted', () => restore(n.id)); }} onRight={() => hide(n)} rightLabel={n.hidden ? 'Unhide' : 'Hide'}>
                  <FeedCard note={n} i={idx++} onPress={() => openNote(n.id)} onLongPress={() => star(n)} />
                </SwipeRow>
              ))}
            </View>
          ))}
        </View>
      ) : featured ? null : (
        f === 'hidden' ? (
        <Empty icon="eye-off-outline" title="No hidden notes" body="Swipe a note right in the feed to hide it." />
      ) : (
        <Empty icon="create-outline" title={notes.length ? 'Nothing here' : 'No notes yet'} body={notes.length ? 'No notes match this filter.' : 'Tap + to write, record or save something.'} />
      )
      )}

      <Sheet open={filterOpen} onClose={() => setFilterOpen(false)}>
        <View style={{ gap: S(4) }}>
          <T v="h2">Sort <T v="h2" color={C.muted}>and filter</T></T>
          <View style={{ gap: S(2) }}>
            <T v="caps">Sort by</T>
            <Segment<Sort> value={sort} options={SORTS} onChange={(s) => set((x) => ({ ...x, sort: s }))} />
          </View>
          <View style={{ gap: S(2) }}>
            <T v="caps">Show</T>
            <View style={st.wrap}>
              <Chip label="Everything" on={!tag} onPress={() => { nav.setFilter(kind); setFilterOpen(false); }} />
              <Chip label="Pinned" icon="star-outline" on={f === 'pinned'} onPress={() => { nav.setFilter(f === 'pinned' ? '' : 'pinned'); setFilterOpen(false); }} />
              <Chip label={hiddenCount ? `Hidden · ${hiddenCount}` : 'Hidden'} icon="eye-off-outline" on={f === 'hidden'} onPress={() => { nav.setFilter(f === 'hidden' ? '' : 'hidden'); setFilterOpen(false); }} />
              {tags.map((x) => (
                <Chip key={x.tag} label={'#' + x.tag} on={f === x.tag} onPress={() => { nav.setFilter(f === x.tag ? '' : x.tag); setFilterOpen(false); }} />
              ))}
            </View>
          </View>
        </View>
      </Sheet>
    </Screen>
  );
}

const st = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: S(2) },
  active: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 40, paddingHorizontal: S(4), borderRadius: 14, borderWidth: 1, borderColor: C.line },
});
