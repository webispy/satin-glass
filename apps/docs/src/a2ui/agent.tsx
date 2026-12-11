/* The Satin catalog's agent components (#408) on the A2UI page: an agent's research turn, replayed from wire messages
   written for the docs (the data is invented; no agent sends these components yet). Its plan streams step by step
   while a log of its requests grows; then it answers with citations of its sources and lists them. The controls send
   what an agent might send next (the sources in another order, a list of the wrong shape, a long log, one line past
   the cap, a trim), or change what the app allows (the sources' links). The agent's words are the page's language. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { A2uiSurfaces, BASIC_CATALOG_IDS, defaultAllowUrl, useA2ui, type AllowUrl } from '@satin-glass/a2ui';
import { SATIN_CATALOG_V1_ID, satinCatalogV1 } from '@satin-glass/a2ui/satin';
import { Button, SegmentedControl, Stack } from '@satin-glass/react';
import { useT } from '../i18n';
import { lineOf, Log } from './satin';

type T = ReturnType<typeof useT>;
type Message = Record<string, unknown>;

export const AGENT_SURFACE = 'lisbon_research';
const S = { '@catalogId': SATIN_CATALOG_V1_ID };
const wrap = (body: Message): Message => ({ version: '1.0', ...body });
const data = (path: string, value: unknown) => wrap({ updateDataModel: { surfaceId: AGENT_SURFACE, path, value } });

const copy = (t: T) => ({
  title: t({ en: 'When is Lisbon warmest?', ko: '리스본은 언제 가장 더운가요?' }),
  plan: t({ en: 'Plan', ko: '계획' }),
  steps: [
    t({ en: 'Search for Lisbon\'s climate', ko: '리스본 기후 자료 검색' }),
    t({ en: 'Read three sources', ko: '출처 세 곳 읽기' }),
    t({ en: 'Compare the summer months', ko: '여름철 월별 비교' }),
    t({ en: 'Write the answer', ko: '답변 작성' }),
  ],
  requests: t({ en: 'Request log', ko: '요청 로그' }),
  /* a literal [1] in the basic Text: ordinary text, not a citation */
  intro: t({ en: 'I read three sources, numbered [1] to [3] below.', ko: '출처 세 곳을 읽었습니다. 아래에 [1]부터 [3]까지 번호를 붙였습니다.' }),
  answer: [
    t({ en: 'Lisbon is warmest in August, when the average high is about 28 °C', ko: '리스본은 8월이 가장 덥고, 평균 최고 기온은 28 °C 안팎입니다' }),
    t({ en: '. July is almost as warm; September is a little cooler and quieter, with fewer visitors', ko: '. 7월도 거의 비슷하게 덥습니다. 9월은 조금 선선하고 관광객이 적어 한산합니다' }),
  ],
  atlas: t({ en: 'Lisbon climate by month', ko: '리스본 월별 기후' }),
  atlasSnippet: t({ en: 'August has the highest average maximum, 28.3 °C, and almost no rain.', ko: '8월의 평균 최고 기온이 28.3 °C로 가장 높고, 비는 거의 오지 않는다.' }),
  normals: t({ en: 'Climate normals 1991–2020: Lisbon', ko: '1991~2020년 기후 평년값: 리스본' }),
  normalsSite: t({ en: 'National weather service', ko: '국가 기상청' }),
  normalsSnippet: t({ en: 'Mean daily maximum: July 27.9 °C, August 28.3 °C, September 26.5 °C.', ko: '일 최고 기온 평균: 7월 27.9 °C, 8월 28.3 °C, 9월 26.5 °C.' }),
  visits: t({ en: 'Visitors to Lisbon by month, 2025', ko: '2025년 리스본 월별 방문객' }),
  visitsSnippet: t({ en: 'Overnight stays fall by a fifth from August to September.', ko: '숙박 건수는 8월에서 9월 사이에 5분의 1가량 줄어든다.' }),
});
type Copy = ReturnType<typeof copy>;

const sourcesOf = (c: Copy) => [
  { id: 'atlas', title: c.atlas, url: 'https://example.com/lisbon/climate', site: 'Weather Atlas', snippet: c.atlasSnippet, date: '2026-11-18' },
  { id: 'normals', title: c.normals, url: 'https://example.org/normals/lisbon', site: c.normalsSite, snippet: c.normalsSnippet, date: '2026-10-02' },
  { id: 'visits', title: c.visits, url: 'https://example.net/tourism/2025/lisbon', snippet: c.visitsSnippet, date: '2026-06-30' },
];
const REQUESTS = [
  'GET https://example.com/search?q=lisbon+climate+by+month 200 (184 ms)',
  'GET https://example.com/lisbon/climate 200 (412 ms)',
  'GET https://example.org/normals/lisbon 200 (388 ms)',
  'GET https://example.net/tourism/2025/lisbon 200 (1.2 s)',
  'parse normals: 12 months, 1991–2020',
  'parse visitors: 12 months, 2025',
  'compare: Jul 27.9 °C, Aug 28.3 °C, Sep 26.5 °C',
];

/** the turn, as wire messages at their times (ms from the start): the plan and the request log stream; then the
    answer arrives with its sources. Step times are on the agent's clock, from `now` */
export function agentTurn(c: Copy, now: number): { at: number; message: Message }[] {
  const at = (ms: number, message: Message) => ({ at: ms, message });
  const step = (i: number, status: string, time: Record<string, number>) => [
    ...Object.entries(time).map(([k, v]) => data(`/plan/steps/${i}/${k}`, v)),
    data(`/plan/steps/${i}/status`, status),
  ];
  const main = (extra: string[]) => ({ id: 'main', component: 'Column', children: ['title', 'plan', 'requests', ...extra] });
  return [
    at(0, wrap({ createSurface: { surfaceId: AGENT_SURFACE, catalogId: BASIC_CATALOG_IDS['1.0'] } })),
    /* the data first, so nothing is bound to a path that is not there yet */
    at(0, data('/plan', { steps: c.steps.map((title, i) => ({ id: `s${i + 1}`, title, ...(i === 0 ? { status: 'running', startedAt: now } : {}) })) })),
    at(0, data('/run/log', { lines: [] })),
    at(0, wrap({ updateComponents: { surfaceId: AGENT_SURFACE, components: [
      { id: 'root', component: 'Card', child: 'main' },
      main([]),
      { id: 'title', component: 'Text', text: `## ${c.title}` },
      { id: 'plan', component: 'Plan', ...S, label: c.plan, steps: { '@path': '/plan/steps' } },
      { id: 'requests', component: 'Log', ...S, label: c.requests, log: { '@path': '/run/log' } },
    ] } })),
    at(250, data('/run/log/lines/0', REQUESTS[0])),
    ...step(0, 'done', { endedAt: now + 700 }).map((m) => at(700, m)),
    ...step(1, 'running', { startedAt: now + 700 }).map((m) => at(700, m)),
    at(900, data('/run/log/lines/1', REQUESTS[1])),
    at(1150, data('/run/log/lines/2', REQUESTS[2])),
    at(1500, data('/run/log/lines/3', REQUESTS[3])),
    ...step(1, 'done', { endedAt: now + 1700 }).map((m) => at(1700, m)),
    ...step(2, 'running', { startedAt: now + 1700 }).map((m) => at(1700, m)),
    at(1900, data('/run/log/lines/4', REQUESTS[4])),
    at(2100, data('/run/log/lines/5', REQUESTS[5])),
    at(2400, data('/run/log/lines/6', REQUESTS[6])),
    ...step(2, 'done', { endedAt: now + 2500 }).map((m) => at(2500, m)),
    ...step(3, 'running', { startedAt: now + 2500 }).map((m) => at(2500, m)),
    /* the answer: its sources first, then the text that cites them and the list, bound to the same path */
    at(2900, data('/answer/sources', sourcesOf(c))),
    at(2900, wrap({ updateComponents: { surfaceId: AGENT_SURFACE, components: [
      main(['intro', 'answer', 'sources']),
      { id: 'intro', component: 'Text', text: c.intro, variant: 'caption' },
      { id: 'answer', component: 'CitedText', ...S, sources: { '@path': '/answer/sources' }, runs: [c.answer[0], { sourceId: 'atlas' }, { sourceId: 'normals' }, c.answer[1], { sourceId: 'visits' }, '.'] },
      { id: 'sources', component: 'Sources', ...S, sources: { '@path': '/answer/sources' } },
    ] } })),
    ...step(3, 'done', { endedAt: now + 3200 }).map((m) => at(3200, m)),
  ];
}

/** how long the turn takes, from its first message to its last */
const TURN_MS = 3200;

/** a long log the agent sends in one frame: `n` request lines, numbered from `first` */
const longLog = (first: number, n: number) => Array.from({ length: n }, (_, i) => {
  const k = first + i;
  return `GET https://example.com/tiles/${k % 19}/${(k * 7) % 512}/${(k * 13) % 512}.png ${k % 97 ? 200 : 404} (${(k * 37) % 300 + 8} ms)`;
});

const SATIN = [satinCatalogV1] as const;
const REFUSE: AllowUrl = () => false;

export function AgentDemo() {
  const t = useT();
  const words = useRef(copy(t)); words.current = copy(t);
  const [run, setRun] = useState(0);
  const [links, setLinks] = useState<'allowed' | 'refused'>('allowed');
  const [reports, setReports] = useState<string[]>([]);
  const [replaying, setReplaying] = useState(true);
  /* the log as the agent holds it, every line it has sent (the turn's requests, the lines added, a long frame) and the
     first one's number: a trim slices these, so the lines kept are the ones sent, under their numbers */
  const held = useRef<{ first: number; lines: string[] }>({ first: 1, lines: [] });
  const keep = (m: Message) => {
    const u = (m as { updateDataModel?: { path?: string; value?: unknown } }).updateDataModel;
    if (!u?.path) return;
    if (u.path === '/run/log') { const f = u.value as { firstLine?: number; lines: string[] }; held.current = { first: f.firstLine ?? 1, lines: [...f.lines] }; }
    else if (u.path.startsWith('/run/log/lines/')) held.current.lines[Number(u.path.slice('/run/log/lines/'.length))] = u.value as string;
  };
  const order = useRef(0);
  const surface = t({ en: 'Agent content, research turn', ko: '에이전트 콘텐츠, 조사 응답' });
  const named = useMemo(() => ({ surface }), [surface]);
  const a2ui = useA2ui({
    additionalCatalogs: SATIN, words: named, allowUrl: links === 'allowed' ? defaultAllowUrl : REFUSE,
    onOutbound: () => {}, onReport: (r) => setReports((l) => [...l, lineOf(r)]),
  });
  useEffect(() => {
    a2ui.reset();
    setReports([]);
    setReplaying(true);
    held.current = { first: 1, lines: [] };
    order.current = 0;
    /* the page opens on the turn as it ended (it is far down the page: played on load it would stream unseen and push
       what is below it down as it grew); 'Replay' streams it, in answer to the press */
    if (run === 0) {
      for (const s of agentTurn(words.current, Date.now() - TURN_MS)) { keep(s.message); a2ui.process(s.message); }
      setReplaying(false);
      return;
    }
    /* done once every message has been processed (the last ones share a time, so not on the first of them) */
    const turn = agentTurn(words.current, Date.now());
    let left = turn.length;
    const timers = turn.map((s) => setTimeout(() => { keep(s.message); a2ui.process(s.message); if (--left === 0) setReplaying(false); }, s.at));
    return () => timers.forEach(clearTimeout);
  }, [run, a2ui]);
  const send = (m: Message) => { keep(m); a2ui.process(m); };
  /* the sources in the next order: each press moves the first to the end */
  const reorder = () => {
    const list = sourcesOf(words.current), k = (order.current = (order.current + 1) % list.length);
    send(data('/answer/sources', [...list.slice(k), ...list.slice(0, k)]));
  };
  const fill = () => send(data('/run/log', { firstLine: 1, lines: longLog(1, 10_000) }));
  /* the next line at the next index: past 10,000 the Log refuses the frame, and keeps its last good one */
  const more = () => { const h = held.current; send(data(`/run/log/lines/${h.lines.length}`, longLog(h.first + h.lines.length, 1)[0])); };
  /* trimming is one replacement of the frame: the older half of the lines sent dropped, firstLine raised by as many */
  const trim = () => {
    const h = held.current, drop = Math.floor(h.lines.length / 2);
    if (drop) send(data('/run/log', { firstLine: h.first + drop, lines: h.lines.slice(drop) }));
  };
  const of = t({ en: 'Research turn:', ko: '조사 응답:' });
  return (
    <>
      <Stack direction="row" gap={2} align="center" wrap>
        <Button size="sm" onClick={() => setRun((n) => n + 1)}>{t({ en: 'Replay', ko: '다시 재생' })}</Button>
        <Button size="sm" onClick={reorder}>{t({ en: 'Reorder the sources', ko: '출처 순서 바꾸기' })}</Button>
        <Button size="sm" onClick={() => send(data('/answer/sources', [sourcesOf(words.current)[0], sourcesOf(words.current)[0]]))}>{t({ en: 'Send sources of the wrong shape', ko: '형식이 틀린 출처 보내기' })}</Button>
        <SegmentedControl size="sm" aria-label={t({ en: 'Links the app allows', ko: '앱이 허용하는 링크' })} value={links} onChange={(v) => setLinks(v as typeof links)} options={[
          { value: 'allowed', label: t({ en: 'https allowed', ko: 'https 허용' }) },
          { value: 'refused', label: t({ en: 'All refused', ko: '모두 거부' }) },
        ]} />
      </Stack>
      <Stack direction="row" gap={2} align="center" wrap>
        {/* the log's own controls wait for a replay to end: a trim between two of its writes would leave a hole */}
        <Button size="sm" onClick={fill} disabled={replaying}>{t({ en: 'Send 10,000 log lines', ko: '로그 10,000줄 보내기' })}</Button>
        <Button size="sm" onClick={more} disabled={replaying}>{t({ en: 'Add a line', ko: '한 줄 추가' })}</Button>
        <Button size="sm" onClick={trim} disabled={replaying}>{t({ en: 'Trim the first half', ko: '앞쪽 절반 잘라 내기' })}</Button>
      </Stack>
      <div className="a2ui-satin" aria-busy={replaying || undefined} data-a2ui-agent={replaying ? 'replaying' : 'done'}>
        <A2uiSurfaces a2ui={a2ui} className="a2ui-replay__surface" />
        <div className="a2ui-satin__logs">
          <Log of={of} title={t({ en: 'Reported to the app', ko: '앱에 보고된 내용' })} data-a2ui-agent-reports="">{reports.length ? reports.join('\n') : '—'}</Log>
        </div>
      </div>
    </>
  );
}
