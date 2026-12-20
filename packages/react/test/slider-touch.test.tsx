/* R-162: a finger or a pen on a Slider may be scrolling the page: its press changes nothing until it moves sideways
   (a drag) or lifts where it landed (a tap). The mouse sets the value as it presses. */
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { Spring } from '@satin-glass/core';
import { NavigationPage, NavigationStack, PageControl, Slider, useNavigation } from '../src';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 100, bottom: 32, width: 100, height: 32, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const send = (type: string, x: number, y: number, pointerType: string, el: EventTarget = window) => act(() => {
  el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y }), { pointerType, pointerId: 1 }));
});
const setup = (props = {}) => {
  const onChange = vi.fn(), onChangeEnd = vi.fn();
  render(<Slider aria-label="x" defaultValue={50} onChange={onChange} onChangeEnd={onChangeEnd} {...props} />);
  const s = screen.getByRole('slider');
  const state = () => ({ now: s.getAttribute('aria-valuenow'), changes: onChange.mock.calls.map((c) => c[0]), ends: onChangeEnd.mock.calls.map((c) => c[0]), focused: document.activeElement === s, held: s.classList.contains('is-active') });
  return { s, state };
};
const untouched = { now: '50', changes: [], ends: [], focused: false, held: false };

describe.each(['touch', 'pen'])('Slider under a %s', (kind) => {
  it('a press alone changes nothing; lifted there, the value goes to it, once', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s);
    expect(state()).toEqual(untouched);
    send('pointermove', 22, 13, kind);
    expect(state()).toEqual(untouched);
    send('pointerup', 22, 13, kind);
    expect(state()).toEqual({ now: '22', changes: [22], ends: [22], focused: true, held: false });
  });
  it('a vertical swipe the browser takes leaves it alone', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s);
    send('pointermove', 21, 14, kind);
    send('pointercancel', 21, 18, kind);
    expect(state()).toEqual(untouched);
  });
  it('a vertical swipe no browser takes leaves it alone too, also when it turns sideways or comes back', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s);
    send('pointermove', 21, 18, kind);
    send('pointermove', 80, 18, kind);
    send('pointermove', 20, 10, kind);
    send('pointerup', 20, 10, kind);
    expect(state()).toEqual(untouched);
  });
  it('a finger lifted further off, with no move seen before, is not a tap', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s);
    send('pointerup', 20, 40, kind);
    expect(state()).toEqual(untouched);
  });
  it('lifted further along, with no move seen before, the value goes there', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s);
    send('pointerup', 60, 10, kind);
    expect(state()).toMatchObject({ now: '60', changes: [60], ends: [60], held: false });
  });
  it('disabled by the app as the drag takes the focus, it changes nothing, and a later value still moves the thumb', async () => {
    const onChange = vi.fn();
    let set!: (v: number) => void;
    function App() {
      const [off, setOff] = useState(false), [v, setV] = useState(50); set = setV;
      return <div data-sg-reduce-motion="true"><Slider aria-label="x" value={v} onChange={onChange} disabled={off} onFocus={() => flushSync(() => setOff(true))} /></div>;
    }
    render(<App />);
    const s = screen.getByRole('slider');
    send('pointerdown', 20, 10, kind, s); send('pointermove', 40, 10, kind); send('pointerup', 40, 10, kind);
    expect(onChange).not.toHaveBeenCalled();
    act(() => set(90));
    await vi.waitFor(() => expect(s.style.getPropertyValue('--_pos')).toBe('90.00px'), 3000);
  });
  it('sideways it is a drag, and stays one when the finger then moves down', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s);
    send('pointermove', 30, 12, kind);
    expect(state()).toEqual({ now: '30', changes: [30], ends: [], focused: true, held: true });
    send('pointermove', 70, 90, kind);
    send('pointerup', 70, 90, kind);
    expect(state()).toEqual({ now: '70', changes: [30, 70], ends: [70], focused: true, held: false });
  });
  it('a press after one the browser took starts afresh', () => {
    const { s, state } = setup();
    send('pointerdown', 20, 10, kind, s); send('pointermove', 20, 30, kind); send('pointerup', 20, 30, kind);
    send('pointerdown', 80, 10, kind, s); send('pointerup', 80, 10, kind);
    expect(state()).toMatchObject({ now: '80', changes: [80], ends: [80] });
  });
  it('a tap the app does not take says which value was asked for', () => {
    const { s, state } = setup({ value: 50 });
    send('pointerdown', 20, 10, kind, s); send('pointerup', 20, 10, kind);
    expect(state()).toMatchObject({ now: '50', changes: [20], ends: [20] });
  });
  it('disabled, it takes nothing', () => {
    const { s, state } = setup({ disabled: true });
    send('pointerdown', 20, 10, kind, s); send('pointerup', 20, 10, kind);
    expect(state()).toEqual(untouched);
  });
});

/* with no lag (calm) the thumb is 1:1 with the finger but for the gap it took hold across, which a spring closes */
describe('a finger that takes hold far from the thumb, in calm', () => {
  const pos = (s: HTMLElement) => parseFloat(s.style.getPropertyValue('--_pos'));
  const held = (reduce = false) => {
    let resized = () => {};
    vi.stubGlobal('ResizeObserver', class { constructor(f: () => void) { resized = f; } observe() {} unobserve() {} disconnect() {} });
    render(<div data-sg-motion="calm" data-sg-reduce-motion={String(reduce)}><Slider aria-label="x" defaultValue={90} /></div>);
    const s = screen.getByRole('slider');
    send('pointerdown', 20, 10, 'touch', s); send('pointermove', 27, 10, 'touch');
    return { s, resize: () => act(() => resized()) };
  };
  afterEach(() => { vi.unstubAllGlobals(); });
  it('the thumb comes over from where it was, and is under the finger', async () => {
    const { s } = held();
    expect(pos(s)).toBeGreaterThan(60);
    await vi.waitFor(() => expect(pos(s)).toBe(27), 3000);
    /* drawn at 27.00 the gap may still have a last frame to run, which draws this move */
    send('pointermove', 40, 10, 'touch');
    await vi.waitFor(() => expect(pos(s)).toBe(40), 3000);
  });
  it('resized meanwhile, the rest of the gap is dropped: the next move has the thumb under the finger', () => {
    const { s, resize } = held();
    resize();
    send('pointermove', 28, 10, 'touch');
    expect(pos(s)).toBe(28);
  });
  it.each([[false, 'goes on to the value at the speed it had'], [true, 'goes to the value from rest with reduced motion']])('let go meanwhile (reduced motion %s), the thumb %s', async (reduce) => {
    const { s } = held(reduce);
    const seen: number[] = [];
    await vi.waitFor(() => { seen.push(pos(s)); expect(pos(s)).toBeLessThan(70); }, { timeout: 3000, interval: 1 });
    /* the spring's speed as its first step after the release begins, before that step adds to it */
    const speeds: number[] = [], step = Spring.prototype.step;
    vi.spyOn(Spring.prototype, 'step').mockImplementation(function (this: Spring, dt: number) { speeds.push(this.velocity); return step.call(this, dt); });
    send('pointerup', 27, 10, 'touch');
    await vi.waitFor(() => expect(speeds.length).toBeGreaterThan(0), 3000);
    if (reduce) expect(speeds[0]).toBe(0); else expect(speeds[0]).toBeLessThan(-50);
    await vi.waitFor(() => expect(pos(s)).toBe(27), 3000);
  });
});

it('a mouse sets the value as it presses', () => {
  const { s, state } = setup();
  send('pointerdown', 20, 10, 'mouse', s);
  expect(state()).toEqual({ now: '20', changes: [20], ends: [], focused: true, held: true });
  send('pointerup', 20, 10, 'mouse');
  expect(state()).toMatchObject({ ends: [20], held: false });
});

/* the stack's swipe back starts within 28 px of its edge, where a control dragged sideways may lie */
describe('a NavigationStack with a control at its edge', () => {
  const swipe = async (child: React.ReactNode, target: string, within = (e: Element) => e) => {
    let nav!: ReturnType<typeof useNavigation>;
    const Grab = () => { nav = useNavigation(); return null; };
    const { container } = render(<NavigationStack><NavigationPage title="Settings"><Grab /></NavigationPage></NavigationStack>);
    await act(async () => { nav.push(<NavigationPage title="Sound">{child}</NavigationPage>); });
    const box = container.querySelector('.sg-nav')!;
    await vi.waitFor(() => expect(box.hasAttribute('data-moving')).toBe(false));
    const top = Array.from(box.querySelectorAll<HTMLElement>(':scope > .sg-nav__page')).at(-1)!;
    send('pointerdown', 5, 10, 'touch', within(top.querySelector(target)!));
    send('pointermove', 45, 10, 'touch');
    const drawn = top.style.transform;
    send('pointercancel', 45, 10, 'touch');
    return drawn !== '';
  };
  it('leaves a finger on it to the control, and swipes from beside it', async () => {
    expect(await swipe(<Slider aria-label="Volume" />, '[role="slider"]')).toBe(false);
    cleanup();
    expect(await swipe(<PageControl count={3} />, '.sg-pagecontrol__dot')).toBe(false);
    cleanup();
    expect(await swipe(<p id="text">text</p>, '#text')).toBe(true);
  });
  it('leaves it to a slider in a shadow root', async () => {
    const Host = () => <div id="host" ref={(h) => { if (h && !h.shadowRoot) h.attachShadow({ mode: 'open' }).innerHTML = '<div role="slider"></div>'; }} />;
    expect(await swipe(<Host />, '#host', (h) => h.shadowRoot!.firstElementChild!)).toBe(false);
  });
  it('swipes from a slider that is disabled', async () => {
    expect(await swipe(<Slider aria-label="Volume" disabled />, '[role="slider"]')).toBe(true);
  });
});
