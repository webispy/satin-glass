/* #120: a form control given both `label` and a non-blank `aria-label` is named by the aria-label (the label stays
   visible), as a native input with a <label> is; a blank one counts as not given. Popups (lists, panels) and a radio
   group's fieldset take the same name; a picker's button reads the name, then the value it shows; Select's chosen
   option is its value, not part of its name. Names are compared whole. */
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import type { ReactElement } from 'react';
import {
  Select, Combobox, DatePicker, DateRangePicker, TimePicker, RadioGroup, Radio, TextField, NumberField, ThemeProvider, createTheme,
} from '../src';

/* every accessible name of a role on the page, in document order */
const names = (role: string) => { const out: string[] = []; screen.queryAllByRole(role, { name: (n) => { out.push(n); return true; } }); return out; };
const ko = (ui: ReactElement) => <ThemeProvider theme={createTheme({ locale: 'ko-KR' })}>{ui}</ThemeProvider>;
const OWN = 'Call to compare (B)';
const JSX_LABEL = <><b>Fruit</b> kind</>;

describe('Select names (#120)', () => {
  const opts = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }];
  /* the trigger's name, then the open list's */
  const both = async (ui: ReactElement) => {
    render(ui);
    const trigger = names('combobox');
    fireEvent.click(screen.getByRole('combobox'));
    await screen.findByRole('listbox');
    const list = names('listbox');
    cleanup();
    return [trigger, list];
  };
  it('aria-label over label; the label stays visible; the value is not in the name', async () => {
    expect(await both(<Select label="B" aria-label={OWN} options={opts} defaultValue="a" />)).toEqual([[OWN], [OWN]]);
    render(<Select label="B" aria-label={OWN} options={opts} defaultValue="a" />);
    expect([document.querySelector('.sg-field__label')!.textContent, screen.getByRole('combobox').textContent]).toEqual(['B', 'Apple']);
  });
  it('the label alone names it by reference, without the value', async () => {
    expect(await both(<Select label="B" options={opts} defaultValue="a" />)).toEqual([['B'], ['B']]);
    render(<Select label="B" options={opts} defaultValue="a" />);
    const cb = screen.getByRole('combobox');
    expect(cb.getAttribute('aria-labelledby')).toBe(document.querySelector('.sg-field__label')!.id);
  });
  it('aria-label alone; neither: the built-in word, in English and Korean', async () => {
    expect(await both(<Select aria-label={OWN} options={opts} />)).toEqual([[OWN], [OWN]]);
    expect(await both(<Select options={opts} defaultValue="a" />)).toEqual([['Select…'], ['Select…']]);
    expect(await both(ko(<Select options={opts} />))).toEqual([['선택…'], ['선택…']]);
  });
  it('a blank aria-label counts as not given', async () => {
    expect(await both(<Select label="B" aria-label="  " options={opts} />)).toEqual([['B'], ['B']]);
    expect(await both(<Select aria-label="" options={opts} />)).toEqual([['Select…'], ['Select…']]);
  });
  it('a JSX label names it as its text', async () => {
    expect(await both(<Select label={JSX_LABEL} options={opts} defaultValue="b" />)).toEqual([['Fruit kind'], ['Fruit kind']]);
  });
  it('filter: the prefix names the pill and is hidden from its content (the value)', async () => {
    expect(await both(<Select variant="filter" label="B" options={opts} defaultValue="a" />)).toEqual([['B'], ['B']]);
    expect(await both(<Select variant="filter" label="B" aria-label={OWN} options={opts} defaultValue="a" />)).toEqual([[OWN], [OWN]]);
    render(<Select variant="filter" label="B" options={opts} defaultValue="a" />);
    const prefix = document.querySelector('.sg-select__prefix')!;
    expect([prefix.textContent, prefix.getAttribute('aria-hidden'), screen.getByRole('combobox').getAttribute('aria-labelledby')]).toEqual(['B', 'true', prefix.id]);
  });
});

describe('Combobox names (#120)', () => {
  const opts = [{ value: 'a', label: 'Apple' }];
  const both = async (ui: ReactElement) => {
    render(ui);
    const field = names('combobox');
    fireEvent.click(screen.getByRole('combobox'));
    await screen.findByRole('listbox');
    const list = names('listbox');
    cleanup();
    return [field, list];
  };
  it('aria-label over label, each alone, blank, JSX label', async () => {
    expect(await both(<Combobox label="B" aria-label={OWN} options={opts} />)).toEqual([[OWN], [OWN]]);
    render(<Combobox label="B" aria-label={OWN} options={opts} />);
    expect(document.querySelector('label.sg-field__label')!.getAttribute('for')).toBe(screen.getByRole('combobox').id);
    cleanup();
    expect(await both(<Combobox label="B" options={opts} />)).toEqual([['B'], ['B']]);
    expect(await both(<Combobox aria-label={OWN} options={opts} />)).toEqual([[OWN], [OWN]]);
    expect(await both(<Combobox label="B" aria-label=" " options={opts} />)).toEqual([['B'], ['B']]);
    expect(await both(<Combobox label={JSX_LABEL} options={opts} />)).toEqual([['Fruit kind'], ['Fruit kind']]);
  });
});

describe('picker names (#120)', () => {
  const day = new Date(2026, 2, 5, 12);
  const range = { start: new Date(2026, 10, 1, 12), end: new Date(2026, 10, 2, 12) };
  /* the field's button, then the open panel */
  const both = async (ui: ReactElement) => {
    render(ui);
    const button = names('button');
    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('dialog');
    const panel = names('dialog');
    cleanup();
    return [button, panel];
  };
  const date = { format: () => '5 Mar', locale: 'en-US' } as const;
  it('DatePicker: the name, then what the field shows (the date or the placeholder); the panel takes the name alone', async () => {
    expect(await both(<DatePicker {...date} label="B" aria-label={OWN} defaultValue={day} />)).toEqual([[`${OWN} 5 Mar`], [OWN]]);
    expect(await both(<DatePicker {...date} label="B" defaultValue={day} />)).toEqual([['B 5 Mar'], ['B']]);
    expect(await both(<DatePicker {...date} label="B" />)).toEqual([['B Select a date'], ['B']]);
    expect(await both(<DatePicker {...date} label="B" placeholder="Any day" />)).toEqual([['B Any day'], ['B']]);
    expect(await both(<DatePicker {...date} aria-label={OWN} />)).toEqual([[`${OWN} Select a date`], [OWN]]);
    /* neither name and the default placeholder: the placeholder alone, not the built-in words twice in Korean */
    expect(await both(<DatePicker {...date} />)).toEqual([['Select a date'], ['Choose a date']]);
    expect(await both(<DatePicker locale="ko-KR" />)).toEqual([['날짜 선택'], ['날짜 선택']]);
    expect(await both(<DatePicker locale="ko-KR" placeholder={null} />)).toEqual([['날짜 선택'], ['날짜 선택']]);
    expect(await both(<DatePicker {...date} placeholder="Any day" />)).toEqual([['Choose a date Any day'], ['Choose a date']]);
    expect(await both(<DatePicker {...date} defaultValue={day} />)).toEqual([['Choose a date 5 Mar'], ['Choose a date']]);
    expect(await both(<DatePicker {...date} label="B" aria-label="  " />)).toEqual([['B Select a date'], ['B']]);
    expect(await both(<DatePicker {...date} label={JSX_LABEL} defaultValue={day} />)).toEqual([['Fruit kind 5 Mar'], ['Fruit kind']]);
    expect(await both(<DatePicker format={() => '3월 5일'} locale="ko-KR" defaultValue={day} />)).toEqual([['날짜 선택 3월 5일'], ['날짜 선택']]);
  });
  it('a JSX label names the panel as it is read (without hidden parts, an image by its alt), kept up to date, already as the panel takes focus', async () => {
    /* the panel's name as focus moves into it */
    let atFocus: string | null = null;
    const seen = (e: FocusEvent) => { const d = (e.target as Element).closest?.('[role=dialog]'); if (d && atFocus === null) atFocus = d.getAttribute('aria-label'); };
    document.addEventListener('focusin', seen);
    render(<DatePicker {...date} label={<b>Start</b>} />);
    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('dialog');
    await waitFor(() => expect(atFocus).toBe('Start'));
    document.removeEventListener('focusin', seen);
    cleanup();
    const { rerender } = render(<DatePicker {...date} label={<>Start<span aria-hidden="true"> *</span> <img alt="date" src="data:," /></>} />);
    fireEvent.click(screen.getByRole('button'));
    await screen.findByRole('dialog');
    expect(names('dialog')).toEqual(['Start date']);
    rerender(<DatePicker {...date} label={<>End<br />date</>} />);
    await waitFor(() => expect(names('dialog')).toEqual(['End date']));
    cleanup();
    expect(await both(<DatePicker {...date} label="  " />)).toEqual([['Select a date'], ['Choose a date']]);
  });
  it('DatePicker: the label stays visible, and the override is read from a hidden span', () => {
    render(<DatePicker {...date} label="B" aria-label={OWN} defaultValue={day} />);
    const [nameId, valueId] = screen.getByRole('button').getAttribute('aria-labelledby')!.split(' ');
    const hidden = document.getElementById(nameId)!;
    expect([document.querySelector('.sg-field__label')!.textContent, hidden.hidden, hidden.textContent, document.getElementById(valueId)!.textContent]).toEqual(['B', true, OWN, '5 Mar']);
  });
  it('DateRangePicker: the name, then the range and its length, or the placeholder', async () => {
    const r = { format: () => 'Nov 1–2', locale: 'en-US', defaultValue: range } as const;
    const [[own], [ownPanel]] = await both(<DateRangePicker {...r} label="B" aria-label={OWN} />);
    expect([own, ownPanel]).toEqual([expect.stringMatching(/^Call to compare \(B\) Nov 1–2 ?2 days$/), OWN]);
    const [[lab], [labPanel]] = await both(<DateRangePicker {...r} label="B" />);
    expect([lab, labPanel]).toEqual([expect.stringMatching(/^B Nov 1–2 ?2 days$/), 'B']);
    expect(await both(<DateRangePicker locale="en-US" />)).toEqual([['Choose dates'], ['Choose dates']]);
    expect(await both(<DateRangePicker locale="ko-KR" />)).toEqual([['기간 선택'], ['기간 선택']]);
    expect(await both(<DateRangePicker locale="en-US" label="B" aria-label="" />)).toEqual([['B Choose dates'], ['B']]);
    expect(await both(<DateRangePicker locale="en-US" label={JSX_LABEL} />)).toEqual([['Fruit kind Choose dates'], ['Fruit kind']]);
  });
  it('TimePicker: the name, then the time or the placeholder', async () => {
    const t = { locale: 'en-US', hour12: false, defaultValue: '09:30' } as const;
    /* the panel's wheels are named groups and spinbuttons: only the dialog is read here */
    expect(await both(<TimePicker {...t} label="B" aria-label={OWN} />)).toEqual([[`${OWN} 09:30`], [OWN]]);
    expect(await both(<TimePicker {...t} label="B" />)).toEqual([['B 09:30'], ['B']]);
    expect(await both(<TimePicker {...t} aria-label={OWN} defaultValue={null} />)).toEqual([[`${OWN} Select a time`], [OWN]]);
    expect(await both(<TimePicker locale="en-US" />)).toEqual([['Select a time'], ['Choose a time']]);
    expect(await both(<TimePicker locale="ko-KR" />)).toEqual([['시간 선택'], ['시간 선택']]);
    expect(await both(<TimePicker {...t} label="B" aria-label=" " />)).toEqual([['B 09:30'], ['B']]);
    expect(await both(<TimePicker {...t} label={JSX_LABEL} />)).toEqual([['Fruit kind 09:30'], ['Fruit kind']]);
  });
});

describe('RadioGroup, TextField and NumberField names (#120)', () => {
  const group = (ui: ReactElement) => { render(ui); const n = names('group'); cleanup(); return n; };
  it('RadioGroup: the override on the fieldset, the legend kept and visible; else the legend', () => {
    const radios = [<Radio key="a" value="a" label="A" />];
    expect(group(<RadioGroup label="B" aria-label={OWN}>{radios}</RadioGroup>)).toEqual([OWN]);
    render(<RadioGroup label="B" aria-label={OWN}>{radios}</RadioGroup>);
    expect(document.querySelector('legend')!.textContent).toBe('B');
    cleanup();
    expect(group(<RadioGroup label="B">{radios}</RadioGroup>)).toEqual(['B']);
    expect(group(<RadioGroup aria-label={OWN}>{radios}</RadioGroup>)).toEqual([OWN]);
    expect(group(<RadioGroup label="B" aria-label="  ">{radios}</RadioGroup>)).toEqual(['B']);
    expect(group(<RadioGroup label={JSX_LABEL}>{radios}</RadioGroup>)).toEqual(['Fruit kind']);
  });
  it('TextField and NumberField: aria-label over label, as a native input', () => {
    render(<><TextField label="B" aria-label={OWN} /><TextField label="A" /><NumberField label="B" aria-label={OWN} /><NumberField label="A" /></>);
    expect([...names('textbox'), ...names('spinbutton')]).toEqual([OWN, 'A', OWN, 'A']);
  });
});

describe('a labelled field inside a shadow root (#120)', () => {
  /* the list and the panel are portalled to document.body, which cannot reference the label */
  const inShadow = async (ui: ReactElement) => {
    const host = document.createElement('div'); document.body.appendChild(host);
    const mount = document.createElement('div'); host.attachShadow({ mode: 'open' }).appendChild(mount);
    const { unmount } = render(ui, { container: mount });
    const [select, date] = mount.querySelectorAll<HTMLButtonElement>('button.sg-select');
    fireEvent.click(select);
    await screen.findByRole('listbox');
    fireEvent.click(date);
    await screen.findByRole('dialog');
    const out = [names('listbox'), names('dialog')];
    unmount(); host.remove();
    return out;
  };
  it('a label still names its portalled list and panel (a JSX label: the panel by its text, the list by the built-in words)', async () => {
    const opts = [{ value: 'a', label: 'Apple' }];
    expect(await inShadow(<><Select label="F" options={opts} /><DatePicker label="B" locale="en-US" /></>)).toEqual([['F'], ['B']]);
    expect(await inShadow(<><Select label={JSX_LABEL} options={opts} /><DatePicker label={JSX_LABEL} locale="en-US" /></>)).toEqual([['Select…'], ['Fruit kind']]);
  });
});
