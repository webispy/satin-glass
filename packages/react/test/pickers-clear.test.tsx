/* A picked value can be unset (#607, R-089): the date and time pickers had no way back to none but a form's reset or
   app code. `clearable` puts Clear in the open panel; it empties the field, says so through onClear alone, and closes
   without taking what was being changed. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, waitFor } from '@testing-library/react';
import { useState, type ComponentType } from 'react';
import { DatePicker, DateRangePicker, DateTimePicker, TimePicker, type DatePickerProps } from '../src';

afterEach(() => { cleanup(); vi.useRealTimers(); });

const day = (n: number) => new Date(2026, 0, n);
type P = { value?: unknown; defaultValue?: unknown; onChange?: (v: any) => void; onClear?: () => void; clearable?: boolean; name?: string; required?: boolean; disabled?: boolean; locale?: string; 'aria-label'?: string };
const kinds: [string, ComponentType<P>, unknown, string][] = [
  ['DatePicker', DatePicker as ComponentType<P>, day(5), '2026-01-05'],
  ['DateRangePicker', DateRangePicker as ComponentType<P>, { start: day(5), end: day(8) }, '2026-01-05/2026-01-08'],
  ['TimePicker', TimePicker as ComponentType<P>, '14:30', '14:30'],
  ['DateTimePicker', DateTimePicker as ComponentType<P>, '2026-01-05T14:30', '2026-01-05T14:30'],
];
const field = () => document.querySelector<HTMLButtonElement>('button.sg-select')!;
const clear = () => document.querySelector<HTMLButtonElement>('.sg-picker-clear');
const sent = (name = 'f') => document.querySelector<HTMLInputElement>(`input[type="hidden"][name="${name}"]`)!.value;
const open = async () => { fireEvent.click(field()); await act(async () => {}); };

describe.each(kinds)('%s: clearable', (_, Picker, value, text) => {
  it('is off unless asked for, and shows Clear only when it opens with a value', async () => {
    const { unmount } = render(<Picker defaultValue={value} />);
    await open(); expect(clear()).toBeNull(); unmount();
    render(<Picker clearable />);
    await open(); expect(clear()).toBeNull();
  });
  it('empties the field, calls onClear once and not onChange, and closes with the focus on the field', async () => {
    const onChange = vi.fn(), onClear = vi.fn();
    render(<Picker clearable name="f" defaultValue={value} onChange={onChange} onClear={onClear} />);
    expect(sent()).toBe(text);
    await open();
    clear()!.focus(); fireEvent.click(clear()!); await act(async () => {});
    expect(sent()).toBe('');
    expect(onClear).toHaveBeenCalledTimes(1); expect(onChange).not.toHaveBeenCalled();
    expect(field().getAttribute('aria-expanded')).toBe('false');
    await waitFor(() => expect(document.activeElement).toBe(field()));
  });
  it('controlled: the app empties it in onClear, or keeps its value', async () => {
    const App = ({ keep }: { keep: boolean }) => { const [v, setV] = useState<unknown>(value); return <Picker clearable name="f" value={v} onClear={() => { if (!keep) setV(null); }} />; };
    const { unmount } = render(<App keep />);
    await open(); fireEvent.click(clear()!); expect(sent()).toBe(text); unmount();
    render(<App keep={false} />);
    await open(); fireEvent.click(clear()!); expect(sent()).toBe('');
  });
  it('stays for the focus, but does nothing, once the value is gone or the picker is disabled while it is open', async () => {
    const onClear = vi.fn();
    const { rerender } = render(<Picker clearable value={value} onClear={onClear} />);
    await open(); clear()!.focus();
    for (const now of [{ value: null }, { value, disabled: true }, { value, clearable: false }]) {
      rerender(<Picker clearable onClear={onClear} {...now} />);
      expect(document.activeElement).toBe(clear());
      expect(clear()!.getAttribute('aria-disabled')).toBe('true');
      fireEvent.click(clear()!);
    }
    expect(onClear).not.toHaveBeenCalled();
    rerender(<Picker clearable value={value} onClear={onClear} />);
    fireEvent.click(clear()!); expect(onClear).toHaveBeenCalledTimes(1);
  });
  it('a required field can be cleared, and its form is then held back; a reset brings the first value back', async () => {
    render(<form><Picker clearable required name="f" defaultValue={value} /><button type="reset">Reset</button></form>);
    const form = document.querySelector('form')!;
    expect(form.checkValidity()).toBe(true);
    await open(); fireEvent.click(clear()!); await act(async () => {});
    expect(form.checkValidity()).toBe(false);
    fireEvent.click(screen.getByText('Reset')); await act(async () => {});
    await waitFor(() => expect(sent()).toBe(text)); expect(form.checkValidity()).toBe(true);
  });
  it('says Clear in the picker\'s language', async () => {
    render(<Picker clearable locale="ko" defaultValue={value} />);
    await open(); expect(clear()!.textContent).toBe('지우기');
  });
});

describe('what was being changed goes with it', () => {
  it('a turned time wheel is not taken', async () => {
    const onChange = vi.fn();
    render(<TimePicker clearable name="f" defaultValue="14:30" onChange={onChange} />);
    await open();
    fireEvent.keyDown(document.querySelector('[role="spinbutton"]')!, { key: 'ArrowDown' });
    expect(field().textContent).toContain('1:30');
    fireEvent.click(clear()!); await act(async () => {});
    expect(sent()).toBe(''); expect(onChange).not.toHaveBeenCalled();
  });
  it('a half-chosen range is dropped, also when the panel opens again at once', async () => {
    const onChange = vi.fn();
    render(<DateRangePicker clearable value={{ start: day(5), end: day(8) }} onChange={onChange} />);
    const at = (n: number) => document.querySelector<HTMLButtonElement>(`.sg-day[data-date="2026-01-${n}"]`)!;
    await open(); fireEvent.click(at(12)); expect(at(12).getAttribute('aria-pressed')).toBe('true');
    const panel = document.querySelector('.sg-datepicker-panel');
    fireEvent.click(clear()!);
    await open(); expect(document.querySelector('.sg-datepicker-panel')).toBe(panel);
    expect(at(12).getAttribute('aria-pressed')).not.toBe('true');
    fireEvent.click(at(20)); expect(at(20).getAttribute('aria-pressed')).toBe('true');
    expect(onChange).not.toHaveBeenCalled();   /* the first day of a new range, not the end of the dropped one */
  });
});

/* what an app on 0.10 wrote still compiles: a handler that takes no null, props extended by an interface */
interface OwnProps extends DatePickerProps { hint?: string }
const Own = ({ hint, ...rest }: OwnProps) => <><DatePicker {...rest} />{hint}</>;
export const compiles = <><Own onChange={(d: Date) => d.getTime()} /><Own clearable={Boolean(1)} onChange={(d) => d.getTime()} onClear={() => {}} /></>;
