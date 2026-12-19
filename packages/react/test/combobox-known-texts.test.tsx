/* R-195: a Combobox remembers the text of the values it may still need to name (the chosen ones, the default), not of
   every option it was ever given; a chosen value that a search no longer returns keeps its name */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Combobox } from '../src';

const results = (q: string, n = 50) => Array.from({ length: n }, (_, i) => ({ value: `${q}-${i}`, label: `${q} result ${i}` }));

describe('a server-search Combobox', () => {
  it('forgets the text of results that left the list and were never chosen', () => {
    const { rerender } = render(<Combobox label="City" filter="none" options={results('first')} />);
    for (const q of ['second', 'third', 'fourth']) rerender(<Combobox label="City" filter="none" options={results(q)} />);
    /* asked to name a value of the first results that was never chosen, it no longer knows its text */
    rerender(<Combobox label="City" filter="none" options={results('fifth')} value="first-3" />);
    expect((screen.getByRole('combobox', { name: 'City' }) as HTMLInputElement).value).toBe('first-3');
  });
  it('keeps the name of a chosen value that the next results do not hold', () => {
    const { rerender } = render(<Combobox label="City" filter="none" options={results('first')} value="first-3" />);
    for (const q of ['second', 'third']) rerender(<Combobox label="City" filter="none" options={results(q)} value="first-3" />);
    expect((screen.getByRole('combobox', { name: 'City' }) as HTMLInputElement).value).toBe('first result 3');
  });
  it('keeps the name of a choice its parent takes only after the results have changed', () => {
    const ui = (q: string, value: string | null) => <Combobox label="City" filter="none" options={results(q)} value={value} onChange={() => {}} />;
    const { rerender } = render(ui('first', null));
    fireEvent.click(screen.getByRole('combobox', { name: 'City' }));
    fireEvent.click(screen.getByRole('option', { name: 'first result 3' }));
    rerender(ui('second', null));
    rerender(ui('second', 'first-3'));
    expect((screen.getByRole('combobox', { name: 'City' }) as HTMLInputElement).value).toBe('first result 3');
  });
  it('keeps the name of a choice taken after the next one was made', () => {
    const ui = (q: string, value: string[]) => <Combobox label="City" multiple filter="none" options={results(q)} value={value} onChange={() => {}} />;
    const { rerender } = render(ui('first', []));
    const pick = (name: string) => { fireEvent.click(screen.getByRole('combobox', { name: 'City' })); fireEvent.click(screen.getByRole('option', { name })); };
    pick('first result 3');
    rerender(ui('second', []));
    pick('second result 4');
    rerender(ui('third', []));
    rerender(ui('third', ['first-3']));
    expect(screen.getAllByText('first result 3').length).toBeGreaterThan(0);
  });
  it('keeps the names of several chosen values', () => {
    const { rerender } = render(<Combobox label="City" multiple filter="none" options={results('first')} value={['first-1', 'first-2']} />);
    rerender(<Combobox label="City" multiple filter="none" options={results('second')} value={['first-1', 'first-2']} />);
    expect(screen.getByText('first result 1')).toBeTruthy();
    expect(screen.getByText('first result 2')).toBeTruthy();
  });
});
