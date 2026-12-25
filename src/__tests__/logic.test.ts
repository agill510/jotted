import { describe, expect, it } from '@jest/globals';
import { linkTitle, normalizeUrl } from '../lib/attach';
import { bars, clock, summarize, toAction } from '../lib/summarize';
import { attachmentsOf, cleanTag, displayTitle, hasFiles, kindOf, isBlank, matches, preview, progress, purgeOld, streak, tagCounts, toMarkdown, words, DAY_MS } from '../lib/notes';
import type { Note } from '../lib/types';
import { feedIds } from '../lib/feed';

const note = (p: Partial<Note> = {}): Note => ({ id: Math.random().toString(36), title: '', body: '', items: null, tags: [], pinned: false, createdAt: 0, updatedAt: 0, ...p });

describe('notes', () => {
  it('uses the first line as a title when there is none', () => {
    const n = note({ body: '\nFirst line\nSecond line' });
    expect(displayTitle(n)).toBe('First line');
    expect(preview(n)).toBe('Second line');
    expect(displayTitle(note())).toBe('Untitled');
  });
  it('knows a blank note', () => {
    expect(isBlank(note({ items: [{ id: 'a', text: ' ', done: false }] }))).toBe(true);
    expect(isBlank(note({ tags: ['x'] }))).toBe(false);
  });
  it('searches title, body, items and tags', () => {
    const n = note({ title: 'Groceries', items: [{ id: 'a', text: 'Oat milk', done: false }], tags: ['home'] });
    expect(matches(n, 'oat groc')).toBe(true);
    expect(matches(n, '#home')).toBe(true);
    expect(matches(n, 'beer')).toBe(false);
  });
  it('counts words and checklist progress', () => {
    const n = note({ title: 'Two words', items: [{ id: 'a', text: 'one', done: true }, { id: 'b', text: 'two', done: false }, { id: 'c', text: '', done: true }] });
    expect(words(n)).toBe(4);
    expect(progress(n)).toEqual({ done: 1, total: 2 });
  });
  it('tidies tags and counts them, ignoring deleted notes', () => {
    expect(cleanTag('#Funny Ideas!')).toBe('funny-ideas');
    const ns = [note({ tags: ['a', 'b'] }), note({ tags: ['a'] }), note({ tags: ['b'], deletedAt: 5 })];
    expect(tagCounts(ns)).toEqual([{ tag: 'a', count: 2 }, { tag: 'b', count: 1 }]);
  });
  it('purges notes deleted over 30 days ago', () => {
    const now = 100 * DAY_MS;
    const ns = [note({ deletedAt: now - 31 * DAY_MS }), note({ deletedAt: now - DAY_MS }), note()];
    expect(purgeOld(ns, now)).toHaveLength(2);
  });
  it('counts a writing streak', () => {
    const now = new Date(2026, 11, 10, 12).getTime();
    const ns = [0, 1, 2, 4].map((d) => note({ createdAt: now - d * DAY_MS, updatedAt: now - d * DAY_MS }));
    expect(streak(ns, now)).toBe(3);
  });
  it('exports Markdown with checklists', () => {
    const md = toMarkdown([note({ title: 'List', items: [{ id: 'a', text: 'Milk', done: true }] })]);
    expect(md).toContain('# List');
    expect(md).toContain('- [x] Milk');
  });
});

describe('voice memos', () => {
  const segs = [
    { t: 1, text: 'So the plan is Hakone first for two nights and then the train into Tokyo.' },
    { t: 9, text: 'We need to book the ryokan this week before it fills up.' },
    { t: 20, text: 'The ramen list lives in this note so add every ramen place people recommend.' },
    { t: 31, text: 'I have to buy the JR pass before March.' },
  ];
  it('picks out actions that sound like to-dos', () => {
    const s = summarize(segs)!;
    expect(s.actions.map((a) => a.text)).toEqual(['Book the ryokan this week before it fills up', 'Buy the JR pass before March']);
    expect(s.summary.length).toBeGreaterThan(20);
    expect(s.points.every((p) => !/need to|have to/i.test(p))).toBe(true);
  });
  it('turns sentences into short actions', () => {
    expect(toAction("Let's schedule user testing.")).toBe('Schedule user testing');
    expect(toAction('Okay, I really need to call mom')).toBe('Call mom');
  });
  it('has nothing to summarize without words', () => {
    expect(summarize([])).toBeNull();
  });
  it('formats lengths and squeezes waveforms', () => {
    expect(clock(134.4)).toBe('2:14');
    expect(clock(5)).toBe('0:05');
    const b = bars([0, 1, 0.5, 0.2], 2);
    expect(b).toEqual([1, 0.5]);
    expect(bars([], 3)).toHaveLength(3);
  });
});

describe('attachments', () => {
  it('reads links typed without https', () => {
    expect(normalizeUrl('japan-guide.com/e/e5200.html')).toBe('https://japan-guide.com/e/e5200.html');
    expect(normalizeUrl('not a link')).toBeNull();
    expect(normalizeUrl('localhost')).toBeNull();
    expect(linkTitle('https://www.site.com/blog/best-ryokans-in-hakone')).toBe('Best ryokans in hakone');
    expect(linkTitle('https://www.site.com/')).toBe('site.com');
  });
  it('knows what a note is and keeps attached notes', () => {
    const voice = { id: 'v', kind: 'voice' as const, createdAt: 0, duration: 3, levels: [], segs: [], marks: [], summary: null };
    const link = { id: 'l', kind: 'link' as const, createdAt: 0, url: 'https://a.com', title: 'A' };
    expect(kindOf(note({ attachments: [link, voice] }))).toBe('voice');
    expect(kindOf(note({ attachments: [link] }))).toBe('link');
    expect(hasFiles(note({ attachments: [voice] }))).toBe(false);
    expect(attachmentsOf(note({ attachments: [link, voice] }), 'link')).toHaveLength(1);
    expect(isBlank(note({ attachments: [voice] }))).toBe(false);
    expect(displayTitle(note({ attachments: [voice] }))).toBe('Voice memo');
    expect(toMarkdown([note({ title: 'T', attachments: [link] })])).toContain('A: https://a.com');
  });
});

describe('feed order', () => {
  const a = note({ id: 'a', createdAt: 1 });
  const b = note({ id: 'b', createdAt: 2, pinned: true });
  const c = note({ id: 'c', createdAt: 3 });
  const h = note({ id: 'h', createdAt: 4, hidden: true });
  const all = [a, b, c, h];
  it('puts the pinned note first, then newest, and leaves hidden notes out', () => {
    expect(feedIds(all, 'newest', '')).toEqual(['b', 'c', 'a']);
  });
  it('shows only hidden notes under Hidden', () => {
    expect(feedIds(all, 'newest', 'hidden')).toEqual(['h']);
    expect(feedIds(all, 'newest', 'pinned')).toEqual(['b']);
  });
});
