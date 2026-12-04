// node --test scripts/release-notes.test.mjs — the GitHub release's notes come from exactly one changelog section
// (scripts/release-notes.mjs, run by .github/workflows/publish-release.yml), and a missing or malformed one stops the
// release instead of publishing empty or wrong notes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { changelogSection, releaseNotes } from './release-notes.mjs';

const LOG = `# Changelog

## Unreleased

### Fixed
- Something not yet released.

## 0.10.0 — 2026-12-20

Ten.

## 0.1.0 — 2026-11-17

The first.

### Added
- **\`Button\`**, with an example:
  \`\`\`md
  ## 0.0.9 — not a heading, inside a fence
  \`\`\`
- More.

## 0.0.1 — 2026-11-01

Older.
`;

test('a section ends at the next heading of its level, not at one inside a code fence', () => {
  const s = changelogSection(LOG, '0.1.0');
  assert.match(s, /^The first\./);
  assert.match(s, /## 0\.0\.9 — not a heading/);
  assert.match(s, /- More\.$/);
  assert.doesNotMatch(s, /Older/);
});
test('a fence closes only with its own marker, at least as long', () => {
  const log = '## 0.2.0 — 2026-12-01\n````md\n```\n## not a heading\n```\n````\n~~~\n```\n## nor this\n~~~\nkept\n## 0.1.0 — 2026-11-17\nold\n';
  const s = changelogSection(log, '0.2.0');
  assert.match(s, /## not a heading/); assert.match(s, /## nor this/); assert.match(s, /kept$/);
});
test('a fence in a list item, closed at another indentation, does not swallow the next section', () => {
  const log = '## 0.2.0 — 2026-12-01\n- an example:\n  ```md\n  ## inside\n    ```\n- after\n## 0.1.0 — 2026-11-17\nold\n';
  assert.match(changelogSection(log, '0.2.0'), /- after$/);
  assert.equal(changelogSection(log, '0.1.0'), 'old');
});
test('the last section runs to the end of the file', () => assert.equal(changelogSection(LOG, '0.0.1'), 'Older.'));
test('0.1.0 is not 0.10.0, nor a prefix of it', () => assert.equal(changelogSection(LOG, '0.10.0'), 'Ten.'));
test('notes: the install line, then the section', () => {
  assert.equal(releaseNotes(LOG, '0.10.0'), '```sh\nnpm i @satin-glass/react@0.10.0\n```\n\nTen.\n');
});
test('refused: no section, an empty one, two, a heading without its date, and a version that is not X.Y.Z', () => {
  assert.throws(() => changelogSection(LOG, '0.2.0'), /no section "## 0\.2\.0 — YYYY-MM-DD"/);
  assert.throws(() => changelogSection('## 0.2.0 — 2026-12-01\n\n\n## 0.1.0 — 2026-11-17\nx\n', '0.2.0'), /empty/);
  assert.throws(() => changelogSection('## 0.2.0 — 2026-12-01\na\n## 0.2.0 — 2026-12-02\nb\n', '0.2.0'), /2 sections/);
  assert.throws(() => changelogSection('## 0.2.0\na\n', '0.2.0'), /is not "## 0\.2\.0 — YYYY-MM-DD"/);
  assert.throws(() => changelogSection('## 0.2.0 - 2026-12-01\na\n', '0.2.0'), /is not "## 0\.2\.0 — YYYY-MM-DD"/);
  for (const v of ['0.2', 'v0.2.0', '0.2.0-rc.1', '01.2.0', '0.2.0\n']) assert.throws(() => changelogSection(LOG, v), /is not a version/, v);
});
test('the real changelog: every released section is found, and none runs into the next', () => {
  const text = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  const versions = [...text.matchAll(/^## (\d+\.\d+\.\d+) — /gm)].map((m) => m[1]);
  assert.ok(versions.length > 0);
  for (const v of versions) assert.doesNotMatch(changelogSection(text, v), /^## /m, v);
});
test('the command: notes on stdout, or the reason and exit 1', () => {
  const ok = spawnSync('node', ['scripts/release-notes.mjs', '0.7.0'], { encoding: 'utf8' });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /^```sh\nnpm i @satin-glass\/react@0\.7\.0\n```\n\n\S/);
  const bad = spawnSync('node', ['scripts/release-notes.mjs', '9.9.9'], { encoding: 'utf8' });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /no section "## 9\.9\.9/);
});
