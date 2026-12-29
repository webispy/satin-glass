/* Controls whose options or value change under the hand, or that are given a value they cannot show (#733). */
import type { ReactElement } from 'react';
import { flushSync } from 'react-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PageControl, SegmentedControl, Slider, Stepper, Tab, TabBar } from '../src';

describe('Slider: a value that is not a number (R-330)', () => {
  let frames: FrameRequestCallback[] = [];
  beforeEach(() => {
    frames = [];
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => frames.push(f));
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200);
  });
  afterEach(() => { vi.restoreAllMocks(); });
  /* frames until none is asked for, or the count runs out */
  const settle = (max = 600) => {
    let n = 0, t = performance.now();
    while (frames.length && n < max) { const due = frames; frames = []; n++; t += 16; act(() => { due.forEach((f) => f(t)); }); }
    return n;
  };
  it('sits at min, comes to rest, and goes on to the next value', () => {
    const { rerender } = render(<Slider aria-label="s" value={25} />);
    const s = screen.getByRole('slider');
    settle();
    rerender(<Slider aria-label="s" value={NaN} />);
    expect(s.getAttribute('aria-valuenow')).toBe('0');
    expect(settle()).toBeLessThan(600);
    expect(s.style.getPropertyValue('--_pos')).toBe('0.00px');
    rerender(<Slider aria-label="s" value={50} />);
    expect(settle()).toBeLessThan(600);
    expect(s.style.getPropertyValue('--_pos')).toBe('100.00px');
  });
  it('a key goes on from min', () => {
    const on = vi.fn();
    render(<Slider aria-label="s" value={NaN} min={10} onChange={on} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(on).toHaveBeenLastCalledWith(11);
  });
  it('a range that is not a number yet does not keep the thumb moving', () => {
    const { rerender } = render(<Slider aria-label="s" value={25} />);
    settle();
    rerender(<Slider aria-label="s" value={25} max={NaN} />);
    expect(settle()).toBeLessThan(600);
    rerender(<Slider aria-label="s" value={50} />);
    expect(settle()).toBeLessThan(600);
    expect(screen.getByRole('slider').style.getPropertyValue('--_pos')).toBe('100.00px');
  });
});

describe('Slider: the digits of min and step (R-417)', () => {
  it.each([
    [{ min: 0.0000004, max: 3.0000004, step: 1 }, 1.0000004],
    [{ min: 0, max: 3, step: 1.00000025 }, 1.00000025],
    [{ min: 0, max: 1, step: 0.1 }, 0.1],
    [{ min: -1e-9, max: 1, step: 0.5 }, 0.499999999],
    [{ min: 0.1234563890123456, max: 9, step: 1 }, 1.123456],
    [{ min: 0.1 + 0.2, max: 5, step: 1.00000025 }, 1.30000025],
    [{ min: 100000000000000.03, max: 100000000000010.03, step: 1 }, 100000000000001.03],
    [{ min: 1000000000000001, max: 1000000000000101, step: 1 }, 1000000000000002],
    [{ min: 100000000000000.4, max: 100000000000010.4, step: 0.1 }, 100000000000000.5],
  ])('%o steps to %d', (range, to) => {
    const on = vi.fn();
    render(<Slider aria-label="s" value={range.min} {...range} onChange={on} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(on).toHaveBeenLastCalledWith(to);
  });
  it.each([
    [{ min: 0, max: 1, step: 0.1 }, 0.2, 0.3],
    [{ min: 1e-17, max: 1, step: 0.1 }, 0.2, 0.3],
    [{ min: 0, max: 9, step: 1 / 3 }, 2 / 3, 1],
    [{ min: 0.1 + 0.2, max: 9, step: 0.1 }, 0.4, 0.5],
    [{ min: 0, max: 4e15, step: 1.0000000000000004 }, 2e15, 2000000000000001],
  ])('%o: a sum does not show its own error', (range, from, to) => {
    const on = vi.fn();
    render(<Slider aria-label="s" value={from} {...range} onChange={on} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowRight' });
    expect(on).toHaveBeenLastCalledWith(to);
  });
  it('a key below min leaves min as it was given', () => {
    render(<Slider aria-label="s" defaultValue={0.1234563890123456} min={0.1234563890123456} max={9} step={1} />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowDown' });
    expect(screen.getByRole('slider').getAttribute('aria-valuenow')).toBe('0.1234563890123456');
  });
});

describe('Stepper: a hold goes by the options of the moment (R-326)', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  const up = () => screen.getByRole('button', { name: /Increase/ }), down = () => screen.getByRole('button', { name: /Decrease/ });
  const live = () => document.querySelector('.sg-stepper__value')!.getAttribute('aria-live');
  const pass = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  it('a new max and step before the first repeat', () => {
    const on = vi.fn();
    const { rerender } = render(<Stepper defaultValue={0} max={100} step={10} onChange={on} />);
    fireEvent.pointerDown(up(), { button: 0, pointerId: 1 });
    rerender(<Stepper defaultValue={0} max={5} step={1} onChange={on} />);
    pass(485);
    expect(on.mock.calls).toEqual([[1]]);
    pass(80 * 3);
    expect(live()).toBe('off');
    /* the new max ends the hold, so its number is announced */
    pass(80);
    expect(live()).toBe('polite');
    pass(2000);
    expect(on.mock.calls.map(([v]) => v)).toEqual([1, 2, 3, 4, 5]);
  });
  it('a new min that lifts the value does not end a hold going up', () => {
    const on = vi.fn();
    const { rerender } = render(<Stepper value={0} step={10} onChange={on} />);
    fireEvent.pointerDown(up(), { button: 0, pointerId: 1 });
    on.mockImplementationOnce(() => { flushSync(() => rerender(<Stepper value={0} min={20} step={10} onChange={on} />)); });
    vi.advanceTimersByTime(480);   /* outside act, so that it commits there and then */
    pass(80);
    expect(on.mock.calls.map(([v]) => v)).toEqual([10, 30]);
  });
  it('a new min while it repeats down', () => {
    const on = vi.fn();
    const { rerender } = render(<Stepper defaultValue={50} min={0} step={10} onChange={on} />);
    fireEvent.pointerDown(down(), { button: 0, pointerId: 1 });
    pass(485);
    rerender(<Stepper defaultValue={50} min={38} step={1} onChange={on} />);
    pass(2000);
    expect(on.mock.calls.map(([v]) => v)).toEqual([40, 39, 38]);
  });
});

describe('PageControl: fewer pages than the current one (R-358)', () => {
  const dots = () => screen.getAllByRole('button');
  it('the last page left is current, and the arrows go on from it', () => {
    const on = vi.fn();
    const { rerender } = render(<PageControl count={5} defaultPage={4} onPageChange={on} />);
    rerender(<PageControl count={2} defaultPage={4} onPageChange={on} />);
    expect(dots().map((d) => d.getAttribute('aria-current'))).toEqual([null, 'true']);
    expect(on).not.toHaveBeenCalled();
    dots()[1].focus();
    fireEvent.keyDown(dots()[1], { key: 'ArrowLeft' });
    expect(on.mock.calls).toEqual([[0]]);
    expect(document.activeElement).toBe(dots()[0]);
    expect(dots()[0].getAttribute('aria-current')).toBe('true');
  });
  it('the focus of a dot that went is on the last one left; elsewhere it stays', () => {
    const at = (count: number) => <><button data-testid="out">x</button><PageControl count={count} defaultPage={4} /></>;
    const { rerender } = render(at(5));
    dots()[5].focus();
    rerender(at(2));
    expect(document.activeElement).toBe(dots()[2]);
    rerender(at(5));
    expect(document.activeElement).toBe(dots()[5]);
    screen.getByTestId('out').focus();
    rerender(at(3));
    expect(document.activeElement).toBe(screen.getByTestId('out'));
    screen.getByTestId('out').blur();
    rerender(at(2));
    expect(document.activeElement).toBe(document.body);
  });
  it.each([[2.5, 4, 1], [3, 0.6, 1], [3, NaN, 0]])('count %d, page %d: dot %d is current', (count, page, to) => {
    render(<PageControl count={count} page={page} />);
    expect(dots().findIndex((d) => d.getAttribute('aria-current') === 'true')).toBe(to);
    expect(dots()[to].tabIndex).toBe(0);
  });
  it('a count that is not whole is one number for the dots, their names and the keys', () => {
    const on = vi.fn();
    render(<PageControl count={2.5} onPageChange={on} />);
    expect(dots()[1].getAttribute('aria-label')).toBe('Page 2 of 2');
    dots()[0].focus();
    fireEvent.keyDown(dots()[0], { key: 'End' });
    fireEvent.keyDown(dots()[1], { key: 'ArrowRight' });
    expect(on.mock.calls).toEqual([[1]]);
  });
  it("focus that left is not taken back, whatever the app's onBlur prevents", () => {
    const at = (count: number) => <><button data-testid="out">x</button><PageControl count={count} defaultPage={4} onBlur={(e) => e.preventDefault()} /></>;
    const { rerender } = render(at(5));
    dots()[5].focus();
    screen.getByTestId('out').focus(); screen.getByTestId('out').blur();
    rerender(at(2));
    expect(document.activeElement).toBe(document.body);
  });
  it('pages that went and came back do not take the focus', () => {
    const { rerender } = render(<PageControl count={3} defaultPage={2} />);
    dots()[2].focus();
    rerender(<PageControl count={0} defaultPage={2} />);
    rerender(<PageControl count={3} defaultPage={2} />);
    expect(document.activeElement).toBe(document.body);
  });
  it('a controlled page out of range shows the nearest', () => {
    const { rerender } = render(<PageControl count={3} page={9} />);
    expect(dots().map((d) => d.getAttribute('aria-current'))).toEqual([null, null, 'true']);
    rerender(<PageControl count={3} page={-1} />);
    expect(dots().map((d) => d.getAttribute('aria-current'))).toEqual(['true', null, null]);
    rerender(<PageControl count={0} page={0} />);
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
});

describe('arrow keys go on from the item in focus (R-359)', () => {
  const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });
  it('SegmentedControl: a choice the app declines does not hold the focus', () => {
    const on = vi.fn();
    render(<SegmentedControl aria-label="g" value="a" onChange={on} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }]} />);
    screen.getByRole('radio', { name: 'A' }).focus();
    key('ArrowRight'); key('ArrowRight');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'C' }));
    expect(on.mock.calls).toEqual([['b'], ['c']]);
    key('ArrowLeft');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'B' }));
  });
  it('TabBar: the same', () => {
    const on = vi.fn();
    render(<TabBar value="a" onChange={on}><Tab value="a" label="A" /><Tab value="b" label="B" disabled /><Tab value="c" label="C" /><Tab value="d" label="D" /></TabBar>);
    screen.getByRole('tab', { name: 'A' }).focus();
    key('ArrowRight'); key('ArrowRight');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'D' }));
    expect(on.mock.calls).toEqual([['c'], ['d']]);
  });
  it.each([
    ['its item gone: the one selected', ['a', 'c'], 'c'],
    ['both items gone: the one selected', ['c'], 'c'],
    ['its item disabled: the one selected', ['a', 'c', 'b!'], 'c'],
    ['its item moved: that item', ['b', 'a', 'c'], 'b'],
    ['the item before it gone: its item', ['b', 'c'], 'b'],
  ])('items the app changes in onChange, %s', (_, after, to) => {
    const { rerender } = render(<div />);
    const ui = (keys: string[], v: string): ReactElement => <SegmentedControl aria-label="g" value={v} options={keys.map((k) => ({ value: k[0], label: k[0], disabled: k.endsWith('!') }))} onChange={() => { flushSync(() => rerender(ui(after, to))); }} />;
    rerender(ui(['a', 'b', 'c'], 'a'));
    screen.getByRole('radio', { name: 'a' }).focus();
    key('ArrowRight');
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: to }));
  });
  it('two keys before React commits: the last one is the choice', () => {
    render(<SegmentedControl aria-label="g" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />);
    screen.getByRole('radio', { name: 'A' }).focus();
    act(() => { key('ArrowRight'); key('ArrowLeft'); });
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'A' }));
    expect(screen.getByRole('radio', { name: 'A' }).getAttribute('aria-checked')).toBe('true');
  });
});
