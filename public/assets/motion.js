// Movement, built on GSAP. Everything here is optional: without GSAP, or when the visitor
// prefers reduced motion, panels open natively and the sign simply changes its text.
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
      gsap.set([sign, ...others], { clearProps: 'transform,transformOrigin,transition' });
      changing = null;
    },
  })
    .set([sign, ...others], { transformOrigin: pendulum, transition: 'none' }, 0)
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
function setFold(details, open) {
  const box = details.querySelector('.fold');
  folds.get(details)?.kill();
  const from = details.open ? box.offsetHeight : 0;
  details.open = true;
  details.classList.toggle('closing', !open);
  gsap.set(box, { height: 'auto' });
  const full = box.getBoundingClientRect().height;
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
  if (open) reveal(details, full);
}

/** The page keeps still while a panel rolls out. Only a row at the very bottom, whose text would open out of sight,
    moves up. The browser does that by itself in one go: moving the page from here in every frame made phones shake. */
function reveal(details, height) {
  const dock = document.querySelector('[data-dock].shown')?.offsetHeight ?? 0;
  const row = details.querySelector('summary').getBoundingClientRect();
  const room = innerHeight - dock - row.bottom;
  if (room < Math.min(height, 150)) scrollBy({ top: Math.min(height - room + 16, row.top - 12), behavior: 'smooth' });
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
    where.scrollIntoView({ behavior: 'smooth' });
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
    const drawing = details.querySelector('.tooth');
    let acting = null;
    details.querySelector('summary').addEventListener('click', (e) => {
      if (!moves()) return; // the browser opens it
      e.preventDefault();
      const open = !details.open || details.classList.contains('closing');
      setFold(details, open);
      if (open && drawing && act[details.id]) {
        acting?.progress(1);
        acting = act[details.id](gsap.utils.selector(drawing));
      }
    });
  });
}

/** Phones have no hovering, so the menu answers the finger: the mark slides under the tapped name while the page loads. */
function menu() {
  const nav = document.querySelector('.top nav');
  const links = [...nav.querySelectorAll('a')];
  const home = links.find((a) => a.hasAttribute('aria-current'));
  const mark = document.createElement('i');
  mark.className = 'nav-mark';
  nav.append(mark);
  const under = (a) => ({ left: `${((a.parentElement.offsetLeft - nav.firstElementChild.offsetLeft) / nav.offsetWidth) * 100}%`, width: `${(a.parentElement.offsetWidth / nav.offsetWidth) * 100}%` });
  const rest = () => { gsap.killTweensOf(mark); gsap.set(mark, home ? { ...under(home), scaleX: 1 } : { scaleX: 0 }); };
  rest();
  document.fonts.ready.then(rest); // the lettering decides how wide each name is
  addEventListener('pageshow', (e) => { if (e.persisted) rest(); }); // back to this page as it was left
  links.forEach((a) => a.addEventListener('click', () => {
    if (!moves()) return;
    if (!home) gsap.set(mark, under(a));
    gsap.to(mark, { ...under(a), scaleX: 1, duration: 0.35, ease: 'power3.out' });
  }));
}

/** The arrow only leans the way it points. */
const lean = (arrows, delay = 0) => gsap.to(arrows, { delay, stagger: 0.12, keyframes: [{ x: 3, duration: 0.25, ease: 'sine.out' }, { x: 0, duration: 0.5, ease: 'sine.inOut' }] });
function arrows() {
  const all = [...document.querySelectorAll('.go path')];
  if (!all.length) return;
  all.forEach((x) => x.closest('a').addEventListener('pointerdown', () => { if (moves()) { gsap.killTweensOf(x); lean(x); } }));
  lean(all, 'intro' in document.documentElement.dataset ? 4.3 : 0.9); // one hint, once the big sign has settled
}

/** A booked visit: the tooth settles into its place, gets its tick and shines once. */
export function celebrate(picture) {
  if (!moves()) return;
  const q = gsap.utils.selector(picture);
  gsap.ticker.tick();
  gsap.timeline()
    .from(q('.done-disc'), { scale: 0, transformOrigin: '50% 50%', duration: 0.55, ease: 'back.out(1.6)' }, 0.1)
    .from(q('.done-tooth'), { y: 90, duration: 0.6, ease: 'back.out(1.5)' }, 0.3)
    .fromTo(q('.done-tick'), { strokeDashoffset: 1, visibility: 'hidden' }, { strokeDashoffset: 0, visibility: 'visible', duration: 0.38, ease: 'power2.out' }, 0.85)
    .to(q('.done-disc, .done-tooth, .done-tick'), { keyframes: [{ scale: 1.07, duration: 0.14, ease: 'power2.out' }, { scale: 1, duration: 0.5, ease: 'elastic.out(1, .5)' }], svgOrigin: '60 60' }, 1.12)
    .fromTo(q('.done-rays path'), { strokeDasharray: '0 1', strokeDashoffset: 0, visibility: 'visible' }, { keyframes: [{ strokeDasharray: '.6 1', duration: 0.2, ease: 'power2.out' }, { strokeDasharray: '0 1', strokeDashoffset: -1, duration: 0.35, ease: 'power2.in' }], stagger: 0.02 }, 1.12)
    .set(q('.done-rays path'), { visibility: 'hidden' });
}

/** The whole tooth, standing on its roots. */
export const TOOTH = 'M36 51C28.5 34.5 33 21 43.5 21C51 21 54 25.5 60 25.5S69 21 76.5 21C87 21 91.5 34.5 84 51C79.5 64.5 81 92 72 92C64.5 92 67.5 69.5 60 69.5S55.5 92 48 92C39 92 40.5 69.5 36 51Z';
/** The first side of the sign has a companion standing on the same line as the word: asleep while closed, smiling while open. */
const companion = (open) => `<svg class="companion${open ? '' : ' companion-asleep'}" viewBox="${open ? '34.5 19.5 51 74' : '34.5 5 75 87'}" aria-hidden="true">
  <g class="companion-body"><path class="t-tooth" d="${TOOTH}"/><path class="companion-eyes" d="${open ? 'M50 41.5v3.5M70 41.5v3.5' : 'M46 44q4 4 8 0M66 44q4 4 8 0'}"/><path class="companion-mouth" pathLength="1" d="${open ? 'M50.5 52.5q9.5 9.5 19 0' : 'M57 55q3 2 6 0'}"/></g>
  ${open ? '' : '<path class="companion-z" d="M91 21h7l-7 8h7"/><path class="companion-z" d="M100 7h8l-8 9h8"/>'}</svg>`;

/** Asleep: one deep breath, and the letters of sleep rise from it. Awake: a hop, a widening smile and a wink of both eyes. */
function liven(svg, open) {
  const q = gsap.utils.selector(svg), body = q('.companion-body'), feet = '60 92';
  const act = gsap.timeline();
  if (!open) {
    act.to(body, { scaleY: 1.05, scaleX: 0.985, svgOrigin: feet, duration: 0.75, ease: 'sine.inOut', yoyo: true, repeat: 1 }, 0.1)
      .from(q('.companion-z'), { scale: 0, x: -6, y: 8, transformOrigin: '0% 100%', duration: 0.5, ease: 'back.out(1.8)', stagger: 0.32 }, 0.35);
    return;
  }
  act.to(body, { svgOrigin: feet, keyframes: [
    { scaleY: 0.88, scaleX: 1.07, duration: 0.16, ease: 'power2.out' },
    { y: -12, scaleY: 1.05, scaleX: 0.97, duration: 0.24, ease: 'power2.out' },
    { y: 0, scaleY: 1, scaleX: 1, duration: 0.2, ease: 'power2.in' },
    { scaleY: 0.93, scaleX: 1.04, duration: 0.09, ease: 'power1.out' },
    { scaleY: 1, scaleX: 1, duration: 0.5, ease: 'elastic.out(1, .5)' }] }, 0.25)
    .fromTo(q('.companion-mouth'), { strokeDasharray: '.36 1', strokeDashoffset: -0.32 }, { strokeDasharray: '1 1', strokeDashoffset: 0, duration: 0.35, ease: 'power2.out' }, 0.4)
    .to(q('.companion-eyes'), { scaleY: 0.12, transformOrigin: '50% 50%', duration: 0.08, yoyo: true, repeat: 1, ease: 'none' }, 1.2);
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
    was.classList.add('plate-greeting');
    const [label, big, sub] = was.children;
    label.textContent = 'Teď máme';
    big.textContent = open ? 'Otevřeno' : 'Zavřeno';
    big.insertAdjacentHTML('beforeend', companion(open));
    sub.remove();
    change(sign, was, 1.6);
    liven(big.querySelector('.companion'), open);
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
  if (gsap) menu();
  if (moves()) arrows();
  arrive();
  if (!moves()) return;
  rollOutWeek();
}
