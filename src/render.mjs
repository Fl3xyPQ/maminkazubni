import {
  DAYS, plate, signLength, status, painRoute, reopening, announcedClosure, upcomingClosures, upcomingChanges, changeText,
  addDays, pragueNow, weekday, showDate,
  toMinutes, showTime, showRange, phoneHours, shortDay,
} from '../public/assets/status.js';
import { LEVELS } from '../public/assets/day.js';
import { advice, redFlags } from './advice.mjs';
import { structuredData } from './google.mjs';

export const PAGES = {
  'index.html': { nav: null, title: 'Ordinační doba', about: 'Kdy dnes ordinujeme, kdy máme dovolenou a kdo nás zastupuje.', render: home },
  'bolest.html': { nav: 'Bolí mě zub', title: 'Bolí mě zub', about: 'Co udělat hned při bolesti, otoku, vypadlé plombě nebo vyraženém zubu a kam se obrátit.', render: pain },
  'objednani.html': { nav: 'Objednání', title: 'Objednání', about: 'Jak se objednat, jak změnit termín a co si vzít s sebou. Pro registrované pacienty.', render: booking },
  'cenik.html': { nav: 'Ceník', title: 'Ceník', about: 'Orientační ceny ošetření a smluvní pojišťovny.', render: prices },
  'ordinace.html': { nav: 'Ordinace', title: 'Ordinace a kontakt', about: 'Adresa, telefon a cesta k nám.', render: practice },
  'soukromi.html': { nav: null, title: 'Soukromí', about: 'Jak web zachází s osobními údaji.', render: privacy },
  'ukazka.html': { nav: null, title: 'Ukázka objednání', render: demo, script: 'demo.js' },
  '404.html': { nav: null, title: 'Stránka nenalezena', render: notFound },
};

/** What a page may load: only our own files. The server sends it as a header, the export carries it in the page. */
export const CSP = "default-src 'none'; script-src 'self'; style-src 'self'; style-src-attr 'unsafe-inline'; img-src 'self'; font-src 'self'; base-uri 'none'";

export const PHOTO_SLOTS = {
  vchod: 'Vchod do ordinace',
  doktorka: 'MUDr. Eva Vyhnalová',
  cekarna: 'Čekárna',
  kreslo: 'Zubní křeslo',
  recepce: 'Recepce',
  detail: 'Detail z ordinace',
};

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const tel = (phone) => `tel:${phone.replace(/[^\d+]/g, '')}`;
export const shortPhone = (phone) => phone.replace(/^\+420\s*/, '');
const phoneLink = (phone, cls = '') => `<a class="phone ${cls}" href="${tel(phone)}">${esc(shortPhone(phone))}</a>`;
/** The staff entrance. Served by server.mjs only; the exported site has no staff form. */
const ENTRY = { title: 'Vstup pro ordinaci', render: entry };

export const isDraft = (d) => Object.values(d.confirmed).some((v) => !v);
const demoOn = (d) => isDraft(d) && !d.booking.url; // a trial booking form until the XDENT address is known
export const pagesFor = (d) => Object.keys(PAGES).filter((f) => f !== 'ukazka.html' || demoOn(d));
export const mark = (d, key) => (d.confirmed[key] ? '' : ' <span class="sample">ukázka</span>');

function bookingLink(d, service) {
  if (demoOn(d) && service) return `ukazka.html?sluzba=${d.booking.services.indexOf(service)}`;
  if (!d.booking.url) return null;
  const url = new URL(d.booking.url);
  if (d.booking.locationId) url.searchParams.set('selectIdLocation', d.booking.locationId);
  if (service?.serviceId) url.searchParams.set('selectIdService', service.serviceId);
  if (d.booking.staffId) url.searchParams.set('idStaff', d.booking.staffId);
  return url.href;
}

function photo(d, slot, cls = '') {
  const file = d.photos[slot];
  if (file) return `<img class="photo ${cls}" src="photos/${esc(file)}" alt="${esc(PHOTO_SLOTS[slot])}" loading="lazy">`;
  if (!isDraft(d)) return '';
  return `<div class="photo photo-empty photo-sample ${cls}"><p>Místo pro fotku<br><b>${esc(PHOTO_SLOTS[slot])}</b></p>
    <img src="assets/samples/${slot}.jpg" alt="Zkušební fotka z fotobanky: ${esc(PHOTO_SLOTS[slot])}" loading="lazy"><span class="sample">zkušební fotka</span></div>`;
}

const handset = '<svg class="handset" viewBox="0 0 48 48" aria-hidden="true"><path d="M21 10h15a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H21"/><path class="handset-screen" d="M26.5 17.5h8"/><path class="handset-keys" d="M25.5 25.5h0M30.5 25.5h0M35.5 25.5h0M25.5 31.5h0M30.5 31.5h0M35.5 31.5h0"/><path class="handset-body" d="M12.5 11.5v25"/></svg>';

/** The one way to phone: number, and when somebody will pick up. */
function callButton(d, now) {
  const h = now ? phoneHours(d, now) : { open: false, text: 'Zvedáme v ordinační době' };
  return `<a class="call" href="${tel(d.practice.phone)}" data-call="${h.open ? 'open' : 'closed'}">
    <span class="call-icon">${handset}</span>
    <span class="call-text"><b>Zavolat ${esc(shortPhone(d.practice.phone))}</b><span data-call-hours>${esc(h.text)}</span></span></a>`;
}

const person = (p) => `<b>${esc(p.name)}</b><br>${esc(p.address)}${p.phone ? `<br>${phoneLink(p.phone)}` : ''}`;

/** Without `now` it writes a page for the export, where the browser works out the hours by itself.
    `site` is the full address it will have, such as "https://nekdo.github.io/ordinace". */
export function renderPage(file, data, now, busy = {}, { setup = false, staff = false, site = '' } = {}) {
  const atEntry = file === 'sprava';
  const page = atEntry ? ENTRY : PAGES[file];
  const draft = isDraft(data);
  const p = data.practice;
  const nav = Object.entries(PAGES).filter(([, x]) => x.nav).map(([f, x]) =>
    `<li><a href="${f}"${f === file ? ' aria-current="page"' : ''}>${x.nav}${f === file ? '<i class="nav-mark"></i>' : ''}</a></li>`).join('');
  // Only what the browser needs for live hours. Everything here is already public.
  const live = JSON.stringify({
    hours: data.hours, closures: data.closures, changes: data.changes,
    closedOnHolidays: data.closedOnHolidays, announceDays: data.announceDays,
    ...(page.script && { busy, services: data.booking.services.map(({ name, minutes, urgent }) => ({ name, minutes, urgent })) }),
  }).replace(/</g, '\\u003c');

  const title = `${page.title} | ${p.name}, zubní ordinace ${p.town}`;
  const about = `${page.about ? `${page.about} ` : ''}Zubní ordinace ${p.name}, ${p.town}.`;

  const html = `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">${now ? '' : `
<meta http-equiv="Content-Security-Policy" content="${CSP}; form-action 'none'">
<meta name="referrer" content="same-origin">`}
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
${site && page.about ? forSharing(file, data, site, title, about) : ''}
${draft || atEntry ? '<meta name="robots" content="noindex">' : ''}
<meta name="theme-color" content="${draft ? '#0a3a58' : '#b7dbd7'}">
<meta name="format-detection" content="telephone=no, date=no, address=no, email=no">
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="assets/icon-180.png">
<link rel="preload" href="assets/fonts/sofia-sans-extra-condensed-latin-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="assets/style.css">
<script type="application/json" id="live-data">${live}</script>
${file === 'index.html' ? '<script src="assets/intro.js"></script>' : ''}
${draft ? '<script src="assets/draft.js"></script>' : ''}
<script defer src="assets/gsap.js"></script>
<script type="module" src="assets/site.js"></script>
${page.script ? `<script type="module" src="assets/${page.script}"></script>` : ''}${atEntry ? '<script type="module" src="assets/vstup.js"></script>' : ''}
</head>
<body>
<a class="skip" href="#obsah">Přejít na obsah</a>
${draft ? '<p class="draft"><span class="roomy">Pracovní verze webu. </span>Údaje se značkou <span class="sample">ukázka</span> ještě nejsou ověřené.</p>' : ''}
<header class="top">
  <a class="name" href="index.html"><b>${esc(p.name)}</b><span>zubní ordinace ${esc(p.town)}</span></a>
  <nav aria-label="Hlavní"><ul>${nav}</ul></nav>${staff ? `
  ${me}` : ''}
</header>
<main id="obsah">
${page.render(data, now, atEntry ? setup : busy)}
</main>
<footer class="plinth">
  <div class="wrap">
    <p>${esc(p.name)}<br>${esc(p.street)}, ${esc(p.town)}${mark(data, 'address')}${p.ico ? `<br>IČO ${esc(p.ico)}` : ''}</p>
    <p>Telefon v ordinační době<br>${phoneLink(p.phone)}${p.email ? `<br><a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''}</p>
    <p>Web nepoužívá cookies<br><a href="soukromi.html">Jak chráníme soukromí</a></p>
    ${now && !atEntry && !staff ? `<a class="staff" href="sprava" title="Vstup pro ordinaci" aria-label="Vstup pro ordinaci">${key()}</a>` : ''}
  </div>
</footer>
${atEntry || file === 'ukazka.html' ? '' : dock(data, now, file)}
${draft ? tryOutPanel(now) : ''}
</body>
</html>`;
  // The 404 page answers at any address, even /a/b/c, so its links must not depend on where it appears.
  const base = site ? new URL(site).pathname.replace(/\/$/, '') : '';
  return file === '404.html' ? html.replace(/ (href|src)="(?![a-z]+:|[#/])/g, ` $1="${esc(base)}/`) : html;
}

/** The preview shown when somebody sends the link. For search engines also the page's one true address and,
    once every item is confirmed, the hours and contact in a form they can read. */
export const pageUrl = (site, file) => `${site}/${file === 'index.html' ? '' : file}`;
function forSharing(file, d, site, title, about) {
  const og = { type: 'website', locale: 'cs_CZ', site_name: `Zubní ordinace ${d.practice.name}`, title, description: about, url: pageUrl(site, file),
    image: `${site}/assets/nahled.png`, 'image:width': 1200, 'image:height': 630, 'image:alt': `Cedule: ${d.practice.name}, zubní ordinace ${d.practice.town}` };
  const tags = Object.entries(og).map(([k, v]) => `<meta property="og:${k}" content="${esc(v)}">`);
  tags.push('<meta name="twitter:card" content="summary_large_image">');
  if (!isDraft(d)) {
    tags.push(`<link rel="canonical" href="${esc(pageUrl(site, file))}">`);
    if (file === 'index.html') tags.push(`<script type="application/ld+json">${JSON.stringify(structuredData(d, site)).replace(/</g, '\\u003c')}</script>`);
  }
  return tags.join('\n');
}

/** Phones only: the signs stay within reach of the thumb once they have scrolled away.
    The phone is offered only while somebody picks it up. With a toothache the one thing needed is where to go. */
function dock(d, now, file) {
  const links = file === 'bolest.html'
    ? '<a class="dock-red" href="#kam" data-to-where><b>Kam teď jít</b><span data-dock-route></span></a>'
    : [['bolest.html', 'Bolí mě zub', ' class="dock-red"'], ['objednani.html', 'Objednat se', '']].filter(([f]) => f !== file)
      .map(([f, text, cls]) => `<a${cls} href="${f}"><b>${text}</b></a>`).join('')
      + `<a href="${tel(d.practice.phone)}" data-dock-call${now && phoneHours(d, now).open ? '' : ' hidden'}><b>Zavolat</b></a>`;
  return `<nav class="dock" aria-label="Rychlé volby" data-dock>${links}</nav>`;
}

/** Signed-in staff only: a person beside the menu, straight to the staff form. Everyone else gets the quiet key in the footer. */
const me = '<a class="me" href="sprava" title="Správa webu, jste přihlášeni" aria-label="Správa webu, jste přihlášeni"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle cx="24" cy="18.5" r="7"/><path d="M10 39.5c2-7 7.5-10 14-10s12 3 14 10"/></svg></a>';

const key = (cls = '') => `<svg class="key ${cls}" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7c-3.2-2.6-10.4-3.4-11.3 3.2-.6 4.4 1.6 6.2 2.1 10 .4 3.1 1 6.3 3 6.3 2.4 0 1.7-6.2 6.2-6.2s3.8 6.2 6.2 6.2c2 0 2.6-3.2 3-6.3.5-3.8 2.7-5.6 2.1-10C34.4 3.6 27.2 4.4 24 7Z"/><path d="M24 20.5V44M24 36h6.5M24 43.5h9"/></svg>`;

/** Draft only. Shows the open and closed states, the arrival and the sample photos. */
function tryOutPanel(now) {
  return `<details class="try-out" id="try-out"><summary>Vyzkoušet web</summary>${fold(`
    <button type="button" data-preview-state>Přepnout otevřeno a zavřeno</button>
    <button type="button" data-play-intro>Přehrát úvodní animaci</button>
    <hr>
    <button type="button" data-toggle-photos>Skrýt zkušební fotky</button>`)}</details>`;
}

const fold = (html) => `<div class="fold"><div class="fold-in">${html}</div></div>`;

/** Shows on phones that a sign is a button. A mouse finds out by itself. */
const go = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>';
const cords = '<i class="cords" aria-hidden="true"></i>';
const plateText = (v) => `${cords}<span class="plate-label" data-plate-label>${esc(v.label)}</span>
      <span class="plate-big" data-plate-big style="--chars:${signLength(v.big)}">${esc(v.big)}</span>
      <span class="plate-sub" data-plate-sub>${esc(v.sub)}</span>`;
const plateNow = (d, now) => (now ? plate(d, now) : { state: 'closed', label: 'Ordinační dobu', big: 'najdete zde', sub: '' });

/** Title on the wall with the live hours sign beside it. */
function pageHead(d, now, title, lead = '') {
  const v = plateNow(d, now);
  return `<div class="page-head"><div class="wrap">
  <div><h1>${title}</h1>${lead ? `<p class="lead">${lead}</p>` : ''}</div>
  <a class="plate plate-mini" href="index.html" data-plate data-state="${v.state}">${plateText(v)}</a>
</div></div>`;
}

/** Staff entrance: the password on a sign, and the way back for patients who only got lost. */
function entry(d, now, setup) {
  const v = plateNow(d, now);
  return `<div class="wall entry"><div class="wrap">
  <div>${key('key-big')}
    <h1>Vstup pro ordinaci</h1>
    <p class="lead">Tady si ordinace upravuje hodiny, dovolenou a ceník. Jste pacient? Heslo nepotřebujete, všechno pro vás je o kousek níž.</p></div>
  <form class="plate entry-sign" method="post" data-entry="${setup ? 'nastavit' : 'prihlasit'}">${cords}
    <h2>${setup ? 'Nastavte si heslo' : 'Pracujete tu?'}</h2>
    <p>${setup ? 'Bude ho používat celá ordinace. Zvolte aspoň 12 znaků.' : 'Přihlaste se heslem ordinace.'}</p>
    <label for="heslo">Heslo</label>
    <div class="secret"><input id="heslo" name="heslo" type="password" required${setup ? ' minlength="12"' : ''} maxlength="200" autocomplete="${setup ? 'new-password' : 'current-password'}" aria-describedby="chyba"><button type="button" data-show aria-pressed="false" aria-controls="heslo">Ukázat</button></div>
    <p class="entry-error" id="chyba" role="alert"></p>
    <button class="button">${setup ? 'Uložit heslo a vstoupit' : 'Vstoupit'}</button>
  </form>
</div></div>
<section class="guests"><div class="wrap">
  <h2>Jste tu jako pacient? Tudy, prosím</h2>
  <div class="ways">
    <a class="plate plate-mini" href="index.html" data-plate data-state="${v.state}">${plateText(v)}</a>
    <a class="plate plate-small plate-red" href="bolest.html"><b>Bolí mě zub</b><span class="long">Co udělat hned a kam jít</span><span class="short">Co udělat hned</span>${go}</a>
    <a class="plate plate-small plate-white" href="objednani.html"><b>Objednat se</b><span class="long">Termín pro naše pacienty</span><span class="short">Pro naše pacienty</span>${go}</a>
  </div>
</div></section>`;
}

function closureNotice(d, c) {
  const s = c?.substitute;
  return `<section class="notice" data-notice${c ? '' : ' hidden'} aria-label="Oznámení o zavření">
  <p class="notice-when"><b data-notice-reason>${c ? esc(c.reason) : ''}</b> <span data-notice-range>${c ? esc(showRange(c.from, c.to)) : ''}</span>${mark(d, 'closures')}</p>
  <p data-notice-sub${s?.name ? '' : ' hidden'}>Akutní případy ošetří <b data-sub-name>${esc(s?.name)}</b>, <span data-sub-address>${esc(s?.address)}</span>, <a class="phone" data-sub-phone href="${s?.phone ? tel(s.phone) : ''}">${s?.phone ? esc(shortPhone(s.phone)) : ''}</a></p>
</section>`;
}

/** One-day changes, each shown as many days ahead as closures are. The browser hides and shows them by date. */
function changeNotice(d, now) {
  const today = now ? pragueNow(now).iso : null;
  const rows = upcomingChanges(d, now ?? new Date()).map((c) => {
    const from = addDays(c.date, -d.announceDays), day = DAYS[weekday(c.date)];
    return { shown: today && from <= today, html: (hide) => `<p class="notice-when" data-from="${from}" data-until="${c.date}"${hide}><b>${day[0].toUpperCase()}${day.slice(1)} ${showDate(c.date)}</b> ${changeText(c)}${mark(d, 'closures')}</p>` };
  });
  if (!rows.length) return '';
  return `<section class="notice notice-changes" data-changes${rows.some((r) => r.shown) ? '' : ' hidden'} aria-label="Změny ordinační doby">
    ${rows.map((r) => r.html(r.shown ? '' : ' hidden')).join('')}
  </section>`;
}

/** Closures and one-day changes in one list, by date. */
function exceptions(d, now) {
  const list = [
    ...upcomingClosures(d, now).map((c) => ({ from: c.from, to: c.to, when: showRange(c.from, c.to), what: c.reason })),
    ...upcomingChanges(d, now).map((c) => ({ from: c.date, to: c.date, when: showDate(c.date), what: changeText(c).replace(/^v/, 'V') })),
  ].sort((a, b) => a.from.localeCompare(b.from));
  return `${list.length ? `<ul class="closures">${list.map((x) => `<li data-until="${x.to}"><b>${esc(x.when)}</b><span>${esc(x.what)}${mark(d, 'closures')}</span></li>`).join('')}</ul>` : ''}
    <p data-no-closures${list.length ? ' hidden' : ''}>Žádnou dovolenou ani změnu teď neplánujeme.</p>`;
}

function weekChart(d) {
  const all = d.hours.flat(2).map(toMinutes);
  const start = Math.floor(Math.min(...all, 480) / 60), end = Math.ceil(Math.max(...all, 960) / 60);
  const pct = (m) => (((m - start * 60) / ((end - start) * 60)) * 100).toFixed(2);
  const ticks = [];
  for (let h = start; h <= end; h += 2) ticks.push(`<span style="left:${pct(h * 60)}%">${h}</span>`);
  const rows = d.hours.map((slots, i) => {
    const text = slots.map(([a, b]) => `${showTime(a)}–${showTime(b)}`);
    const bars = slots.map(([a, b], n) =>
      `<span class="bar" style="left:${pct(toMinutes(a))}%;width:${(pct(toMinutes(b)) - pct(toMinutes(a))).toFixed(2)}%"><span>${text[n]}</span></span>`).join('');
    return `<tr data-day="${i}"><th scope="row">${DAYS[i]}</th><td>${slots.length ? `<div class="track">${bars}</div>` : '<span class="shut">zavřeno</span>'}</td></tr>`;
  }).join('');
  return `<table class="week" aria-label="Běžná ordinační doba podle dnů" data-start="${start * 60}" data-end="${end * 60}">
  <tbody>${rows}</tbody></table>
  <div class="ticks" aria-hidden="true"><div>${ticks.join('')}</div></div>`;
}

/** Tucked under the week: how full the next days are. Shows levels only, never counts. */
function busyOverview(d, busy) {
  const days = Object.entries(busy).slice(0, 7);
  if (!days.length) return '';
  return `<details class="busy" data-busy><summary>Kdy je u nás nejvíc místa?</summary>${fold(`<ul>${days.map(([iso, n]) =>
    `<li data-until="${iso}" data-level="${n}"><span>${shortDay(iso)}</span><i aria-hidden="true"></i><span>${LEVELS[n]}</span></li>`).join('')}</ul>
    <p class="small">Když je dost místa, snáz vás vezmeme i s akutní bolestí.${isDraft(d) ? ' <span class="sample">ukázka</span>' : ''}</p>`)}</details>`;
}

function home(d, now, busy) {
  const v = plateNow(d, now);
  const urgent = d.booking.services.find((s) => s.urgent);
  return `<div class="wall">
  <div class="wrap signs">
    <h1 class="plate plate-main" data-plate data-state="${v.state}">
      ${plateText(v)}
    </h1>
    <a class="plate plate-small plate-red" href="bolest.html">${cords}<b>Bolí mě zub</b><span class="long">Co udělat hned a kam jít</span><span class="short">Co udělat hned</span>${go}</a>
    <a class="plate plate-small plate-white" href="objednani.html">${cords}<b>Objednat se</b><span class="long">Termín pro naše pacienty</span><span class="short">Pro naše pacienty</span>${go}</a>
    ${closureNotice(d, now ? announcedClosure(d, now) : null)}
    ${changeNotice(d, now)}
  </div>
</div>

<section><div class="wrap week-section">
  <div>
    <h2>Běžný týden</h2>
    ${weekChart(d)}
    ${busyOverview(d, busy)}
  </div>
  <div>
    <h2>Dovolená a změny</h2>
    ${exceptions(d, now ?? new Date())}
    ${d.closedOnHolidays ? '<p>O státních svátcích neordinujeme.</p>' : ''}
  </div>
</div></section>

${band(d, 'vchod', addressBlock(d))}

<section><div class="wrap answers">
  <h2>Než zavoláte</h2>
  <div>
    <details><summary>Berete nové pacienty?</summary><div class="fold"><div class="fold-in"><p>Teď ne. Objednat se mohou jen pacienti, kteří už u nás jsou registrovaní.</p></div></div></details>
    <details><summary>Nemůžu přijít na objednaný termín</summary><div class="fold"><div class="fold-in"><p>Dejte nám prosím vědět co nejdřív, ať termín využije někdo jiný. ${d.booking.url ? 'Termín z online objednávky změníte přes XDENT, jinak volejte' : 'Volejte'} v ordinační době ${phoneLink(d.practice.phone)}.</p></div></div></details>
    <details><summary>Bolí mě to a nemám termín</summary><div class="fold"><div class="fold-in"><p>Přečtěte si, <a href="bolest.html">co udělat hned</a>. ${bookingLink(d, urgent) ? 'Najdete tam i akutní termíny.' : 'Najdete tam i to, kam se obrátit.'}</p></div></div></details>
    <details><summary>Kolik mě to bude stát?</summary><div class="fold"><div class="fold-in"><p>Orientační ceny jsou v <a href="cenik.html">ceníku</a>. Konečnou cenu vám řekneme před ošetřením.</p></div></div></details>
    <details><summary>Jaké pojišťovny berete?${mark(d, 'insurers')}</summary><div class="fold"><div class="fold-in"><p>${d.insurers.map(esc).join(', ')}.</p></div></div></details>
  </div>
</div></section>`;
}

/** Full-width band: a photo beside one next step. Without a photo it becomes a slim text band. */
function band(d, slot, html) {
  const picture = photo(d, slot, 'photo-wide');
  return `<section class="visit${picture ? '' : ' visit-plain'}">${picture}<div class="visit-text">${html}</div></section>`;
}
const addressBlock = (d) => `<h2>${esc(d.practice.street)}, ${esc(d.practice.town)}${mark(d, 'address')}</h2>
    <p><a href="${mapLink(d)}" rel="noopener">Najít cestu na mapě</a></p>`;

const mapLink = (d) => `https://mapy.com/zakladni?q=${encodeURIComponent(`${d.practice.street}, ${d.practice.town}`)}`;

function pain(d, now) {
  const route = now ? painRoute(d, now) : null;
  const closure = now ? status(d, now).plan.closure : null;
  const urgent = d.booking.services.find((s) => s.urgent);
  const link = bookingLink(d, urgent);
  const hide = (name) => (route && route !== name ? ' hidden' : '');
  const s = closure?.substitute;
  return `${pageHead(d, now, 'Co vás trápí?', 'Vyberte potíž a poradíme, co udělat hned.')}
<div class="wrap page">
  <p class="alarm"><b>Volejte <a href="tel:155">155</a> hned, když:</b> ${redFlags}</p>
  <div class="pain">
    <div class="symptoms">
      ${advice.map((a) => `<details id="${a.id}">
        <summary>${a.icon}<span>${a.title}</span></summary>
        <div class="fold"><div class="fold-in advice"><ul>${a.now.map((x) => `<li>${x}</li>`).join('')}</ul><p><b>Pozor:</b> ${a.avoid}</p></div></div>
      </details>`).join('')}
      <p class="small">${d.confirmed.advice ? 'Rady schválila MUDr. Eva Vyhnalová. ' : `Rady čekají na schválení lékařkou.${mark(d, 'advice')} `}Nenahrazují vyšetření.</p>
    </div>
    <aside class="plate where" id="kam" tabindex="-1" aria-label="Kam se obrátit">
      <div data-route="practice"${hide('practice')}>
        <h2>Dnes vás ošetříme u nás</h2>
        ${link
    ? `<p><a class="button" href="${esc(link)}" rel="noopener">Vybrat akutní termín</a></p>${callButton(d, now)}`
    : `<p>Zavolejte a domluvíme se.</p>${callButton(d, now)}`}
      </div>
      <div data-route="substitute"${hide('substitute')}>
        <h2>Zastoupí nás${mark(d, 'closures')}</h2>
        <p data-route-sub>${s?.name ? person(s) : 'Zástup najdete na úvodní stránce.'}</p>
      </div>
      <div data-route="emergency"${route === 'practice' ? ' hidden' : ''}>
        <h2>Pohotovost${mark(d, 'emergency')}</h2>
        <p>${esc(d.emergency.hours)}<br>${person(d.emergency)}</p>
        <p data-reopening>${now && route !== 'practice' ? `Otevíráme ${esc(reopening(d, now))}.` : ''}</p>
      </div>
    </aside>
  </div>
</div>
${band(d, 'vchod', addressBlock(d))}`;
}

function booking(d, now) {
  const online = Boolean(d.booking.url), trial = demoOn(d);
  return `${pageHead(d, now, 'Objednání', 'Pro registrované pacienty. Nové teď bohužel nebereme.')}
<div class="wrap page">
  <div class="slip">
    <ul>
      ${d.booking.services.map((s) => {
    const link = bookingLink(d, s);
    return `<li><div><b>${esc(s.name)}</b><span>asi ${s.minutes} minut</span></div>
        <a class="button${s.urgent ? ' button-red' : ''}" href="${link ? esc(link) : tel(d.practice.phone)}"${link ? ' rel="noopener"' : ''} aria-label="${link ? 'Vybrat termín' : 'Zavolat'}: ${esc(s.name)}">${link ? 'Vybrat<span class="roomy"> termín</span>' : `${handset}Zavolat`}</a></li>`;
  }).join('')}
    </ul>
    <div class="stub">
      <h2>${online ? 'Jak to funguje' : trial ? 'Zatím nanečisto' : 'Zatím po telefonu'}${mark(d, 'booking')}</h2>
      ${online
    ? '<p>Tlačítko otevře objednávkový formulář XDENT. Volné termíny uvidíte tam a výběr rovnou potvrdíte.</p>'
    : trial ? '<p>Tlačítka teď otevřou zkušební formulář, který nic neodesílá. Po zapojení povedou do XDENTu.</p>'
      : '<p>Online objednávání připravujeme. Do té doby prosím volejte.</p>'}
      <h2>Změna nebo zrušení</h2>
      <p>Ozvěte se co nejdřív, ať termín využije někdo jiný.</p>
      ${callButton(d, now)}
      <h2>S sebou</h2>
      <p>Průkaz pojištěnce a seznam léků, které berete.</p>
    </div>
  </div>
</div>
${band(d, 'recepce', addressBlock(d))}`;
}

/** Draft only: shows how booking will feel. The form is built in the browser and sends nothing. */
function demo(d, now) {
  return `${pageHead(d, now, 'Vyberte si termín', 'Zkušební formulář. Nic se neodešle ani neuloží.')}
<div class="wrap page">
  <div class="slip demo">
    <form id="demo" novalidate><noscript>Ukázka potřebuje zapnutý JavaScript.</noscript></form>
    <div class="stub">
      <h2>Váš termín</h2>
      <p data-summary>Zatím nevybraný.</p>
      <h2>Jak to bude doopravdy</h2>
      <p>Tenhle krok převezme XDENT na své stránce. Volné časy vezme přímo z kalendáře ordinace, takže se nic nezapíše dvakrát.</p>
      ${callButton(d, now)}
    </div>
  </div>
</div>
${band(d, 'recepce', addressBlock(d))}`;
}

function prices(d, now) {
  return `${pageHead(d, now, `Ceník${mark(d, 'prices')}`, 'Konečnou cenu vám vždy řekneme před ošetřením.')}
<div class="wrap page">
  <div class="split price-split">
    <table class="prices" aria-label="Ceny ošetření"><tbody>
      ${d.prices.map((x) => `<tr><th scope="row"><b>${esc(x.name)}</b>${x.note ? `<span>${esc(x.note)}</span>` : ''}</th><td>${esc(x.price)}</td></tr>`).join('')}
    </tbody></table>
    <div>
      <h2>Smluvní pojišťovny${mark(d, 'insurers')}</h2>
      <ul class="plain">${d.insurers.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
    </div>
  </div>
</div>
${band(d, 'detail', `<h2>Potřebujete ošetření?</h2>
    <p><a href="objednani.html">Objednat se</a></p>
    <p><a href="bolest.html">Bolí mě zub</a></p>`)}`;
}

function practice(d, now) {
  const p = d.practice;
  return `${pageHead(d, now, 'Ordinace v Bzenci')}
<div class="wrap page">
  <div class="practice">
    ${photo(d, 'doktorka', 'photo-tall')}
    <div>
      <h2>Kde nás najdete${mark(d, 'address')}</h2>
      <p>${esc(p.street)}, ${esc(p.town)}<br><a href="${mapLink(d)}" rel="noopener">Najít cestu na mapě</a></p>
      <h2>Telefon</h2>
      ${callButton(d, now)}
      ${p.email ? `<h2>E-mail</h2><p><a href="mailto:${esc(p.email)}">${esc(p.email)}</a></p>` : ''}
    </div>
  </div>
  <div class="photo-pair">${photo(d, 'cekarna')}${photo(d, 'kreslo')}</div>
</div>`;
}

function privacy(d, now) {
  const p = d.practice;
  return `${pageHead(d, now, 'Soukromí')}
<div class="wrap page text">
  <p>Ordinace o vás přes tento web nesbírá žádné osobní údaje. Web nemá formuláře pro pacienty, neměří návštěvnost a nepoužívá cookies. Písma i obrázky načítá ze svého vlastního serveru.</p>
  <h2>Objednání</h2>
  <p>Termíny vyřizujeme v systému XDENT. Odkaz na objednání otevře jejich stránku, kde platí pravidla uvedená přímo tam.</p>
${now ? '' : `  <h2>Kde web běží</h2>
  <p>Stránky jsou uložené ve službě GitHub Pages. Její provozovatel, americká společnost GitHub, z bezpečnostních důvodů zaznamenává IP adresy návštěvníků. Ordinace k těmto záznamům nemá přístup.</p>
`}  <h2>Zdravotnická dokumentace</h2>
  <p>Dokumentaci vede ordinace, na web se nedostane. S dotazy se obraťte na ${esc(p.name)}, ${esc(p.street)}, ${esc(p.town)}, telefon ${phoneLink(p.phone)}.</p>
</div>
${band(d, 'vchod', addressBlock(d))}`;
}

function notFound(d, now) {
  return `${pageHead(d, now, 'Tahle stránka tu není')}
<div class="wrap page text">
  <p>Možná hledáte <a href="index.html">ordinační dobu</a> nebo <a href="bolest.html">pomoc při bolesti</a>.</p></div>
${band(d, 'vchod', addressBlock(d))}`;
}

