import { copyFile, mkdir } from 'node:fs/promises';
import { defineConfig } from 'tsup';
export default defineConfig({
  /* the Satin catalog is its own entry point: an app that never imports it never loads DataTable or its formatting */
  entry: { index: 'src/index.ts', satin: 'src/satin/index.ts' },
  format: ['esm'], dts: true, clean: true,   // no source maps: see packages/react/tsup.config.ts
  external: ['react', 'react-dom', 'zod', '@a2ui/react', '@a2ui/web_core', '@satin-glass/react'],
  banner: { js: "'use client';" },
  /* the catalog document, also published without React (`@satin-glass/a2ui/satin/v1/catalog.json`) */
  onSuccess: async () => {
    await mkdir('dist/satin/v1', { recursive: true });
    await copyFile('src/satin/v1/catalog.json', 'dist/satin/v1/catalog.json');
  },
});
