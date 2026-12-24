import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { plate, painRoute, announcedClosure, upcomingChanges, holiday, phoneHours, pragueNow, showRange } from '../public/assets/status.js';
import { gaps, parseList, share } from '../public/assets/day.js';
import { busyLevels, setDay } from '../src/days.mjs';
import { notices, renderNotices } from '../src/tisk.mjs';
import { validate } from '../src/validate.mjs';
import { renderPage, PAGES, pagesFor } from '../src/render.mjs';
import { structuredData } from '../src/google.mjs';

const D = {
  ...JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url))),
  hours: [[['08:00', '15:30']], [['08:00', '15:30']], [['08:00', '15:30']], [['12:00', '18:00']], [['08:00', '13:00']], [], []],
  closedOnHolidays: true, announceDays: 21, changes: [], photos: {},
  closures: [{ from: '2026-12-24', to: '2027-01-03', reason: 'Dovolená', substitute: { name: 'A', address: 'B', phone: '+420 000 000 000' } }],
};
// The tests must pass the same way before and after the practice fills in its real data.
D.confirmed = Object.fromEntries(Object.keys(D.confirmed).map((k) => [k, false]));
D.booking = { ...D.booking, url: '', services: [{ name: 'Akutní bolest', minutes: 20, serviceId: '', urgent: true }, { name: 'Prohlídka', minutes: 30, serviceId: '', urgent: false }] };
const at = (iso) => new Date(iso); // winter +01:00, summer +02:00
const big = (iso, d = D) => { const v = plate(d, at(iso)); return [v.state, v.label, v.big, v.sub]; };

test('open, and closed exactly at closing time', () => {
  assert.deepEqual(big('2026-12-09T10:00+01:00'), ['open', 'Právě ordinujeme, dnes do', '15:30', 'Středa 9. prosince']);
  assert.equal(big('2026-12-09T08:00+01:00')[0], 'open');
  assert.equal(big('2026-12-09T15:30+01:00')[0], 'closed');
});
test('before opening, tomorrow, weekend', () => {
  assert.deepEqual(big('2026-12-10T09:00+01:00').slice(1, 3), ['Dnes otevíráme v', '12:00']);
  assert.deepEqual(big('2026-12-09T20:00+01:00').slice(1, 3), ['Máme zavřeno. Zítra otevíráme v', '12:00']);
  assert.deepEqual(big('2026-12-11T14:00+01:00').slice(2), ['v pondělí', '14. prosince od 8:00']);
});
test('vacation', () => {
  assert.deepEqual(big('2026-12-23T22:00+01:00').slice(2), ['4. ledna', 'v pondělí od 8:00']);
  assert.match(big('2026-12-28T10:00+01:00')[1], /^Dovolená\. Otevíráme$/);
  assert.equal(announcedClosure(D, at('2026-12-02T10:00+01:00')), null);
  assert.ok(announcedClosure(D, at('2026-12-03T10:00+01:00')));
  assert.equal(announcedClosure(D, at('2027-01-04T00:01+01:00')), null);
});
test('break during the day and one-day change', () => {
  const d = { ...D, changes: [{ date: '2026-12-09', intervals: [['08:00', '11:00'], ['12:00', '14:00']] }] };
  assert.deepEqual(big('2026-12-09T11:30+01:00', d).slice(1, 3), ['Máme pauzu, pokračujeme v', '12:00']);
  assert.match(big('2026-12-09T09:00+01:00', d)[3], /od 12:00 do 14:00/);
});
test('Czech holidays and summer time', () => {
  assert.equal(holiday('2027-03-26'), 'Velký pátek');
  assert.equal(holiday('2027-03-29'), 'Velikonoční pondělí');
  assert.equal(holiday('2027-03-30'), null);
  assert.deepEqual(big('2027-03-29T10:00+02:00').slice(1, 3), ['Velikonoční pondělí. Zítra otevíráme v', '8:00']);
  assert.deepEqual(pragueNow(at('2026-07-01T22:30Z')), { iso: '2026-07-02', minutes: 30 });
});
test('pain routing', () => {
  assert.equal(painRoute(D, at('2026-12-09T10:00+01:00')), 'practice');
  assert.equal(painRoute(D, at('2026-12-09T20:00+01:00')), 'emergency');
  assert.equal(painRoute(D, at('2026-12-28T10:00+01:00')), 'substitute');
});
test('never opens again', () => {
  assert.equal(plate({ ...D, hours: [[], [], [], [], [], [], []] }, at('2026-12-09T10:00+01:00')).big, 'Zavřeno');
});
test('date ranges', () => {
  assert.equal(showRange('2027-02-15', '2027-02-19'), '15.–19. února');
  assert.equal(showRange('2026-12-24', '2027-01-03'), '24. prosince – 3. ledna');
});
test('validation rejects bad input', () => {
  const bad = (patch) => assert.throws(() => validate({ ...structuredClone(D), ...patch }, D));
  assert.equal(validate(structuredClone(D), D).revision, D.revision + 1);
  bad({ closures: [{ ...D.closures[0], to: '2026-12-01' }] });
  bad({ closures: [D.closures[0], D.closures[0]] });
  bad({ closures: [{ ...D.closures[0], from: '2027-02-31' }] });
  bad({ hours: D.hours.slice(1) });
  bad({ changes: [{ date: '2026-12-28', intervals: [['08:00', '12:00']] }] }); // inside a vacation
  bad({ practice: { ...D.practice, phone: '+1        2' } });
  for (const url of ['javascript:alert(1)', 'http://a.xdent.cz', 'https://xdent.cz.evil.com']) bad({ booking: { ...D.booking, url } });
});
test('pages escape staff text and show or hide sample marks', () => {
  const x = '</script><img src=x onerror=alert(1)>';
  const d = structuredClone(D);
  d.closures[0].reason = x; d.practice.name = x; d.prices[0].name = x;
  for (const f of Object.keys(PAGES)) assert.ok(!renderPage(f, d, at('2026-12-28T10:00+01:00')).includes('<img src=x'), f);
  const done = { ...D, confirmed: Object.fromEntries(Object.keys(D.confirmed).map((k) => [k, true])) };
  for (const f of Object.keys(PAGES)) assert.ok(!renderPage(f, done, new Date()).includes('ukázka'), f);
  const booked = { ...D, booking: { ...D.booking, url: 'https://zubikov.xdent.cz/wizard/clinic-selection' } };
  assert.match(renderPage('objednani.html', booked, new Date()), /https:\/\/zubikov\.xdent\.cz\/wizard\/clinic-selection/);
});
test('colours are readable (contrast at least 4.5)', () => {
  const css = readFileSync(new URL('../public/assets/style.css', import.meta.url), 'utf8');
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const theme of [':root']) {
    const block = css.slice(css.indexOf(`\n${theme}{--wall`)).match(/\{([^}]+)\}/)[1];
    const c = { white: '#ffffff', night: '#0f2b3c', ...Object.fromEntries([...block.matchAll(/--(\w+):(#\w{6})/g)].map((m) => [m[1], m[2]])) };
    assert.equal(Object.keys(c).length, 15, theme);
    const pairs = { ink: ['wall', 'tint', 'paper', 'card'], link: ['paper', 'card', 'glaze', 'tint'], alert: ['paper', 'card', 'glaze'], white: ['enamel', 'deep', 'alarm'], night: ['accent'] };
    for (const [text, surfaces] of Object.entries(pairs)) for (const on of surfaces) {
      const r = ratio(c[text], c[on]);
      assert.ok(r >= 4.5, `${theme} ${text} on ${on}: ${r.toFixed(2)}`);
    }
  }
});
test('pasted lists', () => {
  const list = parseList('Středa 23.12.2026\n8:30 Nováková Jana, prohlídka\n08.00-08:20\tNovák Petr\tkaz\n25:00 Nikdo\nbez času');
  assert.deepEqual(list.map((x) => [x.time, x.minutes, x.name, x.service]), [['08:00', 20, 'Novák Petr', 'kaz'], ['08:30', 30, 'Nováková Jana', 'prohlídka']]);
});
test('gaps and how full a day is', () => {
  const items = [{ time: '08:00', minutes: 60 }, { time: '09:30', minutes: 30 }];
  assert.deepEqual(gaps(items, [['08:00', '12:00']]).map((g) => [g.from, g.to]), [['09:00', '09:30'], ['10:00', '12:00']]);
  assert.equal(share(items, [['08:00', '12:00']]), 90 / 240);
  assert.equal(share([], []), 0);
});
test('patient names never reach public pages, and closed days are skipped', () => {
  const now = at('2026-12-23T10:00+01:00');
  setDay(D, pragueNow().iso, [{ time: '08:00', minutes: 30, name: 'Tajné Jméno' }]);
  const busy = busyLevels(D, {}, now);
  assert.deepEqual(Object.keys(busy).slice(0, 2), ['2026-12-23', '2027-01-04']);
  for (const f of pagesFor(D)) assert.ok(!/Tajné|Vzorný Petr|Zkušební Marie/.test(renderPage(f, D, now, busy)), f);
  const done = { ...D, confirmed: Object.fromEntries(Object.keys(D.confirmed).map((k) => [k, true])) };
  assert.deepEqual(busyLevels(done, {}, now), {});
  assert.ok(!pagesFor(done).includes('ukazka.html'));
});
test('when the phone is answered', () => {
  assert.deepEqual(phoneHours(D, at('2026-12-09T10:00+01:00')), { open: true, text: 'Zvedáme dnes do 15:30' });
  assert.equal(phoneHours(D, at('2026-12-10T10:00+01:00')).text, 'Zvedneme dnes od 12:00');
  assert.equal(phoneHours(D, at('2026-12-11T14:00+01:00')).text, 'Zvedneme v pondělí od 8:00');
  assert.equal(phoneHours(D, at('2026-12-23T20:00+01:00')).text, 'Zvedneme 4. ledna od 8:00');
});

test('the key is for visitors, the person only for signed-in staff, neither on the export', () => {
  for (const f of Object.keys(PAGES)) {
    const visitor = renderPage(f, D, new Date()), staff = renderPage(f, D, new Date(), {}, { staff: true }), out = renderPage(f, D, null);
    assert.ok(visitor.includes('class="staff"') && !visitor.includes('class="me"'), f);
    assert.ok(staff.includes('class="me"') && !staff.includes('class="staff"'), f);
    assert.ok(!out.includes('class="staff"') && !out.includes('class="me"'), f);
  }
});

test('the bar for phones offers a call only while somebody answers', () => {
  const dock = (f, when) => /<nav class="dock"[\s\S]*?<\/nav>/.exec(renderPage(f, D, when))?.[0];
  assert.ok(!/data-dock-call hidden/.test(dock('index.html', at('2026-12-09T10:00+01:00'))));
  for (const when of [at('2026-12-26T10:00+01:00'), null]) assert.match(dock('index.html', when), /data-dock-call hidden/);
  assert.ok(!dock('objednani.html', null).includes('objednani.html'));
  assert.match(dock('bolest.html', null), /href="#kam"/);
  assert.match(renderPage('bolest.html', D, null), /id="kam"/);
  assert.equal(dock('ukazka.html', null), undefined);
});
test('one-day changes are announced ahead', () => {
  const d = { ...D, changes: [{ date: '2027-01-15', intervals: [] }, { date: '2027-01-08', intervals: [['08:00', '10:00'], ['11:00', '12:30']] }, { date: '2026-12-28', intervals: [['08:00', '09:00']] }] };
  // The one inside the vacation never applies, so it is not announced either.
  assert.deepEqual(upcomingChanges(d, at('2026-12-20T10:00+01:00')).map((c) => c.date), ['2027-01-08', '2027-01-15']);
  assert.deepEqual(upcomingChanges(d, at('2027-01-09T10:00+01:00')).map((c) => c.date), ['2027-01-15']);
  const notice = (iso) => /<section class="notice notice-changes"[^]*?<\/section>/.exec(renderPage('index.html', d, iso && at(iso)))[0];
  const shown = (iso) => [...notice(iso).matchAll(/<p [^>]*data-until="([^"]+)"(?! hidden)/g)].map((m) => m[1]);
  assert.deepEqual(shown('2026-12-17T10:00+01:00'), []); // 22 days ahead
  assert.match(notice('2026-12-17T10:00+01:00'), /data-changes hidden/);
  assert.deepEqual(shown('2026-12-18T10:00+01:00'), ['2027-01-08']); // 21 days ahead
  assert.deepEqual(shown('2026-12-26T10:00+01:00'), ['2027-01-08', '2027-01-15']);
  assert.match(notice('2026-12-26T10:00+01:00'), /Pátek 8\. ledna<\/b> výjimečně ordinujeme 8:00–10:00 a 11:00–12:30/);
  assert.match(notice('2026-12-26T10:00+01:00'), /Pátek 15\. ledna<\/b> výjimečně zavřeno/);
  assert.ok(!renderPage('index.html', D, at('2026-12-26T10:00+01:00')).includes('notice-changes'));
});
test('hours for search engines', () => {
  const d = { ...D, changes: [{ date: '2027-01-08', intervals: [['08:00', '11:00']] }] };
  const s = structuredData(d, 'https://a.cz', at('2026-12-26T10:00+01:00'));
  assert.equal(s.telephone, '+420777800722');
  assert.equal(s.openingHoursSpecification.length, 5);
  assert.deepEqual(s.openingHoursSpecification[3], { '@type': 'OpeningHoursSpecification', dayOfWeek: 'https://schema.org/Thursday', opens: '12:00', closes: '18:00' });
  const on = (iso) => s.specialOpeningHoursSpecification.filter((x) => x.validFrom <= iso && iso <= x.validThrough).map((x) => [x.opens, x.closes]);
  assert.deepEqual(on('2026-12-28'), [['00:00', '00:00']]); // vacation
  assert.deepEqual(on('2027-01-01'), [['00:00', '00:00']]); // a holiday inside it is not listed twice
  assert.deepEqual(on('2027-01-08'), [['08:00', '11:00']]); // one-day change
  assert.deepEqual(on('2027-03-26'), [['00:00', '00:00']]); // Good Friday
  assert.deepEqual(on('2027-05-01'), []); // a holiday on a Saturday, closed anyway
});

test('door notices', () => {
  const now = at('2026-12-20T10:00+01:00');
  const d = structuredClone({ ...D, changes: [{ date: '2027-01-08', intervals: [['08:00', '11:00']] }, { date: '2027-01-14', intervals: [] }] });
  assert.deepEqual(notices(d, now).map((n) => n.id), ['2026-12-24', '2027-01-08', '2027-01-14']);
  const page = (id, x = d) => renderNotices(x, id, now).replace(/<div class="tools">[^]*?<\/div>\n<article/, '<article');
  assert.match(page('2026-12-24'), /Zavřeno[^]*24\. prosince – 3\. ledna[^]*Otevíráme v pondělí 4\. ledna v 8:00[^]*Akutní případy ošetří/);
  assert.match(page('2027-01-08'), /8:00–11:00[^]*Pátek 8\. ledna[^]*Potom otevíráme v pondělí 11\. ledna v 8:00/);
  assert.match(page('2027-01-14'), /Otevíráme v pátek 15\. ledna v 8:00/);
  assert.ok(page('nesmysl').includes('24. prosince')); // unknown date: the nearest one
  assert.match(renderNotices(D, null, at('2027-01-10T10:00+01:00')), /není co tisknout/);
  // Unconfirmed details stay marked on paper too, confirmed ones do not.
  assert.ok(page('2026-12-24').includes('ukázka'));
  d.confirmed = { ...d.confirmed, closures: true, emergency: true };
  assert.ok(!page('2026-12-24').includes('ukázka'));
  d.closures[0].reason = d.closures[0].substitute.name = '<img src=x>';
  assert.ok(!renderNotices(d, null, now).includes('<img src=x'));
});
