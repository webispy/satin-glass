/* The Satin catalog's agent components (#408) through the real renderer: Plan (TaskList), Sources (SourceList),
   CitedText (Citations) and Log (LogView). For each: the wire, the checks of resolved data (missing, of another shape,
   valid again; a detached projection that a later write in place cannot change), the diagnostics and their counts,
   identity across patches and reorders, the session's locale and clock, and the URL policy. */
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MessageProcessor } from '@a2ui/web_core';
import { A2uiSurface as Surface } from '@a2ui/react';
import { ThemeProvider, createTheme } from '@satin-glass/react';
import { A2uiProvider, A2uiSurfaces, defaultAllowUrl, satinCatalogs, useA2ui, type A2uiReport, type A2uiSession, type AllowUrl, type Diagnostic, type OutboundEnvelope } from '../src';
import { satinCatalogV1, SATIN_CATALOG_V1_ID } from '../src/satin';
import { A2uiSatinCitedText, A2uiSatinSources, checkLog, checkSources, checkSteps } from '../src/satin/agent';
import { a11y, components, create, data, mount } from './helpers';

const S = { '@catalogId': SATIN_CATALOG_V1_ID };
function session(opts: Parameters<typeof mount>[0] = {}, lang = 'en') {
  const reports: A2uiReport[] = [], out: OutboundEnvelope[] = [];
  const m = mount({ additionalCatalogs: [satinCatalogV1], onReport: (r) => reports.push(r), onOutbound: (e) => out.push(e), ...opts }, lang);
  const diagnostics = (code: string) => reports.filter((r) => r.kind === 'diagnostic' && r.code === code) as Extract<A2uiReport, { kind: 'diagnostic' }>[];
  return { ...m, reports, out, diagnostics, errors: () => reports.filter((r) => r.kind === 'error'), sentErrors: () => out.filter((e) => 'error' in e) };
}
const root = (...children: string[]) => ({ id: 'root', component: 'Column', children });

/* ---------------------------------------------------------------- Plan */
const plan = (extra: Record<string, unknown> = {}) => ({ id: 'p', component: 'Plan', ...S, label: 'Trip plan', steps: { '@path': '/plan/steps' }, ...extra });
const STEPS = [
  { id: 's1', title: 'Search flights', status: 'done', startedAt: 1000, endedAt: 4200 },
  { id: 's2', title: 'Compare hotels', status: 'running' },
  { id: 's3', title: 'Book' },
];
const rows = (c: HTMLElement) => [...c.querySelectorAll('.sg-tasklist__item')] as HTMLElement[];
/* the steps drawn, less those folding away */
const statuses = (c: HTMLElement) => rows(c).filter((li) => li.dataset.phase !== 'leave').map((li) => `${li.querySelector('.sg-tasklist__name')!.textContent}:${li.dataset.status}`);

describe('Plan', () => {
  it('draws a TaskList named by its visible heading, keyed by step id; a status left out is pending', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { plan: { steps: STEPS } } }), components('1.0', [root('p'), plan()]));
    const list = screen.getByRole('list', { name: 'Trip plan' });
    expect(list.classList.contains('sg-tasklist')).toBe(true);
    expect(statuses(m.container)).toEqual(['Search flights:done', 'Compare hotels:running', 'Book:pending']);
    /* the time the finished step took, from its two times */
    expect(rows(m.container)[0].querySelector('.sg-tasklist__time')!.textContent).toBe('3.2 sec');
    /* read-only: no tab stop, no button */
    expect(within(list).queryByRole('button')).toBeNull();
    expect(m.reports).toEqual([]);
  });

  it('a status patch at the step\'s place keeps its row; a reorder replaces the list and keeps each row by id', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { plan: { steps: STEPS } } }), components('1.0', [root('p'), plan()]));
    const [a, b, c] = rows(m.container);
    m.feed(data('1.0', 'done', 's', '/plan/steps/1/status'));
    expect(statuses(m.container)).toEqual(['Search flights:done', 'Compare hotels:done', 'Book:pending']);
    expect(rows(m.container)[1]).toBe(b);
    /* a step appended at the list's length */
    m.feed(data('1.0', { id: 's4', title: 'Pay', status: 'waiting' }, 's', '/plan/steps/3'));
    expect(statuses(m.container).at(-1)).toBe('Pay:waiting');
    m.feed(data('1.0', [STEPS[2], STEPS[0], STEPS[1]], 's', '/plan/steps'));
    /* the step left out folds away where it was */
    const now = rows(m.container).filter((li) => li.dataset.phase !== 'leave');
    expect(now).toEqual([c, a, b]);
    expect(now[0]).toBe(c);
    expect(m.reports).toEqual([]);
  });

  it('a status the catalog does not list is drawn as unknown, with no report; one that is not a string is of another shape', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { plan: { steps: [{ id: 's1', title: 'Deploy', status: 'queued-for-review' }] } } }), components('1.0', [root('p'), plan()]));
    expect(statuses(m.container)).toEqual(['Deploy:unknown']);
    expect(m.reports).toEqual([]);
    m.feed(data('1.0', 3, 's', '/plan/steps/0/status'));
    expect(statuses(m.container)).toEqual(['Deploy:unknown']);
    expect(m.diagnostics('invalid-data')).toHaveLength(1);
    expect(m.diagnostics('invalid-data')[0].message).toMatch(/step 1's status must be a string, not 3/);
  });

  it('missing, of another shape, valid, of another shape again (the last drawing stays, untouched by the write in place), valid again', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('p'), plan()]));
    /* missing: the heading over Satin's loading state */
    expect(screen.getByText('Trip plan')).toBeTruthy();
    expect(screen.getByText('Loading')).toBeTruthy();
    m.feed(data('1.0', { not: 'a list' }, 's', '/plan/steps'));
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(m.diagnostics('invalid-data')).toHaveLength(1);
    m.feed(data('1.0', STEPS, 's', '/plan/steps'));
    expect(statuses(m.container)).toEqual(['Search flights:done', 'Compare hotels:running', 'Book:pending']);
    /* a title written as a number, in place: the drawn title stays the one checked */
    m.feed(data('1.0', 5, 's', '/plan/steps/0/title'));
    expect(statuses(m.container)).toEqual(['Search flights:done', 'Compare hotels:running', 'Book:pending']);
    /* two steps with one id; a field the catalog does not define */
    m.feed(data('1.0', [STEPS[0], STEPS[0]], 's', '/plan/steps'));
    m.feed(data('1.0', [{ ...STEPS[0], change: 'added' }], 's', '/plan/steps'));
    expect(statuses(m.container)).toEqual(['Search flights:done', 'Compare hotels:running', 'Book:pending']);
    /* valid again, then a hole: a write past the length */
    m.feed(data('1.0', [{ id: 'x', title: 'Again' }], 's', '/plan/steps'));
    expect(statuses(m.container)).toEqual(['Again:pending']);
    m.feed(data('1.0', { id: 's9', title: 'Far' }, 's', '/plan/steps/3'));
    expect(statuses(m.container)).toEqual(['Again:pending']);
    const said = m.diagnostics('invalid-data').map((d) => d.message);
    expect(said).toEqual([
      expect.stringMatching(/its steps must be a list, not an object\. It shows its loading state\./), expect.stringMatching(/step 1's title must be a string.*Its last good drawing stays/),
      expect.stringMatching(/two steps have the id "s1"/), expect.stringMatching(/a field the catalog does not define/), expect.stringMatching(/step 2 is missing: the list has a hole/),
    ]);
  });

  it('the session\'s clock offset moves a running step\'s clock; a change keeps the step nodes; not finite is 0', async () => {
    const started = Date.now() - 5_500;
    const steps = [{ id: 'a', title: 'Run', status: 'running', startedAt: started }];
    const m = session({ clockOffset: 60_000 });
    m.feed(create('1.0', 's', { dataModel: { plan: { steps } } }), components('1.0', [root('p'), plan()]));
    const clock = () => m.container.querySelector('time.sg-tasklist__time')!.textContent;
    expect(clock()).toBe('1:05');
    const li = rows(m.container)[0], list = m.container.querySelector('.sg-tasklist');
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1], clockOffset: 0, onReport: () => {} });
    await act(async () => {});
    expect(clock()).toBe('0:05');
    expect(rows(m.container)[0]).toBe(li);
    expect(m.container.querySelector('.sg-tasklist')).toBe(list);
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1], clockOffset: Number.NaN, onReport: () => {} });
    await act(async () => {});
    expect(clock()).toBe('0:05');
    expect(rows(m.container)[0]).toBe(li);
  });

  it('A2uiProvider carries the clock offset to a processor the app owns', () => {
    const proc = new MessageProcessor(satinCatalogs({ versions: ['1.0'], additionalCatalogs: [satinCatalogV1] }));
    proc.processMessages([
      create('1.0', 's', { dataModel: { plan: { steps: [{ id: 'a', title: 'Run', status: 'running', startedAt: Date.now() - 2_500 }] } } }),
      components('1.0', [root('p'), plan()]),
    ] as never);
    const surface = proc.model.surfacesMap.get('s')!;
    const tree = (offset?: number) => <ThemeProvider theme={createTheme({ locale: 'en' })}><A2uiProvider clockOffset={offset}><Surface surface={surface as never} /></A2uiProvider></ThemeProvider>;
    const r = render(tree(120_000));
    expect(r.container.querySelector('time.sg-tasklist__time')!.textContent).toBe('2:02');
    r.rerender(tree(undefined));
    expect(r.container.querySelector('time.sg-tasklist__time')!.textContent).toBe('0:02');
  });

  it('its built-in words follow the session\'s locale, under a theme in another language', () => {
    const m = session({ locale: 'ko' }, 'en');
    m.feed(create('1.0', 's', { dataModel: { plan: { steps: STEPS } } }), components('1.0', [root('p'), plan()]));
    const said = rows(m.container)[1].querySelector('.sg-visually-hidden [lang]')!;
    expect([said.getAttribute('lang'), said.textContent]).toEqual(['ko', '실행 중']);
  });

  it('a label that holds the heading names the list; one that does not names the group, and is reported', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { plan: { steps: STEPS } } }), components('1.0', [root('p', 'q'), plan(a11y('1.0', 'Trip plan for Lisbon')), plan({ id: 'q', ...a11y('1.0', 'Itinerary') })]));
    expect(screen.getByRole('list', { name: 'Trip plan for Lisbon' })).toBeTruthy();
    expect(screen.getAllByRole('list', { name: 'Trip plan' })).toHaveLength(1);
    expect(m.diagnostics('label-conflict').map((d) => d.componentId)).toEqual(['q']);
  });
});

/* ---------------------------------------------------------------- Sources and CitedText */
const SOURCES = [
  { id: 'web1', title: 'Lisbon climate', url: 'https://example.com/lisbon', site: 'Weather Atlas', snippet: 'August averages 28 °C.', date: '2026-12-01' },
  { id: 'web2', title: 'Visitor numbers', url: 'https://example.org/visitors' },
  { id: 'doc1', title: 'notes.pdf' },
];
const sources = (extra: Record<string, unknown> = {}) => ({ id: 'src', component: 'Sources', ...S, sources: { '@path': '/answer/sources' }, ...extra });
const cited = (extra: Record<string, unknown> = {}) => ({
  id: 'ans', component: 'CitedText', ...S, sources: { '@path': '/answer/sources' },
  runs: ['Lisbon is warmest in August ', { sourceId: 'web1' }, ', though September is quieter ', { sourceId: 'web2' }, { sourceId: 'web1' }, '.'], ...extra,
});
const NONE = Symbol('none');
const answer = (opts: Parameters<typeof session>[0] = {}, list: unknown = SOURCES, lang = 'en') => {
  const m = session(opts, lang);
  m.feed(create('1.0', 's', list === NONE ? {} : { dataModel: { answer: { sources: list } } }), components('1.0', [root('ans', 'src'), cited(), sources()]));
  return m;
};
const chips = () => screen.queryAllByRole('button', { name: /^Source \d/ });
const prose = (m: { container: HTMLElement }) => m.container.querySelector('[data-a2ui-surface] .sg-text, [data-a2ui-surface] p')!;

describe('Sources', () => {
  it('a numbered list under the session\'s heading; each approved link opens in a new tab at its exact absolute address', () => {
    const m = answer();
    const list = screen.getByRole('list', { name: 'Sources' });
    const links = within(list).getAllByRole('link');
    expect(links.map((a) => [a.textContent, a.getAttribute('href'), a.getAttribute('target')])).toEqual([
      [expect.stringContaining('Lisbon climate'), 'https://example.com/lisbon', '_blank'],
      [expect.stringContaining('Visitor numbers'), 'https://example.org/visitors', '_blank'],
    ]);
    expect(links.every((a) => /noopener/.test(a.getAttribute('rel')!) && /noreferrer/.test(a.getAttribute('rel')!))).toBe(true);
    expect([...list.querySelectorAll('.sg-sources__number')].map((n) => n.textContent)).toEqual(['1', '2', '3']);
    expect(m.reports).toEqual([]);
  });

  it('`[]` draws nothing; missing is loading; Korean heading by the session\'s locale', () => {
    const empty = answer({}, []);
    expect(empty.container.querySelector('.sg-sources')).toBeNull();
    empty.unmount();
    const waiting = answer({}, NONE);
    expect(waiting.container.querySelector('.sg-sources')).toBeNull();
    expect(screen.getByText('Loading')).toBeTruthy();
    waiting.unmount();
    answer({ locale: 'ko' }, SOURCES, 'en');
    expect(screen.getByRole('heading', { name: '출처' })).toBeTruthy();
  });

  it('a reorder keeps each row, and the focused link node, with its source', () => {
    const m = answer();
    const link = screen.getByRole('link', { name: /Visitor numbers/ });
    act(() => { link.focus(); });
    m.feed(data('1.0', [SOURCES[1], SOURCES[2], SOURCES[0]], 's', '/answer/sources'));
    expect(screen.getByRole('link', { name: /Visitor numbers/ })).toBe(link);
    expect(document.activeElement).toBe(link);
    expect(link.closest('li')!.querySelector('.sg-sources__number')!.textContent).toBe('1');
  });

  it('a relative URL resolves against the document; a URL that is not http or https, or one the app refuses, is text and reported once across the list and the citations', () => {
    const list = [{ id: 'a', title: 'Local', url: '/docs/a' }, { id: 'b', title: 'Script', url: 'javascript:alert(1)' }, { id: 'c', title: 'Blocked', url: 'https://blocked.example/x' }];
    const allowUrl: AllowUrl = (url) => url.hostname !== 'blocked.example';
    const m = session({ allowUrl });
    m.feed(create('1.0', 's', { dataModel: { answer: { sources: list } } }), components('1.0', [root('ans', 'src'), cited({ runs: [{ sourceId: 'c' }, { sourceId: 'b' }] }), sources()]));
    const box = screen.getByRole('list', { name: 'Sources' });
    expect(within(box).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([new URL('/docs/a', document.baseURI).href]);
    expect(within(box).getByText('Script').closest('a')).toBeNull();
    const said = m.diagnostics('refused-url');
    expect(said.map((d) => d.message)).toEqual([
      expect.stringMatching(/source 'b' was refused: it is a javascript: URL/),
      expect.stringMatching(/source 'c' was refused: the app's URL policy refused it/),
    ]);
    /* drawn again: not reported again */
    m.feed(data('1.0', [...list], 's', '/answer/sources'));
    expect(m.diagnostics('refused-url')).toHaveLength(2);
  });

  it('the policy is asked at every render, one callback whose answer changes: refused, approved, refused again, in the list and an open card, while the latest list is of another shape', async () => {
    let allowed = false;
    const asked: string[] = [];
    const allowUrl: AllowUrl = (url) => { asked.push(url.href); return allowed; };
    const m = answer({ allowUrl });
    const list = () => screen.getByRole('list', { name: 'Sources' });
    expect(within(list()).queryAllByRole('link')).toHaveLength(0);
    expect(m.diagnostics('refused-url')).toHaveLength(2);
    await act(async () => { fireEvent.click(chips()[0]); });
    const card = await screen.findByRole('dialog', { name: 'Lisbon climate' });
    expect(within(card).queryByRole('link')).toBeNull();
    /* approved: the next render, here an update of another shape (the last good list stays), draws the links */
    allowed = true;
    m.feed(data('1.0', [SOURCES[0], SOURCES[0]], 's', '/answer/sources'));
    expect(within(list()).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['https://example.com/lisbon', 'https://example.org/visitors']);
    expect(within(card).getByRole('link').getAttribute('href')).toBe('https://example.com/lisbon');
    /* refused again, with the same callback: taken out at the next render, in the open card too, and told again */
    allowed = false;
    m.feed(data('1.0', [SOURCES[1], SOURCES[1]], 's', '/answer/sources'));
    expect(within(list()).queryAllByRole('link')).toHaveLength(0);
    expect(within(card).queryByRole('link')).toBeNull();
    expect(card.isConnected).toBe(true);
    expect(m.diagnostics('refused-url')).toHaveLength(4);
    expect(new Set(asked)).toEqual(new Set(['https://example.com/lisbon', 'https://example.org/visitors']));
  });

  it('a URL is resolved against the document\'s base before the policy is asked: `https:notes` under an https base is a path of the page\'s, the URL asked about is the one drawn, in the list and the card', async () => {
    const base = document.head.appendChild(document.createElement('base'));
    base.href = 'https://example.com/docs/';
    try {
      const asked: string[] = [];
      const m = session({ allowUrl: (url) => { asked.push(url.href); return true; } });
      m.feed(create('1.0', 's', { dataModel: { answer: { sources: [{ id: 'n', title: 'Notes', url: ' https:notes ' }] } } }), components('1.0', [root('ans', 'src'), cited({ runs: ['See ', { sourceId: 'n' }] }), sources()]));
      expect(within(screen.getByRole('list', { name: 'Sources' })).getByRole('link').getAttribute('href')).toBe('https://example.com/docs/notes');
      await act(async () => { fireEvent.click(chips()[0]); });
      const card = await screen.findByRole('dialog', { name: 'Notes' });
      expect(within(card).getByRole('link').getAttribute('href')).toBe('https://example.com/docs/notes');
      expect(new Set(asked)).toEqual(new Set(['https://example.com/docs/notes']));
    } finally { base.remove(); }
  });

  it('refusals are told once per source and destination: two spellings of one URL once; an input that is not a URL apart; approved, then refused again, told again', () => {
    let allowed = false;
    const m = answer({ allowUrl: () => allowed }, [{ id: 'a', title: 'A', url: 'https://example.com/a' }, { id: 'b', title: 'B', url: 'http://[bad' }]);
    expect(m.diagnostics('refused-url').map((d) => d.message)).toEqual([
      expect.stringMatching(/source 'a' was refused: the app's URL policy refused it/), expect.stringMatching(/source 'b' was refused: it is not a URL/),
    ]);
    /* the same destination spelt another way, and the same bad input: nothing new */
    m.feed(data('1.0', [{ id: 'a', title: 'A', url: 'HTTPS://EXAMPLE.COM/a' }, { id: 'b', title: 'B', url: 'http://[bad' }], 's', '/answer/sources'));
    expect(m.diagnostics('refused-url')).toHaveLength(2);
    allowed = true;
    m.feed(data('1.0', [{ id: 'a', title: 'A', url: 'https://example.com/a' }], 's', '/answer/sources'));
    expect(screen.getAllByRole('link', { name: /^A/ })).toHaveLength(1);
    allowed = false;
    m.feed(data('1.0', [{ id: 'a', title: 'A', url: 'https://example.com/a' }, { id: 'b', title: 'B', url: 'http://[bad' }], 's', '/answer/sources'));
    expect(m.diagnostics('refused-url').map((d) => d.message.match(/source '(\w)'/)![1])).toEqual(['a', 'b', 'a']);
  });

  it('of another shape: two sources with one id, a date that does not exist, a field it does not define; the last good list stays', () => {
    const m = answer();
    for (const bad of [[SOURCES[0], SOURCES[0]], [{ ...SOURCES[0], date: '2026-02-30' }], [{ ...SOURCES[0], icon: 'globe' }]]) m.feed(data('1.0', bad, 's', '/answer/sources'));
    expect(within(screen.getByRole('list', { name: 'Sources' })).getAllByRole('listitem')).toHaveLength(3);
    /* each of the two components bound to the list says so, once per shape */
    const said = m.diagnostics('invalid-data');
    expect(said.filter((d) => d.componentId === 'src').map((d) => d.message)).toEqual([
      expect.stringMatching(/two sources have the id "web1"/), expect.stringMatching(/source 1's date must be a calendar day/), expect.stringMatching(/a field the catalog does not define/),
    ]);
    expect(said.filter((d) => d.componentId === 'ans')).toHaveLength(3);
  });
});

describe('CitedText', () => {
  it('numbers each citation by its source\'s place; the same source cited twice is two chips; a reorder renumbers them on the same nodes', () => {
    const m = answer();
    expect(chips().map((c) => [c.textContent, c.getAttribute('aria-label')])).toEqual([
      ['1', 'Source 1: Lisbon climate'], ['2', 'Source 2: Visitor numbers'], ['1', 'Source 1: Lisbon climate'],
    ]);
    expect(prose(m).textContent).toBe('Lisbon is warmest in August 1, though September is quieter 21.');
    const before = chips();
    m.feed(data('1.0', [SOURCES[1], SOURCES[0], SOURCES[2]], 's', '/answer/sources'));
    expect(chips().map((c) => c.textContent)).toEqual(['2', '1', '2']);
    expect(chips()).toEqual(before);
    expect(m.reports).toEqual([]);
  });

  it('while the sources are missing its markers are "[?]" text, and nothing is reported; they resolve when the sources arrive', () => {
    const m = answer({}, NONE);
    expect(prose(m).textContent).toBe('Lisbon is warmest in August [?], though September is quieter [?][?].');
    expect(chips()).toHaveLength(0);
    m.feed(data('1.0', SOURCES, 's', '/answer/sources'));
    expect(chips()).toHaveLength(3);
    expect(m.reports.filter((r) => r.kind === 'diagnostic')).toEqual([]);
  });

  it('a citation of an id a valid list does not hold is "[?]", reported once per id while mounted; an empty list counts', () => {
    const m = answer({}, []);
    expect(prose(m).textContent).toBe('Lisbon is warmest in August [?], though September is quieter [?][?].');
    expect(m.diagnostics('unknown-ref').map((d) => [d.componentId, d.message])).toEqual([
      ['ans', expect.stringContaining("cites the source 'web1'")], ['ans', expect.stringContaining("cites the source 'web2'")],
    ]);
    m.feed(data('1.0', [SOURCES[1]], 's', '/answer/sources'));
    expect(prose(m).textContent).toBe('Lisbon is warmest in August [?], though September is quieter 1[?].');
    m.feed(data('1.0', [SOURCES[2]], 's', '/answer/sources'));
    expect(m.diagnostics('unknown-ref')).toHaveLength(2);
  });

  it('the card shows the source; its date in the session\'s locale, as the calendar day written', async () => {
    answer({ locale: 'ko' }, SOURCES, 'en');
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /^출처 1/ })[0]); });
    const card = await screen.findByRole('dialog', { name: 'Lisbon climate' });
    const time = card.querySelector('time')!;
    expect(time.getAttribute('datetime')).toBe('2026-12-01');
    expect(time.textContent).toBe(new Intl.DateTimeFormat('ko', { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 1)));
    expect(within(card).getByRole('link').getAttribute('href')).toBe('https://example.com/lisbon');
    expect(card.textContent).toContain('August averages 28 °C.');
  });

  it('the card, shown apart from the surface: the agent\'s words (title, linked or not, site, snippet) in the agent\'s language, the date and the new-tab notice in the session\'s, under a theme in a third', async () => {
    let allowed = true;
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui({ additionalCatalogs: [satinCatalogV1], locale: 'ko', allowUrl: () => allowed }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} lang="fr" />; }
    render(<ThemeProvider theme={createTheme({ locale: 'en' })}><App /></ThemeProvider>);
    const feed = (...msgs: unknown[]) => act(() => { box.a2ui!.process(msgs); });
    feed(create('1.0', 's', { dataModel: { answer: { sources: SOURCES } } }), components('1.0', [root('ans'), cited()]));
    await act(async () => { fireEvent.click(screen.getAllByRole('button', { name: /^출처 1/ })[0]); });
    const card = await screen.findByRole('dialog', { name: 'Lisbon climate' });
    const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
    const read = () => ({
      title: langOf(card.querySelector('.sg-source__title span')), site: langOf(card.querySelector('.sg-source-card__site-name')),
      snippet: langOf(card.querySelector('.sg-source-card__snippet')), date: langOf(card.querySelector('time')),
    });
    const link = within(card).getByRole('link'), notice = document.getElementById(link.getAttribute('aria-describedby')!)!;
    expect({ ...read(), notice: [langOf(notice), notice.textContent] }).toEqual({ title: 'fr', site: 'fr', snippet: 'fr', date: 'ko', notice: ['ko', '새 탭 또는 창에서 열림'] });
    /* withdrawn: the title, now text, keeps the agent's language */
    allowed = false;
    feed(data('1.0', [...SOURCES], 's', '/answer/sources'));
    expect(within(card).queryByRole('link')).toBeNull();
    expect(read()).toEqual({ title: 'fr', site: 'fr', snippet: 'fr', date: 'ko' });
  });

  it('the list in an agent\'s language (fr) with a Korean session: its heading and new-tab notice say Korean and are marked so, the titles French', () => {
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui({ additionalCatalogs: [satinCatalogV1], locale: 'ko' }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} lang="fr" />; }
    render(<ThemeProvider theme={createTheme({ locale: 'en' })}><App /></ThemeProvider>);
    act(() => { box.a2ui!.process([create('1.0', 's', { dataModel: { answer: { sources: SOURCES } } }), components('1.0', [root('src'), sources()])]); });
    const langOf = (el: Element | null) => el?.closest('[lang]')?.getAttribute('lang');
    const heading = screen.getByRole('heading', { name: '출처' });
    const link = within(screen.getByRole('list', { name: '출처' })).getAllByRole('link')[0];
    const notice = document.getElementById(link.getAttribute('aria-describedby')!)!;
    expect({ heading: langOf(heading), notice: [notice.textContent, langOf(notice)], title: langOf(link.querySelector('.sg-source__title span, span')), site: langOf(screen.getByText('Weather Atlas')) })
      .toEqual({ heading: 'ko', notice: ['새 탭 또는 창에서 열림', 'ko'], title: 'fr', site: 'fr' });
  });

  it('a link withdrawn while its card holds the focus on it, with the latest list of another shape: the link becomes text and the focus goes to the card', async () => {
    let blocked = false;
    const m = answer({ allowUrl: () => !blocked });
    await act(async () => { fireEvent.click(chips()[0]); });
    const card = await screen.findByRole('dialog', { name: 'Lisbon climate' });
    /* jsdom lays nothing out, so the press focuses the card itself: the focus is put on its link here */
    const link = within(card).getByRole('link');
    act(() => { link.focus(); });
    expect(document.activeElement).toBe(link);
    m.feed(data('1.0', [SOURCES[0], SOURCES[0]], 's', '/answer/sources'));
    blocked = true;
    m.rerenderWith({ additionalCatalogs: [satinCatalogV1], allowUrl: () => !blocked, onReport: (r) => m.reports.push(r) });
    expect(within(card).queryByRole('link')).toBeNull();
    expect(card.isConnected).toBe(true);
    expect(document.activeElement).toBe(card);
    expect(m.diagnostics('refused-url')).toHaveLength(2);
  });

  it('inside a button or a dialog\'s trigger, its markers are text: no button inside another', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { answer: { sources: SOURCES } } }), components('1.0', [
      root('b', 'm'),
      { id: 'b', component: 'Button', child: 'in_b', action: { event: { name: 'go' } } }, cited({ id: 'in_b', runs: ['See ', { sourceId: 'web2' }] }),
      { id: 'm', component: 'Modal', trigger: 'in_m', content: 'mc' }, cited({ id: 'in_m', runs: ['Why ', { sourceId: 'web1' }, { sourceId: 'nope' }] }), { id: 'mc', component: 'Text', text: 'More' },
    ]));
    expect(chips()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'See [2]' })).toBeTruthy();
    expect(m.container.textContent).toContain('Why [1][?]');
    expect(m.container.querySelectorAll('button button')).toHaveLength(0);
  });

  it('a literal "[1]" in the basic Text stays ordinary text', () => {
    const m = answer();
    m.feed(components('1.0', [root('t', 'ans', 'src'), { id: 't', component: 'Text', text: 'As shown in [1] and [2](not a link).' }]));
    expect(screen.getByText(/As shown in \[1\] and/).querySelector('button, a')).toBeNull();
    expect(chips()).toHaveLength(3);
  });
});

/* ---------------------------------------------------------------- Log */
const log = (extra: Record<string, unknown> = {}) => ({ id: 'log', component: 'Log', ...S, log: { '@path': '/run/log' }, ...extra });
const lineTexts = (c: HTMLElement) => [...c.querySelectorAll('.sg-logview__line')].map((l) => `${(l as HTMLElement).dataset.line}:${l.querySelector('.sg-logview__text')!.textContent}`);

describe('Log', () => {
  it('draws a LogView titled by the session\'s word, or the agent\'s label; appends at the next index; trims in one replacement', () => {
    const m = session({ locale: 'ko' }, 'en');
    m.feed(create('1.0', 's', { dataModel: { run: { log: { lines: ['$ pnpm build', 'building…'] } } } }), components('1.0', [root('log', 'named'), log(), log({ id: 'named', label: 'Build output', log: { firstLine: 7, lines: ['x'] } })]));
    const [plain, named] = [...m.container.querySelectorAll('.sg-logview')] as HTMLElement[];
    expect(plain.querySelector('.sg-logview__title')!.textContent).toBe('로그');
    expect(within(named).getByRole('region', { name: 'Build output' })).toBeTruthy();
    expect(lineTexts(named)).toEqual(['7:x']);
    expect(lineTexts(plain)).toEqual(['1:$ pnpm build', '2:building…']);
    m.feed(data('1.0', 'done in 2.1 s', 's', '/run/log/lines/2'));
    expect(lineTexts(plain)).toEqual(['1:$ pnpm build', '2:building…', '3:done in 2.1 s']);
    m.feed(data('1.0', { firstLine: 3, lines: ['done in 2.1 s', 'next'] }, 's', '/run/log'));
    expect(lineTexts(plain)).toEqual(['3:done in 2.1 s', '4:next']);
    expect(m.reports).toEqual([]);
  });

  it('takes 10,000 lines and refuses 10,001: the last good frame stays, reported once', () => {
    const m = session();
    const lines = Array.from({ length: 10_000 }, (_, i) => `line ${i + 1}`);
    m.feed(create('1.0', 's', { dataModel: { run: { log: { lines } } } }), components('1.0', [root('log'), log()]));
    const view = () => m.container.querySelector('.sg-logview')!;
    expect(m.reports).toEqual([]);
    expect(view()).not.toBeNull();
    m.feed(data('1.0', 'line 10001', 's', '/run/log/lines/10000'));
    m.feed(data('1.0', 'line 10002', 's', '/run/log/lines/10001'));
    const said = m.diagnostics('invalid-data');
    expect(said.map((d) => d.message)).toEqual([expect.stringMatching(/its log holds 10,001 lines, more than the 10,000 a Log takes/)]);
    /* Copy still reads the kept frame: its last line is the 10,000th */
    expect(view()).not.toBeNull();
    expect(checkLog({ lines: [...lines, 'x'] }).state).toBe('wrong');
    expect(checkLog({ lines }).state).toBe('ok');
  });

  it('of another shape: a line that is not a string (written in place, which the kept frame does not see), a line break, a hole, a firstLine of 0', () => {
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { run: { log: { lines: ['a', 'b', 'c'] } } } }), components('1.0', [root('log'), log()]));
    m.feed(data('1.0', 7, 's', '/run/log/lines/1'));
    expect(lineTexts(m.container)).toEqual(['1:a', '2:b', '3:c']);
    m.feed(data('1.0', { lines: ['a\nb'] }, 's', '/run/log'));
    m.feed(data('1.0', { firstLine: 0, lines: [] }, 's', '/run/log'));
    expect(lineTexts(m.container)).toEqual(['1:a', '2:b', '3:c']);
    /* valid again, then a hole */
    m.feed(data('1.0', { firstLine: 2, lines: ['b'] }, 's', '/run/log'));
    expect(lineTexts(m.container)).toEqual(['2:b']);
    m.feed(data('1.0', 'far', 's', '/run/log/lines/3'));
    expect(lineTexts(m.container)).toEqual(['2:b']);
    expect(m.diagnostics('invalid-data').map((d) => d.message)).toEqual([
      expect.stringMatching(/line 2 of its log is not a string/), expect.stringMatching(/line 1 of its log holds a line break/),
      expect.stringMatching(/firstLine must be a positive whole number, not 0/), expect.stringMatching(/line 2 of its log is missing/),
    ]);
  });

  it('a frame ending at MAX_SAFE_INTEGER is drawn as numbered, one line or two; a trim keeps the line kept, on the same node', () => {
    const max = Number.MAX_SAFE_INTEGER;
    const m = session();
    m.feed(create('1.0', 's', { dataModel: { run: { log: { firstLine: max, lines: ['only'] } } } }), components('1.0', [root('log'), log()]));
    expect(lineTexts(m.container)).toEqual([`${max}:only`]);
    m.feed(data('1.0', { firstLine: max - 1, lines: ['a', 'b'] }, 's', '/run/log'));
    expect(lineTexts(m.container)).toEqual([`${max - 1}:a`, `${max}:b`]);
    const b = m.container.querySelector(`.sg-logview__line[data-line="${max}"]`);
    m.feed(data('1.0', { firstLine: max, lines: ['b'] }, 's', '/run/log'));
    expect(lineTexts(m.container)).toEqual([`${max}:b`]);
    expect(m.container.querySelector(`.sg-logview__line[data-line="${max}"]`)).toBe(b);
    expect(m.reports).toEqual([]);
  });

  it('missing is loading', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('log'), log()]));
    expect(m.container.querySelector('.sg-logview')).toBeNull();
    expect(screen.getByText('Loading')).toBeTruthy();
  });
});

/* ---------------------------------------------------------------- the wire, and the checks themselves */
describe('the wire', () => {
  it('an invalid literal in an agent component rejects its whole batch, says so to the agent and the app', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('note', 'p'), { id: 'note', component: 'Text', text: 'Sibling' }, plan({ steps: [{ id: 'a', title: 'A', status: 3 }] })]));
    expect(screen.queryByText('Sibling')).toBeNull();
    expect(m.container.querySelector('.sg-tasklist')).toBeNull();
    expect(m.errors()).toHaveLength(1);
    expect(m.sentErrors()).toHaveLength(1);
  });

  it('a literal date that does not exist (2026-02-30) rejects its whole batch, a valid sibling with it, said to the agent and the app', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('note', 'src'), { id: 'note', component: 'Text', text: 'Sibling' }, sources({ sources: [{ id: 'a', title: 'A', date: '2026-02-30' }] })]));
    expect(screen.queryByText('Sibling')).toBeNull();
    expect(m.container.querySelector('.sg-sources')).toBeNull();
    expect(m.errors()).toHaveLength(1);
    expect(m.sentErrors()).toHaveLength(1);
    /* the same batch with a day that exists is taken */
    m.feed(components('1.0', [root('note', 'src'), { id: 'note', component: 'Text', text: 'Sibling' }, sources({ sources: [{ id: 'a', title: 'A', date: '2026-02-28' }] })]));
    expect(screen.getByText('Sibling')).toBeTruthy();
    expect(m.errors()).toHaveLength(1);
  });

  it('literal lists are drawn, and the catalog takes the @accessibility mixin', () => {
    const m = session();
    m.feed(create('1.0'), components('1.0', [root('p', 'ans', 'src', 'log'),
      plan({ steps: [{ id: 'a', title: 'Only step', status: 'done' }] }),
      cited({ sources: SOURCES.slice(0, 2) }), sources({ sources: SOURCES.slice(0, 2), ...a11y('1.0', 'Sources for this answer') }),
      log({ log: { lines: ['one'] }, '@accessibility': { description: 'From the last run' } })]));
    expect(m.errors()).toEqual([]);
    expect(statuses(m.container)).toEqual(['Only step:done']);
    expect(chips()).toHaveLength(3);
    expect(screen.getByRole('list', { name: 'Sources for this answer' })).toBeTruthy();
    expect(screen.getByRole('group', { description: 'From the last run' }).querySelector('.sg-logview')).not.toBeNull();
  });

  it('the checks build fresh projections', () => {
    const steps = [{ id: 'a', title: 'A' }];
    const s = checkSteps(steps);
    expect(s.state === 'ok' && s.value[0]).not.toBe(steps[0]);
    const src = [{ id: 'a', title: 'A' }];
    const c = checkSources(src);
    expect(c.state === 'ok' && c.value[0]).not.toBe(src[0]);
    const frame = { lines: ['x'] };
    const f = checkLog(frame);
    expect(f.state === 'ok' && f.value.lines).not.toBe(frame.lines);
    expect(checkLog({ firstLine: Number.MAX_SAFE_INTEGER, lines: ['a', 'b'] }).state).toBe('wrong');
    expect(checkLog({ firstLine: Number.MAX_SAFE_INTEGER, lines: ['a'] }).state).toBe('ok');
  });
});

/* ---------------------------------------------------------------- StrictMode, the server and hydration */
describe('StrictMode, the server and hydration', () => {
  it('under StrictMode: drawn once, each refusal and each unknown citation told once', () => {
    const reports: A2uiReport[] = [];
    const box: { a2ui?: A2uiSession } = {};
    function App() { const a2ui = useA2ui({ additionalCatalogs: [satinCatalogV1], allowUrl: (url) => url.hostname !== 'example.org', onReport: (r) => reports.push(r) }); box.a2ui = a2ui; return <A2uiSurfaces a2ui={a2ui} />; }
    const r = render(<StrictMode><ThemeProvider theme={createTheme({ locale: 'en' })}><App /></ThemeProvider></StrictMode>);
    act(() => { box.a2ui!.process([
      create('1.0', 's', { dataModel: { plan: { steps: STEPS }, answer: { sources: SOURCES }, run: { log: { lines: ['a', 'b'] } } } }),
      components('1.0', [root('p', 'ans', 'src', 'log'), plan(), cited({ runs: ['x', { sourceId: 'web1' }, { sourceId: 'gone' }] }), sources(), log()]),
    ]); });
    const said = (code: string) => reports.filter((x) => x.kind === 'diagnostic' && x.code === code);
    expect(said('refused-url')).toHaveLength(1);
    expect(said('unknown-ref')).toHaveLength(1);
    expect(statuses(r.container)).toEqual(['Search flights:done', 'Compare hotels:running', 'Book:pending']);
    expect(within(screen.getByRole('list', { name: 'Sources' })).getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual(['https://example.com/lisbon']);
    expect(lineTexts(r.container)).toEqual(['1:a', '2:b']);
    expect(reports.filter((x) => x.kind !== 'diagnostic' || !['refused-url', 'unknown-ref'].includes(x.code))).toEqual([]);
  });

  it('rendered on the server, every source is text and no policy is asked; hydrated without a mismatch, the links are worked out against the document: a base-relative one, one of the page\'s own origin (the default policy), one elsewhere', async () => {
    const asked: string[] = [];
    const reports: Diagnostic[] = [];
    const list = [
      { id: 'rel', title: 'Notes', url: 'https:notes' },
      { id: 'own', title: 'Own page', url: `${location.origin}/own` },
      { id: 'far', title: 'Far page', url: 'https://example.org/far' },
    ];
    /* @a2ui/react's own hooks cannot render on a server (a store read without a server snapshot), so the two
       components are drawn here as its renderer would draw them, with the props it resolves */
    const r = (id: string, props: Record<string, unknown>) => ({ props, buildChild: (() => null) as never, context: { componentModel: { id, properties: props } } });
    const allowUrl: AllowUrl = (url, use) => { asked.push(url.href); return defaultAllowUrl(url, use); };
    const tree = (
      <ThemeProvider theme={createTheme({ locale: 'en' })}><A2uiProvider allowUrl={allowUrl} onReport={(x) => reports.push(x)}>
        <A2uiSatinCitedText {...r('ans', { sources: list, runs: ['See ', { sourceId: 'rel' }, { sourceId: 'own' }] })} />
        <A2uiSatinSources {...r('src', { sources: list })} />
      </A2uiProvider></ThemeProvider>
    );
    const html = renderToString(tree);
    expect(html).toContain('Own page');
    expect(html).not.toMatch(/<a /);
    expect(asked).toEqual([]);
    const base = document.head.appendChild(document.createElement('base'));
    base.href = 'https://example.com/docs/';
    const host = document.body.appendChild(document.createElement('div'));
    host.innerHTML = html;
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(tree, { container: host, hydrate: true });
      await act(async () => { await new Promise((res) => setTimeout(res, 0)); });
      expect(errors).not.toHaveBeenCalled();
      const hrefs = within(within(host).getByRole('list', { name: 'Sources' })).getAllByRole('link').map((a) => a.getAttribute('href'));
      expect(hrefs).toEqual(['https://example.com/docs/notes', `${location.origin}/own`, 'https://example.org/far']);
      expect(new Set(asked)).toEqual(new Set(hrefs));
      expect(reports).toEqual([]);
    } finally { errors.mockRestore(); base.remove(); host.remove(); }
  });
});
