// node --test scripts/selection.test.mjs — what tests/e2e/affected.mjs picks for a pull request's CI (scripts/ci-plan.mjs),
// for the cases that once picked nothing or too little: a change no suite could be traced to must widen, never pass
// as empty. Path-level cases (--files with --base HEAD: no line of a source changes).
// The cases ask the selection itself (`select`), over one component manifest: each used to start the command, which
// builds the manifest anew, and the 41 of them took 200 s of CI's build job (#862). The command is started where it is
// what is checked: its arguments and what it prints, `--broad`, the environment it hands to git.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { manifest, parse } from './components.mjs';
import { select } from '../tests/e2e/affected.mjs';

/* the manifest of the working tree, frozen: a case that wrote to it would change what the next one reads */
const frozen = (x) => { if (x && typeof x === 'object') { Object.values(x).forEach(frozen); Object.freeze(x); } return x; };
const known = frozen(manifest());
const pick = (...files) => select({ base: 'HEAD', files, known });
/* the same through the command, `pnpm e2e:affected --json` as CI's plan runs it */
const command = (args, env = {}) => {
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--json', ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test('prose only: no suite', () => {
  const p = pick('README.md', 'docs/design-language.md', 'CHANGELOG.md');
  assert.equal(p.all, false); assert.deepEqual([...p.files, ...p.broad], []);
});
test("git's own settings (.gitignore, .gitattributes): no suite", () => {
  const p = pick('.gitignore', '.gitattributes');
  assert.equal(p.all, false); assert.deepEqual([...p.files, ...p.broad], []);
});
test('an A2UI fixture: the gallery draws it', () => assert.ok(pick('packages/a2ui/test/fixtures/v1/chat-message.json').files.includes('spec/a2ui.spec.mjs')));
test('a shared test helper: every suite that imports it, every-page ones too', () => {
  const p = pick('tests/e2e/corners-scan.mjs');
  for (const s of ['spec/a2ui.spec.mjs', 'spec/corners.spec.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
});
test('a suite gone (deleted, or renamed away): everything', () => assert.equal(pick('tests/e2e/no-such-suite.mjs').all, true));
test('the selection, the runner or CI: everything', () => {
  for (const f of ['tests/e2e/affected.mjs', 'tests/e2e/changed.mjs', 'tests/e2e/categories.mjs', 'tests/e2e/run.mjs', 'scripts/ci-plan.mjs', 'scripts/components.mjs', '.github/workflows/ci.yml']) assert.equal(pick(f).all, true, f);
  /* and by category (e2e:changed), which reads these files itself: a suite's helper would pick the suites that
     import it, changed.mjs among them, which is no suite */
  for (const f of ['tests/e2e/changed.mjs', 'tests/e2e/categories.mjs', 'tests/e2e/run.mjs']) {
    const c = JSON.parse(spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', f], { encoding: 'utf8' }).stdout);
    assert.equal(c.all, true, f); assert.deepEqual([c.files, c.broad], [[], []], f);
  }
});
/* layout needs the controls and overlays stylesheets (SplitView opens a Sheet or a Drawer): a change confined to
   one of them once left the layout suites out */
test('a stylesheet: the suites of the categories that need it too, as the Getting started guide lists them', async () => {
  const { CATS, DEPS, SHEETS, categoryOf, dependents, sheetsOf } = await import('../tests/e2e/categories.mjs');
  for (const f of ['packages/core/styles/controls.css', 'packages/core/styles/overlays.css']) {
    const p = pick(f);
    assert.equal(p.all, false, f);
    /* one suite of each category that needs it: layout, selection, data */
    for (const s of ['spec/splitview.spec.mjs', 'spec/selection.spec.mjs', 'spec/data.spec.mjs']) assert.ok(p.files.includes(s), `${f}: ${s} in ${p.files}`);
  }
  assert.ok(!pick('packages/core/styles/navigation.css').files.includes('spec/splitview.spec.mjs'));
  assert.deepEqual(dependents('controls'), ['layout', 'navigation', 'selection', 'overlays', 'feedback', 'data']);
  assert.deepEqual(dependents('overlays'), ['layout', 'navigation', 'selection', 'data']);
  /* the graph as it is meant to be, apart from the file it is read from (packages/core/css-needs.json, which the
     guide's table draws): foundation first, the others in the docs' order, and every entry of the package; data's
     needs are those of its five sheets taken together */
  assert.deepEqual(CATS, ['foundation', 'controls', 'layout', 'navigation', 'selection', 'overlays', 'feedback', 'data']);
  assert.deepEqual(DEPS, {
    controls: [], layout: ['controls', 'overlays'], navigation: ['controls', 'overlays'], selection: ['controls', 'overlays', 'layout', 'navigation'],
    overlays: ['controls'], feedback: ['controls'], data: ['layout', 'controls', 'overlays', 'selection'],
  });
  assert.deepEqual([...CATS].sort(), readdirSync('packages/react/src/entries').map((f) => f.replace(/\.tsx?$/, '')).sort());
  assert.deepEqual(sheetsOf('data'), ['charts', 'graphs', 'table', 'code', 'conversation']);
  assert.deepEqual(SHEETS.map(categoryOf), [...CATS.slice(0, -1), ...sheetsOf('data').map(() => 'data')]);
  /* a change to one of data's sheets is a change to data, and to what needs it */
  const charts = pick('packages/core/styles/charts.css');
  assert.equal(charts.all, false); assert.ok(charts.why.includes('packages/core/styles/charts.css: data'), charts.why.join('; '));
});
test('a file traced by component and one by category: both picks, joined', () => {
  const p = pick('tests/e2e/spec/link.spec.mjs', 'packages/core/styles/controls.css');
  assert.equal(p.all, false);
  assert.ok(p.files.includes('spec/link.spec.mjs'), 'the suite changed');
  assert.ok(p.files.includes('spec/number.spec.mjs'), 'a controls suite');
  assert.deepEqual(command(['--base', 'HEAD', '--files', 'tests/e2e/spec/link.spec.mjs,packages/core/styles/controls.css']), p, 'the command says the same');
});
test('a docs page: the suites that open it, and both languages', () => {
  const p = pick('apps/docs/src/pages/charts.tsx');
  for (const s of ['spec/data.spec.mjs', 'spec/i18n.spec.mjs', 'spec/matrix.spec.mjs', 'spec/axe.spec.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
});
test('core, tokens, the docs frame: everything', () => {
  for (const f of ['packages/core/src/index.ts', 'packages/tokens/src/index.ts', 'apps/docs/src/shared.tsx', 'apps/docs/src/routes.ts']) assert.equal(pick(f).all, true, f);
});
test('the runner refuses a suite it does not know', () => {
  const r = spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: 'no-such-suite.mjs' } });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /does not run: no-such-suite\.mjs/);
});
/* each of these once ran nothing and ended "all 0 suites passed" (the list mode stops where the run would) */
test('the runner refuses a run with no suite in it, and a share that is not k of n', () => {
  const run = (env) => spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: '', E2E_BROAD: '', E2E_ONLY: '', E2E_SKIP: '', E2E_SHARD: '', E2E_PAGES: '', E2E_TIMING: '', E2E_FULL: '', ...env } });
  for (const env of [{ E2E_ONLY: 'overflw' }, { E2E_ENGINES: 'webkit', E2E_BROAD: 'spec/axe.spec.mjs' }, { E2E_FILES: 'spec/link.spec.mjs', E2E_SKIP: 'spec/link.spec.mjs' }]) {
    const r = run(env);
    assert.equal(r.status, 1, JSON.stringify(env)); assert.match(r.stderr, /^no suite to run with E2E_ENGINES=/, JSON.stringify(env));
  }
  for (const shard of ['5/4', '0/4', '0/0', '2', '1/', 'a/b', '-1/4', '1.5/4', '1/99999999999999999999']) {
    const r = run({ E2E_SHARD: shard });
    assert.equal(r.status, 1, shard); assert.match(r.stderr, /^E2E_SHARD=.*: give the share as k\/n/, shard);
  }
  /* a share of a run that has suites may hold none: one suite dealt into two shares */
  const first = run({ E2E_FILES: 'spec/link.spec.mjs', E2E_SHARD: '1/2' }), second = run({ E2E_FILES: 'spec/link.spec.mjs', E2E_SHARD: '2/2' });
  assert.equal(first.status, 0, first.stderr); assert.match(first.stdout, /^1 suites, /m);
  assert.equal(second.status, 0, second.stderr); assert.match(second.stdout, /^0 suites, /m);
  /* what the filters leave is counted, not what they name: the same broad suite runs where there is Chromium */
  assert.match(run({ E2E_BROAD: 'spec/axe.spec.mjs' }).stdout, /^1 suites, /m);
  assert.match(run({ E2E_SHARD: '4/4' }).stdout, /^[1-9]\d* suites, /m);
});
/* the list is the run: what one prints the other starts, the timing suites too, by the share's numbers */
test('the runner lists what it would run: the timing suites with the first share, and not one that is skipped', () => {
  const run = (env) => spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: '', E2E_BROAD: '', E2E_ONLY: '', E2E_SKIP: '', E2E_SHARD: '', E2E_PAGES: '', E2E_TIMING: '', E2E_FULL: '', ...env } });
  const TIMING = /^ *\d+s  arrival timing per personality/m, whole = run({});
  assert.equal(whole.status, 0, whole.stderr); assert.match(whole.stdout, TIMING);
  assert.doesNotMatch(run({ E2E_TIMING: '0' }).stdout, TIMING);
  assert.doesNotMatch(run({ E2E_SKIP: 'timing.mjs' }).stdout, TIMING);
  assert.match(run({ E2E_SHARD: '1/4' }).stdout, TIMING);
  assert.doesNotMatch(run({ E2E_SHARD: '2/4' }).stdout, TIMING);
  /* a share is its numbers: 01/1 is the whole run, as 1/1 is */
  assert.equal(run({ E2E_SHARD: '01/1' }).stdout, whole.stdout);
  /* more shares than suites: the first ones hold a suite each, the rest none */
  const count = Number(/^(\d+) suites, /m.exec(run({ E2E_TIMING: '0' }).stdout)[1]);
  assert.match(run({ E2E_TIMING: '0', E2E_SHARD: `${count}/4294967296` }).stdout, /^1 suites, /m);
  const past = run({ E2E_TIMING: '0', E2E_SHARD: `${count + 1}/4294967296` });
  assert.equal(past.status, 0, past.stderr); assert.match(past.stdout, /^0 suites, /m);
  /* the performance suite, asked for by name (`pnpm perf`), is listed; skipped as well, nothing is left */
  assert.match(run({ E2E_FILES: 'perf.mjs' }).stdout, /performance \(Chromium, CPU ×4\)\n1 suites, /);
  const none = run({ E2E_FILES: 'perf.mjs', E2E_SKIP: 'perf.mjs' });
  assert.equal(none.status, 1); assert.match(none.stderr, /^no suite to run with /);
});

/* the pages the suites that walk every page walk (E2E_PAGES): only the pages a change reaches, and every page
   whenever that is not known */
test('a docs page: the suites that walk every page walk only its routes', () => {
  assert.deepEqual(pick('apps/docs/src/pages/charts.tsx').pages, ['charts']);
  /* a module several routes show: every one of them */
  const p = pick('apps/docs/src/pages/components.tsx');
  for (const r of ['buttons', 'inputs', 'navigation', 'lists', 'overlays']) assert.ok(p.pages.includes(r), `${r} in ${p.pages}`);
  /* an example: the pages that show it */
  assert.deepEqual(pick('apps/docs/src/examples/charts-line.tsx').pages, ['charts']);
  assert.deepEqual(pick('apps/docs/src/pages/charts.tsx', 'apps/docs/src/pages/table.tsx').pages, ['charts', 'table']);
  /* an example a page file imports: every route of that file (its module code runs on each), not only its demo's */
  for (const r of ['buttons', 'inputs', 'navigation', 'lists', 'overlays']) assert.ok(pick('apps/docs/src/examples/buttons-variants.tsx').pages.includes(r), r);
  /* an A2UI fixture beside a page: the pages that draw the fixtures too */
  assert.deepEqual(pick('apps/docs/src/pages/charts.tsx', 'packages/a2ui/test/fixtures/v1/chat-message.json').pages, ['a2ui', 'charts', 'lab']);
});
test('every page: the docs frame, a stylesheet, a fallback, a suite that walks pages or its helper, --broad', () => {
  for (const f of ['apps/docs/src/shared.tsx', 'packages/core/styles/controls.css', 'packages/react/src/no-such-file.tsx', 'tests/e2e/spec/matrix.spec.mjs', 'tests/e2e/spec/focus.spec.mjs', 'tests/e2e/corners-scan.mjs']) {
    const p = pick(f, 'apps/docs/src/pages/charts.tsx');
    assert.equal(p.pages, null, `${f}: ${p.pages}`);
  }
  assert.equal(command(['--broad', '--base', 'HEAD', '--files', 'apps/docs/src/pages/charts.tsx']).pages, null, '--broad');
});
test('the runner refuses a page it does not know, and deals the sharded suites by the pages', () => {
  const list = (pages) => spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: 'spec/sweep.spec.mjs,spec/matrix.spec.mjs', E2E_PAGES: pages } });
  const bad = list('charts,no-such-page');
  assert.notEqual(bad.status, 0); assert.match(bad.stderr, /E2E_PAGES names pages .* does not have: no-such-page/);
  const one = list('charts'), all = list('');
  assert.equal(one.status, 0, one.stderr);
  assert.match(one.stdout, /every control, there and back · chromium 1\/1/);
  assert.doesNotMatch(one.stdout, /there and back · chromium 2\//);
  assert.match(all.stdout, /every control, there and back · chromium 6\/6/);
  const secs = (x) => +/~(\d+)s of suite time/.exec(x.stdout)[1];
  assert.ok(secs(one) < secs(all) / 3, `${secs(one)}s narrowed, ${secs(all)}s every page`);
});

/* changes that are not components, traced rather than running everything */
test('the reference\'s option tables: the suites that open the reference, walking its pages, not everything', () => {
  const p = pick('apps/docs/src/generated/props.json');
  assert.equal(p.all, false);
  for (const s of ['spec/i18n.spec.mjs', 'spec/site.spec.mjs', 'spec/sidebar.spec.mjs', 'spec/link.spec.mjs', 'spec/matrix.spec.mjs', 'spec/axe.spec.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
  assert.ok(!p.files.includes('spec/css-split.spec.mjs'), 'css-split walks the gallery only');
  assert.deepEqual(p.pages, ['reference']);
  assert.deepEqual(pick('apps/docs/src/generated/props.json', 'apps/docs/src/pages/charts.tsx').pages, ['charts', 'reference']);
});
test('E2E_PAGES=reference: the walk holds the reference\'s pages and no gallery page; the sweep still gets a share', () => {
  const walk = (pages) => spawnSync('node', ['--input-type=module', '-e', "const m = await import('./tests/e2e/pages.mjs'); console.log(JSON.stringify(m.WALK.map((w) => w.id)))"], { encoding: 'utf8', env: { ...process.env, E2E_PAGES: pages } });
  const ref = JSON.parse(walk('reference').stdout);
  assert.ok(ref.length > 1 && ref.every((id) => id.startsWith('reference')), `${ref}`);
  assert.deepEqual(JSON.parse(walk('charts').stdout), ['charts'], 'no reference unless named');
  const list = spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: 'spec/sweep.spec.mjs,spec/matrix.spec.mjs', E2E_PAGES: 'reference' } });
  assert.equal(list.status, 0, list.stderr);
  assert.match(list.stdout, /every control, there and back · chromium 1\/1/);
  /* the estimate that sizes the jobs counts the reference's pages: more than the 5 s of a suite that walks nothing */
  assert.ok(+/(\d+)s\s+render matrix · chromium 1\/3/.exec(list.stdout)[1] > 5, list.stdout);
});
test('@satin-glass/a2ui: the pages that draw it, its suite and both languages', () => {
  const p = pick('packages/a2ui/src/components/layout.tsx');
  assert.equal(p.all, false);
  for (const s of ['spec/a2ui.spec.mjs', 'spec/i18n.spec.mjs', 'spec/matrix.spec.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
  assert.deepEqual(p.pages, ['a2ui', 'lab']);
});
test('a workflow that runs no suite: nothing; one that does: everything', () => {
  const p = pick('.github/workflows/pages.yml', '.github/workflows/publish-release.yml');
  assert.equal(p.all, false); assert.deepEqual([...p.files, ...p.broad], []);
  assert.equal(pick('.github/workflows/nightly.yml').all, true);
});
test('the nightly axe scan (nightly-axe.yml): the suite it runs, on every page', () => {
  const p = pick('.github/workflows/nightly-axe.yml');
  assert.equal(p.all, false); assert.deepEqual([...p.files, ...p.broad], ['spec/axe.spec.mjs']); assert.equal(p.pages, null);
  assert.match(p.everyPage, /nightly axe scan/);
});
/* a script no page or suite reads once picked every suite; one the docs build runs still reaches its pages */
test('a script: nothing when no page or suite reads it, the reference for its specs, everything otherwise', () => {
  for (const f of ['scripts/check-commits.mjs', 'scripts/glossary.mjs', 'scripts/release-notes.mjs', 'scripts/test-changed.mjs', 'scripts/workflow-scripts.mjs', 'scripts/docs-props.mjs', 'scripts/selection.test.mjs']) {
    const p = pick(f);
    assert.equal(p.all, false, f); assert.deepEqual([...p.files, ...p.broad], [], f);
  }
  /* the reference's specs and its tokens: the same suites and pages as its option tables */
  const t = pick('apps/docs/src/generated/props.json');
  for (const f of ['scripts/docs-specs.mjs', 'scripts/docs-tokens.mjs']) {
    const s = pick(f);
    assert.equal(s.all, false, f); assert.ok(s.files.length + s.broad.length > 0, f);
    assert.deepEqual([s.files, s.broad, s.pages], [t.files, t.broad, t.pages], f); assert.deepEqual(s.pages, ['reference'], f);
  }
  assert.equal(pick('scripts/manifests.mjs').all, true);
});
test('run.mjs: a change that only registers new suites picks them; any other change is not recognised', async () => {
  const { addedSuites } = await import('./suite-registration.mjs');
  const { readFileSync } = await import('node:fs');
  const base = readFileSync(new URL('../tests/e2e/run.mjs', import.meta.url), 'utf8');
  const anchor = "perEngine(checks, 'prose', 'spec/prose.spec.mjs');";
  assert.ok(base.includes(anchor));
  const reg = base.replace(anchor, `${anchor}\n/* a new suite */\nperEngine(checks, 'new thing', 'new-thing.mjs');`);
  assert.deepEqual(addedSuites(base, reg), ['new-thing.mjs']);
  assert.deepEqual(addedSuites(base, base.replace(anchor, `${anchor}\nperEngine(motion, 'two', 'two.mjs');`)), ['two.mjs'], 'without a comment');
  assert.equal(addedSuites(base, base), null, 'nothing added');
  assert.equal(addedSuites(base, reg.replace("'spec/blur-budget.spec.mjs': 0.8", "'spec/blur-budget.spec.mjs': 0.7")), null, 'a number of the runner changed too');
  assert.equal(addedSuites(base, reg.replace("process.env.E2E_RETRY !== '0'", "process.env.E2E_RETRY !== '1'")), null, 'the runner changed too');
  assert.equal(addedSuites(base, base.replace(anchor, `perEngine(checks, 'prose', 'prose2.mjs');`)), null, 'a suite replaced');
  assert.equal(addedSuites(base, `${reg}\nif (x) checks.push(['n', 'new-thing.mjs', {}]);`), null, 'the new suite named elsewhere too');
  assert.equal(addedSuites(base, base.replace(anchor, `${anchor}\nperEngine(checks, 'p', 'spec/prose.spec.mjs');`)), null, 'a suite the base already runs');
  assert.equal(addedSuites(base, reg.replace("'spec/overflow.spec.mjs', {", "'overflow .mjs', {")), null, 'a space put into a file name');
  /* a Playwright Test spec (tests/e2e/spec, #60), registered the same way by its path */
  const spec = base.replace(anchor, `${anchor}\nperEngine(checks, 'new spec', 'spec/new-thing.spec.mjs');`);
  assert.deepEqual(addedSuites(base, spec), ['spec/new-thing.spec.mjs'], 'a spec');
  assert.equal(addedSuites(base, spec.replace("'spec/blur-budget.spec.mjs': 0.8", "'spec/blur-budget.spec.mjs': 0.7")), null, 'a spec, and a number of the runner changed too');
  assert.equal(addedSuites(base, base.replace("'spec/edge.spec.mjs');", "'spec/edge2.spec.mjs');")), null, 'a spec replaced');
  /* and through affected.mjs, against a commit (the working tree is the head) */
  assert.equal(pick('tests/e2e/run.mjs').all, true, 'run.mjs as it is: everything');
});

/* the suites moved to Playwright Test (tests/e2e/spec, #60): named spec/<name>.spec.mjs by the selection and the runner */
const SPEC = 'spec/edge.spec.mjs';
/* every spec there is: what a change to their harness picks */
const SPECS = ['spec/a2ui-agent.spec.mjs', 'spec/a2ui-satin.spec.mjs', 'spec/a2ui.spec.mjs', 'spec/attachment.spec.mjs', 'spec/axe.spec.mjs', 'spec/blur-budget.spec.mjs', 'spec/calendar-heatmap.spec.mjs', 'spec/calendar-swipe.spec.mjs', 'spec/chart-marks.spec.mjs', 'spec/charts-review.spec.mjs', 'spec/code.spec.mjs', 'spec/composer-dock.spec.mjs', 'spec/composer-motion.spec.mjs', 'spec/composer-suggestions.spec.mjs', 'spec/composer.spec.mjs', 'spec/conversation-example.spec.mjs', 'spec/corners.spec.mjs', 'spec/css-split.spec.mjs', 'spec/data.spec.mjs', 'spec/datetime.spec.mjs', 'spec/density.spec.mjs', 'spec/diffview.spec.mjs', 'spec/display.spec.mjs', SPEC, 'spec/focus.spec.mjs', 'spec/forced-colours.spec.mjs', 'spec/grid.spec.mjs', 'spec/heatmap.spec.mjs', 'spec/i18n.spec.mjs', 'spec/interact.spec.mjs', 'spec/keyvalue.spec.mjs', 'spec/link.spec.mjs', 'spec/logview.spec.mjs', 'spec/look-review.spec.mjs', 'spec/matrix.spec.mjs', 'spec/message.spec.mjs', 'spec/messagelist.spec.mjs', 'spec/number.spec.mjs', 'spec/overflow.spec.mjs', 'spec/parts.spec.mjs', 'spec/picker-sheet.spec.mjs', 'spec/pickers.spec.mjs', 'spec/print.spec.mjs', 'spec/prose.spec.mjs', 'spec/range.spec.mjs', 'spec/reduce-motion.spec.mjs', 'spec/reference-states.spec.mjs', 'spec/release-velocity.spec.mjs', 'spec/requests.spec.mjs', 'spec/ribbonchart.spec.mjs', 'spec/ring-contrast.spec.mjs', 'spec/rtl-mixed.spec.mjs', 'spec/rtl.spec.mjs', 'spec/scroll-area.spec.mjs', 'spec/selection.spec.mjs', 'spec/sequencechart.spec.mjs', 'spec/settings.spec.mjs', 'spec/shadow-root.spec.mjs', 'spec/sidebar.spec.mjs', 'spec/site.spec.mjs', 'spec/sources.spec.mjs', 'spec/spanchart.spec.mjs', 'spec/splitview.spec.mjs', 'spec/states.spec.mjs', 'spec/statusbar.spec.mjs', 'spec/stream.spec.mjs', 'spec/sweep.spec.mjs', 'spec/table-children.spec.mjs', 'spec/table-details.spec.mjs', 'spec/table-groups.spec.mjs', 'spec/table-widths.spec.mjs', 'spec/target-size.spec.mjs', 'spec/tasklist.spec.mjs', 'spec/text-spacing.spec.mjs', 'spec/textarea.spec.mjs', 'spec/toast-clear.spec.mjs', 'spec/toast-pile.spec.mjs', 'spec/toolcall.spec.mjs', 'spec/touch-sizes.spec.mjs', 'spec/touch.spec.mjs', 'spec/transitiongraph.spec.mjs', 'spec/treeview.spec.mjs', 'spec/v05.spec.mjs', 'spec/v06.spec.mjs', 'spec/versions.spec.mjs', 'spec/visual.spec.mjs', 'spec/wheel-motion.spec.mjs', 'spec/workspace.spec.mjs'];
const listed = (env) => spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_BROAD: '', E2E_PAGES: '', ...env } });
test('a spec changed: that spec alone, walking every page', () => {
  const p = pick(`tests/e2e/${SPEC}`);
  assert.equal(p.all, false); assert.deepEqual(p.files, [SPEC]);
  assert.equal(p.pages, null, 'it walks every page (it imports PAGES from ../pages.mjs)');
  assert.equal(pick(`tests/e2e/${SPEC}`, 'apps/docs/src/pages/charts.tsx').pages, null);
});
test('Playwright Test\'s settings, fixtures or reporter changed: every spec, nothing else', () => {
  for (const f of ['tests/e2e/playwright.config.mjs', 'tests/e2e/fixtures.mjs', 'tests/e2e/line-reporter.mjs']) {
    const p = pick(f);
    assert.equal(p.all, false, f); assert.deepEqual(p.files, SPECS, f); assert.deepEqual(p.broad, [], f);
    /* and by category (e2e:changed): the same */
    const c = JSON.parse(spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', f], { encoding: 'utf8' }).stdout);
    assert.equal(c.all, false, f); assert.deepEqual(c.files, SPECS, f);
  }
});
test('a spec that covers every page (`covers: *`): once, every page, for a change by category; with --broad', () => {
  const p = pick('packages/core/styles/controls.css');
  assert.ok(p.broad.includes(SPEC), `${SPEC} in ${p.broad}`);
  assert.ok(select({ base: 'HEAD', files: ['apps/docs/src/pages/charts.tsx'], wantBroad: true, known }).files.includes(SPEC), '--broad');
  const c = JSON.parse(spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', 'packages/core/styles/controls.css'], { encoding: 'utf8' }).stdout);
  assert.ok(c.broad.includes(SPEC), `e2e:changed: ${c.broad}`);
});
test('a spec in the runner\'s plan: its estimate, scaled by the pages walked (E2E_PAGES)', () => {
  const secs = (x) => +new RegExp(`(\\d+)s\\s+edge cases · chromium$`, 'm').exec(x.stdout)?.[1];
  const all = listed({ E2E_FILES: SPEC }), one = listed({ E2E_FILES: SPEC, E2E_PAGES: 'charts' });
  assert.equal(all.status, 0, all.stderr); assert.equal(one.status, 0, one.stderr);
  const time = JSON.parse(readFileSync('tests/e2e/times.json', 'utf8'))['edge cases'].chromium;
  assert.equal(secs(all), time, all.stdout);
  assert.ok(secs(one) < secs(all) && secs(one) > 0.8 * time, `${secs(one)}s narrowed, ${secs(all)}s every page`);
});
/* spec/axe-open.spec.mjs runs only in the nightly axe workflow, by its name: it has no `covers:` line, and both commands
   leave it out, though a helper it shares with an ordinary suite has changed, or the harness, or it itself */
test('a suite for the nightly run alone is never picked, by either command', () => {
  const byCategory = (f) => { const r = spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', f], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout); };
  for (const [f, files] of [['tests/e2e/axe.mjs', ['spec/axe.spec.mjs']], ['tests/e2e/spec/axe-open.spec.mjs', []], ['tests/e2e/fixtures.mjs', SPECS], ['tests/e2e/timing-mark.mjs', SPECS]])
    for (const p of [byCategory(f), pick(f)]) { assert.equal(p.all, false, f); assert.deepEqual(p.files, files, `${p.how}: ${f}`); }
});

test('what the selection picks, the runner runs: a spec and its harness', () => {
  for (const f of [`tests/e2e/${SPEC}`, 'tests/e2e/fixtures.mjs']) {
    const p = pick(f), l = listed({ E2E_FILES: p.files.join(','), E2E_BROAD: p.broad.join(','), E2E_CHANGED: '1' });
    assert.equal(l.status, 0, l.stderr);
    assert.match(l.stdout, /^\s*\d+s\s+edge cases · chromium$/m, f);
    /* a spec the runner splits (into shares, or a second language) is listed more than once: never fewer than picked */
    const n = +/^(\d+) suites, /m.exec(l.stdout)?.[1];
    assert.ok(n >= p.files.length, `${n} suites listed for ${p.files.length} picked (${f})`);
  }
  /* the manifest names it as the runner does */
  const m = spawnSync('node', ['scripts/components.mjs', '--show', 'Tag'], { encoding: 'utf8' });
  assert.match(m.stdout, /"spec\/edge\.spec\.mjs"/);
});

test('a spec that takes only the guides\' list from pages.mjs walks no pages', () => {
  assert.deepEqual(pick('tests/e2e/spec/site.spec.mjs', 'apps/docs/src/pages/charts.tsx').pages, ['charts']);
});

/* the visual baselines (tests/e2e/spec/visual.spec.mjs, #38): its pictures, the docs frame and the overlays pick it; it
   takes only ALL_PAGES from pages.mjs, to check its routes, so it walks no pages and E2E_PAGES leaves it whole */
const VISUAL = 'spec/visual.spec.mjs';
const PNG = 'tests/e2e/spec/__screenshots__/linux-chromium/header-1280-ko-light.png';
test('a baseline picture alone: the spec that compares it, nothing else', () => {
  const p = pick(PNG);
  assert.equal(p.all, false); assert.deepEqual(p.files, [VISUAL]); assert.deepEqual(p.broad, []);
  const c = JSON.parse(spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', PNG], { encoding: 'utf8' }).stdout);
  assert.equal(c.all, false); assert.deepEqual(c.files, [VISUAL]);
  const l = listed({ E2E_FILES: p.files.join(','), E2E_CHANGED: '1' });
  assert.equal(l.status, 0, l.stderr);
  assert.match(l.stdout, /^\s*\d+s\s+visual baselines · chromium$/m); assert.match(l.stdout, /^1 suites, /m);
});
test('the docs frame (frame.tsx, docs.css): the visual baselines run, with everything', () => {
  for (const f of ['apps/docs/src/frame.tsx', 'apps/docs/src/docs.css']) { const p = pick(f); assert.ok(p.all || p.files.includes(VISUAL), f); }
});
test('the overlays: their stylesheet, their components and the pages that show them pick the visual baselines', () => {
  assert.ok(pick('packages/core/styles/overlays.css').files.includes(VISUAL), 'overlays.css');
  for (const f of ['apps/docs/src/pages/components.tsx', 'apps/docs/src/pages/showcase.tsx']) assert.ok(pick(f).files.includes(VISUAL), f);
  const m = { routes: known.suiteRoutes[VISUAL], of: Object.keys(known.exports).filter((n) => known.exports[n].suites.includes(VISUAL)) };
  for (const n of ['Dialog', 'Sheet', 'ActionSheet', 'Drawer', 'Menu', 'Popover', 'Toaster', 'useToast', 'Glass']) assert.ok(m.of.includes(n), `${n} in ${m.of}`);
  assert.deepEqual(m.routes, ['charts', 'conversation', 'lab', 'overlays', 'showcase', 'table'], 'the routes it opens, not every page');
});
test('ALL_PAGES alone is not a walk: the visual spec picked does not widen the pages others walk', () => {
  assert.deepEqual(pick(`tests/e2e/${VISUAL}`, 'apps/docs/src/pages/charts.tsx').pages, ['charts']);
  const all = listed({ E2E_FILES: VISUAL }), one = listed({ E2E_FILES: VISUAL, E2E_PAGES: 'charts' });
  assert.equal(all.status, 0, all.stderr); assert.equal(one.status, 0, one.stderr);
  const secs = (x) => +/(\d+)s\s+visual baselines/.exec(x.stdout)?.[1];
  for (const x of [all, one]) assert.ok(Number.isFinite(secs(x)) && secs(x) > 0, `an estimate in ${x.stdout}`);
  assert.equal(secs(one), secs(all), 'E2E_PAGES leaves its estimate');
});
/* a real line of an export changed: a base made for the test (HEAD with that one line edited, written as git objects
   through an index of its own; the working tree and the repository's index are left alone), against the working tree */
const lineChanged = (file, from, to, more) => {
  /* an index of its own, and an author for the commit object (a CI runner has no git identity) */
  const env = { ...process.env, GIT_INDEX_FILE: join(mkdtempSync(join(tmpdir(), 'selection-')), 'index'), GIT_AUTHOR_NAME: 'selection.test', GIT_AUTHOR_EMAIL: 'selection.test@localhost', GIT_COMMITTER_NAME: 'selection.test', GIT_COMMITTER_EMAIL: 'selection.test@localhost' };
  const git = (args, input) => { const r = spawnSync('git', args, { encoding: 'utf8', env, input }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const text = readFileSync(file, 'utf8');
  assert.equal(text.split(from).length, 2, `${from} once in ${file}`);
  const blob = git(['hash-object', '-w', '--stdin'], text.replace(from, to));
  git(['read-tree', 'HEAD']); git(['update-index', '--cacheinfo', `100644,${blob},${file}`]);
  const base = git(['commit-tree', git(['write-tree']), '-p', 'HEAD', '-m', 'selection.test: one line changed']);
  /* with settings for git in the environment, the command is started with them */
  return more ? command(['--base', base, '--files', file], more) : select({ base, files: [file], known });
};
test('an export its pictures show, changed by a line: the visual baselines run (MenuSeparator, Select)', () => {
  const sep = lineChanged('packages/react/src/overlays.tsx', `className={cx('sg-menu__sep', className)} role="separator" />`, `className={cx('sg-menu__sep', className)} role="separator" hidden />`);
  /* also where this clone's attributes say the file is not text */
  const attributes = join(mkdtempSync(join(tmpdir(), 'selection-')), 'attributes'); writeFileSync(attributes, '*.tsx -diff\n');
  const asBinary = lineChanged('packages/react/src/overlays.tsx', `className={cx('sg-menu__sep', className)} role="separator" />`, `className={cx('sg-menu__sep', className)} role="separator" hidden />`, { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.attributesFile', GIT_CONFIG_VALUE_0: attributes });
  assert.deepEqual(asBinary.files, sep.files, 'the same pick');
  assert.equal(sep.all, false, 'traced, not everything'); assert.ok(sep.files.includes(VISUAL), `MenuSeparator: ${sep.files}`);
  const sel = lineChanged('packages/react/src/select.tsx', 'const words = useMessages(), lang = useWordLang(), placeholder = placeholderProp ?? words.selectPlaceholder;', 'const words = useMessages(), placeholder = placeholderProp || words.selectPlaceholder;');
  assert.equal(sel.all, false, 'traced, not everything'); assert.ok(sel.files.includes(VISUAL), `Select: ${sel.files}`);
});

test('a line with a comment and code on it is code: only one that holds nothing else is passed over', () => {
  const { commentLines } = parse('x.tsx', ["/* a header", "   of two lines */", "const a = 1;", "/* why */ start();", "// alone", "/* more", "*/ const b = a;", ""].join('\n'));
  assert.deepEqual([...commentLines].sort(), [1, 2, 5, 6]);
});
