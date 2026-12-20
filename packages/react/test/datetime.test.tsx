import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { DateTimePicker, toDateTimeString } from '../src';

const field = (name: RegExp) => screen.getByRole('button', { name });
const open = async (name: RegExp) => { fireEvent.click(field(name)); return screen.findByRole('dialog'); };
const day = (iso: string) => document.querySelector<HTMLButtonElement>(`.sg-datetimepicker-panel .sg-day[data-date="${iso}"]`)!;
const done = () => screen.getByRole('button', { name: 'Done' });

describe('DateTimePicker value', () => {
  it('writes the value in the locale\'s order and clock, the same on the server', () => {
    const en = <DateTimePicker aria-label="When" locale="en-US" hour12 defaultValue="2026-12-16T09:30" />;
    const { unmount } = render(en);
    expect(field(/When/).textContent).toBe('Dec 16, 2026, 9:30 AM');
    unmount();
    expect(renderToString(en)).toContain('Dec 16, 2026, 9:30 AM');
    render(<DateTimePicker aria-label="언제" locale="ko-KR" defaultValue="2026-12-16T21:05" />);
    expect(field(/언제/).textContent).toMatch(/2026\. 12\. 16\. 오후 9:05/);
  });
  it('submits yyyy-mm-ddTHH:mm, dropping seconds; a value that is not a real date and time is none', () => {
    render(<>
      <DateTimePicker aria-label="a" name="a" defaultValue="2026-12-16T09:30:59" />
      {['2026-02-30T10:00', '2026-12-16T24:00', '2026-12-16T09:30x', '2026-12-16 09:30', '2026-12-16T09:30:60', '+999999-01-01T09:00'].map((v, i) => <DateTimePicker key={v} aria-label={`bad${i}`} name={`bad${i}`} defaultValue={v} />)}
    </>);
    expect((document.querySelector('input[name="a"]') as HTMLInputElement).value).toBe('2026-12-16T09:30');
    for (let i = 0; i < 6; i++) {
      expect((document.querySelector(`input[name="bad${i}"]`) as HTMLInputElement).value).toBe('');
      expect(field(new RegExp(`bad${i}`)).querySelector('.sg-select__placeholder')).not.toBeNull();
    }
  });
  it('toDateTimeString reads a Date\'s local fields', () => {
    expect(toDateTimeString(new Date(2026, 0, 5, 7, 4, 59))).toBe('2026-01-05T07:04');
  });
});

describe('DateTimePicker draft', () => {
  afterEach(() => { (window as { innerWidth: number }).innerWidth = 1024; });
  it('an empty field takes nothing until a day is picked; then Done takes it at the time shown', async () => {
    const on = vi.fn();
    render(<><DateTimePicker aria-label="When" locale="en-US" hour12={false} defaultMonth={new Date(2026, 11, 1)} defaultTime="10:15" onChange={on} name="w" /><button type="button">outside</button></>);
    await open(/When/);
    expect(done().hasAttribute('disabled')).toBe(true);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
    await waitFor(() => expect(field(/When/).getAttribute('aria-expanded')).toBe('false'));
    expect(on).not.toHaveBeenCalled();
    await open(/When/);
    fireEvent.click(day('2026-12-18'));
    expect(done().hasAttribute('disabled')).toBe(false);
    /* the draft shows in the field while the panel is open */
    expect(field(/When/).textContent).toMatch(/Dec 18, 2026/);
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-18T10:15');
    expect((document.querySelector('input[name="w"]') as HTMLInputElement).value).toBe('2026-12-18T10:15');
  });
  it.each(['escape', 'cancel', 'outside'] as const)('a turned wheel: %s', async (how) => {
    /* a fresh field for each way out (jsdom runs no springs, so a wheel reused across openings keeps its last target) */
    const on = vi.fn();
    render(<><DateTimePicker aria-label="When" locale="en-US" hour12={false} defaultValue="2026-12-16T09:30" onChange={on} /><button type="button">outside</button></>);
    await open(/When/);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowUp' });
    if (how === 'escape') fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    else if (how === 'cancel') fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    else fireEvent.pointerDown(screen.getByRole('button', { name: 'outside' }));
    await waitFor(() => expect(field(/When/).getAttribute('aria-expanded')).toBe('false'));
    if (how === 'outside') expect(on.mock.calls).toEqual([['2026-12-16T10:30']]);
    else expect(on).not.toHaveBeenCalled();
  });
  it('Enter on a wheel takes the draft; nothing fires when it is the value already', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} defaultValue="2026-12-16T09:30" onChange={on} />);
    await open(/When/);
    fireEvent.click(day('2026-12-16'));
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'Enter' });
    await waitFor(() => expect(field(/When/).getAttribute('aria-expanded')).toBe('false'));
    expect(on).not.toHaveBeenCalled();
  });
});

describe('DateTimePicker bounds', () => {
  const props = { 'aria-label': 'Check-in', locale: 'en-US', hour12: false, min: '2026-12-24T15:00', max: '2026-12-26T21:30', minuteStep: 15, defaultMonth: new Date(2026, 11, 1), defaultTime: '09:00' } as const;
  it('days outside are disabled; on min\'s day the time moves up to min and earlier hours are passed over', async () => {
    const on = vi.fn();
    render(<DateTimePicker {...props} onChange={on} />);
    await open(/Check-in/);
    expect(day('2026-12-23').disabled || day('2026-12-23').getAttribute('aria-disabled') === 'true').toBe(true);
    fireEvent.click(day('2026-12-24'));
    const hours = screen.getByRole('spinbutton', { name: 'Hour' });
    expect(hours.getAttribute('aria-valuenow')).toBe('15');
    const rows = hours.querySelectorAll('.sg-wheel__item');
    expect(rows[14].hasAttribute('data-disabled')).toBe(true);
    expect(rows[15].hasAttribute('data-disabled')).toBe(false);
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-24T15:00');
  });
  it('on max\'s day an hour past it is passed over, and its off-step minute is a row', async () => {
    const on = vi.fn();
    render(<DateTimePicker {...props} defaultTime="21:00" onChange={on} />);
    await open(/Check-in/);
    fireEvent.click(day('2026-12-26'));
    const hours = screen.getByRole('spinbutton', { name: 'Hour' });
    expect(hours.querySelectorAll('.sg-wheel__item')[22].hasAttribute('data-disabled')).toBe(true);
    const minutes = screen.getByRole('spinbutton', { name: 'Minute' });
    const labels = [...minutes.querySelectorAll('.sg-wheel__item')].map((r) => [r.textContent, r.hasAttribute('data-disabled')]);
    expect(labels).toEqual([['00', false], ['15', false], ['30', false], ['45', true]]);
    fireEvent.keyDown(minutes, { key: 'End' });
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-26T21:30');
  });
  it('choosing an hour moves the minutes to the nearest time allowed', async () => {
    const on = vi.fn();
    render(<DateTimePicker {...props} min="2026-12-24T13:30" minuteStep={5} defaultValue="2026-12-24T14:00" onChange={on} />);
    await open(/Check-in/);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowDown' });
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-24T13:30');
  });
  it('an empty range has no day to pick', async () => {
    render(<DateTimePicker {...props} min="2026-12-26T10:00" max="2026-12-24T10:00" />);
    await open(/Check-in/);
    const enabled = [...document.querySelectorAll<HTMLButtonElement>('.sg-datetimepicker-panel .sg-day')].filter((b) => !b.disabled && b.getAttribute('aria-disabled') !== 'true');
    expect(enabled).toHaveLength(0);
    expect(done().hasAttribute('disabled')).toBe(true);
  });
});

describe('DateTimePicker layout, words and form', () => {
  afterEach(() => { (window as { innerWidth: number }).innerWidth = 1024; });
  it('a narrow window shows the date and the time as two tabs, the time tab keeping the draft', async () => {
    (window as { innerWidth: number }).innerWidth = 390;
    render(<DateTimePicker aria-label="언제" locale="ko-KR" defaultValue="2026-12-16T09:30" />);
    await open(/언제/);
    const tabs = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(tabs).toEqual(['날짜', '시간']);
    fireEvent.click(screen.getByRole('tab', { name: '시간' }));
    expect(screen.getByRole('spinbutton', { name: '시' }).getAttribute('aria-valuenow')).toBe('9');
  });
  it('the time tab left while a wheel still turns: the row it is at is taken first', async () => {
    (window as { innerWidth: number }).innerWidth = 390;
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:15" onChange={on} />);
    await open(/When/);
    fireEvent.click(screen.getByRole('tab', { name: 'Time' }));
    const minute = screen.getByRole('spinbutton', { name: 'Minute' });
    fireEvent.wheel(minute, { deltaY: 36 }); minute.scrollTop = 72; fireEvent.scroll(minute);
    fireEvent.click(screen.getByRole('tab', { name: 'Date' }));
    minute.scrollTop = 0; fireEvent.scroll(minute);   /* with no box a browser reads 0 */
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T10:30']]);
  });
  it('names the field from its built-in words in English and Korean', () => {
    render(<><DateTimePicker locale="en-US" /><DateTimePicker locale="ko-KR" /></>);
    expect(screen.getByRole('button', { name: 'Select a date and time' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '날짜와 시간 선택' })).toBeTruthy();
  });
  it('a form reset returns to the default value and fires nothing', async () => {
    const on = vi.fn();
    render(<form data-testid="f"><DateTimePicker aria-label="When" locale="en-US" hour12={false} name="w" defaultValue="2026-12-16T09:30" onChange={on} /></form>);
    await open(/When/);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowUp' });
    fireEvent.click(done());
    expect((document.querySelector('input[name="w"]') as HTMLInputElement).value).toBe('2026-12-16T10:30');
    await act(async () => { (screen.getByTestId('f') as HTMLFormElement).reset(); await new Promise((r) => setTimeout(r, 20)); });
    await waitFor(() => expect((document.querySelector('input[name="w"]') as HTMLInputElement).value).toBe('2026-12-16T09:30'));
    expect(on).toHaveBeenCalledTimes(1);
  });
});

describe('DateTimePicker after review', () => {
  it('choosing an hour keeps the time inside that hour (10:55, step 15, hour 11 gives 11:45)', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:55" onChange={on} />);
    await open(/When/);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowUp' });
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-16T11:45');
  });
  it('a day with no bound on it has only the step\'s rows', async () => {
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T23:00" />);
    await open(/When/);
    const rows = [...screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll('.sg-wheel__item')].map((r) => r.textContent);
    expect(rows).toEqual(['00', '15', '30', '45']);
  });
  it('a minute clicked, then the hour moved (the day\'s bound adds a row), and Done at once take the clicked minute', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T09:00" max="2026-12-16T10:37" onChange={on} />);
    await open(/When/);
    const minutes = () => [...screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll<HTMLElement>('.sg-wheel__item')];
    fireEvent.click(minutes()[1]);   /* 15, still on its way */
    /* jsdom does not scroll: the column part of the way there, as the spring would have moved it */
    const el = screen.getByRole('spinbutton', { name: 'Minute' });
    Object.defineProperty(el, 'scrollTop', { configurable: true, get: () => 20, set: () => {} });
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowUp' });
    expect(minutes().map((r) => r.textContent)).toContain('37');
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-16T10:15');
  });
  it('a minute clicked, then the hour moved (the day\'s bound adds a row above it), and Done at once take the clicked minute', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T11:15" min="2026-12-16T10:07" onChange={on} />);
    await open(/When/);
    const minutes = () => [...screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll<HTMLElement>('.sg-wheel__item')];
    fireEvent.click(minutes()[2]);   /* 30, still on its way */
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowDown' });
    expect(minutes().map((r) => r.textContent).indexOf('30')).toBe(3);
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T10:30']]);
  });
  it('a minute clicked, then the hour moved to one whose bound moves the minute too, and Done at once take the clicked minute', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:00" min="2026-12-16T09:30" onChange={on} />);
    await open(/When/);
    const minute = () => screen.getByRole('spinbutton', { name: 'Minute' });
    fireEvent.click(minute().querySelectorAll('.sg-wheel__item')[3]);   /* 45, still on its way */
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowDown' });   /* 09:00 is before min: 09:30 */
    expect(field(/When/).textContent).toContain('9:30');
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T09:45']]);
  });
  it('a minute clicked that the new hour does not allow gives way to the minute the bound chose', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:00" min="2026-12-16T09:30" onChange={on} />);
    await open(/When/);
    fireEvent.click(screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll('.sg-wheel__item')[1]);   /* 15 */
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowDown' });
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T09:30']]);
  });
  /* 10:07: the key's row moves up one as the off-step 07 goes, so its spring is sent on to another row number */
  it.each(['10:00', '10:07'])('a minute a key has set already (from %s) is not set again over the one a bound chose', async (from) => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12 minuteStep={15} defaultValue={`2026-12-16T${from}`} max="2026-12-16T15:45" onChange={on} />);
    await open(/When/);
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'ArrowUp' });   /* 10:15, told at once */
    fireEvent.keyDown(document.querySelector('.sg-wheel--period [role="spinbutton"]')!, { key: 'End' });   /* PM: 22:15 is past max, 15:45 */
    expect(field(/When/).textContent).toContain('3:45');
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T15:45']]);
  });
  it('nor when both keys and Done come in one update', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12 minuteStep={15} defaultValue="2026-12-16T10:00" max="2026-12-16T15:45" onChange={on} />);
    await open(/When/);
    act(() => {
      fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Minute' }), { key: 'ArrowUp' });
      fireEvent.keyDown(document.querySelector('.sg-wheel--period [role="spinbutton"]')!, { key: 'End' });
      fireEvent.click(done());
    });
    expect(on.mock.calls).toEqual([['2026-12-16T15:45']]);
  });
  it('a minute that follows one bound is no choice: it follows the next one too', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12 minuteStep={15} defaultValue="2026-12-16T10:00" min="2026-12-16T09:30" max="2026-12-16T15:45" onChange={on} />);
    await open(/When/);
    const period = document.querySelector('.sg-wheel--period [role="spinbutton"]')!;
    fireEvent.keyDown(period, { key: 'End' });    /* 15:45: the minute sets out for 45 */
    fireEvent.keyDown(period, { key: 'Home' });   /* 03:45 is before min: 9:30 */
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T09:30']]);
  });
  it('a minute clicked that a bound has brought about meanwhile is no choice left to keep', async () => {
    render(<DateTimePicker aria-label="When" locale="en-US" hour12 minuteStep={15} defaultValue="2026-12-16T10:15" min="2026-12-16T09:30" max="2026-12-16T15:45" />);
    await open(/When/);
    const period = document.querySelector('.sg-wheel--period [role="spinbutton"]')!, minute = screen.getByRole('spinbutton', { name: 'Minute' });
    fireEvent.click(minute.querySelectorAll('.sg-wheel__item')[3]);   /* 45 */
    fireEvent.keyDown(period, { key: 'End' });    /* 15:45: 45 already */
    fireEvent.keyDown(period, { key: 'Home' });   /* 9:30 */
    await act(async () => { await new Promise((r) => setTimeout(r, 900)); });
    expect(minute.scrollTop).toBe(2 * 36);        /* on 30, the minute the draft has */
    fireEvent.click(done());
    expect(field(/When/).textContent).toContain('9:30');
  });
  it('nor is the row it goes to when the one clicked leaves the list', async () => {
    const on = vi.fn();
    const ui = (step: number) => <DateTimePicker aria-label="When" locale="en-US" hour12 minuteStep={step} defaultValue="2026-12-16T10:20" max="2026-12-16T15:50" onChange={on} />;
    const view = render(ui(5));
    await open(/When/);
    fireEvent.click(screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll('.sg-wheel__item')[7]);   /* 35 */
    view.rerender(ui(10));
    fireEvent.keyDown(document.querySelector('.sg-wheel--period [role="spinbutton"]')!, { key: 'End' });
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T15:50']]);
  });
  it('a minute clicked, then a day picked whose bound moves the time: the minute clicked stays', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:45" max="2026-12-17T10:30" onChange={on} />);
    await open(/When/);
    fireEvent.click(screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll('.sg-wheel__item')[1]);   /* 15 */
    fireEvent.click(document.querySelector('.sg-day[data-date="2026-12-17"]')!);
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-17T10:15']]);
  });
  it('a minute clicked that the new hour does not allow, on the same row as before, leaves the minute as it was', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:45" min="2026-12-16T09:15" onChange={on} />);
    await open(/When/);
    fireEvent.click(screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll('.sg-wheel__item')[0]);   /* 00 */
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Hour' }), { key: 'ArrowDown' });
    fireEvent.click(done());
    expect(on.mock.calls).toEqual([['2026-12-16T09:45']]);
  });
  it('a row clicked and the panel cancelled, then opened again while it leaves: Done takes nothing', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:00" onChange={on} />);
    const panel = await open(/When/);
    fireEvent.click(screen.getByRole('spinbutton', { name: 'Minute' }).querySelectorAll('.sg-wheel__item')[1]);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(panel.isConnected).toBe(true);   /* still leaving */
    fireEvent.click(field(/When/));
    fireEvent.click(done());
    expect(on).not.toHaveBeenCalled();
  });
  it('a minute scrolled and the panel cancelled before it settles, then opened again while it leaves: Done takes nothing', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T10:00" onChange={on} />);
    const panel = await open(/When/);
    const minute = screen.getByRole('spinbutton', { name: 'Minute' });
    fireEvent.wheel(minute, { deltaY: 36 }); minute.scrollTop = 36; fireEvent.scroll(minute);
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(panel.isConnected).toBe(true);
    fireEvent.click(field(/When/));
    fireEvent.click(done());
    expect(on).not.toHaveBeenCalled();
  });
  it('two wheels clicked and Done pressed at once take both rows', async () => {
    const on = vi.fn();
    render(<DateTimePicker aria-label="When" locale="en-US" hour12={false} minuteStep={15} defaultValue="2026-12-16T09:00" onChange={on} />);
    await open(/When/);
    const rowsOf = (name: string) => screen.getByRole('spinbutton', { name }).querySelectorAll<HTMLElement>('.sg-wheel__item');
    fireEvent.click(rowsOf('Hour')[10]);
    fireEvent.click(rowsOf('Minute')[1]);
    fireEvent.click(done());
    expect(on).toHaveBeenCalledWith('2026-12-16T10:15');
  });
});
