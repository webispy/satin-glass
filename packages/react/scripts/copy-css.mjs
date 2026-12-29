/* The React package ships the same stylesheets as core, so an app installs and imports one package. They are copies, not
   an `@import` of core's files: that one fails in Parcel and in Lightning CSS's own bundler, leaves nothing to read in a
   `?raw` import or a file served without a bundler, and could pair this package's markup with the CSS of another core
   version (the dependency is a range). */
import { cpSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname } from 'node:path';
const require = createRequire(import.meta.url);
const from = dirname(require.resolve('@satin-glass/core/styles.css'));
const sheets = ['styles.css', 'styles.min.css', 'styles.layer.css'];
for (const f of [...sheets, ...sheets.map((s) => `${s}.d.ts`), 'styles.min.css.map', 'css']) cpSync(`${from}/${f}`, new URL(`../dist/${f}`, import.meta.url), { recursive: true });
