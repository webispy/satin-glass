import { useEffect, useRef, useState } from 'react';
import {
  ActionSheet, AppBar, Avatar, AvatarGroup, Badge, Drawer, Select, BadgeAnchor, StatusDot, Button, ButtonGroup, Card, CardBody, CardMedia, Chip, ChipGroup, ContextMenu, Dialog, Glass,
  Checkbox, ChoiceList, IconButton, List, ListItem, ListSection, Menu, MenuItem, MenuRadioGroup, MenuSeparator, NavigationPage, NavigationStack, PageControl, Pagination, Popover, Progress, SearchField,
  ScrollFade, SegmentedControl, Container, Grid, GridItem, Sheet, Sidebar, SidebarItem, SidebarSection, Slider, Spinner, Stack, Stepper, Switch, Tab, TabBar, TabBarAction,
  StatusBar, StatusItem, StatusButton, Tabs, Text, TextField, Timeline, TimelineItem, useNavigation, useToast, NumberField, KeyValueList, Tag, AttachmentCard, MediaViewer, Code,
} from '@satin-glass/react';
import {
  Bell, Bike, Bookmark, Car, ChevronLeft, Copy, Download, Footprints, Heart, Home, Map, MoreHorizontal, Moon, Pencil, Plus, Search,
  Settings, Share, Star, Trash2, User, Wifi, Bot, Cpu, Sun, Monitor, Lock, KeyRound, Smartphone, Laptop, ShieldCheck, Mail, Plane, MapPin, Compass, Info, ShoppingBag, Package, MessageSquare, BarChart3,
} from 'lucide-react';
import { Demo, Page, Photo, Section, Usage, photoSrc } from '../shared';
import { L, useT } from '../i18n';
import { PixelFolder, PixelHeart, PixelKey, PixelLockBadge } from '../pixel-icons';
import ButtonsVariants from '../examples/buttons-variants';
import buttonsVariantsSrc from '../examples/buttons-variants?raw';
import ButtonsIcon from '../examples/buttons-icon';
import buttonsIconSrc from '../examples/buttons-icon?raw';
import InputsTextField from '../examples/inputs-textfield';
import inputsTextFieldSrc from '../examples/inputs-textfield?raw';
import InputsNumber from '../examples/inputs-number';
import inputsNumberSrc from '../examples/inputs-number?raw';
import InputsControls from '../examples/inputs-controls';
import inputsControlsSrc from '../examples/inputs-controls?raw';
import InputsSegmented from '../examples/inputs-segmented';
import inputsSegmentedSrc from '../examples/inputs-segmented?raw';
import NavigationTabBar from '../examples/navigation-tabbar';
import navigationTabBarSrc from '../examples/navigation-tabbar?raw';
import NavigationSidebar from '../examples/navigation-sidebar';
import navigationSidebarSrc from '../examples/navigation-sidebar?raw';
import NavigationTabs from '../examples/navigation-tabs';
import navigationTabsSrc from '../examples/navigation-tabs?raw';
import NavigationPagination from '../examples/navigation-pagination';
import navigationPaginationSrc from '../examples/navigation-pagination?raw';
import ListsSettings from '../examples/lists-settings';
import listsSettingsSrc from '../examples/lists-settings?raw';
import ListsCard from '../examples/lists-card';
import listsCardSrc from '../examples/lists-card?raw';
import ListsSteps from '../examples/lists-steps';
import listsStepsSrc from '../examples/lists-steps?raw';
import ListsKeyValue from '../examples/lists-key-value';
import listsKeyValueSrc from '../examples/lists-key-value?raw';
import ListsAttachment from '../examples/lists-attachment';
import listsAttachmentSrc from '../examples/lists-attachment?raw';
import ListsAvatarGroup from '../examples/lists-avatar-group';
import listsAvatarGroupSrc from '../examples/lists-avatar-group?raw';
import ListsGrid from '../examples/lists-grid';
import listsGridSrc from '../examples/lists-grid?raw';
import OverlaysMenu from '../examples/overlays-menu';
import overlaysMenuSrc from '../examples/overlays-menu?raw';
import OverlaysDialog from '../examples/overlays-dialog';
import overlaysDialogSrc from '../examples/overlays-dialog?raw';
import OverlaysDrawer from '../examples/overlays-drawer';
import overlaysDrawerSrc from '../examples/overlays-drawer?raw';
import OverlaysToast from '../examples/overlays-toast';
import overlaysToastSrc from '../examples/overlays-toast?raw';
import NavigationAppBar from '../examples/navigation-app-bar';
import navigationAppBarSrc from '../examples/navigation-app-bar?raw';
import NavigationStatusBar from '../examples/navigation-status-bar';
import navigationStatusBarSrc from '../examples/navigation-status-bar?raw';
import NavigationScrollFade from '../examples/navigation-scroll-fade';
import navigationScrollFadeSrc from '../examples/navigation-scroll-fade?raw';
import OverlaysActionSheet from '../examples/overlays-action-sheet';
import overlaysActionSheetSrc from '../examples/overlays-action-sheet?raw';
import OverlaysSheet from '../examples/overlays-sheet';
import overlaysSheetSrc from '../examples/overlays-sheet?raw';
import OverlaysContextMenu from '../examples/overlays-context-menu';
import overlaysContextMenuSrc from '../examples/overlays-context-menu?raw';

/* ================================================================================================ Buttons */
export function Buttons() {
  const t = useT();
  const [loading, setLoading] = useState(false);
  const [details, setDetails] = useState(true), [saved, setSaved] = useState(false), [follow, setFollow] = useState(true);
  return (
    <Page title={t({ en: 'Buttons', ko: '버튼' })} intro={<L
      en="Filled, tinted (the default), glass, plain and neutral. A button sinks slightly when pressed; a glass button also gathers light where a mouse or pen presses."
      ko="채움(filled) · 틴트(tinted, 기본) · 유리(glass) · 평면(plain) · 중립(neutral). 누르면 살짝 들어가고, 유리 버튼은 마우스·펜으로 누르면 그 자리에 빛이 모입니다." />}>
      <Section id="variants" refs={['Button']} title={t({ en: 'Variants', ko: '변형' })}>
        <Demo>
          <Button variant="filled">{t({ en: 'Continue', ko: '계속' })}</Button>
          <Button>{t({ en: 'Save', ko: '저장' })}</Button>
          <Button variant="glass">{t({ en: 'Share', ko: '공유' })}</Button>
          <Button variant="plain">{t({ en: 'Cancel', ko: '취소' })}</Button>
          <Button variant="neutral">{t({ en: 'Archive', ko: '보관' })}</Button>
          {/* a pair stays together where the row wraps */}
          <Stack direction="row" gap={4}>
            <Button variant="filled" tone="danger" startIcon={<Trash2 />}>{t({ en: 'Delete', ko: '삭제' })}</Button>
            <Button variant="tinted" tone="danger">{t({ en: 'Reset', ko: '초기화' })}</Button>
          </Stack>
        </Demo>
        <Usage title={t({ en: 'Usage: buttons', ko: '사용법: 버튼' })} example={ButtonsVariants} code={buttonsVariantsSrc} />
      </Section>
      <Section id="sizes-and-states" title={t({ en: 'Sizes and states', ko: '크기와 상태' })}>
        <Demo>
          <Stack direction="row" gap={4} align="center" wrap>
            <Button size="sm" variant="filled">{t({ en: 'Small', ko: '작게' })}</Button>
            <Button variant="filled">{t({ en: 'Medium', ko: '보통' })}</Button>
            <Button size="lg" variant="filled" data-case="large">{t({ en: 'Large', ko: '크게' })}</Button>
          </Stack>
          <Stack direction="row" gap={4} align="center" wrap>
            <Button variant="filled" data-case="download" loading={loading} onClick={() => { setLoading(true); setTimeout(() => setLoading(false), 1500); }}>{t({ en: 'Download', ko: '다운로드' })}</Button>
            <Button variant="filled" disabled>{t({ en: 'Disabled', ko: '비활성' })}</Button>
            <Button variant="tinted" data-case="add" startIcon={<Plus />} shape="round">{t({ en: 'Add', ko: '추가' })}</Button>
          </Stack>
        </Demo>
      </Section>
      <Section id="toggle-buttons" title={t({ en: 'Toggle buttons', ko: '켜고 끄는 버튼' })} intro={<L
        en={<>Use a <Code>plain</Code> or <Code>neutral</Code> button for a toggle. Keep its name the same and update <Code>aria-pressed</Code> to reflect whether it is on. <Code>filled</Code>, <Code>tinted</Code> and <Code>glass</Code> buttons have no distinct appearance for the on state.</>}
        ko={<>켜고 끄는 버튼에는 <Code>plain</Code>이나 <Code>neutral</Code>을 쓰세요. 버튼 이름은 그대로 두고, 켜짐 여부에 따라 <Code>aria-pressed</Code>를 바꿉니다. <Code>filled</Code>·<Code>tinted</Code>·<Code>glass</Code> 버튼은 켜진 상태를 모양으로 구분하지 않습니다.</>} />}>
        <Demo>
          <Button variant="plain" startIcon={<Info />} aria-pressed={details} onClick={() => setDetails(!details)}>{t({ en: 'Show details', ko: '자세히 보기' })}</Button>
          <IconButton icon={<Bookmark />} label={t({ en: 'Bookmark', ko: '북마크' })} aria-pressed={saved} onClick={() => setSaved(!saved)} />
          <Button variant="neutral" aria-pressed={follow} onClick={() => setFollow(!follow)}>{t({ en: 'Follow', ko: '따라가기' })}</Button>
        </Demo>
      </Section>
      <Section id="icon-buttons" refs={['IconButton', 'ButtonGroup']} title={t({ en: 'Icon buttons and groups', ko: '아이콘 버튼과 그룹' })} intro={<L
        en="Icon buttons are rounded squares by default; shape=&quot;round&quot; makes them circles. A group shares one piece of glass, so glass never sits on glass."
        ko="아이콘 버튼은 둥근 사각형이 기본이고, 원형은 shape=&quot;round&quot;입니다. 그룹은 유리 한 장을 나눠 써서 유리 위에 유리가 겹치지 않습니다." />}>
        <Demo media>
          <Photo scene={3} style={{ position: 'absolute', inset: 0 }} />
          <div style={{ position: 'relative', display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
            <IconButton variant="glass" icon={<ChevronLeft />} label={t({ en: 'Back', ko: '뒤로' })} />
            <ButtonGroup><IconButton icon={<Share />} label={t({ en: 'Share', ko: '공유' })} /><IconButton icon={<Heart />} label={t({ en: 'Like', ko: '좋아요' })} /><IconButton icon={<MoreHorizontal />} label={t({ en: 'More', ko: '더 보기' })} /></ButtonGroup>
            <IconButton variant="glass" shape="round" icon={<Plus />} label={t({ en: 'Add', ko: '추가' })} />
            <Button variant="glass">{t({ en: 'Edit', ko: '편집' })}</Button>
          </div>
        </Demo>
        <Usage example={ButtonsIcon} code={buttonsIconSrc} />
      </Section>
    </Page>
  );
}

/* ================================================================================================ Inputs */
export function Inputs() {
  const t = useT();
  const [wifi, setWifi] = useState(true);
  const [custom, setCustom] = useState(false);
  const [vol, setVol] = useState(60);
  const [guests, setGuests] = useState(2);
  const [view, setView] = useState('map');
  const [tags, setTags] = useState<string[]>(['hike']);
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  return (
    <Page title={t({ en: 'Inputs', ko: '입력' })} intro={<L
      en="Text fields, number fields, switches, sliders, steppers, segmented controls and chips. Each can be controlled or uncontrolled, except a toggle chip, which is always controlled (selected/onSelectedChange)."
      ko="텍스트 필드, 숫자 필드, 스위치, 슬라이더, 스테퍼, 세그먼트, 칩입니다. 모두 제어와 비제어 방식을 지원하지만, 토글 칩만 항상 제어 방식(selected/onSelectedChange)입니다." />}>
      <Section id="text-fields" refs={['TextField', 'SearchField']} title={t({ en: 'Text fields', ko: '텍스트 필드' })} intro={<L
        en="A multi-line field (multiline) starts three lines tall and grows and shrinks with the text. It has no upper limit unless maxRows is set; past that, the text scrolls inside it."
        ko="여러 줄 필드(multiline)는 세 줄 높이로 시작해 글에 맞춰 늘어나고 줄어듭니다. 상한은 없지만 maxRows를 지정하면 그 줄 수에서 멈추고, 넘치는 글은 필드 안에서 스크롤됩니다." />}>
        <div className="grid grid--2">
          <Demo col>
            <TextField label={t({ en: 'Place name', ko: '장소 이름' })} placeholder={t({ en: 'e.g. Heron Point', ko: '예: 헤론 포인트' })} value={name} onChange={(e) => setName(e.target.value)} clearable helperText={t({ en: 'Shown on the map and in lists', ko: '지도와 목록에 보이는 이름' })} />
            <TextField label={t({ en: 'Email', ko: '이메일' })} type="email" defaultValue="hello@" error={t({ en: 'Enter a valid email address', ko: '이메일 형식이 아니에요' })} />
          </Demo>
          <Demo col>
            <SearchField placeholder={t({ en: 'Search places or addresses', ko: '장소, 주소 검색' })} onCancel={() => {}} />
            <TextField label={t({ en: 'Notes', ko: '메모' })} multiline maxRows={6} value={notes} onChange={(e) => setNotes(e.target.value)} clearable placeholder={t({ en: 'Directions, parking…', ko: '가는 길, 주차 정보…' })} />
          </Demo>
        </div>
        <Usage example={InputsTextField} code={inputsTextFieldSrc} />
      </Section>
      <Section id="number-field" refs={['NumberField']} title={t({ en: 'Number field', ko: '숫자 필드' })} intro={<L
        en="A number typed into a field, written the language's way (1,234.5; 15%; €1,249.50) and shown plain while it is edited. A number outside the range you set is marked as an error, or becomes the limit if you ask for that. For a small count tapped up and down, use a stepper."
        ko="숫자를 입력하는 필드로, 언어에 맞는 형식(1,234.5, 15%, €1,249.50)으로 보이고 편집할 때는 서식 없는 숫자로 바뀝니다. 정한 범위를 벗어난 숫자는 오류로 표시하며, 옵션으로 최솟값이나 최댓값에 맞추게 할 수도 있습니다. 버튼으로 조금씩 늘리고 줄이는 작은 수에는 스테퍼를 쓰세요." />}>
        <div className="grid grid--2">
          <Demo col>
            <NumberField data-case="weight" label={t({ en: 'Weight', ko: '무게' })} unit="kg" min={0} step={0.1} defaultValue={12.5} helperText={t({ en: 'Arrow keys change it by 0.1', ko: '방향키로 0.1씩 바뀝니다' })} />
            <NumberField data-case="elevation" label={t({ en: 'Elevation', ko: '고도' })} unit="m" step={10} defaultValue={-12} />
          </Demo>
          <Demo col>
            <NumberField data-case="price" label={t({ en: 'Price', ko: '가격' })} formatOptions={{ style: 'currency', currency: t({ en: 'USD', ko: 'KRW' }) }} min={0} defaultValue={Number(t({ en: '1249.5', ko: '24900' }))} step={Number(t({ en: '0.5', ko: '100' }))} />
            <NumberField data-case="tip" label={t({ en: 'Tip', ko: '팁' })} formatOptions={{ style: 'percent' }} min={0} max={1} defaultValue={0.15} wheel helperText={t({ en: 'With focus, the mouse wheel steps it too', ko: '포커스가 있을 때는 마우스 휠로도 바뀝니다' })} />
            <NumberField data-case="zoom" label={t({ en: 'Zoom', ko: '배율' })} formatOptions={{ style: 'percent' }} min={0.25} max={4} step={0.25} defaultValue={1} outOfRange="clamp" helperText={t({ en: 'From 25% to 400%; a number past either becomes that limit', ko: '25%부터 400%까지이며, 범위를 벗어나면 최솟값이나 최댓값으로 바뀝니다' })} />
          </Demo>
        </div>
        <Usage example={InputsNumber} code={inputsNumberSrc} />
      </Section>
      <Section id="switch-slider-stepper" refs={['Switch', 'Slider', 'Stepper', 'Stack']} title={t({ en: 'Switch · slider · stepper', ko: '스위치 · 슬라이더 · 스테퍼' })} intro={<L
        en="A switch turns on or off with a tap or by dragging its thumb. A slider shows its value in a glass bubble while it is held, and for a moment after a key changes it."
        ko="스위치는 탭하거나 손잡이를 끌어서 켜고 끕니다. 슬라이더는 누르고 있는 동안, 그리고 키로 값을 바꾼 뒤에는 잠깐 유리 말풍선에 값을 보여 줍니다." />}>
        <Demo col>
          <Switch label="Wi‑Fi" checked={wifi} onChange={setWifi} />
          <Switch label={t({ en: 'Offline maps', ko: '오프라인 지도' })} />
          <div className="label-row" style={{ gap: 24 }}><Text style={{ flex: 'none' }}>{t({ en: 'Distance', ko: '거리' })}</Text><Slider value={vol} onChange={setVol} format={(v) => `${v} km`} aria-label={t({ en: 'Distance', ko: '거리' })} style={{ flex: 1, maxWidth: 360 }} /></div>
          <div className="label-row"><Text>{t({ en: 'Guests', ko: '인원' })}</Text><Stepper data-case="guests" value={guests} onChange={setGuests} min={1} max={12} label={t({ en: 'Guests', ko: '인원' })} format={(v) => t({ en: v === 1 ? '1 guest' : `${v} guests`, ko: `${v}명` })} /></div>
        </Demo>
        <Demo col data-demo="switch-label" caption={<L
          en={<>With a <Code>label</Code> and a <Code>description</Code>, a click on either turns the switch on and off too. Their size and the gap are those of the checkbox at the end.</>}
          ko={<><Code>label</Code>과 <Code>description</Code>을 지정하면 라벨이나 설명을 눌러도 켜지고 꺼집니다. 글자 크기와 간격은 맨 아래 체크박스와 같습니다.</>} />}>
          <Switch data-case="alerts" defaultChecked label={t({ en: 'Trail alerts', ko: '산책로 알림' })} description={t({ en: 'Closures and weather warnings for the places you saved', ko: '저장한 장소의 통제와 기상 특보를 알려 줍니다' })} />
          <Switch data-case="alerts-sm" size="sm" label={t({ en: 'Weekly summary', ko: '주간 요약' })} description={t({ en: 'Sent on Mondays', ko: '월요일마다 보냅니다' })} />
          <Switch data-case="alerts-disabled" disabled label={t({ en: 'Text messages', ko: '문자 메시지' })} description={t({ en: 'Add a phone number first', ko: '전화번호를 먼저 등록하세요' })} />
          <Checkbox data-case="alerts-check" defaultChecked label={t({ en: 'Share my visits', ko: '방문 기록 공유' })} description={t({ en: 'Only with the people you follow', ko: '팔로우하는 사람에게만 보입니다' })} />
        </Demo>
        <Demo data-demo="slider-fieldset" caption={<L
          en={<>In a <Code>fieldset</Code> that is <Code>disabled</Code>, a slider is dimmed, takes no press or key and leaves the Tab order. If it has the focus when the <Code>fieldset</Code> is disabled, it keeps it until the user moves on.</>}
          ko={<><Code>fieldset</Code>이 <Code>disabled</Code>이면 그 안의 슬라이더도 흐려지고, 누르기와 키 입력을 받지 않으며 Tab 순서에서 빠집니다. <Code>fieldset</Code>이 비활성화될 때 포커스가 슬라이더에 있었다면 다른 곳으로 옮길 때까지 그대로 남습니다.</>} />}>
          <Stack gap={4} style={{ flex: 1 }}>
            <Switch data-case="fieldset-off" label={t({ en: 'Custom distance', ko: '거리 직접 정하기' })} checked={custom} onChange={setCustom} />
            <fieldset disabled={!custom} style={{ border: 0, margin: 0, padding: 0, minWidth: 0 }}>
              <Slider data-case="fieldset-slider" defaultValue={30} format={(v) => `${v} km`} aria-label={t({ en: 'Custom distance', ko: '직접 정한 거리' })} style={{ maxWidth: 360 }} />
            </fieldset>
          </Stack>
        </Demo>
        <Usage example={InputsControls} code={inputsControlsSrc} />
      </Section>
      <Section id="segmented-control" refs={['SegmentedControl', 'SegmentOption']} title={t({ en: 'Segmented control', ko: '세그먼트' })} intro={<L
        en="The selection stretches like a droplet into the next segment, then gathers there. Dragging chooses too."
        ko="선택 표시가 물방울처럼 늘어나 다음 칸까지 이어졌다가 모입니다. 끌어서 선택할 수도 있습니다." />}>
        <Demo col>
          <SegmentedControl aria-label={t({ en: 'View', ko: '보기' })} value={view} onChange={setView} options={[{ value: 'map', label: t({ en: 'Map', ko: '지도' }) }, { value: 'list', label: t({ en: 'List', ko: '목록' }) }, { value: 'photo', label: t({ en: 'Photos', ko: '사진' }) }, { value: 'saved', label: t({ en: 'Saved', ko: '저장됨' }) }]} />
          <SegmentedControl size="sm" aria-label={t({ en: 'Travel mode', ko: '이동 수단' })} defaultValue="walk" options={[{ value: 'walk', label: t({ en: 'Walk', ko: '도보' }), icon: <Footprints /> }, { value: 'bike', label: t({ en: 'Cycle', ko: '자전거' }), icon: <Bike /> }, { value: 'car', label: t({ en: 'Drive', ko: '자동차' }), icon: <Car /> }]} style={{ maxWidth: 340 }} />
        </Demo>
        <Demo col data-demo="segmented-disabled" caption={<L
          en={<>With <Code>disabled</Code>, the whole group keeps its choice and takes no press, drag, key or focus.</>}
          ko={<><Code>disabled</Code>를 지정하면 선택한 값은 그대로 두고, 그룹 전체가 누르기, 드래그, 키 입력과 포커스를 받지 않습니다.</>} />}>
          <SegmentedControl data-case="segmented-disabled" disabled aria-label={t({ en: 'Map style', ko: '지도 스타일' })} defaultValue="terrain" options={[{ value: 'plain', label: t({ en: 'Plain', ko: '기본' }) }, { value: 'terrain', label: t({ en: 'Terrain', ko: '지형' }) }, { value: 'satellite', label: t({ en: 'Satellite', ko: '위성' }) }]} />
        </Demo>
        <Usage example={InputsSegmented} code={inputsSegmentedSrc} />
      </Section>
      <Section id="chips" refs={['Chip', 'ChipGroup']} title={t({ en: 'Chips', ko: '칩' })} intro={<L
        en="Toggle chips each switch on and off on their own. A ChipGroup chooses one of many, too many for a segmented control: arrow keys move and choose, and the chips wrap across lines."
        ko="토글 칩은 칩마다 따로 켜고 끕니다. ChipGroup은 세그먼트 컨트롤에 담기에는 너무 많은 선택지 중 하나를 고릅니다. 화살표 키로 이동하며 고르고, 칩이 넘치면 다음 줄로 넘어갑니다." />}>
        <Demo>
          {t({
            en: [['hike', 'Hiking'], ['beach', 'Beach'], ['camp', 'Camping'], ['city', 'City'], ['view', 'Views']],
            ko: [['hike', '하이킹'], ['beach', '바다'], ['camp', '캠핑'], ['city', '도시'], ['view', '전망']],
          }).map(([k, l]) => (
            <Chip key={k} selected={tags.includes(k)} onSelectedChange={(on) => setTags((t) => (on ? [...t, k] : t.filter((x) => x !== k)))}>{l}</Chip>
          ))}
          <Chip selected={tags.includes('ski')} onSelectedChange={(on) => setTags((t) => (on ? [...t, 'ski'] : t.filter((x) => x !== 'ski')))} disabled>{t({ en: 'Skiing', ko: '스키' })}</Chip>
          <Chip icon={<MapPin />} onRemove={() => {}}>{t({ en: 'Seoul', ko: '서울' })}</Chip>
        </Demo>
        <Demo data-demo="chip-group">
          <ChipGroup label={t({ en: 'Task', ko: '작업' })} defaultValue="summarise" options={t({
            en: [['summarise', 'Summarise'], ['translate', 'Translate'], ['review', 'Review code'], ['plan', 'Plan a trip'], ['draft', 'Draft an email'], ['explain', 'Explain a chart'], ['sql', 'Write SQL', true]] as const,
            ko: [['summarise', '요약'], ['translate', '번역'], ['review', '코드 리뷰'], ['plan', '여행 계획'], ['draft', '메일 초안'], ['explain', '차트 설명'], ['sql', 'SQL 작성', true]] as const,
          }).map(([value, label, disabled]) => ({ value, label, disabled, dataAttributes: { 'data-case': value } }))} />
        </Demo>
      </Section>
    </Page>
  );
}

/* ================================================================================================ Navigation */
/** ScrollFade at both ends of a scrolling list: rows fade as they go under the title, and at the bottom as they pass
    under a floating tab bar, the fade reaching past the bar (--sg-scroll-fade-size); a switch for each end takes its
    fade away, to compare */
function ScrollFadeDemo() {
  const t = useT();
  const [top, setTop] = useState(true);
  const [bottom, setBottom] = useState(true);
  const [solid, setSolid] = useState(false);
  const [tab, setTab] = useState('saved');
  const places = [['Sunset Hill', '노을 언덕'], ['Seoul Forest', '서울숲'], ['Bukchon', '북촌 한옥마을'], ['Namsan trail', '남산 산책로'], ['Banpo riverside', '한강 반포'],
    ['Gyeongui Line Forest Park', '경의선 숲길'], ['Seokchon Lake', '석촌호수'], ['Naksan Park', '낙산 공원'], ['Haneul Park', '하늘공원'], ['Seonyudo', '선유도']];
  const title = t({ en: 'Saved places', ko: '저장한 장소' });
  const topLabel = t({ en: 'Fade at the top', ko: '위쪽 페이드' }), bottomLabel = t({ en: 'Fade at the bottom', ko: '아래쪽 페이드' });
  const solidLabel = t({ en: 'Solid behind the bar', ko: '바 뒤 채우기' });
  return (
    <div className="fade-demo-row">
      <div className="fade-demo" data-demo="scroll-fade">
        <div className="fade-demo__title"><Text variant="headline" as="h3">{title}</Text></div>
        {/* a named region that takes the focus, so the keyboard can scroll it */}
        <div className="fade-demo__screen" data-scroll="scroll-fade" tabIndex={0} role="region" aria-label={title}>
          {top && <ScrollFade edge="top" />}
          {/* the bottom fade's size and the list's end padding: docs.css (.fade-demo) */}
          <div className="fade-demo__list">
            <List>{places.map(([en, ko], i) => <ListItem key={en} title={t({ en, ko })} subtitle={`${(i * 0.7 + 0.4).toFixed(1)} km`} leading={<Star />} tileColor={['#6f7be0', '#e07a55', '#3fb39a', '#e0a53a'][i % 4]} />)}</List>
          </div>
          {bottom && <ScrollFade edge="bottom" className={solid ? 'fade-demo__fade fade-demo__fade--solid' : 'fade-demo__fade'} />}
        </div>
        <div className="fade-demo__bar">
          <TabBar value={tab} onChange={setTab} aria-label={t({ en: 'Place lists', ko: '장소 목록' })}>
            <Tab value="explore" label={t({ en: 'Explore', ko: '둘러보기' })} icon={<Compass />} />
            <Tab value="saved" label={t({ en: 'Saved', ko: '저장' })} icon={<Bookmark />} />
            <Tab value="me" label={t({ en: 'Me', ko: '나' })} icon={<User />} />
          </TabBar>
        </div>
      </div>
      <List className="fade-demo-controls" data-demo="scroll-fade-controls">
        <ListItem title={topLabel} trailing={<Switch data-case="fade-top" checked={top} onChange={setTop} aria-label={topLabel} />} />
        <ListItem title={bottomLabel} trailing={<Switch data-case="fade-bottom" checked={bottom} onChange={setBottom} aria-label={bottomLabel} />} />
        <ListItem title={solidLabel} trailing={<Switch data-case="fade-solid" checked={solid} onChange={setSolid} disabled={!bottom} aria-label={solidLabel} />} />
      </List>
    </div>
  );
}

export function Navigation() {
  const t = useT();
  const [tab, setTab] = useState('home');
  const [page, setPage] = useState(1);
  const [side, setSide] = useState('all');
  const [section, setSection] = useState('orders');
  const [pg, setPg] = useState(6);
  const pageLabels = { previous: t({ en: 'Previous page', ko: '이전 페이지' }), next: t({ en: 'Next page', ko: '다음 페이지' }), page: (n: number) => t({ en: `Page ${n}`, ko: `${n} 페이지` }) };
  return (
    <Page title={t({ en: 'Navigation', ko: '내비게이션' })} intro={<L
      en="Floating glass bars, tabs and pagination. Tabs divide a page into sections; pagination divides a long list."
      ko="떠 있는 유리 바, 탭, 페이지네이션입니다. 페이지 안의 구역은 탭으로, 긴 목록은 페이지네이션으로 나눕니다." />}>
      <Section id="tab-bar" refs={['TabBar', 'Tab', 'TabBarAction']} title={t({ en: 'Tab bar', ko: '탭 바' })} intro={<L
        en="On a tap, the selection flows like a droplet to the new tab, never leaving the bar. With draggable (off by default, on in this example) it also follows a finger along the bar."
        ko="탭하면 선택 표시가 물방울처럼 새 탭으로 옮겨 가며, 바 밖으로 나가지 않습니다. draggable을 켜면(기본은 꺼짐, 이 예시는 켬) 바 위에서 손가락을 끌 때도 따라갑니다." />}>
        <Demo media style={{ padding: 0, minHeight: 220 }}>
          <Photo scene={0} style={{ position: 'absolute', inset: 0 }} />
          <div style={{ position: 'absolute', left: 0, right: 0, bottom: 20, maxWidth: 460, margin: '0 auto' }}>
            <TabBar draggable value={tab} onChange={setTab} aria-label={t({ en: 'Main', ko: '메인' })} action={<TabBarAction icon={<Search />} label={t({ en: 'Search', ko: '검색' })} />}>
              <Tab value="home" label={t({ en: 'Home', ko: '홈' })} icon={<Home />} />
              <Tab value="map" label={t({ en: 'Map', ko: '지도' })} icon={<Map />} />
              <Tab value="saved" dataAttributes={{ 'data-case': 'saved' }} label={t({ en: 'Saved', ko: '저장' })} icon={<Bookmark />} badge={<Badge>3</Badge>} />
              <Tab value="me" label={t({ en: 'Me', ko: '나' })} icon={<User />} />
            </TabBar>
          </div>
        </Demo>
        <Text variant="footnote" tone="tertiary" style={{ marginTop: 8 }}>{t({ en: 'Selected: ', ko: '선택: ' })}{tab}</Text>
        <Usage example={NavigationTabBar} code={navigationTabBarSrc} />
      </Section>
      <Section id="app-bar" refs={['AppBar']} title={t({ en: 'App bar', ko: '앱 바' })}>
        <Demo media style={{ padding: 0, minHeight: 160, alignItems: 'flex-start' }}>
          <Photo scene={4} style={{ position: 'absolute', inset: 0 }} />
          <div style={{ position: 'relative', width: '100%', color: 'var(--sg-label)' }}>
            <AppBar level={3} title={t({ en: 'Favourites', ko: '즐겨찾기' })} leading={<IconButton icon={<ChevronLeft />} label={t({ en: 'Back', ko: '뒤로' })} />} trailing={<><IconButton icon={<Share />} label={t({ en: 'Share', ko: '공유' })} /><IconButton icon={<Plus />} label={t({ en: 'Add', ko: '추가' })} /></>} style={{ position: 'relative' }} />
          </div>
        </Demo>
        <Usage example={NavigationAppBar} code={navigationAppBarSrc} />
      </Section>
      <Section id="status-bar" refs={['StatusBar', 'StatusItem', 'StatusButton']} title={t({ en: 'Status bar', ko: '상태 표시줄' })} intro={<L
        en={<>Place the status bar at the bottom of the app, with status information and counts at the start and quick settings at the end. The bar does not announce changes itself. Set <Code>aria-live</Code> on individual items whose changes screen readers should announce. Use <Code>placement="top-end"</Code> to open a quick settings menu upwards when space allows.</>}
        ko={<>상태 표시줄은 앱 화면 맨 아래에 놓습니다. 앞쪽에는 상태와 개수를, 뒤쪽에는 빠른 설정을 둡니다. 상태 표시줄 자체는 변경 사항을 알리지 않으므로 스크린 리더가 값을 읽어 줘야 하는 항목에 <Code>aria-live</Code>를 지정하세요. 빠른 설정 메뉴를 위로 열려면 <Code>placement="top-end"</Code>를 지정하세요.</>} />}>
        <StatusBarDemo />
        <Usage example={NavigationStatusBar} code={navigationStatusBarSrc} />
      </Section>
      <Section id="scroll-fade" refs={['ScrollFade']} title={t({ en: 'Scroll fade', ko: '스크롤 페이드' })} intro={<L
        en={<><Code>ScrollFade</Code> fades scrolling content into the background instead of cutting it off at an edge or under a floating bar. Put it first in the scrolling area to fade the top, or last with <Code>edge="bottom"</Code> to fade the bottom. Under a floating bar, raise <Code>--sg-scroll-fade-size</Code> so the fade reaches past the bar.</>}
        ko={<><Code>ScrollFade</Code>는 스크롤되는 내용이 가장자리나 떠 있는 바 아래에서 잘리지 않고 배경색으로 녹아들게 합니다. 스크롤 영역의 맨 앞에 두면 위쪽, <Code>edge="bottom"</Code>으로 맨 끝에 두면 아래쪽이 흐려집니다. 떠 있는 바 아래에서는 페이드가 바 너머까지 이어지도록 <Code>--sg-scroll-fade-size</Code>를 키우세요.</>} />}>
        <Demo center style={{ padding: 24 }}><ScrollFadeDemo /></Demo>
        <Usage example={NavigationScrollFade} code={navigationScrollFadeSrc} />
      </Section>
      <Section id="sidebar-page-control" refs={['Sidebar', 'SidebarSection', 'SidebarItem', 'PageControl']} title={t({ en: 'Sidebar · page control', ko: '사이드바 · 페이지 컨트롤' })} intro={<L
        en={<><Code>Sidebar</Code> is a floating glass panel that the app positions a short distance from the screen edge. On dense screens, use <Code>attached</Code> for an opaque panel flush with the edge.</>}
        ko={<>사이드바는 화면 가장자리에서 조금 떨어져 떠 있는 유리 패널입니다. 위치는 앱이 정합니다. 정보가 많은 화면에서는 <Code>attached</Code>를 지정해 가장자리에 붙은 불투명한 패널로 씁니다.</>} />}>
        <div className="grid grid--2">
          <Demo media style={{ padding: 12, minHeight: 300 }}>
            <Photo scene={2} style={{ position: 'absolute', inset: 0 }} />
            <Sidebar aria-label={t({ en: 'Places', ko: '장소' })} style={{ position: 'relative', height: 276, width: 240, color: 'var(--sg-label)' }}>
              <SidebarSection header={t({ en: 'Library', ko: '라이브러리' })}>
                <SidebarItem icon={<Compass />} selected={side === 'all'} count={24} onClick={() => setSide('all')}>{t({ en: 'All places', ko: '모든 장소' })}</SidebarItem>
                <SidebarItem icon={<Star />} selected={side === 'fav'} count={7} onClick={() => setSide('fav')}>{t({ en: 'Favourites', ko: '즐겨찾기' })}</SidebarItem>
                <SidebarItem icon={<Plane />} selected={side === 'trip'} count={3} onClick={() => setSide('trip')}>{t({ en: 'Trips', ko: '여행' })}</SidebarItem>
              </SidebarSection>
              <SidebarSection header={t({ en: 'Settings', ko: '설정' })}>
                <SidebarItem icon={<Settings />} selected={side === 'set'} onClick={() => setSide('set')}>{t({ en: 'Preferences', ko: '환경설정' })}</SidebarItem>
              </SidebarSection>
            </Sidebar>
          </Demo>
          <Demo col center>
            <Stack align="center" gap={4}>
              <PageControl count={5} page={page} onPageChange={setPage} />
              <PageControl count={5} page={page} onPageChange={setPage} glass />
              <Text variant="footnote" tone="tertiary">{t({ en: 'Drag along the dots to turn pages quickly · ', ko: '점을 따라 끌면 페이지를 빠르게 넘깁니다 · ' })}{page + 1}/5</Text>
            </Stack>
          </Demo>
        </div>
        <AttachedSidebarDemo />
        <Usage title={t({ en: 'Usage: sidebar', ko: '사용법: 사이드바' })} example={NavigationSidebar} code={navigationSidebarSrc} />
      </Section>
      <Section id="tabs" refs={['Tabs']} title={t({ en: 'Tabs', ko: '탭' })} intro={<L
        en="Tabs divide one page into sections, and the underline moves like the tab bar's droplet. Moving focus with the arrow keys selects at once; for manual selection, set activation=&quot;manual&quot;."
        ko="한 페이지 안의 구역을 나누며, 밑줄은 탭 바의 물방울처럼 움직입니다. 방향키로 포커스를 옮기면 바로 선택되고, 수동으로 선택하려면 activation=&quot;manual&quot;을 지정합니다." />}>
        <Demo col data-demo="tabs">
          <Tabs aria-label={t({ en: 'Store admin', ko: '스토어 관리' })} value={section} onChange={setSection} items={[
            { value: 'orders', label: t({ en: 'Orders', ko: '주문' }), icon: <ShoppingBag />, badge: 12, content: <Text variant="subhead" tone="secondary">{t({ en: '12 new orders are waiting to be confirmed.', ko: '새 주문 12건이 확인을 기다려요.' })}</Text> },
            { value: 'products', label: t({ en: 'Products', ko: '상품' }), icon: <Package />, content: <Text variant="subhead" tone="secondary">{t({ en: '22 products listed, 2 hidden.', ko: '공개한 상품 22개, 숨긴 상품 2개.' })}</Text> },
            { value: 'reviews', label: t({ en: 'Reviews', ko: '후기' }), icon: <MessageSquare />, content: <Text variant="subhead" tone="secondary">{t({ en: '48 reviews this week, 4.6 on average.', ko: '이번 주 후기 48개, 평균 4.6점.' })}</Text> },
            { value: 'stats', label: t({ en: 'Stats', ko: '통계' }), icon: <BarChart3 />, content: <Text variant="subhead" tone="secondary">{t({ en: 'Visits and sales over time are on the Charts and measures page.', ko: '방문과 매출 흐름은 차트와 지표 페이지에서 볼 수 있어요.' })}</Text> },
            { value: 'settle', label: t({ en: 'Payouts', ko: '정산' }), disabled: true },
          ]} />
        </Demo>
        <Demo col data-demo="tabs-many" style={{ marginTop: 16 }}>
          <Text variant="subhead" tone="secondary"><L
            en="With many tabs the row scrolls sideways, fades on the side where tabs are hidden, and scrolls the selected tab into view."
            ko="탭이 많으면 줄이 가로로 스크롤되고, 가려진 탭이 있는 쪽 끝이 흐려지며, 선택한 탭이 보이도록 스크롤됩니다." /></Text>
          <div style={{ maxWidth: 420 }}>
            <Tabs aria-label={t({ en: 'Categories', ko: '분류' })} activation="manual" defaultValue="digital" items={t({
              en: ['All', 'Clothing', 'Home', 'Kitchen', 'Stationery', 'Digital', 'Pets', 'Camping', 'Gift wrap', 'On sale'],
              ko: ['전체', '의류', '생활', '주방', '문구', '디지털', '반려동물', '캠핑', '선물 포장', '할인 중'],
            }).map((l, i) => ({ value: ['all', 'wear', 'home', 'kitchen', 'paper', 'digital', 'pet', 'camp', 'gift', 'sale'][i], label: l }))} />
          </div>
        </Demo>
        <Demo col data-demo="tabs-pill" style={{ marginTop: 16 }}>
          <Text variant="subhead" tone="secondary"><L
            en="Pill tabs (variant=&quot;pill&quot;) wrap onto new lines when they overflow, so every section is in view at once; use them on phones when there are many sections."
            ko="알약 모양 탭(variant=&quot;pill&quot;)은 넘치면 다음 줄로 넘어가 모든 구역이 한눈에 보이므로, 휴대폰에서 구역이 많을 때 씁니다." /></Text>
          <div style={{ maxWidth: 420 }}>
            <Tabs variant="pill" aria-label={t({ en: 'Benchmark suites', ko: '벤치마크 묶음' })} defaultValue="reason" items={[{ value: 'all', label: t({ en: 'All benchmarks', ko: '모든 벤치마크' }) }, { value: 'know', label: t({ en: 'Knowledge', ko: '지식' }) }, { value: 'reason', label: t({ en: 'Reasoning', ko: '추론' }) }, { value: 'code', label: t({ en: 'Coding', ko: '코딩' }) }, { value: 'inst', label: t({ en: 'Instruction following', ko: '지시 따르기' }) }, { value: 'ko', label: t({ en: 'Korean', ko: '한국어' }) }, { value: 'long', label: t({ en: 'Long context', ko: '긴 문맥' }), disabled: true }]} />
          </div>
        </Demo>
        <Usage example={NavigationTabs} code={navigationTabsSrc} />
      </Section>
      <Section id="pagination" refs={['Pagination']} title={t({ en: 'Pagination', ko: '페이지네이션' })} intro={<L
        en="Shows the first and last pages, the current page and its neighbours, and folds the gaps into …. In a narrow space it becomes ‘6 / 40’."
        ko="처음과 끝, 현재 페이지와 그 앞뒤 페이지를 보여 주고 사이는 …로 접습니다. 좁은 곳에서는 ‘6 / 40’으로 바뀝니다." />}>
        <Demo col data-demo="pagination">
          <Pagination page={pg} pageCount={40} onPageChange={setPg} aria-label={t({ en: 'Order list pages', ko: '주문 목록 페이지' })} labels={pageLabels} style={{ justifyContent: 'flex-start' }} />
          <Pagination page={pg} pageCount={40} siblings={2} onPageChange={setPg} aria-label={t({ en: 'Order list pages (2 neighbours)', ko: '주문 목록 페이지 (앞뒤 2개)' })} labels={pageLabels} style={{ justifyContent: 'flex-start' }} />
          <div style={{ width: 220 }}><Pagination page={pg} pageCount={40} onPageChange={setPg} aria-label={t({ en: 'Order list pages (narrow)', ko: '주문 목록 페이지 (좁게)' })} labels={pageLabels} style={{ justifyContent: 'flex-start' }} /></div>
        </Demo>
        <Usage example={NavigationPagination} code={navigationPaginationSrc} />
      </Section>
    </Page>
  );
}

/* ================================================================================================ Lists & display */
/* the settings stack: four pages deep (Settings › Profile › Account security › Change password / Signed-in devices).
   Each page is its own component with its own state; a pushed page is an element, so values it shows come from its
   own state */
type Mode = 'light' | 'dark' | 'system';
function useModes(): Record<Mode, string> {
  const t = useT();
  return { light: t({ en: 'Light', ko: '라이트' }), dark: t({ en: 'Dark', ko: '다크' }), system: t({ en: 'System', ko: '시스템' }) };
}
function SettingsRoot() {
  const t = useT(), modes = useModes();
  const nav = useNavigation();
  const [notif, setNotif] = useState(true);
  const [mode, setMode] = useState<Mode>('system');
  return (
    <NavigationPage level={2} data-case="settings-page" title={t({ en: 'Settings', ko: '설정' })} largeTitle>
      <ListSection level={3} header={t({ en: 'Account', ko: '계정' })} footer={t({ en: 'Notifications can be set separately on each device.', ko: '알림은 기기마다 따로 설정할 수 있어요.' })}>
        <List>
          <ListItem leading={<User />} tileColor="var(--sg-iris-500)" title={t({ en: 'Profile', ko: '프로필' })} subtitle="hello@example.com" chevron data-case="profile-row" onClick={() => nav.push(<ProfilePage />)} />
          <ListItem leading={<Bell />} tileColor="var(--sg-coral-500)" title={t({ en: 'Notifications', ko: '알림' })} trailing={<Switch checked={notif} onChange={setNotif} aria-label={t({ en: 'Notifications', ko: '알림' })} />} />
          <ListItem leading={<Moon />} tileColor="var(--sg-orchid-600)" title={t({ en: 'Appearance', ko: '화면 모드' })} trailing={modes[mode]} chevron data-case="appearance-row" onClick={() => nav.push(<AppearancePage initial={mode} onChange={setMode} />)} />
          <ListItem leading={<Wifi />} tileColor="var(--sg-azure-500)" title={t({ en: 'Offline maps', ko: '오프라인 지도' })} trailing={<Badge tone="accent">NEW</Badge>} chevron onClick={() => nav.push(<OfflineMapsPage />)} />
        </List>
      </ListSection>
      <ListSection>
        <List><ListItem title={t({ en: 'Sign out', ko: '로그아웃' })} tone="danger" onClick={() => {}} /></List>
      </ListSection>
    </NavigationPage>
  );
}
function OfflineMapsPage() {
  const t = useT();
  return (
    <NavigationPage level={2} title={t({ en: 'Offline maps', ko: '오프라인 지도' })}><ListSection footer={t({ en: 'Downloaded maps work without a connection.', ko: '내려받은 지도는 연결이 없어도 볼 수 있어요.' })}><List><ListItem title={t({ en: 'Seoul', ko: '서울' })} subtitle="312 MB" /><ListItem title={t({ en: 'Busan', ko: '부산' })} subtitle="188 MB" /></List></ListSection></NavigationPage>
  );
}
function ProfilePage() {
  const t = useT();
  const nav = useNavigation();
  return (
    <NavigationPage level={2} data-case="profile-page" title={t({ en: 'Profile', ko: '프로필' })}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 6, paddingTop: 4 }}>
        <Avatar name="Kim Minji" size={72} />
        <Text variant="headline">{t({ en: 'Kim Minji', ko: '김민지' })}</Text>
      </div>
      <ListSection>
        <List>
          <ListItem leading={<Mail />} tileColor="var(--sg-azure-500)" title={t({ en: 'Email', ko: '이메일' })} trailing="hello@example.com" />
          <ListItem leading={<ShieldCheck />} tileColor="var(--sg-jade-600)" title={t({ en: 'Account security', ko: '계정 보안' })} chevron data-case="security-row" onClick={() => nav.push(<SecurityPage />)} />
        </List>
      </ListSection>
    </NavigationPage>
  );
}
function SecurityPage() {
  const t = useT();
  const nav = useNavigation();
  const [twoStep, setTwoStep] = useState(true);
  return (
    <NavigationPage level={2} data-case="security-page" title={t({ en: 'Account security', ko: '계정 보안' })}>
      <ListSection footer={t({ en: 'With two-step verification on, signing in on a new device also asks for a code.', ko: '2단계 인증을 켜면 새 기기에서 로그인할 때 확인 코드를 한 번 더 받아요.' })}>
        <List>
          <ListItem leading={<KeyRound />} tileColor="var(--sg-amber-500)" title={t({ en: 'Change password', ko: '비밀번호 변경' })} chevron data-case="password-row" onClick={() => nav.push(<PasswordPage />)} />
          <ListItem leading={<Lock />} tileColor="var(--sg-slate-500)" title={t({ en: 'Two-step verification', ko: '2단계 인증' })} trailing={<Switch data-case="two-step" checked={twoStep} onChange={setTwoStep} aria-label={t({ en: 'Two-step verification', ko: '2단계 인증' })} />} />
          <ListItem leading={<Smartphone />} tileColor="var(--sg-iris-500)" title={t({ en: 'Signed-in devices', ko: '로그인한 기기' })} trailing={t({ en: '2', ko: '2대' })} chevron onClick={() => nav.push(<DevicesPage />)} />
        </List>
      </ListSection>
    </NavigationPage>
  );
}
function PasswordPage() {
  const t = useT();
  const nav = useNavigation();
  return (
    <NavigationPage level={2} data-case="password-page" title={t({ en: 'Change password', ko: '비밀번호 변경' })} trailing={<Button size="sm" variant="plain" data-case="password-done" onClick={() => nav.popToRoot()}>{t({ en: 'Done', ko: '완료' })}</Button>}>
      <Stack gap={4}>
        <TextField label={t({ en: 'Current password', ko: '현재 비밀번호' })} type="password" />
        <TextField label={t({ en: 'New password', ko: '새 비밀번호' })} type="password" helperText={t({ en: '8 or more characters, mixing numbers and symbols', ko: '8자 이상, 숫자와 기호를 섞어서' })} />
      </Stack>
    </NavigationPage>
  );
}
function DevicesPage() {
  const t = useT();
  return (
    <NavigationPage level={2} title={t({ en: 'Signed-in devices', ko: '로그인한 기기' })}>
      <ListSection>
        <List>
          <ListItem leading={<Smartphone />} tileColor="var(--sg-iris-500)" title={t({ en: 'This phone', ko: '이 휴대폰' })} subtitle={t({ en: 'In use now', ko: '지금 사용 중' })} />
          <ListItem leading={<Laptop />} tileColor="var(--sg-slate-500)" title={t({ en: 'Laptop', ko: '노트북' })} subtitle={t({ en: '3 days ago', ko: '3일 전' })} />
        </List>
      </ListSection>
    </NavigationPage>
  );
}
function AppearancePage({ initial, onChange }: { initial: Mode; onChange: (m: Mode) => void }) {
  const t = useT();
  const [m, setM] = useState(initial);
  return (
    <NavigationPage level={2} title={t({ en: 'Appearance', ko: '화면 모드' })}>
      <ChoiceList aria-label={t({ en: 'Appearance', ko: '화면 모드' })} value={m} onChange={(v) => { setM(v); onChange(v); }} options={[
        { value: 'light', label: t({ en: 'Light', ko: '라이트' }), icon: <Sun />, tileColor: 'var(--sg-amber-500)' },
        { value: 'dark', label: t({ en: 'Dark', ko: '다크' }), icon: <Moon />, tileColor: 'var(--sg-iris-700)' },
        { value: 'system', label: t({ en: 'System', ko: '시스템 설정' }), description: t({ en: 'Follows the device setting', ko: '기기 설정을 따라요' }), icon: <Monitor />, tileColor: 'var(--sg-slate-500)' },
      ]} />
    </NavigationPage>
  );
}

export function Lists() {
  const t = useT();
  return (
    <Page title={t({ en: 'Lists and display', ko: '목록과 표시' })} refs={['NavigationStack', 'NavigationPage', 'useNavigation', 'ListSection', 'Card', 'CardMedia', 'CardBody', 'Badge', 'BadgeAnchor', 'StatusDot', 'Progress', 'Spinner']} intro={<L
      en="Grouped lists, key-value lists, attachments, cards, avatars, badges, status marks and progress indicators."
      ko="그룹 목록, 키-값 목록, 첨부 파일, 카드, 아바타, 배지, 상태 표시, 진행 표시입니다." />}>
      <div className="grid grid--2">
        <Stack gap={3}>
          <div data-demo="nav-stack">
            <NavigationStack labels={{ back: t({ en: 'Back', ko: '뒤로' }) }} className="settings-stack"><SettingsRoot /></NavigationStack>
          </div>
          <Text variant="footnote" tone="secondary"><L
            en="Pressing a row slides the next page in, keeping the earlier pages' scroll position and state; the back button, or on touch a swipe from the left edge, goes back."
            ko="행을 누르면 이전 페이지의 스크롤 위치와 상태를 유지한 채 다음 페이지가 들어오고, 뒤로 버튼을 누르거나 터치에서 왼쪽 가장자리를 밀어서 돌아갑니다." /></Text>
        </Stack>
        <Stack gap={4}>
          <Card interactive data-case="sunset-hill">
            <CardMedia src={photoSrc(1)} />
            {/* a button: its text is its name, read as one, so no heading inside (it would not be announced as one) */}
            <CardBody><Text variant="headline" as="span">{t({ en: 'Sunset Hill', ko: '노을 언덕' })}</Text><Text variant="subhead" tone="secondary" as="span">{t({ en: '2.4 km · sunset 6:42 pm today', ko: '2.4 km · 오늘 18:42 일몰' })}</Text></CardBody>
          </Card>
          <Demo>
            <Avatar name="Kim Minji" /><Avatar name="Lee Jun" /><Avatar name="Park Sora" size={32} />
            <BadgeAnchor badge={<Badge label={t({ en: '5 unread notifications', ko: '읽지 않은 알림 5개' })}>5</Badge>}><IconButton variant="neutral" icon={<Bell />} label={t({ en: 'Notifications', ko: '알림' })} /></BadgeAnchor>
            <BadgeAnchor badge={<Badge dot label={t({ en: 'Online', ko: '온라인' })} />}><Avatar name="Choi Yuna" /></BadgeAnchor>
          </Demo>
          <BadgeArrival />
          <Demo col data-demo="statusdot">
            {/* each row says its state in words, so the marks are hidden from screen readers; the last stands alone */}
            {([['running', { en: 'Searching the web…', ko: '웹 검색 중…' }], ['done', { en: 'Read 3 files', ko: '파일 3개 읽음' }], ['failed', { en: 'Weather lookup failed', ko: '날씨 조회 실패' }], ['idle', { en: 'Send the summary (not run)', ko: '요약 보내기 (실행 안 함)' }], ['stopped', { en: 'Tests stopped', ko: '테스트 중지됨' }], ['unknown', { en: 'Build index (state unknown)', ko: '인덱스 만들기 (상태를 알 수 없음)' }]] as const).map(([status, text]) => (
              <Stack key={status} direction="row" gap={2} align="center"><StatusDot status={status} /><Text variant="subhead">{t(text)}</Text></Stack>
            ))}
            {/* inside a line of text, standing alone: named */}
            <Text variant="subhead" tone="secondary">OPENAI_API_KEY <StatusDot status="idle" label={t({ en: 'Not set', ko: '설정 안 됨' })} /></Text>
          </Demo>
          <Demo col>
            <Progress value={64} label={t({ en: 'Download', ko: '다운로드' })} />
            <Progress label={t({ en: 'Syncing', ko: '동기화' })} />
            <Stack direction="row" gap={3} align="center"><Spinner /><Text variant="subhead" tone="secondary">{t({ en: 'Loading…', ko: '불러오는 중…' })}</Text></Stack>
          </Demo>
        </Stack>
      </div>
      <Usage title={t({ en: 'Usage: a settings stack with grouped lists', ko: '사용법: 그룹 목록으로 만든 설정 스택' })} example={ListsSettings} code={listsSettingsSrc} />
      <Usage title={t({ en: 'Usage: cards', ko: '사용법: 카드' })} example={ListsCard} code={listsCardSrc} />
      <CompactLists />
      <ListIconSizes />
      <KeyValues />
      <Attachments />
      <AvatarGroups />
      <GridSection />
    </Page>
  );
}

/* a badge that arrives while the user is looking pops in; the ones above came with the page and are still */
function BadgeArrival() {
  const t = useT();
  const [n, setN] = useState(0);
  return (
    <Demo data-demo="badge-arrival" caption={<L
      en="Badges that come with the page are shown still. One that arrives while you are looking pops in, and a new count bumps it. With reduced motion, it fades in briefly and the count changes at once."
      ko="페이지와 함께 나타나는 배지는 움직이지 않습니다. 보고 있는 동안 새로 생긴 배지는 튀어나오고, 숫자가 바뀌면 살짝 커졌다 돌아옵니다. 동작 줄이기에서는 짧게 페이드되어 나타나고 숫자는 바로 바뀝니다." />}>
      {/* what the badge marks is not a control here: only the buttons beside it do something */}
      <BadgeAnchor badge={n > 0 && <Badge>{n}</Badge>}>
        <span role="img" aria-label={t({ en: 'Inbox', ko: '받은편지함' })} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 36, height: 36, color: 'var(--sg-label-secondary)' }}><Mail aria-hidden="true" /></span>
      </BadgeAnchor>
      <Button size="sm" variant="tinted" data-case="new-message" onClick={() => setN((v) => v + 1)}>{t({ en: 'New message', ko: '새 메시지' })}</Button>
      <Button size="sm" variant="plain" disabled={n === 0} onClick={() => setN(0)}>{t({ en: 'Mark as read', ko: '읽음으로 표시' })}</Button>
    </Demo>
  );
}

function Drawers() {
  const t = useT();
  const [filters, setFilters] = useState(false);
  const [nav, setNav] = useState(false);
  const [detail, setDetail] = useState(false);
  const [consoleOpen, setConsoleOpen] = useState(false);
  const [logs, setLogs] = useState(false);
  /* the old games' console key: ` opens and closes it (not while typing somewhere else) */
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key !== '`' || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest('input, textarea, [contenteditable="true"]') && !t.closest('.console')) return;
      e.preventDefault(); setConsoleOpen((v) => !v);
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  const [confirm, setConfirm] = useState(false);
  /* which confirmation is open: deleting a saved filter, or cancelling the order in the drawer (kept after closing so the title holds while the dialog leaves) */
  const [asking, setAsking] = useState<'filter' | 'order'>('filter');
  const [sort, setSort] = useState<string | null>('new');
  const [open24, setOpen24] = useState(true);
  const [kinds, setKinds] = useState<string[]>(['cafe']);
  const close = t({ en: 'Close', ko: '닫기' });
  return (
    <Section id="drawer" refs={['Drawer']} title={t({ en: 'Drawer', ko: '드로어' })} intro={<L
      en={<><Code>Drawer</Code> is a modal panel that slides in from a screen edge. Use it to apply filters or inspect details without leaving the current screen. Use <Code>Sidebar</Code> for a side panel that stays visible. Top and bottom drawers suit full-width tools such as a console or a log.</>}
      ko={<>드로어는 화면 가장자리에서 들어오는 모달 패널입니다. 현재 화면에서 필터를 적용하거나 상세 내용을 확인할 때 씁니다. 옆 패널을 계속 표시하려면 <Code>Sidebar</Code>를 쓰세요. 위·아래 드로어는 콘솔이나 로그처럼 화면 너비를 모두 쓰는 도구에 적합합니다.</>} />}>
      <Demo data-demo="drawer" caption={<L
        en="Menu opens from the start edge, Console from the top and Logs from the bottom; the others open from the end. The backtick key opens Console too. Console and Logs can be resized."
        ko="메뉴는 시작 쪽, 콘솔은 위, 로그는 아래에서 열리고 나머지는 끝 쪽에서 열립니다. 콘솔은 백틱 키로도 열립니다. 콘솔과 로그는 크기를 조절할 수 있습니다." />}>
        <Button variant="filled" data-case="open-filters" onClick={() => setFilters(true)}>{t({ en: 'Open filters', ko: '필터 열기' })}</Button>
        <Button variant="tinted" data-case="open-menu" onClick={() => setNav(true)}>{t({ en: 'Menu', ko: '메뉴' })}</Button>
        <Button variant="neutral" data-case="open-detail" onClick={() => setDetail(true)}>{t({ en: 'Order details', ko: '주문 상세' })}</Button>
        <Button variant="neutral" data-case="open-console" onClick={() => setConsoleOpen(true)}>{t({ en: 'Console', ko: '콘솔' })}</Button>
        <Button variant="neutral" data-case="open-logs" onClick={() => setLogs(true)}>{t({ en: 'Logs', ko: '로그 보기' })}</Button>
      </Demo>
      <Usage example={OverlaysDrawer} code={overlaysDrawerSrc} />
      <Drawer data-case="filters" open={filters} onClose={() => setFilters(false)} title={t({ en: 'Filters', ko: '필터' })} labels={{ close }}
        trailing={<Button size="sm" variant="plain" data-case="reset-filters" onClick={() => { setSort('new'); setOpen24(true); setKinds(['cafe']); }}>{t({ en: 'Reset', ko: '초기화' })}</Button>}>
        <Stack gap={5}>
          <Select label={t({ en: 'Sort', ko: '정렬' })} value={sort} onChange={setSort} options={[{ value: 'new', label: t({ en: 'Newest', ko: '최신순' }) }, { value: 'near', label: t({ en: 'Nearest', ko: '가까운 순' }) }, { value: 'star', label: t({ en: 'Highest rated', ko: '별점 높은 순' }) }]} />
          <ChoiceList aria-label={t({ en: 'Kind', ko: '종류' })} multiple value={kinds} onChange={setKinds} options={[{ value: 'cafe', label: t({ en: 'Cafés', ko: '카페' }) }, { value: 'food', label: t({ en: 'Restaurants', ko: '음식점' }) }, { value: 'park', label: t({ en: 'Parks', ko: '공원' }) }]} />
          <List plain><ListItem title={t({ en: 'Open 24 hours', ko: '24시간 영업' })} trailing={<Switch checked={open24} onChange={setOpen24} aria-label={t({ en: 'Open 24 hours', ko: '24시간 영업' })} />} /></List>
          <Button variant="tinted" tone="danger" onClick={() => { setAsking('filter'); setConfirm(true); }}>{t({ en: 'Delete saved filter…', ko: '저장한 필터 삭제…' })}</Button>
          <Button variant="filled" onClick={() => setFilters(false)}>{t({ en: 'Show results', ko: '결과 보기' })}</Button>
        </Stack>
      </Drawer>
      <Drawer data-case="console" open={consoleOpen} onClose={() => setConsoleOpen(false)} side="top" resizable defaultHeight={320} title={t({ en: 'Console', ko: '콘솔' })} labels={{ close, resize: t({ en: 'Console size', ko: '콘솔 크기' }) }}>
        <ConsoleBody />
      </Drawer>
      <Drawer data-case="logs" open={logs} onClose={() => setLogs(false)} side="bottom" resizable defaultHeight={300} title={t({ en: 'Deploy log', ko: '배포 로그' })} labels={{ close, resize: t({ en: 'Log panel size', ko: '로그 창 크기' }) }}>
        <LogBody />
      </Drawer>
      {/* a wide detail panel: the list stays in view beside it on a desktop, and it is the whole width on a phone */}
      <Drawer open={detail} onClose={() => setDetail(false)} width={560} title={t({ en: 'Order details', ko: '주문 상세' })} labels={{ close }}
        trailing={<IconButton icon={<Share />} label={t({ en: 'Share', ko: '공유' })} variant="plain" />}>
        <Stack gap={5}>
          <Photo scene={2} style={{ position: 'relative', height: 180, borderRadius: 'var(--sg-radius-lg)', overflow: 'hidden' }} />
          <Stack gap={1}>
            <Text variant="title-3">{t({ en: 'Forest walk kit', ko: '숲길 산책 키트' })}</Text>
            <Text variant="subhead" tone="secondary">{t({ en: 'Order 2026-1120-0417 · Nov 20, 14:02', ko: '주문 2026-1120-0417 · 11월 20일 14:02' })}</Text>
          </Stack>
          <ListSection level={3} header={t({ en: 'Payment and delivery', ko: '결제와 배송' })}>
            <List>
              <ListItem title={t({ en: 'Amount paid', ko: '결제 금액' })} trailing={<Text variant="body" style={{ fontVariantNumeric: 'tabular-nums' }}>{t({ en: '₩48,900', ko: '48,900원' })}</Text>} />
              <ListItem title={t({ en: 'Paid with', ko: '결제 수단' })} trailing={<Text variant="body" tone="secondary">{t({ en: 'Card, in full', ko: '카드 일시불' })}</Text>} />
              <ListItem title={t({ en: 'Deliver to', ko: '받는 곳' })} subtitle={t({ en: '3F, 83-21 Wangsimni-ro, Seongdong-gu, Seoul', ko: '서울 성동구 왕십리로 83-21, 3층' })} />
            </List>
          </ListSection>
          <ListSection level={3} header={t({ en: 'Progress', ko: '진행' })}>
            <Timeline aria-label={t({ en: 'Delivery progress', ko: '배송 진행' })} labels={{ status: { done: t({ en: 'Done', ko: '완료' }), current: t({ en: 'In progress', ko: '진행 중' }), upcoming: t({ en: 'Upcoming', ko: '예정' }) } }}>
              <TimelineItem status="done" title={t({ en: 'Payment confirmed', ko: '결제 확인' })} time={t({ en: 'Nov 20, 14:05', ko: '11월 20일 14:05' })} />
              <TimelineItem status="current" title={t({ en: 'On the way', ko: '배송 중' })} description={t({ en: 'Hanbit Express · tracking 6021-4417-0093', ko: '한빛택배 · 운송장 6021-4417-0093' })} />
              <TimelineItem status="upcoming" title={t({ en: 'Delivered', ko: '배송 완료' })} description={t({ en: 'Expected Sat, Nov 22', ko: '도착 예정 11월 22일(토)' })} />
            </Timeline>
          </ListSection>
          <Stack direction="row" gap={2}>
            <Button variant="neutral" style={{ flex: 1 }}>{t({ en: 'Contact seller', ko: '문의하기' })}</Button>
            <Button variant="tinted" tone="danger" style={{ flex: 1 }} onClick={() => { setAsking('order'); setConfirm(true); }}>{t({ en: 'Cancel order…', ko: '주문 취소…' })}</Button>
          </Stack>
        </Stack>
      </Drawer>
      <Drawer data-case="browse" open={nav} onClose={() => setNav(false)} side="start" title={t({ en: 'Browse', ko: '둘러보기' })} labels={{ close }}>
        <List>
          <ListItem leading={<Home />} tileColor="var(--sg-azure-500)" title={t({ en: 'Home', ko: '홈' })} onClick={() => setNav(false)} />
          <ListItem leading={<Map />} tileColor="var(--sg-jade-500)" title={t({ en: 'Map', ko: '지도' })} onClick={() => setNav(false)} />
          <ListItem leading={<Bookmark />} tileColor="var(--sg-amber-500)" title={t({ en: 'Saved places', ko: '저장한 장소' })} onClick={() => setNav(false)} />
          <ListItem leading={<Settings />} tileColor="var(--sg-iris-500)" title={t({ en: 'Settings', ko: '설정' })} onClick={() => setNav(false)} />
        </List>
      </Drawer>
      <Dialog role="alertdialog" open={confirm} onClose={() => setConfirm(false)} icon={<Trash2 />} tone="danger" title={asking === 'order' ? t({ en: 'Cancel this order?', ko: '주문을 취소할까요?' }) : t({ en: 'Delete the saved filter?', ko: '저장한 필터를 지울까요?' })}
        actions={<><Button variant="neutral" onClick={() => setConfirm(false)}>{asking === 'order' ? t({ en: 'Go back', ko: '돌아가기' }) : t({ en: 'Cancel', ko: '취소' })}</Button><Button variant="filled" tone="danger" onClick={() => setConfirm(false)}>{asking === 'order' ? t({ en: 'Cancel order', ko: '주문 취소' }) : t({ en: 'Delete', ko: '삭제' })}</Button></>}>
        {asking === 'order'
          ? t({ en: 'A dialog over a drawer. The drawer steps back as well and cannot be used until the dialog closes.', ko: '드로어 위에 뜬 대화상자예요. 대화상자를 닫을 때까지 드로어도 뒤로 물러나 조작할 수 없어요.' })
          : t({ en: 'Only the saved filter is deleted; the list you are looking at stays as it is.', ko: '저장한 필터만 지워지고, 지금 보고 있는 목록은 그대로예요.' })}
      </Dialog>
    </Section>
  );
}

/* the people in the avatar demos: Hangul and Latin names in Korean (both kinds of initials), romanised in English */
function useTeam() {
  const t = useT();
  return t({
    en: ['Kim Haneul', 'Lee Sora', 'Park Jimin', 'Choi Yuna', 'Jung Daon', 'Han Jiwoo', 'Oh Serin', 'Kang Minho'],
    ko: ['김하늘', 'Lee Sora', '박지민', 'Choi Yuna', '정다온', 'Han Jiwoo', '오세린', 'Kang Minho'],
  });
}
/* a side panel of an agent run's steps (#124): compact rows, no hairlines, the shown step selected */
function CompactLists() {
  const t = useT();
  const steps = [
    { id: 'plan', title: t({ en: 'Model call', ko: '모델 호출' }), subtitle: t({ en: '1.2 s · 2 tools', ko: '1.2초 · 도구 2개' }) },
    { id: 'search', title: 'search_docs', subtitle: t({ en: '0.4 s', ko: '0.4초' }) },
    { id: 'fetch', title: 'fetch_page', subtitle: t({ en: '0.9 s', ko: '0.9초' }) },
    { id: 'answer', title: t({ en: 'Model call', ko: '모델 호출' }), subtitle: t({ en: '2.8 s', ko: '2.8초' }) },
  ];
  const [shown, setShown] = useState('search');
  const [run, setRun] = useState('r2');
  const runs = [
    { id: 'r1', title: t({ en: 'Summarise the report', ko: '보고서 요약' }), detail: t({ en: '14:02', ko: '14:02' }) },
    { id: 'r2', title: t({ en: 'Find flights to Busan', ko: '부산행 항공편 찾기' }), detail: t({ en: '13:47', ko: '13:47' }) },
    { id: 'r3', title: t({ en: 'Draft a reply', ko: '답장 초안' }), detail: t({ en: 'Yesterday', ko: '어제' }) },
  ];
  const step = steps.find((s) => s.id === shown)!;
  return (
    <Section id="compact-rows" refs={['List', 'ListItem']} title={t({ en: 'Compact rows and the selected row', ko: '촘촘한 행과 선택한 행' })} intro={<L
      en={<>For a side panel with many short items, use <Code>density="compact"</Code> to reduce row height and <Code>{"separators={false}"}</Code> to remove the dividers. Set <Code>{"selected={true}"}</Code> on the current row and <Code>{"selected={false}"}</Code> on every other selectable row. This keeps the text and trailing detail in place when the selection changes. Inside a card that already has padding, set <Code>--sg-list-inset</Code> to <Code>0px</Code> on a <Code>plain</Code> list to line the rows' text up with the card's heading.</>}
      ko={<>짧은 항목이 많은 사이드 패널에서는 <Code>density="compact"</Code>로 행 높이를 줄이고 <Code>{"separators={false}"}</Code>로 구분선을 없앱니다. 현재 행에는 <Code>{"selected={true}"}</Code>를, 선택할 수 있는 나머지 행에는 <Code>{"selected={false}"}</Code>를 지정하세요. 그러면 선택이 바뀌어도 글자와 행 끝의 내용이 움직이지 않습니다. 이미 여백이 있는 카드 안에서는 <Code>plain</Code> 목록에 <Code>--sg-list-inset</Code>을 <Code>0px</Code>로 지정해 행의 글자를 카드 제목에 맞춥니다.</>} />}>
      <div className="grid grid--2">
        <Demo col data-demo="list-steps">
          <Card>
            <CardBody>
              <Text variant="headline" as="h3">{t({ en: 'Steps', ko: '단계' })}</Text>
              <List aria-label={t({ en: 'Steps', ko: '단계' })} plain density="compact" separators={false} style={{ ['--sg-list-inset' as string]: '0px' }}>
                {steps.map((s) => <ListItem key={s.id} title={s.title} subtitle={s.subtitle} selected={s.id === shown} onClick={() => setShown(s.id)} />)}
              </List>
              <Text variant="subhead" tone="secondary" data-demo="list-steps-shown">{t({ en: `Showing: ${step.title}, ${step.subtitle}`, ko: `표시 중: ${step.title}, ${step.subtitle}` })}</Text>
            </CardBody>
          </Card>
        </Demo>
        <Demo col data-demo="list-compact">
          <List aria-label={t({ en: 'Runs', ko: '실행 기록' })} density="compact">
            {runs.map((r) => <ListItem key={r.id} title={r.title} trailing={r.detail} selected={r.id === run} onClick={() => setRun(r.id)} />)}
          </List>
        </Demo>
      </div>
      <Usage example={ListsSteps} code={listsStepsSrc} />
    </Section>
  );
}

function KeyValues() {
  const t = useT();
  return (
    <Section id="key-value-list" refs={['KeyValueList']} title={t({ en: 'Key-value list', ko: '키-값 목록' })} intro={<L
      en={<><Code>KeyValueList</Code> pairs labels and values in a detail panel or an inspector. Inside a card or a panel, drop the surface with <Code>plain</Code>. Set <Code>--sg-kv-inset</Code> to <Code>0px</Code> when the panel already has padding.</>}
      ko={<><Code>KeyValueList</Code>는 상세 패널이나 인스펙터에서 라벨과 값을 짝지어 보여 줍니다. 카드나 패널 안에서는 <Code>plain</Code>으로 표면을 없앱니다. 패널에 이미 여백이 있다면 <Code>--sg-kv-inset</Code>을 <Code>0px</Code>로 맞춥니다.</>} />}>
      <div className="grid grid--2">
        <Demo col data-demo="key-value">
          <KeyValueList aria-label={t({ en: 'Place', ko: '장소' })} copyable items={[
            /* the hours and the note are for reading, not copying */
            { label: t({ en: 'Address', ko: '주소' }), value: t({ en: '12 Harbour Road, Busan', ko: '부산 해운대구 해변로 12' }), dataAttributes: { 'data-case': 'address' } },
            { label: t({ en: 'Opening hours', ko: '영업 시간' }), value: t({ en: '10:00–21:00, closed on Mondays', ko: '10:00–21:00, 월요일 휴무' }), copyText: false },
            { label: t({ en: 'Phone', ko: '전화' }), value: null, dataAttributes: { 'data-case': 'phone' } },
            { label: t({ en: 'Note', ko: '메모' }), value: t({ en: 'The terrace seats open from April. Book a table by the window a day ahead.', ko: '테라스 좌석은 4월부터 엽니다. 창가 자리는 하루 전에 예약하세요.' }), copyText: false },
          ]} />
        </Demo>
        <Demo col data-demo="key-value-inspector">
          <KeyValueList aria-label={t({ en: 'Request', ko: '요청' })} density="compact" mono copyable labelWidth={120} items={[
            { id: 'id', label: t({ en: 'Request ID', ko: '요청 ID' }), value: 'req_4f9c2a7e1b83d605', dataAttributes: { 'data-case': 'request-id' } },
            { id: 'trace', label: t({ en: 'Trace', ko: '트레이스' }), value: '00-9a1f3c7e5b2d4086a1c3e5f7b9d1f3a5-7c2e4a6b8d0f1e3a-01', overflow: 'truncate' },
            { id: 'region', label: t({ en: 'Region', ko: '리전' }), value: 'ap-northeast-2', dataAttributes: { 'data-case': 'region' } },
            { id: 'ms', label: t({ en: 'Duration', ko: '소요 시간' }), value: '182 ms', copyText: '182', mono: false },
            { id: 'status', label: t({ en: 'Status', ko: '상태' }), value: <Tag tone="success">200 OK</Tag>, copyText: '200', mono: false },
            { id: 'error', label: t({ en: 'Error', ko: '오류' }), value: null, dataAttributes: { 'data-case': 'error' } },
          ]} />
        </Demo>
        <Demo col data-demo="key-value-plain">
          <Text variant="subhead" tone="secondary">{t({ en: 'plain in a card, with --sg-kv-inset: 0px — the rows line up with the heading', ko: '카드 안의 plain 목록에 --sg-kv-inset: 0px을 주면 행이 제목과 나란히 정렬됩니다' })}</Text>
          <Card>
            <CardBody>
              <Text variant="headline" as="h3">{t({ en: 'Call details', ko: '통화 정보' })}</Text>
              <KeyValueList aria-label={t({ en: 'Call details', ko: '통화 정보' })} plain density="compact" style={{ ['--sg-kv-inset' as string]: '0px' }} items={[
                { label: t({ en: 'Caller', ko: '발신자' }), value: t({ en: 'Front desk', ko: '안내 데스크' }) },
                { label: t({ en: 'Started', ko: '시작' }), value: '14:02' },
                { label: t({ en: 'Duration', ko: '통화 시간' }), value: t({ en: '6 min 41 s', ko: '6분 41초' }) },
              ]} />
            </CardBody>
          </Card>
        </Demo>
      </div>
      <Usage example={ListsKeyValue} code={listsKeyValueSrc} />
    </Section>
  );
}

/* the demo's picture: a small one for the tile, the same drawing full size in the viewer */
const SUNRISE = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 120 90"><defs><linearGradient id="s" x2="0" y2="1"><stop offset="0" stop-color="#ffb37a"/><stop offset="1" stop-color="#6f5bbf"/></linearGradient></defs><rect width="120" height="90" fill="url(#s)"/><circle cx="80" cy="38" r="10" fill="#ffe7b0"/><path d="M0 66 30 48 54 60 84 42 120 56V90H0z" fill="#2c2350"/></svg>')}`;
type Upload = { status: 'done' | 'queued' | 'uploading' | 'error'; progress?: number };
function Attachments() {
  const t = useT();
  const [gone, setGone] = useState<string[]>([]);
  const [viewer, setViewer] = useState(false);
  /* a file the answer produced, previewed in place under its card (a disclosure) */
  const [preview, setPreview] = useState(false);
  const tile = useRef<HTMLElement>(null);
  /* the failed upload, sent again with Retry: it runs to the end (a tenth every 110 ms, as a steady upload ticks: the
     bar keeps its speed from one amount to the next), then it is done */
  const [retry, setRetry] = useState<Upload>({ status: 'error' });
  useEffect(() => {
    if (retry.status !== 'uploading') return;
    const id = setTimeout(() => setRetry((r) => ((r.progress ?? 0) >= 1 ? { status: 'done' } : { status: 'uploading', progress: Math.min(1, Math.round(((r.progress ?? 0) + 0.1) * 10) / 10) })), 110);
    return () => clearTimeout(id);
  }, [retry]);
  const remove = (k: string) => () => setGone((g) => [...g, k]);
  const shown = (k: string) => !gone.includes(k);
  const photoName = t({ en: 'Sunrise over Seongsan Ilchulbong, Jeju, summer 2026.jpg', ko: '제주 성산일출봉 해돋이, 2026년 여름 여행.jpg' });
  return (
    <Section id="attachment-card" refs={['AttachmentCard']} title={t({ en: 'Attachment card', ko: '첨부 파일 카드' })} intro={<L
      en={<><Code>AttachmentCard</Code> shows a file attached to a message or a form as a card. Use <Code>status="queued"</Code> for a file that uploads only when the message is sent. Cancel, Retry and Remove buttons appear only when their callbacks are set.</>}
      ko={<><Code>AttachmentCard</Code>는 메시지나 폼에 첨부한 파일을 카드로 보여 줍니다. 메시지를 보낼 때 업로드되는 파일에는 <Code>status="queued"</Code>를 씁니다. 취소·다시 시도·제거 버튼은 해당 콜백을 넘긴 경우에만 보입니다.</>} />}>
      <Demo col data-demo="attachment" caption={<L
        en="Retry sends the failed file again; Remove and Cancel take a card away."
        ko="다시 시도를 누르면 실패한 파일을 다시 보내고, 제거와 취소는 카드를 없앱니다." />}>
        <Stack gap={2}>
          <AttachmentCard data-card="notes" name="notes.md" mimeType="text/markdown" bytes={1_240} onOpen={() => setPreview((v) => !v)} expanded={preview} controls="attachment-preview" />
          <div id="attachment-preview" hidden={!preview} className="sg-card" style={{ padding: 12, borderRadius: 'var(--sg-radius-lg)', maxWidth: 280 }}>
            <Text variant="footnote">{t({ en: 'Bring the site plans and the survey photos.', ko: '현장 도면과 답사 사진을 가져오세요.' })}</Text>
          </div>
          {shown('pdf') && <AttachmentCard data-card="pdf" name={t({ en: 'Q3 report.pdf', ko: '3분기 보고서.pdf' })} mimeType="application/pdf" bytes={482_133} onRemove={remove('pdf')} />}
          {shown('photo') && <AttachmentCard data-card="photo" name={photoName} mimeType="image/jpeg" bytes={2_400_000} thumbnailSrc={SUNRISE} thumbnailRef={tile}
            onOpen={() => setViewer(true)} onRemove={remove('photo')} />}
          {/* picked, to upload when the message is sent */}
          {shown('plan') && <AttachmentCard data-card="queued" name={t({ en: 'floor-plan.pdf', ko: '평면도.pdf' })} mimeType="application/pdf" bytes={1_240_000} status="queued"
            onRemove={remove('plan')} />}
          {shown('video') && <AttachmentCard data-card="uploading" name={t({ en: 'site-survey.mp4', ko: '현장 답사 영상.mp4' })} bytes={48_200_000} status="uploading" progress={0.42} onCancel={remove('video')} />}
          {shown('sheet') && <AttachmentCard data-card="error" name={t({ en: 'budget-2027.xlsx', ko: '2027 예산안.xlsx' })} bytes={86_400} status={retry.status} progress={retry.progress}
            error={t({ en: 'The connection was lost.', ko: '연결이 끊겼습니다.' })} onRetry={() => setRetry({ status: 'uploading', progress: 0 })} onCancel={remove('sheet')} onRemove={remove('sheet')} />}
          {/* the call with nothing set */}
          <AttachmentCard data-card="bare" name="report.pdf" />
        </Stack>
        {gone.length > 0 && <div><Button size="sm" variant="neutral" onClick={() => { setGone([]); setRetry({ status: 'error' }); }}>{t({ en: 'Put them back', ko: '되돌리기' })}</Button></div>}
      </Demo>
      <MediaViewer data-case="photo-viewer" open={viewer} onClose={() => setViewer(false)} getOrigin={() => tile.current} aria-label={t({ en: 'Photo viewer', ko: '사진 뷰어' })}
        items={[{ src: SUNRISE, alt: t({ en: 'The sun rising behind the hills', ko: '언덕 뒤로 떠오르는 해' }), caption: photoName, width: 1200, height: 900 }]} />
      <Usage example={ListsAttachment} code={listsAttachmentSrc} />
    </Section>
  );
}

/** the leading icon's size (#131): 18 px in a 30 px tile by default; pixel icons drawn on a 16 px grid at 32 px with
    the variable set on the List, one of them composed of two svgs whose sizes the slot leaves alone */
function ListIconSizes() {
  const t = useT();
  return (
    <Section id="leading-icon-size" title={t({ en: 'Leading icon size', ko: '앞 아이콘 크기' })} intro={<L
      en={<>Set <Code>--sg-list-leading-icon-size</Code> on <Code>List</Code> or an element around it to change the leading icon size. Icons drawn on a 16 px grid stay sharp at 16 or 32 px. Larger icons read best without a tile, using <Code>plainLeading</Code>.</>}
      ko={<><Code>List</Code>나 그 바깥 요소에 <Code>--sg-list-leading-icon-size</Code>를 지정하면 앞 아이콘 크기를 바꿀 수 있습니다. 16px 격자에 그린 아이콘은 16px이나 32px에서 선명합니다. 큰 아이콘은 <Code>plainLeading</Code>으로 타일 없이 두는 편이 낫습니다.</>} />}>
      <div className="grid grid--2">
        <Demo col data-demo="list-icon-default">
          <Text variant="subhead" tone="secondary">{t({ en: 'Default: 18 px icons in tiles', ko: '기본: 타일 안의 18px 아이콘' })}</Text>
          <List>
            <ListItem leading={<Heart />} tileColor="var(--sg-rose-500)" title={t({ en: 'Favourites', ko: '즐겨찾기' })} chevron onClick={() => {}} />
            <ListItem leading={<KeyRound />} tileColor="var(--sg-amber-500)" title={t({ en: 'Keys', ko: '열쇠' })} chevron onClick={() => {}} />
            <ListItem leading={<Lock />} tileColor="var(--sg-slate-500)" title={t({ en: 'Private folder', ko: '비공개 폴더' })} chevron onClick={() => {}} />
          </List>
        </Demo>
        <Demo col data-demo="list-icon-size">
          <Text variant="subhead" tone="secondary">{t({ en: '--sg-list-leading-icon-size: 32px on the List, pixel icons without tiles', ko: 'List에 --sg-list-leading-icon-size: 32px, 타일 없는 픽셀 아이콘' })}</Text>
          <List style={{ ['--sg-list-leading-icon-size' as string]: '32px' }}>
            <ListItem leading={<PixelHeart />} plainLeading title={t({ en: 'Favourites', ko: '즐겨찾기' })} chevron onClick={() => {}} />
            <ListItem leading={<PixelKey />} plainLeading title={t({ en: 'Keys', ko: '열쇠' })} chevron onClick={() => {}} />
            <ListItem leading={<span className="pixel-stack"><PixelFolder /><PixelLockBadge /></span>} plainLeading title={t({ en: 'Private folder', ko: '비공개 폴더' })} chevron onClick={() => {}} />
          </List>
        </Demo>
      </div>
    </Section>
  );
}

function AvatarGroups() {
  const t = useT(), TEAM = useTeam();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLElement | null>(null);
  const groupLabels = { group: (n: number) => t({ en: `${n} people`, ko: `참여자 ${n}명` }), more: (n: number) => t({ en: `${n} more`, ko: `나머지 ${n}명` }) };
  return (
    <Section id="avatar-group" refs={['AvatarGroup', 'Avatar']} title={t({ en: 'Avatar group', ko: '아바타 그룹' })} intro={<L
      en="Shows several people as overlapping faces and folds the rest into +N; the group reads as a head count, such as ‘8 people’, and each visible person by name. With onMoreClick, +N becomes a button that can open the full list."
      ko="여러 사람을 겹친 얼굴로 보여 주고 나머지는 +N으로 줄이며, 그룹은 ‘참여자 8명’처럼 인원으로, 보이는 사람은 각자 이름으로 읽힙니다. onMoreClick을 넘기면 +N이 버튼이 되어 전체 목록을 띄울 수 있습니다." />}>
      <div className="grid grid--2">
        <Demo col data-demo="avatar-group">
          <Stack direction="row" gap={4} align="center" wrap>
            <AvatarGroup labels={groupLabels}>{TEAM.map((n) => <Avatar key={n} name={n} />)}</AvatarGroup>
            <Text variant="subhead" tone="secondary">{t({ en: '8 people · 4 shown, then +4', ko: '8명 · 4명까지 보이고 +4' })}</Text>
          </Stack>
          <Stack direction="row" gap={4} align="center" wrap>
            <AvatarGroup data-case="more-people" labels={groupLabels} max={3} total={128} onMoreClick={(e) => { anchor.current = e.currentTarget; setOpen(true); }}>
              {TEAM.slice(0, 5).map((n) => <Avatar key={n} name={n} />)}
            </AvatarGroup>
            <Text variant="subhead" tone="secondary">{t({ en: '128 people, as the server reports · +N opens the list', ko: '서버가 알려 준 128명 · +N을 누르면 목록' })}</Text>
          </Stack>
          <Stack direction="row" gap={4} align="center" wrap>
            <AvatarGroup labels={groupLabels} size={24}>{TEAM.slice(0, 3).map((n) => <Avatar key={n} name={n} />)}</AvatarGroup>
            <AvatarGroup labels={groupLabels} size={40} max={5}>{TEAM.map((n) => <Avatar key={n} name={n} />)}</AvatarGroup>
          </Stack>
          <Popover open={open} onClose={() => setOpen(false)} anchor={anchor.current} aria-label={t({ en: 'Everyone taking part', ko: '참여자 전체' })}>
            <List>{TEAM.map((n) => <ListItem key={n} leading={<Avatar name={n} size={28} />} plainLeading title={n} />)}</List>
          </Popover>
        </Demo>
        <Demo col data-demo="avatar-group-page" style={{ background: 'var(--sg-bg)', ['--sg-avatar-ring' as string]: 'var(--sg-bg)' }}>
          <Text variant="subhead" tone="secondary"><L
            en={<>On the page background, the ring takes the page colour too: <Code style={{ whiteSpace: 'nowrap' }}>--sg-avatar-ring: var(--sg-bg)</Code></>}
            ko={<>페이지 바탕 위에서는 고리도 페이지 색으로 맞춥니다. <Code style={{ whiteSpace: 'nowrap' }}>--sg-avatar-ring: var(--sg-bg)</Code></>} /></Text>
          <AvatarGroup labels={groupLabels} max={6}>{[...TEAM.slice(0, 2).map((n) => <Avatar key={n} name={n} />), <Avatar key="img" name="Seo Yerin" src="/no-such-photo.jpg" />, ...TEAM.slice(2, 5).map((n) => <Avatar key={n} name={n} />)]}</AvatarGroup>
          <Text variant="footnote" tone="secondary">{t({ en: 'The third person\'s photo does not load, so their initials stand in.', ko: '세 번째 사람은 사진을 불러오지 못해 이니셜을 대신 보여 줍니다.' })}</Text>
        </Demo>
      </div>
      <Usage example={ListsAvatarGroup} code={listsAvatarGroupSrc} />
    </Section>
  );
}

/* the frame a reader narrows, the Container in it measuring the frame; the caption reads the columns the Grids have */
const GRID_WIDTHS = ['360', '600', 'full'] as const;
const GRID_PLACES = [{ en: 'Sunset Hill', ko: '노을 언덕' }, { en: 'Old Harbour', ko: '옛 항구' }, { en: 'Pine Trail', ko: '솔숲 길' }, { en: 'River Walk', ko: '강변 산책로' }, { en: 'Night Market', ko: '야시장' }];
function GridSection() {
  const t = useT();
  const [width, setWidth] = useState<string>('full');
  const frame = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState<{ box: number; auto: number; set: number } | null>(null);
  useEffect(() => {
    const box = frame.current?.querySelector<HTMLElement>('.sg-container');
    if (!box) return;
    const tracks = (el: Element | null | undefined) => (el ? getComputedStyle(el).gridTemplateColumns.split(' ').filter(Boolean).length : 0);
    const read = () => {
      const grids = box.querySelectorAll('.sg-grid');
      setSeen({ box: Math.round(box.clientWidth - parseFloat(getComputedStyle(box).paddingLeft) - parseFloat(getComputedStyle(box).paddingRight)), auto: tracks(grids[0]), set: tracks(grids[1]) });
    };
    const ro = new ResizeObserver(read);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  const stat = (en: string, ko: string, n: string) => <Card key={en}><CardBody><Text variant="subhead" tone="secondary">{t({ en, ko })}</Text><Text variant="title-3" as="p" tabular>{n}</Text></CardBody></Card>;
  return (
    <Section id="grid-and-container" refs={['Grid', 'GridItem', 'Container', 'GridBreakpoints']} title={t({ en: 'Grid and container', ko: '그리드와 컨테이너' })} intro={<L
      en={<><Code>Container</Code> centres the page content with padding on either side. <Code>Grid</Code> creates as many equal columns as fit, or you can specify a column count for each width range. Here the breakpoints use the container's width, so opening a sidebar can reduce the number of columns.</>}
      ko={<><Code>Container</Code>는 페이지 내용을 가운데에 놓고 양옆에 여백을 둡니다. <Code>Grid</Code>는 같은 폭의 열을 들어가는 만큼 만들거나, 너비에 따라 열 수를 지정할 수 있습니다. 이 예시에서는 컨테이너 너비를 기준으로 열 수를 정하므로 사이드바를 열어 공간이 좁아지면 열 수가 줄어들 수 있습니다.</>} />}>
      <Demo col data-demo="grid" caption={seen && t({
        en: `Content ${seen.box} px: ${seen.auto} ${seen.auto === 1 ? 'column' : 'columns'} fitted automatically, ${seen.set} set for this width.`,
        ko: `내용 폭 ${seen.box}px: 자동으로 ${seen.auto}열, 이 폭에 지정한 ${seen.set}열.` })}>
        <SegmentedControl size="sm" data-case="grid-width" aria-label={t({ en: 'Frame width', ko: '프레임 폭' })} value={width} onChange={setWidth}
          options={GRID_WIDTHS.map((w) => ({ value: w, label: w === 'full' ? t({ en: 'Full width', ko: '전체 폭' }) : `${w}px`, dataAttributes: { 'data-case': `width-${w}` } }))} />
        <div ref={frame} className="grid-frame" style={{ width: width === 'full' ? '100%' : Number(width) }}>
          <Container maxWidth="full" padding={4}>
            <Grid gap={3}>
              {GRID_PLACES.map((p) => <Card key={p.en}><CardBody><Text variant="headline" as="p">{t(p)}</Text></CardBody></Card>)}
            </Grid>
            <Grid columns={{ base: 1, sm: 2, md: 4 }} gap={3} style={{ marginTop: 24 }}>
              <GridItem as={Card} span={{ base: 'full', md: 2 }}><CardBody><Text variant="subhead" tone="secondary">{t({ en: 'Visits this week · 2 of 4 columns, or the whole row', ko: '이번 주 방문 · 4열 중 2열, 또는 한 줄 전체' })}</Text><Text variant="title-3" as="p" tabular>18,240</Text></CardBody></GridItem>
              {stat('Orders', '주문', '1,284')}
              {stat('Revenue', '매출', t({ en: '₩48.2M', ko: '4,820만 원' }))}
            </Grid>
          </Container>
        </div>
      </Demo>
      <Usage example={ListsGrid} code={listsGridSrc} />
    </Section>
  );
}

/* ================================================================================================ Overlays */
export function Overlays() {
  const t = useT();
  const [dialog, setDialog] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [menu, setMenu] = useState(false);
  const [pop, setPop] = useState(false);
  const [as, setAs] = useState(false);
  const [mode, setMode] = useState('walk');
  const menuBtn = useRef<HTMLButtonElement>(null), popBtn = useRef<HTMLButtonElement>(null);
  const toast = useToast();
  return (
    <Page title={t({ en: 'Overlays', ko: '오버레이' })} intro={<L
      en="Menus and popovers bloom from their anchor; sheets rise from the bottom, or open in the middle of a wide screen. The background is dimmed, never blurred."
      ko="메뉴와 팝오버는 앵커에서 피어나고, 시트는 아래에서 올라오거나 넓은 화면에서는 가운데에 열립니다. 배경은 흐리게 하지 않고 어둡게만 합니다." />}>
      <Section id="menu-popover" refs={['Menu', 'MenuItem', 'MenuRadioGroup', 'MenuLabel', 'MenuSeparator', 'Popover']} title={t({ en: 'Menu · popover', ko: '메뉴 · 팝오버' })} intro={<L
        en={<>Group single-choice menu items in <Code>MenuRadioGroup</Code> so screen readers announce them as radio buttons in one group. Use <Code>checked</Code> on items outside a group for settings toggled independently. A popover fits its content by default, or takes a <Code>width</Code> option.</>}
        ko={<>하나만 고르는 메뉴 항목은 <Code>MenuRadioGroup</Code>으로 묶어 스크린 리더가 라디오 버튼 그룹으로 읽게 합니다. 따로 켜고 끄는 설정은 그룹 밖의 항목에 <Code>checked</Code> 옵션을 씁니다. 팝오버는 기본으로 내용에 맞춰 넓어지며, 필요하면 <Code>width</Code> 옵션으로 너비를 정합니다.</>} />}>
        <Demo data-demo="menu-popover">
          <Button ref={menuBtn} variant="glass" data-case="directions" startIcon={<Footprints />} onClick={() => setMenu((v) => !v)} onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setMenu(true); } }} aria-haspopup="menu" aria-expanded={menu}>{t({ en: 'Directions', ko: '길찾기' })}</Button>
          <Menu data-case="directions-menu" open={menu} onClose={() => setMenu(false)} anchor={menuBtn.current} aria-label={t({ en: 'Directions', ko: '길찾기' })}>
            <MenuRadioGroup label={t({ en: 'Travel mode', ko: '이동 수단' })} value={mode} onChange={setMode}>
              <MenuItem icon={<Footprints />} value="walk">{t({ en: 'Walk', ko: '도보' })}</MenuItem>
              <MenuItem icon={<Bike />} value="bike">{t({ en: 'Cycle', ko: '자전거' })}</MenuItem>
              <MenuItem icon={<Car />} value="car" hint={t({ en: '12 min', ko: '12분' })}>{t({ en: 'Drive', ko: '자동차' })}</MenuItem>
            </MenuRadioGroup>
            <MenuSeparator />
            <MenuItem icon={<Copy />} onSelect={() => toast({ title: t({ en: 'Address copied', ko: '주소를 복사했어요' }), tone: 'success' })}>{t({ en: 'Copy address', ko: '주소 복사' })}</MenuItem>
          </Menu>
          <Button ref={popBtn} variant="tinted" data-case="info" startIcon={<Info />} onClick={() => setPop((v) => !v)} aria-haspopup="dialog" aria-expanded={pop}>{t({ en: 'Info', ko: '정보' })}</Button>
          <Popover open={pop} onClose={() => setPop(false)} anchor={popBtn.current} width={360} aria-label={t({ en: 'About this place', ko: '장소 정보' })}>
            <Stack gap={2}>
              <Text variant="headline">{t({ en: 'Heron Point', ko: '헤론 포인트' })}</Text>
              <Text variant="subhead" tone="secondary">{t({ en: 'A lookout at the end of the coastal path. Busiest half an hour before sunset.', ko: '해안 산책로 끝의 전망대. 일몰 30분 전이 가장 붐벼요.' })}</Text>
              <Stack direction="row" gap={2} style={{ marginTop: 8 }}><Button size="sm" variant="filled" onClick={() => setPop(false)}>{t({ en: 'Directions', ko: '길찾기' })}</Button><Button size="sm" variant="plain" onClick={() => setPop(false)}>{t({ en: 'Close', ko: '닫기' })}</Button></Stack>
            </Stack>
          </Popover>
        </Demo>
        <Usage example={OverlaysMenu} code={overlaysMenuSrc} />
      </Section>
      <Section id="dialogs-and-sheets" refs={['Dialog', 'ActionSheet', 'Sheet']} title={t({ en: 'Dialog · action sheet · sheet', ko: '대화상자 · 액션 시트 · 시트' })} intro={<L
        en={<>Dialogs, sheets, action sheets and drawers lock page scrolling while open. When the scrollbar goes, a <Code>position: fixed</Code> element placed or sized from the window's right edge can shift. Add <Code>--sg-scroll-lock-gap</Code> to its <Code>right</Code> inset: if that is zero, use <Code>right: var(--sg-scroll-lock-gap, 0px)</Code>.</>}
        ko={<>대화상자, 시트, 액션 시트, 드로어는 열려 있는 동안 페이지 스크롤을 잠급니다. 이때 스크롤바가 사라지면 창의 오른쪽 끝에 맞춘 <Code>position: fixed</Code> 요소가 밀릴 수 있습니다. 그런 요소의 <Code>right</Code> 값에 <Code>--sg-scroll-lock-gap</Code>을 더하세요. <Code>right</Code>가 0이라면 <Code>right: var(--sg-scroll-lock-gap, 0px)</Code>입니다.</>} />}>
        <Demo data-demo="dialogs-sheets">
          <Button variant="tinted" tone="danger" data-case="delete-place" onClick={() => setDialog(true)}>{t({ en: 'Delete place…', ko: '장소 삭제…' })}</Button>
          <Dialog role="alertdialog" data-case="delete-place-dialog" open={dialog} onClose={() => setDialog(false)} icon={<Trash2 />} tone="danger" title={t({ en: 'Delete this place?', ko: '이 장소를 삭제할까요?' })}
            actions={<><Button variant="neutral" data-case="keep-place" onClick={() => setDialog(false)}>{t({ en: 'Cancel', ko: '취소' })}</Button><Button variant="filled" tone="danger" data-case="confirm-delete" onClick={() => { setDialog(false); toast({ title: t({ en: 'Deleted', ko: '삭제했어요' }), action: { label: t({ en: 'Undo', ko: '실행 취소' }), onClick: () => {} } }); }}>{t({ en: 'Delete', ko: '삭제' })}</Button></>}>
            {t({ en: 'Its photos and notes are deleted too, and this can\'t be undone.', ko: '사진과 메모도 함께 지워지고 되돌릴 수 없어요.' })}
          </Dialog>
          <Button variant="neutral" data-case="share-options" onClick={() => setAs(true)}>{t({ en: 'Share options…', ko: '공유 옵션…' })}</Button>
          <ActionSheet open={as} onClose={() => setAs(false)} labels={{ cancel: t({ en: 'Close', ko: '닫기' }) }} title={t({ en: 'Heron Point', ko: '헤론 포인트' })} message={t({ en: 'How would you like to send this place?', ko: '이 장소를 어떻게 보낼까요?' })}
            actions={[{ label: t({ en: 'Copy link', ko: '링크 복사' }), icon: <Copy size={18} /> }, { label: t({ en: 'Save map image', ko: '지도 이미지 저장' }), icon: <Download size={18} /> }, { label: t({ en: 'Remove from list', ko: '목록에서 삭제' }), tone: 'danger', icon: <Trash2 size={18} /> }]} />
          <Button variant="filled" data-case="edit-place" onClick={() => setSheet(true)} startIcon={<Pencil />}>{t({ en: 'Edit place', ko: '장소 편집' })}</Button>
          <Sheet data-case="edit-place-sheet" open={sheet} onClose={() => setSheet(false)} title={t({ en: 'Edit place', ko: '장소 편집' })}
            leading={<Button variant="plain" data-case="sheet-cancel" onClick={() => setSheet(false)}>{t({ en: 'Cancel', ko: '취소' })}</Button>}
            trailing={<Button variant="plain" data-case="sheet-done" style={{ fontWeight: 700 }} onClick={() => { setSheet(false); toast({ title: t({ en: 'Saved', ko: '저장했어요' }), tone: 'success' }); }}>{t({ en: 'Done', ko: '완료' })}</Button>}>
            <Stack gap={4}>
              <TextField label={t({ en: 'Name', ko: '이름' })} defaultValue={t({ en: 'Heron Point', ko: '헤론 포인트' })} clearable />
              <TextField label={t({ en: 'Notes', ko: '메모' })} multiline defaultValue={t({ en: 'Park in the public car park left of the entrance.', ko: '주차는 입구 왼쪽 공영주차장.' })} />
              <ListSection level={3} header={t({ en: 'Options', ko: '옵션' })}><List>
                <ListItem title={t({ en: 'Pin to map', ko: '지도에 고정' })} trailing={<Switch data-case="pin-to-map" defaultChecked aria-label={t({ en: 'Pin to map', ko: '지도에 고정' })} />} />
                <ListItem title={t({ en: 'Save offline', ko: '오프라인 저장' })} trailing={<Switch aria-label={t({ en: 'Save offline', ko: '오프라인 저장' })} />} />
              </List></ListSection>
              <Text variant="footnote" tone="tertiary">{t({ en: 'On a narrow screen, drag the handle or the title down to close.', ko: '좁은 화면에서는 손잡이나 제목 부분을 아래로 끌어 닫을 수 있어요.' })}</Text>
            </Stack>
          </Sheet>
        </Demo>
        <Usage title={t({ en: 'Usage: dialog', ko: '사용법: 대화상자' })} example={OverlaysDialog} code={overlaysDialogSrc} />
        <Usage title={t({ en: 'Usage: action sheet', ko: '사용법: 액션 시트' })} example={OverlaysActionSheet} code={overlaysActionSheetSrc} />
        <Usage title={t({ en: 'Usage: sheet', ko: '사용법: 시트' })} example={OverlaysSheet} code={overlaysSheetSrc} />
      </Section>
      <Drawers />
      <Section id="context-menu-toast" refs={['ContextMenu', 'Toaster', 'useToast']} title={t({ en: 'Context menu · toast', ko: '컨텍스트 메뉴 · 토스트' })} intro={<L
        en={<>Long-press or right-click an item, or press Shift+F10, to open its context menu. If a bar and the toasts share the same screen edge, set <Code>--sg-toaster-inset</Code> on <Code>Toaster</Code> to keep the toasts clear of the bar.</>}
        ko={<>항목을 길게 누르거나 마우스 오른쪽 버튼으로 클릭하면 컨텍스트 메뉴가 열립니다. 키보드에서는 Shift+F10을 누르세요. 토스트와 바가 화면의 같은 쪽에 있다면 <Code>Toaster</Code>의 <Code>--sg-toaster-inset</Code>을 조절해 토스트가 바를 가리지 않게 하세요.</>} />}>
        <Demo data-demo="context-menu-toast" caption={<L
          en="Long-press or right-click the photo, or focus it and press Shift+F10."
          ko="사진을 길게 누르거나 마우스 오른쪽 버튼으로 클릭하세요. 키보드로는 사진에 포커스를 두고 Shift+F10을 누르세요." />}>
          <ContextMenu aria-label={t({ en: 'Photo', ko: '사진' })} menu={<>
            <MenuItem icon={<Share />}>{t({ en: 'Share', ko: '공유' })}</MenuItem><MenuItem icon={<Heart />}>{t({ en: 'Favourite', ko: '즐겨찾기' })}</MenuItem><MenuItem icon={<Copy />}>{t({ en: 'Copy', ko: '복사' })}</MenuItem>
            <MenuSeparator /><MenuItem icon={<Trash2 />} tone="danger">{t({ en: 'Delete', ko: '삭제' })}</MenuItem></>}>
            <button type="button" data-case="photo" style={{ border: 0, padding: 0, borderRadius: 16, overflow: 'hidden', width: 180, height: 120, cursor: 'context-menu' }} aria-label={t({ en: 'Sunset photo', ko: '노을 사진' })}><Photo scene={1} style={{ width: '100%', height: '100%' }} /></button>
          </ContextMenu>
          <Stack direction="row" gap={2} wrap>
          <Button variant="neutral" data-case="toast" onClick={() => toast({ title: t({ en: 'Offline map downloaded', ko: '오프라인 지도를 받았어요' }), description: t({ en: 'Seoul · 312 MB', ko: '서울 · 312 MB' }), tone: 'success' })}>{t({ en: 'Toast', ko: '토스트' })}</Button>
          <Button variant="neutral" data-case="error-toast" onClick={() => toast({ title: t({ en: 'Connection lost', ko: '연결이 끊겼어요' }), tone: 'danger', action: { label: t({ en: 'Try again', ko: '다시 시도' }), onClick: () => {} } })}>{t({ en: 'Error toast', ko: '오류 토스트' })}</Button>
          </Stack>
        </Demo>
        <Usage title={t({ en: 'Usage: toast', ko: '사용법: 토스트' })} example={OverlaysToast} code={overlaysToastSrc} />
        <Usage title={t({ en: 'Usage: context menu', ko: '사용법: 컨텍스트 메뉴' })} example={OverlaysContextMenu} code={overlaysContextMenuSrc} />
      </Section>
    </Page>
  );
}


/* a little console for the top drawer: commands echo into a log that scrolls, newest at the bottom */
function ConsoleBody() {
  const t = useT();
  const help = t({
    en: ['help — list the commands', 'status — server status', 'fps — screen refresh rate', 'clear — clear the log'],
    ko: ['help — 명령 목록', 'status — 서버 상태', 'fps — 화면 주사율', 'clear — 지우기'],
  });
  const [lines, setLines] = useState<string[]>(() => t({ en: ['Satin Glass console · ` opens and closes it', 'Try typing help'], ko: ['Satin Glass 콘솔 · ` 키로 열고 닫아요', 'help를 입력해 보세요'] }));
  const [cmd, setCmd] = useState('');
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => { log.current?.scrollTo({ top: log.current.scrollHeight }); }, [lines]);
  const run = (c: string) => {
    const k = c.trim().toLowerCase();
    if (!k) return;
    if (k === 'clear') { setLines([]); return; }
    const out = k === 'help' ? help
      : k === 'status' ? t({ en: ['api ok · latency 42ms', 'db ok · connections 18/64'], ko: ['api 정상 · 지연 42ms', 'db 정상 · 연결 18/64'] })
      : k === 'fps' ? [`${Math.round(55 + Math.random() * 5)} fps`]
      : [t({ en: `Unknown command: ${k}`, ko: `알 수 없는 명령: ${k}` })];
    setLines((l) => [...l, `> ${c}`, ...out]);
  };
  return (
    <div className="console">
      <div ref={log} className="console__log" role="log" aria-live="polite">{lines.map((l, i) => <div key={i} className={l.startsWith('> ') ? 'console__cmd' : undefined}>{l}</div>)}</div>
      <form className="console__prompt" onSubmit={(e) => { e.preventDefault(); run(cmd); setCmd(''); }}>
        <span aria-hidden="true">&gt;</span>
        <input data-case="console-prompt" aria-label={t({ en: 'Command', ko: '명령' })} value={cmd} onChange={(e) => setCmd(e.target.value)} autoComplete="off" spellCheck={false} data-autofocus />
      </form>
    </div>
  );
}

/* a log for the bottom drawer: a level filter over lines that scroll */
type LogLine = { t: string; lv: 'info' | 'warn' | 'error'; m: string };
function useLogLines(): LogLine[] {
  const t = useT();
  return [
    { t: '14:02:11', lv: 'info', m: t({ en: 'build started · commit c132b91', ko: 'build 시작 · 커밋 c132b91' }) },
    { t: '14:02:13', lv: 'info', m: t({ en: 'pnpm install · from cache (412 packages)', ko: 'pnpm install · 캐시 사용 (412 패키지)' }) },
    { t: '14:02:31', lv: 'warn', m: t({ en: 'tokens: label-tertiary contrast 4.61 (close to the 4.5 minimum)', ko: 'tokens: label-tertiary 대비 4.61 (기준 4.5에 가까움)' }) },
    { t: '14:02:44', lv: 'info', m: t({ en: 'core · react · docs built (38 s)', ko: 'core · react · docs 빌드 완료 (38초)' }) },
    { t: '14:03:20', lv: 'error', m: t({ en: 'e2e 2/4: edge cases · timed out, retrying', ko: 'e2e 2/4: edge cases · 시간 초과, 다시 시도' }) },
    { t: '14:05:02', lv: 'info', m: t({ en: 'e2e 2/4: passed on retry', ko: 'e2e 2/4: 다시 시도해 통과' }) },
    { t: '14:05:40', lv: 'info', m: t({ en: 'pages deployed · webispy.github.io/satin-glass', ko: 'pages 배포 · webispy.github.io/satin-glass' }) },
    { t: '14:05:41', lv: 'info', m: t({ en: 'done · 3 min 30 s', ko: '완료 · 3분 30초' }) },
    /* a busy afternoon after it, so there is a log to grow the drawer for */
    ...Array.from({ length: 36 }, (_, i): LogLine => {
      const m = 6 + i, time = `14:${String(Math.floor(m / 1) % 60).padStart(2, '0')}:${String((i * 17) % 60).padStart(2, '0')}`;
      return i % 11 === 7 ? { t: time, lv: 'error', m: t({ en: `api returned 502 · /orders?page=${i} · retried once`, ko: `api 응답 502 · /orders?page=${i} · 재시도 1회` }) }
        : i % 5 === 3 ? { t: time, lv: 'warn', m: t({ en: `slow request ${820 + i * 13}ms · /search?q=forest`, ko: `느린 요청 ${820 + i * 13}ms · /search?q=숲길` }) }
        : { t: time, lv: 'info', m: `GET /places/${1000 + i * 7} 200 · ${18 + (i * 7) % 40}ms` };
    }),
  ];
}
function LogBody() {
  const t = useT(), lines = useLogLines();
  const [lv, setLv] = useState<'all' | 'warn' | 'error'>('all');
  const shown = lines.filter((l) => lv === 'all' || (lv === 'warn' ? l.lv !== 'info' : l.lv === 'error'));
  return (
    <div className="console">
      <SegmentedControl size="sm" aria-label={t({ en: 'Log level', ko: '로그 레벨' })} value={lv} onChange={setLv} options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, { value: 'warn', label: t({ en: 'Warnings and up', ko: '경고 이상' }) }, { value: 'error', label: t({ en: 'Errors', ko: '오류' }) }]} style={{ alignSelf: 'flex-start' }} />
      <div className="console__log" role="log" aria-label={t({ en: 'Deploy log', ko: '배포 로그' })} tabIndex={0}>{shown.map((l) => <div key={l.t + l.m} className={`log--${l.lv}`}><span className="log__t">{l.t}</span> {l.m}</div>)}</div>
    </div>
  );
}

/* a status bar along the bottom of an app's shell: state on the left, quick settings on the right; the model setting
   opens its menu upwards. On a phone the longest item gives way first */
function StatusBarDemo() {
  const t = useT();
  const toast = useToast();
  const [menu, setMenu] = useState(false), [model, setModel] = useState('large'), [dividers, setDividers] = useState('short');
  const btn = useRef<HTMLButtonElement>(null);
  const models: Record<string, string> = { large: t({ en: 'Large model', ko: '큰 모델' }), small: t({ en: 'Small model', ko: '작은 모델' }) };
  return (
    <>
      <Demo style={{ padding: 0, height: 240, gap: 0, flexDirection: 'column', flexWrap: 'nowrap', alignItems: 'stretch', overflow: 'hidden' }} data-demo="status-bar">
        <AppBar attached level={3} title={t({ en: 'Workspace', ko: '작업 공간' })} />
        <div style={{ flex: 1, padding: 16 }}>
          <SegmentedControl size="sm" aria-label={t({ en: 'Dividers between items', ko: '항목 사이 구분선' })} value={dividers} onChange={setDividers} options={[
            { value: 'none', label: t({ en: 'No dividers', ko: '구분선 없음' }), dataAttributes: { 'data-case': 'none' } }, { value: 'short', label: t({ en: 'Short', ko: '짧게' }), dataAttributes: { 'data-case': 'short' } }, { value: 'full', label: t({ en: 'Full height', ko: '높이 전체' }), dataAttributes: { 'data-case': 'full' } }]} />
        </div>
        <StatusBar dividers={dividers === 'full' ? 'full' : dividers === 'short'} trailing={<>
          <StatusButton ref={btn} data-case="model" icon={<Cpu />} aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((v) => !v)}>{models[model]}</StatusButton>
          <StatusButton data-case="notifications" icon={<Bell />} label={t({ en: 'Notifications', ko: '알림' })} onClick={() => toast({ title: t({ en: 'No new notifications', ko: '새 알림이 없습니다' }) })} />
        </>}>
          <StatusItem icon={<StatusDot status="done" />}>{t({ en: 'Connected', ko: '연결됨' })}</StatusItem>
          <StatusItem icon={<Bot />}>{t({ en: '3 running', ko: '에이전트 3개 실행 중' })}</StatusItem>
          <StatusItem>{t({ en: '1,204 tokens', ko: '토큰 1,204개' })}</StatusItem>
        </StatusBar>
      </Demo>
      <Menu open={menu} onClose={() => setMenu(false)} anchor={btn.current} placement="top-end" aria-label={t({ en: 'Model', ko: '모델' })}>
        <MenuRadioGroup label={t({ en: 'Model', ko: '모델' })} value={model} onChange={(v) => { setModel(v); setMenu(false); }}>
          <MenuItem value="large">{models.large}</MenuItem><MenuItem value="small">{models.small}</MenuItem>
        </MenuRadioGroup>
      </Menu>
    </>
  );
}

/* an attached sidebar beside its page: sections, items with a second line, a search in the header and an action in
   the footer that stay put while the list scrolls */
function AttachedSidebarDemo() {
  const t = useT();
  const [current, setCurrent] = useState('inbox');
  const [query, setQuery] = useState('');
  const projects = [
    { id: 'site', label: t({ en: 'Website redesign', ko: '웹사이트 개편' }), sub: t({ en: '12 open tasks', ko: '남은 할 일 12개' }) },
    { id: 'app', label: t({ en: 'Mobile app', ko: '모바일 앱' }), sub: t({ en: '4 open tasks', ko: '남은 할 일 4개' }) },
    { id: 'billing', label: t({ en: 'Billing migration to the new payment provider', ko: '결제 시스템을 새 대행사로 이전' }), sub: t({ en: 'Due Friday', ko: '금요일 마감' }) },
    { id: 'help', label: t({ en: 'Help centre', ko: '고객센터' }), sub: t({ en: 'No open tasks', ko: '남은 할 일 없음' }) },
    { id: 'brand', label: t({ en: 'Brand refresh', ko: '브랜드 리뉴얼' }), sub: t({ en: 'Paused', ko: '보류' }) },
  ];
  const shown = projects.filter((p) => p.label.toLowerCase().includes(query.trim().toLowerCase()));
  const views = [
    { id: 'inbox', label: t({ en: 'Inbox', ko: '받은 편지함' }), icon: <Mail />, count: 12 },
    { id: 'mine', label: t({ en: 'Assigned to me', ko: '내게 할당됨' }), icon: <User />, count: 3 },
  ];
  const all = [...views.map((v) => ({ id: v.id, label: v.label, sub: undefined as string | undefined })), ...projects];
  const open = all.find((x) => x.id === current)!;
  return (
    <Demo style={{ padding: 0, height: 360, gap: 0, flexWrap: 'nowrap', alignItems: 'stretch', overflow: 'hidden' }} data-demo="sidebar-attached">
      <Sidebar attached className="docs-attached__bar" aria-label={t({ en: 'Workspace', ko: '작업 공간' })}
        header={<SearchField value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t({ en: 'Find a project', ko: '프로젝트 찾기' })} label={t({ en: 'Find a project', ko: '프로젝트 찾기' })} />}
        footer={<Button variant="tinted" size="sm" block startIcon={<Plus />}>{t({ en: 'New project', ko: '새 프로젝트' })}</Button>}>
        {views.map((v) => <SidebarItem key={v.id} icon={v.icon} count={v.count} selected={current === v.id} onClick={() => setCurrent(v.id)}>{v.label}</SidebarItem>)}
        <SidebarSection header={t({ en: 'Projects', ko: '프로젝트' })}>
          {shown.map((p) => <SidebarItem key={p.id} subtitle={p.sub} selected={current === p.id} onClick={() => setCurrent(p.id)}>{p.label}</SidebarItem>)}
          {!shown.length && <Text variant="footnote" tone="tertiary" style={{ padding: '8px 10px' }}>{t({ en: 'No project matches.', ko: '일치하는 프로젝트가 없습니다.' })}</Text>}
        </SidebarSection>
      </Sidebar>
      <div className="docs-attached__page">
        <Text variant="title-3" as="h3">{open.label}</Text>
        {open.sub && <Text variant="subhead" tone="secondary">{open.sub}</Text>}
      </div>
    </Demo>
  );
}
