/* Stepper's hold answers the press that also clicks, for as long as that press lasts (#603, R-052). Any pointerdown
   armed the 400 ms delay and the 80 ms repeat: a right-click on + opened the context menu while the number climbed
   behind it (the menu can take the release, so nothing ended the hold), and holding the secondary button stepped it
   with no click at all. A hold whose release does not come as a pointerup went on the same way: the primary button
   let go while another is still down (a mouse sends no pointerup until its last button is up), the menu opened by
   Ctrl+click on macOS, the window losing focus mid-hold. And another pointer's release ended a hold that was not its
   own.

   The events are given as a browser sends them; whether macOS and the touch browsers send exactly these is for a
   browser to show. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { Stepper } from '../src';

afterEach(() => { vi.useRealTimers(); });
const shown = () => document.querySelector('.sg-stepper__value > span:not([data-leave])')!.textContent;
const plus = () => screen.getByRole('button', { name: 'Increase n' });
const region = () => document.querySelector('.sg-stepper__value')!;
const current = () => region().querySelector(':scope > span:not([data-leave])')!;
/* a hold that ended says its number once: the region is live again, and the number is put in anew, without its roll,
   in a later commit */
const saidOnce = async (n: string) => {
  expect(region().getAttribute('aria-live')).toBe('polite');
  const before = current();
  await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(1); });
  expect(current()).not.toBe(before);
  expect(current().textContent).toBe(n);
  expect(current().hasAttribute('data-roll')).toBe(false);
};

describe('Stepper: which press holds', () => {
  it.each([['the secondary button', 2], ['the middle button', 1]])('a mouse press with %s neither repeats nor steps', (_, button) => {
    vi.useFakeTimers();
    const change = vi.fn();
    render(<Stepper label="n" defaultValue={0} onChange={change} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button, buttons: button === 2 ? 2 : 4 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 5); });
    expect(shown()).toBe('0');
    expect(change).not.toHaveBeenCalled();
    expect(region().getAttribute('aria-live')).toBe('polite');
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button });
    expect(shown()).toBe('0');
  });
  it('a pen\'s barrel button does not hold either; its tip, a finger and the primary mouse button do', () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    fireEvent.pointerDown(plus(), { pointerType: 'pen', button: 2, buttons: 2 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
    expect(shown()).toBe('0');
    fireEvent.pointerUp(plus(), { pointerType: 'pen', button: 2 });
    let n = 0;
    for (const pointerType of ['pen', 'touch', 'mouse']) {
      fireEvent.pointerDown(plus(), { pointerType, button: 0, buttons: 1 });
      act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
      n += 2;
      expect(shown(), pointerType).toBe(String(n));
      fireEvent.pointerUp(plus(), { pointerType, button: 0 });
      fireEvent.click(plus(), { detail: 1 });   /* the click that ends the hold is not one more step */
      expect(shown(), pointerType).toBe(String(n));
    }
  });
  it('a secondary press and release on the other button, by another pointer, leave a hold as it is', () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    const minus = screen.getByRole('button', { name: 'Decrease n' });
    fireEvent.pointerDown(plus(), { pointerType: 'touch', pointerId: 7, button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    expect(shown()).toBe('2');
    fireEvent.pointerDown(minus, { pointerType: 'mouse', pointerId: 1, button: 1, buttons: 4 });
    act(() => { vi.advanceTimersByTime(80 * 2); });
    expect(shown()).toBe('4');
    fireEvent.pointerUp(minus, { pointerType: 'mouse', pointerId: 1, button: 1 });
    fireEvent.pointerLeave(minus, { pointerType: 'mouse', pointerId: 1 });
    act(() => { vi.advanceTimersByTime(80 * 2); });
    expect(shown()).toBe('6');
    /* the finger's own release ends it */
    fireEvent.pointerUp(plus(), { pointerType: 'touch', pointerId: 7, button: 0 });
    act(() => { vi.advanceTimersByTime(80 * 3); });
    expect(shown()).toBe('6');
  });
});

describe('Stepper: a hold whose release never comes', () => {
  it('the primary button let go while another is still down (no pointerup comes): the hold ends in the move that says so', async () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    const mouse = { pointerType: 'mouse', pointerId: 1 };
    fireEvent.pointerDown(plus(), { ...mouse, button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    expect(shown()).toBe('2');
    /* the middle button goes down as well: a move, and the hold goes on */
    fireEvent.pointerMove(plus(), { ...mouse, button: 1, buttons: 5 });
    act(() => { vi.advanceTimersByTime(80); });
    expect(shown()).toBe('3');
    /* the primary button is let go, the middle one still down */
    fireEvent.pointerMove(plus(), { ...mouse, button: 0, buttons: 4 });
    await saidOnce('3');
    act(() => { vi.advanceTimersByTime(80 * 5); });
    expect(shown()).toBe('3');
    fireEvent.click(plus(), { detail: 1 });   /* the primary button's click, which ended a repeat: not one more step */
    expect(shown()).toBe('3');
    fireEvent.pointerUp(plus(), { ...mouse, button: 1, buttons: 0 });
    expect(shown()).toBe('3');
  });
  it('a mouse moving over the button with nothing held, or while its primary button holds, ends nothing', () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    const mouse = { pointerType: 'mouse', pointerId: 1 };
    fireEvent.pointerMove(plus(), { ...mouse, button: -1, buttons: 0 });
    fireEvent.pointerDown(plus(), { ...mouse, button: 0, buttons: 1 });
    fireEvent.pointerMove(plus(), { ...mouse, button: -1, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    fireEvent.pointerMove(plus(), { ...mouse, button: -1, buttons: 1 });
    act(() => { vi.advanceTimersByTime(80); });
    expect(shown()).toBe('3');
  });
  it('the context menu opened by the mouse press (Ctrl+click) ends the hold where it is', async () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, ctrlKey: true });
    fireEvent.contextMenu(plus());
    act(() => { vi.advanceTimersByTime(400 + 80 * 5); });
    expect(shown()).toBe('0');
    /* and one already repeating stops, its number said once */
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
    expect(shown()).toBe('3');
    expect(region().getAttribute('aria-live')).toBe('off');
    fireEvent.contextMenu(plus());
    await saidOnce('3');
    act(() => { vi.advanceTimersByTime(80 * 5); });
    expect(shown()).toBe('3');
  });
  it('a context menu on the other button (another pointer\'s) leaves the mouse\'s hold as it is', () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Decrease n' }));
    act(() => { vi.advanceTimersByTime(80 * 2); });
    expect(shown()).toBe('4');
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
  });
  it('a finger\'s long press that fires contextmenu goes on repeating (the browser cancels the pointer if a menu opens)', () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    fireEvent.pointerDown(plus(), { pointerType: 'touch', button: 0 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    fireEvent.contextMenu(plus());
    act(() => { vi.advanceTimersByTime(80 * 2); });
    expect(shown()).toBe('4');
    fireEvent.pointerCancel(plus(), { pointerType: 'touch' });
    act(() => { vi.advanceTimersByTime(80 * 3); });
    expect(shown()).toBe('4');
  });
  it('the window losing focus ends the hold', async () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    expect(shown()).toBe('2');
    act(() => { window.dispatchEvent(new Event('blur')); });
    await saidOnce('2');
    act(() => { vi.advanceTimersByTime(80 * 5); });
    expect(shown()).toBe('2');
    /* before the repeat began, too */
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0 });
    act(() => { vi.advanceTimersByTime(200); window.dispatchEvent(new Event('blur')); vi.advanceTimersByTime(400 + 80 * 3); });
    expect(shown()).toBe('2');
  });
  it('in a frame, it is the frame\'s window that counts', () => {
    vi.useFakeTimers();
    const frame = document.body.appendChild(document.createElement('iframe'));
    try {
      const doc = frame.contentDocument!, inner = frame.contentWindow!;
      const view = render(<Stepper label="n" defaultValue={0} />, { container: doc.body.appendChild(doc.createElement('div')) });
      const add = doc.querySelector<HTMLElement>('button[aria-label="Increase n"]')!;
      const now = () => doc.querySelector('.sg-stepper__value > span:not([data-leave])')!.textContent;
      fireEvent.pointerDown(add, { pointerType: 'mouse', button: 0, buttons: 1 });
      act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
      expect(now()).toBe('2');
      /* the page around the frame losing its focus is not the frame's */
      act(() => { window.dispatchEvent(new Event('blur')); vi.advanceTimersByTime(80); });
      expect(now()).toBe('3');
      act(() => { inner.dispatchEvent(new Event('blur')); vi.advanceTimersByTime(80 * 5); });
      expect(now()).toBe('3');
      view.unmount();
    } finally { frame.remove(); }
  });
  it('a blur of something inside the window (it does not bubble to it) ends nothing', () => {
    vi.useFakeTimers();
    render(<><Stepper label="n" defaultValue={0} /><input aria-label="other" /></>);
    fireEvent.pointerDown(plus(), { pointerType: 'touch', button: 0 });
    act(() => { vi.advanceTimersByTime(400 + 80); });
    fireEvent.blur(screen.getByRole('textbox'));
    act(() => { vi.advanceTimersByTime(80); });
    expect(shown()).toBe('2');
  });
});
