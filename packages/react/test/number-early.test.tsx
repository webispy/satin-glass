/* NumberField: text typed before hydration (#935), and a submit in the same task as a reset (#936) */
import { createElement, StrictMode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { NumberField, type NumberFieldProps } from '../src';
import { numberSyntax, readOver } from '../src/number-format';

const box = () => screen.getByRole<HTMLInputElement>('spinbutton');
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });

describe('NumberField: text typed before hydration (#935)', () => {
  /* the served text, what it is made into, and what the page then has */
  async function early(props: Partial<NumberFieldProps>, typed: string, stay = false, caret?: number) {
    const onChange = vi.fn(), el = createElement(StrictMode, null, createElement(NumberField, { label: 'n', locale: 'de-DE', onChange, ...props }));
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    const input = host.querySelector('input')!;
    input.value = typed;
    if (stay) { input.focus(); input.setSelectionRange(caret ?? typed.length, typed.length, 'backward'); }
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => { throw e; } }); });
    const at = input.selectionStart;
    if (stay) expect([input.value, input.selectionEnd, input.selectionDirection]).toEqual([typed, typed.length, 'backward']);
    if (stay) await act(async () => { input.blur(); });
    const out = { value: input.value, calls: onChange.mock.calls.map(([n]) => n), invalid: input.getAttribute('aria-invalid'), blocked: input.validity.customError, at };
    await act(async () => root!.unmount()); host.remove();
    return out;
  }
  it.each([['1.2', 1.2], ['12.23', 12.23], ['1.2345', 1.2345], ['-1.23', -1.23]])('1.23 made %s: the served point stays a decimal sign, focused still or left', async (typed, n) => {
    for (const stay of [true, false]) expect(await early({ defaultValue: 1.23 }, typed, stay, 1), `stay ${stay}`).toMatchObject({ calls: [n], invalid: null });
    expect((await early({ defaultValue: 1.23 }, typed, true, 1)).at).toBe(1);
  });
  it.each(['1.234', '2.234', '2.000'])('%s is a number both ways: kept and marked, no number reported', async (typed) => {
    for (const stay of [true, false]) expect(await early({ defaultValue: 1.23 }, typed, stay), `stay ${stay}`).toMatchObject({ value: typed, calls: [], invalid: 'true', blocked: true });
  });
  it.each([['1,5', 1.5], ['1.500,5', 1500.5], ['7', 7], ['1.999,00 €', 1999]])('typed afresh in the locale\'s writing: %s', async (typed, n) => {
    for (const stay of [true, false]) expect(await early({ defaultValue: 1.23, formatOptions: { style: 'currency', currency: 'EUR' } }, typed, stay)).toMatchObject({ calls: [n], invalid: null });
  });
  it('a served number without a point: a point typed is the locale\'s', async () => {
    expect(await early({ defaultValue: 1234 }, '1.235')).toMatchObject({ calls: [1235], invalid: null });
  });
  it('percents, and a locale whose decimal sign is the point', async () => {
    const formatOptions = { style: 'percent', maximumFractionDigits: 2 } as const;
    expect(await early({ defaultValue: 0.125, formatOptions }, '12.55%')).toMatchObject({ calls: [0.1255] });
    expect(await early({ defaultValue: 0.125, formatOptions, locale: 'ar-EG' }, '12.55%')).toMatchObject({ calls: [0.1255], invalid: null });
    expect(await early({ defaultValue: 0.12, formatOptions, locale: 'ar-EG' }, '12.5%')).toMatchObject({ calls: [0.125], invalid: null });
    expect(await early({ defaultValue: 0.12, formatOptions, locale: 'ar-EG', unit: 'per year' }, '12.5% per year')).toMatchObject({ calls: [0.125], invalid: null });
    expect(await early({ defaultValue: 0.12, formatOptions, locale: 'ar-EG', unit: '%' }, '12.5%%')).toMatchObject({ calls: [], invalid: 'true' });
    expect(await early({ defaultValue: 0.125, formatOptions }, '12.55%%')).toMatchObject({ calls: [], invalid: 'true' });
    expect(await early({ defaultValue: 1.23, locale: 'en-US' }, '1.234')).toMatchObject({ value: '1.234', calls: [1.234], invalid: null });
  });
  it('typing that goes on after hydration is read the same, and no step is taken from a number nobody can tell', async () => {
    const onChange = vi.fn(), el = createElement(NumberField, { label: 'n', locale: 'de-DE', defaultValue: 1.23, onChange });
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    const input = host.querySelector('input')!; input.value = '1.2'; input.focus();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el); });
    fireEvent.input(input, { target: { value: '1.234' } }); fireEvent.keyDown(input, { key: 'ArrowUp' });
    expect([input.value, onChange.mock.calls.length]).toEqual(['1.234', 0]);
    fireEvent.input(input, { target: { value: '1.2346' } }); await act(async () => { input.blur(); });
    expect(onChange.mock.calls).toEqual([[1.2346]]);
    await act(async () => { input.focus(); }); fireEvent.input(input, { target: { value: '1.234' } }); await act(async () => { input.blur(); });
    expect(onChange).toHaveBeenLastCalledWith(1234);
    await act(async () => root!.unmount()); host.remove();
  });
  it.each([['kg', { unit: 'kg' }], ['kg', { formatOptions: { style: 'unit', unit: 'kilogram' } }], ['€', { formatOptions: { style: 'currency', currency: 'EUR' } }]] as [string, Partial<NumberFieldProps>][])('with %s typed after it, a number both ways is marked as well', async (word, props) => {
    expect(await early({ defaultValue: 1.23, ...props }, `1.234 ${word}`)).toMatchObject({ calls: [], invalid: 'true' });
  });
  it('a point where the server wrote none is not taken for a decimal sign', async () => {
    expect(await early({ defaultValue: 1 }, '1.2')).toMatchObject({ calls: [], invalid: 'true' });
  });
  it('a digit of the locale\'s own typed over the server\'s', async () => {
    expect(await early({ defaultValue: 1.23, locale: 'de-DE-u-nu-mathbold' }, '1.23𝟒')).toMatchObject({ calls: [], invalid: 'true' });
    expect(await early({ defaultValue: 0.125, formatOptions: { style: 'percent', maximumFractionDigits: 2 }, locale: 'ar-EG' }, '١٢.٥٥%')).toMatchObject({ calls: [0.1255], invalid: null });
  });
  it('a value from the app ends the early edit: what is typed after it is the locale\'s', async () => {
    const onChange = vi.fn(), el = (value: number) => createElement(NumberField, { label: 'n', locale: 'de-DE', value, onChange });
    const host = document.createElement('div'); host.innerHTML = renderToString(el(1.23)); document.body.append(host);
    const input = host.querySelector('input')!; input.value = '1.2'; input.focus();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el(1.23)); });
    await act(async () => { root!.render(el(8)); });
    fireEvent.input(input, { target: { value: '2.000' } }); await act(async () => { input.blur(); });
    expect(onChange.mock.calls).toEqual([[2000]]);
    await act(async () => root!.unmount()); host.remove();
  });
  it('readOver', () => {
    const de = numberSyntax('de-DE');
    expect(['', '1.234', '1.2', 'x', '1,2'].map((t) => readOver('1.23', t, de).n)).toEqual([null, undefined, 1.2, undefined, 1.2]);
  });
});

describe('NumberField: a submit in the same task as a reset (#936)', () => {
  const setup = (props: Partial<NumberFieldProps>, onReset?: (e: { preventDefault(): void }) => void) => {
    const sent: unknown[] = [];
    const { container } = render(<form onReset={onReset} onSubmit={(e) => { e.preventDefault(); sent.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" {...props} /></form>);
    return { form: container.querySelector('form')!, sent };
  };
  const type = (v: string, leave = true) => { box().focus(); fireEvent.input(box(), { target: { value: v } }); if (leave) { act(() => box().blur()); expect(document.activeElement).not.toBe(box()); } };
  it.each([true, false])('goes through with the default (the field left: %s)', async (left) => {
    const { form, sent } = setup({ defaultValue: 4 });
    type('12a', left);
    act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).toEqual(['4']);
    await tick();
    expect([box().value, box().getAttribute('aria-invalid'), box().validity.customError]).toEqual(['4', null, false]);
  });
  it('a number taken before the reset is not sent', async () => {
    const { form, sent } = setup({ defaultValue: 4 });
    type('9'); act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).toEqual(['4']);
  });
  it('an emptied required field with a default: the browser\'s own check passes too', async () => {
    const { form, sent } = setup({ required: true, defaultValue: 4 });
    type(''); act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).toEqual(['4']);
  });
  it('a field that passes now, with a default that does not, is stopped only if the reset holds', async () => {
    const { form, sent } = setup({ required: true });
    type('9'); act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).toEqual([]); await tick(); expect([box().value, box().validity.customError]).toEqual(['', true]);
  });
  it('another form\'s reset inside this one\'s, and a default changed before the reset is acted on', async () => {
    const other = document.createElement('form'); document.body.append(other);
    const sent: unknown[] = [], App = ({ d }: { d?: number }) => <form onReset={() => other.reset()} onSubmit={(e) => { e.preventDefault(); sent.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" required defaultValue={d} /></form>;
    const { container, rerender } = render(<App d={4} />), form = container.querySelector('form')!;
    type('12a'); act(() => { form.reset(); form.requestSubmit(); }); expect(sent).toEqual(['4']);
    rerender(<App />); type('9'); act(() => { form.reset(); }); rerender(<App d={5} />); await tick();
    expect([box().value, box().validity.valid]).toEqual(['5', true]); other.remove();
  });
  it('a default that does not pass still stops it', async () => {
    const { form, sent } = setup({ required: true });
    type('12a'); act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).toEqual([]); await tick(); expect(box().validity.customError).toBe(true);
  });
  it('cancelled, by the form or by the last listener of all, changes nothing', async () => {
    for (const late of [false, true]) {
      const cancel = (e: Event) => e.preventDefault();
      if (late) window.addEventListener('reset', cancel);
      const { form, sent } = setup({ defaultValue: 4 }, late ? undefined : (e) => e.preventDefault());
      type('12a'); act(() => { form.reset(); form.requestSubmit(); });
      expect(sent).toEqual([]); await tick();
      expect([box().value, box().getAttribute('aria-invalid'), box().validity.customError]).toEqual(['12a', 'true', true]);
      window.removeEventListener('reset', cancel); document.body.innerHTML = '';
    }
  });
  it('cancelled by a listener added as it is heard: the error comes back', async () => {
    const { form } = setup({ defaultValue: 4 }, () => window.addEventListener('reset', (e) => e.preventDefault(), { once: true }));
    const sent = vi.fn(); form.addEventListener('submit', sent);
    type('12a'); act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).not.toHaveBeenCalled(); await tick();
    expect([box().value, box().validity.customError]).toEqual(['12a', true]);
  });
  it('a field never typed in keeps its text when the reset is cancelled late, its default changed meanwhile', async () => {
    let late = false;
    const App = ({ d }: { d: number }) => <form onReset={() => { if (late) window.addEventListener('reset', (e) => e.preventDefault(), { once: true }); }}><NumberField label="n" defaultValue={d} /></form>;
    const { container, rerender } = render(<App d={4} />), form = container.querySelector('form')!;
    act(() => { form.reset(); }); await tick(); rerender(<App d={7} />); late = true;
    act(() => { form.reset(); }); expect(box().value).toBe('4'); await tick(); expect(box().value).toBe('4');
    late = false; act(() => { form.reset(); }); await tick(); expect(box().value).toBe('7');
  });
  it('made controlled before a reset cancelled late is acted on: the error stays', async () => {
    const App = ({ v }: { v?: number }) => <form onReset={() => window.addEventListener('reset', (e) => e.preventDefault(), { once: true })}><NumberField label="n" defaultValue={4} value={v} /></form>;
    const { container, rerender } = render(<App />);
    type('12a'); act(() => { container.querySelector('form')!.reset(); }); rerender(<App v={4} />); await tick();
    expect([box().value, box().getAttribute('aria-invalid'), box().validity.customError]).toEqual(['12a', 'true', true]);
  });
  it('the form hears the next edit, back to the number from before the reset', async () => {
    const heard = vi.fn(), { container } = render(<form onChange={heard}><NumberField label="n" defaultValue={4} /></form>);
    const put = (v: string) => { act(() => box().focus()); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!; act(() => { set.call(box(), v); box().dispatchEvent(new Event('input', { bubbles: true })); }); act(() => box().blur()); };
    put('9'); act(() => { container.querySelector('form')!.reset(); }); await tick(); heard.mockClear(); put('9');
    expect([heard.mock.calls.length, box().value]).toEqual([1, '9']);
  });
  it('a field moved to another form as it hears the reset is not touched', async () => {
    const { container } = render(<><form id="a" onReset={() => box().setAttribute('form', 'b')}><NumberField label="n" defaultValue={4} /></form><form id="b" /></>);
    type('12a'); act(() => { container.querySelector<HTMLFormElement>('#a')!.reset(); });
    expect([box().value, box().validity.customError]).toEqual(['12a', true]); await tick();
    expect([box().value, box().validity.customError]).toEqual(['12a', true]);
  });
  it('moved to another form after the reset, before it is acted on: still reset', async () => {
    const { container } = render(<><form id="a"><NumberField label="n" name="n" defaultValue={4} /></form><form id="b" /></>);
    type('9'); act(() => { container.querySelector<HTMLFormElement>('#a')!.reset(); }); box().setAttribute('form', 'b'); await tick();
    expect([box().value, box().getAttribute('aria-valuenow')]).toEqual(['4', '4']);
  });
  it('the focus moved on right after the reset: nothing is reported', async () => {
    const onChange = vi.fn(), { form, sent } = setup({ defaultValue: 4.567, formatOptions: { style: 'currency', currency: 'USD' }, locale: 'en-US', onChange });
    type('9'); type('8', false); onChange.mockClear();
    act(() => { form.reset(); box().blur(); form.requestSubmit(); }); await tick();
    expect([onChange.mock.calls, sent]).toEqual([[], ['4.567']]);
  });
  it('the event stopped by the app, and the field moved after it: still reset', async () => {
    const { container } = render(<><form id="a" onReset={(e) => e.stopPropagation()}><NumberField label="n" defaultValue={4} /></form><form id="b" /></>);
    type('9'); act(() => { const a = container.querySelector<HTMLFormElement>('#a')!; a.addEventListener('reset', (e) => e.stopPropagation()); a.reset(); }); box().setAttribute('form', 'b'); await tick();
    expect(box().getAttribute('aria-valuenow')).toBe('4');
  });
  it('in a shadow root', async () => {
    const host = document.createElement('div'); document.body.append(host);
    const root = host.attachShadow({ mode: 'open' }), sent: unknown[] = [];
    const { unmount } = render(<form onSubmit={(e) => { e.preventDefault(); sent.push(new FormData(e.currentTarget).get('n')); }}><NumberField label="n" name="n" defaultValue={4} /></form>, { container: root as unknown as HTMLElement });
    const input = root.querySelector<HTMLInputElement>('[role=spinbutton]')!, form = root.querySelector('form')!;
    input.focus(); fireEvent.input(input, { target: { value: '12a' } }); act(() => input.blur());
    expect(input.validity.customError).toBe(true);
    act(() => { form.reset(); form.requestSubmit(); }); expect(sent).toEqual(['4']); await tick();
    expect([input.value, input.validity.customError]).toEqual(['4', false]); unmount(); host.remove();
  });
  it('leaves no listener behind', async () => {
    const add = vi.spyOn(window, 'addEventListener'), drop = vi.spyOn(window, 'removeEventListener'), of = (x: { mock: { calls: unknown[][] } }) => x.mock.calls.filter(([t]) => t === 'reset').map(([, f, o]) => [f, o === true || Boolean((o as AddEventListenerOptions | undefined)?.capture)]);
    const { form } = setup({ defaultValue: 4 }, (e) => (e as unknown as Event).stopPropagation());
    act(() => { form.reset(); form.reset(); }); await tick();
    expect(of(add)).toHaveLength(2); expect(of(drop)).toEqual(expect.arrayContaining(of(add))); add.mockRestore(); drop.mockRestore();
  });
  it('a controlled field keeps the app\'s value', async () => {
    const { form, sent } = setup({ value: 7 });
    type('12a'); act(() => { form.reset(); form.requestSubmit(); });
    expect(sent).toEqual(['7']);
  });
});
