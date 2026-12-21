import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, waitFor, cleanup, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { startTransition, useState } from 'react';
import { timing, easing, springs, springEasing, springDuration } from '@satin-glass/core';
import { exitEdge, swipeExit } from '../src/overlay-hooks';
import { releaseSeed, resisted, stackSeeds } from '../src/utils';
import { Sheet, Drawer } from '../src';

/* exitEdge wrapped, so a test can read what each exit was given; the real one still runs */
vi.mock('../src/overlay-hooks', async (importOriginal) => {
  const m = await importOriginal<typeof import('../src/overlay-hooks')>();
  return { ...m, exitEdge: vi.fn(m.exitEdge) };
});

/* a CSS cubic-bezier(x1, y1, x2, y2) as y(x), and its slope dy/dx, by its parameter */
const bezier = (e: string) => {
  const [x1, y1, x2, y2] = /cubic-bezier\(([^)]*)\)/.exec(e)![1].split(',').map(Number);
  const c = (a: number, b: number, s: number) => 3 * a * s * (1 - s) ** 2 + 3 * b * s * s * (1 - s) + s ** 3;
  const dc = (a: number, b: number, s: number) => 3 * a * (1 - s) ** 2 + 6 * (b - a) * s * (1 - s) + 3 * (1 - b) * s * s;
  return Array.from({ length: 2001 }, (_, i) => { const s = i / 2000; return { x: c(x1, x2, s), y: c(y1, y2, s), slope: dc(y1, y2, s) / Math.max(1e-12, dc(x1, x2, s)) }; });
};

describe('a swipe-dismissed edge panel leaves at the speed it was let go at', () => {
  const ms = timing.sheetOut;
  it('opens at the release speed and only speeds up from there, monotonic, within the ordinary time', () => {
    for (const D of [2, 20, 120, 400, 900]) for (const v of [30, 200, 600, 900, 1500, 4000, 20000]) {
      const t = swipeExit(D, v, ms)!;
      expect(t.duration).toBeGreaterThan(0);
      expect(t.duration).toBeLessThanOrEqual(ms);
      expect(t.duration).toBeCloseTo(Math.min(ms, (D / v) * 1000), 9);
      const pts = bezier(t.easing), T = t.duration / 1000;
      /* the opening speed, in px/s: the curve's first slope × D / T */
      expect(Math.abs(pts[0].slope * (D / T) - v) / v, `D ${D} v ${v}`).toBeLessThan(0.01);
      for (let i = 1; i < pts.length; i++) {
        expect(pts[i].x).toBeGreaterThanOrEqual(pts[i - 1].x - 1e-12);
        expect(pts[i].y, `monotonic, D ${D} v ${v}`).toBeGreaterThanOrEqual(pts[i - 1].y - 1e-12);
        /* never slower than the release (at the very end both derivatives vanish: P2 = P3, the slope is a limit) */
        if (i < pts.length - 1) expect(pts[i].slope * (D / T), `D ${D} v ${v} at ${pts[i].x}`).toBeGreaterThanOrEqual(v * (1 - 1e-3));
      }
      expect(pts.at(-1)!.y).toBeCloseTo(1, 9);
    }
  });
  it('a flick faster than the ease-in: a straight line at the release speed, no 120 ms floor', () => {
    const t = swipeExit(20, 1000, ms)!;
    expect(t.duration).toBeCloseTo(20, 9);
    expect(t.easing).toBe('cubic-bezier(0.4, 0.4, 1, 1)');
  });
  it('a slow release: the ordinary time, a gentler opening than the default ease-in would leave at most once', () => {
    const t = swipeExit(400, 100, ms)!;
    expect(t.duration).toBe(ms);
    expect(t.easing).toBe(`cubic-bezier(0.4, ${+(0.4 * (100 * 0.26) / 400).toFixed(5)}, 1, 1)`);
  });
  it('within 1 px of the offscreen place, or past it (D ≤ 1, negative too): done there; inward, still or non-finite: the ordinary exit', () => {
    for (const D of [1, 0.6, 0, -0.5, -30, -400]) expect(swipeExit(D, 800, ms), `D ${D}`).toEqual({ duration: 0, easing: 'linear' });
    expect(swipeExit(1.5, 800, ms)?.duration).toBeGreaterThan(0);
    expect(swipeExit(300, 0, ms)).toBeNull();
    expect(swipeExit(300, -500, ms)).toBeNull();
    expect(swipeExit(300, Number.NaN, ms)).toBeNull();
    expect(swipeExit(300, Number.POSITIVE_INFINITY, ms)).toBeNull();
    expect(easing.exit).toBe('cubic-bezier(0.4, 0, 1, 1)');
  });
});

/* exitEdge measures what is left along the way out, signed. jsdom has no DOMMatrix and resolves no transforms: a
   stand-in that reads plain translations, and px-only offscreen places */
describe('exitEdge after a swipe: the distance left is signed along the way out', () => {
  class FakeMatrix { m41 = 0; m42 = 0; constructor(t?: string) {
    const x = /translateX\((-?[\d.]+)px\)/.exec(t ?? ''), y = /translateY\((-?[\d.]+)px\)/.exec(t ?? '');
    if (x) this.m41 = +x[1]; if (y) this.m42 = +y[1]; } }
  const run = (at: string, offscreen: string, velocity: { x: number; y: number }) => {
    const p = document.createElement('div'); document.body.appendChild(p);
    p.style.transform = at;   /* where the drag left it */
    const calls: KeyframeAnimationOptions[] = [];
    p.animate = ((_k: Keyframe[], o: KeyframeAnimationOptions) => { calls.push(o); return { finished: Promise.resolve(), cancel() {}, effect: null, playState: 'finished' } as unknown as Animation; }) as typeof p.animate;
    exitEdge(p, offscreen, timing.sheetOut, { velocity });
    p.remove();
    return calls.at(-1)!;
  };
  it('let go before the place, moving out: an exit that opens at the release speed', () => {
    vi.stubGlobal('DOMMatrixReadOnly', FakeMatrix);
    try {
      const o = run('translateY(200px)', 'translateY(500px)', { x: 0, y: 1500 });
      expect(o.duration).toBeCloseTo(200, 6);   /* 300 px at 1500 px/s, under the 260 ms */
      expect(o.easing).toBe('cubic-bezier(0.4, 0.4, 1, 1)');
      /* a drawer leaving to the left (negative), moving left */
      const l = run('translateX(-100px)', 'translateX(-376px)', { x: -600, y: 0 });
      expect(l.duration).toBe(timing.sheetOut);
      expect(l.easing).toBe(`cubic-bezier(0.4, ${+(0.4 * (600 * 0.26) / 276).toFixed(5)}, 1, 1)`);
    } finally { vi.unstubAllGlobals(); }
  });
  it('let go past the place, still moving out: done there (it used to come back for 260 ms)', () => {
    vi.stubGlobal('DOMMatrixReadOnly', FakeMatrix);
    try {
      expect(run('translateY(530px)', 'translateY(500px)', { x: 0, y: 1500 }).duration).toBe(0);
      expect(run('translateX(-390px)', 'translateX(-376px)', { x: -800, y: 0 }).duration).toBe(0);
      expect(run('translateY(499.5px)', 'translateY(500px)', { x: 0, y: 1500 }).duration).toBe(0);
    } finally { vi.unstubAllGlobals(); }
  });
  it('moving inward at the release: the ordinary exit', () => {
    vi.stubGlobal('DOMMatrixReadOnly', FakeMatrix);
    try {
      const o = run('translateY(200px)', 'translateY(500px)', { x: 0, y: -400 });
      expect(o.duration).toBe(timing.sheetOut);
      expect(o.easing).toBe(easing.exit);
    } finally { vi.unstubAllGlobals(); }
  });
});

describe('the release, normalised where the geometry is known', () => {
  it('stackSeeds: one seed for the three layers at the same width; each its own after a resize', () => {
    const S = 0.3, vx = 800;
    /* same width: shared, exactly */
    for (const pop of [true, false]) {
      const k = stackSeeds(vx, 120, 360, 360, S, pop);
      expect(k.below).toBe(k.top); expect(k.shade).toBe(k.top);
    }
    expect(stackSeeds(vx, 120, 360, 360, S, true).top).toBeCloseTo(800 / 240, 12);
    /* the stack narrowed from 360 to 300 while the page was drawn at 120: each layer's seed times its distance left
       is its own drawn speed */
    for (const pop of [true, false]) {
      const D = 360, W = 300, x = 120, k = stackSeeds(vx, x, D, W, S, pop);
      const left = { top: (pop ? W : 0) - x, below: (pop ? 0 : -W * S) - (-D * S + x * S), shade: (pop ? 0 : 1) - (1 - x / D) };
      expect(k.top! * left.top).toBeCloseTo(vx, 9);
      expect(k.below! * left.below).toBeCloseTo(S * vx, 9);
      expect(k.shade! * left.shade).toBeCloseTo(-vx / D, 9);
      expect(k.below).not.toBeCloseTo(k.top!, 3);
    }
    /* the top page at, or past, its end after the stack narrowed: it is done there, but the page below (drawn at
       −360·0.3 + 300·0.3 = −18 px) and the shade (at 1 − 300/360) still have their way to go, each on its own seed */
    for (const x of [300, 320]) {
      const k = stackSeeds(vx, x, 360, 300, S, true);
      expect(k.top).toBeNull();
      expect(k.below! * (0 - (-360 * S + x * S))).toBeCloseTo(S * vx, 9);
      expect(k.shade! * (0 - (1 - x / 360))).toBeCloseTo(-vx / 360, 9);
    }
    /* a spring back from under 1 px after a resize: the top page is done, the page below goes from −108 + 0.15 to −90 */
    const back = stackSeeds(vx, 0.5, 360, 300, S, false);
    expect(back.top).toBeNull();
    expect(back.below! * (-300 * S - (-360 * S + 0.5 * S))).toBeCloseTo(S * vx, 9);
    expect(back.shade).toBeNull();   /* 0.5 px of the top page's travel: under 1 px */
    /* the same width: a top page within 1 px leaves every layer within 1 px, all done there together */
    expect(stackSeeds(vx, 359.5, 360, 360, S, true)).toEqual({ top: null, below: null, shade: null });
    expect(stackSeeds(vx, 0.5, 360, 360, S, false)).toEqual({ top: null, below: null, shade: null });
    /* a layer already at its place after a resize: null, the others still seeded */
    const there = stackSeeds(vx, 60, 360, 300, S, false);   /* the page below: −108 + 18 = −90, which is −300·0.3 */
    expect(there.below).toBeNull();
    expect(there.top).toBeCloseTo(vx / -60, 12);
    /* a page held at an end carries no speed: every seed 0 */
    const held = stackSeeds(0, 120, 360, 300, S, true);
    for (const k of [held.top, held.below, held.shade]) expect(Math.abs(k!)).toBe(0);
  });
  it('releaseSeed: speed over the distance left, signs kept, no cap; null under 1 px; non-finite is 0', () => {
    expect(releaseSeed(600, 100, 0)).toBe(-6);       /* still moving out, springing back in: heads away first */
    expect(releaseSeed(-600, 100, 0)).toBe(6);
    expect(releaseSeed(600, 20, 0)).toBe(-30);       /* no blanket cap */
    expect(releaseSeed(900, 300, 400)).toBe(9);
    expect(releaseSeed(0, 300, 0)).toBe(-0);
    expect(releaseSeed(500, 0.4, 0)).toBeNull();
    expect(releaseSeed(500, 359.5, 360)).toBeNull();
    expect(releaseSeed(Number.NaN, 100, 0)).toBe(0);
    expect(releaseSeed(Number.POSITIVE_INFINITY, 100, 0)).toBe(0);
    expect(releaseSeed(100, Number.NaN, 0)).toBeNull();
  });
  it('resisted: the drawn speed under the 2√|d| resistance is v/√|d|, down to |d| = 0.25 (twice the pointer)', () => {
    const v = 700, h = 1e-6, at = (x: number) => Math.sign(x) * Math.sqrt(Math.abs(x)) * 2;
    for (const d of [49, 3, 0.81, 0.5, 0.25, -0.36, -49]) expect(resisted(v, d), `d ${d}`).toBeCloseTo(((at(d + h) - at(d - h)) / (2 * h)) * v, 3);
    expect(resisted(v, -49)).toBeCloseTo(100, 9);
    expect(resisted(v, 0.1)).toBe(2 * v);
    expect(resisted(v, 0)).toBe(2 * v);
  });
});

/* The seed through a controlled overlay: the parent owns `open`, and the exit it gets is read off exitEdge's last
   argument (the module is wrapped, the real one still runs). A swipe is a pointer drag down the sheet's grabber with
   its own time stamps, quick enough to close */
describe('the swipe release reaches the close it asked for, and no other', () => {
  const stamp = <E extends Event>(e: E, t: number) => { Object.defineProperty(e, 'timeStamp', { value: t }); return e; };
  const swipe = (handle: Element, axis: 'x' | 'y' = 'y') => {
    const t0 = performance.now();
    const ev = (type: string, d: number, t: number, el: EventTarget = window) => el.dispatchEvent(stamp(new MouseEvent(type, { bubbles: true, button: 0, clientX: 100 + (axis === 'x' ? d : 0), clientY: 100 + (axis === 'y' ? d : 0) }), t));
    act(() => {
      ev('pointerdown', 0, t0, handle);
      for (let i = 1; i <= 6; i++) ev('pointermove', i * 30, t0 + i * 16);
      ev('pointerup', 180, t0 + 6 * 16 + 4);
    });
  };
  const lastSwipe = () => (exitEdge as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[3];
  type Mode = 'accept' | 'transition' | 'decline';
  let setOpenOut: (v: boolean) => void = () => {};
  function SheetHost({ mode }: { mode: Mode }) {
    const [open, setOpen] = useState(true);
    setOpenOut = setOpen;
    return (
      <>
        <button type="button" onClick={() => setOpen(false)}>Shut</button>
        <Sheet open={open} title="Place" leading={<button type="button" onClick={() => setOpen(false)}>Cancel</button>} onClose={(r) => {
          if (r !== 'swipe' || mode === 'accept') setOpen(false);
          else if (mode === 'transition') setTimeout(() => startTransition(() => setOpen(false)), 30);
        }}>body</Sheet>
      </>
    );
  }
  function DrawerHost({ decline = false }: { decline?: boolean }) {
    const [open, setOpen] = useState(true);
    return (
      <Drawer open={open} title="Filters" onClose={(r) => { if (!decline || r !== 'swipe') setOpen(false); }}
        trailing={<button type="button" onClick={() => setOpen(false)}>Apply</button>}>body</Drawer>
    );
  }
  afterEach(() => { cleanup(); (exitEdge as unknown as ReturnType<typeof vi.fn>).mockClear(); vi.restoreAllMocks(); });

  it('an accepted swipe: the exit starts at the release speed', async () => {
    render(<SheetHost mode="accept" />);
    swipe(document.querySelector('[data-sg-drag]')!);
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    const s = lastSwipe();
    expect(s?.velocity.x).toBe(0);
    expect(s?.velocity.y).toBeGreaterThan(900);
  });

  it('accepted later, in a transition: the exit still starts at the release speed', async () => {
    render(<SheetHost mode="transition" />);
    swipe(document.querySelector('[data-sg-drag]')!);
    expect(exitEdge).not.toHaveBeenCalled();
    await act(async () => { await new Promise((r) => setTimeout(r, 80)); });
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    expect(lastSwipe()?.velocity.y).toBeGreaterThan(900);
  });

  it('declined, then closed by a button press in the same frame: the ordinary exit', async () => {
    render(<SheetHost mode="decline" />);
    swipe(document.querySelector('[data-sg-drag]')!);
    expect(exitEdge).not.toHaveBeenCalled();
    const u = userEvent.setup({ delay: null });
    await u.click(screen.getByText('Shut'));   /* behind the modal sheet: hidden from the accessibility tree, still pressable here */
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    expect(lastSwipe()).toBeUndefined();
  });

  it('declined, then closed by Escape: the ordinary exit', async () => {
    render(<SheetHost mode="decline" />);
    swipe(document.querySelector('[data-sg-drag]')!);
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    expect(lastSwipe()).toBeUndefined();
  });

  it('declined, then closed by the app on a timer 400 ms later, no input between: lapsed (300 ms), the ordinary exit', async () => {
    render(<SheetHost mode="decline" />);
    swipe(document.querySelector('[data-sg-drag]')!);
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); setOpenOut(false); });
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    expect(lastSwipe()).toBeUndefined();
  });

  it('declined, then a header action clicked programmatically (no press): the ordinary exit', async () => {
    render(<SheetHost mode="decline" />);
    swipe(document.querySelector('.sg-sheet__grabber')!);   /* the drag begins on the grabber, in the same handle */
    act(() => { screen.getByText('Cancel').click(); });
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    expect(lastSwipe()).toBeUndefined();
  });

  /* The browser's own click at the end of a mouse drag (trusted) is exempt; jsdom cannot make a trusted event
     (isTrusted is unforgeable), so what is tested here is the other side: a programmatic click, even on the very
     element the drag began on and the handle holding it, declines the swipe */
  it('a programmatic click on the element the drag began on, or its handle, after a swipe accepted late: declined, the ordinary exit', async () => {
    for (const target of ['.sg-sheet__grabber', '[data-sg-drag]']) {
      render(<SheetHost mode="transition" />);
      swipe(document.querySelector('.sg-sheet__grabber')!);
      act(() => { document.querySelector(target)!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
      await act(async () => { await new Promise((r) => setTimeout(r, 80)); });
      await waitFor(() => expect(exitEdge).toHaveBeenCalled());
      expect(lastSwipe(), target).toBeUndefined();
      cleanup(); (exitEdge as unknown as ReturnType<typeof vi.fn>).mockClear();
    }
  });

  it('a drawer swipe declined, then its own button clicked programmatically: the ordinary exit', async () => {
    render(<DrawerHost decline />);
    /* by its header (here and below): these presses name no pointer type, and only a touch swipes a side drawer
       from its body */
    swipe(document.querySelector('.sg-drawer .sg-drawer__title')!, 'x');
    act(() => { screen.getByText('Apply').click(); });
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    expect(lastSwipe()).toBeUndefined();
  });

  it('a drawer swiped toward its edge and accepted: the exit starts at the release speed, along x', async () => {
    render(<DrawerHost />);
    swipe(document.querySelector('.sg-drawer .sg-drawer__title')!, 'x');
    await waitFor(() => expect(exitEdge).toHaveBeenCalled());
    const s = lastSwipe();
    expect(s?.velocity.y).toBe(0);
    expect(s?.velocity.x).toBeGreaterThan(900);
  });
});

/* Type-level (checked by `pnpm typecheck`, which reads this folder): the options form is the last overload, so
   Parameters<> reads it, and map() still compiles over the helpers */
describe('the spring helpers, as types', () => {
  it('Parameters<typeof springEasing / springDuration> is the options form; .map() compiles', () => {
    const a: Parameters<typeof springEasing> = [springs.smooth];
    const b: Parameters<typeof springEasing> = [springs.smooth, { initialVelocity: 2 }];
    const c: Parameters<typeof springDuration> = [springs.smooth, { initialVelocity: -1 }];
    // @ts-expect-error a bare number is not the options form
    const d: Parameters<typeof springEasing> = [springs.smooth, 3];
    const m: string[] = [springs.smooth, springs.snappy].map(springEasing), n: number[] = [springs.smooth].map(springDuration);
    expect(springEasing(...a)).toBe(m[0]);
    expect(springEasing(...b)).not.toBe(m[0]);
    expect(springDuration(...c)).toBeGreaterThan(0);
    expect(springEasing(...d)).toBe(m[0]);   /* and at run time, ignored */
    expect(n[0]).toBe(springDuration(springs.smooth));
  });
});
