// One day's appointments: how full it is, where the free gaps are, and reading a pasted list.
// Shared by the server, the staff page and the tests.
import { toMinutes } from './status.js';

export const LEVELS = ['Dost místa', 'Pár míst', 'Skoro plno'];
export const level = (share) => (share < 0.6 ? 0 : share < 0.85 ? 1 : 2);
export const toTime = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

/** Free stretches of at least `min` minutes within opening hours. */
export function gaps(items, intervals, min = 15) {
  const out = [];
  for (const [a, b] of intervals) {
    let from = toMinutes(a);
    const end = toMinutes(b);
    for (const x of [...items].sort((p, q) => p.time.localeCompare(q.time))) {
      const start = toMinutes(x.time);
      if (start >= end) break;
      if (start - from >= min) out.push({ from: toTime(from), to: toTime(start), minutes: start - from });
      from = Math.max(from, start + x.minutes);
    }
    if (end - from >= min) out.push({ from: toTime(from), to: toTime(end), minutes: end - from });
  }
  return out;
}

/** Booked part of the opening hours, 0 to 1. */
export function share(items, intervals) {
  const total = intervals.reduce((s, [a, b]) => s + toMinutes(b) - toMinutes(a), 0);
  const free = gaps(items, intervals, 1).reduce((s, g) => s + g.minutes, 0);
  return total ? (total - free) / total : 0;
}

/** Reads lines such as "8:30 Nováková Jana, prohlídka" or "8:30-9:00<tab>Novák Petr<tab>kaz". */
export function parseList(text) {
  const items = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const line = raw.replace(/\b\d{1,2}\.\s?\d{1,2}\.(\s?\d{4})?/g, ' '); // dates look like times
    const m = /(\d{1,2})[:.](\d{2})(?:\s*(?:[-–]|do)\s*(\d{1,2})[:.](\d{2}))?\s*[;,|\t]?\s*(.+)$/.exec(line);
    if (!m) continue;
    const start = Number(m[1]) * 60 + Number(m[2]);
    const end = m[3] ? Number(m[3]) * 60 + Number(m[4]) : 0;
    if (start >= 1440 || Number(m[2]) > 59) continue;
    const [name, ...rest] = m[5].split(/\s*[\t;,|]\s*|\s{2,}/).filter(Boolean);
    if (!name) continue;
    items.push({ time: toTime(start), minutes: end > start ? end - start : 0, name: name.trim().slice(0, 80), service: rest.join(', ').slice(0, 80), done: false });
  }
  items.sort((a, b) => a.time.localeCompare(b.time));
  // Without an end time, a visit lasts until the next one, half an hour at most.
  items.forEach((x, i) => {
    if (!x.minutes) x.minutes = Math.max(5, Math.min(30, items[i + 1] ? toMinutes(items[i + 1].time) - toMinutes(x.time) : 30));
  });
  return items;
}
