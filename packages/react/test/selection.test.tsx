import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { Activity, useState } from 'react';
import { Badge, Checkbox, RadioGroup, Radio, ChoiceList, Select, Calendar, DatePicker, Combobox, ColumnChooser, FilterBar, RangeCalendar, ThemeProvider, createTheme, type Column, type RadioProps } from '../src';

describe('Checkbox', () => {
  it('is a real checkbox with a label; toggles and reports', () => {
    const on = vi.fn();
    render(<Checkbox label="동의" onChange={on} />);
    const c = screen.getByRole('checkbox', { name: '동의' }) as HTMLInputElement;
    fireEvent.click(c);
    expect(c.checked).toBe(true); expect(on).toHaveBeenCalledWith(true);
  });
  it('sets the indeterminate DOM property', () => {
    render(<Checkbox label="모두" indeterminate />);
    expect((screen.getByRole('checkbox') as HTMLInputElement).indeterminate).toBe(true);
  });
  it('links its description', () => {
    render(<Checkbox label="약관" description="자세한 내용" />);
    const c = screen.getByRole('checkbox');
    expect(document.getElementById(c.getAttribute('aria-describedby')!)!.textContent).toBe('자세한 내용');
  });
});

describe('a Checkbox\'s error (#811)', () => {
  const box = () => screen.getByRole('checkbox') as HTMLInputElement;
  const text = () => document.querySelector('.sg-check-field__error');
  it('content is the error under the words, outside the label, read after the app\'s and the checkbox\'s own', () => {
    const onChange = vi.fn();
    render(<><span id="more">more</span><Checkbox label="Terms" description="details" error="Accept them" aria-describedby="more" onChange={onChange} /></>);
    expect(screen.getByRole('checkbox', { name: 'Terms', description: 'more details Accept them' })).toBe(box());
    expect([box().getAttribute('aria-invalid'), text()!.textContent, text()!.closest('label')]).toEqual(['true', 'Accept them', null]);
    fireEvent.click(text()!);
    expect([box().checked, onChange.mock.calls]).toEqual([false, []]);
  });
  it('true marks it invalid with no words; an empty string, false, nothing and a 0 are no error; "0" is text', () => {
    const { rerender } = render(<Checkbox label="t" error />);
    expect([box().getAttribute('aria-invalid'), text(), box().hasAttribute('aria-describedby')]).toEqual(['true', null, false]);
    for (const none of ['', false, undefined, null, 0]) {
      rerender(<Checkbox label="t" error={none} />);
      expect([box().hasAttribute('aria-invalid'), text(), box().hasAttribute('aria-describedby')]).toEqual([false, null, false]);
    }
    rerender(<Checkbox label="t" error="0" />);
    expect([box().getAttribute('aria-invalid'), text()!.textContent]).toEqual(['true', '0']);
  });
  it('the app\'s own aria-invalid stands, true or false, and one left undefined takes nothing away', () => {
    const { rerender } = render(<Checkbox label="t" aria-invalid={false} />);
    expect(box().getAttribute('aria-invalid')).toBe('false');
    rerender(<Checkbox label="t" aria-invalid />); expect(box().getAttribute('aria-invalid')).toBe('true');
    rerender(<Checkbox label="t" error="e" aria-invalid="false" />); expect(box().getAttribute('aria-invalid')).toBe('false');
    rerender(<Checkbox label="t" error="e" aria-invalid={undefined} />); expect(box().getAttribute('aria-invalid')).toBe('true');
  });
  it('coming and going, it keeps the same input: the focus, and the click that clears it', () => {
    function App() {
      const [agreed, setAgreed] = useState(false);
      return <Checkbox label="t" checked={agreed} onChange={setAgreed} error={agreed ? undefined : 'e'} />;
    }
    render(<App />);
    const was = box(); act(() => was.focus());
    fireEvent.click(was);
    expect([box(), document.activeElement, was.checked, text()]).toEqual([was, was, true, null]);
    fireEvent.click(was);
    expect([box(), document.activeElement, text()!.textContent]).toEqual([was, was, 'e']);
  });
  it('says nothing of its own for a required one left empty: that is the browser\'s', () => {
    render(<form><Checkbox label="t" required /></form>);
    act(() => { document.querySelector('form')!.reportValidity(); });
    expect([box().hasAttribute('aria-invalid'), text(), box().validity.customError, box().validity.valueMissing]).toEqual([false, null, false, true]);
  });
});

/* the <label> around the input names it by all its text, the description too, unless it points to the label's (#811) */
describe.each([
  ['checkbox', Checkbox],
  ['radio', (p: Omit<RadioProps, 'value'>) => <RadioGroup label="수단"><Radio value="a" {...p} /></RadioGroup>],
] as const)('the name of a %s', (role, Choice) => {
  const at = () => screen.getByRole(role);
  it('is its label alone, with the description its description only', () => {
    render(<Choice label="약관" description="자세한 내용" />);
    expect(screen.getByRole(role, { name: '약관', description: '자세한 내용' })).toBe(at());
    fireEvent.click(screen.getByText('자세한 내용'));
    expect((at() as HTMLInputElement).checked).toBe(true);
  });
  it('is the app\'s aria-labelledby, then its aria-label, then the label; a blank one is none', () => {
    const { rerender } = render(<Choice label="B" description="설명" aria-label="비교할 호출 B" />);
    expect(screen.getByRole(role, { name: '비교할 호출 B', description: '설명' })).toBeTruthy();
    rerender(<><span id="own">앱의 이름 B</span><Choice label="B" description="설명" aria-label="비교할 호출 B" aria-labelledby="own" /></>);
    expect(screen.getByRole(role, { name: '앱의 이름 B' })).toBeTruthy();
    rerender(<Choice label="B" description="설명" aria-label=" " aria-labelledby="" />);
    expect(screen.getByRole(role, { name: 'B' })).toBeTruthy();
    expect(at().hasAttribute('aria-label')).toBe(false);
    rerender(<Choice aria-label="이름" description="설명" />);
    expect(screen.getByRole(role, { name: '이름', description: '설명' })).toBeTruthy();
  });
  it('named by a <label for> of the app\'s: with the description, as the browser reads every label; an aria-labelledby at that label is the name alone (#853)', () => {
    const { rerender } = render(<><label htmlFor="c" id="app">앱의 이름</label><Choice id="c" description="설명" /></>);
    expect(screen.getByRole(role, { name: '앱의 이름 설명', description: '설명' })).toBe(at());
    rerender(<><label htmlFor="c" id="app">앱의 이름</label><Choice id="c" description="설명" aria-labelledby="app" /></>);
    expect(screen.getByRole(role, { name: '앱의 이름', description: '설명' })).toBe(at());
    fireEvent.click(screen.getByText('앱의 이름'));
    expect((at() as HTMLInputElement).checked).toBe(true);
  });
  it('counts a 0 as the text it is, in the label and in the description, and nothing React draws as nothing', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender, container } = render(<Choice label={0} description="설명" />);
    expect(screen.getByRole(role, { name: '0', description: '설명' })).toBe(at());
    rerender(<Choice label="B" description={0} />);
    expect(screen.getByRole(role, { name: 'B', description: '0' })).toBe(at());
    expect([...container.querySelectorAll('.sg-check__text > *')].map((n) => n.textContent)).toEqual(['B', '0']);
    rerender(<Choice label="B" description="" />);
    expect([at().hasAttribute('aria-labelledby'), at().hasAttribute('aria-describedby'), container.querySelectorAll('.sg-check__text > *').length]).toEqual([false, false, 1]);
    rerender(<Choice label={false} description="" aria-label="이름" />);
    expect(container.querySelector('.sg-check__text')).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
  it('keeps the app\'s aria-describedby beside its own description', () => {
    render(<><span id="more">더 보기</span><Choice label="B" description="설명" aria-describedby="more" /></>);
    expect(screen.getByRole(role, { name: 'B', description: '더 보기 설명' })).toBe(at());
  });
  it('stays the native one where there is nothing to leave out: a label alone, or a description alone', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { rerender } = render(<Choice label="약관" />);
    expect(screen.getByRole(role, { name: '약관' }).hasAttribute('aria-labelledby')).toBe(false);
    rerender(<Choice description="설명" />);
    expect(screen.getByRole(role, { name: '설명' }).hasAttribute('aria-labelledby')).toBe(false);
    rerender(<Choice label=" " description="설명" />);
    expect(screen.getByRole(role, { name: '설명' })).toBeTruthy();
    warn.mockRestore();
  });
});

describe('RadioGroup', () => {
  it('shares one name, reflects the value and changes on click; disabled radios are disabled', () => {
    const on = vi.fn();
    render(<RadioGroup label="수단" defaultValue="a" onChange={on}><Radio value="a" label="A" /><Radio value="b" label="B" /><Radio value="c" label="C" disabled /></RadioGroup>);
    const [a, b, c] = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(a.name).toBe(b.name); expect(a.checked).toBe(true);
    fireEvent.click(b); expect(b.checked).toBe(true); expect(on).toHaveBeenCalledWith('b');
    expect(c.disabled).toBe(true);
    expect(screen.getByRole('group', { name: '수단' })).toBeTruthy();
  });
});

describe('ChoiceList', () => {
  describe('columns, density and variant (#564)', () => {
    const opts = ['a', 'b', 'c', 'd'].map((v) => ({ value: v, label: v.toUpperCase() }));
    it('left out: the list as before; columns, density and cells add their classes, and the column count', () => {
      const { rerender } = render(<ChoiceList aria-label="p" options={opts} />);
      const list = screen.getByRole('radiogroup');
      expect(list.className).toBe('sg-list sg-choice-list');
      expect(list.style.getPropertyValue('--_cols')).toBe('');
      rerender(<ChoiceList aria-label="p" options={opts} columns={3} density="compact" variant="cells" style={{ color: 'red' }} />);
      expect(list.className).toBe('sg-list sg-choice-list sg-list--compact sg-choice-list--columns sg-choice-list--cells');
      expect(list.style.getPropertyValue('--_cols')).toBe('3');
      expect(list.style.color).toBe('red');
      rerender(<ChoiceList aria-label="p" options={opts} variant="cells" />);
      expect(list.className).toBe('sg-list sg-choice-list sg-choice-list--cells');
    });
    it('columns that is not a whole number of at least 1 is one column', () => {
      for (const c of [0, -2, 2.5, Number.NaN, Infinity]) {
        const { unmount } = render(<ChoiceList aria-label="p" options={opts} columns={c} />);
        expect(screen.getByRole('radiogroup').classList.contains('sg-choice-list--columns')).toBe(false);
        unmount();
      }
    });
    it('in columns every arrow moves in reading order: Down from the first goes to the second', () => {
      render(<ChoiceList aria-label="p" defaultValue="a" options={opts} columns={2} />);
      const radios = screen.getAllByRole('radio');
      radios[0].focus();
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowDown' });
      expect(document.activeElement).toBe(radios[1]);
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' });
      expect(document.activeElement).toBe(radios[2]);
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowUp' });
      expect(document.activeElement).toBe(radios[1]);
    });
    it('right to left, the left and right arrows swap; up and down do not', () => {
      render(<div dir="rtl" style={{ direction: 'rtl' }}><ChoiceList aria-label="p" defaultValue="b" options={opts} style={{ direction: 'rtl' }} /></div>);
      const radios = screen.getAllByRole('radio');
      radios[1].focus();
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowLeft' });
      expect(document.activeElement).toBe(radios[2]);
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' });
      expect(document.activeElement).toBe(radios[1]);
      fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowDown' });
      expect(document.activeElement).toBe(radios[2]);
    });
  });
  it('single: a radiogroup with roving tab stop; arrows move and select, skipping disabled', () => {
    render(<ChoiceList aria-label="모드" defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B', disabled: true }, { value: 'c', label: 'C' }]} />);
    const radios = screen.getAllByRole('radio');
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1]);
    radios[0].focus();
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowDown' });
    expect(radios[2].getAttribute('aria-checked')).toBe('true');
    expect(document.activeElement).toBe(radios[2]);
  });
  it('multiple: checkboxes that toggle independently', () => {
    const on = vi.fn();
    render(<ChoiceList multiple aria-label="알림" defaultValue={['a']} onChange={on} options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} />);
    const boxes = screen.getAllByRole('checkbox');
    fireEvent.click(boxes[1]);
    expect(on).toHaveBeenLastCalledWith(['a', 'b']);
    fireEvent.click(boxes[0]);
    expect(on).toHaveBeenLastCalledWith(['b']);
  });
  it('the title names an option; the description and the trailing slot describe it, in that order (#125)', () => {
    render(<ChoiceList aria-label="경로" defaultValue="a" options={[
      { value: 'a', label: '도보', description: '계단 포함', trailing: '48분' },
      { value: 'b', label: '자전거', trailing: 0 },
      { value: 'c', label: '배', trailing: '준비 중', disabled: true },
      { value: 'd', label: '버스', description: '', trailing: '' },
      { value: 'e', label: '택시', description: 0, trailing: <Badge dot label="준비 중" /> },
    ]} />);
    const [a, b, c, d] = screen.getAllByRole('radio');
    expect(screen.getByRole('radio', { name: '도보' })).toBe(a);
    const desc = (el: HTMLElement) => el.getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!.textContent);
    expect(desc(a)).toEqual(['계단 포함', '48분']);
    expect(desc(b)).toEqual(['0']);   /* a visible 0 is content */
    expect(screen.getByRole('radio', { name: '배' })).toBe(c);
    expect(desc(c)).toEqual(['준비 중']);
    expect(d.hasAttribute('aria-describedby')).toBe(false);
    expect(d.querySelector('.sg-list-item__trailing')).toBeNull();
    /* the computed description: a visible 0 counts. A dot Badge is referenced as an image named by its label (the
       browser reads that label; jsdom's description computation leaves an aria-label in a referenced subtree out) */
    expect(screen.getByRole('radio', { name: '도보', description: '계단 포함 48분' })).toBe(a);
    const [zero, dot] = screen.getByRole('radio', { name: '택시' }).getAttribute('aria-describedby')!.split(' ').map((id) => document.getElementById(id)!);
    expect(zero.textContent).toBe('0');
    expect(dot.querySelector('[role="img"]')!.getAttribute('aria-label')).toBe('준비 중');
    /* trailing comes after the text and before the check */
    expect([...a.children].map((e) => e.getAttribute('class'))).toEqual(['sg-list-item__text', 'sg-list-item__trailing', 'sg-choice__check']);
  });
  it('arrow keys still move and select across rows with trailing content', () => {
    render(<ChoiceList aria-label="경로" defaultValue="a" options={[{ value: 'a', label: 'A', trailing: '1' }, { value: 'b', label: 'B', trailing: '2', disabled: true }, { value: 'c', label: 'C', trailing: '3' }]} />);
    const radios = screen.getAllByRole('radio');
    radios[0].focus();
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowDown' });
    expect(document.activeElement).toBe(radios[2]);
    expect(radios[2].getAttribute('aria-checked')).toBe('true');
  });
  it('plainIcon draws the icon without a tile and ignores tileColor; the default keeps the tile', () => {
    render(<ChoiceList multiple aria-label="아이콘" options={[
      { value: 'a', label: 'A', icon: <svg />, plainIcon: true, tileColor: 'red' },
      { value: 'b', label: 'B', icon: <svg />, tileColor: 'red' },
      { value: 'c', label: 'C', plainIcon: true },
    ]} />);
    const [a, b, c] = screen.getAllByRole('checkbox');
    const lead = (el: HTMLElement) => el.querySelector<HTMLElement>('.sg-list-item__leading');
    expect(lead(a)!.className).toBe('sg-list-item__leading sg-list-item__leading--plain');
    expect(lead(a)!.style.getPropertyValue('--_tile')).toBe('');
    expect(lead(b)!.className).toBe('sg-list-item__leading');
    expect(lead(b)!.style.getPropertyValue('--_tile')).toBe('red');
    expect(lead(c)).toBeNull();   /* plainIcon without an icon draws nothing */
    expect(a.closest('.sg-list-row')!.getAttribute('data-has-leading')).toBe('true');
  });
});

describe('Select', () => {
  const opts = [{ value: 'apple', label: 'Apple' }, { value: 'banana', label: 'Banana', disabled: true }, { value: 'cherry', label: 'Cherry' }, { value: 'cocoa', label: 'Cocoa' }];
  /* #355: the option the keys moved to carries the focus ring (data-active="keys"); one the pointer moved to, opened by
     the pointer or clicked, has the fill alone (data-active="") */
  it('marks the active option as the keys\' or the pointer\'s', async () => {
    render(<Select aria-label="과일" options={opts} />);
    const cb = screen.getByRole('combobox', { name: '과일' });
    const act0 = () => document.getElementById(cb.getAttribute('aria-activedescendant')!)!;
    cb.focus();
    fireEvent.keyDown(cb, { key: 'ArrowDown' });
    await screen.findByRole('listbox');
    expect(act0().getAttribute('data-active')).toBe('keys');
    const cherry = screen.getByRole('option', { name: /Cherry/ });
    fireEvent.pointerMove(cherry);
    expect(act0()).toBe(cherry); expect(cherry.getAttribute('data-active')).toBe('');
    fireEvent.keyDown(cb, { key: 'ArrowDown' });
    expect(act0().getAttribute('data-active')).toBe('keys');
    fireEvent.keyDown(cb, { key: 'Escape' }); act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(cb.getAttribute('aria-expanded')).toBe('false'));
    /* a key that left the list closed (a search that found nothing) does not mark a pointer opening */
    fireEvent.keyDown(cb, { key: 'z' });
    fireEvent.click(cb);
    await screen.findByRole('listbox');
    expect(act0().getAttribute('data-active')).toBe('');
  });
  it('is a combobox that opens a listbox with ↓, moves with arrows (skipping disabled) and chooses with Enter', async () => {
    const on = vi.fn();
    render(<Select aria-label="과일" options={opts} onChange={on} />);
    const cb = screen.getByRole('combobox', { name: '과일' });
    expect(cb.getAttribute('aria-expanded')).toBe('false');
    cb.focus();
    fireEvent.keyDown(cb, { key: 'ArrowDown' });
    const lb = await screen.findByRole('listbox');
    expect(cb.getAttribute('aria-expanded')).toBe('true');
    expect(cb.getAttribute('aria-controls')).toBe(lb.id);
    /* the box that scrolls is the list the button controls (#858) */
    expect(lb.matches('.sg-listbox > [data-sg-content]')).toBe(true);
    expect(document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent).toContain('Apple');
    fireEvent.keyDown(cb, { key: 'ArrowDown' });
    expect(document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent).toContain('Cherry');
    fireEvent.keyDown(cb, { key: 'Enter' });
    expect(on).toHaveBeenCalledWith('cherry');
    expect(cb.textContent).toContain('Cherry');
    expect(document.activeElement).toBe(cb);
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
  });
  it('describes itself only by help text it shows (the filter pill shows none)', () => {
    const { rerender } = render(<Select label="과일" options={opts} helperText="하나만" error="골라 주세요" />);
    const field = screen.getByRole('combobox', { name: /과일/ });
    expect(document.getElementById(field.getAttribute('aria-describedby')!)!.textContent).toBe('골라 주세요');
    rerender(<Select variant="filter" label="과일" options={opts} helperText="하나만" error="골라 주세요" />);
    const pill = screen.getByRole('combobox', { name: /과일/ });
    expect(pill.hasAttribute('aria-describedby')).toBe(false);
    expect(pill.getAttribute('aria-invalid')).toBe('true');
  });
  it('the filter pill ends a long value in an ellipsis and keeps it whole in its text and the list (#119)', async () => {
    const { readFileSync } = await vi.importActual<{ readFileSync: (path: string, encoding: string) => string }>('node:fs');
    /* jsdom lays nothing out: the stylesheet must let the value shrink (to the field's ellipsis) and keep the pill in its box */
    const css = readFileSync(decodeURIComponent(new URL('../../core/styles/selection.css', import.meta.url).pathname.replace(/^\/@fs/, '')), 'utf8');
    const rule = (sel: string) => css.match(new RegExp(`^${sel.replace(/[.[\]]/g, '\\$&')} \\{([^}]*)\\}`, 'm'))?.[1] ?? '';
    expect(rule('.sg-select--filter .sg-select__value')).toMatch(/flex: 0 1 auto;/);
    expect(rule('.sg-select__value')).toMatch(/min-width: 0;/);
    expect(rule('.sg-select__value > span')).toMatch(/text-overflow: ellipsis;/);
    expect(rule('.sg-select--filter')).toMatch(/max-width: 100%;/);
    /* the value's text is never cut: the pill, which screen readers read, and the option keep all of it */
    const long = 'Turn 3 · compare the second quarter with the one before and explain';
    render(<Select variant="filter" label="Turn" value="t3" options={[{ value: 't1', label: 'Turn 1' }, { value: 't3', label: long }]} />);
    const pill = screen.getByRole('combobox', { name: /^Turn/ });
    expect(pill.querySelector('.sg-select__value')!.textContent).toBe(long);
    fireEvent.click(pill);
    expect((await screen.findByRole('option', { name: long })).textContent).toBe(long);
  });
  it('type-to-select: typing opens at the match; repeating a letter cycles', async () => {
    render(<Select aria-label="과일" options={opts} />);
    const cb = screen.getByRole('combobox');
    fireEvent.keyDown(cb, { key: 'c' });
    await screen.findByRole('listbox');
    expect(document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent).toContain('Cherry');
    fireEvent.keyDown(cb, { key: 'c' });
    expect(document.getElementById(cb.getAttribute('aria-activedescendant')!)!.textContent).toContain('Cocoa');
  });
  it('Escape closes without changing; a click on an option chooses; the hidden input submits the value', async () => {
    const { container } = render(<Select aria-label="과일" options={opts} defaultValue="apple" name="fruit" />);
    const cb = screen.getByRole('combobox');
    fireEvent.click(cb);
    await screen.findByRole('listbox');
    act(() => { fireEvent.keyDown(document, { key: 'Escape' }); });
    await waitFor(() => expect(screen.queryByRole('listbox')).toBeNull());
    expect(cb.textContent).toContain('Apple');
    fireEvent.click(cb);
    fireEvent.click(await screen.findByRole('option', { name: 'Cocoa' }));
    expect((container.querySelector('input[name=fruit]') as HTMLInputElement).value).toBe('cocoa');
  });
  it('a disabled option cannot be chosen by click', async () => {
    const on = vi.fn();
    render(<Select aria-label="과일" options={opts} onChange={on} />);
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Banana' }));
    expect(on).not.toHaveBeenCalled();
  });
});

describe('Calendar', () => {
  const d = (y: number, m: number, day: number) => new Date(y, m - 1, day, 12);
  it('arrows move a day / a week, PageDown a month, Enter chooses', () => {
    const on = vi.fn();
    render(<Calendar defaultValue={d(2026, 1, 31)} onChange={on} locale="en-US" aria-label="cal" />);
    const grid = screen.getByRole('grid');
    const focused = () => grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')!.dataset.date;
    expect(focused()).toBe('2026-01-31');
    fireEvent.keyDown(grid, { key: 'ArrowRight' }); expect(focused()).toBe('2026-02-01');
    fireEvent.keyDown(grid, { key: 'ArrowUp' }); expect(focused()).toBe('2026-01-25');
    fireEvent.keyDown(grid, { key: 'PageDown' }); expect(focused()).toBe('2026-02-25');
    fireEvent.keyDown(grid, { key: 'Enter' });
    expect(on).toHaveBeenCalledWith(d(2026, 2, 25));
    expect(screen.getByRole('heading').textContent).toContain('February');
  });
  /* picked from the month grid with the 31st focused: the focus goes to the shorter month's last day, not back to the
     31st of the month before (still shown in the new month's first row) by a frame reading an older render (#89) */
  it('picking a shorter month from the month grid focuses its last day', async () => {
    render(<Calendar defaultValue={d(2026, 3, 31)} locale="en-US" aria-label="cal" />);
    fireEvent.click(screen.getByRole('button', { name: /Choose a month/ }));
    fireEvent.click(screen.getByRole('option', { name: /April/ }));
    for (let i = 0; i < 3; i++) await act(() => new Promise<void>((r) => requestAnimationFrame(() => r())));
    expect((document.activeElement as HTMLElement | null)?.dataset.date).toBe('2026-04-30');
    expect(screen.getByRole('grid').querySelector<HTMLButtonElement>('button[tabindex="0"]')!.dataset.date).toBe('2026-04-30');
  });
  it('clamps the day when a month is shorter (Jan 31 + 1 month → Feb 28)', () => {
    render(<Calendar defaultValue={d(2026, 1, 31)} locale="en-US" />);
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'PageDown' });
    expect(grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')!.dataset.date).toBe('2026-02-28');
  });
  it('keyboard movement stays inside min / max', () => {
    render(<Calendar defaultValue={d(2026, 3, 18)} min={d(2026, 3, 5)} max={d(2026, 3, 20)} locale="en-US" />);
    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    expect(grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')!.dataset.date).toBe('2026-03-20');
    fireEvent.keyDown(grid, { key: 'PageUp' });
    expect(grid.querySelector<HTMLButtonElement>('button[tabindex="0"]')!.dataset.date).toBe('2026-03-05');
  });
  it('a key pressed against min leaves focus where it goes next', async () => {
    render(<Calendar defaultValue={d(2026, 3, 5)} min={d(2026, 3, 5)} locale="en-US" />);
    const grid = screen.getByRole('grid');
    grid.querySelector<HTMLButtonElement>('[data-date="2026-03-05"]')!.focus();
    fireEvent.keyDown(grid, { key: 'ArrowLeft' });
    await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => r())); });
    expect(document.activeElement).toBe(grid.querySelector('[data-date="2026-03-05"]'));
    /* the press changed nothing; the next month's button keeps focus when it is used */
    const next = screen.getByRole('button', { name: 'Next month' });
    next.focus();
    fireEvent.click(next);
    /* after the frame a refocus would be queued in */
    await act(async () => { await new Promise<void>((r) => requestAnimationFrame(() => r())); });
    expect(screen.getByRole('heading').textContent).toBe('April 2026');
    expect(document.activeElement).toBe(next);
  });
  it('min / max / isDateDisabled disable days and they cannot be chosen', () => {
    const on = vi.fn();
    render(<Calendar defaultValue={d(2026, 3, 10)} min={d(2026, 3, 5)} max={d(2026, 3, 20)} isDateDisabled={(x) => x.getDate() === 12} onChange={on} locale="en-US" />);
    const btn = (iso: string) => document.querySelector<HTMLButtonElement>(`[data-date="${iso}"]`)!;
    expect(btn('2026-03-04').getAttribute('aria-disabled')).toBe('true');
    expect(btn('2026-03-21').getAttribute('aria-disabled')).toBe('true');
    expect(btn('2026-03-12').getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(btn('2026-03-12')); expect(on).not.toHaveBeenCalled();
    fireEvent.click(btn('2026-03-11')); expect(on).toHaveBeenCalledWith(d(2026, 3, 11));
  });
  it('marks today and the selection for assistive technology', () => {
    const today = new Date();
    render(<Calendar defaultValue={today} locale="en-US" />);
    const cur = document.querySelector('[aria-current="date"]')!;
    expect(cur.getAttribute('aria-pressed')).toBe('true');
    expect(cur.closest('td')!.getAttribute('aria-selected')).toBe('true');
  });
});

/* the range band's tint follows the preview on a spring; an end picked while that spring still runs is a committed
   range, and the band is painted as one (soft), not left with the preview's faint tint once the spring settles (#94) */
describe('RangeCalendar band', () => {
  it('an end picked while the preview tint is still moving is painted as a committed range', () => {
    const frames: FrameRequestCallback[] = [];
    let t = performance.now();
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 16; for (const cb of frames.splice(0)) cb(t); } };
    try {
      const { container } = render(<ThemeProvider theme={createTheme({ reduceMotion: false })}>
        <RangeCalendar aria-label="stay" defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></ThemeProvider>);
      const day = (iso: string) => container.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
      const kinds = () => [...container.querySelectorAll<HTMLElement>('.sg-calendar__seg')].filter((e) => e.style.display === 'block').map((e) => e.dataset.kind);
      act(() => { fireEvent.click(day('2026-01-05')); });
      act(() => { fireEvent.mouseEnter(day('2026-01-20')); });
      act(() => { step(2); });   /* the preview's head is on its way */
      expect(kinds()).toContain('faint');
      act(() => { fireEvent.click(day('2026-01-20')); });
      act(() => { for (let i = 0; i < 200 && frames.length; i++) step(); });
      expect(kinds().length).toBeGreaterThan(0);
      expect(new Set(kinds())).toEqual(new Set(['soft']));
    } finally { raf.mockRestore(); caf.mockRestore(); }
  });
  it('a preview left for the month grid mid-spring stops painting the grid it left', () => {
    const frames: FrameRequestCallback[] = [];
    let t = performance.now();
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 16; for (const cb of frames.splice(0)) cb(t); } };
    try {
      const { container } = render(<ThemeProvider theme={createTheme({ reduceMotion: false })}>
        <RangeCalendar aria-label="stay" defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></ThemeProvider>);
      const day = (iso: string) => container.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
      act(() => { fireEvent.click(day('2026-01-05')); });
      act(() => { fireEvent.mouseEnter(day('2026-01-20')); });
      act(() => { step(2); });
      const segs = [...container.querySelectorAll<HTMLElement>('.sg-calendar__seg')];
      act(() => { fireEvent.click(screen.getByRole('button', { name: /Choose a month/ })); });
      expect(container.querySelector('.sg-calendar__seg')).toBeNull();
      const before = segs.map((e) => e.getAttribute('style'));
      act(() => { for (let i = 0; i < 50; i++) step(); });
      expect(segs.map((e) => e.getAttribute('style'))).toEqual(before);   /* the detached ones are not painted */
    } finally { raf.mockRestore(); caf.mockRestore(); }
  });
  it('hidden by Activity mid-spring and shown again, an end picked then is painted as committed', () => {
    const frames: FrameRequestCallback[] = [];
    let t = performance.now();
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 16; for (const cb of frames.splice(0)) cb(t); } };
    try {
      const view = (mode: 'visible' | 'hidden') => <ThemeProvider theme={createTheme({ reduceMotion: false })}><Activity mode={mode}>
        <RangeCalendar aria-label="stay" defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></Activity></ThemeProvider>;
      const { container, rerender } = render(view('visible'));
      const day = (iso: string) => container.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
      const kinds = () => [...container.querySelectorAll<HTMLElement>('.sg-calendar__seg')].filter((e) => e.style.display === 'block').map((e) => e.dataset.kind);
      act(() => { fireEvent.click(day('2026-01-05')); });
      act(() => { fireEvent.mouseEnter(day('2026-01-20')); });
      act(() => { step(2); });
      act(() => { rerender(view('hidden')); });
      frames.length = 0;   /* the hide cancelled the frame loop */
      act(() => { rerender(view('visible')); });
      act(() => { fireEvent.click(day('2026-01-20')); });
      act(() => { for (let i = 0; i < 200 && frames.length; i++) step(); });
      expect(kinds().length).toBeGreaterThan(0);
      expect(new Set(kinds())).toEqual(new Set(['soft']));
    } finally { raf.mockRestore(); caf.mockRestore(); }
  });
});

/* the band is drawn in pixels measured from the grid: when the grid's geometry changes (the week's first day, or the
   cells' width), the band is drawn in the new geometry at once; reduced motion switched on mid-spring ends the
   spring (#108) */
describe('RangeCalendar band geometry (#108)', () => {
  const RANGE = { start: new Date(2026, 0, 6, 12), end: new Date(2026, 0, 22, 12) };
  const painted = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>('.sg-calendar__seg')].filter((e) => e.style.display === 'block')
    .map((e) => [e.dataset.kind, e.style.transform, e.style.width].join(' '));
  const frameLoop = () => {
    const frames: FrameRequestCallback[] = [];
    let t = performance.now();
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
    const caf = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const step = (n = 1) => { for (let i = 0; i < n; i++) { t += 16; for (const cb of frames.splice(0)) cb(t); } };
    return { frames, step, restore: () => { raf.mockRestore(); caf.mockRestore(); } };
  };
  const view = (week: 0 | 1) => <ThemeProvider theme={createTheme({ reduceMotion: false })}>
    <RangeCalendar aria-label="stay" value={RANGE} weekStartsOn={week} defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></ThemeProvider>;
  it('a committed range follows a change of the first day of the week', () => {
    const f = frameLoop();
    try {
      const fresh = render(view(1)); const want = painted(fresh.container); fresh.unmount();
      const { container, rerender } = render(view(0));
      const before = painted(container);
      expect(before).not.toEqual(want);
      act(() => { rerender(view(1)); });
      expect(painted(container)).toEqual(want);   /* at once, not after a spring from the old columns */
      act(() => { for (let i = 0; i < 200 && f.frames.length; i++) f.step(); });
      expect(painted(container)).toEqual(want);
    } finally { f.restore(); }
  });
  it('a resize that changes the cells\' width draws the band in the new width, also mid-spring', () => {
    const f = frameLoop();
    let cw = 40;
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'TD' ? cw : 0; });
    /* observers of the table or its body, as long as they are connected */
    const seen = new Set<{ cb: ResizeObserverCallback; on: Element[] }>();
    const RO = globalThis.ResizeObserver;
    (globalThis as any).ResizeObserver = class { o: { cb: ResizeObserverCallback; on: Element[] }; constructor(cb: ResizeObserverCallback) { this.o = { cb, on: [] }; seen.add(this.o); } observe(el: Element) { this.o.on.push(el); } unobserve() {} disconnect() { seen.delete(this.o); } };
    const resize = (grid: Element) => { for (const o of seen) if (o.on.some((el) => el === grid || el.parentElement === grid)) o.cb([], {} as ResizeObserver); };
    try {
      cw = 36; const fresh = render(view(0)); const want = painted(fresh.container); fresh.unmount();
      cw = 40; seen.clear();
      const { container } = render(<ThemeProvider theme={createTheme({ reduceMotion: false })}>
        <RangeCalendar aria-label="stay" defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></ThemeProvider>);
      const day = (iso: string) => container.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
      act(() => { fireEvent.click(day('2026-01-06')); });
      act(() => { fireEvent.mouseEnter(day('2026-01-22')); });
      act(() => { f.step(2); });   /* the preview's head is on its way, in 40 px cells */
      act(() => { fireEvent.click(day('2026-01-22')); });
      act(() => { f.step(1); });
      expect(painted(container)).not.toEqual(want);
      cw = 36;
      act(() => { resize(container.querySelector('.sg-calendar__grid')!); });
      expect(painted(container)).toEqual(want);
      act(() => { for (let i = 0; i < 200 && f.frames.length; i++) f.step(); });
      expect(painted(container)).toEqual(want);
    } finally { f.restore(); width.mockRestore(); (globalThis as any).ResizeObserver = RO; }
  });
  it('an end picked as the grid changes still opens its face', () => {
    const f = frameLoop();
    let cw = 40;
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.tagName === 'TD' ? cw : 0; });
    const anim = vi.spyOn(Element.prototype, 'animate');
    try {
      const { container } = render(<ThemeProvider theme={createTheme({ reduceMotion: false })}>
        <RangeCalendar aria-label="stay" defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></ThemeProvider>);
      const day = (iso: string) => container.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
      act(() => { fireEvent.click(day('2026-01-06')); });
      anim.mockClear();
      cw = 36;   /* resized, and the end picked before the observer's render */
      act(() => { fireEvent.click(day('2026-01-22')); });
      expect(anim.mock.contexts).toContain(container.querySelector('[data-date="2026-01-22"] .sg-day__face'));
    } finally { f.restore(); width.mockRestore(); anim.mockRestore(); }
  });
  it('reduced motion switched on mid-spring puts the head where it is going in the next frame', () => {
    const f = frameLoop();
    try {
      const fresh = render(view(0)); const want = painted(fresh.container); fresh.unmount();
      const { container } = render(<ThemeProvider theme={createTheme({ reduceMotion: false })}>
        <RangeCalendar aria-label="stay" defaultMonth={new Date(2026, 0, 1, 12)} locale="en-US" /></ThemeProvider>);
      const day = (iso: string) => container.querySelector<HTMLElement>(`[data-date="${iso}"]`)!;
      act(() => { fireEvent.click(day('2026-01-06')); });
      act(() => { fireEvent.mouseEnter(day('2026-01-22')); });
      act(() => { fireEvent.click(day('2026-01-22')); });
      act(() => { f.step(2); });
      expect(painted(container)).not.toEqual(want);
      /* a scope (or the system) turns it on, with no render of the calendar */
      container.querySelector('[data-sg-reduce-motion]')!.setAttribute('data-sg-reduce-motion', 'true');
      act(() => { f.step(1); });
      expect(painted(container)).toEqual(want);
      expect(f.frames.length).toBe(0);
    } finally { f.restore(); }
  });
});

describe('DatePicker', () => {
  it('opens a calendar dialog; choosing a day closes it and writes the date', async () => {
    function T() { const [v, setV] = useState<Date | null>(null); return <DatePicker label="방문일" value={v} onChange={setV} locale="en-US" format={(x) => `${x.getMonth() + 1}/${x.getDate()}`} name="visit" />; }
    const { container } = render(<T />);
    const trigger = screen.getByRole('button', { name: /방문일/ });
    fireEvent.click(trigger);
    const dlg = await screen.findByRole('dialog');
    const target = dlg.querySelector<HTMLButtonElement>('.sg-day:not([data-outside]):not([aria-disabled="true"])')!;
    fireEvent.click(target);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    const iso = target.dataset.date!;
    const [, m, dd] = iso.split('-').map(Number);
    expect(trigger.textContent).toContain(`${m}/${dd}`);
    expect((container.querySelector('input[name=visit]') as HTMLInputElement).value).toBe(iso);
  });
});

describe('Combobox multiple', () => {
  const opts = [{ value: 'a', label: 'Aurora' }, { value: 'b', label: 'Borealis' }, { value: 'c', label: 'Cirrus' }];
  function M() { const [v, setV] = useState<string[]>(['a']); return <><Combobox multiple label="공급사" options={opts} value={v} onChange={setV} name="vendor" /><output>{v.join(',')}</output></>; }
  it('chips, toggling keeps the list open and clears the search, Backspace removes the last, a multi-select listbox', () => {
    const { container } = render(<M />);
    const input = screen.getByRole('combobox', { name: '공급사' });
    expect(container.querySelector('.sg-combobox__chip')!.textContent).toBe('Aurora');
    fireEvent.change(input, { target: { value: 'cir' } });
    expect(screen.getByRole('listbox').getAttribute('aria-multiselectable')).toBe('true');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(document.querySelector('output')!.textContent).toBe('a,c');
    expect((input as HTMLInputElement).value).toBe('');
    expect(screen.getAllByRole('option')).toHaveLength(3);
    expect(screen.getByRole('option', { name: /Cirrus/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('option', { name: /Aurora/ }));
    expect(document.querySelector('output')!.textContent).toBe('c');
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.keyDown(input, { key: 'Backspace' });
    expect(document.querySelector('output')!.textContent).toBe('');
    expect(container.querySelectorAll('input[name=vendor]')).toHaveLength(0);
  });
});

describe('Combobox maxChips', () => {
  it('more chosen than maxChips: a count stands in for the chips; the description still names them all', () => {
    const { container } = render(<Combobox multiple aria-label="공급사" maxChips={1} labels={{ count: (n) => `공급사 ${n}곳` }} defaultValue={['a', 'b', 'c']}
      options={[{ value: 'a', label: 'Aurora' }, { value: 'b', label: 'Borealis' }, { value: 'c', label: 'Cirrus' }]} />);
    expect(container.querySelectorAll('.sg-combobox__chip')).toHaveLength(0);
    expect(container.querySelector('.sg-combobox__count')!.textContent).toBe('공급사 3곳');
    const desc = screen.getByRole('combobox').getAttribute('aria-describedby')!;
    expect(document.getElementById(desc)!.textContent).toBe('Aurora, Borealis, Cirrus');
  });
  it('in a FilterBar, chips that do not fit on the line give way to the count, and come back with room (#610 R-125)', () => {
    let room = 150;
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-combobox__values') ? room : 0; });
    const options = ['a', 'b', 'c'].map((v) => ({ value: v, label: v }));
    const ui = (value: string[], bar = true) => { const c = <Combobox multiple aria-label="x" value={value} onChange={() => {}} options={options} />; return bar ? <FilterBar aria-label="f" count={0} onClear={() => {}}>{c}</FilterBar> : c; };
    const { container, rerender, unmount } = render(ui(['a', 'b', 'c']));
    const shown = () => [container.querySelectorAll('.sg-combobox__chip').length, container.querySelector('.sg-combobox__count') !== null];
    expect(shown()).toEqual([0, true]);
    rerender(ui(['a', 'b']));   /* 2 × 54 + 16 = 124 */
    expect(shown()).toEqual([2, false]);
    room = 100;
    rerender(ui(['a', 'c']));
    expect(shown()).toEqual([0, true]);
    rerender(ui(['a']));
    expect(shown()).toEqual([1, false]);
    unmount();
    const out = render(ui(['a', 'b', 'c'], false));
    expect(out.container.querySelectorAll('.sg-combobox__chip')).toHaveLength(3);
    vi.restoreAllMocks();
  });
});

describe('ColumnChooser', () => {
  type R = { id: string };
  const cols: Column<R>[] = [
    { key: 'name', header: '모델', sticky: true },
    { key: 'mmlu', header: 'MMLU', group: '지식' }, { key: 'gpqa', header: 'GPQA', group: '지식' },
    { key: 'cost', header: '비용' },
  ];
  function C() { const [h, setH] = useState<string[]>([]); return <><ColumnChooser columns={cols} hidden={h} onHiddenChange={setH} label="열" /><output>{h.join(',')}</output></>; }
  it('groups toggle whole, sticky columns are locked, the last shown cannot be hidden, show all', async () => {
    render(<C />);
    fireEvent.click(screen.getByRole('button', { name: '열' }));
    const box = (n: string) => screen.getByRole('checkbox', { name: n }) as HTMLInputElement;
    await waitFor(() => expect(box('모델')).toBeTruthy());
    expect(box('모델').disabled).toBe(true);
    fireEvent.click(box('지식'));
    expect(document.querySelector('output')!.textContent).toBe('mmlu,gpqa');
    fireEvent.click(box('MMLU'));
    expect(box('지식').indeterminate).toBe(true);
    fireEvent.click(box('비용'));
    expect(document.querySelector('output')!.textContent).toBe('gpqa,cost');
    fireEvent.click(screen.getByRole('button', { name: 'Show all' }));
    expect(document.querySelector('output')!.textContent).toBe('');
  });
  it('the count is a word of the name, and what it means is the description', async () => {
    function H() { const [h, setH] = useState<string[]>(['cost']); return <ColumnChooser columns={cols} hidden={h} onHiddenChange={setH} label="열" />; }
    render(<H />);
    const b = screen.getByRole('button', { name: '열 3/4' });
    expect(document.getElementById(b.getAttribute('aria-describedby')!)!.textContent).toBe('3 of 4 shown');
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><H /></ThemeProvider>);
    const k = screen.getAllByRole('button', { name: '열 3/4' })[1];
    expect(document.getElementById(k.getAttribute('aria-describedby')!)!.textContent).toBe('4개 중 3개 표시');
  });
  /* without a sticky column nothing else keeps one shown: the guard itself */
  it('the last shown column cannot be hidden, one by one or with its group', async () => {
    const free: Column<R>[] = [{ key: 'mmlu', header: 'MMLU', group: '지식' }, { key: 'gpqa', header: 'GPQA', group: '지식' }, { key: 'cost', header: '비용' }];
    function F() { const [h, setH] = useState<string[]>(['cost']); return <><ColumnChooser columns={free} hidden={h} onHiddenChange={setH} label="열" /><output>{h.join(',')}</output></>; }
    render(<F />);
    fireEvent.click(screen.getByRole('button', { name: /^열/ }));
    const box = (n: string) => screen.getByRole('checkbox', { name: n }) as HTMLInputElement;
    await waitFor(() => expect(box('지식')).toBeTruthy());
    /* the group is all that shows: hiding it keeps its first column */
    fireEvent.click(box('지식'));
    expect(document.querySelector('output')!.textContent).toBe('gpqa,cost');
    expect(box('MMLU').checked).toBe(true);
    expect(box('MMLU').disabled).toBe(true);
    fireEvent.click(box('MMLU'));
    expect(document.querySelector('output')!.textContent).toBe('gpqa,cost');
    /* once another shows, it can go again */
    fireEvent.click(box('비용'));
    expect(box('MMLU').disabled).toBe(false);
  });
});

/* what the forms guide says of `error` (#811): the filter pill keeps its text back, a bare inline select does not */
it('Select: an error\'s text is shown under every variant but the filter, which is marked and takes the app\'s description', () => {
  const at = (variant: 'inline' | 'filter' | undefined) => <><span id="m">mine</span><Select aria-label="s" variant={variant} options={[{ value: 'a', label: 'A' }]} error="Choose one" aria-describedby="m" /></>;
  const { rerender, container } = render(at(undefined));
  const seen = () => [container.textContent!.includes('Choose one'), screen.getByRole('combobox').getAttribute('aria-invalid')];
  expect(seen()).toEqual([true, 'true']);
  rerender(at('inline')); expect(seen()).toEqual([true, 'true']);
  rerender(at('filter')); expect(seen()).toEqual([false, 'true']);
  expect(screen.getByRole('combobox', { description: 'mine' })).toBeTruthy();
});
