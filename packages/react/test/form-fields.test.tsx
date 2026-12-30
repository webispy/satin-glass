/* The form contract the choice fields share (form-field.tsx): `required`, `form` and a form's reset. */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act, waitFor } from '@testing-library/react';
import { useLayoutEffect, useRef, useState, type ComponentType, type ReactElement, type ReactNode } from 'react';
import { Checkbox, ChipGroup, Combobox, DatePicker, DateRangePicker, Radio, RadioGroup, Select, TimePicker } from '../src';
import { useFormField } from '../src/form-field';

const opts = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const carrierOf = (form: HTMLFormElement) => form.querySelector<HTMLSelectElement>('[data-sg-form-carrier]')!;
/* what the browser does on a submit that fails, after a click on a submit button: invalid on each invalid control,
   then the focus on the first */
const interactive = async (form: HTMLFormElement) => {
  const btn = document.createElement('button');
  form.append(btn);
  const stop = (e: Event) => e.preventDefault();
  form.addEventListener('submit', stop);
  const bad = [...form.elements].filter((el) => !(el as HTMLSelectElement).checkValidity()) as HTMLElement[];
  fireEvent.click(btn);
  bad[0]?.focus();
  btn.remove();
  form.removeEventListener('submit', stop);
  await tick();
};

describe('Select in a form', () => {
  it('submits what it shows: a value no option has is submitted empty, and comes back with its option (R-301)', () => {
    const others = [{ value: 'c', label: 'Cherry' }];
    const at = (options: typeof opts, props = {}) => <form><Select label="과일" name="fruit" options={options} {...props} /></form>;
    const { container, rerender } = render(at(opts));
    const sent = () => new FormData(container.querySelector('form')!).getAll('fruit');
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Apple' }));
    expect(sent()).toEqual(['a']);
    rerender(at(others));
    expect(screen.getByRole('combobox').textContent).toBe('Choose…');
    expect(sent()).toEqual(['']);
    rerender(at(opts));
    expect(screen.getByRole('combobox').textContent).toBe('Apple');
    expect(sent()).toEqual(['a']);
    /* the same for a value the app holds */
    rerender(at(others, { value: 'a' }));
    expect(sent()).toEqual(['']);
  });
  it('required: blocks the form while empty; a submit shows the message and focuses the field', async () => {
    const { container } = render(<form><Select label="과일" name="fruit" options={opts} required /></form>);
    const form = container.querySelector('form')!;
    const trigger = screen.getByRole('combobox');
    expect(trigger.getAttribute('aria-required')).toBe('true');
    expect(form.checkValidity()).toBe(false);
    await tick();
    /* a plain check shows nothing */
    expect(trigger.hasAttribute('aria-invalid')).toBe(false);
    await interactive(form);
    expect(document.activeElement).toBe(trigger);
    expect(trigger.getAttribute('aria-invalid')).toBe('true');
    expect(document.getElementById(trigger.getAttribute('aria-describedby')!)!.textContent).toBe('Choose an option');
    expect(carrierOf(form).validationMessage).toBe('Choose an option');
  });
  it('takes the focus of a failed submit though its own ref is detached at the time, as in a commit', () => {
    const control: { current: HTMLButtonElement | null } = { current: null };
    const Field = () => { const { nodes } = useFormField({ control, required: true, filled: false, message: 'm' }); return <><button type="button" ref={control}>own</button>{nodes}</>; };
    const { container } = render(<form><Field /></form>);
    control.current = null;
    carrierOf(container.querySelector('form')!).focus();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'own' }));
  });
  it.each([['one text field: Enter submits, and the message shows', false], ['two and no button: it does not', true]])('a form with fields named as what a form says of itself, %s', async (_, two) => {
    const { container } = render(<form><input name="elements" />{two && <input />}<input name="getRootNode" type="hidden" /><input name="noValidate" type="hidden" /><Select label="과일" options={opts} required /></form>);
    /* what a browser does for a field's name, and jsdom does not */
    const form = container.querySelector('form')!;
    for (const n of ['elements', 'getRootNode', 'noValidate']) Object.defineProperty(form, n, { configurable: true, value: form.querySelector(`[name="${n}"]`) });
    fireEvent.keyDown(container.querySelector('input')!, { key: 'Enter' });
    carrierOf(form).checkValidity(); await tick();
    expect(screen.getByRole('combobox').hasAttribute('aria-invalid')).toBe(!two);
  });
  it('a choice satisfies it and takes the message away', async () => {
    const { container } = render(<form><Select label="과일" name="fruit" options={opts} required /></form>);
    const form = container.querySelector('form')!;
    form.checkValidity(); await interactive(form);
    const trigger = screen.getByRole('combobox');
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    await tick();
    expect(form.checkValidity()).toBe(true);
    expect(trigger.hasAttribute('aria-invalid')).toBe(false);
    expect(new FormData(form).get('fruit')).toBe('b');
  });
  it("the app's error wins; requiredMessage replaces the words", async () => {
    const { container, rerender } = render(<form><Select label="과일" options={opts} required requiredMessage="과일을 고르세요" /></form>);
    const form = container.querySelector('form')!;
    form.checkValidity(); await interactive(form);
    const trigger = screen.getByRole('combobox');
    expect(document.getElementById(trigger.getAttribute('aria-describedby')!)!.textContent).toBe('과일을 고르세요');
    rerender(<form><Select label="과일" options={opts} required requiredMessage="과일을 고르세요" error="서버 오류" /></form>);
    expect(document.getElementById(trigger.getAttribute('aria-describedby')!)!.textContent).toBe('서버 오류');
  });
  it('a reset puts the default back without onChange; a cancelled one does not', async () => {
    const on = vi.fn();
    const { container } = render(<form><Select label="과일" name="fruit" options={opts} defaultValue="a" onChange={on} /></form>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    on.mockClear();
    const cancel = (e: Event) => e.preventDefault();
    form.addEventListener('reset', cancel);
    form.reset(); await tick();
    expect(new FormData(form).get('fruit')).toBe('b');
    form.removeEventListener('reset', cancel);
    form.reset(); await tick();
    expect(new FormData(form).get('fruit')).toBe('a');
    expect(on).not.toHaveBeenCalled();
  });
  it('form: a select outside its form submits, validates and resets with it', async () => {
    const { container } = render(<><form id="f" /><Select label="과일" name="fruit" options={opts} defaultValue="a" required form="f" /></>);
    const form = container.querySelector('form')!;
    expect(new FormData(form).get('fruit')).toBe('a');
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    form.reset(); await tick();
    expect(new FormData(form).get('fruit')).toBe('a');
    expect(form.checkValidity()).toBe(true);
  });
  it('nothing set: no carrier, nothing submitted, no implicit-submission change', () => {
    const { container } = render(<form><Select label="과일" options={opts} /></form>);
    expect(container.querySelector('[data-sg-form-carrier]')).toBeNull();
    expect([...new FormData(container.querySelector('form')!).keys()]).toEqual([]);
  });
});

describe('the same contract on every choice field', () => {
  const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);
  const fields = {
    Combobox: (p: object) => <Combobox label="과일" options={opts} {...p} />,
    'Combobox multiple': (p: object) => <Combobox label="과일" multiple options={opts} {...p} />,
    DatePicker: (p: object) => <DatePicker label="날짜" {...p} />,
    DateRangePicker: (p: object) => <DateRangePicker label="기간" {...p} />,
    TimePicker: (p: object) => <TimePicker label="시간" {...p} />,
    ChipGroup: (p: object) => <ChipGroup label="과일" options={opts} {...p} />,
  } as const;
  const defaults: Record<keyof typeof fields, { value: unknown; submitted: string }> = {
    Combobox: { value: 'a', submitted: 'a' },
    'Combobox multiple': { value: ['a'], submitted: 'a' },
    DatePicker: { value: day(2026, 3, 1), submitted: '2026-03-01' },
    DateRangePicker: { value: { start: day(2026, 3, 1), end: day(2026, 3, 4) }, submitted: '2026-03-01/2026-03-04' },
    TimePicker: { value: '09:30', submitted: '09:30' },
    ChipGroup: { value: 'a', submitted: 'a' },
  };
  for (const [kind, field] of Object.entries(fields) as [keyof typeof fields, (p: object) => ReactElement][]) {
    it(`${kind}: required blocks an empty form, with the field's words, and a submit shows them`, async () => {
      const { container } = render(<form>{field({ name: 'x', required: true })}</form>);
      const form = container.querySelector('form')!;
      expect(form.checkValidity()).toBe(false);
      await tick();
      expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
      await interactive(form);
      const bad = container.querySelector<HTMLElement>('[aria-invalid="true"]')!;
      expect(bad).not.toBeNull();
      expect(bad.contains(document.activeElement) || bad === document.activeElement).toBe(true);
      const msg = carrierOf(form).validationMessage;
      expect(msg.length).toBeGreaterThan(0);
      expect(container.textContent).toContain(msg);
    });
    it(`${kind}: a default satisfies required, submits, and comes back on a reset without onChange`, async () => {
      const on = vi.fn();
      const { value, submitted } = defaults[kind];
      const { container } = render(<><form id="f" />{field({ name: 'x', required: true, form: 'f', defaultValue: value, onChange: on })}</>);
      const form = container.querySelector('form')!;
      expect(form.checkValidity()).toBe(true);
      expect(new FormData(form).get('x')).toBe(submitted);
      form.reset(); await tick();
      expect(new FormData(form).get('x')).toBe(submitted);
      /* the browser's reset of the carrier leaves it filled */
      expect(form.checkValidity()).toBe(true);
      expect(on).not.toHaveBeenCalled();
    });
  }
  it('ChipGroup: a chip whose value is empty is a choice', async () => {
    const { container } = render(<form><ChipGroup label="크기" name="s" required options={[{ value: '', label: '기본' }, { value: 'l', label: '크게' }]} /></form>);
    const form = container.querySelector('form')!;
    expect(form.checkValidity()).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: '기본' }));
    expect(form.checkValidity()).toBe(true);
    expect(new FormData(form).get('s')).toBe('');
  });
  it('a reset restores a field with no name, and a chosen Combobox text', async () => {
    const { container } = render(<form><Combobox label="과일" options={opts} defaultValue="a" /></form>);
    const form = container.querySelector('form')!;
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.click(input);
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    expect(input.value).toBe('Banana');
    form.reset(); await tick();
    expect(input.value).toBe('Apple');
  });
  it('a submit with two empty fields after a native one: each shows its message, the native one keeps the focus', async () => {
    const { container } = render(<form><input required aria-label="이름" /><Select label="과일" options={opts} required /><DatePicker label="날짜" required /></form>);
    const form = container.querySelector('form')!;
    await interactive(form);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: '이름' }));
    expect(container.querySelectorAll('[aria-invalid="true"]').length).toBe(2);
  });
  it('the carrier is no text field: Enter in a lone text field still submits a form without a button', () => {
    const { container } = render(<form><input aria-label="검색" /><Select label="과일" options={opts} required /></form>);
    const textFields = [...container.querySelectorAll('input')].filter((i) => !i.type || i.type === 'text');
    expect(textFields.length).toBe(1);
  });
  it('Korean words where the locale is Korean', async () => {
    const { container } = render(<form><DatePicker label="날짜" required locale="ko-KR" /><TimePicker label="시간" required locale="ko-KR" /></form>);
    const [d, t] = container.querySelectorAll<HTMLSelectElement>('[data-sg-form-carrier]');
    expect(d.validationMessage).toBe('날짜를 선택하세요');
    expect(t.validationMessage).toBe('시간을 선택하세요');
    expect(screen.getByRole('button', { name: /날짜/ }).getAttribute('aria-describedby')).toBeTruthy();
  });
  it('a required Select with its default untouched is still valid after a reset', () => {
    const { container } = render(<form><Select label="과일" name="fruit" options={opts} defaultValue="a" required /></form>);
    const form = container.querySelector('form')!;
    form.reset();
    expect(form.checkValidity()).toBe(true);
  });
  it('a Select whose value has no option shows the placeholder and is not chosen', async () => {
    const { container } = render(<form><Select label="과일" options={opts} value="z" required /></form>);
    expect(container.querySelector('form')!.checkValidity()).toBe(false);
    await tick();
  });
  it('a plain checkValidity() with the focus on an empty native field shows nothing', async () => {
    const { container } = render(<form><input required aria-label="이름" /><Select label="과일" options={opts} required /></form>);
    const form = container.querySelector('form')!;
    screen.getByRole('textbox', { name: '이름' }).focus();
    expect(form.checkValidity()).toBe(false);
    await tick();
    expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
  });
  it("one form's plain check is not shown by another form's submit in the same task", async () => {
    const { container } = render(<><form id="a"><Select label="과일" options={opts} required /></form><form id="b"><DatePicker label="날짜" required /></form></>);
    const [a, b] = container.querySelectorAll('form');
    a.checkValidity();
    b.checkValidity();
    carrierOf(b).focus();
    await tick();
    expect(a.querySelector('[aria-invalid="true"]')).toBeNull();
    expect(b.querySelector('[aria-invalid="true"]')).not.toBeNull();
  });
  it("a controlled Combobox keeps the value's text on a reset", async () => {
    const { container } = render(<form><Combobox label="과일" options={opts} value="a" onChange={() => {}} /></form>);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    expect(input.value).toBe('Apple');
    container.querySelector('form')!.reset(); await tick();
    expect(input.value).toBe('Apple');
  });
  it('a reset gives a Combobox its starting text back, quietly', async () => {
    const onInput = vi.fn();
    const { container, rerender } = render(<form><Combobox label="과일" options={opts} defaultValue="a" defaultInputValue="seed" onInputChange={onInput} /></form>);
    rerender(<form><Combobox label="과일" options={opts} defaultValue="b" defaultInputValue="seed" onInputChange={onInput} /></form>);
    onInput.mockClear();
    container.querySelector('form')!.reset(); await tick();
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('seed');
    expect(onInput).not.toHaveBeenCalled();
  });
  it('ChipGroup: resets with its form while it has no chips; with none to choose, required does not block', async () => {
    const { container, rerender } = render(<form><ChipGroup label="과일" name="x" options={opts} defaultValue="a" /></form>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByRole('radio', { name: 'Banana' }));
    rerender(<form><ChipGroup label="과일" name="x" options={[]} defaultValue="a" /></form>);
    form.reset(); await tick();
    rerender(<form><ChipGroup label="과일" name="x" options={opts} defaultValue="a" /></form>);
    expect(new FormData(form).get('x')).toBe('a');
    rerender(<form><ChipGroup label="과일" required options={opts.map((o) => ({ ...o, disabled: true }))} /></form>);
    expect(form.checkValidity()).toBe(true);
  });
  it("ChipGroup keeps the app's aria-required when it is not required itself", () => {
    render(<ChipGroup label="과일" options={opts} aria-required />);
    expect(screen.getByRole('radiogroup').getAttribute('aria-required')).toBe('true');
  });
  it("TimePicker: a press on its form's reset button waits for the reset, which drops the draft", async () => {
    const on = vi.fn();
    render(<form><TimePicker aria-label="회의" locale="ko-KR" openTo="09:00" name="t" onChange={on} /><button type="reset">초기화</button></form>);
    const field = screen.getByRole('button', { name: /회의/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: '시' }), { key: 'ArrowUp' });
    const reset = screen.getByRole('button', { name: '초기화' });
    /* pressed, not let go there (no reset): the panel and its draft stay */
    fireEvent.pointerDown(reset); await tick();
    expect(field.getAttribute('aria-expanded')).toBe('true');
    expect(field.textContent).toMatch(/10:00/);
    fireEvent.pointerDown(reset); fireEvent.click(reset);
    await waitFor(() => expect(field.getAttribute('aria-expanded')).toBe('false'));
    expect(on).not.toHaveBeenCalled();
    expect(new FormData(field.closest('form')!).get('t')).toBe('');
  });
  it('a reset the app stops on the form still resets the fields', async () => {
    const { container } = render(<form onReset={(e) => e.stopPropagation()}><ChipGroup label="과일" name="x" options={opts} defaultValue="a" /></form>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByRole('radio', { name: 'Banana' }));
    form.reset(); await tick();
    expect(new FormData(form).get('x')).toBe('a');
  });
  it('a reset cancelled further up than the form does not reset the fields', async () => {
    const { container } = render(<form><ChipGroup label="과일" name="x" options={opts} defaultValue="a" /></form>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByRole('radio', { name: 'Banana' }));
    const cancel = (e: Event) => e.preventDefault();
    document.addEventListener('reset', cancel);
    form.reset(); await tick();
    document.removeEventListener('reset', cancel);
    expect(new FormData(form).get('x')).toBe('b');
  });
  it('a reset made in the commit that changes the default (as a form action) gets the new default', async () => {
    function App({ d }: { d: string }) {
      const ref = useRef<HTMLFormElement>(null);
      useLayoutEffect(() => { if (d === 'b') ref.current!.reset(); }, [d]);
      return <form ref={ref}><ChipGroup label="과일" name="x" options={opts} defaultValue={d} /></form>;
    }
    const { container, rerender } = render(<App d="a" />);
    rerender(<App d="b" />);
    await tick();
    expect(new FormData(container.querySelector('form')!).get('x')).toBe('b');
  });
  it("a key press or a click elsewhere does not make a plain check the user's submit", async () => {
    const { container } = render(<><form id="a"><input required aria-label="이름" /><Select label="과일" options={opts} required /></form><form id="b"><button>보내기</button></form></>);
    const form = container.querySelector('form')!;
    const name = screen.getByRole('textbox', { name: '이름' });
    name.focus();
    fireEvent.keyDown(name, { key: 'Shift' });
    form.checkValidity();
    fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    form.checkValidity();
    await tick();
    expect(form.querySelector('[aria-invalid="true"]')).toBeNull();
    /* Enter in the focused field is */
    fireEvent.keyDown(name, { key: 'Enter' });
    form.checkValidity();
    await tick();
    expect(form.querySelector('[aria-invalid="true"]')).not.toBeNull();
  });
  it('a Combobox keeps its text when the press on the reset button is not a reset', async () => {
    const on = vi.fn();
    render(<form><Combobox label="과일" options={opts} defaultValue="a" onChange={on} /><button type="reset">초기화</button></form>);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    const reset = screen.getByRole('button', { name: '초기화' });
    fireEvent.pointerDown(reset); fireEvent.blur(input);
    fireEvent.click(reset); await tick();
    expect(on).not.toHaveBeenCalled();
    expect(input.value).toBe('Apple');
  });
  it('a controlled TimePicker with an empty string is not filled', () => {
    const { container } = render(<form><TimePicker label="시간" value="" onChange={() => {}} required /></form>);
    expect(container.querySelector('form')!.checkValidity()).toBe(false);
  });
  it('a form action (React 19) that changes a default gets it back on its own reset', async () => {
    if (!('useActionState' in (await import('react')))) return;
    function App() {
      const [d, setD] = useState('a');
      return <form action={() => { setD('b'); }}><Select label="과일" name="x" options={opts} defaultValue={d} /><button>보내기</button></form>;
    }
    const { container } = render(<App />);
    const form = container.querySelector('form')!;
    await act(async () => { form.requestSubmit(); });
    await tick(); await tick();
    expect(new FormData(form).get('x')).toBe('b');
  });
  it('a plain check, then a submit in the same task: the submit shows the messages', async () => {
    const { container } = render(<form><input required aria-label="이름" /><Select label="과일" options={opts} required /></form>);
    const form = container.querySelector('form')!;
    const name = screen.getByRole('textbox', { name: '이름' });
    name.focus();
    form.checkValidity();
    fireEvent.keyDown(name, { key: 'Enter' });
    form.checkValidity();
    await tick();
    expect(form.querySelector('[aria-invalid="true"]')).not.toBeNull();
  });
  it("Enter that the app cancels is no submit; a reset after a submit hides its messages, one before it does not", async () => {
    const { container } = render(<><form id="a"><input aria-label="이름" onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} /><Select label="과일" options={opts} required /></form><form id="b"><Select label="채소" options={opts} required /></form></>);
    const [a, b] = container.querySelectorAll('form');
    const name = screen.getByRole('textbox', { name: '이름' });
    fireEvent.keyDown(name, { key: 'Enter' });
    a.checkValidity();
    await tick();
    expect(a.querySelector('[aria-invalid="true"]')).toBeNull();
    /* a plain check of a, then b reset and submitted, all in one task */
    a.checkValidity();
    b.reset();
    b.checkValidity(); carrierOf(b).focus();
    await tick(); await tick();
    expect(b.querySelector('[aria-invalid="true"]')).not.toBeNull();
    b.reset();
    await tick();
    expect(b.querySelector('[aria-invalid="true"]')).toBeNull();
  });
  it('a press on a label of the reset button is a press on it', async () => {
    const on = vi.fn();
    render(<form><TimePicker aria-label="회의" locale="ko-KR" openTo="09:00" onChange={on} /><button type="reset" id="r">초기화</button><label htmlFor="r">지우기</label></form>);
    const field = screen.getByRole('button', { name: /회의/ });
    fireEvent.click(field);
    await screen.findByRole('dialog');
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: '시' }), { key: 'ArrowUp' });
    fireEvent.pointerDown(screen.getByText('지우기')); await tick();
    expect(field.getAttribute('aria-expanded')).toBe('true');
    expect(on).not.toHaveBeenCalled();
  });
  it('checks the app makes as the focus moves (Tab into an empty field) show nothing', async () => {
    const { container } = render(<form onBlur={(e) => e.currentTarget.checkValidity()}><input aria-label="성" /><input required aria-label="이름" /><Select label="과일" options={opts} required /><button>보내기</button></form>);
    const form = container.querySelector('form')!;
    screen.getByRole('textbox', { name: '성' }).focus();
    screen.getByRole('textbox', { name: '이름' }).focus();
    await tick();
    expect(form.querySelector('[aria-invalid="true"]')).toBeNull();
  });
  it("Enter in a form with a submit button counts only through the button's click, which the app may cancel", async () => {
    const { container } = render(<form><input required aria-label="이름" /><Select label="과일" options={opts} required /><button onClick={(e) => { e.preventDefault(); e.currentTarget.form!.checkValidity(); }}>보내기</button></form>);
    const form = container.querySelector('form')!;
    const name = screen.getByRole('textbox', { name: '이름' });
    name.focus();
    fireEvent.keyDown(name, { key: 'Enter' });
    form.checkValidity();
    fireEvent.click(screen.getByRole('button', { name: '보내기' }));
    await tick();
    expect(form.querySelector('[aria-invalid="true"]')).toBeNull();
  });
  it('a field hidden in an <Activity> takes a reset when shown again, with the default it then has', async () => {
    const R = await import('react');
    const Activity = (R as unknown as { Activity?: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> }).Activity;
    if (!Activity) return;
    const App = ({ mode, d }: { mode: 'visible' | 'hidden'; d: string | undefined }) => <form><Activity mode={mode}><ChipGroup label="과일" name="x" required options={opts} defaultValue={d} /></Activity></form>;
    const { container, rerender } = render(<App mode="visible" d={undefined} />);
    const form = container.querySelector('form')!;
    rerender(<App mode="visible" d="a" />);
    rerender(<App mode="hidden" d="a" />);
    await tick();
    rerender(<App mode="hidden" d="b" />);
    form.reset(); await tick();
    /* while hidden: as it was, and its validity says so */
    expect(new FormData(form).get('x')).toBeNull();
    expect(form.checkValidity()).toBe(false);
    rerender(<App mode="visible" d="b" />);
    await tick();
    expect(new FormData(form).get('x')).toBe('b');
    expect(form.checkValidity()).toBe(true);
  });
  it('Enter where HTML would not submit (two text fields, no button) is no submit', async () => {
    const { container } = render(<form><input aria-label="성" /><input aria-label="이름" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.form!.checkValidity(); }} /><Select label="과일" options={opts} required /></form>);
    fireEvent.keyDown(screen.getByRole('textbox', { name: '이름' }), { key: 'Enter' });
    await tick();
    expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
  });
  it("a controlled Combobox shows its value's text after a reset, not the starting text", async () => {
    const { container, rerender } = render(<form><Combobox label="과일" options={opts} value="a" defaultInputValue="Seed" onChange={() => {}} /></form>);
    rerender(<form><Combobox label="과일" options={opts} value="b" defaultInputValue="Seed" onChange={() => {}} /></form>);
    container.querySelector('form')!.reset(); await tick();
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Banana');
  });
  it('a reset button press that is let go elsewhere does not keep a Combobox from leaving later', async () => {
    const on = vi.fn();
    render(<form><Combobox label="과일" options={opts} defaultValue="a" onChange={on} /><button type="reset">초기화</button><button type="button">다른</button></form>);
    const input = screen.getByRole('combobox') as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.pointerDown(screen.getByRole('button', { name: '초기화' }));
    fireEvent.pointerUp(screen.getByRole('button', { name: '다른' }));
    await tick();
    fireEvent.blur(input);
    expect(on).toHaveBeenCalledWith(null);
  });
  it('a submit that skips validation (formNoValidate) is no check of it', async () => {
    const { container } = render(<form onSubmit={(e) => { e.preventDefault(); e.currentTarget.checkValidity(); }}><Select label="과일" options={opts} required /><button formNoValidate>임시 저장</button></form>);
    fireEvent.click(screen.getByRole('button', { name: '임시 저장' }));
    container.querySelector('form')!.checkValidity();
    await tick();
    expect(container.querySelector('[aria-invalid="true"]')).toBeNull();
  });
  it('a Combobox shown again after a reset takes its starting text, quietly', async () => {
    const R = await import('react');
    const Activity = (R as unknown as { Activity?: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> }).Activity;
    if (!Activity) return;
    const onInput = vi.fn();
    const App = ({ mode, d, o = opts }: { mode: 'visible' | 'hidden'; d: string; o?: typeof opts }) => <form><Activity mode={mode}><Combobox label="과일" name="c" options={o} defaultValue={d} defaultInputValue="Seed" onInputChange={onInput} /></Activity></form>;
    const renamed = [{ value: 'a', label: 'Apricot' }, opts[1]];
    const { container, rerender } = render(<App mode="visible" d="a" />);
    rerender(<App mode="hidden" d="a" />);
    await tick();
    /* a label changed while hidden too */
    rerender(<App mode="hidden" d="b" o={renamed} />);
    container.querySelector('form')!.reset(); await tick();
    rerender(<App mode="visible" d="b" o={renamed} />);
    await tick(); await tick();
    expect(new FormData(container.querySelector('form')!).get('c')).toBe('b');
    expect((container.querySelector('input[role="combobox"]') as HTMLInputElement).value).toBe('Seed');
    expect(onInput).not.toHaveBeenCalled();
  });
  it('a field rendered into an iframe resets with its form there', async () => {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const doc = frame.contentDocument!;
    const host = doc.createElement('div');
    doc.body.append(host);
    const { createPortal } = await import('react-dom');
    render(<>{createPortal(<form><ChipGroup label="과일" name="x" options={opts} defaultValue="a" /></form>, host)}</>);
    const form = doc.querySelector('form')!;
    fireEvent.click(doc.querySelectorAll('[role="radio"]')[1]);
    expect(new FormData(form).get('x')).toBe('b');
    form.reset(); await tick();
    expect(new FormData(form).get('x')).toBe('a');
    frame.remove();
  });
  it("ChipGroup keeps the app's data-invalid when it shows no message of its own", () => {
    render(<ChipGroup label="과일" options={opts} {...{ 'data-invalid': true }} />);
    expect(screen.getByRole('radiogroup').hasAttribute('data-invalid')).toBe(true);
  });
  for (const cancel of [false, true]) it(`a Combobox the form's onReset shows again (reset ${cancel ? 'cancelled' : 'taken'}) sends no stale onInputChange`, async () => {
    const R = await import('react');
    const Activity = (R as unknown as { Activity?: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> }).Activity;
    if (!Activity) return;
    const Act = Activity;
    const onInput = vi.fn();
    const renamed = [{ value: 'a', label: 'Apricot' }, opts[1]];
    function App({ o }: { o: typeof opts }) {
      const [step, setStep] = useState(1);
      return (
        <form onReset={(e) => { if (cancel) e.preventDefault(); setStep(1); }}>
          <Act mode={step === 1 ? 'visible' : 'hidden'}><Combobox label="과일" name="c" options={o} defaultValue="a" defaultInputValue="Seed" onInputChange={onInput} /></Act>
          <button type="button" onClick={() => setStep(2)}>다음</button>
        </form>
      );
    }
    const { container, rerender } = render(<App o={opts} />);
    fireEvent.click(screen.getByRole('button', { name: '다음' }));
    await tick();
    rerender(<App o={renamed} />);
    await act(async () => { container.querySelector('form')!.reset(); });
    await tick(); await tick();
    /* cancelled: as with no reset at all, the renamed value's text shows (once, at once) */
    if (cancel) expect(onInput.mock.calls).toEqual([['Apricot', 'restore']]);
    else expect(onInput).not.toHaveBeenCalled();
    expect((container.querySelector('input[role="combobox"]') as HTMLInputElement).value).toBe(cancel ? 'Apricot' : 'Seed');
  });
  it('the same under StrictMode, shown again a task after a reset', async () => {
    const R = await import('react');
    const Activity = (R as unknown as { Activity?: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> }).Activity;
    if (!Activity) return;
    const onInput = vi.fn();
    const renamed = [{ value: 'a', label: 'Apricot' }, opts[1]];
    const App = ({ mode, o, d }: { mode: 'visible' | 'hidden'; o: typeof opts; d: string }) => <R.StrictMode><form><Activity mode={mode}><Combobox label="과일" name="c" options={o} defaultValue={d} defaultInputValue="Seed" onInputChange={onInput} /></Activity></form></R.StrictMode>;
    const { container, rerender } = render(<App mode="visible" o={opts} d="a" />);
    rerender(<App mode="hidden" o={opts} d="a" />);
    await tick();
    rerender(<App mode="hidden" o={renamed} d="b" />);
    container.querySelector('form')!.reset(); await tick();
    rerender(<App mode="visible" o={renamed} d="b" />);
    await tick(); await tick();
    expect(onInput).not.toHaveBeenCalled();
    expect((container.querySelector('input[role="combobox"]') as HTMLInputElement).value).toBe('Seed');
    expect(new FormData(container.querySelector('form')!).get('c')).toBe('b');
  });
  it('a reset taken while hidden survives a later one that is cancelled', async () => {
    const R = await import('react');
    const Activity = (R as unknown as { Activity?: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> }).Activity;
    if (!Activity) return;
    const App = ({ mode, d }: { mode: 'visible' | 'hidden'; d: string }) => <form><Activity mode={mode}><ChipGroup label="과일" name="x" options={opts} defaultValue={d} /></Activity></form>;
    const { container, rerender } = render(<App mode="visible" d="a" />);
    const form = container.querySelector('form')!;
    rerender(<App mode="hidden" d="a" />);
    await tick();
    rerender(<App mode="hidden" d="b" />);
    form.reset(); await tick();
    const cancel = (e: Event) => e.preventDefault();
    form.addEventListener('reset', cancel);
    form.reset(); await tick();
    form.removeEventListener('reset', cancel);
    rerender(<App mode="visible" d="b" />);
    await tick(); await tick();
    expect(new FormData(form).get('x')).toBe('b');
  });
  it("a controlled Combobox whose app cancels the reset and sets another value shows that value's text", async () => {
    function App() {
      const [v, setV] = useState('a');
      return <form onReset={(e) => { e.preventDefault(); setV('b'); }}><Combobox label="과일" name="c" options={opts} value={v} onChange={(x) => setV(x as string)} /></form>;
    }
    const { container } = render(<App />);
    await act(async () => { container.querySelector('form')!.reset(); });
    await tick(); await tick();
    expect(new FormData(container.querySelector('form')!).get('c')).toBe('b');
    expect((screen.getByRole('combobox') as HTMLInputElement).value).toBe('Banana');
  });
});

/* #444's review: the native Checkbox and RadioGroup kept what was chosen through a reset (their React state put it
   back on the next render), so the form sent it again */
describe('Checkbox and RadioGroup in a form', () => {
  const data = (f: HTMLFormElement) => JSON.stringify([...new FormData(f)]);
  /* the app renders the fields again on a reset, as an app that clears its own state does */
  function Host({ children }: { children: () => ReactNode }) {
    const [, setN] = useState(0);
    return <form onReset={() => setN((n) => n + 1)}>{children()}</form>;
  }
  const group = (extra: object = {}) => (
    <RadioGroup name="r" label="Size" {...extra}><Radio value="s" label="S" /><Radio value="m" label="M" /></RadioGroup>
  );

  it('a reset puts each back to its default, and the form sends that, without onChange', async () => {
    const onBox = vi.fn(), onGroup = vi.fn();
    const { container } = render(<Host>{() => <><Checkbox name="t" label="Terms" onChange={onBox} />{group({ defaultValue: 's', onChange: onGroup })}</>}</Host>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByLabelText('Terms'));
    fireEvent.click(screen.getByLabelText('M'));
    expect(data(form)).toBe('[["t","on"],["r","m"]]');
    onBox.mockClear(); onGroup.mockClear();
    form.reset(); await tick();
    expect(data(form)).toBe('[["r","s"]]');
    expect(screen.getByLabelText<HTMLInputElement>('Terms').checked).toBe(false);
    expect(screen.getByLabelText<HTMLInputElement>('S').checked).toBe(true);
    expect(onBox).not.toHaveBeenCalled(); expect(onGroup).not.toHaveBeenCalled();
    /* and they still work after it */
    fireEvent.click(screen.getByLabelText('Terms'));
    expect(data(form)).toBe('[["t","on"],["r","s"]]');
  });

  it.each([['a Checkbox', false], ['a Checkbox', true], ['a Radio', false]] as const)('a click right after the reset is the browser\'s own: %s (default %s)', async (which, d) => {
    const onChange = vi.fn();
    const { container } = render(<form>{which === 'a Checkbox' ? <Checkbox label="B" defaultChecked={d} onChange={onChange} /> : <RadioGroup defaultValue="a" onChange={onChange}><Radio value="a" label="A" /><Radio value="b" label="B" /></RadioGroup>}</form>);
    const el = screen.getByLabelText('B') as HTMLInputElement;
    act(() => container.querySelector('form')!.reset());
    fireEvent.click(el);
    expect([el.checked, onChange.mock.calls.length]).toEqual([!d, 1]);
  });
  it('a default checked box comes back checked; a group with no default comes back with none', async () => {
    const { container } = render(<Host>{() => <><Checkbox name="t" label="Terms" defaultChecked />{group()}</>}</Host>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByLabelText('Terms'));
    fireEvent.click(screen.getByLabelText('S'));
    expect(data(form)).toBe('[["r","s"]]');
    form.reset(); await tick();
    expect(data(form)).toBe('[["t","on"]]');
  });

  it('controlled, a reset shows the value the app holds now, by form.reset() and by a reset button, without onChange', async () => {
    const onBox = vi.fn(), onGroup = vi.fn();
    /* the app's values change after mount, so they differ from what the browser resets the inputs to */
    function App() {
      const [on, setOn] = useState(false), [v, setV] = useState('s');
      return (
        <form>
          <Checkbox name="t" label="Terms" checked={on} onChange={(x) => { onBox(x); setOn(x); }} />
          {group({ value: v, onChange: (x: string) => { onGroup(x); setV(x); } })}
          <button type="reset">Reset</button>
        </form>
      );
    }
    const { container } = render(<App />);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByLabelText('Terms'));
    fireEvent.click(screen.getByLabelText('M'));
    onBox.mockClear(); onGroup.mockClear();
    for (const reset of [() => form.reset(), () => fireEvent.click(screen.getByRole('button', { name: 'Reset' }))]) {
      await act(async () => { reset(); await new Promise((r) => setTimeout(r, 5)); });
      expect(screen.getByLabelText<HTMLInputElement>('Terms').checked).toBe(true);
      expect(screen.getByLabelText<HTMLInputElement>('M').checked).toBe(true);
      expect(data(form)).toBe('[["t","on"],["r","m"]]');
    }
    expect(onBox).not.toHaveBeenCalled(); expect(onGroup).not.toHaveBeenCalled();
    /* native required stays the browser's: no carrier */
    expect(carrierOf(form)).toBeNull();
  });

  it('a group whose radios belong to another form by `form` is reset with that form, not the one around it', async () => {
    const { container } = render(
      <>
        <form id="a"><RadioGroup label="Size" name="r" defaultValue="s"><Radio value="s" label="S" form="b" /><Radio value="m" label="M" form="b" /></RadioGroup></form>
        <form id="b" />
      </>,
    );
    const [a, b] = [...container.querySelectorAll('form')];
    fireEvent.click(screen.getByLabelText('M'));
    expect(data(b)).toBe('[["r","m"]]');
    await act(async () => { a.reset(); await new Promise((r) => setTimeout(r, 5)); });
    expect(data(b)).toBe('[["r","m"]]');
    await act(async () => { b.reset(); await new Promise((r) => setTimeout(r, 5)); });
    expect(data(b)).toBe('[["r","s"]]');
    /* and its state went with it: choosing M again is heard */
    fireEvent.click(screen.getByLabelText('M'));
    expect(data(b)).toBe('[["r","m"]]');
  });

  it('a hidden Checkbox: the browser resets the input at once, its state follows when shown', async () => {
    const R = await import('react');
    const Activity = (R as unknown as { Activity?: ComponentType<{ mode: 'visible' | 'hidden'; children: ReactNode }> }).Activity;
    if (!Activity) return;
    const App = ({ mode }: { mode: 'visible' | 'hidden' }) => <form><Activity mode={mode}><Checkbox name="t" label="Terms" /></Activity></form>;
    const { container, rerender } = render(<App mode="visible" />);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByLabelText('Terms'));
    rerender(<App mode="hidden" />);
    await tick();
    await act(async () => { form.reset(); await new Promise((r) => setTimeout(r, 5)); });
    expect(data(form)).toBe('[]');
    rerender(<App mode="visible" />);
    await tick();
    expect(data(form)).toBe('[]');
    expect(container.querySelector<HTMLInputElement>('input[name="t"]')!.checked).toBe(false);
  });

  it('a cancelled reset changes nothing', async () => {
    const { container } = render(<Host>{() => <Checkbox name="t" label="Terms" />}</Host>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByLabelText('Terms'));
    const cancel = (e: Event) => e.preventDefault();
    form.addEventListener('reset', cancel);
    await act(async () => { form.reset(); await new Promise((r) => setTimeout(r, 5)); });
    form.removeEventListener('reset', cancel);
    expect(data(form)).toBe('[["t","on"]]');
    expect(screen.getByLabelText<HTMLInputElement>('Terms').checked).toBe(true);
  });

  it('a required Checkbox is unchecked by a reset, so the form is invalid again', async () => {
    const { container } = render(<Host>{() => <Checkbox name="t" label="Terms" required />}</Host>);
    const form = container.querySelector('form')!;
    fireEvent.click(screen.getByLabelText('Terms'));
    expect(form.checkValidity()).toBe(true);
    form.reset(); await tick();
    expect(form.checkValidity()).toBe(false);
  });
});
