import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/* the library's version, shown in the sidebar (one source: the react package) */
const version = JSON.parse(readFileSync(new URL('../../packages/react/package.json', import.meta.url), 'utf8')).version;

/* three documents (src/site.ts): the introduction, the gallery and the reference, each its own HTML entry */
const entry = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [react()], base: './', server: { port: 5173 }, define: { __SG_VERSION__: JSON.stringify(version) },
  build: { rollupOptions: { input: { home: entry('./index.html'), gallery: entry('./gallery/index.html'), reference: entry('./reference/index.html') } } },
});
