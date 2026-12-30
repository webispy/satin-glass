// node --test scripts/e2e-times.test.mjs — how CI's e2e shares are dealt: the times read from a run's logs
// (scripts/e2e-times.mjs), a time for every suite the runner has (tests/e2e/times.json), and every suite of each engine's
// run in exactly one share of it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FILE, halves, merged, timesIn, written } from './e2e-times.mjs';

const TIMES = JSON.parse(readFileSync(FILE, 'utf8'));
/* what the runner would run with these settings: [seconds, label] */
const list = (env) => {
  const r = spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: '', E2E_FILES: '', E2E_BROAD: '', E2E_ONLY: '', E2E_SKIP: '', E2E_SHARD: '', E2E_PAGES: '', E2E_TIMING: '', E2E_FULL: '', E2E_CHANGED: '', E2E_REFERENCE: '', ...env } });
  assert.equal(r.status, 0, r.stderr);
  return [...r.stdout.matchAll(/^ *(\d+)s  (.+)$/gm)].map((m) => [+m[1], m[2]]);
};
/* CI's jobs on main, as its plan gives them */
const JOBS = (() => {
  const out = join(mkdtempSync(join(tmpdir(), 'e2e-times-')), 'out');
  const r = spawnSync('node', ['scripts/ci-plan.mjs'], { encoding: 'utf8', env: { ...process.env, EVENT: 'push', ENGINES: '', GITHUB_OUTPUT: out } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(/^matrix=(.*)$/m.exec(readFileSync(out, 'utf8'))[1]).include;
})();

test('the times of a log: by suite and engine, a suite run again counted once, the median of several logs', () => {
  const log = (a, b) => `e2e webkit 1/5\tstep\t2026-12-30T06:22:06Z === PASS  data, and more · webkit  (${a}s)\n=== FAIL  strips (wheel) · chromium ?rm=1  (30s)\n=== PASS  strips (wheel) · chromium ?rm=1  (${b}s)\n##### 1/3 checks done in 879s\n=== PASS  momentum  (2s)\n=== summary (900s)\nPASS  data, and more · webkit\n`;
  assert.deepEqual(timesIn([log(10, 5)]), { 'data, and more': { webkit: 10 }, 'strips (wheel)': { 'chromium ?rm=1': 30 }, momentum: { chromium: 2 } });
  assert.equal(timesIn([log(10, 5), log(40, 5), log(20, 5)])['data, and more'].webkit, 20);
  assert.deepEqual(merged({ b: { webkit: 4, chromium: 3 } }, { b: { chromium: 5 }, a: { firefox: 1 } }), { a: { firefox: 1 }, b: { chromium: 5, webkit: 4 } });
});
test('times.json is as the script writes it', () => assert.equal(readFileSync(FILE, 'utf8'), written(merged(TIMES, {}))));
test('every suite the runner has is timed, and every time is of one it has', () => {
  /* the full run's, and those that run only when asked for by name (run.mjs, NAMED): the open-state axe scan is dealt
     into shares too; the performance suite and the soak test run by themselves, so they may have a time and need none */
  const named = (files) => list({ E2E_FILES: files, E2E_ENGINES: 'chromium' });
  const all = [...list({}), ...named('spec/axe-open.spec.mjs')].map(([, label]) => halves(label)), alone = named('perf.mjs,soak.mjs').map(([, label]) => label);
  assert.equal(alone.length, 2);
  /* an engine with none goes by Chromium's; the part (a share, a setting) is timed by itself */
  const none = all.filter(([suite, part]) => !TIMES[suite]?.[part] && !TIMES[suite]?.[part.replace(/^(webkit|firefox)/, 'chromium')]).map((x) => x.join(' · '));
  assert.deepEqual(none, [], 'no time in tests/e2e/times.json: node scripts/e2e-times.mjs --write <log>');
  const has = new Set([...all, ...alone.map(halves)].map((x) => x.join(' · ')));
  assert.deepEqual(Object.entries(TIMES).flatMap(([suite, parts]) => Object.keys(parts).map((p) => `${suite} · ${p}`)).filter((x) => !has.has(x)), [],
    'timed, but not a suite of the runner: one renamed or removed, or one timed in other shares than the full run\'s (E2E_PAGES). Take its line, or that part of it, out of tests/e2e/times.json');
});
test('CI\'s run on main: every suite of an engine in exactly one of its shares, the shares no further apart than the longest suite', () => {
  for (const engine of ['chromium', 'webkit', 'firefox']) {
    const jobs = JOBS.filter((j) => j.engine === engine), env = (j) => ({ E2E_ENGINES: j.engine, E2E_FULL: j.full, E2E_SKIP: j.skip, E2E_TIMING: '0' });
    assert.ok(jobs.length > 1, engine);
    const whole = list(env(jobs[0])), shares = jobs.map((j) => list({ ...env(j), E2E_SHARD: `${j.shard}/${j.of}` }));
    assert.deepEqual(shares.flat().map((x) => x[1]).sort(), whole.map((x) => x[1]).sort(), `${engine}: a suite in no share, or in two (run.mjs, E2E_SHARD)`);
    /* No two shares are further apart than the longest suite, however long that is. Within a phase each suite goes to
       the share with the least so far: when the fullest share took its last suite it held no more than any other, so
       it is ahead of any other by that suite at most. Then the shares in ascending order of checks are paired with
       those in descending order of motion: of two pairs, one has no less of the checks and no more of the motion, so
       the two differences do not add up, and the larger of them is the most the pairs can be apart. The list's times
       are rounded, by half a second a suite at most */
    const secs = shares.map((l) => l.reduce((t, x) => t + x[0], 0)), longest = whole.reduce((a, x) => (x[0] > a[0] ? x : a));
    const apart = Math.max(...secs) - Math.min(...secs), rounding = whole.length / 2 + 1;
    assert.ok(apart <= longest[0] + rounding, `${engine}: every suite is in exactly one share, but the shares (${secs.join(', ')} s) are ${apart} s apart, more than the longest suite (${longest.join(' s, ')}): `
      + 'run.mjs no longer deals each phase to the share with the least of it and pairs the two. A long suite alone cannot cause this; if CI\'s jobs end far apart, refresh tests/e2e/times.json (scripts/e2e-times.mjs) or split the longest suite');
  }
});
