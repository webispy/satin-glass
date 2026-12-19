/* R-172: each press of a controlled Stepper steps from the value it was given, not from a step its parent did not take */
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { Stepper } from '../src';

afterEach(() => { vi.useRealTimers(); });
const plus = () => screen.getByRole('button', { name: 'Increase n' });
const minus = () => screen.getByRole('button', { name: 'Decrease n' });

describe('a controlled Stepper whose parent keeps the value', () => {
  it('asks for one step from the given value at every press', () => {
    const change = vi.fn();
    render(<Stepper label="n" value={5} onChange={change} />);
    fireEvent.click(plus());
    fireEvent.click(plus());
    fireEvent.click(minus());
    expect(change.mock.calls.map((c) => c[0])).toEqual([6, 6, 4]);
  });
  it('a hold counts from a value the app sets meanwhile', () => {
    vi.useFakeTimers();
    const change = vi.fn();
    const { rerender } = render(<Stepper label="n" value={5} onChange={change} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(200); });
    rerender(<Stepper label="n" value={20} onChange={change} />);
    act(() => { vi.advanceTimersByTime(200 + 80 * 2); });
    rerender(<Stepper label="n" value={50} onChange={change} />);
    act(() => { vi.advanceTimersByTime(80); });
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
    expect(change.mock.calls.map((c) => c[0])).toEqual([21, 22, 51]);
  });
  it('a hold counts from a number it had asked for before, when the app goes back to it', () => {
    vi.useFakeTimers();
    const change = vi.fn();
    const ui = (n: number) => <Stepper label="n" value={n} onChange={change} />;
    const { rerender } = render(ui(5));
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80); }); rerender(ui(6));
    act(() => { vi.advanceTimersByTime(160); });
    rerender(ui(8)); rerender(ui(6));
    act(() => { vi.advanceTimersByTime(80); });
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
    expect(change.mock.calls.map((c) => c[0])).toEqual([6, 7, 8, 7]);
  });
  it('a hold counts from a value the app commits while it is asked', () => {
    vi.useFakeTimers();
    const change = vi.fn();
    function App() { const [n, setN] = useState(5); return <Stepper label="n" value={n} onChange={(x) => { change(x); flushSync(() => setN(x === 6 ? 10 : x)); }} />; }
    render(<App />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
    expect(change.mock.calls.map((c) => c[0])).toEqual([6, 11]);
  });
  it('a hold whose parent answers late does not ask twice for a step', () => {
    vi.useFakeTimers();
    const change = vi.fn();
    const { rerender } = render(<Stepper label="n" value={5} onChange={change} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    rerender(<Stepper label="n" value={6} onChange={change} />);
    act(() => { vi.advanceTimersByTime(80); });
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
    expect(change.mock.calls.map((c) => c[0])).toEqual([6, 7, 8]);
  });
  it('a hold its parent took only in part says the number it stands at once let go', async () => {
    vi.useFakeTimers();
    function App() { const [n, setN] = useState(5); return <Stepper label="n" value={n} onChange={(x) => { if (x <= 6) setN(x); }} />; }
    const { container } = render(<App />);
    const number = () => container.querySelector('.sg-stepper__value > span:not([aria-hidden])')!;
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
    const before = number();
    expect(before.textContent).toBe('6');
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    /* put in again (another element, with the same number), so the live region says it */
    expect(number()).not.toBe(before);
    expect(number().textContent).toBe('6');
  });
  it('still counts on through a hold, step after step', () => {
    vi.useFakeTimers();
    const change = vi.fn();
    render(<Stepper label="n" value={5} onChange={change} />);
    fireEvent.pointerDown(plus(), { pointerType: 'mouse', button: 0, buttons: 1 });
    act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
    fireEvent.pointerUp(plus(), { pointerType: 'mouse', button: 0 });
    expect(change.mock.calls.map((c) => c[0])).toEqual([6, 7, 8]);
    /* the next press starts again from the value given */
    fireEvent.click(plus(), { detail: 0 });
    expect(change.mock.calls.at(-1)![0]).toBe(6);
  });
});
