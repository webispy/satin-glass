// DiffView (#29) on the docs "Typography" page ("변경 비교"): a config file's change (diffLines, context 3, the wrap
// toggle) and two requests compared by position (rows the app marks, its own words). Side by side from 640 px of the
// view's width and in one column below, switching both ways at 639/640 with a run unfolded and the focus kept on its
// button; every line 20 px (a wrapped one a multiple of 20, an empty one 20); no sideways scroll of the page at 390
// and 320 px. The fold button by keyboard: Enter unfolds and folds, aria-expanded and its name follow, the focus
// stays. The wrap toggle: pressed at first (wrapping is the default), not pressed when off. The end edge's fade: only
// when not wrapped and more lies past the end, gone at the end, while the keyboard is inside, and in forced colours
// (Chromium), never over the horizontal scrollbar (each change of the overflow waited for, not counted in frames).
// The accessibility tree of a changed row and an unchanged one: the position word and number, the kind, the side
// names, and "이전과 같음" for the repeated side; the cells, in order, of the column headers, an unchanged row and
// the rows only on one side, the same side by side and at 639 px (one column clips cells, and keeps them). The four
// themes, reduced motion and reduced transparency: the text and the numbers measured against the tinted fills laid
// over the surface, the high-contrast bar.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/diffview.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/diffview -g 'fold' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' tests leave Q's theme and transparency out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each width and theme it went through); the checks are the suite's own lines, with the
// same names. Each test names its language, as the suite did, whatever E2E_LANG says. The forced-colours step of the
// first test runs in Chromium only, as it did. The one fixed wait, 150 ms after a page is opened and scrolled to the
// demo, is now a wait for the page to be still (pw.quiet). The page errors of every test are checked together at the
// end of the run (line-reporter.mjs), in place of the suite's own "no page errors" line.
import { test, check, withQ, engine, pw } from '../fixtures.mjs';
import { words } from '../words.mjs';

const PAINT = ['mode', 'hc', 'rt'];
/* the DiffView's own wrap toggle, in Korean: every test pins lang=ko */
const WRAP = words('ko-KR').diffView.wrap;

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, demoId = 'diffview', drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/type`);
  const demo = p.locator(`[data-demo="${demoId}"]`);
  await demo.locator('.sg-diffview__row').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  await pw.quiet(p);
  const view = demo.locator('.sg-diffview'), sc = demo.locator('.sg-diffview__scroll');
  return { p, demo, view, sc };
};
/* the scroller's "more past the end" mark, once DiffView has measured the overflow (a scroll or a rewrap) */
const moreIs = (p, want, demoId = 'diffview') => pw.until(p, ([id, want]) => document.querySelector(`[data-demo="${id}"] .sg-diffview__scroll`).hasAttribute('data-sg-more-end') === want, [demoId, want], { max: 1500 });
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
/* side by side: a changed row's after side level with its before side and past it; one column: below it */
const layoutOf = (view) => view.evaluate((v) => {
  const r = v.querySelector('.sg-diffview__row[data-kind="changed"]');
  const bs = r.querySelector('.sg-diffview__side[data-side="before"]').getBoundingClientRect(), as = r.querySelector('.sg-diffview__side[data-side="after"]').getBoundingClientRect();
  return Math.abs(as.top - bs.top) < 1 && as.left >= bs.right - 1 ? 'split' : as.top >= bs.bottom - 1 ? 'inline' : `other ${JSON.stringify([bs, as])}`;
});
/* every row's height, and every shown line's, in px */
const heights = (view) => view.evaluate((v) => ({
  rows: [...v.querySelectorAll('.sg-diffview__row')].map((r) => ({ kind: r.dataset.kind, h: Math.round(r.getBoundingClientRect().height * 10) / 10 })),
  lines: [...v.querySelectorAll('.sg-diffview__row .sg-diffview__line')].filter((l) => l.getClientRects().length && l.getBoundingClientRect().width > 1).map((l) => Math.round(l.getBoundingClientRect().height * 10) / 10),
  empty: [...v.querySelectorAll('.sg-diffview__row')].filter((r) => [...r.querySelectorAll('.sg-diffview__text')].some((t) => t.textContent === '')).map((r) => Math.round(r.getBoundingClientRect().height)),
}));
const fade = (sc) => sc.evaluate((el) => {
  const cs = getComputedStyle(el), mask = cs.maskImage && cs.maskImage !== 'none' ? cs.maskImage : cs.webkitMaskImage;
  return { more: el.hasAttribute('data-sg-more-end'), mask: mask && mask !== 'none', size: cs.maskSize || cs.webkitMaskSize, sbh: el.offsetHeight - el.clientHeight, sw: el.scrollWidth, cw: el.clientWidth };
});

/* ---- side by side, the toggles, the fade ---- */
test('side by side, the toggles, the fade', async ({ newPage }) => {
  const { p, demo, view, sc } = await open(newPage);
  check('named by its title', await sc.getAttribute('role') === 'region' && (await p.locator('#' + await sc.getAttribute('aria-labelledby')).textContent()) === 'vite.config.ts');
  check('side by side at the docs\' width', await layoutOf(view) === 'split');
  const wrapBtn = demo.getByRole('button', { name: WRAP, exact: true });
  check('the wrap toggle is pressed at first (wrapping is the default)', await wrapBtn.getAttribute('aria-pressed') === 'true' && await view.getAttribute('data-wrap') !== null);
  let h = await heights(view);
  check('wrapped: every line a multiple of 20 px, an empty one 20 px', h.lines.every((x) => x >= 19.5 && Math.abs(x / 20 - Math.round(x / 20)) < 0.03) && h.empty.length > 0 && h.empty.every((x) => x === 20), JSON.stringify(h));
  let f = await fade(sc);
  check('wrapped: nothing past the end, no fade', !f.more && !f.mask && f.sw <= f.cw + 1, JSON.stringify(f));
  /* narrowed (still side by side) so the longest lines overflow in any monospace font: at the docs' width they only
     just do on macOS, and fit with Linux's narrower fallback */
  await view.evaluate((el) => { el.style.width = '660px'; });
  /* off by keyboard, so the next Tab shows the focus */
  await wrapBtn.focus();
  await p.keyboard.press('Enter');
  /* the table widens at once; Firefox, just after the page loads, settles the monospace font's width a few frames
     later, so wait for the overflow rather than count frames */
  await pw.until(p, () => { const el = document.querySelector('[data-demo="diffview"] .sg-diffview__scroll'); return el.scrollWidth > el.clientWidth + 1 && el.hasAttribute('data-sg-more-end'); }, undefined, { max: 1500 });
  check('the wrap toggle off: not pressed', await wrapBtn.getAttribute('aria-pressed') === 'false' && await view.getAttribute('data-wrap') === null);
  h = await heights(view);
  check('not wrapped: every row 20 px side by side', h.rows.every((r) => r.h === 20), JSON.stringify(h.rows.filter((r) => r.h !== 20)));
  f = await fade(sc);
  check('not wrapped, more past the end: the end edge fades, the horizontal scrollbar left out', f.more && f.mask && f.sw > f.cw && String(f.size).includes(`${f.sbh}px`), JSON.stringify(f));
  await p.keyboard.press('Tab');
  await frames(p, 2);
  const inside = await p.evaluate(() => document.activeElement?.classList.contains('sg-diffview__scroll'));
  f = await fade(sc);
  check('the keyboard in the scroller: no fade', inside && f.more && !f.mask, JSON.stringify(f));
  await p.keyboard.press('Shift+Tab');
  await frames(p, 2);
  f = await fade(sc);
  check('the keyboard out again: the fade is back', f.more && f.mask, JSON.stringify(f));
  await sc.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
  await moreIs(p, false);
  f = await fade(sc);
  check('scrolled to the end: no fade', !f.more && !f.mask, JSON.stringify(f));
  await sc.evaluate((el) => { el.scrollLeft = 0; });
  await moreIs(p, true);
  if (engine === 'chromium') {
    await p.emulateMedia({ forcedColors: 'active' });
    await frames(p, 2);
    f = await fade(sc);
    check('forced colours: no fade', f.more && !f.mask, JSON.stringify(f));
    await p.emulateMedia({ forcedColors: 'none' });
  }
  await wrapBtn.click();
  await moreIs(p, false);
  f = await fade(sc);
  check('wrapped again: the fade goes with the overflow', await wrapBtn.getAttribute('aria-pressed') === 'true' && !f.more && !f.mask, JSON.stringify(f));
});

/* ---- the fold button, and the 639/640 switch with a run unfolded ---- */
test('the fold button, and the 639/640 switch with a run unfolded', async ({ newPage }) => {
  const { p, demo, view } = await open(newPage);
  const fold = demo.locator('.sg-diffview__fold-button').first();
  check('a folded run: its button names the count, collapsed', await fold.textContent() === '변경 없는 행 5개 보기' && await fold.getAttribute('aria-expanded') === 'false');
  const before = await view.locator('.sg-diffview__row').count();
  await fold.focus();
  await p.keyboard.press('Enter');
  await frames(p, 2);
  const focused = () => p.evaluate(() => document.activeElement?.classList.contains('sg-diffview__fold-button') && document.activeElement.getAttribute('aria-expanded'));
  check('Enter unfolds: expanded, "숨기기", the rows shown, the focus kept', await fold.getAttribute('aria-expanded') === 'true' && await fold.textContent() === '변경 없는 행 5개 숨기기' && await view.locator('.sg-diffview__row').count() === before + 5 && await focused() === 'true');
  const seen = [];
  for (const w of [700, 641, 640, 639, 600, 639, 640, 700]) {
    await view.evaluate((el, w) => { el.style.width = `${w}px`; }, w);
    await frames(p, 2);
    seen.push(`${w}:${await layoutOf(view)}:${await focused()}`);
  }
  const want = ['700:split:true', '641:split:true', '640:split:true', '639:inline:true', '600:inline:true', '639:inline:true', '640:split:true', '700:split:true'];
  check('639/640: one column below 640 px of the view\'s width, side by side from it, both ways; the run stays open and its button keeps the focus', seen.join() === want.join(), seen.join(' '));
  await view.evaluate((el) => { el.style.width = '600px'; });
  await frames(p, 2);
  await demo.getByRole('button', { name: WRAP, exact: true }).click();
  await frames(p, 3);
  const h = await heights(view);
  const bad = h.rows.filter((r) => r.h !== (r.kind === 'changed' ? 40 : 20));
  check('one column, not wrapped: a changed row 40 px (its before above its after), every other row 20 px', bad.length === 0, JSON.stringify(bad));
  /* the side names as shown (the numbers' headers are read only) */
  const legend = await view.locator('.sg-diffview__columns').evaluate((r) => [...r.querySelectorAll('.sg-diffview__side')].map((e) => e.innerText).join(' ').replace(/\s+/g, ' ').trim());
  check('one column: the legend "− 이전 + 이후"', legend === '− 이전 + 이후', legend);
  await fold.focus();
  await p.keyboard.press('Enter');
  await frames(p, 2);
  check('Enter again folds: collapsed, the rows hidden, the focus kept', await fold.getAttribute('aria-expanded') === 'false' && await view.locator('.sg-diffview__row').count() === before && await focused() === 'false');
});

/* ---- the marks beside their text, wrapped lines at their own indent (#609 R-245) ---- */
test('the marks beside their text, wrapped lines at their own indent', async ({ newPage }) => {
  const { p, demo, view, sc } = await open(newPage);
  const geo = () => view.evaluate((v) => {
    const left = (n) => { const g = document.createRange(); g.selectNodeContents(n); return g.getBoundingClientRect().left; };
    const r = v.querySelector('.sg-diffview__row[data-kind="changed"]');
    const at = (s) => { const c = r.querySelector(`.sg-diffview__side[data-side="${s}"]`), m = c.querySelector('.sg-diffview__mark'), t = c.querySelector('.sg-diffview__text');
      return { sign: m.textContent, gap: t.getBoundingClientRect().left + parseFloat(getComputedStyle(t).paddingLeft) - m.getBoundingClientRect().right, text: t.getBoundingClientRect().left + parseFloat(getComputedStyle(t).paddingLeft), head: left(v.querySelector(`.sg-diffview__columns .sg-diffview__side[data-side="${s}"]`).lastChild) }; };
    /* (WebKit gives the start of part of a text in whole px, so 1.5 below)
       each line that runs on: where its rows start, against its own first character */
    const hangs = [...v.querySelectorAll('.sg-diffview__hang')].filter((h) => h.getBoundingClientRect().height > 21).map((h) => {
      const g = document.createRange(), n = h.firstChild, lead = /^\s*/.exec(n.data)[0].length;
      g.setStart(n, lead); g.setEnd(n, n.length);
      const rows = [...g.getClientRects()].filter((q) => q.width > 0);
      return { first: rows[0].left, next: Math.min(...rows.filter((q) => q.top > rows[0].top + 10).map((q) => q.left)) };
    });
    return { before: at('before'), after: at('after'), hangs };
  });
  const g = await geo();
  check('side by side: a changed row has − beside its before text and + beside its after text', g.before.sign === '−' && g.after.sign === '+' && [g.before, g.after].every((x) => Math.abs(x.gap - 8) < 0.6), JSON.stringify(g));
  check('side by side: the side names line up with the text', [g.before, g.after].every((x) => Math.abs(x.head - x.text) < 0.6), JSON.stringify(g));
  /* narrow enough that lines wrap whatever the width of the machine's monospace font, and still side by side */
  await view.evaluate((el) => { el.style.width = '660px'; });
  await frames(p, 3);
  const { hangs } = await geo();
  check('a wrapped line runs on at its own indent', await layoutOf(view) === 'split' && hangs.length > 0 && hangs.every((h) => Math.abs(h.first - h.next) < 1.5), JSON.stringify(hangs));
  await demo.getByRole('button', { name: WRAP, exact: true }).click();
  await frames(p, 3);
  const stays = await sc.evaluate(async (el) => {
    const m = el.querySelector('.sg-diffview__row[data-kind="changed"] .sg-diffview__side[data-side="before"] .sg-diffview__mark'), x = m.getBoundingClientRect().left;
    const two = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    el.scrollLeft = 80; await two();
    const out = { scrolled: el.scrollLeft, moved: m.getBoundingClientRect().left - x };
    /* the after side, scrolled until its own numbers are past the start: its + goes with its text */
    const row = el.querySelector('.sg-diffview__row[data-kind="changed"]'), am = row.querySelector('[data-side="after"] .sg-diffview__mark'), at = row.querySelector('[data-side="after"] .sg-diffview__text');
    const apart = at.getBoundingClientRect().left - am.getBoundingClientRect().left;
    el.style.maxWidth = '300px'; await two(); el.scrollLeft = el.scrollWidth; await two();
    out.after = { past: el.getBoundingClientRect().left - am.getBoundingClientRect().left, drift: at.getBoundingClientRect().left - am.getBoundingClientRect().left - apart };
    el.style.maxWidth = ''; return out;
  });
  check('side by side, not wrapped: the − stays beside the before numbers as the rows scroll', stays.scrolled > 40 && Math.abs(stays.moved) < 0.6, JSON.stringify(stays));
  check('and the + goes with its text', stays.after.past > 0 && Math.abs(stays.after.drift) < 0.6, JSON.stringify(stays));
});

/* ---- the accessibility tree ---- */
/* a row's cells as the tree has them, in order: role and name, the snapshot's YAML quoting undone */
const cellsOf = async (row) => (await row.ariaSnapshot()).split('\n').filter((l) => /^ {2}- /.test(l)).map((l) => {
  let c = l.slice(4).replace(/:$/, '');
  if (c.startsWith("'") && c.endsWith("'")) c = c.slice(1, -1).replace(/''/g, "'");
  return c.replace(/\\"/g, '"');
});
test('the accessibility tree', async ({ newPage }) => {
  const { demo, view, sc } = await open(newPage);
  const rows2 = demo.page().locator('[data-demo="diffview-rows"] .sg-diffview');
  const want = {
    head: ['columnheader "줄"', 'cell', 'columnheader "이전"', 'columnheader "줄"', 'columnheader "이후"'],
    same: ['cell "줄 7"', 'cell "변경 없음"', 'cell "export default defineConfig({"', 'cell "줄 7"', 'cell "이전과 같음"'],
    added: ['cell', 'cell "추가됨"', 'cell', 'cell "줄 15"', `cell "이후: '~fixtures': resolve(__dirname, 'test/fixtures'),"`],
    removed: ['cell "줄 20"', 'cell "삭제됨"', 'cell "이전: open: true,"', 'cell', 'cell'],
    only42: ['cell', 'cell "42에만 있음"', 'cell', 'cell "위치 4"', 'cell "요청 42: {'],
  };
  for (const w of [null, 639]) {
    if (w) for (const v of [view, rows2]) await v.evaluate((el, w) => { el.style.width = `${w}px`; }, w);
    await frames(demo.page(), 2);
    const layout = await layoutOf(view);
    const got = {
      head: await cellsOf(view.locator('.sg-diffview__columns')),
      same: await cellsOf(view.locator('.sg-diffview__row[data-kind="same"]', { hasText: 'export default defineConfig' })),
      added: await cellsOf(view.locator('.sg-diffview__row[data-kind="added"]').first()),
      removed: await cellsOf(view.locator('.sg-diffview__row[data-kind="removed"]').first()),
      only42: (await cellsOf(rows2.locator('.sg-diffview__row[data-kind="added"]').first())).map((c, i) => (i === 4 ? c.slice(0, 'cell "요청 42: {'.length) : c)),
    };
    const bad = Object.keys(want).filter((k) => JSON.stringify(got[k]) !== JSON.stringify(want[k]));
    check(`${w ? `${w} px (${layout})` : `side by side (${layout})`}: the cells in order, of the column headers, an unchanged row and the rows on one side only, every clipped cell kept`, layout === (w ? 'inline' : 'split') && bad.length === 0, bad.map((k) => `${k}: ${JSON.stringify(got[k])}`).join(' | '));
  }
  for (const v of [view, rows2]) await v.evaluate((el) => { el.style.width = ''; });
  await frames(demo.page(), 2);
  const snap = await sc.ariaSnapshot();
  const rowsOf = snap.split('\n').filter((l) => /^\s*- '?row /.test(l)).map((l) => l.replace(/\\"/g, '"').replace(/''/g, "'"));   /* the snapshot's YAML doubles a quote inside quotes */
  const changed = rowsOf.find((l) => l.includes('줄 9 변경됨'));
  const same = rowsOf.find((l) => l.includes('줄 7 변경 없음'));
  check('a changed row reads its numbers, its kind and its sides by name', !!changed && /줄 9 변경됨 이전: base: '\/', 줄 9 이후: base: '\.\/',/.test(changed), changed ?? snap.slice(0, 600));
  check('an unchanged row reads its text once, then "이전과 같음"', !!same && /줄 7 변경 없음 export default defineConfig\(\{ 줄 7 이전과 같음/.test(same), same ?? snap.slice(0, 600));
  check('the column headers name the sides', /columnheader "이전"/.test(snap) && /columnheader "이후"/.test(snap), snap.split('\n').slice(0, 9).join(' | '));
  const rows = demo.page().locator('[data-demo="diffview-rows"] .sg-diffview__scroll');
  const s2 = (await rows.ariaSnapshot()).replace(/\\"/g, '"');
  check('rows the app marks read its own words: the position, the kind, the requests', /위치 3 변경됨 요청 41: \{/.test(s2) && /42에만 있음 위치 4 요청 42: \{/.test(s2) && /button "변경 없는 행 3개 보기"/.test(s2), s2.split('\n').slice(0, 14).join(' | '));
});

/* ---- 390 and 320 px ---- */
for (const w of [390, 320]) test(`${w} px`, async ({ newPage }) => {
  const { p, view } = await open(newPage, 'rm=1&lang=ko', w);
  const r = await p.evaluate(() => ({ page: document.scrollingElement.scrollWidth, w: innerWidth }));
  const views = await p.evaluate(() => [...document.querySelectorAll('[data-demo^="diffview"] .sg-diffview')].map((v) => { const r = v.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }));
  check(`${w} px: one column, no sideways scroll of the page, the views inside it`, await layoutOf(view) === 'inline' && r.page <= r.w && views.every(([l, rr]) => l >= 0 && rr <= w), `${JSON.stringify(r)} ${JSON.stringify(views)}`);
});

/* ---- the themes, reduced motion and transparency: the text and numbers on the fills ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1', 'mode=light&rt=1', 'mode=dark&rt=1', 'mode=light&rm=0']) test(`the theme ${q}`, async ({ newPage }) => {
  const { p } = await open(newPage, `lang=ko&${q.includes('rm=0') ? q.replace('&rm=0', '') : `rm=1&${q}`}`, 1280, 'diffview', PAINT);
  const r = await p.evaluate(() => {
    /* the canvas composites, whatever a colour's notation: a fill over the surface, then the text over that */
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const paint = (...cs) => { g.clearRect(0, 0, 1, 1); for (const c of cs) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
    const lum = (c) => c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (x, y) => { const [a, z] = [lum(x), lum(y)].sort((m, n) => n - m); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const v = document.querySelector('[data-demo="diffview"] .sg-diffview');
    const surface = getComputedStyle(v).backgroundColor;
    const tint = (el) => getComputedStyle(el).getPropertyValue('--_tint').trim();
    const out = {};
    for (const side of ['removed', 'added']) {
      const cell = v.querySelector(`.sg-diffview__row[data-kind="changed"] .sg-diffview__side[data-tint="${side}"]`), num = v.querySelector(`.sg-diffview__row[data-kind="changed"] .sg-diffview__num[data-tint="${side}"]`);
      const fill = paint(surface, tint(cell));
      out[side] = { text: ratio(paint(surface, tint(cell), getComputedStyle(cell.querySelector('.sg-diffview__text')).color), fill), number: ratio(paint(surface, tint(num), getComputedStyle(num).color), fill) };
    }
    out.bar = getComputedStyle(v.querySelector('.sg-diffview__num[data-tint="removed"]')).boxShadow;
    return out;
  });
  const hc = q.includes('hc'), min = hc ? 7 : 4.5;
  check(`${q}: the text at least 7:1 and the numbers at least ${min}:1 on the removed and added fills`, ['removed', 'added'].every((k) => r[k].text >= 7 && r[k].number >= min), JSON.stringify(r));
  check(`${q}: ${hc ? 'a 2 px bar at a tinted side\'s start' : 'no bar'}`, hc ? /2px 0px 0px 0px inset/.test(r.bar) || /inset 2px 0px 0px 0px/.test(r.bar) : !/2px 0px 0px 0px/.test(r.bar), r.bar);
});

