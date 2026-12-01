// @vitest-environment node
/// <reference types="node" />
/* An app that imports one component gets that component and what it uses, not the rest of the library. In a module
   or build chunk an app imports, a bundler drops an unused component only if the top-level code that defines it
   cannot have an effect, and a call such as `forwardRef(…)`, `memo(…)` or `createContext(…)` might, unless it
   carries a `@__PURE__` comment. Without the marks, importing DataTable alone brought in Composer, MessageList and
   the other wrapped components of its build chunk, with the controls they use (47.5 kB gzipped in place of 16).
   The package is built here as it is published (tsup, with this package's config, into its chunks), then each value
   the root exports is bundled on its own from that build, with tsup's esbuild, as an app's bundler would. The other
   exports that come with each one are held to a reviewed list; to change it on purpose (a component that starts to
   use another), run with UPDATE_TREESHAKE=1 (exactly 1) and check what was added. Private code the list cannot see
   is checked too: no bundle may keep top-level code that its export does not reach (a loop filling a table, a value
   computed by a call that is not marked), since the bundler kept it only because it might have an effect. The
   library's own packages (@satin-glass/core, @satin-glass/tokens) stay outside these bundles. */
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import config from '../tsup.config';

const HERE = dirname(fileURLToPath(import.meta.url));
const PKG = join(HERE, '..');
const LIST = join(HERE, 'tree-shake.json');
const names: string[] = JSON.parse(readFileSync(join(HERE, 'exports.json'), 'utf8'))['.'].values;

/* tsup and the esbuild it builds with (neither is a dependency of this package, so typed here as far as used) */
const fromTsup = createRequire(createRequire(join(PKG, 'package.json')).resolve('tsup'));
const tsup = fromTsup('tsup') as { build(o: Record<string, unknown>): Promise<void> };
type Hook = { filter: RegExp; namespace?: string };
type Esbuild = { build(o: Record<string, unknown> & { plugins: { name: string; setup(b: {
  onResolve(h: Hook, f: (a: { path: string }) => { path: string; namespace: string }): void;
  onLoad(h: Hook, f: (a: { path: string }) => { contents: string; loader: string; resolveDir: string }): void;
}): void }[] }): Promise<{ outputFiles: { path: string; text: string }[] }> };
const esbuild = fromTsup('esbuild') as Esbuild;

async function bundles(out: string): Promise<Record<string, string>> {
  const c = config as Record<string, unknown> & { entry: Record<string, string> };
  await tsup.build({ ...c, config: false, entry: Object.fromEntries(Object.entries(c.entry).map(([k, v]) => [k, join(PKG, v)])),
    outDir: out, dts: false, sourcemap: false, clean: false, silent: true, tsconfig: join(PKG, 'tsconfig.json') });
  /* the published package's own word on side effects, so the bundler treats the build as an app's would */
  const { sideEffects } = JSON.parse(readFileSync(join(PKG, 'package.json'), 'utf8'));
  writeFileSync(join(out, 'package.json'), JSON.stringify({ type: 'module', sideEffects }));
  const r = await esbuild.build({
    entryPoints: names.map((n) => `use:${n}`), bundle: true, format: 'esm', write: false, outdir: join(out, 'apps'),
    logLevel: 'error', external: ['react', 'react-dom', 'react/*', 'react-dom/*', '@satin-glass/*'],
    plugins: [{ name: 'use', setup(b) {
      b.onResolve({ filter: /^use:/ }, (a) => ({ path: a.path.slice(4), namespace: 'use' }));
      b.onLoad({ filter: /.*/, namespace: 'use' }, (a) => ({ contents: `export { ${a.path} } from './index.js';`, loader: 'js', resolveDir: out }));
    } }],
  });
  return Object.fromEntries(r.outputFiles.map((f) => [basename(f.path, '.js').replace(/^use_/, ''), f.text]));
}

/* A bundle's top-level code, read with TypeScript's parser: what each statement declares and which names it uses
   (identifiers only: not a property name after a dot or before a colon, nor text in strings and comments). */
type Top = { text: string; declares: string[]; uses: Set<string>; exports: boolean };
function topLevel(text: string): Top[] {
  const file = ts.createSourceFile('bundle.js', text, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
  const bound = (n: ts.BindingName): string[] => ts.isIdentifier(n) ? [n.text] : n.elements.flatMap((e) => ts.isOmittedExpression(e) ? [] : bound(e.name));
  return file.statements.filter((st) => !ts.isImportDeclaration(st)).map((st) => {
    const declares = ts.isVariableStatement(st) ? st.declarationList.declarations.flatMap((d) => bound(d.name))
      : (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name ? [st.name.text] : [];
    const own = new Set<ts.Node>();
    if (ts.isVariableStatement(st)) st.declarationList.declarations.forEach((d) => own.add(d.name));
    else if ((ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st)) && st.name) own.add(st.name);
    const uses = new Set<string>();
    const visit = (n: ts.Node) => {
      if (ts.isIdentifier(n) && !own.has(n)) {
        const p = n.parent;
        const label = (ts.isPropertyAccessExpression(p) && p.name === n) || ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p)
          || ts.isPropertyDeclaration(p) || ts.isGetAccessor(p) || ts.isSetAccessor(p)) && p.name === n);
        if (!label) uses.add(n.text);
      }
      ts.forEachChild(n, visit);
    };
    ts.forEachChild(st, visit);
    const exported = ts.canHaveModifiers(st) && !!ts.getModifiers(st)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    return { text: st.getText(file).split('\n')[0].slice(0, 80), declares, uses, exports: ts.isExportDeclaration(st) || exported };
  });
}
/* top-level code the bundle keeps that its export does not reach: a statement that declares nothing (kept only for
   its effect), or a declaration that neither the export nor such a statement reaches */
function keptForNothing(text: string): string[] {
  const tops = topLevel(text);
  const live = new Set<Top>(tops.filter((t) => t.exports || !t.declares.length));
  for (let grew = true; grew;) {
    grew = false;
    const used = new Set([...live].flatMap((t) => [...t.uses]));
    for (const t of tops) if (!live.has(t) && t.declares.some((d) => used.has(d))) { live.add(t); grew = true; }
  }
  return tops.filter((t) => !t.exports && (!t.declares.length || !live.has(t))).map((t) => t.text);
}
const escape = (s: string) => s.replace(/[$]/g, '\\$');

describe('tree shaking', () => {
  it('brings in only what each export uses', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sg-tree-shake-'));
    try {
      const out = await bundles(dir);
      const got: Record<string, string[]> = {};
      for (const n of names) {
        expect(out[n], n).toBeTypeOf('string');
        /* another export, under its own name or one esbuild gave it to avoid a clash (Button2) */
        const declared = topLevel(out[n]).flatMap((t) => t.declares);
        got[n] = names.filter((m) => m !== n && declared.some((d) => new RegExp(`^${escape(m)}\\d*$`).test(d)));
        expect(keptForNothing(out[n]), n).toEqual([]);
      }
      if (process.env.UPDATE_TREESHAKE === '1') writeFileSync(LIST, `${JSON.stringify(got, null, 1)}\n`);
      expect(got).toEqual(JSON.parse(readFileSync(LIST, 'utf8')));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
