// Playwright Test's settings for the suites moved to it (tests/e2e/spec, #60). run.mjs still runs every suite: for a
// spec it starts Playwright's CLI on that one file, with the engine, language and port in the environment as for any
// suite (fixtures.mjs reads them), and reads the output line-reporter.mjs prints as it reads a suite of its own.
//
// Run by hand, against a docs build already served (`pnpm --filter docs preview`, or E2E_PORT):
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs -g 'dialog' --trace on
//
// One worker, in file order, and no retry of Playwright's own: run.mjs decides how many suites run at once and runs
// a failed one once more. A test's time is capped at 5 minutes, far over any check's own waits, so it ends a hang,
// not a slow check; a spec that walks every page sets its own from the pages. Actions and navigation wait up to 30 s,
// as a suite run by node did (Playwright Test's default is no limit).
//
// Screenshots (spec/visual.spec.mjs, #38): one set of baselines, made in CI's image (Chromium, linux/amd64), under
// spec/__screenshots__/linux-chromium/ by the case's name. A run never writes one: a missing baseline or a mismatch
// fails, and only scripts/visual-baselines.sh passes --update-snapshots=changed. Compared with Playwright's ssim-cie94
// comparator (`_comparator`; `threshold` is pixelmatch's and unused): a pixel within one just-noticeable difference
// (CIE94 ΔE of 1) does not count; one further apart counts when the 3×3 pixels round it are flat in either picture,
// and otherwise only when the structure round it differs as well (local SSIM under 0.99), so text antialiased a
// little differently does not count. Up to 60 changed pixels pass. CI's native runners do not all draw text alike (by
// CPU): on one runner the high-contrast segmented controls' labels came out 975 pixels apart from the baselines for
// pixelmatch at 0.02, the setting used before, and 25 for ssim-cie94 (one glyph), in both of two runs; another runner
// matched them. The smallest real changes measured count far over 60: the menu's 1 px separator removed 188, the
// track edge added to a sheet's switches (#504) 202 and more, a sidebar row's corners (#506) 472, 3 % of blue mixed
// into the light glass fill 1,570 and more. A change under one ΔE everywhere passes: that tint does on a toast, as it
// did on dark glass at 0.02. Two fresh runs of one build on one machine in the image differ in no pixel. Upgrading
// Playwright (the spec checks its version) means checking that `_comparator` still takes effect: a clean run passes
// under either comparator, so make one case fail on purpose (the separator above fails at 188 pixels, and passed
// pixelmatch at its default, 0.2). Captured with animations stopped and the caret hidden, at one picture pixel per CSS
// pixel.
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './spec',
  testMatch: '**/*.spec.mjs',
  workers: 1,
  fullyParallel: false,
  retries: 0,
  forbidOnly: true,
  timeout: 5 * 60_000,
  reporter: [['./line-reporter.mjs']],
  /* Playwright empties this folder as it starts: run.mjs gives each run its own (several run at once) */
  outputDir: process.env.E2E_PW_OUT || './test-results',
  use: { actionTimeout: 30_000, navigationTimeout: 30_000 },
  snapshotPathTemplate: '{testDir}/__screenshots__/linux-chromium/{arg}{ext}',
  updateSnapshots: 'none',
  expect: { toHaveScreenshot: { _comparator: 'ssim-cie94', maxDiffPixels: 60, animations: 'disabled', caret: 'hide', scale: 'css' } },
});
