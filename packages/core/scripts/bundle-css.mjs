// dist/css/<category>.css — one file per category (foundation carries the design tokens), for apps that load only
//                            what they use
// dist/styles.css         — every category in one file (one request)
// dist/styles.min.css     — styles.css minified, with a source map back to it, for a <link> or CDN without a bundler
//                            (a bundler minifies styles.css itself)
// dist/styles.layer.css   — the same inside `@layer satin-glass`, for apps that order their own layers (a CSS-in-JS
//                            or utility framework): unlayered app styles then win without specificity fights.
//                            @property rules stay outside the layer (they do not cascade, and not every engine
//                            accepts them inside one).
// Each has a declaration beside it (styles.css.d.ts), the `types` of its export: TypeScript then resolves the import in
// an app without a bundler's ambient types (noUncheckedSideEffectImports, on by default from TypeScript 6).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { transformSync } from 'esbuild';
const require = createRequire(import.meta.url);
export const CATEGORIES = ['foundation', 'controls', 'layout', 'navigation', 'selection', 'overlays', 'feedback', 'data'];
const tokens = readFileSync(require.resolve('@satin-glass/tokens/tokens.css'), 'utf8');
const src = (n) => readFileSync(new URL(`../styles/${n}.css`, import.meta.url), 'utf8');
const out = (p, s) => {
  writeFileSync(new URL(`../dist/${p}`, import.meta.url), s);
  if (p.endsWith('.css')) writeFileSync(new URL(`../dist/${p}.d.ts`, import.meta.url), 'export {};\n');
};
mkdirSync(new URL('../dist/css/', import.meta.url), { recursive: true });

const files = CATEGORIES.map((n) => (n === 'foundation' ? tokens + '\n' + src(n) : src(n)));
CATEGORIES.forEach((n, i) => out(`css/${n}.css`, files[i]));
const all = files.join('\n');
out('styles.css', all);
/* no target: nothing is lowered or dropped, only whitespace, comments and spellings shrink */
const min = transformSync(all, { loader: 'css', minify: true, sourcemap: 'external', sourcefile: 'styles.css', sourcesContent: false });
out('styles.min.css', `${min.code}/*# sourceMappingURL=styles.min.css.map */\n`);
out('styles.min.css.map', min.map);
const props = [];
/* registrations that start a line, outside comments: a comment that names @property, or holds an example of one,
   is left where it is */
const body = all.replace(/\/\*[\s\S]*?\*\/|^@property\s+--[\w-]+\s*\{[^}]*\}\n?/gm, (m) => { if (m.startsWith('/*')) return m; props.push(m.trim()); return ''; });
out('styles.layer.css', `${props.join('\n')}\n@layer satin-glass {\n${body}\n}\n`);
console.log(`styles.css ${(all.length / 1024).toFixed(1)} KB (min ${(min.code.length / 1024).toFixed(1)}) · ${CATEGORIES.map((n, i) => `${n} ${(files[i].length / 1024).toFixed(0)}`).join(' · ')} KB`);
