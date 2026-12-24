// Today's patients. Names stay in memory only: they are never written to disk, logged or put on
// the public site, and they are gone after the day ends or the server stops.
// Only how full each day is (one number) is kept in data/plno.json for the public overview.
import { randomBytes } from 'node:crypto';
import { addDays, dayPlan, openDays, pragueNow } from '../public/assets/status.js';
import { level, share } from '../public/assets/day.js';
import { sampleDay } from './sample-day.mjs';
import { isDraft } from './render.mjs';
import { Invalid } from './validate.mjs';

const DAYS_AHEAD = 10;

/** Public overview: { '2027-01-04': 0 | 1 | 2 }. In the draft, days without real data get sample ones. */
export function busyLevels(data, shares, date = new Date()) {
  const out = {};
  for (const { iso, intervals } of openDays(data, date, DAYS_AHEAD)) {
    if (Object.hasOwn(shares, iso)) out[iso] = level(shares[iso]);
    else if (isDraft(data)) out[iso] = level(share(sampleDay(data, iso, intervals), intervals));
  }
  return out;
}

const lists = new Map(); // iso -> { items, sample }
function forgetPast() {
  const { iso } = pragueNow();
  for (const day of lists.keys()) if (day < iso) lists.delete(day);
}
setInterval(forgetPast, 10 * 60e3).unref();

const newId = () => randomBytes(6).toString('hex');
const line = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function getDay(data, iso) {
  forgetPast();
  const { intervals } = dayPlan(data, iso);
  if (lists.has(iso)) return { iso, intervals, ...lists.get(iso) };
  const sample = isDraft(data);
  return { iso, intervals, sample, items: sample ? sampleDay(data, iso, intervals) : [] };
}

export function getDays(data) {
  const { iso } = pragueNow();
  const days = openDays(data, new Date(), DAYS_AHEAD).map((d) => d.iso);
  if (!days.includes(iso)) days.unshift(iso);
  return days.slice(0, DAYS_AHEAD).map((d) => getDay(data, d));
}

export function checkDate(iso) {
  const today = pragueNow().iso;
  if (Number.isNaN(Date.parse(iso)) || iso < today || iso > addDays(today, 120)) throw new Invalid('Tenhle den už upravit nejde.');
}

/** Replaces one day's list. Returns the share of opening hours that is booked. */
export function setDay(data, iso, input) {
  checkDate(iso);
  if (!Array.isArray(input) || !input.length || input.length > 80) throw new Invalid('V seznamu má být 1 až 80 pacientů.');
  const items = input.map((x) => {
    const minutes = Number(x?.minutes);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(x?.time) || !line(x.name, 80)) throw new Invalid('Na každém řádku má být čas a jméno.');
    if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) throw new Invalid('Návštěva má trvat 5 až 480 minut.');
    return { id: newId(), time: x.time, minutes, name: line(x.name, 80), service: line(x.service, 80), done: x.done === true };
  }).sort((a, b) => a.time.localeCompare(b.time));
  lists.set(iso, { items, sample: false });
  return share(items, dayPlan(data, iso).intervals);
}

export function tick(data, iso, id, done) {
  checkDate(iso);
  const day = getDay(data, iso);
  const item = day.items.find((x) => x.id === id);
  if (!item) throw new Invalid('Tenhle řádek už v seznamu není. Obnovte stránku.');
  item.done = done === true;
  lists.set(iso, { items: day.items, sample: day.sample });
}

export const clearDay = (iso) => lists.delete(iso);
