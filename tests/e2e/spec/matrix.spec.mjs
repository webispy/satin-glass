// Render audit over the display-setting matrix: theme × contrast × reduce transparency (× reduce motion), every
// docs page, desktop and phone widths. Checks: page errors, horizontal overflow, clipped text, text contrast
// (against the real composited background; skipped over glass/photos where it cannot be known), and that reduce
// transparency really removes blur.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/matrix.spec.mjs (the runner splits the matrix in shards: SHARD);
//   or by hand against a served docs build, one case:
//   SHARD=2/4 npx playwright test --config tests/e2e/playwright.config.mjs spec/matrix -g 'dark\+hc @390'
//   (FULL=1 for all 16 combos; SHARD=2/4 to run only every 4th combo starting at the 2nd; E2E_SHOTS=dir for the
//   screenshots and the findings as JSON that the suite wrote to its first argument. Q is not applied but for keys
//   the matrix does not set: every combo names its theme, contrast, transparency and motion, and the language is
//   E2E_LANG's, as the suite's was)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the suite opened a page for each
// combo and width and walked every page in it, then printed its five checks over all of them; each combo and width is
// now a test that walks every page and prints the five checks, under the same names, for its own walk. A test's time
// limit is set from the pages it walks (20 s each, 5 minutes at least). The suite's own "errors" check stays: it also
// counts a page not mounted, and reads each page's errors as it is walked. One fixed wait went: the 450 ms after a
// page had mounted, for it to settle before it is read, is now a wait for the page to be still (pw.quiet, 3 s at
// most, as edge.spec.mjs's settle). The page errors are also checked together at the end of the run
// (line-reporter.mjs).
import { test, check, withQ, engine, docsError, pw } from '../fixtures.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { WALK } from '../pages.mjs';
/* A2UI's replay adds its form 250 ms after the page mounts (apps/docs/src/a2ui/fixtures.ts), which the suite's fixed
   wait covered: its controls are waited for, 5 s at most (a page without the replay passes at once) */
const replayed = (p) => p.waitForFunction(() => { const r = document.querySelector('.a2ui-replay'); return !r || !!r.querySelector('.a2ui-replay__surface :is(input, button, textarea)'); }, null, { timeout: 5000 }).then(() => {}, () => {});

const PAINT = ['mode', 'hc', 'rt'];
/* the suite's first argument: a folder for screenshots of three pages at 1280 px, and the findings as JSON */
const out = process.env.E2E_SHOTS;
const WIDTHS = [1280, 390];
const all = [];
for (const mode of ['light', 'dark']) for (const hc of [0, 1]) for (const rt of [0, 1]) for (const rm of [0, 1]) all.push({ mode, hc, rt, rm });
/* reduce motion changes little of what stands still (a large title's resting transform, the rules that swap a
   movement for a fade): the 8 visual combos, and in Chromium reduce motion with the plainest and with the most
   demanding of them (light; dark with high contrast and reduce transparency); FULL=1 for all 16 */
const every = process.env.FULL ? all : all.filter((c) => c.rm === 0 || (engine === 'chromium' && (c.mode === 'light' ? !c.hc && !c.rt : c.hc && c.rt)));
const [shard, shards] = (process.env.SHARD || '1/1').split('/').map(Number);
const combos = every.filter((_, i) => i % shards === shard - 1);

for (const c of combos) for (const width of WIDTHS) {
  const tag = `${c.mode}${c.hc ? '+hc' : ''}${c.rt ? '+rt' : ''}${c.rm ? '+rm' : ''}`;
  test(`${tag} @${width}`, async ({ newPage }) => {
    test.setTimeout(Math.max(5 * 60_000, WALK.length * 20_000));
    const q = withQ(`mode=${c.mode}&hc=${c.hc}&rt=${c.rt}&rm=${c.rm}`, PAINT);
    const problems = {};
    const note = (key, msg) => { (problems[key] ??= []).push(msg); };
    const p = await newPage({ viewport: { width, height: 900 } });
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.message));
    /* our own errors only (a third-party CDN failing — the docs' web font — is not a defect of the library) */
    p.on('console', (m) => { if (docsError(m)) errs.push(m.text()); });
    for (const { id, url, ready, fresh } of WALK) {
      errs.length = 0;
      if (fresh) await p.goto('about:blank');
      await p.goto(url(pw.ORIGIN, q));
      /* the page in main (it loads lazily into an empty placeholder) and in the language asked for: a scan of the frame
         alone, or of the other language, would pass without reading the page */
      const mounted = await p.waitForFunction(([lang, ready]) => ready.every((s) => [...document.querySelectorAll(s)].some((e) => e.getClientRects().length)) && document.documentElement.lang === lang, [pw.LANG, ready], { timeout: 10000 }).then(() => true, () => false);
      if (!mounted) { note('errors', `${tag} @${width} ${id}: not mounted in ${pw.LANG} within 10 s`); continue; }
      /* settled before it is read (the suite waited 450 ms): the page still for two frames, 3 s at most */
      await replayed(p); await pw.quiet(p, { max: 3000 });
      const r = await p.evaluate(({ hc, rt }) => {
        /* rgb()/rgba() (0–255), and color(srgb r g b / a) (0–1) — what color-mix() in srgb computes to; one mixed in another
           space (oklab(l a b / a)) is painted on a pixel and read back */
        const pixel = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true }), read = new Map();
        const parse = (s) => {
          if (/^(ok)?(lab|lch)\(/.test(s)) {
            if (!read.has(s)) { pixel.clearRect(0, 0, 1, 1); pixel.fillStyle = s; pixel.fillRect(0, 0, 1, 1); const [r, g, b, a] = pixel.getImageData(0, 0, 1, 1).data; read.set(s, { r, g, b, a: a / 255 }); }
            return read.get(s);
          }
          const m = s.match(/[\d.]+/g); if (!m) return null;
          const n = m.map(Number);
          if (/^color\(srgb/.test(s)) { const [r, g, b, a] = n; return { r: r * 255, g: g * 255, b: b * 255, a: a ?? 1 }; }
          const [r, g, b, a] = n; return { r, g, b, a: a ?? 1 };
        };
        const over = (top, bot) => { const a = top.a + bot.a * (1 - top.a); return a === 0 ? { r: 0, g: 0, b: 0, a: 0 } : { r: (top.r * top.a + bot.r * bot.a * (1 - top.a)) / a, g: (top.g * top.a + bot.g * bot.a * (1 - top.a)) / a, b: (top.b * top.a + bot.b * bot.a * (1 - top.a)) / a, a }; };
        const lum = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
        const ratio = (x, y) => { const a = lum(x), b = lum(y); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
        /* the colour behind an element: composite ancestors' backgrounds down to the first opaque one; unknown over glass, images, gradients */
        const bgOf = (el) => {
          const layers = [];
          for (let e = el; e; e = e.parentElement) {
            const cs = getComputedStyle(e);
            if (cs.backgroundImage !== 'none' || (cs.backdropFilter && cs.backdropFilter !== 'none') || e.classList.contains('photo') || e.tagName === 'svg') return null;
            const bg = parse(cs.backgroundColor);
            if (bg && bg.a > 0) { layers.push(bg); if (bg.a >= 0.999) break; }
          }
          if (!layers.length) return null;
          let acc = layers[layers.length - 1];
          if (acc.a < 0.999) return null;
          for (let i = layers.length - 2; i >= 0; i--) acc = over(layers[i], acc);
          return acc;
        };
        const res = { overflowX: document.documentElement.scrollWidth - innerWidth, clipped: [], contrast: [], blur: 0, checked: 0 };
        for (const el of document.querySelectorAll('body *')) {
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden') continue;
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (!own) continue;
          /* screen-reader-only text is meant to be clipped: the class, or its pattern set by a media query (the site
             header's brand name on a phone) */
          if (el.closest('.sg-visually-hidden') || cs.clipPath === 'inset(50%)') continue;
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 || rect.height === 0) continue;
          /* disabled text and decorative copies are exempt (WCAG 1.4.3) */
          let dim = false;
          for (let e = el; e; e = e.parentElement) { const s2 = getComputedStyle(e); if (+s2.opacity < 0.99 || e.matches?.('[disabled],[aria-disabled="true"],[aria-hidden="true"],.sg-lift')) { dim = true; break; } }
          let invisible = false;
          for (let e = el; e; e = e.parentElement) if (+getComputedStyle(e).opacity === 0) { invisible = true; break; }
          if (invisible) continue;
          /* clipped = the text itself runs past the element's box (not just any overflowing layer), without an ellipsis */
          const range = document.createRange(); range.selectNodeContents(el); const tr = range.getBoundingClientRect();
          if (/hidden|clip/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis' && (tr.right > rect.right + 1 || tr.left < rect.left - 1)) res.clipped.push(`${el.tagName}.${(el.className || '').toString().slice(0, 40)} "${el.textContent.trim().slice(0, 24)}"`);
          if (dim) continue;
          const bg = bgOf(el); if (!bg) continue;
          const fg0 = parse(cs.color); if (!fg0) continue;
          const fg = over(fg0, bg);
          const size = parseFloat(cs.fontSize), bold = +cs.fontWeight >= 700;
          const large = size >= 24 || (size >= 18.66 && bold);
          const need = hc ? (large ? 4.5 : 7) : (large ? 3 : 4.5);
          const rr = ratio(fg, bg);
          res.checked++;
          if (rr < need - 0.05) res.contrast.push(`${rr.toFixed(2)}<${need} ${el.tagName}.${(el.className || '').toString().split(' ')[0]} "${el.textContent.trim().slice(0, 20)}" ${size}px`);
        }
        if (rt) res.blur = [...document.querySelectorAll('.sg-glass')].filter((e) => { const f = getComputedStyle(e).backdropFilter; return f && f !== 'none'; }).length;
        return res;
      }, { hc: c.hc, rt: c.rt });
      const key = `${tag} @${width}`;
      if (errs.length) note('errors', `${key} ${id}: ${errs[0]}`);
      if (r.overflowX > 1) note('overflow', `${key} ${id}: +${r.overflowX}px`);
      for (const x of r.clipped) note('clipped', `${key} ${id}: ${x}`);
      for (const x of r.contrast) note('contrast', `${key} ${id}: ${x}`);
      if (r.blur) note('reduce-transparency', `${key} ${id}: ${r.blur} glass surfaces still blur`);
      if (out && width === 1280 && ['showcase', 'overlays', 'inputs'].includes(id)) { mkdirSync(out, { recursive: true }); await p.screenshot({ path: `${out}/m-${tag}-${id}.png` }); }
    }
    for (const k of ['errors', 'overflow', 'clipped', 'contrast', 'reduce-transparency']) {
      const list = problems[k] ?? [];
      /* group identical messages across pages */
      const uniq = [...new Set(list.map((m) => m.replace(/^\S+ @\d+ /, '')))];
      check(`${k}: ${list.length} (${uniq.length} distinct)`, !list.length);
      for (const m of uniq.slice(0, 12)) console.log('   ', m);
    }
    if (out) { mkdirSync(out, { recursive: true }); writeFileSync(`${out}/matrix-${engine}-${tag}-${width}.json`, JSON.stringify(problems, null, 1)); }
    console.log(`${engine} ${tag} @${width}: ${WALK.length} pages`);
  });
}
