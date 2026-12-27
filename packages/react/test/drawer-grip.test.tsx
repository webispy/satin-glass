/* A resizable Drawer's grip, pressed without dragging (#467, WCAG 2.5.7): the height steps through the smallest, the
   drawer's default and the largest, round again; one press gives one outcome, through the app when the height is
   controlled. jsdom has no layout: the panel's height is its --_h, a probe's is its own height (dvh of an 800 px
   screen), and the screen is 800 px tall. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Suspense, startTransition, useState, type ReactNode } from 'react';
import { Drawer } from '../src';

const len = (v: string) => (v.endsWith('dvh') ? 8 * parseFloat(v) : parseFloat(v) || 0);
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) {
    if (this.classList.contains('sg-drawer')) return len(this.style.getPropertyValue('--_h'));
    if (this.classList.contains('sg-drawer__header')) return this.querySelector('[data-tall]') ? 120 : 56;
    if (this.classList.contains('sg-drawer__grip')) return 12;
    return len(this.style.height);
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
    return this.classList.contains('sg-drawer-wrap') ? 800 : 0;
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const settle = () => { const w = document.querySelector<HTMLElement>('.sg-drawer-wrap'); if (w) w.style.padding = '0px'; };
const grip = () => screen.getByRole('separator');
const height = () => screen.getByRole('dialog').style.getPropertyValue('--_h');
const at = (x: number, y: number, id = 1) => ({ pointerId: id, button: 0, pointerType: 'mouse', clientX: x, clientY: y });
/* a press that stays put: down, up (where it steps), and the click the browser sends after them */
const press = () => { fireEvent.pointerDown(grip(), at(100, 400)); fireEvent.pointerUp(window, at(100, 400)); fireEvent.click(grip(), { detail: 1 }); };
const open = (p: Record<string, unknown>) => {
  const r = render(<Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" {...(p as object)}>body</Drawer>);
  settle();
  return r;
};

describe('a press on the grip', () => {
  it('steps through the largest, the smallest and the default, round again', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    for (let i = 0; i < 4; i++) press();
    expect(seen).toEqual([600, 200, 300, 600]);
    expect(height()).toBe('600px');
  });
  it('the default is half the screen when none is given', () => {
    const seen: number[] = [];
    open({ onHeightChange: (h: number) => seen.push(h) });
    press(); press(); press();
    expect(seen).toEqual([600, 200, 400]);
  });
  it('asks a controlled drawer’s app, and shows what it sets (no change when it declines)', () => {
    const seen: number[] = [];
    const { rerender } = open({ height: '300px', onHeightChange: (h: number) => seen.push(h) });
    press();
    expect(seen).toEqual([400]);   /* the default, half the screen, is the next stop above 300 */
    expect([height(), grip().getAttribute('aria-valuenow')]).toEqual(['300px', '300']);
    rerender(<Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" height="384px" onHeightChange={(h: number) => seen.push(h)}>body</Drawer>);
    expect([height(), grip().getAttribute('aria-valuenow')]).toEqual(['384px', '384']);
  });
  it('a controlled height the app refuses is not kept, from a key or a drag; one it takes is (#607 R-203)', () => {
    const seen: number[] = [];
    const view = (height: string) => <Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" height={height} onHeightChange={(h: number) => seen.push(h)}>body</Drawer>;
    const { rerender } = open({ height: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.keyDown(grip(), { key: 'ArrowUp' });
    expect([height(), grip().getAttribute('aria-valuenow'), seen]).toEqual(['300px', '300', [316]]);
    fireEvent.pointerDown(grip(), at(100, 400)); fireEvent.pointerMove(window, at(100, 350)); fireEvent.pointerUp(window, at(100, 350));
    expect([height(), grip().getAttribute('aria-valuenow'), seen]).toEqual(['300px', '300', [316, 350]]);
    rerender(view('350px'));
    expect([height(), grip().getAttribute('aria-valuenow')]).toEqual(['350px', '350']);
    /* a bound lowered under the height meanwhile: the range still holds it */
    rerender(<Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="250px" title="Log" height="350px" onHeightChange={() => {}}>body</Drawer>);
    fireEvent.keyDown(grip(), { key: 'End' });
    expect(['aria-valuenow', 'aria-valuemax'].map((a) => grip().getAttribute(a))).toEqual(['350', '350']);
  });
  it('one press, one report: the new height, at the release, and nothing for its click', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    expect(seen).toEqual([]);
    fireEvent.pointerUp(window, at(100, 400));
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([600]);
  });
  it('under a suspended transition that would replace onHeightChange, the press reports to the committed one (#498)', async () => {
    const a = vi.fn(), b = vi.fn();
    const never = new Promise<never>(() => {});
    function Hold({ on }: { on: boolean }) { if (on) throw never; return null; }
    let swap!: () => void;
    function App() {
      const [s, set] = useState({ f: a, hold: false });
      swap = () => set({ f: b, hold: true });
      return <Suspense fallback="loading"><Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" defaultHeight="300px" onHeightChange={s.f}>body</Drawer><Hold on={s.hold} /></Suspense>;
    }
    render(<App />); settle();
    await act(async () => { startTransition(() => swap()); });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerUp(window, at(100, 400));
    expect(a).toHaveBeenCalledWith(600);
    expect(b).not.toHaveBeenCalled();
  });
  it('a click with no press before it (assistive input) steps', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.click(grip(), { detail: 0 });
    expect(seen).toEqual([600]);
  });
  it('a wobble under 4 px moves nothing and still steps', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerMove(window, at(101, 397));
    expect(height()).toBe('300px');
    fireEvent.pointerUp(window, at(101, 397));
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([600]);
  });
  it('steps from the height the app set while it was held', () => {
    const seen: number[] = [];
    const D = (h: string) => <Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" height={h} onHeightChange={(v: number) => seen.push(v)}>body</Drawer>;
    const { rerender } = render(D('300px')); settle();
    fireEvent.pointerDown(grip(), at(100, 400));
    rerender(D('450px'));
    fireEvent.pointerUp(window, at(100, 400));
    expect(seen).toEqual([600]);
  });
  it('a valid 0 is a length: the default clamps to the smallest, not to half the screen', () => {
    const seen: number[] = [];
    open({ defaultHeight: '0px', onHeightChange: (h: number) => seen.push(h) });
    screen.getByRole('dialog').style.setProperty('--_h', '300px');
    press(); press(); press();
    expect(seen).toEqual([600, 200, 600]);
  });
  it('a default the browser does not take falls back to the middle of the range', () => {
    const seen: number[] = [];
    open({ defaultHeight: 'tall', onHeightChange: (h: number) => seen.push(h) });
    screen.getByRole('dialog').style.setProperty('--_h', '300px');
    press();
    expect(seen).toEqual([400]);
  });
  it('one stop, away from it: goes there', () => {
    const seen: number[] = [];
    open({ minHeight: '300px', maxHeight: '300px', defaultHeight: '400px', onHeightChange: (h: number) => seen.push(h) });
    screen.getByRole('dialog').style.setProperty('--_h', '400px');
    press();
    expect(seen).toEqual([300]);
  });
  it('the grip says the height while it is dragged', () => {
    open({ defaultHeight: '300px', onHeightChange: () => {} });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerMove(window, at(100, 350));
    expect(grip().getAttribute('aria-valuenow')).toBe('350');
    fireEvent.pointerUp(window, at(100, 350));
  });
  it('assistive clicks right after a cancelled press and after a press each step', () => {
    const seen: number[] = [];
    let t = 1000; vi.spyOn(performance, 'now').mockImplementation(() => t);
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerCancel(window, at(100, 400));
    t += 100;
    fireEvent.click(grip(), { detail: 0 });
    expect(seen).toEqual([600]);
    press();
    t += 100;
    fireEvent.click(grip(), { detail: 0 });
    expect(seen).toEqual([600, 200, 300]);
  });
  it('a pointer click with no press on the grip just before it steps; one right after a press does not', () => {
    const seen: number[] = [];
    let t = 1000; vi.spyOn(performance, 'now').mockImplementation(() => t);
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([600]);
    fireEvent.pointerDown(grip(), at(100, 400)); fireEvent.pointerUp(window, at(100, 400));
    t += 300;
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([600, 200]);
  });
  it('never below the header and the grip: a 0 smallest is their height', () => {
    const seen: number[] = [];
    open({ minHeight: '0px', defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    press(); press();
    expect(seen).toEqual([600, 68]);
    expect(grip().getAttribute('aria-valuemin')).toBe('68');
  });
  it('a header grown during the drag raises the smallest at once (R-305)', () => {
    const seen: number[] = [], ui = (title: ReactNode) => <Drawer open onClose={() => {}} side="bottom" resizable minHeight={0} maxHeight={600} title={title} defaultHeight="300px" onHeightChange={(h: number) => seen.push(h)}>body</Drawer>;
    const { rerender } = render(ui('Log')); settle();
    fireEvent.pointerDown(grip(), at(100, 400)); fireEvent.pointerMove(window, at(100, 420)); fireEvent.pointerMove(window, at(100, 700));
    expect(height()).toBe('68.0px');
    rerender(ui(<span data-tall="">Log</span>));
    fireEvent.pointerUp(window, at(100, 700));
    expect(seen).toEqual([132]);
  });
  it('one stop only: nothing to step to', () => {
    const seen: number[] = [];
    open({ minHeight: '300px', maxHeight: '300px', defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    press();
    expect(seen).toEqual([]);
  });
});

describe('not a press', () => {
  it('a drag: its release reports the height dragged to, and its click does not step', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerMove(window, at(100, 350));
    fireEvent.pointerUp(window, at(100, 350));
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([350]);
  });
  it('a drag of exactly 4 px that came back: a drag, not a press', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerMove(window, at(100, 396));
    fireEvent.pointerMove(window, at(100, 400));
    fireEvent.pointerUp(window, at(100, 400));
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([300]);
  });
  it('a press that wandered along the grip and came back', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerMove(window, at(140, 400));
    fireEvent.pointerMove(window, at(100, 400));
    fireEvent.pointerUp(window, at(100, 400));
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([]);
  });
  it('a release more than 4 px away, with no move before it', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerUp(window, at(110, 400));
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([]);
  });
  it('a second pointer on the grip: no press, and another pointer’s release does not end it', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400, 1));
    fireEvent.pointerDown(grip(), at(120, 400, 2));
    fireEvent.pointerUp(window, at(120, 400, 2));
    fireEvent.pointerUp(window, at(100, 400, 1));
    expect(seen).toEqual([]);
    fireEvent.pointerDown(grip(), at(100, 400, 3));
    fireEvent.pointerUp(window, at(300, 900, 4));
    fireEvent.pointerMove(window, at(140, 400, 3));
    fireEvent.pointerMove(window, at(100, 400, 3));
    fireEvent.pointerUp(window, at(100, 400, 3));
    expect(seen).toEqual([]);
    fireEvent.pointerDown(grip(), at(100, 400, 5));
    fireEvent.pointerUp(window, at(300, 900, 6));
    fireEvent.pointerUp(window, at(100, 400, 5));
    expect(seen).toEqual([600]);
  });
  it('a press the system took (pointercancel)', () => {
    const seen: number[] = [];
    open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    fireEvent.pointerDown(grip(), at(100, 400));
    fireEvent.pointerCancel(window, at(100, 400));
    fireEvent.pointerUp(window, at(100, 400));
    expect(seen).toEqual([]);
    /* the browser sends no click after a cancel: a click now is a new activation */
    fireEvent.click(grip(), { detail: 1 });
    expect(seen).toEqual([600]);
  });
  it('a press on a drawer that closes before the click', () => {
    const seen: number[] = [];
    const { rerender } = open({ defaultHeight: '300px', onHeightChange: (h: number) => seen.push(h) });
    const g = grip();
    fireEvent.pointerDown(g, at(100, 400));
    act(() => { rerender(<Drawer open={false} onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" defaultHeight="300px" onHeightChange={(h: number) => seen.push(h)}>body</Drawer>); });
    fireEvent.pointerUp(window, at(100, 400));
    fireEvent.click(g, { detail: 1 });
    expect(seen).toEqual([]);
  });
  it('a press whose grip goes away (no longer resizable) before its release', () => {
    const seen: number[] = [];
    const D = (r: boolean) => <Drawer open onClose={() => {}} side="bottom" resizable={r as true} minHeight="200px" maxHeight="600px" title="Log" defaultHeight="300px" onHeightChange={(h: number) => seen.push(h)}>body</Drawer>;
    const { rerender } = render(D(true)); settle();
    fireEvent.pointerDown(grip(), at(100, 400));
    rerender(D(false));
    fireEvent.pointerUp(window, at(100, 400));
    expect(seen).toEqual([]);
  });
});

describe('options changed while it is open', () => {
  const D = (p: Record<string, unknown>, seen: number[]) => <Drawer open onClose={() => {}} side="bottom" resizable minHeight="200px" maxHeight="600px" title="Log" defaultHeight="300px" onHeightChange={(h: number) => seen.push(h)} {...(p as object)}>body</Drawer>;
  it('a drag stops at a largest lowered since it opened', () => {
    const seen: number[] = [];
    const { rerender } = render(D({}, seen)); settle();
    rerender(D({ maxHeight: '400px' }, seen));
    fireEvent.pointerDown(grip(), at(100, 400)); fireEvent.pointerMove(window, at(100, 100)); fireEvent.pointerUp(window, at(100, 100));
    expect(seen).toEqual([400]);
  });
  it('the range holds the drawn height when the bounds are lowered under it', () => {
    const seen: number[] = [];
    const { rerender } = render(D({}, seen)); settle();
    rerender(D({ maxHeight: '250px' }, seen));
    expect([grip().getAttribute('aria-valuenow'), grip().getAttribute('aria-valuemax')]).toEqual(['300', '300']);
  });
  it('a drag from a height the app changed while the pointer was held: the edge stays under it', () => {
    const seen: number[] = [];
    const C = (h: string) => D({ height: h, defaultHeight: undefined }, seen);
    const { rerender } = render(C('300px')); settle();
    fireEvent.pointerDown(grip(), at(100, 400));
    rerender(C('450px'));
    fireEvent.pointerMove(window, at(100, 350));
    expect(height()).toBe('500.0px');
    fireEvent.pointerUp(window, at(100, 350));
  });
  it('a cancelled drag puts the value back with the height', () => {
    const seen: number[] = [];
    render(D({}, seen)); settle();
    fireEvent.pointerDown(grip(), at(100, 400)); fireEvent.pointerMove(window, at(100, 350));
    expect(grip().getAttribute('aria-valuenow')).toBe('350');
    fireEvent.pointerCancel(window, at(100, 350));
    expect([height(), grip().getAttribute('aria-valuenow'), seen.length]).toEqual(['300px', '300', 0]);
  });
  it('a press whose grip moves to the other edge before its release', () => {
    const seen: number[] = [];
    const { rerender } = render(D({}, seen)); settle();
    fireEvent.pointerDown(grip(), at(100, 400));
    rerender(D({ side: 'top' }, seen));
    fireEvent.pointerUp(window, at(100, 400));
    expect(seen).toEqual([]);
  });
});
