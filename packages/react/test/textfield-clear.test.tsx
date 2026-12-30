/* The clear button is an edit by the reader (#824): the focus goes back to the field, its own
   onInput and onChange run with the empty text, then onClear says that the button was pressed. */
import { describe, it, expect, vi } from 'vitest';
import { StrictMode, useState } from 'react';
import { flushSync } from 'react-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LogView, TextField } from '../src';

type Field = HTMLInputElement | HTMLTextAreaElement;
const field = () => screen.getByLabelText('Name') as Field;
const button = () => screen.queryByRole('button', { name: 'Clear' });
const clear = () => fireEvent.click(button()!);

describe.each([['input', false], ['textarea', true]] as const)('%s', (_, multiline) => {
  type Props = { value?: string; defaultValue?: string; disabled?: boolean; onInput?: (e: { currentTarget: Field }) => void; onChange?: (e: { target: Field }) => void; onClear?: () => void };
  const F = (p: Props) => (multiline ? <TextField label="Name" clearable multiline {...p} /> : <TextField label="Name" clearable multiline={false} {...p} />);

  it('uncontrolled: input, change, then clear, each once; the focus is back', () => {
    const calls: string[] = [];
    render(<StrictMode><F defaultValue="heron" onInput={(e) => calls.push(`input ${e.currentTarget.value || '-'}`)}
      onChange={(e) => calls.push(`change ${e.target.value || '-'}`)} onClear={() => calls.push('clear')} /></StrictMode>);
    clear();
    expect(calls).toEqual(['input -', 'change -', 'clear']);
    expect([field().value, button(), document.activeElement]).toEqual(['', null, field()]);
  });

  it('does nothing, and says nothing, when onFocus has put another field in its place', () => {
    const onClear = vi.fn();
    const App = () => { const [n, setN] = useState(0); return <div onFocus={() => flushSync(() => setN(1))}><F key={n} defaultValue="heron" onClear={onClear} /></div>; };
    render(<App />);
    clear();
    expect(field().value).toBe('heron');
    expect(onClear).not.toHaveBeenCalled();
  });

  it('controlled: cleared by onChange alone', () => {
    const App = () => { const [v, setV] = useState('heron'); return <F value={v} onChange={(e) => setV(e.target.value)} />; };
    render(<App />);
    clear();
    expect([field().value, button()]).toEqual(['', null]);
  });

  it('controlled: cleared by onClear alone, as before', () => {
    const App = () => { const [v, setV] = useState('heron'); return <F value={v} onChange={() => {}} onClear={() => setV('')} />; };
    render(<App />);
    clear();
    expect([field().value, button()]).toEqual(['', null]);
  });

  it('controlled: an owner that keeps the text shows it again, and still hears the press', () => {
    const onClear = vi.fn();
    render(<F value="heron" onChange={() => {}} onClear={onClear} />);
    clear();
    expect(field().value).toBe('heron');
    expect(button()).not.toBeNull();
    expect(onClear).toHaveBeenCalledOnce();
  });

  it('says so again after a form reset put the text back', async () => {
    const onChange = vi.fn();
    const { container } = render(<form><F defaultValue="heron" onChange={(e) => onChange(e.target.value)} /></form>);
    clear();
    expect(button()).toBeNull();
    container.querySelector('form')!.reset();
    expect(field().value).toBe('heron');
    /* back with a render of React's own after the reset, at no set time */
    const again = await screen.findByRole('button', { name: 'Clear' });
    expect(onChange.mock.calls).toEqual([['']]);
    fireEvent.click(again);
    expect(onChange.mock.calls).toEqual([[''], ['']]);
  });

  it.each([['takes the field away', { gone: true }], ['disables it', { disabled: true }], ['keeps it', {}]])('a handler that moves the focus on and %s keeps the focus there', (_, then: { gone?: boolean; disabled?: boolean }) => {
    const App = () => {
      const [now, setNow] = useState<typeof then>({});
      return <><input aria-label="next" />{!now.gone && <F defaultValue="heron" disabled={now.disabled} onChange={() => { setNow(then); screen.getByLabelText('next').focus(); }} />}</>;
    };
    render(<App />);
    clear();
    expect(document.activeElement).toBe(screen.getByLabelText('next'));
  });
});

it('LogView: the clear button of its search empties the search', () => {
  render(<LogView label="Log" lines={['heron', 'crane']} searchable />);
  fireEvent.click(screen.getByRole('button', { name: /search|find/i }));
  const box = screen.getByRole('searchbox') as HTMLInputElement;
  fireEvent.change(box, { target: { value: 'heron' } });
  clear();
  expect(box.value).toBe('');
});

it('a file input: the file goes, and onChange says so', async () => {
  const onChange = vi.fn(), onClear = vi.fn();
  render(<TextField label="Name" type="file" clearable onChange={(e) => onChange(e.target.files?.length)} onClear={onClear} />);
  await userEvent.upload(field() as HTMLInputElement, new File(['x'], 'heron.txt'));
  clear();
  expect(onChange.mock.calls).toEqual([[1], [0]]);
  expect([field().value, button()]).toEqual(['', null]);
  expect(onClear).toHaveBeenCalledOnce();
});
