/* The ribbon chart's demo: the steps of an assistant planning a trip, in two turns, and a release. Invented. */
import { useState, type MouseEvent } from 'react';
import { Popover, RibbonChart, RibbonHeader, RibbonRow, SegmentedControl, Text, type RibbonColumn, type RibbonDetail, type RibbonItem, type RibbonLane, type RibbonLink, type RibbonRowProps } from '@satin-glass/react';
import { useLocale, useT } from './i18n';

type T = ReturnType<typeof useT>;
type Row = { id: string; tone?: RibbonRowProps['tone']; head: string; text?: string };
type Step = RibbonItem & { n: number; time: string; meta: string; rows: Row[] };
type Run = { id: string; title: string; note: string; lanes: RibbonLane[]; columns: RibbonColumn[]; items: Step[]; ribbons: RibbonLink[] };

const link = (from: string, to: string, label: string, more: Partial<RibbonLink> = {}): RibbonLink => {
  const end = (s: string) => { const [itemId, rowId, endRowId] = s.split(' '); return { itemId, rowId, endRowId }; };
  return { id: `${from} ${to}`, from: end(from), to: end(to), label, ...more };
};

export function tripRuns(t: T): Run[] {
  const sec = (v: string) => t({ en: `${v} s`, ko: `${v}초` }), msg = (n: number) => t({ en: `${n} messages`, ko: `메시지 ${n}개` });
  const step = (id: string, laneId: string, columnId: string, n: number, time: string, label: string, rows: Row[], count: number): Step => ({ id, laneId, columnId, n, time: sec(time), label: `#${n} ${label}`, meta: msg(count), rows });
  const same = (n: number, k: number): Row => ({ id: 'in', tone: 'carried', head: t({ en: `${k} messages and the response from #${n}`, ko: `#${n}의 메시지 ${k}개와 응답` }) });
  const out = (en: string, ko: string, text?: string): Row => ({ id: 'out', tone: 'returned', head: t({ en, ko }), text });
  const went = t({ en: 'The messages so far', ko: '지금까지의 메시지' }), result = t({ en: 'The result', ko: '결과' });
  const main = { id: 'main', label: t({ en: 'Main', ko: '본 대화' }) };
  return [
    {
      id: 'one', title: t({ en: 'Turn 1', ko: '턴 1' }), note: t({ en: 'Plan three nights in Kyoto this autumn', ko: '가을 교토 3박 4일 일정을 짜 줘' }),
      lanes: [main, { id: 'stay', label: t({ en: 'Stays', ko: '숙소 조사' }) }, { id: 'way', label: t({ en: 'Routes', ko: '동선 조사' }) }],
      columns: ['0.4', '4.3', '8.6', '18.4', '20.9'].map((v, i) => ({ id: String(i + 1), label: `+${sec(v)}`, gapBefore: [0, 0, 0.3, 0.5, 0][i] })),
      items: [
        step('a1', 'main', '1', 1, '3.8', t({ en: 'Read the request', ko: '요청 읽기' }), [
          { id: '1', head: t({ en: 'Instructions', ko: '지침' }), text: t({ en: 'You plan trips. Hand the search for stays and routes to the two researchers, and write the plan from what they return.', ko: '여행 일정을 짜는 어시스턴트다. 숙소와 동선은 조사 담당에게 맡기고, 돌아온 내용으로 일정을 작성한다.' }) },
          { id: '2', head: t({ en: 'User', ko: '사용자' }), text: t({ en: 'Three nights in Kyoto this autumn, please, without too much walking.', ko: '가을에 교토로 3박 4일 가려고 해. 많이 걷지 않게 짜 줘.' }) },
          out('Delegates 2 searches', '조사 2건 맡김'),
        ], 2),
        step('b1', 'stay', '2', 2, '1.6', t({ en: 'Search for stays', ko: '숙소 찾기' }), [
          { id: '1', head: t({ en: 'Task', ko: '맡은 일' }), text: t({ en: 'Two places for three nights near Kyoto or Shijo station', ko: '교토역이나 시조역 근처에서 3박할 곳 두 군데' }) },
          out('Asks for 2 searches', '검색 2번 요청'),
        ], 2),
        step('c1', 'way', '2', 3, '1.2', t({ en: 'Check the routes', ko: '동선 확인' }), [
          { id: '1', head: t({ en: 'Task', ko: '맡은 일' }), text: t({ en: 'Arashiyama, Kiyomizu-dera and Fushimi Inari over two days', ko: '아라시야마, 기요미즈데라, 후시미이나리를 이틀로 나누기' }) },
          out('Asks for 3 routes', '길 찾기 3번 요청'),
        ], 2),
        step('c2', 'way', '3', 4, '2.1', t({ en: 'Sum up the routes', ko: '동선 정리' }), [same(3, 2),
          { id: '4', tone: 'added', head: t({ en: 'Tool result', ko: '도구 결과' }), text: t({ en: '17 minutes by train to Arashiyama, 15 by bus to Kiyomizu-dera', ko: '아라시야마까지 열차 17분, 기요미즈데라까지 버스 15분' }) },
          out('Answers', '정리 결과', t({ en: 'Over two days, at most 80 minutes of travel a day.', ko: '이틀로 나누면 하루 이동은 1시간 20분을 넘지 않는다.' })),
        ], 4),
        step('b2', 'stay', '4', 5, '2.4', t({ en: 'Pick the stays', ko: '숙소 고르기' }), [same(2, 2),
          { id: '4', tone: 'added', head: t({ en: 'Tool result', ko: '도구 결과' }), text: t({ en: 'Six places, four of them within ten minutes on foot', ko: '조건에 맞는 곳 여섯 군데, 걸어서 10분 이내는 네 군데' }) },
          out('Answers', '정리 결과', t({ en: 'One north of Kyoto station, one by Shijo.', ko: '교토역 북쪽 한 곳과 시조역 근처 한 곳을 골랐다.' })),
        ], 4),
        step('a2', 'main', '5', 6, '9.2', t({ en: 'Write the plan', ko: '일정 작성' }), [same(1, 2),
          { id: '4', tone: 'added', head: t({ en: 'Stays', ko: '숙소' }), text: t({ en: 'Two places, with prices', ko: '두 곳의 위치와 가격' }) },
          { id: '5', tone: 'added', head: t({ en: 'Routes', ko: '동선' }), text: t({ en: '80 minutes a day at most', ko: '하루 이동 최대 1시간 20분' }) },
          out('Answers the user', '사용자에게 답함', t({ en: 'Here is a plan for three nights, one part of town a day.', ko: '하루에 한 구역만 도는 3박 4일 일정입니다.' })),
        ], 5),
      ],
      ribbons: [
        link('a1 1 2', 'a2 in', went), link('b1 1', 'b2 in', went), link('c1 1', 'c2 in', went),
        link('a1 out', 'a2 4 5', result, { variant: 'returned', badge: { title: t({ en: 'Research, 16.6 s', ko: '조사 16.6초' }), description: [t({ en: 'Stays, 9.8 s', ko: '숙소 9.8초' }), t({ en: 'Routes, 6.8 s', ko: '동선 6.8초' })], short: sec('16.6') } }),
        link('b1 out', 'b2 4', result, { variant: 'returned', badge: { title: t({ en: 'Search, 12.4 s', ko: '검색 12.4초' }), description: t({ en: 'twice', ko: '2번' }), short: sec('12.4') } }),
        link('c1 out', 'c2 4', result, { variant: 'returned', badge: { title: t({ en: 'Routes, 3.1 s', ko: '길 찾기 3.1초' }), description: t({ en: '3 times', ko: '3번' }), short: sec('3.1') } }),
      ],
    },
    {
      id: 'two', title: t({ en: 'Turn 2', ko: '턴 2' }), note: t({ en: 'Make the second day slower', ko: '둘째 날을 좀 더 느긋하게 바꿔 줘' }), lanes: [main],
      columns: ['0.4', '1.9', '12.6'].map((v, i) => ({ id: String(i + 1), label: `+${sec(v)}`, gapBefore: i === 2 ? 0.4 : 0 })),
      items: [
        step('d1', 'main', '1', 1, '1.4', t({ en: 'Read the plan', ko: '일정 읽기' }), [
          { id: '1', tone: 'changed', head: t({ en: 'Instructions', ko: '지침' }), text: t({ en: 'Three places a day at most. (New in this turn.)', ko: '하루에 가는 곳은 세 군데까지로 한다. (앞 턴에는 없던 문장)' }) },
          { ...same(6, 5) }, { id: '9', tone: 'added', head: t({ en: 'User', ko: '사용자' }), text: t({ en: 'Make the second day slower.', ko: '둘째 날을 좀 더 느긋하게 바꿔 줘.' }) },
          out('Asks for the plan', '일정 읽기 요청'),
        ], 7),
        step('d2', 'main', '2', 2, '6.3', t({ en: 'Edit day 2', ko: '둘째 날 수정' }), [same(1, 7), { id: '11', tone: 'added', head: t({ en: 'Tool result', ko: '도구 결과' }), text: t({ en: 'Day 2: Arashiyama, Kiyomizu-dera, Nishiki Market, Gion', ko: '둘째 날: 아라시야마, 기요미즈데라, 니시키 시장, 기온' }) }, out('Asks to save it', '일정 저장 요청')], 9),
        step('d3', 'main', '3', 3, '1.3', t({ en: 'Answer', ko: '답하기' }), [same(2, 9), { id: '13', tone: 'added', head: t({ en: 'Tool result', ko: '도구 결과' }), text: t({ en: 'Saved', ko: '저장됨' }) }, out('Answers the user', '사용자에게 답함', t({ en: 'Gion is out, and lunch is longer.', ko: '둘째 날에서 기온을 빼고 점심 시간을 늘렸습니다.' }))], 11),
      ],
      ribbons: [link('d1 1 9', 'd2 in', went), link('d1 out', 'd2 11', result, { variant: 'returned' }), link('d2 in 11', 'd3 in', went), link('d2 out', 'd3 13', result, { variant: 'returned', badge: { title: t({ en: 'Save, 4.4 s', ko: '저장 4.4초' }), short: sec('4.4') } })],
    },
  ];
}

export function releaseRun(t: T): Run {
  const step = (id: string, laneId: string, columnId: string, n: number, time: string, label: string, rows: Row[]): Step => ({ id, laneId, columnId, n, time, label: `#${n} ${label}`, meta: '', rows });
  const min = (m: number, s = 0) => t({ en: `${m ? `${m} min ` : ''}${s ? `${s} s` : ''}`.trim(), ko: `${m ? `${m}분 ` : ''}${s ? `${s}초` : ''}`.trim() });
  const bundle: Row = { id: 'in', tone: 'carried', head: t({ en: 'Bundle from #1', ko: '#1의 번들' }) }, what = t({ en: 'The bundle', ko: '번들' }), report = t({ en: 'The report', ko: '테스트 결과' });
  return {
    id: 'release', title: '', note: '',
    lanes: [{ id: 'build', label: t({ en: 'Build', ko: '빌드' }) }, { id: 'unit', label: t({ en: 'Unit tests', ko: '단위 테스트' }) }, { id: 'look', label: t({ en: 'Visual tests', ko: '화면 테스트' }) }, { id: 'ship', label: t({ en: 'Release', ko: '배포' }) }],
    columns: ['10:02', '10:03', '10:21', '10:22', '10:41'].map((label, i) => ({ id: String(i + 1), label, gapBefore: i === 2 || i === 4 ? 1 : 0 })),
    items: [
      step('k1', 'build', '1', 1, min(0, 48), t({ en: 'Build', ko: '빌드' }), [{ id: '1', head: t({ en: 'Commit', ko: '커밋' }), text: t({ en: 'Currency signs on the checkout page', ko: '결제 화면 금액에 통화 기호 추가' }) }, { id: '2', head: t({ en: 'Bundle', ko: '번들' }), text: '1.8 MB' }]),
      step('t1', 'unit', '2', 2, min(1, 12), t({ en: 'Unit tests', ko: '단위 테스트' }), [bundle, { id: 'out', tone: 'returned', head: t({ en: '412 passed', ko: '412개 통과' }) }]),
      step('t2', 'look', '2', 3, min(2, 40), t({ en: 'Visual tests', ko: '화면 테스트' }), [bundle, { id: '1', tone: 'changed', head: t({ en: '1 difference', ko: '차이 1곳' }), text: t({ en: 'The amount is 4 px wider', ko: '금액 너비가 4px 넓어짐' }) }, { id: 'out', tone: 'returned', head: t({ en: 'Asks for review', ko: '확인 요청' }) }]),
      step('t3', 'look', '3', 4, min(0, 35), t({ en: 'Visual tests again', ko: '화면 테스트 재실행' }), [bundle, { id: '1', tone: 'added', head: t({ en: 'New baseline', ko: '새 기준' }) }, { id: 'out', tone: 'returned', head: t({ en: '34 passed', ko: '34개 통과' }) }]),
      step('p1', 'ship', '4', 5, min(0, 54), t({ en: 'Staging', ko: '스테이징' }), [bundle, { id: '1', tone: 'added', head: t({ en: 'Unit tests', ko: '단위 테스트' }) }, { id: '2', tone: 'added', head: t({ en: 'Visual tests', ko: '화면 테스트' }) }, { id: 'out', tone: 'returned', head: t({ en: 'Asks for approval', ko: '승인 요청' }) }]),
      step('p2', 'ship', '5', 6, min(1, 5), t({ en: 'Production', ko: '프로덕션' }), [bundle, { id: '1', tone: 'added', head: t({ en: 'Approved', ko: '승인됨' }) }, { id: 'out', tone: 'returned', head: t({ en: 'Released', ko: '배포 완료' }) }]),
    ],
    ribbons: [
      link('k1 2', 't1 in', what), link('k1 2', 't2 in', what), link('t2 in', 't3 in', what), link('t1 in', 'p1 in', what), link('p1 in', 'p2 in', what),
      link('t2 out', 't3 1', t({ en: 'The review', ko: '확인 결과' }), { variant: 'returned', badge: { title: t({ en: 'Review, 15 min', ko: '확인 15분' }), short: min(15) } }),
      link('t1 out', 'p1 1', report, { variant: 'returned' }), link('t3 out', 'p1 2', report, { variant: 'returned' }),
      link('p1 out', 'p2 1', t({ en: 'The approval', ko: '승인' }), { variant: 'returned', badge: { title: t({ en: 'Approval, 18 min', ko: '승인 18분' }), short: min(18) } }),
    ],
  };
}

const mix = (c: string, n: number) => `color-mix(in oklab, ${c} ${n}%, var(--sg-surface))`;
const KEYS = (t: T): [string, string][] => [
  ['var(--sg-accent)', t({ en: 'new', ko: '새로 추가됨' })], ['var(--sg-warning)', t({ en: 'changed', ko: '이전과 다름' })],
  [mix('color-mix(in oklab, var(--sg-iris-500), var(--sg-orchid-500))', 36), t({ en: 'carried on', ko: '그대로 이어짐' })],
  [`repeating-linear-gradient(135deg, ${mix('var(--sg-success)', 50)} 0 2px, ${mix('var(--sg-success)', 14)} 2px 5px)`, t({ en: 'asked for and returned', ko: '요청해서 돌려받음' })],
];

export function RibbonDemo({ runs, label, initial }: { runs: Run[]; label: string; initial: RibbonDetail }) {
  const t = useT(), locale = useLocale();
  const [detail, setDetail] = useState<RibbonDetail>(initial), [chosen, setChosen] = useState<string | null>(null), [open, setOpen] = useState<{ el: HTMLElement; key: string; step: Step; row: Row } | null>(null);
  const press = (e: MouseEvent<HTMLElement>, step: Step, row: Row) => { const el = e.currentTarget, key = `${step.id} ${row.id}`; setChosen(step.id); setOpen((o) => (o?.key === key ? null : { el, key, step, row })); };
  const card = (step: Step, s: { detail: RibbonDetail }) => (
    <>
      <RibbonHeader>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><b dir="auto">{s.detail === 'compact' ? `#${step.n}` : step.label}</b><Text as="span" variant="caption" tone="secondary" style={{ marginInlineStart: 'auto', whiteSpace: 'nowrap' }}>{step.time}</Text></div>
        {s.detail === 'full' && step.meta && <Text as="div" variant="caption" tone="secondary">{step.meta}</Text>}
      </RibbonHeader>
      {step.rows.map((row) => {
        const key = `${step.id} ${row.id}`, full = s.detail === 'full' && row.text;
        return (
          <RibbonRow key={row.id} rowId={row.id} data-case={key} tone={row.tone} aria-haspopup={row.text ? 'dialog' : undefined} aria-expanded={row.text && s.detail !== 'compact' ? open?.key === key : undefined}
            onClick={row.text && s.detail !== 'compact' ? (e) => press(e, step, row) : undefined}>
            {full ? <><b style={{ display: 'block', fontWeight: 600 }}>{row.head}</b>{row.text}</> : row.tone === 'returned' ? <b style={{ fontWeight: 600 }}>{row.head}</b> : row.head}
          </RibbonRow>
        );
      })}
    </>
  );
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 18px', alignItems: 'center' }}>
        <SegmentedControl size="sm" data-case="ribbon-detail" aria-label={t({ en: 'Detail', ko: '상세 수준' })} value={detail} onChange={(v) => { setOpen(null); setDetail(v as RibbonDetail); }}
          options={[{ value: 'compact', label: t({ en: 'Compact', ko: '흐름' }) }, { value: 'summary', label: t({ en: 'Summary', ko: '요약' }) }, { value: 'full', label: t({ en: 'Full', ko: '상세' }) }]} />
        {KEYS(t).map(([color, name]) => <span key={name} style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: 13, color: 'var(--sg-label-secondary)' }}><i aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 3, background: color }} />{name}</span>)}
      </div>
      {runs.map((r) => (
        <div key={r.id} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6 }}>
          {r.title && <Text as="h3" variant="headline" style={{ margin: 0 }}>{r.title} <Text as="span" tone="secondary">{r.note}</Text></Text>}
          <RibbonChart data-case={`ribbon-${r.id}`} aria-label={r.title ? `${label}, ${r.title}` : label} locale={locale} lanes={r.lanes} columns={r.columns} items={r.items} ribbons={r.ribbons} detail={detail}
            selectable selected={chosen} onSelectedChange={(id) => setChosen(id)} renderItem={card} />
        </div>
      ))}
      <Popover open={!!open} anchor={open?.el ?? null} onClose={() => setOpen(null)} placement="right-start" width={320} aria-label={open?.row.head}>
        {open && <><Text as="div" variant="caption" tone="secondary">{open.step.label}</Text><b>{open.row.head}</b><div>{open.row.text}</div></>}
      </Popover>
    </>
  );
}
