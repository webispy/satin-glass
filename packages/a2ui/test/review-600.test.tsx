/* The review of #600: each case here failed before its fix. */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { A2uiSurface as Surface } from '@a2ui/react';
import { MessageProcessor } from '@a2ui/web_core';
import { ThemeProvider, createTheme } from '@satin-glass/react';
import { A2uiProvider, satinCatalogs, type A2uiReport } from '../src';
import { A2uiSlider } from '../src/components/inputs';
import { call, checks, components, create, data, mount, path, tick, type V } from './helpers';

/* #606: an envelope the feed cannot even describe is reported and skipped; the ones after it still apply */
describe('a feed with an envelope that throws when it is read', () => {
  const text = (t: string) => components('1.0', [{ id: 'root', component: 'Text', text: t }]);
  const inputs = (reports: A2uiReport[]) => reports.filter((r) => r.kind === 'input').map((r) => (r as { message: string }).message);
  it('goes on after a JSONL line whose version cannot be converted to a string', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const lines = [JSON.stringify(create('1.0')), '{"version":{"toString":null}}', '{"version":{"toString":null,"valueOf":null},"createSurface":{}}', JSON.stringify(text('After it'))].join('\n');
    expect(() => act(() => session().process(lines))).not.toThrow();
    expect(screen.getByText('After it')).toBeTruthy();
    expect(inputs(reports)).toHaveLength(2);
    expect(inputs(reports)[0]).toMatch(/protocol version .*object.* was refused/);
  });
  it.each([
    ['a number', 1, /version 1 \(a number, not text\)/],
    ['null', null, /version null \(not text\)/],
    ['an array', ['1.0'], /version that is an array, not text,/],
    ['a function that cannot be converted', Object.assign(() => {}, { toString: null }), /version that is a function, not text,/],
    ['a symbol', Symbol('v'), /version that is a symbol, not text,/],
  ])('says what a version that is %s is, without converting it', (_, version, said) => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    expect(() => act(() => session().process([{ version, createSurface: {} }, create('1.0'), text('Still fed')]))).not.toThrow();
    expect(screen.getByText('Still fed')).toBeTruthy();
    expect(inputs(reports)).toHaveLength(1);
    expect(inputs(reports)[0]).toMatch(said);
  });
  it('keeps saying a text version and a missing one as before', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    act(() => session().process([{ version: '0.7', createSurface: {} }, { createSurface: {} }]));
    expect(inputs(reports)).toEqual([
      'A message of protocol version 0.7 was refused: this session accepts 1.0, v0.9, v0.9.1, 0.9, 0.9.1.',
      'A message of protocol version 0.8 (no version) was refused: this session accepts 1.0, v0.9, v0.9.1, 0.9, 0.9.1.',
    ]);
  });
  it('reports an envelope that throws as it is read, and applies the next', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const trap = new Proxy({}, { ownKeys() { throw new Error('no keys'); }, get() { throw new Error('no value'); } });
    expect(() => act(() => session().process([create('1.0'), trap, text('Past the trap')]))).not.toThrow();
    expect(screen.getByText('Past the trap')).toBeTruthy();
    expect(inputs(reports)).toHaveLength(1);
    expect(inputs(reports)[0]).toBe('A message that could not be read (no value) was refused.');
  });
  it('reports a place in the feed that throws when it is read, and applies the next', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const feed: unknown[] = [create('1.0'), {}, text('Past the gap')];
    Object.defineProperty(feed, 1, { get() { throw new Error('unreadable'); } });
    expect(() => act(() => session().process(feed))).not.toThrow();
    expect(screen.getByText('Past the gap')).toBeTruthy();
    expect(inputs(reports)).toEqual(['A message that could not be read (unreadable) was refused.']);
  });
  it('refuses a feed it cannot read at all', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const gone = Proxy.revocable([], {}); gone.revoke();
    expect(() => act(() => session().process(gone.proxy))).not.toThrow();
    expect(inputs(reports)).toHaveLength(1);
    expect(inputs(reports)[0]).toMatch(/^Input that could not be read \(.*\) was refused\.$/);
  });
  it.each([['no number', Symbol('n')], ['endless', Infinity], ['a fraction', 1.5]])('refuses a feed whose length is %s', (_, length) => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    const feed = new Proxy([create('1.0')], { get: (target, key, self) => (key === 'length' ? length : Reflect.get(target, key, self)) });
    expect(() => act(() => session().process(feed))).not.toThrow();
    expect(inputs(reports)).toEqual(['Input that could not be read (its length is not a count) was refused.']);
  });
  it('reports an envelope the processor throws on, and applies the next', () => {
    const reports: A2uiReport[] = [];
    const { session } = mount({ onReport: (r) => reports.push(r) });
    act(() => session().process(create('1.0')));
    const proc = session().processor, real = proc.processMessages.bind(proc);
    /* an error whose message cannot be read either: the report still says something */
    const spy = vi.spyOn(proc, 'processMessages').mockImplementationOnce(() => { throw Object.defineProperty(new Error(), 'message', { get() { throw new Error('no message'); } }); }).mockImplementation(real);
    expect(() => act(() => session().process([text('Thrown on'), text('After the throw')]))).not.toThrow();
    spy.mockRestore();
    expect(inputs(reports)).toEqual(['A message could not be processed (an error with no message).']);
    expect(screen.getByText('After the throw')).toBeTruthy();
    expect(screen.queryByText('Thrown on')).toBeNull();
  });
});

/* #604: an app that owns its processor draws each surface with @a2ui/react's own A2uiSurface inside an A2uiProvider:
   a blocked button there shows and focuses the fields of its own surface only */
describe.each<V>(['1.0', '0.9'])('a blocked button on a surface the app draws itself, in v%s', (v) => {
  const form = (surfaceId: string) => [
    create(v, surfaceId), data(v, { email: '' }, surfaceId),
    components(v, [
      { id: 'root', component: 'Column', children: ['email', 'send'] },
      { id: 'email', component: 'TextField', label: 'Email', value: path(v, '/email'),
        ...checks(v, [{ condition: call(v, 'length', { value: path(v, '/email'), min: 3 }), message: 'Give an address.' }]) },
      { id: 'send', component: 'Button', child: 'st', action: { event: { name: 'send' } },
        ...checks(v, [{ condition: call(v, 'length', { value: path(v, '/email'), min: 3 }), message: 'Not yet.' }]) },
      { id: 'st', component: 'Text', text: 'Send' },
    ], surfaceId),
  ];
  const drawn = (ids: string[], surfaces: string[]) => {
    const proc = new MessageProcessor(satinCatalogs({ versions: [v] }));
    proc.processMessages(surfaces.flatMap(form) as never);
    return render(
      <ThemeProvider theme={createTheme({ locale: 'en' })}><A2uiProvider>
        {ids.map((id, i) => <div key={i} data-testid={`box-${i}`}><Surface surface={proc.model.surfacesMap.get(id) as never} /></div>)}
      </A2uiProvider></ThemeProvider>,
    );
  };
  const press = async (box: HTMLElement) => {
    await act(async () => { fireEvent.click(within(box).getByRole('button', { name: 'Send' })); await Promise.resolve(); });
    await tick();
  };
  it('shows and focuses the field of its own surface, not one bound to the same path on another', async () => {
    drawn(['a', 'b'], ['a', 'b']);
    const first = screen.getByTestId('box-0'), second = screen.getByTestId('box-1');
    await press(second);
    expect(within(second).getByText('Give an address.')).toBeTruthy();
    expect(document.activeElement).toBe(within(second).getByRole('textbox', { name: 'Email' }));
    expect(within(first).queryByText('Give an address.')).toBeNull();
    expect(within(first).getByRole('textbox', { name: 'Email' }).getAttribute('aria-invalid')).not.toBe('true');
  });
  it('and the other way round: the first surface\'s button leaves the second\'s field as it was', async () => {
    drawn(['a', 'b'], ['a', 'b']);
    const first = screen.getByTestId('box-0'), second = screen.getByTestId('box-1');
    await press(first);
    expect(within(first).getByText('Give an address.')).toBeTruthy();
    expect(document.activeElement).toBe(within(first).getByRole('textbox', { name: 'Email' }));
    expect(within(second).queryByText('Give an address.')).toBeNull();
    expect(within(second).getByRole('textbox', { name: 'Email' }).getAttribute('aria-invalid')).not.toBe('true');
  });
  it('still finds its own surface\'s field when the surface is drawn alone', async () => {
    drawn(['a'], ['a']);
    const box = screen.getByTestId('box-0');
    await press(box);
    expect(within(box).getByText('Give an address.')).toBeTruthy();
    expect(document.activeElement).toBe(within(box).getByRole('textbox', { name: 'Email' }));
  });
});

/* #604: a Slider with no `steps` (v0.9.1 has none) moves in whole numbers between whole bounds, and a value that is
   not a number sits at the minimum instead of reaching Satin's Slider as NaN */
describe('a Slider with no steps', () => {
  const slider = (v: V, props: Record<string, unknown>, value: unknown, name = 'Rating') => {
    const m = mount({ onReport: () => {} });
    m.feed(create(v), data(v, { n: value }), components(v, [{ id: 'root', component: 'Slider', label: 'Rating', value: path(v, '/n'), ...props }]));
    const el = screen.getByRole('slider', { name });
    return { el, right: () => fireEvent.keyDown(el, { key: 'ArrowRight' }), n: () => (m.session().dataModel(v) as { surfaces: Record<string, { n: unknown }> }).surfaces.s.n };
  };
  it.each<V>(['1.0', '0.9'])('writes whole numbers for a range of 1 to 5, in v%s', (v) => {
    const s = slider(v, { min: 1, max: 5 }, 1);
    expect(s.el.getAttribute('aria-valuetext')).toBe('1');
    s.right();
    expect(s.n()).toBe(2);
    s.right(); s.right(); s.right(); s.right();
    expect(s.n()).toBe(5);
  });
  it('writes whole numbers for whole bounds further apart than its 100 positions', () => {
    const s = slider('0.9', { min: 0, max: 250 }, 0);
    const seen: unknown[] = [];
    for (let i = 0; i < 4; i++) { s.right(); seen.push(s.n()); }
    expect(seen).toEqual([3, 5, 8, 10]);
    fireEvent.keyDown(s.el, { key: 'End' });
    expect(s.n()).toBe(250);
  });
  it.each([0, 0.5, 1])('still moves a share, 0 to 1, in hundredths from %s', (from) => {
    const s = slider('0.9', { min: 0, max: 1 }, from);
    fireEvent.keyDown(s.el, { key: from === 1 ? 'ArrowLeft' : 'ArrowRight' });
    expect(s.n()).toBeCloseTo(from === 1 ? 0.99 : from + 0.01, 10);
  });
  it('keeps its 100 exact positions between whole bounds once a value has a fraction', () => {
    const m = mount();
    m.feed(create('0.9'), data('0.9', { n: 0.7 }), components('0.9', [{ id: 'root', component: 'Slider', label: 'Temperature', min: 0, max: 2, value: path('0.9', '/n') }]));
    const el = screen.getByRole('slider', { name: 'Temperature' });
    const n = () => (m.session().dataModel('0.9') as { surfaces: Record<string, { n: number }> }).surfaces.s.n;
    expect(el.getAttribute('aria-valuetext')).toBe('0.7');
    fireEvent.keyDown(el, { key: 'ArrowRight' });
    expect(n()).toBeCloseTo(0.72, 10);
    /* a whole value written on the way does not bring the whole numbers back under the hand */
    for (let i = 0; i < 14; i++) fireEvent.keyDown(el, { key: 'ArrowRight' });
    expect(n()).toBe(1);
    fireEvent.keyDown(el, { key: 'ArrowRight' });
    expect(n()).toBeCloseTo(1.02, 10);
  });
  it.each([['text', 'abc'], ['an object', { a: 1 }], ['an object that cannot be converted', { toString: null, valueOf: null }], ['a list', [3]], ['true', true]])('sits at the minimum for a value that is %s', (_, value) => {
    const s = slider('0.9', { min: 2, max: 6 }, value);
    expect(s.el.getAttribute('aria-valuenow')).toBe('0');
    expect(s.el.getAttribute('aria-valuetext')).toBe('2');
    s.right();
    expect(s.n()).toBe(3);
  });
  it('reads a number written as text', () => {
    const s = slider('0.9', { min: 2, max: 6 }, '4');
    expect(s.el.getAttribute('aria-valuetext')).toBe('4');
  });
  /* the processor refuses such a component by its schema; a processor of the app's own may not */
  const direct = (props: Record<string, unknown>) => {
    const written: number[] = [];
    const r = { props: { label: 'Rating', value: 0, setValue: (x: number) => written.push(x), ...props }, buildChild: () => null, context: { componentModel: { id: 'x', properties: {} } } };
    render(<ThemeProvider theme={createTheme({ locale: 'en' })}><A2uiProvider><A2uiSlider {...(r as unknown as Parameters<typeof A2uiSlider>[0])} /></A2uiProvider></ThemeProvider>);
    const el = screen.getByRole('slider', { name: 'Rating' });
    fireEvent.keyDown(el, { key: 'ArrowRight' });
    return { el, written };
  };
  it.each([0.4, 0, -3, Number.NaN, Number.POSITIVE_INFINITY, '4'])('takes steps of %s as no steps, not as a track of no positions', (steps) => {
    const s = direct({ min: 0, max: 100, steps });
    expect(s.el.getAttribute('aria-disabled')).toBeNull();
    expect(s.el.getAttribute('aria-valuemax')).toBe('100');
    expect(s.written).toEqual([1]);
  });
  it.each([['text', { min: '5', max: 'x' }, 100, 1], ['not finite', { min: Number.NEGATIVE_INFINITY, max: Number.NaN }, 100, 1]])('takes bounds that are %s as the catalog\'s defaults', (_, bounds, top, first) => {
    const s = direct(bounds);
    expect(s.el.getAttribute('aria-valuemax')).toBe(String(top));
    expect(s.written).toEqual([first]);
  });
  it('writes finite numbers, and says them, on a range as wide as numbers go', () => {
    const s = slider('0.9', { min: 0, max: 1e308 }, 0);
    s.right();
    expect(s.n()).toBe(1e306);
    /* the product of the width and the position is past what a number holds from here on */
    s.right();
    expect(s.n()).toBe(2e306);
    fireEvent.keyDown(s.el, { key: 'End' });
    expect(s.n()).toBe(1e308);
    const top = slider('0.9', { min: 0, max: Number.MAX_VALUE, label: 'Widest' }, Number.MAX_VALUE, 'Widest');
    expect(top.el.getAttribute('aria-valuetext')).toBe(String(Number.MAX_VALUE));
  });
  it('goes to its 100 exact positions when a fraction arrives later, and back to whole numbers on other bounds', () => {
    const m = mount();
    const draw = (min: number, max: number) => components('0.9', [{ id: 'root', component: 'Slider', label: 'Level', min, max, value: path('0.9', '/n') }]);
    m.feed(create('0.9'), data('0.9', { n: 1 }), draw(0, 2));
    const el = screen.getByRole('slider', { name: 'Level' });
    const n = () => (m.session().dataModel('0.9') as { surfaces: Record<string, { n: number }> }).surfaces.s.n;
    m.feed(data('0.9', { n: 0.7 }));
    for (let i = 0; i < 16; i++) fireEvent.keyDown(el, { key: 'ArrowRight' });
    expect(n()).toBeCloseTo(1.02, 10);
    /* the agent turns the same slider into a rating: a new scale, of whole numbers */
    m.feed(data('0.9', { n: 1 }), draw(1, 5));
    fireEvent.keyDown(el, { key: 'ArrowRight' });
    expect(n()).toBe(2);
  });
  it.each([0.4, -3, Number.NaN])('takes steps of %j as none, on a rating too', (steps) => {
    expect(direct({ min: 1, max: 5, steps }).written).toEqual([2]);
  });
  it('disables a range too wide to have positions', () => {
    const s = direct({ min: -Number.MAX_VALUE, max: Number.MAX_VALUE });
    expect(s.el.getAttribute('aria-disabled')).toBe('true');
    expect(s.el.getAttribute('aria-valuenow')).toBe('0');
    expect(s.written).toEqual([]);
  });
});

/* #604: a half of a date and time chosen against one value is dropped for good when the value changes; it does not
   come back when the value returns to what it was */
describe.each<V>(['1.0', '0.9'])('a DateTimeInput\'s half-chosen value, in v%s', (v) => {
  const field = (extra: Record<string, unknown> = {}, first = '') => {
    const m = mount();
    m.feed(create(v), data(v, { when: first }), components(v, [{ id: 'root', component: 'DateTimeInput', label: 'When', enableDate: true, enableTime: true, value: path(v, '/when'), ...extra }]));
    const shown = () => [...m.container.querySelectorAll('.sg-select__value')].map((e) => (e.querySelector('.sg-select__placeholder') ? '' : e.textContent ?? ''));
    const when = () => (m.session().dataModel(v) as { surfaces: Record<string, { when: string }> }).surfaces.s.when;
    const pickDay = async (iso?: string) => {
      fireEvent.click(m.container.querySelectorAll<HTMLElement>('button.sg-select')[0]);
      const panel = await screen.findByRole('dialog');
      const day = iso ? panel.querySelector<HTMLElement>(`.sg-day[data-date="${iso}"]`)! : panel.querySelector<HTMLElement>('.sg-day[tabindex="0"]')!;
      fireEvent.click(day);
      return day.getAttribute('data-date')!;
    };
    return { ...m, shown, when, pickDay };
  };
  it('does not bring a date chosen alone back when the value returns to empty', async () => {
    const f = field();
    await f.pickDay();
    expect(f.shown()[0]).not.toBe('');
    expect(f.when()).toBe('');
    f.feed(data(v, { when: '2026-03-04T10:00' }));
    expect(f.shown()[0]).toMatch(/Mar 4, 2026/);
    f.feed(data(v, { when: '' }));
    expect(f.shown()).toEqual(['', '']);
  });
  it('does not bring a refusal back when the value returns to the one it was refused against', async () => {
    /* the minimum's own day can be picked; with the value's time it falls before the minimum */
    const f = field({ min: '2026-03-10T09:00' }, '2026-03-12T08:00');
    await f.pickDay('2026-03-10');
    const group = screen.getByRole('group', { name: 'When' });
    act(() => { group.querySelector<HTMLElement>('button.sg-select')!.focus(); });
    act(() => { (document.activeElement as HTMLElement).blur(); });
    await tick();
    expect(screen.getByText('Choose a value within the allowed range.')).toBeTruthy();
    expect(f.when()).toBe('2026-03-12T08:00');
    f.feed(data(v, { when: '2026-03-20T10:00' }));
    expect(screen.queryByText('Choose a value within the allowed range.')).toBeNull();
    f.feed(data(v, { when: '2026-03-12T08:00' }));
    expect(screen.queryByText('Choose a value within the allowed range.')).toBeNull();
    expect(f.shown()[0]).toMatch(/Mar 12, 2026/);
  });
});
