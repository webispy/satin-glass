// The wheel's lens motion (design-language.md, 8. 휠 렌즈의 모션), measured frame by frame:
//   · a hand turning the wheel squeezes the lens the way the rows go (down → the bottom edge comes in, up → the top),
//     each row that crosses knocks it further in, and when the rows stop it pops out past its size and home
//   · a short turn (one notch, one key, a click) gets the whole gesture; turning back squeezes the other edge
//   · it answers the rows, not the input: pushing on at an end leaves the lens still, and it pops as the wheel lands
//     and is home within about half a second (the pop's own length) — no wobble while a trackpad's momentum keeps
//     sending wheel events
//   · calm and reduced motion: no squeeze (reduced motion also lands on the row at once)
//   · the row in the lens is magnified, the others recede; the columns of a group share one lens
//   · a click or a key lets the lens go as soon as its row arrives, not after its spring's tail; a two-row column
//     (AM/PM) squeezes too, also when its wheel event and the scroll it caused reach the page out of step
//   · a disabled wheel (an alarm that is off) does not turn and leaves the tab order
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/wheel-motion.spec.mjs (E2E_ENGINES=webkit for WebKit); or by hand
//   against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/wheel-motion -g 'lens' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; the test names its language (Korean: the columns' order, period · hour
//   · minute), sets its own motion on the wheel, and leaves Q's theme out for light mode)
// covers: selection   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Switch   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the suite is one scenario on one
// control, the alarm's time wheel, each step starting from where the one before left it (the columns' places, the
// squeeze of one notch the long turn is compared with, the hover, the alarm switched off and on, the motion set on the
// wheel), so it is one test, its steps in the suite's order; the checks are the suite's own lines, with the same names.
// Waits replaced by what they waited for: 900 ms after loading and 300 ms after scrolling the wheel into view (until a
// demo is there and the page is still, pw.quiet); 300 ms more after the AM/PM setup's notch (until the column is at its
// other end, the lens home); 300 ms after each press on the alarm's switch (until the wheel is marked disabled, or no
// longer). Left fixed, each with its reason: the 700 ms between two gestures (longer than the wheel's 140 ms choice and
// the lens's pop, so the next turn is a gesture of its own and not the last one's momentum; then until both are
// still); the wheel's rhythm (30 or
// 16 ms between events), part of the gesture; 400 ms after a wheel and after a drag on the alarm that is off, the time
// in which it must not turn; and each recording's length, the frames measured. The page errors of the test are checked
// at the end of the run (line-reporter.mjs), in place of the suite's own FAIL line for each.
import { test, check, withQ, pw } from '../fixtures.mjs';

const THEME = ['mode', 'hc'];

test('the alarm\'s wheels: the lens squeezes, knocks and pops with the rows', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1200, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('mode=light&lang=ko', THEME)}#/selection`);
  await pw.until(p, () => !!document.querySelector('[data-demo="alarm"] .sg-timewheel'), null, { max: 10000 });
  await pw.quiet(p);
  const tw = p.locator('[data-demo="alarm"] .sg-timewheel');
  await tw.scrollIntoViewIfNeeded(); await pw.quiet(p);
  const pageY = await p.evaluate(() => window.scrollY);
  const cols = tw.locator('.sg-wheel__scroller');
  const MIN = 2, HOUR = 1;   /* ko: period · hour · minute */

  const set = (attrs) => tw.evaluate((e, a) => { for (const [k, v] of Object.entries(a)) v == null ? e.removeAttribute(k) : e.setAttribute(k, v); }, attrs);
  const place = (c, row) => cols.nth(c).evaluate((sc, row) => { sc.scrollTop = row * sc.firstElementChild.offsetHeight; }, row);
  const hover = async (c) => { const bx = await cols.nth(c).boundingBox(); await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2); };
  /* frames: [t, column scrollTop, top edge offset, bottom edge offset (px, + = down), transform set?]. The edges are
     read against the group's box, not the window: wheel events after a column's end can scroll the page (Firefox, where
     the page below has room), and the whole wheel moving with it is not the lens moving */
  const record = (c, ms) => tw.evaluate((grp, [c, ms]) => new Promise((res) => {
    const lens = grp.querySelector('.sg-wheels__lens'), sc = grp.querySelectorAll('.sg-wheel__scroller')[c];
    const prev = lens.style.transform; lens.style.transform = '';
    const g0 = grp.getBoundingClientRect(), l0 = lens.getBoundingClientRect(); lens.style.transform = prev;
    const r0 = { top: l0.top - g0.top, bottom: l0.bottom - g0.top };
    const out = [], t0 = performance.now();
    const f = () => { const g = grp.getBoundingClientRect(), l = lens.getBoundingClientRect(), t = performance.now() - t0, r = { top: l.top - g.top, bottom: l.bottom - g.top }; out.push([t, sc.scrollTop, r.top - r0.top, r.bottom - r0.bottom, !!lens.style.transform]); if (t < ms) requestAnimationFrame(f); else res(out); };
    requestAnimationFrame(f);
  }), [c, ms]);
  const span = (fr, i) => [Math.min(...fr.map((x) => x[i])), Math.max(...fr.map((x) => x[i]))];
  const rest = (fr) => !fr.at(-1)[4] && Math.abs(fr.at(-1)[2]) < 0.05 && Math.abs(fr.at(-1)[3]) < 0.05;
  const stopAt = (fr) => { let t = 0; fr.forEach((x, i) => { if (i && Math.abs(x[1] - fr[i - 1][1]) > 0.1) t = x[0]; }); return t; };
  const lastMove = (fr) => { let t = 0; fr.forEach((x) => { if (Math.abs(x[2]) > 0.5 || Math.abs(x[3]) > 0.5) t = x[0]; }); return t; };
  /* the pause between two gestures (fixed: longer than the wheel's 140 ms choice and the lens's pop, so the next turn
     starts a gesture of its own, not the last one's momentum), then until the lens is home and the columns have stood
     still for three frames: on a machine that draws a frame every 60 to 130 ms the pop takes longer than that */
  const settle = async () => {
    await p.waitForTimeout(700);
    const home = await tw.evaluate((grp) => new Promise((res) => {
      const lens = grp.querySelector('.sg-wheels__lens'), stop = setTimeout(() => res(false), 5000); let last = '', still = 0;
      const f = () => {
        const at = [...grp.querySelectorAll('.sg-wheel__scroller')].map((x) => x.scrollTop).join();
        still = at === last && !lens.style.transform ? still + 1 : 0; last = at;
        if (still >= 3) { clearTimeout(stop); res(true); } else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }));
    if (!home) throw new Error('the lens or a column was still moving 5 s after a gesture');
  };

  await set({ 'data-sg-motion': 'lively' });
  check('a group has one lens for its columns', (await tw.locator('.sg-wheels__lens').count()) === 1);

  /* ---------------------------------------------------------------- one notch each way */
  await place(MIN, 20); await settle(); await hover(MIN);
  let r = record(MIN, 900); await p.mouse.wheel(0, 36); let fr = await r;
  let top = span(fr, 2), bot = span(fr, 3);
  /* the squeeze of one notch, in this engine: the knocks of a long turn are compared with it (Firefox smooths wheel
     scrolling, so in a long turn its rows cross slower and its knocks are shallower than Chromium's: 8.0 against 9.8,
     with the same 7.5 squeeze) */
  const squeeze = bot[0];
  /* deeper than 7 px (7.5 in Chromium and Firefox alike): with the knocks compared with it below, a squeeze and knocks
     that weaken together fail here */
  check('one notch down: the bottom edge comes in (the lens squeezes up), the top edge stays', bot[0] < -7 && Math.abs(top[0]) < 0.6 && Math.abs(top[1]) < 0.6, `bottom ${bot.map((x) => x.toFixed(1))}, top ${top.map((x) => x.toFixed(1))}`);
  check('one notch down: it pops out past its size, then is home', bot[1] > 0.8 && rest(fr), `bottom max ${bot[1].toFixed(1)}`);
  check('one notch: the value moved one row', Math.round(fr.at(-1)[1] / 36) === 21, `row ${fr.at(-1)[1] / 36}`);
  await settle();
  r = record(MIN, 900); await p.mouse.wheel(0, -36); fr = await r;
  top = span(fr, 2); bot = span(fr, 3);
  check('one notch up: the top edge comes in, the bottom edge stays, then a pop', top[1] > 5 && Math.abs(bot[0]) < 0.6 && top[0] < -0.8 && rest(fr), `top ${top.map((x) => x.toFixed(1))}, bottom ${bot.map((x) => x.toFixed(1))}`);
  await settle();

  /* ---------------------------------------------------------------- a long turn: knocks, then one pop */
  /* when each wheel and scroll event reaches the page: the wheel takes 140 ms without either as the end of a turn, and
     lets go. Where a machine leaves such a pause before the last wheel event it was not one long turn: made again, up to
     three times, and the last is judged as it is */
  let gap = 0;
  for (let tries = 0; tries < 3; tries++) {
    if (tries) { await place(MIN, 20); await settle(); }
    await tw.evaluate((e) => { window.__turn = []; window.__heard?.abort(); window.__heard = new AbortController(); for (const type of ['wheel', 'scroll']) e.addEventListener(type, () => window.__turn.push([type, performance.now()]), { passive: true, capture: true, signal: window.__heard.signal }); });
    r = record(MIN, 1600); for (let i = 0; i < 10; i++) { await p.mouse.wheel(0, 60); await p.waitForTimeout(30); } fr = await r;
    gap = await p.evaluate(() => { window.__heard.abort(); const all = window.__turn, last = all.findLastIndex(([type]) => type === 'wheel'); return Math.max(0, ...all.slice(0, last + 1).map(([, t], i) => (i ? t - all[i - 1][1] : 0))); });
    if (gap < 140) break;
  }
  bot = span(fr, 3);
  check('a long turn: each row crossing knocks the edge further in than the squeeze', bot[0] < squeeze - 0.25, `deepest ${bot[0].toFixed(1)} (squeeze ${(-squeeze).toFixed(1)})`);
  /* until the row reaches the lens (within a fifth of a row for good): from there the pop may start with the spring's last swing */
  const fin = fr.at(-1)[1]; let arriveT = 0; fr.forEach((x) => { if (Math.abs(x[1] - fin) >= 7.2) arriveT = x[0]; });
  /* from 120 ms after the rows began to move (the squeeze is in by then), not after the recording began: the first
     wheel event may reach the page late */
  const beganT = fr[Math.max(0, fr.findIndex((x) => Math.abs(x[1] - fr[0][1]) > 0.1))][0];
  const during = fr.filter((x) => x[0] > beganT + 120 && x[0] < arriveT - 20), loose = during.filter((x) => x[3] >= -2);
  check('a long turn: the lens stays squeezed while the rows move (no pop mid-turn)', during.length >= 2 && !loose.length, `${loose.length} of ${during.length} frames let go${loose.length ? ` (${loose.slice(0, 5).map((x) => `${Math.round(x[0])} ms: ${x[3].toFixed(1)}`).join(', ')})` : ''}; rows moved from ${Math.round(beganT)} to ${Math.round(arriveT)} ms, wheel and scroll events at most ${Math.round(gap)} ms apart`);
  check('a long turn: home soon after the rows stop', rest(fr) && lastMove(fr) - stopAt(fr) < 380, `rows stop ${Math.round(stopAt(fr))} ms, lens still ${Math.round(lastMove(fr))} ms`);
  await settle();

  /* ---------------------------------------------------------------- turning back */
  r = record(MIN, 1400);
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, 50); await p.waitForTimeout(30); }
  for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -50); await p.waitForTimeout(30); }
  fr = await r;
  check('turning back: the other edge squeezes', span(fr, 3)[0] < -5 && span(fr, 2)[1] > 5 && rest(fr), `bottom ${span(fr, 3)[0].toFixed(1)}, top ${span(fr, 2)[1].toFixed(1)}`);
  await settle();

  /* ---------------------------------------------------------------- the end: momentum past it */
  const n = await cols.nth(MIN).evaluate((sc) => sc.children.length);
  await place(MIN, n - 7); await settle();
  r = record(MIN, 2000);
  for (let i = 0; i < 60; i++) { await p.mouse.wheel(0, Math.max(2, 40 * Math.exp(-i / 16))); await p.waitForTimeout(16); }
  fr = await r;
  check('a fling into the end: the value is on the last row', Math.round(fr.at(-1)[1] / 36) === n - 1, `row ${(fr.at(-1)[1] / 36).toFixed(2)} of ${n - 1}`);
  check('a fling into the end: the lens is home soon after the rows stop, though wheel events keep coming', rest(fr) && lastMove(fr) - stopAt(fr) < 380, `rows stop ${Math.round(stopAt(fr))} ms, lens still ${Math.round(lastMove(fr))} ms`);
  await settle();
  r = record(MIN, 700); for (let i = 0; i < 6; i++) { await p.mouse.wheel(0, 60); await p.waitForTimeout(30); } fr = await r;
  check('pushing on at the end: the rows do not move, nor does the lens', fr.every((x) => !x[4]), `${fr.filter((x) => x[4]).length} frames moved`);
  await settle();
  /* the page back where it was. Playwright's wheel in Firefox scrolls the page past a scroller at its end, though the
     column has overscroll-behavior: none (a bare page does the same, headless and headed; Chromium and WebKit hold it),
     so the page took what was sent after the column's end: the whole push above (360 px) and 15–35 px of the fling (how
     much of it comes after the end varies with the frame rate). That left the wheel's top above the window
     and the row the click below aims at (the column's top row) with its middle above it in some runs: the click went
     nowhere and the value stayed (row 30.00) */
  await p.evaluate((y) => window.scrollTo({ top: y, behavior: 'instant' }), pageY); await pw.quiet(p);

  /* ---------------------------------------------------------------- keys and clicks */
  await place(MIN, 30); await settle();
  await cols.nth(MIN).focus();
  r = record(MIN, 900); await p.keyboard.press('ArrowUp'); fr = await r;
  check('ArrowUp (up a value, the next row up into the lens): the same gesture (bottom squeeze, pop, home) and one row on', span(fr, 3)[0] < -5 && span(fr, 3)[1] > 0.8 && rest(fr) && Math.round(fr.at(-1)[1] / 36) === 31, `bottom ${span(fr, 3).map((x) => x.toFixed(1))}, rest ${rest(fr)}, row ${(fr.at(-1)[1] / 36).toFixed(2)}`);
  await settle();
  r = record(MIN, 900); await p.keyboard.press('ArrowDown'); fr = await r;
  check('ArrowDown: the same gesture the other way (top squeeze, pop, home) and one row back', span(fr, 2)[1] > 5 && span(fr, 2)[0] < -0.8 && rest(fr) && Math.round(fr.at(-1)[1] / 36) === 30, `top ${span(fr, 2).map((x) => x.toFixed(1))}, rest ${rest(fr)}, row ${(fr.at(-1)[1] / 36).toFixed(2)}`);
  await settle();
  const rowBox = await cols.nth(MIN).locator('.sg-wheel__item').nth(28).boundingBox();
  r = record(MIN, 1000); await p.mouse.click(rowBox.x + rowBox.width / 2, rowBox.y + rowBox.height / 2); fr = await r;
  check('a click on a row above: the top edge squeezes, the row comes to the lens', span(fr, 2)[1] > 5 && rest(fr) && Math.round(fr.at(-1)[1] / 36) === 28, `row ${(fr.at(-1)[1] / 36).toFixed(2)}`);
  await settle();

  /* ---------------------------------------------------------------- another column, same lens */
  await hover(HOUR);
  r = record(HOUR, 900); await p.mouse.wheel(0, 36); fr = await r;
  check('the hour column squeezes the same lens', span(fr, 3)[0] < -5 && rest(fr));
  await settle();

  /* ---------------------------------------------------------------- the row in the lens */
  const scales = await cols.nth(MIN).evaluate((sc) => {
    const i = Math.round(sc.scrollTop / sc.firstElementChild.offsetHeight);
    const sx = (k) => new DOMMatrix(getComputedStyle(sc.children[k].firstElementChild).transform).a;
    return [sx(i), sx(i + 1), sx(i + 2)];
  });
  check('the row in the lens is magnified, its neighbours recede', Math.abs(scales[0] - 1.14) < 0.01 && scales[1] < 1 && scales[2] < scales[1], scales.map((x) => x.toFixed(3)).join(' / '));

  /* ---------------------------------------------------------------- a click is as quick as a turn */
  /* a click glides the rows on a spring and the lens lets go as the row reaches it (within a fifth of a row), not
     after the spring's tail. The lens runs on the clock: it holds for 40 ms after the arrival (longer for a squeeze
     only just begun) and springs out. Measured on a Mac in Firefox and Chromium, the squeeze is halved 66–69 ms after
     the arrival and the rows land some 180 ms after it. That is four frames at 60 Hz, which was the limit, and five
     where the frames come a little closer; so 100 ms is allowed, or four frames where they are longer. A lens that
     waits for the rows to land halves after 243–266 ms. It was compared with a notch's time home, which a runner
     without a GPU broke: there a frame of the glide takes up to 130 ms, the rows' springs step at most 50 ms a frame,
     and the click's whole motion runs late in wall time while a notch (scrolled by the browser) does not */
  await place(MIN, 31); await settle(); await hover(MIN);
  const rowH = await cols.nth(MIN).evaluate((sc) => sc.firstElementChild.offsetHeight);
  const two = await cols.nth(MIN).locator('.sg-wheel__item').nth(33).boundingBox();
  r = record(MIN, 1100); await p.mouse.click(two.x + two.width / 2, two.y + two.height / 2); fr = await r; await settle();
  {
    const end = 33 * rowH, arrive = fr.findIndex((x) => Math.abs(x[1] - end) < rowH * 0.2);
    /* landed: in place to the eye from here on (where a lens that waited for the spring would let go) */
    let land = fr.length; while (land > 0 && Math.abs(fr[land - 1][1] - end) < 0.5) land--;
    let peak = 0; fr.forEach((x, i) => { if (x[3] < fr[peak][3]) peak = i; });
    const half = fr.findIndex((x, i) => i > peak && x[3] > fr[peak][3] / 2);
    check('a click two rows away lets the lens go as soon as the row reaches it (squeeze halved within 100 ms or 4 frames of arriving, before the row lands)',
      Math.abs(fr.at(-1)[1] - end) < 0.5 && arrive > 0 && fr[peak][3] < -5 && half >= arrive && (half - arrive <= 4 || fr[half][0] - fr[arrive][0] <= 100) && half < land && rest(fr),
      `arrives frame ${arrive}, lands frame ${land}, squeeze ${fr[peak][3].toFixed(1)} px, halved frame ${half} (${Math.round(fr[half]?.[0] - fr[arrive]?.[0])} ms)`);
  }

  /* ---------------------------------------------------------------- a two-row column (AM/PM) */
  const PER = 0;
  /* the gesture of one notch toward `dir`: that edge comes in, then pops out past its size, and is home */
  const gesture = (fr, dir) => { const [lo, hi] = span(fr, dir > 0 ? 3 : 2); return (dir > 0 ? lo < -3 && hi > 0.3 : hi > 3 && lo < -0.3) && rest(fr); };
  await hover(PER);
  const perTop = await cols.nth(PER).evaluate((sc) => sc.scrollTop);
  r = record(PER, 900); await p.mouse.wheel(0, perTop > 0 ? -36 : 36); fr = await r;
  const perEnd = await cols.nth(PER).evaluate((sc) => [sc.scrollTop, sc.scrollHeight - sc.clientHeight]);
  check('AM/PM: one notch reaches the end and still squeezes and pops (it is a turn, not a push on the end)', gesture(fr, perTop > 0 ? -1 : 1) && Math.abs(perEnd[0] - (perTop > 0 ? 0 : perEnd[1])) < 0.5,
    `top ${span(fr, 2).map((x) => x.toFixed(1))}, bottom ${span(fr, 3).map((x) => x.toFixed(1))}, at ${perEnd[0]}`);
  await settle();
  /* the same notch with its wheel event heard after its scroll: Firefox scrolls a passive wheel on the compositor, and a
     busy main thread (a runner without a GPU) hears the scroll first. The column already sits at its end when the event
     comes; it is still this turn, not a push on the end (it was taken for one: no squeeze, no pop) */
  {
    const at = () => cols.nth(PER).evaluate((sc) => sc.scrollTop);
    /* the column's far end written by the wheel itself first (a click on that row), then left by a real notch: a write
       from long ago at the place the hand scrolls back to is not the wheel's own scroll */
    const far = (await at()) > 0 ? 0 : 1, endTop = await cols.nth(PER).evaluate((sc) => sc.scrollHeight - sc.clientHeight);
    await cols.nth(PER).locator('.sg-wheel__item').nth(far).click(); await settle();
    const written = await at();
    await hover(PER); await p.mouse.wheel(0, far ? -36 : 36); await settle();
    /* until the notch has taken the column to its other end and the lens is home (no transform of its own), 3 s at
       most (was: 300 ms more) */
    await pw.until(p, ([i, to]) => { const g = document.querySelector('[data-demo="alarm"] .sg-timewheel'); return Math.abs(g.querySelectorAll('.sg-wheel__scroller')[i].scrollTop - to) < 0.5 && !g.querySelector('.sg-wheels__lens').style.transform; }, [PER, (1 - far) * endTop]);
    const back = await at(), dirA = back > 0 ? -1 : 1;
    check('AM/PM: set up, the wheel wrote the far end, and a notch left it', Math.abs(written - far * endTop) < 0.5 && Math.abs(back - (1 - far) * endTop) < 0.5, `wrote ${written}, left to ${back}`);
    r = record(PER, 900);
    await cols.nth(PER).evaluate((sc) => new Promise((res) => {
      const to = sc.scrollTop > 0 ? 0 : sc.scrollHeight - sc.clientHeight;
      sc.addEventListener('scroll', () => requestAnimationFrame(() => { sc.dispatchEvent(new WheelEvent('wheel', { deltaY: to > 0 ? 36 : -36, bubbles: true })); res(); }), { once: true });
      sc.scrollTop = to;
    }));
    fr = await r;
    check('AM/PM: a notch whose wheel event comes after its scroll still squeezes and pops', gesture(fr, dirA) && Math.abs((await at()) - far * endTop) < 0.5, `top ${span(fr, 2).map((x) => x.toFixed(1))}, bottom ${span(fr, 3).map((x) => x.toFixed(1))}`);
    await settle();
    /* and late the other way: the event first, its scroll 250 ms on, after the wheel has settled (140 ms) */
    const from = await at(), dirB = from > 0 ? -1 : 1;
    r = record(PER, 1100);
    await cols.nth(PER).evaluate((sc) => new Promise((res) => {
      const to = sc.scrollTop > 0 ? 0 : sc.scrollHeight - sc.clientHeight;
      sc.dispatchEvent(new WheelEvent('wheel', { deltaY: to > 0 ? 36 : -36, bubbles: true }));
      setTimeout(() => { sc.scrollTop = to; res(); }, 250);
    }));
    fr = await r;
    check('AM/PM: a notch whose scroll comes 250 ms after its wheel event still squeezes and pops', gesture(fr, dirB) && (await at()) !== from, `top ${span(fr, 2).map((x) => x.toFixed(1))}, bottom ${span(fr, 3).map((x) => x.toFixed(1))}`);
    await settle();
  }

  /* ---------------------------------------------------------------- an alarm that is off */
  const sw = p.locator('[data-demo="alarm"]').getByRole('switch');   /* the demo's one switch */
  if (await sw.isChecked()) await sw.click();
  /* until the wheel is marked disabled (was: 300 ms) */
  await pw.until(p, () => document.querySelector('[data-demo="alarm"] .sg-wheel__scroller')?.getAttribute('aria-disabled') === 'true');
  const offTop = await cols.nth(MIN).evaluate((sc) => sc.scrollTop);
  /* 400 ms after the wheel and after the drag: fixed, the time in which it must not turn */
  await hover(MIN); await p.mouse.wheel(0, 100); await p.waitForTimeout(400);
  const mb = await cols.nth(MIN).boundingBox();
  await p.mouse.down(); await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2 - 80, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(400);
  const offState = await p.locator('[data-demo="alarm"]').evaluate((d) => ({
    tabbable: [...d.querySelectorAll('.sg-wheel__scroller')].some((x) => x.tabIndex >= 0),
    ariaDisabled: d.querySelector('.sg-wheel__scroller').getAttribute('aria-disabled'),
    weekdays: [...d.querySelectorAll('.sg-weekday')].every((x) => x.disabled),
  }));
  check('alarm off: the wheel does not turn (wheel, drag), leaves the tab order, and the weekdays are disabled', (await cols.nth(MIN).evaluate((sc) => sc.scrollTop)) === offTop && !offState.tabbable && offState.ariaDisabled === 'true' && offState.weekdays, JSON.stringify(offState));
  /* until the wheel is no longer marked disabled (was: 300 ms) */
  await sw.click(); await pw.until(p, () => document.querySelector('[data-demo="alarm"] .sg-wheel__scroller')?.getAttribute('aria-disabled') !== 'true');
  await hover(MIN); await p.mouse.wheel(0, 36); await settle();
  check('alarm on again: the wheel turns', (await cols.nth(MIN).evaluate((sc) => sc.scrollTop)) !== offTop);

  /* ---------------------------------------------------------------- calm, reduced motion */
  await set({ 'data-sg-motion': 'calm' }); await hover(MIN);
  r = record(MIN, 900); for (let i = 0; i < 4; i++) { await p.mouse.wheel(0, 50); await p.waitForTimeout(30); } fr = await r;
  check('calm: the lens does not squeeze', fr.every((x) => !x[4]));
  await settle();
  await set({ 'data-sg-motion': 'lively', 'data-sg-reduce-motion': 'true' });
  r = record(MIN, 900); await p.mouse.wheel(0, 50); fr = await r;
  const after = fr.filter((x) => x[0] > stopAt(fr));
  check('reduced motion: the lens does not squeeze', fr.every((x) => !x[4]));
  check('reduced motion: the wheel lands on its row with no spring (one jump)', Math.abs(fr.at(-1)[1] / 36 - Math.round(fr.at(-1)[1] / 36)) < 0.01 && new Set(after.map((x) => x[1])).size <= 1, `${new Set(fr.map((x) => Math.round(x[1]))).size} positions`);
  await set({ 'data-sg-reduce-motion': null });
});
