/* The Getting started guide's table of categories (#733 R-303; apps/docs/src/css-needs.json): which stylesheets an app that loads them one by one has to load. Every
   component is drawn, open where it opens, and the classes it draws are looked up in the stylesheets: each has to be in
   its own category's, in foundation's or in one the table lists. The e2e suite (css-split) compares computed styles, but
   only of the elements a category owns, so a Button drawn inside a Breadcrumbs went unseen there. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h, Component, type ReactElement, type ReactNode } from 'react';
// @ts-expect-error a script of the e2e runner's, without types
import { CATS, DEPS } from '../../../tests/e2e/categories.mjs';
import * as SG from '../src';
import { fixtures } from './forwarding.fixtures';
import manifest from './exports.json';

const read = (p: string) => readFileSync(resolve(__dirname, '../../..', p), 'utf8');
/* the category whose stylesheet a block's rules are in (the first that starts a line with it, foundation first) */
const owner = new Map<string, string>();
for (const c of CATS as string[]) for (const m of read(`packages/core/styles/${c}.css`).matchAll(/^\.sg-([a-z][a-z0-9-]*?)(?=__|--|[\s.:,{[>)])/gm)) if (!owner.has(m[1])) owner.set(m[1], c);
const entry = (c: string) => (manifest as unknown as Record<string, { values: string[] }>)[`./${c}`].values;
const deps = DEPS as Record<string, string[]>;

/* what only shows once it is asked for */
const opened: Record<string, () => ReactElement> = {
  Breadcrumbs: () => h(SG.Breadcrumbs, { items: Array.from({ length: 8 }, (_, i) => ({ label: `Level ${i}`, href: '#/' })), maxItems: 3 } as never),
  Banner: () => h(SG.Banner, { title: 'Saved', onDismiss: () => {} } as never),
  Tabs: () => h(SG.Tabs, { items: [{ value: 'a', label: 'A', badge: 3, content: 'x' }] } as never),
  NavigationStack: () => h(SG.NavigationStack, { root: h(Push) } as never),
};
function Push() { const nav = SG.useNavigation(); return h(SG.NavigationPage, { title: 'One' } as never, h('button', { onClick: () => nav.push(h(SG.NavigationPage, { title: 'Two' } as never, 'x')) }, 'go')); }
class Quiet extends Component<{ children: ReactNode }> { state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; } render() { return this.state.failed ? null : this.props.children; } }

afterEach(() => { cleanup(); vi.unstubAllGlobals(); innerWidth = 1024; });
for (const c of (CATS as string[]).slice(1)) for (const width of [1024, 390]) it(`${c}: what its components draw is styled by the stylesheets listed for it, at ${width} px`, () => {
  innerWidth = width;
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: Number(q.match(/max-width:\s*([\d.]+)px/)?.[1] ?? 0) >= width, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  const missing = new Map<string, Set<string>>();
  for (const name of entry(c)) for (const make of [fixtures[name], opened[name]]) {
    if (!make) continue;
    render(h(SG.ThemeProvider, { theme: SG.createTheme() } as never, h(Quiet, null, make({}))));
    for (const b of document.querySelectorAll<HTMLElement>('[aria-haspopup]')) if (!b.closest('[aria-hidden="true"]')) fireEvent.click(b);
    const go = screen.queryByText('go'); if (go) fireEvent.click(go);
    for (const e of document.querySelectorAll('[class*="sg-"]')) for (const k of e.classList) {
      const of = owner.get(k.match(/^sg-([a-z][a-z0-9-]*?)(?=__|--|$)/)?.[1] ?? '');
      if (of && of !== c && of !== 'foundation' && !deps[c].includes(of)) missing.set(of, (missing.get(of) ?? new Set()).add(`${name}: ${k}`));
    }
    cleanup(); document.body.replaceChildren();
  }
  expect(Object.fromEntries([...missing].map(([k, v]) => [k, [...v]]))).toEqual({});
});

/* (paths as `pnpm test:changed` finds them: a change to one of these files runs this test) */
const at = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');
it('the guide draws its table from the file the checks above read', () => {
  expect(Object.keys(JSON.parse(at('../../../apps/docs/src/css-needs.json')))).toEqual(CATS);
  const guide = at('../../../apps/docs/src/pages/guides.tsx');
  expect(guide).toMatch(/import CSS_NEEDS from '\.\.\/css-needs\.json'/);
  expect(guide.slice(guide.indexOf('function GettingStarted'), guide.indexOf('function Theming'))).toContain('<Categories />');
});
/* the guide lists what each category holds from the reference's inventory */
it('the reference has every component, hook and function of each category, in its category', () => {
  const all = Object.entries(JSON.parse(at('../../../apps/docs/src/generated/props.json')) as Record<string, { kind: string; category: string }>);
  for (const c of CATS as string[]) {
    const named = all.filter(([, e]) => e.category === c && ['component', 'hook', 'function'].includes(e.kind)).map(([n]) => n), has = entry(c);
    expect({ missing: has.filter((n) => !named.includes(n)), gone: named.filter((n) => !has.includes(n)) }, c).toEqual({ missing: [], gone: [] });
  }
});
