/* The introduction drawn without a browser, for prerender.mjs. */
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import { ThemeProvider } from '@satin-glass/react';
import { themeOf } from '../frame';
import type { Lang } from '../i18n';
import { DEFAULTS, type Prefs } from '../prefs';
import { HomeApp } from './home';

export { LEGACY, legacyLink } from '../legacy';

export const render = (lang: Lang) => renderToString(<HomeApp lang={lang} />);

type Attrs = Record<string, string>;
/* what ThemeProvider itself writes for these settings */
const attrs = (s: Partial<Prefs>): Attrs => {
  const html = renderToStaticMarkup(<ThemeProvider theme={themeOf({ ...DEFAULTS, ...s }, 'en-US')} />);
  return Object.fromEntries([...html.slice(0, html.indexOf('>')).matchAll(/ ([\w-]+)="([^"]*)"/g)].map((m) => [m[1]!, m[2]!]));
};

const MODES = ['light', 'dark', 'system'] as const, FLAGS = { 0: false, 1: true } as const, MOTIONS = ['lively', 'calm', 'playful'] as const, GROOVES = ['inset', 'flat'] as const;
const each = <K extends string | number, V>(keys: readonly K[], of: (k: K) => V) => Object.fromEntries(keys.map((k) => [k, of(k)])) as Record<K, V>;
const BITS = [0, 1] as const;

/** The theme's attributes for the settings a reader may come with, by what the address or the storage says: `mode` and
    `hc` make one name between them, and each other setting has attributes of its own (prerender.mjs writes them). Read
    from ThemeProvider's own markup, so there is no second copy of its rule; and every combination is compared with that
    markup here, so a setting that comes to depend on another fails the build. */
export function themes() {
  const base = attrs({});
  /* only what the drawn page does not say already; the mode's attributes are swapped whole, their names differ */
  const own = (s: Partial<Prefs>) => Object.fromEntries(Object.entries(attrs(s)).filter(([k, v]) => base[k] !== v));
  const NAMED = /^data-sg-(theme|mode|contrast)$/;
  const named = (s: Partial<Prefs>) => Object.fromEntries(Object.entries(attrs(s)).filter(([k]) => NAMED.test(k)));
  const table = {
    name: each(MODES, (mode) => each(BITS, (hc) => named({ mode, hc: FLAGS[hc] }))),
    rt: each(BITS, (v) => own({ rt: FLAGS[v] })), rm: each(BITS, (v) => own({ rm: FLAGS[v] })),
    motion: each(MOTIONS, (motion) => own({ motion })), grooves: each(GROOVES, (grooves) => own({ grooves })),
  };
  const sorted = (a: Attrs) => JSON.stringify(Object.entries(a).sort());
  const rest = Object.fromEntries(Object.entries(base).filter(([k]) => !NAMED.test(k)));
  for (const mode of MODES) for (const hc of BITS) for (const rt of BITS) for (const rm of BITS) for (const motion of MOTIONS) for (const grooves of GROOVES) {
    const s = { mode, hc: FLAGS[hc], rt: FLAGS[rt], rm: FLAGS[rm], motion, grooves };
    const made = { ...rest, ...table.name[mode][hc], ...table.rt[rt], ...table.rm[rm], ...table.motion[motion], ...table.grooves[grooves] };
    if (sorted(made) !== sorted(attrs(s))) throw new Error(`prerender: ${JSON.stringify(s)}: ThemeProvider writes ${sorted(attrs(s))}, the page's script would write ${sorted(made)}`);
  }
  return table;
}
