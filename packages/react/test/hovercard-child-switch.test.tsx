/* HoverCard whose child switches between an element and text or nothing (R-158): its hooks keep their order, so
   React does not throw "Rendered fewer hooks" and unmount the tree. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import type { ReactNode } from 'react';
import { HoverCard } from '../src';

afterEach(cleanup);

describe('HoverCard: a child that is not always an element', () => {
  it('element, text, nothing and back render without an error', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const at = (child: ReactNode) => <HoverCard content="Card">{child as never}</HoverCard>;
      const { container, rerender } = render(at(<button type="button">Open</button>));
      expect(container.querySelector('button')?.getAttribute('aria-haspopup')).toBe('dialog');
      rerender(at('plain text'));
      expect(container.textContent).toBe('plain text');
      rerender(at(null));
      expect(container.textContent).toBe('');
      rerender(at(<button type="button">Open</button>));
      expect(container.querySelector('button')?.getAttribute('aria-haspopup')).toBe('dialog');
      expect(err.mock.calls.flat().join(' ')).not.toMatch(/hooks/i);
    } finally { err.mockRestore(); }
  });
  it('open as its element becomes text: the card closes with no error, then and when a parent closes it', async () => {
    const at = (child: ReactNode, open?: boolean) => <HoverCard content="Card" aria-label="About" {...(open === undefined ? { defaultOpen: true } : { open })}>{child as never}</HoverCard>;
    for (const open of [true, undefined]) {
      const { container, rerender } = render(at(<button type="button">Open</button>, open));
      expect(document.querySelector('[role="dialog"]')).not.toBeNull();
      rerender(at('plain text', open));
      expect(container.textContent).toBe('plain text');
      await act(async () => {});
      await vi.waitFor(() => expect(document.querySelector('[role="dialog"]')).toBeNull());
      if (open) rerender(at('plain text', false));
      expect(container.textContent).toBe('plain text');
      cleanup();
    }
  });
  it('Escape on a trigger that then becomes text does not hold off the next trigger', async () => {
    const at = (child: ReactNode) => <HoverCard content="Card" aria-label="About" delay={0}>{child as never}</HoverCard>;
    const card = () => document.querySelector('[role="dialog"]:not([inert])');
    const { container, rerender } = render(at(<button type="button">Open</button>));
    const enter = () => fireEvent.pointerEnter(container.querySelector('button')!, { pointerType: 'mouse' });
    enter();
    await vi.waitFor(() => expect(card()).not.toBeNull());
    await act(async () => {});
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await vi.waitFor(() => expect(card()).toBeNull());
    rerender(at('plain text'));
    rerender(at(<button type="button">Open</button>));
    enter();
    await vi.waitFor(() => expect(card()).not.toBeNull());
  });
  it('a press a parent did not take, on a trigger that then becomes text, does not pin the card opened later', async () => {
    const at = (child: ReactNode, open: boolean) => <HoverCard content={<button type="button">In</button>} aria-label="About" open={open}>{child as never}</HoverCard>;
    const { container, rerender } = render(at(<button type="button">Open</button>, false));
    fireEvent.click(container.querySelector('button')!);
    rerender(at('plain text', false));
    rerender(at(<button type="button">Open</button>, true));
    await act(async () => {});
    expect(document.querySelector('[role="dialog"]')).not.toBeNull();
    expect(document.activeElement).toBe(document.body);
  });
  it('text from the start, with defaultOpen: no card, and no error', () => {
    const { container } = render(<HoverCard content="Card" defaultOpen>{'plain text' as never}</HoverCard>);
    expect(container.textContent).toBe('plain text');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});
