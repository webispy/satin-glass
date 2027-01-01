import { Code, Link } from '@satin-glass/react';
import { GuideTable, Page, Section, Snippet } from '../shared';
import { L, useT, type Pair } from '../i18n';
import { useSite } from '../frame';
import { TouchSizesDemo } from './touch-sizes';

/* R-496: [part of a screen, what to set for each density, its height at regular, at compact]. The heights are those of
   one line of text, measured in the browser: docs/design-language.md 4 and 8.6 */
const PARTS: [Pair, Pair, Pair, Pair][] = [
  [{ en: 'Table', ko: '표' }, { en: 'DataTable: density', ko: 'DataTable: density' }, { en: 'rows from 44', ko: '행 44부터' }, { en: 'rows from 36', ko: '행 36부터' }],
  [{ en: 'Details as labels and values', ko: '라벨과 값으로 보여 주는 상세 정보' }, { en: 'KeyValueList: density', ko: 'KeyValueList: density' }, { en: 'rows from 44', ko: '행 44부터' }, { en: 'rows from 36', ko: '행 36부터' }],
  [{ en: 'List, or choices as rows', ko: '목록, 행으로 된 선택지' }, { en: 'List, ChoiceList: density', ko: 'List, ChoiceList: density' }, { en: 'rows from 52', ko: '행 52부터' }, { en: 'rows from 36; 42 with an icon tile, 50 with a subtitle', ko: '행 36부터. 아이콘 타일이 있으면 42, 부제목이 있으면 50' }],
  [{ en: 'Actions in a toolbar or a card', ko: '툴바나 카드의 동작' }, { en: 'Button, IconButton, SegmentedControl: size, md or sm', ko: 'Button, IconButton, SegmentedControl: size를 md 또는 sm으로' }, { en: '40', ko: '40' }, { en: '32', ko: '32' }],
  [{ en: 'A switch in a row', ko: '행 안의 스위치' }, { en: 'Switch: size, md or sm', ko: 'Switch: size를 md 또는 sm으로' }, { en: '30', ko: '30' }, { en: '24', ko: '24' }],
  [{ en: 'Nothing to show', ko: '빈 상태' }, { en: 'EmptyState: size, md or sm', ko: 'EmptyState: size를 md 또는 sm으로' }, { en: 'its content and more padding', ko: '내용과 넓은 여백' }, { en: 'its content and less padding', ko: '내용과 좁은 여백' }],
  [{ en: 'Filters', ko: '필터' }, { en: 'nothing: put them in a FilterBar, and give a Select variant="filter"', ko: '지정할 것 없음. FilterBar에 넣고, Select는 variant="filter"로' }, { en: '32', ko: '32' }, { en: '32', ko: '32' }],
  [{ en: 'Pages', ko: '페이지 이동' }, { en: 'nothing: Pagination has one height', ko: '지정할 것 없음. Pagination은 높이가 하나' }, { en: '32', ko: '32' }, { en: '32', ko: '32' }],
  [{ en: 'A form to fill in', ko: '입력하는 폼' }, { en: 'nothing: a field of one line has one height', ko: '지정할 것 없음. 한 줄 필드는 높이가 하나' }, { en: '44', ko: '44' }, { en: '44', ko: '44' }],
];

const CODE = `const density = 'compact';   // one value for the screen: 'regular' or 'compact'
const size = density === 'compact' ? 'sm' : 'md';

<List density={density}>…</List>
<Button size={size}>Add</Button>
<DataTable density={density} rows={rows} columns={columns} rowKey="id" aria-label="Items" />
<KeyValueList density={density} items={items} />`;

export function Density() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Density', ko: '밀도' })}
      intro={<L en="Two densities, regular and compact, for a whole screen: what to set on each part, so that two screens called compact are the same."
        ko="화면 전체에 쓰는 두 가지 밀도, regular와 compact입니다. compact라고 부르는 화면이 서로 달라지지 않도록, 부분마다 무엇을 지정할지 정리했습니다." />}>
      <Section title={t({ en: 'What to set', ko: '지정할 것' })}>
        <div className="guide">
          <p><L en={<>Heights are in px, for one line of text. Row heights are minimums: a column or a value that wraps makes its row taller.</>}
            ko={<>높이는 텍스트가 한 줄일 때의 px 값입니다. 행 높이는 최솟값이라, 열이나 값의 텍스트가 줄바꿈되면 더 높아집니다.</>} /></p>
          <GuideTable label={t({ en: 'What to set for each density', ko: '밀도마다 지정할 것' })} code={false}
            head={[t({ en: 'Part of the screen', ko: '화면의 부분' }), t({ en: 'Set', ko: '지정할 것' }), 'regular', 'compact']}
            rows={PARTS.map(([part, ...cells]) => [t(part), ...cells.map((c) => t(c))])} />
          <p><L en={<>There is no setting for the whole app. Hold one value and pass it down; <Code>size</Code> follows from it. The gallery's <Link href={site('gallery', '#/density')}>Density</Link> page is a screen built this way.</>}
            ko={<>앱 전체에 한 번에 적용하는 설정은 없습니다. 값을 하나 정해 각 컴포넌트에 넘기고, <Code>size</Code>는 그 값에서 정하세요. 갤러리의 <Link href={site('gallery', '#/density')}>밀도</Link> 페이지가 이렇게 만든 화면입니다.</>} /></p>
          <Snippet>{CODE}</Snippet>
        </div>
      </Section>
      <Section title={t({ en: 'Choosing', ko: '고르는 기준' })}>
        <div className="guide">
          <ul>
            <li><L en="Use regular unless people compare many rows at a time. Compact is for that: monitoring, stock, orders, logs."
              ko="기본은 regular입니다. compact는 모니터링, 재고, 주문, 로그처럼 많은 행을 한눈에 비교하는 화면에 쓰세요." /></li>
            <li><L en="Choose for a region, not for a component. A table, the list beside it and the details it opens are one region and share a density; the page's header, or a settings page in the same app, can be regular."
              ko="컴포넌트가 아니라 영역마다 정하세요. 표, 옆의 목록, 표에서 여는 상세 정보는 한 영역이므로 밀도가 같아야 합니다. 페이지 헤더나 같은 앱의 설정 페이지는 regular여도 됩니다." /></li>
          </ul>
        </div>
      </Section>
      <Section title={t({ en: 'Touch screens', ko: '터치 화면' })}>
        <div className="guide">
          <p><L en={<>By default the heights above are the same on a touch screen. An app used on phones can ask for larger controls with the theme's <Code>touchSizes</Code>: <Code>'auto'</Code> on a touch screen, <Code>'on'</Code> everywhere. <Code>sm</Code> goes from 32 to 40, <Code>md</Code> from 40 to 44 and <Code>lg</Code> from 48 to 52, and chips, filters, pill tabs and page buttons follow <Code>sm</Code>.</>}
            ko={<>기본으로는 터치 화면에서도 위의 높이가 그대로입니다. 휴대폰에서 쓰는 앱은 테마의 <Code>touchSizes</Code>로 컨트롤을 키울 수 있습니다. <Code>'auto'</Code>는 터치 화면에서만, <Code>'on'</Code>은 항상 키웁니다. <Code>sm</Code>은 32에서 40, <Code>md</Code>는 40에서 44, <Code>lg</Code>는 48에서 52가 되고, 칩과 필터, 알약 모양 탭, 페이지 버튼은 <Code>sm</Code>을 따릅니다.</>} /></p>
          <Snippet>{`<ThemeProvider theme={createTheme({ touchSizes: 'auto' })}>{/* the app */}</ThemeProvider>`}</Snippet>
          <p><L en={<>It does not make every target 44 px. Rows with <Code>density="compact"</Code> keep 32 px controls, so use regular rows where people tap. Checkboxes, switches and calendar days look the same, and the <Code>Composer</Code> has touch sizes of its own.</>}
            ko={<>모든 누르는 영역이 44px이 되는 것은 아닙니다. <Code>density="compact"</Code>인 행의 컨트롤은 32px 그대로이므로, 손가락으로 누르는 화면에는 regular 행을 쓰세요. 체크박스, 스위치, 달력의 날짜는 모양이 그대로이고, <Code>Composer</Code>는 터치용 크기를 따로 갖고 있습니다.</>} /></p>
        </div>
        <TouchSizesDemo />
      </Section>
      <Section title={t({ en: 'Fields', ko: '필드' })}>
        <div className="guide">
          <p><L en={<>A field with a label, help text and an error is something to fill in, so it keeps its height on a compact screen. Put it in the details, a <Code>Drawer</Code> or a <Code>Sheet</Code>, not in a table's cell: a 44 px field makes every compact row taller. There is no smaller field for editing in place.</>}
            ko={<>라벨, 도움말, 오류 문구가 있는 필드는 입력하는 곳이므로 compact 화면에서도 높이가 그대로입니다. 표의 셀이 아니라 상세 정보, <Code>Drawer</Code>, <Code>Sheet</Code>에 두세요. 44px 필드를 셀에 넣으면 compact 행이 모두 높아집니다. 셀에서 바로 편집하는 용도의 작은 필드는 없습니다.</>} /></p>
          <p><L en={<>In a <Code>FilterBar</Code>, a <Code>SearchField</Code>, a <Code>Combobox</Code> and a <Code>SegmentedControl</Code> become 32 px without an option. A <Code>Select</Code> needs <Code>variant="filter"</Code>: the default field stays at 44 px.</>}
            ko={<><Code>FilterBar</Code> 안에서 <Code>SearchField</Code>, <Code>Combobox</Code>, <Code>SegmentedControl</Code>은 저절로 32px이 됩니다. <Code>Select</Code>는 <Code>variant="filter"</Code>를 지정해야 합니다. 기본 필드 모양은 44px 그대로입니다.</>} /></p>
        </div>
      </Section>
    </Page>
  );
}
