import { describe, it, expect, vi } from 'vitest';
import {
  Spring, place, viewRect, springEasing, springDuration, springs, springAt, motions, motionOf, prefersReducedMotion,
  drag,
} from '../src';

describe('springs', () => {
  it('every named spring reaches its target and the CSS easing ends at exactly 1', () => {
    for (const s of Object.values(springs)) {
      const d = springDuration(s) / 1000;
      expect(Math.abs(1 - springAt(s, d))).toBeLessThan(0.0015);
      const e = springEasing(s);
      expect(e.startsWith('linear(0,')).toBe(true);
      expect(e.endsWith(', 1)')).toBe(true);
    }
  });
  it('personalities: calm never visibly overshoots on smooth, lively < playful everywhere', () => {
    const peak = (s: { response: number; damping: number }) => Math.max(...Array.from({ length: 1500 }, (_, i) => springAt(s, i / 1000)));
    expect(peak(motions.calm.smooth)).toBeLessThanOrEqual(1);
    for (const n of ['snappy', 'smooth', 'bouncy', 'gentle', 'pop'] as const) {
      expect(peak(motions.lively[n])).toBeGreaterThanOrEqual(peak(motions.calm[n]) - 1e-9);
      expect(peak(motions.playful[n])).toBeGreaterThan(peak(motions.lively[n]));
    }
    expect(motions.calm.squash).toBe(0);
    expect(motions.playful.squash).toBeGreaterThan(motions.lively.squash);
  });
  it('motionOf resolves the nearest [data-sg-motion], else the default', () => {
    document.body.innerHTML = '<div data-sg-motion="playful"><span id="a"></span></div><span id="b"></span>';
    expect(motionOf(document.getElementById('a'))).toBe('playful');
    expect(motionOf(document.getElementById('b'))).toBe('lively');
  });
  it('the integrated Spring is stable with long frames and settles', () => {
    const s = new Spring(0, 'snappy'); s.target = 100;
    for (let i = 0; i < 60; i++) s.step(0.05);
    expect(s.settled).toBe(true);
    expect(Math.abs(s.value - 100)).toBeLessThan(0.05);
  });
});

describe('place', () => {
  const vw = 1000, vh = 800;
  globalThis.innerWidth = vw; globalThis.innerHeight = vh;
  it('puts a menu below its anchor, start-aligned', () => {
    const r = place({ width: 200, height: 150 }, new DOMRect(100, 100, 80, 40), 'bottom-start');
    expect(r).toMatchObject({ x: 100, y: 148, side: 'bottom' });
  });
  it('flips above when there is no room below, and stays inside the viewport', () => {
    const r = place({ width: 200, height: 300 }, new DOMRect(900, 700, 80, 40), 'bottom-start');
    expect(r.side).toBe('top');
    expect(r.x + 200).toBeLessThanOrEqual(vw - 12);
    expect(r.y).toBe(700 - 8 - 300);
  });
  it('right to left, start and end above or below are the anchor\'s right and left edges', () => {
    const a = new DOMRect(500, 100, 80, 40);
    expect(place({ width: 200, height: 150 }, a, 'bottom-start', 8, 12, 'rtl').x).toBe(580 - 200);
    expect(place({ width: 200, height: 150 }, a, 'bottom-end', 8, 12, 'rtl').x).toBe(500);
    expect(place({ width: 200, height: 150 }, a, 'top-start', 8, 12, 'rtl').x).toBe(580 - 200);
    /* beside the anchor, start and end are its top and bottom either way */
    expect(place({ width: 200, height: 150 }, a, 'right-start', 8, 12, 'rtl').y).toBe(100);
    expect(place({ width: 200, height: 150 }, a, 'bottom', 8, 12, 'rtl').x).toBe(540 - 100);
  });
  it('keeps 12 px from a classic scrollbar: the view\'s usable width, not innerWidth', () => {
    /* a 15 px scrollbar: the content ends at 985 px, where the panel's CSS cap (100% of the view-wide portal) ends */
    Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, get: () => vw - 15 });
    try {
      const r = place({ width: 360, height: 150 }, new DOMRect(960, 100, 30, 40), 'bottom');
      expect(r.x + 360).toBe(vw - 15 - 12);
    } finally { delete (document.documentElement as { clientWidth?: number }).clientWidth; }
  });
  it('sets the transform origin at the point nearest the anchor centre', () => {
    const r = place({ width: 200, height: 150 }, new DOMRect(100, 100, 80, 40), 'bottom-start');
    expect(r.originX).toBe(40); expect(r.originY).toBe(0);
  });
  it('a panel larger than the view keeps its start in view (#191)', () => {
    /* 1000 px wide view, a 1100 px panel: its left edge (its right one right to left) 12 px in, its top too */
    const r = place({ width: 1100, height: 900 }, new DOMRect(100, 100, 80, 40), 'bottom-start');
    expect(r.x).toBe(12); expect(r.y).toBe(12);
    const rtl = place({ width: 1100, height: 150 }, new DOMRect(100, 100, 80, 40), 'bottom-start', 8, 12, 'rtl');
    expect(rtl.x + 1100).toBe(vw - 12);
  });
});

describe('place: a panel that shrinks (#240)', () => {
  /* a 1000 × 800 view (the window); a list that may shrink to 52 px */
  const S = { minHeight: 52 };
  const clear = (r: { y: number; maxHeight?: number; side: string }, h: number, a: DOMRect) => {
    const bottom = r.y + Math.min(h, r.maxHeight ?? h);
    return bottom <= a.top || r.y >= a.bottom;
  };
  it('fits below: as without, with the room below as its cap', () => {
    const a = new DOMRect(100, 100, 80, 40);
    const r = place({ width: 200, height: 150 }, a, 'bottom-start', 8, 12, 'ltr', S);
    expect(r).toMatchObject({ x: 100, y: 148, side: 'bottom', maxHeight: 800 - 12 - 140 - 8 });
    const { maxHeight: _, ...same } = r;
    expect(same).toEqual(place({ width: 200, height: 150 }, a, 'bottom-start'));
  });
  it('fits above only: flips, against the anchor, capped to the room above', () => {
    const a = new DOMRect(100, 700, 80, 40);
    const r = place({ width: 200, height: 300 }, a, 'bottom-start', 8, 12, 'ltr', S);
    expect(r).toMatchObject({ side: 'top', y: 700 - 8 - 300, maxHeight: 700 - 12 - 8 });
  });
  it('fits neither: the side with more room, capped to it, against the anchor and not over it', () => {
    /* 400 px high view (a keyboard), the field at 230–270: 210 px above, 118 below, less the gap and the gutter */
    globalThis.innerHeight = 400;
    try {
      const a = new DOMRect(16, 230, 300, 40);
      const r = place({ width: 300, height: 340 }, a, 'bottom-start', 8, 12, 'ltr', S);
      expect(r.side).toBe('top');
      expect(r.maxHeight).toBe(230 - 12 - 8);
      expect(r.y).toBe(12);   /* 230 - 8 - 210 */
      expect(r.originY).toBe(210);   /* its bottom edge, against the anchor */
      expect(clear(r, 340, a)).toBe(true);
      /* without shrink: clamped into the view, over the field (#240) */
      const old = place({ width: 300, height: 340 }, a, 'bottom-start');
      expect(old.y + 340).toBeGreaterThan(a.top);
      /* the larger side below: below */
      const b = new DOMRect(16, 120, 300, 40);
      const s = place({ width: 300, height: 340 }, b, 'top-start', 8, 12, 'ltr', S);
      expect(s).toMatchObject({ side: 'bottom', y: 168, maxHeight: 400 - 160 - 12 - 8 });
    } finally { globalThis.innerHeight = 800; }
  });
  it('less room than its minimum on either side: the gutter too, up to the view\'s edge, never over the anchor', () => {
    /* 120 px high (a landscape phone with a keyboard), the field at 40–80: 20 px either side past gap and gutter */
    globalThis.innerHeight = 120;
    try {
      const a = new DOMRect(16, 40, 300, 40);
      const r = place({ width: 300, height: 200 }, a, 'bottom-start', 8, 12, 'ltr', S);
      expect(r.side).toBe('bottom');   /* as asked: the other side has no more */
      expect(r.maxHeight).toBe(32);   /* 20 + the 12 px gutter: to the edge, no further */
      expect(r.y).toBe(88);
      expect(r.y + r.maxHeight!).toBe(120);
      expect(clear(r, 200, a)).toBe(true);
      /* a short list that fits is not stretched: 20 px, placed as without */
      expect(place({ width: 300, height: 20 }, a, 'bottom-start', 8, 12, 'ltr', S).y).toBe(88);
    } finally { globalThis.innerHeight = 800; }
  });
  it('an anchor taller than the view leaves no room: placed as without', () => {
    globalThis.innerHeight = 300;
    try {
      const a = new DOMRect(16, -50, 300, 400);
      const r = place({ width: 300, height: 200 }, a, 'bottom-start', 8, 12, 'ltr', S);
      expect(r.maxHeight).toBeUndefined();
      expect(r).toEqual(place({ width: 300, height: 200 }, a, 'bottom-start'));
    } finally { globalThis.innerHeight = 800; }
  });
  it('an anchor out of view is still placed in the view, at most the view high', () => {
    const a = new DOMRect(100, 900, 80, 40);   /* below the view */
    const r = place({ width: 200, height: 300 }, a, 'bottom-start', 8, 12, 'ltr', S);
    expect(r.side).toBe('top'); expect(r.maxHeight).toBe(800 - 24);
    expect(r.y).toBe(800 - 12 - 300);
  });
  it('beside its anchor, and across, as without; right to left too', () => {
    const a = new DOMRect(500, 100, 80, 40);
    expect(place({ width: 200, height: 150 }, a, 'right-start', 8, 12, 'ltr', S)).toEqual(place({ width: 200, height: 150 }, a, 'right-start'));
    const rtl = place({ width: 200, height: 150 }, a, 'bottom-start', 8, 12, 'rtl', S);
    expect(rtl.x).toBe(580 - 200);
    expect(rtl.maxHeight).toBe(800 - 12 - 140 - 8);
  });
});

describe('the visual viewport (#191)', () => {
  /* a stand-in for window.visualViewport: its box in the document, and the page's scroll */
  /* left, top: its offset in the window; its place in the document is that plus the scroll (Chromium), or `page` */
  type Box = { left?: number; top?: number; width?: number; height?: number; scale?: number; page?: typeof at };
  const at = { x: 0, y: 0 };
  function viewport(v: Box, scroll = { x: 0, y: 0 }) {
    const own = (k: string) => Object.getOwnPropertyDescriptor(window, k);
    const saved = { sx: own('scrollX'), sy: own('scrollY') };
    Object.defineProperty(window, 'scrollX', { configurable: true, value: scroll.x });
    Object.defineProperty(window, 'scrollY', { configurable: true, value: scroll.y });
    const left = v.left ?? 0, top = v.top ?? 0;
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: {
      offsetLeft: left, offsetTop: top, pageLeft: v.page?.x ?? left + scroll.x, pageTop: v.page?.y ?? top + scroll.y,
      width: v.width ?? 1000, height: v.height ?? 800, scale: v.scale ?? 1,
    } });
    return () => {
      delete (window as { visualViewport?: unknown }).visualViewport;
      for (const [k, d] of [['scrollX', saved.sx], ['scrollY', saved.sy]] as const) {
        if (d) Object.defineProperty(window, k, d); else delete (window as unknown as Record<string, unknown>)[k];
      }
    };
  }
  it('without one, or one as large as the window, the view is the window', () => {
    expect(viewRect()).toEqual({ left: 0, top: 0, right: 1000, bottom: 800 });
    const done = viewport({});
    try { expect(viewRect()).toEqual({ left: 0, top: 0, right: 1000, bottom: 800 }); } finally { done(); }
  });
  it('a stub with no box is no view: the window', () => {
    const done = viewport({ width: 0, height: 0 });
    try { expect(viewRect()).toEqual({ left: 0, top: 0, right: 1000, bottom: 800 }); } finally { done(); }
  });
  it('a keyboard leaves less room below: the menu flips above the field', () => {
    const done = viewport({ height: 400 }, { x: 0, y: 1200 });
    try {
      /* a field 20 px above the keyboard: 420 px below it in the window, but only 20 px that the reader sees */
      const r = place({ width: 200, height: 150 }, new DOMRect(100, 340, 80, 40), 'bottom-start');
      expect(r.side).toBe('top'); expect(r.y).toBe(340 - 8 - 150);
    } finally { done(); }
  });
  it('zoomed in and panned: placed and kept inside the part shown, with the page scrolled', () => {
    /* zoomed in twice, panned 300 across and 200 down inside the window, the page scrolled 1000 px */
    const done = viewport({ left: 300, top: 200, width: 500, height: 400, scale: 2 }, { x: 0, y: 1000 });
    try {
      expect(viewRect()).toEqual({ left: 300, top: 200, right: 800, bottom: 600 });
      const r = place({ width: 200, height: 150 }, new DOMRect(700, 420, 80, 40), 'bottom-start');
      expect(r.side).toBe('top');   /* 460 + 8 + 150 is past 600 - 12 */
      expect(r.x).toBe(800 - 12 - 200); expect(r.y).toBe(420 - 8 - 150);
      /* near its top left corner: 12 px inside the part shown, not the window's */
      const s = place({ width: 200, height: 150 }, new DOMRect(290, 150, 20, 20), 'top-start');
      expect(s.side).toBe('bottom'); expect(s.x).toBe(312);
      /* wider than the part shown: its start edge in */
      expect(place({ width: 600, height: 150 }, new DOMRect(500, 300, 80, 40), 'bottom-start').x).toBe(312);
    } finally { done(); }
  });
  it('client boxes measured from the visual viewport (WebKit): its box starts at 0 there', () => {
    /* the same zoom and pan, but the page's scroll is the visual viewport's own (WebKit): it is at the client origin,
       whatever its offset in the window */
    const scroll = { x: 300, y: 1200 };
    const done = viewport({ left: 300, top: 200, width: 500, height: 400, scale: 2, page: scroll }, scroll);
    try { expect(viewRect()).toEqual({ left: 0, top: 0, right: 500, bottom: 400 }); } finally { done(); }
  });
  it('a box starting before the window is cut at both ends', () => {
    const done = viewport({ left: -20, top: -10, width: 500, height: 400 });
    try { expect(viewRect()).toEqual({ left: 0, top: 0, right: 480, bottom: 390 }); } finally { done(); }
  });
});

describe('reduce motion scope', () => {
  it('the nearest [data-sg-reduce-motion] decides; without one, the system setting', () => {
    document.body.innerHTML = '<div data-sg-reduce-motion="true"><span id="a"></span><div data-sg-reduce-motion="false"><span id="b"></span></div></div>';
    expect(prefersReducedMotion(document.getElementById('a'))).toBe(true);
    expect(prefersReducedMotion(document.getElementById('b'))).toBe(false);
  });
});

describe('overflow strip reveal', () => {
  const setup = async (dir: 'ltr' | 'rtl', scrollLeft: number, left: number) => {
    const { createOverflowStrip } = await import('../src/overflow');
    const strip = document.createElement('div'); strip.style.direction = dir;
    const item = document.createElement('button'); strip.append(item); document.body.append(strip);
    Object.defineProperty(strip, 'scrollWidth', { value: 800 }); Object.defineProperty(strip, 'clientWidth', { value: 300 });
    Object.defineProperty(strip, 'scrollLeft', { value: scrollLeft, writable: true });
    /* measured as laid out: the strip at x 100 on the page, the item `left` px into its scrolled content. Its
       offsetLeft is from another box (a positioned wrapper) and must not be read */
    strip.getBoundingClientRect = () => new DOMRect(100, 0, 300, 40);
    item.getBoundingClientRect = () => new DOMRect(100 + left - scrollLeft, 0, 60, 40);
    Object.defineProperty(item, 'offsetLeft', { value: 9999 });
    const to = vi.fn(); strip.scrollTo = to as unknown as typeof strip.scrollTo;
    return { s: createOverflowStrip(strip, () => [item]), item, to, strip };
  };
  it('left to right, scrolls an item past the end into view', async () => {
    const { s, item, to, strip } = await setup('ltr', 0, 400);
    s.reveal(item, false);
    expect(to).toHaveBeenCalledWith({ left: 400 + 60 + 32 - 300, behavior: 'auto' });
    s.destroy(); strip.remove();
  });
  it('right to left, scrolls to negative positions (the start is at 0, the end at -(scrollWidth - width))', async () => {
    /* the view at the start: x 0–300; the item lies past the end, on the left, at -400 */
    const { s, item, to, strip } = await setup('rtl', 0, -400);
    s.reveal(item, false);
    expect(to).toHaveBeenCalledWith({ left: -400 - 32, behavior: 'auto' });
    s.destroy(); strip.remove();
  });
  it('under a scaled ancestor, measures in layout px (the rects are on screen)', async () => {
    const { s, item, to, strip } = await setup('ltr', 0, 400);
    /* scale(.5): the 300 px strip is 150 px on screen, and the item at content x 400 is at 200 on screen, 30 wide;
       read as screen px it would look in view */
    Object.defineProperty(strip, 'offsetWidth', { value: 300 });
    strip.getBoundingClientRect = () => new DOMRect(100, 0, 150, 20);
    item.getBoundingClientRect = () => new DOMRect(100 + 200, 0, 30, 20);
    s.reveal(item, false);
    expect(to).toHaveBeenCalledWith({ left: 400 + 60 + 32 - 300, behavior: 'auto' });
    s.destroy(); strip.remove();
  });
  it('right to left, an item near the far end stops at the end, not at 0', async () => {
    const { s, item, to, strip } = await setup('rtl', -100, -500);
    s.reveal(item, false);
    expect(to).toHaveBeenCalledWith({ left: -500, behavior: 'auto' });
    s.destroy(); strip.remove();
  });
});

describe('overflow strip wheel latching', () => {
  it('a later gesture from the page that reaches the strip mid-way stays the page’s (no owner left over)', async () => {
    const { createOverflowStrip } = await import('../src/overflow');
    const strip = document.createElement('div');
    const item = document.createElement('button'); strip.append(item); document.body.append(strip);
    Object.defineProperty(strip, 'scrollWidth', { value: 800 }); Object.defineProperty(strip, 'clientWidth', { value: 300 });
    const s = createOverflowStrip(strip, () => [item]);
    const wheel = (target: EventTarget, t: number) => {
      const e = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
      Object.defineProperty(e, 'timeStamp', { value: t });
      target.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(wheel(strip, 10_000)).toBe(true);            /* a gesture that starts on the strip: the strip's */
    expect(wheel(document.body, 11_000)).toBe(false);   /* a pause, then a gesture on the page … */
    expect(wheel(strip, 11_050)).toBe(false);           /* … reaching the strip mid-way stays the page's */
    expect(wheel(strip, 12_000)).toBe(true);            /* a pause, a fresh turn on the strip: the strip's again */
    s.destroy(); strip.remove();
  });
});

describe('drag', () => {
  /* taken down mid-gesture (a component hidden by Suspense, or set up again): the pointer is let go, and nothing that
     comes after reaches the handlers, `end` included: the caller decides what a cut-short drag leaves */
  it('a disposer called mid-gesture releases the capture and ends nothing', () => {
    const el = document.createElement('div'); document.body.append(el);
    let held: number | null = null;
    el.setPointerCapture = vi.fn((id: number) => { held = id; });
    el.releasePointerCapture = vi.fn(() => { held = null; });
    el.hasPointerCapture = vi.fn((id: number) => held === id);
    const ev = (type: string, x: number, target: EventTarget) => { const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 0 }); Object.defineProperty(e, 'pointerId', { value: 7 }); target.dispatchEvent(e); };
    const move = vi.fn(), end = vi.fn();
    const off = drag(el, { move, end });
    ev('pointerdown', 0, el); ev('pointermove', 20, window);
    expect(held).toBe(7);
    expect(move).toHaveBeenCalledTimes(1);
    off();
    expect(el.releasePointerCapture).toHaveBeenCalledWith(7);
    expect(held).toBeNull();
    ev('pointermove', 40, window); ev('lostpointercapture', 40, el); ev('pointerup', 40, window);
    expect(move).toHaveBeenCalledTimes(1);
    expect(end).not.toHaveBeenCalled();
    el.remove();
  });
  /* the browser's own drag of selected text, a link or an image takes the pointer, with no release and no cancel */
  it('a native drag does not begin while a gesture is on, but goes ahead from what the app made draggable', () => {
    const el = document.createElement('div');
    el.innerHTML = 'words <a href="#x">link</a><b draggable="true">card</b>';
    document.body.append(el);
    const move = vi.fn(), end = vi.fn(), off = drag(el, { move, end, threshold: 4 });
    const at = (type: string, y: number, pointerType = 'mouse') => new PointerEvent(type, { pointerId: 5, clientX: 0, clientY: y, button: 0, pointerType, bubbles: true });
    const native = (from: Node) => { const e = new Event('dragstart', { bubbles: true, cancelable: true }); from.dispatchEvent(e); return e.defaultPrevented; };
    expect(native(el.querySelector('a')!)).toBe(false);   /* no gesture: the page's business */
    el.dispatchEvent(at('pointerdown', 0));
    expect(native(el.firstChild!)).toBe(true);            /* a selection's drag starts from the text itself */
    dispatchEvent(at('pointermove', 20));
    expect(native(el.querySelector('a')!)).toBe(true);
    expect(native(document.body.appendChild(document.createElement('a')))).toBe(false);   /* elsewhere on the page */
    expect(end).not.toHaveBeenCalled();
    expect(native(el.querySelector('b')!)).toBe(false);   /* the app's own: the gesture gives way */
    expect(end).toHaveBeenCalledTimes(1);
    expect(end.mock.calls[0][1]).toBe(true);
    el.dispatchEvent(at('pointerdown', 0, 'touch'));      /* a finger at rest: the long press lifts the link */
    expect(native(el.querySelector('a')!)).toBe(false);
    dispatchEvent(at('pointermove', 40, 'touch'));
    expect(move).toHaveBeenCalledTimes(1);                /* let go: the old pointer moves nothing … */
    el.dispatchEvent(at('pointerdown', 0));
    dispatchEvent(at('pointermove', 20));
    expect(move).toHaveBeenCalledTimes(2);                /* … and a new press is taken */
    const host = document.createElement('div'), inner = document.createElement('b');
    inner.setAttribute('draggable', 'true');
    inner.addEventListener('dragstart', (e) => e.stopPropagation());
    host.attachShadow({ mode: 'open' }).append(inner); el.append(host);
    const e = new Event('dragstart', { bubbles: true, cancelable: true, composed: true });
    inner.dispatchEvent(e);                               /* kept to itself, in a shadow root: still the app's */
    expect(e.defaultPrevented).toBe(false);
    expect(end).toHaveBeenCalledTimes(2);
    off(); el.remove();
  });
  /* cancelled from outside (its element hidden mid-drag): ended as cancelled, the pointer let go, a later release ignored */
  it('cancel() ends a gesture in progress as cancelled', () => {
    const el = document.createElement('div'); document.body.append(el);
    let held: number | null = null;
    el.setPointerCapture = vi.fn((id: number) => { held = id; });
    el.releasePointerCapture = vi.fn(() => { held = null; });
    el.hasPointerCapture = vi.fn((id: number) => held === id);
    const ev = (type: string, x: number, target: EventTarget) => { const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 0 }); Object.defineProperty(e, 'pointerId', { value: 7 }); target.dispatchEvent(e); };
    const end = vi.fn();
    const off = drag(el, { end });
    off.cancel();   /* nothing in progress: nothing happens */
    expect(end).not.toHaveBeenCalled();
    ev('pointerdown', 0, el); ev('pointermove', 20, window);
    off.cancel();
    expect(end).toHaveBeenCalledTimes(1);
    expect(end.mock.calls[0][1]).toBe(true);
    expect(held).toBeNull();
    ev('pointerup', 40, window);
    expect(end).toHaveBeenCalledTimes(1);
    off(); el.remove();
  });
});
