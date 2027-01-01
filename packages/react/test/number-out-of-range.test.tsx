/* NumberField past its range (#933): by default what was typed stays and is an error; with outOfRange="clamp" it becomes
   the limit, and the field says so; a whole number too long to hold exactly is an error in both. */
import { describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, act } from '@testing-library/react';
import { useState, type ComponentProps, type FormEvent } from 'react';
import { NumberField, ThemeProvider, createTheme } from '../src';

const box = () => screen.getByRole('spinbutton') as HTMLInputElement;
const type = (text: string) => { fireEvent.focus(box()); fireEvent.input(box(), { target: { value: text } }); };
const leave = () => fireEvent.blur(box());
const key = (k: string) => fireEvent.keyDown(box(), { key: k });
const help = () => document.querySelector('.sg-field__help')?.textContent;
const said = () => document.querySelector('[aria-live]')!.textContent;
const field = (o: ComponentProps<typeof NumberField> = {}) => { const onChange = vi.fn(); const r = render(<NumberField label="n" onChange={onChange} {...o} />); return { ...r, onChange }; };

describe('a number out of range, by default', () => {
  it('stays as typed, is marked and explained, and is not committed', () => {
    const { onChange } = field({ min: 1, max: 12, defaultValue: 3, helperText: 'How many' });
    type('40');
    expect([box().getAttribute('aria-invalid'), help(), box().validity.customError]).toEqual([null, 'How many', true]);   /* not while typing, but a submit is stopped */
    leave();
    expect([box().value, box().getAttribute('aria-invalid'), box().getAttribute('aria-valuenow'), help(), said()]).toEqual(['40', 'true', null, 'Enter a value from 1 to 12', 'Enter a value from 1 to 12']);
    expect(box().getAttribute('aria-describedby')).toContain(document.querySelector('.sg-field__help')!.id);
    expect(onChange).not.toHaveBeenCalled();
    type('12'); leave();
    expect([onChange.mock.calls, box().getAttribute('aria-invalid'), box().validity.customError, help()]).toEqual([[[12]], null, false, 'How many']);
  });
  it('names the one limit there is, in the field\'s own writing with its unit', () => {
    const { rerender } = field({ min: 0, unit: 'kg' });
    type('-5'); leave();
    expect(help()).toBe('Enter at least 0 kg');
    rerender(<NumberField label="n" max={1} formatOptions={{ style: 'percent' }} />);
    type('101'); leave();
    expect(help()).toBe('Enter at most 100%');
  });
  it('does not round a limit into one it refuses', () => {
    field({ max: 9.999, formatOptions: { style: 'currency', currency: 'USD' } });
    type('12'); leave();
    expect(help()).toBe('Enter at most $9.999');
  });
  it('Enter marks it, a key that steps mends it, and Home and End go to the limits', () => {
    const { onChange } = field({ min: 0, max: 10, defaultValue: 5 });
    type('-5'); key('Enter');
    expect([onChange.mock.calls, box().getAttribute('aria-invalid')]).toEqual([[], 'true']);
    key('ArrowUp');
    expect([onChange.mock.calls, box().value, box().getAttribute('aria-invalid'), said()]).toEqual([[[0]], '0', null, '']);
    type('-99'); key('Home');
    expect([onChange.mock.calls.length, box().value, help(), said()]).toEqual([1, '0', undefined, '']);
    type('99'); key('End');
    expect([onChange.mock.lastCall, box().value, help()]).toEqual([[10], '10', undefined]);
  });
  it('the key that steps back to the value the app has clears the error too', () => {
    const { onChange } = field({ min: 0, max: 10, defaultValue: 10 });
    type('50'); leave(); fireEvent.focus(box()); key('ArrowDown');
    expect([onChange.mock.calls, box().value, box().getAttribute('aria-invalid')]).toEqual([[], '10', null]);
  });
  it('a form is not sent the number; with noValidate it gets the last one taken', () => {
    const sent: unknown[] = [];
    const form = (noValidate: boolean) => <form noValidate={noValidate} onSubmit={(e) => { e.preventDefault(); sent.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" max={10} defaultValue={4} /></form>;
    const { rerender } = render(form(false));
    act(() => box().focus());
    fireEvent.input(box(), { target: { value: '40' } });
    fireEvent.submit(box().form!);
    expect([sent, help()]).toEqual([[], 'Enter at most 10']);
    rerender(form(true));
    fireEvent.submit(box().form!);
    expect(sent).toEqual(['4']);
  });
  it('a submit that never leaves the field says why, once the browser has stopped it', () => {
    const sent: unknown[] = [], onInvalid = vi.fn();
    render(<form onSubmit={(e) => { e.preventDefault(); sent.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" max={10} defaultValue={4} onInvalid={onInvalid} /></form>);
    act(() => box().focus());
    fireEvent.input(box(), { target: { value: '40' } });
    act(() => box().form!.requestSubmit());
    expect([sent, onInvalid.mock.calls.length, help(), box().getAttribute('aria-invalid'), box().value]).toEqual([[], 1, 'Enter at most 10', 'true', '40']);
  });
  it('is announced once', async () => {
    field({ max: 10 });
    const live = document.querySelector('[aria-live]')!, heard: string[] = [];
    const mo = new MutationObserver(() => heard.push(live.textContent!)); mo.observe(live, { childList: true, characterData: true, subtree: true });
    type('40'); key('Enter'); leave(); await act(async () => {});
    mo.disconnect();
    expect(heard).toEqual(['Enter at most 10']);
  });
  it('leaving the field takes a number the range has come to allow', () => {
    const { rerender, onChange } = field({ max: 10 });
    type('40'); leave();
    rerender(<NumberField label="n" max={50} onChange={onChange} />);
    fireEvent.focus(box()); leave();
    expect(onChange.mock.calls).toEqual([[40]]);
  });
  it('text that was no number stays one when the locale changes', () => {
    const { rerender, onChange } = field({ locale: 'en-US' });
    type('1,5'); leave();
    rerender(<NumberField label="n" locale="de-DE" onChange={onChange} />);
    fireEvent.focus(box()); leave();
    expect([box().value, box().getAttribute('aria-invalid'), onChange.mock.calls]).toEqual(['1,5', 'true', []]);
  });
  it('a theme whose words are empty changes no rule', () => {
    const { onChange } = field({ max: 10 });
    cleanup();
    render(<ThemeProvider theme={createTheme({ locale: 'en-US', messages: { numberRange: () => '', numberTooLong: '' } })}><NumberField label="n" max={10} onChange={onChange} /></ThemeProvider>);
    type('40'); leave();
    expect([onChange.mock.calls, box().validity.customError, help()]).toEqual([[], true, 'Enter at most 10']);
  });
  it('a range that changes to take it lets the next submit commit it, without a call before', () => {
    const on = vi.fn(), sent: unknown[] = [];
    const form = (max: number) => <form onSubmit={(e) => { e.preventDefault(); sent.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" max={max} defaultValue={4} onChange={on} /></form>;
    const { rerender } = render(form(10));
    type('40'); leave();
    rerender(form(50));
    expect([box().value, box().getAttribute('aria-invalid'), help(), on.mock.calls.length]).toEqual(['40', null, undefined, 0]);
    fireEvent.submit(box().form!);
    expect([sent, on.mock.calls]).toEqual([['40'], [[40]]]);
  });
  it('a value the app gives outside the range is kept and shown; the form is stopped, as by the browser\'s own number input', () => {
    const sent = vi.fn((e: FormEvent) => e.preventDefault()), onChange = vi.fn();
    const form = (outOfRange: 'reject' | 'clamp') => <form onSubmit={sent}><NumberField label="n" name="n" max={10} value={40} outOfRange={outOfRange} onChange={onChange} /></form>;
    const { rerender } = render(form('reject'));
    expect([box().value, box().getAttribute('aria-invalid')]).toEqual(['40', null]);
    act(() => box().focus()); act(() => box().blur());
    expect(box().getAttribute('aria-invalid')).toBeNull();
    act(() => box().form!.requestSubmit());
    expect([sent.mock.calls.length, box().value, help()]).toEqual([0, '40', 'Enter at most 10']);
    /* clamp moves what is typed, not what the app gives, in the focus or out of it */
    rerender(form('clamp'));
    act(() => box().form!.requestSubmit());
    act(() => box().focus()); act(() => box().form!.requestSubmit());
    expect([sent.mock.calls.length, new FormData(box().form!).get('n')]).toEqual([2, '40']);
    expect(onChange).not.toHaveBeenCalled();
  });
  it('a typed number is moved once the app asks for clamp, though it is the app\'s own value again', () => {
    const on = vi.fn(), at = (outOfRange: 'reject' | 'clamp') => <NumberField label="n" max={10} value={40} outOfRange={outOfRange} onChange={on} />;
    const { rerender } = render(at('reject'));
    type('040'); leave();
    rerender(at('clamp'));
    fireEvent.focus(box()); leave();
    expect(on.mock.calls).toEqual([[10]]);
  });
  it('a limit finer than Intl writes keeps its percent sign', () => {
    field({ min: 1e-23, formatOptions: { style: 'percent' } });
    type('0'); leave();
    expect(help()).toBe('Enter at least 0.000000000000000000001%');
    cleanup();
    field({ max: -1e-23, formatOptions: { style: 'percent', signDisplay: 'exceptZero' } });
    type('0'); leave();
    expect(help()).toBe('Enter at most -0.000000000000000000001%');
  });
  it('a new value from the app takes the place of what was typed', () => {
    function Later() { const [v, setV] = useState<number | null>(5); return <><NumberField label="n" max={10} value={v} onChange={() => {}} /><button onClick={() => setV(7)}>seven</button></>; }
    render(<Later />);
    type('40'); leave(); fireEvent.click(screen.getByText('seven'));
    expect([box().value, box().getAttribute('aria-invalid'), help()]).toEqual(['7', null, undefined]);
  });
  it('the app\'s own message is shown in its place; error={true} keeps the built-in one', () => {
    const { rerender } = field({ max: 10, error: 'Too many seats' });
    type('40'); leave();
    expect(help()).toBe('Too many seats');
    rerender(<NumberField label="n" max={10} error />);
    expect(help()).toBe('Enter at most 10');
  });
});

describe('outOfRange="clamp"', () => {
  it('shows what it changed until the next edit, and is no error', () => {
    const { onChange } = field({ max: 12, outOfRange: 'clamp', helperText: 'Up to 12' });
    type('40');
    expect(box().validity.customError).toBe(false);
    leave();
    expect([onChange.mock.calls, box().value, help(), said(), box().getAttribute('aria-invalid')]).toEqual([[[12]], '12', 'Changed to 12, the highest allowed', 'Changed to 12, the highest allowed', null]);
    fireEvent.focus(box());
    expect(help()).toBe('Changed to 12, the highest allowed');
    fireEvent.input(box(), { target: { value: '1' } });
    expect(help()).toBe('Up to 12');
  });
  it('says so when the value was the limit already, and not when the parent refuses', () => {
    const { rerender } = field({ max: 12, outOfRange: 'clamp', value: 12 });
    type('40'); leave();
    expect([box().value, help()]).toEqual(['12', 'Changed to 12, the highest allowed']);
    rerender(<NumberField label="n" max={12} outOfRange="clamp" value={5} onChange={() => {}} />);
    type('40'); leave();
    expect([box().value, help()]).toEqual(['5', undefined]);
  });
});

describe('the sentence of a clamp', () => {
  it('names the limit itself, and goes when a key steps or the limit changes', () => {
    const at = (max: number) => <NumberField label="n" max={max} outOfRange="clamp" formatOptions={{ style: 'currency', currency: 'USD' }} />;
    const { rerender } = render(at(9.999));
    type('12'); leave();
    expect([help(), said()]).toEqual(Array(2).fill('Changed to $9.999, the highest allowed'));
    rerender(at(20));
    expect([help(), said()]).toEqual([undefined, '']);
    type('30'); leave(); fireEvent.focus(box()); key('End');
    expect([help(), said()]).toEqual([undefined, '']);
  });
});

describe('a whole number too long to hold exactly', () => {
  it.each(['reject', 'clamp'] as const)('is an error with outOfRange="%s", and takes no step', (outOfRange) => {
    const { onChange } = field({ outOfRange });
    type('9999999999999999999'); leave();
    expect([onChange.mock.calls, box().value, help(), box().validity.customError]).toEqual([[], '9999999999999999999', 'Enter a number with fewer digits', true]);
    fireEvent.focus(box()); key('ArrowUp');
    expect([onChange.mock.calls, box().value]).toEqual([[], '9999999999999999999']);
  });
  it('past a limit, the limit is what matters', () => {
    const { rerender, onChange } = field({ max: 10 });
    type('9999999999999999999'); leave();
    expect(help()).toBe('Enter at most 10');
    rerender(<NumberField label="n" max={10} outOfRange="clamp" onChange={onChange} />);
    type('9'.repeat(400)); leave();
    expect([onChange.mock.calls, help()]).toEqual([[[10]], 'Changed to 10, the highest allowed']);
  });
  it('one that is held exactly, and a long fraction, are taken', () => {
    const { onChange, rerender } = field({ formatOptions: { style: 'percent' } });
    type('9007199254740993'); leave();   /* its value has two digits fewer before the decimal sign */
    expect([help(), box().getAttribute('aria-valuenow')]).toEqual(['Enter a number with fewer digits', null]);
    type('9'.repeat(400)); leave();
    expect(help()).toBe('Enter a number with fewer digits');
    rerender(<NumberField key="plain" label="n" onChange={onChange} />);
    type('10000000000000000000'); leave(); type('0.33333333333333333333'); leave();
    expect(onChange.mock.calls).toEqual([[1e19], [1 / 3]]);
  });
});
