// MessageList (#12) on the docs "Conversation" page ("대화"): a named, focusable scroller holding a list; it opens at
// the latest message and follows an answer as it streams (aligned before each frame is drawn), leaves the end on a small
// move up and keeps the message in view still while the answer grows below, follows again when moved back into 24 px
// of the end; Jump to latest (bottom centre, 12 px in, glass, the count in its name) goes to the end, hands its focus to
// the scroller and keeps focused content clear of it; older messages load on approach (once; the first try fails, the
// button retries, a double press loads once) with the message in view held to 1 px, also while the tail streams; one
// label per day; a 10 000-message history mounts a bounded window (aria-posinset/setsize) and grows the page by the
// list's frame, not by the messages in it, also after Show all (#255); it keeps a focused row, Tab and
// Shift+Tab cross the window, Show all renders every row; a size change the observer has not reported yet (held by a
// wrapper the page gets before it loads) meeting the reader's move, a scrollbar let go, an update or 1 000 earlier
// messages, and a long scrollbar jump: the message read held to 1 px, the jump's destination drawn where the
// scrollbar put it; more than 60 short messages in a tall view all drawn (#165); 390 px, right to left, four themes,
// reduced transparency, forced colours; in a glass pane, Jump to latest keeps its shadow, rim and an opaque fill,
// hovered too, the glass ink in a clear pane and only its system border in forced colours (#192). With ML_PERF=1 (the
// timing phase), only frames at CPU ×4 in Chromium on the GPU, as perf.mjs: following a tail updated 20 times a second
// and scrolling up through 10 000 messages while it streams, and the first positioned frame (recorded).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/messagelist.spec.mjs; or by hand against a served docs build,
// one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/messagelist -g 'rt=1' --trace on
//   (ML_PERF=1 for the frames at CPU ×4 alone, as run.mjs's timing phase sets it; Q for settings:
//   Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the tests that read
//   the button's paint (the themes, forced colours) and the frames test leave Q's theme and transparency out)
// covers: data, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme and setting it went through, and the forced colours block, Chromium only, a
// test that skips in the other engines); the checks are the suite's own lines, with the same names. Each test names
// its language, as the suite did, whatever E2E_LANG says. With ML_PERF=1 the frames test is the only one, as the suite
// ran only that phase, and skips outside Chromium. The page errors of every test are checked together at the end of
// the run (line-reporter.mjs), in place of the suite's own "no page errors" lines.
// Fixed waits replaced by the condition they covered: 300 ms after each page loaded, until the live list is still
// (pw.quiet on its demo); 4.5 s and 5 s to let the answers finish, until the last message holds the whole answer;
// 300 ms for the count to reach the button's name, until it has; 150 ms after the list was put just above an action,
// until Jump to latest shows and the list is still; 100 ms for the approach to start a load, until the button says it
// is loading; 400 ms for the answer to begin streaming, until it has begun; 800 ms for a page still on its way, until
// no load is running; 300, 400 and 300 ms around a glass pane and a hover, until the button's transitions have ended;
// 300 ms after the top was reached and 200 and 300 ms after a load from the keyboard failed or ended, until the list
// is still; in the frames test, 800 ms before and after the history is made, until the page is still. Kept, each
// with its reason: 1.5 s, 500 ms and 800 ms that the end is watched while an answer grows (the span measured); eight
// 100 ms steps that the message in view is read at while the answer grows; 150 ms after a focus given by script,
// before keys (WebKit takes them a moment later, with nothing to show it has); 1.3 s that no retry may come in; 300 ms
// of updates while the observer's reports are held; 300 ms after a load from the keyboard failed with the reader
// scrolled away (the span a wrong move would come in); and in the frames test, 500 ms of the stream before it is
// measured, 600 ms after the first wheel (the frame the renderer waits in), and the wheel's 50 ms rhythm.
import os from 'node:os';
import { test, check, skip, withQ, engine, launch, pw } from '../fixtures.mjs';
import { words } from '../words.mjs';

const PERF = process.env.ML_PERF === '1';
/* a test that reads the button's paint: Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab', BACKTAB = engine === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab';
const DEMO = '[data-demo="messagelist"]';
/* the Composer's and the MessageList's own words, in Korean: the tests that find by them pin lang=ko */
const C = words('ko-KR').composer, ML = words('ko-KR').messageList;

const open = async (newPage, q = '', width = 1280, { init, drop = [], ...opts } = {}) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...opts });
  if (init) await p.context().addInitScript(init);
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/conversation`);
  await p.locator(`${DEMO} .sg-messagelist__row`).first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await pw.quiet(p, { root: DEMO });
  return { p };
};
const LIVE = '[data-demo="messagelist"] .sg-messagelist', LONG = '[data-demo="messagelist-long"] .sg-messagelist';
/* the chat demo's Composer sends only a draft: one is typed first when the field is empty */
const sendIn = async (p, text = '어떻게 따라가는지 보여 주세요.') => {
  const d = p.locator(DEMO), f = d.getByRole('textbox', { name: C.field });
  if (!(await f.inputValue())) await f.fill(text);
  await d.getByRole('button', { name: C.send }).click();
};
/* the demo's answer: its first words, and its last (the answer whole) */
const ANSWER_START = '직접 해 볼 수 있도록', ANSWER_END = "'오늘'과 '어제'로 표시합니다.";
/* how many rows the live list has: taken before a send, the send's own two rows are those past it */
const rowsNow = (p) => p.locator(`${LIVE} .sg-messagelist__row`).count();
/* until the send's rows are in (`rows` before it, two more) and the last message holds the answer's text `part` (15 s
   at most: it streams a word every 60 ms) */
const lastHolds = (p, rows, part, max = 15000) => pw.until(p, ([sel, rows, part]) => { const r = document.querySelectorAll(`${sel} .sg-messagelist__row`); return r.length >= rows + 2 && r[r.length - 1].textContent.includes(part); }, [LIVE, rows, part], { max });
/* the distance to the end, and whether Jump to latest is shown */
const state = (p, sel = LIVE) => p.evaluate((sel) => { const s = document.querySelector(sel), clear = s.querySelector('.sg-messagelist__clear')?.offsetHeight ?? 0; return { dist: s.scrollHeight - s.clientHeight - s.scrollTop, distC: s.scrollHeight - clear - s.clientHeight - s.scrollTop, top: s.scrollTop, jump: !!s.querySelector('.sg-messagelist__jump-button:not([aria-hidden])'), rows: s.querySelectorAll('.sg-messagelist__row').length }; }, sel);
const frames = (p, n = 3) => p.evaluate((n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const wheelOver = async (p, sel, dy, steps = 1) => {
  const r = await p.locator(sel).boundingBox();
  await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  for (let i = 0; i < steps; i++) { await p.mouse.wheel(0, dy); await frames(p, 2); }
};
/* until the scroller has stood still for 150 ms (WebKit and Firefox scroll by the wheel smoothly) */
const settle = (p, sel = LIVE) => p.evaluate((sel) => new Promise((done) => {
  const s = document.querySelector(sel);
  let last = s.scrollTop, since = performance.now();
  const tick = (now) => { if (s.scrollTop !== last) { last = s.scrollTop; since = now; } if (now - since > 150) done(); else requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}), sel);
/* the first message in view and its offset from the scroller's top, by its text (rows are matched by content) */
const anchorOf = (p, sel = LIVE) => p.evaluate((sel) => {
  const s = document.querySelector(sel), top = s.getBoundingClientRect().top;
  for (const li of s.querySelectorAll('.sg-messagelist__row')) {
    const r = li.getBoundingClientRect();
    if (r.bottom <= top + 1) continue;
    const c = li.querySelector('.sg-messagelist__item');
    return { text: c.textContent, at: c.getBoundingClientRect().top - top };
  }
  return null;
}, sel);
const sameAnchor = async (p, a, sel = LIVE) => p.evaluate(([sel, a]) => {
  const s = document.querySelector(sel), top = s.getBoundingClientRect().top;
  const c = [...s.querySelectorAll('.sg-messagelist__item')].filter((x) => x.textContent === a.text);
  if (c.length !== 1) return null;   /* not found, or not one message */
  return +(c[0].getBoundingClientRect().top - top - a.at).toFixed(2);
}, [sel, a]);
/* the distance to the end after each layout the list answers (the page's own observer runs after the list's, in the
   same broadcast, before the frame is drawn) */
const watchEnd = (p, sel = LIVE) => p.evaluate((sel) => {
  const s = document.querySelector(sel), w = window.__end = { max: 0, n: 0 };
  w.ro = new ResizeObserver(() => { w.n++; w.max = Math.max(w.max, s.scrollHeight - s.clientHeight - s.scrollTop); });
  w.ro.observe(s.querySelector('ol'));
}, sel);
const endWatched = (p) => p.evaluate(() => { const w = window.__end; w.ro.disconnect(); return { max: +w.max.toFixed(2), n: w.n }; });

if (!PERF) test('the live conversation', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko&rm=1');
  const s = p.locator(LIVE);
  await s.scrollIntoViewIfNeeded();
  const sem = await s.evaluate((el) => ({ tag: el.tagName, tab: el.tabIndex, list: el.querySelector('ol')?.getAttribute('role'), spacers: [...el.querySelectorAll('.sg-messagelist__spacer')].every((x) => x.getAttribute('aria-hidden') === 'true'), live: el.querySelectorAll('[aria-live]:not([role=status])').length, log: el.closest('[role=log],[role=feed]') }));
  check('a focusable section named "대화" holding a list; no log, feed or live region of its own', sem.tag === 'SECTION' && sem.tab === 0 && sem.list === 'list' && sem.spacers && sem.live === 0 && !sem.log && await p.getByRole('region', { name: '대화', exact: true }).count() === 1, JSON.stringify(sem));
  let st = await state(p);
  check('opens at the latest message, following (no jump button)', st.dist <= 1 && !st.jump, JSON.stringify(st));
  const days = await s.evaluate((el) => [...el.querySelectorAll('time.sg-messagelist__day')].map((t) => [t.textContent, t.getAttribute('datetime'), t.closest('li')?.classList.contains('sg-messagelist__row'), t.nextElementSibling?.className]));
  check('day labels: "어제" and "오늘", a <time> with the day first in its message\'s row', days.length === 2 && days[0][0] === '어제' && days[1][0] === '오늘' && days.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d[1]) && d[2] && d[3] === 'sg-messagelist__item'), JSON.stringify(days));

  /* send: the person's message and an answer streaming in; the list stays at the end through every layout */
  const top0 = st.top;
  await sendIn(p);
  await watchEnd(p);
  await p.waitForTimeout(1500);   // fixed: the span the end is watched while the answer grows
  /* a starved runner may have grown the answer only once by then: wait for a second layout (up to 5 s more) */
  await p.waitForFunction(() => window.__end.n >= 2, null, { timeout: 5000 }).catch(() => {});
  const followed = await endWatched(p);
  st = await state(p);
  check('streaming: aligned to the end after every layout (each new line of the answer)', followed.n >= 2 && followed.max <= 1 && st.dist <= 1 && !st.jump && st.top - top0 > 60, JSON.stringify({ followed, st, top0 }));

  /* a small move up (40 px) while it streams: following stops; the message in view stays still while the answer grows */
  await wheelOver(p, LIVE, -40);
  await frames(p, 4);
  const a = await anchorOf(p);
  const drift = [];
  for (let i = 0; i < 8; i++) { await p.waitForTimeout(100); drift.push(await sameAnchor(p, a)); }   // fixed: the steps it is read at
  st = await state(p);
  check('a small move up leaves the end: the view holds still while the answer grows below, Jump to latest shown', st.jump && st.dist > 1 && drift.every((d) => d !== null && Math.abs(d) <= 1), JSON.stringify({ st, drift }));
  /* the button: bottom centre of the view, 12 px in, glass; no count for a growing answer */
  const jb = await s.evaluate((el) => { const b = el.querySelector('.sg-messagelist__jump-button'), r = b.getBoundingClientRect(), v = el.getBoundingClientRect(); return { bottom: +(v.bottom - r.bottom).toFixed(1), centre: +((r.left + r.right) / 2 - (v.left + el.clientWidth / 2)).toFixed(1), glass: b.classList.contains('sg-glass'), text: b.textContent, clear: el.querySelector('.sg-messagelist__clear')?.offsetHeight, h: r.height, arrow: b.querySelector('svg')?.getAttribute('aria-hidden') }; });
  check('Jump to latest: bottom centre, 12 px in, glass, arrow hidden; room as tall as it and its 12 px kept at the end', Math.abs(jb.bottom - 12) <= 1 && Math.abs(jb.centre) <= 1 && jb.glass && jb.text === '최신 메시지로 이동' && jb.arrow === 'true' && jb.clear >= jb.h + 12, JSON.stringify(jb));
  /* a new message while away: counted on the button, in its name */
  await p.locator(DEMO).getByRole('textbox', { name: C.field }).fill('하나 더');
  await sendIn(p);
  const countedBtn = p.getByRole('button', { name: '최신 메시지로 이동 새 메시지 2개', exact: true });
  await countedBtn.waitFor({ timeout: 3000 }).catch(() => {});
  const counted = await countedBtn.count();
  check('two messages sent while away: "새 메시지 2개" in the button\'s name', counted === 1, String(await s.locator('.sg-messagelist__jump-button').textContent()));
  /* Jump, from the keyboard: to the end, following, the focus on the scroller */
  await s.locator('.sg-messagelist__jump-button').focus();
  await p.keyboard.press('Enter');
  await frames(p, 3);
  st = await state(p);
  const focus = await s.evaluate((el) => document.activeElement === el);
  check('Jump to latest: at the end, following again, the focus handed to the scroller', st.dist <= 1 && !st.jump && focus, JSON.stringify({ st, focus }));
  await watchEnd(p);
  await p.waitForTimeout(500);   // fixed: the span the end is watched while the answer grows
  const after = await endWatched(p);
  check('after the jump, the stream is followed again', after.max <= 1, JSON.stringify(after));
  /* back down into 24 px of the end follows again */
  await wheelOver(p, LIVE, -120);
  await frames(p, 3);
  const away = await state(p);
  await wheelOver(p, LIVE, away.dist - 10);
  /* the answer may grow while a hold keeps the list's own writes back (the failures read the view where it ends, top
     616, with the end 24 px further: a line grown), and the list catches up once the hold is over: read frame by
     frame until it is at the end, for up to 2 s (a loaded runner) */
  const trail = [];
  for (const until = Date.now() + 2000; ;) { await frames(p, 1); st = await state(p); trail.push(Math.round(st.dist)); if ((!st.jump && st.dist <= 1) || Date.now() > until) break; }
  check('moving back down near the end follows again (the button goes)', away.jump && !st.jump && st.dist <= 1, JSON.stringify({ away, st, trail }));
  /* keyboard: the scroller takes focus; ArrowUp on it leaves the end (WebKit takes the keys a moment after a focus
     given by script, and scrolls by them smoothly: until it has moved, or 3 s) */
  /* the answers finished first: WebKit drops a key's smooth scroll while the content under it changes */
  await s.evaluate((el) => new Promise((done) => { let h = el.scrollHeight, since = performance.now(); const tick = (now) => { if (el.scrollHeight !== h) { h = el.scrollHeight; since = now; } if (now - since > 600) done(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }));
  await s.focus();
  await p.waitForTimeout(150);   // fixed: WebKit takes keys a moment after a focus given by script, with nothing to show it
  /* WebKit sometimes drops a key's smooth scroll (content changing under it): PageUp then, up to twice more */
  for (let tries = 0; tries < 3; tries++) {
    /* the position before the keys: a step the list takes at once (Page Up under reduced motion, which the list pages
       itself) has moved it by the time the keys are pressed */
    const top0 = await s.evaluate((el) => el.scrollTop);
    await p.keyboard.press(tries ? 'PageUp' : 'ArrowUp'); if (!tries) await p.keyboard.press('ArrowUp');
    const moved = await s.evaluate((el, top0) => new Promise((done) => { const t0 = performance.now(); const tick = () => (el.scrollTop < top0 - 1 ? done(true) : performance.now() - t0 > 1500 ? done(false) : requestAnimationFrame(tick)); tick(); }), top0);
    if (moved) break;
  }
  await frames(p, 4);
  st = await state(p);
  check('keyboard: arrows on the focused scroller scroll it and leave the end', st.jump && st.dist > 1, JSON.stringify(st));
  await settle(p);   /* the keys' smooth scroll done (a scroll still running would carry on under End) */
  await p.keyboard.press('End');
  await settle(p);
  st = await state(p);
  const sentAt = await rowsNow(p);
  await sendIn(p);
  await watchEnd(p);
  await p.waitForTimeout(800);   // fixed: the span the end is watched while the answer grows
  const afterEnd = await endWatched(p), st2 = await state(p);
  check('End goes back to the end, and the next answer is followed as it grows', !st.jump && st.dist <= 1 && afterEnd.n >= 1 && afterEnd.max <= 1 && st2.dist <= 1 && st2.top > st.top, JSON.stringify({ st, afterEnd, st2 }));
  /* let the answers finish */
  await lastHolds(p, sentAt, ANSWER_END);

  /* Follow latest off: the view stays; the last message's actions, focused from the keyboard, are never under the
     button (room is kept at the end while it shows) */
  await p.locator(`${DEMO} .docs-chat__follow`).click();
  await wheelOver(p, LIVE, -200);
  await settle(p);
  await p.locator(DEMO).getByRole('textbox', { name: C.field }).fill('하나 더');
  const followAt = await rowsNow(p);
  await sendIn(p);
  /* the answer finished */
  await lastHolds(p, followAt, ANSWER_END);
  const acts = s.locator('.sg-messagelist__row .sg-message__actions button');
  const n = await acts.count();
  /* the next action just out of view below, the button shown (messages below it): Tab brings it in above the button */
  await acts.nth(n - 3).focus();
  await acts.nth(n - 2).evaluate((b) => { const el = b.closest('.sg-messagelist'), r = b.getBoundingClientRect(), v = el.getBoundingClientRect(); el.scrollTop += r.top - v.bottom + 10; });
  await settle(p);
  /* Jump to latest shown, and the room the list keeps for it at its end */
  await pw.until(p, (sel) => !!document.querySelector(`${sel} .sg-messagelist__jump-button:not([aria-hidden])`), LIVE);
  await pw.quiet(p, { root: LIVE });
  const measureClear = () => s.evaluate((el) => {
    const a = document.activeElement, b = el.querySelector('.sg-messagelist__jump-button:not([aria-hidden])');
    const r = a.getBoundingClientRect(), v = el.getBoundingClientRect();
    const j = b?.getBoundingClientRect();
    return { last: a.closest('.sg-messagelist__row') === el.querySelector('.sg-messagelist__row:last-of-type'), inView: r.top >= v.top && r.bottom + 2 <= v.bottom, shown: !!b, overlap: j ? Math.max(0, Math.min(r.right + 2, j.right) - Math.max(r.left - 2, j.left)) * Math.max(0, Math.min(r.bottom + 2, j.bottom) - Math.max(r.top - 2, j.top)) : 0 };
  });
  await p.keyboard.press(TAB);
  await settle(p);
  const near = await measureClear();
  check('Follow latest off, the button shown: an action Tab brings in from below is in view, clear of the button (focus ring included)', near.shown && !near.last && near.inView && near.overlap === 0, JSON.stringify(near));
  await p.keyboard.press(TAB);
  await settle(p);
  const clearOf = await measureClear();
  check('Follow latest off: the last message\'s action, focused, is in view and clear of Jump to latest', clearOf.last && clearOf.inView && clearOf.overlap === 0, JSON.stringify(clearOf));
  await p.locator(`${DEMO} .docs-chat__follow`).click();
  await settle(p);

  /* older history: coming near the top loads once; the first try fails, said in a status; the button retries */
  const before = await s.locator('.sg-messagelist__row').count();
  /* the button as it was when it said so, kept in the page: the load fails soon after, and a read of its own can come
     when the button is back (Firefox on a busy machine). Then what the status says as the words go: they go with the
     failure, not before it */
  await s.evaluate((el) => {
    window.__loading = window.__loadingEnd = null;
    const read = () => {
      const b = el.querySelector('.sg-messagelist__load');
      if (b?.textContent === '이전 메시지를 불러오는 중…') window.__loading ??= [b.textContent, b.getAttribute('aria-disabled'), b.querySelector('[aria-hidden="true"] [role="progressbar"]') !== null];
      else if (window.__loading) { window.__loadingEnd = el.querySelector('.sg-messagelist__status')?.textContent ?? ''; seen.disconnect(); }
    };
    const seen = new MutationObserver(read);
    seen.observe(el, { subtree: true, childList: true, characterData: true, attributes: true });
  });
  await wheelOver(p, LIVE, -400, 6);
  /* the approach answered: the load started */
  await pw.until(p, () => window.__loading !== null);
  const loadingText = await p.evaluate(() => window.__loading) ?? ['never said so', null, false];
  check('approaching the top loads: the same button says so, aria-disabled, its spinner hidden', loadingText[0] === '이전 메시지를 불러오는 중…' && loadingText[1] === 'true' && loadingText[2], JSON.stringify(loadingText));
  await p.waitForFunction((sel) => document.querySelector(sel + ' .sg-messagelist__status')?.textContent === '이전 메시지를 불러오지 못했습니다', LIVE, { timeout: 4000 });
  const failedState = await s.evaluate((el) => [el.querySelector('.sg-messagelist__load').textContent, el.querySelectorAll('.sg-messagelist__row').length, window.__loadingEnd]);
  check('a failed load: said in the status, the button back to retry, no rows added', failedState[0] === '이전 메시지 불러오기' && failedState[1] === before && failedState[2] === '이전 메시지를 불러오지 못했습니다', JSON.stringify(failedState));
  /* no loop: staying near the top does not try again */
  await p.waitForTimeout(1300);   // fixed: the span a retry must not come in
  check('no automatic retry after a failure', await s.locator('.sg-messagelist__load').textContent() === '이전 메시지 불러오기');
  /* retry with a double press: one page (6 rows) arrives; the message in view stays to 1 px */
  await wheelOver(p, LIVE, 60, 2);
  await settle(p);
  const a2 = await anchorOf(p);
  await s.locator('.sg-messagelist__load').evaluate((b) => { b.click(); b.click(); });
  await p.waitForFunction(([sel, n]) => document.querySelectorAll(sel + ' .sg-messagelist__row').length > n, [LIVE, before], { timeout: 4000 });
  await frames(p, 3);
  const res = await sameAnchor(p, a2);
  const now = await s.locator('.sg-messagelist__row').count();
  check('retry: one page loaded for a double press, the status cleared, the message in view held (≤ 1 px)', now === before + 6 && res !== null && Math.abs(res) <= 1 && await s.locator('.sg-messagelist__status').textContent() === '', JSON.stringify({ before, now, res, a2 }));
  /* the next page while an answer streams at the end: until the answer has begun */
  const streamAt = await rowsNow(p);
  await sendIn(p);
  await lastHolds(p, streamAt, ANSWER_START, 3000);
  /* to the top at once: a wheel scrolls smoothly in WebKit and Firefox, and on a slow runner the load it starts near
     the top (900 ms) had ended before the view settled, so there was nothing left to measure; a jump starts it and
     settles in 150 ms */
  await s.evaluate((el) => el.scrollTo({ top: 0, behavior: 'instant' }));
  await settle(p);
  const a3 = await anchorOf(p), rows3 = await s.locator('.sg-messagelist__row').count();
  const loadNow = await s.locator('.sg-messagelist__load').textContent({ timeout: 1000 });
  check('the jump to the top while the answer streams starts the next page by itself', loadNow === '이전 메시지를 불러오는 중…', loadNow);
  if (loadNow !== '이전 메시지를 불러오는 중…') await s.locator('.sg-messagelist__load').click();
  await p.waitForFunction(([sel, n]) => document.querySelectorAll(sel + ' .sg-messagelist__row').length >= n, [LIVE, now + 8], { timeout: 4000 });
  await frames(p, 3);
  const res3 = await sameAnchor(p, a3);
  const gone = await s.locator('.sg-messagelist__load').count();
  check('the last page while the answer streams: the message in view held (≤ 1 px); no more older messages, no button', rows3 === now + 2 && res3 !== null && Math.abs(res3) <= 1 && gone === 0, JSON.stringify({ res3, a3, rows3, gone }));
  const allDays = await s.evaluate((el) => [...el.querySelectorAll('time.sg-messagelist__day')].map((t) => t.getAttribute('datetime')));
  check('one label per day, in order', allDays.length === 4 && allDays.every((d, i) => i === 0 || d > allDays[i - 1]), JSON.stringify(allDays));
});

if (!PERF) test('10 000 messages', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko&rm=1');
  /* the page's height grows by the list's frame, not by its history (#255): the rows' visually hidden text is placed
     against the scroller, inside its clip, not against an ancestor outside it */
  const pageH = () => p.evaluate(() => document.scrollingElement.scrollHeight);
  const h0 = await pageH();
  await p.locator('[data-demo-open]').click();
  const s = p.locator(LONG);
  await s.scrollIntoViewIfNeeded();
  await frames(p, 4);
  const grown = async () => { const [h, l] = await Promise.all([pageH(), s.evaluate((el) => ({ box: el.offsetHeight, content: el.scrollHeight }))]); return { grew: h - h0, ...l }; };
  let g = await grown();
  check('10 000: the page grows by the list\'s frame, not by its history', g.grew <= g.box + 50 && g.content > 100000, JSON.stringify(g));
  const win = () => s.evaluate((el) => { const r = [...el.querySelectorAll('.sg-messagelist__row')]; return { rows: r.length, pos: r.map((x) => +x.getAttribute('aria-posinset')), size: r[0]?.getAttribute('aria-setsize'), dist: el.scrollHeight - el.clientHeight - el.scrollTop }; });
  let w = await win();
  check('10 000: a bounded window at the end, aria-posinset/aria-setsize of the loaded set', w.rows > 0 && w.rows <= 40 && w.size === '10000' && w.pos.at(-1) === 10000 && w.pos.every((x, i) => i === 0 || x === w.pos[i - 1] + 1) && w.dist <= 1, JSON.stringify({ ...w, pos: [w.pos[0], w.pos.at(-1)] }));
  /* the middle: still bounded, positions there */
  await s.evaluate((el) => { el.scrollTop = el.scrollHeight / 2; });
  await frames(p, 4);
  w = await win();
  check('10 000: scrolled to the middle, still a bounded window there', w.rows <= 40 && w.pos[0] > 3000 && w.pos.at(-1) < 7000, JSON.stringify({ rows: w.rows, first: w.pos[0], last: w.pos.at(-1) }));
  /* keyboard across the window, in a history where every seventh message has an action and 60 in a row have none
     (the fixture's rule, by place in its 12 000; the latest 10 000 are loaded): from the latest action, Shift+Tab
     goes to the previous action within 50 messages, else to the message 50 back, which takes the focus itself */
  const act = (pos) => { const i = pos + 1999; return i % 7 === 0 && !(i >= 11900 && i < 11960); };
  await s.evaluate((el) => { el.scrollTop = el.scrollHeight; });
  await frames(p, 4);
  const lastAct = s.locator('.sg-messagelist__row').filter({ has: p.locator('.sg-message__actions button') }).last();
  await lastAct.locator('.sg-message__actions button').first().focus();
  const start = await p.evaluate(() => +document.activeElement.closest('.sg-messagelist__row').getAttribute('aria-posinset'));
  const want = [];
  for (let at = start, k = 0; k < 30; k++) {
    let next = null;
    for (let d = 1; d <= 50 && at - d >= 1; d++) if (act(at - d)) { next = { pos: at - d, button: true }; break; }
    if (!next) next = { pos: at - 50, button: false };
    want.push(next); at = next.pos;
  }
  await s.evaluate((el) => { window.__peak = 0; window.__mo = new MutationObserver(() => { window.__peak = Math.max(window.__peak, el.querySelectorAll('.sg-messagelist__row').length); }); window.__mo.observe(el, { childList: true, subtree: true }); });
  const seen = [];
  for (let i = 0; i < 30; i++) {
    await p.keyboard.press(BACKTAB);
    seen.push(await p.evaluate(() => { const a = document.activeElement, li = a?.closest('.sg-messagelist__row'); return li ? { pos: +li.getAttribute('aria-posinset'), button: a.tagName === 'BUTTON' } : a?.tagName; }));
  }
  const peak = await s.evaluate(() => { window.__mo.disconnect(); return window.__peak; });
  w = await win();
  check('Shift+Tab walks back through every action, past the window and across 60 messages without one (the 50th back takes the focus); never out of the list; the rows stay bounded',
    act(start) && want.some((x) => !x.button) && seen.every((x, i) => x && x.pos === want[i].pos && x.button === want[i].button) && peak <= 120 && w.rows <= 80, JSON.stringify({ start, seen: seen.map((x) => x.pos ?? x), want: want.map((x) => x.pos), peak, rows: w.rows }));
  for (let i = 0; i < 3; i++) await p.keyboard.press(TAB);
  const fwd = await p.evaluate(() => +document.activeElement?.closest('.sg-messagelist__row')?.getAttribute('aria-posinset'));
  check('Tab walks forward again', fwd === want[26]?.pos, JSON.stringify({ fwd, want: want[26]?.pos }));
  /* a focused row stays mounted when the view goes far away */
  await s.evaluate((el) => { el.scrollTop = el.scrollHeight / 3; });
  await frames(p, 5);
  const kept = await p.evaluate(() => { const a = document.activeElement; return { connected: a?.isConnected, pos: +a?.closest('.sg-messagelist__row')?.getAttribute('aria-posinset') }; });
  w = await win();
  check('the focused message stays mounted (and focused) far from the view, as a range of its own', kept.connected && kept.pos === fwd && w.rows <= 45 && w.pos[0] < 5000, JSON.stringify({ kept, rows: w.rows, first: w.pos[0] }));
  /* earlier messages arriving above a window of estimated rows: the message in view holds, by its own text, as the
     page arrives and again as the rows above it are drawn and measured */
  await p.evaluate(() => document.activeElement.blur());
  await s.evaluate((el) => { el.scrollTop = 3000; });
  await settle(p, LONG);
  await s.evaluate((el) => { el.scrollTop = 300; });
  await settle(p, LONG);
  const pa = await anchorOf(p, LONG), size0 = w.size;
  await p.waitForFunction((sel) => document.querySelector(sel + ' .sg-messagelist__row')?.getAttribute('aria-setsize') === '11000', LONG, { timeout: 4000 });
  await frames(p, 3);
  const d1 = await sameAnchor(p, pa, LONG);
  await s.evaluate((el) => { el.scrollTop -= 400; });
  await settle(p, LONG);
  const d2 = await sameAnchor(p, pa, LONG);
  check('1 000 earlier messages above estimated rows: the message in view held (≤ 1 px), and moved by exactly the 400 px scrolled as the rows above are drawn', size0 === '10000' && d1 !== null && Math.abs(d1) <= 1 && d2 !== null && Math.abs(d2 - 400) <= 1, JSON.stringify({ pa, d1, d2 }));
  /* Show all: every loaded message rendered, no positions needed; any page still on its way first (no load running) */
  await pw.until(p, (sel) => !document.querySelector(`${sel} .sg-messagelist__load[aria-disabled="true"]`), LONG);
  const loaded = +(await s.locator('.sg-messagelist__row').first().getAttribute('aria-setsize'));
  const all = p.getByRole('button', { name: ML.showAll });
  await all.focus();
  await p.keyboard.press('Enter');
  await p.waitForFunction((sel) => { const r = document.querySelectorAll(sel + ' .sg-messagelist__row'); return r.length >= 10000 && !r[0].hasAttribute('aria-setsize'); }, LONG, { timeout: 60000 });
  const shown = await s.evaluate((el) => ({ rows: el.querySelectorAll('.sg-messagelist__row').length, pos: el.querySelector('.sg-messagelist__row').hasAttribute('aria-posinset'), spacers: el.querySelectorAll('.sg-messagelist__spacer').length, focus: document.activeElement === el, button: el.querySelector('.sg-messagelist__all') }));
  check('Show all: every loaded row (a page that loads meanwhile too), no spacers or positions; the focus from the gone button on the scroller', shown.rows >= loaded && loaded >= 11000 && !shown.pos && shown.spacers === 0 && shown.focus && !shown.button, JSON.stringify({ ...shown, loaded }));
  g = await grown();
  check('Show all: the page still grows by the list\'s frame alone', g.grew <= g.box + 50, JSON.stringify(g));
});

/* a size change the observer has not reported yet (#165). The page's ResizeObserver is wrapped before the docs load,
   so a check can hold its reports (as a browser does between a layout and its next frame) and let them go; the
   reader's move, a scrollbar let go, an update and 1 000 earlier messages all come in that gap */
if (!PERF) test('unmeasured changes', async ({ newPage }) => {
  const holdable = () => {
    const Real = window.ResizeObserver, gate = window.__ro = { held: false, q: [] };
    window.ResizeObserver = class extends Real { constructor(cb) { super((e, o) => { if (gate.held) gate.q.push([cb, e, o]); else cb(e, o); }); } };
    gate.release = () => { gate.held = false; for (const [cb, e, o] of gate.q.splice(0)) cb(e, o); };
    /* the reports held, a message grows 600 px below its own top: the n-th row from the first in view (-2: above it) */
    gate.grow = (el, n) => {
      const top = el.getBoundingClientRect().top, rows = [...el.querySelectorAll('.sg-messagelist__row')];
      const c = rows[rows.findIndex((li) => li.getBoundingClientRect().bottom > top + 1) + n].querySelector('.sg-messagelist__item');
      gate.held = true;
      c.style.paddingBlockEnd = '600px';
      return c;
    };
  };
  const { p } = await open(newPage, 'lang=ko&rm=1', 1280, { init: holdable });
  await p.locator('[data-demo-open]').click();
  const s = p.locator(LONG);
  await s.scrollIntoViewIfNeeded();
  await frames(p, 4);
  /* whether rows cover the view from its top to its bottom, and the position */
  const drawn = () => s.evaluate((el) => {
    const v = el.getBoundingClientRect(), r = [...el.querySelectorAll('.sg-messagelist__row')].map((x) => x.getBoundingClientRect()).filter((x) => x.bottom > v.top + 1 && x.top < v.bottom - 1).sort((a, b) => a.top - b.top);
    let y = v.top + 1;
    for (const x of r) { if (x.top > y + 1) break; y = Math.max(y, x.bottom); }
    return { covered: y >= v.bottom - 1, top: el.scrollTop };
  });
  /* to a share of the history, away from the end, the scroller still and its rows measured */
  const place = async (f) => { const t = await s.evaluate((el, f) => (el.scrollTop = Math.round(el.scrollHeight * f)), f); await settle(p, LONG); await frames(p, 3); return t; };
  const release = async () => { await frames(p, 2); await p.evaluate(() => window.__ro.release()); await frames(p, 4); };

  /* a message above the view grows, the reader moves 1 px and an update commits, all before a frame (the press on
     "stream" draws the list again at once); then the last message grows, 20 times a second, for 300 ms */
  await place(0.3);
  let a = await anchorOf(p, LONG);
  await s.evaluate((el) => { window.__ro.grow(el, -2); el.scrollTop += 1; document.querySelector('[data-demo-stream]').click(); });
  await frames(p, 3);
  await p.waitForTimeout(300);   // fixed: the 300 ms of updates while the reports are held
  await p.locator('[data-demo-stream]').click();
  await release();
  let d = await sameAnchor(p, a, LONG);
  check('a message above grown 600 px, a 1 px move and an update before the observer reports it: the message read moved by the 1 px only (≤ 1 px)', d !== null && Math.abs(d + 1) <= 1, JSON.stringify({ a, d }));

  /* the same with the scrollbar: held, moved 1 px, a frame, let go, then the report */
  await place(0.4);
  a = await anchorOf(p, LONG);
  await s.evaluate((el) => { window.__ro.grow(el, -2); el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); el.scrollTop += 1; });
  await frames(p, 3);
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
  await release();
  d = await sameAnchor(p, a, LONG);
  check('the same with the scrollbar let go before the report: the message read moved by the 1 px only (≤ 1 px)', d !== null && Math.abs(d + 1) <= 1, JSON.stringify({ a, d }));

  /* two messages up, the new first message grows 600 px below its top and a frame runs, then 1 000 earlier messages
     arrive (pressed: the button's own update, then the page 600 ms later), all before the report */
  await place(0.5);
  a = await s.evaluate((el) => {
    const top = el.getBoundingClientRect().top, rows = [...el.querySelectorAll('.sg-messagelist__row')];
    const c = rows[rows.findIndex((li) => li.getBoundingClientRect().bottom > top + 1) - 2].querySelector('.sg-messagelist__item');
    el.scrollTop += Math.round(c.getBoundingClientRect().top - top);
    const at = c.getBoundingClientRect().top - top;
    window.__ro.grow(el, 0);
    return { text: c.textContent, at };
  });
  await frames(p, 3);
  const dF = await sameAnchor(p, a, LONG);
  const size0 = await s.locator('.sg-messagelist__row').first().getAttribute('aria-setsize');
  await s.locator('.sg-messagelist__load').evaluate((x) => x.click());
  await frames(p, 2);
  const d0 = await sameAnchor(p, a, LONG);
  await p.waitForFunction(([sel, n]) => document.querySelector(sel + ' .sg-messagelist__row')?.getAttribute('aria-setsize') !== n, [LONG, size0], { timeout: 4000 });
  await frames(p, 3);
  const d1 = await sameAnchor(p, a, LONG);
  await release();
  d = await sameAnchor(p, a, LONG);
  check('two messages up, the new first one grown below its top and a frame before the report, then the button and 1 000 earlier messages: it stays (≤ 1 px after each)', [dF, d0, d1, d].every((x) => x !== null && Math.abs(x) <= 1), JSON.stringify({ a, dF, d0, d1, d }));

  /* a message in view grows, then the scrollbar jumps up to rows measured before but not drawn now: the frames draw
     the destination where the scrollbar put it, though each message stands 8 px (or a day label more) below its row's
     top, held and after the report */
  const far = await place(0.2);
  await place(0.25);
  const to = await s.evaluate((el, t) => {
    window.__ro.grow(el, 0);
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    el.scrollTop = t;
    return el.scrollTop;
  }, far + 37);
  await frames(p, 4);
  const held = await drawn();
  await p.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup')));
  await release();
  const after = await drawn();
  check('a message in view grown, then a long scrollbar jump before the report: the destination drawn, exactly where the scrollbar put it', held.covered && held.top === to && after.covered && after.top === to, JSON.stringify({ to, held, after }));
  /* in the very frame a long jump lands (read in a frame callback queued after the list's own, before that frame is
     painted): the rows cover the view. Away from the end the window's change is drawn after the frame that answers
     a wheel step, but a move past the rows drawn (a scrollbar drag, Home) is drawn in it, never a spacer (#253) */
  const first = [];
  for (const at of [0.6, 0.1, 0.45]) {
    first.push(await s.evaluate((el, at) => new Promise((done) => {
      el.addEventListener('scroll', () => requestAnimationFrame(() => {
        const v = el.getBoundingClientRect(), r = [...el.querySelectorAll('.sg-messagelist__row')].map((x) => x.getBoundingClientRect()).filter((x) => x.bottom > v.top + 1 && x.top < v.bottom - 1).sort((a, b) => a.top - b.top);
        let y = v.top + 1;
        for (const x of r) { if (x.top > y + 1) break; y = Math.max(y, x.bottom); }
        done({ at, covered: y >= v.bottom - 1 });
      }), { once: true });
      el.scrollTop = (el.scrollHeight - el.clientHeight) * at;
    }), at));
    await frames(p, 4);
  }
  check('a long jump: the rows cover the view in the frame it lands in (no spacer shown for a frame)', first.every((x) => x.covered), JSON.stringify(first));
});

/* more than 60 messages in the view (18 px rows in a 1 500 px list): every one drawn (#165) */
if (!PERF) test('more than 60 in the view', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko&rm=1', 1280, { viewport: { width: 1280, height: 1700 } });
  await p.addStyleTag({ content: '[data-demo="messagelist-long"] { height: 1500px } [data-demo="messagelist-long"] .sg-messagelist__item { block-size: 2px; overflow: hidden } [data-demo="messagelist-long"] .sg-messagelist__day { display: none }' });
  await p.locator('[data-demo-open]').click();
  const s = p.locator(LONG);
  await s.scrollIntoViewIfNeeded();
  await frames(p, 6);
  const cover = () => s.evaluate((el) => {
    const v = el.getBoundingClientRect(), all = [...el.querySelectorAll('.sg-messagelist__row')], r = all.map((x) => x.getBoundingClientRect()).filter((x) => x.bottom > v.top + 1 && x.top < v.bottom - 1).sort((a, b) => a.top - b.top);
    let y = v.top + 1;
    for (const x of r) { if (x.top > y + 1) break; y = Math.max(y, x.bottom); }
    return { inView: r.length, gap: +Math.max(0, v.bottom - 9 - y).toFixed(1), rows: all.length, h: el.clientHeight };
  });
  const end = await cover();
  await s.evaluate((el) => { el.scrollTop = el.scrollHeight / 2; });
  await settle(p, LONG);
  await frames(p, 4);
  const mid = await cover();
  check('more than 60 messages in the view: at the end and in the middle every message in view is drawn, the window three views of them at most', end.inView > 60 && end.gap === 0 && mid.inView > 60 && mid.gap === 0 && mid.rows <= 3 * mid.inView + 30, JSON.stringify({ end, mid }));
});

/* ---------------- phones, direction, themes, settings: Jump to latest shown */
const detach = async (p) => {
  await p.locator(LIVE).scrollIntoViewIfNeeded(); await wheelOver(p, LIVE, -80); await frames(p, 4);
  /* read once it has faded in */
  await p.locator(`${LIVE} .sg-messagelist__jump-button`).evaluate((x) => Promise.all(x.getAnimations().map((a) => a.finished)));
};
/* until the transitions in the demo (the button's fill, shadow and rim; the pane's) have ended: the finite ones */
const transitionsEnd = (p) => p.locator(DEMO).evaluate((d) => Promise.all(d.getAnimations({ subtree: true }).filter((a) => Number.isFinite(a.effect?.getComputedTiming?.().endTime)).map((a) => a.finished.catch(() => {}))));
/* the jump button's look, and the pane's blur and the tokens it should take, read on a probe in the pane */
const jumpLook = (p) => p.evaluate((sel) => {
  /* the alpha of a computed colour: rgb() / rgba(), and rgb(… / a), oklab(… / a), color(srgb … / a) and the like;
     a colour it cannot read is NaN, never opaque */
  const alpha = (c) => { if (/^(rgb|hsl)a?\(/.test(c) && c.includes(',')) { const n = c.slice(c.indexOf('(') + 1, -1).split(',').map((x) => x.trim()); return n.length === 4 ? +n[3] : n.length === 3 ? 1 : NaN; } const m = /^[a-z]+\((.*)\)$/.exec(c); if (!m) return NaN; const a = m[1].split('/')[1]; if (a === undefined) return 1; const v = a.trim(); return v.endsWith('%') ? parseFloat(v) / 100 : +v; };
  const d = document.querySelector('[data-demo="messagelist"]'), b = document.querySelector(sel + ' .sg-messagelist__jump-button');
  if (!b) return { missing: true };
  const cs = getComputedStyle(b);
  const probe = document.createElement('span'); probe.style.cssText = 'position:absolute;color:var(--sg-glass-ink);background-color:var(--sg-bg-elevated)'; d.append(probe);
  const pc = getComputedStyle(probe), ink = pc.color, elevated = pc.backgroundColor; probe.remove();
  return { shadow: cs.boxShadow, bg: cs.backgroundColor, alpha: alpha(cs.backgroundColor), color: cs.color, ink, elevated, filter: cs.backdropFilter || cs.webkitBackdropFilter || 'none', rim: getComputedStyle(b, '::before').display, border: [cs.borderTopStyle, cs.borderTopWidth], pane: getComputedStyle(d).backdropFilter || getComputedStyle(d).webkitBackdropFilter || 'none' };
}, LIVE);
/* the demo made a glass pane (its classes) while `read` runs */
const inPane = async (p, cls, read) => {
  const demo = p.locator(DEMO);
  await demo.evaluate((d, cls) => d.classList.add(...cls.split(' ')), cls); await transitionsEnd(p);
  try { return await read(); } finally { await demo.evaluate((d, cls) => d.classList.remove(...cls.split(' ')), cls); }
};

if (!PERF) test('390 px', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko&rm=1', 390);
  await detach(p);
  const fit = await p.evaluate((sel) => { const s = document.querySelector(sel), b = s.querySelector('.sg-messagelist__jump-button')?.getBoundingClientRect(), v = s.getBoundingClientRect(); return { page: document.scrollingElement.scrollWidth <= innerWidth, inside: !!b && b.left >= v.left && b.right <= v.right, sx: s.scrollWidth <= s.clientWidth }; }, LIVE);
  check('390 px: Jump to latest inside the list, no sideways scroll', fit.page && fit.inside && fit.sx, JSON.stringify(fit));
});

if (!PERF) test('right to left', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=en&rm=1');
  await p.locator(DEMO).evaluate((d) => d.setAttribute('dir', 'rtl'));
  await detach(p);
  const rtl = await p.evaluate((sel) => { const s = document.querySelector(sel), b = s.querySelector('.sg-messagelist__jump-button'), r = b.getBoundingClientRect(), v = s.getBoundingClientRect(), svg = b.querySelector('svg'); return { centre: +((r.left + r.right) / 2 - (v.left + s.clientWidth / 2)).toFixed(1), flip: getComputedStyle(svg).transform, name: b.textContent, bubbleLeft: Math.abs(s.querySelector('.sg-message--user .sg-message__bubble').getBoundingClientRect().left - s.querySelector('.sg-message--user').getBoundingClientRect().left) < 1 }; }, LIVE);
  check('right to left: the button centred, its arrow not mirrored; messages mirrored', Math.abs(rtl.centre) <= 1 && rtl.flip === 'none' && rtl.name === 'Jump to latest' && rtl.bubbleLeft, JSON.stringify(rtl));
});

for (const q of PERF ? [] : ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1', 'rt=1']) test(`${q}: Jump to latest, in a glass pane`, async ({ newPage }) => {
  const { p } = await open(newPage, `lang=en&rm=1&${q}`, 1280, { drop: PAINT });
  await detach(p);
  const look = await p.evaluate((sel) => {
    const b = document.querySelector(sel + ' .sg-messagelist__jump-button'), cs = getComputedStyle(b), rim = getComputedStyle(b, '::before');
    const alpha = (c) => { if (/^(rgb|hsl)a?\(/.test(c) && c.includes(',')) { const n = c.slice(c.indexOf('(') + 1, -1).split(',').map((x) => x.trim()); return n.length === 4 ? +n[3] : n.length === 3 ? 1 : NaN; } const m = /^[a-z]+\((.*)\)$/.exec(c); if (!m) return NaN; const a = m[1].split('/')[1]; if (a === undefined) return 1; const v = a.trim(); return v.endsWith('%') ? parseFloat(v) / 100 : +v; };
    return { bg: cs.backgroundColor, alpha: alpha(cs.backgroundColor), filter: cs.backdropFilter || cs.webkitBackdropFilter, rim: rim.boxShadow, shadow: cs.boxShadow !== 'none', boxShadow: cs.boxShadow, opacity: cs.opacity };
  }, LIVE);
  const hc = q.includes('hc=1'), rt = q === 'rt=1';
  const good = rt ? look.alpha === 1 && (!look.filter || look.filter === 'none') : hc ? / 1\.5px inset/.test(look.rim) : look.shadow;
  check(`${q}: Jump to latest as floating glass${rt ? ', opaque' : hc ? ', a solid rim' : ''}`, good && look.opacity === '1', JSON.stringify(look));
  /* in a glass pane (#192): glass inside glass draws flat, but this button floats over the messages, so it keeps its
     floating shadow (the same as outside the pane), its rim and an opaque fill, hovered too, still with no blur of
     its own (one layer at a time). In a light clear pane its ink and fill are the glass ink and the elevated fill
     (not the clear glass's white ink), read from the tokens on a probe in the pane */
  const pane = await inPane(p, 'sg-glass', async () => {
    const at = await jumpLook(p);
    /* the pointer moved onto it, without the scroll into view a locator's hover makes (that would take the list to its
       end, and the button away) */
    const bb = await p.locator(`${LIVE} .sg-messagelist__jump-button`).boundingBox();
    await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await transitionsEnd(p);
    const hover = await jumpLook(p);
    await p.mouse.move(0, 0); await transitionsEnd(p);
    return { ...at, hoverBg: hover.bg, hoverAlpha: hover.alpha };
  });
  check(`${q}: in a glass pane, Jump to latest keeps its floating shadow and rim, opaque (hovered too), with no blur of its own`, pane.shadow !== 'none' && pane.shadow === look.boxShadow && pane.alpha === 1 && pane.hoverAlpha === 1 && pane.hoverBg !== pane.bg && pane.filter === 'none' && pane.rim !== 'none' && (rt || /blur\(/.test(pane.pane)), JSON.stringify(pane));
  if (q === 'mode=light') {
    const clear = await inPane(p, 'sg-glass sg-glass--clear', () => jumpLook(p));
    check(`${q}: in a clear glass pane, Jump to latest has the glass ink on the elevated fill`, clear.color === clear.ink && clear.bg === clear.elevated && clear.alpha === 1, JSON.stringify(clear));
  }
});

if (!PERF) test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', 'the suite read it in Chromium only');
  const { p } = await open(newPage, 'lang=ko&rm=1', 1280, { forcedColors: 'active', drop: PAINT });
  await detach(p);
  const fc = await p.evaluate((sel) => { const b = document.querySelector(sel + ' .sg-messagelist__jump-button'); return [getComputedStyle(b).borderTopStyle, getComputedStyle(b).borderTopWidth]; }, LIVE);
  await p.locator(LIVE).focus();
  const ring = await p.evaluate((sel) => getComputedStyle(document.querySelector(sel)).outlineStyle, LIVE);
  check('forced colours: the button has a border; the scroller a focus outline', fc[0] === 'solid' && ring !== 'none', JSON.stringify({ fc, ring }));
  const fcPane = await inPane(p, 'sg-glass', () => jumpLook(p));
  check('forced colours: in a glass pane, the button keeps its system border and draws no rim', fcPane.border[0] === 'solid' && fcPane.rim === 'none', JSON.stringify({ border: fcPane.border, rim: fcPane.rim }));
});

/* the load button pressed from the keyboard (#302): when the failure's line appears under it, it stays whole in view
   (not pushed up out of it as the messages hold their place); once a retry loads the earlier messages above it, the
   focus goes to the scroller rather than staying on the button, now far above the view */
if (!PERF) test('load from the keyboard', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko');
  const s = p.locator(LIVE), btn = s.locator('.sg-messagelist__load');
  await s.evaluate((el) => { el.scrollTop = 0; });
  await pw.quiet(p, { root: LIVE });
  const where = () => s.evaluate((el) => { const b = el.querySelector('.sg-messagelist__load'), r = b.getBoundingClientRect(), t = el.getBoundingClientRect().top + el.clientTop; return { top: +(r.top - t).toFixed(1), bottom: +(r.bottom - t).toFixed(1), focus: document.activeElement === b ? 'button' : document.activeElement === el ? 'scroller' : document.activeElement?.tagName }; });
  await btn.focus();
  await p.keyboard.press('Enter');
  await p.waitForFunction((sel) => document.querySelector(sel + ' .sg-messagelist__status')?.textContent === '이전 메시지를 불러오지 못했습니다', LIVE, { timeout: 4000 });
  await pw.quiet(p, { root: LIVE });
  const failedAt = await where();
  const view = await s.evaluate((el) => el.clientHeight);
  check('load failed from the keyboard: the focused button whole in view, its ring\'s room kept (4 px from the top, its end inside)', failedAt.top >= 3.5 && failedAt.bottom <= view && failedAt.focus === 'button', JSON.stringify({ ...failedAt, view }));
  const rowsBefore = await s.locator('.sg-messagelist__row').count();
  await p.keyboard.press('Enter');
  await p.waitForFunction((sel) => !document.querySelector(sel + ' .sg-messagelist__load')?.hasAttribute('aria-disabled'), LIVE, { timeout: 4000 });
  /* the earlier messages in (the button was enabled before the press too), then the list still */
  await pw.until(p, ([sel, n]) => document.querySelectorAll(sel + ' .sg-messagelist__row').length > n, [LIVE, rowsBefore], { max: 4000 });
  await pw.quiet(p, { root: LIVE });
  const loadedAt = await where();
  check('loaded from the keyboard, the button pushed above the view: the focus on the scroller', loadedAt.bottom <= 0 && loadedAt.focus === 'scroller', JSON.stringify(loadedAt));
});

/* pressed from the keyboard, then the reader scrolls down while it loads: the failure leaves them where they are,
   the button out of view (it is put back only while still in view) */
if (!PERF) test('load failed after scrolling away', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=ko');
  const s = p.locator(LIVE), btn = s.locator('.sg-messagelist__load');
  await s.evaluate((el) => { el.scrollTop = 0; });
  await pw.quiet(p, { root: LIVE });
  await btn.focus();
  await p.keyboard.press('Enter');
  const to = await s.evaluate((el) => { el.scrollTop = 600; return el.scrollTop; });
  await p.waitForFunction((sel) => document.querySelector(sel + ' .sg-messagelist__status')?.textContent === '이전 메시지를 불러오지 못했습니다', LIVE, { timeout: 4000 });
  await p.waitForTimeout(300);   // fixed: the span a wrong move back to the button would come in
  const r = await s.evaluate((el) => ({ top: el.scrollTop, focus: el.ownerDocument.activeElement?.matches('.sg-messagelist__load') }));
  check('load failed after the reader scrolled away: they stay where they are (the button not brought back)', to > 200 && r.top > to - 80 && r.focus, JSON.stringify({ to, ...r }));
});

/* ---------------- frames at CPU ×4 (Chromium, GPU as perf.mjs): following a tail updated 20 times a second, scrolling
   up through the history while it streams, and the first positioned frame of the 10 000-message list */
if (PERF) test('frames at CPU ×4', async () => {
  if (engine !== 'chromium') return skip('message list frames', 'the suite measured them in Chromium only');
  const angle = process.platform === 'darwin' ? 'metal' : process.platform === 'win32' ? 'd3d11' : 'vulkan';
  const soft = process.env.PERF_RENDER === 'software';
  const pb = await launch(soft ? {} : { args: [`--use-angle=${angle}`, '--enable-gpu'] });
  try {
    const { gpu: info } = await (await pb.newBrowserCDPSession()).send('SystemInfo.getInfo');
    const compositing = info.featureStatus?.gpu_compositing ?? '?';
    console.log(`host: ${os.cpus()[0]?.model.trim()}; renderer: ${info.auxAttributes?.glRenderer ?? '?'}; GPU compositing ${compositing}`);
    const p = await pb.newPage({ viewport: { width: 1280, height: 900 } });
    const cdp = await p.context().newCDPSession(p);
    await p.route(/pretendard/i, (r) => r.abort());
    await p.addInitScript(() => { window.__long = 0; try { new PerformanceObserver((l) => { window.__long += l.getEntries().length; }).observe({ type: 'longtask', buffered: true }); } catch {} });
    /* the frames measured on the page as the suite opened it: Q's display settings left out */
    await p.goto(`${pw.GALLERY}/${withQ('lang=ko', PAINT)}#/conversation`);
    await p.locator('[data-demo-open]').scrollIntoViewIfNeeded();
    await pw.quiet(p);
    /* the first positioned frame: from the moment the history is made (the demo marks it, after the press) to the first
       frame drawn with the list at its end */
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    const mount = await p.evaluate((sel) => new Promise((done) => {
      document.querySelector('[data-demo-open]').click();
      const f = () => { const s = document.querySelector(sel); if (s && s.scrollTop > 0 && s.scrollHeight - s.clientHeight - s.scrollTop <= 1) done(performance.now() - performance.getEntriesByName('messagelist-fixture')[0].startTime); else requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }), LONG);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await p.locator(LONG).scrollIntoViewIfNeeded();
    await pw.quiet(p);
    const judge = soft || compositing.startsWith('enabled');
    const verdict = (name, pass, detail) => { if (judge) check(name, pass, detail); else console.log(`INFO ${name}: ${detail}`); };
    /* frames, rows mounted at their peak (every change to the list, not samples), and what the sample did to the list */
    const measure = async (name, act, ms, drops0, did) => {
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      await p.evaluate(([ms, sel]) => new Promise((ready) => {
        const el = document.querySelector(sel), s = window.__sample = { d: [], peak: el.querySelectorAll('.sg-messagelist__row').length }, l0 = window.__long;
        s.top0 = el.scrollTop; s.text0 = el.querySelector('.sg-messagelist__row:last-of-type .sg-messagelist__item')?.textContent.length ?? 0; s.dist = 0;
        s.mo = new MutationObserver(() => { s.peak = Math.max(s.peak, el.querySelectorAll('.sg-messagelist__row').length); }); s.mo.observe(el, { childList: true, subtree: true });
        s.ro = new ResizeObserver(() => { s.dist = Math.max(s.dist, el.scrollHeight - el.clientHeight - el.scrollTop); }); s.ro.observe(el.querySelector('ol'));
        s.result = new Promise((done) => requestAnimationFrame((t0) => { let last = t0; const f = (now) => { s.d.push(now - last); last = now; if (now - t0 < ms) requestAnimationFrame(f); else { s.mo.disconnect(); s.ro.disconnect(); done({ d: s.d, long: window.__long - l0, peak: s.peak, moved: s.top0 - el.scrollTop, grew: (el.querySelector('.sg-messagelist__row:last-of-type .sg-messagelist__item')?.textContent.length ?? 0) - s.text0, dist: s.dist, end: el.scrollHeight - el.clientHeight - el.scrollTop }); } }; requestAnimationFrame(f); ready(); }));
      }), [ms, LONG]);
      await act();
      const r = await p.evaluate(() => window.__sample.result);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      const d = [...r.d].sort((x, y) => x - y), max = d.at(-1), p90 = d[Math.floor(d.length * 0.9)], drops = d.filter((x) => x > 25).length;
      verdict(name, drops <= drops0 && r.long === 0 && r.peak <= 45 && did(r), `${r.d.length} frames, p90 ${p90.toFixed(1)} ms, max ${max.toFixed(1)} ms, >25ms ${drops} (at most ${drops0}), long tasks ${r.long}; rows mounted at most ${r.peak}; ${JSON.stringify({ moved: Math.round(r.moved), grew: r.grew, dist: +r.dist.toFixed(1), end: +r.end.toFixed(1) })}`);
    };
    const stream = p.locator('[data-demo-stream]');
    await stream.click(); await p.waitForTimeout(500);   // fixed: the stream under way before it is measured
    await measure('10 000 messages: following a tail updated 20×/s (it grows, and stays at the end after each layout)', async () => {}, 1500, 0, (r) => r.grew > 50 && r.dist <= 1 && r.end <= 1);
    const box = await p.locator(LONG).boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    /* a wheel at the end first (it moves nothing): the page's first wheel is followed by a frame the renderer waits in,
       as its first click is (design language 3.7, #87): 1-2 frames of 33-50 ms with the main thread under 17 ms */
    await p.mouse.wheel(0, 100); await p.waitForTimeout(600);   // fixed: that frame, with nothing to show it has passed
    /* the wheel's rhythm, 50 ms between turns, is part of the gesture */
    await measure('10 000 messages: wheel up through the history while the tail streams (it moves 4 000 px or more)', async () => { for (let i = 0; i < 16; i++) { await p.mouse.wheel(0, -400); await p.waitForTimeout(50); } }, 1500, 1, (r) => r.moved >= 4000);
    await stream.click();
    verdict('10 000 messages: the first frame at the end, after the history is made, CPU ×4 (at most 50 ms)', mount <= 50, `${mount.toFixed(0)} ms`);
  } finally {
    await pb.close();
  }
});
