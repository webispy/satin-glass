// node scripts/components.mjs [--check] [--show Name,Name] — the component manifest, scripts/components.json, read
// from the sources rather than kept by hand. `pnpm e2e:affected` (tests/e2e/affected.mjs) builds it afresh with
// `manifest()` rather than reading the file; the file is for people to read, and CI checks it is current.
//
// exports: every runtime export of @satin-glass/react (components, hooks, helpers), from the TypeScript AST of
// packages/react/src:
//   src          where it is declared (file:lines)
//   category     its entry point (src/entries/<category>.ts)
//   uses         the other exports it renders or calls, directly or through unexported code (not through another
//                export: that one lists its own); usedBy, the reverse
//   consumers    the exports that read a context it provides (`<X.Provider>`), directly: RadioGroup -> Radio;
//                ThemeProvider -> useTheme, useLocale … (whose callers follow through usedBy). A change to a provider
//                reaches them although neither renders the other
//   internals    the unexported declarations it reaches (file:name), shared helpers among them
//   core         what it imports from @satin-glass/core
//   classes      the sg- classes it writes (a class built from a template, `sg-btn--${tone}`, as its prefix*)
//   stylesheets  the packages/core/styles files that mention those classes (including rules that only style them in
//                another component's context)
//   pages        the docs routes that show it: through the page's code, an example or helper it imports, the
//                A2UI renderer on a page that uses it, or the docs frame on every page ("*")
//   suites       the e2e suites that name it on a `// components:` line, or that look for one of its classes on a
//                page that shows it (inferred: a suite that finds it by role or text alone is missed; the line is for
//                those). An element that draws nothing (Tab, `(props): null`) is used by the export whose props name
//                its props' type (TabBar) and takes that export's suites
// files: for each source file, every top-level declaration with its lines and the exports it belongs to (its owners),
//   so a changed line in an unexported helper (overlay-hooks' useAnchored, charts' useMorph) leads to the exports
//   that reach it.
// --check fails when scripts/components.json differs from what the sources give (CI), or scripts/forwarding.json misses
// an export or a fixture (forwardingProblems below), or a component has no exported `<Name>Props` (propsProblems below);
// --show prints the named exports.
import ts from 'typescript';
import { readFileSync, readdirSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const ROOT = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const ls = (d) => readdirSync(new URL(d, ROOT));
const OUT = 'scripts/components.json';
export const CATS = ['foundation', 'controls', 'layout', 'navigation', 'selection', 'overlays', 'feedback', 'data'];
export const SRC = 'packages/react/src/';

/* ---- a module's top-level declarations and what each refers to ---- */
const CLASS_RE = /sg-[a-z0-9_-]*[a-z0-9_-]/g;
/* text: the module's source (default: the file on disk; the base version when tracing removed lines) */
export function parse(path, text = read(path)) {
  const sf = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const imports = {};   /* local name -> { from, name } */
  const importRanges = [];   /* [first, last, side effect only, the local names it binds] */
  const typeRanges = [];
  const defaults = [];   /* names given by `export default Name` */
  const typeDecls = {};   /* a type alias or interface -> the type names it uses */
  const decls = [];     /* { names, exported, ranges:[[a,b]], refs, provides, classes } */
  const reexports = [];   /* { alias, from, name }: exported here, declared in another module */
  const line = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;
  /* from the first line of the comments above it (they belong to it), to its end */
  const range = (st) => { const full = st.getFullStart(), skip = text.slice(full).search(/\S/); return [line(full + Math.max(0, skip)), line(st.end)]; };
  /* statements that declare nothing (`createRoot(…).render(…)`): what they refer to, under '<module>' */
  const loose = { names: ['<module>'], exported: false, ranges: [], refs: new Set(), typeRefs: new Set(), provides: new Set(), classes: new Set() };
  for (const st of sf.statements) {
    if (ts.isImportDeclaration(st)) {
      const bound = [];
      importRanges.push([...range(st), !st.importClause, bound]);
      if (st.importClause?.isTypeOnly) continue;
      const from = st.moduleSpecifier.text, b = st.importClause?.namedBindings;
      if (st.importClause?.name) { imports[st.importClause.name.text] = { from, name: 'default' }; bound.push(st.importClause.name.text); }
      if (b && ts.isNamedImports(b)) for (const e of b.elements) if (!e.isTypeOnly) { imports[e.name.text] = { from, name: (e.propertyName ?? e.name).text }; bound.push(e.name.text); }
      if (b && ts.isNamespaceImport(b)) { imports[b.name.text] = { from, name: '*' }; bound.push(b.name.text); }
      continue;
    }
    /* types change nothing at run time: their lines are noted so a change to them selects nothing */
    if (ts.isInterfaceDeclaration(st) || ts.isTypeAliasDeclaration(st)) {
      typeRanges.push(range(st));
      const t = { typeRefs: new Set() };
      const walk = (n) => { if (ts.isTypeReferenceNode(n) && ts.isIdentifier(n.typeName)) t.typeRefs.add(n.typeName.text); ts.forEachChild(n, walk); };
      ts.forEachChild(st, walk);
      typeDecls[st.name.text] = t.typeRefs;
      continue;
    }
    /* `export { x } from './file'`, or `export { x }` of an imported x: x is exported here, declared there */
    if (ts.isExportDeclaration(st)) {
      if (!st.isTypeOnly && st.exportClause && ts.isNamedExports(st.exportClause)) for (const e of st.exportClause.elements) {
        if (e.isTypeOnly) continue;
        const local = (e.propertyName ?? e.name).text;
        const from = st.moduleSpecifier ? { from: st.moduleSpecifier.text, name: local } : imports[local];
        if (from) reexports.push({ alias: e.name.text, ...from });
      }
      continue;
    }
    /* `export default Name`: the default import is that declaration */
    if (ts.isExportAssignment(st) && !st.isExportEquals && ts.isIdentifier(st.expression)) { defaults.push(st.expression.text); continue; }
    let names = [];
    if (ts.isFunctionDeclaration(st) || ts.isClassDeclaration(st) || ts.isEnumDeclaration(st)) { if (st.name) names = [st.name.text]; }
    else if (ts.isVariableStatement(st)) names = st.declarationList.declarations.filter((d) => ts.isIdentifier(d.name)).map((d) => d.name.text);
    else if (ts.isExpressionStatement(st)) {
      /* `Button.displayName = …`: belongs to Button, as a range of its own */
      const t = st.expression;
      const target = ts.isBinaryExpression(t) && ts.isPropertyAccessExpression(t.left) && ts.isIdentifier(t.left.expression) ? t.left.expression.text : null;
      const d = target && decls.find((x) => x.names.includes(target));
      if (d) { collect(st, d); d.ranges.push(range(st)); } else { collect(st, loose); loose.ranges.push(range(st)); }
      continue;
    } else { collect(st, loose); loose.ranges.push(range(st)); continue; }
    if (!names.length) continue;
    const exported = !!st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    /* `export default function Name`: imported as `default` */
    if (st.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)) names = [...names, 'default'];
    const d = { names, exported, ranges: [range(st)], refs: new Set(), typeRefs: new Set(), provides: new Set(), classes: new Set() };
    /* an element that draws nothing (`function Tab(props: TabProps): null`): its parent reads its props */
    if (ts.isFunctionDeclaration(st) && st.type?.kind === ts.SyntaxKind.LiteralType && st.type.literal.kind === ts.SyntaxKind.NullKeyword) {
      const t = st.parameters[0]?.type;
      if (t && ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName)) d.propsOf = t.typeName.text;
    }
    collect(st, d);
    decls.push(d);
  }
  for (const n of defaults) { const d = decls.find((x) => x.names.includes(n)); if (d && !d.names.includes('default')) d.names.push('default'); }
  if (loose.ranges.length) decls.push(loose);
  /* lines that hold only a comment between statements (above a declaration, the file's header): not code */
  const commentLines = new Set(), comments = [...sf.statements.map((st) => st.getFullStart()), sf.endOfFileToken.getFullStart()].flatMap((pos) => ts.getLeadingCommentRanges(text, pos) ?? []);
  /* the file with those comments blanked: a line that still holds something is code too (`/* why *\/ init();`) */
  let rest = '', at = 0;
  for (const c of comments) if (c.pos >= at) { rest += text.slice(at, c.pos) + text.slice(c.pos, c.end).replace(/[^\r\n\u2028\u2029]/g, ' '); at = c.end; }
  const left = (rest + text.slice(at)).split(/\r\n|[\r\n\u2028\u2029]/);   /* lines as TypeScript counts them */
  for (const c of comments) for (let l = line(c.pos); l <= line(c.end); l++) if (!left[l - 1].trim()) commentLines.add(l);
  function collect(node, d) {
    const visit = (n) => {
      if (ts.isTypeNode(n) || ts.isInterfaceDeclaration(n) || ts.isTypeAliasDeclaration(n)) {
        /* types say nothing at run time, but the names they use tie an element that draws nothing to its parent */
        const types = (t) => { if (ts.isTypeReferenceNode(t) && ts.isIdentifier(t.typeName)) d.typeRefs.add(t.typeName.text); ts.forEachChild(t, types); };
        types(n);
        return;
      }
      if (ts.isIdentifier(n)) {
        const p = n.parent;
        const isName = (ts.isPropertyAccessExpression(p) && p.name === n) || (ts.isPropertyAssignment(p) && p.name === n) || (ts.isJsxAttribute(p) && p.name === n);
        if (!isName) d.refs.add(n.text);
      }
      /* X.Provider: this declaration provides context X */
      if (ts.isPropertyAccessExpression(n) && n.name.text === 'Provider' && ts.isIdentifier(n.expression)) d.provides.add(n.expression.text);
      if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddle(n) || ts.isTemplateTail(n)) {
        const s = n.text;
        for (const m of s.matchAll(CLASS_RE)) {
          /* a class cut off by `${…}` is a prefix: kept with a trailing * */
          const cut = (ts.isTemplateHead(n) || ts.isTemplateMiddle(n)) && m.index + m[0].length === s.length;
          d.classes.add(cut ? `${m[0]}*` : m[0]);
        }
      }
      ts.forEachChild(n, visit);
    };
    ts.forEachChild(node, visit);
  }
  return { imports, importRanges, typeRanges, typeDecls, commentLines, defaults, decls, reexports };
}
const lines = (ranges) => ranges.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(',');

export function manifest() {
  /* ---- the library: every declaration of packages/react/src as a node ---- */
  const mods = {};
  for (const f of ls(SRC).filter((f) => /\.tsx?$/.test(f) && f !== 'index.ts')) mods[f.replace(/\.tsx?$/, '')] = { file: f, ...parse(`${SRC}${f}`) };
  const nodeOf = {};   /* 'mod:name' -> decl */
  for (const [m, { decls }] of Object.entries(mods)) for (const d of decls) { d.mod = m; d.id = `${m}:${d.names[0]}`; for (const n of d.names) nodeOf[`${m}:${n}`] = d; }
  const resolve = (mod, name) => {
    const local = nodeOf[`${mod}:${name}`]; if (local) return local;
    const imp = mods[mod].imports[name];
    return imp?.from.startsWith('./') ? declOf(imp.from.slice(2), imp.name) : undefined;
  };
  /* a module's export, through its re-exports (messages.ts re-exports messagesFor from words.ts) */
  const declOf = (mod, name, depth = 0) => {
    const d = nodeOf[`${mod}:${name}`]; if (d || !mods[mod] || depth > 8) return d;
    const r = mods[mod].reexports.find((x) => x.alias === name);
    return r?.from.startsWith('./') ? declOf(r.from.slice(2), r.name, depth + 1) : undefined;
  };
  for (const d of Object.values(nodeOf)) {
    d.edges = new Set(); d.core = new Set(); d.ctx = new Set();
    for (const r of d.refs) {
      if (d.names.includes(r)) continue;
      const t = resolve(d.mod, r);
      if (t) d.edges.add(t);
      else if (mods[d.mod].imports[r]?.from.startsWith('@satin-glass/core')) d.core.add(mods[d.mod].imports[r].name);
    }
    for (const p of d.provides) { const t = resolve(d.mod, p); if (t) d.ctx.add(t); }
  }

  /* exports, with their category, from the entries (named re-exports, aliases too, or all a re-exported file exports) */
  const catOf = {}, exportNode = {};
  for (const c of CATS) {
    const src = read(`${SRC}entries/${c}.ts`);
    for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*from '\.\.\/([\w-]+)'/g)) for (const n of m[1].split(',')) {
      const raw = n.trim(); if (!raw || raw.startsWith('type ')) continue;
      const [orig, alias = orig] = raw.split(/\s+as\s+/);
      const d = declOf(m[2], orig); if (d) { catOf[alias] ??= c; exportNode[alias] ??= d; }
    }
    for (const m of src.matchAll(/export \* from '\.\.\/([\w-]+)'/g)) {
      for (const d of mods[m[1]].decls) if (d.exported) for (const n of d.names) if (n !== 'default') { catOf[n] ??= c; exportNode[n] ??= d; }
      /* a plain function a component's module re-exports from the file it is declared in (src/pure.ts) */
      for (const r of mods[m[1]].reexports) { const d = r.from.startsWith('./') ? declOf(r.from.slice(2), r.name) : undefined; if (d) { catOf[r.alias] ??= c; exportNode[r.alias] ??= d; } }
    }
  }
  const exportsOfNode = new Map();
  for (const [n, d] of Object.entries(exportNode)) { if (!exportsOfNode.has(d)) exportsOfNode.set(d, []); exportsOfNode.get(d).push(n); }
  /* an element that draws nothing is read by the export whose props name its props' type (TabBar's children:
     ReactElement<TabProps>): TabBar uses Tab, though it never renders it */
  /* the type names a declaration uses, through the module's type aliases and interfaces (TabBar -> TabBarProps ->
     TabProps) */
  const typeNames = (d) => {
    const seen = new Set(d.typeRefs), todo = [...d.typeRefs], types = mods[d.mod].typeDecls;
    while (todo.length) for (const t of types[todo.pop()] ?? []) if (!seen.has(t)) { seen.add(t); todo.push(t); }
    return seen;
  };
  for (const el of exportsOfNode.keys()) if (el.propsOf) {
    for (const d of exportsOfNode.keys()) if (d !== el && d.mod === el.mod && typeNames(d).has(el.propsOf)) d.edges.add(el);
  }

  /* ---- stylesheets: which files mention a class ---- */
  const STY = 'packages/core/styles/';
  const sheetClasses = {};
  for (const f of ls(STY).filter((f) => f.endsWith('.css'))) sheetClasses[f] = new Set([...read(`${STY}${f}`).matchAll(/\.(sg-[a-z0-9_-]*[a-z0-9_-])/g)].map((m) => m[1]));
  const sheetsFor = (cls) => Object.keys(sheetClasses).filter((f) => [...cls].some((c) => (c.endsWith('*') ? [...sheetClasses[f]].some((s) => s.startsWith(c.slice(0, -1))) : sheetClasses[f].has(c)))).sort();

  /* ---- each export: walk its unexported code, stop at other exports ---- */
  const out = {}, ownersOf = new Map(), provided = new Map();   /* decl -> exports reaching it; context decl -> providers */
  const own = (d, n) => { if (!ownersOf.has(d)) ownersOf.set(d, new Set()); ownersOf.get(d).add(n); };
  for (const [name, root] of Object.entries(exportNode)) {
    const seen = new Set([root]), todo = [root], uses = new Set(), internals = new Set(), classes = new Set(), core = new Set();
    own(root, name);
    while (todo.length) {
      const d = todo.pop();
      d.classes.forEach((c) => classes.add(c)); d.core.forEach((c) => core.add(c));
      d.ctx.forEach((c) => { if (!provided.has(c)) provided.set(c, new Set()); provided.get(c).add(name); });
      for (const e of d.edges) {
        if (seen.has(e)) continue; seen.add(e);
        const ex = exportsOfNode.get(e);
        if (ex) { if (e !== root) ex.forEach((x) => uses.add(x)); continue; }
        internals.add(e.id); own(e, name); todo.push(e);
      }
    }
    out[name] = {
      src: `${mods[root.mod].file}:${lines(root.ranges)}`, category: catOf[name],
      uses: [...uses].sort(), usedBy: [], consumers: [], internals: [...internals].sort(), core: [...core].sort(),
      classes: [...classes].sort(), stylesheets: sheetsFor(classes), pages: [], suites: [],
    };
  }
  for (const [n, e] of Object.entries(out)) for (const u of e.uses) out[u]?.usedBy.push(n);
  /* consumers: the exports that reach a provided context other than by providing it */
  for (const [c, providers] of provided) for (const p of providers) for (const n of ownersOf.get(c) ?? []) if (n !== p && !out[p].consumers.includes(n)) out[p].consumers.push(n);

  /* ---- docs pages ---- */
  const routes = read('apps/docs/src/routes.ts');
  const lazy = Object.fromEntries([...routes.matchAll(/const (\w+) = \(\) => import\('\.\/pages\/([\w-]+)'\)/g)].map((m) => [m[1], m[2]]));
  const DOCS = 'apps/docs/src/';
  const docMods = {};
  const fileOf = (rel) => [`${rel}.tsx`, `${rel}.ts`, `${rel}/index.tsx`, `${rel}/index.ts`].find((f) => existsSync(new URL(`${DOCS}${f}`, ROOT)));
  const docMod = (rel) => { if (!(rel in docMods)) { const f = fileOf(rel); docMods[rel] = f ? parse(`${DOCS}${f}`) : null; } return docMods[rel]; };
  const relOf = (from, spec) => new URL(spec, new URL(`${DOCS}${from}`, ROOT)).pathname.slice(new URL(DOCS, ROOT).pathname.length);
  /* the library names a docs declaration reaches (through its module and the docs modules it imports), and whether
     it reaches the A2UI renderer */
  const reach = (rel, name, acc = { names: new Set(), a2ui: false, mods: new Set() }, seen = new Set()) => {
    const key = `${rel}:${name}`; if (seen.has(key)) return acc; seen.add(key);
    const m = docMod(rel); if (!m) return acc;
    acc.mods.add(rel);
    const d = m.decls.find((x) => x.names.includes(name));
    if (!d) {
      /* `export default Name` of an imported Name: on to where it comes from */
      const imp = name === 'default' && m.defaults.length ? m.imports[m.defaults[0]] : null;
      if (imp?.from.startsWith('.')) reach(relOf(rel, imp.from), imp.name, acc, seen);
      return acc;
    }
    for (const r of d.refs) {
      const imp = m.imports[r];
      if (imp?.from.startsWith('@satin-glass/react')) acc.names.add(imp.name);
      else if (imp?.from.startsWith('@satin-glass/a2ui')) acc.a2ui = true;
      else if (imp?.from.startsWith('.')) reach(relOf(rel, imp.from), imp.name, acc, seen);
      else if (!imp && m.decls.some((x) => x.names.includes(r))) reach(rel, r, acc, seen);
    }
    return acc;
  };
  /* what the A2UI renderer draws with */
  const a2uiNames = new Set();
  const walkA2ui = (dir) => { for (const f of ls(dir)) { if (/\.tsx?$/.test(f)) for (const m of read(`${dir}${f}`).matchAll(/import\s*\{([^}]*)\}\s*from '@satin-glass\/react[^']*'/g)) m[1].split(',').map((s) => s.trim()).filter((s) => s && !s.startsWith('type ')).forEach((s) => a2uiNames.add(s.split(/\s+as\s+/)[0])); else if (!f.includes('.')) walkA2ui(`${dir}${f}/`); } };
  walkA2ui('packages/a2ui/src/');
  const show = (n, id) => {   /* a page that shows X shows what X renders too */
    const todo = [n], seen = new Set();
    while (todo.length) { const x = todo.pop(); if (seen.has(x) || !out[x]) continue; seen.add(x); if (!out[x].pages.includes(id)) out[x].pages.push(id); todo.push(...out[x].uses); }
  };
  const ROUTES = [], routeMods = {};   /* route id -> the docs modules its page reaches (pages/x, examples/y …) */
  for (const m of routes.matchAll(/\{\s*id: '([a-z0-9-]+)',(?:(?!\bid: ')[\s\S])*?el: page\((?:(\w+)|\(\) => import\('\.\/pages\/([\w-]+)'\)),\s*'(\w+)'\)/g)) {
    const [, id, ident, file, comp] = m;
    ROUTES.push(id);
    const r = reach(`pages/${file ?? lazy[ident]}`, comp);
    routeMods[id] = [...r.mods].sort();
    r.names.forEach((n) => show(n, id));
    if (r.a2ui) a2uiNames.forEach((n) => show(n, id));
  }
  /* every route, or a page drops out of the manifest without a word */
  const declared = [...routes.matchAll(/\bid: '([a-z0-9-]+)'/g)].length;
  if (ROUTES.length < 15 || ROUTES.length !== declared) throw new Error(`read ${ROUTES.length} of the ${declared} routes in apps/docs/src/routes.ts: page(…) written in a form this script does not know`);
  /* the docs frame (main.tsx and what it imports, not the lazily loaded pages) is on every page */
  const frame = { names: new Set(), a2ui: false, mods: new Set() };
  for (const d of docMod('main').decls) reach('main', d.names[0], frame);
  frame.names.forEach((n) => show(n, '*'));
  for (const e of Object.values(out)) if (e.pages.includes('*')) e.pages = ['*'];

  /* ---- suites: a `// components:` line, and the classes they look for on the pages they open ---- */
  const E2E = 'tests/e2e/';
  const writers = {};   /* class -> exports that write it */
  for (const [n, e] of Object.entries(out)) for (const c of e.classes) (writers[c] ??= []).push(n);
  const routeSet = new Set(ROUTES), suiteRoutes = {};   /* suite -> the routes it opens ('*': every page) */
  const covered = [];
  /* by their path under tests/e2e/, as the runner names them: the suites moved to Playwright Test are
     spec/<name>.spec.mjs (#60), and import pages.mjs as ../pages.mjs */
  const suiteFiles = [...ls(E2E).filter((f) => f.endsWith('.mjs')), ...(existsSync(new URL(`${E2E}spec/`, ROOT)) ? ls(`${E2E}spec/`).filter((f) => f.endsWith('.spec.mjs')).map((f) => `spec/${f}`) : [])];
  for (const f of suiteFiles) {
    const src = read(`${E2E}${f}`);
    if (!/^\/\/ covers: /m.test(src)) continue;   /* helpers and runners */
    covered.push(f);
    /* the pages it opens (`#/id`, or an id passed to its own `go('table')`), or every page when it walks them all
       (imports PAGES, or WALK with the other documents' pages too, from pages.mjs; one that only narrows a list of its own
       with `within` opens that list) */
    const visits = new RegExp(`import\\s*\\{[^}]*\\b(?:PAGES|WALK)\\b[^}]*\\}\\s*from\\s*'${f.startsWith('spec/') ? '\\.\\.' : '\\.'}/pages\\.mjs'`).test(src) ? null : new Set([...src.matchAll(/#\/([a-z0-9-]+)|['"`]([a-z0-9-]+)['"`]/g)].map((m) => m[1] ?? m[2]).filter((id) => routeSet.has(id)));
    suiteRoutes[f] = visits ? [...visits].sort() : ['*'];
    const onPage = (n) => !visits || out[n].pages.some((p) => p === '*' || visits.has(p));
    const hit = new Set();
    for (const m of src.matchAll(CLASS_RE)) {
      for (const n of writers[m[0]] ?? []) if (onPage(n)) hit.add(n);
      for (const [c, ns] of Object.entries(writers)) if (c.endsWith('*') && m[0].startsWith(c.slice(0, -1))) ns.filter(onPage).forEach((n) => hit.add(n));
    }
    for (const n of src.match(/^\/\/ components: ([^(]*)/m)?.[1].split(',').map((s) => s.trim()).filter(Boolean) ?? []) {
      if (!out[n]) throw new Error(`${E2E}${f}: \`// components:\` names ${n}, which @satin-glass/react does not export`);
      hit.add(n);
    }
    for (const n of hit) out[n].suites.push(f);
  }
  /* every suite must be one the runner runs: one it does not runs nowhere, in CI or in \`pnpm e2e:affected\`
     (spec/statusbar.spec.mjs went unrun so). The runner says so itself, asked for them all in its list mode, which starts
     nothing; reading its source for the names passed a registration commented out, or a name in its table of times */
  const asked = spawnSync(process.execPath, [fileURLToPath(new URL(`${E2E}run.mjs`, ROOT))], { cwd: fileURLToPath(ROOT), encoding: 'utf8',
    env: { ...process.env, E2E_LIST: '1', E2E_ENGINES: 'chromium', E2E_FILES: covered.join(','), E2E_BROAD: '', E2E_PAGES: '' } });
  if (asked.status !== 0) throw new Error(`every e2e suite with a \`// covers:\` line must be registered in ${E2E}run.mjs: ${(asked.stderr || asked.stdout).trim()}`);
  /* an element that draws nothing is tested through the export that reads it: Tab through TabBar's suites */
  for (const [n, d] of Object.entries(exportNode)) if (d.propsOf) for (const u of out[n].usedBy) for (const f of out[u].suites) if (!out[n].suites.includes(f)) out[n].suites.push(f);
  for (const e of Object.values(out)) { e.pages.sort(); e.suites.sort(); e.usedBy.sort(); e.consumers.sort(); }

  /* ---- files: each declaration's lines and owners ---- */
  const files = {};
  for (const { file, decls } of Object.values(mods)) {
    files[file] = decls.map((d) => ({ name: d.names.join(','), lines: lines(d.ranges), owners: [...(ownersOf.get(d) ?? [])].sort() }));
  }
  const exportsSorted = Object.fromEntries(Object.keys(out).sort().map((k) => [k, out[k]]));
  const filesSorted = Object.fromEntries(Object.keys(files).sort().map((k) => [k, files[k]]));
  return { exports: exportsSorted, files: filesSorted, routes: ROUTES, routeMods, suiteRoutes };
}

/* ---- M3 (#395): ref and attribute forwarding, scripts/forwarding.json ----
   Every capitalised export has an entry: a `target` (the element its ref and an app's attributes reach, as a
   selector; `routes` for options that go elsewhere) or `exempt` with a reason. A target needs a fixture in
   packages/react/test/forwarding.fixtures.tsx, which forwarding.test.tsx renders: a key of its `fixtures` object, or
   a name in its `icons` list. A `todo` (not done yet) is listed when the manifest is written and fails --check. */
export function forwardingProblems(exports) {
  const reg = JSON.parse(read('scripts/forwarding.json'));
  /* the keys of the `fixtures` object and the names in the `icons` list, read from the parsed file (not every mention) */
  const path = 'packages/react/test/forwarding.fixtures.tsx';
  const sf = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const fixtures = new Set();
  for (const st of sf.statements) {
    if (!ts.isVariableStatement(st)) continue;
    for (const d of st.declarationList.declarations) {
      const name = ts.isIdentifier(d.name) ? d.name.text : '';
      if (name === 'icons' && d.initializer && ts.isArrayLiteralExpression(d.initializer)) {
        for (const el of d.initializer.elements) if (ts.isStringLiteral(el)) fixtures.add(el.text);
      }
      if (name === 'fixtures' && d.initializer && ts.isObjectLiteralExpression(d.initializer)) {
        for (const pr of d.initializer.properties) if (pr.name && (ts.isIdentifier(pr.name) || ts.isStringLiteral(pr.name))) fixtures.add(pr.name.text);
      }
    }
  }
  const comps = Object.keys(exports).filter((n) => /^[A-Z]/.test(n));
  const out = [];
  for (const n of comps) {
    const e = reg[n];
    if (!e) { out.push(`${n}: no entry in scripts/forwarding.json`); continue; }
    if (e.exempt) { if (typeof e.exempt !== 'string' || !e.exempt.trim()) out.push(`${n}: exempt without a reason`); continue; }
    if (e.todo) out.push(`${n}: not done yet (todo)`);
    else if (typeof e.target !== 'string') out.push(`${n}: neither a target nor exempt`);
    if (!fixtures.has(n)) out.push(`${n}: no fixture in forwarding.fixtures.tsx`);
  }
  for (const n of Object.keys(reg)) if (!comps.includes(n)) out.push(`${n}: in scripts/forwarding.json but not exported`);
  const todo = comps.filter((n) => reg[n]?.todo);
  return { problems: out, todo };
}

/* ---- each component's options have an exported type of their own (#812) ----
   Every capitalised export needs a `<Name>Props` that an app can import from the same places as the component: the
   package's entry (src/index.ts) and its category's (src/entries/<category>.ts). SHARED: components that take one
   type between them, named here; an entry that is no longer needed is a problem too. */
const SHARED = [
  { type: 'IconProps', of: (e) => e.src.startsWith('icons.tsx:') },   /* the glyphs (icons.tsx): each takes an SVG's attributes and nothing else */
];
/* the types and interfaces a module exports, its re-exports included */
function typesOf(path) {
  const names = new Set(), dir = path.slice(0, path.lastIndexOf('/') + 1);
  const sf = ts.createSourceFile(path, read(path), ts.ScriptTarget.Latest, true, path.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  for (const st of sf.statements) {
    if ((ts.isTypeAliasDeclaration(st) || ts.isInterfaceDeclaration(st)) && st.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) names.add(st.name.text);
    if (!ts.isExportDeclaration(st)) continue;
    if (st.exportClause && ts.isNamedExports(st.exportClause)) { for (const e of st.exportClause.elements) if (st.isTypeOnly || e.isTypeOnly) names.add(e.name.text); }
    else if (!st.exportClause && st.moduleSpecifier.text.startsWith('.')) {
      const to = new URL(`${dir}${st.moduleSpecifier.text}`, ROOT).href.slice(ROOT.href.length);
      const file = [`${to}.tsx`, `${to}.ts`].find((f) => existsSync(new URL(f, ROOT)));
      if (file) for (const n of typesOf(file)) names.add(n);
    }
  }
  return names;
}
export function propsProblems(exports) {
  const index = `${SRC}index.ts`, typesAt = Object.fromEntries([index, ...CATS.map((c) => `${SRC}entries/${c}.ts`)].map((p) => [p, typesOf(p)]));
  const comps = Object.keys(exports).filter((n) => /^[A-Z]/.test(n)), out = [];
  for (const n of comps) {
    const type = SHARED.find((s) => s.of(exports[n]))?.type ?? `${n}Props`;
    const without = [index, `${SRC}entries/${exports[n].category}.ts`].filter((p) => !typesAt[p].has(type));
    if (without.length) out.push(`${n} (${exports[n].src}): ${type} is not exported from ${without.join(' or ')}`);
  }
  for (const s of SHARED) if (!comps.some((n) => s.of(exports[n]))) out.push(`${s.type}: in SHARED (scripts/components.mjs), but no component takes it`);
  return out;
}

/* ---- the command ---- */
/* run as the command, not imported: by the file's real path, as a link to it gives another path; no file at all
   (`node -` reading an import from stdin) is an import */
const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const { exports, files } = manifest();
  const json = `${JSON.stringify({ exports, files }, null, 1)}\n`;
  const show = process.argv.indexOf('--show');
  if (show >= 0) { for (const n of process.argv[show + 1].split(',')) console.log(n, JSON.stringify(exports[n], null, 1)); process.exit(0); }
  const fwd = forwardingProblems(exports), untyped = propsProblems(exports);
  if (process.argv.includes('--check')) {
    if (!existsSync(new URL(OUT, ROOT)) || read(OUT) !== json) { console.error(`${OUT} is stale: run node scripts/components.mjs`); process.exit(1); }
    if (fwd.problems.length) { console.error(`scripts/forwarding.json:\n  ${fwd.problems.join('\n  ')}`); process.exit(1); }
    if (untyped.length) { console.error(`components whose options have no exported type (name it \`<Name>Props\`):\n  ${untyped.join('\n  ')}`); process.exit(1); }
    process.exit(0);
  }
  writeFileSync(new URL(OUT, ROOT), json);
  const comps = Object.keys(exports).filter((n) => /^[A-Z]/.test(n));
  console.log(`${OUT}: ${Object.keys(exports).length} exports (${comps.length} capitalised)`);
  console.log(`  no docs page: ${comps.filter((n) => !exports[n].pages.length).join(', ') || '-'}`);
  console.log(`  no suite found: ${comps.filter((n) => !exports[n].suites.length).join(', ') || '-'}`);
  console.log(`  ref and attributes not forwarded yet (#395, M3): ${fwd.todo.length ? `${fwd.todo.length}` : '-'}`);
  for (const p of fwd.problems) console.log(`  forwarding: ${p}`);
  for (const p of untyped) console.log(`  no exported props type: ${p}`);
}
