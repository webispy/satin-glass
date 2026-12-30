// node --test scripts/nightly-report.test.mjs — what the nightly workflows report of a scheduled night that did not
// pass (scripts/nightly-report.mjs, #817). The jobs are shaped as GitHub's API gives them: a job no runner took ends as
// `cancelled` with no steps, as on 2026-12-29 (run 52416175686).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'yaml';
import { fileURLToPath } from 'node:url';
import { judged, lastPass, marker, NIGHTS, outcome, report, REPORTER, streak } from './nightly-report.mjs';

const STEP = 'The suites', JOB = 'WebKit on macOS';
const steps = (...ended) => ['Set up job', 'Run pnpm build', STEP].slice(0, ended.length).map((name, i) => ({ name, status: 'completed', conclusion: ended[i] }));
const passed = (i) => ({ name: `${JOB} ${i}/4`, conclusion: 'success', steps: steps('success', 'success', 'success') });
const check = { name: `${JOB} 1/4`, conclusion: 'failure', steps: steps('success', 'success', 'failure') };
const noRunner = { name: `${JOB} 2/4`, conclusion: 'cancelled', steps: [] };
const after = { name: `${JOB} 2/4`, conclusion: 'failure', steps: [...steps('success', 'success', 'success'), { name: 'Keep the failures', status: 'completed', conclusion: 'failure' }] };
const timeout = { name: `${JOB} 3/4`, conclusion: 'cancelled', steps: steps('success', 'success', 'cancelled') };
const build = { name: `${JOB} 4/4`, conclusion: 'failure', steps: steps('success', 'failure') };
const UNCHANGED = NIGHTS['nightly.yml'].unchanged, plan = (...more) => ({ name: 'Has main changed since the last night that passed?', conclusion: 'success', steps: [...steps('success'), ...more] });
const others = [plan({ name: UNCHANGED, status: 'completed', conclusion: 'skipped' })];
const night = { plan: 'Has main changed since the last night that passed?', unchanged: NIGHTS['nightly.yml'].unchanged, job: JOB, jobs: [1, 2, 3, 4].map((n) => `${JOB} ${n}/4`), step: STEP, subject: 'WebKit', title: 'Nightly: WebKit', label: 'nightly-x', rerun: 'Rerun it.' };
const run = { id: 50, attempt: 1, sha: 'bbb', conclusion: 'failure', url: 'https://github.com', repo: 'o/r' };
const runs = (...ended) => ended.map((conclusion, i) => ({ databaseId: 50 - i, headSha: `sha${50 - i}`, attempt: 1, conclusion }));
const of = (jobs, nights = runs('failure', 'success'), more = {}) => report({ jobs: jobs && [...others, ...jobs], runs: nights, night, run: { ...run, ...more } });

test('a job is a failed check only by the step that runs the suites', () => {
  const o = outcome([...others, check, noRunner, timeout, build, after], night);
  assert.deepEqual(o.failed, [`${JOB} 1/4`]);
  assert.deepEqual(o.unfinished, [`${JOB} 2/4: no runner took it (cancelled)`, `${JOB} 3/4: cancelled during "The suites" (out of time, or stopped)`,
    `${JOB} 4/4: the step "Run pnpm build" failed, so the suites did not run to their end`, `${JOB} 2/4: the suites passed, and the step "Keep the failures" after them failed`]);
});

test('a failed check and an unfinished run have titles and labels of their own; both at once is a failed check', () => {
  const failed = of([check, passed(2)]);
  assert.equal(failed.title, 'Nightly: WebKit failed'); assert.equal(failed.label, 'nightly-x: failed');
  assert.match(failed.body, /WebKit failed a check on main at bbb: https:\/\/github\.com\/o\/r\/actions\/runs\/50\/attempts\/1\n[^]*- WebKit on macOS 1\/4: a check failed\n- WebKit on macOS 3\/4: not in the run[^]*- passed: 1[^]*compare\/sha49\.\.\.bbb[^]*Rerun it\.\n\n<!-- nightly-report: run 50, attempt 1 -->$/);
  /* GitHub ends the whole run `failure` or `cancelled`; neither says which it was */
  for (const conclusion of ['failure', 'cancelled']) for (const j of [noRunner, timeout, build, after]) {
    const r = of([j, passed(1)], undefined, { conclusion });
    assert.equal(r.title, 'Nightly: WebKit did not finish'); assert.equal(r.label, 'nightly-x: unfinished');
    assert.match(r.body, /No check failed/); assert.doesNotMatch(r.body, /Rerun it/);
  }
  const both = of([check, noRunner]);
  assert.equal(both.title, 'Nightly: WebKit failed'); assert.match(both.body, /1\/4: a check failed\n- WebKit on macOS 2\/4: no runner/);
});

test('nothing of the suites ran: the job that stopped them, or how the run ended, is named', () => {
  const r = report({ jobs: [{ ...others[0], conclusion: 'failure' }, { name: `${JOB} \${{ matrix.shard }}/4`, conclusion: 'skipped', steps: [] }], runs: runs('failure', 'success'), night, run });
  assert.equal(r.title, 'Nightly: WebKit did not finish'); assert.match(r.body, /did not run \(the job "Has main changed since the last night that passed\?": failure\)/);
  /* the run cancelled before a job of it began */
  assert.match(report({ jobs: [], runs: runs('cancelled', 'success'), night, run: { ...run, conclusion: 'cancelled' } }).body, /did not run \(the run: cancelled\)/);
});

const green = [1, 2, 3, 4].map(passed), idle = [plan({ name: UNCHANGED, status: 'completed', conclusion: 'success' }), { name: `${JOB} \${{ matrix.shard }}/4`, conclusion: 'skipped', steps: [] }];
test('a night passed only with every job there and passed, however the run ended; one with nothing to run is neither', () => {
  assert.equal(outcome([...others, ...green], night).state, 'passed'); assert.equal(outcome(idle, night).state, 'unchanged');
  const missing = outcome([...others, ...green.slice(0, 3)], night);
  assert.equal(missing.state, 'not'); assert.deepEqual(missing.unfinished, [`${JOB} 4/4: not in the run`]);
  assert.deepEqual(outcome([...others, noRunner, ...green.filter((_, i) => i !== 1)], night).unfinished, [`${JOB} 2/4: no runner took it (cancelled)`]);
  assert.deepEqual(outcome([...others, ...green.slice(0, 3), { ...passed(4), conclusion: 'skipped', steps: [] }], night).unfinished, [`${JOB} 4/4: skipped`]);
  /* nothing of the suites, and not by the plan job's word: the job is gone, or the plan failed */
  assert.equal(outcome([others[0], idle[1]], night).state, 'not', 'skipped, and no decision recorded');
  /* a green job whose step of the suites did not run */
  const hollow = outcome([...others, ...green.slice(1), { ...passed(1), steps: steps('success', 'success', 'skipped') }], night);
  assert.equal(hollow.state, 'not'); assert.deepEqual(hollow.unfinished, [`${JOB} 1/4: ended green without running the suites`]);
  assert.equal(outcome(others, night).state, 'not'); assert.equal(outcome([{ ...others[0], conclusion: 'failure' }, idle[1]], night).state, 'not');
});

test('the nights before are judged by their jobs: a green one with a shard missing does not end the count, an unchanged one is passed over', () => {
  const nights = [...runs('failure', 'success', 'success', 'cancelled', 'success', 'success')], asked = [];
  const jobsOf = ({ databaseId: id }) => { asked.push(id); return { 49: [...others, ...green.slice(1)], 48: idle, 46: [...others, ...green] }[id]; };
  const as = judged(nights, run, jobsOf, night);
  assert.deepEqual(as.map((r) => r.conclusion), ['failure', 'incomplete', 'unchanged', 'cancelled', 'success', 'success']);
  assert.deepEqual(asked, [49, 48, 46], 'no further than the pass'); assert.equal(streak(as), 3); assert.equal(lastPass(as, 50), 'sha46');
  /* a later night the same: one that is only green is not a later pass */
  const later = judged([{ databaseId: 70, headSha: 'x', attempt: 1, conclusion: 'success' }, { databaseId: 60, headSha: 'y', attempt: 1, conclusion: 'success' }, ...runs('failure')], run, ({ databaseId: id }) => ({ 60: green.slice(1), 70: idle }[id]), night);
  assert.deepEqual(later.map((r) => r.conclusion), ['unchanged', 'incomplete', 'failure']);
  /* one that cannot be read neither ends the count nor adds to it, and is no pass to compare with */
  const unread = judged(runs('failure', 'success', 'failure', 'success'), run, ({ databaseId: id }) => ({ 47: green }[id] ?? null), night);
  assert.deepEqual(unread.map((r) => r.conclusion), ['failure', 'unknown', 'failure', 'success']); assert.equal(streak(unread), 2); assert.equal(lastPass(unread, 50), 'sha47');
  assert.match(of([check], unread).body, /could not be read or do not say what they did: 1 night/);
  /* the night itself: as this attempt left it, also while the list lags or a newer attempt runs, unless a later one has ended */
  const own = (listed, more) => judged(listed, { ...run, attempt: 2, ...more }, () => green, night)[0].conclusion;
  assert.equal(own([]), 'failure'); assert.equal(own([], { conclusion: 'success' }), 'incomplete');
  for (const [attempt, conclusion, is] of [[1, 'success', 'failure'], [2, '', 'failure'], [3, '', 'failure'], [3, 'cancelled', 'cancelled'], [3, 'success', 'success']]) assert.equal(own([{ databaseId: 50, headSha: 'bbb', attempt, conclusion }]), is, `${attempt} ${conclusion}`);
});

test('the nights before #817 are read by the name their step had', () => {
  for (const n of Object.values(NIGHTS)) assert.equal(outcome(n.jobs.map((name) => ({ name, conclusion: 'success', steps: [{ name: n.stepWas, conclusion: 'success' }] })), n).state, 'passed');
});

test('the third scheduled night in a row without a pass stops the line, whatever ended each', () => {
  assert.equal(streak(runs('failure', 'success', 'failure')), 1);
  assert.equal(streak(runs('failure', 'failure', 'success')), 2);
  assert.equal(streak(runs('failure', 'cancelled', 'failure', 'success', 'failure')), 3);
  assert.equal(streak(runs('failure', 'failure', 'failure', 'failure')), 4, 'no night has passed yet');
  assert.equal(lastPass(runs('failure', 'failure', 'success', 'success'), 50), 'sha48'); assert.equal(lastPass(runs('failure'), 50), '');
  const two = of([noRunner], runs('failure', 'failure', 'success')), three = of([noRunner], runs('failure', 'failure', 'failure', 'success'));
  assert.equal(two.stop, false); assert.match(two.body, /in a row without a pass: 2 \(the third stops the line\)/);
  assert.equal(three.title, 'Stop the line: Nightly: WebKit did not finish');
  assert.match(three.body, /^\*\*Stop the line: 3 scheduled nights in a row without a pass\.\*\*/);
  assert.deepEqual(three.titles, two.titles, 'the next night finds the issue under either title');
});

test('an older night run again compares with the nights before itself, and the count is of all the nights as they stand', () => {
  const before = runs('failure', 'failure', 'failure', 'success');
  const failing = of([check], [{ databaseId: 60, headSha: 'later', attempt: 1, conclusion: 'failure' }, ...before], { attempt: 2 });
  assert.equal(failing.nights, 4); assert.equal(failing.stop, true); assert.match(failing.body, /compare\/sha47\.\.\.bbb/); assert.match(failing.body, /attempt 2 -->$/);
  const past = of([check], [{ databaseId: 60, headSha: 'later', attempt: 1, conclusion: 'success' }, ...before], { attempt: 2 });
  assert.equal(past.stop, false); assert.equal(past.past, true); assert.equal(past.title, 'Nightly: WebKit failed');
  /* three since that pass: the line is stopped by them */
  assert.equal(of([check], [...[63, 62, 61].map((databaseId) => ({ databaseId, headSha: 'x', attempt: 1, conclusion: 'failure' })), { databaseId: 60, headSha: 'later', attempt: 1, conclusion: 'success' }, ...before]).nights, 3);
  assert.match(past.body, /older attempt: a later one, or a later night, has passed/); assert.match(past.body, /compare\/sha47\.\.\.bbb/);
});

test('what could not be read is said, and a failure then counts as a check', () => {
  const r = of(null, null);
  assert.equal(r.title, 'Nightly: WebKit failed'); assert.match(r.body, /jobs could not be read[^]*failure/); assert.match(r.body, /not counted here/); assert.doesNotMatch(r.body, /compare/);
  assert.equal(of(null, null, { conclusion: 'cancelled' }).title, 'Nightly: WebKit did not finish');
});

/* the command, against a GitHub kept in a file: a `gh` that lists in pages of its own and applies what is posted */
function github(t, { jobs, nights, issues = [], comments = {}, history = {}, attempts = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'sg-nightly-')), file = join(dir, 'state.json');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(file, JSON.stringify({ jobs, nights, issues, comments, history, attempts, labels: [], asked: [] }));
  writeFileSync(join(dir, 'gh'), `#!${process.execPath}
const fs = require('fs'), { execFileSync } = require('child_process'), a = process.argv.slice(2), s = JSON.parse(fs.readFileSync('${file}'));
const opt = (n) => { const i = a.indexOf(n); return i < 0 ? null : a[i + 1]; }, save = () => fs.writeFileSync('${file}', JSON.stringify(s)), cmd = a.slice(0, 2).join(' ');
const out = (v) => process.stdout.write(execFileSync('jq', ['-c', opt('--jq')], { input: JSON.stringify(v) }));
if (a[0] === 'api') {
  const u = new URL('https://x/' + a.find((x) => x.startsWith('repos/'))), p = u.pathname.replace('/repos/o/r/', ''); s.asked.push(p + u.search); save();
  if (process.env.FAIL && p.includes(process.env.FAIL)) { console.error('HTTP 500'); process.exit(1); }
  let m;
  /* the night itself: what that attempt lists, else the same for each */
  if ((m = /^actions\\/runs\\/50\\/attempts\\/(\\d+)\\/jobs$/.exec(p))) out({ jobs: s.attempts[m[1]] || s.jobs });
  /* another night: what the history has for it, else one that passed whole */
  else if ((m = /^actions\\/runs\\/(\\d+)(?:\\/attempts\\/\\d+)?\\/jobs$/.exec(p))) out({ jobs: s.history[m[1]] || ${JSON.stringify([...others, ...green])} });
  else if ((m = /^issues\\/(\\d+)\\/comments$/.exec(p))) out((s.comments[m[1]] || []).map((c) => (typeof c === 'string' ? { body: c, user: { id: ${REPORTER} } } : c)));
  /* without --paginate, one page, as GitHub gives it */
  else if (p === 'issues') { const l = s.issues.map((i) => ({ user: { id: ${REPORTER} }, ...i })).filter((i) => u.searchParams.get('state') === 'all' || i.state !== 'closed'); out(a.includes('--paginate') ? l : l.slice(0, 100)); }
  else process.exit(2);
} else if (cmd === 'run list') process.stdout.write(opt('-q') ? execFileSync('jq', ['-r', opt('-q')], { input: JSON.stringify(s.nights) }) : JSON.stringify(s.nights));
else if (cmd === 'label create') { s.labels.push(a[2]); save(); }
else if (cmd === 'issue create') { if (!s.labels.includes(opt('--label'))) process.exit(3); s.issues.push({ number: 1000 + s.issues.length, title: opt('--title'), body: opt('--body'), labels: [{ name: opt('--label') }] }); save(); }
else if (cmd === 'issue edit') { const i = s.issues.find((x) => x.number === +a[2]); if (opt('--title')) i.title = opt('--title'); if (opt('--add-label')) i.labels.push({ name: opt('--add-label') }); save(); }
else if (cmd === 'issue comment') { (s.comments[a[2]] ??= []).push(opt('--body')); save(); }
else process.exit(4);
`);
  chmodSync(join(dir, 'gh'), 0o755);
  const state = () => JSON.parse(readFileSync(file, 'utf8'));
  /* a workflow's own planner, as bash runs it: what it gives the jobs of the suites to go by */
  const plan = (workflow, more = {}) => {
    const { jobs } = parse(readFileSync(new URL(`../.github/workflows/${workflow}`, import.meta.url), 'utf8')), output = join(dir, 'output'); writeFileSync(output, '');
    const r = spawnSync('bash', ['-e', '-c', jobs.plan.steps.find((x) => x.id === 'p').run], { encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)), env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, EVENT: 'schedule', GITHUB_REPOSITORY: 'o/r', GITHUB_REF_NAME: 'main', GITHUB_RUN_ID: '50', GITHUB_SHA: 'same', GITHUB_OUTPUT: output, ...more } });
    assert.equal(r.status, 0, r.stderr); return readFileSync(output, 'utf8').trim();
  };
  /* a program of that name in the place of the real one */
  const fail = (name, script) => { writeFileSync(join(dir, name), `#!/bin/sh\n${script}\n`); chmodSync(join(dir, name), 0o755); };
  return { state, plan, fail, set: (v) => writeFileSync(file, JSON.stringify({ ...state(), ...v })),
    go: (more = {}) => spawnSync(process.execPath, [fileURLToPath(new URL('./nightly-report.mjs', import.meta.url))], { encoding: 'utf8', env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, RUN_PATH: '.github/workflows/nightly.yml',
      RUN_ID: '50', RUN_ATTEMPT: '1', RUN_SHA: 'bbb', RUN_BRANCH: 'main', RUN_STARTED: '2026-12-29T00:00:00Z', RUN_CONCLUSION: 'failure', GITHUB_REPOSITORY: 'o/r', GITHUB_SERVER_URL: 'https://github.com', ...more } }) };
}
const needsJq = { skip: spawnSync('jq', ['--version']).status !== 0 && !process.env.CI && 'no jq here' };
const FAILED = `${NIGHTS['nightly.yml'].title} failed`, UNFINISHED = `${NIGHTS['nightly.yml'].title} did not finish`;

test('the command: a night is reported once, however often its report runs; another attempt is another report', needsJq, (t) => {
  const g = github(t, { jobs: [...others, check, passed(2)], nights: runs('failure', 'success') });
  let r = g.go(); assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(g.state().issues.map((i) => [i.title, i.labels[0].name]), [[FAILED, 'nightly-webkit: failed']]);
  assert.ok(g.state().asked.includes('actions/runs/50/attempts/1/jobs?per_page=100'), 'the attempt that ended, not the latest');
  r = g.go(); assert.match(r.stdout, /already reported/); assert.equal(g.state().issues.length, 1); assert.deepEqual(g.state().comments, {});
  assert.equal(g.go({ RUN_ATTEMPT: '2' }).status, 0); assert.equal(g.go({ RUN_ATTEMPT: '2' }).status, 0);
  assert.equal(g.state().issues.length, 1); assert.equal(g.state().comments[1000].length, 1, 'one comment for the second attempt');
  /* closed since: the same attempt is still known, and a new one opens another issue */
  g.set({ issues: g.state().issues.map((i) => ({ ...i, state: 'closed' })) });
  assert.match(g.go().stdout, /already reported/); assert.match(g.go({ RUN_ATTEMPT: '2' }).stdout, /already reported/);
  assert.equal(g.go({ RUN_ATTEMPT: '3' }).status, 0); assert.equal(g.state().issues.length, 2);
});

test('the command: the open issue is found by its label under any title, by its exact title when it has none, and past the first page', needsJq, (t) => {
  const many = Array.from({ length: 130 }, (_, i) => ({ number: i + 1, title: `Docs: ${FAILED}`, body: null, labels: [] }));
  const g = github(t, { jobs: [check], nights: runs('failure', 'failure', 'failure', 'success'), issues: [...many, { number: 700, title: FAILED, labels: [], pull_request: {} }, { number: 724, title: FAILED, body: 'from before the labels', labels: [] }] });
  let r = g.go(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /::error title=Stop the line::3/);
  let i = g.state().issues.find((x) => x.number === 724);
  assert.equal(i.title, `Stop the line: ${FAILED}`); assert.deepEqual(i.labels, [{ name: 'nightly-webkit: failed' }]); assert.equal(g.state().comments[724].length, 1); assert.equal(g.state().issues.length, 132);
  /* renamed by hand: still found */
  g.set({ issues: g.state().issues.map((x) => (x.number === 724 ? { ...x, title: 'WebKit is red' } : x)) });
  r = g.go({ RUN_ATTEMPT: '2' }); assert.equal(r.status, 0, r.stderr); assert.equal(g.state().comments[724].length, 2); assert.equal(g.state().issues.length, 132);
  /* the other kind of night has an issue of its own */
  g.set({ jobs: [noRunner] }); assert.equal(g.go({ RUN_ATTEMPT: '3', RUN_CONCLUSION: 'cancelled' }).status, 0);
  assert.equal(g.state().issues.at(-1).title, `Stop the line: ${UNFINISHED}`);
});

test('the command: a night that ended green is reported when a shard is missing or cancelled, and not when it passed or had nothing to run', needsJq, (t) => {
  for (const jobs of [[...others, ...green], idle]) { const g = github(t, { jobs, nights: runs('success') }), r = g.go({ RUN_CONCLUSION: 'success' }); assert.equal(r.status, 0, r.stderr); assert.deepEqual(g.state().issues, [], r.stdout); }
  for (const jobs of [[...others, ...green.slice(0, 3)], [...others, noRunner, passed(1), passed(3), passed(4)], others]) {
    /* and the night before it, green with a shard missing as well, does not end the count */
    const g = github(t, { jobs, nights: runs('success', 'success', 'failure', 'success'), history: { 49: green.slice(1) } }), r = g.go({ RUN_CONCLUSION: 'success' });
    assert.equal(r.status, 0, r.stderr); assert.deepEqual(g.state().issues.map((i) => i.title), [`Stop the line: ${UNFINISHED}`]);
  }
  const g = github(t, { jobs: green, nights: [] }), r = g.go({ RUN_CONCLUSION: 'success', FAIL: '/jobs' }); assert.equal(r.status, 1); assert.match(r.stdout, /not checked/); assert.deepEqual(g.state().issues, []);
});

test('the command: a marker counts only from the workflow\'s own account', needsJq, (t) => {
  const mark = marker(50, 1), label = [{ name: 'nightly-webkit: failed' }], me = { id: 7 };
  const g = github(t, { jobs: [check], nights: runs('failure', 'success'), issues: [{ number: 5, title: FAILED, body: 'x', labels: label }, { number: 6, title: FAILED, body: mark, labels: [], user: me, state: 'closed' }], comments: { 5: [{ body: `quoting ${mark}`, user: me }] } });
  const r = g.go(); assert.equal(r.status, 0, r.stderr); assert.equal(g.state().comments[5].length, 2, r.stdout);
  assert.match(g.go().stdout, /already reported/);
});

test('the command: the axe scan\'s open issue from before is found by the title it had', needsJq, (t) => {
  const axe = NIGHTS['nightly-axe.yml'];
  const g = github(t, { jobs: [others[0], { name: axe.job, conclusion: 'failure', steps: steps('success', 'success', 'failure') }], nights: runs('failure', 'success'), history: { 49: [{ name: axe.job, conclusion: 'success', steps: steps('success', 'success', 'success') }] }, issues: [{ number: 3, title: 'Nightly axe: reference pages failed', labels: [] }] });
  const r = g.go({ RUN_PATH: '.github/workflows/nightly-axe.yml' }); assert.equal(r.status, 0, r.stderr);
  assert.equal(g.state().issues.length, 1); assert.equal(g.state().issues[0].title, `${axe.title} failed`); assert.equal(g.state().comments[3].length, 1);
});

test('the command: an older night run again, once a later one has passed, opens nothing, and the title follows the nights since', needsJq, (t) => {
  const g = github(t, { jobs: [check], nights: [{ databaseId: 60, headSha: 'l', attempt: 1, conclusion: 'success' }, ...runs('failure', 'failure', 'failure')] });
  const r = g.go({ RUN_ATTEMPT: '2' }); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /nothing to report/); assert.doesNotMatch(r.stdout, /Stop the line/); assert.deepEqual(g.state().issues, []);
  g.set({ issues: [{ number: 9, title: `Stop the line: ${FAILED}`, labels: [{ name: 'nightly-webkit: failed' }] }] });
  assert.equal(g.go({ RUN_ATTEMPT: '2' }).status, 0); assert.equal(g.state().issues[0].title, FAILED); assert.match(g.state().comments[9][0], /a later night, has passed/);
});

test('the command: jobs that cannot be read are said; issues that cannot be read stop it, with nothing posted', needsJq, (t) => {
  const g = github(t, { jobs: [check], nights: runs('failure', 'success') });
  const r = g.go({ FAIL: 'issues' }); assert.equal(r.status, 1); assert.deepEqual(g.state().issues, []);
  assert.equal(g.go({ RUN_PATH: '.github/workflows/ci.yml' }).status, 1);
  assert.equal(g.go({ FAIL: '/jobs' }).status, 0); assert.match(g.state().issues[0].body, /jobs could not be read; the run ended with: failure/);
});

/* the third review's cases (#817) */
test('the command: one shard run again and passing makes the night pass, by the list of that attempt, where GitHub has the shards carried over too', needsJq, (t) => {
  /* as run 51847226861 has them: the carried-over jobs are in the second attempt's list, with nothing that marks them */
  const g = github(t, { attempts: { 1: [...others, noRunner, ...green.filter((_, i) => i !== 1)], 2: [passed(3), passed(4), passed(1), passed(2), ...others] }, nights: runs('success', 'success') });
  const r = g.go({ RUN_ATTEMPT: '2', RUN_CONCLUSION: 'success' }); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /every job passed/); assert.deepEqual(g.state().issues, []);
});

test('the command and the planner: a night run again whole, green with a shard absent, is no pass, whatever that shard did in an earlier attempt', needsJq, (t) => {
  const attempts = { 1: [...others, check, passed(2), passed(3), passed(4)], 2: [...others, ...green.slice(0, 3)] };
  const g = github(t, { attempts, nights: runs('success', 'success').map((r, i) => (i ? r : { ...r, attempt: 2 })) });
  const r = g.go({ RUN_ATTEMPT: '2', RUN_CONCLUSION: 'success' }); assert.equal(r.status, 0, r.stderr); assert.equal(g.state().issues[0]?.title, UNFINISHED, r.stdout); assert.match(g.state().issues[0].body, /4\/4: not in the run/);
  assert.equal(g.plan('nightly.yml', { GITHUB_RUN_ID: '51', GITHUB_SHA: 'sha50' }), 'run=1');
});

test('nights from before the skip was recorded: one that skipped its suites is passed over, one that does not say what it did is unknown', needsJq, (t) => {
  const old = [plan(), idle[1]], hollow = [plan(), ...green.map((j) => ({ ...j, steps: steps('success', 'success') }))];
  assert.equal(outcome(old, night).state, 'unchanged'); assert.equal(outcome(hollow, night).state, 'unknown'); assert.equal(outcome([plan()], night).state, 'unknown');
  assert.equal(outcome([plan(), ...green.slice(1)], night).state, 'not', 'a shard missing is known, then too');
  const g = github(t, { jobs: [...others, check, passed(2), passed(3), passed(4)], nights: runs('failure', 'success', 'success', 'success', 'success'), history: { 49: old, 48: old, 47: hollow } });
  assert.equal(g.go().status, 0); assert.equal(g.state().issues[0].title, FAILED); assert.match(g.state().issues[0].body, /without a pass: 1 [^]*do not say what they did: 1 night[^]*compare\/sha46/);
});

test('the planners: a lookup that fails runs the suites, even if it has printed the commit', (t) => {
  const g = github(t, {}); g.fail('node', 'echo same; exit 1');
  for (const file of Object.keys(NIGHTS)) assert.equal(g.plan(file), 'run=1', file);
  g.fail('node', 'echo same'); assert.equal(g.plan('nightly.yml'), 'run=', 'and one that does not fail is taken at its word');
});

test('the command: the title of both kinds\' open issues follows the streak, for a night already reported too', needsJq, (t) => {
  const issues = (stop) => [['failed', FAILED], ['unfinished', UNFINISHED]].map(([k, title], i) => ({ number: 8 + i, title: stop ? `Stop the line: ${title}` : title, body: 'x', labels: [{ name: `nightly-webkit: ${k}` }] }));
  const at = (stop, nights, comments) => { const g = github(t, { jobs: [...others, check, passed(2), passed(3), passed(4)], nights, issues: issues(stop), comments }), r = g.go(); assert.equal(r.status, 0, r.stderr); return [r.stdout, g.state()]; };
  const titles = (s) => s.issues.map((i) => i.title), two = runs('failure', 'failure', 'success'), three = runs('failure', 'failure', 'failure', 'success');
  assert.deepEqual(titles(at(true, two)[1]), [FAILED, UNFINISHED]); assert.deepEqual(titles(at(false, three)[1]), [`Stop the line: ${FAILED}`, `Stop the line: ${UNFINISHED}`]);
  const [out, s] = at(true, two, { 8: [marker(50, 1)] }); assert.match(out, /already reported/); assert.deepEqual(titles(s), [FAILED, UNFINISHED]); assert.equal(s.comments[8].length, 1);
});

test('the command: an older night failing again after the third night\'s report leaves the line stopped', needsJq, (t) => {
  const nights = [{ databaseId: 52, headSha: 'c', attempt: 1, conclusion: 'failure' }, { databaseId: 51, headSha: 'b', attempt: 1, conclusion: 'failure' }, ...runs('failure', 'success')];
  const g = github(t, { jobs: [...others, check, passed(2), passed(3), passed(4)], nights, issues: [{ number: 9, title: `Stop the line: ${FAILED}`, labels: [{ name: 'nightly-webkit: failed' }] }] });
  const r = g.go({ RUN_ATTEMPT: '2' }); assert.equal(r.status, 0, r.stderr);
  assert.equal(g.state().issues[0].title, `Stop the line: ${FAILED}`); assert.match(g.state().comments[9][0], /^\*\*Stop the line: 3 [^]*runs\/50\/attempts\/2/);
});

test('the command: an attempt reported without its jobs is not reported again under the other kind once they can be read', needsJq, (t) => {
  const g = github(t, { jobs: [...others, build, passed(1), passed(2), passed(3)], nights: runs('failure', 'success') });
  assert.equal(g.go({ FAIL: '/jobs' }).status, 0); assert.deepEqual(g.state().issues.map((i) => i.title), [FAILED]);
  const r = g.go(); assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /already reported/); assert.equal(g.state().issues.length, 1);
});

test('the command: a night before whose jobs cannot be read does not end the count', needsJq, (t) => {
  const g = github(t, { jobs: [...others, check, passed(2), passed(3), passed(4)], nights: runs('failure', 'success', 'failure', 'failure', 'success') });
  /* and with no night read at all, the title stays as it is */
  const kept = github(t, { jobs: [...others, check], nights: null, issues: [{ number: 9, title: `Stop the line: ${FAILED}`, labels: [{ name: 'nightly-webkit: failed' }] }] });
  assert.equal(kept.go().status, 0); assert.equal(kept.state().issues[0].title, `Stop the line: ${FAILED}`); assert.match(kept.state().comments[9][0], /could not be read, so they are not counted/);
  const r = g.go({ FAIL: 'actions/runs/49/' }); assert.equal(r.status, 0, r.stderr); assert.equal(g.state().issues[0].title, `Stop the line: ${FAILED}`);
});

test('the planners: a commit is passed over only when a night on it truly passed, not for a green run with a shard missing or for a skip', needsJq, (t) => {
  for (const file of Object.keys(NIGHTS)) {
    const { jobs: names, plan } = NIGHTS[file], jobs = [{ ...others[0], name: plan }, ...names.map((name) => ({ ...passed(1), name }))];
    const skip = [{ ...idle[0], name: plan }, { name: `${NIGHTS[file].job}`, conclusion: 'skipped', steps: [] }];
    const nights = [50, 49, 48].map((databaseId) => ({ databaseId, headSha: 'same', conclusion: databaseId === 50 ? '' : 'success', attempt: 1 }));
    const of = (history, more) => github(t, { nights, history }).plan(file, more);
    assert.equal(of({ 49: jobs, 48: jobs }), 'run=', 'passed'); assert.equal(of({ 49: skip, 48: jobs }), 'run=', 'passed, then passed over');
    assert.equal(of({ 49: jobs, 48: jobs }, { GITHUB_SHA: 'moved' }), 'run=1', 'main moved'); assert.equal(of({ 49: jobs, 48: jobs }, { EVENT: 'workflow_dispatch' }), 'run=1', 'by hand');
    assert.equal(of({ 49: skip, 48: jobs.slice(0, -1) }), 'run=1', 'a green run with a job missing, and the skip after it');
    assert.equal(of({ 49: skip, 48: [jobs[0], ...jobs.slice(1).map((j) => ({ ...j, steps: steps('success', 'success', 'skipped') }))] }), 'run=1', 'green, with the suites\' step not run');
    assert.equal(of({ 49: jobs, 48: jobs }, { FAIL: '/jobs' }), 'run=1', 'jobs that cannot be read');
    assert.equal(of({ 49: jobs, 48: jobs }, { GITHUB_RUN_ID: '48' }), 'run=1', 'an older night run again does not go by a later one');
  }
});

test('the command: a night run again that passes takes "Stop the line" off both titles when fewer than three are left, and posts nothing', needsJq, (t) => {
  const failure = (...ids) => ids.map((id) => ({ databaseId: id, headSha: `sha${id}`, attempt: 1, conclusion: 'failure' }));
  const off = [FAILED, UNFINISHED], on = off.map((x) => `Stop the line: ${x}`);
  const at = (from, nights, more = {}) => {
    const issues = from.map((title, i) => ({ number: 8 + i, title, body: 'x', labels: [{ name: `nightly-webkit: ${i ? 'unfinished' : 'failed'}` }] }));
    const g = github(t, { jobs: [...others, ...green], nights, issues }), r = g.go({ RUN_ATTEMPT: '2', RUN_CONCLUSION: 'success', ...more });
    assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /every job passed/); assert.deepEqual(g.state().comments, {}); assert.equal(g.state().issues.length, 2);
    assert.equal(g.state().asked.filter((x) => x.startsWith('actions/runs/50/')).length, 1, 'its jobs are read once, and taken at that');
    return g.state().issues.map((i) => i.title);
  };
  const again = { databaseId: 50, headSha: 'sha50', attempt: 2, conclusion: 'success' };
  assert.deepEqual(at(on, [again, ...failure(49, 48)]), off, 'the latest of the three');
  assert.deepEqual(at(on, [...failure(52, 51), again]), off, 'the first of the three: two are left');
  assert.deepEqual(at(on, [...failure(52, 51), { ...again, attempt: 1, conclusion: 'failure' }]), off, 'the list still has the attempt before');
  assert.deepEqual(at(off, [...failure(53, 52, 51), again]), on, 'three later nights are left');
  assert.deepEqual(at(off, [...failure(52, 51), { ...again, attempt: 3, conclusion: 'failure' }]), on, 'a later attempt of it has failed since');
  assert.deepEqual(at(on, null), on, 'the nights not read'); assert.deepEqual(at(on, failure(49)), on, 'a list from before this run');
  assert.deepEqual(at(on, [again], { FAIL: 'issues' }), on, 'the issues not read: said, and no failure of a good night');
});
