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
