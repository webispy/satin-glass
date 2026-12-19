/* The review of #600: the cases its fixes are held to. */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { A2uiSurface as Surface } from '@a2ui/react';
import { MessageProcessor } from '@a2ui/web_core';
import { ThemeProvider, createTheme } from '@satin-glass/react';
import { A2uiProvider, A2uiSurfaces, satinCatalogs, useA2ui, type A2uiReport } from '../src';
import { A2uiSlider, against, boundDay } from '../src/components/inputs';
import { a11y, call, checks, components, create, data, mount, path, tick, type V } from './helpers';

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

/* #604: the calendar's limits are worked out in the offset the value carries, not in the device's time zone: a day
   the value may fall on can be picked wherever the device is */
describe('a DateTimeInput\'s calendar limits for bounds with an offset', () => {
  /* Node reads TZ again whenever it is set */
  afterEach(() => { vi.unstubAllEnvs(); });
  const calendar = async (tz: string, when: string, bounds: Record<string, string>, v: V = '1.0', flags: Record<string, unknown> = { enableDate: true, enableTime: true }) => {
    vi.stubEnv('TZ', tz);
    expect(new Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(tz);
    const m = mount();
    m.feed(create(v), data(v, { when }), components(v, [{ id: 'root', component: 'DateTimeInput', label: 'When', ...flags, value: path(v, '/when'), ...bounds }]));
    fireEvent.click(m.container.querySelectorAll<HTMLElement>('button.sg-select')[0]);
    const panel = await screen.findByRole('dialog');
    const day = (iso: string) => panel.querySelector<HTMLElement>(`.sg-day[data-date="${iso}"]`);
    /* a day that is not in the month shown is neither on nor off: the test is wrong */
    const off = (iso: string) => { const el = day(iso); if (!el) throw new Error(`${iso} is not shown`); return el.getAttribute('aria-disabled') === 'true'; };
    return { day, off, when: () => (m.session().dataModel(v) as { surfaces: Record<string, { when: string }> }).surfaces.s.when };
  };
  it.each(['Asia/Seoul', 'UTC', 'America/Los_Angeles'])('lets the value\'s own day be picked when the minimum falls on it in the value\'s offset, on a device in %s', async (tz) => {
    const c = await calendar(tz, '2025-12-30T21:00:00Z', { min: '2025-12-28T20:00:00Z' });
    expect(c.off('2025-12-28')).toBe(false);
    expect(c.off('2025-12-27')).toBe(true);
    fireEvent.click(c.day('2025-12-28')!);
    expect(c.when()).toBe('2025-12-28T21:00:00Z');
  });
  it.each(['UTC', 'Asia/Seoul', 'America/New_York'])('reads a minimum late in a day west of UTC as that day for a value there, on a device in %s', async (tz) => {
    const c = await calendar(tz, '2026-12-05T23:45-05:00', { min: '2026-12-01T23:30-05:00' });
    expect(c.off('2026-12-01')).toBe(false);
    fireEvent.click(c.day('2026-12-01')!);
    expect(c.when()).toBe('2026-12-01T23:45-05:00');
  });
  it.each(['UTC', 'Asia/Seoul', 'Pacific/Honolulu'])('works out both limits in the value\'s offset when the bounds are written in another, on a device in %s', async (tz) => {
    /* in +09:00 the bounds are 10 Dec 01:00 and 21 Dec 08:59 */
    const c = await calendar(tz, '2026-12-15T05:00:00+09:00', { min: '2026-12-09T16:00:00Z', max: '2026-12-20T23:59:00Z' });
    expect([c.off('2026-12-09'), c.off('2026-12-10'), c.off('2026-12-21'), c.off('2026-12-22')]).toEqual([true, false, false, true]);
    fireEvent.click(c.day('2026-12-21')!);
    expect(c.when()).toBe('2026-12-21T05:00:00+09:00');
  });
  it.each(['UTC', 'Asia/Seoul', 'America/Los_Angeles'])('takes a bound\'s date as written for a value with no offset, on a device in %s', async (tz) => {
    const c = await calendar(tz, '2026-12-05T10:00', { min: '2026-12-01T23:30-05:00', max: '2026-12-20T01:00+09:00' });
    expect([c.off('2026-11-30'), c.off('2026-12-01'), c.off('2026-12-20'), c.off('2026-12-21')]).toEqual([true, false, false, true]);
  });
  it.each(['UTC', 'Asia/Seoul', 'America/Los_Angeles'])('takes a bound\'s date as written for a date alone, whatever the value carries, on a device in %s', async (tz) => {
    const c = await calendar(tz, '2026-12-05', { min: '2026-12-02T23:30-05:00', max: '2026-12-20T01:00+09:00' }, '0.9', {});
    /* the minimum's own day is refused for a date alone (it comes before a time on that day), so it is not offered */
    expect([c.off('2026-12-02'), c.off('2026-12-03'), c.off('2026-12-20'), c.off('2026-12-21')]).toEqual([true, false, false, true]);
    fireEvent.click(c.day('2026-12-03')!);
    expect(c.when()).toBe('2026-12-03');
  });
  it('offers a date alone the day of a minimum that is a date too', async () => {
    const c = await calendar('UTC', '2026-12-05', { min: '2026-12-02', max: '2026-12-20' }, '0.9', {});
    expect([c.off('2026-12-01'), c.off('2026-12-02'), c.off('2026-12-20'), c.off('2026-12-21')]).toEqual([true, false, false, true]);
    fireEvent.click(c.day('2026-12-02')!);
    expect(c.when()).toBe('2026-12-02');
  });
  it('takes a bound\'s date as written, and compares as text, for a value whose offset no clock has', async () => {
    const c = await calendar('UTC', '2026-12-15T23:00+99:00', { max: '2026-12-20T00:00Z' });
    expect([c.off('2026-12-20'), c.off('2026-12-21'), c.off('2026-12-24')]).toEqual([false, true, true]);
    /* the day is the bound's, the time past it: refused, as text */
    fireEvent.click(c.day('2026-12-20')!);
    expect(c.when()).toBe('2026-12-15T23:00+99:00');
  });
  it('keeps a year below 100 in a bound\'s day, in the value it reads and in the one it writes', async () => {
    const day = boundDay('0100-01-01T00:30Z', -60)!;
    expect([day.getFullYear(), day.getMonth(), day.getDate()]).toEqual([99, 11, 31]);
    expect(boundDay('0099-12-31', undefined)!.getFullYear()).toBe(99);
    const c = await calendar('UTC', '0099-12-15', { max: '0099-12-20' }, '0.9', {});
    expect([c.off('0099-12-20'), c.off('0099-12-21')]).toEqual([false, true]);
    fireEvent.click(c.day('0099-12-20')!);
    expect(c.when()).toBe('0099-12-20');
  });
  it('tells a long text of times with no offset from an instant without reading it over and over', () => {
    const long = `${'T00:00'.repeat(40000)}!`, start = performance.now();
    expect(against(long, long, true)).toBe(false);
    expect(boundDay(long, 0)).toBeUndefined();
    expect(performance.now() - start).toBeLessThan(1500);
  });
  it('keeps a bound that is not a time as it was', () => {
    expect(boundDay('2026-11-01', 0)).toEqual(new Date(2026, 10, 1));
    expect(boundDay('2026-11-30T23:59', 540)).toEqual(new Date(2026, 10, 30));
    expect(boundDay('', 0)).toBeUndefined();
    expect(boundDay('2026-99-99T10:00Z', 0)).toEqual(new Date(2026, 98, 99));
    expect(boundDay('soon', undefined)).toBeUndefined();
  });
});

/* #604: a tab is known by its child, not by its place: the selection stays on its tab when the agent adds, removes
   or reorders tabs, and goes to the tab that took its place when the selected one is removed */
describe.each<V>(['1.0', '0.9'])('Tabs whose tabs the agent changes, in v%s', (v) => {
  const panels = ['a', 'b', 'c', 'x'].map((id) => ({ id, component: 'Text', text: `Panel ${id}` }));
  const tabs = (...list: [string, string?][]) => components(v, [{ id: 'root', component: 'Tabs', tabs: list.map(([title, child]) => ({ title, ...(child ? { child } : {}) })) }, ...panels]);
  const selected = () => screen.getAllByRole('tab').filter((t) => t.getAttribute('aria-selected') === 'true').map((t) => t.textContent);
  const panel = () => screen.getByRole('tabpanel').textContent;
  /* (the panel's content is drawn again all the same when its tab changes place: @a2ui/react 0.17 makes a new node
     for a tab's child whose place in `tabs` changed) */
  it('keeps the selection on its tab when a tab is inserted before it, or the tabs change order', async () => {
    const { feed } = mount();
    feed(create(v), tabs(['One', 'a'], ['Two', 'b']));
    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
    await waitFor(() => expect(panel()).toBe('Panel b'));
    feed(tabs(['Zero', 'x'], ['One', 'a'], ['Two', 'b']));
    expect(selected()).toEqual(['Two']);
    await waitFor(() => expect(panel()).toBe('Panel b'));
    feed(tabs(['Two', 'b'], ['One', 'a']));
    expect(selected()).toEqual(['Two']);
    await waitFor(() => expect(panel()).toBe('Panel b'));
    /* a new title on the same child is the same tab */
    feed(tabs(['Second', 'b'], ['One', 'a']));
    expect(selected()).toEqual(['Second']);
  });
  it('moves the focus to the tab that takes a removed tab\'s place, and leaves a focus elsewhere alone', async () => {
    const { feed } = mount();
    feed(create(v), tabs(['One', 'a'], ['Two', 'b'], ['Three', 'c']));
    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
    act(() => screen.getByRole('tab', { name: 'Two' }).focus());
    feed(tabs(['One', 'a'], ['Three', 'c']));
    expect(selected()).toEqual(['Three']);
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Three' }));
    /* B's latest place is remembered: moved to the front and then removed, the tab now first takes over */
    feed(tabs(['Three', 'c'], ['One', 'a']));
    expect(selected()).toEqual(['Three']);
    feed(tabs(['One', 'a']));
    expect(selected()).toEqual(['One']);
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'One' }));
    feed(tabs(['One', 'a'], ['Two', 'b']));
    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
    /* the selected tab goes while the focus is somewhere else: the focus stays there */
    const other = document.body.appendChild(document.createElement('button'));
    act(() => other.focus());
    feed(tabs(['One', 'a']));
    expect(selected()).toEqual(['One']);
    expect(document.activeElement).toBe(other);
    other.remove();
  });
  it('keeps the first tab selected, as it was shown, when one is inserted before it', async () => {
    const { feed } = mount();
    feed(create(v), tabs(['One', 'a'], ['Two', 'b']));
    expect(selected()).toEqual(['One']);
    feed(tabs(['Zero', 'x'], ['One', 'a'], ['Two', 'b']));
    expect(selected()).toEqual(['One']);
    await waitFor(() => expect(panel()).toBe('Panel a'));
  });
  it('selects the tab that took its place when the selected one is removed, and the last when it was the last', async () => {
    const { feed } = mount();
    feed(create(v), tabs(['One', 'a'], ['Two', 'b'], ['Three', 'c']));
    fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
    feed(tabs(['One', 'a'], ['Three', 'c']));
    expect(selected()).toEqual(['Three']);
    await waitFor(() => expect(panel()).toBe('Panel c'));
    feed(tabs(['One', 'a']));
    expect(selected()).toEqual(['One']);
    await waitFor(() => expect(panel()).toBe('Panel a'));
  });
  it('tells apart two tabs that show the same child', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const { feed } = mount();
      feed(create(v), tabs(['One', 'a'], ['Again', 'a'], ['Two', 'b']));
      expect(screen.getAllByRole('tab')).toHaveLength(3);
      fireEvent.click(screen.getByRole('tab', { name: 'Again' }));
      expect(selected()).toEqual(['Again']);
      fireEvent.click(screen.getByRole('tab', { name: 'Two' }));
      feed(tabs(['Again', 'a'], ['Two', 'b']));
      expect(selected()).toEqual(['Two']);
      expect(errors.mock.calls.filter((c) => /same key|unique "key"/.test(String(c[0])))).toEqual([]);
    } finally { errors.mockRestore(); }
  });
  it('draws no tab, and throws nothing, while the agent has sent none', () => {
    const { feed, container } = mount({ onReport: () => {} });
    feed(create(v), components(v, [{ id: 'root', component: 'Tabs', tabs: [] }, ...panels]));
    expect(container.querySelectorAll('[role=tab]')).toHaveLength(0);
    feed(tabs(['One', 'a'], ['Two', 'b']));
    expect(selected()).toEqual(['One']);
  });
});

/* #606: a Text is parsed in time linear in its length, once for each text it is given; what it draws is unchanged */
describe.each<V>(['1.0', '0.9'])('the cost of a long Text, in v%s', (v) => {
  const drawn = (text: string, extra: Record<string, unknown> = {}) => {
    const m = mount();
    m.feed(create(v), components(v, [{ id: 'root', component: 'Text', text, ...extra }]));
    return m;
  };
  /* the heading pattern tried every split of the spaces before a line separator (U+2028, U+2029: white space that
     "." does not match): 60,000 spaces took seconds */
  it('reads a heading line of many spaces before a line separator in linear time', () => {
    const t = `# ${' '.repeat(60000)}x y\n\n#${'\t  '.repeat(20000)} z `;
    const start = performance.now();
    const { container } = drawn(t);
    expect(performance.now() - start).toBeLessThan(1500);
    expect(container.querySelector('h2, h3, h4, h5, h6')).toBeNull();
    expect(container.textContent).toContain('x y');
  });
  it.each([
    ['# Title', 'Title'], ['##   Spaced out', 'Spaced out'], ['###\tTabbed', 'Tabbed'], ['# ', ''], ['# After a separator', 'After a separator'],
    ['#     Past separators', 'Past separators'], ['###### Six', 'Six'], ['# Trailing  ', 'Trailing  '],
    ['# One two', null], ['#  one ', null], ['#Title', null], ['####### Seven', null], [' # Indented', null], ['#', null],
  ])('reads %j as the heading %j, as before', (text, heading) => {
    const { container } = drawn(text);
    const h = container.querySelector('h2, h3, h4, h5, h6');
    expect(h ? h.textContent : null).toBe(heading);
    if (heading === null) expect(container.textContent).toContain(text.trim() === text ? text : text.trim());
  });
  it('reads a heading above a paragraph in one block as before', () => {
    const { container } = drawn('## Notes\nfirst line\nsecond line');
    expect(container.querySelector('h3')?.textContent).toBe('Notes');
    expect(container.querySelector('p')?.textContent).toBe('first line\nsecond line');
  });
  /* the inline pattern's own source, to tell its runs from any other pattern's */
  const inlineRuns = (spy: { mock: { contexts: unknown[] } }) => spy.mock.contexts.filter((re) => re instanceof RegExp && re.source.startsWith('!?\\[')).length;
  const texts: [string, string, Record<string, unknown>][] = [
    ['a paragraph', 'Some **bold** words and [a link](https://x.example)', {}],
    ['a heading', '# A **bold** title', {}],
    ...(v === '0.9' ? [['a heading by its variant', 'A **bold** title', { variant: 'h2' }] as [string, string, Record<string, unknown>]] : []),
    ['several blocks', '# Title\n\nSome *words*\n\n- one\n- **two**\n\n1. first\n2. second', {}],
  ];
  it.each(texts)('parses %s once, not again when it is drawn again with the same text', (_, text, extra) => {
    const exec = vi.spyOn(RegExp.prototype, 'exec');
    try {
      const m = drawn(text, extra);
      const first = inlineRuns(exec), html = m.container.innerHTML;
      expect(first).toBeGreaterThan(0);
      /* drawn again: another weight, the same text */
      m.feed(components(v, [{ id: 'root', component: 'Text', text, ...extra, weight: 2 }]));
      m.feed(components(v, [{ id: 'root', component: 'Text', text, ...extra, weight: 3 }]));
      expect(m.container.innerHTML).not.toBe(html);
      expect(inlineRuns(exec)).toBe(first);
      /* another text is parsed */
      m.feed(components(v, [{ id: 'root', component: 'Text', text: `${text} and _more_`, ...extra, weight: 3 }]));
      expect(inlineRuns(exec)).toBeGreaterThan(first);
      expect([...m.container.querySelectorAll('em')].map((e) => e.textContent)).toContain('more');
    } finally { exec.mockRestore(); }
  });
  it('draws the same for a text given again after another', () => {
    const text = 'Some **bold** words\n\n- one\n- two';
    const m = drawn(text);
    const html = m.container.innerHTML;
    m.feed(components(v, [{ id: 'root', component: 'Text', text: 'Other' }]));
    expect(m.container.textContent).toContain('Other');
    m.feed(components(v, [{ id: 'root', component: 'Text', text }]));
    expect(m.container.innerHTML).toBe(html);
  });
});

/* #605: a Modal's trigger that is a labelled Icon shows something and takes no keyboard itself, so the trigger is a
   button: a tab stop, Enter and Space, named by the icon's label */
describe.each<V>(['1.0', '0.9'])('a Modal whose trigger is an Icon, in v%s', (v) => {
  const modal = (icon: Record<string, unknown>) => components(v, [
    { id: 'root', component: 'Modal', trigger: 'i', content: 'c', ...a11y(v, 'Shipping rules') },
    { id: 'i', component: 'Icon', name: 'help', ...icon }, { id: 'c', component: 'Text', text: 'Inside' },
  ]);
  it.each(['Enter', ' '])('is a button named by the icon\'s label, and opens with %j', async (key) => {
    const { feed } = mount({ onReport: () => {} });
    feed(create(v), modal(a11y(v, 'Help')));
    const trigger = screen.getByRole('button', { name: 'Help' });
    expect(trigger.getAttribute('tabindex')).toBe('0');
    expect(trigger.querySelector('[role=img][aria-label="Help"]')).not.toBeNull();
    fireEvent.keyDown(trigger, { key });
    expect(await screen.findByRole('dialog', { name: 'Shipping rules' })).toBeTruthy();
  });
  it('opens with a click as before', async () => {
    const { feed } = mount({ onReport: () => {} });
    feed(create(v), modal(a11y(v, 'Help')));
    fireEvent.click(screen.getByRole('button', { name: 'Help' }));
    expect(await screen.findByRole('dialog', { name: 'Shipping rules' })).toBeTruthy();
  });
  it('follows a label the agent gives the icon later, and one it takes away', async () => {
    const { feed, container } = mount({ onReport: () => {} });
    feed(create(v), modal({}));
    /* an icon with no label shows nothing a button could be named by: left as it was */
    expect(container.querySelector('[role=button]')).toBeNull();
    feed(modal(a11y(v, 'Help')));
    expect(await screen.findByRole('button', { name: 'Help' })).toBeTruthy();
    feed(modal({}));
    await waitFor(() => expect(container.querySelector('[role=button]')).toBeNull());
  });
  it('is no button once the image it showed has failed to load', async () => {
    const { feed, container } = mount({ onReport: () => {} });
    feed(create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'im', content: 'c', ...a11y(v, 'Shipping rules') },
      { id: 'im', component: 'Image', url: '/plan.png', description: 'Floor plan' }, { id: 'c', component: 'Text', text: 'Inside' },
    ]));
    const trigger = await screen.findByRole('button', { name: 'Floor plan' });
    fireEvent.error(trigger.querySelector('img')!);
    /* the description stays for a screen reader, with nothing shown: not something to press */
    await waitFor(() => expect(container.querySelector('[role=button]')).toBeNull());
    expect(container.querySelector('[role=img][aria-label="Floor plan"]')).not.toBeNull();
  });
  it('names the button by the text and the icon\'s label together when the trigger holds both', () => {
    const { feed } = mount({ onReport: () => {} });
    feed(create(v), components(v, [
      { id: 'root', component: 'Modal', trigger: 'row', content: 'c', ...a11y(v, 'Shipping rules') },
      { id: 'row', component: 'Row', children: ['i', 't'] }, { id: 'i', component: 'Icon', name: 'help', ...a11y(v, 'Help') }, { id: 't', component: 'Text', text: 'Rules' },
      { id: 'c', component: 'Text', text: 'Inside' },
    ]));
    /* the visible text stays in the name as a word (WCAG 2.5.3) */
    expect(screen.getByRole('button', { name: 'Help Rules' })).toBeTruthy();
  });
});

/* #605: the surfaces' region takes the focus when the agent deletes the surface that held it; nothing in its own
   style hides the focus ring the stylesheet (or the browser) then draws for a keyboard user */
describe('the surfaces\' region as the focus\'s fallback', () => {
  it('does not reset its outline, and sets the ring in from its edge', async () => {
    const { feed } = mount();
    feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Button', child: 't', action: { event: { name: 'go' } } }, { id: 't', component: 'Text', text: 'Go' }]));
    const region = screen.getByRole('region', { name: 'Agent content' });
    expect(region.style.outline).toBe('');
    expect(region.style.outlineStyle).toBe('');
    expect(region.style.outlineWidth).toBe('');
    expect(region.style.outlineOffset).toBe('-2px');
    act(() => screen.getByRole('button', { name: 'Go' }).focus());
    feed({ version: '1.0', deleteSurface: { surfaceId: 's' } });
    await act(() => new Promise<void>((res) => requestAnimationFrame(() => res())));
    expect(document.activeElement).toBe(region);
    expect(region.getAttribute('tabindex')).toBe('-1');
  });
  it('still takes the app\'s own style over its own', () => {
    function App() { const a2ui = useA2ui(); return <A2uiSurfaces a2ui={a2ui} style={{ outlineOffset: 4, gap: 8 }} />; }
    render(<ThemeProvider theme={createTheme({ locale: 'en' })}><App /></ThemeProvider>);
    const region = document.querySelector<HTMLElement>('[tabindex="-1"]')!;   /* holding no surface, it is no region yet */
    expect(region.style.outlineOffset).toBe('4px');
    expect(region.style.gap).toBe('8px');
  });
});
