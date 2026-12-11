import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

/* the library's version, shown in the sidebar (one source: the react package) */
const version = JSON.parse(readFileSync(new URL('../../packages/react/package.json', import.meta.url), 'utf8')).version;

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

export default defineConfig({
  plugins: [react(), catalogs()], base: './', server: { port: 5173 }, define: { __SG_VERSION__: JSON.stringify(version) },
  build: { rollupOptions: { input: { home: entry('./index.html'), gallery: entry('./gallery/index.html'), reference: entry('./reference/index.html') } } },
});
