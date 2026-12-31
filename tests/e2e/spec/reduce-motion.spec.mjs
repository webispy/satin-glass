// Reduced motion (the in-app toggle, e.g. for VDI / remote desktop, and the system setting).
// The rule is NOT "everything instant" — a control stepping through several states in a few frames reads as
// stutter. Small state changes slide briefly in one direction with no overshoot and no stretch; anything that
// travels, grows or bounces becomes a fade; the pointer light is off; progress indicators keep moving gently.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/reduce-motion.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/reduce-motion -g 'system setting badge' --trace on
//   (Q for settings, Q='?mode=dark&hc=1&rt=1': its rm=1, if given, is left out, as each test asks for reduced motion
//   its own way; SANITY=1 runs the same checks with motion NOT reduced — most should fail, proving the checks see motion)
// components: IconButton   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order, once for each way reduced motion is asked for (the in-app toggle,
// turned on in the site's settings and kept through two moves inside the app; the system setting, emulated for the
// page's context); the checks are the suite's own lines, with the same names. The waits are until
// the page is still (pw.quiet); until a docs page has replaced the one before, the setting has taken, a popover, menu,
// sheet, dialog, list, picker or viewer is open or gone, a tab chosen, a thumb at rest at its other end; a wait that
// runs out throws rather than letting the steps after it read the wrong page. Left fixed, each with its reason: a
// tap's 70 ms press, a press held 120-250 ms to read what a press-in would have shown by then, the switch's 500 ms
// watched after its release (a rebound there would show), a long press's hold, and the pointer's 16 ms steps.
// Readings taken during a motion on purpose (the slides, timed frame by frame on loop()'s clock; a fade's frames; each
// element's transforms every frame while an interaction plays, three frames at least) stay as they were, and each
// needs what it watches to be there and its action to have taken (a number changed, a panel shown, a month turned
// forward by one, the next photo in place, a section open to its full height), and what is said to fade must be seen
// to start a fade from clear (its animations, read as they start), so a check cannot pass on nothing. The charts are
// read from the moment they mount, before any frame, as a page that has settled has finished its entrances. The
// demos' words are the docs pages' own (L, from their t({ en, ko })) and the components' built-in words (words.mjs), so
// the suite reads the docs in either language (#39). The page errors of every test are checked together at the end
// of the run (line-reporter.mjs).
import { test, check, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1', without rm=1 (each test asks for reduced
   motion its own way, and the control and SANITY=1 must have it off) */
const Q = (() => { const q = new URLSearchParams(process.env.Q || ''); q.delete('rm'); const s = q.toString(); return s ? `?${s}` : ''; })();
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a step the rest of a test stands on: when it did not happen, the test ends here */
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* a docs page, loaded: until its own content has replaced the Suspense fallback (an empty .docs__page) and the page
   shown before (marked by navigate), then still */
const PAGE_IN = () => !!document.querySelector('.docs__page:not([data-e2e-old]):not(:empty):not([role=alert])');
/* until `loc` is on the page (3 s at most), then still; it says whether it came */
const shown = async (p, loc, max = 3000) => { const got = await loc.first().waitFor({ timeout: max }).then(() => true, () => false); await settle(p, 300); return got; };
/* until `loc` has left the page (3 s at most), then still; it says whether it left */
const gone = async (p, loc, max = 3000) => { const left = await loc.first().waitFor({ state: 'detached', timeout: max }).then(() => true, () => false); await settle(p, 300); return left; };
/* the next two frames drawn (300 ms at most, for a page that draws none) */
const frames2 = (p) => p.evaluate(() => new Promise((r) => { let n = 0; const tick = () => { if (++n >= 2) r(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); setTimeout(r, 300); }));
/* a Stepper's plus button's name, as a template for the page: its label in place of {} */
const INC = words().increase('{}');

/* ---------------------------------------------------------------- the ways reduced motion is asked for */
const REDUCED_ROOT = () => document.querySelector('.sg-root')?.getAttribute('data-sg-reduce-motion') === 'true';
/* the in-app toggle: the settings sit behind their button in the site's header, the switch in its popover; the docs
   keep it in React state, so the app then navigates inside itself (a docs page by its hash, as a link in the app goes
   there: until that page has replaced the one shown before, then still), and the setting must hold after each move.
   `record` (a script) runs before the move */
const navigate = async (p, id, record) => {
  await p.evaluate(({ id, record }) => { for (const e of document.querySelectorAll('.docs__page')) e.dataset.e2eOld = ''; if (record) (0, eval)(record); location.hash = `#/${id}`; }, { id, record });
  need(await pw.until(p, PAGE_IN, null, { max: 10000 }), `the ${id} page did not come`);
  await settle(p, 900);
  need(await p.evaluate(REDUCED_ROOT), `the in-app setting was lost on the way to ${id}`);
};
const inApp = {
  label: 'in-app toggle',
  async open(newPage) {
    const p = await newPage();
    await p.goto(`${pw.GALLERY}/${Q}#/overview`);
    need(await pw.until(p, PAGE_IN, null, { max: 10000 }), 'the overview did not come'); await settle(p, 900);
    const pop = p.locator('.sg-popover');
    await p.getByRole('button', { name: L('Display settings', '표시 설정'), exact: true }).and(p.locator('.docs__settings-btn')).click();
    need(await shown(p, pop), 'the settings did not open');
    await pop.getByRole('switch', { name: L('Reduce motion', '동작 줄이기'), exact: true }).click();
    need(await pw.until(p, REDUCED_ROOT), 'the in-app toggle did not turn reduced motion on');
    await p.keyboard.press('Escape'); need(await gone(p, pop), 'the settings did not close');
    /* one move inside the app before the test's own, to a page no test reads: the setting must outlast more than one */
    await navigate(p, 'type');
    return { p, go: (id, record) => navigate(p, id, record) };
  },
};
/* a page load (`record` runs before the page's own scripts) */
const load = async (p, id, record) => {
  if (record) await p.addInitScript(record);
  await p.goto(`${pw.GALLERY}/${Q}#/${id}`);
  need(await pw.until(p, PAGE_IN, null, { max: 10000 }), `the ${id} page did not come`);
  await settle(p, 900);
};
/* the system setting: prefers-reduced-motion emulated for the page's context, each docs page loaded */
const system = {
  label: 'system setting',
  async open(newPage) {
    const p = await newPage({ reducedMotion: 'reduce' });
    return { p, go: async (id, record) => {
      await load(p, id, record);
      need(await p.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches), 'the system setting is not emulated');
    } };
  },
};
/* SANITY=1: the same checks with motion NOT reduced — most should fail, proving the checks see motion */
const sanity = {
  label: 'not reduced (sanity: expect FAILs)',
  async open(newPage) { const p = await newPage(); return { p, go: (id, record) => load(p, id, record) }; },
};
const MODES = process.env.SANITY ? [sanity] : [inApp, system];

/* ---------------------------------------------------------------- readings */
/* every frame's reading for `ms` (700 by default) after `act` runs in the page → [[t, value], …], each with its time from
   the act. With `{ loop: true }`, for a motion
   that core's loop() runs (a JS spring), the time is the loop's own clock, as loop() counts it (motion.ts): each gap
   between frame callbacks' times, held to 1-50 ms. A runner that draws a frame every few hundred ms (WebKit on one
   CPU, #299) slows the motion and that clock alike, so the move is timed on the clock that drives it, not the wall's.
   The recording then runs on, up to 4 s, until the reading has stood still for three frames, and the reading is taken
   once more 600 ms later (`out.after`). Each reading is taken just after its frame's callbacks (a 0 ms timeout from
   the frame), so it shows what the spring drew in that frame, not the frame before. Three frames at least, however
   late they come (one frame after a motion has ended would show no motion); a read that throws fails the call, and so
   does a recording not done after 10 s (a page that draws no frames) */
const trace = (p, act, read, ms = 700, { loop = false } = {}) => p.evaluate(({ act, read, ms, loop }) => new Promise((res, rej) => {
  const a = new Function(`return (${act})`)(), r = new Function(`return (${read})`)();
  const out = []; const t0 = performance.now(); let last = t0, clock = 0, ended = false; a();
  const end = (v) => { if (!ended) { ended = true; res(v); } };
  setTimeout(() => { if (!ended) { ended = true; rej(new Error(`trace: not done after 10 s (${out.length} frames)`)); } }, 10000);
  const still = () => out.length >= 4 && out.slice(-3).every(([, v]) => JSON.stringify(v) === JSON.stringify(out.at(-4)[1]));
  const f = (ts) => {
    clock += Math.min(50, Math.max(1, ts - last)); last = ts;
    const at = loop ? clock : ts - t0;
    setTimeout(() => {
      try {
        out.push([at, r()]);
        if (performance.now() - t0 < ms || out.length < 3 || (loop && !still() && performance.now() - t0 < 4000)) requestAnimationFrame(f);
        else if (loop) setTimeout(() => { try { end({ out, after: r() }); } catch (e) { ended = true; rej(e); } }, 600); else end({ out });
      } catch (e) { ended = true; rej(e); }
    }, 0);
  };
  requestAnimationFrame(f);
}), { act, read, ms, loop }).then(({ out, after }) => Object.assign(out, { after }));
/* a calm move: one direction only, never past the end, done within `limit` ms of starting to move (timed from the
   first frame that moved to the last one still on its way: the move took at least that long, and what the frames before
   and after add is the machine's, not the motion's), and at
   rest when the recording ends (its last three frames still), so the last frame is where it went, not where it was.
   A stall in the move (a frame held more than three usual frames: WebKit on a shared CI runner stops drawing for
   60-200 ms around an interaction, #113) hides when the move started or arrived: `stall` says so, and the caller may
   record the move again; the time is judged all the same. It is the least the move can have taken, so where frames are
   long a move a little too slow can pass: a machine that draws at its usual rate is what tells */
function calm(tr, limit = 300) {
  const v = tr.map(([, x]) => x), end = v[v.length - 1], start = v[0], dir = Math.sign(end - start);
  /* onset: the first frame that moved, which must come within three frames of the action (a late start is not calm,
     it is slow) */
  const first = v.findIndex((x) => Math.abs(x - start) > 0.5);
  let back = 0, past = 0;
  for (let i = 1; i < v.length; i++) { if ((v[i] - v[i - 1]) * dir < -0.3) back++; if ((v[i] - end) * dir > 0.5) past++; }
  const tol = Math.max(0.5, Math.abs(end - start) * 0.01);   /* "arrived" = within 1 % of the distance */
  const at = tr.findIndex(([, x]) => Math.abs(x - end) < tol);
  const done = at < 0 ? Infinity : first < 0 || at <= first ? 0 : tr[at - 1][0] - tr[first][0];
  /* the usual frame, from a trace long enough to know it (8 frame intervals or more) */
  const gaps = tr.slice(1).map(([t], i) => t - tr[i][0]), sorted = [...gaps].sort((a, c) => a - c);
  const usual = sorted.length >= 8 ? sorted[Math.floor(sorted.length / 2)] : Infinity;
  const stall = first > 0 && at > 0 && gaps.slice(first - 1, at).some((g) => g > 3 * usual);
  const moved = v.filter((x) => Math.abs(x - start) > 0.5 && Math.abs(x - end) > 0.5).length;
  const rest = v.length >= 3 && Math.abs(v[v.length - 1] - v[v.length - 3]) < 0.3;
  const onset = first < 0 ? Infinity : first;
  /* `once`: what it did (one way, never past its end, at rest); `brief`: how soon and how long, by frames and ms (a
     timing check, fixtures.mjs); `ok`: both */
  const once = rest && back === 0 && past === 0, brief = onset <= 3 && done <= limit;
  return { ok: once && brief, once, brief, back, past, done: Math.round(done), stall, moved, rest, onset };
}
/* the limit for what runs on the reduced spring: it is within 1 % of its end after 190 ms (core's spring-step.test.ts
   holds it to that), lively's at 292 ms */
const SPRING = 230;
/* ---- sweep: while each interaction plays, no element grows, shrinks or travels (except the brief slides) ---- */
/* watches the transforms of everything matching `sel` every frame for `ms` after `act` (or, with `until`, a page
   function, until it is true), three frames at least; returns the largest scale deviation and travel; in how many
   frames anything matched `sel` (`seen`: a watch of nothing is not still); the most and the fewest elements matching
   `count` shown at once in a frame (`both`, `fewest`); and the animations of the watched elements and of their
   parents, caught as they start (by a MutationObserver, whose callback runs after the layout effects that start one,
   and every frame, after its styles are read, which starts a CSS one), so a slow runner's late frames cannot miss
   them: `fade`, one that fades in from clear (opacity under 0.5 to 1) over 80 ms or more, not skipped into by a
   negative delay and not in steps, and
   `moves`, any that changes a transform, a scale, a translation or a rotation (a parent zooming carries the watched
   element with it, which its own transform does not show). A read that throws fails the call, and so does a watch
   not done after 10 s (a page that draws no frames) */
const MOVING = ['transform', 'scale', 'translate', 'rotate'];
const watch = (p, act, sel, ms = 350, { count = null, until = null } = {}) => p.evaluate(({ act, sel, ms, count, until, MOVING }) => new Promise((res, rej) => {
  const a = new Function(`return (${act})`)(), u = until && new Function(`return (${until})`)();
  let scale = 0, move = 0, both = 0, fewest = Infinity, seen = 0, frames = 0, fade = null, ended = false; const t0 = performance.now();
  const moves = [], known = new WeakSet();
  const name = (t) => String(t.className?.baseVal ?? t.className).split(' ')[0] || t.tagName.toLowerCase();
  const scan = () => {
    const els = [...document.querySelectorAll(sel)];
    if (!els.length) return;
    for (const an of document.getAnimations()) {
      const t = an.effect?.target;
      if (!t || known.has(an) || !els.some((e) => t === e || t.contains(e))) continue;
      known.add(an);
      const k = an.effect.getKeyframes(), timing = an.effect.getTiming();
      const props = k.flatMap((x) => Object.keys(x)), o = k.map((x) => x.opacity).filter((v) => v !== undefined && v !== '').map(Number);
      if (props.some((n) => MOVING.includes(n))) moves.push(`${name(t)} ${[...new Set(props.filter((n) => MOVING.includes(n)))].join('+')}`);
      const stepped = [timing.easing, ...k.map((x) => x.easing)].some((e) => /steps|step-/.test(e ?? ''));
      if (!fade && o.length >= 2 && o[0] < 0.5 && o.at(-1) >= 0.99 && +timing.duration >= 80 && (timing.delay ?? 0) >= 0 && !stepped) fade = `${name(t)} opacity ${o.join(' → ')} (${Math.round(+timing.duration)} ms)`;
    }
  };
  const mo = new MutationObserver(scan);
  const result = () => ({ scale: +scale.toFixed(3), move: +move.toFixed(1), seen, fade, moves, ...(count ? { both, fewest } : {}) });
  setTimeout(() => { if (!ended) { ended = true; mo.disconnect(); rej(new Error(`watch ${sel}: not done after 10 s (${frames} frames)`)); } }, 10000);
  mo.observe(document, { childList: true, subtree: true });
  a();
  const f = () => {
    if (ended) return;
    try {
      frames++;
      const all = document.querySelectorAll(sel);
      if (all.length) seen++;
      for (const e of all) {
        const m = new DOMMatrix(getComputedStyle(e).transform);
        const sc = getComputedStyle(e).scale; const extra = sc && sc !== 'none' ? Math.max(...sc.split(' ').map((x) => Math.abs(+x - 1))) : 0;
        scale = Math.max(scale, Math.abs(m.a - 1), Math.abs(m.d - 1), extra); move = Math.max(move, Math.abs(m.e), Math.abs(m.f));
      }
      scan();
      if (count) { const n = [...document.querySelectorAll(count)].filter((e) => { const cs = getComputedStyle(e); return cs.display !== 'none' && +cs.opacity > 0; }).length; both = Math.max(both, n); fewest = Math.min(fewest, n); }
      if (frames < 3 || (u ? !u() : performance.now() - t0 < ms)) requestAnimationFrame(f); else { ended = true; mo.disconnect(); res(result()); }
    } catch (e) { ended = true; mo.disconnect(); rej(e); }
  };
  requestAnimationFrame(f);
}), { act, sel, ms, count, until, MOVING });
const still = (r) => r.seen > 0 && r.scale < 0.005 && r.move < 0.5 && !r.moves?.length;
/* an element's scale while it is held pressed: the pointer down on it, held `ms` (fixed: long enough for a press-in to
   show), read, released; `pressed` says the press reached it (it was :active), as a press that missed shows no scale */
const held = async (p, loc, [dx, dy], ms, read = (e) => new DOMMatrix(getComputedStyle(e).transform).a) => {
  await loc.scrollIntoViewIfNeeded();
  const r = await loc.boundingBox();
  await p.mouse.move(r.x + (dx ?? r.width / 2), r.y + (dy ?? r.height / 2)); await p.mouse.down(); await p.waitForTimeout(ms);
  const out = await loc.evaluate((e, read) => ({ pressed: e.matches(':active'), v: new Function(`return (${read})`)()(e) }), String(read));
  await p.mouse.up();
  return out;
};
/* the number a Stepper shows (not one leaving) */
const stepperNumber = (stepper) => stepper.evaluate((s) => s.querySelector('.sg-stepper__value > span:not([data-leave])')?.textContent ?? null);
/* in the page: the plus button of the first Stepper at or inside `root` (a selector), by its name */
const plusIn = (root) => `(() => { const r = document.querySelector(${JSON.stringify(root)}); return [r, ...r.querySelectorAll('.sg-stepper')].filter((s) => s.matches('.sg-stepper')).map((s) => [...s.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === ${JSON.stringify(INC)}.replace('{}', s.getAttribute('aria-label')))).find(Boolean); })()`;
/* in the page: the first button whose text is `text` */
const button = (text) => `[...document.querySelectorAll('button')].find((x) => x.textContent.trim() === ${JSON.stringify(text)})`;
/* `el` marked for the readings that follow, by an attribute of the test's own */
const mark = (loc) => loc.evaluate((e) => e.setAttribute('data-e2e-target', ''));

/* the charts' entrances, recorded from before the page mounts (a page that has settled has finished them): each
   animation on an SVG element of the docs page, as its properties and whether it fades in from clear, caught as it
   starts (a MutationObserver's callback runs after the layout effects that start one) and in every frame; and every
   frame, the lines' largest stroke offset and the largest scale and travel of the bars, of their columns and of the
   donut, each with how many frames showed it */
const CHARTS_RECORDER = `(() => {
  const r = window.__rmCharts = { anims: [], frames: 0, lines: 0, bars: { scale: 0, move: 0, seen: 0 }, cols: { scale: 0, move: 0, seen: 0 }, ring: { scale: 0, move: 0, seen: 0 }, draw: 0, on: true };
  const known = new WeakSet();
  const scan = () => {
    if (!r.on) return;
    for (const a of document.getAnimations()) {
      if (known.has(a)) continue; known.add(a);
      const t = a.effect && a.effect.target;
      if (!(t instanceof SVGElement) || !t.closest('.docs__page')) continue;
      const k = a.effect.getKeyframes(), props = [...new Set(k.flatMap((x) => Object.keys(x)).filter((n) => !['offset', 'computedOffset', 'easing', 'composite'].includes(n)))];
      const o = k.map((x) => x.opacity).filter((v) => v !== undefined && v !== '').map(Number);
      r.anims.push({ on: t.matches('[data-draw]') ? 'line' : t.matches('.sg-chart__bar') ? 'bar' : t.matches('g[data-col]') ? 'column' : t.matches('g[data-rings]') ? 'ring' : t.tagName.toLowerCase(), props, fromClear: o.length >= 2 && o[0] < 0.5 && o[o.length - 1] >= 0.99 });
    }
  };
  new MutationObserver(scan).observe(document, { childList: true, subtree: true });
  const tf = (els, into) => {
    if (els.length) into.seen++;
    for (const e of els) {
      const cs = getComputedStyle(e), m = new DOMMatrix(cs.transform);
      const extra = cs.scale && cs.scale !== 'none' ? Math.max(...cs.scale.split(' ').map((x) => Math.abs(+x - 1))) : 0;
      into.scale = Math.max(into.scale, Math.abs(m.a - 1), Math.abs(m.d - 1), extra); into.move = Math.max(into.move, Math.abs(m.e), Math.abs(m.f));
    }
  };
  const f = () => {
    if (!r.on) return;
    const page = document.querySelector('.docs__page:not([data-e2e-old])');
    if (page) {
      r.frames++;
      const lines = page.querySelectorAll('.sg-chart__line[data-draw]');
      if (lines.length) r.lines++;
      for (const l of lines) r.draw = Math.max(r.draw, parseFloat(getComputedStyle(l).strokeDashoffset) || 0);
      tf(page.querySelectorAll('.sg-chart__bar'), r.bars); tf(page.querySelectorAll('g[data-col]'), r.cols); tf(page.querySelectorAll('.sg-donut g[data-rings]'), r.ring);
    }
    scan();
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
})()`;

for (const mode of MODES) test.describe(mode.label, () => {
  const label = mode.label;

  test('tab selection', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('navigation');
    /* recorded again (from the first tab) while a stall hides its timing, up to three times; the last is judged as it is */
    let tab, tl, ct;
    for (let tries = 0; tries < 3; tries++) {
      if (tries) {
        await p.evaluate(() => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[0].click());
        need(await pw.until(p, () => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[0].getAttribute('aria-selected') === 'true'), 'the first tab was not chosen again');
        await settle(p, 500);
      }
      tab = await trace(p, `() => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[3].click()`,
        `() => { const i = document.querySelector('.sg-tabbar__indicator'), r = i.getBoundingClientRect(), o = document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[3].getBoundingClientRect(); return [r.left, r.width, new DOMMatrix(getComputedStyle(i).transform).d, r.left + r.width / 2 - (o.left + o.width / 2)]; }`, 700, { loop: true });
      tl = tab.map(([t, v]) => [t, v[0]]); ct = { ...calm(tl, SPRING), after: +(tab.after[0] - tl.at(-1)[1]).toFixed(2), off: +tab.after[3].toFixed(2) };
      if (!ct.stall) break;
    }
    const tw = tab.map(([, v]) => v[1]), tsq = tab.map(([, v]) => 1 - v[2]);
    const slid = JSON.stringify({ ...ct, widthRange: +(Math.max(...tw) - Math.min(...tw)).toFixed(2) });
    check(`${label}: tab selection goes to the tab once, rigid (no stretch, no squash, no overshoot)`, ct.once && Math.abs(ct.after) < 0.5 && Math.abs(ct.off) < 1 && Math.max(...tw) - Math.min(...tw) <= 1 && Math.max(...tsq) < 0.001, slid);
    check(`${label}: tab selection slides there briefly`, ct.brief && ct.moved >= 2, slid, { timing: true });
  });

  test('switch, slider and stepper', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('inputs');
    /* a real tap: press, release */
    /* pressed where it is drawn: brought into view first, as the page above it may grow */
    const sw = p.locator('.docs__page .sg-switch').first();
    await sw.scrollIntoViewIfNeeded();
    const r = await sw.boundingBox();
    /* the thumb, a JS spring, every frame on loop()'s clock (as trace() with { loop: true }), until 500 ms after the
       release (fixed: a rebound or a widening there would show) and then until it is at rest at the other end: as far
       in from that side as it started from its own, and still for three frames (4 s at most) */
    await sw.evaluate((s) => { window.__t = []; window.__up = Infinity; const th = s.querySelector('.sg-switch__thumb'); let last = performance.now(), clock = 0; window.__rec = true;
      addEventListener('pointerup', () => { window.__up = performance.now(); }, { once: true, capture: true });
      const f = (ts) => { clock += Math.min(50, Math.max(1, ts - last)); last = ts; const at = clock; setTimeout(() => { const q = th.getBoundingClientRect(), o = s.getBoundingClientRect(); window.__t.push([at, q.left, q.width, q.left - o.left, o.right - q.right]); if (window.__rec) requestAnimationFrame(f); }, 0); }; requestAnimationFrame(f); });
    /* fixed: a tap's press, 70 ms */
    await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(70); await p.mouse.up();
    const settled = await pw.until(p, () => { const t = window.__t; if (t.length < 4 || performance.now() - window.__up < 500) return false; const [a, b] = [t[0], t.at(-1)];
      return (Math.abs(a[3] - b[4]) < 0.5 || Math.abs(a[4] - b[3]) < 0.5) && Math.abs(b[3] - a[3]) > 0.5 && t.slice(-3).every((x) => Math.abs(x[1] - t.at(-4)[1]) < 0.01); }, null, { max: 4500 });
    const swt = await p.evaluate(() => { window.__rec = false; return window.__t; });
    /* it ends at rest at the other end, as far in from that side as it started from its own */
    const widths = swt.map((f) => f[2]), cs = calm(swt.map(([t, x]) => [t, x]), 600), sides = [swt[0][3], swt[0][4], swt.at(-1)[3], swt.at(-1)[4]].map((v) => +v.toFixed(2));
    const swEnd = Math.abs(sides[0] - sides[3]) < 0.5 || Math.abs(sides[1] - sides[2]) < 0.5;
    const tapped = JSON.stringify({ ...cs, settled, sides, widthRange: +(Math.max(...widths) - Math.min(...widths)).toFixed(2) });
    check(`${label}: switch tap goes across once — no widening on press, no back-and-forth`, settled && cs.once && swEnd && Math.max(...widths) - Math.min(...widths) <= 0.6, tapped);
    check(`${label}: switch tap slides across (seen part way)`, cs.moved >= 2, tapped, { timing: true });

    const sl = await trace(p, `() => { const s = document.querySelector('.docs__page .sg-slider'); s.focus(); s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true })); }`, `() => document.querySelector('.docs__page .sg-slider__thumb').getBoundingClientRect().left`, 700, { loop: true });
    /* at the start: Home sets the minimum value, and the thumb's centre comes to rest on the track's left edge */
    const home = await p.evaluate(() => { const s = document.querySelector('.docs__page .sg-slider'), th = s.querySelector('.sg-slider__thumb').getBoundingClientRect(), tr = s.querySelector('.sg-slider__track').getBoundingClientRect(); return { min: s.getAttribute('aria-valuenow') === s.getAttribute('aria-valuemin'), off: +(th.left + th.width / 2 - tr.left).toFixed(2) }; });
    const csl = { ...calm(sl, SPRING), after: +(sl.after - sl.at(-1)[1]).toFixed(2), ...home };
    check(`${label}: slider goes to its start once, without overshoot`, csl.once && Math.abs(csl.after) < 0.5 && csl.min && Math.abs(csl.off) < 1, JSON.stringify(csl));
    check(`${label}: slider glides there briefly`, csl.brief && csl.moved >= 2, JSON.stringify(csl), { timing: true });

    /* read during the change, on purpose: the number's offset every frame for 250 ms; the number must change */
    const stepper = p.locator('.docs__page .sg-stepper').first(), was = await stepperNumber(stepper);
    const st = await trace(p, `() => ${plusIn('.docs__page')}.click()`, `() => { const s = document.querySelector('.docs__page .sg-stepper__value [data-roll]'); return s ? new DOMMatrix(getComputedStyle(s).transform).f : 0; }`, 250);
    const now = await stepperNumber(stepper);
    check(`${label}: stepper number fades (no rolling)`, now !== null && now !== was && st.every(([, y]) => Math.abs(y) < 0.5), `max offset ${Math.max(...st.map(([, y]) => Math.abs(y))).toFixed(1)}, ${was} → ${now}`);
  });

  test('menu and sheet', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('overlays');
    const menu = await trace(p, `() => ${button(L('Directions', '길찾기'))}.click()`, `() => { const m = document.querySelector('.sg-menu'); return m ? new DOMMatrix(getComputedStyle(m).transform).a * 1000 + Math.round(+getComputedStyle(m).opacity * 100) / 100 : -1; }`, 250);
    const scales = menu.filter(([, v]) => v >= 0).map(([, v]) => Math.floor(v) / 1000), ops = menu.filter(([, v]) => v >= 0).map(([, v]) => v % 1);
    const fading = `scales ${[...new Set(scales)].join(',')}, fading frames ${ops.filter((o) => o > 0.05 && o < 0.95).length}`;
    check(`${label}: menu comes in place (no growing)`, scales.length > 0 && scales.every((s) => Math.abs(s - 1) < 0.005), fading);
    check(`${label}: menu fades in (seen part way)`, ops.some((o) => o > 0.05 && o < 0.95), fading, { timing: true });
    await p.keyboard.press('Escape'); need(await gone(p, p.locator('.sg-menu')), 'the menu did not close');
    /* sheet: slides up on narrow screens and blooms on wide ones — either way, reduced motion means neither; it must
       be there to be read (frames that found it) */
    const sheet = await p.evaluate((open) => new Promise((res, rej) => {
      let scale = 0, move = 0, seen = 0, frames = 0; const t0 = performance.now();
      setTimeout(() => rej(new Error(`sheet: not done after 10 s (${frames} frames)`)), 10000);
      new Function(`return (${open})`)()();
      const f = () => { frames++; const s = document.querySelector('.sg-sheet'); if (s) { seen++; const m = new DOMMatrix(getComputedStyle(s).transform); scale = Math.max(scale, Math.abs(m.a - 1)); move = Math.max(move, Math.abs(m.f)); } if (performance.now() - t0 < 300 || frames < 3) requestAnimationFrame(f); else res({ scale: +scale.toFixed(3), move: +move.toFixed(1), seen }); };
      requestAnimationFrame(f);
    }), `() => ${button(L('Edit place', '장소 편집'))}.click()`);
    check(`${label}: sheet appears in place (no sliding up, no zoom)`, sheet.seen > 0 && sheet.scale < 0.005 && sheet.move < 0.5, JSON.stringify(sheet));
  });

  test('inputs', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('inputs');
    /* the first stepper: its numbers, and how many show at once */
    const stepper = p.locator('.docs__page .sg-stepper').first(), was = await stepperNumber(stepper);
    await mark(stepper);
    const stp = await watch(p, `() => ${plusIn('[data-e2e-target]')}.click()`, '[data-e2e-target] .sg-stepper__value > span', 350, { count: '[data-e2e-target] .sg-stepper__value > span' });
    const visibleNums = await stepper.evaluate((s) => [...s.querySelector('.sg-stepper__value').children].filter((c) => getComputedStyle(c).display !== 'none').length);
    const now = await stepperNumber(stepper);
    check(`${label}: stepper — the number just changes (one number, no roll, no cross-fade)`, still(stp) && stp.both === 1 && stp.fewest === 1 && visibleNums === 1 && now !== null && now !== was, JSON.stringify({ ...stp, visibleNums, was, now }));
    /* the first text field: its own clear button, none before the text, shown after it */
    const field = p.locator('.docs__page input.sg-field__input').first();
    await field.fill('');
    const fieldRoot = field.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " sg-field ")][1]');
    await mark(fieldRoot);
    const CLEAR = '[data-e2e-target].sg-field .sg-field__clear:not(.sg-field__clear--room)';
    const clearShown = () => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && cs.visibility !== 'hidden' && +cs.opacity > 0.99; }, CLEAR);
    const clearBefore = await clearShown();
    const clr = await watch(p, `() => { const i = document.querySelector('[data-e2e-target].sg-field input.sg-field__input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, '헤론'); i.dispatchEvent(new Event('input', { bubbles: true })); }`, CLEAR);
    await settle(p, 300);
    const clearAfter = await clearShown();
    check(`${label}: text field — the clear button appears without popping`, still(clr) && !clearBefore && clearAfter, JSON.stringify({ ...clr, before: clearBefore, after: clearAfter }));
    await fieldRoot.evaluate((e) => e.removeAttribute('data-e2e-target'));
    /* Cancel is kept in the field at no width while the field is not focused: shown means wide and opaque */
    const cancelShown = () => p.evaluate(() => { const e = document.querySelector('.docs__page .sg-search__cancel'); if (!e) return false; return e.getBoundingClientRect().width > 0 && +getComputedStyle(e).opacity > 0.99; });
    const cancelBefore = await cancelShown();
    const can = await watch(p, `() => document.querySelector('.docs__page .sg-search input').focus()`, '.docs__page .sg-search__cancel');
    await settle(p, 300);
    const cancelAfter = await cancelShown();
    check(`${label}: search field — Cancel appears without sliding`, can.seen > 0 && can.move < 0.5 && !cancelBefore && cancelAfter, JSON.stringify({ ...can, before: cancelBefore, after: cancelAfter }));
    await p.locator('.docs__page .sg-search input').blur();
    /* fixed: each press held 120-250 ms, by which a press-in would show */
    const chip = await held(p, p.locator('.docs__page .sg-chip').first(), [10, 10], 120);
    check(`${label}: chip — no press-in`, chip.pressed && Math.abs(chip.v - 1) < 0.005, `scale ${chip.v}, pressed ${chip.pressed}`);
    const slider = await held(p, p.locator('.docs__page .sg-slider').first(), [], 250, (s) => ({ active: s.classList.contains('is-active'), scale: getComputedStyle(s.querySelector('.sg-slider__thumb')).scale, bubble: new DOMMatrix(getComputedStyle(s.querySelector('.sg-slider__bubble')).transform).f }));
    const hv = slider.v;
    check(`${label}: slider — held thumb does not swell, bubble does not rise`, hv.active && (hv.scale === 'none' || Math.abs(parseFloat(hv.scale) - 1) < 0.005) && Math.abs(hv.bubble) < 0.5, JSON.stringify(hv));
  });

  test('button', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('buttons');
    const bs = await held(p, p.locator('.docs__page .sg-button--filled').first(), [10, 10], 150);
    check(`${label}: button — no press-in`, bs.pressed && Math.abs(bs.v - 1) < 0.005, `scale ${bs.v}, pressed ${bs.pressed}`);
    const ld = await watch(p, `() => [...document.querySelectorAll('.docs__page button')].find((x) => x.textContent.includes(${JSON.stringify(L('Download', '다운로드'))})).click()`, '.docs__page .sg-button__spinner');
    check(`${label}: button loading — the spinner fades in (no zoom)`, still(ld) && !!ld.fade, JSON.stringify(ld));
  });

  test('card', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('lists');
    const cs2 = await held(p, p.locator('.docs__page .sg-card--interactive').first(), [20, 20], 150);
    check(`${label}: card — no press-in`, cs2.pressed && Math.abs(cs2.v - 1) < 0.005, `scale ${cs2.v}, pressed ${cs2.pressed}`);
  });

  test('page control and tab bar', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('navigation');
    /* a CSS transition of its width: the one the click starts on the clicked dot (none it had before), held at every
       2.5 % of its time (pw.SCRUB) once the click has been handled, and timed on the held widths, as a runner drawing a frame every
       few hundred ms (#299) shows too little of it. It widens from its width before the click by more than 5 px, through
       ten or more different widths in between (of the 39 held between its ends), with no step over 35 % of the way, on
       an easing that is not stepped */
    const dots = await p.evaluate((src) => new Promise((res, rej) => {
      setTimeout(() => rej(new Error('page control: not done after 10 s')), 10000);
      const scrub = new Function(`return ${src}`)(), all = document.querySelectorAll('.docs__page .sg-pagecontrol__dot'), dot = all[4];
      const read = () => dot.getBoundingClientRect().width, before = new Set(dot.getAnimations()), was = read();
      let tries = 0;
      const hold = () => {
        const anims = dot.getAnimations().filter((a) => !before.has(a) && 'width' in (a.effect.getKeyframes()[0] ?? {}));
        if (anims.length) { const ms = scrub.end(anims), easing = anims.flatMap((a) => [a.effect.getTiming().easing, ...a.effect.getKeyframes().map((k) => k.easing)]).filter(Boolean), at = scrub(anims, read); res({ was, easing, at: at.map((v, i) => [(i / (at.length - 1)) * ms, v]) }); }
        else if (++tries < 10) requestAnimationFrame(hold); else res({ was, easing: [], at: [[0, read()]] });
      };
      dot.click(); queueMicrotask(hold);
    }), pw.SCRUB);
    const dw = dots.at.map(([, v]) => v), dway = Math.abs(dw.at(-1) - dw[0]) || 1;
    const cd = { ...calm(dots.at), from: +dw[0].toFixed(2), to: +dw.at(-1).toFixed(2), was: +dots.was.toFixed(2), widths: new Set(dw.filter((v) => v > dw[0] + 0.5 && v < dw.at(-1) - 0.5).map((v) => v.toFixed(1))).size,
      leap: +Math.max(...dw.slice(1).map((v, i) => Math.abs(v - dw[i]) / dway)).toFixed(2), stepped: dots.easing.some((e) => /steps|step-/.test(e)) };
    check(`${label}: page control — the dot widens briefly, through widths in between, no overshoot`, cd.ok && Math.abs(cd.from - cd.was) < 0.5 && cd.to > cd.from + 5 && cd.widths >= 10 && cd.leap <= 0.35 && !cd.stepped, JSON.stringify(cd));
    const tabIcon = p.locator('.sg-tabbar__item').nth(1);
    const tis = await held(p, tabIcon, [], 150, (e) => new DOMMatrix(getComputedStyle(e.querySelector('.sg-tabbar__icon')).transform).a);
    check(`${label}: tab bar — the icon does not press in`, tis.pressed && Math.abs(tis.v - 1) < 0.005, `scale ${tis.v}, pressed ${tis.pressed}`);
  });

  test('badge', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('motion');
    /* the demo's count starts at 0, with no badge: the first press brings the badge (a fade, no pop), the second changes
       it (at once). Every frame for 350 ms: whether the badge is there, its text, the lowest and last opacity, and any
       scale or offset; a sampler that finds no badge must fail, not pass as "still". The fade is also read from the
       badge's animations right after the press (React renders a click's update, and runs its layout effects, in a
       microtask after click() returns), not from the sampled frames: on a slow runner the first frame can come after
       most of the 140 ms fade, so a sampled middle is not there to see (tests/e2e/FLAKES.md) */
    const badgeFrames = () => p.evaluate(async (plus) => {
      const col = document.querySelector('.grid--3 > *:nth-child(2)');
      new Function(`return (${plus})`)().click();
      await Promise.resolve();
      const b0 = col.querySelector('.sg-badge');
      /* each animation as its properties' values, keyframe by keyframe ("opacity 0 → opacity 1"), and its delay and
         duration: a fade that starts late, or skips most of its way with a negative delay, is not one to see; a scale,
         translate or transform beside the opacity is a pop */
      const anims = (b0 ? b0.getAnimations() : []).map((a) => {
        const t = a.effect.getTiming();
        const kf = a.effect.getKeyframes().map((k) => Object.entries(k).filter(([n]) => !['offset', 'computedOffset', 'easing', 'composite'].includes(n))
          .map(([n, v]) => `${n} ${v}`).join(', ')).join(' → ');
        return `${kf} (${t.delay} + ${t.duration} ms)`;
      });
      return new Promise((res, rej) => {
        setTimeout(() => rej(new Error('badge: not done after 10 s')), 10000);
        let frames = 0, found = 0, min = 1, last = null, text = null, scale = 0, move = 0; const t0 = performance.now();
        const f = () => {
          frames++;
          const e = col.querySelector('.sg-badge');
          if (e) {
            found++; text = e.textContent;
            const cs = getComputedStyle(e), m = new DOMMatrix(cs.transform);
            last = +cs.opacity; min = Math.min(min, last);
            const sc = cs.scale && cs.scale !== 'none' ? cs.scale.split(' ').map(Number) : [1];
            scale = Math.max(scale, Math.abs(m.a - 1), Math.abs(m.d - 1), ...sc.map((v) => Math.abs(v - 1)));
            const tr = cs.translate && cs.translate !== 'none' ? cs.translate.split(' ').map(parseFloat) : [0];
            move = Math.max(move, Math.abs(m.e), Math.abs(m.f), ...tr.map(Math.abs));
          }
          if (performance.now() - t0 < 350) requestAnimationFrame(f); else res({ anims, frames, found, text, min: +min.toFixed(2), last, scale: +scale.toFixed(3), move: +move.toFixed(1) });
        };
        requestAnimationFrame(f);
      });
    }, plusIn('.grid--3 > *:nth-child(2)'));
    const arr = await badgeFrames();
    check(`${label}: badge — it arrives with a fade (0 → 1), no pop`, arr.found === arr.frames && arr.text === '1' && /^opacity 0 → opacity 1 \(0 \+ (\d+) ms\)$/.test(arr.anims.join()) && +arr.anims[0].match(/(\d+) ms/)[1] >= 100 && arr.last === 1 && arr.scale < 0.005 && arr.move < 0.5, JSON.stringify(arr));
    const bdg = await badgeFrames();
    check(`${label}: badge — the count changes at once, without a bump or a fade`, bdg.found === bdg.frames && bdg.text === '2' && bdg.anims.length === 0 && bdg.min === 1 && bdg.scale < 0.005 && bdg.move < 0.5, JSON.stringify(bdg));
  });

  test('overlays', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('overlays');
    const dlg = await watch(p, `() => ${button(L('Delete place…', '장소 삭제…'))}.click()`, '.sg-dialog', 300);
    check(`${label}: dialog — fades in place (no zoom)`, still(dlg) && !!dlg.fade, JSON.stringify(dlg));
    await p.keyboard.press('Escape'); need(await gone(p, p.locator('.sg-dialog')), 'the dialog did not close');
    const as = await watch(p, `() => ${button(L('Share options…', '공유 옵션…'))}.click()`, '.sg-actionsheet', 300);
    check(`${label}: action sheet — fades in place (no rising)`, still(as) && !!as.fade, JSON.stringify(as));
    await p.keyboard.press('Escape'); need(await gone(p, p.locator('.sg-actionsheet')), 'the action sheet did not close');
    const ts = await watch(p, `() => ${button(L('Toast', '토스트'))}.click()`, '.sg-toast', 300);
    check(`${label}: toast — fades in place (no drop, no zoom)`, still(ts) && !!ts.fade, JSON.stringify(ts));
    const ph = p.getByRole('button', { name: L('Sunset photo', '노을 사진') }); await ph.scrollIntoViewIfNeeded(); const pb = await ph.boundingBox();
    /* a long press, watched from before the press (the watch seen to have started) until 720 ms after the press
       reached the page: held (fixed) for the 470 ms past the context menu's latch and 250 ms more */
    await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2);
    await p.evaluate(() => addEventListener('pointerdown', () => { window.__down = performance.now(); }, { once: true, capture: true }));
    const lifting = watch(p, `() => { window.__watching = true; }`, '.sg-lift', 0, { until: `() => performance.now() - (window.__down ?? Infinity) >= 720` });
    need(await pw.until(p, () => window.__watching === true), 'the watch did not start');
    await p.mouse.down();
    const lift = await lifting;
    await p.mouse.up();
    check(`${label}: context menu — the item does not lift (no zoom)`, still(lift), JSON.stringify(lift));
  });

  test('selection', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('selection');
    const sel = await watch(p, `() => document.querySelectorAll('[role=combobox]')[0].click()`, '.sg-listbox', 300);
    check(`${label}: select — the list fades in place (no blooming)`, still(sel) && !!sel.fade, JSON.stringify(sel));
    await p.keyboard.press('Escape'); need(await gone(p, p.locator('.sg-listbox')), 'the list did not close');
    /* read during the change, on purpose: the tick's stroke offset every frame; the box must go from clear to ticked,
       the tick shown (the demo's box starts ticked: it is cleared first, and still) */
    const box = p.locator('.sg-check__input').nth(6);
    if (await box.isChecked()) { await box.click(); need(await pw.until(p, () => !document.querySelectorAll('.sg-check__input')[6].checked), 'the box was not cleared'); await settle(p, 300); }
    const before = await box.isChecked();
    const tickDraw = await trace(p, `() => document.querySelectorAll('.sg-check__input')[6].click()`, `() => parseFloat(getComputedStyle(document.querySelectorAll('.sg-check__tick')[6]).strokeDashoffset)`, 300);
    await settle(p, 300);
    const after = await box.isChecked(), tickShown = await p.evaluate(() => +getComputedStyle(document.querySelectorAll('.sg-check__tick')[6]).opacity);
    check(`${label}: checkbox — the tick appears without drawing`, !before && after && tickShown === 1 && tickDraw.every(([, x]) => x === 0), `dashoffsets ${[...new Set(tickDraw.map(([, x]) => x))].slice(0, 4)}, checked ${before} → ${after}, tick opacity ${tickShown}`);
    /* the second radio: off before, on after, its own dot shown; every radio's dot watched, the one going out too */
    const radio = p.locator('.sg-check--radio .sg-check__input').nth(1), radioBefore = await radio.isChecked();
    await mark(radio.locator('xpath=..'));
    const dot = await watch(p, `() => document.querySelectorAll('.sg-check--radio .sg-check__input')[1].click()`, '.sg-check--radio .sg-check__dot', 300);
    await settle(p, 300);
    const radioOn = await radio.isChecked(), dotShown = await p.evaluate(() => +getComputedStyle(document.querySelector('[data-e2e-target] .sg-check__dot')).opacity);
    check(`${label}: radio — the dot appears without growing`, !radioBefore && radioOn && dotShown === 1 && dot.seen > 0 && dot.scale < 0.005, JSON.stringify({ ...dot, checked: [radioBefore, radioOn], opacity: dotShown }));
    const panel = p.locator('.sg-datepicker-panel');
    await p.getByRole('button', { name: new RegExp(L('Visit date', '방문 날짜')) }).click(); need(await shown(p, panel), 'the date picker did not open');
    /* the month shown (the title the grid is labelled by) and the focused day: PageDown moves it one month on */
    const month = () => panel.evaluate((e) => { const g = e.querySelector('.sg-calendar__grid'); return { title: (g && document.getElementById(g.getAttribute('aria-labelledby'))?.textContent) || null, day: document.activeElement?.dataset?.date ?? null }; });
    const m0 = await month();
    const cal = await watch(p, `() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))`, '.sg-datepicker-panel .sg-calendar__body', 350);
    const m1 = await month();
    const ym = (d) => (d ? +d.slice(0, 4) * 12 + +d.slice(5, 7) : NaN);
    check(`${label}: calendar — the next month fades in (no sliding)`, still(cal) && !!cal.fade && !!m1.title && m1.title !== m0.title && ym(m1.day) === ym(m0.day) + 1, JSON.stringify({ ...cal, from: m0, to: m1 }));
  });

  test('media viewer and skeleton', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('display');
    const th = p.locator('[data-demo=media] button').nth(0); await th.scrollIntoViewIfNeeded();
    /* the first photo's layer and frame */
    const mv = await watch(p, `() => document.querySelectorAll('[data-demo=media] button')[0].click()`, '.sg-media [data-sg-slide="0"] .sg-media__dismiss, .sg-media [data-sg-slide="0"] .sg-media__frame', 300);
    check(`${label}: media viewer — opens with a fade, in place (no zoom from the thumbnail)`, still(mv) && !!mv.fade, JSON.stringify(mv));
    need(await shown(p, p.locator('.sg-media')), 'the viewer did not open');
    /* the photo turned: the counter moves on by one, and the next photo stands where the first stood */
    const where = () => p.evaluate(() => {
      const count = document.querySelector('.sg-media__count')?.textContent ?? null, n = count ? parseInt(count, 10) : NaN;
      const slide = document.querySelector(`.sg-media [data-sg-slide="${n - 1}"]`), stage = document.querySelector('.sg-media__stage');
      return { count, n, x: Math.round(new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e), off: slide && stage ? Math.round(slide.getBoundingClientRect().left - stage.getBoundingClientRect().left) : null };
    });
    const w0 = await where();
    const pg = await trace(p, `() => document.querySelector('.sg-media').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`, `() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-media__track')).transform).e`, 300);
    await settle(p, 300);
    const w1 = await where();
    const pv = [...new Set(pg.map(([, x]) => Math.round(x)))];
    /* every frame shows the strip at one end or the other: before the key, or at the next photo, where the last is */
    check(`${label}: media viewer — the next photo appears without sliding`, pv.length <= 2 && pv.every((x) => x === w0.x || x === w1.x) && Math.round(pg.at(-1)[1]) === w1.x && w1.n === w0.n + 1 && w0.off === 0 && w1.off === 0, `track positions ${pv.join(', ')}; ${JSON.stringify({ from: w0, to: w1 })}`);
    await p.keyboard.press('Escape'); need(await gone(p, p.locator('.sg-media')), 'the viewer did not close');
    const skAnim = await p.evaluate(() => { const e = document.querySelector('.sg-skeleton'); return e ? [getComputedStyle(e).animationName, getComputedStyle(e, '::after').animationName, getComputedStyle(e).animationPlayState] : null; });
    check(`${label}: skeleton — breathes instead of a moving band`, !!skAnim && skAnim[0].includes('breathe') && skAnim[1] === 'none' && skAnim[2] === 'running', JSON.stringify(skAnim));
  });

  test('tabs', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('dashboard');
    const tab = hook(p.locator('[data-demo=dashboard]'), 'tab', 'products-tab');
    const tp = await watch(p, `() => document.querySelector('[data-demo=dashboard] [role=tab][data-case="products-tab"]').click()`, '.sg-tabs__panel', 300);
    /* the Products tab chosen, and the panel shown its own */
    const chosen = await tab.getAttribute('aria-selected'), id = await tab.getAttribute('id');
    const panel = await p.evaluate(() => [...document.querySelectorAll('[data-demo=dashboard] .sg-tabs__panel')].filter((e) => !e.hidden).map((e) => e.getAttribute('aria-labelledby')));
    check(`${label}: tabs — the new panel fades in place (no slide)`, still(tp) && !!tp.fade && chosen === 'true' && panel.length === 1 && panel[0] === id, JSON.stringify({ ...tp, chosen, panel }));
  });

  test('charts', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    /* recorded from before the page mounts, until it has loaded and is still */
    await go('charts', CHARTS_RECORDER);
    need(await settle(p, 900), 'the charts did not come to rest');
    const rec = await p.evaluate(() => { const r = window.__rmCharts; r.on = false; return r; });
    const moving = rec.anims.filter((a) => a.props.some((n) => n !== 'opacity')), fades = rec.anims.filter((a) => a.props.length && a.props.every((n) => n === 'opacity') && a.fromClear);
    check(`${label}: charts — lines are simply there (no drawing in), bars do not rise, the donut does not turn`, rec.lines > 0 && rec.draw === 0 && still(rec.bars) && still(rec.cols) && still(rec.ring) && !moving.length && fades.length > 0,
      JSON.stringify({ draw: rec.draw, bars: rec.bars, cols: rec.cols, ring: rec.ring, fadedOn: [...new Set(fades.map((a) => a.on))], frames: rec.frames, lines: rec.lines, fades: fades.length, moving: moving.slice(0, 4) }));
  });

  test('accordion', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('display');
    await p.locator('[data-demo=accordion]').scrollIntoViewIfNeeded();
    const trigger = p.locator('[data-demo=accordion] .sg-accordion__trigger').nth(1), was = await trigger.getAttribute('aria-expanded');
    const h0 = await p.evaluate(() => Math.round(document.querySelectorAll('[data-demo=accordion] .sg-accordion__region')[1].getBoundingClientRect().height));
    const acc = await trace(p, `() => document.querySelectorAll('[data-demo=accordion] .sg-accordion__trigger')[1].click()`, `() => Math.round(document.querySelectorAll('[data-demo=accordion] .sg-accordion__region')[1].getBoundingClientRect().height)`, 300);
    const hs = [...new Set(acc.map(([, h]) => h))], is = await trigger.getAttribute('aria-expanded');
    /* closed before (no height), open after to the height of its content, every frame at one or the other */
    const full = await p.evaluate(() => Math.round(document.querySelectorAll('[data-demo=accordion] .sg-accordion__region')[1].scrollHeight));
    check(`${label}: accordion — the section opens at once (no unfolding)`, hs.length <= 2 && h0 === 0 && hs.every((h) => h === h0 || h === hs.at(-1)) && was === 'false' && is === 'true' && hs.at(-1) > 20 && Math.abs(hs.at(-1) - full) <= 1, `heights ${hs.join(' → ')} (content ${full}), expanded ${was} → ${is}`);
  });

  test('pointer light', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('material');
    /* across the first glass surface, where its light would follow the pointer, read every frame from before the
       sweep to two frames after it; fixed: the pace of the hand, 16 ms a step */
    const glass = p.locator('.docs__page .sg-glass').first();
    await glass.scrollIntoViewIfNeeded();
    await mark(glass);
    await p.evaluate(() => { const e = document.querySelector('[data-e2e-target]'), out = window.__hk = { lit: 0, frames: 0, k: '0', shown: '' }; window.__hkOn = true;
      const f = () => { if (!window.__hkOn) return; const k = getComputedStyle(e).getPropertyValue('--sg-hk') || '0', shown = getComputedStyle(e, '::after').display; out.frames++; out.k = k; out.shown = shown; if (+k !== 0 && shown !== 'none') out.lit++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const g = await glass.boundingBox(), framesBefore = await p.evaluate(() => window.__hk.frames);
    for (let i = 0; i < 8; i++) { await p.mouse.move(g.x + g.width * (0.2 + i * 0.08), g.y + g.height / 2); await p.waitForTimeout(16); }
    await frames2(p);
    const hk = await p.evaluate(() => { window.__hkOn = false; return window.__hk; });
    /* read in frames drawn after the sweep began, two at least */
    check(`${label}: no pointer light`, hk.frames >= framesBefore + 2 && hk.lit === 0 && (+hk.k === 0 || hk.shown === 'none'), JSON.stringify({ ...hk, framesBefore }));
  });

  test('spinner', async ({ newPage }) => {
    const { p, go } = await mode.open(newPage);
    await go('lists');
    const sp = await p.locator('.sg-spinner').first().evaluate((e) => ({ name: getComputedStyle(e).animationName, dur: getComputedStyle(e).animationDuration, iter: getComputedStyle(e).animationIterationCount, state: getComputedStyle(e).animationPlayState }));
    check(`${label}: spinner keeps turning, slowly`, sp.name !== 'none' && sp.state === 'running' && parseFloat(sp.dur) >= 1 && sp.iter === 'infinite', JSON.stringify(sp));
  });
});

/* control: without reduced motion the same tab tap stretches (so the rigidity check above means something) */
if (!process.env.SANITY) test('control', async ({ newPage }) => {
  const p = await newPage();
  await load(p, 'navigation');
  const w = await trace(p, `() => document.querySelectorAll('.sg-tabbar__bar .sg-tabbar__item')[3].click()`, `() => document.querySelector('.sg-tabbar__indicator').getBoundingClientRect().width`);
  const stretch = Math.max(...w.map(([, x]) => x)) - w[0][1];
  check('control: without reduced motion the tab drop stretches', stretch > 15, `stretch ${stretch.toFixed(0)} px`, { timing: true });
});
