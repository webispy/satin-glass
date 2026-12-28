// The looks changed by the second whole-library review (#733) that only a browser's cascade shows: what clear glass gives
// the glass and the buttons on it (R-310), a chosen day since made unavailable (R-311), a tint in each density of glass
// (R-412), the event dots in forced colours (R-428) and the one focus ring of a citation (R-429). The parts are written
// into a page of the docs as the components write them.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/look-review.spec.mjs
// covers: css, controls, data, selection, layout
// components: Glass, Button, ButtonGroup, Calendar, DatePicker, Timeline, Citation   (for `pnpm e2e:affected`: written here by class)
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
