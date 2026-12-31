/* A Combobox whose text has been emptied (R-475, #883): Enter must not choose an option nobody asked for. */
import { describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { useLayoutEffect, useState } from 'react';
import { Combobox, type ComboboxProps } from '../src';

const cities = [{ value: 'seoul', label: 'Seoul' }, { value: 'busan', label: 'Busan' }, { value: 'daegu', label: 'Daegu' }];
const field = () => screen.getByRole('combobox') as HTMLInputElement;
const type = (value: string) => fireEvent.change(field(), { target: { value } });
const key = (k: string, o: object = {}) => fireEvent.keyDown(field(), { key: k, ...o });
const active = () => { const id = field().getAttribute('aria-activedescendant'); return id ? document.getElementById(id)!.textContent : null; };
const isOpen = () => field().getAttribute('aria-expanded') === 'true';
type One = Partial<Extract<ComboboxProps, { multiple?: false }>>;
const City = (p: One) => <form><Combobox label="City" name="city" options={cities} defaultValue="busan" {...p} /></form>;
const sent = () => new FormData(field().form!).get('city');

describe('Combobox: the text emptied', () => {
  it('has no active option, and Enter clears the value and closes the list without submitting', () => {
    const onChange = vi.fn(), onSubmit = vi.fn();
    render(<div onSubmit={onSubmit}><City onChange={onChange} /></div>);
    act(() => field().focus());
    type('');
    expect([isOpen(), active(), screen.getAllByRole('option').length]).toEqual([true, null, 3]);
    expect(key('Enter')).toBe(false);   /* prevented: this Enter is the list's, not the form's */
    expect([isOpen(), field().value, sent()]).toEqual([false, '', '']);
    expect(onChange.mock.calls).toEqual([[null]]);
    expect(document.activeElement).toBe(field());
    /* the list closed, Enter is the form's again */
    expect(key('Enter')).toBe(true);
  });
  it('an arrow key picks one again, from either end, and Enter takes it', () => {
    const onChange = vi.fn();
    render(<City onChange={onChange} />);
    act(() => field().focus());
    type(''); key('ArrowUp');
    expect(active()).toBe('Daegu');
    type('d'); type('');
    expect(active()).toBeNull();
    key('ArrowDown');
    expect(active()).toBe('Seoul');
    key('Enter');
    expect(onChange.mock.calls).toEqual([['seoul']]);
  });
  it('a Page key moves to an option as the arrows do, and Enter takes it', () => {
    const onChange = vi.fn();
    render(<City onChange={onChange} />);
    act(() => field().focus());
    type(''); key('PageDown');
    expect(active()).toBe('Seoul');
    key('Enter');
    expect(onChange.mock.calls).toEqual([['seoul']]);
  });
  it('spaces alone are empty too, and Alt+Up closes as Enter does', () => {
    const onChange = vi.fn();
    render(<City onChange={onChange} />);
    act(() => field().focus());
    type('  ');
    expect(active()).toBeNull();
    key('ArrowUp', { altKey: true });
    expect([isOpen(), field().value, onChange.mock.calls]).toEqual([false, '', [[null]]]);
  });
  it('Escape still puts the value back', () => {
    const onChange = vi.fn();
    render(<City onChange={onChange} />);
    act(() => field().focus());
    type('');
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    expect([isOpen(), field().value, sent(), onChange.mock.calls.length]).toEqual([false, 'Busan', 'busan', 0]);
  });
  it('with nothing chosen, Enter only closes the list', () => {
    const onChange = vi.fn();
    render(<City defaultValue={null} onChange={onChange} />);
    act(() => field().focus());
    type('s');
    expect(active()).toBe('Seoul');
    type(''); key('Enter');
    expect([isOpen(), field().value, onChange.mock.calls.length]).toEqual([false, '', 0]);
  });
  it('results that arrive after the text was emptied make none active', () => {
    const { rerender } = render(<City filter="none" />);
    act(() => field().focus());
    type('');
    rerender(<City filter="none" options={[{ value: 'jeju', label: 'Jeju' }, ...cities]} />);
    expect([screen.getAllByRole('option').length, active()]).toEqual([4, null]);
  });
  it('emptied again after an arrow key, from a space left in it, it takes nothing again', () => {
    const onChange = vi.fn();
    render(<City onChange={onChange} />);
    act(() => field().focus());
    type(' '); key('ArrowDown');
    expect(active()).toBe('Seoul');
    type('');
    expect(active()).toBeNull();
    key('Enter');
    expect(onChange.mock.calls).toEqual([[null]]);
  });
  it('a row only under the pointer is not taken by Enter; a click takes it', () => {
    const onChange = vi.fn();
    render(<City onChange={onChange} />);
    act(() => field().focus());
    fireEvent.keyDown(field(), { key: 'Backspace' }); type('');
    const seoul = screen.getByRole('option', { name: 'Seoul' });
    fireEvent.pointerMove(seoul);
    /* lit, but not told as the active option; a key that does not move in the list changes nothing */
    expect([seoul.hasAttribute('data-active'), active()]).toEqual([true, null]);
    key('ArrowLeft'); key('Enter');
    expect(onChange.mock.calls).toEqual([[null]]);
    type('x'); type('');
    fireEvent.click(screen.getByRole('option', { name: 'Daegu' }));
    expect(onChange.mock.lastCall).toEqual(['daegu']);
  });
  it('what a key moved to before the text was emptied counts no more', () => {
    const seen: (string | null)[] = [];
    const Spy = () => { useLayoutEffect(() => { if (field().value === '') seen.push(field().getAttribute('aria-activedescendant')); }); return null; };
    const App = () => { const [t, setT] = useState('Busan'); return <><City inputValue={t} onInputChange={setT} /><Spy key={t} /></>; };
    render(<App />);
    act(() => field().focus());
    key('ArrowDown'); type('');
    expect(seen).toEqual([null]);
  });
  it('nor when the app empties the text', () => {
    const seen: (string | null)[] = [];
    let set!: (t: string) => void;
    const Spy = () => { useLayoutEffect(() => { if (field().value === '') seen.push(field().getAttribute('aria-activedescendant')); }); return null; };
    const App = () => { const [t, setT] = useState('Busan'); set = setT; return <><City inputValue={t} onInputChange={setT} /><Spy key={t} /></>; };
    render(<App />);
    act(() => field().focus());
    type('a'); key('ArrowDown');
    expect(active()).toBe('Daegu');
    act(() => set(''));
    expect([seen, active()]).toEqual([[null], null]);
    key('ArrowDown');
    expect(active()).toBe('Seoul');
    act(() => set('a')); act(() => set(''));
    expect(active()).toBeNull();
  });
  it.each(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'])('%s starts from none when only the pointer has lit a row', (k) => {
    const names: Record<string, string> = { ArrowUp: 'Daegu', PageUp: 'Daegu', ArrowDown: 'Seoul', PageDown: 'Seoul' };
    render(<City />);
    act(() => field().focus());
    type('');
    fireEvent.pointerMove(screen.getByRole('option', { name: 'Busan' }));
    key(k);
    expect(active()).toBe(names[k]);
  });
  it('a parent that refuses to clear keeps its value and text', () => {
    const onChange = vi.fn();
    render(<City value="busan" onChange={onChange} />);
    act(() => field().focus());
    type(''); key('Enter');
    expect([isOpen(), field().value, sent(), onChange.mock.calls]).toEqual([false, 'Busan', 'busan', [[null]]]);
  });
  it('controlled text is emptied the same way', () => {
    const App = () => { const [t, setT] = useState('Busan'); return <City inputValue={t} onInputChange={setT} />; };
    render(<App />);
    act(() => field().focus());
    type('');
    expect(active()).toBeNull();
    key('Enter');
    expect([isOpen(), field().value, sent()]).toEqual([false, '', '']);
  });
  it('several values: the text is only a search, and its first match stays active', () => {
    render(<Combobox label="Cities" multiple options={cities} defaultValue={['busan']} />);
    act(() => field().focus());
    type('s'); type('');
    expect(active()).toBe('Seoul');
  });
});
