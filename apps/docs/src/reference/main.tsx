/* The reference (reference/): the guides, and one entry per export — a component's options and its spec, a type's
   fields or definition, a hook's or a function's signature — chosen from a rail of them all, in four sections (components,
   types, hooks, functions), each A to Z. The demos are in the gallery (gallery/), the introduction at the root.
   Hashes: #/ the index, #/Button an entry, #/Button/parts a section of a component's, #/guide/start a guide, #/page/table a former API tab's entries. */
import { StrictMode, Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@satin-glass/react/styles.css';
import '../docs.css';
import { SearchField, SidebarItem, SidebarSection } from '@satin-glass/react';
import { Accessibility, Blocks, ClipboardList, FlaskConical, LayoutGrid, ListRestart, Rocket, Rows3, Shapes, Split, SwatchBook, Variable, type LucideIcon } from 'lucide-react';
import { LangProvider, useLang, useT, type Pair } from '../i18n';
import { Frame, Themed } from '../frame';
import { PageBoundary, fetched } from '../boundary';
import { NotFound } from '../not-found';
import { keepScroll } from '../scroll';
import { partsOf } from '../address';
import { LEGACY_API } from '../legacy';
import { NoMatch, matches, searchKey } from '../search';
import { CallableSheet, GROUPS, Index, SECTIONS, Sheet, TypeSheet, groupOf, kept, own } from './entry';

const guides = () => fetched(import('../pages/guides'));
const GUIDES: { id: string; label: Pair; icon: LucideIcon; el: ReturnType<typeof lazy> }[] = [
  { id: 'start', label: { en: 'Getting started', ko: '시작하기' }, icon: Rocket, el: lazy(() => guides().then((m) => ({ default: m.GettingStarted }))) },
  { id: 'choosing', label: { en: 'Choosing a component', ko: '컴포넌트 고르기' }, icon: Split, el: lazy(() => fetched(import('../pages/guides-choosing')).then((m) => ({ default: m.Choosing }))) },
  { id: 'density', label: { en: 'Density', ko: '밀도' }, icon: Rows3, el: lazy(() => fetched(import('../pages/guides-density')).then((m) => ({ default: m.Density }))) },
  { id: 'icons', label: { en: 'Icons', ko: '아이콘' }, icon: Shapes, el: lazy(() => fetched(import('../pages/guides-icons')).then((m) => ({ default: m.Icons }))) },
  { id: 'states', label: { en: 'Loading, empty and failed', ko: '로딩, 빈 상태, 실패' }, icon: ListRestart, el: lazy(() => fetched(import('../pages/guides-states')).then((m) => ({ default: m.States }))) },
  { id: 'theming', label: { en: 'Theming', ko: '테마' }, icon: SwatchBook, el: lazy(() => guides().then((m) => ({ default: m.Theming }))) },
  { id: 'tokens', label: { en: 'Tokens', ko: '토큰' }, icon: Variable, el: lazy(() => fetched(import('../pages/guides-tokens')).then((m) => ({ default: m.Tokens }))) },
  { id: 'forms', label: { en: 'Forms', ko: '폼' }, icon: ClipboardList, el: lazy(() => guides().then((m) => ({ default: m.Forms }))) },
  { id: 'a11y', label: { en: 'Accessibility', ko: '접근성' }, icon: Accessibility, el: lazy(() => guides().then((m) => ({ default: m.Accessibility }))) },
  { id: 'integration', label: { en: 'Integration', ko: '연동' }, icon: Blocks, el: lazy(() => guides().then((m) => ({ default: m.Integration }))) },
  { id: 'testing', label: { en: 'Testing and support', ko: '테스트와 지원' }, icon: FlaskConical, el: lazy(() => fetched(import('../pages/guides-testing')).then((m) => ({ default: m.Testing }))) },
];
/* the gallery pages whose former API tab #/page/<id> lists (their names, for the index's note) */
const GALLERY_LABELS: Record<string, Pair> = {
  buttons: { en: 'Buttons', ko: '버튼' }, inputs: { en: 'Inputs', ko: '입력' }, selection: { en: 'Selection', ko: '선택' },
  navigation: { en: 'Navigation', ko: '내비게이션' }, lists: { en: 'Lists and display', ko: '목록과 표시' }, feedback: { en: 'Status and feedback', ko: '상태와 피드백' },
  conversation: { en: 'Conversation', ko: '대화' }, overlays: { en: 'Overlays', ko: '오버레이' }, display: { en: 'Layout and media', ko: '레이아웃과 미디어' },
  table: { en: 'Tables', ko: '표' }, charts: { en: 'Charts and measures', ko: '차트와 지표' }, type: { en: 'Typography', ko: '타이포그래피' },
};

/* the rail's key for what is open: an entry's name, 'guide/<id>', '' (the index), or null for an address that names
   nothing here, more after a name included */
const keyOf = (hash: string) => {
  const parts = partsOf(hash);
  if (!parts || parts.length > 2) return null;
  const [a = '', b] = parts;
  if (b === undefined) return !a || groupOf(a) ? a : null;
  if (a === 'guide' && GUIDES.some((g) => g.id === b)) return `guide/${b}`;
  /* a former API tab's entries (#/page/table, an old link's): no row of the rail is that page */
  if (a === 'page' && own(LEGACY_API, b)) return `page/${b}`;
  /* a section of a component's entry: the entry */
  return groupOf(a) === 'components' && SECTIONS.includes(b) ? a : null;
};
/* the section an entry's address names, or '' */
const sectionOf = (hash: string) => { const [a = '', b = ''] = partsOf(hash) ?? []; return keyOf(hash) === a ? b : ''; };

function useHashState() {
  const [hash, setHash] = useState(() => location.hash);
  useEffect(() => {
    const on = () => {
      /* back to the index from an entry: remember which, to put focus on its row */
      const was = keyOf(hash), now = keyOf(location.hash);
      if (was && !was.startsWith('guide/') && now === '') kept.from = was;
      kept.moved = true;
      setHash(location.hash);
    };
    addEventListener('hashchange', on); return () => removeEventListener('hashchange', on);
  }, [hash]);
  return hash;
}

function View({ hash }: { hash: string }) {
  const key = keyOf(hash);
  if (key === null) return <NotFound doc="reference" hash={hash} />;
  if (!key) return <Index />;
  const [a, b] = key.split('/');
  if (a === 'guide') { const G = GUIDES.find((x) => x.id === b)!.el; return <Suspense fallback={<div className="docs__page" />}><G /></Suspense>; }
  if (a === 'page') return <Index key={`page/${b}`} only={LEGACY_API[b]} from={{ id: b, label: GALLERY_LABELS[b] ?? { en: b, ko: b } }} />;
  const g = groupOf(a);
  if (g === 'components') return <Suspense fallback={<div className="docs__page" />}><Sheet key={a} name={a} hash={hash} section={sectionOf(hash)} /></Suspense>;
  if (g === 'types') return <TypeSheet key={a} name={a} />;
  return <CallableSheet key={a} name={a} />;
}

/* the rail: the guides, then the components, the types, the hooks and the functions, each A to Z, narrowed by its
   search; the open one marked.
   The open row is brought to the middle of the list when the reference opens on it, and again whenever it is out of
   the list's view as another opens (from the index, Back, the next entry) or a search that hid it is cleared. The list
   alone scrolls, so the search above it stays in view even when a short window scrolls the whole sidebar. The
   sections are the list's own children (the sidebar watches them for its fades). */
function Rail({ current, close, q }: { current: string | null; close: () => void; q: string }) {
  const t = useT();
  const k = searchKey(q);
  const groups = GROUPS.map((g) => ({ ...g, names: g.names.filter((n) => matches(n, k)) }));
  const first = useRef(true);
  useLayoutEffect(() => {
    /* the rail's row, not the drawer's link to this document above it (also the page in the drawer) */
    const el = document.querySelector<HTMLElement>('.docs__nav .sg-sidebar__item[aria-current="page"]'), list = el?.closest('nav');
    if (!el || !list) return;
    const r = el.getBoundingClientRect(), lr = list.getBoundingClientRect();
    if (first.current || r.top < lr.top || r.bottom > lr.bottom) list.scrollTop += r.top - lr.top - (lr.height - r.height) / 2;
    first.current = false;
  }, [current, k]);
  return (
    <>
      {!k && (
        <SidebarSection header={t({ en: 'Guides', ko: '가이드' })}>
          <SidebarItem href="#/" icon={<LayoutGrid />} selected={current === ''} onClick={close}>{t({ en: 'All entries', ko: '전체 항목' })}</SidebarItem>
          {GUIDES.map((g) => <SidebarItem key={g.id} href={`#/guide/${g.id}`} icon={<g.icon />} selected={current === `guide/${g.id}`} onClick={close}>{t(g.label)}</SidebarItem>)}
        </SidebarSection>
      )}
      {groups.filter((g) => g.names.length > 0).map((g) => (
        <SidebarSection key={g.id} header={t(g.label)}>
          {g.names.map((n) => <SidebarItem key={n} href={`#/${n}`} selected={current === n} onClick={close}><code className="ref__name">{n}</code></SidebarItem>)}
        </SidebarSection>
      ))}
      <div role="status">{groups.every((g) => !g.names.length) && <p className="ref__none"><NoMatch k={k} /></p>}</div>
    </>
  );
}

/* the open page's name for the window's title: an entry's, a guide's, a former API tab's; none for the index */
function titleOf(current: string | null, t: (p: Pair) => string) {
  if (current === null) return t({ en: 'Entry not found', ko: '항목을 찾을 수 없음' });
  if (current.startsWith('guide/')) { const g = GUIDES.find((x) => `guide/${x.id}` === current); return g ? t(g.label) : undefined; }
  if (current.startsWith('page/')) { const id = current.slice(5); return t(GALLERY_LABELS[id] ?? { en: id, ko: id }); }
  return current || undefined;
}

function Reference() {
  const hash = useHashState();
  const t = useT(), lang = useLang();
  const current = keyOf(hash);
  /* the rail's search sits in the sidebar's head, so it stays in view however far the rail is scrolled */
  const [q, setQ] = useState('');
  const search = (
    <div className="ref__search">
      {/* named for what it does, narrowing the list beside the page: the index has a search of its own over its entries */}
      <SearchField aria-label={t({ en: 'Filter reference list', ko: '레퍼런스 목록 필터' })} placeholder={t({ en: 'Filter…', ko: '필터…' })} value={q} onChange={(e) => setQ(e.target.value)} clearable />
    </div>
  );
  return (
    <Frame doc="reference" label={t({ en: 'Reference', ko: '레퍼런스' })} title={titleOf(current, t)} page={current ?? hash} hash={hash} extra={search} nav={(close) => <Rail current={current} close={close} q={q} />}>
      <PageBoundary page={current ?? hash}><View key={lang} hash={hash} /></PageBoundary>
    </Frame>
  );
}

keepScroll();
createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Themed><Reference /></Themed></LangProvider></StrictMode>);
