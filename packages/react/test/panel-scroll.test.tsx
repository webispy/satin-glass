/* The modal panels' scroll areas (#242): usePanelScroll reads the gutter the browser drew for the scrollbar
   (offsetWidth − clientWidth − the side borders; 0 for an overlay scrollbar) and writes it as --_bar, which the
   stylesheet gives back from the end padding; it marks a bar drawn at the inline start (data-sg-bar-start). jsdom
   lays nothing out: the widths are stubbed per element. The stylesheet is tested in
   packages/core/test/panel-rim-css.test.ts, the browser in tests/e2e/spec/v05.spec.mjs and spec/rtl.spec.mjs. */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, act, cleanup, waitFor } from '@testing-library/react';
import { StrictMode, Suspense, useLayoutEffect, type ReactNode } from 'react';
import { Dialog, Drawer, Sheet, ThemeProvider, createTheme } from '../src';
import { revealFocus, watchPanelScroll } from '../src/overlay-hooks';

type Box = { offsetWidth: number; clientWidth: number; clientLeft: number };
const boxes = new WeakMap<Element, Box>();
const byClass: Record<string, Box> = {};
const box = (el: Element): Box | undefined => boxes.get(el) ?? Object.entries(byClass).find(([c]) => el.classList.contains(c))?.[1];
const saved = (['offsetWidth', 'clientWidth', 'clientLeft'] as const).map((k) => [k, Object.getOwnPropertyDescriptor(HTMLElement.prototype, k) ?? Object.getOwnPropertyDescriptor(Element.prototype, k)] as const);
const observers: { cb: ResizeObserverCallback; els: Element[] }[] = [];
const savedRO = globalThis.ResizeObserver;
beforeAll(() => {
  for (const k of ['offsetWidth', 'clientWidth', 'clientLeft'] as const)
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get(this: HTMLElement) { return box(this)?.[k] ?? 0; } });
  globalThis.ResizeObserver = class {
    o: { cb: ResizeObserverCallback; els: Element[] };
    constructor(cb: ResizeObserverCallback) { this.o = { cb, els: [] }; observers.push(this.o); }
    observe(el: Element) { this.o.els.push(el); }
    unobserve() {}
    disconnect() { this.o.els = []; }
  } as unknown as typeof ResizeObserver;
});
afterAll(() => {
  for (const [k, d] of saved) if (d) Object.defineProperty(HTMLElement.prototype, k, d); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
  globalThis.ResizeObserver = savedRO;
});
afterEach(() => { cleanup(); observers.length = 0; for (const k of Object.keys(byClass)) delete byClass[k]; document.body.innerHTML = ''; });
/* the scroller's resize observer fires; the read runs a frame later */
const resized = async (el: Element) => {
  for (const o of observers) if (o.els.includes(el)) o.cb([], {} as ResizeObserver);
  await new Promise((r) => requestAnimationFrame(() => r(null)));
};
const scroller = (dir: 'ltr' | 'rtl', b: Box, border?: string) => {
  const panel = document.createElement('div'); panel.dir = dir;
  const n = document.createElement('div'); if (border) n.style.cssText = border;
  panel.appendChild(n); document.body.appendChild(panel); boxes.set(n, b);
  return n;
};

describe('watchPanelScroll: the gutter and its side', () => {
  it('a classic bar at the inline end: its width, no mark', () => {
    const n = scroller('ltr', { offsetWidth: 400, clientWidth: 389, clientLeft: 0 });
    const off = watchPanelScroll(n);
    expect(n.style.getPropertyValue('--_bar')).toBe('11px');
    expect(n.hasAttribute('data-sg-bar-start')).toBe(false);
    off();
    expect(n.style.getPropertyValue('--_bar')).toBe('');
  });
  it('right to left: a bar on the left is at the inline end (clientLeft counts it, even with nothing to scroll)', () => {
    const n = scroller('rtl', { offsetWidth: 400, clientWidth: 389, clientLeft: 11 });
    watchPanelScroll(n);
    expect(n.style.getPropertyValue('--_bar')).toBe('11px');
    expect(n.hasAttribute('data-sg-bar-start')).toBe(false);
  });
  it('a bar the browser drew at the inline start is marked, in either direction', () => {
    const l = scroller('ltr', { offsetWidth: 400, clientWidth: 389, clientLeft: 11 });
    const r = scroller('rtl', { offsetWidth: 400, clientWidth: 389, clientLeft: 0 });
    watchPanelScroll(l); watchPanelScroll(r);
    expect(l.hasAttribute('data-sg-bar-start')).toBe(true);
    expect(r.hasAttribute('data-sg-bar-start')).toBe(true);
  });
  it('an overlay scrollbar takes no room: 0, and no side', () => {
    const n = scroller('rtl', { offsetWidth: 400, clientWidth: 400, clientLeft: 0 });
    watchPanelScroll(n);
    expect(n.style.getPropertyValue('--_bar')).toBe('0px');
    expect(n.hasAttribute('data-sg-bar-start')).toBe(false);
  });
  it('the side borders are not the gutter', () => {
    const n = scroller('ltr', { offsetWidth: 404, clientWidth: 389, clientLeft: 2 }, 'border-left: 2px solid; border-right: 2px solid');
    watchPanelScroll(n);
    expect(n.style.getPropertyValue('--_bar')).toBe('11px');
    expect(n.hasAttribute('data-sg-bar-start')).toBe(false);
  });
  it('reads again a frame after a resize, writes only what changed, and keeps the last width while it has no box', async () => {
    const b = { offsetWidth: 400, clientWidth: 389, clientLeft: 0 };
    const n = scroller('ltr', b);
    const set = vi.spyOn(n.style, 'setProperty');
    watchPanelScroll(n);
    expect(set).toHaveBeenCalledTimes(1);
    await resized(n);   /* its own padding write: the same width */
    expect(set).toHaveBeenCalledTimes(1);
    Object.assign(b, { clientWidth: 385 });   /* forced colours: the system's wider bar */
    await resized(n);
    expect(set).toHaveBeenCalledTimes(2);
    expect(n.style.getPropertyValue('--_bar')).toBe('15px');
    Object.assign(b, { offsetWidth: 0, clientWidth: 0 });   /* hidden */
    await resized(n);
    expect(n.style.getPropertyValue('--_bar')).toBe('15px');
    Object.assign(b, { offsetWidth: 400, clientWidth: 400 });   /* shown again, now with an overlay scrollbar */
    await resized(n);
    expect(n.style.getPropertyValue('--_bar')).toBe('0px');
  });
  it('once undone, a read already queued writes nothing', async () => {
    const n = scroller('ltr', { offsetWidth: 400, clientWidth: 389, clientLeft: 0 });
    const off = watchPanelScroll(n);
    for (const o of observers) if (o.els.includes(n)) o.cb([], {} as ResizeObserver);   /* a read queued for the next frame */
    off();
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    expect(n.style.getPropertyValue('--_bar')).toBe('');
    expect(observers.some((o) => o.els.includes(n))).toBe(false);
  });
});

describe('revealFocus: the control the focus trap placed', () => {
  /* the scroller is 200 px tall at y 100 and watched first (its ref attaches before the panel's layout effect, where
     the trap focuses); a button in it at 190..230 in its content (cut at 200) */
  const setup = (wrap?: 'scroller' | 'card') => {
    const n = scroller('ltr', { offsetWidth: 400, clientWidth: 389, clientLeft: 0 });
    Object.defineProperties(n, { clientHeight: { value: 200 }, offsetHeight: { value: 200 }, clientTop: { value: 0 } });
    n.getBoundingClientRect = () => new DOMRect(0, 100, 400, 200);
    const calls: ScrollToOptions[] = [];
    n.scrollTo = ((o: ScrollToOptions) => { calls.push(o); n.scrollTop = o.top ?? n.scrollTop; }) as typeof n.scrollTo;
    let box: HTMLElement = n;
    if (wrap) {
      box = document.createElement('div'); box.style.overflow = wrap === 'scroller' ? 'auto' : 'hidden';
      /* a scroller has a range of its own; a card clips but has nothing to scroll */
      Object.defineProperties(box, { scrollHeight: { value: wrap === 'scroller' ? 241 : 240 }, clientHeight: { value: 240 } });   /* 1 px of range is a range */
      n.append(box);
    }
    const btn = document.createElement('button'), other = document.createElement('button');
    box.append(btn, other);
    btn.getBoundingClientRect = () => new DOMRect(10, 100 + 190 - n.scrollTop, 100, 40);
    other.getBoundingClientRect = () => new DOMRect(10, 100 + 210 - n.scrollTop, 100, 40);   /* cut too */
    watchPanelScroll(n);
    return { n, btn, other, calls };
  };
  const shows = (el: HTMLElement, ring: boolean) => { const m = el.matches.bind(el); el.matches = (q: string) => (q === ':focus-visible' ? ring : m(q)); };
  it('once the commit is over, a control the scroller cuts is brought whole into view with its ring, instantly', async () => {
    const { n, btn, calls } = setup();
    shows(btn, true);
    btn.focus({ preventScroll: true }); revealFocus(n, btn);
    expect(n.scrollTop).toBe(0);
    await Promise.resolve();
    expect(n.scrollTop).toBe(34);   /* 230 + 4 (the ring) − 200 */
    expect(calls).toEqual([{ top: 34, behavior: 'instant' }]);
  });
  it("two openings queued before either reveal (StrictMode's replay, a quick reopen): the older leaves the newer's baseline, so a later resume still reveals", async () => {
    const { n, btn } = setup();
    shows(btn, true);
    let shift = 0;
    btn.getBoundingClientRect = () => new DOMRect(10, 100 + 190 + shift - n.scrollTop, 100, 40);
    btn.focus({ preventScroll: true });
    revealFocus(n, btn, true); revealFocus(n, btn, true);
    await Promise.resolve(); await Promise.resolve();
    expect(n.scrollTop).toBe(34);
    /* hidden, the control moved away meanwhile, then the trap's focus resumed there: not a reader's scroll, so shown */
    shift = 300;
    revealFocus(n, btn);
    await Promise.resolve();
    expect(n.scrollTop).toBe(334);   /* 530 + 4 − 200 */
  });
  it('without a ring (a panel opened by the pointer): a cut control is moved with room for the ring it may show later; one in view is left alone', async () => {
    const { n, btn } = setup();
    shows(btn, false);
    btn.focus(); revealFocus(n, btn); await Promise.resolve();
    expect(n.scrollTop).toBe(34);   /* moved anyway: Firefox leaves a control it sees whole where it is when Tab comes back to it */
    n.scrollTop = 32;   /* opened again, whole in view, 2 px from the edge: no ring, so no nudge */
    revealFocus(n, btn, true); await Promise.resolve();
    expect(n.scrollTop).toBe(32);
    shows(btn, true);   /* the same, showing its ring: its ring's room */
    revealFocus(n, btn, true); await Promise.resolve();
    expect(n.scrollTop).toBe(34);
  });
  it('the ring\'s room never at the cost of the control itself: one nearly as tall as the scroller lands whole; one taller, from its top', async () => {
    for (const [y, h, want] of [[3, 198, 1], [-1, 199, -2], [10, 260, 10]] as const) {
      document.body.innerHTML = '';
      const { n, btn } = setup();
      shows(btn, false);
      btn.getBoundingClientRect = () => new DOMRect(10, 100 + y - n.scrollTop, 100, h);
      btn.focus(); revealFocus(n, btn); await Promise.resolve();
      expect(n.scrollTop, `${y}..${y + h}`).toBe(want);   /* 3..201 → 2..200; −1..198 → 1..200 (whole, not the ring's way past it); 10..270 → its top at the edge */
    }
  });
  it('an app that moved the focus on meanwhile keeps its choice', async () => {
    const { n, btn, other } = setup();
    btn.focus(); revealFocus(n, btn);
    other.focus({ preventScroll: true });   /* an app's layout effect after the trap */
    await Promise.resolve();
    expect(n.scrollTop).toBe(0);
  });
  it('not inside a scroll area of its own; a clipping card with nothing to scroll is no reason to stop', async () => {
    const a = setup('scroller');
    a.btn.focus(); revealFocus(a.n, a.btn); await Promise.resolve();
    expect(a.n.scrollTop).toBe(0);
    document.body.innerHTML = '';
    const b = setup('card');
    b.btn.focus(); revealFocus(b.n, b.btn); await Promise.resolve();
    expect(b.n.scrollTop).toBe(34);
  });
});

describe('the modal panels bring the trap\'s first focus into view, each time they open', () => {
  /* the panel's scroller stubbed: 200 px tall at y 100; its [data-autofocus] control at 190..230 of its content, a
     [data-other] one at 260..300 (both cut) */
  const SC = '.sg-dialog__scroll, .sg-drawer__body, .sg-sheet__body';
  /* content added above the control moves it down */
  const layout = { shift: 0 };
  const stub = () => {
    layout.shift = 0;
    for (const c of ['sg-dialog__scroll', 'sg-drawer__body', 'sg-sheet__body']) byClass[c] = { offsetWidth: 360, clientWidth: 349, clientLeft: 0 };
    const own = (k: string) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, k);
    const H = own('clientHeight'), O = own('offsetHeight');
    const R = Element.prototype.getBoundingClientRect, S = Element.prototype.scrollTo;
    const isSc = (e: Element) => e.matches(SC);
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', { configurable: true, get(this: HTMLElement) { return isSc(this) ? 200 : 0; } });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', { configurable: true, get(this: HTMLElement) { return isSc(this) ? 200 : 0; } });
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (isSc(this)) return new DOMRect(0, 100, 360, 200);
      const sc = this.closest(SC);
      if (sc && this.hasAttribute('data-autofocus')) return new DOMRect(10, 100 + 190 + layout.shift - sc.scrollTop, 100, 40);
      if (sc && this.hasAttribute('data-other')) return new DOMRect(10, 100 + 260 - sc.scrollTop, 100, 40);
      return new DOMRect(0, 0, 0, 0);
    };
    Element.prototype.scrollTo = function (this: Element, o?: ScrollToOptions | number) { if (typeof o === 'object') this.scrollTop = o.top ?? this.scrollTop; } as typeof Element.prototype.scrollTo;
    /* put back what was there: jsdom has these getters on Element.prototype, not as HTMLElement's own */
    return () => {
      for (const [k, d] of [['clientHeight', H], ['offsetHeight', O]] as const) if (d) Object.defineProperty(HTMLElement.prototype, k, d); else delete (HTMLElement.prototype as unknown as Record<string, unknown>)[k];
      Element.prototype.getBoundingClientRect = R; Element.prototype.scrollTo = S;
    };
  };
  const theme = createTheme({ reduceMotion: false });
  const kids = <><button data-autofocus>go</button><button data-other>other</button></>;
  const panels = [
    ['Dialog', (open: boolean, extra?: ReactNode) => <Dialog open={open} onClose={() => {}} title="t" actions={extra ?? kids}>body</Dialog>],
    ['Drawer', (open: boolean, extra?: ReactNode) => <Drawer open={open} onClose={() => {}} title="d">{extra ?? kids}</Drawer>],
    ['Sheet', (open: boolean, extra?: ReactNode) => <Sheet open={open} onClose={() => {}} title="s">{extra ?? kids}</Sheet>],
  ] as const;
  const sc = () => document.querySelector<HTMLElement>(SC)!;
  const auto = () => document.activeElement?.hasAttribute('data-autofocus');
  /* a task later: every microtask queued by the commit (the opening's reveal among them) has run */
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
  /* the reader scrolls: only the position (its scroll event comes later, or not at all while the panel is hidden) */
  const scrollTo = (n: HTMLElement, y: number) => { n.scrollTop = y; };
  /* jsdom matches :focus-visible on any focused control: the ring's 4 px are counted (230 + 4 − 200) */
  for (const [name, el] of panels) {
    it(`${name}: on opening, the control the trap chose (data-autofocus) whole in view`, async () => {
      const undo = stub();
      try {
        render(<ThemeProvider theme={theme}>{el(true)}</ThemeProvider>);
        await settle();
        expect(auto()).toBe(true);
        expect(sc().scrollTop).toBe(34);
      } finally { undo(); }
    });
  }
  const [, dialog] = panels[0];
  const view = (open: boolean, extra?: ReactNode) => <ThemeProvider theme={theme}>{dialog(open, extra)}</ThemeProvider>;
  it('reopened during its exit (the same scroller, scrolled away): brought into view again', async () => {
    const undo = stub();
    /* exits that never finish, so the panel is still there when it opens again */
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
    try {
      const { rerender } = render(view(true));
      await settle();
      const first = sc();
      act(() => { rerender(view(false)); });
      scrollTo(first, 400);   /* scrolled past it before closing */
      act(() => { rerender(view(true)); });
      await settle();
      expect(sc()).toBe(first);
      expect(auto()).toBe(true);
      expect(first.scrollTop).toBe(186);   /* up to it: its top, less the ring, at the scroller's top (190 − 4) */
    } finally { anim.mockRestore(); undo(); }
  });
  it('an app that moves the focus on keeps its choice: from a later layout effect, or from the focused control\'s own focus handler', async () => {
    const undo = stub();
    function Redirect() { useLayoutEffect(() => { document.querySelector<HTMLElement>('[data-other]')?.focus({ preventScroll: true }); }, []); return null; }
    try {
      render(<ThemeProvider theme={theme}>{dialog(true)}<Redirect /></ThemeProvider>);
      await settle();
      expect(document.activeElement?.hasAttribute('data-other')).toBe(true);
      expect(sc().scrollTop).toBe(0);
      cleanup();
      const onFocus = () => document.querySelector<HTMLElement>('[data-other]')?.focus({ preventScroll: true });
      render(view(true, <><button data-autofocus onFocus={onFocus}>go</button><button data-other>other</button></>));
      await settle();
      expect(document.activeElement?.hasAttribute('data-other')).toBe(true);
      expect(sc().scrollTop).toBe(0);
    } finally { undo(); }
  });
  it('a reader\'s scroll right after opening is never undone by the opening\'s reveal', async () => {
    const undo = stub();
    try {
      render(view(true));
      scrollTo(sc(), 400);   /* before the opening's reveal has run */
      await settle();
      expect(auto()).toBe(true);
      expect(sc().scrollTop).toBe(400);
    } finally { undo(); }
  });
  it('shown again after Suspense hid it: the trap\'s focus brought into view, unless the reader has scrolled since it opened', async () => {
    const undo = stub();
    const gate = { hold: false, wake: () => {} };
    function Gate() { if (gate.hold) throw new Promise<void>((r) => { gate.wake = r; }); return null; }
    /* a new element each time, so the gate is rendered again */
    const page = () => <><button data-outside>outside</button><Suspense fallback={<p>loading</p>}>{view(true)}<Gate /></Suspense></>;
    /* hidden, the focus outside meanwhile (a browser drops it from a hidden control), shown: the trap takes it back */
    const hideAndShow = async (rerender: (ui: ReactNode) => void, meanwhile = () => {}) => {
      gate.hold = true; rerender(page()); await settle(); expect(document.body.textContent).toContain('loading');
      document.querySelector<HTMLElement>('[data-outside]')!.focus(); meanwhile();
      gate.hold = false; rerender(page()); await act(async () => { gate.wake(); }); await settle();
      expect(auto()).toBe(true);
    };
    try {
      /* scrolled by the reader: left where it is */
      let r = render(page());
      await settle();
      expect(sc().scrollTop).toBe(34);
      scrollTo(sc(), 400);
      await hideAndShow(r.rerender);
      expect(sc().scrollTop).toBe(400);
      r.unmount();
      /* not scrolled since it opened, the control moved out of view meanwhile (content added above it): shown */
      r = render(page());
      await settle();
      expect(sc().scrollTop).toBe(34);
      await hideAndShow(r.rerender, () => { layout.shift = 300; });
      expect(sc().scrollTop).toBe(334);   /* 490..530: 530 + 4 − 200 */
      r.unmount(); layout.shift = 0;
      /* the reader's place is counted from each opening: opened again where the reader left it (the control in view,
         nothing to move), then hidden while the control moves away: shown */
      const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
      try {
        const closedPage = () => <><button data-outside>outside</button><Suspense fallback={<p>loading</p>}>{view(false)}<Gate /></Suspense></>;
        r = render(page());
        await settle();
        scrollTo(sc(), 100);   /* the control at 90..130: in view */
        r.rerender(closedPage()); await settle();
        r.rerender(page()); await settle();   /* reopened during its exit: the same scroller, nothing to move */
        expect(sc().scrollTop).toBe(100);
        await hideAndShow(r.rerender, () => { layout.shift = 300; });
        expect(sc().scrollTop).toBe(334);   /* 490..530 from 100: 530 + 4 − 200 */
      } finally { anim.mockRestore(); }
    } finally { undo(); }
  });
  it('in StrictMode (the ref and effects replayed): one watcher on the scroller, and the focus in view', async () => {
    const undo = stub();
    try {
      render(<StrictMode>{view(true)}</StrictMode>);
      await settle();
      expect(observers.filter((o) => o.els.includes(sc())).length).toBe(1);
      expect(sc().style.getPropertyValue('--_bar')).toBe('11px');
      expect(sc().scrollTop).toBe(34);
    } finally { undo(); }
  });
});

describe('the modal panels measure their scroller before they open', () => {
  const panels = [
    ['Drawer', 'sg-drawer__body', (open: boolean) => <Drawer open={open} onClose={() => {}} title="d">body</Drawer>],
    ['Sheet', 'sg-sheet__body', (open: boolean) => <Sheet open={open} onClose={() => {}} title="s">body</Sheet>],
    ['Dialog', 'sg-dialog__scroll', (open: boolean) => <Dialog open={open} onClose={() => {}} title="t">body</Dialog>],
  ] as const;
  for (const [name, cls, el] of panels) {
    it(`${name}: --_bar is on the scroller when the opening animation starts, and goes with it`, async () => {
      byClass[cls] = { offsetWidth: 360, clientWidth: 349, clientLeft: 0 };
      const seen: string[] = [];
      const animate = Element.prototype.animate;
      const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, ...a: Parameters<Element['animate']>) {
        if (!seen.length) seen.push(document.querySelector<HTMLElement>(`.${cls}`)?.style.getPropertyValue('--_bar') ?? 'no scroller');
        return animate.apply(this, a);
      });
      const theme = createTheme({ reduceMotion: false });
      const { rerender } = render(<ThemeProvider theme={theme}>{el(true)}</ThemeProvider>);
      expect(seen[0]).toBe('11px');
      const n = document.querySelector<HTMLElement>(`.${cls}`)!;
      expect(n.style.getPropertyValue('--_bar')).toBe('11px');
      spy.mockRestore();
      act(() => { rerender(<ThemeProvider theme={theme}>{el(false)}</ThemeProvider>); });
      /* closed and its exit over: the scroller is unmounted, and its --_bar cleared */
      await waitFor(() => expect(document.querySelector(`.${cls}`)).toBeNull());
      expect(n.style.getPropertyValue('--_bar')).toBe('');
    });
  }
});
