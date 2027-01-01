/* Every gallery page once: its hash, its name in both languages, its sidebar group and how to load it. The sidebar,
   the router and the e2e page lists read this; pages load when first opened. Hashes never change (links and tests
   use them); a page that moves keeps its old hash as an alias. The guides are in the reference (reference/). */
import { createElement, lazy, useState, type ComponentType } from 'react';
import {
  LayoutGrid, Palette, Type, Waves, Sparkles, MousePointerClick, TextCursorInput, Navigation as NavIcon, List as ListIcon, PanelTop, Smartphone,
  ClipboardList, FlaskConical, ListChecks, Bot, MessagesSquare, MessageCircleMore, GalleryVerticalEnd, LayoutDashboard, Gauge, Table2, ChartLine, MessageSquareWarning, PanelsTopLeft, Rows3, ListRestart,
  type LucideIcon,
} from 'lucide-react';
import type { Pair } from './i18n';
import { partsOf } from './address';
import { fetched } from './boundary';

export type GroupId = 'home' | 'foundations' | 'components' | 'data' | 'examples';
export const GROUPS: Record<GroupId, Pair> = {
  home: { en: 'Gallery', ko: '갤러리' },
  foundations: { en: 'Foundations', ko: '기초' },
  components: { en: 'Components', ko: '컴포넌트' },
  data: { en: 'Data', ko: '데이터' },
  examples: { en: 'Examples', ko: '예제' },
};

export type Route = { id: string; label: Pair; group: GroupId; icon: LucideIcon; el: ComponentType; aliases?: string[] };

/* a named export of a page module, loaded on first use (or earlier, by prefetchPages). Once its module is in, the page
   renders it directly: a lazy component suspends on its first render even when its module is already loaded, and
   React then holds the page back for at least 300 ms before showing it (its throttle on revealing suspended content),
   which every page paid on every first visit */
const loaders = new Set<() => Promise<unknown>>();
const page = <M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M): ComponentType => {
  let loaded: ComponentType | null = null;
  const get = () => fetched(load()).then((m) => (loaded = m[name] as ComponentType));
  loaders.add(get);
  const Lazy = lazy(() => get().then((c) => ({ default: c })));
  /* decided once per mount: a page first drawn through the lazy component stays on it (once loaded it no longer
     suspends), or React would take the switch to the loaded component for a new page and mount it afresh, losing
     whatever the reader had open (a picker open when the window was resized) */
  return function Page() { const [direct] = useState(() => loaded !== null); return createElement(direct && loaded ? loaded : Lazy); };
};

/* Once the first page is drawn and the browser is idle, fetch every other page's code, one module at a time, so that
   opening a page later shows it at once instead of waiting for its chunks (and the icons they import, each a chunk of
   its own) over the network. Not on a connection that asks to save data or is slow, and not in a browser driven by
   tests (the e2e suites hold a page's chunk back to check what happens while it loads) unless ?prefetch=1. */
let prefetching = false;   /* once per document (StrictMode runs effects twice in development) */
export function prefetchPages() {
  if (prefetching) return;
  const nav = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData || /(^|-)2g$/.test(nav.connection?.effectiveType ?? '')) return;
  if (nav.webdriver && new URLSearchParams(location.search).get('prefetch') !== '1') return;
  prefetching = true;
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 300));
  const queue = [...loaders];
  const next = () => { const load = queue.shift(); if (load) idle(() => { load().catch(() => {}).finally(next); }); };
  idle(next);
}
const foundations = () => import('./pages/foundations');
const components = () => import('./pages/components');

export const ROUTES: Route[] = [
  { id: 'overview', label: { en: 'All pages', ko: '전체 보기' }, group: 'home', icon: LayoutGrid, el: page(() => import('./pages/gallery-home'), 'GalleryHome') },
  { id: 'material', label: { en: 'Material', ko: '재질' }, group: 'foundations', icon: Sparkles, el: page(foundations, 'Material') },
  { id: 'colors', label: { en: 'Colour', ko: '색' }, group: 'foundations', icon: Palette, el: page(foundations, 'Colors') },
  { id: 'type', label: { en: 'Typography', ko: '타이포그래피' }, group: 'foundations', icon: Type, el: page(foundations, 'Typography') },
  { id: 'motion', label: { en: 'Motion', ko: '모션' }, group: 'foundations', icon: Waves, el: page(foundations, 'Motion') },
  { id: 'buttons', label: { en: 'Buttons', ko: '버튼' }, group: 'components', icon: MousePointerClick, el: page(components, 'Buttons') },
  { id: 'inputs', label: { en: 'Inputs', ko: '입력' }, group: 'components', icon: TextCursorInput, el: page(components, 'Inputs') },
  { id: 'selection', label: { en: 'Selection', ko: '선택' }, group: 'components', icon: ListChecks, el: page(() => import('./pages/selection'), 'Selection') },
  { id: 'navigation', label: { en: 'Navigation', ko: '내비게이션' }, group: 'components', icon: NavIcon, el: page(components, 'Navigation') },
  { id: 'lists', label: { en: 'Lists and display', ko: '목록과 표시' }, group: 'components', icon: ListIcon, el: page(components, 'Lists') },
  { id: 'feedback', label: { en: 'Status and feedback', ko: '상태와 피드백' }, group: 'components', icon: MessageSquareWarning, el: page(() => import('./pages/feedback'), 'FeedbackPage') },
  { id: 'conversation', label: { en: 'Conversation', ko: '대화' }, group: 'components', icon: MessagesSquare, el: page(() => import('./pages/conversation'), 'Conversation') },
  { id: 'overlays', label: { en: 'Overlays', ko: '오버레이' }, group: 'components', icon: PanelTop, el: page(components, 'Overlays') },
  { id: 'display', label: { en: 'Layout and media', ko: '레이아웃과 미디어' }, group: 'components', icon: GalleryVerticalEnd, el: page(() => import('./pages/display'), 'Display') },
  { id: 'table', label: { en: 'Tables', ko: '표' }, group: 'data', icon: Table2, el: page(() => import('./pages/table'), 'TablePage') },
  { id: 'charts', label: { en: 'Charts and measures', ko: '차트와 지표' }, group: 'data', icon: ChartLine, el: page(() => import('./pages/charts'), 'ChartsPage') },
  { id: 'showcase', label: { en: 'Showcase', ko: '쇼케이스' }, group: 'examples', icon: Smartphone, el: page(() => import('./pages/showcase'), 'Showcase') },
  { id: 'dashboard', label: { en: 'Dashboard', ko: '대시보드' }, group: 'examples', icon: LayoutDashboard, el: page(() => import('./pages/dashboard'), 'Dashboard') },
  { id: 'evaluation', label: { en: 'Model evaluation', ko: '모델 평가' }, group: 'examples', icon: Gauge, el: page(() => import('./pages/evaluation'), 'Evaluation') },
  { id: 'form', label: { en: 'Form', ko: '폼' }, group: 'examples', icon: ClipboardList, el: page(() => import('./pages/form-example'), 'FormExample') },
  { id: 'density', label: { en: 'Density', ko: '밀도' }, group: 'examples', icon: Rows3, el: page(() => import('./pages/density-example'), 'DensityExample') },
  { id: 'states', label: { en: 'States of a task', ko: '작업의 상태' }, group: 'examples', icon: ListRestart, el: page(() => import('./pages/states-example'), 'StatesExample') },
  { id: 'conversation-example', label: { en: 'Conversation example', ko: '대화 예제' }, group: 'examples', icon: MessageCircleMore, el: page(() => import('./pages/conversation-example'), 'ConversationExample') },
  { id: 'workspace', label: { en: 'Agent workspace', ko: '에이전트 작업 화면' }, group: 'examples', icon: PanelsTopLeft, el: page(() => import('./pages/workspace-example'), 'WorkspaceExample') },
  { id: 'lab', label: { en: 'Edge-case lab', ko: '예외 상황 랩' }, group: 'examples', icon: FlaskConical, el: page(() => import('./pages/lab'), 'Lab') },
  /* @satin-glass/a2ui, experimental (#62) */
  { id: 'a2ui', label: { en: 'A2UI', ko: 'A2UI' }, group: 'examples', icon: Bot, el: page(() => import('./pages/a2ui'), 'A2ui') },
];

/* a hash is the page, then an optional section of it: #/table, #/buttons/icon-buttons. Null: it names no page (an
   unknown one, one in another case, or more than a page and a section). A section the page does not have is not known
   here (the page draws them): the page opens at its top */
export type Place = { route: Route; section: string };
export const placeOf = (hash: string): Place | null => {
  const parts = partsOf(hash);
  if (!parts || parts.length > 2) return null;
  const [id = 'overview', section = ''] = parts, route = ROUTES.find((r) => r.id === id || r.aliases?.includes(id));
  return route ? { route, section } : null;
};
