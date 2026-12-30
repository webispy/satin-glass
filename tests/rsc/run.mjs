/* Server components (#460): packs the built packages, installs them in a Next.js app (the App Router, whose
   components are server components unless marked otherwise), builds it with Turbopack and with webpack, and checks
   the page a server component wrote with the package's plain functions and a theme's messages. Then type-checks an
   import of every stylesheet the packages export, with no bundler's ambient types (#813), and hydrates a page in
   Chromium with its scripts held back (browser.mjs). Run after `pnpm build`: node tests/rsc/run.mjs. Needs the npm
   registry and Playwright's Chromium (`pnpm exec playwright install chromium`). */
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deepStrictEqual } from 'node:assert';
import { hydrates } from './browser.mjs';

const NEXT = '16.5.1';   // pinned: a new Next.js is a change made on purpose
const root = fileURLToPath(new URL('../../', import.meta.url));
const react = JSON.parse(readFileSync(join(root, 'packages/react/package.json'), 'utf8')).devDependencies;
const dir = mkdtempSync(join(tmpdir(), 'sg-rsc-')), packs = join(dir, 'packs'), app = join(dir, 'app');
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8' });

for (const p of ['tokens', 'core', 'react']) run('pnpm', ['pack', '--pack-destination', packs], join(root, 'packages', p));
cpSync(fileURLToPath(new URL('app', import.meta.url)), join(app, 'app'), { recursive: true });
writeFileSync(join(app, 'package.json'), JSON.stringify({ name: 'sg-rsc', private: true }));
run('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error', `next@${NEXT}`, `react@${react.react}`, `react-dom@${react['react-dom']}`,
  ...readdirSync(packs).map((f) => join(packs, f))], app);

const expected = {
  niceTicks: [0, 20, 40, 60, 80, 100], tableToCSV: 'A\r\n1', sameFunction: true, pageWindow: [1, null, 4, 5, 6, null, 20],
  toISODate: '2026-01-02', toTimeString: '07:05', describeWeekdays: '주중', summarizeToolCallStatuses: { status: 'failed', failedCount: 1 },
  meterTone: 'danger',
};
const decode = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
for (const bundler of ['--turbopack', '--webpack']) {
  run('npx', ['next', 'build', bundler], app);
  const html = readFileSync(join(app, '.next/server/app/index.html'), 'utf8');
  const out = /<pre id="out">([^<]*)<\/pre>/.exec(html);
  if (!out) throw new Error(`next build ${bundler}: no output on the page`);
  deepStrictEqual(JSON.parse(decode(out[1])), expected, `next build ${bundler}`);
  if (!/role="meter"/.test(html) || !/>OK</.test(html)) throw new Error(`next build ${bundler}: components missing from the page`);
  /* a table needs no function: its rows are keyed by a field's name (#808) */
  if (!/<tr aria-rowindex="22"[^>]*>.*?Chair</.test(html)) throw new Error(`next build ${bundler}: the table is missing from the page`);
  /* a theme's words: strings from the server layout's theme, functions from a theme made in a client module */
  if (!/class="sg-meter__value"[^>]*>측정 안 됨</.test(html) || !html.includes('aria-label="2 페이지로"')) throw new Error(`next build ${bundler}: the theme's messages are missing from the page`);
  console.log(`next ${NEXT} build ${bundler}: the plain functions ran in server components, and the components rendered`);
  await hydrates(app, `next ${NEXT} build ${bundler}`);
}

/* after the builds: Next.js would set up TypeScript for the app if it found the file */
/* the stylesheets are those the workspace's build wrote, not what the tarball happens to hold: one the tarball lost,
   or its declaration, fails here */
const sheets = ['tokens', 'core', 'react'].flatMap((p) => {
  const dist = join(root, 'packages', p, 'dist');
  const own = readdirSync(dist, { recursive: true }).map(String).map((f) => f.split('\\').join('/')).filter((f) => f.endsWith('.css'));
  return own.map((f) => {
    for (const g of [f, `${f}.d.ts`]) if (!existsSync(join(app, 'node_modules/@satin-glass', p, 'dist', g))) throw new Error(`@satin-glass/${p}: the packed package has no dist/${g}`);
    return `@satin-glass/${p}/${f}`;
  });
});
if (sheets.length < 23) throw new Error(`only ${sheets.length} stylesheets found in the packages' dist folders`);
writeFileSync(join(app, 'styles.mts'), sheets.map((f) => `import '${f}';\n`).join(''));
for (const [module, resolution] of [['esnext', 'bundler'], ['nodenext', 'nodenext'], ['esnext', 'node10']]) {
  writeFileSync(join(app, 'tsconfig.styles.json'), JSON.stringify({ compilerOptions: { noEmit: true, strict: true, noUncheckedSideEffectImports: true, types: [], module, moduleResolution: resolution }, files: ['styles.mts'] }));
  run(join(root, 'node_modules/.bin/tsc'), ['-p', 'tsconfig.styles.json'], app);
}
console.log(`typescript: the imports of ${sheets.length} stylesheets resolve, with no ambient types (bundler, nodenext, node10)`);
