// The stylesheets are shipped whole (styles.css) and per sheet (css/<sheet>.css: a category's, or one of the five
// the data category is made of, which css/data.css holds together). This checks, on every docs page, that every
// element computes to exactly the same styles:
//   1. foundation first, then the other sheets in reverse order  vs  styles.css   (sheets do not depend on each
//      other's load order; foundation always comes first)
//   2. for each sheet: foundation + its declared dependencies + the sheet  vs  styles.css, comparing only the
//      elements that sheet styles (the dependencies packages/core/css-needs.json lists are enough); and the same for
//      css/data.css with the categories data needs
//   3. styles.layer.css  vs  styles.css (the layered build draws the same)
//   4. styles.min.css  vs  styles.css (minifying changes nothing that is drawn), in both modes
// The docs app bundles the library CSS into its own asset, so the asset is replaced here by the variant under
// test followed by the docs app's own stylesheet (the same for every variant).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/css-split.spec.mjs (the run splits it in three parts: E2E_PART);
//   or by hand against a served docs build, one case:
//   E2E_PART=2/3 npx playwright test --config tests/e2e/playwright.config.mjs spec/css-split -g 'overlays · lab'
//   (E2E_PART=i/n for a slice of the pages; BASELINE=<a styles.css> for the one-off comparison with an older bundle.
//   Q is not applied but for keys the suite does not set: every test names its theme, contrast and motion, and the
//   computed styles hold every colour, so Q's reduced transparency is left out too, as is its language)
// covers: css   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each theme and page the suite
// compared the builds on is a test (the reversed sheets, the layered build in light, the minified build), and
// each sheet on each page is a test, each variant on a page of its own as before; with BASELINE, each theme and
// page is one more. The reference in light (styles.css) is loaded once for each page and read once for every sheet, for
// all the tests that compare with it (#862: the sheets' tests loaded it again each time, 288 times, 148 of them only to
// find that the page shows nothing of the sheet). A test run alone loads its own. The checks are the suite's own
// lines, with the same names. The stylesheets are read in the tests,
// not as the file is collected, so a missing build fails the tests that need it, saying so. One fixed wait went: the
// 300 ms after the lazy parts were brought into view and the page scrolled back to its top is now a wait for the page
// to be still (pw.quiet, 3 s at most), before the snapshot checks again that it is settled. The page errors of every
// test are checked together at the end of the run (line-reporter.mjs).
import { test, check, withQ, pw } from '../fixtures.mjs';
import { readFileSync } from 'node:fs';
import { PAGES as WALK, NARROWED } from '../pages.mjs';
/* the sheets and categories, and what each needs besides foundation (css-needs.json) */
import { DEPS, SHEETS, SHEET_DEPS, sheetsOf } from '../categories.mjs';

const PAINT = ['mode', 'hc', 'rt'];
/* the stylesheets, read once, when a test first needs them */
let sheets = null;
const load = () => {
  if (sheets) return sheets;
  const dist = (p) => readFileSync(new URL(`../../../packages/react/dist/${p}`, import.meta.url), 'utf8');
  const docsCss = readFileSync(new URL('../../../apps/docs/src/docs.css', import.meta.url), 'utf8');
  const cat = Object.fromEntries(SHEETS.map((c) => [c, dist(`css/${c}.css`)]));
  /* the blocks a sheet owns: those whose rules first start a line in it (foundation first) */
  const owner = new Map();
  for (const c of SHEETS) for (const m of cat[c].matchAll(/^\.sg-([a-z][a-z0-9-]*?)(?=__|--|[\s.:,{\[>)])/gm)) if (!owner.has(m[1])) owner.set(m[1], c);
  const owned = (c) => [...owner].filter(([, o]) => o === c).map(([k]) => k);
  const reversed = [cat.foundation, ...SHEETS.slice(1).reverse().map((c) => cat[c])].join('\n');
  sheets = { docsCss, cat, owned, reversed, data: dist('css/data.css'), full: dist('styles.css'), layered: dist('styles.layer.css'), minified: dist('styles.min.css') };
  return sheets;
};
/* E2E_PART=i/n: every n-th page from the i-th (the runner splits this, the longest suite, into parts). With fewer
   pages asked for (E2E_PAGES) than parts, a part can have none: it passes saying so */
const [PART, PARTS] = (process.env.E2E_PART || '1/1').split('/').map(Number);
const PAGES = WALK.filter((_, i) => i % PARTS === PART - 1);
const QS = ['?mode=light&rm=1', '?mode=dark&hc=1&rm=1'];

/* every page loads at noon of one day and its date runs on from there. The demos show times worked out from now
   ("5 minutes ago"), and two snapshots are seconds apart: on the real clock one could read 9:59 and the next 10:00, a
   digit wider. August 2026 has days in all six rows of a calendar. Only Date is replaced: Playwright's own clock
   (page.clock) also puts timers in the place of requestAnimationFrame, which the waits below count real frames with */
const noon = () => {
  const Real = Date, start = new Real(2026, 7, 15, 12, 0).getTime() - performance.now();
  const now = () => Math.floor(start + performance.now());
  window.Date = new Proxy(Real, {
    construct: (t, args, self) => Reflect.construct(t, args.length ? args : [now()], self),
    apply: () => new Real(now()).toString(),
    get: (t, key) => (key === 'now' ? now : Reflect.get(t, key)),
  });
};

/* computed style of every element, keyed by its path; `only` limits it to elements a category draws. One load of the
   page, read once for each of `reads` ({ only, foreign }, or {} for every element), all in one task: `snaps` in their
   order, and whether the page had settled in every way it is waited for */
async function snapshots(newPage, css, page, qs, reads) {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.addInitScript(noon);
  await p.route(/\/assets\/.*\.css$/, (r) => r.fulfill({ contentType: 'text/css', body: css + '\n' + load().docsCss }));
  /* the web font arrives at a different moment on each load and moves every line; all variants use the fallback */
  await p.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await p.goto(`${pw.GALLERY}/${withQ(qs, PAINT)}#/${page}`);
  await p.evaluate(() => document.fonts.ready);
  /* wait until the page has stopped building itself: charts measure their box and draw a frame later, which took
     longer than a fixed second under load, and a snapshot taken before a chart drew compared a missing element
     with a drawn one (issue #2). A chart draws in a React transition once its width is known, which a busy machine
     can hold back while nothing else changes, so: every chart box on screen has its drawing, and then the same
     elements for 3 checks 150 ms apart (10 s at most). A part still loading (aria-busy: the dashboard's stat cards
     show a skeleton for 700 ms) stays the same for those checks and then swaps in charts that have not drawn yet,
     so nothing may be busy either. The page itself loads lazily into an empty placeholder, which would look settled
     too. Not settled in 10 s, or no longer settled when the styles are read, is a failure with the reason */
  const timedOut = await p.evaluate(async () => {
    /* why the page is not settled yet ('' once it is); kept on the page for the check made with the style read */
    window.__sgUnsettled = () => {
      /* the gallery's error page (a failed import or a render that threw: .docs__page[role="alert"]) is no page */
      if (!document.querySelector('main .docs__page:not([role="alert"])')?.childElementCount) return 'page not mounted';
      /* the document and every open shadow root in it (the lab's renders a tree with its own copy of the stylesheets,
         which loads after the page's and changes what the tree measures) */
      const roots = [document, ...[...document.querySelectorAll('*')].flatMap((e) => (e.shadowRoot ? [e.shadowRoot] : []))];
      const all = (sel) => roots.flatMap((r) => [...r.querySelectorAll(sel)]);
      const bare = all('.sg-chart__plot, .sg-sparkline, .sg-spanchart__plot:not(:has(.sg-spanchart__none))').filter((e) => e.getClientRects().length && !e.querySelector('svg:not([data-sg-probe])')).length;
      const busy = all('[aria-busy="true"]').length;
      const sheets = roots.slice(1).flatMap((r) => [...r.querySelectorAll('link[rel="stylesheet"]')]).filter((l) => !l.sheet).length;
      return bare || busy || sheets ? `${bare} charts not drawn, ${busy} parts busy, ${sheets} shadow-root stylesheets loading` : '';
    };
    const sig = () => { const all = document.body.querySelectorAll('*'); let h = all.length; for (const e of all) h = (h * 31 + e.tagName.length + e.childElementCount) | 0; return h; };
    let last = sig(), same = 0;
    for (const t0 = performance.now(); same < 3 || window.__sgUnsettled();) {
      if (performance.now() - t0 > 10000) return window.__sgUnsettled() || 'elements still changing';
      await new Promise((r) => setTimeout(r, 150));
      const now = sig(); same = now === last ? same + 1 : 0; last = now;
    }
    return '';
  });
  if (timedOut) check(`settled within 10 s · ${page} ${qs}`, false, timedOut);
  /* parts drawn only once they come near the screen ([data-lazy]: the A2UI gallery's cards) are each brought into
     view, then the page goes back to its top: otherwise which of them are drawn follows the layout, which differs
     between the variants. A drawn part stays drawn */
  const undrawn = await p.evaluate(async () => {
    const lazy = [...document.querySelectorAll('[data-lazy]')];
    if (!lazy.length) return 0;
    const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    /* each drawn before the next (its replay's first parts in its frame), 2 s at most: two frames alone could pass a
       frame still empty in both variants, which would then compare equal */
    const empty = (e) => !(e.firstElementChild?.childElementCount > 0);
    const drawn = async (e) => { const t0 = performance.now(); while (empty(e) && performance.now() - t0 < 2000) await frame(); };
    for (const e of lazy) { e.scrollIntoView({ block: 'center', behavior: 'instant' }); await frame(); await drawn(e); }
    scrollTo({ top: 0, behavior: 'instant' });
    await frame();
    return lazy.filter(empty).length;
  });
  /* still after the scroll back (scroll-linked parts, lazy parts drawing), where the suite waited 300 ms: 3 s at most */
  const still = await pw.quiet(p, { max: 3000 });
  const { why, snaps } = await p.evaluate((reads) => {
    /* in the same task as the style read, so nothing can commit between the two */
    const why = window.__sgUnsettled();
    /* in the per-category check an element's size follows its contents, which may belong to a category that is
       not loaded; what a missing dependency would show is a declared value (colour, padding, radius, display…) */
    const GEOMETRY = ['width', 'height', 'inline-size', 'block-size', 'perspective-origin', 'transform-origin', 'transform', 'top', 'left', 'right', 'bottom',
      'inset-block-start', 'inset-block-end', 'inset-inline-start', 'inset-inline-end', 'mask-image', '-webkit-mask-image', 'touch-action',
      /* resolved from the layout around it: grid tracks in px, and min sizes that read auto only in a flex parent */
      'grid-template-columns', 'grid-template-rows', 'min-height', 'min-block-size', 'min-width', 'min-inline-size'];
    const animated = new Set();
    for (const a of document.getAnimations()) { try { a.pause(); a.currentTime = 0; } catch {} if (a.effect?.target) animated.add(a.effect.target); }
    const rx = (l) => new RegExp(`(^|\\s)sg-(${l.join('|')})(__|--|$|\\s)`);
    const path = (e) => { const s = []; for (; e && e !== document.body; e = e.parentElement) s.unshift(`${e.tagName}${[...e.parentElement?.children ?? []].indexOf(e)}`); return s.join('>'); };
    const read = ({ only, foreign }) => {
      const re = only ? rx(only) : null, fre = foreign?.length ? rx(foreign) : null;
      const out = {};
      for (const e of document.body.querySelectorAll('*')) {
        /* a category's own elements, outside any component of a category that is not loaded (whose contextual rules
           would be missing for a reason that is not a dependency of this one) */
        if (re) {
          if (!re.test(e.getAttribute('class') ?? '')) continue;
          let x = e, inForeign = false; for (; x && !inForeign; x = x.parentElement) inForeign = fre?.test(x.getAttribute('class') ?? '') ?? false;
          if (inForeign) continue;
        }
        const cs = getComputedStyle(e), v = [];
        /* animation-delay is set from a shared clock (skeleton sweep); an animated element's opacity and transform
           depend on when it started */
        const skip = new Set(['animation-delay', ...(only ? GEOMETRY : []),
          /* the docs column is centred with auto margins: they follow whether the page scrollbar is showing yet */
          ...(e.classList.contains('docs__page') ? ['margin-left', 'margin-right', 'margin-inline-start', 'margin-inline-end'] : [])]);
        for (let i = 0; i < cs.length; i++) { const k = cs[i]; if (k.startsWith('--') || skip.has(k)) continue; v.push(k + ':' + cs.getPropertyValue(k)); }
        if (animated.has(e)) v.push('@animated');
        for (const pe of ['::before', '::after']) { const ps = getComputedStyle(e, pe); if (ps.content && ps.content !== 'none' && ps.content !== 'normal') v.push(pe + ps.background + ps.borderRadius + ps.boxShadow + (only ? '' : ps.transform + ps.inset + ps.width + ps.height)); }
        out[path(e)] = v.join(';');
      }
      return out;
    };
    return { why, snaps: reads.map(read) };
  }, reads);
  if (why) check(`still settled when the styles are read · ${page} ${qs}`, false, why);
  await p.context().close();
  return { snaps, settled: !timedOut && !why && !undrawn && still };
}
const snapshot = async (...args) => (await snapshots(...args)).snaps[0];
const diff = (a, bb) => {
  const keys = Object.keys(a), bad = [];
  /* an element animating in either snapshot (an entrance still running on one side, finished on the other) has its
     opacity and transform from the clock, not from the styles: leave them out of both sides */
  const loose = (l) => l.filter((s) => s !== '@animated' && !s.startsWith('opacity:') && !s.startsWith('transform:'));
  for (const k of keys) if (a[k] !== bb[k]) {
    let x = (a[k] ?? '').split(';'), y = (bb[k] ?? '').split(';');
    if (x.includes('@animated') || y.includes('@animated')) { x = loose(x); y = loose(y); if (x.join(';') === y.join(';')) continue; }
    const xs = new Set(x), ys = new Set(y);
    /* both sides of the difference: what the reference has that the variant lacks, and the other way round */
    const only = (l, other) => l.filter((s) => !other.has(s)).slice(0, 3).join(' | ') || '–';
    bad.push(`${k.split('>').slice(-3).join('>')}: ${only(x, ys)} ⇄ ${only(y, xs)}`);
  }
  return { n: keys.length, bad };
};

/* what is compared for each sheet, and for css/data.css (`data`: its five sheets in one file, with the categories data
   needs): the stylesheet under test and the elements read */
const PARTS_OF = [...SHEETS.slice(1), 'data'];
const partOf = (c) => {
  const { cat, owned, data } = load();
  const whole = c === 'data', deps = whole ? DEPS.data.flatMap(sheetsOf) : SHEET_DEPS[c], own = whole ? sheetsOf('data') : [c];
  const loaded = ['foundation', ...deps, ...own], css = [...['foundation', ...deps].map((x) => cat[x]), whole ? data : cat[c]].join('\n');
  return { css, named: whole ? DEPS.data : deps, read: { only: own.flatMap(owned), foreign: SHEETS.filter((x) => !loaded.includes(x)).flatMap(owned) } };
};
/* the reference of a page in light, read for every sheet at once and kept for the tests after it (they run in one
   worker; one started again after a failure loads it again, as a test run alone does). Every element's styles are many
   MB a page: `whole` reads them too, for the caller alone, and first, as every variant it is compared with is read (read
   after the sheets' parts, the `inset` of 10 list items' ::before and ::after came out in px for `auto`). One that had
   not settled is not kept, and the next test loads its own: a test fails for one still building itself, but not for a
   lazy part still empty or a page still busy at the end of its wait, and what that load lacks would go unchecked for
   every sheet */
const references = new Map();
const reference = async (newPage, page, whole = false) => {
  const kept = references.get(page);
  if (kept && !whole) return { parts: kept };
  const { snaps, settled } = await snapshots(newPage, load().full, page, QS[0], [...(whole ? [{}] : []), ...PARTS_OF.map((c) => partOf(c).read)]);
  const all = whole ? snaps.shift() : null, parts = Object.fromEntries(PARTS_OF.map((c, i) => [c, snaps[i]]));
  if (settled) references.set(page, parts);
  return { parts, all };
};

for (const qs of QS) for (const page of PAGES) test(`builds · ${page} ${qs}`, async ({ newPage }) => {
  const { full, reversed, layered, minified } = load();
  const base = qs === QS[0] ? (await reference(newPage, page, true)).all : await snapshot(newPage, full, page, qs, [{}]);
  const r = diff(base, await snapshot(newPage, reversed, page, qs, [{}]));
  check(`reverse sheet order · ${page} ${qs}`, r.bad.length === 0, r.bad.length ? `${r.bad.length}/${r.n}: ${r.bad.slice(0, 4).join(' ;; ')}` : `${r.n} elements`);
  if (qs === QS[0]) {
    const l = diff(base, await snapshot(newPage, layered, page, qs, [{}]));
    check(`layered build · ${page}`, l.bad.length === 0, l.bad.length ? `${l.bad.length}/${l.n}: ${l.bad.slice(0, 4).join(' ;; ')}` : '');
  }
  const m = diff(base, await snapshot(newPage, minified, page, qs, [{}]));
  check(`minified build · ${page} ${qs}`, m.bad.length === 0, m.bad.length ? `${m.bad.length}/${m.n}: ${m.bad.slice(0, 4).join(' ;; ')}` : '');
});
for (const c of PARTS_OF) for (const page of PAGES) test(`${c} · ${page}`, async ({ newPage }) => {
  const a = (await reference(newPage, page)).parts[c];
  if (!Object.keys(a).length) return;
  const { css, named, read } = partOf(c);
  const r = diff(a, await snapshot(newPage, css, page, QS[0], [read]));
  check(`${c} with foundation${named.length ? ' + ' + named.join(' + ') : ''} · ${page}`, r.bad.length === 0, r.bad.length ? `${r.bad.length}/${r.n}: ${r.bad.slice(0, 4).join(' ;; ')}` : `${r.n} elements`);
});
if (process.env.BASELINE) {
  /* one-off: the regrouped bundle against the bundle from before the regrouping */
  for (const qs of QS) for (const page of PAGES) test(`same as before regrouping · ${page} ${qs}`, async ({ newPage }) => {
    const old = readFileSync(process.env.BASELINE, 'utf8');
    const r = diff(await snapshot(newPage, old, page, qs, [{}]), await snapshot(newPage, load().full, page, qs, [{}]));
    check(`same as before regrouping · ${page} ${qs}`, r.bad.length === 0, r.bad.length ? `${r.bad.length}/${r.n}: ${r.bad.slice(0, 4).join(' ;; ')}` : '');
  });
}
if (!PAGES.length) test(`part ${PART}/${PARTS}`, () => {
  console.log(`part ${PART}/${PARTS}: no pages of the ${WALK.length} asked for`);
  if (!NARROWED) check(`part ${PART}/${PARTS} of every page: holds no page`, false);
});
