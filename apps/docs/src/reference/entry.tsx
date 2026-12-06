/* The reference's entries (reference/#/Button): one per exported component for an app developer looking up an option
   and for a designer or tester checking a build against the design language — its options first, then its parts with
   their tokens, variants, states, how each setting redraws it, motion, accessibility, and where it is shown and
   tested; and the index of them all. scripts/docs-specs.mjs reads all of it from the stylesheets and the code into
   generated/specs.json when the docs start or build. Each entry links to its demo in the gallery. */
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, List, ListItem, SearchField, Select, Text } from '@satin-glass/react';
import { PanelsTopLeft } from 'lucide-react';
import SPECS from '../generated/specs.json';
import PROPS from '../generated/props.json';
import { ApiTable } from '../api';
import { Page, Section } from '../shared';
import { useSite } from '../frame';
import { useLang, useT, type Pair } from '../i18n';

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
export const { components: COMPONENTS, types: TYPES } = SPECS as unknown as { components: Record<string, Spec>; types: Record<string, { category: string; demos: Demo[] }> };
const OPTIONS = PROPS as unknown as Record<string, { props: { required: boolean; name: string }[] }>;
export const NAMES = Object.keys(COMPONENTS);   /* in English export-name order (the generator sorts them) */
export const TYPE_NAMES = Object.keys(TYPES);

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
export const kept = { q: '', cat: 'all', scroll: 0, from: '', moved: false };
export const own = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Every entry, A to Z, with a search and a category; `only` narrows it to a former API tab's entries (an old link to
    #/page/api), the gallery page `from`. */
export function Index({ only, from }: { only?: string[]; from?: { id: string; label: Pair } }) {
  const t = useT(), lang = useLang(), site = useSite();
  /* the index keeps its search and category between visits; a former API tab's list starts whole and keeps nothing */
  const [q, setQ] = useState(only ? '' : kept.q), [cat, setCat] = useState(only ? 'all' : kept.cat);
  /* back from a sheet: the list where it was, and focus on the row of the sheet just left. The app scrolls a new page
     to the top in its own effect, which runs after this one, so the scroll waits a frame. The scroll is noted on the
     click that opens a sheet, in the capture phase, before the hash change has the browser scroll to the top. */
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!kept.moved) return;
    const y = kept.scroll, from = kept.from;
    const f = requestAnimationFrame(() => { kept.moved = false; scrollTo(0, y); list.current?.querySelector<HTMLElement>(`a[href="#/${CSS.escape(from)}"]`)?.focus({ preventScroll: true }); });
    return () => cancelAnimationFrame(f);
  }, []);
  useEffect(() => { if (!only) { kept.q = q; kept.cat = cat; } }, [q, cat]);
  const match = (n: string, c: string) => (!only || only.includes(n)) && (cat === 'all' || c === cat) && (!q.trim() || n.toLowerCase().includes(q.trim().toLowerCase().replace(/\s+/g, '')));
  const shown = NAMES.filter((n) => match(n, COMPONENTS[n].category));
  const types = TYPE_NAMES.filter((n) => match(n, TYPES[n].category));
  const letters = [...new Set(shown.map((n) => n[0]))];
  const en = lang === 'ko' ? 'en' : undefined;
  return (
    <Page title={t({ en: 'Reference', ko: '레퍼런스' })} intro={t({
      en: 'One entry per component and type: its options, then its parts and tokens, variants, states, settings, motion and accessibility, generated from the types, the stylesheets and the code. Values are those of the default light theme and the Lively motion personality.',
      ko: '컴포넌트와 타입마다 한 항목씩, 옵션과 함께 부위와 토큰, 변형, 상태, 설정, 모션, 접근성을 정리했습니다. 타입, 스타일시트, 코드에서 생성하며, 값은 기본 라이트 테마와 ‘생동’ 모션 성격 기준입니다.',
    })}>
      {only && from && (
        <Text as="p" tone="secondary" className="specs__from">{t({ en: 'The entries the API tab of the gallery’s ', ko: '갤러리 ' })}<Link href={site('gallery', `#/${from.id}`)}>{t(from.label)}</Link>{t({ en: ' page used to list. ', ko: ' 페이지의 API 탭에 있던 항목입니다. ' })}<Link href="#/">{t({ en: 'All entries', ko: '전체 항목' })}</Link></Text>
      )}
      <div className="specs__tools">
        <SearchField aria-label={t({ en: 'Find a component or type', ko: '컴포넌트나 타입 찾기' })} placeholder="Button, DataTable…" value={q} onChange={(e) => setQ(e.target.value)} clearable onClear={() => setQ('')} />
        <Select aria-label={t({ en: 'Category', ko: '카테고리' })} value={cat} onChange={(v) => setCat(v)}
          options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, ...Object.entries(CATEGORY).map(([k, v]) => ({ value: k, label: t(v) }))]} />
      </div>
      <p className="specs__count" aria-live="polite">{t({ en: `${shown.length} ${shown.length === 1 ? 'component' : 'components'}, ${types.length} ${types.length === 1 ? 'type' : 'types'}`, ko: `컴포넌트 ${shown.length}개, 타입 ${types.length}개` })}</p>
      <div ref={list} onClickCapture={() => { kept.scroll = scrollY; }}>
      {letters.map((l) => (
        <Section key={l} title={l}>
          <List className="specs__list">
            {shown.filter((n) => n[0] === l).map((n) => (
              <ListItem key={n} href={`#/${n}`} chevron
                title={<code className="specs__name">{n}</code>}
                subtitle={<>{t(CATEGORY[COMPONENTS[n].category])}{COMPONENTS[n].description && <> · <span lang={en}>{COMPONENTS[n].description}</span></>}</>} />
            ))}
          </List>
        </Section>
      ))}
      {types.length > 0 && (
        <Section title={t({ en: 'Types', ko: '타입' })} intro={t({ en: 'Shapes that component options take (a column, a list item): their fields only.', ko: '컴포넌트 옵션이 받는 객체 타입(열, 목록의 항목)입니다. 필드만 있습니다.' })}>
          <List className="specs__list">{types.map((n) => <ListItem key={n} href={`#/${n}`} chevron title={<code className="specs__name">{n}</code>} subtitle={t(CATEGORY[TYPES[n].category])} />)}</List>
        </Section>
      )}
      </div>
      {!shown.length && !types.length && <Text tone="secondary">{t({ en: 'Nothing matches.', ko: '맞는 항목이 없습니다.' })}</Text>}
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
function Neighbours({ name }: { name: string }) {
  const t = useT();
  const list = COMPONENTS[name] ? NAMES : TYPE_NAMES, i = list.indexOf(name), prev = list[i - 1], next = list[i + 1];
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
function useFocusTitle() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const moved = kept.moved; kept.moved = false;
    const h = ref.current?.closest('.docs__content')?.querySelector<HTMLElement>('header');
    if (!h || !moved) return;
    h.tabIndex = -1; h.focus({ preventScroll: true });
  }, []);
  return ref;
}

export function Sheet({ name }: { name: string }) {
  const t = useT(), lang = useLang(), site = useSite(), s = COMPONENTS[name];
  const ref = useFocusTitle();
  const options = OPTIONS[name]?.props ?? [];
  const en = lang === 'ko' ? 'en' : undefined;
  return (
    <Page title={name} intro={<>{s.description && <span lang={en}>{s.description} </span>}<code className="spec__tag">{`import { ${name} } from '${s.import}'`}</code></>}>
      <div ref={ref}><Demos demos={s.demos} /></div>
      <Text as="p" tone="secondary" className="specs__basis">{t({ en: 'Values below are those of the default light theme and the Lively motion personality.', ko: '아래 값은 기본 라이트 테마와 ‘생동’ 모션 성격 기준입니다.' })}</Text>
      <Section title={t({ en: 'Options', ko: '옵션' })}><ApiTable name={name} heading={false} /></Section>

      <Section title={t({ en: 'Overview', ko: '개요' })}>
        <dl className="spec__facts">
          <dt>{t({ en: 'Category', ko: '카테고리' })}</dt><dd>{t(CATEGORY[s.category])}</dd>
          <dt>{t({ en: 'Options', ko: '옵션' })}</dt>
          <dd>{t({ en: `${options.length}, ${options.filter((o) => o.required).length} required`, ko: `${options.length}개, 필수 ${options.filter((o) => o.required).length}개` })}
            {options.some((o) => o.name === 'labels') && <> · {t({ en: 'built-in words can be changed (labels)', ko: '내장 문구 변경 가능(labels)' })}</>}</dd>
          <dt>{t({ en: 'Responds to', ko: '대응하는 설정' })}</dt>
          <dd>{s.settings.length ? s.settings.map((x) => label(SETTING, x, t)).join(', ') : t({ en: 'tokens only', ko: '토큰으로만 대응' })}</dd>
          <dt>{t({ en: 'Shared styles', ko: '공통 스타일' })}</dt><dd><Tags items={s.shared} /></dd>
        </dl>
      </Section>

      <Section title={t({ en: 'Parts', ko: '부위' })}>
        {s.parts.length ? (
          <Table wide caption={t({ en: `${name} parts`, ko: `${name} 부위` })}
            head={[t({ en: 'Part', ko: '부위' }), t({ en: 'Shape and size', ko: '모양과 크기' }), t({ en: 'Spacing', ko: '여백' }), t({ en: 'Text', ko: '글자' }), t({ en: 'Material', ko: '재질' })]}
            rows={s.parts.map((p) => [<code>{p.cls}</code>, <Values props={{ ...p.vars, ...p.shape }} />, <Values props={p.space} />, <Values props={p.type} />, <Values props={p.material} />])} />
        ) : <Text tone="secondary" as="p">{s.shared.length
          ? t({ en: 'No CSS rules of its own: it uses the shared styles above.', ko: '자체 스타일 규칙이 없습니다. 위의 공통 스타일을 씁니다.' })
          : t({ en: 'No CSS rules of its own.', ko: '자체 스타일 규칙이 없습니다.' })}</Text>}
      </Section>

      {s.variants.length > 0 && (
        <Section title={t({ en: 'Variants', ko: '변형' })}>
          <Table caption={t({ en: `${name} variants`, ko: `${name} 변형` })} head={[t({ en: 'Condition', ko: '조건' }), t({ en: 'What changes', ko: '바뀌는 값' })]}
            rows={s.variants.map((v) => [<code>{v.when}</code>, <Values props={v.props} />])} />
        </Section>
      )}
      {s.states.length > 0 && (
        <Section title={t({ en: 'States', ko: '상태' })}>
          <Table caption={t({ en: `${name} states`, ko: `${name} 상태` })} head={[t({ en: 'State', ko: '상태' }), t({ en: 'What changes', ko: '바뀌는 값' })]}
            rows={s.states.map((v) => [joined(STATE, v.state, t), <Values props={v.props} />])} />
        </Section>
      )}
      {s.adapts.length > 0 && (
        <Section title={t({ en: 'Settings', ko: '설정별 변화' })}>
          <Table caption={t({ en: `${name} under each setting`, ko: `설정별 ${name}` })} head={[t({ en: 'Setting', ko: '설정' }), t({ en: 'What changes', ko: '바뀌는 값' })]}
            rows={s.adapts.map((v) => [joined(SETTING, v.setting, t), <Values props={v.props} />])} />
        </Section>
      )}

      <Section title={t({ en: 'Motion', ko: '모션' })}>
        {s.motion.length > 0 && (
          <Table caption={t({ en: `${name} motion`, ko: `${name} 모션` })} head={[t({ en: 'Part', ko: '부위' }), t({ en: 'Condition', ko: '조건' }), t({ en: 'Value', ko: '값' })]}
            rows={s.motion.map((m) => [<code>{m.part}</code>, m.when ? <code>{m.when}</code> : t({ en: 'always', ko: '항상' }), <><code>{m.prop}</code> <code className="api__type">{m.value}</code></>])} />
        )}
        <p className="api__desc spec__note">{t({ en: 'Driven by code (springs, drags)', ko: '코드로 제어하는 모션(스프링, 드래그)' })}: <Tags items={s.jsMotion} />
          {!s.motion.length && !s.jsMotion.length && <> · {t({ en: 'nothing moves', ko: '움직임 없음' })}</>}</p>
      </Section>

      <Section title={t({ en: 'Accessibility', ko: '접근성' })}>
        <dl className="spec__facts">
          <dt>{t({ en: 'Roles', ko: '역할' })}</dt><dd><Tags items={s.a11y.roles} /></dd>
          <dt>ARIA</dt><dd><Tags items={s.a11y.aria} /></dd>
          <dt>{t({ en: 'Keys', ko: '키' })}</dt><dd><Tags items={s.a11y.keys} /></dd>
          <dt>{t({ en: 'Focus and announcements', ko: '포커스와 스크린 리더 안내' })}</dt><dd><Tags items={s.a11y.focus} /></dd>
        </dl>
      </Section>

      <Section title={t({ en: 'Docs, tests and styles', ko: '문서, 테스트, 스타일' })}>
        <dl className="spec__facts">
          <dt>{t({ en: 'Gallery pages', ko: '갤러리 페이지' })}</dt>
          <dd>{s.pages.includes('*') ? t({ en: 'every page', ko: '모든 페이지' }) : s.pages.length ? s.pages.map((p, i) => <Fragment key={p}>{i > 0 && ' '}<Link href={site('gallery', `#/${p}`)}>{p}</Link></Fragment>) : '–'}</dd>
          <dt>{t({ en: 'e2e tests', ko: 'e2e 테스트' })}</dt><dd><Tags items={s.suites} /></dd>
          <dt>{t({ en: 'Stylesheets', ko: '스타일시트' })}</dt><dd><Tags items={s.stylesheets} /></dd>
          {s.styledIn.length > 0 && <><dt>{t({ en: 'Restyled inside', ko: '다른 컴포넌트에서 재정의' })}</dt><dd><Tags items={s.styledIn} /></dd></>}
        </dl>
      </Section>
      <Neighbours name={name} />
    </Page>
  );
}

export function TypeSheet({ name }: { name: string }) {
  const t = useT(), s = TYPES[name];
  const ref = useFocusTitle();
  return (
    <Page title={name} intro={t({ en: 'A type that component options take: its fields.', ko: '컴포넌트 옵션이 받는 타입입니다. 필드를 보여 줍니다.' })}>
      <div ref={ref}><Demos demos={s.demos} /></div>
      <Section title={t({ en: 'Fields', ko: '필드' })}><ApiTable name={name} heading={false} /></Section>
      <Neighbours name={name} />
    </Page>
  );
}
