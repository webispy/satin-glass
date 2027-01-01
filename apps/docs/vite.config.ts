import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { siteVersion } from './version.mjs';

/* what the introduction says the site describes: a release, or main past one (version.mjs) */
const { version, ahead } = siteVersion();

/* three documents (src/site.ts): the introduction, the gallery and the reference, each its own HTML entry */
const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url));

/* The A2UI catalog documents, served at their IDs (#407): a catalog's ID is the URL of its document on this site
   (https://webispy.github.io/satin-glass/a2ui/catalogs/…), so the site serves the file @satin-glass/a2ui ships, byte
   for byte. scripts/a2ui-catalogs.mjs checks the built copy against the frozen one. */
const CATALOGS: Record<string, string> = { 'a2ui/catalogs/satin/v1/catalog.json': '@satin-glass/a2ui/satin/v1/catalog.json' };
const require = createRequire(import.meta.url);
const catalogs = (): Plugin => ({
  name: 'a2ui-catalogs',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const at = Object.keys(CATALOGS).find((p) => req.url?.split('?')[0] === `/${p}`);
      if (!at) return next();
      res.setHeader('Content-Type', 'application/json');
      res.end(readFileSync(require.resolve(CATALOGS[at])));
    });
  },
  generateBundle() {
    for (const [fileName, from] of Object.entries(CATALOGS)) this.emitFile({ type: 'asset', fileName, source: readFileSync(require.resolve(from)) });
  },
});

/* The licences of the third-party work in the build, written to third-party-licences.txt (the introduction's footer
   links it). The packages come from the bundle itself, so the list cannot go stale: those of every module and asset in
   it, with each one's own licence file. A package without one, or a module from somewhere unknown, fails the build:
   add it to KNOWN once its licence is found. */
const LICENCES = 'third-party-licences.txt';
/** what a package's own files do not say in the usual place: `file` (another path), `end` (where its own licence stops
    and those of its build tools' parts begin), `copyright` (a notice its licence file leaves out) */
const KNOWN: Record<string, { file?: string; end?: string; copyright?: string }> = {
  pretendard: { file: 'dist/LICENSE.txt' },
  vite: { end: '\n# Licenses of bundled dependencies' },
  '@a2ui/react': { copyright: 'Copyright 2024 Google LLC' },      // the headers of its source files
  '@a2ui/web_core': { copyright: 'Copyright 2024 Google LLC' },
};
/** third-party files kept in this repository */
const COPIED = [{ in: '/packages/a2ui/test/fixtures/v', name: 'A2UI basic catalog examples', from: 'https://github.com/a2ui-project/a2ui', licence: 'Apache-2.0', copyright: 'Copyright Google LLC', file: entry('../../packages/a2ui/test/fixtures/LICENSE') }];
const licences = (): Plugin => ({
  name: 'third-party-licences',
  apply: 'build',
  generateBundle(_, bundle) {
    const ids = Object.values(bundle).flatMap((o) => o.type === 'asset' ? o.originalFileNames.map((f) => join(this.environment.config.root, f))
      : Object.entries(o.modules).filter(([id, m]) => m.renderedLength > 0 || /\.css(\?|$)/.test(id)).map(([id]) => id));
    /* the bundlers' own helpers have no path: `\0vite/preload-helper.js`, `\0rolldown/runtime.js` */
    const vite = require.resolve('vite/package.json');
    const HELPERS: Record<string, string> = { vite: dirname(vite), rolldown: createRequire(vite).resolve('rolldown/package.json').replace(/\/package\.json$/, '') };
    const roots = new Set<string>(), found = new Map<string, string>();   // name and version → text
    for (const id of ids) {
      const own = COPIED.find((c) => id.includes(c.in));
      const dep = /^(.*\/node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(id)?.[1] ?? HELPERS[/^\0([^/]+)\//.exec(id)?.[1] ?? ''];
      if (own) found.set(`${own.name}\n${own.from}\n${own.licence}\n${own.copyright}`, readFileSync(own.file, 'utf8').trim());
      else if (dep) roots.add(dep);
      else if (!id.startsWith(entry('../../'))) this.error(`${LICENCES}: whose is the module ${JSON.stringify(id)}?`);
    }
    for (const root of roots) {
      const { name, version, license, homepage } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')), known = KNOWN[name] ?? {};
      const file = known.file ?? readdirSync(root).find((f) => /^(licen[sc]e|copying)(\.|$)/i.test(f));
      if (!file || !existsSync(join(root, file))) this.error(`${LICENCES}: ${name} ${version} has no licence file; add it to KNOWN (vite.config.ts)`);
      const text = readFileSync(join(root, file), 'utf8');
      if (known.end && !text.includes(known.end)) this.error(`${LICENCES}: ${name}'s licence no longer has "${known.end.trim()}"`);
      found.set([`${name} ${version}`, homepage, license, known.copyright].filter(Boolean).join('\n'), (known.end ? text.split(known.end)[0] : text).trim());
    }
    const rule = '='.repeat(80);
    /* the packages that share a text, word for word, are listed above it once */
    const texts = [...new Set([...found.keys()].sort().map((k) => found.get(k)!))];
    /* the byte order mark: a server that names no charset would otherwise garble the authors' names */
    const source = `\uFEFFThird-party work in the Satin Glass documentation site, with its licences.\nWritten by the build (apps/docs/vite.config.ts).\n\n${texts.map((x) => `${rule}\n${[...found].filter(([, y]) => y === x).map(([k]) => k).sort().join('\n\n')}\n${rule}\n\n${x}\n`).join('\n')}`;
    this.emitFile({ type: 'asset', fileName: LICENCES, source });
  },
});

/* The path the site is served at. The three documents work at any (base './': every address in them is relative), but
   404.html is shown in place of any path at all, so its links must be absolute: the build writes them from here. The
   root, as `vite preview` and the e2e run serve it, unless DOCS_BASE says otherwise (.github/workflows/pages.yml: the
   project's path on GitHub Pages, as GitHub gives it, with no slash at its end). */
const SITE = `${(process.env.DOCS_BASE ?? '').replace(/\/+$/, '')}/`;
if (!SITE.startsWith('/')) throw new Error(`DOCS_BASE=${process.env.DOCS_BASE}: give a path that starts with a slash, such as /satin-glass`);
const notFound = (): Plugin => ({
  name: 'not-found-page',
  generateBundle() { this.emitFile({ type: 'asset', fileName: '404.html', source: readFileSync(entry('./404.html'), 'utf8').replaceAll('%SITE%', SITE) }); },
});

export default defineConfig({
  plugins: [react(), catalogs(), licences(), notFound()], base: './', server: { port: 5173 }, define: { __SG_VERSION__: JSON.stringify(version), __SG_AHEAD__: JSON.stringify(ahead) },
  build: { rollupOptions: { input: { home: entry('./index.html'), gallery: entry('./gallery/index.html'), reference: entry('./reference/index.html') } } },
});
