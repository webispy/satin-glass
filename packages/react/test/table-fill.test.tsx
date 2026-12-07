/* #128: columns that grow into the room left over, and columns that wrap. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { DataTable, type Column } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
type R = { id: string; a: string; b: string };
const rows: R[] = Array.from({ length: 120 }, (_, i) => ({ id: String(i), a: `a${i}`, b: `b${i}` }));
const widthsOf = (c: HTMLElement) => [...c.querySelectorAll('col')].map((x) => parseFloat(x.style.width));
const box = (w: number) => vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return { width: this.classList.contains('sg-table') ? w : 0 } as DOMRect; });

describe('DataTable grow', () => {
  it('with nothing set: the widths as given (the browser spreads the room)', () => {
    box(1000);
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={[{ key: 'a', header: 'A', width: 80 }, { key: 'b', header: 'B' }]} />);
    expect(widthsOf(container)).toEqual([80, 120]);
  });
  it('only growing columns widen, by their shares; the checkbox column keeps 44 px; bad weights count as 0', () => {
    box(644);
    const cols: Column<R>[] = [{ key: 'id', header: 'Id', width: 100, grow: -1 }, { key: 'a', header: 'A', width: 100, grow: 1 }, { key: 'b', header: 'B', width: 100, grow: 3 }, { key: 'x', header: 'X', width: 100, grow: Number.NaN }];
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} selectable columns={cols} />);
    /* 644 − (44 + 400) = 200 left: 50 and 150 */
    expect(widthsOf(container)).toEqual([44, 100, 150, 250, 100]);
  });
  it('narrower than the widths: the widths (and the table scrolls sideways); a hidden column takes its share with it', () => {
    box(150);
    const cols: Column<R>[] = [{ key: 'a', header: 'A', width: 100, grow: 1 }, { key: 'b', header: 'B', width: 100, grow: 1 }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={cols} />);
    expect(widthsOf(container)).toEqual([100, 100]);
    /* (jsdom has no resize: the room measured at the first render, 150, stays) */
    rerender(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={cols} hiddenColumns={['b']} />);
    expect(widthsOf(container)).toEqual([150]);
  });
  it('on the server: the widths, without reading the room', () => {
    const html = renderToString(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={[{ key: 'a', header: 'A', width: 90, grow: 1 }]} />);
    expect(html).toContain('width:90px');
  });
});

describe('DataTable wrap', () => {
  const cols: Column<R>[] = [{ key: 'a', header: 'A', wrap: true }, { key: 'b', header: 'B' }];
  it('marks its body cells, not the header, nor summary rows', () => {
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={cols} pinnedRows={[{ id: 'p', a: 'sum', b: '' }]} />);
    expect(container.querySelectorAll('tbody:last-of-type [data-wrap]')).toHaveLength(3);
    expect(container.querySelectorAll('thead [data-wrap], .sg-table__pinned [data-wrap]')).toHaveLength(0);
  });
  it('a shown column that wraps draws every row; hiding it brings the virtual rows back', () => {
    const { container, rerender } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={cols} maxHeight={300} />);
    expect(container.querySelector('.sg-table--virtual')).toBeNull();
    expect(container.querySelectorAll('tbody:last-of-type > tr')).toHaveLength(120);
    rerender(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={cols} maxHeight={300} hiddenColumns={['a']} />);
    expect(container.querySelector('.sg-table--virtual')).not.toBeNull();
  });
});

describe('DataTable wrap paging', () => {
  /* rows of 40, 80, 40, … px in a 200 px view (no header height in jsdom): Page Down moves to the last row that fits */
  const heights = (pinned: number, view = 200) => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-table') ? view : 0; });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      if (this.tagName === 'TBODY' && this.classList.contains('sg-table__pinned')) return pinned;
      if (this.tagName !== 'TR') return 0;
      const r = Number(this.querySelector('[data-r]')?.getAttribute('data-r'));
      return r % 2 ? 80 : 40;
    });
  };
  const cols: Column<R>[] = [{ key: 'a', header: 'A', wrap: true }, { key: 'b', header: 'B' }];
  const at = (g: HTMLElement) => Number((document.activeElement as HTMLElement).getAttribute('data-r'));
  it('by the rows\' own heights; the end when the rest fits; from the header; up again', async () => {
    heights(0);
    const { getByRole } = render(<DataTable aria-label="T" rows={rows.slice(0, 7)} rowKey={(r) => r.id} columns={cols} maxHeight={200} />);
    const g = getByRole('grid');
    g.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!.focus();
    const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });
    key('PageDown'); expect(at(g)).toBe(2);      /* 40 + 80 + 40 = 160 fits, + 80 does not */
    key('PageDown'); expect(at(g)).toBe(4);
    key('PageDown'); expect(at(g)).toBe(6);      /* the rest (40 + 80 + 40) fits: the end */
    key('PageUp'); expect(at(g)).toBe(4);
    g.querySelector<HTMLElement>('[data-r="-1"][data-c="0"]')!.focus();
    key('PageUp'); expect(at(g)).toBe(-1);       /* the header: nowhere further up */
    key('PageDown'); expect(at(g)).toBe(2);
  });
  it('the pinned rows cost nothing: from the header past them to the last body row that fits', () => {
    heights(40, 240);
    const { getByRole } = render(<DataTable aria-label="T" rows={rows.slice(0, 7)} rowKey={(r) => r.id} columns={cols} maxHeight={200} pinnedRows={[{ id: 'p', a: 's', b: '' }]} />);
    const g = getByRole('grid');
    g.querySelector<HTMLElement>('[data-r="-1"][data-c="0"]')!.focus();
    /* room 240 − 40 pinned = 200: body rows 1 (80), 2 (40), 3 (80) fit; counting the pinned row again, 3 would not */
    fireEvent.keyDown(document.activeElement!, { key: 'PageDown' }); expect(at(g)).toBe(3);
  });
  it('a row taller than the view still moves one row', () => {
    heights(0);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-table') ? 30 : 0; });
    const { getByRole } = render(<DataTable aria-label="T" rows={rows.slice(0, 4)} rowKey={(r) => r.id} columns={cols} maxHeight={30} />);
    getByRole('grid').querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!.focus();
    fireEvent.keyDown(document.activeElement!, { key: 'PageDown' });
    expect(Number((document.activeElement as HTMLElement).getAttribute('data-r'))).toBe(1);
  });
});

describe('DataTable grow, edges', () => {
  it('huge weights stay finite; padding is not room', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) { return { width: this.classList.contains('sg-table') ? 432.75 : 0 } as DOMRect; });
    const cols: Column<R>[] = [{ key: 'a', header: 'A', width: 100, grow: 1e308 }, { key: 'b', header: 'B', width: 100, grow: 1e308 }];
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 2)} rowKey={(r) => r.id} columns={cols} style={{ paddingInline: 16 }} />);
    expect(widthsOf(container)).toEqual([100, 100].map((w) => w + (432 - 32 - 200) / 2));
  });
});

describe('DataTable highlighted rows', () => {
  const cols: Column<R>[] = [{ key: 'a', header: 'A' }, { key: 'b', header: 'B' }];
  it('marks the rows rowState names, with muted alongside; pinned rows and the rest stay plain', () => {
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 3)} rowKey={(r) => r.id} columns={cols} selectable defaultSelected={['1']}
      pinnedRows={[rows[1]]} rowState={(r) => (r.id === '1' ? { highlighted: true, muted: true } : r.id === '2' ? { highlighted: false } : undefined)} />);
    const body = [...container.querySelectorAll('tbody:last-of-type tr')];
    const hl = container.querySelectorAll('tr[data-highlighted]');
    expect(hl).toHaveLength(1);
    expect(hl[0].getAttribute('data-muted')).toBe('true');
    /* selection is its own attribute: both hold on the same row */
    expect(hl[0].getAttribute('aria-selected')).toBe('true');
    expect(body.filter((tr) => tr.hasAttribute('data-highlighted'))).toHaveLength(1);
    expect(container.querySelector('.sg-table__pinned tr[data-highlighted]')).toBeNull();
  });
  it('adds no ARIA state or words: the mark is the app’s to say', () => {
    const plain = render(<DataTable aria-label="T" rows={rows.slice(0, 2)} rowKey={(r) => r.id} columns={cols} />).container.textContent;
    cleanup();
    const { container } = render(<DataTable aria-label="T" rows={rows.slice(0, 2)} rowKey={(r) => r.id} columns={cols} rowState={() => ({ highlighted: true })} />);
    expect(container.textContent).toBe(plain);
    const tr = container.querySelector('tr[data-highlighted]')!;
    expect([...tr.attributes].map((a) => a.name).filter((n) => n.startsWith('aria-') && n !== 'aria-rowindex')).toEqual([]);
  });
});
