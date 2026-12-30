/* A Slider under a disabled fieldset (#853): it is a div, which the browser does not disable, so it says so itself, as
   the fieldset is now; and one disabled as the slider takes the focus lets the press set nothing */
// components: Slider
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memo } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Slider } from '../src';

afterEach(() => { cleanup(); document.body.replaceChildren(); vi.restoreAllMocks(); });
const slider = () => screen.getByRole('slider');
const look = () => [slider().getAttribute('aria-disabled'), slider().tabIndex];
const OFF = ['true', -1], ON = [null, 0];
const fs = (id = 'fs') => screen.getByTestId(id) as HTMLFieldSetElement;
const set = (f: () => void) => act(async () => { f(); });

describe('a Slider under a disabled fieldset', () => {
  it('says it is disabled and is no tab stop; in the first legend it is neither', () => {
    render(<fieldset disabled><Slider aria-label="s" /></fieldset>);
    expect(look()).toEqual(OFF);
    cleanup();
    render(<fieldset disabled><legend><Slider aria-label="s" /></legend></fieldset>);
    expect(look()).toEqual(ON);
  });
  it('follows the fieldset, whoever changes it, near or further out, though it is not rendered again', async () => {
    const Still = memo(function Still() { return <Slider aria-label="s" />; });
    const at = (disabled: boolean) => <fieldset data-testid="out"><fieldset data-testid="fs" disabled={disabled}><Still /></fieldset></fieldset>;
    const { rerender } = render(at(false));
    expect(look()).toEqual(ON);
    await set(() => rerender(at(true))); expect(look()).toEqual(OFF);
    await set(() => rerender(at(false))); expect(look()).toEqual(ON);
    await set(() => { fs('out').disabled = true; }); expect(look()).toEqual(OFF);
    await set(() => { fs('out').disabled = false; }); expect(look()).toEqual(ON);
  });
  it('follows which legend is the first', async () => {
    render(<fieldset disabled data-testid="fs"><legend><Slider aria-label="s" /></legend></fieldset>);
    const other = document.createElement('legend');
    await set(() => fs().prepend(other)); expect(look()).toEqual(OFF);
    await set(() => other.remove()); expect(look()).toEqual(ON);
  });
  it('its own `disabled` stays when the fieldset is enabled', async () => {
    render(<fieldset disabled data-testid="fs"><Slider aria-label="s" disabled /></fieldset>);
    await set(() => { fs().disabled = false; });
    expect(look()).toEqual(OFF);
  });
  it('its own `disabled` cleared, it is as the fieldset is, though that did not change', () => {
    const at = (disabled: boolean, own: boolean) => <fieldset disabled={disabled}><Slider aria-label="s" disabled={own} /></fieldset>;
    const { rerender } = render(at(false, true));
    expect(look()).toEqual(OFF);
    rerender(at(false, false)); expect(look()).toEqual(ON);
    cleanup();
    const again = render(at(true, true));
    again.rerender(at(true, false)); expect(look()).toEqual(OFF);
  });
  it('an app\'s own tabIndex and aria-disabled stand while it can be used, and undo nothing while it cannot', () => {
    const at = (disabled: boolean, own: boolean) => <fieldset disabled={disabled}><Slider aria-label="s" disabled={own} tabIndex={3} aria-disabled={false} /></fieldset>;
    const { rerender } = render(at(false, false));
    const mine = ['false', 3];
    expect(look()).toEqual(mine);
    rerender(at(false, true)); expect(look()).toEqual(OFF);
    cleanup();
    render(at(true, false)); expect(look()).toEqual(OFF);
  });
  it('hydrates what the server wrote, then says it', async () => {
    const at = <fieldset disabled><Slider aria-label="s" /></fieldset>, host = document.body.appendChild(document.createElement('div')), errors = vi.fn();
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    host.innerHTML = renderToString(at); quiet.mockRestore();
    const said = vi.spyOn(console, 'error');
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(host, at, { onRecoverableError: errors }); });
    expect([errors.mock.calls, said.mock.calls, look()]).toEqual([[], [], OFF]);
    act(() => root.unmount());
  });
});

describe('a fieldset disabled as the slider takes the focus', () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 100, bottom: 32, width: 100, height: 32, x: 0, y: 0, toJSON: () => ({}) } as DOMRect);
  });
  const fire = (type: string, x: number, kind: string, at: EventTarget = window) => act(() => {
    at.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: 10 }), { pointerType: kind, pointerId: 1 }));
  });
  it.each([['mouse', 'a press', []], ['mouse', 'a drag', [40, 80]], ['touch', 'a tap', []], ['touch', 'a drag', [40, 80]]] as const)('%s, %s: the app hears of nothing, and nothing stays held', (kind, _, moves) => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    render(<fieldset data-testid="fs"><Slider aria-label="s" defaultValue={50} onChange={onChange} onChangeEnd={onChangeEnd} onFocus={() => { fs().disabled = true; }} /></fieldset>);
    fire('pointerdown', 20, kind, slider());
    for (const x of moves) fire('pointermove', x, kind);
    fire('pointerup', moves.at(-1) ?? 20, kind);
    expect(document.activeElement).toBe(slider());
    expect([onChange.mock.calls, onChangeEnd.mock.calls, slider().getAttribute('aria-valuenow'), slider().classList.contains('is-active')]).toEqual([[], [], '50', false]);
  });
  /* by either way a press ends there, telling the app of no end, as the hand did not let go; enabled again under the
     hand, it takes a new press to go on */
  it.each([['mouse', 'fieldset'], ['mouse', 'option'], ['touch', 'fieldset'], ['touch', 'option']] as const)('%s: disabled in the middle of a drag by its %s, and enabled again before the hand moves', async (kind, by) => {
    const onChange = vi.fn(), onChangeEnd = vi.fn();
    const at = (off: boolean) => <fieldset data-testid="fs" disabled={by === 'fieldset' && off}><Slider aria-label="s" disabled={by === 'option' && off} defaultValue={50} onChange={onChange} onChangeEnd={onChangeEnd} /></fieldset>;
    const { rerender } = render(at(false));
    const held = () => slider().classList.contains('is-active');
    fire('pointerdown', 20, kind, slider()); fire('pointermove', 40, kind); fire('pointermove', 60, kind);
    expect([held(), onChange.mock.lastCall]).toEqual([true, [60]]);
    await set(() => rerender(at(true)));
    expect([held(), look()]).toEqual([false, OFF]);
    await set(() => rerender(at(false)));
    const told = onChange.mock.calls.length;
    fire('pointermove', 80, kind); fire('pointerup', 80, kind);
    expect([held(), look(), onChange.mock.calls.length - told, onChangeEnd.mock.calls, slider().getAttribute('aria-valuenow')]).toEqual([false, ON, 0, [], '60']);
    fire('pointerdown', 30, kind, slider()); fire('pointerup', 30, kind);
    expect(onChangeEnd.mock.calls).toEqual([[30]]);
  });
});
