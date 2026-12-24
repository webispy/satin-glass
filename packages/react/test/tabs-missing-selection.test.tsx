/* Tabs with no tab holding the selection (#602 R-057): the items came after the first render, the selected tab was
   removed, or the value names none. The tab shown as selected then is the one the default would be: the first that
   is not disabled, with the tab stop and the panel; the first, with no tab stop, when all are disabled. The value
   itself is kept and no onChange is called. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, cleanup, fireEvent, act, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { Tabs, type TabItem } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const A: TabItem = { value: 'a', label: 'A', disabled: true, content: 'Panel A' };
const B: TabItem = { value: 'b', label: 'B', content: 'Panel B' };
const C: TabItem = { value: 'c', label: 'C', content: 'Panel C' };
const read = () => {
  const tabs = screen.getAllByRole('tab'), panel = screen.queryByRole('tabpanel');
  return {
    selected: tabs.filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent),
    stop: tabs.filter((t) => t.tabIndex === 0).map((t) => t.textContent),
    panel: panel?.textContent,
    namedBy: tabs.find((t) => t.id === panel?.getAttribute('aria-labelledby'))?.textContent,
  };
};
const onB = { selected: ['B'], stop: ['B'], panel: 'Panel B', namedBy: 'B' };

describe('Tabs: no tab holds the selection', () => {
  it('items that arrive after the first render: the first enabled tab, not a disabled first one', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Tabs aria-label="t" items={[]} onChange={onChange} />);
    rerender(<Tabs aria-label="t" items={[A, B]} onChange={onChange} />);
    expect(read()).toEqual(onB);
    expect(onChange).not.toHaveBeenCalled();   /* nobody chose: the app is not told of a change */
  });

  it('the same with keepMounted: the panel shown is the enabled tab\'s', () => {
    const { rerender, container } = render(<Tabs aria-label="t" keepMounted items={[]} />);
    rerender(<Tabs aria-label="t" keepMounted items={[A, B]} />);
    const shown = Array.from(container.querySelectorAll<HTMLElement>('.sg-tabs__panel')).filter((p) => !p.hidden);
    expect(shown.map((p) => p.textContent)).toEqual(['Panel B']);
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true']);
  });

  it('the selected tab removed, a disabled one first among the rest', () => {
    const { rerender } = render(<Tabs aria-label="t" defaultValue="c" items={[A, B, C]} />);
    expect(read().selected).toEqual(['C']);
    rerender(<Tabs aria-label="t" defaultValue="c" items={[A, B]} />);
    expect(read()).toEqual(onB);
  });

  it('a value, or a starting value, that names no tab', () => {
    const { unmount } = render(<Tabs aria-label="t" value="gone" items={[A, B]} />);
    expect(read()).toEqual(onB);
    unmount();
    render(<Tabs aria-label="t" defaultValue="gone" items={[A, B]} />);
    expect(read()).toEqual(onB);
  });

  it('an arrow key with no tab focused (the handler\'s own fallback) starts from that tab', () => {
    const onChange = vi.fn();
    render(<Tabs aria-label="t" value="gone" onChange={onChange} items={[A, B, C]} />);
    fireEvent.keyDown(screen.getByRole('tablist'), { key: 'ArrowRight' });
    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('from the tab stop, the arrow key moves the focus and the selection on', () => {
    const onChange = vi.fn();
    render(<Tabs aria-label="t" defaultValue="gone" onChange={onChange} items={[A, B, C]} />);
    const [, b, c] = screen.getAllByRole('tab');
    b.focus();
    fireEvent.keyDown(b, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(c);
    expect(onChange.mock.calls).toEqual([['c']]);
    expect(read().selected).toEqual(['C']);
  });

  it('the tab that held the value comes back: it is selected again', () => {
    const ui = (items: TabItem[]) => <Tabs aria-label="t" defaultValue="c" items={items} />;
    const { rerender } = render(ui([A, B, C]));
    rerender(ui([A, B]));
    expect(read().selected).toEqual(['B']);
    rerender(ui([A, B, C]));
    expect(read()).toEqual({ selected: ['C'], stop: ['C'], panel: 'Panel C', namedBy: 'C' });
  });

  it('a tab chosen by the user meanwhile stays when the old one comes back', async () => {
    const D: TabItem = { value: 'd', label: 'D', content: 'Panel D' };
    const ui = (items: TabItem[]) => <Tabs aria-label="t" defaultValue="c" items={items} />;
    const { rerender } = render(ui([A, B, C, D]));
    rerender(ui([A, B, D]));
    fireEvent.click(screen.getByRole('tab', { name: 'D' }));
    rerender(ui([A, B, C, D]));
    await waitFor(() => expect(read()).toEqual({ selected: ['D'], stop: ['D'], panel: 'Panel D', namedBy: 'D' }));
  });

  it('while the value is still missing, an earlier tab that becomes enabled is the one chosen', async () => {
    const ui = (items: TabItem[]) => <Tabs aria-label="t" value="gone" items={items} />;
    const { rerender } = render(ui([A, B]));
    expect(read().selected).toEqual(['B']);
    rerender(ui([{ ...A, disabled: false }, B]));
    await waitFor(() => expect(read()).toEqual({ selected: ['A'], stop: ['A'], panel: 'Panel A', namedBy: 'A' }));
  });

  it('the first tabs to arrive do not slide in: no panel was shown before, and nobody moved', () => {
    const { rerender } = render(<Tabs aria-label="t" items={[]} />);
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(<Tabs aria-label="t" items={[A, B]} />);
    expect(read().panel).toBe('Panel B');
    expect(anim.mock.contexts.filter((el) => (el as Element).classList.contains('sg-tabs__panel'))).toEqual([]);
  });

  it('late tabs with one that holds the value are left as they were: its panel comes in as it did', () => {
    const { rerender } = render(<Tabs aria-label="t" defaultValue="b" items={[]} />);
    const anim = vi.spyOn(Element.prototype, 'animate');
    rerender(<Tabs aria-label="t" defaultValue="b" items={[{ ...A, disabled: false }, B]} />);
    expect(read().panel).toBe('Panel B');
    expect(anim.mock.contexts.filter((el) => (el as Element).classList.contains('sg-tabs__panel')).length).toBe(2);   /* its fade and its slide */
  });

  it('a press that leaves the tab chosen for want of one is deferred like any other: its panel stays while the next loads', async () => {
    let ready = false, resolve = () => {};
    const gate = new Promise<void>((r) => { resolve = () => { ready = true; r(); }; });
    function Slow() { if (!ready) throw gate; return <>Panel C</>; }
    render(<Suspense fallback="loading"><Tabs aria-label="t" defaultValue="gone" items={[A, B, { ...C, content: <Slow /> }]} /></Suspense>);
    expect(read()).toEqual(onB);
    fireEvent.click(screen.getByRole('tab', { name: 'C' }));
    expect(screen.queryByText('loading')).toBeNull();
    expect(read()).toEqual({ selected: ['C'], stop: ['C'], panel: 'Panel B', namedBy: 'B' });
    await act(async () => { resolve(); await gate; });
    await waitFor(() => expect(read()).toEqual({ selected: ['C'], stop: ['C'], panel: 'Panel C', namedBy: 'C' }));
  });

  it('every tab disabled: the first, as from the start', () => {
    const { rerender } = render(<Tabs aria-label="t" items={[]} />);
    rerender(<Tabs aria-label="t" items={[A, { ...B, disabled: true }]} />);
    expect(read()).toEqual({ selected: ['A'], stop: [], panel: 'Panel A', namedBy: 'A' });
  });

  it('a value that names a disabled tab keeps it: the app chose it', () => {
    render(<Tabs aria-label="t" value="a" items={[A, B]} />);
    expect(read()).toEqual({ selected: ['A'], stop: ['B'], panel: 'Panel A', namedBy: 'A' });
  });
});
