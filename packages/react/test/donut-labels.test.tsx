/* DonutChart with two slices of the same label (R-163): no duplicate keys, and after the data changes the ring, the
   legend and the data still match, one for one; and which slices recede (#918). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { DonutChart } from '../src';

afterEach(cleanup);

describe('DonutChart: repeated labels', () => {
  it('render without a key warning, and stay matched after a change', () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const a = [{ label: 'Other', value: 3, color: 'red' }, { label: 'Web', value: 5, color: 'blue' }, { label: 'Other', value: 2, color: 'green' }];
      const { container, rerender } = render(<DonutChart aria-label="Sources" data={a} />);
      rerender(<DonutChart aria-label="Sources" data={[a[2], a[1]]} />);
      expect(err.mock.calls.flat().join(' ')).not.toMatch(/same key|unique "key"/i);
      const fills = [...container.querySelectorAll<SVGPathElement>('.sg-donut__slice')].map((p) => p.style.fill);
      expect(fills).toEqual(['green', 'blue']);
      expect([...container.querySelectorAll('.sg-donut li')].map((li) => li.textContent)).toEqual([expect.stringMatching(/^Other2/), expect.stringMatching(/^Web5/)]);
    } finally { err.mockRestore(); }
  });
});

it('DonutChart: while a slice is active the others, and only they, are set aside', () => {
  const { container } = render(<DonutChart aria-label="Sources" data={[{ label: 'A', value: 3 }, { label: 'B', value: 5 }, { label: 'C', value: 2 }]} />);
  const aside = () => [...container.querySelectorAll('.sg-donut__slice')].map((p) => p.classList.contains('is-aside'));
  expect(aside()).toEqual([false, false, false]);
  fireEvent.keyDown(container.querySelector('.sg-donut__ring')!, { key: 'ArrowRight' });
  expect(aside()).toEqual([false, true, true]);
});
