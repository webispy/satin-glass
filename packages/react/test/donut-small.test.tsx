/* DonutChart: a share thinner than the gap between slices is still drawn (R-342); none at all is not. */
import { afterEach, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { DonutChart } from '../src';

afterEach(cleanup);

it('a small share has a slice, a zero one has none', () => {
  const { container } = render(<DonutChart aria-label="Share" data={[{ label: 'A', value: 1000 }, { label: 'B', value: 1 }, { label: 'C', value: 0 }]} />);
  const d = [...container.querySelectorAll('.sg-donut__ring path')].map((p) => p.getAttribute('d') ?? '');
  expect(d.map((x) => x !== '')).toEqual([true, true, false]);
  /* and has an area: its outer arc does not end where it began */
  const [, from, to] = /^M([\d.,]+)A\S+ 0 [01] 1 ([\d.,]+)/.exec(d[1])!;
  expect(from).not.toBe(to);
});
