import { useEffect, useState } from 'react';
import {
  Avatar, Button, Calendar, Checkbox, ChoiceList, Code, Combobox, DatePicker, DateRangePicker, RangeCalendar, type DateRange, List, ListItem, ListSection, Radio, RadioGroup, Select, Stack, Switch, Text, TimePicker, TimeWheel, DateTimePicker, toDateTimeString,
  WeekdayPicker, Wheel, WheelGroup, describeWeekdays, useToast,
} from '@satin-glass/react';
import { Bike, Car, Footprints, Train, Ship, Moon, Sun, Monitor, Wifi, Bell, MapPin } from 'lucide-react';
import { Demo, Page, Section, Usage } from '../shared';
import { L, useLocale, useT } from '../i18n';
import { useData } from '../data';
import CheckboxExample from '../examples/selection-checkbox';
import checkboxSrc from '../examples/selection-checkbox?raw';
import SelectExample from '../examples/selection-select';
import selectSrc from '../examples/selection-select?raw';
import DateExample from '../examples/selection-date';
import dateSrc from '../examples/selection-date?raw';
import ComboboxExample from '../examples/selection-combobox';
import comboboxSrc from '../examples/selection-combobox?raw';
import DateRangeExample from '../examples/selection-date-range';
import dateRangeSrc from '../examples/selection-date-range?raw';
import DateTimeExample from '../examples/selection-datetime';
import dateTimeSrc from '../examples/selection-datetime?raw';
import RadioExample from '../examples/selection-radio';
import radioSrc from '../examples/selection-radio?raw';
import ChoiceListExample from '../examples/selection-choice-list';
import choiceListSrc from '../examples/selection-choice-list?raw';
import TimeExample from '../examples/selection-time';
import timeSrc from '../examples/selection-time?raw';
import TimeWheelExample from '../examples/selection-time-wheel';
import timeWheelSrc from '../examples/selection-time-wheel?raw';
import WeekdayExample from '../examples/selection-weekday';
import weekdaySrc from '../examples/selection-weekday?raw';
import WheelExample from '../examples/selection-wheel';
import wheelSrc from '../examples/selection-wheel?raw';

function useAmenities() {
  const t = useT();
  return [
    ['parking', t({ en: 'Parking', ko: '주차장' })], ['pets', t({ en: 'Pets allowed', ko: '반려동물 동반' })],
    ['toilet', t({ en: 'Restrooms', ko: '화장실' })], ['night', t({ en: 'Open at night', ko: '야간 개방' })],
  ] as const;
}

export function Selection() {
  const t = useT(), locale = useLocale();
  const AMENITIES = useAmenities();
  const [agree, setAgree] = useState(false);
  const [rules, setRules] = useState(false);
  const [am, setAm] = useState<string[]>(['parking']);
  const [mode, setMode] = useState('walk');
  const [unit, setUnit] = useState('km');
  const [region, setRegion] = useState<string | null>(null);
  const [date, setDate] = useState<Date | null>(null);
  const [cal, setCal] = useState<Date | null>(new Date());
  const [departure, setDeparture] = useState<string | null>(null);
  const [notif, setNotif] = useState<string[]>(['sunset']);
  const [appearance, setAppearance] = useState('system');
  const [route, setRoute] = useState('bike');
  const [places, setPlaces] = useState<string[]>(['cafe', 'park']);
  const placeOptions = [['bakery', 'Bakeries', '빵집'], ['cafe', 'Cafés', '카페'], ['museum', 'Museums', '박물관'], ['park', 'Parks', '공원'], ['market', 'Markets', '시장'], ['gallery', 'Galleries', '갤러리'], ['view', 'Viewpoints', '전망대']].map(([value, en, ko]) => ({ value, label: t({ en, ko }) }));
  const [birth, setBirth] = useState<Date | null>(null);
  const [meet, setMeet] = useState<string | null>(null);
  const [al, setAl] = useState({ time: '07:30', days: [1, 2, 3, 4, 5], on: true });
  const [stay, setStay] = useState<DateRange | null>(null);
  const [trip, setTrip] = useState<DateRange | null>(null);
  const [report, setReport] = useState<DateRange | null>(null);
  const putAlarm = (patch: Partial<typeof al>) => setAl((a) => ({ ...a, ...patch }));
  const [fCat, setFCat] = useState('all'), [fSort, setFSort] = useState('new'), [fShip, setFShip] = useState('all');
  const toast = useToast();
  const all = am.length === AMENITIES.length, some = am.length > 0 && !all;
  /* three months on, kept in its month: 30 November gives the end of February, not March */
  const now = new Date(), maxDate = new Date(now.getFullYear(), now.getMonth() + 3, Math.min(now.getDate(), new Date(now.getFullYear(), now.getMonth() + 4, 0).getDate()));
  /* a few sold-out nights in the next weeks (the hotel demo): two together, and two alone three days apart, so that
     whatever the day, some month shows one alone with free nights either side in it (with one alone, on about two days
     a month it was the first or last of its month, and the range suite found none to try) */
  /* counted in calendar days, so that a change to or from summer time never puts two on one offset */
  const dayOf = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5;
  const soldOut = (d: Date) => { const n = dayOf(d) - dayOf(new Date()); return n === 9 || n === 10 || n === 23 || n === 26; };
  /* the demos that show another locale show the one the page is not in */
  const otherLocale = t({ en: 'ko-KR', ko: 'en-US' });
  return (
    <Page title={t({ en: 'Selection', ko: '선택' })} intro={<L
      en="Checkboxes, radios, choice lists, selects, date, range and time pickers, wheels and comboboxes. Checkboxes and radios are real inputs, so form submission, the keyboard and screen readers work as usual."
      ko="체크박스, 라디오, 선택 목록, 셀렉트, 날짜·기간·시간 선택기, 휠, 콤보박스입니다. 체크박스와 라디오는 실제 input이라 폼 제출·키보드·스크린 리더가 그대로 동작합니다." />}>
      <Section id="checkbox" refs={['Checkbox']} title={t({ en: 'Checkbox', ko: '체크박스' })} intro={<L
        en="A set that is only partly chosen can show as indeterminate."
        ko="일부만 선택된 상태(indeterminate)도 표시할 수 있습니다." />}>
        <div className="grid grid--2">
          <Demo col>
            <Checkbox data-case="all-amenities" label={t({ en: 'All amenities', ko: '편의시설 모두' })} indeterminate={some} checked={all} onChange={(on) => setAm(on ? AMENITIES.map(([k]) => k) : [])} />
            <Stack gap={3} style={{ paddingInlineStart: 32 }}>
              {AMENITIES.map(([k, l]) => <Checkbox key={k} data-case={k} label={l} checked={am.includes(k)} onChange={(on) => setAm((x) => (on ? [...x, k] : x.filter((y) => y !== k)))} />)}
            </Stack>
          </Demo>
          <Demo col>
            <Checkbox label={t({ en: 'I agree to the terms of use', ko: '이용 약관에 동의' })} description={t({ en: 'Place details are kept up to date by the community.', ko: '장소 정보는 커뮤니티 기여로 갱신돼요.' })} checked={agree} onChange={setAgree} />
            <Checkbox data-case="marketing" label={t({ en: 'Marketing emails (optional)', ko: '마케팅 수신 (선택)' })} defaultChecked />
            <Checkbox label={t({ en: 'Disabled', ko: '비활성' })} disabled />
            <Button variant="filled" disabled={!agree} onClick={() => toast({ title: t({ en: 'Saved', ko: '저장했어요' }), tone: 'success' })}>{t({ en: 'Continue', ko: '계속' })}</Button>
          </Demo>
        </div>
        <Demo col data-demo="checkbox-error" caption={<L
          en={<><Code>error</Code> marks the box, by its edge and not by colour alone, and says why under the label. <Code>error={'{true}'}</Code> marks only the box, for a message shown elsewhere.</>}
          ko={<><Code>error</Code>는 상자에 색과 테두리 모양으로 오류를 표시하고 라벨 아래에 이유를 보여 줍니다. 문구를 다른 곳에 보여 줄 때는 <Code>error={'{true}'}</Code>로 상자에만 표시합니다.</>} />}>
          <Checkbox data-case="error-terms" label={t({ en: 'I have read the park rules', ko: '공원 이용 규칙을 읽었습니다' })} checked={rules} onChange={setRules} error={!rules && t({ en: 'Read the rules to continue', ko: '계속하려면 규칙을 확인하세요' })} />
          <Checkbox data-case="error-described" label={t({ en: 'Bring my dog', ko: '반려견과 함께 방문' })} description={t({ en: 'Dogs stay on a lead in the park.', ko: '공원에서는 목줄을 매야 합니다.' })} defaultChecked error={t({ en: 'Dogs are not allowed on this trail', ko: '이 산책로에는 반려견이 들어갈 수 없습니다' })} />
          <Checkbox data-case="error-mixed" label={t({ en: 'All facilities', ko: '모든 편의시설' })} indeterminate error />
          <Checkbox data-case="error-bare" label={t({ en: 'Night visit', ko: '야간 방문' })} error />
        </Demo>
        <Usage example={CheckboxExample} code={checkboxSrc} />
      </Section>

      <Section id="radio" refs={['RadioGroup', 'Radio']} title={t({ en: 'Radio', ko: '라디오' })} intro={<L
        en="Moving focus with the arrow keys chooses at once, and Tab enters the group at the chosen option."
        ko="방향키로 포커스를 옮기면 바로 선택되고, Tab으로 그룹에 들어오면 선택된 항목에 포커스가 갑니다." />}>
        <Demo style={{ alignItems: 'flex-start' }}>
          <RadioGroup data-case="travel-mode" label={t({ en: 'Travel mode', ko: '이동 수단' })} value={mode} onChange={setMode}>
            <Radio value="walk" label={t({ en: 'Walk', ko: '도보' })} description={t({ en: 'Includes stairs and slopes', ko: '계단·오르막 포함' })} />
            <Radio value="bike" data-case="bike" label={t({ en: 'Bike', ko: '자전거' })} />
            <Radio value="car" data-case="car" label={t({ en: 'Car', ko: '자동차' })} />
            <Radio value="boat" data-case="boat" label={t({ en: 'Ferry (suspended)', ko: '배 (운항 중단)' })} disabled />
          </RadioGroup>
          <RadioGroup label={t({ en: 'Units', ko: '단위' })} direction="row" value={unit} onChange={setUnit}>
            <Radio value="km" label={t({ en: 'Kilometres', ko: '킬로미터' })} /><Radio value="mi" label={t({ en: 'Miles', ko: '마일' })} />
          </RadioGroup>
        </Demo>
        <Usage example={RadioExample} code={radioSrc} />
      </Section>

      <Section id="choice-list" refs={['ChoiceList', 'ChoiceOption']} title={t({ en: 'Choice list', ko: '선택 목록' })} intro={<L
        en="As on a settings screen, the rows of the list are the options. A list takes one choice, or several with multiple. The title alone names an option; the line under it and the trailing slot are read as its description."
        ko="설정 화면처럼 목록의 행이 곧 선택지입니다. 하나만 선택하거나, multiple을 지정하면 여러 개를 선택합니다. 선택지의 이름은 제목뿐이고, 아래 줄과 행 끝의 내용(trailing)은 설명으로 읽힙니다." />}>
        <div className="grid grid--2">
          <ListSection level={3} header={t({ en: 'Appearance', ko: '화면 모드' })}>
            <ChoiceList data-case="appearance" aria-label={t({ en: 'Appearance', ko: '화면 모드' })} value={appearance} onChange={setAppearance} options={[
              { value: 'light', label: t({ en: 'Light', ko: '라이트' }), icon: <Sun />, tileColor: 'var(--sg-amber-500)' },
              { value: 'dark', label: t({ en: 'Dark', ko: '다크' }), icon: <Moon />, tileColor: 'var(--sg-iris-700)' },
              { value: 'system', label: t({ en: 'System', ko: '시스템 설정' }), description: t({ en: 'Follows the device setting', ko: '기기 설정을 따라요' }), icon: <Monitor />, tileColor: 'var(--sg-slate-500)' },
            ]} />
          </ListSection>
          <ListSection level={3} header={t({ en: 'Notify me about', ko: '알림 받을 항목' })} footer={t({ en: `${notif.length} selected`, ko: `${notif.length}개 선택` })}>
            <ChoiceList multiple data-case="notify" aria-label={t({ en: 'Notify me about', ko: '알림 받을 항목' })} value={notif} onChange={setNotif} options={[
              { value: 'sunset', label: t({ en: '30 minutes before sunset', ko: '일몰 30분 전' }) },
              { value: 'weather', label: t({ en: 'Weather alerts', ko: '날씨 경보' }) },
              { value: 'nearby', label: t({ en: 'New places nearby', ko: '가까운 새 장소' }) },
              { value: 'beta', label: t({ en: 'Beta features', ko: '베타 기능' }), description: t({ en: 'Coming soon', ko: '준비 중' }), disabled: true },
            ]} />
          </ListSection>
          <ListSection level={3} header={t({ en: 'Route to the trailhead', ko: '등산로 입구까지' })} footer={t({ en: 'Plain icons without a tile, and the time each route takes at the end of the row.', ko: '타일 없는 아이콘을 쓰고, 행 끝에 걸리는 시간을 보여 줍니다.' })}>
            <ChoiceList data-case="route" aria-label={t({ en: 'Route to the trailhead', ko: '등산로 입구까지' })} value={route} onChange={setRoute} options={[
              { value: 'walk', label: t({ en: 'Walk', ko: '도보' }), icon: <Footprints />, plainIcon: true, trailing: t({ en: '48 min', ko: '48분' }) },
              { value: 'bike', label: t({ en: 'Bike', ko: '자전거' }), description: t({ en: 'Shared bikes at the station', ko: '역 앞 공유 자전거' }), icon: <Bike />, plainIcon: true, trailing: t({ en: '17 min', ko: '17분' }) },
              { value: 'bus', label: t({ en: 'Train and bus', ko: '기차와 버스' }), icon: <Train />, plainIcon: true, trailing: t({ en: '26 min', ko: '26분' }) },
              { value: 'ferry', label: t({ en: 'Ferry', ko: '배' }), icon: <Ship />, plainIcon: true, trailing: t({ en: 'Coming soon', ko: '준비 중' }), disabled: true },
            ]} />
          </ListSection>
          <ListSection level={3} header={t({ en: 'Places to show', ko: '보여 줄 장소' })} style={{ gridColumn: '1 / -1' }} footer={t({ en: 'columns={3} and density="compact": up to three columns, fewer where the list is narrow.', ko: 'columns={3}과 density="compact": 최대 세 열로 배치되며, 목록이 좁으면 열이 줄어듭니다.' })}>
            <ChoiceList multiple columns={3} density="compact" data-case="places" aria-label={t({ en: 'Places to show', ko: '보여 줄 장소' })} value={places} onChange={setPlaces} options={placeOptions} />
          </ListSection>
          <ListSection level={3} header={t({ en: 'Places, as cells', ko: '셀 형태의 장소' })} style={{ gridColumn: '1 / -1' }} footer={t({ en: 'variant="cells": each option its own cell.', ko: 'variant="cells": 선택지마다 셀이 따로 있습니다.' })}>
            <ChoiceList multiple columns={3} density="compact" variant="cells" data-case="places-cells" aria-label={t({ en: 'Places, as cells', ko: '셀 형태의 장소' })} value={places} onChange={setPlaces} options={placeOptions} />
          </ListSection>
        </div>
        <Usage example={ChoiceListExample} code={choiceListSrc} />
      </Section>

      <Section id="select" refs={['Select', 'SelectOption']} title={t({ en: 'Select', ko: '셀렉트' })} intro={<L
        en="Focus stays on the button while ↑↓ move through the options and Enter chooses, and typing jumps to the option that starts with those letters."
        ko="포커스는 버튼에 둔 채 ↑↓로 항목 사이를 이동하고 Enter로 선택하며, 글자를 입력하면 그 글자로 시작하는 항목으로 이동합니다." />}>
        <div className="grid grid--2">
          <Demo col>
            <Select data-case="travel-mode-select" label={t({ en: 'Travel mode', ko: '이동 수단' })} value={mode} onChange={setMode} options={[
              { value: 'walk', label: t({ en: 'Walk', ko: '도보' }), icon: <Footprints />, dataAttributes: { 'data-case': 'walk' } },
              { value: 'bike', label: t({ en: 'Bike', ko: '자전거' }), icon: <Bike />, dataAttributes: { 'data-case': 'bike' } },
              { value: 'car', label: t({ en: 'Car', ko: '자동차' }), icon: <Car />, description: t({ en: 'Only where you can park', ko: '주차 가능한 곳만' }) },
              { value: 'train', label: t({ en: 'Train', ko: '기차' }), icon: <Train />, disabled: true },
            ]} />
            <Select data-case="region" label={t({ en: 'Region', ko: '지역' })} placeholder={t({ en: 'Choose a region', ko: '지역 선택' })} value={region} onChange={setRegion} helperText={t({ en: 'Narrows the places to this region', ko: '장소 목록이 이 지역으로 좁혀져요' })} name="region" options={[
              { label: t({ en: 'Seoul area', ko: '수도권' }), options: [{ value: 'seoul', label: t({ en: 'Seoul', ko: '서울' }) }, { value: 'incheon', label: t({ en: 'Incheon', ko: '인천' }) }, { value: 'gyeonggi', label: t({ en: 'Gyeonggi', ko: '경기' }) }] },
              { label: t({ en: 'Gangwon · Chungcheong', ko: '강원·충청' }), options: [{ value: 'gangwon', label: t({ en: 'Gangwon', ko: '강원' }) }, { value: 'chungbuk', label: t({ en: 'North Chungcheong', ko: '충북' }) }, { value: 'chungnam', label: t({ en: 'South Chungcheong', ko: '충남' }) }, { value: 'daejeon', label: t({ en: 'Daejeon', ko: '대전' }) }] },
              { label: t({ en: 'Yeongnam', ko: '영남' }), options: [{ value: 'busan', label: t({ en: 'Busan', ko: '부산' }) }, { value: 'daegu', label: t({ en: 'Daegu', ko: '대구' }) }, { value: 'ulsan', label: t({ en: 'Ulsan', ko: '울산' }) }, { value: 'gyeongbuk', label: t({ en: 'North Gyeongsang', ko: '경북' }) }, { value: 'gyeongnam', label: t({ en: 'South Gyeongsang', ko: '경남' }) }] },
              { label: t({ en: 'Honam · Jeju', ko: '호남·제주' }), options: [{ value: 'gwangju', label: t({ en: 'Gwangju', ko: '광주' }) }, { value: 'jeonbuk', label: t({ en: 'North Jeolla', ko: '전북' }) }, { value: 'jeonnam', label: t({ en: 'South Jeolla', ko: '전남' }) }, { value: 'jeju', label: t({ en: 'Jeju', ko: '제주' }) }] },
            ]} />
            <Select label={t({ en: 'Required', ko: '필수 항목' })} placeholder={t({ en: 'Choose one', ko: '선택하세요' })} error={t({ en: 'Choose an option', ko: '하나를 선택해 주세요' })} options={[{ value: 'a', label: t({ en: 'A', ko: '가' }) }, { value: 'b', label: t({ en: 'B', ko: '나' }) }]} />
          </Demo>
          <Demo col>
            <Text variant="subhead" tone="secondary">{t({ en: 'Inside a list row (inline)', ko: '목록 행 안에서 (inline)' })}</Text>
            <List>
              <ListItem leading={<MapPin />} tileColor="var(--sg-coral-500)" title={t({ en: 'Distance unit', ko: '거리 단위' })} trailing={<Select variant="inline" data-case="distance-unit" aria-label={t({ en: 'Distance unit', ko: '거리 단위' })} value={unit} onChange={setUnit} options={[{ value: 'km', label: t({ en: 'Kilometres', ko: '킬로미터' }) }, { value: 'mi', label: t({ en: 'Miles', ko: '마일' }), dataAttributes: { 'data-case': 'miles' } }]} />} />
              <ListItem leading={<Wifi />} tileColor="var(--sg-azure-500)" title={t({ en: 'Map downloads', ko: '지도 다운로드' })} trailing={<Select variant="inline" data-case="map-downloads" aria-label={t({ en: 'Map downloads', ko: '지도 다운로드' })} defaultValue="wifi" options={[{ value: 'wifi', label: t({ en: 'Wi‑Fi only', ko: 'Wi‑Fi에서만' }) }, { value: 'always', label: t({ en: 'Always', ko: '항상' }) }, { value: 'never', label: t({ en: 'Never', ko: '안 함' }) }]} />} />
              <ListItem leading={<Bell />} tileColor="var(--sg-rose-500)" title={t({ en: 'Sound', ko: '소리' })} trailing={<Select variant="inline" data-case="sound" aria-label={t({ en: 'Sound', ko: '소리' })} defaultValue="chime" placement="bottom-end" options={[{ value: 'chime', label: t({ en: 'Chime', ko: '차임' }) }, { value: 'bell', label: t({ en: 'Bell', ko: '종' }) }, { value: 'none', label: t({ en: 'None', ko: '없음' }) }]} />} />
            </List>
          </Demo>
        </div>
        <Usage example={SelectExample} code={selectSrc} />
      </Section>

      <Section id="filter-select" title={t({ en: 'Filter select', ko: '필터 셀렉트' })} intro={<L
        en='Small pill selects to line up above a list or a table (variant="filter"). Each shows its name with the current value, as in ‘Category All’, and screen readers read it that way.'
        ko="목록이나 표 위에 나란히 놓는 알약 모양의 작은 셀렉트입니다(variant=&quot;filter&quot;). ‘분류 전체’처럼 이름과 현재 값을 함께 보여 주고, 스크린 리더도 그렇게 읽습니다." />}>
        <Demo data-demo="filter-select">
          <Select variant="filter" data-case="category" label={t({ en: 'Category', ko: '분류' })} value={fCat} onChange={setFCat} options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, { value: 'wear', label: t({ en: 'Clothing', ko: '의류' }) }, { value: 'home', label: t({ en: 'Home', ko: '생활' }) }, { value: 'kitchen', label: t({ en: 'Kitchen', ko: '주방' }), dataAttributes: { 'data-case': 'kitchen' } }, { value: 'digital', label: t({ en: 'Digital', ko: '디지털' }) }]} />
          <Select variant="filter" label={t({ en: 'Delivery', ko: '배송' })} value={fShip} onChange={setFShip} options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, { value: 'today', label: t({ en: 'Ships today', ko: '오늘 출발' }) }, { value: 'free', label: t({ en: 'Free delivery', ko: '무료 배송' }) }]} />
          <Select variant="filter" data-case="sort" label={t({ en: 'Sort', ko: '정렬' })} value={fSort} onChange={setFSort} options={[{ value: 'new', label: t({ en: 'Newest', ko: '최신순' }) }, { value: 'sold', label: t({ en: 'Best selling', ko: '판매량순' }) }, { value: 'low', label: t({ en: 'Price: low to high', ko: '낮은 가격순' }) }, { value: 'high', label: t({ en: 'Price: high to low', ko: '높은 가격순' }), dataAttributes: { 'data-case': 'high-to-low' } }]} />
        </Demo>
      </Section>

      <Section id="date" refs={['DatePicker', 'Calendar']} title={t({ en: 'Date', ko: '날짜' })} intro={<L
        en='The arrow keys move a day or a week, PageUp/PageDown a month (with Shift, a year). On a touch screen, a sideways swipe across the days turns the month. Pressing the year or month at the top opens a grid to choose from; in the year grid, typing 1, 9, 8, 0 goes to 1980. With clearable, the panel has a Clear button when it opens with a value: try the visit date. On a narrow touch screen the date and time fields open in a sheet from the bottom of the screen; presentation="popover" keeps the panel beside the field.'
        ko="방향키로 하루·한 주, PageUp/PageDown으로 한 달(Shift와 함께 누르면 1년)씩 이동합니다. 터치 화면에서는 날짜를 좌우로 밀어 달을 넘깁니다. 위쪽의 연도나 월을 누르면 고를 수 있는 그리드가 열리고, 연도 그리드에서 1·9·8·0을 차례로 입력하면 1980년으로 갑니다. clearable을 켠 필드에서는 값이 있을 때 패널을 열면 지우기 버튼이 보입니다. 방문 날짜에서 확인해 보세요. 폭이 좁은 터치 화면에서는 날짜·시간 필드가 화면 아래에서 올라오는 시트로 열리고, presentation을 popover로 지정하면 그대로 필드 옆에 열립니다." />}>
        <div className="grid grid--2 grid--top">
          <Demo col data-demo="date">
            <DatePicker data-case="birth" label={t({ en: 'Date of birth', ko: '생년월일' })} locale={locale} value={birth} onChange={setBirth} openTo="year" defaultMonth={new Date(1990, 0, 1)} min={new Date(1920, 0, 1)} max={new Date()} name="birth" helperText={t({ en: 'Year → month → day', ko: '연도 → 월 → 날짜 순서로' })} />
            <DatePicker data-case="birth-wheels" label={t({ en: 'Date of birth (wheels)', ko: '생년월일 (휠로 선택)' })} locale={locale} monthPicker="wheel" openTo="month" defaultMonth={new Date(1990, 0, 1)} min={new Date(1920, 0, 1)} max={new Date()} helperText="monthPicker=&quot;wheel&quot;" />
            <DatePicker data-case="visit" clearable onClear={() => setDate(null)} label={t({ en: 'Visit date', ko: '방문 날짜' })} locale={locale} value={date} onChange={setDate} min={new Date()} max={maxDate} helperText={t({ en: 'Within 3 months of today', ko: '오늘부터 3개월 이내' })} name="visit" />
            <DatePicker data-case="weekends" label={t({ en: 'Weekends only (weekdays disabled)', ko: '주말만 (평일 선택 불가)' })} locale={locale} isDateDisabled={(d) => d.getDay() !== 0 && d.getDay() !== 6} />
            <DatePicker data-case="date-other-locale" label={t({ en: 'Korean, Monday first', ko: '영어(English), 월요일 시작' })} locale={otherLocale} weekStartsOn={1} />
          </Demo>
          <Demo center data-demo="calendar">
            <Calendar value={cal} onChange={setCal} locale={locale} aria-label={t({ en: 'Calendar', ko: '달력' })} />
          </Demo>
        </div>
        <Usage title={t({ en: 'Usage: date picker', ko: '사용법: 날짜 선택기' })} example={DateExample} code={dateSrc} />
      </Section>

      <Combos />

      <Section id="date-range" refs={['DateRangePicker', 'RangeCalendar']} title={t({ en: 'Date range', ko: '기간' })} intro={<L
        en="The first day pressed is the start, the second the end; pressing a day before the start, or one the range cannot reach, starts again from that day. The line below says what to choose next and how long the range is."
        ko="첫 번째로 누른 날이 시작, 두 번째가 끝이고, 시작보다 앞선 날이나 기간으로 이을 수 없는 날을 누르면 그날부터 다시 시작합니다. 아래 줄은 지금 무엇을 선택할 차례인지와 기간의 길이를 알려 줍니다." />}>
        <div className="grid grid--2">
          <Demo col data-demo="range">
            <DateRangePicker label={t({ en: 'Stay', ko: '숙박 일정' })} locale={locale} value={stay} onChange={setStay} unit="nights" labels={{ start: t({ en: 'check-in', ko: '체크인' }), end: t({ en: 'check-out', ko: '체크아웃' }) }} minLength={1} maxLength={14}
              min={new Date()} max={maxDate} isDateDisabled={(d) => soldOut(d)} name="stay" helperText={t({ en: 'Up to 14 nights · struck-through nights are full', ko: '최대 14박 · 줄 그은 날은 만실' })} />
            <DateRangePicker clearable onClear={() => setTrip(null)} label={t({ en: 'Holiday', ko: '휴가 기간' })} locale={locale} value={trip} onChange={setTrip} maxLength={29} months={2} helperText={t({ en: 'Up to 30 days · two months when the window has room', ko: '최대 30일 · 창이 넓으면 두 달' })} />
            <DateRangePicker label={t({ en: 'Report period', ko: '보고서 기간' })} locale={locale} value={report} onChange={setReport} max={new Date()} defaultMonth={new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1)} helperText={t({ en: 'Up to today', ko: '오늘까지' })} />
            <Stack direction="row" gap={2} wrap>
              {([[t({ en: 'Last 7 days', ko: '최근 7일' }), 6], [t({ en: 'Last 30 days', ko: '최근 30일' }), 29]] as const).map(([l, n]) => {
                const end = new Date(); end.setHours(12, 0, 0, 0); const start = new Date(end); start.setDate(end.getDate() - n);
                return <Button key={l} size="sm" variant="tinted" onClick={() => setReport({ start, end })}>{l}</Button>;
              })}
              <Button size="sm" variant="plain" onClick={() => setReport(null)}>{t({ en: 'Clear', ko: '지우기' })}</Button>
            </Stack>
            <Text variant="footnote" tone="secondary">{report
              ? t({ en: `Report: ${report.start.toLocaleDateString(locale, { dateStyle: 'medium' })} – ${report.end.toLocaleDateString(locale, { dateStyle: 'medium' })}`, ko: `보고서: ${report.start.toLocaleDateString(locale)} – ${report.end.toLocaleDateString(locale)}` })
              : t({ en: 'No report period', ko: '보고서 기간 없음' })}</Text>
          </Demo>
          <Demo center data-demo="range-calendar">
            <RangeCalendar aria-label={t({ en: 'Trip dates', ko: '여행 일정' })} locale={locale} unit="nights" labels={{ start: t({ en: 'departure', ko: '가는 날' }), end: t({ en: 'return', ko: '오는 날' }) }} minLength={1} min={new Date()} />
          </Demo>
        </div>
        <Demo center data-demo="range-two" caption={<L
          en="months={2}: two months side by side, one band across both; when narrow, it shows one month."
          ko="months={2}: 두 달을 나란히 보여 주고 띠는 두 달에 걸쳐 이어지며, 폭이 좁으면 한 달만 보여 줍니다." />}>
          <RangeCalendar months={2} aria-label={t({ en: 'Booking dates', ko: '예약 일정' })} locale={locale} unit="nights" minLength={1} min={new Date()} />
        </Demo>
        <Usage title={t({ en: 'Usage: date range picker', ko: '사용법: 기간 선택기' })} example={DateRangeExample} code={dateRangeSrc} />
      </Section>

      <Section id="time-and-weekdays" refs={['TimePicker', 'TimeWheel', 'WeekdayPicker', 'describeWeekdays']} title={t({ en: 'Time and weekdays', ko: '시간과 요일' })} intro={<L
        en="Times are chosen on wheels: flick, drag or scroll a wheel, press a row, or use the up and down arrows or number keys. The weekday picker chooses several days, and describeWeekdays puts them into words, such as ‘Weekdays’ or ‘Mon, Wed, Fri’."
        ko="시간은 휠을 튕기거나 끌거나 스크롤하거나 칸을 눌러 선택하고, 키보드로는 위아래 방향키나 숫자 입력을 씁니다. 요일 선택기로는 여러 요일을 선택하고, describeWeekdays는 선택한 요일을 ‘주중’, ‘월, 수, 금’처럼 말로 바꿔 줍니다." />}>
        <div className="grid grid--2">
          <Demo col data-demo="time">
            <TimePicker data-case="meet" clearable onClear={() => setMeet(null)} label={t({ en: 'Meeting starts', ko: '회의 시작' })} locale={locale} value={meet} onChange={setMeet} minuteStep={5} name="meet" helperText={t({ en: 'In 5-minute steps', ko: '5분 단위' })} />
            <TimePicker data-case="hour24" label={t({ en: '24-hour clock', ko: '24시간제' })} locale={locale} hour12={false} defaultValue="18:45" />
            <TimePicker data-case="time-other-locale" label={t({ en: 'Korean (ko-KR)', ko: '영어 표기 (en-US)' })} locale={otherLocale} defaultValue="21:15" />
            <Stack gap={1.5}>
              <Text variant="footnote" tone="secondary" style={{ fontWeight: 620 }}>{t({ en: 'Opening days', ko: '영업일' })}</Text>
              <WeekdayPicker aria-label={t({ en: 'Opening days', ko: '영업일' })} locale={locale} defaultValue={[1, 2, 3, 4, 5]} weekStartsOn={1} size="sm" />
            </Stack>
          </Demo>
          <Demo col data-demo="alarm">
            <ListSection level={3} header={t({ en: 'Alarm', ko: '알람' })} footer={t({ en: `Repeat: ${describeWeekdays(al.days, { locale })}`, ko: `반복: ${describeWeekdays(al.days, { locale })}` })}>
              <List>
                <ListItem title={<span className="alarm-time" style={{ opacity: al.on ? 1 : 0.5 }}>{new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, +al.time.slice(0, 2), +al.time.slice(3)))}</span>}
                  trailing={<Switch checked={al.on} onChange={(on) => putAlarm({ on })} aria-label={t({ en: 'Alarm on', ko: '알람 켜기' })} />} />
              </List>
            </ListSection>
            <TimeWheel aria-label={t({ en: 'Alarm time', ko: '알람 시간' })} locale={locale} value={al.time} onChange={(time) => putAlarm({ time })} disabled={!al.on} />
            <WeekdayPicker aria-label={t({ en: 'Repeat on', ko: '반복 요일' })} locale={locale} value={al.days} onChange={(days) => putAlarm({ days })} disabled={!al.on} style={{ marginInline: 'auto' }} />
          </Demo>
        </div>
        <Usage title={t({ en: 'Usage: time picker', ko: '사용법: 시간 선택기' })} example={TimeExample} code={timeSrc} />
        <Usage title={t({ en: 'Usage: time wheel', ko: '사용법: 시간 휠' })} example={TimeWheelExample} code={timeWheelSrc} />
        <Usage title={t({ en: 'Usage: weekday picker', ko: '사용법: 요일 선택기' })} example={WeekdayExample} code={weekdaySrc} />
      </Section>

      <Section id="date-and-time" refs={['DateTimePicker', 'toDateTimeString']} title={t({ en: 'Date and time', ko: '날짜와 시간' })} intro={<L
        en="A day on the calendar and a time on the wheels, in one field. Nothing is applied until you press Done (or Enter on a wheel), or leave the panel after making a change (in a sheet, leaving drops it); an empty field stays empty until a day is chosen. Where the window is narrow, the date and the time split into two tabs."
        ko="한 필드에서 달력으로 날짜를, 휠로 시간을 선택합니다. 완료(휠에서는 Enter)를 누르거나 값을 바꾼 뒤 패널을 벗어나면 반영되고(시트에서는 벗어나면 취소됩니다), 비어 있는 필드는 날짜를 선택하기 전에는 값이 반영되지 않습니다. 창이 좁으면 날짜와 시간이 두 탭으로 나뉩니다." />}>
        <div className="grid grid--2 grid--top">
          <Demo col data-demo="datetime">
            <DateTimePicker data-case="departure" clearable onClear={() => setDeparture(null)} label={t({ en: 'Departure', ko: '출발' })} locale={locale} value={departure} onChange={setDeparture} minuteStep={5} name="departure"
              min={toDateTimeString(new Date())} helperText={t({ en: 'From now, in 5-minute steps', ko: '지금부터 · 5분 단위' })} />
            <Text variant="footnote" tone="secondary">{departure ? t({ en: `Value: ${departure}`, ko: `값: ${departure}` }) : t({ en: 'No departure time', ko: '출발 시각 없음' })}</Text>
          </Demo>
          <Demo col data-demo="datetime-more">
            <DateTimePicker data-case="datetime-bounds" label={t({ en: 'Check-in', ko: '체크인' })} locale={locale} min="2026-12-24T15:00" max="2026-12-26T21:30" minuteStep={15} defaultMonth={new Date(2026, 11, 1)} defaultTime="15:00"
              helperText={t({ en: 'From 24 Dec 15:00 to 26 Dec 21:30', ko: '12월 24일 15:00부터 26일 21:30까지' })} />
            <DateTimePicker data-case="datetime-24h" label={t({ en: '24-hour clock', ko: '24시간제' })} locale={locale} hour12={false} defaultValue="2026-12-24T18:30" />
            <DateTimePicker data-case="datetime-other-locale" label={t({ en: 'Korean (ko-KR)', ko: '영어 표기 (en-US)' })} locale={otherLocale} defaultTime="09:00" />
          </Demo>
        </div>
        <Usage title={t({ en: 'Usage: date and time picker', ko: '사용법: 날짜와 시간 선택기' })} example={DateTimeExample} code={dateTimeSrc} />
      </Section>

      <Wheels />
    </Page>
  );
}

/* a wheel of an app's own: how long before an event to be reminded (a number and a unit, under one lens) */
function Wheels() {
  const t = useT();
  const [lead, setLead] = useState<{ n: number; unit: 'min' | 'hour' | 'day' }>({ n: 10, unit: 'min' });
  const units = { min: t({ en: ['minute', 'minutes'], ko: ['분', '분'] }), hour: t({ en: ['hour', 'hours'], ko: ['시간', '시간'] }), day: t({ en: ['day', 'days'], ko: ['일', '일'] }) };
  const unit = units[lead.unit][lead.n === 1 ? 0 : 1];
  return (
    <Section id="wheel" refs={['Wheel', 'WheelGroup']} title={t({ en: 'Wheel', ko: '휠' })} intro={<L
      en={<>Use the time picker's wheel to choose values of your own. Each <Code>Wheel</Code> shows one column of options, and <Code>WheelGroup</Code> places several columns under one lens. In each column, ↑ and PageUp increase the value, while ↓ and PageDown decrease it. Home and End move to the lowest and highest values. You can also type to choose an option.</>}
      ko={<>시간 선택기에 쓰는 휠로 다른 값도 고를 수 있습니다. <Code>Wheel</Code> 하나가 항목 한 열을 표시하고, <Code>WheelGroup</Code>은 여러 열을 렌즈 하나 아래에 나란히 놓습니다. 각 열에서 ↑와 PageUp은 값을 높이고, ↓와 PageDown은 값을 낮춥니다. Home과 End로 최솟값과 최댓값으로 이동하거나 글자를 입력해 항목을 고를 수도 있습니다.</>} />}>
      <Demo col center data-demo="wheel">
        <WheelGroup aria-label={t({ en: 'Remind me before', ko: '미리 알림' })} style={{ width: 240, maxWidth: '100%', marginInline: 'auto' }}>
          <Wheel aria-label={t({ en: 'How many', ko: '숫자' })} align="end" value={lead.n} onChange={(n) => setLead((l) => ({ ...l, n }))}
            options={Array.from({ length: 30 }, (_, i) => ({ value: i + 1, label: String(i + 1) }))} />
          <Wheel aria-label={t({ en: 'Unit', ko: '단위' })} align="start" value={lead.unit} onChange={(unit) => setLead((l) => ({ ...l, unit }))}
            options={(['min', 'hour', 'day'] as const).map((u) => ({ value: u, label: units[u][lead.n === 1 ? 0 : 1] }))} />
        </WheelGroup>
        <Text variant="footnote" tone="secondary" style={{ textAlign: 'center' }}>{t({ en: `Remind me ${lead.n} ${unit} before`, ko: `${lead.n}${unit} 전에 알림` })}</Text>
      </Demo>
      <Usage example={WheelExample} code={wheelSrc} />
    </Section>
  );
}

function useCities() {
  const t = useT();
  /* each city hooked by its value (data-case), for the e2e suites */
  return [
    { label: t({ en: 'Seoul area', ko: '수도권' }), options: [{ value: 'seoul', label: t({ en: 'Seoul', ko: '서울' }) }, { value: 'incheon', label: t({ en: 'Incheon', ko: '인천' }) }, { value: 'suwon', label: t({ en: 'Suwon', ko: '수원' }) }, { value: 'seongnam', label: t({ en: 'Seongnam', ko: '성남' }) }, { value: 'goyang', label: t({ en: 'Goyang', ko: '고양' }) }, { value: 'yongin', label: t({ en: 'Yongin', ko: '용인' }) }] },
    { label: t({ en: 'Chungcheong · Gangwon', ko: '충청 · 강원' }), options: [{ value: 'daejeon', label: t({ en: 'Daejeon', ko: '대전' }) }, { value: 'sejong', label: t({ en: 'Sejong', ko: '세종' }) }, { value: 'cheongju', label: t({ en: 'Cheongju', ko: '청주' }) }, { value: 'chuncheon', label: t({ en: 'Chuncheon', ko: '춘천' }) }, { value: 'gangneung', label: t({ en: 'Gangneung', ko: '강릉' }) }] },
    { label: t({ en: 'Yeongnam', ko: '영남' }), options: [{ value: 'busan', label: t({ en: 'Busan', ko: '부산' }) }, { value: 'daegu', label: t({ en: 'Daegu', ko: '대구' }) }, { value: 'ulsan', label: t({ en: 'Ulsan', ko: '울산' }) }, { value: 'pohang', label: t({ en: 'Pohang', ko: '포항' }) }, { value: 'gyeongju', label: t({ en: 'Gyeongju', ko: '경주' }) }, { value: 'changwon', label: t({ en: 'Changwon', ko: '창원' }) }] },
    { label: t({ en: 'Honam · Jeju', ko: '호남 · 제주' }), options: [{ value: 'gwangju', label: t({ en: 'Gwangju', ko: '광주' }) }, { value: 'jeonju', label: t({ en: 'Jeonju', ko: '전주' }) }, { value: 'yeosu', label: t({ en: 'Yeosu', ko: '여수' }) }, { value: 'mokpo', label: t({ en: 'Mokpo', ko: '목포' }), disabled: true }, { value: 'jeju', label: t({ en: 'Jeju', ko: '제주' }) }, { value: 'seogwipo', label: t({ en: 'Seogwipo', ko: '서귀포' }) }] },
  ].map((g) => ({ ...g, options: g.options.map((o) => ({ ...o, dataAttributes: { 'data-case': o.value } })) }));
}
function usePeople() {
  const t = useT();
  return [
    ['jimin', t({ en: 'Jimin Park', ko: '박지민' }), t({ en: 'Design', ko: '디자인' })], ['sora', t({ en: 'Sora Lee', ko: 'Lee Sora' }), t({ en: 'Frontend', ko: '프론트엔드' })],
    ['haneul', t({ en: 'Haneul Kim', ko: '김하늘' }), t({ en: 'Product', ko: '제품' })], ['yuna', t({ en: 'Yuna Choi', ko: 'Choi Yuna' }), t({ en: 'Data', ko: '데이터' })],
    ['daon', t({ en: 'Daon Jung', ko: '정다온' }), t({ en: 'Backend', ko: '백엔드' })],
  ] as const;
}
function useComboLabels() {
  const t = useT();
  return { empty: t({ en: 'No matches', ko: '맞는 항목이 없어요' }), loading: t({ en: 'Searching…', ko: '찾는 중…' }), clear: t({ en: 'Clear', ko: '지우기' }), toggle: t({ en: 'Show options', ko: '목록 보기' }) };
}

function Combos() {
  const t = useT(), d = useData();
  const CITIES = useCities(), PEOPLE = usePeople(), COMBO_LABELS = useComboLabels();
  const [city, setCity] = useState<string | null>('busan');
  const [owner, setOwner] = useState<string | null>(null);
  const [cities, setCities] = useState<string[]>(['seoul', 'busan']);
  const [teams, setTeams] = useState<string[]>(['seoul', 'busan', 'daegu']);
  /* a server search: the options come already filtered, a moment later */
  const [q, setQ] = useState('');
  const [product, setProduct] = useState<string | null>(null);
  const [found, setFound] = useState(d.PRODUCTS.slice(0, 8));
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setBusy(true);
    const id = setTimeout(() => { const k = q.trim().toLocaleLowerCase(d.locale); setFound(d.PRODUCTS.filter((x) => !k || x.name.toLocaleLowerCase(d.locale).includes(k)).slice(0, 8)); setBusy(false); }, 450);
    return () => clearTimeout(id);
  }, [q, d]);
  const chosen = d.PRODUCTS.find((x) => x.id === product)?.name;
  return (
    <Section id="combobox" refs={['Combobox']} title={t({ en: 'Combobox', ko: '콤보박스' })} intro={<L
      en='Typing leaves only the matching options, ↑↓ and Enter choose, and Esc or moving focus away brings back the value already chosen (leaving the field empty clears it). When a server does the filtering, filter="none" shows the options as they arrive.'
      ko="입력하면 맞는 항목만 남고 ↑↓와 Enter로 선택하며, Esc를 누르거나 포커스를 밖으로 옮기면 이미 선택한 값으로 돌아갑니다(입력란을 비운 채 벗어나면 값이 지워집니다). 서버에서 필터링할 때는 filter=&quot;none&quot;으로 받은 항목을 그대로 보여 줍니다." />}>
      <div className="grid grid--2 grid--top">
        <Demo col data-demo="combobox">
          <Combobox data-case="city" label={t({ en: 'City', ko: '도시' })} placeholder={t({ en: 'City name', ko: '도시 이름' })} options={CITIES} value={city} onChange={setCity} labels={COMBO_LABELS} helperText={t({ en: 'Mokpo is unavailable right now', ko: '목포는 지금 고를 수 없어요' })} name="city" />
          <Combobox data-case="owner" label={t({ en: 'Owner', ko: '담당자' })} placeholder={t({ en: 'Name or team', ko: '이름 또는 팀' })} value={owner} onChange={setOwner} labels={COMBO_LABELS}
            options={PEOPLE.map(([value, name, team]) => ({ value, label: name, description: team, icon: <Avatar name={name} size={24} /> }))}
            filter={(o, text) => `${o.label} ${o.description}`.toLocaleLowerCase().includes(text.toLocaleLowerCase())} />
          <Combobox label={t({ en: 'Disabled', ko: '비활성' })} options={CITIES} defaultValue="seoul" disabled labels={COMBO_LABELS} />
        </Demo>
        <Demo col data-demo="combobox-server">
          <Combobox label={t({ en: 'Find a product', ko: '상품 찾기' })} placeholder={t({ en: 'Product name', ko: '상품 이름' })} labels={COMBO_LABELS} filter="none" loading={busy}
            inputValue={q} onInputChange={(text) => setQ(text)} value={product} onChange={setProduct}
            getOptionText={(id) => d.PRODUCTS.find((x) => x.id === id)?.name ?? id}
            options={found.map((x) => ({ value: x.id, label: x.name, description: t({ en: d.won(x.price), ko: `${x.price.toLocaleString('ko-KR')}원` }) }))} />
          <Text variant="footnote" tone="secondary">{product ? t({ en: `Chosen: ${chosen}`, ko: `선택한 상품: ${chosen}` }) : t({ en: 'No product chosen', ko: '선택한 상품 없음' })}{t({ en: ' · Results arrive 0.45 s later, as if from a server.', ko: ' · 서버 검색을 흉내 내 0.45초 뒤에 결과가 옵니다.' })}</Text>
        </Demo>
        <Demo col data-demo="combobox-multiple">
          <Combobox multiple data-case="cities" label={t({ en: 'Cities to visit', ko: '방문할 도시' })} placeholder={t({ en: 'City name', ko: '도시 이름' })} options={CITIES} value={cities} onChange={setCities} labels={{ ...COMBO_LABELS, remove: (text) => t({ en: `Remove ${text}`, ko: `${text} 제거` }) }} name="cities" />
          <Combobox multiple aria-label={t({ en: 'Filter: city', ko: '필터: 도시' })} placeholder={t({ en: 'City', ko: '도시' })} maxChips={1} options={CITIES} value={teams} onChange={setTeams} labels={{ ...COMBO_LABELS, count: (n) => t({ en: `${n} cities`, ko: `도시 ${n}곳` }) }} style={{ width: 220 }} />
          <Text variant="footnote" tone="secondary"><L
            en="With multiple, chosen values become chips; where the field must stay one line high, as in a filter bar, set maxChips to show a count once more than that number are chosen."
            ko="multiple을 지정하면 선택한 값이 칩이 되고, 필터 바처럼 높이가 한 줄이어야 하면 maxChips를 지정해 그보다 많이 선택했을 때 칩 대신 개수를 보여 줍니다." /></Text>
        </Demo>
      </div>
      <Usage example={ComboboxExample} code={comboboxSrc} />
    </Section>
  );
}
