import { useMemo, useState } from 'react';
import { Badge, Banner, Button, Checkbox, Code, Link, Menu, MenuItem, SegmentedControl, Slider, Switch, Tabs, Text, TextField, ThemeProvider, accentTokens, createTheme, useTheme } from '@satin-glass/react';
import { Demo, Snippet, Page, Section } from '../shared';
import { L, useT } from '../i18n';
import { useSite } from '../frame';
import { ALL } from '../api';
import CSS_NEEDS from '../../../../packages/core/css-needs.json';

const REPO = 'https://github.com/webispy/satin-glass/blob/main';
const NEEDS: Record<string, { in?: string; needs: string[]; components?: string[] }> = CSS_NEEDS;
/* what data.css, the five sheets in one file, needs: theirs taken together. Each sheet's list is whole, so it is not
   followed further (graphs needs charts, not what charts needs) */
const DATA_SHEETS = Object.keys(NEEDS).filter((s) => NEEDS[s].in === 'data');
const DATA_NEEDS = [...new Set(DATA_SHEETS.flatMap((s) => NEEDS[s].needs))].filter((n) => !DATA_SHEETS.includes(n));

/* every stylesheet, what it styles (a category's inventory from the reference, or for one of data's five sheets the
   components it lists) and the stylesheets it needs besides foundation's (packages/core/css-needs.json, which the
   package ships as css/needs.json and the checks read too: css-split checks it) */
function Categories() {
  const t = useT();
  const inside = (c: string) => NEEDS[c].components ?? Object.keys(ALL).filter((n) => ALL[n].category === c && ['component', 'hook', 'function'].includes(ALL[n].kind) && !/Icon$/.test(n)).sort((a, b) => a.localeCompare(b, 'en'));
  const css = (names: readonly string[]) => names.map((n) => <Code key={n}>{n}</Code>).flatMap((x, i) => (i ? [' ', x] : [x]));
  return (
    <div className="api__scroll" tabIndex={0} role="region" aria-label={t({ en: 'Stylesheets', ko: '스타일시트' })}>
      <table className="api__table guide__categories">
        <thead><tr>
          <th scope="col">{t({ en: 'Stylesheet', ko: '스타일시트' })}</th><th scope="col">{t({ en: 'CSS to load as well', ko: '함께 불러올 CSS' })}</th>
          <th scope="col">{t({ en: 'What it holds', ko: '들어 있는 것' })}</th>
        </tr></thead>
        <tbody>{Object.entries(NEEDS).map(([c, { in: of, needs }]) => (
          <tr key={c} data-sheet={c} data-category={of ?? c}><th scope="row"><code>{c}</code>{of && <> ({t({ en: <>in <Code>{of}</Code></>, ko: <><Code>{of}</Code>에 포함</> })})</>}</th>
            <td>{c === 'foundation' ? t({ en: <>none (<Code>overlays</Code> for <Code>Portal</Code>)</>, ko: <>없음(<Code>Portal</Code>을 쓰면 <Code>overlays</Code>)</> }) : needs.length ? css(needs) : t({ en: 'none', ko: '없음' })}</td>
            <td>{inside(c).flatMap((n, i) => [i ? ', ' : '', <a key={n} className="api__ref" href={`#/${n}`}>{n}</a>])}{c === 'foundation' && t({ en: ', and the icons', ko: ', 아이콘' })}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export function GettingStarted() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Getting started', ko: '시작하기' })}
      intro={<L en="Install one package, load its styles, wrap the app in a theme, and use the components." ko="패키지 하나를 설치하고, 스타일을 불러오고, 앱을 테마로 감싼 뒤 컴포넌트를 씁니다." />}>
      <Section title={t({ en: 'Install', ko: '설치' })}>
        <div className="guide">
          <p><L en={<>A React app installs <Code>@satin-glass/react</Code> only; the design tokens and the behaviour core come with it. React and React DOM 18 (18.2 or later) or 19 are peer dependencies.</>}
            ko={<>React 앱에는 <Code>@satin-glass/react</Code> 하나만 설치하면 됩니다. 디자인 토큰과 동작 코어는 함께 설치됩니다. React와 React DOM 18(18.2 이상)이나 19가 필요합니다(peer dependency).</>} /></p>
          <Snippet lang="shell">{`npm i @satin-glass/react`}</Snippet>
          <p><L en="The packages are ESM only (no CommonJS build), and a bundler such as Vite or webpack is assumed."
            ko="패키지는 ESM으로만 제공하며(CommonJS 빌드 없음) Vite나 webpack 같은 번들러 사용을 전제로 합니다." /></p>
          <p><L en={<>Some of the examples also use icons from <Code>lucide-react</Code>. The library does not need it: install it to run those examples as they are, or use icons of your own.</>}
            ko={<>일부 예제는 <Code>lucide-react</Code>의 아이콘도 씁니다. 라이브러리에 필요한 패키지는 아닙니다. 예제를 그대로 실행하려면 설치하고, 아니면 앱에서 쓰는 아이콘으로 바꾸세요.</>} /></p>
          <Snippet lang="shell">{`npm i lucide-react`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Styles', ko: '스타일' })}>
        <div className="guide">
          <p><L en="The simplest start is one stylesheet with every component's styles." ko="가장 간단하게는 모든 컴포넌트의 스타일이 든 파일 하나를 불러옵니다." /></p>
          <Snippet lang="tsx">{`import '@satin-glass/react/styles.css';`}</Snippet>
          <p><L en={<>You can also load only the categories you use. <Code>foundation.css</Code> comes first, since it holds the tokens; the order of the others does not matter. Some categories are built from the components of others and need their stylesheets too, as the table shows.</>}
            ko={<>쓰는 카테고리의 CSS만 불러올 수도 있습니다. 토큰이 들어 있는 <Code>foundation.css</Code>를 맨 먼저 불러오고, 나머지 순서는 상관없습니다. 다른 카테고리의 컴포넌트를 쓰는 카테고리는 그쪽 CSS도 필요합니다. 필요한 CSS는 아래 표에 있습니다.</>} /></p>
          <Snippet lang="tsx">{`import '@satin-glass/react/css/foundation.css';   // always first
import '@satin-glass/react/css/controls.css';
import '@satin-glass/react/css/overlays.css';     // needed by navigation
import '@satin-glass/react/css/navigation.css';

import { ThemeProvider } from '@satin-glass/react/foundation';
import { Button } from '@satin-glass/react/controls';
import { TabBar } from '@satin-glass/react/navigation';`}</Snippet>
          <Categories />
          <p><L en={<>The data category's stylesheet is the largest, so it also comes as the five files it is made of: <Code>charts</Code>, <Code>graphs</Code>, <Code>table</Code>, <Code>code</Code> and <Code>conversation</Code>. Load <Code>data.css</Code> (with {DATA_NEEDS.map((n, i) => <span key={n}>{i ? (i === DATA_NEEDS.length - 1 ? ' and ' : ', ') : ''}<Code>{n}</Code></span>)}) for all of them, or load only the files that hold your components, with the stylesheets the table lists for each. For a line chart:</>}
            ko={<>data 카테고리의 CSS는 가장 커서, <Code>data.css</Code>를 나눈 다섯 파일(<Code>charts</Code>, <Code>graphs</Code>, <Code>table</Code>, <Code>code</Code>, <Code>conversation</Code>)로도 제공합니다. 모두 쓰려면 <Code>data.css</Code>를 불러오고 {DATA_NEEDS.map((n, i) => <span key={n}>{i ? ', ' : ''}<Code>{n}</Code></span>)}도 함께 불러오세요. 일부만 쓰려면 필요한 컴포넌트가 든 파일과, 표의 '함께 불러올 CSS'에 적힌 파일만 불러오세요. 꺾은선 차트라면 다음과 같습니다.</>} /></p>
          <Snippet lang="tsx">{`import '@satin-glass/react/css/foundation.css';   // always first
import '@satin-glass/react/css/layout.css';       // needed by charts
import '@satin-glass/react/css/charts.css';

import { LineChart } from '@satin-glass/react/data';`}</Snippet>
          <p><L en={<>The package carries the same table as <Code>@satin-glass/react/css/needs.json</Code>, for a build step that works out what to load. Each file's list is complete, so you do not need to follow its entries further. There is no entry for <Code>data.css</Code>: it needs what its five files need, together.</>}
            ko={<>같은 표가 패키지에 <Code>@satin-glass/react/css/needs.json</Code>으로 들어 있어서, 불러올 CSS를 빌드 단계에서 정할 때 쓸 수 있습니다. 파일마다 함께 불러올 CSS가 모두 적혀 있으니, 그 CSS의 목록까지 따라갈 필요는 없습니다. <Code>data.css</Code> 항목은 따로 없으며, 다섯 파일에 필요한 CSS를 모두 함께 불러오면 됩니다.</>} /></p>
          <p><L en={<>You can import components from the package root or from a category path; bundlers drop what you do not use either way. The category paths make it easier to match components with their stylesheets. <Link href={`${REPO}/docs/bundle-sizes.md`}>Bundle sizes</Link> lists what common imports and each stylesheet weigh.</>}
            ko={<>컴포넌트는 패키지 루트에서 가져와도 되고 카테고리 경로에서 가져와도 됩니다. 어느 쪽이든 번들러가 쓰지 않는 코드를 뺍니다. 카테고리 경로로 가져오면 어떤 CSS를 함께 불러와야 하는지 알기 쉽습니다. 자주 쓰는 컴포넌트와 CSS 파일의 크기는 <Link href={`${REPO}/docs/bundle-sizes.md`}>번들 크기</Link>(영어)에 있습니다.</>} /></p>
          <p><L en={<>If your app orders its own CSS layers, for example with a utility framework, use <Code>styles.layer.css</Code>. All its rules are in <Code>@layer satin-glass</Code>, so unlayered styles of your own win whatever their specificity.</>}
            ko={<>유틸리티 CSS 프레임워크를 쓰는 등 앱에서 CSS 레이어 순서를 직접 정한다면 <Code>styles.layer.css</Code>를 쓰세요. 모든 스타일이 <Code>@layer satin-glass</Code> 안에 있어서, 레이어 밖에 둔 앱 스타일이 명시도와 상관없이 우선합니다.</>} /></p>
          <Snippet lang="css">{`@import '@satin-glass/react/styles.layer.css';
/* or one category, in the layer yourself */
@import '@satin-glass/react/css/controls.css' layer(satin-glass);`}</Snippet>
          <p><L en={<>If the framework puts its own rules in layers, say where <Code>satin-glass</Code> comes among them, before any import. Tailwind CSS 4 resets elements in <Code>base</Code> and has its utilities in <Code>utilities</Code>: placed between the two, a component keeps its look and a utility on it, such as <Code>className="px-10"</Code>, still wins. Without the <Code>@layer</Code> line below, the order of the imports decides: with this stylesheet first, the reset takes away the buttons' background and padding; with it last, the utilities have no effect on what a component already sets.</>}
            ko={<>프레임워크도 스타일을 레이어에 넣는다면, import보다 앞에서 <Code>satin-glass</Code>의 순서를 정하세요. Tailwind CSS 4는 요소 초기화를 <Code>base</Code>에, 유틸리티를 <Code>utilities</Code>에 둡니다. 그 사이에 두면 컴포넌트의 모습이 유지되고, 컴포넌트에 준 <Code>className="px-10"</Code> 같은 유틸리티도 적용됩니다. 아래의 <Code>@layer</Code> 줄이 없으면 import 순서대로 정해집니다. 이 스타일시트를 먼저 불러오면 버튼의 배경과 패딩이 초기화되고, 나중에 불러오면 컴포넌트가 이미 정한 속성에는 유틸리티가 적용되지 않습니다.</>} /></p>
          <Snippet lang="css">{`@layer theme, base, satin-glass, components, utilities;
@import 'tailwindcss';
@import '@satin-glass/react/styles.layer.css';`}</Snippet>
          <p><L en={<>A few declarations are marked <Code>!important</Code>, such as those for a hidden tab panel, visually hidden text and forced colours. In a layer, these also win over an unlayered <Code>!important</Code> of yours. To override one, put your own <Code>!important</Code> in a layer ordered before <Code>satin-glass</Code>. <Link href={`${REPO}/packages/core/test/css-allowlist.json`}>The list</Link> gives the reason for each.</>}
            ko={<>숨긴 탭 패널, 화면에서 숨긴 텍스트, 강제 색상 모드 등에 쓰는 몇 가지 선언에는 <Code>!important</Code>가 붙어 있습니다. 레이어 안의 <Code>!important</Code>는 레이어 밖에 둔 앱의 <Code>!important</Code>보다도 우선합니다. 이런 선언을 덮어쓰려면 <Code>satin-glass</Code>보다 앞에 둔 레이어에서 <Code>!important</Code>를 쓰세요. 선언마다 붙인 이유는 <Link href={`${REPO}/packages/core/test/css-allowlist.json`}>목록</Link>(영어)에 있습니다.</>} /></p>
          <p><L en={<>Without a bundler (a <Code>&lt;link&gt;</Code> tag or a CDN), use <Code>styles.min.css</Code>. It is <Code>styles.css</Code> minified, under half its size once both are gzipped, with a source map back to it. A bundler minifies <Code>styles.css</Code> for you.</>}
            ko={<>번들러 없이(<Code>&lt;link&gt;</Code> 태그나 CDN) 쓴다면 <Code>styles.min.css</Code>를 쓰세요. <Code>styles.css</Code>를 minify한 파일로, 둘 다 gzip으로 압축하면 크기가 절반이 안 되고, <Code>styles.css</Code>를 가리키는 소스맵이 있습니다. 번들러는 <Code>styles.css</Code>를 직접 minify합니다.</>} /></p>
          <p><L en={<>Without React, use the CSS variables in <Link href={`${REPO}/packages/tokens/README.md`}><Code>@satin-glass/tokens</Code></Link>, and the same component styles with the behaviour behind them in <Link href={`${REPO}/packages/core/README.md`}><Code>@satin-glass/core</Code></Link>.</>}
            ko={<>React 없이 쓴다면 CSS 변수는 <Link href={`${REPO}/packages/tokens/README.md`}><Code>@satin-glass/tokens</Code></Link>에, 같은 컴포넌트 스타일과 그 동작 코드는 <Link href={`${REPO}/packages/core/README.md`}><Code>@satin-glass/core</Code></Link>에 있습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Theme', ko: '테마' })}>
        <div className="guide">
          <p><L en={<>Wrap the app in <Code>ThemeProvider</Code>. Appearance, contrast, reduced transparency and reduced motion follow the system unless <Code>createTheme</Code> sets them; the language (<Code>locale</Code>) is 'en-US' unless set.</>}
            ko={<>앱을 <Code>ThemeProvider</Code>로 감쌉니다. 화면 모드, 대비, 투명도 줄이기, 동작 줄이기는 <Code>createTheme</Code>에서 정하지 않으면 시스템 설정을 따르고, 언어(<Code>locale</Code>)는 정하지 않으면 'en-US'입니다.</>} /></p>
          <Snippet lang="tsx">{`import { ThemeProvider, createTheme, Button } from '@satin-glass/react';

const theme = createTheme({ mode: 'system', motion: 'lively', locale: 'en-US' });

export function App() {
  return (
    <ThemeProvider theme={theme}>
      <Button variant="filled">Continue</Button>
    </ThemeProvider>
  );
}`}</Snippet>
          <Text variant="headline" as="h3">{t({ en: 'A full-page app', ko: '페이지 전체를 쓰는 앱' })}</Text>
          <p><L en={<><Code>ThemeProvider</Code> adds a <Code>div</Code> and themes only what is inside it. If the app takes the whole page, give the page the theme's background, text colour and font in your own CSS, after the library's. The tokens are on <Code>html</Code> too. There they follow the system, <Code>color-scheme</Code> included, so the scrollbars match.</>}
            ko={<><Code>ThemeProvider</Code>는 <Code>div</Code>를 하나 추가하고 그 안에만 테마를 적용합니다. 앱이 페이지 전체를 쓴다면 라이브러리 CSS 다음에 불러오는 앱 CSS에서 페이지에도 테마의 배경, 글자색, 글꼴을 지정하세요. 토큰은 <Code>html</Code>에도 있습니다. 여기서는 <Code>color-scheme</Code>까지 시스템 설정을 따르므로 스크롤바도 그에 맞게 표시됩니다.</>} /></p>
          <Snippet lang="css">{`html {
  background: var(--sg-bg);
  color: var(--sg-label);
  font-family: var(--sg-font-sans);
}
body { margin: 0; }`}</Snippet>
          <p><L en={<>If the app fills the window and its panes scroll on their own, heights in per cent need every element above them to have a height, the provider's <Code>div</Code> included. <Code>#root</Code> stands for the element you render the app into. Leave this rule out when the page itself scrolls: the <Code>div</Code> would end at the window's height, and a sticky bar inside it would scroll away.</>}
            ko={<>앱이 창을 가득 채우고 영역마다 따로 스크롤된다면, 퍼센트 높이가 적용되도록 프로바이더의 <Code>div</Code>를 포함한 모든 상위 요소에 높이를 지정해야 합니다. <Code>#root</Code>는 앱을 렌더링하는 요소입니다. 페이지 자체가 스크롤되는 앱에는 이 규칙을 넣지 마세요. <Code>div</Code>가 창 높이에서 끝나, 그 안의 sticky 바가 스크롤과 함께 화면 밖으로 밀려납니다.</>} /></p>
          <Snippet lang="css">{`html, body, #root, #root > .sg-root { height: 100%; }`}</Snippet>
          <p><L en={<>If the theme sets <Code>mode</Code> or <Code>contrast</Code>, the page has to be told as well. Copy the outer provider's attributes onto <Code>html</Code>, on the server too, and change them when the setting changes. If the theme's <Code>tokens</Code> change the background, text colour or font, set the same variables on <Code>html</Code>. Providers further in style only their own area and need nothing here.</>}
            ko={<>테마에서 <Code>mode</Code>나 <Code>contrast</Code>를 정했다면 페이지에도 알려야 합니다. 가장 바깥 프로바이더에 붙는 속성을 서버에서부터 <Code>html</Code>에도 똑같이 쓰고, 설정이 바뀌면 함께 바꾸세요. 테마의 <Code>tokens</Code>로 배경, 글자색, 글꼴을 바꿨다면 같은 변수를 <Code>html</Code>에도 지정하세요. 안쪽 프로바이더는 자기 영역에만 적용되므로 따로 할 일이 없습니다.</>} /></p>
          <Snippet lang="html">{`<!-- createTheme({ mode: 'dark' }): dark, in the contrast the system asks for -->
<html data-sg-theme="system" data-sg-mode="dark" data-sg-contrast="system">

<!-- createTheme({ mode: 'dark', contrast: 'standard' }): nothing left to the system
     ('light', 'dark', 'light-hc' or 'dark-hc'; -hc is contrast: 'more') -->
<html data-sg-theme="dark">`}</Snippet>
          <p><L en={<>An app that shows toasts also needs one <Code>Toaster</Code> inside the theme, around everything that calls <Code>useToast</Code>. Outside a <Code>Toaster</Code>, a toast is not shown.</>}
            ko={<>토스트를 띄우는 앱은 테마 안에 <Code>Toaster</Code>도 하나 둡니다. <Code>useToast</Code>를 호출하는 부분을 모두 감싸야 하고, <Code>Toaster</Code> 밖에서는 토스트가 나타나지 않습니다.</>} /></p>
          <Snippet lang="tsx">{`import { ThemeProvider, Toaster } from '@satin-glass/react';

<ThemeProvider theme={theme}>
  <Toaster>
    <YourApp />
  </Toaster>
</ThemeProvider>`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Font', ko: '글꼴' })}>
        <div className="guide">
          <p><L en="Pretendard is the recommended font. It is not bundled: load it from a CDN or host it yourself."
            ko="권장 글꼴은 Pretendard입니다. 함께 배포하지 않으니 CDN에서 불러오거나 직접 호스팅하세요." /></p>
          <Snippet lang="html">{`<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Browsers and versions', ko: '브라우저와 버전' })}>
        <div className="guide">
          <p><L en={<>The library supports current Chrome, Edge, Safari and Firefox. Its styles use <Code>linear()</Code> easing, <Code>color-mix()</Code>, <Code>:has()</Code> and container queries, so the oldest versions that work are about Chrome and Edge 113, Safari 17.2 and Firefox 121. Where <Code>backdrop-filter</Code> is missing, glass is drawn as an opaque surface.</>}
            ko={<>최신 Chrome, Edge, Safari, Firefox를 지원합니다. 스타일에 <Code>linear()</Code> 이징, <Code>color-mix()</Code>, <Code>:has()</Code>, 컨테이너 쿼리를 쓰기 때문에 대략 Chrome·Edge 113, Safari 17.2, Firefox 121 이상이 필요합니다. <Code>backdrop-filter</Code>를 지원하지 않는 브라우저에서는 유리를 불투명한 면으로 그립니다.</>} /></p>
          <p><L en={<>Before 1.0, a minor release (0.x) can change or remove APIs. The <Link href={`${REPO}/CHANGELOG.md`}>changelog</Link> lists each change under Changed or Breaking changes, with what to use instead. Patch releases only fix bugs.</>}
            ko={<>1.0 전에는 마이너 릴리스(0.x)에서 API가 바뀌거나 없어질 수 있습니다. 바뀐 내용과 대신 쓸 방법은 <Link href={`${REPO}/CHANGELOG.md`}>변경 내역</Link>(영어)의 Changed와 Breaking changes에 적습니다. 패치 릴리스에서는 버그만 고칩니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Next', ko: '다음' })}>
        <div className="guide">
          <Banner tone="info" title={t({ en: 'The gallery shows each component working, with the code to use it; this reference lists every option and the values each component is drawn with.', ko: '갤러리에는 컴포넌트마다 실제로 동작하는 데모와 쓰는 코드가, 이 레퍼런스에는 모든 옵션과 컴포넌트를 그리는 값이 있습니다.' })} />
          <Text variant="subhead" tone="secondary" as="p"><L en={<>Start with <Link href={site('gallery', '#/buttons')}>Buttons</Link> or <Link href={site('gallery', '#/table')}>Tables</Link>; the <Link href={site('gallery', '#/material')}>Material</Link> page explains the glass and its light. <Link href="#/guide/theming">Theming</Link> covers the settings and colours. <Link href="#/guide/a11y">Accessibility</Link> says what the components do and what they need from you, and <Link href="#/guide/integration">Integration</Link> covers server rendering, Next.js and shadow DOM. <Link href="#/guide/choosing">Choosing a component</Link> compares the ones that overlap, <Link href="#/guide/tokens">Tokens</Link> lists the CSS variables, and <Link href="#/guide/testing">Testing and support</Link> helps you test an app that uses the library.</>}
            ko={<><Link href={site('gallery', '#/buttons')}>버튼</Link>이나 <Link href={site('gallery', '#/table')}>표</Link>부터 보세요. <Link href={site('gallery', '#/material')}>재질</Link> 페이지에서 유리와 빛을 설명합니다. 설정과 색은 <Link href="#/guide/theming">테마</Link>에, 컴포넌트가 하는 것과 앱이 해 줘야 하는 것은 <Link href="#/guide/a11y">접근성</Link>에, 서버 렌더링과 Next.js, Shadow DOM은 <Link href="#/guide/integration">연동</Link>에 있습니다. 쓰임이 비슷한 컴포넌트는 <Link href="#/guide/choosing">컴포넌트 고르기</Link>에서 비교하고, CSS 변수는 <Link href="#/guide/tokens">토큰</Link>에서 찾을 수 있습니다. 라이브러리를 쓰는 앱을 테스트할 때는 <Link href="#/guide/testing">테스트와 지원</Link>을 보세요.</>} /></Text>
        </div>
      </Section>
    </Page>
  );
}

/* the theme settings, one row each: the option, what it takes, its default and what it does */
function useThemeOptions() {
  const t = useT();
  return [
    ['mode', `'light' | 'dark' | 'system'`, `'system'`, t({ en: 'Light or dark appearance.', ko: '라이트 또는 다크 화면.' })],
    ['contrast', `'standard' | 'more' | 'system'`, `'system'`, t({ en: 'More contrast: outlines instead of tints, stronger text and separators.', ko: '대비 높이기: 틴트 대신 윤곽선, 더 진한 글자와 구분선.' })],
    ['reduceTransparency', `boolean | 'system'`, `'system'`, t({ en: 'Opaque surfaces instead of glass.', ko: '유리 대신 불투명한 면.' })],
    ['reduceMotion', `boolean | 'system'`, `'system'`, t({ en: 'Short movements without overshoot; drags still follow the finger.', ko: '넘치지 않는 짧은 움직임. 드래그는 그대로 손가락을 따라갑니다.' })],
    ['motion', `'calm' | 'lively' | 'playful'`, `'lively'`, t({ en: 'The motion personality: how far springs overshoot and selections stretch.', ko: '모션 성격: 스프링이 넘치는 정도와 선택 표시가 늘어나는 정도.' })],
    ['grooves', `'inset' | 'flat'`, `'inset'`, t({ en: 'Rails, fields and troughs cut in, or drawn as a flat tint.', ko: '레일·입력란·트랙을 오목하게 파거나 평평한 틴트로 그립니다.' })],
    ['touchSizes', `'off' | 'auto' | 'on'`, `'off'`, t({ en: 'Controls one step taller for a finger: on a touch screen, or always.', ko: '손가락으로 누르기 쉽게 컨트롤을 한 단계 키웁니다. 터치 화면에서만 적용하거나 항상 적용할 수 있습니다.' })],
    ['light', 'boolean', 'true', t({ en: 'The soft sheen on glass that follows a mouse or pen and gathers where you press with it.', ko: '유리 위에서 마우스·펜 포인터를 따르고 누른 자리에 모이는 은은한 광택.' })],
    ['composerControlsOverflow', `'scroll' | 'wrap'`, `'scroll'`, t({ en: <>What a <code>Composer</code> does with controls that do not fit beside its buttons: keeps them on one line that scrolls, or wraps them. A Composer's own <code>controlsOverflow</code> wins.</>, ko: <><code>Composer</code>의 컨트롤이 버튼 옆에 다 들어가지 않을 때 한 줄로 두고 스크롤할지, 다음 줄로 넘길지 정합니다. Composer에 직접 준 <code>controlsOverflow</code>가 우선합니다.</> })],
    ['locale', 'string', `'en-US'`, t({ en: 'The language, a BCP 47 tag: how dates, times and numbers are written, how text sorts, and the words components write themselves.', ko: '언어(BCP 47 태그): 날짜·시간·숫자 표기, 텍스트 정렬, 컴포넌트 내장 문구의 언어.' })],
    ['messages', 'MessagesOverride', '–', t({ en: <>The words components write themselves, for a language other than English or Korean, or to reword some: any part of the table, word by word (<code>{"{ cancel: 'キャンセル', time: { done: '完了' } }"}</code>). A component's own <code>labels</code> win.</>, ko: <>컴포넌트 내장 문구. 영어·한국어가 아닌 언어이거나 일부 문구를 바꿀 때, 필요한 문구만 하나씩 넣습니다(<code>{"{ cancel: 'キャンセル', time: { done: '完了' } }"}</code>). 컴포넌트의 <code>labels</code>가 우선합니다.</> })],
    ['tokens', 'Record<string, string>', '–', t({ en: <>CSS variables to override: <code>{"{ 'radius-md': '10px' }"}</code> sets <code>--sg-radius-md</code>. For a brand colour, use <code>accentTokens</code> (below).</>, ko: <>바꿀 CSS 변수: <code>{"{ 'radius-md': '10px' }"}</code>는 <code>--sg-radius-md</code>를 바꿉니다. 브랜드 색에는 아래의 <code>accentTokens</code>를 쓰세요.</> })],
  ] as const;
}

/* a provider inside the page's: the other scheme (so it shows in both), and the page's other settings, which it
   inherits; its menu opens in a portal at the end of the page and still takes the panel's theme */
function NestedTheme() {
  const t = useT(), outer = useTheme();
  const inner = useMemo(() => createTheme({ mode: outer.scheme === 'dark' ? 'light' : 'dark' }), [outer.scheme]);
  const [open, setOpen] = useState(false);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const dark = inner.mode === 'dark';
  return (
    <Demo data-demo="nested-theme">
      <Text variant="subhead" tone="secondary">{t({ en: 'The page’s theme', ko: '페이지 테마' })}</Text>
      <ThemeProvider theme={inner} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: 16, borderRadius: 'var(--sg-radius-lg)', boxShadow: 'inset 0 0 0 1px var(--sg-separator)' }}>
        <Text variant="subhead">{dark ? t({ en: 'A dark panel', ko: '다크 패널' }) : t({ en: 'A light panel', ko: '라이트 패널' })}</Text>
        <Switch defaultChecked aria-label={t({ en: 'Notifications', ko: '알림' })} />
        <Button ref={setAnchor} variant="tinted" size="sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>{t({ en: 'Menu', ko: '메뉴' })}</Button>
        <Menu open={open} onClose={() => setOpen(false)} anchor={anchor} aria-label={t({ en: 'Panel menu', ko: '패널 메뉴' })}>
          <MenuItem onClick={() => setOpen(false)}>{t({ en: 'Rename', ko: '이름 바꾸기' })}</MenuItem>
          <MenuItem onClick={() => setOpen(false)}>{t({ en: 'Duplicate', ko: '복제' })}</MenuItem>
        </Menu>
      </ThemeProvider>
    </Demo>
  );
}

/* a brand colour through the accent family: a middle one, one too pale for a white page and one too dark for a dark one */
const BRANDS = { green: '#03c75a', yellow: '#fee500', blue: '#3617ce' };
const BRAND_THEMES = { green: createTheme({ tokens: accentTokens(BRANDS.green) }), yellow: createTheme({ tokens: accentTokens(BRANDS.yellow) }), blue: createTheme({ tokens: accentTokens(BRANDS.blue) }) };
function BrandTheme() {
  const t = useT();
  const [brand, setBrand] = useState<keyof typeof BRANDS>('green');
  const [tab, setTab] = useState('day');
  return (
    <Demo data-demo="brand-theme">
      <SegmentedControl aria-label={t({ en: 'Brand colour', ko: '브랜드 색' })} value={brand} onChange={setBrand}
        options={[{ value: 'green', label: t({ en: 'Green', ko: '초록' }) }, { value: 'yellow', label: t({ en: 'Yellow', ko: '노랑' }) }, { value: 'blue', label: t({ en: 'Blue', ko: '파랑' }) }]} />
      <ThemeProvider theme={BRAND_THEMES[brand]} style={{ flex: '1 1 100%', display: 'grid', gap: 16, padding: 16, borderRadius: 'var(--sg-radius-lg)', boxShadow: 'inset 0 0 0 1px var(--sg-separator)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
          <Button variant="filled">{t({ en: 'Save', ko: '저장' })}</Button>
          <Button>{t({ en: 'Preview', ko: '미리 보기' })}</Button>
          <Button variant="plain">{t({ en: 'Cancel', ko: '취소' })}</Button>
          <Button variant="filled" tone="danger">{t({ en: 'Delete', ko: '삭제' })}</Button>
          <Badge tone="accent">3</Badge>
          <Text variant="body"><Link href="#/guide/theming">{t({ en: 'Read more', ko: '자세히 보기' })}</Link></Text>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
          <Switch defaultChecked aria-label={t({ en: 'Notifications', ko: '알림' })} />
          <Checkbox defaultChecked label={t({ en: 'Weekly report', ko: '주간 보고서' })} />
          <Slider defaultValue={60} aria-label={t({ en: 'Volume', ko: '음량' })} style={{ flex: '1 1 160px' }} />
        </div>
        <Tabs aria-label={t({ en: 'Period', ko: '기간' })} value={tab} onChange={setTab}
          items={[{ value: 'day', label: t({ en: 'Day', ko: '일' }) }, { value: 'week', label: t({ en: 'Week', ko: '주' }) }]} />
        <TextField label={t({ en: 'Name', ko: '이름' })} />
      </ThemeProvider>
    </Demo>
  );
}

export function Theming() {
  const t = useT(), site = useSite(), rows = useThemeOptions();
  return (
    <Page title={t({ en: 'Theming', ko: '테마' })}
      intro={<L en="One ThemeProvider sets the appearance, contrast, transparency, motion, grooves and language for everything inside it, overlays included. Settings left as 'system' follow the user's device."
        ko="ThemeProvider 하나가 안쪽의 모든 컴포넌트(오버레이 포함)에 화면 모드, 대비, 투명도, 모션, 홈 모양, 언어를 적용합니다. 'system'으로 둔 설정은 사용자 기기의 설정을 따릅니다." />}>
      <Section title={t({ en: 'Settings', ko: '설정' })}>
        <div className="guide">
          <p><L en={<>A theme names only what it changes. What you leave out comes from the provider outside or, when there is none, takes the default below.</>}
            ko={<>테마에는 바꾸는 것만 적습니다. 적지 않은 옵션은 바깥 프로바이더의 값을 따르고, 바깥 프로바이더가 없으면 아래 기본값을 씁니다.</>} /></p>
          <div className="api__scroll" tabIndex={0} role="region" aria-label={t({ en: 'Theme settings', ko: '테마 설정' })}>
            <table className="api__table">
              <thead><tr>
                <th scope="col">{t({ en: 'Option', ko: '옵션' })}</th><th scope="col">{t({ en: 'Type', ko: '타입' })}</th>
                <th scope="col">{t({ en: 'Default', ko: '기본값' })}</th><th scope="col">{t({ en: 'Description', ko: '설명' })}</th>
              </tr></thead>
              <tbody>{rows.map(([name, type, def, desc]) => (
                <tr key={name}><th scope="row"><code>{name}</code></th><td><code className="api__type">{type}</code></td><td><code>{def}</code></td><td>{desc}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p><L en={<>Background blur can be slow when the browser renders without GPU acceleration, as in some remote desktop sessions and virtual machines. By default <Code>reduceTransparency</Code> follows the system setting, and the library does not detect software rendering. If your app runs in such an environment, you can set it to <Code>true</Code>.</>}
            ko={<>일부 원격 데스크톱이나 가상 머신처럼 브라우저가 GPU 가속 없이 화면을 그리는 환경에서는 배경 블러가 느릴 수 있습니다. <Code>reduceTransparency</Code>는 기본적으로 시스템 설정을 따르며, 라이브러리가 소프트웨어 렌더링을 감지하지는 않습니다. 이런 환경에서 쓰는 앱이라면 <Code>true</Code>로 지정할 수 있습니다.</>} /></p>
          <Snippet lang="tsx">{`import { ThemeProvider, createTheme } from '@satin-glass/react';

// a remote desktop or VDI session: no blur, no long movements, whatever the OS says
const theme = createTheme({ reduceMotion: true, reduceTransparency: true, motion: 'calm' });

<ThemeProvider theme={theme}>{/* the app */}</ThemeProvider>`}</Snippet>
          <p><L en={<><Code>theme</Code> itself can be left out: at the top of an app, <Code>{'<ThemeProvider>'}</Code> alone follows the system and writes in English.</>}
            ko={<><Code>theme</Code>도 생략할 수 있습니다. 앱의 맨 바깥을 <Code>{'<ThemeProvider>'}</Code>로만 감싸면 시스템 설정을 따르고 내장 문구는 영어로 나옵니다.</>} /></p>
          <p><L en={<>A theme can be made while rendering. If every setting is the same as before, nothing inside renders again on its account. <Code>tokens</Code> and <Code>messages</Code> are compared as objects, not by what they hold, so keep them outside the component or in <Code>useMemo</Code>: written in place, they make a new theme on every render, and every component that reads the theme renders again.</>}
            ko={<>테마는 렌더링 중에 만들어도 됩니다. 모든 설정이 이전과 같으면 테마 때문에 안쪽이 다시 렌더링되지 않습니다. 단, <Code>tokens</Code>와 <Code>messages</Code>는 내용이 아니라 같은 객체인지를 비교하므로 컴포넌트 밖이나 <Code>useMemo</Code>에 두세요. 렌더링할 때마다 객체를 새로 만들면 매번 새 테마가 되어, 테마를 읽는 컴포넌트가 모두 다시 렌더링됩니다.</>} /></p>
          <Snippet lang="tsx">{`import { ThemeProvider, accentTokens, createTheme } from '@satin-glass/react';

const tokens = accentTokens('#03c75a');   // one object, kept

function App({ dark }: { dark: boolean }) {
  return <ThemeProvider theme={createTheme({ mode: dark ? 'dark' : 'light', tokens })}>{/* … */}</ThemeProvider>;
}`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Language and words', ko: '언어와 문구' })}>
        <div className="guide">
          <p><L en={<>Set <Code>locale</Code> once in the theme. It decides how dates, times and numbers are written and how tables sort text, and can be any locale. The words components write themselves come in English and Korean; under any other language they are in English until you supply your own in <Code>messages</Code>.</>}
            ko={<><Code>locale</Code>은 테마에서 한 번만 정하면 됩니다. 날짜, 시간, 숫자의 표기와 표의 정렬 순서가 이 로케일을 따르며, 어떤 로케일이든 쓸 수 있습니다. 컴포넌트 내장 문구는 영어와 한국어로 제공합니다. 다른 언어에서는 <Code>messages</Code>에 문구를 넣기 전까지 영어로 나옵니다.</>} /></p>
          <Snippet lang="tsx">{`const theme = createTheme({
  locale: 'ja-JP',
  messages: { cancel: 'キャンセル', time: { hour: '時', minute: '分', done: '完了' } },
});`}</Snippet>
          <p><L en={<>You can supply only the words you need; the type <Link href="#/MessagesOverride"><Code>MessagesOverride</Code></Link> lists every key. A component looks for each word in this order:</>}
            ko={<>전체를 다 넣지 않고 필요한 문구만 넣어도 됩니다. 모든 키는 <Link href="#/MessagesOverride"><Code>MessagesOverride</Code></Link> 타입에 있습니다. 컴포넌트는 다음 순서로 문구를 찾습니다.</>} /></p>
          <ol>
            <li><L en={<>the component's own <Code>labels</Code>;</>} ko={<>컴포넌트에 직접 준 <Code>labels</Code></>} /></li>
            <li><L en={<>the <Code>messages</Code> of the nearest <Code>ThemeProvider</Code>;</>} ko={<>가장 가까운 <Code>ThemeProvider</Code>의 <Code>messages</Code></>} /></li>
            <li><L en={<>the <Code>messages</Code> of the providers outside that one, going outwards until the language or script changes;</>} ko={<>그 바깥 <Code>ThemeProvider</Code>들의 <Code>messages</Code>. 언어나 문자 체계가 달라지는 곳까지만 찾습니다.</>} /></li>
            <li><L en="the built-in words." ko="내장 문구" /></li>
          </ol>
          <p><L en={<>A blank string counts as left out, and when a function returns a blank word, the built-in word is used. A component whose own <Code>locale</Code> has another language or script uses the built-in words for it, not the theme's. Built-in English shown under another language is marked with <Code>lang</Code>, so that a screen reader reads it as English. A built-in word shown because a function returned a blank one is not marked.</>}
            ko={<>빈 문자열은 넣지 않은 것으로 봅니다. 함수가 빈 문자열을 돌려주면 내장 문구를 씁니다. 컴포넌트에 직접 준 <Code>locale</Code>의 언어나 문자 체계가 테마와 다르면 테마의 문구 대신 그 로케일의 내장 문구를 씁니다. 다른 언어의 화면에 내장 영어 문구가 나올 때는 스크린 리더가 영어로 읽도록 <Code>lang</Code> 속성을 붙입니다. 함수가 빈 문자열을 돌려줘서 대신 나온 문구에는 붙지 않습니다.</>} /></p>
          <p><L en={<>To translate every word, check the object against the type <Link href="#/Messages"><Code>Messages</Code></Link>. TypeScript then reports a word that is missing or of the wrong type. This example does not compile until every word is there:</>}
            ko={<>문구를 모두 번역한다면 객체를 <Link href="#/Messages"><Code>Messages</Code></Link> 타입으로 검사하세요. 빠졌거나 타입이 맞지 않는 문구가 있으면 TypeScript가 오류로 알려 줍니다. 아래 예제는 나머지 문구를 모두 채워야 컴파일됩니다.</>} /></p>
          <Snippet lang="tsx">{`import { createTheme, type Messages } from '@satin-glass/react';

const ja = {
  clear: '消去',
  close: '閉じる',
  remove: (name) => (name ? \`\${name}を削除\` : '削除'),
  // … and every other word
} satisfies Messages;

export const theme = createTheme({ locale: 'ja-JP', messages: ja });`}</Snippet>
          <p><L en={<>A new version of the library, a minor one too, may add words. This check then fails until you translate them; the app still runs, with the built-in words for the new ones. For a few sections, use <Code>{"Pick<Messages, 'time' | 'date'>"}</Code>, but a component can also use words outside its section: the Cancel button of a TimePicker is <Code>cancel</Code>. The check does not find blank strings.</>}
            ko={<>라이브러리의 새 버전에는 문구가 추가될 수 있습니다. 마이너 버전도 마찬가지입니다. 그러면 번역을 채울 때까지 이 검사가 실패합니다. 앱은 그대로 동작하고, 새 문구는 내장 문구로 나옵니다. 일부 묶음만 검사하려면 <Code>{"Pick<Messages, 'time' | 'date'>"}</Code>를 쓰세요. 다만 컴포넌트는 다른 곳의 문구도 씁니다. 예를 들어 TimePicker의 취소 버튼은 <Code>cancel</Code>을 씁니다. 빈 문자열은 이 검사로 찾지 못합니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Nesting', ko: '중첩' })}>
        <div className="guide">
          <p><L en={<>Themes nest: a provider inside another sets its own part of the page, such as a dark panel in a light app. Every setting it leaves out inherits from the provider outside, so a theme with only a <Code>locale</Code> changes the language and keeps the mode, the contrast and the rest. To go back to the device's setting inside a theme that forces one, say <Code>'system'</Code>. <Code>messages</Code> add to the outer ones when the language and its script stay the same. <Code>tokens</Code> are not inherited: a provider inside sets the library's own semantic colours, shadows, depth and springs again, so give its theme the same <Code>tokens</Code> to keep yours there. Menus and dialogs render at the end of the page but keep the theme of the provider they were opened from. A toast takes the theme of the place its <Code>Toaster</Code> is in, not of the place that raised it.</>}
            ko={<>테마는 중첩할 수 있습니다. 라이트 앱 안의 다크 패널처럼, 안쪽 프로바이더는 자기가 감싼 영역의 테마를 따로 정합니다. 정하지 않은 설정은 모두 바깥 프로바이더에서 물려받으므로, <Code>locale</Code>만 적은 테마는 언어만 바꾸고 화면 모드, 대비 같은 나머지 설정은 그대로 둡니다. 바깥에서 고정한 설정을 안쪽에서 다시 기기 설정에 맞추려면 <Code>'system'</Code>으로 지정하세요. <Code>messages</Code>는 언어와 문자 체계가 같으면 바깥 문구에 더해집니다. <Code>tokens</Code>는 물려받지 않습니다. 안쪽 프로바이더는 시맨틱 컬러, 그림자, 깊이, 스프링을 라이브러리 값으로 다시 지정하므로, 바꾼 값을 안쪽에서도 쓰려면 안쪽 테마에도 같은 <Code>tokens</Code>를 적으세요. 메뉴와 대화상자는 페이지 끝에 그려지지만, 연 곳의 프로바이더 테마를 그대로 씁니다. 토스트는 띄운 곳이 아니라 <Code>Toaster</Code>가 있는 곳의 테마를 씁니다.</>} /></p>
          <NestedTheme />
          <Snippet lang="tsx">{`<ThemeProvider theme={createTheme({ mode: 'light' })}>
  <Toolbar />
  <ThemeProvider theme={createTheme({ mode: 'dark' })}>
    <Inspector />   {/* dark, with its menus and popovers */}
  </ThemeProvider>
</ThemeProvider>`}</Snippet>
          <p><L en={<>To give one part of the app its own motion personality without a new theme, wrap it in <Code>MotionScope</Code>. Components take no <Code>motion</Code> option of their own.</>}
            ko={<>테마를 새로 만들지 않고 앱의 한 부분만 모션 성격을 달리하려면 <Code>MotionScope</Code>로 감쌉니다. 컴포넌트에는 따로 <Code>motion</Code> 옵션이 없습니다.</>} /></p>
          <Snippet lang="tsx">{`import { MotionScope } from '@satin-glass/react';

<MotionScope motion="calm">
  <DataTable /* … */ />
</MotionScope>`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Colours and tokens', ko: '색과 토큰' })}>
        <div className="guide">
          <p><L en={<>Every colour, radius, space, shadow and spring is a CSS variable named <Code>--sg-…</Code>. To change some, name them in the theme's <Code>tokens</Code>, without the <Code>--sg-</Code>. They apply to the provider and to the menus and dialogs opened from it.</>}
            ko={<>색·반경·간격·그림자·스프링은 모두 <Code>--sg-…</Code> 이름의 CSS 변수입니다. 바꿀 변수는 <Code>--sg-</Code>를 뺀 이름으로 테마의 <Code>tokens</Code>에 적습니다. 그 프로바이더와 거기서 연 메뉴·대화상자에 적용됩니다.</>} /></p>
          <Snippet lang="tsx">{`createTheme({ tokens: { 'radius-md': '10px' } });`}</Snippet>
          <p><L en={<>The accent is more than one colour: a button has a shade at rest, hovered and pressed, and tints, text, links and the focus ring have their own, which vary with the theme. <Code>accentTokens</Code> works them all out from your brand colour. Call it outside the component, or keep its result in <Code>useMemo</Code>.</>}
            ko={<>강조색은 한 가지 색이 아닙니다. 버튼의 기본·호버·누름 상태, 틴트, 텍스트, 링크, 포커스 링이 저마다 다른 색을 쓰고, 테마에 따라서도 달라집니다. <Code>accentTokens</Code>는 브랜드 색 하나로 이 색들을 모두 만듭니다. 컴포넌트 밖에서 호출하거나 결과를 <Code>useMemo</Code>에 두세요.</>} /></p>
          <Snippet lang="tsx">{`import { ThemeProvider, accentTokens, createTheme } from '@satin-glass/react';

const theme = createTheme({ tokens: accentTokens('#03c75a') });   // right in light, dark and high contrast

<ThemeProvider theme={theme}>{/* the app */}</ThemeProvider>`}</Snippet>
          <BrandTheme />
          <ul>
            <li><L en={<>The colour is written <Code>#rgb</Code> or <Code>#rrggbb</Code>. Anything else warns in the console and keeps the built-in accent.</>}
              ko={<>색은 <Code>#rgb</Code>나 <Code>#rrggbb</Code>로 적습니다. 다른 형식이면 콘솔에 경고를 남기고 기본 강조색을 그대로 씁니다.</>} /></li>
            <li><L en={<>In light and dark, filled buttons and accent badges have exactly your colour, under white or black text, whichever is readable. A switch, a tick, the circle of a chosen day and a tab's line show a state by colour, without text, so where your colour is too close to the background (yellow on white, a deep blue on a dark page), these take a darker or lighter shade of it, <Code>accent-mark</Code>. High contrast uses a deep shade throughout, except in dark high contrast for rails (a slider, a progress bar, a switch) and marks with no text on them (a tab's line, a timeline's steps, a dot), which take a lighter one, <Code>accent-on-rail</Code>.</>}
              ko={<>라이트와 다크에서 채운 버튼과 강조색 배지는 지정한 색을 그대로 쓰고, 글자는 흰색과 검은색 중 잘 읽히는 쪽을 씁니다. 스위치, 체크 표시, 고른 날짜의 원, 탭의 선은 글자 없이 색으로 상태를 나타냅니다. 그래서 지정한 색이 배경과 비슷하면(흰 배경의 노란색, 어두운 배경의 짙은 파란색) 그보다 더 진하거나 밝은 색(<Code>accent-mark</Code>)을 씁니다. 고대비에서는 짙은 색을 쓰되, 다크 고대비의 레일(슬라이더, 진행 막대, 스위치)과 글자가 없는 표시(탭의 선, 타임라인의 단계, 점)는 배경에 묻히지 않도록 더 밝은 색(<Code>accent-on-rail</Code>)을 씁니다.</>} /></li>
            <li><L en={<>Text has a contrast of at least 4.5:1 (7:1 in high contrast) on the library's own backgrounds. If you change those too, check it again.</>}
              ko={<>텍스트는 라이브러리의 기본 배경에서 대비가 4.5:1(고대비에서는 7:1) 이상입니다. 배경색도 바꾼다면 대비를 다시 확인하세요.</>} /></li>
            <li><L en={<>The colours of chart series (<Code>chart-1</Code> to <Code>chart-6</Code>) do not change: they are chosen as a set, so that any two can be told apart, even with a red–green or blue–yellow colour-vision deficiency. To use your own, set <Code>{"'chart-1'"}</Code> or as many of the six as you need. Each is then the same in every theme: check it against the background in light and in dark, and against the other series with your browser's simulation of colour-vision deficiencies.</>}
              ko={<>차트 계열 색(<Code>chart-1</Code>~<Code>chart-6</Code>)은 적록이나 청황 색각 이상이 있어도 어느 두 색이든 구별되도록 한 벌로 고른 것이라 바뀌지 않습니다. 다른 색을 쓰려면 <Code>{"'chart-1'"}</Code>부터 필요한 만큼 지정하세요. 지정한 색은 모든 테마에서 같으므로 라이트와 다크에서 배경과의 대비를 확인하고, 브라우저의 색각 이상 시뮬레이션으로 다른 계열과 구별되는지도 확인하세요.</>} /></li>
            <li><L en={<>To change one of the accent's tokens, set it after the rest: <Code>{"{ ...accentTokens('#03c75a'), 'focus-ring': '#808080' }"}</Code>. A value set this way is the same in every theme, so check it in light and in dark.</>}
              ko={<>강조색 토큰 중 하나만 바꾸려면 <Code>{"{ ...accentTokens('#03c75a'), 'focus-ring': '#808080' }"}</Code>처럼 뒤에 적습니다. 이렇게 넣은 값은 모든 테마에서 같으므로 라이트와 다크에서 모두 확인하세요.</>} /></li>
          </ul>
          <p><L en={<>In CSS, where you set a variable decides whether it takes effect. Each provider sets the semantic colours, shadows and depth again for its own theme, and springs again for its motion, so a value for one of these on <Code>:root</Code> stops at the provider. These are set on <Code>:root</Code> alone, and a value there reaches the whole page:</>}
            ko={<>CSS로 바꿀 때는 어디에 지정하느냐에 따라 적용 여부가 달라집니다. 프로바이더마다 시맨틱 컬러, 그림자, 깊이는 자기 테마에 맞게, 스프링은 자기 모션 설정에 맞게 다시 지정하므로, 이 값을 <Code>:root</Code>에서 바꾸면 프로바이더 안에는 적용되지 않습니다. 다음 값은 <Code>:root</Code>에만 있어서, 거기서 바꾸면 페이지 전체에 적용됩니다.</>} /></p>
          <ul>
            <li><L en={<>the palette's steps (<Code>--sg-iris-600</Code>); the semantic colours are values of their own and do not follow a change here</>} ko={<>팔레트의 단계(<Code>--sg-iris-600</Code>). 시맨틱 컬러는 값을 따로 가지고 있어 팔레트를 바꿔도 따라 바뀌지 않습니다.</>} /></li>
            <li><L en={<>spacing, radii and control sizes (<Code>--sg-space-*</Code>, <Code>--sg-radius-*</Code>, <Code>--sg-size-*</Code>)</>} ko={<>간격, 반경, 컨트롤 크기(<Code>--sg-space-*</Code>, <Code>--sg-radius-*</Code>, <Code>--sg-size-*</Code>)</>} /></li>
            <li><L en={<>fonts and text styles (<Code>--sg-font-*</Code>, <Code>--sg-text-*</Code>)</>} ko={<>글꼴과 텍스트 스타일(<Code>--sg-font-*</Code>, <Code>--sg-text-*</Code>)</>} /></li>
            <li><L en={<>the glass's blur and saturation (<Code>--sg-blur*</Code>, <Code>--sg-saturate</Code>)</>} ko={<>유리의 블러와 채도(<Code>--sg-blur*</Code>, <Code>--sg-saturate</Code>)</>} /></li>
            <li><L en={<>stacking order, durations and easings (<Code>--sg-z-*</Code>, <Code>--sg-duration-*</Code>, <Code>--sg-ease-*</Code>)</>} ko={<>쌓임 순서, 지속 시간, 이징(<Code>--sg-z-*</Code>, <Code>--sg-duration-*</Code>, <Code>--sg-ease-*</Code>)</>} /></li>
          </ul>
          <Banner tone="warning" title={t({ en: 'Check the contrast of colours you bring', ko: '직접 정한 색은 대비를 확인하세요' })}>
            {t({ en: 'The built-in themes are checked for WCAG contrast when the tokens are built; a colour set at run time is not. Keep text on it at 4.5:1 or more, and set it in each theme you use, high contrast included.', ko: '내장 테마는 토큰을 빌드할 때 WCAG 대비를 검사하지만, 런타임에 지정한 색은 검사하지 않습니다. 그 위 텍스트의 대비를 4.5:1 이상으로 맞추고, 고대비를 포함해 쓰는 테마마다 지정하세요.' })}
          </Banner>
          <p><L en={<>The <Link href={site('gallery', '#/colors')}>Colour</Link> page lists the palette and the semantic colours, each step with its contrast against white and black text.</>}
            ko={<><Link href={site('gallery', '#/colors')}>색</Link> 페이지에 팔레트와 시맨틱 컬러가 있고, 칸마다 흰·검은 글자와의 대비가 적혀 있습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Your own styles', ko: '직접 작성하는 스타일' })}>
        <div className="guide">
          <p><L en={<>Style your own parts with the tokens: they already change with the theme, the system's settings and nested providers. For what CSS cannot reach, read <Code>useTheme()</Code>, as below.</>}
            ko={<>직접 만든 요소도 토큰으로 스타일을 지정하세요. 토큰은 테마, 시스템 설정, 중첩한 프로바이더에 맞춰 바뀝니다. CSS로 할 수 없는 일에는 아래처럼 <Code>useTheme()</Code>을 쓰세요.</>} /></p>
          <Snippet lang="css">{`.note { color: var(--sg-label); background: var(--sg-surface); border: 1px solid var(--sg-separator); }`}</Snippet>
          <p><L en={<>A selector on the theme is the last resort, for a picture that has a dark version, say. <Code>data-sg-theme</Code> names the theme (<Code>"dark"</Code> or <Code>"dark-hc"</Code>, for example) only when both the mode and the contrast are set. When either is left to the system, the attribute is <Code>"system"</Code>, and <Code>data-sg-mode</Code> and <Code>data-sg-contrast</Code> hold what the theme asked for. Dark therefore takes three selectors, one of them in a media query:</>}
            ko={<>테마를 선택자로 구분하는 것은 다크 버전이 따로 있는 그림처럼 다른 방법이 없을 때만 쓰세요. <Code>data-sg-theme</Code>에 테마 이름(<Code>"dark"</Code>, <Code>"dark-hc"</Code> 등)이 들어가는 것은 화면 모드와 대비를 모두 정했을 때뿐입니다. 하나라도 시스템 설정을 따르면 이 속성은 <Code>"system"</Code>이 되고, 테마에서 정한 값은 <Code>data-sg-mode</Code>와 <Code>data-sg-contrast</Code>에 들어갑니다. 그래서 다크 테마에는 선택자가 세 개 필요하고, 그중 하나는 미디어 쿼리 안에 둡니다.</>} /></p>
          <Snippet lang="css">{`[data-sg-theme^="dark"] .logo,
[data-sg-theme="system"][data-sg-mode="dark"] .logo { background-image: url(logo-dark.svg); }
@media (prefers-color-scheme: dark) {
  [data-sg-theme="system"][data-sg-mode="system"] .logo { background-image: url(logo-dark.svg); }
}`}</Snippet>
          <p><L en={<>For high contrast, match <Code>[data-sg-theme$="-hc"]</Code> and <Code>[data-sg-theme="system"][data-sg-contrast="more"]</Code>, and under <Code>@media (prefers-contrast: more)</Code> also <Code>[data-sg-theme="system"][data-sg-contrast="system"]</Code>. Selectors like these also reach into a provider nested inside, which may have another theme. All of them are for what is inside a provider: a page with none follows the system, so use <Code>:root</Code> under the media query there.</>}
            ko={<>고대비에는 <Code>[data-sg-theme$="-hc"]</Code>와 <Code>[data-sg-theme="system"][data-sg-contrast="more"]</Code>를 쓰고, <Code>@media (prefers-contrast: more)</Code> 안에 <Code>[data-sg-theme="system"][data-sg-contrast="system"]</Code>도 넣습니다. 이런 선택자는 안쪽에 중첩한 프로바이더에도 적용되는데, 그 프로바이더의 테마는 다를 수 있습니다. 여기 나온 선택자는 모두 프로바이더 안쪽에 쓰는 것입니다. 프로바이더가 없는 페이지는 시스템 설정을 따르므로, 미디어 쿼리 안에서 <Code>:root</Code>를 쓰세요.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Reading the theme', ko: '테마 읽기' })}>
        <div className="guide">
          <p><L en={<><Code>useTheme()</Code> returns the nearest theme with every 'system' setting resolved: <Code>scheme</Code> is light or dark, <Code>reducedMotion</Code> and <Code>reducedTransparency</Code> are booleans. Use it for anything you draw yourself, such as a canvas or a third-party chart.</>}
            ko={<><Code>useTheme()</Code>은 가장 가까운 테마를 돌려주며, 'system' 설정은 모두 실제 값으로 바뀌어 있습니다. <Code>scheme</Code>은 light 또는 dark, <Code>reducedMotion</Code>과 <Code>reducedTransparency</Code>는 boolean입니다. 캔버스나 다른 차트 라이브러리처럼 직접 그리는 것에 쓰세요.</>} /></p>
          <Snippet lang="tsx">{`const { scheme, reducedMotion } = useTheme();
const duration = reducedMotion ? 0 : 240;`}</Snippet>
        </div>
      </Section>
    </Page>
  );
}

export function Accessibility() {
  const t = useT();
  return (
    <Page title={t({ en: 'Accessibility', ko: '접근성' })}
      intro={<L en="What the components do for you, what they need from you, and what has not been verified yet."
        ko="컴포넌트가 알아서 하는 것, 앱이 해 줘야 하는 것, 아직 확인하지 않은 것입니다." />}>
      <Section title={t({ en: 'What the components do', ko: '컴포넌트가 하는 것' })}>
        <div className="guide">
          <ul>
            <li><L en="Everything works from the keyboard. Tabs, segmented controls and radio groups move with the arrow keys; menus add Home, End and type-ahead; Escape closes overlays."
              ko="모든 컴포넌트를 키보드로 쓸 수 있습니다. 탭·세그먼트 컨트롤·라디오 그룹은 방향키로 이동하고, 메뉴에서는 Home·End와 첫 글자로 항목 찾기도 됩니다. 오버레이는 Esc로 닫힙니다." /></li>
            <li><L en="Dialogs, sheets and drawers keep focus inside while open and give it back to the control that opened them; menus return focus to their button, Safari included."
              ko="대화상자·시트·드로어는 열려 있는 동안 포커스를 안에 두고, 닫히면 연 컨트롤로 돌려줍니다. 메뉴는 Safari에서도 포커스를 버튼으로 돌려줍니다." /></li>
            <li><L en="Focus is always visible, in every theme and with forced colours."
              ko="포커스는 모든 테마와 강제 색상 모드에서 언제나 보입니다." /></li>
            <li><L en="The system's reduced motion, reduced transparency, increased contrast and forced colours are followed. The app can also set the first three itself (see Theming), for remote desktops where motion and blur stutter."
              ko="시스템의 동작 줄이기, 투명도 줄이기, 대비 높이기, 강제 색상 모드를 따릅니다. 강제 색상 모드를 뺀 세 가지는 앱에서 직접 켤 수도 있어서, 움직임과 블러가 끊기는 원격 데스크톱 등에서 쓸 수 있습니다(테마 참고)." /></li>
            <li><L en="Charts keep their data as a table for screen readers and announce the point under the keyboard."
              ko="차트는 스크린 리더용으로 데이터를 표로 갖고 있고, 키보드로 고른 점을 읽어 줍니다." /></li>
            <li><L en="Text colours meet WCAG contrast in every built-in theme; the token build fails otherwise."
              ko="모든 내장 테마의 글자 색이 WCAG 대비를 지킵니다. 못 지키면 토큰 빌드가 실패합니다." /></li>
          </ul>
        </div>
      </Section>

      <Section title={t({ en: 'What they need from you', ko: '앱이 해 줘야 하는 것' })}>
        <div className="guide">
          <ul>
            <li><L en={<>An accessible name for every control without visible text: <Code>IconButton</Code> requires <Code>label</Code>, and a <Code>SegmentedControl</Code> with <Code>iconOnly</Code> still takes a label per option.</>}
              ko={<>화면에 텍스트가 없는 컨트롤에는 접근성 이름을 지정합니다. <Code>IconButton</Code>은 <Code>label</Code>이 필수이고, <Code>iconOnly</Code>인 <Code>SegmentedControl</Code>도 옵션마다 라벨을 받습니다.</>} /></li>
            <li><L en={<>An <Code>aria-label</Code> for tables, charts, tab sets and toolbars that have no visible heading naming them.</>}
              ko={<>이름을 알려 주는 제목이 화면에 없는 표·차트·탭·툴바에는 <Code>aria-label</Code>을 지정합니다.</>} /></li>
            <li><L en={<>A longer name for a field whose visible label is short: <Code>aria-label</Code> takes the place of the name <Code>label</Code> gives on every form control, and must contain the label's text as a word ("Call to compare (B)" for a field labelled "B").</>}
              ko={<>보이는 라벨이 짧은 필드에 더 긴 이름이 필요하면 <Code>aria-label</Code>을 지정합니다. 모든 폼 컨트롤에서 <Code>label</Code> 대신 접근성 이름이 되며, 라벨 텍스트를 단어로 포함해야 합니다("B" 라벨이면 "비교할 호출 (B)").</>} /></li>
            <li><L en="Not colour alone: a status shown in colour also shows in text or an icon (Tag and Banner take both)."
              ko="색에만 기대지 않기: 색으로 나타내는 상태는 텍스트나 아이콘으로도 함께 보여 줍니다(Tag와 Banner는 둘 다 받습니다)." /></li>
            <li><L en={<>Chart series that differ by more than colour: a <Code>ScatterChart</Code> gives each of up to six groups a shape of its own, and a <Code>LineChart</Code> gives each of up to six lines a pattern of its own in high contrast, forced colours and print. If you choose the same <Code>shape</Code> or <Code>line</Code> for several, only colour tells them apart.</>}
              ko={<>차트 계열을 색만으로 구별하지 않기: <Code>ScatterChart</Code>는 묶음 여섯 개까지 점 모양을 서로 다르게 하고, <Code>LineChart</Code>는 고대비·강제 색상 모드·인쇄에서 선 여섯 개까지 선 모양을 서로 다르게 합니다. 여러 계열에 같은 <Code>shape</Code>나 <Code>line</Code>을 지정하면 색으로만 구별됩니다.</>} /></li>
            <li><L en={<>The page's language on <Code>{'<html lang>'}</Code>, and the same language once in <Code>{"createTheme({ locale })"}</Code>: dates, times, numbers and sorting follow any locale; the words components write themselves come in English and Korean. For another language, pass your words as <Code>{"createTheme({ locale, messages })"}</Code>; <Link href="#/guide/theming">Theming</Link> says what is shown for the ones you leave out. When your words name a control that shows a label (a page number, say), keep that label inside the name as a word.</>}
              ko={<><Code>{'<html lang>'}</Code>에 페이지 언어를 적고, 같은 언어를 <Code>{"createTheme({ locale })"}</Code>에 한 번 정합니다. 날짜, 시간, 숫자 표기와 표의 정렬은 어떤 로케일이든 그 방식을 따르고, 컴포넌트 내장 문구는 영어와 한국어를 지원합니다. 다른 언어에서는 <Code>{"createTheme({ locale, messages })"}</Code>로 문구를 넣습니다. 넣지 않은 문구를 어떻게 정하는지는 <Link href="#/guide/theming">테마</Link>에 있습니다. 보이는 라벨이 있는 컨트롤의 접근성 이름에는 그 라벨이 독립된 단어로 들어가야 합니다.</>} /></li>
          </ul>
        </div>
      </Section>

      <Section title={t({ en: 'Contrast of shapes', ko: '모양의 대비' })}>
        <div className="guide">
          <p><L en={<>On opaque surfaces, text meets WCAG contrast in every built-in theme, and the focus ring reaches 3:1. On glass, contrast depends on what is behind: over a bright photo in the dark theme, or a dark one in the light theme, small text such as a selected tab's label can fall below 4.5:1. High contrast and reduced transparency make the glass opaque. The shapes of some controls do not reach the 3:1 that WCAG 1.4.11 asks of them, on purpose: the default themes keep their look where the two conflict. The <Link href={`${REPO}/docs/design-language.md#4-접근성`}>design language</Link> (in Korean), section 4, records these:</>}
            ko={<>불투명한 표면에서는 모든 내장 테마의 텍스트가 WCAG 대비를 지키고, 포커스 링은 3:1 이상입니다. 유리 위에서는 뒤에 무엇이 있는지에 따라 대비가 달라집니다. 다크 테마에서 밝은 사진 위에, 또는 라이트 테마에서 어두운 사진 위에 있으면 선택한 탭의 라벨 같은 작은 글자는 4.5:1에 못 미칠 수 있습니다. 고대비와 투명도 줄이기에서는 유리가 불투명해집니다. 일부 컨트롤의 모양은 WCAG 1.4.11의 3:1에 못 미칩니다. 기본 테마에서는 이 기준과 모습이 충돌할 때 모습을 우선했기 때문입니다. <Link href={`${REPO}/docs/design-language.md#4-접근성`}>디자인 언어</Link> 4장에 정리된 항목은 다음과 같습니다.</>} /></p>
          <ul>
            <li><L en="An off switch, and the empty rail of a slider, a progress bar or a meter: 1.1 to 1.2:1 against the background, light and dark."
              ko="꺼진 스위치, 슬라이더·진행 막대·미터의 빈 레일: 라이트와 다크 모두 배경과 1.1~1.2:1" /></li>
            <li><L en="A meter's warning fill in the light theme: 2.85:1 against its rail." ko="라이트 테마에서 미터의 경고색 채움: 레일과 2.85:1" /></li>
            <li><L en="An on switch over dark glass: its rail is 2.71:1 against the glass." ko="다크 유리 위의 켜진 스위치: 레일이 유리와 2.71:1" /></li>
          </ul>
          <p><L en={<>High contrast outlines the rails, and on a page or a card what fills one to show a value or a state (a slider, a progress bar, a switch, a meter) is at least 3:1 against the empty rail, unless it is disabled. If you set a status colour yourself in high contrast, set its <Code>-on-rail</Code> token too, such as <Code>--sg-warning-on-rail</Code>. For the accent, set <Code>--sg-accent-on-rail</Code> and <Code>--sg-accent-text</Code>, which fills meters there; <Code>accentTokens</Code> sets them all.</>}
            ko={<>고대비 테마는 레일에 윤곽선을 두릅니다. 페이지와 카드 위에서는 값이나 상태를 보여 주는 채움(슬라이더, 진행 막대, 스위치, 미터)도 비활성 상태가 아니면 빈 레일과 3:1 이상입니다. 고대비에서 상태색을 직접 바꾼다면 <Code>--sg-warning-on-rail</Code>처럼 그 색의 <Code>-on-rail</Code> 토큰도 함께 지정하세요. 강조색을 바꾼다면 <Code>--sg-accent-on-rail</Code>과 고대비에서 미터를 채우는 <Code>--sg-accent-text</Code>도 지정해야 하며, <Code>accentTokens</Code>를 쓰면 모두 만들어 줍니다.</>} /></p>
          <p><L en="The state does not rest on that contrast alone: a switch and a slider show it by where the knob is, a meter usually by a value beside it, and assistive technology reads all of them. With a meter, show the value as text."
            ko="상태를 이 대비로만 나타내지는 않습니다. 스위치와 슬라이더는 손잡이 위치로, 미터는 대개 옆에 적힌 값으로 알 수 있고, 보조 기술은 모두 읽습니다. 미터를 쓸 때는 값을 텍스트로도 보여 주세요." /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Text size', ko: '글자 크기' })}>
        <div className="guide">
          <p><L en="Text sizes and control heights are set in px. Browser zoom enlarges both, and the pages of these docs fit a width of 320 px, which is what a 1280 px window has at 400% zoom. The browser's default font size setting, on the other hand, does not change the text: a reader who relies on it has to zoom instead. This will be decided again before 1.0."
            ko="글자 크기와 컨트롤 높이는 px로 정해져 있습니다. 브라우저의 확대 기능을 쓰면 함께 커지며, 이 문서의 페이지는 1280px 창을 400%로 확대했을 때의 폭인 320px에도 맞습니다. 하지만 브라우저 설정에서 기본 글꼴 크기를 바꿔도 글자 크기는 달라지지 않으므로, 이 설정을 쓰는 사용자는 화면을 확대해야 합니다. 1.0 전에 다시 결정할 예정입니다." /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Focus under a sticky bar', ko: '고정된 바에 가려지는 포커스' })}>
        <div className="guide">
          <p><L en={<>When Tab moves to a control out of view, the browser can scroll it to the edge of the window, under a bar that stays there. If your app has a sticky or fixed <Code>AppBar</Code>, set <Code>scroll-padding-top</Code> to what is covered, from the top of the window to the bar's lower edge, and a little more. The browser then keeps what it scrolls to clear of the bar.</>}
            ko={<>Tab으로 화면 밖의 컨트롤로 이동하면 브라우저가 그 컨트롤을 창 가장자리까지만 스크롤해, 그 자리에 고정된 바에 가려질 수 있습니다. 앱에 <Code>sticky</Code>나 <Code>fixed</Code>로 고정한 <Code>AppBar</Code>가 있으면, 가려지는 높이(창 위쪽부터 바의 아래쪽까지보다 조금 크게)를 <Code>scroll-padding-top</Code>에 지정하세요. 그러면 스크롤한 컨트롤이 바에 가려지지 않습니다.</>} /></p>
          <Snippet lang="css">{`html { scroll-padding-top: 80px; }   /* a 56 px bar, its 12 px inset, and room for the focus ring */`}</Snippet>
          <p><L en={<>If a pane scrolls instead of the page, set it on that pane.</>} ko={<>페이지가 아니라 화면의 한 영역이 스크롤된다면 그 영역에 지정합니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Right to left', ko: '오른쪽에서 왼쪽으로 쓰는 언어' })}>
        <div className="guide">
          <p><L en={<>For an app in Arabic or Hebrew, set <Code>{'<html dir="rtl">'}</Code>. The components take their direction from the page, overlays included: layouts, the arrow keys and the edge a drawer comes from follow it. The <Code>locale</Code> of the theme does not set the direction.</>}
            ko={<>아랍어나 히브리어 앱에는 <Code>{'<html dir="rtl">'}</Code>을 지정합니다. 오버레이를 포함한 모든 컴포넌트가 페이지의 방향을 따르며, 배치와 좌우 방향키, 드로어가 나오는 가장자리도 여기에 맞춰집니다. 테마의 <Code>locale</Code>은 방향을 바꾸지 않습니다.</>} /></p>
          <p><L en={<>For one part of a page in the other direction, give <Code>dir</Code> to a <Code>ThemeProvider</Code> around it: everything opened from there follows. With <Code>dir</Code> on an ordinary element, what opens beside a control in it follows (menus, popovers, hover cards, the lists of a Select or a Combobox), but dialogs, sheets, drawers and tooltips do not: they are drawn in <Code>{'<body>'}</Code> and take the direction of the provider or the page.</>}
            ko={<>페이지의 일부만 방향이 다르면 그 부분을 감싼 <Code>ThemeProvider</Code>에 <Code>dir</Code>을 지정합니다. 거기서 여는 것은 모두 그 방향을 따릅니다. 일반 요소에 <Code>dir</Code>을 지정하면 그 안의 컨트롤 옆에 열리는 것(메뉴, 팝오버, 호버 카드, <Code>Select</Code>와 <Code>Combobox</Code>의 목록)만 따릅니다. 대화상자, 시트, 드로어, 툴팁은 <Code>{'<body>'}</Code>에 그려지므로 프로바이더나 페이지의 방향을 따릅니다.</>} /></p>
          <Snippet lang="tsx">{`<ThemeProvider dir="rtl">
  <Select label="المدينة" options={cities} />   {/* its list opens right to left too */}
</ThemeProvider>`}</Snippet>
          <p><L en={<><Code>dir="auto"</Code> on a provider reaches no further than <Code>dir</Code> on an ordinary element, since the browser works the direction out from the text: dialogs, sheets, drawers and tooltips take the page's. Where they must follow, work the direction out yourself and pass <Code>rtl</Code> or <Code>ltr</Code>.</>}
            ko={<>프로바이더에 준 <Code>dir="auto"</Code>는 브라우저가 텍스트를 보고 방향을 정하는 값이라 일반 요소에 준 <Code>dir</Code>과 같은 범위에만 적용됩니다. 대화상자, 시트, 드로어, 툴팁은 페이지의 방향을 따릅니다. 이것까지 맞춰야 하면 앱에서 방향을 판단해 <Code>rtl</Code>이나 <Code>ltr</Code>로 넘기세요.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Not verified yet', ko: '아직 확인하지 않은 것' })}>
        <div className="guide">
          <Banner tone="info" title={t({ en: 'Checked in desktop browser engines only', ko: '데스크톱 브라우저 엔진에서만 확인했습니다' })}>
            {t({ en: 'The automated checks (axe, keyboard and focus on every control) run in Chromium, WebKit and Firefox, and emulated touch in Chromium. The components have not yet been tried on real iOS and Android devices or with VoiceOver, TalkBack or NVDA. Reports are welcome as GitHub issues.', ko: '자동 검사(axe, 모든 컨트롤의 키보드·포커스)는 Chromium·WebKit·Firefox에서, 터치 에뮬레이션은 Chromium에서 실행합니다. 실제 iOS·Android 기기와 VoiceOver·TalkBack·NVDA에서는 아직 써 보지 않았습니다. 발견한 문제는 GitHub 이슈로 알려 주세요.' })}
          </Banner>
        </div>
      </Section>
    </Page>
  );
}

/* L8 (#395): the value each field takes and gives, and what it adds to a form's data, in one table:
   [field, value option, what onChange gets, empty value, form data] */
const FIELD_VALUES: [string, string, string, string, { en: string; ko: string }][] = [
  ['TextField', 'value: string', 'the change event', "''", { en: 'the text', ko: '입력한 텍스트' }],
  ['SearchField', 'value: string', 'the change event', "''", { en: 'the text', ko: '입력한 텍스트' }],
  ['NumberField', 'value: number | null', 'number | null', 'null', { en: 'the number without formatting ("1234.5"); empty when null', ko: '서식 없는 숫자("1234.5"), null이면 빈 값' }],
  ['Select', 'value: T | null', 'T', 'null', { en: "the option's value; empty when none", ko: '선택지의 value, 없으면 빈 값' }],
  ['Combobox', 'value: T | null', 'T | null', 'null', { en: "the option's value; empty when none", ko: '선택지의 value, 없으면 빈 값' }],
  ['Combobox multiple', 'value: T[]', 'T[]', '[]', { en: 'one entry per value, under the same name; none when empty', ko: '값마다 같은 name으로 하나씩, 비어 있으면 항목 없음' }],
  ['ChipGroup', 'value: T | null', 'T', 'null', { en: "the chosen chip's value; no entry when none", ko: '고른 칩의 value, 없으면 항목 없음' }],
  ['RadioGroup', 'value: string', 'string', '', { en: "the chosen radio's value (a native radio); no entry when none", ko: '고른 라디오의 value(네이티브 라디오), 없으면 항목 없음' }],
  ['Checkbox', 'checked: boolean', 'boolean', 'false', { en: 'its value ("on" by default) while checked; no entry otherwise', ko: '체크했을 때 value(기본 "on"), 아니면 항목 없음' }],
  ['DatePicker', 'value: Date | null', 'Date', 'null', { en: 'yyyy-mm-dd, the local day ("2026-12-10")', ko: 'yyyy-mm-dd, 로컬 날짜("2026-12-10")' }],
  ['DateRangePicker', 'value: { start: Date; end: Date } | null', '{ start: Date; end: Date }', 'null', { en: 'yyyy-mm-dd/yyyy-mm-dd, an ISO 8601 interval', ko: 'yyyy-mm-dd/yyyy-mm-dd, ISO 8601 기간' }],
  ['TimePicker', 'value: string | null', 'string ("HH:mm")', 'null', { en: 'HH:mm, 24-hour ("09:30")', ko: 'HH:mm, 24시간제("09:30")' }],
  ['DateTimePicker', 'value: string | null', 'string ("YYYY-MM-DDTHH:mm")', 'null', { en: 'YYYY-MM-DDTHH:mm, the time on the clock, with no time zone ("2026-12-10T09:30")', ko: 'YYYY-MM-DDTHH:mm, 시간대 없는 현지 시각("2026-12-10T09:30")' }],
  ['Switch', 'checked: boolean', 'boolean', 'false', { en: 'its value ("on" by default) while on; no entry otherwise', ko: '켜져 있을 때 value(기본 "on"), 아니면 항목 없음' }],
  ['Slider, Stepper', 'value: number', 'number', '', { en: 'the number shown, without formatting ("40")', ko: '화면에 보이는 숫자에서 서식을 뺀 값("40")' }],
  ['SegmentedControl', 'value: T', 'T', '', { en: "the chosen option's value; no entry while that option is disabled or no option has the value", ko: '고른 선택지의 value, 그 선택지가 비활성 상태이거나 값에 맞는 선택지가 없으면 항목 없음' }],
  ['ChoiceList', 'value: T', 'T', 'undefined', { en: 'nothing: add a hidden input of your own if the form needs it', ko: '없음. 필요하면 앱이 hidden input을 직접 둡니다' }],
  ['ChoiceList multiple', 'value: T[]', 'T[]', '[]', { en: 'nothing: add a hidden input of your own if the form needs it', ko: '없음. 필요하면 앱이 hidden input을 직접 둡니다' }],
  ['WeekdayPicker', 'value: number[]', 'number[]', '[]', { en: 'nothing: add a hidden input of your own if the form needs it', ko: '없음. 필요하면 앱이 hidden input을 직접 둡니다' }],
];

export function Forms() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Forms', ko: '폼' })}
      intro={<L en="The fields work in a plain form element: given a name, each adds its value to the form's data. Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker and DateTimePicker also support required, form and the form's reset; Switch, Slider, Stepper and SegmentedControl support form and the reset."
        ko="필드는 일반 form 요소 안에서 동작합니다. name을 지정하면 각 필드가 폼 데이터에 값을 넣습니다. Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker, DateTimePicker는 required와 form 옵션, 폼 초기화도 지원하고, Switch, Slider, Stepper, SegmentedControl은 form 옵션과 초기화를 지원합니다." />}>
      <Section title={t({ en: 'Values', ko: '값' })}>
        <div className="guide">
          <p><L en={<>A field's <Code>value</Code> and <Code>onChange</Code> use the type that suits the app (a date is a <Code>Date</Code>, a number a <Code>number</Code>); the form data is text, in a fixed format that does not follow the locale. A date is the local day: a <Code>Date</Code> the app passes is read in the device's time zone, so keep the <Code>yyyy-mm-dd</Code> text when the day must stay the same across time zones.</>}
            ko={<>필드의 <Code>value</Code>와 <Code>onChange</Code>는 앱에서 다루기 좋은 타입을 씁니다(날짜는 <Code>Date</Code>, 숫자는 <Code>number</Code>). 폼 데이터는 텍스트이고, locale과 상관없는 고정된 형식입니다. 날짜는 로컬 날짜입니다. 앱이 넘긴 <Code>Date</Code>는 기기의 시간대로 읽으므로, 시간대가 바뀌어도 같은 날이어야 하면 <Code>yyyy-mm-dd</Code> 텍스트를 보관하세요.</>} /></p>
          <div className="api__scroll" tabIndex={0} role="region" aria-label={t({ en: 'Field values', ko: '필드 값' })}>
            <table className="api__table guide__wrap">
              <thead><tr>
                <th scope="col">{t({ en: 'Field', ko: '필드' })}</th><th scope="col">{t({ en: 'Value option', ko: '값 옵션' })}</th>
                <th scope="col">{t({ en: 'onChange gets', ko: 'onChange가 받는 값' })}</th>
                <th scope="col">{t({ en: 'Empty', ko: '빈 값' })}</th><th scope="col">{t({ en: 'In the form data', ko: '폼 데이터' })}</th>
              </tr></thead>
              <tbody>{FIELD_VALUES.map(([name, type, change, empty, sent]) => (
                <tr key={name}><th scope="row"><code>{name}</code></th><td><code className="api__type">{type}</code></td>
                  <td>{change === 'the change event' ? t({ en: 'the change event', ko: 'change 이벤트' }) : <code className="api__type">{change}</code>}</td><td>{empty ? <code>{empty}</code> : '–'}</td><td>{t(sent)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p><L en={<>A choice's value (<Code>T</Code> in the table) is a string, as form data is. A number, such as a database ID, goes in as <Code>value: String(id)</Code>. In <Code>onChange</Code>, turn a chosen value back with <Code>Number(value)</Code>, or several with <Code>values.map(Number)</Code>. Leave the <Code>null</Code> a cleared Combobox gives as it is: <Code>Number(null)</Code> is 0.</>}
            ko={<>선택지의 값(표의 <Code>T</Code>)은 폼 데이터처럼 문자열입니다. 데이터베이스 ID 같은 숫자는 <Code>value: String(id)</Code>로 넣으세요. <Code>onChange</Code>에서 숫자로 되돌릴 때 값 하나에는 <Code>Number(value)</Code>를, 여러 값에는 <Code>values.map(Number)</Code>를 쓰세요. Combobox를 비우면 <Code>null</Code>이 오는데, <Code>Number(null)</Code>은 0이므로 <Code>null</Code>은 바꾸지 말고 그대로 두세요.</>} /></p>
          <Banner tone="info" title={t({ en: 'Only TextField and SearchField pass the change event', ko: 'change 이벤트를 넘기는 것은 TextField와 SearchField뿐입니다' })}>
            <L en={<>Their <Code>onChange</Code> is the input's own: read <Code>event.target.value</Code>. Every other field calls <Code>onChange</Code> with the value itself, so a handler written for one kind does not fit the other. The clear button (in a SearchField, or a TextField with <Code>clearable</Code>) edits the field too: it calls <Code>onChange</Code> with the field empty, then <Code>onClear</Code>. Update the value in <Code>onChange</Code>, and keep <Code>onClear</Code> for what belongs to the button alone.</>}
              ko={<>두 필드의 <Code>onChange</Code>는 input의 것이므로 <Code>event.target.value</Code>를 읽습니다. 나머지 필드는 모두 <Code>onChange</Code>에 값을 바로 넘깁니다. 그래서 한쪽에 맞춰 쓴 핸들러를 다른 쪽에 그대로 쓸 수 없습니다. 지우기 버튼(SearchField나 <Code>clearable</Code>을 지정한 TextField)을 눌러도 일반 입력처럼 필드가 빈 상태로 <Code>onChange</Code>를 호출하고, 이어서 <Code>onClear</Code>를 호출합니다. 값은 <Code>onChange</Code>에서 바꾸고, <Code>onClear</Code>는 버튼을 눌렀을 때만 할 일에 쓰세요.</>} />
          </Banner>
          <p><L en={<>A field adds its value only with a <Code>name</Code>, and not while it is disabled; RadioGroup makes up a name when it has none, so pass one for a key you can rely on. <Code>onChange</Code> of Select, DatePicker, DateRangePicker, TimePicker, DateTimePicker and ChipGroup is called with a value, never with the empty one: the app empties those fields, and the form's reset puts back their default, which is empty unless set. The four pickers can also have a Clear button (<Code>clearable</Code>), which calls <Code>onClear</Code>; with a controlled <Code>value</Code>, set it to <Code>null</Code> there.</>}
            ko={<>필드는 <Code>name</Code>이 있고 비활성 상태가 아닐 때만 폼 데이터에 값을 넣습니다. RadioGroup은 name이 없으면 직접 만들어 쓰므로, 정해진 키가 필요하면 name을 지정하세요. Select, DatePicker, DateRangePicker, TimePicker, DateTimePicker, ChipGroup의 <Code>onChange</Code>는 빈 값으로 호출되지 않습니다. 이 필드들은 앱에서 직접 비웁니다. 폼을 초기화하면 기본값으로 돌아가며, 기본값을 정하지 않았으면 비워집니다. 날짜와 시간 선택기 네 가지에는 지우기 버튼도 넣을 수 있습니다(<Code>clearable</Code>). 이 버튼을 누르면 <Code>onClear</Code>가 호출되므로, <Code>value</Code>를 앱이 제어한다면 <Code>onClear</Code>에서 <Code>null</Code>로 바꾸세요.</>} /></p>
          <p><L en={<>A <Code>Switch</Code> that is off adds nothing, as an unchecked checkbox does (the hidden input that carries its value is on the page only while it is on), and the same goes for one that is disabled or not on the page. A server that needs to know it is off must treat a missing key as off, or the app must send a value. The form's own <Code>onChange</Code> hears only native inputs, so listen on the field itself. Do not name a field <Code>reset</Code> or <Code>submit</Code>: it takes the place of the form's own <Code>form.reset()</Code> or <Code>form.submit()</Code>, and React's form actions call the first.</>}
            ko={<><Code>Switch</Code>는 꺼져 있으면 체크하지 않은 체크박스처럼 아무것도 넣지 않습니다(값을 담는 hidden input은 켜져 있을 때만 페이지에 있습니다). 비활성 상태이거나 페이지에 없는 스위치도 마찬가지입니다. 서버가 꺼짐 상태를 알아야 한다면, 키가 없는 경우를 꺼짐으로 처리하거나 앱에서 값을 직접 보내세요. 폼의 <Code>onChange</Code>에는 네이티브 input의 변경만 전달되므로, 변경은 필드의 <Code>onChange</Code>에서 받으세요. 필드 이름으로 <Code>reset</Code>과 <Code>submit</Code>은 쓰지 마세요. 폼에 원래 있는 <Code>form.reset()</Code>, <Code>form.submit()</Code>을 가리게 되고, React의 폼 액션은 그중 <Code>form.reset()</Code>을 호출합니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Required, form and reset', ko: 'required, form, 초기화' })}>
        <div className="guide">
          <p><L en={<><Code>required</Code> stops submission while the field is empty. For radios, put it on a <Code>Radio</Code>: one is enough for its group, and <Code>RadioGroup</Code> has no such option. TextField, Checkbox and Radio leave the message to the browser. NumberField puts its own words in the browser's bubble, and Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker and DateTimePicker show theirs under the field; <Code>requiredMessage</Code> changes them. A Switch, a Slider, a Stepper and a SegmentedControl have no <Code>required</Code>: use a Checkbox for something the user must agree to. <Code>form</Code> ties a field outside the form element to that form by id; for a RadioGroup, set <Code>form</Code> on each Radio. A reset the app does not cancel puts each field back to its default (<Code>defaultValue</Code>, or <Code>defaultChecked</Code> for a Checkbox or a Switch), even without a <Code>name</Code>, and without calling <Code>onChange</Code>; a controlled field shows the app's value again, and the app resets its own state. ChoiceList and WeekdayPicker take no part in a reset. Fields that are not native inputs change just after the form's <Code>reset</Code> event, so the form data read in <Code>onReset</Code> still has their old values: read it in a <Code>setTimeout</Code>.</>}
            ko={<><Code>required</Code>는 필드가 비어 있는 동안 제출을 막습니다. 라디오에서는 <Code>Radio</Code>에 지정합니다. 그룹에서 하나에만 지정해도 되며, <Code>RadioGroup</Code>에는 이 옵션이 없습니다. TextField, Checkbox, Radio는 안내 문구를 브라우저에 맡깁니다. NumberField는 자체 문구를 브라우저의 말풍선에 보여 주고, Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker, DateTimePicker는 필드 아래에 보여 줍니다. 이 문구들은 <Code>requiredMessage</Code>로 바꿀 수 있습니다. Switch, Slider, Stepper, SegmentedControl에는 <Code>required</Code>가 없습니다. 꼭 동의를 받아야 하는 항목에는 Checkbox를 쓰세요. <Code>form</Code>은 form 요소 밖에 있는 필드를 id로 그 폼에 연결합니다. RadioGroup은 각 Radio에 <Code>form</Code>을 지정합니다. 앱이 폼 초기화를 취소하지 않으면, 각 필드는 <Code>onChange</Code> 호출 없이 기본값(<Code>defaultValue</Code>, Checkbox와 Switch는 <Code>defaultChecked</Code>)으로 돌아갑니다. <Code>name</Code>이 없어도 마찬가지입니다. 제어 컴포넌트로 쓰는 필드는 앱이 가진 값을 다시 보여 주고, 상태는 앱이 되돌립니다. ChoiceList와 WeekdayPicker는 초기화되지 않습니다. 네이티브 input이 아닌 필드는 폼의 <Code>reset</Code> 이벤트 직후에 바뀌므로, <Code>onReset</Code>에서 읽은 폼 데이터에는 이전 값이 남아 있습니다. 초기화된 값은 <Code>setTimeout</Code>에서 읽으세요.</>} /></p>
          <p><L en={<>A working example is on <a href={site('gallery', '#/form')}>the gallery's Form page</a>.</>}
            ko={<>동작하는 예제는 <a href={site('gallery', '#/form')}>갤러리의 폼 페이지</a>에서 볼 수 있습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Messages in one language', ko: '안내 문구를 한 언어로' })}>
        <div className="guide">
          <p><L en={<>A native input's message is the browser's, in the browser's language: in an English browser, a Korean form shows an English bubble for an empty TextField and a Korean line under an empty Select. For one language in the whole form, put <Code>noValidate</Code> on it. The app then does what the browser did: it checks the values, stops the submission, shows each message in the field's <Code>error</Code>, and moves the focus to the first invalid control. Keep <Code>required</Code> on the fields: it no longer stops the submission, but screen readers still announce it.</>}
            ko={<>네이티브 input의 안내 문구는 브라우저가 브라우저의 언어로 보여 줍니다. 그래서 영어 브라우저에서 한국어 폼을 쓰면, 비어 있는 TextField에는 영어 말풍선이, 비어 있는 Select 아래에는 한국어 문구가 나옵니다. 폼 전체를 한 언어로 맞추려면 폼에 <Code>noValidate</Code>를 지정하세요. 그러면 브라우저가 하던 일을 앱이 합니다. 값을 검사해 제출을 막고, 각 필드의 <Code>error</Code>에 문구를 보여 주고, 오류가 있는 첫 번째 컨트롤로 포커스를 옮깁니다. <Code>required</Code>는 그대로 두세요. 제출을 막지는 않지만 스크린 리더가 필수 항목이라고 알려 줍니다.</>} /></p>
          <Snippet lang="tsx">{`import { useRef, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import { Button, Checkbox, NumberField, Select, TextField } from '@satin-glass/react';

const SIZES = [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }];

export function OrderForm() {
  const [errors, setErrors] = useState<{ email?: string; size?: string; count?: string; terms?: string }>({});
  const email = useRef<HTMLInputElement>(null), count = useRef<HTMLInputElement>(null);
  const check = (e: FormEvent<HTMLFormElement>) => {
    const form = e.currentTarget, data = new FormData(form);
    const found = {
      // the browser still checks the field, and says nothing
      email: email.current?.validity.valid ? undefined : 'Enter an email address',
      size: data.get('size') ? undefined : 'Choose a size',
      // empty, or text that is not a number; for such text the form data has the last number
      count: count.current?.validity.customError ? 'Enter a quantity, such as 2' : undefined,
      terms: data.has('terms') ? undefined : 'Accept the terms to order',
    };
    // on the page before the focus moves, so that a screen reader reads the message with the field
    flushSync(() => setErrors(found));
    if (!Object.values(found).some(Boolean)) return;
    e.preventDefault();
    form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  };
  return (
    <form action="/orders" method="post" noValidate onSubmit={check}>
      <TextField ref={email} label="Email" name="email" type="email" required error={errors.email} />
      <Select label="Size" name="size" required options={SIZES} error={errors.size} />
      <NumberField ref={count} label="Quantity" name="count" required min={1} error={errors.count} />
      <Checkbox label="I accept the terms" name="terms" required error={errors.terms} />
      <Button type="submit" variant="filled">Order</Button>
    </form>
  );
}`}</Snippet>
          <p><L en={<>With <Code>noValidate</Code>, only your own check stops the form, and no <Code>requiredMessage</Code> is shown. A NumberField whose text was not taken (not a number, out of its range, or a whole number too long to hold exactly) still says so under the field, but the form sends the last number it had. The form data cannot tell you that: read <Code>validity.customError</Code> of the input its <Code>ref</Code> gives, as above. By the time <Code>onSubmit</Code> runs, the field has read what was typed. For such text it also announces the error to screen readers, in the theme's words, so write your messages in the theme's language.</>}
            ko={<><Code>noValidate</Code>를 지정하면 앱의 검사만 제출을 막고, <Code>requiredMessage</Code>는 나오지 않습니다. NumberField에 숫자가 아닌 텍스트, 범위를 벗어난 숫자, 또는 정확히 표현할 수 없을 만큼 긴 정수가 있으면 여전히 필드 아래에 오류 문구가 나오지만, 폼은 마지막으로 갖고 있던 숫자를 보냅니다. 폼 데이터만으로는 이를 알 수 없으므로, 위 예제처럼 <Code>ref</Code>로 받은 input의 <Code>validity.customError</Code>를 확인하세요. <Code>onSubmit</Code>이 실행될 때는 필드가 입력된 텍스트를 이미 읽은 뒤입니다. 이 오류는 스크린 리더에도 테마의 문구로 알리므로, 앱의 문구도 테마와 같은 언어로 쓰세요.</>} /></p>
          <p><L en={<>Some fields need the message beside them, with its id in their <Code>aria-describedby</Code>. Switch, Slider, Stepper, SegmentedControl, RadioGroup and ChipGroup have no <Code>error</Code>. A <Code>Select</Code> with <Code>variant="filter"</Code> takes one and is marked, but has no room for its text. For a RadioGroup or a ChipGroup, move the focus to its first enabled radio or chip.</>}
            ko={<>문구를 옆에 쓰고 그 id를 <Code>aria-describedby</Code>에 넘겨야 하는 필드도 있습니다. Switch, Slider, Stepper, SegmentedControl, RadioGroup, ChipGroup에는 <Code>error</Code>가 없습니다. <Code>variant="filter"</Code>인 <Code>Select</Code>는 <Code>error</Code>를 받아 오류를 표시하지만, 문구를 보여 줄 자리가 없습니다. RadioGroup과 ChipGroup에서는 비활성 상태가 아닌 첫 번째 라디오나 칩으로 포커스를 옮기세요.</>} /></p>
          <p><L en={<>Without <Code>noValidate</Code>, the browser's words remain wherever the browser does the checking: <Code>required</Code> on a TextField, a Checkbox or a Radio, and constraints such as <Code>type="email"</Code>, <Code>pattern</Code> and <Code>minLength</Code>. A NumberField's bubble has the theme's words, or its <Code>requiredMessage</Code> when it is empty, and Select, Combobox, ChipGroup and the pickers write theirs under the field.</>}
            ko={<><Code>noValidate</Code>를 지정하지 않으면 브라우저가 검사하는 곳에는 브라우저의 문구가 그대로 나옵니다. TextField, Checkbox, Radio의 <Code>required</Code>와 <Code>type="email"</Code>, <Code>pattern</Code>, <Code>minLength</Code> 같은 제약 조건이 그렇습니다. NumberField의 말풍선에는 테마의 문구가 나오고, 비어 있을 때 <Code>requiredMessage</Code>가 있으면 그 문구가 나옵니다. Select, Combobox, ChipGroup과 선택기는 필드 아래에 문구를 보여 줍니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Options that arrive later', ko: '나중에 불러오는 선택지' })}>
        <div className="guide">
          <p><L en={<>An edit screen often has the saved value before the list of choices. <Code>Combobox</Code> submits its value even before its option arrives. <Code>Select</Code> keeps a value that is not among its <Code>options</Code>, and shows it once it is, but until then it submits an empty string, which an app may save over the old value. <Code>SegmentedControl</Code> keeps such a value too and adds no entry for it, although it shows its first option as selected. While the value is not listed, whether the options are on their way or only some are there, take the field's <Code>name</Code> away and send the value yourself:</>}
            ko={<>수정 화면에서는 선택지 목록보다 저장된 값이 먼저 있을 때가 많습니다. <Code>Combobox</Code>는 선택지가 오기 전에도 값을 제출합니다. <Code>Select</Code>는 <Code>options</Code>에 없는 값도 갖고 있다가 그 선택지가 오면 보여 주지만, 그 전에는 빈 문자열을 제출합니다. 앱에 따라서는 이 빈 문자열이 저장된 값을 덮어쓸 수 있습니다. <Code>SegmentedControl</Code>도 그런 값을 갖고 있고, 첫 번째 선택지를 고른 것처럼 보여 주지만 폼 데이터에는 아무것도 넣지 않습니다. 선택지를 불러오는 중이거나 일부만 불러와서 값이 목록에 없는 동안에는, 필드에 <Code>name</Code>을 지정하지 말고 값을 직접 보내세요.</>} /></p>
          <Snippet lang="tsx">{`function PlanField({ plans, saved }: { plans: Plan[]; saved: string }) {
  const [plan, setPlan] = useState(saved);
  const listed = plans.some((p) => p.value === plan);
  return (
    <>
      <Select label="Plan" name={listed ? 'plan' : undefined} options={plans} value={plan} onChange={setPlan} />
      {!listed && <input type="hidden" name="plan" value={plan} />}
    </>
  );
}`}</Snippet>
          <p><L en="A form library that submits its own state, as below, keeps the saved value without this." ko="아래처럼 자체 상태를 제출하는 폼 라이브러리에서는 이렇게 하지 않아도 저장된 값이 유지됩니다." /></p>
        </div>
      </Section>

      <Section title={t({ en: 'With a form library', ko: '폼 라이브러리와 함께 쓰기' })}>
        <div className="guide">
          <p><L en={<>With React Hook Form, <Code>register</Code> suits <Code>TextField</Code> and <Code>SearchField</Code>, which pass the change event. The other fields pass a value: wrap them in <Code>Controller</Code> and spread its <Code>field</Code>, except that <Code>Checkbox</Code> and <Code>Switch</Code> take the value as <Code>checked</Code> (their <Code>value</Code> is the text a form submits, not their state), and the groups below need their <Code>ref</Code> changed. Pass the error message to <Code>error</Code>. A <Code>Switch</Code>, a <Code>Slider</Code>, a <Code>Stepper</Code>, a <Code>SegmentedControl</Code> and the groups below have no <Code>error</Code>: write the message beside them and point to it with <Code>aria-describedby</Code>.</>}
            ko={<>React Hook Form에서 <Code>register</Code>는 change 이벤트를 넘기는 <Code>TextField</Code>와 <Code>SearchField</Code>에 맞습니다. 나머지 필드는 값을 넘기므로 <Code>Controller</Code>로 감쌉니다. <Code>field</Code>를 그대로 펼쳐 넣되, <Code>Checkbox</Code>와 <Code>Switch</Code>에는 값을 <Code>checked</Code>로 넘기고(<Code>value</Code>는 상태가 아니라 폼이 제출하는 텍스트입니다), 아래에 나오는 그룹에는 <Code>ref</Code>를 바꿔 넘깁니다. 오류 문구는 <Code>error</Code>에 넣습니다. <Code>Switch</Code>, <Code>Slider</Code>, <Code>Stepper</Code>, <Code>SegmentedControl</Code>과 아래에 나오는 그룹에는 <Code>error</Code>가 없으므로, 문구를 옆에 쓰고 <Code>aria-describedby</Code>로 연결하세요.</>} /></p>
          <Snippet lang="tsx">{`import { Controller, useForm } from 'react-hook-form';
import { Button, Checkbox, NumberField, Select, Switch, TextField } from '@satin-glass/react';

type Order = { email: string; size: string | null; count: number | null; gift: boolean; terms: boolean };
const SIZES = [{ value: 's', label: 'Small' }, { value: 'l', label: 'Large' }];

export function OrderForm({ onOrder }: { onOrder: (order: Order) => void }) {
  const { register, control, handleSubmit, formState: { errors } } = useForm<Order>({
    defaultValues: { email: '', size: null, count: null, gift: false, terms: false },
  });
  return (
    <form onSubmit={handleSubmit(onOrder)}>
      <TextField label="Email" error={errors.email?.message}
        {...register('email', { required: 'Enter an email address' })} />
      <Controller name="size" control={control} rules={{ required: 'Choose a size' }}
        render={({ field, fieldState }) => (
          <Select label="Size" options={SIZES} error={fieldState.error?.message} {...field} />
        )} />
      <Controller name="count" control={control} rules={{ required: 'Enter a quantity' }}
        render={({ field, fieldState }) => (
          <NumberField label="Quantity" min={1} error={fieldState.error?.message} {...field} />
        )} />
      <Controller name="gift" control={control}
        render={({ field: { value, ...field } }) => (
          <Switch label="It is a gift" description="Leaves the price off the packing slip" checked={value} {...field} />
        )} />
      <Controller name="terms" control={control} rules={{ required: 'Accept the terms to order' }}
        render={({ field: { value, ...field }, fieldState }) => (
          <Checkbox label="I accept the terms" checked={value} error={fieldState.error?.message} {...field} />
        )} />
      <Button type="submit" variant="filled">Order</Button>
    </form>
  );
}`}</Snippet>
          <p><L en={<><Code>register</Code> leaves the text to the input, and React Hook Form's <Code>setValue</Code> and <Code>reset</Code> write into it without an event. The text updates, but the clear button may not appear or go to match. When your code also sets or resets a field with a clear button, use <Code>Controller</Code>.</>}
            ko={<><Code>register</Code>를 쓰면 텍스트는 input이 갖고 있고, React Hook Form의 <Code>setValue</Code>와 <Code>reset</Code>은 이벤트 없이 input의 값을 직접 바꿉니다. 이때 텍스트는 바뀌어도 지우기 버튼은 그에 맞춰 나타나거나 사라지지 않을 수 있습니다. 지우기 버튼이 있는 필드의 값을 코드에서도 바꾸거나 초기화한다면 <Code>Controller</Code>를 쓰세요.</>} /></p>
          <p><L en={<>The Clear button of DatePicker, DateRangePicker, TimePicker and DateTimePicker calls only <Code>onClear</Code>, so pass the empty value on from there:</>}
            ko={<>DatePicker, DateRangePicker, TimePicker, DateTimePicker의 지우기 버튼은 <Code>onClear</Code>만 호출하므로, 거기서 빈 값을 넘겨 주세요.</>} /></p>
          <Snippet lang="tsx">{`<Controller name="day" control={control}
  render={({ field }) => (
    <DatePicker label="Day" clearable onClear={() => field.onChange(null)} {...field} />
  )} />`}</Snippet>
          <p><L en={<>Other form libraries fit the same way: a function that takes a value goes straight into <Code>onChange</Code>, such as <Code>field.handleChange</Code> in TanStack Form. In Formik, name the field: <Code>{"onChange={(size) => setFieldValue('size', size)}"}</Code>. Its <Code>handleChange</Code> takes an event, so it suits only <Code>TextField</Code> and <Code>SearchField</Code>.</>}
            ko={<>다른 폼 라이브러리도 같은 방식으로 연결합니다. TanStack Form의 <Code>field.handleChange</Code>처럼 값을 받는 함수는 <Code>onChange</Code>에 바로 넘깁니다. Formik에서는 필드 이름을 함께 넘깁니다(<Code>{"onChange={(size) => setFieldValue('size', size)}"}</Code>). Formik의 <Code>handleChange</Code>는 이벤트를 받으므로 <Code>TextField</Code>와 <Code>SearchField</Code>에만 맞습니다.</>} /></p>
          <p><L en={<>When a submit fails, the form library focuses the first invalid field through its <Code>ref</Code>. That works where the <Code>ref</Code> lands on what takes the focus:</>}
            ko={<>제출이 막히면 폼 라이브러리는 <Code>ref</Code>로 첫 번째 잘못된 필드에 포커스를 줍니다. <Code>ref</Code>가 포커스를 받는 요소를 가리킬 때만 동작합니다.</>} /></p>
          <div className="api__scroll" tabIndex={0} role="region" aria-label={t({ en: 'Where each ref lands', ko: 'ref가 가리키는 요소' })}>
            <table className="api__table guide__wrap">
              <thead><tr>
                <th scope="col">{t({ en: 'The ref is', ko: 'ref가 가리키는 것' })}</th><th scope="col">{t({ en: 'Fields', ko: '필드' })}</th><th scope="col">{t({ en: 'Focused by the form library', ko: '폼 라이브러리의 포커스' })}</th>
              </tr></thead>
              <tbody>
                <tr><th scope="row">{t({ en: 'the <input> or <textarea>', ko: '<input>이나 <textarea>' })}</th><td>TextField, SearchField, NumberField, Combobox, Checkbox</td><td>{t({ en: 'yes', ko: '됨' })}</td></tr>
                <tr><th scope="row">{t({ en: 'the button', ko: '버튼' })}</th><td>Select, DatePicker, DateRangePicker, TimePicker, DateTimePicker, Switch</td><td>{t({ en: 'yes', ko: '됨' })}</td></tr>
                <tr><th scope="row">{t({ en: 'the slider', ko: '슬라이더' })}</th><td>Slider</td><td>{t({ en: 'yes', ko: '됨' })}</td></tr>
                <tr><th scope="row">{t({ en: 'the group', ko: '그룹' })}</th><td>RadioGroup, ChoiceList, ChipGroup, SegmentedControl, Stepper, WeekdayPicker</td><td>{t({ en: 'no: a group does not take the focus', ko: '안 됨: 그룹은 포커스를 받지 않음' })}</td></tr>
              </tbody>
            </table>
          </div>
          <p><L en={<>For a <Code>RadioGroup</Code>, give the <Code>ref</Code> to its first <Code>Radio</Code>. For a <Code>ChoiceList</Code> or a <Code>ChipGroup</Code>, pass the form library an object that focuses the option Tab would reach:</>}
            ko={<><Code>RadioGroup</Code>에서는 첫 번째 <Code>Radio</Code>에 <Code>ref</Code>를 넘깁니다. <Code>ChoiceList</Code>와 <Code>ChipGroup</Code>에서는 Tab으로 이동할 때 멈추는 선택지에 포커스를 주는 객체를 넘깁니다.</>} /></p>
          <Snippet lang="tsx">{`<Controller name="pay" control={control} rules={{ required: true }}
  render={({ field: { ref, ...field } }) => (
    <RadioGroup label="Payment" {...field}>
      <Radio ref={ref} value="card" label="Card" />
      <Radio value="bank" label="Bank transfer" />
    </RadioGroup>
  )} />
<Controller name="plan" control={control} rules={{ required: true }}
  render={({ field: { ref, ...field } }) => (
    <ChoiceList aria-label="Plan" options={PLANS} {...field}
      ref={(el) => ref(el && {
        focus: () => el.querySelector<HTMLElement>('[tabindex="0"]')?.focus(),
      })} />
  )} />`}</Snippet>
          <p><L en={<><Code>NumberField</Code> calls <Code>onChange</Code> when a new, valid number is committed (on leaving the field, Enter, a step or a submit), not at each keystroke, so a rule checked while typing sees the last committed number. A number outside <Code>min</Code> and <Code>max</Code> is not committed: the field marks it, and <Code>outOfRange="clamp"</Code> commits the limit instead. The library sees only the last committed number, so with <Code>noValidate</Code> check the input's <Code>validity.customError</Code> as well. Setting the same number again does not clear what was typed; give the field a new <Code>key</Code> for that, or reset the form. Submit through the form, with a submit button or <Code>form.requestSubmit()</Code>: calling the library's submit function by itself skips a number still being typed.</>}
            ko={<><Code>NumberField</Code>는 글자를 입력할 때마다가 아니라 올바른 새 숫자가 확정될 때(필드를 벗어나거나, Enter를 누르거나, 값을 한 단계 바꾸거나, 폼을 제출할 때) <Code>onChange</Code>를 호출합니다. 입력 중에 실행되는 검증 규칙에는 마지막으로 확정된 숫자가 전달됩니다. <Code>min</Code>과 <Code>max</Code> 범위를 벗어난 숫자는 확정되지 않고 필드에 오류로 표시됩니다. <Code>outOfRange="clamp"</Code>를 지정하면 최솟값이나 최댓값에 맞춘 값이 확정됩니다. 라이브러리에는 마지막으로 확정된 숫자만 전달되므로, <Code>noValidate</Code>를 쓴다면 input의 <Code>validity.customError</Code>도 확인하세요. 같은 숫자를 다시 지정해도 입력한 텍스트는 지워지지 않습니다. 지우려면 필드에 새 <Code>key</Code>를 주거나 폼을 초기화하세요. 제출 버튼이나 <Code>form.requestSubmit()</Code>으로 폼을 통해 제출하세요. 라이브러리의 제출 함수만 직접 호출하면 아직 입력 중인 숫자는 반영되지 않습니다.</>} /></p>
        </div>
      </Section>
    </Page>
  );
}

/** Where the app is more than a page the browser draws by itself: a server, a locked page's fixed parts, a shadow root */
export function Integration() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Integration', ko: '연동' })}
      intro={<L en="What to set up when an app renders on a server or with Next.js, fixes its own bars to the window, opens another library's panels over a dialog, or puts components inside a shadow root."
        ko="서버에서 렌더링하거나, Next.js를 쓰거나, 창에 고정한 요소가 있거나, 대화상자 위에 다른 라이브러리의 패널을 띄우거나, shadow root 안에서 컴포넌트를 쓸 때 앱에서 해야 할 일입니다." />}>
      <Section title={t({ en: 'Server rendering', ko: '서버 렌더링' })}>
        <div className="guide">
          <p><L en={<>The components can be rendered on a server with <Code>renderToString</Code>. The tests render a page of components from each category this way, check that the HTML is the same every time, and hydrate it in jsdom without a mismatch. If a page has several roots, such as islands, give each its own <Code>identifierPrefix</Code> and pass the same one to <Code>renderToString</Code> and <Code>hydrateRoot</Code>. The ids come from React's <Code>useId</Code>, so two roots with the same prefix would produce the same ids.</>}
            ko={<>컴포넌트는 서버에서 <Code>renderToString</Code>으로 렌더링할 수 있습니다. 카테고리마다 대표 컴포넌트를 모은 페이지를 이렇게 렌더링해, 매번 같은 HTML이 나오는지와 jsdom에서 불일치 없이 하이드레이션되는지 테스트합니다. 아일랜드처럼 한 페이지에 루트가 여럿이면 루트마다 다른 <Code>identifierPrefix</Code>를 정하고, <Code>renderToString</Code>과 <Code>hydrateRoot</Code>에 같은 값을 넘기세요. id를 React의 <Code>useId</Code>로 만들기 때문에, 접두사가 같으면 id가 겹칩니다.</>} /></p>
          <Snippet lang="tsx">{`// on the server
renderToString(<App />, { identifierPrefix: 'cart-' });

// in the browser
hydrateRoot(element, <App />, { identifierPrefix: 'cart-' });`}</Snippet>
          <p><L en={<>The server does not know the user's system settings, and it does not need to. A setting left as <Code>'system'</Code> is written that way in the HTML, and the CSS follows the browser from the first paint, even without JavaScript: light or dark, contrast, reduced motion and reduced transparency. If your app lets people choose a mode of their own, the server has to know that choice: save it in a cookie, for example, and pass it as <Code>mode</Code> on both sides.</>}
            ko={<>서버는 사용자의 시스템 설정을 알 수 없지만, 몰라도 됩니다. <Code>'system'</Code>으로 둔 설정은 HTML에 그대로 적히고, CSS가 첫 화면부터 브라우저 설정을 따릅니다. 화면 모드, 대비, 동작 줄이기, 투명도 줄이기 모두 JavaScript 없이도 적용됩니다. 앱에서 화면 모드를 직접 고를 수 있게 했다면 서버도 그 선택을 알아야 합니다. 쿠키 등에 저장해 두고 서버와 브라우저에서 똑같이 <Code>mode</Code>로 넘기세요.</>} /></p>
          <p><L en={<><Code>useTheme()</Code> learns the system's settings only once the page has hydrated. Until then it reports light, standard contrast and nothing reduced for settings left as <Code>'system'</Code>, so a canvas or a chart you draw from it is drawn again when they arrive. Printing can change them too: the page prints in the light theme, and for a theme left as <Code>'system'</Code>, <Code>useTheme()</Code> in Chrome says light while printing (see Printing, below).</>}
            ko={<><Code>useTheme()</Code>은 하이드레이션이 끝나야 시스템 설정을 알 수 있습니다. 그전까지 <Code>'system'</Code>으로 둔 설정은 라이트, 기본 대비, 줄이지 않음으로 돌려줍니다. 그래서 이 값으로 그리는 캔버스나 차트는 실제 설정을 알게 되면 다시 그려집니다. 인쇄할 때도 값이 바뀔 수 있습니다. 페이지는 라이트 테마로 인쇄되고, Chrome에서는 <Code>'system'</Code>으로 둔 테마라면 그동안 <Code>useTheme()</Code>도 라이트를 돌려줍니다(아래 인쇄 참고).</>} /></p>
          <p><L en={<>For reduced transparency, the browser has to report the setting. Chrome and Edge do from version 118; Safari does not yet, and Firefox only behind a preference.</>}
            ko={<>투명도 줄이기는 브라우저가 이 설정을 알려 줄 때만 적용됩니다. Chrome과 Edge는 118부터 지원하고, Safari는 아직 지원하지 않으며, Firefox는 별도 설정을 켜야 합니다.</>} /></p>
          <p><L en={<>Pass the date components a local date, built from its parts on each side. JavaScript reads <Code>new Date('2026-12-01')</Code> as midnight UTC, which can be a different day on the server and in the browser.</>}
            ko={<>날짜 컴포넌트에 넘기는 날짜는 서버와 브라우저에서 각각 연, 월, 일을 나눠 로컬 날짜로 만드세요. JavaScript는 <Code>new Date('2026-12-01')</Code>을 UTC 자정으로 읽기 때문에, 서버와 브라우저에서 서로 다른 날이 될 수 있습니다.</>} /></p>
          <Snippet lang="tsx">{`const [y, m, d] = '2026-12-01'.split('-').map(Number);
const date = new Date(y, m - 1, d, 12);`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'React Server Components', ko: 'React 서버 컴포넌트' })}>
        <div className="guide">
          <p><L en={<>In a framework with server components, such as the Next.js App Router, the library's components are client components. A server component can render them and pass them data, but not functions.</>}
            ko={<>Next.js App Router처럼 서버 컴포넌트를 쓰는 환경에서 이 라이브러리의 컴포넌트는 클라이언트 컴포넌트입니다. 서버 컴포넌트에서 렌더링하고 데이터를 넘길 수 있지만, 함수는 넘길 수 없습니다.</>} /></p>
          <p><L en={<>Plain functions such as <Code>createTheme</Code>, <Code>tableToCSV</Code>, <Code>niceTicks</Code> and <Code>pageWindow</Code> are not limited to the client, so a server component can import them, from the package root or a category path, and call them. It can also make a theme whose <Code>messages</Code> are all strings. Some words are functions, as below. A theme that has one must be made in a client module, the one that renders the <Code>ThemeProvider</Code>.</>}
            ko={<><Code>createTheme</Code>, <Code>tableToCSV</Code>, <Code>niceTicks</Code>, <Code>pageWindow</Code> 같은 일반 함수는 서버 컴포넌트에서도 패키지 루트나 카테고리 경로에서 가져와 호출할 수 있습니다. <Code>messages</Code>가 모두 문자열이면 테마도 서버 컴포넌트에서 만들 수 있습니다. 아래처럼 함수로 된 문구가 있으면 <Code>ThemeProvider</Code>를 렌더링하는 클라이언트 모듈에서 테마를 만드세요.</>} /></p>
          <Snippet lang="tsx">{`'use client';
import { ThemeProvider, createTheme } from '@satin-glass/react';

const theme = createTheme({ locale: 'ja-JP', messages: { date: { days: (n) => \`\${n}日\` } } });

export function Providers({ children }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Links with a router', ko: '라우터와 링크' })}>
        <div className="guide">
          <p><L en={<>Give <Code>ThemeProvider</Code> your router's link once, as <Code>linkComponent</Code>. Links from Button, Card, ListItem, SidebarItem, MenuItem, Breadcrumbs and the others then navigate without a full page load. Next.js's link takes an <Code>href</Code> and goes in as it is. For a router whose link takes <Code>to</Code>, write a small component:</>}
            ko={<><Code>ThemeProvider</Code>의 <Code>linkComponent</Code>에 라우터의 링크를 한 번만 지정하면 Button, Card, ListItem, SidebarItem, MenuItem, Breadcrumbs 등의 링크가 페이지를 새로 불러오지 않고 이동합니다. Next.js의 링크는 <Code>href</Code>를 받으므로 그대로 넘깁니다. 링크가 <Code>to</Code>를 받는 라우터라면 작은 컴포넌트를 만드세요.</>} /></p>
          <Snippet lang="tsx">{`import { forwardRef } from 'react';
import { Link as RouterLink } from 'react-router';   // or '@tanstack/react-router'
import { SidebarItem, ThemeProvider, type LinkComponentAttributes } from '@satin-glass/react';

const AppLink = forwardRef<HTMLAnchorElement, LinkComponentAttributes>(function AppLink({ href, ...rest }, ref) {
  return <RouterLink ref={ref} to={href} {...rest} />;
});

<ThemeProvider linkComponent={AppLink}>
  <SidebarItem href="/inbox">Inbox</SidebarItem>
</ThemeProvider>`}</Snippet>
          <ul>
            <li><L en={<>Define the component outside any other, and pass on everything it is given.</>} ko={<>이 컴포넌트는 다른 컴포넌트 바깥에서 정의하고, 받은 <Code>ref</Code>와 속성은 모두 라우터의 링크에 넘기세요.</>} /></li>
            <li><L en={<>Only an address that starts with a single <Code>/</Code> goes through it. Write it as the router expects, without the base path. Other sites, <Code>#part</Code>, <Code>?q=1</Code>, <Code>./x</Code>, downloads and links that open in another window stay ordinary links.</>}
              ko={<><Code>/</Code> 하나로 시작하는 주소만 이 컴포넌트를 거칩니다. 기본 경로(base path)는 빼고 라우터가 받는 대로 쓰세요. 다른 사이트, <Code>#part</Code>, <Code>?q=1</Code>, <Code>./x</Code>, 다운로드, 다른 창에서 여는 링크는 일반 링크로 렌더링됩니다.</>} /></li>
            <li><L en={<>The library cannot tell a page of the app from a file at a path such as <Code>/files/report.pdf</Code>. Where the app links to such files, have the component return a plain <Code>{'<a>'}</Code> for them. AttachmentCard, SourceList and Citation always use one.</>}
              ko={<>라이브러리는 앱의 페이지와 <Code>/files/report.pdf</Code> 같은 파일의 경로를 구분하지 못합니다. 앱에 이런 파일 링크가 있다면 이 컴포넌트가 해당 경로에는 일반 <Code>{'<a>'}</Code>를 반환하게 하세요. AttachmentCard, SourceList, Citation은 늘 일반 링크를 씁니다.</>} /></li>
            <li><L en={<>For the router's own options (a typed <Code>to</Code>, an active state), Link, Button, IconButton, Card and Tag take its link as <Code>component</Code>, which comes before <Code>linkComponent</Code>.</>}
              ko={<>라우터 링크의 옵션(타입이 있는 <Code>to</Code>, 활성 상태 등)이 필요하면 Link, Button, IconButton, Card, Tag의 <Code>component</Code>에 그 링크를 넘기세요. <Code>component</Code>가 <Code>linkComponent</Code>보다 우선합니다.</>} /></li>
          </ul>
        </div>
      </Section>
      <Section title={t({ en: 'A Next.js app', ko: 'Next.js 앱' })}>
        <div className="guide">
          <p><L en={<>In the App Router, import the stylesheet in the root layout, so that every page has it. The layout stays a server component and puts everything in a client component that holds the theme and the <Code>Toaster</Code>.</>}
            ko={<>App Router에서는 모든 페이지에 적용되도록 루트 레이아웃에서 스타일시트를 불러옵니다. 레이아웃은 서버 컴포넌트로 두고, 테마와 <Code>Toaster</Code>가 든 클라이언트 컴포넌트로 전체를 감쌉니다.</>} /></p>
          <Snippet lang="tsx">{`// app/layout.tsx
import type { ReactNode } from 'react';
import '@satin-glass/react/styles.css';
import './globals.css';
import { Providers } from './providers';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-US">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}`}</Snippet>
          <Snippet lang="tsx">{`// app/providers.tsx
'use client';
import type { ReactNode } from 'react';
import NextLink from 'next/link';
import { ThemeProvider, Toaster, createTheme } from '@satin-glass/react';

const theme = createTheme({ locale: 'en-US' });

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider theme={theme} linkComponent={NextLink} className="app">
      <Toaster>{children}</Toaster>
    </ThemeProvider>
  );
}`}</Snippet>
          <p><L en={<><Code>ThemeProvider</Code> puts a <Code>{'<div>'}</Code> of its own around the app, which carries the theme's background and text colour. The stylesheet leaves <Code>{'<body>'}</Code> alone: remove its margin, and let the wrapper fill the window so that a short page has the theme's background to the bottom.</>}
            ko={<><Code>ThemeProvider</Code>는 앱을 <Code>{'<div>'}</Code>로 감싸고, 테마의 배경색과 글자색은 이 요소에 들어갑니다. 스타일시트는 <Code>{'<body>'}</Code>를 건드리지 않습니다. 여백을 없애고, 짧은 페이지에서도 테마의 배경이 창 아래까지 채워지도록 감싼 요소의 높이를 정하세요.</>} /></p>
          <Snippet lang="css">{`/* app/globals.css */
html, body { height: 100%; }
body { margin: 0; }
.app { min-height: 100%; }`}</Snippet>
          <p><L en={<>A page can stay a server component and use the library directly. With <Code>linkComponent</Code> above, a link whose <Code>href</Code> is a path navigates without a full page load:</>}
            ko={<>페이지는 서버 컴포넌트로 두고 라이브러리를 바로 쓸 수 있습니다. 위에서 <Code>linkComponent</Code>를 지정했으므로, <Code>href</Code>가 경로인 링크는 페이지를 새로 불러오지 않고 이동합니다.</>} /></p>
          <Snippet lang="tsx">{`// app/page.tsx
import { Button, Container, DataTable, Text } from '@satin-glass/react';

const orders = [{ id: 21, item: 'Chair', total: 120 }, { id: 22, item: 'Lamp', total: 45 }];

export default function Page() {
  return (
    <Container as="main">
      <Text variant="title-1">Latest orders</Text>
      <DataTable aria-label="Latest orders" rowKey="id" rows={orders}
        columns={[{ key: 'item', header: 'Item' }, { key: 'total', header: 'Total', align: 'end' }]} />
      <Button href="/orders">All orders</Button>
    </Container>
  );
}`}</Snippet>
          <p><L en={<>The table above works from the server because its columns are data and <Code>rowKey</Code> is a field's name. A column with a function, such as <Code>render</Code> or <Code>value</Code>, or a handler such as <Code>onRowClick</Code>, fails there with "Functions cannot be passed directly to Client Components". Define the columns in a client component, and pass it the rows:</>}
            ko={<>위의 표는 열이 데이터뿐이고 <Code>rowKey</Code>가 필드 이름이라 서버 컴포넌트에서 쓸 수 있습니다. 열에 <Code>render</Code>나 <Code>value</Code> 같은 함수가 있거나 <Code>onRowClick</Code> 같은 핸들러를 넘기면 "Functions cannot be passed directly to Client Components" 오류가 납니다. 이때는 클라이언트 컴포넌트에서 열을 정의하고, 그 컴포넌트에 행을 넘기세요.</>} /></p>
          <Snippet lang="tsx">{`// app/orders/orders-table.tsx
'use client';
import { DataTable, type Column } from '@satin-glass/react';

type Order = { id: number; item: string; total: number };
const columns: Column<Order>[] = [
  { key: 'item', header: 'Item' },
  { key: 'total', header: 'Total', align: 'end', render: (order) => \`€\${order.total}\` },
];

export function OrdersTable({ orders }: { orders: Order[] }) {
  return <DataTable aria-label="Orders" rowKey="id" rows={orders} columns={columns} />;
}`}</Snippet>
          <Snippet lang="tsx">{`// app/orders/page.tsx
import { OrdersTable } from './orders-table';

const orders = [{ id: 21, item: 'Chair', total: 120 }];

export default function Page() {
  return <OrdersTable orders={orders} />;
}`}</Snippet>
          <p><L en="What the server draws for a theme set to 'system' is under Server rendering, above." ko="'system'으로 둔 테마를 서버가 어떻게 그리는지는 위의 서버 렌더링에 있습니다." /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Fixed elements while a modal is open', ko: '모달이 열려 있을 때의 고정 요소' })}>
        <div className="guide">
          <p><L en={<>A modal locks the page's scroll. Where scrollbars take up room (with a mouse on Windows, or on a Mac set to always show them), the page's scrollbar then disappears and the page becomes that much wider. The library holds the page's content still, but not what your app fixes to the window with <Code>position: fixed</Code> and places or sizes from the right edge: a bar across the window, a centred box or a button on the right.</>}
            ko={<>모달이 열리면 페이지 스크롤이 잠깁니다. 스크롤바가 자리를 차지하는 환경(마우스를 쓰는 Windows, 스크롤바를 항상 표시하는 macOS)에서는 이때 페이지의 스크롤바가 사라지고 그만큼 페이지가 넓어집니다. 페이지 내용은 라이브러리가 제자리에 두지만, 앱이 <Code>position: fixed</Code>로 창에 고정하고 오른쪽 끝을 기준으로 위치나 크기를 정한 요소는 그대로 두면 밀립니다. 창 너비를 채우는 바, 가운데에 둔 상자, 오른쪽 버튼이 그렇습니다.</>} /></p>
          <p><L en={<>Add <Code>--sg-scroll-lock-gap</Code> to the right inset of such an element, or it shifts each time a modal opens and closes.</>}
            ko={<>이런 요소의 <Code>right</Code> 값에 <Code>--sg-scroll-lock-gap</Code>을 더하면 모달을 열고 닫아도 움직이지 않습니다.</>} /></p>
          <Snippet lang="css">{`.toolbar { position: fixed; left: 0; right: var(--sg-scroll-lock-gap, 0px); }
.help-button { position: fixed; right: calc(20px + var(--sg-scroll-lock-gap, 0px)); }`}</Snippet>
          <p><L en={<>When hiding the scrollbar widens the page, the library sets this variable on the root element to the width gained. The rest of the time it is not set, nor on a page that keeps the scrollbar's room while locked, which is why the examples fall back to <Code>0px</Code>. Read it, but do not set it.</>}
            ko={<>이 변수는 스크롤바를 숨겨 페이지가 넓어진 동안에만 라이브러리가 루트 요소에 설정하며, 값은 넓어진 만큼의 폭입니다. 그 밖에는, 그리고 스크롤을 잠가도 스크롤바 자리가 남는 페이지에서는 설정하지 않으므로 예제처럼 기본값 <Code>0px</Code>을 함께 쓰세요. 앱에서는 읽기만 하고 값을 정하지 마세요.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Printing', ko: '인쇄' })}>
        <div className="guide">
          <p><L en={<>The stylesheet has print rules, so a page of components can be printed or saved as a PDF with nothing to set up. It prints in the light theme whatever is on screen, high contrast kept, with outlines in place of glass and shadows. It asks the browser to keep colours that carry meaning, such as a chart's series or a meter's value, even when backgrounds are left out. An open menu, dialog, sheet or toast is left out, and the page under it is printed.</>}
            ko={<>스타일시트에 인쇄용 규칙이 있어, 따로 설정하지 않아도 컴포넌트로 만든 페이지를 인쇄하거나 PDF로 저장할 수 있습니다. 화면이 어떤 테마든 라이트 테마로 인쇄하고(고대비는 유지합니다), 유리와 그림자 대신 윤곽선을 씁니다. 차트의 계열이나 미터의 값처럼 의미가 있는 색은 브라우저가 배경을 빼고 인쇄할 때도 남도록 요청합니다. 열려 있는 메뉴, 대화상자, 시트, 토스트는 인쇄하지 않고 그 아래 페이지를 인쇄합니다.</>} /></p>
          <p><L en="What depends on your app:" ko="앱에서 챙겨야 하는 것도 있습니다." /></p>
          <ul>
            <li><L en={<>Bars, sidebars and buttons that are no use on paper. Hide them in your own <Code>@media print</Code> rules, and let the page's content take the paper's width.</>}
              ko={<>종이에서는 쓸모없는 바, 사이드바, 버튼. 앱의 <Code>@media print</Code> 규칙에서 숨기고, 본문이 용지 폭을 모두 쓰게 하세요.</>} /></li>
            <li><L en={<>Colours of your own. Tokens you set on a theme (<Code>tokens</Code>) print as they are: set dark values meant only for the screen in your CSS instead. Put those, and other dark styles, inside <Code>@media screen</Code>, or they print over the light theme. So do colours a script writes, such as the page's background or a canvas: for a theme set to dark, <Code>useTheme()</Code> says dark while printing too.</>}
              ko={<>앱에서 직접 정한 색. 테마에 지정한 토큰(<Code>tokens</Code>)은 그대로 인쇄되니, 화면에서만 쓸 다크 값은 CSS에서 지정하세요. 이런 값과 그 밖의 다크 스타일은 <Code>@media screen</Code> 안에 두지 않으면 라이트 테마 위에 그대로 인쇄됩니다. 페이지 배경이나 캔버스처럼 스크립트로 칠하는 색도 마찬가지입니다. 다크로 정한 테마라면 인쇄하는 동안에도 <Code>useTheme()</Code>은 다크를 돌려줍니다.</>} /></li>
            <li><L en={<>Wide tables. A <Code>DataTable</Code> shares the paper's width among its columns and wraps their text between words. With too many columns, or a long URL, some of it can still be cut off: print in landscape, or hide columns first.</>}
              ko={<>넓은 표. <Code>DataTable</Code>은 용지 폭을 열끼리 나눠 쓰고 글을 단어 단위로 줄바꿈합니다. 그래도 열이 너무 많거나 긴 URL이 있으면 일부가 잘릴 수 있으니, 가로 방향으로 인쇄하거나 열을 먼저 숨기세요.</>} /></li>
            <li><L en={<>Long tables. A table with <Code>maxHeight</Code> and more than 80 rows draws only the rows near the view, unless a column wraps or has the width <Code>'auto'</Code>, and only those are printed. To print them all, render it without <Code>maxHeight</Code>, or offer a CSV file (<Code>tableToCSV</Code>).</>}
              ko={<>긴 표. <Code>maxHeight</Code>를 정한 표는 행이 80개를 넘으면 보이는 부분 근처의 행만 그리고, 그려진 행만 인쇄됩니다(줄바꿈하는 열이나 폭이 <Code>'auto'</Code>인 열이 있으면 모두 그립니다). 모두 인쇄하려면 <Code>maxHeight</Code> 없이 렌더링하거나 CSV 파일로 내보낼 수 있게 하세요(<Code>tableToCSV</Code>).</>} /></li>
            <li><L en={<>Areas that scroll, such as a <Code>ScrollArea</Code>, a <Code>MessageList</Code>, a <Code>LogView</Code> or a <Code>DiffView</Code>. They print the part in view, at the height your layout gives them.</>}
              ko={<><Code>ScrollArea</Code>, <Code>MessageList</Code>, <Code>LogView</Code>, <Code>DiffView</Code>처럼 스크롤하는 영역. 레이아웃이 정한 높이 그대로, 보이는 부분만 인쇄됩니다.</>} /></li>
          </ul>
        </div>
      </Section>

      <Section title={t({ en: 'Panels from other libraries', ko: '다른 라이브러리의 패널' })}>
        <div className="guide">
          <p><L en={<>An open dialog, sheet or drawer hides the rest of the page from screen readers and keeps the focus. The exception is a new container added directly under <Code>{'<body>'}</Code> while it is shown, as other libraries do for a date picker or a payment frame: it is not hidden, and it can take the focus. A second dialog opened later hides it too, until that dialog closes.</>}
            ko={<>대화상자, 시트, 드로어가 열려 있는 동안에는 나머지 페이지가 스크린 리더에서 숨겨지고 포커스도 그 안에 머뭅니다. 단, 화면에 떠 있는 동안 <Code>{'<body>'}</Code> 바로 아래에 새로 추가된 컨테이너는 숨기지 않으며 포커스도 받을 수 있습니다. 다른 라이브러리의 날짜 선택기나 결제 창이 보통 이렇게 추가됩니다. 나중에 두 번째 대화상자를 열면 그 대화상자가 닫힐 때까지는 이 컨테이너도 숨겨집니다.</>} /></p>
          <p><L en={<>A panel in a container that was already under <Code>{'<body>'}</Code>, outside the dialog, when the dialog opened is hidden with the page. If the other library lets you choose, have it add a new container directly under <Code>{'<body>'}</Code> each time the panel opens, or put the panel inside the dialog.</>}
            ko={<>대화상자를 열기 전부터 대화상자 바깥의 <Code>{'<body>'}</Code> 아래에 있던 컨테이너라면, 그 안에 열리는 패널도 페이지와 함께 숨겨집니다. 그 라이브러리에서 설정할 수 있다면 패널을 열 때마다 <Code>{'<body>'}</Code> 바로 아래에 새 컨테이너를 추가하거나, 패널을 대화상자 안에 넣으세요.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Shadow DOM', ko: 'Shadow DOM' })}>
        <div className="guide">
          <p><L en={<>The components work inside an open shadow root in the same document, as in a web component. Two things need setting up:</>}
            ko={<>웹 컴포넌트처럼 같은 문서 안의 열린(open) shadow root에서도 컴포넌트를 쓸 수 있습니다. 두 가지를 준비해야 합니다.</>} /></p>
          <ul>
            <li><L en={<>Load the stylesheet both inside the shadow root and in the document. Menus, dialogs, sheets, popovers, pickers' panels and toasts open in the document's <Code>{'<body>'}</Code>, and the shadow root inherits the tokens from the document.</>}
              ko={<>스타일시트를 shadow root 안과 문서 양쪽에 불러옵니다. 메뉴, 대화상자, 시트, 팝오버, 선택기의 패널, 토스트는 문서의 <Code>{'<body>'}</Code>에 열리고, shadow root는 문서에서 토큰을 상속받습니다.</>} /></li>
            <li><L en={<>Wrap the tree inside the shadow root in its own <Code>ThemeProvider</Code>. Overlays take its theme, language and <Code>tokens</Code>, but not CSS variables the page sets on elements around the host.</>}
              ko={<>shadow root 안의 트리를 별도의 <Code>ThemeProvider</Code>로 감쌉니다. 오버레이는 이 테마와 언어, <Code>tokens</Code>를 따르지만, 페이지가 호스트 바깥 요소에 정한 CSS 변수는 따르지 않습니다.</>} /></li>
          </ul>
          <p><L en={<>Keyboard and focus work across the shadow root. Arrow keys move within a component. Tab stays in an open dialog and also reaches the controls of a custom element inside it. When an overlay closes, focus returns to the control that opened it, if that control can still take focus. A press outside a menu or another anchored panel closes it, and a form's submit and reset reach the fields inside the shadow root.</>}
            ko={<>키보드와 포커스는 shadow root 경계를 넘어서도 동작합니다. 컴포넌트 안에서 방향키로 이동할 수 있습니다. 대화상자가 열려 있으면 Tab은 그 안에서만 움직이고, 안에 있는 커스텀 요소의 컨트롤에도 포커스를 옮길 수 있습니다. 오버레이가 닫히면 이를 연 컨트롤이 아직 포커스를 받을 수 있을 때 그곳으로 포커스가 돌아갑니다. 메뉴처럼 기준 요소에 붙어 열리는 패널은 바깥을 누르면 닫힙니다. 폼의 제출과 초기화도 shadow root 안의 필드에 전달됩니다.</>} /></p>
          <p><L en={<>Ids do not reach across a shadow root. An id you give an overlay in <Code>aria-labelledby</Code> or <Code>aria-describedby</Code> has to be in the document, where the overlay opens, and a field has to be in the same tree as its form.</>}
            ko={<>id는 shadow root 경계를 넘어 참조할 수 없습니다. 오버레이의 <Code>aria-labelledby</Code>나 <Code>aria-describedby</Code>에 주는 id는 오버레이가 열리는 문서 쪽에 있어야 하고, 필드와 폼은 같은 트리에 있어야 합니다.</>} /></p>
          <p><L en="These are not supported yet:" ko="아직 지원하지 않는 것도 있습니다." /></p>
          <ul>
            <li><L en={<><Code>Select</Code>, <Code>Combobox</Code>, <Code>Tooltip</Code>, <Code>HoverCard</Code>, <Code>Citation</Code> (which opens a <Code>HoverCard</Code>) and <Code>ComposerSuggestions</Code> inside a shadow root. The control and its panel refer to each other by id, and a screen reader cannot follow that across the shadow root.</>}
              ko={<>shadow root 안의 <Code>Select</Code>, <Code>Combobox</Code>, <Code>Tooltip</Code>, <Code>HoverCard</Code>, <Code>Citation</Code>(<Code>HoverCard</Code>를 엽니다), <Code>ComposerSuggestions</Code>. 컨트롤과 패널이 id로 서로를 가리키는데, 스크린 리더가 shadow root 경계를 넘어 따라가지 못합니다.</>} /></li>
            <li><L en="Closed shadow roots." ko="닫힌(closed) shadow root." /></li>
            <li><L en={<>Rendering into an <Code>{'<iframe>'}</Code> from the page around it.</>} ko={<>바깥 페이지에서 <Code>{'<iframe>'}</Code> 안으로 렌더링하는 것.</>} /></li>
          </ul>
          <p><L en={<>The gallery's <Link href={site('gallery', '#/lab')}>edge-case lab</Link> has a working example, "Inside a shadow root".</>}
            ko={<>갤러리의 <Link href={site('gallery', '#/lab')}>예외 상황 랩</Link>에 있는 'shadow root 안에서' 데모에서 동작을 볼 수 있습니다.</>} /></p>
        </div>
      </Section>
    </Page>
  );
}
