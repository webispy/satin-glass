// An axe accessibility scan of every docs page but the foundation specimens (the gallery's, the introduction and the
// reference's kinds of page), in light and in dark high contrast, and of the overlays opened (menus, dialogs, sheets,
// pickers, a lifted context menu item; OPEN below) on the pages that show them: no violation of any impact, except
// the rules axe.mjs's EXEMPT names, each with its reason. Reads the docs in Korean unless E2E_LANG=en (pw.mjs); the full run does both.
// E2E_REFERENCE=all walks every entry and guide the reference's rail lists (some 200 pages: components, types,
// hooks, functions and the guides) in place of the few samples pages.mjs names, as the nightly axe run does
// (nightly-axe.yml, #460): a change to the generator that breaks a spec table on a page no sample shows is caught
// there. With E2E_PAGES=reference it walks the reference alone. Every popup and expander of every gallery page is
// opened and scanned by spec/axe-open.spec.mjs, in the nightly axe run too.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/axe.spec.mjs (E2E_REFERENCE=all, E2E_PAGES as for the run); or by
//   hand against a served docs build, one case:
//   E2E_LANG=en npx playwright test --config tests/e2e/playwright.config.mjs spec/axe -g 'overlays open, light'
//   (Q for settings: Q='?rt=1'; each test names its theme, and the scan reads contrast, so Q's theme and reduced
//   transparency are left out, as are its motion and language: the language is E2E_LANG's, as the suite's was)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the suite walked the pages once in
// each theme on one page, then the overlays once in each theme; each of the four walks is a test of its own, which
// prints the suite's check for its walk under the same name (one line per theme now, where the suite printed one for
// both). With E2E_REFERENCE=all each walk of the pages reads the reference's rail itself (its check printed only when
// it fails, as before). A walk's time limit is set from the pages it opens (20 s each, 5 minutes at least). The suite
// had no fixed waits: it waits until the page is mounted and quiet and its finite animations have ended (3 s at
// most). The page errors of every test are checked together at the end of the run (line-reporter.mjs), in place of
// the suite's own "no page errors during the scan" line.
import { test, check, withQ, pw } from '../fixtures.mjs';
import { PAGES, NARROWED, WALK, SPECIMENS } from '../pages.mjs';
import { readFileSync } from 'node:fs';
import { scan, still } from '../axe.mjs';
/* every component has a key there */
const EXAMPLES = JSON.parse(readFileSync(new URL('../../../apps/docs/src/reference/examples.json', import.meta.url), 'utf8'));

const PAINT = ['mode', 'hc', 'rt'];
/* a theme's query for a walk's URLs (WALK's url takes it whole): the theme the test names, Q's other settings */
const themed = (own) => { const s = withQ(own, PAINT); return s === '?' ? '' : s; };
const THEMES = [['light', ''], ['dark high contrast', 'mode=dark&hc=1']];
/* the time a walk may take: 20 s a page (a mount given up after 10 s, a settle and the animations 3 s each, the
   scan), 5 minutes at least */
const limit = (pages) => test.setTimeout(Math.max(5 * 60_000, pages * 20_000));

/* the page in main (it loads lazily into an empty placeholder) and in the language asked for: an audit of the frame
   alone, or of the other language, would pass without reading the page */
const mounted = (p, ready) => p.waitForFunction(([lang, ready]) => ready.every((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length)) && document.documentElement.lang === lang, [pw.LANG, ready], { timeout: 10000 }).then(() => true, () => false);
const newTab = (newPage) => newPage({ viewport: { width: 1280, height: 900 } });
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 900) => pw.quiet(p, { max: Math.max(3000, ms * 3) });

const report = (found) => [...found].slice(0, 8).map(([k, v]) => `${k}: ${v}`).join(' | ');

/* every page but the foundation specimens (pages.mjs) */
const AUDIT = WALK.filter((x) => !SPECIMENS.includes(x.id));
/* the pages a walk audits: AUDIT, or with E2E_REFERENCE=all every entry and guide in the reference's rail, read from
   the page, in place of its samples (each loaded anew: an entry after another changes only the hash). Guarded: a rail
   that cannot be read must not pass by checking the index alone */
const auditList = async (newPage) => {
  const audit = [...AUDIT];
  const sampled = audit.findIndex((x) => x.id.startsWith('reference/'));
  if (process.env.E2E_REFERENCE === 'all' && sampled >= 0) {
    const p = await newTab(newPage);
    await p.goto(`${pw.REFERENCE}/#/`);
    await p.locator('main .docs__page .specs__list').first().waitFor({ timeout: 10000 }).catch(() => {});
    const hrefs = await p.$$eval('.sg-sidebar a[href^="#/"]', (a) => [...new Set(a.map((x) => x.getAttribute('href')))].filter((h) => h !== '#/'));
    await p.close();
    /* a floor below today's count, and every sample among them */
    const missing = audit.filter((x) => x.id.startsWith('reference/') && !hrefs.includes(`#/${x.id.slice(10)}`)).map((x) => x.id);
    if (hrefs.length < 150 || missing.length) check(`the reference's rail lists every entry (${hrefs.length} found)`, false, missing.length ? `not listed: ${missing.join(', ')}` : '');
    /* an entry is up once its previous/next links are drawn (types, hooks and functions have no option table); a
       guide once its sections are, not the index's (an unknown guide falls back to the index) */
    /* a component's entry is opened at its parts: the style tables are folded otherwise */
    const at = (h) => (Object.hasOwn(EXAMPLES, h.slice(2)) ? `${h}/parts` : h);
    const every = hrefs.map((h) => ({ id: `reference/${h.slice(2)}`, url: (origin, q = '') => `${origin}/reference/${q}${at(h)}`, ready: [h.startsWith('#/guide/') ? 'main .docs__page:not(:has(.specs__list)) section' : 'main .docs__page .specs__neighbours'], fresh: true, ...(Object.hasOwn(EXAMPLES, h.slice(2)) && { ready: [`main .docs__page:has(.specs__neighbours)${EXAMPLES[h.slice(2)] ? ':has(.specs__example)' : ''} .spec__part`] }) }));
    audit.splice(sampled, audit.filter((x) => x.id.startsWith('reference/')).length, ...every);
    console.log(`E2E_REFERENCE=all: ${every.length} reference pages`);
  }
  return audit;
};

/* every page walked, the list is never empty; only specimens asked for (E2E_PAGES), there is nothing to audit */
if (!AUDIT.length) {
  test('pages to audit', () => {
    if (NARROWED) console.log(`(E2E_PAGES: ${PAGES.join(', ')}) only foundation specimens, which are not audited`); else check('pages to audit', false);
  });
}
for (const [theme, own] of AUDIT.length ? THEMES : []) test(`every page, ${theme}`, async ({ newPage }) => {
  const audit = await auditList(newPage);
  limit(audit.length);
  const q = themed(own), found = new Map();
  const p = await newTab(newPage);
  for (const { id, url, ready, fresh } of audit) {
    if (fresh) await p.goto('about:blank');
    await p.goto(url(pw.ORIGIN, q));
    if (!(await mounted(p, ready))) { found.set(`not mounted in ${pw.LANG} within 10 s (${id}${q ? ' ' + q : ''})`, 'not audited'); continue; }
    await settle(p, 500);
    await still(p);
    for (const x of await scan(p)) found.set(`${x.id} [${x.impact}] (${id}${q ? ' ' + q : ''})`, `${x.n}× e.g. ${x.ex}`);
  }
  check('axe: no accessibility violations on any page', found.size === 0, report(found));
});

/* The overlays, opened: each is portalled outside the page, named and given its roles only while open, and holds
   controls of its own, none of which a scan of the closed page reaches. One of each kind, on the page that shows it,
   opened as a hand would, in light and in dark high contrast; `shows` is what must be up, from before the scan to
   after it (a toast that stays until it is dismissed, so that it cannot leave during the scan) */
const name = (o) => o[pw.LANG];
const OPEN = [
  { page: 'overlays', what: 'menu', open: (p) => p.getByRole('button', { name: name({ en: 'Directions', ko: '길찾기' }), exact: true }).first().click(), shows: '.sg-menu' },
  { page: 'overlays', what: 'popover', open: (p) => p.getByRole('button', { name: name({ en: 'Info', ko: '정보' }), exact: true }).click(), shows: '.sg-popover' },
  { page: 'overlays', what: 'dialog', open: (p) => p.getByRole('button', { name: name({ en: 'Delete place…', ko: '장소 삭제…' }) }).click(), shows: '[role="alertdialog"], [role="dialog"]' },
  { page: 'overlays', what: 'action sheet', open: (p) => p.getByRole('button', { name: name({ en: 'Share options…', ko: '공유 옵션…' }) }).click(), shows: '.sg-actionsheet' },
  { page: 'overlays', what: 'sheet', open: (p) => p.getByRole('button', { name: name({ en: 'Edit place', ko: '장소 편집' }) }).click(), shows: '.sg-sheet' },
  { page: 'overlays', what: 'drawer', open: (p) => p.getByRole('button', { name: name({ en: 'Open filters', ko: '필터 열기' }) }).click(), shows: '.sg-drawer' },
  { page: 'overlays', what: 'context menu and the lifted item', open: (p) => p.getByRole('button', { name: name({ en: 'Sunset photo', ko: '노을 사진' }) }).click({ button: 'right' }), shows: ['.sg-menu', '.sg-lift[inert] > *'] },
  { page: 'overlays', what: 'toast', open: (p) => p.getByRole('button', { name: name({ en: 'Error toast', ko: '오류 토스트' }) }).click(), shows: '.sg-toast' },
  { page: 'selection', what: 'select', open: (p) => p.locator('button.sg-select[aria-haspopup="listbox"]').first().click(), shows: '[role="listbox"]' },
  { page: 'selection', what: 'combobox', open: async (p) => { const c = p.locator('input[role="combobox"]').first(); await c.click(); await c.press('ArrowDown'); }, shows: '[role="listbox"]' },
  { page: 'selection', what: 'date picker', open: (p) => p.locator('button[aria-labelledby^="sg-date-"]').nth(2).click(), shows: '[role="dialog"]' },
  { page: 'selection', what: 'date range picker', open: (p) => p.locator('button[aria-labelledby^="sg-range-"]').first().click(), shows: '[role="dialog"]' },
  { page: 'selection', what: 'time picker', open: (p) => p.locator('button[aria-labelledby^="sg-time-"]').nth(1).click(), shows: '[role="dialog"]' },
].filter((x) => PAGES.includes(x.page));
for (const [theme, own] of OPEN.length ? THEMES : []) test(`overlays open, ${theme}`, async ({ newPage }) => {
  limit(OPEN.length);
  const q = themed(own), found = new Map();
  const p = await newTab(newPage);
  for (const { page, what, open, shows } of OPEN) {
    const at = `${what}, ${page}${q ? ' ' + q : ''}`;
    const walk = WALK.find((x) => x.id === page);
    await p.goto('about:blank');   /* a fresh load: the same URL again would only keep the last overlay open */
    await p.goto(walk.url(pw.ORIGIN, q));
    if (!(await mounted(p, walk.ready))) { found.set(`not mounted in ${pw.LANG} within 10 s (${at})`, 'not audited'); continue; }
    await settle(p, 500);
    const parts = [shows].flat(), shown = () => Promise.all(parts.map((s) => p.locator(s).first().isVisible())).then((v) => v.every(Boolean));
    const up = await open(p).then(() => Promise.all(parts.map((s) => p.locator(s).first().waitFor({ state: 'visible', timeout: 5000 })))).then(() => true, (e) => (found.set(`did not open (${at})`, e.message.split('\n')[0]), false));
    if (!up) continue;
    await settle(p, 500);
    await still(p);
    for (const x of await scan(p)) found.set(`${x.id} [${x.impact}] (${at})`, `${x.n}× e.g. ${x.ex}`);
    if (!(await shown())) found.set(`closed before the scan ended (${at})`, 'not audited open');
  }
  check(`axe: no accessibility violations with an overlay open (${OPEN.length} kinds)`, found.size === 0, report(found));
});
