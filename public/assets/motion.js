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
function setFold(details, open) {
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
      if (!moves()) return; // the browser opens it, one at a time in a named group
      e.preventDefault();
      const open = !details.open || details.classList.contains('closing');
      if (open) {
        // Take over from the browser, which would close the other panel without movement.
        siblings.forEach((d) => d.removeAttribute('name'));
        siblings.filter((d) => d !== details && d.open && !d.classList.contains('closing')).forEach((d) => setFold(d, false));
      }
      setFold(details, open);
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
    [...was.children].forEach((x, i) => { x.textContent = short[i]; });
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
  arrive();
  if (!moves()) return;
  rollOutWeek();
}
