// node --test scripts/dev-warnings.test.mjs — an app's production bundle has none of @satin-glass/react's development
// warnings, and its development one has them all (#853, packages/react/src/dev-warning.ts). From the built packages: run
// `pnpm build` first. About a second.
//
// The words to look for are read from the sources, so a new warning is looked for too: the longest plain run of each
// string written inside a call of dev-warning.ts's four functions, and in that file itself. Not seen: a message kept in a
// constant outside the call, one with no run of 12 letters and a space, and a `console.warn` under another name. Every
// component is bundled at once, with both of the bundlers scripts/sizes.mjs measures with.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { bundle } from './sizes.mjs';

const REACT = fileURLToPath(new URL('../packages/react/', import.meta.url));
const SAYS = new Set(['inDev', 'devWarn', 'useDevWarning', 'useDataWarnings']);
/* how many such strings the sources have: change it with them, and look into a number that drops for no reason */
const TEXTS = 92;
const texts = [], stray = [];   /* texts: [run of text, where] */
for (const file of readdirSync(`${REACT}src`, { recursive: true }).filter((f) => /\.tsx?$/.test(f))) {
  const src = ts.createSourceFile(file, readFileSync(`${REACT}src/${file}`, 'utf8'), ts.ScriptTarget.Latest, true);
  const visit = (node, inside) => {
    const at = () => `${file}:${src.getLineAndCharacterOfPosition(node.getStart()).line + 1}`;
    if (ts.isCallExpression(node)) {
      const called = node.expression.getText();
      if (SAYS.has(called)) inside = true;
      /* production keeps one: two copies of the package in one page break an app there as well */
      else if ((/^console\./.test(called) && !(file === 'context.ts' && node.arguments[0]?.text?.startsWith('@satin-glass/react: a second copy of this package'))) || /^(problems|issues)\.push$/.test(called)) { if (!inside) stray.push(`${at()}: ${called}`); }
    }
    if (inside && (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node))) {
      const run = node.text.split(/[^\w ,.:;()-]/).sort((a, b) => b.length - a.length)[0].trim();
      if (run.length >= 12 && run.includes(' ')) texts.push([run, at()]);
    }
    ts.forEachChild(node, (c) => visit(c, inside));
  };
  visit(src, file === 'dev-warning.ts');
}

/* the tests below read the built package. Where there is none (`pnpm test:changed` for a change to the scripts alone
   builds nothing) they are left out, and say so; never in CI, which builds first */
const built = existsSync(`${REACT}dist/index.js`), unbuilt = !built && 'no build of @satin-glass/react: run `pnpm build`';
if (!built && process.env.CI) throw new Error('scripts/dev-warnings.test.mjs: no build of @satin-glass/react, which CI makes before this');

test('a warning is said, and a problem with the data noted, through dev-warning.ts alone', () => assert.deepEqual(stray, []));
test('every text of a warning is found in the sources', () => assert.equal(texts.length, TEXTS));

for (const [name, make] of Object.entries(bundle)) {
  const code = async (mode) => Object.values((await make("export * from '@satin-glass/react'", mode))[0]).map((c) => c.code).join('\n');
  test(`${name}: the words of every development warning are in a development bundle, and none in a production one`, { skip: unbuilt }, async () => {
    const [development, production] = [await code('development'), await code('production')];
    const having = (text, has) => texts.filter(([w]) => text.includes(w) === has).map(([w, at]) => `${at}: ${w}`);
    assert.deepEqual(having(development, false), [], 'not in the development bundle');
    assert.deepEqual(having(production, true), [], 'in the production bundle');
  });
}

/* the package where nothing has replaced `process.env.NODE_ENV` and there is no `process`, as in jsdom's window. Not a page's
   own load of the modules: esbuild joins `dist` into one script for the window, with that expression left as it is. React,
   which cannot be loaded so, is its development build */
test('with no process at all, warnings are said and nothing throws', { skip: unbuilt }, async () => {
  const require = createRequire(`${REACT}package.json`), { JSDOM, VirtualConsole } = require('jsdom');
  const { outputFiles } = await require('esbuild').build({
    stdin: { resolveDir: REACT, loader: 'jsx', contents: `
      import { createElement as h, act } from 'react'; import { createRoot } from 'react-dom/client';
      import { Checkbox, DataTable, Dialog, IconButton, LineChart, Select, SequenceChart, TabBar, Tab, useToast } from './dist/index.js';
      const Toasts = () => { const toast = useToast(); useToast.show = () => toast({ title: 'Saved' }); return null; };
      const say = (...el) => { const root = createRoot(document.body.appendChild(document.createElement('div'))); for (let i = 0; i < 2; i++) act(() => root.render(h(...el))); };   /* a new element each time: the same one is not rendered again */
      globalThis.IS_REACT_ACT_ENVIRONMENT = true;
      say(IconButton, { icon: h('svg') });
      say(LineChart, { data: [], x: 'x', series: [] });
      say(Select, { label: 'S', options: [{ value: 'a', label: 'A' }, { value: 'a', label: 'B' }] });
      say(DataTable, { rows: [], rowKey: 'id', columns: [] });
      say(Dialog, { open: true, onClose() {} });
      say(Checkbox, { description: 'Once a month' });
      say(SequenceChart, { 'aria-label': 'q', lifelines: [{ id: 'a', label: 'A' }, { id: 'a', label: 'B' }], messages: [] });
      say(TabBar, null, h(Tab, { value: 'a', label: 'A' }), h('div'));
      say(Toasts); useToast.show(); useToast.show();` },
    bundle: true, write: false, format: 'iife', platform: 'neutral', mainFields: ['module', 'main'], logLevel: 'silent',
    plugins: [{ name: 'react-development', setup: (b) => b.onLoad({ filter: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/].*\.js$/ }, ({ path }) => ({ contents: readFileSync(path, 'utf8').replaceAll('process.env.NODE_ENV', '"development"') })) }],
  });
  const said = [], thrown = [], out = new VirtualConsole();
  out.on('warn', (m) => said.push(m)).on('error', (m) => thrown.push(String(m))).on('jsdomError', (e) => { if (e.type !== 'not-implemented') thrown.push(e.message); });
  const { window } = new JSDOM('<!doctype html><body>', { runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: out });
  Object.assign(window, { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }), ResizeObserver: class { observe() {} unobserve() {} disconnect() {} } });
  assert.equal(window.eval('typeof process'), 'undefined');
  assert.match(outputFiles[0].text, /process\.env\.NODE_ENV/);
  window.eval(outputFiles[0].text);
  window.close();
  assert.deepEqual(thrown, []);
  assert.deepEqual(said.map((m) => /^@satin-glass\/react (\w+): /.exec(m)?.[1] ?? m), ['IconButton', 'LineChart', 'Select', 'DataTable', 'Dialog', 'Checkbox', 'SequenceChart', 'TabBar', 'useToast']);
});
