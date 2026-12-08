/* StatusDot (#127): a closed set of states, each its own shape; named only when given a label. */
import { describe, it, expect, afterEach } from 'vitest';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { render, screen, cleanup } from '@testing-library/react';
import { StatusDot } from '../src';

afterEach(cleanup);

describe('StatusDot', () => {
  it('hidden from screen readers without a label (or with a blank one), an image named by it with one', () => {
    const { container, rerender } = render(<StatusDot status="running" />);
    const el = container.firstElementChild!;
    expect(el.getAttribute('aria-hidden')).toBe('true'); expect(el.hasAttribute('role')).toBe(false);
    rerender(<StatusDot status="running" label="  " />);
    expect(container.firstElementChild!.getAttribute('aria-hidden')).toBe('true');
    rerender(<StatusDot status="failed" label="Search failed" />);
    const img = screen.getByRole('img', { name: 'Search failed' });
    expect(img.hasAttribute('aria-hidden')).toBe(false); expect(img.getAttribute('data-status')).toBe('failed');
    expect(img.tabIndex).toBe(-1);
  });
  it('each state draws its own shape, the same on the server', () => {
    const shapes = (['idle', 'running', 'done', 'failed', 'waiting', 'skipped', 'stopped', 'unknown'] as const).map((status) => {
      const html = renderToString(createElement(StatusDot, { status }));
      const { container } = render(<StatusDot status={status} />);
      expect(container.innerHTML).toBe(html);
      cleanup();
      return [...html.matchAll(/class="sg-statusdot__(\w+)[" ]/g)].map((m) => m[1]).join('+');
    });
    expect(shapes).toEqual(['svg+ring', 'svg+ring+core', 'svg+disc+ink', 'svg+disc+ink', 'svg+ring+mark', 'svg+ring+mark', 'svg+stop', 'svg+ring']);
    /* stopped: a square with no ring (a ringed square reads as running's dot); unknown: a ring of eight dashes */
    const { container } = render(<><StatusDot status="stopped" /><StatusDot status="unknown" /></>);
    expect(container.querySelector('[data-status="stopped"] .sg-statusdot__ring')).toBeNull();
    expect(container.querySelector('[data-status="stopped"] rect')).toBeTruthy();
    const dashed = container.querySelector('[data-status="unknown"] .sg-statusdot__ring')!;
    expect(dashed.getAttribute('class')).toBe('sg-statusdot__ring sg-statusdot__ring--dashed'); expect(dashed.getAttribute('pathLength')).toBe('32');
    /* the tick and the exclamation are different glyphs */
    const ink = (status: 'done' | 'failed') => render(<StatusDot status={status} />).container.querySelector('.sg-statusdot__ink')!.getAttribute('d');
    expect(ink('done')).not.toBe(ink('failed'));
    /* the pause bars and the strike are different marks */
    const mark = (status: 'waiting' | 'skipped') => render(<StatusDot status={status} />).container.querySelector('.sg-statusdot__mark')!.getAttribute('d');
    expect(mark('waiting')).not.toBe(mark('skipped'));
  });
});
