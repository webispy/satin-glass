// pnpm test:changed [--base <ref>] [--dry] [--no-build] — the unit tests, and the scripts' own, for what changed.
//
// What changed: every file that differs from the point where this branch left `--base` (or TEST_BASE; `main` by
// default, and HEAD on main itself: what is not committed yet), uncommitted and untracked files included. That
// point, their merge base, is what Vitest's `--changed` compares with too, so the plan here and Vitest's pick go by
// one list. A base git cannot find here ends the command, saying what to fetch.
//
// tokens -> core -> react -> a2ui: a change in a package runs the whole suite of every package that depends on it (they
// import its built output, which Vitest's import graph does not connect to the sources); a change to its tests alone
// does not, as no build holds them. A package with a React 18 configuration (`vitest.react18.config.ts`, as
// `pnpm test:react18` runs it) runs each of its runs there too, as CI does. A change confined to one
// package lets Vitest pick the affected test files itself (`vitest run --changed <base>`); the tests that read a
// changed file from disk instead of importing it (the exports audit, the stylesheet rules) run beside those, in a
// second run: `--changed` takes no list of files to add, so a test that both imports and reads the sources runs twice.
//
// A later package's tests import the build of the ones before it, not their sources, and a test may read its own
// package's build (`../dist/index.js`: what an app's bundler is given). So before a package's tests run, each package
// before it is built, in order, and the package itself when such a test of it runs, unless its build is known to be
// good: this command saw that build finish (it leaves a note of the time in node_modules/.cache/test-changed/), nothing
// in dist/ has changed since, and nothing the build is made from is newer: the package's own files, those of the
// packages before it, the root configuration. Anything else is built again: a build made by `pnpm build`, one that
// stopped half-way, one from before a switch of branch. `--no-build` leaves every dist alone (a docs server or an e2e
// run in this tree may be reading it) and names the builds it could not vouch for instead.
//
// A change outside packages/ counts too: the root configuration (the lockfile, the base tsconfig) for every
// package; scripts/, tests/e2e/, the workflows and the changelog for the scripts' own tests (scripts/*.test.mjs: the
// e2e pick, the workflows' steps, the release notes); a file a package's test reads from disk
// (apps/docs/src/docs.css) for that test, also when the change is that the file is gone.
// Not followed: a path with a space in it, and a link among the sources to a file elsewhere (the tree has neither).
//
// `--dry` prints what would run and why, and runs nothing.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
/** in dependency order: each package's tests import the build of those before it */
export const PKGS = ['tokens', 'core', 'react', 'a2ui'];
/** a package's second Vitest configuration, its tests in React 18 (`pnpm test:react18`), run beside its own */
export const REACT18 = 'vitest.react18.config.ts';
/** a package's Vitest configurations, at its top */
const TEST_CONFIG = /^vitest[\w.-]*\.config\.[cm]?[jt]s$/;
/** tokens has no unit tests (its build checks contrast) */
const TESTED = PKGS.filter((p) => p !== 'tokens');
/** what every package is installed, compiled and run with */
export const ROOT_CONFIG = ['.nvmrc', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', 'tsconfig.base.json'];
/* a change here can break a test of the scripts: they check the e2e pick, the runner's lists and the workflows, and
   read the changelog (the release notes), the categories' stylesheets (the e2e pick), the glossary and the
   built-in words (the glossary check) and the commit-msg hook. A script's test that comes to read another file adds
   it here */
const SCRIPTED = /^(scripts\/|tests\/e2e\/|\.github\/workflows\/|\.githooks\/|CHANGELOG\.md$|apps\/docs\/src\/css-needs\.json$|packages\/react\/src\/entries\/|docs\/glossary\.json$|packages\/(react|a2ui)\/src\/words\.ts$)/;
/* what the glossary check reads besides, and no other script's test: its own test alone (the others take a minute) */
const GLOSSARY = /^(docs\/design-language\.md$|apps\/docs\/src\/(?!(.*\/)?generated\/).*\.tsx?$)/;

/**
 * What changed, and since when. `base` is the commit where HEAD left the ref asked for (`--base`, `envBase`, or
 * `main`; HEAD itself on main), as a hash: Vitest's `--changed <base>` then compares with the same commit. `moved`
 * says that the ref has gone on since.
 * `files` is every path that differs from it in the working tree (a deleted one too, and both ends of a move), and
 * every untracked one, as git names them with -z: not quoted, whatever letters they hold.
 */
export function changed(argv = [], envBase = '', cwd = ROOT) {
  const git = (...a) => execFileSync('git', a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const i = argv.indexOf('--base');
  const asked = (i >= 0 ? argv[i + 1] : envBase) || (git('rev-parse', '--abbrev-ref', 'HEAD').trim() === 'main' ? 'HEAD' : 'main');
  let base;
  try { base = git('merge-base', asked, 'HEAD').trim(); } catch (e) {
    /* git names a ref it does not know; of two histories that never meet (a shallow clone) it says nothing */
    const said = String(e.stderr ?? '').trim().split('\n')[0];
    throw new Error(`cannot compare with ${asked}: ${said || 'no commit here is in both its history and HEAD\'s'}. Fetch it first (git fetch origin ${asked.replace(/^origin\//, '')}; in a shallow clone, git fetch --unshallow), or name another --base`);
  }
  const list = (...a) => git(...a).split('\0').filter(Boolean);
  const files = new Set([...list('diff', '--name-only', '--no-renames', '-z', base), ...list('ls-files', '--others', '--exclude-standard', '-z')]);
  return { asked, base, moved: git('rev-parse', `${asked}^{commit}`).trim() !== base, files: [...files].sort() };
}

/* a quoted path: one that starts with ./ or ../, or a file's name with an extension (join(HERE, 'exports.json')) */
const LITERAL = /(['"`])(\.{1,2}\/[\w@./-]*|[\w@-][\w@.-]*\.[a-z]{2,4})\1/g;
/* …which Vitest follows by itself when it is the specifier of an import, an export, a mock or a require */
const IMPORTED = /(?:\b(?:from|import)|\b(?:mock|doMock|unmock|importActual|importMock|require)\s*(?:<[^()]*>)?\s*\()\s*\(?\s*$/;

/**
 * The files and folders a test reads from disk, as paths from the repository's root. A path the test imports is
 * left out when it is inside the test's own package (Vitest's graph has it), and kept when it is outside (a change
 * there does not otherwise reach the package at all).
 * @param {string} file the test file, from the root (packages/react/test/exports.test.ts)
 * @param {string} text its source
 * @param {(path: string) => boolean} [exists] asked for a bare file name, which counts only when the file is there
 */
export function readsOf(file, text, exists = (at) => existsSync(join(ROOT, at))) {
  const dir = posix.dirname(file), pkg = file.split('/').slice(0, 2).join('/');
  const out = new Set();
  for (const m of text.matchAll(LITERAL)) {
    const at = posix.normalize(posix.join(dir, m[2])).replace(/\/$/, '');
    if (at === '.' || at.startsWith('..') || at === pkg) continue;   // not a path in the repository, or a whole package
    /* the package's own build is made from its sources: a change there reaches the test (the build is made first) */
    if (at === `${pkg}/dist` || at.startsWith(`${pkg}/dist/`)) { out.add(`${pkg}/src`); continue; }
    if (/(^|\/)(node_modules|dist)(\/|$)/.test(at)) continue;        // never in a change: git ignores them
    if (!m[2].startsWith('.') && !exists(at)) continue;
    if (at.startsWith(`${pkg}/`) && IMPORTED.test(text.slice(Math.max(0, m.index - 160), m.index))) continue;
    out.add(at);
  }
  return [...out].sort();
}

/** a test that reads its own package's build (`../dist/index.js`): the build must be made before it runs */
export const ownBuild = (file, text) => [...text.matchAll(LITERAL)].some((m) => {
  const pkg = file.split('/').slice(0, 2).join('/'), at = posix.normalize(posix.join(posix.dirname(file), m[2]));
  return at === `${pkg}/dist` || at.startsWith(`${pkg}/dist/`);
});

/** every test file of the packages with what it reads from disk, and whether it reads the package's own build:
    { core: [{ file, reads, build }], … }. `gone`: the changed files, so that a file a test names and the change
    deleted still counts as one it reads */
export function testsOf(root = ROOT, gone = []) {
  const out = {};
  for (const p of TESTED) {
    const dir = join(root, 'packages', p, 'test');
    out[p] = !existsSync(dir) ? [] : readdirSync(dir, { recursive: true }).map(String).map((f) => f.split('\\').join('/'))
      .filter((f) => /\.test\.tsx?$/.test(f)).sort().map((f) => {
        const file = `packages/${p}/test/${f}`;
        const text = readFileSync(join(root, file), 'utf8');
        return { file, reads: readsOf(file, text, (at) => existsSync(join(root, at)) || gone.includes(at)), build: ownBuild(file, text) };
      });
  }
  return out;
}

/** what each package's React 18 configuration reads from disk, as paths from the root: { react: [...] } */
export function reads18(root = ROOT) {
  const out = {};
  for (const p of TESTED) {
    const file = `packages/${p}/${REACT18}`;
    if (existsSync(join(root, file))) out[p] = readsOf(file, readFileSync(join(root, file), 'utf8'), (at) => existsSync(join(root, at)));
  }
  return out;
}

/**
 * What to run for a set of changed files.
 * @param {string[]} files the changed files, from the repository's root
 * @param {Record<string, { file: string, reads: string[] }[]>} tests testsOf()
 * @returns {{ packages: { pkg: string, mode: 'all' | 'changed' | 'files', why: string, extra: string[], build: boolean }[], scripts: boolean, workflows: boolean }}
 *   `packages`, in dependency order: `all` is the package's whole suite; `changed` what Vitest picks, then `extra`,
 *   the tests that read a changed file from disk (paths from the package); `files` only `extra`. `build`: a test
 *   that runs reads the package's own build, which is then made before its tests. `react18`: the React 18 run takes
 *   the whole suite (a file its configuration reads changed).
 *   `scripts`: the scripts' own tests run; `workflows`: so does the check of the workflows' run steps.
 */
export function plan(files, tests, r18 = reads18()) {
  const touched = (p) => files.some((f) => f.startsWith(`packages/${p}/`));
  /* what a package's build is made from: not its tests or their configurations, which no later package imports */
  const feeds = (p) => files.some((f) => f.startsWith(`packages/${p}/`) && !f.startsWith(`packages/${p}/test/`) && !TEST_CONFIG.test(f.slice(`packages/${p}/`.length)));
  const root = files.some((f) => ROOT_CONFIG.includes(f));
  const packages = [];
  for (const [i, p] of PKGS.entries()) {
    if (!TESTED.includes(p)) continue;
    /* a change to a package's own files outside src/ and test/ (tsconfig, manifest, build, stylesheets) can affect
       every test of it */
    const own = files.some((f) => f.startsWith(`packages/${p}/`) && !/^packages\/[^/]+\/(src|test)\//.test(f));
    const why = root ? 'the root configuration changed' : PKGS.slice(0, i).some(feeds) ? 'a package it depends on changed'
      : own ? 'its configuration or stylesheets changed' : '';
    /* `build`: a test that runs reads the package's own build, so it is made first */
    if (why) { packages.push({ pkg: p, mode: 'all', why, extra: [], build: (tests[p] ?? []).some((t) => t.build) }); continue; }
    /* a changed test file is Vitest's own pick already */
    const reading = (tests[p] ?? []).filter((t) => !files.includes(t.file) && t.reads.some((r) => files.some((f) => f === r || f.startsWith(`${r}/`))));
    const extra = reading.map((t) => t.file.slice(`packages/${p}/`.length));
    /* Vitest's pick is not known here (a change to a test's setup picks them all): any test of the package that
       reads its build may be among them */
    /* `react18`: the whole suite in React 18 too, when a file its configuration reads changed (the list of the tests
       it leaves out), which no import reaches */
    const react18 = (r18[p] ?? []).some((r) => files.some((f) => f === r || f.startsWith(`${r}/`)));
    const readsBuild = (tests[p] ?? []).some((t) => t.build);
    const build = reading.some((t) => t.build) || ((touched(p) || react18) && readsBuild);
    if (touched(p)) packages.push({ pkg: p, mode: 'changed', why: 'tests affected by the change', extra, build, react18 });
    else if (extra.length) packages.push({ pkg: p, mode: 'files', why: 'tests that read a changed file from disk', extra, build, react18 });
    else if (react18) packages.push({ pkg: p, mode: 'files', why: 'a file its React 18 configuration reads changed', extra, build, react18 });
  }
  const workflows = files.some((f) => f.startsWith('.github/workflows/') || f === 'scripts/workflow-scripts.mjs');
  return { packages, scripts: root || files.some((f) => SCRIPTED.test(f)) || (files.some((f) => GLOSSARY.test(f)) && 'glossary'), workflows };
}

/* the newest change under a folder: every file and folder in it (a folder's time moves when a file leaves it); at
   the top of a package, not its tests or their configurations, its output, its documents, or what the tools keep
   there */
function newest(dir, top = true) {
  let t = top ? 0 : statSync(dir).mtimeMs;
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (top && (['dist', 'node_modules', 'test', 'LICENSE', 'NOTICE'].includes(e.name) || e.name.startsWith('.') || e.name.endsWith('.md') || TEST_CONFIG.test(e.name))) continue;
    const at = join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newest(at, false) : lstatSync(at).mtimeMs);   /* a link by its own time, wherever it leads */
  }
  return t;
}
/** where the note of a package's last finished build is kept: outside dist/, which is what gets published */
export const noteOf = (pkg, root = ROOT) => join(root, 'node_modules/.cache/test-changed', `${pkg}.built`);
/** a build has just finished: note the time */
export function built(pkg, root = ROOT) {
  mkdirSync(dirname(noteOf(pkg, root)), { recursive: true });
  writeFileSync(noteOf(pkg, root), '');
}
/** what a package's build is made from, as it stands: the newest change in its own files, in those and the builds of the
    packages before it, and in the root configuration */
export function inputsOf(pkg, root = ROOT) {
  const dir = (p) => join(root, 'packages', p), all = PKGS.slice(0, PKGS.indexOf(pkg) + 1).filter((p) => existsSync(dir(p)));
  return [...all.map((p) => newest(dir(p))), ...all.filter((p) => p !== pkg && existsSync(join(dir(p), 'dist'))).map((p) => newest(join(dir(p), 'dist'), false)),
    ...ROOT_CONFIG.map((f) => (existsSync(join(root, f)) ? statSync(join(root, f)).mtimeMs : 0))].join(' ');
}
/**
 * Why a package's build cannot be vouched for, or '' when it can: this command saw it finish (noteOf), nothing in
 * its dist/ has changed since, and neither has anything it is made from: its own files, those of the packages
 * before it, the root configuration (whether or not the change at hand touches them). In doubt it is not good: a
 * build is cheaper than a test run against an old one.
 */
export function stale(pkg, root = ROOT) {
  const dir = (p) => join(root, 'packages', p);
  if (!existsSync(join(dir(pkg), 'dist', 'index.js'))) return 'it has no build';
  if (!existsSync(noteOf(pkg, root))) return 'its build is not one this command saw finish';
  const at = statSync(noteOf(pkg, root)).mtimeMs;
  if (newest(join(dir(pkg), 'dist'), false) > at) return 'its build has changed since this command saw one finish';
  for (const p of PKGS.slice(0, PKGS.indexOf(pkg) + 1)) {
    if (existsSync(dir(p)) && newest(dir(p)) > at) return p === pkg ? 'its build is older than its sources' : `its build is older than the sources of packages/${p}, which it is built from`;
  }
  if (ROOT_CONFIG.some((f) => existsSync(join(root, f)) && statSync(join(root, f)).mtimeMs > at)) return 'its build is older than the root configuration';
  return '';
}

/* run as the command, not imported by its test. By the file's real path: reached through a link, the path given
   differs from this module's, and the command would end at once having run nothing; with no file at all (`node -`
   reading an import from stdin) it is an import */
const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const argv = process.argv.slice(2), dry = argv.includes('--dry'), build = !argv.includes('--no-build');
  process.chdir(ROOT);
  let since;
  try { since = changed(argv, process.env.TEST_BASE); } catch (e) { console.error(`test:changed: ${e.message}`); process.exit(1); }
  const { asked, base, moved, files } = since;
  const todo = plan(files, testsOf(ROOT, files));
  console.log(`since ${asked} (${moved ? 'where this branch left it, ' : ''}${base.slice(0, 12)}): ${files.length} changed file(s)`);
  if (!todo.packages.length && !todo.scripts) { console.log('nothing a unit test or a script\'s test reads changed: nothing to run'); process.exit(0); }

  let failed = 0;
  const run = (title, cmd, args, cwd = '.') => {
    console.log(`\n> ${title}${dry ? `\n  ${cwd === '.' ? '' : `(in ${cwd}) `}${[cmd, ...args].join(' ')}` : ''}`);
    if (dry) return true;
    const r = spawnSync(cmd, args, { cwd, stdio: 'inherit' });
    /* a command that did not run at all, or was stopped, has printed nothing of its own */
    if (r.error) console.error(`test:changed: could not run ${cmd} (${r.error.message})`);
    else if (r.signal) console.error(`test:changed: ${cmd} was stopped by ${r.signal}`);
    if (r.status !== 0) failed++;
    return r.status === 0;
  };

  const last = PKGS.indexOf(todo.packages.at(-1)?.pkg);
  const unbuilt = [];                                               // a build that failed: what imports it cannot be tested
  const again = [];                                                 // built again in this run: what is built from it follows
  /* a package's build, unless it is known to be good; `who`: the tests that import it */
  const make = (p, at, who) => {
    const why = stale(p) || (again.length ? `packages/${again[0]}, which it is built from, ${build ? 'is built again' : 'is not up to date'}` : '');
    if (!why) return;
    again.push(p);
    if (!build) { console.log(`\n! ${at}: ${why}, and --no-build leaves it so: ${who} may not see the change`); return; }
    /* the note goes before the build: one that fails, whatever it left in dist/, is not vouched for next time */
    if (!dry) rmSync(noteOf(p), { force: true });
    /* a file saved while the build ran may not be in it, though it is older than the note would be: built again */
    for (let i = 0; ; i++) {
      /* what it is built from too, when that is what changed */
      if (i) for (const q of PKGS.slice(0, PKGS.indexOf(p))) if (!unbuilt.length && stale(q)) make(q, `packages/${q}`, `packages/${p}`);
      if (unbuilt.length) return;
      const from = dry ? '' : inputsOf(p);
      if (!run(`${at}: build (${i ? 'something it is made from changed as it ran' : why}, and ${who} import it)`, 'pnpm', ['run', 'build'], at)) { unbuilt.push(p); return; }
      if (dry) return;
      if (inputsOf(p) === from) { built(p); return; }
      if (i === 2) { failed++; console.error(`test:changed: ${at} kept changing as it was built`); unbuilt.push(p); return; }
    }
  };
  for (const [i, p] of PKGS.entries()) {
    const job = todo.packages.find((j) => j.pkg === p), at = `packages/${p}`;
    if (!unbuilt.length && job?.build) make(p, at, 'its own tests');
    if (unbuilt.length) {
      if (job) { failed++; console.log(`\n> ${at}: not run (${unbuilt.map((u) => `packages/${u}`).join(', ')} did not build)`); }
      continue;
    }
    /* each Vitest configuration of the package: its own, and React 18's where the package has one (CI runs both) */
    for (const [cfg, as] of [[[], ''], ...(existsSync(join(at, REACT18)) ? [[['-c', REACT18], ' in React 18']] : [])]) {
      if (cfg.length && job?.react18) { run(`${at}: all tests${as} (a file its configuration reads changed)`, 'pnpm', ['exec', 'vitest', 'run', ...cfg], at); continue; }
      if (job?.mode === 'all') run(`${at}: all tests${as} (${job.why})`, 'pnpm', ['exec', 'vitest', 'run', ...cfg], at);
      if (job?.mode === 'changed') run(`${at}: ${job.why}${as}`, 'pnpm', ['exec', 'vitest', 'run', ...cfg, '--changed', base, '--passWithNoTests'], at);
      if (job?.extra.length) run(`${at}: tests that read a changed file from disk${as}`, 'pnpm', ['exec', 'vitest', 'run', ...cfg, ...job.extra], at);
    }
    if (i >= last || job?.build) continue;                           // no later package's tests import this one's build, or it is made
    make(p, at, 'the tests of the packages after it');
  }

  if (todo.scripts === 'glossary') run('the glossary check\'s own test', 'node', ['--test', 'scripts/glossary.test.mjs']);
  else if (todo.scripts) {
    if (todo.workflows) run('the workflows: every run step parses as bash', 'node', ['scripts/workflow-scripts.mjs']);
    run("the scripts' own tests", 'node', ['--test', ...readdirSync('scripts').filter((f) => f.endsWith('.test.mjs')).sort().map((f) => `scripts/${f}`)]);
  }
  process.exit(failed ? 1 : 0);
}
