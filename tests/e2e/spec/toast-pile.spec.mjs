// The pile of a stack of toasts: past three that stay, the older ones lie behind the first card, at the stack's own
// edge. The button that counts them meets the first card and stays where it is as it is pressed; opened, the stack
// reads in the order the toasts came, oldest at the edge, scrolls once it is long, and closes again; a toast that
// leaves by itself brings none back, one that is dismissed does. At the top and the bottom edge, phone and desktop.
// Frame by frame: one coming back comes out of the pile's place while the others move once, straight to theirs. The
// opened stack's ends: a card cut there is closed at the cut.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/toast-pile.spec.mjs
// covers: overlays
// components: Toaster, useToast   (for `pnpm e2e:affected`: exports this suite finds by role or text)
import { test, check, withQ, pw, hook, L } from '../fixtures.mjs';

const demo = (p) => p.locator('[data-demo="context-menu-toast"]');
const errorToast = (p) => hook(demo(p), 'button', 'error-toast');
const plainToast = (p) => hook(demo(p), 'button', 'toast');
const pile = (p) => p.locator('.sg-toast-pile');
const settle = (p) => pw.quiet(p);
const open = async (newPage, { q = '', at = 'top', width = 390, height = 844 } = {}) => {
  const p = await newPage({ viewport: { width, height } });
  await p.goto(`${pw.GALLERY}/${withQ(`${q}${at === 'bottom' ? '&toasts=bottom' : ''}`, ['toasts'])}#/overlays`);
  await errorToast(p).waitFor();
  await settle(p);
  return p;
};
/* pressed in the page: a stack at the bottom can lie over the button */
const push = async (p, button, times) => { for (let i = 0; i < times; i++) { await button(p).evaluate((e) => e.click()); await settle(p); } };
/* the toasts drawn, by their place from the stack's edge inwards (their numbers), and the button's box */
const read = (p, at) => p.evaluate((at) => {
  const box = (e) => { const r = e.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top * 10) / 10, r: Math.round(r.right), b: Math.round(r.bottom * 10) / 10 }; };
  const all = [...document.querySelectorAll('.sg-toast')].filter((e) => e.getClientRects().length).map((e) => ({ id: +e.dataset.toast, ...box(e) })).sort((a, b) => (at === 'top' ? a.t - b.t : b.t - a.t));
  const e = document.querySelector('.sg-toast-pile');
  return { ids: all.map((x) => x.id), first: all[0], pile: e && box(e), text: e?.textContent ?? null };
}, at);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

for (const [at, width] of [['top', 390], ['bottom', 390], ['top', 1280]]) {
  test(`the pile at the ${at} edge, ${width} px`, async ({ newPage }) => {
    const p = await open(newPage, { at, width });
    await push(p, errorToast, 3);
    const three = await read(p, at);
    check(`${at} ${width}: three toasts, no pile`, same(three.ids, [1, 2, 3]) && three.pile === null, JSON.stringify(three));
    await push(p, errorToast, 2);
    const five = await read(p, at), gap = at === 'top' ? five.first.t - five.pile.b : five.pile.t - five.first.b;
    check(`${at} ${width}: five, the two oldest behind the first card, their edge meeting it and inside its corners`, same(five.ids, [3, 4, 5]) && five.text === L('2 earlier errors', '이전 오류 2개') && Math.abs(gap) < 1
      && five.pile.l >= five.first.l + 16 && five.pile.r <= five.first.r - 16 && five.pile.b - five.pile.t >= 24, JSON.stringify({ ...five, gap }));
    const glass = await p.evaluate(() => ['.sg-toast-pile__next > *', '.sg-toast-pile__card'].map((q) => { const c = getComputedStyle(document.querySelector(q)); return [c.backgroundColor, c.backgroundImage, c.borderTopWidth, c.borderBottomWidth, c.outlineStyle].join(' '); }));
    check(`${at} ${width}: the second edge is the same glass as the first, with no line round it`, glass[0] === glass[1] && glass[0].includes(' 0px 0px none'), JSON.stringify(glass));
    await pile(p).click(); await settle(p);
    const all = await read(p, at);
    check(`${at} ${width}: opened, every toast in the order it came, the button where it was`, same(all.ids, [1, 2, 3, 4, 5]) && all.text === L('Show less', '접기') && Math.abs(all.pile.t - five.pile.t) < 1, JSON.stringify(all));
    if (width > 600) {
      const beside = await p.evaluate(({ l, r, t }) => [l - 14, r + 14].map((x) => !!document.elementFromPoint(x, t + 60)?.closest('.sg-toaster')), all.first);
      check(`${at} ${width}: opened, the page beside the cards still takes the pointer; the cards where they were`, same(beside, [false, false]) && Math.abs(all.first.l - five.first.l) < 1 && Math.abs(all.first.r - five.first.r) < 1, JSON.stringify({ beside, all: all.first, five: five.first }));
    }
    /* its action is there to be pressed (from the keyboard: a click does not focus a button in Safari) */
    await p.locator('[data-toast="1"]').getByRole('button').first().focus(); await p.keyboard.press('Enter'); await settle(p);
    check(`${at} ${width}: an action in the opened pile answers and takes its toast away, the focus on the pile's button`, same((await read(p, at)).ids, [2, 3, 4, 5]) && await pile(p).evaluate((e) => e === document.activeElement), JSON.stringify(await read(p, at)));
    await pile(p).click(); await settle(p);
    const shut = await read(p, at);
    check(`${at} ${width}: closed again`, same(shut.ids, [3, 4, 5]) && shut.text === L('1 earlier error', '이전 오류 1개'), JSON.stringify(shut));
    await p.locator('[data-toast="4"] .sg-toast__close').click(); await settle(p);
    const back = await read(p, at);
    check(`${at} ${width}: one dismissed, the one in the pile is back in its place`, same(back.ids, [2, 3, 5]) && back.pile === null, JSON.stringify(back));
  });
}

test('a plain toast shows over three that stay, and leaves without bringing one back', async ({ newPage }) => {
  const p = await open(newPage);
  await push(p, errorToast, 3); await push(p, plainToast, 1);
  const over = await read(p, 'top');
  await p.waitForFunction(() => !document.querySelector('[data-toast="4"]'), null, { timeout: 10_000 }); await settle(p);
  const after = await read(p, 'top');
  check('a plain toast over three errors: shown at once, the oldest behind', same(over.ids, [2, 3, 4]) && over.text === L('1 earlier error', '이전 오류 1개'), JSON.stringify(over));
  check('and gone by itself: the others hold still, the pile as it was', same(after.ids, [2, 3]) && after.text === over.text && after.first.t === over.first.t, JSON.stringify(after));
});

test('a long pile scrolls, from the keyboard and the wheel, and a new toast is brought into view', async ({ newPage }) => {
  for (const at of ['top', 'bottom']) {
    const p = await open(newPage, { at });
    await push(p, errorToast, 14);
    await pile(p).click(); await settle(p);
    const view = () => p.evaluate(() => { const r = document.querySelector('.sg-toaster'), b = r.getBoundingClientRect(), c = [...r.querySelectorAll('.sg-toast')].at(-1).getBoundingClientRect(); return { h: Math.round(b.height), scrolls: r.scrollHeight > r.clientHeight, at: Math.round(r.scrollTop), wide: r.scrollWidth - r.clientWidth, last: c.top >= b.top - 1 && c.bottom <= b.bottom + 1 }; });
    const start = await view();
    check(`${at}: fourteen, opened: at most 60 % of the window, starting at the button`, start.h <= 507 && start.scrolls && start.at === 0 && start.wide <= 0 && !start.last, JSON.stringify(start));
    const c = await p.locator('[data-toast="3"]').boundingBox();
    await p.mouse.move(c.x + 60, c.y + 20); await p.mouse.wheel(0, at === 'top' ? 200 : -200);
    await p.waitForFunction(() => document.querySelector('.sg-toaster').scrollTop !== 0, null, { timeout: 3000 }).catch(() => {});
    const wheeled = await view();
    check(`${at}: the wheel over a toast scrolls the stack`, wheeled.at !== 0, JSON.stringify(wheeled));
    await push(p, errorToast, 1);
    const last = await view();
    check(`${at}: a new toast is in view`, last.last, JSON.stringify(last));
    /* every one drawn and to be pressed: also the one the arrival displaced from the first three */
    const dim = await p.evaluate(() => [...document.querySelectorAll('.sg-toast')].filter((e) => e.inert || getComputedStyle(e).opacity !== '1').length);
    check(`${at}: and no toast in the opened stack is spent`, dim === 0, String(dim));
    /* from the keyboard, far from the button: an arrival leaves the focus in sight; a toast dismissed gives it to the button, in sight */
    await p.locator('[data-toast="2"] .sg-toast__close').focus(); await settle(p);
    await push(p, errorToast, 1);
    const inSight = () => p.evaluate(() => { const r = document.querySelector('.sg-toaster').getBoundingClientRect(), a = document.activeElement.getBoundingClientRect(); return { of: document.activeElement.className.split(' ').at(-1), ok: a.top >= r.top - 1 && a.bottom <= r.bottom + 1 }; });
    const stay = await inSight();
    await p.locator('[data-toast="12"] .sg-toast__close').focus(); await p.keyboard.press('Enter'); await settle(p);
    const gave = await inSight();
    check(`${at}: the focus stays in sight as a toast arrives, and as the one it is in is dismissed`, stay.ok && gave.ok && gave.of === 'sg-toast-pile', JSON.stringify({ stay, gave }));
    await p.context().close();
  }
});

test('opened and scrolling, the cards are where they were: a scrollbar that takes room moves none', async ({ newPage }) => {
  const p = await open(newPage, { width: 1280 });
  await push(p, errorToast, 14);
  const shut = await read(p, 'top');
  await pile(p).click(); await settle(p);
  const all = await read(p, 'top'), scrolls = await p.evaluate(() => { const r = document.querySelector('.sg-toaster'); return r.scrollHeight > r.clientHeight; });
  check('1280: opened and scrolling, the cards no narrower and not to one side', scrolls && Math.abs(all.first.l - shut.first.l) <= 1 && Math.abs(all.first.r - shut.first.r) <= 1, JSON.stringify({ shut: shut.first, all: all.first }));
});

test('with a drawer open, Tab goes to the pile\'s button and its toasts, and back', async ({ newPage }) => {
  const p = await open(newPage);
  await push(p, errorToast, 4);
  await hook(p.locator('[data-demo="drawer"]'), 'button', 'open-logs').evaluate((e) => e.click()); await settle(p);
  const where = () => p.evaluate(() => { const a = document.activeElement; return a.closest('.sg-toast-pile') ? 'pile' : a.closest('[data-toast]') ? `toast ${a.closest('[data-toast]').dataset.toast}` : a.closest('[role="dialog"]') ? 'drawer' : a.tagName; });
  let seen = [];
  for (let i = 0; i < 20 && !(seen.includes('pile') && seen.at(-1) === 'drawer'); i++) { await p.keyboard.press('Tab'); seen.push(await where()); }
  const lap = seen.slice(seen.indexOf('pile'));
  check('Tab: the pile\'s button, each toast\'s two buttons, then the drawer', same(lap, ['pile', 'toast 2', 'toast 2', 'toast 3', 'toast 3', 'toast 4', 'toast 4', 'drawer']), JSON.stringify(seen));
});

/* every frame from `first` (a toast's number, its dismiss button pressed, or 'new': another error) until all is still,
   with `then` pressed 90 ms in: where each card and the button are drawn, and whether a card is on its way out */
const film = (p, first, then) => p.evaluate(([first, then]) => new Promise((done) => {
  const act = (what) => (what === 'new' ? document.querySelector('[data-demo="context-menu-toast"] [data-case="error-toast"]') : what === 'pile' ? document.querySelector('.sg-toast-pile') : document.querySelector(`[data-toast="${what}"] .sg-toast__close`)).click();
  const frames = [], t0 = performance.now(); let did = !then;
  act(first);
  const f = () => {
    const t = performance.now() - t0, now = {};
    if (!did && t > 90) { did = true; act(then); }
    for (const e of document.querySelectorAll('.sg-toast, .sg-toast-pile')) {
      if (!e.getClientRects().length) continue;
      const r = e.getBoundingClientRect(), c = getComputedStyle(e);
      now[e.dataset.toast ?? 'pile'] = { t: Math.round(r.top * 10) / 10, b: Math.round(r.bottom * 10) / 10, o: +c.opacity, going: e.hasAttribute('data-leaving'), moved: c.transform !== 'none' || !/^(none|0px( 0px)?)$/.test(c.translate) };
    }
    frames.push(now);
    if (t < 1200) requestAnimationFrame(f); else done(frames);
  };
  requestAnimationFrame(f);
}), [first, then]);
/* the furthest a card went back on its way, from where it was first drawn to where it ended (the spring itself passes
   its end by 4 %: 2 px of 56) */
const back = (frames, id) => {
  const y = frames.map((f) => f[id]).filter((x) => x && !x.going).map((x) => x.t), dir = Math.sign(y.at(-1) - y[0]) || 1;
  let most = -Infinity, worst = 0;
  for (const v of y) { most = Math.max(most, v * dir); worst = Math.max(worst, most - v * dir); }
  return Math.round(worst * 10) / 10;
};

for (const at of ['top', 'bottom']) {
  test(`one of the three dismissed, at the ${at} edge: the piled one comes out of the pile's place`, async ({ newPage }) => {
    const p = await open(newPage, { at });
    await push(p, errorToast, 5);
    /* the newest, then the first of the three, with two and with one in the pile */
    for (const [gone, back1, ids] of [[5, 2, [2, 3, 4]], [2, 1, [1, 3, 4]]]) {
      const before = await read(p, at), frames = await film(p, gone), after = await read(p, at);
      const seen = frames.filter((f) => f[back1]).map((f) => f[back1]), y = at === 'top' ? seen[0].t : seen[0].b;
      /* its outer edge starts within the button's box, short of the first card, and it is there to be seen */
      check(`${at}, ${gone} dismissed: ${back1} comes whole out of the pile's place`, y > before.pile.t - 1 && y < before.pile.b + 1 && seen.every((x) => x.o === 1) && same(after.ids, ids), JSON.stringify({ first: seen[0], pile: before.pile, after: after.ids }));
      const went = ids.map((id) => back(frames, id));
      check(`${at}, ${gone} dismissed: it and the others move once, none there and back`, went.every((d) => d <= 4), JSON.stringify(went));
    }
  });
}

test('one on its way to the pile turns round: a place comes free, or the pile is opened', async ({ newPage }) => {
  for (const [then, ids] of [['3', [1, 2, 4]], ['pile', [1, 2, 3, 4]]]) {
    const p = await open(newPage);
    await push(p, errorToast, 3);
    const frames = await film(p, 'new', then); await settle(p);
    const end = await read(p, 'top'), left = await p.evaluate(() => [...document.querySelectorAll('.sg-toast')].filter((e) => e.inert || e.hasAttribute('data-leaving') || getComputedStyle(e).opacity !== '1' || e.style.width).length);
    check(`${then === 'pile' ? 'opened' : 'one dismissed'} meanwhile: all there, none left spent`, same(end.ids, ids) && left === 0, JSON.stringify({ ids: end.ids, left, frames: frames.length }));
    await p.context().close();
  }
});

test('with reduced motion, one comes back in its place, with no movement of its own', async ({ newPage }) => {
  const p = await open(newPage, { q: '&rm=1' });
  await push(p, errorToast, 4);
  const frames = await film(p, 4), moved = frames.filter((f) => Object.values(f).some((x) => x.moved)).length;
  check('reduced motion: the one that leaves, the one that comes back and the others do not slide', moved === 0 && same((await read(p, 'top')).ids, [1, 2, 3]), String(moved));
});

test('a double click on a dismiss button closes one toast, not the next that takes its place', async ({ newPage }) => {
  const p = await open(newPage);
  await push(p, errorToast, 4);
  const c = await p.locator('[data-toast="3"] .sg-toast__close').boundingBox();
  await p.mouse.dblclick(c.x + c.width / 2, c.y + c.height / 2); await settle(p);
  const { ids } = await read(p, 'top');
  check('a double click: only the one pressed is gone', same(ids, [1, 2, 4]), JSON.stringify(ids));
});

test('the opened stack\'s ends: a card cut there is closed at the cut', async ({ newPage }) => {
  for (const at of ['top', 'bottom']) {
    const p = await open(newPage, { at });
    await push(p, errorToast, 14);
    await pile(p).click(); await settle(p);
    /* what is left of each card once clipped, against the stack's box; `flat`: cards an end cuts with nothing closed */
    const ends = () => p.evaluate(() => {
      const r = document.querySelector('.sg-toaster').getBoundingClientRect(), round = (n) => Math.round(n * 10) / 10;
      const cut = [], flat = [];
      for (const e of document.querySelectorAll('.sg-toast')) {
        const b = e.getBoundingClientRect(), over = b.top < r.top - 1 || b.bottom > r.bottom + 1;
        if (!over || b.bottom <= r.top + 1 || b.top >= r.bottom - 1) { if (e.hasAttribute('data-sg-cut') && !over) flat.push(`${e.dataset.toast} whole`); continue; }
        const clip = getComputedStyle(e).clipPath, v = (n) => parseFloat(e.style.getPropertyValue(n)) || 0;
        if (!clip.startsWith('inset(')) { flat.push(e.dataset.toast); continue; }
        cut.push({ id: +e.dataset.toast, top: round(b.top + v('--_cs') - Math.max(b.top, r.top)), bottom: round(b.bottom - v('--_ce') - Math.min(b.bottom, r.bottom)), blur: getComputedStyle(e).backdropFilter !== 'none' });
      }
      return { cut, flat };
    });
    const good = (x) => x.flat.length === 0 && x.cut.length > 0 && x.cut.every((c) => Math.abs(c.top) <= 1 && Math.abs(c.bottom) <= 1 && c.blur);
    const seen = [];
    for (const to of [0, 90, 118, 150]) {
      await p.evaluate((y) => { document.querySelector('.sg-toaster').scrollTop = y; }, at === 'top' ? to : -to); await settle(p);
      seen.push(await ends());
    }
    check(`${at}: at every place, a card an end cuts is closed there, its glass still glass`, seen.every((x) => x.flat.length === 0 && x.cut.every((c) => Math.abs(c.top) <= 1 && Math.abs(c.bottom) <= 1 && c.blur)) && seen.some(good), JSON.stringify(seen));
    await pile(p).evaluate((e) => e.click()); await settle(p);
    const rest = await p.evaluate(() => document.querySelectorAll('.sg-toaster [data-sg-cut]').length);
    check(`${at}: closed, none is cut`, rest === 0, String(rest));
    await p.context().close();
  }
});
