// Staff form. Every value is written with textContent/value, never as HTML.
import { DAYS, plate } from './status.js';
import { dayPanel } from './den.js';

const app = document.getElementById('app');
const logout = document.getElementById('logout');
let csrf = null, data = null, slots = {}, dirty = false;

function el(tag, props = {}, ...children) {
  const { class: cls, ...rest } = props;
  const node = Object.assign(document.createElement(tag), rest);
  if (cls) node.className = cls;
  node.append(...children.filter((c) => c != null));
  return node;
}

async function call(route, method = 'GET', body) {
  let res;
  try {
    res = await fetch(`/api/${route}`, {
      method, body: body && !(body instanceof Blob) ? JSON.stringify(body) : body, headers: csrf ? { 'X-CSRF': csrf } : {},
    });
  } catch { throw new Error('Server neodpovídá. Zkontrolujte, že web běží, a zkuste to znovu.'); }
  const out = await res.json();
  if (!res.ok) throw Object.assign(new Error(out.error), { code: res.status });
  return out;
}

let refresh = () => {};
const changed = () => { dirty = true; refresh(); };

function field(label, obj, key, type = 'text', props = {}) {
  const input = el('input', { type, value: obj[key], ...props });
  input.oninput = () => { obj[key] = type === 'number' ? Number(input.value) : input.value; changed(); };
  return el('label', {}, label, input);
}
function check(label, obj, key) {
  const input = el('input', { type: 'checkbox', checked: obj[key] });
  input.onchange = () => { obj[key] = input.checked; changed(); };
  return el('label', { class: 'check' }, input, label);
}

/** Time ranges for one day. */
function times(intervals, name) {
  const box = el('div', { class: 'row' });
  const draw = () => {
    box.replaceChildren(el('b', { textContent: name }));
    intervals.forEach((slot, i) => {
      [0, 1].forEach((n) => {
        const input = el('input', { type: 'time', value: slot[n], ariaLabel: `${name}, ${n ? 'do' : 'od'}` });
        input.oninput = () => { slot[n] = input.value; changed(); };
        box.append(n ? 'do' : 'od', input);
      });
      box.append(el('button', { type: 'button', class: 'remove', textContent: 'Odebrat', ariaLabel: `Odebrat čas, ${name}`, onclick: () => { intervals.splice(i, 1); draw(); changed(); } }));
    });
    if (!intervals.length) box.append('zavřeno');
    if (intervals.length < 3) {
      box.append(el('button', {
        type: 'button', textContent: intervals.length ? 'Přidat čas po pauze' : 'Přidat čas',
        onclick: () => { intervals.push(intervals.length ? ['', ''] : ['08:00', '15:30']); draw(); changed(); },
      }));
    }
  };
  draw();
  return box;
}

/** A list with add and remove buttons. */
function items(list, addLabel, make, view) {
  const box = el('div');
  const draw = () => {
    box.replaceChildren(...list.map((x, i) => el('div', { class: 'item' }, ...view(x),
      el('button', { type: 'button', class: 'remove', textContent: 'Odebrat', onclick: () => { list.splice(i, 1); draw(); changed(); } }))),
    el('button', { type: 'button', textContent: addLabel, onclick: () => { list.push(make()); draw(); changed(); box.querySelector('.item:last-of-type input')?.focus(); } }));
  };
  draw();
  return box;
}

const section = (title, hint, ...children) => el('section', {}, el('h2', { textContent: title }), hint ? el('p', { textContent: hint }) : null, ...children);
const fields = (...children) => el('div', { class: 'fields' }, ...children);

/** Shrinks the photo in the browser, which also removes location and camera details. */
async function shrink(photo) {
  const bitmap = await createImageBitmap(photo).catch(() => { throw new Error('Tuhle fotku nejde otevřít. Použijte JPG nebo PNG.'); });
  const scale = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
  const canvas = el('canvas', { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.84));
}

function photoSection() {
  const box = el('div', { class: 'photos' });
  const message = el('p', { class: 'error' });
  message.setAttribute('role', 'alert');
  const run = async (fn) => {
    message.textContent = '';
    try { const r = await fn(); data.photos = r.photos; data.revision = r.revision; draw(); } catch (e) { message.textContent = e.message; }
  };
  const draw = () => box.replaceChildren(...Object.entries(slots).map(([slot, name]) => {
    const input = el('input', { type: 'file', accept: 'image/*', ariaLabel: `Vybrat fotku: ${name}` });
    input.onchange = () => input.files[0] && run(async () => call(`foto/${slot}`, 'PUT', await shrink(input.files[0])));
    const has = data.photos[slot];
    return el('div', {},
      has ? el('img', { class: 'photo', src: `/photos/${has}`, alt: name }) : el('div', { class: 'photo photo-empty' }, el('p', { textContent: 'Zatím bez fotky' })),
      el('b', { textContent: name }), el('br'), input,
      has ? el('button', { type: 'button', class: 'remove', textContent: 'Odebrat fotku', onclick: () => run(() => call(`foto/${slot}`, 'DELETE')) }) : null);
  }));
  draw();
  return section('Fotky', 'Fotka se uloží hned po výběru. Pacienty foťte jen s jejich souhlasem.', message, box);
}

/** Tabs. The address remembers the open one, so a bookmark or reload returns to it. */
function tabs(list) {
  const bar = el('div', { class: 'tabs' });
  bar.setAttribute('role', 'tablist');
  const show = (id, focus) => {
    if (!list.some((t) => t.id === id)) id = list[0].id;
    list.forEach((t, i) => {
      const on = t.id === id;
      t.panel.hidden = !on;
      bar.children[i].setAttribute('aria-selected', on);
      bar.children[i].tabIndex = on ? 0 : -1;
      if (on && focus) bar.children[i].focus();
    });
    history.replaceState(null, '', `#${id}`);
  };
  list.forEach((t) => {
    t.panel.id = `karta-${t.id}`;
    t.panel.setAttribute('role', 'tabpanel');
    t.panel.setAttribute('aria-label', t.name);
    const b = el('button', { type: 'button', textContent: t.name, onclick: () => { show(t.id); scrollTo({ top: 0 }); } });
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', t.panel.id);
    bar.append(b);
  });
  bar.onkeydown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const now = list.findIndex((t) => !t.panel.hidden);
    show(list[(now + step + list.length) % list.length].id, true);
  };
  show(location.hash.slice(1));
  return bar;
}

async function openForm() {
  ({ data, slots } = await call('data'));
  dirty = false;
  logout.hidden = false;
  const { practice, emergency, booking, confirmed } = data;
  const insurers = data.insurers.map((name) => ({ name }));

  const label = el('span', { class: 'plate-label' }), big = el('span', { class: 'plate-big' }), sub = el('span', { class: 'plate-sub' });
  const sign = el('div', { class: 'plate' }, label, big, sub);
  const state = el('p', { textContent: 'Všechno je uložené.' });
  state.setAttribute('role', 'status');
  const door = el('p', { class: 'door' }, el('a', { href: '/tisk', target: '_blank', textContent: 'Vytisknout oznámení na dveře' }), el('span', { textContent: 'Nejdřív uložte změny, tiskne se uložená verze.', hidden: true }));
  let savebar;
  const saveButton = el('button', { textContent: 'Uložit změny' });

  refresh = () => {
    if (dirty) { state.textContent = 'Máte neuložené změny.'; savebar.hidden = false; }
    saveButton.disabled = !dirty;
    door.lastChild.hidden = !dirty;
    try {
      const v = plate(data);
      sign.dataset.state = v.state;
      label.textContent = v.label; big.textContent = v.big; sub.textContent = v.sub;
    } catch { /* a date or time is only half filled in */ }
  };

  const list = [
    { id: 'dnes', name: 'Pacienti', panel: dayPanel(el, call) },
    { id: 'hodiny', name: 'Hodiny a dovolená', panel: el('div', { class: 'admin' },
      el('div', {},
        section('Dovolená a zavření', 'Oznámení se na webu objeví předem a po posledním dni samo zmizí.',
          items(data.closures, 'Přidat dovolenou',
            () => ({ from: '', to: '', reason: 'Dovolená', substitute: { name: '', address: '', phone: '' } }),
            (c) => [
              fields(field('První den', c, 'from', 'date'), field('Poslední den', c, 'to', 'date'), field('Důvod, uvidí ho pacienti', c, 'reason')),
              fields(field('Zastupuje', c.substitute, 'name'), field('Adresa zástupu', c.substitute, 'address'), field('Telefon zástupu', c.substitute, 'phone', 'tel')),
            ]),
          el('div', { class: 'fields' }, field('Oznámit kolik dní předem', data, 'announceDays', 'number', { min: 0, max: 90 }))),
        section('Změna v jednom dni', 'Třeba když výjimečně končíte dřív. Bez zadaného času bude ten den zavřeno. Pacienti to uvidí předem, stejně jako dovolenou.',
          items(data.changes, 'Přidat změnu', () => ({ date: '', intervals: [['08:00', '12:00']] }),
            (c) => [fields(field('Den', c, 'date', 'date')), times(c.intervals, 'Čas')])),
        section('Běžná ordinační doba', null, ...DAYS.map((d, i) => times(data.hours[i], d)),
          check('O státních svátcích je zavřeno', data, 'closedOnHolidays'))),
      el('aside', { class: 'preview' }, el('p', { textContent: 'Co teď uvidí pacienti' }), sign, door)) },
    { id: 'udaje', name: 'Kontakt a ceník', panel: el('div', { class: 'admin admin-one' }, el('div', {},
        section('Kontakt', null, fields(field('Jméno', practice, 'name'), field('Telefon', practice, 'phone', 'tel'), field('Ulice a číslo', practice, 'street'),
          field('Obec', practice, 'town'), field('E-mail', practice, 'email', 'email'), field('IČO', practice, 'ico'))),
        section('Pohotovost', 'Ukazuje se pacientům s bolestí, když máte zavřeno.', fields(field('Název', emergency, 'name'), field('Adresa', emergency, 'address'),
          field('Telefon', emergency, 'phone', 'tel'), field('Kdy funguje', emergency, 'hours'))),
        section('Objednávání přes XDENT', 'Dokud adresa chybí, tlačítka na webu vytočí telefon ordinace.',
          fields(field('Adresa online objednávání', booking, 'url', 'url'), field('ID pobočky', booking, 'locationId'), field('ID zaměstnance', booking, 'staffId')),
          el('br'),
          items(booking.services, 'Přidat službu', () => ({ name: '', minutes: 30, serviceId: '', urgent: false }),
            (s) => [fields(field('Služba', s, 'name'), field('Délka v minutách', s, 'minutes', 'number'), field('ID služby', s, 'serviceId')), check('Akutní termín', s, 'urgent')])),
        section('Ceník', null, items(data.prices, 'Přidat položku', () => ({ name: '', price: '', note: '' }),
          (x) => [fields(field('Ošetření', x, 'name'), field('Cena', x, 'price'), field('Poznámka', x, 'note'))])),
        section('Pojišťovny', null, items(insurers, 'Přidat pojišťovnu', () => ({ name: '' }), (x) => [field('Pojišťovna', x, 'name')])))) },
    { id: 'fotky', name: 'Fotky a kontrola', panel: el('div', { class: 'admin admin-one' }, el('div', {},
        photoSection(),
        section('Co je ověřené', 'Neověřené údaje mají na webu značku „ukázka“. Po zaškrtnutí všech zmizí i pruh s pracovní verzí.',
          check('Adresa', confirmed, 'address'), check('Dovolené a zástup', confirmed, 'closures'), check('Pohotovost', confirmed, 'emergency'),
          check('Rady při bolesti schválila lékařka', confirmed, 'advice'), check('Objednávání', confirmed, 'booking'),
          check('Ceník', confirmed, 'prices'), check('Pojišťovny', confirmed, 'insurers')))) },
  ];
  const form = el('form', { noValidate: true }, tabs(list), ...list.map((t) => t.panel),
    savebar = el('div', { class: 'savebar', hidden: true }, el('div', { class: 'wrap' }, state, saveButton)));

  form.onsubmit = async (e) => {
    e.preventDefault();
    saveButton.disabled = true;
    state.textContent = 'Ukládám…';
    try {
      const result = await call('data', 'PUT', { ...data, insurers: insurers.map((x) => x.name) });
      data.revision = result.data.revision;
      dirty = false;
      state.textContent = 'Uloženo.';
      door.lastChild.hidden = true;
    } catch (err) {
      state.textContent = err.code === 401 ? 'Přihlášení vypršelo. Otevřete správu v novém panelu, přihlaste se a tady obnovte stránku.' : `Neuloženo. ${err.message}`;
      saveButton.disabled = false;
    }
  };
  app.replaceChildren(form);
  refresh();
}

logout.onclick = async (e) => {
  e.preventDefault();
  if (dirty && !confirm('Máte neuložené změny. Opravdu se odhlásit?')) return;
  await call('odhlasit', 'POST').catch(() => {});
  dirty = false;
  location.reload();
};
addEventListener('beforeunload', (e) => { if (dirty) e.preventDefault(); });

try {
  const s = await call('stav');
  csrf = s.csrf;
  if (csrf) await openForm(); else location.reload(); // the server then shows the entrance
} catch (e) { app.replaceChildren(el('p', { class: 'error', textContent: e.message })); }
