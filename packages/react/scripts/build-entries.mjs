/* After tsup: builds dist/pure.js (the files src/pure.ts lists: the plain functions, without 'use client') and writes
   each public entry, dist/<entry>.js, without the directive: the components come from <entry>.client.js (a client
   module), the plain functions from pure.js. A server component can then call createTheme, tableToCSV and the rest,
   which a module marked 'use client' would turn into client references it cannot call (#460). Fails when a file
   listed in src/pure.ts imports anything outside that list and the token package (React, the DOM-bound components), when a public entry
   has no client module, or when an output has 'use client' where it should not, or lacks it where it should. */
import { build } from 'esbuild';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = new URL('../dist/', import.meta.url);
const src = fileURLToPath(new URL('../src/', import.meta.url));
const read = (f) => readFileSync(new URL(f, dist), 'utf8');
/* the files src/pure.ts lists: they may import only one another */
const PURE = new Set([...readFileSync(`${src}pure.ts`, 'utf8').matchAll(/^export \* from '\.\/([\w-]+)';$/gm)].map((m) => resolve(src, `${m[1]}.ts`)));

await build({
  entryPoints: { pure: resolve(src, 'pure.ts') },
  outdir: fileURLToPath(dist), bundle: true, format: 'esm', platform: 'neutral', target: 'es2022',
  logLevel: 'warning',
  plugins: [{
    name: 'pure-only',
    setup(b) {
      b.onResolve({ filter: /.*/ }, (args) => {
        if (args.kind === 'entry-point') return undefined;
        if (args.path === '@satin-glass/tokens') return { path: args.path, external: true };
        const at = resolve(args.resolveDir, args.path);
        if (args.path.startsWith('.') && [at, `${at}.ts`, at.replace(/\.js$/, '.ts')].some((p) => PURE.has(p))) return undefined;
        return { errors: [{ text: `the plain functions must stay plain: ${args.importer} imports ${args.path} (src/pure.ts lists what they may import)` }] };
      });
    },
  }],
});

/* the names an esbuild module exports, from its closing `export { a, b as c };` */
const exportsOf = (code, file) => {
  const m = /export\s*\{([^}]*)\};\s*$/.exec(code);
  if (!m) throw new Error(`${file}: no export list at its end`);
  return m[1].split(',').map((s) => s.trim()).filter(Boolean).map((s) => s.split(/\s+as\s+/).pop());
};
const plain = new Set(exportsOf(read('pure.js'), 'pure.js'));

const DIRECTIVE = /^['"]use client['"];/;
/* the public entries, from the package's exports: '.' is index, './data' is data … */
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const ENTRIES = Object.entries(pkg.exports).filter(([, v]) => typeof v === 'object' && v.import).map(([k]) => (k === '.' ? 'index' : k.slice(2)));
/* main, types and typesVersions: scripts/manifests.mjs, after every package is built */
const outputs = readdirSync(dist).filter((f) => f.endsWith('.js'));
for (const f of outputs) {
  /* everything tsup wrote (the client entries and their chunks) is client code */
  if (f !== 'pure.js' && !ENTRIES.includes(f.slice(0, -3)) && !DIRECTIVE.test(read(f))) throw new Error(`${f}: no 'use client'`);
}
for (const name of ENTRIES) {
  const f = `${name}.client.js`;
  if (!outputs.includes(f)) throw new Error(`${f}: missing (each export in package.json needs an entry in tsup.config.ts)`);
  const code = read(f);
  const names = exportsOf(code, f);
  const fromPure = names.filter((n) => plain.has(n)), fromClient = names.filter((n) => !plain.has(n));
  /* a plain function left in a component's file would reach a server component as a reference it cannot call:
     anything named like a function (not a component, not a hook) must come from src/pure.ts */
  const stray = fromClient.filter((n) => /^[a-z]/.test(n) && !/^use[A-Z]/.test(n));
  if (stray.length) throw new Error(`${f}: ${stray.join(', ')} would be client-only; move them to a file src/pure.ts lists`);
  const list = (ns) => `{\n${ns.map((n) => `  ${n},`).join('\n')}\n}`;
  writeFileSync(new URL(`${name}.js`, dist), [
    `/* @satin-glass/react${name === 'index' ? '' : `/${name}`}: ${fromPure.length ? "the components from a client module, the plain functions from a module without 'use client', so a server component can call them" : 'the components, from a client module'} */`,
    `export ${list(fromClient)} from './${f}';`,
    ...(fromPure.length ? [`export ${list(fromPure)} from './pure.js';`] : []),
    '',
  ].join('\n'));
}
if (DIRECTIVE.test(read('pure.js'))) throw new Error("pure.js: has 'use client'");
