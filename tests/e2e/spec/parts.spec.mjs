// The small parts no other suite checks, each on a docs page that shows it:
//   CardMedia (Lists, the place card): an image the card's full width at 16:10, its picture loaded, decorative
//     (alt "") inside a card that is one button.
//   ScrollFade (Navigation): with the list scrolled, a fade held across each end of the scrolling area over the
//     rows, from the page's background to transparent, hidden from assistive technology and letting presses through:
//     28 px at the top (the size when none is set); at the bottom, under a floating tab bar 12 px off the edge, sized
//     (--sg-scroll-fade-size) to reach 40 px past the bar, the bar inside its width and in front of it (#201). Each
//     end's switch removes its fade and brings it back without moving the list or changing its height; scrolled to
//     the end, the last row clears the bottom fade; the scrolling area is a named region that takes focus. No solid
//     part unless set: the third switch (--sg-scroll-fade-solid) makes the bottom fade the page's background up to
//     the bar's top edge, leaving the top fade and the list as they were, and off again takes it away.
//     (Showcase): the phone's fade is a bottom ScrollFade, last in the screen, from the page's background to clear,
//     at the screen's bottom edge, reaching 40 px past the tab bar 18 px off it, solid up to the bar's top edge,
//     behind the bar, at the start and scrolled.
//   Glass, clear and tinted (Showcase, the distance labels on the photos; #600): the tint goes into the clear (dark)
//     fill, not the regular one, which is white in the light themes. In each of the four themes every card has its
//     label, tinted, in opaque white ink, its fill the clear fill with 16 % of its tint; and the ink reaches 4.5:1,
//     7:1 in high contrast, against that fill drawn over each pixel of the photo under the label (the fill alone:
//     the label's blur, depth, grain and rim are not in it; 1.6–3.2:1 in the light theme before, 1.1–1.3:1 in light
//     high contrast).
//   BadgeAnchor (Lists): the badge straddles the top-right corner of what it marks and does not widen it.
//   StatusDot (Lists): a 12 px mark centred on its line, in a row and inline in a line of text, and 12 px in a
//     ListItem's leading slot; the six states shown draw six shapes (ring, ring and dot, disc and tick, disc and
//     exclamation, a square with no ring for stopped, a dashed ring for unknown), and drawn by the engine at ten times
//     their size the square is square and the ring has eight dashes, one at the top; a running ring breathes in
//     opacity only (1, 0.5, 1 at 0, 1 and 2 s; size and dot fixed), every other mark is still, and with
//     reduced motion holds still at full strength; in forced colours every mark takes the text colour and the tick
//     the background's (Chromium); in each of the four themes the tick and the exclamation reach 3:1 on their discs and
//     the rings 3:1 on the surface; hidden from assistive technology beside the row's words, named when it stands alone.
//   ChipGroup (Inputs): at 390 px the chips wrap onto more lines, 8 px apart, under the title that names the group;
//     Tab enters at the chosen chip, → and ↓ move and choose in order across the line break, End skips the disabled
//     last chip, Tab leaves the group; a click on another chip chooses it.
//   CardHeader (Dashboard, the daily chart's card): at 1280 and 390 px, the title is a heading (h3) at the start, the
//     description under it, and the actions (its metric control, shown) at the end, without covering the title or
//     overflowing the header or the card. With longer words (#548), ko and en: in a 300 px card the title is one line
//     across the row and the actions wrap under it at the content's start, 8 px from the description and from the
//     body; the segmented control stays inside the content with every label whole, scrolling inside its row exactly
//     when its segments at their labels' widths do not fit (en at 240 px; ko fits there); in a wide window
//     the same words stay on one row, the actions at the end and centred on the title's line; nothing overflows.
//   IntervalPlot (Charts): on the 150 px, 0–5 track the reference tick is at 2 and each point at the mean its row
//     shows, inside its interval, which lies on the track; the demo's plots, unnamed, are hidden from assistive
//     technology.
//   MenuLabel and MenuSeparator (Overlays, the 길찾기 menu): the label ("이동 수단", presentation) comes first and the
//     separator (a thin line across the menu) between the items, neither taking focus; ↓ goes through the items in
//     order and wraps.
//   MenuRadioGroup (the same menu): the three travel modes are menuitemradio in a group named by its label, exactly
//     one checked and showing the check mark, the item after the separator outside it; choosing another (Enter)
//     closes the menu, and opened again, that one is the checked one.
//   The docs app: with ?prefetch=1, every page's code is fetched once the first page is up, and a page opened then
//     draws at once, without the empty page shown while code loads.
//   MotionScope (Motion): each column carries its personality in a wrapper without a box (display: contents), its
//     snappy spring as long as that personality makes it (calm < lively < playful); a menu opened in the playful
//     column is portalled with that personality.
//   Drawn from the library's classes in a page with its styles (#602, #605): a loading or aria-disabled button's focus
//     ring at full strength over its dimmed face; LogView's jump button in a glass pane solid, with its rim; an
//     underline Tabs in a pill Tabs' panel in its own look; a skeleton's band as bright as its nearest theme, or the
//     system's without one, asks for.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/parts.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/parts -g 'scroll fade' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read colours, shadows or painted pixels leave Q's theme and reduced transparency out)
// covers: foundation, controls, layout, navigation, overlays, data
// components: BadgeAnchor, CardHeader, StatusDot, ChipGroup, CardMedia, Glass, IntervalPlot, MenuLabel, MenuRadioGroup, MenuSeparator, MotionScope, ScrollFade, Button, LogView, Tabs, Skeleton   (for `pnpm e2e:affected`)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (the status dot once with motion and once without, the card header at each width, the narrow
// card header for each language and size); the status dot's contrast stays one test over the four themes, as its one
// check spans them. The forced-colours block runs in Chromium only and skips elsewhere, as the suite left it out. The
// checks are the suite's own lines, with the same names. Each test names its language, as the suite did, whatever
// E2E_LANG says. One fixed wait went: the prefetch block polled every 250 ms (20 s at most) for the Tables page's
// chunk among the page's resources; it now waits for that entry itself (waitForFunction, the same 250 ms and 20 s).
// The page errors of every test are checked together at the end of the run (line-reporter.mjs), in place of the
// suite's own "no page errors" line.
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';

const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, route, { width = 1280, q = 'rm=1', drop = [] } = {}) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&${q}`, drop)}#/${route}`);
  await p.waitForSelector('main .docs__page > *');
  await p.evaluate(() => document.fonts.ready);
  return p;
};

/* ---- StatusDot ---- */
for (const q of ['rm=0', 'rm=1']) test(`status dot, ${q === 'rm=0' ? 'with motion' : 'reduced motion'}`, async ({ newPage }) => {
  const p = await open(newPage, 'lists', { q, drop: PAINT });
  const demo = p.locator('[data-demo="statusdot"]');
  await demo.scrollIntoViewIfNeeded();
  const r = await demo.evaluate((d) => [...d.querySelectorAll('.sg-statusdot')].map((m) => {
    const b = m.getBoundingClientRect(), row = m.parentElement, t = row.classList.contains('sg-text') ? row : row.querySelector('.sg-text');
    const tb = t.getBoundingClientRect(), ring = m.querySelector('.sg-statusdot__ring');
    return { status: m.dataset.status, w: b.width, h: b.height, inline: t === row, mid: +((b.top + b.height / 2) - (tb.top + tb.height / 2)).toFixed(1),
      parts: [...m.querySelectorAll('svg > [class^="sg-statusdot__"]')].map((x) => x.getAttribute('class').split(' ')[0].slice(14)).join('+'),
      dash: ring ? getComputedStyle(ring).strokeDasharray : null,
      ink: m.querySelector('.sg-statusdot__ink')?.getAttribute('d') ?? null,
      anim: ring ? getComputedStyle(ring).animationName : null, op: ring ? +getComputedStyle(ring).opacity : null,
      hidden: m.getAttribute('aria-hidden'), role: m.getAttribute('role'), name: m.getAttribute('aria-label') };
  }));
  const rows = r.slice(0, -1), alone = r.at(-1);
  /* inline, within 0.75 px of the line's centre: on the baseline it sits 1 px high, at `middle` 1.3 px low */
  if (q === 'rm=0') {
    check('status dot: 12 px, centred on its line (in a row, and inline in a line of text)', alone.inline && r.every((x) => Math.abs(x.w - 12) < 0.1 && Math.abs(x.h - 12) < 0.1 && Math.abs(x.mid) <= (x.inline ? 0.75 : 1.5)), JSON.stringify(r.map((x) => [x.status, x.w, x.inline, x.mid])));
    check('status dot: six states, six shapes (the tick and the exclamation differ; stopped a square with no ring, unknown a dashed ring)', rows.map((x) => `${x.status}:${x.parts}`).join(' ') === 'running:ring+core done:disc+ink failed:disc+ink idle:ring stopped:stop unknown:ring' && rows[1].ink !== rows[2].ink && rows[3].dash === 'none' && rows[5].dash !== 'none', JSON.stringify(rows.map((x) => [x.status, x.parts, x.dash])));
    /* the painted shapes, drawn by the engine at ten times their size: stopped a square, unknown eight separate dashes
       with one centred at the top */
    const paint = await demo.evaluate(async (d) => {
      const draw = async (status) => {
        const svg = d.querySelector(`.sg-statusdot[data-status="${status}"] svg`).cloneNode(true), src = d.querySelectorAll(`.sg-statusdot[data-status="${status}"] svg *`);
        [...svg.querySelectorAll('*')].forEach((e, i) => { const cs = getComputedStyle(src[i]); for (const k of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'stroke-linecap']) e.style.setProperty(k, cs.getPropertyValue(k)); });
        svg.setAttribute('width', '120'); svg.setAttribute('height', '120'); svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
        const img = new Image(); img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`; await img.decode();
        const cv = document.createElement('canvas'); cv.width = cv.height = 120; const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 120, 120);
        return (x, y) => g.getImageData(Math.round(x), Math.round(y), 1, 1).data[3] > 128;
      };
      const u = await draw('unknown'), on = [];
      for (let i = 0; i < 720; i++) { const a = (i / 720) * 2 * Math.PI - Math.PI / 2; on.push(u(60 + 52.5 * Math.cos(a), 60 + 52.5 * Math.sin(a))); }
      let runs = 0; for (let i = 0; i < 720; i++) if (on[i] && !on[(i + 719) % 720]) runs++;
      const st = await draw('stopped'); let x0 = 120, x1 = 0, y0 = 120, y1 = 0;
      for (let y = 0; y < 120; y += 2) for (let x = 0; x < 120; x += 2) if (st(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { dashes: runs, top: on[0] && on[2] && on[718], square: [x1 - x0, y1 - y0], ringless: !st(60, 4) };
    });
    check('status dot: painted — unknown eight dashes with one at the top, stopped a square about 9.5 units wide with no ring', paint.dashes === 8 && paint.top && Math.abs(paint.square[0] - paint.square[1]) <= 2 && Math.abs(paint.square[0] - 95) <= 4 && paint.ringless, JSON.stringify(paint));
    check('status dot: hidden beside the row\'s words, an image named when it stands alone', rows.every((x) => x.hidden === 'true' && !x.role) && alone.role === 'img' && !!alone.name && alone.hidden === null, JSON.stringify(r.map((x) => [x.hidden, x.role, x.name])));
    /* the breathing, sampled at set times of its cycle: the ring's opacity changes, its size and the dot's do not */
    const br = await demo.evaluate((d) => {
      const m = d.querySelector('.sg-statusdot[data-status="running"]'), ring = m.querySelector('.sg-statusdot__ring'), core = m.querySelector('.sg-statusdot__core');
      const a = ring.getAnimations()[0]; if (!a) return null;
      a.pause();
      return [0, 1000, 2000].map((t) => { a.currentTime = t; const rb = ring.getBoundingClientRect(), cb = core.getBoundingClientRect();
        return { t, op: +(+getComputedStyle(ring).opacity).toFixed(2), ring: +rb.width.toFixed(2), core: +cb.width.toFixed(2), coreOp: +getComputedStyle(core).opacity }; });
    });
    const still = await demo.evaluate((d) => [...d.querySelectorAll('.sg-statusdot:not([data-status="running"])')].map((m) => m.getAnimations({ subtree: true }).length));
    check('status dot: a running ring breathes in opacity, 1 → 0.5 → 1 over 2 s, its size and the dot fixed (every other mark still)', !!br && br[0].op === 1 && br[1].op === 0.5 && br[2].op === 1 && new Set(br.map((x) => x.ring)).size === 1 && new Set(br.map((x) => x.core)).size === 1 && br.every((x) => x.coreOp === 1) && still.every((n) => n === 0), JSON.stringify([br, still]));
    /* in a ListItem's leading slot, whose icon rule sizes an svg to 18 px, the mark stays 12 */
    const slot = await demo.evaluate((d) => {
      const host = document.createElement('div'); host.className = 'sg-list-item__leading'; host.append(d.querySelector('.sg-statusdot').cloneNode(true)); d.append(host);
      const s = host.querySelector('svg').getBoundingClientRect(); host.remove(); return [s.width, s.height];
    });
    check('status dot: 12 px in a ListItem\'s leading slot too', slot.every((v) => Math.abs(v - 12) < 0.1), JSON.stringify(slot));
  } else {
    const run = rows[0];
    check('status dot: reduced motion — the running ring holds still at full strength', run.anim === 'none' && run.op === 1, JSON.stringify([run.anim, run.op]));
  }
  await p.close();
});
/* contrast, in each theme: the tick and the exclamation on their discs, and the rings (at rest) on the surface, 3:1 */
test('status dot: contrast in the four themes', async ({ newPage }) => {
  const lum = (c) => { const [r, g, bl] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * bl; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
  const out = {};
  for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
    const p = await open(newPage, 'lists', { q: `rm=1&${q}`, drop: PAINT });
    const c = await p.locator('[data-demo="statusdot"]').evaluate((d) => {
      const cs = (s, prop) => getComputedStyle(d.querySelector(s))[prop];
      let e = d, bg = 'rgba(0, 0, 0, 0)';
      while (e && /rgba\(.*, 0\)$|transparent/.test(bg = getComputedStyle(e).backgroundColor)) e = e.parentElement;
      return { bg, run: cs('[data-status="running"] .sg-statusdot__ring', 'stroke'), idle: cs('[data-status="idle"] .sg-statusdot__ring', 'stroke'),
        done: cs('[data-status="done"] .sg-statusdot__disc', 'fill'), failed: cs('[data-status="failed"] .sg-statusdot__disc', 'fill'), ink: cs('[data-status="done"] .sg-statusdot__ink', 'stroke'),
        stop: cs('[data-status="stopped"] .sg-statusdot__stop', 'fill'), unknown: cs('[data-status="unknown"] .sg-statusdot__ring', 'stroke') };
    });
    out[q] = { tick: ratio(c.ink, c.done), mark: ratio(c.ink, c.failed), running: ratio(c.run, c.bg), idle: ratio(c.idle, c.bg), stopped: ratio(c.stop, c.bg), unknown: ratio(c.unknown, c.bg) };
    await p.close();
  }
  check('status dot: 3:1 in every theme — tick and exclamation on their discs, the rings and the stop square on the surface', Object.values(out).every((r) => Object.values(r).every((v) => v >= 3)), JSON.stringify(out));
});
test('status dot: forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('status dot: forced colours', `${engine} does not emulate forced colours here`);
  /* forced colours: ink and paper only, the shapes still apart */
  const p = await newPage({ viewport: { width: 1280, height: 900 }, forcedColors: 'active' });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1', PAINT)}#/lists`); await p.waitForSelector('[data-demo="statusdot"]');
  const fc = await p.locator('[data-demo="statusdot"]').evaluate((d) => {
    const cs = (s, prop) => getComputedStyle(d.querySelector(s))[prop];
    return { ring: cs('[data-status="running"] .sg-statusdot__ring', 'stroke'), core: cs('[data-status="running"] .sg-statusdot__core', 'fill'), idle: cs('[data-status="idle"] .sg-statusdot__ring', 'stroke'),
      done: cs('[data-status="done"] .sg-statusdot__disc', 'fill'), failed: cs('[data-status="failed"] .sg-statusdot__disc', 'fill'), ink: cs('[data-status="done"] .sg-statusdot__ink', 'stroke'),
      stop: cs('[data-status="stopped"] .sg-statusdot__stop', 'fill'), unknown: cs('[data-status="unknown"] .sg-statusdot__ring', 'stroke'),
      text: getComputedStyle(d).color, bg: getComputedStyle(document.body).backgroundColor };
  });
  const ink = new Set([fc.ring, fc.core, fc.idle, fc.done, fc.failed, fc.stop, fc.unknown]);
  check('status dot: forced colours — every mark in the text colour, the tick and exclamation in the background colour', ink.size === 1 && fc.ring === fc.text && fc.ink === fc.bg && fc.ink !== fc.done, JSON.stringify(fc));
  await p.close();
});

/* ---- ChipGroup ---- */
test('chip group', async ({ newPage }) => {
  const p = await open(newPage, 'inputs', { width: 390 });
  const g = p.locator('[data-demo="chip-group"] [role="radiogroup"]');
  await g.scrollIntoViewIfNeeded();
  const geo = await g.evaluate((el) => {
    const cs = [...el.querySelectorAll('[role="radio"]')].map((c) => c.getBoundingClientRect());
    const tops = [...new Set(cs.map((b) => Math.round(b.top)))];
    const sameLine = cs.slice(1).map((b, i) => (Math.round(b.top) === Math.round(cs[i].top) ? +(b.left - cs[i].right).toFixed(1) : null)).filter((x) => x !== null);
    /* the lines' own edges, not their rounded tops: a line at a half pixel (WebKit on Linux) read 8.5 px, then 9 */
    const first = cs.find((b) => Math.round(b.top) === tops[0]), next = cs.find((b) => Math.round(b.top) === tops[1]);
    return { lines: tops.length, gaps: [...new Set(sameLine)], rowGap: next ? +(next.top - first.bottom).toFixed(1) : null };
  });
  check('chip group: wraps at 390 px, chips 8 px apart in a line and between lines', geo.lines > 1 && geo.gaps.every((x) => Math.abs(x - 8) < 0.6) && geo.rowGap !== null && Math.abs(geo.rowGap - 8) < 0.6, JSON.stringify(geo));
  check('chip group: a radio group named by its title', (await p.getByRole('radiogroup', { name: '작업' }).count()) === 1);
  /* the focused and the chosen chip by their hooks (each chip's value) */
  const state = () => g.evaluate((el) => ({ focus: document.activeElement?.dataset.case, checked: el.querySelector('[aria-checked="true"]')?.dataset.case, stops: [...el.querySelectorAll('[role="radio"]')].filter((c) => c.tabIndex === 0).length }));
  /* Tab in from the chip before the group's chips (the demo above ends with a remove button) */
  await p.locator('.sg-chip__remove').last().focus();
  await p.keyboard.press('Tab');
  const s0 = await state();
  await p.keyboard.press('ArrowRight'); const s1 = await state();
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); const s2 = await state();
  await p.keyboard.press('End'); const s3 = await state();
  await p.keyboard.press('Tab'); const out = await g.evaluate((el) => el.contains(document.activeElement));
  check('chip group: Tab enters at the chosen chip, → and ↓ move and choose across the line break, End skips the disabled chip, Tab leaves',
    s0.focus === 'summarise' && s0.checked === 'summarise' && s1.focus === 'translate' && s1.checked === 'translate' && s2.focus === 'draft' && s2.checked === 'draft' && s3.checked === 'explain' && s3.stops === 1 && !out,
    JSON.stringify([s0, s1, s2, s3, out]));
  await hook(g, 'radio', 'review').click();
  const s4 = await state();
  check('chip group: a click chooses, the chosen chip the one tab stop', s4.checked === 'review' && s4.stops === 1, JSON.stringify(s4));
  await p.close();
});

/* ---- CardMedia ---- */
test('card media', async ({ newPage }) => {
  const p = await open(newPage, 'lists');
  const img = hook(p.locator('.docs__page'), 'button', 'sunset-hill').locator('.sg-card__media');
  await img.waitFor();
  await img.evaluate((i) => i.decode?.().catch(() => {}));
  const r = await img.evaluate((i) => {
    const b = i.getBoundingClientRect(), card = i.closest('.sg-card').getBoundingClientRect();
    return { tag: i.tagName, w: b.width, h: b.height, card: card.width, alt: i.getAttribute('alt'), natural: i.naturalWidth, fit: getComputedStyle(i).objectFit, button: i.closest('.sg-card').matches('button, [role=button]') };
  });
  check('card media: an image', r.tag === 'IMG', r.tag);
  check('card media: the card\'s full width', Math.abs(r.w - r.card) < 1, `${r.w.toFixed(1)} of ${r.card.toFixed(1)}`);
  check('card media: 16:10, filled (object-fit: cover)', Math.abs(r.w / r.h - 1.6) < 0.02 && r.fit === 'cover', `${(r.w / r.h).toFixed(3)} ${r.fit}`);
  check('card media: the picture loaded', r.natural > 0, `${r.natural}`);
  check('card media: decorative in a card that is one button (alt "")', r.alt === '' && r.button, `alt "${r.alt}", button ${r.button}`);
  await p.close();
});

/* ---- ScrollFade ---- */
/* a gradient that runs upwards (from the background at the bottom), as the computed value writes it */
const UP = /^linear-gradient\((0deg|0rad|0turn|0grad|to top),/;
/* and one that runs downwards: the default direction, written or left out */
const DOWN = /^linear-gradient\((?:(?:180deg|to bottom),\s*)?(?:rgba?|color)\(/;
/* how far from the edge a fade stays the solid background, as the browser resolves it: a probe inside the fade set
   that far in (left, which can go negative, unlike a width) by the length its gradient's first stop reads
   (--_solid), not the gradient's serialisation, which engines write differently */
const SOLID = `(f) => { const s = document.createElement('span');
  s.style.cssText = 'position: absolute; top: 0; width: 0; height: 0; left: var(--_solid)';
  f.appendChild(s); const x = s.getBoundingClientRect().left - f.getBoundingClientRect().left; s.remove(); return x; }`;
/* a fade's box, the floating tab bar's glass beside it, and which of the two paints on top where they overlap: the
   fade lets presses through (pointer-events: none), so for a moment it takes them, and the hit at the bar's centre
   says which is in front */
const fadeAndBar = (fade, bar) => {
  const fb = fade.getBoundingClientRect(), bb = bar.getBoundingClientRect();
  const was = fade.style.pointerEvents; fade.style.pointerEvents = 'auto';
  const hit = document.elementFromPoint(bb.left + bb.width / 2, bb.top + bb.height / 2);
  fade.style.pointerEvents = was;
  return { top: fb.top, bottom: fb.bottom, left: fb.left, right: fb.right,
    barTop: bb.top, barBottom: bb.bottom, barLeft: bb.left, barRight: bb.right,
    barInFront: !!hit && bar.closest('.sg-tabbar').contains(hit) };
};
test('scroll fade', async ({ newPage }) => {
  const p = await open(newPage, 'navigation', { drop: PAINT });
  const demo = p.locator('[data-demo="scroll-fade"]');
  await demo.scrollIntoViewIfNeeded();
  const screen = demo.locator('[data-scroll="scroll-fade"]');
  await screen.evaluate((e) => { e.scrollTop = 160; });
  await p.waitForFunction(() => document.querySelector('[data-scroll="scroll-fade"]')?.scrollTop >= 150);
  /* each fade: where it sits in the scrolling area, its gradient's ends against the page's background, and a row's
     place (a fade must not move the list) */
  const read = () => screen.evaluate((e, SOLID) => {
    const sb = e.getBoundingClientRect();
    const probe = document.createElement('span'); probe.style.color = 'var(--sg-bg)'; e.appendChild(probe); const bg = getComputedStyle(probe).color; probe.remove();
    const fade = (edge) => {
      const f = e.querySelector(`.sg-scroll-fade--${edge}`); if (!f) return null;
      const fb = f.getBoundingClientRect(), cs = getComputedStyle(f), solid = (0, eval)(SOLID)(f);
      const stops = cs.backgroundImage.match(/(rgba?|color)\([^)]*\)/g) ?? [];
      const rows = [...e.querySelectorAll('.sg-list-item, li')].filter((r) => { const b = r.getBoundingClientRect(); return b.top < fb.bottom && b.bottom > fb.top; });
      return { off: edge === 'top' ? fb.top - sb.top : sb.bottom - fb.bottom, h: fb.height, w: fb.width - e.clientWidth,
        first: stops[0], last: stops.at(-1), image: cs.backgroundImage, opacity: +cs.opacity,
        hidden: f.getAttribute('aria-hidden'), events: cs.pointerEvents, over: rows.length > 0, solid };
    };
    const row = e.querySelector('.sg-list-item, li').getBoundingClientRect().top - sb.top;
    return { top: fade('top'), bottom: fade('bottom'), bg, scroll: e.scrollTop, height: e.scrollHeight, row };
  }, SOLID);
  const clear = (c) => /rgba\([^)]*,\s*0\)|\/\s*0\)|transparent/.test(c ?? '');
  const on = await read();
  /* each fade runs from its own edge inwards: the bottom one points up, the top one down (the default direction) */
  for (const edge of ['top', 'bottom']) {
    const f = on[edge];
    check(`scroll fade (${edge}): the background at its own edge`, f && (edge === 'bottom' ? UP : DOWN).test(f.image),
      f && f.image);
  }
  for (const edge of ['top', 'bottom']) {
    const f = on[edge];
    check(`scroll fade (${edge}): held at that edge of the scrolling area as it scrolls`, f && Math.abs(f.off) < 1, f && `${f.off.toFixed(1)} px`);
    check(`scroll fade (${edge}): across the area, over the rows`, f && Math.abs(f.w) < 1 && f.over,
      f && `w ${f.w.toFixed(1)} over ${f.over}`);
    check(`scroll fade (${edge}): from the page's background to clear, shown`, f && f.first === on.bg && clear(f.last) && f.opacity > 0.9, f && `${f.first} → ${f.last} (page ${on.bg}), opacity ${f.opacity}`);
    check(`scroll fade (${edge}): hidden from assistive technology, letting presses through`, f && f.hidden === 'true' && f.events === 'none', f && `${f.hidden} ${f.events}`);
  }
  check('scroll fade (top): 28 px tall, the size when none is set', on.top && Math.abs(on.top.h - 28) < 1,
    on.top && `${on.top.h} px`);
  /* the bottom fade under the floating tab bar (#201): --sg-scroll-fade-size covers the bar's 12 px off the edge, the
     bar and 40 px past it; the bar is in front of it, inside its width */
  const u = await p.evaluate(`(${fadeAndBar})(
    document.querySelector('[data-scroll="scroll-fade"] .sg-scroll-fade--bottom'),
    document.querySelector('[data-demo="scroll-fade"] .sg-tabbar__bar'))`);
  const sbot = await screen.evaluate((e) => e.getBoundingClientRect().bottom);
  check('scroll fade (bottom): the floating bar 12 px off the edge', Math.abs(sbot - u.barBottom - 12) < 1,
    `${(sbot - u.barBottom).toFixed(1)} px`);
  check('scroll fade (bottom): reaches 40 px past the floating bar',
    Math.abs(u.barTop - u.top - 40) < 1 && Math.abs(u.bottom - sbot) < 1,
    `${(u.barTop - u.top).toFixed(1)} px past the bar, ${(sbot - u.bottom).toFixed(1)} px off the edge`);
  check('scroll fade (bottom): the bar inside its width, in front of it',
    u.left <= u.barLeft + 0.5 && u.right >= u.barRight - 0.5 && u.barInFront,
    `fade ${u.left.toFixed(1)}–${u.right.toFixed(1)}, bar ${u.barLeft.toFixed(1)}–${u.barRight.toFixed(1)}, `
      + `in front ${u.barInFront}`);
  check('scroll fade: the scrolling area takes the focus, named', await screen.evaluate((e) => e.tabIndex === 0 && e.getAttribute('role') === 'region' && !!e.getAttribute('aria-label')));
  /* each switch takes its own edge's fade away and brings it back, the list where it was */
  const controls = p.locator('[data-demo="scroll-fade-controls"]');
  for (const edge of ['top', 'bottom']) {
    const sw = hook(controls, 'switch', `fade-${edge}`);
    await sw.click();
    await p.waitForFunction((edge) => !document.querySelector(`[data-scroll="scroll-fade"] .sg-scroll-fade--${edge}`), edge);
    const off = await read();
    check(`scroll fade (${edge}): its switch takes it away, and only it`, off[edge] === null && off[edge === 'top' ? 'bottom' : 'top'] !== null && (await sw.getAttribute('aria-checked')) === 'false');
    check(`scroll fade (${edge}): the list does not move without it`,
      off.scroll === on.scroll && off.height === on.height && Math.abs(off.row - on.row) < 0.5,
      `scroll ${on.scroll}→${off.scroll}, height ${on.height}→${off.height}, `
        + `row ${on.row.toFixed(1)}→${off.row.toFixed(1)}`);
    await sw.click();
    await p.waitForFunction((edge) => !!document.querySelector(`[data-scroll="scroll-fade"] .sg-scroll-fade--${edge}`), edge);
    const back = await read();
    check(`scroll fade (${edge}): and brings it back where it was`, back[edge] && Math.abs(back[edge].off) < 1 && Math.abs(back.row - on.row) < 0.5, back[edge] && `${back[edge].off.toFixed(1)} px`);
  }
  /* the solid part (--sg-scroll-fade-solid): none unless the third switch is on; on, the bottom fade is the page's
     background up to the bar's top edge (its 12 px off the edge and its height) and fades over the 40 px above; the
     top fade and the list stay as they were */
  check('scroll fade: no solid part unless set', on.top.solid === 0 && on.bottom.solid === 0,
    `top ${on.top.solid} px, bottom ${on.bottom.solid} px`);
  {
    const sw = hook(controls, 'switch', 'fade-solid');
    check('scroll fade (solid): its switch starts off', (await sw.getAttribute('aria-checked')) === 'false');
    await sw.click();
    await p.waitForFunction(() => !!document.querySelector('[data-scroll="scroll-fade"] .fade-demo__fade--solid'));
    const s = await read();
    const g = await p.evaluate(`(${fadeAndBar})(
      document.querySelector('[data-scroll="scroll-fade"] .sg-scroll-fade--bottom'),
      document.querySelector('[data-demo="scroll-fade"] .sg-tabbar__bar'))`);
    const solid = s.bottom.solid;
    check('scroll fade (solid): the bottom fade solid up to the bar\'s top edge, then fading to clear',
      Math.abs(g.bottom - solid - g.barTop) < 1 && s.bottom.first === s.bg && clear(s.bottom.last)
        && UP.test(s.bottom.image),
      `solid ${solid} px, ends ${(g.bottom - solid - g.barTop).toFixed(1)} px from the bar's top; ${s.bottom.image}`);
    check('scroll fade (solid): the top fade as it was, the list where it was',
      s.top.solid === 0 && s.scroll === on.scroll && s.height === on.height && Math.abs(s.row - on.row) < 0.5,
      `top solid ${s.top.solid}, scroll ${on.scroll}→${s.scroll}, height ${on.height}→${s.height}`);
    await sw.click();
    await p.waitForFunction(() => !document.querySelector('[data-scroll="scroll-fade"] .fade-demo__fade--solid'));
    const back = await read();
    check('scroll fade (solid): off again, no solid part', back.bottom.solid === 0, `${back.bottom.solid} px`);
    /* the variable inherits, the nearest value wins, and it is held between 0 and the fade's size: set on the
       scrolling area, then overridden on the fade with a negative length and with one longer than the fade */
    const limits = await screen.evaluate((e, SOLID) => {
      const f = e.querySelector('.sg-scroll-fade--bottom'), probe = (0, eval)(SOLID), out = {};
      e.style.setProperty('--sg-scroll-fade-solid', '30px'); out.inherited = probe(f);
      f.style.setProperty('--sg-scroll-fade-solid', '-5px'); out.negative = probe(f);
      f.style.setProperty('--sg-scroll-fade-solid', '999px'); out.long = probe(f);
      out.size = f.getBoundingClientRect().height;
      f.style.removeProperty('--sg-scroll-fade-solid'); e.style.removeProperty('--sg-scroll-fade-solid');
      out.after = probe(f);
      return out;
    }, SOLID);
    check('scroll fade (solid): inherited, the nearest wins, held between 0 and the size',
      Math.abs(limits.inherited - 30) < 0.5 && limits.negative === 0 && Math.abs(limits.long - limits.size) < 0.5
        && limits.after === 0, JSON.stringify(limits));
  }
  /* scrolled to the end, the last row clears the bottom fade: the list pads its end as much */
  await screen.evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await p.waitForFunction(() => {
    const e = document.querySelector('[data-scroll="scroll-fade"]');
    return e && e.scrollTop >= e.scrollHeight - e.clientHeight - 1;
  });
  const end = await screen.evaluate((e) => {
    const rows = e.querySelectorAll('.sg-list-item');
    const f = e.querySelector('.sg-scroll-fade--bottom').getBoundingClientRect();
    return { row: rows[rows.length - 1].getBoundingClientRect().bottom, fade: f.top,
      off: e.getBoundingClientRect().bottom - f.bottom };
  });
  check('scroll fade (bottom): scrolled to the end, still at the edge, and the last row clears it',
    Math.abs(end.off) < 1 && end.row <= end.fade + 1,
    `${end.off.toFixed(1)} px off the edge, row ends ${end.row.toFixed(1)}, fade starts ${end.fade.toFixed(1)}`);
  await p.close();
});
/* the Showcase phone: its own fade gave way to ScrollFade, last in the screen, sized past the floating tab bar 18 px
   off the edge; it stays there as the screen scrolls, behind the bar */
test('showcase fade', async ({ newPage }) => {
  const p = await open(newPage, 'showcase', { drop: PAINT });
  const scr = p.locator('[data-demo="showcase-phone"] .phone__screen');
  /* the bar in view: it is hit-tested at its centre */
  await p.locator('[data-demo="showcase-phone"] .sg-tabbar__bar').scrollIntoViewIfNeeded();
  for (const at of ['start', 'middle']) {
    if (at === 'middle') {
      await scr.evaluate((e) => { e.scrollTop = 400; });
      await p.waitForFunction(() => document.querySelector('[data-demo="showcase-phone"] .phone__screen')
        ?.scrollTop >= 390);
    }
    /* settled first: WebKit can report the screen and its sticky or absolute layers from different scroll positions
       while the page is still scrolling (the bar into view) */
    await p.evaluate(() => new Promise((go) => requestAnimationFrame(() => requestAnimationFrame(go))));
    const r = await p.evaluate(`(() => {
      const e = document.querySelector('[data-demo="showcase-phone"] .phone__screen'), f = e.lastElementChild;
      const sbot = e.getBoundingClientRect().bottom;   /* read with the fade and the bar, before anything is changed */
      const g = (${fadeAndBar})(f, e.closest('.phone').querySelector('.sg-tabbar__bar'));
      const probe = document.createElement('span'); probe.style.color = 'var(--sg-bg)'; e.appendChild(probe);
      const bg = getComputedStyle(probe).color; probe.remove();
      const cs = getComputedStyle(f);
      return { last: f.classList.contains('sg-scroll-fade--bottom'), sbot, bg, solid: (${SOLID})(f),
        image: cs.backgroundImage, opacity: +cs.opacity, ...g };
    })()`);
    /* parsed here, not in the page: a template string would eat the regex's escapes */
    const stops = r.image.match(/(rgba?|color)\([^)]*\)/g) ?? [];
    r.first = stops[0]; r.end = stops.at(-1); r.up = UP.test(r.image);
    check(`showcase fade (${at}): a bottom ScrollFade, last in the screen`, r.last);
    check(`showcase fade (${at}): from the page's background at the edge to clear, shown`,
      r.first === r.bg && /rgba\([^)]*,\s*0\)|\/\s*0\)|transparent/.test(r.end ?? '') && r.up && r.opacity > 0.9,
      `${r.first} → ${r.end} (page ${r.bg}), upwards ${r.up}, opacity ${r.opacity}`);
    check(`showcase fade (${at}): at the screen's bottom edge, 40 px past the bar 18 px off it`,
      Math.abs(r.bottom - r.sbot) < 1 && Math.abs(r.sbot - r.barBottom - 18) < 1 && Math.abs(r.barTop - r.top - 40) < 1,
      `${(r.sbot - r.bottom).toFixed(1)} px off the edge, bar ${(r.sbot - r.barBottom).toFixed(1)} px off, `
        + `${(r.barTop - r.top).toFixed(1)} px past the bar`);
    check(`showcase fade (${at}): solid behind the bar, up to its top edge`,
      Math.abs(r.bottom - r.solid - r.barTop) < 1,
      `solid ${r.solid} px, ends ${(r.bottom - r.solid - r.barTop).toFixed(1)} px from the bar's top`);
    check(`showcase fade (${at}): the bar inside its width, in front of it`,
      r.left <= r.barLeft + 0.5 && r.right >= r.barRight - 0.5 && r.barInFront, `bar in front ${r.barInFront}`);
  }
  await p.close();
});

/* the Showcase's distance labels are clear glass tinted by their photo (#600): white ink, so the tint goes into the
   clear (dark) fill. Every card has its label (the demo's hook), tinted, its ink opaque white; its fill is what a
   probe beside it computes for the clear fill with 16 % of the label's tint, and not the clear fill alone. Then the
   fill against the photo: the label hidden for a screenshot of its box, the fill drawn over each pixel of it, the
   ink against that. This is the fill alone over the photo as drawn: the label's blur and saturation of the photo,
   its depth gradient, grain, rim and sheen are not in it. 4.5:1 at the least, 7:1 in high contrast */
test('showcase distance labels: white ink on tinted clear glass, in the four themes', async ({ newPage }) => {
  const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const near = (a, b) => !!a && !!b && a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= 2) && Math.abs(a[3] - b[3]) <= 0.01;
  const out = {}, faults = [];
  for (const [theme, q, least] of [['light', 'mode=light', 4.5], ['dark', 'mode=dark', 4.5], ['light-hc', 'mode=light&hc=1', 7], ['dark-hc', 'mode=dark&hc=1', 7]]) {
    const p = await open(newPage, 'showcase', { q: `rm=1&${q}`, drop: PAINT });
    const phone = p.locator('[data-demo="showcase-phone"]'), all = phone.locator('[data-case="distance"]');
    await all.first().waitFor();
    const n = await all.count(), cards = await phone.locator('.places__card').count(), worst = [];
    if (n === 0 || n !== cards) faults.push(`${theme}: ${n} labels on ${cards} cards`);
    for (let i = 0; i < n; i++) {
      const label = all.nth(i);
      await label.scrollIntoViewIfNeeded();
      /* until it has held still for three frames (the row snaps), 2 s at most */
      await label.evaluate((e) => new Promise((done) => {
        let last = '', same = 0; const t0 = performance.now();
        const f = () => { const r = e.getBoundingClientRect(), at = `${r.left},${r.top}`; same = at === last ? same + 1 : 0; last = at; if (same >= 3 || performance.now() - t0 > 2000) done(); else requestAnimationFrame(f); };
        requestAnimationFrame(f);
      }));
      /* colours as [r, g, b, alpha] through a canvas (the fill is a color-mix() in oklab; a colour the canvas cannot
         read leaves the mark set before it, so it is not taken for black); the probes take the label's theme and
         tint from beside it; its box, and whether the label is what is drawn at its centre and at the middle of each
         edge (nothing of the phone over it; its corners are round, and a hit test follows them) */
      const k = await label.evaluate((e) => {
        const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
        const rgba = (col) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#010203'; g.fillStyle = col; if (g.fillStyle === '#010203') return null; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
        const cs = getComputedStyle(e), r = e.getBoundingClientRect(), tint = cs.getPropertyValue('--sg-tint').trim();
        const probe = (bg) => { const x = document.createElement('i'); x.style.background = bg; e.parentElement.appendChild(x); const c = rgba(getComputedStyle(x).backgroundColor); x.remove(); return c; };
        const box = { x: Math.ceil(r.left), y: Math.ceil(r.top), width: Math.floor(r.right) - Math.ceil(r.left), height: Math.floor(r.bottom) - Math.ceil(r.top) };
        const onTop = [[0.5, 0.5], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5]].every(([u, v]) => { const top = document.elementFromPoint(box.x + 1 + u * (box.width - 2), box.y + 1 + v * (box.height - 2)); return !!top && e.contains(top); });
        return { theme: e.closest('[data-sg-theme]')?.getAttribute('data-sg-theme') ?? null, tinted: e.hasAttribute('data-tint') && tint !== '', ink: rgba(cs.color), fill: rgba(cs.backgroundColor),
          mixed: tint ? probe(`color-mix(in oklab, var(--sg-glass-fill-clear) 84%, ${tint})`) : null, plain: probe('var(--sg-glass-fill-clear)'), box, onTop };
      });
      const at = `${theme} ${i + 1}`;
      if (k.theme !== theme) faults.push(`${at}: theme ${k.theme}`);
      if (!k.tinted) faults.push(`${at}: no tint`);
      if (!k.ink || k.ink.join() !== '255,255,255,1') faults.push(`${at}: ink ${k.ink}`);
      if (!near(k.fill, k.mixed) || near(k.fill, k.plain)) faults.push(`${at}: fill ${k.fill}, the mix ${k.mixed}, the clear fill ${k.plain}`);
      if (!k.onTop || k.box.width < 3 || k.box.height < 3) { faults.push(`${at}: covered, or no box (${JSON.stringify(k.box)})`); continue; }
      if (!k.ink || !k.fill) continue;
      /* the photo behind it: the label hidden for one screenshot of its box */
      await label.evaluate((e) => new Promise((go) => { e.style.setProperty('visibility', 'hidden', 'important'); requestAnimationFrame(() => requestAnimationFrame(go)); }));
      const png = await p.screenshot({ clip: k.box });
      await label.evaluate((e) => e.style.removeProperty('visibility'));
      const under = await p.evaluate(async (b64) => {
        const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
        const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); c.drawImage(bmp, 0, 0);
        const d = c.getImageData(0, 0, bmp.width, bmp.height).data, seen = new Set();
        for (let j = 0; j < d.length; j += 4) seen.add((d[j] << 16) | (d[j + 1] << 8) | d[j + 2]);
        return [...seen];
      }, png.toString('base64'));
      const a = k.fill[3];
      worst.push(Math.min(...under.map((v) => ratio(k.ink, [v >> 16, (v >> 8) & 255, v & 255].map((u, c) => k.fill[c] * a + u * (1 - a))))));
    }
    out[theme] = { least, n, worst };
    await p.close();
  }
  check('showcase distance labels: one on every card, tinted, in opaque white ink, its fill the clear fill with 16 % of its tint', faults.length === 0, faults.join('; '));
  check('showcase distance labels: white ink reaches 4.5:1 on the fill over its photo, 7:1 in high contrast',
    Object.values(out).every((t) => t.n > 0 && t.worst.length === t.n && t.worst.every((v) => v >= t.least)),
    JSON.stringify(Object.fromEntries(Object.entries(out).map(([t, v]) => [t, v.worst.map((x) => +x.toFixed(2))]))));
});

/* the hero's name is white on the picture: in high contrast it has a dark plate, which over a white picture still gives
   the ink 7:1 (the subtitle at its opacity too). The plate holds all of the text and the text is where it is without
   it; reduced transparency makes it opaque. The other two themes have no plate */
test('showcase hero name: on a dark plate in high contrast', async ({ newPage }) => {
  const out = {};
  for (const width of [320, 1280]) for (const [theme, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light-hc', 'mode=light&hc=1'], ['dark-hc', 'mode=dark&hc=1'], ['light-hc rt', 'mode=light&hc=1&rt=1']]) {
    const p = await open(newPage, 'showcase', { q: `rm=1&${q}`, width, drop: PAINT });
    const cap = p.locator('[data-demo="showcase-phone"] .places__hero-cap');
    await cap.waitFor();
    out[`${theme} ${width}`] = await cap.evaluate((e) => {
      const lum = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      const fill = getComputedStyle(e).backgroundColor.match(/[\d.]+/g).map(Number), a = fill[3] ?? 1;
      const under = fill.slice(0, 3).map((v) => (v / 255) * a + 1 - a), y = (c) => 0.2126 * lum(c[0]) + 0.7152 * lum(c[1]) + 0.0722 * lum(c[2]);
      const plate = e.getBoundingClientRect(), hero = e.parentElement.getBoundingClientRect();
      const text = [...e.children].map((t) => { const g = document.createRange(); g.selectNodeContents(t); return g.getBoundingClientRect(); });
      return { a, white: [...e.children].every((t) => getComputedStyle(t).color === 'rgb(255, 255, 255)'), ratios: [...e.children].map((t) => { const o = Number(getComputedStyle(t).opacity); return (y(under.map((c) => o + c * (1 - o))) + 0.05) / (y(under) + 0.05); }),
        held: text.every((r) => r.left >= plate.left && r.right <= plate.right && r.top >= plate.top && r.bottom <= plate.bottom) && plate.left >= hero.left && plate.right <= hero.right,
        at: text.map((r) => [r.left - hero.left, hero.bottom - r.bottom].map(Math.round)).join(' ') };
    });
    await p.close();
  }
  const all = Object.entries(out), hc = all.filter(([t]) => t.includes('-hc'));
  check('showcase hero name: 7:1 in high contrast whatever the picture, on a plate that holds it', hc.every(([, r]) => r.ratios.length === 2 && r.white && r.ratios.every((v) => v >= 7) && r.held), JSON.stringify(out));
  check('showcase hero name: the plate is opaque under reduced transparency, and only there', hc.every(([t, r]) => (r.a === 1) === t.includes(' rt')), JSON.stringify(out));
  check('showcase hero name: no plate in the other themes, and the name in the same place', all.every(([t, r]) => (t.includes('-hc') || r.a === 0) && r.at === out['light 1280'].at), JSON.stringify(out));
});

/* ---- BadgeAnchor ---- */
test('badge anchor', async ({ newPage }) => {
  const p = await open(newPage, 'lists', { drop: PAINT });
  /* the anchors that hold a badge: the live-arrival demo's starts empty */
  const anchors = p.locator('.docs__page .sg-badge-anchor:has(> .sg-badge)');
  await anchors.first().waitFor();
  const r = await anchors.evaluateAll((as) => as.map((a) => {
    const kid = a.firstElementChild.getBoundingClientRect(), badge = a.querySelector('.sg-badge').getBoundingClientRect(), box = a.getBoundingClientRect();
    return { dx: badge.left + badge.width / 2 - kid.right, dy: badge.top + badge.height / 2 - kid.top, bw: badge.width, bh: badge.height, grow: box.width - kid.width,
      out: badge.right > kid.right && badge.top < kid.top };
  }));
  check('badge anchor: the demo shows two', r.length === 2, `${r.length}`);
  for (const [i, x] of r.entries()) {
    check(`badge anchor ${i + 1}: the badge is centred near the top-right corner`, Math.abs(x.dx) <= x.bw / 2 + 2 && Math.abs(x.dy) <= x.bh / 2 + 2, `dx ${x.dx.toFixed(1)} dy ${x.dy.toFixed(1)} (badge ${x.bw.toFixed(0)}×${x.bh.toFixed(0)})`);
    check(`badge anchor ${i + 1}: the badge reaches past the corner (top and right)`, x.out);
    check(`badge anchor ${i + 1}: the badge does not widen what it marks`, Math.abs(x.grow) < 1, `${x.grow.toFixed(1)} px`);
  }
  /* the ring parts the badge from what it marks in the colour under it: the demo's surface, not the page's background
     (on a dark card it read as a black border), and in a card a card's; each demo badge names what it means */
  const ring = await anchors.evaluateAll((as) => as.map((a) => {
    const b = a.querySelector('.sg-badge'), under = getComputedStyle(a.closest('.demo')).backgroundColor;
    /* the outer ring, after the badge's own inset rim (#303) */
    const outer = (bs) => bs.split(/,(?![^(]*\))/).map((x) => x.trim()).find((x) => !x.includes('inset')) ?? '';
    return { ring: outer(getComputedStyle(b).boxShadow).startsWith(under), role: b.getAttribute('role'), name: b.getAttribute('aria-label') };
  }));
  const inCard = await p.evaluate(() => {
    const card = document.createElement('div'); card.className = 'sg-card'; card.innerHTML = '<span class="sg-badge-anchor"><span>x</span><span class="sg-badge">1</span></span>';
    document.querySelector('.docs__page').append(card);
    const r = [getComputedStyle(card).backgroundColor, getComputedStyle(card.querySelector('.sg-badge')).boxShadow]; card.remove(); return r;
  });
  check('badge anchor: the ring takes the surface it sits on (the demo, a card) and the demo badges are named', ring.every((x) => x.ring && x.role === 'img' && x.name) && inCard[1].split(/,(?![^(]*\))/).map((x) => x.trim()).find((x) => !x.includes('inset'))?.startsWith(inCard[0]), JSON.stringify({ ring, inCard }));
  await p.close();
});

/* ---- CardHeader ---- */
for (const width of [1280, 390]) test(`card header @${width}`, async ({ newPage }) => {
  const p = await open(newPage, 'dashboard', { width });
  /* the daily chart's card: the one whose actions hold the chart metric control */
  const head = p.locator('.docs__page .sg-card__header').filter({ has: hook(p, 'radiogroup', 'metric') });
  await head.waitFor();
  const r = await head.evaluate((h) => {
    const rect = (e) => e?.getBoundingClientRect();
    const title = h.querySelector('.sg-card__title'), desc = h.querySelector('.sg-card__desc'), acts = h.querySelector('.sg-card__actions');
    const [hr, tr, dr, ar] = [h, title, desc, acts].map(rect);
    const overlap = ar && !(ar.left >= tr.right || ar.right <= tr.left || ar.top >= tr.bottom || ar.bottom <= tr.top);
    /* the row inside the header's padding */
    const cs = getComputedStyle(h), left = hr.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), right = hr.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
    return { tag: title.tagName, text: title.textContent, below: dr ? dr.top >= tr.bottom - 1 : null, start: tr.left - left, end: ar ? right - ar.right : null,
      overlap, over: h.scrollWidth - h.clientWidth, control: !!acts?.querySelector('[role=radiogroup]') && acts.querySelector('[role=radiogroup]').getBoundingClientRect().width > 0, card: h.closest('.sg-card').scrollWidth - h.closest('.sg-card').clientWidth };
  });
  check(`card header @${width}: the title is an h3`, r.tag === 'H3', `${r.tag} "${r.text}"`);
  check(`card header @${width}: the description is under the title`, r.below === true);
  check(`card header @${width}: the title starts the row`, Math.abs(r.start) < 1, `${r.start.toFixed(1)} px`);
  check(`card header @${width}: the actions hold the metric control, shown`, r.control);
  check(`card header @${width}: the actions end it`, r.end !== null && Math.abs(r.end) < 1, `${r.end?.toFixed(1)} px`);
  check(`card header @${width}: the actions do not cover the title`, !r.overlap);
  check(`card header @${width}: nothing overflows`, r.over <= 0 && r.card <= 0, `header ${r.over}, card ${r.card}`);
  await p.close();
});
/* a narrow card (#548): the daily chart's card set to 300 px in a 390 px window, its title and segments given the
   issue's longer words. The title column would be under 112 px, so the actions take a row of their own under the
   title, at the content's start, 8 px from the description and 8 px from the body; the segmented control never runs
   past the content and no label is clipped or cut short: when its segments, each at its label's width, do not fit
   it scrolls inside its row (en at 240 px), else it sits whole (ko at 240 px gives up its equal segments to fit); in
   a wide window the same words stay on one row */
const CARD_WORDS = { ko: { title: '실행 기록', segs: ['고른 실행', '모든 웹 실행 (12)'] }, en: { title: 'Run history', segs: ['Selected runs', 'All web runs (12)'] } };
for (const lang of ['ko', 'en']) for (const [win, card] of [[390, 300], [390, 240], [1280, null]]) test(`card header ${lang} @${card ?? 'wide'}, longer words`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: win, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=${lang}&rm=1`)}#/dashboard`);
  await p.waitForSelector('main .docs__page .sg-card__header .sg-segmented');
  await p.evaluate(() => document.fonts.ready);
  const r = await p.locator('.docs__page .sg-card', { has: p.locator('.sg-card__header .sg-segmented') }).first().evaluate(async (el, [words, width]) => {
    if (width) el.style.width = el.style.maxWidth = `${width}px`;
    el.querySelector('.sg-card__title').textContent = words.title;
    el.querySelectorAll('.sg-card__actions .sg-segmented__label').forEach((l, i) => { l.textContent = words.segs[i]; l.dataset.label = words.segs[i]; });
    await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
    /* the body's chart redraws at the narrower width once its ResizeObserver has run and React has rendered the
       update (a transition), which can land after the two frames above (Firefox in CI: the drawing still at the
       card's old width, read as the card overflowing); give it up to a second to redraw before measuring the header
       and the card */
    const drawn = () => [...el.querySelectorAll('.sg-chart__plot')].every((plot) => { const svg = plot.querySelector(':scope > svg'); return !!svg && svg.getBoundingClientRect().width <= plot.clientWidth + 0.5; });
    for (const t0 = performance.now(); !drawn() && performance.now() - t0 < 1000;) await new Promise((res) => { requestAnimationFrame(res); setTimeout(res, 50); });
    const h = el.querySelector('.sg-card__header'), title = el.querySelector('.sg-card__title'), desc = el.querySelector('.sg-card__desc');
    const acts = el.querySelector('.sg-card__actions'), seg = acts.querySelector('.sg-segmented'), body = el.querySelector('.sg-card__body');
    const [hr, tr, dr, ar, br] = [h, title, desc, acts, body].map((e) => e.getBoundingClientRect());
    const cs = getComputedStyle(h), start = hr.left + parseFloat(cs.paddingLeft), end = hr.right - parseFloat(cs.paddingRight);
    return { lines: Math.round(tr.height / parseFloat(getComputedStyle(title).lineHeight)), titleW: tr.width, content: end - start,
      wrapped: ar.top >= dr.bottom, start: ar.left - start, end: end - ar.right, above: ar.top - dr.bottom, below: br.top + parseFloat(getComputedStyle(body).paddingTop) - ar.bottom,
      centre: (ar.top + ar.height / 2) - (tr.top + tr.height / 2), actsW: ar.width, scrolls: seg.scrollWidth - seg.clientWidth, segW: seg.clientWidth,
      /* what the segments need at their labels' widths: each item's max-content width (a clone measured out of the
         flow), with the control's own padding */
      need: [...seg.querySelectorAll('.sg-segmented__item')].reduce((sum, it) => { const c = it.cloneNode(true); c.style.cssText = 'position:absolute;visibility:hidden;width:max-content'; seg.append(c); const w = c.getBoundingClientRect().width; c.remove(); return sum + w; }, 0)
        + parseFloat(getComputedStyle(seg).paddingLeft) + parseFloat(getComputedStyle(seg).paddingRight),
      cut: [...seg.querySelectorAll('.sg-segmented__label')].filter((l) => l.scrollWidth > l.clientWidth).map((l) => l.textContent),
      over: h.scrollWidth - h.clientWidth, cardOver: el.scrollWidth - el.clientWidth };
  }, [CARD_WORDS[lang], card]);
  const at = `card header ${lang} @${card ?? 'wide'}`;
  check(`${at}: the title is one line`, r.lines === 1, `${r.lines} lines, ${r.titleW.toFixed(1)} px`);
  if (card) {
    check(`${at}: the title takes the whole row`, Math.abs(r.titleW - r.content) < 1, `${r.titleW.toFixed(1)} of ${r.content.toFixed(1)} px`);
    check(`${at}: the actions wrap under the description, at the content's start`, r.wrapped && Math.abs(r.start) < 1, `start ${r.start.toFixed(1)} px`);
    check(`${at}: 8 px from the description above and from the body below`, Math.abs(r.above - 8) < 0.5 && Math.abs(r.below - 8) < 0.5, `${r.above.toFixed(1)}, ${r.below.toFixed(1)} px`);
    check(`${at}: the actions stay inside the content`, r.actsW <= r.content + 0.5 && r.end > -0.5, `${r.actsW.toFixed(1)} of ${r.content.toFixed(1)} px`);
    check(`${at}: every segment's label is whole`, r.cut.length === 0, r.cut.join(', '));
    check(`${at}: the segmented control scrolls inside its row exactly when its segments do not fit`, (r.need > r.segW + 0.5) === (r.scrolls > 0), `needs ${r.need.toFixed(1)} px in ${r.segW} px, scrolls ${r.scrolls} px`);
  } else {
    check(`${at}: the actions stay on the title's row, at the end`, !r.wrapped && Math.abs(r.end) < 1 && Math.abs(r.centre) <= 1.5, `end ${r.end.toFixed(1)}, centre ${r.centre.toFixed(1)} px`);
  }
  check(`${at}: nothing overflows`, r.over <= 0 && r.cardOver <= 0, `header ${r.over}, card ${r.cardOver}`);
  await p.close();
});

/* ---- IntervalPlot ---- */
test('interval plot', async ({ newPage }) => {
  const p = await open(newPage, 'charts');
  const plots = p.locator('.docs__page .sg-interval');
  await plots.first().waitFor();
  const r = await plots.evaluateAll((ps) => ps.map((e) => {
    const track = e.querySelector('.sg-interval__track').getBoundingClientRect();
    const mid = (s) => { const x = e.querySelector(s)?.getBoundingClientRect(); return x && (x.left + x.width / 2 - track.left) / track.width; };
    const range = e.querySelector('.sg-interval__range')?.getBoundingClientRect();
    const shown = parseFloat(e.closest('li')?.querySelector('.mini-list__num')?.textContent ?? 'NaN');
    /* how far the reference tick reaches past the point and its 2 px ring, above and below */
    const rf = e.querySelector('.sg-interval__ref')?.getBoundingClientRect(), dt = e.querySelector('.sg-interval__dot').getBoundingClientRect();
    return { shown, ref: mid('.sg-interval__ref'), dot: mid('.sg-interval__dot'), lo: range && (range.left - track.left) / track.width, hi: range && (range.right - track.left) / track.width, hidden: e.getAttribute('aria-hidden'), w: track.width,
      past: rf && Math.min(dt.top - 2 - rf.top, rf.bottom - dt.bottom - 2) };
  }));
  check('interval plot: the demo shows several', r.length >= 3, `${r.length}`);
  check('interval plot: the track is the width asked for (150)', r.every((x) => Math.abs(x.w - 150) < 1), r.map((x) => x.w.toFixed(0)).join(','));
  check('interval plot: the reference tick is at 2 of 0–5', r.every((x) => Math.abs(x.ref - 0.4) < 0.015), r.map((x) => x.ref?.toFixed(3)).join(','));
  check('interval plot: the interval lies on the track', r.every((x) => x.lo >= -0.005 && x.hi <= 1.005 && x.hi > x.lo), r.map((x) => `${x.lo?.toFixed(2)}–${x.hi?.toFixed(2)}`).join(' '));
  check('interval plot: each point is at the mean its row shows', r.every((x) => Math.abs(x.dot - x.shown / 5) < 0.01), r.map((x) => `${x.shown}→${(x.dot * 5).toFixed(2)}`).join(' '));
  check('interval plot: the point is inside its interval', r.every((x) => x.dot >= x.lo - 0.01 && x.dot <= x.hi + 0.01), r.map((x) => x.dot?.toFixed(2)).join(','));
  check('interval plot: without a name it is hidden from assistive technology', r.every((x) => x.hidden === 'true'));
  check('interval plot: the reference tick shows above and below a point on it (the 2-day row)', r.every((x) => x.past >= 1.5), r.map((x) => x.past?.toFixed(1)).join(','));
  await p.close();
});

/* ---- MenuLabel, MenuSeparator ---- */
test('menu label, separator and radio group', async ({ newPage }) => {
  const p = await open(newPage, 'overlays');
  const btn = hook(p.locator('[data-demo="menu-popover"]'), 'button', 'directions');
  await btn.click();
  /* portalled: at page scope, by its data-case */
  const menu = hook(p, 'menu', 'directions-menu');
  await menu.waitFor();
  const r = await menu.evaluate((m) => [...m.querySelectorAll('[role]')].filter((e) => ['menuitem', 'menuitemradio', 'menuitemcheckbox', 'separator', 'presentation'].includes(e.getAttribute('role')))
    .map((e) => ({ role: e.getAttribute('role'), text: e.textContent.trim(), h: e.getBoundingClientRect().height, w: e.getBoundingClientRect().width, mw: m.getBoundingClientRect().width, tab: e.tabIndex })));
  const roles = r.map((x) => (x.role.startsWith('menuitem') ? 'item' : x.role));
  check('menu: the label first, three items, the separator, one item', roles.join(',') === 'presentation,item,item,item,separator,item', roles.join(','));
  const label = r[0], sep = r.find((x) => x.role === 'separator');
  check('menu label: it reads "이동 수단" and takes no focus', label?.text === '이동 수단' && label.tab < 0, `"${label?.text}" tabIndex ${label?.tab}`);
  check('menu separator: it takes no focus', sep && sep.tab < 0, `tabIndex ${sep?.tab}`);
  check('menu separator: a thin line across the menu', sep && sep.h > 0 && sep.h <= 9 && sep.w >= sep.mw * 0.8, sep && `${sep.w.toFixed(0)}×${sep.h.toFixed(1)} of ${sep.mw.toFixed(0)}`);
  /* the arrow keys: round the four items and back, never on the label or the separator */
  const seen = [];
  for (let i = 0; i < 5; i++) { await p.keyboard.press('ArrowDown'); seen.push(await p.evaluate(() => `${document.activeElement.getAttribute('role')}:${document.activeElement.textContent.trim()}`)); }
  check('menu: ↓ goes through the items only', seen.every((s) => s.startsWith('menuitem')), seen.join(' | '));
  /* in the menu's order, wrapping from the last to the first */
  const items = r.filter((x) => x.role.startsWith('menuitem')).map((x) => x.text);
  const at = seen.map((s) => items.indexOf(s.slice(s.indexOf(':') + 1)));
  check('menu: ↓ steps to the next item each time, and wraps', at.every((i, k) => i >= 0 && (k === 0 || i === (at[k - 1] + 1) % items.length)), at.join(','));
  /* MenuRadioGroup: the single choice is read as radios in one named group (#118) */
  const radios = async () => menu.evaluate((m) => {
    const g = m.querySelector('[role="group"]');
    return { name: g && document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent,
      radios: [...m.querySelectorAll('[role="menuitemradio"]')].map((e) => ({ text: e.textContent.trim(), on: e.getAttribute('aria-checked'), mark: !!e.querySelector('.sg-menu__check'), inside: !!g?.contains(e) })),
      outside: [...m.querySelectorAll('[role="menuitem"]')].map((e) => !!g?.contains(e)) };
  });
  const g0 = await radios();
  check('menu radio group: named by its label "이동 수단"', g0.name === '이동 수단', `${g0.name}`);
  check('menu radio group: the three modes are menuitemradio inside it, the action after the separator is not', g0.radios.length === 3 && g0.radios.every((x) => x.inside) && g0.outside.length === 1 && !g0.outside[0], JSON.stringify(g0));
  check('menu radio group: exactly one checked, and only it shows the check mark', g0.radios.filter((x) => x.on === 'true').length === 1 && g0.radios.every((x) => x.mark === (x.on === 'true')) && g0.radios.every((x) => x.on === 'true' || x.on === 'false'), g0.radios.map((x) => `${x.text}:${x.on}${x.mark ? '✓' : ''}`).join(' '));
  const other = g0.radios.find((x) => x.on !== 'true').text;
  await menu.getByRole('menuitemradio', { name: other }).focus();
  await p.keyboard.press('Enter');
  const closed = await menu.waitFor({ state: 'detached', timeout: 2000 }).then(() => true, () => false);
  await btn.click(); await menu.waitFor();
  const g1 = await radios();
  check('menu radio group: Enter on another mode closes the menu; opened again, that mode is the checked one', closed && g1.radios.filter((x) => x.on === 'true').map((x) => x.text).join() === other, `${other} → ${g1.radios.map((x) => `${x.text}:${x.on}`).join(' ')}`);
  await p.keyboard.press('Escape');
  await p.close();
});

/* ---- MotionScope (motion as the docs set it: no reduce motion) ---- */
test('motion scope', async ({ newPage }) => {
  const p = await open(newPage, 'motion', { q: '' });
  await p.locator('.docs__page [data-sg-motion]').first().waitFor();
  const r = await p.evaluate(() => [...document.querySelectorAll('.docs__page [data-sg-motion]')].map((e) => ({
    motion: e.getAttribute('data-sg-motion'), display: getComputedStyle(e).display,
    spring: getComputedStyle(e.firstElementChild).getPropertyValue('--sg-spring-snappy-duration').trim(),
  })));
  const cols = ['calm', 'lively', 'playful'].map((m) => r.find((x) => x.motion === m));
  check('motion scope: a column for each personality', cols.every(Boolean), r.map((x) => x.motion).join(','));
  check('motion scope: the wrapper takes no box (display: contents)', cols.every((c) => c?.display === 'contents'), cols.map((c) => c?.display).join(','));
  /* calm settles soonest and playful last (packages/tokens: calm is the most damped, playful the least) */
  const secs = cols.map((c) => parseFloat(c?.spring));
  check('motion scope: each column has its personality\'s springs (calm < lively < playful)', secs[0] < secs[1] && secs[1] < secs[2], cols.map((c) => c?.spring).join(' / '));
  await hook(p.locator('.docs__page [data-sg-motion="playful"]'), 'button', 'menu').click();
  /* portalled, and the only menu open */
  const menu = p.getByRole('menu');
  await menu.waitFor();
  const portal = await menu.evaluate((m) => m.closest('.sg-portal')?.getAttribute('data-sg-motion'));
  check('motion scope: a menu opened inside is portalled with its personality', portal === 'playful', `${portal}`);
  await p.close();
});

/* ---- the docs app: with ?prefetch=1 (a test browser skips prefetching otherwise), once every page's code is in,
   opening another page draws it at once, never the empty page shown while code loads ---- */
test('docs: prefetched pages', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1&prefetch=1')}#/overview`);
  await p.waitForSelector('main .docs__page > *');
  /* the Tables page's own chunk, fetched before anyone opens it (the queue fetches one module at a time, on idle) */
  const tableIn = () => p.evaluate(() => performance.getEntriesByType('resource').some((e) => /\/assets\/table-[\w-]+\.js$/.test(e.name)));
  /* until it is in (every 250 ms, 20 s at most), as the suite polled: not there by then, the check below says so */
  const t0 = Date.now();
  await p.waitForFunction(() => performance.getEntriesByType('resource').some((e) => /\/assets\/table-[\w-]+\.js$/.test(e.name)),
    null, { polling: 250, timeout: 20000 }).catch((e) => { if (e.name !== 'TimeoutError') throw e; });
  const prefetched = await tableIn();
  const r = await p.evaluate(() => new Promise((done) => {
    const before = document.querySelector('main h1')?.textContent, t0 = performance.now();
    let empty = false;
    const mo = new MutationObserver(() => {
      const pg = document.querySelector('main .docs__page');
      if (pg && !pg.childElementCount) empty = true;
      const h = document.querySelector('main h1')?.textContent;
      if (h && h !== before) { mo.disconnect(); done({ empty, ms: performance.now() - t0 }); }
    });
    mo.observe(document.querySelector('main'), { subtree: true, childList: true, characterData: true });
    location.hash = '#/table';
  }));
  check('docs: pages are prefetched once the first is up (the Tables page, before it is opened)', prefetched, `${Date.now() - t0} ms`);
  check('docs: a prefetched page opens without the empty page between', !r.empty, `${r.ms.toFixed(0)} ms`);
  await p.close();
});

/* ---- states drawn from the library's classes, as its components draw them (#602 R-040, R-041, R-161; #605 R-076) ---- */
const DRAWN = `
  <button class="sg-button sg-button--filled" id="z-load" aria-disabled="true" data-loading="true"><span>Save</span><span class="sg-button__spinner">o</span></button>
  <button class="sg-button sg-button--tinted" id="z-off" aria-disabled="true"><span>Save</span></button>
  <button class="sg-button sg-button--neutral" id="z-neutral" aria-disabled="true"><span>Save</span></button>
  <button class="sg-button sg-button--filled sg-composer__send" id="z-send" aria-disabled="true"><span>Send</span></button>
  <button class="sg-button sg-button--plain sg-messagelist__load" id="z-more" aria-disabled="true"><span>Loading</span></button>
  <div class="sg-media"><button class="sg-button sg-button--glass sg-glass" id="z-media" aria-disabled="true" data-loading="true"><span>Next</span><span class="sg-button__spinner">o</span></button></div>
  <div class="sg-glass"><div class="sg-logview__jump"><button class="sg-button sg-button--glass sg-glass sg-logview__jump-button" id="z-jump">End</button></div></div>
  <div class="sg-tabs sg-tabs--pill"><div class="sg-tabs__list"><button class="sg-tabs__tab" aria-selected="true" id="z-pill">A</button></div>
    <div><div class="sg-tabs"><div class="sg-tabs__list" id="z-list"><button class="sg-tabs__tab" aria-selected="true" id="z-in">B</button></div></div></div></div>
  <div class="sg-tabs"><div class="sg-tabs__list" id="z-list0"><button class="sg-tabs__tab" aria-selected="true" id="z-plain">B</button></div></div>`;
for (const mode of ['light', 'dark']) test(`drawn states, ${mode}`, async ({ newPage }) => {
  const p = await newPage();
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&mode=${mode}#/controls`); await p.waitForSelector('main .docs__page > *');
  await p.evaluate(([html, mode]) => { const d = document.createElement('div'); d.id = 'z'; d.className = 'sg-root'; d.dataset.sgTheme = mode; d.innerHTML = html; d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:var(--sg-bg)'; document.body.prepend(d); }, [DRAWN, mode]);
  const css = (sel, props, pseudo) => p.evaluate(([sel, props, pseudo]) => { const c = getComputedStyle(document.querySelector(sel), pseudo); return Object.fromEntries(props.map((k) => [k, c[k]])); }, [sel, props, pseudo]);
  for (const id of ['z-load', 'z-off']) {
    const rest = await css(`#${id}`, ['opacity']);
    await p.keyboard.press('Shift'); await p.locator(`#${id}`).focus();
    const on = await css(`#${id}`, ['opacity', 'outlineStyle']), label = await css(`#${id} > span`, ['opacity']);
    /* at once: nothing on its way that would flash the full face in between */
    const moving = await p.evaluate((id) => document.getElementById(id).getAnimations({ subtree: true }).filter((a) => a instanceof CSSTransition).length, id);
    check(`${id}: dimmed at rest; focused, its ring is whole and what it holds stays dim`, rest.opacity === '0.42' && on.opacity === '1' && on.outlineStyle !== 'none' && label.opacity === (id === 'z-load' ? '0' : '0.42') && moving === 0, JSON.stringify({ rest, on, label, moving }));
  }
  /* the face is dimmed with it (its colour's alpha, 42 % of the one at rest), a loading button's spinner too; a button
     with a look of its own keeps it, focused or not */
  const alpha = (c) => { const m = c.match(/(?:\/|,)\s*([\d.]+)\)$/); return m && (c.startsWith('rgba') || c.includes('/')) ? Number(m[1]) : 1; };
  for (const id of ['z-load', 'z-off', 'z-neutral']) {
    await p.evaluate(() => document.activeElement?.blur()); const rest = alpha((await css(`#${id}`, ['backgroundColor'])).backgroundColor);
    await p.locator(`#${id}`).focus(); const on = alpha((await css(`#${id}`, ['backgroundColor'])).backgroundColor);
    check(`${id}: focused, the face is at 42 % of its own`, Math.abs(on - rest * 0.42) < 0.01, JSON.stringify({ rest, on }));
  }
  for (const id of ['z-send', 'z-more']) {
    const KEEP = ['opacity', 'backgroundColor', 'color'];
    await p.evaluate(() => document.activeElement?.blur()); const rest = [await css(`#${id}`, KEEP), await css(`#${id} > span`, KEEP)];
    await p.locator(`#${id}`).focus(); const on = [await css(`#${id}`, KEEP), await css(`#${id} > span`, KEEP)];
    check(`${id}: a look of its own, the same when focused`, JSON.stringify(rest) === JSON.stringify(on) && on[0].opacity === '1' && on[1].opacity === '1', JSON.stringify({ rest, on }));
  }
  await p.locator('#z-media').focus();
  await p.evaluate(() => { for (const an of document.querySelector('#z-media').getAnimations({ subtree: true })) an.finish(); });   /* the spinner in */
  const media = [(await css('#z-media > span', ['opacity'])).opacity, (await css('#z-media .sg-button__spinner', ['opacity'])).opacity];
  check('a loading button over media: its label hidden, its spinner shown', media[0] === '0' && Math.abs(Number(media[1]) - 0.42) < 0.01, JSON.stringify(media));
  const jump = await css('#z-jump', ['backgroundColor', 'boxShadow']), rim = await css('#z-jump', ['display'], '::before');
  check('LogView jump button in a glass pane: an opaque fill, a shadow and its rim', !/rgba\(.*, 0?\.?\d*\)|transparent|\/ 0/.test(jump.backgroundColor) && jump.boxShadow !== 'none' && rim.display === 'block', JSON.stringify({ jump, rim }));
  const LOOK = ['height', 'backgroundColor', 'boxShadow', 'paddingLeft', 'borderRadius'], LIST = ['flexWrap', 'overflowX', 'gap'];
  const [inner, plain, pill] = [await css('#z-in', LOOK), await css('#z-plain', LOOK), await css('#z-pill', LOOK)];
  check('an underline Tabs in a pill Tabs\' panel looks as one on its own, and the pill as a pill', JSON.stringify(inner) === JSON.stringify(plain) && JSON.stringify(pill) !== JSON.stringify(plain)
    && JSON.stringify(await css('#z-list', LIST)) === JSON.stringify(await css('#z-list0', LIST)), JSON.stringify({ inner, plain, pill }));
});
/* a List whose titles take up to two lines (#607 R-207), the tint of a value chip and of a Send that cannot be used
   (#608 R-101, R-096) */
const ROW = (title, sub = '') => `<li class="sg-list-row"><button class="sg-list-item sg-list-item--action"><span class="sg-list-item__leading"><svg viewBox="0 0 1 1"></svg></span><span class="sg-list-item__text"><span class="sg-list-item__title">${title}</span>${sub}</span><span class="sg-list-item__trailing">3</span></button></li>`;
const LONG = '이번 주 날씨와 토양 수분을 확인하고 물 주기 일정과 비교한 다음 정리하기', SUB = '<span class="sg-list-item__subtitle">S</span>';
test('a list with titles of up to two lines; tints in high contrast', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&mode=light#/controls`); await p.waitForSelector('main .docs__page > *');
  const draw = (theme) => p.evaluate(([html, theme]) => { document.getElementById('z')?.remove(); const d = document.createElement('div'); d.id = 'z'; d.className = 'sg-root'; d.dataset.sgTheme = theme; d.innerHTML = html; d.style.cssText = 'position:fixed;inset:0;z-index:9999;width:240px;background:var(--sg-bg)'; document.body.prepend(d); },
    [`<ul class="sg-list sg-list--title-2" id="z-r">${ROW('A')}${ROW(LONG)}${ROW('A', SUB)}<li class="sg-list-row sg-list-item" id="z-hid" hidden>B</li></ul><ul class="sg-list sg-list--compact sg-list--title-2" id="z-c">${ROW('A')}${ROW(LONG)}${ROW('A', SUB)}<li class="sg-list-row"><ul class="sg-list" id="z-n">${ROW(LONG)}</ul></li></ul>
      <span class="sg-combobox__chip" id="z-chip">A</span><span class="sg-combobox__count" id="z-count">2</span><button class="sg-button sg-button--filled sg-composer__send" id="z-send" aria-disabled="true">S</button><i id="z-ref" style="color:var(--sg-accent-text);background:var(--sg-accent-soft)"></i>`, theme]);
  await draw('light');
  const rows = await p.evaluate(() => Object.fromEntries(['z-r', 'z-c', 'z-n'].map((id) => [id, [...document.querySelectorAll(`#${id} > .sg-list-row > .sg-list-item`)].map((r) => {
    const t = r.querySelector('.sg-list-item__title'), b = t.getBoundingClientRect(), lh = parseFloat(getComputedStyle(t).lineHeight), first = b.top + lh / 2;
    const off = (s) => { const q = r.querySelector(s).getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - first); };
    return { h: r.getBoundingClientRect().height, lines: Math.round(b.height / lh), off: Math.max(off('.sg-list-item__leading'), off('.sg-list-item__trailing')) };
  })])));
  const is = (id, want) => rows[id].length === want.length && rows[id].every((r, i) => Math.abs(r.h - want[i][0]) < 0.6 && r.lines === want[i][1]);
  check('list titleLines={2}: rows of 52 and 60 px (compact 36 and 56), 56 and 54 with a subtitle', is('z-r', [[52, 1], [60, 2], [56, 1]]) && is('z-c', [[36, 1], [56, 2], [54, 1]]), JSON.stringify(rows));
  check('list titleLines={2}: the icon and the trailing content are centred on the title\'s first line', [...rows['z-r'], ...rows['z-c']].every((r) => r.off < 0.6), JSON.stringify(rows));
  /* trailing content that leaves the title no room stays on its line, and a hidden plain row stays hidden */
  const tight = await p.evaluate(() => { const r = document.querySelector('#z-r .sg-list-item'), t = r.querySelector('.sg-list-item__trailing'), l = r.querySelector('.sg-list-item__leading'); t.style.width = '180px'; const a = t.getBoundingClientRect(), b = l.getBoundingClientRect(); return { off: a.top + a.height / 2 - b.top - b.height / 2, hidden: getComputedStyle(document.getElementById('z-hid')).display }; });
  check('list titleLines={2}: wide trailing content stays on the first line; a hidden row takes no room', Math.abs(tight.off) < 0.6 && tight.hidden === 'none', JSON.stringify(tight));
  check('list titleLines={2}: a list inside it keeps one line', is('z-n', [[52, 1]]), JSON.stringify(rows['z-n']));
  const look = () => p.evaluate(() => { const c = (id) => getComputedStyle(document.getElementById(id)), r = c('z-ref'), s = c('z-send'); return { chip: c('z-chip').boxShadow, count: c('z-count').boxShadow, send: s.boxShadow, tint: s.color === r.color && s.backgroundColor === r.backgroundColor }; });
  for (const theme of ['light', 'dark', 'light-hc', 'dark-hc']) {
    await draw(theme); const l = await look(), hc = theme.endsWith('-hc');
    check(`${theme}: Send that cannot be used is the accent text on its tint${hc ? ', with an edge; value chips and the count are outlined' : ''}`, l.tint && [l.chip, l.count, l.send].every((s) => (hc ? s.includes('inset') && !s.startsWith('rgba(0, 0, 0, 0)') : s.startsWith('rgba(0, 0, 0, 0)'))), JSON.stringify(l));
  }
  await p.close();
});
/* high contrast (#608 R-100, R-102, R-103, R-105): what cannot be used is not dimmed, and the marks keep solid colours */
test('drawn states, high contrast', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&mode=light#/controls`); await p.waitForSelector('main .docs__page > *');
  const V = ['filled', 'tinted', 'neutral', 'plain'], html = `${V.map((v) => `<button class="sg-button sg-button--${v}" id="h-${v}" disabled><span>A</span></button>`).join('')}
    <button class="sg-button sg-button--neutral" id="h-on" aria-pressed="true" disabled><span>A</span></button><button class="sg-button sg-button--glass sg-glass" id="h-glass" disabled><span>A</span></button>
    <button class="sg-button sg-button--filled" id="h-load" aria-disabled="true" data-loading="true"><span>A</span><span class="sg-button__spinner">o</span></button>
    <div class="sg-glass sg-glass--clear"><button class="sg-button sg-button--glass sg-glass" id="h-clear" disabled><span>A</span></button></div>
    <button class="sg-button sg-button--neutral" id="h-fon" aria-pressed="true" aria-disabled="true"><span>A</span></button><button class="sg-button sg-button--filled" id="h-foff" aria-disabled="true"><span>A</span></button>
    <div class="sg-banner sg-banner--danger"><div class="sg-banner__main"><div class="sg-banner__actions"><button class="sg-button sg-button--tinted" id="h-banner" disabled><span>A</span></button></div></div></div>
    <button class="sg-chip" id="h-chip" disabled>A</button><button class="sg-chip" id="h-chip-on" aria-pressed="true" disabled>A</button>
    <ul><li class="sg-tasklist__item" data-change="removed"><div class="sg-tasklist__head"><span class="sg-tasklist__title"><span class="sg-statusdot" id="h-dot"></span></span></div></li></ul>
    <span class="sg-interval" data-tone="accent"><span class="sg-interval__range" id="h-range"></span></span>
    <i id="h-ref" style="color:var(--sg-label-secondary);background:var(--sg-surface);outline:1px solid var(--sg-accent-text)"></i>`;
  for (const theme of ['light', 'light-hc', 'dark-hc']) {
    const r = await p.evaluate(([html, theme]) => {
      document.getElementById('z')?.remove(); const d = document.createElement('div'); d.id = 'z'; d.className = 'sg-root'; d.dataset.sgTheme = theme; d.innerHTML = html; d.style.cssText = 'position:fixed;inset:0;z-index:9999;background:var(--sg-bg)'; document.body.prepend(d);
      const o = {}; for (const e of d.querySelectorAll('[id^="h-"]')) { const c = getComputedStyle(e); o[e.id.slice(2)] = { o: c.opacity, c: c.color, bg: c.backgroundColor, line: `${c.outlineStyle} ${c.outlineWidth}`, lc: c.outlineColor, sh: c.boxShadow }; }
      const rim = getComputedStyle(d.querySelector('#h-glass'), '::before'); o.rim = rim.display; return o;
    }, [html, theme]);
    const all = [...V, 'on', 'glass', 'chip', 'chip-on'];
    if (theme === 'light') { check('light: what cannot be used is dimmed, with no dashed edge; a removed step\'s mark at half', all.every((k) => r[k].o === '0.42' && r[k].line.startsWith('none')) && r.dot.o === '0.5', JSON.stringify(r)); continue; }
    check(`${theme}: what cannot be used keeps its text whole, in the secondary colour, with no fill`, all.every((k) => r[k].o === '1' && r[k].c === r.ref.c) && all.filter((k) => k !== 'glass').every((k) => r[k].bg === 'rgba(0, 0, 0, 0)'), JSON.stringify(r));
    check(`${theme}: and a dashed edge, thicker when chosen; a plain button none`, ['filled', 'tinted', 'neutral', 'glass', 'chip'].every((k) => r[k].line === 'dashed 1px') && ['on', 'chip-on'].every((k) => r[k].line === 'dashed 2px') && r.plain.line.startsWith('none') && r.rim === 'none', JSON.stringify(r));
    check(`${theme}: so does a banner's own action; in clear glass the white ink stays`, r.banner.c === r.ref.c && r.banner.bg === 'rgba(0, 0, 0, 0)' && r.clear.c === 'rgb(255, 255, 255)', JSON.stringify([r.banner, r.clear]));
    /* with the keyboard's focus the outline is the ring: the edge is an inner line, thicker when pressed */
    await p.keyboard.press('Shift'); const f = {};
    for (const k of ['foff', 'fon']) f[k] = await p.evaluate((id) => { const e = document.getElementById(id); e.focus(); const c = getComputedStyle(e); return [c.boxShadow, c.outlineStyle]; }, `h-${k}`);
    check(`${theme}: focused, it keeps an edge under the ring, thicker when pressed`, / 1px inset/.test(f.foff[0]) && / 2px inset/.test(f.fon[0]) && f.foff[1] === 'solid' && f.fon[1] === 'solid', JSON.stringify(f));
    check(`${theme}: a loading button stays dimmed; a removed step's mark is whole; an interval's range is hollow, edged in the accent's text colour`, r.load.o === '0.42' && r.dot.o === '1' && r.range.bg === r.ref.bg && r.range.sh.includes('inset') && r.range.sh.startsWith(r.ref.lc), JSON.stringify(r));
  }
  await p.close();
});
test('a skeleton\'s band follows its nearest theme, or the system', async ({ newPage }) => {
  const p = await newPage({ colorScheme: 'dark' });
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&mode=light#/controls`); await p.waitForSelector('main .docs__page > *');
  const at = await p.evaluate(() => {
    document.body.insertAdjacentHTML('afterbegin', '<div class="z"><i class="sg-skeleton"></i></div><div data-sg-theme="dark"><i class="sg-skeleton"></i><div data-sg-theme="light"><i class="sg-skeleton"></i></div></div>');
    const html = document.documentElement, own = html.getAttribute('data-sg-theme');
    html.removeAttribute('data-sg-theme');
    const band = (e) => { e.style.color = 'var(--sg-skeleton-light)'; return Math.round(100 * Number(getComputedStyle(e).color.match(/([\d.]+)\)$/)?.[1])); };
    const r = [...document.querySelectorAll('body > .z .sg-skeleton, body > [data-sg-theme] .sg-skeleton')].slice(0, 3).map(band);
    if (own !== null) html.setAttribute('data-sg-theme', own);
    return r;
  });
  check('no theme on a dark system: 9 %; in a dark theme: 9 %; in a light theme inside it: 55 %', JSON.stringify(at) === '[9,9,55]', JSON.stringify(at));
});
