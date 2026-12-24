// Staff page, first tab: today's patients to tick off, free gaps and how full each day is.
import { DAYS, showDate, showTime, shortDay, weekday, pragueNow, toMinutes } from './status.js';
import { LEVELS, gaps, level, parseList, share } from './day.js';

export function dayPanel(el, call) {
  let days = [], selected = null, hideNames = localStorage.getItem('hideNames') === '1', pasting = false;
  const strip = el('div', { class: 'days' });
  strip.setAttribute('role', 'group');
  strip.setAttribute('aria-label', 'Vyberte den');
  const view = el('div');
  const message = el('p', { class: 'error' });
  message.setAttribute('role', 'alert');
  const panel = el('div', { class: 'day-panel' }, strip, message, view);

  const day = () => days.find((d) => d.iso === selected) || days[0];
  const initials = (name) => name.split(/\s+/).map((w) => `${w[0]}.`).join(' ');

  async function run(method, route, body) {
    message.textContent = '';
    try { ({ days } = await call(route, method, body)); draw(); return true; } catch (e) {
      message.textContent = e.code === 401 ? 'Přihlášení vypršelo. Obnovte stránku a přihlaste se.' : e.message;
      return false;
    }
  }

  function drawStrip() {
    const today = pragueNow().iso;
    strip.replaceChildren(...days.map((d) => {
      const full = share(d.items, d.intervals), known = d.items.length > 0;
      const bar = el('span', { class: 'fill' });
      bar.style.setProperty('--full', known ? full : 0);
      const b = el('button', { type: 'button', onclick: () => { selected = d.iso; pasting = false; draw(); } },
        el('b', { textContent: d.iso === today ? 'dnes' : shortDay(d.iso) }), bar,
        el('span', { textContent: !d.intervals.length ? 'zavřeno' : known ? LEVELS[level(full)] : 'bez seznamu' }));
      b.setAttribute('aria-pressed', d.iso === selected);
      return b;
    }));
  }

  function patient(d, x, next) {
    const input = el('input', { type: 'checkbox', checked: x.done });
    input.onchange = () => { x.done = input.checked; draw(); run('PATCH', `den/${d.iso}`, { id: x.id, done: x.done }); };
    return el('li', { class: `${x.done ? 'done' : ''}${x === next ? ' next' : ''}` }, el('label', {}, input,
      el('b', { textContent: showTime(x.time) }),
      el('span', { class: 'who', textContent: hideNames ? initials(x.name) : x.name }),
      el('span', { class: 'what', textContent: `${x.service ? `${x.service}, ` : ''}${x.minutes} min` })));
  }

  function pasteBox(d) {
    const area = el('textarea', { rows: 7, placeholder: '8:00 Nováková Jana, prohlídka\n8:30 Novák Petr, ošetření kazu' });
    const count = el('p', { textContent: 'Každý pacient na svém řádku, nejdřív čas a pak jméno.' });
    count.setAttribute('role', 'status');
    const save = el('button', { type: 'button', class: 'main', textContent: 'Použít tento seznam', disabled: true });
    let found = [];
    area.oninput = () => {
      found = parseList(area.value);
      const lines = area.value.split('\n').filter((l) => l.trim()).length;
      save.disabled = !found.length;
      count.textContent = found.length ? `Rozpoznáno ${found.length} z ${lines} řádků.${found.length < lines ? ' Řádky bez času vynecháme.' : ''}` : 'Zatím nevidím žádný řádek s časem a jménem.';
    };
    save.onclick = async () => { pasting = false; if (!await run('PUT', `den/${d.iso}`, { items: found })) pasting = true; };
    return el('div', { class: 'paste' }, el('label', {}, `Seznam na ${showDate(d.iso)}`, area), count,
      el('div', { class: 'row' }, save, el('button', { type: 'button', textContent: 'Zrušit', onclick: () => { pasting = false; draw(); } })));
  }

  function draw() {
    if (!day()) return;
    selected = day().iso;
    drawStrip();
    const d = day(), today = pragueNow();
    const name = DAYS[weekday(d.iso)];
    const done = d.items.filter((x) => x.done).length;
    const next = d.items.find((x) => !x.done);
    const free = gaps(d.items, d.intervals);
    const rows = [...d.items.map((x) => [x.time, patient(d, x, d.iso === today.iso ? next : null)]),
      ...(d.items.length ? free : []).filter((g) => d.iso !== today.iso || toMinutes(g.to) > today.minutes).map((g) => [g.from,
        el('li', { class: 'gap', textContent: `volno ${showTime(g.from)}–${showTime(g.to)}` })])]
      .sort((a, b) => a[0].localeCompare(b[0])).map((r) => r[1]);

    const freeMinutes = free.reduce((s, g) => s + g.minutes, 0);
    const summary = d.items.length
      ? `Hotovo ${done} z ${d.items.length}. ${freeMinutes ? `Volného času ${Math.floor(freeMinutes / 60) ? `${Math.floor(freeMinutes / 60)} h ` : ''}${freeMinutes % 60 ? `${freeMinutes % 60} min` : ''}`.trim() + '.' : 'Žádné volné místo.'}`
      : d.intervals.length ? 'Na tento den zatím není seznam.' : 'Tento den máte zavřeno.';
    const scroll = view.querySelector('.patients')?.scrollTop;
    const focused = document.activeElement?.closest?.('.patients') ? [...view.querySelectorAll('input')].indexOf(document.activeElement) : -1;
    view.replaceChildren(
      el('div', { class: 'day-head' },
        el('div', {}, el('h2', { textContent: `${name[0].toUpperCase()}${name.slice(1)} ${showDate(d.iso)}` }), el('p', { textContent: summary })),
        el('div', { class: 'row' },
          d.items.length ? el('button', { type: 'button', textContent: hideNames ? 'Ukázat jména' : 'Skrýt jména', onclick: () => { hideNames = !hideNames; localStorage.setItem('hideNames', hideNames ? '1' : '0'); draw(); } }) : null,
          d.intervals.length ? el('button', { type: 'button', class: d.items.length && !d.sample ? '' : 'main', textContent: 'Vložit seznam z XDENTu', onclick: () => { pasting = true; draw(); view.querySelector('textarea').focus(); } }) : null)),
      ...(d.sample && d.items.length ? [el('p', { class: 'sample-note', textContent: 'Tohle jsou vymyšlení pacienti na ukázku. Zmizí, jakmile vložíte skutečný seznam.' })] : []),
      ...(pasting ? [pasteBox(d)] : []),
      el('ol', { class: 'patients' }, ...rows),
      ...(!d.sample && d.items.length ? [el('button', { type: 'button', class: 'remove', textContent: 'Smazat seznam tohoto dne', onclick: () => confirm('Smazat seznam tohoto dne?') && run('DELETE', `den/${d.iso}`) })] : []),
      el('p', { class: 'small', textContent: 'Jména se nikam neukládají a na veřejný web se nedostanou. Po skončení dne nebo vypnutí webu zmizí. Návštěvníci vidí jen to, jestli je ten den dost místa, nebo skoro plno.' }));
    if (scroll) view.querySelector('.patients').scrollTop = scroll;
    if (focused >= 0) view.querySelectorAll('input')[focused]?.focus();
  }

  const load = () => run('GET', 'den');
  // Another computer may be ticking the same list.
  const timer = setInterval(() => {
    if (!panel.isConnected) clearInterval(timer);
    else if (!document.hidden && !pasting && !panel.closest('[hidden]')) load();
  }, 20_000);
  load();
  return panel;
}
