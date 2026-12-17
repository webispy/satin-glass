// Target size (design-language.md 4. 접근성, 누르는 영역; WCAG 2.5.8). Every pointer target the docs pages and open
// panels show has a hit area that holds a 24 × 24 px square, or passes the spacing exception: a 24 px circle centred
// on the bounding box of its hit area overlaps no other target and no other small target's circle (touching is
// allowed). A target in a line of text (a link in a sentence) is exempt. So is a target placed by data where keeping
// the scale leaves no room (WCAG 2.5.8's essential exception, design-language.md 4), and only SpanChart's: a bar's hit
// area (button.sg-spanchart__hit) under 24 px that shares an edge with a neighbouring bar's on its level (#531). It is
// still checked: the pointer reaches pixels of its own, it overlaps no other bar's hit area, it is 1 px wide and 24 px
// tall at least, it has no free side it could grow on (each meets another bar's or the plot's edge), and it is a named
// button the keys can reach (tabindex 0 or -1, with one tab stop in its chart).
// A target whose element box is under 24 px either way is measured by hit-testing, not read from boxes: every pixel
// around it is asked which element the pointer would reach there (elementFromPoint), so a ::before that widens it, a
// neighbour that covers part of it, a transform, a clip and a rounded corner all count as the browser draws them. A
// box of 24 px or more is trusted (hit-testing every target would take many times as long), as is the pitch of the
// rows of a list beyond those in view (they repeat the ones measured). A native checkbox, radio or range input that is
// drawn by its label counts as the label, unless it is disabled.
// Targets are read in each page's main area (the docs' own sidebar and header are left out) and in open panels.
// A disabled target, an inert one and one hidden by a clipping or scrolling ancestor are left out.
// Runs on every docs page the router knows, at desktop and phone width (light only: the sizes are the same in every
// theme); then with a menu, a popover, a sheet, an action sheet, a drawer, a select list, a combobox list with chips
// and a time panel open, at both widths, measured where they are (nothing is scrolled while a panel is open).
// Fixtures first (with WIDTH 1280): two small targets too close, and dots whose widened hit areas overlap, must fail;
// an isolated small target, two that only touch, dots widened by their ::before, links in a sentence (marked up or
// not) must pass, and links on a line of their own are not exempt. Every page but the colour specimens must show
// targets, and the pointer must reach some in each open panel: a check that measures nothing proves nothing.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/target-size.spec.mjs (the run has it in Chromium, once at each
//   width: WIDTH=1280 and WIDTH=390); or by hand against a served docs build, one case:
//   WIDTH=390 npx playwright test --config tests/e2e/playwright.config.mjs spec/target-size -g 'drawer open'
//   (WIDTH=1280|390 runs that width alone, both when unset. The panels are found by their Korean names, as the suite
//   found them: E2E_LANG=ko, which the run sets. Q for settings: Q='?rt=1'; every test names its theme, so Q's theme
//   and contrast are left out, as are its motion and language)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the fixtures are a test; each width
// the suite walked every page at, on a page of its own, is a test, with a time limit set from the pages (20 s each, 5
// minutes at least); each panel at each width is a test on a page of its own. The checks are the suite's own lines,
// with the same names. The two counts over the walks (targets measured, small targets checked) are a last test: each
// walk leaves its counts in the run's output folder, which Playwright empties as it starts, and a walk that left none
// is named there. A WIDTH that is neither width fails, as a test, as the suite's file did. Every fixed wait went: the
// 500 ms after the fixtures' page loaded, and the 600 ms after a page or a panel's page mounted, are a wait for the
// page to be mounted and still (pw.quiet, 3 s at most, as edge.spec.mjs's settle). The page errors of every test are
// checked together at the end of the run (line-reporter.mjs).
import { test, check, withQ, pw, hook } from '../fixtures.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PAGES, NARROWED } from '../pages.mjs';
/* A2UI's replay adds its form 250 ms after the page mounts (apps/docs/src/a2ui/fixtures.ts), which the suite's fixed
   wait covered: its controls are waited for, 5 s at most (a page without the replay passes at once) */
const replayed = (p) => p.waitForFunction(() => { const r = document.querySelector('.a2ui-replay'); return !r || !!r.querySelector('.a2ui-replay__surface :is(input, button, textarea)'); }, null, { timeout: 5000 }).then(() => {}, () => {});

const THEME = ['mode', 'hc'];
/* pages that show no pointer target: the colour specimens */
const NO_TARGETS = ['colors'];
/* WIDTH=1280 or 390 runs that width alone (the runner runs the two side by side); the fixtures run with 1280 */
const WIDTHS = [[1280, 900], [390, 844]].filter(([w]) => !process.env.WIDTH || String(w) === process.env.WIDTH);
if (!WIDTHS.length) test('WIDTH', () => { throw new Error(`WIDTH=${process.env.WIDTH}: 1280 or 390`); });
/* until the page has answered (pw.quiet), where the suite waited a fixed time: 3 s at most */
const rest = async (p) => { await replayed(p); return pw.quiet(p, { max: 3000 }); };
const URL_ = (page) => `${pw.GALLERY}/${withQ('mode=light&rm=1', THEME)}#/${page}`;
/* the counts each walk leaves for the last test: in the run's output folder (one per run, emptied as it starts) */
const tally = () => join(test.info().project.outputDir, 'target-size-tally');

/* runs in the page: { bad: [described failures], targets, reached, small, unreached } for the targets under `roots`.
   `still`: no scrolling (a panel is open, and scrolling the page would move it a frame later); a target not wholly in
   view is then left out */
function measure({ roots, MIN, still = false }) {
  const SEL = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=switch], [role=checkbox], [role=radio], [role=slider], [role=spinbutton], [role=option], [role=menuitem], [role=menuitemcheckbox], [role=menuitemradio], [role=gridcell][tabindex], [role=treeitem], [role=separator][tabindex], .sg-wheel__item:not([data-disabled])';
  const EPS = 0.01;
  const name = (el) => {
    const cls = [...el.classList].filter((c) => c.startsWith('sg-')).slice(0, 2).join('.') || el.tagName.toLowerCase();
    return `${cls} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  };
  const live = (el) => {
    const cs = getComputedStyle(el);
    if (cs.visibility !== 'visible' || cs.display === 'none') return false;
    if (el.closest('[inert]')) return false;
    return !el.matches(':disabled, [aria-disabled="true"]');
  };
  /* not cut away by an ancestor that clips or scrolls (a row scrolled out of a list, a slide off its strip). The
     root does not clip at its own box, nor does the body while the root's overflow is visible: theirs is the
     window's (a scroll lock's `overflow: hidden` on the body too), and a panel fixed to the window is not cut by a
     body as tall as the window that the page has scrolled past. The window itself is `whole`'s to check */
  const rootCs = getComputedStyle(document.documentElement), rootVisible = rootCs.overflowX === 'visible' && rootCs.overflowY === 'visible';
  const inView = (el) => {
    const r = el.getBoundingClientRect();
    for (let a = el.parentElement; a; a = a.parentElement) {
      if (a === document.documentElement || (a === document.body && rootVisible)) continue;
      const cs = getComputedStyle(a);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = a.getBoundingClientRect();
      if (r.right <= q.left || r.left >= q.right || r.bottom <= q.top || r.top >= q.bottom) return false;
    }
    return true;
  };
  /* a target in a line of text: laid out inline, with words of its block (marked up or not) beside it on one of its
     lines */
  const inText = (el) => {
    if (getComputedStyle(el).display !== 'inline') return false;
    const mine = [...el.getClientRects()];
    let block = el.parentElement;
    while (block && getComputedStyle(block).display.startsWith('inline')) block = block.parentElement;
    const walk = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      /* words of the sentence, not another target's label */
      if (n.parentElement.closest(SEL) || !/[\p{L}\p{N}]/u.test(n.textContent)) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      if ([...range.getClientRects()].some((t) => mine.some((m) => t.bottom > m.top + 1 && t.top < m.bottom - 1))) return true;
    }
    return false;
  };
  const found = new Set();
  for (const root of document.querySelectorAll(roots)) for (const el of root.querySelectorAll(SEL)) {
    /* a native input drawn by its label (a switch, checkbox, radio, slider): the label takes the pointer */
    const label = el.matches('input[type=checkbox], input[type=radio], input[type=range]') && el.closest('label');
    if (label && !live(el)) continue;
    found.add(label || el);
  }
  const targets = [...found].filter((el) => live(el) && el.getClientRects().length && inView(el)).map((el) => ({ el, exempt: inText(el) }));
  const index = new Map(targets.map((t, i) => [t.el, i]));
  /* the target a point reaches: the innermost one the hit element is in */
  const owner = (node) => { for (let n = node; n; n = n.parentElement) if (index.has(n)) return index.get(n); return -1; };
  const related = (a, c) => a.contains(c) || c.contains(a);

  /* a SpanChart bar whose hit area was split with a neighbour's on its level (#531): its box shares an edge with
     another bar's at the same height. The problems that still count against it, or null when it is not one */
  const placedByData = (el) => {
    if (!el.matches('button.sg-spanchart__hit')) return null;
    const plot = el.closest('.sg-spanchart__plot');
    if (!plot) return null;
    const r = el.getBoundingClientRect(), pr = plot.getBoundingClientRect(), near = (a, c) => Math.abs(a - c) <= 0.5;
    const others = [...plot.querySelectorAll('button.sg-spanchart__hit')].filter((o) => o !== el && o.style.visibility !== 'hidden').map((o) => ({ o, q: o.getBoundingClientRect() }));
    const level = others.filter(({ q }) => near(q.top, r.top) && near(q.bottom, r.bottom));
    const shares = (x, side) => level.some(({ q }) => near(side === 'left' ? q.right : q.left, x));
    if (!shares(r.left, 'left') && !shares(r.right, 'right')) return null;
    const why = [];
    for (const { o, q } of others) if (r.left < q.right - 0.05 && q.left < r.right - 0.05 && r.top < q.bottom - 0.05 && q.top < r.bottom - 0.05) why.push(`overlaps ${name(o)}`);
    if (r.width < 0.99) why.push(`${r.width.toFixed(2)} px wide`);
    if (r.height < MIN - 0.1) why.push(`${r.height.toFixed(1)} px tall`);
    /* narrowed only as far as it had to be: no side free to grow (each meets another bar's or the plot's edge) */
    if (r.width < MIN - 0.1 && !((shares(r.left, 'left') || near(r.left, pr.left)) && (shares(r.right, 'right') || near(r.right, pr.right)))) why.push('could grow to 24 px on a free side');
    if (!(el.getAttribute('aria-label') ?? '').trim()) why.push('has no name');
    if (el.tabIndex !== 0 && el.tabIndex !== -1) why.push('is not in the keys\' reach (tabindex 0 or -1)');
    if (!plot.querySelector('button.sg-spanchart__hit[tabindex="0"]:not(:disabled)')) why.push('its chart has no tab stop');
    return why;
  };
  /* the small ones: an element box under 24 px either way (one widened by a ::before is measured, not trusted) */
  const small = targets.filter((t) => { const r = t.el.getBoundingClientRect(); return !t.exempt && (r.width < MIN || r.height < MIN); });
  const bad = [], fails = [];
  let unreached = 0;
  /* the box a ::before or ::after positioned against the element may add (a page dot's 24 × 28), read from its
     computed size and offsets: it only sizes the window sampled, the pixels themselves are hit-tested */
  const px = (v) => parseFloat(v) || 0;
  const reachOf = (el, r) => {
    let { left, top, right, bottom } = r;
    const ecs = getComputedStyle(el);
    if (ecs.position === 'static') return { left, top, right, bottom };
    for (const pseudo of ['::before', '::after']) {
      const cs = getComputedStyle(el, pseudo);
      if (cs.content === 'none' || cs.content === 'normal' || cs.display === 'none' || cs.position !== 'absolute') continue;
      const extra = (a, c) => (cs.boxSizing === 'border-box' ? 0 : px(cs[`padding${a}`]) + px(cs[`padding${c}`]) + px(cs[`border${a}Width`]) + px(cs[`border${c}Width`]));
      const x = r.left + px(ecs.borderLeftWidth) + px(cs.left), y = r.top + px(ecs.borderTopWidth) + px(cs.top);
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x + px(cs.width) + extra('Left', 'Right')); bottom = Math.max(bottom, y + px(cs.height) + extra('Top', 'Bottom'));
    }
    return { left, top, right, bottom };
  };
  /* past that, the circle's reach (half of 24) and a pixel of rounding */
  const PAD = MIN / 2 + 1;
  /* each one measured in the middle of its scrolling areas, clear of a sticky header that a row can pass under */
  const whole = (q) => q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight;
  const middle = (el) => { if (!still) el.scrollIntoView({ block: 'center', inline: 'center' }); };
  for (const s of small) {
    middle(s.el);
    const r = s.el.getBoundingClientRect(), e = reachOf(s.el, r);
    if (still && !whole(e)) { unreached++; continue; }
    const x0 = Math.max(0, Math.floor(e.left - PAD)), x1 = Math.min(innerWidth, Math.ceil(e.right + PAD));
    const y0 = Math.max(0, Math.floor(e.top - PAD)), y1 = Math.min(innerHeight, Math.ceil(e.bottom + PAD));
    const me = index.get(s.el), W = x1 - x0, H = y1 - y0;
    const grid = new Int32Array(W * H).fill(-1);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) grid[y * W + x] = owner(document.elementFromPoint(x0 + x + 0.5, y0 + y + 0.5));
    let l = Infinity, t = Infinity, rr = -Infinity, bb = -Infinity;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (grid[y * W + x] === me) { l = Math.min(l, x); t = Math.min(t, y); rr = Math.max(rr, x + 1); bb = Math.max(bb, y + 1); }
    const data = placedByData(s.el);
    if (l === Infinity) { if (data) bad.push(`${name(s.el)}: placed by data, but the pointer reaches none of it`); else unreached++; continue; }
    s.reached = true;
    /* placed by data: reached, and checked for overlap, width and keys instead of 24 px or the spacing */
    if (data) { for (const w of data) bad.push(`${name(s.el)} (placed by data): ${w}`); continue; }
    /* a 24 × 24 square of its own pixels: a summed-area table over the window */
    const S = new Int32Array((W + 1) * (H + 1));
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) S[(y + 1) * (W + 1) + x + 1] = (grid[y * W + x] === me ? 1 : 0) + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
    let square = false;
    for (let y = t; y + MIN <= bb && !square; y++) for (let x = l; x + MIN <= rr; x++) {
      if (S[(y + MIN) * (W + 1) + x + MIN] - S[y * (W + 1) + x + MIN] - S[(y + MIN) * (W + 1) + x] + S[y * (W + 1) + x] === MIN * MIN) { square = true; break; }
    }
    if (square) continue;
    /* the spacing exception: the circle on the hit area's bounding box meets no pixel of another target */
    const cx = (l + rr) / 2, cy = (t + bb) / 2, R = MIN / 2;
    let meets = -1;
    for (let y = 0; y < H && meets < 0; y++) for (let x = 0; x < W; x++) {
      const o = grid[y * W + x];
      if (o < 0 || o === me || related(targets[o].el, s.el)) continue;
      const dx = Math.max(x - cx, 0, cx - (x + 1)), dy = Math.max(y - cy, 0, cy - (y + 1));
      if (Math.hypot(dx, dy) < R - EPS) { meets = o; break; }
    }
    const size = `${rr - l}×${bb - t}`;
    if (meets >= 0) bad.push(`${name(s.el)} ${size}: its 24 px circle meets ${name(targets[meets].el)}`);
    /* the circle's centre kept against the element's own box: scrolling the next one into view may move this one */
    else fails.push({ s, size, ox: x0 + cx - r.left, oy: y0 + cy - r.top });
  }
  /* and no other small target's circle: each pair compared with the first in view, and only while the pointer can
     reach both centres (a row scrolled under a sticky header is not a target there) */
  const centre = (f) => { const q = f.s.el.getBoundingClientRect(); return [q.left + f.ox, q.top + f.oy]; };
  const reach = (f, [x, y]) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && owner(document.elementFromPoint(x, y)) === index.get(f.s.el);
  for (const a of fails) {
    middle(a.s.el);
    const ca = centre(a);
    if (!reach(a, ca)) continue;
    for (const c of fails) {
      if (a === c || related(a.s.el, c.s.el)) continue;
      const cc = centre(c);
      if (Math.hypot(ca[0] - cc[0], ca[1] - cc[1]) < MIN - EPS && reach(c, cc)) { bad.push(`${name(a.s.el)} ${a.size}: its 24 px circle overlaps the circle of ${name(c.s.el)}`); break; }
    }
  }
  /* the targets the pointer was found to reach: a small one by its pixels, any other at the centre of its box */
  const reached = targets.filter((t) => t.reached || (!small.includes(t) && (() => { const q = t.el.getBoundingClientRect(); const x = (q.left + q.right) / 2, y = (q.top + q.bottom) / 2; return x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && owner(document.elementFromPoint(x, y)) === index.get(t.el); })())).length;
  return { bad, targets: targets.length, reached, small: small.length, unreached };
}
const MIN = 24;

/* the panel up and still: the selector shown, and no animation running */
const settle = (p, sel) => p.waitForFunction((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length) && document.getAnimations().every((a) => a.playState !== 'running'), sel, { timeout: 5000 }).then(() => true, () => false);

/* ---------------------------------------------------------------- fixtures: the check catches what it is for */
if (WIDTHS.some(([w]) => w === 1280)) test('fixtures', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(URL_('overview')); await p.waitForSelector('main .docs__page > *'); await rest(p);
  const fixture = async (html) => {
    await p.evaluate((h) => { document.getElementById('ts-fixture')?.remove(); const d = document.createElement('div'); d.id = 'ts-fixture'; d.style.cssText = 'position:fixed;left:40px;top:40px;width:400px;padding:40px;background:#fff;z-index:99999'; d.innerHTML = h; document.body.append(d); }, html);
    return p.evaluate(measure, { roots: '#ts-fixture', MIN });
  };
  const btn = (gap = 0) => `<button style="width:20px;height:20px;padding:0;border:0;box-sizing:border-box;vertical-align:top;margin-left:${gap}px">x</button>`;
  let r = await fixture(btn() + btn(2));
  check('fixture: two 20 px targets 22 px apart, centre to centre (their circles overlap), fail', r.bad.length > 0, JSON.stringify(r));
  r = await fixture(btn() + btn(4));
  check('fixture: two 20 px targets 24 px apart (their circles touch) pass', r.bad.length === 0 && r.small === 2, JSON.stringify(r));
  r = await fixture(btn());
  check('fixture: one 20 px target with room around it passes', r.bad.length === 0 && r.small === 1, JSON.stringify(r));
  /* page dots: drawn 7 px, a ::before 24 × 28 around each */
  const dots = (gap) => `<style>#ts-fixture .row{display:flex;gap:${gap}px}#ts-fixture .d{position:relative;width:7px;height:7px;padding:0;border:0}#ts-fixture .d::before{content:"";position:absolute;inset-block:-10.5px;inset-inline:-8.5px}</style><div class="row"><button class="d"></button><button class="d"></button><button class="d"></button></div>`;
  r = await fixture(dots(17));
  check('fixture: 7 px dots 24 px apart, widened to 24 × 28 by their ::before, pass', r.bad.length === 0 && r.small === 3, JSON.stringify(r));
  r = await fixture(dots(6));
  check('fixture: 7 px dots 13 px apart whose ::before overlap fail', r.bad.length > 0, JSON.stringify(r));
  r = await fixture('<p>Read the <a href="#x">guide</a> and the <a href="#y">notes</a> first.</p>');
  check('fixture: links in a sentence are exempt', r.bad.length === 0 && r.small === 0 && r.targets === 2, JSON.stringify(r));
  r = await fixture('<p><strong>Read</strong> <a href="#x">the guide</a><em> first</em></p>');
  check('fixture: a link in a marked-up sentence is exempt', r.small === 0 && r.targets === 1, JSON.stringify(r));
  r = await fixture('<p>Choose one:<br><a href="#x">a</a> <a href="#y">b</a></p>');
  check('fixture: links on a line of their own are not exempt', r.small === 2, JSON.stringify(r));
  /* SpanChart's split hit areas (#531): exempt only when they share an edge and have no free side, and still checked */
  const bars = (specs, w = 400) => `<div class="sg-spanchart__plot" style="position:relative;width:${w}px;height:24px">${specs.map(([x, bw, tab = -1, lab = 'bar', h = 24]) => `<button class="sg-spanchart__hit" tabindex="${tab}" ${lab !== null ? `aria-label="${lab}"` : ''} style="position:absolute;left:${x}px;top:0;width:${bw}px;height:${h}px;padding:0;border:0;background:#ddd"></button>`).join('')}</div>`;
  r = await fixture(bars([[0, 10, 0], [10, 6], [16, 24]]));
  check('fixture: SpanChart hit areas split at a shared edge, no side free (10 px, 6 px), pass, placed by data', r.bad.length === 0 && r.small === 2, JSON.stringify(r));
  r = await fixture(bars([[0, 10, 0], [10, 10], [4, 4]]));
  check('fixture: SpanChart hit areas that overlap fail', r.bad.length > 0, JSON.stringify(r));
  r = await fixture(bars([[40, 10, 0], [50, 10]]));
  check('fixture: SpanChart hit areas that share an edge but could grow on a free side fail', r.bad.length > 0, JSON.stringify(r));
  r = await fixture(bars([[0, 10, 0], [14, 10]]));
  check('fixture: SpanChart hit areas under 24 px that do not meet are held to the spacing rule, and fail', r.bad.length > 0, JSON.stringify(r));
  r = await fixture(bars([[0, 10, 0, ' '], [10, 24]]));
  check('fixture: a SpanChart hit area with a blank name fails', r.bad.length > 0, JSON.stringify(r));
  r = await fixture(bars([[0, 10], [10, 24]]));
  check('fixture: SpanChart hit areas with no tab stop in their chart fail', r.bad.length > 0, JSON.stringify(r));
  r = await fixture(bars([[0, 10, 0, 'bar', 10], [10, 24, -1, 'bar', 10]]));
  check('fixture: SpanChart hit areas under 24 px tall fail', r.bad.length > 0, JSON.stringify(r));
});

/* ---------------------------------------------------------------- every page, at desktop and phone width */
for (const [w, h] of WIDTHS) test(`every page @${w}`, async ({ newPage }) => {
  test.setTimeout(Math.max(5 * 60_000, PAGES.length * 20_000));
  let total = 0, smallTotal = 0;
  const p = await newPage({ viewport: { width: w, height: h } });
  for (const page of PAGES) {
    await p.goto('about:blank'); await p.goto(`${pw.GALLERY}/${withQ('mode=light&rm=1', THEME)}#/${page}`);
    /* this page in main, not the last one kept while it loads, nor the boundary that says it failed */
    const mounted = await p.waitForFunction((id) => document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && document.querySelector('main .docs__page:not([role=alert])')?.childElementCount > 0, page, { timeout: 10000 }).then(() => true, () => false);
    if (!mounted) { check(`target size · ${page} · ${w}: the page mounted in main within 10 s`, false); continue; }
    await rest(p); await p.mouse.move(w - 1, h - 1);
    const r = await p.evaluate(measure, { roots: 'main .docs__page', MIN });
    total += r.targets; smallTotal += r.small;
    check(`target size · ${page} · ${w} (${r.targets} targets, ${r.small} under 24 px${r.unreached ? `, ${r.unreached} the pointer cannot reach` : ''})`, r.bad.length === 0 && (r.targets > 0 || NO_TARGETS.includes(page)), r.targets === 0 && !NO_TARGETS.includes(page) ? 'nothing measured' : r.bad.slice(0, 5).join(' ;; ') + (r.bad.length > 5 ? ` … (+${r.bad.length - 5})` : ''));
  }
  mkdirSync(tally(), { recursive: true });
  writeFileSync(join(tally(), `${w}.json`), JSON.stringify({ total, smallTotal }));
});
/* the counts over the walks hold only when every page is walked */
if (WIDTHS.length) test('the counts over the walks', () => {
  let total = 0, smallTotal = 0;
  const missing = [];
  for (const [w] of WIDTHS) {
    try { const t = JSON.parse(readFileSync(join(tally(), `${w}.json`), 'utf8')); total += t.total; smallTotal += t.smallTotal; } catch { missing.push(`@${w}`); }
  }
  /* a walk that left no counts fails both: partial totals prove nothing about the run */
  const gap = missing.length ? ` (no counts from the walks ${missing.join(', ')}: they did not end)` : '';
  if (!NARROWED) {
    check('targets were measured across the pages', total > 500 * WIDTHS.length && !missing.length, `${total}${gap}`);
    check('small targets were checked', smallTotal > 10 * WIDTHS.length && !missing.length, `${smallTotal}${gap}`);
  } else console.log(`(E2E_PAGES: ${PAGES.join(', ')}) ${total} targets, ${smallTotal} under 24 px`);
});

/* ---------------------------------------------------------------- with panels open, at both widths */
/* a demo on the page, to find its openers in by role and hook (#39) */
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
const open = async (newPage, w, h, page, name, click, panel) => {
  const p = await newPage({ viewport: { width: w, height: h } });
  await p.goto(URL_(page)); await p.waitForSelector('main .docs__page > *'); await rest(p);
  await click(p);
  const up = await settle(p, panel);
  /* the panel's own targets must be measured; its neighbours on the page count too (a combobox's chips beside its
     list), where the pointer can still reach them */
  const own = (await p.evaluate(measure, { roots: '.sg-portal', MIN, still: true })).reached;
  const r = await p.evaluate(measure, { roots: '.sg-portal, main .docs__page', MIN, still: true });
  check(`target size · ${name} open · ${w} (${own} reached in the panel, ${r.small} under 24 px in all)`, up && r.bad.length === 0 && own > 0, !up ? `${panel} did not settle` : own === 0 ? 'the pointer reached nothing in the panel' : r.bad.slice(0, 5).join(' ;; '));
};
for (const [w, h] of WIDTHS) {
  test(`menu open @${w}`, ({ newPage }) => open(newPage, w, h, 'overlays', 'menu', (p) => hook(demo(p, 'menu-popover'), 'button', 'directions').click(), '.sg-portal .sg-menu'));
  test(`popover open @${w}`, ({ newPage }) => open(newPage, w, h, 'overlays', 'popover', (p) => p.locator('main [data-case="info"]').click(), '.sg-portal .sg-popover'));
  test(`sheet open @${w}`, ({ newPage }) => open(newPage, w, h, 'overlays', 'sheet', (p) => p.locator('main [data-case="edit-place"]').click(), '.sg-portal .sg-sheet'));
  test(`action sheet open @${w}`, ({ newPage }) => open(newPage, w, h, 'overlays', 'action sheet', (p) => hook(demo(p, 'dialogs-sheets'), 'button', 'share-options').click(), '.sg-portal .sg-actionsheet'));
  test(`drawer open @${w}`, ({ newPage }) => open(newPage, w, h, 'overlays', 'drawer', (p) => hook(demo(p, 'drawer'), 'button', 'open-filters').click(), '.sg-portal .sg-drawer'));
  test(`select list open @${w}`, ({ newPage }) => open(newPage, w, h, 'selection', 'select list', (p) => p.locator('.sg-select').first().click(), '.sg-portal [role=listbox]'));
  test(`combobox list with chips open @${w}`, ({ newPage }) => open(newPage, w, h, 'selection', 'combobox list with chips', (p) => p.locator('.sg-combobox:has(.sg-combobox__chip) input').first().click(), '.sg-portal [role=listbox]'));
  test(`time panel open @${w}`, ({ newPage }) => open(newPage, w, h, 'selection', 'time panel', (p) => hook(demo(p, 'time'), 'button', 'meet').click(), '.sg-portal .sg-wheel'));
}
