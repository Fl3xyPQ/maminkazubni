// Keeps the plate, notices and pain routing correct while the page is open.
import { changePlate, intro, start as startMotion } from './motion.js';
import { plate, signLength, status, painRoute, reopening, phoneHours, announcedClosure, showRange, weekday, pragueNow, toMinutes } from './status.js';

const data = JSON.parse(document.getElementById('live-data').textContent);
const $ = (sel) => document.querySelector(sel);
const set = (sel, text) => { const el = $(sel); if (el && el.textContent !== text) el.textContent = text; };
const showPhone = (phone) => phone.replace(/^\+420\s*/, '');
const tel = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;

// The draft panel can preview another moment; on the finished site the shift is always zero.
const clock = () => new Date(Date.now() + (window.previewShift || 0));

function update() {
  const now = clock();
  const s = status(data, now);

  const sign = $('[data-plate]');
  if (sign) {
    const v = plate(data, now);
    const write = () => {
      sign.dataset.state = v.state;
      set('[data-plate-label]', v.label);
      set('[data-plate-big]', v.big);
      $('[data-plate-big]').style.setProperty('--chars', signLength(v.big));
      set('[data-plate-sub]', v.sub);
    };
    if (sign.dataset.live && sign.dataset.state !== v.state) changePlate(sign, write); else write();
    sign.dataset.live = 'true';
  }

  const notice = $('[data-notice]');
  if (notice) {
    const c = announcedClosure(data, now);
    notice.hidden = !c;
    if (c) {
      set('[data-notice-reason]', c.reason);
      set('[data-notice-range]', showRange(c.from, c.to));
      const sub = c.substitute;
      $('[data-notice-sub]').hidden = !sub?.name;
      if (sub?.name) {
        set('[data-sub-name]', sub.name);
        set('[data-sub-address]', sub.address);
        set('[data-sub-phone]', showPhone(sub.phone));
        $('[data-sub-phone]').href = tel(sub.phone);
      }
    }
  }

  const { iso } = pragueNow(now);
  document.querySelectorAll('[data-until]').forEach((x) => { x.hidden = x.dataset.until < iso || x.dataset.from > iso; });
  const shown = (list) => Boolean(list?.querySelector('[data-until]:not([hidden])'));
  const changes = $('[data-changes]');
  if (changes) changes.hidden = !shown(changes);
  const none = $('[data-no-closures]');
  if (none) none.hidden = shown($('.closures'));
  const busy = $('[data-busy]');
  if (busy && !s.plan.intervals.some(([, end]) => toMinutes(end) > s.minutes)) busy.querySelector(`[data-until="${iso}"]`)?.setAttribute('hidden', '');
  if (busy) busy.hidden = !busy.querySelector('li:not([hidden])');

  const phone = phoneHours(data, now);
  document.querySelectorAll('[data-call]').forEach((el) => {
    el.dataset.call = phone.open ? 'open' : 'closed';
    el.querySelector('[data-call-hours]').textContent = phone.text;
  });

  const dockCall = $('[data-dock-call]');
  if (dockCall) dockCall.hidden = !phone.open;

  const week = $('.week');
  if (week) {
    week.querySelectorAll('tr').forEach((tr) => {
      // The regular hours are highlighted only when they really apply today.
      const today = Number(tr.dataset.day) === weekday(iso) && !s.plan.closure && !s.plan.change && !s.plan.holiday;
      tr.classList.toggle('today', today);
      tr.querySelector('.now')?.remove();
      const track = tr.querySelector('.track');
      const start = Number(week.dataset.start), end = Number(week.dataset.end);
      if (today && track && s.state === 'open' && s.minutes >= start && s.minutes <= end) {
        const line = document.createElement('span');
        line.className = 'now';
        line.style.left = `${((s.minutes - start) / (end - start)) * 100}%`;
        track.append(line);
      }
    });
  }

  const routes = document.querySelectorAll('[data-route]');
  if (routes.length) {
    const route = painRoute(data, now);
    routes.forEach((el) => {
      el.hidden = !(el.dataset.route === route || (route === 'substitute' && el.dataset.route === 'emergency'));
    });
    const heading = $('[data-route="emergency"] h2');
    if (heading) heading.firstChild.textContent = route === 'substitute' ? 'O víkendu a ve svátek ' : 'Máme zavřeno ';
    const next = reopening(data, now);
    set('[data-reopening]', next && `U nás otevíráme ${next}.`);
    const sub = s.plan.closure?.substitute;
    set('[data-dock-route]', { practice: 'Ošetříme vás u nás', substitute: `Zastupuje nás ${sub?.name}`, emergency: 'Máme zavřeno, pomůže pohotovost' }[route]);
    if (route === 'substitute') {
      const name = document.createElement('b');
      name.textContent = sub.name;
      const phone = document.createElement('a');
      phone.className = 'phone';
      phone.href = tel(sub.phone);
      phone.textContent = showPhone(sub.phone);
      $('[data-route-sub]').replaceChildren(name, document.createElement('br'), sub.address, document.createElement('br'), phone);
    }
  }
}

update();
setInterval(update, 20_000);
startMotion();

document.querySelector('[data-preview-state]')?.addEventListener('click', () => {
  const open = status(data, clock()).state === 'open';
  let shift = 0;
  // Look ahead in half-hour steps for the first moment with the other state.
  for (let i = 0; i < 48 * 60; i++) {
    shift = i * 18e5;
    if ((status(data, new Date(Date.now() + shift)).state === 'open') !== open) break;
  }
  window.previewShift = shift;
  if ($('[data-plate]').getBoundingClientRect().bottom < 0) scrollTo({ top: 0 }); // the sign is what changes
  sessionStorage.setItem('previewShift', shift);
  update();
});
// Draft only: replay the arrival.
$('[data-play-intro]')?.addEventListener('click', () => {
  if ($('.plate-main')) { scrollTo({ top: 0 }); intro(); } else { sessionStorage.setItem('playIntro', '1'); location.href = $('.name').href; }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) update(); });

// A link such as bolest.html#otok opens that advice.
const target = location.hash && document.getElementById(location.hash.slice(1));
if (target?.tagName === 'DETAILS') target.open = true;
