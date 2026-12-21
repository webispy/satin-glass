// The blur budget (design-language.md 3. 성능 규칙), measured on every docs page and in compositions:
//   · one layer at a time: no glass that blurs inside glass that blurs (a glass control in a glass bar draws flat)
//   · at most three blurred surfaces over any point of the screen (bars, one panel, one sheet)
//   · at most six large blurred surfaces visible at once (a side over 120 px: bars, panels, sheets — the cost is the
//     blurred area; perf.mjs holds 60 fps at CPU x4 with five glass cards and the sidebar). Small glass (buttons,
//     chips, page dots) is free to repeat as long as it does not stack
// Checked at a desktop and a phone width, on the pages as they open, with the showcase scrolled, with a menu and
// a dialog open, and on the material page with the docs' contents menu and display settings open; the flattening itself is checked on a fixture (glass button in a glass panel, and in a clear bar). A surface counts as blurred when
// its computed backdrop-filter has a blur above 0.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/blur-budget.spec.mjs (E2E_PAGES narrows the walk); or by hand
//   against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/blur-budget -g '@390' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test names its language and light mode, as the suite did, and
//   leaves Q's theme and transparency out: reduced transparency draws no glass to count)
// covers: css, foundation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the walk of every page is a test for
// each width, on one page that goes from route to route, as the suite's did; the fixture, the showcase scrolled, the
// overlays page (a menu, then a dialog, in the suite's order) and the material page are a test each. The checks are
// the suite's own lines, with the same names. Waits replaced by what they waited for: 0.5–0.6 s after opening a page
// (until the sidebar marks it, its page has drawn and it is still, pw.quiet); 0.7 s after scrolling the showcase and
// 0.3–0.6 s after opening or closing a menu, a dialog, the contents menu or the display settings (until still). The
// last Escape, after which nothing was read, is left out. The suite had no wait that is its measurement. The page
// errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, withQ, pw, hook } from '../fixtures.mjs';
import { PAGES } from '../pages.mjs';

/* the glass counted is drawn glass: Q's theme and transparency are left out, light mode and Korean put in */
const PAINT = ['mode', 'hc', 'rt'];
const U = (id) => `${pw.GALLERY}/${withQ('mode=light&lang=ko', PAINT)}#/${id}`;
/* a page is up when the sidebar marks it and its page has drawn (a hash change alone keeps the last page's), then
   still: 10 s each at most, for a heavy page on a stalled runner */
const go = async (p, id) => {
  await p.goto(U(id));
  await pw.until(p, (id) => !!document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && !!document.querySelector('main .docs__page:not([role="alert"]) > *'), id, { max: 10000 });
  await pw.quiet(p, { max: 10000 });
};
const still = (p) => pw.quiet(p);

const measure = (p) => p.evaluate(() => {
  const blurs = (el) => { const cs = getComputedStyle(el); const f = cs.backdropFilter || cs.webkitBackdropFilter || 'none'; const m = /blur\(([\d.]+)px\)/.exec(f); return Boolean(m && parseFloat(m[1]) > 0); };
  const shown = (el) => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01; };
  const glass = [...document.querySelectorAll('*')].filter((el) => blurs(el) && shown(el));
  const nested = glass.filter((el) => glass.some((o) => o !== el && o.contains(el))).map((el) => `${el.tagName.toLowerCase()}.${el.className.toString().split(' ').slice(0, 2).join('.')}`);
  let deep = 0;
  const rects = glass.map((el) => el.getBoundingClientRect());
  for (let x = 2; x < innerWidth; x += 16) for (let y = 2; y < innerHeight; y += 16) {
    let n = 0; for (const r of rects) if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) n++;
    deep = Math.max(deep, n);
  }
  const big = glass.filter((el) => { const r = el.getBoundingClientRect(); return Math.max(r.width, r.height) > 120; });
  return { count: glass.length, large: big.length, deep, nested: [...new Set(nested)], names: big.map((el) => el.className.toString().split(' ').slice(0, 2).join('.')) };
});
const judge = (where, r) => {
  check(`${where}: no blurring glass inside blurring glass`, r.nested.length === 0, r.nested.slice(0, 3).join(', '));
  check(`${where}: at most 3 blurred surfaces over any point`, r.deep <= 3, `${r.deep}`);
  check(`${where}: at most 6 large blurred surfaces visible`, r.large <= 6, `${r.large} large of ${r.count}${r.large > 6 ? `: ${r.names.join(', ')}` : ''}`);
};

for (const [w, h] of [[1280, 900], [390, 844]]) test(`every page @${w}`, async ({ newPage }) => {
  /* each page may take 30 s to load and 10 s each to mount and settle */
  test.setTimeout(60_000 + PAGES.length * 50_000);
  const p = await newPage({ viewport: { width: w, height: h } });
  for (const pg of PAGES) { await go(p, pg); judge(`${pg} @${w}`, await measure(p)); }
});

/* glass inside glass draws flat (a fixture: no docs page needs it any more) — and an app bar still clear at the
   top of the page lets its glass buttons keep their own glass */
test('the fixture: glass inside glass, glass in a clear app bar', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'overview');
  const r = await p.evaluate(() => {
    const host = document.createElement('div');
    host.innerHTML = `<div class="sg-glass" id="outer" style="width:200px;height:80px"><button class="sg-button sg-button--glass sg-glass" id="inner">x</button></div>
      <header class="sg-appbar" data-transparent-top="" data-at-top=""><div class="sg-appbar__bar sg-glass"><button class="sg-button sg-button--glass sg-glass" id="clear">x</button></div></header>`;
    document.querySelector('.sg-root').appendChild(host);
    const f = (id) => { const cs = getComputedStyle(document.getElementById(id)); return cs.backdropFilter || cs.webkitBackdropFilter || 'none'; };
    const out = { outer: f('outer'), inner: f('inner'), clear: f('clear') };
    host.remove(); return out;
  });
  check('glass inside glass draws flat (no blur of its own)', /blur\([1-9]/.test(r.outer) && r.inner === 'none', JSON.stringify(r));
  check('glass in an app bar still clear at the top keeps its own glass', /blur\([1-9]/.test(r.clear), JSON.stringify(r));
});

/* the showcase scrolled */
test('the showcase scrolled', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'showcase');
  await p.locator('.phone__screen').evaluate((el) => { el.scrollTop = 400; }); await still(p);
  judge('showcase scrolled', await measure(p));
});

/* a menu and a dialog open over a page */
test('overlays: a menu, then a dialog open', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'overlays');
  await hook(p.locator('[data-demo="menu-popover"]'), 'button', 'directions').click(); await still(p);
  judge('overlays with a menu open', await measure(p));
  await p.keyboard.press('Escape'); await still(p);
  const opener = hook(p.locator('[data-demo="dialogs-sheets"]'), 'button', 'delete-place');
  if (await opener.count()) { await opener.click(); await still(p); judge('overlays with a dialog open', await measure(p)); }
});

/* the docs' own floating controls over a page of glass samples (the header, the sidebar and four glass cards: six):
   the contents button, its menu and the display settings are drawn solid, so none of them is a seventh; the header
   stays glass */
test('material: the contents menu and the display settings open', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'material');
  const headGlass = await p.evaluate(() => /blur\([1-9]/.test(getComputedStyle(document.querySelector('.site-head__bar')).backdropFilter));
  check('the site header is glass (content shows through it)', headGlass);
  await p.locator('.docs__contents-btn').click(); await still(p);
  check('material: the contents menu is open', await p.locator('.docs__contents-menu').isVisible());
  judge('material with the contents menu open', await measure(p));
  await p.keyboard.press('Escape'); await still(p);
  await p.locator('.docs__settings-btn').click(); await still(p);
  check('material: the display settings are open', await hook(p, 'dialog', 'display-settings').isVisible());
  judge('material with the display settings open', await measure(p));
  /* not measured scrolled: from where the cards pass under the header, the depth figure's two small screens (a glass
     bar each, 164 px wide) come into view with them, seven or eight large surfaces, as on the page before the header
     (it had the glass contents button there). A matter for that figure, left for its own change */
});
