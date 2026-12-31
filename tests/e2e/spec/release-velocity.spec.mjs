// What follows a drag takes the hand's speed (design-language.md 5): a Sheet, a Drawer and the NavigationStack, let
// go part way at a slow, a medium and a fast pace, on both sides of the threshold, with real touch input. Every frame
// (requestAnimationFrame) the panel's place is read with its time, and set against the curve worked out here, apart
// from the components, from the finger's own pointer events:
//   · a spring back, or the stack's pop: the spring (the personality's smooth) released with v0 = the drawn speed
//     over the distance left, signs kept;
//   · a swipe dismissal: an ease-in, cubic-bezier(0.4, 0.4·m, 1, 1) over T = min(260 ms, D / v), m = v·T / D, D the
//     distance left to the offscreen place.
// Each drag is first checked as input: the browser did not cancel it, and the speed and side of the threshold it
// was let go at are the ones the case meant (a slow machine delivering a flick too slowly fails that check, not the
// motion's). Then: the motion starts where the finger let go (≤ 1 px), the first three frames that move (fewer when
// the motion ends sooner) each lie within max(1 px, 15 % of the frame's predicted travel) of that curve, the first
// of them comes soon after the release (no stall), and an exit never goes slower than the release speed. Also: a
// right-to-left stack, a stack page held at its start (no motion), and a sheet re-opened during a seeded exit.
// The springs and the exit's time are read from the built packages (tokens, core); the curves are worked out here.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/release-velocity.spec.mjs (Chromium only: CDP touch; after a
//   build); or by hand against a served docs build, one case:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/release-velocity -g 'drawer' --trace on
//   (Q for settings: ?motion= picks the personality and is kept; every test names its language (Korean, the labels
//   it presses) and leaves Q's reduced motion out, as the suite was not for reduced motion)
// covers: overlays, navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Sheet, Drawer, NavigationStack   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on a
// page of its own, an iPhone 13 context as the suite's: the sheet's six cases, the drawer's five (on a fresh docs page
// now, not after the sheet's), the navigation stack's (its cases, the page held at its start and the two right to left,
// in the suite's order: each starts from where the one before left the stack) and the sheet re-opened during a seeded
// exit. The checks are the suite's own lines, with the same names. Every test skips outside Chromium (the suite ran in
// Chromium only: CDP touch). The drawer's open step keeps its diagnostics exactly (FLAKES.md, the drawer tap): the
// events that reached the page, their times, what was under the button at the timeout and the page's own errors, then a
// second try. Before each tap it now waits until the page's scroll and the button's box have held for 5 frames (2 s at
// most): a tap that lands on a page still scrolling is spent by Chromium on stopping the scroll, with no click (CI, PR
// #560: every touch event on the button at scrollY 908, no click). What can scroll the page just before it: the scroll
// into view the step itself makes, and a fling left by a touch drag before it (in the suite, the sheet's flicks on the
// same page; on a re-open, the drawer's own flick that closed it). Waits replaced by what they waited for: the page's
// 1.2 s after loading (until a demo is there and the page is still, pw.quiet); 1 s after opening the sheet or the
// drawer and 0.9 s after a push (until its motion has ended and the page is still; the stack until it is no longer
// marked as moving); 0.8 s after Escape (until the panel has left the page); 0.3 s after turning the page right to left
// (until still); a 200 ms tail after a panel's motions end (until still); and 60 ms between setting up the recorder and
// the first touch (until its listeners are in, marked by the recorder). Left fixed, each with its reason: the drag's
// pace (a move every ~8 ms by the clock), which is the gesture whose speed is measured; and the recorder's own windows
// (900 ms of frames after the release, 60 ms for the re-open, its 8 s deadline), which are the measurement. The page
// errors of every test are checked together at the end of the run (line-reporter.mjs); the drawer's diagnostics still
// list the page's own.
import { test, check, skip, engine, withQ, pw, hook } from '../fixtures.mjs';
import { motions } from '../../../packages/tokens/dist/index.js';
import { timing } from '../../../packages/core/dist/index.js';

const Q = process.env.Q || '';
/* the personality Q picks is kept (the suite ran under it); the language and reduced motion are the test's own */
const PERSONALITY = /[?&]motion=(\w+)/.exec(Q)?.[1];
const url = (id) => `${pw.GALLERY}/${withQ(`lang=ko${PERSONALITY ? `&motion=${PERSONALITY}` : ''}`)}#/${id}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* a page of its own, as the suite's: an iPhone 13, its CDP session for touch, its page errors for the drawer's notes */
const phone = async (newPage) => {
  const p = await newPage({ ...pw.devices['iPhone 13'] });
  const cdp = await p.context().newCDPSession(p);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  return { p, cdp, errs };
};
/* until the page's demos are there and it is still (was: 1.2 s after loading) */
const go = async (p, id) => {
  await p.goto(url(id));
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 });
  await pw.quiet(p, { max: 3600 });
};
/* until the element's own motions have ended (a spring seeded with a fast release can run longer than at rest; 4 s at
   most, as the suite polled), then until the page is still (was: a 200 ms tail) */
const rest = async (p, sel) => {
  await pw.until(p, (s) => { const e = document.querySelector(s); return !e || !e.getAnimations().some((a) => a.playState === 'running'); }, sel, { max: 4000 });
  await pw.quiet(p);
};
/* Escape, then until the panel has left the page and it is still (was: 800 ms) */
const escape = async (p, sel) => {
  await p.keyboard.press('Escape');
  await p.locator(sel).first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => {});
  await pw.quiet(p);
};

/* the spring's parameters and the exit's time from the built packages; the curves are written out here, apart from
   the library's own */
/* read when a curve is worked out (in a test), not at collection: an unknown ?motion= fails the test, not the file */
const smooth = () => { const m = motions[PERSONALITY ?? 'lively']; if (!m) throw new Error(`no personality ${PERSONALITY} in @satin-glass/tokens`); return m.smooth; };
/* the navigation stack's: the smooth one, its damping halfway to the gentle one's (#610 R-123) */
const glide = () => { const m = motions[PERSONALITY ?? 'lively']; return { response: smooth().response, damping: (m.smooth.damping + m.gentle.damping) / 2 }; };
const springAt = ({ response, damping }, t, v0) => {
  const w = (2 * Math.PI) / response;
  if (damping >= 1) return 1 - Math.exp(-w * t) * (1 + (w - v0) * t);
  const wd = w * Math.sqrt(1 - damping * damping);
  return 1 - Math.exp(-damping * w * t) * (Math.cos(wd * t) + ((damping * w - v0) / wd) * Math.sin(wd * t));
};
/* cubic-bezier(x1, y1, 1, 1) at x, by bisection on its parameter */
const bezierAt = (x1, y1, x) => {
  if (x <= 0) return 0; if (x >= 1) return 1;
  const c = (a, b, s) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  let lo = 0, hi = 1;
  for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (c(x1, 1, m) < x) lo = m; else hi = m; }
  return c(y1, 1, (lo + hi) / 2);
};
const SHEET_OUT = timing.sheetOut;

/* In the page, before each drag: the finger's speed worked out from its pointer events as the drag helper does (an
   average of 0.6 old + 0.4 new per move, none after an 80 ms pause), where the panel was let go, and every frame's
   time and place along the axis, with the start time of the motion that follows. `window.__recordArmed` is set once
   its listeners are in (or it has found no panel), for the drag to start after */
const RECORD = `(sel, axis, ms, deadline) => new Promise((resolve) => {
  const el = document.querySelector(sel); if (!el) { window.__recordArmed = true; resolve(null); return; }
  let ended = false;
  /* its own deadline, on a timer (not on frames, which a stalled page stops drawing): a release that never came ends
     the recording, reported */
  const timer = setTimeout(() => { const { a: _a, ...info } = anim ?? {}; done({ timedOut: true, up, frames, anim: anim ? info : null }); }, deadline);
  const done = (r) => { if (ended) return; ended = true; clearTimeout(timer);
    removeEventListener('pointerdown', down, true); removeEventListener('pointermove', move, true); removeEventListener('pointerup', release, true); removeEventListener('pointercancel', cancel, true); delete el.animate;
    resolve(r); };
  const at = (e) => { const m = new DOMMatrixReadOnly(getComputedStyle(e).transform === 'none' ? undefined : getComputedStyle(e).transform); return axis === 'x' ? m.m41 : m.m42; };
  const inline = (e) => { const m = /(-?[\\d.]+)px/.exec(e.style.transform || ''); return m ? +m[1] : 0; };
  let lx = 0, ly = 0, lt = 0, vx = 0, vy = 0, id = null, up = null, anim = null, motions = 0;
  const frames = [];
  const down = (e) => { if (id !== null) return; id = e.pointerId; lx = e.clientX; ly = e.clientY; lt = e.timeStamp; vx = vy = 0; };
  const move = (e) => { if (e.pointerId !== id) return; const dt = Math.max(1, e.timeStamp - lt);
    vx = 0.6 * vx + 0.4 * ((e.clientX - lx) / dt) * 1000; vy = 0.6 * vy + 0.4 * ((e.clientY - ly) / dt) * 1000;
    lx = e.clientX; ly = e.clientY; lt = e.timeStamp; };
  /* capture on the window, added before the drag's own listeners: this runs before the release is handled */
  const release = (e) => { if (e.pointerId !== id) return; const paused = e.timeStamp - lt > 80;
    up = { t: e.timeStamp, v: paused ? 0 : axis === 'x' ? vx : vy, inline: inline(el), drawn: at(el), size: axis === 'x' ? el.offsetWidth : el.offsetHeight, paused }; up.seen = performance.now(); };
  /* when each of the panel's motions was asked for: with the release seen (its readings above done), it parts the
     component's work, between the two, from the browser's, after it */
  const asked = new WeakMap();
  el.animate = (...args) => { const t = performance.now(), a = Element.prototype.animate.apply(el, args); asked.set(a, t); return a; };
  /* the browser took the gesture: reported as such, not waited on */
  const cancel = (e) => { if (e.pointerId !== id) return; done({ cancelled: true, frames }); };
  addEventListener('pointerdown', down, true); addEventListener('pointermove', move, true); addEventListener('pointerup', release, true); addEventListener('pointercancel', cancel, true);
  window.__recordArmed = true;
  const tick = (t) => {
    const a = el.getAnimations().find((x) => x.effect?.getKeyframes?.().some((k) => 'transform' in k));
    if (up && a && a !== anim?.a) {
      const k = a.effect.getKeyframes(), tm = a.effect.getTiming();
      let fromAt = null; try { const m = new DOMMatrixReadOnly(k[0].transform === 'none' ? undefined : k[0].transform); fromAt = axis === 'x' ? m.m41 : m.m42; } catch { /* not a plain translation */ }
      anim = { a, n: ++motions, asked: asked.get(a), found: t, from: k[0].transform, fromAt, to: k.at(-1).transform, duration: tm.duration, easing: String(tm.easing).slice(0, 60) };
    }
    if (anim && anim.a.startTime !== null) anim.start = anim.a.startTime;
    frames.push({ t, x: el.isConnected ? at(el) : null });
    const { a: _a, ...info } = anim ?? {};
    if (up && t - up.t > ms) { done({ up, frames, anim: anim ? info : null }); return; }
    if (ended) return;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})`;

/* a touch drag along a path of [dx, dy, px/s] legs, paced by the clock (a move every ~8 ms: fixed, the gesture
   itself), let go at once after the last move (no pause, which would carry no speed) */
const touch = (cdp, type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
async function drag(cdp, x0, y0, legs) {
  let x = x0, y = y0;
  await touch(cdp, 'touchStart', x, y);
  for (const [dx, dy, speed] of legs) {
    const sx = x, sy = y, dur = (Math.hypot(dx, dy) / speed) * 1000, t0 = performance.now();
    for (;;) {
      await sleep(8);
      const f = Math.min(1, (performance.now() - t0) / dur);
      x = sx + dx * f; y = sy + dy * f;
      await touch(cdp, 'touchMove', x, y);
      if (f >= 1) break;
    }
  }
  await touch(cdp, 'touchEnd', x, y);
}

/* the recorded frames set against the predicted curve. `curve(t)`: the place at t s after the motion's start;
   `exit`: the dismissal's speed is checked too (never under the release speed, `v`) */
function judge(name, rec, { curve, from, exit, exitMs, v, info }) {
  if (!rec || !rec.up) { check(`${name}: recorded`, false, 'no release seen'); return; }
  const { up, frames, anim } = rec;
  if (!anim || anim.start == null) { check(`${name}: a motion follows the release`, false, JSON.stringify({ up, anim, frames: frames.filter((f) => f.t > up.t).slice(0, 12) })); return; }
  /* the handoff: the motion starts where the finger let go */
  const start = anim.fromAt ?? NaN, handoff = Math.abs(start - from);
  const after = frames.filter((f) => f.t > up.t && f.x !== null);
  const moving = [];
  let prev = { t: anim.start, x: curve(0) };
  for (const f of after) {
    if (f.t <= anim.start || Math.abs(f.x - from) <= 0.1) continue;
    const want = curve((f.t - anim.start) / 1000), travel = Math.abs(want - prev.x);
    moving.push({ dt: +(f.t - up.t).toFixed(1), at: +f.x.toFixed(2), want: +want.toFixed(2), off: +Math.abs(f.x - want).toFixed(2), tol: +Math.max(1, 0.15 * travel).toFixed(2) });
    prev = { t: f.t, x: want };
    if (moving.length === 3) break;
  }
  /* fewer than three when the motion is over (the panel gone) before three frames were drawn */
  const need = Math.min(3, Math.max(1, after.filter((f) => f.t > anim.start).length));
  const firstAfter = moving[0]?.dt ?? Infinity;
  check(`${name}: the motion starts where the finger let go (≤ 1 px)`, handoff <= 1, `released at ${from.toFixed(2)}, starts at ${start} (${anim.from}), ${anim.duration} ms, ${anim.easing}…`);
  check(`${name}: the first ${need === 3 ? 'three' : need} moving frames follow the curve`, moving.length >= need && moving.every((m) => m.off <= m.tol), `${info} · ${JSON.stringify(moving)}`);
  /* within a few of this machine's frames (a CI runner draws slower than a laptop, and React's commit and effects take
     their frames first): from the page seeing the release, the motion is asked for within 3 frames (the component's own
     work), has started within 5 and drawn its first step within 6. A stall, the thing this guards, is far longer. Timed
     from when the page saw the release, not from the touch's own time: on a busy runner the event itself came 47 ms
     late, and the motion was asked for within the same millisecond. How late it may come has a bound of its own
     (100 ms): a page held up by the drag's own work sees it late too */
  const near = frames.filter((f) => Math.abs(f.t - up.t) <= 250), gaps = near.slice(1).map((f, i) => f.t - near[i].t).sort((a, b) => a - b);
  /* the frame time around the release, between 16.7 and 33.4 ms: a slower machine earns a little room, a stall none */
  const frame = Math.min(33.4, Math.max(16.7, gaps[gaps.length >> 1] || 16.7));
  /* where the time went, for a late one: the release seen by the page, the motion asked for (the component's work is
     before it), the first frame that has it, and the frames up to the first that moves (12 at most) */
  const ms = (t) => (t === undefined ? '–' : +(t - up.t).toFixed(1)), drawn = frames.filter((f) => f.t > up.t && ms(f.t) <= firstAfter).slice(0, 12).map((f) => ms(f.t));
  const spent = `release seen at ${ms(up.seen)} ms, motion asked for at ${ms(anim.asked)} ms, in the frame at ${ms(anim.found)} ms${anim.n > 1 ? ` (motion ${anim.n} since the release)` : ''}, frames at ${drawn.join(', ')} ms`;
  check(`${name}: it moves soon after the release (no stall)`, up.seen - up.t <= 100 && anim.asked - up.seen <= 3 * frame && up.t + firstAfter - up.seen <= 6 * frame && anim.start - up.seen <= 5 * frame, `${ms(up.seen) > 100 ? 'the release came late; ' : ''}first moving frame ${firstAfter} ms, motion starts ${(anim.start - up.t).toFixed(1)} ms after the release (frame ${frame.toFixed(1)} ms) · ${spent}`);
  if (exit) {
    /* frame to frame, from the release point at the motion's start, until it is all but out: never slower than the
       release. A sample that reaches the end counts only as the first (an exit over within one frame), timed by the
       exit's own length when that is shorter than the frame (it stood still at the end for the rest) */
    const out = [];
    let last = { t: anim.start, x: from };
    for (const f of after) {
      if (f.t <= anim.start) continue;
      /* a frame drawn before the motion's first tick still shows the release point: not a sample (the next one spans it) */
      if (!out.length && Math.abs(f.x - from) < 0.05) continue;
      const end = Math.abs(exit - f.x) <= 0.5, dt = end ? Math.min(f.t - last.t, Math.max(1, anim.start + exitMs - last.t)) : f.t - last.t;
      if (!end || !out.length) out.push({ dt: +(f.t - up.t).toFixed(1), speed: Math.round(((f.x - last.x) * Math.sign(exit - from)) / (dt / 1000)), ...(end ? { end: true } : {}) });
      last = f;
      if (end) break;
    }
    check(`${name}: the exit never goes slower than the release (${Math.round(v)} px/s)`, out.length > 0 && out.every((o) => o.speed >= 0.9 * v), JSON.stringify(out));
  }
}

/* the recording runs in the page until it is done (not awaited here); `armed` resolves once its listeners are in */
const record = (p, sel, axis, ms = 900, deadline = 8000) => p.evaluate(`(${RECORD})(${JSON.stringify(sel)}, ${JSON.stringify(axis)}, ${ms}, ${deadline})`);
/* `{ rec }`: the recording, still running (wrapped, so that awaiting this waits for the arming, not the recording) */
const startRecording = async (p, sel, axis, ms) => {
  await p.evaluate(() => { window.__recordArmed = false; });
  const rec = record(p, sel, axis, ms);
  rec.catch(() => {});   /* awaited by the caller; a page closed under it is reported there */
  await p.waitForFunction(() => window.__recordArmed === true, null, { timeout: 5000 });
  return { rec };
};
/* the drag as input, before its motion is judged: not cancelled, let go in time, on the side of the threshold the
   case meant, at about the speed it asked for (a quarter to twice: the drag helper's average lags a short flick).
   False: the case is reported as an input failure and its motion not judged */
function delivered(name, rec, { closes, wantClose, speed, v }, tries = []) {
  const before = tries.length ? `; tried before at ${tries.join(', ')} px/s` : '';
  if (!rec) { check(`${name}: input: the panel was there to drag`, false, before); return false; }
  if (rec.cancelled) { check(`${name}: input: the browser did not cancel the gesture`, false, 'pointercancel' + before); return false; }
  if (!rec.up) { check(`${name}: input: the release was seen`, false, (rec.timedOut ? 'the recording reached its deadline' : '') + before); return false; }
  /* a drag of a few px gives the estimator too few moves to recover its speed: its side of the threshold counts, and
     that it still carried some speed (100 px/s), or a dropped seed would pass as a spring from rest */
  const ratio = speed ? Math.abs(v) / speed : 1, fine = closes === wantClose && ratio >= 0.25 && ratio <= 2 && (speed || Math.abs(v) >= 100);
  check(`${name}: input: let go ${wantClose ? 'past' : 'short of'} the threshold${speed ? `, at about ${speed} px/s` : ''}`, fine, `delivered ${Math.round(v)} px/s (${ratio.toFixed(2)}×), ${closes ? 'past' : 'short of'} the threshold${rec.up.paused ? ', after a pause' : ''}${before}`);
  return fine;
}
/* a flick held back: a case that dismisses by its speed alone (asked at twice the speed limit or more) whose release
   the page saw, not cancelled, under that limit (a loaded runner sends the touch moves late: a flick asked at
   2000 px/s came at 876). Read from the pointer events alone (`up.v`, the page's reading, not the panel's place),
   it is tried again, up to twice more, the earlier speeds logged; a panel that could not be put back ends the tries */
const heldBack = (rec, { wantClose, speed, limit }) => !!rec?.up && !rec.cancelled && !rec.timedOut && wantClose && !!speed
  && speed >= 2 * limit && Math.abs(rec.up.v) <= limit;
/* the drag and the recording together; the recording is set up first */
async function measure(p, cdp, sel, axis, start, legs) {
  const { rec } = await startRecording(p, sel, axis);
  await drag(cdp, start.x, start.y, legs);
  return rec;
}

const SKIP = 'the suite ran in Chromium only: CDP touch';

/* the sheet, by its grabber; open: until its entrance has ended and the page is still (was: 1 s) */
const openSheet = async (p) => {
  const btn = hook(p.locator('[data-demo="dialogs-sheets"]'), 'button', 'edit-place'); await btn.scrollIntoViewIfNeeded(); await btn.tap();
  await p.locator('.sg-sheet__grabber').waitFor({ timeout: 5000 }).catch(() => {});
  await rest(p, '.sg-sheet');
  const g = await p.locator('.sg-sheet__grabber').boundingBox();
  return { x: g.x + g.width / 2, y: g.y + g.height / 2, h: await p.locator('.sg-sheet').evaluate((e) => e.offsetHeight) };
};

/* ================================================================ sheet (by its grabber) */
test('sheet: let go at three paces, on both sides of the threshold', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('release velocity · sheet', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'overlays');
  let s = await openSheet(p);
  const cases = [
    /* [name, legs (h: the sheet's height), dismissed] */
    ['slow, short: springs back', (h) => [[0, Math.min(70, h * 0.2), 150]], false],
    ['medium, short: springs back', (h) => [[0, Math.min(110, h * 0.25), 550]], false],
    ['fast flick back up: springs back past rest and settles', (h) => [[0, Math.min(120, h * 0.25), 300], [0, -Math.min(90, h * 0.2), 1500]], false],
    ['slow, past the threshold: closes', (h) => [[0, h * 0.42, 300]], true],
    ['medium, past the threshold: closes', (h) => [[0, h * 0.36, 700]], true],
    /* a run-up the other way first, so the fast leg is long enough for the velocity estimate on a slow runner */
    ['fast flick: closes', () => [[0, -30, 400], [0, 140, 2400]], true],
  ];
  for (const [label, legs, dismissed] of cases) {
    const tries = [];
    let rec, up, r, v, leg;
    for (;;) {
      if (!(await p.locator('.sg-sheet').count())) s = await openSheet(p);
      rec = await measure(p, cdp, '.sg-sheet', 'y', s, legs(s.h));
      up = rec?.up ?? { inline: 0, v: 0, size: 1 };
      r = up.inline; v = up.v;   /* down the screen 1:1 while the sheet is below its rest */
      leg = legs(s.h).at(-1);
      if (tries.length >= 2 || !heldBack(rec, { wantClose: dismissed, speed: Math.abs(leg[2]), limit: 900 })) break;
      await rest(p, '.sg-sheet'); if (await p.locator('.sg-sheet').count()) await escape(p, '.sg-sheet');
      if (await p.locator('.sg-sheet').count()) break;
      tries.push(Math.round(v));
    }
    if (!delivered(`sheet ${label}`, rec, { closes: r > 0.3 * up.size || v > 900, wantClose: dismissed, speed: Math.abs(leg[2]), v }, tries)) { await rest(p, '.sg-sheet'); if (await p.locator('.sg-sheet').count()) await escape(p, '.sg-sheet'); continue; }
    if (dismissed) {
      const D = up.size + 24 - r, T = Math.min(SHEET_OUT / 1000, D / v), m = (v * T) / D;
      judge(`sheet ${label}`, rec, { from: r, curve: (t) => r + D * bezierAt(0.4, 0.4 * m, t / T), exit: r + D, exitMs: T * 1000, v, info: `v ${Math.round(v)} px/s, D ${D.toFixed(1)} px, T ${(T * 1000).toFixed(0)} ms, m ${m.toFixed(3)}` });
    } else {
      /* above its rest the sheet resists (drawn at 2√|dy|): it moves at v / √|dy| there */
      const drawnV = r > 0 ? v : v / Math.sqrt(Math.max(0.25, (r / 2) ** 2));
      const v0 = drawnV / (0 - r);
      judge(`sheet ${label}`, rec, { from: r, curve: (t) => r + (0 - r) * springAt(smooth(), t, v0), info: `v ${Math.round(v)} px/s, from ${r.toFixed(1)} px, v0 ${v0.toFixed(2)}/s` });
    }
    await rest(p, '.sg-sheet');
    check(`sheet ${label}: ends ${dismissed ? 'closed' : 'open, at rest'}`, dismissed
      ? (await p.locator('.sg-sheet').count()) === 0
      : (await p.locator('.sg-sheet').evaluate((e) => getComputedStyle(e).transform === 'none' && !e.style.transform)));
  }
});

/* ================================================================ drawer (sideways, by its header, toward its edge) */
const openDrawer = async (p, errs) => {
  const btn = hook(p.locator('[data-demo="drawer"]'), 'button', 'open-filters'), title = p.locator('.sg-drawer .sg-drawer__title');
  /* a tap that opened nothing (in CI only, four times by 7c36e56, never reproduced; FLAKES.md): reported with the
     events that reached the page as they came (where, on what, and when the page handled them, in ms from the first),
     what is under the button's middle at the timeout and any page errors, then tried once more; after two misses the
     drawer's cases are skipped, failed, and the rest run. The times are there to tell a tap held long by a stalled
     runner from one that Chromium dropped: a touch held 50–700 ms still clicks here (macOS, headless), so a long hold
     alone does not explain a miss. Added once a page: a second call (the drawer re-opened) would log each event
     twice */
  await p.evaluate(() => { if (window.__taps) return; window.__taps = []; for (const k of ['touchstart', 'touchend', 'touchcancel', 'pointerdown', 'pointerup', 'pointercancel', 'contextmenu', 'click']) addEventListener(k, (e) => { const pt = e.changedTouches?.[0] ?? e; window.__taps.push({ at: performance.now(), k, s: `${k}@${Math.round(pt.clientX)},${Math.round(pt.clientY)}:${e.target?.className || e.target?.tagName}` }); }, true); });
  /* the events, timed from the first; and how far apart the page handled touchstart and touchend (not how long the
     finger was down: a busy main thread widens it too) */
  const taps = () => p.evaluate(() => { const t0 = window.__taps[0]?.at ?? 0, at = (k) => window.__taps.find((x) => x.k === k)?.at; return { events: window.__taps.map((x) => `${x.s}+${Math.round(x.at - t0)}`), apart: at('touchend') !== undefined && at('touchstart') !== undefined ? Math.round(at('touchend') - at('touchstart')) : null }; });
  for (let i = 0; i < 2; i++) {
    await btn.scrollIntoViewIfNeeded();
    /* a tap that lands while the page still scrolls (a fling left by a touch drag before it, or the scroll into view
       just made) is spent by Chromium on stopping the scroll, with no click (CI, scrollY 908: every touch event on the
       button, no click): until the page's scroll and the button's box have not changed for 5 frames, 2 s at most */
    const steady = await btn.evaluate((b) => new Promise((done) => {
      const t0 = performance.now(), read = () => { const r = b.getBoundingClientRect(); return `${scrollX},${scrollY},${r.x},${r.y},${r.width},${r.height}`; };
      let last = read(), same = 0;
      const f = () => { const now = read(); same = now === last ? same + 1 : 0; last = now; if (same >= 5) done(true); else if (performance.now() - t0 > 2000) done(false); else requestAnimationFrame(f); };
      requestAnimationFrame(f);
      setTimeout(() => done(false), 2100);   /* no frames at all: the cap still holds */
    }));
    if (!steady) console.log('  (drawer: the page or its button still moved 2 s after the scroll into view; tapping anyway)');
    await p.evaluate(() => { window.__taps.length = 0; });
    await btn.tap();
    if (await title.waitFor({ timeout: 3000 }).then(() => true, () => false)) {
      /* until its entrance has ended and the page is still (was: 1 s) */
      await rest(p, '.sg-drawer');
      const t = await title.boundingBox();
      if (t) return { x: t.x + Math.min(40, t.width / 2), y: t.y + t.height / 2, w: await p.locator('.sg-drawer').evaluate((e) => e.offsetWidth) };
    }
    check(`drawer: a tap on its button opens it (try ${i + 1})`, false, JSON.stringify(await btn.evaluate((b) => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return { scrollY, box: [r.x, r.y, r.width, r.height].map(Math.round), atTimeout: String(hit?.className || hit?.tagName), onIt: !!hit && b.contains(hit), dialogs: document.querySelectorAll('[role=dialog]').length }; })) + ` · ${JSON.stringify(await taps())} · page errors: ${JSON.stringify(errs.slice(0, 3))}`);
  }
  return null;
};
test('drawer: let go at three paces, on both sides of the threshold', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('release velocity · drawer', SKIP);
  const { p, cdp, errs } = await phone(newPage);
  await go(p, 'overlays');
  let d = await openDrawer(p, errs);
  const cases = [
    ['slow, short: springs back', (w) => [[Math.min(60, w * 0.18), 0, 150], false]],
    ['medium, short: springs back', (w) => [[Math.min(90, w * 0.24), 0, 550], false]],
    ['slow, past the threshold: closes', (w) => [[w * 0.42, 0, 300], true]],
    ['medium, past the threshold: closes', (w) => [[w * 0.36, 0, 700], true]],
    /* short: the release speed (over 900 px/s) alone dismisses. A run-up away from the edge first, so the fast leg is long
       enough for the drag's velocity estimate to see its speed */
    ['fast flick: closes', () => [[[-50, 0, 500], [140, 0, 2000]], true]],
  ];
  for (const [label, make] of cases) {
    const tries = [];
    let rec, up, r, v, leg, dismissed;
    for (;;) {
      if (d && !(await p.locator('.sg-drawer').count())) d = await openDrawer(p, errs);
      if (!d) break;
      const [legs0, dis] = make(d.w), legs = Array.isArray(legs0[0]) ? legs0 : [legs0];
      dismissed = dis; leg = legs[legs.length - 1];
      rec = await measure(p, cdp, '.sg-drawer', 'x', d, legs);
      up = rec?.up ?? { inline: 0, v: 0, size: 1 };
      r = up.inline; v = up.v;
      if (tries.length >= 2 || !heldBack(rec, { wantClose: dismissed, speed: leg[2], limit: 900 })) break;
      await rest(p, '.sg-drawer'); if (await p.locator('.sg-drawer').count()) await escape(p, '.sg-drawer');
      if (await p.locator('.sg-drawer').count()) break;
      tries.push(Math.round(v));
    }
    if (!d) { check(`drawer ${label}: not run (the drawer did not open)`, false, tries.length ? `tried before at ${tries.join(', ')} px/s` : ''); continue; }
    if (!delivered(`drawer ${label}`, rec, { closes: r > 0.3 * up.size || v > 900, wantClose: dismissed, speed: leg[2], v }, tries)) { await rest(p, '.sg-drawer'); if (await p.locator('.sg-drawer').count()) await escape(p, '.sg-drawer'); continue; }
    if (dismissed) {
      const D = up.size + 16 - r, T = Math.min(SHEET_OUT / 1000, D / v), m = (v * T) / D;
      judge(`drawer ${label}`, rec, { from: r, curve: (t) => r + D * bezierAt(0.4, 0.4 * m, t / T), exit: r + D, exitMs: T * 1000, v, info: `v ${Math.round(v)} px/s, D ${D.toFixed(1)} px, T ${(T * 1000).toFixed(0)} ms, m ${m.toFixed(3)}` });
    } else {
      const v0 = v / (0 - r);
      judge(`drawer ${label}`, rec, { from: r, curve: (t) => r + (0 - r) * springAt(smooth(), t, v0), info: `v ${Math.round(v)} px/s, from ${r.toFixed(1)} px, v0 ${v0.toFixed(2)}/s` });
    }
    await rest(p, '.sg-drawer');
    check(`drawer ${label}: ends ${dismissed ? 'closed' : 'open, at rest'}`, dismissed
      ? (await p.locator('.sg-drawer').count()) === 0
      : (await p.locator('.sg-drawer').evaluate((e) => getComputedStyle(e).transform === 'none' && !e.style.transform)));
  }
});

/* ================================================================ navigation stack (a swipe from the leading edge) */
test('navigation stack: swiped back at three paces, held at its start, right to left', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('release velocity · navigation stack', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'lists');
  const n = p.locator('[data-demo=nav-stack]');
  await n.scrollIntoViewIfNeeded();
  const pages = () => n.locator('.sg-nav__page').count();
  /* until the pushed page is there and the stack no longer marked as moving (4 s at most), then still (was: 900 ms) */
  const push = async () => {
    await hook(n, 'button', 'profile-row').tap();
    await pw.until(p, () => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'); return !!s && s.querySelectorAll('.sg-nav__page').length >= 2 && !s.hasAttribute('data-moving'); }, null, { max: 4000 });
    await pw.quiet(p);
  };
  await push();
  const box = await n.boundingBox(), W = await n.locator('.sg-nav').evaluate((e) => e.clientWidth);
  const at = { x: box.x + 8, y: box.y + box.height / 2 };
  const cases = [
    ['slow, short: springs back', [[W * 0.2, 0, 150]], false],
    ['medium, short: springs back', [[W * 0.25, 0, 420]], false],
    ['quick, under 16 px: springs back, carried on a little first', [[14, 0, 600]], false],
    ['slow, past 40 %: pops', [[W * 0.55, 0, 250]], true],
    ['medium, past 40 %: pops', [[W * 0.5, 0, 700]], true],
    ['fast flick: pops', [[W * 0.25, 0, 1800]], true],
  ];
  const sel = '[data-demo=nav-stack] .sg-nav__page[data-depth="1"]';
  /* one case: positions on screen (right to left, the page moves the other way: everything times side) */
  const swipeCase = async (label, legs, popped, dir = 1) => {
    const start = dir > 0 ? at : { x: box.x + box.width - 8, y: at.y };
    const leg = legs.at(-1), speed = Math.hypot(leg[0], leg[1]) < 20 ? null : leg[2], to = popped ? W * dir : 0;
    const tries = [];
    let rec, up, r, x0, v;
    for (;;) {
      if ((await pages()) < 2) await push();
      rec = await measure(p, cdp, sel, 'x', start, legs.map(([dx, dy, sp]) => [dx * dir, dy, sp]));
      up = rec?.up ?? { inline: 0, v: 0 };
      r = up.inline; x0 = r * dir;   /* how far it was drawn, in the stack's own direction */
      v = x0 > 0 && x0 < W ? up.v : 0;
      if (tries.length >= 2 || !heldBack(rec, { wantClose: popped, speed, limit: 500 })) break;
      await rest(p, sel);
      /* put back: popped, or the page at rest where it began */
      if ((await pages()) >= 2 && await p.locator(sel).evaluate((e) => { const t = getComputedStyle(e).transform; return Math.abs(new DOMMatrixReadOnly(t === 'none' ? undefined : t).m41) > 0.5; }).catch(() => true)) break;
      tries.push(Math.round(up.v));
    }
    if (!delivered(`navigation stack ${label}`, rec, { closes: x0 > 0.4 * W || (v * dir > 500 && x0 > 16), wantClose: popped, speed, v }, tries)) { await rest(p, sel); return; }
    const v0 = v / (to - r);
    judge(`navigation stack ${label}`, rec, { from: r, curve: (t) => r + (to - r) * springAt(glide(), t, v0), info: `v ${Math.round(v)} px/s, from ${r.toFixed(1)} px to ${to}, v0 ${v0.toFixed(2)}/s` });
    await rest(p, sel);
    check(`navigation stack ${label}: ends ${popped ? 'on the page below' : 'on the page, at rest'}`, (await pages()) === (popped ? 1 : 2));
  };
  for (const [label, legs, popped] of cases) await swipeCase(label, legs, popped);

  /* held at its start: dragged in, then back past where it began, let go still moving that way; the page is pinned
     at 0 (the drag is clamped there), so it carries no speed and nothing moves */
  {
    if ((await pages()) < 2) await push();
    const rec = await measure(p, cdp, sel, 'x', at, [[60, 0, 300], [-70, 0, 900]]);   /* ends 10 px before where it began */
    const moved = rec?.up ? rec.frames.filter((f) => f.t > rec.up.t && f.x !== null).map((f) => Math.abs(f.x)) : null;
    check('navigation stack held at its start (pinned), let go moving back: it stays where it is, no motion', !!moved && rec.up.inline === 0 && Math.max(0, ...moved) <= 1 && !rec.anim,
      JSON.stringify(rec?.up ? { at: rec.up.inline, v: Math.round(rec.up.v), most: Math.max(0, ...moved).toFixed(2), anim: rec.anim } : { rec: rec && { cancelled: rec.cancelled, timedOut: rec.timedOut } }));
    await rest(p, sel);
    check('navigation stack held at its start: still on the page', (await pages()) === 2);
  }

  /* right to left: the swipe starts at the right edge and the page leaves to the left (until still: was 300 ms) */
  /* the first release after the page turns round mid-test is slow on its own (in the CI image the first case, whichever
     it is, started 45-60 ms after the release against about 28 ms for the next, and laying the page out again before
     the press did not take it away): one short swipe, checked as delivered but not judged, takes it before the cases.
     A stack mounted in a right-to-left page reads its direction then, so this is the turn, not right to left */
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
  await pw.quiet(p);
  const warm = await measure(p, cdp, sel, 'x', { x: box.x + box.width - 8, y: at.y }, [[-W * 0.25, 0, 420]]);
  await rest(p, sel);
  check('navigation stack, right to left: a first swipe after the turn is delivered', !!warm?.up && !warm.cancelled && !warm.timedOut, JSON.stringify(warm?.up ?? { cancelled: warm?.cancelled, timedOut: warm?.timedOut }));
  await swipeCase('(right to left) medium, past 40 %: pops', [[W * 0.5, 0, 700]], true, -1);
  await swipeCase('(right to left) medium, short: springs back', [[W * 0.25, 0, 420]], false, -1);
  await p.evaluate(() => { document.documentElement.dir = ''; });
});

/* reduced motion (#610 R-120): a page swiped past the threshold fades out where the finger left it, and only it moves
   under the finger */
test('navigation stack, reduced motion: a released page fades where it was let go', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('release velocity · navigation stack, reduced motion', SKIP);
  const { p, cdp } = await phone(newPage);
  await p.emulateMedia({ reducedMotion: 'reduce' });
  await go(p, 'lists');
  const n = p.locator('[data-demo=nav-stack]');
  await n.scrollIntoViewIfNeeded();
  await hook(n, 'button', 'profile-row').tap();
  await pw.until(p, () => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'); return !!s && s.querySelectorAll('.sg-nav__page').length >= 2 && !s.hasAttribute('data-moving'); }, null, { max: 4000 });
  await pw.quiet(p);
  const box = await n.locator('.sg-nav').boundingBox(), y = box.y + box.height / 2;
  await p.evaluate(() => {
    const seen = window.__fade = [], x = (e) => Math.round(new DOMMatrix(getComputedStyle(e).transform).e);
    const f = () => { const [below, top] = document.querySelectorAll('[data-demo="nav-stack"] .sg-nav__page'); if (top) { seen.push([x(top), x(below), +getComputedStyle(top).opacity]); requestAnimationFrame(f); } };
    f();
  });
  await touch(cdp, 'touchStart', box.x + 6, y);
  for (let x = 20; x <= box.width * 0.6; x += 12) { await touch(cdp, 'touchMove', box.x + 6 + x, y); await p.waitForTimeout(8); }   // fixed: the finger's pace
  await touch(cdp, 'touchEnd');
  await pw.until(p, () => document.querySelectorAll('[data-demo="nav-stack"] .sg-nav__page').length === 1, null, { max: 3000 });
  const seen = await p.evaluate(() => window.__fade), left = Math.max(...seen.map((v) => v[0])), fading = seen.filter((v) => v[2] < 0.98);
  check('reduced motion: the page fades where it was let go, and the page below never moves', left > box.width * 0.4 && fading.length > 2 && fading.every((v) => Math.abs(v[0] - left) <= 1) && seen.every((v) => v[1] === 0), JSON.stringify({ left, fading: fading.slice(0, 6) }));
});

/* ================================================================ a sheet re-opened during a seeded exit (#106) */
/* flicked away, then re-opened while it leaves: a watcher set up in the page before the release clicks the opener on
   the exit's first frame that moves (no round trip to Playwright between), and reads, in that click's own task (no
   frame between), where the entrance starts: where the exit had taken it (≤ 1 px). It ends open at rest. The watcher
   has its own time limit, and reports a sheet that was already gone */
test('sheet re-opened during a seeded exit', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('release velocity · sheet re-opened during a seeded exit', SKIP);
  const { p, cdp } = await phone(newPage);
  await go(p, 'overlays');
  const s = await openSheet(p);
  await p.evaluate(() => {
    window.__reopen = new Promise((resolve) => {
      const el = document.querySelector('.sg-sheet');
      if (!el) { resolve({ missed: 'no sheet' }); return; }
      let over = false, released = null;
      const finish = (r) => { if (over) return; over = true; clearTimeout(limit); removeEventListener('pointerup', up, true); resolve(r); };
      const limit = setTimeout(() => finish({ missed: released === null ? 'no release in 5 s' : 'no exit frame moved in 5 s' }), 5000);
      const y = () => { const t = getComputedStyle(el).transform; return new DOMMatrixReadOnly(t === 'none' ? undefined : t).m42; };
      const moving = () => el.getAnimations().find((a) => a.startTime !== null && a.effect?.getKeyframes?.().some((f) => 'transform' in f));
      const frame = () => {
        if (over) return;
        if (!el.isConnected) { finish({ missed: 'the sheet had already gone' }); return; }
        const at = y();
        if (moving() && Math.abs(at - released) > 0.5) {
          const btn = document.querySelector('.docs__page [data-demo="dialogs-sheets"] button[data-case="edit-place"]');
          if (!btn) { finish({ missed: 'no opener' }); return; }
          btn.click();
          /* React's render and effects (microtasks), no frame yet: what is read now is where the entrance starts */
          Promise.resolve().then(() => Promise.resolve()).then(() => Promise.resolve()).then(() => Promise.resolve()).then(() => {
            if (!el.isConnected) { finish({ missed: 'the sheet unmounted on re-opening', a: at }); return; }
            const k = el.getAnimations().find((x) => x.effect?.getKeyframes?.().some((f) => 'transform' in f))?.effect.getKeyframes()[0].transform;
            const start = k ? new DOMMatrixReadOnly(k === 'none' ? undefined : k).m42 : null;
            finish({ a: at, start, same: document.querySelector('.sg-sheet') === el });
          });
          return;
        }
        requestAnimationFrame(frame);
      };
      const up = () => { released = y(); requestAnimationFrame(frame); };
      addEventListener('pointerup', up, true);
    });
  });
  const { rec } = await startRecording(p, '.sg-sheet', 'y', 60);
  await drag(cdp, s.x, s.y, [[0, -30, 400], [0, 140, 3000]]);   /* with a run-up, as the fast flick above */
  const r = await rec;
  const turn = await p.evaluate(() => window.__reopen);
  check('sheet re-opened during a seeded exit: input: the flick closed it', !!r?.up && r.up.v > 900, JSON.stringify(r?.up ? { v: Math.round(r.up.v) } : { cancelled: r?.cancelled, timedOut: r?.timedOut }));
  check('sheet re-opened during a seeded exit: the entrance starts where the exit had taken it (≤ 1 px)', !turn.missed && turn.same && turn.start !== null && Math.abs(turn.start - turn.a) <= 1, JSON.stringify(turn));
  await rest(p, '.sg-sheet');
  const n = await p.locator('.sg-sheet').count();
  check('sheet re-opened during a seeded exit: it ends open, at rest', n === 1 && (await p.locator('.sg-sheet').evaluate((e) => getComputedStyle(e).transform === 'none' && !e.style.transform && getComputedStyle(e).opacity === '1')), `${n} sheet(s)`);
});
