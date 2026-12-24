// A4 notices for the practice's door, made from the saved vacations and one-day changes.
// Served to signed-in staff at /tisk; not part of the public export.
import { DAYS, ON_DAY, changeText, nextOpening, showDate, showRange, showTime, upcomingChanges, upcomingClosures, weekday } from '../public/assets/status.js';
import { esc, mark, shortPhone } from './render.mjs';

/** Everything that can be printed now, by date. */
export function notices(d, now = new Date()) {
  return [
    ...upcomingClosures(d, now).map((c) => ({ id: c.from, name: `${showRange(c.from, c.to)}, ${c.reason}`, label: c.reason, big: 'Zavřeno', when: showRange(c.from, c.to), last: c.to, substitute: c.substitute })),
    ...upcomingChanges(d, now).map((c) => {
      const day = DAYS[weekday(c.date)], when = `${day[0].toUpperCase()}${day.slice(1)} ${showDate(c.date)}`;
      const open = c.intervals.map(([a, b]) => `${showTime(a)}–${showTime(b)}`);
      return open.length
        ? { id: c.date, name: `${showDate(c.date)}, ${changeText(c)}`, label: 'Výjimečně ordinujeme', big: open.join('<br>'), hours: true, when, last: c.date }
        : { id: c.date, name: `${showDate(c.date)}, ${changeText(c)}`, label: 'Výjimečně', big: 'Zavřeno', when, last: c.date };
    }),
  ].sort((a, b) => a.id.localeCompare(b.id));
}

const contact = (title, p, sample, hours = '') => `<section><h2>${title}${sample}</h2>
      <p class="who">${esc(p.name)}</p>
      <p>${esc(p.address)}</p>
      ${hours ? `<p>${esc(hours)}</p>` : ''}
      ${p.phone ? `<p class="number">${esc(shortPhone(p.phone))}</p>` : ''}</section>`;

const corners = [[14.4, 14.4], [195.6, 14.4], [14.4, 281.6], [195.6, 281.6]];
const frame = `<svg class="frame" viewBox="0 0 210 296" aria-hidden="true"><path d="M20.5 14.4H189.5M20.5 281.6H189.5M14.4 20.5V275.5M195.6 20.5V275.5"/>${corners.map(([x, y]) =>
  `<circle cx="${x}" cy="${y}" r="2.3"/><circle class="dot" cx="${x}" cy="${y}" r=".7"/>`).join('')}</svg>`;

function sheet(d, n) {
  const next = nextOpening(d, n.last, 1440);
  const sub = n.substitute?.name ? n.substitute : null;
  const p = d.practice;
  return `<article class="sheet">${frame}<div class="face">
    <header>
      <p class="label">${esc(n.label)}</p>
      <h1${n.hours ? ' class="hours"' : ''}>${n.big}</h1>
      <p class="when">${esc(n.when)}${mark(d, 'closures')}</p>
      ${next ? `<p class="next">${n.hours ? 'Potom otevíráme' : 'Otevíráme'} ${ON_DAY[weekday(next.iso)]} ${showDate(next.iso)} v ${showTime(next.time)}</p>` : ''}
    </header>
    <div class="help${sub ? '' : ' help-one'}">
      ${sub ? contact('Akutní případy ošetří', sub, mark(d, 'closures')) : ''}
      ${contact('Zubní pohotovost', d.emergency, mark(d, 'emergency'), d.emergency.hours)}
    </div>
    <footer><b>${esc(p.name)}</b><span>zubní ordinace ${esc(p.town)}</span><span class="tel">${esc(shortPhone(p.phone))}</span></footer>
  </div></article>`;
}

export function renderNotices(d, id, now = new Date()) {
  const list = notices(d, now);
  const n = list.find((x) => x.id === id) ?? list[0];
  const unsure = n && (!d.confirmed.closures || !d.confirmed.emergency);
  return `<!doctype html>
<html lang="cs">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Oznámení na dveře${n ? `, ${esc(n.when)}` : ''}</title>
<link rel="icon" href="assets/icon.svg" type="image/svg+xml">
<link rel="stylesheet" href="assets/style.css">
<link rel="stylesheet" href="assets/tisk.css">
<script defer src="assets/tisk.js"></script>
</head>
<body>
<div class="tools">
  <div><h2>Oznámení na dveře</h2>
  ${list.length ? `<nav aria-label="Vyberte oznámení"><ul>${list.map((x) => `<li><a href="tisk?od=${x.id}"${x === n ? ' aria-current="page"' : ''}>${esc(x.name)}</a></li>`).join('')}</ul></nav>`
    : '<p>Teď není co tisknout. Nejdřív ve správě zadejte a uložte dovolenou nebo změnu.</p>'}
  ${unsure ? '<p class="unsure">Některé údaje ještě nejsou ověřené. Značka <span class="sample">ukázka</span> se vytiskne také, dokud je ve správě nepotvrdíte.</p>' : ''}</div>
  <p class="do">${n ? '<button type="button" class="button" data-print>Vytisknout</button>' : ''}<a href="sprava#hodiny">Zpět do správy</a></p>
</div>
${n ? sheet(d, n) : ''}
</body>
</html>`;
}
