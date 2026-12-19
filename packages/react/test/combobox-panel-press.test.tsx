/* R-049: a press anywhere on a Combobox's open panel (a group heading, the gap between rows, the status line) keeps
   the focus in the field, so the list stays open and the typed text stays */
import { describe, it, expect } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { Combobox } from '../src';

const options = [
  { label: 'Fruit', options: [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }] },
  { label: 'Vegetables', options: [{ value: 'c', label: 'Carrot' }] },
];

describe('a press on an open Combobox\'s panel', () => {
  it('on a group heading, the list itself or the panel keeps the focus where it is', () => {
    render(<Combobox label="Food" options={options} />);
    const input = screen.getByRole('combobox', { name: 'Food' });
    act(() => input.focus());
    fireEvent.click(input);
    const heading = screen.getByText('Fruit');
    /* fireEvent gives false when the default (moving the focus) was prevented */
    expect(fireEvent.mouseDown(heading)).toBe(false);
    expect(fireEvent.mouseDown(screen.getByRole('listbox'))).toBe(false);
    expect(fireEvent.mouseDown(document.querySelector('.sg-combobox__panel')!)).toBe(false);
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-expanded')).toBe('true');
  });
  it('on the "No results" line keeps the focus too', () => {
    render(<Combobox label="Food" options={options} />);
    const input = screen.getByRole('combobox', { name: 'Food' });
    act(() => input.focus());
    fireEvent.change(input, { target: { value: 'zzz' } });
    expect(fireEvent.mouseDown(screen.getByText('No results'))).toBe(false);
    expect([(input as HTMLInputElement).value, document.activeElement]).toEqual(['zzz', input]);
  });
});
