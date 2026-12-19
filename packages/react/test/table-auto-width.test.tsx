/* #378: columns of width 'auto' (sized by their content in the browser's own table layout). jsdom lays nothing out,
   so these check the markup each mode renders and, with a ResizeObserver whose reports the tests write, what the table
   does with the widths it is told: the shares of the room, the sticky offsets, and that a column narrows again. The
   geometry itself (widths, alignment, RTL, nesting) was measured in Chromium, Firefox and WebKit. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { DataTable, type Column } from '../src';

type R = { id: string; name: string; code: string; n: string };
const rows: R[] = Array.from({ length: 120 }, (_, i) => ({ id: String(i), name: `Row ${i}`, code: `C-${i}`, n: String(i * 7) }));
const few = rows.slice(0, 3);

/* a ResizeObserver the test reports through: what each observes, and `report` for a set of entries */
type Obs = { cb: ResizeObserverCallback; targets: Set<Element> };
let observers: Obs[] = [];
let frames: FrameRequestCallback[] = [];
const saved = { RO: (globalThis as any).ResizeObserver, raf: window.requestAnimationFrame, caf: window.cancelAnimationFrame };
beforeEach(() => {
  observers = []; frames = [];
  (globalThis as any).ResizeObserver = class {
    o: Obs;
    constructor(cb: ResizeObserverCallback) { this.o = { cb, targets: new Set() }; observers.push(this.o); }
    observe(el: Element) { this.o.targets.add(el); }
    unobserve(el: Element) { this.o.targets.delete(el); }
    disconnect() { this.o.targets.clear(); }
  };
  window.requestAnimationFrame = (cb) => { frames.push(cb); return frames.length; };
  window.cancelAnimationFrame = (id) => { if (id > 0 && id <= frames.length) frames[id - 1] = () => {}; };
});
afterEach(() => {
  cleanup();
  (globalThis as any).ResizeObserver = saved.RO; window.requestAnimationFrame = saved.raf; window.cancelAnimationFrame = saved.caf;
  vi.restoreAllMocks();
});
/* the observer watching the table's header cells, and a report of the box's content width and header cell widths */
const sizer = (box: Element) => observers.find((o) => o.targets.has(box) && [...o.targets].some((t) => t.tagName === 'TH'))!;
const report = (box: HTMLElement, room: number | null, widths: Record<number, number>) => {
  const o = sizer(box);
  const entries = [] as unknown as ResizeObserverEntry[];
  if (room !== null) entries.push({ target: box, contentRect: { width: room } } as unknown as ResizeObserverEntry);
  for (const [c, w] of Object.entries(widths)) entries.push({ target: box.querySelector(`thead th[data-c="${c}"]`)!, borderBoxSize: [{ inlineSize: w, blockSize: 30 }] } as unknown as ResizeObserverEntry);
  act(() => o.cb(entries, {} as ResizeObserver));
};
/* the observer of the 'auto' header cells' content boxes: a report of theirs carries the border box measured with it */
const contentObserver = (box: Element) => observers.find((o) => !o.targets.has(box) && [...o.targets].some((t) => t.tagName === 'TH') && box.contains([...o.targets][0]))!;
const reportContent = (box: HTMLElement, widths: Record<number, number>) => {
  const entries = Object.entries(widths).map(([c, w]) => ({ target: box.querySelector(`thead th[data-c="${c}"]`)!, borderBoxSize: [{ inlineSize: w, blockSize: 30 }] }) as unknown as ResizeObserverEntry);
  act(() => contentObserver(box).cb(entries, {} as ResizeObserver));
};
const nextFrame = () => act(() => { const f = frames; frames = []; f.forEach((cb) => cb(0)); });
const v = (el: HTMLElement, name: string) => el.style.getPropertyValue(name);
const colStyles = (c: HTMLElement) => [...c.querySelectorAll('col')].map((x) => x.getAttribute('style'));

const fixed: Column<R>[] = [{ key: 'name', header: 'Name', width: 160, sticky: true }, { key: 'code', header: 'Code', width: 90 }, { key: 'n', header: 'N', align: 'end' }];
const inset = (el: Element | null) => (el as HTMLElement).style.getPropertyValue('inset-inline-start');
const g = (table: HTMLElement, n: number) => Array.from({ length: n }, (_, i) => v(table, `--_tbl-g${i}`));

describe("DataTable width 'auto'", () => {
  it('with only px columns: the layout as before (px <col>s, the table\'s min-width, the box\'s --_stick-w), nothing of the auto layout', () => {
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} selectable columns={fixed} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!;
    expect(box.classList.contains('sg-table--auto')).toBe(false);
    expect(colStyles(container)).toEqual(['width: 44px;', 'width: 160px;', 'width: 90px;', 'width: 120px;']);
    expect(container.querySelector('table')!.getAttribute('style')).toBe('min-width: 414px;');
    expect(v(box, '--_stick-w')).toBe('204px');
    expect(container.querySelector('tbody th[data-c="1"]')!.getAttribute('style')).toBe('inset-inline-start: 44px;');
    expect(container.querySelector('tbody td[data-c="0"]')!.getAttribute('style')).toBe('inset-inline-start: 0px;');
    expect(container.querySelector('tbody td[data-c="2"]')!.hasAttribute('style')).toBe(false);
    expect(container.querySelectorAll('[data-auto]')).toHaveLength(0);
    /* the auto layout's observer is not set up */
    expect(observers.some((o) => [...o.targets].some((t) => t.tagName === 'TH'))).toBe(false);
  });

  it("a shown 'auto' column lays the table out by content: its <col> has no width, a px column's cells are no wider than it", () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', grow: 1 }, { key: 'code', header: 'Code', width: 90 }, { key: 'n', header: 'N', width: 'auto', align: 'end' }];
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} selectable columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = container.querySelector('table')!;
    expect(box.classList.contains('sg-table--auto')).toBe(true);
    expect(colStyles(container)).toEqual(['width: 44px;', null, 'width: calc(90px + var(--_tbl-g2, 0px));', null]);
    /* no min-width; every share at 0 to start with */
    expect(table.style.minWidth).toBe('');
    expect(g(table, 4)).toEqual(['0px', '0px', '0px', '0px']);
    expect(v(box, '--_stick-w')).toBe('0');
    /* every cell of an 'auto' column, header and body, takes the column's share as padding */
    const autoCells = container.querySelectorAll<HTMLElement>('[data-c="1"]');
    expect(autoCells).toHaveLength(4);
    autoCells.forEach((c) => { expect(c.hasAttribute('data-auto')).toBe(true); expect(v(c, '--_tbl-gx')).toBe('var(--_tbl-g1)'); });
    /* a px column's cells, its header too, are no wider than the column: their content cannot widen it */
    const px = container.querySelectorAll<HTMLElement>('[data-c="2"]');
    expect(px).toHaveLength(4);
    px.forEach((c) => { expect(c.style.maxWidth).toBe('calc(90px + var(--_tbl-g2, 0px))'); expect(c.hasAttribute('data-auto')).toBe(false); });
    expect(container.querySelector('tbody td[data-c="2"]')!.textContent).toBe('C-0');
    /* the checkbox column keeps the inline start */
    expect(inset(container.querySelector('tbody td[data-c="0"]'))).toBe('0px');
  });

  it('a shown auto column draws every row inside a maxHeight; hidden, it changes nothing', () => {
    const cols: Column<R>[] = [...fixed, { key: 'id', header: 'Id', width: 'auto' }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={cols} maxHeight={300} />);
    expect(container.querySelector('.sg-table--virtual')).toBeNull();
    expect(container.querySelectorAll('tbody:last-of-type > tr')).toHaveLength(120);
    rerender(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={cols} maxHeight={300} hiddenColumns={['id']} />);
    expect(container.querySelector('.sg-table--virtual')).not.toBeNull();
    expect(container.querySelector('.sg-table--auto, [data-auto]')).toBeNull();
    expect(colStyles(container)).toEqual(['width: 160px;', 'width: 90px;', 'width: 120px;']);
    /* the same markup as the table that never had the column (ids aside, and the empty style attributes React leaves
       where it took styles off) */
    const { container: plain } = render(<DataTable aria-label="T" rows={rows} rowKey={(r) => r.id} columns={fixed} maxHeight={300} />);
    const strip = (h: string) => h.replace(/sg-table-[\w:-]+/g, 'ID').replace(/ style=""/g, '');
    expect(strip(container.innerHTML)).toBe(strip(plain.innerHTML));
  });

  it('sticky offsets: those known from px columns before the first report, then the header cells\' measured widths', () => {
    const cols: Column<R>[] = [{ key: 'code', header: 'Code', width: 90, sticky: true }, { key: 'name', header: 'Name', width: 'auto', sticky: true }, { key: 'n', header: 'N', width: 'auto', sticky: true }, { key: 'id', header: 'Id', width: 70 }];
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} selectable columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    const at = (c: number) => inset(container.querySelector(`tbody [data-c="${c}"]`));
    expect([at(0), at(1), at(2), at(3), at(4)]).toEqual(['0px', 'var(--_tbl-l1, 44px)', 'var(--_tbl-l2, 134px)', 'var(--_tbl-l3)', '']);
    /* unset until measured: `initial`, so each cell's fallback holds (and an outer table's offsets do not) */
    expect([v(table, '--_tbl-l1'), v(table, '--_tbl-l3'), v(table, '--_tbl-l4')]).toEqual(['initial', 'initial', '']);
    report(box, 300, { 0: 44, 1: 90, 2: 120.5, 3: 61.25, 4: 70 });
    expect([v(table, '--_tbl-l1'), v(table, '--_tbl-l2'), v(table, '--_tbl-l3')]).toEqual(['44px', '134px', '254.5px']);
    expect(v(box, '--_stick-w')).toBe('315.75px');
    /* the cells keep their markup: the values change on the table, nothing is rendered again */
    expect(at(3)).toBe('var(--_tbl-l3)');
    /* a sticky column narrows: the offsets after it follow */
    report(box, null, { 2: 100.5 });
    expect(v(table, '--_tbl-l3')).toBe('234.5px');
    expect(v(box, '--_stick-w')).toBe('295.75px');
  });

  it('the room left over: by grow, in whole pixels, in the next frame; measured widths less the shares are the bases', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', grow: 2 }, { key: 'code', header: 'Code', width: 90, grow: 1 }, { key: 'n', header: 'N', width: 'auto', align: 'end' }];
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} selectable columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    /* 44 + 100.4 + 90 + 50.3 = 284.7; 500 − 284.7 = 215.3 → 215 px: 143.33 and 71.67 → 143 and 72 (the larger fraction) */
    report(box, 500, { 0: 44, 1: 100.4, 2: 90, 3: 50.3 });
    expect(g(table, 4)).toEqual(['0px', '0px', '0px', '0px']);
    nextFrame();
    expect(g(table, 4)).toEqual(['0px', '143px', '72px', '0px']);
    /* the browser lays the shares out: the same bases, so nothing more is written */
    report(box, null, { 1: 243.4, 2: 162 });
    expect(frames).toHaveLength(0);
    /* the widest name leaves (filtered out): the column's content is 60.4 now, so it narrows and the room grows */
    report(box, null, { 1: 203.4 });
    nextFrame();
    /* 500 − (44 + 60.4 + 90 + 50.3) = 255.3 → 255: 170 and 85 */
    expect(g(table, 4)).toEqual(['0px', '170px', '85px', '0px']);
    report(box, null, { 1: 230.4, 2: 175 });
    expect(frames).toHaveLength(0);
    /* narrower than the bases: no shares, the table scrolls sideways */
    report(box, 200, {});
    nextFrame();
    expect(g(table, 4)).toEqual(['0px', '0px', '0px', '0px']);
  });

  it('with no grow, every data column shares the room in proportion to its width; the checkbox column keeps 44 px', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto' }, { key: 'code', header: 'Code', width: 100 }];
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} selectable columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    report(box, 544, { 0: 44, 1: 300, 2: 100 });
    nextFrame();
    expect(g(table, 3)).toEqual(['0px', '75px', '25px']);
  });

  /* review (sol): bases come from each width less the share in effect when it was measured; options changed before
     the next report are shared in the next frame, the last ones counting */
  it('two quick grow changes before the browser reports again: the right shares, from the widths measured', () => {
    const cols = (grow: [number, number]): Column<R>[] => [{ key: 'name', header: 'Name', width: 'auto', grow: grow[0] }, { key: 'n', header: 'N', width: 'auto', grow: grow[1] }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([0, 1])} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    report(box, 300, { 0: 100, 1: 100 });
    nextFrame();
    expect(g(table, 2)).toEqual(['0px', '100px']);
    report(box, null, { 1: 200 });
    /* the first column grows instead, then neither: one write, in the next frame, for the last */
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([1, 0])} />);
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([0, 0])} />);
    expect(g(table, 2)).toEqual(['0px', '100px']);
    nextFrame();
    expect(g(table, 2)).toEqual(['50px', '50px']);
    /* the same with a frame between them, and no report after it (nothing the observer saw has changed yet) */
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([1, 0])} />);
    nextFrame();
    expect(g(table, 2)).toEqual(['100px', '0px']);
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([0, 0])} />);
    nextFrame();
    expect(g(table, 2)).toEqual(['50px', '50px']);
  });

  /* review (astra): float measurements that differ in the last places must not flip a share's whole pixel */
  it('fractional measurements converge: 356 px, the first of two columns growing', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', grow: 1 }, { key: 'n', header: 'N', width: 'auto' }];
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    report(box, 356, { 0: 100.06666565, 1: 99.93333435 });
    nextFrame();
    expect(v(table, '--_tbl-g0')).toBe('156px');
    /* laid out with 156: float32 gives 256.06668091 (base 100.06668091, sum 200.00001526) */
    report(box, null, { 0: 256.06668091 });
    expect(frames).toHaveLength(0);
    report(box, null, { 0: 256.06666565 });
    expect(frames).toHaveLength(0);
    expect(v(table, '--_tbl-g0')).toBe('156px');
  });

  /* review (sol, astra): a column moving out of a group moves its header to another row, a new cell */
  it('observes the current leaf header cells after a column leaves its group', () => {
    const cols = (bGroup?: string): Column<R>[] => [{ key: 'name', header: 'A', width: 'auto', group: 'G' }, { key: 'code', header: 'B', width: 'auto', group: bGroup }, { key: 'n', header: 'C', width: 90 }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols('G')} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!;
    const before = container.querySelector('thead th[data-c="1"]')!;
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols()} />);
    const after = container.querySelector('thead th[data-c="1"]')!;
    expect(after).not.toBe(before);
    const o = sizer(box);
    expect(o.targets.has(after)).toBe(true);
    expect([...o.targets].every((t) => t.isConnected)).toBe(true);
    expect([...o.targets].filter((t) => t.tagName === 'TH')).toHaveLength(3);
  });

  /* second review (sol, astra): a content change and a share change that leave a header's border box as it was */
  it('observes the auto header cells\' content boxes, so a share change cannot mask a content change', () => {
    const cols = (grow: [number, number]): Column<R>[] => [{ key: 'name', header: 'Name', width: 'auto', grow: grow[0] }, { key: 'n', header: 'N', width: 'auto', grow: grow[1] }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={[...cols([1, 0]), { key: 'code', header: 'Code', width: 80 }]} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!;
    /* the 'auto' headers only, by their content boxes */
    expect([...contentObserver(box).targets].map((t) => (t as HTMLElement).dataset.c)).toEqual(['0', '1']);
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([1, 0])} />);
    const table = box.querySelector('table')!;
    /* sol: 250 px, two 100 px columns, the first taking the 50 px left */
    report(box, 250, { 0: 100, 1: 100 });
    nextFrame();
    expect(g(table, 2)).toEqual(['50px', '0px']);
    report(box, null, { 0: 150 });
    /* grow moves to the second column while the first's content widens by 50 px: its border box stays 150 */
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols([0, 1])} />);
    nextFrame();
    expect(g(table, 2)).toEqual(['0px', '50px']);
    report(box, null, { 1: 150 });
    reportContent(box, { 0: 150 });
    nextFrame();
    /* 150 + 100 = 250: nothing left over */
    expect(g(table, 2)).toEqual(['0px', '0px']);
  });

  it('a share that grows while the content shrinks as much (astra: 300 → 350 px) is still shared out', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', grow: 1 }, { key: 'n', header: 'N', width: 'auto' }];
    const { container } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    report(box, 300, { 0: 100, 1: 100 });
    nextFrame();
    report(box, null, { 0: 200 });
    report(box, 350, {});
    nextFrame();
    expect(v(table, '--_tbl-g0')).toBe('150px');
    /* the first column's content is 50 px now: its border box stays 200, its content box reports */
    reportContent(box, { 0: 200 });
    nextFrame();
    expect(v(table, '--_tbl-g0')).toBe('200px');
  });

  /* second review (sol): a new setup writes the frozen columns' width even when it is 0 */
  it('hiding the only sticky column takes its scroll padding away', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', sticky: true, hideable: true }, { key: 'n', header: 'N', width: 'auto' }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!;
    report(box, 300, { 0: 150, 1: 100 });
    expect(v(box, '--_stick-w')).toBe('150px');
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} hiddenColumns={['name']} />);
    report(box, 300, { 0: 100 });
    expect(v(box, '--_stick-w')).toBe('0px');
  });

  /* third review (astra): hiding the only column that is both 'auto' and sticky turns the table fixed; React's
     --_stick-w (0px, no frozen column now) replaces the one measured, never left as it was */
  it('leaving the auto layout with the frozen column hidden takes the measured scroll padding away', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', sticky: true, hideable: true }, { key: 'n', header: 'N', width: 100 }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!;
    report(box, 300, { 0: 150, 1: 100 });
    expect(v(box, '--_stick-w')).toBe('150px');
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} hiddenColumns={['name']} />);
    expect(box.classList.contains('sg-table--auto')).toBe(false);
    expect(v(box, '--_stick-w')).toBe('0px');
  });

  /* second review (astra): React writes a sticky column's starting offset anew when it is sticky again */
  it('a column made sticky again takes its measured offset again', () => {
    const cols = (second: boolean): Column<R>[] => [{ key: 'name', header: 'Name', width: 'auto', sticky: true }, { key: 'n', header: 'N', width: 'auto', sticky: second }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(true)} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    report(box, 300, { 0: 100, 1: 120 });
    expect(v(table, '--_tbl-l1')).toBe('100px');
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(false)} />);
    report(box, 300, { 0: 100, 1: 120 });
    /* not sticky: no offset written (unset) */
    expect(['', 'initial']).toContain(v(table, '--_tbl-l1'));
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(true)} />);
    expect(v(table, '--_tbl-l1')).toBe('initial');
    report(box, 300, { 0: 100, 1: 120 });
    expect(v(table, '--_tbl-l1')).toBe('100px');
  });

  it('changing grow over the same columns shares the room again in the next frame, from the widths last measured', () => {
    const cols = (grow: number): Column<R>[] => [{ key: 'name', header: 'Name', width: 'auto', grow }, { key: 'code', header: 'Code', width: 100 }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(0)} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    report(box, 500, { 0: 300, 1: 100 });
    nextFrame();
    expect(g(table, 2)).toEqual(['75px', '25px']);
    report(box, null, { 0: 375, 1: 125 });
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(1)} />);
    nextFrame();
    expect(g(table, 2)).toEqual(['100px', '0px']);
  });

  /* (#563's demo) a column switched between 'auto' and px changes the layout in that commit: the same setup over the
     same header cells (a new one painted a frame with every share at 0, the table without its room), the shares
     written before the paint from the widths last measured, the column's content base kept from when it was last
     'auto' */
  it("switching a column between 'auto' and px keeps the room's shares: no frame without them", () => {
    const cols = (w: number | 'auto'): Column<R>[] => [{ key: 'name', header: 'Name', width: 'auto', grow: 1, sticky: true }, { key: 'code', header: 'Code', width: w }, { key: 'n', header: 'N', width: 136 }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols('auto')} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    const o = sizer(box), cell = container.querySelector('thead th[data-c="1"]')!;
    /* 872 − (148 + 194 + 136) = 394 */
    report(box, 872, { 0: 148, 1: 194, 2: 136 });
    nextFrame();
    expect(g(table, 3)).toEqual(['394px', '0px', '0px']);
    report(box, null, { 0: 542 });
    expect(frames).toHaveLength(0);
    expect(contentObserver(box).targets.has(cell)).toBe(true);
    /* to 150 px: 872 − (148 + 150 + 136) = 438, written at once, the offset kept; the same observer, no longer on the
       column's content box */
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(150)} />);
    expect(g(table, 3)).toEqual(['438px', '0px', '0px']);
    expect(v(table, '--_tbl-l0')).toBe('0px');
    expect(sizer(box)).toBe(o);
    expect(contentObserver(box)?.targets.has(cell) ?? false).toBe(false);
    report(box, null, { 0: 586, 1: 150 });
    expect(frames).toHaveLength(0);
    expect(g(table, 3)).toEqual(['438px', '0px', '0px']);
    /* back to 'auto': the content's 194 px from before, not the 150 px measured since */
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols('auto')} />);
    expect(g(table, 3)).toEqual(['394px', '0px', '0px']);
    expect(contentObserver(box).targets.has(cell)).toBe(true);
    report(box, null, { 0: 542, 1: 194 });
    reportContent(box, { 1: 194 });
    expect(frames).toHaveLength(0);
    expect(g(table, 3)).toEqual(['394px', '0px', '0px']);
  });

  /* review (sol): a px column with a share of its own, made 'auto' for the first time: its px width (the width measured
     less that share) until the observer reports its content */
  it("a column made 'auto' for the first time stands at its px width until its content is measured", () => {
    const cols = (w: number | 'auto'): Column<R>[] => [{ key: 'name', header: 'Name', width: 'auto' }, { key: 'code', header: 'Code', width: w }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols(100)} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    /* no grow: in proportion to the widths, 544 − 400 = 144 → 108 and 36 */
    report(box, 544, { 0: 300, 1: 100 });
    nextFrame();
    expect(g(table, 2)).toEqual(['108px', '36px']);
    report(box, null, { 0: 408, 1: 136 });
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols('auto')} />);
    expect(g(table, 2)).toEqual(['108px', '36px']);
    expect(frames).toHaveLength(0);
    /* its content is 120 px: 544 − 420 = 124 → 88.57 and 35.43 → 89 and 35 */
    reportContent(box, { 1: 156 });
    nextFrame();
    expect(g(table, 2)).toEqual(['89px', '35px']);
  });

  it('stops observing and takes its values off when no auto column is shown', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', grow: 1, sticky: true }, { key: 'code', header: 'Code', width: 100 }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    const box = container.querySelector<HTMLElement>('.sg-table')!, table = box.querySelector('table')!;
    const o = sizer(box);
    report(box, 400, { 0: 150, 1: 100 });
    nextFrame();
    expect(v(table, '--_tbl-g0')).toBe('150px');
    expect(v(table, '--_tbl-l0')).toBe('0px');
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={[{ ...cols[0], width: 120 }, cols[1]]} />);
    expect(o.targets.size).toBe(0);
    expect(table.getAttribute('style')).toBe('min-width: 220px;');
    expect(v(box, '--_stick-w')).toBe('120px');
    expect(container.querySelector('tbody th[data-c="0"]')!.getAttribute('style')).toBe('inset-inline-start: 0px;');
  });

  /* review (astra): showing or hiding the last 'auto' column changes styles only, so a px column's content stays */
  it('toggling the last auto column keeps the px columns\' content: an uncontrolled input keeps its node, value and focus', () => {
    const cols: Column<R>[] = [{ key: 'code', header: 'Code', width: 120, render: (r) => <input aria-label={`note ${r.id}`} defaultValue="" /> }, { key: 'name', header: 'Name', width: 'auto' }];
    const { container, rerender, getByLabelText } = render(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    const input = getByLabelText('note 1') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'typed' } });
    input.focus();
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} hiddenColumns={['name']} />);
    expect(container.querySelector('.sg-table--auto')).toBeNull();
    expect(getByLabelText('note 1')).toBe(input);
    rerender(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    expect(container.querySelector('.sg-table--auto')).not.toBeNull();
    expect(getByLabelText('note 1')).toBe(input);
    expect(input.value).toBe('typed');
    expect(document.activeElement).toBe(input);
  });

  /* review (sol): an 'auto' table in a cell of another starts from its own values, not the outer table's */
  it('a nested auto table sets every value it reads on its own table', () => {
    type O = { id: string };
    const inner: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', sticky: true }, { key: 'code', header: 'Code', width: 60 }];
    const { container } = render(<DataTable<O> aria-label="Outer" rows={[{ id: 'o' }]} rowKey={(r) => r.id}
      columns={[{ key: 'x', header: 'X', width: 'auto', grow: 1, sticky: true, render: () => <DataTable aria-label="Inner" rows={few} rowKey={(r) => r.id} columns={inner} /> }]} />);
    const [outerBox, innerBox] = [...container.querySelectorAll<HTMLElement>('.sg-table')];
    const [outer, innerTable] = [outerBox.querySelector('table')!, innerBox.querySelector('table')!];
    report(outerBox, 600, { 0: 200 });
    nextFrame();
    expect([v(outer, '--_tbl-g0'), v(outer, '--_tbl-l0')]).toEqual(['400px', '0px']);
    expect([v(innerTable, '--_tbl-g0'), v(innerTable, '--_tbl-g1'), v(innerTable, '--_tbl-l0')]).toEqual(['0px', '0px', 'initial']);
    expect(v(innerBox, '--_stick-w')).toBe('0');
  });

  it('loading with no rows: the headers (and summary rows) decide; skeletons are placed like the cells', () => {
    const cols: Column<R>[] = [{ key: 'name', header: 'Name', width: 'auto', group: 'Who' }, { key: 'code', header: 'Code', width: 90, group: 'Who' }];
    const { container, rerender } = render(<DataTable aria-label="T" rows={[]} rowKey={(r) => r.id} columns={cols} loading />);
    const sk = container.querySelectorAll<HTMLElement>('tbody tr[aria-hidden] > td[data-auto]');
    expect(sk).toHaveLength(6);
    expect(v(sk[0], '--_tbl-gx')).toBe('var(--_tbl-g0)');
    expect(container.querySelector<HTMLElement>('tbody tr[aria-hidden] > td:nth-child(2)')!.style.maxWidth).toBe('calc(90px + var(--_tbl-g1, 0px))');
    /* the group heading (data.css: it wraps within its columns, breaking anywhere) */
    expect(container.querySelector('.sg-table--auto .sg-table__group span')!.textContent).toBe('Who');
    /* the empty state: its own text in its cell (data.css: a max-width of 0 adds no width) */
    rerender(<DataTable aria-label="T" rows={[]} rowKey={(r) => r.id} columns={cols} empty="Nothing here yet" />);
    expect(container.querySelector('td.sg-table__empty')!.textContent).toBe('Nothing here yet');
    rerender(<DataTable aria-label="T" rows={[]} rowKey={(r) => r.id} columns={cols} loading pinnedRows={[{ id: 'p', name: 'Total', code: 'all', n: '' }]} />);
    expect(container.querySelector('.sg-table__pinned [data-c="0"][data-auto]')!.textContent).toBe('Total');
    expect(container.querySelector<HTMLElement>('.sg-table__pinned [data-c="1"]')!.style.maxWidth).toBe('calc(90px + var(--_tbl-g1, 0px))');
  });

  it('on the server: the auto layout, starting values, the known offsets at the inline start', () => {
    const cols: Column<R>[] = [{ key: 'code', header: 'Code', width: 90, sticky: true }, { key: 'name', header: 'Name', width: 'auto', sticky: true, grow: 1 }, { key: 'n', header: 'N', width: 'auto', align: 'end', sticky: true }];
    const html = renderToString(<DataTable aria-label="T" rows={few} rowKey={(r) => r.id} columns={cols} />);
    expect(html).toContain('class="sg-table sg-table--regular sg-table--auto" style="--_rh:44px;--_pin-h:0px;--_stick-w:0"');
    expect(html).toContain('style="--_tbl-g0:0px;--_tbl-l0:initial;--_tbl-g1:0px;--_tbl-l1:initial;--_tbl-g2:0px;--_tbl-l2:initial"');
    expect(html).toContain('<colgroup><col style="width:calc(90px + var(--_tbl-g0, 0px))"/><col/><col/></colgroup>');
    expect(html).toContain('style="inset-inline-start:var(--_tbl-l0, 0px);max-width:calc(90px + var(--_tbl-g0, 0px))"');
    expect(html).toContain('style="inset-inline-start:var(--_tbl-l1, 90px);--_tbl-gx:var(--_tbl-g1)"');
    expect(html).toContain('style="inset-inline-start:var(--_tbl-l2);--_tbl-gx:var(--_tbl-g2)"');
    expect(html).not.toContain('min-width');
    expect(html).not.toContain('left:');
  });
});

describe('DataTable sticky logical offsets (#580)', () => {
  it('uses insetInlineStart instead of physical left for fixed-layout sticky and selectable columns', () => {
    const cols: Column<R>[] = [
      { key: 'name', header: 'Name', width: 140, sticky: true, render: (r) => r.name },
      { key: 'code', header: 'Code', width: 100, sticky: true, render: (r) => r.code },
      { key: 'n', header: 'N', width: 80, render: (r) => r.n },
    ];
    const { container } = render(
      <div dir="rtl">
        <DataTable rows={few} rowKey={(r) => r.id} columns={cols} selectable />
      </div>,
    );
    const stickyCells = Array.from(container.querySelectorAll('.sg-table__sticky')) as HTMLElement[];
    expect(stickyCells.length).toBeGreaterThan(0);
    for (const cell of stickyCells) {
      expect(cell.style.left).toBe('');
      expect(cell.style.insetInlineStart).not.toBe('');
    }
  });
});
