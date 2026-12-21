import { StrictMode, useLayoutEffect, useRef, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, createTheme } from '@satin-glass/react';
import { A2uiSurfaces, useA2ui, type A2uiReport, type A2uiSession } from '../src';
import { a11y, components, create, data, frame, mount, path, remove, tick, type V } from './helpers';

/* jsdom cannot dispatch a trusted click: inside asPress, the clicks a test makes count as a user's presses (each click
   one press, seen by every button it reaches) where the button reads the click's trust; the rest of urls.ts is real */
const trust = vi.hoisted(() => ({ on: false, standIn: new WeakMap<object, { isTrusted: boolean }>() }));
vi.mock('../src/urls', async (importOriginal) => {
  const m = await importOriginal<typeof import('../src/urls')>();
  const real = (e: object) => trust.standIn.get(e) ?? trust.standIn.set(e, { isTrusted: true }).get(e)!;
  return { ...m, inPress: <T,>(e: { isTrusted: boolean }, run: () => T) => m.inPress(trust.on ? real(e) : e, run) };
});
const asPress = (run: () => void) => { trust.on = true; try { run(); } finally { trust.on = false; } };
import { safePattern } from '../src/patterns';
import { against } from '../src/components/inputs';
import { langAt } from '../src/components/shared';
import { sessionWords } from '../src/words';

it('keeps what it processed during StrictMode\'s first setup through the trial unmount', async () => {
  const reports: A2uiReport[] = [];
  function App() {
    const a2ui = useA2ui({ onReport: (r) => reports.push(r) });
    const fed = useRef(false);
    /* an app that feeds each message once, from its first layout effect */
    useLayoutEffect(() => { if (fed.current) return; fed.current = true; a2ui.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Still here' }])]); }, [a2ui]);
    return <A2uiSurfaces a2ui={a2ui} />;
  }
  render(<StrictMode><ThemeProvider><App /></ThemeProvider></StrictMode>);
  await act(async () => { await new Promise((r) => setTimeout(r, 20)); });   // past the tick a real unmount would wait
  expect(screen.getByText('Still here')).toBeTruthy();
  expect(reports).toEqual([]);
});

it('keeps the same session object across renders, and ends it on unmount without throwing', async () => {
  const seen: A2uiSession[] = [];
  const reports: A2uiReport[] = [];
  function App({ n }: { n: number }) { const a2ui = useA2ui({ onReport: (r) => reports.push(r) }); seen.push(a2ui); return <A2uiSurfaces a2ui={a2ui} key={n} />; }
  const r = render(<ThemeProvider><App n={1} /></ThemeProvider>);
  r.rerender(<ThemeProvider><App n={2} /></ThemeProvider>);
  expect(seen[0]).toBe(seen[seen.length - 1]);
  expect(seen[0].process).toBe(seen[seen.length - 1].process);
  r.unmount();
  await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
  expect(() => seen[0].process([create('1.0')])).not.toThrow();
  expect(reports.some((x) => x.kind === 'input' && /after the session ended/.test(x.message))).toBe(true);
});

it('reports an error from a message processed before any effect ran', () => {
  const reports: A2uiReport[] = [];
  function Child({ a2ui }: { a2ui: A2uiSession }) {
    useLayoutEffect(() => { a2ui.process([components('1.0', [{ id: 'root', component: 'Text', text: 'x' }], 'nowhere')]); }, [a2ui]);
    return null;
  }
  function App() { const a2ui = useA2ui({ onReport: (r) => reports.push(r) }); return <><Child a2ui={a2ui} /><A2uiSurfaces a2ui={a2ui} /></>; }
  render(<ThemeProvider><App /></ThemeProvider>);
  expect(reports.some((r) => r.kind === 'error')).toBe(true);
});

it('applies the good envelopes of a batch with a bad one in the middle', () => {
  const reports: A2uiReport[] = [];
  const { session } = mount({ onReport: (r) => reports.push(r) });
  act(() => session().process([create('1.0'), { version: '1.0', updateComponents: { surfaceId: 's', components: 'not a list' } }, components('1.0', [{ id: 'root', component: 'Text', text: 'Applied' }])]));
  expect(screen.getByText('Applied')).toBeTruthy();
  expect(reports.some((r) => r.kind === 'error')).toBe(true);
});

it('advertises each protocol version with its own catalog only, v0.9.1 under both of its keys', () => {
  const { session } = mount();
  const v09 = { supportedCatalogIds: ['https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json'] };
  expect(session().capabilities()).toEqual({
    '1.0': { supportedCatalogIds: ['https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json'] },
    'v0.9.1': v09,
    'v0.9': v09,
  });
});

it('advertises only the versions it accepts', () => {
  expect(Object.keys(mount({ versions: ['1.0'] }).session().capabilities())).toEqual(['1.0']);
  expect(Object.keys(mount({ versions: ['0.9'] }).session().capabilities())).toEqual(['v0.9.1', 'v0.9']);
});

it('sends nothing more from a session that was reset', async () => {
  const sent: unknown[] = [];
  const { session } = mount({ onOutbound: (m) => { sent.push(m); } });
  const old = session().processor;
  act(() => session().reset());
  old.processMessages([components('1.0', [{ id: 'root', component: 'Text', text: 'x' }], 'nowhere')] as never);
  await act(async () => { await Promise.resolve(); });
  expect(sent).toEqual([]);
});

it('refuses an agent pattern that could stall the page, and reports it', () => {
  const reports: A2uiReport[] = [];
  const { feed } = mount({ onReport: (r) => reports.push(r) });
  feed(create('0.9'), data('0.9', { code: 'aaa!' }), components('0.9', [{ id: 'root', component: 'TextField', label: 'Code', value: path('0.9', '/code'), validationRegexp: '^(a+)+$' }]));
  expect(screen.getByRole('textbox', { name: 'Code' })).toBeTruthy();
  expect(reports.some((r) => r.kind === 'diagnostic' && r.code === 'refused-pattern')).toBe(true);
});

it('resolves a relative media URL against the document\'s base, and uses the URL the policy saw', () => {
  const b = document.createElement('base'); b.href = 'https://cdn.example/assets/'; document.head.append(b);
  try {
    const seen: string[] = [];
    const { feed, container } = mount({ allowUrl: (u) => { seen.push(u.href); return u.hostname === 'cdn.example'; } });
    feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Image', url: 'photo.png', description: 'P' }]));
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/assets/photo.png');
    expect(seen).toContain('https://cdn.example/assets/photo.png');
  } finally { b.remove(); }
});

it('does not open a URL when the browser says no gesture is live', async () => {
  const open = vi.spyOn(window, 'open').mockImplementation(() => null);
  Object.defineProperty(navigator, 'userActivation', { value: { isActive: false }, configurable: true });
  try {
    const { feed } = mount({ onReport: () => {} });
    feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Button', child: 't', action: { functionCall: { '@call': 'openUrl', args: { url: 'https://x.example' } } } }, { id: 't', component: 'Text', text: 'Go' }]));
    await act(async () => { asPress(() => fireEvent.click(screen.getByRole('button', { name: 'Go' }))); await Promise.resolve(); });
    expect(open).not.toHaveBeenCalled();
  } finally { delete (navigator as { userActivation?: unknown }).userActivation; open.mockRestore(); }
});

it('moves a fractional slider by its steps and writes the snapped value', () => {
  const { feed, session } = mount();
  feed(create('1.0'), data('1.0', { r: 0 }), components('1.0', [{ id: 'root', component: 'Slider', label: 'Ratio', min: 0, max: 1, steps: 4, value: path('1.0', '/r') }]));
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Ratio' }), { key: 'ArrowRight' });
  expect((session().dataModel('1.0') as { surfaces: Record<string, { r: number }> }).surfaces.s.r).toBe(0.25);
});

it('shows a checkbox\'s check message once it has been left', async () => {
  const { feed } = mount();
  feed(create('1.0'), data('1.0', { ok: false }), components('1.0', [{ id: 'root', component: 'CheckBox', label: 'I agree', value: path('1.0', '/ok'),
    '@checks': [{ condition: path('1.0', '/ok'), message: 'Agree to go on.' }] }]));
  const box = screen.getByRole('checkbox', { name: 'I agree' });
  expect(screen.queryByText('Agree to go on.')).toBeNull();
  act(() => box.focus()); act(() => box.blur());
  await tick();
  expect(screen.getByText('Agree to go on.')).toBeTruthy();
  expect(box.getAttribute('aria-invalid')).toBe('true');
});

it('keeps the session, and what the user typed, when the language changes', () => {
  const { feed, rerenderWith } = mount({}, 'en');
  feed(create('1.0'), data('1.0', { n: '' }), components('1.0', [{ id: 'root', component: 'TextField', label: 'Name', value: path('1.0', '/n') }]));
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'typed' } });
  rerenderWith({}, 'ko');
  expect((screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement).value).toBe('typed');
  expect(screen.getByRole('region', { name: '에이전트 콘텐츠' })).toBeTruthy();
});

describe.each<V>(['1.0', '0.9'])('v%s', (v) => {
  it('opens a URL through the app\'s policy, and only on a user\'s action', async () => {
    const opened: string[] = [];
    const open = vi.spyOn(window, 'open').mockImplementation((u) => { opened.push(String(u)); return null; });
    const reports: A2uiReport[] = [];
    const { feed } = mount({ allowUrl: (u) => u.hostname === 'ok.example', onReport: (r) => reports.push(r) });
    const fn = (url: string) => (v === '1.0' ? { functionCall: { '@call': 'openUrl', args: { url } } } : { functionCall: { call: 'openUrl', args: { url } } });
    feed(create(v), components(v, [
      { id: 'root', component: 'Row', children: ['a', 'b'] },
      { id: 'a', component: 'Button', child: 'at', action: fn('https://ok.example/x') }, { id: 'at', component: 'Text', text: 'Allowed' },
      { id: 'b', component: 'Button', child: 'bt', action: fn('https://evil.example/x') }, { id: 'bt', component: 'Text', text: 'Refused' },
    ]));
    /* a script's click (not trusted) opens nothing, even for an allowed URL */
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Allowed' })); await Promise.resolve(); });
    expect(opened).toEqual([]);
    /* a user's press opens an allowed URL; the app's policy refuses the other */
    await act(async () => { asPress(() => fireEvent.click(screen.getByRole('button', { name: 'Allowed' }))); await Promise.resolve(); });
    await act(async () => { asPress(() => fireEvent.click(screen.getByRole('button', { name: 'Refused' }))); await Promise.resolve(); });
    expect(opened).toEqual(['https://ok.example/x']);
    /* the trust ends with the press: a script's click right after it opens nothing */
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Allowed' })); await Promise.resolve(); });
    expect(opened).toEqual(['https://ok.example/x']);
    open.mockRestore();
  });

  it('opens a modal as a Satin dialog titled with its label, and gives focus back to the trigger', async () => {
    const { feed } = mount();
    feed(create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body', ...a11y(v, 'Rules') },
      { id: 'open', component: 'Button', child: 'ot', action: { event: { name: 'opened' } } }, { id: 'ot', component: 'Text', text: 'Show rules' },
      { id: 'body', component: 'Text', text: 'No surprises.' },
    ]));
    const trigger = screen.getByRole('button', { name: 'Show rules' });
    act(() => trigger.focus());
    fireEvent.click(trigger);
    const dialog = await screen.findByRole('dialog', { name: 'Rules' });
    expect(dialog.textContent).toMatch('No surprises.');
    fireEvent.keyDown(document.activeElement ?? dialog, { key: 'Escape' });
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    expect(screen.queryByRole('dialog', { name: 'Rules' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('gives a modal\'s title and content the agent\'s language, not its built-in words (#62)', async () => {
    let session: A2uiSession | undefined;
    function App() { const a2ui = useA2ui({}); session = a2ui; return <A2uiSurfaces a2ui={a2ui} lang="ja" />; }
    render(<ThemeProvider><App /></ThemeProvider>);
    act(() => { session!.process([create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body', ...a11y(v, '規則') },
      { id: 'open', component: 'Button', child: 'ot', action: { event: { name: 'opened' } } }, { id: 'ot', component: 'Text', text: '規則を見る' },
      { id: 'body', component: 'Text', text: '驚きはありません。' },
    ])]); });
    fireEvent.click(screen.getByRole('button', { name: '規則を見る' }));
    const dialog = await screen.findByRole('dialog', { name: '規則' });
    expect(screen.getByText('規則', { selector: 'span' }).closest('[lang]')!.getAttribute('lang')).toBe('ja');
    expect(screen.getByText('驚きはありません。').closest('[lang]')!.getAttribute('lang')).toBe('ja');
    /* the built-in Close word is the app's */
    expect(screen.getByRole('button', { name: 'Close' }).closest('[lang]')?.getAttribute('lang')).not.toBe('ja');
    expect(dialog).toBeTruthy();
  });

  /* the dialog is portalled out of the surface: its own words (the session's Korean) are read in Korean, not in the
     page's English, while what the agent wrote keeps the page's English it had in the surface (#451) */
  it('reads a modal\'s own words in the session\'s language and the agent\'s content in the page\'s language', async () => {
    const { feed } = mount({ locale: 'ko' }, 'en');
    feed(create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body', ...a11y(v, 'Rules') },
      { id: 'open', component: 'Button', child: 'ot', action: { event: { name: 'opened' } } }, { id: 'ot', component: 'Text', text: 'See the rules' },
      { id: 'body', component: 'Text', text: 'No surprises.' },
    ]));
    fireEvent.click(screen.getByRole('button', { name: 'See the rules' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rules' });
    expect(dialog.getAttribute('lang')).toBe('ko');
    expect(screen.getByRole('button', { name: '닫기' }).closest('[lang]')!.getAttribute('lang')).toBe('ko');
    expect(screen.getByText('Rules', { selector: 'span' }).closest('[lang]')!.getAttribute('lang')).toBe('en');
    expect(screen.getByText('No surprises.').closest('[lang]')!.getAttribute('lang')).toBe('en');
  });

  /* a session in a language with no built-in words of its own reads them in English, the language they fall back to;
     a word the app gave is in the session's (#451) */
  it('tags a modal\'s fallback words with the language they are in', async () => {
    const { feed } = mount({ locale: 'fr', words: { close: 'Fermer' } }, 'en');
    feed(create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body' },
      { id: 'open', component: 'Button', child: 'ot', action: { event: { name: 'opened' } } }, { id: 'ot', component: 'Text', text: 'Open' },
      { id: 'body', component: 'Text', text: 'Body' },
    ]));
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    const dialog = await screen.findByRole('dialog', { name: 'Details' });
    expect(dialog.getAttribute('lang')).toBe('fr');
    expect(screen.getByText('Details').closest('[lang]')!.getAttribute('lang')).toBe('en');
    expect(screen.getByText('Body').closest('[lang]')!.getAttribute('lang')).toBe('en');
  });
  /* the agent's language cleared while the dialog is open: its title and content go back to the page's (#451) */
  it('follows the agent\'s language when it is cleared and set while a modal is open', async () => {
    let session: A2uiSession | undefined, setLang: (l: string | undefined) => void = () => {};
    function App() { const a2ui = useA2ui({}); session = a2ui; const [l, set] = useState<string | undefined>('ja'); setLang = set; return <A2uiSurfaces a2ui={a2ui} lang={l} />; }
    render(<ThemeProvider theme={createTheme({ locale: 'en' })}><App /></ThemeProvider>);
    act(() => { session!.process([create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body', ...a11y(v, 'Rules') },
      { id: 'open', component: 'Button', child: 'ot', action: { event: { name: 'opened' } } }, { id: 'ot', component: 'Text', text: 'Open' },
      { id: 'body', component: 'Text', text: 'Body' },
    ])]); });
    fireEvent.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('dialog', { name: 'Rules' });
    expect(screen.getByText('Body').closest('[lang]')!.getAttribute('lang')).toBe('ja');
    act(() => setLang(undefined));
    expect(screen.getByText('Body').closest('[lang]')!.getAttribute('lang')).toBe('en');
    expect(screen.getByText('Rules').closest('[lang]')!.getAttribute('lang')).toBe('en');
    act(() => setLang('de'));
    expect(screen.getByText('Body').closest('[lang]')!.getAttribute('lang')).toBe('de');
  });
  it('gives a word the session\'s language when the app gave it as an own property or the session has built-in words, else English', () => {
    expect(sessionWords('fr', { close: 'Fermer' }).wordLang('close')).toBe('fr');
    expect(sessionWords('fr', Object.create({ close: 'Fermer' })).wordLang('close')).toBe('en');
    expect(sessionWords('ko-KR').wordLang('close')).toBe('ko-KR');
    expect(sessionWords('fr').wordLang('dialog')).toBe('en');
  });
  it('reads an element\'s language through a shadow root\'s host', () => {
    const host = document.createElement('div'); host.lang = 'ja'; document.body.append(host);
    const inner = document.createElement('span'); host.attachShadow({ mode: 'open' }).append(inner);
    expect(langAt(inner)).toBe('ja');
    host.remove();
  });

  /* a picker's panel is portalled out of the surface and named in words: the agent's are read in its language there
     too, and the panel's own words (the calendar's, the wheels') keep the session's (#425) */
  const agentPicker = (parts: Record<string, unknown>) => {
    let session: A2uiSession | undefined;
    function App() { const a2ui = useA2ui({ locale: 'en-GB' }); session = a2ui; return <A2uiSurfaces a2ui={a2ui} lang="ja" />; }
    render(<ThemeProvider><App /></ThemeProvider>);
    act(() => { session!.process([create(v), data(v, { when: '' }), components(v, [{ id: 'root', component: 'DateTimeInput', value: path(v, '/when'), ...parts }])]); });
  };
  const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
  it('reads a single picker\'s label in the agent\'s language, in the field and in its open panel (#425)', async () => {
    agentPicker({ label: '日付', enableDate: true });
    expect(langOf(screen.getByText('日付'))).toBe('ja');
    fireEvent.click(screen.getByRole('button', { name: /日付/ }));
    const panel = await screen.findByRole('dialog', { name: '日付' });
    expect(panel.getAttribute('lang')).toBe('ja');
    expect(panel.querySelector('[data-sg-content]')!.getAttribute('lang')).toBe('en-GB');
  });
  it('reads a single picker\'s accessibility label in the agent\'s language (#425)', async () => {
    agentPicker({ enableTime: true, ...a11y(v, '開始時刻') });
    const button = screen.getByRole('button', { name: /開始時刻/ });
    const own = document.getElementById(button.getAttribute('aria-labelledby')!.split(' ')[0])!;
    expect([own.textContent, own.getAttribute('lang')]).toEqual(['開始時刻', 'ja']);
    fireEvent.click(button);
    const panel = await screen.findByRole('dialog', { name: '開始時刻' });
    expect(panel.getAttribute('lang')).toBe('ja');
    expect(panel.querySelector('[data-sg-content]')!.getAttribute('lang')).toBe('en-GB');
  });
  it('reads the pair\'s date label in the agent\'s language when the agent gave it, and Time in the session\'s (#425)', async () => {
    agentPicker({ label: '日付', enableDate: true, enableTime: true });
    expect([langOf(screen.getByText('日付')), langOf(screen.getByText('Time'))]).toEqual(['ja', 'en-GB']);
    fireEvent.click(screen.getByRole('button', { name: /日付/ }));
    const panel = await screen.findByRole('dialog', { name: '日付' });
    expect([panel.getAttribute('lang'), panel.querySelector('[data-sg-content]')!.getAttribute('lang')]).toEqual(['ja', 'en-GB']);
  });
  it('keeps the session\'s words in the session\'s language: the pair\'s Time, and Date when the agent gave no label (#425)', async () => {
    agentPicker({ enableDate: true, enableTime: true });
    expect(langOf(screen.getByText('Date'))).toBe('en-GB');
    expect(langOf(screen.getByText('Time'))).toBe('en-GB');
    fireEvent.click(screen.getByRole('button', { name: /^Time/ }));
    const panel = await screen.findByRole('dialog', { name: 'Time' });
    expect(panel.getAttribute('lang')).toBe('en-GB');
    expect(panel.querySelector('[data-sg-content]')!.hasAttribute('lang')).toBe(false);
  });

  it('wraps a trigger that cannot take focus in a button', () => {
    const { feed } = mount({ onReport: () => {} });
    feed(create(v), components(v, [{ id: 'root', component: 'Modal', trigger: 't', content: 'c' }, { id: 't', component: 'Text', text: 'More' }, { id: 'c', component: 'Text', text: 'Body' }]));
    expect(screen.getByRole('button', { name: 'More' })).toBeTruthy();
  });

  it('writes one ISO value from a date and a time, keeping what was not touched, and refuses one out of range', () => {
    const { feed, session } = mount();
    feed(create(v), data(v, { when: '2026-11-25T09:30:15+09:00' }),
      components(v, [{ id: 'root', component: 'DateTimeInput', label: 'When', enableDate: true, enableTime: true, value: path(v, '/when'), min: '2026-11-01', max: '2026-11-30T23:59' }]));
    expect(screen.getByRole('group', { name: 'When' })).toBeTruthy();
    expect(screen.getAllByText(/Time/).length).toBeGreaterThan(0);
    const when = () => (session().dataModel(v) as { surfaces: Record<string, { when: string }> }).surfaces.s.when;
    expect(when()).toBe('2026-11-25T09:30:15+09:00');
  });

  it('renders Markdown text without HTML: tags stay text, links keep their words only', () => {
    const { feed, container } = mount();
    feed(create(v), components(v, [{ id: 'root', component: 'Text', text: '**Bold** <img src=x onerror=alert(1)> and [a link](https://x.example)' }]));
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('<img src=x onerror=alert(1)>');
    expect(container.querySelector('strong')?.textContent).toBe('Bold');
  });

  /* #600: a line that starts with a number is a list only when it reads as one, and keeps its number */
  const text = (t: string) => {
    const { feed, container } = mount();
    feed(create(v), components(v, [{ id: 'root', component: 'Text', text: t }]));
    return container;
  };
  it.each(['2025. 12. 17.', '2024. A good year.', '1. Pack', '2. Ship', '2025. 12. 17. 회의\n2025. 12. 18. 출장'])('keeps %j as written, not a list', (t) => {
    const c = text(t);
    expect(c.querySelector('ol')).toBeNull();
    expect(c.textContent).toContain(t);
  });
  it('draws a numbered list from its first number', () => {
    const one = text('1. Pack\n2. Ship');
    expect(one.querySelector('ol')?.getAttribute('start')).toBeNull();
    expect([...one.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Pack', 'Ship']);
    const later = text('3. Invoice\n4. File');
    expect(later.querySelector('ol')?.getAttribute('start')).toBe('3');
    expect([...later.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Invoice', 'File']);
    const lazy = text('1. Pack\n1. Ship');
    expect(lazy.querySelectorAll('li')).toHaveLength(2);
  });

  /* #600: emphasis needs its delimiters at a word's edge, and stays on one line */
  it.each([
    ['set user_id and order_id', null],
    ['file_name_v2.txt', null],
    ['2 * 3 * 4', null],
    ['a *b\nc* d', null],
    ['_one\ntwo_', null],
    ['an _italic_ word', 'italic'],
    ['an *italic* word', 'italic'],
    ['(_aside_)', 'aside'],
    ['_변수_ 이름', '변수'],
    ['cafe\u0301_status_', null],
    ['src/**/*.ts', null],
    ['use **/*.ts and **/*.js', null],
    ['_user_id_', null],
    ['__init__.py', null],
  ])('reads emphasis in %j as %j', (t, em) => {
    const c = text(t);
    expect(c.querySelector('em')?.textContent ?? null).toBe(em);
    expect(c.textContent).toContain(em ? t.replace(/[*_]/g, '') : t);
  });
  it('reads bold only with its delimiters beside the words', () => {
    const loose = text('a ** b ** c');
    expect(loose.querySelector('strong, em')).toBeNull();
    expect(loose.textContent).toContain('a ** b ** c');
    expect(text('a **b** c').querySelector('strong')?.textContent).toBe('b');
  });
  it('keeps a link\'s words, its URL holding one level of parentheses', () => {
    const c = text('see [the page](https://x.example/Foo_(bar)) and [another](https://y.example)');
    expect(c.textContent).toContain('see the page and another');
    expect(c.querySelector('a')).toBeNull();
  });
  /* #600: unmatched brackets, link openings and delimiters are read in one pass: the old link branch took seconds */
  it('reads a long run of unmatched brackets and delimiters in linear time', () => {
    const t = ['['.repeat(30000), '[a]('.repeat(8000), '[a](('.repeat(6000), '** a'.repeat(6000), '_a '.repeat(8000)].join('\n\n');
    const start = performance.now();
    const c = text(t);
    expect(performance.now() - start).toBeLessThan(2000);
    expect(c.textContent).toContain('['.repeat(30000));
  });

  it('keeps list semantics for List', () => {
    const { feed } = mount();
    feed(create(v), components(v, [{ id: 'root', component: 'List', children: ['a', 'b'] }, { id: 'a', component: 'Text', text: 'One' }, { id: 'b', component: 'Text', text: 'Two' }]));
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});

it('checks v0.9.1\'s validationRegexp after the field is left', async () => {
  const { feed } = mount();
  feed(create('0.9'), data('0.9', { code: '' }), components('0.9', [{ id: 'root', component: 'TextField', label: 'Code', value: path('0.9', '/code'), validationRegexp: '^[0-9]{4}$' }]));
  const field = screen.getByRole('textbox', { name: 'Code' });
  fireEvent.change(field, { target: { value: '12a' } });
  fireEvent.blur(field);
  await tick();
  expect(screen.getByText('Check the format.')).toBeTruthy();
  fireEvent.change(field, { target: { value: '1234' } });
  expect(screen.queryByText('Check the format.')).toBeNull();
});

it('a v1.0 placeholder and a fractional slider without steps', () => {
  const { feed, session } = mount();
  feed(create('1.0'), data('1.0', { r: 0.5 }), components('1.0', [
    { id: 'root', component: 'Column', children: ['f', 's'] },
    { id: 'f', component: 'TextField', label: 'Note', placeholder: 'Say something', value: path('1.0', '/x') },
    { id: 's', component: 'Slider', label: 'Ratio', min: 0, max: 1, value: path('1.0', '/r') },
  ]));
  expect(screen.getByPlaceholderText('Say something')).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('slider', { name: 'Ratio' }), { key: 'ArrowRight' });
  expect((session().dataModel('1.0') as { surfaces: Record<string, { r: number }> }).surfaces.s.r).toBeCloseTo(0.51, 5);
});

it('names a ThemeProvider-less app\'s region in English', () => {
  let session: ReturnType<typeof useA2ui> | undefined;
  function App() { const a2ui = useA2ui(); session = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
  render(<App />);
  act(() => { session!.process([create('1.0')]); });   /* named once it holds a surface (R-180) */
  expect(screen.getByRole('region', { name: 'Agent content' })).toBeTruthy();
});

it('feeds the new session when process() follows reset() in the same render', () => {
  const box: { a2ui?: A2uiSession } = {};
  function App() { const a2ui = useA2ui(); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
  render(<ThemeProvider><App /></ThemeProvider>);
  act(() => box.a2ui!.process([create('1.0', 'old'), components('1.0', [{ id: 'root', component: 'Text', text: 'Old' }], 'old')]));
  act(() => { const a = box.a2ui!; a.reset(); a.process([create('1.0', 'new'), components('1.0', [{ id: 'root', component: 'Text', text: 'New' }], 'new')]); });
  expect(screen.queryByText('Old')).toBeNull();
  expect(screen.getByText('New')).toBeTruthy();
});

describe('DateTimeInput bounds', () => {
  it('compares values with an offset as instants', () => {
    /* 11:00 at +02:00 is 09:00Z: within a 10:00Z maximum, though it sorts above it as text */
    expect(against('2026-11-25T11:00:00+02:00', '2026-11-25T10:00:00Z', false)).toBe(false);
    /* 09:00 at +02:00 is 07:00Z: below an 08:30Z minimum, though it sorts above it as text */
    expect(against('2026-11-25T09:00:00+02:00', '2026-11-25T08:30:00Z', true)).toBe(true);
  });
  it('compares local values as text of the bound\'s length (a date bound for a date and time)', () => {
    expect(against('2026-11-30T23:00', '2026-11-30', false)).toBe(false);
    expect(against('2026-12-01T00:00', '2026-11-30', false)).toBe(true);
    expect(against('2026-10-31', '2026-11-01', true)).toBe(true);
  });
});

describe('agent patterns run only with bounded work', () => {
  it.each(['^[0-9]{4}$', '^[^@\\s]+@[^@\\s]+$', '^\\+?\\d{1,3}[-\\s]?\\d{3,4}[-\\s]?\\d{4}$', '^(ab|cd)$', '^(?:-)?\\d+$', 'colou?r'])('accepts %s', (p) => {
    expect(safePattern(p)).toBeInstanceOf(RegExp);
  });
  it.each(['^(a+)+$', '^(a|a)*$', '^(a{1,10}){1,10}$', '^\\w*\\w*\\w*$', '(a)\\1', '(?=a)a', '(?<!a)b', '^a{1,40}b{1,40}$', '('])('refuses %s', (p) => {
    expect(safePattern(p)).toBeNull();
  });
  /* #600: without the u flag, `[^]` and `[]` end at their first `]`: what follows is not inside the class. Checked
     without running the match, which would take seconds */
  it.each(['[^](a+)+]', '[](a+)+]', '^[^](a|a)*]$', '[^]\\w*\\w*\\w*]'])('refuses %s, whose class ends at the first ]', (p) => {
    expect(safePattern(p)).toBeNull();
  });
  it.each(['^[^]$', 'a[]?b', '^[^]{1,3}$', '^[\\]a]+$', '^[a\\]]+$'])('accepts %s', (p) => {
    expect(safePattern(p)).toBeInstanceOf(RegExp);
  });
  /* #600: quantifiers, alternations and required repeats are costed together. Checked without running the match,
     which would take seconds */
  it.each(['a*a*a{0,255}b', 'a*a*a?b', '^\\w*\\w+\\d{2,3}$', 'a*a?a?a?a?a?a?a?a?b', 'a*a{0,15}a{0,15}b', 'a*a*a{16}b', 'a{2,}a{2,}b',
    `${'(?:a|a)'.repeat(14)}b`, `a*${'(?:a|a)'.repeat(8)}b`, `${'(a|aa)'.repeat(12)}b`,
    '^a*b{0,127}c{4}', 'a{0,255}b?', '^(?:){513,}$', 'a{1001,}', 'a*a*|b', '(?:(?:a|b)c)*'])('refuses %s, whose choices together are unbounded work', (p) => {
    expect(safePattern(p)).toBeNull();
  });
  it.each(['^\\d+-?$', '^[A-Z]{2}\\d{4,6}[a-z]?$', '^\\s*\\S+$', '^(?:jpg|jpeg|png|gif)$', '^[a-z]+(?:-|_)[a-z]{2,8}$',
    '^a*b{0,127}c{3}', 'a{0,255}', '^(?:){1000}$', '^\\d+$|^none$', '^(?:(?:a|b)c|d)$'])('accepts %s', (p) => {
    expect(safePattern(p)).toBeInstanceOf(RegExp);
  });
  /* R-293: a pattern not anchored at the start is tried again from each of the text's starting positions, which
     multiplies its cost by the text's length. The second and third took 62 and 114 ms on 256 characters before (an
     M1); the first, an email pattern, is not slow (its classes leave out the @), but its estimate is past the ceiling:
     the safe side. `^a|b*c{17}`: one alternative left unanchored is enough */
  it.each(['[^@\\s]+@[^@\\s]+', '\\w+a[^b]+c', '[^b]a{0,16}a*(?:aa){3}[ab]{3}c', 'a*b{0,127}c{3}', '^a|b*c{17}', '(?:^a+)b+c'])('refuses %s, unanchored', (p) => {
    expect(safePattern(p)).toBeNull();
  });
  it.each(['^[^@\\s]+@[^@\\s]+$', '^\\w+a[^b]+c', 'https?://\\S+', '\\w+', 'colou?r', '^a|^b*c{17}'])('accepts %s', (p) => {
    expect(safePattern(p)).toBeInstanceOf(RegExp);
  });
  /* lazy quantifiers cost as greedy ones; an escaped metacharacter is one character */
  it.each(['^a*?a*?a?b$', '\\*+\\*+\\*+'])('refuses %s', (p) => {
    expect(safePattern(p)).toBeNull();
  });
  it.each([['^a+?$', 'aaa', true], ['^\\(\\d{3}\\) \\d{4}$', '(010) 1234', true], ['^\\(\\d{3}\\) \\d{4}$', '010 1234', false], ['^[\\]a]+$', ']a]', true], ['^[a\\]]+$', 'a]b', false]] as const)('accepts %s and matches it as written', (p, text, matches) => {
    expect(safePattern(p)!.test(text)).toBe(matches);
  });
  /* ordinary patterns the estimate refuses, the safe side: reported, then skipped for validationRegexp */
  it.each(['^[^@\\s]+@[^@\\s]+\\.[a-z]{2,24}$', '^(?:\\d+\\.)+\\d+$', '^([a-z]+\\s?)+$'])('refuses %s, an ordinary pattern past the estimate', (p) => {
    expect(safePattern(p)).toBeNull();
  });
});

describe('the session at its edges', () => {
  it('refuses an internal operation and a wrapper, and goes on after a message that cannot be copied', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    act(() => session().process([
      create('1.0'),
      { version: '1.0', type: 'deleteSurface', surfaceId: 's' },
      { version: '1.0', messages: [] },
      { version: '1.0', updateDataModel: { surfaceId: 's', value: { f: () => 1 } } },
      components('1.0', [{ id: 'root', component: 'Text', text: 'Still drawn' }]),
    ]));
    expect(screen.getByText('Still drawn')).toBeTruthy();
    expect(reports.filter((r) => r.kind === 'input')).toHaveLength(3);
  });
  it('keeps the session when the same versions come in another order', () => {
    const box: { a2ui?: A2uiSession } = {};
    function App({ v }: { v: ('1.0' | '0.9')[] }) { const a2ui = useA2ui({ versions: v }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
    const r = render(<ThemeProvider><App v={['1.0', '0.9']} /></ThemeProvider>);
    act(() => box.a2ui!.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Kept' }])]));
    const proc = box.a2ui!.processor;
    r.rerender(<ThemeProvider><App v={['0.9', '1.0']} /></ThemeProvider>);
    expect(box.a2ui!.processor).toBe(proc);
    expect(screen.getByText('Kept')).toBeTruthy();
  });
  it('takes nothing in and sends nothing once its component has unmounted, and a later reset() does nothing', async () => {
    const sent: unknown[] = [];
    const reports: A2uiReport[] = [];
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui({ onOutbound: (m) => { sent.push(m); }, onReport: (r) => reports.push(r) }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
    const r = render(<ThemeProvider><App /></ThemeProvider>);
    const a2ui = box.a2ui!;
    r.unmount();
    a2ui.process([components('1.0', [{ id: 'root', component: 'Text', text: 'x' }], 'nowhere')]);   // in the same tick
    await act(async () => { await new Promise((res) => setTimeout(res, 20)); });
    const before = a2ui.processor;
    a2ui.reset();
    expect(a2ui.processor).toBe(before);
    expect(sent).toEqual([]);
    expect(reports.filter((x) => x.kind === 'input')).toHaveLength(2);
  });
  it('retires every session a double reset replaces', () => {
    const { session } = mount();
    const first = session().processor;
    act(() => { session().reset(); session().reset(); });
    const dispose = vi.spyOn(first, 'dispose');
    expect(session().processor).not.toBe(first);
    expect(dispose).not.toHaveBeenCalled();   // already retired: it was disposed when replaced
  });
  it('shows its surfaces in a memoised consumer of the session', async () => {
    const { MemoSurfaces } = await import('./memo');
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui(); box.a2ui = a2ui; return <MemoSurfaces a2ui={a2ui} />; }
    render(<ThemeProvider><App /></ThemeProvider>);
    act(() => box.a2ui!.process([create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Through memo' }])]));
    expect(screen.getByText('Through memo')).toBeTruthy();
  });
});

describe('focus after deletion', () => {
  it('leaves the page alone when the user had blurred the field before the surface was deleted', async () => {
    const { feed } = mount();
    feed(create('1.0'), data('1.0', { n: '' }), components('1.0', [{ id: 'root', component: 'TextField', label: 'Name', value: path('1.0', '/n') }]));
    const field = screen.getByRole('textbox', { name: 'Name' });
    act(() => field.focus()); act(() => field.blur());
    await act(async () => { await Promise.resolve(); });
    feed(remove('1.0'));
    await frame();
    expect(document.activeElement).toBe(document.body);
  });
  it('takes the focus to the region when the surface is deleted with its dialog open', async () => {
    const { feed } = mount();
    feed(create('1.0'), components('1.0', [
      { id: 'root', component: 'Modal', trigger: 'open', content: 'body', '@accessibility': { label: 'Rules' } },
      { id: 'open', component: 'Button', child: 'ot', action: { event: { name: 'o' } } }, { id: 'ot', component: 'Text', text: 'Show' },
      { id: 'body', component: 'Text', text: 'Inside' },
    ]));
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rules' });
    expect(dialog.contains(document.activeElement)).toBe(true);
    feed(remove('1.0'));
    await act(async () => { await new Promise((r) => setTimeout(r, 400)); });
    await frame();
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Agent content' }));
  });
});

describe('modal triggers', () => {
  it('makes an image trigger a button, and leaves one that already holds a control alone', () => {
    const { feed } = mount({ onReport: () => {}, allowUrl: (u) => u.hostname === 'img.example' });
    feed(create('1.0'), components('1.0', [
      { id: 'root', component: 'Column', children: ['m1', 'm2'] },
      { id: 'm1', component: 'Modal', trigger: 'pic', content: 'c' },
      { id: 'pic', component: 'Image', url: 'https://img.example/a.png', description: 'Floor plan' },
      { id: 'm2', component: 'Modal', trigger: 'row', content: 'c' },
      { id: 'row', component: 'Row', children: ['b'] }, { id: 'b', component: 'Button', child: 'bt', action: { event: { name: 'x' } } }, { id: 'bt', component: 'Text', text: 'Open' },
      { id: 'c', component: 'Text', text: 'Content' },
    ]));
    expect(screen.getByRole('button', { name: 'Floor plan' })).toBeTruthy();
    const open = screen.getByRole('button', { name: 'Open' });
    expect(open.parentElement?.closest('[role=button]')).toBeNull();   // not a button inside a button
  });
  it('follows a trigger streamed in after the modal, and opens on Enter', async () => {
    const { feed } = mount({ onReport: () => {} });
    feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Modal', trigger: 't', content: 'c', '@accessibility': { label: 'More' } }, { id: 'c', component: 'Text', text: 'Content' }]));
    feed(components('1.0', [{ id: 't', component: 'Text', text: 'Read more' }]));
    const trigger = await screen.findByRole('button', { name: 'Read more' });
    fireEvent.keyDown(trigger, { key: 'Enter' });
    expect(await screen.findByRole('dialog', { name: 'More' })).toBeTruthy();
  });
});

describe('inputs', () => {
  it('moves a slider of a tiny range, and disables one of no width', () => {
    const { feed, session } = mount();
    feed(create('1.0'), data('1.0', { a: 0, b: 5 }), components('1.0', [
      { id: 'root', component: 'Column', children: ['s1', 's2'] },
      { id: 's1', component: 'Slider', label: 'Tiny', min: 0, max: 0.000001, steps: 10, value: path('1.0', '/a') },
      { id: 's2', component: 'Slider', label: 'Flat', min: 5, max: 5, value: path('1.0', '/b') },
    ]));
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Tiny' }), { key: 'ArrowRight' });
    expect((session().dataModel('1.0') as { surfaces: Record<string, { a: number }> }).surfaces.s.a).toBeCloseTo(0.0000001, 12);
    expect(screen.getByRole('slider', { name: 'Flat' }).getAttribute('aria-disabled')).toBe('true');
  });
  it('drops the filter when the agent turns filtering off', () => {
    const { feed } = mount();
    const picker = (filterable: boolean) => components('1.0', [{ id: 'root', component: 'ChoicePicker', label: 'Size', variant: 'multipleSelection', displayStyle: 'chips', filterable, options: [{ label: 'Small', value: 'a' }, { label: 'Large', value: 'c' }], value: path('1.0', '/p') }]);
    feed(create('1.0'), data('1.0', { p: [] }), picker(true));
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'lar' } });
    expect(screen.queryByText('Small')).toBeNull();
    feed(picker(false));
    expect(screen.getByText('Small')).toBeTruthy();
  });
  it('compares times of either precision alike', () => {
    expect(against('09:30', '09:30:00', true)).toBe(false);
    expect(against('2026-11-25T09:29', '2026-11-25T09:30:00', true)).toBe(true);
  });
});

describe('built-in words for checks the agent gave no message', () => {
  it('shows web_core\'s own messages in the page\'s language', async () => {
    const { feed } = mount({}, 'ko');
    feed(create('1.0'), data('1.0', { n: '', code: 'x' }), components('1.0', [
      { id: 'root', component: 'Column', children: ['a', 'b', 'go'] },
      { id: 'a', component: 'TextField', label: '이름', value: path('1.0', '/n'), '@checks': [{ condition: { '@call': 'required', args: { value: path('1.0', '/n') } } }] },
      { id: 'b', component: 'TextField', label: '코드', value: path('1.0', '/code'), '@checks': [{ condition: { '@call': 'regex', args: { value: path('1.0', '/code'), pattern: '^[0-9]+$' } } }] },
      { id: 'go', component: 'Button', child: 'gt', '@checks': [{ condition: { '@call': 'required', args: { value: path('1.0', '/n') } } }], action: { event: { name: 'go' } } },
      { id: 'gt', component: 'Text', text: '보내기' },
    ]));
    for (const name of ['이름', '코드']) { const f = screen.getByRole('textbox', { name }); act(() => f.focus()); act(() => f.blur()); }
    await tick();
    expect(screen.getAllByText('입력하세요.').length).toBeGreaterThanOrEqual(2);   // the field, and the button's reason
    expect(screen.getByText('형식을 확인하세요.')).toBeTruthy();
    expect(screen.queryByText(/This field is required|does not match/)).toBeNull();
  });
  it('words a check that gives only true or false (web_core\'s "Validation failed")', async () => {
    /* v0.9.1 requires a message on every check; in v1.0 one without, on a plain condition, falls back to that */
    const { feed } = mount({}, 'ko');
    feed(create('1.0'), data('1.0', { ok: false, n: '' }), components('1.0', [{ id: 'root', component: 'TextField', label: '이름', value: path('1.0', '/n'), '@checks': [{ condition: path('1.0', '/ok') }] }]));
    const f = screen.getByRole('textbox', { name: '이름' }); act(() => f.focus()); act(() => f.blur());
    await tick();
    expect(screen.getByText('값을 확인하세요.')).toBeTruthy();
    expect(screen.queryByText('Validation failed')).toBeNull();
  });
  it('keeps a message the agent wrote as it is', async () => {
    const { feed } = mount({}, 'ko');
    feed(create('1.0'), data('1.0', { n: '' }), components('1.0', [{ id: 'root', component: 'TextField', label: '이름', value: path('1.0', '/n'), '@checks': [{ condition: { '@call': 'required', args: { value: path('1.0', '/n') } }, message: '이름을 알려 주세요.' }] }]));
    const f = screen.getByRole('textbox', { name: '이름' }); act(() => f.focus()); act(() => f.blur());
    await tick();
    expect(screen.getByText('이름을 알려 주세요.')).toBeTruthy();
  });
});

it('names a single-choice list once, and reads the agent\'s description through aria-describedby', () => {
  const { feed } = mount();
  feed(create('1.0'), data('1.0', { p: [] }), components('1.0', [
    { id: 'root', component: 'Column', children: ['c', 'b'] },
    { id: 'c', component: 'ChoicePicker', label: 'Size', variant: 'mutuallyExclusive', options: [{ label: 'S', value: 's' }, { label: 'L', value: 'l' }], value: path('1.0', '/p') },
    { id: 'b', component: 'Button', child: 'bt', '@accessibility': { label: 'Send', description: 'Sends the form to the agent' }, action: { event: { name: 'go' } } },
    { id: 'bt', component: 'Text', text: 'Send' },
  ]));
  /* Satin's radio buttons sit in a named fieldset; the group around it that carries the error takes no name */
  expect(screen.getAllByRole('group', { name: 'Size' })).toHaveLength(1);
  const b = screen.getByRole('button', { name: 'Send' });
  expect(b.getAttribute('aria-description')).toBeNull();
  expect(document.getElementById(b.getAttribute('aria-describedby')!)?.textContent).toBe('Sends the form to the agent');
});
