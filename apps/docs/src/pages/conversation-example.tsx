/* A conversation example (#18): a made-up assistant for a balcony garden, put together only from the library's parts
   (MessageList, Message, Thinking, StreamingCaret, StreamStatus, Composer, AttachmentCard, Chip, Meter,
   KeyValueList, Banner, Sheet, toasts). Nothing here is conversation-specific code beyond the app's own state: it
   shows how the parts fit, and the states an app has to show (offline, a usage limit, a message that was not sent).
   A switch above the example sets the simulated state, and another where the composer sits: in flow under the
   list, or floating over its bottom (ComposerDock). Grips on the conversation's inline edge and under it set its width and
   height, to see the parts follow (the usage panel folding into a button where it no longer fits beside it). Answers are canned and arrive a word at a time on a timer;
   every name, price and number is made up. */
import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import {
  AttachmentCard, Banner, Button, Chip, Composer, ComposerDock, EmptyState, IconButton, KeyValueList, Link, Menu, MenuItem, MenuRadioGroup, Message, MessageCopyButton,
  MessageList, Meter, Popover, Prose, SegmentedControl, Sheet, Slider, StreamingCaret, StreamStatus, Text, Thinking, useToast, type StreamState,
} from '@satin-glass/react';
import { Cpu, Gauge, Link2, Maximize2, Minimize2, RotateCcw, SlidersHorizontal, SquarePen, Sprout } from 'lucide-react';
import { Page } from '../shared';
import { L, useLang, useLocale, useT, type Lang, type Pair } from '../i18n';

/* ---------------------------------------------------------------- the made-up assistant */
type Sim = 'normal' | 'limited' | 'offline' | 'error';
type Model = 'fast' | 'standard' | 'thorough';
type Topic = 'shade' | 'water' | 'yellow' | 'fastest' | 'pot' | 'other';

const MODELS: Record<Model, { name: Pair; think: number; window: number; price: [number, number] }> = {
  fast: { name: { en: 'Fast', ko: '빠름' }, think: 0, window: 8_000, price: [0.2, 0.8] },
  standard: { name: { en: 'Standard', ko: '표준' }, think: 1_600, window: 16_000, price: [1, 4] },
  thorough: { name: { en: 'Thorough', ko: '꼼꼼함' }, think: 3_200, window: 32_000, price: [4, 16] },
};

const QUESTIONS: Record<Exclude<Topic, 'other'>, Pair> = {
  shade: { en: 'What can I grow on a shady balcony?', ko: '그늘진 베란다에서 무엇을 키울 수 있을까요?' },
  water: { en: 'Make a watering plan for tomatoes', ko: '토마토 물 주기 계획을 세워 주세요' },
  yellow: { en: 'Why are my basil leaves turning yellow?', ko: '바질 잎이 노랗게 변하는 이유가 뭘까요?' },
  fastest: { en: 'Which of these grows fastest?', ko: '이 중에서 가장 빨리 자라는 건 뭔가요?' },
  pot: { en: 'What size of pot do I need?', ko: '화분은 어느 정도 크기가 좋을까요?' },
};
const FIRST: Topic[] = ['shade', 'water', 'yellow'];

const ANSWERS: Record<Topic, { text: Pair; thought: Pair; next: Topic[] }> = {
  shade: {
    text: {
      en: 'With three to four hours of sun, leafy plants do best: lettuce, spinach, mint and parsley. Fruiting plants such as tomatoes and peppers want six hours or more, so leave them for a sunnier spot.\n\nStart with mint or lettuce: both grow quickly, so within two weeks you will know whether the light is enough.',
      ko: '해가 서너 시간 드는 곳이라면 잎채소가 잘 자랍니다. 상추, 시금치, 민트, 파슬리가 좋습니다. 토마토나 고추처럼 열매를 맺는 작물은 여섯 시간 이상 해가 들어야 하니 해가 더 잘 드는 자리에 두세요.\n\n민트나 상추로 시작해 보세요. 둘 다 빨리 자라서 빛이 충분한지 2주 안에 알 수 있습니다.',
    },
    thought: { en: 'Compared the hours of sun each plant needs with three to four hours.', ko: '작물마다 필요한 햇빛 시간을 하루 서너 시간과 비교했습니다.' },
    next: ['fastest', 'pot'],
  },
  water: {
    text: {
      en: 'Water when the top 2 cm of soil is dry: usually every two to three days in summer and once a week in spring. Water in the morning, at the soil rather than the leaves.\n\nThe plan is in the file below, season by season.',
      ko: '겉흙 2cm가 말랐을 때 물을 주세요. 여름에는 보통 2~3일에 한 번, 봄에는 일주일에 한 번입니다. 아침에 잎이 아니라 흙에 주는 것이 좋습니다.\n\n계절별 계획을 아래 파일에 정리했습니다.',
    },
    thought: { en: 'Worked out how fast a 30 cm pot dries in each season.', ko: '지름 30cm 화분의 흙이 계절마다 얼마나 빨리 마르는지 따져 봤습니다.' },
    next: ['yellow', 'pot'],
  },
  yellow: {
    text: {
      en: 'Most often it is too much water: roots cannot breathe in soil that stays wet. Let the top of the soil dry between waterings, and check that the pot drains.\n\nIf only the lower leaves turn yellow, the plant may need feeding: a weak liquid fertiliser every two weeks helps.',
      ko: '대부분 물을 너무 많이 줬기 때문입니다. 흙이 계속 젖어 있으면 뿌리가 숨을 쉬지 못합니다. 다음에 물을 주기 전에 겉흙이 마르게 두고, 화분의 물이 잘 빠지는지 확인하세요.\n\n아래쪽 잎만 노랗다면 양분이 부족할 수 있습니다. 2주에 한 번 묽은 액체 비료를 주면 도움이 됩니다.',
    },
    thought: { en: 'Ruled out light first: basil on a balcony usually gets enough.', ko: '빛 부족부터 제외했습니다. 베란다의 바질은 대개 빛이 충분합니다.' },
    next: ['pot', 'shade'],
  },
  fastest: {
    text: {
      en: 'Lettuce: you can pick the outer leaves about four weeks after sowing. Mint is as quick if you start from a cutting.',
      ko: '상추입니다. 씨를 뿌리고 4주쯤 지나면 바깥 잎부터 딸 수 있습니다. 꺾꽂이로 시작한다면 민트도 그만큼 빠릅니다.',
    },
    thought: { en: 'Compared the days from sowing to the first harvest.', ko: '씨를 뿌린 뒤 처음 수확할 때까지 걸리는 기간을 비교했습니다.' },
    next: ['water', 'yellow'],
  },
  pot: {
    text: {
      en: 'For herbs, a pot 15 to 20 cm across is enough. Tomatoes need at least 30 cm and about 20 litres of soil. Whatever the size, it needs holes in the bottom.',
      ko: '허브는 지름 15~20cm 화분이면 충분합니다. 토마토는 지름 30cm 이상, 흙이 20리터쯤 들어가는 화분이 필요합니다. 크기와 상관없이 바닥에 구멍이 있어야 합니다.',
    },
    thought: { en: 'Matched root depth to pot size for each plant.', ko: '작물마다 뿌리 깊이에 맞는 화분 크기를 찾았습니다.' },
    next: ['fastest', 'water'],
  },
  other: {
    text: {
      en: 'I can help with that. Tell me how many hours of sun the balcony gets and which plants you have in mind, and I will suggest where to start.',
      ko: '도와드리겠습니다. 베란다에 해가 몇 시간 드는지, 어떤 작물을 생각하고 있는지 알려 주시면 무엇부터 시작할지 추천해 드리겠습니다.',
    },
    thought: { en: 'The question needs more detail about the balcony.', ko: '베란다에 대해 조금 더 알아야 답할 수 있습니다.' },
    next: ['shade', 'water'],
  },
};
/* the file the watering answer comes with, and what its preview shows */
const PLAN_FILE: Pair = { en: 'watering-plan.csv', ko: '물 주기 계획.csv' };
const PLAN: [Pair, Pair][] = [
  [{ en: 'Spring', ko: '봄' }, { en: 'Once a week', ko: '일주일에 한 번' }],
  [{ en: 'Summer', ko: '여름' }, { en: 'Every 2–3 days, in the morning', ko: '2~3일에 한 번, 아침에' }],
  [{ en: 'Autumn', ko: '가을' }, { en: 'Every 4–5 days', ko: '4~5일에 한 번' }],
  [{ en: 'Winter', ko: '겨울' }, { en: 'When the top of the soil is dry', ko: '겉흙이 말랐을 때' }],
];
/* what Attach adds in turn (the example has no file picker): an upload is simulated for each */
const SAMPLES = [
  { name: 'balcony-photo.jpg', bytes: 1_250_000, mimeType: 'image/jpeg', tokens: 1_100 },
  { name: 'seed-list.pdf', bytes: 182_000, mimeType: 'application/pdf', tokens: 2_600 },
];

/* tokens, roughly: an English word is about four characters a token, Korean about one and a half */
const tokensOf = (text: string, lang: Lang) => Math.ceil(text.length / (lang === 'ko' ? 1.5 : 4));
const SYSTEM_TOKENS = 600, HOURLY = 40, USED_BEFORE = 23, RESET_MIN = 12;
const words = (text: string) => text.match(/\S+\s*/g) ?? [];
const topicOf = (text: string, lang: Lang): Topic => (Object.keys(QUESTIONS) as (keyof typeof QUESTIONS)[]).find((k) => QUESTIONS[k][lang] === text.trim()) ?? 'other';

type SentFile = { name: string; bytes: number; mimeType: string; tokens: number };
type Upload = SentFile & { id: number; progress: number; failed: boolean };
type UserTurn = { id: string; speaker: 'user'; text: string; files: (SentFile & { id: number })[]; status: 'sending' | 'sent' | 'failed'; tries: number };
type AnswerState = 'thinking' | 'streaming' | 'done' | 'stopped' | 'error';
type AnswerTurn = { id: string; speaker: 'assistant'; topic: Topic; model: Model; shown: number; state: AnswerState; startedAt?: number; endedAt?: number; input: number };
type SystemTurn = { id: string; speaker: 'system'; text: Pair };
type Turn = UserTurn | AnswerTurn | SystemTurn;

/* this plan allows 10 MB of photos and notes per message */
const LIMIT = 10_000_000;
const streamState = (s: AnswerState): StreamState => (s === 'thinking' ? 'streaming' : s);

/* where the composer sits: in flow under the list (the default), or floating over the list's bottom (ComposerDock),
   stacked or on one line (layout="inline"); ?layout=float or ?layout=float-line starts with one of those */
type Layout = 'flow' | 'float' | 'float-line';
const readLayout = (): Layout => { const l = new URLSearchParams(location.search).get('layout'); return l === 'float' || l === 'float-line' ? l : 'flow'; };

/* ---------------------------------------------------------------- the page */
export function ConversationExample() {
  const t = useT();
  const [sim, setSim] = useState<Sim>('normal');
  const [layout, setLayout] = useState<Layout>(readLayout);
  return (
    <Page title={t({ en: 'Conversation example', ko: '대화 예제' })} intro={<L
      en={<>An assistant for a balcony garden, built from the parts on the <Link href="#/conversation">Conversation</Link> page and a few others: suggestions as chips, an answer that thinks and then streams, a usage panel, and the states an app has to show when it cannot send (choose one below). Full screen, at the top right of the conversation, shows it as an app's chat screen. Every name, price and number is made up.</>}
      ko={<><Link href="#/conversation">대화</Link> 페이지의 컴포넌트와 다른 페이지의 몇 가지로 만든 베란다 텃밭 어시스턴트입니다. 칩으로 보여 주는 추천 질문, 생각한 뒤 스트리밍되는 답변, 사용량 패널, 보낼 수 없을 때 앱이 보여 줘야 하는 상태(아래에서 고르세요)가 들어 있습니다. 대화 오른쪽 위의 전체 화면 버튼을 누르면 앱의 대화 화면처럼 볼 수 있습니다. 이름, 가격, 숫자는 모두 지어낸 것입니다.</>} />}>
      <div className="cx-sim">
        <Text variant="subhead" tone="secondary" as="span" aria-hidden="true">{t({ en: 'Simulate', ko: '시뮬레이션' })}</Text>
        <SegmentedControl aria-label={t({ en: 'Simulate', ko: '시뮬레이션' })} value={sim} onChange={setSim} size="sm" data-sim="" options={[
          { value: 'normal', label: t({ en: 'Normal', ko: '정상' }) },
          { value: 'limited', label: t({ en: 'Limit', ko: '한도 도달' }) },
          { value: 'offline', label: t({ en: 'Offline', ko: '오프라인' }) },
          { value: 'error', label: t({ en: 'Send fails', ko: '전송 실패' }) },
        ]} />
      </div>
      <Text variant="footnote" tone="secondary" className="cx-sim__note">
        <L en="Limit: the hourly message limit is reached. Offline: the connection is lost. Send fails: each new message fails once, and Retry sends it."
          ko="한도 도달: 시간당 메시지 한도에 도달한 상태입니다. 오프라인: 연결이 끊긴 상태입니다. 전송 실패: 새 메시지는 한 번 실패하고, 다시 시도를 누르면 보내집니다." />
      </Text>
      <div className="cx-sim cx-layout">
        <Text variant="subhead" tone="secondary" as="span" aria-hidden="true">{t({ en: 'Composer', ko: '입력란' })}</Text>
        <SegmentedControl aria-label={t({ en: 'Composer', ko: '입력란' })} value={layout} onChange={setLayout} size="sm" data-layout="" options={[
          { value: 'flow', label: t({ en: 'Under the list', ko: '목록 아래' }) },
          { value: 'float', label: t({ en: 'Floating', ko: '떠 있음' }) },
          { value: 'float-line', label: t({ en: 'Floating, one line', ko: '떠 있음, 한 줄' }) },
        ]} />
      </div>
      <Text variant="footnote" tone="secondary" className="cx-sim__note">
        <L en="Under the list: the composer takes its own room below the messages. Floating: the messages fill the conversation and the composer floats over their bottom (ComposerDock), with a notice under the card. Floating, one line: as floating, with the controls and the field on one line."
          ko="목록 아래: 입력란이 메시지 아래에 따로 자리를 차지합니다. 떠 있음: 메시지가 대화 영역을 채우고 입력란이 그 아래쪽에 겹쳐 떠 있습니다(ComposerDock). 입력란 아래에는 안내 문구가 붙습니다. 떠 있음, 한 줄: 떠 있으면서 컨트롤과 필드가 한 줄에 놓입니다." />
      </Text>
      <Assistant sim={sim} setSim={setSim} floating={layout !== 'flow'} inline={layout === 'float-line'} />
    </Page>
  );
}

/* ---------------------------------------------------------------- the example's size, set by grips (a docs tool)
   A grip is a separator (its value the size in px, between its bounds, kept current as the size changes by any means)
   that follows the pointer 1:1 and stops at the bounds, as Drawer's does; one pointer at a time, and the drag ends on
   pointerup, pointercancel or a lost capture. The arrow keys move it 8 px (Shift: 64), Home and End to the bounds. The
   width grip is at the inline end (in right to left, on the left, and the arrow keys follow it on screen) */
type Bounds = { now: number; lo: number; hi: number };
/* one drag at a time across both grips (a second finger on the other grip does nothing) */
let gripping = false;
function SizeGrip({ axis, label, bounds, set, controls, className, drag: dragTo }: {
  axis: 'width' | 'height'; label: string; bounds: Bounds | null; set: (px: number) => void; controls: string; className: string;
  /* the size for a pointer moved `delta` px (physical) from where the drag began at size `from`, where the edge does not
     move 1:1 with the size (a box centred on its column moves each edge half as far); left out, the size moves with it */
  drag?: (from: number, delta: number) => number;
}) {
  const drag = useRef<{ id: number; from: number; at: number; rtl: boolean; lo: number; hi: number } | null>(null);
  /* gone mid-drag (full screen): the other grip may be dragged again */
  useEffect(() => () => { if (drag.current) gripping = false; }, []);
  /* the size it last set, for two frames, then the measured one (keys pressed faster than a frame build on it; a size
     the box cannot take, below its content, is not kept) */
  const [asked, setAsked] = useState<number | null>(null);
  useEffect(() => {
    if (asked === null) return;
    let id = requestAnimationFrame(() => { id = requestAnimationFrame(() => setAsked(null)); });
    return () => cancelAnimationFrame(id);
  }, [asked]);
  const value = asked ?? bounds?.now;
  const put = (px: number) => { setAsked(px); set(px); };
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)));
  const rtl = (el: Element) => getComputedStyle(el).direction === 'rtl';
  const end = (e: ReactPointerEvent<HTMLDivElement>) => { if (drag.current?.id === e.pointerId) { drag.current = null; gripping = false; } };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!bounds || e.button !== 0 || drag.current || gripping) return;
    gripping = true;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.focus({ preventScroll: true });
    drag.current = { id: e.pointerId, from: bounds.now, at: axis === 'width' ? e.clientX : e.clientY, rtl: rtl(e.currentTarget), lo: bounds.lo, hi: bounds.hi };
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    /* the button was released where no pointerup arrived (outside the window): the drag is over */
    if (e.pointerType === 'mouse' && e.buttons === 0) { drag.current = null; gripping = false; return; }
    const delta = (axis === 'width' ? e.clientX : e.clientY) - d.at;
    put(clamp(dragTo ? dragTo(d.from, delta) : d.from + (axis === 'width' && d.rtl ? -delta : delta), d.lo, d.hi));
  };
  const key = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!bounds) return;
    const step = e.shiftKey ? 64 : 8, flip = axis === 'width' && rtl(e.currentTarget);
    const by: Record<string, number> = axis === 'width'
      ? { ArrowRight: flip ? -step : step, ArrowLeft: flip ? step : -step }
      : { ArrowDown: step, ArrowUp: -step };
    let now: number | null = null;
    if (e.key in by) now = clamp((value ?? bounds.now) + by[e.key], bounds.lo, bounds.hi);
    else if (e.key === 'Home') now = bounds.lo;
    else if (e.key === 'End') now = bounds.hi;
    if (now === null) return;
    e.preventDefault();
    put(now);
  };
  return (
    <div className={className} role="separator" tabIndex={0} aria-label={label} aria-controls={controls}
      aria-orientation={axis === 'width' ? 'vertical' : 'horizontal'}
      aria-valuenow={value ?? 0} aria-valuemin={bounds ? Math.round(bounds.lo) : 0} aria-valuemax={bounds ? Math.round(bounds.hi) : 0}
      onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onKeyDown={key} />
  );
}

function Assistant({ sim, setSim, floating, inline }: { sim: Sim; setSim: (s: Sim) => void; floating: boolean; inline: boolean }) {
  const t = useT(), lang = useLang(), locale = useLocale();
  const toast = useToast();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [model, setModel] = useState<Model>('standard');
  const [modelOpen, setModelOpen] = useState(false), [modelChip, setModelChip] = useState<HTMLElement | null>(null);
  const [usageOpen, setUsageOpen] = useState(false);
  const [draft, setDraft] = useState('');
  /* messages sent this hour: the account's, so a new conversation keeps the count; reaching the limit sets it */
  const [hourly, setHourly] = useState(USED_BEFORE);
  /* what the app says itself that no part says for it: a message that was not sent */
  const [notice, setNotice] = useState<{ n: number; text: string } | null>(null);
  /* the latest request's answer (the one the status region follows), and what replaced attempts used */
  const [latest, setLatest] = useState<string | null>(null);
  const [spent, setSpent] = useState({ input: 0, output: 0, cost: 0 });
  const field = useRef<HTMLTextAreaElement>(null);
  const blocked = sim === 'offline' || sim === 'limited';

  /* timers, all cleared when the page goes */
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((fn: () => void, ms: number) => { const id = setTimeout(() => { timers.current.delete(id); fn(); }, ms); timers.current.add(id); }, []);
  useEffect(() => () => { for (const id of timers.current) clearTimeout(id); }, []);
  const n = useRef(0);
  const patch = useCallback((id: string, change: Partial<AnswerTurn> | Partial<UserTurn>) => setTurns((xs) => xs.map((x) => (x.id === id ? { ...x, ...change } as Turn : x))), []);

  /* the latest values for handlers that outlive a render (timers, the list's stable renderItem) */
  const live = useRef({ sim, lang, model, turns, hourly });
  live.current = { sim, lang, model, turns, hourly };

  /* wide: the usage panel beside the conversation; narrow: behind a button, in a sheet. Wide is a page of 840 px or
     more while the conversation takes its column's width, and room for the panel beside a width set by its grip (side,
     below). Growing past the
     threshold with the sheet open closes it, and the focus goes to the panel that replaced it. The first measurement is
     where the page starts, not a crossing: on a phone it once moved the focus to the Usage button as the page loaded */
  const root = useRef<HTMLDivElement>(null);
  const [roomy, setRoomy] = useState(true);
  const wasSide = useRef(roomy);
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let first = true;
    const ro = new ResizeObserver(() => {
      const now = el.clientWidth >= 840;
      if (first) { first = false; wasSide.current = now; }
      setRoomy(now);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /* full screen, as a chat app's screen: the conversation fills the visible part of the window, the composer stays at
     the bottom and grows upwards, and the list gives up the room. Its box follows the visual viewport, so a phone's
     keyboard pushes the composer up instead of covering it (iOS lays the keyboard over the page without resizing it)
     and a pinch zoom keeps it in view; above the keyboard, the home indicator's inset is not kept. The page behind is
     inert and does not scroll, and gets its scroll position back afterwards. The usage panel goes behind its button */
  const [full, setFull] = useState(false);
  const chat = useRef<HTMLDivElement>(null);
  /* where the page was, read on the press: once the conversation leaves the page's flow, the page can be too short to
     stay scrolled there */
  const backTo = useRef(0);
  const toggleFull = () => { if (!full) backTo.current = window.scrollY; setFull(!full); };
  useEffect(() => {
    const el = chat.current, vv = window.visualViewport, html = document.documentElement;
    if (!full || !el) return;
    const fit = () => {
      if (!vv) return;
      el.style.setProperty('--cx-vh', `${vv.height}px`);
      el.style.setProperty('--cx-vw', `${vv.width}px`);
      el.style.setProperty('--cx-vt', `${vv.offsetTop}px`);
      el.style.setProperty('--cx-vl', `${vv.offsetLeft}px`);
      /* zoomed in, the visual viewport is the window over the scale; a keyboard is what takes more than that */
      el.toggleAttribute('data-keyboard', window.innerHeight - vv.height * vv.scale > 80);
    };
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    const was = html.style.overflow, y = backTo.current;
    html.style.overflow = 'hidden';
    /* everything around the conversation, up to the body, out of reach of Tab and screen readers; the status regions
       keep speaking, and overlays (portals) open above it. The mark goes on the children of what is around (on the
       thing itself only when it has none), so it never meets an inert its owner sets and clears, such as the docs'
       navigation drawer's as the window crosses its breakpoint */
    const made: HTMLElement[] = [];
    const skip = '.sg-portal, [aria-live], [role="status"], [role="alert"], script, style, template';
    for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
      for (const sib of Array.from(n.parentElement?.children ?? []) as HTMLElement[]) {
        if (sib === n || sib.matches(skip)) continue;
        const kids = Array.from(sib.children) as HTMLElement[];
        for (const x of kids.length ? kids : [sib]) {
          if (x.inert || x.matches(skip)) continue;
          x.inert = true;
          made.push(x);
        }
      }
    }
    return () => {
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
      for (const sib of made) sib.inert = false;
      html.style.overflow = was;
      window.scrollTo(window.scrollX, y);
      for (const k of ['--cx-vh', '--cx-vw', '--cx-vt', '--cx-vl']) el.style.removeProperty(k);
      el.removeAttribute('data-keyboard');
    };
  }, [full]);

  /* the conversation's size set by the grips (unset: its column's width and its own height), and the sizes as they
     are: the conversation's (shown in the size bar above the example) and the example's (the room it has), kept current
     for the grips' values however they change (the window, the composer growing) */
  const [size, setSize] = useState<{ w?: number; h?: number }>({});
  /* where the conversation may widen into, from the example's left edge (physical px): the docs' main area less the
     page's padding, up to the contents rail beside the text where it shows (a wide screen has room on both sides of
     the page's column of text, which ends at 980 px) */
  const [sizes, setSizes] = useState<{ chat: [number, number]; ex: number; room: number; from: number; to: number; rtl: boolean } | null>(null);
  useEffect(() => {
    const el = chat.current, ex = root.current, col = ex?.parentElement;
    if (!el || !ex || !col) return;
    const main = ex.closest<HTMLElement>('.docs__main'), page = ex.closest<HTMLElement>('.docs__page');
    /* measured on the column the example sits in, not the example, which a width set past it makes wider */
    const read = () => {
      const cs = getComputedStyle(col), cr = col.getBoundingClientRect();
      const e = { left: cr.left + parseFloat(cs.paddingLeft), right: cr.right - parseFloat(cs.paddingRight), width: col.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
      let from = 0, to = e.width;
      if (main && page) {
        const m = main.getBoundingClientRect(), ps = getComputedStyle(page);
        let l = m.left + parseFloat(ps.paddingLeft), r = m.right - parseFloat(ps.paddingRight);
        const rail = page.querySelector<HTMLElement>('.docs__toc');
        if (rail && rail.getClientRects().length) {
          const t = rail.getBoundingClientRect(), gap = parseFloat(ps.columnGap) || 0;
          if (t.left >= e.right) r = Math.min(r, t.left - gap); else if (t.right <= e.left) l = Math.max(l, t.right + gap);
        }
        from = Math.min(0, Math.ceil(l - e.left)); to = Math.max(e.width, Math.floor(r - e.left));
      }
      setSizes({ chat: [Math.round(el.offsetWidth), Math.round(el.offsetHeight)], ex: Math.round(e.width), room: Math.round(to - from), from, to, rtl: getComputedStyle(col).direction === 'rtl' });   /* the column's: it places a block wider than it */
    };
    const ro = new ResizeObserver(read);
    for (const x of [el, col, main]) if (x) ro.observe(x);
    /* a change of direction mirrors the page without resizing anything: measured again */
    const mo = new MutationObserver(read);
    for (let x: Element | null = ex; x; x = x.parentElement) mo.observe(x, { attributes: true, attributeFilter: ['dir'] });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, []);
  /* the width as laid out: the one set, within the room as it is now (a window that narrowed since, the sidebar back) */
  const w = size.w === undefined ? undefined : sizes ? Math.max(Math.min(280, sizes.ex), Math.min(size.w, sizes.room)) : size.w;
  /* where a conversation `v` wide sits, from the column's left (physical): at the column's start up to its width;
     wider, centred on it and kept inside the room (a rail on one side pushes it the other way) */
  const leftOf = (v: number) => !sizes ? 0 : v > sizes.ex ? Math.min(Math.max((sizes.ex - v) / 2, sizes.from), sizes.to - v) : sizes.rtl ? sizes.ex - v : 0;
  const over = w !== undefined && !!sizes && w > sizes.ex;
  /* its shift from where it would sit (the column's start: the left in left to right, the right in right to left) */
  const shift = over && w !== undefined && sizes ? Math.round(leftOf(w) - (sizes.rtl ? sizes.ex - w : 0)) : 0;
  /* the width for the grip's edge taken `dx` px: the edge follows the pointer 1:1, whether the width grows from the
     column's start or, past the column, on both sides at once (each edge half as far) or one (against a bound) */
  const widthFromDrag = (w0: number, dx: number) => {
    if (!sizes) return w0;
    const { ex, from, to, rtl } = sizes, l0 = leftOf(w0);
    if (!rtl) {
      const end = Math.min(to, l0 + w0 + dx);
      if (end <= ex) return end;
      const c = 2 * end - ex;
      return (ex - c) / 2 >= from ? c : end - from;
    }
    const start = Math.max(from, l0 + dx);
    if (start >= 0) return ex - start;
    const c = ex - 2 * start;
    return (ex + c) / 2 <= to ? c : to - start;
  };
  /* the panel beside: a page of 840 px or more while the conversation takes its column's width; with a width set by
     its grip, wherever the panel fits beside it (16 px apart, 320 wide) */
  const side = w === undefined ? roomy : !sizes || sizes.ex - w - 16 >= 320;
  const wide = side && !full;
  const shown = sizes?.chat ?? null;
  const ids = { chat: useId(), widths: useId() };
  /* full screen: the message column and the composer each at most this wide (a docs tool, from the header); the
     defaults are the example's own (768 px, as a chat app's reading column) */
  const FULL = { msg: 768, input: 768 };
  const [fullW, setFullW] = useState(FULL);
  const [widthsOpen, setWidthsOpen] = useState(false), [widthsBtn, setWidthsBtn] = useState<HTMLButtonElement | null>(null);
  /* the widest a column may be (roughly the chat's width less 16 px padding on each side), on the sliders' 8 px grid, so
     the pointer reaches what End does; below 480 px there is no choice to make (a phone), so the tool is not offered */
  const most = 320 + Math.max(0, Math.floor(((sizes?.chat[0] ?? 1280) - 32 - 320) / 8) * 8), widths = full && most >= 480;
  /* the focus lost as the tool goes (the window narrowed): to the Full screen button, the page's other controls being
     inert in full screen. Lost: nowhere (the body) once the tool is gone, the tool having held it last (WebKit and
     Firefox blur the popover's control as it hides, before it is taken out; Chromium as it is taken out) */
  const widthsBlur = useRef<number | null>(null), hadWidths = useRef(false);
  useEffect(() => {
    const had = hadWidths.current;
    hadWidths.current = widths;
    if (widths) return;
    setWidthsOpen(false);
    /* only as the tool goes (not on the page's first render, nor leaving full screen by its own button) */
    const lost = !document.activeElement || document.activeElement === document.body, last = widthsBlur.current;
    widthsBlur.current = null;
    if (had && lost && last !== null && performance.now() - last < 1000) chat.current?.querySelector<HTMLElement>('[data-full-button]')?.focus();
  }, [widths]);
  const trackFocus = { onBlur: () => { widthsBlur.current = performance.now(); } };
  const panelHead = useRef<HTMLHeadingElement>(null), usageButton = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (wide) setUsageOpen(false); }, [wide]);
  /* the control that held the focus went at the breakpoint (the sheet, the Usage button, the panel's heading): the
     focus goes to what replaced it rather than falling to the page. Full screen keeps the sheet on both sides of the
     breakpoint, and entering or leaving it keeps the focus on its button */
  useEffect(() => {
    if (wasSide.current === side) return;
    wasSide.current = side;
    if (full) return;
    const doc = root.current?.ownerDocument, at = doc?.activeElement;
    if (at && at !== doc.body) return;
    (side ? panelHead.current : usageButton.current)?.focus();
  }, [side, full]);

  /* ---- answers, one at a time: thinking (by model), then a word at a time; Stop ends it where it is */
  const active = useRef<string | null>(null);
  const stop = useCallback((state: 'stopped' | 'error' = 'stopped') => {
    const id = active.current;
    if (!id) return;
    active.current = null;
    setTurns((xs) => xs.map((x) => (x.id === id && x.speaker === 'assistant' ? { ...x, state, endedAt: x.endedAt ?? (x.startedAt ? Date.now() : undefined) } : x)));
  }, []);
  const stream = useCallback((id: string, topic: Topic) => {
    const tick = () => later(() => {
      if (active.current !== id) return;
      const turn = live.current.turns.find((x): x is AnswerTurn => x.id === id && x.speaker === 'assistant');
      if (!turn) return;
      const total = words(ANSWERS[topic].text[live.current.lang]).length, shown = Math.min(total, turn.shown + 1);
      patch(id, { shown, state: shown === total ? 'done' : 'streaming' });
      if (shown === total) active.current = null; else tick();
    }, 45);
    tick();
  }, [later, patch]);
  /* `history`: the turns the request carries (for its input tokens); `at`: an answer to replace in place */
  const answer = useCallback((topic: Topic, history: Turn[], at?: string) => {
    /* a new request ends the one in progress (a Retry pressed while another answer streams) */
    stop();
    const m = live.current.model, l = live.current.lang;
    const id = `a${n.current++}`, think = MODELS[m].think, startedAt = Date.now();
    const input = SYSTEM_TOKENS + history.reduce((sum, x) => sum + turnTokens(x, l), 0);
    const turn: AnswerTurn = { id, speaker: 'assistant', topic, model: m, shown: 0, state: think ? 'thinking' : 'streaming', startedAt: think ? startedAt : undefined, input };
    active.current = id;
    setLatest(id);
    setTurns((xs) => (at ? xs.map((x) => (x.id === at ? turn : x)) : [...xs, turn]));
    if (!think) { stream(id, topic); return; }
    later(() => {
      if (active.current !== id) return;
      patch(id, { state: 'streaming', endedAt: Date.now() });
      stream(id, topic);
    }, think);
  }, [later, patch, stop, stream]);

  /* ---- sending: the message is handed off, then either sent (and answered) or not sent */
  const deliver = useCallback((id: string, text: string) => {
    later(() => {
      const { sim: s, turns: xs, lang: l, hourly: h } = live.current;
      const turn = xs.find((x): x is UserTurn => x.id === id && x.speaker === 'user');
      if (!turn) return;
      /* offline, at the limit, or a first try while sends fail: not sent, with Retry */
      if (s === 'offline' || s === 'limited' || (s === 'error' && turn.tries === 1)) {
        patch(id, { status: 'failed' });
        setNotice((v) => ({ n: (v?.n ?? 0) + 1, text: l === 'ko' ? '메시지를 보내지 못했습니다' : 'Message not sent' }));
        return;
      }
      patch(id, { status: 'sent' });
      setHourly(h + 1);
      if (h + 1 >= HOURLY) setSim('limited');
      const at = xs.indexOf(turn);
      answer(topicOf(text, l), [...xs.slice(0, at), { ...turn, status: 'sent' }]);
    }, 500);
  }, [answer, later, patch, setSim]);
  /* a typed message takes the finished files with it; files still uploading or failed stay in the tray */
  const send = (text: string, files = true) => {
    const id = `u${n.current++}`;
    const ready = files ? uploads.filter((u) => !u.failed && u.progress >= 1) : [];
    setTurns((xs) => [...xs, { id, speaker: 'user', text, files: ready.map(({ id: fid, name, bytes, mimeType, tokens }) => ({ id: fid, name, bytes, mimeType, tokens })), status: 'sending', tries: 1 }]);
    if (files) { setUploads((xs) => xs.filter((u) => !ready.includes(u))); setDraft(''); }
    deliver(id, text);
  };
  const retry = useCallback((id: string) => {
    const turn = live.current.turns.find((x): x is UserTurn => x.id === id && x.speaker === 'user');
    if (!turn) return;
    /* sent again, it goes to the end of the conversation, where its answer will be */
    setTurns((xs) => [...xs.filter((x) => x.id !== id), { ...turn, status: 'sending', tries: turn.tries + 1 }]);
    deliver(id, turn.text);
  }, [deliver]);
  /* an answer cut off by the connection, asked for again in its place */
  const regenerate = useCallback((id: string) => {
    const xs = live.current.turns, turn = xs.find((x): x is AnswerTurn => x.id === id && x.speaker === 'assistant');
    if (!turn) return;
    /* the cut attempt was paid for: its usage stays counted */
    const l = live.current.lang, used = attemptUsage(turn, l);
    setSpent((v) => ({ input: v.input + used.input, output: v.output + used.output, cost: v.cost + used.cost }));
    answer(turn.topic, xs.slice(0, xs.indexOf(turn)), id);
    /* its button goes with it: the focus goes to the field */
    field.current?.focus();
  }, [answer]);
  /* a suggestion is a message of its own: it leaves the draft and the tray as they are (and none is offered while
     sending is blocked or an answer is coming) */
  const suggest = (topic: Exclude<Topic, 'other'>) => { send(QUESTIONS[topic][lang], false); field.current?.focus(); };
  const reset = () => { stop(); setTurns([]); setLatest(null); setSpent({ input: 0, output: 0, cost: 0 }); };

  /* ---- uploads: four steps to done; offline, the upload fails and can be retried */
  const gone = useRef(new Set<number>());
  const step = useCallback((id: number, p: number) => later(() => {
    if (gone.current.has(id)) return;
    if (live.current.sim === 'offline') { setUploads((xs) => xs.map((u) => (u.id === id ? { ...u, failed: true } : u))); return; }
    setUploads((xs) => xs.map((u) => (u.id === id ? { ...u, progress: p } : u)));
    if (p < 1) step(id, Math.min(1, p + 0.25));
  }, 350), [later]);
  const attach = (files: SentFile[]) => {
    const added = files.map((f) => ({ ...f, id: n.current++, progress: 0, failed: false }));
    setUploads((xs) => [...xs, ...added]);
    for (const u of added) step(u.id, 0.25);
  };
  const sample = useRef(0);
  const dropUpload = (id: number) => { gone.current.add(id); setUploads((xs) => xs.filter((u) => u.id !== id)); };
  const retryUpload = (id: number) => { setUploads((xs) => xs.map((u) => (u.id === id ? { ...u, failed: false, progress: 0 } : u))); step(id, 0.25); };

  /* ---- the simulated state: offline cuts an answer off and coming back says so; the limit counts down to its reset,
     and the count starts again when it has passed (or the reader leaves the state) */
  const prevSim = useRef(sim);
  const resetAt = useMemo(() => (sim === 'limited' ? Date.now() + RESET_MIN * 60_000 : 0), [sim]);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const was = prevSim.current;
    prevSim.current = sim;
    if (sim === 'offline') stop('error');
    if (was === 'offline' && sim !== 'offline') toast({ title: t({ en: 'Back online', ko: '다시 연결되었습니다' }), tone: 'success' });
    if (was === 'limited' && sim !== 'limited') setHourly(0);
    if (sim !== 'limited') return;
    setNow(Date.now());
    const id = setInterval(() => {
      if (Date.now() < resetAt) { setNow(Date.now()); return; }
      setSim('normal');
      toast({ title: t({ en: 'You can send again', ko: '다시 보낼 수 있습니다' }), tone: 'success' });
    }, 15_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim]);
  const minutesLeft = Math.max(1, Math.ceil((resetAt - Math.max(now, resetAt - RESET_MIN * 60_000)) / 60_000));
  const inMinutes = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(minutesLeft, 'minute');
  const resetClock = new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(resetAt || now);

  /* ---- what the conversation is doing, for the composer's one button and the one status region */
  const last = [...turns].reverse().find((x): x is AnswerTurn => x.speaker === 'assistant');
  const current = turns.find((x): x is AnswerTurn => x.speaker === 'assistant' && x.id === latest);
  const answering = turns.some((x) => x.speaker === 'assistant' && (x.state === 'thinking' || x.state === 'streaming'));
  const handing = turns.some((x) => x.speaker === 'user' && x.status === 'sending');
  /* one request at a time: Retry and Try again are offered only when nothing is on its way and sending is possible */
  const canRequest = !blocked && !answering && !handing;
  const uploading = uploads.some((u) => !u.failed && u.progress < 1);
  /* the 10 MB a message may carry: shown on the ledge, kept to with the reason */
  const attached = uploads.filter((u) => !u.failed).reduce((n, u) => n + u.bytes, 0);
  const reason = sim === 'offline'
    ? t({ en: 'You are offline. You can send once the connection is back.', ko: '오프라인 상태입니다. 다시 연결되면 보낼 수 있습니다.' })
    : sim === 'limited'
      ? t({ en: `You have reached the hourly message limit. You can send again ${inMinutes}, at ${resetClock}.`, ko: `시간당 메시지 한도에 도달했습니다. ${inMinutes}(${resetClock})에 다시 보낼 수 있습니다.` })
      : attached > LIMIT ? t({ en: 'The files are over the 10 MB a message can carry. Remove one to send.', ko: '파일이 메시지 하나에 담을 수 있는 10MB를 넘었습니다. 하나를 빼야 보낼 수 있습니다.' })
      : uploading ? t({ en: 'Wait for the files to finish uploading.', ko: '파일 업로드가 끝날 때까지 기다려 주세요.' }) : undefined;

  /* ---- usage, worked out from the conversation */
  const usage = useMemo(() => {
    let { input, output, cost } = spent;
    for (const x of turns) {
      if (x.speaker !== 'assistant') continue;
      const u = attemptUsage(x, lang);
      input += u.input; output += u.output; cost += u.cost;
    }
    const context = SYSTEM_TOKENS + turns.reduce((sum, x) => sum + turnTokens(x, lang), 0);
    return { input, output, cost, context, sent: sim === 'limited' ? HOURLY : Math.min(HOURLY, hourly) };
  }, [turns, lang, sim, hourly, spent]);

  /* ---- one message: the list draws it again only when it or this function changes */
  const handlers = useRef({ retry, regenerate });
  handlers.current = { retry, regenerate };
  const renderItem = useCallback((x: Turn) => {
    if (x.speaker === 'system') return <Message speaker="system">{x.text[lang]}</Message>;
    if (x.speaker === 'user') {
      return (
        <Message speaker="user" status={x.status} onRetry={canRequest ? () => handlers.current.retry(x.id) : undefined}
          meta={x.files.length > 0 ? <span className="cx-files">{x.files.map((f) => <AttachmentCard key={f.id} name={f.name} bytes={f.bytes} mimeType={f.mimeType} />)}</span> : undefined}>
          {x.text}
        </Message>
      );
    }
    return <Answer turn={x} lang={lang} onRegenerate={canRequest ? () => handlers.current.regenerate(x.id) : undefined} />;
  }, [lang, canRequest]);

  const next = !blocked && !answering && !handing && last && last.state === 'done' && turns[turns.length - 1] === last ? ANSWERS[last.topic].next : [];
  const chips = (topics: Exclude<Topic, 'other'>[]) => topics.map((k) => (
    <Chip key={k} onClick={() => suggest(k)}>{QUESTIONS[k][lang]}</Chip>
  ));

  /* the parts, placed in flow (the composer under the list) or floating over the list's bottom (ComposerDock) */
  const content = turns.length === 0 ? (
    <div className="cx__empty">
      <EmptyState icon={<Sprout />} title={t({ en: 'Ask about your balcony garden', ko: '베란다 텃밭에 대해 물어보세요' })}
        description={blocked ? undefined : t({ en: 'Start with a suggestion, or write your own question.', ko: '추천 질문으로 시작하거나 직접 질문을 써 보세요.' })}
        actions={blocked ? undefined : <div className="cx__chips" role="group" aria-label={t({ en: 'Suggestions', ko: '추천 질문' })} data-suggestions="">{chips(FIRST as Exclude<Topic, 'other'>[])}</div>} />
    </div>
  ) : (
    <MessageList className="cx__list" items={turns} itemKey={(x) => x.id} renderItem={renderItem}
      aria-label={t({ en: 'Balcony garden conversation', ko: '베란다 텃밭 대화' })} />
  );
  const nextChips = next.length > 0 && (
    <div className="cx__chips cx__chips--next" role="group" aria-label={t({ en: 'Follow-up suggestions', ko: '이어서 물어볼 질문' })} data-suggestions="next">
      {chips(next as Exclude<Topic, 'other'>[])}
    </div>
  );
  const dockNotice = (
    <Text variant="footnote" tone="secondary" className="cx__dock-note">
      {t({ en: 'The assistant can be wrong. Check before you spray or feed.', ko: '어시스턴트도 틀릴 수 있습니다. 약을 치거나 비료를 주기 전에 확인하세요.' })}
    </Text>
  );
  const composer = (
    <Composer ref={field} layout={inline ? 'inline' : 'stacked'}
      placeholder={t({ en: 'Ask about your plants', ko: '작물에 대해 물어보세요' })}
      status={handing ? 'sending' : answering ? 'streaming' : 'idle'}
      onStop={() => stop()}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onSend={(text) => send(text)}
      blockedReason={reason}
      onAttach={() => { attach([SAMPLES[sample.current % SAMPLES.length]]); sample.current++; }}
      onFiles={(files) => attach(files.map((f) => ({ name: f.name, bytes: f.size, mimeType: f.type, tokens: Math.ceil(f.size / 400) })))}
      hasSendableAttachments={uploads.some((u) => !u.failed && u.progress >= 1) && !uploading}
      attachmentsLimit={{ used: attached, max: LIMIT }}
      attachments={uploads.length > 0 && uploads.map((u) => (
        <AttachmentCard key={u.id} name={u.name} bytes={u.bytes} mimeType={u.mimeType}
          status={u.failed ? 'error' : u.progress < 1 ? 'uploading' : 'done'} progress={u.progress}
          error={u.failed ? t({ en: 'Upload failed: offline', ko: '업로드 실패: 오프라인' }) : undefined}
          onCancel={() => dropUpload(u.id)} onRemove={() => dropUpload(u.id)} onRetry={() => retryUpload(u.id)} />
      ))}
      leading={
        <Chip ref={setModelChip} icon={<Cpu />} aria-haspopup="menu" aria-expanded={modelOpen} onClick={() => setModelOpen((v) => !v)}>
          {MODELS[model].name[lang]}
        </Chip>
      } />
  );

  const usagePanel = <UsagePanel usage={usage} model={model} limited={sim === 'limited'} inMinutes={inMinutes} />;
  return (
    <>
    <div className="cx-sim cx-size">
      <Text variant="subhead" tone="secondary" as="span">{t({ en: 'Size', ko: '크기' })}</Text>
      <Text variant="subhead" as="span" className="cx-size__now" data-size="" dir="ltr">{shown ? `${shown[0]} × ${shown[1]} px` : ''}</Text>
      {/* never disabled: a focused button that disables itself drops the focus to the page */}
      <Button size="sm" variant="plain" startIcon={<RotateCcw />} onClick={() => setSize({})} data-size-reset="">
        {t({ en: 'Reset size', ko: '크기 초기화' })}
      </Button>
    </div>
    <Text variant="footnote" tone="secondary" className="cx-sim__note">
      <L en="Drag the grips on the conversation's side and bottom edges, or focus one and use the arrow keys, to set its width and height and see the list and the composer follow. Where the usage panel no longer fits beside it, the panel folds into a button."
        ko="대화 옆 가장자리와 아래 가장자리의 손잡이를 끌거나, 손잡이에 포커스를 두고 방향키를 누르면 대화의 폭과 높이가 바뀌어 목록과 입력란이 어떻게 따라가는지 볼 수 있습니다. 사용량 패널이 옆에 들어갈 자리가 없으면 패널은 버튼으로 접힙니다." />
    </Text>
    <div className="cx" ref={root} data-demo="conversation-example" data-wide={wide ? '' : undefined}
      data-sized={size.w !== undefined ? '' : undefined} data-over={over ? '' : undefined}
      style={w !== undefined ? { '--cx-w': `${w}px`, '--cx-shift': `${shift}px` } as CSSProperties : undefined}>
      {/* one status region for the answers and one for what happens to a sent message, outside the list */}
      <StreamStatus state={current ? streamState(current.state) : 'idle'} answerId={current?.id} />
      <div role="status" className="sg-visually-hidden" data-notice="">{notice && <span key={notice.n}>{notice.text}</span>}</div>
      <div className="cx__frame">
      <div className="cx__chat" ref={chat} id={ids.chat} data-full={full ? '' : undefined}
        data-sized={size.h !== undefined ? '' : undefined}
        style={{ ...(size.h !== undefined ? { '--cx-h': `${size.h}px` } : {}), '--cx-full-msg': `${fullW.msg}px`, '--cx-full-input': `${fullW.input}px` } as CSSProperties}>
        <header className="cx__head">
          <Text variant="headline" as="h2" className="cx__title">{t({ en: 'Balcony garden', ko: '베란다 텃밭' })}</Text>
          {!wide && (
            <Button ref={usageButton} size="sm" variant="plain" startIcon={<Gauge />} onClick={() => setUsageOpen(true)} data-usage-button="">
              {t({ en: 'Usage', ko: '사용량' })}
            </Button>
          )}
          <IconButton size="sm" variant="plain" icon={<Link2 />} label={t({ en: 'Copy link', ko: '링크 복사' })} onClick={() => {
            navigator.clipboard.writeText('https://example.com/c/balcony-garden').then(
              () => toast({ title: t({ en: 'Link copied', ko: '링크를 복사했습니다' }), tone: 'success' }),
              () => toast({ title: t({ en: 'Could not copy the link', ko: '링크를 복사하지 못했습니다' }), tone: 'danger' }),
            );
          }} />
          <IconButton size="sm" variant="plain" icon={<SquarePen />} label={t({ en: 'New conversation', ko: '새 대화' })} onClick={reset} disabled={turns.length === 0} />
          {widths && (
            <IconButton ref={setWidthsBtn} size="sm" variant="plain" icon={<SlidersHorizontal />} label={t({ en: 'Column widths', ko: '컬럼 폭' })}
              aria-haspopup="dialog" aria-expanded={widthsOpen} onClick={() => setWidthsOpen((v) => !v)} data-widths-button="" {...trackFocus} />
          )}
          <IconButton size="sm" variant="plain" icon={full ? <Minimize2 /> : <Maximize2 />} label={t({ en: 'Full screen', ko: '전체 화면' })}
            aria-pressed={full} onClick={toggleFull} data-full-button="" />
        </header>
        {widths && (
          <Popover open={widthsOpen} onClose={() => setWidthsOpen(false)} anchor={widthsBtn} placement="bottom-end" width={300} aria-labelledby={ids.widths}>
            <div className="cx-widths" data-widths="" {...trackFocus}>
              <Text id={ids.widths} variant="headline">{t({ en: 'Column widths', ko: '컬럼 폭' })}</Text>
              <Text variant="footnote" tone="secondary">{t({ en: 'Maximum widths in full screen; each shrinks to fit a narrower window.', ko: '전체 화면에서의 최대 폭입니다. 창이 더 좁으면 창에 맞춰 줄어듭니다.' })}</Text>
              {([['msg', { en: 'Messages', ko: '메시지' }], ['input', { en: 'Composer', ko: '입력란' }]] as const).map(([k, name]) => {
                /* the value, capped at the widest the window allows */
                const now = Math.min(fullW[k], most);
                return (
                  <div key={k} className="cx-widths__row">
                    <div className="label-row"><Text variant="subhead">{t(name)}</Text><Text variant="subhead" tone="secondary" className="cx-widths__value" dir="ltr">{now} px</Text></div>
                    <Slider aria-label={t(name)} min={320} max={most} step={8} value={now}
                      onChange={(v) => setFullW((x) => ({ ...x, [k]: v }))} format={(v) => `${v} px`} showValue={false} data-width={k} />
                  </div>
                );
              })}
              <Button size="sm" variant="plain" startIcon={<RotateCcw />} onClick={() => setFullW(FULL)} data-widths-reset="">{t({ en: 'Reset widths', ko: '폭 초기화' })}</Button>
            </div>
          </Popover>
        )}
        {sim === 'offline' && (
          <div className="cx__notice"><Banner tone="warning" live title={t({ en: 'You are offline', ko: '오프라인 상태입니다' })}>
            {t({ en: 'Your draft is kept. Messages can be sent once the connection is back.', ko: '쓰던 메시지는 그대로 남습니다. 다시 연결되면 보낼 수 있습니다.' })}
          </Banner></div>
        )}
        {sim === 'limited' && (
          <div className="cx__notice"><Banner tone="warning" live title={t({ en: 'Hourly message limit reached', ko: '시간당 메시지 한도에 도달했습니다' })}>
            {t({ en: `You have sent ${HOURLY} messages this hour. You can send again ${inMinutes}, at ${resetClock}.`, ko: `최근 1시간 동안 메시지를 ${HOURLY}개 보냈습니다. ${inMinutes}(${resetClock})에 다시 보낼 수 있습니다.` })}
          </Banner></div>
        )}
        {floating ? (
          <ComposerDock className="cx__dock" composer={composer} above={nextChips} below={dockNotice}>
            {content}
          </ComposerDock>
        ) : (<>
          {content}
          <div className="cx__foot">
            {nextChips}
            {composer}
          </div>
        </>)}
        <Menu open={modelOpen} onClose={() => setModelOpen(false)} anchor={modelChip} aria-label={t({ en: 'Model', ko: '모델' })}>
          <MenuRadioGroup value={model} onChange={(v) => {
            const m = v as Model;
            if (turns.length > 0) setTurns((xs) => [...xs, { id: `s${n.current++}`, speaker: 'system', text: { en: `Switched to the ${MODELS[m].name.en} model`, ko: `${MODELS[m].name.ko} 모델로 바꿨습니다` } }]);
            setModel(m);
          }}>
            {(Object.keys(MODELS) as Model[]).map((m) => <MenuItem key={m} value={m}>{MODELS[m].name[lang]}</MenuItem>)}
          </MenuRadioGroup>
        </Menu>
      </div>
      {!full && <>
        <SizeGrip axis="width" className="cx__grip cx__grip--w" label={t({ en: 'Conversation width', ko: '대화 폭' })} controls={ids.chat}
          bounds={sizes ? { now: sizes.chat[0], lo: Math.min(280, sizes.ex), hi: sizes.room } : null} set={(v) => setSize((x) => ({ ...x, w: v }))} drag={widthFromDrag} />
        <SizeGrip axis="height" className="cx__grip cx__grip--h" label={t({ en: 'Conversation height', ko: '대화 높이' })} controls={ids.chat}
          bounds={sizes ? { now: sizes.chat[1], lo: 320, hi: 1200 } : null} set={(h) => setSize((x) => ({ ...x, h }))} />
      </>}
      </div>
      {wide ? (
        <aside className="cx__usage" aria-labelledby="cx-usage-title" data-usage="">
          <Text ref={panelHead} variant="headline" as="h2" id="cx-usage-title" tabIndex={-1}>{t({ en: 'Usage', ko: '사용량' })}</Text>
          {usagePanel}
        </aside>
      ) : (
        <Sheet open={usageOpen} onClose={() => setUsageOpen(false)} title={t({ en: 'Usage', ko: '사용량' })}
          trailing={<Button size="sm" variant="plain" onClick={() => setUsageOpen(false)}>{t({ en: 'Done', ko: '완료' })}</Button>}>
          <div className="cx__sheet" data-usage="">{usagePanel}</div>
        </Sheet>
      )}
    </div>
    </>
  );
}

/* what one answer used: the request it carried, the words it wrote, and their price */
function attemptUsage(x: AnswerTurn, lang: Lang) {
  if (x.state === 'thinking') return { input: 0, output: 0, cost: 0 };
  const output = tokensOf(words(ANSWERS[x.topic].text[lang]).slice(0, x.shown).join(''), lang);
  return { input: x.input, output, cost: (x.input * MODELS[x.model].price[0] + output * MODELS[x.model].price[1]) / 1e6 };
}

/* the tokens a turn adds to the context: its text and its files */
function turnTokens(x: Turn, lang: Lang) {
  if (x.speaker === 'system') return 0;
  if (x.speaker === 'user') return x.status === 'sent' ? tokensOf(x.text, lang) + x.files.reduce((s, f) => s + f.tokens, 0) : 0;
  return tokensOf(words(ANSWERS[x.topic].text[lang]).slice(0, x.shown).join(''), lang);
}

/* ---------------------------------------------------------------- an answer */
function Answer({ turn, lang, onRegenerate }: { turn: AnswerTurn; lang: Lang; onRegenerate?: () => void }) {
  const t = useT();
  const a = ANSWERS[turn.topic];
  const text = words(a.text[lang]).slice(0, turn.shown).join('');
  const writing = turn.state === 'streaming';
  const paras = text.split(/\n\n/);
  const ended = turn.state === 'done' || turn.state === 'stopped' || turn.state === 'error';
  const meta = turn.state === 'stopped' ? t({ en: 'Stopped', ko: '중지됨' })
    : turn.state === 'error' ? t({ en: 'Interrupted: the connection was lost', ko: '연결이 끊겨 중단됨' }) : undefined;
  return (
    <Message speaker="assistant" author={t({ en: 'Garden assistant', ko: '텃밭 어시스턴트' })} meta={meta}
      actions={ended ? <>
        {text && <MessageCopyButton copyText={text} />}
        {turn.state === 'error' && onRegenerate && <IconButton size="sm" variant="plain" icon={<RotateCcw />} label={t({ en: 'Try again', ko: '다시 시도' })} onClick={onRegenerate} />}
      </> : undefined}>
      <div className="cx-answer">
        {turn.startedAt !== undefined && (
          <Thinking active={turn.state === 'thinking'} startedAt={turn.startedAt} endedAt={turn.endedAt}>
            <Text variant="subhead" tone="secondary">{a.thought[lang]}</Text>
          </Thinking>
        )}
        {(writing || text) && (
          <Prose className="cx-answer__text">
            {paras.map((p, i) => (
              <p key={i}>{p}{writing && i === paras.length - 1 && <StreamingCaret />}</p>
            ))}
          </Prose>
        )}
        {turn.topic === 'water' && turn.state === 'done' && <PlanFile lang={lang} id={`${turn.id}-plan`} />}
      </div>
    </Message>
  );
}

/* the file an answer made, with a preview that opens in place */
function PlanFile({ lang, id }: { lang: Lang; id: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cx-file">
      <AttachmentCard name={PLAN_FILE[lang]} mimeType="text/csv" bytes={1_840} onOpen={() => setOpen((v) => !v)} expanded={open} controls={id} />
      <div id={id} hidden={!open}>
        {open && <KeyValueList density="compact" items={PLAN.map(([k, v], i) => ({ id: String(i), label: k[lang], value: v[lang] }))} />}
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- usage */
function UsagePanel({ usage, model, limited, inMinutes }: { usage: { input: number; output: number; cost: number; context: number; sent: number }; model: Model; limited: boolean; inMinutes: string }) {
  const t = useT(), lang = useLang(), locale = useLocale();
  const num = new Intl.NumberFormat(locale);
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 });
  const size = MODELS[model].window, left = Math.max(0, size - usage.context);
  const rows: { id: string; label: string; value: ReactNode }[] = [
    { id: 'model', label: t({ en: 'Model', ko: '모델' }), value: MODELS[model].name[lang] },
    { id: 'in', label: t({ en: 'Input tokens', ko: '입력 토큰' }), value: num.format(usage.input) },
    { id: 'out', label: t({ en: 'Output tokens', ko: '출력 토큰' }), value: num.format(usage.output) },
    { id: 'cost', label: t({ en: 'Cost', ko: '비용' }), value: usd.format(usage.cost) },
  ];
  return (
    <div className="cx-usage">
      <Meter label={t({ en: 'Context used', ko: '사용한 컨텍스트' })} value={usage.context} max={size} high={size * 0.8} optimum={0}
        status={t({ en: `${num.format(left)} of ${num.format(size)} tokens left`, ko: `${num.format(size)} 토큰 중 ${num.format(left)} 토큰 남음` })} />
      <Meter label={t({ en: 'Messages this hour', ko: '최근 1시간 메시지' })} value={usage.sent} max={HOURLY} high={HOURLY * 0.9} optimum={0}
        format={(v) => `${num.format(v)} / ${num.format(HOURLY)}`}
        valueText={t({ en: `${num.format(usage.sent)} of ${num.format(HOURLY)}`, ko: `${num.format(HOURLY)}개 중 ${num.format(usage.sent)}개` })}
        tone={limited ? 'danger' : undefined}
        status={limited ? t({ en: `Resets ${inMinutes}`, ko: `${inMinutes} 초기화` }) : t({ en: `${num.format(HOURLY - usage.sent)} left`, ko: `${num.format(HOURLY - usage.sent)}개 남음` })} />
      <KeyValueList density="compact" plain items={rows} />
      <Text variant="footnote" tone="secondary">{t({ en: 'Token counts and prices are made up.', ko: '토큰 수와 가격은 지어낸 값입니다.' })}</Text>
    </div>
  );
}
