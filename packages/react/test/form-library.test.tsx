/* The fields with a form library, React Hook Form itself (#824): the Forms guide's own form, `register` on the fields
   that pass the change event, `Controller` on the ones that pass a value. The types are part of it: a field whose
   options no longer take `{...field}` or `{...register()}` fails the type check of this file. */
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReactElement } from 'react';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Controller, useForm, type ControllerRenderProps, type UseFormReturn } from 'react-hook-form';
import { Checkbox, ChipGroup, ChoiceList, Combobox, DatePicker, DateRangePicker, DateTimePicker, NumberField, Radio, RadioGroup, SearchField, SegmentedControl, Select, Slider, Stepper, Switch, TextField, TimePicker, WeekdayPicker, type DateRange } from '../src';
import { OrderForm } from './form-library-example';

const here = dirname(fileURLToPath(import.meta.url));
const SIZES = [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }];

describe('the form of the Forms guide', () => {
  it('is the one tested here', () => {
    const guide = readFileSync(resolve(here, '../../../apps/docs/src/pages/guides.tsx'), 'utf8');
    const example = readFileSync(resolve(here, 'form-library-example.tsx'), 'utf8');
    const code = example.slice(example.indexOf('import ')).trimEnd().replace("'../src'", "'@satin-glass/react'");
    expect(guide.includes('{`' + code + '`}'), 'the guide and form-library-example.tsx differ').toBe(true);
  });

  it('sends what was filled in', async () => {
    const user = userEvent.setup(), onOrder = vi.fn();
    render(<OrderForm onOrder={(order) => onOrder(order)} />);
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'kim@example.com');
    await user.click(screen.getByRole('combobox', { name: /Size/ }));
    await user.click(screen.getByRole('option', { name: 'Large' }));
    await user.type(screen.getByRole('spinbutton', { name: 'Quantity' }), '3');
    await user.click(screen.getByRole('switch', { name: 'It is a gift' }));
    await user.click(screen.getByRole('checkbox', { name: 'I accept the terms' }));
    await user.click(screen.getByRole('button', { name: 'Order' }));
    expect(onOrder.mock.calls).toEqual([[{ email: 'kim@example.com', size: 'l', count: 3, gift: true, terms: true }]]);
  });

  it('says what is missing, and focuses the first such field', async () => {
    const user = userEvent.setup(), onOrder = vi.fn();
    const { container } = render(<OrderForm onOrder={onOrder} />);
    await user.type(screen.getByRole('textbox', { name: 'Email' }), 'kim@example.com');
    await user.click(screen.getByRole('button', { name: 'Order' }));
    expect(onOrder).not.toHaveBeenCalled();
    for (const words of ['Choose a size', 'Enter a quantity', 'Accept the terms to order']) expect(screen.getByText(words)).toBeTruthy();
    expect(container.querySelectorAll('[aria-invalid="true"]')).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByRole('combobox', { name: /Size/ }));
  });
});

describe('register', () => {
  type Q = { q: string };
  function Search({ field, onSend, start = 'x' }: { field: (form: UseFormReturn<Q>) => ReactElement; onSend: (q: string) => void; start?: string }) {
    const form = useForm<Q>({ defaultValues: { q: start } });
    return <form onSubmit={form.handleSubmit((v) => onSend(v.q))}>{field(form)}<button>Send</button></form>;
  }

  it.each<[string, (form: UseFormReturn<Q>) => ReactElement]>([
    ['SearchField', ({ register }) => <SearchField label="Orders" {...register('q')} />],
    ['TextField', ({ register }) => <TextField label="Orders" clearable {...register('q')} />],
  ])('%s: text cleared by its button, then sent with Enter from the field', async (name, field) => {
    const user = userEvent.setup(), onSend = vi.fn();
    render(<Search field={field} onSend={onSend} start="" />);
    await user.type(screen.getByRole(/^Search/.test(name) ? 'searchbox' : 'textbox'), 'heron');
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.keyboard('{Enter}');
    expect(onSend.mock.calls).toEqual([['']]);
  });

  it('a multi-line field cleared by its button', async () => {
    const user = userEvent.setup();
    let form!: UseFormReturn<Q>;
    render(<Search field={(f) => { form = f; return <TextField label="Orders" multiline clearable {...f.register('q')} />; }} onSend={() => {}} />);
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    expect(form.getValues('q')).toBe('');
  });

  it('text the library writes: the clear button follows it in a field under Controller', () => {
    let form!: UseFormReturn<Q>;
    render(<Search start="" onSend={() => {}} field={(f) => {
      form = f;
      return <Controller name="q" control={f.control} render={({ field }) => <SearchField label="Orders" {...field} />} />;
    }} />);
    const clear = () => screen.queryByRole('button', { name: 'Clear' }) !== null;
    expect(clear()).toBe(false);
    act(() => form.setValue('q', 'heron'));
    expect(clear()).toBe(true);
    act(() => form.reset({ q: '' }));
    expect(clear()).toBe(false);
    act(() => form.reset({ q: 'crane' }));
    expect(clear()).toBe(true);
  });
});

/* every field that passes a value: what a person does reaches the form, what the form sets shows, and leaving the
   field marks it touched */
describe('Controller', () => {
  type User = ReturnType<typeof userEvent.setup>;
  type Case = [name: string, run: () => Promise<void>];
  /* what `field` is for a value of type T: the library's own type for it does not resolve while T is open */
  type Given<T> = Omit<ControllerRenderProps, 'name' | 'value'> & { name: string; value: T };
  const day = (d: number) => new Date(2026, 11, d);

  function check<T>(name: string, start: T, set: T, field: (f: Given<T>) => ReactElement,
    edit: (user: User) => Promise<void>, edited: T, shown: () => unknown): Case {
    return [name, async () => {
      const user = userEvent.setup();
      let form!: UseFormReturn<{ v: T }>;
      function App() {
        form = useForm<{ v: T }>({ defaultValues: { v: start } as never });
        void form.formState.touchedFields;
        return <form><Controller name={'v' as never} control={form.control} render={({ field: f }) => field(f as never)} /><input aria-label="elsewhere" /></form>;
      }
      const errors = vi.spyOn(console, 'error');
      render(<App />);
      const empty = shown();
      await edit(user);
      expect(form.getValues()).toEqual({ v: edited });
      await user.click(screen.getByLabelText('elsewhere'));
      expect(form.formState.touchedFields).toEqual({ v: true });
      act(() => form.reset());
      expect(shown()).toEqual(empty);
      act(() => form.setValue('v' as never, set as never));
      expect(shown()).not.toEqual(empty);
      expect(errors).not.toHaveBeenCalled();
      errors.mockRestore();
    }];
  }
  const press = (role: string, name: string | RegExp) => (user: User) => user.click(screen.getByRole(role, { name }));
  const key = (find: () => HTMLElement, keys: string) => async (user: User) => { act(() => find().focus()); await user.keyboard(keys); };
  const state = (role: string, name: string | RegExp, attribute: string) => () => screen.getByRole(role, { name }).getAttribute(attribute);
  const value = (find: () => HTMLElement) => () => (find() as HTMLInputElement).value;
  const native = (role: string, name: string) => () => (screen.getByRole(role, { name }) as HTMLInputElement).checked;
  const text = () => screen.getByRole('button', { name: /When/ }).textContent;
  /* Clear in the open panel is the one change of a picker that comes through onClear */
  const clear = async (user: User) => { await user.click(screen.getByRole('button', { name: /When/ })); await user.click(screen.getByRole('button', { name: 'Clear' })); };

  it.each<Case>([
    check<string | null>('Select', null, 's', (f) => <Select label="Size" options={SIZES} {...f} />,
      async (user) => { await user.click(screen.getByRole('combobox')); await user.click(screen.getByRole('option', { name: 'Large' })); }, 'l', () => screen.getByRole('combobox').textContent),
    check<string | null>('Combobox', null, 's', (f) => <Combobox label="Size" options={SIZES} {...f} />,
      async (user) => { await user.type(screen.getByRole('combobox'), 'Lar'); await user.click(screen.getByRole('option', { name: 'Large' })); }, 'l', value(() => screen.getByRole('combobox'))),
    check<number | null>('NumberField', null, 2, (f) => <NumberField label="Count" {...f} />,
      async (user) => { await user.type(screen.getByRole('spinbutton'), '7{Enter}'); }, 7, value(() => screen.getByRole('spinbutton'))),
    check<boolean>('Checkbox', false, true, ({ value: on, ...f }) => <Checkbox label="Terms" checked={on} {...f} />, press('checkbox', 'Terms'), true, native('checkbox', 'Terms')),
    check<boolean>('Switch', false, true, ({ value: on, ...f }) => <Switch label="Gift" checked={on} {...f} />, press('switch', 'Gift'), true, state('switch', 'Gift', 'aria-checked')),
    check<number>('Slider', 10, 20, (f) => <Slider aria-label="Volume" {...f} />, key(() => screen.getByRole('slider'), '{ArrowRight}'), 11, state('slider', 'Volume', 'aria-valuenow')),
    check<number>('Stepper', 1, 4, (f) => <Stepper label="Guests" {...f} />,
      async (user) => { await user.click(screen.getAllByRole('button').at(-1)!); }, 2, value(() => document.querySelector<HTMLElement>('input[name="v"]')!)),
    check<string>('SegmentedControl', 's', 'l', (f) => <SegmentedControl aria-label="Size" options={SIZES} {...f} />, press('radio', 'Large'), 'l', state('radio', 'Large', 'aria-checked')),
    check<string>('RadioGroup', 's', 'l', ({ ref, ...f }) => <RadioGroup label="Size" {...f}><Radio ref={ref} value="s" label="Small" /><Radio value="l" label="Large" /></RadioGroup>,
      press('radio', 'Large'), 'l', native('radio', 'Large')),
    check<string>('ChoiceList', 's', 'l', (f) => <ChoiceList aria-label="Size" options={SIZES} {...f} />, press('radio', 'Large'), 'l', state('radio', 'Large', 'aria-checked')),
    check<string | null>('ChipGroup', null, 's', (f) => <ChipGroup label="Size" options={SIZES} {...f} />, press('radio', 'Large'), 'l', state('radio', 'Small', 'aria-checked')),
    check<number[]>('WeekdayPicker', [], [1], (f) => <WeekdayPicker aria-label="Days" locale="en" {...f} />, (user) => user.click(screen.getByRole('button', { name: 'T (Tuesday)' })), [2], state('button', 'M (Monday)', 'aria-pressed')),
    check<Date | null>('DatePicker', day(5), day(9), ({ onChange, ...f }) => <DatePicker label="When" clearable onClear={() => onChange(null)} onChange={onChange} {...f} />, clear, null, text),
    check<DateRange | null>('DateRangePicker', { start: day(5), end: day(6) }, { start: day(8), end: day(9) }, ({ onChange, ...f }) => <DateRangePicker label="When" clearable onClear={() => onChange(null)} onChange={onChange} {...f} />, clear, null, text),
    check<string | null>('TimePicker', '09:30', '14:00', ({ onChange, ...f }) => <TimePicker label="When" clearable onClear={() => onChange(null)} onChange={onChange} {...f} />, clear, null, text),
    check<string | null>('DateTimePicker', '2026-12-05T09:30', '2026-12-09T14:00', ({ onChange, ...f }) => <DateTimePicker label="When" clearable onClear={() => onChange(null)} onChange={onChange} {...f} />, clear, null, text),
  ])('%s', (_, run) => run());
});
