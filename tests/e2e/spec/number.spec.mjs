// NumberField (#8) on the docs Inputs page ("숫자 필드"): the locale's writing when not editing and the plain number
// when focused; arrow and Page keys step on the grid; a grouped number typed in is read back; a number past max is
// brought into range on leaving, and said once; text that is not a number stays, is marked, and takes no step; the
// wheel steps only a focused field and lets the page scroll at a limit and when the field is not focused; the English
// page writes dollars; at 390 px the fields fit; the unit is in the secondary label colour in the four themes.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/number.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/number -g 'Korean' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' tests leave Q's theme out)
// covers: controls, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme it went through); the checks are the suite's own lines, with the same names.
// Each test names its language, as the suite did, whatever E2E_LANG says. The suite had no fixed waits: it reads after
// two frames or waits for what it reads. The page errors of every test are checked together at the end of the run
// (line-reporter.mjs), in place of the suite's own "no page errors" lines.
import { test, check, pw } from '../fixtures.mjs';

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1', less its motion and language (each test sets
   its own) and, for a test that names its theme, its theme (`drop`) */
const withQ = (own, drop = []) => { const q = new URLSearchParams(process.env.Q || ''); for (const k of [...drop, 'lang', 'rm', 'motion']) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };
const THEME = ['mode', 'hc'];

const open = async (newPage, q = '', width = 1280, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/inputs`);
  const f = p.locator('.docs__page .demo [role=spinbutton]');
  await f.first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, f };
};
const text = (l) => l.inputValue();
const scrollTop = (p) => p.evaluate(() => { const out = [document.scrollingElement.scrollTop]; for (const n of document.querySelectorAll('*')) if (n.scrollTop > 0) out.push(n.scrollTop); return out.join(','); });
/* a frame for the page to answer a key or wheel */
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));

test('Korean page: writing, keys, typed numbers, range, the wheel', async ({ newPage }) => {
  const { p, f } = await open(newPage, 'lang=ko');
  const [weight, elevation, price, tip] = [0, 1, 2, 3].map((i) => f.nth(i));
  const shown = await Promise.all([weight, elevation, price, tip].map(text));
  check('Korean page: written the locale\'s way', shown.join('|') === '12.5|-12|₩24,900|15%', shown.join(' | '));
  check('each is a labelled spin button', (await Promise.all(['무게', '고도', '가격', '팁'].map((n) => p.getByRole('spinbutton', { name: n }).count()))).every((c) => c >= 1));

  await weight.click();
  const focused = await text(weight);
  await p.keyboard.press('ArrowUp'); const up = await text(weight);
  await p.keyboard.press('PageDown'); const down = await text(weight);
  const now = await weight.getAttribute('aria-valuenow');
  check('focused: the plain number; ↑ one step (0.1), Page Down ten', focused === '12.5' && up === '12.6' && down === '11.6' && now === '11.6', `${focused} → ${up} → ${down} (valuenow ${now})`);

  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('1,234.56'); await p.keyboard.press('Tab');
  const left = await text(weight);
  await weight.click(); const again = await text(weight); await p.keyboard.press('Tab');
  check('a grouped number typed in is read back, written grouped once left', left === '1,234.56' && again === '1234.56', `${left}, focused ${again}`);

  await tip.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('150'); await p.keyboard.press('Tab');
  const tipText = await text(tip), said = await tip.evaluate((t) => t.closest('.sg-field__control').querySelector('[aria-live]').textContent);
  check('past max: brought into range on leaving, said once', tipText === '100%' && said === '최댓값 100%에 맞췄습니다', `${tipText} · "${said}"`);

  await elevation.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('12a'); await p.keyboard.press('Tab');
  const bad = await elevation.evaluate((t) => [t.value, t.getAttribute('aria-invalid'), t.closest('.sg-field').querySelector('.sg-field__help')?.textContent, t.getAttribute('aria-valuenow')]);
  check('not a number: kept, marked, explained, no value', bad[0] === '12a' && bad[1] === 'true' && bad[2] === '숫자를 입력하세요' && bad[3] === null, JSON.stringify(bad));
  await elevation.click(); await p.keyboard.press('ArrowUp');
  check('not a number: an arrow takes no step', (await text(elevation)) === '12a');
  await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('-30'); await p.keyboard.press('Tab');
  check('corrected: the mark goes', (await text(elevation)) === '-30' && (await elevation.getAttribute('aria-invalid')) === null);

  await price.click();
  const priceEdit = await text(price);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('Tab');
  check('currency: edits plain, steps by 100, written in won', priceEdit === '24900' && (await text(price)) === '₩25,000', `${priceEdit} → ${await text(price)}`);

  /* the wheel: Tip asks for it. At max a wheel up changes nothing and the page scrolls on; down steps it */
  await tip.scrollIntoViewIfNeeded();
  await tip.click(); await tip.hover();
  const s0 = await scrollTop(p);
  await p.mouse.wheel(0, -100); await frame(p);
  const atMax = await text(tip);
  /* the page moved under the pointer: point at the field again */
  await tip.hover(); const s1 = await scrollTop(p);
  await p.mouse.wheel(0, 100); await frame(p);
  const stepped = await text(tip), s2 = await scrollTop(p);
  check('wheel at max: no change, the page scrolls on', atMax === '100' && s1 !== s0, `${atMax}, scroll ${s0} → ${s1}`);
  check('wheel down over the focused field: one step, the page stays', stepped === '99' && s2 === s1, `${stepped}, scroll ${s1} → ${s2}`);
  /* a field without `wheel`, focused, under the pointer: the page scrolls, the number stays */
  await weight.scrollIntoViewIfNeeded(); await weight.click(); await weight.hover();
  const w0 = await text(weight), t0 = await scrollTop(p);
  await p.mouse.wheel(0, 100); await frame(p);
  check('wheel without `wheel`: the number stays, the page scrolls', (await text(weight)) === w0 && (await scrollTop(p)) !== t0, `${w0} → ${await text(weight)}`);
});

test('English page: dollars', async ({ newPage }) => {
  const { f } = await open(newPage, 'lang=en');
  const shown = await Promise.all([0, 1, 2, 3].map((i) => text(f.nth(i))));
  check('English page: written the locale\'s way', shown.join('|') === '12.5|-12|$1,249.50|15%', shown.join(' | '));
});

test('390 px: the fields fit', async ({ newPage }) => {
  const { p, f } = await open(newPage, 'lang=ko', 390);
  const fit = await f.evaluateAll((els) => els.slice(0, 4).map((t) => {
    const c = t.closest('.sg-field__control'), card = t.closest('.demo').getBoundingClientRect(), r = c.getBoundingClientRect();
    const unit = c.querySelector('.sg-number__unit')?.getBoundingClientRect();
    return r.left >= card.left && r.right <= card.right + 0.5 && c.scrollWidth <= c.clientWidth && (!unit || (unit.left >= r.left && unit.right <= r.right));
  }));
  check('390 px: every field and its unit inside the card', fit.every(Boolean), JSON.stringify(fit));
  check('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
});

for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`theme ${q}: the unit's colour, tabular digits`, async ({ newPage }) => {
  const { f } = await open(newPage, `lang=ko&${q}`, 1280, THEME);
  const c = await f.first().evaluate((t) => {
    const u = t.closest('.sg-field__control').querySelector('.sg-number__unit');
    const probe = document.createElement('span'); probe.style.color = 'var(--sg-label-secondary)'; u.parentElement.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    return [getComputedStyle(u).color, want, getComputedStyle(t).fontVariantNumeric];
  });
  check(`${q}: the unit in the secondary label colour, digits tabular`, c[0] === c[1] && c[2].includes('tabular-nums'), c.join(' | '));
});
