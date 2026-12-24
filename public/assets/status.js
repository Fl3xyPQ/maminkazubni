// Opening-hours logic. Shared by the server, the public pages, the staff form and the tests.
// All decisions use Prague time, whatever time zone the visitor's device is in.

export const DAYS = ['pondělí', 'úterý', 'středa', 'čtvrtek', 'pátek', 'sobota', 'neděle'];
export const ON_DAY = ['v pondělí', 'v úterý', 've středu', 've čtvrtek', 'v pátek', 'v sobotu', 'v neděli'];
const MONTHS = ['ledna', 'února', 'března', 'dubna', 'května', 'června', 'července', 'srpna', 'září', 'října', 'listopadu', 'prosince'];

const pragueFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function pragueNow(date = new Date()) {
  const p = Object.fromEntries(pragueFormat.formatToParts(date).map((x) => [x.type, x.value]));
  return { iso: `${p.year}-${p.month}-${p.day}`, minutes: Number(p.hour) * 60 + Number(p.minute) };
}

const toUTC = (iso) => Date.parse(`${iso}T00:00:00Z`);
export const addDays = (iso, n) => new Date(toUTC(iso) + n * 864e5).toISOString().slice(0, 10);
export const daysBetween = (a, b) => Math.round((toUTC(b) - toUTC(a)) / 864e5);
export const weekday = (iso) => (new Date(toUTC(iso)).getUTCDay() + 6) % 7; // 0 = Monday
export const toMinutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
export const showTime = (t) => t.replace(/^0/, '');
export const showDate = (iso) => `${Number(iso.slice(8))}. ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
export const showRange = (from, to) => {
  if (from === to) return showDate(from);
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))}.–${showDate(to)}`;
  return `${showDate(from)} – ${showDate(to)}`;
};

function easterSunday(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return `${year}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
}

const FIXED = {
  '01-01': 'Nový rok', '05-01': 'Svátek práce', '05-08': 'Den vítězství',
  '07-05': 'Den Cyrila a Metoděje', '07-06': 'Den Jana Husa', '09-28': 'Den české státnosti',
  '10-28': 'Den vzniku Československa', '11-17': 'Den boje za svobodu a demokracii',
  '12-24': 'Štědrý den', '12-25': '1. svátek vánoční', '12-26': '2. svátek vánoční',
};

export function holiday(iso) {
  const fixed = FIXED[iso.slice(5)];
  if (fixed) return fixed;
  const easter = easterSunday(Number(iso.slice(0, 4)));
  if (iso === addDays(easter, -2)) return 'Velký pátek';
  if (iso === addDays(easter, 1)) return 'Velikonoční pondělí';
  return null;
}

/** What happens on one calendar day. A closure beats a one-day change, which beats a holiday. */
export function dayPlan(data, iso) {
  const closure = data.closures.find((c) => c.from <= iso && iso <= c.to);
  if (closure) return { intervals: [], closure };
  const change = data.changes.find((c) => c.date === iso);
  if (change) return { intervals: change.intervals, change };
  const name = holiday(iso);
  if (name && data.closedOnHolidays) return { intervals: [], holiday: name };
  return { intervals: data.hours[weekday(iso)] };
}

export function nextOpening(data, iso, minutes) {
  for (let i = 0; i < 400; i++) {
    const day = addDays(iso, i);
    const slot = dayPlan(data, day).intervals.find(([from]) => i > 0 || toMinutes(from) > minutes);
    if (slot) return { iso: day, time: slot[0], inDays: i };
  }
  return null;
}

/** The current state: open | later (opens later today) | closed */
export function status(data, date = new Date()) {
  const { iso, minutes } = pragueNow(date);
  const plan = dayPlan(data, iso);
  const current = plan.intervals.find(([a, b]) => toMinutes(a) <= minutes && minutes < toMinutes(b));
  const next = nextOpening(data, iso, minutes);
  let state = 'closed';
  if (current) state = 'open';
  else if (next && next.inDays === 0) state = 'later';
  return { state, iso, minutes, plan, current, next };
}

/** Roughly how many letters wide the big word is, so the sign can size it. Words with a capital and no spaces run wider. */
export const signLength = (big) => big.length + (/[\d\s]/.test(big) ? 0 : 1);

/** The words on the plate. */
export function plate(data, date = new Date()) {
  const s = status(data, date);
  const today = `${DAYS[weekday(s.iso)]} ${showDate(s.iso)}`;
  const Today = today[0].toUpperCase() + today.slice(1);

  if (s.state === 'open') {
    const later = s.plan.intervals.find(([a]) => toMinutes(a) >= toMinutes(s.current[1]));
    return {
      state: 'open', label: 'Právě ordinujeme, dnes do', big: showTime(s.current[1]),
      sub: later ? `Po pauze pokračujeme od ${showTime(later[0])} do ${showTime(later[1])}.` : Today,
    };
  }
  if (s.state === 'later') {
    const isBreak = s.plan.intervals.some(([, b]) => toMinutes(b) <= s.minutes);
    const end = s.plan.intervals.at(-1)[1];
    return {
      state: 'closed', label: isBreak ? 'Máme pauzu, pokračujeme v' : 'Dnes otevíráme v',
      big: showTime(s.next.time), sub: `${Today}, ordinujeme do ${showTime(end)}`,
    };
  }

  const c = s.plan.closure;
  const why = c ? `${c.reason}. ` : s.plan.holiday ? `${s.plan.holiday}. ` : '';
  if (!s.next) return { state: 'closed', label: why.trim() || 'Teď máme', big: 'Zavřeno', sub: '' };

  const { iso, time, inDays } = s.next;
  const at = `od ${showTime(time)}`;
  if (inDays === 1) return { state: 'closed', label: `${why || 'Máme zavřeno. '}Zítra otevíráme v`, big: showTime(time), sub: Today };
  const label = `${why || 'Máme zavřeno. '}Otevíráme`;
  const on = ON_DAY[weekday(iso)];
  if (inDays < 7) return { state: 'closed', label, big: on, sub: `${showDate(iso)} ${at}` };
  return { state: 'closed', label, big: showDate(iso), sub: `${on} ${at}` };
}

/** For example "v pondělí 4. ledna od 8:00". */
export function reopening(data, date = new Date()) {
  const { next } = status(data, date);
  if (!next) return '';
  return `${next.inDays === 1 ? 'zítra' : ON_DAY[weekday(next.iso)]} ${showDate(next.iso)} od ${showTime(next.time)}`;
}

/** The current closure, or the nearest one that should already be announced. */
export function announcedClosure(data, date = new Date()) {
  const { iso } = pragueNow(date);
  return upcomingClosures(data, date).find((c) => daysBetween(iso, c.from) <= data.announceDays) || null;
}

export function upcomingClosures(data, date = new Date()) {
  const { iso } = pragueNow(date);
  return data.closures.filter((c) => c.to >= iso).sort((a, b) => a.from.localeCompare(b.from));
}

/** One-day changes from today on. Those inside a closure do not count, the closure wins. */
export function upcomingChanges(data, date = new Date()) {
  const { iso } = pragueNow(date);
  return data.changes.filter((c) => c.date >= iso && dayPlan(data, c.date).change).sort((a, b) => a.date.localeCompare(b.date));
}
export const changeText = ({ intervals }) => (intervals.length
  ? `výjimečně ordinujeme ${intervals.map(([a, b]) => `${showTime(a)}–${showTime(b)}`).join(' a ')}` : 'výjimečně zavřeno');

/** Where a patient in pain should turn now: practice | substitute | emergency */
export function painRoute(data, date = new Date()) {
  const s = status(data, date);
  if (s.state !== 'closed') return 'practice';
  return s.plan.closure?.substitute?.name ? 'substitute' : 'emergency';
}

/** When someone picks up the phone. Saves patients from ringing an empty practice. */
export function phoneHours(data, date = new Date()) {
  const s = status(data, date);
  if (s.state === 'open') return { open: true, text: `Zvedáme dnes do ${showTime(s.current[1])}` };
  if (!s.next) return { open: false, text: 'Teď nezvedáme' };
  const { iso, time, inDays } = s.next;
  const day = inDays === 0 ? 'dnes' : inDays === 1 ? 'zítra' : inDays < 7 ? ON_DAY[weekday(iso)] : showDate(iso);
  return { open: false, text: `Zvedneme ${day} od ${showTime(time)}` };
}

/** The next days with opening hours, today included until it ends. */
export function openDays(data, date = new Date(), count = 10) {
  const { iso, minutes } = pragueNow(date);
  const days = [];
  for (let i = 0; i < 120 && days.length < count; i++) {
    const day = addDays(iso, i);
    const { intervals } = dayPlan(data, day);
    if (intervals.some(([, end]) => i > 0 || toMinutes(end) > minutes)) days.push({ iso: day, intervals });
  }
  return days;
}
export const shortDay = (iso) => `${['po', 'út', 'st', 'čt', 'pá', 'so', 'ne'][weekday(iso)]} ${Number(iso.slice(8))}. ${Number(iso.slice(5, 7))}.`;
