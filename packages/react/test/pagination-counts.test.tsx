/* Pagination with counts an app did not mean: NaN, Infinity or a fraction from a division (R-166). It shows
   whole pages only, so every button reads a number it can go to and the arrows stop at the ends. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { Pagination } from '../src';

afterEach(cleanup);

const pages = (c: HTMLElement) => [...c.querySelectorAll('.sg-pagination__page')].map((b) => b.textContent);
const steps = (c: HTMLElement) => [...c.querySelectorAll<HTMLButtonElement>('.sg-pagination__step')];

describe('Pagination: counts that are not whole', () => {
  it('a NaN or infinite pageCount is one page, with both arrows off', () => {
    for (const pageCount of [NaN, Infinity, -Infinity]) {
      const onChange = vi.fn();
      const { container } = render(<Pagination page={1} pageCount={pageCount} onPageChange={onChange} />);
      expect(pages(container)).toEqual(['1']);
      expect(steps(container).map((b) => b.getAttribute('aria-disabled'))).toEqual(['true', 'true']);
      cleanup();
    }
  });
  it('a fractional pageCount ends on the last whole page', () => {
    const onChange = vi.fn();
    const { container } = render(<Pagination page={20} pageCount={20.5} onPageChange={onChange} />);
    expect(pages(container).at(-1)).toBe('20');
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('20');
    expect(steps(container)[1].getAttribute('aria-disabled')).toBe('true');
    expect(container.textContent).not.toContain('20.5');
  });
  it('a NaN or fractional page shows a whole page, and the arrows go to whole pages', () => {
    const onChange = vi.fn();
    const { container, rerender } = render(<Pagination page={NaN} pageCount={5} onPageChange={onChange} />);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('1');
    rerender(<Pagination page={2.7} pageCount={5} onPageChange={onChange} />);
    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('2');
    fireEvent.click(steps(container)[1]);
    expect(onChange).toHaveBeenLastCalledWith(3);
  });
  it('a page past the last, Infinity too, is the last, as before', () => {
    for (const page of [9, Infinity]) {
      const { container } = render(<Pagination page={page} pageCount={5} onPageChange={() => {}} />);
      expect(container.querySelector('[aria-current="page"]')?.textContent).toBe('5');
      cleanup();
    }
  });
});
