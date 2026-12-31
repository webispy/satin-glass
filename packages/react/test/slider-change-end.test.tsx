/* What a Slider tells the app in one press: each value asked for once, and at the end the one asked for last, whether or
   not React has committed the changes when the release comes, and whatever the app makes of them. */
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { Slider } from '../src';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 100, bottom: 32, width: 100, height: 32, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const fire = (type: string, x: number, pointerType: string, el: EventTarget = window) =>
  el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10 }), { pointerType, pointerId: 1 }));
/* a press at the first place, moved through the others and let go at the last (or cancelled there): each event committed
   before the next, or all of them before React commits any */
const press = (xs: number[], { commits, kind = 'mouse', last = 'pointerup' }: { commits: boolean; kind?: string; last?: string }) => {
  const s = screen.getByRole('slider'), each = commits ? (f: () => void) => act(f) : (f: () => void) => f();
  const all = () => {
    each(() => { fire('pointerdown', xs[0], kind, s); });
    for (const x of xs.slice(1)) each(() => { fire('pointermove', x, kind); });
    each(() => { fire(last, xs.at(-1)!, kind); });
  };
  if (commits) all(); else act(all);
};
const shown = () => screen.getByRole('slider').getAttribute('aria-valuenow');
/* an app that keeps `take(value)` of each value it hears of */
const app = (take: (v: number) => number) => {
  const log: string[] = [];
  function App() {
    const [v, setV] = useState(50);
    return <Slider aria-label="x" value={v} onChange={(n) => { log.push(`change ${n}`); setV(take(n)); }} onChangeEnd={(n) => log.push(`end ${n}`)} />;
  }
  render(<App />);
  return log;
};

describe.each([[true, 'each event committed'], [false, 'let go before React commits']])('a drag, %s (%s)', (commits) => {
  it.each([['takes', (v: number) => v, '43'], ['rounds', (v: number) => Math.round(v / 10) * 10, '40'], ['declines', () => 50, '50']] as const)('an app that %s the value', (_, take, shows) => {
    const log = app(take);
    press([20, 43, 43.2], { commits });
    expect([log, shown()]).toEqual([['change 20', 'change 43', 'end 43'], shows]);
  });
  it.each(['touch', 'pen'])('by %s', (kind) => {
    const log = app((v) => v);
    press([20, 43, 43.2], { commits, kind });
    expect([log, shown()]).toEqual([['change 43', 'end 43'], '43']);
  });
  it('back to where it began: the app hears of that too, also one that declined the value between', () => {
    const log = app(() => 50);
    press([50, 43, 50], { commits });
    expect(log).toEqual(['change 43', 'change 50', 'end 50']);
  });
  it('back to where it began, in an app that takes it: it shows that value', () => {
    const log = app((v) => v);
    press([50, 43, 50], { commits });
    expect([log, shown()]).toEqual([['change 43', 'change 50', 'end 50'], '50']);
  });
  it('a press that asks for nothing ends with the value it has', () => {
    const log = app((v) => v);
    press([50, 50.2], { commits });
    expect(log).toEqual(['end 50']);
  });
  it('a second press starts from the value, not from what the first asked for', () => {
    const log = app(() => 50);
    press([43], { commits }); press([43], { commits }); press([50], { commits });
    expect(log).toEqual(['change 43', 'end 43', 'change 43', 'end 43', 'end 50']);
  });
  it('taken by the system while held: the end is told, the changes having been', () => {
    const log = app((v) => v);
    press([20, 43], { commits, last: 'pointercancel' });
    expect(log).toEqual(['change 20', 'change 43', 'end 43']);
  });
  it('uncontrolled', () => {
    const change = vi.fn(), end = vi.fn();
    render(<Slider aria-label="x" defaultValue={50} onChange={change} onChangeEnd={end} />);
    press([20, 43, 43.2], { commits });
    expect([change.mock.calls, end.mock.calls, shown()]).toEqual([[[20], [43]], [[43]], '43']);
  });
});

it('a key an app rounds or declines ends with the value asked for, as a drag does', () => {
  const log = app(() => 50);
  fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
  expect([log, shown()]).toEqual([['change 51', 'end 51'], '50']);
});

it('a key while the press is held: the next move asks again, and the end is told the value shown', () => {
  const log = app((v) => v), s = screen.getByRole('slider');
  act(() => { fire('pointerdown', 43, 'mouse', s); });
  fireEvent.keyDown(s, { key: 'ArrowRight' });
  act(() => { fire('pointermove', 43.2, 'mouse'); });
  act(() => { fire('pointerup', 43.2, 'mouse'); });
  expect([log, shown()]).toEqual([['change 43', 'change 44', 'end 44', 'change 43', 'end 43'], '43']);
  act(() => { fire('pointerdown', 60, 'mouse', s); });
  fireEvent.keyDown(s, { key: 'ArrowRight' });
  act(() => { fire('pointerup', 60, 'mouse'); });
  expect([log.slice(5), shown()]).toEqual([['change 60', 'change 61', 'end 61', 'end 61'], '61']);
});

it('a key back to the value still shown, before React commits the press: it is asked for, and the end is told it', () => {
  const log: string[] = [];
  function App() {
    const [v, setV] = useState(0);
    return <Slider aria-label="x" value={v} onChange={(n) => { log.push(`change ${n}`); setV(n); }} onChangeEnd={(n) => log.push(`end ${n}`)} />;
  }
  render(<App />);
  const s = screen.getByRole('slider');
  act(() => {
    fire('pointerdown', 43, 'mouse', s);
    s.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }));
    fire('pointerup', 43, 'mouse');
  });
  expect([log, shown()]).toEqual([['change 43', 'change 0', 'end 0', 'end 0'], '0']);
  /* and with no press under way, a key to the value shown asks for nothing */
  fireEvent.keyDown(s, { key: 'Home' });
  expect(log.length).toBe(4);
});

const key = (name: string) => screen.getByRole('slider').dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }));

it('an arrow before React commits the press goes on from the value the press asked for', () => {
  const log = app((v) => v);
  act(() => { fire('pointerdown', 51, 'mouse', screen.getByRole('slider')); key('ArrowRight'); fire('pointerup', 51, 'mouse'); });
  expect([log, shown()]).toEqual([['change 51', 'change 52', 'end 52', 'end 52'], '52']);
});

it('a key that asks for what the press already did, before React commits it, shows no value bubble of its own', () => {
  const log = app((v) => v), s = screen.getByRole('slider');
  act(() => { fire('pointerdown', 100, 'mouse', s); key('End'); fire('pointerup', 100, 'mouse'); });
  expect([log, shown(), s.classList.contains('is-keyed')]).toEqual([['change 100', 'end 100'], '100', false]);
  /* a key of its own does */
  act(() => { key('ArrowLeft'); });
  expect([shown(), s.classList.contains('is-keyed')]).toEqual(['99', true]);
});

it.each([['mouse', 99, 'ArrowRight'], ['touch', 50, 'End']] as const)('a key that asks for nothing leaves the bubble of the key before it (%s)', (kind, at, first) => {
  render(<Slider aria-label="x" defaultValue={at} />);
  const s = screen.getByRole('slider');
  act(() => { fire('pointerdown', at, kind, s); key(first); key('End'); fire('pointercancel', at, kind); });
  expect([shown(), s.classList.contains('is-keyed')]).toEqual(['100', true]);
});

it.each([true, false])('a tap on the value shown, after a key while the finger was down, asks for it again (key committed: %s)', (commits) => {
  const log = app((v) => v), s = screen.getByRole('slider');
  const steps = [() => { fire('pointerdown', 50, 'touch', s); }, () => { key('End'); }, () => { fire('pointerup', 50, 'touch'); }];
  if (commits) steps.forEach((f) => act(f)); else act(() => steps.forEach((f) => f()));
  expect([log, shown()]).toEqual([['change 100', 'end 100', 'change 50', 'end 50'], '50']);
});

it('taken down by the app as it hears of the press: nothing more is told, and no listener is left', () => {
  const log: string[] = [], listen = vi.spyOn(window, 'addEventListener'), deaf = vi.spyOn(window, 'removeEventListener');
  function App() {
    const [on, setOn] = useState(true);
    return on ? <Slider aria-label="x" defaultValue={50} onChange={(n) => { log.push(`change ${n}`); flushSync(() => setOn(false)); }} onChangeEnd={(n) => log.push(`end ${n}`)} /> : null;
  }
  render(<App />);
  const s = screen.getByRole('slider');
  listen.mockClear();
  /* a listener is taken off by its type, its function and its capture flag */
  const capture = (o: unknown) => (typeof o === 'object' ? !!(o as AddEventListenerOptions | null)?.capture : !!o);
  /* those on the window now: each call in its turn, so that a taking off before the putting on takes nothing off */
  const left = () => {
    const calls = [...listen.mock.calls.map((c, i) => [listen.mock.invocationCallOrder[i], true, c] as const), ...deaf.mock.calls.map((c, i) => [deaf.mock.invocationCallOrder[i], false, c] as const)].sort((x, y) => x[0] - y[0]);
    const on: (readonly unknown[])[] = [];
    for (const [, add, c] of calls) {
      const i = on.findIndex((l) => l[0] === c[0] && l[1] === c[1] && capture(l[2]) === capture(c[2]));
      if (!add) { if (i >= 0) on.splice(i, 1); } else if (i < 0) on.push(c);
    }
    return on.map(([t]) => t);
  };
  act(() => { fire('pointerdown', 20, 'mouse', s); });
  /* before the release, which would take them off too */
  expect(listen.mock.calls.filter(([t]) => /pointer/.test(t))).not.toEqual([]);
  expect([log, left()]).toEqual([['change 20'], []]);
  act(() => { fire('pointermove', 43, 'mouse'); fire('pointerup', 43, 'mouse'); });
  expect([log, left()]).toEqual([['change 20'], []]);
});
