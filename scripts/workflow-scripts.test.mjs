// scripts/workflow-scripts.mjs (#428): it reads the steps' `run:` as the runner decodes them, and only the steps; a
// script bash cannot parse (the apostrophe in `node -e '…'` that stopped the first publish of 0.9.0) fails, as do
// the cases a word cannot stand in for an expression and bash's warnings.
// usage: node --test scripts/workflow-scripts.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { runSteps, parseError } from './workflow-scripts.mjs';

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
