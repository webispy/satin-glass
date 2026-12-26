/* #568: an item rendered from data takes `data-*` attributes (`dataAttributes`) for the element that stands for it,
   a test's hook or an app's own data: on that element and no other, after the library's own (its data-sg- keys, and
   any attribute it sets there, even one it leaves out, win), filtered to data attribute names with plain values. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { act } from 'react';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dataAttrs, LIBRARY_DATA_NAMES } from '../src/utils';
import {
  ChipGroup, ColumnChooser, Combobox, KeyValueList, SegmentedControl, Select, Tab, TabBar, Tabs, TreeView,
  type ChipOption, type Column, type DataAttributes, type KeyValueItem, type SegmentOption, type SelectGroup, type SelectOption, type TabItem, type TabProps, type TreeItem,
} from '../src';

afterEach(cleanup);

const hooked = (name: string) => [...document.querySelectorAll(`[data-case="${name}"]`)];
/* the one element with the hook, and its role (or, for a row with none, its class) */
const one = (name: string) => {
  const all = hooked(name);
  expect(all).toHaveLength(1);
  return all[0].getAttribute('role') ?? all[0].className;
};

describe('where an item\'s data attributes go', () => {
  it('SegmentedControl, ChipGroup and Tabs: the button with the item\'s role', () => {
    render(<>
      <SegmentedControl aria-label="view" options={[{ value: 'a', label: 'A', dataAttributes: { 'data-case': 'seg' } }, { value: 'b', label: 'B' }]} />
      <ChipGroup label="size" options={[{ value: 's', label: 'S', dataAttributes: { 'data-case': 'chip' } }, { value: 'm', label: 'M' }]} />
      <Tabs items={[{ value: 'x', label: 'X', content: 'x', dataAttributes: { 'data-case': 'tab' } }, { value: 'y', label: 'Y', content: 'y' }]} />
    </>);
    expect([one('seg'), one('chip'), one('tab')]).toEqual(['radio', 'radio', 'tab']);
    expect(hooked('seg')[0].tagName + hooked('chip')[0].tagName + hooked('tab')[0].tagName).toBe('BUTTONBUTTONBUTTON');
  });
  it('TabBar: a Tab\'s button, from dataAttributes alone, the bar\'s own attributes winning; a new object replaces the old', () => {
    const bar = (dataAttributes?: DataAttributes) => <TabBar aria-label="main">
      <Tab value="a" label="A" dataAttributes={dataAttributes} />
      <Tab value="b" label="B" data-case="direct" />
    </TabBar>;
    const names = (n: string) => screen.getByRole('tab', { name: n }).getAttributeNames().filter((k) => k.startsWith('data-'));
    const { rerender } = render(bar({ 'data-case': 'home', 'data-num': 0, 'data-sg-item': 'x', 'data-hover': '' }));
    expect(one('home')).toBe('tab');
    expect(hooked('home')[0]).toBe(screen.getByRole('tab', { name: 'A' }));
    expect(names('A').sort()).toEqual(['data-case', 'data-num', 'data-sg-item']);
    expect([hooked('home')[0].getAttribute('data-num'), hooked('home')[0].getAttribute('data-sg-item')]).toEqual(['0', 'true']);
    expect([hooked('direct').length, names('B')]).toEqual([0, ['data-sg-item']]);
    rerender(bar({ 'data-testid': 'home' }));
    expect(names('A').sort()).toEqual(['data-sg-item', 'data-testid']);
    rerender(bar());
    expect(names('A')).toEqual(['data-sg-item']);
  });
  it('KeyValueList: the row; TreeView: the item, not its children', () => {
    const tree: TreeItem[] = [{ id: 'p', label: 'Parent', dataAttributes: { 'data-case': 'parent' }, children: [{ id: 'c', label: 'Child', dataAttributes: { 'data-case': 'child' } }] }];
    render(<>
      <KeyValueList items={[{ label: 'Model', value: 'M1', dataAttributes: { 'data-case': 'row' } }, { label: 'Year', value: '2020' }]} />
      <TreeView aria-label="files" items={tree} defaultExpanded={['p']} />
    </>);
    expect([one('row'), one('parent'), one('child')]).toEqual(['sg-kv__row', 'treeitem', 'treeitem']);
    expect(hooked('child')[0].textContent).toBe('Child');
    expect(hooked('parent')[0].contains(hooked('child')[0])).toBe(true);
  });
  it('Combobox, its list narrowed by a search: a group that stays keeps its attributes, a getter\'s too', async () => {
    class Group { label = 'Stone fruit'; options = [{ value: 'p', label: 'Peach' }, { value: 'q', label: 'Quince' }]; get dataAttributes() { return { 'data-case': 'stone' }; } }
    render(<Combobox label="Fruit" options={[new Group() as SelectGroup]} />);
    const input = document.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    input.focus(); fireEvent.change(input, { target: { value: 'pe' } });
    await screen.findByRole('listbox');
    expect([one('stone'), screen.getAllByRole('option').map((o) => o.textContent)]).toEqual(['group', ['Peach']]);
  });
  it('Select and Combobox: the option row and the group in the open list; not the field, the hidden input or the group\'s options', async () => {
    const options: (SelectOption | SelectGroup)[] = [
      { value: 'a', label: 'Apple', dataAttributes: { 'data-case': 'apple' } },
      { label: 'Stone fruit', dataAttributes: { 'data-case': 'stone' }, options: [{ value: 'p', label: 'Peach' }] },
    ];
    const { unmount } = render(<Select label="Fruit" name="fruit" options={options} value="a" />);
    expect(hooked('apple')).toHaveLength(0);   /* closed: the chosen option's keys are not the field's */
    const cb = screen.getByRole('combobox');
    cb.focus(); fireEvent.keyDown(cb, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    expect([one('apple'), one('stone')]).toEqual(['option', 'group']);
    expect(hooked('stone')[0].querySelector('[role=option]')!.hasAttribute('data-case')).toBe(false);
    unmount();
    render(<Combobox label="Fruit" options={options} />);
    const input = document.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    input.focus(); fireEvent.keyDown(input, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    expect([one('apple'), one('stone')]).toEqual(['option', 'group']);
  });
  it('ColumnChooser: the column\'s checkbox input, not its label or the group\'s checkbox', async () => {
    type R = { id: string };
    const cols: Column<R>[] = [
      { key: 'name', header: 'Name', sticky: true, chooserDataAttributes: { 'data-case': 'name' } },
      { key: 'a', header: 'A', group: 'G', chooserDataAttributes: { 'data-case': 'a' } }, { key: 'b', header: 'B', group: 'G' },
    ];
    render(<ColumnChooser columns={cols} hidden={[]} onHiddenChange={() => {}} label="Columns" />);
    fireEvent.click(screen.getByRole('button', { name: 'Columns' }));
    await waitFor(() => expect(hooked('a')).toHaveLength(1));
    expect(hooked('a')[0]).toBe(screen.getByRole('checkbox', { name: 'A' }));
    /* a locked column's too */
    expect(hooked('name')[0]).toBe(screen.getByRole('checkbox', { name: 'Name' }));
    expect(screen.getByRole('checkbox', { name: 'G' }).hasAttribute('data-case')).toBe(false);
  });
});

describe('what goes, and what wins', () => {
  const seg = (dataAttributes: unknown) => {
    render(<SegmentedControl aria-label="v" options={[{ value: 'a', label: 'A', dataAttributes: dataAttributes as DataAttributes }, { value: 'b', label: 'B' }]} />);
    return screen.getByRole('radio', { name: 'A' });
  };
  const own = (el: Element) => el.getAttributeNames().filter((n) => n.startsWith('data-') && n !== 'data-sg-item').sort();
  it('left out: nothing more than before', () => {
    expect(own(seg(undefined))).toEqual([]);
  });
  it('values as an element takes them: a string, a number, true and false written out; undefined left out', () => {
    const b = seg({ 'data-str': 'x', 'data-num': 0, 'data-yes': true, 'data-no': false, 'data-none': undefined });
    expect(own(b).map((n) => `${n}=${b.getAttribute(n)}`)).toEqual(['data-no=false', 'data-num=0', 'data-str=x', 'data-yes=true']);
  });
  it('the library\'s keys stay its own: data-sg- names are left out, and its own data-sg-item is kept', () => {
    const b = seg({ 'data-sg-item': 'mine', 'data-sg-nodrag': '', 'data-case': 'ok' });
    expect([b.getAttribute('data-sg-item'), b.hasAttribute('data-sg-nodrag'), b.getAttribute('data-case')]).toEqual(['true', false, 'ok']);
  });
  it('none of the names the library\'s stylesheets or code read, anywhere: the list is exactly those', () => {
    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const read = (d: string, ext: RegExp) => readdirSync(d).filter((f) => ext.test(f)).map((f) => readFileSync(join(d, f), 'utf8')).join('\n');
    /* every [data-… in the text, whatever quotes or template it is in (a selector, a lookup, a constant), every dataset
       property (as its attribute's name) and every attribute read or set by name */
    const text = read(join(root, '../core/styles'), /\.css$/) + read(join(root, 'src'), /\.tsx?$/) + read(join(root, '../core/src'), /\.ts$/);
    const kebab = (x: string) => x.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    const found = [...new Set([
      ...[...text.matchAll(/\[data-([\w.-]+)/g)].map((m) => m[1]),
      ...[...text.matchAll(/\bdataset\.([a-zA-Z_$][\w$]*)/g)].map((m) => kebab(m[1])),
      ...[...text.matchAll(/\bdataset\[\s*['"`]([\w$-]+)['"`]/g)].map((m) => kebab(m[1])),
      ...[...text.matchAll(/\b(?:get|has|set|remove|toggle)Attribute\(\s*['"`]data-([\w.-]+)/g)].map((m) => m[1]),
    ])].filter((n) => !n.startsWith('sg-') && n !== 'autofocus').sort();
    expect([...LIBRARY_DATA_NAMES].sort()).toEqual(found);
    const b = seg(Object.fromEntries([...found.map((n) => `data-${n}`), 'data-case', 'data-testid', 'data-autofocus'].map((n) => [n, 'x'])));
    expect(own(b)).toEqual(['data-autofocus', 'data-case', 'data-testid']);
  });
  it('a key left out is not read: a getter there does not run', () => {
    const d = { get role() { throw new Error('read'); }, get 'data-sg-x'() { throw new Error('read'); }, 'data-ok': '1' };
    expect(dataAttrs(d as never)).toEqual({ 'data-ok': '1' });
  });
  it('a removable chip\'s disabled look is not an item\'s to give an enabled chip', () => {
    render(<ChipGroup label="size" options={[{ value: 's', label: 'S', dataAttributes: { 'data-disabled': false, 'data-case': 'c' } }]} />);
    expect(hooked('c')[0].hasAttribute('data-disabled')).toBe(false);
  });
  it('what the bridge marks by hand is not an item\'s: a segment at rest has no hover mark, nor a tab', () => {
    const b = seg({ 'data-hover': false, 'data-case': 'ok' });
    render(<Tabs items={[{ value: 'x', label: 'X', dataAttributes: { 'data-HOVER': '' } }]} />);
    expect([b.hasAttribute('data-hover'), screen.getByRole('tab').hasAttribute('data-hover')]).toEqual([false, false]);
  });
  it('the filter: own enumerable data names only, in lower case, none reserved, values as text', () => {
    const proto = { 'data-inherited': 'x' }, d = Object.create(proto) as Record<string, unknown>;
    Object.defineProperty(d, 'data-hidden', { value: 'x', enumerable: false });
    Object.assign(d, {
      role: 'button', onclick: 'x', 'aria-label': 'no', style: 'x', 'data-': 'x', 'data-o': { a: 1 }, 'data-fn': () => 1, 'data-nul': null,
      'data-Big': 'B', 'data-SG-item': 'x', 'data-Hover': 'x', 'data-num': Number.NaN, 'data-yes': true, 'data-ok': 'yes',
      'data-_id': '1', 'data--x': '2', 'data-한글': '3', 'data-a b': 'x', 'data-a"b': 'x', 'data-a=b': 'x', 'data-a\u0007': 'x',
      'data-a@b': 'x', 'data-a+b': 'x', 'data-price$': 'x', 'data-🍑': 'x', 'data-É': 'É', 'data-aÉ': 'x',
    });
    expect(dataAttrs(d as never)).toEqual({ 'data-big': 'B', 'data-num': 'NaN', 'data-yes': 'true', 'data-ok': 'yes', 'data-_id': '1', 'data--x': '2', 'data-한글': '3' });
    expect([dataAttrs(undefined), dataAttrs({}), dataAttrs('data-x' as never)]).toEqual([undefined, undefined, undefined]);
  });
  it('every name the filter takes, React renders, without a warning', () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const names = ['data-_id', 'data--x', 'data-한글', 'data-a.b', 'data-a:b', 'data-a·b', 'data-a@b', 'data-a+b', 'data-price$', 'data-🍑', 'data-é'];
      const kept = Object.keys(dataAttrs(Object.fromEntries(names.map((n) => [n, '1']))) ?? {});
      const html = renderToString(<SegmentedControl aria-label="v" options={[{ value: 'a', label: 'A', dataAttributes: Object.fromEntries(names.map((n) => [n, '1'])) }]} />);
      /* React's warning of a name it drops (React 18 also says, under jsdom, that a layout effect does not run on the server) */
      const dropped = said.mock.calls.filter((c) => /Invalid attribute name/.test(String(c[0]))).length;
      expect([kept, kept.filter((n) => !html.includes(` ${n}="1"`)), dropped]).toEqual([['data-_id', 'data--x', 'data-한글', 'data-a.b', 'data-a:b', 'data-a·b', 'data-é'], [], 0]);
    } finally { said.mockRestore(); }
  });
  it('an attribute the component sets there wins, even one it leaves out: an option not active stays unmarked', async () => {
    render(<Select label="Fruit" options={[{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana', dataAttributes: { 'data-active': 'keys', 'data-case': 'b' } }]} />);
    const cb = screen.getByRole('combobox');
    cb.focus(); fireEvent.keyDown(cb, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    const banana = hooked('b')[0];
    expect([banana.getAttribute('data-active'), [...document.querySelectorAll('[role=option][data-active]')].map((o) => o.textContent)]).toEqual([null, ['Apple']]);
  });
  it('on the server, in the markup the client takes over without a mismatch', async () => {
    const ui = <>
      <SegmentedControl aria-label="v" options={[{ value: 'a', label: 'A', dataAttributes: { 'data-case': 'seg', 'data-num': 1 } }]} />
      <Tabs items={[{ value: 'x', label: 'X', dataAttributes: { 'data-case': 'tab' } }]} />
      <TabBar><Tab value="b" label="B" dataAttributes={{ 'data-case': 'bar' }} /></TabBar>
      <KeyValueList items={[{ label: 'K', value: 'V', dataAttributes: { 'data-case': 'row' } }]} />
      <TreeView aria-label="t" items={[{ id: 'i', label: 'I', dataAttributes: { 'data-case': 'tree' } }]} />
    </>;
    const html = renderToString(ui);
    expect(['seg', 'tab', 'bar', 'row', 'tree'].map((k) => html.includes(`data-case="${k}"`))).toEqual([true, true, true, true, true]);
    const box = document.createElement('div'); box.innerHTML = html; document.body.append(box);
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});
    const errors: unknown[] = [];
    const root = await act(async () => hydrateRoot(box, ui, { onRecoverableError: (e) => errors.push(e) }));
    try {
      expect([said.mock.calls.length, errors.length, ['seg', 'tab', 'bar', 'row', 'tree'].map((k) => box.querySelectorAll(`[data-case="${k}"]`).length)]).toEqual([0, 0, [1, 1, 1, 1, 1]]);
    } finally { said.mockRestore(); act(() => root.unmount()); box.remove(); }
  });
  it('an item given new attributes (a new object, as these components take a change) has them; old ones go', async () => {
    const tree = (k: string): TreeItem[] => [{ id: 'p', label: 'P', children: [{ id: 'c', label: 'C', dataAttributes: { [`data-${k}`]: '1' } }] }];
    const { rerender } = render(<TreeView aria-label="t" items={tree('one')} defaultExpanded={['p']} />);
    const c = () => screen.getByRole('treeitem', { name: 'C' });
    expect(c().hasAttribute('data-one')).toBe(true);
    rerender(<TreeView aria-label="t" items={tree('two')} defaultExpanded={['p']} />);
    expect([c().hasAttribute('data-one'), c().hasAttribute('data-two')]).toEqual([false, true]);
    cleanup();
    const opts = (k: string): SelectOption[] => [{ value: 'a', label: 'Apple', dataAttributes: { 'data-case': k } }];
    const s = render(<Select label="Fruit" options={opts('one')} />);
    const cb = screen.getByRole('combobox');
    cb.focus(); fireEvent.keyDown(cb, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    s.rerender(<Select label="Fruit" options={opts('two')} />);
    expect(screen.getByRole('option', { name: 'Apple' }).getAttribute('data-case')).toBe('two');
  });
});

/* the types (checked by tsc only): an app's own item interfaces stay assignable (an index signature on the item itself
   would refuse them), the field takes only data attribute names with plain values */
interface AppSegment { value: 'a' | 'b'; label: string }
interface AppTree { id: string; label: string; children?: AppTree[] }
interface AppTab { value: string; label: string; route: string }
const appTab: AppTab = { value: 'a', label: 'A', route: '/' }, asTab: TabProps = appTab;
void (() => <TabBar><Tab {...asTab} /><Tab {...appTab} dataAttributes={{ 'data-case': 'a' }} /></TabBar>);
const appSegs: AppSegment[] = [{ value: 'a', label: 'A' }], appTree: AppTree[] = [{ id: 'i', label: 'I' }];
void (() => <><SegmentedControl aria-label="v" options={appSegs} /><TreeView aria-label="t" items={appTree} /></>);
const typed: [SegmentOption<'a'>, ChipOption, TabItem, SelectOption, KeyValueItem] = [
  { value: 'a', label: 'A', dataAttributes: { 'data-case': 'a', 'data-n': 1, 'data-b': false, 'data-u': undefined } },
  { value: 'c', label: 'C' }, { value: 't', label: 'T' }, { value: 's', label: 'S' }, { label: 'K' },
];
void typed;
// @ts-expect-error not a data attribute
void ({ value: 'a', label: 'A', dataAttributes: { role: 'button' } } satisfies SegmentOption<'a'>);
// @ts-expect-error not a plain value
void ({ value: 'a', label: 'A', dataAttributes: { 'data-case': {} } } satisfies SegmentOption<'a'>);
// @ts-expect-error not a data attribute
void ({ value: 'a', label: 'A', dataAttributes: { role: 'button' } } satisfies TabProps);
// @ts-expect-error not a plain value
void ({ value: 'a', label: 'A', dataAttributes: { 'data-case': {} } } satisfies TabProps);
