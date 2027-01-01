// NumberField (#8) on the docs Inputs page ("숫자 필드"): the locale's writing when not editing and the plain number
// when focused; arrow and Page keys step on the grid; a grouped number typed in is read back; a number past max
// stays, marked with the range, and with outOfRange="clamp" becomes the limit, which is shown and said; text that is not a number stays, is marked, and takes no step; the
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
import { test, check, withQ, pw } from '../fixtures.mjs';
import { words } from '../words.mjs';

const THEME = ['mode', 'hc'], CASES = ['weight', 'elevation', 'price', 'tip', 'zoom'];

const open = async (newPage, q = '', width = 1280, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/inputs`);
  const f = p.locator('.docs__page .demo [role=spinbutton]');
  await f.first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, f };
};
const text = (l) => l.inputValue();
/* a frame for the page to answer a key or wheel */
const frame = (p) => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
/* The page's scroll after a wheel. It may land a few frames after the wheel (Firefox on a loaded CI runner read it
   unmoved after two), so `pageAfterWheel` waits up to a second for the page to move from `from` the way `dir` says (1
   down, -1 up), then for it to rest; it returns where the page rests, `from` if it never moved, which a field that took
   the wheel gives. `pageAtRest` waits for the page to stay still for six frames. `pageHeldAt` watches the page for a
   whole second and returns the first place it moved to, `from` if it never moved. Only the page's own scroll counts. */
const pageTop = (p) => p.evaluate(() => document.scrollingElement.scrollTop);
const pageAtRest = async (p) => {
  let at = await pageTop(p), still = 0;
  for (const end = Date.now() + 1000; still < 6 && Date.now() < end; ) { await frame(p); const n = await pageTop(p); still = n === at ? still + 1 : 0; at = n; }
  return at;
};
const pageHeldAt = async (p, from) => {
  for (const end = Date.now() + 1000; Date.now() < end; ) { await frame(p); const n = await pageTop(p); if (n !== from) return n; }
  return from;
};
const pageAfterWheel = async (p, from, dir) => {
  for (const end = Date.now() + 1000; Date.now() < end; ) { await frame(p); if ((await pageTop(p) - from) * dir > 0) return pageAtRest(p); }
  return from;
};

test('Korean page: writing, keys, typed numbers, range, the wheel', async ({ newPage }) => {
  const { p, f } = await open(newPage, 'lang=ko');
  const [weight, elevation, price, tip, zoom] = CASES.map((c) => p.locator(`.docs__page .demo [data-case=${c}]`));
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
  const state = (l) => l.evaluate((t) => [t.value, t.getAttribute('aria-invalid'), t.closest('.sg-field').querySelector('.sg-field__help').textContent, t.closest('.sg-field__control').querySelector('[aria-live]').textContent]);
  const past = await state(tip), W = words(), RANGE = W.numberRange('0%', '100%');
  check('past max: kept, marked, the range shown and said', JSON.stringify(past) === JSON.stringify(['150', 'true', RANGE, RANGE]), JSON.stringify(past));
  await zoom.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('900'); await p.keyboard.press('Tab');
  const clamped = await state(zoom), MOVED = W.numberClamped('400%', 'max');
  check('past max with clamp: the limit, shown and said', JSON.stringify(clamped) === JSON.stringify(['400%', null, MOVED, MOVED]), JSON.stringify(clamped));
  await tip.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('100'); await p.keyboard.press('Tab');
  check('mended: the mark goes', (await text(tip)) === '100%' && (await tip.getAttribute('aria-invalid')) === null);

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
  const s0 = await pageAtRest(p);
  await p.mouse.wheel(0, -100); const sUp = await pageAfterWheel(p, s0, -1);
  const atMax = await text(tip);
  /* the page moved under the pointer: point at the field again */
  await tip.hover(); const s1 = await pageAtRest(p);
  await p.mouse.wheel(0, 100); const s2 = await pageHeldAt(p, s1);
  const stepped = await text(tip);
  check('wheel at max: no change, the page scrolls on', atMax === '100' && sUp < s0, `${atMax}, scroll ${s0} → ${sUp}`);
  check('wheel down over the focused field: one step, the page stays', stepped === '99' && s2 === s1, `${stepped}, scroll ${s1} → ${s2}`);
  /* a field without `wheel`, focused, under the pointer: the page scrolls, the number stays */
  await weight.scrollIntoViewIfNeeded(); await weight.click(); await weight.hover();
  const w0 = await text(weight), t0 = await pageAtRest(p);
  await p.mouse.wheel(0, 100); const t1 = await pageAfterWheel(p, t0, 1);
  check('wheel without `wheel`: the number stays, the page scrolls', (await text(weight)) === w0 && t1 > t0, `${w0} → ${await text(weight)}, scroll ${t0} → ${t1}`);
});

/* jsdom knows no formnovalidate: the browser's own checks, on a field given to a form of the test's */
test('a number out of range and the browser\'s validation', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko');
  const weight = p.locator('.docs__page .demo [data-case=weight]');
  await weight.evaluate((t) => {
    const form = document.body.appendChild(document.createElement('form')); form.id = 'own'; form.innerHTML = '<button>send</button><button formnovalidate>draft</button>';
    window.sent = 0; form.addEventListener('submit', (e) => { e.preventDefault(); window.sent++; }); t.setAttribute('form', 'own');
  });
  const submit = (n) => p.evaluate((i) => { const form = document.getElementById('own'); form.requestSubmit(form.querySelectorAll('button')[i]); return window.sent; }, n);
  const error = () => weight.evaluate((t) => [t.value, t.getAttribute('aria-invalid'), t.closest('.sg-field').querySelector('.sg-field__help').textContent]);
  await weight.click(); await p.keyboard.press('ControlOrMeta+a'); await p.keyboard.type('-5');
  const typing = await error(), stopped = await submit(0); await frame(p);
  const after = await error(), want = ['-5', 'true', words().numberRange('0 kg')];
  check('typing: no error yet', typing[1] === null, JSON.stringify(typing));
  check('a submit that leaves the focus where it is: stopped, and the field says why', stopped === 0 && JSON.stringify(after) === JSON.stringify(want), JSON.stringify([stopped, after]));
  const draft = await submit(1); await frame(p);
  check('formnovalidate: submitted, the error stays', draft === 1 && JSON.stringify(await error()) === JSON.stringify(want), JSON.stringify([draft, await error()]));
});

test('English page: dollars', async ({ newPage }) => {
  const { f } = await open(newPage, 'lang=en');
  const shown = await Promise.all([0, 1, 2, 3].map((i) => text(f.nth(i))));
  check('English page: written the locale\'s way', shown.join('|') === '12.5|-12|$1,249.50|15%', shown.join(' | '));
});

test('390 px: the fields fit', async ({ newPage }) => {
  const { p, f } = await open(newPage, 'lang=ko', 390);
  const fit = await f.evaluateAll((els) => els.map((t) => {
    const c = t.closest('.sg-field__control'), card = t.closest('.demo').getBoundingClientRect(), r = c.getBoundingClientRect();
    const unit = c.querySelector('.sg-number__unit')?.getBoundingClientRect();
    return r.left >= card.left && r.right <= card.right + 0.5 && c.scrollWidth <= c.clientWidth && (!unit || (unit.left >= r.left && unit.right <= r.right));
  }));
  check('390 px: every field and its unit inside the card', fit.length === CASES.length && fit.every(Boolean), JSON.stringify(fit));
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
