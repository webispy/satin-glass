import type { ReactNode } from 'react';
import { Banner, Code, Link } from '@satin-glass/react';
import { GuideTable, Page, Section, Snippet } from '../shared';
import { L, useT, type Pair } from '../i18n';
import { useSite } from '../frame';

const REPO = 'https://github.com/webispy/satin-glass';
const DESIGN = `${REPO}/blob/main/docs/design-language.md`;
/* the design language's headings, as GitHub links to them */
const SECTIONS: Record<string, string> = { 3: '3-성능-규칙', 4: '4-접근성', 5: '5-모션-목록--상태가-바뀌는-모든-순간', 8.3: '83-화면의-쌓임', 8.6: '86-컴포넌트-메모' };

/* where an attribute given to a component goes (scripts/forwarding.json, which packages/react/test/forwarding.test.tsx
   checks for every component): [the components, the element, what goes elsewhere] */
const FORWARDED: [string, Pair, Pair<ReactNode>][] = [
  ['TextField, SearchField, NumberField, Combobox', { en: 'the <input>, or the <textarea> of a TextField with multiline', ko: '<input>. multiline인 TextField는 <textarea>' }, { en: <><Code>className</Code> goes to the box around it, a Combobox's <Code>style</Code> too; <Code>fieldClassName</Code> (TextField, NumberField) to the whole field with its label</>, ko: <><Code>className</Code>은 바깥 상자로, Combobox는 <Code>style</Code>도. <Code>fieldClassName</Code>(TextField, NumberField)은 라벨을 포함한 필드 전체로</> }],
  ['Composer', { en: 'the <textarea>', ko: '<textarea>' }, { en: <><Code>className</Code> and <Code>style</Code> go to the card around it</>, ko: <><Code>className</Code>과 <Code>style</Code>은 바깥 카드로</> }],
  ['Checkbox, Radio', { en: 'the <input>', ko: '<input>' }, { en: <><Code>className</Code> and <Code>style</Code> go to the <Code>{'<label>'}</Code> around it</>, ko: <><Code>className</Code>과 <Code>style</Code>은 바깥 <Code>{'<label>'}</Code>로</> }],
  ['Select, Switch', { en: 'the button', ko: '버튼' }, { en: <>for a Select with <Code>variant="inline"</Code> and a label or help text, <Code>className</Code> and <Code>style</Code> go to the field around it; for a Switch with a <Code>label</Code> or a <Code>description</Code>, <Code>fieldClassName</Code> goes to the <Code>{'<label>'}</Code> around it</>, ko: <>라벨이나 도움말이 있는 <Code>variant="inline"</Code> Select는 <Code>className</Code>과 <Code>style</Code>이 바깥 필드로, <Code>label</Code>이나 <Code>description</Code>이 있는 Switch는 <Code>fieldClassName</Code>이 바깥 <Code>{'<label>'}</Code>로</> }],
  ['DatePicker, DateRangePicker, TimePicker, DateTimePicker', { en: 'the button that opens the panel', ko: '패널을 여는 버튼' }, { en: <><Code>className</Code> and <Code>style</Code> go to the field around it</>, ko: <><Code>className</Code>과 <Code>style</Code>은 바깥 필드로</> }],
  ['Dialog, Sheet, Drawer, ActionSheet, Menu, Popover, Tooltip, HoverCard', { en: 'the panel, in <body>', ko: '<body>에 그려지는 패널' }, { en: '–', ko: '–' }],
  ['DataTable, TreeView, Calendar, RangeCalendar, Tabs, Sidebar, SourceList', { en: 'the outer box', ko: '바깥 상자' }, { en: <><Code>aria-label</Code> goes to the grid, tree, tabs, navigation or list inside. So do <Code>aria-describedby</Code> on DataTable, TreeView and Sidebar, <Code>aria-labelledby</Code> on Tabs and Sidebar, and a Sidebar's <Code>role</Code></>, ko: <><Code>aria-label</Code>은 안쪽의 그리드, 트리, 탭, 내비게이션, 목록으로. DataTable, TreeView, Sidebar의 <Code>aria-describedby</Code>, Tabs와 Sidebar의 <Code>aria-labelledby</Code>, Sidebar의 <Code>role</Code>도 같음</> }],
  ['Wheel', { en: 'the column that scrolls and takes the focus', ko: '스크롤되고 포커스를 받는 열' }, { en: <><Code>className</Code> and <Code>style</Code> go to the box around it</>, ko: <><Code>className</Code>과 <Code>style</Code>은 바깥 상자로</> }],
];

/* what dataAttributes on an item given as data reaches: [the component's items, the element] */
const ITEMS: [string, Pair][] = [
  ['Select, Combobox', { en: 'the option in the open list, or a group of them', ko: '열린 목록 안의 선택지나 선택지 그룹' }],
  ['SegmentedControl, ChipGroup', { en: 'the radio button', ko: '라디오 버튼' }],
  ['Tabs, Tab', { en: 'the tab (Tab belongs to TabBar)', ko: '탭(Tab은 TabBar의 자식)' }],
  ['TreeView', { en: 'the tree item', ko: '트리 항목' }],
  ['KeyValueList', { en: 'the row', ko: '행' }],
  ['ComposerSuggestions', { en: 'the option in the open list', ko: '열린 목록 안의 선택지' }],
  ['Column.chooserDataAttributes', { en: 'the column’s checkbox in the column chooser', ko: '열 선택 메뉴의 체크박스' }],
];

/* the console messages by design (dev-warning.ts, utils.ts warnOnce; context.ts; core's overlay.ts; overlays.tsx
   MenuItem; a2ui's session.ts, catalogs.ts, surfaces.tsx): [who says it, what of, in which builds] */
const DEV: Pair = { en: 'development', ko: '개발' }, EVERY: Pair = { en: 'every build', ko: '모든 빌드' };
const SAID: [string, Pair, Pair][] = [
  ['IconButton, TabBarAction, DataTable, TreeView, charts', { en: 'no accessible name', ko: '접근성 이름이 없음' }, DEV],
  ['Checkbox, Radio, Switch', { en: 'a description and no accessible name: the description is read as its name', ko: '설명만 있고 접근성 이름이 없어, 설명을 이름으로 읽음' }, DEV],
  ['SegmentedControl', { en: 'an option with no label, with iconOnly', ko: 'iconOnly에서 라벨이 없는 선택지' }, DEV],
  ['Select', { en: 'two options with the same value; a choice made that cannot show, as value is set and onChange is not', ko: '값이 같은 선택지가 둘. onChange 없이 value만 정해, 골라도 바뀌지 않음' }, DEV],
  ['DataTable', { en: 'two rows or two columns with the same key', ko: '키가 같은 행이나 열이 둘' }, DEV],
  ['TabBar, Tab', { en: 'a child that is not a Tab; a Tab outside a TabBar', ko: 'Tab이 아닌 자식. TabBar 밖의 Tab' }, DEV],
  ['TreeView, SpanChart, RibbonChart, SequenceChart, TransitionGraph, CalendarHeatmap', { en: 'data it cannot draw as given', ko: '받은 그대로 그릴 수 없는 데이터' }, DEV],
  ['MenuItem', { en: 'options that do not go together: href with checked, or in a MenuRadioGroup', ko: '함께 쓸 수 없는 옵션. href와 checked, 또는 MenuRadioGroup 안의 href' }, EVERY],
  ['@satin-glass/react', { en: 'a second copy of the package in the page', ko: '페이지에 패키지가 두 벌 있음' }, EVERY],
  ['@satin-glass/core', { en: 'a second copy, of a version whose overlays cannot work with this one’s', ko: '오버레이를 함께 관리할 수 없는 다른 버전의 사본이 있음' }, EVERY],
  ['[@satin-glass/a2ui]', { en: 'what an agent sent that was refused, unless the app takes the reports; a second copy of @a2ui/web_core', ko: '에이전트가 보냈지만 받아들이지 않은 내용(앱이 보고를 직접 받지 않을 때). @a2ui/web_core가 두 벌 있음' }, EVERY],
];

/* the edge-case lab's sections (pages/lab.tsx), what each checks, and the issue it guards where it was made for one */
const LAB: [Pair, Pair, number?][] = [
  [{ en: 'Long text', ko: '긴 텍스트' }, { en: 'labels far longer than their place, choice rows with something at the end among them', ko: '자리보다 훨씬 긴 라벨. 끝에 정보가 붙은 선택 목록의 행 포함' }, 125],
  [{ en: 'Icon sizes', ko: '아이콘 크기' }, { en: 'icons in tags and rows, bare, wrapped and composed', ko: '태그와 행의 아이콘. 그대로, 감쌈, 겹침' }, 131],
  [{ en: 'Too many items', ko: '항목이 너무 많을 때' }, { en: 'segments and tabs that do not fit on a line', ko: '한 줄에 다 들어가지 않는 세그먼트와 탭' }],
  [{ en: 'No width of their own', ko: '자체 폭이 없는 컴포넌트' }, { en: 'a divider and a slider in a container that does not stretch them', ko: '늘려 주지 않는 컨테이너 안의 구분선과 슬라이더' }],
  [{ en: 'Disabled', ko: '비활성' }, { en: 'controls that must not react', ko: '반응하지 않아야 하는 컨트롤' }],
  [{ en: 'Controlled values not applied', ko: '반영되지 않는 제어 값' }, { en: 'a new value the app does not take: the control goes back to the one before', ko: '앱이 받아들이지 않은 새 값. 컨트롤이 이전 값으로 돌아감' }],
  [{ en: 'Limits and empty states', ko: '경계값과 빈 상태' }, { en: 'values past the maximum or under zero, one page, an empty list', ko: '최댓값을 넘거나 0보다 작은 값, 한 페이지, 빈 목록' }],
  [{ en: 'Pickers', ko: '선택기' }, { en: 'long lists, a refused choice, a list inside a scroll area', ko: '긴 목록, 받아들이지 않은 선택, 스크롤 영역 안의 목록' }],
  [{ en: 'Names', ko: '이름' }, { en: 'a short label with a longer accessible name', ko: '짧은 라벨과 더 긴 접근성 이름' }, 120],
  [{ en: 'A2UI: tokens too long for a word', ko: 'A2UI: 단어로 보기엔 긴 토큰' }, { en: 'long URLs, ids and addresses wrap inside their card', ko: '긴 URL, ID, 주소가 카드 안에서 줄바꿈됨' }, 100],
  [{ en: 'A selected message without an author or meta line', ko: '작성자 줄과 meta 줄이 없는 선택한 메시지' }, { en: 'the check has a place, and selecting moves nothing', ko: '체크 표시의 자리가 있고, 선택해도 아무것도 움직이지 않음' }, 197],
  [{ en: 'Panels inside a rounded frame', ko: '둥근 틀 안의 패널' }, { en: 'corners that follow the frame’s', ko: '틀에 맞춰 둥글어지는 모서리' }, 484],
  [{ en: 'Table cells with several controls', ko: '컨트롤이 여러 개인 표 셀' }, { en: 'the keys that go into a cell and out of it', ko: '셀로 들어가고 나오는 키' }, 600],
  [{ en: 'A pushed page with a large title', ko: '큰 제목이 있는 페이지로 들어갈 때' }, { en: 'where the focus and its ring go', ko: '포커스와 포커스 링이 가는 곳' }, 600],
  [{ en: 'Timeline: a step is removed as the current step moves', ko: '타임라인: 현재 단계가 옮겨 가면서 다른 단계가 빠질 때' }, { en: 'the dot starts and ends on the marks', ko: '점이 표시에서 출발해 표시에 도착함' }, 604],
  [{ en: 'Charts: too many bars for the width, an area below zero', ko: '차트: 폭에 비해 너무 많은 막대, 0 아래의 영역' }, { en: 'every bar drawn, the area closed at zero', ko: '모든 막대가 그려지고, 영역이 0에서 닫힘' }, 604],
  [{ en: 'Breadcrumbs: options changed while in use', ko: '브레드크럼: 쓰는 동안 바뀌는 옵션' }, { en: 'the focus and an open menu as levels fold', ko: '단계가 접힐 때의 포커스와 열린 메뉴' }, 623],
  [{ en: 'Rapid presses', ko: '빠르게 여러 번 누르기' }, { en: 'opening and closing faster than the motion', ko: '모션이 끝나기 전에 열고 닫기' }],
  [{ en: 'Inside a shadow root', ko: 'shadow root 안에서' }, { en: 'keys, menus and focus across the boundary, a form inside it', ko: '경계를 넘는 키, 메뉴, 포커스와 그 안의 폼' }, 460],
];

export function Testing() {
  const t = useT(), site = useSite();
  const sec = (n: string) => <Link href={`${DESIGN}#${SECTIONS[n]}`}>{t({ en: `section ${n}`, ko: n.includes('.') ? `${n}절` : `${n}장` })}</Link>;
  return (
    <Page title={t({ en: 'Testing and support', ko: '테스트와 지원' })}
      intro={<L en="How to test an app that uses the library, what you can rely on in a test, what the library says in the console, and the limits that are decisions, not defects."
        ko="라이브러리를 쓰는 앱을 테스트하는 방법, 테스트에서 믿고 써도 되는 것, 콘솔에 나오는 메시지, 그리고 결함이 아니라 의도한 한계를 정리했습니다." />}>
      <Section title={t({ en: 'Unit tests in jsdom', ko: 'jsdom에서 단위 테스트' })}>
        <div className="guide">
          <p><L en={<>Nothing needs stubbing. The components render, open and close in a plain jsdom, which has no <Code>ResizeObserver</Code>, <Code>matchMedia</Code> or <Code>animate</Code>; a test of the library checks this. No setup file is published, as none is needed. This is a whole test file, with Vitest and Testing Library, for a screen that has a <Code>Select</Code> and a <Code>Dialog</Code>. Its first line and <Code>cleanup</Code> are for a project that sets neither up:</>}
            ko={<>스텁을 만들 필요가 없습니다. jsdom에는 <Code>ResizeObserver</Code>, <Code>matchMedia</Code>, <Code>animate</Code>가 없지만, 컴포넌트는 그대로 렌더링되고 열리고 닫힙니다. 라이브러리의 테스트가 이것을 확인합니다. 그래서 따로 배포하는 설정 파일도 없습니다. 아래는 <Code>Select</Code>와 <Code>Dialog</Code>가 있는 화면을 Vitest와 Testing Library로 테스트하는 파일 전체입니다. 첫 줄과 <Code>cleanup</Code>은 프로젝트 설정에 이미 있으면 빼도 됩니다.</>} /></p>
          <Snippet lang="tsx">{`// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { PlanScreen } from '../src/plan';

afterEach(cleanup);

test('chooses a plan', async () => {
  const user = userEvent.setup();
  render(<PlanScreen />);

  await user.click(screen.getByRole('combobox', { name: 'Plan' }));
  await user.click(await screen.findByRole('option', { name: 'Team' }));

  expect(screen.getByRole('combobox', { name: 'Plan' }).textContent).toBe('Team');
});

test('asks before deleting', async () => {
  const user = userEvent.setup();
  render(<PlanScreen />);

  await user.click(screen.getByRole('button', { name: 'Delete account' }));
  const dialog = await screen.findByRole('dialog', { name: 'Delete the account?' });
  await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
});`}</Snippet>
          <ul>
            <li><L en={<>Lists, menus, dialogs and toasts are drawn in <Code>{'<body>'}</Code>, outside the element <Code>render</Code> gives you. Look for them with <Code>screen</Code>, not in <Code>container</Code>, and use <Code>within</Code> to stay inside one.</>}
              ko={<>목록, 메뉴, 대화상자, 토스트는 <Code>render</Code>가 돌려주는 요소 밖의 <Code>{'<body>'}</Code>에 그려집니다. <Code>container</Code>가 아니라 <Code>screen</Code>에서 찾고, 그중 하나의 안쪽만 보려면 <Code>within</Code>을 쓰세요.</>} /></li>
            <li><L en={<>A closed list has no options in the page. While a modal is open, the page under it is hidden from assistive technology, so <Code>getByRole</Code> does not find what is there; toasts stay in reach.</>}
              ko={<>닫힌 목록의 선택지는 페이지에 없습니다. 모달이 열려 있으면 그 아래의 페이지는 보조 기술에서 숨겨지므로 <Code>getByRole</Code>로 찾을 수 없습니다. 토스트는 그대로 찾을 수 있습니다.</>} /></li>
            <li><L en={<>System settings read as light, standard contrast and full motion. To test a screen with other settings, pass them to the theme: <Code>{"createTheme({ mode: 'dark', reduceMotion: true })"}</Code>.</>}
              ko={<>시스템 설정은 라이트, 기본 대비, 동작 줄이기 꺼짐으로 읽힙니다. 다른 설정으로 테스트하려면 <Code>{"createTheme({ mode: 'dark', reduceMotion: true })"}</Code>처럼 테마에 지정하세요.</>} /></li>
            <li><L en="The names components write themselves follow the theme's locale, so give a test the locale it looks for names in."
              ko="컴포넌트 내장 문구는 테마의 로케일을 따르므로, 테스트에서 찾는 이름과 같은 언어의 로케일을 지정하세요." /></li>
            <li><L en="jsdom lays nothing out: every size is 0. Test what depends on size, scrolling or dragging in a browser."
              ko="jsdom은 레이아웃을 계산하지 않아 모든 크기가 0입니다. 크기, 스크롤, 드래그에 따라 달라지는 것은 브라우저에서 테스트하세요." /></li>
          </ul>
          <p><L en={<>In a browser, a panel that closes stays in the page until it has left the screen: wait for it to go rather than expect it gone at once.</>}
            ko={<>브라우저에서는 닫힌 패널이 화면에서 사라질 때까지 페이지에 남아 있습니다. 바로 없어졌는지 확인하지 말고 사라질 때까지 기다리세요.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Your own test attributes', ko: '테스트용 속성' })}>
        <div className="guide">
          <p><L en={<>Find a control by its role and accessible name first. Where that is not enough, give it an attribute of your own, such as <Code>data-testid</Code>. Most components put the attributes they are given, and the <Code>ref</Code>, on their root element. These put them on a specific element instead:</>}
            ko={<>먼저 역할과 접근성 이름으로 컨트롤을 찾으세요. 그것으로 부족하면 <Code>data-testid</Code> 같은 속성을 직접 지정합니다. 대부분의 컴포넌트는 받은 속성과 <Code>ref</Code>를 루트 요소에 넣습니다. 다음 컴포넌트는 따로 정해진 요소에 넣습니다.</>} /></p>
          <GuideTable label={t({ en: 'Where attributes go', ko: '속성이 들어가는 요소' })}
            head={[t({ en: 'Component', ko: '컴포넌트' }), t({ en: 'Attributes and ref', ko: '속성과 ref' }), t({ en: 'Elsewhere', ko: '다른 곳으로 가는 것' })]}
            rows={FORWARDED.map(([name, to, other]) => [name, t(to), t(other)])} />
          <p><L en={<>A component keeps the attributes it needs for itself, such as the <Code>role</Code> and <Code>aria-expanded</Code> of a Select's button. An item given as data takes its attributes in <Code>dataAttributes</Code>:</>}
            ko={<>Select 버튼의 <Code>role</Code>이나 <Code>aria-expanded</Code>처럼 컴포넌트가 직접 쓰는 속성은 바꿀 수 없습니다. 데이터로 넘기는 항목에는 <Code>dataAttributes</Code>로 속성을 지정합니다.</>} /></p>
          <Snippet lang="tsx">{`<Select label="Plan" data-testid="plan" options={[
  { value: 'free', label: 'Free' },
  { value: 'team', label: 'Team', dataAttributes: { 'data-testid': 'plan-team' } },
]} />`}</Snippet>
          <GuideTable label={t({ en: 'Where dataAttributes go', ko: 'dataAttributes가 들어가는 요소' })}
            head={[t({ en: 'Items of', ko: '항목' }), t({ en: 'Element', ko: '요소' })]}
            rows={ITEMS.map(([name, to]) => [name, t(to)])} />
          <p><L en={<>Only names that start with <Code>data-</Code> pass, with a string, a number or a boolean, and not the ones the library uses, such as <Code>data-state</Code> and any <Code>data-sg-*</Code>.</>}
            ko={<><Code>data-</Code>로 시작하는 이름에 문자열, 숫자, 불리언을 지정한 것만 넘어가며, <Code>data-state</Code>나 <Code>data-sg-*</Code>처럼 라이브러리가 쓰는 이름은 빠집니다.</>} /></p>
          <Banner tone="warning" title={t({ en: 'Do not rely on generated ids or sg- classes', ko: '생성된 id와 sg- 클래스에 의존하지 마세요' })}>
            <L en={<>Ids such as <Code>sg-select-…</Code> come from React's <Code>useId</Code> and change with the tree. Class names that start with <Code>sg-</Code>, <Code>data-sg-*</Code> attributes and the elements inside a component are not a public contract unless its documentation names them for your use: they can change in any release. Use roles, names and attributes of your own.</>}
              ko={<><Code>sg-select-…</Code> 같은 id는 React의 <Code>useId</Code>로 만들어 트리가 바뀌면 달라집니다. <Code>sg-</Code>로 시작하는 클래스 이름, <Code>data-sg-*</Code> 속성, 컴포넌트 안쪽의 요소는 문서에서 앱이 쓰도록 안내한 것이 아니면 공개 API가 아니며, 어느 릴리스에서든 바뀔 수 있습니다. 역할, 이름, 직접 지정한 속성을 쓰세요.</>} />
          </Banner>
        </div>
      </Section>

      <Section title={t({ en: 'Console messages', ko: '콘솔 메시지' })}>
        <div className="guide">
          <p><L en={<>The library writes only warnings, each with the package's name at the start. Those for development are left out where a bundler sets <Code>process.env.NODE_ENV</Code> to <Code>production</Code>, and are never written on a server. Of those, a component does not repeat the same one, and after 20 of a kind the rest are left out, with a message that says so.</>}
            ko={<>라이브러리는 경고만 남기며, 모두 패키지 이름으로 시작합니다. 개발용 경고는 번들러가 <Code>process.env.NODE_ENV</Code>를 <Code>production</Code>으로 바꾸면 나오지 않고, 서버에서는 나오지 않습니다. 개발용 경고는 컴포넌트마다 같은 내용이 되풀이되지 않고, 같은 종류가 20개를 넘으면 생략한다는 메시지와 함께 나머지를 생략합니다.</>} /></p>
          <GuideTable label={t({ en: 'Console messages', ko: '콘솔 메시지' })}
            head={[t({ en: 'From', ko: '보내는 곳' }), t({ en: 'About', ko: '내용' }), t({ en: 'Builds', ko: '빌드' })]}
            rows={SAID.map(([name, what, when]) => [name, t(what), t(when)])} />
          <p><L en={<>To have a test fail on one, spy on <Code>console.warn</Code> and look for <Code>@satin-glass/</Code>. Some mistakes are errors instead: a <Code>Radio</Code> outside a <Code>RadioGroup</Code>, and <Code>useNavigation</Code> or <Code>useSplitView</Code> outside its component, throw.</>}
            ko={<>경고가 나올 때 테스트가 실패하게 하려면 <Code>console.warn</Code>을 감시해 <Code>@satin-glass/</Code>가 들어 있는지 보세요. 경고가 아니라 오류를 던지는 경우도 있습니다. <Code>RadioGroup</Code> 밖의 <Code>Radio</Code>, 해당 컴포넌트 밖에서 호출한 <Code>useNavigation</Code>과 <Code>useSplitView</Code>가 그렇습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Supported versions', ko: '지원 버전' })}>
        <div className="guide">
          <p><L en={<>The versions of React, browsers, Node.js and TypeScript are in the README, under <Link href={`${REPO}/blob/main/README.md#supported-versions`}>Supported versions</Link>.</>}
            ko={<>지원하는 React, 브라우저, Node.js, TypeScript 버전은 README의 <Link href={`${REPO}/blob/main/README.md#supported-versions`}>Supported versions</Link>(영어)에 있습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Known limits', ko: '알려진 한계' })}>
        <div className="guide">
          <p><L en={<>These are decisions. The reasons are in the <Link href={DESIGN}>design language</Link> (in Korean), in the section named.</>}
            ko={<>모두 의도한 동작입니다. 이유는 <Link href={DESIGN}>디자인 언어</Link>의 표시된 장과 절에 있습니다.</>} /></p>
          <ul>
            <li><L en={<>Some control shapes have a contrast under 3:1 in the default themes ({sec('4')}). <Link href="#/guide/a11y">Accessibility</Link> has the numbers.</>}
              ko={<>기본 테마에서 일부 컨트롤의 모양은 대비가 3:1에 못 미칩니다({sec('4')}). 수치는 <Link href="#/guide/a11y">접근성</Link>에 있습니다.</>} /></li>
            <li><L en={<>A target is at least 24 by 24 px, or a 24 px circle at its centre is clear of the targets around it; 44 px is not enforced on touch. A link in a line of text is exempt, and the bars of a <Code>SpanChart</Code> can be narrower, since their place is their value ({sec('4')}).</>}
              ko={<>누르는 영역은 24×24px 이상이거나, 가운데에 그린 지름 24px 원이 주변의 다른 대상과 겹치지 않습니다. 터치에서도 44px을 보장하지는 않습니다. 문장 속 링크는 예외이고, <Code>SpanChart</Code>의 막대는 위치가 곧 값이라 더 좁을 수 있습니다({sec('4')}).</>} /></li>
            <li><L en={<>A top or bottom <Code>Drawer</Code> can be dragged closed by its header only, as its body scrolls; so can a side one with a mouse or a pen. An <Code>ActionSheet</Code>, and an <Code>adaptive</Code> <Code>Sheet</Code> centred on a wide screen, cannot be dragged closed, nor can a <Code>Drawer</Code> with reduced motion ({sec('5')}).</>}
              ko={<>위나 아래에서 나오는 <Code>Drawer</Code>는 본문이 스크롤되므로 헤더를 끌어야만 닫을 수 있습니다. 옆에서 나오는 <Code>Drawer</Code>도 마우스나 펜으로는 헤더를 끌어야 합니다. <Code>ActionSheet</Code>와 넓은 화면 가운데에 뜨는 <Code>adaptive</Code> <Code>Sheet</Code>는 끌어서 닫을 수 없고, 동작 줄이기에서는 <Code>Drawer</Code>도 마찬가지입니다({sec('5')}).</>} /></li>
            <li><L en={<>Escape goes to the top layer, unless the focused control has used it; it never closes a toast, even with the focus in the toast. A toast with an action and no <Code>duration</Code> stays until it is dismissed. At most three toasts show at once; older ones that stay wait behind a button that opens them ({sec('8.6')}).</>}
              ko={<>Esc는 포커스를 받은 컨트롤이 먼저 쓰지 않으면 맨 위 레이어로 갑니다. 토스트에 포커스가 있어도 토스트는 닫지 않습니다. 동작 버튼이 있고 <Code>duration</Code>이 없는 토스트는 닫을 때까지 남습니다. 토스트는 한 번에 셋까지 보이고, 남아 있던 이전 토스트는 버튼 뒤에 모여 있다가 누르면 펼쳐집니다({sec('8.6')}).</>} /></li>
            <li><L en={<>A <Code>Dialog</Code> or a <Code>Sheet</Code> focuses the element marked <Code>data-autofocus</Code> as it opens. Without one, it focuses its first control, which is often Cancel (<Link href="#/Sheet">Sheet</Link>).</>}
              ko={<><Code>Dialog</Code>와 <Code>Sheet</Code>는 열릴 때 <Code>data-autofocus</Code>를 지정한 요소에 포커스를 줍니다. 없으면 첫 번째 컨트롤에 주는데, 취소 버튼일 때가 많습니다(<Link href="#/Sheet">Sheet</Link>).</>} /></li>
            <li><L en={<>A menu, a popover or a list stays open while the page scrolls, and moves with its button ({sec('3')}). It closes if the button is hidden or removed.</>}
              ko={<>메뉴, 팝오버, 목록은 페이지를 스크롤해도 닫히지 않고 버튼을 따라 움직입니다({sec('3')}). 버튼이 숨겨지거나 사라지면 닫힙니다.</>} /></li>
            <li><L en={<>Glass inside glass has no blur of its own, except the value bubble of a <Code>Slider</Code> ({sec('3')}).</>} ko={<>유리 안의 유리에는 따로 블러를 주지 않습니다. <Code>Slider</Code>의 값 말풍선만 예외입니다({sec('3')}).</>} /></li>
            <li><L en={<>When a virtualised <Code>DataTable</Code> is scrolled by half its height or more in one frame, plain bars stand in for the rows until the scrolling slows down. It keeps its rows while it has the focus, a row is open, or colours are forced ({sec('3')}).</>}
              ko={<>가상 스크롤을 쓰는 <Code>DataTable</Code>을 한 프레임에 표 높이의 절반 이상 스크롤하면, 스크롤이 느려질 때까지 행 대신 막대 모양의 자리 표시가 보입니다. 표 안에 포커스가 있거나, 펼친 행이 있거나, 강제 색상 모드이면 행을 그대로 그립니다({sec('3')}).</>} /></li>
            <li><L en={<>A long <Code>LogView</Code> draws only the lines in and near the view, so the browser's own search and a selection miss the rest until "Show all lines" is pressed. <Code>virtualize={'{false}'}</Code> draws them all ({sec('8.6')}).</>}
              ko={<>긴 <Code>LogView</Code>는 보이는 줄과 그 주변만 그립니다. '모든 줄 보기'를 누르기 전에는 브라우저의 페이지 내 검색으로 나머지 줄을 찾거나 선택할 수 없습니다. <Code>virtualize={'{false}'}</Code>를 지정하면 모두 그립니다({sec('8.6')}).</>} /></li>
            <li><L en={<>Where the browser puts the page's scrollbar on the left, the page can shift as a modal opens ({sec('8.3')}).</>}
              ko={<>브라우저가 페이지 스크롤바를 왼쪽에 두는 환경에서는 모달을 열 때 페이지가 밀릴 수 있습니다({sec('8.3')}).</>} /></li>
          </ul>
          <p><L en={<><Link href="#/guide/integration">Integration</Link> has the limits inside a shadow root and with other libraries' panels.</>}
            ko={<>shadow root 안에서 쓰거나 다른 라이브러리의 패널과 함께 쓸 때의 한계는 <Link href="#/guide/integration">연동</Link>에 있습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'The edge-case lab', ko: '예외 상황 랩' })}>
        <div className="guide">
          <p><L en={<>The gallery's <Link href={site('gallery', '#/lab')}>edge-case lab</Link> puts components in the states that break them most easily, and the browser tests run against it. If something looks wrong in your app, compare it there first. In the order of the page:</>}
            ko={<>갤러리의 <Link href={site('gallery', '#/lab')}>예외 상황 랩</Link>에는 컴포넌트가 가장 깨지기 쉬운 상태가 모여 있고, 브라우저 테스트도 이 페이지에서 실행합니다. 앱에서 이상한 점을 보면 먼저 여기와 비교해 보세요. 페이지에 나오는 순서대로입니다.</>} /></p>
          <GuideTable code={false} label={t({ en: 'Cases in the lab', ko: '랩의 사례' })}
            head={[t({ en: 'Case', ko: '사례' }), t({ en: 'What it checks', ko: '확인하는 것' }), t({ en: 'Issue', ko: '이슈' })]}
            rows={LAB.map(([name, what, issue]) => [t(name), t(what), issue ? <Link href={`${REPO}/issues/${issue}`}>#{issue}</Link> : '–'])} />
        </div>
      </Section>
    </Page>
  );
}
