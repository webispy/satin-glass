/* R-179: a section taken out of an Accordion while open, then brought back closed, is drawn closed at once: it does not
   start from the height it had when it left and spring shut */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { Accordion, type AccordionItem } from '../src';

afterEach(cleanup);
const a: AccordionItem = { value: 'a', title: 'First', content: 'one' };
const b: AccordionItem = { value: 'b', title: 'Second', content: 'two' };
const region = (v: string) => document.querySelector<HTMLElement>(`.sg-accordion__item[data-value="${v}"] .sg-accordion__region`)!;

describe('an Accordion section that leaves and comes back', () => {
  it('open when it left, closed when it returns: shown closed, with no height of its own to spring from', () => {
    const { rerender } = render(<Accordion items={[a, b]} expanded={['b']} />);
    rerender(<Accordion items={[a]} expanded={['b']} />);
    rerender(<Accordion items={[a]} expanded={[]} />);
    rerender(<Accordion items={[a, b]} expanded={[]} />);
    expect(region('b').style.height).toBe('');
    expect(region('b').closest('.sg-accordion__item')!.hasAttribute('data-open')).toBe(false);
  });
  it('a section that stays still opens on its spring, as before', () => {
    const { rerender } = render(<Accordion items={[a, b]} expanded={[]} />);
    rerender(<Accordion items={[a, b]} expanded={['a']} />);
    expect(region('a').style.height).not.toBe('');
  });
});
