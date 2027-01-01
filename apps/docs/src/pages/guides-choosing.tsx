import { Code, Link } from '@satin-glass/react';
import { GuideTable, Page, Section } from '../shared';
import { L, useT, type Pair } from '../i18n';
import { useSite } from '../frame';

/* [component, what it suits, what shows before a choice is made, several at once], from the least room to the most
   options: docs/design-language.md 8.2 and 8.6, and what each component does (its entry in the reference) */
const CHOICES: [string, Pair, Pair, Pair][] = [
  ['SegmentedControl', { en: 'switching a view or a mode, by short labels', ko: '짧은 라벨로 화면이나 모드를 바꿀 때' }, { en: 'every option on one line; what does not fit scrolls', ko: '모든 선택지를 한 줄에. 넘치면 스크롤' }, { en: 'no; it starts with one chosen', ko: '안 됨. 처음부터 하나가 선택됨' }],
  ['ChipGroup', { en: 'short values in a form or a filter, where none may be chosen yet', ko: '폼이나 필터의 짧은 값. 아직 고르지 않은 상태도 가능' }, { en: 'every option, wrapping over lines', ko: '모든 선택지를 여러 줄에 걸쳐' }, { en: 'no; use separate Chips that turn on and off', ko: '안 됨. 켜고 끄는 Chip을 따로 씀' }],
  ['RadioGroup', { en: 'a form question whose options need a sentence each', ko: '선택지마다 설명이 필요한 폼 질문' }, { en: 'every option, with a line under each', ko: '모든 선택지와 그 아래 설명' }, { en: 'no; use Checkboxes', ko: '안 됨. Checkbox를 씀' }],
  ['ChoiceList', { en: 'a settings screen: rows with an icon, a description or a detail at the end', ko: '설정 화면. 아이콘, 설명, 끝에 붙는 짧은 정보가 있는 행' }, { en: 'every option, as rows or cells', ko: '모든 선택지를 행이나 셀로' }, { en: 'yes, with multiple', ko: '됨(multiple)' }],
  ['Select', { en: 'more options than there is room to show, all known to the user', ko: '다 보여 줄 자리가 없고, 사용자가 무엇이 있는지 아는 선택지' }, { en: 'the chosen one, or a placeholder', ko: '고른 값, 없으면 플레이스홀더' }, { en: 'no', ko: '안 됨' }],
  ['Select variant="filter"', { en: 'one criterion in a toolbar or a FilterBar', ko: '툴바나 FilterBar의 조건 하나' }, { en: 'the chosen value in a pill, after its label if it has one', ko: '알약 모양 버튼에 고른 값, 라벨이 있으면 그 뒤에' }, { en: 'no', ko: '안 됨' }],
  ['Combobox', { en: 'too many options to look through, or ones a server searches: type to narrow them', ko: '훑어보기에 너무 많거나 서버에서 검색하는 선택지. 입력해서 좁힘' }, { en: 'the chosen one; with multiple, a chip for each, or their number where the chips do not fit', ko: '고른 값. multiple이면 값마다 칩, 칩이 다 들어가지 않으면 개수' }, { en: 'yes, with multiple', ko: '됨(multiple)' }],
  ['Wheel', { en: 'a step in an ordered run, such as an hour or a size, where the neighbours help', ko: '시각이나 크기처럼 순서가 있고 앞뒤 값을 함께 보면 좋은 값' }, { en: 'the chosen one and those beside it', ko: '고른 값과 그 앞뒤' }, { en: 'no', ko: '안 됨' }],
  ['MenuRadioGroup', { en: 'a setting that belongs to a button, such as a sort order', ko: '정렬 순서처럼 버튼에 딸린 설정' }, { en: 'nothing until the menu opens: show the choice on the button', ko: '메뉴를 열기 전에는 안 보임. 고른 값을 버튼에 표시' }, { en: 'no; use MenuItems with checked, outside the group', ko: '안 됨. 그룹 밖에서 checked를 지정한 MenuItem을 씀' }],
];

/* [component, what it is for, modal, its size, on a phone] */
const SURFACES: [string, Pair, Pair, Pair, Pair][] = [
  ['Tooltip', { en: 'a few words about a control', ko: '컨트롤에 대한 짧은 설명' }, { en: 'no; never takes the focus', ko: '아니요. 포커스를 받지 않음' }, { en: 'its text, up to 300 px', ko: '텍스트 크기, 최대 300px' }, { en: 'does not open by touch: put nothing there that is needed', ko: '터치로 열리지 않으므로 꼭 필요한 정보는 넣지 않음' }],
  ['HoverCard', { en: 'more about its trigger; may hold links and buttons', ko: '트리거에 대한 자세한 정보. 링크와 버튼도 가능' }, { en: 'no', ko: '아니요' }, { en: 'its content, up to 340 px, or width', ko: '내용 크기, 최대 340px. 또는 width' }, { en: 'opens by a press when its trigger is a button; a link is followed instead', ko: '트리거가 버튼이면 누를 때 열림. 링크면 이동' }],
  ['Menu', { en: 'what can be done here: a list of actions', ko: '여기서 할 수 있는 동작 목록' }, { en: 'no, but it takes the focus', ko: '아니요. 포커스는 받음' }, { en: '220 to 320 px', ko: '220~320px' }, { en: 'the same, beside its button', ko: '같음. 버튼 옆에 열림' }],
  ['Popover', { en: 'a few controls or details beside what they belong to', ko: '대상 옆에 두는 컨트롤 몇 개나 상세 정보' }, { en: 'no, but it takes the focus', ko: '아니요. 포커스는 받음' }, { en: 'its content, up to 340 px, or width', ko: '내용 크기, 최대 340px. 또는 width' }, { en: 'the same; never wider than the screen less 24 px', ko: '같음. 화면 폭보다 24px 이상 좁음' }],
  ['Dialog', { en: 'a question to answer, or a message that stops the work', ko: '답해야 하는 질문이나 작업을 멈추는 메시지' }, { en: 'yes', ko: '예' }, { en: 'up to 360 px, in the middle', ko: '최대 360px, 화면 가운데' }, { en: 'the same', ko: '같음' }],
  ['ActionSheet', { en: 'actions to choose from, with a line that says what the choice is about', ko: '무엇에 대한 선택인지 알려 주는 문구와 동작 목록' }, { en: 'yes', ko: '예' }, { en: 'up to 440 px, at the bottom; in the middle on a screen 900 px or wider', ko: '최대 440px, 화면 아래. 폭이 900px 이상인 화면에서는 가운데' }, { en: 'the screen’s width less its margins; its Cancel row or a press outside closes it, not a drag', ko: '여백을 뺀 화면 폭. 취소 행이나 바깥을 눌러 닫고, 끌어서는 닫지 못함' }],
  ['Sheet', { en: 'something to read or fill in, then come back from', ko: '읽거나 입력하고 돌아오는 내용' }, { en: 'yes', ko: '예' }, { en: 'up to 640 px, from the bottom; in the middle on a screen 900 px or wider, unless adaptive is off', ko: '최대 640px, 아래에서 올라옴. 폭이 900px 이상인 화면에서는 adaptive를 끄지 않으면 가운데' }, { en: 'the screen’s width less its margins; drag its grabber or header down to close, unless dismissible is off', ko: '여백을 뺀 화면 폭. dismissible을 끄지 않으면 손잡이나 헤더를 아래로 끌어 닫음' }],
  ['Drawer', { en: 'a panel beside the page, such as details or filters; from the top or bottom, a tool such as a console', ko: '상세 정보나 필터처럼 페이지 옆에 두는 패널. 위나 아래에서는 콘솔 같은 도구' }, { en: 'yes', ko: '예' }, { en: '360 px wide, or width; from the top or bottom, the full width and half the screen, or height', ko: '폭 360px 또는 width. 위아래에서는 화면 폭에 높이 절반 또는 height' }, { en: 'never wider than the screen less its margins, and as wide as that where less than 44 px of page would show beside it; drag it towards its edge to close, unless dismissible is off', ko: '여백을 뺀 화면 폭을 넘지 않고, 옆에 남는 페이지가 44px보다 좁으면 그 폭까지 넓어짐. dismissible을 끄지 않으면 나온 가장자리 쪽으로 끌어 닫음' }],
  ['Toast', { en: 'the result of what was just done, which may be missed', ko: '방금 한 일의 결과. 놓쳐도 되는 것' }, { en: 'no', ko: '아니요' }, { en: 'up to 400 px, at the top or bottom; leaves after 4 s, or its duration, and stays if it has an action and no duration', ko: '최대 400px, 위나 아래. 4초나 duration이 지나면 사라지고, 동작 버튼이 있고 duration이 없으면 남음' }, { en: 'the screen’s width less its margins; swipe it towards the nearest edge to close', ko: '여백을 뺀 화면 폭. 가까운 가장자리 쪽으로 쓸어 닫음' }],
  ['Banner', { en: 'something true of the page until it is dealt with', ko: '해결할 때까지 페이지에 계속 표시하는 내용' }, { en: 'no; part of the page', ko: '아니요. 페이지의 일부' }, { en: 'the width of its place', ko: '놓인 자리의 폭' }, { en: 'the same', ko: '같음' }],
];

/* R-512: [what an app may look for, what to do instead]. A part that is added leaves this list in the same change */
const ABSENT: [Pair, Pair][] = [
  [{ en: 'A file picker or a drop zone, outside the Composer', ko: 'Composer 밖에서 쓰는 파일 선택기나 드롭 영역' },
    { en: 'A Button that opens your own hidden file input, and an AttachmentCard for each file. Handle dropped files in the app.', ko: 'Button으로 앱에 숨겨 둔 파일 input을 열고, 파일마다 AttachmentCard를 보여 주세요. 끌어다 놓은 파일은 앱에서 처리합니다.' }],
  [{ en: 'Changing a toast that is already shown ("Saving…", then "Saved")', ko: '이미 표시된 토스트의 내용 바꾸기("저장 중…"에서 "저장됨"으로)' },
    { en: 'Show the progress where the work was started, with loading on its Button, and show a toast with the result.', ko: '진행 상태는 Button의 loading으로 작업을 시작한 곳에 표시하고, 끝나면 결과만 토스트로 알리세요.' }],
  [{ en: 'A DataTable column that stays in view at the end', ko: 'DataTable의 뒤쪽에 고정된 열' },
    { en: 'Leading columns can stay (sticky). Put row actions in one of them, or in the row’s details.', ko: '앞쪽 열만 고정할 수 있습니다(sticky). 행의 동작은 고정된 앞쪽 열이나 펼친 상세 정보에 두세요.' }],
  [{ en: 'A filter, pagination or "load more" built into DataTable', ko: 'DataTable에 내장된 필터, 페이지네이션, 더 불러오기' },
    { en: 'A FilterBar above the table and a Pagination or a Button below it; the app passes the rows to show.', ko: '표 위에 FilterBar를, 아래에 Pagination이나 Button을 두고, 보여 줄 행은 앱에서 넘기세요.' }],
  [{ en: 'A Sidebar that turns into a drawer on a phone', ko: '휴대폰에서 드로어로 바뀌는 Sidebar' },
    { en: 'Below a width you choose, leave the Sidebar out and put the same items in a Drawer that a button in the AppBar opens.', ko: '정한 폭보다 좁으면 Sidebar를 빼고, AppBar의 버튼으로 여는 Drawer에 같은 항목을 넣으세요.' }],
  [{ en: 'A step indicator for a wizard', ko: '여러 단계로 된 입력 화면의 단계 표시' },
    { en: 'A heading that says "Step 2 of 4", with a Progress if it helps.', ko: '"4단계 중 2단계"처럼 제목에 적고, 필요하면 Progress를 함께 쓰세요.' }],
  [{ en: 'A wrapper that gives a control of your own a label and help text', ko: '직접 만든 컨트롤에 라벨과 도움말을 붙이는 래퍼' },
    { en: 'Your own visible label, tied by a label element (aria-labelledby for a custom widget), and aria-describedby for the help text. Style both with the tokens.', ko: '라벨은 label 요소로(직접 만든 위젯이면 aria-labelledby로), 도움말은 aria-describedby로 연결하고, 모양은 토큰으로 맞추세요.' }],
  [{ en: 'A Markdown renderer', ko: '마크다운 렌더러' },
    { en: 'Render Markdown with a library of your choice, inside Prose. (The a2ui package reads a small part of Markdown in its Text.)', ko: '원하는 라이브러리로 렌더링해 Prose 안에 넣으세요. (a2ui 패키지의 Text는 마크다운 문법 일부를 읽습니다.)' }],
];

export function Choosing() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Choosing a component', ko: '컴포넌트 고르기' })}
      intro={<L en="Several components can hold a choice, and several can appear over a page. These two tables compare them by what the user sees and can do."
        ko="선택을 받는 컴포넌트도, 페이지 위에 나타나는 컴포넌트도 여럿입니다. 사용자가 무엇을 보고 무엇을 할 수 있는지로 비교한 표입니다." />}>
      <Section title={t({ en: 'A choice', ko: '선택' })}>
        <div className="guide">
          <p><L en={<>For one thing that is on or off, use a <Code>Switch</Code> where it takes effect at once and a <Code>Checkbox</Code> where a form is submitted. For a date, a time or weekdays, use the pickers made for them. For one or more choices from a list, go down this table: the components at the top show every choice at once; further down, they can hold more.</>}
            ko={<>켜고 끄는 것 하나라면, 바로 적용될 때는 <Code>Switch</Code>를, 폼으로 제출할 때는 <Code>Checkbox</Code>를 씁니다. 날짜, 시간, 요일에는 전용 선택기가 있습니다. 목록에서 하나 이상을 고른다면 이 표를 위에서부터 보세요. 위쪽은 모든 선택지가 보이는 컴포넌트이고, 아래로 갈수록 선택지가 많아도 됩니다.</>} /></p>
          <GuideTable label={t({ en: 'Controls for a choice', ko: '선택에 쓰는 컴포넌트' })}
            head={[t({ en: 'Component', ko: '컴포넌트' }), t({ en: 'Suits', ko: '알맞은 곳' }), t({ en: 'What is in view', ko: '보이는 것' }), t({ en: 'Several at once', ko: '여러 개 선택' })]}
            rows={CHOICES.map(([name, ...cells]) => [name, ...cells.map((c) => t(c))])} />
          <p><L en={<>There is no fixed number of options at which to change component. Ask whether they all fit where the control goes, in every language you support, and on a phone. When they do, showing them saves a press; when they do not, use a <Code>Select</Code>, and a <Code>Combobox</Code> once typing is quicker than looking.</>}
            ko={<>선택지가 몇 개를 넘으면 바꾸라는 기준은 없습니다. 지원하는 모든 언어와 휴대폰 화면에서 그 자리에 다 들어가는지 보세요. 다 들어가면 모두 보여 주는 편이 누르는 횟수를 한 번 줄입니다. 들어가지 않으면 <Code>Select</Code>를, 훑어보기보다 입력이 빠를 만큼 많으면 <Code>Combobox</Code>를 쓰세요.</>} /></p>
          <p><L en={<>In a plain form, <Code>SegmentedControl</Code>, <Code>ChoiceList</Code> and <Code>Wheel</Code> add nothing to the form's data; <Link href="#/guide/forms">Forms</Link> lists what each field sends. All of these are on the gallery's <Link href={site('gallery', '#/selection')}>Selection</Link>, <Link href={site('gallery', '#/inputs')}>Inputs</Link> and <Link href={site('gallery', '#/overlays')}>Overlays</Link> (menus) pages.</>}
            ko={<>일반 폼에서 <Code>SegmentedControl</Code>, <Code>ChoiceList</Code>, <Code>Wheel</Code>은 폼 데이터에 값을 넣지 않습니다. 필드마다 보내는 값은 <Link href="#/guide/forms">폼</Link>에 있습니다. 동작하는 모습은 갤러리의 <Link href={site('gallery', '#/selection')}>선택</Link>, <Link href={site('gallery', '#/inputs')}>입력</Link>, <Link href={site('gallery', '#/overlays')}>오버레이</Link>(메뉴) 페이지에서 볼 수 있습니다.</>} /></p>
        </div>
      </Section>

      <Section title={t({ en: 'Something that appears', ko: '나타나는 것' })}>
        <div className="guide">
          <p><L en="First decide whether the user has to deal with it before going on. A modal surface covers the page, keeps the focus and has to be closed; the others leave the page in use."
            ko="먼저 사용자가 이 내용을 처리해야만 작업을 계속할 수 있는지 정하세요. 모달은 페이지를 덮고 포커스를 안에 가두며, 닫아야 페이지로 돌아갈 수 있습니다. 나머지는 떠 있는 동안에도 페이지를 쓸 수 있습니다." /></p>
          <GuideTable label={t({ en: 'Surfaces that appear', ko: '나타나는 컴포넌트 비교' })}
            head={[t({ en: 'Component', ko: '컴포넌트' }), t({ en: 'For', ko: '쓰임' }), t({ en: 'Modal', ko: '모달' }), t({ en: 'Size', ko: '크기' }), t({ en: 'On a phone', ko: '휴대폰에서' })]}
            rows={SURFACES.map(([name, ...cells]) => [name, ...cells.map((c) => t(c))])} />
          <ul>
            <li><L en={<>To confirm an action that cannot be undone, use a <Code>Dialog</Code> with <Code>role="alertdialog"</Code>, and leave <Code>dismissible</Code> off so that a press outside does not close it.</>}
              ko={<>되돌릴 수 없는 일을 확인받을 때는 <Code>role="alertdialog"</Code>를 지정한 <Code>Dialog</Code>를 쓰고, 바깥을 눌러 닫히지 않도록 <Code>dismissible</Code>은 켜지 마세요.</>} /></li>
            <li><L en={<>For a few short actions that belong to a button, use a <Code>Menu</Code>, which opens beside the button. An <Code>ActionSheet</Code> opens in the middle of a wide window, or at the bottom of a narrow one, so it can be far from the button or cover it.</>}
              ko={<>버튼에 딸린 짧은 동작 몇 개에는 버튼 옆에 열리는 <Code>Menu</Code>를 쓰세요. <Code>ActionSheet</Code>는 넓은 창에서는 가운데에, 좁은 창에서는 아래쪽에 열리므로 버튼에서 멀리 떨어지거나 버튼을 가릴 수 있습니다.</>} /></li>
            <li><L en={<>A toast's action must be reachable another way if you give it a <Code>duration</Code>: someone may not get to it in time.</>}
              ko={<>동작 버튼이 있는 토스트에 <Code>duration</Code>을 주었다면 그 동작을 다른 곳에서도 할 수 있어야 합니다. 시간 안에 누르지 못할 수도 있습니다.</>} /></li>
            <li><L en={<>These are on the gallery's <Link href={site('gallery', '#/overlays')}>Overlays</Link> and <Link href={site('gallery', '#/feedback')}>Status and feedback</Link> pages.</>}
              ko={<>모두 갤러리의 <Link href={site('gallery', '#/overlays')}>오버레이</Link>와 <Link href={site('gallery', '#/feedback')}>상태와 피드백</Link> 페이지에 있습니다.</>} /></li>
          </ul>
        </div>
      </Section>

      <Section title={t({ en: 'Not included', ko: '없는 것과 대안' })}>
        <div className="guide">
          <p><L en="The library does not have these parts. Here is what to do instead."
            ko="라이브러리에 없는 기능입니다. 대신 쓸 수 있는 방법을 함께 적었습니다." /></p>
          <GuideTable label={t({ en: 'What is not included', ko: '라이브러리에 없는 기능' })}
            head={[t({ en: 'Looking for', ko: '찾는 것' }), t({ en: 'Do this instead', ko: '대안' })]}
            rows={ABSENT.map(([what, instead]) => [t(what), t(instead)])} code={false} />
        </div>
      </Section>
    </Page>
  );
}
