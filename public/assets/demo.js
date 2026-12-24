// Draft only: a trial of the booking steps. Free times are made up and nothing leaves the page.
import { openDays, showDate, weekday, toMinutes, showTime, DAYS, pragueNow } from './status.js';
import { toTime } from './day.js';
import { celebrate, TOOTH } from './motion.js';

const data = JSON.parse(document.getElementById('live-data').textContent);
const form = document.getElementById('demo');
const summary = document.querySelector('[data-summary]');
const now = new Date(Date.now() + (window.previewShift || 0));
const pick = { service: Number(new URLSearchParams(location.search).get('sluzba')) || 0, iso: null, time: null };
if (!data.services[pick.service]) pick.service = 0;

function el(tag, props = {}, ...children) {
  const { class: cls, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (cls) node.className = cls;
  node.append(...children);
  return node;
}
const dayName = (iso) => `${DAYS[weekday(iso)]} ${showDate(iso)}`;

/** The fuller the day, the fewer free times. The same day always looks the same. */
function freeTimes({ iso, intervals }, minutes) {
  const keep = [2, 4, 9][data.busy[iso] ?? 1];
  const today = pragueNow(now);
  const out = [];
  for (const [a, b] of intervals) {
    for (let t = toMinutes(a), i = Number(iso.slice(8)); t + minutes <= toMinutes(b); t += 30, i += 7) {
      if ((i * 13) % 10 < 10 - keep && (iso !== today.iso || t > today.minutes)) out.push(toTime(t));
    }
  }
  return out;
}

const step = (title, ...children) => el('fieldset', {}, el('legend', { textContent: title }), ...children);

function choice(name, text, checked, onchange, disabled = false) {
  const input = el('input', { type: 'radio', name, checked, disabled, onchange });
  return el('label', { class: 'pick' }, input, el('span', { textContent: text }));
}

const times = el('div', { class: 'demo-days' });
const details = step('Kdo přijde?',
  el('p', { textContent: 'Podle telefonu vás ordinace pozná jako svého pacienta.' }),
  el('div', { class: 'demo-fields' },
    el('label', {}, 'Jméno a příjmení', el('input', { type: 'text', value: 'Jana Ukázková' })),
    el('label', {}, 'Mobil', el('input', { type: 'tel', value: '+420 000 000 000' }))),
  el('button', { class: 'button', textContent: 'Potvrdit termín nanečisto' }));

function showTimes() {
  const service = data.services[pick.service];
  const days = openDays(data, now, 9).map((d) => ({ ...d, free: freeTimes(d, service.minutes) })).filter((d) => d.free.length).slice(0, service.urgent ? 2 : 4);
  times.replaceChildren(...days.map((d) => el('div', {},
    el('b', { textContent: dayName(d.iso) }),
    el('div', { class: 'picks' }, ...d.free.slice(0, 8).map((t) =>
      choice('cas', showTime(t), false, () => { Object.assign(pick, { iso: d.iso, time: t }); update(); }))))));
}

function update() {
  const service = data.services[pick.service];
  details.hidden = !pick.time;
  summary.replaceChildren(el('b', { textContent: service.name }), el('br'),
    pick.time ? `${dayName(pick.iso)} v ${showTime(pick.time)}, asi ${service.minutes} minut` : 'Čas zatím nevybraný.');
}

form.replaceChildren(
  step('S čím přijdete?', el('div', { class: 'picks' }, ...data.services.map((s, i) =>
    choice('sluzba', s.name, i === pick.service, () => { Object.assign(pick, { service: i, iso: null, time: null }); showTimes(); update(); })))),
  step('Kdy se vám to hodí?', times), details);
showTimes();
update();

/** A tooth with a tick on an enamel disc. As it stands here it is finished; the movement only leads to it. */
const RAYS = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5, at = (r) => `${(60 + r * Math.sin(a)).toFixed(1)} ${(60 - r * Math.cos(a)).toFixed(1)}`; return `<path pathLength="1" d="M${at(50)}L${at(64)}"/>`; }).join('');
const DONE = `<svg class="done-picture" viewBox="0 0 120 120" aria-hidden="true"><defs><clipPath id="done-clip"><circle cx="60" cy="60" r="44"/></clipPath></defs>
  <g class="done-rays">${RAYS}</g><circle class="done-disc" cx="60" cy="60" r="44"/>
  <g clip-path="url(#done-clip)"><g transform="translate(60 61) scale(.86) translate(-60 -56.5)"><path class="done-tooth" d="${TOOTH}"/></g></g>
  <g transform="translate(60 61) scale(.86) translate(-60 -56.5)"><path class="done-tick" pathLength="1" d="M47 45L56.500 54.500L74.500 35"/></g></svg>`;

form.onsubmit = (e) => {
  e.preventDefault();
  const heading = el('h2', { textContent: 'Hotovo, zatím nanečisto', tabIndex: -1 });
  const done = el('div', { class: 'demo-done', innerHTML: DONE });
  const picture = done.firstElementChild;
  done.append(heading,
    el('p', { class: 'demo-when', textContent: `${data.services[pick.service].name}, ${dayName(pick.iso)} v ${showTime(pick.time)}.` }),
    el('p', { textContent: 'Doopravdy by se teď termín objevil v kalendáři ordinace. Potvrdí ho sama, nebo automaticky, podle nastavení v XDENTu.' }),
    el('p', {}, el('a', { href: 'objednani.html', textContent: 'Zpět na objednání' })));
  form.replaceChildren(done);
  form.scrollIntoView({ block: 'nearest' }); // the form was longer than this answer
  if (form.getBoundingClientRect().top < 0) form.scrollIntoView();
  heading.focus({ preventScroll: true });
  celebrate(picture);
};
