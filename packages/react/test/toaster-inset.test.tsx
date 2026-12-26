/* The toasts' distance from their edge is the app's to set, for a screen with a bar there (#600): the CSS variable
   `--sg-toaster-inset`, read by the stylesheet (packages/core/test/toaster-inset-css.test.ts pins the rule). What is
   the Toaster's own, and checked here: the variable given as its `style` or by a class reaches the portalled stack;
   the Toaster moves nothing for it; a modal's handles are cleared from where the inset puts the stack, not on top of
   it, and from the stack's own distance from the edge (`--_toast-inset: 0px`) where the screen is too short to be clear of
   them from the inset; a change of the Toaster's own style or class places the stack again at once; and the toasts
   are watched for size from the start.

   jsdom lays nothing out and resolves no `max()` or `env()`, so the layout is given as the rule makes it: a toast
   is 48 px high and 8 px from the next, the first one max(12 px, the inset) from the top (16 px at the bottom), the
   inset read from the stack's `--_toast-inset`, else its inline variable or its `inset-76` class, plus the stack's
   `--_clear`. A modal's handle has its layout box as `data-o` ("left,top,width,height"). A 1024 × 768 window unless
   a case sets its height.

   Only a browser can show what the rule resolves to. To measure there (the top of the first `.sg-toast`, or its
   bottom from the window's bottom edge):
   - the variable unset: 12 px at the top, 16 px at the bottom, as before;
   - set to 76px on the Toaster's `style`, by a class through `className`, and on `:root`: 76 px each time; set on an
     element around the app (not the root): no change, the stack being in a portal in `<body>`;
   - set to 4px and to -20px: 12 px (16 px at the bottom); set to a value that is no CSS length (`red`, a bare `76`):
     the same where @property is supported (without it, Firefox before 128, such a value makes the rule invalid);
   - set below the safe-area inset on a device with one (or with `env()` emulated): the safe-area inset;
   - `position="bottom"` with 86px: the first toast ends 86 px from the bottom;
   - with a modal's handles under the stack at its inset: 8 px past the handle, measured from the inset (not the
     inset added to the move from 12 px); and with handles the inset already clears: no move;
   - a screen too short for both (390 × 280, two toasts, an inset of 72px, a bottom drawer's header at about 132 to
     188): the toasts at 12 and 68, clear of the header, `--_toast-inset: 0px` on the stack; back at 72 and 128 when the
     drawer closes, and when the window grows tall enough; the mirror at the bottom edge with a top drawer's grip. */
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, act, cleanup } from '@testing-library/react';
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { Toaster, useToast } from '../src';

const W = 1024, H = 768, CARD = 48, GAP = 8;
let EDGE: 'top' | 'bottom' = 'top';
/* the window's height now (a case may shorten it) */
let H_NOW = H;
const inset = (px: number) => ({ '--sg-toaster-inset': `${px}px` }) as CSSProperties;

const saved: Record<string, PropertyDescriptor | undefined> = {};
/* the resize observers made, to see what they watch and to say a watched element changed size */
let observers: { cb: () => void; seen: Set<Element> }[] = [];
const watchedForSize = (e: Element) => observers.some((o) => o.seen.has(e));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
const settle = () => act(async () => { await Promise.resolve(); await frame(); await frame(); });
const resized = (e: Element) => act(async () => { for (const o of observers) if (o.seen.has(e)) o.cb(); await frame(); });
const tall = (h: number) => { H_NOW = h; Object.defineProperty(window, 'innerHeight', { configurable: true, value: h }); };

beforeAll(() => {
  const toast = (e: HTMLElement) => (e.classList.contains('sg-toast') ? e : null);
  const given = (e: HTMLElement) => (e.dataset.o ?? '').split(',').map(Number);
  /* the stylesheet's rule: max(12px or 16px, the inset) + --_clear, from the stack's edge */
  const home = (region: HTMLElement) => {
    const own = region.style.getPropertyValue('--_toast-inset');   /* the Toaster's, read before the app's */
    const set = own ? parseFloat(own) : region.classList.contains('inset-76') ? 76 : parseFloat(region.style.getPropertyValue('--sg-toaster-inset')) || 0;
    return Math.max(EDGE === 'top' ? 12 : 16, set) + (parseFloat(region.style.getPropertyValue('--_clear')) || 0);
  };
  const cardTop = (e: HTMLElement) => {
    const region = e.parentElement!, at = home(region) + [...region.children].indexOf(e) * (CARD + GAP);
    return EDGE === 'top' ? at : H_NOW - at - CARD;
  };
  const offsets: Record<string, (e: HTMLElement) => number> = {
    offsetLeft: (e) => (toast(e) ? (W - 360) / 2 : given(e)[0] || 0),
    offsetTop: (e) => (toast(e) ? cardTop(e) : given(e)[1] || 0),
    offsetWidth: (e) => (toast(e) ? 360 : given(e)[2] || 0),
    offsetHeight: (e) => (toast(e) ? CARD : given(e)[3] || 0),
  };
  for (const [k, f] of Object.entries(offsets)) {
    saved[k] = Object.getOwnPropertyDescriptor(HTMLElement.prototype, k);
    Object.defineProperty(HTMLElement.prototype, k, { configurable: true, get(this: HTMLElement) { return f(this); } });
  }
  vi.stubGlobal('ResizeObserver', class {
    me: { cb: () => void; seen: Set<Element> };
    constructor(cb: () => void) { this.me = { cb, seen: new Set() }; observers.push(this.me); }
    observe(e: Element) { this.me.seen.add(e); }
    unobserve(e: Element) { this.me.seen.delete(e); }
    disconnect() { this.me.seen.clear(); }
  });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: W });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: H });
});
afterAll(() => {
  for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(HTMLElement.prototype, k, d); else delete (HTMLElement.prototype as any)[k]; }
  vi.unstubAllGlobals();
});
afterEach(() => { tall(H); vi.restoreAllMocks(); cleanup(); document.body.querySelectorAll('[aria-modal]').forEach((e) => e.remove()); observers = []; EDGE = 'top'; });

/* `n` toasts that stay (each has an action), shown once mounted */
function Show({ n = 1 }: { n?: number }) {
  const toast = useToast();
  useEffect(() => { for (let i = 0; i < n; i++) toast({ title: `Toast ${i + 1}`, action: { label: 'Undo', onClick: () => {} } }); }, []);
  return null;
}
const App = ({ position = 'top', toasts = 1, style, className, children }: { position?: 'top' | 'bottom'; toasts?: number; style?: CSSProperties; className?: string; children?: ReactNode }) => {
  EDGE = position;
  return <Toaster position={position} style={style} className={className}><Show n={toasts} />{children}</Toaster>;
};
const region = () => document.querySelector<HTMLElement>('.sg-toaster')!;
/* how far in the Toaster itself has moved the stack */
const clear = () => parseFloat(region().style.getPropertyValue('--_clear')) || 0;
/* the toasts' tops and bottoms in the window, from the edge in */
const toasts = () => [...region().children].map((c) => { const t = (c as HTMLElement).offsetTop; return [t, t + CARD]; });
/* a modal panel with one handle, as the layer stack leaves it on the page: the handle's layout box */
function modal(handle: [number, number, number, number]) {
  const m = document.createElement('div');
  m.setAttribute('aria-modal', 'true'); m.dataset.o = `0,0,${W},${H}`;
  const h = document.createElement('div');
  h.className = 'sg-drawer__header'; h.dataset.o = handle.join(',');
  m.appendChild(h);
  return m;
}
const open = (m: HTMLElement) => act(async () => { document.body.appendChild(m); await frame(); await frame(); });

describe('Toaster: the inset an app sets for a bar at the toasts\' edge (#600)', () => {
  it('given as the Toaster\'s style or by a class, the variable is on the portalled stack itself', async () => {
    const { rerender } = render(<App style={inset(76)}><main>Page</main></App>);
    await settle();
    expect(region().parentElement!.parentElement).toBe(document.body);
    expect(region().style.getPropertyValue('--sg-toaster-inset')).toBe('76px');
    rerender(<App className="inset-76"><main>Page</main></App>);
    await settle();
    expect(region().className.split(' ')).toEqual(['sg-toaster', 'inset-76']);
    expect(region().style.getPropertyValue('--sg-toaster-inset')).toBe('');
  });

  it('the Toaster moves nothing for it: with no modal there is no move of its own, at either edge', async () => {
    render(<App style={inset(76)} toasts={3}><main>Page</main></App>);
    await settle();
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[76, 124], [132, 180], [188, 236]]);
    cleanup();
    render(<App position="bottom" style={inset(86)}><main>Page</main></App>);
    await settle();
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[H - 86 - CARD, H - 86]]);
  });

  it('a modal\'s handles are cleared from where the inset puts the stack, not on top of it', async () => {
    /* a sheet's header at 100 to 156. With no inset the toast, at 12 to 60, does not meet it: no move */
    const { rerender } = render(<App><main>Page</main></App>);
    await settle();
    const m = modal([0, 100, W, 56]);
    await open(m);
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[12, 60]]);
    /* from 76 the toast covers it, and goes 8 px past it, to 164: a move of 88 from the inset, with room for it */
    rerender(<App style={inset(76)}><main>Page</main></App>);
    expect(clear()).toBe(88);
    expect(toasts()).toEqual([[164, 212]]);
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('');
    /* a header the inset already clears (a top drawer's, 0 to 56) moves nothing */
    m.querySelector<HTMLElement>('.sg-drawer__header')!.dataset.o = `0,0,${W},56`;
    await resized(m.querySelector('.sg-drawer__header')!);
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[76, 124]]);
  });

  it('without the inset the same header is cleared from 12 px, as before', async () => {
    render(<App><main>Page</main></App>);
    await settle();
    await open(modal([0, 0, W, 56]));
    expect(toasts()).toEqual([[64, 112]]);
  });

  it('at the bottom the same, upward: a grip under the stack at its inset is cleared from there', async () => {
    render(<App position="bottom" style={inset(86)}><main>Page</main></App>);
    await settle();
    /* a top drawer at its largest: its grip at 640 to 664, under the toast at 634 to 682 */
    await open(modal([0, 640, W, 24]));
    expect(toasts()).toEqual([[640 - 8 - CARD, 640 - 8]]);
  });

  it('a media viewer\'s bar: cleared where a toast covers what is in it, not the bar, and placed again as that changes (#620)', async () => {
    render(<App><main>Page</main></App>);
    await settle();
    const m = document.createElement('div');
    m.setAttribute('aria-modal', 'true'); m.dataset.o = `0,0,${W},${H}`;
    m.innerHTML = `<div class="sg-media__bar" data-o="0,0,${W},64"><button data-o="12,12,40,40"></button><span data-o="486,16,52,32"></span><div data-o="1012,32,0,0"></div></div>`;
    await open(m);
    /* the toast, 332 to 692, covers the count only: 8 px past its 48 */
    expect(toasts()).toEqual([[56, 104]]);
    /* one photo left: the count goes, and with no actions there is only Close, clear of the toast (the bar itself is
       not a handle) */
    const bar = m.querySelector('.sg-media__bar')!, count = m.querySelector('span')!;
    await act(async () => { count.remove(); await frame(); await frame(); });
    expect(toasts()).toEqual([[12, 60]]);
    await act(async () => { bar.insertBefore(count, bar.lastChild); await frame(); await frame(); });
    expect(toasts()).toEqual([[56, 104]]);
    /* the app's actions come, as wide as to reach under the toast */
    const actions = bar.lastElementChild as HTMLElement;
    actions.dataset.o = '600,12,412,40';
    await resized(actions);
    expect(toasts()).toEqual([[60, 108]]);
  });

  it('an inset changed through the Toaster\'s style while a toast is clear of a handle places the stack again at once', async () => {
    const { rerender } = render(<App><main>Page</main></App>);
    await settle();
    await open(modal([0, 0, W, 56]));
    expect(clear()).toBe(52);
    /* the app's bar appears: from 76 the header is already clear. No frame is waited for: placed before paint */
    rerender(<App style={inset(76)}><main>Page</main></App>);
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[76, 124]]);
    /* and back: covered again from 12 px, so moved again */
    rerender(<App><main>Page</main></App>);
    expect(toasts()).toEqual([[64, 112]]);
  });

  it('…and one changed by the Toaster\'s class', async () => {
    const { rerender } = render(<App><main>Page</main></App>);
    await settle();
    await open(modal([0, 0, W, 56]));
    expect(clear()).toBe(52);
    rerender(<App className="inset-76"><main>Page</main></App>);
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[76, 124]]);
  });

  it('a render with the same style and class places nothing again, nor does one with no toasts', async () => {
    /* each placing looks for the top modal */
    const looked = vi.spyOn(document, 'querySelectorAll');
    const placings = () => looked.mock.calls.filter(([s]) => s === '[aria-modal="true"]').length;
    const { rerender } = render(<App style={inset(76)}><main>Page</main></App>);
    await settle();
    const before = placings();
    expect(before).toBeGreaterThan(0);
    rerender(<App style={inset(76)}><main>Page, changed</main></App>);   /* a new style object, the same values */
    expect(placings()).toBe(before);
    rerender(<App style={inset(96)}><main>Page, changed</main></App>);
    expect(placings()).toBe(before + 1);
    cleanup();
    const none = render(<App toasts={0} style={inset(76)}><main>Page</main></App>);
    await settle();
    const idle = placings();
    none.rerender(<App toasts={0} style={inset(96)}><main>Page</main></App>);
    expect(placings()).toBe(idle);
  });

  it('a screen too short to be clear of the handles from the inset: the stack is placed from its own 12 px instead', async () => {
    /* 390 × 280 in the review: two toasts, an inset of 72, a bottom drawer's header at 132 to 188. From 72 the stack is
       at 72 to 176, on the header, with 92 px of room and 124 needed; from 12 it is at 12 to 116, clear */
    tall(280);
    render(<App toasts={2} style={inset(72)}><main>Page</main></App>);
    await settle();
    expect(toasts()).toEqual([[72, 120], [128, 176]]);
    const m = modal([0, 132, W, 56]);
    await open(m);
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('0px');
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[12, 60], [68, 116]]);
    /* placed again with nothing changed: the same */
    await resized(region());
    expect(toasts()).toEqual([[12, 60], [68, 116]]);
    /* the window taller: room to be clear from the inset, so from the inset again, 8 px past the header */
    tall(H);
    await act(async () => { window.dispatchEvent(new Event('resize')); await frame(); await frame(); });
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('');
    expect(toasts()).toEqual([[196, 244], [252, 300]]);
    /* short again, then the drawer gone: back at the inset */
    tall(280);
    await act(async () => { window.dispatchEvent(new Event('resize')); await frame(); await frame(); });
    expect(toasts()).toEqual([[12, 60], [68, 116]]);
    await act(async () => { m.remove(); await frame(); await frame(); });
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('');
    expect(clear()).toBe(0);
    expect(toasts()).toEqual([[72, 120], [128, 176]]);
  });

  it('…one toast on a 180 px window, a header at 110 to 166 (the other review\'s numbers)', async () => {
    tall(180);
    render(<App style={inset(72)}><main>Page</main></App>);
    await settle();
    await open(modal([0, 110, W, 56]));
    expect(toasts()).toEqual([[12, 60]]);
  });

  it('…and at the bottom edge, the mirror: a top drawer\'s grip at 92 to 148', async () => {
    tall(280);
    render(<App position="bottom" toasts={2} style={inset(72)}><main>Page</main></App>);
    await settle();
    expect(toasts()).toEqual([[160, 208], [104, 152]]);
    const m = modal([0, 92, W, 56]);
    await open(m);
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('0px');
    expect(toasts()).toEqual([[216, 264], [160, 208]]);
    await act(async () => { m.remove(); await frame(); await frame(); });
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('');
    expect(toasts()).toEqual([[160, 208], [104, 152]]);
  });

  it('a place that only touches the handle is not taken at the inset when the stack\'s own 12 px is clear', async () => {
    /* a 262 px window, a header at 100 to 200: from 72 the toast needs to reach 208 and has room to 200 (touching);
       from 12 it is clear with no move, as it was without the inset */
    tall(262);
    render(<App style={inset(72)}><main>Page</main></App>);
    await settle();
    await open(modal([0, 100, W, 100]));
    expect(toasts()).toEqual([[12, 60]]);
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('0px');
  });

  it('the last toast gone while the stack is at the edge: nothing of that is left on it for the next toast', async () => {
    tall(280);
    render(<App toasts={2} style={inset(72)}><main>Page</main></App>);
    await settle();
    await open(modal([0, 132, W, 56]));
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('0px');
    await act(async () => { for (const b of region().querySelectorAll<HTMLElement>('.sg-toast__close')) b.click(); await frame(); await frame(); });
    expect(region().children.length).toBe(0);
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('');
    expect(region().style.getPropertyValue('--sg-toaster-inset')).toBe('72px');
  });

  it('where it cannot be clear from its own distance either, it is where it was before there was an inset', async () => {
    /* a 200 px window, a header from 0 to 150: no clear place in sight from 72 or from 12 */
    tall(200);
    render(<App style={inset(72)}><main>Page</main></App>);
    await settle();
    await open(modal([0, 0, W, 150]));
    const withInset = toasts();
    cleanup(); document.body.querySelectorAll('[aria-modal]').forEach((e) => e.remove());
    render(<App><main>Page</main></App>);
    await settle();
    await open(modal([0, 0, W, 150]));
    expect(withInset).toEqual(toasts());
    expect(withInset).toEqual([[140, 188]]);
  });

  it('while the top drawer is resized the stack holds, at the edge as at the inset', async () => {
    tall(280);
    render(<App toasts={2} style={inset(72)}><main>Page</main></App>);
    await settle();
    const m = modal([0, 132, W, 56]);
    await open(m);
    expect(toasts()).toEqual([[12, 60], [68, 116]]);
    /* held: the header moved away under the hand, the stack stays, still placed from the edge */
    m.setAttribute('data-resizing', '');
    m.querySelector<HTMLElement>('.sg-drawer__header')!.dataset.o = `0,220,${W},56`;
    await resized(m.querySelector('.sg-drawer__header')!);
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('0px');
    expect(toasts()).toEqual([[12, 60], [68, 116]]);
    /* let go: clear from the inset now */
    await act(async () => { m.removeAttribute('data-resizing'); await Promise.resolve(); await frame(); await frame(); });
    expect(region().style.getPropertyValue('--_toast-inset')).toBe('');
    expect(toasts()).toEqual([[72, 120], [128, 176]]);
  });

  it('the edge changed: placed for the new edge in the same render, as before', async () => {
    /* a handle at 700 to 740: far from a top toast, under a bottom one (704 to 752), which goes 8 px above it */
    const { rerender } = render(<App><main>Page</main></App>);
    await settle();
    await open(modal([0, 700, W, 40]));
    expect(clear()).toBe(0);
    rerender(<App position="bottom"><main>Page</main></App>);
    expect(clear()).toBe(60);
    expect(toasts()).toEqual([[644, 692]]);
  });

  it('a render that changes the toasts and the style together places the stack once', async () => {
    const looked = vi.spyOn(document, 'querySelectorAll');
    const placings = () => looked.mock.calls.filter(([s]) => s === '[aria-modal="true"]').length;
    let both = () => {};
    function Both() {
      const [px, setPx] = useState(76);
      return <Toaster style={inset(px)}><Show /><Push set={(push) => { both = () => { setPx(96); push({ title: 'Another', action: { label: 'Undo', onClick: () => {} } }); }; }} /></Toaster>;
    }
    function Push({ set }: { set: (push: ReturnType<typeof useToast>) => void }) { set(useToast()); return null; }
    render(<Both />);
    await settle();
    const before = placings();
    act(() => both());
    expect(region().children.length).toBe(2);
    expect(region().style.getPropertyValue('--sg-toaster-inset')).toBe('96px');
    expect(placings()).toBe(before + 1);
  });

  it('a style that differs only in the order of its declarations, or holds what JSON cannot, places nothing and throws nothing', async () => {
    const looked = vi.spyOn(document, 'querySelectorAll');
    const placings = () => looked.mock.calls.filter(([s]) => s === '[aria-modal="true"]').length;
    const { rerender } = render(<App style={{ ...inset(76), opacity: 1 }}><main>Page</main></App>);
    await settle();
    const before = placings();
    rerender(<App style={{ opacity: 1, ...inset(76) }}><main>Page</main></App>);
    expect(placings()).toBe(before);
    const big = { ...inset(76), zIndex: BigInt(5) as unknown as number };
    expect(() => rerender(<App style={big}><main>Page</main></App>)).not.toThrow();
    expect(placings()).toBe(before + 1);
  });

  it('with no panel open the toasts are watched for size from the start', async () => {
    render(<App toasts={2}><main>Page</main></App>);
    await settle();
    expect(watchedForSize(region())).toBe(true);
    expect([...region().children].every(watchedForSize)).toBe(true);
  });
});
