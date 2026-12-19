/* R-186: an arrow key held with Alt, Ctrl or Meta (Alt+Left is Back on Windows and Linux, Cmd+Left the line's start on
   macOS) is left to the browser by Tabs and by a SplitView's handle, as StatusBar already leaves it */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SplitView, Tabs } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
/* jsdom has no layout: a SplitView 1000 px wide, its side pane 360 px */
const layout = () => vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
  const w = this.classList.contains('sg-splitview') ? 1000 : this.classList.contains('sg-splitview__side') ? 360 : 0;
  return { width: w, height: w ? 800 : 0, top: 0, left: 0, right: w, bottom: w ? 800 : 0, x: 0, y: 0 } as DOMRect;
});
const items = [{ value: 'a', label: 'One' }, { value: 'b', label: 'Two' }, { value: 'c', label: 'Three' }];
const mods = [{ altKey: true }, { ctrlKey: true }, { metaKey: true }];

describe('Tabs', () => {
  it.each(mods)('with %o: the arrows move nothing and are not taken', (mod) => {
    const change = vi.fn();
    render(<Tabs aria-label="Views" items={items} value="b" onChange={change} />);
    const tab = screen.getByRole('tab', { name: 'Two' });
    tab.focus();
    expect(fireEvent.keyDown(tab, { key: 'ArrowLeft', ...mod })).toBe(true);
    expect(fireEvent.keyDown(tab, { key: 'ArrowRight', ...mod })).toBe(true);
    expect(fireEvent.keyDown(tab, { key: 'Home', ...mod })).toBe(true);
    expect(document.activeElement).toBe(tab);
    expect(change).not.toHaveBeenCalled();
  });
  it('without one: the arrows move, as before', () => {
    render(<Tabs aria-label="Views" items={items} value="b" onChange={() => {}} />);
    const tab = screen.getByRole('tab', { name: 'Two' });
    tab.focus();
    expect(fireEvent.keyDown(tab, { key: 'ArrowRight' })).toBe(false);
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Three' }));
  });
});

describe('a SplitView handle', () => {
  it.each(mods)('with %o: the arrows resize nothing and are not taken', (mod) => {
    layout();
    const size = vi.fn();
    render(<SplitView sideLabel="Details" side={<p>side</p>} resizable onSideSizeChange={size}><p>main</p></SplitView>);
    const handle = screen.getByRole('separator');
    expect(fireEvent.keyDown(handle, { key: 'ArrowLeft', ...mod })).toBe(true);
    expect(fireEvent.keyDown(handle, { key: 'End', ...mod })).toBe(true);
    expect(size).not.toHaveBeenCalled();
  });
  it('without one: the arrows resize, as before', () => {
    layout();
    const size = vi.fn();
    render(<SplitView sideLabel="Details" side={<p>side</p>} resizable onSideSizeChange={size}><p>main</p></SplitView>);
    expect(fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowLeft' })).toBe(false);
    expect(size).toHaveBeenCalledTimes(1);
  });
});
