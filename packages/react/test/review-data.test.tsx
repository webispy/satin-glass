/* The second whole-library review (#733), LogView, Pagination, the row lists and the data components' words: a copy
   refused after its log was cleared shows nothing (R-347); a log hidden with the pointer down follows again (R-348);
   whole siblings only (R-349); rows that go keep their places, in a list of any length (R-381); built-in words in another
   language than the page's say so (R-374). */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, StrictMode } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { CodeBlock, ColumnChooser, DataTable, KeyValueList, LogView, Pagination, TaskList, TaskItem, ThemeProvider, createTheme, pageWindow } from '../src';

const clip = (writeText?: (t: string) => Promise<void>) => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: writeText ? { writeText } : undefined });
afterEach(() => { cleanup(); clip(undefined); });

describe('LogView', () => {
  it('a copy refused once the log is cleared, or not to be copied, offers nothing (R-347)', async () => {
    let refuse = () => {};
    clip(() => new Promise((_, no) => { refuse = () => no(new Error('no')); }));
    const r = render(<LogView lines={['secret']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Copy log' }));
    r.rerender(<LogView lines={[]} />);
    await act(async () => { refuse(); });
    expect(r.container.querySelector('.sg-logview__manual')).toBeNull();
    r.rerender(<LogView lines={['later']} />);
    expect(r.container.querySelector('.sg-logview__manual')).toBeNull();
    /* shown already: it goes with the lines, and does not come back with others */
    fireEvent.click(screen.getByRole('button', { name: 'Copy log' }));
    await act(async () => { refuse(); });
    expect(r.container.querySelector('.sg-logview__manual')).not.toBeNull();
    act(() => r.container.querySelector<HTMLElement>('.sg-logview__manual')!.focus());
    r.rerender(<LogView lines={['later']} copyable={false} />);
    expect(r.container.querySelector('.sg-logview__manual')).toBeNull();
    /* with the focus in it: the log has it now */
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Log' }));
    r.rerender(<LogView lines={['later']} />);
    expect(r.container.querySelector('.sg-logview__manual')).toBeNull();
    /* lines that only join leave it */
    fireEvent.click(screen.getByRole('button', { name: 'Copy log' }));
    await act(async () => { refuse(); });
    r.rerender(<LogView lines={['later', 'more']} />);
    expect(r.container.querySelector<HTMLInputElement>('.sg-logview__manual')!.value).toBe('later');
  });
});

describe('Pagination', () => {
  it('siblings are whole pages (R-349)', () => {
    expect(pageWindow(10, 30, 1.5)).toEqual(pageWindow(10, 30, 1));
    expect(pageWindow(10, 30, -2)).toEqual([1, null, 10, null, 30]);
    expect(pageWindow(10, 30, NaN)).toEqual(pageWindow(10, 30));
    expect(pageWindow(10, 30, Infinity)).toHaveLength(30);
    const onChange = vi.fn(), r = render(<Pagination page={10} pageCount={30} siblings={1.5} onPageChange={onChange} />);
    expect(r.container.querySelector('[aria-current="page"]')!.textContent).toBe('10');
    expect(r.container.querySelector('.sg-pagination')!.hasAttribute('data-wide')).toBe(false);
  });
});

describe('the row lists', () => {
  const list = (keys: string[]) => <StrictMode><TaskList>{keys.map((k) => <TaskItem key={k} title={k} status="done" />)}</TaskList></StrictMode>;
  const drawn = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('[data-key]')].map((x) => x.dataset.key!.replace(/^\.\$/, '') + (x.dataset.phase === 'leave' ? '-' : '')).join(' ');
  it('rows that go fold away in their places, also as others move (R-381)', () => {
    const r = render(list(['a', 'b', 'c', 'd', 'e']));
    r.rerender(list(['c', 'e']));
    expect(drawn(r.container)).toBe('a- b- c d- e');
    r.rerender(list(['e', 'x', 'c']));
    expect(drawn(r.container)).toBe('a- b- e x c d-');
  });
});

describe('built-in words under a theme they are not written for (R-374)', () => {
  const ja = createTheme({ locale: 'ja-JP' });
  const langOf = (el: Element | null | undefined) => el?.closest('[lang]')?.getAttribute('lang');
  it('LogView, CodeBlock, KeyValueList', async () => {
    clip(() => Promise.reject(new Error('no')));
    const r = render(<ThemeProvider theme={ja}><LogView lines={['行']} /><CodeBlock code="x" showWrapToggle /><KeyValueList copyable items={[{ label: '名', value: null }, { label: '値', value: '一', copyText: '一' }]} /></ThemeProvider>);
    expect(langOf(screen.getByRole('button', { name: 'Search log' }))).toBe('en-US');
    expect(langOf(screen.getByRole('button', { name: 'Copy code' }))).toBe('en-US');
    expect(langOf(r.container.querySelector('.sg-kv__value--empty .sg-visually-hidden'))).toBe('en-US');
    /* the app's text keeps the page's */
    expect(langOf(r.container.querySelector('.sg-logview__line'))).not.toBe('en-US');
    const code = screen.getByRole('group', { name: 'Code' });
    expect(langOf(code)).not.toBe('en-US');
    /* a name written around the app's label is not marked; one of the component's own is, and its text is not */
    expect(langOf(r.container.querySelector('.sg-kv__copy'))).not.toBe('en-US');
    fireEvent.click(screen.getByRole('button', { name: 'Copy log' }));
    const field = await waitFor(() => { const f = r.container.querySelector('.sg-logview__manual'); expect(f).not.toBeNull(); return f!; });
    expect(langOf(field)).not.toBe('en-US');
    expect(langOf(document.getElementById(field.getAttribute('aria-labelledby')!))).toBe('en-US');
    r.rerender(<ThemeProvider theme={createTheme({ locale: 'en-US' })}><LogView lines={['行']} /></ThemeProvider>);
  });
  it('DataTable and ColumnChooser', () => {
    const columns = [{ key: 'a', header: '名前', sortable: true }, { key: 'b', header: '値' }];
    const r = render(<ThemeProvider theme={ja}><DataTable aria-label="表" columns={columns} rows={[{ a: '一', b: null }]} rowKey={(x) => x.a} selectable defaultSort={{ key: 'a', dir: 'asc' }} /><ColumnChooser columns={columns} hidden={['b']} onHiddenChange={() => {}} /></ThemeProvider>);
    expect(langOf(screen.getByRole('checkbox', { name: 'Select all rows' }))).toBe('en-US');
    expect(langOf(r.container.querySelector('.sg-table__none .sg-visually-hidden'))).toBe('en-US');
    expect(langOf(r.container.querySelector('[id$="-sel"]'))).toBe('en-US');
    const button = screen.getByRole('button', { name: /^Columns/ });
    expect(button.querySelector('[lang="en-US"]')!.textContent).toBe('Columns');
    fireEvent.click(button);
    const panel = screen.getByRole('dialog', { name: 'Columns' });
    expect(langOf(panel)).not.toBe('en-US');
    expect(langOf(screen.getByRole('button', { name: 'Show all' }))).toBe('en-US');
  });
  it('in the page\'s own language nothing is marked', () => {
    const r = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><LogView lines={['a']} /><CodeBlock code="x" /><DataTable aria-label="표" columns={[{ key: 'a', header: '이름' }]} rows={[{ a: 1 }]} rowKey={(x) => String(x.a)} selectable /></ThemeProvider>);
    expect(r.container.querySelectorAll('[lang="en-US"]')).toHaveLength(0);
  });
});
