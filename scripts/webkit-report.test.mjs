// node --test scripts/webkit-report.test.mjs — which failures of CI's WebKit e2e job are warnings and which fail it
// (tests/e2e/webkit-report.mjs, #113, #817): the logs are written as run.mjs and line-reporter.mjs write them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { doneLine, runId, verdict as judged } from '../tests/e2e/webkit-report.mjs';
import { TIMING } from '../tests/e2e/timing-mark.mjs';

const E2E = new URL('../tests/e2e/', import.meta.url).pathname;
const block = (how, name, phase, exit, checks, last = `${checks.length} FAILED`) =>
  `=== ${how}  ${name}  (12s)\n--- phase ${phase}, ${exit}\nPASS something else\n${checks.map((c) => `FAIL ${c}\n`).join('')}${last}\n\n`;
/* the run's own last line, as run.mjs writes it: how many suites ran, and failed for good */
const end = (failed, id, suites = 1) => doneLine(suites, failed, id ? { GITHUB_RUN_ID: id.split('.')[0], GITHUB_RUN_ATTEMPT: id.split('.')[1] } : {});
/* a whole log of failed suites, or of the count given */
const named = (log, how) => new Set([...log.matchAll(new RegExp(`^=== ${how} {2}(.*?) {2}\\(`, 'gm'))].map((m) => m[1])).size;
const verdict = (log, failed) => judged(log + end(failed ?? named(log, 'FAIL'), null, named(log, '(?:PASS|FAIL)')));
const T = `${TIMING}the drop stretches — rest 80px, peak 82px`, F = 'the click selects the tab — aria-selected false';

test('only failed timing checks, in a motion suite that ran to its end: a warning each', () => {
  const { errors, warnings } = verdict(block('FAIL', 'interactions · webkit', 'motion', 'exit 1', [T]) + block('PASS', 'display · webkit', 'motion', 'exit 0', [], 'ALL PASSED'));
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, [{ suite: 'interactions · webkit', checks: [T] }]);
});

test('a failed functional check fails the job, in a motion suite too, beside a timing check or alone', () => {
  for (const checks of [[F], [T, F]]) {
    const { errors, warnings } = verdict(block('FAIL', 'interactions · webkit', 'motion', 'exit 1', checks));
    assert.deepEqual(warnings, []);
    assert.equal(errors.length, 1);
    assert.match(errors[0], /^interactions · webkit: a failed check that is not a timing check \(the click selects the tab/);
  }
});

test('a timing check outside the motion phase fails it: there the machine is not to blame', () => {
  assert.match(verdict(block('FAIL', 'toasts · webkit', 'checks', 'exit 1', [T])).errors[0], /does not measure motion/);
});

test('what no check printed fails it', () => {
  const of = (...a) => verdict(block('FAIL', 's', 'motion', ...a)).errors.join('\n');
  assert.match(of('exit 1', [T], '2 FAILED, 1 not by a check'), /1 failure\(s\) no check printed/);
  assert.match(of('signal SIGKILL', [T]), /ended with signal SIGKILL/);
  assert.match(of('exit 124', [T]), /ended with 124/);
  assert.match(of('exit 1', [T], 'Error: browser closed'), /stopped before its end/);
  assert.match(of('exit 1', [T], 'ALL PASSED'), /after all its checks passed/);
  assert.match(of('exit 1', [], '1 FAILED'), /without a failed check/);
  assert.match(of('exit 1', [T, 'no page errors — page error: x is undefined']), /a page error/);
  assert.match(judged('').errors.join(), /did not write its last line/);
  assert.match(verdict('').errors[0], /no failed suite/);
});

test('a suite that passed on its second run is no failure; one that failed twice is judged by both runs', () => {
  const again = block('FAIL', 'a', 'motion', 'exit 1', [F]) + block('PASS', 'a', 'motion', 'exit 0', [], 'ALL PASSED') + block('FAIL', 'b', 'motion', 'exit 1', [T]);
  assert.deepEqual(verdict(again, 1), { errors: [], warnings: [{ suite: 'b', checks: [T] }] });
  assert.equal(verdict(block('FAIL', 'b', 'motion', 'exit 1', [F]) + block('FAIL', 'b', 'motion', 'exit 1', [T])).errors.length, 1);
});

test('evidence that is not whole fails it: fewer or more FAIL lines than the count, another run, a run cut short, a pass that is not one', () => {
  const one = block('FAIL', 'a', 'motion', 'exit 1', [T]);
  /* the review's case: one tagged line under "2 FAILED" */
  assert.match(verdict(block('FAIL', 'a', 'motion', 'exit 1', [T], '2 FAILED')).errors[0], /its count says 2 failed and its output holds 1/);
  assert.match(verdict(block('FAIL', 'a', 'motion', 'exit 1', [T, T], '1 FAILED')).errors[0], /says 1 failed and its output holds 2/);
  assert.deepEqual(verdict(block('FAIL', 'a', 'motion', 'exit 1', [T, T])), { errors: [], warnings: [{ suite: 'a', checks: [T] }] }, 'the same check failed twice, counted twice');
  assert.match(judged(one).errors[0], /did not write its last line/);
  assert.match(judged(one + end(1, '7.1'), '7.2').errors[0], /of another run \(7\.1, not 7\.2\)/);
  assert.deepEqual(judged(one + end(1, '7.2'), runId({ GITHUB_RUN_ID: '7', GITHUB_RUN_ATTEMPT: '2' })).errors, []);
  assert.match(judged(one + end(2)).errors[0], /says 2 suite\(s\) failed and its log holds 1/);
  /* only a pass after the failure, by exit 0, takes it away */
  const hard = block('FAIL', 'a', 'motion', 'exit 1', [F]);
  assert.equal(judged(block('PASS', 'a', 'motion', 'exit 0', [], 'ALL PASSED') + hard + end(1)).errors.length, 1, 'a pass before it');
  assert.match(judged(hard + block('PASS', 'a', 'motion', 'signal SIGTERM', [], 'ALL PASSED') + end(1)).errors.join('\n'), /not a timing check[^]*recorded as passed, with signal SIGTERM/, 'a pass that did not exit 0');
  /* the third review's case: a retry recorded as passed, by exit 0, that never came to its count, beside a timing failure */
  const cut = judged(hard + block('PASS', 'a', 'motion', 'exit 0', [], 'PASS the last one printed') + block('FAIL', 'b', 'motion', 'exit 1', [T]) + end(1, null, 2)).errors.join('\n');
  assert.match(cut, /a: a failed check that is not a timing check/, 'a pass without its count');
});

test('a log that does not add up fails it: suites missing, output after the last line, two of them, a record or a failure that cannot be read', () => {
  const one = block('FAIL', 'a', 'motion', 'exit 1', [T]), ok = block('PASS', 'b', 'checks', 'exit 0', [], 'ALL PASSED');
  const of = (log) => judged(log).errors.join('\n');
  assert.equal(of(one + ok + end(1, null, 2)), '', 'whole');
  /* the review's two: nine suites claimed with one record; more output under the last line */
  assert.match(of(one + end(1, null, 9)), /says it ran 9 suite\(s\) and its log holds 1/);
  assert.match(of(`${one}${end(1)}TypeError: x is undefined\n`), /more after the run's last line/);
  assert.match(of(one + end(1) + ok), /is not the last of its log/);
  assert.match(of(one + end(1) + end(1)), /is not the last of its log/);
  assert.match(of(`npm warn something\n${one}${end(1)}`), /a record this cannot read: npm warn/);
  assert.match(of(one + ok.replace('--- phase checks, exit 0\n', '') + end(1, null, 2)), /a record this cannot read: === PASS {2}b/);
  for (const l of ['FAIL', 'FAIL  two spaces', '  FAIL inside']) assert.match(of(one.replace('PASS something else', l) + end(1)), /a: a failure this cannot read|its count says/, l);
  assert.match(of(one.replace('PASS something else', '  FAIL inside') + end(1)), /a failure this cannot read: FAIL inside/);
  assert.match(of(one.replace('PASS something else', '2 FAILED') + end(1)), /more than one count/);
  assert.match(of(one + ok.replace('PASS something else', `FAIL ${F}`) + end(1, null, 2)), /b: recorded as passed, with 1 failed check/);
});

test('as CI runs it: the annotations, the summary and the exit status', () => {
  const dir = mkdtempSync(join(tmpdir(), 'webkit-report-'));
  try {
    for (const f of ['webkit-report.mjs', 'timing-mark.mjs']) cpSync(join(E2E, f), join(dir, f));
    const run = (log) => {
      writeFileSync(join(dir, 'last-run.log'), log + end(1, '7.1')); writeFileSync(join(dir, 'summary'), '');
      const r = spawnSync(process.execPath, [join(dir, 'webkit-report.mjs')], { encoding: 'utf8', env: { ...process.env, GITHUB_RUN_ID: '7', GITHUB_RUN_ATTEMPT: '1', GITHUB_STEP_SUMMARY: join(dir, 'summary') } });
      return { ...r, summary: readFileSync(join(dir, 'summary'), 'utf8') };
    };
    const soft = run(block('FAIL', 'a', 'motion', 'exit 1', [T]));
    assert.equal(soft.status, 0, soft.stderr);
    assert.match(soft.stdout, /^::warning title=WebKit on a CI runner \(#113\)::a: \[timing\] the drop/m);
    assert.match(soft.summary, /- \*\*a\*\*\n {2}- \[timing\] the drop/);
    /* a check's name reads the same in the summary, whatever it holds: a backslash, a pipe, one before the other */
    assert.ok(run(block('FAIL', 'a', 'motion', 'exit 1', [`${TIMING}a\\b | c\\| d`])).summary.includes('- [timing] a\\\\b \\| c\\\\\\| d'));
    const hard = run(block('FAIL', 'a', 'motion', 'exit 1', [T, F]));
    assert.equal(hard.status, 1);
    assert.match(hard.stdout, /^::error title=WebKit e2e::a: a failed check that is not a timing check/m);
    assert.doesNotMatch(hard.stdout, /::warning/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('the mark reaches the log: only a check that says so is printed with it', () => {
  const src = "import { check } from './tests/e2e/fixtures.mjs'; try { check('a', true, 'x', { timing: true }); } catch {} try { check('b', true); } catch {}";
  const out = execFileSync(process.execPath, ['--input-type=module', '-e', src], { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname });
  assert.deepEqual(out.trim().split('\n').slice(0, 2), ['PASS [timing] a — x', 'PASS b']);
});
