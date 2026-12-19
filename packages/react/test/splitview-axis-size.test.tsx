/* R-178: a side pane resized beside the main pane (a width) and then moved above or below it (`sidePlacement`) goes back
   to its own size for that layout: the width dragged is not read as a height, nor a height as a width */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { SplitView, type SplitViewProps } from '../src';

const rect = (width: number, height: number) => ({ width, height, top: 0, left: 0, right: width, bottom: height, x: 0, y: 0 }) as DOMRect;
beforeEach(() => {
  /* jsdom has no layout: the SplitView is 1000 × 800, its side pane 360 wide beside the main pane or 240 high above
     or below it */
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.classList.contains('sg-splitview')) return rect(1000, 800);
    if (this.classList.contains('sg-splitview__side')) return /top|bottom/.test((this.parentElement as HTMLElement).dataset.side ?? '') ? rect(1000, 240) : rect(360, 800);
    return rect(0, 0);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const view = (p: Partial<SplitViewProps>) => <SplitView {...(p as SplitViewProps)} sideLabel="Details" side={<p>side</p>} resizable><p>main</p></SplitView>;
const sideS = () => document.querySelector<HTMLElement>('.sg-splitview')!.style.getPropertyValue('--_side-s');

describe('a resized side pane moved to the other axis', () => {
  it.each([
    ['end', 'bottom', 'max(240px, 120px)'],
    ['bottom', 'end', 'max(360px, 240px)'],
  ] as const)('from %s to %s: takes the default size of its new place', (from, to, want) => {
    const { rerender } = render(view({ sidePlacement: from }));
    const handle = screen.getByRole('separator');
    fireEvent.keyDown(handle, { key: 'End' });
    expect(sideS()).not.toBe(want);
    rerender(view({ sidePlacement: to }));
    expect(sideS()).toBe(want);
  });
  it('keeps the size dragged when it moves along the same axis (start and end)', () => {
    const { rerender } = render(view({ sidePlacement: 'end' }));
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'ArrowRight' });
    const dragged = sideS();
    rerender(view({ sidePlacement: 'start' }));
    expect(sideS()).toBe(dragged);
  });
  it('an app\'s own size is used on the new axis', () => {
    const { rerender } = render(view({ sidePlacement: 'end', sideSize: 300 }));
    fireEvent.keyDown(screen.getByRole('separator'), { key: 'End' });
    rerender(view({ sidePlacement: 'top', sideSize: 300 }));
    expect(sideS()).toBe('max(300px, 120px)');
  });
});
