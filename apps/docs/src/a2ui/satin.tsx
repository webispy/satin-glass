/* The Satin catalog v1 (#407) on the A2UI page: an agent's report of a week of orders, drawn from wire messages with
   Table, Facts and Stat beside the basic catalog, and what a session told to take a catalog it cannot use reports.
   The data is invented. The agent's words are the page's language, as in the recorded turn above it. */
import { useEffect, useId, useMemo, useRef, useState, type FocusEvent } from 'react';
import { A2uiSurfaces, BASIC_CATALOG_IDS, useA2ui, type A2uiReport, type AdditionalCatalog } from '@satin-glass/a2ui';
import { SATIN_CATALOG_V1_ID, satinCatalogV1 } from '@satin-glass/a2ui/satin';
import { Button, SegmentedControl, Stack, Text } from '@satin-glass/react';
import { useT } from '../i18n';

type T = ReturnType<typeof useT>;
type Message = Record<string, unknown>;

export const SATIN_SURFACE = 'week_orders';
const S = { '@catalogId': SATIN_CATALOG_V1_ID };
const EUR = { kind: 'currency', currency: 'EUR' };
const wrap = (body: Message): Message => ({ version: '1.0', ...body });

const copy = (t: T) => ({
  title: t({ en: 'Orders this week', ko: '이번 주 주문' }),
  intro: t({ en: 'Six orders are late. The one from Braga waits for stock.', ko: '지연된 주문이 6건입니다. 브라가 주문은 재고를 기다리고 있습니다.' }),
  orders: t({ en: 'Orders', ko: '주문 수' }),
  returns: t({ en: 'Returns', ko: '반품률' }),
  vsLastWeek: t({ en: 'vs last week', ko: '지난주 대비' }),
  /* the rate's change is in percentage points (3.5% to 3.1%): the unit goes with the words after it */
  pointsVsLastWeek: t({ en: 'percentage points vs last week', ko: '%p(지난주 대비)' }),
  late: t({ en: 'Late orders', ko: '지연된 주문' }),
  order: t({ en: 'Order', ko: '주문' }),
  placed: t({ en: 'Placed', ko: '주문 시각' }),
  from: t({ en: 'Ships from', ko: '출고지' }),
  items: t({ en: 'Items', ko: '품목 수' }),
  total: t({ en: 'Total', ko: '합계' }),
  detail: t({ en: 'Order A-10511', ko: '주문 A-10511' }),
  status: t({ en: 'Status', ko: '상태' }),
  waiting: t({ en: 'Waiting for stock', ko: '재고 대기' }),
  promised: t({ en: 'Promised by', ko: '약속한 배송일' }),
  slot: t({ en: 'Delivery slot opens (Lisbon)', ko: '배송 시작 시각(리스본)' }),
  lisbon: t({ en: 'Lisbon', ko: '리스본' }), porto: t({ en: 'Porto', ko: '포르투' }),
  braga: t({ en: 'Braga', ko: '브라가' }), coimbra: t({ en: 'Coimbra', ko: '코임브라' }),
});
type Copy = ReturnType<typeof copy>;

const ordersOf = (c: Copy) => [
  { id: 'A-10482', placed: '2026-12-07T09:14:00Z', from: c.lisbon, items: 3, total: 86.4 },
  { id: 'A-10497', placed: '2026-12-07T16:02:00Z', from: c.porto, items: 1, total: 24.9 },
  { id: 'A-10511', placed: '2026-12-08T11:37:00Z', from: c.braga, items: 5, total: 142.15 },
  { id: 'A-10526', placed: '2026-12-09T07:48:00Z', from: c.lisbon, items: 2, total: 58 },
  { id: 'A-10533', placed: '2026-12-09T21:20:00Z', from: c.coimbra, items: 4, total: 103.75 },
  { id: 'A-10540', placed: '2026-12-10T13:05:00Z', from: c.porto, items: 1, total: 19.99 },
];

/** the agent's turn: a surface on the basic catalog, whose components name the Satin catalog where they are its own,
    then the orders the table is bound to */
export function satinTurn(c: Copy): Message[] {
  const stat = (id: string, extra: Message) => ({ id, component: 'Stat', ...S, comparison: c.vsLastWeek, ...extra });
  return [
    wrap({ createSurface: { surfaceId: SATIN_SURFACE, catalogId: BASIC_CATALOG_IDS['1.0'] } }),
    wrap({ updateComponents: { surfaceId: SATIN_SURFACE, components: [
      { id: 'root', component: 'Card', child: 'main' },
      { id: 'main', component: 'Column', children: ['title', 'intro', 'figures', 'late_orders', 'detail'] },
      { id: 'title', component: 'Text', text: `## ${c.title}` },
      { id: 'intro', component: 'Text', text: c.intro, variant: 'caption' },
      /* each figure in a weighted column: side by side where there is room, stacked on a phone */
      { id: 'figures', component: 'Row', children: ['orders_box', 'returns_box'] },
      { id: 'orders_box', component: 'Column', weight: 1, children: ['orders'] },
      { id: 'returns_box', component: 'Column', weight: 1, children: ['returns'] },
      stat('orders', { label: c.orders, value: 1284, format: { kind: 'number' }, delta: 76, deltaMeaning: 'increase-is-good' }),
      stat('returns', { label: c.returns, value: 0.031, format: { kind: 'percent', percentOf: 'fraction' }, delta: -0.4, deltaFormat: { kind: 'number' }, comparison: c.pointsVsLastWeek, deltaMeaning: 'decrease-is-good' }),
      {
        id: 'late_orders', component: 'Table', ...S, caption: c.late, rowKey: 'id', sortable: true, rows: { '@path': '/orders' },
        columns: [
          { key: 'id', label: c.order },
          { key: 'placed', label: c.placed, format: { kind: 'datetime' } },
          { key: 'from', label: c.from },
          { key: 'items', label: c.items, format: { kind: 'number' } },
          { key: 'total', label: c.total, format: EUR },
        ],
      },
      {
        id: 'detail', component: 'Facts', ...S, label: c.detail, items: [
          { label: c.status, value: c.waiting },
          { label: c.placed, value: '2026-12-08T11:37:00Z', format: { kind: 'datetime' } },
          { label: c.from, value: c.braga },
          { label: c.promised, value: '2026-12-12', format: { kind: 'date' } },
          { label: c.slot, value: '2026-12-13T09:00:00Z', format: { kind: 'datetime', timeZone: 'Europe/Lisbon' } },
          { label: c.total, value: 142.15, format: EUR },
        ],
      },
    ] } }),
    wrap({ updateDataModel: { surfaceId: SATIN_SURFACE, path: '/orders', value: ordersOf(c) } }),
  ];
}

/** the orders again, with one more whose total is written as text: a value of another shape than its column's */
export const wrongRow = (c: Copy): Message =>
  wrap({ updateDataModel: { surfaceId: SATIN_SURFACE, path: '/orders', value: [...ordersOf(c), { id: 'A-10548', placed: '2026-12-11T10:30:00Z', from: c.braga, items: 2, total: '61.20 EUR' }] } });

/** a report as one line: what the app's onReport is given */
export const lineOf = (r: A2uiReport) => r.kind === 'diagnostic' ? `${r.code} · ${r.message}` : r.kind === 'input' ? r.message
  : r.kind === 'error' ? `error · ${r.error.message}` : `warning · ${r.warning.message}`;

const SATIN: readonly AdditionalCatalog[] = [satinCatalogV1];
/* the session's time zone: the device's (the option left out), or one the app sets */
const ZONES = ['device', 'Asia/Seoul', 'America/New_York'] as const;

/** a log reached by the keyboard, brought whole into view: Firefox leaves an element that takes the focus where it is
    while any of it shows, if only its top edge */
export const logFocus = (e: FocusEvent<HTMLPreElement>) => { const el = e.currentTarget; if (e.target === el && el.matches(':focus-visible')) el.scrollIntoView({ block: 'nearest' }); };

/** a log under a demo: a region in the Tab order, named by its heading, so the keyboard can scroll it. `of`, read
    before the heading, tells apart the logs of two demos whose headings are the same (landmark names are unique) */
export function Log({ title, of, children, ...rest }: { title: string; of?: string; children: string; [data: `data-${string}`]: string }) {
  const id = useId(), ofId = `${id}-of`;
  return (
    <div className="a2ui-replay__side">
      {of && <span id={ofId} hidden>{of}</span>}
      <Text variant="subhead" as="h3" id={id}>{title}</Text>
      <pre className="a2ui-log" tabIndex={0} role="region" aria-labelledby={of ? `${ofId} ${id}` : id} lang="en"
        onFocus={logFocus} {...rest}>{children}</pre>
    </div>
  );
}

export function SatinDemo() {
  const t = useT();
  const words = useRef(copy(t)); words.current = copy(t);
  const [zone, setZone] = useState<(typeof ZONES)[number]>('device');
  const [run, setRun] = useState(0);
  const [reports, setReports] = useState<string[]>([]);
  /* the surfaces' region, named apart from the replay demo's above it (landmark names are unique) */
  const surface = t({ en: 'Agent content, Satin catalog', ko: '에이전트 콘텐츠, Satin 카탈로그' });
  const named = useMemo(() => ({ surface }), [surface]);
  const a2ui = useA2ui({ additionalCatalogs: SATIN, words: named, timeZone: zone === 'device' ? undefined : zone, onOutbound: () => {}, onReport: (r) => setReports((l) => [...l, lineOf(r)]) });
  useEffect(() => {
    a2ui.reset();
    setReports([]);
    a2ui.process(satinTurn(words.current));
  }, [run, a2ui]);
  return (
    <>
      <Stack direction="row" gap={2} align="center" wrap>
        <SegmentedControl size="sm" aria-label={t({ en: 'Session time zone', ko: '세션 시간대' })} value={zone} onChange={(v) => setZone(v as typeof zone)} options={[
          { value: 'device', label: t({ en: 'This device', ko: '이 기기' }) },
          { value: 'Asia/Seoul', label: t({ en: 'Seoul', ko: '서울' }) },
          { value: 'America/New_York', label: t({ en: 'New York', ko: '뉴욕' }) },
        ]} />
        <Button size="sm" onClick={() => a2ui.process(wrongRow(words.current))}>{t({ en: 'Send a row of the wrong shape', ko: '형식이 틀린 행 보내기' })}</Button>
        <Button size="sm" onClick={() => setRun((n) => n + 1)}>{t({ en: 'Replay', ko: '다시 재생' })}</Button>
      </Stack>
      <div className="a2ui-satin">
        <A2uiSurfaces a2ui={a2ui} className="a2ui-replay__surface" />
        <div className="a2ui-satin__logs">
          <Log title={t({ en: 'Catalogs the agent is told of', ko: '에이전트에 알리는 카탈로그' })} data-a2ui-capabilities="">{JSON.stringify(a2ui.capabilities(), null, 1)}</Log>
          <Log title={t({ en: 'Reported to the app', ko: '앱에 보고된 내용' })} data-a2ui-reports="">{reports.length ? reports.join('\n') : '—'}</Log>
        </div>
      </div>
    </>
  );
}

/* the Satin catalog declared for v0.9.1, though it is made for v1.0: the session leaves it out, and says so */
const MISDECLARED: readonly AdditionalCatalog[] = [{ ...satinCatalogV1, version: '0.9' }];

export function RefusedDemo() {
  const t = useT();
  const [reports, setReports] = useState<string[]>([]);
  /* read before each log's heading: the demo above has logs of the same headings */
  const of = t({ en: 'Misdeclared catalog:', ko: '잘못 선언된 카탈로그:' });
  const a2ui = useA2ui({ additionalCatalogs: MISDECLARED, onOutbound: () => {}, onReport: (r) => setReports((l) => [...l, lineOf(r)]) });
  return (
    <div className="a2ui-satin__logs">
      <Log of={of} title={t({ en: 'Reported to the app', ko: '앱에 보고된 내용' })} data-a2ui-refused="">{reports.length ? reports.join('\n') : '—'}</Log>
      <Log of={of} title={t({ en: 'Catalogs the agent is told of', ko: '에이전트에 알리는 카탈로그' })}>{JSON.stringify(a2ui.capabilities(), null, 1)}</Log>
    </div>
  );
}
