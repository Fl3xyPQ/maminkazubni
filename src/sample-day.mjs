// Made-up appointments for the draft. The same day always gives the same list.
import { toMinutes } from '../public/assets/status.js';
import { toTime } from '../public/assets/day.js';

const NAMES = ['Ukázková Jana', 'Vzorný Petr', 'Zkušební Marie', 'Příkladný Tomáš', 'Vzorná Eliška', 'Ukázkový Josef', 'Zkušební Karel',
  'Příkladná Hana', 'Vzorný Matěj', 'Ukázková Lenka', 'Zkušební Alena', 'Příkladný Jiří', 'Vzorná Tereza', 'Ukázkový Pavel'];

export function sampleDay(data, iso, intervals) {
  let seed = [...iso].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const random = () => { // mulberry32
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
  const target = [0.35, 0.62, 0.8, 0.97][Math.floor(random() * 4)];
  const services = data.booking.services;
  if (!services.length) return [];
  const items = [];
  let n = Math.floor(random() * NAMES.length);
  for (const [a, b] of intervals) {
    let t = toMinutes(a);
    while (t < toMinutes(b) - 15) {
      const s = services[Math.floor(random() * services.length)];
      const minutes = Math.ceil(s.minutes / 10) * 10;
      if (random() < target && t + minutes <= toMinutes(b)) {
        items.push({ id: `u${items.length}`, time: toTime(t), minutes, name: NAMES[n++ % NAMES.length], service: s.name, done: false });
        t += minutes;
      } else t += 30;
    }
  }
  return items;
}
