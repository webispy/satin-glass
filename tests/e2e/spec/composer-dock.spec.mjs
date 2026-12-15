// ComposerDock (#16) on the docs "Conversation" page ("대화", the floating composer's demo: bottomInset 16, maxWidth
// 560, a suggestion above the card and a notice under it) and the conversation example with ?layout=float: the floating
// column is 16 px over the area's bottom, centred, as wide as min(560 px, the area less 12 px each side), at 1280 px
// and at 390 px with no page scroll; the list runs down to the area's bottom, ending as far from it as it starts from
// its top (the frame's rim, 4 px), and the room it keeps at its end (--sg-messagelist-end-inset, the list's end
// padding) is from the column's top to the area's bottom (the column and the bottom inset), and at the end the last
// message clears the column; the floating shadow is a layer of the card's, grown up over a ledge's room, so the
// ledge and the card cast one shape and it runs down their sides unbroken; writing six lines
// grows the card and the list stays at its end after each; scrolled up, the suggestion hides (no pointer, out of the
// Tab order) and Jump to latest sits 12 px above the card, the pointer meets it at its centre, focusing it by the
// keyboard does not move the list (WebKit scrolls a focused button into view), and pressing it brings both back; with the focus in the
// suggestion it stays, and Jump to latest goes above the whole column; focus scrolled into view keeps clear of the
// column and the glow behind the card (the scroll padding); right to left the column stays centred and the card's row mirrors; the
// conversation example's floating layout keeps the end clear and shows its follow-up chips above the card; a list
// outside a dock (the message list's own demo) keeps its 8 px end padding and no scroll padding, as before. The glow
// behind the card, in red, is drawn beside the card and fades out above it, dense near it with no flat band, and the
// frame's hairline stays at its bottom and side (a long list scrolled up, a short one, a bottom inset of 0); its box is
// the column's place (LTR, RTL, widest, 390) and its shadow reaches every message behind it (a solid band under
// reduced transparency); with scrollbars in their own gutter (Chromium drawing them), it lies inside the frame and off
// the gutter, and wheeling to the end keeps the thumb whole in every step read (a thumb under it shows the colours
// between). A notice kept (keepAbove, #375): a failed send while scrolled up shows at once, in the accessibility tree,
// its Retry live, the list and focus unmoved, Jump to latest above the whole column; a press on the button through which
// the notice clears or comes still jumps; at 390 px, right to left, in every theme on an opaque surface; in a short
// dock, both sides of where the button no longer fits above the alert.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/composer-dock.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/composer-dock -g 'kept notice, ko, 1280' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and a
//   test that reads painted colours or names a theme leaves Q's theme and transparency out)
// covers: data, controls, css
// components: ComposerDock, MessageList, Composer, Banner   (for `pnpm e2e:affected`: exports this suite finds by role or text)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (a block that went through several widths, directions, layouts or themes is a test for each); the
// checks are the suite's own lines, with the same names. Each test names its language, as the suite did, whatever
// E2E_LANG says. The suite already waited for the page (pw.quiet) rather than for set times; a wait for Jump to latest
// that runs out now ends the test where the next steps read the button itself (Page Down, a kept notice's scroll up),
// and elsewhere goes on to the check that reports what was there, as before. Left
// fixed, each with its reason (as before): 250 ms watched for a late move (settleLate) and 300 ms after a focus or a
// key, for a scroll that must not come; 150 ms with a press held, read while it is; and the wheel's rhythm (40 ms
// between turns), part of the gesture. The scrollbar tests (Chromium) take their pages from a browser launched with
// scrollbars drawn, one per worker, as the suite launched a second one. The page errors of every test are checked
// together at the end of the run (line-reporter.mjs).
import { test, check, engine, launch, watch, pw } from '../fixtures.mjs';
/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1', less its motion and language (each test sets
   its own) and what a test pins (`drop`) */
const withQ = (own, drop = []) => { const q = new URLSearchParams(process.env.Q || ''); for (const k of [...drop, 'lang', 'rm', 'motion']) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };
/* a test that reads painted colours (they are judged against light mode's) or the glow's shadow (a band under reduced
   transparency): Q's theme and transparency left out */
const PAINT = ['mode', 'hc', 'rt'];
/* a step the rest of a test stands on: when it did not happen, the test ends here */
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* until Jump to latest shows in the list `s` (3 s at most): whether it did. Where the next check reports what it reads,
   the test goes on and the check says what was there; where the next steps read the button itself, need() ends it */
const jumpShown = (p, s) => p.waitForFunction((s) => document.querySelector(s)?.hasAttribute('data-jump'), s, { timeout: 3000 }).then(() => true, () => false);
const near = (a, c, tol = 1) => Math.abs(a - c) <= tol;
/* waits that end when the page does (pw.quiet: no motion, DOM write or scroll for two frames, at most 3 s; `ms`, what
   was slept here before, is kept as a note of what the step takes). A read that depends on one update (a timer, an
   observer) polls for it instead. settleLate: a move that may start late, watched for 250 ms first (a key's or a
   focus's smooth scroll, which WebKit starts up to 200 ms later; a follow after the list was put somewhere) */
const settle = (p, ms = 300) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
const settleLate = async (p) => { await p.waitForTimeout(250); await settle(p); };   // fixed: the window a late move starts in

const open = async (newPage, width = 1280, q = '', hash = 'conversation', drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/${hash}`);
  await p.evaluate(() => document.fonts.ready);
  return { p };
};
/* the tests that read the scrollbars (Chromium) take their pages from a browser launched with them drawn, one per
   worker, as the suite launched a second one: `scrollbarPage(options)` is a page of its own in it, its errors
   collected as newPage's are, its context closed after the test */
const withScrollbars = test.extend({
  scrollbars: [async ({}, use) => {
    const sb = await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
    await use(sb);
    await sb.close();
  }, { scope: 'worker', timeout: 0 }],
  scrollbarPage: async ({ scrollbars, pageErrors }, use) => {
    const made = [];
    await use(async (options = {}) => {
      const ctx = await scrollbars.newContext(options);
      made.push(ctx);
      return watch(await ctx.newPage(), pageErrors);
    });
    /* every one tried, then the first failure reported, as newPage's (fixtures.mjs) */
    const failed = (await Promise.allSettled(made.map((ctx) => ctx.close()))).filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failed.length) throw failed[0];
  },
});
/* the dock in `sel`, measured: its box, the column's, the card's, the room kept and the list's end */
const measure = (p, sel) => p.evaluate((sel) => {
  const root = document.querySelector(`${sel} .sg-composer-dock`), r = (el) => el && el.getBoundingClientRect();
  const col = root.querySelector('.sg-composer-dock__float'), card = root.querySelector('.sg-composer');
  const list = root.querySelector('.sg-messagelist'), ol = list?.querySelector('ol'), rows = list ? [...list.querySelectorAll('.sg-messagelist__row')] : [];
  const above = root.querySelector('.sg-composer-dock__above'), jump = root.querySelector('.sg-messagelist__jump-button');
  const cs = getComputedStyle(root), la = list && getComputedStyle(list);
  const box = (x) => x && { top: x.top, bottom: x.bottom, left: x.left, right: x.right, width: x.width, height: x.height };
  return {
    root: box(r(root)), col: box(r(col)), main: box(r(root.querySelector('.sg-composer-dock__main'))), card: box(r(card)), list: box(r(list)), last: box(r(rows.at(-1))),
    inset: parseFloat(cs.getPropertyValue('--sg-messagelist-end-inset')), pad: ol ? parseFloat(getComputedStyle(ol).paddingBlockEnd) : NaN,
    scrollPad: la ? parseFloat(la.scrollPaddingBlockEnd) : NaN, glowOp: list && getComputedStyle(list, '::after').opacity, atEnd: list ? list.scrollHeight - list.clientHeight - list.scrollTop : NaN,
    jump: list?.hasAttribute('data-jump') ? box(r(jump)) : null,
    above: above && { vis: getComputedStyle(above).visibility, op: Number(getComputedStyle(above).opacity), pe: above.querySelector('button') ? getComputedStyle(above.querySelector('button')).pointerEvents : null },
    pageW: document.documentElement.scrollWidth, vw: innerWidth,
  };
}, sel);
const DEMO = '[data-demo="composer-dock"]';
/* Jump to latest is what the pointer meets at its centre (nothing of the list stacked over it), and a press there; no
   locator click: Playwright first scrolls the button into view by the scroller's end padding it sits in, which moves
   the list (WebKit) */
const atJump = (p, sel) => p.evaluate((sel) => {
  const b = document.querySelector(`${sel} .sg-messagelist__jump-button`), r = b.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, top: !!hit && b.contains(hit), hit: hit && `${hit.tagName}.${hit.className}` };
}, sel);

/* ---------------------------------------------------------------- 1280 px: place, width, room, the end */
test('1280 px: place, width, room, the end; Jump to latest; the keyboard', async ({ newPage }) => {
  const { p } = await open(newPage, 1280, 'lang=ko');
  await p.locator(`${DEMO} .sg-composer`).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await settle(p, 200);
  const m = await measure(p, DEMO);
  check('1280: the column 16 px over the area\'s bottom (bottomInset)', near(m.root.bottom - m.col.bottom, 16, 0.5), JSON.stringify([m.root.bottom, m.col.bottom]));
  check('1280: the column min(560, area − 24) wide (maxWidth), centred', near(m.col.width, Math.min(560, m.root.width - 24), 0.5) && near(m.col.left - m.root.left, m.root.right - m.col.right, 0.5), JSON.stringify([m.col, m.root.width]));
  /* the room: the column and the bottom inset under it; the list's end padding, less its 4 px bottom rim */
  check('1280: the room at the list\'s end is the column and the inset under it; the list pads its end by it and 8 px, less its bottom rim', near(m.inset, m.root.bottom - m.col.top, 1) && near(m.pad, m.inset + 8 - 4, 0.5), JSON.stringify([m.inset, m.root.bottom - m.col.top, m.pad]));
  /* 4 px from the top and the bottom: the rim the demo's frame (a 16 px corner, --sg-messagelist-frame-radius) asks
     for, at both ends, so the scrollbar ends as far from the frame's bottom as it starts from its top (the owner saw
     it end 16 px short, at the column's bottom) */
  check('1280: the list fills the area behind the column, 4 px from its top and its bottom alike', near(m.list.bottom, m.root.bottom - 4, 0.5) && near(m.list.top, m.root.top + 4, 0.5), JSON.stringify([m.list, m.root]));
  check('1280: at the end, the last message clears the column', m.atEnd <= 1 && m.last.bottom <= m.col.top + 0.5, JSON.stringify({ atEnd: m.atEnd, last: m.last.bottom, col: m.col.top }));
  check('1280: focus scrolled into view keeps clear of the column and 28 px above it (scroll padding: the room and 28 px, less the bottom rim)', near(m.scrollPad, m.inset + 28 - 4, 0.5), JSON.stringify([m.scrollPad, m.inset]));
  /* at the end the glow is off: the latest message rests just above the column, where it would be dense */
  check('1280: at the end, no glow behind the card (the latest message rests above it unfaded)', m.glowOp === '0' && !m.jump, JSON.stringify([m.glowOp, m.jump]));

  /* the card grows a line at a time: the room follows and the list stays at its end */
  const field = p.locator(`${DEMO} textarea:not([aria-hidden])`);
  await field.click();
  await p.keyboard.type('줄');
  const grew = [];
  for (let i = 0; i < 6; i++) {
    await p.keyboard.press('Shift+Enter');
    await p.keyboard.type(`줄 ${i + 2}`);
    /* read after the next rendering update, as the reader sees it: its ResizeObservers have run then (the dock's,
       writing the room, and the list's, keeping its end). Read between a keystroke and that update, the room is the
       previous column's — layout never painted (measured frame by frame, #249) */
    await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
    const k = await measure(p, DEMO);
    grew.push({ h: Math.round(k.col.height), room: Math.round(k.root.bottom - k.col.top), inset: Math.round(k.inset), atEnd: Math.round(k.atEnd), clear: Math.round(k.col.top - k.last.bottom) });
  }
  check('the card grows six lines: the room is the column and the inset each time, the list at its end, the last message clear',
    grew.at(-1).h > grew[0].h + 60 && grew.every((g) => near(g.inset, g.room, 1) && g.atEnd <= 1 && g.clear >= 0), JSON.stringify(grew));
  await field.fill('');
  await settle(p, 100);

  /* scrolled up: the suggestion hides, Jump to latest 12 px above the card */
  const listSel = `${DEMO} .sg-messagelist`;
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  await jumpShown(p, listSel);
  await settle(p, 400);
  const up = await measure(p, DEMO);
  check('scrolled up: Jump to latest shows, 12 px above the card (the suggestion\'s place)', !!up.jump && near(up.card.top - up.jump.bottom, 12, 1), JSON.stringify({ jump: up.jump, card: up.card?.top }));
  check('scrolled up: the suggestion is hidden, takes no pointer and leaves the Tab order', up.above.vis === 'hidden' && up.above.op === 0 && up.above.pe === 'none', JSON.stringify(up.above));
  check('scrolled up: the room at the end stays (the suggestion\'s room kept)', near(up.inset, m.inset, 1), JSON.stringify([up.inset, m.inset]));
  /* the keyboard on it: the list stays where it is (WebKit scrolls a focused button into view, here by the end padding) */
  const before = await p.evaluate((s) => document.querySelector(`${s} .sg-messagelist`).scrollTop, `${DEMO}`);
  await p.evaluate((s) => document.querySelector(`${s} .sg-messagelist__jump-button`).focus(), DEMO);
  await p.waitForTimeout(300);   // fixed: watched for a move (WebKit starts a focus or key scroll up to 200 ms after it), so not ended early
  const focused = await p.evaluate((s) => ({ top: document.querySelector(`${s} .sg-messagelist`).scrollTop, on: document.activeElement?.classList.contains('sg-messagelist__jump-button') }), DEMO);
  check('Jump to latest focused by the keyboard: the list does not move, the button keeps the focus', near(focused.top, before, 1) && focused.on, JSON.stringify({ before, ...focused }));
  const hit = await atJump(p, DEMO);
  check('scrolled up: the pointer meets Jump to latest at its centre', hit.top, JSON.stringify(hit));
  await p.mouse.click(hit.x, hit.y);
  /* the suggestion fades back in once the list is at its end: read when it has, up to 2 s (a stalled runner, WebKit on
     CI at one CPU, takes longer than the 400 ms it was given) */
  await p.waitForFunction((s) => { const a = document.querySelector(`${s} .sg-composer-dock__above`); return !document.querySelector(`${s} .sg-messagelist__jump-button`) && a && +getComputedStyle(a).opacity === 1; }, DEMO, { timeout: 2000 }).catch(() => {});
  const back = await measure(p, DEMO);
  check('Jump to latest: back at the end, the suggestion shown again', back.atEnd <= 1 && !back.jump && back.above.vis === 'visible' && back.above.op === 1, JSON.stringify({ atEnd: back.atEnd, above: back.above }));

  /* the focus in the suggestion keeps it; Jump to latest goes above the whole column */
  await p.locator(`${DEMO} .sg-composer-dock__above .sg-chip`).focus();
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  await jumpShown(p, listSel);
  await settle(p, 400);
  const kept = await measure(p, DEMO);
  check('the focus in the suggestion: it stays, and Jump to latest sits 12 px above the whole column', kept.above.vis === 'visible' && !!kept.jump && near(kept.col.top - kept.jump.bottom, 12, 1), JSON.stringify({ above: kept.above, jump: kept.jump, col: kept.col.top }));
  /* pressing Jump to latest takes the focus from the suggestion: the button stays under the pointer until its click */
  const at = await atJump(p, DEMO);
  check('held: the pointer meets Jump to latest at its centre', at.top, JSON.stringify(at));
  await p.mouse.move(at.x, at.y);
  await p.mouse.down();
  await p.waitForTimeout(150);   // fixed: read while the press is still held
  const pressed = await measure(p, DEMO);
  const focusLeft = await p.evaluate((s) => !document.querySelector(`${s} .sg-composer-dock__above`).contains(document.activeElement), DEMO);
  await p.mouse.up();
  await settle(p, 400);
  const done = await measure(p, DEMO);
  check('pressing Jump to latest from there: it does not move under the pointer, and the click takes the list to its end',
    focusLeft && !!pressed.jump && near(pressed.jump.top, kept.jump.top, 1) && done.atEnd <= 1 && !done.jump && done.above.vis === 'visible',
    JSON.stringify({ focusLeft, pressed: pressed.jump, kept: kept.jump, atEnd: done.atEnd, above: done.above }));

  /* the real keyboard: Shift+Tab from the composer's field reaches Jump to latest without moving the list, and on
     to the last answer's copy button, brought in clear of the floating column (and of Jump to latest, if it is still
     shown); then a locator click on Jump to latest near the end (Playwright scrolls it into view first) still lands */
  const BACK = engine === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab';
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  await jumpShown(p, listSel);
  await settle(p, 400);
  await p.locator(`${DEMO} textarea:not([aria-hidden])`).click();
  const t0 = await p.evaluate((s) => document.querySelector(s).scrollTop, listSel);
  await p.keyboard.press(BACK);
  await p.waitForTimeout(300);   // fixed: watched for a move (WebKit starts a focus or key scroll up to 200 ms after it), so not ended early
  const onJump = await p.evaluate((s) => ({ top: document.querySelector(s).scrollTop, on: document.activeElement?.classList.contains('sg-messagelist__jump-button') }), listSel);
  check('keyboard: Shift+Tab from the field reaches Jump to latest, the list where it was', onJump.on && near(onJump.top, t0, 1), JSON.stringify({ t0, ...onJump }));
  await p.keyboard.press(BACK);
  await settleLate(p);
  const act = await p.evaluate((s) => {
    const a = document.activeElement, r = a.getBoundingClientRect(), col = document.querySelector(`${s} .sg-composer-dock__float`).getBoundingClientRect();
    const j = document.querySelector(`${s} .sg-messagelist__jump-button:not([aria-hidden])`)?.getBoundingClientRect();
    const v = document.querySelector(`${s} .sg-messagelist`).getBoundingClientRect();
    return { copy: !!a.closest('.sg-message__actions'), bottom: r.bottom, top: r.top, col: col.top, jump: j ? j.top : null, view: v.top };
  }, DEMO);
  check('keyboard: on to the last answer\'s copy button, in view and clear of the column and of Jump to latest',
    act.copy && act.top >= act.view && act.bottom + 2 <= act.col && (act.jump === null || act.bottom + 2 <= act.jump), JSON.stringify(act));
  /* 60 px from the end of the messages (past the 24 px that follows again; the room kept for the button aside) */
  /* from the end of the messages, not of the list: the room kept at the end for Jump to latest (.sg-messagelist__clear)
     may still be there as the focus moves, and 60 px from the list's end is then inside the end zone, which follows */
  await p.evaluate((s) => { const l = document.querySelector(s), c = l.querySelector('.sg-messagelist__clear')?.offsetHeight ?? 0; l.scrollTop = l.scrollHeight - c - l.clientHeight - 60; }, listSel);
  await jumpShown(p, listSel);
  await settleLate(p);   /* Jump may still show from the step before: watched for a late follow back to the end */
  const t1 = await p.evaluate((s) => { const l = document.querySelector(s), c = l.querySelector('.sg-messagelist__clear')?.offsetHeight ?? 0; return { top: l.scrollTop, dist: l.scrollHeight - c - l.clientHeight - l.scrollTop, jump: l.hasAttribute('data-jump') }; }, listSel);
  check('near the end: Jump to latest shows, the list 24-60 px from the end of the messages', t1.jump && t1.dist > 24 && t1.dist <= 61, JSON.stringify(t1));
  let clicked = true;
  /* up to 10 s: Playwright's click waits for the button to be stable over two frames, and a stalled runner (WebKit on a
     CI runner, #113) draws none for 3 s and more */
  await p.locator(`${DEMO} .sg-messagelist__jump-button`).click({ timeout: 10000 }).catch(() => { clicked = false; });
  await settle(p, 400);
  const end = await measure(p, DEMO);
  check('near the end, a locator click on Jump to latest lands (its scroll into view leaves the list): at the end', clicked && end.atEnd <= 1 && !end.jump, JSON.stringify({ t1, clicked, atEnd: end.atEnd }));

  /* Page Down from the scroller with Jump to latest shown: what was at the bottom of the readable part (just above Jump
     to latest's room) is still in view after the step, above the button: nothing skipped under it */
  await p.evaluate((s) => { const l = document.querySelector(s); l.scrollTop = 0; }, listSel);
  need(await jumpShown(p, listSel), 'Jump to latest did not show');
  await settle(p, 400);
  const pg0 = await p.evaluate((s) => {
    const l = document.querySelector(s), v = l.getBoundingClientRect(), j = l.querySelector('.sg-messagelist__jump-button').getBoundingClientRect();
    l.focus({ preventScroll: true });
    /* the readable part's last pixel, in the content: just above the button and its 12 px */
    return { top: l.scrollTop, at: l.scrollTop + (j.top - 12 - 1 - v.top), view: v.top };
  }, listSel);
  await p.keyboard.press('PageDown');
  await settleLate(p);
  const pg1 = await p.evaluate((s) => {
    const l = document.querySelector(s), v = l.getBoundingClientRect();
    const j = l.querySelector('.sg-messagelist__jump-button:not([aria-hidden])')?.getBoundingClientRect();
    return { top: l.scrollTop, view: v.top, jump: j ? j.top : null };
  }, listSel);
  const y = pg0.at - pg1.top + pg1.view;
  check('Page Down with Jump to latest shown: it pages, and the readable part\'s last line is still in view above the button',
    pg1.top > pg0.top + 40 && y >= pg1.view && y < (pg1.jump ?? Infinity), JSON.stringify({ pg0, pg1, y }));

  /* a list outside a dock keeps today's end: 8 px, no scroll padding */
  const plain = await p.evaluate(() => {
    const l = [...document.querySelectorAll('.sg-messagelist')].find((x) => !x.closest('.sg-composer-dock'));
    return l && { pad: getComputedStyle(l.querySelector('ol')).paddingBlockEnd, sp: getComputedStyle(l).scrollPaddingBlockEnd, inset: getComputedStyle(l).getPropertyValue('--sg-messagelist-end-inset').trim() };
  });
  check('a list outside a dock: its end as before (8 px, scroll padding 0, the inset 0)', plain && plain.pad === '8px' && (plain.sp === '0px' || plain.sp === 'auto') && plain.inset === '0px', JSON.stringify(plain));
});

/* ---------------------------------------------------------------- 390 px, and right to left */
test('390 px, and right to left', async ({ newPage }) => {
  const { p } = await open(newPage, 390, 'lang=ko');
  await p.locator(`${DEMO} .sg-composer`).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await settle(p, 200);
  const m = await measure(p, DEMO);
  /* 12 px inside the list's view: the list keeps 6 px off the demo's rounded frame (its rim); scrollbars hidden here */
  check('390: the column 12 px inside the list\'s view on each side (18 from the frame: the list\'s 6 px rim), 16 px over the bottom; no page scroll', near(m.col.left - m.root.left, 18, 0.5) && near(m.root.right - m.col.right, 18, 0.5) && near(m.root.bottom - m.col.bottom, 16, 0.5) && m.pageW <= m.vw, JSON.stringify({ col: m.col, root: m.root, pageW: m.pageW, vw: m.vw }));
  check('390: at the end the last message clears the column', m.atEnd <= 1 && m.last.bottom <= m.col.top + 0.5, JSON.stringify({ atEnd: m.atEnd, last: m.last.bottom, col: m.col.top }));
  await p.evaluate((s) => document.querySelector(s).setAttribute('dir', 'rtl'), DEMO);
  await settle(p, 150);
  const r = await measure(p, DEMO);
  const send = await p.evaluate((s) => { const c = document.querySelector(`${s} .sg-composer`).getBoundingClientRect(), b = document.querySelector(`${s} .sg-composer__send`).getBoundingClientRect(); return { left: b.left - c.left, right: c.right - b.right }; }, DEMO);
  check('right to left: the column stays centred, the send button at the inline end (the left)', near(r.col.left - r.root.left, r.root.right - r.col.right, 0.5) && send.left < send.right, JSON.stringify({ col: r.col, send }));
});

/* ---------------------------------------------------------------- the conversation example, floating
   Two turns: the follow-up chips go as the second is sent (the column shrinks while a message is added) and come
   back as its answer ends, and the list stays at its end through both (a 390 px column wraps the chips) */
for (const width of [1280, 390]) test(`the conversation example, floating, ${width} px`, async ({ newPage }) => {
  const { p } = await open(newPage, width, 'lang=ko&layout=float', 'conversation-example');
  const ex = '[data-demo="conversation-example"]';
  await p.locator(`${ex} .sg-composer-dock`).waitFor();
  await p.locator(`${ex} [data-suggestions] .sg-chip`).first().click();
  await p.locator(`${ex} [data-suggestions="next"]`).waitFor({ timeout: 20000 });
  await settle(p, 300);
  const m = await measure(p, ex);
  const where = await p.evaluate((s) => !!document.querySelector(`${s} .sg-composer-dock__above [data-suggestions="next"]`)
    && !!document.querySelector(`${s} .sg-composer-dock__below`), ex);
  check(`${width}: the example, floating: the follow-up chips above the card, the notice under it`, where);
  check(`${width}: the example, floating: at the end the answer clears the column; the room is the column and the inset`,
    m.atEnd <= 1 && m.last.bottom <= m.col.top + 0.5 && near(m.inset, m.root.bottom - m.col.top, 1),
    JSON.stringify({ atEnd: m.atEnd, last: m.last?.bottom, col: m.col, inset: m.inset }));
  const rows = () => p.locator(`${ex} .sg-messagelist__row`).count();
  const before = await rows();
  await p.locator(`${ex} [data-suggestions="next"] .sg-chip`).first().click();
  /* sent: the chips go (the column shrinks as the message is added), the list still at its end */
  await p.locator(`${ex} [data-suggestions="next"]`).waitFor({ state: 'detached', timeout: 5000 });
  /* as soon as the person's message is in (the answer comes 500 ms later) */
  await p.waitForFunction(([s, n]) => document.querySelectorAll(`${s} .sg-messagelist__row`).length >= n + 1, [ex, before], { timeout: 10000 });
  const mid = await measure(p, ex);
  check(`${width}: the example, the second message sent: the chips gone, the list at its end (no Jump to latest)`,
    !mid.jump && mid.atEnd <= 1 && !mid.above, JSON.stringify({ jump: mid.jump, atEnd: mid.atEnd, above: mid.above }));
  /* answered: the chips back, the list still at its end, now scrolling (its content taller than its view) */
  await p.locator(`${ex} [data-suggestions="next"]`).waitFor({ state: 'visible', timeout: 30000 });
  await settle(p, 300);
  const m2 = await measure(p, ex);
  const over = await p.evaluate((s) => { const l = document.querySelector(`${s} .sg-messagelist`); return l.scrollHeight > l.clientHeight + 20; }, ex);
  check(`${width}: the example, a second turn: still at its end (no Jump to latest), the chips back, the answer clear`,
    over && !m2.jump && m2.atEnd <= 1 && m2.above?.vis === 'visible' && m2.last.bottom <= m2.col.top + 0.5,
    JSON.stringify({ over, jump: m2.jump, atEnd: m2.atEnd, above: m2.above, last: m2.last?.bottom, col: m2.col?.top }));
});

/* ---------------------------------------------------------------- the glow: inside the frame, off the scrollbar
   The owner saw the fade cover the frame around the list (the docs draw it as an inset-shadow hairline, with rounded
   corners) and, scrolling to the end, fade the list's scrollbar for a moment. It is the list's ::after, sticky in its
   scroller, clipped 12 px in from its sides, and the list ends at the column's bottom. Then a solid band before a fade
   (rejected by the owner): now a glow, the column's box casting a wide shadow of the background colour.
   Painted, in every engine, with its colour set to red (--sg-composer-dock-fade) and read from a screenshot: red
   beside the card, its strength above the card falling at every step with no flat band, and the frame's hairline (its
   colour read on the side, above the glow) still at the frame's bottom beside the card and on its side level with
   the card. Three lists: a long one
   scrolled up (Jump to latest shown), a short one that does not scroll (the sticky box at the view's bottom, not
   after the last message), and a column on the edge (a bottom inset of 0). */
const shotPixels = async (p, pts) => {
  const png = await p.screenshot();
  return p.evaluate(async ([b64, pts]) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const x = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
    x.drawImage(bmp, 0, 0);
    const at = ([px, py]) => [...x.getImageData(Math.max(0, Math.floor(px)), Math.max(0, Math.floor(py)), 1, 1).data].slice(0, 3);
    return Object.fromEntries(Object.entries(pts).map(([k, v]) => [k, Array.isArray(v[0]) ? v.map(at) : at(v)]));
  }, [png.toString('base64'), pts]);
};
const isRed = (c) => c[0] > 200 && c[1] < 80 && c[2] < 80;
const near3 = (a, c, tol) => a.every((v, i) => Math.abs(v - c[i]) <= tol);
for (const c of [
  { name: 'a long list scrolled up', hash: 'conversation', sel: DEMO, frame: '.docs-dock', up: 300 },
  { name: 'a short list', hash: 'conversation-example', q: '&layout=float', sel: '[data-demo="conversation-example"]', frame: '.cx__chat', turn: true, max: '320px' },
  { name: 'a bottom inset of 0', hash: 'conversation', sel: DEMO, frame: '.docs-dock', inset: '0px', up: 300 },
]) test(`the glow in red: ${c.name}`, async ({ newPage }) => {
  const { p } = await open(newPage, 1280, `lang=ko${c.q ?? ''}`, c.hash, PAINT);
  await p.locator(`${c.sel} .sg-composer-dock`).waitFor();
  if (c.turn) {
    await p.locator(`${c.sel} [data-suggestions] .sg-chip`).first().click();
    await p.locator(`${c.sel} [data-suggestions="next"]`).waitFor({ timeout: 20000 });
  }
  await p.locator(c.sel).scrollIntoViewIfNeeded();
  await p.evaluate(([sel, max, inset, up]) => {
    const d = document.querySelector(`${sel} .sg-composer-dock`);
    d.style.setProperty('--sg-composer-dock-fade', 'rgb(255, 0, 0)');
    if (max) d.style.setProperty('--sg-composer-dock-max-width', max);
    if (inset) d.style.setProperty('--sg-composer-dock-bottom-inset', inset);
    if (up) d.querySelector('.sg-messagelist').scrollTop -= up;
    for (const x of d.querySelectorAll('.sg-messagelist__list, .sg-messagelist__jump, .sg-composer-dock__above')) x.style.visibility = 'hidden';
  }, [c.sel, c.max, c.inset, c.up]);
  await p.mouse.move(5, 5);
  await settle(p, 500);
  const g = await p.evaluate(([sel, frame]) => {
    const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom }; };
    const list = document.querySelector(`${sel} .sg-messagelist`);
    return { frame: R(list.closest(frame)), list: R(list), col: R(document.querySelector(`${sel} .sg-composer-dock__float`)),
      card: R(document.querySelector(`${sel} .sg-composer`)), main: R(document.querySelector(`${sel} .sg-composer-dock__main`)), fadeH: parseFloat(getComputedStyle(list, '::after').height) || 0,
      over: list.scrollHeight - list.clientHeight };
  }, [c.sel, c.frame]);
  const x = g.col.l - 6, mid = (g.card.t + g.card.b) / 2;
  /* the frame's edge, a few screen rows or columns around it (an engine may snap a fractional box a pixel over) */
  const up = [4, 20, 40, 60, 80, 120];
  const px = await shotPixels(p, {
    /* above the card (its slot's top: the glow's), over the column's start, at growing distances; the messages hidden
       for this shot, so only the glow paints there */
    beside: [x, mid], above: up.map((d) => [g.col.l + 24, g.main.t - d]), ref: [x, g.frame.t + 40],
    hair: [0, 1, 2].map((d) => [g.frame.l + d, g.frame.t + 40]),
    bottom: [-3, -2, -1, 0, 1].map((d) => [x, g.frame.b + d]), side: [0, 1, 2].map((d) => [g.frame.l + d, mid]),
  });
  /* the hairline's colour: the darkest of the side's first columns above the fade (the frame's inside is lighter in
     light mode, which these pages open in) */
  const H = px.hair.reduce((m, v) => (v[0] + v[1] + v[2] < m[0] + m[1] + m[2] ? v : m));
  const kept = (row) => row.some((v) => near3(v, H, 14));
  /* how much of the glow's red over the background: 1 where it is solid, 0 where it is gone */
  const s = (v) => Math.max(0, Math.min(1, (px.ref[1] - v[1]) / px.ref[1]));
  const st = px.above.map((v) => +s(v).toFixed(2));
  /* dense near the card (W2: 87 % at 5 px, 73 % at 20, 51 % at 40, 27 % at 60, 10 % at 80), falling all the way, never
     a flat band (the owner rejected a solid band before a fade), gone by 120 px */
  /* a short list is at its end: no glow (nothing passes behind the card) */
  if (c.name === 'a short list') check(`${c.name}: at its end, no glow (no red beside the card, nor above it: the card's own small shadow is grey)`, g.over <= 1 && [px.beside, ...px.above].every((v) => v[0] - v[1] <= 10), JSON.stringify({ over: g.over, beside: px.beside, above: px.above }));
  else check(`${c.name}: the glow is drawn (red beside the card) and fades out above the card, dense near it, with no flat band`,
    isRed(px.beside) && st[0] >= 0.7 && st[0] <= 0.97 && st[1] >= 0.55
      && st.every((v, i) => i === 0 || v < st[i - 1] - 0.02 || v <= 0.03) && st[0] - st[1] >= 0.04 && st.at(-1) <= 0.03,
    JSON.stringify({ over: g.over, beside: px.beside, strength: Object.fromEntries(up.map((d, i) => [d, st[i]])), ref: px.ref }));
  check(`${c.name}: the frame's hairline stays at its bottom beside the card and on its side level with the card`,
    kept(px.bottom) && kept(px.side) && !px.side.some(isRed), JSON.stringify({ H, bottom: px.bottom, side: px.side, frame: g.frame, list: g.list.b, col: g.col.b }));
});

/* Scrollbars in their own gutter (Chromium drawing them, as with a mouse on Windows or macOS set to always show them;
   Playwright hides them by default): the fade's box, from the ::after's computed size and margins against the list's
   client box, lies 1 px or more inside the frame and left of the gutter. Then the gutter's middle column, read from
   a screenshot (page.screenshot with a clip: an element screenshot turns Chromium's scrollbars into overlay ones) at
   each step of a wheel to the end: the track (the list's background, read in its padding) and the thumb are its
   only colours, save the thumb's anti-aliased round ends; the thumb is seen in every step, moves down and reaches
   the track's end. A thumb under the fade (as before) showed up to 115 px of the colours between, and shrank. */
if (engine === 'chromium') {
  for (const [width, where] of [[1280, 'demo'], [390, 'demo'], [1280, 'example'], [390, 'example']]) withScrollbars(`scrollbars drawn: the fade off the gutter, ${width} px, ${where}`, async ({ scrollbarPage }) => {
    const p = await scrollbarPage({ viewport: { width, height: 900 } });
    let sel, frame;
    if (where === 'demo') {
      await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko', PAINT)}#/conversation`);
      sel = DEMO; frame = '.docs-dock';
      await p.locator(`${sel} .sg-composer`).waitFor();
      await p.locator(sel).scrollIntoViewIfNeeded();
    } else {
      await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko&layout=float', PAINT)}#/conversation-example`);
      sel = '[data-demo="conversation-example"]'; frame = '.cx__chat';
      await p.locator(`${sel} .sg-composer-dock`).waitFor();
      /* three turns: a list well taller than its view */
      await p.locator(`${sel} [data-suggestions] .sg-chip`).first().click();
      for (let i = 0; i < 2; i++) {
        await p.locator(`${sel} [data-suggestions="next"]`).waitFor({ timeout: 30000 });
        await p.locator(`${sel} [data-suggestions="next"] .sg-chip`).first().click();
        await p.locator(`${sel} [data-suggestions="next"]`).waitFor({ state: 'detached', timeout: 5000 });
      }
      await p.locator(`${sel} [data-suggestions="next"]`).waitFor({ state: 'visible', timeout: 30000 });
    }
    await p.evaluate(() => document.fonts.ready);
    /* the card's floating shadow falls on the gutter's lower end where the card comes within its reach (12 px from
       the side): taken off here, so the column reads the fade's effect alone */
    await p.addStyleTag({ content: '.sg-composer-dock__main > .sg-composer { box-shadow: none !important; }' });
    await settle(p, 300);
    const box = () => p.evaluate(([sel, frame]) => {
      const list = document.querySelector(`${sel} .sg-messagelist`), fr = list.closest(frame).getBoundingClientRect();
      const lr = list.getBoundingClientRect(), a = getComputedStyle(list, '::after');
      const l = lr.left + list.clientLeft, t = lr.top + list.clientTop, r = l + list.clientWidth, bt = t + list.clientHeight;
      return { frame: { l: fr.left, r: fr.right, t: fr.top, b: fr.bottom }, list: { t: lr.top, b: lr.bottom }, client: { l, r, b: bt },
        gutter: list.offsetWidth - list.clientWidth - list.clientLeft, pos: a.position, content: a.content,
        fade: { l: l + (parseFloat(a.marginLeft) || 0), r: r - (parseFloat(a.marginRight) || 0), t: bt - (parseFloat(a.height) || 0), b: bt },
        dist: Math.round(list.scrollHeight - list.clientHeight - list.scrollTop) };
    }, [sel, frame]);
    const g = await box();
    check(`${width}, ${where}: the fade is the list's sticky last box, inside the frame (its edge and corners clear) and off the scrollbar's gutter`,
      g.content !== 'none' && g.pos === 'sticky' && g.gutter > 0 && g.fade.l >= g.frame.l + 1 && g.fade.r <= g.frame.r - 1
        && g.fade.b <= g.frame.b - 1 && g.fade.r <= g.client.r - 1 && g.fade.t > g.frame.t, JSON.stringify(g));
    const probe = async () => {
      await p.evaluate((sel) => { const l = document.querySelector(`${sel} .sg-messagelist`); l.scrollTop = Math.max(0, l.scrollTop - 400); }, sel);
      await settle(p, 300);
      await p.mouse.move((g.client.l + g.client.r) / 2, g.frame.t + 80);
      const seen = [];
      for (let i = 0; i < 14; i++) {
        const k = await box(), gx = Math.floor(k.client.r + k.gutter / 2);
        const png = await p.screenshot({ clip: { x: gx, y: k.list.t, width: 1, height: k.list.b - k.list.t } });
        const track = (await shotPixels(p, { t: [k.client.l + 4, k.list.t + 2] })).t;
        const s = await p.evaluate(async (b64) => {
          const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
          const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
          c.drawImage(bmp, 0, 0);
          const d = c.getImageData(0, 0, bmp.width, bmp.height).data, out = [];
          for (let i = 0; i < d.length; i += 4) out.push(Math.round(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]));
          return out;
        }, png.toString('base64'));
        /* the track's luma, and the thumb's: the commonest luma 20 or more from the track's */
        const tl = Math.round(0.2126 * track[0] + 0.7152 * track[1] + 0.0722 * track[2]);
        const n = new Map();
        for (const v of s) if (Math.abs(v - tl) >= 20) n.set(v, (n.get(v) ?? 0) + 1);
        const th = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
        const thumb = th === undefined ? [] : s.flatMap((v, i) => (Math.abs(v - th) <= 8 ? [i] : []));
        seen.push({ dist: k.dist, len: s.length, thumb: thumb.length, end: thumb.at(-1) ?? -1,
          between: s.filter((v) => Math.abs(v - tl) > 8 && (th === undefined || Math.abs(v - th) > 8)).length });
        await p.mouse.wheel(0, 40);
        await p.waitForTimeout(i < 11 ? 40 : 300);   // fixed: the wheel's rhythm, part of the gesture
      }
      return seen;
    };
    const seen = await probe();
    /* judged where the probe is known to read the scrollbar: macOS, where it fails on the old fade and passes on this one.
       On Linux CI's headless Chromium the gutter's pixels did not follow the scroll at all (a fixed dark block at the
       gutter's foot), for reasons not reproducible here; there it is reported, and the geometry above still holds */
    if (process.platform !== 'darwin') console.log(`INFO ${width}, ${where}: the scrollbar's pixels are judged on macOS only (here: ${process.platform}) — ${JSON.stringify(seen.slice(0, 3))}`);
    else check(`${width}, ${where}: wheeling to the end, the scrollbar is never faded (its thumb whole in every step, moving down to the track's end)`,
      seen[0].dist >= 200 && seen.at(-1).dist <= 1 && seen.every((x) => x.thumb >= 20 && x.between <= 12) && seen.at(-1).end - seen[0].end > 8
        && seen.every((x, i) => i === 0 || x.end >= seen[i - 1].end - 1) && seen.at(-1).end >= seen.at(-1).len - 8, JSON.stringify(seen));
    /* the direction flipped with nothing resized: the gutter moves to the other side, and the column with it; the
       glow's box follows (measured again on the dir attribute) */
    if (where === 'example' && width === 1280) {
      const place = () => p.evaluate((sel) => {
        const l = document.querySelector(`${sel} .sg-messagelist`), a = getComputedStyle(l, '::after'), lr = l.getBoundingClientRect();
        const left = lr.left + l.clientLeft + parseFloat(a.marginLeft), m = document.querySelector(`${sel} .sg-composer-dock__main`).getBoundingClientRect();
        return { box: [+left.toFixed(1), +(left + parseFloat(a.width)).toFixed(1)], col: [+m.left.toFixed(1), +m.right.toFixed(1)], gutterAt: l.clientLeft };
      }, sel);
      const before = await place();
      await p.evaluate(() => { document.documentElement.dir = 'rtl'; });
      await settle(p, 300);
      const after = await place();
      check(`${width}, ${where}: the direction flipped (the gutter moving sides), the glow's box is still the column's`,
        near(after.box[0], after.col[0], 1) && near(after.box[1], after.col[1], 1) && near(before.box[0], before.col[0], 1), JSON.stringify({ before, after }));
    }
  });
}
/* In an app's rounded frame (#250): the owner saw the list's thumb cut square at the TOP of the floating composer's
   demo, whose frame (.docs-dock, a 16 px corner) the list meets there; the end was kept clear before. The frame sets
   --sg-messagelist-frame-radius, and the list keeps off the corners it meets (the rim): read in every engine, its
   square corners lie inside the frame's curve at both ends, LTR and RTL, and its first message (or the history's
   controls) is where it is with the variable at 0 (the paddings give the rim back). The long history (.docs-chat--fill) meets all four corners; the
   conversation example's list, when the composer floats, meets its box's bottom corners (below). Then, with scrollbars in their own
   gutter (Chromium), the thumb read at the top and at the end of each: its first rows as wide as its last, mirrored
   (a cap the curve cuts is narrower on the frame's side), judged on macOS as the pixel check above. */
const frameRoom = (f, s) => {
  const fr = f.getBoundingClientRect(), r = s.getBoundingClientRect(), cs = getComputedStyle(f);
  const one = (rad, dx, dy) => { const R = parseFloat(rad) || 0; return dx >= R || dy >= R ? R : R - Math.hypot(R - dx, R - dy); };
  return Math.min(one(cs.borderTopLeftRadius, r.left - fr.left, r.top - fr.top), one(cs.borderTopRightRadius, fr.right - r.right, r.top - fr.top),
    one(cs.borderBottomLeftRadius, r.left - fr.left, fr.bottom - r.bottom), one(cs.borderBottomRightRadius, fr.right - r.right, fr.bottom - r.bottom));
};
const RIMMED = [
  { name: 'the floating composer\'s demo', sel: DEMO, frame: '.docs-dock' },
  { name: 'the long history', sel: '[data-demo="messagelist-long"]', frame: '.docs-chat', long: true },
];
for (const dir of ['ltr', 'rtl']) test(`the rim in a rounded frame, ${dir}`, async ({ newPage }) => {
  const { p } = await open(newPage, 1280, 'lang=ko');
  await p.locator(`${DEMO} .sg-composer`).waitFor();
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await p.locator('[data-demo-open]').click();
  await p.locator('[data-demo="messagelist-long"] .sg-messagelist__row').first().waitFor();
  await settle(p, 600);
  for (const c of RIMMED) {
    const g = await p.evaluate(([sel, frame, room]) => {
      const roomF = eval(room), l = document.querySelector(`${sel} .sg-messagelist`), f = l.closest(frame);
      const at = () => { l.scrollTop = 0; const fr = f.getBoundingClientRect(), r = (l.querySelector('.sg-messagelist__head button') ?? l.querySelector('.sg-messagelist__row')).getBoundingClientRect(); return [r.left - fr.left, r.top - fr.top, fr.right - r.right].map((n) => Math.round(n * 10) / 10); };
      const rim = at(), cs = getComputedStyle(l), room0 = roomF(f, l);
      f.style.setProperty('--sg-messagelist-frame-radius', '0px');
      const flat = at(), flatRoom = roomF(f, l);
      f.style.removeProperty('--sg-messagelist-frame-radius');
      return { room: Math.round(room0 * 100) / 100, flatRoom: Math.round(flatRoom * 100) / 100, margin: cs.margin, rim, flat };
    }, [c.sel, c.frame, String(frameRoom)]);
    check(`${c.name} (${dir}): the list stops short of the frame's rounded corners (6 px from the sides, 4 from the ends it meets), its first message (the history's controls) where it is without the rim`,
      g.room > 0 && g.flatRoom < 0 && g.rim.every((v, i) => Math.abs(v - g.flat[i]) <= 0.5), JSON.stringify(g));
  }
});
/* the conversation example: floating, the list meets its box's rounded bottom corners (the owner saw the scrollbar's
   end cut there once the list reached the frame's bottom, #258): the dock sets the box's radius, and the list keeps
   off the corners, at 1280 and 390 px, LTR and RTL, both floating layouts, its first message where it is without the
   rim; in flow it meets no corner (the header above, the composer below) and keeps no margin */
for (const [width, layout, dir] of [[1280, 'float', 'ltr'], [1280, 'float', 'rtl'], [390, 'float', 'ltr'], [1280, 'float-line', 'ltr'], [1280, 'flow', 'ltr']]) test(`the conversation example's rim, ${layout}, ${width} px, ${dir}`, async ({ newPage }) => {
  const { p } = await open(newPage, width, `lang=ko&layout=${layout}`, 'conversation-example');
  const ex = '[data-demo="conversation-example"]';
  await p.locator(`${ex} .sg-composer`).waitFor();
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  await p.locator(`${ex} [data-suggestions] .sg-chip`).first().click();
  await p.locator(`${ex} .sg-messagelist__row`).first().waitFor();
  await settle(p, 300);
  const g = await p.evaluate(([room]) => {
    const roomF = eval(room), l = document.querySelector('[data-demo="conversation-example"] .sg-messagelist'), f = l.closest('.cx__chat'), dock = l.closest('.cx__dock');
    const at = () => { const fr = f.getBoundingClientRect(), r = l.querySelector('.sg-messagelist__row').getBoundingClientRect(); return [r.left - fr.left, r.top - fr.top, fr.right - r.right].map((n) => Math.round(n * 10) / 10); };
    const rim = at(), margin = getComputedStyle(l).margin, room0 = roomF(f, l);
    if (dock) dock.style.setProperty('--sg-messagelist-frame-radius', '0px');
    const flat = at(), flatRoom = roomF(f, l);
    if (dock) dock.style.removeProperty('--sg-messagelist-frame-radius');
    return { room: Math.round(room0 * 100) / 100, flatRoom: Math.round(flatRoom * 100) / 100, margin, rim, flat };
  }, [String(frameRoom)]);
  if (layout === 'flow') check(`the conversation example, in flow (${width}, ${dir}): the list meets no corner and keeps no margin`, g.margin === '0px', JSON.stringify(g));
  else check(`the conversation example, ${layout} (${width}, ${dir}): the list stops short of the box's rounded bottom corners (it ran into them without the radius), its first message where it is without the rim`,
    g.room > 0 && g.flatRoom < 0 && g.rim.every((v, i) => Math.abs(v - g.flat[i]) <= 0.5), JSON.stringify(g));
});
if (engine === 'chromium') {
  for (const dir of ['ltr', 'rtl']) withScrollbars(`scrollbars drawn: the thumb's ends in a rounded frame, ${dir}`, async ({ scrollbarPage }) => {
    const p = await scrollbarPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko', PAINT)}#/conversation`);
    await p.locator(`${DEMO} .sg-composer`).waitFor();
    await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
    await p.locator('[data-demo-open]').click();
    await p.locator('[data-demo="messagelist-long"] .sg-messagelist__row').first().waitFor();
    await p.evaluate(() => document.fonts.ready);
    for (const c of RIMMED) for (const end of ['top', 'end']) {
      await p.locator(c.sel).scrollIntoViewIfNeeded();
      const k = await p.evaluate(([sel, end]) => {
        const l = document.querySelector(`${sel} .sg-messagelist`);
        l.scrollTop = end === 'top' ? 0 : l.scrollHeight;
        const r = l.getBoundingClientRect(), left = l.clientLeft > 0;   /* the bar at the inline start (RTL) */
        const w = l.offsetWidth - l.clientWidth;
        return { x: left ? r.left : r.right - w, y: r.top, w, h: r.height, track: [left ? r.right - 4 : r.left + 4, r.top + 2] };
      }, [c.sel, end]);
      if (!k.w) { console.log(`SKIP ${c.name} (${dir}), ${end}: no gutter (overlay scrollbars here)`); continue; }
      await p.mouse.move(k.x + k.w / 2, k.y + k.h / 2); await settle(p, 300);
      const track = (await shotPixels(p, { t: k.track })).t, tl = 0.2126 * track[0] + 0.7152 * track[1] + 0.0722 * track[2];
      const png = await p.screenshot({ clip: { x: k.x, y: k.y, width: k.w, height: k.h } });
      /* per row of the gutter, how many pixels differ from the track by 20 or more (the thumb, its cap anti-aliased) */
      const rows = await p.evaluate(async ([b64, tl]) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
        c.drawImage(bmp, 0, 0);
        const d = c.getImageData(0, 0, bmp.width, bmp.height).data, out = [];
        for (let y = 0; y < bmp.height; y++) { let n = 0; for (let x = 0; x < bmp.width; x++) { const i = (y * bmp.width + x) * 4; if (Math.abs(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2] - tl) >= 20) n++; } out.push(n); }
        return out;
      }, [png.toString('base64'), tl]);
      /* the frame's hairline, where the list reached its edge, reads as a pixel or two per row: the thumb is where 3 or more are */
      const thumb = rows.map((n) => (n >= 3 ? n : 0));
      const first = thumb.findIndex((n) => n > 0), last = thumb.length - 1 - [...thumb].reverse().findIndex((n) => n > 0);
      const head = thumb.slice(first, first + 5), tail = thumb.slice(Math.max(first, last - 4), last + 1).reverse();
      const whole = first >= 0 && last - first >= 12 && head.every((n, i) => Math.abs(n - tail[i]) <= 1);
      if (process.platform !== 'darwin') console.log(`INFO ${c.name} (${dir}), ${end}: the thumb's ends are judged on macOS only (here: ${process.platform}) — ${JSON.stringify({ first, last, head, tail })}`);
      else check(`${c.name} (${dir}), scrolled to the ${end}: the thumb's two ends alike (the frame's curve cuts neither)`, whole, JSON.stringify({ first, last, head, tail, gutter: k.w }));
    }
  });
}
/* ---------------------------------------------------------------- the floating shadow: one shape with the ledge
   The owner saw, in the conversation example with a file attached, the ledge's shadow end at the card's top edge
   beside it and the card's begin there, fainter (it falls 8 px down): a step in the background beside the card's
   top corners, and the card's sides looking unshadowed next to the ledge's. The shadow is now a layer of the
   card's own (::before), its box grown up over the ledge's room, its corners the ledge's at the top and the card's
   at the bottom; the card casts none itself. Read in every engine: the layer, then the pixels 6 px outside the side,
   from the ledge's top to the card's bottom, in a screenshot: no step between two rows 2 px apart (it was 5-6) */
for (const mode of ['light', 'dark']) test(`the floating shadow, one shape with the ledge, ${mode}`, async ({ newPage }) => {
  const { p } = await open(newPage, 1280, `lang=ko&layout=float&mode=${mode}`, 'conversation-example', PAINT);
  const ex = '[data-demo="conversation-example"]';
  await p.locator(`${ex} .sg-composer-dock`).waitFor();
  await p.locator(ex).getByRole('button', { name: '파일 첨부' }).click();
  await p.locator(`${ex} .sg-composer__ledge[data-sg-fit]`).waitFor();
  await p.waitForFunction((s) => !document.querySelector(`${s} .sg-composer__ledge`).getAnimations().length, ex);
  const g = await p.evaluate((s) => {
    const card = document.querySelector(`${s} .sg-composer-dock__main > .sg-composer`), ledge = card.querySelector('.sg-composer__ledge');
    const r = (e) => e.getBoundingClientRect(), cl = getComputedStyle(card, '::before'), cc = getComputedStyle(card);
    /* an outer shadow with a blur: a part that is not inset and has a third length over 0 */
    const casts = (v) => v.split(/,(?![^(]*\))/).some((x) => !/inset/.test(x) && (x.match(/-?[\d.]+px/g) ?? []).length >= 3 && parseFloat(x.match(/-?[\d.]+px/g)[2]) > 0);
    return { main: [r(card).top + parseFloat(cl.top), r(card).bottom - parseFloat(cl.bottom)], ledgeTop: r(ledge).top, cardBottom: r(card).bottom, layerShadow: casts(cl.boxShadow), cardShadow: casts(cc.boxShadow),
      sides: [parseFloat(cl.left), parseFloat(cl.right)], corners: [cl.borderTopLeftRadius, cl.borderBottomLeftRadius], ledgeCorner: getComputedStyle(ledge, '::after').borderTopLeftRadius, cardCorner: cc.borderBottomLeftRadius,
      side: [r(card).left, r(card).right] };
  }, ex);
  check(`${mode}: the floating shadow is a layer of the card's, its box and corners, grown up over the ledge: one shape, the card casting none itself`,
    g.layerShadow && !g.cardShadow && near(g.main[0], g.ledgeTop, 0.5) && near(g.main[1], g.cardBottom, 0.5) && g.sides.every((x) => x === 0)
    && g.corners[0] === g.ledgeCorner && g.corners[1] === g.cardCorner, JSON.stringify(g));
  const shot = await p.screenshot();
  const step = await p.evaluate(async ({ data, g }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const cv = new OffscreenCanvas(img.width, img.height), x = cv.getContext('2d'); x.drawImage(img, 0, 0);
    const k = img.width / innerWidth, lum = (X, Y) => { const d = x.getImageData(Math.round(X * k), Math.round(Y * k), 1, 1).data; return (d[0] + d[1] + d[2]) / 3; };
    let worst = 0, at = null;
    for (const X of [g.side[0] - 6, g.side[1] + 6]) {
      for (let Y = g.main[0] + 16; Y < g.cardBottom - 16; Y += 2) { const d = Math.abs(lum(X, Y + 2) - lum(X, Y)); if (d > worst) { worst = d; at = [X, Y]; } }
    }
    return { worst: Math.round(worst * 10) / 10, at };
  }, { data: shot.toString('base64'), g });
  check(`${mode}: beside the card and its ledge, the shadow runs down unbroken (no step over 2 levels between rows 2 px apart)`, step.worst <= 2, JSON.stringify(step));
  /* and painted: beside the ledge and beside the card, darker than with the layer's shadow off, by 3 levels at least
     (a flat background would pass the check above too) */
  const lumAt = async (buf, pts) => p.evaluate(async ({ data, pts }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
    const cv = new OffscreenCanvas(img.width, img.height), x = cv.getContext('2d'); x.drawImage(img, 0, 0);
    const k = img.width / innerWidth;
    return pts.map(([X, Y]) => { const d = x.getImageData(Math.round(X * k), Math.round(Y * k), 1, 1).data; return (d[0] + d[1] + d[2]) / 3; });
  }, { data: buf.toString('base64'), pts });
  const pts = [[g.side[0] - 4, (g.main[0] + g.ledgeTop) / 2 + 12], [g.side[1] + 4, (g.main[0] + g.cardBottom) / 2], [g.side[0] - 4, (g.main[0] + g.cardBottom) / 2]];
  const on = await lumAt(shot, pts);
  const off = await p.addStyleTag({ content: '.sg-composer-dock__main > .sg-composer::before { box-shadow: none !important; }' })
    .then(() => settle(p, 100)).then(() => p.screenshot()).then((b) => lumAt(b, pts));
  const diffs = on.map((v, i) => Math.round(Math.abs(off[i] - v) * 10) / 10);
  /* judged in light: over the dark background the shadow is a level or two at most */
  if (mode === 'light') check(`${mode}: the shadow is painted beside the ledge and both sides of the card (3 levels at least against none)`, diffs.every((d) => d >= 3), JSON.stringify({ on, off, diffs }));
  await p.evaluate(() => document.querySelectorAll('style').forEach((x) => { if (x.textContent.includes('box-shadow: none !important')) x.remove(); }));
  /* without a ledge, the card casts its own shadow again (an app's corners and overflow on it kept), and no layer */
  if (mode === 'light') {
    await p.locator(`${ex} .sg-composer__tray .sg-attachment button`).last().click();
    await p.waitForFunction((s) => !document.querySelector(`${s} .sg-composer__ledge`), ex);
    const c = await p.evaluate((s) => {
      const card = document.querySelector(`${s} .sg-composer-dock__main > .sg-composer`);
      return { own: /0px 8px 24px/.test(getComputedStyle(card).boxShadow) || /8px 24px/.test(getComputedStyle(card).boxShadow), layer: getComputedStyle(card, '::before').content };
    }, ex);
    check('without a ledge, the card casts the floating shadow itself, and has no layer', c.own && (c.layer === 'none' || c.layer === 'normal'), JSON.stringify(c));
  }
});

/* the card off the list's scrollbar: the column sits 12 px in from the list's view (its rim in a rounded frame, its
   scrollbar's gutter), not from the dock's edge, so a classic scrollbar is never under the card. At 390 px (where the
   card reaches the sides), the floating composer demo and the conversation example in its floating layout, with the
   browser's bar and with a 17 px one (Windows' width), LTR and RTL: 12 px on the scrollbar's side, the column centred.
   Chromium (it draws classic bars) */
if (engine === 'chromium') {
  for (const [hash, sel, q] of [['conversation', DEMO, ''], ['conversation-example', '[data-demo="conversation-example"]', '&layout=float']]) for (const wide of [false, true]) for (const dir of ['ltr', 'rtl']) withScrollbars(`scrollbars drawn: the card off the bar, ${hash}, ${wide ? '17 px bar' : 'the browser\'s bar'}, ${dir}`, async ({ scrollbarPage }) => {
    const p = await scrollbarPage({ viewport: { width: 390, height: 900 } });
    await p.goto(`${pw.GALLERY}/${withQ(`rm=1&lang=ko${q}`)}#/${hash}`);
    await p.locator(`${sel} .sg-composer`).waitFor();
    /* the example: enough turns to scroll (each answer over, the button back to Send, before the next) */
    if (hash === 'conversation-example') {
      for (let i = 0; i < 6 && !(await p.evaluate((s) => { const l = document.querySelector(`${s} .sg-messagelist`); return !!l && l.scrollHeight > l.clientHeight + 200; }, sel)); i++) {
        const c = p.locator(`${sel} [data-suggestions] .sg-chip`).first();
        if (await c.count() && await c.isVisible()) await c.click();
        else { await p.locator(`${sel} .sg-composer textarea:not([aria-hidden])`).fill('물은 얼마나 자주 줘야 하나요?'); await p.keyboard.press('Enter'); }
        await p.waitForFunction((s) => document.querySelector(`${s} .sg-composer__send`)?.dataset.kind === 'send', sel, { timeout: 20000 });
      }
    }
    /* a 17 px bar: the standard properties off (they take precedence), the WebKit pseudo-element's width */
    if (wide) await p.addStyleTag({ content: '.sg-messagelist { scrollbar-width: auto !important; scrollbar-color: auto !important; } .sg-messagelist::-webkit-scrollbar { width: 17px; } .sg-messagelist::-webkit-scrollbar-thumb { background: #888; }' });
    await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
    await settle(p, 300);
    const g = await p.evaluate((s) => {
      const l = document.querySelector(`${s} .sg-messagelist`), r = l.getBoundingClientRect(), c = document.querySelector(`${s} .sg-composer-dock__main > .sg-composer`).getBoundingClientRect(), d = document.querySelector(`${s} .sg-composer-dock`).getBoundingClientRect();
      const view = [r.left + l.clientLeft, r.left + l.clientLeft + l.clientWidth];
      return { scrolls: l.scrollHeight > l.clientHeight, gutter: l.offsetWidth - l.clientWidth, view: view.map((x) => +x.toFixed(1)), card: [+c.left.toFixed(1), +c.right.toFixed(1)], centred: +((c.left - d.left) - (d.right - c.right)).toFixed(1) };
    }, sel);
    /* 12 px on the scrollbar's side (the nearer one), more on the other, centred */
    const clear = Math.min(g.card[0] - g.view[0], g.view[1] - g.card[1]);
    check(`${hash}, 390, ${wide ? '17 px bar' : 'the browser\'s bar'}, ${dir}: the card 12 px inside the list's view on the scrollbar's side (off it), centred`,
      g.scrolls && g.gutter >= (wide ? 17 : 1) && Math.abs(clear - 12) <= 0.5 && Math.abs(g.centred) <= 0.5, JSON.stringify({ ...g, clear }));
  });
}
/* the glow behind the card: its box is the column's place (the card and its ledge, measured by ComposerDock), and its
   shadow reaches every message at both sides (clipped 12 px in from the list's sides, inside the messages' column:
   the owner saw the first 2 px of the messages unfaded beside the card, #260). Under reduced transparency, a solid
   band 12 px in from the sides, over every message behind it. The conversation example floating with a file,
   scrolled up from the end so messages pass behind it, at 1280 (and widest) and 390, LTR and RTL; the floating
   composer demo at 1280 */
const EXF = '[data-demo="conversation-example"]';
for (const [hash, sel, q, width, dir, widest] of [['conversation-example', EXF, '&layout=float', 1280, 'ltr'], ['conversation-example', EXF, '&layout=float', 1280, 'rtl'], ['conversation-example', EXF, '&layout=float', 1600, 'rtl', true], ['conversation-example', EXF, '&layout=float', 390, 'ltr'], ['conversation-example', EXF, '&layout=float&rt=1', 1280, 'ltr'], ['conversation', DEMO, '', 1280, 'ltr']]) test(`the glow's box: ${hash} ${width}${widest ? ' (widest)' : ''} ${dir}${q.includes('rt=1') ? ', reduced transparency' : ''}`, async ({ newPage }) => {
  const { p } = await open(newPage, width, `lang=ko${q}`, hash, PAINT);
  await p.locator(`${sel} .sg-composer`).waitFor();
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  if (hash === 'conversation-example') {
    for (let i = 0; i < 4; i++) {
      const c = p.locator(`${sel} [data-suggestions] .sg-chip`).first();
      if (await c.count() && await c.isVisible()) await c.click();
      else { await p.locator(`${sel} .sg-composer textarea:not([aria-hidden])`).fill('물은 얼마나 자주 줘야 하나요?'); await p.keyboard.press('Enter'); }
      await p.waitForFunction((s) => document.querySelector(`${s} .sg-composer__send`)?.dataset.kind === 'send', sel, { timeout: 20000 });
    }
    if (widest) { await p.getByRole('separator', { name: '대화 폭' }).focus(); await p.keyboard.press('End'); await settle(p, 300); }
    await p.locator(sel).getByRole('button', { name: '파일 첨부' }).click();
    await p.locator(`${sel} .sg-composer__ledge[data-sg-fit]`).waitFor();
  }
  /* scrolled up from the end, a little: messages pass behind the glow */
  await p.evaluate((s) => { const l = document.querySelector(`${s} .sg-messagelist`); l.scrollTop = Math.max(0, l.scrollHeight - l.clientHeight - 160); }, sel);
  await settle(p, 700);
  const g = await p.evaluate((s) => {
    const l = document.querySelector(`${s} .sg-messagelist`), r = l.getBoundingClientRect(), a = getComputedStyle(l, '::after');
    const vl = r.left + l.clientLeft, ol = l.querySelector('ol'), os = getComputedStyle(ol), o = ol.getBoundingClientRect();
    const left = vl + parseFloat(a.marginLeft), right = left + parseFloat(a.width), top = r.top + l.clientTop + l.clientHeight - parseFloat(a.blockSize);
    /* the clip's reach beside the box: inset(top right bottom left), negative outward */
    const clip = (a.clipPath.match(/-?[\d.]+px/g) ?? []).map(parseFloat), [ct, cr = ct, , cl = cr] = clip;
    const main = document.querySelector(`${s} .sg-composer-dock__main`).getBoundingClientRect();
    const reach = [left + cl, right - cr];
    const behind = [...l.querySelectorAll('.sg-message')].map((m) => m.getBoundingClientRect()).filter((m) => m.bottom > top - 40 && m.top < r.bottom);
    return { box: [left, top, right].map((x) => +x.toFixed(1)), col: [main.left, main.top, main.right].map((x) => +x.toFixed(1)), reach: reach.map((x) => +x.toFixed(1)),
      messages: [o.left + parseFloat(os.paddingLeft), o.right - parseFloat(os.paddingRight)].map((x) => +x.toFixed(1)), shadow: a.boxShadow,
      behind: behind.length, outside: behind.filter((m) => m.left < reach[0] - 0.5 || m.right > reach[1] + 0.5).length, fromEnd: Math.round(l.scrollHeight - l.clientHeight - l.scrollTop) };
  }, sel);
  const name = `${hash} ${width}${widest ? ' (widest)' : ''} ${dir}`;
  if (q.includes('rt=1')) {
    check(`${name} (reduced transparency): a solid band, no shadow, over the messages' column at both sides and every message behind it`,
      g.shadow === 'none' && g.box[0] <= g.messages[0] + 0.5 && g.box[2] >= g.messages[1] - 0.5 && near(g.box[1], g.col[1], 1) && g.behind > 0 && g.outside === 0 && g.fromEnd >= 100, JSON.stringify(g));
  } else {
    check(`${name}: the glow's box is the column (its sides, and its top: the card's ledge's)`, near(g.box[0], g.col[0], 1) && near(g.box[2], g.col[2], 1) && near(g.box[1], g.col[1], 1), JSON.stringify(g));
    check(`${name}: the glow reaches the messages' column at both sides, and every message behind it`,
      g.shadow !== 'none' && g.reach[0] <= g.messages[0] + 0.5 && g.reach[1] >= g.messages[1] - 0.5 && g.behind > 0 && g.outside === 0 && g.fromEnd >= 100, JSON.stringify(g));
  }
});
/* at 390 px, Jump to latest takes the place of the chips above the card: the two fades in turn, never both drawn
   (#302: they overlapped for 30–200 ms), when the reader leaves the end and when they come back. Held at chosen times
   (pw.SCRUB), not by frames */
/* page side: start the turn (`go`) and catch its fades as they are made. They start together, in the commit that
   swaps the two, so they are taken in that commit's DOM writes (a MutationObserver), before any frame: a runner that
   then draws nothing for longer than the chips' 140 ms fade (WebKit on a CI runner, #113) would otherwise drop it
   before the first frame read it. Each frame is looked at too, up to 1.5 s */
const CATCH = String(function catchTurn(root, scrub, go) {
  return new Promise((done) => {
    let ended = false;
    const t0 = performance.now();
    /* both sides' fades (the chips' and Jump's), taken as they start: `late` when they had run before they were
       caught (by a frame after a stall), as the times scrub holds them at then start from where each one was made,
       and a split start would not show; `missed` when one side never had one */
    const look = (last) => {
      if (ended) return;
      const a = root.querySelector('.sg-composer-dock__above'), j = root.querySelector('.sg-messagelist__jump-button');
      const fa = a ? a.getAnimations() : [], fj = j ? j.getAnimations() : [];
      if ((!fa.length || !fj.length) && !last) return;
      ended = true; mo.disconnect();
      if (!fa.length || !fj.length) { done({ missed: `fades: chips ${fa.length}, Jump ${fj.length}` }); return; }
      const anims = [...fa, ...fj], late = anims.some((x) => (x.currentTime ?? 0) > 1);
      done({ late, xs: scrub(anims, () => [+getComputedStyle(a).opacity, +getComputedStyle(j).opacity]) });
    };
    const mo = new MutationObserver(() => look(false));
    mo.observe(root, { attributes: true, childList: true, subtree: true });
    go();
    /* a change that writes nothing to the dock (a :focus-within one) is looked at after the press's own microtasks */
    Promise.resolve().then(() => Promise.resolve()).then(() => look(false));
    const tick = () => { look(performance.now() - t0 >= 1500); if (!ended) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    setTimeout(() => look(true), 3000);   /* no frames at all: the cap still holds */
  });
});
test('390 px: the chips and Jump to latest in turn', async ({ newPage }) => {
  /* with motion (the fades are what is read) */
  const p = await newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/conversation`);
  await p.evaluate(() => document.fonts.ready);
  const d = p.locator('[data-demo="composer-dock"]');
  await d.locator('.sg-composer-dock__above').waitFor();
  await d.scrollIntoViewIfNeeded();
  await settle(p, 400);
  /* once both have started (the button comes into the page, or starts to leave) */
  const turn = (away) => d.evaluate((root, [src, catchSrc, away]) => {
    const scrub = new Function(`return ${src}`)(), catchTurn = new Function(`return ${catchSrc}`)();
    const l = root.querySelector('.sg-messagelist');
    return catchTurn(root, scrub, () => { if (away) { l.scrollTop = Math.max(0, l.scrollTop - 400); l.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true })); } else l.scrollTop = l.scrollHeight; });
  }, [pw.SCRUB, CATCH, away]);
  for (const away of [true, false]) {
    const { xs = [], late, missed } = await turn(away);
    const both = xs.filter(([a, j]) => a > 0.05 && j > 0.05);
    const [from, to] = away ? [[1, 0], [0, 1]] : [[0, 1], [1, 0]];
    check(`390 px, ${away ? 'leaving the end' : 'back at the end'}: the chips and Jump to latest fade in turn, never both drawn`,
      !missed && !late && both.length === 0 && Math.abs(xs[0][0] - from[0]) < 0.1 && Math.abs(xs.at(-1)[0] - to[0]) < 0.1 && Math.abs(xs.at(-1)[1] - to[1]) < 0.1, missed ?? `${late ? 'caught late: ' : ''}${JSON.stringify(xs.filter((_, i) => i % 5 === 0))}`);
    await settle(p, 500);
  }
  /* Jump to latest showing above the column while a chip holds the focus; the focus leaves the chips: they fade out
     and Jump comes down into their place. It starts its entrance again there, waiting for them, so the two are never
     drawn together (sol, #302 review) */
  {
    await d.locator('.sg-composer-dock__above .sg-chip, .sg-composer-dock__above button').first().focus();
    await d.evaluate((root) => { const l = root.querySelector('.sg-messagelist'); l.scrollTop = Math.max(0, l.scrollTop - 400); l.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true })); });
    await settle(p, 600);
    const before = await d.evaluate((root) => { const a = root.querySelector('.sg-composer-dock__above'), j = root.querySelector('.sg-messagelist__jump-button'); return [+getComputedStyle(a).opacity, j ? +getComputedStyle(j).opacity : -1]; });
    const { xs = [], late, missed } = await d.evaluate((root, [src, catchSrc]) => {
      const scrub = new Function(`return ${src}`)(), catchTurn = new Function(`return ${catchSrc}`)();
      return catchTurn(root, scrub, () => root.ownerDocument.activeElement.blur());
    }, [pw.SCRUB, CATCH]);
    const both = xs.filter(([a, j]) => a > 0.05 && j > 0.05);
    check('390 px, Jump to latest above the column, the focus leaves the chips: they fade out first, then Jump fades in in their place, never both drawn',
      !missed && !late && before[0] > 0.95 && before[1] > 0.95 && both.length === 0 && xs[0][0] > 0.95 && xs.at(-1)[0] < 0.05 && xs.at(-1)[1] > 0.95, JSON.stringify({ before, missed, late, xs: xs.filter((_, i) => i % 5 === 0) }));
    await d.evaluate((root) => { const l = root.querySelector('.sg-messagelist'); l.scrollTop = l.scrollHeight; });
    await settle(p, 600);
  }
  /* the focus moved from a chip to Jump to latest while it shows above the column (Shift+Tab): Jump keeps its place,
     drawn, with the focus, for as long as it has it (sol, #302 review) */
  {
    await d.locator('.sg-composer-dock__above .sg-chip, .sg-composer-dock__above button').first().focus();
    await d.evaluate((root) => { const l = root.querySelector('.sg-messagelist'); l.scrollTop = Math.max(0, l.scrollTop - 400); l.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true })); });
    await settle(p, 600);
    const r = await d.evaluate((root) => new Promise((done) => {
      const j = root.querySelector('.sg-messagelist__jump-button'), top0 = j.getBoundingClientRect().top, seen = [];
      j.focus();
      const t0 = performance.now();
      const tick = () => {
        const st = getComputedStyle(j);
        seen.push([+(j.getBoundingClientRect().top - top0).toFixed(1), st.visibility, +(+st.opacity).toFixed(2), root.ownerDocument.activeElement === j]);
        /* 400 ms and six frames at least: a stalled runner may draw one frame in 400 ms (up to 5 s) */
        if ((performance.now() - t0 < 400 || seen.length < 6) && performance.now() - t0 < 5000) requestAnimationFrame(tick); else done(seen);
      };
      requestAnimationFrame(tick);
      setTimeout(() => done(seen), 5200);   /* no frames at all: the cap still holds (a second done is ignored) */
    }));
    check('390 px, the focus from a chip to Jump to latest above the column: it keeps its place, drawn, with the focus',
      r.length > 5 && r.every(([dy, vis, op, f]) => Math.abs(dy) <= 0.5 && vis === 'visible' && op > 0.95 && f), JSON.stringify(r.filter((_, i) => i % 4 === 0)));
    await d.evaluate((root) => { root.ownerDocument.activeElement.blur(); const l = root.querySelector('.sg-messagelist'); l.scrollTop = l.scrollHeight; });
    await settle(p, 600);
  }
  /* a quick reversal: back at the end while Jump to latest still waits to fade in. It is never drawn (it goes from
     where its fade had got to, nothing), and never pressed or reached by Tab while it waits */
  /* back at the end on a frame where it still waits: its wait (sg-ml-jump-wait, hidden) is running. Every frame it is
     there is read, before the reversal and after: drawn on any of them fails, on any try. A runner that stalls past
     the whole wait between two frames (WebKit on CI at one CPU) never shows it waiting: only then, the gap longer than
     the wait shown, it is tried again, up to three times */
  let flash;
  for (let tries = 0; tries < 3; tries++) {
    flash = await d.evaluate((root) => new Promise((done) => {
      const l = root.querySelector('.sg-messagelist'), seen = [];
      l.scrollTop = Math.max(0, l.scrollTop - 400); l.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, bubbles: true }));
      const waitMs = parseFloat(getComputedStyle(root).getPropertyValue('--sg-duration-fast')) || 150;
      let waited = null, back = false, missed = false, last = performance.now(), over = false;
      const t0 = last;
      const finish = (stalled) => {
        if (over) return; over = true;
        done({ most: Math.max(0, ...seen.filter(([v]) => v !== 'hidden').map(([, o]) => o)), waited, back, missed: missed || stalled, stalled, frames: seen.length, gone: !root.querySelector('.sg-messagelist__jump-button') });
      };
      /* no frames at all for a while (a stalled runner): end the try rather than wait for ever */
      setTimeout(() => finish(true), 3000);
      const tick = () => {
        if (over) return;
        const now = performance.now(), gap = now - last; last = now;
        const j = root.querySelector('.sg-messagelist__jump-button');
        if (j) {
          const st = getComputedStyle(j), wait = j.getAnimations().some((a) => a.animationName === 'sg-ml-jump-wait' && a.playState === 'running');
          seen.push([st.visibility, +(+st.opacity).toFixed(2)]);
          if (waited === null) { waited = wait ? 'hidden' : st.visibility; if (!wait && gap > waitMs) missed = true; }
          if (!back && wait) { l.scrollTop = l.scrollHeight; back = true; }
        }
        if (!missed && now - t0 < 700) requestAnimationFrame(tick);
        else finish(false);
      };
      requestAnimationFrame(tick);
    }));
    if (!flash.missed || flash.most > 0.05) break;
    await d.evaluate((root) => { const l = root.querySelector('.sg-messagelist'); l.scrollTop = l.scrollHeight; });
    await pw.until(p, (s) => !document.querySelector(`${s} .sg-messagelist__jump-button`), DEMO, { max: 2000 });
  }
  check('390 px, back at the end while Jump to latest waits: it is never drawn, hidden (not pressed, not a Tab stop) while it waits, and gone after', !flash.missed && flash.back && flash.most <= 0.05 && flash.waited === 'hidden' && flash.gone, JSON.stringify(flash));
});

/* ---------------------------------------------------------------- a notice kept (keepAbove, #375)
   scrolled up with Jump to latest showing, a send fails: the demo's danger Banner (live, role alert) takes the place
   above the card at once (visible on the next frame, in the accessibility tree), its Retry takes the pointer, the list
   and the focus stay where they are, Jump to latest goes 12 px above the whole column, clear of the notice; a press on
   Jump to latest through which the notice clears, or comes, still lands on the button (one press, one jump); cleared,
   the suggestion yields again; at 390 px and right to left; the Banner on an opaque surface in every theme */
const FAIL = { ko: '보내기 실패 재현', en: 'Simulate a failed send' }, RETRY = { ko: '다시 시도', en: 'Retry' };
const scrollUp = async (p) => {
  const listSel = `${DEMO} .sg-messagelist`;
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  need(await jumpShown(p, listSel), 'Jump to latest did not show');
  await settle(p, 400);
};
/* the kept notice and the button: the slot, the Banner, Jump to latest, the column, the list's position */
const KEPT = (DEMO) => {
  const d = document.querySelector(DEMO), root = d.querySelector('.sg-composer-dock'), above = root.querySelector('.sg-composer-dock__above');
  const banner = above?.querySelector('.sg-banner'), jump = root.querySelector('.sg-messagelist__jump-button'), list = root.querySelector('.sg-messagelist');
  const col = root.querySelector('.sg-composer-dock__float').getBoundingClientRect(), a = above?.getBoundingClientRect(), j = jump?.getBoundingClientRect();
  const retry = banner && [...banner.querySelectorAll('button')].find((b) => b.textContent.trim().length > 0);
  const rr = retry?.getBoundingClientRect(), hit = rr && document.elementFromPoint(rr.left + rr.width / 2, rr.top + rr.height / 2);
  return {
    kept: root.hasAttribute('data-sg-above-kept'), vis: above && getComputedStyle(above).visibility, op: above && Number(getComputedStyle(above).opacity),
    alert: !!above?.querySelector('[role="alert"]'), jumpShown: list.hasAttribute('data-jump') && !!j && getComputedStyle(jump).visibility === 'visible',
    jumpGap: j ? Math.round((col.top - j.bottom) * 10) / 10 : null, clear: j && a ? j.bottom <= a.top - 11 : null,
    centred: j ? Math.abs((j.left + j.right) / 2 - (col.left + col.right) / 2) <= 1 : null,
    retryHit: !!hit && !!retry?.contains(hit), retryPe: retry ? getComputedStyle(retry).pointerEvents : null,
    bannerBg: banner ? getComputedStyle(banner).backgroundColor : null, top: list.scrollTop,
  };
};
const kept = (p) => p.evaluate(`(${KEPT})(${JSON.stringify(DEMO)})`);
/* presses a button of the demo by its name as the hand would (the focus on it, then its click) and reads the dock as
   the first frame after it was drawn (read at the start of the one after: the column's measure lands before paint) */
const pressNow = (p, name) => p.evaluate(`new Promise((r) => {
  const b = [...document.querySelectorAll(${JSON.stringify(DEMO + ' button')})].find((x) => x.textContent.trim() === ${JSON.stringify(name)});
  b.focus(); b.click();
  requestAnimationFrame(() => requestAnimationFrame(() => r((${KEPT})(${JSON.stringify(DEMO)}))));
})`);
for (const [lang, width, dir] of [['ko', 1280, 'ltr'], ['en', 390, 'ltr'], ['ko', 390, 'rtl']]) test(`kept notice, ${lang}, ${width} px${dir === 'rtl' ? ', right to left' : ''}`, async ({ newPage }) => {
  const { p } = await open(newPage, width, `lang=${lang}`);
  const name = `kept notice, ${lang}, ${width} px${dir === 'rtl' ? ', right to left' : ''}`;
  await p.locator(`${DEMO} .sg-messagelist`).waitFor();
  if (dir === 'rtl') await p.evaluate((DEMO) => { document.querySelector(DEMO).dir = 'rtl'; }, DEMO);
  await scrollUp(p);
  const up = await kept(p);
  check(`${name}: scrolled up, the suggestion yields to Jump to latest`, up.jumpShown && up.vis === 'hidden' && !up.kept, JSON.stringify(up));
  /* the send fails: the focus is on the button pressed (outside the dock) and stays there */
  const at = await pressNow(p, FAIL[lang]);
  const focusOn = await p.evaluate(() => document.activeElement?.textContent?.trim());
  check(`${name}: on the first frame drawn the notice is shown (an alert in it), Jump to latest already 12 px above the column, clear of it, Retry live`, at.kept && at.vis === 'visible' && at.alert && Math.abs(at.jumpGap - 12) <= 1 && at.clear && at.retryHit && at.retryPe !== 'none', JSON.stringify(at));
  check(`${name}: the notice is in the accessibility tree`, (await p.locator(DEMO).getByRole('alert').count()) === 1 && /\S/.test(await p.locator(DEMO).getByRole('alert').ariaSnapshot()));
  check(`${name}: the list stays where it was, the focus where it was`, Math.abs(at.top - up.top) <= 1 && focusOn === FAIL[lang], JSON.stringify({ before: up.top, after: at.top, focusOn }));
  await settle(p, 300);
  const rest = await kept(p);
  check(`${name}: Jump to latest 12 px above the whole column, centred, clear of the notice`, rest.jumpShown && Math.abs(rest.jumpGap - 12) <= 1 && rest.centred && rest.clear, JSON.stringify(rest));
  check(`${name}: Retry takes the pointer at its centre`, rest.op === 1 && rest.retryHit && rest.retryPe !== 'none', JSON.stringify(rest));
  check(`${name}: the Banner over the messages is on an opaque surface`, /^rgb\(/.test(rest.bannerBg) || /^rgba\(.*, 1\)$/.test(rest.bannerBg), rest.bannerBg);
  if (width === 1280) {
    /* a press on Jump to latest through which the notice clears: the button holds its place, the click lands */
    let hit = await atJump(p, DEMO);
    await p.mouse.move(hit.x, hit.y); await p.mouse.down();
    await p.evaluate(([DEMO, t]) => [...document.querySelectorAll(`${DEMO} button`)].find((b) => b.textContent.trim() === t).click(), [DEMO, RETRY[lang]]);
    await p.waitForTimeout(150);   // fixed: read while the press is still held
    const mid = await atJump(p, DEMO);
    await p.mouse.up(); await settle(p, 500);
    let end = await measure(p, DEMO);
    check(`${name}: the notice clears during a press on Jump to latest: the button holds its place and the press jumps`, mid.top && Math.abs(mid.y - hit.y) <= 1 && end.atEnd <= 1 && !end.jump, JSON.stringify({ hit, mid, atEnd: end.atEnd }));
    /* the other way: a press on the button in the suggestion's place, through which a send fails */
    await scrollUp(p);
    hit = await atJump(p, DEMO);
    await p.mouse.move(hit.x, hit.y); await p.mouse.down();
    await p.evaluate(([DEMO, t]) => [...document.querySelectorAll(`${DEMO} button`)].find((b) => b.textContent.trim() === t).click(), [DEMO, FAIL[lang]]);
    await p.waitForTimeout(150);   // fixed: read while the press is still held
    const mid2 = await atJump(p, DEMO);
    await p.mouse.up();
    /* the press mark is let go in a timer after the click: the notice fades in once it has */
    await pw.until(p, (D) => { const d = document.querySelector(D); return !d.matches('[data-sg-above-yield]') && !d.querySelector('[data-sg-above-yield]'); }, DEMO, { max: 2000 });
    await settle(p, 500);
    end = await measure(p, DEMO);
    const shown = await kept(p);
    check(`${name}: a send fails during a press on Jump to latest: the button holds its place, the press jumps, the notice shows`, mid2.top && Math.abs(mid2.y - hit.y) <= 1 && end.atEnd <= 1 && shown.vis === 'visible' && shown.op === 1, JSON.stringify({ hit, mid2, atEnd: end.atEnd, shown: [shown.vis, shown.op] }));
  }
  /* the keyboard on Jump to latest (from the list) while the notice is kept, and the notice cleared then: the button
     keeps its place and the focus, drawn; the focus moved on, the suggestion yields as before */
  if (width === 1280) {
    if (!(await kept(p)).kept) { await scrollUp(p); await pressNow(p, FAIL[lang]); await settle(p, 300); }
    if (!(await kept(p)).jumpShown) await scrollUp(p);
    const before = await kept(p);
    await p.evaluate((DEMO) => { document.querySelector(`${DEMO} .sg-messagelist`).focus(); document.querySelector(`${DEMO} .sg-messagelist__jump-button`).focus(); }, DEMO);
    /* cleared as an app would clear it on its own (the send went through), the focus left where it is: the demo's Retry,
       its move to the field stopped for this click */
    await p.evaluate(([DEMO, t]) => {
      const ta = document.querySelector(`${DEMO} .sg-composer textarea`);
      ta.focus = () => {};
      [...document.querySelectorAll(`${DEMO} button`)].find((b) => b.textContent.trim() === t).click();
      delete ta.focus;
    }, [DEMO, RETRY[lang]]);
    await settleLate(p);   /* a late focus scroll or hide of the focused button is watched for */
    const kb = await p.evaluate((DEMO) => { const j = document.querySelector(`${DEMO} .sg-messagelist__jump-button`); return { focused: document.activeElement === j, vis: j && getComputedStyle(j).visibility, top: j && Math.round(j.getBoundingClientRect().top) }; }, DEMO);
    const now = await kept(p);
    check(`${name}: Jump to latest focused, the notice cleared: it keeps the focus, drawn, where it was`, before.kept && !now.kept && kb.focused && kb.vis === 'visible' && Math.abs(now.jumpGap - before.jumpGap) <= 1, JSON.stringify({ before: before.jumpGap, now: now.jumpGap, kb }));
    await p.evaluate((DEMO) => document.querySelector(`${DEMO} .sg-messagelist`).focus(), DEMO);
    await settle(p, 500);
    const off = await kept(p);
    check(`${name}: the focus moved on: the suggestion yields to Jump to latest`, off.vis === 'hidden' && off.jumpShown && off.jumpGap < 0, JSON.stringify(off));
  }
  /* cleared by Retry (shown again first if an earlier step cleared it): the focus goes on to the composer's field */
  if (!(await kept(p)).kept) { await pressNow(p, FAIL[lang]); await settle(p, 300); }
  await p.locator(DEMO).getByRole('button', { name: RETRY[lang] }).click();
  await settle(p, 100);
  const cleared = await p.evaluate((DEMO) => document.activeElement === document.querySelector(`${DEMO} .sg-composer textarea`), DEMO);
  check(`${name}: Retry clears the notice, the focus going on to the composer's field`, !(await kept(p)).kept && cleared, JSON.stringify({ cleared }));
  await scrollUp(p);
  const after = await kept(p);
  check(`${name}: cleared, the suggestion yields to Jump to latest again`, !after.kept && after.vis === 'hidden' && after.jumpShown && after.jumpGap < 0, JSON.stringify(after));   /* back in the suggestion's place, inside the column */
});
/* every theme and reduced transparency: the Banner's surface is opaque; and with motion on, shown on the next frame */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1', 'mode=dark&rt=1']) test(`kept notice, ${q}`, async ({ newPage }) => {
  const { p } = await open(newPage, 1280, `lang=en&${q}`, 'conversation', PAINT);
  await scrollUp(p);
  await p.locator(DEMO).getByRole('button', { name: FAIL.en }).click();
  await settle(p, 300);
  const at = await kept(p);
  check(`kept notice, ${q}: the Banner over the messages is on an opaque surface`, at.vis === 'visible' && (/^rgb\(/.test(at.bannerBg) || /^rgba\(.*, 1\)$/.test(at.bannerBg)), at.bannerBg);
});
test('kept notice, motion on', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=0&lang=en')}#/conversation`);
  await p.evaluate(() => document.fonts.ready);
  await scrollUp(p);
  const first = await p.evaluate(([DEMO, t]) => new Promise((r) => {
    [...document.querySelectorAll(`${DEMO} button`)].find((b) => b.textContent.trim() === t).click();
    requestAnimationFrame(() => { const a = document.querySelector(`${DEMO} .sg-composer-dock__above`), cs = getComputedStyle(a); r([cs.visibility, cs.transitionProperty, cs.transitionDelay, cs.transitionDuration]); });
  }), [DEMO, FAIL.en]);
  /* the frames a runner draws vary, so the fade is read from what is declared: opacity only, at once, over a time */
  check('kept notice, motion on: visible from the next frame (no delayed visibility), fading in', first[0] === 'visible' && first[1] === 'opacity' && /^0s$/.test(first[2]) && parseFloat(first[3]) > 0, JSON.stringify(first));
});
/* content above put in during a press on Jump to latest (an app whose `above` is empty until an alert comes): the
   button stays drawn and in its place through the press (its entrance's wait does not start again), the press jumps.
   The demo always has content above, so its slot is taken out of the page while the list is scrolled up and put back
   during the press, as React would put it in */
test('kept notice: content above put in during a press on Jump to latest', async ({ newPage }) => {
  /* motion on (open() asks for reduced motion): the entrance's wait is what would hide it */
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=0&lang=en')}#/conversation`);
  await p.evaluate(() => document.fonts.ready);
  await scrollUp(p);
  await p.evaluate((DEMO) => { const a = document.querySelector(`${DEMO} .sg-composer-dock__above`); window.__slot = [a, a.parentElement, a.nextElementSibling]; a.remove(); }, DEMO);
  await settle(p, 500);
  const hit = await atJump(p, DEMO);
  await p.mouse.move(hit.x, hit.y); await p.mouse.down();
  const through = await p.evaluate((DEMO) => new Promise((r) => {
    const [a, parent, next] = window.__slot; parent.insertBefore(a, next);   /* in the same task as the reads below */
    const j = document.querySelector(`${DEMO} .sg-messagelist__jump-button`), out = [];
    const f = () => { const b = j.getBoundingClientRect(); out.push([getComputedStyle(j).visibility, Math.round((b.top + b.bottom) / 2)]); if (out.length < 12) requestAnimationFrame(f); else r(out); };
    requestAnimationFrame(f);
  }), DEMO);
  await p.mouse.up(); await settle(p, 500);
  const end = await measure(p, DEMO);
  check('kept notice: content above put in during a press on Jump to latest: the button stays drawn and in place, the press jumps', through.every(([v, y]) => v === 'visible' && Math.abs(y - hit.y) <= 1) && end.atEnd <= 1, JSON.stringify({ hit: hit.y, through, atEnd: end.atEnd }));   /* each frame's centre where the press began */
});
/* a short dock at 390 px, both sides of the place where Jump to latest no longer fits above the kept alert (the
   column grows by the wrapped Banner): with room, focused, it moves up and keeps the focus; without, it hides and its
   focus goes to the list (MessageList's own fallback), and once the alert is cleared it fits and shows again */
for (const h of [340, 260]) test(`kept notice, 390 px, a ${h} px dock`, async ({ newPage }) => {
  const { p } = await open(newPage, 390, 'lang=ko');
  await p.locator(`${DEMO} .sg-messagelist`).waitFor();
  await p.evaluate(([DEMO, h]) => { document.querySelector(`${DEMO} .docs-dock`).style.height = `${h}px`; }, [DEMO, h]);
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await p.evaluate((DEMO) => { document.querySelector(`${DEMO} .sg-messagelist`).scrollTop = 0; }, DEMO);
  await jumpShown(p, `${DEMO} .sg-messagelist`);
  await settle(p, 300);
  await p.evaluate((DEMO) => document.querySelector(`${DEMO} .sg-messagelist__jump-button`).focus(), DEMO);
  const st = () => p.evaluate((DEMO) => {
    const d = document.querySelector(DEMO), l = d.querySelector('.sg-messagelist'), j = d.querySelector('.sg-messagelist__jump-button');
    const lv = l.getBoundingClientRect(), jb = j?.getBoundingClientRect();
    return { jump: l.hasAttribute('data-jump'), vis: j && getComputedStyle(j).visibility, focus: document.activeElement === j ? 'jump' : document.activeElement === l ? 'list' : document.activeElement?.tagName, inView: !!jb && jb.top >= lv.top + 4 - 0.5 };
  }, DEMO);
  /* the room is judged by an IntersectionObserver, whose answer commits a render later: polled for, up to 2 s */
  const stWhen = async (want) => { const t0 = Date.now(); let v; do { v = await st(); if (want(v)) break; await p.waitForTimeout(50); /* poll */ } while (Date.now() - t0 < 2000); await settle(p); return st(); };
  const before = await st();
  await p.evaluate(([DEMO, t]) => [...document.querySelectorAll(`${DEMO} button`)].find((b) => b.textContent.trim() === t).click(), [DEMO, FAIL.ko]);
  const failedSt = await stWhen((v) => (h === 340 ? v.jump && v.vis === 'visible' && v.focus === 'jump' && v.inView : !v.jump && v.vis === 'hidden' && v.focus === 'list'));
  if (h === 340) check(`kept notice, 390 px, a ${h} px dock: Jump to latest fits above the alert, keeps the focus, in view`, before.focus === 'jump' && failedSt.jump && failedSt.vis === 'visible' && failedSt.focus === 'jump' && failedSt.inView, JSON.stringify({ before, failedSt }));
  else check(`kept notice, 390 px, a ${h} px dock: Jump to latest no longer fits above the alert: hidden, its focus on the list`, before.focus === 'jump' && before.jump && !failedSt.jump && failedSt.vis === 'hidden' && failedSt.focus === 'list', JSON.stringify({ before, failedSt }));
  await p.evaluate(([DEMO, t]) => [...document.querySelectorAll(`${DEMO} button`)].find((b) => b.textContent.trim() === t).click(), [DEMO, RETRY.ko]);
  const back = await stWhen((v) => v.jump && v.vis === 'visible' && v.inView);
  check(`kept notice, 390 px, a ${h} px dock: the alert cleared, Jump to latest fits and shows again`, back.jump && back.vis === 'visible' && back.inView, JSON.stringify(back));
});
