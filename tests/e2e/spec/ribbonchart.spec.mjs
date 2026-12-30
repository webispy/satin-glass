// RibbonChart (#575) laid out: its ribbons meet the rows they join, left to right, right to left and at half size; none
// is drawn over a card; the lanes' names stay at the start; the card in the middle stays there when the detail changes;
// on a narrow chart the names stand above their lanes; a card is reached and chosen with the keyboard; and the scrollbar
// stays at the bottom of the view (#770).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/ribbonchart.spec.mjs
// covers: data
// components: RibbonChart, RibbonHeader, RibbonRow   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, skip, engine, withQ, pw } from '../fixtures.mjs';

const open = async (newPage, demo, w = 1280, q = 'lang=en&rm=1') => {
  const p = await newPage({ viewport: { width: w, height: 1000 } });
  await p.goto(`${pw.GALLERY}/${withQ(q)}#/charts`);
  const box = p.locator(`[data-demo="${demo}"]`); await box.waitFor();
  await box.locator('.sg-ribbonchart__band').first().waitFor({ state: 'attached' });
  await box.evaluate((e) => e.scrollIntoView({ block: 'start' })); await pw.quiet(p);
  return { p, box };
};
const step = async (p, box, name) => { await box.locator('[data-case="ribbon-detail"]').getByText(name, { exact: true }).click(); await pw.quiet(p); };
/* how far each ribbon's upper edge begins and ends from the corner of the row its data names (the demo's ribbons have the
   ids of both ends, "a1 1 2 a2 in"; its rows, theirs as data-case): the largest, px of the page */
const ends = (box) => box.evaluate((e) => [...e.querySelectorAll('.sg-ribbonchart__ribbon')].flatMap((g) => {
  const plot = g.closest('.sg-ribbonchart__plot'), rtl = getComputedStyle(plot).direction === 'rtl';
  const ks = g.dataset.key.split(' '), i = ks.findIndex((x, n) => n && /^[a-z]\d$/.test(x));
  /* its two ends on the page, through the drawing's own box, scale and mirroring (a path's box is not the same in every engine) */
  const svg = g.ownerSVGElement, o = svg.getBoundingClientRect(), kx = o.width / svg.width.baseVal.value, ky = o.height / svg.height.baseVal.value, mirrored = new DOMMatrix(getComputedStyle(svg).transform).a < 0;
  const edge = g.querySelector('.sg-ribbonchart__edge'), at = (l) => { const q = edge.getPointAtLength(l); return { x: mirrored ? o.right - q.x * kx : o.left + q.x * kx, y: o.top + q.y * ky }; };
  return [[ks[0], ks[1], 0], [ks[i], ks[i + 1], edge.getTotalLength()]].flatMap(([item, row, l], n) => {
    const r = plot.querySelector(`[data-case="${item} ${row}"]`), c = r.closest('.sg-ribbonchart__card').getBoundingClientRect(), q = at(l);
    return [Math.abs(q.x - ((n === 0) === !rtl ? c.right : c.left)), Math.abs(q.y - r.getBoundingClientRect().top)];
  });
}));

for (const demo of ['ribbon-chart', 'ribbon-lanes']) test(`${demo}: every ribbon meets its rows, at each detail, mirrored and scaled`, async ({ newPage }) => {
  const { p, box } = await open(newPage, demo), out = {};
  for (const name of ['Full', 'Summary', 'Compact']) { await step(p, box, name); const d = await ends(box); out[name] = [d.length, Math.max(...d).toFixed(1)]; }
  await box.evaluate((e) => { e.dir = 'rtl'; }); await pw.quiet(p); { const d = await ends(box); out.rtl = [d.length, Math.max(...d).toFixed(1)]; }
  await box.evaluate((e) => { e.dir = 'ltr'; e.style.transformOrigin = 'top left'; e.style.transform = 'scale(0.5, 0.8)'; }); await step(p, box, 'Full'); { const d = await ends(box); out.scaled = [d.length, Math.max(...d).toFixed(1)]; }
  check(`${demo}: no end is over 1.5 px from its row and its card's side`, Object.values(out).every(([n, d]) => n >= 36 && d <= 1.5), JSON.stringify(out));
});

test('a ribbon to another lane passes no card, and a badge touches none, nor another badge', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-lanes');
  for (const name of ['Full', 'Summary', 'Compact']) {
    await step(p, box, name);
    const hit = await box.evaluate((e) => {
      const plot = e.querySelector('.sg-ribbonchart__plot'), o = plot.getBoundingClientRect(), cards = [...e.querySelectorAll('.sg-ribbonchart__card')].map((c) => c.getBoundingClientRect());
      const inside = (x, y) => cards.some((r) => x > r.left + 2 && x < r.right - 2 && y > r.top + 2 && y < r.bottom - 2);
      let n = 0; for (const g of e.querySelectorAll('.sg-ribbonchart__edge')) for (let l = 0, L = g.getTotalLength(); l < L; l += 6) { const q = g.getPointAtLength(l); if (inside(o.left + q.x, o.top + q.y)) n++; }
      const all = [...e.querySelectorAll('.sg-ribbonchart__badge')].map((b) => b.getBoundingClientRect()), meet = (b, r) => b.left < r.right && r.left < b.right && b.top < r.bottom && r.top < b.bottom;
      const badges = all.filter((b, i) => cards.some((r) => meet(b, r)) || all.some((r, j) => j > i && meet(b, r))).length;
      return { n, badges };
    });
    check(`${name}: clear of the cards`, hit.n === 0 && hit.badges === 0, JSON.stringify(hit));
  }
});

test('scrolled sideways, the lanes\' names stay at the start, over the cards', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart');
  /* elementsFromPoint sees only what is in the window, and the chart was found out of it on a CI runner, some time after
     open() had scrolled to it (FLAKES.md): the page is still first, then scrolled to the chart in the same turn as the
     point is read, with nothing in between. The reading says where the point and the window were */
  const sc = box.locator('.sg-ribbonchart__scroller').first(), at = async () => {
    await pw.quiet(p);
    return sc.evaluate((e) => {
      const was = Math.round(scrollY), lane = e.querySelector('.sg-ribbonchart__lane');
      e.closest('[data-demo]').scrollIntoView({ block: 'start', behavior: 'instant' });
      const l = lane.getBoundingClientRect(), s = e.getBoundingClientRect(), point = [Math.round(l.left + 4), Math.round(l.top + 60)], hit = document.elementsFromPoint(l.left + 4, l.top + 60);
      return { x: Math.round(l.left - s.left), top: hit.find((x) => x.closest('.sg-ribbonchart__plot'))?.className ?? '', moved: e.querySelector('.sg-ribbonchart__gutter').classList.contains('is-moved'),
        point, hits: hit.length, window: [innerWidth, innerHeight], scrollY: [was, Math.round(scrollY)], page: document.documentElement.scrollHeight };
    });
  };
  const before = await at(); await sc.evaluate((e) => { e.scrollLeft = 160; }); const after = await at();
  check('the names do not move, and get their shadow', before.x === after.x && !before.moved && after.moved && [before, after].every((r) => /gutter|lane/.test(r.top)), JSON.stringify({ before, after }));
});

test('the card in the middle stays there when the detail changes', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart');
  const sc = box.locator('.sg-ribbonchart__scroller').first();
  await sc.locator('[aria-label^="#4"]').evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await sc.evaluate((e) => { const c = e.querySelector('[aria-label^="#4"]').getBoundingClientRect(), s = e.getBoundingClientRect(); e.scrollLeft += (c.left + c.right) / 2 - (s.left + s.right) / 2; }); await pw.quiet(p);
  const off = () => sc.evaluate((e) => { const c = e.querySelector('[aria-label^="#4"]').getBoundingClientRect(), s = e.getBoundingClientRect(); return [Math.round((c.left + c.right) / 2 - (s.left + s.right) / 2), Math.round(c.top)]; });
  /* (pressed by a script: a pointer's press would first scroll the control into view) */
  const full = await off(); await box.locator('[data-case="ribbon-detail"]').getByText('Summary', { exact: true }).evaluate((e) => (e.closest('button, [role="radio"], label') ?? e).click()); await pw.quiet(p); const summary = await off();
  const room = await sc.evaluate((e) => [Math.round(e.scrollLeft), e.scrollWidth - e.clientWidth]);
  check('it is where it was, sideways (unless the chart ends there) and up and down', (Math.abs(summary[0] - full[0]) <= 2 || Math.abs(room[0] - room[1]) <= 1) && Math.abs(summary[1] - full[1]) <= 2, JSON.stringify({ full, summary, room }));
});

test('rows that change places in a card take their ribbons along', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-lanes');
  /* as an app's own state inside a card would: two rows as tall as each other, swapped */
  await box.evaluate((e) => { const a = e.querySelector('[data-case="p1 1"]'), b = e.querySelector('[data-case="p1 2"]'); a.before(b); }); await pw.quiet(p);
  const d = Math.max(...await ends(box));
  /* and by their style alone, with the rows laid out by `order` */
  await box.evaluate((e) => { const c = e.querySelector('[data-case="p1 1"]').parentElement; c.style.display = 'flex'; c.style.flexDirection = 'column'; }); await pw.quiet(p);
  await box.evaluate((e) => { for (const [k, n] of [['p1 2', 2], ['p1 1', 1], ['p1 out', 3]]) e.querySelector(`[data-case="${k}"]`).style.order = n; }); await pw.quiet(p);
  const o = Math.max(...await ends(box)); check('each still ends on its own', d <= 1.5 && o <= 1.5, JSON.stringify({ d, o }));
});

test('a hover measures nothing again', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-lanes');
  await p.evaluate(() => { window.__reads = 0; const f = Element.prototype.getBoundingClientRect; Element.prototype.getBoundingClientRect = function () { if (this.classList.contains('sg-ribbonchart__row')) window.__reads++; return f.call(this); }; });
  for (const n of ['#1', '#2', '#3']) { await box.locator(`[aria-label^="${n}"]`).hover({ position: { x: 20, y: 10 } }); await pw.quiet(p); }
  const r = await box.evaluate((e) => [window.__reads, e.querySelectorAll('.is-lit').length]);
  check('the outline comes, no row is measured', r[0] === 0 && r[1] > 0, JSON.stringify(r));
});

test('narrow: the lanes\' names are above their lanes, and the page does not scroll sideways', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-lanes', 390);
  const r = await box.evaluate((e) => { const seen = [...e.querySelectorAll('.sg-ribbonchart__rule > span')].map((x) => x.getBoundingClientRect()), c = e.querySelector('.sg-ribbonchart__card').getBoundingClientRect(); return { names: seen.filter((x) => x.width > 0).length, above: seen[0].bottom <= c.top + 1, gutter: getComputedStyle(e.querySelector('.sg-ribbonchart__gutter')).visibility, page: document.documentElement.scrollWidth - innerWidth }; });
  check('four names, above', r.names === 4 && r.above && r.gutter === 'hidden' && r.page <= 0, JSON.stringify(r));
});

test('the names\' column takes the width the app sets, the ribbons with it, and a narrow chart leaves it', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-lanes');
  const read = () => box.evaluate((e) => { const plot = e.querySelector('.sg-ribbonchart__plot'), l = plot.getBoundingClientRect(), c = e.querySelector('.sg-ribbonchart__card').getBoundingClientRect(); return { col: Math.round(c.left - l.left), size: [plot.offsetWidth, plot.offsetHeight] }; });
  /* room to spare: the plot keeps its size, and nothing but the column's own tells the chart that its cards have moved */
  await box.locator('.sg-ribbonchart').first().evaluate((e) => { e.style.width = '1200px'; }); await step(p, box, 'Compact');
  const own = await read(); await box.evaluate((e) => { e.style.setProperty('--sg-ribbonchart-lane-width', '160px'); }); await pw.quiet(p);
  const set = await read(), d = await ends(box), off = Math.max(...d);
  check('112 px, then 160 in a plot of the same size, and every ribbon still meets its rows', own.col === 112 && set.col === 160 && `${own.size}` === `${set.size}` && d.length >= 36 && off <= 1.5, JSON.stringify({ own, set, n: d.length, off }));
  await box.locator('.sg-ribbonchart').first().evaluate((e) => { e.style.width = ''; });
  await p.setViewportSize({ width: 390, height: 1000 }); await pw.quiet(p); const narrow = (await read()).col;
  check('14 px in a narrow chart', narrow === 14, JSON.stringify({ narrow }));
});

test('the keyboard reaches a card out of sight, clear of the names, and chooses it', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart');
  const first = box.locator('.sg-ribbonchart__card').first(); await first.focus();
  await p.keyboard.press('ArrowRight'); await pw.quiet(p);
  const r = await box.evaluate((e) => { const a = document.activeElement, c = a.getBoundingClientRect(), sc = a.closest('.sg-ribbonchart__scroller'), s = sc.getBoundingClientRect(), g = sc.querySelector('.sg-ribbonchart__gutter').getBoundingClientRect(); return { name: a.getAttribute('aria-label'), in: c.left >= g.right && c.right <= s.right + 1 }; });
  check('it is in sight', /^#6/.test(r.name) && r.in, JSON.stringify(r));
  await p.keyboard.press('Enter'); await p.evaluate(() => document.activeElement.blur()); await pw.quiet(p);   /* the outline of the choice, not of the focus */
  const lit = await box.evaluate((e) => ({ on: e.querySelector('[aria-label^="#6"]').getAttribute('aria-current'), lit: e.querySelectorAll('.sg-ribbonchart__ribbon.is-lit').length }));
  check('chosen, its ribbons have their edge', lit.on === 'true' && lit.lit === 2, JSON.stringify(lit));
});

test('forced colours: every ribbon has its outline', async ({ newPage }) => {
  if (engine === 'webkit') skip('the outlines', 'WebKit has no forced colours');
  const { p, box } = await open(newPage, 'ribbon-lanes');
  await p.emulateMedia({ forcedColors: 'active' }); await pw.quiet(p);
  const r = await box.evaluate((e) => [...e.querySelectorAll('.sg-ribbonchart__edge')].map((g) => { const c = getComputedStyle(g); return `${c.opacity} ${c.stroke}`; }));
  check('drawn, in one colour of the system\'s', r.length > 0 && new Set(r).size === 1 && r[0].startsWith('1 rgb'), JSON.stringify([...new Set(r)]));
});

/* the first chart, taller than the view: its scrollbar's strip and the view's bottom */
const strip = (box) => box.evaluate((e) => {
  const f = e.querySelector('.sg-ribbonchart'), s = f.querySelector('.sg-ribbonchart__scroller'), b = f.querySelector('.sg-ribbonchart__bar'); if (!b) return null;
  const c = s.getBoundingClientRect(), r = b.getBoundingClientRect();
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), chart: Math.round(c.bottom), view: innerHeight, at: [Math.round(s.scrollLeft), Math.round(b.scrollLeft)], room: [s.scrollWidth - s.clientWidth, b.scrollWidth - b.clientWidth], own: getComputedStyle(s).scrollbarWidth };
});
test('the scrollbar stays at the bottom of the view, then at the end of the chart', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart');
  await p.setViewportSize({ width: 1280, height: 600 }); const fig = box.locator('.sg-ribbonchart').first();
  await fig.evaluate((e) => e.scrollIntoView({ block: 'start' })); await pw.quiet(p); const over = await strip(box);
  check('at the bottom of the view, over the chart', over.bottom === over.view && over.chart > over.view, JSON.stringify(over));
  check('the only one, and it scrolls as far as the chart', over.own === 'none' && Math.abs(over.room[0] - over.room[1]) <= 1 && over.room[0] > 0, JSON.stringify(over));
  await fig.evaluate((e) => { e.style.setProperty('--sg-ribbonchart-bottom-inset', '64px'); }); await pw.quiet(p); const up = await strip(box);
  check('above a bar of the app\'s own', up.bottom === up.view - 64, JSON.stringify(up));
  await fig.evaluate((e) => { e.style.removeProperty('--sg-ribbonchart-bottom-inset'); e.scrollIntoView({ block: 'end' }); scrollBy(0, 60); }); await pw.quiet(p); const end = await strip(box);
  check('at the end of the chart once that is in view', Math.abs(end.top - end.chart) <= 1 && end.bottom < end.view, JSON.stringify(end));
});
test('the scrollbar and the chart scroll together, mirrored too', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart'), out = [];
  for (const dir of ['ltr', 'rtl']) {
    const k = dir === 'rtl' ? -1 : 1; await box.evaluate((e, d) => { e.dir = d; }, dir); await pw.quiet(p);
    for (const [who, x] of [['scroller', 240], ['bar', 90], ['bar', 410], ['scroller', 0]]) { await box.locator(`.sg-ribbonchart__${who}`).first().evaluate((e, v) => { e.scrollLeft = v; }, x * k); await pw.quiet(p); out.push([x * k, ...(await strip(box)).at]); }
  }
  check('both are where one was sent', out.every(([x, a, b]) => Math.abs(a - x) <= 1 && Math.abs(b - x) <= 1), JSON.stringify(out));
  /* turned back while a smooth scroll is on its way: neither pulls the other back */
  await box.evaluate((e) => { e.dir = 'ltr'; }); await pw.quiet(p);
  const s = box.locator('.sg-ribbonchart__scroller').first(); await s.evaluate((e) => new Promise((r) => { e.scrollTo({ left: 500, behavior: 'smooth' }); setTimeout(() => { e.scrollTo({ left: 60, behavior: 'smooth' }); setTimeout(r, 1200); }, 120); })); await pw.quiet(p);
  const back = (await strip(box)).at; check('a scroll turned back ends where it was sent', Math.abs(back[0] - 60) <= 1 && Math.abs(back[1] - 60) <= 1, JSON.stringify(back));
});
test('a card reached with the keyboard is clear of the scrollbar, which takes no focus', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart'); await p.setViewportSize({ width: 1280, height: 600 });
  await box.locator('.sg-ribbonchart__card').first().focus(); const gaps = [];
  for (let i = 0; i < 2; i++) { await p.keyboard.press('ArrowDown'); await pw.quiet(p); gaps.push(await box.evaluate((e) => [document.activeElement.getAttribute('aria-label').slice(0, 2), Math.round(e.querySelector('.sg-ribbonchart__bar').getBoundingClientRect().top - document.activeElement.getBoundingClientRect().bottom)])); }
  check('its lower edge is above it', gaps.map((g) => g[0]).join() === '#2,#3' && gaps.every((g) => g[1] >= 2), JSON.stringify(gaps));
  const b = await box.locator('.sg-ribbonchart__bar').first().boundingBox(); await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await pw.quiet(p);
  check('a press on it leaves the focus on the card', await p.evaluate(() => document.activeElement.getAttribute('aria-label')?.startsWith('#3') === true));
});
test('a chart that fits has no scrollbar, and gets one when it no longer does', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'ribbon-chart'); const n = () => box.locator('.sg-ribbonchart').first().locator('.sg-ribbonchart__bar').count();
  const w = (x) => box.locator('.sg-ribbonchart').first().evaluate((e, v) => { e.style.width = v; }, x);
  const a = await n(); await w('2600px'); await pw.quiet(p); const b = await n(); await w(''); await pw.quiet(p); const c = await n();
  check('one, none, one', a === 1 && b === 0 && c === 1, JSON.stringify([a, b, c]));
});
