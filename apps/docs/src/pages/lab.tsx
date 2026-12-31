/* Edge cases in one place: long text, many items, disabled and refused (controlled) states, empty states.
   The e2e edge suite drives this page; it is also a quick way to eyeball the awkward cases. */
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { A2uiSurfaces, useA2ui } from '@satin-glass/a2ui';
import chatMessage from '../../../../packages/a2ui/test/fixtures/v1/chat-message.json';
import contactCard from '../../../../packages/a2ui/test/fixtures/v1/contact-card.json';
import { A2UI_ICONS } from '../a2ui/icons';
import {
  Breadcrumbs, Button, ButtonGroup, Checkbox, Chip, ChoiceList, Code, Combobox, DataTable, DatePicker, DateTimePicker, DateRangePicker, Dialog, Radio, RadioGroup, TimePicker, Divider, Select, IconButton, List, ListItem, ListSection, Menu, MenuItem,
  PageControl, Progress, SearchField, SegmentedControl, Slider, Stack, Stepper, Switch, Tab, TabBar, TabBarAction, Tag, Text, TextField, Badge, BadgeAnchor, Avatar,
  BarChart, LineChart, Message, MessageCopyButton, NumberField, SpanChart, Tabs, ThemeProvider, Timeline, TimelineItem, useTheme, type SpanItem,
  AttachmentCard, Citation, CodeBlock, Prose, SourceList,
  AppBar, Sidebar, SidebarItem, SidebarSection, SplitView, NavigationPage, NavigationStack, useNavigation, Drawer, useSplitView,
} from '@satin-glass/react';
import { Home, Map, Bookmark, User, Settings, Bell, Heart, Share, Trash2, Search, Image as ImageIcon, Film, FileText, Music, Download, SquareCheck, Star } from 'lucide-react';
import { Demo, Page, PageSource, Section } from '../shared';
import { L, useLocale, useT } from '../i18n';

type T = ReturnType<typeof useT>;

/* charts at their limits (#604): a group's bars with under 2 px each, and an area whose values change sides of zero */
const DENSE = Array.from({ length: 60 }, (_, i) => ({ day: String(i + 1), a: 20 + ((i * 7) % 60), b: 20 + ((i * 7 + 13) % 60) }));
const BALANCE: Record<'below' | 'across' | 'above', number[]> = { below: [-96, -91, -99, -93, -97, -90, -94], across: [-30, 20, -12, 28, 6, -22, 14], above: [42, 71, 55, 88, 63, 79, 50] };
function ChartLimitsLab({ t }: { t: T }) {
  const [side, setSide] = useState<keyof typeof BALANCE>('below');
  return (
    <>
      <div style={{ width: 340, maxWidth: '100%' }} data-case="dense">
        <BarChart aria-label={t({ en: 'Two series over 60 days', ko: '60일 동안의 두 계열' })} data={DENSE} x="day" height={160}
          series={[{ key: 'a', label: t({ en: 'Sent', ko: '보냄' }) }, { key: 'b', label: t({ en: 'Received', ko: '받음' }) }]} />
      </div>
      <SegmentedControl aria-label={t({ en: 'Values', ko: '값' })} value={side} onChange={(v) => setSide(v as keyof typeof BALANCE)} data-case="side"
        options={[{ value: 'below', label: t({ en: 'Below zero', ko: '0 아래' }) }, { value: 'across', label: t({ en: 'Across zero', ko: '0 위아래' }) }, { value: 'above', label: t({ en: 'Above zero', ko: '0 위' }) }]} />
      <div style={{ width: 340, maxWidth: '100%' }} data-case="area">
        <LineChart area aria-label={t({ en: 'Balance over a week', ko: '일주일 잔액' })} x="day" height={180} legend={false}
          data={BALANCE[side].map((v, i) => ({ day: String(i + 1), v }))} series={[{ key: 'v', label: t({ en: 'Balance', ko: '잔액' }) }]} />
      </div>
    </>
  );
}

/* a Timeline whose first step is removed as the last becomes current, and comes back as the second does (#604) */
function TimelineStepsLab({ t }: { t: T }) {
  const [late, setLate] = useState(false);
  const names = [t({ en: 'Ordered', ko: '주문' }), t({ en: 'Paid', ko: '결제' }), t({ en: 'Packed', ko: '포장' }), t({ en: 'Shipped', ko: '발송' })];
  const current = late ? 3 : 1;
  return (
    <>
      <div><Button variant="tinted" data-case="move" onClick={() => setLate((v) => !v)}>{late ? t({ en: 'Put the first step back', ko: '첫 단계 다시 넣기' }) : t({ en: 'Take the first step out', ko: '첫 단계 빼기' })}</Button></div>
      <Timeline aria-label={t({ en: 'Order progress', ko: '주문 진행' })}>
        {names.map((n, i) => (late && i === 0 ? null : <TimelineItem key={i} title={n} status={i < current ? 'done' : i === current ? 'current' : 'upcoming'} />))}
      </Timeline>
    </>
  );
}

/* a label longer than any sensible width (the Korean one mixes both scripts) */
const LONG_TEXT = { en: 'A place with a very, very long name — Very long place name that keeps going past any sensible width', ko: '아주 긴 이름을 가진 장소 — Very long place name that keeps going past any sensible width' };

/* many items: more segments / tabs than fit on one line (long labels, some with icons) */
const manySeg = (t: T) => [
  { value: 'all', label: t({ en: 'All', ko: '전체' }) }, { value: 'fav', label: t({ en: 'Favourites', ko: '즐겨찾기' }), icon: <Heart /> }, { value: 'recent', label: t({ en: 'Recently viewed', ko: '최근 본 항목' }) },
  { value: 'shared', label: t({ en: 'Shared', ko: '공유됨' }), icon: <Share /> }, { value: 'local', label: t({ en: 'Files only on this device', ko: '내 기기에만 있는 파일' }) }, { value: 'photo', label: t({ en: 'Photos', ko: '사진' }), icon: <ImageIcon /> },
  { value: 'video', label: t({ en: 'Videos', ko: '동영상' }), icon: <Film /> }, { value: 'doc', label: t({ en: 'Documents', ko: '문서' }), icon: <FileText /> }, { value: 'music', label: t({ en: 'Music', ko: '음악' }), icon: <Music /> },
  { value: 'down', label: t({ en: 'Downloads', ko: '다운로드' }), icon: <Download /> }, { value: 'trash', label: t({ en: 'Trash', ko: '휴지통' }), icon: <Trash2 /> }, { value: 'etc', label: t({ en: 'Everything else without a category', ko: '분류되지 않은 나머지 항목 전부' }) },
];
const manyTabs = (t: T) => [
  <Tab key="home" value="home" label={t({ en: 'Home', ko: '홈' })} icon={<Home />} />,
  <Tab key="map" value="map" label={t({ en: 'Map', ko: '지도' })} icon={<Map />} />,
  <Tab key="saved" value="saved" label={t({ en: 'List of saved places', ko: '저장한 장소 목록' })} icon={<Bookmark />} badge={<Badge>{3}</Badge>} />,
  <Tab key="bell" value="bell" label={t({ en: 'Alerts', ko: '알림' })} icon={<Bell />} badge={<Badge>{1234}</Badge>} />,
  <Tab key="fav" value="fav" label={t({ en: 'Likes', ko: '좋아요' })} icon={<Heart />} badge={<Badge dot />} />,
  <Tab key="share" value="share" label={t({ en: 'Share', ko: '공유' })} icon={<Share />} />,
  <Tab key="settings" value="settings" label={t({ en: 'Settings', ko: '설정' })} icon={<Settings />} />,
  <Tab key="me" value="me" label={t({ en: 'My profile and account', ko: '내 정보와 계정 관리' })} icon={<User />} />,
  <Tab key="trash" value="trash" label={t({ en: 'Trash', ko: '휴지통' })} icon={<Trash2 />} />,
];

/* A2UI tokens too long for a word (#100): the gallery's Chat Message and Contact Card given a long URL, ID and email
   address, and a short label beside a long sentence, in a surface of `width` px. The e2e a2ui suite measures them */
type Msg = { version: string; [k: string]: unknown };
const LONG_TOKENS = {
  email: 'alexandra.konstantinopoulou@engineering-department.example.com',
  text: 'Build is green: https://ci.example.com/acme/satin-glass/actions/runs/46002908302/attempts/2 — ticket ORD-2026-11-27-ABCDEFGHIJKLMNOP',
};
function a2uiLongMessages(width: number): Msg[] {
  const rename = (m: Msg, id: string): Msg => JSON.parse(JSON.stringify(m).replaceAll('"gallery-chat-message"', `"${id}"`).replaceAll('"gallery-contact-card"', `"${id}"`));
  const chat = (chatMessage as { messages: Msg[] }).messages.map((m) => rename(m, `long-chat-${width}`));
  const contact = (contactCard as { messages: Msg[] }).messages.map((m) => rename(m, `long-contact-${width}`));
  for (const m of chat) {
    const v = (m.updateDataModel as { value?: { messages?: { username: string; text: string }[] } } | undefined)?.value;
    if (v?.messages?.[0]) { v.messages[0].text = LONG_TOKENS.text; v.messages[0].username = 'mike.chen.engineering.lead.2026'; }
  }
  for (const m of contact) {
    const v = (m.updateDataModel as { value?: { email?: string } } | undefined)?.value;
    if (v?.email) v.email = LONG_TOKENS.email;
  }
  /* a short label beside a long sentence: the label stays one word on one line, the sentence wraps */
  const id = `long-label-${width}`, cat = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';
  const label: Msg[] = [
    { version: '1.0', createSurface: { surfaceId: id, catalogId: cat } },
    { version: '1.0', updateComponents: { surfaceId: id, components: [
      { id: 'root', component: 'Card', child: 'row' }, { id: 'row', component: 'Row', children: ['k', 'v'] },
      { id: 'k', component: 'Text', text: 'Status:' },
      { id: 'v', component: 'Text', text: 'Waiting for the warehouse to confirm that every item in the order has been packed and labelled' },
    ] } },
  ];
  return [...chat, ...contact, ...label];
}
function A2uiLong({ width }: { width: number }) {
  /* the same session at two widths: each region its own name (the session's built-in word, overridden) */
  const t = useT(), surface = t({ en: `Agent content at ${width} px`, ko: `에이전트 콘텐츠 (${width}px)` });
  const words = useMemo(() => ({ surface }), [surface]);
  const a2ui = useA2ui({ icons: A2UI_ICONS, words });
  /* once: the session keeps its surfaces through StrictMode's second run of the effect */
  const fed = useRef(false);
  useEffect(() => { if (fed.current) return; fed.current = true; for (const m of a2uiLongMessages(width)) a2ui.process(m as never); }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return <div data-lab={`a2ui-long-${width}`} style={{ width, maxWidth: '100%', display: 'grid', gap: 12 }}><A2uiSurfaces a2ui={a2ui} /></div>;
}

/* a message with no author or meta line, whose first action selects it: the check goes beside the actions (#197); the
   e2e suite narrows the wrapper to the row's width to see that selecting neither wraps the row nor moves a button */
function SelectableMessage({ speaker }: { speaker: 'user' | 'assistant' }) {
  const t = useT();
  const [selected, setSelected] = useState(false);
  return (
    <div data-lab={`message-check-${speaker}`} style={{ display: 'flex', flexDirection: 'column', maxWidth: '100%' }}>
      <Message speaker={speaker} selected={selected} actions={<>
        <IconButton size="sm" data-case="select" label={t({ en: 'Select message', ko: '메시지 선택' })} icon={<SquareCheck />} aria-pressed={selected} onClick={() => setSelected(!selected)} />
        <IconButton size="sm" label={t({ en: 'Like', ko: '좋아요' })} icon={<Heart />} />
        <IconButton size="sm" label={t({ en: 'Share', ko: '공유' })} icon={<Share />} />
      </>}>{speaker === 'user' ? t({ en: 'Summarise the files.', ko: '파일을 요약해 줘.' }) : t({ en: 'Reading the files…', ko: '파일을 읽는 중입니다…' })}</Message>
    </div>
  );
}

/* A tree rendered inside an open shadow root, as a web component renders its own (#460): the page's stylesheets are
   copied into the root, as such an app loads the library's stylesheet both there and in the document (overlays open
   in the document's <body>), and the tree has its own ThemeProvider, given the page's theme */
function InShadow({ children }: { children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null), [box, setBox] = useState<HTMLElement | null>(null);
  const theme = useTheme();
  useEffect(() => {
    const h = host.current!, root = h.shadowRoot ?? h.attachShadow({ mode: 'open' });
    const b = document.createElement('div');
    root.replaceChildren(...Array.from(document.querySelectorAll('link[rel="stylesheet"], style'), (n) => n.cloneNode(true)), b);
    setBox(b);
    return () => { root.replaceChildren(); setBox(null); };
  }, []);
  return <div ref={host} data-lab="shadow-root">{box && createPortal(<ThemeProvider theme={theme}>{children}</ThemeProvider>, box)}</div>;
}
/* a span chart in the shadow root (SpanChart's focus kept when its lanes are reordered under a focused bar, and left
   alone when the focus moves outside as a bar is taken away); the reordering button does not take the focus */
const SPAN_T0 = 1765440000000;
const SPAN_ITEMS: SpanItem[] = [
  { id: 'plan', laneId: 'main', startedAt: SPAN_T0, endedAt: SPAN_T0 + 2000, label: 'Plan' },
  { id: 'search', laneId: 'main', startedAt: SPAN_T0 + 2500, endedAt: SPAN_T0 + 4000, label: 'Search' },
  { id: 'write', laneId: 'sub', startedAt: SPAN_T0 + 1000, endedAt: SPAN_T0 + 3000, label: 'Write' },
];
function ShadowDemo({ spans }: { spans: { reversed: boolean; reverse: () => void; dropped: boolean } }) {
  const t = useT();
  const spanLanes = [{ id: 'main', label: t({ en: 'Main', ko: '메인' }) }, { id: 'sub', label: 'sub-1' }];
  const [menu, setMenu] = useState(false), [at, setAt] = useState<HTMLButtonElement | null>(null), [dlg, setDlg] = useState(false), [sent, setSent] = useState<string | null>(null);
  const tabs = ['a', 'b', 'c'].map((v, i) => ({ value: v, label: t({ en: `Tab ${i + 1}`, ko: `탭 ${i + 1}` }), content: <Text>{t({ en: `Panel ${i + 1}`, ko: `패널 ${i + 1}` })}</Text> }));
  return (
    <Stack gap={4}>
      <Tabs aria-label={t({ en: 'Tabs in a shadow root', ko: 'shadow root 안의 탭' })} activation="manual" items={tabs} />
      <ChoiceList aria-label={t({ en: 'Route', ko: '경로' })} defaultValue="a" options={[{ value: 'a', label: t({ en: 'Fastest', ko: '가장 빠른 길' }) }, { value: 'b', label: t({ en: 'Shortest', ko: '가장 짧은 길' }) }, { value: 'c', label: t({ en: 'No tolls', ko: '유료 도로 없이' }) }]} />
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Button ref={setAt} variant="tinted" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu}>{t({ en: 'Menu', ko: '메뉴' })}</Button>
        <Menu open={menu} onClose={() => setMenu(false)} anchor={at} aria-label={t({ en: 'Actions', ko: '동작' })}>
          <MenuItem>{t({ en: 'Copy', ko: '복사' })}</MenuItem><MenuItem>{t({ en: 'Paste', ko: '붙여넣기' })}</MenuItem><MenuItem>{t({ en: 'Delete', ko: '삭제' })}</MenuItem>
        </Menu>
        <Button variant="neutral" onClick={() => setDlg(true)}>{t({ en: 'Dialog', ko: '대화상자' })}</Button>
        <Dialog open={dlg} onClose={() => setDlg(false)} title={t({ en: 'Opened from a shadow root', ko: 'shadow root에서 연 대화상자' })} actions={<Button variant="filled" onClick={() => setDlg(false)}>{t({ en: 'Close', ko: '닫기' })}</Button>}>{t({ en: 'Escape or Close gives focus back to the button that opened it.', ko: 'Esc나 닫기를 누르면 대화상자를 연 버튼으로 포커스가 돌아갑니다.' })}</Dialog>
      </div>
      <form data-lab="shadow-form" onSubmit={(e) => { e.preventDefault(); setSent(String(new FormData(e.currentTarget).get('count'))); }} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
        <NumberField label={t({ en: 'Count', ko: '개수' })} name="count" defaultValue={1} />
        <Button type="submit" variant="neutral">{t({ en: 'Submit', ko: '제출' })}</Button>
        <Text tone="secondary" data-lab="shadow-sent">{sent === null ? '' : t({ en: `Submitted: ${sent}`, ko: `제출됨: ${sent}` })}</Text>
      </form>
      <div data-lab="shadow-spans">
        <Button variant="neutral" onPointerDown={(e) => e.preventDefault()} onClick={spans.reverse}>{t({ en: 'Reverse the lanes', ko: '레인 순서 뒤집기' })}</Button>
        <SpanChart aria-label={t({ en: 'Spans in a shadow root', ko: 'shadow root 안의 구간' })} lanes={spans.reversed ? [...spanLanes].reverse() : spanLanes}
          items={spans.dropped ? SPAN_ITEMS.filter((x) => x.id !== 'search') : SPAN_ITEMS} now={SPAN_T0 + 4000} selectable />
      </div>
    </Stack>
  );
}

/* the shadow root's demo, with a button outside it that takes a bar out of its span chart */
function ShadowLab() {
  const t = useT();
  const [reversed, setReversed] = useState(false), [dropped, setDropped] = useState(false);
  return (
    <Stack gap={3}>
      <InShadow><ShadowDemo spans={{ reversed, reverse: () => setReversed((v) => !v), dropped }} /></InShadow>
      <div><Button variant="neutral" data-lab="shadow-drop" onClick={() => setDropped((v) => !v)}>{dropped ? t({ en: 'Put “Search” back', ko: '“Search” 다시 넣기' }) : t({ en: 'Take “Search” out', ko: '“Search” 빼기' })}</Button></div>
    </Stack>
  );
}

/* (#600) a stack that pushes a page with a large title: the push moves the focus to that page's title, and while the
   large title is the one in view the focus ring is drawn round it, not round the small title the bar does not show
   yet; scrolled past the hand-over, round the small one (edge.spec.mjs) */
function NavLargeRoot({ t }: { t: T }) {
  const nav = useNavigation();
  return (
    <NavigationPage level={3} data-case="trips-page" title={t({ en: 'Trips', ko: '여행' })}>
      <ListSection>
        <List><ListItem title={t({ en: 'Autumn walks', ko: '가을 산책' })} chevron data-case="walks-row" onClick={() => nav.push(
          <NavigationPage level={3} data-case="walks-page" title={t({ en: 'Autumn walks', ko: '가을 산책' })} largeTitle>
            <ListSection><List>{Array.from({ length: 14 }, (_, i) => <ListItem key={i} title={t({ en: `Walk ${i + 1}`, ko: `산책 ${i + 1}` })} />)}</List></ListSection>
          </NavigationPage>)} /></List>
      </ListSection>
    </NavigationPage>
  );
}
function NavLargeLab({ t }: { t: T }) {
  return <div data-lab="nav-large" style={{ width: 360, maxWidth: '100%' }}><NavigationStack labels={{ back: t({ en: 'Back', ko: '뒤로' }) }} className="settings-stack"><NavLargeRoot t={t} /></NavigationStack></div>;
}

/* (#600) a table whose cells hold several controls, a field and a group that moves its own focus: the keys that go
   into a cell and come back out (data.spec.mjs) */
type Plant = { id: string; name: string };
function TableCellsLab({ t }: { t: T }) {
  const [said, setSaid] = useState('');
  const [light, setLight] = useState<Record<string, string>>({});
  const rows = useMemo<Plant[]>(() => [{ id: 'tomato', name: t({ en: 'Tomatoes', ko: '토마토' }) }, { id: 'basil', name: t({ en: 'Basil', ko: '바질' }) }], [t]);
  return (
    <div data-lab="table-cells" style={{ display: 'grid', gap: 8, minWidth: 0 }}>
      <DataTable aria-label={t({ en: 'Plants', ko: '식물' })} rows={rows} rowKey={(r) => r.id} columns={[
        { key: 'name', header: t({ en: 'Plant', ko: '식물' }), width: 120 },
        { key: 'actions', header: t({ en: 'Actions', ko: '작업' }), render: (r) => (
          <span style={{ display: 'inline-flex', gap: 8 }}>
            <Button size="sm" data-case="edit" onClick={() => setSaid(t({ en: `Edit: ${r.name}`, ko: `편집: ${r.name}` }))}>{t({ en: 'Edit', ko: '편집' })}</Button>
            <Button size="sm" data-case="remove" onClick={() => setSaid(t({ en: `Remove: ${r.name}`, ko: `삭제: ${r.name}` }))}>{t({ en: 'Remove', ko: '삭제' })}</Button>
          </span>
        ) },
        { key: 'note', header: t({ en: 'Note', ko: '메모' }), width: 180, render: (r) => <TextField aria-label={t({ en: `Note for ${r.name}`, ko: `${r.name} 메모` })} /> },
        { key: 'light', header: t({ en: 'Light', ko: '햇빛' }), render: (r) => (
          <SegmentedControl aria-label={t({ en: `Light for ${r.name}`, ko: `${r.name} 햇빛` })} value={light[r.id] ?? 'sun'} onChange={(v) => setLight((o) => ({ ...o, [r.id]: v }))}
            options={[{ value: 'sun', label: t({ en: 'Sun', ko: '양지' }) }, { value: 'shade', label: t({ en: 'Shade', ko: '음지' }) }]} />
        ) },
        { key: 'open', header: t({ en: 'Page', ko: '페이지' }), render: (r) => <Button size="sm" data-case="open" onClick={() => setSaid(t({ en: `Open: ${r.name}`, ko: `열기: ${r.name}` }))}>{t({ en: 'Open', ko: '열기' })}</Button> },
      ]} />
      <Text tone="secondary" data-lab="table-cells-said" aria-live="polite">{said}</Text>
    </div>
  );
}

/* (#623) a trail whose options and path change while it is in use: where the focus goes, what becomes of its open menu,
   and a folded level that is a link (display.spec.mjs). The second level links to another page of the gallery */
function TrailLab({ t }: { t: T }) {
  const [folds, setFolds] = useState(false);
  const [short, setShort] = useState(false);
  const levels = [
    { label: t({ en: 'Home', ko: '홈' }), onClick: () => {} }, { label: t({ en: 'Garden', ko: '정원' }), href: '#/display' }, { label: t({ en: 'Beds', ko: '화단' }), onClick: () => {} },
    { label: t({ en: 'North side', ko: '북쪽' }), onClick: () => {} }, { label: t({ en: 'Tomatoes', ko: '토마토' }) },
  ];
  return (
    <div data-lab="trail" style={{ display: 'grid', gap: 12 }}>
      <Breadcrumbs aria-label={t({ en: 'Garden path', ko: '정원 경로' })} maxItems={folds ? 3 : 5} items={short ? levels.slice(0, 4) : levels} />
      <Stack direction="row" gap={2}>
        <Button size="sm" data-case="folds" onClick={() => setFolds((v) => !v)}>{folds ? t({ en: 'Show every level', ko: '단계 모두 보기' }) : t({ en: 'Fold the middle', ko: '가운데 접기' })}</Button>
        <Button size="sm" data-case="short" onClick={() => setShort((v) => !v)}>{short ? t({ en: 'Add a level', ko: '단계 하나 추가' }) : t({ en: 'Go up a level', ko: '한 단계 위로' })}</Button>
      </Stack>
    </div>
  );
}

/* `?dirs=1`, for spec/rtl.spec.mjs: overlays opened from a part of the page written the other way than the page (#733) */
const DIRS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dirs');
function OtherWay() {
  const [own, setOwn] = useState(false), [drawer, setDrawer] = useState(false);
  return (
    <div data-lab="other-way" style={{ width: 360 }}>
      <Button data-case="own-dir" onClick={() => setOwn(true)}>own</Button>
      <Drawer open={own} onClose={() => setOwn(false)} dir="rtl" side="end" title="own">x</Drawer>
      <ThemeProvider dir="rtl" theme={useTheme()}>
        <Button data-case="in-provider" onClick={() => setDrawer(true)}>provider</Button>
        <Drawer open={drawer} onClose={() => setDrawer(false)} side="end" title="provider">x</Drawer>
        <SplitView side="side" sideLabel="Split" sidePlacement="end" narrowPresentation="drawer"><OpenSide name="split" /></SplitView>
      </ThemeProvider>
      <SplitView dir="rtl" side="side" sideLabel="Alone" sidePlacement="end" narrowPresentation="drawer"><OpenSide name="split-alone" /></SplitView>
    </div>
  );
}
function OpenSide({ name }: { name: string }) { const { setOpen } = useSplitView(); return <Button data-case={name} onClick={() => setOpen(true)}>{name}</Button>; }

/* Arabic as an app meets it (#817): with URLs, file names, order numbers, negative amounts and code between the words,
   in a message, its sources, attachments, a table and a field. The words are the content, the same in both languages of
   the docs; spec/rtl-mixed.spec.mjs reads their order on screen, what is cut, what is copied and where the caret goes.
   Each number and code word is written as an app would write it: a number through Intl, a command in Code, a URL bare */
const AR = {
  ask: 'افتح https://example.com/docs/setup?v=2 ثم أخبرني لماذا فشل الطلب ORD-2048 اليوم.',
  answer: 'فشل الطلب ORD-2048 لأن الرصيد \u200e-12.50 USD. شغّل `pnpm run build --force` ثم افتح https://example.com/logs.',
  command: 'pnpm run build --force\n# التحقق من الرصيد\ncurl -s https://example.com/api/orders/2048 | jq .balance',
  files: ['تقرير المبيعات للربع الرابع من السنة المالية 2026 النهائي.xlsx', 'quarterly-sales-report-2026-final-v2.xlsx'],
  field: 'الطلب ORD-2048 متأخر',
};
const AR_SOURCES = [
  { title: 'دليل الإعداد: الإصدار 2.4', url: 'https://example.com/docs/setup?v=2', site: 'example.com' },
  { title: 'Billing API: negative balances', url: 'https://example.com/api/billing', snippet: 'الرصيد السالب يوقف الطلب حتى يُسدَّد.' },
];
const AR_ORDERS = [
  { id: 'ORD-2048', item: 'لوحة مفاتيح K380', change: -12.5, url: 'https://example.com/orders/2048?from=email&lang=ar' },
  { id: 'ORD-2049', item: 'شاشة 27 بوصة', change: 1240, url: 'https://example.com/orders/2049' },
];
function MixedScripts({ t }: { t: T }) {
  const theme = useTheme(), change = (n: number) => new Intl.NumberFormat('ar-u-nu-latn', { minimumFractionDigits: 2 }).format(n);
  const [text, setText] = useState(AR.field);
  return (
    <ThemeProvider dir="rtl" lang="ar" theme={theme} style={{ width: '100%', minWidth: 0 }}>
      <Stack gap={4}>
        <Message speaker="user" data-case="ask">{AR.ask}</Message>
        <Message speaker="assistant" data-case="answer" actions={<MessageCopyButton copyText={AR.answer} data-case="copy" />}>
          <Prose size="sm">
            <p>فشل الطلب <bdi>ORD-2048</bdi> لأن الرصيد <bdi dir="ltr">-12.50 USD</bdi>{'\u2060'}<Citation index={1} source={AR_SOURCES[1]} />. شغّل <Code>pnpm run build --force</Code> ثم افتح <a href="https://example.com/logs">https://example.com/logs</a>.</p>
          </Prose>
          <CodeBlock code={AR.command} label="Terminal" />
          <SourceList sources={AR_SOURCES} />
        </Message>
        <Stack gap={2} style={{ maxWidth: 280 }}>
          {AR.files.map((name) => <AttachmentCard key={name} name={name} bytes={1_240_000} onRemove={() => {}} />)}
        </Stack>
        <DataTable aria-label={t({ en: 'Orders in Arabic', ko: '아랍어 주문 목록' })} rows={AR_ORDERS} rowKey="id" columns={[
          { key: 'id', header: 'الطلب', width: 110 },
          { key: 'item', header: 'المنتج', width: 170 },
          { key: 'change', header: 'التغيير', align: 'end', width: 110, render: (r) => change(r.change), textValue: (r) => change(r.change) },
          { key: 'url', header: 'الرابط', width: 190 },
        ]} />
        <TextField label={t({ en: 'Note in Arabic', ko: '아랍어 메모' })} value={text} onChange={(e) => setText(e.target.value)} />
      </Stack>
    </ThemeProvider>
  );
}

/* A table with a frozen column, chosen rows and a summary, and a form whose fields are filled, empty, refused, disabled
   and read-only: they start the same on every load, for the pictures spec/visual.spec.mjs compares (#817) */
const STOCK = [
  { id: 'a1', en: 'Desk lamp', ko: '책상 조명', sold: 1284, stock: 42, returns: 1.8, price: 39000 },
  { id: 'a2', en: 'Wool blanket', ko: '울 담요', sold: 960, stock: 0, returns: 3.2, price: 72000 },
  { id: 'a3', en: 'Kettle', ko: '전기 주전자', sold: 731, stock: 118, returns: 0.9, price: 54000 },
  { id: 'a4', en: 'Notebook, A5', ko: 'A5 노트', sold: 5120, stock: 860, returns: 0.4, price: 4500 },
];
function FixedTable({ t }: { t: T }) {
  const [chosen, setChosen] = useState(['a2', 'a3']);
  const n = (v: number) => v.toLocaleString('en-US');
  return (
    <DataTable aria-label={t({ en: 'Stock by product', ko: '상품별 재고' })} rows={STOCK} rowKey="id" selectable selected={chosen} onSelectedChange={setChosen}
      columns={[
        { key: 'name', header: t({ en: 'Product', ko: '상품' }), sticky: true, width: 130, render: (r) => t(r), textValue: (r) => t(r) },
        { key: 'sold', header: t({ en: 'Sold', ko: '판매량' }), align: 'end', width: 90, render: (r) => n(r.sold) },
        { key: 'stock', header: t({ en: 'In stock', ko: '재고' }), align: 'end', width: 90, render: (r) => (r.stock ? n(r.stock) : <span className="sg-cell-danger">0</span>) },
        { key: 'returns', header: t({ en: 'Return rate', ko: '반품률' }), align: 'end', width: 100, render: (r) => `${r.returns.toFixed(1)}%` },
        { key: 'price', header: t({ en: 'Price', ko: '가격' }), align: 'end', width: 100, render: (r) => `₩${n(r.price)}` },
      ]} />
  );
}
function FixedForm({ t }: { t: T }) {
  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', width: '100%' }}>
      <TextField data-case="filled" label={t({ en: 'Name', ko: '이름' })} defaultValue="Ada" />
      <TextField label={t({ en: 'Email', ko: '이메일' })} defaultValue="hello@" error={t({ en: 'Enter a valid email address', ko: '올바른 이메일 주소를 입력해 주세요' })} />
      <TextField label={t({ en: 'Company', ko: '회사' })} defaultValue="Example" disabled />
      <NumberField label={t({ en: 'Seats', ko: '좌석 수' })} defaultValue={24} helperText={t({ en: 'Up to 50', ko: '최대 50' })} />
      <Select label={t({ en: 'Plan', ko: '요금제' })} placeholder={t({ en: 'Choose one', ko: '선택하세요' })} error={t({ en: 'Choose a plan', ko: '요금제를 선택해 주세요' })} options={[{ value: 'team', label: t({ en: 'Team', ko: '팀' }) }]} />
      <Select label={t({ en: 'Region', ko: '지역' })} defaultValue="seoul" disabled options={[{ value: 'seoul', label: t({ en: 'Seoul', ko: '서울' }) }]} />
      <Checkbox label={t({ en: 'Send receipts', ko: '영수증 받기' })} defaultChecked />
      <Checkbox label={t({ en: 'Share usage', ko: '사용 정보 공유' })} disabled />
    </div>
  );
}
/* the field at the top of a card tall enough for its panel: the glass then has the empty card behind it, and nothing of the page */
function FixedDateTime({ t }: { t: T }) {
  const locale = useLocale();
  return (
    <div style={{ minHeight: 500, width: '100%' }}>
      <DateTimePicker data-case="filled" label={t({ en: 'Departure', ko: '출발' })} locale={locale} hour12={false} defaultValue="2026-12-24T18:30" style={{ width: 400, maxWidth: '100%' }} />
    </div>
  );
}

export function Lab() {
  const t = useT(), locale = useLocale(), MANY_SEG = manySeg(t), LONG = t(LONG_TEXT);
  const [refused] = useState(false);
  const [tries, setTries] = useState(0);
  const [tab, setTab] = useState('a');
  const [menu, setMenu] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const [dlg, setDlg] = useState(false);
  const [n, setN] = useState(0);
  return (
    <Page title={t({ en: 'Edge-case lab', ko: '예외 상황 랩' })} intro={<L
      en="Long text, many items, disabled states, controlled values the parent does not apply, and empty states, all on one page. The automated checks (edge.spec.mjs) use it."
      ko="긴 텍스트, 많은 항목, 비활성 상태, 반영되지 않는 제어 값, 빈 상태를 모아 둔 페이지입니다. 자동 검사(edge.spec.mjs)에서 이 페이지를 사용합니다." />}>
      <Section title={t({ en: 'Long text', ko: '긴 텍스트' })}>
        <Demo col>
          <div data-lab="long-buttons" style={{ display: 'flex', gap: 8, maxWidth: 360 }}>
            <Button variant="filled" style={{ maxWidth: 200 }}>{LONG}</Button>
            <Button>{LONG.slice(0, 12)}</Button>
          </div>
          <div data-lab="long-tabs" style={{ maxWidth: 420 }}>
            <TabBar draggable value={tab} onChange={setTab} aria-label={t({ en: 'Long tabs', ko: '긴 탭' })}>
              <Tab value="a" label={LONG} icon={<Home />} /><Tab value="b" label={t({ en: 'Map', ko: '지도' })} icon={<Map />} /><Tab value="c" label={LONG} icon={<Bookmark />} badge={<Badge>{1234}</Badge>} />
              <Tab value="d" label={t({ en: 'Me', ko: '나' })} icon={<User />} /><Tab value="e" label={t({ en: 'Settings', ko: '설정' })} icon={<Settings />} />
            </TabBar>
          </div>
          <div data-lab="long-seg" style={{ maxWidth: 360 }}>
            <SegmentedControl aria-label={t({ en: 'Long segments', ko: '긴 세그먼트' })} defaultValue="x" options={[{ value: 'x', label: LONG }, { value: 'y', label: t({ en: 'Short', ko: '짧음' }) }, { value: 'z', label: LONG }]} />
          </div>
          <div data-lab="long-list" style={{ maxWidth: 360 }}>
            <List>
              <ListItem title={LONG} subtitle={LONG} trailing={LONG.slice(0, 20)} chevron onClick={() => {}} leading={<Heart />} />
              <ListItem title={LONG} trailing={<Switch aria-label={t({ en: 'Long list switch', ko: '긴 목록 스위치' })} />} />
            </List>
          </div>
          {/* choice rows with a trailing slot (#125): a plain icon, a tile, none; the title and description truncate
              while the trailing text, a Badge and the check keep their width */}
          <div data-lab="long-choice" style={{ maxWidth: 360 }}>
            <ChoiceList aria-label={t({ en: 'Long choices', ko: '긴 선택지' })} defaultValue="a" options={[
              { value: 'a', label: `A · ${LONG}`, description: LONG, icon: <Heart />, plainIcon: true, trailing: t({ en: '12 min', ko: '12분' }) },
              { value: 'b', label: `B · ${LONG}`, icon: <Bell />, trailing: <Badge>{1234}</Badge> },
              { value: 'c', label: `C · ${LONG}`, trailing: t({ en: 'Coming soon', ko: '준비 중' }), disabled: true },
            ]} />
          </div>
          <div data-lab="long-field" style={{ maxWidth: 360 }}>
            <TextField label={LONG} defaultValue={LONG} helperText={LONG} clearable />
          </div>
          <div data-lab="long-chips" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxWidth: 360 }}>
            <Chip selected onSelectedChange={() => {}}>{LONG}</Chip><Chip onRemove={() => {}}>{LONG.slice(0, 10)}</Chip>
          </div>
          <div data-lab="long-tags" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, maxWidth: 120 }}>
            <Tag tone="info" icon={<Bell />}>run 20261125-052849-1ff2 · #3</Tag><Tag variant="outline">{LONG}</Tag>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, alignSelf: 'stretch' }}><span aria-hidden style={{ flex: 'none', width: 32, height: 22, borderRadius: 6, background: 'var(--sg-fill)' }} /><Tag tone="success">{LONG}</Tag></div>
          </div>
        </Demo>
      </Section>

      <Section title={t({ en: 'Icon sizes', ko: '아이콘 크기' })} intro={<L
        en="Tag and list icons at their default sizes and with the size variables set (#131): a bare icon, one wrapped in a span, one in a BadgeAnchor, a composed icon of two SVGs (16 and 8 px, which keep their sizes), an icon inside a tag's text, and an Avatar."
        ko="태그와 목록 아이콘의 기본 크기와 크기 변수를 지정한 경우입니다(#131). 감싸지 않은 아이콘, span으로 감싼 아이콘, BadgeAnchor 안의 아이콘, SVG 두 개(16px, 8px)를 겹친 아이콘(각자 크기 유지), 태그 글자 속 아이콘, 아바타를 보여 줍니다." />}>
        <Demo col>
          {(['default', '16px'] as const).map((size) => (
            <div key={size} data-lab={`icon-tags-${size}`} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, ...(size === 'default' ? {} : { ['--sg-tag-icon-size' as string]: size }) }}>
              <Tag icon={<Bell />} data-case="bare">{t({ en: 'Bare', ko: '그대로' })}</Tag>
              <Tag icon={<span><Bell /></span>} data-case="wrapped">{t({ en: 'Wrapped', ko: '감쌈' })}</Tag>
              <Tag icon={<BadgeAnchor badge={<Badge dot />}><Bell /></BadgeAnchor>} data-case="badge">{t({ en: 'Badge', ko: '배지' })}</Tag>
              <Tag icon={<span style={{ position: 'relative', display: 'block', width: 16, height: 16 }}><svg aria-hidden="true" data-layer="base" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" /></svg><svg aria-hidden="true" data-layer="over" width="8" height="8" viewBox="0 0 8 8" style={{ position: 'absolute', right: 0, bottom: 0 }}><rect width="8" height="8" /></svg></span>} data-case="composed">{t({ en: 'Composed', ko: '겹침' })}</Tag>
              <Tag data-case="text">{t({ en: 'Rated', ko: '평점' })} <Star /> 4.5</Tag>
            </div>
          ))}
          {(['default', '32px'] as const).map((size) => (
            <div key={size} data-lab={`icon-list-${size}`} style={{ maxWidth: 360, ...(size === 'default' ? {} : { ['--sg-list-leading-icon-size' as string]: size }) }}>
              <List>
                <ListItem data-case="bare" leading={<Heart />} title={t({ en: 'Bare', ko: '그대로' })} />
                <ListItem data-case="wrapped" leading={<span><Heart /></span>} plainLeading={size !== 'default'} title={t({ en: 'Wrapped, pressable', ko: '감쌈, 누를 수 있음' })} onClick={() => {}} />
                <ListItem data-case="composed" leading={<span style={{ position: 'relative', display: 'block', width: 16, height: 16 }}><svg aria-hidden="true" data-layer="base" width="16" height="16" viewBox="0 0 16 16"><rect width="16" height="16" /></svg><svg aria-hidden="true" data-layer="over" width="8" height="8" viewBox="0 0 8 8" style={{ position: 'absolute', right: 0, bottom: 0 }}><rect width="8" height="8" /></svg></span>} plainLeading={size !== 'default'} title={t({ en: 'Composed, a link', ko: '겹침, 링크' })} href="#/lab" />
                <ListItem data-case="avatar" leading={<Avatar name="Kim Minji" size={28} />} plainLeading title={t({ en: 'Avatar', ko: '아바타' })} />
              </List>
            </div>
          ))}
        </Demo>
      </Section>

      <Section title={t({ en: 'Too many items', ko: '항목이 너무 많을 때' })} intro={<L
        en="Segments and tabs that do not fit on one line. Each item keeps a minimum width, the overflow scrolls horizontally, and the selected item is always scrolled into view."
        ko="한 줄에 다 들어가지 않는 세그먼트와 탭입니다. 항목마다 최소 폭을 지키고, 넘치는 부분은 가로로 스크롤해 볼 수 있고, 선택한 항목은 항상 보이도록 스크롤됩니다." />}>
        <Demo col data-lab="many-seg">
          <Text variant="footnote" tone="secondary">{t({ en: '12 segments · full width', ko: '세그먼트 12개 · 전체 폭' })}</Text>
          <div data-lab="many-seg-full"><SegmentedControl aria-label={t({ en: 'Many segments, full width', ko: '많은 세그먼트 전체 폭' })} defaultValue="all" options={MANY_SEG} /></div>
          <Text variant="footnote" tone="secondary">{t({ en: '12 segments · 360px', ko: '세그먼트 12개 · 360px' })}</Text>
          <div data-lab="many-seg-360" style={{ maxWidth: 360 }}><SegmentedControl aria-label={t({ en: 'Many segments 360', ko: '많은 세그먼트 360' })} defaultValue="video" options={MANY_SEG} /></div>
          <Text variant="footnote" tone="secondary">{t({ en: '8 segments · 240px · small', ko: '세그먼트 8개 · 240px · 작은 크기' })}</Text>
          <div data-lab="many-seg-240" style={{ maxWidth: 240 }}><SegmentedControl aria-label={t({ en: 'Many segments 240', ko: '많은 세그먼트 240' })} size="sm" defaultValue="all" options={MANY_SEG.slice(0, 8)} /></div>
          <Text variant="footnote" tone="secondary">{t({ en: 'Some disabled · 360px', ko: '일부 비활성 · 360px' })}</Text>
          <div data-lab="many-seg-disabled" style={{ maxWidth: 360 }}><SegmentedControl aria-label={t({ en: 'Many segments, some disabled', ko: '많은 세그먼트 일부 비활성' })} defaultValue="all" options={MANY_SEG.map((o, i) => (i % 4 === 1 ? { ...o, disabled: true } : o))} /></div>
          <Text variant="footnote" tone="secondary">{t({ en: 'Controlled value not applied · 360px (the parent does not update value)', ko: '반영되지 않는 제어 값 · 360px (부모가 value를 바꾸지 않음)' })}</Text>
          <div data-lab="many-seg-refused" style={{ maxWidth: 360 }}><SegmentedControl aria-label={t({ en: 'Many segments, refused', ko: '많은 세그먼트 변경 거부' })} value="doc" onChange={() => setTries((x) => x + 1)} options={MANY_SEG} /></div>
        </Demo>
        <Demo col data-lab="many-tabs">
          <Text variant="footnote" tone="secondary">{t({ en: '9 tabs · 360px · with a search button', ko: '탭 9개 · 360px · 검색 버튼 포함' })}</Text>
          <div data-lab="many-tabs-360-action" style={{ maxWidth: 360 }}>
            <TabBar draggable defaultValue="home" aria-label={t({ en: 'Many tabs 360 with search', ko: '많은 탭 360 검색' })} action={<TabBarAction icon={<Search />} label={t({ en: 'Search', ko: '검색' })} />}>{manyTabs(t)}</TabBar>
          </div>
          <Text variant="footnote" tone="secondary">{t({ en: '9 tabs · 360px', ko: '탭 9개 · 360px' })}</Text>
          <div data-lab="many-tabs-360" style={{ maxWidth: 360 }}><TabBar draggable defaultValue="settings" aria-label={t({ en: 'Many tabs 360', ko: '많은 탭 360' })}>{manyTabs(t)}</TabBar></div>
          <Text variant="footnote" tone="secondary">{t({ en: '7 tabs · 300px · with a search button', ko: '탭 7개 · 300px · 검색 버튼 포함' })}</Text>
          <div data-lab="many-tabs-300-action" style={{ maxWidth: 300 }}>
            <TabBar draggable defaultValue="home" aria-label={t({ en: 'Many tabs 300 with search', ko: '많은 탭 300 검색' })} action={<TabBarAction icon={<Search />} label={t({ en: 'Search', ko: '검색' })} />}>{manyTabs(t).slice(0, 7)}</TabBar>
          </div>
          <Text variant="footnote" tone="secondary">{t({ en: '9 tabs · 300px · icons only (showLabels={false})', ko: '탭 9개 · 300px · 아이콘만(showLabels={false})' })}</Text>
          <div data-lab="many-tabs-300-compact" style={{ maxWidth: 300 }}><TabBar draggable showLabels={false} defaultValue="home" aria-label={t({ en: 'Many tabs 300 icons only', ko: '많은 탭 300 아이콘만' })}>{manyTabs(t)}</TabBar></div>
          <Text variant="footnote" tone="secondary">{t({ en: 'Icons only · a tab without an icon shows its label', ko: '아이콘만 · 아이콘 없는 탭은 라벨을 표시함' })}</Text>
          <div data-lab="tabs-icons-text" style={{ maxWidth: 300 }}><TabBar showLabels={false} defaultValue="home" aria-label={t({ en: 'Icons only, one text tab', ko: '아이콘만, 텍스트 탭 하나' })}>{[<Tab key="home" value="home" label={t({ en: 'Home', ko: '홈' })} icon={<Home />} />, <Tab key="map" value="map" label={t({ en: 'Map', ko: '지도' })} icon={<Map />} />, <Tab key="more" value="more" label={t({ en: 'More', ko: '더 보기' })} />]}</TabBar></div>
        </Demo>
      </Section>

      <Section title={t({ en: 'No width of their own', ko: '자체 폭이 없는 컴포넌트' })}>
        <Demo col data-lab="fill">
          {/* a divider and a slider in a column that centres its items, and a slider beside a label in a row */}
          <Stack align="center" gap={3} data-lab="fill-column" style={{ width: 320 }}>
            <Text>{t({ en: 'Centred column', ko: '가운데 정렬 세로 스택' })}</Text>
            <Divider />
            <Slider aria-label={t({ en: 'Slider in a centred column', ko: '가운데 정렬 세로 스택의 슬라이더' })} defaultValue={40} />
            {/* with margins: the width left after them, not the column's whole width plus them */}
            <Divider data-lab="fill-inset" style={{ marginInline: 16 }} />
            <Slider data-lab="fill-inset" style={{ marginInline: 16 }} aria-label={t({ en: 'Slider with margins in a centred column', ko: '가운데 정렬 세로 스택에서 여백을 준 슬라이더' })} defaultValue={40} />
          </Stack>
          <Stack direction="row" align="center" gap={3} data-lab="fill-row" style={{ width: 320 }}>
            <Text style={{ flex: 'none' }}>{t({ en: 'Volume', ko: '음량' })}</Text>
            <Slider aria-label={t({ en: 'Slider beside a label', ko: '라벨 옆의 슬라이더' })} defaultValue={40} />
          </Stack>
        </Demo>
      </Section>

      <Section title={t({ en: 'Disabled', ko: '비활성' })}>
        <Demo data-lab="disabled">
          <Button variant="filled" disabled>{t({ en: 'Disabled button', ko: '비활성 버튼' })}</Button>
          <IconButton icon={<Share />} label={t({ en: 'Disabled icon button', ko: '비활성 아이콘 버튼' })} disabled />
          <Switch data-case="disabled-switch" aria-label={t({ en: 'Disabled switch', ko: '비활성 스위치' })} disabled />
          <Switch aria-label={t({ en: 'Disabled switch, on', ko: '켜진 채 비활성인 스위치' })} disabled defaultChecked />
          <div style={{ width: 200 }}><Slider aria-label={t({ en: 'Disabled slider', ko: '비활성 슬라이더' })} disabled defaultValue={40} /></div>
          <SegmentedControl aria-label={t({ en: 'Some disabled', ko: '일부 비활성' })} defaultValue="a" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B', disabled: true, dataAttributes: { 'data-case': 'b' } }, { value: 'c', label: 'C' }]} />
          <TextField label={t({ en: 'Disabled field', ko: '비활성 필드' })} disabled defaultValue={t({ en: 'Can’t be edited', ko: '수정할 수 없음' })} />
        </Demo>
      </Section>

      <Section title={t({ en: 'Controlled values not applied (the parent does not update value)', ko: '반영되지 않는 제어 값 (부모가 value를 바꾸지 않음)' })}>
        <Demo data-lab="refused">
          <Switch aria-label={t({ en: 'Refused switch', ko: '변경 거부 스위치' })} checked={refused} onChange={() => setTries((x) => x + 1)} />
          <div style={{ width: 200 }}><Slider aria-label={t({ en: 'Refused slider', ko: '변경 거부 슬라이더' })} value={30} onChange={() => setTries((x) => x + 1)} /></div>
          <SegmentedControl aria-label={t({ en: 'Refused segments', ko: '변경 거부 세그먼트' })} value="a" onChange={() => setTries((x) => x + 1)} options={[{ value: 'a', label: 'A', dataAttributes: { 'data-case': 'a' } }, { value: 'b', label: 'B', dataAttributes: { 'data-case': 'b' } }]} />
          <Text variant="footnote" tone="secondary" data-lab="tries">{t({ en: `Tries ${tries}`, ko: `시도 ${tries}` })}</Text>
        </Demo>
      </Section>

      <Section title={t({ en: 'Limits and empty states', ko: '경계값과 빈 상태' })}>
        <Demo col data-lab="bounds">
          <Stepper data-case="bounded" label={t({ en: 'Bounded stepper', ko: '경계 스테퍼' })} value={n} onChange={setN} min={0} max={3} />
          <Progress value={150} label={t({ en: 'Progress over the maximum', ko: '최댓값을 넘는 진행률' })} />
          <Progress value={-20} label={t({ en: 'Negative progress', ko: '음수 진행률' })} />
          <PageControl count={1} label={t({ en: 'Photo', ko: '사진' })} />
          <List data-lab="empty-list" />
          <SearchField placeholder={t({ en: 'Empty search', ko: '빈 검색' })} />
          <ButtonGroup><IconButton icon={<Bell />} label={t({ en: 'Notifications', ko: '알림' })} /><IconButton icon={<Trash2 />} label={t({ en: 'Delete', ko: '삭제' })} /></ButtonGroup>
        </Demo>
      </Section>

      <Section title={t({ en: 'Pickers', ko: '선택기' })}>
        <Demo col data-lab="select">
          <div style={{ maxWidth: 320 }}><Select data-case="long" label={t({ en: '40 long items', ko: '긴 항목 40개' })} placeholder={t({ en: 'Choose one', ko: '선택하세요' })} options={Array.from({ length: 40 }, (_, i) => ({ value: `o${i}`, label: i % 7 === 3 ? `${i + 1}. ${LONG}` : t({ en: `Item ${i + 1}`, ko: `${i + 1}번 항목` }), disabled: i % 9 === 5, dataAttributes: { 'data-case': `item-${i + 1}` } }))} /></div>
          <div style={{ maxWidth: 320 }}><Select data-case="refused" label={t({ en: 'Refused select', ko: '변경 거부 셀렉트' })} value="a" onChange={() => setTries((x) => x + 1)} options={[{ value: 'a', label: t({ en: 'A', ko: '가' }) }, { value: 'b', label: t({ en: 'B', ko: '나' }), dataAttributes: { 'data-case': 'b' } }]} /></div>
          <div style={{ maxWidth: 320 }}><Select data-case="disabled" label={t({ en: 'Disabled select', ko: '비활성 셀렉트' })} disabled options={[{ value: 'a', label: t({ en: 'A', ko: '가' }) }]} /></div>
          <div style={{ maxWidth: 320 }}><DatePicker data-case="this-month" label={t({ en: 'This month only', ko: '이번 달만' })} locale={locale} min={new Date(new Date().getFullYear(), new Date().getMonth(), 1)} max={new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)} /></div>
          <Checkbox label={LONG} description={LONG} />
          <div data-lab="inner-scroll" style={{ height: 180, overflow: 'auto', border: '1px dashed var(--sg-separator)', borderRadius: 12, padding: 12 }}>
            <div style={{ height: 120 }}>{t({ en: 'Inner scroll area ↓', ko: '안쪽 스크롤 영역 ↓' })}</div>
            <Select label={t({ en: 'Select inside a scroll area', ko: '스크롤 영역 안의 셀렉트' })} options={[{ value: 'a', label: t({ en: 'A', ko: '가' }) }, { value: 'b', label: t({ en: 'B', ko: '나' }) }, { value: 'c', label: t({ en: 'C', ko: '다' }) }]} />
            <div style={{ height: 300 }} />
          </div>
        </Demo>
      </Section>

      <Section title={t({ en: 'Names: a short label, a longer accessible name (#120)', ko: '이름: 짧은 라벨과 더 긴 접근성 이름 (#120)' })} intro={<L
        en="Fields given both a visible label and an aria-label are named by the aria-label; Select and the pickers take their built-in name when given neither. The e2e selection suite reads these names, and Select's value, from the browser."
        ko="보이는 라벨과 aria-label을 둘 다 받은 필드는 aria-label로 읽히고, 셀렉트와 선택기는 둘 다 없을 때 내장 이름으로 읽힙니다. e2e selection 검사가 브라우저에서 이 이름과 셀렉트의 값을 읽습니다." />}>
        <Demo col data-lab="names">
          <div style={{ maxWidth: 320 }}><Select label="B" aria-label={t({ en: 'Call to compare (B)', ko: '비교할 호출 (B)' })} defaultValue="a" options={[{ value: 'a', label: t({ en: 'Apple', ko: '사과' }) }, { value: 'b', label: t({ en: 'Banana', ko: '바나나' }) }]} /></div>
          <div style={{ maxWidth: 320 }}><Select label="A" options={[{ value: 'a', label: t({ en: 'Apple', ko: '사과' }) }, { value: 'b', label: t({ en: 'Banana', ko: '바나나' }) }]} /></div>
          <div style={{ maxWidth: 320 }}><Select options={[{ value: 'a', label: t({ en: 'Apple', ko: '사과' }) }, { value: 'b', label: t({ en: 'Banana', ko: '바나나' }) }]} /></div>
          <div><Select variant="filter" label={t({ en: 'Fruit', ko: '과일' })} defaultValue="a" options={[{ value: 'a', label: t({ en: 'Apple', ko: '사과' }) }, { value: 'b', label: t({ en: 'Banana', ko: '바나나' }) }]} /></div>
          <div style={{ maxWidth: 320 }}><DatePicker label="B" aria-label={t({ en: 'Call to compare (B)', ko: '비교할 호출 (B)' })} locale={locale} defaultValue={new Date(2026, 2, 5, 12)} format={() => '2026-03-05'} /></div>
          <div style={{ maxWidth: 320 }}><DatePicker locale={locale} defaultValue={new Date(2026, 2, 5, 12)} format={() => '2026-03-05'} /></div>
          <div style={{ maxWidth: 320 }}><DateRangePicker locale={locale} defaultValue={{ start: new Date(2026, 2, 5, 12), end: new Date(2026, 2, 7, 12) }} format={() => '03-05 – 03-07'} /></div>
          <div style={{ maxWidth: 320 }}><TimePicker locale={locale} hour12={false} defaultValue="09:30" /></div>
          <div style={{ maxWidth: 320 }}><Combobox label="B" aria-label={t({ en: 'Call to compare (B)', ko: '비교할 호출 (B)' })} options={[{ value: 'a', label: t({ en: 'Apple', ko: '사과' }) }]} /></div>
          <RadioGroup label="B" aria-label={t({ en: 'Call to compare (B)', ko: '비교할 호출 (B)' })} direction="row"><Radio value="a" label={t({ en: 'Apple', ko: '사과' })} /><Radio value="b" label={t({ en: 'Banana', ko: '바나나' })} /></RadioGroup>
        </Demo>
      </Section>

      <Section title={t({ en: 'A2UI: tokens too long for a word', ko: 'A2UI: 단어로 보기엔 긴 토큰' })} intro={<L
        en="A long username, URL, ID and email address in Chat Message and Contact Card wrap within their cards; a short label beside a long sentence stays on one line."
        ko="Chat Message와 Contact Card 안의 긴 사용자 이름, URL, ID, 이메일 주소는 카드 안에서 줄바꿈됩니다. 긴 문장 옆의 짧은 라벨은 중간에 끊기지 않고 한 줄을 유지합니다." />}>
        <Demo>
          <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}><A2uiLong width={320} /><A2uiLong width={390} /></div>
        </Demo>
      </Section>
      <Section title={t({ en: 'A selected message without an author or meta line', ko: '작성자 줄과 meta 줄이 없는 선택한 메시지' })} intro={<L
        en="The check sits beside the actions, in room kept for it whether selected or not. With an action that renders nothing (a copy button with no text yet), it goes under the content and no actions group is left."
        ko="체크는 동작 버튼 옆, 선택하지 않았을 때도 비워 둔 자리에 놓입니다. 아무것도 그리지 않는 동작(아직 텍스트가 없는 복사 버튼)만 있으면 체크는 내용 아래에 놓이고 동작 그룹은 남지 않습니다." />}>
        <Demo col>
          <SelectableMessage speaker="user" />
          <SelectableMessage speaker="assistant" />
          <div data-lab="message-check-empty"><Message speaker="assistant" selected actions={<MessageCopyButton copyText="" />}>{t({ en: 'Thinking…', ko: '생각하는 중…' })}</Message></div>
        </Demo>
      </Section>
      <Section title={t({ en: 'Panels inside a rounded frame (#484)', ko: '둥근 틀 안의 패널 (#484)' })} intro={<L
        en={<>The floating sidebar and split view panels sit 12 px inside a frame with a 28 px corner radius, with 12 px between panels. The frame passes its radius down through <Code>--sg-frame-radius</Code>. The sidebar subtracts the inset and uses the resulting 16 px for <Code>--sg-sidebar-radius</Code>. The sidebar footer button and the icon buttons at the ends of the attached app bar follow their respective corner radii.</>}
        ko={<>모서리 반경이 28px인 틀 안에 떠 있는 사이드바와 분할 뷰 패널을 배치했습니다. 틀과 패널 사이, 패널과 패널 사이의 간격은 모두 12px입니다. 틀은 <Code>--sg-frame-radius</Code>로 모서리 반경을 넘기고, 사이드바는 이 반경에서 틀과의 간격을 뺀 16px을 <Code>--sg-sidebar-radius</Code>로 씁니다. 사이드바 푸터의 버튼과 가장자리에 붙은 앱 바 양 끝의 아이콘 버튼은 각자 놓인 모서리의 반경을 따릅니다.</>} />}>
        <Demo data-lab="frame-panels" style={{ padding: 16 }}>
          {/* on a phone the sidebar would leave the panels no room: the panels alone, their bar's corners still checked */}
          <style>{'@media (max-width: 600px) { .lab-frame__sidebar { display: none !important; } }'}</style>
          <div style={{ '--sg-frame-radius': '28px', borderRadius: 'var(--sg-frame-radius)', padding: 12, gap: 12, display: 'flex', height: 300, width: '100%', background: 'var(--sg-bg-grouped)', boxShadow: 'inset 0 0 0 1px var(--sg-separator)' } as CSSProperties}>
            <Sidebar aria-label={t({ en: 'Projects', ko: '프로젝트' })} style={{ '--sg-sidebar-radius': 'calc(var(--sg-frame-radius) - 12px)', width: 200, flex: 'none', color: 'var(--sg-label)' } as CSSProperties} className="lab-frame__sidebar"
              footer={<Button variant="tinted" size="sm" block>{t({ en: 'New project', ko: '새 프로젝트' })}</Button>}>
              <SidebarSection header={t({ en: 'Projects', ko: '프로젝트' })}>
                <SidebarItem icon={<Home />} selected>{t({ en: 'Garden', ko: '텃밭' })}</SidebarItem>
                <SidebarItem icon={<Map />}>{t({ en: 'Trips', ko: '여행' })}</SidebarItem>
              </SidebarSection>
            </Sidebar>
            <SplitView variant="panels" breakpoint={520} sideSize={160} style={{ flex: 1, minWidth: 0 }} sideLabel={t({ en: 'Details', ko: '세부 정보' })} side={<Stack style={{ padding: 16 }}><Text tone="secondary">{t({ en: 'Details', ko: '세부 정보' })}</Text></Stack>}>
              <AppBar attached level={3} style={{ position: 'relative' }} title={t({ en: 'Garden', ko: '텃밭' })}
                leading={<IconButton icon={<Search />} label={t({ en: 'Search', ko: '검색' })} />}
                trailing={<IconButton icon={<Share />} label={t({ en: 'Share', ko: '공유' })} />} />
              <Stack style={{ padding: 16 }}><Text>{t({ en: 'Water the tomatoes in the morning.', ko: '토마토는 아침에 물을 주세요.' })}</Text></Stack>
            </SplitView>
          </div>
        </Demo>
      </Section>
      <Section title={t({ en: 'Table cells with several controls (#600)', ko: '컨트롤이 여러 개인 표 셀 (#600)' })} intro={<L
        en="A cell with one control hands it the focus. A cell with several controls, a text field or a segmented control keeps the focus itself: F2 goes in (Enter too, when rows have no action of their own), Tab goes round its controls, and Escape comes back out to the cell."
        ko="컨트롤이 하나인 셀은 그 컨트롤이 포커스를 받습니다. 컨트롤이 여러 개이거나 텍스트 필드나 세그먼트 컨트롤이 있는 셀은 셀 자체가 포커스를 받습니다. F2로 들어가고(행에 자체 동작이 없으면 Enter로도), Tab으로 셀 안의 컨트롤 사이를 이동하며, Esc를 누르면 셀로 돌아옵니다." />}>
        <Demo col><TableCellsLab t={t} /></Demo>
      </Section>
      <Section title={t({ en: 'A pushed page with a large title (#600)', ko: '큰 제목이 있는 페이지로 들어갈 때 (#600)' })} intro={<L
        en="Activate the row with the keyboard to open the next page and move focus to its title. At the top of the page, the focus ring surrounds the large title. As you scroll down, the ring moves to the smaller title in the app bar once that title becomes more visible."
        ko="키보드로 행을 선택해 다음 페이지를 열면 큰 제목으로 포커스가 이동합니다. 페이지 맨 위에서는 큰 제목에 포커스 링이 표시됩니다. 아래로 스크롤해 앱 바의 작은 제목이 더 또렷해지면 포커스 링도 작은 제목으로 옮겨 갑니다." />}>
        <Demo col><NavLargeLab t={t} /></Demo>
      </Section>
      <Section title={t({ en: 'Timeline: a step is removed as the current step moves (#604)', ko: '타임라인: 현재 단계가 옮겨 가면서 다른 단계가 빠질 때 (#604)' })} intro={<L
        en="The button takes the first step out and makes the last one current; pressed again, it puts the first step back and makes the second current. The dot leaves the mark of the step that was current and arrives at the mark of the new one, while the first step's row folds away or opens above them."
        ko="버튼을 누르면 첫 단계가 빠지고 마지막 단계가 현재 단계가 됩니다. 다시 누르면 첫 단계가 돌아오고 두 번째 단계가 현재 단계가 됩니다. 위에서 첫 단계의 행이 접히거나 펼쳐지는 동안에도 점은 바뀌기 전 현재 단계의 표시에서 출발해 새 현재 단계의 표시에 도착합니다." />}>
        <Demo col data-lab="timeline-steps"><TimelineStepsLab t={t} /></Demo>
      </Section>
      <Section title={t({ en: 'Charts: too many bars for the width, an area below zero (#604)', ko: '차트: 폭에 비해 너무 많은 막대, 0 아래의 영역 (#604)' })} intro={<L
        en="Sixty categories of two series in 340 px leave each bar under 2 px of space: every bar is still drawn, with a gap a quarter of that space. The area's fill closes on the zero line, which is on the scale whichever side of it the values are, and fades from the data line to zero."
        ko="340px에 두 계열을 60개 범주로 그리면 막대 하나의 자리가 2px도 안 됩니다. 그래도 모든 막대가 그려지고, 막대 사이 틈은 막대 자리의 4분의 1입니다. 영역은 0 기준선에서 닫힙니다. 값이 0의 어느 쪽에 있든 축에 0이 들어가고, 채움은 선에서 0 쪽으로 옅어집니다." />}>
        <Demo col data-lab="chart-limits"><ChartLimitsLab t={t} /></Demo>
      </Section>
      <Section title={t({ en: 'Breadcrumbs: options changed while in use (#623)', ko: '브레드크럼: 쓰는 동안 바뀌는 옵션 (#623)' })} intro={<L
        en="When the level that has focus folds, focus goes to the … button; when that button goes, focus goes to the first level that comes back. An open menu closes when the path gets shorter. Choosing a folded link follows it."
        ko="포커스가 있는 단계가 접히면 포커스는 … 버튼으로 가고, 그 버튼이 없어지면 다시 나온 첫 단계로 갑니다. 열린 메뉴는 경로가 짧아지면 닫힙니다. 접힌 링크를 고르면 그 링크로 이동합니다." />}>
        <Demo col><TrailLab t={t} /></Demo>
      </Section>
      <Section title={t({ en: 'Rapid presses', ko: '빠르게 여러 번 누르기' })}>
        <Demo data-lab="spam">
          <Button ref={menuBtn} variant="tinted" data-case="toggle-menu" onClick={() => setMenu((v) => !v)} aria-haspopup="menu" aria-expanded={menu}>{t({ en: 'Toggle menu', ko: '메뉴 토글' })}</Button>
          <Menu open={menu} onClose={() => setMenu(false)} anchor={menuBtn.current} aria-label={t({ en: 'Rapid-press menu', ko: '연타 메뉴' })}>
            <MenuItem>{t({ en: 'One', ko: '하나' })}</MenuItem><MenuItem>{t({ en: 'Two', ko: '둘' })}</MenuItem>
          </Menu>
          <Button variant="neutral" data-case="open-dialog" onClick={() => setDlg(true)}>{t({ en: 'Dialog', ko: '대화상자' })}</Button>
          <Dialog open={dlg} onClose={() => setDlg(false)} title={t({ en: 'Rapid-press dialog', ko: '연타 대화상자' })} dismissible actions={<Button variant="filled" onClick={() => setDlg(false)}>{t({ en: 'Close', ko: '닫기' })}</Button>}>{t({ en: 'Content', ko: '내용' })}</Dialog>
        </Demo>
      </Section>
      <Section title={t({ en: 'Inside a shadow root', ko: 'shadow root 안에서' })} intro={<L
        en="The demo renders inside an open shadow root, with the stylesheet loaded both there and in the document. The menu and dialog open in the document and return focus to their respective triggers when closed. Use the arrow keys to navigate the tabs and choice list, and submit the form to commit the number being typed. Reversing the span chart's lanes keeps focus on the bar. Removing a bar with the button outside the chart leaves focus on that button."
        ko="열린 shadow root 안에 렌더링하고, shadow root와 문서 양쪽에 스타일시트를 넣었습니다. 메뉴와 대화상자는 문서에 열리고, 닫으면 각각을 연 버튼으로 포커스가 돌아갑니다. 탭과 선택 목록에서는 방향키로 이동할 수 있고, 폼을 제출하면 입력 중인 숫자가 반영됩니다. 구간 차트에서 레인 순서를 뒤집어도 막대에 포커스가 유지됩니다. 차트 밖의 버튼으로 막대를 제거하면 포커스는 그 버튼에 남습니다." />}>
        {/* a column: the demo takes the panel's width, not its contents' (a chart in it that measured its box before the
            root's stylesheet loaded kept the width it saw, a different one on each load) */}
        <Demo col><ShadowLab /></Demo>
      </Section>
      <Section title={t({ en: 'Arabic with URLs, numbers and code (#817)', ko: 'URL, 숫자, 코드가 섞인 아랍어 (#817)' })} intro={<L
        en="A right-to-left conversation, its sources, two attachments, a table and a text field. URLs, order numbers, negative amounts and commands each read left to right within the Arabic, a name that does not fit is cut at its end, and copying gives the text in the order it is read."
        ko="오른쪽에서 왼쪽으로 쓰는 대화와 출처, 첨부 파일 두 개, 표, 텍스트 필드입니다. URL, 주문 번호, 음수 금액, 명령은 아랍어 문장 안에서도 각각 왼쪽에서 오른쪽으로 읽히고, 다 들어가지 않는 이름은 끝이 잘리며, 텍스트는 읽는 순서대로 복사됩니다." />}>
        <Demo col data-demo="mixed-scripts"><MixedScripts t={t} /></Demo>
      </Section>
      <Section title={t({ en: 'A table, a form and a date and time picker with the same starting state (#817)', ko: '처음 상태가 항상 같은 표, 폼, 날짜와 시간 선택기 (#817)' })} intro={<L
        en="A table with a frozen column and two selected rows, a form with filled, invalid, disabled and empty fields, and a filled date and time picker with room under it for its panel. They start in the same state on every load, and the visual checks compare pictures of that starting state. You can still change them."
        ko="고정 열이 있고 두 행이 선택된 표, 값이 입력된 필드·오류가 있는 필드·비활성 필드·빈 필드가 있는 폼, 그리고 값이 있고 아래에 패널이 열릴 자리가 있는 날짜와 시간 선택기입니다. 페이지를 열 때마다 같은 상태로 시작하며, 시각 검사는 이 처음 상태의 이미지를 비교합니다. 값은 직접 바꿔 볼 수 있습니다." />}>
        <Demo col data-demo="fixed-table"><FixedTable t={t} /></Demo>
        <Demo col data-demo="fixed-form"><FixedForm t={t} /></Demo>
        <Demo col data-demo="fixed-datetime"><FixedDateTime t={t} /></Demo>
      </Section>
      {DIRS && <OtherWay />}
      <ListSection level={3} header={t({ en: 'End', ko: '끝' })}><Stack><Text tone="tertiary">—</Text></Stack></ListSection>
      <PageSource file="pages/lab.tsx" />
    </Page>
  );
}
