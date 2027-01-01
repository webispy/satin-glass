/* NumberField whose format changes under an edit (#733 R-321), and with a locale Intl does not take (R-376). */
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { createTheme, NumberField, ThemeProvider, type NumberFieldProps } from '../src';
import { numberSyntax } from '../src/number-format';

const field = () => screen.getByRole('spinbutton') as HTMLInputElement;
const focus = () => act(() => { field().focus(); });
const type = (text: string) => fireEvent.input(field(), { target: { value: text } });
const leave = () => act(() => { field().blur(); });

describe('a format that changes during an edit', () => {
  const at = (props: Partial<NumberFieldProps>, on = vi.fn()) => <NumberField label="n" locale="en-US" onChange={on} {...props} />;
  it('the number typed is read as it was typed, and shown in the new format after', () => {
    const on = vi.fn(), { rerender } = render(at({ defaultValue: null }, on));
    focus(); type('15');
    rerender(at({ defaultValue: null, formatOptions: { style: 'percent' } }, on));
    expect(field().value).toBe('15');
    leave();
    expect(on.mock.calls).toEqual([[15]]);
    expect(field().value).toBe('1,500%');
  });
  it('and the other way: 15 typed as a percent stays 0.15', () => {
    const on = vi.fn(), { rerender } = render(at({ formatOptions: { style: 'percent' } }, on));
    focus(); type('15');
    rerender(at({}, on));
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(on.mock.calls).toEqual([[0.15]]);
    leave();
    expect(field().value).toBe('0.15');
  });
  it('rounds to the digits of the format the edit began in', () => {
    const on = vi.fn(), pct = (maximumFractionDigits: number) => ({ formatOptions: { style: 'percent', maximumFractionDigits } }) as const;
    const { rerender } = render(at(pct(1), on));
    focus(); type('12.395');
    rerender(at(pct(0), on));
    leave();
    expect(on.mock.calls).toEqual([[0.124]]);
    expect(field().value).toBe('12%');
  });
  it('a value not edited yet keeps its writing until the field is left', () => {
    const on = vi.fn(), { rerender } = render(at({ defaultValue: 0.15 }, on));
    focus();
    rerender(at({ defaultValue: 0.15, formatOptions: { style: 'percent' } }, on));
    expect(field().value).toBe('0.15');
    type('0.2'); leave();
    expect(on.mock.calls).toEqual([[0.2]]);
    expect(field().value).toBe('20%');
  });
  it('a unit typed after the number is read, though the field\'s word has changed', () => {
    const on = vi.fn(), { rerender } = render(at({ unit: 'kg' }, on));
    focus(); type('15 kg');
    rerender(at({ unit: 'lb' }, on));
    /* the word shown and spoken is the one that is read */
    expect([document.querySelector('.sg-number__unit')!.textContent, field().getAttribute('aria-valuetext')]).toEqual(['kg', '15 kg']);
    leave();
    expect(on.mock.calls).toEqual([[15]]);
    expect(document.querySelector('.sg-number__unit')!.textContent).toBe('lb');
  });
  it('the arrow keys keep the step of the edit, and the next edit begins in the new format', () => {
    const on = vi.fn(), { rerender } = render(at({ defaultValue: 0.5 }, on));
    focus();
    rerender(at({ defaultValue: 0.5, formatOptions: { style: 'percent' } }, on));
    fireEvent.keyDown(field(), { key: 'ArrowUp' });
    expect([on.mock.calls, field().value]).toEqual([[[1]], '1']);
    leave(); focus();
    expect(field().value).toBe('100');
    fireEvent.keyDown(field(), { key: 'ArrowUp' });
    expect(on).toHaveBeenLastCalledWith(1.01);
  });
  it('disabled in the middle of an edit, the text left there is read as it was typed', () => {
    const on = vi.fn(), percent: Partial<NumberFieldProps> = { formatOptions: { style: 'percent' } }, { rerender } = render(at({}, on));
    focus(); type('15');
    rerender(at({ ...percent, disabled: true }, on));
    rerender(at(percent, on));
    fireEvent.focus(field());
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(on.mock.calls).toEqual([[15]]);
  });
  it('a correction made as the field is left is said as it is then shown', () => {
    const { rerender } = render(at({ max: 10, outOfRange: 'clamp' }));
    focus(); type('15');
    rerender(at({ max: 10, outOfRange: 'clamp', formatOptions: { style: 'percent' } }));
    leave();
    expect(field().value).toBe('1,000%');
    expect(document.querySelector('[aria-live]')!.textContent).toContain('1,000%');
  });
  it('a number left out of range stays that number when the format changes, as it is left and later', () => {
    const on = vi.fn(), pct = { style: 'percent' } as const, help = () => document.querySelector('.sg-field__help')?.textContent;
    const { rerender } = render(at({ max: 10, onChange: on }));
    focus(); type('15');
    rerender(at({ max: 10, onChange: on, formatOptions: pct }));
    leave();
    expect([field().value, field().getAttribute('aria-invalid'), help()]).toEqual(['1500', 'true', 'Enter at most 1,000%']);
    rerender(at({ max: 10, onChange: on }));
    expect([field().value, field().getAttribute('aria-invalid'), help()]).toEqual(['15', 'true', 'Enter at most 10']);
    expect(on).not.toHaveBeenCalled();
  });
});

describe('a locale Intl does not take', () => {
  it('writes numbers as English does, on the server too', () => {
    expect(renderToString(<NumberField label="n" locale="x-company" defaultValue={1234.5} />)).toContain('value="1234.5"');
    expect(renderToString(<ThemeProvider theme={createTheme({ locale: 'x-company' })}><NumberField label="n" defaultValue={2} /></ThemeProvider>)).toContain('value="2"');
    render(<NumberField label="n" locale="x-company" defaultValue={1234.5} />);
    expect(field().value).toBe('1,234.5');
    const s = numberSyntax('x-company', { style: 'percent' });
    expect([s.display(0.15), s.parse('15%')]).toEqual(['15%', 0.15]);
  });
});
