/* Slider's top when max is off the step grid, and onChangeEnd only for a key that changes the value (R-171). */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { Slider } from '../src';

afterEach(cleanup);

const now = () => screen.getByRole('slider').getAttribute('aria-valuenow');

describe('Slider: max off the grid', () => {
  it('End and ↑ stop on the last value on the grid; ← from there moves one step', () => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    render(<Slider aria-label="x" min={0} max={10} step={3} onChange={onChange} onChangeEnd={onChangeEnd} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'End' });
    expect(now()).toBe('9');
    fireEvent.keyDown(s, { key: 'ArrowLeft' });
    expect(now()).toBe('6');
    for (let i = 0; i < 5; i++) fireEvent.keyDown(s, { key: 'ArrowUp' });
    expect(now()).toBe('9');
    expect(onChangeEnd.mock.calls.map((c) => c[0])).toEqual([9, 6, 9]);
  });
  it('a max of 11 by 3 tops at 9 by drag too', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 300, bottom: 20, width: 300, height: 20, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
    try {
      render(<Slider aria-label="x" min={0} max={11} step={3} />);
      const s = screen.getByRole('slider');
      const ev = (type: string, x: number, el: EventTarget = window) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: 10 }));
      act(() => { ev('pointerdown', 150, s); ev('pointermove', 320); ev('pointerup', 320); });
      expect(now()).toBe('9');
    } finally { width.mockRestore(); rect.mockRestore(); }
  });
  it('a max on the grid is still reached, and fine steps still land on it', () => {
    render(<Slider aria-label="x" min={0} max={1} step={0.1} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' });
    expect(now()).toBe('1');
  });
  it('a max on a grid finer than six decimal places is reached by End', () => {
    render(<Slider aria-label="x" min={0} max={0.0000004} step={0.0000002} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' });
    expect(Number(now())).toBe(0.0000004);
  });
  it('steps finer than six decimal places are kept, also below a max off their grid', () => {
    render(<Slider aria-label="x" min={0} max={0.0000005} step={0.0000002} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'ArrowUp' });
    expect(Number(now())).toBe(0.0000002);
    fireEvent.keyDown(s, { key: 'End' });
    expect(Number(now())).toBe(0.0000004);
  });
  it.each([
    ['just past a step', 0, 10000001, 10000000, 10000000],
    ['just short of a step', 0, 0.9999995, 1, 0],
    ['far short of one step', 0, 1, 2000000, 0],
    ['on a fine grid over a large range', 0, 1000000.00003, 0.00001, 1000000.00003],
    ['on a grid from a negative min', -0.3, 0.3, 0.1, 0.3],
    ['off a grid from a negative min', -0.3, 0.25, 0.1, 0.2],
  ])('End with a max %s', (_, min, max, step, top) => {
    render(<Slider aria-label="x" min={min} max={max} step={step} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'End' });
    expect(Number(now())).toBe(top);
  });
});

describe('Slider: onChangeEnd', () => {
  it('a key that changes nothing (Home at the bottom, End at the top) does not call it', () => {
    const onChangeEnd = vi.fn();
    render(<Slider aria-label="x" defaultValue={0} onChangeEnd={onChangeEnd} />);
    const s = screen.getByRole('slider');
    fireEvent.keyDown(s, { key: 'Home' });
    fireEvent.keyDown(s, { key: 'ArrowDown' });
    expect(onChangeEnd).not.toHaveBeenCalled();
    fireEvent.keyDown(s, { key: 'End' });
    fireEvent.keyDown(s, { key: 'End' });
    expect(onChangeEnd.mock.calls).toEqual([[100]]);
  });
});
