// node --test scripts/reference-examples.test.mjs — the example a component's reference entry opens with
// (apps/docs/src/reference/examples.json): every component is in the list, with an example that draws it, or null for
// one that has none worth showing (an icon, a wrapper that draws nothing) or whose example runs by itself (LogView's
// writes a line five times a second, and the entry has no way to stop it).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const at = (path) => new URL(`../apps/docs/src/${path}`, import.meta.url);
const json = (path) => JSON.parse(readFileSync(at(path), 'utf8'));
const examples = json('reference/examples.json'), props = json('generated/props.json');

test('every component is listed, and nothing else', () => {
  const names = Object.keys(props).filter((n) => props[n].kind === 'component').sort();
  assert.ok(names.length > 100);
  assert.deepEqual(Object.keys(examples).sort(), names);
});
test('each example exists and draws the component', () => {
  for (const [name, file] of Object.entries(examples)) {
    if (file === null) continue;
    assert.ok(existsSync(at(`examples/${file}.tsx`)), `${name}: no apps/docs/src/examples/${file}.tsx`);
    if (name === 'Toaster') continue;   /* around the app: its example asks it for a toast */
    assert.match(readFileSync(at(`examples/${file}.tsx`), 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), new RegExp(`<${name}\\b`), `${name} is not in ${file}`);
  }
});
