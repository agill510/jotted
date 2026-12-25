import { MON, time12 } from './dates';
import type { Attachment, AttachmentKind, Note } from './types';

export const DAY_MS = 86400000;
export const TRASH_DAYS = 30;

export const live = (notes: Note[]) => notes.filter((n) => !n.deletedAt);
export const trashed = (notes: Note[]) => notes.filter((n) => n.deletedAt).sort((a, b) => (b.deletedAt ?? 0) - (a.deletedAt ?? 0));

/** Newest edit first. */
export const byRecent = (a: Note, b: Note) => b.updatedAt - a.updatedAt;

/** Nothing typed at all: such a note is dropped when its editor closes. */
export const isBlank = (n: Note) => !n.title.trim() && !n.body.trim() && !(n.items ?? []).some((i) => i.text.trim()) && n.tags.length === 0 && !(n.attachments ?? []).length;

/** Title to show: the typed title, else the first line of the body, else "Untitled". */
export function displayTitle(n: Note) {
  if (n.title.trim()) return n.title.trim();
  const first = n.body.split('\n').find((l) => l.trim()) ?? n.items?.find((i) => i.text.trim())?.text;
  if (first?.trim()) return first.trim();
  const a = n.attachments?.[0];
  if (a?.kind === 'voice') return 'Voice memo';
  if (a?.kind === 'link') return a.title || a.url;
  if (a?.kind === 'file') return a.name;
  if (a?.kind === 'image') return 'Photo';
  return 'Untitled';
}

export const attachmentsOf = <K extends AttachmentKind>(n: Note, kind: K) => (n.attachments ?? []).filter((a): a is Extract<Attachment, { kind: K }> => a.kind === kind);

/** What a note mostly is, for its icon and the feed filters. */
export function kindOf(n: Note): 'voice' | 'image' | 'link' | 'file' | 'list' | 'note' {
  const a = n.attachments ?? [];
  if (a.some((x) => x.kind === 'voice')) return 'voice';
  if (a.some((x) => x.kind === 'image')) return 'image';
  if (a.some((x) => x.kind === 'file')) return 'file';
  if (n.items) return 'list';
  if (a.some((x) => x.kind === 'link')) return 'link';
  return 'note';
}

/** Has photos, links or files. */
export const hasFiles = (n: Note) => (n.attachments ?? []).some((a) => a.kind !== 'voice');

/** A short text preview under the title (skips the line already used as the title). */
export function preview(n: Note) {
  const lines = n.body.split('\n').map((l) => l.trim()).filter(Boolean);
  if (!n.title.trim()) lines.shift();
  const text = lines.join(' ');
  if (text) return text;
  if (n.items?.length) return n.items.filter((i) => i.text.trim()).slice(0, 3).map((i) => i.text.trim()).join(', ');
  const v = attachmentsOf(n, 'voice')[0];
  if (v?.summary?.summary) return v.summary.summary;
  if (v?.segs.length) return v.segs.map((x) => x.text).join(' ');
  const l = attachmentsOf(n, 'link')[0];
  if (l) return l.url.replace(/^https?:\/\/(www\.)?/, '');
  const f = attachmentsOf(n, 'file');
  if (f.length) return f.map((x) => x.name).join(', ');
  return '';
}

export const words = (n: Note) => {
  const all = [n.title, n.body, ...(n.items ?? []).map((i) => i.text)].join(' ').trim();
  return all ? all.split(/\s+/).length : 0;
};

export const progress = (n: Note) => {
  const items = (n.items ?? []).filter((i) => i.text.trim());
  return { done: items.filter((i) => i.done).length, total: items.length };
};

/** Every word of the query must appear somewhere in the note (title, body, items or tags). */
export function matches(n: Note, q: string) {
  const hay = [n.title, n.body, ...(n.items ?? []).map((i) => i.text), ...n.tags.map((t) => '#' + t), ...(n.attachments ?? []).map((a) => (a.kind === 'voice' ? a.segs.map((x) => x.text).join(' ') : a.kind === 'link' ? `${a.title ?? ''} ${a.url}` : a.kind === 'file' ? a.name : ''))].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w.replace(/^#/, '')));
}

/** Tags in use with their note counts, most used first. */
export function tagCounts(notes: Note[]) {
  const m = new Map<string, number>();
  for (const n of live(notes)) for (const t of n.tags) m.set(t, (m.get(t) ?? 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([tag, count]) => ({ tag, count }));
}

/** "funny Ideas!" -> "funny-ideas" */
export const cleanTag = (t: string) => t.toLowerCase().replace(/^#+/, '').trim().replace(/\s+/g, '-').replace(/[^a-z0-9\-_]/g, '').slice(0, 24);

/** Drop notes that have been in Recently deleted for 30 days. */
export const purgeOld = (notes: Note[], now = Date.now()) => notes.filter((n) => !n.deletedAt || now - n.deletedAt < TRASH_DAYS * DAY_MS);

/** "Just now", "12 min ago", "3:40 PM", "Yesterday", "Mon", "Dec 3", "Dec 3, 2025". */
export function when(ts: number, now = Date.now()) {
  const d = new Date(ts);
  const n = new Date(now);
  const s = (now - ts) / 1000;
  if (s < 60) return 'Just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const sameDay = d.toDateString() === n.toDateString();
  if (sameDay) return time12(d);
  const y = new Date(now - DAY_MS);
  if (d.toDateString() === y.toDateString()) return 'Yesterday';
  if (now - ts < 6 * DAY_MS) return d.toLocaleDateString(undefined, { weekday: 'short' });
  const base = `${MON[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === n.getFullYear() ? base : `${base}, ${d.getFullYear()}`;
}

/** Days in a row (ending today or yesterday) with at least one note written or edited. */
export function streak(notes: Note[], now = Date.now()) {
  const days = new Set(live(notes).flatMap((n) => [new Date(n.createdAt).toDateString(), new Date(n.updatedAt).toDateString()]));
  let d = new Date(now);
  if (!days.has(d.toDateString())) d = new Date(now - DAY_MS);
  let c = 0;
  while (days.has(d.toDateString())) {
    c++;
    d = new Date(d.getTime() - DAY_MS);
  }
  return c;
}

/** All notes as one Markdown file, newest first. */
export function toMarkdown(notes: Note[]) {
  return live(notes)
    .sort(byRecent)
    .map((n) => {
      const parts = [`# ${displayTitle(n)}`, `_${new Date(n.updatedAt).toLocaleString()}${n.tags.length ? ' · ' + n.tags.map((t) => '#' + t).join(' ') : ''}_`];
      if (n.body.trim()) parts.push(n.body.trim());
      if (n.items?.length) parts.push(n.items.filter((i) => i.text.trim()).map((i) => `- [${i.done ? 'x' : ' '}] ${i.text.trim()}`).join('\n'));
      parts.push(...attachmentLines(n));
      return parts.join('\n\n');
    })
    .join('\n\n---\n\n') + '\n';
}

/** Plain text for sharing one note. */
export function toText(n: Note) {
  const parts = [displayTitle(n)];
  if (n.body.trim() && (n.title.trim() || n.body.trim() !== displayTitle(n))) parts.push(n.body.trim());
  if (n.items?.length) parts.push(n.items.filter((i) => i.text.trim()).map((i) => `${i.done ? '☑' : '☐'} ${i.text.trim()}`).join('\n'));
  parts.push(...attachmentLines(n));
  return parts.join('\n\n');
}

/** Links, file names and memo transcripts as text, for export and sharing. */
export function attachmentLines(n: Note) {
  const out: string[] = [];
  for (const a of n.attachments ?? []) {
    if (a.kind === 'link') out.push(`${a.title ? a.title + ': ' : ''}${a.url}`);
    else if (a.kind === 'file') out.push(`📎 ${a.name}`);
    else if (a.kind === 'voice') {
      const t = a.segs.map((x) => x.text.trim()).filter(Boolean).join(' ');
      if (a.summary?.summary) out.push(`Voice memo summary: ${a.summary.summary}`);
      if (t) out.push(`Voice memo transcript: ${t}`);
    }
  }
  return out;
}
