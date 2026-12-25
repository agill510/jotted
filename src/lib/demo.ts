import { uid } from './dates';
import { summarize } from './summarize';
import type { Attachment, Note, State } from './types';

const H = 3600000;

/** A grey placeholder photo (the preview has no real pictures). */
function photo(seed: number) {
  const tones = [
    ['#2A2A2A', '#8A8A8A', '#1A1A1A'],
    ['#D8D8D6', '#9C9C9A', '#5A5A58'],
    ['#4A4A4A', '#B5B5B3', '#262626'],
    ['#EDEDEB', '#C4C4C2', '#7A7A78'],
  ][seed % 4];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="270" viewBox="0 0 360 270"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${tones[0]}"/><stop offset="1" stop-color="${tones[1]}"/></linearGradient></defs><rect width="360" height="270" fill="url(#g)"/><circle cx="${250 - seed * 30}" cy="80" r="26" fill="${tones[1]}" opacity=".8"/><path d="M0 270 L0 190 L${80 + seed * 10} 120 L170 200 L${240 - seed * 8} 140 L360 215 L360 270 Z" fill="${tones[2]}"/></svg>`;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

const img = (seed: number): Attachment => ({ id: uid(), kind: 'image', createdAt: Date.now(), thumb: photo(seed), w: 360, h: 270 });

function voice(lines: [number, string][], duration: number): Attachment {
  const segs = lines.map(([t, text]) => ({ t, text }));
  const levels = Array.from({ length: 160 }, (_, i) => Math.abs(Math.sin(i * 1.7) * 0.55 + Math.sin(i * 0.37) * 0.35) + 0.05);
  return { id: uid(), kind: 'voice', createdAt: Date.now(), duration, levels, segs, marks: [41], summary: summarize(segs) };
}

/** Sample notes for the demo build (the real web app starts empty). */
export function demoState(now = Date.now()): Partial<State> {
  const n = (title: string, body: string, ago: number, extra: Partial<Note> = {}): Note => ({ id: uid(), title, body, items: null, tags: [], pinned: false, attachments: [], createdAt: now - ago * H - H, updatedAt: now - ago * H, ...extra });
  const items = (xs: [string, boolean][]) => xs.map(([text, done]) => ({ id: uid(), text, done }));
  return {
    onboarded: true,
    name: 'Anmol',
    notes: [
      n('Trip to Tokyo', 'Book the ryokan in Hakone before March fills up. Get the JR pass, and keep a list of every ramen place people swear by.', 40, {
        pinned: true,
        tags: ['travel'],
        attachments: [
          voice(
            [
              [2, 'So the plan is Hakone first for two nights and then the train into Tokyo.'],
              [11, 'We need to book the ryokan this week before it fills up.'],
              [24, 'The ramen list lives in this note so add every place people recommend.'],
              [36, 'I have to buy the JR pass before March.'],
              [44, 'Shibuya and Yanaka are the two neighborhoods we both want to walk around.'],
            ],
            47
          ),
          img(0),
          img(1),
          { id: uid(), kind: 'link', createdAt: now, url: 'https://www.japan-guide.com/e/e5200.html', title: 'Hakone travel guide' },
          { id: uid(), kind: 'file', createdAt: now, name: 'JR-pass-booking.pdf', size: 1240000, mime: 'application/pdf', blob: 'demo-none' },
        ],
      }),
      n('Call with Sam', '', 1.2, {
        tags: ['work'],
        attachments: [
          voice(
            [
              [3, 'Quick sync with Sam about the first quarter budget.'],
              [15, 'The budget is approved if we keep the launch scope small.'],
              [29, 'I need to send the deck by Friday.'],
              [52, 'Let’s schedule user testing for the week after launch.'],
              [70, 'Sam will check the vendor contract with legal.'],
            ],
            94
          ),
        ],
      }),
      n('Moodboard', '', 2.2, { tags: ['design'], attachments: [img(2), img(3), img(1), img(0), img(2)] }),
      n('Groceries', '', 3, { tags: ['home'], items: items([['Oat milk', true], ['Limes', false], ['Basmati rice', false], ['Coffee beans', true], ['Spinach', false]]) }),
      n('Reading', '', 4, { attachments: [{ id: uid(), kind: 'link', createdAt: now, url: 'https://arstechnica.com/gadgets/ambient-computing', title: 'Ambient computing is here' }] }),
      n('Portfolio launch plan', 'Ship the case study pages first, then the app studio grid. Keep the hero short: one line, one button.', 28, { tags: ['work'] }),
      n('', 'Remember: the best ideas show up on walks. Bring a pen.', 52, { tags: ['ideas'] }),
    ],
  };
}
