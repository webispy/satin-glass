/* Accordion hidden in the middle of a section's opening or closing (#602 R-059): a Suspense boundary showing its
   fallback takes the accordion's layout effects down, and the frames with them. The section is then at rest, its
   styles given back to the stylesheet, and the next change moves it again. jsdom lays nothing out: a content's
   offsetHeight is 0, which Accordion takes as 1 px, so the test reads whether the motion has written its inline
   styles, not their numbers. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { Suspense } from 'react';
import { Accordion } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

const items = [{ value: 'a', title: 'Shipping', content: 'Two days' }, { value: 'b', title: 'Returns', content: 'Thirty days' }];
const frames = (n: number) => { for (let i = 0; i < n; i++) act(() => { vi.advanceTimersByTime(16); }); };
/* what the motion writes on the first section: the region's height, the content's transform and origin, the chevron's turn */
const owned = (root: ParentNode) => {
  const item = root.querySelector('.sg-accordion__item')!;
  const region = item.querySelector<HTMLElement>('.sg-accordion__region')!, con = item.querySelector<HTMLElement>('.sg-accordion__content')!, chev = item.querySelector<HTMLElement>('.sg-accordion__chevron')!;
  return [region.style.height, con.style.transform, con.style.transformOrigin, chev.style.transform].join('|');
};
const REST = '|||';

function setup() {
  vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  const gate = { p: null as Promise<void> | null, wake: () => {} };
  const Gate = () => { if (gate.p) throw gate.p; return null; };
  const ui = (open: string[]) => <Suspense fallback={<p>loading</p>}><Accordion items={items} expanded={open} onExpandedChange={() => {}} /><Gate /></Suspense>;
  const r = render(ui([]));
  /* a plain update with a child that suspends: the boundary hides what it showed */
  const hide = (open: string[]) => { gate.p = new Promise<void>((res) => { gate.wake = res; }); r.rerender(ui(open)); };
  const show = async (open: string[]) => {
    const wake = gate.wake; gate.p = null; wake();
    await act(async () => { await Promise.resolve(); });
    r.rerender(ui(open));
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByText('loading')).toBeNull();
  };
  return { ...r, ui, hide, show };
}

describe('Accordion hidden by a Suspense fallback mid-way', () => {
  it('opening: its styles go back to the stylesheet, and shown again it rests open', async () => {
    const { container, rerender, ui, hide, show } = setup();
    rerender(ui(['a']));
    frames(3);
    expect(owned(container)).not.toBe(REST);
    hide(['a']);
    expect(screen.getByText('loading')).toBeTruthy();
    expect(owned(container)).toBe(REST);
    frames(5);   /* no frame goes on painting while it is hidden */
    expect(owned(container)).toBe(REST);
    await show(['a']);
    frames(5);
    expect([owned(container), container.querySelector('.sg-accordion__item')!.hasAttribute('data-open')]).toEqual([REST, true]);
    expect(screen.getByRole('button', { name: 'Shipping' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('shown again, the next change of `value` moves the section, to the end', async () => {
    const { container, rerender, ui, hide, show } = setup();
    rerender(ui(['a']));
    frames(3);
    hide(['a']);
    await show(['a']);
    rerender(ui([]));
    frames(1);
    const first = owned(container);
    expect(first).not.toBe(REST);
    frames(2);
    expect(owned(container)).not.toBe(first);   /* frames run: it is not one painted frame left for good */
    frames(120);
    expect([owned(container), container.querySelector('.sg-accordion__item')!.hasAttribute('data-open')]).toEqual([REST, false]);
  });

  it('closing: the same', async () => {
    const { container, rerender, ui, hide, show } = setup();
    rerender(ui(['a']));
    frames(120);
    expect(owned(container)).toBe(REST);
    rerender(ui([]));
    frames(1);
    expect(owned(container)).not.toBe(REST);
    hide([]);
    expect(owned(container)).toBe(REST);
    await show([]);
    rerender(ui(['a']));
    frames(2);
    expect(owned(container)).not.toBe(REST);
    frames(120);
    expect(owned(container)).toBe(REST);
  });

  it('a section at rest is left alone, and a press on the heading still opens it afterwards', async () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
    const gate = { p: null as Promise<void> | null, wake: () => {} };
    const Gate = () => { if (gate.p) throw gate.p; return null; };
    const ui = () => <Suspense fallback={<p>loading</p>}><Accordion items={items} /><Gate /></Suspense>;
    const { container, rerender } = render(ui());
    gate.p = new Promise<void>((res) => { gate.wake = res; }); rerender(ui());
    expect(owned(container)).toBe(REST);
    const wake = gate.wake; gate.p = null; wake();
    await act(async () => { await Promise.resolve(); });
    rerender(ui());
    await act(async () => { await Promise.resolve(); });
    fireEvent.click(screen.getByRole('button', { name: 'Shipping' }));
    frames(2);
    expect(owned(container)).not.toBe(REST);
    frames(120);
    expect([owned(container), screen.getByRole('button', { name: 'Shipping' }).getAttribute('aria-expanded')]).toEqual([REST, 'true']);
  });
});
