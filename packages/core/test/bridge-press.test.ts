// @vitest-environment jsdom
/* A press on a segment that is let go outside its track (#602 R-038), and the items changing or gone under a drag
   (R-160, R-039). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBridge, type Bridge } from '../src';

type Init = { id?: number; primary?: boolean; type?: string; x?: number; y?: number };
const pointer = (to: EventTarget, name: string, { id = 1, primary = true, type = 'touch', x = 0, y = 0 }: Init = {}) => {
  const e = new MouseEvent(name, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, isPrimary: { value: primary }, pointerType: { value: type } });
  to.dispatchEvent(e);
  return e;
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('createBridge: the end of a press', () => {
  let bridge: Bridge, list: HTMLElement[], commit: ReturnType<typeof vi.fn>, hover: ReturnType<typeof vi.fn>, track: HTMLElement, ind: HTMLElement;
  beforeEach(() => {
    track = document.body.appendChild(document.createElement('div'));
    ind = track.appendChild(document.createElement('span'));
    list = [0, 1, 2].map((i) => {
      const b = track.appendChild(document.createElement('button'));
      b.setAttribute('data-sg-item', '');
      Object.defineProperties(b, { offsetLeft: { value: i * 100, configurable: true }, offsetWidth: { value: 100, configurable: true } });
      return b;
    });
    commit = vi.fn(); hover = vi.fn();
    bridge = createBridge(track, ind, { items: () => list, draggable: true, onDragCommit: commit, onHover: hover });
    bridge.moveTo(0, false);
  });
  afterEach(() => { bridge.destroy(); });
  const held = () => [track.hasAttribute('data-sg-pressing'), track.hasAttribute('data-sg-dragging')];

  it.each(['pointerup', 'pointercancel'])('%s outside the track: the pointer coming back drags nothing', (name) => {
    pointer(list[1], 'pointerdown', { type: 'mouse', x: 150 });
    expect(held()).toEqual([true, false]);
    pointer(document.body, name, { type: 'mouse', x: 150, y: 300 });
    expect(held()).toEqual([false, false]);
    pointer(track, 'pointermove', { type: 'mouse', x: 250 });
    expect(held()).toEqual([false, false]);
    expect(hover).not.toHaveBeenCalled();
  });
  it('cancel() ends a press or a drag, and commits nothing', () => {
    bridge.cancel();
    pointer(list[0], 'pointerdown', { x: 50 }); bridge.cancel();
    expect(held()).toEqual([false, false]);
    pointer(list[0], 'pointerdown', { x: 50 }); pointer(track, 'pointermove', { x: 250 });
    expect(held()).toEqual([true, true]);
    bridge.cancel();
    expect(held()).toEqual([false, false]);
    /* a click is left to the caller, which knows whose it is */
    const click = vi.fn(); list[1].addEventListener('click', click); list[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(click).toHaveBeenCalledTimes(1);
    pointer(track, 'pointermove', { x: 260 }); pointer(track, 'pointerup', { x: 260 });
    expect([held(), commit.mock.calls]).toEqual([[false, false], []]);
  });
  it.each([['a drag', 50, 'touch'], ['a pan', 150, 'mouse']] as const)('the click %s ends in is swallowed, also one that says of no pointer; a key\'s or another pointer\'s is not', (_n, x, type) => {
    if (type === 'mouse') Object.defineProperties(track, { scrollWidth: { value: 300 }, clientWidth: { value: 200 } });
    const click = vi.fn(), went = (id?: number) => { const n = click.mock.calls.length, e = new MouseEvent('click', { bubbles: true, cancelable: true }); if (id !== undefined) Object.defineProperty(e, 'pointerId', { value: id }); list[2].dispatchEvent(e); return click.mock.calls.length > n; };
    list[2].addEventListener('click', click);
    pointer(list[x === 50 ? 0 : 1], 'pointerdown', { type, x }); pointer(track, 'pointermove', { type, x: x + 30 }); pointer(track, 'pointerup', { type, x: x + 30 });
    expect([went(1), went(), went(-1), went(2)]).toEqual([false, false, true, true]);
    vi.advanceTimersByTime(1); expect([went(1), went()]).toEqual([true, true]);
  });
  it('cancel() ends a mouse\'s pan of a strip that scrolls, and hears no more of it', () => {
    Object.defineProperties(track, { scrollWidth: { value: 300 }, clientWidth: { value: 200 } });
    const off = vi.spyOn(window, 'removeEventListener'), at = () => [track.hasAttribute('data-sg-panning'), track.scrollLeft];
    pointer(list[1], 'pointerdown', { type: 'mouse', x: 150 }); pointer(track, 'pointermove', { type: 'mouse', x: 120 });
    expect(at()).toEqual([true, 30]);
    bridge.cancel();
    expect(off.mock.calls.map(([k]) => k)).toEqual(['pointermove', 'pointerup', 'pointercancel', 'dragstart']);
    pointer(track, 'pointermove', { type: 'mouse', x: 60 });
    expect(at()).toEqual([false, 30]);
    off.mockRestore();
  });
  it('no drag begins where every item is disabled, by a fieldset around them too', () => {
    const drags = () => { pointer(list[0], 'pointerdown', { x: 50 }); pointer(track, 'pointermove', { x: 250 }); const on = held()[1]; pointer(track, 'pointercancel', { x: 250 }); return on; };
    const fs = document.body.appendChild(document.createElement('fieldset')); fs.append(track);
    expect(drags()).toBe(true);
    fs.disabled = true; expect(drags()).toBe(false);
    fs.disabled = false; expect(drags()).toBe(true);
    list.slice(1).forEach((b) => { (b as HTMLButtonElement).disabled = true; }); expect(drags()).toBe(true);
    (list[0] as HTMLButtonElement).disabled = true; expect(drags()).toBe(false);
  });
  /* an icon's image dragged by the browser (in WebKit no release and no cancel follow) */
  const native = (from: Element) => { const e = new Event('dragstart', { bubbles: true, cancelable: true }); from.dispatchEvent(e); return e.defaultPrevented; };
  it('a native drag is refused under a press; one the app made ends it, and nothing is chosen', () => {
    const img = list[0].appendChild(document.createElement('img'));
    expect(native(img)).toBe(false);
    pointer(img, 'pointerdown', { type: 'mouse', x: 50 });
    expect(native(img)).toBe(true);
    pointer(track, 'pointermove', { type: 'mouse', x: 150 });
    expect(held()).toEqual([true, true]);
    list[0].setAttribute('draggable', 'true');
    expect(native(img)).toBe(false);
    expect(held()).toEqual([false, false]);
    expect(commit).not.toHaveBeenCalled();
    pointer(img, 'pointerdown', { x: 50 });   /* a finger at rest: its long press may lift the image */
    list[0].removeAttribute('draggable');
    expect(native(img)).toBe(false);
    expect(held()).toEqual([false, false]);
  });
  it('a native drag from a strip panned by hand is refused; one the app made ends the pan', () => {
    Object.defineProperties(track, { scrollWidth: { value: 600, configurable: true }, clientWidth: { value: 200, configurable: true } });
    const panning = () => track.hasAttribute('data-sg-panning'), move = (x: number) => pointer(document.body, 'pointermove', { type: 'mouse', x });
    pointer(list[2], 'pointerdown', { type: 'mouse', x: 150 }); move(100);
    expect(panning()).toBe(true);
    expect(native(list[2])).toBe(true);
    expect(panning()).toBe(true);
    list[2].setAttribute('draggable', 'true');
    expect(native(list[2])).toBe(false);
    expect(panning()).toBe(false);
    const at = track.scrollLeft; move(20);
    expect(track.scrollLeft).toBe(at);
  });
  it('another pointer\'s release, or press, leaves the drag to the one that holds it', () => {
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    pointer(track, 'pointerup', { id: 2, primary: false });
    pointer(list[2], 'pointerdown', { id: 2, primary: false, x: 250 });
    expect(held()).toEqual([true, true]);
    pointer(document.body, 'pointerup', { x: 150, y: 300 });
    expect(held()).toEqual([false, false]);
    expect(commit.mock.calls).toEqual([[1]]);
  });
  it('the items gone under a drag: it ends, with no error and nothing chosen', () => {
    const errors = vi.fn((e: ErrorEvent) => e.preventDefault());
    window.addEventListener('error', errors);
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    list = [];
    pointer(track, 'pointermove', { x: 180 });
    window.removeEventListener('error', errors);
    expect(errors).not.toHaveBeenCalled();
    expect(held()).toEqual([false, false]);
    expect(hover).toHaveBeenLastCalledWith(-1);
    expect(commit).not.toHaveBeenCalled();
  });
  it('told there are no items, it ends the drag and takes the indicator away', () => {
    expect(ind.style.width).toBe('100px');
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    list = [];
    bridge.moveTo(0);
    expect(held()).toEqual([false, false]);
    expect([ind.style.width, ind.style.transform]).toEqual(['', '']);
    expect(commit).not.toHaveBeenCalled();
  });
  it('placed again mid-drag, as the items take another order: it stays with the finger, and drops on what is there', () => {
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    expect(hover).toHaveBeenLastCalledWith(1);
    /* the selected first item goes last */
    const [a, b, c] = list;
    list = [b, c, a];
    list.forEach((el, i) => Object.defineProperty(el, 'offsetLeft', { value: i * 100, configurable: true }));
    bridge.moveTo(2);
    expect(hover).toHaveBeenLastCalledWith(1);
    pointer(track, 'pointerup', { x: 150 });
    expect(commit.mock.calls).toEqual([[1]]);
  });
  it('an item added past the end mid-drag can be dropped on', () => {
    const c = list.pop()!;
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    list.push(c);
    bridge.moveTo(0);
    pointer(track, 'pointermove', { x: 250 });
    pointer(track, 'pointerup', { x: 250 });
    expect(commit.mock.calls).toEqual([[2]]);
  });
  it('or under a pointer that rests there already, held back at the old end', () => {
    const c = list.pop()!;
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 250 });
    expect(hover).toHaveBeenLastCalledWith(1);
    list.push(c);
    bridge.moveTo(0);
    expect(hover).toHaveBeenLastCalledWith(2);
    pointer(track, 'pointerup', { x: 250 });
    expect(commit.mock.calls).toEqual([[2]]);
  });
  it('the track scrolled under a finger at rest: it drops on what is there now', () => {
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    Object.defineProperty(track, 'scrollLeft', { value: 100, configurable: true });
    pointer(track, 'pointerup', { x: 150 });
    expect(commit.mock.calls).toEqual([[2]]);
  });
  it('a release past the last move drops where it was let go; a strip scrolled mid-drag shows the item now there', () => {
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    pointer(track, 'pointerup', { x: 250 });
    expect(commit.mock.calls).toEqual([[2]]);
    hover.mockClear();
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    Object.defineProperty(track, 'scrollLeft', { value: 100, configurable: true });
    track.dispatchEvent(new Event('scroll'));
    expect(hover.mock.calls).toEqual([[1], [2]]);
  });
  it('items that shrink mid-drag: every one of them can still be dropped on', () => {
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    list.forEach((el, i) => { Object.defineProperty(el, 'offsetWidth', { value: 20, configurable: true }); Object.defineProperty(el, 'offsetLeft', { value: i * 20, configurable: true }); });
    pointer(track, 'pointerup', { x: 150 });
    expect(commit.mock.calls).toEqual([[list.length - 1]]);
  });
  it('a wide drop can be let go on a narrow last item', () => {
    [[0, 160], [160, 100], [260, 40]].forEach(([l, w], i) => { Object.defineProperty(list[i], 'offsetLeft', { value: l, configurable: true }); Object.defineProperty(list[i], 'offsetWidth', { value: w, configurable: true }); });
    pointer(list[0], 'pointerdown', { x: 80 });
    pointer(track, 'pointermove', { x: 280 });
    pointer(track, 'pointerup', { x: 280 });
    expect(commit.mock.calls).toEqual([[2]]);
    /* taken up near its end, the middle stopped just short */
    commit.mockClear();
    pointer(list[0], 'pointerdown', { x: 120 });
    pointer(track, 'pointermove', { x: 280 });
    pointer(track, 'pointerup', { x: 280 });
    expect(commit.mock.calls).toEqual([[2]]);
    /* taken up near its start: the finger is on the second, and the drop's middle stops there */
    commit.mockClear();
    pointer(list[0], 'pointerdown', { x: 20 });
    pointer(track, 'pointermove', { x: 220 });
    pointer(track, 'pointerup', { x: 220 });
    expect(commit.mock.calls).toEqual([[1]]);
  });
  it('emptied mid-drag with another index asked for: refresh goes to that one', () => {
    const all = list;
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    list = []; bridge.moveTo(1);
    list = all; bridge.refresh();
    expect(ind.style.transform).toBe('translate3d(100px, 0px, 0px)');
  });
  it('a listener that moves the selection between items of other widths does not move the drop', () => {
    Object.defineProperty(list[1], 'offsetWidth', { value: 500 });
    Object.defineProperty(list[2], 'offsetLeft', { value: 600, configurable: true });
    hover.mockImplementation((i: number) => { if (i >= 0) bridge.moveTo(i === 2 ? 1 : 0); });
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 640 });
    expect(hover.mock.calls).toEqual([[2]]);
  });
  it('no items, then the same again: refresh brings the indicator back to its item', () => {
    const all = list;
    bridge.moveTo(1, false);
    list = []; bridge.refresh();
    expect(ind.style.width).toBe('');
    list = all; bridge.refresh();
    expect([ind.style.width, ind.style.transform]).toEqual(['100px', 'translate3d(100px, 0px, 0px)']);
  });
  it('a listener that places the drop again as it is told of an item is told once', () => {
    hover.mockImplementation(() => { bridge.refresh(); });
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    expect(hover.mock.calls).toEqual([[1]]);
    /* another item in its place is told of, at the same index */
    list[1] = Object.assign(list[1].cloneNode() as HTMLElement);
    Object.defineProperties(list[1], { offsetLeft: { value: 100 }, offsetWidth: { value: 100, configurable: true } });
    bridge.refresh();
    expect(hover.mock.calls).toEqual([[1], [1]]);
  });
  /* drawn at half size: 300 px of items on 150 px of screen */
  const half = (width = 150) => {
    Object.defineProperty(track, 'offsetWidth', { value: 300, configurable: true });
    track.getBoundingClientRect = () => ({ left: 20, right: 20 + width, top: 0, bottom: 20, x: 20, y: 0, width, height: 20, toJSON: () => ({}) });
  };
  it('a track drawn at another scale: the drop follows the finger on screen (#733 R-306)', () => {
    half();
    pointer(list[0], 'pointerdown', { x: 45 });
    pointer(track, 'pointermove', { x: 49 });
    expect(held()).toEqual([true, false]);   /* 4 px on screen are not a drag yet */
    pointer(track, 'pointermove', { x: 95 });
    expect(hover).toHaveBeenLastCalledWith(1);
    pointer(track, 'pointermove', { x: 145 });
    pointer(track, 'pointerup', { x: 145 });
    expect(commit.mock.calls).toEqual([[2]]);
  });
  it('a track that grows under a press at rest is not dragged', () => {
    half();
    pointer(list[0], 'pointerdown', { x: 65 });
    half(300);
    pointer(track, 'pointermove', { x: 66 });
    expect(held()).toEqual([true, false]);
  });
  /* a strip that overflows, whose scroll position can be read and set */
  const strip = () => {
    let at = 0;
    Object.defineProperties(track, { scrollWidth: { value: 2000, configurable: true }, clientWidth: { value: 200, configurable: true }, scrollLeft: { get: () => at, set: (v: number) => { at = v; }, configurable: true } });
  };
  const flick = (end: string) => {
    pointer(list[2], 'pointerdown', { type: 'mouse', x: 150 });
    for (const x of [130, 110, 90]) { vi.advanceTimersByTime(8); pointer(document.body, 'pointermove', { type: 'mouse', x }); }
    pointer(document.body, end, { type: 'mouse', x: 90 });
    const at = track.scrollLeft;
    vi.advanceTimersByTime(300);
    return [at, track.scrollLeft];
  };
  it('a strip panned by hand at another scale stays under the pointer', () => {
    strip(); half();
    expect(flick('pointercancel')[0]).toBe(120);
    /* grown to its size halfway: 20 px at half size, then 40 at full */
    track.scrollLeft = 0; half();
    pointer(list[2], 'pointerdown', { type: 'mouse', x: 150 });
    pointer(document.body, 'pointermove', { type: 'mouse', x: 130 });
    half(300);
    pointer(document.body, 'pointermove', { type: 'mouse', x: 90 });
    pointer(document.body, 'pointercancel', { type: 'mouse', x: 90 });
    expect(track.scrollLeft).toBe(80);
  });
  it('and coasts as fast as it was seen to go: twice as far in its own px at half size', () => {
    /* one speed for both: the events' own times are not under the fake clock */
    const stamps = [0, 8, 16, 24, 24];
    const run = () => {
      let i = 0; track.scrollLeft = 0;
      const at = (to: EventTarget, name: string, x: number) => { const e = new MouseEvent(name, { bubbles: true, cancelable: true, clientX: x, button: 0 }); Object.defineProperties(e, { pointerId: { value: 1 }, pointerType: { value: 'mouse' }, timeStamp: { value: stamps[i++] } }); to.dispatchEvent(e); };
      at(list[2], 'pointerdown', 150); at(document.body, 'pointermove', 142); at(document.body, 'pointermove', 134); at(document.body, 'pointermove', 126); at(document.body, 'pointerup', 126);
      const from = track.scrollLeft; vi.advanceTimersByTime(100);
      return track.scrollLeft - from;
    };
    strip();
    const full = run();
    vi.advanceTimersByTime(5000);
    half();
    expect(full).toBeGreaterThan(10);
    expect(run() / full).toBeCloseTo(2, 0);
  });
  it('a pan let go while moving coasts on; a cancelled one stops there (#733 R-411)', () => {
    strip();
    const [at, after] = flick('pointercancel');
    expect([at, after]).toEqual([60, 60]);
    track.scrollLeft = 0;
    const [from, to] = flick('pointerup');
    expect(from).toBe(60);
    expect(to).toBeGreaterThan(60);
  });
  it('the capture taken away mid-drag chooses nothing', () => {
    pointer(list[0], 'pointerdown', { x: 50 });
    pointer(track, 'pointermove', { x: 150 });
    pointer(track, 'lostpointercapture', { x: 150 });
    expect(held()).toEqual([false, false]);
    expect(commit).not.toHaveBeenCalled();
  });
  it('a track in another document: let go there, it is let go', () => {
    const frame = document.body.appendChild(document.createElement('iframe'));
    frame.contentDocument!.body.append(track);
    pointer(list[1], 'pointerdown', { type: 'mouse', x: 150 });
    pointer(list[1], 'pointerup', { type: 'mouse', x: 150 });
    expect(held()).toEqual([false, false]);
  });
});
