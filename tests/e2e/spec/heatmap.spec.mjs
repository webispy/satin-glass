// Heatmap (#34) on the docs "Charts and measures" page ("히트맵"): in every theme each cell's value is written in an
// ink of at least 4.5:1 on its fill (7:1 in high contrast), and a gap shows its dash; the arrow keys read the cells
// (from no cell: → the first, ← the last), the live region speaks each, the tooltip shows it and the active cell's
// ring sits inside its box; values are written exactly in the columns whose every value fits its cells less 4 px a
// side, measured at 1280 and 390 px; at 390 px the hour view scrolls sideways, its row names stay at the start,
// and End brings the last cell into view clear of them; scrolled out by hand, the plot's own ring comes back and
// the tooltip hides, and after narrowing the tooltip follows the cell; a long row name keeps its column to 30%;
// hover details stay inside the chart, can be rested on and go with Escape from anywhere; a stationary tap shows a
// cell and a second hides it; in forced colours every cell has a border and its value.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/heatmap.spec.mjs
// components: Heatmap   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: data, css, tokens
//
// Playwright Test (#60): each block is a test on a page of its own; it reads after the page is still (pw.quiet).
import { test, check, pw, hook, L, withQ } from '../fixtures.mjs';

const DEMO = '[data-demo="heatmap"]';
const open = async (newPage, width, own = '') => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(own)}#/charts`);
  await p.locator(`${DEMO} .sg-heatmap__cell`).first().waitFor();
  await pw.quiet(p, { max: 3000 });
  return p;
};
const view = async (p, name) => {
  await hook(p.locator(DEMO), 'radiogroup', 'heatmap-view').getByRole('radio', { name, exact: true }).click();
  await p.locator(`${DEMO} .sg-heatmap__cell`).first().waitFor();
  await pw.quiet(p, { max: 2000 });
};
const VIEWS = { days: L('By weekday', '요일별'), hours: L('By hour', '시간대별'), change: L('Weekly change', '주간 변화'), products: L('By product', '상품별') };

/* WCAG contrast of each cell's text on its fill, from the computed colours */
const inks = (p) => p.locator(`${DEMO} .sg-heatmap`).evaluate((root) => {
  const rgb = (s) => s.match(/[\d.]+/g).slice(0, 3).map(Number);
  const lum = (c) => { const [r, g, b] = rgb(c).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const cells = [...root.querySelectorAll('.sg-heatmap__cell:not([data-gap])')];
  return { least: Math.min(...cells.map((c) => { const cs = getComputedStyle(c); return cr(cs.color, cs.backgroundColor); })), gaps: [...root.querySelectorAll('.sg-heatmap__cell[data-gap]')].map((c) => c.textContent) };
});

test('every class writes its value at 4.5:1 (7:1 in high contrast), in all four themes', async ({ newPage }) => {
  for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
    const p = await open(newPage, 1280, q);
    const need = q.includes('hc') ? 7 : 4.5;
    for (const v of ['days', 'change']) {
      await view(p, VIEWS[v]);
      const r = await inks(p);
      check(`${q} ${v}: least ink contrast ≥ ${need}`, r.least >= need, r.least.toFixed(2));
      if (v === 'change') check(`${q}: the gap shows a dash`, r.gaps.length === 1 && r.gaps[0] === '—', r.gaps);
    }
    await p.close();
  }
});

test('the keys read the cells; the live region and the tooltip follow; the ring sits inside the cell', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  await view(p, VIEWS.change);
  const demo = p.locator(DEMO), plot = demo.getByRole('img', { name: L('Revenue change by week', '주별 매출 변화') });
  await plot.focus();
  await p.keyboard.press('ArrowLeft');
  const live = () => demo.locator('[aria-live]').textContent();
  const last = await live();
  check('← from no cell: the last cell', last === L('Digital, Week 6: −5.0%', '디지털, 6주차: −5.0%'), last);
  await p.keyboard.press('Home');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowUp');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  const gap = await live();
  check('a gap reads "No value"', gap === L('Kitchen, Week 5: No value', '주방, 5주차: 값 없음'), gap);
  const g = await demo.evaluate((d) => {
    const cell = d.querySelector('.sg-heatmap__cell[data-active]'), tip = d.querySelector('.sg-heatmap__tip');
    const c = cell.getBoundingClientRect(), t = tip?.getBoundingClientRect();
    return { shadow: getComputedStyle(cell).boxShadow, tip: tip?.textContent, tipBeside: t ? t.bottom <= c.top + 1 || t.top >= c.bottom - 1 : false, row: d.querySelector('.sg-heatmap__row[data-on]')?.textContent, col: d.querySelector('.sg-heatmap__col[data-on]')?.textContent, plotRing: getComputedStyle(d.querySelector('.sg-heatmap__plot')).outlineStyle };
  });
  /* the ring (2 px of the focus colour) and the card band inside it (to 4 px) */
  check('the active cell has the inset ring and band', /0px 0px 0px 2px inset/.test(g.shadow) && /0px 0px 0px 4px inset/.test(g.shadow), g.shadow);
  check('the plot drops its own ring while a cell is active', g.plotRing === 'none', g.plotRing);
  check('the tooltip names the cell and sits beside it', g.tip === L('KitchenWeek 5No value', '주방5주차값 없음') && g.tipBeside, g);
  check('its row and column names are marked', g.row === L('Kitchen', '주방') && g.col === L('Week 5', '5주차'), g);
  await p.keyboard.press('Escape');
  check('Escape clears', (await demo.locator('.sg-heatmap__cell[data-active]').count()) === 0);
  await p.close();
});

/* each column: whether its values are written, and whether every one fits its cell less 4 px a side */
const fits = (p) => p.locator(`${DEMO} .sg-heatmap`).evaluate((root) => {
  const cells = [...root.querySelectorAll('.sg-heatmap__cell[data-c]')];
  const cols = new Map();
  for (const c of cells) {
    const j = c.dataset.c, v = c.querySelector('.sg-heatmap__value');
    if (!v) continue;
    const range = document.createRange(); range.selectNodeContents(v);
    const textW = range.getBoundingClientRect().width, room = c.getBoundingClientRect().width - 8;
    const shown = !c.hasAttribute('data-bare') && getComputedStyle(v).visibility === 'visible';
    const o = cols.get(j) ?? { shown, same: true, fit: true };
    o.same &&= o.shown === shown;
    o.fit &&= textW <= room + 0.5;
    cols.set(j, o);
  }
  return [...cols.values()];
});

test('values are written exactly where every value of the column fits', async ({ newPage }) => {
  for (const w of [1280, 390]) {
    const p = await open(newPage, w);
    for (const v of ['days', 'hours', 'products']) {
      await view(p, VIEWS[v]);
      const cols = await fits(p);
      const wrong = cols.filter((c) => !c.same || c.shown !== c.fit);
      check(`${w} px ${v}: a column all written or all bare, written iff it fits (${cols.filter((c) => c.shown).length}/${cols.length} shown)`, wrong.length === 0, wrong);
    }
    await p.close();
  }
});

test('390 px: the hour view scrolls under sticky row names, and End brings the last cell clear of them', async ({ newPage }) => {
  const p = await open(newPage, 390);
  await view(p, VIEWS.hours);
  const demo = p.locator(DEMO), plot = demo.locator('.sg-heatmap__plot');
  const m0 = await plot.evaluate((e) => ({ sw: e.scrollWidth, cw: e.clientWidth, min: Math.min(...[...e.querySelectorAll('.sg-heatmap__cell')].map((c) => c.getBoundingClientRect().width)) }));
  check('the plot scrolls sideways; no column below 24 px', m0.sw > m0.cw + 50 && m0.min >= 23.5, m0);
  await plot.focus();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('End');
  await pw.quiet(p, { max: 1000 });
  const m = await plot.evaluate((e) => {
    const pr = e.getBoundingClientRect(), row = e.querySelector('.sg-heatmap__row').getBoundingClientRect(), cell = e.querySelector('.sg-heatmap__cell[data-active]').getBoundingClientRect();
    return { scrolled: e.scrollLeft, rowLeft: row.left - pr.left, cellLeft: cell.left, cellRight: cell.right, labelRight: row.right, plotRight: pr.right };
  });
  check('scrolled to the end', m.scrolled > 0, m);
  check('the row names stay at the start', Math.abs(m.rowLeft) < 1, m);
  check('the last cell is in view, clear of the names', m.cellLeft >= m.labelRight - 0.5 && m.cellRight <= m.plotRight + 0.5, m);
  await p.keyboard.press('Home');
  const back = await plot.evaluate((e) => { const c = e.querySelector('.sg-heatmap__cell[data-active]').getBoundingClientRect(), r = e.querySelector('.sg-heatmap__row').getBoundingClientRect(); return { left: c.left, label: r.right }; });
  check('Home brings the first cell back clear of the names', back.left >= back.label - 0.5, back);
  await p.close();
});

test('hover details: reachable, inside the chart, put away by Escape with the focus elsewhere', async ({ newPage }) => {
  const p = await open(newPage, 390);
  await view(p, VIEWS.days);
  const demo = p.locator(DEMO);
  /* the last cell of the second row: near the chart's end, where an unclamped tooltip would spill */
  const cell = demo.locator('.sg-heatmap__cell[data-r="1"]').last();
  const b = await cell.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const tip = demo.locator('.sg-heatmap__tip');
  await tip.waitFor();
  const g = await demo.evaluate((d) => { const f = d.querySelector('.sg-heatmap__frame').getBoundingClientRect(), t = d.querySelector('.sg-heatmap__tip').getBoundingClientRect(); return { fl: f.left, fr: f.right, tl: t.left, tr: t.right, ty: t.top, tb: t.bottom }; });
  check('the tooltip stays inside the chart', g.tl >= g.fl - 0.5 && g.tr <= g.fr + 0.5, g);
  /* up across the gap and onto the tooltip, in small steps */
  const above = g.tb <= b.y + 1;
  await p.mouse.move(b.x + b.width / 2, above ? (g.ty + g.tb) / 2 : (g.ty + g.tb) / 2, { steps: 12 });
  check('the tooltip stays while the pointer rests on it', await tip.isVisible() && (await demo.locator('.sg-heatmap__cell[data-active]').count()) === 1);
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 4 });
  await p.locator('body').evaluate((e) => (document.activeElement)?.blur?.());
  await p.keyboard.press('Escape');
  check('Escape with the focus elsewhere puts it away', (await demo.locator('.sg-heatmap__tip').count()) === 0);
  await p.mouse.move(b.x + b.width / 2 + 2, b.y + b.height / 2);
  check('and it stays away on the same cell', (await demo.locator('.sg-heatmap__tip').count()) === 0);
  await p.close();
});

test('a stationary tap shows a cell, a second tap hides it', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 390, height: 900 }, hasTouch: true, isMobile: true });
  await p.goto(`${pw.GALLERY}/${withQ()}#/charts`);
  await p.locator(`${DEMO} .sg-heatmap__cell`).first().waitFor();
  await pw.quiet(p, { max: 3000 });
  const cell = p.locator(`${DEMO} .sg-heatmap__cell`).nth(2);
  await cell.scrollIntoViewIfNeeded();
  const b = await cell.boundingBox();
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  check('the first tap shows it', (await p.locator(`${DEMO} .sg-heatmap__cell[data-active]`).count()) === 1 && await p.locator(`${DEMO} .sg-heatmap__tip`).isVisible());
  await p.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  check('the second tap hides it', (await p.locator(`${DEMO} .sg-heatmap__cell[data-active]`).count()) === 0);
  await p.close();
});

test('390 px: focus stays visible when the active cell is scrolled away by hand or the chart narrows; long names keep to 30%', async ({ newPage }) => {
  const p = await open(newPage, 390);
  await view(p, VIEWS.hours);
  const demo = p.locator(DEMO), plot = demo.locator('.sg-heatmap__plot');
  await plot.focus();
  await p.keyboard.press('ArrowRight');
  await plot.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
  await pw.quiet(p, { max: 1000 });
  const s = await demo.evaluate((d) => ({ ring: getComputedStyle(d.querySelector('.sg-heatmap__plot')).outlineStyle, tip: d.querySelector('.sg-heatmap__tip')?.hidden }));
  check('scrolled out by hand: the plot ring is back and the tooltip hides', s.ring !== 'none' && s.tip === true, JSON.stringify(s));
  await p.keyboard.press('ArrowRight');
  await pw.quiet(p, { max: 1000 });
  const back = await demo.evaluate((d) => ({ ring: getComputedStyle(d.querySelector('.sg-heatmap__plot')).outlineStyle, tip: d.querySelector('.sg-heatmap__tip')?.hidden }));
  check('the next key brings the cell back, with its tooltip', back.ring === 'none' && back.tip === false, back);
  /* the chart narrows with the cell active: the tooltip follows it */
  await p.keyboard.press('End');
  await p.setViewportSize({ width: 340, height: 900 });
  await pw.quiet(p, { max: 1500 });
  const r = await demo.evaluate((d) => { const c = d.querySelector('.sg-heatmap__cell[data-active]').getBoundingClientRect(), t = d.querySelector('.sg-heatmap__tip').getBoundingClientRect(), pl = d.querySelector('.sg-heatmap__plot').getBoundingClientRect(); return { cell: [c.left, c.right, c.top, c.bottom].map(Math.round), tip: [t.left, t.right, t.top, t.bottom].map(Math.round), plot: [pl.left, pl.right].map(Math.round), inView: c.right <= pl.right + 0.5, beside: (t.bottom <= c.top + 1 || t.top >= c.bottom - 1) && t.left <= c.right && t.right >= c.left }; });
  check('after narrowing: the cell in view and the tooltip beside it', r.inView && r.beside, JSON.stringify(r));
  await p.setViewportSize({ width: 390, height: 900 });
  await pw.quiet(p, { max: 1000 });
  /* a very long row name: its column stays at 30% of the plot's visible width */
  const w = await plot.evaluate(async (e) => {
    e.querySelector('.sg-heatmap__row > span').textContent = 'A very long row name that would not fit in any narrow chart at all';
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    return { label: e.querySelector('.sg-heatmap__corner').getBoundingClientRect().width, plot: e.clientWidth };
  });
  check('a long name keeps the names column to 30% of the plot', w.label <= w.plot * 0.3 + 3, w);   /* its box reaches 2 px into the gap */
  await p.close();
});

test('forced colours: every cell has a border and its value', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 390, height: 900 }, forcedColors: 'active' });
  await p.goto(`${pw.GALLERY}/${withQ()}#/charts`);
  await p.locator(`${DEMO} .sg-heatmap__cell`).first().waitFor();
  await pw.quiet(p, { max: 3000 });
  await view(p, VIEWS.hours);
  const r = await p.locator(`${DEMO} .sg-heatmap`).evaluate((root) => {
    const cells = [...root.querySelectorAll('.sg-heatmap__cell')];
    return { borders: cells.filter((c) => parseFloat(getComputedStyle(c).borderTopWidth) >= 1).length, hidden: cells.filter((c) => { const v = c.querySelector('.sg-heatmap__value'); return v && getComputedStyle(v).visibility === 'hidden'; }).length, n: cells.length };
  });
  check('every cell has a border', r.borders === r.n, r);
  check('no value is hidden', r.hidden === 0, r);
  await p.close();
});
