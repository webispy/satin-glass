// Grid and Container (#37) on the docs "Lists and display" page ("그리드와 컨테이너"): the automatic grid fits as many
// 240 px columns as its width allows; the explicit grid's counts follow the Container's content width, not the
// window's (1, 2 from 480 px, 4 from 720 px), and its wide item spans 2 of 4 columns or the whole row, never adding a
// column. Then, on markup built on the same page with the library's own stylesheet: inside a Container in a 1280 px
// window, the counts and a span map follow the Container's content width at 479/480, 719/720 and 959/960 px both ways,
// an omitted key keeping the one before; outside any Container, the window's; a nested Grid in a spanning item keeps
// its own count and its plain item one column; no --_cols or --_span reaches what is inside (a ChoiceList reads them);
// a Grid rendered as an item takes one column; the nearest Container decides, and with queryContainer off the next one
// out; a span larger than the columns is clamped; in a Grid without columns a numeric span is one column and 'full'
// the whole row. The Container: its max width is its border box, its padding 16 px below a 600 px window and 24 px
// from 600 px (599/600 both ways), and safe-area padding is physical: with an inset of 30 px on the left (Chromium
// can be given one), 30 px left and the app's 10 px right in either direction. The dashboard: its own 480, 640 and
// 760 px rules and its 3 : 2 charts, measured on the page column, across the sidebar's 900/901 px.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/grid.spec.mjs; or by hand against a served docs build:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/grid --trace on
// components: Container, Grid, GridItem   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: foundation, css
//
// Playwright Test (#60): each block is a test on a page of its own; it reads after the page is still (pw.quiet).
import { test, check, engine, pw, hook } from '../fixtures.mjs';

const Q = process.env.Q || '';
const open = async (newPage, width) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${Q}#/lists`);
  await p.locator('[data-demo="grid"] .sg-grid').first().waitFor();
  await pw.quiet(p, { max: 3000 });
  return p;
};
/* the tracks a grid has, and where each child sits: its first and last track */
const layout = (grid) => grid.evaluate((g) => {
  const tracks = getComputedStyle(g).gridTemplateColumns.split(' ').filter(Boolean).map(parseFloat);
  const box = g.getBoundingClientRect(), gap = parseFloat(getComputedStyle(g).columnGap);
  const starts = tracks.map((_, i) => box.left + tracks.slice(0, i).reduce((a, b) => a + b + gap, 0));
  const near = (x) => starts.reduce((best, s, i) => (Math.abs(s - x) < Math.abs(starts[best] - x) ? i : best), 0);
  return {
    tracks: tracks.length,
    width: box.width,
    items: [...g.children].map((c) => { const r = c.getBoundingClientRect(); return { from: near(r.left), w: Math.round(r.width), right: r.right }; }),
    overflow: [...g.children].some((c) => c.getBoundingClientRect().right > box.right + 0.5),
  };
});

test('the gallery demo: counts by the Container, spans, both ways', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  const d = p.locator('[data-demo="grid"]');
  await d.scrollIntoViewIfNeeded();
  const width = (px) => hook(hook(d, 'radiogroup', 'grid-width'), 'radio', `width-${px}`);
  const [auto, set] = [d.locator('.sg-grid').nth(0), d.locator('.sg-grid').nth(1)];
  const content = () => d.locator('.sg-container').evaluate((c) => { const s = getComputedStyle(c); return c.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight); });
  const expect = (w) => ({ auto: Math.max(1, Math.floor((w + 12) / (240 + 12))), set: w >= 720 ? 4 : w >= 480 ? 2 : 1 });
  for (const px of ['360', '600', 'full', '600', '360']) {
    const name = px === 'full' ? 'full width' : `${px}px`;
    await width(px).click();
    await pw.quiet(p, { max: 2000 });
    const frame = await d.locator('.grid-frame').evaluate((f) => f.getBoundingClientRect().width);
    if (px !== 'full') check(`${name}: the frame is that wide`, Math.abs(frame - parseFloat(name)) < 0.5, String(frame));
    const w = await content(), a = await layout(auto), s = await layout(set), want = expect(w);
    check(`${name} (${Math.round(w)} px): as many 240 px columns as fit`, a.tracks === want.auto, `${a.tracks}, wanted ${want.auto}`);
    check(`${name}: the count set for this width`, s.tracks === want.set, `${s.tracks}, wanted ${want.set}`);
    const wide = s.items[0];
    const span = want.set === 4 ? 2 : want.set;
    check(`${name}: the wide card spans ${span} of ${want.set}`, wide.from === 0 && Math.abs(wide.w - (s.width - (want.set - span) * ((s.width - (want.set - 1) * 12) / want.set + 12))) <= 1, JSON.stringify(wide));
    check(`${name}: nothing outside the grids`, !a.overflow && !s.overflow);
  }
});

/* markup on the docs page, read with the library's stylesheet; `vars` are the inputs React writes */
const build = (p, html) => p.evaluate((h) => {
  document.getElementById('grid-lab')?.remove();
  const box = document.createElement('div');
  box.id = 'grid-lab';
  box.className = 'sg-root';
  box.style.cssText = 'position: absolute; inset-inline-start: 0; top: 0; width: 100%; z-index: 99; background: var(--sg-bg)';
  box.innerHTML = h;
  document.body.append(box);
}, html);

test('widths: the window outside a Container, the nearest Container inside one, at each threshold, both ways', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  const cells = (n) => Array.from({ length: n }, () => '<div>x</div>').join('');
  /* #t: sm 2, md left out (keeps 2), lg 4. #s: base 2, md 4, with an item spanning the whole row (React's 'full' in a
     map is 9999) below md and 3 from md */
  const grids = (id) => `<div id="${id}-t" class="sg-grid sg-grid--columns" style="--sg-grid-columns-sm: 2; --sg-grid-columns-lg: 4">${cells(4)}</div>
    <div id="${id}-s" class="sg-grid sg-grid--columns" style="--sg-grid-columns: 2; --sg-grid-columns-md: 4"><div class="sg-grid-item" style="--sg-grid-span: 9999; --sg-grid-span-md: 3">a</div>${cells(2)}</div>`;
  await build(p, `${grids('out')}<div id="box" class="sg-container" style="--sg-container-pad: 0px">${grids('in')}</div>`);
  const want = (w) => ({ t: w >= 960 ? 4 : w >= 480 ? 2 : 1, s: w >= 720 ? 4 : 2, span: w >= 720 ? 3 : 2 });
  const read = async (id) => ({ t: (await layout(p.locator(`#${id}-t`))).tracks, s: await layout(p.locator(`#${id}-s`)) });
  /* inside: the window stays 1280 px (lg) while the Container's content width crosses each threshold */
  for (const w of [479, 480, 719, 720, 800, 959, 960, 959, 800, 720, 719, 480, 479]) {
    await p.locator('#box').evaluate((b, v) => b.style.setProperty('--sg-container-max', `${v}px`), w);
    await pw.quiet(p, { max: 2000 });
    const r = await read('in'), x = want(w), it = r.s.items[0];
    check(`Container ${w} px in a 1280 px window: its counts`, r.t === x.t && r.s.tracks === x.s, `${r.t}, ${r.s.tracks}; wanted ${x.t}, ${x.s}`);
    check(`Container ${w} px: the item spans ${x.span} of ${x.s}, adding no column`, it.from === 0 && r.s.items[1].from === (x.span === x.s ? 0 : x.span) && !r.s.overflow, JSON.stringify(r.s.items));
  }
  /* outside: the window crosses them */
  for (const w of [479, 480, 719, 720, 800, 959, 960, 959, 720, 719, 480, 479]) {
    await p.setViewportSize({ width: w, height: 900 });
    await pw.quiet(p, { max: 2000 });
    const r = await read('out'), x = want(w);
    check(`${w} px window, no Container: the window's counts`, r.t === x.t && r.s.tracks === x.s, `${r.t}, ${r.s.tracks}; wanted ${x.t}, ${x.s}`);
  }
});

test('isolation: nested Grids, other components\' private values, a Grid as an item, the nearest Container', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  await build(p, `<div class="sg-container">
    <div id="outer" class="sg-grid sg-grid--columns" style="--sg-grid-columns: 3"><div class="sg-grid-item" style="--sg-grid-span: 2">
      <div id="inner" class="sg-grid sg-grid--columns" style="--sg-grid-columns: 2"><div class="sg-grid-item">a</div><div>b</div></div>
      <div id="leak">x</div></div><div>c</div></div>
    <div id="parent" class="sg-grid sg-grid--columns" style="--sg-grid-columns: 2"><div class="sg-grid-item sg-grid sg-grid--columns" style="--sg-grid-columns: 4; --sg-grid-span: 3">a</div><div>b</div></div>
    <div class="sg-container" style="--sg-container-max: 400px; --sg-container-pad: 0px"><div id="near" class="sg-grid sg-grid--columns" style="--sg-grid-columns-sm: 2">x</div></div>
    <div class="sg-container sg-container--plain" style="--sg-container-max: 400px; --sg-container-pad: 0px"><div id="next" class="sg-grid sg-grid--columns" style="--sg-grid-columns-sm: 2">x</div></div></div>`);
  const inner = await layout(p.locator('#inner'));
  check('a nested Grid in a spanning item: its own 2 columns, its plain item beside its sibling', inner.tracks === 2 && inner.items[0].from === 0 && inner.items[1].from === 1, JSON.stringify(inner));
  const leak = await p.locator('#leak').evaluate((e) => ['--_cols', '--_span'].map((v) => getComputedStyle(e).getPropertyValue(v)));
  check('no --_cols or --_span reaches what is inside (a ChoiceList or KeyValueList reads them)', leak.every((v) => v === ''), JSON.stringify(leak));
  const parent = await layout(p.locator('#parent'));
  check('a Grid as an item takes one column, adding none to its parent', parent.tracks === 2 && parent.items[0].from === 0 && parent.items[1].from === 1 && !parent.overflow, JSON.stringify(parent));
  check('the nearest Container (400 px) decides, not the outer one', (await layout(p.locator('#near'))).tracks === 1);
  check('queryContainer off: the next Container out decides', (await layout(p.locator('#next'))).tracks === 2);
});

test('spans: clamped, one column in an automatic grid, the whole row', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  await build(p, `<div class="sg-container" style="--sg-container-max: 1000px">
    <div id="clamp" class="sg-grid sg-grid--columns" style="--sg-grid-columns: 2"><div class="sg-grid-item" style="--sg-grid-span: 3">a</div><div>b</div></div>
    <div id="map" class="sg-grid sg-grid--columns" style="--sg-grid-columns: 1; --sg-grid-columns-md: 4"><div class="sg-grid-item" style="--sg-grid-span: 9999; --sg-grid-span-md: 2">a</div><div>b</div><div>c</div></div>
    <div id="auto" class="sg-grid"><div class="sg-grid-item" style="--sg-grid-span: 3">a</div><div class="sg-grid-item sg-grid-item--full">b</div><div>c</div></div></div>`);
  const c = await layout(p.locator('#clamp'));
  check('span 3 in 2 columns: no column added, the whole row', c.tracks === 2 && c.items[0].w === Math.round(c.width) && !c.overflow, JSON.stringify(c));
  const m = await layout(p.locator('#map'));
  check('a map: 2 of 4 from md, so the next item shares its row', m.tracks === 4 && m.items[0].from === 0 && m.items[1].from === 2, JSON.stringify(m.items));
  const a = await layout(p.locator('#auto'));
  check('automatic: a numeric span is one column', a.tracks === 3 && a.items[0].w === a.items[2].w && a.items[0].w < a.width / 2, JSON.stringify(a));
  check('automatic: full is the whole row', a.items[1].from === 0 && a.items[1].w === Math.round(a.width), JSON.stringify(a.items[1]));
  await p.setViewportSize({ width: 600, height: 900 });
  await pw.quiet(p, { max: 2000 });
  const m2 = await layout(p.locator('#map'));
  check('a map below md: base full, one column', m2.tracks === 1 && m2.items[0].w === Math.round(m2.width), JSON.stringify(m2));
});

test('the Container: border-box width, padding by the window both ways, physical safe-area sides', async ({ newPage }) => {
  const p = await open(newPage, 1400);
  await build(p, `<div id="c" class="sg-container">x</div><div id="s" class="sg-container sg-container--safe" style="--sg-container-pad: 10px">x</div><div id="r" class="sg-container sg-container--safe" dir="rtl" style="--sg-container-pad: 10px">x</div><div id="plain" class="sg-container sg-container--plain">x</div>`);
  const read = (id) => p.locator(`#${id}`).evaluate((e) => { const s = getComputedStyle(e); return { w: e.getBoundingClientRect().width, l: parseFloat(s.paddingLeft), r: parseFloat(s.paddingRight), type: s.containerType, name: s.containerName }; });
  const wide = await read('c');
  check('1200 px is the border box', wide.w === 1200, String(wide.w));
  check('the measured box is sg-container', wide.type === 'inline-size' && wide.name === 'sg-container', JSON.stringify(wide));
  const plain = await read('plain');
  check('queryContainer off: not a size container', plain.type === 'normal', JSON.stringify(plain));
  for (const [vw, pad] of [[1400, 24], [600, 24], [599, 16], [600, 24], [599, 16]]) {
    await p.setViewportSize({ width: vw, height: 900 });
    await pw.quiet(p, { max: 2000 });
    const c = await read('c');
    check(`${vw} px window: ${pad} px padding`, c.l === pad && c.r === pad, JSON.stringify(c));
  }
  const both = async () => [await read('s'), await read('r')];
  const [s0, r0] = await both();
  check('safe area with no inset: the app\'s padding, both directions', [s0.l, s0.r, r0.l, r0.r].every((v) => v === 10), JSON.stringify([s0, r0]));
  /* an inset of 30 px on the left and 4 px on the right, where the browser can be told one (Chromium) */
  if (engine === 'chromium') {
    const cdp = await p.context().newCDPSession(p);
    const ok = await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 30, right: 4, top: 0, bottom: 0 } }).then(() => true, () => false);
    if (ok) {
      await pw.quiet(p, { max: 2000 });
      const [s1, r1] = await both();
      check('an inset of 30 px left: 30 px left, the app\'s 10 px right, in both directions', s1.l === 30 && s1.r === 10 && r1.l === 30 && r1.r === 10, JSON.stringify([s1, r1]));
    } else check('the browser takes a safe-area inset to test with', false, 'Emulation.setSafeAreaInsetsOverride refused');
  }
});

test('the dashboard: its own 480, 640 and 760 px rules on Grid, the sidebar at 901 px', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${Q}#/dashboard`);
  await p.locator('.dash__kpis').waitFor();
  /* the page column's content width, which the docs' rules measure, and what each group shows at it */
  const read = () => p.evaluate(() => {
    const box = document.querySelector('.docs__content'), s = getComputedStyle(box);
    const w = box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
    const tracks = (sel) => getComputedStyle(document.querySelector(sel)).gridTemplateColumns.split(' ').filter(Boolean).map(parseFloat);
    return { w, kpis: tracks('.dash__kpis').length, charts: tracks('.dash__charts'), pair: tracks('.dash__pair').length, sidebar: !!document.querySelector('.docs__sidebar') && getComputedStyle(document.querySelector('.docs__sidebar')).display !== 'none' };
  });
  for (const vw of [500, 512, 520, 560, 640, 700, 760, 820, 899, 900, 901, 902, 1000, 1080, 1100, 1280, 1100, 901, 900, 760, 560]) {
    await p.setViewportSize({ width: vw, height: 900 });
    await pw.quiet(p, { max: 2000 });
    const r = await read();
    const want = { kpis: r.w >= 760 ? 4 : r.w >= 480 ? 2 : 1, charts: r.w >= 760 ? 2 : 1, pair: r.w >= 640 ? 2 : 1 };
    check(`${vw} px window (column ${Math.round(r.w)} px): stats ${want.kpis}, charts ${want.charts}, cards ${want.pair}`, r.kpis === want.kpis && r.charts.length === want.charts && r.pair === want.pair, JSON.stringify(r));
    if (r.charts.length === 2) check(`${vw} px: the charts split 3 : 2`, Math.abs(r.charts[0] / r.charts[1] - 1.5) < 0.01, r.charts.join(' '));
  }
});
