import { attachmentsOf, displayTitle, hasFiles, live } from './notes';
import type { Note, Sort } from './types';

export const ORDER: Record<Sort, (a: Note, b: Note) => number> = {
  newest: (a, b) => b.createdAt - a.createdAt,
  oldest: (a, b) => a.createdAt - b.createdAt,
  edited: (a, b) => b.updatedAt - a.updatedAt,
  az: (a, b) => displayTitle(a).localeCompare(displayTitle(b), undefined, { sensitivity: 'base' }),
};

/** Does a note pass the feed filter ('' all, 'voice', 'lists', 'files', 'pinned', 'hidden' or a tag)? */
export const passes = (n: Note, f: string) =>
  f === 'hidden' ? !!n.hidden : n.hidden ? false : f === 'voice' ? attachmentsOf(n, 'voice').length > 0 : f === 'lists' ? !!n.items : f === 'files' ? hasFiles(n) : f === 'pinned' ? n.pinned : f ? n.tags.includes(f) : true;

/** The feed as shown: the pinned note on top (only with no filter), then the rest in sort order. */
export function feed(notes: Note[], sort: Sort, f: string) {
  const shown = live(notes).sort(ORDER[sort]).filter((n) => passes(n, f));
  const featured = !f ? shown.find((n) => n.pinned) : undefined;
  return { featured, rest: shown.filter((n) => n !== featured) };
}

/** Note ids in the order the feed shows them, for swiping between notes. */
export function feedIds(notes: Note[], sort: Sort, f: string) {
  const { featured, rest } = feed(notes, sort, f);
  return (featured ? [featured, ...rest] : rest).map((n) => n.id);
}
