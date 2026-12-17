// node --test scripts/selection.test.mjs — what tests/e2e/affected.mjs picks for a pull request's CI (scripts/ci-plan.mjs),
// for the cases that once picked nothing or too little: a change no suite could be traced to must widen, never pass
// as empty. Path-level cases (--files with --base HEAD: no line of a source changes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const pick = (...files) => {
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--json', '--base', 'HEAD', '--files', files.join(',')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test('prose only: no suite', () => {
  const p = pick('README.md', 'docs/design-language.md', 'CHANGELOG.md');
  assert.equal(p.all, false); assert.deepEqual([...p.files, ...p.broad], []);
});
test('an A2UI fixture: the gallery draws it', () => assert.ok(pick('packages/a2ui/test/fixtures/v1/chat-message.json').files.includes('spec/a2ui.spec.mjs')));
test('a shared test helper: every suite that imports it, every-page ones too', () => {
  const p = pick('tests/e2e/corners-scan.mjs');
  for (const s of ['spec/a2ui.spec.mjs', 'spec/corners.spec.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
});
test('a suite gone (deleted, or renamed away): everything', () => assert.equal(pick('tests/e2e/no-such-suite.mjs').all, true));
test('the selection, the runner or CI: everything', () => {
  for (const f of ['tests/e2e/affected.mjs', 'tests/e2e/changed.mjs', 'tests/e2e/run.mjs', 'scripts/ci-plan.mjs', 'scripts/components.mjs', '.github/workflows/ci.yml']) assert.equal(pick(f).all, true, f);
});
test('a file traced by component and one by category: both picks, joined', () => {
  const p = pick('tests/e2e/spec/link.spec.mjs', 'packages/core/styles/controls.css');
  assert.equal(p.all, false);
  assert.ok(p.files.includes('spec/link.spec.mjs'), 'the suite changed');
  assert.ok(p.files.includes('spec/number.spec.mjs'), 'a controls suite');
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
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--json', '--broad', '--base', 'HEAD', '--files', 'apps/docs/src/pages/charts.tsx'], { encoding: 'utf8' });
  assert.equal(JSON.parse(r.stdout).pages, null, '--broad');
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
test('run.mjs: a change that only registers new suites picks them; any other change is not recognised', async () => {
  const { addedSuites } = await import('./suite-registration.mjs');
  const { readFileSync } = await import('node:fs');
  const base = readFileSync(new URL('../tests/e2e/run.mjs', import.meta.url), 'utf8');
  const anchor = "perEngine(checks, 'prose', 'spec/prose.spec.mjs');";
  assert.ok(base.includes(anchor));
  const reg = base.replace(anchor, `${anchor}\n/* a new suite */\nperEngine(checks, 'new thing', 'new-thing.mjs');`).replace("'spec/prose.spec.mjs': 6,", "'spec/prose.spec.mjs': 6, 'new-thing.mjs': 9,");
  assert.deepEqual(addedSuites(base, reg), ['new-thing.mjs']);
  assert.deepEqual(addedSuites(base, base.replace(anchor, `${anchor}\nperEngine(motion, 'two', 'two.mjs');`)), ['two.mjs'], 'without an estimate');
  assert.equal(addedSuites(base, base), null, 'nothing added');
  assert.equal(addedSuites(base, reg.replace("'spec/settings.spec.mjs': 4", "'spec/settings.spec.mjs': 5")), null, 'an estimate changed too');
  assert.equal(addedSuites(base, reg.replace("process.env.E2E_RETRY !== '0'", "process.env.E2E_RETRY !== '1'")), null, 'the runner changed too');
  assert.equal(addedSuites(base, base.replace(anchor, `perEngine(checks, 'prose', 'prose2.mjs');`)), null, 'a suite replaced');
  assert.equal(addedSuites(base, `${reg}\nif (x) checks.push(['n', 'new-thing.mjs', {}]);`), null, 'the new suite named elsewhere too');
  assert.equal(addedSuites(base, base.replace(anchor, `${anchor}\nperEngine(checks, 'p', 'spec/prose.spec.mjs');`)), null, 'a suite the base already runs');
  assert.equal(addedSuites(base, reg.replace("'spec/overflow.spec.mjs', {", "'overflow .mjs', {")), null, 'a space put into a file name');
  /* a Playwright Test spec (tests/e2e/spec, #60), registered the same way by its path */
  const spec = base.replace(anchor, `${anchor}\nperEngine(checks, 'new spec', 'spec/new-thing.spec.mjs');`).replace("'spec/prose.spec.mjs': 6,", "'spec/prose.spec.mjs': 6, 'spec/new-thing.spec.mjs': 9,");
  assert.deepEqual(addedSuites(base, spec), ['spec/new-thing.spec.mjs'], 'a spec');
  assert.equal(addedSuites(base, spec.replace("'spec/settings.spec.mjs': 4", "'spec/settings.spec.mjs': 5")), null, 'a spec, and an estimate changed too');
  assert.equal(addedSuites(base, base.replace("'spec/edge.spec.mjs');", "'spec/edge2.spec.mjs');")), null, 'a spec replaced');
  /* and through affected.mjs, against a commit (the working tree is the head) */
  assert.equal(pick('tests/e2e/run.mjs').all, true, 'run.mjs as it is: everything');
});

/* the suites moved to Playwright Test (tests/e2e/spec, #60): named spec/<name>.spec.mjs by the selection and the runner */
const SPEC = 'spec/edge.spec.mjs';
/* every spec there is: what a change to their harness picks */
const SPECS = ['spec/a2ui-agent.spec.mjs', 'spec/a2ui-satin.spec.mjs', 'spec/a2ui.spec.mjs', 'spec/attachment.spec.mjs', 'spec/axe.spec.mjs', 'spec/blur-budget.spec.mjs', 'spec/code.spec.mjs', 'spec/composer-dock.spec.mjs', 'spec/composer-motion.spec.mjs', 'spec/composer.spec.mjs', 'spec/conversation-example.spec.mjs', 'spec/corners.spec.mjs', 'spec/css-split.spec.mjs', 'spec/data.spec.mjs', 'spec/datetime.spec.mjs', 'spec/diffview.spec.mjs', 'spec/display.spec.mjs', SPEC, 'spec/focus.spec.mjs', 'spec/forced-colours.spec.mjs', 'spec/grid.spec.mjs', 'spec/heatmap.spec.mjs', 'spec/i18n.spec.mjs', 'spec/interact.spec.mjs', 'spec/keyvalue.spec.mjs', 'spec/link.spec.mjs', 'spec/logview.spec.mjs', 'spec/matrix.spec.mjs', 'spec/message.spec.mjs', 'spec/messagelist.spec.mjs', 'spec/number.spec.mjs', 'spec/overflow.spec.mjs', 'spec/parts.spec.mjs', 'spec/pickers.spec.mjs', 'spec/prose.spec.mjs', 'spec/range.spec.mjs', 'spec/reduce-motion.spec.mjs', 'spec/release-velocity.spec.mjs', 'spec/requests.spec.mjs', 'spec/ring-contrast.spec.mjs', 'spec/rtl.spec.mjs', 'spec/selection.spec.mjs', 'spec/sequencechart.spec.mjs', 'spec/settings.spec.mjs', 'spec/shadow-root.spec.mjs', 'spec/sidebar.spec.mjs', 'spec/site.spec.mjs', 'spec/sources.spec.mjs', 'spec/spanchart.spec.mjs', 'spec/splitview.spec.mjs', 'spec/statusbar.spec.mjs', 'spec/stream.spec.mjs', 'spec/sweep.spec.mjs', 'spec/target-size.spec.mjs', 'spec/tasklist.spec.mjs', 'spec/textarea.spec.mjs', 'spec/toast-clear.spec.mjs', 'spec/toolcall.spec.mjs', 'spec/touch.spec.mjs', 'spec/transitiongraph.spec.mjs', 'spec/treeview.spec.mjs', 'spec/v05.spec.mjs', 'spec/v06.spec.mjs', 'spec/versions.spec.mjs', 'spec/visual.spec.mjs', 'spec/wheel-motion.spec.mjs', 'spec/workspace.spec.mjs'];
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
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--json', '--broad', '--base', 'HEAD', '--files', 'apps/docs/src/pages/charts.tsx'], { encoding: 'utf8' });
  assert.ok(JSON.parse(r.stdout).files.includes(SPEC), '--broad');
  const c = JSON.parse(spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', 'packages/core/styles/controls.css'], { encoding: 'utf8' }).stdout);
  assert.ok(c.broad.includes(SPEC), `e2e:changed: ${c.broad}`);
});
test('a spec in the runner\'s plan: its estimate, scaled by the pages walked (E2E_PAGES)', () => {
  const secs = (x) => +new RegExp(`(\\d+)s\\s+edge cases · chromium$`, 'm').exec(x.stdout)?.[1];
  const all = listed({ E2E_FILES: SPEC }), one = listed({ E2E_FILES: SPEC, E2E_PAGES: 'charts' });
  assert.equal(all.status, 0, all.stderr); assert.equal(one.status, 0, one.stderr);
  assert.equal(secs(all), 75, all.stdout);
  assert.ok(secs(one) < secs(all) && secs(one) > 60, `${secs(one)}s narrowed, ${secs(all)}s every page`);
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
  const m = JSON.parse(spawnSync('node', ['--input-type=module', '-e', "const { manifest } = await import('./scripts/components.mjs'); const m = manifest(); console.log(JSON.stringify({ routes: m.suiteRoutes['spec/visual.spec.mjs'], of: Object.keys(m.exports).filter((n) => m.exports[n].suites.includes('spec/visual.spec.mjs')) }))"], { encoding: 'utf8' }).stdout);
  for (const n of ['Dialog', 'Sheet', 'ActionSheet', 'Drawer', 'Menu', 'Popover', 'Toaster', 'useToast', 'Glass']) assert.ok(m.of.includes(n), `${n} in ${m.of}`);
  assert.deepEqual(m.routes, ['overlays', 'showcase', 'table'], 'the routes it opens, not every page');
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
const lineChanged = (file, from, to) => {
  /* an index of its own, and an author for the commit object (a CI runner has no git identity) */
  const env = { ...process.env, GIT_INDEX_FILE: join(mkdtempSync(join(tmpdir(), 'selection-')), 'index'), GIT_AUTHOR_NAME: 'selection.test', GIT_AUTHOR_EMAIL: 'selection.test@localhost', GIT_COMMITTER_NAME: 'selection.test', GIT_COMMITTER_EMAIL: 'selection.test@localhost' };
  const git = (args, input) => { const r = spawnSync('git', args, { encoding: 'utf8', env, input }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  const text = readFileSync(file, 'utf8');
  assert.equal(text.split(from).length, 2, `${from} once in ${file}`);
  const blob = git(['hash-object', '-w', '--stdin'], text.replace(from, to));
  git(['read-tree', 'HEAD']); git(['update-index', '--cacheinfo', `100644,${blob},${file}`]);
  const base = git(['commit-tree', git(['write-tree']), '-p', 'HEAD', '-m', 'selection.test: one line changed']);
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--json', '--base', base, '--files', file], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
test('an export its pictures show, changed by a line: the visual baselines run (MenuSeparator, Select)', () => {
  const sep = lineChanged('packages/react/src/overlays.tsx', `className={cx('sg-menu__sep', className)} role="separator" />`, `className={cx('sg-menu__sep', className)} role="separator" hidden />`);
  assert.equal(sep.all, false, 'traced, not everything'); assert.ok(sep.files.includes(VISUAL), `MenuSeparator: ${sep.files}`);
  const sel = lineChanged('packages/react/src/select.tsx', 'const words = useMessages(), placeholder = placeholderProp ?? words.selectPlaceholder;', 'const words = useMessages(), placeholder = placeholderProp || words.selectPlaceholder;');
  assert.equal(sel.all, false, 'traced, not everything'); assert.ok(sel.files.includes(VISUAL), `Select: ${sel.files}`);
});
