import { uid } from './dates';
import type { MemoSummary, Seg } from './types';

/**
 * A plain on-phone summary of a transcript: no server, no AI service.
 * Sentences that sound like a to-do become action items; the sentences that share the most
 * important words with the rest become the summary and key points.
 */
const STOP = new Set(
  'a an the and or but so if then than to of in on at for from by with about as into over after before is are was were be been being am i me my we our you your he she it its they them their this that these those there here what which who when where why how all any some no not do does did done have has had just really very also too can could will would should shall may might must get got go going gonna like um uh yeah okay ok so well right know think mean kind sort thing things one two lot much more most up down out off again still even only'.split(
    ' '
  )
);

const ACTION =
  /\b(need to|needs to|have to|has to|got to|gotta|must|should|remember to|don'?t forget|let'?s|lets|to-?do|book|buy|call|email|text|send|schedule|pick up|finish|follow up|order|pay|reply|ask|check|fix|plan to|going to|gonna)\b/i;

export function sentences(text: string) {
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.split(' ').length >= 3);
}

const tidy = (s: string) => {
  let t = s.trim().replace(/^(and|so|but|okay|ok|um|uh|also|then)\b[,\s]*/i, '');
  t = t.charAt(0).toUpperCase() + t.slice(1);
  return /[.!?]$/.test(t) ? t : t + '.';
};

/** "I need to book the ryokan this week." -> "Book the ryokan this week" */
export function toAction(s: string) {
  let t = s.trim().replace(/[.!?]+$/, '');
  t = t.replace(/^(and|so|but|okay|ok|um|uh|also|then)\b[,\s]*/i, '');
  t = t.replace(/^(i|we|you)\s+(really\s+)?(need to|have to|got to|gotta|must|should|am going to|are going to|'?m going to|'?re going to|gonna|plan to)\s+/i, '');
  t = t.replace(/^(remember to|don'?t forget to|let'?s|lets)\s+/i, '');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const words = (s: string) => s.toLowerCase().match(/[a-z0-9']+/g)?.filter((w) => w.length > 2 && !STOP.has(w)) ?? [];

export function summarize(segs: Seg[]): MemoSummary | null {
  const text = segs.map((s) => s.text.trim()).filter(Boolean).join(' ');
  const all = sentences(/[.!?]/.test(text) ? text : segs.map((s) => s.text.trim()).filter(Boolean).join('. '));
  if (!all.length) return null;

  const freq = new Map<string, number>();
  for (const s of all) for (const w of new Set(words(s))) freq.set(w, (freq.get(w) ?? 0) + 1);
  const score = (s: string) => {
    const ws = words(s);
    if (!ws.length) return 0;
    return ws.reduce((a, w) => a + (freq.get(w) ?? 0), 0) / Math.sqrt(ws.length);
  };

  const acts = all.filter((s) => ACTION.test(s));
  const actions = [...new Set(acts.map(toAction))].slice(0, 6).map((text) => ({ id: uid(), text, done: false }));

  const ranked = all.map((s, i) => ({ s, i, v: score(s) })).sort((a, b) => b.v - a.v || a.i - b.i);
  const top = ranked.slice(0, 2).sort((a, b) => a.i - b.i);
  const used = new Set(top.map((x) => x.i));
  const points = ranked
    .filter((x) => !used.has(x.i) && !ACTION.test(x.s))
    .slice(0, 3)
    .sort((a, b) => a.i - b.i)
    .map((x) => tidy(x.s));

  return { summary: top.map((x) => tidy(x.s)).join(' '), points, actions };
}

export const transcriptText = (segs: Seg[]) => segs.map((s) => s.text.trim()).filter(Boolean).join(' ');

/** 134 -> "2:14" */
export const clock = (sec: number) => {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/** Squeeze many loudness samples into n bars (0..1). */
export function bars(levels: number[], n: number) {
  if (!levels.length) return Array.from({ length: n }, () => 0.08);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * levels.length) / n);
    const b = Math.max(a + 1, Math.floor(((i + 1) * levels.length) / n));
    let m = 0;
    for (let j = a; j < b && j < levels.length; j++) m = Math.max(m, levels[j]);
    out.push(Math.max(0.08, Math.min(1, m)));
  }
  return out;
}
