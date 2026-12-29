/* R-482: a chart says each problem with its data once, in development, up to a number of them however many malformed
   records arrive; and nothing in production. TabBar's warning has the same gate */
// components: SpanChart, SequenceChart, TransitionGraph, RibbonChart, CalendarHeatmap, TabBar
import { act, cleanup, render } from '@testing-library/react';
import { StrictMode, Suspense, type ReactElement } from 'react';
import * as development from '../src';

type Lib = typeof development;
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.resetModules(); vi.restoreAllMocks(); });
const said = (): string[] => warn.mock.calls.map((c: unknown[]) => String(c[0]));

/* the package as a production bundle has it: the gate is read once, as the module loads */
const COPY = Symbol.for('satin-glass.react.copy');
const production = async (): Promise<Lib> => {
  vi.stubEnv('NODE_ENV', 'production'); vi.resetModules();
  delete (document as unknown as Record<symbol, unknown>)[COPY];   /* not a second copy in the page */
  return import('../src');
};

/* `n` malformed records whose ids a chart has not seen in an earlier round */
const many = <T,>(round: number, n: number, f: (id: string) => T) => Array.from({ length: n }, (_, i) => f(`${round}-${i}`));
const CHARTS: [string, (lib: Lib, round: number, n: number) => ReactElement][] = [
  ['SpanChart', ({ SpanChart }, r, n) => <SpanChart aria-label="s" lanes={[{ id: 'l', label: 'L' }]} items={many(r, n, (id) => ({ id, laneId: 'gone', startedAt: 0, endedAt: 9, label: id }))} />],
  ['SequenceChart', ({ SequenceChart }, r, n) => <SequenceChart aria-label="q" lifelines={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} messages={many(r, n, (id) => ({ id, from: 'a', to: 'gone', label: id }))} />],
  ['TransitionGraph', ({ TransitionGraph }, r, n) => <TransitionGraph aria-label="t" nodes={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} edges={many(r, n, (id) => ({ from: 'a', to: id }))} />],
  ['RibbonChart', ({ RibbonChart }, r, n) => <RibbonChart aria-label="r" lanes={[{ id: 'l', label: 'L' }]} columns={[{ id: 'c', label: 'C' }]} items={many(r, n, (id) => ({ id, laneId: 'gone', columnId: 'c', label: id }))} />],
  ['CalendarHeatmap', ({ CalendarHeatmap }, r, n) => <CalendarHeatmap aria-label="c" data={[{ date: '2026-01-01', value: 1 }, ...many(r, n, (id) => ({ date: `day ${id}`, value: 1 }))]} />],
];

describe.each(CHARTS)('%s, fed malformed records', (name, chart) => {
  const feed = async (lib: Lib, n: number) => {
    const r = render(chart(lib, 0, n));
    await act(async () => {});
    for (let i = 1; i < 4; i++) { r.rerender(chart(lib, i, n)); await act(async () => {}); }
    r.rerender(chart(lib, 0, n)); await act(async () => {});
    return r.container.textContent;
  };
  it('says each once, whatever its id', async () => {
    await feed(development, 2);
    expect(said()).toHaveLength(8);
    expect(new Set(said()).size).toBe(8);
    for (const m of said()) expect(m.startsWith(`@satin-glass/react ${name}: `)).toBe(true);
  });
  it('says 20 at most, then that the rest are not reported; another chart says its own', async () => {
    await feed(development, 30);
    expect(said()).toHaveLength(21);
    expect(said()[20]).toBe(`@satin-glass/react ${name}: further problems of this chart are not reported`);
    await feed(development, 30);
    expect(said()).toHaveLength(42);
  });
  it('says each once under StrictMode, whose renders and effects run twice', async () => {
    render(<StrictMode>{chart(development, 0, 3)}</StrictMode>);
    await act(async () => {});
    expect(said()).toHaveLength(3);
    expect(new Set(said()).size).toBe(3);
  });
  it('says nothing of a render that is not committed, and has its 20 left for one that is', async () => {
    let ready = false, go = () => {};
    const wait = new Promise<void>((r) => { go = () => { ready = true; r(); }; });
    const Late = () => { if (!ready) throw wait; return null; };
    const tree = (round: number) => <Suspense fallback="…">{chart(development, round, 15)}<Late /></Suspense>;
    const r = render(tree(0)); await act(async () => {});
    r.rerender(tree(1)); await act(async () => {});
    expect(said()).toEqual([]);
    await act(async () => { go(); });
    expect(said()).toHaveLength(15);
    for (const m of said()) expect(m).toContain('1-');
  });
  it('says nothing in production, and draws the same', async () => {
    const drawn = await feed(development, 3);
    cleanup();
    const lib = await production();
    warn.mockClear();
    expect(await feed(lib, 3)).toBe(drawn);
    expect(said()).toEqual([]);
  });
});

it('SpanChart: every kind of problem is said once under StrictMode: the lanes, the items, their parts, the domain and the time zone', async () => {
  const { SpanChart } = development, l = { id: 'l', label: 'L' };
  render(<StrictMode><SpanChart aria-label="s" time="clock" timeZone="No/Where" domain={[2, 1]} kinds={[{ key: 'k', label: 'K' }]} lanes={[l, l]}
    items={[{ id: 'a', laneId: 'l', startedAt: 0, endedAt: 9, label: 'a', status: 'running' }, { id: 'b', laneId: 'l', startedAt: 0, endedAt: 9, label: 'b', parts: [{ startedAt: 1, endedAt: 1, kind: 'k' }] }]} /></StrictMode>);
  await act(async () => {});
  expect(said().map((m) => m.replace('@satin-glass/react SpanChart: ', '').slice(0, 9))).toEqual(['lane "l" ', 'item "a" ', 'item "b":', '`domain` ', 'timeZone ']);
});

it('SpanChart: a second time zone that is not known is said too', async () => {
  const { SpanChart } = development;
  const chart = (timeZone: string) => <SpanChart aria-label="s" time="clock" lanes={[{ id: 'l', label: 'L' }]} items={[{ id: 'a', laneId: 'l', startedAt: 0, endedAt: 9, label: 'a' }]} timeZone={timeZone} />;
  const r = render(chart('No/Where')); r.rerender(chart('Not/There')); r.rerender(chart('No/Where'));
  await act(async () => {});
  expect(said().map((m) => /"(.*)"/.exec(m)?.[1])).toEqual(['No/Where', 'Not/There']);
});

it('TabBar: what is not a Tab is left out without a word in production', async () => {
  const bar = ({ Tab, TabBar }: Lib) => <TabBar aria-label="t"><Tab value="a" label="A" />{<div /> as never}</TabBar>;
  render(bar(development));
  expect(said()).toHaveLength(1);
  const lib = await production();
  warn.mockClear();
  expect(render(bar(lib)).container.querySelectorAll('[role="tab"]')).toHaveLength(1);
  expect(said()).toEqual([]);
});
