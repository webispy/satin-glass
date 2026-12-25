import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Suspense, useState } from 'react';
import { flushSync } from 'react-dom';
import { MediaViewer, ThemeProvider, createTheme, type MediaViewerProps } from '../src';

/* MediaViewer's gestures on the stage (#603). jsdom lays nothing out: the stage is given a size, frames are stepped by
   hand, and every pointer event carries its own time, so a release is a fling or not by what the test says */
const frames: FrameRequestCallback[] = [];
let now = 0;
const step = (n = 1) => { for (let i = 0; i < n; i++) { now += 16; for (const cb of frames.splice(0)) cb(now); } };
const settle = () => act(() => { for (let i = 0; i < 300 && frames.length; i++) step(); });
const size = { w: 1000, h: 700 };
const resizes: (() => void)[] = [];
let restore = () => {};
const mock = () => {
  now = 1000; size.w = 1000; size.h = 700; resizes.length = 0;
  const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-media__stage') ? size.w : 0; });
  const ch = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-media__stage') ? size.h : 0; });
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  vi.stubGlobal('ResizeObserver', class { constructor(cb: () => void) { resizes.push(cb); } observe() {} unobserve() {} disconnect() {} });
  restore = () => { raf.mockRestore(); caf.mockRestore(); cw.mockRestore(); ch.mockRestore(); vi.unstubAllGlobals(); frames.length = 0; };
};
afterEach(() => restore());

/* a pointer event at a time of the test's choosing (ms after the one before, 16 unless given) */
const point = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', x: number, y: number, o: { after?: number; id?: number; pointerType?: string } = {}) => {
  now += o.after ?? 16;
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX: x, clientY: y });
  Object.defineProperties(e, { timeStamp: { value: now }, pointerId: { value: o.id ?? 1 }, pointerType: { value: o.pointerType ?? 'touch' } });
  act(() => { (type === 'pointerdown' ? stage() : window).dispatchEvent(e); });
};
/* a press let go where it began, soon enough to be a tap */
const tap = (x: number, y: number, after = 100) => { point('pointerdown', x, y, { after }); point('pointerup', x, y, { after: 40 }); };

const stage = () => document.querySelector<HTMLElement>('.sg-media__stage')!;
const track = () => document.querySelector<HTMLElement>('.sg-media__track')!;
const dialog = () => screen.getByRole('dialog');
const layerOf = (i: number) => document.querySelector<HTMLElement>(`[data-sg-slide="${i}"] .sg-media__dismiss`)!;
const frameOf = (i: number) => document.querySelector<HTMLElement>(`[data-sg-slide="${i}"] .sg-media__frame`)!;
const backdrop = () => document.querySelector<HTMLElement>('.sg-media__backdrop')!;
const count = () => document.querySelector('.sg-media__count')!.textContent;
const tx = () => Number(/translateX\(([-\d.]+)px\)/.exec(track().style.transform)?.[1] ?? NaN);
/* an image's own size arrives: the viewer reads it and renders again */
const load = (alt: string, w: number, h: number) => {
  const img = screen.getByAltText(alt);
  Object.defineProperty(img, 'naturalWidth', { value: w, configurable: true }); Object.defineProperty(img, 'naturalHeight', { value: h, configurable: true });
  fireEvent.load(img);
};
const resize = (w: number, h: number) => act(() => { size.w = w; size.h = h; resizes.forEach((cb) => cb()); });

const sized = [1, 2, 3].map((k) => ({ alt: `photo ${k}`, width: 800, height: 600, render: () => <div /> }));
const unsized = [1, 2, 3].map((k) => ({ src: `${k}.jpg`, alt: `photo ${k}` }));
const show = async (props: Partial<MediaViewerProps> = {}) => {
  mock();
  const ui = (more: Partial<MediaViewerProps> = {}) => <ThemeProvider theme={createTheme({ reduceMotion: false })}>
    <MediaViewer open onClose={() => {}} items={sized} aria-label="photos" {...props} {...more} /></ThemeProvider>;
  const r = render(ui());
  await act(async () => {}); await settle();
  return { ...r, again: (more: Partial<MediaViewerProps>) => r.rerender(ui(more)) };
};

describe('MediaViewer: a gesture outlives a render under it (#603, R-030)', () => {
  it('a page swipe goes on, and pages when let go, after a neighbour\'s image loads under the finger', async () => {
    await show({ items: unsized });
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300); point('pointermove', 400, 300);
    expect(tx()).toBe(-200);
    load('photo 2', 1200, 400);
    point('pointermove', 300, 300);
    expect(tx()).toBe(-300);   /* still under the finger */
    point('pointerup', 300, 300, { after: 200 });   /* past 22% of the stage, no fling */
    await settle();
    expect(count()).toBe('2 / 3');
    expect(tx()).toBe(-1024);
  });
  it('a swipe down too short to close goes back to rest after an image loads under the finger', async () => {
    const onClose = vi.fn();
    await show({ items: unsized, onClose });
    point('pointerdown', 500, 200);
    point('pointermove', 500, 220); point('pointermove', 500, 260);
    expect(layerOf(0).style.transform).toContain('translate(0px, 60px)');
    expect(dialog().getAttribute('data-chrome')).toBe('hidden');
    load('photo 2', 1200, 400);
    point('pointermove', 500, 280);
    expect(layerOf(0).style.transform).toContain('translate(0px, 80px)');
    point('pointerup', 500, 280, { after: 200 });
    await settle();
    expect(onClose).not.toHaveBeenCalled();
    expect(layerOf(0).style.transform).toBe('');
    expect(backdrop().style.opacity).toBe('');
    expect(dialog().getAttribute('data-chrome')).toBe('shown');
  });
  it('a swipe down far enough still closes after an image loads under the finger', async () => {
    const onClose = vi.fn();
    await show({ items: unsized, onClose });
    point('pointerdown', 500, 200);
    point('pointermove', 500, 220); point('pointermove', 500, 260);
    load('photo 2', 1200, 400);
    point('pointermove', 500, 400);
    point('pointerup', 500, 400, { after: 200 });
    expect(onClose).toHaveBeenCalledWith('swipe');
  });
  it('a page swipe keeps its place under the finger through a resize, and pages by the new width', async () => {
    await show({ defaultIndex: 1 });
    expect(tx()).toBe(-1024);
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300); point('pointermove', 500, 300);
    expect(tx()).toBe(-1124);
    resize(800, 600);
    expect(tx()).toBe(-924);   /* the second slide's place at the new width, and the 100 px dragged */
    point('pointermove', 400, 300);
    expect(tx()).toBe(-1024);
    point('pointerup', 400, 300, { after: 200 });   /* 200 px: past 22% of 800 */
    await settle();
    expect(count()).toBe('3 / 3');
    expect(tx()).toBe(-1648);
  });
  it('a swipe that caught the track on its way keeps its place between the two items through a resize', async () => {
    await show();
    act(() => { fireEvent.keyDown(dialog(), { key: 'ArrowRight' }); });
    act(() => step(4));   /* on its way to the second item */
    const caught = tx();
    expect(caught).toBeLessThan(0); expect(caught).toBeGreaterThan(-1024);
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300);
    expect(tx()).toBeCloseTo(caught - 20, 2);
    resize(390, 700);   /* a pitch of 414 */
    expect(tx()).toBeCloseTo(caught * 414 / 1024 - 20, 2);   /* as far between the two as it was, and the 20 px dragged */
    point('pointermove', 570, 300);
    expect(tx()).toBeCloseTo(caught * 414 / 1024 - 30, 2);
    point('pointerup', 570, 300, { after: 200 });
    await settle();
    expect(count()).toBe('2 / 3');
    expect(tx()).toBe(-414);
  });
  it('the count changes under a held finger: the last item\'s resistance is there at once', async () => {
    const { again } = await show({ defaultIndex: 1 });
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300); point('pointermove', 400, 300);
    expect(tx()).toBe(-1224);
    again({ items: sized.slice(0, 2) });   /* the item shown is the last now */
    await act(async () => {});
    expect(tx()).toBe(-1024 - 200 * 0.35);
  });
  /* where the photo is drawn, and its scale */
  const drawn = () => { const m = /translate\(([-\d.]+)px(?:, ([-\d.]+)px)?\) scale\(([\d.]+)\)/.exec(frameOf(0).style.transform); return m ? [Number(m[1]), Number(m[2] ?? 0), Number(m[3])] : [0, 0, 1]; };
  const keys = (k: string, n: number) => { for (let i = 0; i < n; i++) act(() => { fireEvent.keyDown(dialog(), { key: k }); step(3); }); };
  it('a pan under way as the stage changes ends inside the new bounds (#603 R-155)', async () => {
    await show();
    keys('+', 1); await settle();
    keys('ArrowLeft', 8);
    resize(500, 350);
    await settle();
    const [x, , s] = drawn();
    expect(x).toBeCloseTo((466.667 * s - 500) / 2, 1);   /* its edge on the stage's */
  });
  it('a panned photo whose own size arrives is held to its new bounds', async () => {
    await show({ items: unsized });
    keys('+', 1); await settle();
    keys('ArrowUp', 8); await settle();
    expect(drawn()[1]).toBeGreaterThan(100);
    load('photo 1', 1000, 300);   /* zoomed, still no taller than the stage: nowhere to pan up or down */
    await settle();
    expect(drawn()[1]).toBeCloseTo(0, 2);
  });
  it('a zoomed photo dragged through a resize is held to the new stage', async () => {
    await show();
    act(() => { fireEvent.keyDown(dialog(), { key: '+' }); });
    await settle();
    const x = () => Number(/translate\(([-\d.]+)px/.exec(frameOf(0).style.transform)?.[1] ?? NaN);
    point('pointerdown', 300, 300);
    point('pointermove', 500, 300);
    resize(500, 350);   /* the photo fits at 466.67 wide: at 1.6, 123.33 to either side */
    point('pointermove', 700, 300);
    expect(x()).toBeCloseTo(123.333 + Math.sqrt(400 - 123.333) * 4, 2);   /* past the new end, held back from it */
    point('pointerup', 700, 300, { after: 200 });
    await settle();
    expect(x()).toBeCloseTo(123.333, 2);
  });
  it('a swipe down goes on through a resize and closes when let go', async () => {
    const onClose = vi.fn();
    await show({ onClose });
    point('pointerdown', 500, 200);
    point('pointermove', 500, 220); point('pointermove', 500, 260);
    resize(800, 600);
    point('pointermove', 500, 400);
    expect(layerOf(0).style.transform).toContain('translate(0px, 200px)');
    point('pointerup', 500, 400, { after: 200 });
    expect(onClose).toHaveBeenCalledWith('swipe');
  });
  it('two taps zoom though an image loads between them', async () => {
    await show({ items: unsized });
    tap(500, 350);
    load('photo 2', 1200, 400);
    tap(500, 350);
    await settle();
    expect(dialog().hasAttribute('data-zoomed')).toBe(true);
    expect(frameOf(0).style.transform).toContain('scale(2.5)');
  });
  /* a gesture belongs to the item it began on: another item shown under it lets it go, with no release */
  it('the items shrink under a page swipe and the index with them: the swipe is let go, and the track goes to the item shown', async () => {
    const onIndexChange = vi.fn();
    const { again } = await show({ defaultIndex: 2, onIndexChange });
    expect(tx()).toBe(-2048);
    point('pointerdown', 400, 300);
    point('pointermove', 420, 300); point('pointermove', 800, 300);   /* far enough to page back when let go */
    expect(tx()).toBe(-1648);
    again({ items: sized.slice(0, 2) });   /* the second is shown now */
    await act(async () => {});
    point('pointermove', 810, 300);   /* the finger moves on: nothing follows it */
    await settle();
    expect(tx()).toBe(-1024);
    point('pointerup', 810, 300, { after: 200 });
    await settle();
    expect(count()).toBe('2 / 2');
    expect(tx()).toBe(-1024);
    expect(onIndexChange).not.toHaveBeenCalled();
  });
  it('caught on its way from an item that is then taken away, with the index: the stage is not left empty under the finger', async () => {
    const { again } = await show();
    act(() => { fireEvent.keyDown(dialog(), { key: 'ArrowRight' }); });
    act(() => step(4));   /* on its way from the first item to the second */
    point('pointerdown', 300, 300);
    point('pointermove', 320, 300); point('pointermove', 600, 300);
    again({ items: sized.slice(0, 1) });   /* only the first is left, and shown */
    await act(async () => {});
    await settle();
    expect(tx()).toBe(0);
    point('pointermove', 610, 300);
    expect(tx()).toBe(0);
  });
  it('caught on its way from a neighbour that is then taken away, the index as it was: the track is on its item, under the finger', async () => {
    const { again } = await show({ defaultIndex: 1 });
    act(() => { fireEvent.keyDown(dialog(), { key: 'ArrowLeft' }); });
    act(() => step(4));   /* on its way from the second item to the first */
    const caught = tx();
    expect(caught).toBeLessThan(0); expect(caught).toBeGreaterThan(-1024);
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300);
    expect(tx()).toBeCloseTo(caught - 20, 2);
    again({ items: sized.slice(0, 1) });   /* the first, which is shown, is the only one now */
    await act(async () => {});
    expect(tx()).toBeCloseTo(-20 * 0.35, 2);   /* on its item, with an end's resistance to the 20 px dragged */
    point('pointerup', 580, 300, { after: 200 });
    await settle();
    expect(tx()).toBe(0);
  });
  it('the index jumps by two under a held page swipe: the new item is shown in place, and the finger holds nothing', async () => {
    const { again } = await show({ index: 0 });
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300); point('pointermove', 500, 300);
    expect(tx()).toBe(-100);
    again({ index: 2 });
    await act(async () => {});
    expect(tx()).toBe(-2048);
    act(() => step(3));
    point('pointermove', 400, 300);
    expect(tx()).toBe(-2048);
    point('pointerup', 400, 300, { after: 200 });
    await settle();
    expect(count()).toBe('3 / 3');
  });
  it('a zoomed photo taken away under a pan: the one that comes is shown at 1, and the finger does not move it', async () => {
    const { again } = await show({ defaultIndex: 2 });
    tap(500, 350); tap(500, 350); await settle();
    expect(frameOf(2).style.transform).toContain('scale(2.5)');
    point('pointerdown', 500, 350, { after: 500 });
    point('pointermove', 460, 350);
    again({ items: sized.slice(0, 2) });   /* the second is shown now */
    await act(async () => {});
    expect(frameOf(1).style.transform).toBe('');
    point('pointermove', 420, 350);
    expect(frameOf(1).style.transform).toBe('');
    point('pointerup', 420, 350, { after: 200 });
    await settle();
    expect(frameOf(1).style.transform).toBe('');
    expect(dialog().hasAttribute('data-zoomed')).toBe(false);
  });
  it('the item shown is taken away and the next has its index: a pan is let go, and the photo that comes is shown at 1', async () => {
    const { again } = await show({ defaultIndex: 1 });
    tap(500, 350); tap(500, 350); await settle();
    expect(frameOf(1).style.transform).toContain('scale(2.5)');
    point('pointerdown', 500, 350, { after: 500 });
    point('pointermove', 460, 350);
    again({ items: [sized[0], sized[2]] });   /* the third is shown now, in the second's place */
    await act(async () => {});
    expect(count()).toBe('2 / 2');
    expect(frameOf(1).style.transform).toBe('');
    point('pointermove', 420, 350);
    point('pointerup', 420, 350, { after: 200 });
    await settle();
    expect(frameOf(1).style.transform).toBe('');
    expect(dialog().hasAttribute('data-zoomed')).toBe(false);
  });
  it('so it is with no finger down: a zoomed photo taken away does not leave its zoom to the next', async () => {
    const { again } = await show({ defaultIndex: 1 });
    tap(500, 350); tap(500, 350); await settle();
    again({ items: [sized[0], sized[2]] });
    await act(async () => {}); await settle();
    expect(frameOf(1).style.transform).toBe('');
    expect(dialog().hasAttribute('data-zoomed')).toBe(false);
  });
  it('a swipe down on a photo that is taken away closes nothing, though the next has its index', async () => {
    const onClose = vi.fn();
    const { again } = await show({ defaultIndex: 1, onClose });
    point('pointerdown', 500, 100);
    point('pointermove', 500, 120); point('pointermove', 500, 300);
    again({ items: [sized[0], sized[2]] });
    await act(async () => {});
    expect(layerOf(1).style.transform).toBe('');
    expect(dialog().getAttribute('data-chrome')).toBe('shown');
    point('pointerup', 500, 300, { after: 200 });
    await act(async () => {});
    expect(onClose).not.toHaveBeenCalled();
  });
  it('the same items given again as new objects are the same items: a zoomed pan goes on', async () => {
    const { again } = await show();
    tap(500, 350); tap(500, 350); await settle();
    point('pointerdown', 500, 350, { after: 500 });
    point('pointermove', 460, 350);
    const before = frameOf(0).style.transform;
    again({ items: sized.map((it) => ({ ...it })) });
    await act(async () => {});
    expect(frameOf(0).style.transform).toBe(before);
    point('pointermove', 440, 350);
    expect(frameOf(0).style.transform).not.toBe(before);
    expect(frameOf(0).style.transform).toContain('scale(2.5)');
  });
  it('a track caught past its first item, on its way back, is caught where it is', async () => {
    await show();
    point('pointerdown', 300, 300);
    point('pointermove', 320, 300); point('pointermove', 600, 300);
    expect(tx()).toBeCloseTo(300 * 0.35, 2);
    point('pointerup', 600, 300, { after: 200 });
    act(() => step(2));   /* on its way back */
    const caught = tx();
    expect(caught).toBeGreaterThan(20);
    point('pointerdown', 600, 300);
    point('pointermove', 590, 300);   /* 10 px towards the second item: no resistance that way */
    expect(tx()).toBeCloseTo(caught - 10, 2);
  });
  it('closed with the index changed in the same update: the item is in its place at once, for its way back', async () => {
    const { again } = await show({ index: 0 });
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300); point('pointermove', 500, 300);
    expect(tx()).toBe(-100);
    again({ open: false, index: 1 });
    expect(tx()).toBe(-1024);
  });
  it('a swipe to the last item is declined once the items shrink under the finger', async () => {
    const { again } = await show({ defaultIndex: 1 });
    point('pointerdown', 600, 300);
    point('pointermove', 580, 300); point('pointermove', 300, 300);
    again({ items: sized.slice(0, 2) });
    await act(async () => {});
    point('pointermove', 290, 300);
    point('pointerup', 290, 300, { after: 200 });
    await settle();
    expect(count()).toBe('2 / 2');
    expect(tx()).toBe(-1024);
  });
});

describe('MediaViewer: a swipe down that asks to close (#603, R-032)', () => {
  /* what the viewer animates, by element: [first keyframe, last keyframe] */
  const animated = () => {
    const calls: { el: Element; from: Keyframe; to: Keyframe }[] = [];
    const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, frames) {
      const k = frames as Keyframe[]; calls.push({ el: this, from: k[0], to: k[k.length - 1] });
      return { finished: Promise.resolve(), cancel() {}, finish() {}, onfinish: null } as unknown as Animation;
    });
    return { calls, of: (el: Element) => calls.filter((c) => c.el === el), end: () => spy.mockRestore() };
  };
  const swipeDown = (by: number) => {
    point('pointerdown', 500, 100);
    point('pointermove', 500, 120); point('pointermove', 500, 100 + by);
    point('pointerup', 500, 100 + by, { after: 200 });
  };
  it('kept open by the app: the photo, the backdrop and the bars go back to rest', async () => {
    const onClose = vi.fn();
    await show({ onClose });
    const a = animated();
    try {
      point('pointerdown', 500, 100);
      point('pointermove', 500, 120); point('pointermove', 500, 300);
      const dragged = layerOf(0).style.transform;
      expect(dragged).toContain('translate(0px, 200px)');
      expect(Number(backdrop().style.opacity)).toBeCloseTo(1 - 200 / 385, 5);
      expect(dialog().getAttribute('data-chrome')).toBe('hidden');
      point('pointerup', 500, 300, { after: 200 });
      await act(async () => {});
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledWith('swipe');
      expect(layerOf(0).style.transform).toBe('');
      expect(backdrop().style.opacity).toBe('');
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
      /* from where it was let go, as after a swipe too short to close */
      expect(a.of(layerOf(0)).map((c) => [c.from.transform, c.to.transform])).toEqual([[dragged, 'none']]);
      expect(a.of(backdrop()).map((c) => [Number(c.from.opacity).toFixed(3), c.to.opacity])).toEqual([[(1 - 200 / 385).toFixed(3), 1]]);
    } finally { a.end(); }
  });
  it('kept open after a swipe that took the backdrop away: it comes back from nothing, not at once', async () => {
    await show();
    const a = animated();
    try {
      swipeDown(500);   /* past 55% of the stage's height */
      await act(async () => {});
      expect(backdrop().style.opacity).toBe('');
      expect(a.of(backdrop()).map((c) => [c.from.opacity, c.to.opacity])).toEqual([[0, 1]]);
    } finally { a.end(); }
  });
  it('kept open, it can be swiped away again', async () => {
    const onClose = vi.fn();
    await show({ onClose });
    swipeDown(200);
    await act(async () => {});
    swipeDown(200);
    await act(async () => {});
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(layerOf(0).style.transform).toBe('');
  });
  it('closed by the app: the photo stays where it was let go, for its way back to start from', async () => {
    mock();
    const onClose = vi.fn();
    const ui = (open: boolean) => <ThemeProvider theme={createTheme({ reduceMotion: false })}>
      <MediaViewer open={open} onClose={onClose} items={sized} aria-label="photos" /></ThemeProvider>;
    const { rerender } = render(ui(true));
    await act(async () => {}); await settle();
    onClose.mockImplementation(() => rerender(ui(false)));
    /* the exit held, so the viewer is still there to read */
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise<void>(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
    try {
      swipeDown(200);
      await act(async () => {});
      expect(onClose).toHaveBeenCalledWith('swipe');
      expect(layerOf(0).style.transform).toContain('translate(0px, 200px)');
      expect(dialog().getAttribute('data-chrome')).toBe('hidden');
      /* no way back to rest was begun under the exit */
      expect(anim.mock.calls.some(([k]) => (k as Keyframe[])[1]?.transform === 'none')).toBe(false);
    } finally { anim.mockRestore(); }
  });
  it('kept open on another item: the photo that was pulled goes back, not the one shown now', async () => {
    mock();
    function T() {
      const [i, setI] = useState(0);
      return <ThemeProvider theme={createTheme({ reduceMotion: false })}>
        <MediaViewer open onClose={() => setI(1)} items={sized} index={i} onIndexChange={setI} aria-label="photos" /></ThemeProvider>;
    }
    render(<T />);
    await act(async () => {}); await settle();
    const a = animated();
    try {
      point('pointerdown', 500, 100);
      point('pointermove', 500, 120); point('pointermove', 500, 300);
      const first = layerOf(0), dragged = first.style.transform;
      point('pointerup', 500, 300, { after: 200 });
      await act(async () => {});
      expect(count()).toBe('2 / 3');
      expect(first.isConnected).toBe(true);   /* beside the one shown */
      expect(first.style.transform).toBe('');
      expect(a.of(first).map((c) => [c.from.transform, c.to.transform])).toEqual([[dragged, 'none']]);
      expect(a.of(layerOf(1))).toEqual([]);
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
    } finally { a.end(); }
  });
  it('the item changes under a swipe down: the photo pulled so far is let go, the one shown stays at rest, and nothing closes', async () => {
    const onClose = vi.fn();
    const { again } = await show({ index: 0, onClose });
    point('pointerdown', 500, 100);
    point('pointermove', 500, 120); point('pointermove', 500, 160);
    const first = layerOf(0);
    expect(first.style.transform).toContain('translate(0px, 60px)');
    expect(dialog().getAttribute('data-chrome')).toBe('hidden');
    again({ index: 1 });
    await act(async () => {});
    expect(first.style.transform).toBe('');
    expect(backdrop().style.opacity).toBe('');
    expect(dialog().getAttribute('data-chrome')).toBe('shown');
    point('pointermove', 500, 400);   /* far enough to close, had the swipe gone on */
    expect(layerOf(1).style.transform).toBe('');
    point('pointerup', 500, 400, { after: 200 });
    await act(async () => {});
    expect(layerOf(1).style.transform).toBe('');
    expect(onClose).not.toHaveBeenCalled();
  });
  it('a swipe down begun while the track still settles, and declined: the track ends on its item', async () => {
    const onClose = vi.fn();
    await show({ onClose });
    act(() => { fireEvent.keyDown(dialog(), { key: 'ArrowRight' }); });
    act(() => step(3));   /* on its way to the second item */
    expect(tx()).toBeGreaterThan(-1024);
    swipeDown(300);   /* far enough to ask; the app keeps the viewer open */
    expect(onClose.mock.calls).toEqual([['swipe']]);
    await act(async () => {});
    await settle();
    expect(tx()).toBe(-1024);
    expect(count()).toBe('2 / 3');
  });
  it('a tap just before a swipe down that is declined: the bars put back stay', async () => {
    const onClose = vi.fn();
    await show({ onClose });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      tap(500, 350);
      point('pointerdown', 500, 100, { after: 60 });
      point('pointermove', 500, 120); point('pointermove', 500, 400);
      point('pointerup', 500, 400, { after: 40 });
      expect(onClose.mock.calls).toEqual([['swipe']]);
      await act(async () => {});
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
      act(() => { vi.advanceTimersByTime(1000); });
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
    } finally { vi.useRealTimers(); }
  });
  it('closed by the app after a commit of its own on the way: no way back to rest is begun in between', async () => {
    mock();
    const seen: string[] = [];
    function T() {
      const [open, setOpen] = useState(true), [why, setWhy] = useState('');
      return <ThemeProvider theme={createTheme({ reduceMotion: false })}><output>{why}</output>
        <MediaViewer open={open} onClose={(r) => { flushSync(() => setWhy(r)); seen.push(layerOf(0).style.transform); setOpen(false); }} items={sized} aria-label="photos" /></ThemeProvider>;
    }
    render(<T />);
    await act(async () => {}); await settle();
    const anim = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise<void>(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
    try {
      swipeDown(200);
      await act(async () => {});
      expect(screen.getByRole('status').textContent).toBe('swipe');
      expect(seen).toHaveLength(1);
      expect(seen[0]).toContain('translate(0px, 200px)');   /* still where it was let go, after that commit */
      expect(layerOf(0).style.transform).toContain('translate(0px, 200px)');
      expect(anim.mock.calls.some(([k]) => (k as Keyframe[])[1]?.transform === 'none')).toBe(false);
    } finally { anim.mockRestore(); }
  });
  it('a swipe too short to close still goes back the same way', async () => {
    const onClose = vi.fn();
    await show({ onClose });
    const a = animated();
    try {
      point('pointerdown', 500, 100);
      point('pointermove', 500, 120); point('pointermove', 500, 180);
      const dragged = layerOf(0).style.transform;
      point('pointerup', 500, 180, { after: 200 });
      await act(async () => {});
      expect(onClose).not.toHaveBeenCalled();
      expect(a.of(layerOf(0)).map((c) => [c.from.transform, c.to.transform])).toEqual([[dragged, 'none']]);
      expect(a.of(backdrop()).map((c) => [Number(c.from.opacity).toFixed(3), c.to.opacity])).toEqual([[(1 - 80 / 385).toFixed(3), 1]]);
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
    } finally { a.end(); }
  });
  it('a second finger on a photo being swiped down: the photo is not leaving, and the bars come back', async () => {
    await show();
    point('pointerdown', 500, 100);
    point('pointermove', 500, 120); point('pointermove', 500, 200);
    expect(dialog().getAttribute('data-chrome')).toBe('hidden');
    point('pointerdown', 600, 200, { id: 2 });
    expect(dialog().getAttribute('data-chrome')).toBe('shown');
    expect(layerOf(0).style.transform).toBe('');
    point('pointerup', 600, 200, { id: 2 }); point('pointerup', 500, 200);
    await settle();
  });
});

describe('MediaViewer: two taps on a zoomed photo (#603, R-033)', () => {
  const zoomed = () => dialog().hasAttribute('data-zoomed');
  const zoomIn = async () => { tap(500, 350); tap(500, 350); await settle(); expect(zoomed()).toBe(true); expect(frameOf(0).style.transform).toContain('scale(2.5)'); };
  for (const pointerType of ['touch', 'pen']) it(`${pointerType}: two taps zoom in, and two more zoom back out`, async () => {
    await show();
    const t = (x: number, y: number) => { point('pointerdown', x, y, { after: 100, pointerType }); point('pointerup', x, y, { after: 40, pointerType }); };
    t(500, 350); t(500, 350); await settle();
    expect(frameOf(0).style.transform).toContain('scale(2.5)');
    t(510, 355); t(512, 352); await settle();
    expect(zoomed()).toBe(false);
    expect(frameOf(0).style.transform).toBe('');
    t(500, 350); t(500, 350); await settle();   /* and in again: the taps that zoomed out are not counted twice */
    expect(frameOf(0).style.transform).toContain('scale(2.5)');
  });
  it('a finger that wavers a little under each tap still zooms out', async () => {
    await show();
    await zoomIn();
    for (let i = 0; i < 2; i++) { point('pointerdown', 500, 350, { after: 100 }); point('pointermove', 503, 352); point('pointerup', 503, 352, { after: 30 }); }
    await settle();
    expect(zoomed()).toBe(false);
  });
  it('one tap leaves the photo zoomed and the bars as they are', async () => {
    await show();
    await zoomIn();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      tap(500, 350);
      act(() => { vi.advanceTimersByTime(1000); });
    } finally { vi.useRealTimers(); }
    await settle();
    expect(zoomed()).toBe(true);
    expect(dialog().getAttribute('data-chrome')).toBe('shown');
  });
  it('taps too far apart, in time or in place, do not zoom out', async () => {
    await show();
    await zoomIn();
    tap(500, 350); tap(500, 350, 400); await settle();
    expect(zoomed()).toBe(true);
    tap(300, 350, 1000); tap(360, 350); await settle();
    expect(zoomed()).toBe(true);
  });
  it('a drag is not a tap: a pan then a tap, or a tap then a pan, leaves the photo zoomed', async () => {
    await show();
    await zoomIn();
    const before = frameOf(0).style.transform;
    /* jsdom gives the stage no place, so the taps zoomed about a point far from the centre and the photo is at the
       end of its way left and up: it is panned right */
    point('pointerdown', 500, 350, { after: 1000 }); point('pointermove', 540, 350); point('pointerup', 540, 350, { after: 100 });
    tap(540, 350);
    await settle();
    expect(zoomed()).toBe(true);
    expect(frameOf(0).style.transform).not.toBe(before);   /* panned */
    tap(540, 350, 1000);
    point('pointerdown', 540, 350, { after: 100 }); point('pointermove', 580, 350); point('pointerup', 580, 350, { after: 100 });
    await settle();
    expect(zoomed()).toBe(true);
    /* nor one that went away and came back to where it began */
    tap(580, 350, 1000);
    point('pointerdown', 580, 350, { after: 100 }); point('pointermove', 620, 350); point('pointermove', 580, 350); point('pointerup', 580, 350, { after: 30 });
    await settle();
    expect(zoomed()).toBe(true);
  });
  it('a press let go 20 px from where it began is not a tap, though no move told of it', async () => {
    await show();
    await zoomIn();
    tap(500, 350, 1000);
    point('pointerdown', 500, 350, { after: 100 }); point('pointerup', 520, 350, { after: 40 });
    await settle();
    expect(zoomed()).toBe(true);
  });
  it('a quick drag between two taps parts them', async () => {
    await show();
    await zoomIn();
    tap(500, 350, 1000);
    point('pointerdown', 500, 350, { after: 20 }); point('pointermove', 520, 350); point('pointerup', 520, 350);
    point('pointerdown', 505, 350, { after: 30 }); point('pointerup', 505, 350, { after: 40 });   /* 122 ms after the first tap, 5 px from it */
    await settle();
    expect(zoomed()).toBe(true);
    tap(505, 350);   /* and that last tap is the first of a new pair */
    await settle();
    expect(zoomed()).toBe(false);
  });
  it('the first tap of all is not a second one, however early and wherever', async () => {
    await show();
    act(() => { fireEvent.keyDown(dialog(), { key: '+' }); });
    await settle();
    now = 100;   /* the page's first 300 ms, and a tap at the point no tap is kept at */
    tap(5, 5);
    await settle();
    expect(zoomed()).toBe(true);
  });
  it('a press held is not a tap', async () => {
    await show();
    await zoomIn();
    point('pointerdown', 500, 350, { after: 1000 }); point('pointerup', 500, 350, { after: 400 });
    tap(500, 350);   /* soon after the press was let go: the first tap, not the second */
    await settle();
    expect(zoomed()).toBe(true);
  });
  it('the finger left on the photo after a pinch is not a tap', async () => {
    await show();
    point('pointerdown', 450, 350, { id: 1 }); point('pointerdown', 550, 350, { id: 2 });
    point('pointermove', 400, 350, { id: 1 }); point('pointermove', 600, 350, { id: 2 });
    point('pointerup', 600, 350, { id: 2 }); point('pointerup', 400, 350, { id: 1 });
    expect(zoomed()).toBe(true);
    tap(400, 350);   /* soon after, where that finger was: the first tap, not the second */
    await settle();
    expect(zoomed()).toBe(true);
  });
  it('a mouse zooms out once, by its two presses and its dblclick together', async () => {
    await show();
    const t = (x: number, y: number) => { point('pointerdown', x, y, { after: 100, pointerType: 'mouse' }); point('pointerup', x, y, { after: 40, pointerType: 'mouse' }); };
    t(500, 350); t(500, 350); fireEvent.doubleClick(stage(), { clientX: 500, clientY: 350 }); await settle();
    expect(frameOf(0).style.transform).toContain('scale(2.5)');
    t(500, 350); t(500, 350); fireEvent.doubleClick(stage(), { clientX: 500, clientY: 350 }); await settle();
    expect(zoomed()).toBe(false);
    expect(frameOf(0).style.transform).toBe('');
  });
});

describe('MediaViewer: what parts two taps (#603)', () => {
  const never = new Promise<never>(() => {});
  function Gate({ hold }: { hold: boolean }): null { if (hold) throw never; return null; }
  const held = (hold: boolean) => <ThemeProvider theme={createTheme({ reduceMotion: false })}>
    <Suspense fallback={null}><MediaViewer open onClose={() => {}} items={sized} aria-label="photos" /><Gate hold={hold} /></Suspense></ThemeProvider>;
  const timed = async (run: () => Promise<void>) => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }); try { await run(); } finally { vi.useRealTimers(); } };
  it('hidden by Suspense and shown again: a tap before and one after are not a pair', async () => {
    mock();
    const r = render(held(false));
    await act(async () => {}); await settle();
    tap(500, 350);
    await act(async () => { r.rerender(held(true)); });
    await act(async () => { r.rerender(held(false)); });
    tap(500, 350, 60);
    await settle();
    expect(dialog().hasAttribute('data-zoomed')).toBe(false);
  });
  it('hidden by Suspense and shown again: the turn of the bars a tap had asked for is not owed', async () => {
    mock();
    const r = render(held(false));
    await act(async () => {}); await settle();
    await timed(async () => {
      tap(500, 350);
      await act(async () => { r.rerender(held(true)); });
      await act(async () => { r.rerender(held(false)); });
      act(() => { vi.advanceTimersByTime(1000); });
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
    });
  });
  it('closed and opened again before the exit has ended: a tap before and one after are not a pair', async () => {
    const { again } = await show();
    tap(500, 350);
    /* the exit held, so the viewer stays mounted */
    const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(() => ({ finished: new Promise<void>(() => {}), cancel() {}, finish() {}, onfinish: null }) as unknown as Animation);
    try {
      again({ open: false });
      await act(async () => {});
      again({ open: true });
      await act(async () => {});
      tap(500, 350, 60);
      await settle();
      expect(dialog().hasAttribute('data-zoomed')).toBe(false);
    } finally { spy.mockRestore(); }
  });
  it('two fingers are no tap: the turn of the bars a tap had asked for is dropped', async () => {
    await show();
    await timed(async () => {
      tap(500, 350);
      point('pointerdown', 400, 350, { after: 60 }); point('pointerdown', 600, 350, { id: 2 });
      act(() => { vi.advanceTimersByTime(1000); });
      expect(dialog().getAttribute('data-chrome')).toBe('shown');
      point('pointerup', 600, 350, { id: 2 }); point('pointerup', 400, 350);
    });
  });
});

describe('MediaViewer: the browser\'s own drag of what an item drew', () => {
  const native = (from: Element) => { const e = new Event('dragstart', { bubbles: true, cancelable: true }); act(() => { from.dispatchEvent(e); }); return e.defaultPrevented; };
  const drawn = (draggable?: boolean) => sized.map((it) => ({ ...it, render: () => <img alt={`drawn, ${it.alt}`} src="x.png" draggable={draggable} /> }));
  it('is refused under a swipe, which goes on', async () => {
    await show({ items: drawn() });
    const img = screen.getByAltText('drawn, photo 1');
    expect(native(img)).toBe(false);   /* no finger down: the page's business */
    point('pointerdown', 600, 300, { pointerType: 'mouse' });
    expect(native(img)).toBe(true);
    point('pointermove', 580, 300, { pointerType: 'mouse' }); point('pointermove', 400, 300, { pointerType: 'mouse' });
    expect(tx()).toBe(-200);
    point('pointerup', 400, 300, { pointerType: 'mouse', after: 200 });
    await settle();
  });
  it('goes ahead under a finger that only rests, zoomed in too', async () => {
    await show({ items: drawn() });
    const img = screen.getByAltText('drawn, photo 1');
    point('pointerdown', 500, 350);
    expect(native(img)).toBe(false);
    tap(500, 350); tap(500, 350);   /* a double tap zooms in */
    await settle();
    expect(dialog().hasAttribute('data-zoomed') || !!document.querySelector('[data-zoomed]')).toBe(true);
    point('pointerdown', 500, 350, { after: 1000 });
    expect(native(img)).toBe(false);
    point('pointerdown', 500, 350, { after: 1000 }); point('pointermove', 460, 350);
    expect(native(img)).toBe(true);   /* it pans: refused */
    point('pointerup', 460, 350, { after: 200 });
    await settle();
  });
  it('goes ahead from what the app made draggable: the track goes back, and the pointer moves nothing more', async () => {
    await show({ items: drawn(true) });
    point('pointerdown', 600, 300, { pointerType: 'mouse' });
    point('pointermove', 580, 300, { pointerType: 'mouse' }); point('pointermove', 400, 300, { pointerType: 'mouse' });
    expect(native(screen.getByAltText('drawn, photo 1'))).toBe(false);
    await settle();
    expect(Math.abs(tx())).toBe(0);
    point('pointermove', 200, 300, { pointerType: 'mouse' });
    expect(Math.abs(tx())).toBe(0);
    expect(count()).toBe('1 / 3');
  });
});
