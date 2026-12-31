/* A Switch with words beside it (#811, `label` and `description`): what names and describes it, one toggle for a click
   anywhere on the words, the drag and the reset with them, and the button made anew as the words come and go */
// components: Switch
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRef } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Switch } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const sw = () => screen.getByRole('switch');
const on = () => sw().getAttribute('aria-checked') === 'true';
const field = () => document.querySelector<HTMLLabelElement>('label.sg-switch-field');
const tick = () => act(async () => { await new Promise((r) => setTimeout(r, 5)); });
const fire = (type: string, x: number, at: EventTarget = window, id: number | null = 1, detail = type === 'click' ? 1 : 0) => {
  let went = true;
  act(() => { went = at.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10, detail }), { pointerType: 'mouse' }, id !== null && { pointerId: id })); });
  return went;
};
const laidOut = () => {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(50);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(26);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 50, bottom: 30, width: 50, height: 30, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
};

describe('the words of a Switch', () => {
  it('the label alone names it, the description describes it', () => {
    render(<Switch label="Alerts" description="On Mondays" />);
    expect(screen.getByRole('switch', { name: 'Alerts', description: 'On Mondays' })).toBe(sw());
  });
  it('the app\'s aria-labelledby comes first, then its aria-label, then the label; a blank one is none', () => {
    const { rerender } = render(<Switch label="B" description="d" aria-label="Call (B)" />);
    expect(screen.getByRole('switch', { name: 'Call (B)', description: 'd' })).toBeTruthy();
    rerender(<><span id="own">Own B</span><Switch label="B" description="d" aria-label="Call (B)" aria-labelledby="own" /></>);
    expect(screen.getByRole('switch', { name: 'Own B' })).toBeTruthy();
    rerender(<Switch label="B" description="d" aria-label=" " aria-labelledby="" />);
    expect(screen.getByRole('switch', { name: 'B' }).hasAttribute('aria-label')).toBe(false);
  });
  it('the app\'s aria-describedby comes before the description', () => {
    render(<><span id="more">more</span><Switch label="B" description="d" aria-describedby="more" /></>);
    expect(screen.getByRole('switch', { name: 'B', description: 'more d' })).toBeTruthy();
  });
  it('a 0 is a word, and what React draws as nothing is none: then the switch stands alone', () => {
    const { rerender, container } = render(<Switch label={0} description={0} />);
    expect(screen.getByRole('switch', { name: '0', description: '0' })).toBeTruthy();
    rerender(<Switch aria-label="B" label={false} description="" fieldClassName="mine" />);
    expect([container.children.length, container.firstElementChild]).toEqual([1, sw()]);
    expect(sw().hasAttribute('aria-describedby')).toBe(false);
  });
  it('words of spaces only are none, as the name takes them: no <label>, no gap', () => {
    const { rerender, container } = render(<Switch aria-label="B" label=" " description={'\n '} />);
    expect([container.children.length, container.firstElementChild, sw().hasAttribute('aria-describedby')]).toEqual([1, sw(), false]);
    rerender(<Switch label="B" description=" " />);
    expect([field()!.querySelectorAll('.sg-switch-field__text > *').length, sw().hasAttribute('aria-describedby')]).toEqual([1, false]);
  });
  it('a description with no name is said in development', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Switch description="d" />);
    expect(String(warn.mock.calls[0]?.[0])).toContain('Switch: it has a `description` and no name of its own');
    /* one an app's own <label> names is not without a name */
    cleanup(); warn.mockClear();
    render(<><label htmlFor="s">B</label><Switch id="s" description="d" /></>);
    expect(warn).not.toHaveBeenCalled();
  });
  it('className, style, id, the ref and the rest are the button\'s, fieldClassName the label\'s', () => {
    const ref = createRef<HTMLButtonElement>();
    render(<Switch ref={ref} id="mine" className="app" style={{ width: 70 }} data-x="1" fieldClassName="wrap" label="B" />);
    expect(ref.current).toBe(sw());
    expect([sw().id, sw().classList.contains('app'), sw().style.width, sw().dataset.x]).toEqual(['mine', true, '70px', '1']);
    expect([field()!.classList.contains('wrap'), field()!.classList.contains('app'), field()!.style.length]).toEqual([true, false, 0]);
  });
  it('the <label> is for the button by its id too, the app\'s or its own; alone, a switch gets no id', () => {
    const { rerender } = render(<Switch label="B" disabled />);
    expect([field()!.htmlFor, field()!.htmlFor !== '', field()!.control]).toEqual([sw().id, true, sw()]);
    rerender(<Switch label="B" id="mine" />);
    expect([field()!.htmlFor, sw().id]).toEqual(['mine', 'mine']);
    rerender(<Switch label="B" id="" />);
    expect([field()!.htmlFor === sw().id, sw().id !== '', field()!.control]).toEqual([true, true, sw()]);
    rerender(<Switch aria-label="B" />);
    expect(sw().hasAttribute('id')).toBe(false);
  });
  it('hydrates what the server wrote without a word: the name, the description, the <label> and the form\'s value', async () => {
    const at = <form id="f"><Switch label="B" description="d" name="n" defaultChecked /></form>, host = document.body.appendChild(document.createElement('div')), errors = vi.fn();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});   /* React 18 says of each layout effect that this server has a DOM */
    host.innerHTML = renderToString(at); quiet.mockRestore();
    const facts = () => [screen.getByRole('switch', { name: 'B', description: 'd' }) === sw(), field()!.control === sw(), new FormData(document.querySelector('form')!).get('n')];
    expect(facts()).toEqual([true, true, 'on']);
    const said = vi.spyOn(console, 'error'), was = sw();
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(host, at, { onRecoverableError: errors }); });
    expect([errors.mock.calls, said.mock.calls, sw() === was, facts()]).toEqual([[], [], true, [true, true, 'on']]);
    fireEvent.click(screen.getByText('d'));
    expect([on(), new FormData(document.querySelector('form')!).get('n')]).toEqual([false, null]);
    act(() => root.unmount()); host.remove();
  });
});

describe('a click on the words', () => {
  it.each([['the label', () => screen.getByText('B')], ['the description', () => screen.getByText('d')], ['the space around them', () => field()!], ['the switch', sw]])('%s: toggles once', (_, at) => {
    const onChange = vi.fn(), onClick = vi.fn();
    render(<Switch label="B" description="d" onChange={onChange} onClick={onClick} />);
    fireEvent.click(at());
    expect([on(), onChange.mock.calls, onClick.mock.calls.length]).toEqual([true, [[true]], 1]);
  });
  it('does nothing while it is disabled, by itself or by a fieldset', () => {
    const onChange = vi.fn();
    const { rerender } = render(<Switch label="B" onChange={onChange} disabled />);
    fireEvent.click(screen.getByText('B'));
    rerender(<fieldset disabled><Switch label="B" onChange={onChange} /></fieldset>);
    fireEvent.click(screen.getByText('B'));
    expect(onChange).not.toHaveBeenCalled();
  });
  it('that ends a drag let go over them is the drag\'s; the next one toggles', () => {
    laidOut();
    const onChange = vi.fn();
    render(<Switch label="B" onChange={onChange} />);
    fire('pointerdown', 5, sw()); fire('pointermove', 20); fire('pointermove', 48); fire('pointerup', 48, screen.getByText('B'));
    expect([on(), onChange.mock.calls]).toEqual([true, [[true]]]);
    fire('click', 60, screen.getByText('B'));
    expect([on(), onChange.mock.calls.length]).toEqual([true, 1]);
    fire('pointerdown', 60, screen.getByText('B')); fire('pointerup', 60, screen.getByText('B')); fire('click', 60, screen.getByText('B'));
    expect([on(), onChange.mock.calls.length]).toEqual([false, 2]);
  });
  it('after a drag that ended in no click (a finger\'s) toggles', () => {
    laidOut();
    render(<Switch label="B" />);
    fire('pointerdown', 5, sw()); fire('pointermove', 20); fire('pointermove', 48); fire('pointerup', 48);
    expect(on()).toBe(true);
    fire('pointerdown', 60, screen.getByText('B'), 2); fire('pointerup', 60, screen.getByText('B'), 2); fire('click', 60, screen.getByText('B'), 2);
    expect(on()).toBe(false);
  });
  it.each([['of its pointer', 1], ['that says of no pointer', null]])('of a press a reset came in is refused, %s; the next one toggles', async (_, id) => {
    render(<form><Switch label="B" /></form>);
    const word = screen.getByText('B');
    fire('pointerdown', 60, word);
    document.querySelector('form')!.reset(); await tick();
    fire('pointerup', 60, word);
    expect([fire('click', 60, word, id), on()]).toEqual([false, false]);
    fire('pointerdown', 60, word); fire('pointerup', 60, word); fire('click', 60, word, id);
    expect(on()).toBe(true);
  });
});

it('named by a <label for> of the app\'s: with the description, as the browser reads every label; an aria-labelledby at that label is the name alone (#853)', () => {
  const { rerender } = render(<><label htmlFor="s" id="app">앱의 이름</label><Switch id="s" description="설명" /></>);
  expect(screen.getByRole('switch', { name: '앱의 이름 설명', description: '설명' })).toBe(sw());
  rerender(<><label htmlFor="s" id="app">앱의 이름</label><Switch id="s" description="설명" aria-labelledby="app" /></>);
  expect(screen.getByRole('switch', { name: '앱의 이름', description: '설명' })).toBe(sw());
});

describe('a reset in the middle of the click on the words', () => {
  /* the browser clicks the switch once the click on the words has been all the way up: an app\'s handler comes between */
  const at = (reset: () => void, onChange: () => void, p = {}) => <div onClick={(e) => { if ((e.target as Element).tagName === 'SPAN') reset(); }}><form><Switch label="B" defaultChecked onChange={onChange} {...p} /></form></div>;
  const reset = () => document.querySelector('form')!.reset();
  it('the switch stays at its default, and the next click toggles', async () => {
    const onChange = vi.fn();
    let once = true;
    render(at(() => { if (once) { once = false; reset(); } }, onChange));
    const word = screen.getByText('B');
    fire('pointerdown', 60, word); fire('pointerup', 60, word); fire('click', 60, word);
    expect([on(), onChange.mock.calls]).toEqual([true, []]);
    await tick();
    expect(on()).toBe(true);
    fire('pointerdown', 60, word); fire('pointerup', 60, word); fire('click', 60, word);
    expect([on(), onChange.mock.calls]).toEqual([false, [[false]]]);
  });
  it('a finger a reset dropped on the words, let go with no click: another\'s tap on the words soon after toggles, by the click passed on', async () => {
    const onChange = vi.fn();
    render(<form><Switch label="B" onChange={onChange} /></form>);
    const word = screen.getByText('B');
    fire('pointerdown', 60, word, 1); reset(); await tick(); fire('pointerup', 60, word, 1);
    fire('pointerdown', 60, word, 2); fire('pointerup', 60, word, 2); fire('click', 60, word, null);
    expect([on(), onChange.mock.calls]).toEqual([true, [[true]]]);
  });
  it('pressed on the switch, a reset, and let go over the words: the click there, which does not say whose it is, and the one passed on toggle nothing', async () => {
    const onChange = vi.fn();
    render(<form><Switch label="B" onChange={onChange} /></form>);
    const word = screen.getByText('B');
    fire('pointerdown', 20, sw(), 1); reset(); await tick(); fire('pointerup', 60, word, 1); fire('click', 60, field()!, null);
    expect([on(), onChange.mock.calls]).toEqual([false, []]);
    fire('pointerdown', 60, word, 2); fire('pointerup', 60, word, 2); fire('click', 60, word, null);
    expect([on(), onChange.mock.calls]).toEqual([true, [[true]]]);
  });
  it('a click of a script\'s after a reset is one like any other, on the switch or its words', async () => {
    const onChange = vi.fn();
    render(at(() => {}, onChange));
    act(() => { reset(); sw().click(); });
    expect(onChange.mock.calls).toEqual([[false]]);
    act(() => { reset(); field()!.click(); });
    expect(onChange.mock.calls).toEqual([[false], [false]]);
    await tick();
    expect(on()).toBe(false);
  });
});

describe('a click of the app\'s own, from the handler of the click on the words', () => {
  /* the clicks the switch got, in order, and whether each was refused; what it told the app; where it stands after */
  const run = async (handler: (e: { preventDefault: () => void }, form: HTMLFormElement) => void) => {
    const got: boolean[] = [], onChange = vi.fn();
    let once = true;
    render(<div onClick={(e) => { if (once && (e.target as Element).tagName === 'SPAN') { once = false; handler(e, document.querySelector('form')!); } }}><form><Switch label="B" defaultChecked onChange={onChange} /></form></div>);
    const hear = (e: Event) => { if (e.target === sw()) got.push(e.defaultPrevented); };
    window.addEventListener('click', hear);
    const word = screen.getByText('B');
    fire('pointerdown', 60, word); fire('pointerup', 60, word); fire('click', 60, word);
    window.removeEventListener('click', hear);
    const now = on(); await tick();
    return { got, told: onChange.mock.calls.map(([v]) => v), now, then: on() };
  };
  it('after a reset it acts, from the default; the browser\'s, of the click the reset came in, does not', async () => {
    expect(await run((_, f) => { f.reset(); sw().click(); })).toEqual({ got: [false, true], told: [false], now: false, then: false });
  });
  it('the click on the words cancelled, there is none of the browser\'s to refuse', async () => {
    expect(await run((e, f) => { e.preventDefault(); f.reset(); sw().click(); })).toEqual({ got: [false], told: [false], now: false, then: false });
  });
  it('cancelled, and the app\'s click in a microtask: it acts', async () => {
    const seen = await run((e, f) => { e.preventDefault(); f.reset(); queueMicrotask(() => sw().click()); });
    expect([seen.told, seen.then]).toEqual([[false], false]);
  });
  it('a click on the words from there is followed by its own, which acts; the first one\'s is still refused', async () => {
    expect(await run((_, f) => { f.reset(); field()!.click(); })).toEqual({ got: [false, true], told: [false], now: false, then: false });
  });
  it('during the reset\'s own event the reset has not happened, and may be cancelled: the click acts, and the reset undoes it', async () => {
    expect(await run((_, f) => { f.addEventListener('reset', () => sw().click(), { once: true }); f.reset(); })).toEqual({ got: [false, true], told: [false], now: true, then: true });
  });
  /* a link in the words, or what is in it, is clicked for itself: the browser passes no click on from there */
  const linked = <>B <a href="#x"><i>more</i></a></>;
  const more = () => screen.getByText('more');
  it('from there the app clicks a link in the words: the browser\'s click of the words is still refused', async () => {
    const onChange = vi.fn();
    let once = true;
    render(<div onClick={() => { if (once) { once = false; document.querySelector('form')!.reset(); more().click(); } }}><form><Switch label={linked} defaultChecked onChange={onChange} /></form></div>);
    fire('click', 60, field()!.querySelector('.sg-switch-field__text')!);
    expect([on(), onChange.mock.calls]).toEqual([true, []]);
    await tick(); expect(on()).toBe(true);
  });
  it('a click on a link in the words, a reset, then the app\'s click on the switch: it acts', () => {
    const onChange = vi.fn();
    render(<form><Switch label={linked} defaultChecked onChange={onChange} /></form>);
    act(() => { more().click(); document.querySelector('form')!.reset(); sw().click(); });
    expect(onChange.mock.calls).toEqual([[false]]);
  });
  it.each(['pointerdown', 'keydown'])('a %s begins something new, which a reset before it does not reach', (type) => {
    const onChange = vi.fn(), at = (off: boolean) => <form><Switch label="B" disabled={off} defaultChecked onChange={onChange} /></form>;
    const { rerender } = render(at(true));
    /* a click on the words of a disabled switch is not passed on */
    fire('click', 60, screen.getByText('B'));
    act(() => { document.querySelector('form')!.reset(); });
    rerender(at(false));
    act(() => { sw().dispatchEvent(new Event(type, { bubbles: true, cancelable: true })); });
    act(() => sw().click());
    expect(onChange.mock.calls).toEqual([[false]]);
  });
  it('taken down in the middle, it leaves no timer', () => {
    vi.useFakeTimers();
    try {
      const { unmount } = render(<Switch label="B" disabled />), before = vi.getTimerCount();
      fire('click', 60, screen.getByText('B'));
      expect(vi.getTimerCount()).toBeGreaterThan(before);
      unmount();
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });
});

describe('words that come and go', () => {
  it.each([['come', undefined, 'B'], ['go', 'B', undefined]])('as they %s, the state, the focus and the ref are kept', (_, before, after) => {
    const ref = createRef<HTMLButtonElement>();
    const at = (label?: string) => <Switch ref={ref} aria-label="B" label={label} />;
    const { rerender } = render(at(before));
    fireEvent.click(sw()); act(() => sw().focus());
    rerender(at(after));
    expect([on(), document.activeElement, ref.current, !!field()]).toEqual([true, sw(), sw(), !!after]);
    /* the new thumb is drawn where the state says, not left without its edges */
    expect(sw().querySelector<HTMLElement>('.sg-switch__thumb')!.style.getPropertyValue('--sg-sw-r')).not.toBe('');
  });
  it('take the focus from nothing else, nor when the words only change', () => {
    const at = (label?: string) => <><input aria-label="i" /><Switch aria-label="B" label={label} /></>;
    const { rerender } = render(at());
    act(() => screen.getByRole('textbox').focus());
    rerender(at('B'));
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
    const was = sw(); rerender(at('C'));
    expect(sw()).toBe(was);
  });
  it.each([['come', undefined, 'B'], ['go', 'B', undefined]])('as they %s, the drag works on the new button, and a reset is heard by it', async (_, before, after) => {
    laidOut();
    const onChange = vi.fn(), at = (label?: string) => <form><Switch aria-label="B" label={label} onChange={onChange} /></form>;
    const { rerender } = render(at(before)); rerender(at(after));
    fire('pointerdown', 5, sw()); fire('pointermove', 20); fire('pointermove', 48);
    expect([sw().classList.contains('is-dragging'), sw().dataset.drag]).toEqual([true, 'on']);
    fire('pointerup', 48);
    expect(onChange.mock.calls).toEqual([[true]]);
    fire('pointerdown', 40, sw()); document.querySelector('form')!.reset(); await tick(); fire('pointerup', 40, sw());
    expect([fire('click', 40, sw()), on(), onChange.mock.calls.length]).toEqual([false, false, 1]);
  });
  it('in the middle of a drag end it, choosing nothing and leaving no pressed look', () => {
    laidOut();
    const onChange = vi.fn(), at = (label?: string) => <Switch aria-label="B" label={label} onChange={onChange} />;
    const { rerender } = render(at());
    fire('pointerdown', 5, sw()); fire('pointermove', 20); fire('pointermove', 48);
    rerender(at('B'));
    fire('pointerup', 48);
    expect([onChange.mock.calls.length, sw().className, sw().dataset.drag]).toEqual([0, 'sg-switch', undefined]);
    fireEvent.click(screen.getByText('B'));
    expect(on()).toBe(true);
  });
});
