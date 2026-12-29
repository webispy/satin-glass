/* The presses useLimitPress refuses, and when it forgets them (#805, R-473): a press begun at the limit is refused to its
   end, and a record of it kept longer would swallow a later click of the same pointer or key. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLimitPress } from '../src/limit-press';

const go = vi.fn();
function Arrow({ off }: { off: boolean }) { const press = useLimitPress(); return <><button {...press(off, go)}>b</button><i>out</i></>; }
const b = () => screen.getByRole('button'), out = () => screen.getByText('out');
const down = (id: number, on: Element = b()) => fireEvent.pointerDown(on, { pointerId: id, button: 0 });
const up = (id: number, on: Element = b()) => fireEvent.pointerUp(on, { pointerId: id, button: 0 });
/* a click as browsers send it, with its pointer's id, or (null) as a MouseEvent without one */
const click = (id: number | null, detail = 1) => {
  const e = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
  if (id !== null) Object.defineProperty(e, 'pointerId', { value: id });
  fireEvent(b(), e);
};
const went = () => { const n = go.mock.calls.length; go.mockClear(); return n; };
/* the listeners on the document for a release or a cancel that are still there */
let open = 0;
beforeEach(() => {
  vi.useFakeTimers(); go.mockClear(); open = 0;
  const { addEventListener: add, removeEventListener: remove } = document, ours = (t: string) => t === 'pointerup' || t === 'pointercancel';
  vi.spyOn(document, 'addEventListener').mockImplementation(function (this: Document, ...a: Parameters<typeof add>) { if (ours(a[0])) open++; add.apply(document, a); } as typeof add);
  vi.spyOn(document, 'removeEventListener').mockImplementation(function (this: Document, ...a: Parameters<typeof remove>) { if (ours(a[0])) open--; remove.apply(document, a); } as typeof remove);
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('a refused pointer', () => {
  it.each([['its id', 1], ['no id', null]])('let go off the button: a click of its own after that acts, one with %s', (_, id) => {
    const { rerender } = render(<Arrow off />);
    down(1); up(1, out()); rerender(<Arrow off={false} />);
    click(id); expect(went()).toBe(1);
    down(1); up(1); click(id); expect(went()).toBe(1);
  });
  it.each([['its id', 1], ['no id', null]])('cancelled anywhere: the same, a click with %s', (_, id) => {
    const { rerender } = render(<Arrow off />);
    down(1); fireEvent.pointerCancel(out(), { pointerId: 1 }); rerender(<Arrow off={false} />);
    click(id); expect(went()).toBe(1);
  });
  it('let go on the button with no click: refused for as long as one may come', () => {
    const { rerender } = render(<Arrow off />);
    down(1); up(1); rerender(<Arrow off={false} />);
    vi.advanceTimersByTime(300); click(1); expect(went()).toBe(0);
    click(1); expect(went()).toBe(1);   /* one click a press */
    rerender(<Arrow off />); down(1); up(1); rerender(<Arrow off={false} />);
    vi.advanceTimersByTime(500); click(1); expect(went()).toBe(1);
  });
  it('hears only its own release: a later press of the same pointer, begun elsewhere, does not end the next record early', () => {
    const { rerender } = render(<Arrow off />);
    down(1); up(1);
    vi.advanceTimersByTime(100); down(1, out()); up(1);
    vi.advanceTimersByTime(100); down(1); rerender(<Arrow off={false} />);
    vi.advanceTimersByTime(250); up(1); click(1);
    expect(went()).toBe(0);
  });
  it('its click is known by its id, whatever its detail', () => {
    const { rerender } = render(<Arrow off />);
    down(7); rerender(<Arrow off={false} />); up(7);
    click(7, 0); expect(went()).toBe(0);
    rerender(<Arrow off />); down(8); rerender(<Arrow off={false} />);
    click(-1, 0); click(9); expect(went()).toBe(2);   /* a script's, and another finger's */
    up(8); click(8, 0); expect(went()).toBe(0);
  });
  it('many touches leave nothing behind', () => {
    const { rerender } = render(<Arrow off />);
    for (let i = 1; i <= 50; i++) { down(i); up(i); }
    vi.advanceTimersByTime(500);
    expect([open, vi.getTimerCount()]).toEqual([0, 0]);
    for (let i = 101; i <= 150; i++) down(i);   /* releases never heard */
    expect(open).toBe(20);
    rerender(<Arrow off={false} />);
    click(1); click(101); expect(went()).toBe(2);
  });
  it('another mouse button\'s press is no click, so nothing is kept', () => {
    const { rerender } = render(<Arrow off />);
    fireEvent.pointerDown(b(), { pointerId: 1, button: 2 }); rerender(<Arrow off={false} />);
    click(1); expect(went()).toBe(1);
  });
  it('unmounted: nothing is left on the document', () => {
    const { unmount } = render(<Arrow off />);
    down(1); down(2); up(2);
    expect([open, vi.getTimerCount()]).toEqual([2, 1]);   /* one still held; one let go, waiting for its click */
    unmount();
    vi.advanceTimersByTime(10);   /* React's own work */
    expect([open, vi.getTimerCount()]).toEqual([0, 0]);
  });
});

describe('a refused key', () => {
  it('whose release goes elsewhere is forgotten at the blur', async () => {
    vi.useRealTimers();
    const { rerender } = render(<Arrow off />);
    for (const key of [' ', 'Enter']) {
      act(() => b().focus());
      expect(fireEvent.keyDown(b(), { key })).toBe(false);
      act(() => b().blur()); rerender(<Arrow off={false} />); act(() => b().focus());
      expect(fireEvent.keyDown(b(), { key, repeat: true })).toBe(true);
      expect(fireEvent.keyUp(b(), { key })).toBe(true);
      await userEvent.keyboard(key === ' ' ? ' ' : '{Enter}');
      expect(went()).toBe(1);
      rerender(<Arrow off />);
    }
  });
  it('only Space has its release prevented: Enter\'s does nothing', () => {
    render(<Arrow off />);
    const released = (key: string) => { fireEvent.keyDown(b(), { key }); return fireEvent.keyUp(b(), { key }); };
    expect([released(' '), released('Enter')]).toEqual([false, true]);
  });
});
