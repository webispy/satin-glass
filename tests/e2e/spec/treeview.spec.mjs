// TreeView (#28) on the docs "Typography" page ("트리 뷰"): a workspace's files (one chosen, a folder that loads its
// children, the connectors) and an attachment picker (a set, folders not chosen, sizes at the end). The keyboard: one
// Tab stop on the chosen row, ↑ ↓, Home and End, → into an open branch and opening a closed one, ← closing and then
// to the parent, type-ahead by a Hangul initial consonant and by a Latin letter; in the single tree Space choosing
// without showing, Enter choosing and showing (the shown file comes from activation only), Enter on a folder only
// opening and closing it; Space choosing in the set (not on a folder or a disabled row), and the first Shift + press
// ranging from the row the keyboard had focused. Rows 36 px and 20 px a level. The connectors: the rail under the
// parent's chevron centre, the full row for a child that is not the last and down to the arm for the last (the
// elbow), the arm on the first line's middle (18 px), reaching 4 px before the first thing the row draws (a leaf's
// icon; a branch's chevron stroke, its room + 5 px), an open branch's rail hung from 4 px under its chevron (24 px) to
// its row's end on its children's rail, the parent's rail carried on through an open group that is not the last; the
// focus ring whole over the strokes they cross (pixels, at twice the density). The folder that loads: its loading
// line and the announcement, then its rows. A truncated label's tooltip on keyboard focus (its full text, hidden from
// the accessibility tree), gone when the focus moves on. 390 and 320 px: no sideways scroll of the page, the trees
// inside it. The four themes: the ring drawn (not none, at least 2 px) and at least 3:1 on a chosen row's tint, the
// guides drawn in the separator colour (the strong one in high contrast). On glass, over black and over white, light
// and dark: a focused row on an opaque plate (a chosen one's tint over it), the ring at least 3:1 against it.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/treeview.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/treeview -g 'on glass' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read painted colours or pixels (the themes, glass, the ring over the strokes) leave Q's theme and
//   transparency out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each width and theme it went through); the checks are the suite's own lines, with the
// same names. Each test names its language, as the suite did, whatever E2E_LANG says. The fixed wait after a page is
// opened and the pointer moved off (150 ms) is now a wait for no tooltip left (it closes 120 ms after the pointer
// leaves, a timer) and for the page to be still (pw.quiet). Kept: the two 700 ms waits in the keyboard test, past the
// type-ahead's 600 ms, since the pause is what ends a search and nothing on the page shows it. The page errors of
// every test are checked together at the end of the run (line-reporter.mjs), in place of the suite's own line.
import { test, check, withQ, pw, hook } from '../fixtures.mjs';

const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, { scale = 1 } = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, deviceScaleFactor: scale });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/type`);
  const files = p.locator('[data-demo="treeview"]'), attach = p.locator('[data-demo="treeview-attach"]');
  await files.locator('.sg-tree__row').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await files.scrollIntoViewIfNeeded();
  await p.mouse.move(0, 0);
  /* a tooltip the pointer opened closes 120 ms after it leaves (a timer, so waited for), then the page is still */
  await pw.until(p, () => !document.querySelector('.sg-tree__tip'));
  await pw.quiet(p);
  return { p, files, attach };
};
/* a treeitem by the hook the demo gives it (data-case) */
const item = (scope, id) => hook(scope, 'treeitem', id);
/* the focused treeitem's hook */
const focused = (p) => p.evaluate(() => document.activeElement?.closest('li[role="treeitem"]')?.dataset.case ?? `(${document.activeElement?.tagName})`);
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

/* ---- markup, rows and levels, the keyboard ---- */
test('markup, rows and levels, the keyboard', async ({ newPage }) => {
  const { p, files, attach } = await open(newPage);
  const tree = files.locator('[role="tree"]');
  check('the tree is named by its label', await tree.getAttribute('aria-label') === '작업 공간 파일' || (await p.locator('#' + await tree.getAttribute('aria-labelledby')).textContent()) === '작업 공간 파일');
  const m = await files.evaluate((d) => {
    const rows = [...d.querySelectorAll('.sg-tree__row')];
    const at = (lvl) => d.querySelector(`li[aria-level="${lvl}"] > .sg-tree__row > .sg-tree__toggle`).getBoundingClientRect().left;
    return { heights: [...new Set(rows.map((r) => Math.round(r.getBoundingClientRect().height * 10) / 10))], steps: [at(2) - at(1), at(3) - at(2), at(4) - at(3)].map((x) => Math.round(x * 10) / 10) };
  });
  check('every row 36 px', m.heights.length === 1 && m.heights[0] === 36, JSON.stringify(m.heights));
  check('each level indents 20 px', m.steps.every((x) => x === 20), JSON.stringify(m.steps));
  check('the set: rows 36 px too', await attach.evaluate((d) => [...d.querySelectorAll('.sg-tree__row')].every((r) => Math.round(r.getBoundingClientRect().height) === 36)));

  /* one Tab stop, on the chosen row */
  const stops = await files.evaluate((d) => [...d.querySelectorAll('[tabindex="0"]')].map((e) => e.dataset.case));
  check('one Tab stop, the chosen row', stops.length === 1 && stops[0] === 'data-grid', JSON.stringify(stops));
  await item(files, 'data-grid').evaluate((el) => el.focus());
  await p.keyboard.press('ArrowDown');
  check('↓ moves to the next row', await focused(p) === 'data-grid-header');
  await p.keyboard.press('End');
  check('End goes to the last shown row', await focused(p) === 'readme');
  await p.keyboard.press('ArrowDown');
  check('↓ stops at the end', await focused(p) === 'readme');
  await p.keyboard.press('Home');
  check('Home goes to the first row', await focused(p) === 'apps');
  await p.keyboard.press('ArrowUp');
  check('↑ stops at the start', await focused(p) === 'apps');
  await p.keyboard.press('ArrowRight');
  check('→ on an open branch moves to its first child', await focused(p) === 'web');
  await p.keyboard.press('ArrowLeft');
  const web = item(files, 'web');
  check('← on an open branch closes it, the focus kept', await web.getAttribute('aria-expanded') === 'false' && await focused(p) === 'web' && await web.locator('[role="group"]').count() === 0);
  await p.keyboard.press('ArrowLeft');
  check('← on a closed branch moves to its parent', await focused(p) === 'apps');
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowRight');
  check('→ on a closed branch opens it, the focus kept', await web.getAttribute('aria-expanded') === 'true' && await focused(p) === 'web');
  await p.keyboard.press('Home');
  /* Playwright has no key for a Hangul letter: the keydown a Korean layout gives, with the letter as its key */
  await p.evaluate(() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ㅎ', bubbles: true, cancelable: true })));
  check('type-ahead: a Hangul initial consonant finds the next row it starts', await focused(p) === 'notes');
  await p.waitForTimeout(700);   // fixed: the pause that ends a type-ahead search (600 ms) is the gesture
  await p.keyboard.press('r');
  check('type-ahead: a letter, after the pause, finds the row', await focused(p) === 'readme');
  const shown = () => files.locator('[data-demo-out="opened"] strong').textContent();
  await p.waitForTimeout(700);   // fixed: past the type-ahead's pause, Space is a key again, not a letter of the search
  await p.keyboard.press('Space');
  check('Space on a file chooses it and does not show it (the shown file comes from activation)', await item(files, 'readme').getAttribute('aria-selected') === 'true' && (await shown()) === 'DataGrid.tsx', await shown());
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('Enter');
  check('Enter on a file chooses it and shows it', await item(files, 'retro').getAttribute('aria-selected') === 'true' && await item(files, 'readme').getAttribute('aria-selected') === 'false' && (await shown()) === '회고.md', await shown());
  const notes = item(files, 'notes');
  await notes.evaluate((el) => el.focus());
  await p.keyboard.press('Enter');
  check('Enter on a folder (selectable: false) only closes it: nothing chosen, nothing shown', await notes.getAttribute('aria-expanded') === 'false' && await notes.getAttribute('aria-selected') === null && await item(files, 'retro').count() === 0 && (await shown()) === '회고.md');
  await p.keyboard.press('Enter');
  check('and Enter again opens it', await notes.getAttribute('aria-expanded') === 'true' && (await shown()) === '회고.md');

  /* the set: Space chooses; a folder and a disabled row are not chosen */
  const count = () => attach.locator('[data-case="count"]').textContent();
  await item(attach, 'q4-forecast').evaluate((el) => el.focus());
  await p.keyboard.press('Space');
  check('the set: Space chooses a row', await item(attach, 'q4-forecast').getAttribute('aria-selected') === 'true' && (await count()) === '2개 선택됨', await count());
  const folder = item(attach, 'screenshots');
  check('the set: a folder has no chosen state', await folder.getAttribute('aria-selected') === null);
  const gap = await folder.evaluate((l) => { const r = l.firstElementChild; return r.querySelector('.sg-tree__icon').getBoundingClientRect().left - r.querySelector('.sg-tree__toggle').getBoundingClientRect().right; });
  check('the set: a folder that is not chosen keeps its icon beside its chevron (#609 R-235)', Math.abs(gap - 6) < 0.6, `${gap}`);
  await item(attach, 'error-state').evaluate((el) => el.focus());
  await p.keyboard.press('Space');
  check('the set: a disabled row takes the focus and is not chosen', await focused(p) === 'error-state' && await item(attach, 'error-state').getAttribute('aria-selected') !== 'true' && (await count()) === '2개 선택됨');
});

/* ---- the set: the first Shift + press ranges from the row the keyboard had focused ---- */
test('the set: the first Shift + press ranges from the row the keyboard had focused', async ({ newPage }) => {
  const { p, attach } = await open(newPage);
  const count = () => attach.locator('[data-case="count"]').textContent();
  await item(attach, 'q4-forecast').evaluate((el) => el.focus());
  await p.keyboard.press('ArrowUp');
  await item(attach, 'onboarding-1').locator(':scope > .sg-tree__row > .sg-tree__label').click({ modifiers: ['Shift'] });
  const chosen = await attach.evaluate((d) => [...d.querySelectorAll('li[aria-selected="true"]')].map((l) => l.dataset.case));
  check('Shift + press after keyboard focus: the range from the focused row, folders left out', JSON.stringify(chosen) === JSON.stringify(['q3-review', 'q4-forecast', 'onboarding-1']) && (await count()) === '3개 선택됨', `${JSON.stringify(chosen)} ${await count()}`);
});

/* ---- the connectors' geometry, the ring over the strokes ---- */
test('the connectors\' geometry, the ring over the strokes', async ({ newPage }) => {
  const { p, files } = await open(newPage, 'rm=1&lang=ko', 1280, { scale: 2 }, PAINT);
  const g = await files.evaluate((d) => {
    const li = (id) => d.querySelector(`li[role="treeitem"][data-case="${id}"]`);
    const px = (v) => parseFloat(v);
    const of = (t) => {
      const l = li(t), row = l.querySelector(':scope > .sg-tree__row'), r = row.getBoundingClientRect();
      const parent = l.parentElement.closest('li[role="treeitem"]').querySelector(':scope > .sg-tree__row > .sg-tree__toggle').getBoundingClientRect();
      const own = row.querySelector(':scope > .sg-tree__toggle').getBoundingClientRect(), label = row.querySelector('.sg-tree__label').getBoundingClientRect();
      const be = getComputedStyle(row, '::before'), af = getComputedStyle(row, '::after');
      return {
        rail: px(be.left) + px(be.borderLeftWidth) / 2, chevron: parent.left + parent.width / 2 - r.left, railH: px(be.height), rowH: r.height,
        arm: px(af.top) + px(af.borderTopWidth) / 2, line: label.top + 10 - r.top, armEnd: px(af.left) + px(af.width), room: own.left - r.left, icon: (row.querySelector('.sg-tree__icon') ?? label).getBoundingClientRect().left - r.left,
      };
    };
    const src = li('src'), cont = getComputedStyle(src.querySelector(':scope > .sg-tree__group'), '::after');
    const srcRow = src.querySelector(':scope > .sg-tree__row').getBoundingClientRect(), grp = src.querySelector(':scope > .sg-tree__group').getBoundingClientRect();
    const webOwn = getComputedStyle(li('web').querySelector(':scope > .sg-tree__group'), '::after');
    return {
      mid: of('data-grid-header'), last: of('main'), branch: of('generated'),
      carried: { x: px(cont.left) + px(cont.borderLeftWidth) / 2, srcRail: (() => { const be = getComputedStyle(src.querySelector(':scope > .sg-tree__row'), '::before'); return px(be.left) + px(be.borderLeftWidth) / 2 + srcRow.left - grp.left; })(), h: px(cont.height), groupH: grp.height },
      lastGroup: webOwn.content,
      /* the hang under each open branch's chevron, against its row, and its first child's rail */
      hangs: [...d.querySelectorAll('li[aria-expanded="true"]')].map((l) => {
        const row = l.querySelector(':scope > .sg-tree__row'), h = getComputedStyle(row.querySelector(':scope > .sg-tree__toggle'), '::after');
        const tg = row.querySelector(':scope > .sg-tree__toggle').getBoundingClientRect(), r = row.getBoundingClientRect();
        const first = getComputedStyle(l.querySelector(':scope > .sg-tree__group > li > .sg-tree__row'), '::before');
        return { label: l.querySelector(':scope > .sg-tree__row > .sg-tree__label').textContent, x: px(h.left) + px(h.borderLeftWidth) / 2, chevron: tg.left + tg.width / 2 - r.left,
          top: px(h.top), bottom: px(h.top) + px(h.height), rowH: r.height, child: px(first.left) + px(first.borderLeftWidth) / 2 };
      }),
    };
  });
  const near = (a, b2, e = 0.6) => Math.abs(a - b2) <= e;
  check('the rail under the parent\'s chevron centre', near(g.mid.rail, g.mid.chevron) && near(g.last.rail, g.last.chevron), JSON.stringify([g.mid, g.last]));
  check('a child that is not the last: the rail the row\'s full height', near(g.mid.railH, g.mid.rowH, 0.1), JSON.stringify(g.mid));
  check('the last child: the rail down to the arm (the elbow)', near(g.last.railH, g.last.arm + 0.5, 0.1) && g.last.railH < g.last.rowH, JSON.stringify(g.last));
  check('the arm on the first line\'s middle (18 px)', near(g.mid.arm, 18) && near(g.mid.arm, g.mid.line), JSON.stringify(g.mid));
  check('a leaf\'s arm reaches 4 px before its icon, a branch\'s 4 px before its chevron stroke (room + 5)', near(g.mid.armEnd, g.mid.icon - 4) && near(g.last.armEnd, g.last.icon - 4) && near(g.branch.armEnd, g.branch.room + 5), JSON.stringify({ leaf: g.mid, branch: g.branch }));
  check('an open branch hangs its children\'s rail from 4 px under its chevron (24 px) to its row\'s end', g.hangs.length >= 3 && g.hangs.every((h) => near(h.x, h.chevron) && near(h.x, h.child) && near(h.top, 24, 0.1) && near(h.bottom, h.rowH, 0.1)), JSON.stringify(g.hangs));
  check('an open group that is not the last carries its parent\'s rail on, its full height; the last one does not', near(g.carried.x, g.carried.srcRail) && near(g.carried.h, g.carried.groupH, 0.1) && (g.lastGroup === 'none' || g.lastGroup === 'normal'), JSON.stringify(g));

  /* the ring over the strokes: DataGridHeader.tsx (level 4) is crossed by its own rail and by src's carried one */
  await item(files, 'data-grid').evaluate((el) => el.focus());
  await p.keyboard.press('ArrowDown');
  await frames(p, 3);
  const row = item(files, 'data-grid-header').locator(':scope > .sg-tree__row');
  const r = await row.boundingBox();
  const xs = await row.evaluate((el) => {
    const l = el.closest('li'), r = el.getBoundingClientRect(), px = parseFloat;
    const own = getComputedStyle(el, '::before'), up = getComputedStyle(l.parentElement.closest('li').querySelector(':scope > .sg-tree__group'), '::after');
    const gl = l.parentElement.getBoundingClientRect().left - r.left;
    return [px(own.left) + 0.5, px(up.left) + 0.5 + gl];
  });
  const png = (await p.screenshot({ clip: { x: r.x, y: r.y, width: 120, height: r.height } })).toString('base64');
  const res = await row.evaluate(async (el, [d, xs]) => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g1 = cv.getContext('2d', { willReadFrequently: true });
    g1.fillStyle = getComputedStyle(el).outlineColor; g1.fillRect(0, 0, 1, 1); const ring = [...g1.getImageData(0, 0, 1, 1).data].slice(0, 3);
    const img = new Image(); img.src = 'data:image/png;base64,' + d; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
    const s = img.width / 120, w = parseFloat(getComputedStyle(el).outlineWidth) * s;
    const like = (x, y) => { const a = g.getImageData(Math.floor(x), Math.floor(y), 1, 1).data; return Math.abs(a[0] - ring[0]) + Math.abs(a[1] - ring[1]) + Math.abs(a[2] - ring[2]) < 24; };
    /* the middle of the ring's band, top and bottom: WebKit draws a rounded outline where the row is, at a fraction of a
       px, so the band's edges are antialiased */
    const ys = [w * 0.5, img.height - w * 0.5];
    return Object.fromEntries([...xs, 100].map((x) => [Math.round(x * 10) / 10, ys.filter((y) => like(x * s, y)).length + '/' + ys.length]));
  }, [png, xs]);
  check('the focus ring is whole where the strokes cross it (and where none do)', Object.values(res).every((v) => v === '2/2'), JSON.stringify(res));
});

/* ---- a folder that loads its children; a truncated label's tooltip on keyboard focus ---- */
test('a folder that loads its children; a truncated label\'s tooltip on keyboard focus', async ({ newPage }) => {
  const { p, files } = await open(newPage);
  const gen = item(files, 'generated');
  await gen.evaluate((el) => el.focus());
  await p.keyboard.press('ArrowRight');
  const loading = files.locator('.sg-tree__loading');
  await loading.waitFor({ timeout: 1000 }).catch(() => {});
  await pw.until(p, () => /불러오는 중/.test(document.querySelector('[data-demo="treeview"] [role="status"]').textContent), undefined, { max: 700 });
  const status = await files.locator('[role="status"]').textContent();
  check('opening a folder that loads: open at once, its loading line, the announcement', await gen.getAttribute('aria-expanded') === 'true' && await loading.count() === 1 && (await loading.getAttribute('aria-hidden')) === 'true' && /불러오는 중/.test(status), JSON.stringify({ status, n: await loading.count() }));
  await item(files, 'schema').waitFor({ timeout: 3000 }).catch(() => {});
  check('then its rows, the loading line gone, the focus kept', await item(files, 'schema').count() === 1 && await item(files, 'client').count() === 1 && await loading.count() === 0 && await focused(p) === 'generated');

  const long = 'useKeyboardSelectionWithTypeAheadAndShiftRanges.test.ts';
  await item(files, 'data-grid-header').evaluate((el) => el.focus());
  await p.keyboard.press('ArrowDown');
  const tip = p.locator('.sg-tree__tip');
  await tip.waitFor({ timeout: 1500 }).catch(() => {});
  await pw.until(p, () => getComputedStyle(document.querySelector('.sg-tree__tip')).opacity === '1', undefined, { max: 1000 });
  const t = await tip.evaluate((el) => ({ text: el.textContent, hidden: el.getAttribute('aria-hidden'), shown: getComputedStyle(el).opacity !== '0' })).catch(() => null);
  const { cut, label } = await item(files, 'long-test').locator(':scope > .sg-tree__row > .sg-tree__label').evaluate((el) => ({ cut: el.scrollWidth > el.clientWidth, label: el.textContent }));
  check('a truncated label: its full text in a tooltip on keyboard focus, hidden from the accessibility tree', cut && label === long && !!t && t.text === long && t.hidden === 'true' && t.shown, JSON.stringify({ cut, label, t }));
  await p.keyboard.press('ArrowDown');
  check('the focus moving to a label that fits: the tooltip goes', await pw.until(p, () => !document.querySelector('.sg-tree__tip'), undefined, { max: 1500 }));
});

/* ---- 390 and 320 px ---- */
for (const w of [390, 320]) test(`${w} px`, async ({ newPage }) => {
  const { p } = await open(newPage, 'rm=1&lang=ko', w);
  const r = await p.evaluate(() => ({ page: document.scrollingElement.scrollWidth, w: innerWidth, trees: [...document.querySelectorAll('[data-demo^="treeview"] .sg-tree')].map((t) => { const r = t.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)]; }) }));
  check(`${w} px: no sideways scroll of the page, the trees inside it`, r.page <= r.w && r.trees.length === 2 && r.trees.every(([l, rr]) => l >= 0 && rr <= w), JSON.stringify(r));
});

/* ---- the themes: the ring on a chosen row's tint, the guides' colour ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`the theme ${q}`, async ({ newPage }) => {
  const { p, attach } = await open(newPage, `lang=ko&rm=1&${q}`, 1280, {}, PAINT);
  await item(attach, 'q3-review').evaluate((el) => el.focus());
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowUp');
  await frames(p, 3);
  const r = await p.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
    const paint = (...cs) => { g.clearRect(0, 0, 1, 1); for (const c of cs) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data]; };
    const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (x, y) => { const [a, z] = [lum(x), lum(y)].sort((m, n) => n - m); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const outline = (el) => { const cs = getComputedStyle(el); return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) }; };
    const ground = (el) => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor; if (paint(c)[3] === 255) return c; } return getComputedStyle(document.body).backgroundColor; };
    const row = document.activeElement.querySelector(':scope > .sg-tree__row');
    const surface = ground(row.parentElement), tint = getComputedStyle(row).backgroundColor;
    const tinted = paint(surface, tint);
    const lin = document.querySelector('[data-demo="treeview"] .sg-tree__group > li > .sg-tree__row');
    const guide = getComputedStyle(lin, '::before').borderLeftColor, tree = document.querySelector('[data-demo="treeview"] .sg-tree');
    const probe = (v) => { const s = document.createElement('span'); s.style.color = `var(${v})`; tree.appendChild(s); const c = getComputedStyle(s).color; s.remove(); return c; };
    return {
      label: document.activeElement.querySelector('.sg-tree__label').textContent, selected: document.activeElement.getAttribute('aria-selected'), outline: outline(row),
      tinted: tinted.slice(0, 3).join(), surface: paint(surface).slice(0, 3).join(), ring: ratio(paint(surface, tint, getComputedStyle(row).outlineColor), tinted),
      guide, alpha: paint(guide)[3], sep: probe('--sg-separator'), strong: probe('--sg-separator-strong'),
    };
  });
  const hc = q.includes('hc');
  check(`${q}: the ring drawn (not none, at least 2 px)`, r.outline.style !== 'none' && r.outline.width >= 2, JSON.stringify(r.outline));
  check(`${q}: the ring at least 3:1 on a chosen row's tint`, r.selected === 'true' && r.tinted !== r.surface && r.ring >= 3, JSON.stringify(r));
  check(`${q}: the guides drawn in the ${hc ? 'strong ' : ''}separator colour`, r.alpha > 0 && r.guide === (hc ? r.strong : r.sep) && r.sep !== r.strong, JSON.stringify(r));
});

/* ---- on glass: the focused row's opaque plate, over black and over white ---- */
for (const q of ['mode=light', 'mode=dark']) test(`on glass, ${q}`, async ({ newPage }) => {
  const { p, files, attach } = await open(newPage, `lang=ko&rm=1&${q}`, 1280, {}, PAINT);
  /* the plate's rule keys on a glass around the tree (:where(.sg-glass)): each tree's box made a glass, over a backdrop */
  for (const d of [files, attach]) await d.locator('.sg-tree').evaluate((t) => t.parentElement.classList.add('sg-glass'));
  for (const back of ['#000', '#fff']) {
    for (const d of [files, attach]) await d.evaluate((el, back) => { el.style.background = back; }, back);
    const out = [];
    for (const [d, from, to, key] of [[files, 'data-grid', 'data-grid-header', 'ArrowDown'], [attach, 'q4-forecast', 'q3-review', 'ArrowUp']]) {
      await item(d, from).evaluate((el) => el.focus());
      await p.keyboard.press(key);
      await frames(p, 3);
      out.push(await item(d, to).locator(':scope > .sg-tree__row').evaluate((row) => {
        const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = cv.getContext('2d', { willReadFrequently: true });
        const paint = (...cs) => { g.clearRect(0, 0, 1, 1); for (const c of cs) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data]; };
        const lum = (c) => c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        const ratio = (x, y) => { const [a, z] = [lum(x), lum(y)].sort((m, n) => n - m); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
        const cs = getComputedStyle(row), plate = cs.backgroundColor;
        /* a chosen row's tint is a gradient over the plate */
        const tint = /linear-gradient\((.*)\)$/.exec(cs.backgroundImage)?.[1].split(/,(?![^(]*\))/)[0].trim();
        const under = tint ? paint(plate, tint) : paint(plate);
        return { label: row.querySelector('.sg-tree__label').textContent, selected: row.parentElement.getAttribute('aria-selected'), glass: !!row.closest('.sg-glass'), plate, alpha: paint(plate)[3], ring: ratio(paint(plate, cs.outlineColor), under) };
      }));
    }
    check(`${q}, glass over ${back}: the focused row on an opaque plate (a chosen one too), the ring at least 3:1 against it`,
      out.every((x) => x.glass && x.alpha === 255 && x.ring >= 3) && out[1].selected === 'true', JSON.stringify(out));
  }
});

