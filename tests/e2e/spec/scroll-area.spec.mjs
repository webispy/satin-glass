// ScrollArea (#582): the library's scrollbar; clear of the corners of the card, pane or frame it fills, its content where its
// padding puts it; the room a card's other children leave, under a cap as well; a tab stop while it scrolls, and a
// popover's first. Its corners are checked by geometry: no corner of the box lies outside the curve that clips it.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/scroll-area.spec.mjs
// covers: layout
// components: ScrollArea   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, withQ, pw, engine } from '../fixtures.mjs';

const open = async (newPage, { w = 1280, q = '', ...ctx } = {}) => {
  const p = await newPage({ viewport: { width: w, height: 900 }, ...ctx });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=en&scroll=1${q}`)}#/display`);
  const at = (c) => p.locator(`[data-demo="scroll-area${/^(list|text|wide)$/.test(c) ? '' : '-cases'}"] [data-case="${c}"]`);
  await at('open').waitFor(); await at('list').evaluate((e) => e.scrollIntoView({ block: 'center' })); await pw.quiet(p);
  return { p, at };
};
/* where the area in a surface is, and the farthest any of its corners is outside the surface's curve (0 or less: inside) */
const fit = (box) => box.evaluate((e) => {
  const s = e.querySelector('.sg-scroll'), c = e.getBoundingClientRect(), r = s.getBoundingClientRect(), R = parseFloat(getComputedStyle(e).borderTopLeftRadius);
  const t = document.createRange(); t.selectNodeContents(s.querySelector('p, .sg-text, li')); const x = t.getBoundingClientRect();
  const out = [[r.left - c.left, r.top - c.top], [c.right - r.right, r.top - c.top], [r.left - c.left, c.bottom - r.bottom], [c.right - r.right, c.bottom - r.bottom]].map(([a, b]) => (a >= R || b >= R ? 0 : Math.hypot(R - a, R - b) - R));
  return { top: r.top - c.top, bottom: c.bottom - r.bottom, side: r.left - c.left, out: Math.max(...out), text: x.left - c.left, h: c.height, scrolls: s.scrollHeight > s.clientHeight };
});

test('filling a card, a frame: inside the curve, the content where the padding says', async ({ newPage }) => {
  const { at } = await open(newPage);
  for (const [c, text, bottom] of [['list', null, 6], ['text', 16, 6], ['capped', 16, 6], ['footer', 16, null], ['frame', 21, 13]]) {
    const f = await fit(at(c));
    check(`${c}: no corner outside the curve, and it scrolls`, f.out <= 0.01 && f.scrolls && f.side >= 4, JSON.stringify(f));
    if (text) check(`${c}: the text ${text} px in`, Math.abs(f.text - text) <= 0.5, String(f.text));
    if (bottom) check(`${c}: ends ${bottom} px above the end`, Math.abs(f.bottom - bottom) <= 0.5, String(f.bottom));
  }
  const cap = await fit(at('capped')), foot = await fit(at('footer'));
  check('capped cards end at their cap, a footer in sight', cap.h === 200 && foot.h === 200 && foot.bottom > 40, JSON.stringify([cap.h, foot]));
  check('a hidden card stays hidden', !(await at('hidden').isVisible()));
  const inner = await at('frame').locator('.sg-scroll .sg-scroll').evaluate((e) => getComputedStyle(e).paddingLeft);
  check('an area in an area takes none of its padding', inner === '0px', inner);
});

test('the scrollbar: always, or while the pointer is over the surface or the focus in it', async ({ newPage }) => {
  const { p, at } = await open(newPage);
  const thumb = (c) => at(c).evaluate((e) => { const s = e.matches('.sg-scroll') ? e : e.querySelector('.sg-scroll'), cs = getComputedStyle(s); return [cs.scrollbarWidth, cs.scrollbarColor]; });
  await p.mouse.move(2, 2);
  const [w, always] = await thumb('list'), [, rest] = await thumb('text');
  if (always === undefined) return check('no scrollbar-color here: the browser\'s own', true, engine);
  /* (the width reads `none` in Playwright's Firefox, which hides scrollbars) */
  const b = await at('text').boundingBox(); await p.mouse.move(b.x + b.width - 2, b.y + b.height / 2);
  const over = (await thumb('text'))[1];
  await p.mouse.move(2, 2); await at('text').locator('.sg-scroll').focus(); const focused = (await thumb('text'))[1];
  check('thin; hidden at rest, the same as the other over the card\'s edge and with the focus', (w === 'thin' || engine === 'firefox') && rest !== always && over === always && focused === always, JSON.stringify({ w, always, rest, over, focused }));
});

test('keyboard: a tab stop while it scrolls, and a popover\'s first', async ({ newPage }) => {
  const { p, at } = await open(newPage);
  const area = at('capped').locator('.sg-scroll');
  await area.focus(); await p.keyboard.press('End');
  check('the keys scroll it', await pw.until(p, (e) => e.scrollTop > 100, await area.elementHandle()));
  await at('open').click();
  const pop = p.getByRole('dialog', { name: 'Rows' }).locator('.sg-scroll'); await pop.waitFor();
  check('the popover opens with the focus on it', await pw.until(p, (e) => document.activeElement === e, await pop.elementHandle()));
  await p.keyboard.press('Escape'); await at('few').click();
  check('with nothing to scroll it is none', await pw.until(p, (e) => !e.hasAttribute('tabindex'), await area.elementHandle()));
});
