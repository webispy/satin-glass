import { useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  Accordion, AppBar, Avatar, Breadcrumbs, Button, Card, CardHeader, Code, IconButton, Link, List, ListItem, MediaViewer, Popover, ScrollArea, SearchField, SegmentedControl, Skeleton, Slider, SplitView, Stack, Switch, Text, Timeline, TimelineItem, useSplitView, useToast,
} from '@satin-glass/react';
import { Activity, AlertTriangle, CheckCircle2, ChevronLeft, Folder, Home, MessageSquare, Pencil, Plus, Share, Star, UserPlus } from 'lucide-react';
import { Demo, Page, Photo, Section, Usage } from '../shared';
import { L, useT } from '../i18n';
import TimelineExample from '../examples/display-timeline';
import timelineSrc from '../examples/display-timeline?raw';
import AccordionExample from '../examples/display-accordion';
import accordionSrc from '../examples/display-accordion?raw';
import MediaViewerExample from '../examples/display-media-viewer';
import mediaViewerSrc from '../examples/display-media-viewer?raw';
import SplitViewExample from '../examples/display-split-view';
import splitViewSrc from '../examples/display-split-view?raw';
import ScrollAreaExample from '../examples/display-scroll-area';
import scrollAreaSrc from '../examples/display-scroll-area?raw';
import BreadcrumbsExample from '../examples/display-breadcrumbs';
import breadcrumbsSrc from '../examples/display-breadcrumbs?raw';
import SkeletonExample from '../examples/display-skeleton';
import skeletonSrc from '../examples/display-skeleton?raw';

function usePlaces() {
  const t = useT();
  return [
    t({ en: 'Hangang Park', ko: '한강 공원' }), t({ en: 'N Seoul Tower', ko: '남산 서울타워' }), t({ en: 'Bukchon Hanok Village', ko: '북촌 한옥마을' }), t({ en: 'Gyeongbokgung', ko: '경복궁' }),
    t({ en: 'Seoul Forest', ko: '서울숲' }), t({ en: 'Ikseon-dong', ko: '익선동' }), t({ en: 'Seongsu café street', ko: '성수동 카페거리' }), t({ en: 'Mangwon Market', ko: '망원 시장' }),
    t({ en: 'Haneul Park', ko: '하늘공원' }), t({ en: 'Deoksugung stone-wall road', ko: '덕수궁 돌담길' }), t({ en: 'Cheonggyecheon', ko: '청계천' }), t({ en: 'Naksan Park', ko: '낙산 공원' }),
    t({ en: 'Seokchon Lake', ko: '석촌 호수' }), t({ en: 'Olympic Park', ko: '올림픽 공원' }), t({ en: 'Yeouido Park', ko: '여의도 공원' }), t({ en: 'Eungbongsan', ko: '응봉산' }),
  ];
}
function usePhotos() {
  const t = useT();
  return [
    { scene: 0, w: 1600, h: 1040, caption: t({ en: 'Sunset over the Han River', ko: '한강 위로 지는 해' }) },
    { scene: 1, w: 1080, h: 1440, caption: t({ en: 'Dusk from Namsan (portrait)', ko: '남산에서 본 노을 (세로 사진)' }) },
    { scene: 2, w: 1600, h: 900, caption: t({ en: 'Morning on a forest path', ko: '숲길의 아침' }) },
    { scene: 3, w: 1600, h: 1040, caption: t({ en: 'Violet evening', ko: '보랏빛 저녁' }) },
    { scene: 4, w: 1200, h: 1200, caption: t({ en: 'Cloudy sky (square)', ko: '구름 낀 하늘 (정사각형)' }) },
    { scene: 5, w: 1600, h: 1040, caption: t({ en: 'A sandbank like a desert', ko: '사막 같은 모래톱' }) },
  ];
}

export function Display() {
  const t = useT(), PLACES = usePlaces(), PHOTOS = usePhotos();
  const [screen, setScreen] = useState<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  const thumbs = useRef<(HTMLButtonElement | null)[]>([]);
  const toast = useToast();
  const load = () => { setLoading(true); setTimeout(() => setLoading(false), 1800); };
  const people = [t({ en: 'Haneul Kim', ko: '김하늘' }), t({ en: 'Sora Lee', ko: 'Lee Sora' }), t({ en: 'Jimin Park', ko: '박지민' })];
  const sizes = [
    ['S', t({ en: 'Chest 88–92 · Waist 72–76 · Hips 90–94', ko: '가슴 88–92 · 허리 72–76 · 엉덩이 90–94' })], ['M', t({ en: 'Chest 94–98 · Waist 78–82 · Hips 96–100', ko: '가슴 94–98 · 허리 78–82 · 엉덩이 96–100' })],
    ['L', t({ en: 'Chest 100–104 · Waist 84–88 · Hips 102–106', ko: '가슴 100–104 · 허리 84–88 · 엉덩이 102–106' })], ['XL', t({ en: 'Chest 106–110 · Waist 90–94 · Hips 108–112', ko: '가슴 106–110 · 허리 90–94 · 엉덩이 108–112' })],
    ['2XL', t({ en: 'Chest 112–116 · Waist 96–100 · Hips 114–118', ko: '가슴 112–116 · 허리 96–100 · 엉덩이 114–118' })],
  ] as const;
  const home = t({ en: 'Home', ko: '홈' }), docs = t({ en: 'Documents', ko: '문서' }), plans = t({ en: 'Travel plans', ko: '여행 계획' }), seoul = t({ en: 'Seoul', ko: '서울' });
  const trail = [
    { label: home, icon: <Home />, onClick: () => toast({ title: home }) }, { label: docs, icon: <Folder />, onClick: () => toast({ title: docs }) },
    { label: '2026', onClick: () => toast({ title: '2026' }) }, { label: plans, onClick: () => toast({ title: plans }) },
    { label: seoul, onClick: () => toast({ title: seoul }) }, { label: t({ en: 'Autumn walking route, final', ko: '가을 산책 코스 최종본' }) }];
  return (
    <Page title={t({ en: 'Layout and media', ko: '레이아웃과 미디어' })} intro={<L
      en="An app bar with a large title, breadcrumbs, timelines, accordions, skeletons for content that is loading, and a full-screen media viewer."
      ko="큰 제목이 있는 앱 바, 브레드크럼, 타임라인, 아코디언, 불러오는 동안 보여 주는 스켈레톤, 전체 화면 미디어 뷰어입니다." />}>
      <Section id="large-title" refs={['AppBar']} title={t({ en: 'Large title', ko: '큰 제목' })} intro={<L
        en="As the page scrolls, the large title slides under the bar while the bar's small title rises in step with the scroll."
        ko="스크롤하면 큰 제목이 바 밑으로 들어가면서 바의 작은 제목이 스크롤 위치에 맞춰 떠오릅니다." />}>
        <Demo center data-demo="largetitle" style={{ padding: 24 }}>
          <div className="phone" style={{ height: 600 }}>
            <div ref={setScreen} className="phone__screen" data-scroll="largetitle">
              <AppBar level={3} largeTitle transparentAtTop scrollTarget={screen} title={t({ en: 'Saved places', ko: '저장한 장소' })}
                leading={<IconButton icon={<ChevronLeft />} label={t({ en: 'Back', ko: '뒤로' })} />}
                trailing={<IconButton icon={<Plus />} label={t({ en: 'Add place', ko: '장소 추가' })} onClick={() => toast({ title: t({ en: 'Add place', ko: '장소 추가' }) })} />} />
              <div style={{ padding: '4px 12px 16px' }}><SearchField placeholder={t({ en: 'Search places', ko: '장소 검색' })} aria-label={t({ en: 'Search places', ko: '장소 검색' })} /></div>
              <div style={{ padding: '0 12px 40px' }}>
                <List>{PLACES.map((p, i) => <ListItem key={p} title={p} subtitle={`${(i * 0.7 + 0.4).toFixed(1)} km`} leading={<Star />} tileColor={['#6f7be0', '#e07a55', '#3fb39a', '#e0a53a'][i % 4]} chevron onClick={() => {}} />)}</List>
              </div>
            </div>
          </div>
        </Demo>
      </Section>

      <Section id="breadcrumbs" refs={['Breadcrumbs']} title={t({ en: 'Breadcrumbs', ko: '브레드크럼' })} intro={<L
        en={<>The current location comes last and is not a link. When there are many levels or space is narrow, the middle levels collapse into a … button. Press it to see the hidden levels in a menu. Long names end in an ellipsis. Set a level's <Code>title</Code> to its full name to show it on hover. Wrapping a name in an <Code>inline-block</Code> element clips it without an ellipsis.</>}
        ko={<>현재 위치는 맨 끝에 오며 링크가 아닙니다. 단계가 많거나 폭이 좁으면 가운데 단계가 … 버튼으로 접힙니다. 버튼을 누르면 숨겨진 단계가 메뉴에 나타납니다. 긴 이름은 말줄임표로 줄어듭니다. 각 단계의 <Code>title</Code> 옵션에 전체 이름을 넣으면 마우스를 올렸을 때 볼 수 있습니다. 이름을 <Code>inline-block</Code> 요소로 감싸면 말줄임표 없이 잘립니다.</>} />}>
        <Demo col data-demo="breadcrumbs">
          <Breadcrumbs aria-label={t({ en: 'Breadcrumb', ko: '경로' })} items={[{ label: home, href: '#/display', icon: <Home /> }, { label: t({ en: 'Travel', ko: '여행' }), href: '#/display' }, { label: t({ en: 'Seoul walks', ko: '서울 산책' }) }]} />
          <Breadcrumbs aria-label={t({ en: 'Long breadcrumb', ko: '긴 경로' })} labels={{ more: t({ en: 'Show hidden levels', ko: '숨은 단계 보기' }) }} maxItems={4} items={trail} />
          <div style={{ width: 260, maxWidth: '100%' }}>
            {/* every level here is cut short, so each carries its full name as its title */}
            <Breadcrumbs aria-label={t({ en: 'Narrow breadcrumb', ko: '좁은 경로' })} items={[
              t({ en: 'A parent folder with a very long name', ko: '아주 긴 이름의 상위 폴더' }), t({ en: 'Another long subfolder name', ko: '또 하나의 긴 하위 폴더 이름' }), t({ en: 'The very long title of the last document', ko: '마지막 문서의 아주 긴 제목' }),
            ].map((label, i, all) => ({ label, title: label, href: i < all.length - 1 ? '#/display' : undefined }))} />
          </div>
          <div style={{ width: 240, maxWidth: '100%' }}>
            {/* the long trail again, in less room than the levels it shows need: Home joins the hidden levels */}
            <Breadcrumbs aria-label={t({ en: 'Long breadcrumb in narrow space', ko: '좁은 곳의 긴 경로' })} labels={{ more: t({ en: 'Show hidden levels', ko: '숨은 단계 보기' }) }} maxItems={4} items={trail} />
          </div>
        </Demo>
        <Usage example={BreadcrumbsExample} code={breadcrumbsSrc} />
      </Section>

      <Section id="timeline" refs={['Timeline', 'TimelineItem']} title={t({ en: 'Timeline', ko: '타임라인' })} intro={<L
        en="Lays out events in order along one line. For steps, as in an order, done, current and upcoming differ in shape; a list where events pile up, such as an activity log, marks them with coloured dots or icons."
        ko="순서가 있는 일을 한 줄로 잇습니다. 주문처럼 단계가 있으면 완료·진행 중·예정을 모양으로 구별하고, 활동 기록처럼 일이 쌓이는 목록은 색이 있는 점이나 아이콘으로 표시합니다." />}>
        <div className="grid grid--2">
          <Demo col data-demo="timeline-steps">
            <Text variant="subhead" tone="secondary">{t({ en: 'Order delivery · steps (move between steps with the buttons)', ko: '주문 배송 · 단계 (버튼으로 단계를 옮겨 보세요)' })}</Text>
            <OrderSteps />
          </Demo>
          <Demo col data-demo="timeline-events">
            <Text variant="subhead" tone="secondary">{t({ en: 'Activity log · icons and tones (Next adds an entry on top, Previous removes the latest)', ko: '활동 기록 · 아이콘과 톤 (다음: 새 기록이 위에 추가, 이전: 최근 기록이 빠짐)' })}</Text>
            <EventLog />
            <Text variant="subhead" tone="secondary">{t({ en: 'Dots and tones only (no icons)', ko: '점과 톤만 (아이콘 없음)' })}</Text>
            <DeployLog />
          </Demo>
        </div>
        <Usage example={TimelineExample} code={timelineSrc} />
      </Section>

      <Section id="accordion" refs={['Accordion']} title={t({ en: 'Accordion', ko: '아코디언' })} intro={<L
        en={<>Collapse content people seldom need. Set <Code>{"multiple={false}"}</Code> to allow only one section to open at a time. With <Code>variant="inset"</Code>, hovering over or pressing a heading shows a rounded tint, as in the second demo.</>}
        ko={<>자주 보지 않는 내용을 접어 둡니다. 한 번에 하나만 열리게 하려면 <Code>{"multiple={false}"}</Code>를 지정하세요. 두 번째 예시처럼 <Code>variant="inset"</Code>을 지정하면 제목 행에 마우스를 올리거나 행을 누를 때 모서리가 둥근 배경이 나타납니다.</>} />}>
        <div className="grid grid--2">
          <Demo col data-demo="accordion">
            <Accordion defaultExpanded={['ship']} items={[
              { value: 'ship', title: t({ en: 'Delivery', ko: '배송' }), meta: t({ en: 'Weekdays, order by 2 p.m.', ko: '평일 오후 2시 마감' }), content: <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Orders paid by 2 p.m. ship the same day. Jeju and the other islands take a day or two longer.', ko: '오후 2시까지 결제한 주문은 그날 보내요. 제주와 섬 지역은 하루 이틀 더 걸려요.' })}</Text> },
              { value: 'return', title: t({ en: 'Exchanges and returns', ko: '교환과 반품' }), content: <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Request one within 7 days of delivery. If you simply changed your mind, you pay shipping both ways.', ko: '받은 날부터 7일 안에 신청할 수 있어요. 단순 변심이면 왕복 배송비가 들어요.' })} <Link href="#/display">{t({ en: 'See the returns policy', ko: '반품 안내 보기' })}</Link></Text> },
              { value: 'gift', title: t({ en: 'Gift wrapping', ko: '선물 포장' }), meta: t({ en: '₩2,000', ko: '2,000원' }), content: <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Choose it at checkout. A message card is free.', ko: '주문서에서 고를 수 있어요. 메시지 카드는 무료예요.' })}</Text> },
              { value: 'size', title: t({ en: 'Size guide', ko: '사이즈 안내' }), meta: t({ en: 'Long content', ko: '긴 내용' }), content: (
                <Stack gap={2}>
                  <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Measured on a close-fitting garment. Between two sizes, we suggest the larger.', ko: '몸에 꼭 맞는 옷을 기준으로 재요. 두 사이즈 사이라면 큰 쪽을 권해요.' })}</Text>
                  {sizes.map(([k, v]) => (
                    <Text key={k} variant="subhead" as="p"><b>{k}</b> · {v} cm</Text>
                  ))}
                  <Text variant="footnote" tone="secondary" as="p">{t({ en: 'Linen and knits can shrink 2–3% in the first wash. For sleeve length, see the measurements under the model photos.', ko: '리넨과 니트는 처음 세탁하면 2–3% 줄어들 수 있어요. 소매 길이는 모델 사진 아래의 실측표를 함께 보세요.' })}</Text>
                </Stack>
              ) },
              { value: 'bulk', title: t({ en: 'Bulk orders', ko: '대량 주문' }), disabled: true, content: null },
            ]} />
          </Demo>
          <Demo col data-demo="accordion-single">
            <Accordion multiple={false} level={4} variant="inset" items={[
              { value: 'a', title: t({ en: 'I want to cancel my order', ko: '주문을 취소하고 싶어요' }), content: <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Before it is prepared for shipping, you can cancel it from your order history.', ko: '배송 준비 전이면 주문 내역에서 바로 취소할 수 있어요.' })}</Text> },
              { value: 'b', title: t({ en: 'Where do I get a receipt?', ko: '영수증은 어디서 받나요?' }), content: <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Download it from ‘Receipt’ in the order details.', ko: '주문 상세의 ‘영수증’에서 내려받을 수 있어요.' })}</Text> },
              { value: 'c', title: t({ en: 'Can I change the delivery address?', ko: '배송지를 바꿀 수 있나요?' }), content: <Text variant="subhead" tone="secondary" as="p">{t({ en: 'Yes, until the order’s status changes to Shipping.', ko: '배송 중으로 바뀌기 전까지 바꿀 수 있어요.' })}</Text> },
            ]} />
          </Demo>
        </div>
        <Usage example={AccordionExample} code={accordionSrc} />
      </Section>

      <Section id="skeleton" refs={['Skeleton']} title={t({ en: 'Skeleton', ko: '스켈레톤' })} intro={<L
        en="Shows the shape of the content while it loads, with one sweep of light passing over every placeholder together."
        ko="불러오는 동안 내용의 모양을 미리 보여 주고, 빛 한 줄기가 모든 스켈레톤을 함께 지나갑니다." />}>
        <Demo col data-demo="skeleton">
          <Stack direction="row" gap={3} align="center"><Button variant="tinted" onClick={load} disabled={loading}>{t({ en: 'Reload', ko: '다시 불러오기' })}</Button><Text variant="footnote" tone="secondary">{loading ? t({ en: 'Loading…', ko: '불러오는 중…' }) : t({ en: 'Loaded', ko: '불러옴' })}</Text></Stack>
          <div aria-busy={loading} aria-live="polite" style={{ width: '100%', maxWidth: 520 }}>
            {[0, 1, 2].map((i) => (
              <Stack key={i} direction="row" gap={3} align="center" style={{ padding: '10px 0' }}>
                {loading ? <Skeleton variant="circle" size={44} /> : <Avatar name={people[i]} size={44} />}
                <div style={{ flex: 1, minWidth: 0 }} className={loading ? undefined : 'fade-in'}>
                  {loading ? <Skeleton lines={2} /> : <>
                    <Text variant="headline" as="h3">{people[i]}</Text>
                    <Text variant="subhead" tone="secondary">{[t({ en: 'Shared photos from Seoul Forest', ko: '서울숲에서 사진을 공유했어요' }), t({ en: 'Saved the Bukchon walking route', ko: '북촌 산책 코스를 저장했어요' }), t({ en: 'Added the Namsan night-view route to favourites', ko: '남산 야경 코스를 즐겨찾기에 추가했어요' })][i]}</Text>
                  </>}
                </div>
              </Stack>
            ))}
          </div>
        </Demo>
        <Demo col data-demo="skeleton-shapes" caption={<L en="The shapes: a rectangle, one line of text at a set width, and several lines." ko="모양: 사각형, 폭을 정한 글 한 줄, 여러 줄." />}>
          <Stack direction="row" gap={4} align="center" style={{ width: '100%', maxWidth: 520 }}>
            <Skeleton variant="rect" width={160} height={100} />
            <div style={{ flex: 1 }}><Skeleton width="70%" /><Skeleton lines={3} /></div>
          </Stack>
        </Demo>
        <Usage example={SkeletonExample} code={skeletonSrc} />
      </Section>

      <Section id="media-viewer" refs={['MediaViewer']} title={t({ en: 'Media viewer', ko: '미디어 뷰어' })} intro={<L
        en="Pressing a photo opens it out of its thumbnail, and closing puts it back. Swipe between photos, zoom with a double tap, a pinch, Ctrl+wheel or +/−, and swipe down to close."
        ko="사진을 누르면 그 자리에서 커지며 열리고, 닫으면 제자리로 돌아갑니다. 좌우로 넘기고, 두 번 탭·핀치·Ctrl+휠·+/−로 확대·축소하고, 아래로 쓸어내려 닫습니다." />}>
        <Demo data-demo="media">
          <div className="grid grid--3" style={{ width: '100%', gap: 8 }}>
            {PHOTOS.map((ph, i) => (
              <button key={i} ref={(el) => { thumbs.current[i] = el; }} type="button" aria-label={t({ en: `View larger: ${ph.caption}`, ko: `${ph.caption} 크게 보기` })} className="thumb"
                style={{ border: 0, padding: 0, borderRadius: 12, overflow: 'hidden', aspectRatio: '1', cursor: 'zoom-in', position: 'relative' }}
                onClick={() => { setAt(i); setViewer(i); }}>
                {/* a real thumbnail is the photo cropped to the square (object-fit: cover): draw the photo at its own
                    shape and let the square crop it, so it is the very picture the viewer opens */}
                <Photo scene={ph.scene} style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', width: ph.w >= ph.h ? `${(ph.w / ph.h) * 100}%` : '100%', height: ph.w >= ph.h ? '100%' : `${(ph.h / ph.w) * 100}%` }} />
              </button>
            ))}
          </div>
        </Demo>
        <Usage example={MediaViewerExample} code={mediaViewerSrc} />
      </Section>
      <Section id="split-view" refs={['SplitView']} title={t({ en: 'Split view', ko: '분할 뷰' })} intro={<L
        en={<>Arrange the main and side panes horizontally or vertically. When the split view's own width falls below the breakpoint, only the main pane remains visible. The app's button then opens the side pane in a sheet. Here <Code>breakpoint</Code> is 640 px. Drag the slider to change the width of the box.</>}
        ko={<>메인 패널과 사이드 패널을 좌우나 위아래로 배치합니다. 분할 뷰 자체의 너비가 기준보다 좁아지면 메인 패널만 남습니다. 이때 앱의 버튼을 누르면 사이드 패널이 시트로 열립니다. 여기서는 <Code>breakpoint</Code>를 640px로 지정했습니다. 슬라이더로 상자의 너비를 바꿔 보세요.</>} />}>
        <SplitViewDemo />
        <NestedSplitDemo />
        <Usage example={SplitViewExample} code={splitViewSrc} />
      </Section>
      <Section id="scroll-area" refs={['ScrollArea']} title={t({ en: 'Scroll area', ko: '스크롤 영역' })} intro={<L
        en={<>Use <Code>ScrollArea</Code> for a scrolling area of your own: it has the same scrollbar as the library's tables and panels. With <Code>fill</Code> it fills a card or a split view pane, and the rounded corners do not cut the scrollbar. <Code>scrollbar="hover"</Code> shows the scrollbar while the pointer is over the area or the focus is inside it, and always on touch screens and in high contrast.</>}
        ko={<>앱에서 직접 만드는 스크롤 영역에는 <Code>ScrollArea</Code>를 쓰세요. 라이브러리의 표나 패널과 같은 스크롤바가 적용됩니다. <Code>fill</Code>을 지정하면 카드나 분할 뷰의 패널을 가득 채우고, 스크롤바가 둥근 모서리에 잘리지 않습니다. <Code>scrollbar="hover"</Code>를 지정하면 포인터를 올리거나 포커스가 있을 때만 스크롤바가 보입니다. 터치 화면과 고대비에서는 늘 보입니다.</>} />}>
        <ScrollAreaDemo />
        {SCROLL && <ScrollAreaCases />}
        <Usage example={ScrollAreaExample} code={scrollAreaSrc} />
      </Section>
      <MediaViewer open={viewer !== null} onClose={() => setViewer(null)} index={at} onIndexChange={setAt}
        aria-label={t({ en: 'Photo viewer', ko: '사진 보기' })} labels={{ close: t({ en: 'Close', ko: '닫기' }), previous: t({ en: 'Previous photo', ko: '이전 사진' }), next: t({ en: 'Next photo', ko: '다음 사진' }) }}
        getOrigin={(i) => thumbs.current[i]}
        actions={<IconButton variant="glass" icon={<Share />} label={t({ en: 'Share', ko: '공유' })} onClick={() => toast({ title: t({ en: 'Share', ko: '공유' }) })} />}
        items={PHOTOS.map((ph) => ({ alt: ph.caption, caption: ph.caption, width: ph.w, height: ph.h, render: () => <Photo scene={ph.scene} style={{ position: 'relative' }} /> }))} />
    </Page>
  );
}

function useOrderSteps(): { title: string; time?: ReactNode; description?: string }[] {
  const t = useT();
  return [
    { title: t({ en: 'Order placed', ko: '주문 접수' }), time: <time dateTime="2026-11-18T14:02">{t({ en: 'Nov 18, 14:02', ko: '11월 18일 14:02' })}</time> },
    { title: t({ en: 'Payment confirmed', ko: '결제 확인' }), time: <time dateTime="2026-11-18T14:05">{t({ en: 'Nov 18, 14:05', ko: '11월 18일 14:05' })}</time> },
    { title: t({ en: 'Preparing', ko: '상품 준비 중' }), description: t({ en: 'Due to leave the warehouse this afternoon.', ko: '오늘 오후에 출고될 예정이에요.' }) },
    { title: t({ en: 'Shipping', ko: '배송 중' }), description: t({ en: 'Hanbit Express · tracking 6021-4417-0093', ko: '한빛택배 · 운송장 6021-4417-0093' }) },
    { title: t({ en: 'Delivered', ko: '배송 완료' }), description: t({ en: 'Expected Sat, Nov 22', ko: '도착 예정 11월 22일(토)' }) },
  ];
}
function OrderSteps() {
  const t = useT(), ORDER_STEPS = useOrderSteps();
  const [at, setAt] = useState(2);
  return (
    <>
      <Timeline aria-label={t({ en: 'Order progress', ko: '주문 진행' })} labels={{ status: { done: t({ en: 'Completed', ko: '완료' }), current: t({ en: 'Current', ko: '진행 중' }), upcoming: t({ en: 'Upcoming', ko: '예정' }) } }}>
        {ORDER_STEPS.map((s, i) => <TimelineItem key={s.title} status={i < at ? 'done' : i === at ? 'current' : 'upcoming'} title={s.title} time={s.time} description={s.description} />)}
      </Timeline>
      <Stack direction="row" gap={2} wrap>
        <Stack direction="row" gap={2}>
        <Button size="sm" variant="neutral" data-case="previous-step" disabled={at === 0} onClick={() => setAt((n) => Math.max(0, n - 1))}>{t({ en: 'Previous step', ko: '이전 단계' })}</Button>
        <Button size="sm" variant="tinted" data-case="next-step" disabled={at === ORDER_STEPS.length - 1} onClick={() => setAt((n) => Math.min(ORDER_STEPS.length - 1, n + 1))}>{t({ en: 'Next step', ko: '다음 단계' })}</Button>
        </Stack>
        <Stack direction="row" gap={2}>
        <Button size="sm" variant="plain" onClick={() => setAt(0)}>{t({ en: 'To the start', ko: '처음으로' })}</Button>
        <Button size="sm" variant="plain" onClick={() => setAt(ORDER_STEPS.length - 1)}>{t({ en: 'To the end', ko: '끝으로' })}</Button>
        </Stack>
      </Stack>
    </>
  );
}

type LogEntry = { id: string; title: string; time: string; description?: string; tone?: 'accent' | 'info' | 'success' | 'warning' | 'danger'; icon?: ReactNode };
/* a log, oldest first; the demo shows the first n of it, newest at the top */
function useActivity(): LogEntry[] {
  const t = useT(), yesterday = t({ en: 'Yesterday', ko: '어제' });
  return [
    { id: 'draft', title: t({ en: 'Draft written', ko: '초안 작성' }), time: t({ en: 'Nov 18', ko: '11월 18일' }), icon: <Pencil /> },
    { id: 'invite', title: t({ en: 'Invited Seoyun Lee', ko: '이서윤 님 초대' }), time: yesterday, icon: <UserPlus />, tone: 'accent' },
    { id: 'due', title: t({ en: 'One day left until the deadline', ko: '마감이 하루 남았어요' }), time: yesterday, icon: <AlertTriangle />, tone: 'warning' },
    { id: 'comments', title: t({ en: '2 comments', ko: '댓글 2개' }), time: '09:15', description: t({ en: '“Please give the prices in won.”', ko: '“가격표 단위를 원으로 맞춰 주세요.”' }), icon: <MessageSquare />, tone: 'info' },
    { id: 'approved', title: t({ en: 'Review approved', ko: '검토 승인' }), time: '10:42', description: t({ en: 'Approved by Jimin Park.', ko: '박지민 님이 승인했어요.' }), icon: <CheckCircle2 />, tone: 'success' },
    { id: 'published', title: t({ en: 'Published', ko: '공개 게시' }), time: '11:05', description: t({ en: 'Posted to the customer notice board.', ko: '고객 공지 게시판에 올렸어요.' }), icon: <Share />, tone: 'accent' },
  ];
}
function useDeploys(): LogEntry[] {
  const t = useT(), nov20 = t({ en: 'Nov 20', ko: '11월 20일' });
  return [
    { id: 'v030', title: t({ en: '0.3.0 tagged', ko: '0.3.0 태그' }), time: t({ en: 'Nov 19', ko: '11월 19일' }) },
    { id: 'ci', title: t({ en: 'CI failed: touch checks', ko: 'CI 실패: 터치 검사' }), time: nov20, description: t({ en: 'Synthetic gestures did not arrive, so those checks are now skipped.', ko: '합성 제스처가 전달되지 않아 건너뛰게 바꿨어요.' }), tone: 'danger' },
    { id: 'v040', title: t({ en: '0.4.0 released', ko: '0.4.0 배포' }), time: nov20, tone: 'success' },
    { id: 'fix', title: t({ en: 'Two Safari fixes', ko: 'Safari 수정 두 건' }), time: nov20, tone: 'info' },
    { id: 'v050', title: t({ en: '0.5.0 in preparation', ko: '0.5.0 준비' }), time: t({ en: 'Next week', ko: '다음 주' }), tone: 'accent' },
  ];
}
function Log({ entries, start, label }: { entries: LogEntry[]; start: number; label: string }) {
  const t = useT();
  const [n, setN] = useState(start);
  return (
    <>
      <Timeline aria-label={label}>
        {entries.slice(0, n).reverse().map((e) => (e.icon
          ? <TimelineItem key={e.id} icon={e.icon} tone={e.tone} title={e.title} time={e.time} description={e.description} />
          : <TimelineItem key={e.id} tone={e.tone} title={e.title} time={e.time} description={e.description} />))}
      </Timeline>
      <Stack direction="row" gap={2} wrap>
        <Button size="sm" variant="neutral" data-case="previous" disabled={n <= 1} onClick={() => setN((x) => Math.max(1, x - 1))}>{t({ en: 'Previous', ko: '이전' })}</Button>
        <Button size="sm" variant="tinted" data-case="next" disabled={n >= entries.length} onClick={() => setN((x) => Math.min(entries.length, x + 1))}>{t({ en: 'Next', ko: '다음' })}</Button>
      </Stack>
    </>
  );
}
function EventLog() { const t = useT(); return <Log entries={useActivity()} start={4} label={t({ en: 'Document activity', ko: '문서 활동' })} />; }
function DeployLog() { const t = useT(); return <Log entries={useDeploys()} start={3} label={t({ en: 'Deploy log', ko: '배포 기록' })} />; }

/* `?scroll=1`: a capped card with a header, a hidden footer and a footer; an app's frame; an area in an area; one in a popover: for spec/scroll-area.spec.mjs */
const SCROLL = typeof location !== 'undefined' && new URLSearchParams(location.search).get('scroll') === '1';
function ScrollAreaCases() {
  const [a, setA] = useState<HTMLElement | null>(null), [n, setN] = useState(30);
  const rows = Array.from({ length: n }, (_, i) => <p key={i} style={{ margin: 0 }}>Row {i}</p>);
  return (
    <Demo col data-demo="scroll-area-cases" style={{ gap: 16 }}>
      <Card style={{ maxHeight: 200, width: 260 }} data-case="capped"><CardHeader title="Top" /><ScrollArea fill padding={16}>{rows}</ScrollArea><footer hidden>None</footer></Card>
      <Card style={{ maxHeight: 200, width: 260 }} data-case="footer"><ScrollArea fill padding={16}>{rows}</ScrollArea><footer style={{ padding: 12 }}>Foot</footer></Card>
      <div style={{ ['--sg-frame-radius' as string]: '32px', borderRadius: 32, border: '1px solid', overflow: 'hidden', height: 200, width: 260, display: 'flex', flexDirection: 'column' }} data-case="frame">
        <ScrollArea fill scrollbar="hover" padding={20}><ScrollArea maxHeight={60}>{rows}</ScrollArea>{rows}</ScrollArea>
      </div>
      <Card hidden data-case="hidden"><ScrollArea fill>Hidden</ScrollArea></Card>
      <Stack direction="row" gap={2}><Button data-case="open" onClick={(e) => setA(e.currentTarget)}>Open</Button><Button data-case="few" onClick={() => setN(2)}>Few</Button></Stack>
      <Popover open={!!a} onClose={() => setA(null)} anchor={a} aria-label="Rows"><ScrollArea maxHeight={160}>{rows}<Button>In it</Button></ScrollArea></Popover>
    </Demo>
  );
}
/* cards of one height: a list with nothing above it, and text under a header; then lines wider than their box */
function ScrollAreaDemo() {
  const t = useT(), places = usePlaces();
  const lines = Array.from({ length: 9 }, (_, i) => `2026-05-${String(i + 10)}T09:12:0${i}Z  sensor-${i + 1}  soil_moisture=${41 + i}%  temperature=${18 + i}.4C  battery=${97 - i}%  signal=-${60 + i}dBm  firmware=2.4.${i}`);
  return (
    <Demo col data-demo="scroll-area" style={{ alignItems: 'stretch', gap: 16 }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', gap: 16 }}>
        <Card variant="outlined" style={{ height: 280 }} data-case="list">
          <ScrollArea fill aria-label={t({ en: 'Places', ko: '장소' })}><List plain density="compact">{places.map((p) => <ListItem key={p} title={p} />)}</List></ScrollArea>
        </Card>
        <Card variant="outlined" style={{ height: 280 }} data-case="text">
          <CardHeader title={t({ en: 'Watering notes', ko: '물 주기 메모' })} />
          <ScrollArea fill scrollbar="hover" padding={16} aria-label={t({ en: 'Watering notes', ko: '물 주기 메모' })}>
            <Stack gap={3}>{places.slice(0, 9).map((p, i) => <Text key={p}>{t({ en: `${p}: water the beds by the wall every ${i + 2} days, early in the morning.`, ko: `${p}: 담장 옆 화단에는 ${i + 2}일마다 이른 아침에 물을 줍니다.` })}</Text>)}</Stack>
          </ScrollArea>
        </Card>
      </div>
      <ScrollArea maxHeight={140} aria-label={t({ en: 'Sensor readings', ko: '센서 기록' })} data-case="wide"><pre lang="en" style={{ margin: 0, font: '12px/1.6 var(--sg-font-mono, monospace)', color: 'var(--sg-label-secondary)' }}>{lines.join('\n')}</pre></ScrollArea>
    </Demo>
  );
}
/* the chat's header: the process button opens the side pane's sheet while narrow, and collapses and restores it while
   split. Inside a nested split the SplitView to open is the outer one, read above the inner split and passed in (and
   the button shows only while narrow) */
function ChatHeader({ split, show }: { split?: { narrow: boolean; setOpen: (o: boolean) => void }; show?: string }) {
  const t = useT(), near = useSplitView(), { narrow, setOpen } = split ?? near;
  /* while split, the same button collapses the process and restores it (this SplitView's own, not a nested one's) */
  const toggle = !split && !narrow;
  return (
    <AppBar attached level={3} title={t({ en: 'Garden assistant', ko: '텃밭 어시스턴트' })} style={{ position: 'relative' }}
      trailing={narrow
        ? <Button size="sm" variant="tinted" data-case="side-pane" startIcon={<Activity />} aria-haspopup="dialog" onClick={() => setOpen(true)}>{show ?? t({ en: 'Show process', ko: '진행 과정 보기' })}</Button>
        : toggle ? <Button size="sm" variant="tinted" data-case="side-pane" startIcon={<Activity />} aria-expanded={!near.collapsed} aria-controls={near.sideId} onClick={() => near.setCollapsed(!near.collapsed)}>
            {near.collapsed ? t({ en: 'Show process', ko: '진행 과정 보기' }) : t({ en: 'Hide process', ko: '진행 과정 숨기기' })}</Button> : undefined} />
  );
}
type Placement = 'start' | 'end' | 'top' | 'bottom';
function SplitViewDemo() {
  const t = useT();
  const [width, setWidth] = useState(860);
  const [variant, setVariant] = useState<'attached' | 'panels'>('panels');
  const [placement, setPlacement] = useState<Placement>('end');
  const [resizable, setResizable] = useState(true);
  const stacked = placement === 'top' || placement === 'bottom';
  const steps = [
    t({ en: 'Read the plot plan', ko: '텃밭 배치도 읽기' }), t({ en: 'Checked this week’s weather', ko: '이번 주 날씨 확인' }),
    t({ en: 'Compared watering schedules', ko: '물 주기 일정 비교' }), t({ en: 'Drafted the reply', ko: '답변 작성' }),
  ];
  return (
    <Demo col style={{ padding: 16, gap: 12, alignItems: 'stretch' }} data-demo="split-view">
      <Stack direction="row" gap={3} align="center" style={{ flexWrap: 'wrap' }}>
        <SegmentedControl size="sm" data-case="look" aria-label={t({ en: 'Look', ko: '모양' })} value={variant} onChange={setVariant} options={[
          { value: 'attached', label: t({ en: 'Attached', ko: '붙은 패널' }), dataAttributes: { 'data-case': 'attached' } }, { value: 'panels', label: t({ en: 'Panels', ko: '둥근 패널' }), dataAttributes: { 'data-case': 'panels' } }]} />
        <SegmentedControl size="sm" data-case="placement" aria-label={t({ en: 'Side pane', ko: '사이드 패널' })} value={placement} onChange={setPlacement} options={[
          { value: 'start', label: t({ en: 'Start', ko: '시작' }), dataAttributes: { 'data-case': 'start' } }, { value: 'end', label: t({ en: 'End', ko: '끝' }), dataAttributes: { 'data-case': 'end' } },
          { value: 'top', label: t({ en: 'Top', ko: '위' }), dataAttributes: { 'data-case': 'top' } }, { value: 'bottom', label: t({ en: 'Bottom', ko: '아래' }), dataAttributes: { 'data-case': 'bottom' } }]} />
        <label className="label-row" style={{ gap: 8 }}><Text variant="subhead">{t({ en: 'Resizable', ko: '크기 조절' })}</Text><Switch checked={resizable} onChange={setResizable} /></label>
      </Stack>
      <Stack direction="row" gap={3} align="center">
        <Text variant="subhead" style={{ flex: 'none' }}>{t({ en: 'Width', ko: '너비' })}</Text>
        <Slider aria-label={t({ en: 'Width of the box', ko: '상자의 너비' })} min={320} max={900} step={10} value={width} onChange={setWidth} format={(v) => `${v}px`} style={{ flex: 1 }} />
      </Stack>
      <div style={{ maxWidth: '100%', width, height: stacked ? 440 : 320, border: '1px solid var(--sg-separator)', borderRadius: 12, overflow: 'hidden', background: 'var(--sg-bg-grouped)', padding: variant === 'panels' ? 12 : 0 }}>
        <SplitView variant={variant} sidePlacement={placement} resizable={resizable} breakpoint={640} sideSize={stacked ? 180 : 280} style={{ height: '100%' }}
          sideLabel={t({ en: 'Process', ko: '진행 과정' })} side={
            <ScrollArea fill><List plain density="compact" titleLines={2}>{steps.map((s, i) => <ListItem key={i} leading={<CheckCircle2 />} plainLeading title={s} />)}</List></ScrollArea>
          }>
          <ChatHeader />
          {/* the text starts under the title, 16 px in: the rim is 4 of them */}
          <ScrollArea fill padding={16}>
            <Text>{t({ en: 'Water the tomatoes in the morning, and the lettuce every other day while it stays dry.', ko: '토마토는 아침에 물을 주고, 상추는 건조한 동안 이틀에 한 번 주세요.' })}</Text>
          </ScrollArea>
        </SplitView>
      </div>
    </Demo>
  );
}

/* a split split again: the chat above a log, with the process beside both */
function NestedSplitDemo() {
  const t = useT();
  return (
    <Demo col style={{ padding: 16, gap: 8, alignItems: 'stretch' }} data-demo="split-view-nested">
      <Text variant="footnote" tone="secondary">{t({ en: 'Nested: a split inside a pane; each handle resizes its own split', ko: '중첩: 패널 안의 분할. 손잡이마다 해당 분할의 크기를 조절합니다.' })}</Text>
      <div style={{ height: 460, border: '1px solid var(--sg-separator)', borderRadius: 12, overflow: 'hidden', background: 'var(--sg-bg-grouped)', padding: 12 }}>
        <SplitView variant="panels" resizable breakpoint={640} sideSize={260} style={{ height: '100%' }} sideLabel={t({ en: 'Plan', ko: '계획' })} side={
          <ScrollArea fill><List plain density="compact">{[t({ en: 'Read the plot plan', ko: '텃밭 배치도 읽기' }), t({ en: 'Checked the weather', ko: '날씨 확인' }), t({ en: 'Drafted the reply', ko: '답변 작성' })].map((s, i) => <ListItem key={i} leading={<CheckCircle2 />} plainLeading title={s} />)}</List></ScrollArea>
        }>
          <ChatAndLog />
        </SplitView>
      </div>
    </Demo>
  );
}
/* the inner split, under the outer one: its header opens the outer split's process sheet */
function ChatAndLog() {
  const t = useT(), outer = useSplitView();
  const lines = ['$ garden plan --week 50', 'read plot.yaml (12 beds)', 'fetched forecast: 3 dry days', 'watering: tomatoes daily, lettuce every 2 days', 'done in 1.4 s'];
  return (
    <SplitView variant="panels" resizable breakpoint={0} sidePlacement="bottom" sideSize={150} sideLabel={t({ en: 'Log', ko: '로그' })} side={
      <ScrollArea fill><pre lang="en" style={{ margin: 0, padding: 8, font: '12px/1.6 var(--sg-font-mono, monospace)', color: 'var(--sg-label-secondary)' }}>{lines.join('\n')}</pre></ScrollArea>
    }>
      <ChatHeader split={outer} show={t({ en: 'Show plan', ko: '계획 보기' })} />
      <ScrollArea fill padding={16}>
        <Text>{t({ en: 'Water the tomatoes in the morning, and the lettuce every other day while it stays dry.', ko: '토마토는 아침에 물을 주고, 상추는 건조한 동안 이틀에 한 번 주세요.' })}</Text>
      </ScrollArea>
    </SplitView>
  );
}
