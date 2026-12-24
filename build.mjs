// Writes the public site to dist/ as plain files for GitHub Pages.
// The staff form is left out: it needs the server.
// SITE_URL is the full address the site will have. GitHub fills it in. Without it, link previews and Google details are left out.
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { busyLevels } from './src/days.mjs';
import { renderPage, pagesFor, pageUrl, isDraft } from './src/render.mjs';

const ROOT = import.meta.dirname;
const from = (...p) => path.join(ROOT, ...p);

export async function build(data, out, site = '') {
  if (site && !/^https?:\/\/[\w.-]+(:\d+)?(\/[\w.-]+)*$/.test(site)) throw new Error(`Neplatná SITE_URL: ${site}`);
  const to = (...p) => path.join(out, ...p);
  await rm(out, { recursive: true, force: true });
  await mkdir(to('photos'), { recursive: true });
  await cp(from('public'), out, { recursive: true });
  // A missing photo stops the build here instead of leaving a broken picture online.
  for (const f of Object.values(data.photos)) await cp(from('data/photos', f), to('photos', f));

  // No fixed time is baked in: the browser works out the current status.
  // How full the days are stays out too, because it would be old news soon after the upload. The draft shows samples.
  const busy = busyLevels(data, {});
  const pages = pagesFor(data);
  for (const f of pages) await writeFile(to(f), renderPage(f, data, null, busy, { site }));
  if (site && !isDraft(data)) {
    const urls = pages.filter((f) => f !== '404.html').map((f) => `  <url><loc>${pageUrl(site, f)}</loc></url>`);
    await writeFile(to('sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
    await writeFile(to('robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${site}/sitemap.xml\n`);
  }
  const skip = ['sprava.js', 'vstup.js', 'sprava.css', 'den.js', 'tisk.css', 'tisk.js', ...(isDraft(data) ? [] : ['draft.js', 'samples']), ...(pages.includes('ukazka.html') ? [] : ['demo.js'])];
  for (const f of skip) await rm(to('assets', f), { recursive: true, force: true });
  await writeFile(to('.nojekyll'), '');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const data = JSON.parse(await readFile(from('data/site.json'), 'utf8'));
  await build(data, from('dist'), (process.env.SITE_URL || '').replace(/\/$/, ''));
  console.log('Hotovo: dist/');
  const open = Object.entries(data.confirmed).filter(([, v]) => !v).map(([k]) => k);
  if (open.length) console.log(`Pozor, stále ukázkové údaje: ${open.join(', ')}. Web je označený jako pracovní verze.`);
  if (!data.practice.ico) console.log('Pozor, chybí IČO.');
}
