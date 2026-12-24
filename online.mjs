// One-step publishing: tests the site, shows what will go out, and after a yes sends it to GitHub,
// which then builds and publishes it. Run with "npm run online" or by double-clicking zverejnit.cmd.
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const ROOT = import.meta.dirname;
const stop = (msg) => { console.error(`\nNezveřejněno. ${msg}`); process.exit(1); };

/** Runs git here and returns its output, or null when it fails. */
function git(...args) {
  const r = spawnSync('git', ['-c', 'core.quotepath=off', ...args], { cwd: ROOT, encoding: 'utf8', stdio: ['inherit', 'pipe', 'pipe'] });
  if (r.error) stop('Na tomto počítači chybí program Git (https://git-scm.com).');
  git.error = r.stderr.trim();
  return r.status === 0 ? r.stdout.trimEnd() : null;
}
const must = (msg, ...args) => git(...args) ?? stop(`${msg}\n${git.error}`);
const samePlace = (a, b) => realpathSync.native(a).toLowerCase() === realpathSync.native(b).toLowerCase();

// 1. Is everything connected?
const top = git('rev-parse', '--show-toplevel');
if (!top || !samePlace(top, ROOT)) stop('Složka ještě není propojená s GitHubem. Postup je v README.md, část "Going online".');
const remote = git('remote', 'get-url', 'origin') ?? stop('Chybí adresa repozitáře na GitHubu. Postup je v README.md, část "Going online".');
if (git('symbolic-ref', '--short', 'HEAD') !== 'main') stop('Zveřejňuje se jen z větve main.');
if (!git('config', 'user.name') || !git('config', 'user.email')) stop('Git nezná jméno a e-mail autora. Postup je v README.md, část "Going online".');

// 2. Did somebody publish from elsewhere meanwhile?
const online = must('GitHub neodpovídá nebo vás nepustil dál.', 'ls-remote', '--heads', 'origin', 'main') !== '';
const started = git('rev-parse', '--verify', 'HEAD') !== null;
if (online) {
  must('Nepodařilo se stáhnout stav z GitHubu.', 'fetch', '--quiet', 'origin', 'main');
  if (!started || Number(git('rev-list', '--count', 'HEAD..FETCH_HEAD')) > 0) stop('Na GitHubu je novější verze, než máte tady. Nejdřív ji stáhněte: git pull');
}

// 3. What would go out? From data/ only the public details and photos, whatever .gitignore says.
const changes = must('Nepodařilo se zjistit změny.', 'status', '--porcelain', '--untracked-files=all');
const files = must('Nepodařilo se zjistit seznam souborů.', 'ls-files', '--cached', '--others', '--exclude-standard').split('\n');
const secret = files.filter((f) => /(^|\/)\.env/.test(f) || (f.startsWith('data/') && f !== 'data/site.json' && !/^data\/photos\/[\w-]+\.jpg$/.test(f)));
if (secret.length) stop(`Tyto soubory na internet nepatří: ${secret.join(', ')}`);
const waiting = started && (!online || Number(git('rev-list', '--count', 'FETCH_HEAD..HEAD')) > 0);
if (!changes && !waiting) { console.log('Není co zveřejnit, na GitHubu je všechno aktuální.'); process.exit(0); }

// 4. The same tests GitHub runs before publishing.
console.log('Kontroluji web…');
const test = spawnSync(process.execPath, ['--test', 'test/*.test.mjs'], { cwd: ROOT, encoding: 'utf8' });
if (test.status !== 0) stop(`Kontrola našla chybu:\n${test.stdout}${test.stderr}`);

// 5. Show it and ask.
const data = JSON.parse(readFileSync(`${ROOT}/data/site.json`, 'utf8'));
const unsure = Object.values(data.confirmed).filter((v) => !v).length;
const email = git('config', 'user.email');
console.log(`Kontrola prošla.\n\n${changes ? `Změněné soubory:\n${changes}` : 'Odešle se změna uložená minule.'}\n`);
if (unsure) console.log(`Pozor: ${unsure} údajů ještě není ověřených. Web půjde ven označený jako pracovní verze.`);
if (!data.practice.ico) console.log('Pozor: chybí IČO.');
if (!email.endsWith('@users.noreply.github.com')) console.log(`Pozor: ve veřejném repozitáři uvidí každý i váš e-mail ${email}. Jak ho skrýt, je v README.md.`);
const ask = createInterface({ input: process.stdin, output: process.stdout });
ask.on('close', () => { if (!answered) stop('Nic se neodeslalo.'); });
let answered = false;
const answer = await ask.question(`\nZveřejnit na ${remote.replace(/\/\/[^/@]*@/, '//')}? Napište ano: `);
answered = true;
ask.close();
if (!/^a(no)?$/i.test(answer.trim())) stop('Nic se neodeslalo.');

// 6. Send.
if (changes) {
  must('Nepodařilo se připravit soubory.', 'add', '--all');
  must('Nepodařilo se uložit změnu.', 'commit', '--quiet', '-m', `Úprava webu ${new Date().toLocaleDateString('cs-CZ')}`);
}
must('Odeslání se nepovedlo. Změna zůstala uložená tady, zkuste to znovu.', 'push', '--quiet', 'origin', 'main');
const repo = /github\.com[:/](.+?)(?:\.git)?$/.exec(remote)?.[1];
console.log(`\nOdesláno. Web se aktualizuje během několika minut.${repo ? `\nPrůběh: https://github.com/${repo}/actions` : ''}`);
