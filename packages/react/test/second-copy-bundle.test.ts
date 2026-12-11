/* #460 L5 in the built package: every context is made through context.ts, so a bundle that keeps only a hook of a
   copy (tree-shaken, as an app's production build is) still counts that copy. Each bundle runs against one stand-in
   document, as two copies in one page would */
import { describe, it, expect } from 'vitest';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const dist = join(dirname(fileURLToPath(import.meta.url)), '../dist/index.js');
/* bundled in a node of its own: esbuild does not run in the test's DOM environment */
const bundle = (code: string) => execFileSync(process.execPath, ['--input-type=module', '-e', `
  import { build } from 'esbuild';
  const r = await build({ stdin: { contents: process.argv[1], resolveDir: process.cwd(), loader: 'js' }, bundle: true, write: false, format: 'iife',
    platform: 'browser', treeShaking: true, minify: true, define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent' });
  process.stdout.write(r.outputFiles[0].text);`, code], { encoding: 'utf8', maxBuffer: 64 << 20 });

describe('a second copy of @satin-glass/react, built and tree-shaken', () => {
  it.skipIf(!existsSync(dist))('is counted when a bundle keeps only a hook of it', () => {
    const toaster = bundle(`import { Toaster } from ${JSON.stringify(dist)}; globalThis.__sgA = Toaster;`);
    const hook = bundle(`import { useToast } from ${JSON.stringify(dist)}; globalThis.__sgB = useToast;`);
    const page = { addEventListener() {}, removeEventListener() {} } as unknown as Record<symbol, number>, warned: string[] = [];
    const quiet = { ...console, warn: (m: unknown) => warned.push(String(m)) };
    const run = (code: string) => new Function('document', 'window', 'console', code)(page, undefined, quiet);
    run(toaster);
    expect(page[Symbol.for('satin-glass.react.copy')]).toBe(1);
    expect(warned).toEqual([]);
    run(hook);
    expect(page[Symbol.for('satin-glass.react.copy')]).toBe(2);
    expect(warned.filter((m) => m.includes('second copy'))).toHaveLength(1);
  }, 60_000);
});
