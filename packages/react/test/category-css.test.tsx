/* The Getting started guide's table of stylesheets (#733 R-303; packages/core/css-needs.json, shipped as
   css/needs.json): which stylesheets an app that loads them one by one has to load. Every component is drawn, open
   where it opens, and the classes it draws are looked up in the stylesheets: each has to be in its own sheet (its
   category's, or for the data category the one of its five that lists it, #819), in foundation's or in one the
   table lists for that sheet. The e2e suite (css-split) compares computed styles, but
   only of the elements a category owns, so a Button drawn inside a Breadcrumbs went unseen there. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createElement as h, Component, Fragment, type ReactElement, type ReactNode } from 'react';
// @ts-expect-error a script of the e2e runner's, without types
import { CATS, SHEETS, SHEET_DEPS, sheetOfComponent, sheetsOf } from '../../../tests/e2e/categories.mjs';
import * as SG from '../src';
import { fixtures } from './forwarding.fixtures';
import manifest from './exports.json';

const read = (p: string) => readFileSync(resolve(__dirname, '../../..', p), 'utf8');
/* the sheet a block's rules are in (the first that starts a line with it, foundation first) */
const owner = new Map<string, string>();
for (const c of SHEETS as string[]) for (const m of read(`packages/core/styles/${c}.css`).matchAll(/^\.sg-([a-z][a-z0-9-]*?)(?=__|--|[\s.:,{[>)])/gm)) if (!owner.has(m[1])) owner.set(m[1], c);
const entry = (c: string) => (manifest as unknown as Record<string, { values: string[] }>)[`./${c}`].values;
const deps = SHEET_DEPS as Record<string, string[]>;
/* the sheet that styles a component: its category's own, or in data, the one of the five that lists it */
const home = (c: string, name: string) => ((sheetsOf as (c: string) => string[])(c).length > 1 ? (sheetOfComponent as (n: string) => string | undefined)(name) : c);

/* what only shows once it is asked for */
const opened: Record<string, () => ReactElement> = {
  Breadcrumbs: () => h(SG.Breadcrumbs, { items: Array.from({ length: 8 }, (_, i) => ({ label: `Level ${i}`, href: '#/' })), maxItems: 3 } as never),
  Banner: () => h(SG.Banner, { title: 'Saved', onDismiss: () => {} } as never),
  Tabs: () => h(SG.Tabs, { items: [{ value: 'a', label: 'A', badge: 3, content: 'x' }] } as never),
  NavigationStack: () => h(SG.NavigationStack, { root: h(Push) } as never),
  /* the states that draw other categories' parts: a table's checkboxes and its loading rows, a tree's checkboxes, a
     stat's skeleton */
  DataTable: () => h(Fragment, null,
    h(SG.DataTable, { rows: [{ id: 'a', name: 'Ann' }], columns: [{ key: 'name', header: 'Name', sortable: true }], rowKey: (r: { id: string }) => r.id, selectable: true, 'aria-label': 'People' } as never),
    /* loading with no rows yet: skeleton rows */
    h(SG.DataTable, { rows: [], columns: [{ key: 'name', header: 'Name' }], rowKey: (r: { id: string }) => r.id, loading: true, 'aria-label': 'Loading' } as never)),
  TreeView: () => h(SG.TreeView, { label: 'Files', selectable: 'multiple', items: [{ id: 'a', label: 'Alpha' }, { id: 'b', label: 'Beta', children: [{ id: 'c', label: 'Gamma' }] }], defaultExpanded: ['b'] } as never),
  /* a count its pill shortens (1.2M), which the tip then gives in full */
  TransitionGraph: () => h(SG.TransitionGraph, { 'aria-label': 'Flow', nodes: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], edges: [{ from: 'a', to: 'b', value: 1234567 }] } as never),
  Stat: () => h(SG.Stat, { label: 'Users', value: '1,204', delta: 3, loading: true } as never),
};
function Push() { const nav = SG.useNavigation(); return h(SG.NavigationPage, { title: 'One' } as never, h('button', { onClick: () => nav.push(h(SG.NavigationPage, { title: 'Two' } as never, 'x')) }, 'go')); }
class Quiet extends Component<{ children: ReactNode }> { state = { failed: false }; static getDerivedStateFromError() { return { failed: true }; } render() { return this.state.failed ? null : this.props.children; } }

afterEach(() => { cleanup(); vi.unstubAllGlobals(); innerWidth = 1024; });
for (const c of (CATS as string[]).slice(1)) for (const width of [1024, 390]) it(`${c}: what its components draw is styled by the stylesheets listed for it, at ${width} px`, async () => {
  innerWidth = width;
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: Number(q.match(/max-width:\s*([\d.]+)px/)?.[1] ?? 0) >= width, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  const missing = new Map<string, Set<string>>(), drawn = new Map<string, boolean>();
  for (const name of entry(c)) for (const make of [fixtures[name], opened[name]]) {
    if (!make) continue;
    const at = home(c, name);
    if (!at) { missing.set('(no sheet)', (missing.get('(no sheet)') ?? new Set()).add(name)); continue; }
    render(h(SG.ThemeProvider, { theme: SG.createTheme() } as never, h(Quiet, null, make({}))));
    for (const b of document.querySelectorAll<HTMLElement>('[aria-haspopup]')) if (!b.closest('[aria-hidden="true"]')) fireEvent.click(b);
    const go = screen.queryByText('go'); if (go) fireEvent.click(go);
    /* a graph's tip, which opens half a second after the pointer comes over an edge's pill */
    const pill = document.querySelector('.sg-transitiongraph__pill');
    if (pill) { fireEvent.pointerOver(pill, { pointerType: 'mouse' }); await act(() => new Promise((r) => setTimeout(r, 600))); }
    for (const e of document.querySelectorAll('[class*="sg-"]')) for (const k of e.classList) {
      const of = owner.get(k.match(/^sg-([a-z][a-z0-9-]*?)(?=__|--|$)/)?.[1] ?? '');
      if (of === at) drawn.set(name, true); else if (!drawn.has(name)) drawn.set(name, false);
      if (of && of !== at && of !== 'foundation' && !deps[at].includes(of)) missing.set(of, (missing.get(of) ?? new Set()).add(`${at} ${name}: ${k}`));
    }
    cleanup(); document.body.replaceChildren();
  }
  expect(Object.fromEntries([...missing].map(([k, v]) => [k, [...v]]))).toEqual({});
  /* and in data, each draws something of the sheet that lists it: listed under the wrong one of the five, it would
     pass the check above while that sheet needs the right one (#819) */
  if ((sheetsOf as (c: string) => string[])(c).length > 1) expect([...drawn].filter(([, d]) => !d).map(([n]) => `${n} (${home(c, n)})`)).toEqual([]);
});

/* (paths as `pnpm test:changed` finds them: a change to one of these files runs this test) */
const at = (p: string) => readFileSync(resolve(__dirname, p), 'utf8');
it('the guide draws its table from the file the checks above read', () => {
  expect(Object.keys(JSON.parse(at('../../core/css-needs.json')))).toEqual(SHEETS);
  const guide = at('../../../apps/docs/src/pages/guides.tsx');
  expect(guide).toMatch(/import CSS_NEEDS from '\.\.\/\.\.\/\.\.\/\.\.\/packages\/core\/css-needs\.json'/);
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

/* each component of the data category is listed by exactly one of its sheets, and each listed is one of its
   components: the list says which file an app loads for a component (#819) */
it('the data category: each component in one of its sheets', () => {
  const NEEDS = JSON.parse(at('../../core/css-needs.json')) as Record<string, { in?: string; components?: string[] }>;
  const listed = Object.values(NEEDS).flatMap((v) => v.components ?? []), components = entry('data').filter((n) => /^[A-Z]/.test(n));
  expect({ unlisted: components.filter((n) => !listed.includes(n)), twice: listed.filter((n, i) => listed.indexOf(n) !== i), gone: listed.filter((n) => !components.includes(n)) }).toEqual({ unlisted: [], twice: [], gone: [] });
  expect(Object.entries(NEEDS).filter(([, v]) => v.components && v.in !== 'data').map(([k]) => k)).toEqual([]);
});
