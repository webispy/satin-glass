/* useControllable / useResettable (utils.ts): the setter calls the onChange that is committed, not one from a render
   React threw away (#488) */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Suspense, startTransition, useLayoutEffect, useState } from 'react';
import { useControllable } from '../src/utils';
import { Calendar, RangeCalendar, Switch } from '../src';

afterEach(cleanup);

const never = new Promise<never>(() => {});
function Hold({ on }: { on: boolean }) { if (on) throw never; return null; }

describe('useControllable', () => {
  it('calls the committed onChange while a transition that would replace it is suspended', async () => {
    const a = vi.fn(), b = vi.fn();
    let swap!: () => void;
    function Toggle({ onChange }: { onChange: (v: boolean) => void }) {
      const [on, set] = useControllable<boolean>(undefined, false, onChange);
      return <button onClick={() => set(!on)}>{on ? 'on' : 'off'}</button>;
    }
    function App() {
      const [cb, setCb] = useState<{ f: (v: boolean) => void; hold: boolean }>({ f: a, hold: false });
      swap = () => setCb({ f: b, hold: true });
      return <Suspense fallback="loading"><Toggle onChange={cb.f} /><Hold on={cb.hold} /></Suspense>;
    }
    const { getByRole } = render(<App />);
    await act(async () => { startTransition(() => swap()); });
    /* the transition suspended: the committed tree, with `a`, is still shown */
    expect(getByRole('button').textContent).toBe('off');
    fireEvent.click(getByRole('button'));
    expect(a).toHaveBeenCalledWith(true);
    expect(b).not.toHaveBeenCalled();
  });

  it('a component (Switch) keeps calling its committed onChange under a suspended transition', async () => {
    const a = vi.fn(), b = vi.fn();
    let swap!: () => void;
    function App() {
      const [cb, setCb] = useState<{ f: (v: boolean) => void; hold: boolean }>({ f: a, hold: false });
      swap = () => setCb({ f: b, hold: true });
      return <Suspense fallback="loading"><Switch aria-label="Wi-Fi" onChange={cb.f} /><Hold on={cb.hold} /></Suspense>;
    }
    const { getByRole } = render(<App />);
    await act(async () => { startTransition(() => swap()); });
    fireEvent.click(getByRole('switch'));
    expect(a).toHaveBeenCalledWith(true);
    expect(b).not.toHaveBeenCalled();
  });

  it('Calendar and RangeCalendar call their committed onChange under a suspended transition (their own day hooks)', async () => {
    for (const C of [Calendar, RangeCalendar] as const) {
      const a = vi.fn(), b = vi.fn();
      let swap!: () => void;
      function App() {
        const [cb, setCb] = useState<{ f: (v: unknown) => void; hold: boolean }>({ f: a, hold: false });
        swap = () => setCb({ f: b, hold: true });
        return <Suspense fallback="loading"><C defaultMonth={new Date(2026, 0, 1)} onChange={cb.f as never} /><Hold on={cb.hold} /></Suspense>;
      }
      const { container, unmount } = render(<App />);
      await act(async () => { startTransition(() => swap()); });
      const day = (d: string) => container.querySelector<HTMLElement>(`[data-date="${d}"]`)!;
      fireEvent.click(day('2026-01-15'));
      if (C === RangeCalendar) fireEvent.click(day('2026-01-20'));
      expect(a, C.displayName).toHaveBeenCalled();
      expect(b, C.displayName).not.toHaveBeenCalled();
      unmount();
    }
  });

  it('a child\'s layout effect in the commit that changes onChange already calls the new one (a focus moved, a blur)', () => {
    const a = vi.fn(), b = vi.fn();
    let setter!: (v: boolean) => void;
    function Child({ fire }: { fire: boolean }) {
      /* a child's layout effect runs before its parent's */
      useLayoutEffect(() => { if (fire) setter(true); }, [fire]);
      return null;
    }
    function Toggle({ onChange, fire }: { onChange: (v: boolean) => void; fire: boolean }) {
      const [on, set] = useControllable<boolean>(undefined, false, onChange);
      setter = set;
      return <><Child fire={fire} />{on ? 'on' : 'off'}</>;
    }
    const { rerender } = render(<Toggle onChange={a} fire={false} />);
    rerender(<Toggle onChange={b} fire />);
    expect(b).toHaveBeenCalledWith(true);
    expect(a).not.toHaveBeenCalled();
  });

  it('calls the new onChange once it is committed', () => {
    const a = vi.fn(), b = vi.fn();
    function Toggle({ onChange }: { onChange: (v: boolean) => void }) {
      const [on, set] = useControllable<boolean>(undefined, false, onChange);
      return <button onClick={() => set(!on)}>{on ? 'on' : 'off'}</button>;
    }
    const { getByRole, rerender } = render(<Toggle onChange={a} />);
    rerender(<Toggle onChange={b} />);
    fireEvent.click(getByRole('button'));
    expect(b).toHaveBeenCalledWith(true);
    expect(a).not.toHaveBeenCalled();
  });
});
