// Right to left by the nearest dir attribute, through the docs' production build (whose CSS minifier would rewrite a
// :dir() selector into a list of right-to-left languages): the data table's column line and a meter's growth move to
// the inline start and end, an LTR section inside an RTL page stays left to right, a navigation stack's edge shadow
// follows the direction its motion uses, and its back arrow turns round; grouped list rows, breadcrumbs and pagination
// mirror (alignment, separators, arrows that point along the line); the drawer's header pads its start, and its body's
// classic scrollbar stays at the inline end, with its room given back on that side (#242); a checkbox's real input stays
// over its drawn box; a switch, a slider (fill, thumb, arrow keys, a press, a drag) and a progress bar mirror; the
// spacing at the end of a search field, a clearable field, a removable chip, a banner, a toast and a calendar's head, a
// menu's and an action sheet's labels, and the table's busy bar mirror (#607).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/rtl.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=firefox npx playwright test --config tests/e2e/playwright.config.mjs spec/rtl -g 'drawer scrollbar, rtl'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test reads the docs in English, as the suite did, and the
//   navigation stack's, which reads its edge shadow, leaves Q's theme, contrast and reduced transparency out)
// covers: data, navigation, overlays, layout, foundation, selection, controls   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each direction, and the grouped list, the breadcrumbs and the pagination each in a test
// of their own, as the suite opened a page for each). The checks are the suite's own lines, with the same names; the
// drawer's scrollbar, where the engine draws overlay scrollbars, prints the suite's SKIP line and skips. The browsers
// are launched as the suite launched them: Firefox allows the docs' port (network.security.ports.banned.override),
// and the scrollbar tests take their pages from a second browser, one per worker, with Chromium's scrollbars drawn.
// Every fixed wait went, each for the state it gave time to: the 800 ms after a page loaded is a wait for the page
// to be mounted and still (pw.quiet, 3 s at most, as edge.spec.mjs's settle); the 900 ms after a push on the
// navigation stack, the 700–800 ms after the drawer opened, the 200 ms after its body was made to overflow, and the
// 500 ms after a switch's drag and after its last press are a wait for the page to be still (3 s at most). The page
// errors of every test are checked together at the end of the run (line-reporter.mjs), in place of the suite's own
// "no page errors during the whole run" line.
import { test as base, check, skip, withQ, engine, launch, watch, pw } from '../fixtures.mjs';

const PAINT = ['mode', 'hc', 'rt'];
/* Firefox allows the docs' port, whatever it is, as the suite's browsers did */
const FIREFOX = engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {};
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(FIREFOX);
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
  /* the drawer's scrollbar tests take their pages from a browser launched with Chromium's scrollbars drawn, one per
     worker, as the suite launched a second one: `scrollbarPage(options)` is a page of its own in it, its errors
     collected as newPage's are, its context closed after the test */
  scrollbars: [async ({}, use) => {
    const sb = await launch(engine === 'chromium' ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : FIREFOX);
    await use(sb);
    await sb.close();
  }, { scope: 'worker', timeout: 0 }],
  scrollbarPage: async ({ scrollbars, pageErrors }, use) => {
    const made = [];
    await use(async (options = {}) => {
      const ctx = await scrollbars.newContext(options);
      made.push(ctx);
      return watch(await ctx.newPage(), pageErrors);
    });
    /* every one tried, then the first failure reported, as newPage's (fixtures.mjs) */
    const failed = (await Promise.allSettled(made.map((ctx) => ctx.close()))).filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failed.length) throw failed[0];
  },
});
const U = (id, drop = []) => `${pw.GALLERY}/${withQ('lang=en', drop)}#/${id}`;
/* until the page has answered (pw.quiet), where the suite waited a fixed time: 3 s at most */
const settle = (p) => pw.quiet(p, { max: 3000 });
const load = async (p, id, drop) => { await p.goto(U(id, drop)); await p.waitForSelector('main .docs__page > *'); await settle(p); return p; };
const page = async (newPage, id, drop) => load(await newPage({ viewport: { width: 1280, height: 900 } }), id, drop);

test('table', async ({ newPage }) => {
  const p = await page(newPage, 'table', PAINT);
  const t = await p.evaluate(() => {
    /* a cell with a column line drawn (the demo's columnLines="groups"): its line's layer, the second background */
    const td = document.querySelector('.sg-table td.sg-table__vline'), table = td.closest('.sg-table'), host = table.parentElement;
    const line = (el) => getComputedStyle(el).backgroundPosition.split(',')[1].trim();
    const drawn = getComputedStyle(td).backgroundImage.split('linear-gradient').length > 2 && !/rgba\(0, 0, 0, 0\)\)$/.test(getComputedStyle(td).backgroundImage);
    /* a fling placeholder row, as the table draws one on a fast scroll: the bar's place and the line's */
    const tr = document.createElement('tr'); tr.className = 'sg-table__fling';
    for (const bar of [null, '', 'end', 'center']) { const c = document.createElement('td'); if (bar !== null) c.dataset.bar = bar; tr.append(c); }
    td.closest('tbody').append(tr);
    const fling = () => [...tr.children].map((c) => getComputedStyle(c).backgroundPosition.replace(/\s+/g, ' '));
    const ltr = { line: line(td), fling: fling() };
    document.documentElement.dir = 'rtl';
    const rtl = { line: line(td), fling: fling() };
    td.setAttribute('dir', 'ltr'); const ownDir = line(td); td.removeAttribute('dir');   /* a cell with its own dir keeps the table's side */
    host.setAttribute('dir', 'ltr'); const nested = line(td); host.removeAttribute('dir');
    document.documentElement.dir = ''; tr.remove();
    return { drawn, ltr, rtl, ownDir, nested };
  });
  check('table: the column line is drawn at the inline end (right, then left right to left)', t.drawn && t.ltr.line.startsWith('100%') && t.rtl.line.startsWith('0%'), JSON.stringify({ drawn: t.drawn, ltr: t.ltr.line, rtl: t.rtl.line }));
  check('table: a cell with its own dir keeps the line on the table\'s side', t.ownDir === t.rtl.line, JSON.stringify(t.ownDir));
  check('table: an LTR section inside an RTL page stays left to right', t.nested === t.ltr.line, JSON.stringify(t.nested));
  /* fling cells: [plain, bar at start, bar at end, centred bar]; the bar layer leads where there is one */
  const startOf = (pos) => pos.split(',')[0].trim();
  /* 12 px in from the start (left 12px) is `12px` left to right and `calc(100% - 12px)` right to left, and the reverse
     for a bar at the end; the line (the layer after the bar) is at 100 % or 0 % */
  const IN = '12px', FAR = 'calc(100% - 12px)', lineOf = (pos) => pos.split(',').at(-2).trim();
  check('table: fling placeholders mirror (the bar at the start or end, the line at the end)',
    startOf(t.ltr.fling[1]).startsWith(IN) && startOf(t.rtl.fling[1]).startsWith(FAR) && startOf(t.ltr.fling[2]).startsWith(FAR) && startOf(t.rtl.fling[2]).startsWith(IN)
    && t.ltr.fling.every((f) => lineOf(f).startsWith('100%')) && t.rtl.fling.every((f) => lineOf(f).startsWith('0%')), JSON.stringify({ ltr: t.ltr.fling, rtl: t.rtl.fling }));
});
/* the fixed layout's frozen columns (the checkbox column, then the first one) hold the inline start, so right to left
   they stay at the right edge when the table scrolls sideways, and focus scrolling keeps their width clear on that
   side (#580; the 'auto' layout did since #378) */
test('table: frozen columns, fixed layout', async ({ newPage }) => {
  /* phone width, where the virtual table's columns overflow it */
  const p = await load(await newPage({ viewport: { width: 390, height: 900 } }), 'table');
  const BOX = '[data-demo="table-virtual"] .sg-table';
  const read = async (d) => {
    /* scrolled to the far end, the frozen cells (the checkbox column, then the first) against the inline start */
    const at = await p.evaluate(async ([sel, d]) => {
      const box = document.querySelector(sel), frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      document.documentElement.dir = d; box.scrollLeft = 0; await frame();
      box.scrollLeft = d === 'rtl' ? -(box.scrollWidth - box.clientWidth) : box.scrollWidth; await frame();
      const tr = box.querySelector('tbody tr:not(.sg-table__fling)'), b = box.getBoundingClientRect(), cs = getComputedStyle(box);
      const [check, first] = [tr.querySelector('.sg-table__check'), tr.querySelector('.sg-table__sticky:not(.sg-table__check)')].map((c) => c.getBoundingClientRect());
      const inner = { left: b.left + box.clientLeft, right: b.left + box.clientLeft + box.clientWidth };
      return { scrolled: Math.round(Math.abs(box.scrollLeft)), stickW: parseFloat(cs.getPropertyValue('--_stick-w')), frozenW: Math.round(check.width + first.width),
        pad: { left: parseFloat(cs.scrollPaddingLeft) || 0, right: parseFloat(cs.scrollPaddingRight) || 0 },
        check: d === 'rtl' ? inner.right - check.right : check.left - inner.left, first: d === 'rtl' ? check.left - first.right : first.left - check.right };
    }, [BOX, d]);
    /* from the first row's frozen cell, a step towards the inline end: the next column, scrolled out under the frozen
       ones, comes out beside them */
    const row = p.locator(`${BOX} tbody tr:not(.sg-table__fling)`).first();
    await row.locator('[data-c="1"]').click();
    /* before the key: the next column lies under the frozen ones (past them towards the inline start) */
    const before = await row.locator('[data-c="2"]').evaluate((cell, d) => {
      const f = cell.closest('tr').querySelector('.sg-table__sticky:not(.sg-table__check)').getBoundingClientRect(), n = cell.getBoundingClientRect();
      return Math.round(d === 'rtl' ? f.left - n.right : n.left - f.right);
    }, d);
    await p.keyboard.press(d === 'rtl' ? 'ArrowLeft' : 'ArrowRight');
    const step = await p.evaluate(async ([sel, d]) => {
      const box = document.querySelector(sel), a = document.activeElement, frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      await frame();
      const cell = a.closest('td, th'), f = cell.closest('tr').querySelector('.sg-table__sticky:not(.sg-table__check)').getBoundingClientRect(), n = cell.getBoundingClientRect();
      const b = box.getBoundingClientRect(), right = b.left + box.clientLeft + box.clientWidth;
      const out = { c: cell.dataset.c, clear: Math.round(d === 'rtl' ? f.left - n.right : n.left - f.right), inside: n.left >= b.left + box.clientLeft - 1 && n.right <= right + 1 };
      document.documentElement.dir = ''; box.scrollLeft = 0; await frame();
      return out;
    }, [BOX, d]);
    return { ...at, step: { ...step, before } };
  };
  const f = { ltr: await read('ltr'), rtl: await read('rtl') };
  f.auto = await p.locator(BOX).evaluate((b) => b.classList.contains('sg-table--auto'));
  const pinned = (x) => x.scrolled > 50 && Math.abs(x.check) < 1.5 && Math.abs(x.first) < 1.5;
  check('table, fixed layout: the frozen columns stay at the inline start when it scrolls sideways (left, then right right to left)', !f.auto && pinned(f.ltr) && pinned(f.rtl), JSON.stringify(f));
  check('table, fixed layout: a key step keeps the frozen width clear at the inline start', f.ltr.stickW > 40 && Math.abs(f.ltr.frozenW - f.ltr.stickW) <= 1
    && f.ltr.pad.left === f.ltr.stickW && f.ltr.pad.right === 0 && f.rtl.pad.right === f.rtl.stickW && f.rtl.pad.left === 0
    && Math.abs(f.rtl.frozenW - f.rtl.stickW) <= 1
    && [f.ltr, f.rtl].every((x) => x.step.before < -10 && x.step.c === '2' && x.step.clear >= -1 && x.step.inside), JSON.stringify({ ltr: [f.ltr.pad, f.ltr.step], rtl: [f.rtl.pad, f.rtl.step], w: f.ltr.stickW, frozen: f.ltr.frozenW }));
});
test('meter and bar meter', async ({ newPage }) => {
  const p = await page(newPage, 'charts');
  /* a part-full fill: its start edge on the track's inline start, its end short of the other */
  const m = await p.evaluate(() => ['.sg-meter__fill', '.sg-barmeter__fill'].map((sel) => [...document.querySelectorAll(sel)].find((f) => f.offsetWidth > 0 && f.offsetWidth < f.parentElement.clientWidth - 1)).filter(Boolean).map((f) => {
    const gaps = () => { const a = f.getBoundingClientRect(), b = f.parentElement.getBoundingClientRect(); return [Math.round(a.left - b.left), Math.round(b.right - a.right)]; };
    const ltr = gaps(); document.documentElement.dir = 'rtl'; const rtl = gaps(); document.documentElement.dir = '';
    return { kind: f.className, ltr, rtl };
  }));
  check('meter and bar meter: the fill grows from the inline start', m.some((x) => /barmeter/.test(x.kind)) && m.some((x) => !/barmeter/.test(x.kind)) && m.every((x) => x.ltr[0] === 0 && x.ltr[1] > 0 && x.rtl[1] === 0 && x.rtl[0] > 0), JSON.stringify(m));
});
for (const dir of ['ltr', 'rtl']) test(`navigation stack, ${dir}`, async ({ newPage }) => {
  const p = await page(newPage, 'lists', PAINT);
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await p.locator('[data-demo="nav-stack"] .sg-list-item', { hasText: 'Profile' }).first().click(); await settle(p);
  const n = await p.evaluate(() => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'), pg = s.querySelector('.sg-nav__page:not([data-depth="0"])');
    const x = parseFloat(getComputedStyle(pg).boxShadow.replace(/rgba?\([^)]*\)/, '').trim()); return { mark: s.hasAttribute('data-sg-rtl'), x }; });
  check(`navigation stack (${dir}): the pushed page's edge shadow is on its start side`, dir === 'rtl' ? n.mark && n.x > 0 : !n.mark && n.x < 0, JSON.stringify(n));
  /* the back arrow points to the page below (right, right to left); the page's background reaches on past its end
     edge (where an overshooting push would show the page below) */
  const back = await p.evaluate(() => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'), pg = s.querySelector('.sg-nav__page:not([data-depth="0"])'), a = getComputedStyle(pg, '::after');
    return { arrow: new DOMMatrix(getComputedStyle(pg.querySelector('.sg-nav__back > svg')).transform).a, after: [a.left, a.right].map((v) => Math.round(parseFloat(v) / pg.offsetWidth * 100)) }; });
  check(`navigation stack (${dir}): the back arrow points to the page below; the page reaches on past its end edge`,
    back.arrow === (dir === 'rtl' ? -1 : 1) && (dir === 'rtl' ? back.after[1] === 100 : back.after[0] === 100), JSON.stringify(back));
});
/* grouped list rows (the stack's first page), breadcrumbs and pagination mirror: rows' text and separators start at the
   inline start, chevrons that point along the line turn round; icons that do not point (a row's leading tile, a
   breadcrumb's home) stay as they are */
for (const dir of ['ltr', 'rtl']) {
  test(`grouped list, ${dir}`, async ({ newPage }) => {
    const p = await page(newPage, 'lists');
    await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
    const l = await p.evaluate(() => {
      const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'), row = s.querySelector('.sg-list-row + .sg-list-row:has(> button.sg-list-item)');
      const btn = row.querySelector(':scope > button'), r = row.getBoundingClientRect(), sep = getComputedStyle(row, '::before');
      const sx = (el) => new DOMMatrix(getComputedStyle(el).transform).a;
      return { align: getComputedStyle(btn).textAlign, sepStart: Math.round(parseFloat(sep.left)), sepEnd: Math.round(parseFloat(sep.right)), w: Math.round(r.width),
        chevron: sx(s.querySelector('.sg-list-item__chevron')), tile: sx(s.querySelector('.sg-list-item__leading svg')) };
    });
    const sepOk = dir === 'rtl' ? l.sepStart === 0 && l.sepEnd > 16 : l.sepEnd === 0 && l.sepStart > 16;
    check(`grouped list (${dir}): button rows align to the start, separators start under the text, the chevron points inward; the tile stays`,
      l.align === 'start' && sepOk && l.chevron === (dir === 'rtl' ? -1 : 1) && l.tile === 1, JSON.stringify(l));
  });
  test(`breadcrumbs, ${dir}`, async ({ newPage }) => {
    const q = await page(newPage, 'display');
    await q.evaluate((d) => { document.documentElement.dir = d; }, dir);
    const c = await q.evaluate(() => { const n = document.querySelector('[data-demo="breadcrumbs"] .sg-breadcrumbs'), sx = (el) => new DOMMatrix(getComputedStyle(el).transform).a;
      return { sep: [...n.querySelectorAll('.sg-crumb__sep')].map(sx), home: sx(n.querySelector('.sg-crumb__item > svg')) }; });
    check(`breadcrumbs (${dir}): the separators point down the trail; the home icon stays`, c.sep.length > 0 && c.sep.every((x) => x === (dir === 'rtl' ? -1 : 1)) && c.home === 1, JSON.stringify(c));
  });
  test(`pagination, ${dir}`, async ({ newPage }) => {
    const g = await page(newPage, 'navigation');
    await g.evaluate((d) => { document.documentElement.dir = d; }, dir);
    const pg = await g.evaluate(() => { const n = document.querySelector('.docs__page .sg-pagination'), steps = [...n.querySelectorAll('.sg-pagination__step')];
      return steps.map((b) => ({ x: Math.round(b.getBoundingClientRect().left), flip: new DOMMatrix(getComputedStyle(b.querySelector('svg')).transform).a })); });
    /* previous is at the start (right, right to left) and points there */
    check(`pagination (${dir}): previous sits at the start and points to it, next at the end`, pg.every((s) => s.flip === (dir === 'rtl' ? -1 : 1)) && (dir === 'rtl' ? pg[0].x > pg[1].x : pg[0].x < pg[1].x), JSON.stringify(pg));
  });
}
for (const dir of ['ltr', 'rtl']) test(`drawer, ${dir}`, async ({ newPage }) => {
  const p = await page(newPage, 'overlays');
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await p.getByRole('button', { name: 'Open filters' }).click(); await settle(p);
  const d = await p.evaluate(() => { const cs = getComputedStyle(document.querySelector('.sg-drawer__header')); return [parseFloat(cs.paddingLeft), parseFloat(cs.paddingRight)]; });
  check(`drawer (${dir}): the header pads its start 20 px and its end 10 px`, dir === 'rtl' ? d[0] === 10 && d[1] === 20 : d[0] === 20 && d[1] === 10, JSON.stringify(d));
});

/* the drawer's body with a classic scrollbar (#242): right to left, both before and after the body overflows, the bar
   is on the left (the inline end), the padding gives its room back on that side (20 px from the start and
   max(20, 8 + gutter) from the end, from the panel's inner edges), and the scroller stays inside the rounded corners.
   Geometry only (an element screenshot would switch Chromium to overlay scrollbars); a probe of its own tells whether
   the engine draws classic scrollbars here */
for (const dir of ['ltr', 'rtl']) test(`drawer scrollbar, ${dir}`, async ({ scrollbarPage }) => {
  const p = await load(await scrollbarPage({ viewport: { width: 1280, height: 900 } }), 'overlays');
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  /* the panels' bar: thin, the system's own in forced colours */
  const classic = await p.evaluate(() => { const d = document.createElement('div'); d.style.cssText = `position:absolute;width:100px;height:100px;overflow:scroll;scrollbar-width:${matchMedia('(forced-colors: active)').matches ? 'auto' : 'thin'}`; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; });
  if (!classic) return skip(`drawer scrollbar (${dir})`, `${engine} headless draws overlay scrollbars here`);
  await p.getByRole('button', { name: 'Open filters' }).click(); await settle(p);
  const read = () => p.evaluate(() => {
    const b = document.querySelector('.sg-drawer__body'), pa = b.parentElement, pc = getComputedStyle(pa), pr = pa.getBoundingClientRect(), r = b.getBoundingClientRect(), t = b.firstElementChild.getBoundingClientRect();
    const R = parseFloat(pc.borderBottomLeftRadius), room = (dx, dy) => R - Math.hypot(R - dx, R - dy), rtl = getComputedStyle(b).direction === 'rtl';
    const left = t.left - pr.left - parseFloat(pc.borderLeftWidth), right = pr.right - t.right - parseFloat(pc.borderRightWidth);
    return { gutter: b.offsetWidth - b.clientWidth, barLeft: b.clientLeft > 0, width: t.width, start: rtl ? right : left, end: rtl ? left : right, overflow: b.scrollHeight > b.clientHeight,
      room: Math.min(room(r.left - pr.left, pr.bottom - r.bottom), room(pr.right - r.right, pr.bottom - r.bottom)) };
  });
  const a = await read();
  await p.evaluate(() => { const d = document.createElement('div'); d.style.height = '2000px'; document.querySelector('.sg-drawer__body').append(d); });
  /* the room given back once it overflows (3 s at most), where the suite waited 200 ms */
  await settle(p);
  const z = await read();
  const gaps = (x) => Math.abs(x.start - 20) < 0.5 && Math.abs(x.end - Math.max(20, 8 + classic)) < 0.5;
  check(`drawer scrollbar (${dir}): the ${classic} px bar is on the ${dir === 'rtl' ? 'left' : 'right'} before and after the body overflows, the text keeps its width and its gaps, and the scroller stays inside the corners`,
    !a.overflow && z.overflow && a.gutter === classic && z.gutter === classic && a.barLeft === (dir === 'rtl') && z.barLeft === (dir === 'rtl') && gaps(a) && gaps(z) && Math.abs(z.width - a.width) < 0.5 && z.room > 0,
    JSON.stringify({ before: a, after: z }));
});

test('checkbox and radio', async ({ newPage }) => {
  const p = await page(newPage, 'selection');
  /* a checkbox and a radio: the real input lies over the drawn box, at the start of the line either way (Checkbox-3);
     right to left the box is on the right, and the input with it, not left over the end of the text */
  const c = await p.evaluate(() => ['.sg-check:not(.sg-check--radio)', '.sg-check--radio'].map((sel) => {
    const el = document.querySelector(`[data-demo] ${sel}, .demo ${sel}`), box = el.querySelector('.sg-check__box'), input = el.querySelector('.sg-check__input');
    const off = () => Math.round(input.getBoundingClientRect().left - box.getBoundingClientRect().left);
    const ltr = off(); el.dir = 'rtl'; const rtl = off(); el.removeAttribute('dir');
    return { sel, ltr, rtl };
  }));
  check('checkbox and radio: the real input lies over the drawn box, left to right and right to left', c.every((x) => x.ltr === 0 && x.rtl === 0), JSON.stringify(c));
});

test('switch, slider', async ({ newPage }) => {
  /* a switch, a slider and a progress bar mirror (Slider-n1, Progress-n1): on is at the inline end, the slider and the
     bar fill from the inline start, ← and → move the thumb the way they point, a press counts from the start, a drag
     towards the end turns a switch on; an LTR section inside an RTL page stays left to right */
  const p = await page(newPage, 'inputs');
  const sec = p.locator('#demo-switch-slider-stepper');
  const sws = sec.locator('.sg-switch'), sl = sec.locator('.sg-slider').first();
  await sl.scrollIntoViewIfNeeded();
  const frames = (n = 2) => p.evaluate((n) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r()); requestAnimationFrame(f); }), n);
  const look = () => p.evaluate(() => {
    const sec = document.getElementById('demo-switch-slider-stepper');
    const sw = [...sec.querySelectorAll('.sg-switch')].map((s) => { const r = s.getBoundingClientRect(), t = s.querySelector('.sg-switch__thumb').getBoundingClientRect();
      return { on: s.getAttribute('aria-checked') === 'true', left: Math.round(t.left - r.left), right: Math.round(r.right - t.right) }; });
    const s = sec.querySelector('.sg-slider'), tr = s.querySelector('.sg-slider__track').getBoundingClientRect(), fi = s.querySelector('.sg-slider__fill').getBoundingClientRect();
    const th = s.querySelector('.sg-slider__thumb').getBoundingClientRect(), bu = s.querySelector('.sg-slider__bubble').getBoundingClientRect();
    const v = +s.getAttribute('aria-valuenow'), min = +s.getAttribute('aria-valuemin'), max = +s.getAttribute('aria-valuemax'), share = (v - min) / (max - min);
    const thumb = th.left + th.width / 2 - tr.left;
    return { sw, v, fill: [Math.round(fi.left - tr.left), Math.round(tr.right - fi.right)], thumbFromStart: +(thumb / tr.width).toFixed(3), share: +share.toFixed(3),
      bubbleOnThumb: Math.abs((bu.left + bu.width / 2) - (th.left + th.width / 2)) < 1 };
  });
  const ltr = await look();
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; }); await frames();
  const rtl = await look();
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; document.getElementById('demo-switch-slider-stepper').setAttribute('dir', 'ltr'); }); await frames();
  const nested = await look();
  await p.evaluate(() => document.getElementById('demo-switch-slider-stepper').removeAttribute('dir')); await frames();
  const side = (x, onRight) => (x.on === onRight ? x.left > x.right : x.left < x.right);
  check('switch: on is at the inline end (right, then left right to left; an LTR section stays)', ltr.sw.some((x) => x.on) && ltr.sw.some((x) => !x.on)
    && ltr.sw.every((x) => side(x, true)) && rtl.sw.every((x) => side(x, false)) && nested.sw.every((x) => side(x, true)), JSON.stringify({ ltr: ltr.sw, rtl: rtl.sw, nested: nested.sw }));
  check('slider: the fill and the thumb run from the inline start, the bubble over the thumb', ltr.fill[0] === 0 && ltr.fill[1] > 0 && rtl.fill[1] === 0 && rtl.fill[0] > 0
    && Math.abs(ltr.thumbFromStart - ltr.share) < 0.02 && Math.abs(rtl.thumbFromStart - (1 - rtl.share)) < 0.02 && ltr.bubbleOnThumb && rtl.bubbleOnThumb
    && nested.fill[0] === 0, JSON.stringify({ ltr, rtl, nested: nested.fill }));
  /* keys, right to left: → moves the thumb right, so the value falls; ← raises it; ↑ raises it either way */
  await sl.focus();
  const v0 = rtl.v;
  await p.keyboard.press('ArrowRight'); const vr = +(await sl.getAttribute('aria-valuenow'));
  await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowLeft'); const vl = +(await sl.getAttribute('aria-valuenow'));
  await p.keyboard.press('ArrowUp'); const vu = +(await sl.getAttribute('aria-valuenow'));
  check('slider (rtl): → lowers the value, ← raises it, ↑ raises it', vr < v0 && vl > vr && vu > vl, JSON.stringify({ v0, vr, vl, vu }));
  /* a press 80 % of the way from the left is 20 % from the start right to left */
  const tb = await sl.locator('.sg-slider__track').boundingBox();
  const mn = +(await sl.getAttribute('aria-valuemin')), mx = +(await sl.getAttribute('aria-valuemax'));
  await p.mouse.click(tb.x + tb.width * 0.8, tb.y + tb.height / 2); await frames(3);
  const vp = +(await sl.getAttribute('aria-valuenow')), want = mn + 0.2 * (mx - mn);
  check('slider (rtl): a press counts from the right edge', Math.abs(vp - want) <= (mx - mn) * 0.02, JSON.stringify({ vp, want }));
  /* a drag to the left raises it, and the thumb stays under the finger */
  await p.mouse.move(tb.x + tb.width * 0.7, tb.y + tb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(tb.x + tb.width * (0.7 - 0.04 * i), tb.y + tb.height / 2); await frames(1); }
  const held = await sl.evaluate((s) => { const t = s.querySelector('.sg-slider__thumb').getBoundingClientRect(), r = s.querySelector('.sg-slider__track').getBoundingClientRect(); return +((t.left + t.width / 2 - r.left) / r.width).toFixed(2); });
  await p.mouse.up(); await frames(3);
  const vd = +(await sl.getAttribute('aria-valuenow')), wantD = mn + 0.7 * (mx - mn);
  check('slider (rtl): a drag to the left raises the value, the thumb with the finger', Math.abs(vd - wantD) <= (mx - mn) * 0.02 && Math.abs(held - 0.3) < 0.06, JSON.stringify({ vd, wantD, held }));
  /* a drag towards the inline end (to the left) turns an off switch on */
  const offSw = sws.nth((await sws.evaluateAll((a) => a.findIndex((s) => s.getAttribute('aria-checked') !== 'true'))));
  const sb = await offSw.boundingBox();
  await p.mouse.move(sb.x + sb.width - 8, sb.y + sb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 8; i++) { await p.mouse.move(sb.x + sb.width - 8 - (sb.width - 16) * i / 8, sb.y + sb.height / 2); await frames(1); }
  await p.mouse.up(); await settle(p);
  /* a tap that turns it off: the knob meets the right end (off, right to left) and is pressed against it there */
  /* after the knock of the drag above has ended (on a slow machine it outlasts a fixed wait), so only this one is seen */
  const knock = await offSw.evaluate(async (s) => { const k = s.querySelector('.sg-switch__knob'), seen = new Set();
    for (let i = 0; i < 240 && k.style.transform; i++) await new Promise(requestAnimationFrame);
    s.click();
    for (let i = 0; i < 30; i++) { await new Promise(requestAnimationFrame); if (k.style.transform) seen.add(k.style.transformOrigin); } return [...seen]; });
  await offSw.evaluate((s) => s.click()); await settle(p);
  check('switch (rtl): turned off, the knob squashes against the right end', knock.length > 0 && knock.every((o) => /^right/.test(o)), JSON.stringify(knock));
  check('switch (rtl): a drag to the left turns it on, and the thumb rests on the left', await offSw.getAttribute('aria-checked') === 'true'
    && (await p.evaluate((s) => { const r = s.getBoundingClientRect(), t = s.querySelector('.sg-switch__thumb').getBoundingClientRect(); return t.left - r.left < r.right - t.right; }, await offSw.elementHandle())));
});

/* the place a server's HTML gives a slider's parts and a progress bar, before any script, against the place the motor
   gives them (#606 R-081): a copy of each with the inline values a server writes, in a box of the same width */
test('slider, progress: the first paint', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(`${pw.GALLERY}/${withQ('lang=en')}#/inputs`);
  await p.waitForSelector('#demo-switch-slider-stepper .sg-slider'); await pw.quiet(p, { max: 3000 });
  const out = await p.evaluate(async () => {
    const live = document.querySelector('#demo-switch-slider-stepper .sg-slider'), out = [];
    const place = (e) => { const r = e.getBoundingClientRect(), of = (q) => { const c = e.querySelector(q).getBoundingClientRect(); return [(c.left - r.left), (c.right - r.left)]; };
      return { thumb: of('.sg-slider__thumb'), bubble: of('.sg-slider__bubble'), fill: of('.sg-slider__fill') }; };
    const was = live.parentElement.getAttribute('dir');
    for (const dir of ['ltr', 'rtl']) {
      live.parentElement.setAttribute('dir', dir);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const first = live.cloneNode(true), share = live.style.getPropertyValue('--_fp');
      for (const n of ['--_pos', '--_gx', '--_gy']) first.style.removeProperty(n);
      first.style.setProperty('--_at', share); first.style.position = 'absolute'; first.style.width = `${live.getBoundingClientRect().width}px`;
      live.after(first);
      const a = place(first), b = place(live);
      out.push({ dir, share, off: Math.max(...Object.keys(a).flatMap((k) => a[k].map((x, i) => Math.abs(x - b[k][i])))), thumb: a.thumb.map(Math.round) });
      first.remove();
    }
    if (was === null) live.parentElement.removeAttribute('dir'); else live.parentElement.setAttribute('dir', was);
    return out;
  });
  check('slider: the first paint has the thumb, the bubble and the fill where the motor has them, in both directions', out.every((o) => +o.share > 0.05 && o.off < 1) && out[0].thumb[0] !== out[1].thumb[0], JSON.stringify(out));
});
test('progress', async ({ newPage }) => {
  const p = await page(newPage, 'lists');
  const pr = await p.evaluate(async () => {
    const bars = [...document.querySelectorAll('.sg-progress')];
    const det = bars.find((b) => b.hasAttribute('aria-valuenow') && +b.getAttribute('aria-valuenow') > 0 && +b.getAttribute('aria-valuenow') < +b.getAttribute('aria-valuemax'));
    const ind = bars.find((b) => b.classList.contains('sg-progress--indeterminate'));
    /* how far its leading end is along the track from each side, and whether it is the track's length (its round end
       whole, not scaled) */
    const lead = () => { const a = det.firstElementChild.getBoundingClientRect(), b = det.getBoundingClientRect();
      return { fromLeft: +((a.right - b.left) / b.width).toFixed(2), fromRight: +((b.right - a.left) / b.width).toFixed(2), whole: Math.abs(a.width - b.width) < 0.5 }; };
    /* the unknown bar at the start and the end of its sweep: off the track at the start side, then at the end side */
    const sweep = () => { const bar = ind.firstElementChild, an = bar.getAnimations()[0]; an.pause();
      const at = (t) => { an.currentTime = t; const a = bar.getBoundingClientRect(), b = ind.getBoundingClientRect(); return [+((a.left - b.left) / b.width).toFixed(3), +((a.right - b.left) / b.width).toFixed(3)]; };
      const r = { start: at(0), end: at(1299) }; an.play(); return r; };
    const want = +(det.getAttribute('aria-valuenow') / det.getAttribute('aria-valuemax')).toFixed(2);
    const ltr = { det: lead(), want, sweep: sweep() };
    document.documentElement.dir = 'rtl';
    const rtl = { det: lead(), sweep: sweep() };
    document.documentElement.dir = '';
    return { ltr, rtl };
  });
  /* the sweep, as shares of the track from its left edge: left to right it starts wholly left of the track (its right
     end at 0) and ends wholly right of it (its left end at 1); right to left the other way round */
  const swept = (s, rtl) => (rtl ? s.start[0] >= 0.99 && s.end[1] <= 0.03 : s.start[1] <= 0.01 && s.end[0] >= 0.97);
  check('progress: the bar fills its share from the inline start, its round end whole; the unknown bar sweeps from just off the start to just off the end',
    pr.ltr.det.whole && pr.rtl.det.whole && Math.abs(pr.ltr.det.fromLeft - pr.ltr.want) < 0.02 && Math.abs(pr.rtl.det.fromRight - pr.ltr.want) < 0.02
    && swept(pr.ltr.sweep, false) && swept(pr.rtl.sweep, true), JSON.stringify(pr));
});

/* #607 (R-208, R-209): parts drawn from the library's classes, as its components draw them, in a page with its styles:
   the space each keeps from its box's inline start and end is the same in both directions, and is what it was left to
   right before the change */
test('spacing and labels mirror', async ({ newPage }) => {
  const p = await page(newPage, 'table', PAINT);
  const m = await p.evaluate(() => {
    const host = document.createElement('div');
    host.className = 'sg-root'; host.dataset.sgTheme = 'light'; host.style.cssText = 'position:fixed;inset:0;z-index:9999;width:400px';
    host.innerHTML = `
      <div class="sg-field sg-search" data-m="search" style="display:flex"><span style="flex:1">x</span><button class="sg-button sg-button--plain sg-search__cancel is-shown" data-in>Cancel</button></div>
      <div class="sg-field"><div class="sg-field__control" data-m="field" style="display:flex"><input style="flex:1"><button class="sg-field__clear" data-in></button></div></div>
      <span class="sg-chip sg-chip--removable" data-m="chip"><span class="sg-chip__label" data-in>Seoul</span><button class="sg-chip__remove" data-in></button></span>
      <div class="sg-banner" data-m="banner"><span class="sg-banner__icon" data-in></span><div class="sg-banner__main">x</div><button class="sg-button sg-button--plain sg-banner__close" data-in>x</button></div>
      <div class="sg-toast" data-m="toast" style="width:300px"><span class="sg-toast__icon" data-in></span><span class="sg-toast__text" data-m="toast text"><b data-in style="display:block">Saved</b></span><button data-in>x</button></div>
      <div class="sg-calendar__head" data-m="calendar"><span data-in>December</span><span data-in>2026</span></div>
      <button class="sg-calendar__chip" data-m="calendar chip"><span data-in>2026</span></button>
      <button class="sg-select" data-m="select" style="width:200px"><b data-in style="flex:1">A</b></button>
      <button class="sg-select sg-select--inline" data-m="inline select"><b data-in>A</b></button>
      <button class="sg-select sg-select--filter" data-m="filter select"><b data-in>A</b></button>
      <div class="sg-logview"><div class="sg-logview__search" data-m="log search"><b data-in style="flex:1">A</b></div></div>
      <div class="sg-diffview" style="display:block"><div class="sg-diffview__actions" id="z-diff">x</div></div>
      <button class="sg-button sg-button--plain sg-search__cancel" id="z-cancel">Cancel</button>
      <button class="sg-menu__item" data-m="menu"><i style="width:18px"></i><span style="flex:1"><b data-in>Copy</b></span></button>
      <button class="sg-actionsheet__action" data-m="sheet"><i style="width:18px"></i><span style="flex:1"><b data-in>Copy</b></span></button>
      <table class="sg-table" style="width:300px"><tbody class="sg-table__busy"><tr><td style="position:relative"><span></span></td></tr></tbody></table>`;
    document.body.append(host);
    for (const a of host.getAnimations({ subtree: true })) if (!(a.effect.getTiming().iterations === Infinity)) a.finish();
    const read = (dir) => {
      host.dir = dir;
      for (const a of host.getAnimations({ subtree: true })) if (!(a.effect.getTiming().iterations === Infinity)) a.finish();
      const out = {};
      for (const box of host.querySelectorAll('[data-m]')) {
        const b = box.getBoundingClientRect();
        out[box.dataset.m] = [...box.querySelectorAll('[data-in]')].map((e) => { const r = e.getBoundingClientRect(), l = r.left - b.left, e2 = b.right - r.right; return (dir === 'rtl' ? [e2, l] : [l, e2]).map((v) => +v.toFixed(1)); });
      }
      /* the busy bar: wholly off the table's start side as its sweep starts, off the end side as it ends */
      const bar = getComputedStyle(host.querySelector('.sg-table__busy span'), '::after'), w = parseFloat(bar.width);
      const an = host.getAnimations({ subtree: true }).find((a) => a.effect.pseudoElement === '::after');
      an.currentTime = 1299; const end = new DOMMatrix(bar.transform).m41 / w; an.currentTime = 0;
      const df = getComputedStyle(host.querySelector('#z-diff'));
      out.diff = dir === 'rtl' ? [df.float, df.marginRight, df.paddingLeft, df.marginLeft, df.paddingRight] : [df.float, df.marginLeft, df.paddingRight, df.marginRight, df.paddingLeft];
      out.cancel = new DOMMatrix(getComputedStyle(host.querySelector('#z-cancel')).transform).m41;
      out.busy = { end, x: new DOMMatrix(bar.transform).m41 / w, start: dir === 'rtl' ? parseFloat(bar.right) : parseFloat(bar.left) };
      return out;
    };
    for (const a of host.getAnimations({ subtree: true })) if (a.effect.pseudoElement) { a.pause(); a.currentTime = 0; }
    const ltr = read('ltr'), rtl = read('rtl');
    host.remove();
    return { ltr, rtl };
  });
  for (const k of ['search', 'field', 'chip', 'banner', 'toast', 'calendar', 'calendar chip', 'select', 'inline select', 'filter select', 'log search', 'toast text', 'menu', 'sheet']) {
    check(`${k}: the same distances from the inline start and end in both directions`, m.ltr[k].length > 0 && m.ltr[k].every((v, i) => v.every((x, j) => Math.abs(x - m.rtl[k][i][j]) < 0.6)), JSON.stringify([m.ltr[k], m.rtl[k]]));
  }
  check('left to right: a removable chip and a banner keep their spacing (12 and 4 px; 14 and 8 px)', Math.abs(m.ltr.chip[0][0] - 12) < 0.6 && Math.abs(m.ltr.chip[1][1] - 4) < 0.6 && Math.abs(m.ltr.banner[0][0] - 14) < 0.6 && Math.abs(m.ltr.banner[1][1] - 8) < 0.6, JSON.stringify([m.ltr.chip, m.ltr.banner]));
  check('a log\'s search bar is padded, 12 px at its start', Math.abs(m.ltr['log search'][0][0] - 12) < 0.6 && m.ltr['log search'][0][1] > 0.5, JSON.stringify(m.ltr['log search']));
  check('a diff\'s actions float to the end, 4 px from the text and from the edge', JSON.stringify([m.ltr.diff, m.rtl.diff]) === '[["right","4px","4px","0px","0px"],["left","4px","4px","0px","0px"]]', JSON.stringify([m.ltr.diff, m.rtl.diff]));
  check('a search field\'s Cancel, hidden, waits 12 px to the end side', m.ltr.cancel === 12 && m.rtl.cancel === -12, JSON.stringify([m.ltr.cancel, m.rtl.cancel]));
  check('the table\'s busy bar starts just off its start side and ends off its end side', m.ltr.busy.end > 3.3 && m.rtl.busy.end < -3.3 && Math.abs(m.ltr.busy.x + 1) < 0.02 && Math.abs(m.rtl.busy.x - 1) < 0.02 && Math.abs(m.ltr.busy.start) < 0.6 && Math.abs(m.rtl.busy.start) < 0.6, JSON.stringify([m.ltr.busy, m.rtl.busy]));
});

/* (#733 R-373) a part written the other way than the page: its drawer comes from its own end, the left, and goes back out
   that way, whether the drawer, a ThemeProvider around it or a SplitView says so */
test('drawers opened from a right-to-left part of a left-to-right page', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 900, height: 700 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=en&dirs=1', PAINT)}#/lab`);
  await p.locator('[data-lab="other-way"]').waitFor(); await settle(p);
  const out = {};
  for (const c of ['own-dir', 'in-provider', 'split', 'split-alone']) {
    await p.locator(`[data-case="${c}"]`).click(); await settle(p);
    const at = await p.evaluate(() => { const e = document.querySelector('.sg-drawer'), r = e.getBoundingClientRect(); return { left: Math.round(r.left), dir: getComputedStyle(e).direction }; });
    /* on the way out it only moves towards the edge it is at */
    const way = await p.evaluate(() => new Promise((res) => { const e = document.querySelector('.sg-drawer'), xs = []; e.querySelector('[data-sg-close]').click(); const f = () => { if (!e.isConnected) return res(xs.length ? Math.round(xs.at(-1) - xs[0]) : null); xs.push(e.getBoundingClientRect().left); requestAnimationFrame(f); }; f(); }));
    out[c] = { ...at, way };
    await settle(p);
  }
  check('each is 12 px from the left, and leaves to the left', Object.values(out).every((o) => o.left === 12 && o.way <= 0), JSON.stringify(out));
});
