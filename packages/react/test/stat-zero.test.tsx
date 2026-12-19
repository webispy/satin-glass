/* Stat's direction from a signed zero (R-168): a formatter that always signs writes no change as "+0%" or
   "-0.0%", which is no change, not a rise or a fall. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Stat } from '../src';

afterEach(cleanup);

const shown = (delta: string | number) => {
  const { container } = render(<Stat label="Visits" value="1,204" delta={delta} />);
  const d = container.querySelector('.sg-stat__delta')!;
  const out = { good: d.getAttribute('data-good'), said: d.querySelector('.sg-visually-hidden')!.textContent!.trim() };
  cleanup();
  return out;
};

describe('Stat: a signed zero is no change', () => {
  it('"+0%", "-0.0%", "−0,00 %" and -0 are flat and neutral', () => {
    for (const d of ['+0%', '-0.0%', '−0,00 %', ' +0', -0, '0%']) expect(shown(d)).toEqual({ good: 'neutral', said: 'No change' });
  });
  it('a sign before a number that is not zero still sets the direction', () => {
    expect(shown('+0.1%')).toEqual({ good: 'good', said: 'Up' });
    expect(shown('-0.05%')).toEqual({ good: 'bad', said: 'Down' });
    expect(shown('−10 %')).toEqual({ good: 'bad', said: 'Down' });
    expect(shown('12%')).toEqual({ good: 'good', said: 'Up' });
    expect(shown('+$3')).toEqual({ good: 'good', said: 'Up' });
  });
  it('a change that only begins with a zero keeps its sign', () => {
    for (const d of ['+0:30', '+0\u202f001', '+0 h 15 min']) expect(shown(d)).toEqual({ good: 'good', said: 'Up' });
    expect(shown('-0 h 15 min')).toEqual({ good: 'bad', said: 'Down' });
    expect(shown('-0 (0%)')).toEqual({ good: 'neutral', said: 'No change' });
  });
  it('Arabic and Persian digits and decimal marks are read whole', () => {
    for (const d of ['+0٫5%', '+٠٫٥٪', '+۰٫۵٪']) expect(shown(d)).toEqual({ good: 'good', said: 'Up' });
    for (const d of ['+0٫0%', '+٠٪', '-۰٫۰٪']) expect(shown(d)).toEqual({ good: 'neutral', said: 'No change' });
  });
});
