/* R-173 (Stepper; Slider's was #637): a step finer than six decimal places moves the value */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Stepper } from '../src';

const plus = () => screen.getByRole('button', { name: 'Increase n' });

describe('a Stepper with a fine step', () => {
  it.each([[0.0000001, 1e-7], [0.00000025, 2.5e-7], [1e-9, 1e-9], [1.2345e-7, 1.2345e-7], [1e-101, 1e-101]])('of %s moves by it', (step, want) => {
    const change = vi.fn();
    render(<Stepper label="n" defaultValue={0} step={step} onChange={change} />);
    fireEvent.click(plus());
    fireEvent.click(plus());
    expect(change.mock.calls.map((c) => c[0])).toEqual([want, Number((2 * want).toPrecision(12))]);
  });
  it.each([[1.2e-7, 1e-7, 2.2e-7], [4.9e-8, 1e-7, 1.49e-7], [0, 1.234567890123456e-101, 1.234567890123456e-101], [0.30000000000000004, 0.1, 0.4]])('from %s by %s gives %s', (from, step, want) => {
    const change = vi.fn();
    render(<Stepper label="n" value={from} step={step} onChange={change} />);
    fireEvent.click(plus());
    expect(change).toHaveBeenLastCalledWith(want);
  });
  it('lands on the step from a value off it as before, with no float noise', () => {
    const change = vi.fn();
    render(<Stepper label="n" defaultValue={0.1} step={0.2} onChange={change} />);
    fireEvent.click(plus());
    expect(change).toHaveBeenLastCalledWith(0.3);
  });
});
