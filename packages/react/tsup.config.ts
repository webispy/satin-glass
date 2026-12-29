import { defineConfig } from 'tsup';
import type { Plugin } from 'esbuild';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const CATEGORIES = ['foundation', 'controls', 'layout', 'navigation', 'selection', 'overlays', 'feedback', 'data'];
const ENTRIES: Record<string, string> = { index: 'src/index.ts', ...Object.fromEntries(CATEGORIES.map((c) => [c, `src/entries/${c}.ts`])) };

/* The plain functions (createTheme, tableToCSV, niceTicks…, in the files src/pure.ts lists) are one module without
   'use client', dist/pure.js, which scripts/build-entries.mjs builds. Here every import of one of those files
   becomes an import of that module, so the client code and the public entries share one copy of it. */
const PURE = new Set([...readFileSync('src/pure.ts', 'utf8').matchAll(/^export \* from '\.\/([\w-]+)';$/gm)].map((m) => resolve('src', `${m[1]}.ts`)));
const pure: Plugin = {
  name: 'satin-glass-pure',
  setup(build) {
    build.onResolve({ filter: /^\.\.?\// }, (args) => {
      const at = resolve(args.resolveDir, args.path);
      return [at, `${at}.ts`, at.replace(/\.js$/, '.ts')].some((p) => PURE.has(p)) ? { path: './pure.js', external: true } : undefined;
    });
  },
};

export default defineConfig({
  /* each public entry (the root, which has everything, and one per category: `@satin-glass/react/data` …) is built
     here as `<entry>.client.js`, with 'use client'; scripts/build-entries.mjs then writes `<entry>.js` without it,
     re-exporting the components from `<entry>.client.js` and the plain functions from dist/pure.js, so a server
     component can call those. Shared code lands in chunks, so an app that imports two entries does not load anything
     twice */
  entry: Object.fromEntries(Object.entries(ENTRIES).map(([name, file]) => [`${name}.client`, file])),
  dts: { entry: ENTRIES },
  /* no source maps: with the sources inside they were half of the package's download, and with the sources left out
     Vite and webpack's source-map-loader warn of missing files. The output is not minified and names each source file */
  format: ['esm'], clean: true, splitting: true,
  external: ['react', 'react-dom', '@satin-glass/core', '@satin-glass/tokens'],
  esbuildPlugins: [pure],
  banner: { js: "'use client';" },
});
