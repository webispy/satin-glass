// node --test scripts/sizes.test.mjs — what scripts/sizes.mjs counts and when its check fails. No build needed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { bundlers, moved } from './sizes.mjs';

/* text of n characters that gzip shrinks by no more than about a third */
const noise = (n, seed) => { let x = seed, s = ''; while (s.length < n) { x = (x * 48271) % 2147483647; s += x.toString(36); } return s; };

for (const [name, measure] of Object.entries(bundlers)) {
  test(`${name}: what loads at first, shared chunks too, is counted apart from what is loaded on demand, React not at all`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sizes-'));
    const write = (file, code) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), code); };
    try {
      /* a React that would be found, and add over 10 kB, if it were bundled */
      for (const [file, name] of [['index.js', 'useState'], ['jsx-runtime.js', 'jsx']]) write(`node_modules/react/${file}`, `const text = ${JSON.stringify(noise(20000, 5))}; export const ${name} = () => text;`);
      write('node_modules/react/package.json', '{ "name": "react", "type": "module", "exports": { ".": "./index.js", "./jsx-runtime": "./jsx-runtime.js" } }');
      write('shared.js', `export const shared = ${JSON.stringify(noise(4000, 7))};`);
      write('later.js', `import { shared } from './shared.js'; export const later = [shared, ${JSON.stringify(noise(12000, 11))}];`);
      write('index.js', "import { useState } from 'react'; import { jsx } from 'react/jsx-runtime'; import { shared } from './shared.js';\nexport const A = () => jsx('p', { children: [useState(shared), import('./later.js')] });");
      write('static.js', "import { later } from './later.js'; export const C = later;");
      const a = await measure(`export { A } from ${JSON.stringify(join(dir, 'index.js'))}`);
      const c = await measure(`export { C } from ${JSON.stringify(join(dir, 'static.js'))}`);
      const shared = gzipSync(noise(4000, 7)).length, later = gzipSync(noise(12000, 11)).length;
      const about = (is, want, what) => assert.ok(is > want - 100 && is < want + 600, `${what}: ${is}, not about ${want}`);
      about(a.first, shared, 'at first');
      about(a.later, later, 'on demand');
      about(c.first, shared + later, 'all imported statically');
      assert.equal(c.later, 0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test('a size may move by 0.5 kB, or 2% of a large one, either way', () => {
  assert.deepEqual(moved({ small: 17, large: 200 }, { small: 17.5, large: 204 }), []);
  assert.deepEqual(moved({ small: 17, large: 200 }, { small: 16.5, large: 196 }), []);
  assert.deepEqual(moved({ small: 17, large: 200 }, { small: 17.6, large: 204.1 }), [['small', 17, 17.6], ['large', 200, 204.1]]);
  assert.deepEqual(moved({ small: 17 }, { small: 16.4 }), [['small', 17, 16.4]]);
});

test('an import only one side has is reported', () => {
  assert.deepEqual(moved({ gone: 3 }, { fresh: 4 }), [['gone', 3, undefined], ['fresh', undefined, 4]]);
});
