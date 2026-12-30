// node --test scripts/glossary.test.mjs — the glossary check reads the built-in Korean words (scripts/glossary.mjs,
// scanWords). They moved from messages.ts to words.ts once and the check went on passing with none of them read
// (#612), so a table that is not there, or that holds something the scan cannot read, fails; and a word put together
// (`'a' + 'b'`, a condition in a template, a helper) is checked as it reads.
// The tables here are written for the test and given with `--words`; the first case is the tree as it is.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'sg-glossary-'));
test.after(() => rmSync(dir, { recursive: true, force: true }));
const glossary = JSON.parse(readFileSync(new URL('../docs/glossary.json', import.meta.url), 'utf8'));
/* a variant the glossary rules out, of two letters or more so that it can be written in two parts */
const BAD = glossary.terms.flatMap((t) => t.not ?? []).find((v) => /^\p{L}{2,}$/u.test(v));
let n = 0;
const check = (words) => {
  const args = ['scripts/glossary.mjs', '--check'];
  if (words !== undefined) { const file = join(dir, `words-${n++}.ts`); writeFileSync(file, words); args.push('--words', file); }
  const r = spawnSync(process.execPath, args, { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
  return { status: r.status, said: r.stderr };
};
/* a words file: line 3 is the first of the table */
const table = (...lines) => `const particle = (w: string) => (w.endsWith('a') ? '를' : '을');\nconst ko: Messages = {\n${lines.map((l) => `  ${l},`).join('\n')}\n};\n`;

test('the tree as it is passes, and so does a table of every kind of value the scan reads', () => {
  assert.deepEqual(check(), { status: 0, said: '' });
  const r = check(table(`close: '닫기'`, `remove: (name) => (name ? \`\${name} 제거\` : '제거')`, `nights: (n) => \`\${n}박 \${n + 1}일\``,
    `summary: (counts, f) => [counts.added && \`\${f.added}개 추가\`, counts.removed && \`\${f.removed}개 삭제\`].filter(Boolean).join(', ')`,
    `date: { pickNext: (x) => \`\${x}\${particle(x)} 선택하세요\`, time: '시간' }`, `long(n) { const more = n > 1; return more ? '여러 개' : '하나'; }`));
  assert.deepEqual(r, { status: 0, said: '' });
});

test(`a ruled-out word in the table fails, naming its line: written out, in two parts, in a branch, in a helper`, () => {
  assert.ok(BAD, 'the glossary rules a word out');
  const [a, b] = [BAD.slice(0, 1), BAD.slice(1)];
  for (const [what, line] of [['written out', `bad: '${BAD}'`], ['in two parts', `bad: '${a}' + '${b}'`], ['a branch in a template', `bad: (v, max) => \`\${max ? '${BAD}' : '최솟값'} \${v}에 맞췄습니다\``],
    ['a section\'s function', `section: { bad: (x) => (x === undefined ? '${BAD}' : \`\${x} 지우기\`) }`], ['an item of a list', `bad: (c) => [c.a && '${BAD}'].join(', ')`], ['a list joined', `bad: ['${a}', '${b}'].join('')`], ['a list with a gap joined', `bad: ['${a}', null, '${b}'].join('')`]]) {
    const r = check(table(`close: '닫기'`, line));
    assert.equal(r.status, 1, what);
    assert.match(r.said, new RegExp(`words-\\d+\\.ts:4: "${BAD}"`), `${what}: ${r.said}`);
  }
  /* what the file's own helper returns */
  const helper = check(`const word = () => '${BAD}';\nconst ko = {\n  bad: (n) => \`\${n} \${word()}\`,\n};\n`);
  assert.equal(helper.status, 1); assert.match(helper.said, new RegExp(`"${BAD}"`));
  /* the table handed to one of the file's own helpers is read as the table (words.ts freezes it so: #819) */
  const frozen = check(`const freeze = (o) => o;\nconst ko = /* @__PURE__ */ freeze({\n  bad: '${BAD}',\n});\n`);
  assert.equal(frozen.status, 1); assert.match(frozen.said, new RegExp(`words-\\d+\\.ts:3: "${BAD}"`));
  /* two parts a separator keeps apart are not the word */
  assert.deepEqual(check(table(`fine: ['${a}', '라벨'].join(' ') + '${b}'`)), { status: 0, said: '' });
  /* a type is not text */
  assert.equal(check(table(`clear: '지우기' as '지우기' | '${BAD}'`)).status, 0);
});

test('a table that is not there, has moved, or holds what the scan cannot read fails, saying which', () => {
  const none = check(`const en = { close: 'Close' };\n`);
  assert.equal(none.status, 1); assert.match(none.said, /no Korean words/);
  const moved = check(`import { koreanWords } from './ko';\nconst ko: Messages = koreanWords;\n`);
  assert.equal(moved.status, 1); assert.match(moved.said, /words-\d+\.ts:2: a table the check cannot follow: `koreanWords`/);
  /* the rest of the table read, the words still not all checked */
  const spread = check(table(`...koreanWords`, `close: '닫기'`));
  assert.equal(spread.status, 1); assert.match(spread.said, /words-\d+\.ts:3: a spread the check cannot follow: `\.\.\.koreanWords`/);
  const reference = check(table(`close: closeWord`));
  assert.equal(reference.status, 1); assert.match(reference.said, /:3: a reference the check cannot follow: `closeWord`/);
  const shorthand = check(table(`close`));
  assert.equal(shorthand.status, 1); assert.match(shorthand.said, /:3: a reference the check cannot follow: `close`/);
  const call = check(table(`close: wordFor('close')`));
  assert.equal(call.status, 1); assert.match(call.said, /:3: a call the check cannot follow/);
  const taken = check(table(`close: en.close`));
  assert.equal(taken.status, 1); assert.match(taken.said, /:3: a reference the check cannot follow: `en`/);
});
