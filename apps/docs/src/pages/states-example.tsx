/* One task's states (#891, R-503): a made-up parcel room's table, and a conversation with its desk, each from the first
   load to the result. The chips put a region in one state; Refresh, Retry, sending and loading earlier messages run
   through the same states, with the answer the reader chose. Every parcel, name and message is made up. */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Banner, Button, Card, CardBody, CardHeader, ChipGroup, Code, Composer, DataTable, EmptyState, ErrorIcon, IconButton, Link, Message, MessageList, SearchField, SegmentedControl, Skeleton, Text, VisuallyHidden,
  type Column,
} from '@satin-glass/react';
import { MessageCircle, Package, RefreshCw } from 'lucide-react';
import { Page, PageSource, Section } from '../shared';
import { L, useT, type Pair } from '../i18n';
import { useSite } from '../frame';

type Answer = 'some' | 'none' | 'fail';
type Moment = 'first' | 'failed' | 'none' | 'done' | 'refresh' | 'stale';
/* what a region holds: its content (null until it has been loaded once), whether a request is out, whether the last one
   failed, and how many have come back (the made-up clock reads from it). The content and the request are told apart: an
   empty list that is being refreshed, or could not be, is still an empty list */
type Load<T> = { data: T[] | null; busy: boolean; failed: boolean; n: number };

const WAIT = 1400;
const MOMENTS: [Moment, Pair][] = [
  ['first', { en: 'First load', ko: '첫 로딩' }], ['failed', { en: 'First load failed', ko: '첫 로딩 실패' }], ['none', { en: 'Empty', ko: '비어 있음' }],
  ['done', { en: 'Done', ko: '완료' }], ['refresh', { en: 'Refresh', ko: '새로고침' }], ['stale', { en: 'Refresh failed', ko: '새로고침 실패' }],
];
const momentOf = <T,>(s: Load<T>): Moment => (s.busy ? (s.data ? 'refresh' : 'first') : s.failed ? (s.data ? 'stale' : 'failed') : s.data?.length ? 'done' : 'none');
const clock = (n: number) => `10:${String(40 + (n % 20)).padStart(2, '0')}`;

/* the made-up network: `wait` is true once the answer is here, false when it was given up (another state was chosen, or
   the page was left) */
function useWaits() {
  const out = useRef(new Map<ReturnType<typeof setTimeout>, (here: boolean) => void>());
  const giveUp = useCallback(() => { for (const [id, tell] of out.current) { clearTimeout(id); tell(false); } out.current.clear(); }, []);
  useEffect(() => giveUp, [giveUp]);
  const wait = useCallback(() => new Promise<boolean>((tell) => {
    const id = setTimeout(() => { out.current.delete(id); tell(true); }, WAIT);
    out.current.set(id, tell);
  }), []);
  return { wait, giveUp };
}

/* one region's requests. `show` puts it in a state and holds it there; `load` asks, and `take` makes the new content
   from the old and the answer chosen when it was asked; `settle` is called just before the answer is drawn */
function useLoad<T>(all: T[], answer: Answer, take: (old: T[] | null, a: Answer) => T[], settle: (a: Answer) => void) {
  const [s, set] = useState<Load<T>>({ data: all, busy: false, failed: false, n: 2 });
  const { wait, giveUp } = useWaits();
  const load = async () => {
    if (s.busy) return;
    /* a failure stays shown over the old content until the answer comes, so the content does not move twice */
    set((x) => ({ ...x, busy: true, failed: x.failed && x.data !== null }));
    if (!(await wait())) return;
    settle(answer);
    set((x) => (answer === 'fail' ? { ...x, busy: false, failed: true } : { data: take(x.data, answer), busy: false, failed: false, n: x.n + 1 }));
  };
  const show = (m: Moment) => {
    giveUp();
    set((x) => ({ n: x.n, data: m === 'first' || m === 'failed' ? null : m === 'none' ? [] : all, busy: m === 'first' || m === 'refresh', failed: m === 'failed' || m === 'stale' }));
  };
  return { s, set, load, show, wait };
}

/* a button about to go away gives the focus to what stays, in its own region */
const passFocus = (from: string, to: HTMLElement | null) => {
  const el = document.activeElement as HTMLElement | null;
  if (el?.dataset.case === from && to?.closest('[data-demo]')?.contains(el)) to.focus();
};

function Picker({ moment, onShow, name }: { moment: Moment; onShow: (m: Moment) => void; name: Pair }) {
  const t = useT();
  return <ChipGroup aria-label={t(name)} value={moment} onChange={onShow} options={MOMENTS.map(([value, label]) => ({ value, label: t(label), dataAttributes: { 'data-case': `show-${value}` } }))} />;
}

/* ---- the table */
type Parcel = { id: string; name: Pair; shelf: string; since: Pair };
const PARCELS: Parcel[] = [
  { id: 'P-204', name: { en: 'Flat 12', ko: '12호' }, shelf: 'A2', since: { en: 'Today', ko: '오늘' } }, { id: 'P-203', name: { en: 'Flat 31', ko: '31호' }, shelf: 'C1', since: { en: 'Today', ko: '오늘' } },
  { id: 'P-201', name: { en: 'Flat 7', ko: '7호' }, shelf: 'A1', since: { en: 'Yesterday', ko: '어제' } }, { id: 'P-198', name: { en: 'Flat 22', ko: '22호' }, shelf: 'B3', since: { en: 'Yesterday', ko: '어제' } },
  { id: 'P-195', name: { en: 'Flat 12', ko: '12호' }, shelf: 'A2', since: { en: '3 days ago', ko: '3일 전' } }, { id: 'P-187', name: { en: 'Flat 40', ko: '40호' }, shelf: 'D1', since: { en: '5 days ago', ko: '5일 전' } },
];

function Parcels({ answer }: { answer: Answer }) {
  const t = useT();
  /* an answer is what is said until the search is edited, and then what the search finds */
  const [q, setQ] = useState(''), [edited, setEdited] = useState(false);
  const seek = (text: string) => { setQ(text); setEdited(true); };
  const refresh = useRef<HTMLButtonElement>(null), search = useRef<HTMLInputElement>(null);
  const { s, load, show } = useLoad(PARCELS, answer, (_, a) => (a === 'none' ? [] : PARCELS), (a) => {
    setEdited(false);
    if (a !== 'fail') passFocus('retry', refresh.current);
    if (a === 'none') passFocus('clear', search.current);
  });
  const moment = momentOf(s), at = clock(s.n);
  const rows = (s.data ?? []).filter((p) => `${p.id} ${t(p.name)} ${p.shelf}`.toLowerCase().includes(q.trim().toLowerCase()));
  /* with rows in view the table shows a refresh itself; with none, the empty view stays and the button shows it */
  const bare = s.data !== null && rows.length === 0;
  /* Retry goes away with what it was in, so the focus goes to Refresh, which stays */
  const retry = <Button size="sm" variant="neutral" data-case="retry" aria-disabled={s.busy || undefined} onClick={() => { if (s.busy) return; refresh.current?.focus(); load(); }}>{t({ en: 'Retry', ko: '다시 시도' })}</Button>;
  const said = s.busy ? '' : moment === 'failed' ? t({ en: 'Could not load the parcels.', ko: '택배 목록을 불러오지 못했습니다.' })
    : moment === 'stale' && !edited ? t({ en: `Could not refresh. Showing what was loaded at ${at}.`, ko: `새로고침하지 못했습니다. ${at}에 불러온 내용을 표시합니다.` })
    : s.data?.length === 0 ? t({ en: 'No parcels.', ko: '택배가 없습니다.' })
    : rows.length === 0 ? t({ en: 'No parcels match.', ko: '조건에 맞는 택배가 없습니다.' }) : t({ en: `${rows.length} ${rows.length === 1 ? 'parcel' : 'parcels'}, loaded at ${at}.`, ko: `택배 ${rows.length}개, ${at}에 불러옴.` });
  const columns: Column<Parcel>[] = [
    { key: 'id', header: t({ en: 'Parcel', ko: '번호' }) }, { key: 'name', header: t({ en: 'For', ko: '받는 곳' }), render: (p) => t(p.name) },
    { key: 'shelf', header: t({ en: 'Shelf', ko: '선반' }) }, { key: 'since', header: t({ en: 'Arrived', ko: '도착' }), render: (p) => t(p.since) },
  ];
  return (
    <div className="states" data-demo="states-table" data-moment={moment}>
      <Picker moment={moment} onShow={(m) => { show(m); setEdited(false); }} name={{ en: 'State of the table', ko: '표의 상태' }} />
      <Card>
        <CardHeader title={t({ en: 'Parcels', ko: '택배' })} description={s.busy ? t({ en: 'Loading…', ko: '불러오는 중…' }) : s.data ? t({ en: `Loaded at ${at}`, ko: `${at}에 불러옴` }) : t({ en: 'Not loaded', ko: '불러오지 못함' })}
          actions={<IconButton ref={refresh} variant="plain" size="sm" data-case="refresh" icon={<RefreshCw />} label={t({ en: 'Refresh parcels', ko: '택배 새로고침' })} loading={s.busy && bare} aria-disabled={s.busy || undefined} onClick={load} />} />
        <CardBody className="states__body">
          <VisuallyHidden role="status" data-case="said">{said}</VisuallyHidden>
          <SearchField ref={search} landmark={false} aria-label={t({ en: 'Find a parcel', ko: '택배 찾기' })} placeholder={t({ en: 'Number, flat or shelf', ko: '번호, 호수, 선반' })} value={q} onChange={(e) => seek(e.currentTarget.value)} />
          {s.failed && s.data && <Banner tone="danger" title={t({ en: 'Could not refresh', ko: '새로고침하지 못했습니다' })} actions={retry}>{s.data.length ? t({ en: `These are the parcels loaded at ${at}.`, ko: `${at}에 불러온 목록입니다.` }) : t({ en: `There were none at ${at}.`, ko: `${at}에는 택배가 없었습니다.` })}</Banner>}
          <div className="states__area">
            {moment === 'failed' ? <EmptyState icon={<ErrorIcon />} title={t({ en: 'Could not load the parcels', ko: '택배 목록을 불러오지 못했습니다' })} description={t({ en: 'The parcel room did not answer.', ko: '택배실에서 응답이 없습니다.' })} actions={retry} />
              : s.data?.length === 0 ? <EmptyState icon={<Package />} title={t({ en: 'No parcels yet', ko: '아직 택배가 없습니다' })} description={t({ en: 'A parcel is listed here when the desk takes it in.', ko: '안내 데스크에서 택배를 받으면 여기에 표시됩니다.' })} />
              : <DataTable<Parcel> aria-label={t({ en: 'Parcels', ko: '택배' })} rows={rows} rowKey="id" columns={columns} loading={s.busy && !bare} maxHeight="100%"
                  empty={<EmptyState size="sm" title={t({ en: 'No parcels match', ko: '조건에 맞는 택배가 없습니다' })} actions={<Button size="sm" variant="neutral" data-case="clear" onClick={() => { seek(''); search.current?.focus(); }}>{t({ en: 'Clear search', ko: '검색어 지우기' })}</Button>} />} />}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

/* ---- the conversation */
type Turn = { id: string; speaker: 'user' | 'assistant'; text: Pair; status?: 'sending' | 'failed' };
const TURNS: Turn[] = [
  { id: 'm3', speaker: 'user', text: { en: 'Is there a parcel for flat 12?', ko: '12호 앞으로 온 택배가 있나요?' } },
  { id: 'm4', speaker: 'assistant', text: { en: 'Two: one came today and one three days ago. Both are on shelf A2.', ko: '두 개 있습니다. 하나는 오늘, 하나는 3일 전에 왔고 둘 다 A2 선반에 있습니다.' } },
];
const OLDER: Turn[] = [
  { id: 'm1', speaker: 'user', text: { en: 'When does the parcel room close?', ko: '택배실은 몇 시에 닫나요?' } },
  { id: 'm2', speaker: 'assistant', text: { en: 'At nine in the evening, every day.', ko: '매일 저녁 9시에 닫습니다.' } },
];

/* what a later check brings, once */
const REPLY: Turn = { id: 'm5', speaker: 'assistant', text: { en: 'A third parcel for flat 12 has just come in. It is on shelf A2 too.', ko: '방금 12호 앞으로 택배가 하나 더 왔습니다. 역시 A2 선반에 있습니다.' } };
const has = (data: Turn[] | null, id: string) => Boolean(data?.some((m) => m.id === id));
/* a check adds to the conversation: what was sent or loaded in the meantime stays */
const check = (old: Turn[] | null, a: Answer): Turn[] => (!old?.length ? (a === 'none' ? [] : TURNS) : a === 'none' || has(old, REPLY.id) ? old : [...old, REPLY]);

function Desk({ answer }: { answer: Answer }) {
  const t = useT();
  const refresh = useRef<HTMLButtonElement>(null);
  const { s, set, load, show, wait } = useLoad(TURNS, answer, check, (a) => { if (a !== 'fail') passFocus('retry', refresh.current); });
  const [searched, setSearched] = useState(false), [epoch, setEpoch] = useState(0), [sent, setSent] = useState(false);
  const ids = useRef(0), next = useRef(answer);
  next.current = answer;
  const moment = momentOf(s), at = clock(s.n);
  const deliver = useCallback(async (id: string) => {
    const a = next.current, mark = (status?: Turn['status']) => set((x) => ({ ...x, data: x.data && x.data.map((m) => (m.id === id ? { ...m, status } : m)) }));
    mark('sending'); setSent(false);
    if (!(await wait())) return;
    mark(a === 'fail' ? 'failed' : undefined);
    setSent(a !== 'fail');
  }, [set, wait]);
  /* said as a number, so that a second failure is said too */
  const unsent = s.data?.filter((m) => m.status === 'failed').length ?? 0;
  const delivery = unsent ? t({ en: `${unsent} ${unsent === 1 ? 'message was' : 'messages were'} not sent.`, ko: `메시지 ${unsent}개를 보내지 못했습니다.` }) : sent ? t({ en: 'Message sent.', ko: '메시지를 보냈습니다.' }) : '';
  const send = (text: string) => {
    const id = `s${(ids.current += 1)}`;
    set((x) => ({ ...x, data: [...(x.data ?? []), { id, speaker: 'user', text: { en: text, ko: text }, status: 'sending' }] }));
    void deliver(id);
  };
  const renderItem = useCallback((m: Turn) => (m.speaker === 'user'
    ? <Message speaker="user" status={m.status ?? 'sent'} onRetry={() => void deliver(m.id)}>{t(m.text)}</Message>
    : <Message speaker="assistant">{t(m.text)}</Message>), [deliver, t]);
  /* the list says it is loading, failed and can be retried, from this promise alone */
  const loadOlder = async () => {
    const a = next.current;
    if (!(await wait())) return;
    if (a === 'fail') throw new Error('made up');
    setSearched(true);
    if (a === 'some') set((x) => ({ ...x, data: [...OLDER, ...(x.data ?? [])] }));
  };
  const retry = <Button size="sm" variant="neutral" data-case="retry" aria-disabled={s.busy || undefined} onClick={() => { if (s.busy) return; refresh.current?.focus(); load(); }}>{t({ en: 'Retry', ko: '다시 시도' })}</Button>;
  const said = s.busy ? '' : moment === 'failed' ? t({ en: 'Could not load the conversation.', ko: '대화를 불러오지 못했습니다.' })
    : moment === 'stale' ? t({ en: `Could not check for messages. Showing the conversation as it was at ${at}.`, ko: `새 메시지를 확인하지 못했습니다. ${at}의 대화를 표시합니다.` })
    : moment === 'none' ? t({ en: 'No messages.', ko: '메시지가 없습니다.' }) : t({ en: `Conversation loaded at ${at}.`, ko: `${at}에 대화를 불러옴.` });
  return (
    <div className="states" data-demo="states-conversation" data-moment={moment}>
      <Picker moment={moment} onShow={(m) => { show(m); setSearched(false); setSent(false); setEpoch((e) => e + 1); }} name={{ en: 'State of the conversation', ko: '대화의 상태' }} />
      <Card>
        <CardHeader title={t({ en: 'Parcel desk', ko: '택배 안내 데스크' })}
          actions={<Button ref={refresh} variant="plain" size="sm" data-case="refresh" loading={moment === 'refresh'} aria-disabled={s.busy || undefined} onClick={load}>{t({ en: 'Check for messages', ko: '새 메시지 확인' })}</Button>} />
        <CardBody className="states__body states__body--chat">
          <VisuallyHidden role="status" data-case="said">{said}</VisuallyHidden>
          <VisuallyHidden role="status" data-case="delivery">{delivery}</VisuallyHidden>
          {s.failed && s.data && <Banner tone="danger" title={t({ en: 'Could not check for messages', ko: '새 메시지를 확인하지 못했습니다' })} actions={retry}>{t({ en: `Messages after ${at} may be missing.`, ko: `${at} 이후의 메시지가 빠졌을 수 있습니다.` })}</Banner>}
          <div className="states__area" aria-busy={moment === 'first' || undefined}>
            {moment === 'first' ? (
              <div className="states__bubbles" data-case="skeleton">
                <Skeleton variant="rect" width="52%" height={40} radius={16} /><Skeleton lines={2} /><Skeleton variant="rect" width="38%" height={40} radius={16} /><Skeleton lines={3} />
              </div>
            ) : moment === 'failed' ? <EmptyState size="sm" icon={<ErrorIcon />} title={t({ en: 'Could not load the conversation', ko: '대화를 불러오지 못했습니다' })} description={t({ en: 'Your messages are safe. Try again in a moment.', ko: '메시지는 그대로 남아 있습니다. 잠시 뒤에 다시 시도해 주세요.' })} actions={retry} />
              : !s.data?.length ? <EmptyState size="sm" icon={<MessageCircle />} title={t({ en: 'Ask the parcel desk', ko: '택배 안내 데스크에 물어보세요' })} description={t({ en: 'Opening hours, a parcel you are waiting for, or a return.', ko: '운영 시간, 기다리는 택배, 반품에 대해 답해 드립니다.' })} />
              : <MessageList key={epoch} className="states__list" items={s.data} itemKey={(m) => m.id} renderItem={renderItem} hasOlder={!searched && has(s.data, 'm3')} onLoadOlder={loadOlder} aria-label={t({ en: 'Conversation with the parcel desk', ko: '택배 안내 데스크와의 대화' })} />}
          </div>
          <Composer maxRows={3} onSend={send} placeholder={t({ en: 'Message the desk', ko: '안내 데스크에 메시지 보내기' })}
            blockedReason={s.data === null ? t({ en: 'You can send once the conversation has loaded.', ko: '대화를 불러온 뒤에 보낼 수 있습니다.' }) : undefined} />
        </CardBody>
      </Card>
    </div>
  );
}

export function StatesExample() {
  const t = useT(), site = useSite();
  const [answer, setAnswer] = useState<Answer>('some');
  return (
    <Page title={t({ en: 'States of a task', ko: '작업의 상태' })}
      intro={<L en={<>A table and a conversation from the first load to the result. Choose a state to hold it, or refresh to run through the states. <Link href={site('reference', '#/guide/states')}>The guide</Link> says what to show in each and why.</>}
        ko={<>표와 대화가 첫 로딩부터 결과까지 거치는 상태를 보여 줍니다. 상태를 고르면 그대로 멈춰 있고, 새로고침하면 상태가 차례로 바뀝니다. 상태마다 무엇을 보여 줄지와 그 이유는 <Link href={site('reference', '#/guide/states')}>가이드</Link>에 있습니다.</>} />}>
      <div className="states__answer">
        <Text variant="footnote" tone="secondary" as="span">{t({ en: 'The next answer', ko: '다음 응답' })}</Text>
        <SegmentedControl size="sm" aria-label={t({ en: 'The next answer', ko: '다음 응답' })} value={answer} onChange={setAnswer}
          options={[{ value: 'some', label: t({ en: 'Content', ko: '내용 있음' }), dataAttributes: { 'data-case': 'some' } }, { value: 'none', label: t({ en: 'Nothing', ko: '내용 없음' }), dataAttributes: { 'data-case': 'nothing' } }, { value: 'fail', label: t({ en: 'Failure', ko: '실패' }), dataAttributes: { 'data-case': 'fail' } }]} />
      </div>
      <Section id="table" refs={['DataTable', 'EmptyState', 'Banner']} title={t({ en: 'A table', ko: '표' })} intro={<L
        en={<>The table shows its own loading: six skeleton rows at first, then a line over the rows it already has. Search for something that is not there to see the other empty state.</>}
        ko={<>표는 로딩을 직접 표시합니다. 처음에는 스켈레톤 행 여섯 개를, 이미 행이 있으면 그 위에 진행선을 그립니다. 없는 항목을 검색하면 다른 빈 상태도 볼 수 있습니다.</>} />}>
        <Parcels answer={answer} />
      </Section>
      <Section id="conversation" refs={['MessageList', 'Message', 'Skeleton', 'Composer']} title={t({ en: 'A conversation', ko: '대화' })} intro={<L
        en={<>Here the progress is on the button that was pressed. Choose Failure above, then send a message or load earlier ones: each fails in its own place and can be retried there.</>}
        ko={<>여기서는 누른 버튼에 진행 상태를 표시합니다. 위에서 ‘실패’를 고른 뒤 메시지를 보내거나 이전 메시지를 불러와 보세요. 각각 제자리에 실패를 표시하고, 그 자리에서 다시 시도할 수 있습니다.</>} />}>
        <Desk answer={answer} />
      </Section>
      <PageSource file="pages/states-example.tsx" />
    </Page>
  );
}
