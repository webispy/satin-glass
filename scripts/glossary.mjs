#!/usr/bin/env node
/* The docs' glossary (docs/glossary.json, #40): one term per concept in English and Korean.

   node scripts/glossary.mjs           prints the glossary as a table, for a prose reviewer's prompt
   node scripts/glossary.mjs --check   fails on a malformed glossary, or on a `not` variant in the Korean docs

   The Korean text checked: the `ko` of every `{ en, ko }` pair and `<L en ko />` in apps/docs/src, the built-in
   Korean words (the `ko` tables of packages/react/src/words.ts and packages/a2ui/src/words.ts, each value as it can
   read; the check fails when a table is not there or holds something it cannot read: scanWords), and docs/design-language.md. Code is left out:
   JSX comments, `<Code>`, `<code>` and `<pre>` elements, types, the docs' template substitutions, and, in Markdown,
   code spans, code blocks and HTML comments.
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
    if (ts.isTypeNode(n)) return;                                   // `'a' as 'a' | 'b'`: the types are not text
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
/* The built-in words: the table declared at the top of the file as `const ko = { … }`, or passed to one of the
   file's own helpers (`const ko = freeze({ … })`), each value as it can read. Unlike a docs string, a word here is
   often put together: `'a' + 'b'` reads joined, a condition reads once for each branch (inside a template too), a
   list item by item, a helper declared at the top of the same file as each string it can return, and what the caller
   gives (a parameter, a number) reads as a letter. What the scan cannot read is not passed over: a spread, a
   reference to something outside the table, a call to something from elsewhere. Each is a problem, returned with the
   number of pieces the table gave. */
const GIVEN = new Set(['Boolean', 'String', 'Number', 'Math', 'Intl', 'undefined']);
function scanWords(path) {
  const text = readFileSync(path, 'utf8'), file = relative(root, path), before = pieces.length, problems = [];
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const cannot = (n, what) => { problems.push(`${file}:${lineOf(sf, n.getStart(sf))}: ${what}: \`${n.getText(sf).replace(/\s+/g, ' ').slice(0, 60)}\``); return ['X']; };
  const piece = (n, all) => { for (const t of all) if (t.trim()) pieces.push([file, lineOf(sf, n.getStart(sf)), t]); };
  /* the expression itself, without brackets and types around it */
  const bare = (n) => { while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isSatisfiesExpression(n) || ts.isNonNullExpression(n) || ts.isTypeAssertionExpression(n)) n = n.expression; return n; };
  const isFunction = (n) => ts.isArrowFunction(n) || ts.isFunctionExpression(n) || ts.isFunctionDeclaration(n) || ts.isMethodDeclaration(n);
  const joined = (as, bs, n) => (as.length * bs.length > 64 ? cannot(n, 'more ways to read than the check follows') : as.flatMap((a) => bs.map((b) => a + b)));
  const names = (name) => (ts.isIdentifier(name) ? [name.text] : name.elements.flatMap((e) => (ts.isOmittedExpression(e) ? [] : names(e.name))));
  /* the file's own helpers (objectParticle), and those being read, so that one that calls itself ends */
  const helpers = new Map(), reading = new Set();
  for (const s of sf.statements) {
    if (ts.isFunctionDeclaration(s) && s.name) helpers.set(s.name.text, s);
    if (ts.isVariableStatement(s)) for (const d of s.declarationList.declarations) if (ts.isIdentifier(d.name) && d.initializer && isFunction(bare(d.initializer))) helpers.set(d.name.text, bare(d.initializer));
  }
  /* what is in reach inside a function: its parameters too (a parameter's default reads on its own) */
  const within = (fn, given) => {
    const inside = new Set([...given, ...fn.parameters.flatMap((p) => names(p.name))]);
    for (const p of fn.parameters) if (p.initializer) piece(p.initializer, reads(p.initializer, inside));
    return inside;
  };
  /* every string a function written as statements can return; what it keeps in a variable on the way reads on its
     own, and the variable as a letter */
  const returned = (fn, given) => {
    const inside = within(fn, given), out = [];
    if (!fn.body) return cannot(fn, 'a value the check cannot read');
    if (!ts.isBlock(fn.body)) return reads(fn.body, inside);
    const walk = (n) => {
      if (isFunction(n)) cannot(n, 'a function the check cannot follow');
      else if (ts.isVariableDeclaration(n)) { for (const v of names(n.name)) inside.add(v); if (n.initializer) piece(n.initializer, reads(n.initializer, inside)); }
      else if (ts.isReturnStatement(n)) { if (n.expression) out.push(...reads(n.expression, inside)); }
      else ts.forEachChild(n, walk);
    };
    walk(fn.body);
    return out;
  };
  /* every string an expression can be; `given` is the parameters and variables in reach */
  const reads = (node, given) => {
    const n = bare(node);
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
    if (ts.isTemplateExpression(n)) return n.templateSpans.reduce((all, s) => joined(joined(all, reads(s.expression, given), n), [s.literal.text], n), [n.head.text]);
    if (ts.isConditionalExpression(n)) return [...reads(n.whenTrue, given), ...reads(n.whenFalse, given)];
    if (ts.isBinaryExpression(n)) {
      const op = n.operatorToken.kind, l = reads(n.left, given), r = reads(n.right, given);
      return op === ts.SyntaxKind.PlusToken ? joined(l, r, n) : op === ts.SyntaxKind.AmpersandAmpersandToken ? r
        : op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken ? [...l, ...r] : ['X'];
    }
    if (ts.isArrayLiteralExpression(n)) return n.elements.flatMap((e) => (ts.isSpreadElement(e) ? cannot(e, 'a spread the check cannot follow') : reads(e, given)));
    if (ts.isNumericLiteral(n) || ts.isPrefixUnaryExpression(n) || [ts.SyntaxKind.TrueKeyword, ts.SyntaxKind.FalseKeyword, ts.SyntaxKind.NullKeyword].includes(n.kind)) return ['X'];
    if (ts.isIdentifier(n)) return given.has(n.text) || GIVEN.has(n.text) ? ['X'] : cannot(n, 'a reference the check cannot follow');
    /* a.b and a[0] are what they are taken from: the caller's, from a parameter */
    if (ts.isPropertyAccessExpression(n) || ts.isElementAccessExpression(n)) return reads(n.expression, given);
    if (ts.isCallExpression(n)) {
      /* what a call is given reads on its own. A method reads as what it is called on (a list's
         .filter(Boolean).join(', ') keeps the list's words); a helper of this file, as what it returns */
      for (const a of n.arguments) piece(a, reads(a, given));
      const f = bare(n.expression);
      if (!ts.isIdentifier(f)) {
        /* a list written out and joined reads as one text: ['a', 'b'].join('') is "ab" (null and undefined as nothing) */
        const from = ts.isPropertyAccessExpression(f) && f.name.text === 'join' ? bare(f.expression) : undefined, by = n.arguments.length ? bare(n.arguments[0]) : undefined;
        if (!from || !ts.isArrayLiteralExpression(from) || (by && !ts.isStringLiteral(by) && !ts.isNoSubstitutionTemplateLiteral(by)) || from.elements.some(ts.isSpreadElement)) return reads(ts.isPropertyAccessExpression(f) ? f.expression : f, given);
        const nothing = (e) => ts.isOmittedExpression(e) || bare(e).kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(bare(e)) && bare(e).text === 'undefined');
        return from.elements.reduce((all, e, i) => joined(all, (nothing(e) ? [''] : reads(e, given)).map((x) => (i ? (by ? by.text : ',') + x : x)), n), ['']);
      }
      if (given.has(f.text) || GIVEN.has(f.text) || reading.has(f.text)) return ['X'];
      if (!helpers.has(f.text)) return cannot(n, 'a call the check cannot follow');
      reading.add(f.text);
      const out = returned(helpers.get(f.text), new Set());
      reading.delete(f.text);
      return out.length ? out : ['X'];
    }
    return cannot(n, 'a value the check cannot read');
  };
  /* a value of the table: a section of it, a function of what it is given, or words */
  const value = (node, given) => {
    const n = bare(node);
    if (ts.isObjectLiteralExpression(n)) table(n, given);
    else if (isFunction(n) && n.body && !ts.isBlock(n.body)) value(n.body, within(n, given));
    else piece(n, isFunction(n) ? returned(n, given) : reads(n, given));
  };
  const table = (o, given) => {
    for (const p of o.properties) {
      if (ts.isPropertyAssignment(p)) value(p.initializer, given);
      else if (ts.isMethodDeclaration(p)) value(p, given);
      else cannot(p, ts.isSpreadAssignment(p) ? 'a spread the check cannot follow' : 'a reference the check cannot follow');
    }
  };
  for (const s of sf.statements) if (ts.isVariableStatement(s))
    for (const d of s.declarationList.declarations) if (d.name.getText(sf) === 'ko' && d.initializer) {
      /* the table, or the table handed to one of the file's own helpers (`freeze({ … })`, words.ts) */
      const init = bare(d.initializer), call = ts.isCallExpression(init) && ts.isIdentifier(init.expression) && helpers.has(init.expression.text) && init.arguments.length === 1 ? bare(init.arguments[0]) : undefined;
      if (ts.isObjectLiteralExpression(init)) table(init, new Set());
      else if (call && ts.isObjectLiteralExpression(call)) table(call, new Set());
      else cannot(d.initializer, 'a table the check cannot follow');
    }
  return { count: pieces.length - before, problems };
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
/* a table that is not there must not pass for one with nothing wrong in it, nor one the scan reads a part of: the
   words moved here from messages.ts once, and the check went on passing with no built-in word read.
   `--words <file>` reads the table from another file (scripts/glossary.test.mjs) */
const WORDS = process.argv.includes('--words') ? [process.argv[process.argv.indexOf('--words') + 1]] : ['packages/react/src/words.ts', 'packages/a2ui/src/words.ts'].map((p) => join(root, p));
const problems = [];
for (const path of WORDS) {
  const words = scanWords(path);
  if (!words.count && !words.problems.length) words.problems.push(`${relative(root, path)}: no Korean words (a table written out as \`const ko = { … }\` at the top of the file)`);
  problems.push(...words.problems);
}
if (problems.length) {
  console.error(`The built-in Korean words cannot all be checked:\n  ${problems.join('\n  ')}\nWrite the words out in the table, or teach scripts/glossary.mjs (scanWords) to read them where they are.`);
  process.exit(1);
}
scanMarkdown(join(root, 'docs/design-language.md'));
const found = [];
for (const e of glossary.terms) for (const v of list(e.not)) {
  const re = finder(v);
  for (const [file, line, text] of pieces) if (re.test(norm(text))) found.push(`${file}:${line}: "${v}" — the docs say "${e.ko}" (${e.en})`);
}
if (found.length) { console.error(`Terms the glossary rules out (docs/glossary.json):\n  ${[...new Set(found)].join('\n  ')}`); process.exit(1); }
console.log(`glossary: ${glossary.terms.length} terms, no ruled-out variant in ${new Set(pieces.map((p) => p[0])).size} files`);
