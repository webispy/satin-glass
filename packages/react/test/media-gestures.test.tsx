import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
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
