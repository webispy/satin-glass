// node --test scripts/e2e-settings.test.mjs — which tests a setting variant of a suite leaves out (tests/e2e/fixtures.mjs,
// `pins`): only those that say they take none of its settings, each named in the log; and a test that says so and takes
// one of them all the same fails, in the run without settings too, so a wrong word is found and not skipped.
// Playwright Test is started on small specs of these tests' own, which open no page: no browser is needed.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const E2E = new URL('../tests/e2e/', import.meta.url);
const CLI = createRequire(import.meta.url).resolve('@playwright/test/cli');
const dir = mkdtempSync(join(tmpdir(), 'e2e-settings-'));
after(() => rmSync(dir, { recursive: true, force: true }));
let n = 0;
/* a spec with this body, run under Q: how it ended, and its lines */
const run = (body, Q = '') => {
  const at = join(dir, String(++n));
  mkdirSync(at);
  writeFileSync(join(at, 'a.spec.mjs'), `import { test, check, pins, withQ, Q, THEME, MOTION } from '${new URL('fixtures.mjs', E2E)}';\n${body}`);
  writeFileSync(join(at, 'playwright.config.mjs'), `export default { testDir: '.', workers: 1, reporter: [['${fileURLToPath(new URL('line-reporter.mjs', E2E))}']], outputDir: './out' };`);
  const env = { ...process.env, Q };
  delete env.NODE_TEST_CONTEXT;
  const r = spawnSync(process.execPath, [CLI, 'test', '--config', join(at, 'playwright.config.mjs')], { encoding: 'utf8', env });
  return { ok: r.status === 0, text: r.stdout + r.stderr, lines: r.stdout.split('\n') };
};
/* the checks that ran, by name */
const checked = (r) => r.lines.filter((l) => /^PASS (?!no page errors)/.test(l)).map((l) => l.slice(5));

test('a variant leaves out the tests that take none of its settings, and says so; every other test runs', () => {
  const body = `
    test('says nothing', async () => { check('says nothing', true); });
    test('own theme', pins(...THEME), async () => { check('own theme', true); });
    test('own theme but for transparency', pins('mode', 'hc'), async () => { check('but for transparency', true); });
    test('own motion', pins(...MOTION), async () => { check('own motion', true); });
    test('all its own', pins(...THEME, ...MOTION), async () => { check('all its own', true); });`;
  const all = ['says nothing', 'own theme', 'but for transparency', 'own motion', 'all its own'];
  for (const [q, ran] of [
    ['', all],
    ['?motion=playful', ['says nothing', 'own theme', 'but for transparency']],
    ['?rm=1', ['says nothing', 'own theme', 'but for transparency']],
    ['?mode=light&hc=1', ['says nothing', 'own motion']],
    ['?mode=dark&hc=1&rt=1', ['says nothing', 'but for transparency', 'own motion']],
    /* a setting no test knows of: all of them run */
    ['?mode=dark&grooves=1', all],
  ]) {
    const r = run(body, q);
    assert.ok(r.ok, r.text);
    assert.deepEqual(checked(r), ran, q);
    assert.equal(r.lines.filter((l) => l.startsWith('SKIP ')).length, all.length - ran.length, `${q}: a line for each test left out`);
  }
  assert.match(run(body, '?rm=1').text, /^SKIP own motion: it takes none of this run's settings \(\?rm=1\); /m);
});

test('a test that says it takes none of a setting, and takes it, fails without that setting in the run', () => {
  const wrong = (use, keys, Q) => run(`test('wrong', pins(${keys}), async () => { const url = ${use}; check('went on', true); });`, Q);
  for (const [use, keys, key] of [
    ['`/${Q()}#/x`', '...THEME', 'mode, hc, rt'],
    ['/rm=1/.test(Q())', '...MOTION', 'rm, motion'],
    ["withQ('mode=dark', ['mode', 'hc'])", '...THEME', 'rt'],
    ["withQ('mode=dark')", '...THEME', 'hc, rt'],
  ]) {
    const r = wrong(use, keys);
    assert.ok(!r.ok, use);
    assert.match(r.text, new RegExp(`^FAIL wrong — Error: it says it pins ${key}, and takes `, 'm'));
    assert.match(r.text, /^1 FAILED, 1 not by a check$/m);
    assert.deepEqual(checked(r), []);
  }
  /* and in a variant that runs it */
  assert.ok(!wrong('Q()', '...THEME', '?rm=1').ok);
  /* what it pins itself, or leaves out, is not taken */
  for (const [use, keys] of [["withQ('mode=dark', THEME)", '...THEME, ...MOTION'], ["withQ('mode=dark&hc=1', ['rt'])", '...THEME'], ["withQ('lang=ko')", '...MOTION']])
    assert.ok(wrong(use, keys).ok, use);
});

test('the run\'s settings are read in a test: not as the file loads, nor in a hook for several tests, where no one test would answer for them', () => {
  const loads = run("const reduced = /rm=1/.test(Q());\ntest('a', async () => { check('a', !reduced); });");
  assert.ok(!loads.ok);
  assert.match(loads.text, /read the run's settings in a test/);
  /* the hook would read them under the first test's name, which pins nothing, for the second, which pins them */
  const hook = run("let url;\ntest.beforeAll(() => { url = Q(); });\ntest('says nothing', async () => { check('a', true); });\ntest('own theme', pins(...THEME), async () => { check(url, true); });", '?mode=light&hc=1');
  assert.ok(!hook.ok);
  assert.match(hook.text, /read the run's settings in a test/);
});

test('what a test takes of the run\'s settings reaches its address, in the run\'s order', () => {
  const body = `
    test('theme its own', pins('mode', 'hc', ...MOTION), async () => { check(withQ('mode=light', ['mode', 'hc']), true); });
    test('a key of the run, set again', async () => { check(withQ('rt=0&lang=ko'), true); });
    test('as they are', async () => { check(Q(), true); });`;
  assert.deepEqual(checked(run(body, '?mode=dark&hc=1&rt=1&motion=calm')), ['?rt=1&mode=light', '?mode=dark&hc=1&rt=0&lang=ko', '?mode=dark&hc=1&rt=1&motion=calm']);
  assert.deepEqual(checked(run(body)), ['?mode=light', '?rt=0&lang=ko', '']);
});

test('a run under settings that leaves every test out fails: it checked nothing under them', () => {
  const body = "test('own motion', pins(...MOTION), async () => { check('own motion', true); });";
  const r = run(body, '?rm=1');
  assert.ok(!r.ok);
  assert.match(r.text, /^FAIL the run — every test was left out under \?rm=1: nothing was checked$/m);
  assert.ok(run(body).ok);
  assert.ok(run(`${body}\ntest('says nothing', async () => { check('b', true); });`, '?rm=1').ok);
});

/* a net for the usual ways of reading the environment, not a proof that there is no other */
test('a spec whose tests say what they pin, and every helper, reads the settings through fixtures.mjs alone', () => {
  const files = (at, only) => readdirSync(new URL(at, E2E)).filter(only).map((f) => [at + f, readFileSync(new URL(at + f, E2E), 'utf8')]);
  const read = [...files('spec/', (f) => f.endsWith('.mjs')).filter(([f, src]) => !f.endsWith('.spec.mjs') || /\bpins\b/.test(src)),
    ...files('./', (f) => f.endsWith('.mjs') && !['fixtures.mjs', 'run.mjs', 'line-reporter.mjs'].includes(f))];
  /* (run.mjs sets Q and the reporter names it in a line: neither opens a page) */
  assert.ok(read.some(([f]) => f === 'spec/data.spec.mjs') && read.some(([f]) => f === './pw.mjs'));
  const SELF = [/process\.env(\.Q\b|\[)/, /process\s*\[/, /\{[^}]*\bQ\b[^}]*\}\s*=\s*(process\.)?env\b/, /\benv\.Q\b/, /\benv\s*\[/, /from\s+['"](node:)?process['"]/, /require\(['"](node:)?process['"]\)/];
  for (const [f, src] of read) for (const re of SELF) assert.doesNotMatch(src, re, `${f} reads the environment's Q itself, which \`pins\` cannot see: take Q() or withQ() from fixtures.mjs`);
});
