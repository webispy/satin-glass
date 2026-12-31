// More items than fit on one line: segmented controls and tab bars on the docs lab page ("항목이 너무 많을 때").
// At 1280 / 390 / 320 px: the page never scrolls sideways, every item keeps a usable size and its accessible name,
// is reachable and selectable by tap and by keyboard, the droplet indicator lands exactly on the selection after
// taps, keys and drags (also from a scrolled track), and the selected item is scrolled into view. Disabled items
// are skipped, a refused (controlled) value stays put, and reduced motion (?rm=1) lands just the same. What is hidden
// can be browsed without choosing: the wheel scrolls the strip sideways, a mouse drag off the selection pans it.
// Also, on every page: no sideways scroll at widths between the breakpoints (#817).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/overflow.spec.mjs (run.mjs runs it twice per engine:
//   OVF_PART=checks with the checks, OVF_PART=browse, which depends on real time between events, in the motion
//   phase; and once more, in Chromium, OVF_PART=widths, the widths between the breakpoints); or by hand
//   against a served docs build, one case:
//   BROWSER=firefox npx playwright test --config tests/e2e/playwright.config.mjs spec/overflow -g '@390' --trace on
//   (OVF_WIDTHS=1280 OVF_ONLY=many-tabs-300-action: only these, while investigating one case; DIST=1 serves
//   apps/docs/dist through request interception instead, no server needed. Q for settings: Q='?mode=dark&hc=1&rt=1';
//   every test names its language and motion, as the suite did)
// covers: controls, navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the suite already opened a page of its
// own for each width, for the reduced-motion pass and for browsing, and ran them side by side; each is now a test,
// one after another (the worker runs one test at a time), and browsing is a test for each of its two strips, which it
// went through in turn on one page, each starting from the strip at its start. OVF_PART, OVF_WIDTHS and OVF_ONLY pick
// the tests as they picked the suite's parts. Firefox's browser is launched with the suite's port override (it refuses
// a few "bad" ports, 4190 among them), one per worker. The checks are the suite's own lines, with the same names. The
// suite already waited for the page (pw.quiet) or for the drop to rest; replaced: 150 ms before measuring a drag's
// start again (until the page is still). Left fixed, each with its reason: the keys' rhythm (40 or 90 ms between
// arrows, pressed while the drop still moves; every fourth is waited out), the drag's pace (12 ms a step) and the
// browsing's 400 ms pause, longer than the wheel's 250 ms latch, which is what is checked. The page errors and console
// errors of every test are checked together at the end of the run (line-reporter.mjs), in place of the suite's own
// "no console errors" line (under DIST=1 the served build's console errors are added to them here).
import { readFile } from 'node:fs/promises';
import { test as base, check, skip, withQ, engine, launch, docsError, recordConsole, pw } from '../fixtures.mjs';
import { WALK } from '../pages.mjs';

/* Firefox refuses a few "bad" ports (4190 is one); the override is harmless for any other port */
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
});

const ORIGIN = process.env.DIST ? 'http://satin-glass.test' : `${pw.ORIGIN}`;
/* the suite's language (Korean: the refused case reads '문서'), and its motion: reduced only where it asked */
const U = (id, own = 'lang=ko') => `${ORIGIN}/gallery/${withQ(own)}#/${id}`;
const DIST = new URL('../../../apps/docs/dist/', import.meta.url);
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', json: 'application/json', woff2: 'font/woff2' };
/* a page of its own, at the size given; under DIST=1, served from apps/docs/dist, and the console errors of that
   origin counted with the run's page errors (fixtures.mjs counts those from localhost), as the suite counted them */
const open = async (newPage, viewport, pageErrors) => {
  const p = await newPage({ viewport });
  if (process.env.DIST) p.on('console', (m) => { if (docsError(m, 'satin-glass.test')) recordConsole(m, pageErrors); });
  if (process.env.DIST) await p.context().route(`${ORIGIN}/**`, async (r) => {
    let path = new URL(r.request().url()).pathname.slice(1);
    if (!path || path.endsWith('/')) path += 'index.html';   /* a document is its folder's index.html */
    try { await r.fulfill({ body: await readFile(new URL(path, DIST)), contentType: TYPES[path.split('.').pop()] ?? 'application/octet-stream' }); } catch { await r.fulfill({ status: 404, body: '' }); }
  });
  return p;
};
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 650) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* waits until the drop has come to rest on the selected item (within 1 px of it, and under 0.2 px of movement for
   3 frames in a row — a spring's overshoot also pauses for a frame or two at its turning points) instead of a fixed
   pause: it adapts to a loaded machine (suites run side by side), where a fixed pause would sometimes check mid-move.
   A drop that never lands is caught by `max` (5 s: a loaded runner can take 2 s to draw the spring out); it resolves
   false then, and the checks below say so, rather than reading a drop still on its way as one that landed wrong. */
const still = (box, k, max = 5000) => box.evaluate((el, { k, max }) => new Promise((res) => {
  const t = el.querySelector(k.track), ind = t.querySelector(k.ind), t0 = performance.now();
  let last = null, calm = 0;
  const tick = () => {
    const r = ind.getBoundingClientRect(), now = [r.left, r.right, r.top, r.bottom, t.scrollLeft];
    const sel = t.querySelector(`${k.item}[${k.on}="true"]`)?.getBoundingClientRect();
    const on = !sel || (Math.abs(r.left - sel.left) <= 1 && Math.abs(r.right - sel.right) <= 1);
    calm = on && last && now.every((v, i) => Math.abs(v - last[i]) < 0.2) ? calm + 1 : 0; last = now;
    if (calm >= 3) res(true); else if (performance.now() - t0 <= max) requestAnimationFrame(tick);
  };
  /* its own deadline: a runner that draws no frame must not hold it until the test's time runs out */
  setTimeout(() => res(false), max);
  requestAnimationFrame(tick);
}), { k, max });
const lab = (p, sel) => p.locator(`[data-lab="${sel}"]`);

const SEG = { track: '.sg-segmented', item: '.sg-segmented__item', ind: '.sg-segmented__indicator', role: 'radio', on: 'aria-checked' };
const TAB = { track: '.sg-tabbar__track', item: '.sg-tabbar__item', ind: '.sg-tabbar__indicator', role: 'tab', on: 'aria-selected' };
const CASES = [
  ['many-seg-full', SEG], ['many-seg-360', SEG], ['many-seg-240', SEG], ['many-seg-disabled', SEG], ['many-seg-refused', SEG, { refused: 'doc' }],
  ['many-tabs-360-action', TAB], ['many-tabs-360', TAB], ['many-tabs-300-action', TAB], ['many-tabs-300-compact', TAB, { compact: true }],
];

/* geometry of one case, all in viewport pixels */
const state = (box, k) => box.evaluate((el, k) => {
  const t = el.querySelector(k.track), tr = t.getBoundingClientRect(), items = [...t.querySelectorAll(k.item)];
  const si = items.findIndex((x) => x.getAttribute(k.on) === 'true'), s = items[si]?.getBoundingClientRect(), i = t.querySelector(k.ind).getBoundingClientRect();
  return {
    selected: si, count: items.filter((x) => x.getAttribute(k.on) === 'true').length,
    dl: s ? +(i.left - s.left).toFixed(2) : NaN, dr: s ? +(i.right - s.right).toFixed(2) : NaN,
    visible: !!s && s.left >= tr.left - 1 && s.right <= tr.right + 1,
    scroll: Math.round(t.scrollLeft), scrollable: t.scrollWidth > t.clientWidth + 1,
    moreStart: t.hasAttribute('data-sg-more-start'), moreEnd: t.hasAttribute('data-sg-more-end'),
  };
}, k);
const lands = (s) => s.count === 1 && Math.abs(s.dl) <= 1.5 && Math.abs(s.dr) <= 1.5 && s.visible;
const fmt = (s) => `sel ${s.selected}, ind Δ ${s.dl}/${s.dr}, visible ${s.visible}, scroll ${s.scroll}`;

async function checkCase(p, id, k, opt = {}, vw, quick = false) {
  const box = lab(p, id), tag = `${id} @${vw}${quick ? ' rm' : ''}`;
  await box.scrollIntoViewIfNeeded();
  const items = box.locator(k.item), n = await items.count();
  const enabled = []; for (let i = 0; i < n; i++) if (!(await items.nth(i).isDisabled())) enabled.push(i);

  if (!quick) {
    /* size, containment, labels and names */
    const g = await box.evaluate((el, { k, compact }) => {
      const t = el.querySelector(k.track), tr = t.getBoundingClientRect(), br = el.getBoundingClientRect();
      const items = [...t.querySelectorAll(k.item)].map((it) => {
        const r = it.getBoundingClientRect(), lab = it.querySelector('[class$="__label"]'), icon = it.querySelector('svg')?.getBoundingClientRect();
        const text = lab?.textContent ?? '';
        const shown = lab && getComputedStyle(lab).display !== 'none' && lab.getBoundingClientRect().width > 1;   /* compact: visually hidden */
        return { w: r.width, h: r.height, text, cut: shown && lab.scrollWidth > lab.clientWidth + 1, iconW: icon?.width ?? null,
          iconHit: !!(icon && shown && lab.getBoundingClientRect().width > 0 && it.classList.contains('sg-segmented__item') && icon.right > lab.getBoundingClientRect().left + 0.5) };
      });
      return { trackIn: tr.left >= br.left - 0.5 && tr.right <= br.right + 0.5, trackH: tr.height, items, compact };
    }, { k, compact: !!opt.compact });
    const minW = Math.min(...g.items.map((x) => x.w)), minH = Math.min(...g.items.map((x) => x.h));
    const isTab = k === TAB;
    check(`${tag}: stays inside its box (track ${g.trackIn ? 'contained' : 'spills out'})`, g.trackIn);
    check(`${tag}: tap targets — items ≥ ${isTab ? 44 : 36} px wide${isTab ? ', ≥ 42 px tall' : ', control ≥ 30 px tall'}`,
      minW >= (isTab ? 44 : 36) - 0.5 && (isTab ? minH >= 41.5 : g.trackH >= 29.5), `min ${minW.toFixed(1)}×${minH.toFixed(1)}, track h ${g.trackH}`);
    /* short labels (what most segments and tabs have) are never cut; long ones may truncate with an ellipsis */
    const shortCut = g.items.filter((x) => x.cut && x.text.length <= (isTab ? 3 : 8)).map((x) => x.text);
    check(`${tag}: short labels read in full`, shortCut.length === 0, shortCut.join(', '));
    const squashed = g.items.filter((x) => x.iconW !== null && x.iconW < 15.5).length + g.items.filter((x) => x.iconHit).length;
    check(`${tag}: icons keep their size and do not overlap labels`, squashed === 0, `${squashed} squashed/overlapping`);
    let named = 0;
    /* (a tab's badge follows its label in its name, e.g. "저장한 장소 목록 3") */
    for (const it of g.items) named += (await box.getByRole(k.role, { name: new RegExp(`^${it.text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|\\s)`) }).count()) === 1 ? 1 : 0;
    check(`${tag}: every item keeps its accessible name`, named === g.items.length, `${named}/${g.items.length}`);
    const s0 = await state(box, k);
    check(`${tag}: initial selection is in view, indicator on it; ends fade only where items are hidden`,
      lands(s0) && (!s0.scrollable || s0.moreStart === s0.scroll > 2) && (s0.scrollable || (!s0.moreStart && !s0.moreEnd)), `${fmt(s0)} fade ${s0.moreStart}/${s0.moreEnd}`);
  }

  /* taps: every enabled item, left to right; disabled ones are ignored */
  const bad = [];
  const order = quick ? [enabled[enabled.length - 1], enabled[0], enabled[Math.floor(enabled.length / 2)]] : enabled;
  for (const i of order) {
    await items.nth(i).click(); const rest = await still(box, k);
    const s = await state(box, k), want = opt.refused ? -2 : i;
    if (want !== -2 && (s.selected !== i || !lands(s) || !rest)) bad.push(`#${i}: ${fmt(s)}${rest ? '' : ' (still moving after 5 s)'}`);
    /* refused: the tapped item is in view, the kept selection may be scrolled away — but the drop sits on it */
    if (want === -2 && !(rest && s.count === 1 && Math.abs(s.dl) <= 1.5 && Math.abs(s.dr) <= 1.5 && (await items.nth(s.selected).textContent()) === '문서')) bad.push(`#${i}: ${fmt(s)}${rest ? '' : ' (still moving after 5 s)'}`);
  }
  check(`${tag}: ${opt.refused ? 'taps on a refused value keep the selection (and the indicator) on it' : 'tap selects each item, indicator lands, item scrolled into view'}`, bad.length === 0, bad.slice(0, 3).join(' | '));
  if (!quick && enabled.length < n) {
    const d = n - enabled.length, dis = []; for (let i = 0; i < n; i++) if (!enabled.includes(i)) dis.push(i);
    await items.nth(dis[0]).click({ force: true }); await still(box, k);
    check(`${tag}: a disabled item ignores taps (${d} disabled)`, (await items.nth(dis[0]).getAttribute(k.on)) === 'false');
  }

  /* keyboard: Home, then → through every item (disabled ones skipped), End, ← */
  if (!opt.refused) {
    await box.locator(`${k.item}[${k.on}="true"]`).focus();
    await p.keyboard.press('Home'); const homeRest = await still(box, k);
    const sh = await state(box, k);
    const seen = [], landsEach = [];
    for (let j = 1; j < enabled.length; j++) {
      await p.keyboard.press('ArrowRight'); await p.waitForTimeout(quick ? 40 : 90);   // fixed: the keys' rhythm, pressed while the drop moves
      const s = await state(box, k); seen.push(s.selected);
      if (j % 4 === 0 || j === enabled.length - 1) { const rest = await still(box, k); const t = await state(box, k); if (!lands(t) || !rest) landsEach.push(`#${t.selected}: ${fmt(t)}${rest ? '' : ' (still moving after 5 s)'}`); }
    }
    check(`${tag}: keys — Home selects the first enabled item, → visits every enabled item in order, indicator lands`,
      sh.selected === enabled[0] && lands(sh) && homeRest && seen.join() === enabled.slice(1).join() && landsEach.length === 0, `home ${fmt(sh)}${homeRest ? '' : ' (still moving after 5 s)'}; seen ${seen.join(',')}; ${landsEach.join(' | ')}`);
    await p.keyboard.press('Home'); await still(box, k); await p.keyboard.press('End'); const endRest = await still(box, k);
    const se = await state(box, k);
    await p.keyboard.press('ArrowLeft'); const leftRest = await still(box, k);
    const sl = await state(box, k);
    const focusedOk = await p.evaluate((on) => document.activeElement?.getAttribute(on) === 'true', k.on);
    check(`${tag}: keys — End selects the last enabled item (scrolled into view), ← the one before, focus follows`,
      se.selected === enabled[enabled.length - 1] && lands(se) && endRest && sl.selected === enabled[enabled.length - 2] && lands(sl) && leftRest && focusedOk, `end ${fmt(se)}${endRest ? '' : ' (still moving after 5 s)'}; left ${fmt(sl)}${leftRest ? '' : ' (still moving after 5 s)'}`);
  }

  /* drag: from the selected item toward the far visible edge; then (scrolled to the end) back toward the start */
  const drag = async (fromSel, toFrac) => {
    /* the finger must go down on the selection: measured, then confirmed at that point (on a busy machine the page
       can still be settling a scroll between the measuring and the press) */
    let tb, sb, y, x0, x1;
    for (let n = 0; n < 3; n++) {
      tb = await box.locator(k.track).boundingBox(); sb = await box.locator(`${k.item}[${k.on}="true"]`).boundingBox();
      y = sb.y + sb.height / 2; x0 = sb.x + sb.width / 2; x1 = tb.x + tb.width * toFrac;
      if (await box.evaluate((el, { k, x, y }) => document.elementFromPoint(x, y)?.closest(k.item)?.getAttribute(k.on) === 'true', { k, x: x0, y })) break;
      await settle(p, 150); await still(box, k);   /* until the page is still (was: 150 ms first) */
    }
    /* what the pointer did, for the failure message: where it went down (item index or class), whether the drop was
       pressed (P) and dragging (D) at each step — a rare WebKit failure under load is not yet explained */
    await box.evaluate((el, k) => {
      const t = el.querySelector(k.track);
      window.__ev = [];
      if (window.__evOn) { window.__evTrack = t; return; }
      window.__evOn = true; window.__evTrack = t;
      for (const ty of ['pointerdown', 'pointerup', 'pointercancel']) addEventListener(ty, (e) => {
        const tr = window.__evTrack, it = e.target.closest?.('[data-sg-item]');
        window.__ev.push(`${ty.slice(7)}@${it && tr.contains(it) ? '#' + [...tr.querySelectorAll('[data-sg-item]')].indexOf(it) : String(e.target.className ?? e.target.nodeName).slice(0, 20)}${tr.hasAttribute('data-sg-pressing') ? ' P' : ''}${tr.hasAttribute('data-sg-dragging') ? ' D' : ''}`);
      }, true);
      addEventListener('pointermove', () => { const tr = window.__evTrack; if (tr.hasAttribute('data-sg-dragging') && !window.__ev.includes('dragging')) window.__ev.push('dragging'); }, true);
    }, k);
    await p.mouse.move(x0, y); await p.mouse.down();
    for (let s = 1; s <= 14; s++) { await p.mouse.move(x0 + ((x1 - x0) * s) / 14, y); await p.waitForTimeout(12); }   // fixed: the drag's pace
    /* which item is under the finger at release */
    const under = await box.evaluate((el, { k, x, y }) => { const h = document.elementFromPoint(x, y)?.closest(k.item); return [...el.querySelectorAll(k.item)].indexOf(h); }, { k, x: x1, y });
    await p.mouse.up(); const rest = await still(box, k);
    return { under, rest, s: await state(box, k), ev: (await p.evaluate(() => window.__ev)).join(' ') + (rest ? '' : ' (still moving after 5 s)') };
  };
  if (!opt.refused) {
    await box.locator(`${k.item}[${k.on}="true"]`).focus(); await p.keyboard.press('Home'); await still(box, k);
    const a = await drag(true, 0.82);
    const aOk = a.rest && lands(a.s) && (a.s.selected === a.under || (a.under >= 0 && (await items.nth(a.under).isDisabled())));
    await box.locator(`${k.item}[${k.on}="true"]`).focus(); await p.keyboard.press('End'); await still(box, k);
    const startScroll = (await state(box, k)).scroll;
    const c = await drag(true, 0.18);
    const cOk = c.rest && lands(c.s) && (c.s.selected === c.under || (c.under >= 0 && (await items.nth(c.under).isDisabled())));
    check(`${tag}: drag across the items — the drop lands on the item under the finger (also from a track scrolled by ${startScroll} px)`, aOk && cOk,
      `→ under #${a.under}: ${fmt(a.s)} [${a.ev}]; ← under #${c.under}: ${fmt(c.s)} [${c.ev}]`);
  } else {
    /* bring the kept selection into view (tapping other items may have scrolled it away), then drag it off */
    await box.locator(`${k.item}[${k.on}="true"]`).evaluate((e) => { const t = e.parentElement; t.scrollLeft = e.offsetLeft - 8; });
    await still(box, k);
    const a = await drag(true, 0.85);
    check(`${tag}: dragging a refused value — the drop returns to the kept selection`, a.rest && a.s.count === 1 && Math.abs(a.s.dl) <= 1.5 && Math.abs(a.s.dr) <= 1.5 && (await box.locator(`${k.item}[${k.on}="true"]`).textContent()) === '문서', `${fmt(a.s)}${a.rest ? '' : ' (still moving after 5 s)'}`);
  }
}

/* OVF_PART=checks: everything but browsing; OVF_PART=browse: only browsing — the runner puts browsing, which depends
   on real time between events, in its less crowded motion phase. OVF_WIDTHS=1280 OVF_ONLY=many-tabs-300-action:
   only these (while investigating one case). */
const PART = process.env.OVF_PART, runs = (part) => !PART || PART === part;
const WIDTHS = process.env.OVF_WIDTHS ? process.env.OVF_WIDTHS.split(',').map(Number) : [1280, 390, 320];
if (process.env.OVF_ONLY) CASES.splice(0, CASES.length, ...CASES.filter(([id]) => id === process.env.OVF_ONLY));

/* each width in a page of its own: the pages share nothing, and every wait is "until it rests" */
if (runs('checks')) for (const vw of WIDTHS) test(`lab @${vw}: every case`, async ({ newPage, pageErrors }) => {
  const p = await open(newPage, { width: vw, height: vw > 800 ? 900 : 760 }, pageErrors);
  await p.goto(U('lab')); await settle(p, 900);
  const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(`lab @${vw}: the page does not scroll sideways`, o <= 0, `overflow ${o}px`);
  for (const [id, k, opt] of CASES) await checkCase(p, id, k, opt, vw);
  const o2 = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check(`lab @${vw}: still no sideways page scroll after all the interaction`, o2 <= 0, `overflow ${o2}px`);
  if (vw === 1280) {
    /* showLabels={false}: icon tabs hide their label from sight but keep it as the name; a tab without an icon shows it */
    await p.goto(U('lab')); await settle(p, 700);
    const il = await p.evaluate(() => [...document.querySelectorAll('[data-lab="tabs-icons-text"] .sg-tabbar__item')].map((it) => ({
      icon: !!it.querySelector('svg'), w: it.querySelector('.sg-tabbar__label').getBoundingClientRect().width, name: it.textContent.trim() })));
    check('icons-only tab bar: icon tabs hide their label, the tab without an icon shows it, every tab keeps its name',
      il.length === 3 && il.filter((t) => t.icon).every((t) => t.w <= 1) && il.filter((t) => !t.icon).every((t) => t.w > 10) && il.every((t) => t.name.length > 0), JSON.stringify(il));
    /* the regular few-item controls still share the width equally (unchanged look) */
    await p.goto(U('navigation')); await settle(p, 700);
    const eq = await p.evaluate(() => { const ws = [...document.querySelector('.docs__page .sg-tabbar__track').querySelectorAll('.sg-tabbar__item')].map((t) => t.getBoundingClientRect().width); return { spread: Math.max(...ws) - Math.min(...ws), scroll: (() => { const t = document.querySelector('.docs__page .sg-tabbar__track'); return t.scrollWidth - t.clientWidth; })() }; });
    check('navigation page: a regular tab bar still has equal tabs and nothing to scroll', eq.spread < 1 && eq.scroll <= 1, JSON.stringify(eq));
  }
});

/* reduced motion: no animation, same landing */
if (runs('checks') && !process.env.OVF_ONLY) test('reduced motion @390: four cases', async ({ newPage, pageErrors }) => {
  const p = await open(newPage, { width: 390, height: 760 }, pageErrors);
  await p.goto(U('lab', 'lang=ko&rm=1')); await settle(p, 900);
  for (const [id, k, opt] of CASES.filter(([id]) => ['many-seg-360', 'many-seg-disabled', 'many-tabs-360-action', 'many-tabs-300-compact'].includes(id))) await checkCase(p, id, k, opt, 390, true);
});

/* browsing what is hidden, without choosing: a mouse wheel scrolls the strip sideways and hands over to the page at
   the end; a mouse drag that does not start on the selection pans the strip 1:1 and selects nothing; a click still
   selects.
   These checks depend on real time between events, as the component does: wheel events less than 300 ms apart are
   one gesture (core/overflow.ts LATCH), and a fling needs the release within 80 ms of the last move (core/bridge.ts).
   On a busy machine (suites side by side) the browser may deliver the test's events further apart than that — then
   the component rightly treats them as separate gestures and the check would test something else. So each gesture
   records its own event times in the page; one whose timing broke the premise is tried again (up to 3 times), and
   the check reports how many tries it took. A real fault fails all three; three tries whose events never came close
   enough together say nothing of the component, and fail as a timing check (fixtures.mjs). */
const GAP_WHEEL = 250, GAP_FLING = 70;
if (runs('browse') && !process.env.OVF_ONLY) for (const id of ['many-seg-360', 'many-tabs-360']) test(`browsing ${id}: wheel, pan, fling`, async ({ newPage, pageErrors }) => {
  const p = await open(newPage, { width: 1280, height: 900 }, pageErrors);
  await p.goto(U('lab')); await settle(p, 900);
  await p.evaluate(() => {
    window.__t = { wheel: [], move: [], up: [] };
    addEventListener('wheel', (e) => window.__t.wheel.push(e.timeStamp), { capture: true, passive: true });
    addEventListener('pointermove', (e) => { if (e.buttons) window.__t.move.push(e.timeStamp); }, true);
    addEventListener('pointerup', (e) => window.__t.up.push(e.timeStamp), true);
  });
  const resetTimes = () => p.evaluate(() => { window.__t.wheel = []; window.__t.move = []; window.__t.up = []; });
  const maxWheelGap = () => p.evaluate(() => { const a = window.__t.wheel; let m = 0; for (let i = 1; i < a.length; i++) m = Math.max(m, a[i] - a[i - 1]); return Math.round(m); });
  const releaseGap = () => p.evaluate(() => { const m = window.__t.move, u = window.__t.up; return m.length && u.length ? Math.round(u[u.length - 1] - m[m.length - 1]) : Infinity; });
  /* run a gesture until its timing held (pre() true), at most 3 times; returns the last result and the tries */
  const tries = async (fn) => { let r, n = 0; do { n++; r = await fn(); } while (!r.pre && n < 3); return { ...r, n }; };
  const note = (r) => (r.n > 1 ? ` (${r.n} tries: the browser delivered the events too far apart before)` : '') + (r.pre ? '' : ' — event timing never held');
  const t = p.locator(`[data-lab="${id}"] :is(.sg-segmented, .sg-tabbar__track)`).first();
  const st = () => t.evaluate((e) => ({ sl: Math.round(e.scrollLeft), max: e.scrollWidth - e.clientWidth,
    sel: [...e.querySelectorAll('[data-sg-item]')].findIndex((x) => x.getAttribute('aria-checked') === 'true' || x.getAttribute('aria-selected') === 'true') }));
  const y = () => p.evaluate(() => scrollY);
  /* the strip at its start, in view, the page still */
  const home = async () => { await t.evaluate((e) => { e.scrollLeft = 0; e.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await settle(p, 450); };

  /* one gesture over the strip: it scrolls sideways, and reaching the end does not hand over mid-gesture */
  const g1 = await tries(async () => {
    await home();
    const bx = await t.boundingBox(), y0 = await y();
    await p.mouse.move(bx.x + bx.width / 2, bx.y + bx.height / 2);
    await resetTimes();
    /* the first notch: read once the strip has moved, or after 200 ms (a fixed 120 ms read 0 on a CI runner's
       Firefox); a wait that long can split the gesture (250 ms), and the premise below sends it round again */
    await p.mouse.wheel(0, 100);
    await t.evaluate((e) => new Promise((r) => { const t0 = performance.now(); setTimeout(r, 200); const f = () => (e.scrollLeft > 0 || performance.now() - t0 > 200 ? r() : requestAnimationFrame(f)); f(); }));
    const one = await st(), y1 = await y();
    for (let k = 0; k < 30; k++) await p.mouse.wheel(0, 100);
    await settle(p, 300);
    /* the ease's last pixels: WebKit keeps scrollLeft whole, so its last sub-pixel steps write the same value and
       fire no scroll, which quiet reads as still (765 of 767 on a CI runner): wait for the end, up to 2 s */
    await t.evaluate((e) => new Promise((r) => { const t0 = performance.now(); setTimeout(r, 2000); const f = () => (e.scrollLeft >= e.scrollWidth - e.clientWidth - 1 || performance.now() - t0 > 2000 ? r() : requestAnimationFrame(f)); f(); }));
    const end = await st(), y2 = await y();
    return { one, end, d1: y1 - y0, d2: y2 - y0, y2, pre: (await maxWheelGap()) < GAP_WHEEL };
  });
  check(`${id}: the mouse wheel scrolls the strip sideways, and one gesture that reaches the end stays there (the page does not take over mid-gesture)${note(g1)}`,
    g1.pre && g1.one.sl > 0 && g1.d1 === 0 && g1.end.sl >= g1.end.max - 1 && g1.d2 === 0, `first ${g1.one.sl} (page ${g1.d1}), end ${g1.end.sl}/${g1.end.max} (page ${g1.d2})`, { timing: !g1.pre });
  /* after a pause, a new turn at the end scrolls the page (a pause is always longer than the latch) */
  await p.waitForTimeout(400);   // fixed: the pause is what is checked (longer than the wheel's 250 ms latch)
  for (let k = 0; k < 3; k++) await p.mouse.wheel(0, 100);
  await pw.until(p, (y2) => scrollY > y2, g1.y2, { max: 2000 });
  const y3 = await y();
  check(`${id}: after a pause, the next turn at the end scrolls the page`, y3 > g1.y2, `page ${g1.y2} → ${y3}`);

  /* a gesture that started on the page keeps scrolling the page when the strip passes under the pointer */
  const g3 = await tries(async () => {
    await home();
    const b3 = await t.boundingBox();
    await p.mouse.move(b3.x + b3.width / 2, b3.y - 60);
    await resetTimes();
    await p.mouse.wheel(0, 60); await p.mouse.move(b3.x + b3.width / 2, b3.y + b3.height / 2);
    const s4 = (await st()).sl, y4 = await y();
    await p.mouse.wheel(0, 60); await p.mouse.wheel(0, 60); await settle(p, 300);
    const s5 = (await st()).sl, y5 = await y();
    return { s4, s5, y4, y5, pre: (await maxWheelGap()) < GAP_WHEEL };
  });
  check(`${id}: a wheel gesture that started on the page keeps scrolling the page over the strip${note(g3)}`, g3.pre && g3.s5 === g3.s4 && g3.y5 > g3.y4, `strip ${g3.s4} → ${g3.s5}, page ${g3.y4} → ${g3.y5}`, { timing: !g3.pre });

  /* a mouse drag that starts off the selection pans the strip and chooses nothing; let go while moving, it coasts */
  const items = t.locator('[data-sg-item]');
  const g4 = await tries(async () => {
    await t.evaluate((e) => { e.scrollLeft = e.scrollWidth; e.scrollIntoView({ block: 'center', behavior: 'instant' }); }); await settle(p, 400);
    const b2 = await t.boundingBox(), before = await st();
    /* start on an item that is not the selection: the leftmost one in view */
    const startX = await items.evaluateAll((els, x) => { const s = els.find((e) => { const r = e.getBoundingClientRect(); return r.left >= x && e.getAttribute('aria-checked') !== 'true' && e.getAttribute('aria-selected') !== 'true'; }); const r = s.getBoundingClientRect(); return r.left + r.width / 2; }, b2.x);
    await resetTimes();
    await p.mouse.move(startX, b2.y + b2.height / 2); await p.mouse.down();
    await p.mouse.move(startX + 220, b2.y + b2.height / 2, { steps: 8 }); await p.mouse.up();
    const atRelease = (await st()).sl;
    await settle(p, 1200);
    return { before, atRelease, after: await st(), gap: await releaseGap(), pre: (await releaseGap()) < GAP_FLING };
  });
  check(`${id}: a mouse drag off the selection pans the strip and chooses nothing (not even the item it ends on)`, g4.after.sl < g4.before.sl - 150 && g4.after.sel === g4.before.sel, `scroll ${g4.before.sl} → ${g4.after.sl}, selection ${g4.before.sel} → ${g4.after.sel}`);
  check(`${id}: let go while moving, it coasts on and comes to rest (a fling)${note(g4)}`, g4.pre && (g4.after.sl < g4.atRelease - 20 || g4.after.sl === 0), `at release ${g4.atRelease} → at rest ${g4.after.sl}; release ${g4.gap} ms after the last move`, { timing: !g4.pre });
  const k = g4.after.sel === 1 ? 2 : 1;
  await items.nth(k).click(); await settle(p, 400);
  check(`${id}: a click still chooses`, (await st()).sel === k);
});

/* a selection that leaves no test (OVF_PART=browse with OVF_ONLY): the suite ran nothing and passed; so does this */
if (['browse', 'widths'].includes(PART) && process.env.OVF_ONLY) test('nothing selected', () => skip('overflow', `OVF_PART=${PART} with OVF_ONLY selects no case`));

/* ---------------------------------------------------------------- between the breakpoints */
/* Every page at widths that lie between the breakpoints of the library and the docs (359, 480, 520, 560, 600, 640, 720,
   760, 900, 960, 1240 px) and at 600, 640 and 700 px, where Charts was found to scroll sideways though it fitted at
   each width other suites use (R-559, #814, since fixed). One page is narrowed from width to width, as a window dragged by its edge; in
   English, whose words run longer: that finding was far smaller in Korean */
const BETWEEN = [1400, 1100, 930, 830, 740, 700, 680, 640, 620, 600, 580, 540, 500, 420, 340];
/* what reaches past the window with an issue of its own, passed over until it is closed: remove the entry with the fix.
   Each names one cell, by its demo, its row, its place in the row (both from 1) and the element, and how far it reaches
   at each width today; farther, at another width, another row's or another place's fails, as does anything else past
   the window beside it. An entry that matches nothing is printed, so none outlives its fix. None today: Charts' own
   is fixed (#814). One would read { page: 'charts', node: 'span.mini-list__num in small-interval, row 3, place 3',
   by: { 930: 35, 700: 12 }, issue: '#814' } */
const KNOWN_WIDE = [];
const SLACK = 2;   /* px, for another machine's fonts and rounding */
if (runs('widths') && !process.env.OVF_ONLY) for (const { id, url, ready } of WALK) test(`between the breakpoints, ${id}`, async ({ newPage, pageErrors }) => {
  const p = await open(newPage, { width: BETWEEN[0], height: 900 }, pageErrors);
  await p.goto(url(ORIGIN, withQ('lang=en')));
  for (const sel of [ready].flat()) await p.locator(sel).first().waitFor();
  const wide = [], passed = [], used = new Set();
  for (const w of BETWEEN) {
    await p.setViewportSize({ width: w, height: 900 });
    await settle(p);
    /* a chart measures its box and draws again a frame or more later: only what stays too wide counts */
    await pw.until(p, () => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1, null, { max: 1000 });
    /* every element that reaches past the window with nothing inside it that does (its boxes then follow from it), each
       by its demo, the row it is in and its place there; not one inside a box that scrolls or clips it */
    const o = await p.evaluate(() => {
      const d = document.documentElement, over = d.scrollWidth - d.clientWidth;
      if (over <= 1) return null;
      const cut = (e) => { for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).overflowX !== 'visible') return true; return false; };
      const past = new Set([...document.querySelectorAll('body *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right > d.clientWidth + 1 && !cut(e)));
      const by = {};
      for (const e of past) {
        if ([...past].some((x) => x !== e && e.contains(x))) continue;
        const nth = (x) => [...x.parentElement.children].indexOf(x) + 1, row = e.parentElement.closest('li, tr'), demo = e.closest('[data-demo]')?.dataset.demo ?? e.closest('section')?.id ?? '-';
        const k = `${e.tagName.toLowerCase()}${[...e.classList].map((c) => `.${c}`).join('')} in ${demo}${row ? `, row ${nth(row)}, place ${nth([...row.children].find((x) => x.contains(e)))}` : ''}`;
        /* two that read alike are two all the same */
        let one = k; for (let n = 2; one in by; n++) one = `${k} (${n})`;
        by[one] = Math.round(e.getBoundingClientRect().right - d.clientWidth);
      }
      return { over, by };
    });
    if (!o) continue;
    const all = Object.entries(o.by), most = Math.max(0, ...all.map(([, px]) => px));
    /* the page is wider than anything found: a source this cannot name */
    if (most < o.over - 1) wide.push(`${w} px: ${o.over} px too wide, ${most} of them accounted for`);
    for (const [what, px] of all) {
      const known = KNOWN_WIDE.find((k) => k.page === id && k.node === what), said = `${w} px: ${what} ${px} px past the window`;
      if (known && px <= (known.by[w] ?? -Infinity) + SLACK) { used.add(known); passed.push(`${said}, ${known.issue}`); }
      else wide.push(known ? `${said} (${known.issue}: ${known.by[w] ?? 0} known)` : said);
    }
  }
  if (passed.length) console.log(`  known: ${passed.join('; ')}`);
  for (const k of KNOWN_WIDE.filter((k) => k.page === id && !used.has(k))) console.log(`  known (${k.issue}, ${k.node}) but not seen: remove its entry`);
  check(`${id}: no sideways scroll at ${BETWEEN.length} widths from ${BETWEEN.at(-1)} to ${BETWEEN[0]} px`, wide.length === 0, wide.join('; '));
});
