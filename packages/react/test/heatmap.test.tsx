/* Heatmap (#34): classes on a sequential and a diverging scale (bounds, round default domains, an explicit domain,
   constant data, gaps, empty, decimal and extreme bounds), one scale per column, the legend, value labels that fit, the keys (from no cell, edges,
   Home/End, RTL), the tooltip and the live region, a stationary tap, hover details that stay and Escape, the table for screen readers, the server's markup and
   hydration, and the words in Korean. */
import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Heatmap, ThemeProvider, createTheme, type HeatmapProps } from '../src';
import { bandsFor, classOf } from '../src/heat-scale';

/* every column header is reported `W` px wide by a ResizeObserver that answers at once */
let RO: unknown, W = 80;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W }, borderBoxSize: [{ inlineSize: W, blockSize: 20 }] } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
beforeEach(() => { RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO; W = 80; });
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); });

const data = [
  { model: 'A', r: 10, c: 74, m: 61 },
  { model: 'B', r: 77, c: 88, m: null },
  { model: 'C', r: 64, c: 58, m: 40 },
];
const columns = [{ key: 'r', label: 'Reasoning' }, { key: 'c', label: 'Coding' }, { key: 'm', label: 'Maths' }];
const base: HeatmapProps = { 'aria-label': 'Scores', data, y: 'model', columns };
const mount = async (p: Partial<HeatmapProps> = {}, dir?: 'rtl') => {
  const r = render(<div dir={dir}><Heatmap {...base} {...p} /></div>);
  await act(async () => {});
  await act(async () => {});
  return r.container;
};
const cells = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.sg-heatmap__cell')];
const steps = (c: HTMLElement) => cells(c).map((e) => e.dataset.step ?? (e.hasAttribute('data-gap') ? '-' : '?')).join('');
const bounds = (c: HTMLElement) => [...c.querySelectorAll('.sg-heatmap__bounds span')].map((e) => e.textContent);
const plot = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-heatmap__plot')!;
const live = (c: HTMLElement) => c.querySelector('[aria-live]')!.textContent;
const activeCell = (c: HTMLElement) => { const e = c.querySelector<HTMLElement>('.sg-heatmap__cell[data-active]'); return e ? `${e.dataset.r},${e.dataset.c}` : null; };

describe('Heatmap scale', () => {
  it('classes values on a round default domain, five equal classes, each holding its lower bound', async () => {
    const c = await mount();
    /* 10 … 88: classes of 20 from 0 (0–20, 20–40, 40–60, 60–80, 80–100) */
    expect(bounds(c)).toEqual(['0', '20', '40', '60', '80', '100']);
    expect(steps(c)).toBe('144' + '45-' + '433');
    expect(c.querySelector('.sg-heatmap')!.getAttribute('data-scale')).toBe('sequential');
  });
  it('keeps an explicit domain as given, values past it in the end classes and written as they are', async () => {
    const c = await mount({ domain: [50, 100] });
    expect(bounds(c)).toEqual(['50', '60', '70', '80', '90', '100']);
    expect(steps(c)).toBe('132' + '34-' + '211');
    expect(cells(c)[0].textContent).toBe('10');
    /* an invalid domain is ignored */
    const d = await mount({ domain: [100, 50] });
    expect(bounds(d)[0]).toBe('0');
  });
  it('a diverging scale is symmetric around the centre by default, in round steps, the centre neutral', async () => {
    const c = await mount({ scale: 'diverging', data: [{ model: 'A', r: -8, c: 1.5, m: 0 }, { model: 'B', r: 2.1, c: 6, m: -1.9 }] });
    /* as far as 8: ±2, ±6, ±10 */
    expect(bounds(c)).toEqual(['−10', '−6', '−2', '2', '6', '10']);
    expect(steps(c)).toBe('133' + '453');
    expect(c.querySelector('.sg-heatmap__center')!.textContent).toBe('0');
  });
  it('an explicit diverging domain classes each arm on its own side; one not holding the centre is ignored', async () => {
    const c = await mount({ scale: 'diverging', center: 0, domain: [-10, 40], data: [{ model: 'A', r: -5, c: 9, m: 30 }] });
    expect(bounds(c)).toEqual(['−10', '−6', '−2', '8', '24', '40']);
    expect(steps(c)).toBe('245');
    const d = await mount({ scale: 'diverging', domain: [5, 40], data: [{ model: 'A', r: -5, c: 9, m: 30 }] });
    expect(bounds(d)).toEqual(['−50', '−30', '−10', '10', '30', '50']);
  });
  it('constant data takes the middle class, with one swatch and the value in the legend', async () => {
    const c = await mount({ data: [{ model: 'A', r: 5, c: 5, m: 5 }] });
    expect(steps(c)).toBe('333');
    expect(c.querySelectorAll('.sg-heatmap__swatch').length).toBe(1);
    expect(bounds(c)).toEqual(['5']);
  });
  it('one scale per column: each column classed on its own range, a legend in words, ranges in the tooltip and table', async () => {
    const c = await mount({ scaleBy: 'column' });
    expect(bounds(c)).toEqual(['Low', 'High']);
    expect(c.querySelector('.sg-heatmap__note')!.textContent).toBe('Scaled within each column');
    expect(c.querySelector('table thead')!.textContent).toBe('Reasoning (0–100)Coding (50–100)Maths (40–65)');
    /* Coding's 74 is in 70–80 on its own 50–100 scale (step 3); on the shared 0–100 scale it is in 60–80 (step 4) */
    expect(cells(c)[1].dataset.step).toBe('3');
    expect(cells(await mount())[1].dataset.step).toBe('4');
    fireEvent.pointerMove(cells(c)[1], { pointerType: 'mouse' });
    expect(c.querySelector('.sg-heatmap__tip')!.textContent).toBe('ACoding7450–100');
  });
  it('decimal bounds are exact: a value on a bound takes the class above it', async () => {
    const one = (v: number, p: Partial<HeatmapProps>) => mount({ ...p, columns: [{ key: 'r', label: 'R' }], data: [{ model: 'A', r: v }] });
    let c = await one(0.3, { domain: [0.1, 0.6] });
    expect(bounds(c)).toEqual(['0.1', '0.2', '0.3', '0.4', '0.5', '0.6']);
    expect(steps(c)).toBe('3');
    expect(steps(await one(0.29, { domain: [0.1, 0.6] }))).toBe('2');
    expect(steps(await one(0.1 + 0.2, { domain: [0.1, 0.6] }))).toBe('3');
    /* 0.3 and 0.8 read 0.3 … 0.8 in steps of 0.1 (0.3 / 0.1 is 2.9999999999999996, not 2) */
    c = await mount({ columns: [{ key: 'r', label: 'R' }], data: [{ model: 'A', r: 0.3 }, { model: 'B', r: 0.8 }] });
    expect(bounds(c)).toEqual(['0.3', '0.4', '0.5', '0.6', '0.7', '0.8']);
  });
  it('a diverging scale keeps its given ends and classes each arm from the exact centre', async () => {
    let c = await mount({ scale: 'diverging', domain: [-12.4, 12.4], columns: [{ key: 'r', label: 'R' }], data: [{ model: 'A', r: 2.49 }] });
    expect(bounds(c)).toEqual(['−12.4', '−7.44', '−2.48', '2.48', '7.44', '12.4']);
    expect(steps(c)).toBe('4');
    c = await mount({ scale: 'diverging', center: 50, domain: [20.25, 80.75], format: String, columns: [{ key: 'r', label: 'R' }], data: [{ model: 'A', r: 50 }] });
    expect([bounds(c)[0], bounds(c)[5]]).toEqual(['20.25', '80.75']);
    /* a fractional centre, by default: round steps of 5 out from it */
    c = await mount({ scale: 'diverging', center: 0.25, format: String, columns: [{ key: 'r', label: 'R' }], data: [{ model: 'A', r: 0.25 }, { model: 'B', r: 20.25 }] });
    expect(bounds(c)).toEqual(['-24.75', '-14.75', '-4.75', '5.25', '15.25', '25.25']);
  });
  it('extreme finite values end in bounds, never in a loop', async () => {
    const two = (lo: number, hi: number) => mount({ format: String, columns: [{ key: 'r', label: 'R' }], data: [{ model: 'A', r: lo }, { model: 'B', r: hi }] });
    expect(bounds(await two(0, Number.MIN_VALUE)).length).toBe(6);
    expect(new Set(bounds(await two(1e-24, 5e-24))).size).toBe(6);
    expect(bounds(await two(-Number.MAX_VALUE, Number.MAX_VALUE)).every((b) => b !== 'NaN')).toBe(true);
  });
  it('all gaps: no legend, the name says there is no data; no rows: a note and no tab stop', async () => {
    const c = await mount({ data: [{ model: 'A', r: null }] as HeatmapProps['data'] });
    expect(c.querySelector('.sg-heatmap__legend')).toBeNull();
    expect(c.querySelector('figure')!.getAttribute('aria-label')).toBe('Scores: no data');
    expect(steps(c)).toBe('---');
    const d = await mount({ data: [] });
    expect(d.querySelector('.sg-heatmap__none')!.textContent).toBe('No data');
    expect(plot(d).hasAttribute('tabindex')).toBe(false);
  });
});

describe('Heatmap cells', () => {
  it('a gap shows a dash and reads "No value" in the table', async () => {
    const c = await mount();
    expect(cells(c)[5].textContent).toBe('—');
    expect(c.querySelector('tbody tr:nth-child(2)')!.textContent).toBe('B7788No value');
  });
  it('writes the values only in columns where every one fits (valueLabels="auto")', async () => {
    W = 20;   /* 20 px less 8: two digits (13 px by the estimate) do not fit */
    const c = await mount();
    expect(cells(c).filter((e) => e.hasAttribute('data-bare')).length).toBe(8);
    W = 80;
    const d = await mount();
    expect(cells(d).some((e) => e.hasAttribute('data-bare'))).toBe(false);
    const e = await mount({ valueLabels: false });
    expect(cells(e).filter((x) => x.hasAttribute('data-bare')).length).toBe(8);
    expect(cells(e)[5].textContent).toBe('—');
  });
  it('a column format wins over the chart format; duplicate column keys are left out', async () => {
    const c = await mount({ format: (v) => `${v} pt`, columns: [{ key: 'r', label: 'R', format: (v) => `#${v}` }, { key: 'c', label: 'C' }, { key: 'r', label: 'again' }] });
    expect(cells(c).length).toBe(6);
    expect(cells(c).slice(0, 2).map((e) => e.textContent)).toEqual(['#10', '74 pt']);
  });
});

describe('Heatmap keys', () => {
  it('→ starts at the first cell, ← at the last; moves clamp at the edges; Home/End and Ctrl+Home/End; Escape clears', async () => {
    const c = await mount();
    const p = plot(c);
    fireEvent.keyDown(p, { key: 'ArrowLeft' });
    expect(activeCell(c)).toBe('2,2');
    fireEvent.keyDown(p, { key: 'Escape' });
    expect(activeCell(c)).toBeNull();
    fireEvent.keyDown(p, { key: 'ArrowRight' });
    expect(activeCell(c)).toBe('0,0');
    expect(live(c)).toBe('A, Reasoning: 10');
    fireEvent.keyDown(p, { key: 'ArrowUp' });
    expect(activeCell(c)).toBe('0,0');
    fireEvent.keyDown(p, { key: 'ArrowDown' });
    fireEvent.keyDown(p, { key: 'End' });
    expect(activeCell(c)).toBe('1,2');
    expect(live(c)).toBe('B, Maths: No value');
    fireEvent.keyDown(p, { key: 'Home' });
    expect(activeCell(c)).toBe('1,0');
    fireEvent.keyDown(p, { key: 'End', ctrlKey: true });
    expect(activeCell(c)).toBe('2,2');
    fireEvent.keyDown(p, { key: 'Home', metaKey: true });
    expect(activeCell(c)).toBe('0,0');
    /* the active cell's row and column names are marked, and the tooltip shows it */
    expect(c.querySelector('.sg-heatmap__row[data-on]')!.textContent).toBe('A');
    expect(c.querySelector('.sg-heatmap__col[data-on]')!.textContent).toBe('Reasoning');
    expect(c.querySelector('.sg-heatmap__tip')!.textContent).toBe('AReasoning10');
    fireEvent.blur(p);
    expect(activeCell(c)).toBeNull();
  });
  it('right to left: ← moves toward the end of the row', async () => {
    const c = await mount({}, 'rtl');
    const p = plot(c);
    fireEvent.keyDown(p, { key: 'ArrowRight' });
    expect(activeCell(c)).toBe('2,2');
    fireEvent.keyDown(p, { key: 'Home' });
    fireEvent.keyDown(p, { key: 'ArrowLeft' });
    expect(activeCell(c)).toBe('2,1');
  });
  it('the pointer shows a cell without announcing it; a tap shows it and a second tap hides it', async () => {
    const c = await mount();
    fireEvent.pointerMove(cells(c)[4], { pointerType: 'mouse' });
    expect(activeCell(c)).toBe('1,1');
    expect(live(c)).toBe('');
    fireEvent.pointerLeave(plot(c), { pointerType: 'mouse' });
    expect(activeCell(c)).toBeNull();
    /* a stationary tap: pointerdown and click, no pointermove */
    fireEvent.pointerDown(cells(c)[3], { pointerType: 'touch' });
    fireEvent.click(cells(c)[3]);
    expect(activeCell(c)).toBe('1,0');
    fireEvent.pointerDown(cells(c)[3], { pointerType: 'touch' });
    fireEvent.click(cells(c)[3]);
    expect(activeCell(c)).toBeNull();
    /* a mouse click does not toggle */
    fireEvent.pointerDown(cells(c)[3], { pointerType: 'mouse' });
    fireEvent.click(cells(c)[3]);
    expect(activeCell(c)).toBeNull();
  });
  it('hover details stay while the pointer is on them, and Escape puts them away with the focus elsewhere', async () => {
    const c = await mount();
    fireEvent.pointerMove(cells(c)[4], { pointerType: 'mouse' });
    const tip = c.querySelector<HTMLElement>('.sg-heatmap__tip')!;
    fireEvent.pointerLeave(plot(c), { pointerType: 'mouse', relatedTarget: tip });
    expect(activeCell(c)).toBe('1,1');
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(activeCell(c)).toBeNull();
    /* not back on the same cell; back on another */
    fireEvent.pointerMove(cells(c)[4], { pointerType: 'mouse' });
    expect(activeCell(c)).toBeNull();
    fireEvent.pointerMove(cells(c)[5], { pointerType: 'mouse' });
    expect(activeCell(c)).toBe('1,2');
    fireEvent.pointerLeave(c.querySelector<HTMLElement>('.sg-heatmap__tip')!, { pointerType: 'mouse', relatedTarget: document.body });
    expect(activeCell(c)).toBeNull();
  });
  it('only keys speak: new data does not repeat the announcement, and a key at an edge says it again', async () => {
    const r = render(<Heatmap {...base} />);
    await act(async () => {});
    const c = r.container;
    fireEvent.keyDown(plot(c), { key: 'ArrowRight' });
    expect(live(c)).toBe('A, Reasoning: 10');
    fireEvent.keyDown(plot(c), { key: 'ArrowLeft' });
    expect(live(c)).toBe('A, Reasoning: 10\u00a0');
    r.rerender(<Heatmap {...base} data={[{ ...data[0], r: 11 }, ...data.slice(1)]} />);
    expect(live(c)).toBe('A, Reasoning: 10\u00a0');
  });
  it('lets go of a cell the data no longer has', async () => {
    const r = render(<Heatmap {...base} />);
    await act(async () => {});
    fireEvent.keyDown(plot(r.container), { key: 'ArrowLeft' });
    expect(activeCell(r.container)).toBe('2,2');
    r.rerender(<Heatmap {...base} data={data.slice(0, 1)} />);
    expect(activeCell(r.container)).toBeNull();
  });
});

describe('Heatmap on the server and in Korean', () => {
  it('the server writes the whole matrix, the legend and the table; the page hydrates without a mismatch', async () => {
    const html = renderToString(<Heatmap {...base} />);
    expect(html).toContain('sg-heatmap__cell');
    expect(html).toContain('<table>');
    expect((html.match(/data-bare=""/g) ?? []).length).toBe(8);   /* labels wait for their room */
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    const errors: unknown[] = [];
    const first = host.querySelector('.sg-heatmap__cell');
    await act(async () => { hydrateRoot(host, <Heatmap {...base} />, { onRecoverableError: (e) => errors.push(e) }); });
    await act(async () => {});
    expect(errors).toEqual([]);
    expect(host.querySelector('.sg-heatmap__cell')).toBe(first);
    host.remove();
  });
  it('Korean words from the locale, the hint read with the plot', async () => {
    const r = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Heatmap {...base} scaleBy="column" /></ThemeProvider>);
    await act(async () => {});
    const c = r.container;
    expect(bounds(c)).toEqual(['낮음', '높음']);
    const p = plot(c);
    expect(c.querySelector(`#${p.getAttribute('aria-describedby')}`)!.textContent).toBe('방향키로 칸을 읽습니다');
    fireEvent.keyDown(p, { key: 'End', ctrlKey: true });
    expect(live(c)).toBe('C, Maths: 40');
    fireEvent.keyDown(p, { key: 'ArrowUp' });
    expect(live(c)).toBe('B, Maths: 값 없음');
  });
});

describe('the scale at the ends of what a number holds (heat-scale)', () => {
  it('classes a few units wide at a large offset stay apart', () => {
    for (const scale of ['sequential', 'diverging'] as const) {
      const b = bandsFor([1e12, 1e12 + 5], scale, 1e12 + 2.5, [1e12, 1e12 + 5])!;
      expect([classOf(1e12, b), classOf(1e12 + 2.5, b), classOf(1e12 + 5, b)]).toEqual([0, 2, 4]);
    }
  });
  it('a bound on a value classes it by that bound; round bounds have no float noise', () => {
    expect(classOf(1e12 + 3, bandsFor([1e12 + 3], 'sequential', 0, [1e12 + 2, 1e12 + 7])!)).toBe(1);
    expect(bandsFor([0, 3, 6], 'diverging', 3, null)).toEqual({ b: [-2, 0, 2, 4, 6, 8] });
    expect(bandsFor([0], 'sequential', 0, [-0.3, 1.2])).toEqual({ b: [-0.3, 0, 0.3, 0.6, 0.9, 1.2] });
    expect(bandsFor([0], 'sequential', 0, [-10, 2.5])).toEqual({ b: [-10, -7.5, -5, -2.5, 0, 2.5] });
    const b = bandsFor([1], 'sequential', 0, [1e12 + 0.0001, 1e12 + 0.0002])!;
    expect('b' in b && b.b.every((v, i) => !i || v >= b.b[i - 1])).toBe(true);
  });
  it('the centre is neutral however uneven the two sides', () => {
    for (const d of [[-1e10, 1], [-1, 1e10], [-1e12, 1]] as [number, number][]) expect(classOf(0, bandsFor([0], 'diverging', 0, d)!)).toBe(2);
  });
  it('a centre near the largest number: finite bounds, not one class for all', () => {
    for (const v of [[0, 1e308], [-1e308, 1e308], [0, 1.1e308]]) {
      const b = bandsFor(v, 'diverging', 1e308, null)!;
      expect('b' in b && b.b.every(Number.isFinite)).toBe(true);
      expect([classOf(v[0], b), classOf(1e308, b)]).toEqual([0, 2]);
    }
  });
  it('the largest numbers about a centre: finite bounds, a class each', () => {
    const M = Number.MAX_VALUE, b = bandsFor([-M, 0, M], 'diverging', 0, null)!;
    expect('b' in b && b.b.every(Number.isFinite)).toBe(true);
    expect([-M, 0, M].map((v) => classOf(v, b))).toEqual([0, 2, 4]);
  });
});
