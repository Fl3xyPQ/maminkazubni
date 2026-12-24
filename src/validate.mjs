// Checks everything the staff form sends and returns a clean copy. Unknown fields are dropped.
import { showDate } from '../public/assets/status.js';
import { PHOTO_SLOTS } from './render.mjs';

export class Invalid extends Error {}
const fail = (msg) => { throw new Invalid(msg); };

const text = (v, name, max = 200, required = false) => {
  if (typeof v !== 'string') fail(`${name}: chybí hodnota.`);
  const s = v.trim();
  if (required && !s) fail(`${name}: vyplňte prosím.`);
  if (s.length > max) fail(`${name}: nejvýš ${max} znaků.`);
  return s;
};
const phone = (v, name, required = false) => {
  const s = text(v, name, 30, required);
  if (s && !(/^\+?[\d ]{9,20}$/.test(s) && s.replace(/\D/g, '').length >= 9)) fail(`${name}: použijte jen číslice, třeba +420 777 800 722.`);
  return s;
};
const date = (v, name) => {
  const ok = typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  return ok ? v : fail(`${name}: vyberte datum.`);
};
const list = (v, name, max) => {
  if (!Array.isArray(v)) fail(`${name}: chybí seznam.`);
  if (v.length > max) fail(`${name}: nejvýš ${max} položek.`);
  return v;
};
const id = (v, name) => {
  const s = text(v, name, 60);
  return !s || /^[\w-]+$/.test(s) ? s : fail(`${name}: neplatné ID z XDENT.`);
};
const intervals = (v, name) => {
  let last = '';
  return list(v, name, 3).map((slot) => {
    const [a, b] = Array.isArray(slot) ? slot : [];
    if (![a, b].every((t) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t))) fail(`${name}: vyplňte začátek i konec.`);
    if (a >= b) fail(`${name}: konec musí být později než začátek.`);
    if (a < last) fail(`${name}: časy se překrývají.`);
    last = b;
    return [a, b];
  });
};

export function validate(d, current) {
  if (!d || typeof d !== 'object') fail('Neplatná data.');
  const obj = (v, name) => (v && typeof v === 'object' && !Array.isArray(v) ? v : fail(`${name}: chybí údaje.`));
  const p = obj(d.practice, 'Kontakt'), e = obj(d.emergency, 'Pohotovost'), b = obj(d.booking, 'XDENT');

  const url = text(b.url, 'Adresa XDENT', 300);
  if (url) {
    let u;
    try { u = new URL(url); } catch { fail('Adresa XDENT: zkopírujte celou adresu včetně https://.'); }
    if (u.protocol !== 'https:' || !u.hostname.endsWith('.xdent.cz') || u.username) fail('Adresa XDENT: musí začínat https:// a končit na xdent.cz.');
  }
  const email = text(p.email, 'E-mail', 120);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('E-mail: zkontrolujte adresu.');
  const ico = text(p.ico, 'IČO', 8);
  if (ico && !/^\d{8}$/.test(ico)) fail('IČO: má mít 8 číslic.');
  const announce = Number(d.announceDays);
  if (!Number.isInteger(announce) || announce < 0 || announce > 90) fail('Oznámit předem: zadejte 0 až 90 dní.');
  if (list(d.hours, 'Ordinační doba', 7).length !== 7) fail('Ordinační doba: chybí některý den.');

  const closures = list(d.closures, 'Dovolené', 60).map((c) => {
    const from = date(c?.from, 'Dovolená, první den'), to = date(c?.to, 'Dovolená, poslední den');
    if (to < from) fail('Dovolená: poslední den je dřív než první.');
    const s = obj(c.substitute, 'Zástup');
    const substitute = {
      name: text(s.name, 'Zástup, jméno', 100), address: text(s.address, 'Zástup, adresa'), phone: phone(s.phone, 'Zástup, telefon'),
    };
    if (substitute.name && !(substitute.address && substitute.phone)) fail('Zástup: doplňte adresu i telefon.');
    return { from, to, reason: text(c.reason, 'Dovolená, důvod', 60, true), substitute };
  }).sort((a, z) => a.from.localeCompare(z.from));
  closures.forEach((c, i) => { if (i && c.from <= closures[i - 1].to) fail('Dovolené: dvě období se překrývají.'); });

  const changes = list(d.changes, 'Změny', 60).map((c) => ({ date: date(c?.date, 'Změna, den'), intervals: intervals(c.intervals, 'Změna, čas') }))
    .sort((a, z) => a.date.localeCompare(z.date));
  if (new Set(changes.map((c) => c.date)).size !== changes.length) fail('Změny: jeden den je zadaný dvakrát.');
  // A closure always wins, so such a change would silently never show.
  const lost = changes.find((x) => closures.some((c) => c.from <= x.date && x.date <= c.to));
  if (lost) fail(`Změna ${showDate(lost.date)}: ten den máte zadanou dovolenou. Zkraťte dovolenou, nebo změnu odeberte.`);

  return {
    revision: current.revision + 1,
    practice: {
      name: text(p.name, 'Jméno', 100, true), street: text(p.street, 'Ulice', 100, true), town: text(p.town, 'Obec', 60, true),
      phone: phone(p.phone, 'Telefon', true), email, ico,
    },
    hours: d.hours.map((x) => intervals(x, 'Ordinační doba')),
    closedOnHolidays: d.closedOnHolidays === true,
    announceDays: announce,
    closures, changes,
    emergency: {
      name: text(e.name, 'Pohotovost, název', 120, true), address: text(e.address, 'Pohotovost, adresa', 200, true),
      phone: phone(e.phone, 'Pohotovost, telefon'), hours: text(e.hours, 'Pohotovost, doba', 200),
    },
    booking: {
      url, locationId: id(b.locationId, 'ID pobočky'), staffId: id(b.staffId, 'ID zaměstnance'),
      services: list(b.services, 'Služby', 20).map((s) => {
        const minutes = Number(s?.minutes);
        if (!Number.isInteger(minutes) || minutes < 5 || minutes > 480) fail('Služby: délka má být 5 až 480 minut.');
        return { name: text(s.name, 'Služba', 80, true), minutes, serviceId: id(s.serviceId, 'ID služby'), urgent: s.urgent === true };
      }),
    },
    insurers: list(d.insurers, 'Pojišťovny', 20).map((x) => text(x, 'Pojišťovna', 80, true)),
    prices: list(d.prices, 'Ceník', 150).map((x) => ({
      name: text(x?.name, 'Ceník, ošetření', 120, true), price: text(x.price, 'Ceník, cena', 60, true), note: text(x.note, 'Ceník, poznámka', 200),
    })),
    photos: Object.fromEntries(Object.entries(current.photos).filter(([k]) => k in PHOTO_SLOTS)),
    confirmed: Object.fromEntries(Object.keys(current.confirmed).map((k) => [k, d.confirmed?.[k] === true])),
  };
}
