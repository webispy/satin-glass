// SplitView (#418) on the docs' layout page, case by case: each look (attached, panels) at each placement (start, end,
// top, bottom) puts the side pane on its side at its size, the panels 12 px apart with the card's corner, the hairline
// on the right edge; the handle sits in the gap (on the hairline when attached), is a separator named after its pane
// with its value and range, keeps a 24 px target, and its capsule shows at 3:1 or more in all four themes; a drag
// along the split resizes by the distance dragged (a move across it does not), the arrows step 16 px; below the
// breakpoint (the SplitView's own width, a fraction counted) the side pane leaves, the app's button opens it in a
// sheet titled by its label with a Close button, and growing past it closes the sheet and moves the focus to the side
// pane; a phone opens the sheet over the page; right to left mirrors the sides, the arrows and the drag; a nested
// split's handles each size their own split, the outer pane holding it draws no panel of its own, and a narrow outer
// split opens its sheet from a button inside the inner one; the app's button collapses the side pane (it slides out at its
// size, at once under reduced motion) and restores it at its size; forced colours draw the panels' edges.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/splitview.spec.mjs; or by hand against a served docs build, a case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/splitview -g 'drag and keys, top'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and a
//   test that reads the panels' surface or colours leaves Q's theme and transparency out)
// covers: layout   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: SplitView, useSplitView, Button, IconButton, SegmentedControl, Sheet   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each placement dragged, theme and motion setting it went through); the checks are the
// suite's own lines, with the same names. Each test names its language, as the suite did, whatever E2E_LANG says.
// Fixed waits removed: after opening (300 ms), a choice in the demo (150), a press on the handle (100), a change of
// the box's width or direction (150, 400, 600) and a sheet coming in (500, 700), the page is read once it is quiet
// (pw.quiet: no motion, write or scroll for two frames); after a collapse or a restore (700), once the side pane has
// stopped moving and the page is quiet. Kept, each a reading taken at a set time on purpose: 40 ms after the press
// under reduced motion (the pane gone at once), 60 ms into a slide turned back, and 100 ms into a slide in a scrolling
// ancestor (no scroll width while it slides); and, inside the page, the scaled box's 150 ms watched for a flip of the
// breakpoint. The browser is launched as the suite launched it (in Firefox, the docs' port let through), one per
// worker. The page errors of every test are checked together at the end of the run
// (line-reporter.mjs).
import { test as base, check, withQ, engine, launch, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* the browser as the suite launched it: in Firefox the docs' port let through, whatever port it is served on */
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
});

/* a test that reads the panels' surface (corners, edges) or colours: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];
const DEMO = '[data-demo="split-view"]', NESTED = '[data-demo="split-view-nested"]';
const open = async (newPage, q = 'lang=ko', opts = {}, drop = []) => {
  const p = await newPage({ viewport: { width: 1280, height: 1000 }, ...opts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/display/split-view`);
  await p.locator(DEMO).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await pw.quiet(p);
  return p;
};
/* the demo's choices (data-case="look", "placement"), each option by its hook (the look's: attached, panels; the
   placement's: start, end, top, bottom) */
const pick = async (p, group, id) => { await hook(hook(p.locator(DEMO), 'radiogroup', group), 'radio', id).click(); await pw.quiet(p); };
const LOOKS = ['attached', 'panels'];
/* every test is in Korean: the split view's own words, and the panes' labels, which name the handles, the sheets and
   the side pane (what the checks of names are about) */
const KO = words('ko-KR'), PROCESS = '진행 과정', LOG = '로그', PLAN = '계획';
/* the app's button for the side pane (data-case="side-pane"): opens its sheet while narrow, collapses it while split */
const paneButton = (p, sel = DEMO) => hook(p.locator(sel), 'button', 'side-pane');
/* the demo's geometry: the panes, the gap, the handle and its capsule */
const geo = (p, sel = DEMO) => p.evaluate((sel) => {
  const s = document.querySelector(`${sel} .sg-splitview`), r = (e) => e && e.getBoundingClientRect();
  const main = r(s.querySelector(':scope > .sg-splitview__main')), side = r(s.querySelector(':scope > .sg-splitview__side'));
  const h = s.querySelector(':scope > [role="separator"]'), hr = r(h);
  const pill = h && getComputedStyle(h, '::before'), hit = h && getComputedStyle(h, '::after');
  const cs = getComputedStyle(s.querySelector(':scope > .sg-splitview__side') ?? s);
  return {
    variant: s.dataset.variant, side: s.dataset.side, narrow: s.hasAttribute('data-narrow'), main, sideBox: side, handle: hr,
    name: h?.getAttribute('aria-label'), orient: h?.getAttribute('aria-orientation'),
    aria: h && [h.getAttribute('aria-valuenow'), h.getAttribute('aria-valuemin'), h.getAttribute('aria-valuemax')].map(Number),
    pill: pill && { w: parseFloat(pill.width), h: parseFloat(pill.height), bg: pill.backgroundColor },
    hit: hit && { l: parseFloat(hit.left), r: parseFloat(hit.right), t: parseFloat(hit.top), b: parseFloat(hit.bottom) },
    radius: cs.borderTopLeftRadius, borders: [cs.borderLeftWidth, cs.borderRightWidth, cs.borderTopWidth, cs.borderBottomWidth].map(parseFloat),
  };
}, sel);
const near = (a, b, t = 1.01) => Math.abs(a - b) <= t;
/* lets go, and waits until what the drag asked for is drawn: React draws a move in a task of its own, which on a loaded
   machine comes after the release has returned here. A message posted now comes after React's, and then the page rests */
const release = async (p) => {
  await p.mouse.up();
  await p.evaluate(() => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }));
  await pw.quiet(p);
};

/* ---- every look at every placement */
test('every look at every placement', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', {}, PAINT);
  for (const look of LOOKS) {
    await pick(p, 'look', look);
    for (const side of ['start', 'end', 'top', 'bottom']) {
      await pick(p, 'placement', side);
      const g = await geo(p), panels = g.variant === 'panels', stacked = side === 'top' || side === 'bottom';
      const where = `${g.variant} ${side}`;
      const gap = panels ? 12 : 0;
      /* the side pane on its side of the main pane, the gap between them */
      const placed = side === 'start' ? near(g.sideBox.right + gap, g.main.left) : side === 'end' ? near(g.main.right + gap, g.sideBox.left)
        : side === 'top' ? near(g.sideBox.bottom + gap, g.main.top) : near(g.main.bottom + gap, g.sideBox.top);
      check(`${where}: the side pane sits on its side, ${gap} px from the main pane`, placed, JSON.stringify({ main: g.main, side: g.sideBox }));
      check(`${where}: at its size (280 beside, 180 above or below)`, near(stacked ? g.sideBox.height : g.sideBox.width, stacked ? 180 : 280), JSON.stringify(g.sideBox));
      /* the look */
      if (panels) check(`${where}: panels have the card's corner and no hairline`, g.radius === '16px' && g.borders.every((w) => w === 0), `${g.radius} ${g.borders}`);
      else {
        const want = { start: [0, 1, 0, 0], end: [1, 0, 0, 0], top: [0, 0, 0, 1], bottom: [0, 0, 1, 0] }[side];
        check(`${where}: one hairline, towards the main pane`, JSON.stringify(g.borders) === JSON.stringify(want), JSON.stringify(g.borders));
      }
      /* the handle: between the panes, named, across the split, with a 24 px target and its value */
      const mid = stacked ? (g.handle.top + g.handle.bottom) / 2 : (g.handle.left + g.handle.right) / 2;
      const seam = side === 'start' ? (g.sideBox.right + g.main.left) / 2 : side === 'end' ? (g.main.right + g.sideBox.left) / 2
        : side === 'top' ? (g.sideBox.bottom + g.main.top) / 2 : (g.main.bottom + g.sideBox.top) / 2;
      check(`${where}: the handle sits in the middle of the seam`, near(mid, seam), `${mid} vs ${seam}`);
      check(`${where}: a separator named after its pane, across the split`, g.name === KO.resizePane(PROCESS) && g.orient === (stacked ? 'horizontal' : 'vertical'), `${g.name} ${g.orient}`);
      const target = stacked ? g.handle.height - g.hit.t - g.hit.b : g.handle.width - g.hit.l - g.hit.r;
      check(`${where}: a 24 px target across the split`, target >= 24, String(target));
      check(`${where}: its value is the pane's size, within its range`, near(g.aria[0], stacked ? g.sideBox.height : g.sideBox.width) && g.aria[0] >= g.aria[1] && g.aria[0] <= g.aria[2], JSON.stringify(g.aria));
      /* the pane before the seam keeps its edge: 1 px inside it, where its scrollbar would be, is not the handle */
      const hit = await p.evaluate(([sel, stacked, side]) => {
        const s = document.querySelector(`${sel} .sg-splitview`), h = s.querySelector(':scope > [role="separator"]').getBoundingClientRect();
        const before = (side === 'start' || side === 'top' ? s.querySelector(':scope > .sg-splitview__side') : s.querySelector(':scope > .sg-splitview__main')).getBoundingClientRect();
        const pt = stacked ? [h.left + h.width / 2, before.bottom - 1] : [before.right - 1, h.top + h.height / 2];
        const at = document.elementFromPoint(...pt), inTarget = stacked ? [h.left + h.width / 2 + 30, h.bottom + 10] : [h.right + 10, h.top + h.height / 2];
        return { before: at?.closest('[role="separator"]') === null, after: document.elementFromPoint(...inTarget)?.getAttribute('role') === 'separator' };
      }, [DEMO, stacked, side]);
      check(`${where}: the target leaves the edge of the pane before the seam alone and reaches into the one after`, hit.before && hit.after, JSON.stringify(hit));
    }
  }
});

/* ---- dragging and the keys, beside and stacked */
for (const side of ['end', 'start', 'bottom', 'top']) {
  test(`drag and keys, ${side}`, async ({ newPage }) => {
    const p = await open(newPage);
    await pick(p, 'placement', side);
    const stacked = side === 'top' || side === 'bottom';
    const before = await geo(p), size = (g) => stacked ? g.sideBox.height : g.sideBox.width;
    const h = p.locator(`${DEMO} [role="separator"]`), hb = await h.boundingBox();
    const cx = hb.x + hb.width / 2, cy = hb.y + hb.height / 2;
    /* towards the main pane by 40 px grows the side pane by 40 */
    const toMain = { start: [40, 0], end: [-40, 0], top: [0, 40], bottom: [0, -40] }[side];
    await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + toMain[0], cy + toMain[1], { steps: 6 }); await release(p);
    const dragged = await geo(p);
    check(`${side}: a drag of 40 px towards the main pane grows the side pane by 40`, near(size(dragged) - size(before), 40, 1.5), `${size(before)} → ${size(dragged)}`);
    const resizing = await p.locator(`${DEMO} .sg-splitview`).getAttribute('data-resizing');
    check(`${side}: the resizing mark is gone after the release`, resizing === null);
    /* a move across the split does nothing */
    const hb2 = await h.boundingBox(), ax = hb2.x + hb2.width / 2, ay = hb2.y + hb2.height / 2;
    await p.mouse.move(ax, ay); await p.mouse.down(); await p.mouse.move(ax + (stacked ? 60 : 1), ay + (stacked ? 1 : 60), { steps: 6 }); await release(p);
    check(`${side}: a move along the seam does not resize`, near(size(await geo(p)), size(dragged)));
    /* the arrow towards the main pane: +16; Home and End: the range */
    await h.focus();
    await p.keyboard.press(stacked ? (side === 'top' ? 'ArrowDown' : 'ArrowUp') : side === 'start' ? 'ArrowRight' : 'ArrowLeft');
    const keyed = await geo(p);
    check(`${side}: an arrow towards the main pane grows it by 16`, near(size(keyed) - size(dragged), 16, 1.5), `${size(dragged)} → ${size(keyed)}`);
    await p.keyboard.press('End');
    const end = await geo(p);
    check(`${side}: End leaves the main pane its minimum`, near(size(end), end.aria[2]) && near(stacked ? end.main.height : end.main.width, stacked ? 160 : 320, 1.5), JSON.stringify({ size: size(end), aria: end.aria, main: end.main }));
    await p.keyboard.press('Home');
    check(`${side}: Home gives the side pane its minimum`, near(size(await geo(p)), stacked ? 120 : 240));
  });
}

/* ---- the capsule shows at 3:1 or more, in all four themes, against what is around it */
for (const mode of ['light', 'dark', 'light&hc=1', 'dark&hc=1']) {
  test(`the capsule, ${mode}`, async ({ newPage }) => {
    const p = await open(newPage, `lang=ko&mode=${mode}`, {}, PAINT);
    for (const look of LOOKS) {
      await pick(p, 'look', look);
      const c = await p.evaluate((sel) => {
        const s = document.querySelector(`${sel} .sg-splitview`), h = s.querySelector('[role="separator"]');
        const parse = (v) => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = '#000'; c.fillStyle = v; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
        const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
        /* what lies behind: the side pane's surface when attached, the page in the gap between panels */
        const behind = s.dataset.variant === 'panels' ? getComputedStyle(s.parentElement).backgroundColor : getComputedStyle(s.querySelector('.sg-splitview__side')).backgroundColor;
        const pill = parse(getComputedStyle(h, '::before').backgroundColor), bg = parse(behind);
        /* the capsule's colour over the background, as drawn */
        const a = pill[3] / 255, mixed = [0, 1, 2].map((i) => pill[i] * a + bg[i] * (1 - a));
        const [l1, l2] = [lum(mixed), lum(bg)].sort((x, y) => y - x);
        return (l1 + 0.05) / (l2 + 0.05);
      }, DEMO);
      check(`${mode} ${look}: the capsule shows at 3:1 or more`, c >= 3, c.toFixed(2));
    }
  });
}

/* ---- the breakpoint: the SplitView's own width; the sheet; growing past it with the sheet open */
test('the breakpoint and the sheet', async ({ newPage }) => {
  const p = await open(newPage);
  const setBox = (w) => p.evaluate(([sel, w]) => { document.querySelector(`${sel} .sg-splitview`).parentElement.style.width = `${w}px`; }, [DEMO, w]);
  /* panels: a 1 px border and 12 px padding around the SplitView */
  await setBox(640 + 26); await pw.quiet(p);
  check('at exactly the breakpoint the panes are split', !(await geo(p)).narrow);
  await setBox(640 + 26 - 0.5); await pw.quiet(p);
  const g = await geo(p);
  check('half a pixel below it, the side pane leaves and the app’s button shows', g.narrow && !g.sideBox && await paneButton(p).isVisible());
  await paneButton(p).click();
  const sheet = p.getByRole('dialog', { name: PROCESS });
  await sheet.waitFor(); await pw.quiet(p);
  check('the button opens the side pane in a sheet titled by its label, with a Close button', await sheet.getByRole('button', { name: KO.close }).isVisible() && /텃밭 배치도 읽기/.test(await sheet.textContent()));
  await sheet.getByRole('button', { name: KO.close }).focus();
  await setBox(860); await pw.quiet(p);
  const back = await geo(p);
  const focus = await p.evaluate(() => document.activeElement?.tagName + ' ' + document.activeElement?.getAttribute('aria-label'));
  check('growing past it closes the sheet and moves the focus to the side pane', !back.narrow && (await p.getByRole('dialog').count()) === 0 && focus === `ASIDE ${PROCESS}`, focus);
  await setBox(500); await pw.quiet(p);
  check('and narrowing again does not open it by itself', (await p.getByRole('dialog').count()) === 0);
});

/* ---- a phone: the sheet over the page */
test('a phone: the sheet over the page', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  check('390 px: the panes are not split', (await geo(p)).narrow);
  await paneButton(p).tap();
  const sheet = p.getByRole('dialog', { name: PROCESS });
  await sheet.waitFor(); await pw.quiet(p);
  const r = await sheet.boundingBox();
  check('390 px: the sheet spans the screen from the bottom', r && near(r.x, 8, 9) && r.width > 360 && near(r.y + r.height, 844, 12), JSON.stringify(r));
});

/* ---- right to left: the sides, the arrows and the drag mirror */
test('right to left', async ({ newPage }) => {
  const p = await open(newPage);
  await p.evaluate((sel) => { document.querySelector(`${sel} .sg-splitview`).parentElement.setAttribute('dir', 'rtl'); }, DEMO);
  await pw.quiet(p);
  const g = await geo(p);
  check('rtl: the side pane at the end is on the left', near(g.sideBox.right + 12, g.main.left), JSON.stringify({ side: g.sideBox, main: g.main }));
  const h = p.locator(`${DEMO} [role="separator"]`);
  await h.focus(); await p.keyboard.press('ArrowRight');
  const keyed = await geo(p);
  check('rtl: ArrowRight (towards the main pane) grows it', near(keyed.sideBox.width - g.sideBox.width, 16, 1.5), `${g.sideBox.width} → ${keyed.sideBox.width}`);
  const hb = await h.boundingBox(), cx = hb.x + hb.width / 2, cy = hb.y + hb.height / 2;
  await p.mouse.move(cx, cy); await p.mouse.down(); await p.mouse.move(cx + 30, cy, { steps: 5 }); await release(p);
  check('rtl: a drag to the right grows it', near((await geo(p)).sideBox.width - keyed.sideBox.width, 30, 1.5));
});

/* ---- a press without dragging steps the pane; a crossing from the keyboard shows the focus it moves */
test('a press steps the pane; the focus as the split narrows', async ({ newPage }) => {
  const p = await open(newPage);
  const h = p.locator(`${DEMO} [role="separator"]`);
  const sizes = [];
  for (let i = 0; i < 3; i++) { await h.click(); await pw.quiet(p); sizes.push(Math.round((await geo(p)).sideBox.width)); }
  const g = await geo(p);
  check('a press steps through the largest, the smallest and the app’s size', sizes[0] === g.aria[2] && sizes[1] === g.aria[1] && sizes[2] === 280, JSON.stringify([sizes, g.aria]));
  /* the handle holds the clicks' focus: narrowing moves it to the main pane without a ring */
  const box = (w) => p.evaluate(([sel, w]) => { const b = document.querySelector(`${sel} .sg-splitview`).parentElement, was = b.style.width; b.style.width = w; return was; }, [DEMO, w]);
  const handleIs = (state) => h.waitFor({ state, timeout: 3000 });
  const focused = () => p.evaluate(() => { const a = document.activeElement, cs = getComputedStyle(a); return { cls: a.className, ring: cs.outlineStyle, w: parseFloat(cs.outlineWidth) }; });
  const wide = await box('500px'); await handleIs('detached');
  const m = await focused();
  check('narrowing after a pointer moves the focus to the main pane without a ring', /sg-splitview__main/.test(m.cls) && m.ring === 'none', JSON.stringify(m));
  await box(wide); await handleIs('visible');
  /* reached by Tab, as a keyboard user does: in Firefox the clicks' focus above stays a pointer's when ArrowLeft follows */
  await h.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
  const keyed = await h.evaluate((e) => e === document.activeElement && e.matches(':focus-visible'));
  await p.keyboard.press('ArrowLeft');
  await box('500px'); await handleIs('detached');
  const f = await focused();
  check('narrowing from the keyboard moves the focus to the main pane and shows it', keyed && /sg-splitview__main/.test(f.cls) && f.ring !== 'none' && f.w > 0, JSON.stringify({ keyed, ...f }));
});

/* ---- a scaled ancestor: the breakpoint compares layout px, the same on mount and on every resize */
test('a scaled ancestor', async ({ newPage }) => {
  const p = await open(newPage);
  const flips = await p.evaluate(async (sel) => {
    const box = document.querySelector(`${sel} .sg-splitview`).parentElement;
    box.style.width = `${640 + 26 + 40}px`; box.style.transform = 'scale(.8)'; box.style.transformOrigin = '0 0';
    await new Promise((r) => setTimeout(r, 150));
    const seen = [];
    const mo = new MutationObserver(() => seen.push(document.querySelector(`${sel} .sg-splitview`).hasAttribute('data-narrow')));
    mo.observe(document.querySelector(`${sel} .sg-splitview`), { attributes: true, attributeFilter: ['data-narrow'] });
    box.style.width = `${640 + 26 + 30}px`;
    await new Promise((r) => setTimeout(r, 150));
    mo.disconnect();
    return { seen, narrow: document.querySelector(`${sel} .sg-splitview`).hasAttribute('data-narrow') };
  }, DEMO);
  check('scaled to 0.8, a split wider than the breakpoint stays split', !flips.narrow && flips.seen.length === 0, JSON.stringify(flips));
  /* and the handle stays under the pointer: 40 px on screen moves the seam 40 px on screen */
  const seam = () => p.evaluate((sel) => document.querySelector(`${sel} .sg-splitview__side`).getBoundingClientRect().left, DEMO);
  const h = p.locator(`${DEMO} [role="separator"]`), hb = await h.boundingBox(), x0 = await seam();
  await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await p.mouse.down();
  await p.mouse.move(hb.x + hb.width / 2 - 40, hb.y + hb.height / 2, { steps: 6 }); await release(p);
  const x1 = await seam();
  check('scaled to 0.8, a drag of 40 px moves the seam 40 px on screen', near(x0 - x1, 40, 1.5), `${x0} → ${x1}`);
});

/* ---- nested: each handle its own split; no panel in a panel; the outer split's sheet from inside the inner one */
test('nested', async ({ newPage }) => {
  /* it compares the panes' backgrounds and shadows: Q's theme and transparency left out */
  const p = await open(newPage, 'lang=ko', {}, PAINT);
  await p.locator(NESTED).scrollIntoViewIfNeeded();
  const read = () => p.evaluate((sel) => {
    const [outer, inner] = document.querySelectorAll(`${sel} .sg-splitview`);
    const box = (e) => e?.getBoundingClientRect();
    const holder = getComputedStyle(outer.querySelector(':scope > .sg-splitview__main'));
    return { outerSide: box(outer.querySelector(':scope > .sg-splitview__side'))?.width, innerSide: box(inner.querySelector(':scope > .sg-splitview__side'))?.height,
      holder: { bg: holder.backgroundColor, shadow: holder.boxShadow, radius: holder.borderTopLeftRadius }, outerNarrow: outer.hasAttribute('data-narrow') };
  }, NESTED);
  const before = await read();
  check('nested: the pane holding the inner split draws no panel', before.holder.bg === 'rgba(0, 0, 0, 0)' && before.holder.shadow === 'none' && before.holder.radius === '0px', JSON.stringify(before.holder));
  const handles = p.locator(`${NESTED} [role="separator"]`);
  check('nested: two handles, each named after its pane', await handles.count() === 2 && await p.locator(NESTED).getByRole('separator', { name: KO.resizePane(LOG) }).count() === 1 && await p.locator(NESTED).getByRole('separator', { name: KO.resizePane(PLAN) }).count() === 1);
  await p.locator(NESTED).getByRole('separator', { name: KO.resizePane(LOG) }).focus(); await p.keyboard.press('ArrowUp');
  const a = await read();
  check('nested: the inner handle sizes only the inner split', near(a.innerSide - before.innerSide, 16, 1.5) && near(a.outerSide, before.outerSide), JSON.stringify([before, a]));
  await p.locator(NESTED).getByRole('separator', { name: KO.resizePane(PLAN) }).focus(); await p.keyboard.press('ArrowLeft');
  const c = await read();
  check('nested: the outer handle sizes only the outer split', near(c.outerSide - a.outerSide, 16, 1.5) && near(c.innerSide, a.innerSide), JSON.stringify([a, c]));
  await p.evaluate((sel) => { document.querySelector(`${sel} .sg-splitview`).parentElement.style.width = '560px'; }, NESTED);
  /* read once the outer split has gone narrow (a ResizeObserver and a render, not a set time) */
  await p.waitForFunction((sel) => document.querySelector(`${sel} .sg-splitview`).hasAttribute('data-narrow'), NESTED, { timeout: 3000 }).catch(() => {});
  const narrowed = await read();
  check('nested: a narrow outer split keeps the inner one split', narrowed.outerNarrow && narrowed.innerSide > 0, JSON.stringify({ outerNarrow: narrowed.outerNarrow, innerSide: narrowed.innerSide }));
  await paneButton(p, NESTED).click();
  check('nested: the button inside the inner split opens the outer split’s sheet', await p.getByRole('dialog', { name: PLAN }).isVisible());
});

/* ---- every frame of a collapse and a restore, the panels 12 px apart by the handle and by the plain gap: the main pane
   only widens on the way out and only narrows on the way in (it was 12 px short for one frame as the pane was gone and
   what stood between them not yet) */
test('collapse and restore: the main pane never steps back, in any frame', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko');
  for (const between of ['handle', 'gap']) {
    if (between === 'gap') { await p.locator(DEMO).getByRole('switch').click(); await pw.quiet(p); }
    const there = await p.locator(`${DEMO} .sg-splitview__${between}`).evaluate((e) => e.offsetWidth);
    for (const way of ['collapse', 'restore']) {
      await p.evaluate((sel) => {
        const r = document.querySelector(`${sel} .sg-splitview`), m = r.querySelector('.sg-splitview__main'), s = window.__w = { rec: [], rested: [], done: false };
        let moved = false, rest = 0;
        const f = () => {
          const w = Math.round(m.getBoundingClientRect().width * 10) / 10;
          s.rec.push(w);
          if ('moving' in r.dataset) moved = true; else if (moved) { rest++; s.rested.push(w); }
          if (rest < 6) requestAnimationFrame(f); else s.done = true;
        };
        requestAnimationFrame(f);
      }, DEMO);
      await paneButton(p).click();
      await p.waitForFunction(() => window.__w.done, null, { timeout: 8000 });
      const { rec, rested } = await p.evaluate(() => window.__w), sign = way === 'collapse' ? 1 : -1;
      const back = rec.map((w, i) => (i ? (w - rec[i - 1]) * sign : 0)).filter((d) => d < -0.5);
      /* and the first frame at rest is the last word, however few frames the runner drew on the way */
      const settled = rested.every((w) => Math.abs(w - rested.at(-1)) < 0.5);
      check(`${way}, the ${between} between the panels: no frame steps back, at its size from the first frame at rest`, there === 12 && back.length === 0 && settled && (rec.at(-1) - rec[0]) * sign > 100, JSON.stringify({ there, back, rested, from: rec[0], end: rec.slice(-8) }));
      await pw.quiet(p);
    }
  }
});

/* ---- collapse and restore (#26): the app's button folds the side pane away and brings it back at its size, the
   side pane's size moving with the main pane taking the room; at once under reduced motion */
for (const q of ['lang=ko', 'lang=ko&rm=1']) {
  test(`collapse and restore${q.includes('rm=1') ? ', reduced motion' : ''}`, async ({ newPage }) => {
    const p = await open(newPage, q);
    const read = () => p.evaluate((sel) => {
      const r = document.querySelector(`${sel} .sg-splitview`), a = r.querySelector('.sg-splitview__side'), m = r.querySelector('.sg-splitview__main');
      const cs = getComputedStyle(r), room = r.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const rr = r.getBoundingClientRect(), ar = a.getBoundingClientRect();
      return { room: Math.round(room), main: Math.round(m.getBoundingClientRect().width), side: a.hidden ? null : Math.round(ar.width), past: a.hidden ? 0 : Math.round(ar.right - rr.right),
        handle: !!r.querySelector('[role="separator"]:not([inert])'), focus: document.activeElement?.dataset.case ?? document.activeElement?.tagName };
    }, DEMO);
    const before = await read(), aria = await p.locator(`${DEMO} [role="separator"]`).getAttribute('aria-valuenow');
    const btn = paneButton(p);
    await btn.focus(); await p.keyboard.press('Enter');
    /* mid-way: once it has started moving (an engine's first frame can be late) */
    const started = (on) => p.waitForFunction(([sel, on]) => { const r = document.querySelector(`${sel} .sg-splitview`), a = r.querySelector('.sg-splitview__side');
      return on ? 'moving' in r.dataset && a.getBoundingClientRect().right - r.getBoundingClientRect().right > 4 : true; }, [DEMO, on], { timeout: 2000 }).catch(() => {});
    /* the slide over: the side pane no longer moving (3 s at most), then the page quiet */
    const stopped = async () => { await p.waitForFunction((sel) => !('moving' in document.querySelector(`${sel} .sg-splitview`).dataset), DEMO, { timeout: 3000 }).catch(() => {}); await pw.quiet(p); };
    if (!q.includes('rm=1')) await started(true); else await p.waitForTimeout(40);   // fixed: read 40 ms after the press, the pane gone at once
    const mid = await read();
    await stopped();
    const after = await read();
    const reduced = q.includes('rm=1');
    check(`collapse${reduced ? ' (reduced motion)' : ''}: ${reduced ? 'at once' : 'the side pane slides out at its size as the main pane widens'}`, reduced ? mid.side === null && mid.main === mid.room : mid.side === before.side && mid.past > 0 && mid.main > before.main && mid.main < mid.room, JSON.stringify([before, mid]));
    check(`collapse${reduced ? ' (reduced motion)' : ''}: the main pane takes the whole split, no handle, the focus stays on the button`, after.side === null && after.main === after.room && !after.handle && after.focus === 'side-pane'
      && await paneButton(p).getAttribute('aria-expanded') === 'false', JSON.stringify(after));
    await p.keyboard.press('Enter'); await stopped();
    const back = await read(), aria2 = await p.locator(`${DEMO} [role="separator"]`).getAttribute('aria-valuenow');
    check(`restore${reduced ? ' (reduced motion)' : ''}: back at the size it had, the handle with it`, back.side === before.side && back.main === before.main && back.handle && aria2 === aria, JSON.stringify([back, aria, aria2]));
    if (!reduced) {
      /* turned back midway: it comes back in from where it is, and ends where it began */
      await p.keyboard.press('Enter'); await started(true); await p.waitForTimeout(60); const out = await read();   // fixed: a reading 60 ms into the slide
      /* turned back: every frame recorded from before the press to the end, the press marked by its keydown (two
         readings at set times missed the way back on a WebKit CI runner that held the frames for over 90 ms) */
      await p.evaluate((sel) => {
        const r = document.querySelector(`${sel} .sg-splitview`), a = r.querySelector('.sg-splitview__side'), s = window.__sv = { rec: [], at: -1, done: false }, t0 = performance.now();
        document.addEventListener('keydown', () => { s.at = s.rec.length; }, { capture: true, once: true });
        const f = () => { s.rec.push({ past: a.hidden ? 0 : Math.round(a.getBoundingClientRect().right - r.getBoundingClientRect().right), moving: 'moving' in r.dataset });
          if (performance.now() - t0 < 2000) requestAnimationFrame(f); else s.done = true; };
        requestAnimationFrame(f);
      }, DEMO);
      await p.waitForFunction(() => window.__sv.rec.length >= 2, null, { timeout: 2000 });   /* frames before the press */
      await p.keyboard.press('Enter');
      await p.waitForFunction(() => window.__sv.done, null, { timeout: 5000 });
      const { rec, at } = await p.evaluate(() => window.__sv);
      const from = rec[at - 1]?.past ?? 0, after = rec.slice(Math.max(at, 0));   /* where it was at the press */
      const turning = { from, first: after[0]?.past, most: Math.max(...after.map((k) => k.past)), inward: after.some((k) => k.moving && k.past > 0 && k.past < from - 4), last: after.at(-1)?.past };
      await p.waitForFunction((sel) => !('moving' in document.querySelector(`${sel} .sg-splitview`).dataset), DEMO, { timeout: 3000 }).catch(() => {});
      const turned = await read();
      /* in a scrolling ancestor, the pane on its way out adds no scroll width */
      await p.evaluate((sel) => { document.querySelector(`${sel} .sg-splitview`).parentElement.style.overflow = 'auto'; }, DEMO);
      const sw = () => p.evaluate((sel) => { const w = document.querySelector(`${sel} .sg-splitview`).parentElement; return w.scrollWidth - w.clientWidth; }, DEMO);
      /* fixed: each read 100 ms into the slide, while it moves */
      await p.keyboard.press('Enter'); await p.waitForTimeout(100); const spill = await sw(); await stopped();
      await p.keyboard.press('Enter'); await p.waitForTimeout(100); const spillIn = await sw(); await stopped();
      check('collapse in a scrolling ancestor: no scroll width while it slides, either way', spill === 0 && spillIn === 0, `${spill} / ${spillIn}`);
      check('collapse turned back midway: back in from where it was (no jump in or out), seen moving in, to its size', at >= 1 && from > 4 && turning.first > 0 && turning.most <= from + 20 && turning.inward && turning.last === 0
        && turned.side === before.side && turned.main === before.main && turned.past === 0 && turned.handle, JSON.stringify([out, turning, turned]));
    }
  });
}

/* ---- forced colours: the panels keep their edges */
test('forced colours', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', { forcedColors: 'active' }, PAINT);
  const w = await p.evaluate((sel) => getComputedStyle(document.querySelector(`${sel} .sg-splitview__main`)).borderTopWidth, DEMO);
  check('forced colours: the panels are drawn with an edge', w === '1px', w);
});
