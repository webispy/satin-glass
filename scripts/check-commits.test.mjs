// node --test scripts/check-commits.test.mjs — the commit-msg hook (.githooks/commit-msg, scripts/check-commits.mjs
// --msg) reads the message as git will keep it and the author as the commit will have it: `git commit -v` once failed
// on the diff it leaves in the message file, and a commit made for another author was held to the sign-off of whoever
// git is configured for, which CI, reading the commit's own author, then refused.
// The hook file itself runs here, from `git commit` in a repository made for the test, with no configuration but its
// own (none of this machine's, none of the user's) and a committer who is not the author the tests commit for; each
// case reads back what git stored.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = mkdtempSync(join(tmpdir(), 'sg-check-commits-'));
test.after(() => rmSync(repo, { recursive: true, force: true }));
/* no GIT_* of whoever runs the test (a hook, a rebase), and no configuration outside the repository; `true` for the
   editor: the message is "edited", unchanged */
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith('GIT_'))),
  GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_EDITOR: 'true', LC_ALL: 'C' };
const git = (args, env = {}) => { const r = spawnSync('git', args, { cwd: repo, encoding: 'utf8', env: { ...ENV, ...env } }); return { status: r.status, said: r.stderr, out: r.stdout }; };
const ok = (...args) => { const r = git(args); assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.said}`); return r.out; };

const COMMITTER = 'Carol Committer <carol@example.com>', OTHER = 'Other Person <other@example.com>';
ok('init', '-q', '-b', 'main');
ok('config', 'user.name', 'Carol Committer'); ok('config', 'user.email', 'carol@example.com');
ok('config', 'core.hooksPath', '.githooks');
mkdirSync(join(repo, 'scripts')); mkdirSync(join(repo, '.githooks'));
cpSync(join(ROOT, 'scripts/check-commits.mjs'), join(repo, 'scripts/check-commits.mjs'));
cpSync(join(ROOT, '.githooks/commit-msg'), join(repo, '.githooks/commit-msg'));
chmodSync(join(repo, '.githooks/commit-msg'), 0o755);

const LONG = 'const a = 1; // a line of code that runs well past the seventy-two columns a body line may have';
const msg = (who = COMMITTER, body = 'A body line.') => `build: say what the hook reads\n\n${body}\n\nSigned-off-by: ${who}\n`;
let n = 0;
/* stage a change (a long line, for the diff of -v) and commit it with `text` as the message file; `config` is git's
   `-c key=value` pairs, which go before the command */
const commit = (text, args = [], { config = [], env = {} } = {}) => {
  writeFileSync(join(repo, 'x.mjs'), `${LONG} ${n++}\n`);
  ok('add', 'x.mjs');
  writeFileSync(join(repo, 'MSG'), text);
  return git([...config.flatMap((c) => ['-c', c]), 'commit', '-q', '-F', 'MSG', ...args], env);
};
const stored = () => ({ message: ok('log', '-1', '--format=%B').trimEnd(), author: ok('log', '-1', '--format=%an <%ae>').trim(), committer: ok('log', '-1', '--format=%cn <%ce>').trim() });
const head = () => ok('rev-parse', '--verify', '-q', 'HEAD').trim();

test('a plain message is committed; one without its sign-off, or with a body line too long, is refused', () => {
  assert.equal(commit(msg()).status, 0);
  assert.deepEqual(stored(), { message: msg().trimEnd(), author: COMMITTER, committer: COMMITTER });
  const at = head();
  const unsigned = commit(msg().replace(/Signed-off-by.*\n/, ''));
  assert.equal(unsigned.status, 1); assert.match(unsigned.said, /commit-msg: no Signed-off-by/);
  const long = commit(msg(COMMITTER, LONG));
  assert.equal(long.status, 1); assert.match(long.said, /body line over 72 columns/);
  assert.equal(head(), at, 'nothing was committed');
});

test('git commit -v: the diff below the scissors line is not the message', () => {
  const r = commit(msg(), ['-v', '-e']);
  assert.equal(r.status, 0, r.said);
  assert.equal(stored().message, msg().trimEnd());
  /* what is above the line is still checked, once */
  const long = commit(msg(COMMITTER, LONG), ['-v', '-e']);
  assert.equal(long.status, 1); assert.equal(long.said.match(/body line over 72 columns/g).length, 1, long.said);
  const bad = commit(`${msg()}Reviewed-by: nobody\n`, ['-v', '-e']);
  assert.equal(bad.status, 1); assert.match(bad.said, /Reviewed-by needs "Name <address>"/);
});

test('what git cleans away is not held against the message: spaces at the ends of lines, comment lines, blank lines', () => {
  /* written in the editor: git has cleaned what -F gives it before the hook runs, but not what the editor leaves */
  writeFileSync(join(repo, 'edit.mjs'), `import { readFileSync, writeFileSync } from 'node:fs';
const f = process.argv[2];
writeFileSync(f, '\\n' + readFileSync(f, 'utf8').replace(/^(Signed-off-by: .*)$/m, '$1  \\n\\n\\n# ${LONG}\\n\\t'));
`);
  const r = commit(msg(), ['-e'], { env: { GIT_EDITOR: `"${process.execPath}" edit.mjs` } });
  assert.equal(r.status, 0, r.said);
  assert.equal(stored().message, msg().trimEnd());
});

test('git\'s comment prefix: the later of core.commentChar and core.commentString, and the one git picks for auto', (t) => {
  const semicolon = { config: ['core.commentChar=;'] };
  const r = commit(msg(), ['-v', '-e'], semicolon);
  assert.equal(r.status, 0, r.said);
  assert.equal(stored().message, msg().trimEnd());
  /* `#` starts no comment under another prefix: the line is text, and too long */
  assert.match(commit(msg(COMMITTER, `# ${LONG}`), ['-e'], semicolon).said, /body line over 72 columns/);
  /* auto: git takes `;` when a line starts with `#`, and the scissors line shows it */
  const auto = commit(msg(COMMITTER, '#612 is where this began.'), ['-v', '-e'], { config: ['core.commentChar=auto'] });
  assert.equal(auto.status, 0, auto.said);
  assert.equal(stored().message, msg(COMMITTER, '#612 is where this began.').trimEnd());
  const [major, minor] = /(\d+)\.(\d+)/.exec(ok('version')).slice(1).map(Number);
  if (major < 2 || major === 2 && minor < 45) return t.diagnostic('this git (before 2.45) does not read core.commentString: the two names together not tried');
  for (const [config, prefix, other] of [[['core.commentString=//', 'core.commentChar=;'], ';', '//'], [['core.commentChar=;', 'core.commentString=//'], '//', ';']]) {
    const two = commit(msg(), ['-v', '-e'], { config });
    assert.equal(two.status, 0, `${config}: ${two.said}`);
    /* the other name's prefix starts a line of text; the deciding one, a comment */
    assert.match(commit(msg(COMMITTER, `${other} ${LONG}`), ['-e'], { config }).said, /body line over 72 columns/, `${config}`);
    assert.equal(commit(msg(COMMITTER, `A body line.\n${prefix} ${LONG}`), ['-e'], { config }).status, 0, `${config}`);
    assert.equal(stored().message, msg().trimEnd());
  }
});

test('the sign-off is the author\'s, as the commit will name them: --author, GIT_AUTHOR_*, an amended commit', () => {
  const theirs = commit(msg(OTHER), [`--author=${OTHER}`]);
  assert.equal(theirs.status, 0, theirs.said);
  assert.deepEqual(stored(), { message: msg(OTHER).trimEnd(), author: OTHER, committer: COMMITTER });
  const at = head();
  /* signed only by the committer (`-s` would do that): CI would refuse the commit */
  const mine = commit(msg(), [`--author=${OTHER}`]);
  assert.equal(mine.status, 1); assert.match(mine.said, /no Signed-off-by from the author \(Other Person <other@example\.com>\)/);
  /* amending their commit keeps them as its author */
  const amendMine = commit(msg(), ['--amend']);
  assert.equal(amendMine.status, 1); assert.match(amendMine.said, /no Signed-off-by from the author \(Other Person/);
  assert.equal(head(), at, 'nothing was committed');
  const amended = commit(`${msg(OTHER)}Signed-off-by: ${COMMITTER}\n`, ['--amend']);
  assert.equal(amended.status, 0, amended.said);
  assert.equal(stored().author, OTHER);
  const env = { GIT_AUTHOR_NAME: 'Other Person', GIT_AUTHOR_EMAIL: 'other@example.com' };
  assert.equal(commit(msg(), [], { env }).status, 1);
  assert.equal(commit(msg(OTHER), [], { env }).status, 0);
  assert.equal(stored().author, OTHER);
});

test('an author the hook cannot learn is an error, not a pass', () => {
  writeFileSync(join(repo, 'MSG'), msg());
  /* no git on the PATH of the hook's node */
  const r = spawnSync(process.execPath, ['scripts/check-commits.mjs', '--msg', 'MSG'], { cwd: repo, encoding: 'utf8', env: { ...ENV, PATH: join(repo, 'no-such-bin') } });
  assert.equal(r.status, 1); assert.match(r.stderr, /cannot tell who the commit's author is/);
});

test('a range reads the stored message whole: a scissors line or a comment in it hides nothing', () => {
  /* without -v and without the editor git keeps all of these lines */
  const text = `${msg()}# ------------------------ >8 ------------------------\nReviewed-by: nobody\n`;
  assert.equal(commit(text, ['--no-verify', '--no-verbose']).status, 0);
  assert.equal(stored().message, text.trimEnd());
  const range = (r) => spawnSync(process.execPath, ['scripts/check-commits.mjs', r], { cwd: repo, encoding: 'utf8', env: ENV });
  const bad = range('HEAD~1..HEAD');
  assert.equal(bad.status, 1, bad.stdout); assert.match(bad.stdout, /Reviewed-by needs "Name <address>": "nobody"/);
  assert.equal(commit(msg(COMMITTER, `A body line.\n# ${LONG}`), ['--no-verify']).status, 0);
  assert.match(range('HEAD~1..HEAD').stdout, /body line over 72 columns/);
  assert.equal(commit(msg()).status, 0);
  assert.equal(range('HEAD~1..HEAD').status, 0);
});
