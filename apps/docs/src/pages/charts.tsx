/* Charts and figures: KPI stats, line / area, bars, donut, sparklines and the small marks that live in table cells. */
import { useEffect, useMemo, useState } from 'react';
import {
  BarChart, BarMeter, Button, CalendarHeatmap, Checkbox, Code, DonutChart, Heatmap, IntervalPlot, LineChart, Meter, ScatterChart, SegmentedControl, Slider, SpanChart, Sparkline, Stack, Stat, Text, TransitionGraph, SequenceChart, type SequenceLifeline, type SequenceMessage,
  type SpanItem, type TransitionEdge, type TransitionNode,
} from '@satin-glass/react';
import { Banknote, MousePointerClick, RotateCcw, ShoppingBag } from 'lucide-react';
import { Demo, Page, Section, Usage } from '../shared';
import { L, useLang, useLocale, useT } from '../i18n';
import { useDisplaySettings } from '../settings';
import { useData, type ShopData } from '../data';
import ChartsStat from '../examples/charts-stat';
import chartsStatSrc from '../examples/charts-stat?raw';
import ChartsMeter from '../examples/charts-meter';
import chartsMeterSrc from '../examples/charts-meter?raw';
import ChartsLine from '../examples/charts-line';
import chartsLineSrc from '../examples/charts-line?raw';
import ChartsBar from '../examples/charts-bar';
import chartsBarSrc from '../examples/charts-bar?raw';
import ChartsScatter from '../examples/charts-scatter';
import chartsScatterSrc from '../examples/charts-scatter?raw';
import ChartsDonut from '../examples/charts-donut';
import chartsDonutSrc from '../examples/charts-donut?raw';
import ChartsSpan from '../examples/charts-span';
import ChartsSpanValue from '../examples/charts-span-value';
import chartsSpanSrc from '../examples/charts-span?raw';
import chartsSpanValueSrc from '../examples/charts-span-value?raw';
import ChartsCalendarHeatmap from '../examples/charts-calendar-heatmap';
import chartsCalendarHeatmapSrc from '../examples/charts-calendar-heatmap?raw';
import ChartsHeatmap from '../examples/charts-heatmap';
import chartsHeatmapSrc from '../examples/charts-heatmap?raw';
import ChartsTransition from '../examples/charts-transition';
import chartsTransitionSrc from '../examples/charts-transition?raw';
import ChartsSequence from '../examples/charts-sequence';
import chartsSequenceSrc from '../examples/charts-sequence?raw';
import ChartsRibbon from '../examples/charts-ribbon';
import chartsRibbonSrc from '../examples/charts-ribbon?raw';
import { releaseRun, RibbonDemo, tripRuns } from '../ribbon-demo';

type Day = ShopData['DAYS'][number];
type Key = 'visits' | 'orders' | 'revenue';
const week = (days: Day[], k: Key) => days.slice(-7).reduce((a, d) => a + d[k], 0);
const lastWeek = (days: Day[], k: Key) => days.slice(-14, -7).reduce((a, d) => a + d[k], 0);
const pct = (days: Day[], k: Key) => { const v = (week(days, k) / lastWeek(days, k) - 1) * 100; return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`; };

export function ChartsPage() {
  const t = useT();
  return (
    <Page title={t({ en: 'Charts and measures', ko: '차트와 지표' })}
      intro={<L
      en="Charts drawn in SVG (the heatmaps in HTML), with series colours from theme tokens (--sg-chart-1…6). Moving between points with the keyboard reads each value aloud, and line, bar, scatter and span charts, the heatmap and the transition graph also give the full data as a table hidden from view."
      ko="SVG로 그린 차트(히트맵은 HTML)로, 계열 색은 테마 토큰(--sg-chart-1…6)을 씁니다. 키보드로 점 사이를 옮겨 다니면 값을 읽어 주고, 선·막대·산점도·구간 차트와 히트맵, 전이 그래프는 전체 데이터를 화면에 보이지 않는 표로도 제공합니다." />}>
      <Stats />
      <Meters />
      <Lines />
      <Bars />
      <Scatter />
      <Spans />
      <Heatmaps />
      <CalendarHeatmaps />
      <Transitions />
      <Sequences />
      <Ribbons />
      <Donut />
      <Small />
    </Page>
  );
}

function Meters() {
  const t = useT(), locale = useLocale();
  const [used, setUsed] = useState(37.4);
  const left = (50 - used).toFixed(1);
  const storage = used > 45 ? t({ en: 'Almost full', ko: '거의 다 찼어요' }) : used >= 30 ? t({ en: `${left} GB left · worth tidying up`, ko: `${left} GB 남았어요 · 정리하면 좋아요` }) : t({ en: `${left} GB left`, ko: `${left} GB 남았어요` });
  const storageLabel = t({ en: 'Storage', ko: '저장 공간' });
  return (
    <Section id="meter" refs={['Meter']} title={t({ en: 'Meter', ko: '미터 (Meter)' })} intro={<L
      en="A value within a fixed range, such as storage, a quota or a score, unlike Progress, where a task moves towards its end. Given low, high and optimum, it takes its colour from the band (good, warning or bad); pass status to say the same in words."
      ko="저장 공간, 할당량, 점수처럼 정해진 범위 안의 값으로, 작업이 끝을 향해 가는 진행(Progress)과는 다릅니다. low · high · optimum을 지정하면 구간에 따라 색이 정해지고(좋음 · 주의 · 나쁨), 같은 뜻을 글로도 전하려면 status 옵션을 넘깁니다." />}>
      <div className="grid grid--2">
        <Demo col data-demo="meter">
          <Meter label={storageLabel} value={used} max={50} low={30} high={45} optimum={0} format={(v) => `${v.toFixed(1)} GB / 50 GB`} status={storage} />
          <Meter label={t({ en: 'API calls this month', ko: '이번 달 API 호출' })} value={8200} max={10000} format={(v) => `${v.toLocaleString(locale)} / 10,000`} />
          <Meter label={t({ en: 'Customer satisfaction', ko: '고객 만족도' })} value={4.3} min={1} max={5} low={3} high={4} optimum={5} format={(v) => `${v.toFixed(1)} / 5`} status={t({ en: 'Good · up 0.2 on last month', ko: '좋아요 · 지난달보다 0.2 올랐어요' })} />
          <Meter label={t({ en: 'Battery', ko: '배터리' })} size="sm" value={18} low={20} high={80} optimum={100} status={t({ en: 'Needs charging', ko: '충전이 필요해요' })} />
          <Meter data-case="unknown" label={t({ en: 'Response time target', ko: '응답 시간 목표' })} value={Number.NaN} labels={{ unavailable: t({ en: 'Unknown', ko: '알 수 없음' }) }} status={t({ en: 'Measuring', ko: '측정 중이에요' })} />
        </Demo>
        <Demo col data-demo="meter-bands">
          <Text variant="subhead" tone="secondary">{t({ en: 'Change the value and the colour and text follow the band (warning from 30 GB, bad above 45 GB)', ko: '값을 바꾸면 구간에 따라 색과 문구가 바뀝니다 (30 GB부터 주의, 45 GB를 넘으면 나쁨)' })}</Text>
          <Meter label={storageLabel} value={used} max={50} low={30} high={45} optimum={0} format={(v) => `${v.toFixed(1)} GB`} status={storage} />
          <Slider aria-label={t({ en: 'Storage used', ko: '사용한 저장 공간' })} min={0} max={50} step={0.1} value={used} onChange={setUsed} format={(v) => `${v.toFixed(1)} GB`} />
        </Demo>
      </div>
      <Usage example={ChartsMeter} code={chartsMeterSrc} />
    </Section>
  );
}

function Stats() {
  const t = useT(), d = useData();
  const [loading, setLoading] = useState(false);
  const reload = () => { setLoading(true); setTimeout(() => setLoading(false), 1200); };
  const labels = { up: t({ en: 'Up', ko: '증가' }), down: t({ en: 'Down', ko: '감소' }), flat: t({ en: 'No change', ko: '변화 없음' }) };
  const hint = t({ en: 'vs last week', ko: '지난주보다' });
  const recent = d.DAYS.slice(-14);
  return (
    <Section id="stat" refs={['Stat']} title={t({ en: 'Stat', ko: '지표 (Stat)' })} intro={<L
      en="The one number that matters most, how it changed and its recent trend. The change is stated in text as well as shown by arrow and colour. For a metric where a rise is bad, such as costs or returns, invert flips the colours."
      ko="가장 중요한 숫자 하나와 그 변화, 최근 흐름입니다. 변화는 화살표와 색뿐 아니라 텍스트로도 알려 줍니다. 비용이나 반품처럼 오르면 나쁜 지표는 invert로 색을 뒤집습니다." />}>
      <Demo col data-demo="stats">
        <Button size="sm" variant="neutral" startIcon={<RotateCcw />} onClick={reload} disabled={loading} style={{ alignSelf: 'flex-start' }}>{t({ en: 'Reload', ko: '다시 불러오기' })}</Button>
        <div className="grid grid--4 stat-grid">
          <Stat label={t({ en: 'Visits', ko: '방문' })} icon={<MousePointerClick />} value={d.num(week(d.DAYS, 'visits'))} delta={pct(d.DAYS, 'visits')} hint={hint} trend={recent.map((x) => x.visits)} loading={loading} labels={labels} />
          <Stat label={t({ en: 'Orders', ko: '주문' })} icon={<ShoppingBag />} value={d.num(week(d.DAYS, 'orders'))} delta={pct(d.DAYS, 'orders')} hint={hint} trend={recent.map((x) => x.orders)} loading={loading} labels={labels} />
          <Stat label={t({ en: 'Revenue', ko: '매출' })} icon={<Banknote />} value={d.wonBrief(week(d.DAYS, 'revenue'))} delta={pct(d.DAYS, 'revenue')} hint={hint} trend={recent.map((x) => x.revenue)} loading={loading} labels={labels} />
          <Stat label={t({ en: 'Return rate', ko: '반품률' })} icon={<RotateCcw />} value="2.8%" delta={t({ en: '+0.4 pp', ko: '+0.4%p' })} hint={hint} invert trend={[2.1, 2.3, 2.2, 2.5, 2.4, 2.6, 2.8]} loading={loading} labels={labels} />
        </div>
      </Demo>
      <Usage example={ChartsStat} code={chartsStatSrc} />
    </Section>
  );
}

function Lines() {
  const t = useT(), d = useData(), locale = useLocale();
  const [area, setArea] = useState<'line' | 'area'>('area');
  /* the last ten days measured, and five more forecast from the last of them */
  const forecast = d.DAYS.slice(-15).map(({ day, visits }, i) => ({ day, visits: i < 10 ? visits : null, forecast: i < 9 ? null : visits }));
  return (
    <Section id="line-and-area" refs={['LineChart']} title={t({ en: 'Line · area', ko: '선 · 영역' })} intro={<L
      en="A crosshair and the values of every series follow the pointer. Press a legend entry to hide or show its series (the last one cannot be hidden). In high contrast, forced colours and print, each of up to six lines also has a pattern of its own."
      ko="포인터를 따라 십자선과 모든 계열의 값이 뜹니다. 범례를 누르면 계열을 숨기거나 다시 보일 수 있습니다(마지막 하나는 숨길 수 없습니다). 고대비·강제 색상 모드·인쇄에서는 계열 여섯 개까지 선 모양도 서로 다릅니다." />}>
      <Demo col data-demo="line">
        <SegmentedControl size="sm" aria-label={t({ en: 'Line style', ko: '선 모양' })} value={area} onChange={setArea} options={[{ value: 'line', label: t({ en: 'Line', ko: '선' }) }, { value: 'area', label: t({ en: 'Area', ko: '영역' }) }]} style={{ alignSelf: 'flex-start' }} />
        <LineChart aria-label={t({ en: 'Daily visits and return visits', ko: '하루 방문과 재방문' })} data={d.DAYS} x="day" series={[{ key: 'visits', label: t({ en: 'Visits', ko: '방문' }) }, { key: 'returning', label: t({ en: 'Return visits', ko: '재방문' }) }]} area={area === 'area'} height={240} locale={locale}
          yFormat={(v) => d.num(v)} caption={t({ en: 'Last 30 days. Visits rise every weekend.', ko: '최근 30일. 주말마다 방문이 늘어요.' })} />
      </Demo>
      <Demo col data-demo="line-pattern" caption={<L en={<>A series can set its own line: here the forecast has <Code>line="dashed"</Code>.</>} ko={<>계열마다 선 모양을 지정할 수 있습니다. 여기서는 예측 계열에 <Code>line="dashed"</Code>를 지정했습니다.</>} />}>
        <LineChart aria-label={t({ en: 'Daily visits and their forecast', ko: '하루 방문과 예측' })} data={forecast} x="day" series={[{ key: 'visits', label: t({ en: 'Visits', ko: '방문' }) }, { key: 'forecast', label: t({ en: 'Forecast', ko: '예측' }), line: 'dashed' }]} height={200} locale={locale}
          yFormat={(v) => d.num(v)} />
      </Demo>
      <Usage title={t({ en: 'Usage: line chart', ko: '사용법: 선 차트' })} example={ChartsLine} code={chartsLineSrc} />
    </Section>
  );
}

function Bars() {
  const t = useT(), d = useData(), locale = useLocale();
  const [stacked, setStacked] = useState<'group' | 'stack'>('group');
  const [vs, setVs] = useState<'month' | 'year'>('month');
  const [signedLayout, setSignedLayout] = useState<'group' | 'stack'>('group');
  /* a change reads with its sign: +320, −140 */
  const change = useMemo(() => { const f = new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }); return (v: number) => f.format(v).replace('-', '−'); }, [locale]);
  const layoutOptions = [{ value: 'group' as const, label: t({ en: 'Grouped', ko: '묶음' }) }, { value: 'stack' as const, label: t({ en: 'Stacked', ko: '누적' }) }];
  const channels = [{ key: 'app', label: t({ en: 'App', ko: '앱' }) }, { key: 'web', label: t({ en: 'Web', ko: '웹' }) }, { key: 'store', label: t({ en: 'Store', ko: '매장' }) }];
  return (
    <Section id="bars" refs={['BarChart']} title={t({ en: 'Bars', ko: '막대' })} intro={<L
      en="Series stand side by side (grouped) or on top of each other (stacked). Values below zero hang below the zero line; stacked, positive values stack upwards and negative ones downwards."
      ko="계열을 나란히 놓거나(묶음) 쌓아서(누적) 보여 줍니다. 0보다 작은 값은 기준선 아래로 뻗고, 누적에서는 양수가 위로, 음수가 아래로 쌓입니다." />}>
      <Demo col data-demo="bar">
        <SegmentedControl size="sm" aria-label={t({ en: 'Bar layout', ko: '막대 배치' })} value={stacked} onChange={setStacked} options={layoutOptions} style={{ alignSelf: 'flex-start' }} />
        <BarChart aria-label={t({ en: 'Monthly orders by channel', ko: '채널별 월 주문' })} data={d.MONTHS} x="month" stacked={stacked === 'stack'} height={240} locale={locale}
          series={channels} />
      </Demo>
      <div className="grid grid--2" style={{ marginTop: 16 }}>
        <Demo col data-demo="bar-signed">
          <Stack direction="row" gap={2} wrap>
            <SegmentedControl size="sm" data-case="compare" aria-label={t({ en: 'Compared with', ko: '비교 기준' })} value={vs} onChange={setVs} options={[{ value: 'month', label: t({ en: 'Month before', ko: '전월' }) }, { value: 'year', label: t({ en: 'Year before', ko: '전년 같은 달' }) }]} />
            <SegmentedControl size="sm" data-case="layout" aria-label={t({ en: 'Layout of the change in orders', ko: '주문 증감 막대 배치' })} value={signedLayout} onChange={setSignedLayout} options={layoutOptions} />
          </Stack>
          <BarChart aria-label={vs === 'month' ? t({ en: 'Change in orders from the month before, by channel', ko: '전월 대비 채널별 주문 증감' }) : t({ en: 'Change in orders from the same month a year before, by channel', ko: '전년 같은 달 대비 채널별 주문 증감' })}
            data={d.ORDER_CHANGE[vs]} x="month" stacked={signedLayout === 'stack'} height={240} locale={locale} yFormat={change} series={channels} />
        </Demo>
        <Demo col data-demo="bar-negative">
          <BarChart aria-label={t({ en: 'Stock written off after stock counts, by warehouse', ko: '창고별 실사 후 재고 손실' })} data={d.STOCK_LOSS} x="month" height={240} locale={locale}
            series={[{ key: 'north', label: t({ en: 'North warehouse', ko: '북부 창고' }) }, { key: 'south', label: t({ en: 'South warehouse', ko: '남부 창고' }) }]}
            caption={t({ en: 'Units short of the books at each month’s count: every value is below zero, so the zero line is at the top.', ko: '매달 실사에서 장부보다 모자란 수량입니다. 모든 값이 0보다 작아 0 기준선이 맨 위에 있습니다.' })} />
        </Demo>
      </div>
      <HorizontalBars />
      <Usage title={t({ en: 'Usage: bar chart', ko: '사용법: 막대 차트' })} example={ChartsBar} code={chartsBarSrc} />
    </Section>
  );
}

/* campaigns with long names, one a tracking code with no spaces (it wraps inside the code too): orders from each in
   the app and on the web, and the change from the month before */
const CAMPAIGNS: { en: string; ko: string; app: number; web: number; dApp: number; dWeb: number }[] = [
  { en: 'Spring sale · free delivery on orders of ₩30,000 or more', ko: '봄 세일 · 3만 원 이상 무료 배송', app: 1240, web: 860, dApp: 310, dWeb: 120 },
  { en: 'Newsletter · returning customers', ko: '뉴스레터 · 재구매 고객', app: 420, web: 690, dApp: 40, dWeb: 85 },
  { en: 'Instagram · new arrivals carousel', ko: '인스타그램 · 신상품 캐러셀', app: 780, web: 240, dApp: 150, dWeb: -30 },
  { en: 'Search ads · brand keywords', ko: '검색 광고 · 브랜드 키워드', app: 350, web: 920, dApp: -20, dWeb: 60 },
  { en: 'Search ads · generic keywords (kitchen and dining)', ko: '검색 광고 · 일반 키워드(주방·식탁)', app: 210, web: 540, dApp: -45, dWeb: -110 },
  { en: 'Referral programme · ₩5,000 credit', ko: '친구 추천 · 5천 원 적립금', app: 530, web: 180, dApp: 95, dWeb: 20 },
  { en: 'spring_sale_2026_retargeting_cart_abandoners', ko: 'spring_sale_2026_retargeting_cart_abandoners', app: 310, web: 470, dApp: 60, dWeb: 140 },
  { en: 'Bundle offer · mugs and coasters', ko: '묶음 할인 · 머그와 코스터', app: 190, web: 260, dApp: -70, dWeb: -40 },
  { en: 'Push notification · restock alert', ko: '푸시 알림 · 재입고 알림', app: 640, web: 0, dApp: 180, dWeb: 0 },
  { en: 'YouTube · unboxing review partnership', ko: '유튜브 · 언박싱 리뷰 협업', app: 270, web: 330, dApp: 30, dWeb: -15 },
];

function HorizontalBars() {
  const t = useT(), lang = useLang(), locale = useLocale();
  const [layout, setLayout] = useState<'group' | 'stack'>('group');
  const [measure, setMeasure] = useState<'orders' | 'change'>('orders');
  const [values, setValues] = useState(true);
  const data = useMemo(() => CAMPAIGNS.map((c) => ({ name: c[lang], app: measure === 'orders' ? c.app : c.dApp, web: measure === 'orders' ? c.web : c.dWeb })), [lang, measure]);
  /* a change reads with its sign: +310, −45 */
  const change = useMemo(() => { const f = new Intl.NumberFormat(locale, { signDisplay: 'exceptZero' }); return (v: number) => f.format(v).replace('-', '−'); }, [locale]);
  return (
    <Demo col data-demo="bar-horizontal" style={{ marginTop: 16 }}>
      <Text variant="subhead" tone="secondary">{t({
        en: 'Horizontal (orientation="horizontal"), for long category names: each name sits in a column at the start, wraps to two lines and is then cut short, while the tooltip gives it in full. ↑ and ↓ move between rows.',
        ko: '가로 막대(orientation="horizontal")는 범주 이름이 길 때 씁니다. 이름은 시작 쪽 열에 두 줄까지 줄바꿈된 뒤 잘리며, 툴팁에는 전체 이름이 나옵니다. ↑와 ↓로 행 사이를 이동합니다.',
      })}</Text>
      <Text variant="subhead" tone="secondary">{t({
        en: 'valueLabels writes each bar\'s value past its end, in the tooltip\'s format (yFormat), so bars can be compared without reading the axis. Stacked bars have none: a stack\'s total is not one of the values.',
        ko: 'valueLabels를 켜면 각 막대 끝에 툴팁과 같은 형식(yFormat)으로 값이 표시되어, 축을 읽지 않고도 막대끼리 비교할 수 있습니다. 누적 막대에는 표시되지 않습니다. 누적 막대의 합계는 데이터에 있는 값이 아니기 때문입니다.',
      })}</Text>
      <Stack direction="row" gap={2} align="center" wrap>
        <SegmentedControl size="sm" aria-label={t({ en: 'Campaign figure', ko: '캠페인 수치' })} value={measure} onChange={setMeasure} options={[{ value: 'orders', label: t({ en: 'Orders', ko: '주문' }), dataAttributes: { 'data-case': 'orders' } }, { value: 'change', label: t({ en: 'Change from last month', ko: '전월 대비 증감' }), dataAttributes: { 'data-case': 'change' } }]} />
        <SegmentedControl size="sm" aria-label={t({ en: 'Layout of the campaign bars', ko: '캠페인 막대 배치' })} value={layout} onChange={setLayout} options={[{ value: 'group', label: t({ en: 'Grouped', ko: '묶음' }), dataAttributes: { 'data-case': 'grouped' } }, { value: 'stack', label: t({ en: 'Stacked', ko: '누적' }), dataAttributes: { 'data-case': 'stacked' } }]} />
        <Checkbox data-case="values" checked={values} onChange={setValues} label={t({ en: 'Values at bar ends', ko: '막대 끝에 값 표시' })} />
      </Stack>
      <BarChart orientation="horizontal" aria-label={measure === 'orders' ? t({ en: 'Orders by campaign, app and web', ko: '캠페인별 앱·웹 주문' }) : t({ en: 'Change in orders from last month by campaign, app and web', ko: '캠페인별 앱·웹 주문의 전월 대비 증감' })}
        data={data} x="name" stacked={layout === 'stack'} valueLabels={values} locale={locale} yFormat={measure === 'change' ? change : undefined}
        series={[{ key: 'app', label: t({ en: 'App', ko: '앱' }) }, { key: 'web', label: t({ en: 'Web', ko: '웹' }) }]}
        caption={t({ en: 'Last 30 days. The push notification went to the app only.', ko: '최근 30일. 푸시 알림은 앱에만 보냈습니다.' })} />
    </Demo>
  );
}

function Scatter() {
  const t = useT(), d = useData(), locale = useLocale();
  const [y, setY] = useState<'sold' | 'rating'>('sold');
  const [scale, setScale] = useState<'log' | 'linear'>('log');
  const top = [...d.PRODUCTS].sort((a, b) => b.sold - a.sold).slice(0, 2).map((p) => p.name);
  return (
    <Section id="scatter-plot" refs={['ScatterChart']} title={t({ en: 'Scatter plot (ScatterChart)', ko: '산점도 (ScatterChart)' })} intro={<L
      en="Each point plots two values of the same thing, such as price and units sold, and a log scale spaces out values that span several orders of magnitude. Each of up to six groups has a colour and a point shape of its own; a group's shape option sets another. The pointer finds the nearest point, and the arrow keys step through the points from the left."
      ko="같은 대상의 두 값(가격과 판매량 등)을 점 하나로 나타내며, 값이 여러 자릿수에 걸칠 때는 로그 스케일로 간격을 고르게 펼칩니다. 묶음 여섯 개까지 색과 점 모양이 서로 다르며, 점 모양은 묶음의 shape 옵션으로 바꿀 수 있습니다. 포인터를 올리면 가장 가까운 점을 찾고, 방향키로는 왼쪽부터 점을 하나씩 옮겨 다닙니다." />}>
      <Demo col data-demo="scatter">
        <Stack direction="row" gap={2} wrap>
          <SegmentedControl size="sm" aria-label={t({ en: 'Vertical axis', ko: '세로축' })} value={y} onChange={setY} options={[{ value: 'sold', label: t({ en: 'Units sold', ko: '판매량' }) }, { value: 'rating', label: t({ en: 'Rating', ko: '평점' }) }]} />
          <SegmentedControl size="sm" data-case="scale" aria-label={t({ en: 'Price scale', ko: '가격 스케일' })} value={scale} onChange={setScale} options={[{ value: 'log', label: t({ en: 'Log scale', ko: '로그 스케일' }), dataAttributes: { 'data-case': 'log' } }, { value: 'linear', label: t({ en: 'Linear scale', ko: '선형 스케일' }), dataAttributes: { 'data-case': 'linear' } }]} />
        </Stack>
        <ScatterChart aria-label={t({ en: `${y === 'sold' ? 'Units sold' : 'Rating'} by price`, ko: `가격 대비 ${y === 'sold' ? '판매량' : '평점'}` })} data={d.PRODUCTS.filter((p) => !p.paused) as unknown as Record<string, string | number>[]} x="price" y={y} pointLabel="name"
          group="category" groups={d.CATEGORIES.map((c) => ({ key: c.key, label: c.label }))} highlight={top} xScale={scale} height={280} locale={locale}
          xLabel={t({ en: 'Price (₩)', ko: '가격(원)' })} yLabel={y === 'sold' ? t({ en: 'Units sold, 30 days', ko: '30일 판매량' }) : t({ en: 'Rating (out of 5)', ko: '평점(5점 만점)' })} xFormat={(v) => d.wonShort(v)} yFormat={(v) => (y === 'rating' ? v.toFixed(1) : d.num(v))} />
      </Demo>
      <Usage example={ChartsScatter} code={chartsScatterSrc} />
    </Section>
  );
}

/* an agent's run on four lanes: the main conversation and three sub-agents it started, in seconds from its start. A
   model call's `wait`: how long it waited for its first response (a part of its bar); tool runs that go off the machine
   (a search, a fetch, a deploy) are external requests */
const RUN_T0 = 1765440000000;
type RunItem = { id: string; lane: string; start: number; end?: number; label: { en: string; ko: string }; kind: 'model' | 'tool' | 'external'; status?: SpanItem['status']; wait?: number };
/* model calls named by what each did, so their buttons and the readout tell them apart */
const call = (en: string, ko: string) => ({ en, ko });
const tool = (name: string) => ({ en: name, ko: name });
const RUN: RunItem[] = [
  { id: 'm1', lane: 'main', start: 0, end: 1.85, label: call('Plan the task', '작업 계획'), kind: 'model', wait: 0.6 },
  { id: 'm2', lane: 'main', start: 1.9, end: 1.95, label: tool('read_file'), kind: 'tool' },
  { id: 'm3', lane: 'main', start: 2.0, end: 4.6, label: call('Split the work', '작업 나누기'), kind: 'model', wait: 0.9 },
  { id: 's1a', lane: 'sub-1', start: 2.2, end: 3.9, label: call('Plan the search', '검색 계획'), kind: 'model', wait: 0.5 },
  { id: 's2a', lane: 'sub-2', start: 2.3, end: 5.0, label: call('Plan the build', '빌드 계획'), kind: 'model', wait: 1.1 },
  { id: 's3a', lane: 'sub-3', start: 2.4, end: 3.1, label: call('Plan the preview', '미리보기 계획'), kind: 'model', wait: 0.3 },
  { id: 's3b', lane: 'sub-3', start: 3.2, label: tool('deploy_preview'), kind: 'external', status: 'done' },
  { id: 's1b', lane: 'sub-1', start: 3.95, end: 4.02, label: tool('grep'), kind: 'tool' },
  { id: 's1c', lane: 'sub-1', start: 4.1, end: 5.6, label: call('Summarise the findings', '찾은 내용 요약'), kind: 'model', status: 'stopped', wait: 0.04 },
  { id: 'm4', lane: 'main', start: 4.7, end: 7.9, label: tool('web_search'), kind: 'external' },
  { id: 'm5', lane: 'main', start: 4.8, end: 6.0, label: tool('fetch_url'), kind: 'external', status: 'failed' },
  { id: 's2b', lane: 'sub-2', start: 5.1, end: 9.8, label: tool('build'), kind: 'tool' },
  { id: 's2c', lane: 'sub-2', start: 5.2, end: 8.4, label: tool('typecheck'), kind: 'tool', status: 'unknown' },
  { id: 's1d', lane: 'sub-1', start: 5.7, label: tool('lint'), kind: 'tool', status: 'skipped' },
  { id: 's3c', lane: 'sub-3', start: 6.5, label: call('Check the preview', '미리보기 확인'), kind: 'model', wait: 1.4 },
  { id: 'm6', lane: 'main', start: 8.0, end: 10.3, label: call('Read the results', '결과 읽기'), kind: 'model', wait: 0.7 },
  { id: 's2d', lane: 'sub-2', start: 9.9, end: 11.6, label: call('Report the build', '빌드 보고'), kind: 'model', wait: 1.2 },
  { id: 'm7', lane: 'main', start: 10.4, label: tool('run_tests'), kind: 'tool' },
  { id: 's3d', lane: 'sub-3', start: 12.0, end: 12.06, label: tool('screenshot'), kind: 'tool' },
];
const RUN_NOW = 12.4, RUN_END = 14;
/* the run as it stood at `at` seconds: what had started, a span not yet over still running, a call still waiting for its
   first response with a wait that has no end yet */
const runAt = (at: number, t: (p: { en: string; ko: string }) => string): SpanItem[] => RUN.filter((r) => r.start <= at).map((r) => {
  const over = r.end === undefined ? r.status !== undefined : r.end <= at;
  const answered = r.wait !== undefined && r.start + r.wait <= at;
  return { id: r.id, laneId: r.lane, startedAt: RUN_T0 + r.start * 1000, endedAt: over && r.end !== undefined ? RUN_T0 + r.end * 1000 : undefined, label: t(r.label), kind: r.kind, status: over ? r.status : undefined,
    ...(r.wait !== undefined ? { parts: [{ startedAt: RUN_T0 + r.start * 1000, endedAt: answered ? RUN_T0 + (r.start + r.wait) * 1000 : undefined, kind: 'wait' }] } : {}) };
});
/* the wait's colour: the call's, mixed towards the surface; in high contrast mixed less (75 %, the least that keeps
   3:1 against the plot in light high contrast, 3.1:1; dark 4.6:1) */
const WAIT_HC = 75;
const waitColor = (hc: boolean) => `color-mix(in oklch, var(--sg-chart-1) ${hc ? WAIT_HC : 42}%, var(--sg-surface))`;

/* what three products sell for, new and refurbished: ranges of numbers, not times (one has a single price) */
const PRICES = [
  { id: 'hn', laneId: 'headphones', start: 180, end: 420, kind: 'new', shops: 12 }, { id: 'hr', laneId: 'headphones', start: 95, end: 260, kind: 'used', shops: 5 },
  { id: 'kn', laneId: 'keyboard', start: 60, end: 240, kind: 'new', shops: 18 }, { id: 'kr', laneId: 'keyboard', start: 110, end: 110, kind: 'used', shops: 1 },
  { id: 'mn', laneId: 'monitor', start: 310, end: 780, kind: 'new', shops: 9 }, { id: 'mr', laneId: 'monitor', start: 190, end: 310, kind: 'used', shops: 4 },
];

function Spans() {
  const t = useT(), locale = useLocale();
  const [at, setAt] = useState(RUN_NOW);
  const [playing, setPlaying] = useState(false);
  const [chosen, setChosen] = useState<string | null>('s2b');
  const [zoom, setZoom] = useState<'all' | 'start'>('all');
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setAt((a) => { const n = Math.round((a + 0.25) * 100) / 100; if (n >= RUN_END) { setPlaying(false); return RUN_END; } return n; }), 250);
    return () => clearInterval(id);
  }, [playing]);
  const items = useMemo(() => runAt(at, t), [at, t]);
  const lanes = useMemo(() => [{ id: 'main', label: t({ en: 'Main', ko: '메인' }) }, { id: 'sub-1', label: 'sub-1' }, { id: 'sub-2', label: 'sub-2' }, { id: 'sub-3', label: 'sub-3' }], [t]);
  const { hc } = useDisplaySettings();
  const kinds = useMemo(() => [
    { key: 'model', label: t({ en: 'Model call', ko: '모델 호출' }) },
    { key: 'wait', label: t({ en: 'Waiting for the first response', ko: '첫 응답 대기' }), color: waitColor(hc) },
    { key: 'tool', label: t({ en: 'Tool run', ko: '도구 실행' }) },
    { key: 'external', label: t({ en: 'External request', ko: '외부 요청' }) },
  ], [t, hc]);
  const picked = items.find((i) => i.id === chosen);
  const products = useMemo(() => [{ id: 'headphones', label: t({ en: 'Headphones', ko: '헤드폰' }) }, { id: 'keyboard', label: t({ en: 'Keyboard', ko: '키보드' }) }, { id: 'monitor', label: t({ en: 'Monitor', ko: '모니터' }) }], [t]);
  const conditions = useMemo(() => [{ key: 'new', label: t({ en: 'New', ko: '새 제품' }) }, { key: 'used', label: t({ en: 'Refurbished', ko: '리퍼브' }) }], [t]);
  const prices = useMemo(() => PRICES.map(({ shops, ...p }) => ({ ...p, label: t({ en: `${shops} ${shops === 1 ? 'shop' : 'shops'}`, ko: `판매처 ${shops}곳` }) })), [t]);
  const usd = useMemo(() => { const f = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 }); return (v: number) => f.format(v); }, [locale]);
  return (
    <Section id="span-chart" refs={['SpanChart']} title={t({ en: 'Span chart (SpanChart)', ko: '구간 차트 (SpanChart)' })} intro={<L
      en={<>Draws spans of time on lanes, such as an agent's model calls and tool runs, to show what ran at the same time. Within a lane, only overlapping spans stack. <Code>parts</Code> divides a bar into parts, and <Code>selectable</Code> lets people choose a bar.</>}
      ko={<>에이전트의 모델 호출과 도구 실행처럼 시간 구간을 레인별로 그려, 무엇이 동시에 실행됐는지 보여 줍니다. 한 레인에서는 겹치는 구간만 위아래로 쌓입니다. <Code>parts</Code>로 막대를 세부 구간으로 나누고, <Code>selectable</Code>로 막대를 고를 수 있게 합니다.</>} />}>
      <Demo col data-demo="span-chart">
        <Stack direction="row" gap={2} wrap align="center">
          <Button size="sm" variant="neutral" data-case="replay" startIcon={<RotateCcw />} onClick={() => { setAt(0); setPlaying(true); }} disabled={playing}>{t({ en: 'Replay the run', ko: '실행 다시 보기' })}</Button>
          <SegmentedControl size="sm" data-case="range" aria-label={t({ en: 'Time range', ko: '시간 범위' })} value={zoom} onChange={setZoom} options={[{ value: 'all', label: t({ en: 'Whole run', ko: '실행 전체' }), dataAttributes: { 'data-case': 'all' } }, { value: 'start', label: t({ en: 'First 8 seconds', ko: '처음 8초' }), dataAttributes: { 'data-case': 'start' } }]} />
          <Text variant="footnote" tone="secondary" data-case="readout">{picked ? t({ en: `Chosen: ${picked.label}, ${lanes.find((l) => l.id === picked.laneId)?.label}`, ko: `고른 막대: ${picked.label}, ${lanes.find((l) => l.id === picked.laneId)?.label}` }) : t({ en: 'Nothing chosen', ko: '고른 막대 없음' })}</Text>
        </Stack>
        <SpanChart aria-label={t({ en: 'Agent run timeline', ko: '에이전트 실행 타임라인' })} lanes={lanes} items={items} kinds={kinds} now={RUN_T0 + at * 1000}
          domain={[RUN_T0, RUN_T0 + (zoom === 'all' ? RUN_END : 8) * 1000]} selectable selected={chosen} onSelectedChange={(id) => setChosen(id)} locale={locale}
          caption={<bdi>{t({ en: 'A mock run of one agent and three sub-agents, 14 seconds long.', ko: '에이전트 하나와 하위 에이전트 셋의 14초 실행 예시입니다.' })}</bdi>} />
      </Demo>
      <Demo col data-demo="span-chart-value" style={{ marginTop: 16 }}>
        <Text variant="footnote" tone="secondary"><L
          en={<>With <Code>axis="value"</Code>, items take a numeric <Code>start</Code> and <Code>end</Code> in place of times.</>}
          ko={<><Code>axis="value"</Code>를 지정하면 시각 대신 숫자 <Code>start</Code>와 <Code>end</Code>로 구간을 그립니다.</>} /></Text>
        <SpanChart axis="value" aria-label={t({ en: 'Price ranges by product', ko: '제품별 가격대' })} lanes={products} items={prices} kinds={conditions} valueFormat={usd} selectable locale={locale}
          caption={<bdi>{t({ en: 'Mock prices of three products, new and refurbished.', ko: '세 품목의 새 제품과 리퍼브 가격 예시입니다.' })}</bdi>} />
      </Demo>
      <Usage title={t({ en: 'Usage: spans of time', ko: '사용법: 시간 구간' })} example={ChartsSpan} code={chartsSpanSrc} />
      <Usage title={t({ en: 'Usage: ranges of numbers', ko: '사용법: 숫자 구간' })} example={ChartsSpanValue} code={chartsSpanValueSrc} />
    </Section>
  );
}

/* orders by category and weekday, each week's change against the week before, and products by four measures: fixed
   numbers, so the demo reads the same in every build */
const BY_DAY = [[42, 38, 40, 45, 61, 88, 79], [30, 28, 33, 31, 37, 52, 49], [25, 27, 24, 29, 34, 47, 41], [18, 21, 19, 22, 20, 12, 10], [35, 33, 36, 40, 48, 57, 50]];
/* orders by weekday and hour: a midday and an evening peak, busier at the weekend (made from a formula, the same in
   every build) */
const BY_HOUR = [0, 1, 2, 3, 4, 5, 6].map((d) => Array.from({ length: 24 }, (_, h) => Math.round((d >= 5 ? 1.4 : 1) * (2 + 14 * Math.exp(-(((h - 12.5) / 2.2) ** 2)) + 22 * Math.exp(-(((h - 20) / 2.4) ** 2)) + (h * 7 + d * 3) % 5))));
const CHANGE = [[4.2, 1.1, -0.8, -3.5, 2.0, 6.1], [-1.2, -4.8, -2.0, 0.4, 1.8, 3.0], [8.0, 5.5, 2.2, -0.5, null, 0.3], [-6.2, -3.0, -1.0, 0.0, 2.5, 4.4], [0.8, 0.2, -0.4, 1.6, -2.2, -5.0]];

function Heatmaps() {
  const t = useT(), d = useData(), locale = useLocale();
  const [view, setView] = useState<'days' | 'hours' | 'change' | 'products'>('days');
  const days = useMemo(() => { const f = new Intl.DateTimeFormat(locale, { weekday: 'short' }); return [5, 6, 7, 8, 9, 10, 11].map((n) => f.format(new Date(2026, 0, n, 12))); }, [locale]);
  const cats = d.CATEGORIES;
  const pc = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`;
  const top = [...d.PRODUCTS].filter((p) => !p.paused).sort((a, b) => b.sold - a.sold).slice(0, 6);
  return (
    <Section id="heatmap" refs={['Heatmap']} title={t({ en: 'Heatmap', ko: '히트맵 (Heatmap)' })} intro={<L
      en={<>The rows and columns represent two categories, such as product category and weekday. Each cell's colour represents its value. When columns use different units, set <Code>scaleBy="column"</Code> to give each its own colour scale. In narrow spaces the row names stay fixed as the plot scrolls sideways. Tab into the heatmap once, then use the arrow keys to move between cells.</>}
      ko={<>상품 분류와 요일처럼 두 범주를 행과 열에 놓고, 각 칸의 값을 색으로 나타냅니다. 열마다 단위가 다르면 <Code>scaleBy="column"</Code>으로 열별 색 스케일을 지정하세요. 폭이 좁아지면 행 이름은 고정되고 나머지 영역은 가로로 스크롤됩니다. Tab으로 히트맵에 포커스를 옮긴 뒤 방향키로 칸 사이를 이동할 수 있습니다.</>} />}>
      <Demo col data-demo="heatmap">
        <SegmentedControl size="sm" data-case="heatmap-view" aria-label={t({ en: 'Data', ko: '데이터' })} value={view} onChange={setView} options={[
          { value: 'days', label: t({ en: 'By weekday', ko: '요일별' }), dataAttributes: { 'data-case': 'days' } },
          { value: 'hours', label: t({ en: 'By hour', ko: '시간대별' }), dataAttributes: { 'data-case': 'hours' } },
          { value: 'change', label: t({ en: 'Weekly change', ko: '주간 변화' }), dataAttributes: { 'data-case': 'change' } },
          { value: 'products', label: t({ en: 'By product', ko: '상품별' }), dataAttributes: { 'data-case': 'products' } },
        ]} />
        {view === 'days' && <Heatmap aria-label={t({ en: 'Orders by category and weekday', ko: '분류·요일별 주문' })} locale={locale} y="category"
          data={cats.map((c, i) => ({ category: c.label, ...Object.fromEntries(BY_DAY[i].map((v, j) => [`d${j}`, v])) }))}
          columns={days.map((label, j) => ({ key: `d${j}`, label }))}
          caption={<bdi>{t({ en: 'Orders in the last four weeks, by weekday.', ko: '최근 4주 요일별 주문 수입니다.' })}</bdi>} />}
        {view === 'hours' && <Heatmap aria-label={t({ en: 'Orders by weekday and hour', ko: '요일·시간대별 주문' })} locale={locale} y="day" cellHeight={28}
          data={days.map((day, i) => ({ day, ...Object.fromEntries(BY_HOUR[i].map((v, h) => [`h${h}`, v])) }))}
          columns={BY_HOUR[0].map((_, h) => ({ key: `h${h}`, label: String(h) }))}
          caption={<bdi>{t({ en: 'Orders in the last four weeks, by the hour they were placed (0–23).', ko: '최근 4주 주문 시각(0–23시)별 주문 수입니다.' })}</bdi>} />}
        {view === 'change' && <Heatmap aria-label={t({ en: 'Revenue change by week', ko: '주별 매출 변화' })} locale={locale} y="category" scale="diverging" format={pc}
          data={cats.map((c, i) => ({ category: c.label, ...Object.fromEntries(CHANGE[i].map((v, j) => [`w${j}`, v])) }))}
          columns={[1, 2, 3, 4, 5, 6].map((n, j) => ({ key: `w${j}`, label: t({ en: `Week ${n}`, ko: `${n}주차` }) }))}
          caption={<bdi>{t({ en: 'Change against the week before; one week is missing for Kitchen.', ko: '전주 대비 변화율이며, 주방의 한 주는 값이 없습니다.' })}</bdi>} />}
        {view === 'products' && <Heatmap aria-label={t({ en: 'Products by measure', ko: '상품별 지표' })} locale={locale} y="name" scaleBy="column"
          data={top as unknown as Record<string, string | number>[]}
          columns={[
            { key: 'price', label: t({ en: 'Price', ko: '가격' }), format: (v) => d.wonShort(v) },
            { key: 'sold', label: t({ en: 'Units sold', ko: '판매량' }), format: (v) => d.num(v) },
            { key: 'rating', label: t({ en: 'Rating', ko: '평점' }), format: (v) => v.toFixed(1) },
            { key: 'reviews', label: t({ en: 'Reviews', ko: '리뷰 수' }), format: (v) => d.num(v) },
          ]} />}
      </Demo>
      <Usage example={ChartsHeatmap} code={chartsHeatmapSrc} />
    </Section>
  );
}

/* orders a day through 2026 to 26 December (fixed, for the same picture on every build): a weekly rhythm, a quiet summer,
   a busy autumn, a few days the shop's counter was down */
const DAILY = Array.from({ length: 360 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 0, 1 + i)), wd = d.getUTCDay();
  const season = 0.55 + 0.45 * Math.cos(((i - 330) / 365) * 2 * Math.PI) + (i > 300 ? 0.35 : 0);
  const noise = ((i * 7919) % 97) / 97;
  return { date: d.toISOString().slice(0, 10), value: [47, 133, 134, 228, 311].includes(i) ? null : Math.round((wd === 0 || wd === 6 ? 62 : 34) * season * (0.55 + 0.9 * noise)) };
});
const DAILY_CHANGE = DAILY.slice(7).map((d, i) => { const was = DAILY[i].value; return { date: d.date, value: d.value === null || was === null ? null : d.value - was }; });

function CalendarHeatmaps() {
  const t = useT(), locale = useLocale();
  const [view, setView] = useState<'year' | 'quarter' | 'change'>('year');
  return (
    <Section id="calendar-heatmap" refs={['CalendarHeatmap']} title={t({ en: 'Calendar heatmap', ko: '달력 히트맵 (CalendarHeatmap)' })} intro={<L
      en={<>One value per day over months, with a row for each weekday and a column for each week. Pass dates and values, and each day is placed automatically. A day without a value shows a dot. In narrow spaces the plot opens at the latest week and scrolls sideways. Tab into it once, then use ↑ and ↓ to move by day and ← and → by week.</>}
      ko={<>여러 달에 걸친 하루 단위 값을 요일은 행에, 주는 열에 배치해 보여 줍니다. 날짜와 값만 넘기면 각 날짜가 알맞은 자리에 자동으로 배치됩니다. 값이 없는 날에는 점이 표시됩니다. 폭이 좁으면 가장 최근 주부터 보이고 가로로 스크롤됩니다. Tab으로 포커스를 옮긴 뒤 ↑·↓로 하루씩, ←·→로 한 주씩 이동할 수 있습니다.</>} />}>
      <Demo col data-demo="calendar-heatmap">
        <SegmentedControl size="sm" data-case="calendar-view" aria-label={t({ en: 'Data', ko: '데이터' })} value={view} onChange={setView} options={[
          { value: 'year', label: t({ en: 'Year', ko: '1년' }), dataAttributes: { 'data-case': 'year' } },
          { value: 'quarter', label: t({ en: 'Quarter', ko: '분기' }), dataAttributes: { 'data-case': 'quarter' } },
          { value: 'change', label: t({ en: 'Change', ko: '변화' }), dataAttributes: { 'data-case': 'change' } },
        ]} />
        {view === 'year' && <CalendarHeatmap aria-label={t({ en: 'Orders per day', ko: '일별 주문' })} locale={locale} data={DAILY}
          caption={<bdi>{t({ en: 'Orders per day in 2026.', ko: '2026년 일별 주문 수입니다.' })}</bdi>} />}
        {view === 'quarter' && <CalendarHeatmap aria-label={t({ en: 'Orders per day, fourth quarter', ko: '4분기 일별 주문' })} locale={locale} data={DAILY} start="2026-10-01" end="2026-12-31" weekStartsOn={1}
          caption={<bdi>{t({ en: 'Weeks start on Monday; the last few days have no value yet.', ko: '한 주가 월요일부터 시작하며, 마지막 며칠은 아직 값이 없습니다.' })}</bdi>} />}
        {view === 'change' && <CalendarHeatmap aria-label={t({ en: 'Change in orders', ko: '주문 수 변화' })} locale={locale} data={DAILY_CHANGE} scale="diverging" format={(v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}`}
          caption={<bdi>{t({ en: 'Change against the same weekday a week before.', ko: '전주 같은 요일 대비 변화입니다.' })}</bdi>} />}
      </Demo>
      <Usage example={ChartsCalendarHeatmap} code={chartsCalendarHeatmapSrc} />
    </Section>
  );
}

/* three shapes of transition graph, in the shop's terms: a chain (an order's steps, with a step sent back and a refund
   path never taken), a hub (pages a visit moves between, a search paging through itself and a link that should not be
   there) and all to all (support teams passing a request on, with the help articles one of them searches) */
function transitionData(t: ReturnType<typeof useT>) {
  const n = (id: string, en: string, ko: string, extra?: Partial<TransitionNode>): TransitionNode => ({ id, label: t({ en, ko }), ...extra });
  const chain = {
    nodes: [n('placed', 'Order placed', '주문 접수'), n('paid', 'Payment confirmed', '결제 확인'), n('packed', 'Packed', '포장'), n('shipped', 'Shipped', '배송 중'), n('delivered', 'Delivered', '배송 완료')],
    edges: [
      { from: 'placed', to: 'paid', value: 240 }, { from: 'paid', to: 'packed', value: 236 }, { from: 'packed', to: 'shipped', value: 236 },
      { from: 'shipped', to: 'delivered', value: 230 }, { from: 'shipped', to: 'packed', value: 6 }, { from: 'delivered', to: 'paid', state: 'unused' },
    ] as TransitionEdge[],
  };
  const hub = {
    nodes: [n('home', 'Home', '홈'), n('search', 'Search', '검색'), n('product', 'Product page', '상품 페이지')],
    edges: [
      { from: 'search', to: 'search', value: 168 }, { from: 'home', to: 'search', value: 420 }, { from: 'search', to: 'home', value: 96 },
      { from: 'search', to: 'product', value: 310 }, { from: 'product', to: 'search', value: 142 }, { from: 'product', to: 'home', value: 3, state: 'unexpected' },
    ] as TransitionEdge[],
  };
  const teams: [string, string, string][] = [['support', 'Support', '고객 지원'], ['orders', 'Orders', '주문'], ['billing', 'Billing', '결제'], ['delivery', 'Delivery', '배송']];
  const vals: Record<string, number> = {
    'support>orders': 1240, 'support>billing': 310, 'support>delivery': 96, 'orders>support': 88, 'orders>billing': 412, 'orders>delivery': 12,
    'billing>support': 54, 'billing>orders': 37, 'billing>delivery': 205, 'delivery>support': 19, 'delivery>orders': 4, 'delivery>billing': 8,
  };
  const all = {
    nodes: [...teams.map(([id, en, ko]) => n(id, en, ko, { kind: 'team' })),
      n('help', 'Help articles', '도움말', { kind: 'auto', description: t({ en: 'Searched for the team', ko: '팀 대신 검색' }) })],
    edges: [
      ...teams.flatMap(([a]) => teams.filter(([b]) => b !== a).map(([b]) => ({ from: a, to: b, value: vals[`${a}>${b}`] }))),
      { from: 'orders', to: 'help', value: 57 }, { from: 'help', to: 'orders', value: 57 },
    ] as TransitionEdge[],
    kinds: [{ key: 'team', label: t({ en: 'Team', ko: '팀' }) }, { key: 'auto', label: t({ en: 'Automatic', ko: '자동' }) }],
  };
  return { chain, hub, all };
}

function Transitions() {
  const t = useT(), lang = useLang(), locale = useLocale();
  const d = useMemo(() => transitionData(t), [lang]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [shape, setShape] = useState<'chain' | 'hub' | 'all'>('all');
  const [selectable, setSelectable] = useState(true);
  const [chosen, setChosen] = useState<string | null>('orders');
  const g = d[shape];
  const name = { chain: t({ en: 'Order steps', ko: '주문 처리 단계' }), hub: t({ en: 'Moves between pages', ko: '페이지 간 이동' }), all: t({ en: 'Requests passed between teams', ko: '팀 간 요청 이관' }) }[shape];
  const note = {
    chain: t({ en: 'Last week’s orders. Six went back from shipping to packing; none went back from delivery to payment for a refund (dashed).', ko: '지난주 주문입니다. 6건은 배송 중에 포장으로 되돌아갔고, 배송 완료 뒤 환불로 결제 단계에 되돌아간 주문은 없었습니다(점선).' }),
    hub: t({ en: 'One day’s visits. Search paged through its own results 168 times; three visits went from a product page straight home, by a link that should not be there (red).', ko: '하루 방문입니다. 검색 결과 안에서 168번 페이지를 넘겼고, 3번은 있으면 안 되는 링크로 상품 페이지에서 바로 홈으로 갔습니다(빨간색).' }),
    all: t({ en: 'A month of support requests passed from one team to another.', ko: '한 달 동안 팀에서 팀으로 넘긴 상담 요청입니다.' }),
  }[shape];
  return (
    <Section id="transition-graph" refs={['TransitionGraph']} title={t({ en: 'Transition graph', ko: '전이 그래프 (TransitionGraph)' })} intro={<L
      en="A small directed graph for flows such as order processing or navigation between pages. Each edge shows how often one step led to another. The graph is designed for up to about ten nodes. It can distinguish expected transitions that never occurred from unexpected transitions that did."
      ko="주문 처리 단계나 페이지 이동처럼 한 단계에서 다음 단계로 넘어간 횟수를 엣지에 표시하는 작은 방향 그래프입니다. 노드가 열 개 안팎인 그래프에 적합합니다. 예상한 전이가 한 번도 일어나지 않은 경우와 예상하지 못한 전이가 일어난 경우를 구분해 표시할 수 있습니다." />}>
      <Demo col data-demo="transition-graph">
        <Stack direction="row" gap={4} style={{ flexWrap: 'wrap', alignItems: 'center' }}>
          <SegmentedControl size="sm" data-case="tg-shape" aria-label={t({ en: 'Graph', ko: '그래프' })} value={shape} onChange={setShape} options={[
            { value: 'chain', label: t({ en: 'Chain', ko: '체인' }), dataAttributes: { 'data-case': 'chain' } },
            { value: 'hub', label: t({ en: 'Hub', ko: '허브' }), dataAttributes: { 'data-case': 'hub' } },
            { value: 'all', label: t({ en: 'All to all', ko: '모두 연결' }), dataAttributes: { 'data-case': 'all' } },
          ]} />
          <Checkbox data-case="tg-selectable" checked={selectable} onChange={setSelectable} label={t({ en: 'Selectable nodes', ko: '노드 선택 가능' })} />
        </Stack>
        <TransitionGraph key={shape} aria-label={name} locale={locale} nodes={g.nodes} edges={g.edges} kinds={'kinds' in g ? g.kinds : undefined}
          selectable={selectable} selected={chosen} onSelectedChange={(id) => setChosen(id)} caption={<bdi>{note}</bdi>} />
      </Demo>
      <Usage example={ChartsTransition} code={chartsTransitionSrc} />
    </Section>
  );
}

/* one turn of a shopping assistant: the requests that left the machine, through a local proxy and a page container,
   to the services it called; two searches in flight at once, and a reply the proxy did not record */
function sequenceData(t: ReturnType<typeof useT>): { lifelines: SequenceLifeline[]; messages: SequenceMessage[] } {
  const lifelines: SequenceLifeline[] = [
    { id: 'agent', label: t({ en: 'Assistant', ko: '어시스턴트' }), group: 'local' },
    { id: 'proxy', label: t({ en: 'Local proxy', ko: '로컬 프록시' }), group: 'local' },
    { id: 'page', label: t({ en: 'Page container', ko: '페이지 컨테이너' }), group: 'local' },
    { id: 'model', label: t({ en: 'Model API', ko: '모델 API' }), group: 'model' },
    { id: 'search', label: t({ en: 'Product search', ko: '상품 검색' }), group: 'web' },
    { id: 'shop', label: 'shop.example', group: 'web' },
  ];
  const m = (id: string, from: string, to: string, label: string, exchange: string, more: Partial<SequenceMessage> = {}): SequenceMessage => ({ id, from, to, label, exchange, ...more });
  const messages: SequenceMessage[] = [
    m('m1', 'agent', 'model', t({ en: 'POST /v1/messages (plan the search)', ko: 'POST /v1/messages (검색 계획)' }), 'plan'),
    m('m2', 'model', 'agent', t({ en: '200 OK · 2 tool calls', ko: '200 OK · 도구 호출 2개' }), 'plan', { reply: true }),
    m('s1', 'agent', 'proxy', 'GET /search?q=running+shoes', 'search-1'),
    m('s2', 'agent', 'proxy', 'GET /search?q=trail+shoes', 'search-2'),
    m('s1p', 'proxy', 'search', 'GET /search?q=running+shoes', 'search-1'),
    m('s2p', 'proxy', 'search', 'GET /search?q=trail+shoes', 'search-2'),
    m('s2r', 'search', 'proxy', t({ en: '200 OK · 18 results', ko: '200 OK · 결과 18개' }), 'search-2', { reply: true }),
    m('s1r', 'search', 'proxy', t({ en: '200 OK · 40 results', ko: '200 OK · 결과 40개' }), 'search-1', { reply: true }),
    m('s2a', 'proxy', 'agent', t({ en: '200 OK · 18 results', ko: '200 OK · 결과 18개' }), 'search-2', { reply: true }),
    m('s1a', 'proxy', 'agent', t({ en: '200 OK · 40 results', ko: '200 OK · 결과 40개' }), 'search-1', { reply: true }),
    m('p1', 'agent', 'page', t({ en: 'open the product page', ko: '상품 페이지 열기' }), 'page'),
    m('p2', 'page', 'shop', 'GET /p/trail-runner-2', 'page'),
    m('p3', 'shop', 'page', '200 OK · text/html', 'page', { reply: true }),
    m('p4', 'page', 'agent', t({ en: 'page text, 3,200 words', ko: '페이지 텍스트, 3,200단어' }), 'page', { reply: true, state: 'unrecorded' }),
    m('m3', 'agent', 'model', t({ en: 'POST /v1/messages (compare the two)', ko: 'POST /v1/messages (두 상품 비교)' }), 'answer'),
    m('m4', 'model', 'agent', t({ en: '200 OK · answer', ko: '200 OK · 답변' }), 'answer', { reply: true }),
  ];
  return { lifelines, messages };
}

function Sequences() {
  const t = useT(), lang = useLang(), locale = useLocale();
  const d = useMemo(() => sequenceData(t), [lang]);   // eslint-disable-line react-hooks/exhaustive-deps
  const [selectable, setSelectable] = useState(true);
  const [chosen, setChosen] = useState<string | null>('search-2');
  return (
    <Section id="sequence-chart" refs={['SequenceChart']} title={t({ en: 'Sequence chart', ko: '시퀀스 차트 (SequenceChart)' })} intro={<L
      en={<>The chart shows who sent what to whom and in what order. Each message is an arrow between two lifelines. A request and its reply, or the messages involved in forwarding a request through a proxy, can form one exchange. With <Code>selectable</Code>, all messages in an exchange are selected together.</>}
      ko={<>누가 누구에게 무엇을 어떤 순서로 보냈는지 보여 줍니다. 메시지마다 두 라이프라인 사이에 화살표를 그립니다. 요청과 응답이나 프록시를 거쳐 전달되는 여러 메시지를 하나의 교환으로 묶을 수 있습니다. <Code>selectable</Code>을 켜면 같은 교환에 속한 메시지가 함께 선택됩니다.</>} />}>
      <Demo col data-demo="sequence-chart">
        <Checkbox data-case="seq-selectable" checked={selectable} onChange={setSelectable} label={t({ en: 'Selectable messages', ko: '메시지 선택 가능' })} />
        <SequenceChart aria-label={t({ en: 'Requests in one turn', ko: '한 턴의 요청' })} locale={locale} lifelines={d.lifelines} messages={d.messages}
          selectable={selectable} selected={chosen} onSelectedChange={(k) => setChosen(k)} maxHeight={420}
          caption={<bdi>{t({ en: 'One turn of a shopping assistant. The proxy did not record what the page container sent back (open arrowhead).', ko: '쇼핑 어시스턴트의 한 턴입니다. 페이지 컨테이너가 돌려준 내용은 프록시가 기록하지 못했습니다(속이 빈 화살촉).' })}</bdi>} />
      </Demo>
      <Usage example={ChartsSequence} code={chartsSequenceSrc} />
    </Section>
  );
}

function Ribbons() {
  const t = useT();
  return (
    <Section id="ribbon-chart" refs={['RibbonChart', 'RibbonHeader', 'RibbonRow']} title={t({ en: 'Ribbon chart', ko: '리본 차트 (RibbonChart)' })} intro={<L
      en={<>Steps are cards on lanes and columns, and a ribbon joins a part of one card to a part of a later one. Each card draws its own rows with <Code>RibbonRow</Code>, painted in the colour of their ribbon. A plain band shows what carried on; a hatched one, what was asked for and came back. Press a card to follow its ribbons, or a row to read it in full.</>}
      ko={<>단계마다 카드를 레인과 열에 놓고, 카드의 한 부분이 뒤 카드의 어느 부분으로 이어졌는지 리본으로 보여 줍니다. 카드 안의 행은 <Code>RibbonRow</Code>로 그리며, 이어진 리본과 같은 색으로 칠합니다. 민무늬 리본은 그대로 이어진 것이고, 빗금 리본은 요청해서 돌려받은 것입니다. 카드를 누르면 이어진 리본이 강조되고, 행을 누르면 전체 내용이 열립니다.</>} />}>
      <Demo col data-demo="ribbon-chart"><RibbonDemo runs={tripRuns(t)} label={t({ en: 'How a trip was planned', ko: '여행 일정을 만든 과정' })} initial="full" /></Demo>
      <Demo col data-demo="ribbon-lanes"><RibbonDemo runs={[releaseRun(t)]} label={t({ en: 'Release 214', ko: '배포 214' })} initial="summary" /></Demo>
      <Usage example={ChartsRibbon} code={chartsRibbonSrc} />
    </Section>
  );
}

function Donut() {
  const t = useT(), d = useData(), locale = useLocale();
  return (
    <Section id="donut" refs={['DonutChart']} title={t({ en: 'Donut', ko: '도넛' })} intro={<L
      en="Each part's share of the whole. Point at a slice, or move between slices with the arrow keys, and its share appears in the centre. Use it for around five slices; with more, a bar chart is easier to read."
      ko="전체에서 각 부분이 차지하는 비율입니다. 조각에 포인터를 올리거나 방향키로 조각 사이를 옮겨 다니면 가운데에 그 비율이 나타납니다. 조각이 다섯 개 안팎일 때 쓰고, 그보다 많으면 막대 차트가 더 읽기 쉽습니다." />}>
      <Demo data-demo="donut">
        <DonutChart aria-label={t({ en: 'Revenue by category', ko: '분류별 매출' })} locale={locale} centerLabel={t({ en: '30-day revenue', ko: '30일 매출' })} format={(v) => d.wonBrief(v)} data={d.CATEGORY_SHARE} />
      </Demo>
      <Usage title={t({ en: 'Usage: donut chart', ko: '사용법: 도넛 차트' })} example={ChartsDonut} code={chartsDonutSrc} />
    </Section>
  );
}

function Small() {
  const t = useT(), d = useData();
  const top = d.PRODUCTS.filter((p) => !p.paused).sort((a, b) => b.sold - a.sold).slice(0, 5);
  const best = top[0].sold;
  return (
    <Section id="small-marks" refs={['Sparkline', 'BarMeter', 'IntervalPlot']} title={t({ en: 'Small marks', ko: '작은 표시' })} intro={<L
      en="Small figures that sit beside numbers. They are decoration, so screen readers skip them and the number beside them carries the meaning. A sparkline shows a trend, a bar meter (BarMeter) compares sizes, and an interval plot (IntervalPlot) shows a mean and a range against a reference line."
      ko="숫자 옆에 붙는 작은 차트입니다. 장식이므로 스크린 리더에는 숨기고, 의미는 옆의 숫자로 전합니다. 스파크라인은 흐름, 막대 미터(BarMeter)는 크기 비교, 구간 플롯(IntervalPlot)은 평균과 범위를 기준선과 함께 보여 줍니다." />}>
      <div className="grid grid--2">
        <Demo col data-demo="small-spark">
          <Text variant="subhead" tone="secondary">{t({ en: 'Sparkline · bar meter', ko: '스파크라인 · 막대 미터' })}</Text>
          <ul className="mini-list">
            {top.map((p) => (
              <li key={p.id}>
                <span className="mini-list__name">{p.name}</span>
                <Sparkline values={p.trend} style={{ width: 88 }} tone={p.trend[11] >= p.trend[0] ? 'success' : 'danger'} />
                <BarMeter value={p.sold} max={best} width={56} />
                <span className="mini-list__num">{d.num(p.sold)}</span>
              </li>
            ))}
          </ul>
        </Demo>
        <Demo col data-demo="small-interval">
          <Text variant="subhead" tone="secondary">{t({ en: 'Delivery days by region — mean (dot), 90% range (bar), 2-day target (line)', ko: '지역별 배송일 — 평균(점)과 90% 범위(막대), 목표 2일(세로선)' })}</Text>
          <ul className="mini-list">
            {d.REGIONS.map((r) => (
              <li key={r.name}>
                <span className="mini-list__name">{r.name}</span>
                <IntervalPlot value={r.mean} low={r.low} high={r.high} min={0} max={5} reference={2} width={150} />
                {/* past the target is a warning, in the number's words and colour; the accent is for what is chosen (design language 8.6) */}
                <span className={r.mean > 2 ? 'mini-list__num sg-cell-warning' : 'mini-list__num'}>{t({ en: `${r.mean.toFixed(1)} d`, ko: `${r.mean.toFixed(1)}일` })}</span>
              </li>
            ))}
          </ul>
        </Demo>
      </div>
      <Stack gap={1} style={{ marginTop: 8 }}><Text variant="footnote" tone="tertiary">{t({ en: 'To put these inside a table, see “Inside cells” on the Tables page.', ko: '표 안에 넣는 방법은 ‘표’ 페이지의 ‘셀 안의 표시’ 섹션에 있습니다.' })}</Text></Stack>
    </Section>
  );
}
