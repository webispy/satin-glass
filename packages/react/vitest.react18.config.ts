/* The unit tests in React 18, the lowest React the package supports (peer >=18.2): `pnpm test:react18`. The sources
   are resolved to the react-18 and react-dom-18 dev dependencies by the aliases below; the packages loaded outside
   Vite (react-dom itself, Testing Library) by the module hooks in test/react18-setup.ts.
   Left out: the tests that render with React 19's own APIs (<Activity>, use()), which React 18 does not have. They
   are listed by file and full name in test/react19-only.json; one renamed or added without being listed fails here
   (React 18 has no such element), so the list cannot hide a test silently. */
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const require = createRequire(import.meta.url);
const only19 = Object.values(JSON.parse(readFileSync(new URL('./test/react19-only.json', import.meta.url), 'utf8')) as Record<string, string[]>).flat();
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const dir = (name: string) => dirname(require.resolve(`${name}/package.json`));

export default defineConfig({
  resolve: {
    alias: [
      { find: /^react$/, replacement: dir('react-18') },
      { find: /^react\/(.*)$/, replacement: `${dir('react-18')}/$1` },
      { find: /^react-dom$/, replacement: dir('react-dom-18') },
      { find: /^react-dom\/(.*)$/, replacement: `${dir('react-dom-18')}/$1` },
    ],
  },
  test: {
    environment: 'jsdom', globals: true,
    setupFiles: ['./test/react18-setup.ts', './test/setup.ts'],
    testNamePattern: new RegExp(`^(?!(?:${only19.map(escape).join('|')})$)`),
    /* React 18 writes markup in its own order: its snapshots are kept apart, so neither run finds the other's
       obsolete (CI fails on obsolete snapshots) */
    resolveSnapshotPath: (test, ext) => test.replace(/\/test\/([^/]+)$/, `/test/__snapshots__/react18/$1${ext}`),
  },
});
