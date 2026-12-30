// node --test scripts/test-changed.test.mjs — what `pnpm test:changed` (scripts/test-changed.mjs) runs for a change:
// a change outside packages/ that a unit test or a script's test reads must not pass as "nothing to run", a test
// that reads the sources from disk runs when they change, and the tests of a package never run against a build of
// the packages before it that the command cannot vouch for.
// The last part runs the command itself, in a repository made for the test (four small packages), with a stand-in
// `pnpm` on PATH that notes each call, "builds" by writing dist/index.js, and fails where it is told to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { built, changed, noteOf, ownBuild, plan, readsOf, stale, testsOf } from './test-changed.mjs';

const tests = testsOf();
const of = (p, ...files) => plan(files, tests).packages.find((j) => j.pkg === p);

test('a test reads what it opens from disk, not what it imports from its own package', () => {
  const text = `
    import { Button } from '../src';
    import registry from '../../../scripts/forwarding.json';
    const { Composer } = await import('../src/composer');
    vi.mock('../src/overlay', () => ({}));
    const SRC = join(HERE, '../src/'), LIST = join(HERE, 'exports.json'), other = join(HERE, 'no-such.json');
    const css = readFileSync(new URL('../../core/styles/table.css', import.meta.url), 'utf8');
    const built = join(HERE, '../dist/index.js'), up = <a href="../">up</a>;`;
  assert.deepEqual(readsOf('packages/react/test/x.test.tsx', text, (at) => at.endsWith('/exports.json')),
    ['packages/core/styles/table.css', 'packages/react/src', 'packages/react/test/exports.json', 'scripts/forwarding.json']);
  /* imports only: nothing to add to Vitest's own pick */
  assert.deepEqual(readsOf('packages/react/test/y.test.tsx', "import { a } from '../src/a';\nexport * from './helpers';", () => true), []);
});

test('in the tree: the tests that scan the sources name them', () => {
  const reads = (p, name) => tests[p].find((t) => t.file === `packages/${p}/test/${name}`)?.reads ?? [];
  for (const name of ['exports.test.ts', 'messages-source.test.ts', 'pure.test.ts']) assert.ok(reads('react', name).includes('packages/react/src'), name);
  assert.ok(reads('core', 'css-rules.test.ts').includes('apps/docs/src/docs.css'));
  assert.ok(reads('react', 'forwarding.test.tsx').includes('scripts/forwarding.json'));
});

test('a source of one package: Vitest picks, and the tests that read the sources from disk run too', () => {
  const react = of('react', 'packages/react/src/composer.tsx');
  assert.equal(react.mode, 'changed');
  for (const t of ['test/exports.test.ts', 'test/messages-source.test.ts', 'test/pure.test.ts']) assert.ok(react.extra.includes(t), `${t} in ${react.extra}`);
  assert.equal(of('core', 'packages/react/src/composer.tsx'), undefined);
  assert.equal(of('a2ui', 'packages/react/src/composer.tsx').mode, 'all');
  /* a file beside the tests that two of them read; a changed test is Vitest's pick already */
  assert.deepEqual(of('react', 'packages/react/test/exports.json').extra, ['test/exports-categories.test.ts', 'test/exports.test.ts']);
  assert.deepEqual(of('react', 'packages/react/test/exports.test.ts').extra, []);
});

test('a package\'s tests changed: not the packages after it, which import its build', () => {
  assert.deepEqual(plan(['packages/react/test/second-copy.test.ts'], tests).packages.map((j) => [j.pkg, j.mode]), [['react', 'changed']]);
  assert.deepEqual(plan(['packages/react/vitest.react18.config.ts'], tests).packages.map((j) => [j.pkg, j.mode]), [['react', 'all']]);
  /* the tests React 18 leaves out are listed in a file its configuration reads: the whole suite there */
  assert.equal(of('react', 'packages/react/test/react19-only.json').react18, true);
  assert.equal(of('react', 'packages/react/src/composer.tsx').react18, false);
  /* one outside the package: React 18's run alone */
  assert.deepEqual(plan(['docs/list.json'], tests, { react: ['docs/list.json'] }).packages.map((j) => [j.pkg, j.mode, j.extra, j.react18, j.build]), [['react', 'files', [], true, true]]);
  /* …with a file another test reads: the whole React 18 suite still needs the build */
  assert.equal(plan(['docs/list.json', 'scripts/forwarding.json'], tests, { react: ['docs/list.json'] }).packages.find((j) => j.pkg === 'react').build, true);
  assert.deepEqual(plan(['packages/react/vitest-browser.config.ts'], tests).packages.map((j) => j.pkg), ['react']);
  /* both tables of built-in words are read by the glossary check, a script's test */
  for (const f of ['packages/react/src/words.ts', 'packages/a2ui/src/words.ts']) assert.equal(plan([f], tests).scripts, true, f);
  assert.deepEqual(plan(['packages/core/test/__snapshots__/x.snap'], tests).packages.map((j) => [j.pkg, j.mode]), [['core', 'changed']]);
});

test('a test that reads its own package\'s build: run on a change to the sources, after a build', () => {
  assert.equal(ownBuild('packages/react/test/b.test.ts', "const dist = join(HERE, '../dist/index.js');"), true);
  assert.equal(ownBuild('packages/react/test/b.test.ts', "const core = join(HERE, '../../core/dist/index.js');"), false);
  assert.deepEqual(readsOf('packages/react/test/b.test.ts', "const dist = join(HERE, '../dist/index.js');"), ['packages/react/src']);
  const react = of('react', 'packages/react/src/context.ts');
  assert.ok(react.extra.includes('test/second-copy-bundle.test.ts'), String(react.extra)); assert.equal(react.build, true);
  assert.equal(of('react', 'packages/react/test/second-copy-bundle.test.ts').build, true);
  assert.equal(of('react', 'packages/react/test/exports.json').build, true, 'Vitest may pick a test that reads the build');
  assert.equal(of('react', 'packages/react/test/setup.ts').build, true);
  assert.equal(of('core', 'packages/core/src/overlay.ts').build, false);
  assert.equal(of('react', 'packages/core/src/overlay.ts').build, true);
});

test('a package changed: every package after it runs whole, and itself too for its stylesheets or configuration', () => {
  for (const f of ['packages/tokens/src/index.ts', 'packages/core/styles/table.css', 'packages/core/package.json']) {
    assert.deepEqual(plan([f], tests).packages.map((j) => [j.pkg, j.mode]), [['core', 'all'], ['react', 'all'], ['a2ui', 'all']], f);
  }
  assert.deepEqual(plan(['packages/core/src/overlay.ts'], tests).packages.map((j) => [j.pkg, j.mode]), [['core', 'changed'], ['react', 'all'], ['a2ui', 'all']]);
  assert.deepEqual(plan(['packages/a2ui/src/index.ts'], tests).packages.map((j) => [j.pkg, j.mode]), [['a2ui', 'changed']]);
});

test('outside packages/: the root configuration, the scripts, the workflows, a file a test reads', () => {
  for (const f of ['pnpm-lock.yaml', 'tsconfig.base.json', 'package.json']) {
    const p = plan([f], tests);
    assert.deepEqual(p.packages.map((j) => [j.pkg, j.mode]), [['core', 'all'], ['react', 'all'], ['a2ui', 'all']], f);
    assert.equal(p.scripts, true, f);
  }
  for (const f of ['tests/e2e/run.mjs', 'tests/e2e/affected.mjs', 'scripts/suite-registration.mjs', '.github/workflows/ci.yml']) {
    assert.deepEqual({ ...plan([f], tests), workflows: undefined }, { packages: [], scripts: true, workflows: undefined }, f);
  }
  /* the release notes test reads the changelog (its 0.7.0 section) */
  assert.deepEqual(plan(['CHANGELOG.md'], tests), { packages: [], scripts: true, workflows: false });
  /* and the other files a script's test reads: the glossary, the hook, the categories' stylesheets */
  /* (in core's folder: core, and every package after it, runs whole) */
  const needs = plan(['packages/core/css-needs.json'], tests);
  assert.equal(needs.scripts, true); assert.deepEqual(needs.packages.map((j) => [j.pkg, j.mode]), [['core', 'all'], ['react', 'all'], ['a2ui', 'all']]);
  assert.deepEqual(of('react', 'apps/docs/src/pages/guides.tsx').extra, ['test/category-css.test.tsx', 'test/form-library.test.tsx']);
  assert.equal(plan(['packages/react/src/entries/data.ts'], tests).scripts, true);   /* (the selection's test lists the entries) */
  for (const f of ['docs/glossary.json', '.githooks/commit-msg']) assert.deepEqual(plan([f], tests), { packages: [], scripts: true, workflows: false }, f);
  /* the built-in words are react's source too: its tests, a2ui's, and the glossary check's */
  assert.equal(plan(['packages/react/src/words.ts'], tests).scripts, true);
  /* what only the glossary check reads: its test alone */
  for (const f of ['docs/design-language.md', 'apps/docs/src/pages/charts.tsx', 'apps/docs/src/i18n.tsx']) assert.deepEqual(plan([f], tests), { packages: [], scripts: 'glossary', workflows: false }, f);
  assert.equal(plan(['docs/design-language.md', 'docs/glossary.json'], tests).scripts, true);
  assert.equal(plan(['apps/docs/src/generated/a.ts'], tests).scripts, false);
  assert.equal(plan(['.github/workflows/nightly.yml'], tests).workflows, true);
  assert.equal(plan(['tests/e2e/run.mjs'], tests).workflows, false);
  /* core's stylesheet rules read the docs app's stylesheet; react's forwarding test the registry in scripts/ */
  assert.deepEqual(plan(['apps/docs/src/docs.css'], tests),
    { packages: [{ pkg: 'core', mode: 'files', why: 'tests that read a changed file from disk', extra: ['test/css-rules.test.ts'], build: false, react18: false }], scripts: false, workflows: false });
  assert.deepEqual(of('react', 'scripts/forwarding.json').extra, ['test/forwarding.test.tsx']);
  assert.deepEqual(plan(['CONTRIBUTING.md', 'SECURITY.md'], tests), { packages: [], scripts: false, workflows: false });
});

/* ---- builds: a tree with times set by hand (seconds), so that "newer" does not depend on how fast the test runs */
const HERE = dirname(fileURLToPath(import.meta.url));
const roots = [];
test.after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });
const PACKAGES = ['tokens', 'core', 'react', 'a2ui'];
function tree() {
  const root = mkdtempSync(join(tmpdir(), 'sg-test-changed-'));
  roots.push(root);
  const put = (file, text = '') => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), text); };
  const time = (file, seconds) => utimesSync(join(root, file), seconds, seconds);
  /* every file and folder under `dir` */
  const under = (dir) => (existsSync(join(root, dir)) ? [dir, ...readdirSync(join(root, dir), { recursive: true }).map((f) => join(dir, String(f)))] : []);
  for (const p of PACKAGES) { put(`packages/${p}/src/index.ts`, `export const ${p} = 1;\n`); put(`packages/${p}/package.json`, '{}\n'); if (p !== 'tokens') put(`packages/${p}/test/a.test.ts`, "import '../src';\n"); }
  put('packages/react/test/exports.test.ts', "const LIST = join(HERE, 'exports.json');\n"); put('packages/react/test/exports.json', '[]\n');
  put('package.json', '{}\n'); put('tsconfig.base.json', '{}\n'); put('.gitignore', 'node_modules\ndist\nbin\nonlygit\ncalls.log\n');
  return { root, put, time,
    /* the sources and the root configuration, as they were at `seconds` */
    sources: (seconds) => { for (const p of PACKAGES) for (const f of under(`packages/${p}`)) if (!/\/dist(\/|$)/.test(f)) time(f, seconds); time('package.json', seconds); time('tsconfig.base.json', seconds); },
    /* every build and its note, as if finished at `seconds` */
    settle: (seconds) => { for (const p of PACKAGES) { for (const f of under(`packages/${p}/dist`)) time(f, seconds - 1); if (existsSync(noteOf(p, root))) utimesSync(noteOf(p, root), seconds, seconds); } } };
}

test('a build is good only when this command saw it finish, and nothing it is made from, or in it, is newer', () => {
  const { root, put, time, sources, settle } = tree();
  sources(100);
  assert.equal(stale('core', root), 'it has no build');
  put('packages/tokens/dist/index.js'); put('packages/core/dist/index.js'); put('packages/core/dist/css/core.css');
  /* built, but not by this command (pnpm build, or a build of its own that stopped half-way) */
  settle(200);
  assert.equal(stale('core', root), 'its build is not one this command saw finish');
  built('tokens', root); built('core', root); settle(200);
  assert.equal(stale('core', root), ''); assert.equal(stale('tokens', root), '');
  /* its tests and documents are not what it is built from */
  put('packages/core/test/a.test.ts', '//\n'); put('packages/core/README.md');
  assert.equal(stale('core', root), '');
  /* nor the configurations its tests run with */
  put('packages/core/vitest.config.ts', 'export default {};\n'); put('packages/core/vitest.react18.config.ts', 'export default {};\n');
  time('packages/core/vitest.config.ts', 300); time('packages/core/vitest.react18.config.ts', 300); time('packages/core', 100);
  assert.equal(stale('core', root), '');
  time('packages/core/src/index.ts', 300);
  assert.equal(stale('core', root), 'its build is older than its sources');
  time('packages/core/src/index.ts', 100);
  /* a file deleted: only its folder's time says so */
  put('packages/core/styles/table.css'); sources(100); assert.equal(stale('core', root), '');
  rmSync(join(root, 'packages/core/styles/table.css'));
  assert.equal(stale('core', root), 'its build is older than its sources');
  sources(100);
  /* what it is built from: the packages before it, and the root configuration, changed or not in the diff at hand */
  time('packages/tokens/src/index.ts', 300);
  assert.equal(stale('core', root), 'its build is older than the sources of packages/tokens, which it is built from');
  assert.equal(stale('tokens', root), 'its build is older than its sources');
  time('packages/tokens/src/index.ts', 100); time('packages/a2ui/src/index.ts', 300);
  assert.equal(stale('core', root), '', 'a package after it is not what it is built from');
  time('tsconfig.base.json', 300);
  assert.equal(stale('core', root), 'its build is older than the root configuration');
  time('tsconfig.base.json', 100);
  /* the build itself touched since: one output rewritten, one gone */
  time('packages/core/dist/css/core.css', 300);
  assert.equal(stale('core', root), 'its build has changed since this command saw one finish');
  settle(200); assert.equal(stale('core', root), '');
  rmSync(join(root, 'packages/core/dist/css/core.css'));
  assert.equal(stale('core', root), 'its build has changed since this command saw one finish');
});

/* ---- the command: a repository of its own, and a stand-in pnpm */
const GIT = execFileSync('sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_') && k !== 'TEST_BASE')), GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };
function repository() {
  const t = tree(), { root, put } = t;
  const git = (...a) => execFileSync('git', a, { cwd: root, encoding: 'utf8', env: ENV, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  mkdirSync(join(root, 'scripts')); cpSync(join(HERE, 'test-changed.mjs'), join(root, 'scripts/test-changed.mjs'));
  put('bin/pnpm', `#!/bin/sh
# stands in for pnpm: notes the call; a build writes dist/index.js (and stops there, failed, for $FAIL_BUILD; fails
# before it for $FAIL_EARLY); a test run fails for $FAIL_TEST
pkg="$(basename "$PWD")"
echo "$pkg: $*" >> "$CALLS"
case "$1 $2" in
  "run build") [ -z "$EDIT" ] || [ "$pkg" != core ] || [ "$(grep -c 'core: run build' "$CALLS")" -gt "$EDIT" ] || { sleep 0.05; echo '// saved' >> "../\${EDIT_IN:-core}/src/index.ts"; }; [ "$FAIL_EARLY" != "$pkg" ] || exit 1; mkdir -p dist; echo built > dist/index.js; [ "$FAIL_BUILD" != "$pkg" ] ;;
  "exec vitest") [ "$FAIL_TEST" != "$pkg" ] ;;
  *) exit 2 ;;
esac
`);
  chmodSync(join(root, 'bin/pnpm'), 0o755);
  /* a PATH with git and nothing else */
  put('onlygit/git', `#!/bin/sh\nexec "${GIT}" "$@"\n`); chmodSync(join(root, 'onlygit/git'), 0o755);
  git('init', '-q', '-b', 'main'); git('config', 'user.name', 'T'); git('config', 'user.email', 't@example.com');
  git('add', '-A'); git('commit', '-q', '-m', 'start');
  t.sources(100);
  const calls = join(root, 'calls.log');
  /* the command, comparing with HEAD unless told otherwise: its exit status, what it said, and pnpm's calls */
  const cli = (args = [], env = {}) => {
    rmSync(calls, { force: true });
    const r = spawnSync(process.execPath, ['scripts/test-changed.mjs', ...(args.includes('--base') ? [] : ['--base', 'HEAD']), ...args], { cwd: root, encoding: 'utf8',
      env: { ...ENV, PATH: `${join(root, 'bin')}:${process.env.PATH}`, CALLS: calls, ...env } });
    return { status: r.status, out: r.stdout, err: r.stderr, calls: existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').map((l) => l.replace(/--changed [0-9a-f]{40}/, '--changed BASE')) : [] };
  };
  return { ...t, git, cli };
}
const BUILD = (p) => `${p}: run build`, ALL = (p) => `${p}: exec vitest run`, PICK = (p) => `${p}: exec vitest run --changed BASE --passWithNoTests`;

test('the command: each package before one whose tests run is built first, once, and --dry runs nothing', () => {
  const { root, put, time, settle, cli } = repository();
  put('packages/core/src/index.ts', 'export const core = 2;\n'); time('packages/core/src/index.ts', 100); time('packages/core/src', 100);
  const dry = cli(['--dry']);
  assert.equal(dry.status, 0, dry.err); assert.deepEqual(dry.calls, []);
  assert.match(dry.out, /^since HEAD \([0-9a-f]{12}\): 1 changed file\(s\)$/m);
  assert.match(dry.out, /> packages\/tokens: build \(it has no build, .*\n  \(in packages\/tokens\) pnpm run build\n/);
  assert.match(dry.out, /> packages\/core: tests affected by the change\n  \(in packages\/core\) pnpm exec vitest run --changed [0-9a-f]{40} --passWithNoTests\n/);
  assert.match(dry.out, /> packages\/react: all tests \(a package it depends on changed\)\n/);
  assert.ok(!existsSync(noteOf('tokens', root)), 'a dry run notes no build');
  const first = cli();
  assert.equal(first.status, 0, first.out + first.err);
  assert.deepEqual(first.calls, [BUILD('tokens'), PICK('core'), BUILD('core'), ALL('react'), BUILD('react'), ALL('a2ui')]);
  for (const p of ['tokens', 'core', 'react']) assert.ok(existsSync(noteOf(p, root)), `${p}: its build is noted`);
  assert.ok(!existsSync(join(root, 'packages/a2ui/dist')), 'nothing imports the last package\'s build');
  /* the builds are good now: the tests alone */
  settle(200);
  assert.deepEqual(cli().calls, [PICK('core'), ALL('react'), ALL('a2ui')]);
  /* a2ui alone: the three builds it imports are looked at all the same */
  put('packages/core/src/index.ts', 'export const core = 1;\n'); time('packages/core/src/index.ts', 100);
  put('packages/a2ui/test/a.test.ts', '// changed\n');
  assert.deepEqual(cli().calls, [PICK('a2ui')]);
  time('tsconfig.base.json', 300);
  assert.deepEqual(cli().calls, [BUILD('tokens'), BUILD('core'), BUILD('react'), PICK('a2ui')], 'the root configuration, though the change does not touch it');
});

test('the command: a file saved while the build runs: built again, and given up on when it goes on', () => {
  const { root, put, cli } = repository();
  put('packages/react/src/index.ts', 'export const react = 2;\n');
  const once = cli([], { EDIT: '1' });
  assert.equal(once.status, 0, once.out + once.err);
  assert.equal(once.calls.filter((c) => c === BUILD('core')).length, 2, once.calls.join(', '));
  assert.match(once.out, /packages\/core: build \(something it is made from changed as it ran/);
  assert.equal(stale('core', root), '');
  /* one of a package it is built from: that one first */
  put('packages/core/src/index.ts', 'export const core = 4;\n');
  const up = cli([], { EDIT: '1', EDIT_IN: 'tokens' });
  assert.equal(up.status, 0, up.out + up.err);
  assert.deepEqual(up.calls.filter((c) => /run build/.test(c)).slice(0, 3), [BUILD('core'), BUILD('tokens'), BUILD('core')], up.calls.join(', '));
  put('packages/core/src/index.ts', 'export const core = 3;\n');
  const on = cli([], { EDIT: '9' });
  assert.equal(on.status, 1); assert.match(on.err, /packages\/core kept changing as it was built/);
  assert.ok(!existsSync(noteOf('core', root)));
});

test('the command: a package built again takes those built from it along; --no-build names them instead', () => {
  const { root, put, time, settle, cli } = repository();
  put('packages/a2ui/src/index.ts', 'export const a2ui = 2;\n');
  assert.equal(cli().status, 0); settle(200);
  assert.deepEqual(cli().calls, [PICK('a2ui')]);
  /* tokens built by hand since (pnpm build): its sources are as they were, yet core and react follow it */
  put('packages/tokens/dist/index.js', 'by hand\n');
  const dry = cli(['--dry']);
  assert.match(dry.out, /> packages\/tokens: build \(its build has changed since this command saw one finish, /);
  assert.match(dry.out, /> packages\/core: build \(packages\/tokens, which it is built from, is built again, /);
  const none = cli(['--no-build']);
  assert.equal(none.status, 0); assert.deepEqual(none.calls, [PICK('a2ui')]);
  assert.match(none.out, /^! packages\/tokens: its build has changed since this command saw one finish, and --no-build leaves it so/m);
  assert.match(none.out, /^! packages\/react: packages\/tokens, which it is built from, is not up to date, and --no-build leaves it so/m);
  assert.deepEqual(cli().calls, [BUILD('tokens'), BUILD('core'), BUILD('react'), PICK('a2ui')]);
  settle(400);
  /* a source of the first package: every build after it, and every suite */
  put('packages/tokens/src/index.ts', 'export const tokens = 2;\n'); time('packages/tokens/src/index.ts', 500); time('packages/tokens/src', 100);
  assert.deepEqual(cli().calls, [BUILD('tokens'), ALL('core'), BUILD('core'), ALL('react'), BUILD('react'), ALL('a2ui')]);
  assert.ok(statSync(noteOf('core', root)).mtimeMs > 400_000);
});

test('the command: a build that fails stops what imports it, is not taken for good the next time, and fails the run', () => {
  const { root, put, time, settle, cli } = repository();
  put('packages/core/src/index.ts', 'export const core = 2;\n');
  const failed = cli([], { FAIL_BUILD: 'core' });
  assert.equal(failed.status, 1);
  assert.deepEqual(failed.calls, [BUILD('tokens'), PICK('core'), BUILD('core')]);
  assert.match(failed.out, /> packages\/react: not run \(packages\/core did not build\)/);
  assert.match(failed.out, /> packages\/a2ui: not run \(packages\/core did not build\)/);
  /* it left a dist/index.js behind, as the tokens build does when its last step fails */
  assert.deepEqual(cli().calls.filter((c) => c.endsWith('run build')), [BUILD('core'), BUILD('react')]);
  /* a build that fails before it writes anything: the note of the last good one goes too, so the next run builds
     it again although dist/ is as that one left it */
  settle(300); put('packages/react/src/index.ts', 'export const react = 2;\n'); time('packages/react/src/index.ts', 400); time('packages/react/src', 400);
  const early = cli(['--base', 'HEAD'], { FAIL_EARLY: 'react' });
  assert.equal(early.status, 1); assert.ok(early.calls.includes(BUILD('react'))); assert.ok(!existsSync(noteOf('react', root)), 'its note is gone');
  time('packages/react/src/index.ts', 200); time('packages/react/src', 200);
  assert.ok(cli().calls.includes(BUILD('react')), 'built again');
  /* a test that fails: the run fails, the rest still runs */
  const test = cli([], { FAIL_TEST: 'react' });
  assert.equal(test.status, 1); assert.ok(test.calls.includes(ALL('a2ui')));
});

test('the command: a package\'s own build before the tests that read it, and React 18\'s configuration beside its own', () => {
  const { put, git, cli } = repository();
  put('packages/react/vitest.react18.config.ts', 'export default {};\n'); put('packages/react/test/b.test.ts', "const dist = join(HERE, '../dist/index.js');\n");
  git('add', '-A'); git('commit', '-q', '-m', 'more');
  put('packages/react/src/index.ts', 'export const react = 2;\n');
  const r = cli();
  assert.equal(r.status, 0, r.out + r.err);
  const R18 = 'react: exec vitest run -c vitest.react18.config.ts';
  assert.deepEqual(r.calls, [BUILD('tokens'), BUILD('core'), BUILD('react'), PICK('react'), 'react: exec vitest run test/b.test.ts',
    `${R18} --changed BASE --passWithNoTests`, `${R18} test/b.test.ts`, ALL('a2ui')]);
});

test('the command: a deleted file a test reads, names git would quote, the base, and a pnpm that is not there', () => {
  const { root, put, git, cli } = repository();
  const start = git('rev-parse', 'HEAD');
  rmSync(join(root, 'packages/react/test/exports.json')); put('packages/a2ui/test/한글.test.ts', '//\n');
  assert.deepEqual(changed(['--base', 'HEAD'], '', root).files, ['packages/a2ui/test/한글.test.ts', 'packages/react/test/exports.json']);
  const dry = cli(['--dry']);
  assert.match(dry.out, /> packages\/react: tests that read a changed file from disk\n  \(in packages\/react\) pnpm exec vitest run test\/exports\.test\.ts\n/);
  /* react's tests are not part of its build: a2ui runs only what its own changed test picks */
  assert.match(dry.out, /> packages\/a2ui: tests affected by the change\n/); assert.doesNotMatch(dry.out, /a2ui: all tests/);
  /* the comparison is with where this branch left the base, as Vitest's is: what the base alone changed since is
     not this branch's change */
  git('checkout', '-q', '--', '.'); rmSync(join(root, 'packages/a2ui/test/한글.test.ts'));
  git('checkout', '-q', '-b', 'other'); put('packages/react/src/index.ts', 'export const react = 2;\n'); git('commit', '-q', '-am', 'theirs');
  git('checkout', '-q', '-b', 'work', start); put('packages/a2ui/src/index.ts', 'export const a2ui = 2;\n'); git('commit', '-q', '-am', 'mine');
  assert.deepEqual(changed(['--base', 'other'], '', root), { asked: 'other', base: start, moved: true, files: ['packages/a2ui/src/index.ts'] });
  assert.deepEqual(changed([], 'other', root).files, ['packages/a2ui/src/index.ts'], 'TEST_BASE');
  assert.equal(changed([], '', root).base, start, 'on a branch: main');
  assert.match(cli(['--dry', '--base', 'other']).out, /^since other \(where this branch left it, [0-9a-f]{12}\): 1 changed file\(s\)$/m);
  /* a base that is not here */
  const unknown = cli(['--base', 'origin/no-such-branch']);
  assert.equal(unknown.status, 1); assert.deepEqual(unknown.calls, []);
  assert.match(unknown.err, /^test:changed: cannot compare with origin\/no-such-branch: .*\. Fetch it first \(git fetch origin no-such-branch; in a shallow clone, git fetch --unshallow\), or name another --base$/m);
  /* git, but no pnpm */
  put('packages/a2ui/src/index.ts', 'export const a2ui = 3;\n');
  const lost = cli([], { PATH: join(root, 'onlygit') });
  assert.equal(lost.status, 1); assert.match(lost.err, /^test:changed: could not run pnpm \(.*ENOENT.*\)$/m);
});
