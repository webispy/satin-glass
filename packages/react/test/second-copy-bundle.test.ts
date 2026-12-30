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
const bundle = (code: string, mode = 'production') => execFileSync(process.execPath, ['--input-type=module', '-e', `
  import { build } from 'esbuild';
  const r = await build({ stdin: { contents: process.argv[1], resolveDir: process.cwd(), loader: 'js' }, bundle: true, write: false, format: 'iife',
    platform: 'browser', treeShaking: true, minify: true, define: { 'process.env.NODE_ENV': JSON.stringify(process.argv[2]) }, logLevel: 'silent' });
  process.stdout.write(r.outputFiles[0].text);`, code, mode], { encoding: 'utf8', maxBuffer: 64 << 20 });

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

/* most of the package's warnings are only silenced in production (DEV, utils.ts); one asked about where it is said is left
   out of the bundle, words and all */
describe('a development warning, built', () => {
  it.skipIf(!existsSync(dist)).each(['Checkbox', 'Radio, RadioGroup'])('%s: a description read as the name is in a development bundle, not in a production one', (names) => {
    const code = `import { ${names} } from ${JSON.stringify(dist)}; globalThis.__sg = [${names}];`;
    expect(['development', 'production'].map((mode) => bundle(code, mode).includes('description is read as its name'))).toEqual([true, false]);
  }, 60_000);
});
