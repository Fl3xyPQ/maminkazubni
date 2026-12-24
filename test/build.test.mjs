// Builds the public site into a temporary folder and checks what would go online.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { build } from '../build.mjs';

const data = JSON.parse(readFileSync(new URL('../data/site.json', import.meta.url), 'utf8'));
const all = (value) => Object.fromEntries(Object.keys(data.confirmed).map((k) => [k, value]));
const BASE = '/ordinace', SITE = `https://nekdo.github.io${BASE}`;

for (const [name, d] of [
  ['draft', { ...data, confirmed: all(false), booking: { ...data.booking, url: '' } }],
  ['finished site', { ...data, confirmed: all(true), booking: { ...data.booking, url: 'https://zubikov.xdent.cz/wizard' } }],
]) {
  test(`export: ${name}`, async () => {
    const tmp = mkdtempSync(path.join(tmpdir(), 'ordinace-'));
    const out = path.join(tmp, 'dist');
    try {
      await build(d, out, SITE);
      const files = readdirSync(out, { recursive: true }).map((f) => f.replaceAll('\\', '/'));
      const pages = files.filter((f) => f.endsWith('.html'));
      assert.ok(pages.length >= 7);

      const secret = files.filter((f) => /sprava|vstup|tisk|den\.js|auth|log\.jsonl|plno|site\.json|backups/.test(f));
      assert.deepEqual(secret, [], 'staff files or private data in the export');
      const sample = files.filter((f) => /samples|draft|demo|ukazka/.test(f));
      assert.equal(sample.length > 0, name === 'draft');

      for (const f of pages) {
        const html = readFileSync(path.join(out, f), 'utf8');
        assert.match(html, /<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy"/, f);
        assert.ok(!/<script(?![^>]*(src=|application\/(ld\+)?json))/.test(html), `${f}: inline script, the policy would block it`);
        assert.equal(html.includes('content="noindex"'), name === 'draft', f);
        assert.equal(html.includes('rel="canonical"'), name !== 'draft' && f !== '404.html', f);
        assert.equal(html.includes('ld+json'), name !== 'draft' && f === 'index.html', f);
        const picture = /og:image" content="([^"]+)"/.exec(html)?.[1];
        if (picture) assert.ok(existsSync(path.join(out, picture.replace(`${SITE}/`, ''))), picture);
        else assert.ok(['404.html', 'ukazka.html'].includes(f), `${f}: no preview picture`);
        for (const [, url] of html.matchAll(/ (?:href|src)="([^"]*)"/g)) {
          if (/^([a-z]+:|#|$)/.test(url)) continue;
          if (f === '404.html') assert.ok(url.startsWith(`${BASE}/`), `${f}: ${url}`);
          if (url.startsWith(SITE)) continue;
          const file = url.replace(`${BASE}/`, '').split(/[?#]/)[0];
          assert.ok(existsSync(path.join(out, file)), `${f}: ${url} does not exist`);
        }
      }
      assert.equal(files.includes('sitemap.xml'), name !== 'draft');
    } finally { rmSync(tmp, { recursive: true, force: true }); }
  });
}

test('export refuses a strange address', async () => {
  await assert.rejects(build(data, 'never-written', '"><script>'));
});
