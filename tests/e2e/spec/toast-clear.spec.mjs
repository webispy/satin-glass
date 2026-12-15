// Toasts keep clear of the top modal panel's handles (#469): a drawer's header and resize grip, a sheet's grabber and
// header. At phone width, the stack stays on its edge and moves inward just past what it would cover, 8 px clear, and
// back once nothing is there; the handle under it can then be pressed; a stack of toasts moves as one; a drawer being
// resized by its grip holds the stack where it was until it is let go, and one closed mid-resize leaves no hold
// behind; a sheet on a short screen is cleared the same way; toasts at the bottom edge move up the same way.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/toast-clear.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/toast-clear -g 'sheet' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did: the
//   docs' default motion, Korean)
// covers: overlays, feedback
// components: Toaster, Drawer, Sheet   (for `pnpm e2e:affected`: exports this suite finds by role or text)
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
import { test, check, withQ, pw } from '../fixtures.mjs';

/* until the page is still (pw.quiet, 3 s at most) */
const settle = (p) => pw.quiet(p);
const open = async (newPage, q = '') => {
  const p = await newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko${q}`, ['toasts'])}#/overlays`);
  await p.getByRole('button', { name: '오류 토스트' }).waitFor();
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
  await p.getByRole('button', { name: '오류 토스트' }).click(); await settle(p);
  const at = (await boxes(p, '.sg-toast'))[0];
  await p.getByRole('button', { name: '로그 보기 (bottom, 크기 조절)' }).click(); await settle(p);
  const grip = p.getByRole('separator', { name: '로그 창 크기' });
  const low = await clear(p);
  check('bottom drawer at its default height: the toast stays at its edge (nothing of the drawer\'s under it)', low.ok && low.toasts[0].t === at.t, JSON.stringify({ at, ...low }));
  await grip.focus(); await p.keyboard.press('End'); await settle(p);
  const high = await clear(p);
  check('bottom drawer at its largest: the toast moves below its header and grip, 8 px clear', high.ok && high.toasts[0].t > at.t, JSON.stringify(high));
  check('…and a press at the grip\'s centre lands on the grip, at the Close button\'s on Close', await pressed(p, '.sg-drawer__grip') === 'itself' && await pressed(p, '.sg-drawer [data-sg-close]') === 'itself');
  /* the press itself, with the toast still there: the grip's press steps the size (largest → smallest) */
  const h0 = Math.round((await p.getByRole('dialog', { name: '배포 로그' }).boundingBox()).height);
  await grip.click(); await settle(p);
  const h1 = Math.round((await p.getByRole('dialog', { name: '배포 로그' }).boundingBox()).height);
  const back = (await boxes(p, '.sg-toast'))[0];
  check('a press on the grip steps the drawer down, and the toast goes back to its edge', h1 < h0 && back?.t === at.t, `${h0} → ${h1}, toast at ${back?.t} (edge ${at.t})`);
  /* three toasts: the stack moves as one */
  await p.keyboard.press('End'); await settle(p);
  await p.keyboard.press('Escape'); await settle(p);
  await p.getByRole('button', { name: '토스트', exact: true }).click(); await p.getByRole('button', { name: '토스트', exact: true }).click(); await settle(p);
  await p.getByRole('button', { name: '로그 보기 (bottom, 크기 조절)' }).click(); await settle(p);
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
  await p.getByRole('button', { name: '오류 토스트' }).click(); await settle(p);
  await p.getByRole('button', { name: '로그 보기 (bottom, 크기 조절)' }).click(); await settle(p);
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
  await p.getByRole('button', { name: '오류 토스트' }).click(); await settle(p);
  const opener = p.getByRole('button', { name: '로그 보기 (bottom, 크기 조절)' });
  await opener.click(); await settle(p);
  const g = await p.locator('.sg-drawer__grip').boundingBox(), g0 = (await p.locator('.sg-drawer').boundingBox()).height;
  await p.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await p.mouse.down(); await p.mouse.move(g.x + g.width / 2, g.y - 40, { steps: 4 });
  const marked = await p.evaluate(() => document.querySelector('.sg-drawer')?.hasAttribute('data-resizing'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(60);   // fixed: read and pressed while the drawer leaves
  /* the focus is back on the opener as the drawer leaves: Enter opens it again (a click there lands on the leaving
     scrim) */
  const back = await p.evaluate(() => document.activeElement?.textContent ?? '');
  /* (let go first: a press held across the reopening is the grip's own matter, not this suite's) */
  await p.mouse.up(); await p.keyboard.press('Enter'); await settle(p);
  const left = await p.evaluate(() => document.querySelector('.sg-drawer')?.hasAttribute('data-resizing'));
  /* and at the height it had before the resize nobody let go of */
  const h = Math.round((await p.locator('.sg-drawer').boundingBox()).height);
  await p.getByRole('separator', { name: '로그 창 크기' }).focus(); await p.keyboard.press('End'); await settle(p);
  const c = await clear(p);
  check('closed mid-resize and opened again as it leaves: no resize left marked, the height it had before, and the toast moves clear at its largest', marked && back.includes('로그 보기') && !left && h === Math.round(g0) && c.ok, JSON.stringify({ marked, back, left, h, was: Math.round(g0), ...c }));
});

/* ---- a press held through the close and the reopening (#493): its release is not a press on the reopened grip,
   which would step the height (WebKit sends a click there) */
test('a press held through the close and the reopening', async ({ newPage }) => {
  const p = await open(newPage);
  const opener = p.getByRole('button', { name: '로그 보기 (bottom, 크기 조절)' });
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
test('a sheet on a short screen', async ({ newPage }) => {
  const p = await open(newPage);
  await p.setViewportSize({ width: 390, height: 420 }); await settle(p);
  await p.getByRole('button', { name: '오류 토스트' }).click(); await settle(p);
  await p.getByRole('button', { name: '장소 편집' }).click(); await settle(p);
  const c = await clear(p, 1, '[role="dialog"] [data-sg-drag]');
  check('sheet: the toast below its grabber and header, 8 px clear, and its Cancel button can be pressed', c.ok && c.toasts[0].t > 12 && await pressed(p, '[role="dialog"] [data-sg-drag] button') === 'itself', JSON.stringify(c));
});

/* ---- a top drawer: its header is at the top edge from the start */
test('a top drawer', async ({ newPage }) => {
  const p = await open(newPage);
  await p.getByRole('button', { name: '오류 토스트' }).click(); await settle(p);
  await p.getByRole('button', { name: '콘솔 (top, ` 키)' }).click(); await settle(p);
  const c = await clear(p);
  check('top drawer: the toast below its header, 8 px clear', c.ok, JSON.stringify(c));
});

/* ---- toasts at the bottom edge: a top drawer at its largest has its grip there; they move up past it */
test('toasts at the bottom edge, a top drawer at its largest', async ({ newPage }) => {
  const p = await open(newPage, '&toasts=bottom');
  await p.getByRole('button', { name: '오류 토스트' }).click(); await settle(p);
  const at = (await boxes(p, '.sg-toast'))[0];
  await p.getByRole('button', { name: '콘솔 (top, ` 키)' }).click(); await settle(p);
  const low = await clear(p);
  check('bottom toasts, top drawer at its default height: the toast stays at its edge', low.ok && low.toasts[0].b === at.b, JSON.stringify({ at, ...low }));
  await p.getByRole('separator', { name: '콘솔 크기' }).focus(); await p.keyboard.press('End'); await settle(p);
  const high = await clear(p);
  check('bottom toasts, top drawer at its largest: the toast moves up past its grip, 8 px clear, and the grip can be pressed', high.ok && high.toasts[0].b < at.b && await pressed(p, '.sg-drawer__grip') === 'itself', JSON.stringify(high));
});
