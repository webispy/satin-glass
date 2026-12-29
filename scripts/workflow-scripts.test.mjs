// scripts/workflow-scripts.mjs (#428): it reads the steps' `run:` as the runner decodes them, and only the steps; a
// script bash cannot parse (the apostrophe in `node -e '…'` that stopped the first publish of 0.9.0) fails, as do
// the cases a word cannot stand in for an expression and bash's warnings.
// Also here, since they are cut from the workflows the same way: the publish gates' reading of the Nightly runs, and
// the nightly workflows' report of a night that did not pass.
// usage: node --test scripts/workflow-scripts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { runSteps, parseError, unpinned } from './workflow-scripts.mjs';

const wf = `jobs:
  a:
    outputs:
      run: \${{ steps.x.outputs.run }}
    steps:
      - run: pnpm test   # a comment
      - name: quoted
        run: 'echo ''hi'''
      - "run": "echo \\"x\\""
      # run: not a step
      - name: block
        run: |
          if [ -n "\${{ github.ref }}" ]; then

            echo yes
          fi
      - uses: some/action@v1
        with:
          run: not a script
      - {name: flow, run: "echo flow"}
      - run: echo one
          two
  b:
    steps:
      - run: >-
          echo folded
          and more
      - run: |2-
            echo indented
      - &shared
        run: echo shared
      - *shared
  c: &job
    steps:
      - run: &script echo aliased
      - run: *script
  d: *job
`;

test('each form of run: is read as the runner decodes it, aliases followed, with its line; only the steps', () => {
  assert.deepEqual(runSteps(wf), [
    { line: 6, script: 'pnpm test' },
    { line: 8, script: "echo 'hi'" },
    { line: 9, script: 'echo "x"' },
    { line: 12, script: 'if [ -n "${{ github.ref }}" ]; then\n\n  echo yes\nfi\n' },
    { line: 20, script: 'echo flow' },
    { line: 21, script: 'echo one two' },
    { line: 25, script: 'echo folded and more' },
    { line: 28, script: '  echo indented' },
    { line: 31, script: 'echo shared' },
    { line: 32, script: 'echo shared' },
    { line: 35, script: 'echo aliased' },
    { line: 36, script: 'echo aliased' },
    { line: 35, script: 'echo aliased' },
    { line: 36, script: 'echo aliased' },
  ]);
});

test('text that is not YAML, or a run: that is not a string, is reported', () => {
  assert.match(runSteps('jobs: [a\n')[0].error, /not YAML/);
  assert.match(runSteps('jobs:\n  a:\n    steps:\n      - run: [1]\n')[0].error, /not a string/);
});

test('scripts that parse pass, expressions included; the 0.9.0 apostrophe fails', () => {
  for (const s of runSteps(wf)) assert.equal(parseError(s.script), '', s.script);
  /* the whole expression is replaced, a `}}` in its string included (unquoted, so a remnant would not parse) */
  assert.equal(parseError(`echo \${{ format('{0}}}', 'a') }} && echo ok`), '');
  assert.notEqual(parseError(`node -e '\n  // keep this version's caret range\n  console.log(1)\n'\n`), '');
});

test('a plain scalar continued on the next line is checked whole: "echo ok &&" fails', () => {
  const [s] = runSteps('jobs:\n  a:\n    steps:\n      - run: echo ok\n          &&\n');
  assert.equal(s.script, 'echo ok &&');
  assert.notEqual(parseError(s.script), '');
});

test('an action named by a tag or a branch is reported with its line; a commit SHA and a local action pass', () => {
  const sha = 'a'.repeat(40), digest = 'b'.repeat(64);
  const text = `jobs:
  a:
    steps:
      - uses: actions/checkout@${sha} # v7.0.1
      - uses: actions/checkout@v7
      - name: named
        uses: owner/repo/path@main
      - uses: ./.github/actions/local
      - uses: owner/repo@${sha.slice(1)}
      - run: 'echo "uses: not/a-step@v1"'
        with:
          uses: not/an-action@v1
      - uses: docker://alpine@${sha}
      - uses: docker://ghcr.io/owner/image@sha256:${digest}
      - parallel:
          - uses: owner/grouped@v3
          - uses: owner/grouped@${sha}
  b:
    uses: owner/repo/.github/workflows/w.yml@v2
  c:
    uses: owner/repo/.github/workflows/w.yml@${sha}
  d:
    uses: ./.github/workflows/own.yml
  e: &called
    uses: owner/repo/.github/workflows/w.yml@v9
  f: *called
`;
  assert.deepEqual(unpinned(text), [
    { line: 5, uses: 'actions/checkout@v7' }, { line: 7, uses: 'owner/repo/path@main' }, { line: 9, uses: `owner/repo@${sha.slice(1)}` },
    { line: 13, uses: `docker://alpine@${sha}` }, { line: 16, uses: 'owner/grouped@v3' },
    { line: 19, uses: 'owner/repo/.github/workflows/w.yml@v2' },
    { line: 25, uses: 'owner/repo/.github/workflows/w.yml@v9' }, { line: 26, uses: 'owner/repo/.github/workflows/w.yml@v9' },
  ]);
  assert.deepEqual(unpinned('jobs:\n  a:\n    steps:\n      - uses: [a, b]\n'), [{ line: 4, uses: '' }]);
});

test('the command fails on an action named by a tag, with the file and the line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pins-'));
  try {
    writeFileSync(join(dir, 'w.yml'), 'jobs:\n  a:\n    steps:\n      - run: echo ok\n      - uses: actions/checkout@v7\n');
    const bad = spawnSync(process.execPath, ['scripts/workflow-scripts.mjs', dir], { encoding: 'utf8' });
    assert.equal(bad.status, 1, bad.stderr); assert.ok(bad.stdout.includes(`FAIL ${dir}/w.yml:5: uses: actions/checkout@v7`), bad.stdout);
    assert.match(bad.stdout, /all parse as bash/); assert.match(bad.stdout, /1 not named by a commit SHA/);
    writeFileSync(join(dir, 'w.yml'), `jobs:\n  a:\n    steps:\n      - uses: actions/checkout@${'a'.repeat(40)}\n`);
    assert.equal(spawnSync(process.execPath, ['scripts/workflow-scripts.mjs', dir], { encoding: 'utf8' }).status, 0);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('an expression is a word: a whole condition parses; as a heredoc delimiter it fails', () => {
  assert.equal(parseError('if ${{ inputs.dry_run }}; then echo dry; fi'), '');
  assert.match(parseError('cat <<${{ inputs.end }}\nx\nEND\n'), /heredoc/);
  assert.match(parseError('cat <<EOF-${{ inputs.end }}\nx\nEOF-EXPR\n'), /heredoc/);
  /* a here-string is not a heredoc */
  assert.equal(parseError('cat <<< "${{ inputs.value }}"'), '');
});

/* bash 4 and later warn of a heredoc never closed (the runners' bash 5); macOS's bash 3.2 does not */
const bashMajor = +(spawnSync('bash', ['-c', 'echo $BASH_VERSINFO'], { encoding: 'utf8' }).stdout.trim() || 0);
test('a heredoc never closed: a warning, which fails the check', { skip: bashMajor < 4 && `bash ${bashMajor} does not warn` }, () => {
  assert.match(parseError('cat <<EOF\nnever closed\n'), /here-document|warning/);
});

/* The publish gates read the Nightly runs of a commit (publish-nightly.yml and publish-release.yml, `webkit()`): here
   each workflow's own function, with the step's own `api` wrapper and the paths it builds, runs against made-up
   answers of the GitHub API. The stand-in is `gh` itself, on PATH: it answers only the two addresses the gate should
   ask for (anything else fails, as would the API), page by page as `--paginate` does, through the step's jq filter.
   A night on an unchanged main runs no WebKit shard, and GitHub lists that matrix job once, skipped, under its name
   as written (the shard's expression not filled in): read as a failed run, it kept a release from being published. */
const hasJq = spawnSync('jq', ['--version']).status === 0;
/* without jq the filters cannot run: said and skipped on a developer's machine, a failure in CI */
const needsJq = { skip: !hasJq && !process.env.CI && 'no jq on this machine to apply the workflows\' filters with: not run here (CI runs them)' };
const workflow = (name) => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf8');
const AS_WRITTEN = /^ {4}name: (WebKit on macOS \$\{\{ matrix\.shard \}\}\/4)$/m.exec(workflow('nightly.yml'))?.[1];
const shards = (conclusions, name = (i) => `WebKit on macOS ${i + 1}/4`) => conclusions.map((conclusion, i) => ({ name: name(i), conclusion }));
const NIGHT = { passed: shards(['success', 'success', 'success', 'success']),
  unchanged: [{ name: AS_WRITTEN, conclusion: 'skipped' }],
  fourSkipped: shards(['skipped', 'skipped', 'skipped', 'skipped']),
  oneFailed: shards(['success', 'failure', 'success', 'success']),
  threeShards: shards(['success', 'success', 'success']),
  /* four jobs that pass, one of them not a shard */
  threeAndAnother: [...shards(['success', 'success', 'success']), { name: 'WebKit on macOS setup', conclusion: 'success' }],
  oneShardSkipped: shards(['skipped']),
  shardTwice: shards(['success', 'success', 'success', 'success'], (i) => `WebKit on macOS ${Math.min(i + 1, 3)}/4`),
  writtenButRan: [{ name: AS_WRITTEN, conclusion: 'success' }],
  noWebKit: [] };
const OTHERS = [{ name: 'Has main changed since the last night that passed?', conclusion: 'success' }, { name: 'Report a failed night', conclusion: 'skipped' }];
const bin = mkdtempSync(join(tmpdir(), 'sg-workflow-gh-'));
test.after(() => rmSync(bin, { recursive: true, force: true }));
writeFileSync(join(bin, 'gh'), `#!/bin/bash
# gh api --paginate <path> --jq <filter>, for the two reads of the gate; $LIST is the pages of the runs list, $JOBS
# the jobs by run
if [ "$1" != api ] || [ "$2" != --paginate ] || [ "$4" != --jq ] || [ $# != 5 ]; then echo "gh (stand-in): not a call the gate makes: $*" >&2; exit 2; fi
case "$3" in
  "repos/o/r/actions/workflows/nightly.yml/runs?head_sha=abc&per_page=100")
    [ -z "$FAIL_RUNS" ] || { echo "HTTP 502" >&2; exit 1; }
    printf '%s' "$LIST" | jq -c '.[]' | while read -r page; do printf '%s' "$page" | jq -r "$5" || exit 1; done ;;
  repos/o/r/actions/runs/*/jobs\\?per_page=50)
    [ -z "$FAIL_JOBS" ] || { echo "HTTP 502" >&2; exit 1; }
    id="\${3#repos/o/r/actions/runs/}"; printf '%s' "$JOBS" | jq -c --arg id "\${id%%/*}" '.[$id]' | jq -r "$5" ;;
  *) echo "gh (stand-in): HTTP 404 for $3" >&2; exit 1 ;;
esac
`);
chmodSync(join(bin, 'gh'), 0o755);
/* `pages` of runs, newest first: [jobs of NIGHT, the run's status, its conclusion] each. The answer is what the gate
   prints, or `stopped` when the step ends with an error */
function webkitVerdict(name, pages, env = {}) {
  const step = runSteps(workflow(name)).find((s) => /^\s*webkit\(\) \{$/m.test(s.script ?? ''));
  assert.ok(step, `${name}: a step that defines webkit()`);
  const lines = step.script.split('\n'), from = lines.findIndex((l) => /^\s*webkit\(\) \{$/.test(l));
  const indent = /^\s*/.exec(lines[from])[0], to = lines.findIndex((l, i) => i > from && l === `${indent}}`);
  assert.ok(to > from, `${name}: webkit() ends`);
  /* the step's own wrapper around `gh api`, and the line that builds the paths it asks for */
  const api = lines.filter((l) => /^\s*api\(\) \{.*\}$/.test(l)), paths = lines.filter((l) => /\b(runs|repo)="repos\/\$GITHUB_REPOSITORY/.test(l));
  assert.equal(api.length, 1, `${name}: api()`); assert.equal(paths.length, 1, `${name}: the paths`);
  let id = 100;
  const runs = pages.map((page) => page.map(([night, status, conclusion]) => ({ id: id++, night, status, conclusion })));
  const LIST = JSON.stringify(runs.map((page) => ({ workflow_runs: page.map(({ night, ...run }) => run) })));
  const JOBS = JSON.stringify(Object.fromEntries(runs.flat().map((r) => [r.id, { jobs: [...OTHERS, ...NIGHT[r.night]] }])));
  /* as the runner starts a step: bash -e -o pipefail */
  const r = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', `${api[0]}\n${paths[0]}\n${lines.slice(from, to + 1).join('\n')}\nwk="$(webkit)"\necho "verdict=$wk"`], { encoding: 'utf8',
    env: { ...process.env, PATH: `${bin}:${process.env.PATH}`, LIST, JOBS, SHA: 'abc', VERSION: '0.0.0', MANUAL: 'false', GITHUB_REPOSITORY: 'o/r', ...env } });
  const verdict = /^verdict=(.*)$/m.exec(r.stdout)?.[1];
  if (r.status === 0) assert.ok(verdict, `${name}: ${r.stderr}`); else assert.equal(verdict, undefined, `${name}: a step that failed went on`);
  return r.status === 0 ? verdict : `stopped: ${r.stderr.trim().split('\n').at(-1)}`;
}
const done = (night, conclusion = 'success') => [night, 'completed', conclusion];

test('the gates know the skipped WebKit job by the name nightly.yml gives it, and its four shards', () => {
  assert.ok(AS_WRITTEN, 'nightly.yml names the job "WebKit on macOS ${{ matrix.shard }}/4"');
  assert.match(workflow('nightly.yml'), /^ {8}shard: \[1, 2, 3, 4\]$/m);
  assert.ok(hasJq || !process.env.CI, 'CI has jq: without it the gates\' tests below do not run');
});
for (const name of ['publish-nightly.yml', 'publish-release.yml']) {
  test(`${name}: a night on an unchanged main says nothing, and the run before it decides`, needsJq, () => {
    assert.equal(webkitVerdict(name, [[done('passed')]]), 'ok');
    assert.equal(webkitVerdict(name, [[done('unchanged'), done('unchanged'), done('passed')]]), 'ok');
    assert.equal(webkitVerdict(name, [[done('unchanged')]]), 'none');
    assert.equal(webkitVerdict(name, [[done('fourSkipped'), done('passed')]]), 'ok');
    assert.equal(webkitVerdict(name, [[]]), 'none');
    /* a pass on the second page of runs, after a page of unchanged nights */
    assert.equal(webkitVerdict(name, [[done('unchanged'), done('unchanged')], [done('unchanged'), done('passed')]]), 'ok');
    assert.equal(webkitVerdict(name, [[done('unchanged')], [done('oneFailed', 'failure'), done('passed')]]), 'failed');
  });
  test(`${name}: a failed run blocks, and so does a passed one without each of its four shards passed`, needsJq, () => {
    assert.equal(webkitVerdict(name, [[done('unchanged'), done('oneFailed', 'failure'), done('passed')]]), 'failed');
    assert.equal(webkitVerdict(name, [[done('passed', 'cancelled')]]), 'failed');
    for (const night of ['oneFailed', 'threeShards', 'threeAndAnother', 'oneShardSkipped', 'shardTwice', 'writtenButRan', 'noWebKit'])
      assert.equal(webkitVerdict(name, [[done(night), done('passed')]]), 'failed', night);
  });
  test(`${name}: an API call that fails stops the step; it does not read as "no run"`, needsJq, () => {
    assert.match(webkitVerdict(name, [[done('passed')]], { FAIL_RUNS: '1' }), /^stopped: ::error::GitHub API failed: repos\/o\/r\/actions\/workflows\/nightly\.yml\/runs/);
    assert.match(webkitVerdict(name, [[done('passed')]], { FAIL_JOBS: '1' }), /^stopped: ::error::GitHub API failed: repos\/o\/r\/actions\/runs\/100\/jobs/);
    /* the stand-in answers the commit's runs only */
    assert.match(webkitVerdict(name, [[done('passed')]], { SHA: 'other' }), /^stopped: /);
  });
}
test('a Nightly run in progress: waited for after a night, passed over by hand and for a release', needsJq, () => {
  const running = ['passed', 'in_progress', ''], passed = done('passed'), failed = done('oneFailed', 'failure');
  assert.equal(webkitVerdict('publish-nightly.yml', [[running, passed]]), 'pending');
  assert.equal(webkitVerdict('publish-nightly.yml', [[running, failed]], { MANUAL: 'true' }), 'failed');
  assert.equal(webkitVerdict('publish-nightly.yml', [[running]], { MANUAL: 'true' }), 'none');
  assert.equal(webkitVerdict('publish-release.yml', [[running, passed]]), 'ok');
  assert.equal(webkitVerdict('publish-release.yml', [[running, failed]]), 'failed');
});

/* The nightly workflows open an issue from a job of the same run (nightly.yml and nightly-axe.yml, `report`). It ran on
   failure(), which does not count a job cancelled at its timeout-minutes: a night that hung told no one. GitHub
   alone decides a job's `if`; here the condition is read as it is written, for the few names it uses, and the
   step's script runs against a stand-in `gh` that keeps what it is asked to post. */
const reportJob = (name) => parse(workflow(name)).jobs.report;
function reports(name, event, results) {
  const condition = reportJob(name).if;
  /* always(), github.event_name and needs.<job>.result, compared and joined: the expression then reads as
     JavaScript once a job's name with a hyphen is put in brackets */
  assert.match(condition, /^always\(\) && [\w\s.()'!=&|-]+$/, `${name}: a condition this test can read`);
  assert.doesNotMatch(condition.slice(8), /\w\(/, `${name}: no other function`);
  const needs = Object.fromEntries(Object.entries(results).map(([job, result]) => [job, { result }]));
  return new Function('always', 'github', 'needs', `return (${condition.replace(/needs\.([\w-]+)/g, "needs['$1']")});`)(() => true, { event_name: event }, needs);
}
for (const [name, job, subject] of [['nightly.yml', 'webkit-macos', 'WebKit on macOS'], ['nightly-axe.yml', 'axe', 'The axe scan of every reference page']]) {
  test(`${name}: a scheduled night that fails, is cancelled or cannot be planned is reported; a passed or unchanged one is not`, () => {
    assert.deepEqual(reportJob(name).needs, ['plan', job]);
    const night = (plan, ended, event = 'schedule') => reports(name, event, { plan, [job]: ended });
    assert.equal(night('success', 'failure'), true);
    assert.equal(night('success', 'cancelled'), true, 'a job out of its time');
    assert.equal(night('failure', 'skipped'), true);
    assert.equal(night('cancelled', 'skipped'), true);
    assert.equal(night('success', 'success'), false);
    assert.equal(night('success', 'skipped'), false, 'main unchanged');
    for (const ended of ['failure', 'cancelled']) assert.equal(night('success', ended, 'workflow_dispatch'), false, 'a run by hand');
  });
  test(`${name}: the issue says how the night ended, under the title the next night finds it by`, () => {
    const dir = mkdtempSync(join(tmpdir(), 'sg-workflow-report-'));
    try {
      /* `gh issue list` answers the open issue's number ($OPEN, or nothing); what is posted is kept */
      writeFileSync(join(dir, 'gh'), '#!/bin/bash\nif [ "$1 $2" = "issue list" ]; then echo "$OPEN"; else printf \'%s\\n\' "$@" > "$POSTED"; fi\n');
      chmodSync(join(dir, 'gh'), 0o755);
      const script = reportJob(name).steps[0].run;
      const post = (PLAN, ENDED, OPEN = '') => {
        const r = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8',
          env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, POSTED: join(dir, 'posted'), OPEN, PLAN, ENDED, SINCE: 'aaa', GITHUB_SHA: 'bbb', GITHUB_RUN_ID: '7', GITHUB_REPOSITORY: 'o/r', GITHUB_SERVER_URL: 'https://github.com' } });
        assert.equal(r.status, 0, r.stderr);
        return readFileSync(join(dir, 'posted'), 'utf8');
      };
      const title = /^\s*title="(Nightly [^"$]+)"$/m.exec(script)?.[1];
      assert.ok(title, 'a fixed title');
      assert.match(post('success', 'failure'), new RegExp(`^issue\ncreate\n-R\no/r\n--title\n${title}\n--body\n${subject} failed on main at bbb: https://github\\.com/o/r/actions/runs/7\n\nCommits since the last night that passed: https://github\\.com/o/r/compare/aaa\\.\\.\\.bbb\n`));
      assert.match(post('success', 'cancelled'), new RegExp(`\n${subject} did not finish \\(cancelled: no runner came, out of time, or stopped\\) on main at bbb: `));
      assert.match(post('failure', 'skipped'), new RegExp(`\n${subject} did not run \\(the plan job: failure\\) on main at bbb: `));
      /* an issue still open: a comment on it */
      assert.match(post('success', 'cancelled', '41'), new RegExp(`^issue\ncomment\n41\n-R\no/r\n--body\n${subject} did not finish `));
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

/* a script run as a command (through a link too) and imported (from stdin, where there is no file) */
test('the scripts\' main guards: a link runs the command, an import from stdin does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-'));
  let linked;
  try {
    symlinkSync(join(process.cwd(), 'scripts/workflow-scripts.mjs'), join(dir, 'ws.mjs'));
    linked = spawnSync(process.execPath, [join(dir, 'ws.mjs')], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(linked.status, 0, linked.stderr); assert.match(linked.stdout, /all parse as bash/);
  for (const f of ['components', 'release-notes', 'workflow-scripts', 'test-changed']) {
    const r = spawnSync(process.execPath, ['--input-type=module', '-'], { input: `await import(${JSON.stringify(pathToFileURL(join(process.cwd(), `scripts/${f}.mjs`)).href)}); console.log('imported');`, encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`); assert.equal(r.stdout.trim(), 'imported', f);
  }
});
