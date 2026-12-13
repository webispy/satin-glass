/* values a component keeps in a ref for its handlers (useLatest, utils.ts): a render React threw away (a suspended
   transition) does not change what the committed, still-shown component acts on (#521, after #498's callbacks) */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Suspense, startTransition, useState, type ReactElement } from 'react';
import { HoverCard, MediaViewer, NumberField, Slider, Wheel } from '../src';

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
  it('Slider: a drag ends with the shown value, not the suspended one', async () => {
    const end = vi.fn();
    await held(25, 90, (v) => <Slider aria-label="x" value={v} onChange={() => {}} onChangeEnd={end} />);
    const s = screen.getByRole('slider');
    fireEvent.pointerDown(s, { pointerId: 1, button: 0, clientX: 0, pointerType: 'mouse' });
    fireEvent.pointerUp(window, { pointerId: 1, clientX: 0, pointerType: 'mouse' });
    expect(end).toHaveBeenCalledWith(25);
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
});
