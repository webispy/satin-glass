/* A grouped header's cells stick under the row above them also when a column is shown again (#604 R-164), and the arrow
   keys go to the cell on their side right to left too (#607 R-296). jsdom lays nothing out: each header row is 30 px. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { DataTable, type Column } from '../src';

type R = { id: string; a: number; b: number };
const rows: R[] = [{ id: 'x', a: 1, b: 2 }, { id: 'y', a: 3, b: 4 }];
const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 'a', header: 'A', group: 'G' }, { key: 'b', header: 'B', group: 'G' }];
const table = (c: Column<R>[]) => <DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={c} />;
beforeEach(() => {
  /* reports once for each element it begins to observe, as browsers do */
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: (e: unknown[]) => void) {}
    observe(target: Element) { queueMicrotask(() => this.cb([{ target, contentRect: { width: 600, height: 30 }, borderBoxSize: [{ inlineSize: 200, blockSize: 30 }] }])); }
    unobserve() {}
    disconnect() {}
  });
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) { return this.localName === 'tr' && this.parentElement?.localName === 'thead' ? 30 * [...this.parentElement.children].indexOf(this) : 0; });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('a header cell shown again sticks under its group', async () => {
  const tops = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('thead tr:nth-child(2) th')].map((t) => t.style.top);
  const { container, rerender } = render(table(cols.slice(0, 2)));
  await act(async () => {});
  expect(tops(container)).toEqual(['30px']);
  rerender(table(cols));
  await act(async () => {});
  expect(tops(container)).toEqual(['30px', '30px']);
});
it.each([['ltr', 'ArrowRight', 'ArrowLeft'], ['rtl', 'ArrowLeft', 'ArrowRight']] as const)('%s: %s goes to the next column, %s back', (dir, next, prev) => {
  const { container } = render(<div dir={dir} style={{ direction: dir }}>{table(cols)}</div>);
  const at = () => document.activeElement!.closest<HTMLElement>('[data-c]')!.dataset.c;
  const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });
  act(() => container.querySelector<HTMLElement>('tbody [data-r="0"][data-c="0"]')!.focus());
  key(next); key(next);
  expect(at()).toBe('2');
  key(prev);
  expect(at()).toBe('1');
});
