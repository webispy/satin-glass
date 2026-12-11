/// <reference types="node" />
/* What an app does not use stays out of its bundle. Bundlers cannot tell that a call to an imported function has no
   side effects, so a component made at a module's top level with forwardRef or memo (or a context made with
   createContext) stays in an app's bundle whether the app uses it or not, and with it everything it imports: the
   components of one category share a chunk, so an app that imported only DataTable also carried Composer, MessageList
   and the rest of `data`. Each such call is marked pure (a `@__PURE__` comment). Two checks: every such call in the
   sources is marked, and a bundle of DataTable alone, made the way an app's bundler makes it, has none of the others. */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../src/');
const WRAPPERS = new Set(['forwardRef', 'memo', 'createContext']);

/* React's own: `forwardRef` imported from 'react' (under its name or another), or `React.forwardRef` /
   `React['forwardRef']` on the namespace or default import of 'react'; and `createContext` from './context', the
   package's wrapper around React's (it counts a second copy of the package). A `memo` from elsewhere is not React's */
type Names = { named: Map<string, string>; spaces: Set<string> };
function wrapperOf(callee: ts.Expression, names: Names): string | undefined {
  if (ts.isIdentifier(callee)) return names.named.get(callee.text);
  const on = ts.isPropertyAccessExpression(callee) || ts.isElementAccessExpression(callee) ? callee.expression : undefined;
  if (!on || !ts.isIdentifier(on) || !names.spaces.has(on.text)) return undefined;
  const key = ts.isPropertyAccessExpression(callee) ? callee.name.text
    : ts.isElementAccessExpression(callee) && ts.isStringLiteralLike(callee.argumentExpression) ? callee.argumentExpression.text : '';
  return WRAPPERS.has(key) ? key : undefined;
}
function reactNames(source: ts.SourceFile): Names {
  const names: Names = { named: new Map(), spaces: new Set() };
  for (const s of source.statements) {
    if (!ts.isImportDeclaration(s) || !ts.isStringLiteral(s.moduleSpecifier) || !s.importClause) continue;
    const c = s.importClause;
    if (s.moduleSpecifier.text === './context') {
      if (c.namedBindings && ts.isNamedImports(c.namedBindings)) {
        for (const e of c.namedBindings.elements) if ((e.propertyName ?? e.name).text === 'createContext') names.named.set(e.name.text, 'createContext');
      }
      continue;
    }
    if (s.moduleSpecifier.text !== 'react') continue;
    if (c.name) names.spaces.add(c.name.text);
    if (c.namedBindings && ts.isNamespaceImport(c.namedBindings)) names.spaces.add(c.namedBindings.name.text);
    if (c.namedBindings && ts.isNamedImports(c.namedBindings)) {
      for (const e of c.namedBindings.elements) if (WRAPPERS.has((e.propertyName ?? e.name).text)) names.named.set(e.name.text, (e.propertyName ?? e.name).text);
    }
  }
  return names;
}
/* through parentheses and type-only wrappers (`as`, `satisfies`, `!`, `<T>x`), which a bundler does not see */
function outward(n: ts.Node): ts.Node {
  let up = n.parent;
  while (up && (ts.isParenthesizedExpression(up) || ts.isAsExpression(up) || ts.isSatisfiesExpression(up) || ts.isNonNullExpression(up) || ts.isTypeAssertionExpression(up))) up = up.parent;
  return up;
}
const isObjectAssign = (n: ts.Node): n is ts.CallExpression => ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression)
  && ts.isIdentifier(n.expression.expression) && n.expression.expression.text === 'Object' && n.expression.name.text === 'assign';

/* a block comment that says pure, just before the call (on the same line TypeScript counts it as the previous token's
   trailing comment, on a line of its own as the call's leading one) */
function markedPure(text: string, n: ts.Node): boolean {
  const ranges = [...(ts.getTrailingCommentRanges(text, n.pos) ?? []), ...(ts.getLeadingCommentRanges(text, n.pos) ?? [])];
  return ranges.some((r) => r.kind === ts.SyntaxKind.MultiLineCommentTrivia && /^\/\*\s*[@#]__PURE__\s*\*\/$/.test(text.slice(r.pos, r.end)));
}

/* each wrapper call a module makes as it loads (not inside a function), with whether it is marked; and an
   `Object.assign` around one (statics on a component), which keeps the component unless it is marked too. Other
   calls around a wrapper are left alone: one that registers the component must not be marked, and the bundle check
   below catches one that keeps it for nothing */
function calls(file: string): { at: string; pure: boolean }[] {
  const text = readFileSync(file, 'utf8');
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.ES2022, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const names = reactNames(source);
  const out: { at: string; pure: boolean }[] = [];
  const where = (n: ts.Node, what: string) => `${relative(SRC, file)}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${what}`;
  const visit = (n: ts.Node) => {
    if (ts.isCallExpression(n)) {
      const w = wrapperOf(n.expression, names);
      if (w) {
        out.push({ at: where(n, w), pure: markedPure(text, n) });
        for (let up = outward(n); up && isObjectAssign(up); up = outward(up)) out.push({ at: where(up, `Object.assign around ${w}`), pure: markedPure(text, up) });
      }
    }
    if (!ts.isFunctionLike(n)) ts.forEachChild(n, visit);
  };
  for (const s of source.statements) if (ts.isVariableStatement(s) || ts.isExportAssignment(s) || ts.isExpressionStatement(s)) visit(s);
  return out;
}

const sources = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
  d.isDirectory() ? sources(join(dir, d.name)) : /\.tsx?$/.test(d.name) ? [join(dir, d.name)] : []);

describe('what an app does not use stays out of its bundle', () => {
  const all = sources(SRC).flatMap(calls);
  it('finds the components (the check reads the sources)', () => {
    expect(all.length).toBeGreaterThan(50);
  });
  it('every forwardRef, memo and createContext call a module makes as it loads is marked pure, and an Object.assign around one', () => {
    expect(all.filter((c) => !c.pure).map((c) => c.at)).toEqual([]);
  });
  it('a bundle of DataTable alone has none of the other data components, nor AttachmentCard\'s tables', () => {
    /* as the package is shipped: the category in one file, as tsup puts it in one chunk (inside a file, nothing but
       the marks lets a bundler drop what is not used; across files, the package's sideEffects field would), then an
       app's bundle of DataTable from it. esbuild in a plain Node process (it refuses jsdom's TextEncoder) */
    const out = execFileSync(process.execPath, ['--input-type=module', '-e', `
      import { build } from 'esbuild';
      const shared = { bundle: true, write: false, format: 'esm', logLevel: 'silent', jsx: 'automatic', loader: { '.css': 'empty' },
        external: ['react', 'react-dom', 'react/jsx-runtime', '@satin-glass/core', '@satin-glass/tokens'] };
      const chunk = (await build({ ...shared, entryPoints: [${JSON.stringify(join(SRC, 'entries/data.ts'))}] })).outputFiles[0].text;
      const app = await build({ ...shared, minify: true, stdin: { contents: "export { DataTable } from 'chunk';", loader: 'js' },
        plugins: [{ name: 'chunk', setup(b) {
          b.onResolve({ filter: /^chunk$/ }, () => ({ path: 'chunk', namespace: 'chunk' }));
          b.onLoad({ filter: /.*/, namespace: 'chunk' }, () => ({ contents: chunk, loader: 'js' }));
        } }] });
      process.stdout.write(app.outputFiles[0].text);`], { cwd: join(SRC, '..'), encoding: 'utf8', maxBuffer: 1 << 26 });
    expect(out).toContain('sg-table');
    const others = ['sg-composer', 'sg-messagelist', 'sg-attachment', 'sg-codeblock', 'sg-kv', 'sg-message', 'sg-chart', 'sg-stat', 'sg-meter', 'sg-barmeter', 'sg-sparkline'];
    /* one string from each of AttachmentCard's tables: the extensions, spreadsheets, archives, text */
    const tables = ['png jpg jpeg', 'vnd.ms-excel', 'x-7z-compressed', 'application/x-yaml'];
    expect([...others, ...tables].filter((s) => out.includes(s))).toEqual([]);
  });
});
