// Toasts keep clear of the top modal panel's handles (#469): a drawer's header and resize grip, a sheet's grabber and
// header. At phone width, the stack stays on its edge and moves inward just past what it would cover, 8 px clear, and
// back once nothing is there; the handle under it can then be pressed; a stack of toasts moves as one; a drawer being
// resized by its grip holds the stack where it was until it is let go, and one closed mid-resize leaves no hold
// behind; a sheet on a short screen is cleared the same way; toasts at the bottom edge move up the same way; a media
// viewer's Close, count and actions are cleared too, and stay so while a tap has hidden them (#620).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/toast-clear.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/toast-clear -g 'sheet' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did: the
//   docs' default motion, Korean)
// covers: overlays, feedback, layout
// components: Toaster, Drawer, Sheet, MediaViewer   (for `pnpm e2e:affected`: exports this suite finds by role or text)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own; the checks are the suite's own lines, with the same names. Each test names its language, as the
// suite did, whatever E2E_LANG says. Fixed waits replaced: after opening the page (900 ms), until the overlays page's
// demos are there and the page is still; after a toast, a drawer or a sheet opens or closes, a key or a press on the
// grip, a resize and a let-go (600, 900, 300 and 700 ms), until the page is still (pw.quiet: no animation, write or
// scroll for two frames, 3 s at most), which waits out the panel's entry and exit and the stack's move. Kept: 30 ms
// between the steps of the drag on the grip, its pace, read at each step while the hand is still on the grip; and
// 60 ms after Escape mid-resize, so that the focus is read and Enter pressed while the drawer is still leaving (what
// the test is about), not after. The page errors of every test are checked together at the end of the run
// (line-reporter.mjs).
import { test, check, withQ, pw, hook } from '../fixtures.mjs';

/* the overlays page's controls, each by its demo, its role and its hook (#39) */
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
const errorToast = (p) => hook(demo(p, 'context-menu-toast'), 'button', 'error-toast');
const openLogs = (p) => hook(demo(p, 'drawer'), 'button', 'open-logs');
const openConsole = (p) => hook(demo(p, 'drawer'), 'button', 'open-console');
const logs = (p) => hook(p, 'dialog', 'logs');

/* until the page is still (pw.quiet, 3 s at most) */
const settle = (p) => pw.quiet(p);
/* The docs start their toasts 8 px under the site's header (`--sg-toaster-inset` on the Toaster, #600), which is
   past a bottom drawer's header at its largest: nothing of that drawer's is then under a toast. The suite is about
   a stack at its own 12 px, as in an app with no bar at that edge, so it takes the inset away (an important
   declaration, over the Toaster's inline one), except where a test asks for the site's (`bar`) */
const open = async (newPage, q = '', { bar = false } = {}) => {
  const p = await newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko${q}`, ['toasts'])}#/overlays`);
  await errorToast(p).waitFor();
  if (!bar) await p.addStyleTag({ content: '.sg-toaster { --sg-toaster-inset: 0px !important; }' });
  await settle(p);
  return p;
};
/* boxes in the viewport, rounded */
const boxes = (p, s) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) }; }), s);
const meets = (a, k) => !(a.r <= k.l || a.l >= k.r || a.b + 8 <= k.t || a.t - 8 >= k.b);
/* every toast clear of every handle by 8 px, with the handles there to be cleared (`want` of them) */
const clear = async (p, want = 2, s = '.sg-drawer__header, .sg-drawer__grip') => {
  const toasts = await boxes(p, '.sg-toast'), keep = await boxes(p, s);
  return { ok: toasts.length > 0 && keep.length === want && toasts.every((t) => keep.every((k) => !meets(t, k))), toasts, keep };
};
/* what the pointer would press at an element's centre */
const pressed = (p, s) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(), e = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return e?.closest(s) ? 'itself' : e?.closest('.sg-toast') ? 'a toast' : e?.className || e?.tagName; }, s);

/* ---- a bottom drawer at its largest: the toast (one with an action, which stays) moves below its header */
test('a bottom drawer: the toast clears its header and grip, a stack moves as one', async ({ newPage }) => {
  const p = await open(newPage);
  await errorToast(p).click(); await settle(p);
  const at = (await boxes(p, '.sg-toast'))[0];
  await openLogs(p).click(); await settle(p);
  const grip = logs(p).getByRole('separator');
  const low = await clear(p);
  check('bottom drawer at its default height: the toast stays at its edge (nothing of the drawer\'s under it)', low.ok && low.toasts[0].t === at.t, JSON.stringify({ at, ...low }));
  await grip.focus(); await p.keyboard.press('End'); await settle(p);
  const high = await clear(p);
  check('bottom drawer at its largest: the toast moves below its header and grip, 8 px clear', high.ok && high.toasts[0].t > at.t, JSON.stringify(high));
  check('…and a press at the grip\'s centre lands on the grip, at the Close button\'s on Close', await pressed(p, '.sg-drawer__grip') === 'itself' && await pressed(p, '.sg-drawer [data-sg-close]') === 'itself');
  /* the press itself, with the toast still there: the grip's press steps the size (largest → smallest) */
  const h0 = Math.round((await logs(p).boundingBox()).height);
  await grip.click(); await settle(p);
  const h1 = Math.round((await logs(p).boundingBox()).height);
  const back = (await boxes(p, '.sg-toast'))[0];
  check('a press on the grip steps the drawer down, and the toast goes back to its edge', h1 < h0 && back?.t === at.t, `${h0} → ${h1}, toast at ${back?.t} (edge ${at.t})`);
  /* three toasts: the stack moves as one */
  await p.keyboard.press('End'); await settle(p);
  await p.keyboard.press('Escape'); await settle(p);
  await hook(demo(p, 'context-menu-toast'), 'button', 'toast').click(); await hook(demo(p, 'context-menu-toast'), 'button', 'toast').click(); await settle(p);
  await openLogs(p).click(); await settle(p);
  await grip.focus(); await p.keyboard.press('End'); await settle(p);
  const many = await clear(p);
  check('three toasts over a drawer at its largest: all of them clear, in their order', many.ok && many.toasts.length === 3 && many.toasts.every((t, i, a) => i === 0 || t.t > a[i - 1].t), JSON.stringify(many));
  /* closed: back at the edge */
  await p.keyboard.press('Escape'); await settle(p);
  const closed = await boxes(p, '.sg-toast');
  check('the drawer closed: the toasts back at their edge', closed.length > 0 && closed[0].t === at.t, JSON.stringify(closed));
});

/* ---- resized by its grip: the stack holds where it was until the drawer is let go */
test('resized by its grip: the stack holds until it is let go', async ({ newPage }) => {
  const p = await open(newPage);
  await errorToast(p).click(); await settle(p);
  await openLogs(p).click(); await settle(p);
  const g = await p.locator('.sg-drawer__grip').boundingBox();
  const shift = () => p.evaluate(() => document.querySelector('.sg-toaster').style.getPropertyValue('--_clear') || '0');
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down();
  const during = [];
  for (let y = g.y + g.height / 2; y > 0; y -= 40) { await p.mouse.move(g.x + g.width / 2, y); await p.waitForTimeout(30); during.push(await shift()); }   // fixed: the drag's pace
  const top = (await p.locator('.sg-drawer__header').boundingBox()).y;
  await p.mouse.up(); await settle(p);
  const after = await clear(p);
  check('dragged up past the toast: the stack holds while the hand is on the grip, then moves clear once it is let go', top < 60 && during.every((s) => s === '0') && after.ok, JSON.stringify({ top: Math.round(top), during: [...new Set(during)], after: after.toasts }));
});

/* ---- closed while being resized, and opened again as it leaves: the toasts are not left holding still */
test('closed mid-resize and opened again as it leaves', async ({ newPage }) => {
  const p = await open(newPage);
  await errorToast(p).click(); await settle(p);
  const opener = openLogs(p);
  await opener.click(); await settle(p);
  const g = await p.locator('.sg-drawer__grip').boundingBox(), g0 = (await p.locator('.sg-drawer').boundingBox()).height;
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down(); await p.mouse.move(g.x + g.width / 2, g.y - 40, { steps: 4 });
  const marked = await p.evaluate(() => document.querySelector('.sg-drawer')?.hasAttribute('data-resizing'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(60);   // fixed: read and pressed while the drawer leaves
  /* the focus is back on the opener as the drawer leaves: Enter opens it again (a click there lands on the leaving
     scrim) */
  const back = await p.evaluate(() => document.activeElement?.getAttribute('data-case') ?? '');
  /* (let go first: a press held across the reopening is the grip's own matter, not this suite's) */
  await p.mouse.up(); await p.keyboard.press('Enter'); await settle(p);
  const left = await p.evaluate(() => document.querySelector('.sg-drawer')?.hasAttribute('data-resizing'));
  /* and at the height it had before the resize nobody let go of */
  const h = Math.round((await p.locator('.sg-drawer').boundingBox()).height);
  await logs(p).getByRole('separator').focus(); await p.keyboard.press('End'); await settle(p);
  const c = await clear(p);
  check('closed mid-resize and opened again as it leaves: no resize left marked, the height it had before, and the toast moves clear at its largest', marked && back === 'open-logs' && !left && h === Math.round(g0) && c.ok, JSON.stringify({ marked, back, left, h, was: Math.round(g0), ...c }));
});

/* ---- a press held through the close and the reopening (#493): its release is not a press on the reopened grip,
   which would step the height (WebKit sends a click there) */
test('a press held through the close and the reopening', async ({ newPage }) => {
  const p = await open(newPage);
  const opener = openLogs(p);
  await opener.click(); await settle(p);
  const g = await p.locator('.sg-drawer__grip').boundingBox(), g0 = Math.round((await p.locator('.sg-drawer').boundingBox()).height);
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down(); await p.mouse.move(g.x + g.width / 2, g.y - 40, { steps: 4 });
  await p.keyboard.press('Escape'); await p.waitForTimeout(60);   // fixed: Enter pressed while the drawer leaves
  await p.keyboard.press('Enter'); await settle(p);
  const g1 = await p.locator('.sg-drawer__grip').boundingBox();
  await p.mouse.move(g1.x + g1.width / 2, g1.y + g1.height / 2); await p.mouse.up(); await settle(p);
  const h = Math.round((await p.locator('.sg-drawer').boundingBox()).height);
  check('a press held through the close and the reopening, let go on the reopened grip: the height stays as it was', h === g0, JSON.stringify({ g0, h }));
});

/* ---- a sheet taller than a short screen: its grabber and header are at the top edge */
test('a sheet on a short screen, from the inset the site sets', async ({ newPage }) => {
  const p = await open(newPage, '', { bar: true });
  await p.setViewportSize({ width: 390, height: 420 }); await settle(p);
  await errorToast(p).click(); await settle(p);
  /* where the toast is before the sheet opens (under the site's header, which sets the stack's inset): "moved" is
     against this, not against the stack's own 12 px */
  const at = (await boxes(p, '.sg-toast'))[0], head = (await boxes(p, '.site-head'))[0];
  await hook(demo(p, 'dialogs-sheets'), 'button', 'edit-place').click(); await settle(p);
  const c = await clear(p, 1, '[role="dialog"] [data-sg-drag]');
  check('sheet: the toast, from 8 px under the site\'s header, below its grabber and header, 8 px clear, and its Cancel button can be pressed', at.t === head.b + 8 && c.ok && c.toasts[0].t > at.t && await pressed(p, '[role="dialog"] [data-sg-drag] button') === 'itself', JSON.stringify({ at, head, ...c }));
});

/* ---- the site's own inset: its toasts start under its header, and a bottom drawer's handles end short of them */
test('the site\'s inset: a toast under the header, clear of a bottom drawer at its largest', async ({ newPage }) => {
  const p = await open(newPage, '', { bar: true });
  await errorToast(p).click(); await settle(p);
  const at = (await boxes(p, '.sg-toast'))[0], head = (await boxes(p, '.site-head'))[0];
  check('the toast starts 8 px under the site\'s header', at && head && at.t === head.b + 8, JSON.stringify({ at, head }));
  await openLogs(p).click(); await settle(p);
  await logs(p).getByRole('separator').focus(); await p.keyboard.press('End'); await settle(p);
  const high = await clear(p);
  /* at its largest: its handles end 4 px under the site's header (not the drawer at the height it opened with, which is
     clear of any toast), so the toast covers neither and does not move. The drawer is 12 px in, as the bars are (#609 R-231) */
  const low = Math.max(...high.keep.map((k) => k.b));
  check('…and stays there over a bottom drawer at its largest, clear of its header and grip', high.toasts.length === 1 && high.keep.length === 2 && low === head.b + 4 && high.toasts[0].t === at.t && at.t > low && Math.min(...high.keep.map((k) => k.l)) === 12, JSON.stringify({ at, head, ...high }));
});

/* ---- one width (#609 R-229) */
test('a stack of toasts has straight sides: every toast 400 px, or the screen less 12 px a side', async ({ newPage }) => {
  const p = await open(newPage, '', { bar: true });
  for (const [w, l, r] of [[1280, 440, 840], [390, 12, 378]]) {
    await p.setViewportSize({ width: w, height: 800 }); await settle(p);
    await hook(demo(p, 'context-menu-toast'), 'button', 'toast').click(); await errorToast(p).click(); await settle(p);
    const t = await boxes(p, '.sg-toast');
    check(`${w} px: the toasts from ${l} to ${r}`, t.length >= 2 && t.every((b) => b.l === l && b.r === r), JSON.stringify(t));
  }
});

/* ---- a top drawer: its header is at the top edge from the start */
test('a top drawer', async ({ newPage }) => {
  const p = await open(newPage);
  await errorToast(p).click(); await settle(p);
  await openConsole(p).click(); await settle(p);
  const c = await clear(p);
  check('top drawer: the toast below its header, 8 px clear', c.ok, JSON.stringify(c));
});

/* ---- a media viewer (#620): a toast leaves its controls and count in reach, hidden by a tap or not */
test('a media viewer: the toast clears its controls and count, and does not jump as they hide', async ({ newPage }) => {
  const p = await open(newPage);
  /* a toast with an action, which stays, taken along to the viewer's page (the same document) */
  await errorToast(p).click(); await settle(p);
  await p.evaluate(() => { location.hash = '#/display'; });
  const thumb = demo(p, 'media').locator('.thumb').first();
  await thumb.waitFor();
  const BAR = '.sg-media__bar > *';
  /* 8 px below the lowest of what is over or under it sideways */
  const placed = ({ toasts: [t], keep }) => !!t && t.t === Math.max(...keep.filter((k) => k.r > t.l && k.l < t.r).map((k) => k.b)) + 8;
  for (const [w, h] of [[390, 844], [1280, 800]]) {
    await p.setViewportSize({ width: w, height: h });
    await thumb.click(); await settle(p);
    const c = await clear(p, 3, BAR);
    check(`${w} px: the toast 8 px below what it would cover, and Close and the action can be pressed`, c.ok && placed(c) && await pressed(p, '.sg-media__bar > :first-child') === 'itself' && await pressed(p, '.sg-media__actions button') === 'itself', JSON.stringify(c));
    /* a touch tap on the photo hides the controls after 300 ms (the time for a second tap); then the window's height
       changes, which places the stack again */
    await p.evaluate(([x, y]) => {
      const st = document.querySelector('.sg-media__stage'), o = { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y };
      st.dispatchEvent(new PointerEvent('pointerdown', o)); st.dispatchEvent(new PointerEvent('pointerup', o));
    }, [w / 2, h / 2]);
    const hid = await pw.until(p, () => document.querySelector('.sg-media')?.dataset.chrome === 'hidden', null); await settle(p);
    const still = (await boxes(p, '.sg-toast'))[0];
    await p.setViewportSize({ width: w, height: h - 40 }); await settle(p);
    const again = (await boxes(p, '.sg-toast'))[0], chrome = await p.evaluate(() => document.querySelector('.sg-media').dataset.chrome);
    check(`${w} px: …and stays there while a tap has hidden them, placed again too`, hid && chrome === 'hidden' && still?.t === c.toasts[0].t && again?.t === still.t, JSON.stringify({ hid, chrome, still, again }));
    await p.keyboard.press('Escape'); await p.locator('.sg-media').waitFor({ state: 'detached' }); await settle(p);
    const back = (await boxes(p, '.sg-toast'))[0];
    check(`${w} px: the viewer closed, the toast is back at its edge`, back?.t === 12, JSON.stringify(back));
  }
});

/* ---- toasts at the bottom edge: a top drawer at its largest has its grip there; they move up past it */
test('toasts at the bottom edge, a top drawer at its largest', async ({ newPage }) => {
  const p = await open(newPage, '&toasts=bottom');
  await errorToast(p).click(); await settle(p);
  const at = (await boxes(p, '.sg-toast'))[0];
  await openConsole(p).click(); await settle(p);
  const low = await clear(p);
  check('bottom toasts, top drawer at its default height: the toast stays at its edge', low.ok && low.toasts[0].b === at.b, JSON.stringify({ at, ...low }));
  await hook(p, 'dialog', 'console').getByRole('separator').focus(); await p.keyboard.press('End'); await settle(p);
  const high = await clear(p);
  check('bottom toasts, top drawer at its largest: the toast moves up past its grip, 8 px clear, and the grip can be pressed', high.ok && high.toasts[0].b < at.b && await pressed(p, '.sg-drawer__grip') === 'itself', JSON.stringify(high));
});

/* ---- a bottom stack grows upwards from its edge: a new toast goes above the ones there, which stay where they are (they
   jumped a toast's height up and glided back), and when the one at the edge leaves, the one above glides down to it */
test('toasts at the bottom edge: the ones there hold still as one arrives, and glide down as one leaves', async ({ newPage }) => {
  const p = await open(newPage, '&toasts=bottom');
  await errorToast(p).click(); await settle(p);
  /* what a toast is moved by from a press on (pressed in the page, so the clock starts with it): its place in every
     frame, and the glides it is given (their first keyframe), until 1 s after the stack has changed */
  const watch = (nth, press) => p.evaluate(([nth, press]) => {
    const e = [...document.querySelectorAll('.sg-toast')][nth], s = window.__b = { y: [], from: [], done: false }, n = document.querySelectorAll('.sg-toast').length;
    let changed = 0;
    const f = () => {
      s.y.push(Math.round(e.getBoundingClientRect().top * 10) / 10);
      for (const a of e.getAnimations()) { const k = a.effect.getKeyframes()[0]; if (k?.translate && !s.from.includes(k.translate)) s.from.push(k.translate); }
      if (!changed && document.querySelectorAll('.sg-toast').length !== n) changed = performance.now();
      if (!changed || performance.now() - changed < 1000) requestAnimationFrame(f); else s.done = true;
    };
    f();
    document.querySelector(press).click();
  }, [nth, press]);
  const seen = async () => { await p.waitForFunction(() => window.__b.done, null, { timeout: 8000 }); return p.evaluate(() => window.__b); };
  await watch(0, '[data-case="error-toast"]');
  const there = await seen(), [low, high] = await boxes(p, '.sg-toast');
  check('bottom toasts: the one there holds still as a new one arrives above it', there.y.every((y) => Math.abs(y - there.y[0]) < 1) && there.from.length === 0 && high.b < low.t, JSON.stringify({ from: there.from, off: Math.min(...there.y) - there.y[0], low, high }));
  await watch(1, '.sg-toast .sg-toast__close');
  const down = await seen(), by = low.t - high.t;
  check('bottom toasts: as the one at the edge leaves, the one above glides down to its place', down.from.length === 1 && Math.abs(parseFloat(down.from[0].split(' ')[1]) + by) < 1 && Math.abs(down.y.at(-1) - down.y[0] - by) < 1, JSON.stringify({ from: down.from, y: [down.y[0], down.y.at(-1)], by }));
});

/* ---- the keyboard (#605): Tab goes round the drawer's controls and the toast's, both ways */
test('a drawer open under a toast: Tab reaches the toast\'s buttons and comes back', async ({ newPage }) => {
  const p = await open(newPage);
  await errorToast(p).click(); await settle(p);
  await openLogs(p).click(); await settle(p);
  const where = () => p.evaluate(() => { const a = document.activeElement; return a.closest('.sg-toast') ? (a.closest('.sg-toast__close') ? 'dismiss' : 'action') : a.closest('[role="dialog"]') ? 'drawer' : a.localName; });
  const walk = async (key) => { const l = [await where()]; for (let i = 0; i < 40 && !(l.length > 2 && l.at(-1) === 'drawer' && l.at(-2) !== 'drawer'); i++) { await p.keyboard.press(key); l.push(await where()); } return l; };
  const there = await walk('Tab'), back = await walk('Shift+Tab');
  check('Tab: past the drawer\'s last control, the toast\'s action, then its dismiss button, then the drawer again', there.slice(-4).join() === 'drawer,action,dismiss,drawer' && there.slice(0, -3).every((x) => x === 'drawer'), JSON.stringify(there));
  check('Shift+Tab: the same way back', back.slice(-4).join() === 'drawer,dismiss,action,drawer' && back.slice(0, -3).every((x) => x === 'drawer'), JSON.stringify(back));
  await p.keyboard.press('Tab');
  for (let i = 0; i < 40 && await where() !== 'action'; i++) await p.keyboard.press('Tab');
  await p.keyboard.press('Enter'); await settle(p);
  check('Enter on the action: the toast goes, and the focus is back in the drawer', await p.locator('.sg-toast').count() === 0 && await where() === 'drawer', await where());
});
