#!/usr/bin/env node
/* After a build: each package's manifest names files that exist, and its main, types and typesVersions (for
   TypeScript's older moduleResolution "node", node10, which reads no exports) name the same files as its exports
   (#460 L2), and every exported stylesheet has a declaration, so that TypeScript resolves its import without a
   bundler's ambient types (#813). Run by `pnpm build`. */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'packages');
const problems = [];
for (const dir of readdirSync(root)) {
  const at = join(root, dir), file = join(at, 'package.json');
  if (!existsSync(file)) continue;
  const pkg = JSON.parse(readFileSync(file, 'utf8')), name = pkg.name;
  if (pkg.private || !pkg.exports) continue;
  const say = (m) => problems.push(`${name}: ${m}`);
  /* every file the exports name is a file the build wrote; a pattern (./dist/css/*) matches at least one */
  const isFile = (t) => existsSync(join(at, t)) && statSync(join(at, t)).isFile();
  const matching = (t) => {
    /* any file under the pattern's folder, at any depth, whose path fits the text around the `*` */
    const [head, tail] = [t.slice(0, t.indexOf('*')), t.slice(t.indexOf('*') + 1)];
    const base = head.slice(0, head.lastIndexOf('/') + 1), start = head.slice(base.length), dir = join(at, base);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) return [];
    const files = readdirSync(dir, { recursive: true }).map(String).map((f) => f.split('\\').join('/'));
    return files.filter((f) => f.startsWith(start) && f.endsWith(tail) && f.length >= start.length + tail.length && isFile(base + f)).map((f) => base + f);
  };
  const written = (t) => (t.includes('*') ? matching(t).length > 0 : isFile(t));
  const targets = Object.entries(pkg.exports).flatMap(([k, v]) => (typeof v === 'string' ? [[k, v]] : Object.values(v).map((t) => [k, t])));
  for (const [k, t] of targets) if (!written(t)) say(`exports["${k}"] names ${t}, which the build did not write`);
  /* a stylesheet under any condition (`default`, `style`, `import`): each needs the declaration; a pattern of
     stylesheets (`./css/*`) names one at least, and other files beside them are let be */
  for (const [k, v] of Object.entries(pkg.exports)) {
    const sheets = k.endsWith('.css') || k.includes('css/');
    for (const css of typeof v === 'string' ? [v] : Object.entries(v).filter(([c]) => c !== 'types').map(([, t]) => t)) {
      const found = (css.includes('*') ? matching(css) : [css]).filter((x) => x.endsWith('.css'));
      if (sheets && css.includes('*') && !found.length) say(`exports["${k}"] names ${css}, and the build wrote no stylesheet there`);
      for (const f of found) {
        if (v.types !== `${css}.d.ts`) { say(`exports["${k}"] needs "types": "${css}.d.ts"`); break; }
        if (!isFile(`${f}.d.ts`)) say(`${f} has no declaration beside it`);
      }
    }
  }
  const main = pkg.exports['.'];
  if (pkg.main !== main.import) say(`main is ${pkg.main}; exports["."] is ${main.import}`);
  if (pkg.types !== main.types) say(`types is ${pkg.types}; exports["."] has ${main.types}`);
  /* each subpath with types is in typesVersions, with the same file, and so is a JSON file (its own types, under
     resolveJsonModule); nothing else is */
  const typed = ([k, v]) => k !== '.' && (typeof v === 'object' ? !!v.types : !k.includes('*') && v.endsWith('.json'));
  const want = Object.fromEntries(Object.entries(pkg.exports).filter(typed).map(([k, v]) => [k.slice(2), [typeof v === 'object' ? v.types : v]]));
  /* one map, for every TypeScript version: a range before it would be read first, and left unchecked */
  const ranges = Object.keys(pkg.typesVersions ?? {});
  if (ranges.some((r) => r !== '*')) say(`typesVersions has ${ranges.join(', ')}; only "*" is checked, so only "*" is allowed`);
  const have = pkg.typesVersions?.['*'] ?? {};
  if (JSON.stringify(Object.entries(have).sort()) !== JSON.stringify(Object.entries(want).sort()))
    say(`typesVersions["*"] should be ${JSON.stringify(want)}`);
  for (const [k, ts] of Object.entries(have)) for (const t of ts) if (!written(t)) say(`typesVersions["*"]["${k}"] names ${t}, which the build did not write`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log('manifests: main, types, typesVersions and exports agree, and name files the build wrote; every exported stylesheet has its declaration');
