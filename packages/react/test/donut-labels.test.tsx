/* DonutChart with two slices of the same label (R-163): no duplicate keys, and after the data changes the ring, the
   legend and the data still match, one for one. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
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
