/* SplitView (#418): the layout follows the SplitView's own width (split from the breakpoint, the side pane in a sheet
   below it), crossings close the sheet and move the focus out of a pane that goes, and the handle sets the side
   pane's size within one range for the layout, the keys and ARIA. jsdom has no layout: the SplitView's box and the
   side pane's size (its --_side-s, capped as the stylesheet caps it) are given here, and the ResizeObserver is driven
   by hand. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, fireEvent, cleanup } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { SplitView, ThemeProvider, createTheme, useSplitView, type SplitViewProps } from '../src';

let box = { w: 1000, h: 600 };
let observers: { cb: ResizeObserverCallback; els: Element[] }[] = [];
/* the stylesheet's min(var(--_side-s), var(--_side-max)), with the few forms the SplitView writes: px, %, max(),
   min() and calc(100% - Npx) */
const css = (v: string, room: number): number => {
  v = v.trim();
  const fn = /^(max|min|calc)\((.*)\)$/.exec(v);
  if (fn) {
    if (fn[1] === 'calc') { const [a, b] = fn[2].split(' - '); return css(a, room) - css(b, room); }
    let depth = 0, cut = 0; const args: string[] = [];
    [...fn[2]].forEach((c, i) => { if (c === '(') depth++; else if (c === ')') depth--; else if (c === ',' && !depth) { args.push(fn[2].slice(cut, i)); cut = i + 1; } });
    args.push(fn[2].slice(cut));
    const xs = args.map((a) => css(a, room));
    return fn[1] === 'max' ? Math.max(...xs) : Math.min(...xs);
  }
  return v.endsWith('%') ? room * parseFloat(v) / 100 : parseFloat(v) || 0;
};
const sideSize = (aside: Element) => {
  const rootEl = aside.parentElement as HTMLElement, s = rootEl.style;
  const stacked = /top|bottom/.test(rootEl.dataset.side ?? ''), room = stacked ? box.h : box.w;
  return Math.max(0, Math.min(css(s.getPropertyValue('--_side-s'), room), css(s.getPropertyValue('--_side-max'), room)));
};
beforeEach(() => {
  box = { w: 1000, h: 600 }; observers = [];
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (!this.isConnected) return { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect;
    if (this.classList.contains('sg-splitview')) return { width: box.w, height: box.h, top: 0, left: 0, right: box.w, bottom: box.h, x: 0, y: 0 } as DOMRect;
    if (this.classList.contains('sg-splitview__side')) {
      const v = sideSize(this), stacked = /top|bottom/.test((this.parentElement as HTMLElement).dataset.side ?? '');
      return { width: stacked ? box.w : v, height: stacked ? v : box.h } as DOMRect;
    }
    return { width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0, x: 0, y: 0 } as DOMRect;
  });
  globalThis.ResizeObserver = class {
    o: { cb: ResizeObserverCallback; els: Element[] };
    constructor(cb: ResizeObserverCallback) { this.o = { cb, els: [] }; observers.push(this.o); }
    observe(el: Element) { this.o.els.push(el); }
    unobserve() {}
    disconnect() { observers = observers.filter((x) => x !== this.o); }
  } as unknown as typeof ResizeObserver;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
/* the SplitView's box changes: every observer hears it, the root's with its content box */
const resize = (w: number, h = box.h) => act(() => {
  box = { w, h };
  for (const o of [...observers]) o.cb(o.els.map((target) => ({ target, contentRect: { width: w, height: h } })) as unknown as ResizeObserverEntry[], {} as ResizeObserver);
});

function Trigger() {
  const { narrow, open, setOpen } = useSplitView();
  return <><span data-testid="state">{`${narrow ? 'narrow' : 'wide'} ${open ? 'open' : 'closed'}`}</span>
    <button type="button" onClick={() => setOpen(true)}>Show details</button>
    <button type="button" onClick={() => setOpen(false)}>Hide details</button></>;
}
const split = (p: Partial<SplitViewProps> = {}, locale?: string) => render(
  <ThemeProvider theme={createTheme(locale ? { locale } : {})}>
    <SplitView {...({ sideLabel: 'Details', side: <button type="button">In side</button>, ...p } as SplitViewProps)}>
      <Trigger /><button type="button">In main</button>
    </SplitView>
  </ThemeProvider>,
);
const state = () => screen.getByTestId('state').textContent;
const rootEl = () => document.querySelector<HTMLElement>('.sg-splitview')!;

describe('layout by the SplitView’s own width', () => {
  it('renders split on the server, the side pane a named region', () => {
    const html = renderToString(<SplitView sideLabel="Details" side="Side">Main</SplitView>);
    expect(html).toMatch(/<aside[^>]*aria-label="Details"/);
    expect(html).not.toMatch(/role="dialog"/);
  });
  it('is split from the breakpoint, and reports it once measured', () => {
    const seen: boolean[] = [];
    split({ onNarrowChange: (n) => seen.push(n) });
    expect(screen.getByRole('complementary', { name: 'Details' })).toBeTruthy();
    expect(state()).toBe('wide closed');
    expect(seen).toEqual([false]);
  });
  it('at exactly the breakpoint is split; a fraction below it is narrow', () => {
    box.w = 900; split();
    expect(state()).toBe('wide closed');
    resize(899.75);
    expect(state()).toBe('narrow closed');
    expect(screen.queryByRole('complementary')).toBeNull();
  });
  it('below it, the side pane opens in a sheet titled by its label, with a Close button in the locale’s word', () => {
    box.w = 600; split({}, 'ko');
    expect(screen.queryByRole('complementary')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    const sheet = screen.getByRole('dialog', { name: 'Details' });
    expect(sheet.textContent).toContain('In side');
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(state()).toBe('narrow closed');
  });
  it('a drawer instead, on request, titled the same', () => {
    box.w = 600; split({ narrowPresentation: 'drawer', defaultOpen: true });
    expect(screen.getByRole('dialog', { name: 'Details' }).classList.contains('sg-drawer')).toBe(true);
  });
  it('0 keeps the panes split at any width', () => {
    box.w = 200; split({ breakpoint: 0 });
    expect(state()).toBe('wide closed');
  });
  it('stacks the panes for top and bottom, the side pane first or last', () => {
    const { unmount } = split({ sidePlacement: 'top' });
    expect(rootEl().firstElementChild!.tagName).toBe('ASIDE');
    unmount();
    split({ sidePlacement: 'bottom' });
    expect(rootEl().lastElementChild!.tagName).toBe('ASIDE');
  });
  it('useSplitView throws outside a SplitView', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Trigger />)).toThrow(/not inside a SplitView/);
  });
});

describe('the sheet’s open state', () => {
  it('starts open with defaultOpen when first measured narrow, without reporting a change', () => {
    const changes: boolean[] = [];
    box.w = 600; split({ defaultOpen: true, onOpenChange: (o) => changes.push(o) });
    expect(state()).toBe('narrow open');
    expect(changes).toEqual([]);
  });
  it('asking while split does nothing and reports nothing', () => {
    const changes: boolean[] = [];
    split({ onOpenChange: (o) => changes.push(o) });
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide details' }));
    expect(state()).toBe('wide closed');
    expect(changes).toEqual([]);
  });
  it('growing past the breakpoint closes it once, and the focus in it goes to the side pane', () => {
    const changes: boolean[] = [];
    box.w = 600; split({ defaultOpen: true, onOpenChange: (o) => changes.push(o) });
    act(() => screen.getByRole('dialog').querySelector('button')!.focus());
    resize(1000);
    expect(changes).toEqual([false]);
    expect(state()).toBe('wide closed');
    expect(document.activeElement).toBe(screen.getByRole('complementary', { name: 'Details' }));
    resize(600);
    expect(state()).toBe('narrow closed');
  });
  it('controlled and kept open while split: not shown, and shown again when narrow', () => {
    function App() {
      const [open, setOpen] = useState(true);
      return <SplitView sideLabel="Details" side="Side" open={open} onOpenChange={(o) => { if (o) setOpen(o); }}><Trigger /></SplitView>;
    }
    render(<App />);
    expect(state()).toBe('wide closed');
    expect(screen.queryByRole('dialog')).toBeNull();
    resize(600);
    expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();
  });
});

describe('focus across a crossing', () => {
  it('shrinking with the focus in the side pane moves it to the main pane', () => {
    split();
    act(() => screen.getByRole('button', { name: 'In side' }).focus());
    resize(600);
    expect(document.activeElement).toBe(rootEl().querySelector('.sg-splitview__main'));
  });
  it('a new breakpoint takes the same path', () => {
    const { rerender } = split({ breakpoint: 700 });
    act(() => screen.getByRole('button', { name: 'In side' }).focus());
    rerender(<ThemeProvider><SplitView sideLabel="Details" side={<button type="button">In side</button>} breakpoint={1200}><Trigger /></SplitView></ThemeProvider>);
    expect(state()).toBe('narrow closed');
    expect(document.activeElement).toBe(rootEl().querySelector('.sg-splitview__main'));
  });
  it('the focus on the handle goes to the main pane too', () => {
    split({ resizable: true });
    act(() => screen.getByRole('separator').focus());
    resize(600);
    expect(document.activeElement).toBe(rootEl().querySelector('.sg-splitview__main'));
  });
  it('focus elsewhere stays', () => {
    split();
    const main = screen.getByRole('button', { name: 'In main' });
    act(() => main.focus());
    resize(600);
    expect(document.activeElement).toBe(main);
  });
});

describe('the handle', () => {
  it('is a separator named after the pane it sizes, lying along the seam, with its value and range from the start', () => {
    split({ resizable: true }, 'ko');
    const h = screen.getByRole('separator', { name: 'Details 크기 조절' });
    expect(h.getAttribute('aria-orientation')).toBe('vertical');
    expect(h.getAttribute('aria-controls')).toBe(screen.getByRole('complementary').id);
    /* 360 by default; from 240 to what leaves the main pane 320 (attached: no gap) */
    expect([h.getAttribute('aria-valuenow'), h.getAttribute('aria-valuemin'), h.getAttribute('aria-valuemax')]).toEqual(['360', '240', '680']);
  });
  it('reads the new pane when the placement moves it', () => {
    const { rerender } = split({ resizable: true, sidePlacement: 'end' });
    rerender(<ThemeProvider><SplitView sideLabel="Details" side="Side" resizable sidePlacement="start"><Trigger /></SplitView></ThemeProvider>);
    resize(1000);
    expect(screen.getByRole('separator').getAttribute('aria-valuenow')).toBe('360');
  });
  it('lies flat across a stacked split', () => {
    split({ resizable: true, sidePlacement: 'bottom' });
    expect(screen.getByRole('separator').getAttribute('aria-orientation')).toBe('horizontal');
  });
  it('only while split, and only when resizable', () => {
    split();
    expect(screen.queryByRole('separator')).toBeNull();
    cleanup();
    box.w = 600; split({ resizable: true });
    expect(screen.queryByRole('separator')).toBeNull();
  });
  it('arrows move it that way: towards the main pane grows a pane at the end, Home and End go to the range’s ends', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    fireEvent.keyDown(h, { key: 'ArrowLeft' });
    fireEvent.keyDown(h, { key: 'ArrowRight' });
    fireEvent.keyDown(h, { key: 'ArrowRight' });
    fireEvent.keyDown(h, { key: 'End' });
    fireEvent.keyDown(h, { key: 'Home' });
    expect(sizes).toEqual([376, 360, 344, 680, 240]);
    expect(h.getAttribute('aria-valuenow')).toBe('240');
  });
  it('a pane at the start grows the other way; in a right-to-left split the arrows follow the screen', () => {
    const sizes: number[] = [];
    const { unmount } = split({ resizable: true, sidePlacement: 'start', onSideSizeChange: (s) => sizes.push(s) });
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    unmount();
    split({ resizable: true, sidePlacement: 'end', style: { direction: 'rtl' }, onSideSizeChange: (s) => sizes.push(s) });
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    expect(sizes).toEqual([376, 376]);
  });
  it('up and down along a stacked split', () => {
    const sizes: number[] = [];
    split({ resizable: true, sidePlacement: 'bottom', onSideSizeChange: (s) => sizes.push(s) });
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowUp' });
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' });
    expect(sizes).toEqual([256]);
  });
  it('panels leave the gap out of the range', () => {
    split({ resizable: true, variant: 'panels' });
    expect(screen.getByRole('separator').getAttribute('aria-valuemax')).toBe(String(1000 - 12 - 320));
  });
  it('a size the user set is capped by the main pane’s minimum, not by half, and ARIA follows a shrinking box', () => {
    split({ resizable: true });
    const h = screen.getByRole('separator');
    fireEvent.keyDown(h, { key: 'End' });
    expect(rootEl().style.getPropertyValue('--_side-max')).toBe('calc(100% - 320px)');
    resize(950);
    expect([h.getAttribute('aria-valuenow'), h.getAttribute('aria-valuemax')]).toEqual(['630', '630']);
  });
  it('a drag across the split resizes, marks the SplitView while it moves, and clears the mark when the handle goes mid-drag', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 480, clientY: 300 });
    expect(rootEl().hasAttribute('data-resizing')).toBe(true);
    expect(sizes.at(-1)).toBe(380);
    resize(600);
    expect(screen.queryByRole('separator')).toBeNull();
    expect(rootEl().hasAttribute('data-resizing')).toBe(false);
  });
  it('a press that never moves leaves no mark, and a second pointer does not move it', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 400, clientY: 300 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 500, clientY: 300 });
    expect(rootEl().hasAttribute('data-resizing')).toBe(false);
    expect(sizes).toEqual([]);
  });
  it('a move along the seam does not resize', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 501, clientY: 360 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 501, clientY: 360 });
    expect(sizes).toEqual([]);
  });
});

describe('the handle, without dragging and within its range', () => {
  it('a press steps through the smallest, the app’s size and the largest, then round again', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    for (let i = 0; i < 4; i++) fireEvent.click(h);
    expect(sizes).toEqual([680, 240, 360, 680]);
  });
  it('the click that ends a drag does not step', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 480, clientY: 300 });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 480, clientY: 300 });
    fireEvent.click(h);
    expect(sizes).toEqual([380]);
  });
  it('a press that wandered does not step', () => {
    const sizes: number[] = [];
    split({ resizable: true, onSideSizeChange: (s) => sizes.push(s) });
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 501, clientY: 360 });
    fireEvent.click(h, { clientX: 501, clientY: 360, detail: 1 });
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.click(h, { clientX: 501, clientY: 301, detail: 1 });
    expect(sizes).toEqual([680]);
  });
  it('the pane as first drawn is inside the range it announces: no more than leaves the main pane its minimum', () => {
    box.w = 500; split({ resizable: true, breakpoint: 0 });
    const h = screen.getByRole('separator');
    expect([h.getAttribute('aria-valuenow'), h.getAttribute('aria-valuemin'), h.getAttribute('aria-valuemax')]).toEqual(['180', '180', '180']);
  });
  it('and no less than its minimum', () => {
    split({ resizable: true, sideSize: 160 });
    expect(screen.getByRole('separator').getAttribute('aria-valuenow')).toBe('240');
  });
  it('half the split never caps the pane below its minimum, while both minimums fit', () => {
    box.w = 400; split({ resizable: true, breakpoint: 0, minMainSize: 100 });
    const h = screen.getByRole('separator');
    expect([h.getAttribute('aria-valuenow'), h.getAttribute('aria-valuemin'), h.getAttribute('aria-valuemax')]).toEqual(['240', '240', '300']);
    expect(sideSize(screen.getByRole('complementary'))).toBe(240);
  });
  it('a fractional box announces a value inside its range', () => {
    box.w = 500.75; split({ resizable: true, breakpoint: 0 });
    const h = screen.getByRole('separator');
    expect(Number(h.getAttribute('aria-valuenow'))).toBeLessThanOrEqual(Number(h.getAttribute('aria-valuemax')));
  });
  it('a larger minimum given later moves a pane the user made smaller', () => {
    const { rerender } = split({ resizable: true });
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'Home' });
    rerender(<ThemeProvider><SplitView sideLabel="Details" side="Side" resizable minSideSize={300}><Trigger /></SplitView></ThemeProvider>);
    resize(1000);
    expect(screen.getByRole('separator').getAttribute('aria-valuenow')).toBe('300');
    expect(sideSize(screen.getByRole('complementary'))).toBe(300);
  });
  it('new limits mid-drag do not end the drag', () => {
    const sizes: number[] = [];
    const { rerender } = render(<SplitView sideLabel="Details" side="Side" resizable onSideSizeChange={(s) => sizes.push(s)}>Main</SplitView>);
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 480, clientY: 300 });
    rerender(<SplitView sideLabel="Details" side="Side" resizable minMainSize={300} onSideSizeChange={(s) => sizes.push(s)}>Main</SplitView>);
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 470, clientY: 300 });
    expect(sizes).toEqual([380, 390]);
  });
  it('a drag reports to the callback of the latest render', () => {
    const a: number[] = [], b: number[] = [];
    const { rerender } = render(<SplitView sideLabel="Details" side="Side" resizable onSideSizeChange={(s) => a.push(s)}>Main</SplitView>);
    rerender(<SplitView sideLabel="Details" side="Side" resizable onSideSizeChange={(s) => b.push(s)}>Main</SplitView>);
    const h = screen.getByRole('separator');
    fireEvent.pointerDown(h, { pointerId: 1, button: 0, clientX: 500, clientY: 300, pointerType: 'mouse' });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 480, clientY: 300 });
    expect([a, b]).toEqual([[], [380]]);
  });
});

describe('focus owned by a pane through a portal', () => {
  function Menu() { return createPortal(<button type="button">In a menu</button>, document.body); }
  it('focus in a menu the side pane opened moves to the main pane when the pane goes', () => {
    render(<SplitView sideLabel="Details" side={<Menu />}>Main</SplitView>);
    act(() => screen.getByRole('button', { name: 'In a menu' }).focus());
    resize(600);
    expect(document.activeElement).toBe(rootEl().querySelector('.sg-splitview__main'));
  });
  it('a menu the side pane opened into a host inside the main pane counts as the side pane’s', () => {
    function Hosted() { const host = document.getElementById('host'); return host ? createPortal(<button type="button">In a menu</button>, host) : null; }
    function App() { const [, set] = useState(0); return <SplitView sideLabel="Details" side={<Hosted />}><div id="host" ref={() => set(1)} /></SplitView>; }
    render(<App />);
    act(() => screen.getByRole('button', { name: 'In a menu' }).focus());
    resize(600);
    expect(document.activeElement).toBe(rootEl().querySelector('.sg-splitview__main'));
  });
  it('focus in a menu of the main pane stays', () => {
    render(<SplitView sideLabel="Details" side="Side"><Menu /></SplitView>);
    const b = screen.getByRole('button', { name: 'In a menu' });
    act(() => b.focus());
    resize(600);
    expect(document.activeElement).toBe(b);
  });
});

describe('a drawer in a split whose direction changed after mount', () => {
  it('opens from the side the split’s end is on, whether the direction changed before it narrowed or after', () => {
    const { container } = render(<div><SplitView sideLabel="Details" side="Side" narrowPresentation="drawer"><Trigger /></SplitView></div>);
    resize(600);
    (container.firstElementChild as HTMLElement).style.direction = 'rtl';
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByRole('dialog', { name: 'Details' }).closest('[data-side]')?.getAttribute('data-side')).toBe('start');
  });
});

describe('switching to a drawer while open', () => {
  it('reads the direction again', () => {
    function App({ p }: { p: 'sheet' | 'drawer' }) { return <div><SplitView sideLabel="Details" side="Side" narrowPresentation={p} defaultOpen>Main</SplitView></div>; }
    box.w = 600;
    const { rerender, container } = render(<App p="sheet" />);
    (container.firstElementChild as HTMLElement).style.direction = 'rtl';
    rerender(<App p="drawer" />);
    expect(screen.getByRole('dialog', { name: 'Details' }).closest('[data-side]')?.getAttribute('data-side')).toBe('start');
  });
});

describe('nesting', () => {
  it('a SplitView in a pane is its own: its hook, its variables', () => {
    render(
      <SplitView sideLabel="Process" side="P" resizable>
        <SplitView sideLabel="Log" side="L" sidePlacement="bottom" breakpoint={0}><Trigger /></SplitView>
      </SplitView>,
    );
    const [outer, inner] = [...document.querySelectorAll<HTMLElement>('.sg-splitview')];
    expect(inner.parentElement!.classList.contains('sg-splitview__main')).toBe(true);
    expect(screen.getByRole('complementary', { name: 'Log' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('separator', { name: 'Resize Process' }), { key: 'End' });
    expect(outer.style.getPropertyValue('--_side-max')).toMatch(/calc/);
    expect(inner.style.getPropertyValue('--_side-max')).toBe('50%');
  });
});
