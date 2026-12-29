import { Banner, Code, Link } from '@satin-glass/react';
import { Page, Section } from '../shared';
import { L, useT, type Pair } from '../i18n';
import { useSite } from '../frame';
/* written by scripts/docs-tokens.mjs whenever the docs app is started or built */
import TOKENS from '../generated/tokens.json';

type Token = { name: string; values: string[]; used: string[]; by?: string[] };
const GROUPS = TOKENS as Record<string, Token[]>;
const COUNT = Object.values(GROUPS).reduce((n, g) => n + g.length, 0);
const THEMES: Pair[] = [{ en: 'Light', ko: '라이트' }, { en: 'Dark', ko: '다크' }, { en: 'Light, high contrast', ko: '라이트 고대비' }, { en: 'Dark, high contrast', ko: '다크 고대비' }];

/* the groups of tokens.json, in its order: [id, title, what they are for] */
const ABOUT: [string, Pair, Pair][] = [
  ['theme', { en: 'Theme colours and glass', ko: '테마 색과 유리' }, { en: 'What components are drawn with. Most change with the theme, so use them for anything of your own that should change with it.', ko: '컴포넌트를 그리는 색과 유리의 값입니다. 대부분 테마마다 값이 다르므로, 테마를 따라야 하는 앱의 요소에도 이 토큰을 쓰세요.' }],
  ['depth', { en: 'Depth and shadows', ko: '깊이와 그림자' }, { en: 'Grooves, raised parts and shadows. High contrast draws the grooves and most raised parts as outlines. A shadow written once for every theme still changes with the colour and strength it reads.', ko: '홈, 볼록한 부분, 그림자입니다. 고대비에서는 홈과 대부분의 볼록한 부분이 윤곽선이 됩니다. 모든 테마에 한 번만 적힌 그림자도, 읽는 색과 세기가 테마마다 달라 함께 바뀝니다.' }],
  ['radius', { en: 'Radius', ko: '모서리 반경' }, { en: 'Corners, by the size of what they belong to.', ko: '요소의 크기에 따라 정한 모서리 반경입니다.' }],
  ['space', { en: 'Space', ko: '간격' }, { en: 'Multiples of 4 px, so --sg-space-4 is 16 px, with three half steps: --sg-space-0_5 is 2 px.', ko: '4px의 배수입니다. --sg-space-4는 16px입니다. 절반 단계도 셋 있습니다. --sg-space-0_5는 2px입니다.' }],
  ['size', { en: 'Sizes', ko: '크기' }, { en: 'Heights shared by controls, rows and bars.', ko: '컨트롤, 행, 바가 함께 쓰는 높이입니다.' }],
  ['type', { en: 'Type', ko: '타이포그래피' }, { en: 'The fonts, then size, line height, weight and tracking for each text style.', ko: '글꼴, 그리고 텍스트 스타일마다 크기, 줄 높이, 굵기, 자간입니다.' }],
  ['motion', { en: 'Motion', ko: '모션' }, { en: 'Springs, durations and easings. The springs are those of the lively personality; another personality or reduced motion changes them. A spring is a long list of points, shown here as linear(…).', ko: '스프링, 지속 시간, 이징입니다. 스프링은 모션 성격이 lively일 때의 값이며, 다른 성격이나 동작 줄이기에서는 달라집니다. 스프링은 점이 많아 linear(…)로 줄여 표시합니다.' }],
  ['material', { en: 'Blur', ko: '블러' }, { en: 'The blur and the saturation behind glass. Reduced transparency draws glass opaque, without them.', ko: '유리 뒤의 블러와 채도입니다. 투명도 줄이기에서는 유리를 불투명하게 그리므로 쓰지 않습니다.' }],
  ['layer', { en: 'Layers', ko: '레이어' }, { en: 'The z-index of what floats.', ko: '떠 있는 요소의 z-index입니다.' }],
  ['palette', { en: 'Palette', ko: '팔레트' }, { en: 'The raw colours, the same in every theme. For text and surfaces, use a theme colour instead.', ko: '모든 테마에서 같은 기본 색입니다. 텍스트와 면에는 테마 색을 쓰세요.' }],
];

/* a value that is one colour (not a shadow with a colour in it), which a swatch can show */
const COLOUR = /^(#[0-9a-f]{3,8}|(?:rgba?|oklch|hsl)\([^()]*\))$/i;
function Value({ v }: { v: string }) {
  /* a spring's easing is a list of some 60 points */
  const text = v.startsWith('linear(') ? 'linear(…)' : v;
  return <>{COLOUR.test(v) && <span className="tokens__swatch" aria-hidden="true"><span style={{ background: v }} /></span>}<code>{text}</code></>;
}

const SHOWN = 4;
/* where a token is used: the first few components, the rest folded away, then the tokens built from it */
function Used({ token }: { token: Token }) {
  const t = useT();
  const link = (n: string, i: number) => [i ? ', ' : '', <a key={n} className="api__ref" href={`#/${n}`}>{n}</a>];
  const { used, by } = token, rest = used.slice(SHOWN);
  if (!used.length && !by) return <span className="api__none">{t({ en: 'none found', ko: '찾지 못함' })}</span>;
  return (
    <>
      {used.slice(0, SHOWN).flatMap(link)}
      {rest.length > 0 && (
        <details className="tokens__more"><summary aria-label={t({ en: `${rest.length} more that read ${token.name}`, ko: `${rest.length}개 더: ${token.name} 토큰을 쓰는 컴포넌트` })}>{t({ en: `${rest.length} more`, ko: `${rest.length}개 더` })}</summary>{rest.flatMap(link)}</details>
      )}
      {by && <div className="tokens__by">{t({ en: 'in ', ko: '이 토큰으로 만든 토큰: ' })}{by.flatMap((n, i) => [i ? ', ' : '', <code key={n}>{n}</code>])}</div>}
    </>
  );
}

function Table({ rows, label }: { rows: Token[]; label: string }) {
  const t = useT();
  /* a column per theme only where some token's value changes with it */
  const themed = rows.some((r) => r.values.length > 1);
  return (
    <div className="api__scroll" tabIndex={0} role="region" aria-label={label}>
      <table className={`api__table tokens${themed ? ' tokens--themed' : ''}`}>
        <thead><tr>
          <th scope="col">{t({ en: 'Token', ko: '토큰' })}</th>
          {themed ? THEMES.map((h) => <th key={h.en} scope="col">{t(h)}</th>) : <th scope="col">{t({ en: 'Value', ko: '값' })}</th>}
          <th scope="col">{t({ en: 'Read directly by', ko: '직접 읽는 컴포넌트' })}</th>
        </tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.name}>
            <th scope="row"><code>{r.name}</code></th>
            {!themed || r.values.length > 1 ? r.values.map((v, i) => <td key={i}><Value v={v} /></td>) : <td colSpan={THEMES.length}><Value v={r.values[0]} /></td>}
            <td><Used token={r} /></td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function Tokens() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Tokens', ko: '토큰' })}
      intro={<L en={<>Every CSS variable in the library's token stylesheet, {COUNT} of them, with what each theme sets it to and the components that read it directly.</>}
        ko={<>라이브러리의 토큰 스타일시트에 있는 CSS 변수 {COUNT}개를 모두 정리했습니다. 테마별 값과 그 토큰을 직접 읽는 컴포넌트를 함께 보여 줍니다.</>} />}>
      <Section title={t({ en: 'Using them', ko: '쓰는 법' })}>
        <div className="guide">
          <p><L en={<>Read a token in your own styles with <Code>var()</Code>, as in <Code>{'color: var(--sg-label-secondary)'}</Code>. To change one, pass it to <Code>{'createTheme({ tokens })'}</Code> without the <Code>--sg-</Code>; <Link href="#/guide/theming">Theming</Link> has an example.</>}
            ko={<>앱의 스타일에서는 <Code>{'color: var(--sg-label-secondary)'}</Code>처럼 <Code>var()</Code>로 읽습니다. 값을 바꾸려면 <Code>{'createTheme({ tokens })'}</Code>에 <Code>--sg-</Code>를 뺀 이름으로 넘깁니다. 예제는 <Link href="#/guide/theming">테마</Link>에 있습니다.</>} /></p>
          <p><L en={<>The last column is found by reading each component's own styles and code when the docs are built. It leaves out what a component gets through another one (a <Code>SearchField</Code> is a <Code>TextField</Code> inside, and only the latter is listed) and what the shared scripts read, such as the light on glass. So a token with nothing beside it can still have an effect.</>}
            ko={<>마지막 열은 문서를 빌드할 때 각 컴포넌트의 스타일과 코드를 읽어 찾은 결과입니다. 다른 컴포넌트를 거쳐 쓰는 것(<Code>SearchField</Code> 안에는 <Code>TextField</Code>가 있고, 목록에는 <Code>TextField</Code>만 나옵니다)과 유리의 빛처럼 공용 스크립트가 읽는 것은 빠집니다. 그래서 아무것도 적혀 있지 않은 토큰도 화면에 영향을 줄 수 있습니다.</>} /></p>
          <Banner tone="info" title={t({ en: 'What you can rely on', ko: '믿고 써도 되는 것' })}>
            <L en={<>The tokens on this page are for your app to read and set. Class names that start with <Code>sg-</Code> and <Code>data-sg-*</Code> attributes are not, unless a component's documentation names one for your use: they can change in any release. Before 1.0, a minor release can also change a token; the changelog lists what changed.</>}
              ko={<>이 페이지의 토큰은 앱에서 읽고 바꿔도 됩니다. <Code>sg-</Code>로 시작하는 클래스 이름과 <Code>data-sg-*</Code> 속성은 컴포넌트 문서에서 앱이 쓰도록 안내한 것이 아니면 어느 릴리스에서든 바뀔 수 있습니다. 1.0 전에는 마이너 릴리스에서 토큰도 바뀔 수 있으며, 바뀐 내용은 변경 내역에 적습니다.</>} />
          </Banner>
          <p><L en={<>The gallery's <Link href={site('gallery', '#/colors')}>Colour</Link> page shows the colours side by side, with their contrast.</>}
            ko={<>갤러리의 <Link href={site('gallery', '#/colors')}>색</Link> 페이지에서 색과 대비를 나란히 볼 수 있습니다.</>} /></p>
        </div>
      </Section>
      {ABOUT.map(([id, title, about]) => (
        <Section key={id} title={t(title)} intro={t(about)}><Table rows={GROUPS[id]} label={t(title)} /></Section>
      ))}
    </Page>
  );
}
