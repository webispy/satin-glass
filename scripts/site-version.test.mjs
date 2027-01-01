// node --test scripts/site-version.test.mjs — what the docs site says it describes (apps/docs/version.mjs, #892 R-554):
// a release when it is built from that release's commit, `main` past the last one otherwise, and the package's version
// where git cannot say. The histories are made here, in a temporary repository, so the cases do not depend on the
// clone the test runs in (CI's has no tags).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readDescribe, siteVersion } from '../apps/docs/version.mjs';

test('what git describe says, read', () => {
  assert.deepEqual(readDescribe('v0.11.0-157-gbfea07e8\n'), { version: '0.11.0', ahead: true });
  assert.deepEqual(readDescribe('v0.12.0-0-g3a833827'), { version: '0.12.0', ahead: false });
  for (const said of ['', 'bfea07e8', 'v0.11.0', 'v0.11-3-gbfea07e8', 'release-3-gbfea07e8', 'v0.11.0-x-gbfea07e8', 'v1.0.0-beta.1-3-g3a833827']) assert.equal(readDescribe(said), null, said);
});

/* a repository of its own: no hooks, no signing, an identity that is nobody's */
const repo = () => {
  const cwd = mkdtempSync(join(tmpdir(), 'sg-version-'));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  git('init', '-q', '-b', 'main');
  return { cwd, git, commit: (subject) => git('commit', '-q', '--allow-empty', '-m', subject), done: () => rmSync(cwd, { recursive: true, force: true }) };
};

test('in a repository: no tag, a release, past it, the next release before and after its tag', (t) => {
  const r = repo(); t.after(r.done);
  const at = (pkg) => siteVersion({ cwd: r.cwd, pkg });
  r.commit('first');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: false }, 'no tag: the package\'s version alone');
  r.commit('release: 0.1.0');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: false }, 'the release\'s commit before it is tagged');
  r.git('tag', '-a', 'v0.1.0', '-m', '0.1.0');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: false }, 'the tagged commit is the release');
  r.commit('a change');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: true }, 'a commit later: main, past 0.1.0');
  /* tags that are not a release's, nearer than the release's: not counted from */
  r.git('tag', 'v2-preview'); r.git('tag', 'v0.2.0-beta.1'); r.git('tag', 'nightly');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: true }, 'other tags are passed over');
  /* a tag on a branch merged into main is not on main's own line */
  r.git('checkout', '-q', '-b', 'side'); r.commit('on a side branch'); r.git('tag', 'v9.9.9');
  r.git('checkout', '-q', 'main'); r.commit('on main'); r.git('merge', '-q', '--no-ff', '-m', 'merge side', 'side');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: true }, 'a tag on a merged branch is passed over');
  r.commit('release: 0.2.0');
  assert.deepEqual(at('0.2.0'), { version: '0.2.0', ahead: false }, 'the next release\'s commit, deployed before its tag');
  assert.deepEqual(at('0.1.0'), { version: '0.1.0', ahead: true }, 'a subject that names another version is no release of this one');
  r.git('tag', 'v0.2.0'); r.commit('after 0.2.0');
  assert.deepEqual(at('0.2.0'), { version: '0.2.0', ahead: true }, 'a lightweight tag counts as an annotated one does');
});

test('where there is no repository: the package\'s version alone', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'sg-version-none-')); t.after(() => rmSync(cwd, { recursive: true, force: true }));
  assert.deepEqual(siteVersion({ cwd, pkg: '0.3.0' }), { version: '0.3.0', ahead: false });
});
