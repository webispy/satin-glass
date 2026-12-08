#!/usr/bin/env node
/* The docs' glossary (docs/glossary.json, #40): one term per concept in English and Korean.

   node scripts/glossary.mjs           prints the glossary as a table, for a prose reviewer's prompt
   node scripts/glossary.mjs --check   fails on a malformed glossary, or on a `not` variant in the Korean docs

   The Korean text checked: the `ko` of every `{ en, ko }` pair and `<L en ko />` in apps/docs/src, the Korean
   messages in packages/react/src/messages.ts, and docs/design-language.md. Code is left out: JSX comments, `<Code>`,
   `<code>` and `<pre>` elements, template substitutions, and, in Markdown, code spans, code blocks and HTML comments.
   The text of one `ko` is checked as it reads, its JSX pieces joined (체크 <em>상자</em> is 체크 상자). A variant is
   found as a whole word: not inside a longer word (레이블링), but with particles after it (레이블을, 레이블에는).
   Standalone strings in the demos are not checked. `avoid` variants are for the reviewer only: they can be right for
   another concept. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('..', import.meta.url));
const glossary = JSON.parse(readFileSync(join(root, 'docs/glossary.json'), 'utf8'));
const check = process.argv.includes('--check');
const norm = (s) => s.normalize('NFC').replace(/\s+/g, ' ').trim();

/* ---- the glossary itself */
const KEYS = new Set(['en', 'ko', 'not', 'avoid', 'note']), NAME_KEYS = new Set(['rule', 'visible', 'ok', 'not']);
const list = (v) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string') : []);
function validate() {
  const errors = [], seen = new Map(), preferred = new Set();
  if (!Array.isArray(glossary.terms)) errors.push('`terms` must be a list');
  if (!Array.isArray(glossary.names)) errors.push('`names` must be a list');
  for (const [i, e] of (Array.isArray(glossary.terms) ? glossary.terms : []).entries()) {
    const at = `terms[${i}]${e?.en ? ` (${e.en})` : ''}`;
    for (const k of Object.keys(e ?? {})) if (!KEYS.has(k)) errors.push(`${at}: unknown key \`${k}\``);
    for (const v of list(e?.not)) if (list(e?.avoid).includes(v)) errors.push(`${at}: "${v}" is in both \`not\` and \`avoid\``);
    for (const k of ['en', 'ko']) if (typeof e?.[k] !== 'string' || !norm(e[k])) errors.push(`${at}: \`${k}\` must be a word`);
    for (const k of ['not', 'avoid']) if (e?.[k] !== undefined && (!Array.isArray(e[k]) || e[k].some((v) => typeof v !== 'string' || !norm(v)))) errors.push(`${at}: \`${k}\` must be a list of words`);
    if (e?.note !== undefined && typeof e.note !== 'string') errors.push(`${at}: \`note\` must be a sentence`);
    for (const k of ['en', 'ko']) if (typeof e?.[k] === 'string') { const key = `${k}:${norm(e[k])}`; if (seen.has(key)) errors.push(`${at}: the same ${k} as ${seen.get(key)}`); seen.set(key, at); }
    if (typeof e?.ko === 'string') preferred.add(norm(e.ko));
  }
  for (const [i, e] of (Array.isArray(glossary.terms) ? glossary.terms : []).entries())
    for (const v of [...list(e?.not), ...list(e?.avoid)]) if (preferred.has(norm(v))) errors.push(`terms[${i}] (${e.en}): "${v}" is a term to use elsewhere`);
  for (const [i, n] of (Array.isArray(glossary.names) ? glossary.names : []).entries()) {
    for (const k of Object.keys(n ?? {})) if (!NAME_KEYS.has(k)) errors.push(`names[${i}]: unknown key \`${k}\``);
    for (const k of NAME_KEYS) if (typeof n?.[k] !== 'string' || !norm(n[k])) errors.push(`names[${i}]: \`${k}\` must be text`);
  }
  return errors;
}

/* ---- the Korean text of the docs, as [file, line, text] pieces */
const pieces = [];
const lineOf = (sf, pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
const CODE = new Set(['Code', 'code', 'pre']);
const isCode = (sf, n) => (ts.isJsxElement(n) || ts.isJsxSelfClosingElement(n)) && CODE.has((ts.isJsxElement(n) ? n.openingElement : n).tagName.getText(sf));
/* the text under a node as it reads, leaving out code: JSX pieces are joined as they render, separate strings (the
   branches of a condition) are kept apart, and a substitution reads as a letter, so nothing is joined across it */
function texts(sf, file, node) {
  let run = '', at = 0;
  const flush = () => { if (run.trim()) pieces.push([file, at, run]); run = ''; };
  const add = (n, text) => { if (!run) at = lineOf(sf, n.getStart(sf)); run += text; };
  const visit = (n) => {
    if (isCode(sf, n)) { add(n, ' '); return; }
    if (ts.isJsxText(n)) add(n, n.text);
    else if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) { if (ts.isJsxAttribute(n.parent) || ts.isJsxExpression(n.parent)) add(n, n.text); else { flush(); add(n, n.text); flush(); } }
    else if (ts.isTemplateExpression(n)) { flush(); add(n, n.head.text); for (const s of n.templateSpans) run += 'X' + s.literal.text; flush(); }
    else ts.forEachChild(n, visit);
  };
  visit(node);
  flush();
}
const keyName = (p) => p.name && (ts.isIdentifier(p.name) || ts.isStringLiteral(p.name)) ? p.name.text : '';
function scanTsx(path) {
  const text = readFileSync(path, 'utf8'), file = relative(root, path);
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const visit = (n) => {
    if (isCode(sf, n) || ts.isTemplateSpan(n)) return;
    /* { en, ko } pairs, wherever they are kept */
    if (ts.isObjectLiteralExpression(n) && n.properties.some((p) => keyName(p) === 'en'))
      for (const p of n.properties) if (ts.isPropertyAssignment(p) && keyName(p) === 'ko') texts(sf, file, p.initializer);
    /* <L en ko /> */
    if (ts.isJsxAttribute(n) && n.name.getText(sf) === 'ko' && n.initializer && n.parent.parent.tagName?.getText(sf) === 'L') texts(sf, file, n.initializer);
    ts.forEachChild(n, visit);
  };
  visit(sf);
}
function scanMessages(path) {
  const text = readFileSync(path, 'utf8'), file = relative(root, path);
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  for (const s of sf.statements) if (ts.isVariableStatement(s))
    for (const d of s.declarationList.declarations) if (d.name.getText(sf) === 'ko' && d.initializer) texts(sf, file, d.initializer);
}
function scanMarkdown(path) {
  const file = relative(root, path);
  let fence = '', comment = false;
  readFileSync(path, 'utf8').split('\n').forEach((raw, i) => {
    const f = /^\s*(`{3,}|~{3,})/.exec(raw)?.[1];
    /* a fence closes on a run of the same mark at least as long */
    if (f && (!fence || (f[0] === fence[0] && f.length >= fence.length))) { fence = fence ? '' : f; return; }
    if (fence) return;
    let line = raw.replace(/(`+)[\s\S]*?\1/g, ' ');
    if (comment) { const end = line.indexOf('-->'); if (end < 0) return; comment = false; line = line.slice(end + 3); }
    line = line.replace(/<!--.*?-->/g, ' ');
    const open = line.indexOf('<!--'); if (open >= 0) { comment = true; line = line.slice(0, open); }
    pieces.push([file, i + 1, line]);
  });
}
const walk = (dir) => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return statSync(p).isDirectory() ? (n === 'generated' ? [] : walk(p)) : /\.tsx?$/.test(n) ? [p] : []; });

/* a variant as a whole word: no letter or digit before it, and after it either none or up to three particles */
const PARTICLE = '(?:을|를|이|가|은|는|의|에|에서|에게|께|로|으로|과|와|랑|이랑|도|만|마다|까지|부터|보다|처럼|이나|나|이라|라|이란|란|로서|으로서|조차|밖에|뿐)';
const finder = (v) => new RegExp(`(?<![\\p{L}\\p{N}])${norm(v).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+')}${PARTICLE}{0,3}(?![\\p{L}\\p{N}])`, 'u');

if (!check) {
  console.log('| en | ko | not (CI) | avoid (review) | note |\n|---|---|---|---|---|');
  for (const e of glossary.terms) console.log(`| ${e.en} | ${e.ko} | ${(e.not ?? []).join(', ')} | ${(e.avoid ?? []).join(', ')} | ${e.note ?? ''} |`);
  console.log('\nAccessible names:');
  for (const n of glossary.names) console.log(`- ${n.rule} Showing "${n.visible}": "${n.ok}", not "${n.not}".`);
  process.exit(0);
}

const errors = validate();
if (errors.length) { console.error(`docs/glossary.json is malformed:\n  ${errors.join('\n  ')}`); process.exit(1); }
for (const p of walk(join(root, 'apps/docs/src'))) scanTsx(p);
scanMessages(join(root, 'packages/react/src/messages.ts'));
scanMarkdown(join(root, 'docs/design-language.md'));
const found = [];
for (const e of glossary.terms) for (const v of list(e.not)) {
  const re = finder(v);
  for (const [file, line, text] of pieces) if (re.test(norm(text))) found.push(`${file}:${line}: "${v}" — the docs say "${e.ko}" (${e.en})`);
}
if (found.length) { console.error(`Terms the glossary rules out (docs/glossary.json):\n  ${[...new Set(found)].join('\n  ')}`); process.exit(1); }
console.log(`glossary: ${glossary.terms.length} terms, no ruled-out variant in ${new Set(pieces.map((p) => p[0])).size} files`);
