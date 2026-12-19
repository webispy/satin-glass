/* R-169: a LogView whose lines keep their number and length but one in the middle is rewritten searches them again:
   the matches, their count and their marks are those of the new text */
import { describe, it, expect, afterEach } from 'vitest';
import { act } from 'react';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { LogView } from '../src';

afterEach(cleanup);
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 200)); });
const status = () => document.querySelector('.sg-logview > [role="status"]')!.textContent;
const marks = () => document.querySelectorAll('mark').length;
const search = async (text: string) => {
  fireEvent.click(screen.getByRole('button', { name: 'Search log' }));
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: text } });
  await settle();
};
const six = ['start', 'ok', 'ok', 'ok', 'ok', 'end'];

describe('a LogView with a line in the middle rewritten', () => {
  it.each([1, 3])('at index %i: finds the error the new text holds', async (i) => {
    const { rerender } = render(<LogView lines={six} defaultFollow={false} />);
    await search('error');
    expect(status()).toBe('No matches');
    const next = six.slice(); next[i] = 'an error';
    rerender(<LogView lines={next} defaultFollow={false} />);
    await settle();
    expect(marks()).toBe(1);
    expect(status()).toBe(`1 of 1, line ${i + 1}`);
  });
  it('drops the matches of a line that no longer has them', async () => {
    const before = ['start', 'an error', 'ok', 'ok', 'ok', 'end'];
    const { rerender } = render(<LogView lines={before} defaultFollow={false} />);
    await search('error');
    expect(marks()).toBe(1);
    rerender(<LogView lines={['start', 'fixed', 'ok', 'ok', 'ok', 'end']} defaultFollow={false} />);
    await settle();
    expect(marks()).toBe(0);
    expect(status()).toBe('No matches');
  });
  it('keeps searching appended lines as before', async () => {
    const { rerender } = render(<LogView lines={six} defaultFollow={false} />);
    await search('error');
    rerender(<LogView lines={[...six, 'an error']} defaultFollow={false} />);
    await settle();
    expect(marks()).toBe(1);
  });
});
