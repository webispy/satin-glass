// scripts/workflow-scripts.mjs (#428): it reads the steps' `run:` as the runner decodes them, and only the steps; a
// script bash cannot parse (the apostrophe in `node -e '…'` that stopped the first publish of 0.9.0) fails, as do
// the cases a word cannot stand in for an expression and bash's warnings.
// Also here, since they are cut from the workflows the same way: the publish gates' reading of the Nightly runs, the
// release's comparison of what npm already has, and what starts the report of a night that did not pass.
// usage: node --test scripts/workflow-scripts.test.mjs
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parse } from 'yaml';
import { runSteps, parseError, unpinned } from './workflow-scripts.mjs';
import { NIGHTS } from './nightly-report.mjs';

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

/* A release run again meets versions already on npm (publish-release.yml, #798 R-578). The gate knows those
   that an earlier run on the commit packed by the manifests those runs kept, or by npm's provenance; the build job compares the others with its
   own pack, and the publish job's judge() keeps both kinds and stops at any other, though npm names the same commit for
   it. All are cut from the workflow and run, with a `gh` that answers with real zip files. */
const RELEASE = workflow('publish-release.yml');
function cutFrom(names) {
  const { script } = runSteps(RELEASE).find((s) => names.every((n) => new RegExp(`^\\s*${n}\\(\\) \\{`, 'm').test(s.script ?? ''))), lines = script.split('\n');
  return names.map((n) => {
    const from = lines.findIndex((l) => l.trimStart().startsWith(`${n}() {`)), indent = /^\s*/.exec(lines[from])[0];
    return /\}$/.test(lines[from]) ? lines[from] : lines.slice(from, lines.findIndex((l, i) => i > from && l === `${indent}}`) + 1).join('\n');
  }).join('\n');
}
const bash = (script, env, ...args) => spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', script, 'step', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
test('publish-release.yml: a version on npm is kept as this run or an earlier one packed it, not by its commit', () => {
  const judge = (got, EARLIER = '') => { const r = bash(`${cutFrom(['judge'])}\njudge "$@"\necho went on`, { EARLIER, SHA: 'abc' }, '@satin-glass/react@1.0.0', got, 'sha512-NEW='); return [r.status, r.stdout]; };
  assert.match(String(judge('sha512-NEW= abc')), /^0,.*with the packed contents\nwent on/);
  assert.match(String(judge('sha512-OLD= abc', '@satin-glass/core@1.0.0=sha512-X= @satin-glass/react@1.0.0=sha512-OLD= ')), /^0,::notice::.*as an earlier run on this commit packed it/);
  for (const EARLIER of ['', '@satin-glass/react@1.0.0=sha512-X= ', '@satin-glass/core@1.0.0=sha512-OLD= ', '@satin-glass/react@1.0.0=sha512-OLD=more ']) {
    const [status, out] = judge('sha512-OLD= abc', EARLIER);
    assert.equal(status, 1, EARLIER); assert.match(out, /^::error::.*other contents/); assert.doesNotMatch(out, /went on/);
  }
});
const hasZip = spawnSync('zip', ['-v']).status === 0 && spawnSync('unzip', ['-v']).status === 0;
/* bash before 4.4 (macOS) has no inherit_errexit: left out there, for the script's own checks to run */
const runnable = (script) => (spawnSync('bash', ['-c', 'shopt -s inherit_errexit']).status === 0 ? script : script.replaceAll('shopt -s inherit_errexit', ':'));
const PKGS = ['tokens', 'core', 'react', 'a2ui'];
/* the gate's whole step, against an npm and a GitHub given as data:
     npm        <package>: its integrity (without `sha512-`), or [integrity, gitHead]; none: not on npm
     runs       the workflow's runs on the commit, each a list of artifacts [name, manifest text, or null when expired; and
                how its download fails, though listed as kept: 'expired' (410, while its record still says it is kept), 'gone' (it is no longer there) or 'error']
     days       how old those runs are
     proof      <package>: how npm's provenance for it answers: 'good', 'bad' (it does not verify), 'none' (only npm's own
                attestation is there), 'odd' (an entry with nothing in it), 'withheld' (404, though the version's metadata names one),
                'other' (signed for another package), 'swapped' (another tarball comes down),
                'down' (no answer), or an HTTP status; left out: 404
     tag, rel   the tag is on the commit; the GitHub release is there
   Returns its status, its outputs, its summary and what it printed */
const tarball = (p) => `the tarball of ${p}`, digest = (p) => createHash('sha512').update(tarball(p)).digest('base64');
async function gate(t, { npm = {}, proof = {}, runs = [], days = 1, tag = false, rel = false, night = [], env = {} }) {
  const dir = mkdtempSync(join(tmpdir(), 'sg-gate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const answers = {
    'git/ref/tags/v1.0.0': tag ? { object: { type: 'commit', sha: 'abcdef0123456' } } : null,
    'releases/tags/v1.0.0': tag && rel ? { id: 5 } : null,
    'actions/workflows/publish-release.yml/runs?branch=main&event=workflow_dispatch&head_sha=abcdef0123456&per_page=100': { workflow_runs: runs.map((_, i) => ({ id: i + 1, created_at: new Date(Date.now() - days * 864e5).toISOString().replace(/\.\d+/, '') })) },
    'actions/workflows/ci.yml/runs?branch=main&event=push&head_sha=abcdef0123456&per_page=1': { workflow_runs: [{ status: 'completed', conclusion: 'success' }] },
    'actions/workflows/nightly.yml/runs?head_sha=abcdef0123456&per_page=100': { workflow_runs: night },
  };
  let id = 100;
  runs.forEach((arts, i) => { answers[`actions/runs/${i + 1}/artifacts?per_page=100`] = { artifacts: arts.map(([name, text, bad]) => {
    id++;
    if (bad) writeFileSync(join(dir, `${id}.bad`), bad);
    if (bad && bad !== 'gone') answers[`actions/artifacts/${id}`] = { expired: false };
    if (text !== null) { writeFileSync(join(dir, 'manifest.txt'), text); assert.equal(spawnSync('zip', ['-q', `${id}.zip`, 'manifest.txt'], { cwd: dir }).status, 0); }
    return { id, name, expired: text === null };
  }) }; });
  writeFileSync(join(dir, 'answers.json'), JSON.stringify(answers)); writeFileSync(join(dir, 'npm.json'), JSON.stringify(npm));
  writeFileSync(join(dir, 'gh'), `#!${process.execPath}
const { readFileSync, existsSync } = require('fs'), { execFileSync } = require('child_process'), a = process.argv.slice(2).filter((x) => x !== '--paginate');
if (a[0] === 'attestation') { require('fs').appendFileSync('${dir}/verified', JSON.stringify([...a, readFileSync(a[2], 'utf8')]) + '\\n'); const { good, of } = JSON.parse(readFileSync(a[a.indexOf('--bundle') + 1], 'utf8')), ok = good && readFileSync(a[2], 'utf8') === 'the tarball of ' + of; if (!ok) console.error('Error: verifying with issuer "sigstore.dev"'); else console.log(of === 'core' && good === 'other' ? 'pkg:npm/%40satin-glass/tokens@1.0.0' : 'pkg:npm/%40satin-glass/' + of + '@1.0.0'); process.exit(ok ? 0 : 1); }
const path = a[1].replace('repos/o/r/', ''), zip = /^actions\\/artifacts\\/(\\d+)\\/zip$/.exec(path), jq = a[a.indexOf('--jq') + 1];
if (zip) { const bad = '${dir}/' + zip[1] + '.bad'; if (existsSync(bad)) { console.error({ expired: 'gh: Artifact has expired (HTTP 410)', gone: 'gh: Not Found (HTTP 404)', error: 'gh: HTTP 502' }[readFileSync(bad, 'utf8')]); process.exit(1); } process.stdout.write(readFileSync('${dir}/' + zip[1] + '.zip')); process.exit(0); }
const got = JSON.parse(readFileSync('${dir}/answers.json'))[path];
if (!got) { console.error('gh (stand-in): HTTP 404 for ' + path); process.exit(1); }
process.stdout.write(execFileSync('jq', ['-r', jq], { input: JSON.stringify(got) }));
`);
  writeFileSync(join(dir, 'npm'), `#!${process.execPath}
const m = JSON.parse(require('fs').readFileSync('${dir}/npm.json')), named = JSON.parse(require('fs').readFileSync('${dir}/proof.json')), a = process.argv.slice(2), [, p, v] = /^@satin-glass\\/(\\w+)(?:@(.+))?$/.exec(a[1]), it = m[p] && [m[p]].flat();
if (a[2] === 'dist.attestations.provenance.predicateType') { if (named[p] === 'withheld') console.log('https://slsa.dev/provenance/v1'); process.exit(0); }
if (!v) { console.log(m.latest ?? (it ? '1.0.0' : '0.9.0')); process.exit(0); }
if (!it) { console.error('npm error code E404'); process.exit(1); }
console.log(JSON.stringify({ dist: { integrity: 'sha512-' + it[0] }, gitHead: it[1] ?? 'abcdef0123456' }));
`);
  writeFileSync(join(dir, 'proof.json'), JSON.stringify(proof));
  writeFileSync(join(dir, 'curl'), `#!${process.execPath}
const { readFileSync, writeFileSync } = require('fs'), a = process.argv.slice(2), to = a[a.indexOf('-o') + 1], url = a.at(-1), proof = JSON.parse(readFileSync('${dir}/proof.json'));
const about = /^https:\\/\\/registry\\.npmjs\\.org\\/-\\/npm\\/v1\\/attestations\\/@satin-glass%2f(\\w+)@1\\.0\\.0$/.exec(url), tar = /^https:\\/\\/registry\\.npmjs\\.org\\/@satin-glass\\/(\\w+)\\/-\\/\\1-1\\.0\\.0\\.tgz$/.exec(url);
if (tar) { writeFileSync(to, proof[tar[1]] === 'swapped' ? 'another' : 'the tarball of ' + tar[1]); process.exit(0); }
if (!about) { console.error('curl (stand-in): ' + url); process.exit(3); }
const said = proof[about[1]] ?? 404, how = said === 'withheld' ? 404 : said;
if (how === 'down') { console.error('curl: (6) Could not resolve host'); process.exit(6); }
const own = { predicateType: 'https://github.com/npm/attestation/tree/main/specs/publish/v0.1', bundle: { good: false } };
writeFileSync(to, JSON.stringify(typeof how === 'number' ? { error: 'x' } : { attestations: how === 'odd' ? [{}] : how === 'none' ? [own] : [own, { predicateType: 'https://slsa.dev/provenance/v1', bundle: { good: how === 'other' ? how : how !== 'bad', of: about[1] } }] }));
process.stdout.write(String(typeof how === 'number' ? how : 200));
`);
  writeFileSync(join(dir, 'sleep'), '#!/bin/sh\n');   /* no waiting between two tries */
  for (const f of ['gh', 'npm', 'curl', 'sleep']) chmodSync(join(dir, f), 0o755);
  writeFileSync(join(dir, 'out'), ''); writeFileSync(join(dir, 'summary'), '');
  const script = runnable(parse(RELEASE).jobs.gate.steps.find((x) => x.id === 's').run);
  const run = spawn('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', script], { timeout: 60_000, env: { ...process.env, PATH: `${dir}:${process.env.PATH}`, GITHUB_REPOSITORY: 'o/r', VERSION: '1.0.0', SHA: 'abcdef0123456', DRY: 'false', PACKAGES: PKGS.join(' '), GITHUB_OUTPUT: join(dir, 'out'), GITHUB_STEP_SUMMARY: join(dir, 'summary'), ...env } });
  let said = '';
  for (const from of [run.stdout, run.stderr]) from.setEncoding('utf8').on('data', (x) => { said += x; });
  const status = await new Promise((ok, no) => { run.on('error', no); run.on('close', ok); });
  return { status, out: Object.fromEntries(readFileSync(join(dir, 'out'), 'utf8').trim().split('\n').filter(Boolean).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)])), summary: readFileSync(join(dir, 'summary'), 'utf8'), said,
    verified: existsSync(join(dir, 'verified')) ? readFileSync(join(dir, 'verified'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)) : [] };
}
const manifest = (tag, ps = PKGS) => ps.map((p) => `satin-glass-${p}-1.0.0.tgz ${p}${tag}==\n`).join('');
const onNpm = (tag, ps = PKGS) => Object.fromEntries(ps.map((p) => [p, `${p}${tag}==`]));
const needsGate = { skip: (!hasJq || !hasZip) && !process.env.CI && 'needs jq, zip and unzip' };
/* each on files of its own, so side by side: a gate takes over a second, most of it starting its programs */
describe('the whole gate', { concurrency: 4 }, () => {
test('publish-release.yml, the whole gate: nothing out yet, part of it, all of it', needsGate, async (t) => {
  const none = await gate(t, {});
  assert.equal(none.status, 0, none.said); assert.equal(none.out.publish, 'true'); assert.equal(none.out.release, 'true'); assert.equal(none.out.earlier, ''); assert.equal(none.out.unsettled, '');
  assert.match(none.summary, /WebKit on macOS has not been checked on abcdef012345.*approve without it/, 'none finished: said, and it does not block');
  /* two attempts of one run and a run before it, each with its own pack */
  const runs = [[['npm-release-manifest-1', manifest('B')], ['npm-release-manifest-2', manifest('C')], ['npm-release', manifest('C')]], [['npm-release-manifest-1', manifest('A')]]];
  const part = await gate(t, { npm: { ...onNpm('A', ['tokens']), ...onNpm('B', ['core']) }, runs });
  assert.equal(part.status, 0, part.said); assert.equal(part.out.publish, 'true'); assert.equal(part.out.unsettled, '');
  assert.equal(part.out.earlier, '@satin-glass/tokens@1.0.0=sha512-tokensA== @satin-glass/core@1.0.0=sha512-coreB== ');
  const all = await gate(t, { npm: onNpm('A'), runs });
  assert.equal(all.out.publish, 'false', all.said); assert.equal(all.out.release, 'true');
});
test('publish-release.yml, the whole gate: a run from before the manifests is known by the one inside its tarballs\' artifact', needsGate, async (t) => {
  const r = await gate(t, { npm: onNpm('A', ['tokens', 'core']), runs: [[['release-notes', 'x'], ['npm-release', manifest('A')]]] });
  assert.equal(r.status, 0, r.said); assert.equal(r.out.unsettled, ''); assert.match(r.out.earlier, /tokensA==.*coreA==/);
});
test('publish-release.yml, the whole gate: what no manifest knows is left to this run\'s own pack, with publish on for the comparison', needsGate, async (t) => {
  for (const [npm, runs] of [[onNpm('X', ['tokens']), [[['npm-release-manifest-1', manifest('A')]]]], [onNpm('A'), [[['npm-release-manifest-1', null]]]], [onNpm('A'), []]]) {
    const r = await gate(t, { npm, runs });
    assert.equal(r.status, 0, r.said); assert.equal(r.out.publish, 'true'); assert.equal(r.out.earlier, '');
    assert.equal(r.out.unsettled.trim().split(' ').length, Object.keys(npm).length); assert.match(r.said, /::warning::.*only if it packs the very same tarball/);
  }
  /* another package's integrity, or the start of one, is no match */
  for (const x of ['tokensA==', 'coreA=', 'coreA==x']) assert.match((await gate(t, { npm: { core: x }, runs: [[['npm-release-manifest-1', manifest('A')]]] })).out.unsettled, /^@satin-glass\/core/, x);
});
test('publish-release.yml, the whole gate: a release already complete says what that rests on, and is refused when its manifests say otherwise', needsGate, async (t) => {
  const done = { tag: true, rel: true, npm: onNpm('A') };
  const known = await gate(t, { ...done, runs: [[['npm-release-manifest-1', manifest('A')]]] });
  assert.equal(known.status, 0, known.said); assert.deepEqual(known.out, { publish: 'false', release: 'false' }); assert.match(known.summary, /Already released.*each tarball as a run of this workflow packed it/);
  const old = await gate(t, { ...done, runs: [[['npm-release', null]]] });
  assert.equal(old.status, 0, old.said); assert.deepEqual(old.out, { publish: 'false', release: 'false' });
  assert.match(old.summary, /by the commit npm names and the tag only: .*@satin-glass\/tokens@1\.0\.0, .* past their 30 days/); assert.match(old.said, /::warning::/);
  /* the commit alone is not taken for it: a manifest that is there and names another tarball, or no run at all */
  const three = manifest('A', ['tokens', 'core', 'react']), other = `${three}satin-glass-a2ui-1.0.0.tgz OTHER==\n`;
  for (const [runs, why] of [[[[['npm-release-manifest-1', other]]], /::error::.*packed @satin-glass\/a2ui@1\.0\.0 with other contents than npm has/], [[[['npm-release-manifest-1', three]]], /no run of this workflow on abcdef012345 packed @satin-glass\/a2ui@1\.0\.0 as npm has it/], [[[]], /no run of this workflow/], [[], /no run of this workflow/]]) {
    const r = await gate(t, { ...done, runs });
    assert.equal(r.status, 1, r.said); assert.deepEqual(r.out, {}); assert.match(r.said, why);
  }
  /* some of the evidence gone: what is left decides. A record that says otherwise is refused whatever else has expired */
  const M = 'npm-release-manifest-', gone = /by the commit npm names and the tag only: .*with are past their 30 days/;
  for (const [runs, days] of [[[[[`${M}1`, null], [`${M}2`, other]]], 1], [[[[`${M}1`, null]], [[`${M}1`, other]]], 1], [[[], [[`${M}1`, other]]], 40], [[[[`${M}1`, 'x', 'expired'], [`${M}2`, other]]], 1]]) {
    const r = await gate(t, { ...done, runs, days });
    assert.equal(r.status, 1, r.said); assert.deepEqual(r.out, {}); assert.match(r.said, /packed @satin-glass\/a2ui@1\.0\.0 with other contents/);
  }
  const mixed = await gate(t, { ...done, runs: [[[`${M}1`, null], [`${M}2`, manifest('A')]]] }); assert.equal(mixed.status, 0, mixed.said); assert.match(mixed.summary, /each tarball as a run/, 'the one still kept is enough');
  const partly = await gate(t, { ...done, runs: [[[`${M}1`, null], [`${M}2`, three]]] }); assert.equal(partly.status, 0, partly.said); assert.match(partly.summary, /to compare @satin-glass\/a2ui@1\.0\.0 with are past/);
  /* no longer even listed, for runs old enough for that */
  const none = await gate(t, { ...done, runs: [[]], days: 40 }); assert.equal(none.status, 0, none.said); assert.match(none.summary, gone);
});
test('publish-release.yml, the whole gate: a manifest that expires between the listing and its download leaves the others to decide', needsGate, async (t) => {
  const M = 'npm-release-manifest-';
  for (const how of ['expired', 'gone']) {
    const r = await gate(t, { npm: onNpm('A', ['tokens']), runs: [[[`${M}1`, 'x', how], [`${M}2`, manifest('A')]]] });
    assert.equal(r.status, 0, r.said); assert.match(r.out.earlier, /tokensA==/); assert.equal(r.out.unsettled, '');
    const alone = await gate(t, { npm: onNpm('A', ['tokens']), runs: [[[`${M}1`, 'x', how]]] });
    assert.equal(alone.status, 0, alone.said); assert.match(alone.out.unsettled, /tokensA==/, 'nothing left: only this run\'s own pack can vouch for it'); assert.equal(alone.out.publish, 'true');
  }
});
test('publish-release.yml, the whole gate: npm\'s provenance vouches for what no manifest knows, and is not passed over when it does not verify', needsGate, async (t) => {
  const real = (ps = PKGS) => Object.fromEntries(ps.map((p) => [p, digest(p)])), all = (how, ps = PKGS) => Object.fromEntries(ps.map((p) => [p, how]));
  const kept = (ps) => ps.map((p) => `satin-glass-${p}-1.0.0.tgz ${digest(p)}\n`).join(''), gone = [[['npm-release-manifest-1', null]]];
  const part = await gate(t, { npm: real(['tokens', 'core']), proof: all('good'), runs: gone });
  assert.equal(part.status, 0, part.said); assert.equal(part.out.publish, 'true'); assert.equal(part.out.unsettled, '');
  assert.equal(part.out.earlier, `@satin-glass/tokens@1.0.0=sha512-${digest('tokens')} @satin-glass/core@1.0.0=sha512-${digest('core')} `);
  /* asked for this repository, workflow, branch and commit, over the tarball npm has */
  assert.deepEqual(part.verified.map((a) => a.at(-1)), ['tokens', 'core'].map(tarball));
  const asked = (list) => { for (const a of list) {
    assert.deepEqual([a[1], a.includes('--deny-self-hosted-runners')], ['verify', true]);
    assert.deepEqual(['--repo', '--signer-workflow', '--source-ref', '--source-digest', '--digest-alg'].map((flag) => a[a.indexOf(flag) + 1]), ['o/r', 'o/r/.github/workflows/publish-release.yml', 'refs/heads/main', 'abcdef0123456', 'sha512']);
  } };
  asked(part.verified);
  const done = { tag: true, rel: true, npm: real(), days: 400 };
  const old = await gate(t, { ...done, proof: all('good') });
  assert.equal(old.status, 0, old.said); assert.match(old.summary, /each tarball as a run of this workflow packed it/); assert.doesNotMatch(old.said, /::warning::/);
  const mixed = await gate(t, { ...done, proof: { a2ui: 'good' }, runs: [[['npm-release-manifest-1', kept(['tokens', 'core', 'react'])]]] });
  assert.equal(mixed.status, 0, mixed.said); assert.match(mixed.summary, /each tarball as a run/); assert.equal(mixed.verified.length, 1, 'only for what no manifest knows');
  const swap = await gate(t, { npm: real(['core']), proof: { core: 'other' }, runs: gone }); assert.equal(swap.status, 1); assert.match(swap.said, /signed for another package: pkg:npm\/%40satin-glass\/tokens@1\.0\.0/);
  /* another attempt's manifest, with other bytes, says nothing against the signature */
  const two = await gate(t, { ...done, proof: all('good'), runs: [[['npm-release-manifest-1', manifest('A')]]] });
  assert.equal(two.status, 0, two.said); assert.match(two.summary, /each tarball as a run/);
  /* npm has none: as before, this run's own pack decides */
  for (const how of [404, 'none']) { const r = await gate(t, { npm: real(['tokens']), proof: { tokens: how }, runs: gone }); assert.equal(r.status, 0, r.said); assert.match(r.out.unsettled, /^@satin-glass\/tokens/); assert.equal(r.out.earlier, ''); }
  /* there and not good, or not readable: no evidence either way, and nothing goes on */
  for (const [how, why] of [['bad', /does not verify as this workflow's from abcdef012345 on main/], ['withheld', /names provenance for @satin-glass\/tokens@1\.0\.0 .* but does not give it/], ['odd', /about the provenance of @satin-glass\/tokens@1\.0\.0 is not one/], ['swapped', /as downloaded is not what npm names/], [500, /provenance for @satin-glass\/tokens@1\.0\.0 failed: HTTP 500/], ['down', /reading npm's provenance for @satin-glass\/tokens@1\.0\.0 failed/]]) {
    for (const x of [{ npm: real(['tokens']), runs: gone }, { ...done, runs: gone }]) { const r = await gate(t, { ...x, proof: { ...all('good'), tokens: how } }); assert.equal(r.status, 1, `${how}: ${r.said}`); assert.match(r.said, why); assert.deepEqual(r.out, {}); assert.equal(r.verified.length, how === 'bad' ? 3 : 0, 'tried again only where a signature is checked'); asked(r.verified); }
  }
});
test('publish-release.yml, the whole gate: another commit\'s version, a newer latest, or an answer that fails stops it', needsGate, async (t) => {
  assert.match((await gate(t, { npm: { tokens: ['tokensA==', 'fff'] } })).said, /not from abcdef012345/);
  assert.match((await gate(t, { npm: { latest: '1.1.0' } })).said, /newer than 1\.0\.0/);
  const r = await gate(t, { npm: onNpm('A', ['tokens']), runs: [[['npm-release-manifest-1', manifest('A'), 'error'], ['npm-release-manifest-2', manifest('A')]]] });
  assert.equal(r.status, 1); assert.match(r.said, /reading the manifest of run 1 failed/); assert.deepEqual(r.out, {});
});
});
test('publish-release.yml: the build stops, before any approval, at an unsettled version that is not its own pack', (t) => {
  const { jobs } = parse(RELEASE), steps = jobs.build.steps, step = steps.find((x) => x.env?.UNSETTLED), dir = mkdtempSync(join(tmpdir(), 'sg-unsettled-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.equal(step.env.UNSETTLED, '${{ needs.gate.outputs.unsettled }}'); assert.equal(jobs.gate.outputs.unsettled, '${{ steps.s.outputs.unsettled }}');
  assert.ok(jobs.publish.needs.includes('build') && !/always|cancelled/.test(jobs.publish.if), 'publish waits for build to pass');
  mkdirSync(join(dir, 'pack')); writeFileSync(join(dir, 'pack/manifest.txt'), manifest('N'));
  const go = (UNSETTLED, DRY = 'false') => { writeFileSync(join(dir, 'summary'), ''); return spawnSync('bash', ['-e', '-c', runnable(step.run)], { encoding: 'utf8', env: { ...process.env, RUNNER_TEMP: dir, VERSION: '1.0.0', UNSETTLED, DRY, GITHUB_STEP_SUMMARY: join(dir, 'summary') } }); };
  assert.equal(go('').status, 0); assert.equal(go('@satin-glass/tokens@1.0.0=sha512-tokensN== @satin-glass/a2ui@1.0.0=sha512-a2uiN== ').status, 0);
  const bad = go('@satin-glass/tokens@1.0.0=sha512-tokensN== @satin-glass/core@1.0.0=sha512-coreX== ');
  assert.equal(bad.status, 1); assert.match(bad.stdout, /::error::.*earlier run on this commit: @satin-glass\/core@1\.0\.0 \(/);
  assert.equal(go('@satin-glass/core@1.0.0=sha512-coreX== ', 'true').status, 0, 'a dry run says it and goes on');
});
test('publish-release.yml: every version already on npm is judged before the first is published', () => {
  const run = parse(RELEASE).jobs.publish.steps.find((x) => /judge\(\)/.test(x.run ?? '')).run;
  const first = run.indexOf('judge "$id" "$got"'); assert.ok(first > 0 && first < run.indexOf('npm publish "$PWD'));
});
test('publish-release.yml: each attempt keeps its manifest under a name of its own, and the publish job gets what the gate vouched for', () => {
  const { jobs } = parse(RELEASE), up = jobs.build.steps.find((x) => /^npm-release-manifest-/.test(x.with?.name ?? ''));
  assert.equal(up.with.name, 'npm-release-manifest-${{ github.run_attempt }}'); assert.equal(up.with.overwrite, undefined);
  assert.match(up.with.path, /\/pack\/manifest\.txt$/);
  assert.equal(jobs.gate.outputs.earlier, '${{ steps.s.outputs.earlier }}');
  assert.equal(jobs.publish.steps.find((x) => /judge\(\)/.test(x.run ?? '')).env.EARLIER, '${{ needs.gate.outputs.earlier }}');
});

/* A scheduled night that did not pass is reported by a workflow of its own (nightly-report.yml), which GitHub starts when
   a nightly run has completed, however it ended: a job of the night's own run missed one that was cancelled. GitHub
   alone decides a job's `if`; here the condition is read as it is written, for the few names it uses (what the report
   says and posts: scripts/nightly-report.test.mjs). */
const REPORT = parse(workflow('nightly-report.yml'));
test('nightly-report.yml: every scheduled night of this repository\'s main is looked at, however it ended; a run by hand, another branch and a fork\'s are not', () => {
  const condition = REPORT.jobs.report.if;
  assert.match(condition, /^[\w\s.'!=&]+$/, 'a condition this test can read, with no function in it');
  const night = (more) => new Function('github', `return (${condition});`)({ event: { repository: { id: 1, default_branch: 'main' }, workflow_run: { event: 'schedule', conclusion: 'failure', head_branch: 'main', head_repository: { id: 1 }, ...more } } });
  for (const conclusion of ['success', 'failure', 'cancelled', 'timed_out', 'startup_failure', 'stale']) assert.equal(night({ conclusion }), true, conclusion);
  assert.equal(night({ event: 'workflow_dispatch' }), false); assert.equal(night({ head_branch: 'x' }), false);
  /* a fork's payload: its own main, and a schedule in its own name */
  assert.equal(night({ head_repository: { id: 2, fork: true } }), false); assert.equal(night({ event: 'pull_request', head_repository: { id: 2, fork: true } }), false);
});
test('nightly-report.yml: reports wait for each other, and none is dropped while it waits', () => {
  assert.deepEqual(REPORT.concurrency, { group: 'nightly-report', 'cancel-in-progress': false, queue: 'max' }); assert.equal(REPORT.jobs.report.concurrency, undefined);
});
test('nightly-report.yml: it follows the nightly workflows by their names, and the report knows their files, jobs and steps', () => {
  const { workflows, types } = (REPORT.on ?? REPORT.true).workflow_run;
  assert.deepEqual(types, ['completed']);
  assert.deepEqual(workflows, Object.keys(NIGHTS).map((f) => parse(workflow(f)).name));
  for (const [file, { plan, unchanged, job, jobs: names, step }] of Object.entries(NIGHTS)) {
    const { jobs } = parse(workflow(file)), suites = Object.values(jobs).filter((j) => j.name.startsWith(job));
    assert.equal(suites.length, 1, file); assert.equal(suites[0].steps.filter((x) => x.name === step && /node tests\/e2e\/run\.mjs/.test(x.run)).length, 1, file);
    const { name, strategy } = suites[0], each = strategy?.matrix?.shard?.map((n) => name.replace('${{ matrix.shard }}', n)) ?? [name];
    assert.deepEqual(names, each, `${file}: every job the night should have`); assert.equal(jobs.plan.name, plan);
    /* the planner: the script for the last pass, and a step that records that there was nothing to run */
    const { steps: planned, permissions, outputs } = jobs.plan, record = planned.find((x) => x.name === unchanged);
    assert.deepEqual(permissions, { actions: 'read', contents: 'read' }); assert.match(planned[0].uses, /^actions\/checkout@/); assert.equal(outputs.run, '${{ steps.p.outputs.run }}');
    assert.ok(planned.find((x) => x.id === 'p').run.includes(`node scripts/nightly-report.mjs --last-pass ${file})`), file);
    assert.equal(record?.if, "steps.p.outputs.run != '1'"); assert.equal(suites[0].if, "needs.plan.outputs.run == '1'"); assert.equal(suites[0].needs, 'plan');
    assert.equal(jobs.report, undefined, `${file} reports nothing itself`);
  }
  const { steps, permissions } = REPORT.jobs.report, step = steps.find((x) => x.run);
  assert.equal(step.run.trim(), 'node scripts/nightly-report.mjs'); assert.deepEqual(permissions, { actions: 'read', contents: 'read', issues: 'write' });
  /* every name the script reads from its environment is given */
  const read = new Set([...readFileSync(new URL('./nightly-report.mjs', import.meta.url), 'utf8').matchAll(/env\.(RUN_\w+)/g)].map((m) => m[1]));
  assert.deepEqual([...read].sort(), Object.keys(step.env).filter((k) => k.startsWith('RUN_')).sort());
  assert.equal(step.env.RUN_ATTEMPT, '${{ github.event.workflow_run.run_attempt }}');
});

/* a script run as a command (through a link too) and imported (from stdin, where there is no file) */
test('the scripts\' main guards: a link runs the command, an import from stdin does not', () => {
  const dir = mkdtempSync(join(tmpdir(), 'guard-'));
  let linked;
  try {
    symlinkSync(join(process.cwd(), 'scripts/workflow-scripts.mjs'), join(dir, 'ws.mjs'));
    linked = spawnSync(process.execPath, [join(dir, 'ws.mjs')], { encoding: 'utf8' });
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.equal(linked.status, 0, linked.stderr); assert.match(linked.stdout, /all parse as bash/);
  for (const f of ['components', 'release-notes', 'workflow-scripts', 'test-changed', 'nightly-report']) {
    const r = spawnSync(process.execPath, ['--input-type=module', '-'], { input: `await import(${JSON.stringify(pathToFileURL(join(process.cwd(), `scripts/${f}.mjs`)).href)}); console.log('imported');`, encoding: 'utf8' });
    assert.equal(r.status, 0, `${f}: ${r.stderr}`); assert.equal(r.stdout.trim(), 'imported', f);
  }
});
