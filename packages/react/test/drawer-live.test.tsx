/* A Drawer whose side or grip changes while it is open (#602 R-159): the drags are those of the side it is on now.
   jsdom has no layout: the panel is 400 px each way (a resizable one as tall as its --_h), the screen 800 px tall. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Drawer } from '../src';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 400);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('sg-drawer')) return parseFloat(this.style.getPropertyValue('--_h')) || 400;
    if (this.classList.contains('sg-drawer__header')) return 56;
    if (this.classList.contains('sg-drawer__grip')) return 12;
    return parseFloat(this.style.height) || 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-drawer-wrap') ? 800 : 0; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const at = (x: number, y: number) => ({ pointerId: 1, button: 0, pointerType: 'touch', clientX: x, clientY: y });
const dragBy = (el: Element, dx: number, dy: number, up = true) => {
  fireEvent.pointerDown(el, at(300, 300));
  for (let k = 1; k <= 4; k++) fireEvent.pointerMove(window, at(300 + (dx * k) / 4, 300 + (dy * k) / 4));
  if (up) fireEvent.pointerUp(window, at(300 + dx, 300 + dy));
};
const header = () => screen.getByRole('dialog').querySelector('.sg-drawer__title')!;
const pad = () => { document.querySelector<HTMLElement>('.sg-drawer-wrap')!.style.padding = '0px'; };
const ui = (onClose: () => void, p: object) => <Drawer {...(p as { side: 'end' })} open onClose={onClose} title="Log">body</Drawer>;

describe('a Drawer changed while open', () => {
  it('moved to the bottom: dismissed downwards, not sideways', () => {
    const close = vi.fn();
    const { rerender } = render(ui(close, { side: 'end' }));
    rerender(ui(close, { side: 'bottom' }));
    dragBy(header(), 250, 0);
    expect(close).not.toHaveBeenCalled();
    dragBy(header(), 0, 250);
    expect(close).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledWith('swipe');
  });
  it('moved to the other edge: dismissed towards that one', () => {
    const close = vi.fn();
    const { rerender } = render(ui(close, { side: 'end' }));
    rerender(ui(close, { side: 'start' }));
    dragBy(header(), 250, 0);
    expect(close).not.toHaveBeenCalled();
    dragBy(header(), -250, 0);
    expect(close).toHaveBeenCalledWith('swipe');
  });
  it.each([{ side: 'end' }, { side: 'bottom' }] as const)('made resizable at the bottom from %o: the new grip drags, and says its height', (from) => {
    const heights: number[] = [];
    const to = { side: 'bottom', resizable: true, height: '300px', minHeight: '200px', maxHeight: '600px', onHeightChange: (h: number) => heights.push(h) } as const;
    const { rerender } = render(ui(() => {}, { ...from, height: '300px' }));
    pad();
    rerender(ui(() => {}, to));
    const grip = screen.getByRole('separator');
    expect(grip.getAttribute('aria-valuenow')).toBe('300');
    dragBy(grip, 0, -100);
    expect(heights).toEqual([400]);
  });
  it('changed under a drag: the drag ends without dismissing, and leaves no offset', () => {
    const close = vi.fn();
    const { rerender } = render(ui(close, { side: 'end' }));
    dragBy(header(), 250, 0, false);
    expect(screen.getByRole('dialog').style.transform).not.toBe('');
    const animate = vi.spyOn(Element.prototype, 'animate');
    rerender(ui(close, { side: 'bottom' }));
    expect(screen.getByRole('dialog').style.transform).toBe('');
    expect(animate).not.toHaveBeenCalled();   /* no spring along the side it was on */
    fireEvent.pointerUp(window, at(550, 300));
    expect(close).not.toHaveBeenCalled();
  });
  it('closed and opened again after a change: one set of drags', () => {
    const close = vi.fn();
    const { rerender } = render(ui(close, { side: 'end' }));
    rerender(ui(close, { side: 'bottom' }));
    rerender(<Drawer open={false} onClose={close} title="Log" side="bottom">body</Drawer>);
    rerender(ui(close, { side: 'bottom' }));
    dragBy(header(), 0, 250);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
