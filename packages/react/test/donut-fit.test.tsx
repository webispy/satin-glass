/* DonutChart's centre: the total is set smaller when it is wider than the ring's hole. jsdom lays nothing out, so the
   width comes from a stub: 5 px a character at 24 px. */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { DonutChart } from '../src';

const data = [{ label: 'A', value: 1 }, { label: 'B', value: 1 }];
const px = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-donut__value')!.style.fontSize;
const pick = (c: HTMLElement) => fireEvent.keyDown(c.querySelector('.sg-donut__ring')!, { key: 'ArrowRight' });
let css: HTMLStyleElement;

beforeEach(() => {
  css = document.head.appendChild(document.createElement('style'));
  css.textContent = '.sg-donut__value { font-size: 24px; }';
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return (this.textContent ?? '').length * 5; });
});
afterEach(() => { cleanup(); css.remove(); vi.restoreAllMocks(); });

describe('DonutChart: the centre fits the hole', () => {
  it('leaves a total that fits alone, and sets a wide one smaller, 12 px at the least', () => {
    const { container, rerender } = render(<DonutChart aria-label="Share" data={data} centerValue="12" />);
    expect(px(container)).toBe('');
    rerender(<DonutChart aria-label="Share" data={data} centerValue={'9'.repeat(30)} />);
    expect(parseFloat(px(container))).toBeCloseTo(24 * 111.25 / 150, 0);
    rerender(<DonutChart aria-label="Share" data={data} centerValue={'9'.repeat(200)} />);
    expect(px(container)).toBe('12px');
  });
  it('shows a share no larger than the total, until the ring changes', () => {
    const { container, rerender } = render(<DonutChart aria-label="Share" data={data} centerValue={'9'.repeat(30)} />);
    const total = px(container);
    pick(container);
    expect(container.querySelector('.sg-donut__value')!.textContent).toBe('50%');
    expect(px(container)).toBe(total);
    rerender(<DonutChart aria-label="Share" data={data} size={320} centerValue={'9'.repeat(30)} />);
    expect(px(container)).toBe('');
  });
  it('drops the cap when the total changes under a selected slice, with centerValue null too', () => {
    const format = (v: number) => (v > 100 ? '9'.repeat(100) : String(v));
    const { container, rerender } = render(<DonutChart aria-label="Share" data={data.map((d) => ({ ...d, value: 100 }))} centerValue={null} format={format} />);
    expect(px(container)).toBe('12px');
    pick(container);
    expect(px(container)).toBe('12px');
    rerender(<DonutChart aria-label="Share" data={data} centerValue={null} format={format} />);
    expect(px(container)).toBe('');
  });
  it("leaves the app's own node to the app", () => {
    const { container } = render(<DonutChart aria-label="Share" data={data} centerValue={<b>{'9'.repeat(30)}</b>} />);
    expect(px(container)).toBe('');
    expect(container.querySelector('.sg-donut__value')!.matches('.sg-donut__value--custom')).toBe(true);
  });
});
