/* A theme's `messages`: the built-in words for any language (#460 M3). Precedence (a component's labels, then the
   theme's messages, then the built-in words of the language), inheritance between providers, a component whose own
   locale is in another language, the language marked on built-in words, plain functions and server rendering */
import { describe, it, expect } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import {
  ThemeProvider, createTheme, describeWeekdays, useTheme, useLocale, TimePicker, TimeWheel, DatePicker, DateRangePicker, ToolCall,
  Thinking, StreamStatus, Breadcrumbs, Composer, TaskList, TaskItem, type MessagesOverride,
} from '../src';
import { messagesFor as builtInMessages } from '../src/words';

const ja: MessagesOverride = {
  cancel: 'キャンセル', required: '必須',
  time: { hour: '時', minute: '分', placeholder: '時刻を選択', choose: '時刻を選択', done: '完了' },
  date: { placeholder: '日付を選択', choose: '日付を選択' },
};
const inJa = (ui: React.ReactElement, messages: MessagesOverride = ja) => <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages })}>{ui}</ThemeProvider>;

/* what the browser does on a submit that fails, after a click on a submit button (as form-fields.test.tsx) */
const failSubmit = async (form: HTMLFormElement) => {
  const btn = document.createElement('button');
  form.append(btn);
  const stop = (e: Event) => e.preventDefault();
  form.addEventListener('submit', stop);
  const bad = [...form.elements].filter((el) => !(el as HTMLSelectElement).checkValidity()) as HTMLElement[];
  fireEvent.click(btn);
  bad[0]?.focus();
  btn.remove();
  form.removeEventListener('submit', stop);
  await act(async () => { await new Promise((r) => setTimeout(r, 5)); });
};

describe('the built-in tables', () => {
  it('Korean for ko and English for any other language, frozen', () => {
    expect(builtInMessages('ko-KR').cancel).toBe('취소');
    expect(builtInMessages('ja-JP').cancel).toBe('Cancel');
    expect(builtInMessages('en-GB')).toBe(builtInMessages('fr'));
    expect(Object.isFrozen(builtInMessages('en-US').time)).toBe(true);
  });
});

describe('the TimePicker and DatePicker of #460 under ja-JP', () => {
  it('nothing set: the English words, as before', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ja-JP' })}><TimePicker aria-label="会議" /></ThemeProvider>);
    expect(screen.getByRole('button', { name: /会議/ }).textContent).toContain('Select a time');
  });
  it('every word the theme supplies: the trigger, the wheels, the buttons and the required description', async () => {
    render(inJa(<TimePicker aria-label="会議" openTo="09:00" required />));
    const field = screen.getByRole('button', { name: /会議/ });
    expect(field.textContent).toContain('時刻を選択');
    expect(document.getElementById(field.getAttribute('aria-describedby')!.split(' ').find((x) => x.endsWith('-req'))!)?.textContent).toBe('必須');
    fireEvent.click(field);
    await screen.findByRole('dialog');
    expect(screen.getByRole('spinbutton', { name: '時' })).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: '分' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'キャンセル' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '完了' })).toBeTruthy();
  });
  it('DatePicker: its placeholder', () => {
    render(inJa(<DatePicker aria-label="日" />));
    expect(screen.getByRole('button', { name: /日/ }).textContent).toContain('日付を選択');
  });
  it('DateRangePicker: a function word (the length of a stay)', () => {
    render(inJa(<DateRangePicker aria-label="期間" defaultValue={{ start: new Date(2026, 2, 5), end: new Date(2026, 2, 7) }} />, { date: { days: (n) => `${n}日間` } }));
    expect(screen.getByRole('button', { name: /期間/ }).textContent).toContain('3日間');
  });
  it("the form's message when a required field is left empty", () => {
    const { container } = render(inJa(<form><DatePicker label="日" required /><TimePicker label="時" required /></form>, { date: { required: '日付を選んでください' }, time: { required: '時刻を選んでください' } }));
    const [d, t] = container.querySelectorAll<HTMLSelectElement>('[data-sg-form-carrier]');
    expect(d.validationMessage).toBe('日付を選んでください');
    expect(t.validationMessage).toBe('時刻を選んでください');
  });
  it('new words at the same locale reach an open TimePicker', async () => {
    const ui = (m: MessagesOverride) => inJa(<TimePicker aria-label="会議" openTo="09:00" />, m);
    const { rerender } = render(ui({ time: { done: '完了', hour: '時' } }));
    fireEvent.click(screen.getByRole('button', { name: /会議/ }));
    await screen.findByRole('dialog');
    expect(screen.getByRole('button', { name: '完了' })).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: '時' })).toBeTruthy();
    rerender(ui({ time: { done: '決定', hour: '時間' } }));
    expect(screen.getByRole('button', { name: '決定' })).toBeTruthy();
    expect(screen.getByRole('spinbutton', { name: '時間' })).toBeTruthy();
  });
});

describe('precedence and inheritance', () => {
  it("a component's labels win over the theme's messages", () => {
    render(inJa(<Breadcrumbs aria-label="Mine" items={[{ label: 'A', href: '#a' }]} />, { breadcrumb: 'パンくず' }));
    expect(screen.getByRole('navigation').getAttribute('aria-label')).toBe('Mine');
  });
  it('an inner provider of the same language adds to the outer messages; one of another language starts again', () => {
    render(
      <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: { breadcrumb: 'パンくず' } })}>
        <ThemeProvider theme={createTheme({ messages: { hiddenLevels: '隠れた階層' } })}>
          <div data-testid="same"><Breadcrumbs items={[{ label: 'A', href: '#a' }]} /></div>
        </ThemeProvider>
        <ThemeProvider theme={createTheme({ locale: 'ja', messages: {} })}>
          <div data-testid="ja"><Breadcrumbs items={[{ label: 'A', href: '#a' }]} /></div>
        </ThemeProvider>
        <ThemeProvider theme={createTheme({ locale: 'ko-KR' })}>
          <div data-testid="ko"><Breadcrumbs items={[{ label: 'A', href: '#a' }]} /></div>
        </ThemeProvider>
      </ThemeProvider>,
    );
    const nav = (id: string) => screen.getByTestId(id).querySelector('nav')!.getAttribute('aria-label');
    expect(nav('same')).toBe('パンくず');
    expect(nav('ja')).toBe('パンくず');
    expect(nav('ko')).toBe(builtInMessages('ko').breadcrumb);
  });
  it('both providers give the same word: the inner one wins, the outer one fills what the inner leaves out', () => {
    render(
      <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: { breadcrumb: '外', hiddenLevels: '外の階層' } })}>
        <ThemeProvider theme={createTheme({ messages: { breadcrumb: '内' } })}>
          <Breadcrumbs items={[{ label: 'A', href: '#a' }]} />
          <TimePicker aria-label="x" />
        </ThemeProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole('navigation').getAttribute('aria-label')).toBe('内');
  });
  it("a locale written another way ('kor' for 'ko') is the same language: its words, its scope, its built-in table", () => {
    render(
      <ThemeProvider theme={createTheme({ locale: 'ko-KR', messages: { breadcrumb: '경로' } })}>
        <ThemeProvider theme={createTheme({ locale: 'kor' })}>
          <Breadcrumbs items={[{ label: 'A', href: '#a' }]} />
          <TimePicker aria-label="x" />
        </ThemeProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole('navigation').getAttribute('aria-label')).toBe('경로');
    expect(screen.getByRole('button', { name: /x/ }).textContent).toContain(builtInMessages('ko').time.placeholder);
  });
  it("a component whose own locale is in another language uses that language's built-in words", () => {
    render(inJa(<TimePicker aria-label="x" locale="ko-KR" />));
    expect(screen.getByRole('button', { name: /x/ }).textContent).toContain(builtInMessages('ko').time.placeholder);
  });
  it('a blank word, or one of another kind than the built-in one, is left out: the outer word stays', () => {
    render(inJa(<TimePicker aria-label="x" />, { time: { placeholder: 3 as unknown as string } }));
    expect(screen.getByRole('button', { name: /x/ }).textContent).toContain('Select a time');
    render(
      <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: { time: { placeholder: '時刻を選択' } } })}>
        <ThemeProvider theme={createTheme({ messages: { time: { placeholder: '  ' } } })}><TimePicker aria-label="y" /></ThemeProvider>
        <ThemeProvider theme={createTheme({ messages: { time: { placeholder: (() => 'f') as unknown as string } } })}><TimePicker aria-label="z" /></ThemeProvider>
      </ThemeProvider>,
    );
    expect(screen.getByRole('button', { name: /y/ }).textContent).toContain('時刻を選択');
    expect(screen.getByRole('button', { name: /z/ }).textContent).toContain('時刻を選択');
  });
  it("a function word that gives a blank word gives the built-in word instead", () => {
    render(inJa(<DateRangePicker aria-label="期間" defaultValue={{ start: new Date(2026, 2, 5), end: new Date(2026, 2, 7) }} />, { date: { days: () => ' ' } }));
    expect(screen.getByRole('button', { name: /期間/ }).textContent).toContain('3 days');
  });
  it('a script is a scope of its own: zh-TW words do not reach a zh-CN provider; a region of the same script shares', () => {
    render(
      <ThemeProvider theme={createTheme({ locale: 'zh-TW', messages: { breadcrumb: '導覽路徑' } })}>
        <ThemeProvider theme={createTheme({ locale: 'zh-HK' })}><div data-testid="hk"><Breadcrumbs items={[{ label: 'A', href: '#a' }]} /></div></ThemeProvider>
        <ThemeProvider theme={createTheme({ locale: 'zh-CN' })}><div data-testid="cn"><Breadcrumbs items={[{ label: 'A', href: '#a' }]} /></div></ThemeProvider>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('hk').querySelector('nav')!.getAttribute('aria-label')).toBe('導覽路徑');
    expect(screen.getByTestId('cn').querySelector('nav')!.getAttribute('aria-label')).toBe('Breadcrumb');
  });
  it("useTheme().messages: the words in effect, so describeWeekdays says what a component would", () => {
    let said = '';
    const Probe = () => { said = describeWeekdays([0, 6], { locale: useLocale(), messages: useTheme().messages }); return null; };
    render(
      <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: { weekdays: { weekends: '週末' } } })}>
        <ThemeProvider theme={createTheme({ messages: { cancel: 'キャンセル' } })}><Probe /></ThemeProvider>
      </ThemeProvider>,
    );
    expect(said).toBe('週末');
  });
});

describe('the language marked on words', () => {
  it("ToolCall: a supplied word takes the page's language, the others stay marked English, and times follow", () => {
    const { container } = render(inJa(<ToolCall name="search" status="done" startedAt={0} endedAt={1200} />, { agent: { status: { done: '完了' } } }));
    const done = [...container.querySelectorAll('span')].find((s) => s.textContent === '完了')!;
    expect(done.getAttribute('lang')).toBeNull();
    const plain = render(<ThemeProvider theme={createTheme({ locale: 'ja-JP' })}><ToolCall name="search" status="done" startedAt={0} endedAt={1200} /></ThemeProvider>).container;
    expect([...plain.querySelectorAll('span')].find((s) => s.textContent === 'Done')?.getAttribute('lang')).toBe('en-US');
  });
  it("ToolCall and TaskItem: a word for something else (an approval's) leaves the times in English beside English states", () => {
    const { container } = render(inJa(<>
      <ToolCall name="search" status="done" startedAt={0} endedAt={65_000} />
      <TaskList><TaskItem title="t" status="done" startedAt={0} endedAt={65_000} /></TaskList>
    </>, { agent: { approval: { deny: '拒否' } } }));
    const times = [...container.querySelectorAll('.sg-toolcall__time, .sg-tasklist__time')];
    expect(times.map((e) => [e.textContent, e.getAttribute('lang')])).toEqual([['1 min 5 sec', 'en-US'], ['1 min 5 sec', 'en-US']]);
  });
  it("ToolCall: a time beside the app's word for the state is written in the theme's language, a section's beside its heading", () => {
    const { container } = render(inJa(
      <ToolCall name="search" status="done" startedAt={0} endedAt={65_000} defaultOpen input={{ content: 'q', durationMs: 65_000 }} output={{ content: 'r', durationMs: 65_000 }} />,
      { agent: { status: { done: '完了' }, input: '入力' } },
    ));
    const row = container.querySelector('.sg-toolcall__time')!;
    expect(row.getAttribute('lang')).toBeNull();
    expect(row.textContent).toBe(new Intl.NumberFormat('ja-JP', { style: 'unit', unit: 'minute', unitDisplay: 'short' }).format(1) + ' ' + new Intl.NumberFormat('ja-JP', { style: 'unit', unit: 'second', unitDisplay: 'short' }).format(5));
    const [inTook, outTook] = [...container.querySelectorAll('.sg-toolcall__took')];
    expect(inTook.getAttribute('lang')).toBeNull();
    expect(outTook.getAttribute('lang')).toBe('en-US');
    expect(outTook.textContent).toBe('1 min 5 sec');
  });
  it("Thinking: the app's own words get the duration in the locale, from its labels or its theme alike", () => {
    const got: string[] = [];
    render(inJa(<>
      <Thinking startedAt={0} endedAt={3000} labels={{ thoughtFor: (d) => { got.push(d); return `思考 ${d}`; } }} />
      <Thinking startedAt={0} endedAt={3000} />
    </>, { thinking: { thoughtFor: (d) => { got.push(d); return `思考 ${d}`; } } }));
    const ja3 = new Intl.NumberFormat('ja-JP', { style: 'unit', unit: 'second', unitDisplay: 'long' }).format(3);
    expect(got).toEqual([ja3, ja3]);
  });
  it("Thinking and StreamStatus: a supplied word has no lang of its own; a built-in one is marked English", async () => {
    const ui = (state: 'idle' | 'streaming' | 'done') => inJa(<><Thinking active /><StreamStatus state={state} /></>, { thinking: { active: '考え中…' }, stream: { answering: '回答中…' } });
    const { container, rerender } = render(ui('idle'));
    const head = [...container.querySelectorAll('[lang]:not(.sg-root)')].map((e) => e.textContent);
    expect(container.textContent).toContain('考え中…');
    expect(head).not.toContain('考え中…');
    await act(async () => { rerender(ui('streaming')); });
    expect(container.textContent).toContain('回答中…');
    expect([...container.querySelectorAll('span')].find((e) => e.textContent === '回答中…')?.getAttribute('lang') ?? null).toBeNull();
    await act(async () => { rerender(ui('done')); });
    const done = [...container.querySelectorAll('span')].find((e) => e.textContent === 'Answer ready');
    expect(done?.getAttribute('lang')).toBe('en-US');
  });
  it('a partly translated picker: the English left over is marked English, the words the app gave are not', async () => {
    render(inJa(<TimePicker aria-label="会議" openTo="09:00" required />, { cancel: 'キャンセル', time: { hour: '時' } }));
    const field = screen.getByRole('button', { name: /会議/ });
    expect(field.querySelector('.sg-select__placeholder')!.getAttribute('lang')).toBe('en-US');
    const req = document.getElementById(field.getAttribute('aria-describedby')!.split(' ').find((x) => x.endsWith('-req'))!)!;
    expect([req.textContent, req.getAttribute('lang')]).toEqual(['Required', 'en-US']);
    fireEvent.click(field);
    await screen.findByRole('dialog');
    expect(screen.getByRole('button', { name: 'キャンセル' }).getAttribute('lang')).toBeNull();
    expect(screen.getByRole('button', { name: 'Done' }).getAttribute('lang')).toBe('en-US');
    expect(screen.getByRole('spinbutton', { name: '時' }).getAttribute('lang')).toBeNull();
    expect(screen.getByRole('spinbutton', { name: 'Minute' }).getAttribute('lang')).toBe('en-US');
  });
  it("a partly translated picker: the English left in its message after a failed submit, its stay's length and its wheels' name are marked English", async () => {
    const { container } = render(inJa(<form>
      <TimePicker label="時" required />
      <DatePicker label="日" required />
      <DateRangePicker label="期間" required />
      <DateRangePicker label="滞在" defaultValue={{ start: new Date(2026, 2, 5), end: new Date(2026, 2, 7) }} />
      <TimeWheel />
    </form>, { cancel: 'キャンセル' }));
    await failSubmit(container.querySelector('form')!);
    const helps = [...container.querySelectorAll('.sg-field__help')];
    expect(helps.map((h) => [h.textContent, h.getAttribute('lang')])).toEqual([
      [builtInMessages('en').time.required, 'en-US'], [builtInMessages('en').date.required, 'en-US'], [builtInMessages('en').date.requiredRange, 'en-US'],
    ]);
    expect([...container.querySelectorAll('.sg-select__meta')].map((m) => [m.textContent, m.getAttribute('lang')])).toEqual([['3 days', 'en-US']]);
    const group = container.querySelector('.sg-timewheel')!;
    expect(group.getAttribute('aria-label')).toBeNull();
    const name = document.getElementById(group.getAttribute('aria-labelledby')!)!;
    expect([name.textContent, name.getAttribute('lang')]).toEqual(['Choose a time', 'en-US']);
  });
  it("a picker's own helper text is not marked, whatever language its message would be in", () => {
    const { container } = render(inJa(<>
      <TimePicker label="時" required helperText="営業時間内" />
      <DatePicker label="日" helperText="任意です" />
      <DateRangePicker label="期間" required helperText="二泊まで" />
    </>, { cancel: 'キャンセル' }));
    expect([...container.querySelectorAll('.sg-field__help')].map((h) => h.getAttribute('lang'))).toEqual([null, null, null]);
  });
  it("ToolCall with a locale Intl does not write in: its time, written in a fallback, is not marked with it", () => {
    const { container } = render(<ToolCall name="search" status="done" startedAt={0} endedAt={65_000} locale="tlh" labels={{ status: { done: 'Qapla' } }} />);
    expect(container.querySelector('.sg-toolcall__time')!.getAttribute('lang')).toBeNull();
  });
  it("a picker's message of the app's own (requiredMessage, or the theme's) is not marked", async () => {
    const { container } = render(inJa(<form>
      <TimePicker label="時" required requiredMessage="時刻を選んでください" />
      <DatePicker label="日" required />
    </form>, { date: { required: '日付を選んでください' } }));
    await failSubmit(container.querySelector('form')!);
    expect([...container.querySelectorAll('.sg-field__help')].map((h) => h.getAttribute('lang'))).toEqual([null, null]);
  });
  it("ToolCall and TaskList with a locale of their own: a time beside the app's word is marked with that locale", () => {
    const { container } = render(<>
      <ToolCall name="search" status="done" startedAt={0} endedAt={65_000} locale="ja-JP" labels={{ status: { done: '完了' } }} />
      <TaskList locale="ja-JP" labels={{ status: { done: '完了' } }}><TaskItem title="t" status="done" startedAt={0} endedAt={65_000} /></TaskList>
    </>);
    expect([...container.querySelectorAll('.sg-toolcall__time, .sg-tasklist__time')].map((e) => e.getAttribute('lang'))).toEqual(['ja-JP', 'ja-JP']);
  });
  it('a picker in a language with built-in words marks nothing extra', () => {
    const { container } = render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}><DatePicker aria-label="날짜" required /></ThemeProvider>);
    expect(container.querySelectorAll('.sg-field [lang]').length).toBe(0);
  });
  it("Composer: with only the state's word supplied, the amount and the state are said in their own languages", () => {
    const { container } = render(inJa(<Composer onSend={() => {}} attachmentsLimit={{ unit: 'files', used: 2, max: 1 }} attachments={<span />} />, { composer: { limitOver: '上限超過' } }));
    const meter = container.querySelector('[role="meter"]')!;
    expect(meter.getAttribute('aria-valuetext')).toBe('2 of 1 file');
    expect(meter.getAttribute('lang')).toBe('en');
    const state = document.getElementById(meter.getAttribute('aria-describedby')!)!;
    expect([state.textContent, state.getAttribute('lang')]).toEqual(['上限超過', 'ja-JP']);
  });
  it('Composer: a supplied file count is marked apart from the built-in phrase said around it', () => {
    const { container } = render(inJa(<Composer onSend={() => {}} attachmentsLimit={{ unit: 'files', used: 2, max: 1 }} attachments={<span />} />, { composer: { limitFiles: (u, m) => `${u}/${m}件` } }));
    const text = container.querySelector('.sg-composer__limit-text')!;
    expect([text.textContent, text.getAttribute('lang')]).toEqual(['2/1件', 'ja-JP']);
    expect(container.querySelector('[role="meter"]')!.getAttribute('aria-valuetext')).toBe('2 of 1 file, over the limit');
  });
});

describe('plain functions and server rendering', () => {
  it('describeWeekdays takes messages', () => {
    expect(describeWeekdays([1, 2, 3, 4, 5], { locale: 'ja-JP' })).toBe('Weekdays');
    expect(describeWeekdays([1, 2, 3, 4, 5], { locale: 'ja-JP', messages: { weekdays: { weekdays: '平日' } } })).toBe('平日');
  });
  it('describeWeekdays reads nothing but weekdays', () => {
    const messages = { weekdays: { weekends: '週末' } } as MessagesOverride;
    Object.defineProperty(messages, 'cancel', { enumerable: true, get() { throw new Error('read'); } });
    expect(describeWeekdays([0, 6], { locale: 'ja-JP', messages })).toBe('週末');
  });
  it('the server writes the same words as the client, and hydrating them changes nothing', async () => {
    const ui = (
      <ThemeProvider theme={createTheme({ locale: 'ja-JP', messages: ja })}>
        <ThemeProvider theme={createTheme({ messages: { time: { placeholder: '時間を選ぶ' } } })}>
          <TimePicker aria-label="会議" required />
          <ToolCall name="search" status="done" startedAt={0} endedAt={65_000} />
        </ThemeProvider>
      </ThemeProvider>
    );
    const html = renderToString(ui);
    expect(html).toContain('時間を選ぶ');
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.append(host);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, ui, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    expect(host.querySelector('.sg-select__placeholder')!.textContent).toBe('時間を選ぶ');
    expect(host.querySelector('.sg-select__placeholder')!.getAttribute('lang')).toBeNull();
    expect(host.querySelector('.sg-select__placeholder')!.closest('[lang]')?.getAttribute('lang')).toBe('ja-JP');
    expect(host.querySelector(`[id$="-req"]`)!.textContent).toBe('必須');
    act(() => root!.unmount());
    host.remove();
  });
});
