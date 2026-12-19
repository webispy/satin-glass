/* A Menu or Popover given another placement while it is open goes to that side (#607 R-204). jsdom lays nothing out:
   the anchor is 80 by 30 at (400, 300), the panel 100 by 50, the view 1024 by 768. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState, type ReactNode } from 'react';
import { Menu, MenuItem, Popover } from '../src';
import type { Placement } from '@satin-glass/core';

let frames: FrameRequestCallback[] = [], top = 300, side: DOMRect | null = null, rim = 0;
beforeEach(() => {
  frames = []; top = 300; side = null; rim = 0;
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => frames.push(f));
  const box = Element.prototype.getBoundingClientRect, rects = Element.prototype.getClientRects;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return this.id === 'anchor' ? new DOMRect(400, top, 80, 30) : this.id === 'side' && side ? side : box.call(this); });
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) { return this.id === 'anchor' ? ([this.getBoundingClientRect()] as unknown as DOMRectList) : rects.call(this); });
  /* the scroll area #side has a border of `rim` */
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(function (this: Element) { return this.id === 'side' && side ? side.width - 2 * rim : this === document.documentElement ? 1024 : 0; });
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(function (this: Element) { return this.id === 'side' && side ? side.height - 2 * rim : this === document.documentElement ? 768 : 0; });
  vi.spyOn(Element.prototype, 'clientTop', 'get').mockImplementation(function (this: Element) { return this.id === 'side' ? rim : 0; });
  vi.spyOn(Element.prototype, 'clientLeft', 'get').mockImplementation(function (this: Element) { return this.id === 'side' ? rim : 0; });
  const panel = (e: HTMLElement) => e.id === 'panel';
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return panel(this) ? 100 : 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return panel(this) ? 50 : 0; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const run = () => act(() => { for (let k = 0; k < 5 && frames.length; k++) frames.splice(0).forEach((f) => f(0)); });
const Page = ({ children }: { children: (a: HTMLElement) => ReactNode }) => {
  const [a, set] = useState<HTMLElement | null>(null);
  return <><button id="anchor" ref={set}>open</button>{a && children(a)}</>;
};
const at = () => { const p = document.getElementById('panel')!; return [p.dataset.side, parseFloat(p.style.left), parseFloat(p.style.top)]; };

it.each(['Menu', 'Popover'] as const)('a %s goes to the side asked for, and stays there on a resize', (what) => {
  const close = vi.fn();
  const ui = (w: Placement) => <Page>{(a) => (what === 'Menu' ? <Menu id="panel" open onClose={close} anchor={a} placement={w} aria-label="p"><MenuItem>x</MenuItem></Menu> : <Popover id="panel" open onClose={close} anchor={a} placement={w} aria-label="p">x</Popover>)}</Page>;
  const { rerender } = render(ui('bottom-start'));
  run();
  expect(at()).toEqual(['bottom', 400, 338]);
  rerender(ui('top-end'));
  run();
  expect(at()).toEqual(['top', 380, 242]);
  act(() => { fireEvent(window, new Event('resize')); });
  run();
  expect(at()).toEqual(['top', 380, 242]);
  rerender(ui('bottom-start'));
  run();
  expect(at()).toEqual(['bottom', 400, 338]);
  expect(close).not.toHaveBeenCalled();
});
it('no room on the side asked for: the other side, as at opening', () => {
  top = 20;
  const ui = (w: Placement) => <Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page>;
  const { rerender } = render(ui('bottom-start'));
  run();
  rerender(ui('top-start'));
  run();
  expect(at()[0]).toBe('bottom');
});
it('against a point', () => {
  const point = new DOMRect(400, 300, 0, 0);
  const ui = (w: Placement) => <Menu id="panel" open onClose={() => {}} anchor={point} placement={w} aria-label="p"><MenuItem>x</MenuItem></Menu>;
  const { rerender } = render(ui('bottom-start'));
  run();
  expect(at()).toEqual(['bottom', 400, 308]);
  rerender(ui('top-start'));
  run();
  expect(at()).toEqual(['top', 400, 242]);
});
it('changed with a new point in the same render: both', () => {
  const ui = (w: Placement, y: number) => <Menu id="panel" open onClose={() => {}} anchor={new DOMRect(400, y, 0, 0)} placement={w} aria-label="p"><MenuItem>x</MenuItem></Menu>;
  const { rerender } = render(ui('bottom-start', 300));
  run();
  rerender(ui('top-start', 500));
  run();
  expect(at()).toEqual(['top', 400, 442]);
  expect(screen.getByRole('menu')).toBeTruthy();
});
it('changed while its anchor is out of the view: on the side asked for once it is back', () => {
  const ui = (w: Placement) => <Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page>;
  const { rerender } = render(ui('bottom-start'));
  run();
  top = -400;
  act(() => { fireEvent.scroll(document); });
  run();
  rerender(ui('top-start'));
  run();
  expect(at()).toEqual(['bottom', 400, -362]);   /* out of sight: as it was, against its anchor */
  top = 300;
  act(() => { fireEvent.scroll(document); });
  run();
  expect(at()).toEqual(['top', 400, 242]);
});
it('a point out of the view: on the side asked for', () => {
  const point = new DOMRect(400, 300, 0, 0);
  const ui = (w: Placement) => <Menu id="panel" open onClose={() => {}} anchor={point} placement={w} aria-label="p"><MenuItem>x</MenuItem></Menu>;
  const { rerender } = render(ui('bottom-start'));
  run();
  Object.defineProperty(window, 'scrollY', { value: 900, configurable: true });
  rerender(ui('top-start'));
  run();
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
  expect(at()).toEqual(['top', 400, 242]);
});
it('clipped by the edges of the scroll area it is inside now, not of the one it opened in', () => {
  side = new DOMRect(300, 100, 200, 500);
  const ui = (w: Placement) => <div id="side" style={{ overflow: 'auto' }}><Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page></div>;
  const { rerender } = render(ui('bottom-start'));
  run();
  rerender(ui('right-start'));
  run();
  expect(at()).toEqual(['right', 488, 300]);
  expect(document.getElementById('panel')!.style.clipPath).toBe('');
});
it.each(['right-start', 'top-start', 'bottom-end'] as const)('hidden with its anchor by a scroll area, then %s: hidden until the anchor is back, then there', (to) => {
  side = new DOMRect(300, 200, 400, 500);
  const ui = (w: Placement) => <div id="side" style={{ overflow: 'auto' }}><Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page></div>;
  const hidden = () => document.getElementById('panel')!.style.visibility;
  const scrollTo = (y: number) => { top = y; act(() => { fireEvent.scroll(document.getElementById('side')!); }); run(); };
  const { rerender } = render(ui('bottom-start'));
  run();
  scrollTo(100);
  expect(hidden()).toBe('hidden');
  rerender(ui(to));
  run();
  expect(hidden()).toBe('hidden');
  scrollTo(300);
  expect(hidden()).toBe('');
  expect(at()).toEqual({ 'right-start': ['right', 488, 300], 'top-start': ['top', 400, 242], 'bottom-end': ['bottom', 380, 338] }[to]);
});
it('a panel opened past the edge of its scroll area, its anchor scrolled out there: not back by itself on another side', () => {
  side = new DOMRect(300, 100, 400, 300); top = 120;
  const ui = (w: Placement) => <div id="side" style={{ overflow: 'auto' }}><Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page></div>;
  const { rerender } = render(ui('top-start'));
  run();
  expect(at()).toEqual(['top', 400, 62]);
  top = 10;
  act(() => { fireEvent.scroll(document.getElementById('side')!); });
  run();
  rerender(ui('bottom-start'));
  run();
  expect(at()[0]).toBe('top');
});
it('changed while out of sight, and a window resize brings the anchor back: on the side asked for', () => {
  const ui = (w: Placement) => <Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page>;
  const { rerender } = render(ui('bottom-start'));
  run();
  top = -400;
  act(() => { fireEvent.scroll(document); });
  run();
  rerender(ui('top-start'));
  run();
  top = 300;
  act(() => { fireEvent(window, new Event('resize')); });
  run();
  expect(at()).toEqual(['top', 400, 242]);
});
it('changed while out of sight, and its scroll area made larger shows the anchor: on the side asked for', () => {
  const seen = new Map<Element, () => void>();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: () => void) {}
    observe(el: Element) { seen.set(el, this.cb); }
    unobserve() {}
    disconnect() {}
  });
  side = new DOMRect(300, 200, 400, 500);
  const ui = (w: Placement) => <div id="side" style={{ overflow: 'auto' }}><Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page></div>;
  const { rerender } = render(ui('bottom-start'));
  run();
  top = 100;
  act(() => { fireEvent.scroll(document.getElementById('side')!); });
  run();
  rerender(ui('right-start'));
  run();
  side = new DOMRect(300, 50, 400, 650);
  act(() => { seen.get(document.getElementById('side')!)!(); });
  run();
  expect(at()).toEqual(['right', 488, 100]);
  expect(document.getElementById('panel')!.style.visibility).toBe('');
  vi.unstubAllGlobals();
});
it('behind the border of its scroll area is out of sight; fixed to the view, the area does not clip it', () => {
  side = new DOMRect(300, 100, 400, 400); rim = 40;
  const ui = (w: Placement, fixed = false) => <div id="side" style={{ overflow: 'auto' }}><div ref={(e) => { const b = e?.querySelector<HTMLElement>('#anchor'); if (b) b.style.position = fixed ? 'fixed' : ''; }}><Page>{(a) => <Popover id="panel" open onClose={() => {}} anchor={a} placement={w} aria-label="p">x</Popover>}</Page></div></div>;
  const one = render(ui('bottom-start'));
  run();
  top = 105;   /* 105 to 135; the border reaches 140 */
  act(() => { fireEvent.scroll(document.getElementById('side')!); });
  run();
  one.rerender(ui('right-start'));
  run();
  expect(at()[0]).toBe('bottom');
  one.unmount();
  top = 600;   /* below the area, and in the view */
  const two = render(ui('top-start', true));
  run();
  act(() => { fireEvent(window, new Event('resize')); });
  run();
  two.rerender(ui('right-start', true));
  run();
  expect(at()[0]).toBe('right');
  two.unmount();
  /* held by an ancestor with a transform, not by the view: the area hides it */
  const held = vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.id === 'anchor' ? this.parentElement : null; });
  const three = render(ui('top-start', true));
  run();
  three.rerender(ui('right-start', true));
  run();
  expect(at()[0]).toBe('top');
  three.unmount();
  /* held by one around the area: the area does not hide it */
  held.mockImplementation(function (this: HTMLElement) { return this.id === 'anchor' ? document.getElementById('side')!.parentElement : null; });
  const four = render(ui('top-start', true));
  run();
  four.rerender(ui('right-start', true));
  run();
  expect(at()[0]).toBe('right');
  held.mockRestore();
});
