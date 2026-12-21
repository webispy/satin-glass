/* A side Drawer dragged by a mouse or a pen (#602 R-035): only by its header, so that a press and a move in its body
   select text and never take the panel away; a touch swipes it from anywhere. jsdom has no layout: the panel is 400 px. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Drawer } from '../src';

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => 400);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => 400);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const at = (pointerType: string, x: number) => ({ pointerId: 1, button: 0, pointerType, clientX: x, clientY: 300 });
/* a drag of 250 px toward the end edge, released: far enough to dismiss. What the panel's transform was at each move */
const swipe = (el: Element, pointerType: string) => {
  const panel = screen.getByRole('dialog'), seen: string[] = [];
  fireEvent.pointerDown(el, at(pointerType, 300));
  for (let k = 1; k <= 4; k++) { fireEvent.pointerMove(window, at(pointerType, 300 + (250 * k) / 4)); seen.push(panel.style.transform); }
  fireEvent.pointerUp(window, at(pointerType, 550));
  return seen;
};
const ui = (onClose: () => void) => <Drawer side="end" open onClose={onClose} title="Log"><p>Some text to select</p></Drawer>;

describe('a side Drawer and the pointer that drags it', () => {
  for (const kind of ['mouse', 'pen']) {
    it(`${kind}: not from its body (where the press is left to the text), but by its header`, () => {
      const close = vi.fn();
      render(ui(close));
      const panel = screen.getByRole('dialog');
      /* still at every move, not only once let go */
      expect(swipe(screen.getByText('Some text to select'), kind)).toEqual(['', '', '', '']);
      expect([close.mock.calls.length, panel.style.transform]).toEqual([0, '']);
      expect(swipe(panel.querySelector('.sg-drawer__title')!, kind).at(-1)).not.toBe('');
      expect(close.mock.calls).toEqual([['swipe']]);
    });
  }
  it('touch: from anywhere on it, its body included', () => {
    const close = vi.fn();
    render(ui(close));
    swipe(screen.getByText('Some text to select'), 'touch');
    expect(close.mock.calls).toEqual([['swipe']]);
  });
});
