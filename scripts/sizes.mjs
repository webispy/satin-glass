// node scripts/sizes.mjs [--check] — what a few usual imports weigh in an app (#718), from the built packages (run
// `pnpm build` first). Writes scripts/sizes.json and, from it, docs/bundle-sizes.md for people to read; with --check compares with the JSON instead, and fails when a size has
// moved by more than 0.5 kB and 2%, up or down. When a change is meant to move a size, run this without --check and
// commit both files, so that the pull request shows what it costs or saves.
//
// Each import uses the package's public name, resolved as for the docs app. It is bundled and minified as in an app,
// with React left out, gzipped (-9) and given in kB (1000 bytes) to one decimal place, with two bundlers:
//   esbuild    with `splitting`
//   rolldown   what Vite builds with
// Only what loads at first counts: the entry and the chunks it imports statically. What an import() brings later is
// printed at the end, not recorded. Both bundlers are measured since they need not agree: with esbuild, an import()
// in a component made an app that does not use that component load more, while with rolldown it did not (#718).
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const OUT = 'scripts/sizes.json', PAGE = 'docs/bundle-sizes.md';
const APP = `${ROOT}apps/docs`;

/* the bundlers the workspace already has: tsup's esbuild, and Vite's rolldown (the docs app's) */
const through = (from, by, name) => createRequire(createRequire(`${ROOT}${from}`).resolve(by)).resolve(name);
const esbuild = createRequire(import.meta.url)(through('package.json', 'tsup', 'esbuild'));
const { rolldown } = await import(pathToFileURL(through('apps/docs/package.json', 'vite', 'rolldown')).href);

const REACT = /^react(-dom)?(\/|$)/;
const define = (mode) => ({ 'process.env.NODE_ENV': JSON.stringify(mode) });
const gzip = (code) => gzipSync(code, { level: 9 }).length;

/** Splits chunks ({ id: { code, imports } }) into what `entry` loads at first and the rest, in gzipped bytes. */
const weigh = (chunks, entry) => {
  const first = new Set();
  const visit = (id) => { if (!chunks[id] || first.has(id)) return; first.add(id); chunks[id].imports.forEach(visit); };
  visit(entry);
  const sum = (ids) => ids.reduce((n, id) => n + gzip(chunks[id].code), 0);
  return { first: sum([...first]), later: sum(Object.keys(chunks).filter((id) => !first.has(id))) };
};

/** What each bundler makes of `code` in an app, minified, as the chunks and the id of the entry (weigh); 'production', or
    another `mode` as `process.env.NODE_ENV` (scripts/dev-warnings.test.mjs) */
export const bundle = {
  async esbuild(code, mode = 'production') {
    const { outputFiles, metafile } = await esbuild.build({
      stdin: { contents: code, resolveDir: APP, loader: 'js' }, absWorkingDir: ROOT, outdir: 'out', write: false, metafile: true,
      bundle: true, minify: true, splitting: true, format: 'esm', legalComments: 'none', logLevel: 'silent', define: define(mode),
      external: ['react', 'react-dom'],
    });
    const text = new Map(outputFiles.map((f) => [f.path, f.text]));
    const chunks = Object.fromEntries(Object.entries(metafile.outputs).map(([id, o]) =>
      [id, { code: text.get(`${ROOT}${id}`), imports: o.imports.filter((i) => i.kind === 'import-statement' && !i.external).map((i) => i.path) }]));
    return [chunks, Object.keys(metafile.outputs).find((id) => metafile.outputs[id].entryPoint === '<stdin>')];
  },
  async rolldown(code, mode = 'production') {
    const ENTRY = '\0entry';
    const build = await rolldown({
      input: ENTRY, external: REACT, logLevel: 'silent', transform: { define: define(mode) },
      plugins: [{
        name: 'entry',
        resolveId(id, importer) { return id === ENTRY ? id : importer === ENTRY ? this.resolve(id, `${APP}/entry.js`) : null; },
        load: (id) => (id === ENTRY ? code : null),
      }],
    });
    const { output } = await build.generate({ format: 'esm', minify: true });
    await build.close();
    const own = output.filter((o) => o.type === 'chunk');
    return [Object.fromEntries(own.map((o) => [o.fileName, o])), own.find((o) => o.isEntry).fileName];
  },
};
export const bundlers = Object.fromEntries(Object.entries(bundle).map(([name, make]) => [name, async (code) => weigh(...await make(code))]));

/* the floor (a plain function, which a server component may call, and the smallest component), a page's worth, the
   heaviest of each kind, then every category (which has every component) and the lot */
const names = ['niceTicks', 'Spinner', 'ThemeProvider, Button', 'Select', 'DatePicker', 'Dialog', 'LineChart', 'DataTable', 'ThemeProvider, Button, DataTable', 'LogView', 'Composer'];
/* the package's entry points other than the root: `@satin-glass/react/data` … */
const categories = Object.keys(JSON.parse(readFileSync(`${ROOT}packages/react/package.json`, 'utf8')).exports).filter((e) => /^\.\/[\w-]+$/.test(e)).map((e) => e.slice(2)).sort();
const imports = () => {
  const from = (entry) => JSON.stringify(`@satin-glass/react${entry}`);
  return Object.fromEntries([
    ...names.map((n) => [n, `export { ${n} } from ${from('')}`]),
    /* the tokens' floor: motion only, without the palette and the themes (#819) */
    ['springs from @satin-glass/tokens', `export { springs } from "@satin-glass/tokens"`],
    ...categories.map((c) => [`all of ${c}`, `export * from ${from(`/${c}`)}`]),
    ['everything', `export * from ${from('')}`],
  ]);
};
/* the stylesheets: the full bundle, each sheet in css-needs.json (a category's, or one of data's five), and the
   combined data.css */
const NEEDS = JSON.parse(readFileSync(`${ROOT}packages/core/css-needs.json`, 'utf8'));
const SHEETS = Object.keys(NEEDS);
const STYLES = ['styles.css', 'styles.min.css', ...[...SHEETS, 'data'].map((c) => `css/${c}.css`)];
/* what an app that loads files one by one loads for each: foundation, what the sheet needs, and the sheet (for data,
   what its five need together). Joined, minified and gzipped as a bundler would, keyed 'with its needs: <sheet>' */
const loadsFor = (c) => {
  const own = c === 'data' ? SHEETS.filter((s) => NEEDS[s].in === 'data') : [c];
  const needs = [...new Set(own.flatMap((s) => NEEDS[s].needs))].filter((n) => !own.includes(n) && n !== 'foundation');
  return ['foundation', ...needs, ...(c === 'foundation' ? [] : [c])];
};

const kB = (bytes) => Math.round(bytes / 100) / 10;

/** The sizes that moved by more than 0.5 kB and 2%, and the entries only one side has: [name, was, is]. */
export const moved = (was, is) => [...new Set([...Object.keys(was), ...Object.keys(is)])]
  .filter((k) => was[k] === undefined || is[k] === undefined || Math.abs(is[k] - was[k]) > Math.max(0.5, was[k] * 0.02) + 1e-9)
  .map((k) => [k, was[k], is[k]]);

/** docs/bundle-sizes.md: the JSON's figures as three tables. */
export const page = (sizes) => {
  const js = Object.entries(sizes).filter(([, v]) => typeof v !== 'number'), css = Object.entries(sizes).filter(([k, v]) => typeof v === 'number' && !k.startsWith('with its needs: '));
  const loads = Object.entries(sizes).filter(([k]) => k.startsWith('with its needs: ')).map(([k, v]) => [k.slice(16), v]);
  const n = (v) => v.toFixed(1);
  return `# Bundle sizes

Written by \`node scripts/sizes.mjs\`; do not edit it by hand. Sizes are in kB (1000 bytes) after gzip, for the code in
this tree. For a release, read this file at the release's tag. The releases from 0.6.0 to 0.11.0 do not have it: their
sizes are in the README at the tag, on the line that starts with "Size" (for example,
[0.11.0](https://github.com/webispy/satin-glass/blob/v0.11.0/README.md)).

## Components

What an import from \`@satin-glass/react\` (or the package a row names) adds to an app, bundled and minified, without
React. An app that uses several components pays for what they share once, so the rows do not add up.

| Import | esbuild | Vite (Rolldown) |
|---|---:|---:|
${js.map(([k, v]) => `| ${k.startsWith('all of ') ? `Everything in \`${k.slice(7)}\`` : k === 'everything' ? 'Every component' : k.includes(' from ') ? k.split(' from ').map((x) => `\`${x}\``).join(' from ') : k.split(', ').map((x) => `\`${x}\``).join(', ')} | ${n(v.esbuild)} | ${n(v.rolldown)} |`).join('\n')}

## Stylesheets

The files as they are published. \`styles.min.css\` is \`styles.css\` minified; the others are not minified, since a
bundler minifies them for you. Each \`css/\` file but \`css/foundation.css\` comes on top of \`css/foundation.css\`, and
of the files \`css/needs.json\` lists for it.

| File | Size |
|---|---:|
${css.map(([k, v]) => `| \`${k}\` | ${n(v)} |`).join('\n')}

## Stylesheets with what they need

What an app loads when it imports the stylesheets one by one: \`css/foundation.css\`, the files
[\`css/needs.json\`](../packages/core/css-needs.json) lists for the stylesheet, and the stylesheet itself (for
\`data\`, what its five sheets need, combined), joined and minified as a bundler would.

| File | With what it needs |
|---|---:|
${loads.map(([k, v]) => `| \`css/${k}.css\` | ${n(v)} |`).join('\n')}
`;
};

/** { name: { bundler: kB } } as one level: 'name (bundler)'. */
const flat = (sizes) => Object.fromEntries(Object.entries(sizes).flatMap(([n, by]) => (typeof by === 'number' ? [[n, by]] : Object.entries(by).map(([b, v]) => [`${n} (${b})`, v]))));

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const is = {}, later = [];
  for (const [name, code] of Object.entries(imports())) {
    is[name] = {};
    for (const [b, measure] of Object.entries(bundlers)) {
      const size = await measure(code);
      is[name][b] = kB(size.first);
      if (size.later) later.push(`${name} (${b}): ${kB(size.later)} kB more on demand`);
    }
  }
  const sheet = (f) => readFileSync(createRequire(`${APP}/package.json`).resolve(`@satin-glass/react/${f}`), 'utf8');
  for (const f of STYLES) is[f] = kB(gzip(sheet(f)));
  for (const c of [...SHEETS, 'data']) is[`with its needs: ${c}`] = kB(gzip(esbuild.transformSync(loadsFor(c).map((x) => sheet(`css/${x}.css`)).join('\n'), { loader: 'css', minify: true }).code));

  if (!process.argv.includes('--check')) {
    writeFileSync(`${ROOT}${OUT}`, `{\n${Object.entries(is).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v).replace(/([:,{])(?=.)/g, '$1 ').replace(/}$/, ' }')}`).join(',\n')}\n}\n`);
    writeFileSync(`${ROOT}${PAGE}`, page(JSON.parse(readFileSync(`${ROOT}${OUT}`, 'utf8'))));
    console.log(readFileSync(`${ROOT}${OUT}`, 'utf8').trimEnd());
  } else {
    let doc = '';
    try { doc = readFileSync(`${ROOT}${PAGE}`, 'utf8'); } catch { /* none yet */ }
    if (doc !== page(JSON.parse(readFileSync(`${ROOT}${OUT}`, 'utf8')))) { console.error(`${PAGE} does not match ${OUT}: run \`pnpm build && node scripts/sizes.mjs\` and commit both`); process.exitCode = 1; }
    const off = moved(flat(JSON.parse(readFileSync(`${ROOT}${OUT}`, 'utf8'))), flat(is));
    for (const [k, a, b] of off) console.error(`${k}: ${a === undefined ? 'not recorded' : `${a} kB`} -> ${b === undefined ? 'gone' : `${b} kB (${b > a ? '+' : ''}${a === undefined ? 'new' : (b - a).toFixed(1)})`}`);
    if (off.length) {
      console.error(`\n${OUT} no longer says what the packages weigh. If the change is meant to cost (or save) this, run \`pnpm build && node scripts/sizes.mjs\`, commit the files and say why in the commit message.`);
      process.exitCode = 1;
    } else console.log(`${Object.keys(flat(is)).length} sizes within 0.5 kB or 2% of ${OUT}`);
  }
  for (const l of later) console.log(l);
}
