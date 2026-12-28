<p align="center"><img src="assets/brand/satin-glass-256.png" width="128" height="128" alt="Satin Glass"></p>

# Satin Glass

[English](README.md) · **한국어** · [문서](https://webispy.github.io/satin-glass/)

[![npm](https://img.shields.io/npm/v/@satin-glass/react?label=npm&color=5b5bd6)](https://www.npmjs.com/package/@satin-glass/react)
[![CI](https://github.com/webispy/satin-glass/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/webispy/satin-glass/actions/workflows/ci.yml)
[![Docs](https://github.com/webispy/satin-glass/actions/workflows/pages.yml/badge.svg?branch=main)](https://webispy.github.io/satin-glass/)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

빛을 따르는 유리 재질 위에 만든 React UI 라이브러리. 결이 있는 반투명 유리, 위에서 오는 고정된 빛, 포인터 아래 은은한 광택, 늘어났다 달라붙는 모션이 특징이다. 디자인 토큰, 프레임워크 없는 동작 코어, React 컴포넌트, 문서·카탈로그 앱으로 이루어진 pnpm 모노레포다.

> 상태: **0.11.0**. 변경 내역은 [`CHANGELOG.md`](CHANGELOG.md)에 있다.

## 구성

| 경로 | 패키지 | 내용 |
|---|---|---|
| `packages/tokens` | `@satin-glass/tokens` | OKLCH 팔레트, 테마 4종(라이트·다크·고대비 2종), 간격·반경·글자·모션 토큰 → `tokens.css`와 TS 값. 빌드할 때 WCAG 대비를 검사한다 |
| `packages/core` | `@satin-glass/core` | 프레임워크 없는 동작(스프링, 포인터 광택, 물방울 선택 표시, 오버레이 배치·피어남·포커스·레이어 스택, 드래그·길게 누르기)과 컴포넌트 CSS(`styles.css`, 카테고리별 `css/*.css`, `styles.layer.css`, `styles.min.css`) |
| `packages/react` | `@satin-glass/react` | React 컴포넌트와 훅. 카테고리별 진입점(`/controls`, `/data` …)과 코어의 CSS를 함께 싣는다 |
| `packages/a2ui` | `@satin-glass/a2ui` (실험 단계) | A2UI 에이전트 화면(프로토콜 v1.0·v0.9.1, 기본 카탈로그)을 Satin Glass 컴포넌트로 그린다. 문서의 A2UI 페이지가 이 패키지를 쓴다 |
| `apps/docs` | — | 문서 사이트(Vite). 소개, 테마를 바꿔 가며 만져 보는 데모 갤러리, 모든 컴포넌트의 옵션과 명세를 담은 레퍼런스 |
| `tests/e2e` | — | Playwright: 상호작용(Chromium·WebKit·Firefox), 성능(CPU 4배 감속), 스크린샷 |

## 사용

React 앱은 `@satin-glass/react` 하나만 설치하면 된다. 토큰과 코어는 의존성으로 함께 설치된다.

```bash
npm i @satin-glass/react
```

```tsx
import '@satin-glass/react/styles.css';                 // 전체 스타일 한 파일
import { ThemeProvider, createTheme, Button } from '@satin-glass/react';

<ThemeProvider theme={createTheme({ mode: 'system', locale: 'ko-KR' })}>
  <Button variant="filled">계속</Button>
</ThemeProvider>
```

테마에서 언어를 정하지 않으면 `en-US`다. 한국어 앱은 `createTheme({ locale: 'ko-KR' })`로 한 번 정하면 날짜·시간·숫자·표 정렬과 컴포넌트에 내장된 문구가 모두 그 언어를 따른다. 형식은 모든 로케일을 지원하고, 내장 문구는 영어와 한국어가 있다(다른 언어는 영어). 다른 언어에서는 테마의 `messages`에 문구를 넣는다. 전체가 아니라 필요한 문구만 하나씩 넣을 수 있고(`MessagesOverride` 타입에 모든 키가 있다), 넣지 않은 문구(빈 문자열 포함)는 언어와 문자 체계가 같은 가장 가까운 바깥 `ThemeProvider`의 것을 쓰고, 없으면 내장 문구를 쓴다. 함수가 빈 문자열을 돌려주면 내장 문구를 대신 쓴다. 컴포넌트의 `labels`는 여전히 우선하고, 다른 언어에서 그대로 남은 내장 영어 문구는 스크린 리더가 영어로 읽도록 `lang`으로 표시한다. 예:

```tsx
const theme = createTheme({ locale: 'ja-JP', messages: { cancel: 'キャンセル', time: { hour: '時', minute: '分', done: '完了' } } });
```

React 서버 컴포넌트(예: Next.js App Router)에서 이 라이브러리의 컴포넌트는 클라이언트 컴포넌트다. 서버 컴포넌트는 이를 렌더링하고 데이터를 넘길 수 있지만 함수는 넘길 수 없다. `createTheme`, `tableToCSV`, `niceTicks`, `pageWindow` 같은 일반 함수는 클라이언트 전용이 아니어서, 서버 컴포넌트에서도 루트나 카테고리 경로에서 가져와 호출할 수 있다. 문자열로만 된 `messages`를 담은 테마도 서버 컴포넌트에서 만들어 넘길 수 있다. 함수로 된 문구(``date: { days: (n) => `${n}日` }``)는 서버 컴포넌트에서 넘길 수 없으므로, 그런 테마는 클라이언트 모듈(`'use client'`가 있고 `ThemeProvider`를 렌더링하는 파일)에서 만든다.

### 카테고리별로 나눠 쓰기

컴포넌트와 스타일은 같은 이름의 카테고리로 나뉜다. 루트(`@satin-glass/react`)에서 모두 가져와도 되고, 카테고리 경로에서 가져와도 된다. JS는 번들러가 쓰지 않는 코드를 걷어 내므로 어느 쪽이든 결과 크기는 같다. 카테고리 경로는 스타일을 필요한 것만 불러올 때 짝을 맞추기 쉽게 하려고 둔다.

```tsx
import '@satin-glass/react/css/foundation.css';         // 항상 맨 먼저 (토큰 포함)
import '@satin-glass/react/css/controls.css';
import '@satin-glass/react/css/data.css';
import '@satin-glass/react/css/selection.css';          // data에 필요
import '@satin-glass/react/css/overlays.css';           // data, selection, layout에 필요
import '@satin-glass/react/css/layout.css';             // data에 필요

import { ThemeProvider } from '@satin-glass/react/foundation';
import { Button } from '@satin-glass/react/controls';
import { DataTable, LineChart } from '@satin-glass/react/data';
```

| 카테고리 | 컴포넌트 | 함께 불러올 CSS (foundation 외) |
|---|---|---|
| `foundation` | `ThemeProvider` `createTheme` `useTheme` `useLocale` `useMotion` `MotionScope` `Glass` `Text` `Link` `Code` `Prose` `Stack` `Grid` `GridItem` `Container` `Divider` `Portal` `VisuallyHidden`, 아이콘, `useControllable` `useImageTint` `useGlassLight` | — (`Portal`을 쓰면 `overlays`) |
| `controls` | `Button` `IconButton` `ButtonGroup` `Switch` `Slider` `Stepper` `SegmentedControl` `TextField` `NumberField` `SearchField` `FilterBar` `Chip` `ChipGroup` `Badge` `BadgeAnchor` `StatusDot` `Avatar` `AvatarGroup` `Progress` `Spinner` `PageControl` | — |
| `layout` | `Card` `CardMedia` `CardBody` `CardHeader` `List` `ListItem` `ListSection` `Accordion` `Skeleton` `MediaViewer` `SplitView` `useSplitView` `ScrollArea` `Timeline` `TimelineItem` | `controls` `overlays` |
| `navigation` | `TabBar` `Tab` `TabBarAction` `Tabs` `AppBar` `ScrollFade` `Sidebar` `SidebarSection` `SidebarItem` `StatusBar` `StatusItem` `StatusButton` `Breadcrumbs` `NavigationStack` `NavigationPage` `useNavigation` `Pagination` `pageWindow` | `controls` `overlays` |
| `selection` | `Checkbox` `RadioGroup` `Radio` `ChoiceList` `Select` `Combobox` `Calendar` `DatePicker` `RangeCalendar` `DateRangePicker` `Wheel` `WheelGroup` `TimePicker` `TimeWheel` `DateTimePicker` `WeekdayPicker` `describeWeekdays` `toISODate` `toTimeString` `toDateTimeString` | `controls` `overlays` `layout` `navigation` |
| `overlays` | `Dialog` `Sheet` `Drawer` `Menu` `MenuItem` `MenuRadioGroup` `MenuSeparator` `MenuLabel` `Popover` `HoverCard` `ActionSheet` `ContextMenu` `Toaster` `useToast` `Tooltip` | `controls` |
| `feedback` | `Banner` `EmptyState` `Tag` `Thinking` `StreamingCaret` `StreamStatus` | `controls` |
| `data` | `DataTable` `ColumnChooser` `tableToCSV` `LineChart` `BarChart` `DonutChart` `ScatterChart` `SpanChart` `TransitionGraph` `SequenceChart` `RibbonChart` `RibbonHeader` `RibbonRow` `Heatmap` `CalendarHeatmap` `Sparkline` `BarMeter` `IntervalPlot` `Stat` `KeyValueList` `CodeBlock` `DiffView` `diffLines` `LogView` `TreeView` `ToolCall` `TaskList` `TaskItem` `ApprovalRequest` `QuestionRequest` `Message` `MessageCopyButton` `VariantPager` `Citation` `SourceList` `MessageList` `AttachmentCard` `Composer` `ComposerSuggestions` `ComposerDock` `Meter` `meterTone` `niceTicks` `summarizeToolCallStatuses` | `controls` `selection` `overlays` `layout` |

- 카테고리 CSS는 `foundation.css`만 맨 먼저 오면 나머지 순서는 상관없다. e2e(`css-split`)가 모든 문서 페이지에서 순서를 뒤집어 불러와도, 카테고리마다 위 표의 CSS만 불러와도 계산된 스타일이 전체 파일과 같은지 확인한다.
- **CSS 레이어**: 앱에서 CSS 레이어 순서를 직접 정하는 경우(유틸리티 CSS 프레임워크 등)에는 `@satin-glass/react/styles.layer.css`를 쓴다. 전체가 `@layer satin-glass` 안에 들어 있어, 레이어 밖 앱 스타일이 명시도와 상관없이 우선한다. 예외는 `!important`가 붙은 몇 개의 선언(숨긴 탭 패널, 화면에서 숨긴 텍스트, 이동 중인 행, 테마 전환의 한 프레임, 강제 색상 모드, `Message` 안의 24 px 아바타 등)이다. 레이어 안의 `!important`는 레이어 밖 앱의 `!important` 선언보다도 우선하므로, 레이어 밖 앱 스타일로는 덮어쓸 수 없다. `satin-glass`보다 앞에 둔 앱 레이어의 `!important`로는 덮어쓸 수 있다. 각각의 이유는 `packages/core/test/css-allowlist.json`에 있다. 카테고리 파일은 `@import '@satin-glass/react/css/controls.css' layer(satin-glass);`처럼 직접 레이어에 넣는다.
- **번들러 없이**: `<link>` 태그나 CDN으로 불러올 때는 `@satin-glass/react/styles.min.css`를 쓴다. `styles.css`를 minify한 파일로, 둘 다 gzip으로 압축하면 크기가 절반이 안 되고, `styles.css`를 가리키는 소스맵이 있다. 번들러는 `styles.css`를 직접 minify한다.
- **React 없이**: `@satin-glass/tokens/tokens.css`(CSS 변수)와 `@satin-glass/core`(스프링, 포인터 광택, 물방울 선택 표시, 오버레이 배치)를 쓴다. 같은 CSS는 `@satin-glass/core/styles.css`와 `@satin-glass/core/css/*`에도 있다.
- 모든 패키지는 버전을 같이 올린다.

글꼴은 Pretendard를 권장한다(라이브러리에 넣지 않음). CDN에서 불러오거나 직접 호스팅한다. 문서 앱은 `pretendard` 패키지를 번들해 함께 배포한다.

## 호환성

- **React** 18.2 이상과 React DOM(peer dependency). 문서 앱과 테스트는 React 19에서 실행한다.
- **브라우저**: 최신 Chrome, Edge, Safari, Firefox. 스타일에 `linear()` 이징, `color-mix()`, `:has()`, 컨테이너 쿼리를 쓰므로 최소 지원 버전은 대략 Chrome·Edge 113, Safari 17.2, Firefox 121이다. `backdrop-filter`를 지원하지 않는 브라우저에서는 유리 대신 불투명한 배경을 쓴다.
- **자리를 차지하는 스크롤바**(마우스를 쓰는 Windows, 스크롤바를 항상 표시하는 macOS): 모달이 열리면 페이지의 스크롤을 잠근다. 이때 대부분의 페이지에서 스크롤바가 사라지고 그 폭만큼 페이지가 넓어진다. 페이지의 내용은 라이브러리가 제자리에 붙잡아 두지만, 앱이 창에 고정하고(`position: fixed`) 오른쪽 가장자리를 기준으로 위치나 크기를 정한 요소는 그렇지 않다. 창 폭을 채우는 바, 가운데에 둔 상자, 오른쪽 버튼 등이다. 이런 요소는 `right` 값에 `--sg-scroll-lock-gap`을 더한다. 창 폭을 채우는 바는 `right: var(--sg-scroll-lock-gap, 0px)`, 가장자리에서 20px 떨어진 버튼은 `right: calc(20px + var(--sg-scroll-lock-gap, 0px))`이다. 더하지 않으면 모달을 열고 닫을 때마다 옆으로 밀린다. 라이브러리는 스크롤바를 숨긴 동안 이 값을 루트 요소에 설정한다. 그 밖에는 0이며, 스크롤을 잠가도 스크롤바나 그 자리가 남는 페이지에서도 0이다. 이 값은 읽기만 하고 직접 정하지 않는다.
- **서버 렌더링**: 테스트로 확인한다. 엔트리 포인트(`@satin-glass/react/foundation`, `/controls` …)마다 대표 컴포넌트로 만든 페이지를 `renderToString`으로 렌더링하면 매번 같은 HTML이 나오고, jsdom에서 불일치 없이 하이드레이션된다. 따로 렌더링하는 루트가 여럿이면(한 페이지의 여러 아일랜드 등) 루트마다 다른 `identifierPrefix`를 정해 `renderToString`과 `hydrateRoot`에 똑같이 넘긴다. 생성되는 id는 React의 `useId`로 만들기 때문에, `identifierPrefix`가 같은 두 루트는 id가 겹친다. 시스템 설정을 따르는 옵션(`mode: 'system'` 등)은 서버 기본값(라이트 테마, 기본 대비)으로 먼저 그려지고, 하이드레이션이 끝나면 브라우저 설정으로 바뀐다. 이 전환을 피하려면 쿠키 등에서 읽은 사용자의 선택을 직접 넘긴다. 동작 줄이기와 투명도 줄이기는 예외로, CSS가 처음부터 브라우저 설정을 따른다(투명도 줄이기는 브라우저가 지원할 때만: Chrome·Edge 118 이상. Safari는 아직 지원하지 않고, Firefox는 별도 설정을 켜야 지원한다). 날짜 컴포넌트에 넘기는 날짜는 서버와 브라우저에서 각각 로컬 날짜로 만든다. 예를 들어 `yyyy-mm-dd` 문자열을 나눠 `new Date(2026, 11, 1, 12)`처럼 만들고, JavaScript가 UTC 자정으로 읽는 `new Date('2026-12-01')`은 쓰지 않는다. 특정 시각은 시간대에 따라 날짜가 달라져서, 서버와 브라우저가 서로 다른 날을 보여 주게 된다.
- **Shadow DOM**: 같은 문서 안의 열린(open) shadow root 안에 트리를 렌더링할 수 있다. 웹 컴포넌트가 하는 방식이다. 스타일시트는 shadow root 안과 문서 양쪽에 넣는다. 메뉴, 대화상자, 시트, 팝오버, 선택 컴포넌트의 패널, 토스트는 문서의 `<body>`에 열리고, shadow root는 토큰을 문서에서 상속받는다. shadow root 안의 트리는 자체 `ThemeProvider`로 감싼다. 오버레이는 그 테마, 언어, `theme.tokens`를 이어받지만, 페이지가 호스트 바깥 요소에 정한 CSS 변수는 이어받지 않는다. shadow root를 넘어서도 방향키로 컴포넌트 안에서 이동하고, Tab은 대화상자 안에 머물며 안에 있는 커스텀 요소의 컨트롤도 거치고, 오버레이가 닫힐 때 이를 연 컨트롤이 아직 포커스를 받을 수 있으면 그 컨트롤로 포커스가 돌아가고, 메뉴처럼 기준 위치에 붙어 열리는 패널은 바깥을 누르면 닫힌다. shadow root 안에서도 폼의 제출과 리셋이 필드에 전달된다. 앱이 오버레이에서 참조하라고 주는 id(`aria-labelledby`, `aria-describedby`)는 오버레이가 있는 트리, 곧 문서에 있어야 하고, 필드와 그 폼은 같은 트리에 있어야 한다. 아직 지원하지 않는 것: shadow root 안의 `Select`, `Combobox`, `Tooltip`, `HoverCard`(이를 여는 `Citation` 포함), `ComposerSuggestions`(컨트롤과 패널 사이의 ARIA 속성이 id로 서로를 가리키는데, 스크린 리더는 shadow root를 넘는 참조를 따라가지 못한다), 닫힌(closed) shadow root, 부모 페이지에서 `<iframe>` 안으로 렌더링하는 경우. 랩 페이지의 'shadow root 안에서' 데모와 `tests/e2e/spec/shadow-root.spec.mjs`에서 동작을 확인할 수 있다.
- **크기**(0.11.0, esbuild로 번들·minify한 뒤 gzip, React 제외): `ThemeProvider`와 `Button` 17 kB, `DataTable`만 61 kB(앞의 둘에 더하면 45 kB 추가), 전체 282 kB. `styles.css`는 gzip 142 kB, minify한 `styles.min.css`는 61 kB이고, 카테고리 파일은 `foundation.css`(24 kB)에 더해 파일마다 6–58 kB다.
- **버전**: 1.0 전에는 마이너 릴리스(0.x)에서 API가 바뀌거나 빠질 수 있다. 바뀐 것은 [`CHANGELOG.md`](CHANGELOG.md)의 Changed·Breaking changes에 대신 쓸 것과 함께 적는다. 패치 릴리스는 버그만 고친다.

## 개발

```bash
pnpm install
pnpm build          # tokens → core → react
pnpm dev            # 문서 앱 (http://localhost:5173)
pnpm test           # 단위 테스트 (Vitest)
pnpm e2e            # 빌드 후 전체 검증: 렌더링 매트릭스, 상호작용, 동작 줄이기, 예외 상황, axe (3개 엔진, 매트릭스와 axe는 영어로도)
pnpm test:changed   # 바뀐 곳에 해당하는 단위 테스트와 스크립트 테스트. 테스트가 불러오는 패키지의 빌드가 최신인지 알 수 없으면 먼저 빌드 (--dry: 고른 것만 보기, --no-build: 빌드는 그대로 두기)
pnpm e2e:changed    # 바뀐 곳에 해당하는 e2e 스위트만 (--dry: 고른 것만 보기, --base <ref>: 비교 기준)
pnpm e2e:changed:quick   # 같은 스위트를 Chromium에서만, 설정 조합 없이
pnpm e2e:affected  # 작업 중과 push 전에: 바뀐 것의 스위트만 Chromium에서, PR의 CI와 같은 기준으로 (--dry: 고른 것과 이유만 보기)
pnpm perf          # 빌드 후 CPU 4배 감속에서 프레임 간격 측정 (Chromium, 릴리스 전에 M1 MacBook Air에서)
```

`e2e:changed`는 바뀐 파일을 카테고리에 대응시키고(컴포넌트는 카테고리 진입점과 import 관계, CSS는 파일 이름, 문서 페이지는 보여 주는 카테고리나 가져다 쓰는 컴포넌트, 문서 스타일시트는 바뀐 줄의 클래스를 쓰는 페이지), 그 카테고리를 다루는 스위트(각 파일의 `// covers:` 줄)를 세 엔진에서 실행한다. 렌더링 매트릭스·예외 상황·axe·동작 줄이기는 Chromium에서 한 번만 돌린다. 토큰, 코어 동작, foundation처럼 모든 카테고리가 의존하는 것이나 카테고리를 알 수 없는 파일이 바뀌면 전체를 실행한다. 기준은 브랜치에서는 main과의 분기점, main에서는 커밋하지 않은 변경이다. 릴리스 전에는 전체 `pnpm e2e`를 돌린다. 실행할 때마다 스위트별 전체 출력을 `tests/e2e/last-run.log`에 남기고, 실패한 스위트는 맨 끝에 모아 보여 준다.

문서 사이트는 URL로 표시 설정을 받는다(`?mode=dark&hc=1&rt=1&rm=1&motion=calm`). 예외 상황은 갤러리의 `#/lab` 페이지에 모아 두었다.

설계 원칙과 결정 사항은 [`docs/design-language.md`](docs/design-language.md)에 있다.

## 알려진 한계

- `docs/design-language.md`는 한국어로 되어 있고, 맨 앞에 영어 요약이 있다. 문서 앱은 영어와 한국어로 볼 수 있다.
- 자동 테스트는 데스크톱 엔진에서 터치와 키보드 입력을 에뮬레이션한다. 실제 iOS·Android 기기와 스크린 리더(VoiceOver, TalkBack)에서는 아직 테스트하지 않았다.

## 기여

**이슈는 환영하지만, 지금은 풀 리퀘스트(PR)를 받지 않는다.** 아직 초기 단계라 디자인과 API가 빠르게 바뀌고 있어, 코드 변경은 모두 관리자가 직접 한다. 안정되면 이 방침을 다시 검토한다.

- **버그와 제안**: [GitHub 이슈](https://github.com/webispy/satin-glass/issues)로 남긴다. 문제를 재현하는 작은 예제가 있으면 가장 도움이 된다. 원인이나 고칠 방법을 찾았다면 이슈에 함께 적는다.
- **보안 문제**: 이슈로 올리지 말고 [비공개로 신고한다](https://github.com/webispy/satin-glass/security/advisories/new). 자세한 내용은 [`SECURITY.md`](SECURITY.md)에 있다.

라이선스에 따라 저장소를 포크해 직접 고쳐 쓸 수 있다. [행동 강령](CODE_OF_CONDUCT.md)도 참고한다. 코드 작업 방식은 [`CONTRIBUTING.md`](CONTRIBUTING.md)에 있다.

## 라이선스

[Apache License 2.0](LICENSE). 이 라이선스는 "Satin Glass"라는 이름을 상표로 쓸 권리는 주지 않는다(6조).
