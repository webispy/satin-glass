/* The gallery's first page (gallery/, #/overview): every page of demos by group, each with what it shows. */
import { Link, List, ListItem } from '@satin-glass/react';
import { ROUTES, GROUPS, type GroupId } from '../routes';
import { Page, Section } from '../shared';
import { useT, type Pair } from '../i18n';
import { useSite } from '../frame';

const ABOUT: Record<string, Pair> = {
  material: { en: 'The glass, its blur and light, and where it may be used.', ko: '유리와 블러, 빛, 그리고 유리를 쓰는 자리.' },
  colors: { en: 'The palette and semantic colours, with their contrast.', ko: '팔레트와 시맨틱 컬러, 각각의 대비.' },
  type: { en: 'Text styles, links, code and long-form prose.', ko: '글자 스타일, 링크, 코드, 긴 글.' },
  motion: { en: 'The five springs and the three motion personalities.', ko: '다섯 가지 스프링과 세 가지 모션 성격.' },
  buttons: { en: 'Buttons, icon buttons and groups.', ko: '버튼, 아이콘 버튼, 버튼 그룹.' },
  inputs: { en: 'Text and number fields, search, switches, sliders, segments and chips.', ko: '텍스트·숫자 필드, 검색, 스위치, 슬라이더, 세그먼트, 칩.' },
  selection: { en: 'Checkboxes, radios, selects, comboboxes, dates and times.', ko: '체크박스, 라디오, 셀렉트, 콤보박스, 날짜와 시간.' },
  navigation: { en: 'Tab bars, tabs, pagination, app bars and sidebars.', ko: '탭 바, 탭, 페이지네이션, 앱 바, 사이드바.' },
  lists: { en: 'Lists, cards, avatars, badges and progress.', ko: '목록, 카드, 아바타, 배지, 진행 표시.' },
  feedback: { en: 'Tags, banners, empty states, tooltips and streaming status.', ko: '태그, 배너, 빈 상태, 툴팁, 스트리밍 상태.' },
  conversation: { en: 'Messages, the message list and the composer.', ko: '메시지, 메시지 목록, 메시지 입력란.' },
  overlays: { en: 'Menus, popovers, dialogs, sheets, drawers and toasts.', ko: '메뉴, 팝오버, 대화상자, 시트, 드로어, 토스트.' },
  display: { en: 'App bars, breadcrumbs, timelines, accordions and media.', ko: '앱 바, 브레드크럼, 타임라인, 아코디언, 미디어.' },
  table: { en: 'The data table: sorting, selection, columns and filters.', ko: '데이터 표: 정렬, 선택, 열, 필터.' },
  charts: { en: 'Stats, meters and charts.', ko: '지표, 미터, 차트.' },
  showcase: { en: 'A phone app built from the components.', ko: '컴포넌트로 만든 휴대폰 앱.' },
  dashboard: { en: 'A dashboard built from the components.', ko: '컴포넌트로 만든 대시보드.' },
  evaluation: { en: 'A model evaluation report.', ko: '모델 평가 보고서.' },
  'conversation-example': { en: 'A chat with an assistant, end to end.', ko: '어시스턴트와 나누는 대화 전체.' },
  form: { en: 'A workshop sign-up form, and the data it sends.', ko: '워크숍 신청 폼과 폼이 보내는 데이터.' },
  density: { en: 'A stockroom screen, regular and compact.', ko: '두 가지 밀도로 보는 자재 관리 화면.' },
  states: { en: 'A table and a conversation, from first load to failure and result.', ko: '첫 로딩부터 실패와 결과까지, 표와 대화의 상태.' },
  workspace: { en: 'An agent’s conversations, with its plan and log beside them.', ko: '에이전트와 나누는 대화, 그 옆의 작업 계획과 로그.' },
  lab: { en: 'Edge cases: long text, empty data, odd sizes.', ko: '예외 상황: 긴 글, 빈 데이터, 특이한 크기.' },
  a2ui: { en: 'Interfaces described by an agent (experimental).', ko: '에이전트가 기술한 화면(실험).' },
};
const GROUP_ORDER: GroupId[] = ['foundations', 'components', 'data', 'examples'];

export function GalleryHome() {
  const t = useT(), site = useSite();
  return (
    <Page title={t({ en: 'Gallery', ko: '갤러리' })} intro={<>
      {t({ en: 'Every component working, in demos you can try, with the code to use them. Each demo section links to the component’s options and spec in the ', ko: '모든 컴포넌트를 직접 만져 볼 수 있는 데모와 쓰는 코드로 보여 줍니다. 데모 섹션마다 그 컴포넌트의 옵션과 명세가 있는 ' })}
      <Link href={site('reference')}>{t({ en: 'reference', ko: '레퍼런스' })}</Link>{t({ en: '.', ko: '로 가는 링크가 있습니다.' })}
    </>}>
      {GROUP_ORDER.map((g) => (
        <Section key={g} title={t(GROUPS[g])}>
          <List className="specs__list about-list">
            {ROUTES.filter((r) => r.group === g).map((r) => (
              <ListItem key={r.id} href={`#/${r.id}`} chevron leading={<r.icon aria-hidden="true" />} title={t(r.label)} subtitle={ABOUT[r.id] ? t(ABOUT[r.id]) : undefined} />
            ))}
          </List>
        </Section>
      ))}
    </Page>
  );
}
