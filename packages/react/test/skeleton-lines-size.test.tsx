/* R-202: a text Skeleton of several lines gives each line the `height` and `radius` it was given, as one line takes
   them; the last line stays shorter and the width stays the whole block's */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Skeleton } from '../src';

afterEach(cleanup);
const lines = (c: HTMLElement) => Array.from(c.querySelectorAll<HTMLElement>('.sg-skeleton--text'));

describe('a Skeleton of several lines', () => {
  it('gives every line the height and the corners given', () => {
    const { container } = render(<Skeleton lines={3} height={24} radius={10} width={300} />);
    const ls = lines(container);
    expect(ls.map((l) => [l.style.height, l.style.borderRadius])).toEqual([['24px', '10px'], ['24px', '10px'], ['24px', '10px']]);
    expect(ls.map((l) => l.style.width)).toEqual(['', '', '62%']);
    expect(container.querySelector<HTMLElement>('.sg-skeleton-lines')!.style.width).toBe('300px');
  });
  it('takes CSS lengths too', () => {
    const { container } = render(<Skeleton lines={2} height="1.5em" radius="var(--sg-radius-sm)" />);
    expect(lines(container).map((l) => [l.style.height, l.style.borderRadius])).toEqual([['1.5em', 'var(--sg-radius-sm)'], ['1.5em', 'var(--sg-radius-sm)']]);
  });
  it('with neither, leaves them to the stylesheet, as before', () => {
    const { container } = render(<Skeleton lines={3} />);
    expect(lines(container).map((l) => l.getAttribute('style'))).toEqual([null, null, 'width: 62%;']);
  });
});
