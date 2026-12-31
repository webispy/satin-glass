/* Switch, Slider, Stepper and SegmentedControl in a form (#811): what each submits, `form`, a reset, a reset or a
   disabled fieldset in the middle of a press, the server's markup. The choice fields' contract is form-fields.test.tsx */
// components: Switch, Slider, Stepper, SegmentedControl
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Activity, StrictMode, useState, type ReactElement } from 'react';
import { createPortal } from 'react-dom';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ChipGroup, SegmentedControl, Slider, Stepper, Switch } from '../src';

afterEach(() => { cleanup(); document.body.replaceChildren(); vi.useRealTimers(); vi.restoreAllMocks(); });

const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const formOf = (id = 'f') => document.getElementById(id) as HTMLFormElement;
const sent = (id?: string) => [...new FormData(formOf(id))].map(([k, v]) => `${k}=${String(v)}`);
/* what a browser does for a field's name, and jsdom does not */
const shadow = (f: HTMLFormElement, ...names: string[]) => names.forEach((n) => Object.defineProperty(f, n, { configurable: true, value: f.querySelector(`[name="${n}"]`) }));
const opts = [{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }, { value: 'c', label: 'C' }];

/* each control: with its default, the user's change to it, and its state as shown before and after */
type Props = Record<string, unknown>;
type Case = {
  ui: (p?: Props) => ReactElement; other: Props; held: Props; root: () => HTMLElement; change: () => void; shown: () => string | null;
  start: [shown: string, entry: string[]]; then: [shown: string, entry: string[]]; next: [shown: string, entry: string[]];
};
const CONTROLS: [string, Case][] = [
  ['Switch', {
    ui: (p) => <Switch aria-label="c" {...p} />, other: { defaultChecked: true }, held: { checked: false },
    root: () => screen.getByRole('switch'), change: () => fireEvent.click(screen.getByRole('switch')), shown: () => screen.getByRole('switch').getAttribute('aria-checked'),
    start: ['false', []], then: ['true', ['n=on']], next: ['true', ['n=on']],
  }],
  ['Slider', {
    ui: (p) => <Slider aria-label="c" defaultValue={5} {...p} />, other: { defaultValue: 40 }, held: { value: 5 },
    root: () => screen.getByRole('slider'), change: () => fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowUp' }), shown: () => screen.getByRole('slider').getAttribute('aria-valuenow'),
    start: ['5', ['n=5']], then: ['6', ['n=6']], next: ['40', ['n=40']],
  }],
  ['Stepper', {
    ui: (p) => <Stepper label="c" defaultValue={5} {...p} />, other: { defaultValue: 40 }, held: { value: 5 },
    root: () => screen.getByRole('group'), change: () => fireEvent.click(screen.getByRole('button', { name: 'Increase c' })), shown: () => document.querySelector('.sg-stepper__value > :last-child')!.textContent,
    start: ['5', ['n=5']], then: ['6', ['n=6']], next: ['40', ['n=40']],
  }],
  ['SegmentedControl', {
    ui: (p) => <SegmentedControl aria-label="c" options={opts} {...p} />, other: { defaultValue: 'c' }, held: { value: 'a' },
    root: () => screen.getByRole('radiogroup'), change: () => fireEvent.click(screen.getByRole('radio', { name: 'B' })), shown: () => document.querySelector('[aria-checked="true"]')!.textContent,
    start: ['A', ['n=a']], then: ['B', ['n=b']], next: ['C', ['n=c']],
  }],
];

describe.each(CONTROLS)('%s in a form', (_, c) => {
  it('submits under its name what it shows, and nothing without one (an empty one is none)', () => {
    const { rerender } = render(<form id="f">{c.ui({ name: 'n' })}</form>);
    expect(sent()).toEqual(c.start[1]);
    c.change();
    expect([c.shown(), sent()]).toEqual(c.then);
    rerender(<form id="f">{c.ui({ name: '' })}</form>); expect([sent(), document.querySelector('[name]')]).toEqual([[], null]);
    rerender(<form id="f">{c.ui()}</form>); expect(sent()).toEqual([]);
  });
  it('has one element of that name in the form, a hidden input: not its root', () => {
    render(<form id="f">{c.ui({ name: 'n' })}</form>); c.change();
    const named = formOf().elements.namedItem('n') as HTMLInputElement;
    expect([named.type, c.root().hasAttribute('name'), document.querySelectorAll('[name="n"]').length]).toEqual(['hidden', false, 1]);
    expect(formOf().checkValidity()).toBe(true);
  });
  it('belongs to the form its `form` names, to submit and to be reset, with a name or without', async () => {
    const { rerender } = render(<><form id="f" /><form id="g">{c.ui({ name: 'n', form: 'f' })}</form></>);
    c.change();
    expect([sent('f'), sent('g')]).toEqual([c.then[1], []]);
    formOf('g').reset(); await tick();
    expect(c.shown()).toBe(c.then[0]);
    rerender(<><form id="f" /><form id="g">{c.ui({ form: 'f' })}</form></>);
    formOf('f').reset(); await tick();
    expect(c.shown()).toBe(c.start[0]);
  });
  it('submits nothing while disabled, by itself or by a fieldset around it, but in its first legend', () => {
    const { rerender } = render(<form id="f">{c.ui({ name: 'n' })}</form>); c.change();
    rerender(<form id="f">{c.ui({ name: 'n', disabled: true })}</form>);
    expect([c.shown(), sent()]).toEqual([c.then[0], []]);
    cleanup();
    render(<form id="f"><fieldset disabled>{c.ui({ name: 'n', ...c.other })}</fieldset></form>);
    expect(sent()).toEqual([]);
    cleanup();
    render(<form id="f"><fieldset disabled><legend>{c.ui({ name: 'n' })}</legend></fieldset></form>); c.change();
    expect([c.shown(), sent()]).toEqual(c.then);
  });
  it.each([['with a name', { name: 'n' }], ['without one', {}]])('a reset puts its default back, %s, telling the app of nothing', async (_n, name) => {
    const onChange = vi.fn(), onChangeEnd = vi.fn(), p = { ...name, onChange, ...(c.root === CONTROLS[1][1].root && { onChangeEnd }) };
    render(<form id="f">{c.ui(p)}</form>);
    c.change(); onChange.mockClear(); onChangeEnd.mockClear();
    formOf().reset(); await tick();
    expect([c.shown(), sent()]).toEqual([c.start[0], 'name' in name ? c.start[1] : []]);
    expect([onChange, onChangeEnd].map((f) => f.mock.calls.length)).toEqual([0, 0]);
  });
  it('is reset in the next task, not in the one of the reset', async () => {
    const inReset: string[][] = [];
    render(<form id="f" onReset={() => inReset.push(sent())}>{c.ui({ name: 'n' })}</form>); c.change();
    formOf().reset();
    expect([inReset, sent()]).toEqual([[c.then[1]], c.then[1]]);
    await tick();
    expect(sent()).toEqual(c.start[1]);
  });
  it('goes back to the default committed last', async () => {
    const { rerender } = render(<form id="f">{c.ui({ name: 'n' })}</form>); c.change();
    rerender(<form id="f">{c.ui({ name: 'n', ...c.other })}</form>);
    expect(c.shown()).toBe(c.then[0]);
    formOf().reset(); await tick();
    expect([c.shown(), sent()]).toEqual(c.next);
    /* and back: a Switch's change is its other default */
    rerender(<form id="f">{c.ui({ name: 'n' })}</form>);
    expect(c.shown()).toBe(c.next[0]);
    formOf().reset(); await tick();
    expect([c.shown(), sent()]).toEqual(c.start);
  });
  it('is left alone by a reset the app cancels, and by one of a controlled value, which is the app\'s', async () => {
    const onChange = vi.fn();
    const { unmount } = render(<form id="f" onReset={(e) => e.preventDefault()}>{c.ui({ name: 'n' })}</form>); c.change();
    formOf().reset(); await tick();
    expect(c.shown()).toBe(c.then[0]);
    unmount();
    render(<form id="f">{c.ui({ name: 'n', ...c.held, onChange })}</form>);
    formOf().reset(); await tick();
    expect(c.shown()).toBe(c.start[0]);
    expect(onChange).not.toHaveBeenCalled();
  });
  it('is reset by the form\'s button though its name takes the place of the form\'s own `reset`', async () => {
    render(<form id="f">{c.ui({ name: 'reset' })}<button type="reset">r</button></form>); c.change();
    fireEvent.click(screen.getByRole('button', { name: 'r' })); await tick();
    expect(c.shown()).toBe(c.start[0]);
  });
  it('is reset in a form with fields named as what a form says of itself, which they take the place of', async () => {
    render(<form id="f"><input name="elements" /><input name="tagName" />{c.ui()}<button type="reset">r</button></form>); c.change();
    shadow(formOf(), 'elements', 'tagName');
    fireEvent.click(screen.getByRole('button', { name: 'r' })); await tick();
    expect(c.shown()).toBe(c.start[0]);
  });
  it('fires no input or change event on the form', async () => {
    const heard = vi.fn();
    render(<form id="f" onChange={heard} onInput={heard}>{c.ui({ name: 'n' })}</form>);
    c.change(); formOf().reset(); await tick();
    expect(heard).not.toHaveBeenCalled();
  });
  it.each([['named', { name: 'n' }], ['without a name', {}]])('has its entry in the server\'s page, and hydrates without a word: %s', async (_n, name) => {
    const at = <StrictMode><form id="f">{c.ui({ ...name, ...c.other })}</form></StrictMode>, own = (entry: string[]) => ('name' in name ? entry : []);
    const host = document.body.appendChild(document.createElement('div')), errors = vi.fn();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});   /* React 18 says of each layout effect that this server has a DOM */
    host.innerHTML = renderToString(at);
    quiet.mockRestore();
    const said = vi.spyOn(console, 'error');
    expect(sent()).toEqual(own(c.next[1]));
    let root!: ReturnType<typeof hydrateRoot>;
    const parts = [...formOf().querySelectorAll('button, input')];
    await act(async () => { root = hydrateRoot(host, at, { onRecoverableError: errors }); });
    expect([errors.mock.calls, said.mock.calls]).toEqual([[], []]);
    expect([...formOf().querySelectorAll('button, input')]).toEqual(parts);
    expect([...formOf().querySelectorAll('button, input')].every((el, i) => el === parts[i])).toBe(true);
    c.change(); formOf().reset(); await tick();
    expect([c.shown(), sent()]).toEqual([c.next[0], own(c.next[1])]);
    act(() => root.unmount()); host.remove();
  });
  it('is not changed by a press or a key under a fieldset disabled since', () => {
    const onChange = vi.fn();
    render(<fieldset data-testid="fs">{c.ui({ onChange })}</fieldset>);
    (screen.getByTestId('fs') as HTMLFieldSetElement).disabled = true;
    c.change();
    expect([c.shown(), onChange.mock.calls]).toEqual([c.start[0], []]);
    (screen.getByTestId('fs') as HTMLFieldSetElement).disabled = false;
    c.change();
    expect(c.shown()).toBe(c.then[0]);
  });
  it('hidden in an Activity, takes a reset when it is shown again, with the default it then has', async () => {
    const at = (mode: 'visible' | 'hidden', p = {}) => <form id="f"><Activity mode={mode}>{c.ui({ name: 'n', ...p })}</Activity></form>;
    const { rerender } = render(at('visible')); c.change();
    rerender(at('hidden')); await tick();
    formOf().reset(); await tick();
    expect(sent()).toEqual(c.then[1]);
    rerender(at('hidden', c.other)); await tick();
    rerender(at('visible', c.other)); await tick();
    expect(sent()).toEqual(c.next[1]);
  });
  it('is reset by a form action, to the default that action\'s commit brings', async () => {
    function App() {
      const [p, setP] = useState<Props>({});
      return <form id="f" action={() => { setP(c.other); }}>{c.ui({ name: 'n', ...p })}<button>go</button></form>;
    }
    render(<App />); c.change();
    await act(async () => { formOf().requestSubmit(); });
    await tick(); await tick();
    expect([c.shown(), sent()]).toEqual(c.next);
  });
});

describe('what each submits', () => {
  it('a Switch its `value`, an empty one too, and nothing while it is off', () => {
    const { rerender } = render(<form id="f"><Switch name="n" value="yes" checked onChange={() => {}} /></form>);
    expect(sent()).toEqual(['n=yes']);
    rerender(<form id="f"><Switch name="n" value="" checked onChange={() => {}} /></form>); expect(sent()).toEqual(['n=']);
    rerender(<form id="f"><Switch name="n" value="yes" checked={false} onChange={() => {}} /></form>); expect(sent()).toEqual([]);
    expect(formOf().elements.namedItem('n')).toBeNull();
  });
  it('a Switch is a button that submits and resets nothing, whatever it is given', () => {
    const submit = vi.fn((e: Event) => e.preventDefault());
    render(<form id="f"><Switch aria-label="c" name="n" {...{ type: 'submit' }} /></form>);
    formOf().addEventListener('submit', submit);
    fireEvent.click(screen.getByRole('switch'));
    expect([(screen.getByRole('switch') as HTMLButtonElement).type, submit.mock.calls.length, sent()]).toEqual(['button', 0, ['n=on']]);
  });
  it.each([
    ['within its range', { min: 10, max: 20, value: 0 }, '10'], ['a plain number', { min: 0, max: 1, step: 1e-7, value: 1e-7 }, '0.0000001'],
    ['its lowest for one that is not a number', { min: 3, value: NaN }, '3'], ['empty where the range is not one', { min: NaN, value: 4 }, ''], ['empty without an end', { max: Infinity, value: Infinity }, ''],
  ])('a Slider: %s', (_, p, want) => {
    render(<form id="f"><Slider aria-label="c" name="n" format={(v) => `${v} km`} {...p} /></form>);
    expect(sent()).toEqual([`n=${want}`]);
  });
  it.each([
    ['within its range', { min: 1, max: 9, value: 0 }, '1'], ['a small one in plain digits', { value: 1e-7 }, '0.0000001'], ['a large one', { value: 1e21 }, '1000000000000000000000'], ['a negative one', { value: -2.5 }, '-2.5'],
    ['empty when it is not a number', { value: NaN }, ''], ['empty when it is not finite', { value: Infinity }, ''], ['its limit for that one, with a limit', { value: Infinity, max: 9 }, '9'],
  ])('a Stepper: %s', (_, p, want) => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => {});   /* React says of a NaN it renders */
    render(<form id="f"><Stepper label="c" name="n" format={(v) => `${v} 명`} {...p} /></form>);
    expect(sent()).toEqual([`n=${want}`]);
    said.mockRestore();
  });
  it('a SegmentedControl: nothing for a value no option has, until one has it; nor with its option disabled, nor with none', () => {
    const at = (options: typeof opts, p = {}) => <form id="f"><SegmentedControl aria-label="c" name="n" options={options} {...p} /></form>;
    const { rerender } = render(at(opts.slice(0, 2), { value: 'c' }));
    /* drawn as before */
    expect([screen.getByRole('radio', { checked: true }).textContent, sent()]).toEqual(['A', []]);
    rerender(at(opts, { value: 'c' })); expect(sent()).toEqual(['n=c']);
    rerender(at(opts.map((o) => ({ ...o, disabled: o.value === 'c' })), { value: 'c' })); expect(sent()).toEqual([]);
    rerender(at([], { value: 'c' })); expect(sent()).toEqual([]);
    rerender(at([{ value: '', label: 'Any' }, ...opts], { value: '' })); expect(sent()).toEqual(['n=']);
  });
  it('a SegmentedControl given no value: the option it shows, the ones that come later too', () => {
    const at = (options: typeof opts) => <form id="f"><SegmentedControl aria-label="c" name="n" options={options} /></form>;
    const { rerender } = render(at([])); expect(sent()).toEqual([]);
    rerender(at(opts)); expect(sent()).toEqual(['n=a']);
  });
  it('a SegmentedControl given no value, all its options disabled as it is mounted: the first enabled later', () => {
    const at = (...off: boolean[]) => <form id="f"><SegmentedControl aria-label="c" name="n" options={opts.map((o, i) => ({ ...o, disabled: off[i] }))} /></form>;
    const { rerender } = render(at(true, true, true)), now = () => [screen.getByRole('radio', { checked: true }).textContent, sent()];
    expect(now()).toEqual(['A', []]);
    rerender(at(true, false, false)); expect(now()).toEqual(['B', ['n=b']]);
    cleanup();
    /* one the app names stays */
    render(<form id="f"><SegmentedControl aria-label="c" name="n" options={opts.map((o) => ({ ...o, disabled: o.value === 'a' }))} defaultValue="a" /></form>);
    expect(now()).toEqual(['A', []]);
  });
  it.each([['the first of them disabled', [true, false, false], 'B', ['n=b']], ['all of them', [true, true, true], 'A', []]] as const)('a SegmentedControl given no value, its options late, %s: drawn, focused and submitted alike', (_, off, shown, entry) => {
    const late = opts.map((o, i) => ({ ...o, disabled: off[i] }));
    const at = (options: typeof opts) => <form id="f"><SegmentedControl aria-label="c" name="n" options={options} /></form>;
    const { rerender } = render(at([])); rerender(at(late));
    const now = () => [screen.getByRole('radio', { checked: true }).textContent, screen.getAllByRole('radio').filter((r) => r.tabIndex === 0).map((r) => r.textContent), sent()];
    expect(now()).toEqual([shown, entry.length ? [shown] : [], entry]);
    /* in another order: the first there is now */
    rerender(at([opts[2], ...late.slice(0, 2)])); expect(now()).toEqual(['C', ['C'], ['n=c']]);
  });
});

describe('SegmentedControl, disabled as a whole', () => {
  it('no option takes a press, a key or the focus; the chosen one is kept, and the group says so', () => {
    const onChange = vi.fn();
    const at = (disabled?: boolean) => <SegmentedControl aria-label="c" options={opts} defaultValue="b" onChange={onChange} disabled={disabled} />;
    const { rerender } = render(at(true));
    const group = screen.getByRole('radiogroup'), radios = screen.getAllByRole('radio') as HTMLButtonElement[];
    expect(group.querySelector<HTMLInputElement>('input[type="hidden"]')!.disabled).toBe(true);
    expect([group.getAttribute('aria-disabled'), group.hasAttribute('data-sg-nodrag'), radios.map((r) => r.disabled), radios.map((r) => r.tabIndex)]).toEqual(['true', false, [true, true, true], [-1, -1, -1]]);
    fireEvent.click(radios[2]); fireEvent.keyDown(radios[1], { key: 'ArrowRight' });
    expect([screen.getByRole('radio', { checked: true }).textContent, onChange.mock.calls]).toEqual(['B', []]);
    rerender(at());
    expect([group.hasAttribute('aria-disabled'), group.hasAttribute('data-sg-nodrag'), radios.map((r) => r.disabled), radios.map((r) => r.tabIndex)]).toEqual([false, true, [false, false, false], [-1, 0, -1]]);
  });
});

/* ---- in the middle of a press: laid out, as jsdom does not */
let on: EventTarget = window;   /* where the press began: what comes after goes there too, as to a captured pointer */
const fire = (type: string, x: number, el = on, pointerType = 'mouse', detail = type === 'click' ? 1 : 0) => act(() => {
  on = el;
  el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10, detail }), type === 'click' ? {} : { pointerType, pointerId: 1 }));   /* a click that does not say whose it is, as older browsers' */
});
/* an event that says whose it is: a key's click is of no pointer (-1) */
const point = (type: string, el: EventTarget, id: number, x = 150) => act(() => { el.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10, detail: type === 'click' && id >= 0 ? 1 : 0 }), { pointerType: 'touch', pointerId: id })); });
describe('a reset, or a fieldset disabled, in the middle of a press', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('[data-sg-item]') ? 100 : 300; });
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('[data-sg-item]') ? [...this.parentElement!.querySelectorAll('[data-sg-item]')].indexOf(this) * 100 : 0; });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 300, bottom: 32, width: 300, height: 32, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  });
  const fs = () => screen.getByTestId('fs') as HTMLFieldSetElement;
  /* [the control, where it is pressed, from and to: a drag that would choose something else than the default] */
  const DRAGS: [string, (p: Props) => ReactElement, () => HTMLElement, number, number, () => string | null, string][] = [
    ['Switch', (p) => <Switch aria-label="c" {...p} />, () => screen.getByRole('switch'), 10, 290, CONTROLS[0][1].shown, 'false'],
    ['Slider', (p) => <Slider aria-label="c" defaultValue={5} {...p} />, () => screen.getByRole('slider'), 30, 240, CONTROLS[1][1].shown, '5'],
    ['SegmentedControl', (p) => <SegmentedControl aria-label="c" options={opts} {...p} />, () => screen.getByRole('radio', { name: 'A' }), 50, 250, CONTROLS[3][1].shown, 'A'],
  ];
  it.each(DRAGS)('%s: the drag as it is without either', (_, ui, el, from, to, shown, start) => {
    const onChange = vi.fn();
    render(<form id="f">{ui({ onChange })}</form>);
    fire('pointerdown', from, el()); fire('pointermove', from + 30); fire('pointermove', to); fire('pointerup', to);
    expect(shown()).not.toBe(start);
    expect(onChange).toHaveBeenCalled();
  });
  it.each(DRAGS)('%s: a reset ends the drag, and the rest of it and the click it ends with change nothing', async (_, ui, el, from, to, shown, start) => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    render(<form id="f">{ui(_ === 'Slider' ? { onChange, onChangeEnd } : { onChange })}</form>);
    const at = el();
    fire('pointerdown', from, at); fire('pointermove', from + 30); fire('pointermove', to);
    formOf().reset(); await tick();
    onChange.mockClear();
    expect(shown()).toBe(start);
    fire('pointermove', to - 1, at); fire('pointermove', to, at); fire('pointerup', to, at); fire('click', to, at); await tick();
    expect([shown(), onChange.mock.calls, onChangeEnd.mock.calls]).toEqual([start, [], []]);
    /* and the next press is one like any other */
    fire('pointerdown', from, at); fire('pointermove', from + 30); fire('pointermove', to); fire('pointerup', to);
    expect(shown()).not.toBe(start);
  });
  it.each(DRAGS)('%s: controlled, a reset ends the drag too: its release would undo the app\'s own', async (name, ui, el, from, to) => {
    const onChange = vi.fn(), held = CONTROLS.find(([n]) => n === name)![1].held;
    render(<form id="f">{ui({ onChange, ...held })}</form>);
    fire('pointerdown', from, el()); fire('pointermove', from + 30);
    formOf().reset(); await tick(); onChange.mockClear();
    fire('pointermove', to); fire('pointerup', to); fire('click', to, el());
    expect(onChange).not.toHaveBeenCalled();
  });
  it.each(DRAGS)('%s: under a disabled fieldset no drag begins, and one disabled meanwhile chooses nothing more', (_, ui, el, from, to, shown, start) => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    render(<fieldset data-testid="fs">{ui(_ === 'Slider' ? { onChange, onChangeEnd } : { onChange })}</fieldset>);
    fs().disabled = true;
    fire('pointerdown', from, el()); fire('pointermove', from + 30); fire('pointermove', to);
    expect(document.querySelector('.is-active, .is-pressed, .is-dragging, [data-sg-pressing], [data-sg-dragging]')).toBeNull();
    fire('pointerup', to);
    expect([shown(), onChange.mock.calls]).toEqual([start, []]);
    fs().disabled = false;
    fire('pointerdown', from, el()); fire('pointermove', from + 30);
    const was = shown(); onChange.mockClear();
    fs().disabled = true;
    fire('pointermove', to); fire('pointerup', to);
    expect([shown(), onChange.mock.calls, onChangeEnd.mock.calls]).toEqual([was, [], []]);
  });
  it.each([['Switch', 0], ['SegmentedControl', 3]] as const)('%s: a reset while it is only pressed: the click of that press changes nothing, a key\'s click does', async (_, i) => {
    const c = CONTROLS[i][1];
    render(<form id="f">{c.ui()}</form>);
    const el = i === 0 ? c.root() : screen.getByRole('radio', { name: 'B' });
    fire('pointerdown', 150, el);
    formOf().reset(); await tick(); formOf().reset(); await tick();
    /* a key's click, with the pointer still down */
    fire('click', 150, el, '', 0);
    expect(c.shown()).toBe(c.then[0]);
    formOf().reset(); await tick();
    fire('pointerup', 150, el); fire('click', 150, el);
    expect(c.shown()).toBe(c.start[0]);
    fire('pointerdown', 150, el); fire('pointerup', 150, el); fire('click', 150, el);
    expect(c.shown()).toBe(c.then[0]);
  });
  it.each(DRAGS)('%s: a reset the app cancels leaves the drag as it is', async (_, ui, el, from, to, shown, start) => {
    render(<form id="f" onReset={(e) => e.preventDefault()}>{ui({})}</form>);
    fire('pointerdown', from, el()); fire('pointermove', from + 30);
    formOf().reset(); await tick();
    fire('pointermove', to); fire('pointerup', to); fire('click', to, el());
    expect(shown()).not.toBe(start);
  });
  /* the click of the press a reset came in: a finger's may say no more of itself than a key's does (detail 0). A Stepper
     is held no longer once the pointer has left its button; an option of a strip that scrolls is pressed, not dragged */
  const PRESSED: [string, (p?: Props) => ReactElement, () => HTMLElement, Case][] = [
    ['Switch', CONTROLS[0][1].ui, () => screen.getByRole('switch'), CONTROLS[0][1]],
    ['Stepper', CONTROLS[2][1].ui, () => screen.getByRole('button', { name: 'Increase c' }), CONTROLS[2][1]],
    ['SegmentedControl', CONTROLS[3][1].ui, () => screen.getByRole('radio', { name: 'B' }), CONTROLS[3][1]],
  ];
  describe.each([['as it fits', 300], ['on a strip that scrolls', 500]])('%s', (_w, width) => {
    beforeEach(() => { vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(width); });
    it.each(PRESSED.flatMap(([name, ui, el, c]) => [['mouse', 1], ['touch', 1], ['touch', 0]].map(([by, detail]) => [name, by, detail, ui, el, c] as [string, string, number, typeof ui, typeof el, Case])))('%s, %s, click detail %i: down, out, reset, back and let go: nothing; the next press and a key\'s are taken', async (_n, by, detail, ui, el, c) => {
      const onChange = vi.fn();
      render(<form id="f">{ui({ name: 'n', onChange })}</form>);
      const at = el(), press = () => { fire('pointerdown', 150, at, by); fire('pointerup', 150, at, by); fire('click', 150, at, by, detail); };
      fire('pointerdown', 150, at, by); fireEvent.pointerOut(at, { pointerId: 1, pointerType: by, relatedTarget: document.body });
      formOf().reset(); await tick();
      fireEvent.pointerOver(at, { pointerId: 1, pointerType: by, relatedTarget: document.body });
      fire('pointerup', 150, at, by); fire('click', 150, at, by, detail);
      expect([c.shown(), sent(), onChange.mock.calls]).toEqual([...c.start, []]);
      press(); expect([c.shown(), sent()]).toEqual(c.then);
      formOf().reset(); await tick();
      /* let go, and reset before its click; then a key, whose click is its own */
      fire('pointerdown', 150, at, by); fire('pointerup', 150, at, by); formOf().reset(); await tick();
      fireEvent.keyDown(at, { key: 'Enter' }); point('click', at, -1);
      expect([c.shown(), sent()]).toEqual(c.then);
    });
    it.each(PRESSED)('%s: let go, and reset before its click comes: nothing', async (_n, ui, el, c) => {
      render(<form id="f">{ui({ name: 'n' })}</form>);
      fire('pointerdown', 150, el(), 'touch'); fire('pointerup', 150, el(), 'touch'); formOf().reset(); await tick();
      fire('click', 150, el(), 'touch', 0);
      expect(c.shown()).toBe(c.start[0]);
    });
    it.each(PRESSED)('%s: let go elsewhere, a click with no press before it is taken in a while', async (_n, ui, el, c) => {
      render(<form id="f">{ui({ name: 'n' })}</form>);
      vi.useFakeTimers();
      fire('pointerdown', 150, el()); formOf().reset(); act(() => { vi.advanceTimersByTime(1); });
      fire('pointerup', 150, document.body); act(() => { vi.advanceTimersByTime(400); });
      fire('click', 150, el(), '', 0);
      expect(c.shown()).toBe(c.then[0]);
    });
  });
  it.each([...DRAGS.map(([n, ui, el, from, to]) => [n, ui, el, from, to] as const), ...PRESSED.map(([n, ui, el]) => [`${n}, pressed`, ui, el, 150, 150] as const)])('%s: moved or let go after the reset, before the task it is taken in: the app hears of nothing after it', async (_, ui, el, from, to) => {
    const heard: string[] = [], onChange = () => heard.push('change');
    render(<form id="f" onReset={() => heard.push('reset')}>{ui(_.startsWith('Slider') ? { onChange, onChangeEnd: onChange } : { onChange })}</form>);
    const at = el();
    for (const more of [false, true]) {
      fire('pointerdown', from, at);
      if (to !== from) { fire('pointermove', from + 30); fire('pointermove', to - 10, at); }
      heard.length = 0;
      act(() => formOf().reset());
      if (more) fire('pointermove', to, at);
      fire('pointerup', to, at); fire('click', to, at); await tick();
      expect(heard).toEqual(['reset']);
    }
  });
  it('a key pressed in the task of the reset starts from the default', async () => {
    const c = CONTROLS[1][1];
    render(<form id="f">{c.ui()}</form>); c.change(); c.change();
    act(() => formOf().reset()); c.change();
    expect(c.shown()).toBe('6');
    await tick(); expect(c.shown()).toBe('6');
  });
  it('a click made while the reset is still on its way waits for no decision: the app may cancel it yet', async () => {
    const c = CONTROLS[2][1];
    render(<form id="f" onReset={(e) => { c.change(); e.preventDefault(); }}>{c.ui()}</form>); c.change();
    act(() => formOf().reset()); await tick();
    expect(c.shown()).toBe('7');
  });
  it('a click that says which pointer it is of is that one\'s: another finger\'s is taken', async () => {
    const c = CONTROLS[3][1];
    render(<form id="f">{c.ui()}</form>);
    const b = screen.getByRole('radio', { name: 'B' });
    fire('pointerdown', 150, b, 'touch'); formOf().reset(); await tick();
    const by = (id: number) => point('click', b, id);
    by(2); expect(c.shown()).toBe('B');
    formOf().reset(); await tick();
    fire('pointerup', 150, b, 'touch'); by(1); expect(c.shown()).toBe('A');
  });
  /* what begins after the reset, before the task it is acted on in: a press of its own, from the default */
  const FRESH: [string, Case, () => HTMLElement][] = [
    ...PRESSED.map(([n, , el, c]) => [n, c, el] as [string, Case, () => HTMLElement]), ['Slider', { ...CONTROLS[1][1], then: ['50', ['n=50']] }, () => screen.getByRole('slider')],
  ];
  it.each(FRESH.flatMap(([n, c, el]) => [['alone', 0], ['with another finger down since before', 7]].map(([w, held]) => [n, w, c, el, held] as [string, string, Case, () => HTMLElement, number])))('%s: a press begun after the reset, %s, is taken, from the default', async (_n, _w, c, el, held) => {
    const onChange = vi.fn();
    render(<form id="f">{c.ui({ name: 'n', onChange })}</form>); c.change();
    const at = el();
    if (held) point('pointerdown', at, held, 60);
    act(() => formOf().reset()); onChange.mockClear();
    for (const type of ['pointerdown', 'pointerup', 'click']) point(type, at, 1);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.then[0], 1]);
    await tick(); expect([c.shown(), sent()]).toEqual(c.then);
    if (held) { point('pointerup', at, held); point('click', at, held); expect([c.shown(), onChange.mock.calls.length]).toEqual([c.then[0], 1]); }
  });
  it.each(PRESSED)('%s: a reset made by the app as it hears of the press comes before it', async (_n, ui, el, c) => {
    render(<form id="f">{ui({ name: 'n' })}</form>); c.change();
    const first = () => formOf().reset();
    window.addEventListener('pointerdown', first, { capture: true, once: true });
    for (const type of ['pointerdown', 'pointerup', 'click']) point(type, el(), 1);
    await tick(); expect([c.shown(), sent()]).toEqual(c.then);
  });
  it.each([['the first', 1], ['the second', 2]])('of two resets, %s cancelled, the other is acted on before the press', async (_n, which) => {
    let n = 0; const c = CONTROLS[2][1];
    render(<form id="f" onReset={(e) => { if (++n === which) e.preventDefault(); }}>{c.ui()}</form>); c.change(); c.change();
    act(() => { formOf().reset(); formOf().reset(); }); c.change();
    expect(c.shown()).toBe('6'); await tick(); expect(c.shown()).toBe('6');
  });
  it.each(PRESSED)('%s: a key between the release and a late click of the dropped press leaves that refused; a click of no pointer is taken, and spends nothing', async (_n, ui, el, c) => {
    const onChange = vi.fn();
    render(<form id="f">{ui({ name: 'n', onChange })}</form>);
    const at = el();
    point('pointerdown', at, 1); formOf().reset(); await tick(); point('pointerup', at, 1);
    fireEvent.keyDown(at, { key: 'Shift' }); point('click', at, 1);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.start[0], 0]);
    /* Space pressed under the finger, before the reset, and let go after it */
    point('pointerdown', at, 1); fireEvent.keyDown(at, { key: ' ' }); formOf().reset(); await tick(); point('pointerup', at, 1);
    fireEvent.keyUp(at, { key: ' ' }); point('click', at, -1);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.then[0], 1]);
    point('click', at, 1);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.then[0], 1]);
  });
  it('the app hears the refused click too, its default prevented', async () => {
    const clicked = vi.fn();
    render(<form id="f" onClick={(e) => clicked(e.defaultPrevented)}><Switch aria-label="c" /></form>);
    const s = screen.getByRole('switch');
    point('pointerdown', s, 1); formOf().reset(); await tick(); point('pointerup', s, 1); point('click', s, 1); point('click', s, 1);
    expect(clicked.mock.calls).toEqual([[true], [false]]);
  });
  it('a reset the app cancelled changes nothing for the press after it; one cancelled after one that is not leaves that be', () => {
    let cancel = true; const c = CONTROLS[2][1], onChange = vi.fn();
    render(<><form id="f" onReset={(e) => { if (cancel) e.preventDefault(); }}>{c.ui()}<SegmentedControl aria-label="s" options={opts} onChange={onChange} /></form></>); c.change();
    act(() => formOf().reset()); c.change(); expect(c.shown()).toBe('7');
    fire('pointerdown', 50, screen.getByRole('radio', { name: 'A' })); fire('pointermove', 80); fire('pointermove', 250);
    act(() => { cancel = false; formOf().reset(); cancel = true; formOf().reset(); });
    fire('pointerup', 250); expect(onChange).not.toHaveBeenCalled();
  });
  it('Switch: after a drag a reset ended, a click with no press before it is a toggle', () => {
    vi.useFakeTimers();
    const c = CONTROLS[0][1];
    render(<form id="f">{c.ui()}</form>);
    const s = screen.getByRole('switch');
    fire('pointerdown', 10, s); fire('pointermove', 290); act(() => formOf().reset()); fire('pointerup', 290, document.body);
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.click(s, { detail: 1 }); expect(c.shown()).toBe('true');
  });
  it('Stepper: after a hold a reset ended, a click with no press before it is a step', () => {
    vi.useFakeTimers();
    const c = CONTROLS[2][1];
    render(<form id="f">{c.ui()}</form>);
    const plus = screen.getByRole('button', { name: 'Increase c' });
    fire('pointerdown', 150, plus); act(() => { vi.advanceTimersByTime(600); }); act(() => formOf().reset()); act(() => { vi.advanceTimersByTime(1); });
    fire('pointerup', 150, document.body); act(() => { vi.advanceTimersByTime(500); });
    fireEvent.click(plus, { detail: 1 }); expect(c.shown()).toBe('6');
  });
  it('Stepper: a click that says of no pointer is the dropped press\'s on its own button alone, once let go', async () => {
    const c = CONTROLS[2][1];
    render(<form id="f">{c.ui()}</form>);
    const plus = screen.getByRole('button', { name: 'Increase c' }), minus = screen.getByRole('button', { name: 'Decrease c' });
    point('pointerdown', plus, 1); formOf().reset(); await tick();
    fireEvent.click(plus, { detail: 1 }); expect(c.shown()).toBe('6');
    point('pointerup', plus, 1); fireEvent.click(minus, { detail: 1 }); expect(c.shown()).toBe('5');
    fireEvent.click(plus, { detail: 1 }); expect(c.shown()).toBe('5');
  });
  it.each([
    ['on another element, cancelled', 'x'], ['on its own button', 'Increase c'], ['none, the window loses the focus', ''],
  ] as const)('a menu under the mouse, %s: the press a reset came in still clicks nothing', async (_n, where) => {
    const c = CONTROLS[2][1], onChange = vi.fn();
    render(<form id="f">{c.ui({ onChange })}<button data-testid="x" type="button" onContextMenu={(e) => e.preventDefault()}>x</button></form>);
    const plus = screen.getByRole('button', { name: 'Increase c' }), at = where && screen.getByRole('button', { name: where });
    fire('pointerdown', 150, plus); if (at) fireEvent.contextMenu(at); else fireEvent.blur(window);
    formOf().reset(); await tick(); fire('pointerup', 150, plus); point('click', plus, 1);
    expect([c.shown(), onChange.mock.calls]).toEqual(['5', []]);
  });
  /* how many presses are listened for on the window (nothing else there hears a lost capture) */
  const listening = () => {
    const heard = new Set<unknown>(), { addEventListener: on, removeEventListener: off } = window;
    vi.spyOn(window, 'addEventListener').mockImplementation(function (this: Window, ...a: unknown[]) { if (a[0] === 'lostpointercapture') heard.add(a[1]); (on as (...a: unknown[]) => void).apply(this, a); });
    vi.spyOn(window, 'removeEventListener').mockImplementation(function (this: Window, ...a: unknown[]) { if (a[0] === 'lostpointercapture') heard.delete(a[1]); (off as (...a: unknown[]) => void).apply(this, a); });
    return () => heard.size;
  };
  it('a press is listened for until its release, or, that unheard, the next press of its pointer; and not once unmounted', () => {
    const now = listening();
    render(<><SegmentedControl aria-label="c" options={opts} /><p data-testid="x" /></>);
    const b = screen.getByRole('radio', { name: 'B' });
    fire('pointerdown', 150, b); expect(now()).toBe(1); point('pointerup', b, 2); expect(now()).toBe(1); fire('pointerup', 150, b); expect(now()).toBe(0);
    fire('pointerdown', 150, b); fire('pointerdown', 150, b); expect(now()).toBe(1); fire('pointerdown', 150, screen.getByTestId('x')); expect(now()).toBe(0);
    fire('pointerdown', 150, b); fire('pointercancel', 150, b); expect(now()).toBe(0);
    fire('pointerdown', 150, b); expect(now()).toBe(1); cleanup(); expect(now()).toBe(0);
  });
  it('presses whose release is never heard: a few are kept, the last of them, and the reset still drops those', async () => {
    const now = listening(), c = CONTROLS[3][1];
    render(<form id="f">{c.ui()}</form>);
    const b = screen.getByRole('radio', { name: 'B' });
    for (let id = 101; id <= 150; id++) point('pointerdown', b, id);
    expect(now()).toBe(10);
    formOf().reset(); await tick();
    point('pointerup', b, 150); point('click', b, 150);
    expect([c.shown(), now()]).toEqual([c.start[0], 9]);
    cleanup(); expect(now()).toBe(0);
  });
  it.each(FRESH)('%s: a reset waits for its task while another pointer moves, presses and lets go elsewhere; the one that holds it acts on it at once', async (_n, c, el) => {
    render(<form id="f">{c.ui()}</form>); c.change();
    const at = el();
    point('pointerdown', at, 1);
    const was = c.shown();
    act(() => formOf().reset());
    for (const type of ['pointermove', 'pointerdown', 'pointerup', 'pointercancel']) { point(type, document.body, 2); expect([type, c.shown()]).toEqual([type, was]); }
    point('pointermove', at, 1); expect(c.shown()).toBe(c.start[0]);
    await tick(); expect(c.shown()).toBe(c.start[0]);
  });
  it.each(PRESSED.flatMap(([n, ui, el, c]) => [['by its id', true], ['by none', false]].map(([w, says]) => [n, w, ui, el, c, says] as [string, string, typeof ui, typeof el, Case, boolean])))('%s: a finger a reset dropped, let go, and a second one pressed: the late click of the first, known %s, is refused, and the second\'s taken', async (_n, _w, ui, el, c, says) => {
    const onChange = vi.fn();
    render(<form id="f">{ui({ onChange })}</form>);
    const at = el(), click = (id: number) => (says ? point('click', at, id) : fire('click', 150, at));
    point('pointerdown', at, 1); formOf().reset(); await tick(); point('pointerup', at, 1);
    point('pointerdown', at, 2); click(1);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.start[0], 0]);
    point('pointerup', at, 2); click(2);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.then[0], 1]);
  });
  it.each(PRESSED)('%s: a finger a reset dropped, let go with no click: the next finger\'s, which does not say whose it is, is taken', async (_n, ui, el, c) => {
    render(<form id="f">{ui()}</form>);
    const at = el();
    point('pointerdown', at, 1); formOf().reset(); await tick(); point('pointerup', at, 1);
    point('pointerdown', at, 2); point('pointerup', at, 2); fire('click', 150, at);
    expect(c.shown()).toBe(c.then[0]);
  });
  it.each(PRESSED)('%s: a finger a reset dropped, a second pressed and let go with no click, then the first let go: its click, which does not say whose it is, is refused as the last let go', async (_n, ui, el, c) => {
    const onChange = vi.fn();
    render(<form id="f">{ui({ onChange })}</form>);
    const at = el();
    point('pointerdown', at, 1); formOf().reset(); await tick();
    point('pointerdown', at, 2); point('pointerup', at, 2); await tick(); point('pointerup', at, 1); fire('click', 150, at);
    expect([c.shown(), onChange.mock.calls.length]).toEqual([c.start[0], 0]);
  });
  it('too many presses: those let go make room before one still held, whose click a reset still refuses', async () => {
    const now = listening(), c = CONTROLS[2][1];
    render(<form id="f">{c.ui()}</form>);
    const plus = screen.getByRole('button', { name: 'Increase c' });
    point('pointerdown', plus, 1); formOf().reset(); await tick();
    for (let id = 101; id <= 120; id++) { point('pointerdown', plus, id); point('pointerup', plus, id); }
    expect([c.shown(), now()]).toEqual(['5', 1]);
    point('pointerup', plus, 1); point('click', plus, 1);
    expect([c.shown(), now()]).toEqual(['5', 0]);
  });
  it('in a frame, a later press of the same pointer is its own, whenever the one before was let go', async () => {
    const frame = document.body.appendChild(document.createElement('iframe')), host = frame.contentDocument!.body;
    render(createPortal(<form><Stepper label="c" defaultValue={5} /></form>, host));
    const plus = host.querySelectorAll('button')[1], shown = () => host.querySelector('.sg-stepper__value > :last-child')!.textContent, form = host.querySelector('form')!;
    const own = (type: string) => act(() => { plus.dispatchEvent(Object.assign(new (frame.contentWindow as unknown as typeof globalThis).MouseEvent(type, { bubbles: true, cancelable: true }), { pointerId: 1, pointerType: 'touch' })); });
    own('pointerdown'); own('pointerup'); own('click'); expect(shown()).toBe('6');
    own('pointerdown'); own('pointerup'); own('pointerdown'); form.reset();
    await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    own('pointerup'); own('click'); expect(shown()).toBe('5');
  });
  it('in a closed shadow root, a press after the reset is taken and one before it is not', async () => {
    const root = document.body.appendChild(document.createElement('div')).attachShadow({ mode: 'closed' }), host = root.appendChild(document.createElement('div'));
    render(<form><Stepper label="c" defaultValue={5} /></form>, { container: host });
    const plus = host.querySelectorAll('button')[1], shown = () => host.querySelector('.sg-stepper__value > :last-child')!.textContent, reset = () => act(() => host.querySelector('form')!.reset());
    const at = (type: string) => act(() => { plus.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, composed: true, cancelable: true, detail: 1 }), { pointerId: 1, pointerType: 'touch' })); });
    at('pointerdown'); reset(); at('pointerup'); at('click'); expect(shown()).toBe('5');
    reset(); at('pointerdown'); at('pointerup'); at('click'); expect(shown()).toBe('6');
    await tick(); expect(shown()).toBe('6');
  });
  it('acts on its own form\'s reset alone, and early on none of the form\'s other fields', async () => {
    const seen = (l: string) => screen.getByRole('group', { name: l }).querySelector('.sg-stepper__value > :last-child')!.textContent, up = (l: string) => fireEvent.click(screen.getByRole('button', { name: `Increase ${l}` }));
    render(<><form id="f"><Stepper label="a" /><Stepper label="b" /><ChipGroup aria-label="d" name="n" options={opts} defaultValue="a" /></form><form><Stepper label="z" /></form></>);
    up('a'); up('b'); up('z'); fireEvent.click(screen.getByRole('radio', { name: 'B' }));
    act(() => formOf().reset());
    up('z'); expect([seen('a'), seen('b'), seen('z'), sent()]).toEqual(['1', '1', '2', ['n=b']]);
    up('a'); expect([seen('a'), seen('b'), sent()]).toEqual(['1', '1', ['n=b']]);
    await tick(); expect([seen('a'), seen('b'), seen('z'), sent()]).toEqual(['1', '0', '2', ['n=a']]);
  });
  it('SegmentedControl: a key right after the reset that ended a drag chooses', async () => {
    const onChange = vi.fn();
    render(<form id="f"><SegmentedControl aria-label="c" options={opts} onChange={onChange} /></form>);
    const a = screen.getByRole('radio', { name: 'A' }), c = screen.getByRole('radio', { name: 'C' });
    fire('pointerdown', 50, a); fire('pointermove', 80); fire('pointermove', 150);
    act(() => formOf().reset());
    fireEvent.keyDown(c, { key: 'Enter' }); point('click', c, -1);
    expect(onChange.mock.calls).toEqual([['c']]);
    fire('pointerup', 150); point('click', a, 1); await tick();
    expect(CONTROLS[3][1].shown()).toBe('C');
  });
  it.each([['the highest', { max: 6 }, 'Increase c', '6'], ['the lowest', { min: 4 }, 'Decrease c', '4']] as const)('Stepper: a press right after the reset that took it from %s number is a step', async (_n, limit, name, to) => {
    const c = CONTROLS[2][1], onChange = vi.fn();
    render(<form id="f">{c.ui({ ...limit, onChange })}</form>);
    const b = screen.getByRole('button', { name }), press = () => { for (const type of ['pointerdown', 'pointerup', 'click']) point(type, b, 1); };
    press(); expect(b.getAttribute('aria-disabled')).toBe('true');
    act(() => formOf().reset()); onChange.mockClear();
    press(); expect([c.shown(), onChange.mock.calls]).toEqual([to, [[Number(to)]]]);
    await tick(); expect(c.shown()).toBe(to);
    press(); expect(onChange).toHaveBeenCalledTimes(1);
    /* a key's */
    act(() => formOf().reset()); fireEvent.keyDown(b, { key: 'Enter' }); point('click', b, -1);
    expect(onChange).toHaveBeenCalledTimes(2);
    /* begun at the limit, it is refused to its end */
    point('pointerdown', b, 1); act(() => formOf().reset()); point('pointerup', b, 1); point('click', b, 1);
    expect([c.shown(), onChange.mock.calls.length]).toEqual(['5', 2]);
  });
  it.each([['onto another segment', 50, 150, 300], ['back onto its own', 50, 60, 300], ['of the strip', 150, 80, 500]])('SegmentedControl: a drag %s let go after the reset: a key right after it chooses', async (_n, from, to, wide) => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(wide);
    const frames = vi.spyOn(window, 'requestAnimationFrame'), onChange = vi.fn();
    render(<form id="f"><SegmentedControl aria-label="c" options={opts} onChange={onChange} /></form>);
    const c = screen.getByRole('radio', { name: 'C' });
    fire('pointerdown', from, screen.getByRole('radio', { name: wide > 300 ? 'B' : 'A' })); fire('pointermove', (from + to) / 2); fire('pointermove', to + 20); fire('pointermove', to);
    act(() => formOf().reset()); frames.mockClear();
    fire('pointerup', to);
    if (wide > 300) expect(frames).not.toHaveBeenCalled();   /* the strip coasts no further */
    fireEvent.keyDown(c, { key: 'Enter' }); point('click', c, -1);
    expect(onChange.mock.calls).toEqual([['c']]);
    await tick(); expect(CONTROLS[3][1].shown()).toBe('C');
  });
  /* the app resets the form from what it is told of within the control's own handler */
  it('Switch: a reset made in its onClick, and a second it cancels: the click changes nothing', async () => {
    const onChange = vi.fn(); let once = true;
    render(<form id="f" onReset={(e) => { if (!once) e.preventDefault(); }}><Switch aria-label="c" onChange={onChange} onClick={() => { if (!once) return; formOf().reset(); once = false; formOf().reset(); }} /></form>);
    fireEvent.click(screen.getByRole('switch')); expect(onChange).not.toHaveBeenCalled();
    await tick(); fireEvent.click(screen.getByRole('switch')); expect(onChange.mock.calls).toEqual([[true]]);
  });
  it.each([['a mouse', 'mouse', []], ['a finger that drags', 'touch', [260]], ['a finger\'s tap', 'touch', []]] as [string, string, number[]][])('Slider: a reset made in its onFocus, by %s: no value, and the next press is one like any other', async (_n, by, moves) => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    render(<form id="f"><Slider aria-label="c" defaultValue={5} onChange={onChange} onChangeEnd={onChangeEnd} onFocus={() => { formOf().reset(); }} /></form>);
    const s = screen.getByRole('slider'), press = () => { fire('pointerdown', 150, s, by); for (const x of moves) fire('pointermove', x, s, by); fire('pointerup', moves[0] ?? 150, s, by); };
    press();
    expect([onChange.mock.calls, onChangeEnd.mock.calls, s.classList.contains('is-active')]).toEqual([[], [], false]);
    await tick(); expect(CONTROLS[1][1].shown()).toBe('5');
    press(); expect([onChange.mock.calls.length, onChangeEnd.mock.calls.length]).toEqual([1, 1]);
  });
  it('Slider: a reset made in its onChange: no onChangeEnd, by a tap or by a key', async () => {
    const onChangeEnd = vi.fn(), onChange = vi.fn(() => formOf().reset());
    render(<form id="f"><Slider aria-label="c" defaultValue={5} onChange={onChange} onChangeEnd={onChangeEnd} /></form>);
    const s = screen.getByRole('slider');
    fire('pointerdown', 150, s, 'touch'); fire('pointerup', 150, s, 'touch'); await tick();
    fireEvent.keyDown(s, { key: 'ArrowRight' }); await tick();
    fire('pointerdown', 150, s); fire('pointerup', 150, s); await tick();
    expect([CONTROLS[1][1].shown(), onChange.mock.calls.length, onChangeEnd.mock.calls]).toEqual(['5', 3, []]);
  });
  it.each([['Slider', 1], ['SegmentedControl', 3]] as const)('%s: a reset made in its onKeyDown: the key changes nothing', async (_n, i) => {
    const onChange = vi.fn(), c = CONTROLS[i][1];
    render(<form id="f">{c.ui({ onChange, onKeyDown: () => formOf().reset() })}</form>);
    fireEvent.keyDown(i === 1 ? screen.getByRole('slider') : screen.getByRole('radio', { name: 'A' }), { key: 'ArrowRight' });
    await tick(); expect([c.shown(), onChange.mock.calls]).toEqual([c.start[0], []]);
  });
  it('Slider: its pointer taken by the browser right after the reset: no onChangeEnd', () => {
    const onChangeEnd = vi.fn();
    render(<form id="f"><Slider aria-label="c" defaultValue={5} onChangeEnd={onChangeEnd} /></form>);
    fire('pointerdown', 150, screen.getByRole('slider')); act(() => formOf().reset()); fire('lostpointercapture', 150);
    expect(onChangeEnd).not.toHaveBeenCalled();
  });
  it('SegmentedControl: a pan of its strip ends at the reset, and goes no further', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(500);
    render(<form id="f"><SegmentedControl aria-label="c" options={opts} /></form>);
    const group = screen.getByRole('radiogroup'), b = screen.getByRole('radio', { name: 'B' });
    fire('pointerdown', 150, b); fire('pointermove', 120);
    const at = group.scrollLeft;
    expect([group.hasAttribute('data-sg-panning'), at]).toEqual([true, 30]);
    formOf().reset(); await tick();
    fire('pointermove', 60);
    expect([group.hasAttribute('data-sg-panning'), group.scrollLeft]).toEqual([false, at]);
  });
  it('SegmentedControl: disabled in the middle of a drag, or under a disabled fieldset with a key, it keeps its choice', () => {
    const onChange = vi.fn(), at = (disabled: boolean) => <fieldset data-testid="fs"><SegmentedControl aria-label="c" options={opts} onChange={onChange} disabled={disabled} /></fieldset>;
    const { rerender } = render(at(false)), first = screen.getByRole('radio', { name: 'A' });
    fire('pointerdown', 50, first); fire('pointermove', 80); fire('pointermove', 250);
    rerender(at(true));
    expect(document.querySelector('[data-sg-dragging]')).toBeNull();
    rerender(at(false));
    fire('pointerup', 250);
    fs().disabled = true;
    fireEvent.keyDown(first, { key: 'ArrowRight' });
    expect([CONTROLS[3][1].shown(), onChange.mock.calls]).toEqual(['A', []]);
  });
  it('Slider: a finger resting on it when the form is reset is no tap', async () => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    render(<form id="f"><Slider aria-label="c" defaultValue={5} onChange={onChange} onChangeEnd={onChangeEnd} /></form>);
    fire('pointerdown', 150, screen.getByRole('slider'), 'touch');
    formOf().reset(); await tick();
    fire('pointerup', 150, on, 'touch');
    expect([CONTROLS[1][1].shown(), onChange.mock.calls, onChangeEnd.mock.calls]).toEqual(['5', [], []]);
  });
});

describe('a Stepper held as its form is reset', () => {
  const plus = () => screen.getByRole('button', { name: 'Increase c' }), shown = CONTROLS[2][1].shown;
  const live = () => document.querySelector('.sg-stepper__value')!.getAttribute('aria-live');
  it('stops at its default, and neither the repeat nor the release goes on from there', async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<form id="f"><Stepper label="c" defaultValue={5} onChange={onChange} /></form>);
    fireEvent.pointerDown(plus());
    act(() => { vi.advanceTimersByTime(400 + 80 * 3); });
    expect([shown(), live()]).toEqual(['8', 'off']);
    onChange.mockClear();
    formOf().reset();
    act(() => { vi.advanceTimersByTime(1); });
    expect([shown(), live()]).toEqual(['5', 'polite']);
    const now = document.querySelector('.sg-stepper__value > :last-child');
    /* the number is put in again once the region is live, so that it is said */
    await act(async () => { await vi.advanceTimersByTimeAsync(10); });
    expect(document.querySelector('.sg-stepper__value > :last-child')).not.toBe(now);
    act(() => { vi.advanceTimersByTime(2000); });
    fireEvent.pointerUp(plus()); fireEvent.click(plus(), { detail: 1 });
    expect([shown(), onChange.mock.calls]).toEqual(['5', []]);
    fireEvent.pointerDown(plus()); fireEvent.pointerUp(plus()); fireEvent.click(plus(), { detail: 1 });
    expect(shown()).toBe('6');
  });
  it('a repeat due between the reset and what it does is none', () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<form id="f"><Stepper label="c" value={5} onChange={onChange} /></form>);
    setTimeout(() => { onChange.mockClear(); formOf().reset(); }, 400 + 80 * 2);
    fireEvent.pointerDown(plus());
    act(() => { vi.advanceTimersByTime(400 + 80 * 2 - 1); });
    expect(onChange).toHaveBeenCalledTimes(1);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onChange).not.toHaveBeenCalled();
  });
  it('before it repeats: it never does', () => {
    vi.useFakeTimers();
    render(<form id="f"><Stepper label="c" defaultValue={5} /></form>);
    fireEvent.pointerDown(plus());
    formOf().reset();
    act(() => { vi.advanceTimersByTime(3000); });
    fireEvent.pointerUp(plus()); fireEvent.click(plus(), { detail: 1 });
    expect(shown()).toBe('5');
  });
});

it('a ChipGroup, whose reset is its render\'s own, goes back to the default committed last', async () => {
  const at = (d: string) => <form id="f"><ChipGroup aria-label="c" name="n" options={opts} defaultValue={d} /></form>;
  const { rerender } = render(at('a')); rerender(at('b'));
  formOf().reset(); await tick();
  expect(sent()).toEqual(['n=b']);
});
