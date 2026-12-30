/* The rules of hooks, over the sources of every package and the docs app (`pnpm lint`, #822). Breaking them fails
   the run, and so does a disable comment that suppresses nothing. A missing or unneeded effect dependency is a
   warning for now. Where one is left out on purpose, the disable comment says why
   (`// eslint-disable-line react-hooks/exhaustive-deps -- …`). The plugin's React Compiler rules are left off. */
import tsParser from '@typescript-eslint/parser';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  {
    files: ['packages/*/src/**/*.{ts,tsx}', 'apps/*/src/**/*.{ts,tsx}'],
    languageOptions: { parser: tsParser },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      // useIsoLayoutEffect is useLayoutEffect in a browser and useEffect on a server (packages/react/src/utils.ts)
      'react-hooks/exhaustive-deps': ['warn', { additionalHooks: '^useIsoLayoutEffect$' }],
    },
  },
];
