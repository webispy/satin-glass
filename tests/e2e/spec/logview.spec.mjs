// LogView (#25) on the docs "Typography" page ("로그"): it opens at the last line, named by its title, with only the
// lines around the view drawn; streaming while following keeps the view at the end; a wheel or a key up pauses it,
// the first line in view stays put as lines arrive and the oldest are dropped, and Jump to end (named with the count
// of new lines) goes back and follows, the focus moving to the scroller when it had the button; End follows, Home
// goes to the top. Ctrl/Cmd+F inside the log opens its search: the active match is said with its line and shown
// inside the view on both axes, Enter moves on, Escape gives the focus back to the Search button. Not wrapped, lines
// scroll sideways under a gutter that stays put; wrapping keeps the line in view and fits the width. The four themes
// (the text and the numbers against the surface), 390 px and right to left. Dropping the oldest half under a paused
// view clamps its position without moving the line in view or following; the page's follow option off and Jump to end;
// Escape from the match buttons; a sole match shown again by Enter; forced colours. Not wrapped, the numbers are one
// sticky gutter column (#253), level with the rows and not selected with them.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/logview.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/logview -g 'follow option' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test reduces motion, as the suite did, and the themes' tests leave
//   Q's theme out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order (the four themes a test each); the checks are the suite's own
// lines, with the same names. Each test names its language (Korean, English for right to left), as the suite did,
// whatever E2E_LANG says. The suite's fixed waits are now waits for what they waited for: the log at rest (pw.quiet,
// where nothing streams); lines arrived while following (the last line drawn further on) or while paused (the count
// of new lines on Jump to end grown); the view paused (Jump to end shown) or following again (at the end, no Jump to
// end, the focus on the scroller where a key put it); 100,000 lines in; a press's scroll (at the top, moved up by a
// drop) done; a search's match said, moved on or shown; wrapping on or off. A wait that runs out fails its check, or
// throws where the steps after it stand on it. Left fixed, each with its reason: the wheel's events two frames apart
// (a hand's pace); the wheel's gesture (400 ms) let run out before a drop that must come after it; two frames to draw the rows of a new place before a drop timed to land inside the wheel's gesture
// (the 400 ms is what is checked); and three frames after Jump to end, which must be at the end "at once". The page
// errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, OWN, skip, pw, hook, engine } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1'. Every test reduces motion and names its
   language, as the suite did, and draws the demo's own lines (not Q's log=even); one that names its theme (`drop`)
   leaves Q's theme out */
const Q = process.env.Q || '';
const withQ = (own, drop = []) => { const q = new URLSearchParams(Q); for (const k of [...drop, ...OWN, 'log']) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };
const THEME = ['mode', 'hc'];
/* the LogView's own words, in Korean: the tests that find by them pin lang=ko */
const LV = words('ko-KR').logView;
/* until the page has answered (pw.quiet), 3 s at most: only where nothing streams */
const settle = (p) => pw.quiet(p, { max: 3000 });
/* a step the rest of a test stands on: when it did not happen, the test ends here */
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* until a condition read from the page holds (or the time is up): its last value, for the report */
async function until(read, test, ms = 5000) {
  const end = Date.now() + ms;
  let v = await read();
  while (!test(v) && Date.now() < end) { await new Promise((r) => setTimeout(r, 30)); v = await read(); }
  return v;
}

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/type`);
  const demo = p.locator('[data-demo="log"]');
  await demo.locator('.sg-logview__line').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  await settle(p);
  const sc = demo.locator('.sg-logview__scroll');
  return { p, demo, sc };
};
const state = (sc) => sc.evaluate((el) => {
  const v = el.getBoundingClientRect();
  const rows = [...el.querySelectorAll('.sg-logview__line')];
  const top = v.top + parseFloat(getComputedStyle(el).paddingTop) * 0;
  const firstIn = rows.find((r) => r.getBoundingClientRect().bottom > top + 0.5);
  return {
    top: el.scrollTop, dist: el.scrollHeight - el.clientHeight - el.scrollTop, rows: rows.length, sw: el.scrollWidth, cw: el.clientWidth,
    last: rows.at(-1)?.dataset.line, line: firstIn?.dataset.line, h: firstIn?.offsetHeight, off: firstIn ? Math.round((firstIn.getBoundingClientRect().top - top) * 10) / 10 : null,
    jump: el.parentElement.querySelector('.sg-logview__jump-button')?.textContent ?? null,
  };
});
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
/* a wheel over the middle of the log, in steps a frame or two apart, as a hand's wheel gives them */
const wheelOver = async (p, sc, dy, steps = 1) => {
  const r = await sc.boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, dy); await frames(p, 2); }
};
/* a move of the reader's to a place given as a share of the log: a wheel event first (a change of position is the
   reader's only within a gesture), then the position */
const moveTo = (sc, share, plus = 0) => sc.evaluate((el, [share, plus]) => { el.dispatchEvent(new WheelEvent('wheel', { deltaY: -1 })); el.scrollTop = Math.round((el.scrollHeight - el.clientHeight) * share) + plus; return performance.now(); }, [share, plus]);
/* the wrap toggle pressed: until it says so and no line runs past the width (or, unwrapped, until one does again) */
const toggleWrap = async (p, sc, on) => {
  await press(p, LV.wrap);
  const pressed = () => p.locator('[data-demo="log"]').getByRole('button', { name: LV.wrap, exact: true }).getAttribute('aria-pressed');
  need((await until(pressed, (v) => v === String(on))) === String(on), `the wrap toggle did not turn ${on ? 'on' : 'off'}`);
  await until(() => state(sc), (v) => (on ? v.sw <= v.cw + 1 : v.sw > v.cw + 1));
  await settle(p);
};
const press = async (p, name) => { await p.locator('[data-demo="log"]').getByRole('button', { name, exact: true }).click(); };
/* the demo's own buttons, by their hooks (start, stop, follow, drop-half, fill, clear): their words are the demo's */
const tap = async (p, id) => { await hook(p.locator('[data-demo="log"]'), 'button', id).click(); };
/* the count of new lines Jump to end says (0 without the button), and the last line drawn as a number */
const fresh = (s) => Number((s.jump ?? '').match(/([\d,]+)\D*$/)?.[1].replace(/,/g, '') ?? 0);
const lastOf = (s) => Number(s.last ?? 0);
const AT_END = (s) => s.dist <= 1 && s.jump === null;
/* 100,000 lines pressed in: until the log holds them, at its end */
const fill = async (p, sc) => {
  const before = lastOf(await state(sc));
  await tap(p, 'fill');
  const s = await until(() => state(sc), (v) => lastOf(v) >= before + 100000 && v.dist <= 1);
  need(lastOf(s) >= before + 100000 && s.dist <= 1, `100,000 lines were not taken, at the end: ${JSON.stringify(s)}`);
  await settle(p);
};

/* ---- opening, following, pausing, jumping ---- */
test('opening, following, pausing, jumping', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage);
  check('named by its title', await sc.getAttribute('role') === 'region' && (await p.locator('#' + await sc.getAttribute('aria-labelledby')).textContent()) === '빌드 로그');
  let s = await state(sc);
  check('opens at the last line, few lines drawn', s.dist <= 1 && s.last === '2000' && s.rows < 120, JSON.stringify(s));
  /* a scrollbar that takes room (none in the engines' headless runs on macOS) takes it from the lines */
  const ch = await sc.evaluate((el) => el.clientHeight);
  check('at the end, the default height shows whole lines: the top one is not cut (#609 R-113)', ch !== 308 || s.off === 0, JSON.stringify({ ch, ...s }));
  await tap(p, 'start');
  /* until some lines have arrived (50 a frame) */
  s = await until(() => state(sc), (v) => lastOf(v) > 2500);
  check('streaming, following: the view stays at the end', s.dist <= 1 && Number(s.last) > 2000 && s.rows < 120 && s.jump === null, JSON.stringify(s));
  await wheelOver(p, sc, -100, 4);
  /* until paused (Jump to end shown), then until more lines have arrived under the paused view */
  const paused = await until(() => state(sc), (v) => v.jump !== null);
  need(paused.jump !== null, 'the wheel did not pause the log');
  /* Firefox scrolls a wheel step smoothly: the last step may still be landing when Jump to end shows. The place the
     wheel left is the line in view once it has stood still for three reads two frames apart (2 s); it may differ
     from the place shown with Jump to end only by whole wheel steps up (100 px) */
  let a = paused, still = 0;
  for (const t0 = Date.now(); still < 3 && Date.now() - t0 < 2000;) {
    await frames(p, 2);
    const v = await state(sc);
    if (v.line === a.line && Math.abs(v.off - a.off) <= 1) still++; else { still = 0; a = v; }
  }
  const landed = (Number(paused.line) - Number(a.line)) * a.h + (a.off - paused.off);
  need(still >= 3, `the view did not stand still within 2 s of the wheel: ${JSON.stringify(paused)} → ${JSON.stringify(a)}`);
  need(landed >= -1 && Math.abs(landed - Math.round(landed / 100) * 100) <= 1, `after Jump to end showed, the view moved by ${landed} px, not whole wheel steps up: ${JSON.stringify(paused)} → ${JSON.stringify(a)}`);
  const c = await until(() => state(sc), (v) => fresh(v) >= fresh(a) + 500);
  check('a wheel up pauses: the line in view stays put as lines arrive', fresh(c) >= fresh(a) + 500 && a.line === c.line && Math.abs(a.off - c.off) <= 1 && c.dist > 100, `${JSON.stringify(a)} → ${JSON.stringify(c)}${paused.line !== a.line || paused.off !== a.off ? `, shown at ${paused.line} ${paused.off}` : ''}`);
  check('Jump to end shows, with the count of new lines', /^로그 끝으로 이동 · 새 로그 [\d,]+줄$/.test(c.jump ?? ''), c.jump);
  const jb = demo.locator('.sg-logview__jump-button');
  await jb.focus();
  await p.keyboard.press('Enter');
  const onScroller = () => p.evaluate(() => !!document.activeElement?.classList.contains('sg-logview__scroll'));
  s = await until(() => state(sc), AT_END);
  const focus = await until(onScroller, (v) => v, 1000);
  check('Jump to end by keyboard: at the end, following, the focus on the scroller', s.dist <= 1 && s.jump === null && focus, JSON.stringify(s));
  /* more lines arrived: the last drawn further on, the view still at the end */
  const was = lastOf(s);
  s = await until(() => state(sc), (v) => lastOf(v) >= was + 500);
  check('and it follows again', s.dist <= 1 && lastOf(s) >= was + 500, JSON.stringify(s));
  await sc.focus();
  /* WebKit starts a key's smooth scroll at its next frame, and drops it while the content under it changes: with the
     page held up past the log's 400 ms gesture (a loaded runner), or now and then without, the log has gone back to
     the end by then and the scroll never starts, as for a reader on that page. In WebKit, until the log has moved up
     from where it stood at the key at any moment (1.5 s; once paused, a change of the window of rows may move it down
     again), PageUp then, up to twice more, each try logged; a move up that did not pause fails at once */
  const tries = [];
  for (let n = 0; n < (engine === 'webkit' ? 3 : 1); n++) {
    await sc.evaluate((el) => {
      el.__low = Infinity; el.__at = -Infinity;   /* a key that never reached the scroller is no move */
      el.onkeydown = () => { el.__low = el.__at = el.scrollTop; };
      el.onscroll = () => { el.__low = Math.min(el.__low, el.scrollTop); };
    });
    await p.keyboard.press('PageUp');
    const [at, low] = await until(() => sc.evaluate((el) => [el.__at, el.__low]), ([at, low]) => low < at - 1, 1500);
    tries.push({ at, low });
    if (low < at - 1) break;
  }
  await sc.evaluate((el) => { el.onkeydown = el.onscroll = null; });
  s = await until(() => state(sc), (v) => v.dist > 1 && v.jump !== null);
  check('PageUp pauses', s.dist > 1 && s.jump !== null, JSON.stringify({ ...s, tries }));
  await p.keyboard.press('End');
  s = await until(() => state(sc), AT_END);
  /* and stays there as more lines arrive (a jump to the end that did not follow again would be left behind) */
  const atEnd = lastOf(s), s2 = await until(() => state(sc), (v) => lastOf(v) >= atEnd + 500);
  check('End follows again', s.dist <= 1 && s.jump === null && lastOf(s2) >= atEnd + 500 && AT_END(s2), JSON.stringify({ s, s2 }));
  await tap(p, 'stop');
});

/* ---- 100,000 lines: Home, the anchor through dropped lines, search ---- */
test('100,000 lines: Home, the anchor through dropped lines, search, wrapping', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage);
  await fill(p, sc);
  let s = await state(sc);
  check('100,000 lines: at the end, still few drawn', s.dist <= 1 && s.rows < 120, JSON.stringify(s));
  await sc.focus();
  await p.keyboard.press('Home');
  s = await until(() => state(sc), (v) => v.top === 0);
  await settle(p);
  s = await state(sc);
  check('Home: the top', s.top === 0, JSON.stringify(s));
  /* the middle of the log, far from the lines being dropped (a line dropped from under the view gives its place to
     the first one kept) */
  await moveTo(sc, 0.5);
  await settle(p);
  const a = await state(sc);
  /* streaming at the cap: until 1,000 lines have arrived, as many dropped from the start */
  await tap(p, 'start');
  need(fresh(await until(() => state(sc), (v) => fresh(v) >= 1000)) >= 1000, 'no lines arrived under the paused view');
  await tap(p, 'stop');
  await settle(p);
  const c = await state(sc);
  check('paused while the oldest lines are dropped: the line in view stays put', a.line === c.line && Math.abs(a.off - c.off) <= 1, `${JSON.stringify(a)} → ${JSON.stringify(c)}`);
  /* sideways: the lines scroll under the gutter, which stays at the start */
  const side = await sc.evaluate((el) => { el.scrollLeft = 300; const v = el.getBoundingClientRect(), num = el.querySelector('.sg-logview__num').getBoundingClientRect(); return { over: el.scrollWidth > el.clientWidth, left: el.scrollLeft, d: Math.round(num.left - v.left) }; });
  check('not wrapped: lines scroll sideways, the gutter stays at the start', side.over && side.left === 300 && Math.abs(side.d) <= 1, JSON.stringify(side));
  /* one gutter column (#253): each number level with its row and painted over the text scrolled under it; the
     numbers are not selected with the text */
  const gut = await sc.evaluate((el) => {
    const g = el.querySelector('.sg-logview__gutter'), nums = [...g.querySelectorAll('.sg-logview__num')], rows = [...el.querySelectorAll('.sg-logview__line')];
    let worst = 0;
    rows.forEach((r, i) => { worst = Math.max(worst, Math.abs(r.getBoundingClientRect().top - nums[i].getBoundingClientRect().top)); });
    const same = nums.every((x, i) => x.textContent === rows[i].dataset.line);
    const vt = el.getBoundingClientRect().top, inView = nums.find((x) => x.getBoundingClientRect().top > vt + 40), nr = inView.getBoundingClientRect();
    g.style.pointerEvents = 'auto'; const hit = document.elementFromPoint(nr.left + nr.width / 2, nr.top + nr.height / 2); g.style.pointerEvents = '';
    return { sticky: getComputedStyle(g).position, perRow: el.querySelectorAll('.sg-logview__line .sg-logview__num').length, count: nums.length === rows.length, same, worst, over: g.contains(hit), bg: getComputedStyle(g).backgroundColor };
  });
  check('one sticky gutter, no sticky cell per row: its numbers level with the rows, over the text scrolled under it', gut.sticky === 'sticky' && gut.perRow === 0 && gut.count && gut.same && gut.worst <= 0.5 && gut.over && gut.bg !== 'rgba(0, 0, 0, 0)', JSON.stringify(gut));
  await sc.evaluate((el) => { el.scrollLeft = 0; });
  /* search */
  await sc.focus();
  await p.keyboard.press('ControlOrMeta+f');
  const field = demo.getByRole('searchbox', { name: LV.search });
  check('Ctrl/Cmd+F in the log opens its search', await field.evaluate((f) => f === document.activeElement));
  await p.keyboard.type('budget');
  const status = () => demo.locator('.sg-logview > [role="status"]').first().textContent();
  const SAID = /^[\d,]+개 중 [\d,]+번째, [\d,]+번째 줄$/;
  /* until the whole query's match is the active one (not one of a part typed so far) */
  const activeMark = () => sc.evaluate((el) => el.querySelector('mark[data-active]')?.textContent ?? null);
  await until(activeMark, (t) => t?.toLowerCase() === 'budget');
  const said = await until(status, (t) => SAID.test(t ?? ''));
  await settle(p);
  check('the active match is said with its line', SAID.test(said) && (await activeMark())?.toLowerCase() === 'budget', said);
  const seen = async () => sc.evaluate((el) => {
    const m = el.querySelector('mark[data-active]'); if (!m) return null;
    const v = el.getBoundingClientRect(), r = m.getBoundingClientRect(), gut = el.querySelector('.sg-logview__num').getBoundingClientRect().right;
    return { inY: r.top >= v.top && r.bottom <= v.top + el.clientHeight, inX: r.left >= gut && r.right <= v.left + el.clientWidth, left: el.scrollLeft };
  });
  const m1 = await seen();
  check('the active match is inside the view on both axes (scrolled sideways to it)', m1?.inY && m1?.inX && m1.left > 0, JSON.stringify(m1));
  const pageY = await p.evaluate(() => scrollY);
  await p.keyboard.press('Enter');
  /* the match's place: "N개 중 M번째" */
  const nth = (t) => Number((t ?? '').match(/중 ([\d,]+)번째/)?.[1].replace(/,/g, '') ?? NaN);
  const said2 = await until(status, (t) => SAID.test(t ?? '') && nth(t) === nth(said) + 1);
  await settle(p);
  const m2 = await seen();
  check('Enter moves to the next match and shows it; the page stays', SAID.test(said2) && nth(said2) === nth(said) + 1 && m2?.inY && m2?.inX && (await p.evaluate(() => scrollY)) === pageY, `${said2} ${JSON.stringify(m2)}`);
  /* a sole match, the view moved away from it: Enter shows it again */
  await field.fill('module-50000.ts');
  need((await until(() => demo.locator('.sg-logview__count').textContent(), (t) => t === '1 / 1')) === '1 / 1', 'the sole match was not found');
  await settle(p);
  await moveTo(sc, 0.9);
  await settle(p);
  need(!(await seen())?.inY, 'the view did not move away from the match');   /* the match out of view, or not drawn */
  await field.press('Enter');
  const again = await until(seen, (v) => v?.inY);
  await settle(p);
  check('a sole match, the view moved away: Enter shows it again', again?.inY && (await demo.locator('.sg-logview__count').textContent()) === '1 / 1', JSON.stringify(again));
  await demo.getByRole('button', { name: LV.next }).focus();
  await p.keyboard.press('Escape');
  check('Escape (from the Next button) closes it and gives the focus back to the Search button', (await p.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === '로그 검색' && await demo.locator('mark').count() === 0);
  /* wrapping keeps the line in view */
  await moveTo(sc, 1 / 3, 7);
  await settle(p);
  const w0 = await state(sc);
  await toggleWrap(p, sc, true);
  const w1 = await state(sc);
  check('wrapping keeps the line in view and fits the width', w0.line === w1.line && Math.abs(w0.off - w1.off) <= 2 && w1.sw <= w1.cw + 1 && w0.top > 10000, `${JSON.stringify(w0)} → ${JSON.stringify(w1)}`);
  await toggleWrap(p, sc, false);
  const w2 = await state(sc);
  check('and unwrapping too', w2.sw > w2.cw + 1 && w2.line === w1.line && Math.abs(w2.off - w1.off) <= 2, `${JSON.stringify(w1)} → ${JSON.stringify(w2)}`);
});

/* ---- dropping lines in bulk while paused near the end: the position is clamped by the browser, not moved by the
   reader; the line in view stays put and following stays off ---- */
test('dropping lines in bulk while paused near the end', async ({ newPage }) => {
  const { p, sc } = await open(newPage);
  await fill(p, sc);
  await moveTo(sc, 0.8, 13);
  /* at rest (the move's scroll handled, which starts the gesture's 400 ms again: GESTURE_MS in logview.tsx), then
     450 ms, fixed, as the drop must come after the gesture */
  await settle(p);
  await p.waitForTimeout(450);
  const a = await state(sc);
  /* until the drop has moved the position up, then at rest */
  await tap(p, 'drop-half');
  await until(() => state(sc), (v) => v.top < a.top);
  await settle(p);
  const c = await state(sc);
  const follow = await hook(p.locator('[data-demo="log"]'), 'button', 'follow').getAttribute('aria-pressed');
  check('the oldest half dropped under a paused view (its position clamped): the line in view stays put, still paused', a.line === c.line && Math.abs(a.off - c.off) <= 1 && c.top < a.top && follow === 'false' && c.jump !== null, `${JSON.stringify(a)} → ${JSON.stringify(c)} follow=${follow}`);
  /* again within the wheel's gesture (dropped at once after a wheel up): still a clamp, not the reader's move */
  const moved = await moveTo(sc, 0.8, 13);
  /* the rows of the new place drawn first (a loaded runner may not have drawn them yet): two frames, fixed, as the
     drop must land within 400 ms of the wheel */
  await frames(p, 2);
  const a2 = await state(sc);
  check('the line in view read before the drop', a2.line != null && a2.off != null, JSON.stringify(a2));
  /* pressed in the page, at once, so the drop lands inside the gesture: the time is checked, to when the drop has
     moved the position up (in the press itself, as React commits a click's update before it returns; else the first
     frame after) */
  const dropped = await p.evaluate(() => new Promise((r) => {
    const el = document.querySelector('[data-demo="log"] .sg-logview__scroll'), top = el.scrollTop;
    document.querySelector('[data-demo="log"] button[data-case="drop-half"]').click();
    const look = (t0) => (el.scrollTop < top ? r(performance.now()) : performance.now() - t0 > 2000 ? r(Infinity) : requestAnimationFrame(() => look(t0)));
    if (el.scrollTop < top) r(performance.now()); else look(performance.now());
  }));
  check('the drop came within the 400 ms of the wheel', dropped - moved < 400, `${Math.round(dropped - moved)} ms`);
  await until(() => state(sc), (v) => v.top < a2.top);
  await settle(p);
  const c2 = await state(sc);
  check('dropped within 400 ms of a wheel up: the line in view stays put', a2.line === c2.line && Math.abs(a2.off - c2.off) <= 1 && c2.top < a2.top, `${JSON.stringify(a2)} → ${JSON.stringify(c2)}`);
});

/* ---- the follow option from the page (controlled): turned off, the view stays as lines arrive; Jump to end goes to
   the end, asks to follow, and the page turns it back on ---- */
test('the follow option from the page', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage);
  const toggle = hook(demo, 'button', 'follow');
  await tap(p, 'start');
  need(lastOf(await until(() => state(sc), (v) => lastOf(v) > 2500)) > 2500, 'no lines arrived');
  /* turned off: until paused (Jump to end shown), then until more lines have arrived under the view */
  await toggle.click();
  const a = await until(() => state(sc), (v) => v.jump !== null);
  need(a.jump !== null, 'follow off did not pause the log');
  const c = await until(() => state(sc), (v) => fresh(v) >= fresh(a) + 500);
  check('follow={false} from the page: the view stays, Jump to end shown', fresh(c) >= fresh(a) + 500 && a.line === c.line && Math.abs(a.off - c.off) <= 1 && c.dist > 100 && c.jump !== null && (await toggle.getAttribute('aria-pressed')) === 'false', `${JSON.stringify(a)} → ${JSON.stringify(c)}`);
  /* three frames, fixed: it must be at the end at once */
  await demo.locator('.sg-logview__jump-button').click();
  await frames(p, 3);
  const d = await state(sc);
  check('Jump to end: at the end at once, and the page follows again', d.dist <= 1 && d.jump === null && (await toggle.getAttribute('aria-pressed')) === 'true', JSON.stringify(d));
  const was = lastOf(d), e = await until(() => state(sc), (v) => lastOf(v) >= was + 500);
  check('and it follows', e.dist <= 1 && lastOf(e) >= was + 500, JSON.stringify(e));
  await tap(p, 'stop');
});

/* ---- emptied while paused (#804): the page gave no lines after the reader had scrolled up, and the jump button and
   its room came and went until React stopped the page. The room is out of the flow: the box is as tall with the
   button as without ---- */
test('emptied while paused', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage);
  const box = () => sc.evaluate((el) => el.clientHeight);
  const h0 = await box();
  await moveTo(sc, 0.5);
  const a = await until(() => state(sc), (v) => v.jump !== null);
  need(a.jump !== null, 'a wheel up did not pause the log');
  check('the jump button\'s room leaves the box as tall as it was', (await box()) === h0, `${h0} → ${await box()}`);
  const emptied = async (what) => {
    await tap(p, 'clear');
    await settle(p);
    const there = await demo.locator('.sg-logview').count(), rows = await demo.locator('.sg-logview__line').count(), jump = await demo.locator('.sg-logview__jump-button').count();
    check(`${what}, then emptied: the log is there, with no line and no jump button`, there === 1 && rows === 0 && jump === 0, `log=${there} lines=${rows} jump=${jump}`);
  };
  await emptied('scrolled up');
  /* still paused, as the reader left it: the page follows again, so that the lines pressed in are followed */
  const follow = async () => { const b = hook(demo, 'button', 'follow'); if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click(); };
  check('emptied, the log is still paused', (await hook(demo, 'button', 'follow').getAttribute('aria-pressed')) === 'false');
  /* filled again, the oldest half dropped under a paused view, emptied again */
  await follow();
  await fill(p, sc);
  await moveTo(sc, 0.5);
  need((await until(() => state(sc), (v) => v.jump !== null)).jump !== null, 'a wheel up did not pause the filled log');
  await tap(p, 'drop-half');
  await settle(p);
  await emptied('100,000 lines, scrolled up, the oldest half dropped');
  await follow();
  await fill(p, sc);
  const c = await state(sc);
  check('and it fills again', lastOf(c) > 0, JSON.stringify(c));
});

/* ---- forced colours (where the engine emulates them): the active match in Highlight with an outline, the others in
   Mark, the jump button with a border ---- */
test('forced colours', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage);
  let can = true;
  try { await p.emulateMedia({ forcedColors: 'active' }); } catch { can = false; }
  can = can && await p.evaluate(() => matchMedia('(forced-colors: active)').matches);
  if (!can) skip('forced colours', 'not emulated in this engine');
  else {
    await moveTo(sc, 0.5);
    await settle(p);
    await sc.focus();
    await p.keyboard.press('ControlOrMeta+f');
    await p.keyboard.type('module');
    /* until the active match is marked among the others, then at rest */
    await until(() => demo.evaluate((d) => !!d.querySelector('mark[data-active]') && !!d.querySelector('mark:not([data-active])')), (v) => v);
    await settle(p);
    const r = await demo.evaluate((d) => {
      const on = d.querySelector('mark[data-active]'), off = d.querySelector('mark:not([data-active])'), jb = d.querySelector('.sg-logview__jump-button');
      const cs = (e) => e && getComputedStyle(e);
      return { onBg: cs(on)?.backgroundColor, onOutline: cs(on)?.outlineStyle, offBg: cs(off)?.backgroundColor, jumpBorder: jb ? cs(jb).borderTopStyle : null };
    });
    const sys = await p.evaluate(() => { const t = document.createElement('div'); document.body.append(t); const v = (c) => { t.style.backgroundColor = c; return getComputedStyle(t).backgroundColor; }; const out = { hl: v('Highlight'), mark: v('Mark') }; t.remove(); return out; });
    check('forced colours: the active match in Highlight with an outline, the others in Mark, the jump button bordered', r.onBg === sys.hl && r.onOutline === 'solid' && r.offBg === sys.mark && r.jumpBorder === 'solid', `${JSON.stringify(r)} ${JSON.stringify(sys)}`);
  }
});

/* ---- the four themes ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`the theme ${q}`, async ({ newPage }) => {
  const { p } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, THEME);
  const r = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; } } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); return base; };
    const ratio = (e) => { const bg = bgOf(e), f = rgb(getComputedStyle(e).color); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const d = document.querySelector('[data-demo="log"]');
    return { text: ratio(d.querySelector('.sg-logview__text')), number: ratio(d.querySelector('.sg-logview__num')), title: ratio(d.querySelector('.sg-logview__title')) };
  });
  const min = q.includes('hc') ? 7 : 4.5;
  check(`${q}: the text, the numbers and the title at least ${min}:1`, r.text >= min && r.number >= min && r.title >= min, JSON.stringify(r));
});

/* ---- 390 px, right to left ---- */
test('390 px, wrapped', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage, 'rm=1&lang=ko', 390);
  await toggleWrap(p, sc, true);
  const r = await p.evaluate(() => ({ page: document.scrollingElement.scrollWidth, w: innerWidth }));
  const s = await state(sc);
  const head = await demo.locator('.sg-logview__actions').boundingBox();
  const lv = await demo.locator('.sg-logview').boundingBox();
  check('390 px, wrapped: no sideways scroll, the buttons inside', r.page <= r.w && s.sw <= s.cw + 1 && head.x + head.width <= lv.x + lv.width + 0.5 && s.dist <= 1, `${JSON.stringify(r)} ${JSON.stringify(s)}`);
});
test('right to left', async ({ newPage }) => {
  const { p, demo, sc } = await open(newPage, 'rm=1&lang=en');
  await p.evaluate(() => document.documentElement.setAttribute('dir', 'rtl'));
  await settle(p);
  const r = await sc.evaluate((el) => { const v = el.getBoundingClientRect(), num = el.querySelector('.sg-logview__num').getBoundingClientRect(); return { dir: getComputedStyle(el).direction, d: Math.round(num.left - v.left) }; });
  const t = await demo.locator('.sg-logview__title').boundingBox(), a = await demo.locator('.sg-logview__actions').boundingBox();
  check('right to left: lines left to right with the gutter on the left; the header follows the page', r.dir === 'ltr' && Math.abs(r.d) <= 1 && a.x < t.x, JSON.stringify(r));
});

/* a drag by hand from a line's text down across the gutter, paused in the middle of 100,000 lines (#253) */
test('a drag across the gutter', async ({ newPage }) => {
  const { p, sc } = await open(newPage);
  await fill(p, sc);
  await moveTo(sc, 0.5);
  await settle(p);
  await sc.evaluate((el) => { el.scrollLeft = 0; });
  const drag = await sc.evaluate((el) => {
    const vt = el.getBoundingClientRect().top, rows = [...el.querySelectorAll('.sg-logview__line')].filter((r) => r.getBoundingClientRect().top > vt + 30);
    const t = rows[0].querySelector('.sg-logview__text').getBoundingClientRect(), g = el.querySelector('.sg-logview__gutter').getBoundingClientRect(), end = rows[4].getBoundingClientRect();
    return { x0: t.left + 40, y0: t.top + t.height / 2, x1: g.left + g.width / 2, y1: end.top + end.height / 2, lines: rows.slice(1, 4).map((r) => r.dataset.line), above: rows[0].previousElementSibling?.dataset.line, last: rows[4].dataset.line };
  });
  await p.evaluate(() => getSelection().removeAllRanges()); /* a press inside a selection would drag it instead */
  await p.mouse.move(drag.x0, drag.y0); await p.mouse.down(); await p.mouse.move(drag.x1, drag.y1, { steps: 8 }); await p.mouse.up();
  const picked = await p.evaluate(() => { const t = getSelection().toString(); getSelection().removeAllRanges(); return t; });
  const texts = await sc.evaluate((el, ls) => ls.map((l) => el.querySelector(`[data-line="${l}"] .sg-logview__text`)?.textContent ?? '?'), [...drag.lines, drag.above, drag.last]);
  const [far, end] = texts.splice(3);
  check('a drag across the gutter selects the lines\' text to the start of the line under the pointer and none of the numbers', texts.every((x) => picked.includes(x)) && !picked.includes(far) && picked.trimEnd().endsWith(texts[2]) && !picked.includes(end.slice(0, 8)) && !picked.includes(`${drag.lines[0]}\n${drag.lines[1]}`), JSON.stringify({ picked: picked.slice(0, 400), lines: drag.lines, texts }));
});
