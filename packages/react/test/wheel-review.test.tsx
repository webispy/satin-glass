/* A Wheel whose turn comes to nothing: refused by the app, hidden half-way, or disabled half-way. It goes back to the
   value's row and tells nobody. jsdom does not scroll: the scroller's position is kept here (rows 36 px tall), and the
   springs run on the fake clock. */
import { Suspense, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { TimeWheel, Wheel, WheelGroup, type WheelProps } from '../src';
import { WheelFlush, type WheelFlushSet } from '../src/wheel-shared';

afterEach(() => { cleanup(); vi.useRealTimers(); });
const H = 36, ROWS = ['A', 'B', 'C', 'D', 'E'];
const options = ROWS.map((v) => ({ value: v, label: v }));
const wheel = () => document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
const hold = (el: HTMLElement, rows = ROWS.length) => {
  let top = 0;
  Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = Math.max(0, Math.min((rows - 1) * H, v)); } });
};
/* in steps: React renders at the end of each */
const run = (ms: number) => { for (let t = 0; t < ms; t += 40) act(() => { vi.advanceTimersByTime(40); }); };
const mount = (ui: ReactNode) => {
  vi.useFakeTimers();
  const view = render(ui);
  hold(wheel()); run(400);
  return view;
};
const row = () => wheel().scrollTop / H, said = () => wheel().getAttribute('aria-valuetext');
const at = (y: number) => ({ pointerId: 1, pointerType: 'mouse', button: 0, clientX: 5, clientY: y });
const press = (y: number) => fireEvent.pointerDown(wheel(), at(y)), move = (y: number) => fireEvent.pointerMove(window, at(y)), up = (y: number) => fireEvent.pointerUp(window, at(y));
const W = (p: Partial<WheelProps<string>>) => <Wheel aria-label="w" options={options} value="A" {...p} />;

describe('a change the app refuses (R-323)', () => {
  it.each([['a key', () => fireEvent.keyDown(wheel(), { key: 'ArrowUp' })], ['a click', () => fireEvent.click(wheel().children[2])], ['a drag', () => { press(100); move(60); move(28); up(28); }]])('%s: the wheel goes back to the value, asking once', (_, turn) => {
    const on = vi.fn();
    mount(W({ onChange: on }));
    turn(); run(3000);
    expect(on).toHaveBeenCalledTimes(1);
    expect([row(), said()]).toEqual([0, 'A']);
    turn(); run(3000);
    expect(on).toHaveBeenCalledTimes(2);
    expect([row(), said()]).toEqual([0, 'A']);
  });
  it('one it takes stays, one it changes to another row goes there', () => {
    const Own = ({ to }: { to: (v: string) => string }) => { const [v, set] = useState('A'); return W({ value: v, onChange: (x) => set(to(x)) }); };
    const view = mount(<Own to={(x) => x} />);
    fireEvent.click(wheel().children[2]); run(3000);
    expect([row(), said()]).toEqual([2, 'C']);
    view.rerender(<Own to={() => 'E'} />);
    fireEvent.click(wheel().children[1]); run(3000);
    expect([row(), said()]).toEqual([4, 'E']);
  });
  it('a value with no row: back on the first row, which the scroll that ends there does not choose', () => {
    const on = vi.fn();
    mount(W({ value: 'Z', onChange: on }));
    fireEvent.click(wheel().children[2]); run(3000);
    expect([row(), said()]).toEqual([0, 'A']);
    fireEvent.scroll(wheel()); fireEvent(wheel(), new Event('scrollend')); run(1000);
    expect(on.mock.calls).toEqual([['C']]);
    fireEvent.touchStart(wheel()); wheel().scrollTop = 36; fireEvent.scroll(wheel()); wheel().scrollTop = 0; fireEvent.scroll(wheel()); fireEvent.touchEnd(wheel()); run(1000);
    expect(on.mock.calls).toEqual([['C'], ['A']]);   /* a hand's own turn to it does */
  });
  /* a value whose row cannot be chosen, or one with no row and the first row not to be chosen: that row is only where it rests */
  it.each([['A', false], ['A', true], ['Z', false], ['Z', true]])('back on a disabled row, it chooses no other (value %s, reduced motion: %s)', (value, reduced) => {
    if (reduced) document.documentElement.setAttribute('data-sg-reduce-motion', 'true');
    const on = vi.fn();
    mount(W({ options: options.map((o, i) => ({ ...o, disabled: i === 0 })), value, onChange: on }));
    fireEvent.click(wheel().children[2]);
    for (let i = 0; i < 6; i++) { run(500); fireEvent.scroll(wheel()); fireEvent(wheel(), new Event('scrollend')); }
    document.documentElement.removeAttribute('data-sg-reduce-motion');
    expect(on.mock.calls).toEqual([['C']]);
    expect(row()).toBe(0);
  });
  it.each([['its row now another value’s', ['X', 'B', 'C', 'D', 'E'], 'Z', 0], ['the value’s row moved, and not to be chosen', ['B', 'C', 'A', 'D', 'E'], 'A', 2]])('the list changes on the way back: %s', (_, next, value, to) => {
    const on = vi.fn(), ui = (l: string[], off?: string) => W({ options: l.map((v) => ({ value: v, label: v, disabled: v === off })), value, onChange: on }), view = mount(ui(ROWS));
    fireEvent.click(wheel().children[4]);
    for (let i = 0; i < 60 && !on.mock.calls.length; i++) run(40);
    run(40); expect(row()).toBeGreaterThan(0.5);
    view.rerender(ui(next, 'A')); run(3000);
    expect(on.mock.calls).toEqual([['E']]);
    expect([row(), said()]).toEqual([to, next[to]]);
  });
  it('a key’s row refused, and disabled with the wheel before it lands', () => {
    const on = vi.fn(), ui = (off: boolean) => W({ options: options.map((o) => ({ ...o, disabled: off && o.value === 'B' })), disabled: off, onChange: on }), view = mount(ui(false));
    fireEvent.keyDown(wheel(), { key: 'ArrowUp' });
    view.rerender(ui(true)); run(3000);
    expect([row(), said()]).toEqual([0, 'A']);
    expect(on.mock.calls).toEqual([['B']]);
  });
  /* E refused, and the wheel part of the way back */
  const refused = (ui: ReactNode, on: ReturnType<typeof vi.fn>) => {
    mount(ui);
    fireEvent.click(wheel().children[4]);
    for (let i = 0; i < 60 && !on.mock.calls.length; i++) run(40);
    run(40); expect(row()).toBeGreaterThan(0.5);
  };
  it('a hand that takes the wheel on its way back chooses again', () => {
    const on = vi.fn();
    refused(W({ onChange: on }), on);
    fireEvent.touchStart(wheel()); wheel().scrollTop = 2 * H; fireEvent.scroll(wheel()); fireEvent.touchEnd(wheel()); run(3000);
    expect(on.mock.calls).toEqual([['E'], ['C']]);
    expect([row(), said()]).toEqual([0, 'A']);
  });
  it('a picker that takes what the wheel shows on its way back takes the value', () => {
    const on = vi.fn(), flushes: WheelFlushSet = new Set();
    refused(<WheelFlush.Provider value={flushes}>{W({ value: 'Z', onChange: on })}</WheelFlush.Provider>, on);
    act(() => { flushes.forEach((flush) => flush()); }); run(1000);
    expect(on.mock.calls).toEqual([['E']]);
    expect(row()).toBe(0);
  });
  it('a press made as the refused row lands can still drag', () => {
    const on = vi.fn();
    mount(W({ onChange: on }));
    fireEvent.click(wheel().children[4]);
    run(40); press(100);
    for (let i = 0; i < 60 && !on.mock.calls.length; i++) run(40);
    run(40); const from = row();
    move(90); run(40); move(80); run(120); up(80); run(3000);
    expect(from).toBeLessThan(4);
    expect(on.mock.calls.length).toBe(2);
    expect([row(), said()]).toEqual([0, 'A']);
  });
  it('a press held while it goes back drags from where it is', () => {
    const on = vi.fn();
    refused(W({ onChange: on }), on);
    press(100); run(400);
    const from = row(); expect(from).toBeLessThan(1);
    move(96);
    expect(Math.abs(row() - from)).toBeLessThan(0.3);
    move(31);   /* 69 px in all, less the threshold */
    expect(row()).toBeCloseTo(from + 66 / H, 5);
    run(200); up(31); run(3000);
    expect(row()).toBe(0);
  });
  it('a key’s row refused and taken away, the wheel disabled: it goes to no other row', () => {
    const on = vi.fn(), ui = (off: boolean, gone = false) => W({ options: options.map((o) => ({ ...o, disabled: gone && o.value === 'B' })), disabled: off, onChange: on }), view = mount(ui(false));
    fireEvent.keyDown(wheel(), { key: 'ArrowUp' });
    view.rerender(ui(false, true));
    for (let i = 0; i < 200 && row() < 1.3; i++) act(() => { vi.advanceTimersByTime(8); });   /* sent on to C */
    expect(row()).toBeLessThan(2);
    view.rerender(ui(true, true)); view.rerender(ui(false, true)); run(3000);
    expect(on.mock.calls).toEqual([['B']]);
    expect([row(), said()]).toEqual([0, 'A']);
  });
  it('no row can be chosen: the wheel stays where the hand left it, as nothing was asked', () => {
    const on = vi.fn();
    mount(W({ options: options.map((o) => ({ ...o, disabled: true })), onChange: on }));
    press(100); move(60); move(28); up(28); run(3000);
    expect(row()).toBeGreaterThan(0);
    expect(on).not.toHaveBeenCalled();
  });
  it('one it takes later is followed then', () => {
    const on = vi.fn(), view = mount(W({ onChange: on }));
    fireEvent.click(wheel().children[2]); run(3000);
    expect([row(), said()]).toEqual([0, 'A']);
    view.rerender(W({ onChange: on, value: 'C' })); run(3000);
    expect([row(), said()]).toEqual([2, 'C']);
    expect(on).toHaveBeenCalledTimes(1);
  });
});

describe('hidden in the middle of a turn (R-324)', () => {
  it.each([['a drag', () => { press(100); move(60); move(28); }, () => up(28)], ['a finger', () => { fireEvent.touchStart(wheel()); wheel().scrollTop = 70; fireEvent.scroll(wheel()); }, () => {}], ['a click', () => { fireEvent.click(wheel().children[3]); run(40); }, () => {}]])('%s: shown again, it is on the value and follows it', async (_, turn, release) => {
    const on = vi.fn();
    let show!: () => void, shown = false;
    const Wait = ({ on: p }: { on: Promise<void> | null }) => { if (p && !shown) throw p; return null; };
    const ui = (p: Promise<void> | null, value = 'A') => <Suspense fallback="wait"><Wait on={p} />{W({ value, onChange: on })}</Suspense>;
    const view = mount(ui(null));
    turn();
    const wait = new Promise<void>((r) => { show = r; });
    await act(async () => { view.rerender(ui(wait)); });
    release(); run(1000);
    await act(async () => { shown = true; show(); await wait; });
    run(1000);
    expect([row(), said()]).toEqual([0, 'A']);
    await act(async () => { view.rerender(ui(null, 'D')); }); run(3000);
    expect([row(), said()]).toEqual([3, 'D']);
    expect(on).not.toHaveBeenCalled();
  });
});

it('a drag let go while an app’s own tab hides it chooses nothing', () => {
  const on = vi.fn();
  mount(W({ value: 'C', onChange: on })); run(1000);
  press(100); move(60);
  const shown = wheel().getClientRects;
  wheel().getClientRects = () => [] as unknown as DOMRectList;
  wheel().style.display = 'none'; wheel().scrollTop = 0;   /* with no box its place reads 0 */
  up(60); run(3000);
  wheel().getClientRects = shown; wheel().style.display = '';
  expect(on).not.toHaveBeenCalled();
});

describe('disabled in the middle of a turn (R-325)', () => {
  const both = { 'by itself': (disabled: boolean, on: () => void) => W({ disabled, onChange: on }), 'by its group': (disabled: boolean, on: () => void) => <WheelGroup disabled={disabled}>{W({ onChange: on })}</WheelGroup> };
  describe.each(Object.entries(both))('%s', (_, ui) => {
    it('a drag: it goes back, and neither the moves nor the release count', () => {
      const on = vi.fn(), view = mount(ui(false, on));
      press(100); move(60); move(28);
      view.rerender(ui(true, on));
      move(0); up(0); run(3000);
      expect([row(), said()]).toEqual([0, 'A']);
      expect(on).not.toHaveBeenCalled();
      view.rerender(ui(false, on)); run(1000);
      fireEvent.click(wheel().children[1]); run(3000);
      expect(on.mock.calls).toEqual([['B']]);
    });
    it('from within its own onChange, at once: the way back tells nothing', () => {
      let off = false, draw = () => {};
      const on = vi.fn(() => { off = true; flushSync(draw); });
      const Own = () => { const [, n] = useState(0); draw = () => n((x) => x + 1); return ui(off, on); };
      mount(<Own />);
      fireEvent.click(wheel().children[3]);
      for (let i = 0; i < 60 && !on.mock.calls.length; i++) run(40);
      run(40); off = false; act(() => draw()); run(3000);
      expect(on).toHaveBeenCalledTimes(1);
      expect([row(), said()]).toEqual([0, 'A']);
    });
    it('a press that has not moved yet', () => {
      const on = vi.fn(), view = mount(ui(false, on));
      press(100);
      view.rerender(ui(true, on)); move(60); move(28);
      expect(row()).toBe(0);
      view.rerender(ui(false, on)); move(10); up(10); run(3000);
      expect([row(), said()]).toEqual([0, 'A']);
      expect(on).not.toHaveBeenCalled();
    });
    it('a click on its way, and a scroll not settled', () => {
      const on = vi.fn(), view = mount(ui(false, on));
      fireEvent.click(wheel().children[3]); run(40);
      view.rerender(ui(true, on)); run(3000);
      expect([row(), said()]).toEqual([0, 'A']);
      view.rerender(ui(false, on)); run(1000);
      fireEvent.touchStart(wheel()); wheel().scrollTop = 70; fireEvent.scroll(wheel());
      view.rerender(ui(true, on)); run(3000);
      expect([row(), said()]).toEqual([0, 'A']);
      expect(on).not.toHaveBeenCalled();
    });
  });
  it.each([[false, false], [false, true], [true, false], [true, true]])('a value with no row of its own rests on the first one (reduced motion: %s, that row disabled: %s)', (reduced, off) => {
    if (reduced) document.documentElement.setAttribute('data-sg-reduce-motion', 'true');
    const rows = options.map((o, i) => ({ ...o, disabled: off && i === 0 }));
    const on = vi.fn(), ui = (disabled: boolean) => W({ options: rows, value: 'Z', disabled, onChange: on }), view = mount(ui(false));
    fireEvent.wheel(wheel(), { deltaY: 80 }); wheel().scrollTop = 70; fireEvent.scroll(wheel());
    view.rerender(ui(true)); run(2000);
    expect(row()).toBe(0);
    expect(on).not.toHaveBeenCalled();
    document.documentElement.removeAttribute('data-sg-reduce-motion');
  });
  it('a time wheel keeps its time', () => {
    const on = vi.fn(), ui = (disabled: boolean) => <TimeWheel locale="en-GB" value="09:00" onChange={on} disabled={disabled} />;
    vi.useFakeTimers();
    const view = render(ui(false)); hold(wheel(), 24); act(() => { wheel().scrollTop = 9 * H; }); run(400);
    press(100); move(60); move(28);
    view.rerender(ui(true)); up(28); run(3000);
    expect([row(), said()]).toEqual([9, '09']);
    expect(on).not.toHaveBeenCalled();
  });
});
