/* A controlled TextField typed into faster than React's scheduled work runs (#562): each keystroke is one render and
   commit, with nothing left over. Copying `value` into state in an effect left one render queued after each keystroke;
   fifty keystrokes before the scheduler's next task (fast typing, an IME, a busy page) made React 19 throw "Maximum
   update depth exceeded" (React 18 logs it). The events are dispatched outside act(), as a browser delivers them, so
   that nothing flushes the queued work between them. */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { render, screen, fireEvent } from '@testing-library/react';
import { TextField } from '../src';

const g = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
let root: Root | undefined, host: HTMLElement | undefined;
afterEach(() => { act(() => root?.unmount()); host?.remove(); root = host = undefined; vi.restoreAllMocks(); });

let typed = '';
function Owner({ multiline }: { multiline: boolean }) {
  const [v, setV] = useState('');
  const onChange = (e: { target: { value: string } }) => { typed = e.target.value; setV(e.target.value); };
  return multiline
    ? <TextField label="Notes" multiline clearable value={v} onChange={onChange} />
    : <TextField label="Name" clearable value={v} onChange={onChange} />;
}

/* keystrokes as the browser delivers them: the value written, then the input event, outside act() */
const type = (el: HTMLInputElement | HTMLTextAreaElement, text: string) => {
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!;
  const was = g.IS_REACT_ACT_ENVIRONMENT;
  g.IS_REACT_ACT_ENVIRONMENT = false;
  try { for (const ch of text) { set.call(el, el.value + ch); el.dispatchEvent(new Event('input', { bubbles: true })); } }
  finally { g.IS_REACT_ACT_ENVIRONMENT = was; }
};

describe('TextField typed into quickly, controlled', () => {
  for (const multiline of [true, false]) {
    it(`${multiline ? 'multi-line' : 'single-line'}: 120 keystrokes before the scheduler runs throw nothing`, () => {
      host = document.body.appendChild(document.createElement('div'));
      act(() => { root = createRoot(host!); root.render(<Owner multiline={multiline} />); });
      const el = host.querySelector<HTMLInputElement | HTMLTextAreaElement>('.sg-field__input')!;
      const errors: unknown[] = [];
      const logged = vi.spyOn(console, 'error').mockImplementation((...a) => { errors.push(a.map(String).join(' ')); });
      const onError = (e: ErrorEvent) => { errors.push(e.error ?? e.message); e.preventDefault(); };
      window.addEventListener('error', onError);
      typed = '';
      try { type(el, 'x'.repeat(120)); } catch (e) { errors.push(e); } finally { window.removeEventListener('error', onError); logged.mockRestore(); }
      expect(errors.map(String).filter((s) => /update depth/i.test(s))).toEqual([]);
      expect(errors).toEqual([]);
      /* the owner had every keystroke, and the clear button follows its value */
      expect(typed).toBe('x'.repeat(120));
      expect(host.querySelector('button.sg-field__clear')).not.toBeNull();
    });
  }
});

describe('TextField clear button, controlled', () => {
  it('follows the owner: set from outside, refused edits, and a value let go keeps the text it shows', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});   /* React warns of the switch to uncontrolled */
    const clearBtn = () => document.querySelector('button.sg-field__clear');
    const { rerender } = render(<TextField label="Name" clearable value="" onChange={() => {}} />);
    expect(clearBtn()).toBeNull();
    fireEvent.input(screen.getByRole('textbox'), { target: { value: 'a' } });   /* the owner refuses it */
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('');
    expect(clearBtn()).toBeNull();
    rerender(<TextField label="Name" clearable value="prefilled" onChange={() => {}} />);
    expect(clearBtn()).not.toBeNull();
    rerender(<TextField label="Name" clearable onChange={() => {}} />);
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('prefilled');
    expect(clearBtn()).not.toBeNull();
  });

  it('follows the text when the owner lets `value` go in its own change handler', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function LetsGo() {
      const [v, setV] = useState<string | undefined>('');
      return <TextField label="Name" clearable value={v} onChange={() => setV(undefined)} />;
    }
    render(<LetsGo />);
    fireEvent.input(screen.getByRole('textbox'), { target: { value: 'a' } });
    expect((screen.getByRole('textbox') as HTMLInputElement).value).toBe('a');
    expect(document.querySelector('button.sg-field__clear')).not.toBeNull();
    fireEvent.input(screen.getByRole('textbox'), { target: { value: '' } });
    expect(document.querySelector('button.sg-field__clear')).toBeNull();
  });

  it('counts 0 as text, as the field shows it', () => {
    render(<TextField label="Count" clearable value={0} onChange={() => {}} />);
    expect(document.querySelector('button.sg-field__clear')).not.toBeNull();
  });
});
