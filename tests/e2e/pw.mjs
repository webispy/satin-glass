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
const offSite = (u) => (u.protocol === 'http:' || u.protocol === 'https:') && !HOSTS.has(u.hostname) && u.host !== SHOT;
const grey = (url) => {
  const u = new URL(url), w = +u.searchParams.get('w') || 600, h = +u.searchParams.get('h') || 400;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#8a8f99"/></svg>`;
};
const routed = new WeakSet();
const offline = async (ctx) => {
  if (routed.has(ctx)) return ctx;
  routed.add(ctx);
  await ctx.route(offSite, (r) => r.request().resourceType() === 'image'
    ? r.fulfill({ status: 200, contentType: 'image/svg+xml', body: grey(r.request().url()) }) : r.abort());
  return ctx;
};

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
