/* Select keeps its active option when the options change under an open list (#603, R-053). It was held as a place in
   the list and nothing looked at it again: with B active in [A, B, C], options that became [B, C] left the second
   place active, so Enter or Tab chose C, and a shorter list left `aria-activedescendant` naming an option that was
   no longer there. The active option is now the one of the same value in the new list (as in Combobox), from the
   first commit that shows that list; gone, or no longer to be chosen, it is the first that can be. */
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { StrictMode, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { Select, type SelectOption, type SelectGroup } from '../src';

const opt = (v: string, disabled?: boolean): SelectOption => ({ value: v, label: v.toUpperCase(), disabled });
const A = opt('a'), B = opt('b'), C = opt('c'), D = opt('d');
const cb = () => screen.getByRole('combobox');
const active = () => { const id = cb().getAttribute('aria-activedescendant'); return id ? document.getElementById(id)?.textContent ?? `missing ${id}` : null; };
/* the option drawn as active (the list's own mark), which must be the one the select names */
const marked = () => [...document.querySelectorAll('[role=option][data-active]')].map((o) => o.textContent);
const open = async (ui: (o: (SelectOption | SelectGroup)[]) => React.ReactElement, first: (SelectOption | SelectGroup)[], keys: string[] = []) => {
  const r = render(ui(first));
  cb().focus();
  fireEvent.keyDown(cb(), { key: 'ArrowDown' });
  await screen.findByRole('listbox');
  for (const key of keys) fireEvent.keyDown(cb(), { key });
  return (next: (SelectOption | SelectGroup)[]) => r.rerender(ui(next));
};

describe('Select: the active option when the options change while it is open', () => {
  it('an option removed before it: Enter still chooses the active one, not what took its place', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, C], ['ArrowDown']);
    expect(active()).toBe('B');
    set([B, C]);
    expect(active()).toBe('B');
    expect(marked()).toEqual(['B']);
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick.mock.calls).toEqual([['b']]);
  });
  it('Tab chooses it too', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, C], ['ArrowDown']);
    set([D, A, B, C]);
    expect(active()).toBe('B');
    fireEvent.keyDown(cb(), { key: 'Tab' });
    expect(pick.mock.calls).toEqual([['b']]);
  });
  it('the arrow keys go on from where it is now', async () => {
    const set = await open((o) => <Select aria-label="s" options={o} />, [A, B, C], ['ArrowDown']);
    set([D, A, B, C]);
    fireEvent.keyDown(cb(), { key: 'ArrowDown' });
    expect(active()).toBe('C');
    fireEvent.keyDown(cb(), { key: 'ArrowUp' });
    fireEvent.keyDown(cb(), { key: 'ArrowUp' });
    expect(active()).toBe('A');
  });
  it('a shorter list without it: the first option that can be chosen, and an id that is in the list', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, C], ['End']);
    expect(active()).toBe('C');
    set([opt('a', true), D]);
    expect(active()).toBe('D');
    expect(marked()).toEqual(['D']);
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick.mock.calls).toEqual([['d']]);
  });
  it('still there but no longer to be chosen: the first that can be', async () => {
    const set = await open((o) => <Select aria-label="s" options={o} />, [A, B, C], ['ArrowDown']);
    set([A, opt('b', true), C]);
    expect(active()).toBe('A');
  });
  it('the chosen option, itself disabled, is where the list opens and stays through a refresh: Enter chooses nothing', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} defaultValue="b" onChange={pick} />, [A, opt('b', true), C]);
    expect(active()).toBe('B');
    fireEvent.keyDown(cb(), { key: 'Enter' });
    set([opt('a'), opt('b', true), opt('c')]);
    expect(active()).toBe('B');
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick).not.toHaveBeenCalled();
    /* gone from the list, it is the first that can be chosen */
    set([opt('a', true), C, D]);
    expect(active()).toBe('C');
  });
  it('what a change settled on is kept through the next change, with nothing pressed between', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, C], ['ArrowDown']);
    set([A, C]);
    expect(active()).toBe('A');
    /* A is still there and can be chosen: it stays, wherever it now is */
    set([C, A]);
    expect(active()).toBe('A');
    expect(marked()).toEqual(['A']);
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick.mock.calls).toEqual([['a']]);
  });
  it('an option disabled since the list before gives way, though the list opened on it disabled', async () => {
    const off = opt('b', true);
    const set = await open((o) => <Select aria-label="s" options={o} value="b" onChange={() => {}} />, [A, off, C]);
    expect(active()).toBe('B');
    set([A, B, C]);
    expect(active()).toBe('B');
    set([C, A, opt('b', true)]);
    expect(active()).toBe('C');
  });
  it('two arrow keys in one batch are two moves', async () => {
    await open((o) => <Select aria-label="s" options={o} />, [A, B, C, D], ['Home']);
    expect(active()).toBe('A');
    act(() => { fireEvent.keyDown(cb(), { key: 'ArrowDown' }); fireEvent.keyDown(cb(), { key: 'ArrowDown' }); });
    expect(active()).toBe('C');
  });
  it('gone for a moment (results loading) and back with nothing pressed meanwhile: active again', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, C], ['ArrowDown']);
    set([]);
    expect(cb().hasAttribute('aria-activedescendant')).toBe(false);
    set([D, A, B, C]);
    expect(active()).toBe('B');
    /* a key pressed while it was away starts from the list as it was then */
    set([A, C]);
    expect(active()).toBe('A');
    fireEvent.keyDown(cb(), { key: 'ArrowDown' });
    expect(active()).toBe('C');
    set([A, B, C]);
    expect(active()).toBe('C');
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick.mock.calls).toEqual([['c']]);
  });
  it('the commit that shows the new options already has it: an Enter sent from that commit chooses it', async () => {
    const pick = vi.fn();
    /* an option's label that presses Enter on the select as it is laid out */
    const Press = ({ on }: { on: boolean }) => { useLayoutEffect(() => { if (on) fireEvent.keyDown(cb(), { key: 'Enter' }); }, [on]); return <>C</>; };
    const c = (on: boolean): SelectOption => ({ value: 'c', label: <Press on={on} />, textValue: 'c' });
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, c(false)], ['ArrowDown']);
    expect(active()).toBe('B');
    set([B, c(true)]);
    expect(pick.mock.calls).toEqual([['b']]);
  });
  it('a pointer\'s move still waiting to be rendered while the app forces two changes of options: the list settles', async () => {
    let set!: (o: SelectOption[]) => void;
    function App() {
      const [o, setO] = useState([A, B]);
      set = setO;
      return <Select aria-label="s" options={o} defaultValue="b" />;
    }
    render(<StrictMode><App /></StrictMode>);
    cb().focus();
    fireEvent.keyDown(cb(), { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    expect(active()).toBe('B');
    act(() => {
      document.getElementById(cb().getAttribute('aria-activedescendant')!)!.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, cancelable: true }));
      flushSync(() => set([A]));
      flushSync(() => set([A, B]));
    });
    /* (it threw "Maximum update depth exceeded" in React 18 when what a change settled was set while rendering).
       B went with the first change, so A took over, and A is still there after the second */
    expect(active()).toBe('A');
    expect(marked()).toEqual(['A']);
  });

  it('a key sent as the new options are laid out moves from the option kept, and the move stays', async () => {
    const pick = vi.fn();
    /* an option's label that presses ArrowDown on the select as it is laid out */
    const Press = ({ on }: { on: boolean }) => { useLayoutEffect(() => { if (on) fireEvent.keyDown(cb(), { key: 'ArrowDown' }); }, [on]); return <>C</>; };
    const c = (on: boolean): SelectOption => ({ value: 'c', label: <Press on={on} />, textValue: 'c' });
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, c(false)], ['ArrowDown']);
    expect(active()).toBe('B');
    set([B, c(true)]);
    expect(active()).toBe('C');
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick.mock.calls).toEqual([['c']]);
  });

  it('nothing left to choose: no active option, and Enter chooses nothing', async () => {
    const pick = vi.fn();
    const set = await open((o) => <Select aria-label="s" options={o} onChange={pick} />, [A, B, C], ['ArrowDown']);
    set([opt('a', true)]);
    expect(cb().hasAttribute('aria-activedescendant')).toBe(false);
    expect(marked()).toEqual([]);
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick).not.toHaveBeenCalled();
    set([]);
    expect(cb().hasAttribute('aria-activedescendant')).toBe(false);
  });
  it('the same options in a new array each render (written inline) leave it where it is', async () => {
    const set = await open((o) => <Select aria-label="s" options={o} />, [A, B, C], ['ArrowDown', 'ArrowDown']);
    set([opt('a'), opt('b'), opt('c')]);
    expect(active()).toBe('C');
    set([opt('a'), opt('b'), opt('c')]);
    expect(active()).toBe('C');
  });
  it('options moved into groups keep it by value', async () => {
    const set = await open((o) => <Select aria-label="s" options={o} />, [A, B, C], ['ArrowDown']);
    set([{ label: 'First', options: [C, A] }, { label: 'Second', options: [B] }]);
    expect(active()).toBe('B');
    expect(marked()).toEqual(['B']);
  });
  it('in strict mode as well', async () => {
    const pick = vi.fn();
    const set = await open((o) => <StrictMode><Select aria-label="s" options={o} onChange={pick} /></StrictMode>, [A, B, C], ['ArrowDown']);
    set([B, C]);
    expect(active()).toBe('B');
    fireEvent.keyDown(cb(), { key: 'Enter' });
    expect(pick.mock.calls).toEqual([['b']]);
  });
  it('closed, a change of options leaves nothing active, and opening starts from the value as before', async () => {
    const { rerender } = render(<Select aria-label="s" options={[A, B, C]} defaultValue="c" />);
    rerender(<Select aria-label="s" options={[B, C, D]} defaultValue="c" />);
    expect(cb().hasAttribute('aria-activedescendant')).toBe(false);
    cb().focus();
    fireEvent.keyDown(cb(), { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    expect(active()).toBe('C');
  });
});
