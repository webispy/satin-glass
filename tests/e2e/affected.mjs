// pnpm e2e:affected [--base <ref>] [--dry] [--json] [--files a,b] [--broad] — while working on a component: the e2e suites of
// the exports a change reaches, in Chromium, after a build (about 6 s). `pnpm e2e:changed:quick` is the check before a
// push.
//
// 1. Each changed line of packages/react/src is traced to the top-level declarations on it, through the component
//    manifest (scripts/components.mjs, built afresh): an added or changed line in the working tree, a removed one in
//    the base. A declaration leads to the exports that reach it (an unexported helper to every export using it).
//    Blank lines, comments between statements and types select nothing; a named import selects the declarations
//    that use the names it binds.
// 2. From those exports: the exports that render or call them (usedBy) and those that read a context they provide
//    (consumers), until nothing more is added.
// 3. Their suites (the manifest's `suites`); an export with none but the every-page suites takes the suites whose
//    `// covers:` line names its category.
// 4. A changed e2e suite runs itself; a changed helper (but pw.mjs and pages.mjs, which every suite uses) the suites
//    that import it.
// 5. Not components, but traced: the reference's option tables (apps/docs/src/generated/props.json) run the suites
//    that open the reference; @satin-glass/a2ui's sources, as a docs page would, the suites that open the pages that
//    import it, spec/a2ui.spec.mjs and both languages; run.mjs changed only to register new suites
//    (scripts/suite-registration.mjs), those suites. The workflows that run no suite (all but ci.yml and nightly.yml)
//    are ignored.
// Anything else falls back to `pnpm e2e:changed`'s selection, in Chromium, after the build: a stylesheet or token (a
// rule can style a class in another component's context), core, the docs app, a new or deleted source file,
// module-level code, an import for its side effect, a declaration no export reaches, a base that cannot be read, or
// a file this script does not know.
// Suites that cover every page (render matrix, axe, edge cases, the sweep) are left out unless `--broad` is given or
// the suite itself changed: they run before a push. Chromium only, without the setting variants.
//
// The pages. The suites that walk every docs page (those importing PAGES from pages.mjs; spec/focus.spec.mjs narrows its own
// list the same way) walk only the pages the
// change can reach (E2E_PAGES; `pages` in --json, null for every page) when everything picked was traced to pages:
// a docs page or example changed (the routes that show it, and every route of a page file importing it), an A2UI
// fixture (the pages that draw the fixtures), and every export reached (each export's `pages` in the
// manifest, from the one changed to those that render it or read its context). Every page when any export is on
// every page ('*', the docs frame) or on none, when anything fell back (by category, or everything), with --broad,
// or when a suite that walks every page was picked for itself (it changed, or a helper it imports did).
//
// `select()` is the selection itself, for a manifest already built: scripts/selection.test.mjs asks it for some eighty
// changes, and building the manifest is most of the time one takes. The command, below it, gives it the arguments, the
// environment's base (E2E_BASE) and the manifest, prints what it says, and runs what it picks.
import { readdirSync, readFileSync, realpathSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { posix } from 'node:path';
import { changedFiles } from '../../scripts/changed-files.mjs';
import { manifest, parse } from '../../scripts/components.mjs';
import { addedSuites } from '../../scripts/suite-registration.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const git = (...a) => spawnSync('git', a, { encoding: 'utf8', cwd: ROOT, maxBuffer: 1 << 28 });
const IGNORE = [/\.md$/, /^docs\//, /^LICENSE$/, /^packages\/[^/]+\/LICENSE$/, /^\.github\/(ISSUE_TEMPLATE\/|PULL_REQUEST_TEMPLATE)/, /^packages\/[^/]+\/test\//, /^\.git(ignore|attributes)$/, /^scripts\/components\.json$/,
  /* how long each suite takes: it deals the shares and changes nothing a suite checks (scripts/e2e-times.test.mjs) */
  /^tests\/e2e\/times\.json$/,
  /* the workflows that run no suite (the docs site, publishing); ci.yml and nightly.yml are in SELECTOR, and
     nightly-axe.yml picks the one suite it runs. A workflow that ci.yml or nightly.yml come to call (a reusable one)
     must join them there */
  /^\.github\/workflows\/(?!(?:ci|nightly|nightly-axe)\.yml$)[\w.-]+$/,
  /* the scripts no page and no suite reads (the commit, glossary, release-notes and workflow checks, test:changed, and
     each script's own tests), and docs-props.mjs, whose output (generated/props.json) is traced below when it
     changes; any other script falls back to everything */
  /^scripts\/(?:check-commits|docs-props|glossary|release-notes|test-changed|workflow-scripts)\.mjs$/, /^scripts\/[\w-]+\.test\.mjs$/];

/* what `--json` prints. `base`: the commit compared with (null: none), `files`: the changed ones, `wantBroad`: --broad,
   `known`: the component manifest (read, never written), `log`: what it says on the way */
export function select({ base = null, files, wantBroad = false, known = manifest(), log = () => {} }) {
  const { exports: M, files: DECLS, routeMods: ROUTE_MODS, suiteRoutes: SUITE_ROUTES } = known;
  const targets = new Map();   /* export -> why */
  const suites = new Map();    /* suite -> why */
  /* the pages the change reaches (docs pages changed, and the pages of every export reached), and why every page must
     be walked instead, if it must */
  const reached = new Set();
  let everyPage = null;
  /* the suites E2E_PAGES narrows: those that walk every page, and spec/focus.spec.mjs, which narrows a list of its own. A suite
     that takes only ALL_PAGES from pages.mjs (the router's ids, to check its own list of routes against: the visual
     baselines) or the guides' list (GUIDES, GUIDE_NAMES, which E2E_PAGES never narrows) walks nothing, and E2E_PAGES leaves it as it is */
  const walks = (s) => importsOf(s).includes('pages.mjs') && !onlyRouteIds(s);
  /* a suite picked for itself: one that E2E_PAGES narrows then walks all its pages */
  const pickWhole = (s, why) => { if (!suites.has(s)) suites.set(s, why); if (walks(s)) everyPage ??= `${s}: ${why}`; };
  /* the routes that show a docs module (apps/docs/src/<mod>), or a module that imports a file `named` matches, in any
     form (a component, `?raw` source, a JSON fixture, a glob): a module's own code runs on every route of the page
     file that imports it, not only on the routes whose demo shows it */
  const DOCS_SRC = 'apps/docs/src/';
  const docsMods = (() => {
    const out = [];
    const walk = (dir) => { for (const e of readdirSync(new URL(`${DOCS_SRC}${dir}`, ROOT), { withFileTypes: true })) { if (e.isDirectory()) walk(`${dir}${e.name}/`); else if (/\.tsx?$/.test(e.name)) out.push([`${dir}${e.name.replace(/\.tsx?$/, '')}`, read(`${DOCS_SRC}${dir}${e.name}`)]); } };
    walk('');
    return out;
  })();
  const routesShowing = (mods) => Object.entries(ROUTE_MODS).filter(([, ms]) => ms.some((x) => mods.includes(x))).map(([id]) => id);
  /* routes.ts loads each page lazily (`import('./pages/x')`): a page that reads the routes (the gallery's overview lists
     them) runs none of those pages, so those loaders are not imports of it; its other imports still are */
  const pageLoader = (mod, x) => mod === 'routes' && /^import\s*\(/.test(x[0]) && x[1].startsWith('./pages/');
  const importersOf = (named) => docsMods.filter(([mod, src]) => [...src.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]|import\.meta\.glob[^(]*\(\s*['"]([^'"]+)['"]/g)].some((x) => !pageLoader(mod, x) && named.test(x[1] ?? x[2]))).map(([mod]) => mod);
  const fallback = [];         /* [file, reason] */
  const add = (n, why) => { if (!targets.has(n)) targets.set(n, why); };

  const inRanges = (ranges, l) => ranges.some(([a, b]) => l >= a && l <= b);
  const parseLines = (s) => s.split(',').map((r) => r.split('-').map(Number)).map(([a, b = a]) => [a, b]);

  /* the selection itself, the runner and its shared helpers, the workflows that run the suites (ci.yml, nightly.yml): a
     change to them can change what runs, so everything. nightly-axe.yml runs one suite (NIGHTLY_AXE, below); the
     other workflows (docs, publishing) run none */
  const SELECTOR = /^(tests\/e2e\/(affected|changed|categories|run|pw|pages|flaky-report)\.mjs|scripts\/(ci-plan|components|changed-files|suite-registration)\.mjs|\.github\/workflows\/(ci|nightly)\.yml)$/;
  /* the e2e suites and their helpers, and who imports whom among them (a helper can import another), by their path under
     tests/e2e/: the suites moved to Playwright Test are spec/<name>.spec.mjs (#60), which the runner names them by too */
  const E2E_DIR = 'tests/e2e/';
  const e2eFiles = [...readdirSync(new URL(E2E_DIR, ROOT)).filter((s) => s.endsWith('.mjs')),
    ...(existsSync(new URL(`${E2E_DIR}spec/`, ROOT)) ? readdirSync(new URL(`${E2E_DIR}spec/`, ROOT)).filter((s) => s.endsWith('.spec.mjs')).map((s) => `spec/${s}`) : [])];
  const isSuite = (s) => /^\/\/ covers: /m.test(read(`${E2E_DIR}${s}`));
  /* the files of tests/e2e/ one imports (`from './h.mjs'`, `import '../h.mjs'`, either quote), by the same paths */
  function importsOf(s) { return [...read(`${E2E_DIR}${s}`).matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => posix.join(posix.dirname(s), m[1])); }
  function onlyRouteIds(s) {
    const from = [...read(`${E2E_DIR}${s}`).matchAll(/import\s*(\{[^}]*\}|[^'"]*?)\s*from\s*['"]((?:\.{1,2}\/)+pages\.mjs)['"]/g)];
    return from.length > 0 && from.every((m) => { const names = m[1].startsWith('{') ? m[1].slice(1, -1).split(',').map((n) => n.trim()).filter(Boolean) : []; return names.length > 0 && names.every((n) => ['ALL_PAGES', 'GUIDES', 'GUIDE_NAMES'].includes(n)); });
  }
  /* the specs that compare screenshots (toHaveScreenshot), whose baselines are under spec/__screenshots__/ */
  const shotSpecs = () => e2eFiles.filter((s) => s.startsWith('spec/') && isSuite(s) && /\btoHaveScreenshot\b/.test(read(`${E2E_DIR}${s}`)));
  const consumers = (helper) => {   /* every suite that imports it, directly or through other helpers */
    const seen = new Set([helper]), todo = [helper], out = new Set();
    while (todo.length) { const h = todo.pop(); for (const s of e2eFiles) if (!seen.has(s) && importsOf(s).includes(h)) { seen.add(s); (isSuite(s) ? out : null)?.add(s); todo.push(s); } }
    return [...out];
  };
  /* Playwright Test's settings, fixtures and reporter: every spec runs with them, though none imports the first and last */
  const HARNESS = ['playwright.config.mjs', 'fixtures.mjs', 'line-reporter.mjs'];
  let everything = null;   /* why every suite runs */
  const NIGHTLY_AXE = '.github/workflows/nightly-axe.yml';

  /* the suites that open the reference document, whose entries generated/props.json fills: those that name it, and
     those that walk the reference's pages (WALK, SITE_PAGES in pages.mjs: the render matrix, axe) */
  const REF_SUITES = e2eFiles.filter((s) => isSuite(s) && /\bpw\.REFERENCE\b|[{,]\s*(WALK|SITE_PAGES)\s*[,}]/.test(read(`${E2E_DIR}${s}`)));

  for (const f of files) {
    let m;
    /* the runner, changed only to register new suites (scripts/suite-registration.mjs): those suites */
    if (f === 'tests/e2e/run.mjs' && base && existsSync(new URL(f, ROOT))) {
      const was = git('show', `${base}:${f}`);
      const added = was.status === 0 ? addedSuites(was.stdout, read(f)) : null;
      if (added?.every((s) => e2eFiles.includes(s) && isSuite(s))) {
        for (const s of added) pickWhole(s, 'registered in run.mjs');
        log(`  ${f}: registers ${added.join(', ')} only`); continue;
      }
    }
    /* the reference's option tables (scripts/docs-props.mjs writes them from the types): the reference alone shows them
       (apps/docs/src/api.tsx, reference/entry.tsx), so the suites that open it, those that walk pages walking the
       reference's (E2E_PAGES=reference) and the gallery pages the rest of the change reaches. The source change that
       made them is traced on its own */
    if (f === 'apps/docs/src/generated/props.json') {
      for (const s of REF_SUITES) if (!suites.has(s)) suites.set(s, 'opens the reference (its option tables changed)');
      reached.add('reference');
      log(`  ${f}: the reference (${REF_SUITES.join(', ')})`); continue;
    }
    /* the reference's specs and its list of tokens (scripts/docs-specs.mjs and docs-tokens.mjs write them whenever the
       docs app is built): the same suites */
    if (f === 'scripts/docs-specs.mjs' || f === 'scripts/docs-tokens.mjs') {
      for (const s of REF_SUITES) if (!suites.has(s)) suites.set(s, 'opens the reference (its specs or tokens changed)');
      reached.add('reference');
      log(`  ${f}: the reference (${REF_SUITES.join(', ')})`); continue;
    }
    if (SELECTOR.test(f)) { everything ??= `${f}: the selection, the runner or CI`; continue; }
    /* the nightly axe scan: the workflow runs that one suite (over every reference page, in both languages, which no
       pull request's run does), so a change to it runs the suite, not nothing until the night after the merge */
    if (f === NIGHTLY_AXE) {
      pickWhole('spec/axe.spec.mjs', 'the nightly axe scan runs it');
      log(`  ${f}: runs spec/axe.spec.mjs`); continue;
    }
    /* a baseline picture (spec/__screenshots__/): the specs that compare screenshots; none found, everything */
    if (f.startsWith(`${E2E_DIR}spec/__screenshots__/`)) {
      const specs = shotSpecs();
      if (!specs.length) { everything ??= `${f}: a baseline no spec compares`; continue; }
      for (const s of specs) pickWhole(s, 'its baselines changed');
      log(`  ${f}: a baseline of ${specs.join(', ')}`); continue;
    }
    /* the A2UI fixtures are test data the docs gallery also draws (apps/docs/src/a2ui/gallery.tsx) */
    if (/^packages\/a2ui\/test\/fixtures\//.test(f)) {
      pickWhole('spec/a2ui.spec.mjs', 'changed');
      /* the pages that draw them: the gallery (a glob of them all) and Lab (two by name) */
      const routes = routesShowing(importersOf(/test\/fixtures\//));
      if (routes.length) routes.forEach((r) => reached.add(r)); else everyPage ??= `${f}: no docs page found drawing it`;
      log(`  ${f}: the A2UI gallery (${routes.join(', ')})`); continue;
    }
    if (IGNORE.some((r) => r.test(f))) continue;
    if ((m = f.match(/^packages\/react\/src\/([\w-]+\.tsx?)$/)) && m[1] !== 'index.ts') {
      const file = m[1];
      if (!DECLS[file]) { fallback.push([f, 'a file the manifest does not hold']); continue; }
      if (!base) { fallback.push([f, 'no base to compare with']); continue; }
      const old = git('show', `${base}:${f}`);
      if (old.status !== 0) { fallback.push([f, 'not in the base (a new file)']); continue; }
      if (!existsSync(new URL(f, ROOT))) { fallback.push([f, 'deleted']); continue; }
      const now = parse(f), was = parse(f, old.stdout);
      const nowText = read(f).split('\n'), wasText = old.stdout.split('\n');
      const headDecls = DECLS[file].map((d) => ({ ...d, ranges: parseLines(d.lines) }));
      const ownersByName = Object.fromEntries(DECLS[file].map((d) => [d.name, d.owners]));
      /* as text and as git writes it, whatever the attributes and settings of this clone say */
      const got = git('diff', '--text', '--no-ext-diff', '--no-textconv', '--no-color', '-U0', base, '--', f), diff = got.stdout ?? '';
      let bad = got.status !== 0 ? 'git could not compare it' : null, hunks = 0;
      const hit = (side, l) => {
        const mod = side === 'new' ? now : was, text = side === 'new' ? nowText : wasText;
        if (!(text[l - 1] ?? '').trim() || mod.commentLines.has(l)) return;   /* blank, or a comment between statements */
        const at = side === 'new' ? 'line' : 'removed line';
        /* the declarations on the line (two can share one), by name in the head manifest */
        const names = side === 'new' ? headDecls.filter((x) => inRanges(x.ranges, l)).map((d) => d.name) : was.decls.filter((x) => inRanges(x.ranges, l)).map((d) => d.names.join(','));
        const seed = (name, why) => {
          if (name === '<module>') { bad ??= `${at} ${l}: module-level code`; return; }
          const owners = ownersByName[name];
          if (!owners) { bad ??= `${at} ${l}: ${name} is gone`; return; }
          /* a declaration no export reaches may still run for its effect when the module loads */
          if (!owners.length) { bad ??= `${at} ${l}: ${name} reaches no export`; return; }
          owners.forEach((n) => add(n, why));
        };
        if (names.length) { names.forEach((n) => seed(n, `${file}:${l} (${n})`)); return; }
        if (inRanges(mod.typeRanges, l)) return;   /* a type: nothing at run time */
        const imp = mod.importRanges.find(([a, b]) => l >= a && l <= b);
        if (imp) {
          if (imp[2]) { bad ??= `${at} ${l}: an import for its side effect`; return; }
          /* a named import: the declarations that use the names it binds */
          for (const d of mod.decls) if (imp[3].some((n) => d.refs.has(n))) seed(d.names.join(','), `${file}:${l} (import used by ${d.names[0]})`);
          return;
        }
        bad ??= `${at} ${l}: outside any declaration`;
      };
      for (const h of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
        hunks++;
        const [os, oc, ns, nc] = [+h[1], h[2] === undefined ? 1 : +h[2], +h[3], h[4] === undefined ? 1 : +h[4]];
        for (let l = os; l < os + oc; l++) hit('old', l);
        for (let l = ns; l < ns + nc; l++) hit('new', l);
      }
      if (!hunks && old.stdout !== read(f)) bad ??= 'changed, with no line of it to be read';
      if (bad) fallback.push([f, bad]);
    } else if ((m = f.match(/^apps\/docs\/src\/((?:pages|examples)\/[\w-]+)\.tsx?$/))) {
      /* a docs page or an example (its words, its demos): the suites that open the pages showing it, and the check of
         both languages. The suites find things by their Korean words, so a sentence changed can break one */
      const stem = m[1].split('/').pop();   /* not `base`: that is the commit compared with */
      /* a relative import of a file of that name, with or without its extension and `?raw`; compared, not made into a
         pattern, so that no pattern is built from an argument */
      const routes = [...new Set([...routesShowing([m[1]]), ...routesShowing(importersOf({ test: (from) => /^\.\.?\/(?:.*\/)?([^/]+?)(?:\.tsx?)?(?:\?raw)?$/.exec(from)?.[1] === stem }))])];
      if (!routes.length || !existsSync(new URL(f, ROOT))) { fallback.push([f, 'a docs page no route shows']); continue; }
      /* the suites of every page ('*') open it too */
      const open = Object.entries(SUITE_ROUTES).filter(([, rs]) => rs.includes('*') || rs.some((r) => routes.includes(r))).map(([s]) => s);
      for (const s of [...open, 'spec/i18n.spec.mjs']) if (!suites.has(s)) suites.set(s, `opens ${routes.join(', ')}`);
      routes.forEach((r) => reached.add(r));
      log(`  ${f}: the pages ${routes.join(', ')}`);
    } else if (/^packages\/a2ui\/src\//.test(f)) {
      /* @satin-glass/a2ui: no library component uses it; the docs pages that import it draw it (the A2UI gallery, Lab).
         As for a docs page: the suites that open those pages, its own suite and both languages. This holds while no
         stylesheet of the package loads in the docs frame and no suite imports the package itself: if either changes,
         a change here must reach every page */
      const routes = routesShowing(importersOf(/^@satin-glass\/a2ui(\/|$)/));
      if (!routes.length) { fallback.push([f, 'no docs page found importing @satin-glass/a2ui']); continue; }
      const open = Object.entries(SUITE_ROUTES).filter(([, rs]) => rs.includes('*') || rs.some((r) => routes.includes(r))).map(([s]) => s);
      for (const s of [...open, 'spec/a2ui.spec.mjs', 'spec/i18n.spec.mjs']) if (!suites.has(s)) suites.set(s, `@satin-glass/a2ui, drawn on ${routes.join(', ')}`);
      routes.forEach((r) => reached.add(r));
      log(`  ${f}: @satin-glass/a2ui, the pages ${routes.join(', ')}`);
    } else if ((m = f.match(/^tests\/e2e\/((?:spec\/)?[\w.-]+\.mjs)$/))) {
      /* a suite or helper gone (deleted or renamed away): the runner may still name it, so everything */
      if (!existsSync(new URL(f, ROOT))) { everything ??= `${f}: gone`; continue; }
      if (HARNESS.includes(m[1])) for (const s of e2eFiles.filter((x) => x.startsWith('spec/') && isSuite(x))) pickWhole(s, `runs with ${m[1]}`);
      else if (isSuite(m[1])) pickWhole(m[1], 'changed');
      /* a suite that lost its `// covers:` line is out of the selection, though the runner may still run it */
      else if (base && /^\/\/ covers: /m.test(git('show', `${base}:${f}`).stdout ?? '')) everything ??= `${f}: no longer says what it covers`;
      else for (const s of consumers(m[1])) pickWhole(s, `imports ${m[1]}`);
    } else fallback.push([f, 'not traced by component']);
  }

  log(`base ${base ?? '(none)'}: ${files.length} changed file(s)`);
  /* the files traced by component pick their suites below; the others take e2e:changed's pick for them alone, and the
     two are joined, so a file that needs the wider pick never drops what another file picked */
  let categories = null;
  if (fallback.length && !everything) {
    for (const [f, why] of fallback) log(`  ${f}: ${why}`);
    const r = spawnSync('node', ['tests/e2e/changed.mjs', '--json', '--files', fallback.map(([f]) => f).join(','), ...(base ? ['--base', base] : [])], { cwd: ROOT, encoding: 'utf8' });
    if (r.status !== 0) throw Object.assign(new Error(r.stderr || r.stdout), { status: r.status ?? 1 });
    categories = JSON.parse(r.stdout);
    if (categories.all) everything = categories.why.find((w) => /everything/.test(w)) ?? 'e2e:changed: everything';
  }
  if (everything) {
    log(`  ${everything}\n\n-> every suite, in Chromium`);
    return { how: 'everything', all: true, files: [], broad: [], pages: null, why: [everything] };
  }

  /* what renders them, and what reads a context they provide */
  for (const todo = [...targets.keys()]; todo.length;) {
    const n = todo.pop();
    for (const u of [...M[n].usedBy, ...M[n].consumers]) if (!targets.has(u)) { targets.set(u, `via ${n}`); todo.push(u); }
  }

  /* the pages every export reached is shown on: the suites that walk every page look at whatever is on a page (its
     overflow, contrast, controls, accessible names), not only at the exports they name, so each export counts, picked
     suite or not */
  for (const n of targets.keys()) {
    const pg = M[n].pages;
    if (pg.includes('*')) everyPage ??= `${n} is on every page (the docs frame)`;
    else if (!pg.length) everyPage ??= `${n} is on no docs page the manifest knows`;
    else pg.forEach((r) => reached.add(r));
  }

  /* suites, and what each covers */
  const covers = {};
  for (const f of e2eFiles) {
    const c = read(`tests/e2e/${f}`).match(/^\/\/ covers: ([^(]+?)\s*(?:\(|$)/m);
    if (c) covers[f] = c[1].split(',').map((s) => s.trim());
  }
  const broad = (s) => covers[s]?.includes('*');
  const unowned = [];
  for (const n of targets.keys()) {
    /* its suites, those of every page too: they hold checks of it (edge cases' long Tag, its ellipsis in both
       directions), and the manifest links one only when it looks for the export's classes or names it */
    const own = M[n].suites.filter((s) => covers[s]);
    if (own.length) own.forEach((s) => { if (!suites.has(s)) suites.set(s, `of ${n}`); });
    else {
      unowned.push(n);
      for (const [s, c] of Object.entries(covers)) if (c.includes(M[n].category)) pickWhole(s, `${n}'s category (${M[n].category})`);
    }
  }
  /* the category pick for the files not traced by component, joined in; its every-page suites run once, in Chromium */
  if (categories) { everyPage ??= 'a file traced by category'; for (const s of categories.files) if (!suites.has(s)) suites.set(s, 'by category'); }
  const broadPick = (categories?.broad ?? []).filter((s) => !suites.has(s));
  /* every suite picked runs: its own (changed, a docs page it opens, a helper it imports, an export it checks); --broad
     adds every suite of every page */
  if (wantBroad) { everyPage ??= '--broad'; for (const s of Object.keys(covers)) if (broad(s) && !suites.has(s)) suites.set(s, '--broad'); }
  const run = [...suites.keys()].filter((s) => covers[s]).sort();
  /* the pages to walk: null (every page) unless a suite that walks pages runs and all it was picked for is pages */
  const walking = run.filter(walks);
  const pages = walking.length && !everyPage && !broadPick.length && reached.size ? [...reached].sort() : null;
  const skipped = Object.keys(covers).filter((s) => broad(s) && !suites.has(s) && !broadPick.includes(s)).sort();

  const list = [...targets.entries()];
  log(`\n-> exports: ${list.length ? list.slice(0, 12).map(([n, w]) => `${n} (${w})`).join(', ') : '(none)'}${list.length > 12 ? `, and ${list.length - 12} more` : ''}`);
  if (unowned.length) log(`-> by category (no suite known to look at them): ${unowned.join(', ')}`);
  log(`-> Chromium: ${run.join(', ') || '(none)'}`);
  if (broadPick.length) log(`-> once, every page (by category): ${broadPick.join(', ')}`);
  if (skipped.length) log(`-> left for main (every page; --broad runs them): ${skipped.join(', ')}`);
  if (walking.length) log(pages ? `-> pages (${walking.join(', ')} walk only these): ${pages.join(', ')}` : `-> every page (${walking.join(', ')}): ${everyPage ?? 'nothing narrows them'}`);
  return { how: categories ? 'components and categories' : 'components', all: false, files: run, broad: broadPick, pages, ...(walking.length && !pages ? { everyPage: everyPage ?? 'nothing narrows them' } : {}), exports: [...targets.keys()], skipped, ...(categories ? { fallback: fallback.map(([f, why]) => `${f}: ${why}`), why: categories.why } : {}) };
}

/* ---- the command ---- */
/* as scripts/components.mjs: run by the file's real path, not imported */
const asCommand = () => { try { return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url)); } catch { return false; } };
if (asCommand()) {
  const argv = process.argv.slice(2), JSON_OUT = argv.includes('--json'), fi = argv.indexOf('--files');
  const { base, files } = fi >= 0 ? { base: argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : null, files: argv[fi + 1].split(',') } : changedFiles(argv, process.env.E2E_BASE);
  let pick;
  try { pick = select({ base, files, wantBroad: argv.includes('--broad'), log: JSON_OUT ? undefined : console.log }); }
  catch (e) { if (!e.status) throw e; process.stderr.write(e.message); process.exit(e.status); }
  if (JSON_OUT) { console.log(JSON.stringify(pick)); process.exit(0); }
  if (!pick.all && !pick.files.length && !pick.broad.length) { console.log('\n-> nothing to run'); process.exit(0); }
  if (argv.includes('--dry')) process.exit(0);
  /* the packages and the docs, as the suites read them (about 6 s) */
  for (const args of [['build'], ['--filter', 'docs', 'build']]) { const r = spawnSync('pnpm', args, { stdio: 'inherit', cwd: ROOT }); if (r.status !== 0) process.exit(r.status ?? 1); }
  const env = { ...process.env, E2E_ENGINES: 'chromium', E2E_CHANGED: '1', E2E_PAGES: pick.pages?.join(',') ?? '', ...(pick.all ? {} : { E2E_FILES: pick.files.join(','), E2E_BROAD: pick.broad.join(',') }) };
  process.exit(spawnSync('node', ['tests/e2e/run.mjs'], { stdio: 'inherit', cwd: ROOT, env }).status ?? 1);
}
