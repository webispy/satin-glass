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
  const make = () => {
    const el = document.body.appendChild(document.createElement('div')), fire = vi.fn();
    return { el, fire, off: longPress(el, fire) };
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
