/* R-048: a read-only Combobox keeps its value: it opens no list, and choosing, clearing, Backspace and a chip's
   remove button change nothing. Its text can still be selected and copied, and it still takes the focus */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Combobox } from '../src';

const options = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];

describe('a read-only Combobox', () => {
  it('opens no list from a click, the arrow keys or the toggle', () => {
    render(<Combobox label="Fruit" readOnly options={options} defaultValue="a" />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    expect((input as HTMLInputElement).readOnly).toBe(true);
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.click(screen.getByRole('button', { name: 'Show suggestions' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });
  it('is not cleared by its clear button, nor changed by text sent to it', () => {
    const change = vi.fn();
    render(<Combobox label="Fruit" readOnly options={options} defaultValue="a" onChange={change} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' }) as HTMLInputElement;
    const clear = screen.queryByRole('button', { name: 'Clear' });
    if (clear) fireEvent.click(clear);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.blur(input);
    expect(change).not.toHaveBeenCalled();
    expect(input.value).toBe('Apple');
  });
  it('turned read-only while its text is being changed: the value stays, its text comes back and the list closes', () => {
    const change = vi.fn();
    const ui = (readOnly: boolean) => <Combobox label="Fruit" readOnly={readOnly} options={options} defaultValue="a" onChange={change} />;
    const { rerender } = render(ui(false));
    const input = screen.getByRole('combobox', { name: 'Fruit' }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    expect(input.getAttribute('aria-expanded')).toBe('true');
    rerender(ui(true));
    expect([input.value, input.getAttribute('aria-expanded')]).toEqual(['Apple', 'false']);
    fireEvent.blur(input);
    expect(change).not.toHaveBeenCalled();
  });
  it('keeps a starting text of its own when left', () => {
    const text = vi.fn();
    render(<Combobox label="Fruit" readOnly options={options} defaultValue="a" defaultInputValue="Any apple" onInputChange={text} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' }) as HTMLInputElement;
    fireEvent.focus(input); fireEvent.blur(input);
    expect(input.value).toBe('Any apple');
    expect(text).not.toHaveBeenCalled();
  });
  it('its buttons are unavailable, and an empty required one does not hold back its form', () => {
    const { container } = render(<form><Combobox label="Fruit" name="fruit" readOnly required options={options} /><Combobox label="Other" readOnly multiple options={options} defaultValue={['a']} /></form>);
    expect(container.querySelector('form')!.checkValidity()).toBe(true);
    const buttons = screen.getAllByRole('button');
    expect(buttons.map((b) => b.getAttribute('aria-disabled'))).toEqual(buttons.map(() => 'true'));
  });
  it('with several values, keeps them through Backspace and a chip\'s remove button', () => {
    const change = vi.fn();
    render(<Combobox label="Fruit" readOnly multiple options={options} defaultValue={['a', 'b']} onChange={change} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    fireEvent.keyDown(input, { key: 'Backspace' });
    const remove = screen.queryByRole('button', { name: 'Remove Apple' });
    if (remove) fireEvent.click(remove);
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByText('Apple')).toBeTruthy();
    expect(screen.getByText('Banana')).toBeTruthy();
  });
});
