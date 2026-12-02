// pnpm e2e:affected [--base <ref>] [--dry] [--files a,b] [--broad] — while working on a component: the e2e suites of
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
// Anything else falls back to `pnpm e2e:changed`'s selection, in Chromium, after the build: a stylesheet or token (a
// rule can style a class in another component's context), core, the docs app, a new or deleted source file,
// module-level code, an import for its side effect, a declaration no export reaches, a base that cannot be read, or
// a file this script does not know.
// Suites that cover every page (render matrix, axe, edge cases, the sweep) are left out unless `--broad` is given or
// the suite itself changed: they run before a push. Chromium only, without the setting variants.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { changedFiles } from '../../scripts/changed-files.mjs';
import { manifest, parse } from '../../scripts/components.mjs';

const ROOT = new URL('../../', import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), 'utf8');
const git = (...a) => spawnSync('git', a, { encoding: 'utf8', cwd: ROOT });
const argv = process.argv.slice(2);
const IGNORE = [/\.md$/, /^docs\//, /^LICENSE$/, /^packages\/[^/]+\/LICENSE$/, /^packages\/[^/]+\/test\//, /^\.gitignore$/, /^scripts\/components\.json$/];
const fi = argv.indexOf('--files');
const { base, files } = fi >= 0 ? { base: argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : null, files: argv[fi + 1].split(',') } : changedFiles(argv, process.env.E2E_BASE);

const { exports: M, files: DECLS } = manifest();
const targets = new Map();   /* export -> why */
const suites = new Map();    /* suite -> why */
const fallback = [];         /* [file, reason] */
const add = (n, why) => { if (!targets.has(n)) targets.set(n, why); };
/* the packages and the docs, as the suites read them (about 6 s) */
function build() {
  for (const args of [['build'], ['--filter', 'docs', 'build']]) { const r = spawnSync('pnpm', args, { stdio: 'inherit', cwd: ROOT }); if (r.status !== 0) process.exit(r.status ?? 1); }
}

const inRanges = (ranges, l) => ranges.some(([a, b]) => l >= a && l <= b);
const parseLines = (s) => s.split(',').map((r) => r.split('-').map(Number)).map(([a, b = a]) => [a, b]);

for (const f of files) {
  let m;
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
    const diff = git('diff', '-U0', base, '--', f).stdout;
    let bad = null;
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
      const [os, oc, ns, nc] = [+h[1], h[2] === undefined ? 1 : +h[2], +h[3], h[4] === undefined ? 1 : +h[4]];
      for (let l = os; l < os + oc; l++) hit('old', l);
      for (let l = ns; l < ns + nc; l++) hit('new', l);
    }
    if (bad) fallback.push([f, bad]);
  } else if ((m = f.match(/^tests\/e2e\/([\w-]+\.mjs)$/)) && !['run.mjs', 'changed.mjs', 'affected.mjs', 'pw.mjs', 'pages.mjs'].includes(m[1])) {
    if (!existsSync(new URL(f, ROOT))) continue;
    const src = read(f);
    if (/^\/\/ covers: /m.test(src)) suites.set(m[1], 'changed');
    else for (const s of readdirSync(new URL('tests/e2e/', ROOT))) if (s.endsWith('.mjs') && read(`tests/e2e/${s}`).includes(`from './${m[1]}'`)) suites.set(s, `imports ${m[1]}`);
  } else fallback.push([f, 'not traced by component']);
}

console.log(`base ${base ?? '(none)'}: ${files.length} changed file(s)`);
if (fallback.length) {
  for (const [f, why] of fallback) console.log(`  ${f}: ${why}`);
  console.log('\n-> falls back to `pnpm e2e:changed`, in Chromium');
  if (!argv.includes('--dry')) build();
  const r = spawnSync('node', ['tests/e2e/changed.mjs', ...argv.filter((a) => a !== '--broad')], { stdio: 'inherit', cwd: ROOT, env: { ...process.env, E2E_ENGINES: 'chromium' } });
  process.exit(r.status ?? 1);
}

/* what renders them, and what reads a context they provide */
for (const todo = [...targets.keys()]; todo.length;) {
  const n = todo.pop();
  for (const u of [...M[n].usedBy, ...M[n].consumers]) if (!targets.has(u)) { targets.set(u, `via ${n}`); todo.push(u); }
}

/* suites, and what each covers */
const covers = {};
for (const f of readdirSync(new URL('tests/e2e/', ROOT))) {
  const c = f.endsWith('.mjs') && read(`tests/e2e/${f}`).match(/^\/\/ covers: ([^(]+?)\s*(?:\(|$)/m);
  if (c) covers[f] = c[1].split(',').map((s) => s.trim());
}
const broad = (s) => covers[s]?.includes('*');
const WANT_BROAD = argv.includes('--broad');
const unowned = [];
for (const n of targets.keys()) {
  /* a suite of every page (render matrix …) waits for --broad, so it does not count as the export's own */
  const own = M[n].suites.filter((s) => covers[s] && (WANT_BROAD || !broad(s)));
  if (own.length) own.forEach((s) => { if (!suites.has(s)) suites.set(s, n); });
  else {
    unowned.push(n);
    for (const [s, c] of Object.entries(covers)) if (c.includes(M[n].category) && !suites.has(s)) suites.set(s, `${n}'s category (${M[n].category})`);
  }
}
const changedSuite = (s) => suites.get(s) === 'changed';
const run = [...suites.keys()].filter((s) => WANT_BROAD || !broad(s) || changedSuite(s)).sort();
const skipped = [...suites.keys()].filter((s) => !run.includes(s)).sort();

const list = [...targets.entries()];
console.log(`\n-> exports: ${list.length ? list.slice(0, 12).map(([n, w]) => `${n} (${w})`).join(', ') : '(none)'}${list.length > 12 ? `, and ${list.length - 12} more` : ''}`);
if (unowned.length) console.log(`-> by category (no suite known to look at them): ${unowned.join(', ')}`);
console.log(`-> Chromium: ${run.join(', ') || '(none)'}`);
if (skipped.length) console.log(`-> left for before a push (every page; --broad runs them): ${skipped.join(', ')}`);
if (!run.length) { console.log('\n-> nothing to run'); process.exit(0); }
if (argv.includes('--dry')) process.exit(0);

build();
const env = { ...process.env, E2E_ENGINES: 'chromium', E2E_CHANGED: '1', E2E_FILES: run.join(',') };
process.exit(spawnSync('node', ['tests/e2e/run.mjs'], { stdio: 'inherit', cwd: ROOT, env }).status ?? 1);
