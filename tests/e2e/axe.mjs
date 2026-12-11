// An axe accessibility scan of every docs page but the foundation specimens (the gallery's, the introduction and the
// reference's kinds of page), in light and in dark high contrast, and of the overlays opened (menus, dialogs, sheets,
// pickers, a lifted context menu item; OPEN below) on the pages that show them: no violation of any impact, except
// the rules EXEMPT names, each with its reason. Reads the docs in Korean unless E2E_LANG=en (pw.mjs); the full run does both.
// E2E_REFERENCE=all walks every entry and guide the reference's rail lists (some 200 pages: components, types,
// hooks, functions and the guides) in place of the few samples pages.mjs names, as the nightly axe run does
// (nightly-axe.yml, #460): a change to the generator that breaks a spec table on a page no sample shows is caught
// there. With E2E_PAGES=reference it walks the reference alone.
// usage: node tests/e2e/axe.mjs   (BROWSER=webkit|firefox, E2E_LANG=en, E2E_REFERENCE=all; vite preview on :4173 or E2E_PORT)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import * as pw from './pw.mjs';
import { readFileSync } from 'node:fs';
import { PAGES, NARROWED, WALK, SPECIMENS } from './pages.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
/* the page in main (it loads lazily into an empty placeholder) and in the language asked for: an audit of the frame
   alone, or of the other language, would pass without reading the page */
const mounted = (p, ready) => p.waitForFunction(([lang, ready]) => ready.every((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length)) && document.documentElement.lang === lang, [pw.LANG, ready], { timeout: 10000 }).then(() => true, () => false);
const errors = [];
/* a page that throws, or logs an error of its own, fails the scan as it failed edge cases before (where it ran) */
const newPage = async () => {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && (m.location()?.url ?? '').includes('localhost') && !/https?:\/\/(?!localhost)/.test(m.text())) errors.push(m.text()); });
  return p;
};
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 900) => pw.quiet(p, { max: Math.max(3000, ms * 3) });

const axe = readFileSync(new URL('../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
/* Rules passed over, each with where (`node`: a selector the node axe reports, and every node it relates to the
   finding, must match) and why; anything else axe finds, of any impact (minor and moderate too), fails the scan */
const EXEMPT = [
  /* an open menu or listbox is portalled to the end of <body>, outside the page's landmarks, so that no clip or
     stacking context of the page cuts it; it is reached from the control that opened it (the focus moves into it,
     or aria-activedescendant points there), which is inside a landmark. Axe reports the portal, or the listbox
     inside a combobox's panel. These only: other content outside a landmark still fails */
  { rule: 'region', node: '.sg-portal:has(> [role="menu"], > [role="listbox"]), .sg-portal .sg-combobox__panel [role="listbox"]', why: 'an open menu or listbox is portalled outside the landmarks' },
  /* a combobox's list scrolls without taking the focus, which stays in the field: the arrow keys move the active
     option (aria-activedescendant) and scroll it into view. A tab stop on the list would take the focus out of the
     field the keys are typed in */
  { rule: 'scrollable-region-focusable', node: '.sg-combobox__panel > [data-sg-content]', why: 'the combobox field scrolls its list with the arrow keys' },
];
/* every violation axe finds in the page, except the exempt nodes: `{ id, impact, n, ex }` */
const scan = async (p) => {
  await p.addScriptTag({ content: axe });
  return p.evaluate(async (exempt) => {
    const r = await window.axe.run(document, { resultTypes: ['violations'], rules: { 'color-contrast': { enabled: true } } });
    const is = (target, sel) => target.length === 1 && !!document.querySelector(target[0])?.matches(sel);
    const related = (n) => [...n.any, ...n.all, ...n.none].flatMap((c) => c.relatedNodes ?? []);
    const passed = (id, n) => exempt.some((x) => x.rule === id && is(n.target, x.node) && related(n).every((m) => is(m.target, x.node)));
    return r.violations.map((x) => ({ x, nodes: x.nodes.filter((n) => !passed(x.id, n)) })).filter((v) => v.nodes.length)
      .map(({ x, nodes }) => ({ id: x.id, impact: x.impact, n: nodes.length, ex: nodes[0].target.join(' ') }));
  }, EXEMPT.map(({ rule, node }) => ({ rule, node })));
};
/* let entrance animations (fades) finish first — half-faded text would read as low contrast; endless ones
   (spinners, shimmer) are left running */
const still = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 3000))]));
const report = (found) => [...found].slice(0, 8).map(([k, v]) => `${k}: ${v}`).join(' | ');

{
  const found = new Map();
  /* every page but the foundation specimens (pages.mjs) */
  const audit = WALK.filter((x) => !SPECIMENS.includes(x.id));
  /* every entry and guide in the reference's rail, read from the page, in place of its samples (each loaded anew:
     an entry after another changes only the hash). Guarded: a rail that cannot be read must not pass by checking
     the index alone */
  const sampled = audit.findIndex((x) => x.id.startsWith('reference/'));
  if (process.env.E2E_REFERENCE === 'all' && sampled >= 0) {
    const p = await newPage();
    await p.goto(`${pw.REFERENCE}/#/`);
    await p.locator('main .docs__page .specs__list').first().waitFor({ timeout: 10000 }).catch(() => {});
    const hrefs = await p.$$eval('.sg-sidebar a[href^="#/"]', (a) => [...new Set(a.map((x) => x.getAttribute('href')))].filter((h) => h !== '#/'));
    await p.context().close();
    /* a floor below today's count, and every sample among them */
    const missing = audit.filter((x) => x.id.startsWith('reference/') && !hrefs.includes(`#/${x.id.slice(10)}`)).map((x) => x.id);
    if (hrefs.length < 150 || missing.length) ok(`the reference's rail lists every entry (${hrefs.length} found)`, false, missing.length ? `not listed: ${missing.join(', ')}` : '');
    /* an entry is up once its previous/next links are drawn (types, hooks and functions have no option table); a
       guide once its sections are, not the index's (an unknown guide falls back to the index) */
    const every = hrefs.map((h) => ({ id: `reference/${h.slice(2)}`, url: (origin, q = '') => `${origin}/reference/${q}${h}`, ready: [h.startsWith('#/guide/') ? 'main .docs__page:not(:has(.specs__list)) section' : 'main .docs__page .specs__neighbours'], fresh: true }));
    audit.splice(sampled, audit.filter((x) => x.id.startsWith('reference/')).length, ...every);
    console.log(`E2E_REFERENCE=all: ${every.length} reference pages`);
  }
  /* every page walked, the list is never empty; only specimens asked for (E2E_PAGES), there is nothing to audit */
  if (!audit.length) { if (NARROWED) console.log(`(E2E_PAGES: ${PAGES.join(', ')}) only foundation specimens, which are not audited`); else ok('pages to audit', false); }
  for (const q of audit.length ? ['', '?mode=dark&hc=1'] : []) {
    const p = await newPage();
    for (const { id, url, ready, fresh } of audit) {
      if (fresh) await p.goto('about:blank');
      await p.goto(url(pw.ORIGIN, q));
      if (!(await mounted(p, ready))) { found.set(`not mounted in ${pw.LANG} within 10 s (${id}${q ? ' ' + q : ''})`, 'not audited'); continue; }
      await settle(p, 500);
      await still(p);
      for (const x of await scan(p)) found.set(`${x.id} [${x.impact}] (${id}${q ? ' ' + q : ''})`, `${x.n}× e.g. ${x.ex}`);
    }
    await p.context().close();
  }
  if (audit.length) ok('axe: no accessibility violations on any page', found.size === 0, report(found));
}

/* The overlays, opened: each is portalled outside the page, named and given its roles only while open, and holds
   controls of its own, none of which a scan of the closed page reaches. One of each kind, on the page that shows it,
   opened as a hand would, in light and in dark high contrast; `shows` is what must be up, from before the scan to
   after it (a toast that stays until it is dismissed, so that it cannot leave during the scan) */
{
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
  const found = new Map();
  for (const q of OPEN.length ? ['', '?mode=dark&hc=1'] : []) {
    const p = await newPage();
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
    await p.context().close();
  }
  if (OPEN.length) ok(`axe: no accessibility violations with an overlay open (${OPEN.length} kinds)`, found.size === 0, report(found));
}

ok('no page errors during the scan', errors.length === 0, [...new Set(errors)].slice(0, 3).join(' | '));
await b.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exitCode = failed ? 1 : 0;
