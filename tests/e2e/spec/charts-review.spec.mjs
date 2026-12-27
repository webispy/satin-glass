// What the charts' fixes of #733 need a browser's layout for: a pointer over a chart an ancestor draws smaller picks what is
// under it (R-345); on a right-to-left page the axis labels stay in their gutter and the first and last inside the plot
// (R-378); and a TransitionGraph node scrolled away hands the focus ring back to its plot (R-361).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/charts-review.spec.mjs
// covers: data
// components: LineChart, BarChart, ScatterChart, TransitionGraph   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, withQ, pw } from '../fixtures.mjs';

const open = async (newPage, demo, w = 1280) => {
  const p = await newPage({ viewport: { width: w, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=en&rm=1')}#/charts`);
  const box = p.locator(`[data-demo="${demo}"] .sg-chart__plot, [data-demo="${demo}"] .sg-transitiongraph__plot`).first();
  await box.waitFor();
  await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pw.quiet(p);
  return { p, box };
};

for (const demo of ['line', 'bar']) test(`${demo}: drawn at half its size, the last category is under a pointer at its end`, async ({ newPage }) => {
  const { p, box } = await open(newPage, demo);
  await box.evaluate((e) => { const f = e.closest('figure'); f.style.transformOrigin = 'top left'; f.style.transform = 'scale(0.5)'; }); await pw.quiet(p);
  const last = await box.evaluate((e) => [...e.querySelectorAll('text[data-xl]')].sort((a, z) => a.dataset.xl - z.dataset.xl).at(-1).textContent);
  const r = await box.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.move(r.x + r.width - 8, r.y + r.height / 2);
  const tip = await pw.until(p, (d) => document.querySelector(`[data-demo="${d}"] .sg-chart__tip`)?.textContent || null, demo, { max: 3000 });
  const said = await box.evaluate((e) => e.querySelector('.sg-chart__tip')?.textContent ?? '');
  check(`${demo}: the tooltip is the last category's`, !!tip && said.includes(last), JSON.stringify({ last, said }));
});

for (const demo of ['line', 'bar', 'scatter']) test(`${demo}: on a right-to-left page the labels keep to their gutter`, async ({ newPage }) => {
  const { p, box } = await open(newPage, demo);
  const look = () => box.evaluate((e) => {
    const svg = e.querySelector('svg'), s = svg.getBoundingClientRect(), left = Math.min(...[...svg.querySelectorAll('line.sg-chart__grid')].map((l) => l.getBoundingClientRect().left)) - s.left;
    const ends = [...svg.querySelectorAll('text.sg-chart__tick[text-anchor="end"]:not([data-xl])')].map((t) => t.getBoundingClientRect().right - s.left);
    const xs = [...svg.querySelectorAll('text[data-xl]')].filter((t) => t.getBoundingClientRect().width).map((t) => t.getBoundingClientRect());
    return { left: Math.round(left), ends: ends.map(Math.round), lo: xs.length ? Math.round(Math.min(...xs.map((r) => r.left)) - s.left) : 0, over: xs.length ? Math.round(Math.max(...xs.map((r) => r.right)) - s.right) : 0 };
  });
  const ltr = await look();
  await box.evaluate((e) => { e.closest('[data-demo]').dir = 'rtl'; }); await pw.quiet(p);
  const rtl = await look();
  check(`${demo}: the value labels end before the plot, where they do left to right`, rtl.ends.length > 1 && rtl.ends.every((x) => x < rtl.left) && rtl.ends.join() === ltr.ends.join(), JSON.stringify({ ltr, rtl }));
  check(`${demo}: the first and last category stay where they were`, rtl.lo === ltr.lo && rtl.over === ltr.over, JSON.stringify({ ltr, rtl }));
});

test('transition graph: the node read is scrolled out of sight: the plot has the ring again', async ({ newPage }) => {
  const { p, box: plot } = await open(newPage, 'transition-graph', 390);
  const choose = p.locator('[data-demo="transition-graph"] input[data-case="tg-selectable"], [data-demo="transition-graph"] [data-case="tg-selectable"] input').first();
  if (await choose.isChecked()) await choose.uncheck({ force: true });   /* a graph that is read, not chosen from */
  await plot.evaluate((e) => { e.parentElement.style.maxWidth = '120px'; }); await pw.quiet(p);
  /* from the keyboard, as a ring is for one */
  const tab = p.context().browser().browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab';
  await choose.focus();
  /* (Firefox stops on the box that scrolls first) */
  for (let i = 0; i < 3 && !await plot.evaluate((e) => e === document.activeElement); i++) await p.keyboard.press(tab);
  await p.keyboard.press('Home'); await pw.quiet(p);
  const ring = () => plot.evaluate((e) => ({ node: !!e.querySelector('.is-active'), plot: getComputedStyle(e).outlineStyle }));
  const read = await ring();
  await plot.evaluate((e) => { const s = e.parentElement; s.scrollLeft = s.scrollLeft > 60 ? 0 : s.scrollWidth; }); await pw.quiet(p);
  const away = { ...await ring(), out: await plot.evaluate((e) => { const s = e.parentElement.getBoundingClientRect(), r = e.querySelector('.sg-transitiongraph__node').getBoundingClientRect(); return [s.left, s.right, r.left, r.right].map(Math.round); }) };
  check('a node is read, then the plot itself is ringed', read.node && read.plot === 'none' && !away.node && away.plot === 'solid', JSON.stringify({ read, away }));
});
