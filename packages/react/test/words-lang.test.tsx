/* The built-in words in a theme of a language they are not written in (#733 R-374), and a Combobox that changes between
   one value and many (R-320). */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Banner, Breadcrumbs, ChipGroup, Combobox, createTheme, describeWeekdays, NavigationPage, NavigationStack, Select, StatusBar, StatusItem, useNavigation, ThemeProvider } from '../src';

afterEach(cleanup);
const ja = createTheme({ locale: 'ja-JP' }), en = createTheme({ locale: 'en-US' });
const show = (ui: ReactNode, theme = ja) => render(<ThemeProvider theme={theme}>{ui}</ThemeProvider>);
const Open = () => { const nav = useNavigation(); return <button onClick={() => nav.push(<NavigationPage title="音">x</NavigationPage>)}>開く</button>; };
/* the language an element's text is read in */
const langOf = (el: Element) => el.closest('[lang]')?.getAttribute('lang');
/* the element that gives `el` its name: the one it points to, or itself */
const namer = (el: Element) => { const id = el.getAttribute('aria-labelledby'); return id ? document.getElementById(id)! : el; };

describe('the built-in words in a theme of another language say which they are in', () => {
  const crumbs = ['ア', 'イ', 'ウ', 'エ', 'オ', 'カ'].map((label) => ({ label, href: '#' }));
  it('StatusBar: its name, not its items', () => {
    show(<StatusBar><StatusItem>準備完了</StatusItem></StatusBar>);
    const bar = screen.getByRole('region', { name: 'Status bar' });
    expect(langOf(namer(bar))).toBe('en-US');
    expect(langOf(screen.getByText('準備完了'))).toBe('ja-JP');
  });
  it('StatusBar: a name of the app’s is in the page’s language', () => {
    show(<><h2 id="own">状態</h2><StatusBar aria-label="状況"><i>a</i></StatusBar><StatusBar aria-labelledby="own"><i>b</i></StatusBar></>);
    expect(langOf(namer(screen.getByRole('region', { name: '状況' })))).toBe('ja-JP');
    expect(langOf(namer(screen.getByRole('region', { name: '状態' })))).toBe('ja-JP');
  });
  it('Breadcrumbs: its name, the folded button and its menu, not the levels', () => {
    show(<Breadcrumbs items={crumbs} maxItems={3} />);
    expect(langOf(namer(screen.getByRole('navigation', { name: 'Breadcrumb' })))).toBe('en-US');
    expect(langOf(screen.getAllByText('ア')[0])).toBe('ja-JP');
    const more = document.querySelector('.sg-crumb__more')!;
    expect(langOf(more)).toBe('en-US');
    fireEvent.click(more);
    const menu = screen.getByRole('menu', { name: more.getAttribute('aria-label')! });
    expect(langOf(namer(menu))).toBe('en-US');
    expect(langOf(screen.getAllByRole('menuitem')[0])).toBe('ja-JP');
  });
  it('NavigationPage: the word before the last page’s title, not the title', () => {
    show(<NavigationStack><NavigationPage title="設定"><Open /></NavigationPage></NavigationStack>);
    fireEvent.click(screen.getByText('開く'));
    const back = document.querySelector('.sg-nav__back')!, word = back.querySelector('.sg-visually-hidden')!;
    expect(langOf(word)).toBe('en-US');
    expect(langOf(back)).toBe('ja-JP');
  });
  it('Banner: its button, not its text', () => {
    show(<Banner title="更新" onDismiss={() => {}}>本文</Banner>);
    expect(langOf(screen.getByRole('button', { name: 'Dismiss' }))).toBe('en-US');
    expect(langOf(screen.getByText('本文'))).toBe('ja-JP');
  });
  it('Combobox: its status, its buttons and its message, not the options', async () => {
    show(<form><Combobox multiple label="果物" defaultValue={['a']} options={[{ value: 'a', label: '林檎' }]} required /><button>送信</button></form>);
    expect(langOf(screen.getByRole('button', { name: 'Remove 林檎' }))).toBe('en-US');
    expect(langOf(document.querySelector('.sg-field__clear')!)).toBe('en-US');
    expect(langOf(document.querySelector('.sg-combobox__toggle')!)).toBe('en-US');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'zz' } });
    expect(langOf(screen.getByText('No results'))).toBe('en-US');
    expect(langOf(screen.getByRole('status'))).toBe('ja-JP');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '' } });
    fireEvent.click(document.querySelector('.sg-field__clear')!);
    fireEvent.click(screen.getByText('送信'));
    expect(langOf(await screen.findByText('Choose an option'))).toBe('en-US');
  });
  it('Select and ChipGroup: the message of a required one left empty and Select’s text while empty, not the app’s', async () => {
    const fields = (own?: string) => <form>
      <Select label="果物" options={[{ value: 'a', label: '林檎' }]} required requiredMessage={own} placeholder={own} />
      <ChipGroup label="色" name="c" options={[{ value: 'r', label: '赤' }]} required requiredMessage={own} /><button>送信</button></form>;
    const said = () => ['.sg-select__placeholder', '.sg-field__help', '.sg-chip-group__error'].map((q) => { const e = document.querySelector(q)!; return [e.textContent, langOf(e)]; });
    const send = async () => { fireEvent.click(screen.getByText('送信')); await waitFor(() => expect(document.querySelectorAll('.sg-field__help, .sg-chip-group__error')).toHaveLength(2)); };
    show(fields());
    await send();
    expect(said()).toEqual([['Choose…', 'en-US'], ['Choose an option', 'en-US'], ['Choose an option', 'en-US']]);
    cleanup();
    show(fields('選択'));
    await send();
    expect(said()).toEqual([['選択', 'ja-JP'], ['選択', 'ja-JP'], ['選択', 'ja-JP']]);
    cleanup();
    show(fields(), en);
    await send();
    expect(document.querySelectorAll('.sg-field [lang], .sg-chip-group [lang]')).toHaveLength(0);
  });
  it('the app’s words, and a theme of the words’ own language, are marked as nothing', () => {
    const all = <><StatusBar><i>a</i></StatusBar><Breadcrumbs items={crumbs} maxItems={3} /><Banner onDismiss={() => {}}>b</Banner><Combobox multiple defaultValue={['a']} options={[{ value: 'a', label: 'A' }]} /></>;
    const { container } = show(all, en);
    expect([...container.querySelectorAll('[lang]')].map((e) => e.getAttribute('lang')).filter((l) => l !== 'en-US')).toEqual([]);
    expect(screen.getByRole('region').hasAttribute('aria-labelledby')).toBe(false);
    cleanup();
    show(<><Breadcrumbs items={crumbs} maxItems={3} aria-label="道" labels={{ more: '他' }} /><Banner onDismiss={() => {}} labels={{ dismiss: '閉じる' }}>b</Banner>
      <Combobox multiple defaultValue={['a']} options={[{ value: 'a', label: 'A' }]} labels={{ remove: (n) => `${n}を外す`, clear: '消す', toggle: '候補' }} /></>);
    for (const name of ['他', '閉じる', 'Aを外す', '消す', '候補']) expect([name, langOf(screen.getByRole('button', { name }))]).toEqual([name, 'ja-JP']);
    expect(langOf(namer(screen.getByRole('navigation', { name: '道' })))).toBe('ja-JP');
  });
});

describe('a Combobox that changes between one value and many', () => {
  const options = [{ value: 'a', label: 'Apple' }, { value: 'b', label: 'Banana' }, { value: 'c', label: 'Cherry' }];
  type Any = Record<string, unknown>;
  const C = Combobox as unknown as (p: Any) => ReactNode;
  const ui = (p: Any) => <StrictMode><form><C label="Fruit" name="f" options={options} {...p} /></form></StrictMode>;
  const text = () => (screen.getByRole('combobox') as HTMLInputElement).value;
  const chips = () => [...document.querySelectorAll('.sg-combobox__chip-text')].map((e) => e.textContent);
  const sent = () => new FormData(document.querySelector('form')!).getAll('f');

  it('to many: the value is the one chosen, and the text searches for nothing', () => {
    const on = vi.fn(), view = render(ui({ defaultValue: 'a', onChange: on }));
    view.rerender(ui({ defaultValue: 'a', onChange: on, multiple: true }));
    expect([chips(), text(), sent()]).toEqual([['Apple'], '', ['a']]);
    fireEvent.click(screen.getByRole('combobox'));
    expect(screen.getAllByRole('option')).toHaveLength(3);
    fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    expect(on.mock.calls).toEqual([[['a', 'b']]]);
  });
  it.each([true, false])('the focus stays in the field (to many: %s)', (multiple) => {
    const view = render(ui({ multiple: !multiple }));
    act(() => screen.getByRole('combobox').focus());
    view.rerender(ui({ multiple }));
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
  });
  it('the focus the browser gave it goes on too', () => {
    const view = render(ui({ autoFocus: true }));
    view.rerender(ui({ multiple: true }));
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
  });
  it('every value kept keeps its name, the options gone', () => {
    const view = render(ui({ multiple: true, defaultValue: ['a', 'b'] }));
    view.rerender(ui({ options: [], defaultValue: 'a' }));
    view.rerender(ui({ options: [], multiple: true }));
    expect(chips()).toEqual(['Apple', 'Banana']);
  });
  it('to many with nothing chosen', () => {
    const view = render(ui({}));
    view.rerender(ui({ multiple: true }));
    expect([chips(), text(), sent()]).toEqual([[], '', []]);
  });
  it('to one: the first chosen, by its name; a search half typed goes', () => {
    const view = render(ui({ multiple: true, defaultValue: ['b', 'c'] }));
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'ch' } });
    view.rerender(ui({ defaultValue: ['b', 'c'] }));
    expect([chips(), text(), sent()]).toEqual([[], 'Banana', ['b']]);
    expect(screen.getByRole('combobox').getAttribute('aria-expanded')).toBe('false');
  });
  it('a reset gives the default back in the form of the mode it is in', async () => {
    const view = render(ui({ defaultValue: 'a' }));
    view.rerender(ui({ defaultValue: 'a', multiple: true }));
    fireEvent.click(screen.getByRole('combobox')); fireEvent.click(screen.getByRole('option', { name: 'Banana' }));
    await act(async () => { document.querySelector('form')!.reset(); await new Promise((r) => setTimeout(r, 0)); });
    expect([chips(), text(), sent()]).toEqual([['Apple'], '', ['a']]);
    view.rerender(ui({ defaultValue: ['c'], multiple: false }));
    await act(async () => { document.querySelector('form')!.reset(); await new Promise((r) => setTimeout(r, 0)); });
    expect([text(), sent()]).toEqual(['Cherry', ['c']]);
  });
  it('an app’s value still in the other form for a render is read, not thrown at', () => {
    const view = render(ui({ value: 'a', onChange: () => {} }));
    view.rerender(ui({ value: 'a', onChange: () => {}, multiple: true }));
    expect(chips()).toEqual(['Apple']);
    view.rerender(ui({ value: ['b'], onChange: () => {}, multiple: true }));
    view.rerender(ui({ value: ['b'], onChange: () => {} }));
    expect(text()).toBe('Banana');
  });
  it('an app’s own text is asked to follow', () => {
    const on = vi.fn(), p = { defaultValue: 'a', inputValue: 'Apple', onInputChange: on }, view = render(ui(p));
    view.rerender(ui({ ...p, multiple: true }));
    expect(on.mock.calls).toEqual([['', 'restore']]);
  });
});

describe('describeWeekdays', () => {
  it('counts whole days only', () => {
    expect(describeWeekdays([0, 1, 2, 3, 4, 5, 5.5] as never)).toBe(describeWeekdays([0, 1, 2, 3, 4, 5]));
    expect(describeWeekdays([0.5] as never)).toBe(describeWeekdays([]));
  });
});
