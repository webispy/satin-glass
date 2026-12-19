/* The drop under the selected segment or tab follows the items when they change and the selected index does not
   (#602 R-039): items that load later, one replaced by a wider one, all gone and back. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { SegmentedControl, Tabs } from '../src';

/* a layout of sorts: an item is as wide as its label, 10 px a letter, after those before it */
const width = (el: Element) => (el.textContent ?? '').length * 10;
const spies: { mockRestore(): void }[] = [];
let frames: FrameRequestCallback[] = [], now = 0;
beforeEach(() => {
  const items = (el: Element) => Array.from(el.parentElement?.querySelectorAll(':scope > [data-sg-item]') ?? []);
  spies.push(
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return width(this); }),
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { const all = items(this); return all.slice(0, Math.max(0, all.indexOf(this))).reduce((s, e) => s + width(e), 0); }),
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => frames.push(f)),
  );
});
afterEach(() => { cleanup(); spies.splice(0).forEach((s) => s.mockRestore()); frames = []; now = 0; });
const settle = () => act(async () => { for (let i = 0; i < 400 && frames.length; i++) { const run = frames; frames = []; now += 16; run.forEach((f) => f(now)); } });
const drop = (c: HTMLElement, cls: string) => {
  const s = c.querySelector<HTMLElement>(cls)!.style, x = /translate3d\(([-\d.]+)px/.exec(s.transform);
  return x ? [Number(x[1]), parseFloat(s.width)] : null;
};
const opts = (...labels: string[]) => labels.map((l) => ({ value: l, label: l }));

describe('the selection\'s drop, when the items change', () => {
  it('Tabs whose items load later: it is there at once, under the first', () => {
    const view = (items: { value: string; label: string; content: string }[]) => <Tabs aria-label="t" items={items} />;
    const { container, rerender } = render(view([]));
    rerender(view([{ value: 'a', label: 'aaaa', content: 'A' }, { value: 'b', label: 'bb', content: 'B' }]));
    const el = container.querySelector<HTMLElement>('[role="tab"]')!;
    expect(drop(container, '.sg-tabs__indicator')).toEqual([0, width(el)]);
  });
  it('a SegmentedControl: the same', () => {
    const { container, rerender } = render(<SegmentedControl aria-label="s" options={[]} value="bb" />);
    rerender(<SegmentedControl aria-label="s" options={opts('bb', 'c')} value="bb" />);
    expect(drop(container, '.sg-segmented__indicator')).toEqual([0, 20]);
  });
  it('a wider option in place of the one before the selected: it goes along', async () => {
    const { container, rerender } = render(<SegmentedControl aria-label="s" options={opts('a', 'bb')} value="bb" />);
    expect(drop(container, '.sg-segmented__indicator')).toEqual([10, 20]);
    rerender(<SegmentedControl aria-label="s" options={opts('aaaaaa', 'bb')} value="bb" />);
    await settle();
    expect(drop(container, '.sg-segmented__indicator')).toEqual([60, 20]);
  });
  it('all gone: none; and back: under the selected one at once', async () => {
    const { container, rerender } = render(<SegmentedControl aria-label="s" options={opts('bb', 'c')} value="bb" />);
    rerender(<SegmentedControl aria-label="s" options={[]} value="bb" />);
    expect(drop(container, '.sg-segmented__indicator')).toBeNull();
    rerender(<SegmentedControl aria-label="s" options={opts('bbbb', 'c')} value="bbbb" />);
    expect(drop(container, '.sg-segmented__indicator')).toEqual([0, 40]);
  });
});
