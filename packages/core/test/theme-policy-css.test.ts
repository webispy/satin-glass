// @vitest-environment node
/* The token sheet's answer to a theme left to the system (#807, R-485): which of its blocks an element takes, for each
   request in each state of the system, read from the built tokens.css as the cascade would. The browser's own answer, with
   every token compared, is measured outside the unit tests. */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { themes, type ThemeName } from '@satin-glass/tokens';

const css = readFileSync(createRequire(import.meta.url).resolve('@satin-glass/tokens/tokens.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
/* every rule in order, with the query it is under */
const rules: { media: string; selectors: string[]; body: string }[] = [];
for (const m of css.matchAll(/@media ([^{]+?) \{\s*([^{}]+?) \{([^{}]*)\}\s*\}|([^{}]+?) \{([^{}]*)\}/g)) rules.push({ media: m[1] ?? '', selectors: (m[2] ?? m[4]).trim().split(/,\s*/), body: m[3] ?? m[5] });
type System = { dark: boolean; more: boolean };
const applies = (media: string, s: System) => media.split(' and ').filter(Boolean).every((q) => (q === '(prefers-color-scheme: dark)' ? s.dark : q === '(prefers-contrast: more)' ? s.more : false));
/* what the last matching rule of the highest weight says of a token */
const token = (attrs: Record<string, string> | null, s: System, name: string) => {
  const el = document(attrs); let best = -1, value: string | undefined;
  for (const r of rules) {
    if (!applies(r.media, s)) continue;
    const w = Math.max(...r.selectors.map((x) => el(x))), d = new RegExp(`--sg-${name}: ([^;]*);`).exec(r.body)?.[1];
    if (d !== undefined && w >= 0 && w >= best) { best = w; value = d; }
  }
  return value;
};
/* the weight with which a selector matches the element (null: the page's root, with no theme), or -1 */
function document(attrs: Record<string, string> | null) {
  return (sel: string) => {
    let s = sel, w = 0;
    if (s === ':root:not([data-sg-theme])') return attrs ? -1 : 2;
    if (s === ':root') return attrs ? -1 : 1;
    if (!s.startsWith('[')) return -1;
    s = s.replace(/:where\(([^)]*)\)/g, (_, x: string) => x.replaceAll('[', '<').replaceAll(']', '>'));
    for (const [, open, name, op, v] of s.matchAll(/([[<])([\w-]+)(?:([$^]?)="([^"]*)")?[\]>]/g)) {
      const have = attrs?.[name];
      if (have === undefined || (v !== undefined && !(op === '$' ? have.endsWith(v) : op === '^' ? have.startsWith(v) : have === v))) return -1;
      if (open === '[') w++;
    }
    return w;
  };
}
const STATES: System[] = [{ dark: false, more: false }, { dark: true, more: false }, { dark: false, more: true }, { dark: true, more: true }];
const forced = (name: ThemeName) => ({ 'data-sg-theme': name });
const DEPTH = ['depth-raised-bg', 'depth-inset', 'depth-raised', 'depth-thumb', 'lit-edge', 'surface-outline', 'selection-outline', 'depth-sheen'];

describe('a theme left to the system takes the tokens of the theme the system selects', () => {
  for (const mode of ['light', 'dark', 'system'] as const) for (const contrast of ['standard', 'more', 'system'] as const) {
    if (mode !== 'system' && contrast !== 'system') continue;   /* forced in both: the theme's own name */
    it(`${mode}, ${contrast}`, () => {
      const attrs = { 'data-sg-theme': 'system', 'data-sg-mode': mode, 'data-sg-contrast': contrast };
      for (const s of STATES) {
        const name = `${mode === 'dark' || (mode === 'system' && s.dark) ? 'dark' : 'light'}${contrast === 'more' || (contrast === 'system' && s.more) ? '-hc' : ''}` as ThemeName;
        for (const [k, v] of Object.entries(themes[name])) if (!DEPTH.includes(k)) expect(token(attrs, s, k), `${name} ${k}`).toBe(String(v));
        for (const k of DEPTH) expect(token(attrs, s, k), `${name} ${k}`).toBe(token(forced(name), s, k));
        const flat = (a: Record<string, string>) => token({ ...a, 'data-sg-grooves': 'flat' }, s, 'depth-inset');
        expect(flat(attrs), `${name}, flat grooves`).toBe(flat(forced(name)));
        if (mode === 'system' && contrast === 'system') for (const k of [...Object.keys(themes[name]), ...DEPTH]) expect(token(null, s, k), `no theme, ${name} ${k}`).toBe(token(forced(name), s, k));
      }
    });
  }
  it('weighs what a forced theme does, so an app\'s rule on the provider\'s class wins over both', () => {
    for (const r of rules) if (!/^\s*--_(hc|light):/.test(r.body)) for (const s of r.selectors) if (s.includes('"system"') && !/grooves|motion/.test(s)) expect(s, s).toMatch(/^\[data-sg-theme="system"\](:where\([^)]*\))?$/);
  });
});
