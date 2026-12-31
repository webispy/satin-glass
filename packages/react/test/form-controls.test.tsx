/* Regression tests for form-control fixes: disabled pickers that submitted, Slider's range and stale closures,
   Stepper's extra step after a hold, Combobox reconciling its text and active option, DateRangePicker's late close,
   the empty year grid, Select's Tab and Space, wheel type-ahead (Korean initial consonants too), a wheel's value for
   assistive technology, the time picker's untouched draft and first focus, a kept indeterminate, the double dim,
   Banner's double dismiss, FilterBar's focus after clearing, compact Pagination's current page, and useBridge
   set-ups. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, createEvent, waitFor, act } from '@testing-library/react';
import { Activity, Suspense, useState } from 'react';
import * as core from '@satin-glass/core';
import {
  Select, DatePicker, DateRangePicker, TimePicker, TimeWheel, Combobox, Slider, Stepper, Calendar, Wheel, Checkbox, Banner, FilterBar,
  Pagination, TabBar, Tab, Tabs, Button, ThemeProvider, createTheme, RangeCalendar, Glass,
} from '../src';

vi.mock('@satin-glass/core', async (orig) => {
  const actual = await orig<typeof import('@satin-glass/core')>();
  return { ...actual, createBridge: vi.fn(actual.createBridge), createOverflowStrip: vi.fn(actual.createOverflowStrip), attachLight: vi.fn(actual.attachLight) };
});

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const fruit = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }, { value: 'c', label: 'Cherry' }];

describe('disabled pickers submit nothing', () => {
  it('Select, DatePicker, DateRangePicker and TimePicker leave the form data, as Combobox does', () => {
    const d = new Date(2026, 0, 5), r = { start: new Date(2026, 0, 5), end: new Date(2026, 0, 8) };
    const fields = (disabled: boolean) => (
      <form data-testid={disabled ? 'off' : 'on'}>
        <Select aria-label="s" name="s" options={fruit} defaultValue="a" disabled={disabled} />
        <DatePicker aria-label="d" name="d" defaultValue={d} disabled={disabled} />
        <DateRangePicker aria-label="r" name="r" defaultValue={r} disabled={disabled} />
        <TimePicker aria-label="t" name="t" defaultValue="09:30" disabled={disabled} />
        <Combobox aria-label="c" name="c" options={fruit} defaultValue="a" disabled={disabled} />
      </form>
    );
    render(<>{fields(false)}{fields(true)}</>);
    const on = new FormData(screen.getByTestId('on') as HTMLFormElement), off = new FormData(screen.getByTestId('off') as HTMLFormElement);
    expect([...on.keys()].sort()).toEqual(['c', 'd', 'r', 's', 't']);
    expect([...off.keys()]).toEqual([]);
  });
});

describe('Slider', () => {
  /* a drag cut short by a new `disabled` (a save started by onChange): the thumb lets go of the finger, so a later
     value moves it (it stayed where the finger was, tracking) */
  it('a drag taken down by a prop change lets go of the finger', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 300, bottom: 20, width: 300, height: 20, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    try {
      const { rerender } = render(<Slider aria-label="x" defaultValue={50} />);
      const s = screen.getByRole('slider');
      const ev = (type: string, x: number, el: EventTarget = window) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 10 }));
      act(() => { ev('pointerdown', 150, s); for (let x = 160; x <= 270; x += 10) ev('pointermove', x); });
      rerender(<Slider aria-label="x" defaultValue={50} disabled />);
      rerender(<Slider aria-label="x" defaultValue={50} />);
      fireEvent.keyDown(s, { key: 'Home' });
      expect(s.getAttribute('aria-valuenow')).toBe('0');
      await waitFor(() => expect(parseFloat(s.style.getPropertyValue('--_pos'))).toBeLessThan(1), { timeout: 3000 });
      act(() => { ev('pointerup', 270); });
    } finally { width.mockRestore(); rect.mockRestore(); }
  });
  it('starts at min when min > 0, and shows a given value within the range', () => {
    const { rerender } = render(<Slider aria-label="x" min={10} max={20} />);
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('10');
    rerender(<Slider aria-label="x" min={10} max={20} value={50} />);
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('20');
  });
  it('starts at min when min < 0 (the default is min, not 0 clamped into the range)', () => {
    render(<Slider aria-label="x" min={-10} max={20} />);
    const s = screen.getByRole('slider');
    expect(s.getAttribute('aria-valuenow')).toBe('-10');
    expect(s.closest('.sg-slider')!.querySelector('.sg-slider__bubble')!.textContent).toBe('-10');
  });
  it('places the thumb by the current range when resized after min / max change', () => {
    const seen: ResizeObserverCallback[] = [];
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { constructor(cb: ResizeObserverCallback) { seen.push(cb); } observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    try {
      const { rerender } = render(<Slider aria-label="x" value={50} min={0} max={100} />);
      const s = screen.getByRole('slider');
      rerender(<Slider aria-label="x" value={50} min={50} max={150} />);
      Object.defineProperty(s, 'clientWidth', { value: 200, configurable: true });
      act(() => seen.forEach((cb) => cb([], {} as ResizeObserver)));
      expect(s.style.getPropertyValue('--_pos')).toBe('0.00px');   /* 50 on 50..150 is the start (100px before) */
    } finally { globalThis.ResizeObserver = RO; }
  });
  it('a step that is not a positive finite number is treated as 1: the keys still move it and the value stays a number (#395, L3)', () => {
    const { rerender } = render(<Slider aria-label="x" defaultValue={5} min={0} max={10} step={0} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(s.getAttribute('aria-valuenow')).toBe('6');
    rerender(<Slider aria-label="x" defaultValue={5} min={0} max={10} step={-2} />);
    fireEvent.keyDown(s, { key: 'ArrowLeft' });
    expect(s.getAttribute('aria-valuenow')).toBe('5');
    rerender(<Slider aria-label="x" defaultValue={5} min={0} max={10} step={NaN} />);
    fireEvent.keyDown(s, { key: 'PageUp' });
    expect(s.getAttribute('aria-valuenow')).toBe('6');
    rerender(<Slider aria-label="x" defaultValue={5} min={0} max={10} step={Infinity} />);
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(s.getAttribute('aria-valuenow')).toBe('7');
  });
  it('calls the latest onChangeEnd after a drag', () => {
    const first = vi.fn(), latest = vi.fn();
    const { rerender } = render(<Slider aria-label="x" defaultValue={30} onChangeEnd={first} />);
    rerender(<Slider aria-label="x" defaultValue={30} onChangeEnd={latest} />);
    const s = screen.getByRole('slider');
    fireEvent.pointerDown(s, { pointerId: 1, button: 0, clientX: 0, pointerType: 'mouse' });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 0, pointerType: 'mouse' });
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });
});

describe('Stepper', () => {
  const shown = () => document.querySelector('.sg-stepper__value > [data-roll], .sg-stepper__value > span:last-child')!.textContent;
  it('a value or defaultValue outside min..max shows as the nearest limit, and steps from there (#395, L3)', () => {
    const { unmount } = render(<Stepper label="n" min={1} max={5} />);
    expect(shown()).toBe('1');
    expect(screen.getByRole('button', { name: 'Decrease n' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Increase n' }), { detail: 0 });
    expect(shown()).toBe('2');
    unmount();
    const change = vi.fn();
    render(<Stepper label="m" value={9} max={5} onChange={change} />);
    expect(shown()).toBe('5');
    expect(screen.getByRole('button', { name: 'Increase m' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease m' }), { detail: 0 });
    expect(change).toHaveBeenCalledWith(4);
  });
  it('a step that is not a positive finite number is treated as 1 (#395, L3)', () => {
    render(<Stepper label="n" step={0} />);
    fireEvent.click(screen.getByRole('button', { name: 'Increase n' }), { detail: 0 });
    expect(shown()).toBe('1');
  });
  it('a hold is announced once, where it stops; a single press each time (#395, L6)', async () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    const plus = screen.getByRole('button', { name: 'Increase n' });
    const region = document.querySelector('.sg-stepper__value')!;
    const current = () => region.querySelector(':scope > span:not([data-leave])')!;
    expect(document.querySelectorAll('.sg-stepper [aria-live]')).toHaveLength(1);
    expect(region.getAttribute('aria-live')).toBe('polite');
    fireEvent.pointerDown(plus);
    act(() => { vi.advanceTimersByTime(400 + 80 * 4); });
    expect(shown()).toBe('4');
    expect(region.getAttribute('aria-live')).toBe('off');
    const before = current();
    fireEvent.pointerUp(plus);
    expect(region.getAttribute('aria-live')).toBe('polite');
    await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(1); });
    /* put in again, unrolled, in a later commit: a live region says what is added to it */
    expect(current()).not.toBe(before);
    expect(current().textContent).toBe('4');
    expect(current().hasAttribute('data-roll')).toBe(false);
    fireEvent.click(plus, { detail: 1 });
    expect(shown()).toBe('4');
    fireEvent.click(plus, { detail: 0 });
    expect(current().textContent).toBe('5');
    expect(current().getAttribute('data-roll')).toBe('up');
  });
  it('a hold that reaches a limit ends there, and the next tap on the other button counts (#395, L6)', async () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} max={2} />);
    const plus = screen.getByRole('button', { name: 'Increase n' }), minus = screen.getByRole('button', { name: 'Decrease n' });
    fireEvent.pointerDown(plus);
    act(() => { vi.advanceTimersByTime(400 + 80 * 5); });
    expect(shown()).toBe('2');
    expect(plus.getAttribute('aria-disabled')).toBe('true');
    expect(document.querySelector('.sg-stepper__value')!.getAttribute('aria-live')).toBe('polite');
    fireEvent.pointerDown(minus); fireEvent.pointerUp(minus); fireEvent.click(minus, { detail: 1 });
    expect(shown()).toBe('1');
  });
  it('hidden by a Suspense fallback mid-hold and shown again: not held, and no step while hidden', async () => {
    vi.useFakeTimers();
    let wake: () => void = () => {};
    const gate = { p: null as Promise<void> | null };
    const Gate = () => { if (gate.p) throw gate.p; return null; };
    const change = vi.fn();
    const ui = () => <Suspense fallback={<i>…</i>}><Stepper label="n" defaultValue={0} onChange={change} /><Gate /></Suspense>;
    const { rerender } = render(ui());
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Increase n' }));
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    expect(document.querySelector('.sg-stepper__value')!.getAttribute('aria-live')).toBe('off');
    gate.p = new Promise<void>((r) => { wake = r; });
    rerender(ui());
    const calls = change.mock.calls.length;
    act(() => { vi.advanceTimersByTime(80 * 5); });
    expect(change.mock.calls.length).toBe(calls);
    gate.p = null; wake();
    await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(1); });
    rerender(ui());
    expect(document.querySelector('.sg-stepper__value')!.getAttribute('aria-live')).toBe('polite');
  });
  it('hidden mid-hold and shown again, it is not held (#395, L6)', () => {
    vi.useFakeTimers();
    const ui = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Stepper label="n" defaultValue={0} /></Activity>;
    const { rerender } = render(ui('visible'));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Increase n' }));
    act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
    expect(document.querySelector('.sg-stepper__value')!.getAttribute('aria-live')).toBe('off');
    rerender(ui('hidden'));
    const at = shown();
    act(() => { vi.advanceTimersByTime(80 * 5); });
    expect(shown()).toBe(at);
    rerender(ui('visible'));
    expect(document.querySelector('.sg-stepper__value')!.getAttribute('aria-live')).toBe('polite');
  });
  it('press and hold ends where the release is; a tap and a keyboard click step once', () => {
    vi.useFakeTimers();
    render(<Stepper label="n" defaultValue={0} />);
    const plus = screen.getByRole('button', { name: 'Increase n' });
    const value = () => document.querySelector('.sg-stepper__value > [data-roll], .sg-stepper__value > span:last-child')!.textContent;
    fireEvent.pointerDown(plus);
    act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
    expect(value()).toBe('3');
    fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
    expect(value()).toBe('3');
    fireEvent.pointerDown(plus); fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
    expect(value()).toBe('4');
    fireEvent.click(plus, { detail: 0 });
    expect(value()).toBe('5');
  });
  describe('disabled (#565)', () => {
    const btns = () => [screen.getByRole('button', { name: 'Decrease n' }), screen.getByRole('button', { name: 'Increase n' })] as HTMLButtonElement[];
    it('disables both buttons, says so on the group, and calls no onChange; left out, nothing changes', () => {
      const change = vi.fn();
      const { rerender } = render(<Stepper label="n" value={3} onChange={change} disabled />);
      const group = screen.getByRole('group', { name: 'n' });
      expect(btns().map((b) => b.disabled)).toEqual([true, true]);
      expect(group.getAttribute('aria-disabled')).toBe('true');
      expect(group.hasAttribute('data-disabled')).toBe(true);
      expect(shown()).toBe('3');
      for (const b of btns()) { fireEvent.pointerDown(b); fireEvent.click(b, { detail: 0 }); }
      expect(change).not.toHaveBeenCalled();
      rerender(<Stepper label="n" value={3} onChange={change} />);
      expect(btns().map((b) => b.disabled)).toEqual([false, false]);
      expect(group.hasAttribute('aria-disabled')).toBe(false);
      expect(group.hasAttribute('data-disabled')).toBe(false);
    });
    it('an app\'s own aria-disabled is passed on as before, and neither dims nor disables it', () => {
      render(<Stepper label="n" aria-disabled="true" />);
      const group = screen.getByRole('group', { name: 'n' });
      expect(group.getAttribute('aria-disabled')).toBe('true');
      expect(group.hasAttribute('data-disabled')).toBe(false);
      expect(btns().map((b) => b.disabled)).toEqual([false, false]);
    });
    it('disabled mid-hold: the repeat stops, the number is said once, and re-enabled before the release, the release is no step', async () => {
      vi.useFakeTimers();
      const change = vi.fn();
      const ui = (disabled: boolean) => <Stepper label="n" defaultValue={0} onChange={change} disabled={disabled} />;
      const { rerender } = render(ui(false));
      const [, plus] = btns();
      const region = document.querySelector('.sg-stepper__value')!;
      fireEvent.pointerDown(plus);
      act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
      expect(shown()).toBe('3');
      expect(region.getAttribute('aria-live')).toBe('off');
      /* each number put into the live region from here: the replay, once */
      const added: string[] = [];
      const mo = new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (!(n as Element).hasAttribute?.('data-leave')) added.push(n.textContent ?? ''); });
      mo.observe(region, { childList: true });
      rerender(ui(true));
      expect(region.getAttribute('aria-live')).toBe('polite');
      act(() => { vi.advanceTimersByTime(80 * 5); });
      expect(shown()).toBe('3');
      rerender(ui(false));
      /* the release after the stepper was disabled and enabled again: not one more step, and the replay stands */
      fireEvent.pointerLeave(plus); fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(1); });
      expect(shown()).toBe('3');
      const current = region.querySelector(':scope > span:not([data-leave])')!;
      expect(current.textContent).toBe('3');
      expect(current.hasAttribute('data-roll')).toBe(false);
      await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(100); });
      mo.disconnect();
      expect(added).toEqual(['3']);
      expect(change).toHaveBeenLastCalledWith(3);
      /* a fresh tap counts */
      fireEvent.pointerDown(plus); fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      expect(shown()).toBe('4');
    });
    it('disabled before the hold repeats: no step at all, and the next tap counts', () => {
      vi.useFakeTimers();
      const ui = (disabled: boolean) => <Stepper label="n" defaultValue={0} disabled={disabled} />;
      const { rerender } = render(ui(false));
      const [, plus] = btns();
      fireEvent.pointerDown(plus);
      act(() => { vi.advanceTimersByTime(200); });
      rerender(ui(true));
      act(() => { vi.advanceTimersByTime(1000); });
      rerender(ui(false));
      fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      expect(shown()).toBe('0');
      fireEvent.pointerDown(plus); fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      expect(shown()).toBe('1');
    });
    it('a keyboard step before the replay: the replay is dropped, the new number is said by its own roll', async () => {
      vi.useFakeTimers();
      render(<Stepper label="n" defaultValue={0} />);
      const [, plus] = btns();
      const region = document.querySelector('.sg-stepper__value')!;
      fireEvent.pointerDown(plus);
      act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
      fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      const added: string[] = [];
      const mo = new MutationObserver((rs) => { for (const r of rs) for (const n of r.addedNodes) if (!(n as Element).hasAttribute?.('data-leave')) added.push(n.textContent ?? ''); });
      mo.observe(region, { childList: true });
      fireEvent.click(plus, { detail: 0 });
      await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(100); });
      mo.disconnect();
      expect(added).toEqual(['3']);
      expect(region.querySelector(':scope > span:not([data-leave])')!.getAttribute('data-roll')).toBe('up');
    });
    it('a fieldset disabled before the repeat and enabled again before the release: no step', () => {
      vi.useFakeTimers();
      render(<fieldset data-testid="fs"><Stepper label="n" defaultValue={0} /></fieldset>);
      const [, plus] = btns();
      const fs = screen.getByTestId('fs') as HTMLFieldSetElement;
      fireEvent.pointerDown(plus);
      fs.disabled = true;
      act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
      fs.disabled = false;
      fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      expect(shown()).toBe('0');
      fireEvent.pointerDown(plus); fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      expect(shown()).toBe('1');
    });
    it('a pointerdown on a disabled button keeps the cancelled press cancelled', () => {
      vi.useFakeTimers();
      const ui = (disabled: boolean) => <Stepper label="n" defaultValue={0} disabled={disabled} />;
      const { rerender } = render(ui(false));
      const [minus, plus] = btns();
      fireEvent.pointerDown(plus);
      act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
      rerender(ui(true));
      fireEvent.pointerDown(minus);
      rerender(ui(false));
      fireEvent.pointerUp(plus); fireEvent.click(plus, { detail: 1 });
      expect(shown()).toBe('2');
    });
    it('a fieldset disabled mid-hold stops the repeat', () => {
      vi.useFakeTimers();
      render(<fieldset data-testid="fs"><Stepper label="n" defaultValue={0} /></fieldset>);
      const [, plus] = btns();
      fireEvent.pointerDown(plus);
      act(() => { vi.advanceTimersByTime(400 + 80 * 2); });
      expect(shown()).toBe('2');
      (screen.getByTestId('fs') as HTMLFieldSetElement).disabled = true;
      act(() => { vi.advanceTimersByTime(80 * 4); });
      expect(shown()).toBe('2');
      expect(document.querySelector('.sg-stepper__value')!.getAttribute('aria-live')).toBe('polite');
    });
  });
});

describe('Combobox', () => {
  const open = () => { const i = screen.getByRole('combobox'); fireEvent.click(i); return i as HTMLInputElement; };
  it('a choice the controlled parent refuses puts back the value’s text, so field and form agree', async () => {
    render(<form data-testid="f"><Combobox aria-label="c" name="c" options={fruit} value="a" onChange={() => {}} /></form>);
    const input = open();
    fireEvent.click(await screen.findByRole('option', { name: 'Banana' }));
    await waitFor(() => expect(input.value).toBe('Apple'));
    expect(new FormData(screen.getByTestId('f') as HTMLFormElement).get('c')).toBe('a');
  });
  it('reports a choice and a clear once, with no extra restore', async () => {
    const text = vi.fn();
    render(<Combobox aria-label="c" options={fruit} onInputChange={text} />);
    open();
    fireEvent.click(await screen.findByRole('option', { name: 'Banana' }));
    await waitFor(() => expect(text).toHaveBeenCalledWith('Banana', 'select'));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    await act(async () => {});
    expect(text.mock.calls).toEqual([['Banana', 'select'], ['', 'clear']]);
  });
  it('new results of the same length keep the active option by value, or start again from the first', async () => {
    const pick = vi.fn();
    const ui = (options: typeof fruit) => <Combobox aria-label="c" filter="none" options={options} onChange={pick} />;
    const { rerender } = render(ui([fruit[0], fruit[1]]));
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'x' } });
    await screen.findByRole('listbox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });   /* Banana */
    rerender(ui([fruit[1], fruit[2]]));
    await waitFor(() => expect(document.getElementById(input.getAttribute('aria-activedescendant')!)!.textContent).toContain('Banana'));
    rerender(ui([fruit[2], fruit[0]]));
    await waitFor(() => expect(document.getElementById(input.getAttribute('aria-activedescendant')!)!.textContent).toContain('Cherry'));
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pick).toHaveBeenCalledWith('c');
  });
  it('results that grow keep the active option by value', async () => {
    const pick = vi.fn();
    const ui = (options: typeof fruit) => <Combobox aria-label="c" filter="none" options={options} onChange={pick} />;
    const { rerender } = render(ui([fruit[0], fruit[1]]));
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'x' } });
    await screen.findByRole('listbox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });   /* Banana */
    rerender(ui(fruit));   /* Cherry appended */
    await act(async () => {});
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pick).toHaveBeenCalledWith('b');
  });
  it('multiple: a chosen option missing from the results that follow makes the first enabled one active', async () => {
    const pick = vi.fn();
    /* results that depend on the text: "c" finds Cherry; the empty text lists a disabled Durian, then Apple */
    function Search() {
      const [t, setT] = useState('');
      const options = t ? [fruit[2]] : [{ value: 'd', label: 'Durian', disabled: true }, fruit[0]];
      return <Combobox aria-label="c" multiple filter="none" options={options} onInputChange={(x) => setT(x)} onChange={pick} />;
    }
    render(<Search />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'c' } });
    await screen.findByRole('option', { name: 'Cherry' });
    fireEvent.keyDown(input, { key: 'Enter' });   /* Cherry, at 0; the text clears and Cherry leaves the list */
    await screen.findByRole('option', { name: 'Apple' });
    await act(async () => {});
    expect(document.getElementById(input.getAttribute('aria-activedescendant')!)!.textContent).toContain('Apple');
  });
  it('opened from the keyboard, new results without the active option make the first one active', async () => {
    const pick = vi.fn();
    const ui = (options: typeof fruit) => <Combobox aria-label="c" filter="none" options={options} onChange={pick} />;
    const { rerender } = render(ui([fruit[0], fruit[1]]));
    const input = screen.getByRole('combobox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });   /* opens on Apple */
    await screen.findByRole('listbox');
    fireEvent.keyDown(input, { key: 'ArrowDown' });   /* Banana */
    rerender(ui([fruit[0], fruit[2]]));
    await act(async () => {});
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(pick).toHaveBeenCalledWith('a');
  });
  it('a controlled value shows its label once the option arrives', async () => {
    const text = vi.fn();
    const { rerender } = render(<Combobox aria-label="c" options={[]} value="b" onInputChange={text} />);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('b');
    rerender(<Combobox aria-label="c" options={fruit} value="b" onInputChange={text} />);
    await waitFor(() => expect(input.value).toBe('Banana'));
    expect(text).toHaveBeenCalledTimes(1);
  });
});

describe('DateRangePicker', () => {
  it('a reopening right after a finished range is not closed by its timer', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    render(<DateRangePicker aria-label="r" defaultMonth={new Date(2026, 0, 1)} />);
    const trigger = screen.getByRole('button', { name: /^r / });
    fireEvent.click(trigger);
    const day = (iso: string) => document.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
    await vi.waitFor(() => expect(day('2026-01-05')).toBeTruthy());
    fireEvent.click(day('2026-01-05')); fireEvent.click(day('2026-01-08'));
    fireEvent.click(trigger); fireEvent.click(trigger);   /* closed and opened again within the delay */
    act(() => { vi.advanceTimersByTime(1000); });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
  });
});

describe('dates the pickers keep', () => {
  it('a year below 100 stays that year, in the calendar and in the field', async () => {
    const v = new Date(2000, 2, 5, 12); v.setFullYear(42);
    const { container } = render(<form><DatePicker aria-label="d" name="d" defaultValue={v} locale="en-US" /></form>);
    expect(container.querySelector<HTMLInputElement>('input[name="d"]')!.value).toBe('0042-03-05');
    /* the calendar builds its days: March 42, not 1942 (the field reads its name, then the date) */
    fireEvent.click(screen.getByRole('button', { name: /^d / }));
    await waitFor(() => expect(document.querySelector('.sg-datepicker-panel [aria-pressed="true"]')).toBeTruthy());
    expect(document.querySelector<HTMLElement>('.sg-datepicker-panel [aria-pressed="true"]')!.dataset.date).toBe('0042-03-05');
    expect(document.querySelector('.sg-datepicker-panel h2')!.textContent).not.toContain('1942');
  });
  it('a range is as long in the field as in its calendar, whatever the times of day', () => {
    const r = { start: new Date(2026, 10, 1, 0), end: new Date(2026, 10, 2, 23) };
    render(<><DateRangePicker aria-label="r" value={r} /><RangeCalendar aria-label="c" value={r} locale="en-US" /></>);
    expect(screen.getByRole('button', { name: /^r / }).textContent).toContain('2 days');
    expect(document.querySelector('.sg-calendar__status')!.textContent).toContain('2 days');
  });
  it('a range calendar calls the onPartial it was last given', () => {
    const a = vi.fn(), b = vi.fn();
    const { rerender } = render(<RangeCalendar aria-label="c" defaultMonth={new Date(2026, 0, 1, 12)} onPartial={a} />);
    rerender(<RangeCalendar aria-label="c" defaultMonth={new Date(2026, 0, 1, 12)} onPartial={b} />);
    fireEvent.click(document.querySelector('[data-date="2026-01-05"]')!);
    expect(a).not.toHaveBeenCalled();
    expect(b).toHaveBeenCalledTimes(1);
  });
  it('going back to the same month leaves focus on the next month\'s button', async () => {
    render(<Calendar aria-label="c" defaultValue={new Date(2026, 2, 5, 12)} locale="en-US" />);
    fireEvent.click(screen.getByRole('button', { name: /Choose a month/ }));
    fireEvent.click(screen.getByRole('option', { name: 'March' }));
    /* the frame its focus is queued in: the user is back on the days */
    await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => r())); });
    const next = screen.getByRole('button', { name: 'Next month' });
    next.focus();
    fireEvent.click(next);
    /* after the frame a refocus would be queued in */
    await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => r())); });
    expect(screen.getByRole('heading').textContent).toBe('April 2026');
    expect(document.activeElement).toBe(next);
  });
});

describe('Calendar year grid', () => {
  it('Enter on an empty year list (min after max) does nothing', () => {
    const pick = vi.fn();
    render(<Calendar aria-label="c" openTo="year" min={new Date(2030, 0, 1)} max={new Date(2020, 0, 1)} onChange={pick} />);
    const list = screen.getAllByRole('listbox').find((l) => l.classList.contains('sg-calendar__cells--scroll'))!;
    /* an error in a React handler is reported to the window, not thrown to the caller */
    const errors: unknown[] = [], onError = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener('error', onError);
    try { fireEvent.keyDown(list, { key: 'Enter' }); } finally { window.removeEventListener('error', onError); }
    expect(errors).toEqual([]);
    expect(pick).not.toHaveBeenCalled();
  });
});

describe('Select', () => {
  it('Tab closes the list even with nothing to choose', async () => {
    render(<Select aria-label="s" options={[{ value: 'x', label: 'X', disabled: true }]} />);
    const cb = screen.getByRole('combobox');
    fireEvent.click(cb);
    await screen.findByRole('listbox');
    fireEvent.keyDown(cb, { key: 'Tab' });
    expect(cb.getAttribute('aria-expanded')).toBe('false');
  });
  it('Space during a type-ahead search is part of it ("new y")', async () => {
    const pick = vi.fn();
    const states = [{ value: 'nj', label: 'New Jersey' }, { value: 'ny', label: 'New York' }, { value: 'nv', label: 'Nevada' }];
    render(<Select aria-label="s" options={states} onChange={pick} />);
    const cb = screen.getByRole('combobox');
    cb.focus();
    for (const key of ['n', 'e', 'w', ' ', 'y']) fireEvent.keyDown(cb, { key });
    expect(pick).not.toHaveBeenCalled();
    expect(document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent).toContain('New York');
    fireEvent.keyDown(cb, { key: 'Enter' });
    expect(pick).toHaveBeenCalledWith('ny');
  });
});

describe('Select type-ahead', () => {
  const activeText = (cb: HTMLElement) => document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent;
  it('a search ends with the list: a letter after closing and reopening starts a new one', async () => {
    /* a stale "n" + "y" would find Nyala; "y" alone finds Yukon */
    render(<Select aria-label="s" options={[{ value: 'nv', label: 'Nevada' }, { value: 'na', label: 'Nyala' }, { value: 'yk', label: 'Yukon' }]} />);
    const cb = screen.getByRole('combobox');
    cb.focus();
    fireEvent.keyDown(cb, { key: 'n' });
    await screen.findByRole('listbox');
    fireEvent.keyDown(cb, { key: 'Escape' });
    await waitFor(() => expect(cb.getAttribute('aria-expanded')).toBe('false'));
    fireEvent.keyDown(cb, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    fireEvent.keyDown(cb, { key: 'y' });
    expect(activeText(cb)).toContain('Yukon');
  });
  it('closed, a search that found nothing is not kept: "z" then "n" finds New York', async () => {
    render(<Select aria-label="s" options={[{ value: 'ny', label: 'New York' }]} />);
    const cb = screen.getByRole('combobox');
    cb.focus();
    fireEvent.keyDown(cb, { key: 'z' });
    expect(cb.getAttribute('aria-expanded')).toBe('false');
    fireEvent.keyDown(cb, { key: 'n' });
    await screen.findByRole('listbox');
    expect(activeText(cb)).toContain('New York');
  });
});

describe('Wheel type-ahead', () => {
  /* a compatibility guard, not a regression test: the literal match already won before the leading-zero reading */
  it('a row as written wins over the leading-zero reading', () => {
    const pick = vi.fn();
    render(<Wheel aria-label="w" options={[{ value: 1, label: '07' }, { value: 2, label: '70' }]} defaultValue={1} onChange={pick} />);
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: '7' });
    expect(pick).toHaveBeenCalledWith(2);
  });
  it('finds a row written with a leading zero by the number alone', () => {
    const pick = vi.fn();
    const hours = Array.from({ length: 24 }, (_, i) => ({ value: i, label: String(i).padStart(2, '0') }));
    render(<Wheel aria-label="h" options={hours} defaultValue={9} onChange={pick} />);
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: '7' });
    expect(pick).toHaveBeenCalledWith(7);
  });
});

describe('Korean initial consonants in type-ahead (Select-1)', () => {
  const activeText = (cb: HTMLElement) => document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent;
  it('a bare consonant finds the option whose first syllable starts with it; repeated, the next one', async () => {
    render(<Select aria-label="지역" options={[{ value: 'seoul', label: '서울' }, { value: 'busan', label: '부산' }, { value: 'bucheon', label: '부천' }, { value: 'daegu', label: '대구' }]} />);
    const cb = screen.getByRole('combobox');
    cb.focus();
    fireEvent.keyDown(cb, { key: 'ㅂ' });
    await screen.findByRole('listbox');
    expect(activeText(cb)).toContain('부산');
    fireEvent.keyDown(cb, { key: 'ㅂ' });
    expect(activeText(cb)).toContain('부천');
  });
  it('a syllable still matches as written, and consonants match syllable by syllable (ㅂ → 부산, ㅂㅊ → 부천)', async () => {
    render(<Select aria-label="지역" options={[{ value: 'daegu', label: '대구' }, { value: 'busan', label: '부산' }, { value: 'bucheon', label: '부천' }]} />);
    const cb = screen.getByRole('combobox');
    cb.focus();
    fireEvent.keyDown(cb, { key: '부' });
    await screen.findByRole('listbox');
    expect(activeText(cb)).toContain('부산');
    fireEvent.keyDown(cb, { key: 'Escape' });
    await waitFor(() => expect(cb.getAttribute('aria-expanded')).toBe('false'));
    fireEvent.keyDown(cb, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    expect(activeText(cb)).toContain('대구');
    fireEvent.keyDown(cb, { key: 'ㅂ' });
    expect(activeText(cb)).toContain('부산');
    fireEvent.keyDown(cb, { key: 'ㅊ' });
    expect(activeText(cb)).toContain('부천');
  });
  it('a leading jamo (ᄌ) and a label written in decomposed jamo match too', () => {
    const pick = vi.fn();
    render(<Wheel aria-label="w" options={[{ value: 0, label: '도보' }, { value: 1, label: '자전거'.normalize('NFD') }]} defaultValue={0} onChange={pick} />);
    fireEvent.keyDown(screen.getByRole('spinbutton'), { key: '\u110c' });
    expect(pick).toHaveBeenCalledWith(1);
  });
  it('a wheel finds 오후 by ㅇㅎ', () => {
    const pick = vi.fn();
    render(<Wheel aria-label="p" options={[{ value: 0, label: '오전' }, { value: 1, label: '오후' }]} defaultValue={0} onChange={pick} />);
    const sb = screen.getByRole('spinbutton');
    fireEvent.keyDown(sb, { key: 'ㅇ' }); fireEvent.keyDown(sb, { key: 'ㅎ' });
    expect(pick).toHaveBeenCalledWith(1);
  });
});

describe('Wheel value for assistive technology (Wheel-2)', () => {
  it('a column of numbers reads the number shown; other columns their row, with the text', () => {
    const minutes = Array.from({ length: 12 }, (_, i) => ({ value: i * 5, label: String(i * 5).padStart(2, '0') }));
    const { unmount } = render(<Wheel aria-label="m" options={minutes} defaultValue={35} />);
    const sb = screen.getByRole('spinbutton');
    expect([sb.getAttribute('aria-valuenow'), sb.getAttribute('aria-valuemin'), sb.getAttribute('aria-valuemax'), sb.getAttribute('aria-valuetext')]).toEqual(['35', '0', '55', '35']);
    unmount();
    const months = Array.from({ length: 12 }, (_, i) => ({ value: i, label: `${i + 1}월` }));
    const { unmount: u2 } = render(<Wheel aria-label="월" options={months} defaultValue={9} />);
    const m = screen.getByRole('spinbutton');
    expect([m.getAttribute('aria-valuenow'), m.getAttribute('aria-valuemin'), m.getAttribute('aria-valuemax'), m.getAttribute('aria-valuetext')]).toEqual(['10', '1', '12', '10월']);
    u2();
    render(<Wheel aria-label="p" options={[{ value: 'am', label: '오전' }, { value: 'pm', label: '오후' }]} defaultValue="pm" />);
    const p = screen.getByRole('spinbutton');
    expect([p.getAttribute('aria-valuenow'), p.getAttribute('aria-valuemin'), p.getAttribute('aria-valuemax'), p.getAttribute('aria-valuetext')]).toEqual(['1', '0', '1', '오후']);
  });
  it('signed whole numbers count; a decimal or grouped number makes the column read its rows', () => {
    const { unmount } = render(<Wheel aria-label="t" options={[-10, -5, 0, 5].map((n) => ({ value: n, label: `${n}°` }))} defaultValue={-5} />);
    const t = screen.getByRole('spinbutton');
    expect([t.getAttribute('aria-valuenow'), t.getAttribute('aria-valuemin'), t.getAttribute('aria-valuemax')]).toEqual(['-5', '-10', '5']);
    unmount();
    render(<Wheel aria-label="x" options={['1', '1.5', '1,000'].map((l) => ({ value: l, label: l }))} defaultValue="1.5" />);
    const x = screen.getByRole('spinbutton');
    expect([x.getAttribute('aria-valuenow'), x.getAttribute('aria-valuemin'), x.getAttribute('aria-valuemax'), x.getAttribute('aria-valuetext')]).toEqual(['1', '0', '2', '1.5']);
  });
});

describe('Wheel keys, as a spinbutton (#301)', () => {
  const opts = (labels: string[], disabled: number[] = []) => labels.map((label, i) => ({ value: i, label, disabled: disabled.includes(i) }));
  const col = () => screen.getByRole('spinbutton');
  it('Up raises the value (the next row down a rising column), Down lowers it; Home and End go to the lowest and highest', () => {
    const on = vi.fn();
    render(<Wheel aria-label="m" options={opts(['00', '05', '10', '15'])} defaultValue={1} onChange={on} />);
    fireEvent.keyDown(col(), { key: 'ArrowUp' });
    expect(on).toHaveBeenLastCalledWith(2);
    fireEvent.keyDown(col(), { key: 'Home' });
    expect(on).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(col(), { key: 'End' });
    expect(on).toHaveBeenLastCalledWith(3);
  });
  it('in a column whose numbers fall (years, newest first), Up goes to the row above, and Home to the last row', () => {
    const on = vi.fn();
    render(<Wheel aria-label="y" options={opts(['2026', '2025', '2024'])} defaultValue={1} onChange={on} />);
    expect(col().getAttribute('aria-valuenow')).toBe('2025');
    fireEvent.keyDown(col(), { key: 'ArrowUp' });
    expect(on).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(col(), { key: 'Home' });
    expect(on).toHaveBeenLastCalledWith(2);
  });
  it('numbers that neither only rise nor only fall are read by the row\'s place, with the text as the value text', () => {
    render(<Wheel aria-label="h" options={opts(['12', '1', '2'])} defaultValue={0} />);
    expect([col().getAttribute('aria-valuenow'), col().getAttribute('aria-valuemin'), col().getAttribute('aria-valuemax'), col().getAttribute('aria-valuetext')]).toEqual(['0', '0', '2', '12']);
  });
  it('a page past the last row that can be chosen stops on it, not short of it (a DatePicker\'s months up to its max)', () => {
    const on = vi.fn();
    render(<Wheel aria-label="m" options={opts(['00', '05', '10', '15', '20', '25'], [4, 5])} defaultValue={1} onChange={on} />);
    fireEvent.keyDown(col(), { key: 'PageUp' });
    expect(on).toHaveBeenLastCalledWith(3);
  });
  it('on a row that has become disabled, a key that raises the value never lowers it', () => {
    const on = vi.fn();
    render(<Wheel aria-label="m" options={opts(['0', '1', '2'], [2])} value={2} onChange={on} />);
    fireEvent.keyDown(col(), { key: 'ArrowUp' });
    expect(on).not.toHaveBeenCalled();
  });
  it('a key with nowhere to go (the end, or only disabled rows beyond) changes nothing', () => {
    const on = vi.fn();
    render(<Wheel aria-label="m" options={opts(['a', 'b', 'c'], [2])} defaultValue={1} onChange={on} />);
    fireEvent.keyDown(col(), { key: 'ArrowUp' });
    fireEvent.keyDown(col(), { key: 'End' });
    expect(on).not.toHaveBeenCalled();
  });
});

describe('Wheel settling springs and scrolls they did not make (#299)', () => {
  it('a mouse-wheel scroll the browser goes on playing once the wheel has begun settling stops the spring, and the wheel lands where the scroll ends', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      render(<Wheel aria-label="m" options={Array.from({ length: 10 }, (_, i) => ({ value: i, label: String(i) }))} defaultValue={2} onChange={on} />);
      const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
      /* jsdom does not scroll: the scroller's position, as the browser would keep it (rows 36 px tall) */
      let top = 72;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 360 });
      /* a notch of the mouse wheel: the browser starts its smooth scroll, then draws nothing for longer than the
         wheel waits before settling (140 ms), so the wheel settles mid-scroll and its spring heads for row 2 */
      fireEvent.wheel(el, { deltaY: 108 });
      top = 80; fireEvent.scroll(el);
      act(() => { vi.advanceTimersByTime(200); });
      expect(Math.abs(top - 72)).toBeLessThan(8);
      /* the browser's scroll goes on to row 5: the hand is still turning, the spring lets go, and the wheel lands there */
      top = 180; fireEvent.scroll(el);
      act(() => { vi.advanceTimersByTime(600); });
      expect(top).toBe(180);
      expect(on).toHaveBeenLastCalledWith(5);
    } finally { vi.useRealTimers(); }
  });
  it('a spring following a controlled value goes on to the newer value when the list is reordered under it', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      const abc = ['a', 'b', 'c'].map((v) => ({ value: v, label: v })), acb = ['a', 'c', 'b', 'd'].map((v) => ({ value: v, label: v }));
      const { rerender } = render(<Wheel aria-label="m" options={abc} value="a" onChange={on} />);
      const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
      let top = 0;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      rerender(<Wheel aria-label="m" options={abc} value="c" onChange={on} />);
      rerender(<Wheel aria-label="m" options={acb} value="b" onChange={on} />);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(top).toBe(72);
      expect(on).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it('a controlled value put back while the key\'s spring is still on its way: the spring goes back with it', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      const abc = ['a', 'b', 'c'].map((v) => ({ value: v, label: v }));
      const { rerender } = render(<Wheel aria-label="m" options={abc} value="a" onChange={on} />);
      const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
      let top = 0;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'ArrowUp' });
      expect(on.mock.calls).toEqual([['b']]);
      rerender(<Wheel aria-label="m" options={abc} value="b" onChange={on} />);
      act(() => { vi.advanceTimersByTime(48); });
      rerender(<Wheel aria-label="m" options={abc} value="a" onChange={on} />);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(top).toBe(0);
      expect(on.mock.calls).toEqual([['b']]);
    } finally { vi.useRealTimers(); }
  });
  it('a key\'s value taken by the app with its row made unchoosable: the spring goes to that row and chooses nothing else', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      const abc = ['a', 'b', 'c'].map((v) => ({ value: v, label: v }));
      const { rerender } = render(<Wheel aria-label="m" options={abc} value="a" onChange={on} />);
      const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
      let top = 0;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'ArrowUp' });
      rerender(<Wheel aria-label="m" options={abc.map((o) => ({ ...o, disabled: o.value === 'b' }))} value="b" onChange={on} />);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(top).toBe(36);
      expect(on.mock.calls).toEqual([['b']]);
    } finally { vi.useRealTimers(); }
  });
  it('a click whose row and the value\'s are both gone from the list does not land on a row that cannot be chosen', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      const abc = ['a', 'b', 'c'].map((v) => ({ value: v, label: v }));
      const xb = [{ value: 'x', label: 'x', disabled: true }, { value: 'b', label: 'b' }];
      const { rerender } = render(<Wheel aria-label="m" options={abc} value="a" onChange={on} />);
      const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
      let top = 0;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      act(() => { vi.advanceTimersByTime(400); });   /* fake clocks start at 0: past the moment after a drag, when a click is not a choice */
      fireEvent.click(el.querySelectorAll<HTMLElement>('.sg-wheel__item')[2]);
      rerender(<Wheel aria-label="m" options={xb} value="a" onChange={on} />);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(on.mock.calls).toEqual([['b']]);   /* the nearest that can be chosen */
      /* none left that can be chosen: the spring stops, choosing nothing */
      on.mockClear();
      rerender(<Wheel aria-label="m" options={abc} value="a" onChange={on} />);
      act(() => { vi.advanceTimersByTime(1000); });
      fireEvent.click(el.querySelectorAll<HTMLElement>('.sg-wheel__item')[2]);
      rerender(<Wheel aria-label="m" options={xb.map((o) => ({ ...o, disabled: true }))} value="a" onChange={on} />);
      act(() => { vi.advanceTimersByTime(1000); });
      expect(on).not.toHaveBeenCalled();
    } finally { vi.useRealTimers(); }
  });
  it('a key\'s spring holds its row through a scroll it did not make (a layout change, say)', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      render(<Wheel aria-label="m" options={Array.from({ length: 10 }, (_, i) => ({ value: i, label: String(i) }))} defaultValue={2} onChange={on} />);
      const el = document.querySelector<HTMLElement>('.sg-wheel__scroller')!;
      let top = 72;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => 360 });
      fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'ArrowUp' });
      expect(on).toHaveBeenLastCalledWith(3);
      act(() => { vi.advanceTimersByTime(32); });
      top = 150; fireEvent.scroll(el);
      act(() => { vi.advanceTimersByTime(800); });
      expect(top).toBe(108);
      expect(on).toHaveBeenLastCalledWith(3);
    } finally { vi.useRealTimers(); }
  });
});

describe('TimePicker draft and first focus', () => {
  it('opened empty and closed by a click outside without turning a wheel, it stays empty (TimePicker-1)', async () => {
    const on = vi.fn();
    render(<><TimePicker aria-label="회의" locale="ko-KR" minuteStep={5} onChange={on} name="meet" /><button type="button">바깥</button></>);
    const field = screen.getByRole('button', { name: /회의/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    /* the untouched draft is not shown as a value: the placeholder stays, as a click outside would leave it (#301) */
    expect(field.textContent).not.toMatch(/\d:\d\d/);
    expect(field.querySelector('.sg-select__placeholder')).not.toBeNull();
    fireEvent.pointerDown(screen.getByRole('button', { name: '바깥' }));
    await waitFor(() => expect(field.getAttribute('aria-expanded')).toBe('false'));
    expect(on).not.toHaveBeenCalled();
    expect((document.querySelector('input[name="meet"]') as HTMLInputElement).value).toBe('');
  });
  it('a turned wheel shows its draft in the field; turned back to where it opened, the placeholder again (#301)', async () => {
    render(<TimePicker aria-label="회의" locale="ko-KR" openTo="09:00" />);
    const field = screen.getByRole('button', { name: /회의/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    const hour = screen.getByRole('spinbutton', { name: '시' });
    fireEvent.keyDown(hour, { key: 'ArrowUp' });
    await waitFor(() => expect(field.textContent).toMatch(/10:00/));
    expect(field.getAttribute('aria-labelledby')).toBeTruthy();
    fireEvent.keyDown(hour, { key: 'ArrowDown' });
    await waitFor(() => expect(field.querySelector('.sg-select__placeholder')).not.toBeNull());
  });
  it('a turned wheel is taken by a click outside', async () => {
    const on = vi.fn();
    render(<><TimePicker aria-label="회의" locale="ko-KR" openTo="09:00" onChange={on} /><button type="button">바깥</button></>);
    fireEvent.click(screen.getByRole('button', { name: /회의/ }));
    await screen.findByRole('dialog');
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: '시' }), { key: 'ArrowUp' });   /* up a value: 9 → 10 */
    fireEvent.pointerDown(screen.getByRole('button', { name: '바깥' }));
    await waitFor(() => expect(on).toHaveBeenCalledWith('10:00'));
  });
  /* jsdom runs no springs: a clicked row stays on its way to the lens until the picker lands it (#600, R-004) */
  const rowsOf = (name: string) => screen.getByRole('spinbutton', { name }).querySelectorAll<HTMLElement>('.sg-wheel__item');
  it('a clicked row still on its way is taken by Done, together with a second wheel clicked at once', async () => {
    const on = vi.fn();
    render(<TimePicker aria-label="Meet" locale="en-US" hour12={false} minuteStep={15} defaultValue="09:30" onChange={on} />);
    fireEvent.click(screen.getByRole('button', { name: /Meet/ }));
    await screen.findByRole('dialog');
    fireEvent.click(rowsOf('Hour')[10]);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(on.mock.calls).toEqual([['10:30']]);
    fireEvent.click(screen.getByRole('button', { name: /Meet/ }));
    await screen.findByRole('dialog');
    fireEvent.click(rowsOf('Hour')[11]);
    fireEvent.click(rowsOf('Minute')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(on.mock.calls).toEqual([['10:30'], ['11:15']]);
  });
  it.each(['outside', 'trigger', 'enter'] as const)('a clicked row still on its way is taken when leaving by %s', async (how) => {
    const on = vi.fn();
    render(<><TimePicker aria-label="Meet" locale="en-US" hour12={false} defaultValue="09:30" onChange={on} /><button type="button">outside</button></>);
    const field = screen.getByRole('button', { name: /Meet/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    fireEvent.click(rowsOf('Hour')[10]);
    if (how === 'outside') fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
    else if (how === 'trigger') fireEvent.click(field);
    else fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'Enter' });
    await waitFor(() => expect(field.getAttribute('aria-expanded')).toBe('false'));
    expect(on.mock.calls).toEqual([['10:30']]);
  });
  it('on a 12-hour clock, the hour, minute and period clicked at once all reach Done', async () => {
    const on = vi.fn();
    render(<TimePicker aria-label="Meet" locale="en-US" hour12 minuteStep={15} defaultValue="09:30" onChange={on} />);
    fireEvent.click(screen.getByRole('button', { name: /Meet/ }));
    await screen.findByRole('dialog');
    fireEvent.click(rowsOf('Hour')[11]);     /* 12 */
    fireEvent.click(rowsOf('Minute')[1]);    /* 15 */
    fireEvent.click(rowsOf('AM/PM')[1]);     /* PM */
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(on.mock.calls).toEqual([['12:15']]);
  });
  it('a key past an off-step minute, then Done at once, takes the row the key went to (its row moved up a place)', async () => {
    const on = vi.fn();
    render(<TimePicker aria-label="Meet" locale="en-US" hour12={false} minuteStep={15} defaultValue="09:20" onChange={on} />);
    fireEvent.click(screen.getByRole('button', { name: /Meet/ }));
    await screen.findByRole('dialog');
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'ArrowUp' });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(on.mock.calls).toEqual([['09:30']]);
  });
  it('a key past an off-step minute while a scroll of the column has not settled, then Done at once, takes the key\'s row', async () => {
    const on = vi.fn();
    render(<TimePicker aria-label="Meet" locale="en-US" hour12={false} minuteStep={15} defaultValue="09:20" onChange={on} />);
    fireEvent.click(screen.getByRole('button', { name: /Meet/ }));
    await screen.findByRole('dialog');
    const el = screen.getByRole('spinbutton', { name: 'Minute' }) as HTMLElement;
    let top = 2 * 36;
    Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
    fireEvent.wheel(el, { deltaY: 4 });
    fireEvent.keyDown(el, { key: 'ArrowUp' });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(on.mock.calls).toEqual([['09:30']]);
  });
  it('a minute dragged past an off-step row and landed is what Done takes (its row moved up a place)', async () => {
    const on = vi.fn();
    render(<TimePicker aria-label="Meet" locale="en-US" hour12={false} minuteStep={15} defaultValue="09:20" onChange={on} />);
    fireEvent.click(screen.getByRole('button', { name: /Meet/ }));
    await screen.findByRole('dialog');
    vi.useFakeTimers();
    try {
      const el = screen.getByRole('spinbutton', { name: 'Minute' }) as HTMLElement;
      let top = 2 * 36;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      /* a mouse drag up a row, from 20 to 30, let go after a pause (no fling: the release comes 120 ms after the last
         move, by the events' own clock) */
      const at = (e: Event, t: number) => { Object.defineProperty(e, 'timeStamp', { value: t }); return e; };
      fireEvent(el, at(createEvent.pointerDown(el, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 10, clientY: 200 }), 1000));
      fireEvent(el, at(createEvent.pointerMove(el, { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 164 }), 1016));
      fireEvent(el, at(createEvent.pointerUp(el, { pointerId: 1, pointerType: 'mouse', clientX: 10, clientY: 164 }), 1136));
      act(() => { vi.advanceTimersByTime(1000); });
      expect(on).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      expect(on.mock.calls).toEqual([['09:30']]);
    } finally { vi.useRealTimers(); }
  });
  it('a row clicked and then cancelled is not taken by Done after reopening while the panel is still leaving', async () => {
    const on = vi.fn();
    render(<TimePicker aria-label="Meet" locale="en-US" hour12={false} defaultValue="09:30" onChange={on} />);
    const field = screen.getByRole('button', { name: /Meet/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    fireEvent.click(rowsOf('Hour')[10]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    fireEvent.click(field);
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(on).not.toHaveBeenCalled();
  });
  it('a column a hand scrolled and let go is taken by Tab out of the panel before it settles', async () => {
    const on = vi.fn();
    render(<><TimePicker aria-label="Meet" locale="en-US" hour12={false} defaultValue="09:30" onChange={on} /><button type="button">after</button></>);
    const field = screen.getByRole('button', { name: /Meet/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    /* jsdom does not scroll: the hour column's position, as the browser would keep it (rows 36 px tall) */
    const el = screen.getByRole('spinbutton', { name: 'Hour' }) as HTMLElement;
    let top = 9 * 36;
    Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
    fireEvent.wheel(el, { deltaY: 72 });
    top = 11 * 36; fireEvent.scroll(el);
    const doneButton = screen.getByRole('button', { name: 'Done' });
    doneButton.focus();
    fireEvent.keyDown(doneButton, { key: 'Tab' });
    await waitFor(() => expect(field.getAttribute('aria-expanded')).toBe('false'));
    expect(on.mock.calls).toEqual([['11:30']]);
  });
  it('a key past an off-step minute lands on the row it went to, not on the place it had before the row dropped', () => {
    vi.useFakeTimers();
    try {
      const on = vi.fn();
      render(<TimeWheel locale="en-US" hour12={false} minuteStep={15} defaultValue="09:20" onChange={on} />);
      const el = screen.getByRole('spinbutton', { name: 'Minute' }) as HTMLElement;
      /* jsdom does not scroll: the column's position, as the browser would keep it (rows 36 px tall; 20 is the third) */
      let top = 72;
      Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      fireEvent.keyDown(el, { key: 'ArrowUp' });
      expect(on).toHaveBeenLastCalledWith('09:30');
      act(() => { vi.advanceTimersByTime(1000); });
      /* 20 dropped out: 30 is now the third row, which the column stays on */
      expect(top).toBe(72);
      expect(on).toHaveBeenLastCalledWith('09:30');
    } finally { vi.useRealTimers(); }
  });
  it('a controlled TimeWheel whose app did not take a change builds the next one on its value', async () => {
    const on = vi.fn();
    render(<TimeWheel locale="en-US" hour12={false} minuteStep={15} value="09:30" onChange={on} />);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowUp' });
    expect(on).toHaveBeenLastCalledWith('10:30');
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'ArrowUp' });
    expect(on).toHaveBeenLastCalledWith('09:45');
  });
  it('opens with focus on the hour, also where the period comes first (TimePicker-2)', async () => {
    render(<TimePicker aria-label="회의" locale="ko-KR" />);
    fireEvent.click(screen.getByRole('button', { name: /회의/ }));
    await screen.findByRole('dialog');
    const cols = screen.getAllByRole('spinbutton').map((e) => e.getAttribute('aria-label'));
    expect(cols).toEqual(['오전/오후', '시', '분']);
    await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('시'));
  });
});

describe('Checkbox', () => {
  it('stays indeterminate after a click while the app keeps it so', () => {
    render(<Checkbox label="all" checked={false} indeterminate onChange={() => {}} />);
    const c = screen.getByRole('checkbox') as HTMLInputElement;
    fireEvent.click(c);
    expect(c.indeterminate).toBe(true);
  });
});

describe('disabled pickers are dimmed once', () => {
  it('the field dims; the trigger and the toggle inside it do not dim again', async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync: (path: string, encoding: string) => string }>('node:fs');
    /* vite serves the file under /@fs */
    const css = readFileSync(new URL('../../core/styles/selection.css', import.meta.url).pathname.replace(/^\/@fs/, ''), 'utf8');
    /* the field marked by its own option, or one whose control a fieldset around it disables (#889) */
    expect(css).toMatch(/\.sg-field:is\(\[data-disabled="true"\], :where\(:has\([^{}]*> \.sg-select:disabled\)\)\) \.sg-select:disabled \{ opacity: 1; \}/);
    expect(css).not.toMatch(/\.sg-combobox__toggle:disabled \{[^}]*opacity/);
    /* …and every disabled picker sits in a field marked disabled, so the field's own dim applies */
    render(<>
      <Select aria-label="s" options={fruit} disabled />
      <DatePicker aria-label="d" disabled />
      <DateRangePicker aria-label="r" disabled />
      <TimePicker aria-label="t" disabled />
      <Combobox aria-label="c" options={fruit} disabled />
    </>);
    for (const name of ['s', 'd', 'r', 't', 'c']) {
      const el = screen.getAllByLabelText(name).find((x) => x.matches('button, input'))!;
      expect(el.closest('.sg-field')?.getAttribute('data-disabled')).toBe('true');
    }
  });
});

describe('Banner', () => {
  it('a double click dismisses once', async () => {
    const gone = vi.fn();
    render(<Banner title="t" onDismiss={gone} />);
    const x = screen.getByRole('button', { name: 'Dismiss' });
    fireEvent.click(x); fireEvent.click(x);
    await vi.waitFor(() => expect(gone).toHaveBeenCalled());
    await act(async () => {});
    expect(gone).toHaveBeenCalledTimes(1);
  });
  it('dismissed in a modal panel with no other control, the focus goes to the panel, not the page', async () => {
    const gone = vi.fn();
    render(<div role="dialog" aria-modal="true" aria-label="m" tabIndex={-1}><Banner title="t" onDismiss={gone} /></div>);
    const x = screen.getByRole('button', { name: 'Dismiss' });
    x.focus(); fireEvent.click(x);
    await vi.waitFor(() => expect(gone).toHaveBeenCalled());
    expect(document.activeElement).toBe(screen.getByRole('dialog'));
  });
});

describe('FilterBar', () => {
  it('clearing focuses the first control that can take focus, after the clear has rendered', async () => {
    function Bar() {
      const [list, setList] = useState(['a', 'b']);
      return (
        <FilterBar aria-label="f" count={list.length} onClear={() => setList([])}>
          {/* gone once cleared: focusing before the update would land here and fall to the page */}
          {list.length > 0 && <button type="button">only while filtered</button>}
          <button type="button" disabled>off</button>
          {/* hidden by the layout: a browser does not focus it */}
          <button type="button" ref={(el) => { if (el) el.focus = () => {}; }}>hidden at this width</button>
          <Combobox aria-label="fruit" multiple options={fruit} value={list} onChange={setList} />
        </FilterBar>
      );
    }
    render(<Bar />);
    fireEvent.click(document.querySelector<HTMLElement>('.sg-filterbar__applied button')!);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'fruit' })));
  });
  it('a link left as the only control takes focus', async () => {
    function Bar() {
      const [on, setOn] = useState(true);
      return (
        <FilterBar aria-label="f" count={on ? 1 : 0} onClear={() => setOn(false)}>
          {on && <button type="button">only while filtered</button>}
          <Button href="#saved">Saved filters</Button>
        </FilterBar>
      );
    }
    render(<Bar />);
    fireEvent.click(document.querySelector<HTMLElement>('.sg-filterbar__applied button')!);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Saved filters' })));
  });
});

describe('Pagination compact', () => {
  it('says the current page and count where the page list is hidden, in English and Korean', () => {
    const { rerender } = render(<Pagination page={3} pageCount={20} onPageChange={() => {}} />);
    const said = () => document.querySelector('.sg-pagination__compact .sg-visually-hidden')!;
    expect(said().textContent).toBe('Page 3 of 20');
    expect(said().closest('[aria-hidden="true"]')).toBeNull();
    expect(document.querySelector('.sg-pagination__compact [aria-hidden="true"]')!.textContent).toBe('3 / 20');
    rerender(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><Pagination page={3} pageCount={20} onPageChange={() => {}} /></ThemeProvider>);
    expect(said().textContent).toBe('20개 중 3번째 페이지');
  });
  it('says the app’s own page label there when `labels.page` is set', () => {
    render(<Pagination page={3} pageCount={20} onPageChange={() => {}} labels={{ page: (n) => `Seite ${n}` }} />);
    expect(document.querySelector('.sg-pagination__compact .sg-visually-hidden')!.textContent).toBe('Seite 3 / 20');
  });
});

describe('useBridge', () => {
  const made = vi.mocked(core.createBridge);
  it('sets up again when TabBar becomes draggable', () => {
    made.mockClear();
    const { rerender } = render(<TabBar aria-label="t"><Tab value="a" label="A" /><Tab value="b" label="B" /></TabBar>);
    expect(made.mock.calls.at(-1)![2].draggable).toBe(false);
    rerender(<TabBar aria-label="t" draggable><Tab value="a" label="A" /><Tab value="b" label="B" /></TabBar>);
    expect(made.mock.calls.at(-1)![2].draggable).toBe(true);
  });
  it('a change of draggable alone keeps the strip, and so where the user scrolled it', () => {
    const strips = vi.mocked(core.createOverflowStrip);
    strips.mockClear();
    const tabs = (draggable: boolean) => <TabBar aria-label="t" draggable={draggable}><Tab value="a" label="A" /><Tab value="b" label="B" /></TabBar>;
    const { rerender } = render(tabs(false));
    rerender(tabs(true));
    expect(strips).toHaveBeenCalledTimes(1);
  });
  it('an edge-fade entry queued before the strip was set aside does not mark the list again', () => {
    const seen: { cb: IntersectionObserverCallback; targets: Element[] }[] = [];
    const IO = globalThis.IntersectionObserver;
    globalThis.IntersectionObserver = class {
      targets: Element[] = [];
      constructor(cb: IntersectionObserverCallback) { seen.push({ cb, targets: this.targets }); }
      observe(t: Element) { this.targets.push(t); } unobserve() {} disconnect() {} takeRecords() { return []; }
    } as unknown as typeof IntersectionObserver;
    try {
      const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
      const { rerender } = render(<Tabs aria-label="t" items={items} />);
      const list = screen.getByRole('tablist'), io = seen.at(-1)!;
      rerender(<Tabs aria-label="t" variant="pill" items={items} />);
      act(() => io.cb(io.targets.map((target) => ({ target, intersectionRatio: 0.5 }) as unknown as IntersectionObserverEntry), {} as IntersectionObserver));
      expect(list.hasAttribute('data-sg-more-start') || list.hasAttribute('data-sg-more-end')).toBe(false);
    } finally { globalThis.IntersectionObserver = IO; }
  });
  it('Tabs switched from pills to the underline gain the drop', () => {
    made.mockClear();
    const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
    const { rerender } = render(<Tabs aria-label="t" variant="pill" items={items} />);
    expect(made).not.toHaveBeenCalled();
    rerender(<Tabs aria-label="t" items={items} />);
    expect(made).toHaveBeenCalledTimes(1);
    expect(made.mock.calls[0][1]).toBe(document.querySelector('.sg-tabs__indicator'));
  });
  it('a strip set aside takes its edge fades with it (Tabs switched to pills)', () => {
    const items = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }];
    const { rerender } = render(<Tabs aria-label="t" items={items} />);
    const list = screen.getByRole('tablist');
    list.setAttribute('data-sg-more-end', '');   /* as the strip marks an overflowing list */
    rerender(<Tabs aria-label="t" variant="pill" items={items} />);
    expect(list.hasAttribute('data-sg-more-end')).toBe(false);
  });
  it('turning dragging off mid-drag leaves no press, drag or hover behind', () => {
    const tabs = (draggable: boolean) => <TabBar aria-label="t" draggable={draggable}><Tab value="a" label="A" /><Tab value="b" label="B" /></TabBar>;
    const { rerender } = render(tabs(true));
    const track = screen.getByRole('tablist'), [a] = screen.getAllByRole('tab');
    fireEvent.pointerDown(a, { pointerId: 1, button: 0, clientX: 10, pointerType: 'mouse' });
    fireEvent.pointerMove(track, { pointerId: 1, clientX: 40, pointerType: 'mouse' });
    expect(track.hasAttribute('data-sg-pressing')).toBe(true);
    rerender(tabs(false));
    expect(track.hasAttribute('data-sg-pressing') || track.hasAttribute('data-sg-dragging')).toBe(false);
    expect(track.querySelector('[data-hover]')).toBeNull();
  });
});

describe('Glass light', () => {
  it('its own option wins over the theme, both ways', () => {
    const lit = vi.mocked(core.attachLight);
    lit.mockClear();
    render(<>
      <ThemeProvider theme={createTheme({ light: false })}>
        <Glass data-testid="own-on" light>a</Glass>
        <Glass data-testid="theme-off">b</Glass>
      </ThemeProvider>
      <ThemeProvider theme={createTheme({ light: true })}>
        <Glass data-testid="own-off" light={false}>c</Glass>
        <Glass data-testid="theme-on">d</Glass>
      </ThemeProvider>
    </>);
    const got = lit.mock.calls.map(([el]) => (el as HTMLElement).dataset.testid).sort();
    expect(got).toEqual(['own-on', 'theme-on']);
  });
});
