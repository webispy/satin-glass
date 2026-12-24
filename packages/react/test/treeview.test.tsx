/* TreeView (#28): the ARIA tree's markup, the keyboard (arrows, Home/End, right to left, type-ahead), one outcome per
   gesture, focus recovery, and loading children on demand. Layout, motion and contrast are measured in the browser. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import * as React from 'react';
import { StrictMode, Suspense, createElement, startTransition, useLayoutEffect, useState, type ReactNode } from 'react';
import { renderToString } from 'react-dom/server';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { ThemeProvider, TreeView, createTheme, type TreeItem, type TreeViewProps } from '../src';

/* counts the single mode's checks drawn: one per row rendered, so a row that should keep its memo shows up */
const drawn = vi.hoisted(() => ({ checks: 0 }));
vi.mock('../src/icons', async (actual) => {
  const m = await actual<typeof import('../src/icons')>();
  const { createElement: h } = await import('react');
  return { ...m, CheckIcon: (p: Record<string, unknown>) => { drawn.checks++; return h(m.CheckIcon, p); } };
});

afterEach(cleanup);

const files: TreeItem[] = [
  { id: 'src', label: 'src', children: [
    { id: 'app', label: 'app.tsx' },
    { id: 'lib', label: 'lib', children: [{ id: 'util', label: 'util.ts' }, { id: 'zip', label: 'zip.ts' }] },
    { id: 'main', label: 'main.tsx' },
  ] },
  { id: 'readme', label: 'README.md', trailing: '2 KB' },
  { id: 'pkg', label: 'package.json' },
];

const tree = (c: HTMLElement) => c.querySelector<HTMLElement>('[role="tree"]')!;
const items = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[role="treeitem"]')];
const row = (c: HTMLElement, name: string) => items(c).find((li) => li.querySelector(':scope > .sg-tree__row > .sg-tree__label')?.textContent === name)!;
const names = (c: HTMLElement) => items(c).map((li) => li.querySelector(':scope > .sg-tree__row > .sg-tree__label')?.textContent);
const focused = () => (document.activeElement as HTMLElement).querySelector(':scope > .sg-tree__row > .sg-tree__label')?.textContent;
const key = (k: string, init: Partial<KeyboardEventInit> = {}) => { act(() => { fireEvent.keyDown(document.activeElement!, { key: k, ...init }); }); };
const press = (el: HTMLElement, init: Partial<MouseEventInit> = {}) => { act(() => { fireEvent.click(el.querySelector(':scope > .sg-tree__row > .sg-tree__label')!, init); }); };
const chevron = (el: HTMLElement) => { act(() => { fireEvent.click(el.querySelector(':scope > .sg-tree__row > .sg-tree__toggle')!); }); };
const focus = (el: HTMLElement) => { act(() => { el.focus(); }); };

describe('markup', () => {
  it('nests rows as APG: tree, treeitems, a group only inside an open branch', () => {
    const { container } = render(<TreeView label="Files" items={files} defaultExpanded={['src']} />);
    const t = tree(container);
    expect(t.tagName).toBe('UL');
    expect(t.getAttribute('aria-label')).toBe('Files');
    expect(names(container)).toEqual(['src', 'app.tsx', 'lib', 'main.tsx', 'README.md', 'package.json']);
    const src = row(container, 'src'), lib = row(container, 'lib');
    expect(src.querySelector(':scope > ul[role="group"]')).not.toBeNull();
    expect(lib.querySelector(':scope > ul[role="group"]')).toBeNull();   /* closed: not rendered */
    expect([src.getAttribute('aria-level'), src.getAttribute('aria-setsize'), src.getAttribute('aria-posinset')]).toEqual(['1', '3', '1']);
    expect([lib.getAttribute('aria-level'), lib.getAttribute('aria-setsize'), lib.getAttribute('aria-posinset')]).toEqual(['2', '3', '2']);
    expect(src.getAttribute('aria-expanded')).toBe('true');
    expect(lib.getAttribute('aria-expanded')).toBe('false');
    expect(row(container, 'app.tsx').hasAttribute('aria-expanded')).toBe(false);
  });

  it('names a row by its label, describes it by its trailing, and hides its icon', () => {
    const its: TreeItem[] = [
      { id: 'a', label: 'Alpha', trailing: '12 KB', icon: <svg /> },
      { id: 'b', label: <b>Beta</b>, textValue: 'Beta' },
    ];
    const { container } = render(<TreeView label="T" items={its} />);
    const [a, b] = items(container);
    const lab = document.getElementById(a.getAttribute('aria-labelledby')!)!;
    expect(lab.textContent).toBe('Alpha');
    expect(document.getElementById(a.getAttribute('aria-describedby')!)!.textContent).toBe('12 KB');
    expect(a.querySelector('.sg-tree__icon')!.getAttribute('aria-hidden')).toBe('true');
    expect(b.getAttribute('aria-label')).toBe('Beta');
    expect(b.hasAttribute('aria-describedby')).toBe(false);
  });

  it('lets aria-labelledby win over label', () => {
    const { container } = render(<><h2 id="h">Workspace</h2><TreeView label="Files" aria-labelledby="h" items={files} /></>);
    expect(tree(container).getAttribute('aria-labelledby')).toBe('h');
    expect(tree(container).hasAttribute('aria-label')).toBe(false);
  });

  it('exposes no selection state without selectable, nor on rows with selectable: false', () => {
    const its: TreeItem[] = [{ id: 'f', label: 'Folder', selectable: false, children: [{ id: 'x', label: 'x' }] }, { id: 'y', label: 'y' }, { id: 'z', label: 'z', disabled: true }];
    let r = render(<TreeView label="T" items={its} />);
    expect(items(r.container).some((li) => li.hasAttribute('aria-selected'))).toBe(false);
    expect(tree(r.container).hasAttribute('aria-multiselectable')).toBe(false);
    cleanup();
    r = render(<TreeView label="T" items={its} selectable="multiple" defaultSelected={['y']} />);
    const [f, y, z] = items(r.container);
    expect(f.hasAttribute('aria-selected')).toBe(false);
    expect(y.getAttribute('aria-selected')).toBe('true');
    expect(z.getAttribute('aria-selected')).toBe('false');
    expect(z.getAttribute('aria-disabled')).toBe('true');
    expect(tree(r.container).getAttribute('aria-multiselectable')).toBe('true');
    /* the box is drawn, not focusable; a branch that cannot be picked keeps no room for
       one (#609 R-235), a leaf keeps it without a box */
    expect(y.querySelector('.sg-check__box')!.getAttribute('aria-hidden')).toBe('true');
    expect(f.querySelector(':scope > .sg-tree__row > .sg-tree__box')).toBeNull();
    const leaf = render(<TreeView label="L" selectable="multiple" items={[{ id: 'n', label: 'n', selectable: false }]} />).container.querySelector('.sg-tree__box')!;
    expect(leaf.classList.contains('sg-check__box')).toBe(false);
    expect(r.container.querySelectorAll('input, button').length).toBe(0);
  });

  it('keeps the first id with single, and counts a repeated id once', () => {
    const { container } = render(<TreeView label="T" items={files} selectable="single" selected={['pkg', 'readme']} />);
    expect(items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.id.endsWith('pkg'))).toEqual([true]);
    cleanup();
    const onSelectedChange = vi.fn();
    const r = render(<TreeView label="T" items={files} selectable="multiple" selected={['pkg', 'pkg', 'readme']} onSelectedChange={onSelectedChange} />);
    expect(items(r.container).filter((li) => li.getAttribute('aria-selected') === 'true').length).toBe(2);
    expect(onSelectedChange).not.toHaveBeenCalled();   /* a prop alone never calls back */
  });

  it('treats children: [] as a leaf: no aria-expanded, no chevron', () => {
    const { container } = render(<TreeView label="T" items={[{ id: 'e', label: 'Empty', children: [], hasChildren: true }]} />);
    const [e] = items(container);
    expect(e.hasAttribute('aria-expanded')).toBe(false);
    expect(e.querySelector('.sg-tree__chevron')).toBeNull();
    expect(e.querySelector('.sg-tree__toggle')).not.toBeNull();   /* its room is kept */
  });

  it('shows the empty words in place of the tree', () => {
    let r = render(<TreeView label="T" items={[]} />);
    expect(tree(r.container)).toBeNull();
    expect(r.container.querySelector('.sg-tree__empty')!.textContent).toBe('No items');
    cleanup();
    r = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><TreeView label="T" items={[]} /></ThemeProvider>);
    expect(r.container.querySelector('.sg-tree__empty')!.textContent).toBe('항목 없음');
    cleanup();
    r = render(<TreeView label="T" items={[]} labels={{ empty: 'Nothing here' }} />);
    expect(r.container.querySelector('.sg-tree__empty')!.textContent).toBe('Nothing here');
    cleanup();
    r = render(<TreeView label="T" items={[]} empty={<em>None yet</em>} />);
    expect(r.container.querySelector('.sg-tree__empty em')!.textContent).toBe('None yet');
  });

  it('marks built-in words with their language inside a page of another', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'ja-JP' })}><TreeView label="T" items={[]} /></ThemeProvider>);
    expect(container.querySelector('.sg-tree__empty')!.getAttribute('lang')).toBe('en-US');
  });
  it('gives rows, labels, descriptions and retry rows ids that never meet ("file" and "file-l")', () => {
    const its: TreeItem[] = [{ id: 'file', label: 'One', trailing: '1 KB' }, { id: 'file-l', label: 'Two', trailing: '2 KB' }, { id: 'file-t', label: 'Three' }];
    const { container } = render(<TreeView label="T" items={its} />);
    const ids = [...container.querySelectorAll('[id]')].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [li, name, size] of [[items(container)[0], 'One', '1 KB'], [items(container)[1], 'Two', '2 KB']] as const) {
      expect(document.getElementById(li.getAttribute('aria-labelledby')!)!.textContent).toBe(name);
      expect(document.getElementById(li.getAttribute('aria-describedby')!)!.textContent).toBe(size);
    }
  });

  it('never shows a disabled row as selected: aria-selected false, and not the entry stop', () => {
    const its: TreeItem[] = [{ id: 'a', label: 'Alpha' }, { id: 'd', label: 'Locked', disabled: true }, { id: 'b', label: 'Beta' }];
    for (const mode of ['single', 'multiple'] as const) {
      const { container } = render(<TreeView label="T" items={its} selectable={mode} defaultSelected={['d']} />);
      expect(row(container, 'Locked').getAttribute('aria-selected')).toBe('false');
      expect(items(container).filter((li) => li.tabIndex === 0)).toEqual([row(container, 'Alpha')]);
      cleanup();
      const r = render(<TreeView label="T" items={its} selectable={mode} defaultSelected={mode === 'single' ? ['d'] : ['d', 'b']} />);
      expect(items(r.container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent)).toEqual(mode === 'single' ? [] : ['Beta']);
      expect(items(r.container).filter((li) => li.tabIndex === 0)).toEqual([row(r.container, mode === 'single' ? 'Alpha' : 'Beta')]);
      cleanup();
    }
  });

});

describe('the Tab stop', () => {
  it('is one row: the first selected row shown, else the first row', () => {
    let r = render(<TreeView label="T" items={files} />);
    expect(items(r.container).filter((li) => li.tabIndex === 0).map((li) => li.textContent)).toEqual(['src']);
    cleanup();
    r = render(<TreeView label="T" items={files} selectable="single" defaultSelected={['pkg']} />);
    expect(items(r.container).filter((li) => li.tabIndex === 0)).toEqual([row(r.container, 'package.json')]);
  });

  it('is the focused row while the focus is inside, and the last focused one after it leaves', () => {
    const { container } = render(<><TreeView label="T" items={files} /><button>after</button></>);
    focus(row(container, 'src'));
    key('ArrowDown');
    expect(focused()).toBe('README.md');
    expect(items(container).filter((li) => li.tabIndex === 0)).toEqual([row(container, 'README.md')]);
    act(() => { container.querySelector('button')!.focus(); });
    return Promise.resolve().then(() => {
      expect(items(container).filter((li) => li.tabIndex === 0)).toEqual([row(container, 'README.md')]);
    });
  });
});

describe('keyboard', () => {
  it('moves with ↑ and ↓ without wrapping, and to the ends with Home and End', () => {
    const { container } = render(<TreeView label="T" items={files} defaultExpanded={['src']} />);
    focus(row(container, 'src'));
    key('ArrowUp'); expect(focused()).toBe('src');
    key('ArrowDown'); expect(focused()).toBe('app.tsx');
    key('End'); expect(focused()).toBe('package.json');
    key('ArrowDown'); expect(focused()).toBe('package.json');
    key('Home'); expect(focused()).toBe('src');
  });

  it('→ opens a closed branch, then moves to its first child; on a leaf it does nothing', () => {
    const onExpandedChange = vi.fn();
    const { container } = render(<TreeView label="T" items={files} onExpandedChange={onExpandedChange} />);
    focus(row(container, 'src'));
    key('ArrowRight');
    expect(onExpandedChange).toHaveBeenLastCalledWith(['src']);
    expect(focused()).toBe('src');
    key('ArrowRight'); expect(focused()).toBe('app.tsx');
    key('ArrowRight'); expect(focused()).toBe('app.tsx');
  });

  it('← closes an open branch, else moves to the parent', () => {
    const { container } = render(<TreeView label="T" items={files} defaultExpanded={['src', 'lib']} />);
    focus(row(container, 'util.ts'));
    key('ArrowLeft'); expect(focused()).toBe('lib');
    key('ArrowLeft'); expect(row(container, 'lib').getAttribute('aria-expanded')).toBe('false');
    expect(focused()).toBe('lib');
    key('ArrowLeft'); expect(focused()).toBe('src');
    key('ArrowLeft'); expect(row(container, 'src').getAttribute('aria-expanded')).toBe('false');
    key('ArrowLeft'); expect(focused()).toBe('src');
  });

  it('swaps → and ← right to left', () => {
    const real = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element, p?: string | null) => {
      const s = real(el, p);
      return el.closest('[dir="rtl"]') ? new Proxy(s, { get: (t, k) => (k === 'direction' ? 'rtl' : Reflect.get(t, k)) }) : s;
    });
    try {
      const { container } = render(<div dir="rtl"><TreeView label="T" items={files} /></div>);
      focus(row(container, 'src'));
      key('ArrowRight'); expect(row(container, 'src').getAttribute('aria-expanded')).toBe('false');
      key('ArrowLeft'); expect(row(container, 'src').getAttribute('aria-expanded')).toBe('true');
      key('ArrowLeft'); expect(focused()).toBe('app.tsx');
      key('ArrowRight'); expect(focused()).toBe('src');
    } finally { spy.mockRestore(); }
  });

  describe('type-ahead', () => {
    it('finds the next row by its first letters, cycles on a repeated letter, and starts again from the last key', () => {
      vi.useFakeTimers({ toFake: ['performance'] });
      try {
        const { container } = render(<TreeView label="T" items={files} defaultExpanded={['src']} />);
        focus(row(container, 'src'));
        key('m'); expect(focused()).toBe('main.tsx');
        vi.advanceTimersByTime(700);
        key('a'); expect(focused()).toBe('app.tsx');   /* wraps round from main.tsx */
        vi.advanceTimersByTime(700);
        key('p'); expect(focused()).toBe('package.json');
        vi.advanceTimersByTime(100);
        key('a'); expect(focused()).toBe('package.json');   /* "pa" stays on it */
        vi.advanceTimersByTime(700);
        key('L'); expect(focused()).toBe('lib');   /* case-folded */
        vi.advanceTimersByTime(100);
        key('q'); expect(focused()).toBe('lib');   /* "lq" fails; "q" finds nothing either */
        vi.advanceTimersByTime(100);
        key('r'); expect(focused()).toBe('README.md');   /* "lqr" fails: starts again from "r" */
        vi.advanceTimersByTime(700);
        key('s'); expect(focused()).toBe('src');
        vi.advanceTimersByTime(100);
        key('s'); expect(focused()).toBe('src');   /* "ss": the next row starting with s, none but src */
      } finally { vi.useRealTimers(); }
    });

    it('takes a Hangul initial consonant, and Space inside a search', () => {
      vi.useFakeTimers({ toFake: ['performance'] });
      try {
        const ko: TreeItem[] = [{ id: '1', label: '문서' }, { id: '2', label: '자료 모음' }, { id: '3', label: '자료실' }, { id: '4', label: 'new york' }, { id: '5', label: 'new' }];
        const onSelectedChange = vi.fn();
        const { container } = render(<TreeView label="T" items={ko} selectable="multiple" onSelectedChange={onSelectedChange} />);
        focus(items(container)[0]);
        key('ㅈ'); expect(focused()).toBe('자료 모음');
        vi.advanceTimersByTime(700);
        key('n'); key('e'); key('w'); key(' '); key('y');
        expect(focused()).toBe('new york');
        expect(onSelectedChange).not.toHaveBeenCalled();   /* the Space was part of the search */
        vi.advanceTimersByTime(700);
        key(' '); expect(onSelectedChange).toHaveBeenCalledTimes(1);   /* no search: Space toggles */
      } finally { vi.useRealTimers(); }
    });

    it('ignores keys with Ctrl, Alt or Meta, and keys during IME composition', () => {
      const { container } = render(<TreeView label="T" items={files} />);
      focus(row(container, 'src'));
      key('r', { ctrlKey: true }); key('r', { altKey: true }); key('r', { metaKey: true });
      key('r', { isComposing: true } as KeyboardEventInit); key('r', { keyCode: 229 });
      expect(focused()).toBe('src');
      key('r'); expect(focused()).toBe('README.md');
    });
  });
});

describe('gestures: one outcome each', () => {
  const setup = (props: Partial<TreeViewProps> = {}) => {
    const onItemActivate = vi.fn(), onSelectedChange = vi.fn(), onExpandedChange = vi.fn();
    const r = render(<TreeView label="T" items={files} onItemActivate={onItemActivate} onSelectedChange={onSelectedChange} onExpandedChange={onExpandedChange} {...props} />);
    return { ...r, onItemActivate, onSelectedChange, onExpandedChange };
  };

  it('no selectable: a press or Enter toggles a branch, then activates; Space toggles only', () => {
    const s = setup();
    press(row(s.container, 'src'));
    expect(s.onExpandedChange).toHaveBeenLastCalledWith(['src']);
    expect(s.onItemActivate).toHaveBeenLastCalledWith(files[0]);
    expect(s.onExpandedChange.mock.invocationCallOrder[0]).toBeLessThan(s.onItemActivate.mock.invocationCallOrder[0]);
    key('Enter');
    expect(s.onExpandedChange).toHaveBeenLastCalledWith([]);
    expect(s.onItemActivate).toHaveBeenCalledTimes(2);
    key(' ');
    expect(s.onExpandedChange).toHaveBeenLastCalledWith(['src']);
    expect(s.onItemActivate).toHaveBeenCalledTimes(2);
    press(row(s.container, 'README.md'));
    expect(s.onItemActivate).toHaveBeenLastCalledWith(files[1]);
    expect(s.onSelectedChange).not.toHaveBeenCalled();
  });

  it('single: a press or Enter selects, then activates; Space selects only', () => {
    const s = setup({ selectable: 'single' });
    press(row(s.container, 'README.md'));
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['readme']);
    expect(s.onItemActivate).toHaveBeenLastCalledWith(files[1]);
    expect(s.onSelectedChange.mock.invocationCallOrder[0]).toBeLessThan(s.onItemActivate.mock.invocationCallOrder[0]);
    key('ArrowDown'); key('Enter');
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['pkg']);
    expect(s.onItemActivate).toHaveBeenCalledTimes(2);
    key('ArrowUp'); key(' ');
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['readme']);
    expect(s.onItemActivate).toHaveBeenCalledTimes(2);
    /* a branch that can be selected selects; it does not open */
    press(row(s.container, 'src'));
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['src']);
    expect(s.onExpandedChange).not.toHaveBeenCalled();
    expect(row(s.container, 'src').querySelector('.sg-tree__check')).not.toBeNull();
  });

  it('multiple: a press and Space toggle the row; Enter activates', () => {
    const s = setup({ selectable: 'multiple' });
    press(row(s.container, 'README.md'));
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['readme']);
    expect(s.onItemActivate).not.toHaveBeenCalled();
    press(row(s.container, 'README.md'));
    expect(s.onSelectedChange).toHaveBeenLastCalledWith([]);
    key(' ');
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['readme']);
    key('Enter');
    expect(s.onItemActivate).toHaveBeenLastCalledWith(files[1]);
    expect(s.onSelectedChange).toHaveBeenCalledTimes(3);
  });

  it('a press on the chevron toggles only, in every mode', () => {
    for (const mode of [undefined, 'single', 'multiple'] as const) {
      const s = setup({ selectable: mode });
      chevron(row(s.container, 'src'));
      expect(s.onExpandedChange).toHaveBeenLastCalledWith(['src']);
      expect(s.onItemActivate).not.toHaveBeenCalled();
      expect(s.onSelectedChange).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it('multiple: Shift + press and Shift + ↑/↓ select a range from the anchor, the range replaced as the target moves', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ id: x, label: x }));
    const Box = () => { const [sel, setSel] = useState<string[]>(['e']); return <TreeView label="T" items={its} selectable="multiple" selected={sel} onSelectedChange={setSel} />; };
    const { container } = render(<Box />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    press(row(container, 'b'));             /* anchor b; selection {e, b} */
    expect(sel()).toEqual(['b', 'e']);
    press(row(container, 'd'), { shiftKey: true });
    expect(sel()).toEqual(['b', 'c', 'd', 'e']);
    press(row(container, 'c'), { shiftKey: true });   /* the range shrinks; e stays from the anchor's moment */
    expect(sel()).toEqual(['b', 'c', 'e']);
    press(row(container, 'a'), { shiftKey: true });
    expect(sel()).toEqual(['a', 'b', 'e']);
    key('ArrowDown', { shiftKey: true }); key('ArrowDown', { shiftKey: true });
    expect(focused()).toBe('c');
    expect(sel()).toEqual(['b', 'c', 'e']);
  });

  it('multiple: Shift + press with no anchor yet takes the focused row as the anchor', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd'].map((x) => ({ id: x, label: x }));
    const { container } = render(<TreeView label="T" items={its} selectable="multiple" />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    focus(row(container, 'b'));
    press(row(container, 'd'), { shiftKey: true });
    expect(sel()).toEqual(['b', 'c', 'd']);
  });

  it('multiple: Ctrl/Cmd + press toggles and moves the anchor', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd'].map((x) => ({ id: x, label: x }));
    const Box = () => { const [sel, setSel] = useState<string[]>([]); return <TreeView label="T" items={its} selectable="multiple" selected={sel} onSelectedChange={setSel} />; };
    const { container } = render(<Box />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    press(row(container, 'a'));
    press(row(container, 'c'), { ctrlKey: true });
    expect(sel()).toEqual(['a', 'c']);
    press(row(container, 'd'), { shiftKey: true });   /* from c, the new anchor */
    expect(sel()).toEqual(['a', 'c', 'd']);
  });

  it('multiple: after Ctrl/Cmd + A, Shift + ↓ keeps every row and extends from the focused row', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd'].map((x) => ({ id: x, label: x }));
    const Box = () => { const [sel, setSel] = useState<string[]>([]); return <TreeView label="T" items={its} selectable="multiple" selected={sel} onSelectedChange={setSel} />; };
    const { container } = render(<Box />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    focus(row(container, 'a'));
    key(' ');                                /* anchor a; selection {a} */
    key('a', { ctrlKey: true });
    expect(sel()).toEqual(['a', 'b', 'c', 'd']);
    key('ArrowDown', { shiftKey: true });
    expect(focused()).toBe('b');
    expect(sel()).toEqual(['a', 'b', 'c', 'd']);
  });

  it('multiple: after the app clears the selection, Shift + ↓ starts from the focused row and brings no old id back', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd'].map((x) => ({ id: x, label: x }));
    let clear!: () => void;
    const Box = () => { const [sel, setSel] = useState<string[]>([]); clear = () => setSel([]); return <TreeView label="T" items={its} selectable="multiple" selected={sel} onSelectedChange={setSel} />; };
    const { container } = render(<Box />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    focus(row(container, 'a'));
    key(' ');
    key('ArrowDown'); key('ArrowDown');
    key(' ');                                /* anchor c; selection {a, c} */
    expect(sel()).toEqual(['a', 'c']);
    act(() => clear());
    key('ArrowDown', { shiftKey: true });
    expect(sel()).toEqual(['c', 'd']);
  });

  it('multiple: the app clearing then restoring the same ids ends the anchor; the next range starts at the focused row', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd', 'e'].map((x) => ({ id: x, label: x }));
    let put!: (ids: string[]) => void;
    const Box = () => { const [sel, setSel] = useState<string[]>([]); put = setSel; return <TreeView label="T" items={its} selectable="multiple" selected={sel} onSelectedChange={setSel} />; };
    const { container } = render(<Box />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    focus(row(container, 'a'));
    key(' ');
    key('ArrowDown', { shiftKey: true });    /* a–b, anchored at a */
    expect(sel()).toEqual(['a', 'b']);
    act(() => put([]));
    act(() => put(['a', 'b']));              /* the app's undo: the same ids, another commit */
    key('ArrowDown'); key('ArrowDown');      /* the focus on d */
    key('ArrowDown', { shiftKey: true });
    expect(sel()).toEqual(['a', 'b', 'd', 'e']);
  });

  it('an item whose id is the empty string is still the Tab stop the selection gives', () => {
    const its: TreeItem[] = [{ id: 'a', label: 'a' }, { id: '', label: 'blank' }];
    const { container } = render(<TreeView label="T" items={its} selectable="single" selected={['']} onSelectedChange={() => {}} />);
    expect(row(container, 'blank').tabIndex).toBe(0);
    expect(row(container, 'a').tabIndex).toBe(-1);
  });

  it('multiple: the first Shift + press ranges from the row focused before the press moved the focus', () => {
    const its: TreeItem[] = ['a', 'b', 'c', 'd'].map((x) => ({ id: x, label: x }));
    const { container } = render(<TreeView label="T" items={its} selectable="multiple" />);
    const sel = () => items(container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.textContent);
    focus(row(container, 'a'));
    key('ArrowDown');                        /* the keyboard's focus on b */
    const d = row(container, 'd'), lab = d.querySelector<HTMLElement>(':scope > .sg-tree__row > .sg-tree__label')!;
    /* as a browser orders them: pointerdown, the focus moving, then the click */
    act(() => { fireEvent.pointerDown(lab, { shiftKey: true }); d.focus(); fireEvent.click(lab, { shiftKey: true }); });
    expect(sel()).toEqual(['b', 'c', 'd']);
  });

  it('multiple: Ctrl/Cmd + A selects every visible, enabled, eligible row and keeps the others', () => {
    const its: TreeItem[] = [
      { id: 'f', label: 'f', selectable: false, children: [{ id: 'hidden', label: 'hidden' }] },
      { id: 'a', label: 'a' }, { id: 'x', label: 'x', disabled: true }, { id: 'b', label: 'b' },
    ];
    const s = setup({ selectable: 'multiple', items: its, defaultSelected: ['elsewhere'] });
    focus(row(s.container, 'a'));
    key('a', { metaKey: true });
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['elsewhere', 'a', 'b']);
  });

  it('selectable: false in a tree that selects: a branch only opens and closes, a leaf activates on a press or Enter', () => {
    const its: TreeItem[] = [{ id: 'f', label: 'Folder', selectable: false, children: [{ id: 'x', label: 'x' }] }, { id: 'n', label: 'Note', selectable: false }];
    for (const mode of ['single', 'multiple'] as const) {
      const s = setup({ selectable: mode, items: its });
      press(row(s.container, 'Folder'));
      expect(s.onExpandedChange).toHaveBeenLastCalledWith(['f']);
      key('Enter');
      expect(s.onExpandedChange).toHaveBeenLastCalledWith([]);
      key(' ');
      expect(s.onExpandedChange).toHaveBeenLastCalledWith(['f']);
      expect(s.onItemActivate).not.toHaveBeenCalled();
      press(row(s.container, 'Note'));
      expect(s.onItemActivate).toHaveBeenCalledTimes(1);
      expect(s.onItemActivate).toHaveBeenLastCalledWith(its[1]);
      key('Enter');
      expect(s.onItemActivate).toHaveBeenCalledTimes(2);
      key(' ');
      expect(s.onItemActivate).toHaveBeenCalledTimes(2);
      expect(s.onSelectedChange).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it('selectable: false in a tree without selectable changes nothing: a press opens a branch, then activates it', () => {
    const its: TreeItem[] = [{ id: 'f', label: 'Folder', selectable: false, children: [{ id: 'x', label: 'x' }] }];
    const s = setup({ items: its });
    press(row(s.container, 'Folder'));
    expect(s.onExpandedChange).toHaveBeenLastCalledWith(['f']);
    expect(s.onItemActivate).toHaveBeenLastCalledWith(its[0]);
  });

  it('a disabled row does nothing but open as a branch', () => {
    const its: TreeItem[] = [{ id: 'd', label: 'Locked', disabled: true, children: [{ id: 'x', label: 'x' }] }, { id: 'l', label: 'Leaf', disabled: true }];
    for (const mode of [undefined, 'single', 'multiple'] as const) {
      const s = setup({ selectable: mode, items: its });
      press(row(s.container, 'Locked'));
      expect(s.onExpandedChange).toHaveBeenLastCalledWith(['d']);
      press(row(s.container, 'Leaf'));
      key('Enter'); key(' ');
      expect(s.onItemActivate).not.toHaveBeenCalled();
      expect(s.onSelectedChange).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it('disabled is inherited: the rows below a disabled branch are disabled too; the branches still open and close', () => {
    const its: TreeItem[] = [{ id: 'd', label: 'Locked', disabled: true, children: [
      { id: 'sub', label: 'Sub', children: [{ id: 'deep', label: 'Deep' }] }, { id: 'leaf', label: 'Leaf' },
    ] }, { id: 'free', label: 'Free' }];
    for (const mode of [undefined, 'single', 'multiple'] as const) {
      const s = setup({ selectable: mode, items: its, defaultExpanded: ['d'], defaultSelected: ['leaf', 'deep'] });
      for (const n of ['Sub', 'Leaf']) expect(row(s.container, n).getAttribute('aria-disabled')).toBe('true');
      expect(row(s.container, 'Free').hasAttribute('aria-disabled')).toBe(false);
      if (mode) expect(row(s.container, 'Leaf').getAttribute('aria-selected')).toBe('false');
      press(row(s.container, 'Sub'));
      expect(s.onExpandedChange).toHaveBeenLastCalledWith(['d', 'sub']);
      expect(row(s.container, 'Deep').getAttribute('aria-disabled')).toBe('true');
      if (mode) expect(row(s.container, 'Deep').getAttribute('aria-selected')).toBe('false');
      press(row(s.container, 'Leaf'));
      key('Enter'); key(' ');
      if (mode === 'multiple') { key('a', { ctrlKey: true }); expect(s.onSelectedChange).toHaveBeenLastCalledWith(['leaf', 'deep', 'free']); }
      else expect(s.onSelectedChange).not.toHaveBeenCalled();
      expect(s.onItemActivate).not.toHaveBeenCalled();
      /* a row below a disabled one is not the Tab stop the selection gives */
      expect(row(s.container, 'Leaf').tabIndex).toBe(0);   /* it has the focus */
      cleanup();
    }
  });

  it('closing a branch keeps the selection inside it', () => {
    const s = setup({ selectable: 'multiple', defaultExpanded: ['src'] });
    press(row(s.container, 'app.tsx'));
    expect(s.onSelectedChange).toHaveBeenLastCalledWith(['app']);
    chevron(row(s.container, 'src'));
    expect(s.onSelectedChange).toHaveBeenCalledTimes(1);
  });
});

describe('focus recovery', () => {
  it('closing a branch that holds the focus moves it to that branch', () => {
    const { container } = render(<TreeView label="T" items={files} defaultExpanded={['src', 'lib']} />);
    focus(row(container, 'util.ts'));
    chevron(row(container, 'src'));   /* a press focuses the row pressed: here, src itself */
    expect(focused()).toBe('src');
    cleanup();
    /* closed by the app while a child has the focus */
    const Box = ({ open }: { open: string[] }) => <TreeView label="T" items={files} expanded={open} />;
    const r = render(<Box open={['src', 'lib']} />);
    focus(row(r.container, 'zip.ts'));
    r.rerender(<Box open={['lib']} />);
    expect(focused()).toBe('src');
  });

  it('removing the focused item moves the focus to the previous row, else the next, else the empty region', () => {
    const r = render(<TreeView label="T" items={files} />);
    focus(row(r.container, 'README.md'));
    r.rerender(<TreeView label="T" items={[files[0], files[2]]} />);
    expect(focused()).toBe('src');
    r.rerender(<TreeView label="T" items={[files[2]]} />);
    expect(focused()).toBe('package.json');
    r.rerender(<TreeView label="T" items={[]} />);
    expect(document.activeElement).toBe(r.container.querySelector('.sg-tree__empty'));
  });

  it('moves nothing when the focus is elsewhere on the page', () => {
    const r = render(<><TreeView label="T" items={files} /><button>out</button></>);
    focus(row(r.container, 'README.md'));
    const out = r.container.querySelector('button')!;
    act(() => { out.focus(); });
    return Promise.resolve().then(() => {
      r.rerender(<><TreeView label="T" items={[files[0]]} /><button>out</button></>);
      expect(document.activeElement).toBe(out);
    });
  });
});

describe('loading on demand', () => {
  const lazy = (children?: TreeItem[]): TreeItem[] => [{ id: 'remote', label: 'remote', hasChildren: true, children }, { id: 'local', label: 'local' }];
  const defer = () => { let resolve!: () => void, reject!: (e: unknown) => void; const p = new Promise<void>((a, b) => { resolve = a; reject = b; }); return { p, resolve, reject }; };

  it('loads once on opening, shows one loading line with the branch busy, and ends when items has the children', async () => {
    const d = defer();
    const onLoadChildren = vi.fn(() => d.p);
    const r = render(<TreeView label="T" items={lazy()} onLoadChildren={onLoadChildren} />);
    const remote = row(r.container, 'remote');
    focus(remote);
    key('ArrowRight');
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
    expect(onLoadChildren).toHaveBeenCalledWith(lazy()[0]);
    expect(remote.getAttribute('aria-busy')).toBe('true');
    expect(remote.getAttribute('aria-expanded')).toBe('true');
    const line = remote.querySelector('.sg-tree__loading')!;
    expect(line.textContent).toBe('Loading…');
    expect(line.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement).toBe(remote);
    expect(r.container.querySelector('[role="status"]')!.textContent).toBe('Loading remote');
    /* closing and reopening while pending does not call again */
    key('ArrowLeft'); key('ArrowRight');
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
    await act(async () => { d.resolve(); await d.p; });
    expect(row(r.container, 'remote').querySelector('.sg-tree__loading')).not.toBeNull();   /* items is authoritative */
    r.rerender(<TreeView label="T" items={lazy([{ id: 'c1', label: 'child' }])} onLoadChildren={onLoadChildren} />);
    expect(row(r.container, 'remote').hasAttribute('aria-busy')).toBe(false);
    expect(names(r.container)).toEqual(['remote', 'child', 'local']);
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
  });

  it('warns once when the promise fulfils but the item still has no children', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const r = render(<TreeView label="T" items={lazy()} defaultExpanded={['remote']} onLoadChildren={() => Promise.resolve()} />);
      await act(async () => { await Promise.resolve(); });
      r.rerender(<TreeView label="T" items={lazy()} defaultExpanded={['remote']} onLoadChildren={() => Promise.resolve()} />);
      expect(warn.mock.calls.filter((c) => String(c[0]).includes('still has no children')).length).toBe(1);
    } finally { warn.mockRestore(); }
  });

  it('runs once under Strict Mode, from defaultExpanded only after mount', async () => {
    const onLoadChildren = vi.fn(() => new Promise<void>(() => {}));
    const html = renderToString(<TreeView label="T" items={lazy()} defaultExpanded={['remote']} onLoadChildren={onLoadChildren} />);
    expect(onLoadChildren).not.toHaveBeenCalled();   /* not on the server */
    expect(html).toContain('aria-busy="true"');
    render(<StrictMode><TreeView label="T" items={lazy()} defaultExpanded={['remote']} onLoadChildren={onLoadChildren} /></StrictMode>);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
  });

  it('a rejection or a throw shows a Retry row the arrows reach; Enter retries, and the focus goes back to the branch', async () => {
    let n = 0;
    const onLoadChildren = vi.fn(() => { n++; if (n === 1) return Promise.reject(new Error('offline')); if (n === 2) throw new Error('sync'); return new Promise<void>(() => {}); });
    const r = render(<TreeView label="T" items={lazy()} onLoadChildren={onLoadChildren} />);
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const retry = r.container.querySelector<HTMLElement>('.sg-tree__retry')!;
    expect(retry.getAttribute('role')).toBe('treeitem');
    expect(retry.getAttribute('aria-label')).toBe('Could not load. Retry');
    expect(row(r.container, 'remote').hasAttribute('aria-busy')).toBe(false);
    expect(r.container.querySelector('[role="status"]')!.textContent).toBe('Could not load remote');
    key('ArrowDown');
    expect(document.activeElement).toBe(retry);
    key('Enter');   /* the second call throws synchronously: a failure again */
    expect(onLoadChildren).toHaveBeenCalledTimes(2);
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    const again = r.container.querySelector<HTMLElement>('.sg-tree__retry')!;
    expect(again).not.toBeNull();
    act(() => { fireEvent.click(again.querySelector('.sg-tree__row')!); });
    expect(onLoadChildren).toHaveBeenCalledTimes(3);
    expect(r.container.querySelector('.sg-tree__retry')).toBeNull();
    expect(document.activeElement).toBe(row(r.container, 'remote'));
  });

  it('ignores a completion for an item that has gone', async () => {
    const d = defer();
    const onLoadChildren = vi.fn((): Promise<unknown> => new Promise<void>(() => {})).mockImplementationOnce(() => d.p);
    const r = render(<TreeView label="T" items={lazy()} defaultExpanded={['remote']} onLoadChildren={onLoadChildren} />);
    await act(async () => {});
    r.rerender(<TreeView label="T" items={[{ id: 'local', label: 'local' }]} defaultExpanded={['remote']} onLoadChildren={onLoadChildren} />);
    await act(async () => { d.reject(new Error('late')); await d.p.catch(() => {}); });
    expect(r.container.querySelector('[role="status"]')!.textContent).toBe('');
    /* back again: a new load, not the stale one's failure */
    r.rerender(<TreeView label="T" items={lazy()} defaultExpanded={['remote']} onLoadChildren={onLoadChildren} />);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(2);
    expect(r.container.querySelector('.sg-tree__retry')).toBeNull();
  });

  it('lets a pending load go when the children arrive first: its later rejection is ignored and says nothing', async () => {
    const d = defer();
    const onLoadChildren = vi.fn((): Promise<unknown> => new Promise<void>(() => {})).mockImplementationOnce(() => d.p);
    const r = render(<TreeView label="T" items={lazy()} onLoadChildren={onLoadChildren} />);
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    const status = () => r.container.querySelector('[role="status"]')!.textContent;
    expect(status()).toBe('Loading remote');
    r.rerender(<TreeView label="T" items={lazy([{ id: 'c1', label: 'child' }])} onLoadChildren={onLoadChildren} />);
    await act(async () => {});
    await act(async () => { d.reject(new Error('late')); await d.p.catch(() => {}); });
    expect(status()).toBe('')   /* the data retired the load: the status is cleared, and the rejection says nothing */;
    expect(r.container.querySelector('.sg-tree__retry')).toBeNull();
    expect(names(r.container)).toEqual(['remote', 'child', 'local']);
    /* the children taken away again: a new load, since the old one's record is gone */
    r.rerender(<TreeView label="T" items={lazy()} onLoadChildren={onLoadChildren} />);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(2);
  });

  it('a load that ends while the tree is hidden (Activity) takes its outcome: shown again, the retry row, not a busy branch', async () => {
    const d = defer();
    const onLoadChildren = vi.fn((): Promise<unknown> => d.p);
    const Activity = (React as unknown as { Activity?: (p: { mode: 'visible' | 'hidden'; children: ReactNode }) => ReactNode }).Activity;
    if (!Activity) return;   /* React 18 has no Activity */
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><TreeView label="T" items={lazy()} onLoadChildren={onLoadChildren} /></Activity>;
    const r = render(view('visible'));
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    r.rerender(view('hidden'));
    await act(async () => { d.reject(new Error('down')); await d.p.catch(() => {}); });
    r.rerender(view('visible'));
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
    expect(row(r.container, 'remote').getAttribute('aria-busy')).toBeNull();
    expect(r.container.querySelector('.sg-tree__retry')).not.toBeNull();
    expect(r.container.querySelector('[role="status"]')!.textContent).toBe('');   /* not "Loading remote" */
  });

  it('a rejection in the very commit that hides the tree (Activity) says nothing, shown again or not', async () => {
    const d = defer();
    const onLoadChildren = vi.fn((): Promise<unknown> => d.p);
    const Activity = (React as unknown as { Activity?: (p: { mode: 'visible' | 'hidden'; children: ReactNode }) => ReactNode }).Activity;
    if (!Activity) return;
    const was = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    const mount = document.createElement('div'); document.body.append(mount);
    const root = createRoot(mount);
    /* the rejection comes from a layout effect of the commit that hides the tree; its handler runs as a microtask,
       before that commit's passive effects */
    const Reject = ({ now }: { now: boolean }) => { useLayoutEffect(() => { if (now) d.reject(new Error('down')); }, [now]); return null; };
    const view = (mode: 'visible' | 'hidden', now = false) => <><Activity mode={mode}><TreeView label="T" items={lazy()} onLoadChildren={onLoadChildren} /></Activity><Reject now={now} /></>;
    try {
      await act(async () => { root.render(view('visible')); });
      act(() => { mount.querySelector<HTMLElement>('[role="treeitem"]')!.focus(); });
      act(() => { fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' }); });
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
      root.render(view('hidden', true));
      await new Promise((res) => setTimeout(res, 30));
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = was;
      await act(async () => { root.render(view('visible')); });
      expect(mount.querySelector('.sg-tree__retry')).not.toBeNull();
      expect(mount.querySelector('[role="status"]')!.textContent).toBe('');
    } finally {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = was;
      await act(async () => root.unmount()); mount.remove();
    }
  });

  it('under a disabled branch, a failed load is read and has nothing to run', async () => {
    const onLoadChildren = vi.fn(() => Promise.reject(new Error('down')));
    const its: TreeItem[] = [{ id: 'remote', label: 'remote', hasChildren: true, disabled: true }];
    const r = render(<TreeView label="T" items={its} onLoadChildren={onLoadChildren} />);
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    await act(async () => {});
    const retryRow = r.container.querySelector<HTMLElement>('.sg-tree__retry')!;
    expect(retryRow.getAttribute('aria-label')).toBe('Could not load');
    expect(retryRow.querySelector('.sg-tree__action')).toBeNull();
    expect(retryRow.getAttribute('aria-disabled')).toBe('true');
    key('ArrowDown'); key('Enter');
    fireEvent.click(retryRow.querySelector('.sg-tree__label')!);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
  });

  it('a request to open that the app declined leaves no mark: the app opening it later loads without a word', async () => {
    const onLoadChildren = vi.fn((): Promise<unknown> => new Promise(() => {}));
    const Box = ({ open }: { open: string[] }) => <TreeView label="T" items={lazy()} expanded={open} onExpandedChange={() => {}} onLoadChildren={onLoadChildren} />;
    const r = render(<Box open={[]} />);
    focus(row(r.container, 'remote'));
    key('ArrowRight');                       /* declined: expanded stays [] */
    key('ArrowDown');                        /* the focus on another row */
    r.rerender(<Box open={['remote']} />);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
    expect(r.container.querySelector('[role="status"]')!.textContent).toBe('');
    /* the same, leaving the tree by Tab instead of moving within it */
    cleanup();
    const outside = document.createElement('button'); document.body.append(outside);
    const r2 = render(<Box open={[]} />);
    focus(row(r2.container, 'remote'));
    key('ArrowRight');
    await act(async () => { outside.focus(); await Promise.resolve(); });
    r2.rerender(<Box open={['remote']} />);
    await act(async () => {});
    expect(r2.container.querySelector('[role="status"]')!.textContent).toBe('');
    outside.remove();
    /* and when the control the focus goes to opens it at once, in its own focus handler (before any microtask) */
    cleanup();
    let open!: (ids: string[]) => void;
    const Both = () => {
      const [ids, setIds] = useState<string[]>([]); open = setIds;
      return <><TreeView label="T" items={lazy()} expanded={ids} onExpandedChange={() => {}} onLoadChildren={onLoadChildren} /><button type="button" onFocus={() => open(['remote'])}>other</button></>;
    };
    const r3 = render(<Both />);
    focus(row(r3.container, 'remote'));
    key('ArrowRight');
    act(() => { r3.container.querySelector<HTMLButtonElement>('button')!.focus(); });
    await act(async () => {});
    expect(r3.container.querySelector('[role="status"]')!.textContent).toBe('');
  });

  it('says nothing for a rejection that lands after the children commit, before the effects run', async () => {
    const d = defer();
    const onLoadChildren = vi.fn((): Promise<unknown> => d.p);
    const was = (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
    const mount = document.createElement('div'); document.body.append(mount);
    const root = createRoot(mount);
    /* the rejection comes from a layout effect, in the commit that gives the children; its handler runs as a microtask,
       before the passive effects (a separate task outside act) */
    const Reject = ({ now }: { now: boolean }) => { useLayoutEffect(() => { if (now) d.reject(new Error('late')); }, [now]); return null; };
    const view = (kids?: TreeItem[], now = false) => <><TreeView label="T" items={lazy(kids)} onLoadChildren={onLoadChildren} /><Reject now={now} /></>;
    try {
      await act(async () => { root.render(view()); });
      act(() => { mount.querySelector<HTMLElement>('[role="treeitem"]')!.focus(); });
      act(() => { fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' }); });
      expect(onLoadChildren).toHaveBeenCalledTimes(1);
      expect(mount.querySelector('[role="status"]')!.textContent).toBe('Loading remote');
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;
      root.render(view([{ id: 'c1', label: 'child' }], true));
      await new Promise((res) => setTimeout(res, 30));
      expect(mount.querySelector('[role="status"]')!.textContent).toBe('')   /* the data retired the load: the status is cleared, and the rejection says nothing */;
      expect(mount.querySelector('.sg-tree__retry')).toBeNull();
    } finally {
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = was;
      await act(async () => root.unmount()); mount.remove();
    }
  });

  it('lets a pending load go when the item no longer has children to load (hasChildren: false)', async () => {
    const d = defer();
    const onLoadChildren = vi.fn((): Promise<unknown> => d.p);
    const its = (more: boolean): TreeItem[] => [{ id: 'remote', label: 'remote', hasChildren: more }, { id: 'local', label: 'local' }];
    const r = render(<TreeView label="T" items={its(true)} onLoadChildren={onLoadChildren} />);
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    r.rerender(<TreeView label="T" items={its(false)} onLoadChildren={onLoadChildren} />);
    await act(async () => { d.reject(new Error('late')); await d.p.catch(() => {}); });
    expect(r.container.querySelector('[role="status"]')!.textContent).toBe('')   /* the data retired the load: the status is cleared, and the rejection says nothing */;
    expect(r.container.querySelector('.sg-tree__retry')).toBeNull();
    expect(row(r.container, 'remote').hasAttribute('aria-expanded')).toBe(false);
    /* has children to load again: a new load */
    r.rerender(<TreeView label="T" items={its(true)} onLoadChildren={onLoadChildren} />);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(2);
  });

  it('reads Korean without a particle, which a file name cannot choose', async () => {
    const its: TreeItem[] = [{ id: 'a', label: '문서', hasChildren: true }, { id: 'b', label: 'src', hasChildren: true }];
    const r = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><TreeView label="T" items={its} onLoadChildren={() => Promise.reject(new Error('x'))} /></ThemeProvider>);
    const status = () => r.container.querySelector('[role="status"]')!.textContent;
    focus(row(r.container, '문서'));
    key('ArrowRight');
    expect(status()).toBe('문서 불러오는 중');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(status()).toBe('불러오지 못했습니다: 문서');
    key('End'); key('ArrowRight');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(status()).toBe('불러오지 못했습니다: src');
    expect(r.container.querySelector('.sg-tree__retry')!.getAttribute('aria-label')).toBe('불러오지 못했습니다. 다시 시도');
  });

  it('the status line is cleared once a load succeeds', async () => {
    const d = defer();
    const r = render(<TreeView label="T" items={lazy()} onLoadChildren={() => d.p} />);
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    const status = () => r.container.querySelector('[role="status"]')!.textContent;
    expect(status()).toBe('Loading remote');
    await act(async () => { d.resolve(); await d.p; });
    expect(status()).toBe('');
  });

  it('says a load the app starts on the focused row, and not one on a row the focus is not on', async () => {
    const onLoadChildren = vi.fn(() => new Promise<void>(() => {}));
    const its: TreeItem[] = [{ id: 'remote', label: 'remote', hasChildren: true }, { id: 'other', label: 'other', hasChildren: true }];
    const Box = ({ open }: { open: string[] }) => <TreeView label="T" items={its} expanded={open} onExpandedChange={() => {}} onLoadChildren={onLoadChildren} />;
    const r = render(<Box open={[]} />);
    const status = () => r.container.querySelector('[role="status"]')!.textContent;
    focus(row(r.container, 'remote'));
    r.rerender(<Box open={['other']} />);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(1);
    expect(status()).toBe('');
    r.rerender(<Box open={['other', 'remote']} />);
    await act(async () => {});
    expect(onLoadChildren).toHaveBeenCalledTimes(2);
    expect(status()).toBe('Loading remote');
  });

  it('says a failure in the words committed when it ends, not those of its start', async () => {
    const d = defer();
    const view = (locale: string) => <TreeView label="T" items={lazy()} locale={locale} onLoadChildren={() => d.p} />;
    const r = render(view('en-US'));
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    const status = () => r.container.querySelector('[role="status"]')!.textContent;
    expect(status()).toBe('Loading remote');
    r.rerender(view('ko-KR'));
    await act(async () => { d.reject(new Error('x')); await d.p.catch(() => {}); });
    expect(status()).toBe('불러오지 못했습니다: remote');
  });
});

describe('server rendering', () => {
  it('writes the markup the first client render hydrates without a mismatch', async () => {
    const its: TreeItem[] = [...files, { id: 'remote', label: 'remote', hasChildren: true }];
    const el = () => createElement(TreeView, { label: 'Files', items: its, selectable: 'multiple', defaultExpanded: ['src', 'remote'], defaultSelected: ['main'], onLoadChildren: () => new Promise<void>(() => {}) });
    const html = renderToString(el());
    const mount = document.createElement('div'); mount.innerHTML = html; document.body.append(mount);
    const errors: unknown[] = [];
    const err = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a); });
    const root = hydrateRoot(mount, el(), { onRecoverableError: (e) => errors.push(e) });
    await act(async () => {});
    err.mockRestore();
    expect(errors).toEqual([]);
    /* the stop from the data alone: the first selected row shown */
    expect([...mount.querySelectorAll('[role="treeitem"][tabindex="0"]')].map((x) => x.querySelector('.sg-tree__label')!.textContent)).toEqual(['main.tsx']);
    await act(async () => root.unmount()); mount.remove();
  });
});

describe('rendering', () => {
  it('keeps the shown rows working while a transition that closes a branch suspends', async () => {
    let set!: (exp: string[]) => void, hold!: (on: boolean) => void;
    const never = new Promise<void>(() => {});
    const Wait = ({ on }: { on: boolean }) => { if (on) throw never; return null; };
    const App = () => {
      const [exp, setExp] = useState(['src', 'lib']);
      const [wait, setWait] = useState(false);
      set = setExp; hold = setWait;
      return <Suspense fallback={<p>waiting</p>}><TreeView label="T" items={files} expanded={exp} onExpandedChange={setExp} /><Wait on={wait} /></Suspense>;
    };
    const { container } = render(<App />);
    focus(row(container, 'util.ts'));
    await act(async () => { startTransition(() => { set(['src']); hold(true); }); });
    /* the transition is held: the old rows stay, with the focus */
    expect(container.textContent).not.toContain('waiting');
    expect(focused()).toBe('util.ts');
    key('ArrowDown');
    expect(focused()).toBe('zip.ts');
    key('ArrowUp'); key('ArrowLeft');
    expect(focused()).toBe('lib');
  });

  it('calls the committed onExpandedChange while a transition that would change it suspends', async () => {
    let swap!: () => void;
    const first = vi.fn(), second = vi.fn();
    const never = new Promise<void>(() => {});
    const Wait = ({ on }: { on: boolean }) => { if (on) throw never; return null; };
    const App = () => {
      const [later, setLater] = useState(false);
      swap = () => setLater(true);
      return <Suspense fallback={<p>waiting</p>}><TreeView label="T" items={files} onExpandedChange={later ? second : first} /><Wait on={later} /></Suspense>;
    };
    const { container } = render(<App />);
    await act(async () => { startTransition(() => swap()); });
    expect(container.textContent).not.toContain('waiting');
    chevron(row(container, 'src'));
    expect(first).toHaveBeenCalledWith(['src']);
    expect(second).not.toHaveBeenCalled();
  });

  it('compares each row\'s state exactly: words that a 32-bit hash took for the same still reach the row', async () => {
    const its: TreeItem[] = [{ id: 'remote', label: 'remote', hasChildren: true }];
    const r = render(<TreeView label="T" items={its} defaultExpanded={['remote']} labels={{ loading: (l) => (l ? `Loading ${l}` : 'Loading 1cxtpsk') }} onLoadChildren={() => new Promise<void>(() => {})} />);
    expect(r.container.querySelector('.sg-tree__loading')!.textContent).toBe('Loading 1cxtpsk');
    r.rerender(<TreeView label="T" items={its} defaultExpanded={['remote']} labels={{ loading: (l) => (l ? `Loading ${l}` : 'Loading zgn9pz') }} onLoadChildren={() => new Promise<void>(() => {})} />);
    expect(r.container.querySelector('.sg-tree__loading')!.textContent).toBe('Loading zgn9pz');
    /* many leaves, many selections: every row shows its own */
    cleanup();
    const leaves: TreeItem[] = [{ id: 'p', label: 'p', children: Array.from({ length: 22 }, (_, i) => ({ id: `l${i}`, label: `leaf ${i}` })) }];
    const Box = ({ sel }: { sel: string[] }) => <TreeView label="T" items={leaves} selectable="multiple" selected={sel} defaultExpanded={['p']} />;
    const q = render(<Box sel={[]} />);
    for (let n = 0; n < 40; n++) {
      const sel = leaves[0].children!.filter((_, i) => ((n * 2654435761 + i * 40503) >>> 7) % 3 === 0).map((x) => x.id);
      q.rerender(<Box sel={sel} />);
      expect(items(q.container).filter((li) => li.getAttribute('aria-selected') === 'true').map((li) => li.id.split('-i-')[1])).toEqual(sel);
    }
  });

  it('reaches a row deep in the tree through its ancestors (selection, the stop, a failed load\'s words)', async () => {
    const its: TreeItem[] = [...files, { id: 'remote', label: 'remote', hasChildren: true }];
    const r = render(<TreeView label="T" items={its} selectable="multiple" defaultExpanded={['src', 'lib']} onLoadChildren={() => Promise.reject(new Error('x'))} />);
    press(row(r.container, 'util.ts'));
    expect(row(r.container, 'util.ts').getAttribute('aria-selected')).toBe('true');
    press(row(r.container, 'util.ts'));
    expect(row(r.container, 'util.ts').getAttribute('aria-selected')).toBe('false');
    focus(row(r.container, 'remote'));
    key('ArrowRight');
    await act(async () => { await Promise.resolve(); await Promise.resolve(); });
    expect(r.container.querySelector('.sg-tree__retry .sg-tree__label')!.textContent).toBe('Could not load Retry');
    r.rerender(<TreeView label="T" items={its} selectable="multiple" defaultExpanded={['src', 'lib']} labels={{ loadFailed: () => 'Offline' }} onLoadChildren={() => Promise.reject(new Error('x'))} />);
    expect(r.container.querySelector('.sg-tree__retry .sg-tree__label')!.textContent).toBe('Offline Retry');
  });
});

describe('rendering', () => {
  it('draws again only the rows whose state changed (and their ancestors), not their unchanged siblings', () => {
    const its: TreeItem[] = [{ id: 'p', label: 'p', selectable: false, children: Array.from({ length: 50 }, (_, i) => ({ id: `l${i}`, label: `leaf ${i}` })) }];
    const { container } = render(<TreeView label="T" items={its} selectable="single" defaultExpanded={['p']} />);
    drawn.checks = 0;
    press(row(container, 'leaf 7'));
    /* the newly selected row and the stop's old holder (the first leaf): two rows, not fifty */
    expect(drawn.checks).toBeLessThanOrEqual(3);
    expect(row(container, 'leaf 7').getAttribute('aria-selected')).toBe('true');
  });
});

describe('the tooltip for a truncated label', () => {
  const wide = () => {
    const sw = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-tree__label') ? 300 : 0; });
    return () => sw.mockRestore();
  };
  const tipEl = () => document.querySelector<HTMLElement>('.sg-tree__tip');

  it('the app closing the branch of a focused row with a tip: the focus and a tip go to the branch, and stay', async () => {
    const undo = wide();
    try {
      const Box = ({ open }: { open: string[] }) => <TreeView label="T" items={files} expanded={open} onExpandedChange={() => {}} />;
      const { container, rerender } = render(<Box open={['src']} />);
      focus(row(container, 'app.tsx'));
      expect(tipEl()!.textContent).toBe('app.tsx');
      rerender(<Box open={[]} />);
      await act(async () => { await Promise.resolve(); });
      expect(focused()).toBe('src');
      expect(tipEl()!.textContent).toBe('src');
    } finally { undo(); }
  });

  it('shows on keyboard focus, stays while the pointer is on it, and goes 120 ms after the pointer leaves it', async () => {
    const undo = wide();
    vi.useFakeTimers();
    try {
      const { container } = render(<TreeView label="T" items={files} />);
      focus(row(container, 'src'));
      expect(tipEl()!.textContent).toBe('src');
      expect(tipEl()!.getAttribute('aria-hidden')).toBe('true');
      /* the pointer, on a row the focus is not on */
      const readme = row(container, 'README.md').querySelector<HTMLElement>('.sg-tree__label')!;
      act(() => { fireEvent.pointerOver(readme, { pointerType: 'mouse' }); });
      expect(tipEl()!.textContent).toBe('README.md');
      act(() => { fireEvent.pointerOut(readme, { pointerType: 'mouse', relatedTarget: tipEl() }); fireEvent.pointerEnter(tipEl()!); });
      act(() => { vi.advanceTimersByTime(500); });
      expect(tipEl()!.textContent).toBe('README.md');
      act(() => { fireEvent.pointerLeave(tipEl()!); });
      act(() => { vi.advanceTimersByTime(100); });
      expect(tipEl()).not.toBeNull();
      act(() => { vi.advanceTimersByTime(30); });
      await act(async () => { await Promise.resolve(); });
      expect(tipEl()).toBeNull();
    } finally { vi.useRealTimers(); undo(); }
  });

  it('closes on Escape wherever the focus is, and fades out over timing.leave', async () => {
    const undo = wide();
    const fades: number[] = [];
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, _k: unknown, o?: number | KeyframeAnimationOptions) {
      if (typeof o === 'object' && this.classList.contains('sg-tree__tip')) fades.push(o.duration as number);
      return { finished: Promise.resolve(), cancel() {}, finish() {} } as unknown as Animation;
    });
    try {
      const { container } = render(<><TreeView label="T" items={files} /><button>elsewhere</button></>);
      const readme = row(container, 'README.md').querySelector<HTMLElement>('.sg-tree__label')!;
      focus(row(container, 'src'));
      act(() => { fireEvent.pointerOver(readme, { pointerType: 'mouse' }); });
      expect(tipEl()!.textContent).toBe('README.md');
      /* the focus out of the tree hides it; the pointer brings it back */
      act(() => { container.querySelector('button')!.focus(); });
      await act(async () => { await Promise.resolve(); });
      vi.useFakeTimers();
      act(() => { fireEvent.pointerOut(readme, { pointerType: 'mouse' }); fireEvent.pointerOver(readme, { pointerType: 'mouse' }); });
      expect(tipEl()).toBeNull();
      act(() => { vi.advanceTimersByTime(500); });
      vi.useRealTimers();
      expect(tipEl()).not.toBeNull();
      fades.length = 0;
      act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
      await act(async () => { await Promise.resolve(); });
      expect(tipEl()).toBeNull();
      const { timing } = await import('@satin-glass/core');
      expect(fades).toContain(timing.leave);
    } finally { vi.useRealTimers(); anim.mockRestore(); undo(); }
  });

  it('goes with its row when the branch closes, and on resize', async () => {
    const undo = wide();
    try {
      const { container } = render(<TreeView label="T" items={files} defaultExpanded={['src']} />);
      const app = row(container, 'app.tsx').querySelector<HTMLElement>('.sg-tree__label')!;
      focus(row(container, 'src'));
      act(() => { fireEvent.pointerOver(app, { pointerType: 'mouse' }); });
      expect(tipEl()!.textContent).toBe('app.tsx');
      key('ArrowLeft');
      expect(tipEl()).toBeNull();
      key('ArrowRight');
      vi.useFakeTimers();
      act(() => { fireEvent.pointerOver(row(container, 'app.tsx').querySelector('.sg-tree__label')!, { pointerType: 'mouse' }); });
      act(() => { vi.advanceTimersByTime(500); });
      vi.useRealTimers();
      expect(tipEl()!.textContent).toBe('app.tsx');
      act(() => { window.dispatchEvent(new Event('resize')); });
      await act(async () => { await Promise.resolve(); });
      expect(tipEl()).toBeNull();
    } finally { vi.useRealTimers(); undo(); }
  });

  it('follows its row when a branch above it opens, and goes when labels start to wrap', async () => {
    const undo = wide();
    /* a label's place: 36 px a row, in document order */
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const labs = [...document.querySelectorAll('.sg-tree__label')], i = labs.indexOf(this);
      return { x: 40, y: i * 36 + 8, left: 40, top: i * 36 + 8, width: 100, height: 20, right: 140, bottom: i * 36 + 28, toJSON() {} } as DOMRect;
    });
    try {
      const its: TreeItem[] = files;
      const r = render(<TreeView label="T" items={its} />);
      focus(row(r.container, 'README.md'));
      const top0 = parseFloat(tipEl()!.style.top);
      expect(tipEl()!.textContent).toBe('README.md');
      /* src (above) opens with the pointer: the focused row's tip moves down three rows with it */
      act(() => { fireEvent.click(row(r.container, 'src').querySelector(':scope > .sg-tree__row > .sg-tree__toggle')!); });
      act(() => { row(r.container, 'README.md').focus(); });
      expect(tipEl()!.textContent).toBe('README.md');
      expect(parseFloat(tipEl()!.style.top) - top0).toBe(3 * 36);
      r.rerender(<TreeView label="T" items={its} wrap />);
      expect(tipEl()).toBeNull();
    } finally { rect.mockRestore(); undo(); }
  });

  it('starts to close when the pointer moves from a truncated label straight onto one shown in full', async () => {
    const sw = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-tree__label') && this.textContent === 'README.md' ? 300 : 0; });
    vi.useFakeTimers();
    try {
      const { container } = render(<TreeView label="T" items={files} />);
      const long = row(container, 'README.md').querySelector<HTMLElement>('.sg-tree__label')!, short = row(container, 'package.json').querySelector<HTMLElement>('.sg-tree__label')!;
      act(() => { fireEvent.pointerOver(long, { pointerType: 'mouse' }); });
      act(() => { vi.advanceTimersByTime(500); });
      expect(tipEl()!.textContent).toBe('README.md');
      act(() => { fireEvent.pointerOut(long, { pointerType: 'mouse', relatedTarget: short }); fireEvent.pointerOver(short, { pointerType: 'mouse' }); });
      act(() => { vi.advanceTimersByTime(130); });
      vi.useRealTimers();
      await act(async () => { await Promise.resolve(); });
      expect(tipEl()).toBeNull();
    } finally { vi.useRealTimers(); sw.mockRestore(); }
  });

  it('goes at once when its label is resized to fit, or hidden, without a render of the tree', async () => {
    let cut = true, laid = true;
    const sw = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (this: HTMLElement) { return cut && this.classList.contains('sg-tree__label') ? 300 : 0; });
    const rects = vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) { return (laid ? [{}] : []) as unknown as DOMRectList; });
    const cbs = new Set<() => void>();
    vi.stubGlobal('ResizeObserver', class { cb: () => void; constructor(cb: () => void) { this.cb = cb; } observe() { cbs.add(this.cb); } disconnect() { cbs.delete(this.cb); } });
    try {
      const { container } = render(<TreeView label="T" items={files} />);
      focus(row(container, 'src'));
      expect(tipEl()!.textContent).toBe('src');
      act(() => { cbs.forEach((f) => f()); });   /* still cut and laid out: it stays (placed again) */
      expect(tipEl()!.textContent).toBe('src');
      cut = false;
      act(() => { cbs.forEach((f) => f()); });
      expect(tipEl()).toBeNull();
      cut = true;
      key('ArrowDown'); key('ArrowUp');
      expect(tipEl()!.textContent).toBe('src');
      laid = false;
      act(() => { cbs.forEach((f) => f()); });
      expect(tipEl()).toBeNull();
      expect(cbs.size).toBe(0);   /* nothing observed once it is gone */
    } finally { vi.unstubAllGlobals(); rects.mockRestore(); sw.mockRestore(); }
  });

  it('in a shadow root: a scroll inside it closes the tip', async () => {
    const undo = wide();
    const host = document.createElement('div'); document.body.append(host);
    const shadow = host.attachShadow({ mode: 'open' }), mount = document.createElement('div'); shadow.append(mount);
    const root = createRoot(mount);
    try {
      await act(async () => { root.render(<div className="scroller"><TreeView label="T" items={files} /></div>); });
      const first = mount.querySelector<HTMLElement>('[role="treeitem"]')!;
      act(() => { first.focus(); });
      const tip = () => document.querySelector<HTMLElement>('.sg-tree__tip') ?? shadow.querySelector<HTMLElement>('.sg-tree__tip');
      expect(tip()!.textContent).toBe('src');
      act(() => { mount.querySelector('.scroller')!.dispatchEvent(new Event('scroll')); });   /* scroll does not bubble, nor leave the shadow root */
      await act(async () => { await Promise.resolve(); await Promise.resolve(); });
      expect(tip()).toBeNull();
    } finally { await act(async () => root.unmount()); host.remove(); undo(); }
  });
});

describe('indentGuides', () => {
  const its: TreeItem[] = files;
  it('adds the class of its value only, and leaves the markup otherwise the same', () => {
    const html = (v?: boolean | 'connectors') => renderToString(createElement(TreeView, { label: 'T', items: its, defaultExpanded: ['src', 'lib'], indentGuides: v }));
    const off = html(), no = html(false), on = html(true), conn = html('connectors');
    expect(no).toBe(off);
    expect(off).not.toMatch(/sg-tree--(guides|connectors)/);
    expect(on).toContain('sg-tree sg-tree--guides');
    expect(on).not.toContain('sg-tree--connectors');
    expect(conn).toContain('sg-tree sg-tree--connectors');
    expect(conn).not.toContain('sg-tree--guides');
    expect(on.replace(' sg-tree--guides', '')).toBe(off);
    expect(conn.replace(' sg-tree--connectors', '')).toBe(off);
  });

  it('puts the level on the li, and the last child of each group is the one that turns (the elbow)', () => {
    const { container } = render(<TreeView label="T" items={its} indentGuides="connectors" defaultExpanded={['src', 'lib']} />);
    expect(row(container, 'lib').style.getPropertyValue('--_lvl')).toBe('1');
    expect(row(container, 'util.ts').style.getPropertyValue('--_lvl')).toBe('2');
    const lasts = [...container.querySelectorAll('.sg-tree__group > li:last-child')].map((li) => li.querySelector('.sg-tree__label')!.textContent);
    expect(lasts).toEqual(['zip.ts', 'main.tsx']);
  });
});
