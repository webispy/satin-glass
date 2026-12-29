/* A Stepper's button at its limit keeps the focus (#805, R-473). It was natively disabled there, so the press that
   reached the limit dropped the focus to the page and a keyboard user lost their place. It is aria-disabled now, and
   its presses do nothing. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Stepper } from '../src';

afterEach(() => { vi.useRealTimers(); });
const button = (name: string) => screen.getByRole('button', { name: `${name} n` }) as HTMLButtonElement;
const plus = () => button('Increase'), minus = () => button('Decrease');
const region = () => document.querySelector('.sg-stepper__value')!;
const current = () => region().querySelector(':scope > span:not([data-leave])')!;
const state = (b: HTMLButtonElement) => [b.disabled, b.getAttribute('aria-disabled')];
const OFF = [false, 'true'], ON = [false, null];
const key = (b: HTMLElement) => fireEvent.click(b, { detail: 0 });
const down = (b: HTMLElement) => fireEvent.pointerDown(b, { pointerType: 'mouse', button: 0, buttons: 1 });
/* the end of a mouse press: the click comes after the release */
const up = (b: HTMLElement) => { fireEvent.pointerUp(b, { pointerType: 'mouse', button: 0 }); fireEvent.click(b, { detail: 1 }); };
const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

describe('a Stepper button at its limit', () => {
  it.each([['Enter', 'max', '{Enter}', plus, 9, 10], ['Space', 'max', ' ', plus, 9, 10], ['Enter', 'min', '{Enter}', minus, 1, 0], ['Space', 'min', ' ', minus, 1, 0]] as const)('%s that reaches %s keeps the focus, and one more press changes nothing', async (_, _at, k, b, from, to) => {
    const change = vi.fn(), around = vi.fn();
    render(<div onClick={around}><Stepper label="n" defaultValue={from} min={0} max={10} onChange={change} /></div>);
    act(() => b().focus());
    await userEvent.keyboard(k);
    expect(document.activeElement).toBe(b());
    expect(state(b())).toEqual(OFF);
    expect(change.mock.calls).toEqual([[to]]);
    change.mockClear(); around.mockClear();
    const number = current();
    await userEvent.keyboard(k); down(b()); up(b());
    expect(change).not.toHaveBeenCalled();
    expect(around).not.toHaveBeenCalled();   /* as from a disabled button: no click */
    expect(current()).toBe(number);   /* the same element: neither rolled nor said again */
    expect(document.activeElement).toBe(b());
  });
  it('a value given from outside reaches and leaves the limit under the focus', () => {
    const change = vi.fn(), ui = (v: number) => <Stepper label="n" value={v} max={10} onChange={change} />;
    const { rerender } = render(ui(5));
    act(() => plus().focus());
    rerender(ui(10));
    expect([document.activeElement === plus(), ...state(plus())]).toEqual([true, ...OFF]);
    key(plus()); expect(change).not.toHaveBeenCalled();
    rerender(ui(9));
    expect([document.activeElement === plus(), ...state(plus())]).toEqual([true, ...ON]);
    key(plus()); expect(change.mock.calls).toEqual([[10]]);
  });
  it('min and max the same: neither steps, both are tab stops', () => {
    const change = vi.fn();
    render(<Stepper label="n" min={3} max={3} onChange={change} />);
    for (const b of [minus(), plus()]) {
      expect([...state(b), b.tabIndex]).toEqual([...OFF, 0]);
      key(b);
    }
    expect(change).not.toHaveBeenCalled();
  });
  it('disabled as a whole, or in a disabled fieldset, it stays natively disabled', () => {
    const { rerender } = render(<Stepper label="n" defaultValue={10} max={10} disabled />);
    for (const b of [minus(), plus()]) expect(state(b)).toEqual([true, null]);
    rerender(<fieldset disabled><Stepper label="n" defaultValue={10} max={10} /></fieldset>);
    for (const b of [minus(), plus()]) expect(b.matches(':disabled')).toBe(true);
  });
});

describe('a hold and the limit', () => {
  it('stops there: the release adds nothing, and the number is said once', async () => {
    vi.useFakeTimers();
    const change = vi.fn();
    render(<Stepper label="n" defaultValue={0} max={3} onChange={change} />);
    act(() => plus().focus());
    down(plus()); pass(400 + 80 * 2);
    expect(region().getAttribute('aria-live')).toBe('off');
    pass(80);
    expect([region().getAttribute('aria-live'), current().textContent, document.activeElement === plus()]).toEqual(['polite', '3', true]);
    const rolled = current();
    up(plus());   /* neither the release nor its click cancels the number said again */
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    const said = current();
    expect([said !== rolled, said.textContent, said.hasAttribute('data-roll')]).toEqual([true, '3', false]);
    pass(2000); down(plus()); pass(2000); up(plus());
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect([current() === said, change.mock.calls]).toEqual([true, [[1], [2], [3]]]);
  });
  it.each([['before it repeats', 200, []], ['before its first step', 440, []], ['while it repeats', 480, [[6]]]] as const)('the app gives the limit %s: no further step, the release included', async (_, at, asked) => {
    vi.useFakeTimers();
    const change = vi.fn(), ui = (v: number) => <Stepper label="n" value={v} max={10} onChange={change} />;
    const { rerender } = render(ui(5));
    down(plus()); pass(at);
    rerender(ui(10));
    const given = current();
    await act(async () => { await vi.advanceTimersByTimeAsync(1000); });
    /* a hold that had not stepped says nothing more: the number is said by its own roll */
    expect([region().getAttribute('aria-live'), current() === given]).toEqual(['polite', !asked.length]);
    rerender(ui(7));   /* off the limit again, the button still down */
    pass(1000); up(plus());
    expect(change.mock.calls).toEqual(asked);
    fireEvent.click(plus(), { detail: 1 });   /* a press of its own steps */
    expect(change.mock.calls).toEqual([...asked, [8]]);
  });
  it('at the limit when it would start to repeat, a hold is over, though the app then leaves the limit', () => {
    vi.useFakeTimers();
    const change = vi.fn(), ui = (v: number) => <Stepper label="n" value={v} max={10} onChange={change} />;
    const { rerender } = render(ui(5));
    down(plus()); pass(200); rerender(ui(10)); pass(220); rerender(ui(7));
    pass(1000); up(plus());
    expect(change).not.toHaveBeenCalled();
  });
  it.each([[300, 80], [500, 20]])('at the limit for a moment only (%i ms in), between two looks of its timers, a hold is over all the same', (at, more) => {
    vi.useFakeTimers();
    const change = vi.fn(), ui = (v: number, max = 10) => <Stepper label="n" value={v} max={max} onChange={change} />;
    const { rerender } = render(ui(5));
    down(plus()); pass(at);
    const asked = change.mock.calls.length;
    rerender(ui(10)); pass(more); rerender(ui(7)); pass(1000);
    expect(region().getAttribute('aria-live')).toBe('polite');
    up(plus());
    expect(change).toHaveBeenCalledTimes(asked);
    down(plus()); pass(at); rerender(ui(7, 7)); pass(more); rerender(ui(7, 10));   /* the limit moved to it, and back */
    const then = change.mock.calls.length;
    pass(1000); up(plus());
    expect(change).toHaveBeenCalledTimes(then);
  });
});

describe('a press begun at the limit, which moves before its release', () => {
  const ui = (max: number, change: () => void, around: () => void, min = 5) => <div onClick={around}><Stepper label="n" value={5} min={min} max={max} onChange={change} /></div>;
  it('Space: its release does nothing, and the next one steps', async () => {
    const change = vi.fn(), around = vi.fn(), user = userEvent.setup();
    const { rerender } = render(ui(5, change, around));
    act(() => plus().focus());
    await user.keyboard('{ >}'); rerender(ui(9, change, around)); await user.keyboard('{/ }');
    expect([change.mock.calls, around.mock.calls.length]).toEqual([[], 0]);
    await user.keyboard(' ');
    expect(change.mock.calls).toEqual([[6]]);
  });
  it('Enter held: its repeats do not step either', () => {
    const change = vi.fn(), around = vi.fn();
    const { rerender } = render(ui(5, change, around));
    expect(fireEvent.keyDown(plus(), { key: 'Enter' })).toBe(false);   /* its default, the click, is prevented */
    rerender(ui(9, change, around));
    expect(fireEvent.keyDown(plus(), { key: 'Enter', repeat: true })).toBe(false);
    fireEvent.keyUp(plus(), { key: 'Enter' });
    expect(fireEvent.keyDown(plus(), { key: 'Enter' })).toBe(true);
  });
  it('a pointer: its click reaches nothing, and the next one steps', () => {
    const change = vi.fn(), around = vi.fn();
    const { rerender } = render(ui(5, change, around));
    down(plus()); rerender(ui(9, change, around)); up(plus());
    expect([change.mock.calls, around.mock.calls.length]).toEqual([[], 0]);
    down(plus()); up(plus());
    expect([change.mock.calls, around.mock.calls.length]).toEqual([[[6]], 1]);
  });
  it('a second finger\'s, while the first holds the other button', () => {
    vi.useFakeTimers();
    const change = vi.fn(), around = vi.fn();
    const { rerender } = render(ui(9, change, around));
    fireEvent.pointerDown(plus(), { pointerId: 1, pointerType: 'touch', button: 0 }); pass(100);
    fireEvent.pointerDown(minus(), { pointerId: 2, pointerType: 'touch', button: 0 });
    rerender(ui(9, change, around, 0)); pass(100);
    fireEvent.pointerUp(minus(), { pointerId: 2, pointerType: 'touch', button: 0 }); fireEvent.click(minus(), { detail: 1 });
    expect([change.mock.calls, around.mock.calls.length]).toEqual([[], 0]);
    pass(280);   /* the first finger's hold goes on */
    expect(change.mock.calls).toEqual([[6]]);
  });
  it('a click with no press before it (a script\'s) goes by the limit as it is', () => {
    const change = vi.fn(), around = vi.fn();
    const { rerender } = render(ui(5, change, around));
    plus().click(); rerender(ui(9, change, around));
    expect(change).not.toHaveBeenCalled();
    act(() => plus().click());
    expect(change.mock.calls).toEqual([[6]]);
  });
});
