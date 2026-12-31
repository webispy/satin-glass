/* An agent workspace example (#30): a made-up agent at work on a made-up recipe site, put together only from the
   library's parts. The shell an agent app tends to need: a list of conversations in a sidebar, the open conversation,
   an inspector beside it that can be resized or collapsed (SplitView), and a status bar along the bottom. When the
   workspace has less room, the sidebar moves into a drawer behind a button in the app bar first; with less still, the
   inspector opens as a sheet. The agent's run is scripted: its plan advances and its log grows on a timer, and a
   message sent gets a fixed reply. Every name and number is made up. */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  ComposerDock, SegmentedControl, Text,
  AppBar, Button, CodeBlock, Composer, Drawer, EmptyState, IconButton, LogView, Menu, MenuItem, MenuRadioGroup, Message, MessageList, Prose,
  Sidebar, SidebarItem, SidebarSection, SplitView, StatusBar, StatusButton, StatusDot, StatusItem, Tabs, TaskItem, TaskList, ToolCall,
  useSplitView, useToast,
} from '@satin-glass/react';
import { Bot, Cpu, ListChecks, Maximize2, Menu as MenuIcon, Minimize2, PanelRightClose, PanelRightOpen, Plus, SquarePen } from 'lucide-react';
import { Page, PageSource, useFullScreen } from '../shared';
import { L, useLang, useT, type Lang, type Pair } from '../i18n';

/* ---------------------------------------------------------------- the made-up run */
type Status = 'done' | 'running' | 'waiting' | undefined;
const STEPS: { key: string; title: Pair; files?: Pair }[] = [
  { key: 'read', title: { en: 'Read how recipes store amounts', ko: '레시피 분량 저장 방식 살펴보기' } },
  { key: 'convert', title: { en: 'Write the unit conversion', ko: '단위 변환 코드 작성' }, files: { en: '2 files', ko: '파일 2개' } },
  { key: 'switch', title: { en: 'Add a unit switch to the recipe page', ko: '레시피 페이지에 단위 전환 스위치 추가' } },
  { key: 'test', title: { en: 'Run the tests', ko: '테스트 실행' } },
  { key: 'ask', title: { en: 'Ask before opening a pull request', ko: 'PR을 열기 전에 확인받기' } },
];
/* the log, one line per tick, by step: commands, paths and output as they are; the agent's own notes in both languages */
const LOG: Record<string, (string | Pair)[]> = {
  read: ['$ rg "amount" src/recipes', 'src/recipes/model.ts:12  amount: number', 'src/recipes/model.ts:13  unit: "g" | "ml" | "cup" | "tbsp"',
    { en: 'read 14 recipes with 4 units', ko: '레시피 14개, 단위 4가지 확인' }],
  convert: ['edit src/units/convert.ts (+48)', 'edit src/units/convert.test.ts (+31)',
    { en: 'rounding: one decimal place under 10, whole numbers from 10 up', ko: '반올림: 10 미만은 소수점 한 자리, 그 이상은 정수' }],
  switch: ['edit src/pages/recipe.tsx (+22 −4)', { en: 'choice stored in localStorage: units', ko: '선택은 localStorage의 units에 저장' }],
  test: ['$ pnpm test', ' ✓ convert.test.ts (12)', ' ✓ recipe.test.tsx (8)', 'Tests  20 passed (20)'],
  ask: [],
};
const TICK = 1400;
/* the sidebar's width and the split view's breakpoint: as the workspace narrows, the sidebar moves into its drawer
   while the inspector can still sit beside the conversation, and the inspector becomes a sheet after that */
const SIDEBAR = 248, SPLIT = 640;
/* the room around rounded panels, on each side (docs.css): the split view is that much narrower, and so is its
   breakpoint, so the inspector becomes a sheet at the same width of the workspace in both looks */
const PANELS_INSET = 12;
type Panes = 'attached' | 'panels';

type Turn = { id: string; speaker: 'user' | 'assistant'; text: Pair; tools?: boolean; ask?: boolean };
type Conversation = { id: string; title: Pair; when?: Pair; turns: Turn[] };
const UNITS: Turn[] = [
  { id: 'u1', speaker: 'user', text: { en: 'Can recipes show metric or US cups, whichever the reader picks?', ko: '방문자가 선택한 대로 레시피 분량을 미터법이나 미국식 컵으로 보여 줄 수 있을까요?' } },
  { id: 'a1', speaker: 'assistant', tools: true, text: {
    en: 'Yes. Recipes keep one amount and unit each, so I will convert them when the page shows them and leave the stored data as it is. The plan is in the inspector; I will ask you before opening a pull request.',
    ko: '네. 레시피마다 분량과 단위를 하나씩 저장하고 있어서, 저장된 데이터는 그대로 두고 페이지에 보여 줄 때 변환하겠습니다. 계획은 인스펙터에 있고, PR을 열기 전에 먼저 확인받겠습니다.' } },
];
const ASK: Pair = { en: 'The switch works and the 20 tests pass. Shall I open a pull request?', ko: '전환 스위치가 동작하고 테스트 20개가 모두 통과했습니다. PR을 열까요?' };
const WAITING: Pair = { en: 'The agent is waiting for your answer', ko: '에이전트가 답을 기다립니다' };
const REPLY: Pair = { en: 'Noted. I will keep that in mind.', ko: '알겠습니다. 참고하겠습니다.' };
/* the other conversations: finished, with no run of their own */
const past = (id: string, q: Pair, a: Pair): Turn[] => [{ id: `${id}-q`, speaker: 'user', text: q }, { id: `${id}-a`, speaker: 'assistant', text: a }];
const CONVERSATIONS: Conversation[] = [
  { id: 'units', title: { en: 'Metric and US units', ko: '미터법과 미국식 단위' }, turns: UNITS },
  { id: 'search', title: { en: 'Search by ingredient', ko: '재료로 검색' }, when: { en: 'Yesterday', ko: '어제' }, turns: past('search',
    { en: 'Can readers find recipes by an ingredient they have?', ko: '가지고 있는 재료로 레시피를 찾을 수 있게 해 주세요.' },
    { en: 'Done: the search box now matches ingredients as well as titles. Pull request #208 is merged.', ko: '완료했습니다. 이제 검색창에서 제목뿐 아니라 재료로도 찾을 수 있습니다. PR #208은 머지되었습니다.' }) },
  { id: 'print', title: { en: 'A print layout for recipes', ko: '레시피 인쇄 레이아웃' }, when: { en: 'Mon', ko: '월요일' }, turns: past('print',
    { en: 'Recipes print with the menu and the comments. Can they print cleanly?', ko: '레시피를 인쇄하면 메뉴와 댓글까지 나옵니다. 깔끔하게 인쇄되게 할 수 있을까요?' },
    { en: 'A print stylesheet now hides the menu and the comments, and keeps each step on one page. Pull request #205 is merged.', ko: '인쇄용 스타일시트를 추가해 메뉴와 댓글을 숨기고, 각 단계가 페이지 사이에서 끊기지 않게 했습니다. PR #205는 머지되었습니다.' }) },
  { id: 'images', title: { en: 'Smaller photos', ko: '사진 용량 줄이기' }, when: { en: '2 Dec', ko: '12월 2일' }, turns: past('images',
    { en: 'The recipe photos load slowly on phones.', ko: '휴대폰에서 레시피 사진이 느리게 뜹니다.' },
    { en: 'Photos are now served at the size shown, which saves about 70% on a phone. Pull request #201 is merged.', ko: '이제 사진을 보이는 크기로 보내 휴대폰에서 용량을 약 70% 줄였습니다. PR #201은 머지되었습니다.' }) },
];

/* ---------------------------------------------------------------- the page */
export function WorkspaceExample() {
  const t = useT();
  /* where the composer sits, as in the conversation example: under the list, or floating over its bottom (ComposerDock) */
  const [layout, setLayout] = useState<'flow' | 'float'>('flow');
  /* the split view's look: panes on one surface, or two rounded panels */
  const [panes, setPanes] = useState<Panes>('attached');
  return (
    <Page title={t({ en: 'Agent workspace', ko: '에이전트 작업 화면' })} intro={<L
      en="The screen of a made-up agent app, built only from the library's parts: a list of conversations in a sidebar, the open conversation, an inspector beside it that can be resized or collapsed, and a status bar. When the workspace has less room, as on a phone, the sidebar moves into a drawer, and then the inspector into a sheet. Full screen, in the app bar, shows the workspace as an app's screen. The agent's run is scripted, and every name and number is made up."
      ko="라이브러리의 컴포넌트만 조합해 만든 가상 에이전트 앱 화면입니다. 사이드바의 대화 목록, 열린 대화, 크기를 조절하거나 접을 수 있는 인스펙터, 상태 표시줄로 이루어져 있습니다. 휴대폰처럼 작업 화면이 좁아지면 사이드바가 먼저 드로어로, 이어서 인스펙터가 시트로 바뀝니다. 앱 바의 전체 화면 버튼을 누르면 앱 화면처럼 볼 수 있습니다. 에이전트 실행은 미리 짜 둔 것이고, 이름과 숫자는 모두 지어낸 것입니다." />}>
      <div className="ws-layout">
        <div className="ws-layout__item">
          <Text variant="subhead" tone="secondary" as="span" aria-hidden="true">{t({ en: 'Composer', ko: '메시지 입력란' })}</Text>
          <SegmentedControl data-case="composer-layout" aria-label={t({ en: 'Composer', ko: '메시지 입력란' })} value={layout} onChange={setLayout} size="sm" options={[
            { value: 'flow', label: t({ en: 'Under the list', ko: '목록 아래' }), dataAttributes: { 'data-case': 'flow' } },
            { value: 'float', label: t({ en: 'Floating', ko: '떠 있음' }), dataAttributes: { 'data-case': 'float' } },
          ]} />
        </div>
        <div className="ws-layout__item">
          <Text variant="subhead" tone="secondary" as="span" aria-hidden="true">{t({ en: 'Panes', ko: '패널 모양' })}</Text>
          <SegmentedControl data-case="panes" aria-label={t({ en: 'Panes', ko: '패널 모양' })} value={panes} onChange={setPanes} size="sm" options={[
            { value: 'attached', label: t({ en: 'Attached', ko: '붙은 패널' }), dataAttributes: { 'data-case': 'attached' } },
            { value: 'panels', label: t({ en: 'Panels', ko: '둥근 패널' }), dataAttributes: { 'data-case': 'panels' } },
          ]} />
        </div>
      </div>
      <Workspace floating={layout === 'float'} panes={panes} />
      <PageSource file="pages/workspace-example.tsx" />
    </Page>
  );
}

function Workspace({ floating, panes }: { floating: boolean; panes: Panes }) {
  const t = useT(), lang = useLang();
  const toast = useToast();

  /* timers, all cleared when the page goes */
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const later = useCallback((fn: () => void, ms: number) => { const id = setTimeout(() => { timers.current.delete(id); fn(); }, ms); timers.current.add(id); }, []);
  useEffect(() => () => { for (const id of timers.current) clearTimeout(id); }, []);
  const seq = useRef(0);

  /* the conversations, each with its own messages */
  const [conversations, setConversations] = useState(CONVERSATIONS);
  const [current, setCurrent] = useState('units');
  const add = useCallback((id: string, turn: Turn) => setConversations((cs) => cs.map((c) => (c.id === id ? { ...c, turns: [...c.turns, turn] } : c))), []);

  /* the run, in the units conversation: the steps done, when each began and ended, and the log so far */
  const [done, setDone] = useState(0), [lines, setLines] = useState<string[]>([]), [tokens, setTokens] = useState(1_204);
  const [times, setTimes] = useState<{ start?: number; end?: number }[]>(() => STEPS.map((_, i) => (i === 0 ? { start: Date.now() } : {})));
  const cursor = useRef({ step: 0, line: 0 });
  const live = useRef({ lang, modal: false });
  useEffect(() => {
    const id = setInterval(() => {
      const c = cursor.current;
      if (STEPS[c.step].key === 'ask') { clearInterval(id); return; }   /* already waiting (the effect run again) */
      const log = LOG[STEPS[c.step].key];
      if (c.line < log.length) {
        const entry = log[c.line++];
        setLines((xs) => [...xs, typeof entry === 'string' ? entry : entry[live.current.lang]]);
        setTokens((n) => n + 220);
        return;
      }
      const now = Date.now();
      c.step++; c.line = 0;
      setDone(c.step);
      setTimes((ts) => ts.map((x, i) => (i === c.step - 1 ? { ...x, end: now } : i === c.step ? { start: now } : x)));
      /* the last step asks in the conversation, and the run waits for the answer */
      if (STEPS[c.step].key === 'ask') {
        clearInterval(id); add('units', { id: 'ask', speaker: 'assistant', text: ASK, ask: true });
        /* under the drawer or the sheet, the page (the status bar's live item with it) is hidden from assistive
           technology; a toast is not, so the question is said there too */
        if (live.current.modal) toast({ title: WAITING[live.current.lang] });
      }
    }, TICK);
    return () => clearInterval(id);
  }, [add, toast]);
  const statusOf = (i: number): Status => (i < done ? 'done' : i === done ? (STEPS[i].key === 'ask' ? 'waiting' : 'running') : undefined);
  const run = done >= STEPS.length ? 'done' : statusOf(done);

  /* the answer becomes the reader's message, the buttons go, and the focus moves to the composer rather than being
     lost with the button pressed */
  const field = useRef<HTMLTextAreaElement>(null);
  const [answered, setAnswered] = useState(false);
  const answer = (yes: boolean) => {
    const now = Date.now();
    setAnswered(true); setDone(STEPS.length);
    setTimes((ts) => ts.map((x, i) => (i === STEPS.length - 1 ? { ...x, end: now } : x)));
    add('units', { id: 'answer', speaker: 'user', text: yes ? { en: 'Open it', ko: '열어 주세요' } : { en: 'Not yet', ko: '나중에 할게요' } });
    field.current?.focus();
    toast({ title: yes ? t({ en: 'Pull request #212 opened', ko: 'PR #212를 열었습니다' }) : t({ en: 'Left as a branch', ko: '브랜치로 남겨 두었습니다' }) });
  };
  /* a draft per conversation: one left unsent stays with its conversation, not with the composer */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const send = (text: string) => {
    const id = current, n = ++seq.current;
    setDrafts((d) => ({ ...d, [id]: '' }));
    add(id, { id: `s${n}`, speaker: 'user', text: { en: text, ko: text } });
    later(() => add(id, { id: `r${n}`, speaker: 'assistant', text: REPLY }), 700);
  };
  const [drawer, setDrawer] = useState(false);
  const create = () => {
    const id = `new${++seq.current}`;
    setConversations((cs) => [...cs.slice(0, 1), { id, title: { en: 'New conversation', ko: '새 대화' }, when: { en: 'Just now', ko: '방금' }, turns: [] }, ...cs.slice(1)]);
    setCurrent(id); setDrawer(false);
    later(() => field.current?.focus(), 0);
  };

  const [model, setModel] = useState('large'), [modelMenu, setModelMenu] = useState(false);
  const modelBtn = useRef<HTMLButtonElement>(null);
  const models: Record<string, string> = { large: t({ en: 'Large model', ko: '큰 모델' }), small: t({ en: 'Small model', ko: '작은 모델' }) };

  /* the sidebar sits beside the split view while the split view keeps its breakpoint's width, and moves into a drawer
     below that (a container query hides it in the same frame, docs.css, so the split view never sees itself narrow
     while the sidebar is still there). Crossing it moves the focus along with what held it: from a row in the drawer
     to the same row in the sidebar, from the drawer's button or another of its controls to the chosen row, and from
     the sidebar to the drawer's button */
  const root = useRef<HTMLDivElement>(null), side = useRef<HTMLElement>(null), opener = useRef<HTMLButtonElement>(null);
  /* full screen, as an app's screen (the docs' shared hook: the visual viewport, the page behind inert) */
  const [full, toggleFull] = useFullScreen(root, 'ws');
  const [roomy, setRoomy] = useState(true);
  const was = useRef(roomy), handoff = useRef<{ to: 'sidebar'; id: string | null } | { to: 'opener' } | null>(null);
  useEffect(() => {
    const el = root.current; if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const next = e.contentRect.width >= SIDEBAR + SPLIT;
      if (next === was.current) return;
      const a = document.activeElement;
      handoff.current = next && ((a as HTMLElement | null)?.closest?.('.ws__drawer-panel') || a === opener.current) ? { to: 'sidebar', id: (a as HTMLElement | null)?.dataset?.conversation ?? null }
        : !next && side.current?.contains(a) ? { to: 'opener' } : null;
      was.current = next; setRoomy(next);
    });
    ro.observe(el); return () => ro.disconnect();
  }, []);
  useEffect(() => {
    if (roomy) setDrawer(false);
    const h = handoff.current; handoff.current = null;
    if (h?.to === 'sidebar') (side.current?.querySelector<HTMLElement>(h.id ? `[data-conversation="${h.id}"]` : '[aria-current="page"]') ?? side.current?.querySelector<HTMLElement>('[aria-current="page"]'))?.focus();
    if (h?.to === 'opener') opener.current?.focus();
  }, [roomy]);

  const [collapsed, setCollapsed] = useState(false), [sheet, setSheet] = useState(false);
  const [tab, setTab] = useState('plan');   /* kept here: the inspector is mounted again when it moves into its sheet */
  live.current = { lang, modal: drawer || sheet };
  const conversation = conversations.find((c) => c.id === current)!;
  const when = (c: Conversation) => (c.id !== 'units' ? c.when?.[lang]
    : run === 'running' ? t({ en: 'Running', ko: '실행 중' }) : run === 'waiting' ? t({ en: 'Waiting for you', ko: '응답 대기 중' }) : t({ en: 'Just now', ko: '방금' }));

  const names = { list: t({ en: 'Conversations', ko: '대화 목록' }), create: t({ en: 'New conversation', ko: '새 대화' }) };
  /* (in the drawer, whose title already says it, the section has no header of its own) */
  const list = (pick: (id: string) => void, header = true) => (
    <SidebarSection header={header ? names.list : undefined}>
      {conversations.map((c) => (
        <SidebarItem key={c.id} data-conversation={c.id} subtitle={when(c)} selected={current === c.id} onClick={() => pick(c.id)}
          icon={c.id === 'units' && run !== 'done' ? <StatusDot status={run === 'waiting' ? 'waiting' : 'running'} /> : undefined}>{c.title[lang]}</SidebarItem>
      ))}
    </SidebarSection>
  );
  const newButton = <Button variant="tinted" size="sm" block data-case="new-conversation" startIcon={<Plus />} onClick={create}>{names.create}</Button>;

  /* the conversation and its composer, placed by the composer control above the example */
  const messages = (
    <MessageList className="ws__list" items={conversation.turns} itemKey={(x) => x.id} renderItem={(x) => (
      <Message speaker={x.speaker} author={x.speaker === 'assistant' ? t({ en: 'Recipe agent', ko: '레시피 에이전트' }) : undefined}>
        <Prose><p>{x.text[lang]}</p></Prose>
        {x.tools && <div className="ws__tools">
          <ToolCall name="search" status="done" summary="amount" startedAt={0} endedAt={640} />
          <ToolCall name="read_file" status="done" summary="src/recipes/model.ts" startedAt={0} endedAt={210}
            output={{ content: <CodeBlock label="TypeScript" code={'type Amount = {\n  amount: number;\n  unit: "g" | "ml" | "cup" | "tbsp";\n};'} /> }} />
        </div>}
        {x.ask && !answered && <div className="ws__ask">
          <Button size="sm" variant="filled" data-case="open" onClick={() => answer(true)}>{t({ en: 'Open it', ko: '열기' })}</Button>
          <Button size="sm" variant="tinted" onClick={() => answer(false)}>{t({ en: 'Not yet', ko: '나중에' })}</Button>
        </div>}
      </Message>
    )} />
  );
  const composer = (
    <Composer ref={field} layout="inline" onSend={send} value={drafts[current] ?? ''} onChange={(e) => { const v = e.target.value; setDrafts((d) => ({ ...d, [current]: v })); }} placeholder={t({ en: 'Message the agent', ko: '에이전트에게 메시지 보내기' })} />
  );
  return (
    <div className="ws" ref={root} data-demo="workspace" data-roomy={roomy || undefined} data-full={full ? '' : undefined}>
      <div className="ws__body">
        {roomy && <Sidebar ref={side} attached className="ws__sidebar" style={{ width: SIDEBAR }} aria-label={names.list} footer={newButton}>{list(setCurrent)}</Sidebar>}
        <div className="ws__panes" data-panes={panes}>
          <SplitView className="ws__split" variant={panes} resizable breakpoint={panes === 'panels' ? SPLIT - 2 * PANELS_INSET : SPLIT} sideSize={340} minSideSize={260} minMainSize={320}
            collapsed={collapsed} onCollapsedChange={setCollapsed} open={sheet} onOpenChange={setSheet}
            sideLabel={t({ en: 'Inspector', ko: '인스펙터' })}
            side={<Inspector lang={lang} running={current === 'units'} statusOf={statusOf} times={times} lines={lines} tab={tab} setTab={setTab} />}>
            <Head title={conversation.title[lang]} roomy={roomy} opener={opener} onMenu={() => setDrawer(true)} onCreate={create} collapsed={collapsed} setCollapsed={setCollapsed} full={full} toggleFull={toggleFull} />
            {floating
              ? <ComposerDock className="ws__dock" composer={composer}>{messages}</ComposerDock>
              : <>{messages}<div className="ws__composer">{composer}</div></>}
          </SplitView>
        </div>
      </div>
      <StatusBar dividers trailing={<>
        <StatusButton ref={modelBtn} icon={<Cpu />} aria-haspopup="menu" aria-expanded={modelMenu} onClick={() => setModelMenu((v) => !v)}>{models[model]}</StatusButton>
      </>}>
        <StatusItem icon={<StatusDot status="done" />}>{t({ en: 'Connected', ko: '연결됨' })}</StatusItem>
        {/* the run's state, announced as it changes: a question waiting for the reader is said here, where it is heard
            wherever the focus is (the message list announces nothing as messages arrive) */}
        <StatusItem icon={<Bot />} aria-live="polite">{run === 'done' ? t({ en: 'Finished', ko: '완료' })
          : run === 'waiting' ? t({ en: 'Waiting for you', ko: '응답 대기 중' })
          : t({ en: `Step ${done + 1} of ${STEPS.length}`, ko: `단계 ${done + 1}/${STEPS.length}` })}</StatusItem>
        {/* left out when narrow, so the state and the step come first */}
        {roomy && <StatusItem>{t({ en: `${tokens.toLocaleString('en')} tokens`, ko: `토큰 ${tokens.toLocaleString('ko')}개` })}</StatusItem>}
      </StatusBar>
      <Menu open={modelMenu} onClose={() => setModelMenu(false)} anchor={modelBtn.current} placement="top-end" aria-label={t({ en: 'Model', ko: '모델' })}>
        <MenuRadioGroup label={t({ en: 'Model', ko: '모델' })} value={model} onChange={(v) => { setModel(v); setModelMenu(false); }}>
          <MenuItem value="large">{models.large}</MenuItem><MenuItem value="small">{models.small}</MenuItem>
        </MenuRadioGroup>
      </Menu>
      {/* the panel's class: the focus anywhere in it (its Close button included) is carried to the sidebar */}
      <Drawer open={drawer} onClose={() => setDrawer(false)} side="start" width={300} title={names.list} className="ws__drawer-panel">
        <div className="ws__drawer">{list((id) => { setCurrent(id); setDrawer(false); }, false)}{newButton}</div>
      </Drawer>
    </div>
  );
}

/* the conversation's app bar: the drawer's button while the sidebar is in its drawer; the inspector's button, which
   opens its sheet when narrow and shows or hides it beside the conversation otherwise */
function Head({ title, roomy, opener, onMenu, onCreate, collapsed, setCollapsed, full, toggleFull }: {
  title: string; roomy: boolean; opener: RefObject<HTMLButtonElement | null>; onMenu: () => void; onCreate: () => void; collapsed: boolean; setCollapsed: (v: boolean) => void;
  full: boolean; toggleFull: () => void;
}) {
  const t = useT();
  const { narrow, open, setOpen, sideId } = useSplitView();
  const show = t({ en: 'Show inspector', ko: '인스펙터 보기' });
  return (
    <AppBar attached level={2} className="ws__bar" title={title}
      leading={roomy ? undefined : <IconButton ref={opener} icon={<MenuIcon />} label={t({ en: 'Conversations', ko: '대화 목록' })} aria-haspopup="dialog" onClick={onMenu} data-case="conversations" />}
      trailing={<>
        <IconButton icon={<SquarePen />} label={t({ en: 'New conversation', ko: '새 대화' })} onClick={onCreate} />
        <IconButton icon={full ? <Minimize2 /> : <Maximize2 />} label={t({ en: 'Full screen', ko: '전체 화면' })} aria-pressed={full} onClick={toggleFull} data-full-button="" />
        {narrow
          ? <IconButton icon={<PanelRightOpen />} label={show} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} data-case="show-inspector" />
          : <IconButton icon={collapsed ? <PanelRightOpen /> : <PanelRightClose />} label={collapsed ? show : t({ en: 'Hide inspector', ko: '인스펙터 숨기기' })}
              aria-expanded={!collapsed} aria-controls={sideId} onClick={() => setCollapsed(!collapsed)} />}
      </>} />
  );
}

/* the inspector: the plan, each step with its state and times, and the run's log; nothing to show in a conversation
   without a run */
function Inspector({ lang, running, statusOf, times, lines, tab, setTab }: {
  lang: Lang; running: boolean; statusOf: (i: number) => Status; times: { start?: number; end?: number }[]; lines: string[]; tab: string; setTab: (v: string) => void;
}) {
  const t = useT();
  const none = <EmptyState icon={<ListChecks />} title={t({ en: 'No run in this conversation', ko: '이 대화에는 실행 기록이 없습니다' })} />;
  return (
    <div className="ws__inspector">
      <Tabs data-case="inspector" aria-label={t({ en: 'Inspector', ko: '인스펙터' })} value={tab} onChange={setTab} panelClassName="ws__panel" items={[
        { value: 'plan', label: t({ en: 'Plan', ko: '계획' }), dataAttributes: { 'data-case': 'plan' }, content: running ? (
          <TaskList aria-label={t({ en: 'Plan', ko: '계획' })}>
            {STEPS.map((s, i) => {
              const status = statusOf(i);
              return <TaskItem key={s.key} title={s.title[lang]} status={status} startedAt={status ? times[i].start : undefined} endedAt={status === 'done' ? times[i].end : undefined}
                description={status === 'waiting' ? t({ en: 'Answer in the conversation', ko: '대화에서 답해 주세요' }) : status === 'running' ? s.files?.[lang] : undefined} />;
            })}
          </TaskList>
        ) : none },
        { value: 'log', label: t({ en: 'Log', ko: '로그' }), dataAttributes: { 'data-case': 'log' }, content: running ? <LogView className="ws__log" maxHeight="none" lines={lines} label={t({ en: 'Run log', ko: '실행 로그' })} /> : none },
      ]} />
    </div>
  );
}
