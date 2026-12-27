import { useMemo, useState } from 'react';
import { Banner, Button, Code, Link, Menu, MenuItem, Switch, Text, ThemeProvider, createTheme, useTheme } from '@satin-glass/react';
import { Demo, Snippet, Page, Section } from '../shared';
import { L, useT } from '../i18n';
import { useSite } from '../frame';

export function GettingStarted() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Getting started', ko: '시작하기' })}
      intro={<L en="Install one package, load its styles, wrap the app in a theme, and use the components." ko="패키지 하나를 설치하고, 스타일을 불러오고, 앱을 테마로 감싼 뒤 컴포넌트를 씁니다." />}>
      <Section title={t({ en: 'Install', ko: '설치' })}>
        <div className="guide">
          <p><L en={<>A React app installs <Code>@satin-glass/react</Code> only; the design tokens and the behaviour core come with it. React and React DOM 18.2 or later are peer dependencies.</>}
            ko={<>React 앱에는 <Code>@satin-glass/react</Code> 하나만 설치하면 됩니다. 디자인 토큰과 동작 코어는 함께 설치됩니다. React와 React DOM 18.2 이상이 필요합니다(peer dependency).</>} /></p>
          <Snippet lang="shell">{`npm i @satin-glass/react`}</Snippet>
          <p><L en={<>Some of the examples also use icons from <Code>lucide-react</Code>. The library does not need it: install it to run those examples as they are, or use icons of your own.</>}
            ko={<>일부 예제는 <Code>lucide-react</Code>의 아이콘도 씁니다. 라이브러리에 필요한 패키지는 아닙니다. 예제를 그대로 실행하려면 설치하고, 아니면 앱에서 쓰는 아이콘으로 바꾸세요.</>} /></p>
          <Snippet lang="shell">{`npm i lucide-react`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Styles', ko: '스타일' })}>
        <div className="guide">
          <p><L en="The simplest start is one stylesheet with every component's styles." ko="가장 간단하게는 모든 컴포넌트의 스타일이 든 파일 하나를 불러옵니다." /></p>
          <Snippet lang="tsx">{`import '@satin-glass/react/styles.css';`}</Snippet>
          <p><L en={<>Or load only the categories you use. <Code>foundation.css</Code> comes first (it holds the tokens); the others load in any order. Selection needs controls and overlays; data needs controls, selection, overlays and layout.</>}
            ko={<>쓰는 카테고리만 불러올 수도 있습니다. <Code>foundation.css</Code>가 맨 먼저 오고(토큰이 들어 있음), 나머지는 순서와 상관없습니다. selection에는 controls와 overlays가, data에는 controls, selection, overlays, layout이 함께 필요합니다.</>} /></p>
          <Snippet lang="tsx">{`import '@satin-glass/react/css/foundation.css';   // always first
import '@satin-glass/react/css/controls.css';
import '@satin-glass/react/css/overlays.css';     // needed by selection and data
import '@satin-glass/react/css/layout.css';       // needed by data
import '@satin-glass/react/css/selection.css';    // needed by data
import '@satin-glass/react/css/data.css';`}</Snippet>
          <p><L en={<>If your app orders its own CSS layers (a utility framework, for example), use <Code>styles.layer.css</Code>: everything sits in <Code>@layer satin-glass</Code>, so your unlayered styles win whatever their specificity.</>}
            ko={<>앱에서 CSS 레이어 순서를 직접 관리한다면(유틸리티 CSS 프레임워크 등) <Code>styles.layer.css</Code>를 쓰세요. 모든 스타일이 <Code>@layer satin-glass</Code> 안에 들어 있어서, 레이어 밖의 앱 스타일이 명시도와 상관없이 우선합니다.</>} /></p>
          <Snippet lang="css">{`@import '@satin-glass/react/styles.layer.css';
/* or one category, in the layer yourself */
@import '@satin-glass/react/css/controls.css' layer(satin-glass);`}</Snippet>
          <p><L en={<>Without a bundler (a <Code>&lt;link&gt;</Code> tag or a CDN), use <Code>styles.min.css</Code>. It is <Code>styles.css</Code> minified, under half its size once both are gzipped, with a source map back to it. A bundler minifies <Code>styles.css</Code> for you.</>}
            ko={<>번들러 없이(<Code>&lt;link&gt;</Code> 태그나 CDN) 쓴다면 <Code>styles.min.css</Code>를 쓰세요. <Code>styles.css</Code>를 minify한 파일로, 둘 다 gzip으로 압축하면 크기가 절반이 안 되고, <Code>styles.css</Code>를 가리키는 소스맵이 있습니다. 번들러는 <Code>styles.css</Code>를 직접 minify합니다.</>} /></p>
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
          <p><L en={<>An app that shows toasts also needs one <Code>Toaster</Code> inside the theme, around everything that calls <Code>useToast</Code>. Outside a <Code>Toaster</Code>, a toast is not shown.</>}
            ko={<>토스트를 띄우는 앱은 테마 안에 <Code>Toaster</Code>도 하나 둡니다. <Code>useToast</Code>를 호출하는 부분을 모두 감싸야 하고, <Code>Toaster</Code> 밖에서는 토스트가 나타나지 않습니다.</>} /></p>
          <Snippet lang="tsx">{`import { ThemeProvider, Toaster } from '@satin-glass/react';

<ThemeProvider theme={theme}>
  <Toaster>
    <YourApp />
  </Toaster>
</ThemeProvider>`}</Snippet>
          <p><L en={<>Import components from the package root or from their category path (<Code>@satin-glass/react/controls</Code>, <Code>/data</Code> …); bundlers drop what you do not use either way.</>}
            ko={<>컴포넌트는 패키지 루트에서 가져오거나 카테고리 경로(<Code>@satin-glass/react/controls</Code>, <Code>/data</Code> …)에서 가져옵니다. 어느 쪽이든 번들러가 쓰지 않는 것은 뺍니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Font', ko: '글꼴' })}>
        <div className="guide">
          <p><L en="Pretendard is the recommended font. It is not bundled: load it from a CDN or host it yourself."
            ko="권장 글꼴은 Pretendard입니다. 함께 배포하지 않으니 CDN에서 불러오거나 직접 호스팅하세요." /></p>
          <Snippet lang="html">{`<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />`}</Snippet>
        </div>
      </Section>

      <Section title={t({ en: 'Next', ko: '다음' })}>
        <div className="guide">
          <Banner tone="info" title={t({ en: 'The gallery shows each component working, with the code to use it; this reference lists every option and the values each component is drawn with.', ko: '갤러리에는 컴포넌트마다 실제로 동작하는 데모와 쓰는 코드가, 이 레퍼런스에는 모든 옵션과 컴포넌트를 그리는 값이 있습니다.' })} />
          <Text variant="subhead" tone="secondary" as="p"><L en={<>Start with <Link href={site('gallery', '#/buttons')}>Buttons</Link> or <Link href={site('gallery', '#/table')}>Tables</Link>; the <Link href={site('gallery', '#/material')}>Material</Link> page explains the glass and its light. <Link href="#/guide/theming">Theming</Link> covers the settings and colours, <Link href="#/guide/a11y">Accessibility</Link> what the components do and what they need from you.</>}
            ko={<><Link href={site('gallery', '#/buttons')}>버튼</Link>이나 <Link href={site('gallery', '#/table')}>표</Link>부터 보세요. <Link href={site('gallery', '#/material')}>재질</Link> 페이지에서 유리와 빛을 설명합니다. 설정과 색은 <Link href="#/guide/theming">테마</Link>에, 컴포넌트가 하는 것과 앱이 해 줘야 하는 것은 <Link href="#/guide/a11y">접근성</Link>에 있습니다.</>} /></Text>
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
    ['light', 'boolean', 'true', t({ en: 'The soft sheen on glass that follows a mouse or pen and gathers where you press with it.', ko: '유리 위에서 마우스·펜 포인터를 따르고 누른 자리에 모이는 은은한 광택.' })],
    ['locale', 'string', `'en-US'`, t({ en: 'The language, a BCP 47 tag: how dates, times and numbers are written, how text sorts, and the words components write themselves.', ko: '언어(BCP 47 태그): 날짜·시간·숫자 표기, 텍스트 정렬, 컴포넌트 내장 문구의 언어.' })],
    ['messages', 'MessagesOverride', '–', t({ en: <>The words components write themselves, for a language other than English or Korean, or to reword some: any part of the table, word by word (<code>{"{ cancel: 'キャンセル', time: { done: '完了' } }"}</code>). A component's own <code>labels</code> win.</>, ko: <>컴포넌트 내장 문구. 영어·한국어가 아닌 언어이거나 일부 문구를 바꿀 때, 필요한 문구만 하나씩 넣습니다(<code>{"{ cancel: 'キャンセル', time: { done: '完了' } }"}</code>). 컴포넌트의 <code>labels</code>가 우선합니다.</> })],
    ['tokens', 'Record<string, string>', '–', t({ en: <>CSS variables to override: <code>{'{ accent: \'#0a7\' }'}</code> sets <code>--sg-accent</code>.</>, ko: <>바꿀 CSS 변수: <code>{'{ accent: \'#0a7\' }'}</code>는 <code>--sg-accent</code>를 바꿉니다.</> })],
  ] as const;
}

/* a provider inside the page's: the other scheme (so it shows in both), keeping the page's contrast, transparency and
   motion settings; its menu opens in a portal at the end of the page and still takes the panel's theme */
function NestedTheme() {
  const t = useT(), outer = useTheme();
  const inner = useMemo(() => createTheme({ mode: outer.scheme === 'dark' ? 'light' : 'dark', contrast: outer.name.endsWith('-hc') ? 'more' : 'standard', reduceTransparency: outer.reducedTransparency, reduceMotion: outer.reducedMotion }), [outer.scheme, outer.name, outer.reducedTransparency, outer.reducedMotion]);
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

export function Theming() {
  const t = useT(), site = useSite(), rows = useThemeOptions();
  return (
    <Page title={t({ en: 'Theming', ko: '테마' })}
      intro={<L en="One ThemeProvider sets the appearance, contrast, transparency, motion, grooves and language for everything inside it, overlays included. Settings left as 'system' follow the user's device."
        ko="ThemeProvider 하나가 안쪽의 모든 컴포넌트(오버레이 포함)에 화면 모드, 대비, 투명도, 모션, 홈 모양, 언어를 적용합니다. 'system'으로 둔 설정은 사용자 기기의 설정을 따릅니다." />}>
      <Section title={t({ en: 'Settings', ko: '설정' })}>
        <div className="guide">
          <p><L en={<><Code>createTheme</Code> fills in what you leave out, so a theme names only what it changes.</>}
            ko={<><Code>createTheme</Code>은 빠진 것을 채우므로, 테마에는 바꾸는 것만 적습니다.</>} /></p>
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
        </div>
      </Section>

      <Section title={t({ en: 'Nesting', ko: '중첩' })}>
        <div className="guide">
          <p><L en={<>Themes nest: a provider inside another sets its own part of the page, such as a dark panel in a light app. An unset <Code>motion</Code>, <Code>grooves</Code> or <Code>locale</Code> inherits from the provider outside. Menus, dialogs and toasts render at the end of the page but keep the theme of the provider they were opened from.</>}
            ko={<>테마는 중첩할 수 있습니다. 라이트 앱 안의 다크 패널처럼, 안쪽 프로바이더는 자기가 감싼 영역의 테마를 따로 정합니다. 정하지 않은 <Code>motion</Code>, <Code>grooves</Code>, <Code>locale</Code>은 바깥 프로바이더를 따릅니다. 메뉴·대화상자·토스트는 페이지 끝에 그려지지만, 연 곳의 프로바이더 테마를 그대로 씁니다.</>} /></p>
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
          <p><L en={<>Every colour, radius, space, shadow and spring is a CSS variable named <Code>--sg-…</Code>. Override one for a provider with <Code>tokens</Code>, or in your own CSS on the provider's element or <Code>:root</Code>.</>}
            ko={<>색·반경·간격·그림자·스프링은 모두 <Code>--sg-…</Code> 이름의 CSS 변수입니다. 프로바이더 하나에서만 바꾸려면 <Code>tokens</Code>를 쓰고, 앱 CSS에서는 프로바이더 요소나 <Code>:root</Code>에 지정합니다.</>} /></p>
          <Snippet lang="tsx">{`createTheme({ tokens: { accent: '#0a7a5c', 'on-accent': '#fff' } });`}</Snippet>
          <Banner tone="warning" title={t({ en: 'Check the contrast of colours you bring', ko: '직접 정한 색은 대비를 확인하세요' })}>
            {t({ en: 'The built-in themes are checked for WCAG contrast when the tokens are built; a colour set at run time is not. Keep text on it at 4.5:1 or more, and set it in each theme you use, high contrast included.', ko: '내장 테마는 토큰을 빌드할 때 WCAG 대비를 검사하지만, 런타임에 지정한 색은 검사하지 않습니다. 그 위 텍스트의 대비를 4.5:1 이상으로 맞추고, 고대비를 포함해 쓰는 테마마다 지정하세요.' })}
          </Banner>
          <p><L en={<>The <Link href={site('gallery', '#/colors')}>Colour</Link> page lists the palette and the semantic colours, each step with its contrast against white and black text.</>}
            ko={<><Link href={site('gallery', '#/colors')}>색</Link> 페이지에 팔레트와 시맨틱 컬러가 있고, 칸마다 흰·검은 글자와의 대비가 적혀 있습니다.</>} /></p>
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
            <li><L en="The system's reduced motion, reduced transparency, increased contrast and forced colours are followed. Each can also be set in the app (see Theming), for remote desktops where motion and blur stutter."
              ko="시스템의 동작 줄이기, 투명도 줄이기, 대비 높이기, 강제 색상 모드를 따릅니다. 움직임과 블러가 끊기는 원격 데스크톱 등을 위해 앱에서 직접 켤 수도 있습니다(테마 참고)." /></li>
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
            <li><L en={<>The page's language on <Code>{'<html lang>'}</Code>, and the same language once in <Code>{"createTheme({ locale })"}</Code>: dates, times, numbers and sorting follow any locale; the words components write themselves come in English and Korean. For another language, pass your words as <Code>{"createTheme({ locale, messages })"}</Code>; the ones you leave out stay English. When your words name a control that shows a label (a page number, say), keep that label inside the name as a word.</>}
              ko={<><Code>{'<html lang>'}</Code>에 페이지 언어를 적고, 같은 언어를 <Code>{"createTheme({ locale })"}</Code>에 한 번 정합니다. 날짜·시간·숫자·정렬은 어떤 로케일이든 따르고, 컴포넌트 내장 문구는 영어와 한국어를 지원합니다. 다른 언어에서는 <Code>{"createTheme({ locale, messages })"}</Code>로 문구를 넣고, 넣지 않은 문구는 영어로 표시됩니다. 보이는 라벨이 있는 컨트롤의 접근성 이름에는 그 라벨이 단어로 들어가야 합니다.</>} /></li>
          </ul>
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
  ['Switch', 'checked: boolean', 'boolean', 'false', { en: 'nothing: add a hidden input of your own if the form needs it', ko: '없음. 필요하면 앱이 hidden input을 직접 둡니다' }],
  ['Slider, Stepper, SegmentedControl, WeekdayPicker', 'value: number, number, T, number[]', 'the same type', '', { en: 'nothing: add a hidden input of your own if the form needs it', ko: '없음. 필요하면 앱이 hidden input을 직접 둡니다' }],
];

export function Forms() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Forms', ko: '폼' })}
      intro={<L en="The fields work in a plain form element: given a name, each adds its value to the form's data. Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker and DateTimePicker also support required, form and the form's reset."
        ko="필드는 일반 form 요소 안에서 동작합니다. name을 지정하면 각 필드가 폼 데이터에 값을 넣습니다. Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker, DateTimePicker는 required와 form 옵션, 폼 초기화도 지원합니다." />}>
      <Section title={t({ en: 'Values', ko: '값' })}>
        <div className="guide">
          <p><L en={<>A field's <Code>value</Code> and <Code>onChange</Code> use the type that suits the app (a date is a <Code>Date</Code>, a number a <Code>number</Code>); the form data is text, in a fixed format that does not follow the locale. A date is the local day: a <Code>Date</Code> the app passes is read in the device's time zone, so keep the <Code>yyyy-mm-dd</Code> text when the day must stay the same across time zones.</>}
            ko={<>필드의 <Code>value</Code>와 <Code>onChange</Code>는 앱에서 다루기 좋은 타입을 씁니다(날짜는 <Code>Date</Code>, 숫자는 <Code>number</Code>). 폼 데이터는 텍스트이고, locale과 상관없는 고정된 형식입니다. 날짜는 로컬 날짜입니다. 앱이 넘긴 <Code>Date</Code>는 기기의 시간대로 읽으므로, 시간대가 바뀌어도 같은 날이어야 하면 <Code>yyyy-mm-dd</Code> 텍스트를 보관하세요.</>} /></p>
          <div className="api__scroll" tabIndex={0} role="region" aria-label={t({ en: 'Field values', ko: '필드 값' })}>
            <table className="api__table">
              <thead><tr>
                <th scope="col">{t({ en: 'Field', ko: '필드' })}</th><th scope="col">{t({ en: 'Value option', ko: '값 옵션' })}</th>
                <th scope="col">{t({ en: 'onChange gets', ko: 'onChange가 받는 값' })}</th>
                <th scope="col">{t({ en: 'Empty', ko: '빈 값' })}</th><th scope="col">{t({ en: 'In the form data', ko: '폼 데이터' })}</th>
              </tr></thead>
              <tbody>{FIELD_VALUES.map(([name, type, change, empty, sent]) => (
                <tr key={name}><th scope="row"><code>{name}</code></th><td><code className="api__type">{type}</code></td>
                  <td>{change === 'the change event' ? t({ en: 'the change event', ko: 'change 이벤트' }) : change === 'the same type' ? t({ en: 'the same type', ko: '같은 타입' }) : <code className="api__type">{change}</code>}</td><td>{empty ? <code>{empty}</code> : '–'}</td><td>{t(sent)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          <p><L en={<>A field adds its value only with a <Code>name</Code>, and not while it is disabled; RadioGroup makes up a name when it has none, so pass one for a key you can rely on. <Code>onChange</Code> of Select, DatePicker, DateRangePicker, TimePicker, DateTimePicker and ChipGroup is called with a value, never with the empty one: the app empties those fields, and the form's reset puts back their default, which is empty unless set. The four pickers can also have a Clear button (<Code>clearable</Code>), which calls <Code>onClear</Code>; with a controlled <Code>value</Code>, set it to <Code>null</Code> there.</>}
            ko={<>필드는 <Code>name</Code>이 있고 비활성 상태가 아닐 때만 폼 데이터에 값을 넣습니다. RadioGroup은 name이 없으면 직접 만들어 쓰므로, 정해진 키가 필요하면 name을 지정하세요. Select, DatePicker, DateRangePicker, TimePicker, DateTimePicker, ChipGroup의 <Code>onChange</Code>는 빈 값으로 호출되지 않습니다. 이 필드들은 앱에서 직접 비웁니다. 폼을 초기화하면 기본값으로 돌아가며, 기본값을 정하지 않았으면 비워집니다. 날짜와 시간 선택 컴포넌트 네 가지에는 지우기 버튼도 넣을 수 있습니다(<Code>clearable</Code>). 이 버튼을 누르면 <Code>onClear</Code>가 호출되므로, <Code>value</Code>를 앱이 제어한다면 <Code>onClear</Code>에서 <Code>null</Code>로 바꾸세요.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Required, form and reset', ko: 'required, form, 초기화' })}>
        <div className="guide">
          <p><L en={<><Code>required</Code> stops submission while the field is empty. TextField and Checkbox leave the message to the browser; Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker and DateTimePicker show it under the field (<Code>requiredMessage</Code> changes the words). <Code>form</Code> ties a field outside the form element to it by id; for a RadioGroup, give it to each Radio. A reset the app does not cancel puts each field that adds a value to the form data back to its default (<Code>defaultValue</Code>, or <Code>defaultChecked</Code> for a Checkbox) without calling <Code>onChange</Code>; a controlled field shows the app's value again, and the app resets its own state.</>}
            ko={<><Code>required</Code>는 필드가 비어 있는 동안 제출을 막습니다. TextField와 Checkbox는 브라우저가 안내 문구를 보여 주고, Select, Combobox, ChipGroup, DatePicker, DateRangePicker, TimePicker, DateTimePicker는 필드 아래에 안내 문구를 보여 줍니다(<Code>requiredMessage</Code>로 문구를 바꿀 수 있습니다). <Code>form</Code>은 form 요소 밖에 있는 필드를 id로 그 폼에 연결합니다. RadioGroup은 각 Radio에 지정합니다. 앱이 취소하지 않은 초기화는 폼 데이터에 값을 넣는 각 필드를 <Code>onChange</Code> 호출 없이 기본값(<Code>defaultValue</Code>, Checkbox는 <Code>defaultChecked</Code>)으로 되돌립니다. 제어 컴포넌트로 쓰는 필드는 앱이 가진 값을 다시 보여 주고, 상태는 앱이 되돌립니다.</>} /></p>
          <p><L en={<>A working example is on <a href={site('gallery', '#/form')}>the gallery's Form page</a>.</>}
            ko={<>동작하는 예제는 <a href={site('gallery', '#/form')}>갤러리의 폼 페이지</a>에서 볼 수 있습니다.</>} /></p>
        </div>
      </Section>
    </Page>
  );
}
