// SpanChart (#416) on the docs' charts page: the running bars end square on the now line with "Running" (실행 중)
// 4 px above them and 4 px before the line, "Now" (현재) kept inside the plot; the hit areas are 24 px or more, but
// where they meet a neighbour's on the same level halfway between the two marks (#531), and never overlap; the
// keyboard ring is drawn round the mark, even on every side, and never reaches into a caption line, for every bar in
// turn at 1280 px and at 390 px; the keys move within a lane and between lanes, Enter chooses and the demo's readout
// follows; hiding a kind takes its bars out; a change of the domain moves the bars, the now line and the hit areas
// together, frame by frame; replaying the run grows the running bar with now and keeps the caption with it; right to
// left mirrors the drawing and the arrow keys; forced colours draw every mark form in the system colours. Parts (#527):
// each model call's wait for its first response is a segment of its bar, 2 px from the rest, at 1280 and 390 px; hiding
// the waiting kind in the legend draws the waits in the call's colour, the gaps gone, and showing it again splits them.
// A value axis (#35): bars and ticks at their numbers, the table's and tooltip's words, the keys and the legend.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/spanchart.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/spanchart -g 'en dark' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, the
//   dark test leaves Q's theme out, and forced colours Q's theme and transparency)
// covers: data   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: SpanChart, Button, SegmentedControl   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own; the Korean 1280 px block stays one test, each step (a kind hidden, the domain moved and turned
// back, the run replayed) starting from what the one before left. The checks are the suite's own lines, with the same
// names. Each test names its language, as the suite did, whatever E2E_LANG says. Forced colours, emulated in Chromium
// only, skips in the other engines. In Firefox the browser is launched, as the suite's was, with the docs' port let
// through Firefox's list of banned ports (E2E_PORT may name one), one per worker. The suite's one fixed wait, 100 ms
// between reads of whether the chart has settled, is now the interval of an expect.poll on that same read (15 s at
// most: its 100 tries took 10 s and the reads' own two frames each). The page errors of every test are checked
// together at the end of the run (line-reporter.mjs), in place of the suite's own "no page errors" line.
import { test as base, check, skip, withQ, engine, launch, expect, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* Firefox refuses a few ports (E2E_PORT may be one): the suite's browser let the docs' port through, so this one does */
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
});
const THEME = ['mode', 'hc'], PAINT = ['mode', 'hc', 'rt'];
const DEMO = '[data-demo="span-chart"]';
/* the chart's own words, in the language each test names */
const KO = words('ko-KR'), EN = words('en-US');
/* the demo's time range (data-case="range"), its options by their hooks: the whole run, the first 8 seconds */
const ALL = 'all', START = 'start';
const range = (p, id) => hook(hook(p.locator(DEMO), 'radiogroup', 'range'), 'radio', id);

/* the chart settled: drawn, its entrance over (no animation running on a mark), and still for two frames; read every
   100 ms until it is, 15 s at most (the suite's 100 tries, 100 ms apart, each read waiting two frames) */
const settled = (p) => expect.poll(() => p.evaluate((DEMO) => new Promise((done) => {
  const root = document.querySelector(`${DEMO} .sg-spanchart`);
  if (!root?.querySelector('g[data-sid]') || root.getAnimations({ subtree: true }).some((a) => a.playState === 'running')) return done(false);
  const snap = () => [...root.querySelectorAll('[data-part="body"]')].map((e) => e.getAttribute('d')).join() + [...root.querySelectorAll('g[data-sid], text[data-cap], .sg-spanchart__now')].map((e) => { const s = getComputedStyle(e); return s.transform + s.opacity; }).join() + [...root.querySelectorAll('button[data-id]')].map((e) => e.style.transform).join();
  const a = snap();
  requestAnimationFrame(() => requestAnimationFrame(() => done(snap() === a)));
}), DEMO), { message: 'the chart did not settle', intervals: [100], timeout: 15000 }).toBe(true);
const open = async (newPage, q = 'lang=ko', width = 1280, opts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 1000 }, ...opts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/charts`);
  await p.locator(DEMO).waitFor();
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await settled(p);
  return p;
};

/* the drawing measured in the page: the now line, each running bar's end and its caption (by the text's advance, not
   its box: Firefox's box takes in the halo's stroke), every hit area, and the caption lines (16 px, centred on the
   caption's y) in page px */
const geo = (p) => p.evaluate((DEMO) => {
  const root = document.querySelector(`${DEMO} .sg-spanchart`), plot = root.querySelector('.sg-spanchart__plot');
  const pr = plot.getBoundingClientRect();
  const line = plot.querySelector('line.sg-spanchart__now'), lr = line?.getAttribute('visibility') === 'hidden' ? null : line?.getBoundingClientRect();
  const caps = [...plot.querySelectorAll('text[data-cap]')].map((t) => {
    const x0 = t.getStartPositionOfChar(0).x, y = +t.getAttribute('y') + pr.top;
    const bar = plot.querySelector(`g[data-sid="${t.dataset.cap}"] [data-part="body"]`).getBoundingClientRect();
    return { id: t.dataset.cap, text: t.textContent, left: pr.left + x0, right: pr.left + x0 + t.getComputedTextLength(), line: [y - 8, y + 8], bar: { left: bar.left, right: bar.right, top: bar.top } };
  });
  const hits = [...plot.querySelectorAll('button.sg-spanchart__hit')].map((h) => { const r = h.getBoundingClientRect(); return { id: h.dataset.id, name: h.getAttribute('aria-label'), left: r.left, right: r.right, top: r.top, bottom: r.bottom, w: r.width, h: r.height }; });
  const nowText = root.querySelector('.sg-spanchart__now-text');
  const nt = nowText && nowText.getAttribute('visibility') !== 'hidden' ? nowText.getBoundingClientRect() : null;
  return { plot: { left: pr.left, right: pr.right, top: pr.top, bottom: pr.bottom }, now: lr ? lr.left + lr.width / 2 : null, nowText: nt && { left: nt.left, right: nt.right, text: nowText.textContent }, caps, hits };
}, DEMO);
/* the focused bar's ring as drawn: its outer edge (the path's centre line, 1 px out to the stroke's edge) and its
   distance from the mark on each side. Shapes are measured by their geometry on the page (Firefox's boxes take in the
   stroke) */
const ringOf = (p) => p.evaluate((DEMO) => {
  const path = document.querySelector(`${DEMO} .sg-spanchart__focus`), a = document.activeElement;
  if (!path || path.getAttribute('display') === 'none') return null;
  const box = (el) => {
    const bb = el.getBBox(), m = el.getScreenCTM();
    const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    const xs = pts.map((q) => q.x), ys = pts.map((q) => q.y);
    return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
  };
  const r = box(path), id = a?.dataset?.id;
  const g = document.querySelector(`${DEMO} g[data-sid="${id}"]`), body = g && box(g.querySelector('[data-part="body"]'));
  const circle = g?.querySelector('[data-part="glyph"] circle'), glyph = circle && box(circle);
  const right = glyph ? Math.max(body.right, glyph.right) : body.right;
  return { id, name: a.getAttribute('aria-label'), form: g?.dataset.form, outer: { top: r.top - 1, bottom: r.bottom + 1, left: r.left - 1, right: r.right + 1 }, sides: [body.top - r.top, r.bottom - body.bottom, body.left - r.left, r.right - right] };
}, DEMO);
const near = (a, b, d = 1) => Math.abs(a - b) <= d;
/* the hit areas the marks want, in page px (run in the page, from its source): each mark's extent (with a failed bar's
   glyph) widened to 24 px about its centre and kept inside the plot, 24 px tall about the bar's centre; then in each
   row (marks whose 24 px bands overlap at all, in any lane: one level once settled), taken by the
   marks' middles, where one area and the next would overlap the two meet in the gap between the marks as drawn
   (halfway, moved as little as keeps both 24 px, else as even as the gap allows; halfway where the marks overlap),
   kept strictly between the two middles; a target left under 24 px grows towards 24 px on a side it does not share,
   up to its neighbour or the plot's edge; and none is under 1 px (#531). `marks`: { id, l, r, c, cy, ty } for every
   mark drawn that has a button (c: its body's middle; ty: its button's top as the chart wrote it, on the bars' 0.01 px
   grid, which decides the rows); `pr`: the plot's box; `rtl`: the chart drawn right to left (worked in time order,
   mirrored back) */
const WANTS = String(function wants(marksIn, pr, rtl = false) {
  const f = (x) => (rtl ? pr.left + pr.right - x : x);
  const marks = marksIn.map((m) => ({ ...m, l: Math.min(f(m.l), f(m.r)), r: Math.max(f(m.l), f(m.r)), c: f(m.c) }));
  const out = new Map();
  for (const m of marks) {
    let l = m.l, rr = m.r;
    if (rr - l < 24) { const c = (l + rr) / 2; l = c - 12; rr = c + 12; }
    if (l < pr.left) { rr += pr.left - l; l = pr.left; }
    if (rr > pr.right) { l = Math.max(pr.left, l - (rr - pr.right)); rr = pr.right; }
    out.set(m.id, { left: l, right: rr, top: m.cy - 12, bottom: m.cy + 12, m, c: Math.min(rr, Math.max(l, m.c)) });
  }
  const all = [...out.values()].sort((a, b) => a.m.ty - b.m.ty);
  for (let j0 = 0; j0 < all.length;) {
    let j1 = j0 + 1;
    while (j1 < all.length && all[j1].m.ty - all[j1 - 1].m.ty < 23.995) j1++;
    const row = all.slice(j0, j1).sort((a, b) => a.c - b.c);
    j0 = j1;
    const cut = row.map(() => [false, false]);
    for (let j = 1; j < row.length; j++) {
      const A = row[j - 1], B = row[j];
      if (A.right <= B.left) continue;
      const clamp = (x, l, h) => Math.min(h, Math.max(l, x));
      const g = Math.min(0.5, (B.c - A.c) / 4), lo = A.c + g, hi = B.c - g, ea = A.m.r, eb = B.m.l, want = (ea + eb) / 2;
      let mid;
      if (!(lo <= hi)) mid = (A.c + B.c) / 2;
      else if (ea <= eb && Math.max(lo, ea) <= Math.min(hi, eb)) {
        const aL = cut[j - 1][0] ? A.left : Math.min(A.left, j > 1 ? row[j - 2].right : pr.left), bR = Math.max(B.right, j + 1 < row.length ? row[j + 1].left : pr.right);
        const l1 = Math.max(lo, ea), h1 = Math.min(hi, eb), l2 = Math.max(l1, aL + 24), h2 = Math.min(h1, bR - 24);
        mid = l2 <= h2 ? clamp(want, l2, h2) : clamp((aL + bR) / 2, l1, h1);
      } else mid = clamp(want, lo, hi);
      A.right = mid; B.left = mid; cut[j - 1][1] = true; cut[j][0] = true;
    }
    for (let j = 0; j < row.length; j++) {
      const h = row[j];
      if (h.right - h.left >= 24) continue;
      if (!cut[j][0]) h.left = Math.min(h.left, Math.max(j > 0 ? row[j - 1].right : pr.left, h.right - 24));
      if (!cut[j][1]) h.right = Math.max(h.right, Math.min(j < row.length - 1 ? row[j + 1].left : pr.right, h.left + 24));
    }
    for (let j = 0; j < row.length; j++) {
      const h = row[j];
      if (j > 0) h.left = Math.max(h.left, row[j - 1].right);
      if (h.right < h.left + 1) h.right = h.left + 1;
    }
    let limit = pr.right;
    for (let j = row.length - 1; j >= 0; j--) {
      const h = row[j];
      if (h.right > limit) h.right = limit;
      if (h.left > h.right - 1) h.left = h.right - 1;
      limit = h.left;
    }
  }
  if (rtl) for (const w of out.values()) [w.left, w.right] = [f(w.right), f(w.left)];
  return out;
});
const overlaps = (hits) => {
  const out = [];
  for (let i = 0; i < hits.length; i++) for (let j = i + 1; j < hits.length; j++) {
    const a = hits[i], c = hits[j];
    if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) out.push(`${a.name} × ${c.name}`);
  }
  return out;
};
const intoCaption = (ring, caps) => caps.filter((c) => ring.outer.top < c.line[1] - 0.5 && ring.outer.bottom > c.line[0] + 0.5 && ring.outer.left < c.right && ring.outer.right > c.left).map((c) => c.id);
const checkLayout = (label, g, word) => {
  check(`${label}: two running bars, each with its caption`, g.caps.length === 2 && g.caps.every((c) => c.text === word), JSON.stringify(g.caps.map((c) => c.text)));
  check(`${label}: running bars end on the now line`, g.now !== null && g.caps.every((c) => near(c.bar.right, g.now, 1)), `${g.now} ${g.caps.map((c) => c.bar.right).join(' ')}`);
  /* 4 px from the line's 1 px stroke: 4.5 from its centre, with half a pixel either way */
  check(`${label}: each caption ends 4 px before the now line`, g.caps.every((c) => g.now - c.right >= 4 && g.now - c.right <= 5.5), g.caps.map((c) => (g.now - c.right).toFixed(1)).join(' '));
  check(`${label}: each caption line ends 4 px above its bar`, g.caps.every((c) => near(c.bar.top - c.line[1], 4, 0.5)), g.caps.map((c) => (c.bar.top - c.line[1]).toFixed(1)).join(' '));
  check(`${label}: "Now" stays inside the plot, 4 px in`, g.nowText && g.nowText.left >= g.plot.left + 3.5 && g.nowText.right <= g.plot.right - 3.5, JSON.stringify(g.nowText));
  /* narrower only where it meets a neighbour's on its level (#531) */
  const meets = (h) => g.hits.some((o) => o !== h && near(o.top, h.top, 0.5) && (near(o.right, h.left, 0.5) || near(o.left, h.right, 0.5)));
  const narrow = g.hits.filter((h) => h.h < 23.9 || h.w < 1 || (h.w < 23.9 && !meets(h)));
  check(`${label}: hit areas 24 px or more, or (1 px or more) meeting a neighbour's`, narrow.length === 0, narrow.map((h) => h.name).join(', '));
  const ov = overlaps(g.hits);
  check(`${label}: no hit areas overlap`, ov.length === 0, ov.join('; '));
};
/* each button against its mark, on all four sides: the mark's extent (with a failed bar's glyph), widened to 24 px about
   its centre and kept inside the plot; 24 px tall about the bar's centre. No scale left over from a move, and no two
   overlapping */
const hitsMatch = async (p, label) => {
  const r = await p.evaluate(([DEMO, WANTS]) => {
    const plot = document.querySelector(`${DEMO} .sg-spanchart__plot`), pr = plot.getBoundingClientRect();
    const box = (el) => {
      const bb = el.getBBox(), m = el.getScreenCTM();
      const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
      return { left: Math.min(pts[0].x, pts[1].x), right: Math.max(pts[0].x, pts[1].x), top: Math.min(pts[0].y, pts[1].y), bottom: Math.max(pts[0].y, pts[1].y) };
    };
    const marks = [...plot.querySelectorAll('g[data-sid]')].filter((g) => g.getAttribute('display') !== 'none' && plot.querySelector(`button[data-id="${g.dataset.sid}"]`)).map((g) => {
      const b = box(g.querySelector('[data-part="body"]')), gl = g.querySelector('[data-part="glyph"] circle');
      let l = b.left, rr = b.right;
      if (gl) { const c = box(gl); l = Math.min(l, c.left); rr = Math.max(rr, c.right); }
      const ty = +(plot.querySelector(`button[data-id="${g.dataset.sid}"]`).style.transform.match(/translate\([^,]+,\s*([-\d.e]+)px\)/)?.[1] ?? NaN);
      return { id: g.dataset.sid, l, r: rr, c: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2, ty };
    });
    const wants = new Function(`return ${WANTS}`)()(marks, pr, getComputedStyle(plot).direction === 'rtl');
    const bad = [], rects = [];
    for (const h of plot.querySelectorAll('button[data-id]')) {
      const want = wants.get(h.dataset.id);
      const got = h.getBoundingClientRect();
      /* independent of the model: each button holds its own mark's middle (kept inside the plot), and is 1 px wide */
      const mk = marks.find((m) => m.id === h.dataset.id), mc = mk && Math.min(pr.right, Math.max(pr.left, mk.c));
      if (!mk || mc < got.left - 0.5 || mc > got.right + 0.5 || got.width < 0.99) bad.push(`${h.getAttribute('aria-label')} does not hold its mark's middle, or is under 1 px (${got.left.toFixed(1)}–${got.right.toFixed(1)})`);
      rects.push({ id: h.dataset.id, left: got.left, right: got.right, top: got.top, bottom: got.bottom });
      const off = ['left', 'right', 'top', 'bottom'].filter((k) => Math.abs(got[k] - want[k]) > 1.01);
      if (off.length || /scale/.test(h.style.transform)) bad.push(`${h.getAttribute('aria-label')} ${off.map((k) => `${k} ${got[k].toFixed(1)}≠${want[k].toFixed(1)}`).join(' ')} ${h.style.transform}`);
    }
    return { bad, rects };
  }, [DEMO, WANTS]);
  check(`${label}: every button matches its mark on all four sides, unscaled`, r.bad.length === 0, r.bad.slice(0, 4).join('; '));
  const ov = overlaps(r.rects.map((x) => ({ ...x, name: x.id })));
  check(`${label}: no buttons overlap`, ov.length === 0, ov.join('; '));
};
/* records every frame for `ms` into window.__frames: the now line, the running bars' ends, buttons that do not match
   their marks as painted (four sides, as hitsMatch), captions or buttons shown for marks not drawn, and drawn marks
   whose caption or button is hidden. With `track` (a mark's id) and `reverse` (a radio's hook in the time range): on
   the first frame where that mark is not drawn while a button still shows the move's scale, the radio is clicked from
   that frame; from then on, each frame where the mark is drawn records whether its button and caption are there as
   they must be */
const startSampler = (p, ms, opt = {}) => p.evaluate(([DEMO, ms, opt, WANTS]) => {
  const plot = document.querySelector(`${DEMO} .sg-spanchart__plot`);
  const out = (window.__frames = []);
  const t0 = performance.now();
  const wantsOf = new Function(`return ${WANTS}`)();
  const box = (el) => {
    const bb = el.getBBox(), m = el.getScreenCTM();
    const pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m));
    return { left: Math.min(pts[0].x, pts[1].x), right: Math.max(pts[0].x, pts[1].x), top: Math.min(pts[0].y, pts[1].y), bottom: Math.max(pts[0].y, pts[1].y) };
  };
  const tick = () => {
    const pr = plot.getBoundingClientRect();
    const line = plot.querySelector('line.sg-spanchart__now'), shows = line && line.getAttribute('visibility') !== 'hidden';
    const nx = shows ? line.getBoundingClientRect().left + 0.5 : null;
    const drawn = (id) => { const g = plot.querySelector(`g[data-sid="${id}"]`); return !!g && g.getAttribute('display') !== 'none'; };
    const running = [...plot.querySelectorAll('text[data-cap]')].filter((t) => drawn(t.dataset.cap)).map((t) => plot.querySelector(`g[data-sid="${t.dataset.cap}"] [data-part="body"]`).getBoundingClientRect().right);
    const off = [], missing = [];
    /* a shown button's sides that differ from its mark's as painted (the hit area round the body and glyph, 24 px at
       least, kept inside the plot, meeting a neighbour's on its level halfway between the marks) */
    const marks = [...plot.querySelectorAll('g[data-sid]')].filter((g) => drawn(g.dataset.sid) && plot.querySelector(`button[data-id="${g.dataset.sid}"]`)).map((g) => {
      const b = box(g.querySelector('[data-part="body"]')), gl = g.querySelector('[data-part="glyph"] circle');
      let l = b.left, rr = b.right;
      if (gl) { const c = box(gl); l = Math.min(l, c.left); rr = Math.max(rr, c.right); }
      const ty = +(plot.querySelector(`button[data-id="${g.dataset.sid}"]`).style.transform.match(/translate\([^,]+,\s*([-\d.e]+)px\)/)?.[1] ?? NaN);
      return { id: g.dataset.sid, l, r: rr, c: (b.left + b.right) / 2, cy: (b.top + b.bottom) / 2, ty };
    });
    const wants = wantsOf(marks, pr, getComputedStyle(plot).direction === 'rtl');
    const sidesOff = (h) => {
      const want = wants.get(h.dataset.id), got = h.getBoundingClientRect();
      if (!want) return ['no mark'];
      return ['left', 'right', 'top', 'bottom'].filter((k) => Math.abs(got[k] - want[k]) > 1.01).map((k) => `${k} ${got[k].toFixed(1)}≠${want[k].toFixed(1)}`);
    };
    for (const h of plot.querySelectorAll('button[data-id]')) {
      if (h.style.visibility === 'hidden' || !drawn(h.dataset.id)) continue;
      const bad = sidesOff(h);
      if (bad.length) off.push(`${h.dataset.id} ${bad.join(' ')}`);
    }
    /* the tracked mark: the turn back taken on the first frame it has left while the move still runs; then, on every
       frame it is drawn, its button there and on its mark, its caption there at the mark's opacity */
    let ret = null;
    /* the move under way: a shown button still scaled with its mark */
    const scaled = [...plot.querySelectorAll('button[data-id]')].some((h) => h.style.visibility !== 'hidden' && /scaleX/.test(h.style.transform));
    if (opt.track) {
      const id = opt.track;
      if (opt.reverse !== undefined && window.__reversedAt === undefined && !drawn(id) && scaled) {
        const radio = [...document.querySelectorAll(`${DEMO} [role="radiogroup"][data-case="range"] [role="radio"]`)].find((r) => r.dataset.case === opt.reverse);
        window.__reversedAt = performance.now() - t0;
        radio.click();
      } else if (window.__reversedAt !== undefined && drawn(id)) {
        const g = plot.querySelector(`g[data-sid="${id}"]`), h = plot.querySelector(`button[data-id="${id}"]`), t = plot.querySelector(`text[data-cap="${id}"]`);
        const gOp = +(g.getAttribute('opacity') ?? 1), tOp = t ? +(t.getAttribute('opacity') ?? 1) : null;
        const bad = [];
        if (!h || h.style.visibility === 'hidden') bad.push('no button');
        else { const sides = sidesOff(h); if (sides.length) bad.push(`button ${sides.join(' ')}`); }
        if (!t || t.getAttribute('display') === 'none') bad.push('no caption');
        else if (Math.abs(tOp - gOp) > 0.01) bad.push(`caption opacity ${tOp} ≠ mark ${gOp}`);
        ret = { op: gOp, bad };
      }
    }
    const orphans = [
      ...[...plot.querySelectorAll('text[data-cap]')].filter((t) => t.getAttribute('display') !== 'none' && +(t.getAttribute('opacity') ?? 1) > 0.05 && !drawn(t.dataset.cap)).map((t) => `caption ${t.dataset.cap}`),
      ...[...plot.querySelectorAll('button[data-id]')].filter((h) => h.style.visibility !== 'hidden' && !drawn(h.dataset.id)).map((h) => `button ${h.dataset.id}`),
    ];
    /* the other way: a drawn mark with its button (or a running one with its caption) keeps it shown */
    for (const g of plot.querySelectorAll('g[data-sid]')) {
      if (!drawn(g.dataset.sid)) continue;
      const h = plot.querySelector(`button[data-id="${g.dataset.sid}"]`), t = plot.querySelector(`text[data-cap="${g.dataset.sid}"]`);
      if (h && h.style.visibility === 'hidden') missing.push(`button ${g.dataset.sid}`);
      if (t && t.getAttribute('display') === 'none') missing.push(`caption ${g.dataset.sid}`);
    }
    /* shown buttons that overlap one another in this frame (#531: marks passing each other share their hit areas) */
    const shown = [...plot.querySelectorAll('button[data-id]')].filter((h) => h.style.visibility !== 'hidden' && drawn(h.dataset.id)).map((h) => ({ id: h.dataset.id, r: h.getBoundingClientRect() }));
    const clash = shown.filter((x) => x.r.width < 0.99).map((x) => `${x.id} ${x.r.width.toFixed(2)} px wide`);
    for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
      const a = shown[i].r, c = shown[j].r;
      if (a.left < c.right - 0.5 && c.left < a.right - 0.5 && a.top < c.bottom - 0.5 && c.top < a.bottom - 0.5) clash.push(`${shown[i].id} × ${shown[j].id}`);
    }
    out.push({ t: performance.now() - t0, nx, running, off, orphans, missing, ret, scaled, clash });
    /* at least ms, and on until the move has begun and settled (three still frames after a moving one), however late
       the press came: up to 6 s */
    const t = performance.now() - t0, began = out.some((f) => f.scaled), still = out.length >= 3 && out.slice(-3).every((f) => !f.scaled);
    if (t < 6000 && (t < ms || !began || !still)) requestAnimationFrame(tick); else window.__sampled = true;
  };
  delete window.__reversedAt; window.__sampled = false;
  requestAnimationFrame(tick);
}, [DEMO, ms, opt, WANTS]);
const name = (p) => p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
/* keyboard focus on every bar in turn: each lane from its first bar to its last, lane after lane; the ring of each is
   measured. Returns the rings seen and the names visited */
const walk = async (p) => {
  await p.locator(`${DEMO} button.sg-spanchart__hit[tabindex="0"]`).focus();
  await p.keyboard.press('Control+Home');
  const rings = [], seen = new Set();
  for (let lane = 0; lane < 8; lane++) {
    await p.keyboard.press('Home');
    for (let i = 0; i < 20; i++) {
      const r = await ringOf(p);
      if (r) rings.push(r);
      const n = await name(p);
      seen.add(n);
      await p.keyboard.press('ArrowRight');
      if ((await name(p)) === n) break;
    }
    const n = await name(p);
    await p.keyboard.press('ArrowDown');
    if ((await name(p)) === n) break;
  }
  return { rings, seen };
};
const checkRings = (label, rings, caps, count) => {
  check(`${label}: every bar reached by the keys (${count})`, rings.length >= count, `${rings.length} rings`);
  const into = rings.flatMap((r) => intoCaption(r, caps).map((c) => `${r.name} × ${c}`));
  check(`${label}: no focus ring reaches into a caption line`, into.length === 0, into.join('; '));
  /* round a bar the ring's centre line is 3 px out on every side (2 px clear, 2 px wide) */
  /* (a dotted outline is drawn 0.75 px inside its bar's edge: its ring is 3.75 px from the outline) */
  const uneven = rings.filter((r) => r.form === 'span' || r.form === 'open').filter((r) => r.sides.some((d) => d < 2.5 || d > 4));
  check(`${label}: each bar's ring is even, 2 px clear on every side`, uneven.length === 0, uneven.map((r) => `${r.name} ${r.sides.map((d) => d.toFixed(1)).join('/')}`).join('; '));
};

/* ---- the layout, keys and rings in Korean at 1280 px */
test('ko 1280: the layout, the keys and rings, a kind hidden, the domain moved, the run replayed', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko');
  const g = await geo(p);
  checkLayout('ko 1280', g, KO.agent.status.running);
  check('ko: "현재" under the plot', g.nowText?.text === KO.spanChart.now, g.nowText?.text);
  check('ko: lanes named', (await p.locator(`${DEMO} .sg-spanchart__lane`).allTextContents()).join('|') === '메인|sub-1|sub-2|sub-3');
  /* keyboard: the chosen bar is the tab stop; arrows within the lane, down to the next lane, Enter chooses */
  const chosen = p.locator(`${DEMO} button.sg-spanchart__hit[tabindex="0"]`);
  check('one tab stop, the chosen bar', (await chosen.count()) === 1 && (await chosen.getAttribute('aria-label')) === 'build, sub-2', await chosen.getAttribute('aria-label'));
  check('the chosen bar is aria-current', (await chosen.getAttribute('aria-current')) === 'true');
  await chosen.focus();
  await p.keyboard.press('ArrowRight');
  check('→ moves within the lane by start', (await name(p)) === 'typecheck, sub-2', await name(p));
  check('the focused bar holds the tab stop', (await p.locator(`${DEMO} button.sg-spanchart__hit[tabindex="0"]`).getAttribute('aria-label')) === 'typecheck, sub-2');
  await p.keyboard.press('ArrowDown');
  check('↓ moves to the next lane', ((await name(p)) ?? '').endsWith(', sub-3'), await name(p));
  const ring = await ringOf(p);
  check('the focused bar shows its ring round the mark; the button draws none', ring !== null && (await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle)) === 'none');
  await p.keyboard.press('Enter');
  const said = p.locator(`${DEMO} [data-case="readout"]`);   /* the demo's line naming the chosen bar */
  await said.filter({ hasText: /, sub-3$/ }).waitFor();
  const readout = await said.textContent();
  check('Enter chooses; the readout follows', readout.endsWith(', sub-3') && readout.includes((await name(p)).split(', ')[0]), readout);
  const states = ['running', 'done', 'stopped', 'failed', 'unknown', 'skipped'].map((s) => KO.agent.status[s]);
  const described = await p.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-describedby'))?.textContent ?? '');
  check('the description says the state', states.some((s) => described.includes(s)));
  const w = await walk(p);
  checkRings('ko 1280', w.rings, g.caps, g.hits.length);
  check('ko 1280: the walk visits every bar', w.seen.size === g.hits.length, `${w.seen.size} of ${g.hits.length}`);
  /* hiding a kind (tool runs, the third colour, chart-3) takes its bars out, the key found by its name in the legend (a
     key takes no hook) */
  const toolKey = p.locator(DEMO).getByRole('button', { name: '도구 실행', exact: true });
  await toolKey.click();
  await p.waitForFunction((DEMO) => [...document.querySelectorAll(`${DEMO} g[data-sid]`)].every((g) => g.style.getPropertyValue('--_c').trim() !== 'var(--sg-chart-3)'), DEMO);
  await settled(p);
  const g2 = await geo(p);
  check('hiding a kind takes its bars out; hit areas still apart', g2.hits.length > 0 && overlaps(g2.hits).length === 0, `${g2.hits.length} bars`);
  /* bars that stay where they were keep their buttons exactly, with nothing left of the move on them */
  await hitsMatch(p, 'a kind hidden, settled after the move');
  await toolKey.click();
  await settled(p);
  await hitsMatch(p, 'the kind shown again, settled after the move');

  /* a change of the domain, sampled every frame: the running bars end on the now line while it shows; every button
     shown matches its mark on all four sides as painted; a mark not drawn shows neither caption nor button, and a
     mark drawn shows both */
  const zoom = async (to, label, opt = {}) => {
    await startSampler(p, 1000, opt);
    await range(p, to).click();
    await p.waitForFunction(() => window.__sampled, null, { timeout: 8000 });
    const frames = await p.evaluate(() => window.__frames);
    /* frames taken while the move was under way, for the checks below to look at (counted by time, from the sampler's
       start, a WebKit CI runner whose move began late gave 4) */
    const moving = frames.filter((f) => f.scaled);
    check(`${label}: frames sampled while it runs`, moving.length >= 3, `${moving.length} of ${frames.length}, from ${moving[0]?.t.toFixed(0)} ms`);
    const offLine = frames.filter((f) => f.nx !== null && f.running.some((r) => Math.abs(r - f.nx) > 1.5));
    check(`${label}: running bars end on the now line in every frame`, offLine.length === 0, offLine.slice(0, 3).map((f) => `${f.t.toFixed(0)}ms ${f.nx} vs ${f.running}`).join('; '));
    const off = frames.filter((f) => f.off.length);
    check(`${label}: every button shown matches its mark on all four sides in every frame`, off.length === 0, off.slice(0, 3).map((f) => `${f.t.toFixed(0)}ms ${f.off.slice(0, 2)}`).join('; '));
    const clash = frames.filter((f) => f.clash.length);
    check(`${label}: no two buttons shown overlap, and none is under 1 px, in any frame`, clash.length === 0, clash.slice(0, 3).map((f) => `${f.t.toFixed(0)}ms ${f.clash.slice(0, 2)}`).join('; '));
    const orphaned = frames.filter((f) => f.orphans.length);
    check(`${label}: a mark not drawn shows neither caption nor button`, orphaned.length === 0, orphaned.slice(0, 3).map((f) => `${f.t.toFixed(0)}ms ${f.orphans}`).join('; '));
    const missing = frames.filter((f) => f.missing.length);
    check(`${label}: a mark drawn shows its caption and its button`, missing.length === 0, missing.slice(0, 3).map((f) => `${f.t.toFixed(0)}ms ${f.missing}`).join('; '));
    return frames;
  };
  /* the running bars' ids, the whole run shown */
  const capIds = () => p.evaluate((DEMO) => [...document.querySelectorAll(`${DEMO} .sg-spanchart__plot text[data-cap]`)].filter((t) => t.getAttribute('display') !== 'none').map((t) => t.dataset.cap), DEMO);
  const runningAll = await capIds();
  const f1 = await zoom(START, 'domain move');
  check('domain move: a running bar leaves the frame on the way (the checks above saw it)', f1.some((f) => f.running.length < 2));
  await settled(p);
  await hitsMatch(p, 'first 8 seconds, settled after the move');
  const g3 = await geo(p);
  check('first 8 seconds: the now line is past the domain, so not drawn; the caption ends at the cut edge', g3.now === null && g3.caps.length === 1 && g3.caps.every((c) => near(c.right, g3.plot.right, 1)), `${g3.now} ${g3.caps.map((c) => c.right.toFixed(1))} vs ${g3.plot.right}`);
  const kept = new Set(await capIds());
  const gone = runningAll.filter((id) => !kept.has(id));
  check('first 8 seconds: one running bar is out of the domain', runningAll.length === 2 && gone.length === 1, `${runningAll} → ${[...kept]}`);
  await range(p, ALL).click();
  await settled(p);
  await hitsMatch(p, 'whole run, settled after the move back');
  /* a zoom turned back half-way, on the frame where the running bar it takes out has left and the move still runs:
     that bar comes back with its caption and its button in every frame it shows */
  const f2 = await zoom(START, 'interrupted move', { track: gone[0], reverse: ALL });
  const turnedAt = await p.evaluate(() => window.__reversedAt);
  check('interrupted move: turned back on a frame where the bar had left and buttons were still scaled', typeof turnedAt === 'number', String(turnedAt));
  const shownAgain = f2.filter((f) => f.ret);
  check('interrupted move: the bar is drawn again in several frames of the move back', shownAgain.length >= 3 && shownAgain.some((f) => f.ret.op < 1), `${shownAgain.length} frames, opacities ${shownAgain.map((f) => f.ret.op).join(' ')}`);
  const badReturn = shownAgain.filter((f) => f.ret.bad.length);
  check('interrupted move: in every frame it is drawn again, its button is on it and its caption at its opacity', badReturn.length === 0, badReturn.slice(0, 3).map((f) => `${f.t.toFixed(0)}ms ${f.ret.bad}`).join('; '));
  check('interrupted move: both running bars at the end', f2.at(-1).running.length === 2, f2.map((f) => f.running.length).join(''));
  await settled(p);
  await hitsMatch(p, 'whole run, settled after the interrupted move');
  const back = await p.evaluate((DEMO) => {
    const plot = document.querySelector(`${DEMO} .sg-spanchart__plot`);
    return [...plot.querySelectorAll('text[data-cap]')].map((t) => {
      const h = plot.querySelector(`button[data-id="${t.dataset.cap}"]`);
      return { id: t.dataset.cap, caption: t.getAttribute('display') !== 'none' && (t.getAttribute('opacity') ?? '1') === '1', button: !!h && h.style.visibility !== 'hidden' && h.getBoundingClientRect().width >= 1 };
    });
  }, DEMO);
  check('interrupted move: both running bars show their captions and buttons again', back.length === 2 && back.every((b) => b.caption && b.button), JSON.stringify(back));

  /* replaying the run: now moves on, the running bars follow on every frame, and nothing restarts or throws. Read until
     one of several running bars has ended, which starts the move again from what is shown, and for five frames more. The bars
     of the run before are left out once they have no button: they fade out away from the line, for as long as it takes a
     machine that draws few frames (a move goes on 50 ms a frame at most). A bar of the new run has one from its start */
  const before = (await geo(p)).caps.map((c) => c.id);
  const replay = await hook(p.locator(DEMO), 'button', 'replay').elementHandle();
  const run = await p.evaluate(([DEMO, before, replay]) => new Promise((res) => {
    const leaving = new Set(before);
    const plot = document.querySelector(`${DEMO} .sg-spanchart__plot`), bad = [], t0 = performance.now();
    let first = null, now = null, frames = 0, most = 0, ended = null, after = 0, last = [];
    const f = () => {
      const l = plot.querySelector('line.sg-spanchart__now').getBoundingClientRect();
      now = l.left + l.width / 2; first ??= now; frames++;
      const caps = [...plot.querySelectorAll('text[data-cap]')].map((t) => t.dataset.cap);
      for (const id of leaving) if (!caps.includes(id) || plot.querySelector(`button[data-id="${id}"]`)) leaving.delete(id);
      const live = caps.map((id) => ({ id, button: !!plot.querySelector(`button[data-id="${id}"]`) })).filter((c) => !leaving.has(c.id));
      for (const { id, button } of live) {
        const right = plot.querySelector(`g[data-sid="${id}"] [data-part="body"]`).getBoundingClientRect().right;
        if (!button || Math.abs(right - now) > 1) bad.push(`${id} ends at ${right}, now ${now}${button ? '' : ', no button'}`);
      }
      if (!live.length) bad.push(`no running bar, now ${now}`);
      most = Math.max(most, live.length);
      ended ??= (last.length > 1 && last.find((id) => !caps.includes(id))) || null;
      last = live.map((c) => c.id);
      if (ended && caps.includes(ended)) bad.push(`${ended} back after its end`);
      const done = !!ended && ++after > 5;
      if (done || performance.now() - t0 > 40000) res({ first, now, frames, most, ended: done ? ended : null, bad }); else requestAnimationFrame(f);
    };
    replay.click();
    requestAnimationFrame(f);
  }), [DEMO, before, replay]);
  check('replay: now moves on', run.now > run.first + 10, `${run.first} → ${run.now}`);
  check('replay: running bars end on the now line on every frame as it moves, also as one of them ends', run.ended !== null && run.most > 1 && run.bad.length === 0,
    `${run.frames} frames, up to ${run.most} bars, ended ${run.ended}; off: ${run.bad.length} ${run.bad.slice(0, 3).join(' | ')}`);
});

/* ---- a phone: the layout, and keyboard focus on every bar in turn */
test('ko 390: the layout, and keyboard focus on every bar in turn', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', 390);
  const g = await geo(p);
  checkLayout('ko 390', g, KO.agent.status.running);
  check('390: the plot fits the page', g.plot.right <= 390, String(g.plot.right));
  const w = await walk(p);
  checkRings('ko 390', w.rings, g.caps, g.hits.length);
  check('390: the walk visits every bar', w.seen.size === g.hits.length, `${w.seen.size} of ${g.hits.length}`);
});
test('en dark 1280: the layout', async ({ newPage }) => {
  const p = await open(newPage, 'lang=en&mode=dark', 1280, {}, THEME);
  const g = await geo(p);
  checkLayout('en dark 1280', g, EN.agent.status.running);
  check('en: "Now" under the plot', g.nowText?.text === EN.spanChart.now, g.nowText?.text);
});

/* ---- right to left: the drawing mirrors and ←/→ follow it */
test('right to left: the drawing mirrors and the arrows follow it', async ({ newPage }) => {
  const p = await open(newPage, 'lang=en');
  await p.evaluate((DEMO) => document.querySelector(DEMO).setAttribute('dir', 'rtl'), DEMO);
  /* a new width redraws, and the direction is read again (an app sets dir before the chart mounts) */
  await p.setViewportSize({ width: 1000, height: 1000 });
  await p.waitForFunction((DEMO) => document.querySelector(`${DEMO} .sg-spanchart__svg > g[transform]`)?.getAttribute('transform')?.includes('scale(-1 1)'), DEMO);
  await settled(p);
  const g = await geo(p);
  const first = g.hits.find((h) => h.name === 'Plan the task, Main');
  check('rtl: the run starts at the right', first && near(first.right, g.plot.right, 13), first && `${first.right} vs ${g.plot.right}`);
  check('rtl: running bars end on the now line, to their left', g.caps.length === 2 && g.caps.every((c) => near(c.bar.left, g.now, 1)), `${g.now} ${g.caps.map((c) => c.bar.left).join(' ')}`);
  check('rtl: each caption sits after the now line, 4 px in', g.caps.every((c) => c.left - g.now >= 4 && c.left - g.now <= 5.5), g.caps.map((c) => (c.left - g.now).toFixed(1)).join(' '));
  await p.locator(`${DEMO} button.sg-spanchart__hit[aria-label="Plan the task, Main"]`).focus();
  await p.keyboard.press('ArrowLeft');
  check('rtl: ← moves later in the lane', (await name(p)) === 'read_file, Main', await name(p));
  const ring = await ringOf(p);
  check('rtl: the ring is round the mirrored mark', ring !== null && ring.sides.every((d) => d >= 2.5 && d <= 3.5), ring && ring.sides.map((d) => d.toFixed(1)).join('/'));
});

/* ---- parts (#527): the model calls' waits are segments of their bars, 2 px apart; hiding the waiting kind merges them */
/* each split bar's segments as drawn: their widths and the gaps between them, in page px */
const splits = (p) => p.evaluate((DEMO) => [...document.querySelectorAll(`${DEMO} g[data-split]`)].map((g) => {
  const rs = [...g.querySelectorAll('rect[data-seg]')].filter((r) => r.getAttribute('display') !== 'none').map((r) => r.getBoundingClientRect());
  return { id: g.dataset.sid, widths: rs.map((r) => r.width), gaps: rs.slice(1).map((r, i) => r.left - rs[i].right) };
}), DEMO);
for (const width of [1280, 390]) {
  test(`ko ${width}: each call's wait is a segment of its bar, 2 px from the rest; hiding the waiting kind merges them`, async ({ newPage }) => {
    const p = await open(newPage, 'lang=ko', width);
    const s1 = await splits(p);
    check(`${width}: model calls are split`, s1.length >= 5, `${s1.length} split bars`);
    const badGap = s1.filter((s) => s.gaps.some((g) => Math.abs(g - 2) > 0.1));
    check(`${width}: 2 px between the segments of every split bar`, badGap.length === 0, badGap.map((s) => `${s.id} ${s.gaps.map((g) => g.toFixed(2))}`).join('; '));
    const thin = s1.filter((s) => s.widths.some((w) => w < 6 - 0.01));
    check(`${width}: no segment narrower than 6 px (8 px less its gaps)`, thin.length === 0, thin.map((s) => `${s.id} ${s.widths.map((w) => w.toFixed(1))}`).join('; '));
    const plain = await p.evaluate((DEMO) => [...document.querySelectorAll(`${DEMO} g[data-sid]:not([data-split])`)].filter((g) => g.querySelector('rect, clipPath')).length, DEMO);
    check(`${width}: a bar not split has no clip and no segments`, plain === 0, String(plain));
    const waitKey = p.locator(DEMO).getByRole('button', { name: '첫 응답 대기', exact: true });
    /* (the fills change on the move's progress, nothing moving: settled once no bar is split, or the move's nodes left) */
    await waitKey.click();
    await p.waitForFunction((DEMO) => !document.querySelector(`${DEMO} g[data-split]`), DEMO, { timeout: 5000 }).catch(() => {});
    const s2 = await splits(p);
    check(`${width}: the waiting kind hidden, no bar is split`, s2.length === 0 && (await waitKey.getAttribute('aria-pressed')) === 'false', `${s2.length} split bars`);
    const rows = await p.evaluate((DEMO) => [...document.querySelectorAll(`${DEMO} .sg-spanchart__table td div`)].length, DEMO);
    check(`${width}: the table keeps the waits`, rows >= s1.length, `${rows} part lines`);
    await waitKey.click();
    await p.waitForFunction((DEMO) => !!document.querySelector(`${DEMO} g[data-split]`) && !document.querySelector(`${DEMO} rect[data-seg][display="none"]`), DEMO, { timeout: 5000 }).catch(() => {});
    const s3 = await splits(p);
    check(`${width}: shown again, the same bars are split`, s3.map((s) => s.id).join() === s1.map((s) => s.id).join(), `${s3.map((s) => s.id)} vs ${s1.map((s) => s.id)}`);
  });
}

/* ---- a value axis (#35): the bars at their numbers against the ticks, the tooltip's words, the keys, a kind hidden */
const VALUE = '[data-demo="span-chart-value"]';
for (const width of [1280, 390]) {
  test(`ko ${width}, a value axis: bars at their values, no status or now line, the keys and the legend`, async ({ newPage }) => {
    const p = await open(newPage, 'lang=ko&rm=1', width);
    await p.locator(VALUE).scrollIntoViewIfNeeded();
    await p.locator(`${VALUE} g[data-sid]`).first().waitFor();
    const m = await p.evaluate((V) => {
      const root = document.querySelector(V), pl = root.querySelector('.sg-spanchart__plot').getBoundingClientRect();
      const num = (t) => +t.replace(/[^\d.]/g, '');
      const ticks = [...root.querySelectorAll('.sg-spanchart__plot g[data-t]')].map((g) => { const r = g.querySelector('line').getBoundingClientRect(); return { v: +g.dataset.t, x: (r.left + r.right) / 2 - pl.left }; });   /* the middle: Firefox counts the stroke in the box */
      const rows = [...root.querySelectorAll('.sg-spanchart__table tbody tr')].map((r) => [...r.children].slice(2, 5).map((c) => num(c.textContent)));
      const bars = [...root.querySelectorAll('g[data-sid] [data-part="body"]')].map((b) => { const r = b.getBoundingClientRect(); return [r.left - pl.left, r.right - pl.left]; });
      const lo = Math.min(...rows.map((r) => r[0])), hi = Math.max(...rows.map((r) => r[1])), at = (v) => ((v - lo) / (hi - lo)) * Math.round(pl.width);   /* the chart draws in whole pixels of width */
      const hits = [...root.querySelectorAll('button[data-id]')].map((b) => b.getBoundingClientRect());
      return { ticks: ticks.map((t) => t.x - 0.5 - at(t.v)),   /* a tick's line is drawn in the middle of the pixel nearest its value */
        widths: rows.every((r) => r[2] === r[1] - r[0]),
        bars: rows.filter((r) => r[1] > r[0]).map((r) => Math.min(...bars.map((b) => Math.max(Math.abs(b[0] - at(r[0])), Math.abs(b[1] - at(r[1])))))),
        heads: [...root.querySelectorAll('.sg-spanchart__table thead th')].map((h) => h.textContent), now: root.querySelectorAll('.sg-spanchart__now, text[data-cap]').length,
        hit: Math.min(...hits.map((h) => h.width)), over: document.documentElement.scrollWidth - innerWidth };
    }, VALUE);
    check(`${width}: ticks on the pixel nearest their values`, m.ticks.length > 0 && m.ticks.every((d) => Math.abs(d) <= 0.51), m.ticks.map((d) => d.toFixed(2)).join());
    check(`${width}: every bar from its start to its end (1 px)`, m.bars.length > 0 && m.bars.every((d) => d <= 1), m.bars.map((d) => d.toFixed(2)).join());
    check(`${width}: the table reads start, end and width, no status`, m.widths && m.heads.slice(0, 4).join() === [KO.spanChart.lane, KO.spanChart.valueStart, KO.spanChart.valueEnd, KO.spanChart.width].join() && !m.heads.includes(KO.spanChart.status), m.heads.join());
    check(`${width}: nothing running, targets 24 px, no sideways scroll`, m.now === 0 && m.hit >= 24 && m.over <= 0, JSON.stringify([m.now, m.hit, m.over]));
    const at = () => p.evaluate((V) => document.activeElement?.closest(V) && document.activeElement.dataset.id, VALUE);
    await p.locator(`${VALUE} button[data-id][tabindex="0"]`).focus();
    const first = await at();
    await p.keyboard.press('ArrowRight');
    const second = await at();
    await p.keyboard.press('ArrowDown');
    const third = await at();
    await p.keyboard.press('Enter');
    check(`${width}: → to the next in the lane, ↓ to the lane below, Enter chooses`, !!second && second !== first && !!third && third !== second && (await p.locator(`${VALUE} button[aria-current="true"]`).getAttribute('data-id')) === third, [first, second, third].join());
    const tip = await p.locator(`${VALUE} .sg-spanchart__tip`).innerText();
    check(`${width}: the tooltip reads the width, no status`, tip.includes(KO.spanChart.width) && !tip.includes(KO.spanChart.status), tip.replace(/\n/g, ' '));
    const key = p.locator(VALUE).locator('button[aria-pressed]').first(), n = await p.locator(`${VALUE} g[data-sid]`).count();
    await key.click();
    await expect.poll(() => p.locator(`${VALUE} g[data-sid]`).count(), { message: 'hiding a kind takes its bars out' }).toBeLessThan(n);
  });
}

/* ---- forced colours: every mark form in the system's colours */
test('the tooltip is as high at the far edge as anywhere: its width in whole px takes no line more', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=en&motion=system&rm=1', PAINT)}#/charts`);
  const chart = p.locator(`${DEMO} .sg-spanchart`), bar = chart.locator('g[data-sid]').last();
  await bar.waitFor(); await chart.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pw.quiet(p);
  const b = await bar.boundingBox(); await p.mouse.move(b.x + b.width / 2, b.y + 5);
  await chart.locator('.sg-spanchart__tip').waitFor();
  const own = await chart.evaluate((e) => { const t = e.querySelector('.sg-spanchart__tip'), r = t.getBoundingClientRect(), v = t.offsetParent.getBoundingClientRect(); return [v.right - r.right, r.left - v.left]; });
  check('inside the plot', own.every((x) => x >= -0.02), JSON.stringify(own));
  /* the tooltip itself, with names of many widths, at the start and then where the chart puts it at the end */
  const got = await chart.evaluate((e) => {
    const t = e.querySelector('.sg-spanchart__tip').cloneNode(true), title = t.querySelector('.sg-chart__tip-title'), out = [];
    e.querySelector('.sg-spanchart__tip').after(t);
    let part = 0;
    for (let i = 1; i <= 40; i++) {
      title.textContent = `Summarise the incidents ${'il1mwa'.repeat(3).slice(0, i % 18)}${i}`;
      t.style.left = '0px'; const h = t.offsetHeight, w = t.offsetWidth; if (t.getBoundingClientRect().width > w) part++;
      t.style.left = `${t.offsetParent.clientWidth - w - 0.5}px`; if (t.offsetHeight !== h || t.getBoundingClientRect().width > w + 0.52) out.push([w, h, t.offsetHeight]);
    }
    t.remove(); return { out, part };
  });
  check('of 40 names, some a part of a px wider than read', got.part > 5 && got.out.length === 0, JSON.stringify(got));
});

test('forced colours: every mark form in the system colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', `${engine} does not emulate forced colours here`);
  const p = await open(newPage, 'lang=en', 1280, { forcedColors: 'active' }, PAINT);
  const c = await p.evaluate((DEMO) => {
    const sys = (v, prop = 'color') => { const d = document.createElement('div'); d.style[prop] = v; document.body.append(d); const c = getComputedStyle(d)[prop]; d.remove(); return c; };
    const ct = sys('CanvasText'), cv = sys('Canvas'), hl = sys('Highlight');
    const style = (sel) => [...document.querySelectorAll(`${DEMO} ${sel}`)].map((e) => { const s = getComputedStyle(e); return { fill: s.fill, stroke: s.stroke }; });
    const all = (list, f) => list.length > 0 && list.every(f);
    return {
      span: all(style('g[data-form="span"]:not([data-status="unknown"], [data-split]) [data-part="body"]'), (s) => s.fill === ct),
      open: all(style('g[data-form="open"]:not([data-split]) [data-part="body"]'), (s) => s.fill === ct),
      /* a bar with parts: its segments in CanvasText, its body drawing no fill over them */
      split: all(style('g[data-split] rect[data-seg]:not([display="none"])'), (s) => s.fill === ct) && all(style('g[data-split] [data-part="body"]'), (s) => s.fill === 'none'),
      unknownEnd: all(style('g[data-form="unknown"] [data-part="body"]'), (s) => s.fill === ct),
      unknownState: all(style('g[data-form="span"][data-status="unknown"]:not([data-split]) [data-part="body"]'), (s) => s.fill === cv && s.stroke === ct),
      skip: all(style('g[data-form="skip"] [data-part="body"]'), (s) => s.fill === cv && s.stroke === ct),
      fail: all(style('.sg-spanchart__fail-disc'), (s) => s.fill === ct),
      chosen: all(style('.sg-spanchart__chosen'), (s) => s.stroke === hl),
      caption: all(style('text[data-cap]'), (s) => s.fill === ct),
      now: all(style('.sg-spanchart__plot line.sg-spanchart__now'), (s) => s.stroke === ct),
    };
  }, DEMO);
  for (const [k, v] of Object.entries(c)) check(`forced colours: ${k}`, v);
  await p.locator(`${DEMO} button.sg-spanchart__hit[tabindex="0"]`).focus();
  await p.keyboard.press('ArrowRight');
  check('forced colours: the focus ring in CanvasText', await p.evaluate((DEMO) => { const f = document.querySelector(`${DEMO} .sg-spanchart__focus`); const d = document.createElement('div'); d.style.color = 'CanvasText'; document.body.append(d); const ct = getComputedStyle(d).color; d.remove(); return !!f && getComputedStyle(f).stroke === ct; }, DEMO));
});
