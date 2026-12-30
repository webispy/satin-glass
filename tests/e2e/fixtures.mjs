// What a spec of tests/e2e/spec (Playwright Test, #60) imports instead of '@playwright/test': `test` and `expect`,
// with the settings every suite runs under taken from pw.mjs, not copied: the engine BROWSER names (chromium unless
// set), the docs' language (E2E_LANG), the guard that keeps every request on this machine, and Firefox's MOZ_APP_DATA
// on macOS. `Q` (the setting variants) is not applied here: a spec that reads it builds its URLs with it, as a suite
// of its own does.
//
// Fixtures:
//   browser     the engine's browser, launched by pw.mjs; one per worker, as a suite of its own launched one
//   pageErrors  this test's page errors and console errors (those of pages opened with newPage), attached to its
//               result as `page-errors`: line-reporter.mjs adds them up over the run, so a worker that restarts after
//               a failure loses none
//   newPage     newPage(options): a page in a context of its own, with `pageOptions` (a spec's `test.use`) and then
//               `options` as the context's options, its errors collected; every context it made is closed after the
//               test, whatever happened in it, and a close that fails fails the test (as a suite of its own failed)
// A browser or a page a spec makes by hand gets the same locale and guard from `launch` (a browser with options of
// its own, as edge's with visible scrollbars) and from `browser.newPage` / `browser.newContext`.
//
// Checks: `check(name, cond, detail)` prints the line a suite of its own printed (`PASS name — detail` or `FAIL …`)
// and records a failure softly, so the steps after it still run, as `ok()` did; `skip(name, reason)` prints
// `SKIP name: reason`, as the suites do, and skips the rest of the test, for a check this engine cannot make here
// (no classic scrollbar): no failure.
//
// Timing checks: `check(name, cond, detail, { timing: true })` marks one whose verdict depends on how soon or how often
// the machine draws (a value caught in the frames as they come, a number of frames, a time in ms), and prints its name
// after `[timing] `. CI's WebKit job reports these, in the suites of the motion phase, as warnings
// (webkit-report.mjs, #113); every other failed check fails it. Mark a check only for that reason, and split one that
// also says what the component did (the value chosen, where the focus went): that part stays unmarked. A motion held
// at chosen times (pw.SCRUB) does not depend on frames and is not a timing check.
import { TIMING } from './timing-mark.mjs';
import { test as base, expect } from '@playwright/test';
import * as pw from './pw.mjs';

export { expect, pw };
export const engine = process.env.BROWSER || 'chromium';
export const launch = (options) => pw[engine].launch(options);
/* `launch` for a browser whose scrollbars are drawn in a gutter of their own (Chromium; the other engines as they are).
   Headless Chromium hides them unless told not to, and on macOS it then follows the system: overlay scrollbars, no
   gutter, on a machine set to show them "when scrolling", or automatically with no mouse attached. There the feature
   behind them is turned off too. A second --disable-features replaces the first, so Playwright's own list is read from
   the command it starts a browser with and kept whole; on Linux, where scrollbars are always classic, nothing changes.
   A caller's own ignoreDefaultArgs and, on macOS, its --disable-features are kept beside these; with
   ignoreDefaultArgs true, Playwright's own list stays out */
let ownFeatures;   /* Playwright's --disable-features, read once a worker */
export const launchDrawn = async (options = {}) => {
  if (engine !== 'chromium') return launch(options);
  const flag = '--disable-features=', given = options.ignoreDefaultArgs;
  let args = [...(options.args ?? [])];
  if (process.platform === 'darwin') {
    ownFeatures ??= (async () => {
      const server = await pw.chromium.launchServer();
      const list = server.process().spawnargs.findLast((a) => a.startsWith(flag))?.slice(flag.length);
      await server.close();
      if (!list) throw new Error("Playwright's own --disable-features is not in the command it starts Chromium with");
      return list;
    })();
    const asked = args.filter((a) => a.startsWith(flag)).map((a) => a.slice(flag.length));
    args = [...args.filter((a) => !a.startsWith(flag)), `${flag}${[...(given === true ? [] : [await ownFeatures]), ...asked, 'OverlayScrollbar'].join(',')}`];
  }
  return launch({ ...options, args, ignoreDefaultArgs: given === true || [...(given || []), '--hide-scrollbars'] });
};

/* an error the docs' own code logs, not an engine's report of a request refused off this machine (pw.ownError, by
   the requests pw.mjs's guard refused on the message's page); `site` for a suite that serves the docs from another
   host than localhost */
export const docsError = (m, site) => pw.ownError({ type: m.type(), url: m.location()?.url, text: m.text() }, pw.refused(m.page()), site);
/* a page error, or a console error of the docs' own */
export const watch = (page, errors) => {
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (docsError(m)) errors.push(m.text()); });
  return page;
};

export const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch();
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
  pageOptions: [{}, { option: true }],
  pageErrors: async ({}, use, info) => {
    const errors = [];
    await use(errors);
    if (errors.length) await info.attach('page-errors', { body: JSON.stringify(errors), contentType: 'application/json' });
  },
  newPage: async ({ browser, pageOptions, pageErrors }, use) => {
    const made = [];
    await use(async (options = {}) => {
      const ctx = await browser.newContext({ ...pageOptions, ...options });
      made.push(ctx);
      return watch(await ctx.newPage(), pageErrors);
    });
    /* every one tried, then the first failure (or all of them) reported */
    const failed = (await Promise.allSettled(made.map((ctx) => ctx.close()))).filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failed.length > 1) throw new AggregateError(failed, `${failed.length} contexts did not close: ${failed.map((e) => e?.message ?? e).join(' | ')}`);
    if (failed.length) throw failed[0];
  },
});

/* how a check's own failure starts (its step's title too): line-reporter.mjs knows it by this, as one that printed its
   FAIL line already */
export const CHECK = 'check: ';
export const check = (what, cond, detail = '', { timing = false } = {}) => {
  const name = timing ? `${TIMING}${what}` : what;
  console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  expect.soft(!!cond, `${CHECK}${name}`).toBe(true);
};
export const skip = (name, reason) => {
  console.log(`SKIP ${name}: ${reason}`);
  test.skip(true, reason);
};

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1'. A moved suite's test sets its own language
   and motion (`OWN`), and a test that pins more, such as its theme, names those keys in `drop`: Q's values for them
   are left out and the test's own put in. Kept here rather than in each spec: scripts/components.mjs reads a quoted
   route id in a suite as a page it opens, and 'motion' is one */
export const OWN = ['lang', 'rm', 'motion'], MOTION = ['rm', 'motion'];
export const withQ = (own = '', drop = []) => { const q = new URLSearchParams(process.env.Q || ''); for (const k of [...drop, ...OWN]) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };

/* Finding things (#39). A demo's own words are free to change, so a spec does not find a control by them: it scopes to
   the demo (`[data-demo]`), then finds the control by its role; where several of a role are there, by a hook the demo
   gives it (`data-case`) as well, with `hook`, so that losing either fails. Position only where order is what is
   checked. A component's built-in words come from words() (../words.mjs), in the page's locale. Exact text stays where
   the words are what is checked (an accessible name, a translation, a message, a format), and for an item its component
   gives no hook of its own (a choice list's row, a column chooser group's checkbox, a chart legend's key), found by its
   role and name within the hooked part of the demo; `L` gives a spec's two languages for those. An item a component
   renders from data, or a TabBar's Tab, takes its hook through `dataAttributes` (a column's checkbox in a
   column chooser through `chooserDataAttributes`); a portalled option is found by its hook in the list its hooked
   trigger opens. (`o`: getByRole's options, such as includeHidden for a control a modal hides from the tree) */
export const hook = (scope, role, id, o = {}) => scope.getByRole(role, o).and(scope.locator(`[data-case="${id}"]`));
export const L = (en, ko) => (pw.LANG === 'en' ? en : ko);
