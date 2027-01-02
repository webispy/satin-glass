/* The reference's entries (reference/#/Button): one per exported component for an app developer looking up an option
   and for a designer or tester checking a build against the design language — an example that works, its options, for
   some components their states side by side, and accessibility, then, folded, its parts with their tokens, variants, states, how each setting redraws it, motion, and
   where it is shown and tested; one per type (its fields, or its definition), per hook and per function (its signatures, parameters and
   what it returns); and the index of them all. scripts/docs-specs.mjs reads all of it from the stylesheets and the
   code into generated/specs.json when the docs start or build, and scripts/docs-props.mjs from the types into
   generated/props.json. Each entry links to its demo in the gallery, where a demo names it. */
import { Fragment, use, useEffect, useRef, useState, type ComponentType, type MouseEvent, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { Accordion, Button, Code, Link, List, ListItem, SearchField, Select, Text } from '@satin-glass/react';
import { PanelsTopLeft } from 'lucide-react';
import SPECS from '../generated/specs.json';
import { ALL, ApiTable, CodeLines, Params, Returns, TypeText } from '../api';
import { ExampleCode, Page, Section } from '../shared';
import EXAMPLES from './examples.json';
import { States, hasStates } from './states';
import { useSite } from '../frame';
import { L, useLang, useT, type Pair } from '../i18n';
import { returning } from '../scroll';
import { partsOf } from '../address';
import { opensElsewhere } from '../keys';
import { A2UI_README, NoMatch, matches, searchKey } from '../search';

type Props = Record<string, string>;
type Part = { cls: string; shape?: Props; vars?: Props; space?: Props; type?: Props; material?: Props };
export type Demo = { page: string; section: string | null; label: Pair; title: Pair | null };
type Spec = {
  category: string; import: string; description: string; demos: Demo[];
  parts: Part[]; variants: { when: string; props: Props }[]; states: { state: string; props: Props }[]; adapts: { setting: string; props: Props }[];
  motion: { part: string; when: string; prop: string; value: string }[]; jsMotion: string[]; shared: string[];
  a11y: { roles: string[]; aria: string[]; keys: string[]; focus: string[] };
  settings: string[]; styledIn: string[]; stylesheets: string[]; pages: string[]; suites: string[];
};
type Other = { kind: 'type' | 'alias' | 'hook' | 'function'; category: string; demos: Demo[] };
const specs = SPECS as unknown as {
  components: Record<string, Spec>; types: Record<string, Other>; hooks: Record<string, Other>; functions: Record<string, Other>;
};
/* each without a prototype, like ALL: an export named toString is looked up as itself */
const bare = <T,>(o: Record<string, T>): Record<string, T> => Object.assign(Object.create(null), o);
export const COMPONENTS = bare(specs.components), TYPES = bare(specs.types), HOOKS = bare(specs.hooks), FUNCTIONS = bare(specs.functions);
const OPTIONS = ALL as unknown as Record<string, { props?: { required: boolean; name: string }[] }>;
export const NAMES = Object.keys(COMPONENTS);   /* in English export-name order (the generator sorts them) */
export const TYPE_NAMES = Object.keys(TYPES);

/* the index's and the rail's sections, in this order; a name is in one of them */
export type GroupId = 'components' | 'types' | 'hooks' | 'functions';
export const GROUPS: { id: GroupId; label: Pair; one: Pair; names: string[] }[] = [
  { id: 'components', label: { en: 'Components', ko: '컴포넌트' }, one: { en: 'component', ko: '컴포넌트' }, names: NAMES },
  { id: 'types', label: { en: 'Types', ko: '타입' }, one: { en: 'type', ko: '타입' }, names: TYPE_NAMES },
  { id: 'hooks', label: { en: 'Hooks', ko: '훅' }, one: { en: 'hook', ko: '훅' }, names: Object.keys(HOOKS) },
  { id: 'functions', label: { en: 'Functions', ko: '함수' }, one: { en: 'function', ko: '함수' }, names: Object.keys(FUNCTIONS) },
];
const SOURCES: Record<GroupId, Record<string, { category: string; demos: Demo[] }>> = { components: COMPONENTS, types: TYPES, hooks: HOOKS, functions: FUNCTIONS };
/** The section an entry is in, or null for a name that has no entry. */
export const groupOf = (name: string): GroupId | null => GROUPS.find((g) => own(SOURCES[g.id], name))?.id ?? null;
const categoryOf = (name: string) => SOURCES[groupOf(name)!][name].category;
/* English counts: "1 hook", "8 hooks" */
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;

export const CATEGORY: Record<string, Pair> = {
  foundation: { en: 'Foundation', ko: '기초' }, controls: { en: 'Controls', ko: '컨트롤' }, layout: { en: 'Layout', ko: '레이아웃' },
  navigation: { en: 'Navigation', ko: '내비게이션' }, selection: { en: 'Selection', ko: '선택' }, overlays: { en: 'Overlays', ko: '오버레이' },
  feedback: { en: 'Feedback', ko: '피드백' }, data: { en: 'Data', ko: '데이터' },
};
const STATE: Record<string, Pair> = {
  hover: { en: 'Hover', ko: '호버' }, pressed: { en: 'Pressed', ko: '눌림' }, focus: { en: 'Focus', ko: '포커스' },
  disabled: { en: 'Disabled', ko: '비활성' }, invalid: { en: 'Invalid', ko: '오류' }, selected: { en: 'Selected', ko: '선택됨' },
  'not selected': { en: 'Not selected', ko: '선택 안 됨' }, mixed: { en: 'Mixed', ko: '일부 선택' }, open: { en: 'Open', ko: '열림' },
  'not open': { en: 'Closed', ko: '닫힘' }, dragging: { en: 'Dragging', ko: '드래그 중' }, empty: { en: 'Empty', ko: '비어 있음' },
  'not empty': { en: 'Not empty', ko: '내용 있음' }, loading: { en: 'Loading', ko: '불러오는 중' }, active: { en: 'Active', ko: '활성' },
  shown: { en: 'Shown', ko: '보임' }, keyed: { en: 'After a keyboard change', ko: '키보드로 바꾼 직후' }, hidden: { en: 'Hidden', ko: '숨김' },
  stacked: { en: 'Pushed onto the stack', ko: '스택에 쌓임' }, 'not stacked': { en: 'First in the stack', ko: '스택의 첫 페이지' },
};
const SETTING: Record<string, Pair> = {
  'forced-colors': { en: 'Forced colours', ko: '강제 색상' }, 'high-contrast': { en: 'High contrast', ko: '고대비' },
  'reduced-transparency': { en: 'Reduced transparency', ko: '투명도 줄이기' }, 'reduced-motion': { en: 'Reduced motion', ko: '동작 줄이기' },
  'hover-pointer': { en: 'Hover only with a pointer', ko: '포인터에서만 호버' }, touch: { en: 'Touch', ko: '터치' },
  rtl: { en: 'Right-to-left (RTL)', ko: '오른쪽에서 왼쪽(RTL)' }, dark: { en: 'Dark', ko: '다크' },
};
const label = (map: Record<string, Pair>, k: string, t: (p: Pair) => string) => (map[k] ? t(map[k]) : map[k.replace(/^not /, '')] ? `${t(map[k.replace(/^not /, '')])} ✕` : k);
const joined = (map: Record<string, Pair>, k: string, t: (p: Pair) => string) => k.split(' + ').map((x) => label(map, x, t)).join(' + ');

/* what the reader had on the index when they opened an entry, for the way back; `moved` is set by a hash change in
   the reference (an entry opened from the index, the rail or another entry, or the way back), not by a first load or a
   change of language (which remounts the page), so that only those move focus (reference/main.tsx) */
export const kept = { q: '', cat: 'all', from: '', moved: false };
export const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Every entry, A to Z, with a search and a category; `only` narrows it to a former API tab's entries (an old link to
    #/page/api), the gallery page `from`. */
export function Index({ only, from }: { only?: string[]; from?: { id: string; label: Pair } }) {
  const t = useT(), lang = useLang(), site = useSite();
  /* the index keeps its search and category between visits; a former API tab's list starts whole and keeps nothing */
  const [q, setQ] = useState(only ? '' : kept.q), [cat, setCat] = useState(only ? 'all' : kept.cat);
  /* back from a sheet: the list where it was (scroll.ts), and focus on the row of the sheet just left. Opened anew
     (All entries), it starts at the top, with focus on its title, as a sheet does. */
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!kept.moved) return;
    const back = returning(), from = kept.from;
    const f = requestAnimationFrame(() => {
      kept.moved = false;
      if (back) list.current?.querySelector<HTMLElement>(`a[href="#/${CSS.escape(from)}"]`)?.focus({ preventScroll: true });
      else focusTitle(list.current);
    });
    return () => cancelAnimationFrame(f);
  }, []);
  useEffect(() => { if (!only) { kept.q = q; kept.cat = cat; } }, [q, cat]);
  const match = (n: string) => (!only || only.includes(n)) && (cat === 'all' || categoryOf(n) === cat) && matches(n, searchKey(q));
  const groups = GROUPS.map((g) => ({ ...g, names: g.names.filter(match) }));
  const en = lang === 'ko' ? 'en' : undefined;
  const row = (n: string) => {
    const d = ALL[n] && 'description' in ALL[n] ? ALL[n].description : '';
    return <ListItem key={n} href={`#/${n}`} chevron title={<code className="specs__name">{n}</code>}
      subtitle={<>{t(CATEGORY[categoryOf(n)])}{d && <> · <span lang={en}>{d}</span></>}</>} />;
  };
  const INTRO: Record<GroupId, Pair | null> = {
    components: null,
    types: { en: 'The shapes that options, hooks and functions accept and return: an object type with its fields, any other type with its definition.', ko: '옵션, 훅, 함수가 주고받는 값의 형태입니다. 객체 타입은 필드를, 그 밖의 타입은 정의를 보여 줍니다.' },
    hooks: { en: 'Called while a component renders or inside another hook, as React\'s own hooks are.', ko: 'React 훅처럼 컴포넌트 렌더링 중이나 다른 훅 안에서 호출합니다.' },
    functions: { en: 'Plain functions: they read no theme or context, so they run anywhere.', ko: '테마나 컨텍스트를 읽지 않는 일반 함수라서 어디서든 호출할 수 있습니다.' },
  };
  return (
    <Page title={t({ en: 'Reference', ko: '레퍼런스' })} intro={t({
      en: 'One entry per component, type, hook and function. A component\'s entry has its options, then its parts and tokens, variants, states, settings, motion and accessibility; a type\'s has its fields or its definition; a hook\'s or a function\'s has its signature, parameters and return value. All of it is generated from the types, the stylesheets and the code. Values are those of the default light theme and the Lively motion personality.',
      ko: '컴포넌트, 타입, 훅, 함수마다 한 항목씩 정리했습니다. 컴포넌트 항목에는 옵션, 부위와 토큰, 변형, 상태, 설정, 모션, 접근성이 있고, 타입 항목에는 필드나 정의가, 훅과 함수 항목에는 시그니처, 매개변수, 반환값이 있습니다. 모두 타입, 스타일시트, 코드에서 생성하며, 값은 기본 라이트 테마와 ‘생동’ 모션 성격 기준입니다. 각 항목의 설명은 타입 정의의 JSDoc에서 가져오며 지금은 영어로만 제공합니다.',
    })}>
      {only && from && (
        <Text as="p" tone="secondary" className="specs__from">{t({ en: 'The entries the API tab of the gallery’s ', ko: '갤러리 ' })}<Link href={site('gallery', `#/${from.id}`)}>{t(from.label)}</Link>{t({ en: ' page used to list. ', ko: ' 페이지의 API 탭에 있던 항목입니다. ' })}<Link href="#/">{t({ en: 'All entries', ko: '전체 항목' })}</Link></Text>
      )}
      {!only && (
        <Text as="p" tone="secondary" className="specs__from"><L
          en={<><Code>useA2ui</Code>, which keeps a session of an agent’s A2UI messages, and <Code>A2uiSurfaces</Code>, which draws it, are in a separate, experimental package, <Code>@satin-glass/a2ui</Code>. Its <Link href={A2UI_README}>README</Link> lists the options, and the gallery’s <Link href={site('gallery', '#/a2ui')}>A2UI</Link> page shows them working.</>}
          ko={<>에이전트의 A2UI 메시지를 받아 세션을 관리하는 <Code>useA2ui</Code>와 그 화면을 그리는 <Code>A2uiSurfaces</Code>는 실험 단계의 별도 패키지 <Code>@satin-glass/a2ui</Code>에 있습니다. 옵션은 <Link href={A2UI_README}>README</Link>(영어)에 정리되어 있고, 동작은 갤러리의 <Link href={site('gallery', '#/a2ui')}>A2UI</Link> 페이지에서 볼 수 있습니다.</>} /></Text>
      )}
      <div className="specs__tools">
        <SearchField aria-label={t({ en: 'Find a component, type, hook or function', ko: '컴포넌트, 타입, 훅, 함수 찾기' })} placeholder="Button, useToast…" value={q} onChange={(e) => setQ(e.target.value)} clearable />
        <Select aria-label={t({ en: 'Category', ko: '카테고리' })} value={cat} onChange={(v) => setCat(v)}
          options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, ...Object.entries(CATEGORY).map(([k, v]) => ({ value: k, label: t(v) }))]} />
      </div>
      <p className="specs__count" aria-live="polite">{t({
        en: groups.map((g) => many(g.names.length, g.one.en)).join(', '),
        ko: groups.map((g) => `${g.one.ko} ${g.names.length}개`).join(', '),
      })}</p>
      <div ref={list}>
      {groups.filter((g) => g.names.length > 0).map((g) => (
        <Section key={g.id} headingId={`index-${g.id}`} title={t(g.label)} intro={INTRO[g.id] ? t(INTRO[g.id]!) : undefined}>
          {/* the components, many, under their initials */}
          {g.id === 'components'
            ? [...new Set(g.names.map((n) => n[0]))].map((l) => (
              <Fragment key={l}>
                <h3 className="specs__letter">{l}</h3>
                <List className="specs__list">{g.names.filter((n) => n[0] === l).map(row)}</List>
              </Fragment>
            ))
            : <List className="specs__list">{g.names.map(row)}</List>}
        </Section>
      ))}
      </div>
      <div role="status">{groups.every((g) => !g.names.length) && <Text tone="secondary"><NoMatch k={searchKey(q)} /></Text>}</div>
    </Page>
  );
}

/* where the entry is shown working: its main demo in the gallery (and any other section that shows it) */
function Demos({ demos }: { demos: Demo[] }) {
  const t = useT(), site = useSite();
  if (!demos.length) return null;
  return (
    <p className="specs__demos">
      <PanelsTopLeft aria-hidden="true" />
      <span>{t({ en: 'See it working:', ko: '동작 보기:' })}</span>
      {demos.map((d, i) => (
        <Fragment key={`${d.page}/${d.section}`}>{i > 0 && ', '}
          <Link href={site('gallery', `#/${d.page}${d.section ? `/${d.section}` : ''}`)}>{t({ en: `Gallery › ${d.label.en}`, ko: `갤러리 › ${d.label.ko}` })}{d.title ? ` › ${t(d.title)}` : d.section && <> › <code>{d.section}</code></>}</Link>
        </Fragment>
      ))}
    </p>
  );
}
/* the entries before and after this one in its section of the index */
function Neighbours({ name }: { name: string }) {
  const t = useT();
  const list = GROUPS.find((g) => g.id === groupOf(name))?.names ?? [], i = list.indexOf(name), prev = list[i - 1], next = list[i + 1];
  return (
    <nav className="specs__neighbours" aria-label={t({ en: 'Previous and next entries', ko: '이전·다음 항목' })}>
      {prev ? <Link href={`#/${prev}`}>← <code>{prev}</code></Link> : <span />}
      {next ? <Link href={`#/${next}`}><code>{next}</code> →</Link> : <span />}
    </nav>
  );
}

const Values = ({ props }: { props?: Props }) => !props || !Object.keys(props).length
  ? <span className="api__none">–</span>
  : <ul className="spec__values">{Object.entries(props).map(([k, v]) => <li key={k}><code>{k}</code> <code className="api__type">{v}</code></li>)}</ul>;
/* spaced, so that a line of them can wrap */
const Tags = ({ items }: { items: string[] }) => (items.length ? <>{items.map((x, i) => <Fragment key={x}>{i > 0 && ' '}<code className="spec__tag">{x}</code></Fragment>)}</> : <span className="api__none">–</span>);

function Table({ caption, head, rows, wide }: { caption: string; head: string[]; rows: ReactNode[][]; wide?: boolean }) {
  return (
    <div className="api__scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className={wide ? 'api__table spec__table spec__table--wide' : 'api__table spec__table'}>
        <caption className="sg-visually-hidden">{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}

/* on opening a sheet from the index or another sheet, focus goes to its title (the control that opened it is gone) */
const focusTitle = (el: HTMLElement | null) => {
  const h = el?.closest('.docs__content')?.querySelector<HTMLElement>('header');
  if (!h) return;
  h.tabIndex = -1; h.focus({ preventScroll: true });
};
function useFocusTitle(section = '') {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const moved = kept.moved; kept.moved = false;
    if (moved && !section) focusTitle(ref.current);   /* a section's address: its heading instead (useSection) */
  }, []);
  return ref;
}
/* a section's heading at the top, with the focus; whether the entry has that section */
const toSection = (id: string) => {
  const h = document.querySelector<HTMLElement>(`#demo-${id} > :is(h2, h4)`);
  if (!h) return false;
  h.tabIndex = -1; h.focus({ preventScroll: true });
  h.scrollIntoView({ block: 'start' });
  return true;
};
/* the history entry last gone to: the page drawn again for it (another language) stays where it is */
let landed: unknown;
/* an address that names a section (#/Button/parts) goes to it; one of the same entry that names none, or one this
   component does not have, to the entry's top. A reader who comes back (Back, a reload) gets the place they left
   (scroll.ts) */
function useSection(hash: string, section: string) {
  const first = useRef(true);
  useEffect(() => {
    const fresh = first.current, at = (history.state as { sgEntry?: string } | null)?.sgEntry;
    first.current = false; kept.moved = false;
    if (at && at === landed) return;
    if (returning()) { landed = at; return; }
    const f = requestAnimationFrame(() => { landed = at; if (!(section && toSection(section)) && !fresh) scrollTo(0, 0); });
    return () => { cancelAnimationFrame(f); first.current = fresh; };
  }, [hash]);   // eslint-disable-line react-hooks/exhaustive-deps
}

/* a section of the style details: its heading links to itself, as the contents list leaves it out */
function Part({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  const at = partsOf(location.hash)?.[0] ?? '';
  return <section className="spec__part" id={`demo-${id}`}><h4><a href={`#/${at}/${id}`} onClick={(e) => { if (location.hash === `#/${at}/${id}` && !opensElsewhere(e)) { e.preventDefault(); toSection(id); } }}>{title}</a></h4>{children}</section>;
}

/* the gallery's copyable examples, each loaded with its source when an entry that shows it opens: before the page is
   drawn, so that nothing moves as it comes. One that does not load is null, and the entry says so in its place */
const MODS = import.meta.glob<{ default: ComponentType }>('../examples/*.tsx'), SOURCES_OF = import.meta.glob<string>('../examples/*.tsx', { query: '?raw', import: 'default' });
const EXAMPLE_OF = EXAMPLES as Record<string, string | null>;
type Example = { Example: ComponentType; code: string };
const loaded = new Map<string, Promise<Example | null>>();
const exampleOf = (name: string): Promise<Example | null> => {
  const file = EXAMPLE_OF[name] ?? '', path = `../examples/${file}.tsx`;
  let p = loaded.get(file);
  if (!p) loaded.set(file, p = file ? Promise.all([MODS[path](), SOURCES_OF[path]()]).then(([m, code]) => ({ Example: m.default, code }), () => null) : Promise.resolve(null));
  return p;
};

/* an example's links in the page (a tag's, a breadcrumb's) lead to the gallery's pages, or nowhere: none here */
const inExample = (e: MouseEvent) => { if ((e.target as Element).closest('a[href^="#"]')) e.preventDefault(); };

/* whether the reader left the style details open or closed, kept with the history entry: Back and a reload find the
   page as long as it was */
const keptFold = () => (history.state as { sgFold?: boolean } | null)?.sgFold;
const keepFold = (open: boolean) => history.replaceState({ ...history.state, sgFold: open }, '');

/* the sections an address can name (#/Button/parts): these, then those folded under Style details */
const OPEN = ['example', 'options', 'comparison', 'accessibility', 'style'], FOLDED = ['overview', 'parts', 'variants', 'states', 'settings', 'motion', 'sources'];
export const SECTIONS = [...OPEN, ...FOLDED];

/** A component's entry: an example that works, its options, for some components their states side by side, and accessibility, then
    what the stylesheets say of it, folded (long tables, for checking a build). `section`: what the address names; one that is folded is opened. */
export function Sheet({ name, hash, section }: { name: string; hash: string; section: string }) {
  const t = useT(), site = useSite(), s = COMPONENTS[name];
  const ref = useFocusTitle(section);
  const example = use(exampleOf(name));
  /* opened by its heading, or by an address that names a section in it */
  const [unfolded, setUnfolded] = useState(() => keptFold() ?? FOLDED.includes(section)), [asked, setAsked] = useState(hash);
  /* by an address it is open at once (a new one, mounted open): the page goes to a place in it, which has to be there */
  const [folds, setFolds] = useState(0);
  if (asked !== hash) {
    setAsked(hash);
    const now = keptFold() ?? (FOLDED.includes(section) || unfolded);
    if (now !== unfolded) { setUnfolded(now); setFolds(folds + 1); }
  }
  /* drawn when first opened: the tables are most of the page's elements */
  const [seen, setSeen] = useState(unfolded);
  if (unfolded && !seen) setSeen(true);
  /* each history entry has its own, from the start: Back to one that was folded folds it again */
  useEffect(() => { if (keptFold() === undefined) keepFold(unfolded); }, [hash]);   // eslint-disable-line react-hooks/exhaustive-deps
  useSection(hash, section);
  /* the link to the state styles followed when the address names them already: the router has nowhere to go */
  const toValues = (e: MouseEvent) => {
    if (location.hash !== `#/${name}/states` || opensElsewhere(e)) return;
    e.preventDefault();
    if (!unfolded) flushSync(() => { setUnfolded(true); setFolds(folds + 1); keepFold(true); });
    toSection('states');
  };
  const options = OPTIONS[name]?.props ?? [];
  const e = ALL[name], parent = e?.kind === 'component' ? e.childOf : undefined;
  return (
    <Page title={name} intro={<Head name={name} />}>
      <div ref={ref}><Demos demos={s.demos} /></div>
      {parent && (
        <Text as="p" className="specs__child"><L
          en={<>Written as a direct child of <Link href={`#/${parent}`}><code>{parent}</code></Link>, which reads its options and draws it; <code>{name}</code> renders nothing on its own.</>}
          ko={<><Link href={`#/${parent}`}><code>{parent}</code></Link>의 직접 자식으로 씁니다. <code>{parent}</code>가 옵션을 읽어 그리며, <code>{name}</code> 자체는 아무것도 렌더링하지 않습니다.</>} /></Text>
      )}
      {EXAMPLE_OF[name] && !example && (
        <Section id="example" title={t({ en: 'Example', ko: '예제' })}>
          <Text as="p" tone="secondary">{t({ en: 'The example could not be loaded.', ko: '예제를 불러오지 못했습니다.' })}</Text>
          <Button size="sm" variant="tinted" className="specs__fold" onClick={() => location.reload()}>{t({ en: 'Reload', ko: '다시 불러오기' })}</Button>
        </Section>
      )}
      {example && (
        <Section id="example" title={t({ en: 'Example', ko: '예제' })}>
          {/* the examples' own headings start at h4, as in the gallery's usage cards */}
          <h3 className="sg-visually-hidden">{t({ en: 'Preview', ko: '미리보기' })}</h3>
          <div className="usage__preview specs__example"><div className="usage__live" onClick={inExample}><example.Example /></div></div>
          <Accordion className="specs__fold" items={[{ value: 'code', title: t({ en: 'Code', ko: '코드' }), content: <div className="usage__body"><ExampleCode code={example.code} /></div> }]} />
        </Section>
      )}
      <Section id="options" title={t({ en: 'Options', ko: '옵션' })}><ApiTable name={name} heading={false} /></Section>

      {hasStates(name) && <States name={name} onValues={toValues} />}
      <Section id="accessibility" title={t({ en: 'Accessibility', ko: '접근성' })}>
        <dl className="spec__facts">
          <dt>{t({ en: 'Roles', ko: '역할' })}</dt><dd><Tags items={s.a11y.roles} /></dd>
          <dt>ARIA</dt><dd><Tags items={s.a11y.aria} /></dd>
          <dt>{t({ en: 'Keys', ko: '키' })}</dt><dd><Tags items={s.a11y.keys} /></dd>
          <dt>{t({ en: 'Focus and announcements', ko: '포커스와 스크린 리더 안내' })}</dt><dd><Tags items={s.a11y.focus} /></dd>
        </dl>
      </Section>

      <Section id="style" title={t({ en: 'Style details', ko: '스타일 상세' })}>
        <Accordion key={folds} className="specs__fold" expanded={unfolded ? ['style'] : []} onExpandedChange={(v) => { setUnfolded(v.length > 0); keepFold(v.length > 0); }} items={[{
          value: 'style', title: t({ en: 'Parts, variants, states, settings and motion', ko: '부위, 변형, 상태, 설정, 모션' }),
          content: seen && (
            <>
              <Text as="p" tone="secondary" className="specs__basis">{t({ en: 'Values below are those of the default light theme and the Lively motion personality.', ko: '아래 값은 기본 라이트 테마와 ‘생동’ 모션 성격 기준입니다.' })}</Text>
            <Part id="overview" title={t({ en: 'Overview', ko: '개요' })}>
              <dl className="spec__facts">
                <dt>{t({ en: 'Category', ko: '카테고리' })}</dt><dd>{t(CATEGORY[s.category])}</dd>
                <dt>{t({ en: 'Options', ko: '옵션' })}</dt>
                <dd>{t({ en: `${options.length}, ${options.filter((o) => o.required).length} required`, ko: `${options.length}개, 필수 ${options.filter((o) => o.required).length}개` })}
                  {options.some((o) => o.name === 'labels') && <> · {t({ en: 'built-in words can be changed (labels)', ko: '내장 문구 변경 가능(labels)' })}</>}</dd>
                <dt>{t({ en: 'Responds to', ko: '대응하는 설정' })}</dt>
                <dd>{s.settings.length ? s.settings.map((x) => label(SETTING, x, t)).join(', ') : t({ en: 'tokens only', ko: '토큰으로만 대응' })}</dd>
                <dt>{t({ en: 'Shared styles', ko: '공통 스타일' })}</dt><dd><Tags items={s.shared} /></dd>
              </dl>
            </Part>

            <Part id="parts" title={t({ en: 'Parts', ko: '부위' })}>
              {s.parts.length ? (
                <Table wide caption={t({ en: `${name} parts`, ko: `${name} 부위` })}
                  head={[t({ en: 'Part', ko: '부위' }), t({ en: 'Shape and size', ko: '모양과 크기' }), t({ en: 'Spacing', ko: '여백' }), t({ en: 'Text', ko: '글자' }), t({ en: 'Material', ko: '재질' })]}
                  rows={s.parts.map((p) => [<code>{p.cls}</code>, <Values props={{ ...p.vars, ...p.shape }} />, <Values props={p.space} />, <Values props={p.type} />, <Values props={p.material} />])} />
              ) : <Text tone="secondary" as="p">{s.shared.length
                ? t({ en: 'No CSS rules of its own: it uses the shared styles above.', ko: '자체 스타일 규칙이 없습니다. 위의 공통 스타일을 씁니다.' })
                : t({ en: 'No CSS rules of its own.', ko: '자체 스타일 규칙이 없습니다.' })}</Text>}
            </Part>

            {s.variants.length > 0 && (
              <Part id="variants" title={t({ en: 'Variants', ko: '변형' })}>
                <Table caption={t({ en: `${name} variants`, ko: `${name} 변형` })} head={[t({ en: 'Condition', ko: '조건' }), t({ en: 'What changes', ko: '바뀌는 값' })]}
                  rows={s.variants.map((v) => [<code>{v.when}</code>, <Values props={v.props} />])} />
              </Part>
            )}
            {s.states.length > 0 && (
              <Part id="states" title={t({ en: 'State styles', ko: '상태별 스타일' })}>
                <Table caption={t({ en: `${name} state styles`, ko: `${name} 상태별 스타일` })} head={[t({ en: 'State', ko: '상태' }), t({ en: 'What changes', ko: '바뀌는 값' })]}
                  rows={s.states.map((v) => [joined(STATE, v.state, t), <Values props={v.props} />])} />
              </Part>
            )}
            {s.adapts.length > 0 && (
              <Part id="settings" title={t({ en: 'Settings', ko: '설정별 변화' })}>
                <Table caption={t({ en: `${name} under each setting`, ko: `설정별 ${name}` })} head={[t({ en: 'Setting', ko: '설정' }), t({ en: 'What changes', ko: '바뀌는 값' })]}
                  rows={s.adapts.map((v) => [joined(SETTING, v.setting, t), <Values props={v.props} />])} />
              </Part>
            )}

            <Part id="motion" title={t({ en: 'Motion', ko: '모션' })}>
              {s.motion.length > 0 && (
                <Table caption={t({ en: `${name} motion`, ko: `${name} 모션` })} head={[t({ en: 'Part', ko: '부위' }), t({ en: 'Condition', ko: '조건' }), t({ en: 'Value', ko: '값' })]}
                  rows={s.motion.map((m) => [<code>{m.part}</code>, m.when ? <code>{m.when}</code> : t({ en: 'always', ko: '항상' }), <><code>{m.prop}</code> <code className="api__type">{m.value}</code></>])} />
              )}
              <p className="api__desc spec__note">{t({ en: 'Driven by code (springs, drags)', ko: '코드로 제어하는 모션(스프링, 드래그)' })}: <Tags items={s.jsMotion} />
                {!s.motion.length && !s.jsMotion.length && <> · {t({ en: 'nothing moves', ko: '움직임 없음' })}</>}</p>
            </Part>

            <Part id="sources" title={t({ en: 'Docs, tests and styles', ko: '문서, 테스트, 스타일' })}>
              <dl className="spec__facts">
                <dt>{t({ en: 'Gallery pages', ko: '갤러리 페이지' })}</dt>
                <dd>{s.pages.includes('*') ? t({ en: 'every page', ko: '모든 페이지' }) : s.pages.length ? s.pages.map((p, i) => <Fragment key={p}>{i > 0 && ' '}<Link href={site('gallery', `#/${p}`)}>{p}</Link></Fragment>) : '–'}</dd>
                <dt>{t({ en: 'e2e tests', ko: 'e2e 테스트' })}</dt><dd><Tags items={s.suites} /></dd>
                <dt>{t({ en: 'Stylesheets', ko: '스타일시트' })}</dt><dd><Tags items={s.stylesheets} /></dd>
                {s.styledIn.length > 0 && <><dt>{t({ en: 'Restyled inside', ko: '다른 컴포넌트에서 재정의' })}</dt><dd><Tags items={s.styledIn} /></dd></>}
              </dl>
            </Part>
            </>
          ),
        }]} />
      </Section>
      <Neighbours name={name} />
    </Page>
  );
}

/* an entry's head under its name: what kind of entry it is, its description (the JSDoc, in English) and its import */
function Head({ name }: { name: string }) {
  const t = useT(), lang = useLang();
  const g = groupOf(name)!, e = ALL[name], desc = e && 'description' in e ? e.description : '';
  const category = SOURCES[g][name].category;
  /* Korean readers often arrive here from the gallery, past the index that says the same; English needs no note */
  const note = t({ en: '', ko: '이 항목의 설명은 타입 정의의 JSDoc에서 가져오며 지금은 영어로만 제공합니다.' });
  return (
    <>
      <span className="specs__kind">{t(GROUPS.find((x) => x.id === g)!.one)}</span>
      {desc && <span lang={lang === 'ko' ? 'en' : undefined}>{desc} </span>}
      <code className="spec__tag">{`import ${g === 'types' ? 'type ' : ''}{ ${name} } from '@satin-glass/react/${category}'`}</code>
      {note && <span className="specs__lang">{note}</span>}
    </>
  );
}

/** A type's entry: an object type's fields, or any other type's definition. */
export function TypeSheet({ name }: { name: string }) {
  const t = useT(), s = TYPES[name], e = ALL[name];
  const ref = useFocusTitle();
  return (
    <Page title={name} intro={<Head name={name} />}>
      <div ref={ref}><Demos demos={s.demos} /></div>
      {e?.kind === 'alias'
        ? <Section title={t({ en: 'Definition', ko: '정의' })}><CodeLines code={e.definition} self={name} /></Section>
        : (
          <Section title={t({ en: 'Fields', ko: '필드' })}>
            {e?.kind === 'type' && e.generics && <p className="api__desc spec__generics"><code className="api__type">{name}<TypeText text={e.generics} self={name} /></code></p>}
            <ApiTable name={name} heading={false} />
          </Section>
        )}
      <Neighbours name={name} />
    </Page>
  );
}

/** A hook's or a function's entry: its signature, its parameters (none: no table) and what it returns; with several
    signatures (overloads), a section for each with its own parameters and return value. */
export function CallableSheet({ name }: { name: string }) {
  const t = useT(), e = ALL[name], s = HOOKS[name] ?? FUNCTIONS[name];
  const ref = useFocusTitle();
  if (!e || (e.kind !== 'hook' && e.kind !== 'function')) return null;
  return (
    <Page title={name} intro={<Head name={name} />}>
      <div ref={ref}><Demos demos={s.demos} /></div>
      {e.signatures.length === 1 ? (
        <>
          <Section title={t({ en: 'Signature', ko: '시그니처' })}><CodeLines code={e.signatures[0].code} self={name} /></Section>
          {e.signatures[0].params.length > 0 && <Section title={t({ en: 'Parameters', ko: '매개변수' })}><Params name={name} sig={e.signatures[0]} /></Section>}
          <Section title={t({ en: 'Returns', ko: '반환값' })}><Returns name={name} sig={e.signatures[0]} /></Section>
        </>
      ) : e.signatures.map((sig, i) => (
        <Section key={sig.code} title={t({ en: `Signature ${i + 1} of ${e.signatures.length}`, ko: `시그니처 ${i + 1}/${e.signatures.length}` })}>
          <CodeLines code={sig.code} self={name} />
          <h3 className="specs__sub">{t({ en: 'Parameters', ko: '매개변수' })}</h3>
          <Params name={name} sig={sig} which={` (${i + 1})`} />
          <h3 className="specs__sub">{t({ en: 'Returns', ko: '반환값' })}</h3>
          <Returns name={name} sig={sig} />
        </Section>
      ))}
      <Neighbours name={name} />
    </Page>
  );
}
