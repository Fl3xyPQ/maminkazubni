# Zubní ordinace Bzenec: website

Needs Node 22 or newer. There are no other packages to install.

| Command | What it does |
|---|---|
| `npm start` | Runs the site at http://localhost:4321 and the staff form at http://localhost:4321/sprava |
| `npm test` | Checks opening hours, holidays, closures, form validation and the finished export |
| `npm run build` | Writes the public pages to `dist/` for GitHub Pages |
| `npm run online` | Tests the site, shows what changed and, after you type "ano", publishes it. Double-clicking `zverejnit.cmd` does the same |

## Staff form
Open http://localhost:4321/sprava while the site is running, or click the small key at the end of any page. It has four tabs: patients of the day, hours and vacations, contact and prices, photos and checks.

**Patients of the day** is a tick-off list pasted from XDENT, one line per patient ("8:30 Nováková Jana, prohlídka"). Names live only in the server's memory. They are never written to disk or shown on the public site, and they are gone when the day ends or the server stops. Only how full each day is goes to `data/plno.json`, and visitors see it as "Dost místa", "Pár míst" or "Skoro plno". GitHub Pages leaves it out once the draft ends, because the levels would soon be out of date.

Loading the list automatically needs XDENT's paid API with calendar export. It is not built.

## Changing things
- **Hours on a single day:** in the staff form under "Změna v jednom dni". Patients see it on the home page as many days ahead as vacations. A change inside a vacation is refused.
- **Notice for the door:** in the staff form under "Hodiny a dovolená", "Vytisknout oznámení na dveře". One A4 page for each saved vacation or one-day change. Layout: `src/tisk.mjs`, look: `public/assets/tisk.css`.
- **Hours, vacations, substitute, emergency, prices, XDENT link, photos:** in the staff form. The first visit asks you to choose a password.
- **Quick-help texts:** `src/advice.mjs`. The dentist must approve them.
- **Colours:** at the top of `public/assets/style.css`, one line.
- **"Vyzkoušet web" panel:** draft only, disappears once every item is confirmed.
- **Movement:** `public/assets/motion.js`.
- **Page wording and layout:** `src/render.mjs`. **Look:** `public/assets/style.css`.
- **Forgotten password:** stop the site, delete `data/auth.json`, start it and set a new one.

Data is in `data/site.json`. The last 50 versions are kept in `data/backups/`, and sign-ins and changes are listed in `data/log.jsonl`.

## Sample data
Stock photos (`public/assets/samples/`, sources in `ZDROJE.txt`), made-up patients and the trial booking form (`ukazka.html`) appear only in the draft. The trial form also disappears as soon as the XDENT address is filled in.

Anything unconfirmed carries an "ukázka" mark, and the site tells search engines not to list it. Tick items under "Co je ověřené" in the staff form once they are real.

## Going online with GitHub Pages
The file `.github/workflows/pages.yml` tests, builds and publishes the site after every push to `main`. If a test fails, the old version stays online.

**Once, at the start**
1. Move this folder out of OneDrive, for example to `C:\Projekty\dental21`. OneDrive can damage a git repository, and it also copies `data/auth.json` to the cloud.
2. On GitHub, open Settings > Emails and turn on "Keep my email addresses private". Use the `noreply` address it shows for `git config user.email`, because the author's address is public in every commit.
3. Create an empty repository on GitHub. With a free account it must be public.
4. In the repository, open Settings > Pages and set Source to **GitHub Actions**. Do this before the first push.
5. In the project folder: `git init -b main`, `git remote add origin <address>`, then `npm run online`.
6. For an own domain, fill it in under Settings > Pages and tick **Enforce HTTPS**. Then run the workflow once more from the Actions tab.

**Each later change:** save it in the staff form on this computer, then double-click `zverejnit.cmd`. It is online in a few minutes. Saving in the staff form alone does not change the online site.

**Search engines and shared links**
- A shared link shows the picture `public/assets/nahled.png` with the practice's name. If the name changes, redraw it from `src/nahled.html`.
- Once every item under "Co je ověřené" is ticked, the site lets search engines in and gives them the hours, vacations, one-day changes, holidays, address and phone (`src/google.mjs`), plus `sitemap.xml`. Add the site in Google Search Console and send it the sitemap's address.
- Holidays are listed for one year ahead, counted from the last publishing.

**Good to know**
- The staff form, patient list and password never go online. `.gitignore` lets only `site.json` and `photos/` out of `data/`.
- Everything in a public repository can be read by anyone, including older versions.
- GitHub Pages cannot send security headers, so the main rules (only our own scripts, styles and images) are written into each page. Protection against embedding in a foreign page needs a header and is missing there.
- The privacy page of the export names GitHub as the host. Change it in `src/render.mjs` if you publish elsewhere.

**To let staff edit from anywhere**, the host must run Node over HTTPS. Set the first password on this computer before going online, set `HTTPS=1`, keep `data/` on permanent storage, and add two-factor sign-in first.

Font: Sofia Sans, SIL Open Font License (`public/assets/fonts/OFL.txt`). Animation: GSAP, standard license (https://gsap.com/standard-license).
