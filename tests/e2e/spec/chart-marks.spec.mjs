/* Where a chart's lines take patterns (#920): an automatic one in high contrast, forced colours and print only, one the
   app asked for everywhere; and the legend shows a square or the line, whichever the chart draws by. */
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/chart-marks.spec.mjs
// covers: data
// components: LineChart, ScatterChart   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, skip, pw, pins, withQ, THEME, MOTION } from '../fixtures.mjs';

const read = (p, demo) => p.evaluate((demo) => {
  const d = document.querySelector(`[data-demo="${demo}"]`), dash = (e) => { const v = getComputedStyle(e).strokeDasharray; return v === 'none' ? '' : v.replace(/px|,/g, ''); };
  const seen = (e) => !!e && getComputedStyle(e).display !== 'none';
  const row = (k) => ({ square: seen(k.querySelector('.sg-chart__swatch')), line: seen(k.querySelector('.sg-chart__sample')), dash: dash(k.querySelector('.sg-chart__sample-line')) });
  return { lines: [...d.querySelectorAll('.sg-chart__line')].map(dash), keys: [...d.querySelectorAll('.sg-chart__key')].map(row), tip: [...d.querySelectorAll('.sg-chart__tip-row')].map(row) };
}, demo);
const go = async (p, route, own = '', drop = []) => { await p.goto(`${pw.GALLERY}/${withQ(own, drop)}#/${route}`); await pw.until(p, () => !!document.querySelector('.docs__page:not(:empty)'), null, { max: 10000 }); };
/* both charts drawn, and at rest: a solid line draws in by a dash of its own, taken off at the end */
const LINES = "[data-demo^='line'] .sg-chart__line";
const mounted = (p) => pw.until(p, (sel) => document.querySelectorAll(sel).length === 4, LINES, { max: 10000 });
const ready = async (p) => (await mounted(p)) && pw.until(p, (sel) => [...document.querySelectorAll(sel)].every((e) => !e.hasAttribute('pathLength') && !e.getAnimations().length), LINES, { max: 5000 });

for (const [name, query, media, patterned] of [
  ['light', 'mode=light', {}, false], ['dark', 'mode=dark', {}, false], ['high contrast', 'mode=light&hc=1', {}, true], ['dark high contrast', 'mode=dark&hc=1', {}, true],
  ['forced colours', 'mode=light', { forcedColors: 'active' }, true], ['print', 'mode=light', { media: 'print' }, true],
]) test(`lines: ${name}`, pins(...THEME), async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.emulateMedia(media);
  if (media.forcedColors && !(await p.evaluate(() => matchMedia('(forced-colors: active)').matches))) return skip(name, 'this engine does not emulate forced colours');
  await p.goto(`${pw.GALLERY}/${withQ(query, THEME)}#/charts`);
  check(`${name}: the charts are drawn`, await ready(p));
  await p.locator('[data-demo="line"] .sg-chart__plot').focus();
  await p.keyboard.press('Home');
  await p.locator('[data-demo="line"] .sg-chart__tip-row').first().waitFor({ state: 'attached' });
  const auto = await read(p, 'line'), own = await read(p, 'line-pattern');
  check(`${name}: the automatic lines are ${patterned ? 'solid and dashed' : 'solid'}`, auto.lines[0] === '' && (patterned ? /^12 6$/.test(auto.lines[1]) : auto.lines[1] === ''), JSON.stringify(auto.lines));
  check(`${name}: the legend shows ${patterned ? 'the lines' : 'squares'}`, auto.keys.length === 2 && auto.keys.every((k) => k.line === patterned && k.square === !patterned) && (!patterned || auto.keys[1].dash === auto.lines[1]), JSON.stringify(auto.keys));
  check(`${name}: and the tooltip the same`, JSON.stringify(auto.tip) === JSON.stringify(auto.keys), JSON.stringify(auto.tip));
  check(`${name}: a dashed line the app asked for is dashed, in the legend too`, own.lines[0] === '' && /^12 6$/.test(own.lines[1]) && own.keys.every((k) => k.line && !k.square) && own.keys[1].dash === own.lines[1], JSON.stringify(own));
});

test('the lines come in, and are left as they are drawn', pins(...THEME, ...MOTION), async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'overview', 'mode=light', [...THEME, ...MOTION]);
  await p.evaluate(() => {
    window.__in = { solid: 0, pattern: 0 };
    const f = () => {
      const l = document.querySelectorAll('[data-demo="line-pattern"] .sg-chart__line');
      if (l.length === 2) { if (l[0].getAttribute('pathLength') === '1' && parseFloat(getComputedStyle(l[0]).strokeDashoffset) > 0.05) window.__in.solid++; if (+/([\d.]+)%/.exec(getComputedStyle(l[1].parentElement).clipPath)?.[1] > 5) window.__in.pattern++; }
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  await p.evaluate(() => { location.hash = '#/charts'; });
  check('both charts are drawn', await mounted(p));
  const rest = await pw.until(p, () => [...document.querySelectorAll('[data-demo="line-pattern"] .sg-chart__line')].every((e) => !e.hasAttribute('pathLength') && getComputedStyle(e.parentElement).clipPath === 'none' && !e.getAnimations().length), null, { max: 5000 });
  const seen = await p.evaluate(() => window.__in);
  check('the solid line is drawn from its start, the dashed one uncovered from its start', seen.solid > 2 && seen.pattern > 2, JSON.stringify(seen));
  check('at rest nothing of it is left on either', rest);
});

/* held in the middle of its entrance, with the line made flat: its box has no height, and what shows of it must still be
   its first part. Read from the pixels. Then printed: the entrance gives way to the pattern at once */
test('a flat line shows as it comes in, and printing ends the entrance', pins(...THEME, ...MOTION), async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'overview', 'mode=light', [...THEME, ...MOTION]);
  await p.evaluate(() => {
    const f = () => {
      const g = document.querySelectorAll('[data-demo="line-pattern"] .sg-chart__stroke'), a = [g[1]?.getAnimations()[0], g[0]?.firstElementChild.getAnimations()[0]];
      if (!a[0] || !a[1]) return requestAnimationFrame(f);
      for (const x of a) { x.pause(); x.effect.updateTiming({ easing: 'linear', delay: 0 }); x.currentTime = x.effect.getComputedTiming().duration / 2; }
      window.__held = true;
    };
    requestAnimationFrame(f);
  });
  await p.evaluate(() => { location.hash = '#/charts'; });
  check('the entrance is held', await pw.until(p, () => window.__held, null, { max: 10000 }));
  const plot = p.locator('[data-demo="line-pattern"] .sg-chart__plot');
  await plot.scrollIntoViewIfNeeded();
  await plot.evaluate((e) => { const l = e.querySelectorAll('.sg-chart__stroke')[1].firstElementChild; l.setAttribute('d', 'M100,60.5H500'); });
  const at = await plot.boundingBox();
  const ink = async (x) => p.evaluate(async (src) => {
    const i = new Image(); i.src = `data:image/png;base64,${src}`; await i.decode();
    const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < d.length; k += 4) if (d[k] < 90 && d[k + 1] < 140) n++;
    return n;
  }, (await p.screenshot({ clip: { x: at.x + x, y: at.y + 56, width: 120, height: 9 } })).toString('base64'));
  const first = await ink(130), last = await ink(360);
  check('half way in, a flat dashed line shows in its first half and not in its second', first > 60 && last === 0, JSON.stringify({ first, last }));
  const auto = await p.evaluate(() => { dispatchEvent(new Event('beforeprint')); return [...document.querySelectorAll('[data-demo="line-pattern"] .sg-chart__line')].map((e) => [e.hasAttribute('pathLength'), getComputedStyle(e).strokeDasharray]); });
  check('printing ends the drawing in of a solid line', !auto[0][0] && auto[0][1] === 'none', JSON.stringify(auto));
  await p.emulateMedia({ media: 'print' });
  const printed = await p.evaluate(() => { const g = document.querySelectorAll('[data-demo="line-pattern"] .sg-chart__stroke')[1]; return { running: g.getAnimations().length, clip: getComputedStyle(g).clipPath }; });
  check('and a dashed one prints whole while it still comes in', printed.running === 1 && printed.clip === 'none', JSON.stringify(printed));
});

test('points: a shape for each group, in the plot and the legend', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'charts');
  await pw.until(p, () => document.querySelectorAll('[data-demo="scatter"] .sg-scatter__point').length > 5, null, { max: 10000 });
  const r = await p.evaluate(() => {
    const d = document.querySelector('[data-demo="scatter"]'), /* its corners from the middle of its box, in the same size: a square is not a diamond, nor a triangle one upside down */
      kind = (e) => { if (e.tagName === 'circle') return 'circle'; const b = e.getBBox(), at = (v, o, s) => Math.round(((v - o) / s - 0.5) * 4); return [...e.getAttribute('d').matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => `${at(+m[1], b.x, b.width)},${at(+m[2], b.y, b.height)}`).join(' '); };
    const by = {};
    for (const e of d.querySelectorAll('.sg-scatter__point')) (by[getComputedStyle(e).getPropertyValue('--_c')] ??= new Set()).add(kind(e));
    return { groups: Object.values(by).map((s) => [...s]), keys: [...d.querySelectorAll('.sg-chart__point')].map((e) => e.firstElementChild.outerHTML) };
  });
  check('one shape within a group, and another in each', r.groups.length > 1 && r.groups.every((g) => g.length === 1) && new Set(r.groups.map((g) => g[0])).size === r.groups.length, JSON.stringify(r.groups));
  check('the legend\'s shapes differ', r.keys.length > 1 && new Set(r.keys).size === r.keys.length, JSON.stringify(r.keys));
  /* once the names stand by their points. By the shapes alone (getBBox): Firefox counts the strokes in an element's
     client box, the halo of a name among them */
  await pw.quiet(p, { root: '[data-demo="scatter"]', max: 5000 });
  const gaps = await p.evaluate(() => {
    const d = document.querySelector('[data-demo="scatter"]'), to = (e) => { const r = e.getBBox(); return [r.x, r.x + r.width, r.y + r.height / 2]; };
    const names = [...d.querySelectorAll('.sg-scatter__label')].map(to);
    return [...d.querySelectorAll('.sg-scatter__point[data-picked]')].map(to).map(([l, r, y]) => Math.min(...names.filter((n) => Math.abs(n[2] - y) < 12).map((n) => Math.max(n[0] - r, l - n[1]))));
  });
  check('a picked point leaves a gap to its name', gaps.length > 0 && gaps.every((g) => Number.isFinite(g) && g >= 1), JSON.stringify(gaps));
});
