// Movement, built on GSAP. Everything here is optional: without GSAP, or when the visitor
// prefers reduced motion, panels open natively and the sign simply changes its text.
import { signLength } from './status.js';

const { gsap } = window;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const moves = () => Boolean(gsap) && !calm.matches && !document.hidden; // browsers pause animation in hidden tabs

gsap?.ticker.lagSmoothing(0); // on a slow device it drops frames instead of taking longer
let changing = null;
const settle = (t) => 1 - (1 - t) * Math.exp(-3 * t) * Math.cos(t * Math.PI * 4); // a pendulum coming to rest
const pendulum = '50% -26rem'; // the nail is high above, so the sign swings rather than turns

/** The old side (`was`, lying on top) is drawn up on its cords, the new one is let down and settles.
    The real sign is already correct underneath, so the hours are never missing. */
function change(sign, was, delay = 0) {
  gsap.ticker.tick(); // start from this moment, even if the page was busy until now
  sign.append(was);
  const up = -(sign.getBoundingClientRect().bottom + scrollY + 20);
  const others = document.querySelectorAll('.plate-small');
  changing = gsap.timeline({
    delay,
    onComplete() {
      was.remove();
      gsap.set([sign, ...others], { clearProps: 'transform,transformOrigin,transition,willChange' });
      changing = null;
    },
  })
    .set([sign, ...others], { transformOrigin: pendulum, transition: 'none', willChange: 'transform' }, 0)
    .to(sign, { y: 7, duration: 0.18, ease: 'sine.out' }, 0)
    .to(sign, { y: up, duration: 0.42, ease: 'power2.in' }, 0.18)
    .call(() => was.remove(), null, 0.6)
    .to(sign, { y: 0, duration: 0.85, ease: 'power3.out' }, 0.64)
    .fromTo(sign, { rotation: 1.6 }, { rotation: 0, duration: 2.4, ease: settle, immediateRender: false }, 0.64);
  // The neighbours, where there are any, feel the draught.
  if (others.length) changing.fromTo(others, { rotation: 0 }, { keyframes: [{ rotation: -0.35, duration: 0.3, ease: 'sine.out' }, { rotation: 0, duration: 1.5, ease: settle }], stagger: 0.09 }, 0.95);
}

/** A picture of the sign as it looks now, hidden from screen readers. */
function pictureOf(sign) {
  const was = document.createElement('div');
  was.className = `${sign.className} plate-was`;
  was.dataset.state = sign.dataset.state;
  was.setAttribute('aria-hidden', 'true');
  was.append(...[...sign.querySelectorAll('.plate-label, .plate-big, .plate-sub')].map((x) => x.cloneNode(true)));
  return was;
}

export function changePlate(sign, write) {
  changing?.progress(1);
  if (!moves()) { write(); return; }
  const was = pictureOf(sign);
  write();
  change(sign, was);
}

/** Panels roll out like a blind: the text is there from the start and the edge uncovers it. */
const folds = new WeakMap();
function setFold(details, open) { // returns how tall the open panel is
  const box = details.querySelector('.fold');
  folds.get(details)?.kill();
  const from = details.open ? box.offsetHeight : 0;
  details.open = true;
  details.classList.toggle('closing', !open);
  gsap.set(box, { height: 'auto' });
  const full = box.offsetHeight;
  gsap.set(box, { height: from, overflow: 'hidden' });
  folds.set(details, gsap.to(box, {
    height: open ? full : 0,
    duration: gsap.utils.clamp(0.35, 0.7, full / 550),
    ease: open ? 'power3.out' : 'power2.inOut',
    onComplete() {
      if (!open) details.open = false;
      details.classList.remove('closing');
      gsap.set(box, { clearProps: 'all' });
      folds.delete(details);
    },
  }));
  return full;
}

/** Moving the page itself. Any touch, wheel or key takes over at once: the visitor always has the last word. */
let gliding = null;
const letGo = () => { gliding?.kill(); gliding = null; };
for (const type of ['touchstart', 'wheel', 'keydown']) addEventListener(type, letGo, { passive: true });
const dockHeight = () => document.querySelector('[data-dock].shown')?.offsetHeight ?? 0;

/** Another panel closing above would pull the tapped row away. It stays under the finger instead,
    and moves up only as far as needed for its whole panel to be seen. */
const restingPlace = (row, top, panel) => Math.max(12, Math.min(top, innerHeight - dockHeight() - 16 - row.offsetHeight - panel));
function keepRow(row, top, panel) {
  letGo();
  const at = { top };
  gliding = gsap.to(at, {
    top: restingPlace(row, top, panel), duration: 0.75, ease: 'power3.out',
    onUpdate() {
      const off = row.getBoundingClientRect().top - at.top;
      if (Math.abs(off) >= 0.5) scrollBy({ top: off, behavior: 'instant' });
    },
  });
}

function glideTo(el) {
  letGo();
  const at = { y: scrollY };
  const y = Math.min(el.getBoundingClientRect().top + scrollY - 16, document.documentElement.scrollHeight - innerHeight);
  gliding = gsap.to(at, {
    y, duration: gsap.utils.clamp(0.45, 0.9, Math.abs(y - scrollY) / 1200), ease: 'power3.inOut',
    onUpdate: () => scrollTo({ top: at.y, behavior: 'instant' }),
  });
}

/** Phones: the signs rise from the bottom edge once the real ones are out of sight. */
function dock() {
  const bar = document.querySelector('[data-dock]');
  if (!bar) return;
  const where = document.getElementById('kam');
  const signs = where ?? [...document.querySelectorAll('.signs .plate-small, .page-head')].pop();
  gsap?.set(bar, { yPercent: 110 });
  let shown = false;
  const show = (on) => {
    if (on === shown) return;
    shown = on;
    if (on) bar.classList.add('shown');
    gsap?.killTweensOf(bar);
    if (!moves()) { gsap?.set(bar, { yPercent: on ? 0 : 110 }); bar.classList.toggle('shown', on); return; }
    gsap.to(bar, on
      ? { yPercent: 0, duration: 0.5, ease: 'power3.out' }
      : { yPercent: 110, duration: 0.3, ease: 'power2.in', onComplete: () => bar.classList.remove('shown') });
  };
  // The signs count as passed only above the screen. "Where to go" is offered only while it is still below.
  new IntersectionObserver(([x]) => show(!x.isIntersecting), { rootMargin: where ? '99999px 0px -30% 0px' : '0px 0px 99999px 0px' }).observe(signs);
  bar.querySelector('[data-to-where]')?.addEventListener('click', (e) => {
    if (!moves()) return; // the plain link jumps there
    e.preventDefault();
    where.focus({ preventScroll: true });
    glideTo(where);
  });
}

/** Each drawing acts out its problem once when opened, then returns to its resting picture. */
const act = {
  otok: (q) => gsap.timeline().fromTo(q('.t-gum'), { scaleY: 0.72 }, { scaleY: 1, transformOrigin: '50% 100%', duration: 0.9, ease: 'elastic.out(1, .5)' }),
  ulomeny: (q) => gsap.timeline().fromTo(q('.t-tooth:nth-of-type(2)'), { x: -13, y: 14, rotation: -8 }, { x: 0, y: 0, rotation: 0, duration: 0.7, ease: 'power3.out' }, 0.15),
  plomba: (q) => gsap.timeline().fromTo(q('.t-hole'), { scale: 0 }, { scale: 1, transformOrigin: '50% 0%', duration: 0.6, ease: 'back.out(2)' }, 0.15),
  krvaceni: (q) => gsap.timeline().fromTo(q('.t-drop'), { y: -22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, ease: 'bounce.out' }, 0.1),
  vyrazeny: (q) => gsap.timeline().fromTo(q('g'), { y: 34 }, { y: 0, duration: 0.8, ease: 'back.out(2.2)' }, 0.1),
};

function foldPanels() {
  document.querySelectorAll('details').forEach((details) => {
    if (!details.querySelector('.fold')) return;
    const group = details.getAttribute('name');
    const siblings = group ? [...document.querySelectorAll(`details[name="${group}"]`)] : [];
    const drawing = details.querySelector('.tooth');
    let acting = null;
    details.querySelector('summary').addEventListener('click', (e) => {
      const row = e.currentTarget, top = row.getBoundingClientRect().top;
      if (!moves()) { // the browser opens it, one at a time in a named group
        details.addEventListener('toggle', () => {
          if (details.open) scrollBy({ top: row.getBoundingClientRect().top - restingPlace(row, top, details.querySelector('.fold').offsetHeight), behavior: 'instant' });
        }, { once: true });
        return;
      }
      e.preventDefault();
      const open = !details.open || details.classList.contains('closing');
      if (open) {
        // Take over from the browser, which would close the other panel without movement.
        siblings.forEach((d) => d.removeAttribute('name'));
        siblings.filter((d) => d !== details && d.open && !d.classList.contains('closing')).forEach((d) => setFold(d, false));
      }
      const panel = setFold(details, open);
      if (open) keepRow(row, top, panel);
      if (open && drawing && act[details.id]) {
        acting?.progress(1);
        acting = act[details.id](gsap.utils.selector(drawing));
      }
    });
  });
}

/** On arrival the sign first says only "Teď máme otevřeno" or "zavřeno", then changes to the details.
    Both sides are true. Nothing the visitor does cuts it short: the page can be used meanwhile. */
export function intro() {
  const sign = document.querySelector('.plate-main');
  changing?.progress(1);
  if (sign && moves()) {
    const was = pictureOf(sign);
    const open = sign.dataset.state === 'open';
    was.dataset.state = open ? 'closed' : 'open'; // only its colour: two signs in a row never look the same
    const short = ['Teď máme', open ? 'Otevřeno' : 'Zavřeno', '\u00a0'];
    [...was.children].forEach((x, i) => { x.textContent = short[i]; x.style.setProperty('--chars', signLength(short[i])); });
    change(sign, was, 1.1);
  }
  delete document.documentElement.dataset.intro;
}

/** Waits for the tab to be seen, and for the lettering and the first busy moments of loading,
    which would otherwise make the start stutter. */
async function arrive() {
  if (!('intro' in document.documentElement.dataset)) return;
  await Promise.race([document.fonts.ready, new Promise((ok) => setTimeout(ok, 800))]);
  const once = () => { if ('intro' in document.documentElement.dataset) intro(); }; // unless it was played by hand meanwhile
  if (!document.hidden) { requestAnimationFrame(() => requestAnimationFrame(once)); return; }
  document.addEventListener('visibilitychange', once, { once: true });
}

/** The bars of the week roll out the first time they come into view. */
function rollOutWeek() {
  const week = document.querySelector('.week');
  if (!week) return;
  new IntersectionObserver((entries, observer) => {
    if (!entries.some((x) => x.isIntersecting)) return;
    observer.disconnect();
    gsap.fromTo(week.querySelectorAll('.bar'), { '--fill': 0.55 }, { '--fill': 1, duration: 0.8, ease: 'power3.out', stagger: 0.06, clearProps: '--fill' });
  }, { threshold: 0.4 }).observe(week);
}

export function start() {
  foldPanels();
  dock();
  arrive();
  if (!moves()) return;
  rollOutWeek();
}
