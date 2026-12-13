/* useLatest (utils.ts) and the components that keep an app's callback with it: what they call is the callback that is
   committed, not one from a render React threw away (#498, as #488 did for useControllable) */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Suspense, startTransition, useLayoutEffect, useState, type ReactElement } from 'react';
import { useLatest } from '../src/utils';
import { ActionSheet, Dialog, Drawer, MediaViewer, Popover, RangeCalendar, QuestionRequest, Sheet } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const never = new Promise<never>(() => {});
function Hold({ on }: { on: boolean }) { if (on) throw never; return null; }
const flush = () => act(async () => {});
const esc = () => act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });

/* renders `view(cb)` inside Suspense with `a`, then starts a transition that would pass `b` and suspends */
async function heldWith(view: (cb: (...args: unknown[]) => void) => ReactElement) {
  const a = vi.fn(), b = vi.fn();
  let swap!: () => void;
  function App() {
    const [s, set] = useState<{ f: (...args: unknown[]) => void; hold: boolean }>({ f: a, hold: false });
    swap = () => set({ f: b, hold: true });
    return <Suspense fallback="loading">{view(s.f)}<Hold on={s.hold} /></Suspense>;
  }
  render(<App />);
  await flush(); await flush();
  await act(async () => { startTransition(() => swap()); });
  return { a, b };
}

describe('useLatest', () => {
  it('keeps the committed value while a transition that would replace it is suspended', async () => {
    let read!: () => unknown;
    function Probe({ cb }: { cb: unknown }) { const r = useLatest(cb); read = () => r.current; return null; }
    const { a, b } = await heldWith((cb) => <Probe cb={cb} />);
    expect(read()).toBe(a);
    expect(read()).not.toBe(b);
  });

  it('a child\'s layout effect in the commit that changes the value already reads the new one', () => {
    const a = vi.fn(), b = vi.fn();
    let ref!: { current: () => void };
    function Child({ fire }: { fire: boolean }) {
      useLayoutEffect(() => { if (fire) ref.current(); }, [fire]);
      return null;
    }
    function Parent({ cb, fire }: { cb: () => void; fire: boolean }) { ref = useLatest(cb); return <Child fire={fire} />; }
    const { rerender } = render(<Parent cb={a} fire={false} />);
    rerender(<Parent cb={b} fire />);
    expect(b).toHaveBeenCalledTimes(1);
    expect(a).not.toHaveBeenCalled();
  });
});

describe('overlays call the committed onClose under a suspended transition', () => {
  const cases: [string, (cb: (...args: unknown[]) => void) => ReactElement][] = [
    ['Dialog', (cb) => <Dialog open onClose={cb} title="Confirm" />],
    ['Sheet', (cb) => <Sheet open onClose={cb} title="Edit"><button>in the sheet</button></Sheet>],
    ['ActionSheet', (cb) => <ActionSheet open onClose={cb} title="Share" actions={[{ label: 'Copy', onSelect: () => {} }]} />],
    ['Drawer', (cb) => <Drawer open onClose={cb} title="Filters"><button>in the drawer</button></Drawer>],
    ['Popover', (cb) => <Popover open onClose={cb} anchor={new DOMRect(10, 10, 10, 10)} aria-label="pop"><button>in the popover</button></Popover>],
    ['MediaViewer', (cb) => <MediaViewer open onClose={cb} items={[{ src: 'a.jpg', alt: 'A' }]} aria-label="Photos" />],
  ];
  for (const [name, view] of cases) {
    it(`${name}: Escape`, async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.isConnected ? document.body : null; });
      const { a, b } = await heldWith(view);
      expect(screen.queryByText('loading')).toBeNull();
      esc();
      expect(a).toHaveBeenCalledWith('escape');
      expect(b).not.toHaveBeenCalled();
    });
    it(`${name}: Escape after a render that commits a new onClose calls the new one`, async () => {
      vi.spyOn(HTMLElement.prototype, 'offsetParent', 'get').mockImplementation(function (this: HTMLElement) { return this.isConnected ? document.body : null; });
      const a = vi.fn(), b = vi.fn();
      const { rerender } = render(view(a));
      await flush(); await flush();
      rerender(view(b)); await flush();
      esc();
      expect(b).toHaveBeenCalledWith('escape');
      expect(a).not.toHaveBeenCalled();
    });
  }
});

describe('callbacks reached through a wrapper call the committed one under a suspended transition', () => {
  it('RangeCalendar: picking a start calls the committed onPartial', async () => {
    const { a, b } = await heldWith((cb) => <RangeCalendar defaultMonth={new Date(2026, 0, 1)} onPartial={cb} />);
    fireEvent.click(document.querySelector<HTMLElement>('[data-date="2026-01-15"]')!);
    expect(a).toHaveBeenCalled();
    expect(b).not.toHaveBeenCalled();
  });

  it('QuestionRequest: a Send put off by an IME calls the committed onRespond', async () => {
    const { a, b } = await heldWith((cb) => <QuestionRequest question="Which branch?" onRespond={cb} />);
    const field = screen.getByRole('textbox', { name: 'Your answer' });
    vi.useFakeTimers();
    try {
      fireEvent.compositionStart(field);
      fireEvent.change(field, { target: { value: 'main' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send' }));
      fireEvent.compositionEnd(field);
      act(() => { vi.runAllTimers(); });
    } finally { vi.useRealTimers(); }
    expect(a).toHaveBeenCalledWith({ kind: 'answer', text: 'main' });
    expect(b).not.toHaveBeenCalled();
  });
});
