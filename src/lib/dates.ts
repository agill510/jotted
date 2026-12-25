export const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day as YYYY-MM-DD. */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const fromKey = (k: string) => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MON = MONTHS.map((m) => m.slice(0, 3));

/** Build a rough date from an optional month (0-11) and year. */
export function roughKey(month: number | null, year: number | null): string | null {
  if (year != null && month != null) return `${year}-${pad(month + 1)}`;
  if (year != null) return String(year);
  if (month != null) return `--${pad(month + 1)}`;
  return null;
}

/** Sort key, newest first: unknown day sorts after known days in its month, unknown month after its year's months. */
export const sortKey = (k: string | null) => (!k || k.startsWith('--') ? '' : k.length === 4 ? `${k}-00` : k.length === 7 ? `${k}-00` : k);

/** "Today", "Yesterday", "Mar 4", "March 2024", "Sometime in 2024", "March, year unknown", or "Date unknown". */
export function niceDay(k: string | null, now = new Date()) {
  if (!k) return 'Date unknown';
  if (k.startsWith('--')) return `${MONTHS[Number(k.slice(2)) - 1]}, year unknown`;
  if (k.length === 4) return `Sometime in ${k}`;
  if (k.length === 7) return `${MONTHS[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
  if (k === dayKey(now)) return 'Today';
  if (k === dayKey(addDays(now, -1))) return 'Yesterday';
  const d = fromKey(k);
  const base = `${MON[d.getMonth()]} ${d.getDate()}`;
  return d.getFullYear() === now.getFullYear() ? base : `${base}, ${d.getFullYear()}`;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

/** The current time (a function so event handlers can call it without tripping the purity lint). */
export const nowMs = () => Date.now();

/** "9:41 AM", always 12-hour. */
export const time12 = (d: Date) => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
