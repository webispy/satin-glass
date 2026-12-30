// pnpm e2e:changed [--base <ref>] [--dry] [--json] [--files a,b] — the e2e suites that cover what changed (`pnpm e2e` builds first).
//
// 1. Each changed file maps to library categories (foundation, controls, layout, navigation, selection, overlays,
//    feedback, data):
//      packages/react/src/<file>   the categories whose entry (src/entries/<category>.ts) re-exports it or a file
//                                  that imports it (directly or not)
//      packages/core/styles/<c>.css   that category (one of data's five sheets: data)
//      docs pages                  the categories of the library components they import (foundation aside);
//                                  a hand-kept list of what each page shows went stale as pages grew
//      apps/docs/src/docs.css      the pages that use the classes on the changed lines (each line's rule
//                                  selector), then as those pages; a class used by the docs frame or by no
//                                  page, or a changed line outside any class rule, means everything
//    Anything the categories share — tokens, core's behaviour code, foundation, React helpers no entry names, the
//    docs app's frame, build files — and any file this script does not know means: run everything.
// 2. A changed stylesheet that others need (categories.mjs) pulls those in too: overlays ->
//    layout, navigation, selection, data; controls -> those, overlays and feedback; layout -> selection, data;
//    navigation -> selection; selection -> data.
// 3. Every suite says what it covers on a `// covers:` line. A suite runs in all three engines when it covers a
//    selected category or is itself changed. Suites that cover `*` (render matrix, edge cases, axe, reduced motion) run
//    once, in Chromium, when anything in the library changed; `css` (the split-stylesheet check) when a stylesheet
//    did. The timing phase is left to the full run, and performance to `pnpm perf`.
// Before a release the full `pnpm e2e` still runs: this is for checking work in progress quickly.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { posix } from 'node:path';
import { changedFiles } from '../../scripts/changed-files.mjs';
import { CATS, categoryOf, dependents } from './categories.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const IGNORE = [/\.md$/, /^docs\//, /^LICENSE$/, /^packages\/[^/]+\/LICENSE$/, /^\.github\/(ISSUE_TEMPLATE\/|PULL_REQUEST_TEMPLATE)/, /^packages\/[^/]+\/test\//, /^\.git(ignore|attributes)$/, /^tests\/e2e\/times\.json$/];
/* the e2e suites and helpers by their path under tests/e2e/: the suites moved to Playwright Test are spec/<name>.spec.mjs
   (#60), which the runner names them by too */
const E2E = [...readdirSync(new URL('tests/e2e/', ROOT)).filter((f) => f.endsWith('.mjs')),
  ...(existsSync(new URL('tests/e2e/spec/', ROOT)) ? readdirSync(new URL('tests/e2e/spec/', ROOT)).filter((f) => f.endsWith('.spec.mjs')).map((f) => `spec/${f}`) : [])];
/* the files of tests/e2e/ a suite or helper imports (`from './h.mjs'`, `import '../h.mjs'`), by the same paths */
const importsOf = (s) => [...read(`tests/e2e/${s}`).matchAll(/(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)].map((m) => posix.join(posix.dirname(s), m[1]));
/* Playwright Test's settings, fixtures and reporter: every spec runs with them, though none imports the first and last */
const HARNESS = ['playwright.config.mjs', 'fixtures.mjs', 'line-reporter.mjs'];

/* react source file -> categories, from the entries; and who imports whom, so a change reaches the components
   built on the changed file (a component that renders another category's component is covered with it) */
const entryOf = {};
for (const c of CATS) for (const m of read(`packages/react/src/entries/${c}.ts`).matchAll(/from '\.\.\/([\w-]+)'/g)) (entryOf[m[1]] ??= new Set()).add(c);
const importers = {};
for (const f of readdirSync(new URL('packages/react/src/', ROOT))) {
  const name = f.replace(/\.tsx?$/, '');
  if (name === f || name === 'index') continue;
  for (const m of read(`packages/react/src/${f}`).matchAll(/from '\.\/([\w-]+)'/g)) (importers[m[1]] ??= new Set()).add(name);
}
const reach = (name) => { const seen = new Set([name]), todo = [name]; while (todo.length) for (const i of importers[todo.pop()] ?? []) if (!seen.has(i)) { seen.add(i); todo.push(i); } return [...seen]; };

/* library component name -> category, from the entries (named exports, or everything a re-exported file exports) */
const catOfName = {};
for (const c of CATS) {
  const src = read(`packages/react/src/entries/${c}.ts`);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}\s*from '\.\.\/([\w-]+)'/g)) for (const n of m[1].split(',')) { const name = n.trim().replace(/^type\s+/, '').split(/\s+as\s+/).pop(); if (name) catOfName[name] ??= c; }
  for (const m of src.matchAll(/export \* from '\.\.\/([\w-]+)'/g)) {
    const file = readdirSync(new URL('packages/react/src/', ROOT)).find((f) => f.replace(/\.tsx?$/, '') === m[1]);
    for (const e of read(`packages/react/src/${file}`).matchAll(/^export (?:function|const|class|type|interface|enum) (\w+)/gm)) catOfName[e[1]] ??= c;
  }
}
/* a docs page's categories: those of the components it imports, now and at the base (a change that takes a
   component off the page is checked against what the page showed; a deleted page by what it was) — null: only
   foundation -> everything */
const versions = (path) => {
  const out = [];
  try { out.push(read(path)); } catch { /* deleted */ }
  if (base && base !== '(given)') { const r = spawnSync('git', ['show', `${base}:${path}`], { encoding: 'utf8' }); if (r.status === 0) out.push(r.stdout); }
  return out;
};
/* a page and the usage examples it imports (apps/docs/src/examples/, one level): a component shown only inside an
   example is on the page too */
const pageSources = (file) => {
  const own = versions(`apps/docs/src/pages/${file}`);
  const examples = new Set(own.flatMap((src) => [...src.matchAll(/from '\.\.\/examples\/([\w-]+)'/g)].map((m) => m[1])));
  return [...own, ...[...examples].flatMap((x) => versions(`apps/docs/src/examples/${x}.tsx`))];
};
const pageCats = (file) => {
  const imp = pageSources(file).flatMap((src) => [...src.matchAll(/import\s*\{([^}]*)\}\s*from '@satin-glass\/react[^']*'/g)]).flatMap((m) => m[1].split(',').map((n) => n.trim().replace(/^type\s+/, '')));
  const c = [...new Set(imp.map((n) => catOfName[n]).filter((x) => x && x !== 'foundation'))];
  return c.length ? c : null;
};
/* docs.css: the classes on the changed lines (each line's rule selector) -> the files that use them */
const DOCS_DIR = 'apps/docs/src/';
/* every docs module, in any folder (the A2UI gallery's are in a2ui/) */
const docsFiles = readdirSync(new URL(DOCS_DIR, ROOT), { recursive: true }).filter((f) => /\.tsx?$/.test(f));
const docsCssPages = (base) => {
  if (!base || base === '(given)') return null;
  const diff = spawnSync('git', ['diff', '-U0', base, '--', `${DOCS_DIR}docs.css`], { encoding: 'utf8' }).stdout;
  const now = read(`${DOCS_DIR}docs.css`).split('\n');
  const old = spawnSync('git', ['show', `${base}:${DOCS_DIR}docs.css`], { encoding: 'utf8' }).stdout.split('\n');
  const classes = new Map();   /* class -> found on a removed line only (true) */
  for (const h of diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)) {
    for (const [lines, start, count, gone] of [[old, +h[1], h[2] === undefined ? 1 : +h[2], true], [now, +h[3], h[4] === undefined ? 1 : +h[4], false]]) {
      for (let i = start - 1; i < start - 1 + count; i++) {
        if (/^\s*(\/\*.*\*\/)?\s*$/.test(lines[i] ?? '')) continue;   /* blank or a comment alone */
        let j = i; while (j > 0 && !lines[j].includes('{')) j--;   /* the rule this line belongs to */
        const sel = lines[j].split('{')[0];
        const cs = [...sel.matchAll(/\.([A-Za-z][\w-]*)/g)].map((m) => m[1]);
        if (!cs.length) return null;
        cs.filter((c) => !c.startsWith('sg-')).forEach((c) => classes.set(c, (classes.get(c) ?? true) && gone));
      }
    }
  }
  const pages = new Set();
  for (const [c] of classes) {
    const users = docsFiles.filter((f) => new RegExp(`[\\s"'\`]${c}[\\s"'\`]`).test(read(`${DOCS_DIR}${f}`)));
    /* no user found, or one outside the pages: everything (a user not found is no proof there is none) */
    if (!users.length || users.some((f) => !f.startsWith('pages/'))) return null;
    users.forEach((f) => pages.add(f.slice(6)));
  }
  return [...pages];
};

/* --files a,b: pretend these changed (to see what a change would run, with --dry) */
const fi = process.argv.indexOf('--files');
const bi = process.argv.indexOf('--base');
const { base, files } = fi >= 0 ? { base: bi >= 0 ? process.argv[bi + 1] : '(given)', files: process.argv[fi + 1].split(',') } : changedFiles(process.argv.slice(2), process.env.E2E_BASE);
const cats = new Set(), cssCats = new Set(), suites = new Set(), why = [];
let all = false, css = false;
const everything = (f, reason) => { all = true; why.push(`${f}: ${reason} -> everything`); };
for (const f of files) {
  let m;
  if (IGNORE.some((r) => r.test(f)) && !/^packages\/a2ui\/test\/fixtures\//.test(f)) continue;
  if ((m = f.match(/^packages\/react\/src\/entries\/([\w-]+)\.ts$/)) && CATS.includes(m[1]) && m[1] !== 'foundation') {
    cats.add(m[1]); why.push(`${f}: ${m[1]}`);
  } else if ((m = f.match(/^packages\/react\/src\/([\w-]+)\.tsx?$/))) {
    if (!entryOf[m[1]] || entryOf[m[1]].has('foundation')) everything(f, 'shared by every category');
    else {
      const c = new Set(reach(m[1]).flatMap((n) => [...(entryOf[n] ?? [])]));
      if (c.has('foundation')) everything(f, 'used by foundation');
      else { c.forEach((x) => cats.add(x)); why.push(`${f}: ${[...c].join(', ')}`); }
    }
  } else if ((m = f.match(/^packages\/core\/styles\/([\w-]+)\.css$/))) {
    css = true;
    const c = categoryOf(m[1]);
    if (m[1] === 'foundation' || !c) everything(f, 'stylesheet every category builds on'); else { cats.add(c); cssCats.add(c); why.push(`${f}: ${c}`); }
  } else if ((m = f.match(/^apps\/docs\/src\/pages\/([\w-]+\.tsx)$/)) && pageCats(m[1])) {
    const c = pageCats(m[1]); c.forEach((x) => cats.add(x)); why.push(`${f}: ${c.join(', ')}`);
  } else if (f === `${DOCS_DIR}docs.css` && existsSync(new URL(f, ROOT)) && docsCssPages(base)?.length && docsCssPages(base).every((pg) => pageCats(pg))) {
    css = true;   /* the split-stylesheet check reads the docs stylesheet too */
    const pg = docsCssPages(base), c = [...new Set(pg.flatMap((x) => pageCats(x)))];
    c.forEach((x) => cats.add(x)); why.push(`${f}: the classes changed are used on ${pg.join(', ') || 'no page'} -> ${c.join(', ') || '(nothing)'}`);
  } else if (/^packages\/a2ui\/test\/fixtures\//.test(f)) {
    /* the A2UI fixtures are test data the docs gallery also draws */
    suites.add('spec/a2ui.spec.mjs'); why.push(`${f}: the A2UI gallery`);
  } else if (/^tests\/e2e\/spec\/__screenshots__\//.test(f)) {
    /* a baseline picture: the specs that compare screenshots (none found: everything) */
    const specs = E2E.filter((s) => s.startsWith('spec/') && /^\/\/ covers: /m.test(read(`tests/e2e/${s}`)) && /\btoHaveScreenshot\b/.test(read(`tests/e2e/${s}`)));
    if (!specs.length) everything(f, 'a baseline no spec compares');
    else { specs.forEach((s) => suites.add(s)); why.push(`${f}: a baseline of ${specs.join(', ')}`); }
  } else if ((m = f.match(/^tests\/e2e\/((?:spec\/)?[\w.-]+\.mjs)$/)) && !['run.mjs', 'changed.mjs', 'categories.mjs', 'affected.mjs', 'flaky-report.mjs', 'pw.mjs', 'pages.mjs'].includes(m[1]) && existsSync(new URL(f, ROOT))) {
    /* a suite is that suite. A shared helper (no `covers:` line) picks the suites that import it, directly or through
       another helper, and Playwright Test's harness every spec. A spec that runs only when asked for by name has no
       `covers:` line either (spec/axe-open.spec.mjs, for the nightly run) and is never picked */
    const suite = (s) => /^\/\/ covers: /m.test(read(`tests/e2e/${s}`)), seen = new Set([m[1]]);
    if (!suite(m[1])) for (const h of seen) for (const s of E2E) if (importsOf(s).includes(h)) seen.add(s);
    const harness = HARNESS.some((h) => seen.has(h)), users = E2E.filter((s) => suite(s) && (seen.has(s) || (harness && s.startsWith('spec/'))));
    users.forEach((s) => suites.add(s)); why.push(`${f}: ${harness ? `Playwright Test's harness, ${users.join(', ') || 'no spec'}` : suite(m[1]) ? 'that suite' : `imported by ${users.join(', ') || 'no suite'}`}`);
  } else if (/^packages\/tokens\//.test(f)) { css = true; everything(f, 'design tokens'); }
  else everything(f, /^packages\/core\/src\//.test(f) ? 'core behaviour shared by every category' : /^apps\/docs\//.test(f) ? 'the docs app frame' : 'not mapped to a category');
}
/* a changed stylesheet reaches the categories whose stylesheets build on it */
for (let grew = true; grew;) { grew = false; for (const c of [...cssCats]) for (const d of dependents(c)) if (!cssCats.has(d)) { cssCats.add(d); cats.add(d); grew = true; why.push(`${d}: needs the ${c} stylesheet`); } }

/* suites and what they cover */
const covers = {};
for (const f of E2E) {
  const m = read(`tests/e2e/${f}`).match(/^\/\/ covers: ([^(]+?)\s*(?:\(|$)/m);
  if (m) covers[f] = m[1].split(',').map((s) => s.trim());
}
const full = [], broad = [];
if (!all) {
  for (const [f, c] of Object.entries(covers)) {
    if (suites.has(f) || c.some((x) => cats.has(x))) full.push(f);
    else if ((c.includes('*') && cats.size) || (c.includes('css') && css)) broad.push(f);
  }
  for (const f of suites) if (!full.includes(f)) full.push(f);
}

/* --json: what it picked, for CI's plan (tests/e2e/affected.mjs --json passes it on), and nothing else on stdout */
if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ how: 'categories', all, files: all ? [] : full, broad: all ? [] : broad, why }));
  process.exit(0);
}
console.log(`base ${base}: ${files.length} changed file(s)`);
for (const w of why) console.log(`  ${w}`);
if (all) console.log('\n-> the full run');
else if (!full.length && !broad.length) { console.log('\n-> nothing to run'); process.exit(0); }
else {
  console.log(`\n-> categories: ${[...cats].join(', ') || '(none)'}`);
  console.log(`-> all engines: ${full.join(', ') || '(none)'}`);
  console.log(`-> Chromium only: ${broad.join(', ') || '(none)'}`);
}
if (process.argv.includes('--dry')) process.exit(0);
/* E2E_CHANGED: a changed run, even when it falls back to every suite, leaves out the full run's English pass */
const env = all ? { ...process.env, E2E_CHANGED: '1' } : { ...process.env, E2E_CHANGED: '1', E2E_FILES: full.join(','), E2E_BROAD: broad.join(',') };
process.exit(spawnSync('node', ['tests/e2e/run.mjs'], { stdio: 'inherit', env }).status ?? 1);
