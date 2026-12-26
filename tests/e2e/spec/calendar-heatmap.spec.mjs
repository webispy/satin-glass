// CalendarHeatmap (#591) on the docs "Charts and measures" page: a day is a square of 12 to 16 px, the whole range
// showing where it fits and 16 px with a sideways scroll where it does not, from 1,280 down to 390 px; scrolled, the
// latest week shows first (right to left, and with no script), the oldest can be reached, and the days fade beside the
// weekday names until it is; the size turns where the range fits; month names never meet; the keys read the days and bring each into view, its ring clear
// of the names; a point between two days shows one, a second tap hides it; the ring stands out by 3:1 in every theme;
// in forced colours each class has a mark of its own size and a day without a value only its dot.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/calendar-heatmap.spec.mjs
// components: CalendarHeatmap   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: data, css, tokens
import { test, check, pw, hook, L, withQ } from '../fixtures.mjs';

const DEMO = '[data-demo="calendar-heatmap"]';
const open = async (newPage, width, own = '', o = {}) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...o });
  await p.goto(`${pw.GALLERY}/${withQ(own)}#/charts`);
  await p.locator(`${DEMO} .sg-heatmap__cell`).first().waitFor();
  await pw.quiet(p, { max: 3000 });
  return p;
};
const view = async (p, id) => {
  await hook(hook(p.locator(DEMO), 'radiogroup', 'calendar-view'), 'radio', id).click();
  await pw.quiet(p, { max: 2000 });
};
const say = (o) => JSON.stringify(o);
const read = (p) => p.locator(DEMO).evaluate((d) => {
  const s = d.querySelector('.sg-heatmap__plot'), v = s.getBoundingClientRect(), cs = [...s.querySelectorAll('.sg-heatmap__cell')];
  const names = d.querySelector('.sg-heatmap__corner').getBoundingClientRect(), rtl = getComputedStyle(s).direction === 'rtl';
  const left = rtl ? v.left : names.right, right = rtl ? names.left : v.right;
  const inView = (e) => { const b = e.getBoundingClientRect(); return b.left >= left - 0.5 && b.right <= right + 0.5; };
  const box = cs.map((c) => c.getBoundingClientRect()), text = [...s.querySelectorAll('.sg-heatmap__month')].map((e) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }).sort((a, b) => a.left - b.left);
  const act = s.querySelector('.sg-heatmap__cell[data-active]')?.getBoundingClientRect();
  return {
    size: box[0].width, square: Math.max(...box.map((b) => Math.max(Math.abs(b.width - b.height), Math.abs(b.width - box[0].width)))), scroll: s.scrollWidth - s.clientWidth,
    latest: inView(cs.at(-1)), oldest: inView(cs[0]), more: s.hasAttribute('data-sg-more'), months: Math.min(...text.slice(1).map((b, i) => b.left - text[i].right)),
    clear: act ? Math.min(act.left - left, right - act.right) : null, over: d.scrollWidth - d.clientWidth,
  };
});

test('a day is a square of 12 to 16 px, shown whole where the range fits, else scrolled from the latest week', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  for (const w of [1280, 1000, 900, 860, 820, 780, 700, 390]) {
    await p.setViewportSize({ width: w, height: 900 });
    await pw.quiet(p, { max: 1500 });
    const r = await read(p), fits = r.scroll <= 1;
    check(`${w}: squares of 12 to 16 px, alike`, r.size > 11.9 && r.size < 16.1 && r.square < 0.1, say(r));
    check(`${w}: ${fits ? 'all of it shows' : '16 px days, from the latest week'}`, fits ? r.latest && r.oldest && !r.more : r.size > 15.9 && r.latest && !r.oldest && r.more, say(r));
    check(`${w}: month names apart, the chart no wider than its demo`, r.months > 2 && r.over <= 0, say(r));
  }
  check('390: it scrolls', (await read(p)).scroll > 100);
  const fade = () => p.locator(`${DEMO} .sg-heatmap__row`).first().evaluate((r) => getComputedStyle(r, '::after').backgroundImage);
  check('390: the days fade beside the names', /gradient\(to right,|gradient\(90deg/.test(await fade()), await fade());
  await p.locator(`${DEMO} .sg-heatmap__plot`).evaluate((e) => { e.scrollLeft = -1e5; });
  await pw.quiet(p, { max: 1500 });
  const r = await read(p);
  check('390: the oldest week is reached, and nothing fades', r.oldest && !r.more, say(r));
});

test('the size where the range just fits: 12 px whole or 16 px scrolled, nothing between; a key\'s day stays in view across it', async ({ newPage }) => {
  const p = await open(newPage, 1000);
  await p.locator(`${DEMO} .sg-heatmap__plot`).focus();
  await p.keyboard.press('Control+Home');
  const r = await p.locator(`${DEMO} .sg-heatmap__frame`).evaluate(async (f) => {
    const s = f.querySelector('.sg-heatmap__plot'), cs = [...s.querySelectorAll('.sg-heatmap__cell')], names = f.querySelector('.sg-heatmap__corner');
    const wait = () => new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d)));
    /* what the plot needs with days of 12 px: its box now, less what the days have over 12 */
    const weeks = Math.round((cs.at(-1).getBoundingClientRect().left - cs[0].getBoundingClientRect().left) / (cs[0].getBoundingClientRect().width + 2)) + 1;
    f.style.width = '2000px'; await wait();
    const need = s.firstElementChild.getBoundingClientRect().width - weeks * (cs[0].getBoundingClientRect().width - 12);
    const bad = [], seen = new Set();
    for (const d of [3, 1, 0.5, 0.25, 0.1, 0.05, 0, -0.05, -0.1, -0.25, -0.5, -1, -3, -0.35, -0.45, 0.35, -0.35, 3]) {
      f.style.width = `${need + d}px`; await wait();
      const w = cs[0].getBoundingClientRect().width, over = s.scrollWidth - s.clientWidth, a = s.querySelector('[data-active]').getBoundingClientRect(), left = names.getBoundingClientRect().right;
      const whole = w > 11.98 && w < 12.2 && over <= 1, scrolls = w > 15.98 && over > 100;
      seen.add(whole ? 'whole' : 'scrolls');
      if (!(whole || scrolls) || (d >= 0.1 && !whole) || (d <= -0.1 && !scrolls) || a.left < left - 0.5) bad.push([d, w, over, a.left - left]);
    }
    f.style.width = '';
    return { need, bad, seen: seen.size };
  });
  check('either whole at 12 px or 16 px with a scroll, turning where it fits; the first day in view', r.bad.length === 0 && r.seen === 2, say(r));
});

test('month and weekday names: whole in the page\'s font, and kept apart in one far wider', async ({ newPage }) => {
  for (const q of ['', 'lang=en']) {
    const p = await open(newPage, 860, q);
    const cut = () => p.locator(`${DEMO} .sg-heatmap__grid`).evaluate((g) => [...g.querySelectorAll('.sg-heatmap__month, .sg-heatmap__row > span')].filter((m) => m.scrollWidth > m.clientWidth).map((m) => m.textContent));
    for (const w of [860, 390]) { await p.setViewportSize({ width: w, height: 900 }); await pw.quiet(p, { max: 1500 }); const c = await cut(); check(`${q || 'ko'} ${w}: none is cut`, c.length === 0, say(c)); }
    const boxes = await p.locator(`${DEMO} .sg-heatmap__grid`).evaluate((g) => { g.style.letterSpacing = '3px'; g.style.fontFamily = 'monospace'; const m = [...g.querySelectorAll('.sg-heatmap__month')].map((e) => ({ b: e.getBoundingClientRect(), o: getComputedStyle(e).overflowX })); return m.slice(1).every((x, i) => m[i].o === 'hidden' && x.b.left >= m[i].b.right - 0.5); });
    check(`${q || 'ko'}: letter spacing of 3 px: each cut at its own weeks`, boxes);
    await p.close();
  }
});

test('right to left, and with no script, the latest week shows first too', async ({ newPage }) => {
  const p = await open(newPage, 390);
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await pw.quiet(p, { max: 1500 });
  const r = await read(p);
  check('rtl: the latest week shows, the oldest does not', r.latest && !r.oldest, say(r));
  const fade = await p.locator(`${DEMO} .sg-heatmap__row`).first().evaluate((x) => getComputedStyle(x, '::after').backgroundImage);
  check('rtl: the fade is turned', /gradient\(to left,|gradient\(270deg/.test(fade), fade);
  /* the markup alone, laid out again from nothing: no script has set a scroll */
  const still = await p.locator(`${DEMO} .sg-heatmap`).evaluate((f) => { const c = f.cloneNode(true); document.documentElement.dir = 'ltr'; f.replaceWith(c); const s = c.querySelector('.sg-heatmap__plot'), b = [...c.querySelectorAll('.sg-heatmap__cell')].at(-1).getBoundingClientRect(), v = s.getBoundingClientRect(); return [s.scrollLeft, b.right <= v.right + 0.5 && b.left > v.left]; });
  check('the markup alone: the latest week shows', still[0] === 0 && still[1], say(still));
});

test('the keys read the days, each brought into view clear of the names', async ({ newPage }) => {
  const p = await open(newPage, 390), demo = p.locator(DEMO), plot = demo.getByRole('img', { name: L('Orders per day', '일별 주문') });
  await plot.focus();
  await p.keyboard.press('ArrowLeft');
  const live = demo.locator('[aria-live]');
  check('the first arrow: the latest day', (await live.textContent()).startsWith(L('Saturday, December 26, 2026', '2026년 12월 26일 토요일')), await live.textContent());
  await p.keyboard.press('ArrowUp');
  check('↑: the day before', (await live.textContent()).startsWith(L('Friday, December 25, 2026', '2026년 12월 25일 금요일')), await live.textContent());
  let least = Infinity;
  for (let i = 0; i < 20; i++) { await p.keyboard.press('ArrowLeft'); least = Math.min(least, (await read(p)).clear); }
  check('← twenty weeks: always in view, its ring clear of the names', least >= 4, least);
  await p.keyboard.press('Control+Home');
  const r = await read(p);
  check('Ctrl+Home: the first day, in view, its ring clear of the names', r.oldest && r.clear >= 3.9, say(r));
  check('the tooltip names it', (await demo.locator('.sg-heatmap__tip').textContent()).startsWith(L('Thursday, January 1, 2026', '2026년 1월 1일 목요일')));
  /* scrolled by hand until the ring is under the fade: the plot has its own ring again, before the day is gone */
  await p.keyboard.press('Control+End');
  for (let i = 0; i < 22; i++) await p.keyboard.press('ArrowLeft');
  const part = await plot.evaluate(async (s) => {
    const a = s.querySelector('[data-active]'), n = s.querySelector('.sg-heatmap__corner'), out = [];
    const read = async (by) => { s.scrollLeft += by; await new Promise((d) => requestAnimationFrame(() => requestAnimationFrame(d))); const b = a.getBoundingClientRect(); return [Math.round(b.left - n.getBoundingClientRect().right), Math.round(s.getBoundingClientRect().right - b.right), getComputedStyle(s).outlineStyle !== 'none']; };
    const l = () => a.getBoundingClientRect().left - n.getBoundingClientRect().right, r = () => s.getBoundingClientRect().right - a.getBoundingClientRect().right;
    for (const to of [22, 17, 6]) out.push(await read(l() - to));
    for (const to of [6, 2]) out.push(await read(to - r()));
    return out;
  });
  check('the plot shows its ring too once the day\'s is under the fade or cut, not before', say(part.map((x) => x[2])) === '[false,true,true,false,true]' && part[1][0] === 17 && part[4][1] === 2, say(part));
  await p.keyboard.press('Escape');
  check('Escape: the plot has its own ring again', await plot.evaluate((e) => getComputedStyle(e).outlineStyle !== 'none') && await demo.locator('.sg-heatmap__tip').count() === 0);
});

test('a point between two days shows one; a second tap hides it', async ({ newPage }) => {
  const p = await open(newPage, 1280), tip = p.locator(`${DEMO} .sg-heatmap__tip`);
  const c = p.locator(`${DEMO} .sg-heatmap__cell`).nth(200);
  await c.scrollIntoViewIfNeeded();
  const b = await c.boundingBox();
  await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  const on = await tip.textContent();
  await p.mouse.move(b.x + b.width + 1, b.y + b.height / 2);
  check('1 px past a day, still that day', (await tip.textContent()) === on, on);
  /* at the end the tooltip has just its own width: 0.2 px less and its title would wrap (and, resized as it was placed,
     raise "ResizeObserver loop") */
  const plot = p.locator(`${DEMO} .sg-heatmap__plot`), tall = [];
  await plot.focus();
  for (let i = 0; i < 21; i++) {
    await p.keyboard.press(i ? 'ArrowUp' : 'Control+End');
    tall.push(await tip.evaluate((t) => { const h = t.offsetHeight, left = t.style.left; t.style.left = '0px'; const free = t.offsetHeight; t.style.left = left; return h - free; }));
  }
  check('the last three weeks: the tooltip never wraps for want of room', tall.every((x) => x === 0), say(tall));
  /* drawn half as large again: the points between days far from the first are still the day before them */
  await p.locator(DEMO).evaluate((d) => { d.style.transformOrigin = '100% 0'; d.style.transform = 'scale(1.5, 1.2)'; });
  await pw.quiet(p, { max: 1500 });
  const far = p.locator(`${DEMO} .sg-heatmap__cell`).nth(340);
  await far.scrollIntoViewIfNeeded();
  await pw.quiet(p, { max: 1500 });
  const f = await far.boundingBox();
  await p.mouse.move(f.x + f.width / 2, f.y + f.height / 2);
  const there = await tip.textContent();
  await p.mouse.move(f.x + f.width + 1.5, f.y + f.height / 2);
  check('scaled by 1.5 across and 1.2 down: still that day', there !== on && (await tip.textContent()) === there, there);
  /* its details beside it, not pushed past the end, where they would be squeezed */
  const beside = await p.locator(`${DEMO} .sg-heatmap__frame`).evaluate((f) => {
    const t = f.querySelector('.sg-heatmap__tip'), a = f.querySelector('.sg-heatmap__cell[data-active]').getBoundingClientRect(), b = t.getBoundingClientRect(), r = f.getBoundingClientRect(), left = t.style.left;
    t.style.left = '0px'; const free = t.offsetHeight; t.style.left = left;
    return { over: b.left <= a.left && b.right >= a.right, gap: Math.round((t.dataset.side === 'below' ? b.top - a.bottom : a.top - b.bottom) / 1.2), inside: b.right <= r.right + 1, squeezed: t.offsetHeight - free };
  });
  check('scaled: the tooltip is 6 px from its day, inside the chart, not squeezed', beside.over && beside.gap === 6 && beside.inside && beside.squeezed === 0, say(beside));
  await p.close();
  const t = await open(newPage, 390, '', { hasTouch: true }), day = t.locator(`${DEMO} .sg-heatmap__cell`).nth(340), tt = t.locator(`${DEMO} .sg-heatmap__tip`);
  await day.scrollIntoViewIfNeeded();
  await day.tap();
  check('a tap shows the day', await tt.count() === 1);
  await day.tap();
  check('a second tap hides it', await tt.count() === 0);
  /* on the edge the tooltip's way to it covers */
  const db = await day.boundingBox(), y = { above: 0.5, below: db.height - 0.5 };
  await day.tap();
  const side = await tt.getAttribute('data-side');
  await day.tap();
  await day.tap({ position: { x: db.width / 2, y: y[side] } });
  await day.tap({ position: { x: db.width / 2, y: y[side] } });
  check(`two taps on its edge, the tooltip ${side}: hidden again`, await tt.count() === 0);
});

test('the ring stands out by 3:1 from the bands of the card beside it, in every theme', async ({ newPage }) => {
  for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
    const p = await open(newPage, 1280, q);
    await p.locator(`${DEMO} .sg-heatmap__plot`).focus();
    await p.keyboard.press('ArrowUp');
    const cr = await p.locator(`${DEMO} .sg-heatmap__cell[data-active]`).evaluate((e) => {
      const cv = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      const lum = (c) => { cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const [r, g, b] = [...cv.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
      const [band, ring] = getComputedStyle(e).boxShadow.match(/(?:rgba?|color|oklch|oklab)\([^)]*\)/g).map(lum);
      return (Math.max(band, ring) + 0.05) / (Math.min(band, ring) + 0.05);
    });
    check(`${q}: ≥ 3`, cr >= 3, cr.toFixed(2));
    await p.close();
  }
});

test('forced colours: a class is a mark of its own size, a day without a value a dot and no border', async ({ newPage }) => {
  const p = await open(newPage, 1280, '', { forcedColors: 'active' });
  const marks = () => p.locator(`${DEMO} .sg-heatmap`).evaluate((f) => ({
    on: matchMedia('(forced-colors: active)').matches,
    m: [1, 2, 3, 4, 5].map((k) => { const s = getComputedStyle(f.querySelector(`.sg-heatmap__legend [data-step="${k}"]`), '::before'); return `${s.width}|${s.borderTopWidth}`; }),
    gap: getComputedStyle(f.querySelector('.sg-heatmap__cell[data-gap]')).borderTopWidth, day: getComputedStyle(f.querySelector('.sg-heatmap__cell[data-step]')).borderTopWidth,
  }));
  const a = await marks();
  check('five marks, all different', !a.on || new Set(a.m).size === 5, say(a));
  check('no border on a day without a value', !a.on || (a.gap === '0px' && a.day === '1px'), say(a));
  await view(p, 'change');
  const b = await marks();
  check('diverging: five marks, all different', !b.on || new Set(b.m).size === 5, say(b));
});
