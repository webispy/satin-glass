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
});
