// Playwright with the docs' language decided once: every page and context opens in Korean (the language the suites
// read their labels in) unless E2E_LANG=en. The docs pick their language from ?lang=, then a saved choice, then the
// browser's; a fresh Playwright context has no saved choice, so its locale decides. Suites import this instead of
// 'playwright'; anything not overridden here is Playwright's own.
import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as playwright from 'playwright';
export * from 'playwright';

export const LANG = process.env.E2E_LANG === 'en' ? 'en' : 'ko';

// Where the docs build is served: run.mjs serves it on E2E_PORT and hands the port it got to every suite; a suite run
// by hand reads the same variable, 4173 (`pnpm --filter docs preview`) when it is unset.
export const PORT = process.env.E2E_PORT || '4173';
export const ORIGIN = `http://localhost:${PORT}`;
/* the docs are three documents: the introduction at the root (ORIGIN), the gallery of demos, and the reference (the
   guides, and each component's options and spec) */
export const GALLERY = `${ORIGIN}/gallery`;
export const REFERENCE = `${ORIGIN}/reference`;
const LOCALE = LANG === 'en' ? 'en-US' : 'ko-KR';

// macOS 27 guards ~/Library/Application Support/Firefox, and Gecko reads that folder even when given a profile of its
// own, so Firefox exits with "Could not find profile folder." unless the terminal has Full Disk Access
// (microsoft/playwright#42768). MOZ_APP_DATA moves only that folder, here to an empty one every launch shares;
// profiles stay Playwright's own, one per launch. On any macOS: which Darwin a macOS 27 reports is not settled (27 on
// the machine this was found on, 26 by the numbering since macOS 26), and the empty folder harms no other version.
// A MOZ_APP_DATA already set, even empty, is left alone.
const withAppData = (type, opts = {}) => {
  const env = opts.env ?? process.env;
  if (type.name() !== 'firefox' || process.platform !== 'darwin' || env.MOZ_APP_DATA !== undefined) return opts;
  const dir = join(tmpdir(), 'satin-glass-e2e-firefox');
  mkdirSync(dir, { recursive: true });
  return { ...opts, env: { ...env, MOZ_APP_DATA: dir } };
};

/* No suite reaches another site: a request off this machine is refused, and an image is drawn as a grey picture of
   the size its URL asks for (`w`, `h`; 600 × 400 otherwise), so a slow or unreachable host cannot stall a page
   load or change a layout (#170). The host of `URL`, where a helper such as zoom.mjs is pointed at a deployed docs
   site, is let through. A suite's own page.route() runs before this one. */
const HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const SHOT = process.env.URL ? new URL(process.env.URL).host : null;
export const offSite = (u) => (u.protocol === 'http:' || u.protocol === 'https:') && !HOSTS.has(u.hostname) && u.host !== SHOT;
const grey = (url) => {
  const u = new URL(url), w = +u.searchParams.get('w') || 600, h = +u.searchParams.get('h') || 400;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8a8f99"/></svg>`;
};
/* The requests the guard refused, by the page that made them: an engine reports each as a console error, which
   ownError (below) tells from the docs' own by these addresses. Kept for the document the page shows and the one
   before it (a late report of a request made just before a navigation still finds its address), not for the page's
   life; a move within a document (the gallery's `#/page`) starts no new one. */
const refusals = new WeakMap();
const sameDocument = (a, b) => a.split('#')[0] === b.split('#')[0];
export const refuse = (page, url) => {
  let r = refusals.get(page);
  if (!r) {
    refusals.set(page, r = { now: new Set(), before: new Set(), at: page.url() });
    page.on('framenavigated', (f) => {
      if (f !== page.mainFrame() || sameDocument(f.url(), r.at)) return;
      r.at = f.url(); r.before = r.now; r.now = new Set();
    });
  }
  r.now.add(url);
};
export const refused = (page) => { const r = page && refusals.get(page); return r ? new Set([...r.before, ...r.now]) : new Set(); };
const routed = new WeakSet();
const offline = async (ctx) => {
  if (routed.has(ctx)) return ctx;
  routed.add(ctx);
  await ctx.route(offSite, (r) => {
    const q = r.request();
    if (q.resourceType() === 'image') return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: grey(q.url()) });
    try { refuse(q.frame().page(), q.url()); } catch { /* a request of no page (a worker's): no page's errors to tell it from */ }
    return r.abort();
  });
  return ctx;
};

/* A console error of the docs' own, told from what the guard causes. An engine reports a request refused as a
   console error of its own: at the request's address ("Failed to load resource"), or at the document that asked,
   with the address in its words ("Loading failed for the <script> with source …", "Access to fetch at … has been
   blocked"). So an error counts when it is logged from `site` (this machine, or where a suite serves the docs),
   unless it is logged at a document, not from a script, and its words hold the address of one of `refused`, the
   requests the guard refused on that page (above). Nothing else is left out by what it says: React's "Minified React
   error #185; visit https://react.dev/errors/185" is all a production build says of a render error its boundary
   caught, and the docs' own `console.error('…: https://…')`, logged from their script, counts even when it names a
   request that was refused. */
const SCRIPT = /\.(?:[cm]?js|[jt]sx?)$/;
const fromScript = (url) => { try { return SCRIPT.test(new URL(url).pathname); } catch { return false; } };
export const ownError = ({ type, url, text }, refused = new Set(), site = 'localhost') => type === 'error' && (url ?? '').includes(site)
  && (fromScript(url) || ![...refused].some((u) => text.includes(u)));

const withLocale = (type) => new Proxy(type, {
  get(t, k) {
    if (k === 'launch') return async (opts) => {
      const b = await t.launch(withAppData(t, opts));
      const page = b.newPage.bind(b), context = b.newContext.bind(b);
      b.newPage = async (o = {}) => { const p = await page({ locale: LOCALE, ...o }); await offline(p.context()); return p; };
      b.newContext = async (o = {}) => offline(await context({ locale: LOCALE, ...o }));
      return b;
    };
    const v = t[k];
    return typeof v === 'function' ? v.bind(t) : v;
  },
});
export const chromium = withLocale(playwright.chromium);
export const webkit = withLocale(playwright.webkit);
export const firefox = withLocale(playwright.firefox);

/* Page side, for a check of a short motion (rebuild it in the page with `new Function(`return ${pw.SCRUB}`)()`):
   `scrub(anims, read)` holds the Web Animations `anims` (CSS transitions among them) at each fraction `at` of the
   longest one's time (by default every 2.5 % of it), all at the same moment, and reads `read()` at each; then puts
   each back where it was and lets it run on, so what the page does when they end (finished promises, a transition's
   end) still happens in its own time. `scrub.describe(a)` gives an animation as its properties' first and last
   keyframe values, its delay, duration and easing; `scrub.end(anims)` that longest time in ms. On a slow runner
   (WebKit on one CPU, #299: frames 50-500 ms apart) a motion of a few hundred ms gets too few frames to judge it by
   them; held at chosen times it shows what it draws there whatever the frame rate: a steps() snap leaves no value in
   between, a jump at the start one large step, and two animations out of step readings that do not hold together */
export const SCRUB = String(function scrub(anims, read, at = Array.from({ length: 41 }, (_, i) => i / 40)) {
  const end = Math.max(...anims.map((a) => { const t = a.effect.getComputedTiming(); return (a.effect.getTiming().delay || 0) + t.activeDuration; }));
  const was = anims.map((a) => [a.currentTime, a.playState]);
  for (const a of anims) a.pause();
  const out = at.map((f) => { for (const a of anims) a.currentTime = f * end; return read(); });
  anims.forEach((a, i) => { a.currentTime = was[i][0]; if (was[i][1] === 'running') a.play(); else if (was[i][1] === 'finished') a.finish(); });
  return out;
}).replace(/^function scrub/, 'Object.assign(function scrub') + `, { describe: (a) => {
  const k = a.effect.getKeyframes(), t = a.effect.getTiming(), props = {};
  for (const n of Object.keys(k[0] ?? {})) if (!['offset', 'computedOffset', 'easing', 'composite'].includes(n)) props[n] = [k[0][n], k.at(-1)[n]];
  return { props, delay: t.delay, duration: Math.round(+t.duration), easing: t.easing };
}, end: (anims) => Math.max(...anims.map((a) => (a.effect.getTiming().delay || 0) + a.effect.getComputedTiming().activeDuration)) })`;
/* Node side: when readings `xs`, held evenly over `ms` (as scrub does by default), first reach 90 % of the way from
   the first to the last, in ms: a motion run through too fast shows here, as one that snaps shows in the values */
export const t90 = (xs, ms) => { const a = xs[0], b = xs.at(-1), i = xs.findIndex((x) => Math.abs(x - a) >= 0.9 * Math.abs(b - a)); return i < 0 ? Infinity : (i / (xs.length - 1)) * ms; };

/* Waiting for the page to answer, not for a guessed time. A fixed wait is too long on a fast machine (most of the
   run's time is spent in them) and too short on a runner that stalls (WebKit on a CI runner stops drawing for
   hundreds of ms, #113), where the check then reads the page part way and fails now and then.

   `quiet(p, { root, max })` resolves once nothing has moved for two frames in a row:
   - no finite animation or transition running or about to start (an endless one, a spinner, and one held paused do
     not count);
   - nothing written to the document: no attribute (a style a script writes each frame, as the indicators, the rows'
     heights, the wheels' springs and the charts' morphs do), node or text changed;
   - nothing scrolled (a list following its end, a strip coasting);
   - the page loaded: the document, its fonts, and the docs page's own code (its Suspense fallback, an empty
     `.docs__page`, is gone), which otherwise leaves two still frames while it is fetched.
   `root` (a selector) narrows the last two to one part of the page, for a page with something that never stops (a
   clock, a stream, a live log). It waits two frames at least, so a motion that starts in the frame after the action
   (React's commit, an observer's callback) is seen, and at most `max` ms (default 3000), then resolves anyway with a
   note of what was still busy: a check that reads the page then fails on what it reads, and the note shows what never
   settled. It says whether it settled; a check that needs the page settled (a snapshot, an audit) fails when it did
   not, rather than reading what is there. It does not say that a page has mounted: a page that failed (its error
   boundary) or has not changed yet is quiet too, so after a navigation wait for something of that page (until).
   `until(p, fn, arg, { max })` waits, frame by frame, for `fn(arg)` in the page to be true, up to `max` ms
   (default 3000), and resolves to whether it was: for what comes after a timer (a commit after setTimeout), which
   quiet cannot see.

   Neither replaces a wait that is part of what is checked (a pause longer than a gesture's latch, a tooltip's delay,
   a toast's time on screen) or a reading taken during a motion on purpose: those stay fixed, with a comment saying
   so. */
export async function quiet(p, { root, max = 3000 } = {}) {
  const r = await p.evaluate(({ root, max }) => new Promise((done) => {
    const t0 = performance.now(), scope = (root && document.querySelector(root)) || document.documentElement;
    let wrote = false, scrolled = false;
    const mo = new MutationObserver(() => { wrote = true; });
    mo.observe(scope, { attributes: true, childList: true, characterData: true, subtree: true });
    const onScroll = (e) => { if (scope === document.documentElement || (e.target instanceof Node && scope.contains(e.target)) || e.target === document) scrolled = true; };
    document.addEventListener('scroll', onScroll, true);
    const animating = () => document.getAnimations().some((a) => {
      if (a.playState === 'paused' || (a.playState !== 'running' && !a.pending)) return false;
      const t = a.effect?.getComputedTiming?.();
      return !t || Number.isFinite(t.endTime);
    });
    let still = 0, frames = 0, ended = false;
    const end = (ok, why) => { if (ended) return; ended = true; mo.disconnect(); document.removeEventListener('scroll', onScroll, true); done({ ok, why, ms: Math.round(performance.now() - t0), at: location.pathname + location.search + location.hash }); };
    const tick = () => {
      frames++;
      const loading = document.readyState !== 'complete' || document.fonts?.status === 'loading' || !!document.querySelector('.docs__page:empty');
      const busy = [loading && 'loading', animating() && 'animations', wrote && 'writes', scrolled && 'scroll'].filter(Boolean);
      wrote = false; scrolled = false;
      still = busy.length ? 0 : still + 1;
      if (still >= 2 && frames >= 2) end(true);
      else if (performance.now() - t0 > max) end(false, busy.join(', ') || 'frames');
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => end(false, 'no frames'), max + 200);   /* no frames at all (a hidden page): the cap still holds */
  }), { root, max });
  if (!r.ok) console.log(`  (quiet: still busy after ${r.ms} ms${root ? ` in ${root}` : ''}: ${r.why}; ${r.at})`);
  return r.ok;
}
export async function until(p, fn, arg, { max = 3000 } = {}) {
  /* only running out of time is false: an error in `fn` or a closed page is thrown, not read as a no */
  return p.waitForFunction(fn, arg, { timeout: max, polling: 'raf' }).then(() => true, (e) => { if (e?.name === 'TimeoutError') return false; throw e; });
}
