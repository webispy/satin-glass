/* R-175: a Switch whose size changes while its thumb is moving measures again once the thumb settles, and the thumb
   ends at the new track's end */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';
import { Switch } from '../src';

const size = { W: 51, T: 27 };
let resized: (() => void) | null = null;
/* the observer that watches the switch itself (others, such as the glass light's, are left alone) */
class RO {
  constructor(private cb: ResizeObserverCallback) {}
  observe(el: Element) { if (el.getAttribute('role') === 'switch') resized = () => this.cb([], this as unknown as ResizeObserver); }
  unobserve() {} disconnect() {}
}
beforeEach(() => {
  size.W = 51; size.T = 27;
  vi.stubGlobal('ResizeObserver', RO);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'switch' ? size.W : 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-switch__thumb') ? size.T : 0; });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); resized = null; });

const edges = () => {
  const th = document.querySelector<HTMLElement>('.sg-switch__thumb')!;
  return [parseFloat(th.style.getPropertyValue('--sg-sw-l')), parseFloat(th.style.getPropertyValue('--sg-sw-r'))];
};
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 1500)));

describe('a Switch resized while its thumb moves', () => {
  it('ends with the thumb at the end of the new track, its new size', async () => {
    render(<Switch aria-label="Wi-Fi" />);
    expect(edges()).toEqual([2, 29]);
    fireEvent.click(screen.getByRole('switch'));
    /* a smaller switch (size="sm", or the layout) while the thumb is on its way */
    size.W = 40; size.T = 20;
    resized?.();
    /* on the new rail from now on, not only once it settles */
    for (let i = 0; i < 12; i++) { const [l, r] = edges(); expect(l).toBeGreaterThanOrEqual(2); expect(r).toBeLessThanOrEqual(38); await act(() => new Promise<void>((done) => setTimeout(done, 20))); }
    await settle();
    expect(edges()).toEqual([40 - 2 - 20, 40 - 2]);
  });
  it('dragged, keeps the thumb under the finger and the side it is on', () => {
    const change = vi.fn();
    render(<Switch aria-label="Wi-Fi" onChange={change} />);
    const b = screen.getByRole('switch');
    const at = (x: number) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true, clientX: x, clientY: 0 });
    fireEvent.pointerDown(b, at(5));
    fireEvent.pointerMove(b, at(40));
    expect(b.dataset.drag).toBe('on');
    size.W = 40; size.T = 20;
    act(() => resized?.());
    expect(edges()[1]).toBe(38);
    expect(b.dataset.drag).toBe('on');
    fireEvent.pointerUp(b, at(40));
    expect(change).toHaveBeenCalledWith(true);
  });
  it('dragged past the end, then given a longer track: goes on from where it is', () => {
    render(<Switch aria-label="Wi-Fi" />);
    const b = screen.getByRole('switch');
    const at = (x: number) => ({ pointerId: 1, pointerType: 'mouse', button: 0, buttons: 1, isPrimary: true, clientX: x, clientY: 0 });
    const mid = () => (edges()[0] + edges()[1]) / 2;
    fireEvent.pointerDown(b, at(5));
    fireEvent.pointerMove(b, at(60));
    size.W = 80;
    act(() => resized?.());
    const was = mid();
    fireEvent.pointerMove(b, at(58));
    expect(mid()).toBeCloseTo(was - 2, 1);
    fireEvent.pointerUp(b, at(58));
  });
  it('held down, keeps the thumb\'s reach on the new track', async () => {
    render(<Switch aria-label="Wi-Fi" />);
    const b = screen.getByRole('switch');
    fireEvent.pointerDown(b, { pointerId: 1, button: 0, buttons: 1, isPrimary: true, clientX: 5, clientY: 5 });
    await settle();
    const reach = edges()[1] - 29;
    expect(reach).toBeGreaterThan(0);
    size.W = 40; size.T = 20;
    resized?.();
    expect(edges()).toEqual([2, 22 + reach]);
    fireEvent.pointerUp(b, { pointerId: 1, button: 0, isPrimary: true, clientX: 5, clientY: 5 });
  });
  it('at rest, follows a resize at once, as before', async () => {
    render(<Switch aria-label="Wi-Fi" defaultChecked />);
    await settle();
    expect(edges()).toEqual([22, 49]);
    size.W = 40; size.T = 20;
    resized?.();
    expect(edges()).toEqual([18, 38]);
  });
});
