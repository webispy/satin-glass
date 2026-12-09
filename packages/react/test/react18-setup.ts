/* React 18 for what Node loads itself (react-dom and Testing Library are not run through Vite): `react` and
   `react-dom`, and their subpaths, resolve to the react-18 and react-dom-18 dev dependencies. See
   vitest.react18.config.ts. */
import { createRequire, registerHooks } from 'node:module';
import { version } from 'react';

const require = createRequire(import.meta.url);
const to: Record<string, string> = { react: 'react-18', 'react-dom': 'react-dom-18' };
registerHooks({
  resolve(specifier, context, next) {
    const [, name, sub = ''] = /^(react|react-dom)(\/.*)?$/.exec(specifier) ?? [];
    if (!name) return next(specifier, context);
    return next(require.resolve(`${to[name]}${sub}`), context);
  },
});
if (!version.startsWith('18.')) throw new Error(`expected React 18, got ${version}`);
