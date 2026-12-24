// Local web server: public pages plus the password-protected staff form at /sprava.
// No outside packages. Listens on this computer only unless HOST is set.
import http from 'node:http';
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile, writeFile, rename, mkdir, readdir, unlink, appendFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderPage, pagesFor, CSP, PHOTO_SLOTS } from './src/render.mjs';
import { renderNotices } from './src/tisk.mjs';
import { validate, Invalid } from './src/validate.mjs';
import { busyLevels, checkDate, clearDay, getDays, setDay, tick } from './src/days.mjs';

const scrypt = promisify(scryptCb);
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'data'));
const PORT = Number(process.env.PORT || 4321);
const HOST = process.env.HOST || '127.0.0.1';
const HTTPS = process.env.HTTPS === '1'; // set when running behind an HTTPS proxy
const file = (name) => path.join(DATA, name);

const TYPES = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
};
const HEADERS = {
  'Content-Security-Policy': `${CSP}; connect-src 'self'; form-action 'self'; frame-ancestors 'none'`,
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  ...(HTTPS && { 'Strict-Transport-Security': 'max-age=31536000' }),
};

const sessions = new Map(); // id -> { csrf, expires }
const SESSION_MS = 8 * 3600e3;
let failures = [];
let queue = Promise.resolve(); // one write at a time
const exclusive = (fn) => (queue = queue.then(fn, fn));

class HttpError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const load = async () => JSON.parse(await readFile(file('site.json'), 'utf8'));
/** Only an extra on the public page, so a missing or damaged file must never take the site down. */
const loadShares = async () => {
  try { return JSON.parse(await readFile(file('plno.json'), 'utf8')) ?? {}; } catch (e) {
    if (e.code !== 'ENOENT') console.error('plno.json nejde přečíst:', e.message);
    return {};
  }
};
async function saveShare(iso, share) {
  const today = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const shares = Object.fromEntries(Object.entries(await loadShares()).filter(([d]) => d >= today && d !== iso));
  if (share !== null) shares[iso] = Math.round(share * 100) / 100;
  await writeFile(file('plno.json.tmp'), JSON.stringify(shares));
  await rename(file('plno.json.tmp'), file('plno.json'));
}
const loadAuth = async () => {
  try { return JSON.parse(await readFile(file('auth.json'), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; }
};
const log = (event) => appendFile(file('log.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), event })}\n`);

async function save(data) {
  await mkdir(file('backups'), { recursive: true });
  await copyFile(file('site.json'), file(`backups/${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
  const old = (await readdir(file('backups'))).sort().slice(0, -50);
  await Promise.all(old.map((f) => unlink(file(`backups/${f}`))));
  await writeFile(file('site.json.tmp'), `${JSON.stringify(data, null, 2)}\n`);
  await rename(file('site.json.tmp'), file('site.json'));
}

async function body(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'Soubor je příliš velký.');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
const json = async (req) => {
  try { return JSON.parse((await body(req, 300_000)).toString('utf8')); } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'Neplatná data.');
  }
};

const send = (res, code, content, type, extra = {}) => {
  res.writeHead(code, { ...HEADERS, 'Content-Type': type, 'Cache-Control': 'no-store', ...extra });
  res.end(content);
};
const reply = (res, code, obj, extra) => send(res, code, JSON.stringify(obj), 'application/json; charset=utf-8', extra);

const cookie = (value, age) => `sprava=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${HTTPS ? '; Secure' : ''}`;
function session(req) {
  const id = /(?:^|; )sprava=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const s = id && sessions.get(id);
  if (!s) return null;
  if (s.expires < Date.now()) { sessions.delete(id); return null; }
  return { id, ...s };
}
function login(res) {
  for (const [old, s] of sessions) if (s.expires < Date.now()) sessions.delete(old);
  const id = randomBytes(32).toString('base64url'), csrf = randomBytes(24).toString('base64url');
  sessions.set(id, { csrf, expires: Date.now() + SESSION_MS });
  reply(res, 200, { csrf }, { 'Set-Cookie': cookie(id, SESSION_MS / 1000) });
}
const hash = (password, salt) => scrypt(password.normalize('NFKC'), salt, 64, { N: 2 ** 16, r: 8, p: 1, maxmem: 128 * 2 ** 20 });
/** Somebody sitting at this computer. Behind a proxy every visitor looks local, so then nobody counts as local. */
const isLocal = (req) => !HTTPS && !['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'via'].some((h) => h in req.headers) && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '') && /^(::ffff:)?127\.|^::1$/.test(req.socket.remoteAddress);

async function api(req, res, route) {
  const write = req.method !== 'GET';
  if (write) {
    const origin = req.headers.origin;
    if (!URL.canParse(origin) || new URL(origin).host !== req.headers.host) throw new HttpError(403, 'Požadavek přišel z jiné stránky.');
  }
  const s = session(req);

  if (route === 'stav' && !write) return reply(res, 200, { setup: !(await loadAuth()), csrf: s?.csrf ?? null });

  if (route === 'nastavit' && req.method === 'POST') {
    const { password } = await json(req);
    return exclusive(async () => {
      if (await loadAuth()) throw new HttpError(409, 'Heslo už je nastavené.');
      if (!isLocal(req)) throw new HttpError(403, 'První heslo nastavte přímo na počítači, kde web běží.');
      if (typeof password !== 'string' || password.length < 12 || password.length > 200) throw new HttpError(400, 'Heslo musí mít aspoň 12 znaků.');
      const salt = randomBytes(16).toString('hex');
      await writeFile(file('auth.json'), JSON.stringify({ salt, hash: (await hash(password, salt)).toString('hex') }), { mode: 0o600 });
      await log('heslo nastaveno');
      login(res);
    });
  }
  if (route === 'prihlasit' && req.method === 'POST') {
    failures = failures.filter((t) => t > Date.now() - 15 * 60e3);
    if (failures.length >= 8) throw new HttpError(429, 'Příliš mnoho pokusů. Zkuste to za 15 minut.');
    const { password } = await json(req);
    const auth = await loadAuth();
    if (!auth || typeof password !== 'string' || password.length > 200) throw new HttpError(401, 'Heslo nesouhlasí.');
    failures.push(Date.now()); // counted before the slow check, so parallel guesses are limited too
    if (!timingSafeEqual(await hash(password, auth.salt), Buffer.from(auth.hash, 'hex'))) {
      await log('neúspěšné přihlášení');
      throw new HttpError(401, 'Heslo nesouhlasí.');
    }
    failures = [];
    await log('přihlášení');
    return login(res);
  }

  if (!s) throw new HttpError(401, 'Přihlaste se prosím znovu.');
  if (write && req.headers['x-csrf'] !== s.csrf) throw new HttpError(403, 'Obnovte stránku a zkuste to znovu.');

  if (route === 'odhlasit' && req.method === 'POST') {
    sessions.delete(s.id);
    return reply(res, 200, {}, { 'Set-Cookie': cookie('', 0) });
  }
  if (route === 'data' && !write) return reply(res, 200, { data: await load(), slots: PHOTO_SLOTS });
  if (route === 'data' && req.method === 'PUT') {
    const input = await json(req);
    return exclusive(async () => {
      const current = await load();
      if (input?.revision !== current.revision) throw new HttpError(409, 'Údaje mezitím upravil někdo jiný. Obnovte stránku a změnu zadejte znovu.');
      const clean = validate(input, current);
      await save(clean);
      await log('údaje uloženy');
      reply(res, 200, { data: clean });
    });
  }
  if (route === 'den' && !write) return reply(res, 200, { days: getDays(await load()) });
  const day = /^den\/(\d{4}-\d\d-\d\d)$/.exec(route)?.[1];
  if (day && write) {
    const input = req.method === 'DELETE' ? null : await json(req);
    return exclusive(async () => {
      const data = await load();
      if (req.method === 'PUT') await saveShare(day, setDay(data, day, input?.items));
      else if (req.method === 'PATCH') tick(data, day, input?.id, input?.done);
      else if (req.method === 'DELETE') { checkDate(day); clearDay(day); await saveShare(day, null); } else throw new HttpError(405, 'Nepodporováno.');
      reply(res, 200, { days: getDays(data) });
    });
  }
  const slot = /^foto\/(\w+)$/.exec(route)?.[1];
  if (slot && Object.hasOwn(PHOTO_SLOTS, slot) && (req.method === 'PUT' || req.method === 'DELETE')) {
    const image = req.method === 'PUT' ? await body(req, 6e6) : null;
    if (image && !(image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff)) throw new HttpError(400, 'Nahrajte fotku ve formátu JPG.');
    return exclusive(async () => {
      const data = await load();
      const old = data.photos[slot];
      if (image) {
        await mkdir(file('photos'), { recursive: true });
        data.photos[slot] = `${slot}-${Date.now()}.jpg`;
        await writeFile(file(`photos/${data.photos[slot]}`), image);
      } else delete data.photos[slot];
      data.revision += 1;
      await save(data);
      if (old) await unlink(file(`photos/${old}`)).catch(() => {});
      await log(`${image ? 'nahrána' : 'odebrána'} fotka: ${slot}`);
      reply(res, 200, { photos: data.photos, revision: data.revision });
    });
  }
  throw new HttpError(404, 'Nenalezeno.');
}

async function handle(req, res) {
  if (!URL.canParse(req.url, 'http://x')) throw new HttpError(400, 'Neplatná adresa.');
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pathname.startsWith('/api/')) return api(req, res, pathname.slice(5));
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpError(405, 'Nepodporováno.');
  if (pathname === '/sprava') {
    const page = session(req) ? await readFile(path.join(ROOT, 'src/sprava.html')) : renderPage('sprava', await load(), new Date(), {}, { setup: !(await loadAuth()) });
    return send(res, 200, page, 'text/html; charset=utf-8', { 'X-Robots-Tag': 'noindex' });
  }

  if (pathname === '/tisk') {
    if (!session(req)) { res.writeHead(303, { ...HEADERS, Location: '/sprava#hodiny' }); return res.end(); }
    const id = new URL(req.url, 'http://x').searchParams.get('od');
    return send(res, 200, renderNotices(await load(), id), 'text/html; charset=utf-8', { 'X-Robots-Tag': 'noindex' });
  }

  const asset = /^\/(assets|photos)\/((?:fonts\/|samples\/)?[\w-]+\.(\w+))$/.exec(pathname);
  if (asset && TYPES[`.${asset[3]}`]) {
    const base = asset[1] === 'photos' ? DATA : path.join(ROOT, 'public');
    try {
      const longLived = asset[1] === 'photos' || asset[3] === 'woff2';
      return send(res, 200, await readFile(path.join(base, asset[1], asset[2])), TYPES[`.${asset[3]}`],
        { 'Cache-Control': longLived ? 'public, max-age=604800' : 'no-cache' });
    } catch (e) { if (e.code !== 'ENOENT') throw e; }
  }
  const name = pathname === '/' ? 'index.html' : pathname.slice(1);
  const data = await load(), now = new Date();
  const found = pagesFor(data).includes(name) && name !== '404.html';
  send(res, found ? 200 : 404, renderPage(found ? name : '404.html', data, now, busyLevels(data, await loadShares(), now), { staff: Boolean(session(req)) }), 'text/html; charset=utf-8');
}

http.createServer((req, res) => {
  handle(req, res).catch((e) => {
    const code = e instanceof HttpError ? e.code : e instanceof Invalid ? 400 : e instanceof URIError ? 400 : 500;
    if (code === 500) console.error(e);
    if (res.headersSent) return res.end();
    reply(res, code, { error: code === 500 ? 'Něco se pokazilo na serveru. Změna není uložená.' : e.message || 'Neplatná adresa.' });
  });
}).listen(PORT, HOST, () => {
  console.log(`Web:    http://localhost:${PORT}/\nSpráva: http://localhost:${PORT}/sprava`);
  if (!HTTPS && !['127.0.0.1', '::1', 'localhost'].includes(HOST)) console.warn('Pozor: web je dostupný z jiných počítačů bez HTTPS. Heslo i jména pacientů jdou po síti nešifrovaně.');
});
