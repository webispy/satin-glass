/* The display settings' values: what an address says (?mode=dark&hc=1&rt=1&rm=1&motion=calm&grooves=flat; the test
   matrix and shared links set them), else what the reader last chose in the settings, else the default. A choice is
   kept as the language is (i18n.tsx): one localStorage key each, `sg-docs-<name>`, shared by the three documents. The
   default is kept as no key at all, so 'system' is the absence of a choice. The pages read the same keys before they
   first draw: the script at the head of each HTML file, and prerender.mjs's for the introduction. */
import type { GrooveStyle, ThemeMode } from '@satin-glass/react';
import type { MotionName } from '@satin-glass/tokens';
import { drawnWith, wasDrawn } from './drawn';

export type Prefs = { mode: ThemeMode; hc: boolean; rt: boolean; rm: boolean; motion: MotionName; grooves: GrooveStyle };
export const DEFAULTS: Prefs = { mode: 'system', hc: false, rt: false, rm: false, motion: 'lively', grooves: 'inset' };
const NAMES = Object.keys(DEFAULTS) as (keyof Prefs)[];

const oneOf = <T extends string>(...all: T[]) => (v: string | null) => all.find((x) => x === v);
const flag = (v: string | null) => (v === '1' ? true : v === '0' ? false : undefined);
/* a written value, or undefined for one that says nothing (missing, or not a value the setting has) */
const PARSE: { [K in keyof Prefs]: (v: string | null) => Prefs[K] | undefined } = {
  mode: oneOf<ThemeMode>('light', 'dark', 'system'), hc: flag, rt: flag, rm: flag,
  motion: oneOf<MotionName>('calm', 'lively', 'playful'), grooves: oneOf<GrooveStyle>('inset', 'flat'),
};
const text = (v: string | boolean) => (typeof v === 'boolean' ? (v ? '1' : '0') : v);
const saved = (k: keyof Prefs) => { try { return localStorage.getItem(`sg-docs-${k}`); } catch { return null; } };
const all = (of: <K extends keyof Prefs>(k: K) => Prefs[K]): Prefs => ({ mode: of('mode'), hc: of('hc'), rt: of('rt'), rm: of('rm'), motion: of('motion'), grooves: of('grooves') });
/* what holds where the address says nothing */
const unsaid = <K extends keyof Prefs>(k: K): Prefs[K] => PARSE[k](saved(k)) ?? DEFAULTS[k];

/** The settings now: the address's, then the saved ones, then the defaults. */
export function readPrefs(): Prefs {
  const q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
  return all((k) => PARSE[k](q.get(k)) ?? unsaid(k));
}
/** The settings to render first: those the page was drawn with (drawn.ts), else as they are now. */
export const firstPrefs = (): Prefs => (wasDrawn() ? all((k) => PARSE[k](drawnWith(k)) ?? DEFAULTS[k]) : readPrefs());
export const samePrefs = (a: Prefs, b: Prefs) => NAMES.every((k) => a[k] === b[k]);

/** Keeps a choice the reader makes in the settings: saved, and written into the address, so that the address, reloaded
    or sent to someone, still says it. Only that setting: what the address says of the others, or leaves unsaid, is not
    the reader's word here. A default is left out of the address too, unless a saved choice that could not be removed
    says otherwise. */
export function choosePref<K extends keyof Prefs>(k: K, v: Prefs[K]) {
  try { if (v === DEFAULTS[k]) localStorage.removeItem(`sg-docs-${k}`); else localStorage.setItem(`sg-docs-${k}`, text(v)); } catch { /* storage off or full: the address still carries it */ }
  const u = new URL(location.href);
  if (v === DEFAULTS[k] && unsaid(k) === v) u.searchParams.delete(k); else u.searchParams.set(k, text(v));
  history.replaceState(history.state, '', u);
}

/** Calls `f` when what is saved may have changed without this page: another tab wrote it (the browser tells the other
    tabs, not the one that wrote), or another document did while the browser kept this one whole. */
export function onSavedElsewhere(f: () => void) {
  const stored = (e: StorageEvent) => { if (e.key === null || e.key.startsWith('sg-docs-')) f(); };
  const shown = (e: PageTransitionEvent) => { if (e.persisted) f(); };
  addEventListener('storage', stored); addEventListener('pageshow', shown);
  return () => { removeEventListener('storage', stored); removeEventListener('pageshow', shown); };
}
