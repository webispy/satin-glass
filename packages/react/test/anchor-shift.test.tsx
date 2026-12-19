/* An open Menu or Popover goes with its anchor when the layout around it moves it and its size stays (#602 R-037):
   something before it in the page grew. jsdom lays nothing out: the anchor's box is given, and the observers' reports
   are the test's. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { Menu, MenuItem, Popover } from '../src';

let top = 100, left = 200, size = { w: 0, h: 0 }, grown = 0, frames: FrameRequestCallback[] = [];
const seen = new Map<Element, Set<() => void>>();
beforeEach(() => {
  top = 100; left = 200; size = { w: 0, h: 0 }; grown = 0; frames = []; seen.clear();
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: () => void) {}
    observe(el: Element) { if (!seen.has(el)) seen.set(el, new Set()); seen.get(el)!.add(this.cb); }
    unobserve(el: Element) { seen.get(el)?.delete(this.cb); }
    disconnect() { seen.forEach((s) => s.delete(this.cb)); }
  });
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => frames.push(f));
  const box = Element.prototype.getBoundingClientRect, rects = Element.prototype.getClientRects;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) { return this.id === 'anchor' ? new DOMRect(left, top, 80, 30)
    /* a button in the popover, drawn where the popover is */
    : this.id === 'inner' ? new DOMRect(parseFloat(this.closest<HTMLElement>('[role=dialog]')!.style.left) + 10 - grown, parseFloat(this.closest<HTMLElement>('[role=dialog]')!.style.top) + 10, 80, 30) : box.call(this); });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'menu' ? size.w : 0; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'menu' ? size.h : 0; });
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) { return this.id === 'anchor' || this.id === 'inner' ? ([this.getBoundingClientRect()] as unknown as DOMRectList) : rects.call(this); });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
const run = () => act(() => { for (let k = 0; k < 5 && frames.length; k++) frames.splice(0).forEach((f) => f(0)); });

it.each(['Menu', 'Popover'] as const)('a %s follows an anchor pushed down by what is before it', (what) => {
  const close = vi.fn();
  const App = () => {
    const [a, set] = useState<HTMLElement | null>(null);
    return <section id="far"><div><button id="anchor" ref={set}>open</button></div>
      {a && (what === 'Menu' ? <Menu open onClose={close} anchor={a} aria-label="p"><MenuItem>x</MenuItem></Menu> : <Popover open onClose={close} anchor={a} aria-label="p"><button>x</button></Popover>)}</section>;
  };
  render(<App />);
  run();
  const p = screen.getByRole(what === 'Menu' ? 'menu' : 'dialog'), at = () => [parseFloat(p.style.left), parseFloat(p.style.top)];
  const [x, y] = at();
  expect([x, y].every(Number.isFinite)).toBe(true);
  const report = () => { act(() => { seen.get(document.getElementById('far')!)?.forEach((f) => f()); }); run(); };
  top = 160;
  report();
  expect(at()).toEqual([x, y + 60]);
  top = 100;
  report();
  expect(at()).toEqual([x, y]);
  expect(close).not.toHaveBeenCalled();
});

const at = (p: HTMLElement) => [parseFloat(p.style.left), parseFloat(p.style.top)];
/* the observers' reports for these, in one delivery; the frame is drawn after it */
const deliver = (...els: Element[]) => { act(() => { els.forEach((el) => seen.get(el)?.forEach((f) => f())); }); run(); };
const Page = ({ children }: { children: (a: HTMLElement) => ReactNode }) => {
  const [a, set] = useState<HTMLElement | null>(null);
  return <section id="far"><div><button id="anchor" ref={set}>open</button></div>{a && children(a)}</section>;
};
const far = () => document.getElementById('far')!;

it('a menu opened from a popover goes with it', () => {
  const Inner = () => { const [b, set] = useState<HTMLElement | null>(null); return <><button id="inner" ref={set}>more</button>{b && <Menu open onClose={() => {}} anchor={b} aria-label="m"><MenuItem>x</MenuItem></Menu>}</>; };
  render(<Page>{(a) => <Popover open onClose={() => {}} anchor={a} aria-label="p"><Inner /></Popover>}</Page>);
  run();
  const p = screen.getByRole('dialog', { hidden: true }), m = screen.getByRole('menu', { hidden: true }), [, py] = at(p), [mx, my] = at(m);
  top = 160;
  deliver(far());
  expect(at(p)[1]).toBe(py + 60);
  expect(at(m)).toEqual([mx, my + 60]);
});
it.each(['before', 'after'] as const)('moved and resized at once (the size told %s the move): both are kept', (order) => {
  size = { w: 100, h: 50 }; top = 300;
  render(<Page>{(a) => <Menu open onClose={() => {}} anchor={a} placement="top-end" aria-label="m"><MenuItem>x</MenuItem></Menu>}</Page>);
  run();
  const m = screen.getByRole('menu'), [x, y] = at(m);
  top = 360; size = { w: 140, h: 80 };
  deliver(...(order === 'before' ? [m, far()] : [far(), m]));
  expect(at(m)).toEqual([x - 40, y + 60 - 30]);
});
it('carried by a scroll, then resized: a change elsewhere on the page leaves it on its anchor', () => {
  size = { w: 100, h: 50 };
  render(<Page>{(a) => <Menu open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="m"><MenuItem>x</MenuItem></Menu>}</Page>);
  run();
  const m = screen.getByRole('menu'), [x, y] = at(m);
  left = 120;
  act(() => { far().dispatchEvent(new Event('scroll')); });
  run();
  expect(at(m)).toEqual([x - 80, y]);
  size = { w: 100, h: 90 };
  deliver(m);
  deliver(far());
  expect(at(m)).toEqual([x - 80, y]);
});
/* 768 px tall: the menu's lower edge is kept 12 px inside it, from where the anchor is now, not where it was */
it.each(['before', 'after'] as const)('moved away from the edge of the view and grown at once (the size told %s the move): against its anchor', (order) => {
  size = { w: 100, h: 100 }; top = 600;
  render(<Page>{(a) => <Menu open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="m"><MenuItem>x</MenuItem></Menu>}</Page>);
  run();
  const m = screen.getByRole('menu'), [x, y] = at(m);
  expect(y).toBe(638);
  top = 500; size = { w: 100, h: 150 };
  deliver(...(order === 'before' ? [m, far()] : [far(), m]));
  expect(at(m)).toEqual([x, y - 100]);
});
it('a menu opened from a popover still unfolding is placed against its anchor once that has', async () => {
  let end = () => {};
  const done = new Promise<void>((r) => { end = r; }), animate = Element.prototype.animate;
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, ...args) {
    const a = animate.apply(this, args);
    if (this.getAttribute('role') === 'dialog') Object.defineProperty(a, 'finished', { value: done.then(() => a), configurable: true });
    return a;
  });
  grown = 7;   /* how far the button is drawn from its place as the popover unfolds */
  const Inner = () => { const [b, set] = useState<HTMLElement | null>(null); return <><button id="inner" ref={set}>more</button>{b && <Menu open onClose={() => {}} anchor={b} aria-label="m"><MenuItem>x</MenuItem></Menu>}</>; };
  render(<Page>{(a) => <Popover open onClose={() => {}} anchor={a} aria-label="p"><Inner /></Popover>}</Page>);
  run();
  const m = screen.getByRole('menu', { hidden: true }), [x, y] = at(m);
  grown = 0;
  await act(async () => { end(); await done; });
  run();
  expect(at(m)).toEqual([x + 7, y]);
});
it('an anchor gone by the time its move is followed closes the panel', () => {
  const close = vi.fn();
  render(<Page>{(a) => <Menu open onClose={close} anchor={a} aria-label="m"><MenuItem>x</MenuItem></Menu>}</Page>);
  run();
  top = 160;
  act(() => { seen.get(far())!.forEach((f) => f()); });
  vi.mocked(Element.prototype.getClientRects).mockImplementation(() => [] as unknown as DOMRectList);
  run();
  expect(close).toHaveBeenCalledWith('anchor');
});
/* the view is 1024 px wide and 768 px tall */
const Nested = () => { const [b, set] = useState<HTMLElement | null>(null); return <><button id="inner" ref={set}>more</button>{b && <Menu open onClose={() => {}} anchor={b} placement="bottom-start" aria-label="m"><MenuItem>x</MenuItem></Menu>}</>; };
it.each(['before', 'after'] as const)('a menu in a popover that grows as the popover is moved (told %s it) stays in the view', (order) => {
  size = { w: 200, h: 50 }; left = 680;
  render(<Page>{(a) => <Popover open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="p"><Nested /></Popover>}</Page>);
  run();
  const m = screen.getByRole('menu', { hidden: true });
  left = 800; size = { w: 300, h: 50 };
  deliver(...(order === 'before' ? [m, far()] : [far(), m]));
  expect(at(m)[0]).toBe(1024 - 12 - 300);
});
it('a menu in a popover that is moved and grows at once stays in the view', () => {
  size = { w: 180, h: 50 }; left = 600;
  const box = { w: 100, h: 50 };
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'menu' ? size.w : box.w; });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'menu' ? size.h : box.h; });
  render(<Page>{(a) => <Popover open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="p"><Nested /></Popover>}</Page>);
  run();
  const m = screen.getByRole('menu', { hidden: true }), p = screen.getByRole('dialog', { hidden: true });
  left = 860; box.h = 90;
  deliver(p);
  expect(at(p)[0]).toBe(860);
  expect(at(m)[0]).toBe(1024 - 12 - 180);
});
/* A menu that shrinks to the room on its side (its stylesheet's --_min-room), as tall as its content up to that cap */
const capped = () => vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
  return this.getAttribute('role') === 'menu' ? Math.min(size.h, parseFloat(this.style.getPropertyValue('--_room-h')) || Infinity) : 0;
});
const Shrinks = ({ a }: { a: HTMLElement }) => <Menu open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="m" style={{ '--_min-room': '80' } as CSSProperties}><MenuItem>x</MenuItem></Menu>;
const NestedShrinks = () => { const [b, set] = useState<HTMLElement | null>(null); return <><button id="inner" ref={set}>more</button>{b && <Shrinks a={b} />}</>; };
it.each([['on the page', 'before'], ['on the page', 'after'], ['in a popover', 'before'], ['in a popover', 'after']] as const)('a menu %s pushed down as it grows (told %s it) ends inside the view', (where, order) => {
  size = { w: 100, h: 200 }; top = 340; capped();
  render(<Page>{(a) => (where === 'on the page' ? <Shrinks a={a} /> : <Popover open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="p"><NestedShrinks /></Popover>)}</Page>);
  run();
  const m = screen.getByRole('menu', { hidden: true });
  expect(m.style.getPropertyValue('--_room-h')).not.toBe('');
  top = 520; size = { w: 100, h: 350 };
  deliver(...(order === 'before' ? [m, far()] : [far(), m]));
  run();
  const y = at(m)[1];
  expect(y).toBeGreaterThanOrEqual(12);
  expect(y + m.offsetHeight).toBeLessThanOrEqual(768 - 12);
});
it('a menu in a popover that a scroll carries as the popover grows stays on its side', () => {
  size = { w: 100, h: 200 }; top = 300;
  render(<Page>{(a) => <Popover open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="p"><Nested /></Popover>}</Page>);
  run();
  const m = screen.getByRole('menu', { hidden: true }), p = screen.getByRole('dialog', { hidden: true }), [mx, my] = at(m);
  let h = 0;
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.getAttribute('role') === 'menu' ? size.h : h; });
  top = 560; h = 20;
  act(() => { far().dispatchEvent(new Event('scroll')); });
  deliver(p);
  expect(m.dataset.side).toBe('bottom');
  expect(at(m)).toEqual([mx, my + 260]);
});
/* a menu at its cap, 200 px tall, carried down by a scroll until it passes the view's edge: it stays on its side */
it.each(['before', 'after'] as const)('carried by a scroll, then widened as the page grows elsewhere (told %s it): not turned to the other side', (order) => {
  size = { w: 100, h: 200 }; top = 300; capped();
  render(<div id="scroller" style={{ overflow: 'hidden' }}><Page>{(a) => <Shrinks a={a} />}</Page></div>);
  run();
  const m = screen.getByRole('menu'), [x, y] = at(m);
  const scroller = document.getElementById('scroller')!;
  top = 560; scroller.scrollTop = -260;
  act(() => { scroller.dispatchEvent(new Event('scroll')); });
  run();
  expect(at(m)).toEqual([x, y + 260]);
  size = { w: 140, h: 200 };
  deliver(...(order === 'before' ? [m, far()] : [far(), m]));
  run();
  expect(m.dataset.side).toBe('bottom');
  expect(at(m)).toEqual([x, y + 260]);
});
it('a menu already at its cap, pushed down: capped to the room there', () => {
  size = { w: 100, h: 900 }; top = 300; capped();
  render(<Page>{(a) => <Shrinks a={a} />}</Page>);
  run();
  const m = screen.getByRole('menu');
  top = 420;
  deliver(far());
  expect(at(m)[1]).toBeGreaterThanOrEqual(12);
  expect(at(m)[1] + m.offsetHeight).toBeLessThanOrEqual(768 - 12);
});
it('a scroll that carries a popover as it and the menu in it grow: the menu stays on its side', () => {
  size = { w: 100, h: 200 }; top = 300; capped();
  render(<Page>{(a) => <Popover open onClose={() => {}} anchor={a} placement="bottom-start" aria-label="p"><NestedShrinks /></Popover>}</Page>);
  run();
  const m = screen.getByRole('menu', { hidden: true }), p = screen.getByRole('dialog', { hidden: true });
  top = 560; size = { w: 100, h: 260 };
  act(() => { far().dispatchEvent(new Event('scroll')); });
  deliver(p, m);
  run();
  expect(m.dataset.side).toBe('bottom');
});
it('a scroll elsewhere in the same frame does not hide a move of the layout', () => {
  size = { w: 100, h: 200 }; top = 300; capped();
  render(<Page>{(a) => <Shrinks a={a} />}</Page>);
  run();
  const m = screen.getByRole('menu'), other = document.createElement('div');
  document.body.append(other);
  top = 640;
  act(() => { other.dispatchEvent(new Event('scroll')); });
  deliver(far());
  other.remove();
  expect(m.dataset.side).toBe('top');
  expect(at(m)[1] + m.offsetHeight).toBe(640 - 8);
});
it('carried by a script\u2019s scroll of a clipped area, reported before its event: not turned over', () => {
  size = { w: 100, h: 200 }; top = 300; capped();
  render(<div id="clip" style={{ overflow: 'hidden' }}><Page>{(a) => <Shrinks a={a} />}</Page></div>);
  run();
  const m = screen.getByRole('menu'), [x, y] = at(m), clip = document.getElementById('clip')!;
  top = 560; clip.scrollTop = 260;
  deliver(far());
  act(() => { clip.dispatchEvent(new Event('scroll')); });
  run();
  expect(m.dataset.side).toBe('bottom');
  expect(at(m)).toEqual([x, y + 260]);
});
