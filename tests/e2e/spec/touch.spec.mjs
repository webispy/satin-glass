// Finger drags on a phone, with real touch input (Chromium's CDP touch events: a touch the browser itself arbitrates,
// with implicit pointer capture to the element under the finger — the case mouse-driven tests never reach).
//   sheet: a short slow drag springs back, a long drag closes it, the header drags too
//   switch, slider, segmented control, tab bar: the drag follows the finger and lands where it is released
//   wheel: a flick runs on with momentum and lands on a row; navigation stack: swipe from the edge to go back
//   glass: a tap presses a glass button in, and its light does not gather
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/touch.spec.mjs (Chromium only: CDP touch); or by hand against a
//   served docs build, one case:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/touch -g 'navigation stack' --trace on
//   (Q for settings: Q='?rm=1' or '?motion=playful' as the suite took them; every test names its language (Korean,
//   the labels it presses), and the glass button's, which names its theme (dark), leaves Q's theme out)
// covers: controls, navigation, overlays, selection   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// an iPhone 13 page of its own, and the inputs page's three controls (switch, slider, segmented control) a test each; a
// block's steps stay in the suite's order. The checks are the suite's own lines, with the same names. Every test skips
// outside Chromium (the suite ran in Chromium only: CDP touch). Waits replaced by what they waited for: 1.2 s after
// loading (the sidebar marks the page, it has drawn and is still, pw.quiet); 0.9 s after opening the sheet (its
// entrance over); the 0.4–0.8 s after each drag, 0.3 s after scrolling the wheel into view and 0.3 s after it came to
// rest (the page still, then the time shown is its value); 0.9 s after a push and 0.8–0.9 s after an edge swipe (the
// stack no longer moving, then still). Left fixed, each with its reason: a swipe's pace and its 120 ms pause before the
// release (no fling), the gesture itself; the reads part way through a drag (260 ms into the sheet's, 150 ms into the
// stack's) and the indicator's 500 ms of frames, which are the measurement; the wheel's rest, five reads 80 ms apart
// alike (the settle window); the glass button's 300 ms hold and its 900 ms of frames after the lift. The page errors of
// every test are checked together at the end of the run (line-reporter.mjs), in place of the suite's own line.
import { test, check, skip, engine, withQ, MOTION, pw, hook } from '../fixtures.mjs';

const THEME = ['mode', 'hc'];
const SKIP = 'the suite ran in Chromium only: CDP touch';
/* Q's motion settings as the suite took them (it applied Q whole); the language is the test's own */
const fromQ = (keys) => { const q = new URLSearchParams(process.env.Q || ''); return keys.filter((k) => q.has(k)).map((k) => `&${k}=${q.get(k)}`).join(''); };
const OWN_Q = `lang=ko${fromQ(MOTION)}`;

/* a page of its own, as the suite's: an iPhone 13 and its CDP session for touch */
const phone = async (newPage) => {
  const p = await newPage({ ...pw.devices['iPhone 13'] });
  return { p, cdp: await p.context().newCDPSession(p), page: p.locator('.docs__page') };
};
/* until the sidebar marks the page and its page has drawn, then still (was: 1.2 s after loading) */
const go = async (p, id, own = OWN_Q, drop = []) => {
  await p.goto(`${pw.GALLERY}/${withQ(own, drop)}#/${id}`);
  await pw.until(p, (id) => !!document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && !!document.querySelector('main .docs__page > *'), id, { max: 10000 });
  await pw.quiet(p, { max: 3600 });
};
/* until the page is still (pw.quiet) */
const still = (p) => pw.quiet(p);
/* the finger's path: `steps` moves `ms` apart, then a 120 ms pause before the release (no fling); fixed, the gesture */
const swipe = async (p, cdp, x0, y0, x1, y1, steps = 15, ms = 16) => {
  const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await t('touchStart', x0, y0);
  for (let i = 1; i <= steps; i++) { await t('touchMove', x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps); await p.waitForTimeout(ms); }
  await p.waitForTimeout(120); await t('touchEnd', x1, y1);
};

/* sheet */
test('sheet: a slow drag springs back, a long one or one by the header closes it', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · sheet', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'overlays');
  /* open: until its entrance has ended and the page is still (was: 900 ms) */
  const openSheet = async () => {
    const btn = hook(p.locator('[data-demo="dialogs-sheets"]'), 'button', 'edit-place'); await btn.scrollIntoViewIfNeeded(); await btn.tap();
    await p.locator('.sg-sheet__grabber').waitFor({ timeout: 5000 }).catch(() => {});
    await pw.until(p, () => { const e = document.querySelector('.sg-sheet'); return !!e && !e.getAnimations().some((a) => a.playState === 'running'); }, null, { max: 4000 });
    await still(p);
    return p.locator('.sg-sheet__grabber').boundingBox();
  };
  let g = await openSheet();
  const cx = g.x + g.width / 2;
  /* mid-drag: the sheet follows the finger (the drag used to end the moment the browser handed the touch over); read
     260 ms into the drag, fixed: the read is part way on purpose */
  const follow = (async () => { await p.waitForTimeout(260); return p.locator('.sg-sheet').evaluate((e) => e.style.transform); })();
  await swipe(p, cdp, cx, g.y + 10, cx, g.y + 70, 15, 40);
  const mid = await follow; await still(p);
  check('sheet: the grabber drags the sheet with the finger', /translateY\(\d/.test(mid), mid);
  check('sheet: a short, slow drag springs back (still open)', (await p.locator('.sg-sheet').count()) === 1 && (await p.locator('.sg-sheet').evaluate((e) => e.style.transform)) === '');
  await swipe(p, cdp, cx, g.y + 10, cx, g.y + 300, 20, 30); await still(p);
  check('sheet: a long drag down closes it', (await p.locator('.sg-sheet').count()) === 0);
  g = await openSheet();
  await swipe(p, cdp, cx, g.y + 60, cx, g.y + 260, 12, 25); await still(p);
  check('sheet: dragging by the header closes it too', (await p.locator('.sg-sheet').count()) === 0);
});

/* switch, slider, segmented control */
test('switch: dragging the thumb across', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · switch', SKIP);
  const { p, cdp, page } = await phone(newPage);
  await go(p, 'inputs');
  const sw = page.getByRole('switch').first(); await sw.scrollIntoViewIfNeeded();
  const s0 = await sw.getAttribute('aria-checked'), sb = await sw.boundingBox(), on = s0 === 'true';
  await swipe(p, cdp, on ? sb.x + sb.width - 10 : sb.x + 10, sb.y + sb.height / 2, on ? sb.x + 2 : sb.x + sb.width - 2, sb.y + sb.height / 2, 10, 25); await still(p);
  check('switch: dragging the thumb across toggles it', (await sw.getAttribute('aria-checked')) !== s0, `${s0} → ${await sw.getAttribute('aria-checked')}`);
});

test('slider: a drag to where the finger lifts', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · slider', SKIP);
  const { p, cdp, page } = await phone(newPage);
  await go(p, 'inputs');
  const sl = page.locator('.sg-slider').first(); await sl.scrollIntoViewIfNeeded();
  const val = () => sl.evaluate((e) => +(e.getAttribute('role') === 'slider' ? e : e.querySelector('[role=slider]')).getAttribute('aria-valuenow'));
  const lb = await sl.boundingBox(), v0 = await val();
  await swipe(p, cdp, lb.x + lb.width * 0.2, lb.y + lb.height / 2, lb.x + lb.width * 0.85, lb.y + lb.height / 2, 15, 25); await still(p);
  const v1 = await val();
  check('slider: the value follows a drag to where the finger lifts', v1 > v0 && v1 >= 75, `${v0} → ${v1}`);
});

/* a finger that lands on a slider or on page dots and moves down scrolls the page, and leaves the value (#602 R-162):
   from the thumb and from the track, quickly, slowly, and after it has rested there */
for (const [what, id, sel] of [['slider', 'inputs', '.sg-slider'], ['page control', 'navigation', '.sg-pagecontrol']]) {
  test(`${what}: a vertical swipe on it scrolls the page`, async ({ newPage }) => {
    if (engine !== 'chromium') return skip(`touch · ${what}, vertical swipe`, SKIP);
    const { p, cdp, page } = await phone(newPage);
    await go(p, id);
    const el = page.locator(sel).first();
    const read = () => el.evaluate((e) => ({ value: e.getAttribute('aria-valuenow') ?? String([...e.children].findIndex((d) => d.getAttribute('aria-current') === 'true')), focused: e.contains(document.activeElement), top: e.getBoundingClientRect().top }));
    const t = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const out = [];
    for (const [share, ms, rest] of [[0.1, 12, 0], [0.9, 12, 0], [0.5, 60, 0], [0.5, 16, 350]]) {
      await el.evaluate((e) => e.scrollIntoView({ block: 'center' })); await still(p);
      const b = await el.boundingBox(), x = b.x + b.width * share, y = b.y + b.height / 2, was = await read();
      await t('touchStart', x, y);
      /* the rest before it moves, and the pace of the moves: the gesture itself */
      if (rest) await p.waitForTimeout(rest);
      for (let i = 1; i <= 15; i++) { await t('touchMove', x, y - i * 8); await p.waitForTimeout(ms); }
      await t('touchEnd', x, y - 120); await still(p);
      const is = await read();
      out.push({ share, ms, rest, scrolled: Math.round(was.top - is.top), value: [was.value, is.value], focused: is.focused });
    }
    check(`${what}: a vertical swipe on it scrolls the page and leaves the value`, out.every((o) => o.scrolled > 60 && o.value[0] === o.value[1] && !o.focused), JSON.stringify(out));
  });
}

/* a finger that takes hold far from the thumb: the thumb comes over without a jump, and is under the finger while it
   still moves, whatever the personality (in calm it follows 1:1, with no lag) */
test('slider: the thumb comes to a finger that took hold away from it', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · slider, far hold', SKIP);
  const { p, cdp, page } = await phone(newPage), out = [];
  for (const motion of ['calm', 'lively']) {
    await go(p, 'inputs', `lang=ko&motion=${motion}`, MOTION); await p.reload(); await pw.quiet(p, { max: 3600 });
    const sl = page.locator('.sg-slider').first(); await sl.evaluate((e) => e.scrollIntoView({ block: 'center' })); await still(p);
    const b = await sl.boundingBox(), y = b.y + b.height / 2, x0 = b.x + b.width * 0.05, x1 = b.x + b.width * 0.5;
    /* the thumb and the finger at each frame of the drag, which is the measurement */
    await sl.evaluate((s) => { window.__at = []; let x = null; addEventListener('pointermove', (e) => { x = e.clientX; }, true); const t = s.querySelector('.sg-slider__thumb');
      const f = () => { if (x !== null) { const r = t.getBoundingClientRect(); window.__at.push([r.left + r.width / 2, x]); } window.__raf = requestAnimationFrame(f); }; f(); });
    const t = (type, x) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    await t('touchStart', x0);
    for (let i = 1; i <= 40; i++) { await t('touchMove', x0 + ((x1 - x0) * i) / 40); await p.waitForTimeout(16); }
    const at = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__at; });
    await t('touchEnd', x1); await still(p);
    const gap = at[0][0] - at[0][1], step = Math.max(...at.slice(1).map((a, i) => Math.abs(a[0] - at[i][0])));
    out.push({ motion, frames: at.length, gap: Math.round(gap), step: Math.round(step), behind: Math.round(Math.abs(at.at(-1)[0] - at.at(-1)[1])) });
  }
  check('slider: the thumb comes to a finger that took hold away from it, with no jump, and stays with it', out.every((o) => o.gap > 60 && o.step < o.gap * 0.6) && out[0].behind <= 6 && out[1].behind <= 16, JSON.stringify(out));
});

test('slider: a tap sets the value where the finger was', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · slider, tap', SKIP);
  const { p, page } = await phone(newPage);
  await go(p, 'inputs');
  const sl = page.locator('.sg-slider').first(); await sl.evaluate((e) => e.scrollIntoView({ block: 'center' })); await still(p);
  const out = [];
  for (const share of [0.25, 0.75]) {
    const b = await sl.boundingBox(); await p.touchscreen.tap(b.x + b.width * share, b.y + b.height / 2); await still(p);
    out.push(await sl.evaluate((s) => { const r = s.getBoundingClientRect(), t = s.querySelector('.sg-slider__thumb').getBoundingClientRect(), lo = +s.getAttribute('aria-valuemin');
      return { value: (+s.getAttribute('aria-valuenow') - lo) / (+s.getAttribute('aria-valuemax') - lo), thumb: (t.left + t.width / 2 - r.left) / r.width, held: s.classList.contains('is-active') }; }));
  }
  check('slider: a tap sets the value where the finger was, the thumb with it', out.every((o, i) => Math.abs(o.value - [0.25, 0.75][i]) < 0.04 && Math.abs(o.thumb - o.value) < 0.02 && !o.held), JSON.stringify(out));
});

test('segmented: the drop follows the finger', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · segmented', SKIP);
  const { p, cdp, page } = await phone(newPage);
  await go(p, 'inputs');
  const seg = page.locator('.sg-segmented').first(); await seg.scrollIntoViewIfNeeded();
  const items = seg.locator('.sg-segmented__item'), n = await items.count();
  const from = await seg.locator('[aria-checked=true]').boundingBox(), lastOn = (await items.nth(n - 1).getAttribute('aria-checked')) === 'true';
  const to = await items.nth(lastOn ? 0 : n - 1).boundingBox(), want = (await items.nth(lastOn ? 0 : n - 1).textContent()).trim();
  /* the indicator's place each frame for 500 ms from the drag's start: the measurement */
  const xs = seg.evaluate((s) => new Promise((r) => { const ind = s.querySelector('.sg-segmented__indicator'), out = [], t0 = performance.now(); const f = () => { out.push(Math.round(ind.getBoundingClientRect().left)); if (performance.now() - t0 < 500) requestAnimationFrame(f); else r(out); }; requestAnimationFrame(f); }));
  await swipe(p, cdp, from.x + from.width / 2, from.y + from.height / 2, to.x + to.width / 2, to.y + to.height / 2, 15, 25);
  const path = await xs; await still(p);
  check('segmented: the drop follows the finger and selects where it is released', new Set(path).size > 5 && (await seg.locator('[aria-checked=true]').textContent()).trim() === want, `${new Set(path).size} positions, now ${(await seg.locator('[aria-checked=true]').textContent()).trim()}`);
});

/* tab bar */
test('tab bar: dragging the selection to the last tab', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · tab bar', SKIP);
  const { p, cdp, page } = await phone(newPage);
  await go(p, 'navigation');
  const tb = page.locator('.sg-tabbar__track').first(); await tb.scrollIntoViewIfNeeded();
  const a = await tb.locator('[aria-selected=true]').boundingBox(), last = tb.locator('.sg-tabbar__item').last(), z = await last.boundingBox();
  await swipe(p, cdp, a.x + a.width / 2, a.y + a.height / 2, z.x + z.width / 2, z.y + z.height / 2, 15, 25); await still(p);
  check('tab bar: dragging the selection to the last tab selects it', (await last.getAttribute('aria-selected')) === 'true');
});

/* wheel: a flick keeps going with the platform's momentum and lands on a row, in the band */
test('wheel: a flick runs on and lands on a row', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · wheel', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'selection');
  const a = p.locator('[data-demo=alarm]'); await a.scrollIntoViewIfNeeded(); await still(p);
  const col = a.locator('.sg-wheel').nth(2), sc = col.locator('.sg-wheel__scroller'), mb = await col.boundingBox();
  const m0 = await sc.getAttribute('aria-valuetext'), top0 = await sc.evaluate((e) => e.scrollTop);
  /* CDP touch moves carry no fling: Chromium's synthetic scroll gesture does (preventFling: false) */
  await cdp.send('Input.synthesizeScrollGesture', { x: Math.round(mb.x + mb.width / 2), y: Math.round(mb.y + mb.height / 2), yDistance: -120, speed: 2400, preventFling: false, gestureSourceType: 'touch' });
  /* at rest: five reads 80 ms apart alike (fixed: the settle window), 4.8 s at most; then until the page is still (the
     wheel's choice and the time it shows; was: 300 ms) */
  let last = '', same = 0; for (let i = 0; i < 60 && same < 5; i++) { await p.waitForTimeout(80); const v = await sc.evaluate((e) => `${e.scrollTop}`); same = v === last ? same + 1 : 0; last = v; }
  await still(p);
  /* and until the time shown is the wheel's value (its choice comes 140 ms after its scroll stops, on a timer the
     page's stillness cannot see), 1 s at most */
  await pw.until(p, () => { const a = document.querySelector('[data-demo=alarm]'), sc = a?.querySelectorAll('.sg-wheel')[2]?.querySelector('.sg-wheel__scroller'); return !!sc && (a.querySelector('.alarm-time')?.textContent ?? '').endsWith(`:${sc.getAttribute('aria-valuetext')}`); }, null, { max: 1000 });
  const m1 = await sc.getAttribute('aria-valuetext'), at = await sc.evaluate((e) => { const h = e.firstElementChild.offsetHeight; return Math.abs(e.scrollTop / h - Math.round(e.scrollTop / h)) * h; });
  const time = await a.locator('.alarm-time').textContent();
  /* headless Chromium on Linux (CI) does not deliver the synthetic touch scroll at all: nothing moved, so there is
     nothing to judge; anything that did move is judged in full */
  if (last === String(top0) && m1 === m0) return skip('wheel flick', `the synthetic touch scroll gesture did not reach the page on this platform (${process.platform})`);
  check('wheel: a flick runs on past the finger (momentum) and lands on a row, which becomes the value', +m1 - +m0 >= 5 && at <= 1 && time.endsWith(`:${m1}`), `${m0} → ${m1}, ${at.toFixed(1)} px off, shows ${time}`);
});

/* navigation stack: a swipe from the leading edge goes back; a short one springs back */
test('navigation stack: edge swipes', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · navigation stack', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'lists');
  /* the page on top, by its data-case */
  const n = p.locator('[data-demo=nav-stack]'), title = () => n.locator('.sg-nav__page:not([inert]) .sg-navpage').getAttribute('data-case');
  /* until the stack is no longer marked as moving (4 s at most), then still */
  const moved = async () => { await pw.until(p, () => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'); return !!s && !s.hasAttribute('data-moving'); }, null, { max: 4000 }); await still(p); };
  await n.scrollIntoViewIfNeeded();
  await hook(n, 'button', 'profile-row').tap();
  await pw.until(p, () => document.querySelectorAll('[data-demo="nav-stack"] .sg-nav__page').length >= 2, null, { max: 4000 });
  await moved();
  const box = await n.boundingBox(), y = box.y + box.height / 2;
  await swipe(p, cdp, box.x + 8, y, box.x + 70, y, 10, 40); await moved();
  check('navigation stack: a short, slow edge swipe springs back (still on the page)', (await title()) === 'profile-page' && (await n.locator('.sg-nav__page').count()) === 2);
  /* read 150 ms into the swipe, fixed: the read is part way on purpose */
  const follow = (async () => { await p.waitForTimeout(150); return n.locator('.sg-nav__page').nth(1).evaluate((e) => e.getBoundingClientRect().left - e.parentElement.getBoundingClientRect().left); })();
  await swipe(p, cdp, box.x + 8, y, box.x + box.width * 0.7, y, 14, 25);
  const mid = await follow; await moved();
  check('navigation stack: the page follows the finger and a long edge swipe goes back', mid > 20 && (await title()) === 'settings-page' && (await n.locator('.sg-nav__page').count()) === 1, `mid ${Math.round(mid)} px, now ${await title()}`);
});

/* glass under a finger: a held tap presses it in, but no light gathers or follows (design-language.md §1, 눌림): the
   sheen stays dark through the press and after the lift, every frame, and never asks for a layer (will-change) */
test('glass button: a held tap', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('touch · glass button', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'buttons', `mode=dark&${OWN_Q}`, THEME);
  const g = p.locator('.docs__page .sg-button--glass:not(.sg-button--icon)').first();
  await g.scrollIntoViewIfNeeded(); await still(p);
  const bb = await g.boundingBox(), x = bb.x + bb.width / 2, y = bb.y + bb.height / 2;
  await g.evaluate((e) => {
    window.__sheen = []; window.__run = true;
    const f = () => { if (!window.__run) return; window.__sheen.push({ o: +getComputedStyle(e, '::after').opacity, lit: e.hasAttribute('data-sg-lit'), wc: getComputedStyle(e, '::after').willChange, act: e.matches(':active'), sc: new DOMMatrix(getComputedStyle(e).transform).a }); requestAnimationFrame(f); };
    requestAnimationFrame(f);
  });
  /* held 300 ms, then 900 ms of frames after the lift: fixed, the hold and the frames read */
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await p.waitForTimeout(300);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await p.waitForTimeout(900);
  const s = await p.evaluate(() => { window.__run = false; return window.__sheen; });
  const r = { frames: s.length, active: s.filter((f) => f.act).length, maxOpacity: Math.max(...s.map((f) => f.o)), lit: s.filter((f) => f.lit).length, layer: s.filter((f) => f.wc !== 'auto').length, minScale: Math.min(...s.map((f) => f.sc)) };
  check('glass button: a held tap presses it in, and no light gathers through the press or after the lift', r.active > 0 && r.minScale < 0.97 && r.maxOpacity === 0 && r.lit === 0 && r.layer === 0, JSON.stringify(r));
});
