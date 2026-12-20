/* R-048: a read-only Combobox keeps its value: it opens no list, Backspace changes nothing, and it shows none of the
   buttons that would change it. Its text can still be selected and copied, and it still takes the focus */
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { Combobox } from '../src';

const options = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];

describe('a read-only Combobox', () => {
  it('opens no list from a click or the arrow keys', () => {
    render(<Combobox label="Fruit" readOnly options={options} defaultValue="a" />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    expect((input as HTMLInputElement).readOnly).toBe(true);
    fireEvent.click(input);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });
  it('is not changed by text sent to it', () => {
    const change = vi.fn();
    render(<Combobox label="Fruit" readOnly options={options} defaultValue="a" onChange={change} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' }) as HTMLInputElement;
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
  it('an empty required one does not hold back its form', () => {
    const { container } = render(<form><Combobox label="Fruit" name="fruit" readOnly required options={options} /><Combobox label="Other" readOnly multiple options={options} defaultValue={['a']} /></form>);
    expect(container.querySelector('form')!.checkValidity()).toBe(true);
  });
  it.each([['one value', false], ['several values', true]])('shows no buttons, and has them back once it can be changed (%s)', (_, multiple) => {
    const ui = (readOnly: boolean) => (multiple
      ? <Combobox label="Fruit" readOnly={readOnly} multiple options={options} defaultValue={['a', 'b']} />
      : <Combobox label="Fruit" readOnly={readOnly} options={options} defaultValue="a" />);
    const names = () => screen.queryAllByRole('button').map((b) => b.getAttribute('aria-label'));
    const all = [...(multiple ? ['Remove Apple', 'Remove Banana'] : []), 'Clear', 'Show suggestions'];
    const { rerender } = render(ui(false));
    expect(names()).toEqual(all);
    rerender(ui(true));
    expect(names()).toEqual([]);
    rerender(ui(false));
    expect(names()).toEqual(all);
  });
  it.each(['Clear', 'Remove Apple', 'Show suggestions'])('turned read-only with the focus on a button (%s), the input takes it', (name) => {
    const ui = (readOnly: boolean) => <><Combobox label="Fruit" readOnly={readOnly} multiple options={options} defaultValue={['a', 'b']} /><button>Other</button></>;
    const { rerender } = render(ui(false));
    const button = screen.getByRole('button', { name }), input = screen.getByRole('combobox', { name: 'Fruit' }), other = screen.getByRole('button', { name: 'Other' });
    act(() => button.focus());
    rerender(ui(true));
    expect(document.activeElement).toBe(input);
    /* the focus elsewhere by then stays there */
    rerender(ui(false));
    act(() => screen.getByRole('button', { name }).focus());
    act(() => other.focus());
    rerender(ui(true));
    expect(document.activeElement).toBe(other);
  });
  it('a focused button that left for another reason is forgotten: turned read-only later, the field takes no focus', () => {
    const ui = (value: string | null, readOnly: boolean) => <Combobox label="Fruit" readOnly={readOnly} options={options} value={value} />;
    const { rerender } = render(ui('a', false));
    act(() => screen.getByRole('button', { name: 'Clear' }).focus());
    rerender(ui(null, false));
    rerender(ui(null, true));
    expect(document.activeElement).toBe(document.body);
  });
  it('disabled as well, it looks as a disabled one does', () => {
    const { container } = render(<><Combobox aria-label="x" id="x" disabled options={options} defaultValue="a" /><Combobox aria-label="x" id="x" disabled readOnly options={options} defaultValue="a" /></>);
    const [only, both] = container.querySelectorAll('.sg-combobox');
    both.querySelector('input')!.removeAttribute('readonly');
    expect(both.outerHTML).toBe(only.outerHTML);
  });
  it('with several values, keeps them through Backspace', () => {
    const change = vi.fn();
    render(<Combobox label="Fruit" readOnly multiple options={options} defaultValue={['a', 'b']} onChange={change} />);
    const input = screen.getByRole('combobox', { name: 'Fruit' });
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(change).not.toHaveBeenCalled();
    expect(screen.getByText('Apple')).toBeTruthy();
    expect(screen.getByText('Banana')).toBeTruthy();
  });
});
