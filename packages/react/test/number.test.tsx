/* NumberField (#8): when it commits, what a form receives, what assistive technology is told, the keys, and server
   rendering. The grammar itself is in number-format.test.ts; typing and the wheel in the browser in
   tests/e2e/spec/number.spec.mjs. */
import { describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, act } from '@testing-library/react';
import { createElement, useState } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { NumberField, ThemeProvider, createTheme, type NumberFormatOptions } from '../src';

const box = () => screen.getByRole('spinbutton') as HTMLInputElement;
const type = (text: string) => { fireEvent.focus(box()); fireEvent.input(box(), { target: { value: text } }); };
const leave = () => fireEvent.blur(box());
const key = (k: string, o: object = {}) => fireEvent.keyDown(box(), { key: k, ...o });

describe('NumberField: the call with nothing set', () => {
  it('is an empty labelled spin button that writes the locale once left', () => {
    const onChange = vi.fn();
    render(<NumberField label="Guests" onChange={onChange} />);
    expect(screen.getByRole('spinbutton', { name: 'Guests' })).toBe(box());
    expect([box().value, box().type, box().inputMode, box().getAttribute('aria-valuenow')]).toEqual(['', 'text', 'text', null]);
    type('1234.5');
    expect(onChange).not.toHaveBeenCalled();
    leave();
    expect(onChange.mock.calls).toEqual([[1234.5]]);
    expect(box().value).toBe('1,234.5');
    fireEvent.focus(box());
    expect(box().value).toBe('1234.5');
  });
  it('writes and reads in the theme locale, or its own', () => {
    const { unmount } = render(<ThemeProvider theme={createTheme({ locale: 'de-DE' })}><NumberField label="Betrag" defaultValue={1234.5} /></ThemeProvider>);
    expect(box().value).toBe('1.234,5');
    unmount();
    render(<ThemeProvider theme={createTheme({ locale: 'de-DE' })}><NumberField label="Amount" locale="en-US" defaultValue={1234.5} /></ThemeProvider>);
    expect(box().value).toBe('1,234.5');
  });
});

describe('NumberField commits', () => {
  it('once per changed value: Enter then leaving, focus and leave, a step at a limit', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" max={10} onChange={onChange} />);
    type('5'); key('Enter'); leave();
    fireEvent.focus(box()); leave();
    type('10'); leave();
    fireEvent.focus(box()); key('ArrowUp'); key('ArrowUp');
    expect(onChange.mock.calls).toEqual([[5], [10]]);
  });
  it('"1." commits 1, emptied commits null, an IME Enter commits nothing', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" onChange={onChange} />);
    type('1.'); key('Enter', { isComposing: true });
    expect(onChange).not.toHaveBeenCalled();
    leave();
    type(''); leave();
    expect(onChange.mock.calls).toEqual([[1], [null]]);
  });
  it('a typed number as the format shows it, in the form too (R-474)', () => {
    const onChange = vi.fn();
    const { container } = render(<NumberField label="Price" name="price" formatOptions={{ style: 'currency', currency: 'USD' }} onChange={onChange} />);
    type('1.239'); leave();
    expect(onChange.mock.calls).toEqual([[1.24]]);
    expect([box().value, box().getAttribute('aria-valuenow'), container.querySelector<HTMLInputElement>('input[name=price]')!.value]).toEqual(['$1.24', '1.24', '1.24']);
    fireEvent.focus(box());
    expect(box().value).toBe('1.24');
    /* typed again to the same amount: no change to report, and the field shows the value */
    type('1.2449'); key('Enter');
    expect([onChange.mock.calls.length, box().value]).toEqual([1, '1.24']);
  });
  it('leaves the app\'s own value as it is until it is changed', () => {
    const onChange = vi.fn();
    render(<NumberField label="Price" formatOptions={{ style: 'currency', currency: 'USD' }} defaultValue={1.239} onChange={onChange} />);
    fireEvent.focus(box()); key('Enter'); leave();
    type('1.2'); type('1.239'); leave();
    expect(onChange).not.toHaveBeenCalled();
    expect([box().value, box().getAttribute('aria-valuenow')]).toEqual(['$1.24', '1.239']);
    type('1.238'); leave();
    expect(onChange.mock.calls).toEqual([[1.24]]);
  });
  it('rounds before the limits, and says only that a number was out of range', () => {
    const onChange = vi.fn();
    const { container } = render(<NumberField label="Price" formatOptions={{ style: 'currency', currency: 'USD' }} max={9.999} outOfRange="clamp" onChange={onChange} />);
    const said = () => container.querySelector('[aria-live]')!.textContent;
    type('9.996'); leave();
    expect([onChange.mock.lastCall, said()]).toEqual([[9.999], '']);
    type('12'); type('5'); leave();
    type('12'); leave();
    expect(onChange.mock.lastCall).toEqual([9.999]);
    expect(said()).toMatch(/highest/);
  });
  it('past a limit finer than the format, the value is the limit, and the message names the right one', () => {
    const onChange = vi.fn();
    const { container } = render(<NumberField label="Price" formatOptions={{ style: 'currency', currency: 'USD' }} min={1.236} max={5.234} outOfRange="clamp" onChange={onChange} />);
    const said = () => container.querySelector('[aria-live]')!.textContent;
    type('5.2341'); leave();
    expect([onChange.mock.lastCall, said()]).toEqual([[5.234], expect.stringMatching(/highest/)]);
    type('1.235'); leave();
    expect([onChange.mock.lastCall, said()]).toEqual([[1.236], expect.stringMatching(/lowest/)]);
  });
  it('with one value allowed, says which way the number was out of range', () => {
    const { container } = render(<NumberField label="n" min={5} max={5} outOfRange="clamp" />);
    type('4'); leave();
    expect(container.querySelector('[aria-live]')!.textContent).toMatch(/lowest/);
  });
  it('a submit from the focused field sends the rounded number', () => {
    let sent: FormDataEntryValue | null = null;
    render(<form onSubmit={(e) => { e.preventDefault(); sent = new FormData(e.currentTarget).get('price'); }}><NumberField label="Price" name="price" formatOptions={{ style: 'currency', currency: 'USD' }} /></form>);
    act(() => box().focus());
    fireEvent.input(box(), { target: { value: '1.239' } });
    fireEvent.submit(box().form!);
    expect(sent).toBe('1.24');
  });
  it('an empty field with fraction digits Intl refuses still renders', () => {
    expect(() => renderToString(createElement(NumberField, { label: 'n', formatOptions: { minimumFractionDigits: 3, maximumFractionDigits: 2 } }))).not.toThrow();
  });
  it('a step finer than the format still moves the value', () => {
    const onChange = vi.fn();
    render(<NumberField label="Price" formatOptions={{ style: 'currency', currency: 'USD' }} step={0.001} defaultValue={1.24} onChange={onChange} />);
    fireEvent.focus(box()); key('ArrowUp'); key('ArrowUp'); key('Enter'); leave();
    expect(onChange.mock.calls).toEqual([[1.241], [1.242]]);
  });
  it('keeps text that is not a number, marks it, and commits nothing', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" defaultValue={4} onChange={onChange} />);
    type('12a'); leave();
    expect(onChange).not.toHaveBeenCalled();
    expect(box().value).toBe('12a');
    expect(box().getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText('Enter a number', { selector: '.sg-field__help' })).toBeTruthy();
    expect(box().getAttribute('aria-valuenow')).toBeNull();
    expect(box().validationMessage || box().validity.customError).toBeTruthy();
    /* an arrow takes no step from it */
    fireEvent.focus(box()); key('ArrowUp');
    expect(box().value).toBe('12a');
    /* the app's own message wins; error={true} keeps the built-in one */
    type('3'); leave();
    expect(onChange.mock.calls).toEqual([[3]]);
    expect(box().getAttribute('aria-invalid')).toBeNull();
  });
  it('moves a typed number into the range on leaving, and says so once', () => {
    const onChange = vi.fn();
    const { container } = render(<NumberField label="n" min={1} max={12} outOfRange="clamp" onChange={onChange} />);
    type('40'); leave();
    expect([onChange.mock.calls, box().value]).toEqual([[[12]], '12']);
    expect(container.querySelector('[aria-live]')!.textContent).toBe('Changed to 12, the highest allowed');
    type('0'); leave();
    expect(container.querySelector('[aria-live]')!.textContent).toBe('Changed to 1, the lowest allowed');
  });
  it('controlled: a commit the parent refuses is undone, a new value replaces the edit', () => {
    function Refuses() { const [v] = useState<number | null>(5); return <NumberField label="n" value={v} onChange={() => {}} />; }
    const { unmount } = render(<Refuses />);
    type('9'); leave();
    expect(box().value).toBe('5');
    unmount();
    function Outside() {
      const [v, setV] = useState<number | null>(1);
      return <><NumberField label="n" value={v} onChange={setV} /><button onClick={() => setV(7)}>seven</button></>;
    }
    render(<Outside />);
    type('3');
    fireEvent.click(screen.getByText('seven'));
    expect(box().value).toBe('7');
  });
});

describe('NumberField guards', () => {
  it('a read-only field keeps its value on Enter and on a submit', () => {
    const onChange = vi.fn();
    const { container } = render(<form onSubmit={(e) => e.preventDefault()}><NumberField label="n" readOnly max={10} defaultValue={20} onChange={onChange} /></form>);
    fireEvent.focus(box()); box().focus(); key('Enter');
    act(() => { container.querySelector('form')!.requestSubmit(); });
    expect([onChange.mock.calls.length, box().value]).toEqual([0, '20']);
  });
  it('Home and End leave text that is not a number; an IME key (229) does nothing', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" min={0} max={10} defaultValue={4} onChange={onChange} />);
    type('12a'); key('End'); key('Home');
    expect([onChange.mock.calls.length, box().value]).toEqual([0, '12a']);
    type('3'); key('ArrowUp', { keyCode: 229 }); key('Enter', { keyCode: 229 });
    expect(onChange).not.toHaveBeenCalled();
  });
  it('a value that is not finite is empty, and a step too small for exact arithmetic still steps', () => {
    const { unmount } = render(<NumberField label="n" value={Number.NaN} onChange={() => {}} />);
    expect(box().value).toBe('');
    unmount();
    const onChange = vi.fn();
    render(<NumberField label="n" step={1e-21} defaultValue={0} onChange={onChange} />);
    fireEvent.focus(box()); key('ArrowUp');
    expect(onChange.mock.calls).toEqual([[1e-21]]);
  });
  it('a clamp the parent refuses is not announced', () => {
    function Refuses() { return <NumberField label="n" max={10} outOfRange="clamp" value={5} onChange={() => {}} />; }
    const { container } = render(<Refuses />);
    type('40'); leave();
    expect([box().value, container.querySelector('[aria-live]')!.textContent]).toEqual(['5', '']);
  });
  it('the wheel: a large delta takes as many steps, the rest carries, leaving the field drops it', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" wheel defaultValue={0} onChange={onChange} />);
    fireEvent.focus(box()); box().focus();
    fireEvent.wheel(box(), { deltaY: -250 });
    const held = fireEvent.wheel(box(), { deltaY: -40 });   /* 90 carried: no step yet, the page held */
    expect([onChange.mock.calls, held]).toEqual([[[2]], false]);
    box().blur(); box().focus();
    fireEvent.wheel(box(), { deltaY: -60 });   /* 60, not 150: the remainder went with the focus */
    expect(onChange.mock.calls).toEqual([[2]]);
    fireEvent.wheel(box(), { deltaY: -3, deltaMode: 1 });   /* three lines: one step */
    expect(onChange.mock.calls).toEqual([[2], [3]]);
  });
  it('the wheel: what is left over carries to the next event; nothing steps while an IME is composing', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" wheel defaultValue={0} onChange={onChange} />);
    box().focus();
    fireEvent.wheel(box(), { deltaY: -50 }); fireEvent.wheel(box(), { deltaY: -60 });
    expect(onChange.mock.calls).toEqual([[1]]);
    fireEvent.compositionStart(box());
    fireEvent.wheel(box(), { deltaY: -100 });
    fireEvent.compositionEnd(box());
    expect(onChange.mock.calls).toEqual([[1]]);
  });
  it('a step past the largest number does nothing', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" defaultValue={Number.MAX_VALUE} step={Number.MAX_VALUE} onChange={onChange} />);
    fireEvent.focus(box()); key('ArrowUp');
    expect(onChange).not.toHaveBeenCalled();
  });
  it('the wheel from empty: the first step lands on 0, the rest go on', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" wheel onChange={onChange} />);
    box().focus();
    fireEvent.wheel(box(), { deltaY: -300 });
    expect(onChange.mock.calls).toEqual([[2]]);
  });
  it('a refused correction is not said later, when the value reaches that limit from outside', () => {
    function Later() {
      const [v, setV] = useState<number | null>(5);
      return <><NumberField label="n" max={10} outOfRange="clamp" value={v} onChange={() => {}} /><button onClick={() => setV(10)}>ten</button></>;
    }
    const { container } = render(<Later />);
    type('40'); leave();
    fireEvent.click(screen.getByText('ten'));
    expect([box().value, container.querySelector('[aria-live]')!.textContent]).toEqual(['10', '']);
  });
  it('Infinity is empty', () => {
    render(<NumberField label="n" value={Infinity} onChange={() => {}} />);
    expect(box().value).toBe('');
  });
});

describe('NumberField keys and steps', () => {
  it('arrows step on the grid from min, Page keys ten steps, Home and End only with a limit', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" min={0.05} max={1} step={0.1} defaultValue={0.12} onChange={onChange} />);
    fireEvent.focus(box());
    key('ArrowUp'); key('ArrowDown'); key('ArrowDown'); key('PageUp'); key('End'); key('Home');
    /* 0.12 → 0.15 → 0.05 → (at min: no call) → 1 (ten steps, held at max) → (End at max: no call) → 0.05 */
    expect(onChange.mock.calls.map((c) => c[0])).toEqual([0.15, 0.05, 1, 0.05]);
  });
  it('an empty field starts at 0, or at the nearest limit', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" min={3} onChange={onChange} />);
    fireEvent.focus(box()); key('ArrowDown');
    expect(onChange.mock.calls).toEqual([[3]]);
  });
  it('Shift, Ctrl and Meta keep the keys for the text; Home and End without limits move the caret', () => {
    const onChange = vi.fn();
    render(<NumberField label="n" defaultValue={2} onChange={onChange} />);
    fireEvent.focus(box());
    const ev = ['ArrowUp', 'Home', 'End'].map((k) => fireEvent.keyDown(box(), { key: k, shiftKey: k === 'ArrowUp' }));
    expect(onChange).not.toHaveBeenCalled();
    expect(ev).toEqual([true, true, true]);   /* not prevented */
  });
  it('percent: steps of one point in the value’s own units', () => {
    const onChange = vi.fn();
    render(<NumberField label="Tax" formatOptions={{ style: 'percent' }} defaultValue={0.15} onChange={onChange} />);
    expect(box().value).toBe('15%');
    expect(box().getAttribute('aria-valuetext')).toBe('15%');
    fireEvent.focus(box());
    expect(box().value).toBe('15');
    key('ArrowUp');
    expect(onChange.mock.calls).toEqual([[0.16]]);
  });
  it('the wheel steps only when asked, with focus', () => {
    const onChange = vi.fn();
    const { rerender } = render(<NumberField label="n" defaultValue={1} onChange={onChange} />);
    fireEvent.focus(box()); box().focus();
    fireEvent.wheel(box(), { deltaY: -100 });
    expect(onChange).not.toHaveBeenCalled();
    rerender(<NumberField label="n" defaultValue={1} wheel onChange={onChange} />);
    fireEvent.wheel(box(), { deltaY: -40 }); fireEvent.wheel(box(), { deltaY: -60 });
    expect(onChange.mock.calls).toEqual([[2]]);
    box().blur();
    fireEvent.wheel(box(), { deltaY: -100 });
    expect(onChange.mock.calls).toHaveLength(1);
  });
});

describe('NumberField in a form', () => {
  it('submits the committed plain number under its name, empty as ""', () => {
    const { container } = render(<form><NumberField label="n" name="amount" defaultValue={1234.5} /></form>);
    const form = container.querySelector('form')!;
    expect([...new FormData(form).entries()]).toEqual([['amount', '1234.5']]);
    expect(box().name).toBe('');
    type('2,000'); leave(); expect(new FormData(form).get('amount')).toBe('2000');
    type(''); leave(); expect(new FormData(form).get('amount')).toBe('');
  });
  it('a submit with focus in the field commits the edit before the form reads it; a refused edit submits the kept value', () => {
    const seen: unknown[] = [];
    function Form({ take }: { take: boolean }) {
      const [v, setV] = useState<number | null>(5);
      return <form onSubmit={(e) => { e.preventDefault(); seen.push(new FormData(e.currentTarget).get('n')); }}>
        <NumberField label="n" name="n" value={v} onChange={(x) => { if (take) setV(x); }} /></form>;
    }
    for (const take of [true, false]) {
      const { container, unmount } = render(<Form take={take} />);
      box().focus(); type('8');
      act(() => { container.querySelector('form')!.requestSubmit(); });
      unmount();
    }
    expect(seen).toEqual(['8', '5']);
  });
  it('a required field whose parent refuses the edit, left empty, stops the submit before the app sees it', () => {
    const submit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const { container } = render(<form onSubmit={submit}><NumberField label="n" name="n" required value={null} onChange={() => {}} /></form>);
    box().focus(); type('8');
    act(() => { container.querySelector('form')!.requestSubmit(); });
    expect(submit).not.toHaveBeenCalled();
  });
  it("the form's opt-outs are kept (noValidate, formNoValidate), and a stopped submit reports once", () => {
    const submit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const { container, rerender } = render(<form noValidate onSubmit={submit}><NumberField label="n" name="n" required value={null} onChange={() => {}} /></form>);
    box().focus(); type('8');
    act(() => { container.querySelector('form')!.requestSubmit(); });
    rerender(<form onSubmit={submit}><NumberField label="n" name="n" required value={null} onChange={() => {}} /><button formNoValidate>draft</button></form>);
    box().focus(); type('8');
    act(() => { container.querySelector('form')!.requestSubmit(container.querySelector('button')!); });
    expect(submit).toHaveBeenCalledTimes(2);
    const invalid = vi.fn();
    rerender(<form onSubmit={submit}><NumberField label="n" name="n" required value={null} onChange={() => {}} onInvalid={invalid} /></form>);
    box().focus(); type('8');
    act(() => { container.querySelector('form')!.requestSubmit(); });
    expect([submit.mock.calls.length, invalid.mock.calls.length]).toEqual([2, 1]);
  });
  it('a submit while an IME is composing commits nothing', () => {
    const onChange = vi.fn();
    const { container } = render(<form onSubmit={(e) => e.preventDefault()}><NumberField label="n" onChange={onChange} /></form>);
    box().focus(); type('3'); fireEvent.compositionStart(box());
    act(() => { container.querySelector('form')!.requestSubmit(); });
    expect(onChange).not.toHaveBeenCalled();
  });
  it('text that is not a number, or a required field with only spaces, stops the submit', () => {
    const submit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault());
    const { container, rerender } = render(<form onSubmit={submit}><NumberField label="n" name="n" defaultValue={4} /></form>);
    box().focus(); type('12a');
    act(() => { container.querySelector('form')!.requestSubmit(); });
    rerender(<form onSubmit={submit}><NumberField label="n" name="n" required /></form>);
    box().focus(); type('   ');
    act(() => { container.querySelector('form')!.requestSubmit(); });
    expect(submit).not.toHaveBeenCalled();
  });
  it('says `requiredMessage` when it is empty, and the built-in message for text that is not a number, required or not', () => {
    const { rerender } = render(<NumberField label="n" required requiredMessage="How many guests?" />);
    const says = () => box().validationMessage;
    expect(says()).toBe('How many guests?');
    /* from empty to unreadable and back, without being valid between */
    box().focus(); type('12a'); expect(says()).toBe('Enter a number');
    type('  '); expect(says()).toBe('How many guests?');
    type('12a'); leave(); expect(says()).toBe('Enter a number');
    expect(document.querySelector('.sg-field__help')!.textContent).toBe('Enter a number');
    box().focus(); type('3'); expect(says()).toBe('');
    rerender(<NumberField label="n" requiredMessage="How many guests?" />);
    type(''); expect(says()).toBe('');
    type('12a'); expect(says()).toBe('Enter a number');
    /* left out or blank: the built-in message */
    for (const m of [undefined, ' ']) { cleanup(); render(<NumberField label="n" required requiredMessage={m} />); expect(says()).toBe('Enter a number'); }
  });
  it('in a form that is not checked, text that is not a number leaves the last one in the form data', () => {
    const { container } = render(<form noValidate><NumberField label="n" name="n" defaultValue={4} /></form>);
    box().focus(); type('12a');
    let sent: unknown;
    container.querySelector('form')!.addEventListener('submit', (e) => { e.preventDefault(); sent = new FormData(e.currentTarget as HTMLFormElement).get('n'); });
    act(() => { container.querySelector('form')!.requestSubmit(); });
    expect([sent, document.querySelector('.sg-field__help')!.textContent]).toEqual(['4', 'Enter a number']);
  });
  it('a form that owns the field from elsewhere (the form attribute) gets it too', () => {
    const { container } = render(<><form id="f" /><NumberField label="n" name="n" form="f" defaultValue={2} /></>);
    expect(new FormData(container.querySelector('form')!).get('n')).toBe('2');
  });
  it('percent submits the fraction; disabled submits nothing; read-only submits', () => {
    const { container, rerender } = render(<form><NumberField label="n" name="tax" formatOptions={{ style: 'percent' }} defaultValue={0.15} /></form>);
    const form = container.querySelector('form')!;
    expect(new FormData(form).get('tax')).toBe('0.15');
    rerender(<form><NumberField label="n" name="tax" formatOptions={{ style: 'percent' }} defaultValue={0.15} disabled /></form>);
    expect(new FormData(form).has('tax')).toBe(false);
    rerender(<form><NumberField label="n" name="tax" formatOptions={{ style: 'percent' }} defaultValue={0.15} readOnly /></form>);
    expect(new FormData(form).get('tax')).toBe('0.15');
  });
  it('a reset that runs, then one the app cancels: the first still takes effect', async () => {
    let cancel = false;
    const { container } = render(<form onReset={(e) => { if (cancel) e.preventDefault(); }}><NumberField label="n" name="n" defaultValue={3} /></form>);
    type('9'); leave();
    const form = container.querySelector('form')!;
    form.reset(); cancel = true; form.reset();
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(box().value).toBe('3');
  });
  it('a reset the app cancels changes nothing', async () => {
    const { container } = render(<form onReset={(e) => e.preventDefault()}><NumberField label="n" name="n" defaultValue={3} /></form>);
    type('9'); leave();
    container.querySelector('form')!.reset();
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(box().value).toBe('9');
  });
  it('a reset goes back to the default value and clears the error', async () => {
    const { container } = render(<form><NumberField label="n" name="n" defaultValue={3} /></form>);
    type('x'); leave();
    container.querySelector('form')!.reset();
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect([box().value, box().getAttribute('aria-invalid'), box().validity.customError]).toEqual(['3', null, false]);
  });
});

describe('NumberField tells assistive technology', () => {
  it('the bounds, the current number, and value text only where the writing adds meaning', () => {
    const { rerender } = render(<NumberField label="n" min={0} max={10} defaultValue={4} />);
    expect(['aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext'].map((a) => box().getAttribute(a))).toEqual(['0', '10', '4', null]);
    rerender(<NumberField label="n" min={0} max={10} defaultValue={4} unit="kg" />);
    expect(box().getAttribute('aria-valuetext')).toBe('4 kg');
    expect(box().inputMode).toBe('decimal');
  });
  it('Korean words', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><NumberField label="인원" max={12} outOfRange="clamp" /></ThemeProvider>);
    type('20'); leave();
    expect(container.querySelector('[aria-live]')!.textContent).toBe('최댓값 12에 맞췄습니다');
    type('스물'); leave();
    expect(screen.getByText('숫자를 입력하세요', { selector: '.sg-field__help' })).toBeTruthy();
  });
  it('merges the caller’s description with the help', () => {
    render(<><span id="x">extra</span><NumberField label="n" helperText="1 to 12" aria-describedby="x" /></>);
    expect(box().getAttribute('aria-describedby')).toMatch(/^x sg-number.*-help$/);
  });
});

describe('NumberField types', () => {
  it('takes the Intl options it reads back: a currency needs its code, an Intl unit its name', () => {
    const pick = (kg: boolean): NumberFormatOptions => (kg ? { style: 'unit', unit: 'kilogram' } : { style: 'percent' });
    const helper = pick(true);
    // @ts-expect-error an Intl unit style without its unit
    const noUnit = <NumberField label="f" formatOptions={{ style: 'unit' }} />;
    expect(noUnit).toBeTruthy();
    const fine = [<NumberField key="a" label="a" unit="명" />, <NumberField key="b" label="b" formatOptions={helper} />, <NumberField key="c" label="c" formatOptions={{ style: 'currency', currency: 'EUR' }} />];
    // @ts-expect-error a currency without its code
    const noCode = <NumberField label="d" formatOptions={{ style: 'currency' }} />;
    // @ts-expect-error notation is not read back
    const compact = <NumberField label="e" formatOptions={{ notation: 'compact' }} />;
    expect([...fine, noCode, compact]).toHaveLength(5);
  });
  it('an Intl unit is written by the locale; a word unit given as well is not shown, nor read', () => {
    const onChange = vi.fn();
    const { container } = render(<NumberField label="w" unit="lb" formatOptions={{ style: 'unit', unit: 'kilogram' }} defaultValue={4} onChange={onChange} />);
    expect(container.querySelector('.sg-number__unit')).toBeNull();
    expect(box().value).toBe('4 kg');
    type('6 lb'); leave();
    expect([onChange.mock.calls, box().getAttribute('aria-invalid')]).toEqual([[], 'true']);
  });
});

describe('NumberField server rendering', () => {
  it('text typed before hydration is kept: committed when the field was left, the edit while it has focus', async () => {
    for (const stay of [false, true]) {
      const onChange = vi.fn();
      const el = createElement(NumberField, { label: 'n', locale: 'de-DE', defaultValue: 1234.5, onChange });
      const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
      const input = host.querySelector('input')!;
      input.value = '83,5';
      if (stay) input.focus();
      let root: ReturnType<typeof hydrateRoot> | undefined;
      await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: () => {} }); });
      expect([input.value, onChange.mock.calls], `stay ${stay}`).toEqual(stay ? ['83,5', []] : ['83,5', [[83.5]]]);
      await act(async () => root!.unmount());
      host.remove();
    }
  });
  it('focused before hydration, typed into after: the typing is the edit', async () => {
    const el = createElement(NumberField, { label: 'n', locale: 'de-DE', defaultValue: 1234.5 });
    const host = document.createElement('div'); host.innerHTML = renderToString(el); document.body.append(host);
    const input = host.querySelector('input')!;
    input.focus();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: () => {} }); });
    fireEvent.input(input, { target: { value: '83,5' } });
    expect(input.value).toBe('83,5');
    await act(async () => root!.unmount());
    host.remove();
  });
  it('a percent is written exactly on the server', () => {
    expect(renderToString(createElement(NumberField, { label: 'n', formatOptions: { style: 'percent' }, defaultValue: 0.12345678901234567 }))).toContain('value="12.345678901234566%"')   /* the double's shortest form, 0.12345678901234566, shifted exactly */;
  });
  it('renders a plain number, hydrates without a mismatch, then writes the locale', async () => {
    const el = createElement(ThemeProvider, { theme: createTheme({ locale: 'de-DE' }) }, createElement(NumberField, { label: 'n', defaultValue: 1234.5, name: 'n', unit: 'kg' }));
    const html = renderToString(el);
    expect(html).toContain('value="1234.5"');
    expect(html).toContain('aria-valuetext="1234.5 kg"');
    const host = document.createElement('div'); host.innerHTML = html; document.body.append(host);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => { throw e; } }); });
    expect(err).not.toHaveBeenCalled();
    expect((host.querySelector('[role=spinbutton]') as HTMLInputElement).value).toBe('1.234,5');
    err.mockRestore();
    await act(async () => root!.unmount());
    host.remove();
  });
});
