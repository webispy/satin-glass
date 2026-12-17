import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import { render, screen, fireEvent, act, waitFor, cleanup } from '@testing-library/react';
import { Activity, StrictMode, Suspense, useLayoutEffect, useRef, useState, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { topLayerCount, pushLayer } from '@satin-glass/core';
import { Button, Combobox, Dialog, Menu, MenuItem, Popover, ActionSheet, Sheet, Drawer, ContextMenu, Toaster, useToast, ThemeProvider, createTheme, MediaViewer, Switch, SegmentedControl, TabBar, Tab, TabBarAction, PageControl, Portal, Tooltip, MessageCopyButton, LineChart } from '../src';

/* jsdom lays nothing out: offsetParent is always null and getClientRects empty. Stand in for layout so focus traps
   see their stops and anchors count as shown; an element under display: none has neither. */
const hidden = (el: Element) => { for (let e: Element | null = el; e; e = e.parentElement) if ((e as HTMLElement).style?.display === 'none') return true; return !el.isConnected; };
const saved = { op: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent'), rects: Element.prototype.getClientRects, ro: globalThis.ResizeObserver };
const observers: { cb: ResizeObserverCallback; els: Element[] }[] = [];
const observedBox = new WeakMap<Element, string | undefined>();   /* the box each element is observed by */
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return hidden(this) ? null : this.parentElement; } });
  Element.prototype.getClientRects = function (this: Element) { return (hidden(this) ? [] : [new DOMRect(0, 0, 10, 10)]) as unknown as DOMRectList; };
  globalThis.ResizeObserver = class {
    o: { cb: ResizeObserverCallback; els: Element[] };
    constructor(cb: ResizeObserverCallback) { this.o = { cb, els: [] }; observers.push(this.o); }
    observe(el: Element, opts?: ResizeObserverOptions) { this.o.els.push(el); observedBox.set(el, opts?.box); }
    unobserve() {}
    disconnect() { this.o.els = []; }
  } as unknown as typeof ResizeObserver;
});
afterAll(() => {
  if (saved.op) Object.defineProperty(HTMLElement.prototype, 'offsetParent', saved.op); else delete (HTMLElement.prototype as { offsetParent?: unknown }).offsetParent;
  Element.prototype.getClientRects = saved.rects; globalThis.ResizeObserver = saved.ro;
});
const resized = (el: Element) => act(() => { for (const o of observers) if (o.els.includes(el)) o.cb([], {} as ResizeObserver); });
/* exits (and entrances) that never finish, so a test can look at a panel while it is still folding away */
const holdAnimations = () => vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
afterEach(() => { vi.restoreAllMocks(); });   /* also when a test fails before letting go */
const tab = (shiftKey = false) => { const e = new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }); document.activeElement!.dispatchEvent(e); return e; };

describe('nested overlays', () => {
  it('a press in a list opened from a popover does not close the popover', async () => {
    const closePopover = vi.fn(), pick = vi.fn();
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>anchor</button>
        <Popover open onClose={closePopover} anchor={a.current} aria-label="filters">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem onSelect={pick}>name</MenuItem></Menu>
        </Popover>
      </>);
    }
    render(<T />);
    fireEvent.click(screen.getByText('anchor'));
    fireEvent.click(await screen.findByText('sort'));
    const item = await screen.findByRole('menuitem', { name: 'name' });
    fireEvent.pointerDown(item); fireEvent.click(item);
    expect(pick).toHaveBeenCalled();
    expect(closePopover).not.toHaveBeenCalled();
    fireEvent.pointerDown(document.body);   /* a press on the page still closes it */
    expect(closePopover).toHaveBeenCalledWith('backdrop');
  });

  it('a dialog opened by a menu item gives focus back to the menu\'s button once the menu has gone', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null);
      const [menu, setMenu] = useState(false), [dialog, setDialog] = useState(false);
      return (<>
        <button ref={ref} onClick={() => setMenu(true)}>more</button>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => setDialog(true)}>delete</MenuItem></Menu>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Delete?" actions={<Button>OK</Button>} />
      </>);
    }
    render(<T />);
    const more = screen.getByText('more');
    more.focus(); fireEvent.click(more);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'delete' }));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(more);
  });

  it('the same from an action sheet row', async () => {
    function T() {
      const [sheet, setSheet] = useState(false), [dialog, setDialog] = useState(false);
      return (<>
        <button onClick={() => setSheet(true)}>share</button>
        <ActionSheet open={sheet} onClose={() => setSheet(false)} aria-label="share" actions={[{ label: 'remove', onSelect: () => setDialog(true) }]} />
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Remove?" actions={<Button>OK</Button>} />
      </>);
    }
    render(<T />);
    const share = screen.getByText('share');
    share.focus(); fireEvent.click(share);
    const row = await screen.findByText('remove');
    row.closest('button')!.focus(); fireEvent.click(row);
    await waitFor(() => expect(screen.queryByText('remove')).toBeNull());
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(share);
  });

  it('Tab from a popover\'s last control in a dialog moves on inside the dialog, and the popover closes', async () => {
    const closed = vi.fn();
    function T() {
      const a = useRef<HTMLButtonElement>(null); const [pop, setPop] = useState(false);
      return (
        <Dialog open onClose={() => {}} title="Edit" actions={<><button ref={a} onClick={() => setPop(true)}>options</button><button>save</button></>}>
          <Popover open={pop} onClose={(r) => { closed(r); setPop(false); }} anchor={a.current} aria-label="options"><button>one</button><button>two</button></Popover>
        </Dialog>
      );
    }
    render(<T />);
    const options = screen.getByText('options');
    options.focus(); fireEvent.click(options);
    await screen.findByText('two');
    expect(document.activeElement?.textContent).toBe('one');
    screen.getByText('two').focus();
    const e = tab();
    expect(e.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledWith('backdrop');
    expect(document.activeElement?.textContent).toBe('save');
    /* Shift+Tab from the first control goes back to the button that opened it */
    await waitFor(() => expect(screen.queryByText('two')).toBeNull());
    options.focus(); fireEvent.click(options);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('one'));
    tab(true);
    expect(document.activeElement).toBe(options);
  });
});

describe('Escape calls the latest onClose', () => {
  it.each(['dialog', 'action sheet'])('%s', (kind) => {
    const first = vi.fn(), latest = vi.fn();
    const el = (onClose: () => void) => kind === 'dialog'
      ? <Dialog open onClose={onClose} title="t" />
      : <ActionSheet open onClose={onClose} aria-label="t" actions={[{ label: 'a' }]} />;
    const { rerender, unmount } = render(el(first));
    rerender(el(latest));
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledWith('escape');
    unmount();
  });
});

/* the overlays' Escape listens on the document, after the content's own handlers: a key the content took (with
   preventDefault) is not the dialog's too, and one it left still is */
describe('Escape a control inside a dialog takes', () => {
  afterEach(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined }); });
  it('an app\'s field that takes Escape (preventDefault) leaves the dialog open; one that leaves it does not', () => {
    const close = vi.fn();
    render(<Dialog open onClose={close} title="t"><input aria-label="own" onKeyDown={(e) => { if (e.key === 'Escape') e.preventDefault(); }} /><input aria-label="plain" /></Dialog>);
    act(() => { fireEvent.keyDown(screen.getByRole('textbox', { name: 'own' }), { key: 'Escape' }); });
    expect(close).not.toHaveBeenCalled();
    act(() => { fireEvent.keyDown(screen.getByRole('textbox', { name: 'plain' }), { key: 'Escape' }); });
    expect(close).toHaveBeenCalledWith('escape');
  });
  it('the field of a refused copy closes alone', async () => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('no')) } });
    const close = vi.fn();
    render(<Dialog open onClose={close} title="t"><MessageCopyButton copyText="one" /></Dialog>);
    const b = screen.getByRole('button', { name: 'Copy message' });
    act(() => { b.focus(); });
    await act(async () => { fireEvent.click(b); });
    act(() => { fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' }); });
    expect([screen.queryByRole('textbox'), document.activeElement === b, close.mock.calls.length]).toEqual([null, true, 0]);
  });
  it('a chart with nothing active leaves Escape to the dialog; with a point active, Escape clears it first', () => {
    const close = vi.fn();
    render(<Dialog open onClose={close} title="t"><LineChart aria-label="c" data={[{ m: 'a', v: 1 }, { m: 'b', v: 2 }]} x="m" series={[{ key: 'v', label: 'V' }]} /></Dialog>);
    const plot = screen.getByRole('img', { name: 'c' });
    act(() => { plot.focus(); });
    act(() => { fireEvent.keyDown(plot, { key: 'ArrowRight' }); });
    act(() => { fireEvent.keyDown(plot, { key: 'Escape' }); });
    expect(close).not.toHaveBeenCalled();
    act(() => { fireEvent.keyDown(plot, { key: 'Escape' }); });
    expect(close).toHaveBeenCalledWith('escape');
  });
});

/* a Dialog keeps the focus at the document's level: a control removed with the focus on it, or a script focusing the
   page, leaves the focus where the next Tab would reach the page under the dialog */
describe('a Dialog holds the focus', () => {
  it('the focused control removed (a step replaced): back into the dialog', async () => {
    function T() {
      const [step, setStep] = useState(1);
      return (<><button>page</button><Dialog open onClose={() => {}} title="t">
        <button>first</button>{step === 1 ? <button onClick={() => setStep(2)}>next</button> : <p>done</p>}
      </Dialog></>);
    }
    render(<T />);
    const next = screen.getByRole('button', { name: 'next' });
    act(() => { next.focus(); });
    act(() => { fireEvent.click(next); });
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => setTimeout(() => setTimeout(r, 0), 0))); });   /* given back after the next frame */
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'first' }));
  });
  it('a script focusing the page: back on the control that had it', async () => {
    render(<><button>page</button><Dialog open onClose={() => {}} title="t"><button>first</button><button>second</button></Dialog></>);
    const second = screen.getByRole('button', { name: 'second' });
    act(() => { second.focus(); });
    await act(async () => { (document.querySelector('button') as HTMLButtonElement).focus(); });   /* the page's, hidden */
    expect(document.activeElement).toBe(second);
  });
  it('a dialog opened from a dialog keeps the focus its field took as it mounted (autoFocus)', async () => {
    function T() {
      const [inner, setInner] = useState(false);
      return (<Dialog open onClose={() => {}} title="a"><button onClick={() => setInner(true)}>more</button>
        <Dialog open={inner} onClose={() => {}} title="b"><button>help</button><input aria-label="name" autoFocus data-autofocus /></Dialog></Dialog>);
    }
    render(<T />);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'more' })); });
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'name' }));
  });
});

describe('anchored panel and its anchor', () => {
  /* a scroll is read in its event and the panel placed in the frame after it, before that frame is drawn */
  const scrolled = async () => { fireEvent.scroll(document); await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); }); };
  /* a page scrolled 500 px; the anchor's box in the view is given by `at` */
  async function opened(wrap: 'fixed' | 'sticky' | 'sticky-in-area' | 'none', at: { y: number }) {
    const sy = Object.getOwnPropertyDescriptor(window, 'scrollY');
    Object.defineProperty(window, 'scrollY', { configurable: true, value: 500 });
    const done = () => { if (sy) Object.defineProperty(window, 'scrollY', sy); };
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      const btn = <button ref={a} onClick={() => setOpen(true)}>contents</button>;
      return (<>
        {wrap === 'none' ? btn
          : wrap === 'sticky-in-area' ? <div style={{ overflow: 'auto' }}><div style={{ position: 'sticky' }}>{btn}</div></div>
            : <div style={{ position: wrap }}>{btn}</div>}
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="p" placement="bottom-start"><button>in</button></Popover>
      </>);
    }
    render(<R />);
    const anchor = screen.getByText('contents');
    anchor.getBoundingClientRect = () => new DOMRect(16, at.y, 200, 40);
    fireEvent.click(anchor);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    return { panel, done };
  }
  it('stays with an anchor in a fixed bar when the page scrolls under it', async () => {
    const at = { y: 12 };
    const { panel, done } = await opened('fixed', at);
    try {
      expect(panel.style.position).toBe('fixed');
      expect(panel.style.top).toBe('60px');   /* the view's coordinates: 12 + 40 + 8, not 500 more */
      await scrolled();
      expect(panel.style.top).toBe('60px');
    } finally { done(); }
  });
  it('a menu opened from a popover stays with its button when one scroll moves the popover', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>anchor</button>
        <Popover open onClose={() => {}} anchor={a.current} aria-label="filters" placement="bottom-start">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem onSelect={() => {}}>name</MenuItem></Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const anchor = screen.getByText('anchor'); let ay = 100;
    anchor.getBoundingClientRect = () => new DOMRect(16, ay, 200, 40);
    fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = await screen.findByText('sort');
    /* the button is where the popover is drawn */
    sort.getBoundingClientRect = () => new DOMRect(parseFloat(pop.style.left) + 8, parseFloat(pop.style.top) - window.scrollY + 8, 80, 30);
    fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    const gap = () => parseFloat(menu.style.top) - parseFloat(pop.style.top);
    const top0 = parseFloat(pop.style.top), g0 = gap();
    ay = 40; await scrolled();   /* the area scrolled 60 px: the popover moves, and the menu with its button */
    expect(parseFloat(pop.style.top)).toBe(top0 - 60);
    expect(gap()).toBe(g0);
  });
  it('follows a sticky anchor that the page still carries, until it sticks', async () => {
    const at = { y: 112 };
    const { panel, done } = await opened('sticky', at);
    try {
      expect(panel.style.position).toBe('fixed');
      expect(panel.style.top).toBe('160px');
      at.y = 12; fireEvent.scroll(document);   /* scrolled 100 px: the bar moved up with the page and stuck */
      expect(panel.style.top).toBe('160px');   /* not written in the scroll event (#57)... */
      await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
      expect(panel.style.top).toBe('60px');   /* ...but in the frame after it */
      await scrolled();   /* stuck: the page goes on scrolling, the bar and the panel stay */
      expect(panel.style.top).toBe('60px');
    } finally { done(); }
  });
  it('takes the anchor\'s own box, not the one its press shrinks (an iOS tap opens it while still pressed)', async () => {
    const at = { y: 12 };
    const { panel, done } = await opened('fixed', at);
    try {
      const anchor = screen.getByText('contents');
      /* opened again while pressed: scaled 0.965 about its centre, 3.5 px narrower on each side */
      anchor.style.transform = 'matrix(0.965, 0, 0, 0.965, 0, 0)';   /* as a browser computes scale(0.965) */
      anchor.getBoundingClientRect = () => new DOMRect(19.5, 12.7, 193, 38.6);
      fireEvent(window, new Event('resize'));
      expect(panel.style.left).toBe('16px'); expect(panel.style.top).toBe('60px');
      anchor.style.transform = ''; anchor.getBoundingClientRect = () => new DOMRect(16, 12, 200, 40);   /* let go */
      await scrolled();
      expect(panel.style.left).toBe('16px'); expect(panel.style.top).toBe('60px');
    } finally { done(); }
  });
  it('measures where the view\'s frame starts (a transformed ancestor, a zoomed-in view)', async () => {
    const real = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      return this.style.position === 'fixed' && this.tagName === 'SPAN' ? new DOMRect(0, -440, 0, 0) : real.call(this);
    });
    const { panel, done } = await opened('fixed', { y: 12 });
    try { expect(panel.style.top).toBe('500px'); }   /* 60 in the view, from a frame starting 440 above it */
    finally { done(); }
  });
  it('decides the frame again on resize (a breakpoint makes the bar sticky)', async () => {
    const at = { y: 112 };
    const { panel, done } = await opened('none', at);
    try {
      expect(panel.style.position).toBe('');
      (screen.getByText('contents').parentElement as HTMLElement).style.position = 'sticky';
      fireEvent(window, new Event('resize'));
      expect(panel.style.position).toBe('fixed');
      expect(panel.style.top).toBe('160px');
    } finally { done(); }
  });
  it('clips a panel again when it changes size after a scroll clipped it', async () => {
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><div data-testid="area" style={{ overflow: 'auto' }}><button ref={a} onClick={() => setOpen(true)}>field</button></div>
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="p" placement="bottom-start"><button>in</button></Popover></>);
    }
    render(<R />);
    const area = screen.getByTestId('area'), btn = screen.getByText('field');
    let y = 12; btn.getBoundingClientRect = () => new DOMRect(16, y, 200, 40);
    area.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300);
    fireEvent.click(btn);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    let h = 40; Object.defineProperty(panel, 'offsetHeight', { configurable: true, get: () => h });
    Object.defineProperty(panel, 'offsetWidth', { configurable: true, get: () => 200 });
    resized(panel);   /* measured at 40 px */
    y = -100; await scrolled();   /* the field went 112 px up: the 40 px panel (at 60 → -52) is wholly above the area */
    expect(panel.style.visibility).toBe('hidden');
    h = 100; resized(panel);   /* it grew (a list filtered as one types): 48 px of it shows again */
    expect(panel.style.visibility).toBe('');
    expect(panel.style.clipPath).toMatch(/^inset\(52px 0px 0px/);
  });
  it('keeps the edge that meets the anchor when the panel changes size (right to left, below)', async () => {
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={a} style={{ direction: 'rtl' }} onClick={() => setOpen(true)}>field</button>
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="p" placement="bottom-start"><button>in</button></Popover></>);
    }
    render(<R />);
    const btn = screen.getByText('field');
    btn.getBoundingClientRect = () => new DOMRect(500, 100, 200, 40);
    fireEvent.click(btn);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    let w = 120; Object.defineProperty(panel, 'offsetWidth', { configurable: true, get: () => w });
    Object.defineProperty(panel, 'offsetHeight', { configurable: true, get: () => 80 });
    resized(panel);   /* measured at 120 px */
    const right = () => parseFloat(panel.style.left) + w;
    const r0 = right();
    w = 240; resized(panel);   /* wider results: it grows towards the end, leftwards */
    expect(right()).toBe(r0);
  });
  it('a panel growing past the view\'s edge stops at its padding while the anchor is in view', async () => {
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={a} style={{ direction: 'rtl' }} onClick={() => setOpen(true)}>field</button>
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="p" placement="bottom-start"><button>in</button></Popover></>);
    }
    render(<R />);
    const btn = screen.getByText('field');
    let at = new DOMRect(50, 100, 200, 40);   /* its right edge, the start, at x = 250 */
    btn.getBoundingClientRect = () => at;
    fireEvent.click(btn);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    let w = 220; Object.defineProperty(panel, 'offsetWidth', { configurable: true, get: () => w });
    Object.defineProperty(panel, 'offsetHeight', { configurable: true, get: () => 80 });
    resized(panel);
    expect(parseFloat(panel.style.left)).toBe(30);
    w = 320; resized(panel);   /* would start at x = -70 */
    expect(parseFloat(panel.style.left)).toBe(12);
    /* an anchor scrolled out of the view: the panel moves with it, unclamped */
    at = new DOMRect(50, -300, 200, 40);
    w = 400; resized(panel);
    expect(parseFloat(panel.style.left)).toBe(12 - 80);
  });
  it('a panel that narrows goes back under its anchor, and a scroll after it does not move it again', async () => {
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={a} onClick={() => setOpen(true)}>field</button>
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="p" placement="bottom-start"><button>in</button></Popover></>);
    }
    render(<R />);
    const btn = screen.getByText('field');
    let at = new DOMRect(900, 100, 100, 40);
    btn.getBoundingClientRect = () => at;
    fireEvent.click(btn);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    let w = 300; Object.defineProperty(panel, 'offsetWidth', { configurable: true, get: () => w });
    Object.defineProperty(panel, 'offsetHeight', { configurable: true, get: () => 80 });
    resized(panel);
    expect(parseFloat(panel.style.left)).toBe(innerWidth - 12 - 300);   /* pushed in from the view's edge */
    /* the layout that narrows it also moves its anchor (a range picker's two months becoming one) */
    at = new DOMRect(600, 100, 100, 40); w = 200; resized(panel);
    expect(parseFloat(panel.style.left)).toBe(600);
    fireEvent.scroll(document);
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
    expect(parseFloat(panel.style.left)).toBe(600);
  });
  it('a panel opened from inside one that moves back under its anchor moves with it', async () => {
    function R() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(false), [inner, setInner] = useState(false);
      return (<><button ref={a} onClick={() => setOpen(true)}>field</button>
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="outer" placement="bottom-start">
          <button ref={b} onClick={() => setInner(true)}>more</button>
          <Popover open={inner} onClose={() => {}} anchor={b.current} aria-label="inner" placement="bottom-start"><button>in</button></Popover>
        </Popover></>);
    }
    render(<R />);
    const btn = screen.getByText('field');
    let at = new DOMRect(900, 100, 100, 40);
    btn.getBoundingClientRect = () => at;
    fireEvent.click(btn);
    const outer = await screen.findByRole('dialog', { name: 'outer' });
    let w = 300; Object.defineProperty(outer, 'offsetWidth', { configurable: true, get: () => w });
    Object.defineProperty(outer, 'offsetHeight', { configurable: true, get: () => 80 });
    resized(outer);
    /* the inner field sits at the outer panel's start, wherever that is drawn */
    const more = screen.getByText('more');
    more.getBoundingClientRect = () => new DOMRect(parseFloat(outer.style.left) + 10, 160, 80, 30);
    fireEvent.click(more);
    const inner = await screen.findByRole('dialog', { name: 'inner' });
    Object.defineProperty(inner, 'offsetWidth', { configurable: true, get: () => 100 });
    Object.defineProperty(inner, 'offsetHeight', { configurable: true, get: () => 60 });
    resized(inner);
    expect(parseFloat(inner.style.left)).toBe(parseFloat(outer.style.left) + 10);
    at = new DOMRect(600, 100, 100, 40); w = 200; resized(outer);
    expect(parseFloat(outer.style.left)).toBe(600);
    await act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
    expect(parseFloat(inner.style.left)).toBe(610);
  });
  it('does not clip the panel of a fixed bar by a scroll area the bar escapes', async () => {
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><div data-testid="area" style={{ overflow: 'auto' }}><div style={{ position: 'fixed' }}><button ref={a} onClick={() => setOpen(true)}>bar</button></div></div>
        <Popover open={open} onClose={() => {}} anchor={a.current} aria-label="p" placement="bottom-start"><button>in</button></Popover></>);
    }
    render(<R />);
    const area = screen.getByTestId('area'), btn = screen.getByText('bar');
    btn.getBoundingClientRect = () => new DOMRect(16, 12, 200, 40);
    area.getBoundingClientRect = () => new DOMRect(0, 0, 400, 300);
    fireEvent.click(btn);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    area.getBoundingClientRect = () => new DOMRect(0, -900, 400, 300);   /* the page scrolled the area away */
    await scrolled();
    expect(panel.style.visibility).toBe(''); expect(panel.style.clipPath).toBe('');
  });
  it('keeps document coordinates for an anchor the page carries (and a bar sticky inside a scroll area)', async () => {
    for (const wrap of ['none', 'sticky-in-area'] as const) {
      const { panel, done } = await opened(wrap, { y: 112 });
      try {
        expect(panel.style.position).toBe('');
        expect(panel.style.top).toBe('660px');   /* 112 + 40 + 8 + the page's 500 */
      } finally { done(); cleanup(); }
    }
  });
  function T({ onClose, show = true, other = false }: { onClose: (r: string) => void; show?: boolean; other?: boolean }) {
    const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
    const [open, setOpen] = useState(false);
    return (<>
      <button ref={a} style={{ display: show ? undefined : 'none' }} onClick={() => setOpen(true)}>anchor</button>
      <button ref={b}>other</button>
      <Menu open={open} onClose={onClose} anchor={other ? b.current : a.current} aria-label="m"><MenuItem>x</MenuItem></Menu>
    </>);
  }
  it('closes with \'anchor\' when the anchor is hidden without a scroll or resize', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<T onClose={onClose} />);
    fireEvent.click(screen.getByText('anchor'));
    await screen.findByRole('menu');
    const anchor = screen.getByText('anchor');
    resized(anchor); expect(onClose).not.toHaveBeenCalled();   /* still laid out */
    rerender(<T onClose={onClose} show={false} />);
    resized(anchor);
    expect(onClose).toHaveBeenCalledWith('anchor');
  });
  it('closes with \'anchor\' when a strip that asks for it (data-sg-closes-anchored) scrolls the anchor wholly out; a plain scroll area does not', async () => {
    for (const asks of [true, false]) {
      const onClose = vi.fn();
      function S() {
        const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
        return (<div data-testid="strip" style={{ overflowX: 'auto' }} {...(asks ? { 'data-sg-closes-anchored': '' } : {})}>
          <button ref={a} onClick={() => setOpen(true)}>chip</button>
          <Menu open={open} onClose={onClose} anchor={a.current} aria-label="m"><MenuItem>x</MenuItem></Menu></div>);
      }
      const { unmount } = render(<S />);
      const strip = screen.getByTestId('strip'), chip = screen.getByText('chip');
      strip.getBoundingClientRect = () => new DOMRect(100, 500, 200, 40);
      Object.defineProperty(strip, 'clientWidth', { configurable: true, value: 200 });
      let x = 150;
      chip.getBoundingClientRect = () => new DOMRect(x, 505, 80, 30);
      fireEvent.click(chip);
      await screen.findByRole('menu');
      /* partly out: it follows */
      x = 40; act(() => { strip.dispatchEvent(new Event('scroll')); });
      expect(onClose).not.toHaveBeenCalled();
      /* wholly out at the start */
      x = 20; act(() => { strip.dispatchEvent(new Event('scroll')); });
      expect(onClose.mock.calls).toEqual(asks ? [['anchor']] : []);
      /* the app kept it open: still out, no second request; back in view and out again, it asks again */
      x = 10; act(() => { strip.dispatchEvent(new Event('scroll')); });
      x = 150; act(() => { strip.dispatchEvent(new Event('scroll')); });
      x = 320; act(() => { strip.dispatchEvent(new Event('scroll')); });
      expect(onClose.mock.calls).toEqual(asks ? [['anchor'], ['anchor']] : []);
      unmount();
    }
  });
  it('closes with \'anchor\' when the anchor is removed while the anchor option stays the same', async () => {
    const onClose = vi.fn();
    function R({ show }: { show: boolean }) {
      const [anchor, setAnchor] = useState<HTMLElement | null>(null);
      return (<div data-testid="bar">{show && <button onClick={(e) => setAnchor(e.currentTarget)}>more</button>}
        <Menu open={anchor !== null} onClose={onClose} anchor={anchor} aria-label="m"><MenuItem>x</MenuItem></Menu></div>);
    }
    const { rerender } = render(<R show />);
    fireEvent.click(screen.getByText('more'));
    await screen.findByRole('menu');
    rerender(<R show={false} />);   /* the same element in the option, gone from the page */
    expect(onClose).not.toHaveBeenCalled();
    resized(screen.getByTestId('bar'));
    expect(onClose).toHaveBeenCalledWith('anchor');
  });
  it('is placed against an element anchor that arrives after it opened (a ref still null at first)', async () => {
    const onClose = vi.fn();
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [, force] = useState(0);
      return (<><button ref={a} onClick={() => force((n) => n + 1)}>anchor</button>
        <Popover open onClose={onClose} anchor={a.current} aria-label="p"><button>in</button></Popover></>);
    }
    render(<R />);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.style.left).toBe(`${innerWidth / 2}px`);   /* no anchor yet: the middle of the window */
    const anchor = screen.getByText('anchor');
    anchor.getBoundingClientRect = () => new DOMRect(300, 200, 40, 20);
    fireEvent.click(anchor);
    expect(panel.style.left).toBe('320px'); expect(panel.style.top).toBe('228px');
    fireEvent.pointerDown(anchor);   /* now its anchor: a press on it is not outside */
    expect(onClose).not.toHaveBeenCalled();
  });
  it('is placed again when a DOMRect anchor moves, not when it is replaced by one at the same place', async () => {
    const onClose = vi.fn();
    const el = (r: DOMRect) => <Popover open onClose={onClose} anchor={r} aria-label="p"><button>in</button></Popover>;
    const { rerender } = render(el(new DOMRect(100, 100, 0, 0)));
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.style.left).toBe('100px');
    panel.style.left = '101px';   /* a mark: a placement again would overwrite it */
    rerender(el(new DOMRect(100, 100, 0, 0)));
    expect(panel.style.left).toBe('101px');
    rerender(el(new DOMRect(300, 300, 0, 0)));
    expect(panel.style.left).toBe('300px');
    expect(onClose).not.toHaveBeenCalled();
  });
  it('a DOMRect anchor near the edge: kept in the view as the panel widens or the view narrows, and back where it opened after (#132)', async () => {
    const vw = Object.getOwnPropertyDescriptor(window, 'innerWidth'), sy = Object.getOwnPropertyDescriptor(window, 'scrollY');
    const setVw = (v: number) => Object.defineProperty(window, 'innerWidth', { configurable: true, value: v });
    const w = { v: 200 };
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-popover') ? w.v : 0; });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-popover') ? 100 : 0; });
    try {
      setVw(400);
      render(<Popover open onClose={() => {}} anchor={new DOMRect(380, 100, 0, 0)} aria-label="p"><button>in</button></Popover>);
      const panel = await screen.findByRole('dialog', { name: 'p' });
      const x = () => parseFloat(panel.style.left);
      expect(x()).toBe(188);   /* centred on 380, stopped 12 px from the edge */
      const grow = (v: number) => { w.v = v; resized(panel); };
      grow(360); expect(x()).toBe(28);
      grow(200); expect(x()).toBe(188);   /* back where it opened, not 80 px off its point */
      const view = (v: number) => { setVw(v); act(() => { dispatchEvent(new Event('resize')); }); };
      view(250); expect(x()).toBe(38);
      view(400); expect(x()).toBe(188);
      /* the page scrolled the point out of view: a new width moves it across only, not back into the view */
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 1000 });
      grow(360); expect(x()).toBe(28); expect(panel.style.top).toBe('108px');
      grow(200); expect(x()).toBe(188); expect(panel.style.top).toBe('108px');
    } finally {
      if (vw) Object.defineProperty(window, 'innerWidth', vw);
      if (sy) Object.defineProperty(window, 'scrollY', sy); else delete (window as { scrollY?: number }).scrollY;
    }
  });
  it('closes with \'anchor\' when the anchor option points somewhere else', async () => {
    const onClose = vi.fn();
    const { rerender } = render(<T onClose={onClose} />);
    fireEvent.click(screen.getByText('anchor'));
    await screen.findByRole('menu');
    rerender(<T onClose={onClose} />);
    expect(onClose).not.toHaveBeenCalled();
    rerender(<T onClose={onClose} other />);
    expect(onClose).toHaveBeenCalledWith('anchor');
  });
});

describe('an anchored panel in the visual viewport (#191)', () => {
  /* a stand-in for window.visualViewport (jsdom has none): a box in the window (1024 × 768), events to send */
  type Box = { offsetLeft: number; offsetTop: number; width: number; height: number; scale: number };
  type View = EventTarget & Box & { pageLeft: number; pageTop: number };
  let vv: View;
  const set = (v: Partial<Box>, ...events: ('resize' | 'scroll')[]) => {
    Object.assign(vv, v); vv.pageLeft = vv.offsetLeft; vv.pageTop = vv.offsetTop;
    for (const e of events) vv.dispatchEvent(new Event(e));
  };
  const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => r(undefined))); });
  beforeEach(() => {
    const box = { offsetLeft: 0, offsetTop: 0, pageLeft: 0, pageTop: 0, scale: 1 };
    vv = Object.assign(new EventTarget(), box, { width: innerWidth, height: innerHeight });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
    /* a 200 × 100 popover */
    const sized = (n: number) => function (this: HTMLElement) { return this.classList.contains('sg-popover') ? n : 0; };
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(sized(200));
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(sized(100));
  });
  afterEach(() => { delete (window as { visualViewport?: unknown }).visualViewport; });
  async function opened(y = 250) {
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={a} onClick={() => setOpen((o) => !o)}>field</button>
        <Popover open={open} onClose={() => setOpen(false)} anchor={a.current} aria-label="p" placement="bottom-start">
          <button>in</button>
        </Popover></>);
    }
    render(<R />);
    const anchor = screen.getByText('field');
    anchor.getBoundingClientRect = () => new DOMRect(16, y, 200, 40);
    fireEvent.click(anchor);
    return { anchor, panel: await screen.findByRole('dialog', { name: 'p' }) };
  }
  it('a keyboard coming up places it again, above its field, in the frame after', async () => {
    const { panel } = await opened();
    expect(panel.style.top).toBe('298px'); expect(panel.dataset.side).toBe('bottom');
    expect(panel.style.getPropertyValue('--_view-h')).toBe('768px');
    /* 400 px left above the keyboard: 250 + 40 + 8 + 100 is past 400 - 12 */
    set({ height: 400 }, 'resize');
    expect(panel.style.top).toBe('298px');   /* not in the event... */
    await frame();
    expect(panel.style.top).toBe('142px'); expect(panel.dataset.side).toBe('top');   /* ...but in the frame after it */
    expect(panel.style.getPropertyValue('--_view-h')).toBe('400px');   /* a list is no taller than that */
    /* the keyboard down: placed again on the side it is on, as on a window resize (it does not jump back) */
    set({ height: innerHeight }, 'resize'); await frame();
    expect(panel.style.top).toBe('142px'); expect(panel.style.getPropertyValue('--_view-h')).toBe('768px');
  });
  it('a pinch zoom or a pan keeps it on its anchor: not placed again, nothing pulled into the view', async () => {
    const { panel } = await opened();
    /* zoomed in twice towards the bottom right: the anchor is out of the part shown, the size on screen is the same.
       Placed again, the panel would be pulled 12 px inside it (left 412) */
    set({ width: 512, height: 384, scale: 2, offsetLeft: 400, offsetTop: 300 }, 'resize', 'scroll');
    await frame();
    expect(panel.style.left).toBe('16px'); expect(panel.style.top).toBe('298px');
    expect(panel.style.getPropertyValue('--_view-h')).toBe('768px');
    set({ offsetLeft: 0, offsetTop: 0 }, 'scroll'); await frame();
    expect(panel.style.left).toBe('16px'); expect(panel.style.top).toBe('298px');
  });
  it('a pan where client boxes are measured from the visual viewport (WebKit) leaves it in the document', async () => {
    const { anchor, panel } = await opened();
    const sy = Object.getOwnPropertyDescriptor(window, 'scrollY');
    try {
      /* panned 100 px down: the anchor's client box moves up by as much as the page's scroll moves down */
      anchor.getBoundingClientRect = () => new DOMRect(16, 150, 200, 40);
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 100 });
      set({ offsetTop: 100 }); vv.pageTop = 100; vv.dispatchEvent(new Event('scroll'));
      await frame();
      expect(panel.style.top).toBe('298px'); expect(panel.dataset.side).toBe('bottom');
    } finally {
      if (sy) Object.defineProperty(window, 'scrollY', sy); else delete (window as { scrollY?: number }).scrollY;
    }
  });
  it('an anchor that an inner scroll moves while a placement is queued is followed', async () => {
    const { anchor, panel } = await opened();
    set({ height: 400 });
    act(() => { dispatchEvent(new Event('resize')); });   /* placed in the new view at once */
    vv.dispatchEvent(new Event('resize'));   /* queued: the frame finds it placed already */
    anchor.getBoundingClientRect = () => new DOMRect(16, 230, 200, 40);   /* then an inner area scrolls 20 px */
    fireEvent.scroll(document);
    await frame();
    expect(panel.style.top).toBe('122px');
  });
  it('a window resize that came with it has placed it already: not placed twice', async () => {
    const { panel } = await opened();
    set({ height: 400 });
    act(() => { dispatchEvent(new Event('resize')); });
    expect(panel.style.top).toBe('142px');
    panel.dataset.side = 'mark';   /* placed again, it would be set afresh */
    vv.dispatchEvent(new Event('resize')); await frame();
    expect(panel.dataset.side).toBe('mark'); expect(panel.style.top).toBe('142px');
  });
  it('opens in the part shown, and listens to the visual viewport only while open', async () => {
    const add = vi.spyOn(vv, 'addEventListener'), remove = vi.spyOn(vv, 'removeEventListener');
    set({ width: 512, height: 384, scale: 2, offsetLeft: 0, offsetTop: 0 });
    const { anchor, panel } = await opened(330);
    /* 330 + 40 + 8 + 100 is past 384 - 12 (the window has room below): above */
    expect(panel.dataset.side).toBe('top'); expect(panel.style.top).toBe('222px');
    expect(add.mock.calls.map((c) => c[0]).sort()).toEqual(['resize', 'scroll']);
    fireEvent.click(anchor);   /* closes */
    await waitFor(() => expect(remove.mock.calls.map((c) => c[0]).sort()).toEqual(['resize', 'scroll']));
  });
  it('small steps of the view add up: placed again once they pass 1 px', async () => {
    const { panel } = await opened();
    for (let k = 1; k <= 5; k++) { set({ height: 768 - 0.8 * k }, 'resize'); await frame(); }
    expect(Math.abs(parseFloat(panel.style.getPropertyValue('--_view-h')) - 764)).toBeLessThanOrEqual(1);
  });
  it('a menu opened from a popover is placed after the popover when the view changes (#191)', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>anchor</button>
        <Popover open onClose={() => {}} anchor={a.current} aria-label="filters" placement="bottom-start">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const anchor = screen.getByText('anchor');
    anchor.getBoundingClientRect = () => new DOMRect(16, 250, 200, 40);
    fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = await screen.findByText('sort');
    /* the button is where the popover is drawn */
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    const gap = () => parseFloat(menu.style.top) - parseFloat(pop.style.top);
    const g0 = gap();
    /* a scroll inside the popover asks for the menu's frame first; then a keyboard flips the popover above its
       anchor */
    fireEvent.scroll(pop);
    set({ height: 330 }, 'resize');
    await frame();
    expect(pop.dataset.side).toBe('top');
    expect(gap()).toBe(g0);
  });
  it('…also when only the popover takes the change as a new view (steps under 1 px for the menu)', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>anchor</button>
        <Popover open onClose={() => {}} anchor={a.current} aria-label="filters" placement="bottom-start">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const anchor = screen.getByText('anchor');
    /* 607 + 40 + 8 + 100 fits a 768 px view less 12, not a 766.4 px one */
    anchor.getBoundingClientRect = () => new DOMRect(16, 607, 200, 40);
    fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    expect(pop.dataset.side).toBe('bottom');
    set({ height: 767.2 }, 'resize'); await frame();   /* under 1 px: the popover keeps 768 as its view */
    const sort = await screen.findByText('sort');
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    fireEvent.click(sort);   /* the menu opens with 767.2 as its view */
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    const gap = () => parseFloat(menu.style.top) - parseFloat(pop.style.top);
    const g0 = gap();
    fireEvent.scroll(pop);   /* the menu asks for its frame first */
    set({ height: 766.4 }, 'resize');   /* a new view for the popover (1.6 px), not for the menu (0.8 px) */
    await frame();
    expect(pop.dataset.side).toBe('top');
    expect(gap()).toBe(g0);
  });
  it('one panel whose onClose throws in the frame stops no other panel\'s placement', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null); const [, force] = useState(0);
      return (<>
        <button ref={a} onClick={() => force(1)}>first</button><button ref={b} onClick={() => force(2)}>second</button>
        <Popover open onClose={(r) => { if (r === 'anchor') throw new Error('app'); }} anchor={a.current}
          aria-label="a">
          <button>in</button>
        </Popover>
        <Popover open onClose={() => {}} anchor={b.current} aria-label="b"><button>in</button></Popover>
      </>);
    }
    render(<T />);
    const first = screen.getByText('first'), second = screen.getByText('second');
    first.getBoundingClientRect = () => new DOMRect(16, 100, 200, 40);
    second.getBoundingClientRect = () => new DOMRect(16, 250, 200, 40);
    fireEvent.click(first); fireEvent.click(second);
    const b = await screen.findByRole('dialog', { name: 'b' });
    expect(b.dataset.side).toBe('bottom');
    set({ height: 330 }, 'resize');   /* both are to be placed again in the next frame */
    first.style.display = 'none';   /* the first's anchor leaves before it: its onClose throws there */
    const errors: unknown[] = [];
    const micro = vi.spyOn(globalThis, 'queueMicrotask')
      .mockImplementation((cb) => { try { cb(); } catch (e) { errors.push(e); } });
    await frame();
    micro.mockRestore();
    expect(b.dataset.side).toBe('top');   /* placed all the same */
    expect(errors).toHaveLength(1); expect((errors[0] as Error).message).toBe('app');   /* and the error reported */
  });
  it('asks once to close when one viewport event finds the anchor gone', async () => {
    const onClose = vi.fn();
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [, force] = useState(0);
      return (<><button ref={a} onClick={() => force(1)}>field</button>
        <Popover open onClose={onClose} anchor={a.current} aria-label="p"><button>in</button></Popover></>);
    }
    render(<R />);
    const anchor = screen.getByText('field');
    anchor.getBoundingClientRect = () => new DOMRect(16, 250, 200, 40);
    fireEvent.click(anchor);
    await screen.findByRole('dialog', { name: 'p' });
    anchor.style.display = 'none';
    set({ height: 330 }, 'resize'); await frame();
    expect(onClose.mock.calls).toEqual([['anchor']]);
  });
  it('a window resize places a popover pointed at its anchor late before the menu opened from it', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [ready, setReady] = useState(false); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => setReady(true)}>anchor</button>
        <Popover open onClose={() => {}} anchor={ready ? a.current : null} aria-label="filters"
          placement="bottom-start">
          <button ref={b} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = screen.getByText('sort');
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    const gap = () => parseFloat(menu.style.top) - parseFloat(pop.style.top);
    const g0 = gap();
    const anchor = screen.getByText('anchor');
    let y = 100;
    anchor.getBoundingClientRect = () => new DOMRect(16, y, 200, 40);
    fireEvent.click(anchor);   /* the popover now follows the element: it began to follow after the menu */
    y = 300;   /* the layout moved it */
    act(() => { dispatchEvent(new Event('resize')); });
    expect(pop.style.top).toBe('348px');
    expect(gap()).toBe(g0);   /* the menu placed against where the popover is now */
  });
  it('zoomed in: a point a pan had taken out of view stays there when a keyboard comes up', async () => {
    set({ width: 512, height: 384, scale: 2 });
    render(<Popover open onClose={() => {}} anchor={new DOMRect(100, 300, 0, 0)} aria-label="p">in</Popover>);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.style.top).toBe('192px'); expect(panel.dataset.side).toBe('top');   /* no room below in 384 px */
    set({ offsetTop: 384 }, 'scroll');   /* panned down: the point is above what is shown, still in the window */
    /* placed in full it would go below the point, pulled 12 px into what is shown (396) */
    set({ height: 234 }, 'resize'); await frame();
    expect(panel.style.top).toBe('192px'); expect(panel.dataset.side).toBe('top');
  });
  it('a point panel another\'s onClose moves during a window resize ends at its new point', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [point, setPoint] = useState(() => new DOMRect(500, 100, 0, 0));
      return (<>
        <button ref={a} onClick={() => force(1)}>first</button>
        <Popover open onClose={() => flushSync(() => setPoint(new DOMRect(500, 400, 0, 0)))} anchor={a.current}
          aria-label="a">in</Popover>
        <Popover open onClose={() => {}} anchor={point} aria-label="b">in</Popover>
      </>);
    }
    render(<T />);
    const first = screen.getByText('first');
    first.getBoundingClientRect = () => new DOMRect(16, 100, 200, 40);
    fireEvent.click(first);
    const b = await screen.findByRole('dialog', { name: 'b' });
    expect(b.style.top).toBe('108px');
    first.style.display = 'none';   /* the first closes in the resize, and its onClose moves the second's point */
    act(() => { dispatchEvent(new Event('resize')); });
    expect(b.style.top).toBe('408px');   /* not placed again against the point it had */
  });
  it('every error from a batch is reported, each on its own', async () => {
    const fail = (n: string) => (r: string) => { if (r === 'anchor') throw new Error(n); };
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null); const [, force] = useState(0);
      return (<>
        <button ref={a} onClick={() => force(1)}>first</button><button ref={b} onClick={() => force(2)}>second</button>
        <Popover open onClose={fail('one')} anchor={a.current} aria-label="a">in</Popover>
        <Popover open onClose={fail('two')} anchor={b.current} aria-label="b">in</Popover>
      </>);
    }
    render(<T />);
    const first = screen.getByText('first'), second = screen.getByText('second');
    fireEvent.click(first); fireEvent.click(second);
    await screen.findByRole('dialog', { name: 'b' });
    first.style.display = 'none'; second.style.display = 'none';
    const errors: unknown[] = [];
    const micro = vi.spyOn(globalThis, 'queueMicrotask')
      .mockImplementation((cb) => { try { cb(); } catch (e) { errors.push(e); } });
    act(() => { dispatchEvent(new Event('resize')); });
    micro.mockRestore();
    expect(errors.map((e) => (e as Error).message)).toEqual(['one', 'two']);
  });
  it('an anchor option pointed elsewhere after its anchor was found gone is a new request to close', async () => {
    const onClose = vi.fn();
    function R({ other }: { other?: boolean }) {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null); const [, force] = useState(0);
      return (<><button ref={a} onClick={() => force(1)}>field</button><button ref={b}>other</button>
        <Popover open onClose={onClose} anchor={other ? b.current : a.current} aria-label="p">in</Popover></>);
    }
    const { rerender } = render(<R />);
    const anchor = screen.getByText('field');
    fireEvent.click(anchor);
    await screen.findByRole('dialog', { name: 'p' });
    anchor.style.display = 'none';
    act(() => { dispatchEvent(new Event('resize')); });   /* found gone: the app keeps it open */
    rerender(<R other />);   /* a new request, not another sight of the same loss */
    expect(onClose.mock.calls).toEqual([['anchor'], ['anchor']]);
  });
  it('a menu opened from a popover during a window resize is placed after the popover moved', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const c = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>first</button><button ref={b} onClick={() => force(2)}>anchor</button>
        <Popover open onClose={() => flushSync(() => setMenu(true))} anchor={a.current} aria-label="a">in</Popover>
        <Popover open onClose={() => {}} anchor={b.current} aria-label="filters" placement="bottom-start">
          <button ref={c}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={c.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const first = screen.getByText('first'), anchor = screen.getByText('anchor');
    let y = 100;
    first.getBoundingClientRect = () => new DOMRect(16, 100, 200, 40);
    anchor.getBoundingClientRect = () => new DOMRect(300, y, 200, 40);
    fireEvent.click(first); fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = screen.getByText('sort');
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    first.style.display = 'none';   /* the first closes in the resize; its onClose opens the menu at once */
    y = 300;   /* and the layout moved the popover's anchor */
    act(() => { dispatchEvent(new Event('resize')); });
    const menu = screen.getByRole('menu', { name: 'sort by' });
    expect(pop.style.top).toBe('348px');
    expect(parseFloat(menu.style.top) - parseFloat(pop.style.top)).toBe(8 + 30 + 8);
  });
  it('a menu opened from a popover in a visual viewport frame is placed after the popover moved', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const c = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>first</button><button ref={b} onClick={() => force(2)}>anchor</button>
        <Popover open onClose={() => flushSync(() => setMenu(true))} anchor={a.current} aria-label="a">in</Popover>
        <Popover open onClose={() => {}} anchor={b.current} aria-label="filters" placement="bottom-start">
          <button ref={c}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={c.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const first = screen.getByText('first'), anchor = screen.getByText('anchor');
    let y = 100;
    first.getBoundingClientRect = () => new DOMRect(16, 100, 200, 40);
    anchor.getBoundingClientRect = () => new DOMRect(300, y, 200, 40);
    fireEvent.click(first); fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = screen.getByText('sort');
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    set({ height: 700 }, 'resize');   /* both are to be placed in the next frame */
    first.style.display = 'none';   /* the first closes there; its onClose opens the menu at once */
    y = 300;   /* and the layout moved the popover's anchor */
    await frame();
    const menu = screen.getByRole('menu', { name: 'sort by' });
    expect(pop.style.top).toBe('348px');
    expect(parseFloat(menu.style.top) - parseFloat(pop.style.top)).toBe(8 + 30 + 8);
  });
  it('a menu an onClose opens in the viewport event is placed, as it asked, after its popover moved', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.classList.contains('sg-popover') ? 100 : this.classList.contains('sg-menu') ? 150 : 0;
    });
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const c = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={a} onClick={() => force(1)}>first</button><button ref={b} onClick={() => force(2)}>anchor</button>
        <Popover open onClose={() => flushSync(() => setMenu(true))} anchor={a.current} aria-label="a">in</Popover>
        <Popover open onClose={() => {}} anchor={b.current} aria-label="filters" placement="bottom-start">
          <button ref={c}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={c.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
      </>);
    }
    render(<T />);
    const first = screen.getByText('first'), anchor = screen.getByText('anchor');
    let y = 550;
    first.getBoundingClientRect = () => new DOMRect(16, 100, 200, 40);
    anchor.getBoundingClientRect = () => new DOMRect(300, y, 200, 40);
    fireEvent.click(first); fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = screen.getByText('sort');
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    /* the first's anchor is gone by the event: its onClose opens the menu there, below its button near the bottom
       (it flips above for now); the layout moved the popover's anchor up, to be placed in the frame */
    first.style.display = 'none'; y = 250;
    set({ height: 700 }, 'resize');
    await frame();
    const menu = screen.getByRole('menu', { name: 'sort by' });
    expect(pop.style.top).toBe('298px');
    expect(menu.dataset.side).toBe('bottom');   /* the side it asked for: there is room now */
    expect(parseFloat(menu.style.top) - parseFloat(pop.style.top)).toBe(8 + 30 + 8);
  });
  it('a resize an onClose sends while panels are placed starts the round again, outermost first', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const c = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0); const [menu, setMenu] = useState(false);
      return (<>
        <button ref={b} onClick={() => force(2)}>anchor</button><button ref={a} onClick={() => force(1)}>first</button>
        <Popover open onClose={() => {}} anchor={b.current} aria-label="filters" placement="bottom-start">
          <button ref={c} onClick={() => setMenu(true)}>sort</button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={c.current} aria-label="sort by">
            <MenuItem onSelect={() => {}}>name</MenuItem>
          </Menu>
        </Popover>
        <Popover open onClose={() => { y = 300; dispatchEvent(new Event('resize')); }} anchor={a.current}
          aria-label="a">in</Popover>
      </>);
    }
    let y = 100;
    render(<T />);
    const first = screen.getByText('first'), anchor = screen.getByText('anchor');
    first.getBoundingClientRect = () => new DOMRect(16, 500, 200, 40);
    anchor.getBoundingClientRect = () => new DOMRect(300, y, 200, 40);
    fireEvent.click(anchor);
    const pop = await screen.findByRole('dialog', { name: 'filters' });
    const sort = screen.getByText('sort');
    const at = (k: 'left' | 'top') => parseFloat(pop.style[k]) + 8;
    sort.getBoundingClientRect = () => new DOMRect(at('left'), at('top'), 80, 30);
    fireEvent.click(sort);
    const menu = await screen.findByRole('menu', { name: 'sort by' });
    fireEvent.click(first);
    await screen.findByRole('dialog', { name: 'a' });
    /* the popover is placed first; then the other's anchor is found gone, and its onClose moves the popover's anchor
       and sends a resize; the menu, inside the popover, must be placed after the popover's second placement */
    first.style.display = 'none';
    act(() => { dispatchEvent(new Event('resize')); });
    expect(pop.style.top).toBe('348px');
    expect(parseFloat(menu.style.top) - parseFloat(pop.style.top)).toBe(8 + 30 + 8);
  });
  it('a point still in what is shown after a keyboard comes up is placed in what is left', async () => {
    render(<Popover open onClose={() => {}} anchor={new DOMRect(100, 150, 0, 0)} aria-label="p">in</Popover>);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.style.top).toBe('158px'); expect(panel.dataset.side).toBe('bottom');
    set({ height: 250 }, 'resize'); await frame();   /* 150 + 8 + 100 is past 250 - 12: above it now */
    expect(panel.dataset.side).toBe('top'); expect(panel.style.top).toBe(`${150 - 8 - 100}px`);
  });
  it('known limit: a point the keyboard covers after the panel opened moves across only', async () => {
    render(<Popover open onClose={() => {}} anchor={new DOMRect(100, 400, 0, 0)} aria-label="p">in</Popover>);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.style.top).toBe('408px');
    set({ height: 300 }, 'resize'); await frame();   /* the point is under the keyboard: not in view any more */
    expect(panel.style.top).toBe('408px');
  });
  it('asks again when an anchor that came back is lost a second time', async () => {
    const onClose = vi.fn();
    function R() {
      const a = useRef<HTMLButtonElement>(null); const [, force] = useState(0);
      return (<><button ref={a} onClick={() => force(1)}>field</button>
        <Popover open onClose={onClose} anchor={a.current} aria-label="p"><button>in</button></Popover></>);
    }
    render(<R />);
    const anchor = screen.getByText('field');
    anchor.getBoundingClientRect = () => new DOMRect(16, 250, 200, 40);
    fireEvent.click(anchor);
    await screen.findByRole('dialog', { name: 'p' });
    anchor.style.display = 'none'; act(() => { dispatchEvent(new Event('resize')); });   /* the app keeps it open */
    anchor.style.display = ''; resized(anchor);   /* back at a breakpoint */
    anchor.style.display = 'none'; act(() => { dispatchEvent(new Event('resize')); });
    expect(onClose.mock.calls).toEqual([['anchor'], ['anchor']]);
  });
  it('a classic scrollbar coming or going is not a change of the view', async () => {
    const { panel } = await opened();
    panel.dataset.side = 'mark';   /* placed again, it would be set afresh */
    const cw = Object.getOwnPropertyDescriptor(document.documentElement, 'clientWidth');
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: innerWidth - 15 });
    try {
      set({ width: innerWidth - 15 }, 'resize'); await frame();   /* a scrollbar came: the gutter took 15 px */
      expect(panel.dataset.side).toBe('mark');
    } finally {
      if (cw) Object.defineProperty(document.documentElement, 'clientWidth', cw);
      else delete (document.documentElement as { clientWidth?: number }).clientWidth;
    }
  });
  it('…but a narrower view with no scrollbar\'s change is one', async () => {
    const { panel } = await opened();
    panel.dataset.side = 'mark';
    set({ width: innerWidth - 15 }, 'resize'); await frame();   /* the gutter as it was */
    expect(panel.dataset.side).toBe('bottom');
  });
  it('a height cap that grows back after a zoom keeps a point\'s panel on its side', async () => {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      const room = parseFloat(this.style.getPropertyValue('--_view-h')) || 999;
      return this.classList.contains('sg-popover') ? Math.min(350, room - 24) : 0;
    });
    set({ width: 1024 / 3, height: 256, scale: 3 });
    render(<Popover open onClose={() => {}} anchor={new DOMRect(100, 200, 0, 0)} aria-label="p">in</Popover>);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.dataset.side).toBe('top');   /* 232 px high: no room below 200 in 256 */
    set({ width: 1024, height: 768, scale: 1 }, 'resize'); await frame();
    expect(panel.style.getPropertyValue('--_view-h')).toBe('768px');
    resized(panel);   /* 350 px high now: below would fit, it stays above */
    expect(panel.dataset.side).toBe('top'); expect(panel.style.top).toBe('12px');
  });
  it('a cap that was to grow is not written if the view shrank again before the frame', async () => {
    set({ width: 1024 / 3, height: 256, scale: 3 });
    const { panel } = await opened(100);
    set({ width: 1024 / 2, height: 384, scale: 2 }, 'scroll');   /* zooming out: to grow in the frame... */
    set({ width: 1024 / 4, height: 192, scale: 4 }, 'scroll');   /* ...but zoomed in again before it */
    await frame();
    expect(panel.style.getPropertyValue('--_view-h')).toBe('256px');
  });
  it('the height cap taken zoomed in grows back when zoomed out', async () => {
    set({ width: 1024 / 3, height: 256, scale: 3 });
    const { panel } = await opened(100);
    expect(panel.style.getPropertyValue('--_view-h')).toBe('256px');
    set({ width: 1024, height: 768, scale: 1 }, 'resize'); await frame();   /* the same size on the screen */
    expect(panel.style.getPropertyValue('--_view-h')).toBe('768px');
  });
  it('a frame asked for by a panel that then closes is given up', async () => {
    const { anchor } = await opened();
    const cancel = vi.spyOn(window, 'cancelAnimationFrame');
    anchor.getBoundingClientRect = () => new DOMRect(16, 240, 200, 40);
    fireEvent.scroll(document);   /* a frame asked for */
    fireEvent.click(anchor);   /* closes before it */
    await waitFor(() => expect(cancel).toHaveBeenCalled());
  });
  it('a point scrolled out of view keeps the edge that meets it when a keyboard caps its height', async () => {
    /* a popover as tall as the room lets it be, up to 300 px */
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
      const room = parseFloat(this.style.getPropertyValue('--_view-h')) || 999;
      return this.classList.contains('sg-popover') ? Math.min(300, room - 24) : 0;
    });
    const sy = Object.getOwnPropertyDescriptor(window, 'scrollY');
    try {
      const point = new DOMRect(500, 400, 0, 0);
      render(<Popover open onClose={() => {}} anchor={point} placement="top" aria-label="p">in</Popover>);
      const panel = await screen.findByRole('dialog', { name: 'p' });
      expect(panel.style.top).toBe('92px');   /* its bottom 8 px above the point */
      /* the page scrolled the point out of view, then a keyboard leaves 200 px: 176 px high now, its bottom stays */
      Object.defineProperty(window, 'scrollY', { configurable: true, value: 1000 });
      vv.pageTop = 1000; fireEvent.scroll(window);
      set({ height: 200 }); vv.pageTop = 1000; vv.dispatchEvent(new Event('resize'));
      await frame();
      expect(panel.style.getPropertyValue('--_view-h')).toBe('200px');
      expect(panel.style.top).toBe(`${392 - 176}px`);
    } finally {
      if (sy) Object.defineProperty(window, 'scrollY', sy); else delete (window as { scrollY?: number }).scrollY;
    }
  });
  it('no anchor: the middle of the part shown; placed again when the room changes, kept through a pan', async () => {
    set({ width: 512, height: 384, scale: 2, offsetLeft: 100, offsetTop: 50 });
    render(<Popover open onClose={() => {}} anchor={null} aria-label="p"><button>in</button></Popover>);
    const panel = await screen.findByRole('dialog', { name: 'p' });
    expect(panel.style.left).toBe(`${100 + 256 - 100}px`); expect(panel.style.top).toBe(`${50 + 192 + 8}px`);
    set({ offsetLeft: 0, offsetTop: 0 }, 'scroll'); await frame();   /* a pan: it stays */
    expect(panel.style.left).toBe('256px');
    /* a keyboard: 150 px high on the screen, 75 here; the point is still shown, the panel no longer fits below */
    set({ height: 384 - 75 }, 'resize'); await frame();
    expect(panel.dataset.side).toBe('top'); expect(panel.style.top).toBe(`${50 + 192 - 8 - 100}px`);
  });
  describe('a list never covers its anchor (#240)', () => {
    /* the stylesheets' declaration that a list can shrink; a list `natural` px high, capped by --_room-h and --_view-h
       as its max-height would; a 200 × 100 popover */
    let natural = 300, wide = 300, scrolled = 0, style: HTMLStyleElement;
    const list = (el: HTMLElement) => el.classList.contains('sg-listbox') || el.classList.contains('sg-menu');
    beforeEach(() => {
      natural = 300; wide = 300; scrolled = 0;
      style = document.createElement('style');
      style.textContent = '.sg-menu, .sg-listbox { --_min-room: 52px; }';
      document.head.appendChild(style);
      vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return list(this) ? wide : this.classList.contains('sg-popover') ? 200 : 0; });
      vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
        if (this.classList.contains('sg-popover')) return 100;
        if (!list(this)) return 0;
        const room = parseFloat(this.style.getPropertyValue('--_room-h')), view = parseFloat(this.style.getPropertyValue('--_view-h'));
        const h = Math.min(natural, room >= 0 ? room : Infinity, view >= 0 ? view - 24 : Infinity);
        /* laid out taller, its list can scroll less: the browser takes the scroll back to what is left, for good */
        scrolled = Math.min(scrolled, natural - h);
        return h;
      });
    });
    afterEach(() => { style.remove(); });
    const opts = ['박지민', 'Lee Sora', '김하늘', 'Choi Yuna', '정다온', 'Han Mira', '오세훈', 'Kang Jun'].map((l, i) => ({ value: `p${i}`, label: l }));
    /* a Combobox whose field (its control) is at `y`, 40 px high; opened by a tap on the field, as on a phone */
    async function combo(y: number, multiple = false, high = 40) {
      const { container } = render(multiple ? <Combobox multiple label="담당자" options={opts} defaultValue={[]} /> : <Combobox label="담당자" options={opts} />);
      const control = container.querySelector<HTMLElement>('.sg-field__control')!;
      let box = new DOMRect(16, y, 300, high);
      control.getBoundingClientRect = () => box;
      fireEvent.click(screen.getByRole('combobox'));
      const panel = document.querySelector<HTMLElement>('.sg-listbox')!;
      return { control, panel, grow: (h: number) => { box = new DOMRect(16, y, 300, h); } };
    }
    const top = (p: HTMLElement) => parseFloat(p.style.top);
    const covers = (p: HTMLElement, a: DOMRect) => top(p) < a.bottom && top(p) + p.offsetHeight > a.top;
    it('a list that fits neither side over a keyboard takes the larger one, capped to it, clear of its field', async () => {
      set({ height: 400 });   /* the keyboard is up: 210 px above the field at 230, 110 below */
      const { control, panel } = await combo(230);
      expect(panel.dataset.side).toBe('top');
      expect(panel.style.getPropertyValue('--_room-h')).toBe('210px');
      expect(panel.offsetHeight).toBe(210);
      expect(top(panel)).toBe(230 - 8 - 210);
      expect(covers(panel, control.getBoundingClientRect())).toBe(false);
    });
    it('the cap follows the keyboard as it rises in steps, and grows back as it goes down', async () => {
      const { control, panel } = await combo(100);   /* 80 px above the field: below is the larger side */
      expect(panel.dataset.side).toBe('bottom'); expect(top(panel)).toBe(148);
      expect(panel.offsetHeight).toBe(300);
      set({ height: 500 }, 'resize'); await frame();   /* 340 below: still fits */
      expect(panel.style.getPropertyValue('--_room-h')).toBe('340px'); expect(panel.offsetHeight).toBe(300);
      set({ height: 400 }, 'resize'); await frame();   /* 240 below: capped, on the same side */
      expect(panel.dataset.side).toBe('bottom'); expect(top(panel)).toBe(148);
      expect(panel.style.getPropertyValue('--_room-h')).toBe('240px'); expect(panel.offsetHeight).toBe(240);
      expect(covers(panel, control.getBoundingClientRect())).toBe(false);
      set({ height: innerHeight }, 'resize'); await frame();
      expect(panel.style.getPropertyValue('--_room-h')).toBe(`${innerHeight - 140 - 20}px`); expect(panel.offsetHeight).toBe(300);
    });
    it('its own resizes do not place it again: no flip, no move, the cap unchanged', async () => {
      set({ height: 400 });
      const { panel } = await combo(230);
      const was = { top: panel.style.top, side: panel.dataset.side, room: panel.style.getPropertyValue('--_room-h') };
      for (let i = 0; i < 3; i++) resized(panel);   /* the cap applied, observed */
      natural = 500; resized(panel);   /* filtered to more rows: still capped */
      natural = 120; resized(panel);   /* fewer: shorter, its bottom still against the field */
      expect(panel.dataset.side).toBe(was.side); expect(panel.style.getPropertyValue('--_room-h')).toBe(was.room);
      expect(top(panel) + 120).toBe(230 - 8);
      natural = 300; resized(panel);
      expect(panel.style.top).toBe(was.top);
    });
    it('a field that takes another line of chips: the list is placed against its new edge', async () => {
      const { control, panel, grow } = await combo(100, true);
      expect(top(panel)).toBe(148);
      expect(observedBox.get(control)).toBe('border-box');   /* its border box: what it is placed against */
      grow(72); resized(control); await frame();
      expect(top(panel)).toBe(100 + 72 + 8);
      expect(covers(panel, control.getBoundingClientRect())).toBe(false);
    });
    it('where the list was scrolled to is kept when it is placed again', async () => {
      const { panel } = await combo(100);
      set({ height: 400 }, 'resize'); await frame();
      const sc = panel.querySelector<HTMLElement>('[data-sg-content]')!;
      Object.defineProperty(sc, 'scrollTop', { configurable: true, get: () => scrolled, set: (v: number) => { scrolled = Math.max(0, Math.min(v, natural - panel.offsetHeight)); } });
      sc.scrollTop = 120;
      expect(sc.scrollTop).toBe(60);   /* 300 px of rows in 240: 60 px to scroll */
      natural = 340; sc.scrollTop = 100;
      set({ height: 380 }, 'resize'); await frame();
      expect(panel.style.getPropertyValue('--_room-h')).toBe('220px');
      expect(sc.scrollTop).toBe(100);   /* the cap taken off to measure, the list fits the view: back to 0; put back */
    });
    it('a point\'s menu keeps its side and stays against the point when it changes size after a pan', async () => {
      /* zoomed so the view is 100–500 in the window; the point at 300: 180 px either side, below as asked */
      set({ width: 512, height: 400, scale: 2, offsetTop: 100 });
      render(<Menu open onClose={() => {}} anchor={new DOMRect(100, 300, 0, 0)} aria-label="m"><MenuItem>a</MenuItem></Menu>);
      const panel = await screen.findByRole('menu', { name: 'm' });
      expect(panel.dataset.side).toBe('bottom'); expect(top(panel)).toBe(308);
      expect(panel.style.getPropertyValue('--_room-h')).toBe('180px');
      /* a pan up: 88 px left below the point. Not placed again; its own resize keeps it below, against the point */
      set({ offsetTop: 0 }, 'scroll'); await frame();
      wide = 320; resized(panel);   /* wider (and taller, but capped) */
      expect(panel.dataset.side).toBe('bottom'); expect(top(panel)).toBe(308);
    });
    it('zoomed back out, the room on its side grows back with the view, on the same side', async () => {
      set({ width: 1024 / 3, height: 256, scale: 3 });   /* zoomed in: 96 px below the field at 100, 80 above */
      const { panel } = await combo(100);
      expect(panel.dataset.side).toBe('bottom'); expect(panel.style.getPropertyValue('--_room-h')).toBe('96px');
      set({ width: 1024, height: 768, scale: 1 }, 'resize'); await frame();   /* the same size on the screen */
      expect(panel.style.getPropertyValue('--_room-h')).toBe(`${768 - 140 - 20}px`);
      expect(panel.offsetHeight).toBe(300); expect(panel.dataset.side).toBe('bottom'); expect(top(panel)).toBe(148);
    });
    it('zoomed back out, a list above its field grows upwards, its bottom still against the field', async () => {
      /* zoomed in three times, the part shown 100–356: the field at 280 has 160 px above, 16 below */
      set({ width: 1024 / 3, height: 256, scale: 3, offsetTop: 100 });
      const { control, panel } = await combo(280);
      expect(panel.dataset.side).toBe('top'); expect(panel.offsetHeight).toBe(160); expect(top(panel)).toBe(112);
      /* zoomed out (the same size on the screen): 260 px above now; the event's scroll place is read before it */
      set({ width: 1024, height: 768, scale: 1, offsetTop: 0 }, 'resize'); await frame();
      expect(panel.style.getPropertyValue('--_room-h')).toBe('260px');
      expect(panel.dataset.side).toBe('top'); expect(top(panel)).toBe(12); expect(top(panel) + panel.offsetHeight).toBe(280 - 8);
      expect(covers(panel, control.getBoundingClientRect())).toBe(false);
    });
    it('a keyboard rising keeps the active row in sight, as it was before the view shrank', async () => {
      const { panel } = await combo(100);   /* below, 300 px: all eight 36 px rows in sight */
      const sc = panel.querySelector<HTMLElement>('[data-sg-content]')!;
      Object.defineProperty(sc, 'scrollTop', { configurable: true, get: () => scrolled, set: (v: number) => { scrolled = Math.max(0, Math.min(v, natural - panel.offsetHeight)); } });
      /* layout offsets (not boxes: they would be scaled while it blooms): 36 px rows from 6 px down the list */
      Object.defineProperty(sc, 'clientHeight', { configurable: true, get: () => panel.offsetHeight });
      const rows = [...panel.querySelectorAll<HTMLElement>('[role=option]')];
      rows.forEach((o, i) => {
        Object.defineProperty(o, 'offsetTop', { configurable: true, get: () => 6 + i * 36 });
        Object.defineProperty(o, 'offsetHeight', { configurable: true, get: () => 36 });
        Object.defineProperty(o, 'offsetParent', { configurable: true, get: () => sc });
      });
      /* the last row active */
      for (let i = 0; i < 7; i++) fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
      const act = panel.querySelector<HTMLElement>('[data-active]');
      expect(act).toBe(rows[rows.length - 1]);
      set({ height: 250 }, 'resize'); await frame();   /* 90 px below the field now */
      expect(panel.offsetHeight).toBe(90);
      expect(sc.scrollTop).toBe(6 + 7 * 36 + 36 - 90);   /* its bottom at the list's */
    });
    it('a popover whose anchor grows is placed again, and a menu opened from inside it with it', async () => {
      function T() {
        const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
        const [, force] = useState(0); const [menu, setMenu] = useState(false);
        return (<>
          <button ref={a} onClick={() => force(1)}>anchor</button>
          <Popover open onClose={() => {}} anchor={a.current} aria-label="filters" placement="bottom-start">
            <button ref={b} onClick={() => setMenu(true)}>sort</button>
            <Menu open={menu} onClose={() => setMenu(false)} anchor={b.current} aria-label="sort by"><MenuItem onSelect={() => {}}>name</MenuItem></Menu>
          </Popover>
        </>);
      }
      render(<T />);
      const anchor = screen.getByText('anchor');
      let h = 40;
      anchor.getBoundingClientRect = () => new DOMRect(16, 100, 200, h);
      fireEvent.click(anchor);
      const pop = await screen.findByRole('dialog', { name: 'filters' });
      const sort = await screen.findByText('sort');
      sort.getBoundingClientRect = () => new DOMRect(parseFloat(pop.style.left) + 8, parseFloat(pop.style.top) + 8, 80, 30);
      fireEvent.click(sort);
      const menu = await screen.findByRole('menu', { name: 'sort by' });
      expect(parseFloat(pop.style.top)).toBe(148); expect(parseFloat(menu.style.top)).toBe(148 + 8 + 30 + 8);
      h = 72; resized(anchor); await frame();   /* only the outer anchor grows */
      expect(parseFloat(pop.style.top)).toBe(180); expect(parseFloat(menu.style.top)).toBe(180 + 8 + 30 + 8);
    });
    it('an anchor that grows does not place a panel it has nothing to do with again', async () => {
      const { control, grow } = await combo(100, true);
      render(<Popover open onClose={() => {}} anchor={new DOMRect(500, 400, 0, 0)} aria-label="other"><button>in</button></Popover>);
      const other = await screen.findByRole('dialog', { name: 'other' });
      set({ width: 512, height: 384, scale: 2, offsetTop: 50 }, 'resize', 'scroll'); await frame();   /* zoomed in, then */
      set({ offsetTop: 80 }, 'scroll'); await frame();   /* a pan: neither is placed again */
      other.dataset.side = 'mark';   /* placed again, it would be set back */
      grow(72); resized(control); await frame();
      expect(other.dataset.side).toBe('mark');
    });
    it('zoomed back out, a list that had no room beside a field taller than the part shown is placed again', async () => {
      /* the part shown 100–356, the field 102–354: no room either side, kept in view over it as a popover would be */
      set({ width: 1024 / 3, height: 256, scale: 3, offsetTop: 100 });
      const { control, panel } = await combo(102, false, 252);
      expect(panel.style.getPropertyValue('--_room-h')).toBe('');
      set({ width: 1024, height: 768, scale: 1, offsetTop: 0 }, 'resize'); await frame();
      expect(panel.dataset.side).toBe('bottom'); expect(top(panel)).toBe(354 + 8);
      expect(covers(panel, control.getBoundingClientRect())).toBe(false);
    });
    it('…also when the room it gets is on the other side', async () => {
      set({ width: 1024 / 3, height: 256, scale: 3, offsetTop: 512 });   /* the part shown 512–768, the field 514–766 */
      const { control, panel } = await combo(514, false, 252);
      set({ width: 1024, height: 768, scale: 1, offsetTop: 0 }, 'resize'); await frame();
      expect(panel.dataset.side).toBe('top'); expect(top(panel) + panel.offsetHeight).toBe(514 - 8);
      expect(covers(panel, control.getBoundingClientRect())).toBe(false);
    });
    it('a popover cannot shrink: no cap of its own, kept in the view as before (over its anchor if it must)', async () => {
      set({ height: 200 });   /* 78 px above the field at 90, 58 below: a 100 px popover fits neither */
      const { panel } = await opened(90);
      expect(panel.style.getPropertyValue('--_room-h')).toBe('');
      expect(panel.dataset.side).toBe('top'); expect(top(panel)).toBe(12);
    });
  });
});

describe('a cancelled swipe springs back', () => {
  const swipe = (el: Element, axis: 'x' | 'y', sign = 1) => {
    const at = (d: number) => ({ pointerId: 7, button: 0, pointerType: 'touch', clientX: 100 + (axis === 'x' ? sign * d : 0), clientY: 100 + (axis === 'y' ? sign * d : 0) });
    fireEvent.pointerDown(el, at(0));
    for (const d of [20, 120, 400]) fireEvent.pointerMove(window, at(d));
    fireEvent.pointerCancel(window, at(400));
  };
  it('sheet', () => {
    const onClose = vi.fn();
    render(<Sheet open onClose={onClose} title="s">body</Sheet>);
    swipe(screen.getByText('s'), 'y');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog').style.transform).toBe('');
  });
  it('drawer', () => {
    const onClose = vi.fn();
    render(<ThemeProvider theme={createTheme({ reduceMotion: false })}><Drawer open onClose={onClose} title="d">body</Drawer></ThemeProvider>);
    swipe(screen.getByText('body'), 'x');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog').style.transform).toBe('');
  });
  it('toast', async () => {
    function Push() { const toast = useToast(); return <button onClick={() => toast({ title: 'saved', duration: 60000 })}>push</button>; }
    render(<ThemeProvider theme={createTheme({ reduceMotion: false })}><Toaster><Push /></Toaster></ThemeProvider>);
    fireEvent.click(screen.getByText('push'));
    const t = (await screen.findByText('saved')).closest('.sg-toast') as HTMLElement;
    swipe(t, 'y', -1);   /* towards the top edge, well past the threshold */
    await act(async () => {});
    expect(screen.queryByText('saved')).not.toBeNull();
    expect(t.style.transform).toBe('');
  });
});

/* #211: a control that is dragged sideways itself (a Switch's thumb, a SegmentedControl's indicator, a draggable TabBar's
   selection, a PageControl's scrub) keeps the drag; the drawer around it stays where it is */
describe('a drag a control owns does not swipe the drawer', () => {
  const view = (onClose: () => void) => render(
    <ThemeProvider theme={createTheme({ reduceMotion: false })}>
      <Drawer open onClose={onClose} title="d">
        <p>body</p>
        <Switch aria-label="wifi" />
        <Switch aria-label="off" disabled />
        <SegmentedControl aria-label="view" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />
        <TabBar draggable aria-label="dragged" action={<TabBarAction icon={<span />} label="search" />}><Tab value="a" label="TA" /><Tab value="b" label="TB" /></TabBar>
        <TabBar aria-label="tapped"><Tab value="a" label="UA" /><Tab value="b" label="UB" /></TabBar>
        <PageControl count={3} label="pages" />
      </Drawer>
    </ThemeProvider>);
  const at = (d: number) => ({ pointerId: 9, button: 0, pointerType: 'touch', clientX: 100 + d, clientY: 100 });
  /* towards the drawer's edge (an end drawer leaves to the right), far past the swipe's threshold; the panel's
     transform is read while the finger is still down */
  const drag = (el: Element, release: 'up' | 'cancel' = 'cancel', steps = [20, 120, 400]) => {
    fireEvent.pointerDown(el, at(0));
    for (const d of steps) fireEvent.pointerMove(window, at(d));
    const moved = screen.getByRole('dialog').style.transform;
    if (release === 'up') fireEvent.pointerUp(window, at(400)); else fireEvent.pointerCancel(window, at(400));
    return moved;
  };
  it('the controls that own a sideways drag say so (a draggable TabBar on its track); a disabled Switch and a tapped TabBar do not', () => {
    view(() => {});
    expect(screen.getByRole('switch', { name: 'wifi' }).hasAttribute('data-sg-nodrag')).toBe(true);
    expect(screen.getByRole('switch', { name: 'off' }).hasAttribute('data-sg-nodrag')).toBe(false);
    expect(screen.getByRole('radiogroup', { name: 'view' }).hasAttribute('data-sg-nodrag')).toBe(true);
    const [dragged, tapped] = screen.getAllByRole('tablist');
    expect([dragged.hasAttribute('data-sg-nodrag'), tapped.hasAttribute('data-sg-nodrag')]).toEqual([true, false]);
    expect(screen.getByRole('navigation', { name: 'dragged' }).hasAttribute('data-sg-nodrag')).toBe(false);
    expect(screen.getByRole('group', { name: 'pages' }).hasAttribute('data-sg-nodrag')).toBe(true);
  });
  it('a drag on the body still swipes it (the check below would see a swipe)', () => {
    view(() => {});
    expect(drag(screen.getByText('body'))).not.toBe('');
  });
  it('a swipe from a draggable TabBar\'s action (beside the track, it does not drag) still swipes the drawer', () => {
    view(() => {});
    expect(drag(screen.getByRole('button', { name: 'search' }))).not.toBe('');
  });
  it('a Switch dragged across and released: the switch turns on, the drawer stays where it is and open', () => {
    const onClose = vi.fn();
    view(onClose);
    const sw = screen.getByRole('switch', { name: 'wifi' });
    /* a 51 × 31 switch at (80, 85) with a 27 px thumb: jsdom lays nothing out, and the switch measures itself as the
       drag starts. The drag stays within its reach (it lets go of a pointer that strays 120 px past its side) */
    Object.defineProperty(sw, 'clientWidth', { configurable: true, value: 51 });
    Object.defineProperty(sw.querySelector('.sg-switch__thumb')!, 'offsetHeight', { configurable: true, value: 27 });
    sw.getBoundingClientRect = () => new DOMRect(80, 85, 51, 31);
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(drag(sw.querySelector('.sg-switch__knob')!, 'up', [10, 25, 40])).toBe('');
    expect(sw.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('dialog').style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });
  it.each([
    ['a Switch\'s thumb', () => screen.getByRole('switch', { name: 'wifi' }).querySelector('.sg-switch__knob')!],
    ['a SegmentedControl\'s selection', () => screen.getByRole('radio', { name: 'A' })],
    ['a draggable TabBar\'s selection', () => screen.getByRole('tab', { name: 'TA' })],
    ['a PageControl\'s dots', () => screen.getByRole('group', { name: 'pages' }).querySelector('.sg-pagecontrol__dot')!],
  ])('%s: the drag stays with it', (_, target) => {
    const onClose = vi.fn();
    view(onClose);
    expect(drag(target())).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('Menu', () => {
  it('Tab closes it and gives focus back to its button, from where the browser moves on', async () => {
    const onClose = vi.fn();
    function T() {
      const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={ref} onClick={() => setOpen(true)}>more</button>
        <Menu open={open} onClose={(r) => { onClose(r); setOpen(false); }} anchor={ref.current} aria-label="m"><MenuItem>x</MenuItem></Menu></>);
    }
    render(<T />);
    fireEvent.click(screen.getByText('more'));
    await waitFor(() => expect(document.activeElement?.textContent).toBe('x'));
    const e = tab();
    expect(e.defaultPrevented).toBe(false);   /* not in a trap: the browser's own Tab goes on from the button */
    expect(document.activeElement?.textContent).toBe('more');
    expect(onClose).toHaveBeenCalledWith('backdrop');
  });

  it('an item\'s onClick runs and the item is still chosen; preventDefault keeps the menu open', async () => {
    const onClose = vi.fn(), select = vi.fn(), click = vi.fn();
    const { rerender } = render(<Menu open onClose={onClose} anchor={null} aria-label="m"><MenuItem onClick={click} onSelect={select}>x</MenuItem></Menu>);
    fireEvent.click(await screen.findByRole('menuitem'));
    expect(click).toHaveBeenCalled(); expect(select).toHaveBeenCalled(); expect(onClose).toHaveBeenCalledWith('select');
    onClose.mockClear(); select.mockClear();
    rerender(<Menu open onClose={onClose} anchor={null} aria-label="m"><MenuItem onClick={(e) => e.preventDefault()} onSelect={select}>x</MenuItem></Menu>);
    fireEvent.click(screen.getByRole('menuitem'));
    expect(select).not.toHaveBeenCalled(); expect(onClose).not.toHaveBeenCalled();
  });
});

describe('ContextMenu', () => {
  it('lifts a copy with the item\'s own corners (a row, a card), not a fixed radius', async () => {
    render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><div tabIndex={0} style={{ borderRadius: '22px' }}>card</div></ContextMenu>);
    fireEvent.contextMenu(screen.getByText('card'));
    await screen.findByRole('menu');
    expect((document.querySelector('.sg-lift') as HTMLElement).style.borderRadius).toBe('22px');
  });
  it('lifts a copy of the nodes as they are, which acts as nothing of its own: no ids, names or form, inert, current values, no frame loaded anew (M5, #395)', async () => {
    render(
      <form id="f">
        <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row">
          <div id="card" tabIndex={0}>
            <input id="q" name="q" form="f" autoFocus={false} defaultValue="first" />
            <input type="radio" name="pick" value="a" defaultChecked />
            <textarea name="note" defaultValue="old" />
            <select name="size" defaultValue="s"><option value="s">S</option><option value="m">M</option></select>
            <iframe title="map" src="about:blank" />
            <svg><defs><linearGradient id="g1" /><clipPath id="c1"><rect width="1" height="1" /></clipPath></defs>
              <rect id="r1" fill="url(#g1)" clipPath="url('#c1')" style={{ stroke: 'url(#g1)' }} /><use href="#r1" /></svg>
          </div>
        </ContextMenu>
      </form>,
    );
    const card = document.getElementById('card')!;
    (card.querySelector('input[name="q"]') as HTMLInputElement).value = 'typed';
    (card.querySelector('textarea') as HTMLTextAreaElement).value = 'new';
    (card.querySelector('select') as HTMLSelectElement).value = 'm';
    fireEvent.contextMenu(card);
    await screen.findByRole('menu');
    const copy = document.querySelector('.sg-lift')!.firstElementChild as HTMLElement;
    expect(document.querySelector('.sg-lift')!.hasAttribute('inert')).toBe(true);
    expect(copy.querySelectorAll('[name], [form], [autofocus]')).toHaveLength(0);
    expect([...copy.querySelectorAll('[id]')].map((e) => e.id).filter((x) => document.querySelectorAll(`[id="${x}"]`).length > 1)).toEqual([]);
    expect(copy.hasAttribute('id')).toBe(false);
    expect((copy.querySelector('input:not([type])') as HTMLInputElement).value).toBe('typed');
    expect((copy.querySelector('input[type="radio"]') as HTMLInputElement).checked).toBe(true);
    expect((card.querySelector('input[type="radio"]') as HTMLInputElement).checked).toBe(true);   /* not taken by the copy */
    expect((copy.querySelector('textarea') as HTMLTextAreaElement).value).toBe('new');
    expect((copy.querySelector('select') as HTMLSelectElement).value).toBe('m');
    expect(copy.querySelector('iframe')).toBeNull();
    expect((document.getElementById('f') as HTMLFormElement).elements).toHaveLength(4);   /* the original's controls only */
    /* SVG ids renamed together with the references to them inside the copy */
    const rect = copy.querySelector('rect[fill]')!, g = copy.querySelector('linearGradient')!.id, c = copy.querySelector('clipPath')!.id;
    expect(g).not.toBe('g1'); expect(c).not.toBe('c1');
    expect(rect.getAttribute('fill')).toBe(`url(#${g})`);
    expect(rect.getAttribute('clip-path')).toBe(`url('#${c}')`);
    expect((rect as SVGElement).style.stroke).toContain(g);
    expect(copy.querySelector('use')!.getAttribute('href')).toBe(`#${rect.id}`);
  });
  it('the item itself may be a frame or a video, drawn as a box; a select with nothing chosen stays so (M5, #395)', async () => {
    render(<>
      <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="map" previewSelector="iframe"><div tabIndex={0}>map<iframe title="map" src="about:blank" /></div></ContextMenu>
      <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="pick"><div tabIndex={0}>pick<select defaultValue="b"><option value="a">A</option><option value="b">B</option></select></div></ContextMenu>
    </>);
    fireEvent.contextMenu(screen.getByText('map'));
    await screen.findByRole('menu');
    expect(document.querySelector('.sg-lift iframe')).toBeNull();
    expect(document.querySelector('.sg-lift')!.firstElementChild!.tagName).toBe('SPAN');
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(document.querySelector('.sg-lift')).toBeNull());
    (screen.getByText('pick').querySelector('select') as HTMLSelectElement).selectedIndex = -1;
    fireEvent.contextMenu(screen.getByText('pick'));
    await screen.findByRole('menu');
    expect((document.querySelector('.sg-lift select') as HTMLSelectElement).selectedIndex).toBe(-1);
  });
  it('a child that takes the focus announces Shift+F10 and the Menu key after its own shortcuts, with no aria-haspopup; one that cannot is left alone (#301)', () => {
    const { unmount } = render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><button type="button" aria-keyshortcuts="Delete">photo</button></ContextMenu>);
    const b = screen.getByText('photo');
    expect(b.getAttribute('aria-keyshortcuts')).toBe('Delete Shift+F10 ContextMenu');
    expect(b.hasAttribute('aria-haspopup')).toBe(false);
    unmount();
    render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><div>card</div></ContextMenu>);
    expect(screen.getByText('card').hasAttribute('aria-keyshortcuts')).toBe(false);
  });
  it('keeps the announced keys up to date as the same child is disabled, enabled or given keys of its own, and gives its own back (#301)', async () => {
    const Row = ({ off, keys }: { off?: boolean; keys?: string }) => <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><button type="button" disabled={off} aria-keyshortcuts={keys}>photo</button></ContextMenu>;
    const { rerender, unmount } = render(<Row off />);
    const b = screen.getByText('photo');
    const keys = async () => { await act(async () => {}); return b.getAttribute('aria-keyshortcuts'); };   /* the observer's turn */
    expect(await keys()).toBeNull();
    rerender(<Row />);
    expect(await keys()).toBe('Shift+F10 ContextMenu');
    rerender(<Row keys="Delete" />);
    expect(await keys()).toBe('Delete Shift+F10 ContextMenu');
    rerender(<Row keys="Delete" off />);
    expect(await keys()).toBe('Delete');
    rerender(<Row keys="Delete" />);
    expect(await keys()).toBe('Delete Shift+F10 ContextMenu');
    unmount();
    expect(b.getAttribute('aria-keyshortcuts')).toBe('Delete');
  });
  it('a change of the child\'s own keys is its own, even one that matches what was written, or a removal while disabled (#301)', async () => {
    const Row = ({ off, keys }: { off?: boolean; keys?: string }) => <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><button type="button" disabled={off} aria-keyshortcuts={keys}>photo</button></ContextMenu>;
    const { rerender } = render(<Row />);
    const b = screen.getByText('photo');
    const keys = async () => { await act(async () => {}); return b.getAttribute('aria-keyshortcuts'); };
    rerender(<Row keys="Shift+F10 ContextMenu" />);
    rerender(<Row keys="Shift+F10 ContextMenu" off />);
    expect(await keys()).toBe('Shift+F10 ContextMenu');
    rerender(<Row keys="Delete" off />);
    expect(await keys()).toBe('Delete');
    rerender(<Row off />);
    expect(await keys()).toBeNull();
  });
  it('an editing host (contentEditable) announces them too', () => {
    render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><div contentEditable suppressContentEditableWarning>note</div></ContextMenu>);
    expect(screen.getByText('note').getAttribute('aria-keyshortcuts')).toBe('Shift+F10 ContextMenu');
  });
  it('contenteditable="FALSE" is not an editing host (the value is not case-sensitive)', () => {
    render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><div contentEditable={'FALSE' as unknown as boolean}>plain</div></ContextMenu>);
    expect(screen.getByText('plain').hasAttribute('aria-keyshortcuts')).toBe(false);
  });
  it('unbound in the same turn as its own keys change, the child keeps its newest keys', () => {
    const Row = ({ keys }: { keys: string }) => <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><button type="button" aria-keyshortcuts={keys}>photo</button></ContextMenu>;
    const { rerender, unmount } = render(<Row keys="Delete" />);
    const b = screen.getByText('photo');
    rerender(<Row keys="Escape" />);
    unmount();
    expect(b.getAttribute('aria-keyshortcuts')).toBe('Escape');
  });
  it('a row of a roving list (tabIndex -1) announces them too', () => {
    render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><div role="row" tabIndex={-1}>r</div></ContextMenu>);
    expect(screen.getByText('r').getAttribute('aria-keyshortcuts')).toBe('Shift+F10 ContextMenu');
  });
  it('follows a child whose element is replaced', async () => {
    function Row({ editing }: { editing: boolean }) { return editing ? <div tabIndex={0}>row</div> : <span tabIndex={0}>row</span>; }
    const { rerender } = render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><Row editing={false} /></ContextMenu>);
    rerender(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><Row editing /></ContextMenu>);
    await act(async () => {});   /* the mutation observer's turn */
    const row = screen.getByText('row');
    expect(row.tagName).toBe('DIV');
    fireEvent.contextMenu(row);
    expect(await screen.findByRole('menu')).toBeTruthy();
  });
});

describe('direction of anchored panels', () => {
  /* jsdom computes direction from the element's own style only, so the anchors carry it */
  it('a menu takes its anchor\'s direction, and so does a context menu its opener\'s', async () => {
    function Anchored() {
      const [el, setEl] = useState<HTMLButtonElement | null>(null);
      return <><button ref={setEl} style={{ direction: 'rtl' }}>open</button><Menu open={!!el} onClose={() => {}} anchor={el} aria-label="m"><MenuItem>a</MenuItem></Menu></>;
    }
    const { unmount } = render(<Anchored />);
    expect((await screen.findByRole('menu', { name: 'm' })).getAttribute('dir')).toBe('rtl');
    unmount();
    render(<ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="row"><div tabIndex={0} style={{ direction: 'rtl' }}>row</div></ContextMenu>);
    fireEvent.contextMenu(screen.getByText('row'));
    expect((await screen.findByRole('menu')).getAttribute('dir')).toBe('rtl');
  });
});

describe('Toast', () => {
  it('leaves in 110 ms under reduced motion', async () => {
    const spy = vi.spyOn(Element.prototype, 'animate');
    function Push() { const toast = useToast(); return <button onClick={() => toast({ title: 'saved', action: { label: 'undo', onClick: () => {} } })}>push</button>; }
    render(<ThemeProvider theme={createTheme({ reduceMotion: true })}><Toaster><Push /></Toaster></ThemeProvider>);
    fireEvent.click(screen.getByText('push'));
    spy.mockClear();
    fireEvent.click(await screen.findByText('undo'));
    expect(spy.mock.calls.some(([, o]) => (o as KeyframeAnimationOptions)?.duration === 110)).toBe(true);
    spy.mockRestore();
  });
});

/* the toasts' clock stops while the pointer is over them or the focus is in one (WCAG 2.2.1); a toast leaving with the
   focus gives it back; the oldest of four leaves as a toast leaves */
describe('Drawer: first focus', () => {
  it('passes over a data-autofocus mark on a disabled control, to the body\'s first control', async () => {
    render(<Drawer open onClose={() => {}} title="d"><button data-autofocus disabled>off</button><button>first</button></Drawer>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('first')));
  });
  it('passes over a mark that does not take the focus (hidden, or not focusable at all), to the next way in', async () => {
    /* jsdom focuses a hidden input; an element that is not focusable stands for it */
    render(<Drawer open onClose={() => {}} title="d"><div data-autofocus>note</div><button>first</button></Drawer>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('first')));
  });
  it('takes a later usable mark over the body\'s first control when the first mark is disabled', async () => {
    render(<Drawer open onClose={() => {}} title="d"><button data-autofocus disabled>off</button><button>first</button><button data-autofocus>marked</button></Drawer>);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('marked')));
  });
});

describe('Toaster: time, focus and the fourth toast', () => {
  afterEach(() => { vi.useRealTimers(); });
  const view = (opts: Parameters<ReturnType<typeof useToast>>[0]) => {
    function Push() { const toast = useToast(); return <button onClick={() => toast(opts)}>push</button>; }
    return render(<ThemeProvider theme={createTheme({ reduceMotion: false })}><Toaster><Push /></Toaster></ThemeProvider>);
  };
  it('holds while the pointer is over the toasts, and runs on with what was left', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    view({ title: 'saved', duration: 1000 });
    fireEvent.click(screen.getByText('push'));
    const region = screen.getByRole('region');
    act(() => { vi.advanceTimersByTime(600); });
    fireEvent.pointerEnter(screen.getByText('saved'));
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(region.querySelector('.sg-toast')).not.toBeNull();
    fireEvent.pointerLeave(screen.getByText('saved'));
    await act(async () => { vi.advanceTimersByTime(300); });
    expect(region.querySelector('.sg-toast')).not.toBeNull();   /* 400 ms were left */
    await act(async () => { vi.advanceTimersByTime(200); });
    expect(region.querySelector('.sg-toast')).toBeNull();
  });
  it('is not held for good by a toast taken away under the pointer: the next element the pointer comes over lets go', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    function Push() { const toast = useToast(); return (<>
      <button onClick={() => toast({ title: 'kept', duration: 1000 })}>one</button>
      <button onClick={() => toast({ title: 'gone', duration: 1000, action: { label: 'undo', onClick: () => {} } })}>two</button>
    </>); }
    render(<ThemeProvider theme={createTheme({ reduceMotion: false })}><Toaster><Push /></Toaster></ThemeProvider>);
    fireEvent.click(screen.getByText('one')); fireEvent.click(screen.getByText('two'));
    const undo = screen.getByText('undo').closest('button')!;
    fireEvent.pointerEnter(undo);
    fireEvent.click(undo);   /* it leaves from under the pointer: no pointerleave follows */
    await act(async () => {});
    expect(screen.queryByText('gone')).toBeNull();
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(screen.queryByText('kept')).not.toBeNull();   /* still held: the pointer has not moved */
    fireEvent.pointerOver(document.body);
    await act(async () => { vi.advanceTimersByTime(1100); });
    expect(screen.queryByText('kept')).toBeNull();
  });
  it('holds while the focus is in a toast; leaving, it gives the focus back to where it came from', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const undo = vi.fn();
    view({ title: 'deleted', duration: 1000, action: { label: 'undo', onClick: undo } });
    const push = screen.getByText('push');
    push.focus(); fireEvent.click(push);
    const action = screen.getByText('undo').closest('button')!;
    act(() => { action.focus(); });
    await act(async () => { vi.advanceTimersByTime(5000); });
    expect(screen.queryByText('deleted')).not.toBeNull();
    fireEvent.click(action);
    expect(undo).toHaveBeenCalled();
    expect(document.activeElement).toBe(push);
    await act(async () => {});
    expect(screen.queryByText('deleted')).toBeNull();
  });
  it('leaving, a toast takes no second press and no focus', async () => {
    holdAnimations();
    const undo = vi.fn();
    view({ title: 'deleted', duration: 60000, action: { label: 'undo', onClick: undo } });
    fireEvent.click(screen.getByText('push'));
    const action = screen.getByText('undo').closest('button')!;
    fireEvent.click(action); fireEvent.click(action);
    expect(undo).toHaveBeenCalledTimes(1);
    expect(action.closest<HTMLElement>('.sg-toast')!.inert).toBe(true);
  });
  it('gives the focus to the top modal when where it came from is covered by a newer one', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { container } = view({ title: 'deleted', duration: 1000, action: { label: 'undo', onClick: () => {} } });
    const push = screen.getByText('push');
    push.focus(); fireEvent.click(push);
    const action = screen.getByText('undo').closest('button')!;
    act(() => { action.focus(); });
    /* a modal opens over the page meanwhile: the layer stack hides the page */
    container.setAttribute('aria-hidden', 'true');
    const modal = document.createElement('div');
    modal.setAttribute('aria-modal', 'true'); modal.tabIndex = -1; document.body.append(modal);
    try {
      fireEvent.click(action);
      expect(document.activeElement).toBe(modal);
    } finally { modal.remove(); container.removeAttribute('aria-hidden'); }
  });
  it('lets go once the control that had the focus is taken out of a toast', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    function Once() { const [on, set] = useState(true); return on ? <button onClick={() => set(false)}>once</button> : null; }
    view({ title: <Once />, duration: 1000 });
    fireEvent.click(screen.getByText('push'));
    const once = screen.getByText('once');
    act(() => { once.focus(); });
    await act(async () => { vi.advanceTimersByTime(3000); });
    expect(document.querySelector('.sg-toast')).not.toBeNull();   /* held */
    fireEvent.click(once);   /* gone with the focus: no blur reaches the toaster */
    await act(async () => {});
    await act(async () => { vi.advanceTimersByTime(1100); });
    expect(document.querySelector('.sg-toast')).toBeNull();
  });
  it('a drag still going on a toast that has begun to leave does not move it or cut its exit short', async () => {
    holdAnimations();
    view({ title: 'note', duration: 60000 });
    fireEvent.click(screen.getByText('push'));
    const oldest = document.querySelector<HTMLElement>('.sg-toast')!;
    const cancel = vi.fn();
    vi.spyOn(oldest, 'getAnimations').mockReturnValue([{ cancel } as unknown as Animation]);
    fireEvent.pointerDown(oldest, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 50, clientY: 50 });
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: 'mouse', clientX: 50, clientY: 40 });
    for (let i = 0; i < 3; i++) fireEvent.click(screen.getByText('push'));   /* the oldest is pushed out */
    await act(async () => {});
    expect(oldest.inert).toBe(true);
    const at = oldest.style.transform; cancel.mockClear();
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: 'mouse', clientX: 50, clientY: 20 });
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: 'mouse', clientX: 50, clientY: 20 });
    expect(cancel).not.toHaveBeenCalled();
    expect(oldest.style.transform).toBe(at);
    expect(oldest.isConnected).toBe(true);
  });
  it('the oldest of four leaves as a toast leaves, not cut from the stack', async () => {
    const spy = holdAnimations();
    view({ title: 'note', duration: 60000 });
    for (let i = 0; i < 4; i++) fireEvent.click(screen.getByText('push'));
    await act(async () => {});
    const toasts = [...document.querySelectorAll<HTMLElement>('.sg-toast')];
    expect(toasts).toHaveLength(4);   /* the oldest is still there, on its way out */
    const exits = spy.mock.instances.length ? spy.mock.calls.filter(([, o]) => (o as KeyframeAnimationOptions)?.duration === 200) : [];
    expect(exits).toHaveLength(1);
    expect(spy.mock.contexts[spy.mock.calls.findIndex(([, o]) => (o as KeyframeAnimationOptions)?.duration === 200)]).toBe(toasts[0]);
  });
});

describe('review follow-ups', () => {
  it('a popover whose last control is followed by controls out of the Tab order still hands Tab on in a dialog', async () => {
    const closed = vi.fn();
    function T() {
      const a = useRef<HTMLButtonElement>(null); const [pop, setPop] = useState(false);
      return (
        <Dialog open onClose={() => {}} title="Edit" actions={<><button ref={a} onClick={() => setPop(true)}>options</button><button>save</button></>}>
          <Popover open={pop} onClose={(r) => { closed(r); setPop(false); }} anchor={a.current} aria-label="options">
            <div role="tablist"><button role="tab" tabIndex={0}>one</button><button role="tab" tabIndex={-1}>two</button></div>
          </Popover>
        </Dialog>
      );
    }
    render(<T />);
    const options = screen.getByText('options');
    options.focus(); fireEvent.click(options);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('one'));
    expect(tab().defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledWith('backdrop');
    expect(document.activeElement?.textContent).toBe('save');
  });

  /* compatibility guard: passes on main too, kept so the anchor-change check never closes twice */
  it('closes once when the app clears the anchor in onClose', async () => {
    const onClose = vi.fn();
    function T() {
      const [anchor, setAnchor] = useState<HTMLElement | null>(null);
      return (<><button onClick={(e) => setAnchor(e.currentTarget)}>more</button>
        <Menu open={anchor !== null} onClose={(r) => { onClose(r); setAnchor(null); }} anchor={anchor} aria-label="m"><MenuItem>x</MenuItem></Menu></>);
    }
    render(<T />);
    fireEvent.click(screen.getByText('more'));
    await screen.findByRole('menu');
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    expect(onClose.mock.calls).toEqual([['escape']]);
  });

  it('a panel that is leaving is out of reach (inert) while it folds away', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={ref} onClick={() => setOpen(true)}>more</button>
        <Menu open={open} onClose={() => setOpen(false)} anchor={ref.current} aria-label="m"><MenuItem>x</MenuItem></Menu></>);
    }
    holdAnimations();
    render(<T />);
    fireEvent.click(screen.getByText('more'));
    const menu = await screen.findByRole('menu');
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(menu.isConnected).toBe(true);   /* its exit is still running */
    expect(menu.hasAttribute('inert')).toBe(true);
  });

  it.each([['accepts', true], ['declines', false]])('Tab from a menu whose parent %s the close', async (_, accept) => {
    const closed = vi.fn();
    function T() {
      const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<><button ref={ref} onClick={() => setOpen(true)}>more</button>
        <Menu open={open} onClose={(r) => { closed(r); if (accept) setOpen(false); }} anchor={ref.current} aria-label="m"><MenuItem>x</MenuItem></Menu></>);
    }
    holdAnimations();
    render(<T />);
    fireEvent.click(screen.getByText('more'));
    const menu = await screen.findByRole('menu');
    await waitFor(() => expect(document.activeElement?.textContent).toBe('x'));
    act(() => { tab(); });
    expect(closed).toHaveBeenCalledWith('backdrop');
    expect(document.activeElement?.textContent).toBe('more');
    expect(menu.isConnected).toBe(true);
    /* a menu kept open (a form with unsaved edits) stays usable */
    expect(menu.hasAttribute('inert')).toBe(accept);
  });

  it('a dialog closed while the menu that opened it is still folding away gives focus to the menu\'s button', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null);
      const [menu, setMenu] = useState(false), [dialog, setDialog] = useState(false);
      return (<>
        <button ref={ref} onClick={() => setMenu(true)}>more</button>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => setDialog(true)}>delete</MenuItem></Menu>
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Delete?" actions={<Button>OK</Button>} />
      </>);
    }
    render(<T />);
    const more = screen.getByText('more');
    more.focus(); fireEvent.click(more);
    const item = await screen.findByRole('menuitem', { name: 'delete' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    holdAnimations();   /* the menu's 150 ms exit has not ended when Escape closes the dialog */
    fireEvent.click(item);
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(item.isConnected).toBe(true);
    expect(document.activeElement).toBe(more);
  });

  it('a popover whose last controls are in a disabled fieldset hands Tab on from its last enabled one', async () => {
    const closed = vi.fn();
    function T() {
      const a = useRef<HTMLButtonElement>(null); const [pop, setPop] = useState(false);
      return (
        <Dialog open onClose={() => {}} title="Edit" actions={<><button ref={a} onClick={() => setPop(true)}>options</button><button>save</button></>}>
          <Popover open={pop} onClose={(r) => { closed(r); setPop(false); }} anchor={a.current} aria-label="options">
            <button>one</button><fieldset disabled><button>two</button></fieldset>
          </Popover>
        </Dialog>
      );
    }
    render(<T />);
    const options = screen.getByText('options');
    options.focus(); fireEvent.click(options);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('one'));
    expect(tab().defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledWith('backdrop');
    expect(document.activeElement?.textContent).toBe('save');
  });

  it('Tab moves on from where focus goes back when the anchor cannot take focus (a <span>)', async () => {
    function T() {
      const [span, setSpan] = useState<HTMLElement | null>(null); const [open, setOpen] = useState(false);
      return (<>
        <button onClick={() => setOpen(true)}>open</button>
        <span ref={setSpan}>about</span>
        <Popover open={open} onClose={() => setOpen(false)} anchor={span} aria-label="p"><button>one</button></Popover>
      </>);
    }
    render(<T />);
    const open = screen.getByText('open');
    open.focus(); fireEvent.click(open);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('one'));
    expect(tab().defaultPrevented).toBe(false);   /* the browser's own Tab goes on from the button */
    expect(document.activeElement).toBe(open);
  });
  it('placed again on another side, it folds towards the new place', async () => {
    const el = (r: DOMRect) => <Popover open onClose={() => {}} anchor={r} aria-label="p"><button>in</button></Popover>;
    const size = { w: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth'), h: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight') };
    Object.defineProperty(HTMLElement.prototype, 'offsetWidth', { configurable: true, get: () => 200 });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get: () => 150 });
    try {
      const { rerender } = render(el(new DOMRect(100, 100, 40, 20)));
      const panel = await screen.findByRole('dialog', { name: 'p' });
      expect(panel.dataset.side).toBe('bottom');
      const before = panel.style.transformOrigin;
      rerender(el(new DOMRect(100, innerHeight - 30, 40, 20)));   /* no room below: it goes above */
      expect(panel.dataset.side).toBe('top');
      expect(panel.style.transformOrigin).not.toBe(before);
      expect(panel.style.transformOrigin.split(' ')[1]).toBe('150px');   /* its bottom edge, against the anchor */
    } finally {
      for (const [k, d] of [['offsetWidth', size.w], ['offsetHeight', size.h]] as const) if (d) Object.defineProperty(HTMLElement.prototype, k, d); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
    }
  });
  it('Tab moves on from the anchor, not from where focus was when a shortcut opened the menu', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null); const [open, setOpen] = useState(false);
      return (<>
        <input aria-label="search" onKeyDown={(e) => { if (e.key === 'k' && e.metaKey) setOpen(true); }} />
        <button ref={ref}>more</button>
        <Menu open={open} onClose={() => setOpen(false)} anchor={ref.current} aria-label="m"><MenuItem>x</MenuItem></Menu>
      </>);
    }
    render(<T />);
    const search = screen.getByLabelText('search');
    search.focus(); fireEvent.keyDown(search, { key: 'k', metaKey: true });
    await waitFor(() => expect(document.activeElement?.textContent).toBe('x'));
    expect(tab().defaultPrevented).toBe(false);   /* the browser's own Tab goes on from the button */
    expect(document.activeElement?.textContent).toBe('more');
  });

  /* compatibility guard: passes on main too, kept so the popover's own Tab never overrides its content's */
  it('a Tab the content takes (a text area that indents) does not close the popover', async () => {
    const onClose = vi.fn();
    render(<Popover open onClose={onClose} anchor={null} aria-label="note"><textarea aria-label="text" onKeyDown={(e) => { if (e.key === 'Tab') e.preventDefault(); }} /></Popover>);
    const ta = await screen.findByLabelText('text');
    ta.focus();
    tab();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('Tab from a menu in a popover in a dialog moves on inside the dialog', async () => {
    const closed = vi.fn();
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [pop, setPop] = useState(false), [menu, setMenu] = useState(false);
      return (
        <Dialog open onClose={() => {}} title="Edit" actions={<><button ref={a} onClick={() => setPop(true)}>options</button><button>save</button></>}>
          <Popover open={pop} onClose={(r) => { closed('popover', r); setPop(false); }} anchor={a.current} aria-label="options">
            <button>first</button><button ref={b} onClick={() => setMenu(true)}>sort</button>
            <Menu open={menu} onClose={(r) => { closed('menu', r); setMenu(false); }} anchor={b.current} aria-label="sort by"><MenuItem>name</MenuItem></Menu>
          </Popover>
        </Dialog>
      );
    }
    render(<T />);
    const options = screen.getByText('options');
    options.focus(); fireEvent.click(options);
    const sort = await screen.findByText('sort');
    sort.focus(); fireEvent.click(sort);
    await waitFor(() => expect(document.activeElement?.textContent).toBe('name'));
    expect(tab().defaultPrevented).toBe(true);
    expect(closed.mock.calls).toEqual([['menu', 'backdrop'], ['popover', 'backdrop']]);
    expect(document.activeElement?.textContent).toBe('save');
  });

  it('a dialog opened by an item of a menu that unmounts at once gives focus back to the menu\'s button', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null);
      const [menu, setMenu] = useState(false), [dialog, setDialog] = useState(false);
      return (<>
        <button ref={ref} onClick={() => setMenu(true)}>more</button>
        {menu && <Menu open onClose={() => setMenu(false)} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => setDialog(true)}>delete</MenuItem></Menu>}
        <Dialog open={dialog} onClose={() => setDialog(false)} title="Delete?" actions={<Button>OK</Button>} />
      </>);
    }
    render(<T />);
    const more = screen.getByText('more');
    more.focus(); fireEvent.click(more);
    const item = await screen.findByRole('menuitem', { name: 'delete' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    fireEvent.click(item);
    expect(screen.queryByRole('menu')).toBeNull();
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(document.activeElement).toBe(more);
  });

  /* #307: the item both unmounts the menu and mounts an overlay whose field takes the focus in the same commit. The
     menu gives its button the focus back only in its passive cleanup, after the overlay's field already holds it */
  for (const [name, overlay] of [
    ['Sheet', (close: () => void) => <Sheet open onClose={close} title="Rename"><input aria-label="name" autoFocus /></Sheet>],
    ['Dialog', (close: () => void) => <Dialog open onClose={close} title="Rename"><input aria-label="name" autoFocus /></Dialog>],
  ] as const) {
    it(`${name} with an autoFocus field, mounted by an item of a menu that unmounts in the same commit, gives the focus back to the menu's button (#307)`, async () => {
      function T() {
        const ref = useRef<HTMLButtonElement>(null);
        const [menu, setMenu] = useState(false), [open, setOpen] = useState(false);
        return (<>
          <button ref={ref} onClick={() => setMenu(true)}>more</button>
          {menu && <Menu open onClose={() => setMenu(false)} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => { setMenu(false); setOpen(true); }}>rename</MenuItem></Menu>}
          {open && overlay(() => setOpen(false))}
        </>);
      }
      render(<T />);
      const more = screen.getByText('more');
      more.focus(); fireEvent.click(more);
      const item = await screen.findByRole('menuitem', { name: 'rename' });
      await waitFor(() => expect(document.activeElement).toBe(item));
      fireEvent.click(item);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('name')));
      act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
      await waitFor(() => expect(screen.queryByLabelText('name')).toBeNull());
      expect(document.activeElement).toBe(more);
    });
  }

  it('a menu hidden by Suspense with the focus in it, then taken down in a later commit that opens an unrelated dialog: the dialog does not send the focus to that menu\'s button (#307)', async () => {
    const gate = { hold: false, wake: () => {} };
    function Gate() { if (gate.hold) throw new Promise<void>((r) => { gate.wake = r; }); return null; }
    let anchor: HTMLButtonElement | null = null;
    const view = (menu: boolean, dialog: boolean) => (<>
      <button ref={(e) => { anchor = e; }}>more</button>
      {menu && <Suspense fallback={<p>loading</p>}><Menu open onClose={() => {}} anchor={anchor} aria-label="actions"><MenuItem>rename</MenuItem></Menu><Gate /></Suspense>}
      {dialog && <Dialog open onClose={() => {}} title="Other"><input aria-label="other" autoFocus /></Dialog>}
    </>);
    const { rerender } = render(view(false, false));
    const more = screen.getByText('more');
    more.focus();
    rerender(view(true, false));
    const item = await screen.findByRole('menuitem', { name: 'rename' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    /* hidden by Suspense, the focus still in it: its record is left, the panel still in the page */
    gate.hold = true; rerender(view(true, false)); await act(async () => {});
    expect(screen.getByText('loading')).toBeTruthy();
    (document.activeElement as HTMLElement | null)?.blur?.();
    document.body.focus();
    /* a later commit takes the hidden menu down and opens a dialog, the focus on <body> */
    rerender(view(false, true)); await act(async () => {});
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('other')));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    rerender(view(false, false)); await act(async () => {});
    expect(document.activeElement).not.toBe(more);
  });

  it('a menu hidden by Suspense with the focus in it, then taken down in the next synchronous commit (flushSync, back to back) that opens an unrelated dialog: the dialog does not send the focus to that menu\'s button (#307)', async () => {
    const gate = { hold: false, wake: () => {} };
    function Gate() { if (gate.hold) throw new Promise<void>((r) => { gate.wake = r; }); return null; }
    let anchor: HTMLButtonElement | null = null;
    const view = (menu: boolean, dialog: boolean) => (<>
      <button ref={(e) => { anchor = e; }}>more</button>
      {menu && <Suspense fallback={<p>loading</p>}><Menu open onClose={() => {}} anchor={anchor} aria-label="actions"><MenuItem>rename</MenuItem></Menu><Gate /></Suspense>}
      {dialog && <Dialog open onClose={() => {}} title="Other"><input aria-label="other" autoFocus /></Dialog>}
    </>);
    const { rerender } = render(view(false, false));
    const more = screen.getByText('more');
    more.focus();
    rerender(view(true, false));
    const item = await screen.findByRole('menuitem', { name: 'rename' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    /* hidden by Suspense, the focus still in it: its record is left, the panel still in the page */
    gate.hold = true;
    act(() => {
      flushSync(() => rerender(view(true, false)));
      (document.activeElement as HTMLElement | null)?.blur?.();
      flushSync(() => rerender(view(false, true)));
    });
    await act(async () => {});
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('other')));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    rerender(view(false, false)); await act(async () => {});
    expect(document.activeElement).not.toBe(more);
  });

  it('the same under StrictMode: the replayed opening keeps the way back (#307)', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null);
      const [menu, setMenu] = useState(false), [open, setOpen] = useState(false);
      return (<>
        <button ref={ref} onClick={() => setMenu(true)}>more</button>
        {menu && <Menu open onClose={() => setMenu(false)} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => { setMenu(false); setOpen(true); }}>rename</MenuItem></Menu>}
        {open && <Dialog open onClose={() => setOpen(false)} title="Rename"><input aria-label="name" autoFocus /></Dialog>}
      </>);
    }
    render(<StrictMode><T /></StrictMode>);
    const more = screen.getByText('more');
    more.focus(); fireEvent.click(more);
    const item = await screen.findByRole('menuitem', { name: 'rename' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    fireEvent.click(item);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('name')));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByLabelText('name')).toBeNull());
    expect(document.activeElement).toBe(more);
  });

  it('the same, with the overlay before the menu in the tree: it gives the focus back to the menu\'s button, not the item that went (#307)', async () => {
    function T() {
      const ref = useRef<HTMLButtonElement>(null);
      const [menu, setMenu] = useState(false), [open, setOpen] = useState(false);
      return (<>
        {open && <Dialog open onClose={() => setOpen(false)} title="Rename"><input aria-label="name" autoFocus /></Dialog>}
        <div>
          <button ref={ref} onClick={() => setMenu(true)}>more</button>
          {menu && <Menu open onClose={() => setMenu(false)} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => { setMenu(false); setOpen(true); }}>rename</MenuItem></Menu>}
        </div>
      </>);
    }
    render(<T />);
    const more = screen.getByText('more');
    more.focus(); fireEvent.click(more);
    const item = await screen.findByRole('menuitem', { name: 'rename' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    fireEvent.click(item);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('name')));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByLabelText('name')).toBeNull());
    expect(document.activeElement).toBe(more);
  });

  it('a menu opened from a popover\'s button, both taken down as its item opens an overlay with an autoFocus field: the focus goes back to the popover\'s button (#307)', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [pop, setPop] = useState(false), [menu, setMenu] = useState(false), [open, setOpen] = useState(false);
      return (<>
        <button ref={a} onClick={() => setPop(true)}>filters</button>
        {pop && <Popover open onClose={() => setPop(false)} anchor={a.current} aria-label="filters">
          <button ref={b} onClick={() => setMenu(true)}>more</button>
          {menu && <Menu open onClose={() => setMenu(false)} anchor={b.current} aria-label="actions"><MenuItem onSelect={() => { setMenu(false); setPop(false); setOpen(true); }}>rename</MenuItem></Menu>}
        </Popover>}
        {open && <Sheet open onClose={() => setOpen(false)} title="Rename"><input aria-label="name" autoFocus /></Sheet>}
      </>);
    }
    render(<T />);
    const filters = screen.getByText('filters');
    filters.focus(); fireEvent.click(filters);
    const more = await screen.findByText('more');
    more.focus(); fireEvent.click(more);
    const item = await screen.findByRole('menuitem', { name: 'rename' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    fireEvent.click(item);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('name')));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByLabelText('name')).toBeNull());
    expect(document.activeElement).toBe(filters);
  });

  it('a menu opened from a popover\'s button, both taken down as its item opens an overlay with an autoFocus field, the menu opened with nothing focused (a press in Safari): the focus goes back to the popover\'s button (#307)', async () => {
    function T() {
      const a = useRef<HTMLButtonElement>(null), b = useRef<HTMLButtonElement>(null);
      const [pop, setPop] = useState(false), [menu, setMenu] = useState(false), [open, setOpen] = useState(false);
      return (<>
        <button ref={a} onClick={() => setPop(true)}>filters</button>
        {pop && <Popover open onClose={() => setPop(false)} anchor={a.current} aria-label="filters">
          <button ref={b} onClick={() => setMenu(true)}>more</button>
          {menu && <Menu open onClose={() => setMenu(false)} anchor={b.current} aria-label="actions"><MenuItem onSelect={() => { setMenu(false); setPop(false); setOpen(true); }}>rename</MenuItem></Menu>}
        </Popover>}
        {open && <Sheet open onClose={() => setOpen(false)} title="Rename"><input aria-label="name" autoFocus /></Sheet>}
      </>);
    }
    render(<T />);
    const filters = screen.getByText('filters');
    filters.focus(); fireEvent.click(filters);
    const more = await screen.findByText('more');
    (document.activeElement as HTMLElement).blur(); fireEvent.click(more);
    const item = await screen.findByRole('menuitem', { name: 'rename' });
    await waitFor(() => expect(document.activeElement).toBe(item));
    fireEvent.click(item);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText('name')));
    act(() => { fireEvent.keyDown(document.activeElement!, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByLabelText('name')).toBeNull());
    expect(document.activeElement).toBe(filters);
  });
});

/* Suspense hiding a page that holds an open overlay (the docs show the loading page while the next page's module
   loads) runs the hidden tree's layout effect cleanups, not its passive ones. The overlay's layer is set aside in its
   place: the loading page is not locked, not hidden from assistive technology, and Escape is not taken. Shown again,
   it is the same opening (no second layer, no entrance, the focus back inside); closing it leaves nothing (#79) */
describe('an open overlay hidden by Suspense and shown again (#79)', () => {
  const gate = { hold: false, wake: () => {} };
  function Gate() { if (gate.hold) throw new Promise<void>((r) => { gate.wake = r; }); return null; }
  const hide = async (rerender: (ui: ReactElement) => void, ui: ReactElement) => { gate.hold = true; rerender(ui); await act(async () => {}); };
  const reveal = async (rerender: (ui: ReactElement) => void, ui: ReactElement) => { gate.hold = false; rerender(ui); await act(async () => { gate.wake(); }); };
  const hiddenFromAT = () => [...document.body.children].filter((c) => c.getAttribute('aria-hidden') === 'true').length;
  const dialogEl = () => (screen.queryByRole('dialog')!);
  const overlays: [string, (open: boolean, onClose: () => void) => ReactElement][] = [
    ['Sheet', (open, onClose) => <Sheet open={open} onClose={onClose} title="s">body <button>inside</button></Sheet>],
    ['Drawer', (open, onClose) => <Drawer open={open} onClose={onClose} title="d">body <button>inside</button></Drawer>],
    ['Dialog', (open, onClose) => <Dialog open={open} onClose={onClose} title="t">body</Dialog>],
  ];
  for (const [name, overlay] of overlays) {
    it(`${name}: set aside while hidden; the same opening when shown; nothing left once closed`, async () => {
      gate.hold = false;
      const onClose = vi.fn();
      const view = (open: boolean) => <Suspense fallback={<p>loading</p>}>{overlay(open, onClose)}<Gate /></Suspense>;
      const { rerender } = render(view(true));
      await act(async () => {});
      expect(topLayerCount()).toBe(1);
      expect(document.body.style.overflow).toBe('hidden');
      await hide(rerender, view(true));
      expect(screen.getByText('loading')).toBeTruthy();
      expect(document.body.style.overflow).toBe('');
      expect(hiddenFromAT()).toBe(0);
      act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
      expect(onClose).not.toHaveBeenCalled();
      const anim = vi.spyOn(Element.prototype, 'animate');
      await reveal(rerender, view(true));
      expect(topLayerCount()).toBe(1);
      expect(document.body.style.overflow).toBe('hidden');
      expect(anim).not.toHaveBeenCalled();
      expect(dialogEl().contains(document.activeElement)).toBe(true);
      anim.mockRestore();
      rerender(view(false));
      await waitFor(() => expect(topLayerCount()).toBe(0));
      await waitFor(() => expect(document.body.style.overflow).toBe(''));
      expect(hiddenFromAT()).toBe(0);
    });
  }
  it('gives the focus back to the button that opened it, when it is closed after being shown again', async () => {
    gate.hold = false;
    function Page({ open }: { open: boolean }) { return <><button>opener</button><Sheet open={open} onClose={() => {}} title="s">body <button>inside</button></Sheet></>; }
    const outside = <button>outside</button>;
    const view = (open: boolean) => <>{outside}<Suspense fallback={<p>loading</p>}><Page open={open} /><Gate /></Suspense></>;
    const { rerender } = render(view(false));
    screen.getByRole('button', { name: 'opener' }).focus();
    rerender(view(true));
    await act(async () => {});
    await hide(rerender, view(true));
    screen.getByRole('button', { name: 'outside' }).focus();   /* the focus moved on while the page was hidden */
    await reveal(rerender, view(true));
    rerender(view(false));
    await waitFor(() => expect(topLayerCount()).toBe(0));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'opener' }));
  });
  it('closed while hidden: shown again, it does not lock the page or take the focus, and goes', async () => {
    gate.hold = false;
    const view = (open: boolean) => <><button>outside</button><Suspense fallback={<p>loading</p>}><Sheet open={open} onClose={() => {}} title="s">body</Sheet><Gate /></Suspense></>;
    const { rerender } = render(view(true));
    await act(async () => {});
    await hide(rerender, view(true));
    gate.hold = true; rerender(view(false)); await act(async () => {});
    screen.getByRole('button', { name: 'outside' }).focus();
    const locks: string[] = [];
    const obs = new MutationObserver(() => locks.push(document.body.style.overflow));
    obs.observe(document.body, { attributes: true, attributeFilter: ['style'] });
    await reveal(rerender, view(false));
    await waitFor(() => expect(topLayerCount()).toBe(0));
    obs.disconnect();
    expect(locks).not.toContain('hidden');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'outside' }));
  });
  /* #115: closed while hidden, with a modal opened meanwhile outside the boundary and the focus on <body>: its
     opener lies under that modal, hidden from assistive technology, so the focus goes into the modal */
  it('closed while hidden under a dialog opened meanwhile: the focus goes into that dialog, not to its opener', async () => {
    gate.hold = false;
    const view = (open: boolean, other: boolean) => <>
      <button>opener</button>
      <Dialog open={other} onClose={() => {}} title="other" actions={<button>ok</button>}>body</Dialog>
      <Suspense fallback={<p>loading</p>}><Sheet open={open} onClose={() => {}} title="s">body <button>inside</button></Sheet><Gate /></Suspense></>;
    screen.queryByRole('button', { name: 'opener' });
    const { rerender } = render(view(false, false));
    screen.getByRole('button', { name: 'opener' }).focus();
    rerender(view(true, false)); await act(async () => {});
    await hide(rerender, view(true, false));
    gate.hold = true; rerender(view(true, true)); await act(async () => {});   /* a dialog opens outside */
    const other = screen.getByRole('dialog');
    expect(other.contains(document.activeElement)).toBe(true);
    (document.activeElement as HTMLElement).blur();   /* the focus on <body> */
    gate.hold = true; rerender(view(false, true)); await act(async () => {});   /* the hidden sheet is closed */
    await reveal(rerender, view(false, true));
    await waitFor(() => expect(topLayerCount()).toBe(1));
    expect(other.contains(document.activeElement)).toBe(true);
  });
  it('hidden while closing: it still goes', async () => {
    gate.hold = false;
    const view = (open: boolean) => <Suspense fallback={<p>loading</p>}><Sheet open={open} onClose={() => {}} title="s">body</Sheet><Gate /></Suspense>;
    const { rerender } = render(view(true));
    await act(async () => {});
    rerender(view(false));   /* the exit starts */
    await hide(rerender, view(false));
    await reveal(rerender, view(false));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(topLayerCount()).toBe(0);
    expect(document.body.style.overflow).toBe('');
  });
  it('keeps nested overlays in order: Escape still closes the inner one first', async () => {
    gate.hold = false;
    const closed: string[] = [];
    /* the inner one opened from the outer one, as a person would */
    const view = (inner: boolean) => <Suspense fallback={<p>loading</p>}>
      <Dialog open onClose={() => closed.push('dialog')} title="outer">outer
        <Sheet open={inner} onClose={() => closed.push('sheet')} title="inner">inner</Sheet>
      </Dialog><Gate /></Suspense>;
    const { rerender } = render(view(false));
    await act(async () => {});
    rerender(view(true));
    await act(async () => {});
    expect(topLayerCount()).toBe(2);
    await hide(rerender, view(true));
    await reveal(rerender, view(true));
    expect(topLayerCount()).toBe(2);
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(closed).toEqual(['sheet']);
  });
  it('a drag cut short by the hide is cancelled: released over the fallback it does not dismiss, and the Sheet comes back at rest', async () => {
    gate.hold = false;
    const onClose = vi.fn();
    const view = () => <Suspense fallback={<p>loading</p>}><Sheet open onClose={onClose} title="s">body</Sheet><Gate /></Suspense>;
    const { rerender } = render(view());
    await act(async () => {});
    const panel = screen.getByRole('dialog');
    const at = (d: number) => ({ pointerId: 7, button: 0, pointerType: 'touch', clientX: 100, clientY: 100 + d });
    fireEvent.pointerDown(screen.getByText('s'), at(0));
    for (const d of [20, 120, 300]) fireEvent.pointerMove(window, at(d));
    expect(panel.style.transform).not.toBe('');
    await hide(rerender, view());
    fireEvent.pointerMove(window, at(500));
    fireEvent.pointerUp(window, at(500));   /* over the loading page */
    expect(onClose).not.toHaveBeenCalled();
    await reveal(rerender, view());
    expect(panel.style.transform).toBe('');
  });
  it('a Dialog whose last button went while hidden takes the focus itself when shown again', async () => {
    gate.hold = false;
    const view = (withButton: boolean) => <><button>outside</button><Suspense fallback={<p>loading</p>}>
      <Dialog open onClose={() => {}} title="t">{withButton ? <button>only</button> : 'text'}</Dialog><Gate /></Suspense></>;
    const { rerender } = render(view(true));
    await act(async () => {});
    await hide(rerender, view(true));
    gate.hold = true; rerender(view(false)); await act(async () => {});
    screen.getByRole('button', { name: 'outside' }).focus();
    await reveal(rerender, view(false));
    const d = screen.queryByRole('dialog')!;
    expect(d.contains(document.activeElement)).toBe(true);
  });
  it('a Menu set aside is not closed by a press on the fallback, nor by its anchor hidden with it', async () => {
    gate.hold = false;
    const onClose = vi.fn();
    function Page({ open }: { open: boolean }) {
      const ref = useRef<HTMLButtonElement>(null);
      return <><button ref={ref}>more</button><Menu open={open} onClose={onClose} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => {}}>one</MenuItem></Menu></>;
    }
    const view = (open: boolean) => <Suspense fallback={<p>loading</p>}><Page open={open} /><Gate /></Suspense>;
    const { rerender } = render(view(false));
    rerender(view(true));
    await act(async () => {});
    const more = screen.getByText('more');
    expect(topLayerCount()).toBe(1);
    await hide(rerender, view(true));
    fireEvent.pointerDown(screen.getByText('loading'));
    resized(more);   /* hidden with the page: no box */
    expect(onClose.mock.calls).toEqual([]);
    await reveal(rerender, view(true));
    expect(onClose.mock.calls).toEqual([]);
    expect(topLayerCount()).toBe(1);
    expect(screen.getByRole('menu')).toBeTruthy();
  });
  it('nested anchored panels shown again are placed outermost first', async () => {
    gate.hold = false;
    /* layout stand-in: the page's button sits at `top`; a button inside a panel sits 10 px below the panel's top */
    let top = 40;
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const el = this as HTMLElement;
      if (el.id === 'a') return new DOMRect(10, top, 40, 20);
      const panel = el.parentElement?.closest<HTMLElement>('[role=dialog], [role=menu]');
      if (el.tagName === 'BUTTON' && panel) return new DOMRect(10, (parseFloat(panel.style.top) || 0) + 10, 40, 20);
      return new DOMRect(0, 0, 0, 0);
    });
    function Page() {
      const [a, setA] = useState<HTMLButtonElement | null>(null), [b, setB] = useState<HTMLButtonElement | null>(null), [c, setC] = useState<HTMLButtonElement | null>(null);
      return <><button id="a" ref={setA}>a</button>
        <Popover open onClose={() => {}} anchor={a} aria-label="one"><button ref={setB}>b</button>
          <Popover open onClose={() => {}} anchor={b} aria-label="two"><button ref={setC}>c</button>
            <Menu open onClose={() => {}} anchor={c} aria-label="three"><MenuItem onSelect={() => {}}>x</MenuItem></Menu>
          </Popover>
        </Popover></>;
    }
    const view = () => <Suspense fallback={<p>loading</p>}><Page /><Gate /></Suspense>;
    const { rerender } = render(view());
    await act(async () => {});
    const tops = () => [screen.getByRole('dialog', { name: 'one' }), screen.getByRole('dialog', { name: 'two' }), screen.getByRole('menu', { name: 'three' })].map((p) => parseFloat(p.style.top));
    await hide(rerender, view());
    top = 100;   /* the page's button moved while hidden */
    await reveal(rerender, view());
    /* each against its anchor where that is now: the same step from panel to panel, the first below the moved button */
    const [t1, t2, t3] = tops();
    expect(t1).toBeGreaterThan(120);
    expect(t2 - t1).toBe(t3 - t2);
    expect(t2 - t1).toBeGreaterThan(0);
    rect.mockRestore();
  });
  it('a Menu whose anchor a later effect hides as the page is shown again closes', async () => {
    gate.hold = false;
    const onClose = vi.fn();
    const later = { hide: false };
    /* after the Menu in the tree, so its layout effect runs after the Menu is shown again, in the same commit */
    function HideAnchor() { useLayoutEffect(() => { if (later.hide) document.getElementById('anchor')!.style.display = 'none'; }, []); return null; }
    function Page() {
      const ref = useRef<HTMLButtonElement>(null);
      const [, force] = useState(0);
      useLayoutEffect(() => { force(1); }, []);   /* a second render, with the ref set */
      return <><button id="anchor" ref={ref}>more</button><Menu open onClose={onClose} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => {}}>one</MenuItem></Menu><HideAnchor /></>;
    }
    const view = () => <Suspense fallback={<p>loading</p>}><Page /><Gate /></Suspense>;
    const { rerender } = render(view());
    await act(async () => {});
    await hide(rerender, view());
    later.hide = true;
    await reveal(rerender, view());
    expect(onClose).toHaveBeenCalledWith('anchor');
  });
  it('a Menu opened again after closing while hidden still closes on a press outside', async () => {
    gate.hold = false;
    const onClose = vi.fn();
    function Page({ open }: { open: boolean }) {
      const ref = useRef<HTMLButtonElement>(null);
      return <><button ref={ref}>more</button><Menu open={open} onClose={onClose} anchor={ref.current} aria-label="actions"><MenuItem onSelect={() => {}}>one</MenuItem></Menu></>;
    }
    const view = (open: boolean) => <><p>page</p><Suspense fallback={<p>loading</p>}><Page open={open} /><Gate /></Suspense></>;
    const { rerender } = render(view(false));
    rerender(view(true));
    await act(async () => {});
    await hide(rerender, view(true));
    gate.hold = true; rerender(view(false)); await act(async () => {});
    await reveal(rerender, view(false));
    await waitFor(() => expect(topLayerCount()).toBe(0));
    rerender(view(true));
    await act(async () => {});
    fireEvent.pointerDown(screen.getByText('page'));
    expect(onClose).toHaveBeenCalledWith('backdrop');
  });
  it('a Drawer resize cut short by the hide is cancelled: the height it started at, and the app is not told', async () => {
    gate.hold = false;
    const onHeightChange = vi.fn();
    const view = () => <Suspense fallback={<p>loading</p>}><Drawer open onClose={() => {}} side="bottom" resizable height="300px" onHeightChange={onHeightChange} title="d">body</Drawer><Gate /></Suspense>;
    const { rerender } = render(view());
    await act(async () => {});
    const panel = screen.getByRole('dialog'), grip = screen.getByRole('separator');
    const at = (d: number) => ({ pointerId: 9, button: 0, pointerType: 'mouse', clientX: 100, clientY: 400 + d });
    fireEvent.pointerDown(grip, at(0));
    fireEvent.pointerMove(window, at(-50));
    await hide(rerender, view());
    fireEvent.pointerUp(window, at(-50));
    expect(onHeightChange).not.toHaveBeenCalled();
    await reveal(rerender, view());
    expect(onHeightChange).not.toHaveBeenCalled();
    expect(panel.style.getPropertyValue('--_h')).toBe('300px');
  });
  it('a Drawer resize cancelled keeps a height the app set before its first move', async () => {
    gate.hold = false;
    const view = (h: string) => <Suspense fallback={<p>loading</p>}><Drawer open onClose={() => {}} side="bottom" resizable height={h} onHeightChange={() => {}} title="d">body</Drawer><Gate /></Suspense>;
    const { rerender } = render(view('300px'));
    await act(async () => {});
    const panel = screen.getByRole('dialog'), grip = screen.getByRole('separator');
    const at = (d: number) => ({ pointerId: 9, button: 0, pointerType: 'mouse', clientX: 100, clientY: 400 + d });
    fireEvent.pointerDown(grip, at(0));
    rerender(view('350px'));   /* the app's own change, before the pointer moved */
    fireEvent.pointerMove(window, at(-50));
    await hide(rerender, view('350px'));
    await reveal(rerender, view('350px'));
    expect(panel.style.getPropertyValue('--_h')).toBe('350px');
  });
  it('a Drawer resize cancelled keeps a height the app set during it', async () => {
    gate.hold = false;
    const view = (h: string) => <Suspense fallback={<p>loading</p>}><Drawer open onClose={() => {}} side="bottom" resizable height={h} onHeightChange={() => {}} title="d">body</Drawer><Gate /></Suspense>;
    const { rerender } = render(view('300px'));
    await act(async () => {});
    const panel = screen.getByRole('dialog'), grip = screen.getByRole('separator');
    const at = (d: number) => ({ pointerId: 9, button: 0, pointerType: 'mouse', clientX: 100, clientY: 400 + d });
    fireEvent.pointerDown(grip, at(0));
    fireEvent.pointerMove(window, at(-50));
    rerender(view('350px'));   /* the app's own change, mid-drag */
    fireEvent.pointerMove(window, at(-60));
    await hide(rerender, view('350px'));
    await reveal(rerender, view('350px'));
    expect(panel.style.getPropertyValue('--_h')).toBe('350px');
  });
  it('a MediaViewer closed while hidden leaves the focus where it was moved meanwhile', async () => {
    gate.hold = false;
    const items = [{ alt: 'one', width: 4, height: 3, render: () => <div /> }];
    const view = (open: boolean) => <><button id="thumb">thumb</button><button>outside</button><Suspense fallback={<p>loading</p>}>
      <MediaViewer open={open} onClose={() => {}} items={items} getOrigin={() => document.getElementById('thumb')} aria-label="photos" /><Gate /></Suspense></>;
    const { rerender } = render(view(false));
    document.getElementById('thumb')!.focus();
    rerender(view(true));
    await act(async () => {});
    await hide(rerender, view(true));
    screen.getByRole('button', { name: 'outside' }).focus();
    gate.hold = true; rerender(view(false)); await act(async () => {});
    await reveal(rerender, view(false));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'outside' }));
  });
});

/* StrictMode runs an overlay's effects twice on mount (set up, taken down, set up): one layer, and closing leaves
   nothing (#79) */
describe('an anchored panel given no anchor while open', () => {
  it('keeps a point it was placed against', async () => {
    const view = (at: DOMRect | undefined) => <Menu open onClose={() => {}} anchor={at} aria-label="actions"><MenuItem onSelect={() => {}}>one</MenuItem></Menu>;
    const { rerender } = render(view(new DOMRect(20, 30, 0, 0)));
    await act(async () => {});
    const menu = screen.getByRole('menu'), before = [menu.style.left, menu.style.top];
    rerender(view(undefined));   /* `anchor={ref.current?.getBoundingClientRect()}` with the ref let go of */
    await act(async () => {});
    expect([menu.style.left, menu.style.top]).toEqual(before);
  });
});

describe('an overlay opened under StrictMode', () => {
  for (const [name, overlay] of [
    ['Sheet', (open: boolean) => <Sheet open={open} onClose={() => {}} title="s">body</Sheet>],
    ['Drawer', (open: boolean) => <Drawer open={open} onClose={() => {}} title="d">body</Drawer>],
  ] as const) {
    it(`${name}: one layer, nothing left once closed`, async () => {
      const { rerender } = render(<StrictMode>{overlay(true)}</StrictMode>);
      await act(async () => {});
      expect(topLayerCount()).toBe(1);
      expect(document.body.style.overflow).toBe('hidden');
      rerender(<StrictMode>{overlay(false)}</StrictMode>);
      await waitFor(() => expect(topLayerCount()).toBe(0));
      await waitFor(() => expect(document.body.style.overflow).toBe(''));
    });
  }
  it('Menu: a press outside still closes it; an anchor set to none keeps its element, and closes once that goes', async () => {
    const onClose = vi.fn();
    function T({ none, gone = false }: { none: boolean; gone?: boolean }) {
      const ref = useRef<HTMLButtonElement>(null);
      const [open, setOpen] = useState(false);
      return <><p>page</p><button ref={ref} onClick={() => setOpen(true)} style={gone ? { display: 'none' } : undefined}>more</button><Menu open={open} onClose={onClose} anchor={none ? null : ref.current} aria-label="actions"><MenuItem onSelect={() => {}}>one</MenuItem></Menu></>;
    }
    const { rerender } = render(<StrictMode><T none={false} /></StrictMode>);
    fireEvent.click(screen.getByText('more'));
    await act(async () => {});
    fireEvent.pointerDown(screen.getByText('page'));
    expect(onClose).toHaveBeenLastCalledWith('backdrop');
    onClose.mockClear();
    rerender(<StrictMode><T none /></StrictMode>);
    await act(async () => {});
    expect(onClose).not.toHaveBeenCalled();
    rerender(<StrictMode><T none gone /></StrictMode>);
    resized(screen.getByText('more'));
    expect(onClose).toHaveBeenLastCalledWith('anchor');
  });
});

/* Activity takes an open overlay's effects down and sets them up again, a child's before its parent's: a Sheet open
   inside a Dialog is still above it when shown again — Escape goes to the Sheet, and the Sheet's portal is not hidden
   from assistive technology (#104). The same when both are open from the start (the child's effects come first) */
describe('nested overlays under Activity (#104)', () => {
  for (const start of ['opened one after the other', 'open from the start'] as const) {
    it(`a Sheet inside a Dialog stays above it when shown again (${start})`, async () => {
      const closeDialog = vi.fn(), closeSheet = vi.fn();
      const view = (mode: 'visible' | 'hidden', sheet: boolean) => <Activity mode={mode}>
        <Dialog open onClose={closeDialog} title="Edit" actions={<Button>OK</Button>}>
          <Sheet open={sheet} onClose={closeSheet} title="Pick"><button>body</button></Sheet>
        </Dialog></Activity>;
      const { rerender } = render(view('visible', start === 'open from the start'));
      await act(async () => {});
      if (start === 'opened one after the other') { rerender(view('visible', true)); await act(async () => {}); }
      const sheetHost = () => screen.getByText('body').closest('.sg-portal') as HTMLElement;
      const check = () => {
        expect(sheetHost().contains(document.activeElement)).toBe(true);   /* the focus in the Sheet, not the Dialog under it */
        expect(sheetHost().getAttribute('aria-hidden')).not.toBe('true');
        /* painted above it too: overlays share one z-index, so the later portal in <body> paints on top */
        const kids = [...document.body.children], dialogHost = screen.getByRole('dialog', { name: 'Edit', hidden: true }).closest('.sg-portal')!;
        expect(kids.indexOf(sheetHost())).toBeGreaterThan(kids.indexOf(dialogHost));
        act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
        expect(closeSheet).toHaveBeenCalledTimes(1);
        expect(closeDialog).not.toHaveBeenCalled();
        closeSheet.mockClear();
      };
      check();
      rerender(view('hidden', true)); await act(async () => {});
      rerender(view('visible', true)); await act(async () => {});
      check();
      /* and twice over */
      rerender(view('hidden', true)); await act(async () => {});
      rerender(view('visible', true)); await act(async () => {});
      check();
    });
  }
  it('an outer Dialog closed and opened again from another button while hidden, an inner Dialog open throughout: back to that button (#358)', async () => {
    const view = (mode: 'visible' | 'hidden', outer: boolean, inner: boolean) => <>
      <button>A</button><button>B</button>
      <Activity mode={mode}>
        <Dialog open={outer} onClose={() => {}} title="Outer" actions={<Button>outer OK</Button>}>
          <Dialog open={inner} onClose={() => {}} title="Inner" actions={<Button>inner OK</Button>} />
        </Dialog>
      </Activity></>;
    const { rerender } = render(view('visible', false, false));
    screen.getByText('A').focus();
    rerender(view('visible', true, false)); await act(async () => {});
    rerender(view('visible', true, true)); await act(async () => {});
    expect(screen.getByText('inner OK').closest('.sg-portal')!.contains(document.activeElement)).toBe(true);
    rerender(view('hidden', true, true)); await act(async () => {});
    /* while hidden: closed, then opened again from B, the inner one open the whole time */
    screen.getByText('B').focus();
    rerender(view('hidden', false, true)); await act(async () => {});
    screen.getByText('B').focus();
    rerender(view('hidden', true, true)); await act(async () => {});
    rerender(view('visible', true, true)); await act(async () => {});
    expect(screen.getByText('inner OK').closest('.sg-portal')!.contains(document.activeElement)).toBe(true);
    rerender(view('visible', true, false)); await act(async () => {});
    expect(screen.getByText('outer OK').closest('.sg-portal')!.contains(document.activeElement)).toBe(true);
    rerender(view('visible', false, false)); await act(async () => {});
    expect(document.activeElement).toBe(screen.getByText('B'));
  });
  it('the same, B pressed without taking the focus (Safari) and shown 3 s later: back to B (#358, #439)', async () => {
    const view = (mode: 'visible' | 'hidden', outer: boolean, inner: boolean) => <>
      <button>A</button><button>B</button>
      <Activity mode={mode}>
        <Dialog open={outer} onClose={() => {}} title="Outer" actions={<Button>outer OK</Button>}>
          <Dialog open={inner} onClose={() => {}} title="Inner" actions={<Button>inner OK</Button>} />
        </Dialog>
      </Activity></>;
    const { rerender } = render(view('visible', false, false));
    screen.getByText('A').focus();
    rerender(view('visible', true, false)); await act(async () => {});
    rerender(view('visible', true, true)); await act(async () => {});
    rerender(view('hidden', true, true)); await act(async () => {});
    rerender(view('hidden', false, true)); await act(async () => {});
    (document.activeElement as HTMLElement | null)?.blur();
    fireEvent.pointerDown(screen.getByText('B'));
    rerender(view('hidden', true, true)); await act(async () => {});
    /* shown more than 3 s after that press: it was read as the Dialog opened again (#439) */
    const real = performance.now.bind(performance);
    const spy = vi.spyOn(performance, 'now').mockImplementation(() => real() + 3500);
    rerender(view('visible', true, true)); await act(async () => {});
    rerender(view('visible', true, false)); await act(async () => {});
    rerender(view('visible', false, false)); await act(async () => {});
    spy.mockRestore();
    expect(document.activeElement).toBe(screen.getByText('B'));
  });
  it('both open at once from a button pressed inside a focused container (Safari): back to the button (#358 review)', async () => {
    const view = (open: boolean) => <>
      <div tabIndex={0} data-testid="panel"><button>go</button></div>
      <Dialog open={open} onClose={() => {}} title="Outer" actions={<Button>outer OK</Button>}>
        <Dialog open={open} onClose={() => {}} title="Inner" actions={<Button>inner OK</Button>} />
      </Dialog></>;
    const { rerender } = render(view(false));
    screen.getByTestId('panel').focus();
    fireEvent.pointerDown(screen.getByText('go'));
    rerender(view(true)); await act(async () => {});
    rerender(view(false)); await act(async () => {});
    expect(document.activeElement).toBe(screen.getByText('go'));
  });
  const esc = () => act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
  const hosts = () => [...document.body.children];
  const hostOf = (el: Element) => el.closest('.sg-portal')!;
  it('a Menu inside a Popover, both open at once: the Menu is on top and keeps the focus', async () => {
    const outer = vi.fn(), inner = vi.fn();
    render(<Popover open anchor={new DOMRect(10, 10, 10, 10)} onClose={outer} aria-label="filters"><button>outer button</button>
      <Menu open anchor={new DOMRect(10, 10, 10, 10)} onClose={inner} aria-label="sort"><MenuItem onSelect={() => {}}>inner item</MenuItem></Menu></Popover>);
    await act(async () => {});
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    esc();
    expect(inner).toHaveBeenCalled(); expect(outer).not.toHaveBeenCalled();
  });
  it('shown again under a modal opened meanwhile, a Dialog does not take the focus or Escape', async () => {
    const a = vi.fn(), b = vi.fn();
    const view = (mode: 'visible' | 'hidden', bOpen: boolean) => <>
      <Activity mode={mode}><Dialog open onClose={a} title="Old A" actions={<Button>old A button</Button>} /></Activity>
      <Dialog open={bOpen} onClose={b} title="New B" actions={<Button>new B button</Button>} /></>;
    const { rerender } = render(view('visible', false)); await act(async () => {});
    rerender(view('hidden', false)); await act(async () => {});
    rerender(view('hidden', true)); await act(async () => {});
    (document.activeElement as HTMLElement | null)?.blur();   /* the focus on the page */
    rerender(view('visible', true)); await act(async () => {});
    expect(screen.getByRole('dialog', { name: 'Old A', hidden: true }).contains(document.activeElement)).toBe(false);
    esc();
    expect(b).toHaveBeenCalled(); expect(a).not.toHaveBeenCalled();
  });
  it('an overlay first shown after another was opened is above it, in the stack and in <body>', async () => {
    const a = vi.fn(), b = vi.fn();
    const view = (mode: 'visible' | 'hidden', bOpen: boolean) => <>
      <Activity mode={mode}><Dialog open onClose={a} title="AA" actions={<Button>A button</Button>} /></Activity>
      <Dialog open={bOpen} onClose={b} title="BB" actions={<Button>B button</Button>} /></>;
    const { rerender } = render(view('hidden', false)); await act(async () => {});
    rerender(view('hidden', true)); await act(async () => {});
    rerender(view('visible', true)); await act(async () => {});
    const ha = hostOf(screen.getByText('A button')), hb = hostOf(screen.getByText('B button', { ignore: '' }));
    expect(hosts().indexOf(ha)).toBeGreaterThan(hosts().indexOf(hb));
    expect(ha.getAttribute('aria-hidden')).not.toBe('true');
    esc();
    expect(a).toHaveBeenCalled(); expect(b).not.toHaveBeenCalled();
  });
  it('a layer pushed from inside a public Portal before the portal knows its order still sits under a Dialog inside it', async () => {
    const got: string[] = [];
    function Panel() {
      const ref = useRef<HTMLDivElement>(null);
      useLayoutEffect(() => pushLayer(() => got.push('panel'), false, ref.current), []);
      return <div ref={ref}>panel<Dialog open onClose={() => got.push('dialog')} title="Inside" actions={<Button>ok</Button>} /></div>;
    }
    render(<Portal><Panel /></Portal>); await act(async () => {});
    esc();
    expect(got).toEqual(['dialog']);
  });
  it('re-opened during its exit after another opened, a Dialog is a new opening: on top in the stack and in <body>', async () => {
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } }) as unknown as Animation);
    try {
      const a = vi.fn(), b = vi.fn();
      const view = (aOpen: boolean, bOpen: boolean) => <>
        <Dialog open={aOpen} onClose={a} title="Exit A" actions={<Button>A focus</Button>} />
        <Dialog open={bOpen} onClose={b} title="BB" actions={<Button>B button</Button>} /></>;
      const { rerender } = render(view(true, false)); await act(async () => {});
      rerender(view(false, false)); await act(async () => {});   /* A's exit runs (never ends here) */
      rerender(view(false, true)); await act(async () => {});
      rerender(view(true, true)); await act(async () => {});    /* A again, mid-exit */
      const ha = hostOf(screen.getByText('A focus')), hb = hostOf(screen.getByText('B button'));
      expect(hosts().indexOf(ha)).toBeGreaterThan(hosts().indexOf(hb));
      esc();
      expect(a).toHaveBeenCalled(); expect(b).not.toHaveBeenCalled();
    } finally { anim.mockRestore(); }
  });
  it('a portal moved into its place keeps a focus a control inside it already took', async () => {
    function Auto() { const ref = useRef<HTMLButtonElement>(null); useLayoutEffect(() => ref.current!.focus(), []); return <button ref={ref}>auto</button>; }
    render(<Dialog open onClose={() => {}} title="Outer" actions={<Button>ok</Button>}><Auto /><Sheet open onClose={() => {}} title="In">sheet</Sheet></Dialog>);
    await act(async () => {});
    expect(document.activeElement?.tagName).not.toBe('BODY');
  });
  it('closing a Sheet opened at once with its Dialog gives the focus to the Dialog, not to the page under it', async () => {
    const view = (open: boolean, sheet: boolean) => <><button>page button</button>
      <Dialog open={open} onClose={() => {}} title="Outer" actions={<Button>outer ok</Button>}><Sheet open={sheet} onClose={() => {}} title="Inner"><button>inner</button></Sheet></Dialog></>;
    const { rerender } = render(view(false, false));
    screen.getByText('page button').focus();   /* the focus on the page, then both open at once */
    rerender(view(true, true)); await act(async () => {});
    expect(screen.getByText('inner')).toBe(document.activeElement);
    rerender(view(true, false)); await act(async () => {}); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('dialog', { name: 'Outer' }).contains(document.activeElement)).toBe(true);
  });
  for (const both of [false, true]) {
    it(`re-opened during its exit with a Sheet still open inside it${both ? ' (both closed and re-opened)' : ''}, a Dialog stays under its Sheet`, async () => {
      const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } }) as unknown as Animation);
      try {
        const d = vi.fn(), sh = vi.fn();
        const view = (dOpen: boolean, sOpen: boolean) => <Dialog open={dOpen} onClose={d} title="Outer" actions={<Button>outer ok</Button>}>
          <Sheet open={sOpen} onClose={sh} title="Inner"><button>inner</button></Sheet></Dialog>;
        const { rerender } = render(view(true, true)); await act(async () => {});
        rerender(view(false, !both)); await act(async () => {});
        rerender(view(true, true)); await act(async () => {});
        esc();
        expect(sh).toHaveBeenCalled(); expect(d).not.toHaveBeenCalled();
        const kids = hosts();
        expect(kids.indexOf(hostOf(screen.getByText('inner')))).toBeGreaterThan(kids.indexOf(hostOf(screen.getByText('outer ok'))));
      } finally { anim.mockRestore(); }
    });
  }
  it('a Menu opened at once with the Dialog around it gives the focus to the Dialog when it closes, not to the page', async () => {
    const view = (open: boolean, menu: boolean) => <><button>page button</button>
      <Dialog open={open} onClose={() => {}} title="Outer" actions={<Button>outer ok</Button>}>
        <Menu open={menu} onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu>
      </Dialog></>;
    const { rerender } = render(view(false, false));
    screen.getByText('page button').focus();
    rerender(view(true, true)); await act(async () => {});
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    rerender(view(true, false)); await act(async () => {}); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('dialog', { name: 'Outer' }).contains(document.activeElement)).toBe(true);
  });
  /* the #147 review */
  const held = () => vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } }) as unknown as Animation);
  it('a Dialog re-opened during its exit over a context menu opened meanwhile is above the menu, its scrim and its lifted item', async () => {
    const anim = held();
    try {
      const view = (aOpen: boolean) => <>
        <Dialog open={aOpen} onClose={() => {}} title="Exit A" actions={<Button>A focus</Button>} />
        <ContextMenu menu={<MenuItem onSelect={() => {}}>copy</MenuItem>} aria-label="actions"><button>row</button></ContextMenu></>;
      const { rerender } = render(view(true)); await act(async () => {});
      rerender(view(false)); await act(async () => {});   /* A's exit runs (never ends here) */
      fireEvent.contextMenu(screen.getByText('row')); await act(async () => {});
      rerender(view(true)); await act(async () => {});   /* A again, mid-exit */
      const k = hosts(), a = k.indexOf(hostOf(screen.getByText('A focus')));
      const lift = k.indexOf(hostOf(document.querySelector('.sg-lift')!)), menu = k.indexOf(hostOf(screen.getByRole('menu', { hidden: true })));
      expect(lift).toBeLessThan(menu);
      expect(menu).toBeLessThan(a);
    } finally { anim.mockRestore(); }
  });
  it('a Tooltip shown again as it fades is above a Popover opened meanwhile', async () => {
    const anim = held();
    try {
      const pop = vi.fn();
      const view = (open: boolean) => <>
        <Tooltip content="tip" delay={0}><button>hint</button></Tooltip>
        <button>anchor</button>
        <Popover open={open} onClose={pop} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop"><button>in popover</button></Popover></>;
      const { rerender } = render(view(false));
      fireEvent.pointerEnter(screen.getByText('hint'), { pointerType: 'mouse' });
      await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
      expect(screen.getByRole('tooltip')).toBeTruthy();
      fireEvent.pointerLeave(screen.getByText('hint'), { pointerType: 'mouse' });
      await act(async () => { await new Promise((r) => setTimeout(r, 150)); });   /* hidden: it fades (never ends here) */
      rerender(view(true)); await act(async () => {});
      fireEvent.pointerEnter(screen.getByText('hint'), { pointerType: 'mouse' });   /* shown again, still warm */
      await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
      esc();
      expect(pop).not.toHaveBeenCalled();
      const k = hosts();
      expect(k.indexOf(hostOf(screen.getByRole('tooltip')))).toBeGreaterThan(k.indexOf(hostOf(screen.getByText('in popover'))));
    } finally { anim.mockRestore(); }
  });
  it('re-opened during its exit over a Dialog opened meanwhile, with its Sheet still open: the focus goes to the Sheet, then to it', async () => {
    const anim = held();
    try {
      const view = (a: boolean, b: boolean, s = true) => <>
        <Dialog open={a} onClose={() => {}} title="A" actions={<Button>a ok</Button>}><Sheet open={s} onClose={() => {}} title="S"><button>in sheet</button></Sheet></Dialog>
        <Dialog open={b} onClose={() => {}} title="B" actions={<Button>b ok</Button>} /></>;
      const { rerender } = render(view(true, false)); await act(async () => {});
      rerender(view(false, false)); await act(async () => {});   /* A leaving, its Sheet still open */
      rerender(view(false, true)); await act(async () => {});   /* B takes the focus */
      expect(screen.getByRole('dialog', { name: 'B' }).contains(document.activeElement)).toBe(true);
      rerender(view(true, true)); await act(async () => {});    /* A again, above B */
      expect(screen.getByRole('dialog', { name: 'S' }).contains(document.activeElement)).toBe(true);
      rerender(view(true, true, false)); await act(async () => {}); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
      expect(screen.getByRole('dialog', { name: 'A' }).contains(document.activeElement)).toBe(true);
    } finally { anim.mockRestore(); }
  });
  it('a Dialog and two Sheets open at once: the lower Sheet closed, then the upper one, leaves the focus in the Dialog', async () => {
    const view = (d: boolean, s1: boolean, s2: boolean) => <><button>page</button>
      <Dialog open={d} onClose={() => {}} title="D" actions={<Button>d ok</Button>}>
        <Sheet open={s1} onClose={() => {}} title="S1"><button>one</button></Sheet>
        <Sheet open={s2} onClose={() => {}} title="S2"><button>two</button></Sheet>
      </Dialog></>;
    const { rerender } = render(view(false, false, false));
    screen.getByText('page').focus();
    rerender(view(true, true, true)); await act(async () => {});
    expect(screen.getByRole('dialog', { name: 'S2' }).contains(document.activeElement)).toBe(true);
    rerender(view(true, false, true)); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    rerender(view(true, false, false)); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('dialog', { name: 'D' }).contains(document.activeElement)).toBe(true);
  });
  it('a Menu opened at once with the Popover around it gives the focus to the Popover when it closes, not to the page', async () => {
    const view = (p: boolean, m: boolean) => <><button>page</button>
      <Popover open={p} onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>in pop</button>
        <Menu open={m} onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover></>;
    const { rerender } = render(view(false, false));
    screen.getByText('page').focus();
    rerender(view(true, true)); await act(async () => {});
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    rerender(view(true, false)); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('dialog', { name: 'pop' }).contains(document.activeElement)).toBe(true);
  });
  /* the reviews of the #147 follow-up */
  it('a Menu opened at once with a Popover in a Dialog gives the focus to the Popover, the nearest one, when it closes', async () => {
    const view = (m: boolean) => <><button>page</button>
      <Dialog open onClose={() => {}} title="D" actions={<Button>d ok</Button>}>
        <Popover open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>in pop</button>
          <Menu open={m} onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover>
      </Dialog></>;
    const { rerender } = render(<button>page</button>);
    screen.getByText('page').focus();
    rerender(view(true)); await act(async () => {});
    rerender(view(false)); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('dialog', { name: 'pop' }).contains(document.activeElement)).toBe(true);
  });
  it('a Menu opened in a Popover while a Dialog is over it gives the focus back to that Dialog, not to the Popover under it', async () => {
    const view = (b: boolean, m: boolean) => <>
      <Popover open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>in pop</button>
        <Menu open={m} onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover>
      <Dialog open={b} onClose={() => {}} title="B" actions={<Button>b ok</Button>} /></>;
    const { rerender } = render(view(false, false)); await act(async () => {});
    rerender(view(true, false)); await act(async () => {});
    expect(screen.getByRole('dialog', { name: 'B' }).contains(document.activeElement)).toBe(true);
    rerender(view(true, true)); await act(async () => {});
    act(() => screen.getByRole('menuitem', { hidden: true }).focus());   /* the focus in the menu under B */
    rerender(view(true, false)); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.getByRole('dialog', { name: 'B' }).contains(document.activeElement)).toBe(true);
  });
  it('a Menu beside a Popover, opened later from its button, gives the focus back to that button', async () => {
    const view = (m: boolean) => <><button>page</button>
      <Popover open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>first</button><button>second</button></Popover>
      <Menu open={m} onClose={() => {}} anchor={new DOMRect(20, 20, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></>;
    const { rerender } = render(<button>page</button>);
    screen.getByText('page').focus();
    rerender(view(false)); await act(async () => {});
    act(() => screen.getByText('second').focus());
    rerender(view(true)); await act(async () => {});
    rerender(view(false)); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.activeElement).toBe(screen.getByText('second'));
  });
  it('a Menu beside a Popover, both opened in one commit, gives the focus back to where it was in the Popover', async () => {
    const view = (open: boolean) => <><button>page</button>
      <Popover open={open} onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>first</button></Popover>
      <Menu open={open} onClose={() => {}} anchor={new DOMRect(20, 20, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></>;
    const { rerender } = render(view(false));
    screen.getByText('page').focus();
    rerender(view(true)); await act(async () => {});   /* the Popover focuses its button, then the Menu its item */
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    rerender(<><button>page</button>
      <Popover open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>first</button></Popover>
      <Menu open={false} onClose={() => {}} anchor={new DOMRect(20, 20, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></>);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.activeElement).toBe(screen.getByText('first'));
  });
  it('a Menu beside a Popover, opened in the same task after the Popover\'s own commit, gives the focus back to the Popover\'s button', async () => {
    let set: (v: { p: boolean; m: boolean }) => void = () => {};
    function View() {
      const [st, setSt] = useState({ p: false, m: false }); set = setSt;
      return <><button>page</button>
        <Popover open={st.p} onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>first</button><button>second</button></Popover>
        <Menu open={st.m} onClose={() => {}} anchor={new DOMRect(20, 20, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></>;
    }
    render(<View />);
    screen.getByText('page').focus();
    act(() => {
      flushSync(() => set({ p: true, m: false }));
      screen.getByText('second').focus();
      flushSync(() => set({ p: true, m: true }));
    });
    act(() => set({ p: true, m: false })); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.activeElement).toBe(screen.getByText('second'));
  });
  it('a Menu opened later from a Popover\'s button gives the focus back to that button', async () => {
    function View({ p, m }: { p: boolean; m: boolean }) {
      return <><button>page</button><Popover open={p} onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>first</button><button>second</button>
        <Menu open={m} onClose={() => {}} anchor={new DOMRect(20, 20, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover></>;
    }
    const { rerender } = render(<View p={false} m={false} />);
    screen.getByText('page').focus();   /* the Popover records the page button */
    rerender(<View p m={false} />); await act(async () => {});
    act(() => screen.getByText('second').focus());
    rerender(<View p m />); await act(async () => {});
    expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true);
    rerender(<View p m={false} />); await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(document.activeElement).toBe(screen.getByText('second'));
  });
  it('Tab from a Menu on a Popover\'s button with a Dialog over them does not put the focus under the Dialog', async () => {
    /* laid out, so the anchor counts as a place the focus can go (jsdom has no layout) */
    const desc = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetParent');
    Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; } });
    try {
      function View({ m }: { m: boolean }) {
        const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
        return <><Popover open onClose={() => {}} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button ref={setAnchor}>in pop</button>
          <Menu open={m && !!anchor} onClose={() => {}} anchor={anchor} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover>
          <Dialog open onClose={() => {}} title="B" actions={<Button>b ok</Button>} /></>;
      }
      const { rerender } = render(<View m={false} />); await act(async () => {});
      rerender(<View m />); await act(async () => {});
      const item = screen.getByRole('menuitem', { hidden: true });
      act(() => item.focus());
      const anchorEl = screen.getByText('in pop'), visits = vi.fn();
      anchorEl.addEventListener('focus', visits);
      act(() => { fireEvent.keyDown(item, { key: 'Tab' }); });
      expect(visits).not.toHaveBeenCalled();   /* the anchor under the Dialog never had the focus */
      expect(screen.getByRole('dialog', { name: 'B' }).contains(document.activeElement)).toBe(true);
    } finally { if (desc) Object.defineProperty(HTMLElement.prototype, 'offsetParent', desc); else delete (HTMLElement.prototype as { offsetParent?: unknown }).offsetParent; }
  });
  it('re-opened during its exit over a Dialog opened meanwhile, with a menu holding the scroll open inside it: the focus goes to the menu\'s first item', async () => {
    const anim = held();
    try {
      const view = (a: boolean, b: boolean) => <>
        <Dialog open={a} onClose={() => {}} title="A" actions={<Button>a ok</Button>}>
          <Menu open onClose={() => {}} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more" lockScroll><MenuItem onSelect={() => {}}>first item</MenuItem></Menu></Dialog>
        <Dialog open={b} onClose={() => {}} title="B" actions={<Button>b ok</Button>} /></>;
      const { rerender } = render(view(true, false)); await act(async () => {});
      rerender(view(false, false)); await act(async () => {});
      rerender(view(false, true)); await act(async () => {});
      expect(screen.getByRole('dialog', { name: 'B' }).contains(document.activeElement)).toBe(true);
      rerender(view(true, true)); await act(async () => {});
      expect(document.activeElement).toBe(screen.getByRole('menuitem'));
    } finally { anim.mockRestore(); }
  });
  it('a context menu opened again while its lifted item returns keeps its scrim and lifted item', async () => {
    let finish: () => void = () => {};
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element) {
      const lift = this.classList.contains('sg-lift');
      return { finished: new Promise<void>((r) => { if (lift) finish = r; }), cancel() {}, finish() {}, playState: 'running', effect: { getTiming: () => ({ fill: 'both' }) } } as unknown as Animation;
    });
    try {
      render(<ContextMenu menu={<MenuItem onSelect={() => {}}>copy</MenuItem>} aria-label="actions"><button>row</button></ContextMenu>);
      fireEvent.contextMenu(screen.getByText('row')); await act(async () => {});
      esc(); await act(async () => {});
      const back = finish;   /* the lifted item's return */
      fireEvent.contextMenu(screen.getByRole('button', { name: 'row' })); await act(async () => {});
      await act(async () => { back(); });
      expect(document.querySelector('.sg-lift')).toBeTruthy();
    } finally { anim.mockRestore(); }
  });
  it('Tab from a Menu opened at once with its Popover closes them once each, not round and round', async () => {
    const m = vi.fn(), p = vi.fn();
    render(<><button>page</button>
      <Popover open onClose={p} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>in pop</button>
        <Menu open onClose={m} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover></>);
    await act(async () => {});
    const item = screen.getByRole('menuitem');
    expect(document.activeElement).toBe(item);
    act(() => { fireEvent.keyDown(item, { key: 'Tab' }); });
    expect([m.mock.calls.length, p.mock.calls.length]).toEqual([1, 1]);
  });
  it('under StrictMode, Tab from a Menu opened at once with its Popover closes them once each', async () => {
    const m = vi.fn(), p = vi.fn();
    render(<StrictMode><Popover open onClose={p} anchor={new DOMRect(0, 0, 10, 10)} aria-label="pop"><button>in pop</button>
      <Menu open onClose={m} anchor={new DOMRect(10, 10, 10, 10)} aria-label="more"><MenuItem onSelect={() => {}}>item</MenuItem></Menu></Popover></StrictMode>);
    await act(async () => {});
    const item = screen.getByRole('menuitem');
    act(() => { fireEvent.keyDown(item, { key: 'Tab' }); });
    expect(m.mock.calls.length).toBe(1);
    expect(p.mock.calls.length).toBeLessThanOrEqual(1);
  });
  it('a Tooltip hidden by Activity while shown, and shown again, stays under a Dialog opened meanwhile', async () => {
    const d = vi.fn();
    const view = (mode: 'visible' | 'hidden', open: boolean) => <>
      <Activity mode={mode}><Tooltip content="tip" delay={0}><button>hint</button></Tooltip></Activity>
      <Dialog open={open} onClose={d} title="D" actions={<Button>d ok</Button>} /></>;
    const { rerender } = render(view('visible', false));
    fireEvent.pointerEnter(screen.getByText('hint'), { pointerType: 'mouse' });
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(screen.getByRole('tooltip')).toBeTruthy();
    rerender(view('hidden', false)); await act(async () => {});
    rerender(view('hidden', true)); await act(async () => {});
    rerender(view('visible', true)); await act(async () => {});
    expect(screen.getByRole('tooltip', { hidden: true })).toBeTruthy();
    esc();
    expect(d).toHaveBeenCalled();
    rerender(view('visible', false)); await act(async () => {});
    expect(screen.getByRole('tooltip')).toBeTruthy();   /* still shown, its layer back in its place under the Dialog */
    esc();   /* then the Tooltip takes Escape */
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });
  it('a context menu closed lets its fading scrim take no press', async () => {
    const anim = held();
    try {
      render(<ContextMenu menu={<MenuItem onSelect={() => {}}>copy</MenuItem>} aria-label="actions"><button>row</button></ContextMenu>);
      fireEvent.contextMenu(screen.getByText('row')); await act(async () => {});
      const scrim = document.querySelector('.sg-lift')!.parentElement!.querySelector('.sg-scrim') as HTMLElement;
      expect(scrim.style.pointerEvents).toBe('auto');
      esc(); await act(async () => {});
      expect(document.querySelector('.sg-lift')).toBeTruthy();   /* the lifted item still returning */
      expect(scrim.style.pointerEvents).toBe('none');
    } finally { anim.mockRestore(); }
  });
});
