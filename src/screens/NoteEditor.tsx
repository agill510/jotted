import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { FadeOut, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { pickFiles, pickImages } from '../lib/attach';
import { saveFile } from '../lib/backup';
import { time12, uid } from '../lib/dates';
import { dockBottom } from '../lib/env';
import { feedIds } from '../lib/feed';
import { useNav } from '../lib/nav';
import { attachmentsOf, cleanTag, displayTitle, progress, tagCounts, toText, words } from '../lib/notes';
import { useStore } from '../lib/store';
import type { Attachment, Item, Note } from '../lib/types';
import { FileRow, ImageGrid, LinkRow, VoiceCard, Viewer } from '../ui/Attachments';
import { Btn, Chip, Confirm, Icon, IconBtn, Pill, Sheet, T } from '../ui/kit';
import { LinkSheet } from '../ui/LinkSheet';
import { Animated, Grow, Pop, Press as Pressable, Reveal, Rise, useDismiss, usePager, usePresence } from '../ui/motion';
import { stamp } from '../ui/NoteCards';
import { C, F, R, S } from '../ui/theme';

/**
 * The full-screen note. Everything saves as you type. A note left completely empty is dropped on close.
 * It rises from slightly below with a fade.
 */
export default function NoteEditor({ id, onClose }: { id: string | null; onClose: () => void }) {
  const [mounted, p] = usePresence(!!id, 220);
  const nav = useNav();
  const [last, setLast] = useState<string | null>(id);
  // Set when the user swipes to a neighbour, so the next note slides in from that side.
  const [step, setStep] = useState<{ id: string; dir: 1 | -1 } | null>(null);
  if (id && id !== last) setLast(id);
  const style = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ translateY: interpolate(p.value, [0, 1], [40, 0]) }, { scale: interpolate(p.value, [0, 1], [0.97, 1]) }] }));
  if (!mounted || !last) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { zIndex: 50, backgroundColor: C.bg }, style]}>
      <Editor key={last} id={last} onClose={onClose} from={step?.id === last ? step.dir : 0} onStep={(nid, dir) => { setStep({ id: nid, dir }); nav.open(nid); }} />
    </Animated.View>
  );
}

function Editor({ id, onClose, from, onStep }: { id: string; onClose: () => void; from: 0 | 1 | -1; onStep: (id: string, dir: 1 | -1) => void }) {
  const { state, update, mark, remove, restore, create, dropIfBlank, attach, detach } = useStore();
  const nav = useNav();
  const insets = useSafeAreaInsets();
  const note = state.notes.find((n) => n.id === id);
  const [more, setMore] = useState(false);
  const [tagOpen, setTagOpen] = useState(false);
  const [tag, setTag] = useState('');
  const [bodyH, setBodyH] = useState(0);
  const [linkOpen, setLinkOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<Extract<Attachment, { kind: 'image' }> | null>(null);
  const [drop, setDrop] = useState<Attachment | null>(null);
  const [fresh] = useState(() => (note ? !note.title && !note.body && !(note.attachments ?? []).length && Date.now() - note.createdAt < 3000 : false));
  const focusItem = useRef<string | null>(null);
  const swipe = useDismiss('x', () => {
    dropIfBlank(id);
    onClose();
  });
  // Swipe left/right for the next/previous note, in the order the feed shows them.
  const sort = state.sort ?? 'newest';
  let ids = feedIds(state.notes, sort, nav.filter);
  if (!ids.includes(id)) ids = feedIds(state.notes, sort, note?.hidden ? 'hidden' : '');
  const at = ids.indexOf(id);
  const pager = usePager(
    (d) => {
      const nid = ids[at + d];
      if (!nid) return;
      dropIfBlank(id);
      onStep(nid, d);
    },
    (d) => at >= 0 && !!ids[at + d],
    from,
    { off: () => more || tagOpen || linkOpen || !!view || !!drop }
  );
  const itemRefs = useRef<Record<string, { focus: () => void } | null>>({});

  useEffect(() => {
    if (focusItem.current) {
      itemRefs.current[focusItem.current]?.focus();
      focusItem.current = null;
    }
  });

  if (!note) return null;
  const set = (patch: Partial<Note>) => update(id, patch);
  const close = () => {
    dropIfBlank(id);
    onClose();
  };

  // Checklist editing
  const items = note.items;
  const setItems = (xs: Item[] | null) => set({ items: xs });
  const addItem = (after?: number) => {
    const it = { id: uid(), text: '', done: false };
    const xs = [...(items ?? [])];
    xs.splice(after == null ? xs.length : after + 1, 0, it);
    focusItem.current = it.id;
    setItems(xs);
  };
  const toggleList = () => {
    if (items) {
      const lines = items.filter((i) => i.text.trim()).map((i) => i.text.trim());
      set({ items: null, body: [note.body.trim(), ...lines].filter(Boolean).join('\n') });
    } else {
      const lines = note.body.split('\n').map((l) => l.replace(/^\s*([-*•]|\[ ?x?\])\s*/i, '').trim()).filter(Boolean);
      const xs = lines.length ? lines.map((text) => ({ id: uid(), text, done: false })) : [{ id: uid(), text: '', done: false }];
      focusItem.current = xs[xs.length - 1].id;
      set({ items: xs, body: '' });
    }
  };

  const addTag = () => {
    const t = cleanTag(tag);
    if (t && !note.tags.includes(t)) set({ tags: [...note.tags, t] });
    setTag('');
    setTagOpen(false);
  };
  const suggestions = tagCounts(state.notes).map((x) => x.tag).filter((t) => !note.tags.includes(t) && (!tag || t.startsWith(cleanTag(tag)))).slice(0, 6);

  const addPhotos = async () => {
    setBusy(true);
    try {
      const a = await pickImages();
      if (a.length) attach(id, a);
    } finally {
      setBusy(false);
    }
  };
  const addFiles = async () => {
    setBusy(true);
    try {
      const r = await pickFiles();
      if (r.files.length) attach(id, r.files);
      if (r.tooBig) nav.toast(`${r.tooBig} file${r.tooBig > 1 ? 's are' : ' is'} over 25 MB`);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setMore(false);
    const text = toText(note);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      if (navigator.share) {
        try {
          await navigator.share({ title: displayTitle(note), text });
          return;
        } catch (e) {
          if ((e as Error)?.name === 'AbortError') return;
        }
      }
      try {
        await navigator.clipboard.writeText(text);
        nav.toast('Copied to clipboard');
        return;
      } catch {}
    }
    await saveFile(`${cleanTag(displayTitle(note)) || 'note'}.txt`, text, 'text/plain', 'public.plain-text', displayTitle(note)).catch(() => {});
  };

  const del = () => {
    setMore(false);
    remove(id);
    onClose();
    nav.toast('Moved to Recently deleted', () => restore(id));
  };

  const dup = () => {
    setMore(false);
    const nid = create();
    // Copies share the stored files' keys only for links and thumbnails; recordings and files stay with the original.
    const keep = (note.attachments ?? []).filter((a) => a.kind === 'link').map((a) => ({ ...a, id: uid() }));
    update(nid, { title: note.title ? `${note.title} copy` : '', body: note.body, items: note.items?.map((i) => ({ ...i, id: uid() })) ?? null, tags: note.tags, attachments: keep });
    nav.open(nid);
  };

  const pr = progress(note);
  const wc = words(note);
  const voices = attachmentsOf(note, 'voice');
  const imgs = attachmentsOf(note, 'image');
  const links = attachmentsOf(note, 'link');
  const files = attachmentsOf(note, 'file');
  const nAtt = (note.attachments ?? []).length;
  const crumb = note.tags[0] ? note.tags[0].charAt(0).toUpperCase() + note.tags[0].slice(1) : note.items ? 'Checklist' : voices.length ? 'Voice' : 'Note';
  const bottom = dockBottom(insets.bottom);

  return (
    <Animated.View {...swipe.handlers} style={[{ flex: 1, backgroundColor: C.bg }, swipe.style]}>
    <Animated.View {...pager.handlers} style={[{ flex: 1, backgroundColor: C.bg }, pager.style]}>
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[st.head, { paddingTop: insets.top + S(2) }]}>
        <IconBtn icon="chevron-back" label="Back to notes" kind="plain" onPress={close} />
        <Pill label={crumb} />
        <View style={{ flex: 1 }} />
        <Pop on={note.pinned}>
          <IconBtn icon={note.pinned ? 'star' : 'star-outline'} label={note.pinned ? 'Unpin' : 'Pin'} kind="plain" onPress={() => set({ pinned: !note.pinned })} />
        </Pop>
        <IconBtn icon="ellipsis-horizontal" label="More" kind="plain" onPress={() => setMore(true)} />
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: S(5), paddingTop: S(2), paddingBottom: bottom + S(30), gap: S(3) }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <TextInput
          value={note.title}
          onChangeText={(title) => set({ title })}
          placeholder="Title"
          placeholderTextColor={C.faint}
          style={st.title}
          autoFocus={fresh}
          multiline
          blurOnSubmit
          returnKeyType="next"
          onSubmitEditing={() => (items ? addItem(-1) : undefined)}
        />
        <T v="small" style={{ marginTop: -S(2) }}>
          {stamp(note.updatedAt)}
          {nAtt ? ` · ${nAtt} attachment${nAtt > 1 ? 's' : ''}` : ''}
          {wc ? ` · ${wc} words` : ''}
        </T>

        <Rise i={1} fade style={st.tags}>
          {note.tags.map((t) => (
            <Pressable key={t} onPress={() => set({ tags: note.tags.filter((x) => x !== t) })} scale={0.92} style={st.tag} accessibilityLabel={`Remove tag ${t}`}>
              <Text style={st.tagText}>#{t}</Text>
              <Icon name="close" size={12} color={C.muted} />
            </Pressable>
          ))}
          {tagOpen ? (
            <View style={[st.tag, { backgroundColor: C.glass, borderColor: C.glass }]}>
              <Text style={[st.tagText, { color: C.muted }]}>#</Text>
              <TextInput value={tag} onChangeText={setTag} autoFocus placeholder="tag" placeholderTextColor={C.faint} style={st.tagInput} autoCapitalize="none" autoCorrect={false} returnKeyType="done" onSubmitEditing={addTag} onBlur={() => (tag.trim() ? addTag() : setTagOpen(false))} />
            </View>
          ) : (
            <Pressable onPress={() => setTagOpen(true)} scale={0.92} style={st.tag} accessibilityRole="button" accessibilityLabel="Add a tag">
              <Text style={[st.tagText, { color: C.muted }]}>+ tag</Text>
            </Pressable>
          )}
        </Rise>
        <Reveal open={tagOpen && suggestions.length > 0}>
          <View style={[st.tags, { paddingBottom: S(1) }]}>
            {suggestions.map((t) => (
              <Chip key={t} label={'#' + t} onPress={() => { set({ tags: [...note.tags, t] }); setTag(''); setTagOpen(false); }} />
            ))}
          </View>
        </Reveal>

        {!items || note.body ? (
          <TextInput
            value={note.body}
            onChangeText={(body) => set({ body })}
            placeholder={items ? 'Add a note…' : 'Start writing…'}
            placeholderTextColor={C.faint}
            style={[st.body, { height: Math.max(items || nAtt ? 30 : 220, bodyH) }]}
            multiline
            scrollEnabled={false}
            textAlignVertical="top"
            onContentSizeChange={(e) => {
              const h = Math.ceil(e.nativeEvent.contentSize.height);
              setBodyH((old) => (Math.abs(old - h) > 2 ? h : old));
            }}
          />
        ) : null}

        {items ? (
          <Rise key="list" fade style={{ gap: 0 }}>
            {pr.total ? (
              <View style={st.bar}>
                <Grow axis="width" value={(pr.done / pr.total) * 100} style={st.fill} />
              </View>
            ) : null}
            {items.map((it, i) => (
              <Rise key={it.id} fade exiting={FadeOut.duration(160)} style={st.item}>
                <Pressable onPress={() => setItems(items.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))} scale={0.8} hitSlop={8} accessibilityRole="checkbox" accessibilityState={{ checked: it.done }}>
                  <Pop on={it.done}>
                    <View style={[st.check, it.done && { backgroundColor: C.ink }]}>{it.done ? <Icon name="checkmark" size={14} color="#fff" /> : null}</View>
                  </Pop>
                </Pressable>
                <TextInput
                  ref={(r) => {
                    itemRefs.current[it.id] = r;
                  }}
                  value={it.text}
                  onChangeText={(text) => setItems(items.map((x) => (x.id === it.id ? { ...x, text } : x)))}
                  placeholder="List item"
                  placeholderTextColor={C.faint}
                  style={[st.itemText, it.done && { color: C.muted, textDecorationLine: 'line-through' }]}
                  blurOnSubmit={false}
                  returnKeyType="next"
                  onSubmitEditing={() => addItem(i)}
                  onKeyPress={(e) => {
                    if (e.nativeEvent.key === 'Backspace' && !it.text && items.length > 1) {
                      const prev = items[i - 1] ?? items[i + 1];
                      focusItem.current = prev?.id ?? null;
                      setItems(items.filter((x) => x.id !== it.id));
                    }
                  }}
                />
                <Pressable onPress={() => setItems(items.filter((x) => x.id !== it.id))} hitSlop={8} scale={0.85} accessibilityLabel="Remove item">
                  <Icon name="close" size={16} color={C.faint} />
                </Pressable>
              </Rise>
            ))}
            <Pressable onPress={() => addItem()} style={[st.item, { borderBottomWidth: 0 }]} scale={0.97} accessibilityRole="button">
              <View style={[st.check, { borderColor: C.faint, borderStyle: 'dashed' }]}>
                <Icon name="add" size={14} color={C.muted} />
              </View>
              <T v="label" style={{ flex: 1 }}>Add item</T>
            </Pressable>
          </Rise>
        ) : null}

        {nAtt ? (
          <View style={{ gap: S(2), marginTop: S(1) }}>
            {voices.map((a) => (
              <Rise key={a.id} fade exiting={FadeOut.duration(180)}>
                <VoiceCard a={a} onOpen={() => nav.openMemo(id, a.id)} onLong={() => setDrop(a)} />
              </Rise>
            ))}
            {imgs.length ? <ImageGrid imgs={imgs} onOpen={setView} onLong={setDrop} /> : null}
            {links.map((a) => (
              <Rise key={a.id} fade exiting={FadeOut.duration(180)}>
                <LinkRow a={a} onLong={() => setDrop(a)} />
              </Rise>
            ))}
            {files.map((a) => (
              <Rise key={a.id} fade exiting={FadeOut.duration(180)}>
                <FileRow a={a} onLong={() => setDrop(a)} onMissing={() => nav.toast('This file is on another device')} />
              </Rise>
            ))}
            <T v="small" style={{ textAlign: 'center', marginTop: S(1) }}>Press and hold an attachment to remove it.</T>
          </View>
        ) : null}
      </ScrollView>

      <View style={[st.tools, { paddingBottom: bottom }]}>
        <IconBtn icon="mic-outline" label="Record a voice memo" size={48} dot onPress={() => nav.record(id)} />
        <IconBtn icon="image-outline" label="Add photos" size={48} onPress={addPhotos} disabled={busy} />
        <IconBtn icon="link-outline" label="Add a link" size={48} onPress={() => setLinkOpen(true)} />
        <IconBtn icon="attach-outline" label="Attach files" size={48} onPress={addFiles} disabled={busy} />
        <IconBtn icon={items ? 'document-text-outline' : 'checkbox-outline'} label={items ? 'Turn into text' : 'Turn into a checklist'} size={48} onPress={toggleList} />
        <Pressable onPress={close} scale={0.95} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Done">
          <View style={st.done}>{busy ? <ActivityIndicator color="#fff" /> : <Text style={st.doneText}>Done</Text>}</View>
        </Pressable>
      </View>

      <LinkSheet open={linkOpen} onClose={() => setLinkOpen(false)} onAdd={(a) => attach(id, [a])} />
      <Viewer img={view} onClose={() => setView(null)} onRemove={(a) => setDrop(a)} />
      <Confirm open={!!drop} title={drop?.kind === 'voice' ? 'Delete this voice memo?' : 'Remove this attachment?'} body={drop && drop.kind !== 'link' ? 'It will be deleted from this phone.' : undefined} yes="Remove" danger onYes={() => drop && detach(id, drop.id)} onClose={() => setDrop(null)} />

      <Sheet open={more} onClose={() => setMore(false)}>
        <View style={{ gap: S(2) }}>
          <T v="h2" numberOfLines={1}>{displayTitle(note)}</T>
          <T v="small" style={{ marginBottom: S(2) }}>
            Created {new Date(note.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}, {time12(new Date(note.createdAt))} · {wc} words
          </T>
          <Btn label="Share" icon="share-outline" kind="soft" onPress={share} />
          <Btn label="Duplicate" icon="copy-outline" kind="soft" onPress={dup} />
          <Btn label={note.hidden ? 'Unhide' : 'Hide from feed'} icon={note.hidden ? 'eye-outline' : 'eye-off-outline'} kind="soft" onPress={() => { setMore(false); mark(id, { hidden: !note.hidden }); nav.toast(note.hidden ? 'Back in your notes' : 'Hidden. Find it under Filter > Hidden', () => mark(id, { hidden: !!note.hidden })); }} />
          <Btn label="Delete" icon="trash-outline" kind="danger" onPress={del} />
        </View>
      </Sheet>
    </KeyboardAvoidingView>
    </Animated.View>
    </Animated.View>
  );
}

const web = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : null;

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: S(3), gap: S(1), paddingBottom: S(1) },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 30, paddingHorizontal: S(3), borderRadius: R.pill, borderWidth: 1, borderColor: C.line },
  tagText: { fontFamily: F.bodyMed, fontSize: 13, color: C.text },
  tagInput: { fontFamily: F.bodyMed, fontSize: 13, minWidth: 70, height: 28, padding: 0, color: C.text, ...web },
  title: { fontFamily: F.display, fontSize: 34, lineHeight: 38, letterSpacing: -1.3, padding: 0, color: C.text, ...web },
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 25, padding: 0, color: '#262626', ...web },
  bar: { height: 3, borderRadius: 2, overflow: 'hidden', marginBottom: S(1), backgroundColor: C.line },
  fill: { height: '100%', backgroundColor: C.ink },
  item: { flexDirection: 'row', alignItems: 'center', gap: S(3), minHeight: 48, borderBottomWidth: 1, borderColor: C.line },
  check: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.6, borderColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  itemText: { flex: 1, fontFamily: F.body, fontSize: 16, paddingVertical: S(2), color: C.text, ...web },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: S(4), paddingTop: S(3), borderTopWidth: 1, borderColor: C.line, backgroundColor: C.bg },
  done: { height: 48, borderRadius: 15, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  doneText: { fontFamily: F.bodyMed, fontSize: 15, color: '#fff' },
});
