// ComposerDock (#16) on the docs "Conversation" page ("대화", the floating composer's demo: bottomInset 16, maxWidth
// 560, a suggestion above the card and a notice under it) and the conversation example with ?layout=float: the floating
// column is 16 px over the area's bottom, centred, as wide as min(560 px, the area less 12 px each side), at 1280 px
// and at 390 px with no page scroll; the room the list keeps at its end (--sg-messagelist-end-inset, the list's end
// padding) is the column's height and the 16 px, and at the end the last message clears the column; writing six lines
// grows the card and the list stays at its end after each; scrolled up, the suggestion hides (no pointer, out of the
// Tab order) and Jump to latest sits 12 px above the card, the pointer meets it at its centre, focusing it by the
// keyboard does not move the list (WebKit scrolls a focused button into view), and pressing it brings both back; with the focus in the
// suggestion it stays, and Jump to latest goes above the whole column; focus scrolled into view keeps clear of the
// column and its fade (the scroll padding); right to left the column stays centred and the card's row mirrors; the
// conversation example's floating layout keeps the end clear and shows its follow-up chips above the card; a list
// outside a dock (the message list's own demo) keeps its 8 px end padding and no scroll padding, as before.
// usage: node tests/e2e/composer-dock.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, controls, css
// components: ComposerDock, MessageList, Composer   (for `pnpm e2e:affected`: exports this suite finds by role or text)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const near = (a, c, tol = 1) => Math.abs(a - c) <= tol;
const errs = [];

const open = async (width = 1280, q = '', hash = 'conversation') => {
  const ctx = await b.newContext({ viewport: { width, height: 900 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && (m.location()?.url ?? '').includes('localhost')) errs.push(m.text()); });
  await p.goto(`${pw.ORIGIN}/?rm=1&${q}#/${hash}`);
  await p.evaluate(() => document.fonts.ready);
  return { p, ctx };
};
/* the dock in `sel`, measured: its box, the column's, the card's, the room kept and the list's end */
const measure = (p, sel) => p.evaluate((sel) => {
  const root = document.querySelector(`${sel} .sg-composer-dock`), r = (el) => el && el.getBoundingClientRect();
  const col = root.querySelector('.sg-composer-dock__float'), card = root.querySelector('.sg-composer');
  const list = root.querySelector('.sg-messagelist'), ol = list?.querySelector('ol'), rows = list ? [...list.querySelectorAll('.sg-messagelist__row')] : [];
  const above = root.querySelector('.sg-composer-dock__above'), jump = root.querySelector('.sg-messagelist__jump-button');
  const cs = getComputedStyle(root), la = list && getComputedStyle(list);
  const box = (x) => x && { top: x.top, bottom: x.bottom, left: x.left, right: x.right, width: x.width, height: x.height };
  return {
    root: box(r(root)), col: box(r(col)), card: box(r(card)), list: box(r(list)), last: box(r(rows.at(-1))),
    inset: parseFloat(cs.getPropertyValue('--sg-messagelist-end-inset')), pad: ol ? parseFloat(getComputedStyle(ol).paddingBlockEnd) : NaN,
    scrollPad: la ? parseFloat(la.scrollPaddingBlockEnd) : NaN, atEnd: list ? list.scrollHeight - list.clientHeight - list.scrollTop : NaN,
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
{
  const { p, ctx } = await open(1280, 'lang=ko');
  await p.locator(`${DEMO} .sg-composer`).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await p.waitForTimeout(200);
  const m = await measure(p, DEMO);
  ok('1280: the column 16 px over the area\'s bottom (bottomInset)', near(m.root.bottom - m.col.bottom, 16, 0.5), JSON.stringify([m.root.bottom, m.col.bottom]));
  ok('1280: the column min(560, area − 24) wide (maxWidth), centred', near(m.col.width, Math.min(560, m.root.width - 24), 0.5) && near(m.col.left - m.root.left, m.root.right - m.col.right, 0.5), JSON.stringify([m.col, m.root.width]));
  ok('1280: the room at the list\'s end is the column and the inset; the list pads its end by it and 8 px', near(m.inset, m.col.height + 16, 1) && near(m.pad, m.inset + 8, 0.5), JSON.stringify([m.inset, m.col.height, m.pad]));
  ok('1280: the list fills the area behind the column', near(m.list.bottom, m.root.bottom, 0.5) && near(m.list.top, m.root.top, 0.5), JSON.stringify([m.list, m.root]));
  ok('1280: at the end, the last message clears the column', m.atEnd <= 1 && m.last.bottom <= m.col.top + 0.5, JSON.stringify({ atEnd: m.atEnd, last: m.last.bottom, col: m.col.top }));
  ok('1280: focus scrolled into view keeps clear of the column and its fade (scroll padding: the room and 28 px)', near(m.scrollPad, m.inset + 28, 0.5), JSON.stringify([m.scrollPad, m.inset]));

  /* the card grows a line at a time: the room follows and the list stays at its end */
  const field = p.locator(`${DEMO} textarea:not([aria-hidden])`);
  await field.click();
  await p.keyboard.type('줄');
  const grew = [];
  for (let i = 0; i < 6; i++) {
    await p.keyboard.press('Shift+Enter');
    await p.keyboard.type(`줄 ${i + 2}`);
    /* the room follows the column through a ResizeObserver: on a slow runner that lands after a fixed short wait, so
       wait (up to 2 s) until the room is the column and the inset, then read */
    await p.waitForFunction((sel) => {
      const root = document.querySelector(sel)?.querySelector('.sg-composer-dock'), col = root?.querySelector('.sg-composer-dock__float');
      if (!root || !col) return false;
      const inset = parseFloat(getComputedStyle(root).getPropertyValue('--sg-messagelist-end-inset'));
      return Math.abs(inset - (col.getBoundingClientRect().height + 16)) <= 1;
    }, DEMO, { timeout: 2000 }).catch(() => {});
    const k = await measure(p, DEMO);
    grew.push({ h: Math.round(k.col.height), inset: Math.round(k.inset), atEnd: Math.round(k.atEnd), clear: Math.round(k.col.top - k.last.bottom) });
  }
  ok('the card grows six lines: the room is the column and the inset each time, the list at its end, the last message clear',
    grew.at(-1).h > grew[0].h + 60 && grew.every((g) => near(g.inset, g.h + 16, 1) && g.atEnd <= 1 && g.clear >= 0), JSON.stringify(grew));
  await field.fill('');
  await p.waitForTimeout(100);

  /* scrolled up: the suggestion hides, Jump to latest 12 px above the card */
  const listSel = `${DEMO} .sg-messagelist`;
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  await p.waitForFunction((s) => document.querySelector(s)?.hasAttribute('data-jump'), listSel, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  const up = await measure(p, DEMO);
  ok('scrolled up: Jump to latest shows, 12 px above the card (the suggestion\'s place)', !!up.jump && near(up.card.top - up.jump.bottom, 12, 1), JSON.stringify({ jump: up.jump, card: up.card?.top }));
  ok('scrolled up: the suggestion is hidden, takes no pointer and leaves the Tab order', up.above.vis === 'hidden' && up.above.op === 0 && up.above.pe === 'none', JSON.stringify(up.above));
  ok('scrolled up: the room at the end stays (the suggestion\'s room kept)', near(up.inset, m.inset, 1), JSON.stringify([up.inset, m.inset]));
  /* the keyboard on it: the list stays where it is (WebKit scrolls a focused button into view, here by the end padding) */
  const before = await p.evaluate((s) => document.querySelector(`${s} .sg-messagelist`).scrollTop, `${DEMO}`);
  await p.evaluate((s) => document.querySelector(`${s} .sg-messagelist__jump-button`).focus(), DEMO);
  await p.waitForTimeout(300);
  const focused = await p.evaluate((s) => ({ top: document.querySelector(`${s} .sg-messagelist`).scrollTop, on: document.activeElement?.classList.contains('sg-messagelist__jump-button') }), DEMO);
  ok('Jump to latest focused by the keyboard: the list does not move, the button keeps the focus', near(focused.top, before, 1) && focused.on, JSON.stringify({ before, ...focused }));
  const hit = await atJump(p, DEMO);
  ok('scrolled up: the pointer meets Jump to latest at its centre', hit.top, JSON.stringify(hit));
  await p.mouse.click(hit.x, hit.y);
  await p.waitForTimeout(400);
  const back = await measure(p, DEMO);
  ok('Jump to latest: back at the end, the suggestion shown again', back.atEnd <= 1 && !back.jump && back.above.vis === 'visible' && back.above.op === 1, JSON.stringify({ atEnd: back.atEnd, above: back.above }));

  /* the focus in the suggestion keeps it; Jump to latest goes above the whole column */
  await p.locator(`${DEMO} .sg-composer-dock__above .sg-chip`).focus();
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  await p.waitForFunction((s) => document.querySelector(s)?.hasAttribute('data-jump'), listSel, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  const kept = await measure(p, DEMO);
  ok('the focus in the suggestion: it stays, and Jump to latest sits 12 px above the whole column', kept.above.vis === 'visible' && !!kept.jump && near(kept.col.top - kept.jump.bottom, 12, 1), JSON.stringify({ above: kept.above, jump: kept.jump, col: kept.col.top }));
  /* pressing Jump to latest takes the focus from the suggestion: the button stays under the pointer until its click */
  const at = await atJump(p, DEMO);
  ok('held: the pointer meets Jump to latest at its centre', at.top, JSON.stringify(at));
  await p.mouse.move(at.x, at.y);
  await p.mouse.down();
  await p.waitForTimeout(150);
  const pressed = await measure(p, DEMO);
  const focusLeft = await p.evaluate((s) => !document.querySelector(`${s} .sg-composer-dock__above`).contains(document.activeElement), DEMO);
  await p.mouse.up();
  await p.waitForTimeout(400);
  const done = await measure(p, DEMO);
  ok('pressing Jump to latest from there: it does not move under the pointer, and the click takes the list to its end',
    focusLeft && !!pressed.jump && near(pressed.jump.top, kept.jump.top, 1) && done.atEnd <= 1 && !done.jump && done.above.vis === 'visible',
    JSON.stringify({ focusLeft, pressed: pressed.jump, kept: kept.jump, atEnd: done.atEnd, above: done.above }));

  /* the real keyboard: Shift+Tab from the composer's field reaches Jump to latest without moving the list, and on
     to the last answer's copy button, brought in clear of the floating column (and of Jump to latest, if it is still
     shown); then a locator click on Jump to latest near the end (Playwright scrolls it into view first) still lands */
  const BACK = engine === 'webkit' ? 'Alt+Shift+Tab' : 'Shift+Tab';
  await p.locator(listSel).hover({ position: { x: 40, y: 40 } });
  await p.mouse.wheel(0, -300);
  await p.waitForFunction((s) => document.querySelector(s)?.hasAttribute('data-jump'), listSel, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  await p.locator(`${DEMO} textarea:not([aria-hidden])`).click();
  const t0 = await p.evaluate((s) => document.querySelector(s).scrollTop, listSel);
  await p.keyboard.press(BACK);
  await p.waitForTimeout(300);
  const onJump = await p.evaluate((s) => ({ top: document.querySelector(s).scrollTop, on: document.activeElement?.classList.contains('sg-messagelist__jump-button') }), listSel);
  ok('keyboard: Shift+Tab from the field reaches Jump to latest, the list where it was', onJump.on && near(onJump.top, t0, 1), JSON.stringify({ t0, ...onJump }));
  await p.keyboard.press(BACK);
  await p.waitForTimeout(300);
  const act = await p.evaluate((s) => {
    const a = document.activeElement, r = a.getBoundingClientRect(), col = document.querySelector(`${s} .sg-composer-dock__float`).getBoundingClientRect();
    const j = document.querySelector(`${s} .sg-messagelist__jump-button:not([aria-hidden])`)?.getBoundingClientRect();
    const v = document.querySelector(`${s} .sg-messagelist`).getBoundingClientRect();
    return { copy: !!a.closest('.sg-message__actions'), bottom: r.bottom, top: r.top, col: col.top, jump: j ? j.top : null, view: v.top };
  }, DEMO);
  ok('keyboard: on to the last answer\'s copy button, in view and clear of the column and of Jump to latest',
    act.copy && act.top >= act.view && act.bottom + 2 <= act.col && (act.jump === null || act.bottom + 2 <= act.jump), JSON.stringify(act));
  /* 60 px from the end of the messages (past the 24 px that follows again; the room kept for the button aside) */
  await p.evaluate((s) => { const l = document.querySelector(s); l.scrollTop = l.scrollHeight - l.clientHeight - 60; }, listSel);
  await p.waitForFunction((s) => document.querySelector(s)?.hasAttribute('data-jump'), listSel, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  const t1 = await p.evaluate((s) => { const l = document.querySelector(s), c = l.querySelector('.sg-messagelist__clear')?.offsetHeight ?? 0; return { top: l.scrollTop, dist: l.scrollHeight - c - l.clientHeight - l.scrollTop, jump: l.hasAttribute('data-jump') }; }, listSel);
  ok('near the end: Jump to latest shows, the list 24-60 px from the end of the messages', t1.jump && t1.dist > 24 && t1.dist <= 61, JSON.stringify(t1));
  let clicked = true;
  await p.locator(`${DEMO} .sg-messagelist__jump-button`).click({ timeout: 3000 }).catch(() => { clicked = false; });
  await p.waitForTimeout(400);
  const end = await measure(p, DEMO);
  ok('near the end, a locator click on Jump to latest lands (its scroll into view leaves the list): at the end', clicked && end.atEnd <= 1 && !end.jump, JSON.stringify({ t1, clicked, atEnd: end.atEnd }));

  /* Page Down from the scroller with Jump to latest shown: what was at the bottom of the readable part (just above Jump
     to latest's room) is still in view after the step, above the button: nothing skipped under it */
  await p.evaluate((s) => { const l = document.querySelector(s); l.scrollTop = 0; }, listSel);
  await p.waitForFunction((s) => document.querySelector(s)?.hasAttribute('data-jump'), listSel, { timeout: 3000 }).catch(() => {});
  await p.waitForTimeout(400);
  const pg0 = await p.evaluate((s) => {
    const l = document.querySelector(s), v = l.getBoundingClientRect(), j = l.querySelector('.sg-messagelist__jump-button').getBoundingClientRect();
    l.focus({ preventScroll: true });
    /* the readable part's last pixel, in the content: just above the button and its 12 px */
    return { top: l.scrollTop, at: l.scrollTop + (j.top - 12 - 1 - v.top), view: v.top };
  }, listSel);
  await p.keyboard.press('PageDown');
  await p.waitForTimeout(900);
  const pg1 = await p.evaluate((s) => {
    const l = document.querySelector(s), v = l.getBoundingClientRect();
    const j = l.querySelector('.sg-messagelist__jump-button:not([aria-hidden])')?.getBoundingClientRect();
    return { top: l.scrollTop, view: v.top, jump: j ? j.top : null };
  }, listSel);
  const y = pg0.at - pg1.top + pg1.view;
  ok('Page Down with Jump to latest shown: it pages, and the readable part\'s last line is still in view above the button',
    pg1.top > pg0.top + 40 && y >= pg1.view && y < (pg1.jump ?? Infinity), JSON.stringify({ pg0, pg1, y }));

  /* a list outside a dock keeps today's end: 8 px, no scroll padding */
  const plain = await p.evaluate(() => {
    const l = [...document.querySelectorAll('.sg-messagelist')].find((x) => !x.closest('.sg-composer-dock'));
    return l && { pad: getComputedStyle(l.querySelector('ol')).paddingBlockEnd, sp: getComputedStyle(l).scrollPaddingBlockEnd, inset: getComputedStyle(l).getPropertyValue('--sg-messagelist-end-inset').trim() };
  });
  ok('a list outside a dock: its end as before (8 px, scroll padding 0, the inset 0)', plain && plain.pad === '8px' && (plain.sp === '0px' || plain.sp === 'auto') && plain.inset === '0px', JSON.stringify(plain));
  await ctx.close();
}

/* ---------------------------------------------------------------- 390 px, and right to left */
{
  const { p, ctx } = await open(390, 'lang=ko');
  await p.locator(`${DEMO} .sg-composer`).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await p.waitForTimeout(200);
  const m = await measure(p, DEMO);
  ok('390: the column 12 px inside each side, 16 px over the bottom; no page scroll', near(m.col.left - m.root.left, 12, 0.5) && near(m.root.right - m.col.right, 12, 0.5) && near(m.root.bottom - m.col.bottom, 16, 0.5) && m.pageW <= m.vw, JSON.stringify({ col: m.col, root: m.root, pageW: m.pageW, vw: m.vw }));
  ok('390: at the end the last message clears the column', m.atEnd <= 1 && m.last.bottom <= m.col.top + 0.5, JSON.stringify({ atEnd: m.atEnd, last: m.last.bottom, col: m.col.top }));
  await p.evaluate((s) => document.querySelector(s).setAttribute('dir', 'rtl'), DEMO);
  await p.waitForTimeout(150);
  const r = await measure(p, DEMO);
  const send = await p.evaluate((s) => { const c = document.querySelector(`${s} .sg-composer`).getBoundingClientRect(), b = document.querySelector(`${s} .sg-composer__send`).getBoundingClientRect(); return { left: b.left - c.left, right: c.right - b.right }; }, DEMO);
  ok('right to left: the column stays centred, the send button at the inline end (the left)', near(r.col.left - r.root.left, r.root.right - r.col.right, 0.5) && send.left < send.right, JSON.stringify({ col: r.col, send }));
  await ctx.close();
}

/* ---------------------------------------------------------------- the conversation example, floating
   Two turns: the follow-up chips go as the second is sent (the column shrinks while a message is added) and come
   back as its answer ends, and the list stays at its end through both (a 390 px column wraps the chips) */
for (const width of [1280, 390]) {
  const { p, ctx } = await open(width, 'lang=ko&layout=float', 'conversation-example');
  const ex = '[data-demo="conversation-example"]';
  await p.locator(`${ex} .sg-composer-dock`).waitFor();
  await p.locator(`${ex} [data-suggestions] .sg-chip`).first().click();
  await p.locator(`${ex} [data-suggestions="next"]`).waitFor({ timeout: 20000 });
  await p.waitForTimeout(300);
  const m = await measure(p, ex);
  const where = await p.evaluate((s) => !!document.querySelector(`${s} .sg-composer-dock__above [data-suggestions="next"]`)
    && !!document.querySelector(`${s} .sg-composer-dock__below`), ex);
  ok(`${width}: the example, floating: the follow-up chips above the card, the notice under it`, where);
  ok(`${width}: the example, floating: at the end the answer clears the column; the room is the column and 12 px`,
    m.atEnd <= 1 && m.last.bottom <= m.col.top + 0.5 && near(m.inset, m.col.height + 12, 1),
    JSON.stringify({ atEnd: m.atEnd, last: m.last?.bottom, col: m.col, inset: m.inset }));
  const rows = () => p.locator(`${ex} .sg-messagelist__row`).count();
  const before = await rows();
  await p.locator(`${ex} [data-suggestions="next"] .sg-chip`).first().click();
  /* sent: the chips go (the column shrinks as the message is added), the list still at its end */
  await p.locator(`${ex} [data-suggestions="next"]`).waitFor({ state: 'detached', timeout: 5000 });
  /* as soon as the person's message is in (the answer comes 500 ms later) */
  await p.waitForFunction(([s, n]) => document.querySelectorAll(`${s} .sg-messagelist__row`).length >= n + 1, [ex, before], { timeout: 10000 });
  const mid = await measure(p, ex);
  ok(`${width}: the example, the second message sent: the chips gone, the list at its end (no Jump to latest)`,
    !mid.jump && mid.atEnd <= 1 && !mid.above, JSON.stringify({ jump: mid.jump, atEnd: mid.atEnd, above: mid.above }));
  /* answered: the chips back, the list still at its end, now scrolling (its content taller than its view) */
  await p.locator(`${ex} [data-suggestions="next"]`).waitFor({ state: 'visible', timeout: 30000 });
  await p.waitForTimeout(300);
  const m2 = await measure(p, ex);
  const over = await p.evaluate((s) => { const l = document.querySelector(`${s} .sg-messagelist`); return l.scrollHeight > l.clientHeight + 20; }, ex);
  ok(`${width}: the example, a second turn: still at its end (no Jump to latest), the chips back, the answer clear`,
    over && !m2.jump && m2.atEnd <= 1 && m2.above?.vis === 'visible' && m2.last.bottom <= m2.col.top + 0.5,
    JSON.stringify({ over, jump: m2.jump, atEnd: m2.atEnd, above: m2.above, last: m2.last?.bottom, col: m2.col?.top }));
  await ctx.close();
}

ok('no page errors', errs.length === 0, errs.join(' | '));
await b.close();
process.exit(failed ? 1 : 0);
