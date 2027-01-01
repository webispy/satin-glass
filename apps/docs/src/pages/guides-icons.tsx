import type { ReactNode } from 'react';
import { Banner, Breadcrumbs, Button, CheckIcon, Chip, Code, EmptyState, IconButton, List, ListItem, SearchIcon, SegmentedControl, Stat, TabBar, Tab, Tag, TextField } from '@satin-glass/react';
import { ArrowRight, Bell, House, Package } from 'lucide-react';
import { GuideTable, Page, Section, Snippet } from '../shared';
import { L, useT, type Pair } from '../i18n';

/* R-503 (a): an app's icons. [where, px, the same component with an icon in it]. The sizes are those of the
   stylesheets; tests/e2e/spec/states.spec.mjs measures each row's icon against its number */
const SIZES: [Pair, number, (t: (p: Pair) => string) => ReactNode][] = [
  [{ en: 'Tag', ko: 'Tag' }, 12, (t) => <Tag icon={<Package />}>{t({ en: 'Parcel', ko: '택배' })}</Tag>],
  [{ en: 'Button, IconButton: size="sm"', ko: 'Button, IconButton: size="sm"' }, 16, (t) => <><Button size="sm" variant="neutral" startIcon={<Package />}>{t({ en: 'Collect', ko: '수령' })}</Button><IconButton size="sm" variant="neutral" icon={<Package />} label={t({ en: 'Collect', ko: '수령' })} /></>],
  [{ en: 'Chip', ko: 'Chip' }, 16, (t) => <Chip icon={<Package />}>{t({ en: 'Parcel', ko: '택배' })}</Chip>],
  [{ en: 'SegmentedControl, icon and label', ko: 'SegmentedControl, 아이콘과 라벨' }, 16, (t) => <SegmentedControl aria-label={t({ en: 'View', ko: '보기' })} defaultValue="a" options={[{ value: 'a', label: t({ en: 'Parcels', ko: '택배' }), icon: <Package /> }]} />],
  [{ en: 'SegmentedControl, iconOnly', ko: 'SegmentedControl, iconOnly' }, 18, (t) => <SegmentedControl iconOnly aria-label={t({ en: 'View', ko: '보기' })} defaultValue="a" options={[{ value: 'a', label: t({ en: 'Parcels', ko: '택배' }), icon: <Package /> }, { value: 'b', label: t({ en: 'Home', ko: '홈' }), icon: <House /> }]} />],
  [{ en: 'Button, IconButton', ko: 'Button, IconButton' }, 18, (t) => <><Button variant="neutral" startIcon={<Package />}>{t({ en: 'Collect', ko: '수령' })}</Button><IconButton variant="neutral" icon={<Package />} label={t({ en: 'Collect', ko: '수령' })} /></>],
  [{ en: 'TextField: startAdornment', ko: 'TextField: startAdornment' }, 18, (t) => <TextField aria-label={t({ en: 'Parcel number', ko: '운송장 번호' })} startAdornment={<Package />} style={{ width: 120 }} />],
  [{ en: 'ListItem: leading, in a 30 px tile', ko: 'ListItem: leading, 30px 타일 안' }, 18, (t) => <List aria-label={t({ en: 'Parcels', ko: '택배' })} density="compact"><ListItem leading={<Package />} title={t({ en: 'Parcel', ko: '택배' })} /></List>],
  [{ en: 'Stat', ko: 'Stat' }, 18, (t) => <Stat icon={<Package />} label={t({ en: 'Parcels', ko: '택배' })} value={6} />],
  [{ en: 'Button, IconButton: size="lg"', ko: 'Button, IconButton: size="lg"' }, 20, (t) => <><Button size="lg" variant="neutral" startIcon={<Package />}>{t({ en: 'Collect', ko: '수령' })}</Button><IconButton size="lg" variant="neutral" icon={<Package />} label={t({ en: 'Collect', ko: '수령' })} /></>],
  [{ en: 'Banner', ko: 'Banner' }, 20, (t) => <Banner tone="neutral" icon={<Package />}>{t({ en: 'A parcel is here.', ko: '택배가 도착했습니다.' })}</Banner>],
  [{ en: 'TabBar', ko: 'TabBar' }, 24, (t) => <TabBar value="a" onChange={() => {}} aria-label={t({ en: 'Example tabs', ko: '예시 탭' })}><Tab value="a" icon={<Package />} label={t({ en: 'Parcels', ko: '택배' })} /><Tab value="b" icon={<House />} label={t({ en: 'Home', ko: '홈' })} /></TabBar>],
  [{ en: 'EmptyState: size="sm"', ko: 'EmptyState: size="sm"' }, 24, (t) => <EmptyState size="sm" icon={<Package />} title={t({ en: 'No parcels', ko: '택배가 없습니다' })} />],
  [{ en: 'EmptyState', ko: 'EmptyState' }, 32, (t) => <EmptyState icon={<Package />} title={t({ en: 'No parcels', ko: '택배가 없습니다' })} />],
];

/* a play triangle in the middle of its box, and moved so that its weight is */
const Play = ({ x }: { x: number }) => <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false"><path d={`M${x} 5v14l11-7z`} /></svg>;

const MIRROR = `/* your own icons that point along the line */
[dir="rtl"] { --flip: -1; }
[dir="ltr"] { --flip: 1; }
.icon-along { transform: scaleX(var(--flip, 1)); }

<Button endIcon={<ArrowRight className="icon-along" />}>Next</Button>`;
const DRAWN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">…</svg>`;

export function Icons() {
  const t = useT();
  return (
    <Page title={t({ en: 'Icons', ko: '아이콘' })}
      intro={<L en="The library draws only the few icons its own components need. The rest are your app's, from any set; this is how to make them sit well beside the built-in ones."
        ko="라이브러리에는 컴포넌트가 직접 쓰는 아이콘 몇 개만 들어 있습니다. 나머지는 앱에서 원하는 아이콘 세트를 골라 쓰세요. 이 가이드에서는 앱의 아이콘을 내장 아이콘과 어울리게 맞추는 방법을 설명합니다." />}>
      <Section id="sizes" title={t({ en: 'Sizes', ko: '크기' })}>
        <div className="guide">
          <p><L en="Pass the icon without a size: each component sizes the icon in its own place. Draw and check your icons at 16, 18 and 24 px, the sizes used most."
            ko="아이콘에는 크기를 지정하지 마세요. 컴포넌트가 자리에 맞는 크기로 그립니다. 아이콘은 가장 많이 쓰이는 16, 18, 24px에서 그려 보고 확인하세요." /></p>
          <div className="icons__tight icons__sizes" data-demo="icon-sizes"><GuideTable label={t({ en: 'Icon sizes by component', ko: '컴포넌트별 아이콘 크기' })} code={false}
            head={[t({ en: 'Where', ko: '위치' }), 'px', t({ en: 'Example', ko: '예시' })]}
            rows={SIZES.map(([where, px, el]) => [t(where), px, <div key="e" className="icons__case" data-px={px}>{el(t)}</div>])} /></div>
          <p><L en={<>Icons drawn on a grid of pixels are the exception: they are sharp only at whole multiples of that grid. Set <Code>--sg-tag-icon-size</Code> or <Code>--sg-list-leading-icon-size</Code> to 16 px for a 16 px set.</>}
            ko={<>픽셀 격자에 맞춰 그린 아이콘은 예외입니다. 격자의 정수배 크기에서만 선명하므로, 16px 세트라면 <Code>--sg-tag-icon-size</Code>나 <Code>--sg-list-leading-icon-size</Code>를 16px로 지정하세요.</>} /></p>
        </div>
      </Section>
      <Section id="stroke" title={t({ en: 'Stroke', ko: '선 굵기' })}>
        <div className="guide">
          <p><L en="Most built-in icons are drawn on a 24-unit grid with a round stroke of 2 units, so the line gets thinner as the icon gets smaller. Start from 2 in your own set and use one value across the app. Below, a built-in magnifier and tick stand beside an app's bell."
            ko="내장 아이콘은 대부분 24×24 격자에 끝이 둥근 굵기 2의 선으로 그렸습니다. 그래서 아이콘이 작아지면 선도 가늘어집니다. 앱의 아이콘도 2에서 시작하고, 앱 전체에서 같은 값을 쓰세요. 아래에서 내장 돋보기와 체크 옆에 앱의 종 아이콘을 놓고 비교해 보세요." /></p>
          <div className="icons__tight"><GuideTable label={t({ en: 'Strokes compared', ko: '선 굵기 비교' })} code={false}
            head={[t({ en: 'Size', ko: '크기' }), ...[1.5, 2, 2.5].map((s) => t({ en: `App's stroke ${s}`, ko: `앱 아이콘 굵기 ${s}` }))]}
            rows={[16, 18, 24].map((px) => [`${px} px`, ...[1.5, 2, 2.5].map((s) => (
              <span key={s} className="icons__row"><SearchIcon width={px} height={px} /><Bell size={px} strokeWidth={s} aria-hidden="true" /><CheckIcon width={px} height={px} /></span>
            ))])} /></div>
          <p><L en="Judge by eye at the size it is used: a dense icon can need a thinner line to look as heavy as its neighbours, and a few built-in ones differ from 2 for that reason."
            ko="마지막에는 실제로 쓰는 크기에서 눈으로 확인하세요. 선이 빽빽한 아이콘은 조금 가늘어야 옆의 아이콘과 무게감이 비슷해집니다. 내장 아이콘 중에도 그래서 굵기가 2가 아닌 것이 있습니다." /></p>
        </div>
      </Section>
      <Section id="centre" title={t({ en: 'Centre', ko: '가운데 맞춤' })}>
        <div className="guide">
          <p><L en={<>A component centres the icon's box, not its drawing. Where the weight is to one side, as in a play triangle, move the drawing inside its <Code>viewBox</Code>. A margin at each use would have to be repeated, and would be wrong at other sizes.</>}
            ko={<>컴포넌트는 그림이 아니라 아이콘 영역을 가운데에 둡니다. 재생 삼각형처럼 무게가 한쪽으로 쏠린 아이콘은 <Code>viewBox</Code> 안에서 그림의 위치를 옮기세요. 쓰는 곳마다 여백으로 맞추면 매번 반복해야 하고, 크기가 달라지면 어긋납니다.</>} /></p>
          <div className="icons__pair">
            <figure><span className="icons__play"><Play x={6.5} /></span><figcaption>{t({ en: 'Edges centred: looks too far left', ko: '양 끝 기준: 왼쪽으로 치우쳐 보임' })}</figcaption></figure>
            <figure><span className="icons__play"><Play x={8.3} /></span><figcaption>{t({ en: 'Weight centred', ko: '무게 중심 기준' })}</figcaption></figure>
          </div>
        </div>
      </Section>
      <Section id="mirroring" title={t({ en: 'Right to left', ko: '오른쪽에서 왼쪽으로 쓰는 화면' })}>
        <div className="guide">
          <p><L en={<>Under <Code>dir="rtl"</Code> the library mirrors the arrows it draws itself: back, previous and next, breadcrumbs, and the chevrons of lists, tables and trees. It does not mirror the icons you pass, nor an exported chevron used on its own.</>}
            ko={<><Code>dir="rtl"</Code>에서는 라이브러리가 직접 그리는 화살표를 좌우로 뒤집습니다. 뒤로, 이전과 다음, 이동 경로, 목록·표·트리의 꺾쇠가 여기에 해당합니다. 앱이 넘긴 아이콘이나 따로 가져다 쓴 꺾쇠 아이콘은 뒤집지 않습니다.</>} /></p>
          <ul>
            <li><L en="Mirror an icon that points along the line of text: an arrow to the next step, or a paper plane that flies forward." ko="글이 나아가는 방향을 가리키는 아이콘은 뒤집으세요. 다음 단계로 가는 화살표, 앞으로 날아가는 종이비행기가 그렇습니다." /></li>
            <li><L en="Leave the rest: clocks, ticks, media play, logos, and arrows that point up or down." ko="나머지는 그대로 두세요. 시계, 체크, 미디어 재생, 로고, 위아래를 가리키는 화살표가 그렇습니다." /></li>
          </ul>
          <div className="icons__rtl" dir="rtl">
            <Breadcrumbs aria-label={t({ en: 'Breadcrumbs, right to left', ko: '이동 경로, 오른쪽에서 왼쪽' })} items={[{ label: t({ en: 'Parcels', ko: '택배' }), href: '#/guide/icons' }, { label: t({ en: 'Collect', ko: '수령' }) }]} />
            <Button variant="neutral" endIcon={<ArrowRight />}>{t({ en: 'Next (as passed)', ko: '다음 (그대로)' })}</Button>
            <Button variant="neutral" endIcon={<ArrowRight className="icons__along" />}>{t({ en: 'Next (mirrored)', ko: '다음 (뒤집음)' })}</Button>
          </div>
          <Snippet>{MIRROR}</Snippet>
        </div>
      </Section>
      <Section id="names" title={t({ en: 'Colour and name', ko: '색과 이름' })}>
        <div className="guide">
          <ul>
            <li><L en={<>Draw with <Code>currentColor</Code>, so the icon takes the colour of its place in every theme.</>} ko={<><Code>currentColor</Code>로 그리면 어느 테마에서나 놓인 자리의 색을 따릅니다.</>} /></li>
            <li><L en={<>Hide an icon that only repeats the text beside it with <Code>aria-hidden</Code>. Many sets do this already; your own drawings need it. If the icon says more than the text, such as a warning, say that in words too.</>} ko={<>옆의 텍스트와 같은 뜻인 아이콘은 <Code>aria-hidden</Code>으로 숨기세요. 이미 숨겨 주는 아이콘 세트가 많지만, 직접 그린 아이콘에는 지정해야 합니다. 경고처럼 텍스트에 없는 뜻을 담은 아이콘이라면 그 뜻을 말로도 쓰세요.</>} /></li>
            <li><L en={<>An icon on its own needs an accessible name: give <Code>IconButton</Code> a <Code>label</Code> that says what it does ("Refresh"), not what it looks like.</>} ko={<>텍스트 없이 아이콘만 쓸 때는 접근성 이름이 필요합니다. <Code>IconButton</Code>의 <Code>label</Code>에는 생김새가 아니라 하는 일("새로고침")을 쓰세요.</>} /></li>
          </ul>
          <Snippet>{DRAWN}</Snippet>
        </div>
      </Section>
    </Page>
  );
}
