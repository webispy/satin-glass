/* The date and time pickers open in a sheet on a narrow touch screen (#914): which of the two opens, what each way out
   of the sheet does with the choice, and where the focus starts and ends. */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup, waitFor, within } from '@testing-library/react';
import { useState, type ComponentType } from 'react';
import { Button, DatePicker, DateRangePicker, DateTimePicker, Dialog, Popover, Sheet, ThemeProvider, TimePicker } from '../src';

let phone = true;
beforeEach(() => {
  phone = true;
  vi.spyOn(window, 'matchMedia').mockImplementation((q: string) => ({ matches: phone && q.includes('pointer: coarse'), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const day = (n: number) => new Date(2026, 0, n);
type P = { value?: unknown; defaultValue?: unknown; onChange?: (v: any) => void; onClear?: () => void; clearable?: boolean; name?: string; disabled?: boolean; label?: string; labelLang?: string; locale?: string; presentation?: 'auto' | 'popover' | 'sheet'; months?: 1 | 2 };
const kinds: [string, ComponentType<P>, unknown, string][] = [
  ['DatePicker', DatePicker as ComponentType<P>, day(5), '2026-01-05'],
  ['DateRangePicker', DateRangePicker as ComponentType<P>, { start: day(5), end: day(8) }, '2026-01-05/2026-01-08'],
  ['TimePicker', TimePicker as ComponentType<P>, '14:30', '14:30'],
  ['DateTimePicker', DateTimePicker as ComponentType<P>, '2026-01-05T14:30', '2026-01-05T14:30'],
];
const field = () => document.querySelector<HTMLButtonElement>('button.sg-select')!;
const sheet = () => document.querySelector<HTMLElement>('.sg-picker-sheet');
const popover = () => document.querySelector<HTMLElement>('.sg-datepicker-panel, .sg-timepicker-panel, .sg-datetimepicker-panel');
const sent = () => document.querySelector<HTMLInputElement>('input[type="hidden"][name="f"]')!.value;
const open = async () => { field().focus(); fireEvent.click(field()); await act(async () => {}); };
const button = (name: string) => within(sheet()!).getByRole('button', { name });
const date = (iso: string) => sheet()!.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;

describe.each(kinds)('%s: presentation', (_, Picker, value, text) => {
  it('auto: a sheet on a narrow touch screen, a popover elsewhere', async () => {
    const { unmount } = render(<Picker defaultValue={value} />);
    await open(); expect(sheet()).not.toBeNull(); expect(popover()).toBeNull(); unmount();
    phone = false; render(<Picker defaultValue={value} />);
    await open(); expect(sheet()).toBeNull(); expect(popover()).not.toBeNull();
  });
  it('as asked: a popover on a phone, a sheet with a mouse and without matchMedia', async () => {
    const { unmount } = render(<Picker presentation="popover" />);
    await open(); expect(popover()).not.toBeNull(); expect(sheet()).toBeNull(); unmount();
    phone = false; render(<Picker presentation="sheet" />);
    await open(); expect(sheet()).not.toBeNull(); cleanup();
    vi.stubGlobal('matchMedia', undefined);
    try { render(<Picker presentation="sheet" />); await open(); expect(sheet()).not.toBeNull(); } finally { vi.unstubAllGlobals(); }
  });
  it('auto inside a modal, and in a popover opened from one: a popover; asked for, a sheet over it', async () => {
    const { unmount } = render(<Sheet open onClose={() => {}} title="Edit"><Picker /></Sheet>);
    await open(); expect(popover()).not.toBeNull(); expect(sheet()).toBeNull(); unmount();
    const App = () => {
      const [el, setEl] = useState<HTMLElement | null>(null);
      return <Dialog open onClose={() => {}} title="Edit"><Button onClick={(e) => setEl(e.currentTarget)}>More</Button><Popover open={!!el} anchor={el} onClose={() => setEl(null)} aria-label="More"><Picker /></Popover></Dialog>;
    };
    const r = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'More' })); await act(async () => {});
    await open(); expect(popover()).not.toBeNull(); expect(sheet()).toBeNull(); r.unmount();
    /* the popover rendered beside the dialog, anchored to a button in it */
    const Beside = () => {
      const [el, setEl] = useState<HTMLElement | null>(null);
      return <><Dialog open onClose={() => {}} title="Edit"><Button onClick={(e) => setEl(e.currentTarget)}>More</Button></Dialog><Popover open={!!el} anchor={el} onClose={() => setEl(null)} aria-label="More"><Picker /></Popover></>;
    };
    const b = render(<Beside />);
    fireEvent.click(screen.getByRole('button', { name: 'More' })); await act(async () => {});
    await open(); expect(popover()).not.toBeNull(); expect(sheet()).toBeNull(); b.unmount();
    render(<Sheet open onClose={() => {}} title="Edit"><Picker presentation="sheet" /></Sheet>);
    await open(); expect(sheet()).not.toBeNull();
  });
  it('is a modal dialog named by the label, in its language, and starts on the choice, not on Cancel', async () => {
    render(<Picker defaultValue={value} label="Ankunft" labelLang="de" locale="en-US" />);
    await open();
    expect(screen.getByRole('dialog', { name: 'Ankunft' })).toBe(sheet());
    expect(sheet()!.getAttribute('aria-modal')).toBe('true');
    expect(within(sheet()!).getByText('Ankunft').getAttribute('lang')).toBe('de');
    expect(sheet()!.getAttribute('lang')).toBe('en-US');
    expect(document.activeElement!.matches('.sg-day, .sg-wheel__scroller')).toBe(true);
    expect(sheet()!.contains(document.activeElement)).toBe(true);
  });
  it.each([['Cancel', () => fireEvent.click(button('Cancel'))], ['Escape', () => fireEvent.keyDown(document.activeElement!, { key: 'Escape' })], ['the scrim', () => fireEvent.click(document.querySelector('.sg-scrim')!)]])('%s keeps the value and gives the focus back', async (_n, out) => {
    const onChange = vi.fn();
    render(<Picker name="f" defaultValue={value} onChange={onChange} />);
    await open();
    /* something chosen, but not finished: a first day, another hour */
    const wheel = sheet()!.querySelector<HTMLElement>('.sg-wheel__scroller');
    if (Picker === (DateRangePicker as unknown)) fireEvent.click(date('2026-01-12'));
    else if (wheel) fireEvent.keyDown(wheel, { key: 'ArrowUp' });
    else if (Picker === (DateTimePicker as unknown)) fireEvent.click(date('2026-01-12'));
    if (wheel) expect(field().textContent).toContain('3:30');
    else if (Picker !== (DatePicker as unknown)) expect(date('2026-01-12').closest('td')!.getAttribute('aria-selected')).toBe('true');
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    out(); await act(async () => {});
    expect(field().getAttribute('aria-expanded')).toBe('false');
    expect(onChange).not.toHaveBeenCalled(); expect(sent()).toBe(text);
    await waitFor(() => expect(document.activeElement).toBe(field()));
  });
  it('Clear at its foot empties the field and closes it', async () => {
    const onClear = vi.fn();
    render(<Picker name="f" clearable defaultValue={value} onClear={onClear} />);
    await open(); fireEvent.click(button('Clear')); await act(async () => {});
    expect(sent()).toBe(''); expect(onClear).toHaveBeenCalledTimes(1);
    expect(field().getAttribute('aria-expanded')).toBe('false');
  });
  it('keeps what it opened as when the window changes, and closes when the field is disabled', async () => {
    const App = () => { const [off, setOff] = useState(false); return <><Picker disabled={off} /><button onClick={() => setOff(true)}>off</button></>; };
    render(<App />); await open();
    phone = false; act(() => { window.dispatchEvent(new Event('resize')); });
    expect(sheet()).not.toBeNull(); expect(popover()).toBeNull();
    fireEvent.click(screen.getByText('off')); await act(async () => {});
    expect(field().getAttribute('aria-expanded')).toBe('false');
  });
});

describe('what the sheet takes', () => {
  it('DatePicker: a day, and it closes', async () => {
    const onChange = vi.fn(); render(<DatePicker name="f" defaultValue={day(5)} onChange={onChange} />);
    await open(); fireEvent.click(date('2026-01-20')); await act(async () => {});
    expect(sent()).toBe('2026-01-20'); expect(onChange).toHaveBeenCalledTimes(1);
    expect(field().getAttribute('aria-expanded')).toBe('false');
  });
  it('DateRangePicker: one month, and both days', async () => {
    render(<DateRangePicker name="f" months={2} defaultValue={{ start: day(5), end: day(8) }} />);
    await open(); expect(sheet()!.querySelectorAll('table')).toHaveLength(1);
    fireEvent.click(date('2026-01-12')); fireEvent.click(date('2026-01-15')); await act(async () => {});
    expect(sent()).toBe('2026-01-12/2026-01-15');
    await waitFor(() => expect(field().getAttribute('aria-expanded')).toBe('false'));
  });
  it('DateTimePicker: the tabs say the day and the time, Done takes both and waits for a day', async () => {
    render(<DateTimePicker name="f" defaultTime="09:00" defaultMonth={day(1)} locale="en-US" />);
    await open();
    const tab = (i: number) => within(sheet()!).getAllByRole('tab')[i].textContent!.replace(/\s+/g, ' ');
    expect(tab(0)).toBe('Date Choose a date'); expect(tab(1)).toBe('Time 9:00 AM');
    expect((button('Done') as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(date('2026-01-20')); await act(async () => {});
    expect(tab(0)).toBe('Date Jan 20, 2026'); expect(sent()).toBe('');
    fireEvent.click(button('Done')); await act(async () => {});
    expect(sent()).toBe('2026-01-20T09:00');
  });
  it('DateTimePicker: Enter on a wheel waits for a day, as Done does', async () => {
    const onChange = vi.fn(); render(<DateTimePicker name="f" defaultTime="09:00" defaultMonth={day(1)} onChange={onChange} />);
    await open(); fireEvent.click(within(sheet()!).getAllByRole('tab')[1]); await act(async () => {});
    fireEvent.keyDown(sheet()!.querySelector('.sg-wheel__scroller')!, { key: 'Enter' }); await act(async () => {});
    expect(field().getAttribute('aria-expanded')).toBe('true'); expect(onChange).not.toHaveBeenCalled();
  });
  it('a built-in title and the tabs say the language they are written in', async () => {
    render(<DateTimePicker locale="ja-JP" />);
    await open();
    const title = document.getElementById(sheet()!.getAttribute('aria-labelledby')!)!;
    expect((title.querySelector('[lang]') ?? title).getAttribute('lang')).toBe('en-US');
    for (const s of sheet()!.querySelectorAll('.sg-picker-sheet__tab > span')) expect(s.getAttribute('lang')).toBe('en-US');
  });
  it('partly translated, each word of the tabs says its own language', async () => {
    render(<ThemeProvider theme={{ locale: 'ja-JP', messages: { dateTime: { date: '日付' } } }}><DateTimePicker /></ThemeProvider>);
    await open();
    expect([...sheet()!.querySelectorAll('.sg-picker-sheet__tab > span')].map((e) => [e.textContent, e.getAttribute('lang')])).toEqual([['日付', 'ja-JP'], ['Time', 'en-US']]);
  });
  it('reads in the direction of its field, and a modal kept in the page closed does not count as open', async () => {
    /* without checkVisibility (Safari before 17.4, jsdom), then with it */
    for (const has of [false, true]) {
      if (has) Element.prototype.checkVisibility = function (o?: { visibilityProperty?: boolean }) { return !(o?.visibilityProperty && getComputedStyle(this).visibility === 'hidden'); };
      try {
        const { unmount } = render(<><div aria-modal="true" role="dialog" style={{ visibility: 'hidden' }} /><section dir="rtl" style={{ direction: 'rtl' }}><DatePicker /></section></>);
        await open(); expect(sheet()!.getAttribute('dir')).toBe('rtl'); unmount();
      } finally { delete (Element.prototype as Partial<Element>).checkVisibility; }
    }
  });
  it('TimePicker: Done takes the wheel', async () => {
    render(<TimePicker name="f" defaultValue="14:30" />);
    await open(); fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    fireEvent.click(button('Done')); await act(async () => {});
    expect(sent()).toBe('15:30');
  });
});
