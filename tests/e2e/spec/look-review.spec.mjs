// The looks changed by the second whole-library review (#733) that only a browser's cascade shows: what clear glass gives
// the glass and the buttons on it (R-310), a chosen day since made unavailable (R-311), a tint in each density of glass
// (R-412), the event dots in forced colours (R-428) and the one focus ring of a citation (R-429); and the marks that were
// under 3:1 in high contrast (#918). The parts are written
// into a page of the docs as the components write them.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/look-review.spec.mjs
// covers: css, controls, data, selection, layout
// components: Glass, Button, ButtonGroup, Calendar, DatePicker, Timeline, Citation, Tabs, Badge, DonutChart, Composer, DataTable   (for `pnpm e2e:affected`: written here by class)
import { test, check, skip, engine, withQ, pw } from '../fixtures.mjs';

const put = async (newPage, html, q = 'lang=en&rm=1&mode=light') => {
  const p = await newPage({ viewport: { width: 1000, height: 800 } });
  await p.goto(`${pw.GALLERY}/${withQ(q, ['mode', 'hc', 'rt'])}#/buttons`);
  await p.locator('main .sg-button').first().waitFor();
  await p.evaluate((h) => { const d = document.createElement('div'); d.id = 'look'; d.innerHTML = h; document.querySelector('main').prepend(d); }, html);
  await pw.quiet(p);
  return p;
};
const css = (p, sel, ...k) => p.locator(`#look ${sel}`).first().evaluate((e, ks) => { const c = getComputedStyle(e); return ks.map((x) => c[x]); }, k);

test('glass on clear glass: the ink is of the glass that is drawn', async ({ newPage }) => {
  const btn = (c = '') => `<button class="sg-button sg-button--glass sg-glass${c}" type="button">b</button>`, inner = `<b>t</b>${btn()}<div class="sg-button-group sg-glass"><button class="sg-button sg-button--plain" type="button">g</button></div>`;
  const glass = (v, html, id = '') => `<div${id && ` id="${id}"`} class="sg-glass${v ? ' sg-glass--clear' : ''}">${html}</div>`;
  const p = await put(newPage, glass(1, inner, 'a') + glass(0, glass(1, inner), 'b') + glass(0, inner, 'c') + glass(1, glass(0, glass(1, inner)), 'd') + glass(0, btn(' sg-glass--clear'), 'e'));
  const ink = async (id) => [...await css(p, `#${id} b`, 'color'), ...await css(p, `#${id} .sg-button--glass`, 'color'), ...await css(p, `#${id} .sg-button--plain`, 'color')].join(' ');
  const all = { a: await ink('a'), b: await ink('b'), c: await ink('c'), d: await ink('d'), e: (await css(p, '#e .sg-button--glass', 'color'))[0] }, white = Array(3).fill('rgb(255, 255, 255)').join(' ');
  check('on clear glass the words and buttons are white, whatever glass is flat between', all.a === white && all.d === white, JSON.stringify(all));
  check('on clear glass drawn flat inside other glass they have that glass\'s ink', all.b === all.c && all.c !== white, JSON.stringify(all));
  check('and so does a clear button there', all.c.startsWith(all.e), JSON.stringify(all));
});

test('a chosen day since made unavailable: a flat disc, its number struck through and readable', async ({ newPage }) => {
  const day = (id, off) => `<button id="${id}" type="button" class="sg-day" aria-pressed="true"${off ? ' aria-disabled="true"' : ''}>12</button>`;
  const p = await put(newPage, day('on', false) + day('off', true));
  const read = (id) => css(p, `#${id}`, 'color', 'backgroundColor', 'backgroundImage', 'boxShadow', 'textDecorationLine');
  const [on, off] = [await read('on'), await read('off')];
  check('it keeps the accent and its ink', on[0] === off[0] && on[1] === off[1], JSON.stringify({ on, off }));
  check('it lies flat and is struck through', off[2] === 'none' && off[3] === 'none' && off[4] === 'line-through' && on[3] !== 'none', JSON.stringify({ on, off }));
});

test('an unavailable end of a range stays flat with the focus, in high contrast too', async ({ newPage }) => {
  for (const hc of ['', '&hc=1']) {
    const p = await put(newPage, '<div class="sg-calendar__grid" aria-multiselectable="true"><button type="button" class="sg-day" aria-pressed="true" aria-disabled="true"><span class="sg-day__face"></span>12</button></div>', `lang=en&rm=1&mode=light${hc}`);
    await p.locator('#look .sg-day').evaluate((e) => e.focus({ focusVisible: true }));
    const [shadow, image] = await css(p, '.sg-day__face', 'boxShadow', 'backgroundImage');
    check(`its face has no depth${hc && ' (high contrast)'}`, shadow === 'none' && image === 'none', JSON.stringify({ shadow, image }));
  }
});

test('tinted glass keeps the density of its variant', async ({ newPage }) => {
  const box = (v, tint) => `<div id="${v || 'plain'}${tint ? '-t' : ''}" class="sg-glass${v ? ` sg-glass--${v}` : ''}"${tint ? ' data-tint style="--sg-tint: rgb(200, 40, 40)"' : ''}>x</div>`;
  const p = await put(newPage, ['', 'strong', 'subtle'].map((v) => box(v) + box(v, true)).join(''));
  /* the fill as painted (one pixel of a canvas: engines write the mixed colour differently) */
  const fill = (id) => p.locator(`#look #${id}`).evaluate((e) => { const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); g.fillStyle = getComputedStyle(e).backgroundColor; g.fillRect(0, 0, 1, 1); return [...g.getImageData(0, 0, 1, 1).data]; });
  const of = {}; for (const v of ['plain', 'strong', 'subtle']) of[v] = { bare: await fill(v), tint: await fill(`${v}-t`) };
  const red = ([r, g]) => r - g;
  check('each takes the tint', Object.values(of).every((x) => red(x.tint) > red(x.bare) + 8), JSON.stringify(of));
  check('strong is the densest, subtle the thinnest', of.strong.tint[3] > of.plain.tint[3] && of.plain.tint[3] > of.subtle.tint[3], JSON.stringify(of));
});

test('a citation has one focus ring, on its pill, in a table too', async ({ newPage }) => {
  const cite = '<button type="button" class="sg-citation"><span class="sg-citation__pill">1</span></button>';
  const p = await put(newPage, `<p id="text">${cite}</p><div id="cell" class="sg-table"><table><tbody><tr><td data-r="0">${cite}</td></tr></tbody></table></div>`);
  for (const at of ['text', 'cell']) {
    await p.locator(`#look #${at} .sg-citation`).evaluate((e) => e.focus({ focusVisible: true }));
    const [b, pill] = [await css(p, `#${at} .sg-citation`, 'outlineStyle'), await css(p, `#${at} .sg-citation__pill`, 'outlineStyle')];
    check(`${at}: none around the button, one around the pill`, b[0] === 'none' && pill[0] === 'solid', JSON.stringify({ b, pill }));
  }
});

test('forced colours: the dot of an event shows', async ({ newPage }) => {
  if (engine === 'webkit') skip('the dot of an event', 'WebKit has no forced colours');
  const p = await put(newPage, '<ol class="sg-timeline"><li class="sg-timeline__item" data-kind="event" data-look="event" data-tone="neutral"><span class="sg-timeline__marker"></span></li></ol>');
  await p.emulateMedia({ forcedColors: 'active' }); await pw.quiet(p);
  const [dot, text] = await p.locator('#look .sg-timeline__marker').evaluate((e) => { const t = document.createElement('i'); t.style.color = 'CanvasText'; e.append(t); return [getComputedStyle(e, '::after').backgroundColor, getComputedStyle(t).color]; });
  check('it is drawn in the text colour', dot === text, JSON.stringify({ dot, text }));
});

/* the marks of #918, as the components write them: what each is drawn in, by theme, painted over a card */
const step = (look, more = '') => `<li class="sg-timeline__item" data-kind="step" data-look="${look}"${more}><span class="sg-timeline__marker"><svg class="sg-timeline__check"></svg></span></li>`;
const MARKS = `<div style="background: var(--sg-surface)"><span class="sg-tabs__indicator" style="width: 40px"></span><span class="sg-badge sg-badge--accent sg-badge--dot"></span>
  <ol class="sg-timeline">${step('done')}${step('current')}${step('upcoming')}</ol>
  <ol class="sg-timeline" id="going">${step('done', ' data-pass style="--_fill: 0.5"')}${step('current')}</ol>
  <ol class="sg-timeline" id="log"><li class="sg-timeline__item" data-kind="icon" data-look="icon" data-tone="warning"><span class="sg-timeline__marker"><svg></svg></span></li></ol>
  <svg width="20" height="20"><path class="sg-donut__slice is-aside" d="M0,0H9V9Z"/></svg><div class="sg-composer" data-dropping="true"><div class="sg-composer__ledge">n</div></div>
  <div class="sg-table"><table><thead><tr class="sg-table__busy"><td><span></span></td></tr></thead></table></div></div>`;
test('marks in high contrast: 3:1 or more, and the default themes as they were', async ({ newPage }) => {
  const seen = {};
  for (const [name, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light-hc', 'mode=light&hc=1'], ['dark-hc', 'mode=dark&hc=1']]) {
    const p = await put(newPage, MARKS, `lang=en&rm=1&${q}`);
    seen[name] = await p.locator('#look').evaluate((root) => {
      /* colours as painted, one over the other, on one pixel (engines write a mixed colour differently) */
      const paint = (...cs) => { const g = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d'); for (const c of cs) { g.fillStyle = c; g.fillRect(0, 0, 1, 1); } return [...g.getImageData(0, 0, 1, 1).data].slice(0, 3); };
      const lum = (c) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      const cs = (s, e) => getComputedStyle(root.querySelector(s), e), card = cs(':scope > div').backgroundColor, over = (c, ...under) => ratio(paint(card, ...under, c), paint(card, ...under));
      const shows = (s, size, e) => { const one = cs(s, e).boxShadow.split(/,(?![^(]*\))/).map((x) => x.trim()).filter((x) => ` ${x}`.includes(` ${size}`)); return one.length === 1 ? !/rgba\(\d+, \d+, \d+, 0\)|transparent/.test(one[0]) : `${one.length} such shadows`; };
      /* the busy strip's tint, a layer over its surface in high contrast */
      const probe = document.createElement('i'); probe.style.color = 'var(--sg-accent-soft)'; root.append(probe); const soft = getComputedStyle(probe).color; probe.remove();
      const done = cs('[data-look="done"] .sg-timeline__marker', '::after').backgroundColor, tint = cs('#log .sg-timeline__marker').backgroundColor;
      return {
        tab: over(cs('.sg-tabs__indicator').backgroundColor), dot: over(cs('.sg-badge').backgroundColor), done: over(done), tick: ratio(paint(cs('.sg-timeline__check').color), paint(done)), line: over(cs('[data-look="done"]', '::before').backgroundColor),
        busy: over(cs('.sg-table__busy span', '::after').backgroundColor, cs('.sg-table__busy span').backgroundColor, soft), strip: paint('#000', cs('.sg-table__busy span').backgroundColor).join() === paint('#fff', cs('.sg-table__busy span').backgroundColor).join(), drop: over(cs('.sg-composer').outlineColor), warning: over(cs('#log .sg-timeline__marker').color, tint),
        ahead: cs('[data-look="current"]', '::before').backgroundImage.includes('repeating'), passing: cs('#going [data-pass]', '::before').backgroundImage.split('gradient(').length - 1, aside: cs('.is-aside').opacity, /* the card's own 1 px edge, and its ledge's: whether anything of it shows */
        edge: shows('.sg-composer', '0px 0px 0px 1px inset'), ledge: shows('.sg-composer__ledge', '1px 0px 0px 0px inset', '::after'),
      };
    });
    await p.close();
  }
  const DRAWN = ['tab', 'dot', 'done', 'tick', 'line', 'busy', 'drop', 'warning'], low = (r) => DRAWN.filter((k) => !(r[k] >= 3));   /* not a number: low */
  for (const t of ['light-hc', 'dark-hc']) {
    check(`${t}: each mark is 3:1 or more on what it is drawn on`, low(seen[t]).length === 0, JSON.stringify(seen[t]));
    check(`${t}: the line ahead is dashed, under the way travelled too, and a donut's other slices fade less`, seen[t].ahead && seen[t].passing === 2 && seen[t].aside === '0.8', JSON.stringify(seen[t]));
  }
  for (const t of ['light', 'dark']) check(`${t}: the line ahead is solid and the other slices fade as before`, !seen[t].ahead && seen[t].passing === 1 && seen[t].aside === '0.45', JSON.stringify(seen[t]));
  check('a card a file is dragged over has no edge between its dashes in high contrast alone', ['light', 'dark'].every((t) => seen[t].edge === true) && ['light-hc', 'dark-hc'].every((t) => seen[t].edge === false), JSON.stringify(seen));
  for (const t of ['light-hc', 'dark-hc']) check(`${t}: the header's line does not show through the busy strip`, seen[t].strip, JSON.stringify(seen[t]));
  check('its ledge keeps its edge in all four', Object.values(seen).every((r) => r.ledge === true), JSON.stringify(seen));
});

test('a timeline in an upcoming step has its own line, solid', async ({ newPage }) => {
  const inner = '<ol class="sg-timeline" id="inner"><li class="sg-timeline__item" data-kind="event" data-look="event"><span class="sg-timeline__marker"></span></li><li class="sg-timeline__item" data-kind="event" data-look="event"></li></ol>';
  const p = await put(newPage, `<ol class="sg-timeline"><li class="sg-timeline__item" data-kind="step" data-look="upcoming"><span class="sg-timeline__marker"></span>${inner}</li><li class="sg-timeline__item" data-kind="step" data-look="upcoming"></li></ol>`, 'lang=en&rm=1&mode=light&hc=1');
  const [out, own] = await p.locator('#look').evaluate((e) => ['.sg-timeline__item', '#inner .sg-timeline__item'].map((s) => getComputedStyle(e.querySelector(s), '::before').backgroundImage));
  check('the step is dashed, the events in it are not', out.includes('repeating') && own === 'none', JSON.stringify({ out, own }));
});

test('forced colours: the marks of #918 in system colours', async ({ newPage }) => {
  if (engine === 'webkit') skip('the marks', 'WebKit has no forced colours');
  const p = await put(newPage, MARKS);
  await p.emulateMedia({ forcedColors: 'active' }); await pw.quiet(p);
  const r = await p.locator('#look').evaluate((root) => {
    const sys = (c) => { const t = document.createElement('i'); t.style.cssText = `color: ${c}; forced-color-adjust: none`; root.append(t); const v = getComputedStyle(t).color; t.remove(); return v; };
    const cs = (s, e) => getComputedStyle(root.querySelector(s), e), H = sys('Highlight'), T = sys('CanvasText');
    const ahead = cs('[data-look="current"]', '::before').backgroundImage, passing = cs('#going [data-pass]', '::before').backgroundImage;
    return { done: cs('[data-look="done"]', '::before').backgroundColor === H, ahead: ahead.includes('repeating') && ahead.includes(T), passing: passing.includes(H) && passing.includes('repeating'),
      ring: cs('[data-look="done"] .sg-timeline__marker', '::after').boxShadow.includes(H), tick: cs('.sg-timeline__check').color === sys('HighlightText'), busy: cs('.sg-table__busy span', '::after').backgroundColor === H, aside: cs('.is-aside').opacity === '0.8' };
  });
  check('the lines, the tick and the busy bar', Object.values(r).every((v) => v === true), JSON.stringify(r));
});
