/* TextField with an empty error (#603, R-051): `error={errors.name ?? ''}` is how a form library's message is often
   passed, and '' is no error: the field is not invalid. Its helper text was dropped all the same (any string took the
   helper's place), and with it the field's description. Select, Combobox and the pickers already keep theirs. */
import { describe, it, expect } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { NumberField, TextField } from '../src';

const help = () => document.querySelector('.sg-field__help');
const described = (el: HTMLElement) => (el.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent);

describe('TextField: an empty error is no error', () => {
  it.each([['a single line', false], ['multi-line', true]])('%s: the helper text stays, shown and as the description', (_, multiline) => {
    const { rerender } = render(<TextField label="Password" helperText="At least 8 characters" error="" multiline={multiline as true} />);
    const field = screen.getByRole('textbox');
    expect(field.hasAttribute('aria-invalid')).toBe(false);
    expect(help()?.textContent).toBe('At least 8 characters');
    expect(described(field)).toEqual(['At least 8 characters']);
    /* a message takes the helper's place, and gives it back once it is empty again */
    rerender(<TextField label="Password" helperText="At least 8 characters" error="Too short" multiline={multiline as true} />);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(help()?.textContent).toBe('Too short');
    expect(described(field)).toEqual(['Too short']);
    rerender(<TextField label="Password" helperText="At least 8 characters" error="" multiline={multiline as true} />);
    expect(field.hasAttribute('aria-invalid')).toBe(false);
    expect(described(field)).toEqual(['At least 8 characters']);
  });
  it('the app\'s own description comes first, then the helper text', () => {
    render(<><p id="rules">Shared with your team</p><TextField label="Password" helperText="At least 8 characters" error="" aria-describedby="rules" /></>);
    expect(described(screen.getByRole('textbox'))).toEqual(['Shared with your team', 'At least 8 characters']);
    expect(screen.getByRole('textbox', { description: 'Shared with your team At least 8 characters' })).toBeTruthy();
  });
  it('an empty error with no helper text: nothing under the field, no description', () => {
    render(<TextField label="Name" error="" />);
    expect(help()).toBeNull();
    expect(screen.getByRole('textbox').hasAttribute('aria-describedby')).toBe(false);
  });
  it('error as `true` marks the field invalid and keeps the helper text; `false`, 0, null and undefined are no error', () => {
    const { rerender } = render(<TextField label="Name" helperText="As on your card" error />);
    const field = screen.getByRole('textbox');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(help()?.textContent).toBe('As on your card');
    for (const none of [false, 0, null, undefined]) {
      rerender(<TextField label="Name" helperText="As on your card" error={none} />);
      expect(field.hasAttribute('aria-invalid'), String(none)).toBe(false);
      expect(help()?.textContent, String(none)).toBe('As on your card');
    }
  });
  it('a message that is an element takes the helper text\'s place', () => {
    render(<TextField label="Name" helperText="As on your card" error={<b>Required</b>} />);
    expect(help()?.textContent).toBe('Required');
  });
});

describe('NumberField: an empty error is no error', () => {
  const box = () => screen.getByRole('spinbutton') as HTMLInputElement;
  it('the helper text stays, shown and as the description', () => {
    render(<NumberField label="Amount" helperText="Enter an amount" error="" />);
    expect(box().hasAttribute('aria-invalid')).toBe(false);
    expect(help()?.textContent).toBe('Enter an amount');
    expect(described(box())).toEqual(['Enter an amount']);
  });
  it('the field\'s own message for text that is no number is shown', () => {
    render(<NumberField label="Amount" helperText="Enter an amount" error="" />);
    fireEvent.focus(box()); fireEvent.input(box(), { target: { value: '12a' } }); fireEvent.blur(box());
    expect(box().getAttribute('aria-invalid')).toBe('true');
    expect(help()?.textContent).toBe('Enter a number');
    expect(described(box())).toEqual(['Enter a number']);
  });
  it('a message still takes their place: the helper text\'s, and the field\'s own', () => {
    const { rerender } = render(<NumberField label="Amount" helperText="Enter an amount" error="Too much" />);
    expect(help()?.textContent).toBe('Too much');
    rerender(<NumberField label="Amount" helperText="Enter an amount" error="" />);
    fireEvent.focus(box()); fireEvent.input(box(), { target: { value: '12a' } }); fireEvent.blur(box());
    expect(help()?.textContent).toBe('Enter a number');
    rerender(<NumberField label="Amount" helperText="Enter an amount" error="Too much" />);
    expect(help()?.textContent).toBe('Too much');
    expect(described(box())).toEqual(['Too much']);
  });
});
