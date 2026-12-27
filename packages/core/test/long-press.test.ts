// @vitest-environment jsdom
/* A second finger during a long press (#602 R-036): a pinch or a two-finger tap is not one, and no timer is left. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { longPress } from '../src';

type Init = { id?: number; primary?: boolean; type?: string; x?: number; y?: number };
const pointer = (to: EventTarget, name: string, { id = 1, primary = true, type = 'touch', x = 0, y = 0 }: Init = {}) => {
  const e = new MouseEvent(name, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(e, { pointerId: { value: id }, isPrimary: { value: primary }, pointerType: { value: type } });
  to.dispatchEvent(e);
  return e;
};

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.innerHTML = ''; });

describe('longPress with more than one finger', () => {
  const offs: (() => void)[] = [];
  afterEach(() => { offs.splice(0).forEach((off) => off()); });
  const make = () => {
    const el = document.body.appendChild(document.createElement('div')), fire = vi.fn(), off = longPress(el, fire);
    offs.push(off);
    return { el, fire, off };
  };
  it('a two-finger tap opens nothing, and the next click is the app\'s', () => {
    const { el, fire } = make(), click = vi.fn();
    el.addEventListener('click', click);
    pointer(el, 'pointerdown');
    vi.advanceTimersByTime(60);
    pointer(el, 'pointerdown', { id: 2, primary: false });
    expect(el.classList.contains('is-holding')).toBe(false);
    pointer(el, 'pointerup'); pointer(el, 'pointerup', { id: 2, primary: false });
    vi.advanceTimersByTime(2000);
    expect(fire).not.toHaveBeenCalled();
    el.click();
    expect(click).toHaveBeenCalledTimes(1);
  });
  it('two or three fingers resting open nothing either', () => {
    const { el, fire } = make();
    pointer(el, 'pointerdown');
    pointer(el, 'pointerdown', { id: 2, primary: false });
    pointer(el, 'pointerdown', { id: 3, primary: false });
    vi.advanceTimersByTime(2000);
    expect(fire).not.toHaveBeenCalled();
  });
  it('a second finger beside the element ends the hold too; a mouse elsewhere does not', () => {
    const { el, fire } = make(), other = document.body.appendChild(document.createElement('p'));
    pointer(el, 'pointerdown');
    pointer(other, 'pointerdown', { id: 2, primary: false });
    pointer(other, 'pointerup', { id: 2, primary: false });
    vi.advanceTimersByTime(2000);
    expect(fire).not.toHaveBeenCalled();
    pointer(el, 'pointerup');
    pointer(el, 'pointerdown', { id: 3 });
    pointer(other, 'pointerdown', { id: 9, type: 'mouse' });
    vi.advanceTimersByTime(500);
    expect(fire).toHaveBeenCalledTimes(1);
  });
  it('taken down while held, after a second press without a release between, fires nothing', () => {
    const { el, fire, off } = make();
    pointer(el, 'pointerdown', { type: 'pen' }); pointer(el, 'pointerdown', { type: 'pen' });
    off();
    vi.advanceTimersByTime(2000);
    expect(fire).not.toHaveBeenCalled();
  });
  it('one finger still does, once', () => {
    const { el, fire } = make();
    pointer(el, 'pointerdown');
    vi.advanceTimersByTime(500);
    expect(fire).toHaveBeenCalledTimes(1);
  });
});

/* the click after a long press is the press's own; every other is the app's (#733 R-353) */
describe('longPress: the click it takes', () => {
  /* `detail`: 1 for a pointer's click, 0 for a key's or a script's */
  const offs: (() => void)[] = [];
  afterEach(() => { offs.splice(0).forEach((off) => off()); });
  const click = (el: Element, detail: number) => { const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail }); el.dispatchEvent(e); return !e.defaultPrevented; };
  const make = () => {
    const el = document.body.appendChild(document.createElement('button')), fire = vi.fn();
    const off = longPress(el, fire);
    offs.push(off);
    pointer(el, 'pointerdown'); vi.advanceTimersByTime(500);
    expect(fire).toHaveBeenCalledTimes(1);
    return { el, off };
  };
  it('its own is taken, once, also when it comes a little after the release', () => {
    const { el } = make();
    pointer(el, 'pointerup'); vi.advanceTimersByTime(300);
    expect([click(el, 1), click(el, 1)]).toEqual([false, true]);
  });
  it('after a cancelled press the next click is the app\'s, by pointer or by key', () => {
    const { el } = make();
    pointer(el, 'pointercancel');
    expect([click(el, 1), click(el, 0)]).toEqual([true, true]);
  });
  it('a key\'s click is never taken, and leaves the press\'s own to be', () => {
    const { el } = make();
    expect(click(el, 0)).toBe(true);
    pointer(el, 'pointerup');
    expect(click(el, 1)).toBe(false);
  });
  it('let go elsewhere, with no click of its own: a later click is the app\'s', () => {
    const { el } = make();
    pointer(document.body, 'pointerup');
    vi.advanceTimersByTime(1000);
    expect(click(el, 1)).toBe(true);
  });
  it('let go elsewhere and a key pressed at once: the key\'s click is the app\'s', () => {
    const { el } = make();
    pointer(document.body, 'pointerup');
    el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(click(el, 0)).toBe(true);
  });
  it('a release that never came: the next press elsewhere ends the wait', () => {
    const { el } = make();
    pointer(document.body, 'pointerdown');
    expect(click(el, 1)).toBe(true);
  });
  it('a click with no detail is its own just after the release (a switch in iOS Safari), not after another press', () => {
    const { el } = make();
    pointer(el, 'pointerup');
    expect(click(el, 0)).toBe(false);
    pointer(el, 'pointerdown'); vi.advanceTimersByTime(500); pointer(el, 'pointerup');
    pointer(document.body, 'pointerdown', { id: 2 });   /* a menu item, whose action clicks the element */
    expect(click(el, 0)).toBe(true);
  });
  it('another pointer\'s release or cancel is not its own', () => {
    const { el } = make();
    pointer(document.body, 'pointercancel', { id: 7 }); pointer(document.body, 'pointerup', { id: 7 });
    vi.advanceTimersByTime(1000);
    pointer(el, 'pointerup');
    expect(click(el, 1)).toBe(false);
  });
  it('a new press soon after takes its own click, not the last one\'s wait', () => {
    const { el } = make();
    pointer(el, 'pointerup');
    pointer(el, 'pointerdown', { id: 2 }); vi.advanceTimersByTime(500);
    pointer(el, 'pointerup', { id: 2 });
    expect(click(el, 1)).toBe(false);
  });
  it('taken down, it leaves no listener or timer', () => {
    const { off } = make();
    const gone = vi.spyOn(window, 'removeEventListener');
    off();
    expect(gone.mock.calls.map(([n]) => n)).toEqual(expect.arrayContaining(['pointerup', 'pointercancel']));
    expect(vi.getTimerCount()).toBe(0);
    gone.mockRestore();
  });
});
