// Draws the introduction into dist/index.html after `vite build`, so that its text is there as soon as the stylesheet
// is, before the app's code (and with JavaScript off). The gallery and the reference are not prerendered: what they
// show is in the hash, which no server and no file sees.
//
// The file holds the page in both languages: English in #root, Korean in a <template>. The scripts below, inline and
// run as the page is read, put the reader's language and theme in place before the first paint, by the app's own rules
// (src/i18n.tsx resolveLang, src/prefs.ts): change them together. The app then takes the drawn page over (hydrateRoot),
// so what they write must be what its first render gives: that render takes the settings read here (src/drawn.ts), the
// theme's attributes come from ThemeProvider (themes()), and what an old link is from src/legacy.ts (legacyLink). With
// JavaScript off the page is as drawn, in English, and its theme, left to the system, is the stylesheet's to resolve.
import { build } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { siteVersion } from './version.mjs';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const { version, ahead } = siteVersion();

/* in <head>: what the page is drawn with, read once, for the script after it and for the app's first render
   (src/drawn.ts): the address's word, else the saved one, where it is one of `words`. The language has a last resort.
   An old link (#/buttons) goes on from here. #root is out of sight until the script after it has run */
const head = (words, legacyLink, legacy) => {
  const d = document.documentElement, q = new URLSearchParams(location.search), drawn = window.sgDrawn = {};
  d.setAttribute('data-drawing', '');
  const old = legacyLink(location.hash, location.search, legacy);
  if (old) { location.replace(old); return; }
  for (const k in words) {
    let v = q.get(k);
    if (!words[k].includes(v)) try { v = localStorage.getItem(`sg-docs-${k}`); } catch { v = null; }
    if (words[k].includes(v)) drawn[k] = v;
  }
  drawn.lang ??= /^ko(-|$)/i.test(navigator.languages?.[0] ?? navigator.language ?? '') ? 'ko' : 'en';
  d.lang = drawn.lang;
};
/* after #root and the template. `themes`: the attributes ThemeProvider writes for each setting (src/home/prerender.tsx
   themes), 'system' ones left for the stylesheet to answer */
const body = (themes) => {
  const d = document.documentElement, root = document.getElementById('root'), drawn = window.sgDrawn;
  if (!drawn.lang) return;   /* on its way to where an old link leads */
  try {
    if (drawn.lang === 'ko') root.replaceChildren(document.getElementById('home-ko').content.cloneNode(true));
    /* (React puts a preload link for the logo before it) */
    const el = root.querySelector('.sg-root');
    const write = (attrs) => { for (const k in attrs) el.setAttribute(k, attrs[k]); };
    for (const k of ['data-sg-theme', 'data-sg-mode', 'data-sg-contrast']) el.removeAttribute(k);
    write(themes.name[drawn.mode ?? 'system'][drawn.hc ?? '0']);
    for (const k of ['rt', 'rm', 'motion', 'grooves']) write(themes[k][drawn[k]]);   /* none: as drawn */
  } finally { d.removeAttribute('data-drawing'); }
};
/* an argument is data, or a function that needs nothing around it (its source) */
const source = (f) => String(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s*\n\s*/g, ' ');
const arg = (a) => (typeof a === 'function' ? source(a) : JSON.stringify(a)).replace(/<\/(?=script)/gi, '<\\/');
const inline = (f, ...args) => `<script>(${source(f)})(${args.map(arg).join(', ')});</script>`;

const out = at('.cache/prerender');
await build({
  configFile: false, root: at('.'), logLevel: 'warn', plugins: [react()], define: { __SG_VERSION__: JSON.stringify(version), __SG_AHEAD__: JSON.stringify(ahead) },
  build: { ssr: at('src/home/prerender.tsx'), outDir: out, emptyOutDir: true, copyPublicDir: false, rollupOptions: { output: { entryFileNames: 'home.mjs' } } },
});
const { render, themes, legacyLink, LEGACY } = await import(pathToFileURL(`${out}/home.mjs`).href);

const file = at('dist/index.html');
let html = readFileSync(file, 'utf8');
/* a function's result: a `$` in the page is not a pattern */
const put = (from, to) => { if (html.split(from).length !== 2) throw new Error(`dist/index.html: expected one ${from}`); html = html.replace(from, () => to); };
const table = themes(), all = (k) => Object.keys(table[k]);
const words = { lang: ['en', 'ko'], mode: all('name'), hc: Object.keys(table.name.system), rt: all('rt'), rm: all('rm'), motion: all('motion'), grooves: all('grooves') };
put('</head>', `  ${inline(head, words, legacyLink, LEGACY)}\n  <style>[data-drawing] #root { visibility: hidden }</style>\n</head>`);
put('<div id="root"></div>', `<div id="root">${render('en')}</div>\n  <template id="home-ko">${render('ko')}</template>\n  ${inline(body, table)}`);
writeFileSync(file, html);
console.log(`prerender: the introduction in English and Korean, dist/index.html ${(html.length / 1024).toFixed(0)} kB`);
