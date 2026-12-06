/* BarChart's category labels: thinned by the widest label, so long names do not run into each other. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { BarChart } from '../src';

/* without a ResizeObserver the chart lays out to its fallback width (480 px) */
let RO: unknown;
beforeEach(() => { RO = (globalThis as any).ResizeObserver; delete (globalThis as any).ResizeObserver; });
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); });
const shown = (c: HTMLElement) => [...c.querySelectorAll('text[data-xl]')].filter((t) => t.getAttribute('display') !== 'none').map((t) => t.textContent);
const series = [{ key: 'v', label: 'Value' }];

describe('BarChart category labels', () => {
  it('short labels: one per 64 px, as before', async () => {
    const data = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').map((m, i) => ({ m, v: i + 1 }));
    const { container } = render(<BarChart aria-label="T" data={data} x="m" series={series} />);
    await act(async () => {});
    expect(shown(container)).toEqual(['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Nov']);
  });
  it('long labels: as many as their width leaves room for, evenly', async () => {
    const data = Array.from({ length: 10 }, (_, i) => ({ m: `configuration number ${i} · long name`, v: i + 1 }));
    const { container } = render(<BarChart aria-label="T" data={data} x="m" series={series} />);
    await act(async () => {});
    const s = shown(container);
    expect(s.length).toBeGreaterThan(0);
    expect(s.length).toBeLessThanOrEqual(2);
    expect(s[0]).toBe(data[0].m);
  });
});

describe('BarChart category labels, measured', () => {
  it('in the tick\'s own font, digits as 0 (tabular figures), once per data and font, not on hover', async () => {
    const calls: [string, string][] = [];
    class Ctx { font = ''; letterSpacing = '0px'; measureText(t: string) { calls.push([`${this.font}|${this.letterSpacing}`, t]); return { width: t.length * 20 } as TextMetrics; } }
    (globalThis as any).CanvasRenderingContext2D = Ctx; (document.defaultView as any).CanvasRenderingContext2D = Ctx;
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function () { return new Ctx() as any; } as any;
    try {
      /* 20 px a character: "Q1 2026" is 140 px, so 152 px a label: two of five fit in the fallback width */
      /* a fresh module: the canvas found missing by the tests above is remembered per document */
      vi.resetModules();
      const { BarChart } = await import('../src');
      const data = ['Q1 2026', 'Q2 2026', 'Q3 2026', 'Q4 2026', 'Q1 2027'].map((m, i) => ({ m, v: i + 1 }));
      const css = document.head.appendChild(document.createElement('style'));
      css.textContent = 'text[data-xl] { font-family: Distinct; font-weight: 700; font-size: 13px; letter-spacing: 1px }';
      const { container } = render(<BarChart aria-label="T" data={data} x="m" series={series} />);
      await act(async () => {});
      /* the category labels' font, not the value axis' */
      expect(calls.length).toBeGreaterThan(0);
      expect(calls.at(-1)![0]).toMatch(/700 13px Distinct\|1px$/);
      expect(calls.every(([, t]) => !/[1-9]/.test(t))).toBe(true);
      /* 20 px a character (the stub): 152 px a label, a stride of three */
      expect(shown(container)).toEqual(['Q1 2026', 'Q4 2026']);
      const n = calls.length;
      fireEvent.pointerMove(container.querySelector('.sg-chart__plot')!, { clientX: 200 });
      await act(async () => {});
      expect(container.querySelector('.sg-chart__tip')).not.toBeNull();
      expect(calls.length).toBe(n);
      css.remove();
      /* a chart without spacing after one with it: 'normal' is written as 0px, not left at the last chart's */
      cleanup();
      render(<BarChart aria-label="T" data={data.slice(0, 4)} x="m" series={series} />);
      await act(async () => {});
      expect(calls.at(-1)![0]).toMatch(/\|0px$/);
    } finally {
      HTMLCanvasElement.prototype.getContext = orig;
      delete (globalThis as any).CanvasRenderingContext2D; delete (document.defaultView as any).CanvasRenderingContext2D;
    }
  });
});
