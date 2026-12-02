// node --test scripts/selection.test.mjs — what tests/e2e/affected.mjs picks for a pull request's CI (scripts/ci-plan.mjs),
// for the cases that once picked nothing or too little: a change no suite could be traced to must widen, never pass
// as empty. Path-level cases (--files with --base HEAD: no line of a source changes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const pick = (...files) => {
  const r = spawnSync('node', ['tests/e2e/affected.mjs', '--json', '--base', 'HEAD', '--files', files.join(',')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};

test('prose only: no suite', () => {
  const p = pick('README.md', 'docs/design-language.md', 'CHANGELOG.md');
  assert.equal(p.all, false); assert.deepEqual([...p.files, ...p.broad], []);
});
test('an A2UI fixture: the gallery draws it', () => assert.ok(pick('packages/a2ui/test/fixtures/v1/chat-message.json').files.includes('a2ui.mjs')));
test('a shared test helper: every suite that imports it, every-page ones too', () => {
  const p = pick('tests/e2e/corners-scan.mjs');
  for (const s of ['a2ui.mjs', 'corners.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
});
test('a suite gone (deleted, or renamed away): everything', () => assert.equal(pick('tests/e2e/no-such-suite.mjs').all, true));
test('the selection, the runner or CI: everything', () => {
  for (const f of ['tests/e2e/affected.mjs', 'tests/e2e/changed.mjs', 'tests/e2e/run.mjs', 'scripts/ci-plan.mjs', 'scripts/components.mjs', '.github/workflows/ci.yml']) assert.equal(pick(f).all, true, f);
});
test('a file traced by component and one by category: both picks, joined', () => {
  const p = pick('tests/e2e/link.mjs', 'packages/core/styles/controls.css');
  assert.equal(p.all, false);
  assert.ok(p.files.includes('link.mjs'), 'the suite changed');
  assert.ok(p.files.includes('number.mjs'), 'a controls suite');
});
test('a docs page: the suites that open it, and both languages', () => {
  const p = pick('apps/docs/src/pages/charts.tsx');
  for (const s of ['data.mjs', 'i18n.mjs', 'matrix.mjs', 'axe.mjs']) assert.ok(p.files.includes(s), `${s} in ${p.files}`);
});
test('core, tokens, the docs frame: everything', () => {
  for (const f of ['packages/core/src/index.ts', 'packages/tokens/src/index.ts', 'apps/docs/src/shared.tsx', 'apps/docs/src/routes.ts']) assert.equal(pick(f).all, true, f);
});
test('the runner refuses a suite it does not know', () => {
  const r = spawnSync('node', ['tests/e2e/run.mjs'], { encoding: 'utf8', env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: 'no-such-suite.mjs' } });
  assert.notEqual(r.status, 0); assert.match(r.stderr, /does not run: no-such-suite\.mjs/);
});
