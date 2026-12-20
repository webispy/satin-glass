/* values a component keeps in a ref for its handlers (useLatest, utils.ts): a render React threw away (a suspended
   transition) does not change what the committed, still-shown component acts on (#521, after #498's callbacks) */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Suspense, startTransition, useState, type ReactElement } from 'react';
import { AttachmentCard, HoverCard, MediaViewer, NumberField, Slider, Stepper, Wheel } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const never = new Promise<never>(() => {});
function Hold({ on }: { on: boolean }) { if (on) throw never; return null; }
const flush = () => act(async () => {});

/* shows `view(a)` inside Suspense, then starts a transition to `view(b)` that suspends */
async function held<T>(a: T, b: T, view: (v: T) => ReactElement) {
  let swap!: () => void;
  function App() {
    const [s, set] = useState({ v: a, hold: false });
    swap = () => set({ v: b, hold: true });
    return <Suspense fallback="loading">{view(s.v)}<Hold on={s.hold} /></Suspense>;
  }
  const r = render(<App />);
  await flush(); await flush();
  await act(async () => { startTransition(() => swap()); });
  expect(screen.queryByText('loading')).toBeNull();
  return r;
}

describe('values in refs are the committed ones under a suspended transition', () => {
  it('Slider: a press on the shown value asks for nothing and ends with it, not with the suspended one', async () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 100, bottom: 32, width: 100, height: 32, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    const change = vi.fn(), end = vi.fn(), waiting = vi.fn();
    await held(25, 90, (v) => <Slider aria-label="x" value={v} onChange={change} onChangeEnd={v === 25 ? end : waiting} />);
    const s = screen.getByRole('slider');
    fireEvent(s, Object.assign(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 25 }), { pointerId: 1, pointerType: 'mouse' }));
    fireEvent(window, Object.assign(new MouseEvent('pointerup', { clientX: 25 }), { pointerId: 1, pointerType: 'mouse' }));
    expect([change.mock.calls, end.mock.calls]).toEqual([[], [[25]]]);
    fireEvent(s, Object.assign(new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 43 }), { pointerId: 1, pointerType: 'mouse' }));
    fireEvent(window, Object.assign(new MouseEvent('pointerup', { clientX: 43 }), { pointerId: 1, pointerType: 'mouse' }));
    expect([change.mock.calls, end.mock.calls, waiting.mock.calls]).toEqual([[[43]], [[25], [43]], []]);
  });

  it('Wheel: a key steps through the shown options, not the suspended ones', async () => {
    const pick = vi.fn();
    await held([{ value: 1, label: 'one' }, { value: 2, label: 'two' }], [{ value: 1, label: 'one' }, { value: 3, label: 'three' }],
      (o) => <Wheel aria-label="w" options={o} defaultValue={1} onChange={pick} />);
    const w = screen.getByRole('spinbutton');
    fireEvent.keyDown(w, { key: 'ArrowDown' });
    fireEvent.keyDown(w, { key: 'ArrowUp' });
    expect(pick).toHaveBeenCalled();
    expect(pick).not.toHaveBeenCalledWith(3);
  });

  it('Wheel (controlled): a key picks the next shown option though a suspended render already shows it', async () => {
    const pick = vi.fn();
    const o = [{ value: 1, label: 'one' }, { value: 2, label: 'two' }];
    await held(1, 2, (v) => <Wheel aria-label="w" options={o} value={v} onChange={pick} />);
    const w = screen.getByRole('spinbutton');
    fireEvent.keyDown(w, { key: 'ArrowDown' });
    fireEvent.keyDown(w, { key: 'ArrowUp' });
    expect(pick).toHaveBeenCalledWith(2);
  });

  it('HoverCard: Escape on a card shown open asks to close it', async () => {
    const change = vi.fn();
    await held(true, false, (open) => <HoverCard content="About" open={open} onOpenChange={change}><button type="button">T</button></HoverCard>);
    await screen.findByRole('dialog');
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect(change).toHaveBeenCalledWith(false);
  });

  it('NumberField: a form reset goes back to the committed default', async () => {
    const { container } = await held(25, 90, (d) => <form><NumberField label="n" name="n" defaultValue={d} /></form>);
    const form = container.querySelector('form')!;
    const field = container.querySelector<HTMLInputElement>('input:not([type=hidden])')!;
    fireEvent.focus(field); fireEvent.input(field, { target: { value: '40' } }); fireEvent.blur(field);
    expect(new FormData(form).get('n')).toBe('40');
    await act(async () => { form.reset(); await new Promise((r) => setTimeout(r, 0)); });
    expect(new FormData(form).get('n')).toBe('25');
  });

  it('HoverCard: hovering an enabled trigger opens it though a suspended render disables it', async () => {
    const change = vi.fn();
    await held(false, true, (disabled) => <HoverCard content="About" disabled={disabled} onOpenChange={change}><button type="button">T</button></HoverCard>);
    vi.useFakeTimers();
    try {
      fireEvent.pointerEnter(screen.getByRole('button', { name: 'T' }), { pointerType: 'mouse' });
      fireEvent.pointerOver(screen.getByRole('button', { name: 'T' }), { pointerType: 'mouse' });
      act(() => { vi.runAllTimers(); });
    } finally { vi.useRealTimers(); }
    expect(change).toHaveBeenCalledWith(true);
  });

  it('MediaViewer: ArrowRight asks for the neighbour of the shown photo', async () => {
    const items = [{ src: 'a.jpg', alt: 'A' }, { src: 'b.jpg', alt: 'B' }, { src: 'c.jpg', alt: 'C' }];
    const next = vi.fn();
    await held(0, 1, (i) => <MediaViewer open onClose={() => {}} items={items} index={i} onIndexChange={next} aria-label="photos" />);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(next).toHaveBeenCalledWith(1);
  });
  it('Stepper: a press steps from the shown value, not the suspended one', async () => {
    const change = vi.fn();
    await held(5, 9, (v) => <Stepper label="n" value={v} onChange={change} />);
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(change).toHaveBeenCalledWith(6);
  });

  it('AttachmentCard: a failed thumbnail for the shown source is marked broken', async () => {
    const r = await held('a.png', 'b.png', (src) => <AttachmentCard name="f.png" thumbnailSrc={src} />);
    const img = r.container.querySelector('img')!;
    expect(img.getAttribute('src')).toBe('a.png');
    fireEvent.error(img);
    expect(r.container.querySelector('img')).toBeNull();
  });
});

describe('NavigationStack: a push from a popped page\'s cleanup (#521)', () => {
  it('counts from the entries the pop left', async () => {
    const depth = vi.fn();
    const { useNavigation, NavigationStack } = await import('../src');
    const { useLayoutEffect } = await import('react');
    let nav!: ReturnType<typeof useNavigation>;
    function Grab() { nav = useNavigation(); return null; }
    function Leaving() { const n = useNavigation(); useLayoutEffect(() => () => { n.push(<p>replacement</p>); }, [n]); return <p>leaving</p>; }
    vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList);
    render(<NavigationStack onDepthChange={depth}><Grab /><p>root</p></NavigationStack>);
    await act(async () => { nav.push(<Leaving />); });
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    await act(async () => { nav.pop(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
    expect(screen.getByText('replacement')).toBeTruthy();
    expect(depth.mock.calls.at(-1)?.[0]).toBe(1);
  });
});

describe('NavigationStack: what was asked survives a commit in between (#521)', () => {
  const reduce = () => vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: q.includes('reduce'), media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false }) as MediaQueryList);
  it('a parent commit from onDepthChange does not put back the depth before a pop', async () => {
    const { useNavigation, NavigationStack } = await import('../src');
    const { useLayoutEffect } = await import('react');
    const { flushSync } = await import('react-dom');
    const depth = vi.fn();
    let nav!: ReturnType<typeof useNavigation>;
    function Grab() { nav = useNavigation(); return null; }
    function Leaving() { const n = useNavigation(); useLayoutEffect(() => () => { n.push(<p>replacement</p>); }, [n]); return <p>leaving</p>; }
    function App() {
      const [, set] = useState(0);
      return <NavigationStack onDepthChange={(d) => { depth(d); flushSync(() => set((x) => x + 1)); }}><Grab /><p>root</p></NavigationStack>;
    }
    reduce();
    render(<App />);
    await act(async () => { nav.push(<Leaving />); });
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    await act(async () => { nav.pop(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
    expect(screen.getByText('replacement')).toBeTruthy();
    expect(depth.mock.calls.at(-1)?.[0]).toBe(1);
  });

  it('a swipe let go before its first commit does not hold the stack', async () => {
    const { useNavigation, NavigationStack } = await import('../src');
    let nav!: ReturnType<typeof useNavigation>;
    function Grab() { nav = useNavigation(); return null; }
    reduce();
    const r = render(<NavigationStack><Grab /><p>root</p></NavigationStack>);
    await act(async () => { nav.push(<p>second</p>); });
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    const box = r.container.querySelector('.sg-nav') as HTMLElement;
    vi.spyOn(box, 'getBoundingClientRect').mockReturnValue({ left: 0, right: 400, top: 0, bottom: 600, width: 400, height: 600, x: 0, y: 0, toJSON() {} } as DOMRect);
    act(() => {
      fireEvent.pointerDown(box, { pointerId: 3, button: 0, clientX: 5, clientY: 100, pointerType: 'touch', isPrimary: true });
      fireEvent.pointerMove(window, { pointerId: 3, clientX: 40, clientY: 100, pointerType: 'touch', isPrimary: true });
      fireEvent.pointerUp(window, { pointerId: 3, clientX: 40, clientY: 100, pointerType: 'touch', isPrimary: true });
    });
    await act(async () => { await new Promise((r) => setTimeout(r, 600)); });
    await act(async () => { nav.push(<p>third</p>); });
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(screen.getByText('third')).toBeTruthy();
  });
});
