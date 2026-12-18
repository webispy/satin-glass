/* Tooltip's `disabled` shows no tooltip, whenever it is set (#603, R-031). It was looked at only when the pointer or
   the focus arrived: the wait already started opened the tooltip after `disabled` was set, and one already open
   stayed open, still the trigger's description, and still took Escape. `disabled={menuOpen}` on a menu's trigger is
   the usual case: opened by the keyboard, the trigger's tooltip stayed over the menu.

   The clock is held. The fade a tooltip leaves with is the test setup's stand-in (it is done at once), so "after its
   fade" here is the next turn of the clock; how the fade looks is for a browser to show. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { useState, type ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { Tooltip } from '../src';

afterEach(() => { vi.useRealTimers(); });
const ui = (disabled: boolean, delay?: number) => (
  <>
    <span id="own">Formatting</span>
    <Tooltip content="Bold" disabled={disabled} delay={delay}><button aria-describedby="own">B</button></Tooltip>
  </>
);
const trigger = () => screen.getByRole('button');
const tip = () => screen.queryByRole('tooltip');
/* what a screen reader reads as the trigger's description: its own, then the tooltip while it is shown */
const description = () => (trigger().getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent ?? `missing ${id}`);
/* the held clock. A tooltip opens at once within 400 ms of another one closing, by the clock, and each test's clock
   starts again from nothing: each starts later than any before it ended, so every tooltip here waits its delay */
let later = 0;
const clock = () => { vi.useFakeTimers(); later += 100_000; vi.advanceTimersByTime(later); };
/* time passing, and what waits on a finished fade */
const pass = async (ms: number) => { await act(async () => { vi.advanceTimersByTime(ms); await Promise.resolve(); await Promise.resolve(); }); };
const hover = () => fireEvent.pointerEnter(trigger(), { pointerType: 'mouse' });
const leave = () => fireEvent.pointerLeave(trigger(), { pointerType: 'mouse' });
const focusByKeyboard = () => {
  const b = trigger();
  b.matches = ((sel: string) => sel === ':focus-visible' || Element.prototype.matches.call(b, sel)) as typeof b.matches;
  act(() => { b.focus(); });
};

describe('Tooltip: disabled while it waits to open', () => {
  it('the wait ends: nothing opens once the delay has passed, nor when it is enabled again', async () => {
    clock();
    const { rerender } = render(ui(false));
    hover();
    await pass(300);
    expect(tip()).toBeNull();   /* still waiting (500 ms) */
    rerender(ui(true));
    await pass(1000);
    expect(tip()).toBeNull();
    expect(description()).toEqual(['Formatting']);
    rerender(ui(false));
    await pass(1000);
    expect(tip()).toBeNull();
    /* asked again, it opens as ever: after its delay */
    leave(); hover();
    await pass(400);
    expect(tip()).toBeNull();
    await pass(200);
    expect(tip()?.textContent).toBe('Bold');
    expect(description()).toEqual(['Formatting', 'Bold']);
  });
  it('disabled and enabled again before the delay has passed: the wait is over all the same', async () => {
    clock();
    const { rerender } = render(ui(false));
    hover();
    await pass(100);
    rerender(ui(true));
    await pass(100);
    rerender(ui(false));
    await pass(2000);
    expect(tip()).toBeNull();
  });
  it('disabled and enabled again after the delay has asked for the opening, before React has rendered it: it stays closed', async () => {
    clock();
    let set!: (off: boolean) => void;
    function App() {
      const [off, setOff] = useState(false);
      set = setOff;
      return <Tooltip content="Bold" disabled={off}><button>B</button></Tooltip>;
    }
    render(<App />);
    hover();
    act(() => {
      vi.advanceTimersByTime(600);     /* the delay is over: the opening is asked for */
      flushSync(() => set(true));      /* and before it is rendered, disabled */
      flushSync(() => set(false));     /* and enabled again */
    });
    await pass(2000);
    expect(tip()).toBeNull();
  });
  it('disabled by the trigger\'s own handler, as the pointer arrives: no wait starts', async () => {
    clock();
    const App = (): ReactElement => {
      const [off, setOff] = useState(false);
      return (
        <>
          <Tooltip content="Bold" disabled={off}><button onPointerEnter={() => flushSync(() => setOff(true))}>B</button></Tooltip>
          <input type="checkbox" aria-label="off" checked={off} onChange={(e) => setOff(e.target.checked)} />
        </>
      );
    };
    render(<App />);
    hover();
    await pass(100);
    fireEvent.click(screen.getByRole('checkbox'));   /* enabled again before the delay would have passed, the pointer still there */
    expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false);
    await pass(2000);
    expect(tip()).toBeNull();
  });
});

describe('Tooltip: disabled while it is open', () => {
  it('it stops describing the trigger at once and goes (after its fade)', async () => {
    clock();
    const { rerender } = render(ui(false));
    focusByKeyboard();
    await pass(0);
    expect(tip()?.textContent).toBe('Bold');
    expect(description()).toEqual(['Formatting', 'Bold']);
    rerender(ui(true));
    expect(description()).toEqual(['Formatting']);
    await pass(500);
    expect(tip()).toBeNull();
  });
  it('enabled again, it stays closed until the pointer or the focus asks again', async () => {
    clock();
    const { rerender } = render(ui(false, 0));
    hover();
    await pass(10);
    expect(tip()).not.toBeNull();
    rerender(ui(true, 0));
    await pass(500);
    expect(tip()).toBeNull();
    rerender(ui(false, 0));
    await pass(1000);
    expect(tip()).toBeNull();
    expect(description()).toEqual(['Formatting']);
    leave();
    await pass(1000);
    hover();
    await pass(10);
    expect(tip()?.textContent).toBe('Bold');
    expect(description()).toEqual(['Formatting', 'Bold']);
  });
  it('disabled and enabled again before it has gone: it does not come back', async () => {
    clock();
    const { rerender } = render(ui(false));
    focusByKeyboard();
    await pass(0);
    expect(tip()).not.toBeNull();
    rerender(ui(true));
    rerender(ui(false));
    expect(description()).toEqual(['Formatting']);
    await pass(500);
    expect(tip()).toBeNull();
  });
  it('Escape is taken by the open tooltip, and no longer once it is disabled', async () => {
    clock();
    const escape = () => { const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }); act(() => { trigger().dispatchEvent(e); }); return e.defaultPrevented; };
    const { rerender } = render(ui(false));
    focusByKeyboard();
    await pass(0);
    expect(tip()).not.toBeNull();
    expect(escape()).toBe(true);
    await pass(500);
    expect(tip()).toBeNull();
    /* open again, then disabled: the key is whoever's comes next (a menu's, a dialog's) */
    act(() => { trigger().blur(); });
    focusByKeyboard();
    await pass(0);
    expect(tip()).not.toBeNull();
    rerender(ui(true));
    expect(escape()).toBe(false);
  });
});

describe('Tooltip: disabled from the start', () => {
  it('neither the pointer nor the focus opens it', async () => {
    clock();
    render(ui(true, 0));
    hover();
    focusByKeyboard();
    await pass(1000);
    expect(tip()).toBeNull();
    expect(description()).toEqual(['Formatting']);
  });
});
