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
// fails, and only scripts/visual-baselines.sh passes --update-snapshots=changed. A pixel counts as changed when its
// colour is more than `threshold` apart (pixelmatch's YIQ distance, 0 to 1), and no pixel may change. Measured in the
// image: two fresh runs of one build differ in no pixel even at 0; 3 % of blue mixed into the glass fill shows only at
// 0.02 and below (Playwright's default, 0.2, passed it), and removing the menu's 1 px separator shows at 0.05 and
// below. 0.02 catches both on light glass and leaves a margin of about 3 brightness levels per pixel for differences
// in CPU rounding (CI's native amd64 runners vs the updater's emulated amd64). On dark glass the same 3 % tint still
// passes at 0.02 (it shows only at 0.01): there it fails only through the light cases. Captured with animations
// stopped and the caret hidden, at one picture pixel per CSS pixel.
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
  expect: { toHaveScreenshot: { threshold: 0.02, maxDiffPixels: 0, animations: 'disabled', caret: 'hide', scale: 'css' } },
});
