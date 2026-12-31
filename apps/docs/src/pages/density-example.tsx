/* A density example (#891, R-496): a made-up stockroom screen at two densities. The app holds one value and passes it
   to every part that has a `density`; the `size` of the buttons and the empty state comes from the same value. What it
   leaves alone is part of the example: the filter bar and the pages are 32 px at both, and the field in the details
   keeps its form height. Every item and number is made up. */
import { useRef, useState, type CSSProperties } from 'react';
import {
  Button, Card, CardBody, CardHeader, Chip, Code, DataTable, EmptyState, FilterBar, KeyValueList, Link, List, ListItem, NumberField, Pagination, SearchField, SegmentedControl, Select, Tag, Text, VisuallyHidden, useToast,
  type Column,
} from '@satin-glass/react';
import { ShoppingCart } from 'lucide-react';
import { Page, PageSource, Section } from '../shared';
import { L, useLocale, useT, type Pair } from '../i18n';
import { useSite } from '../frame';

type Density = 'regular' | 'compact';
type Item = { id: string; name: Pair; area: string; kind: string; stock: number; reorderAt: number };

const AREAS: [string, Pair][] = [['a', { en: 'Shelf A', ko: 'A 선반' }], ['b', { en: 'Shelf B', ko: 'B 선반' }], ['cold', { en: 'Cold room', ko: '냉장실' }], ['yard', { en: 'Yard', ko: '야적장' }]];
const KINDS: [string, Pair][] = [['tool', { en: 'Tools', ko: '공구' }], ['part', { en: 'Parts', ko: '부품' }], ['supply', { en: 'Supplies', ko: '소모품' }]];
const NAMES: [Pair, string][] = [
  [{ en: 'Torque wrench', ko: '토크 렌치' }, 'tool'], [{ en: 'Hex bolts, M8', ko: '육각 볼트 M8' }, 'part'], [{ en: 'Nitrile gloves', ko: '니트릴 장갑' }, 'supply'],
  [{ en: 'Bearing, 6204', ko: '베어링 6204' }, 'part'], [{ en: 'Thread sealant', ko: '나사 밀봉제' }, 'supply'], [{ en: 'Feeler gauge', ko: '틈새 게이지' }, 'tool'],
  [{ en: 'Drive belt', ko: '구동 벨트' }, 'part'], [{ en: 'Cable ties', ko: '케이블 타이' }, 'supply'], [{ en: 'Pipe cutter', ko: '파이프 커터' }, 'tool'],
];
const ITEMS: Item[] = Array.from({ length: 36 }, (_, i) => {
  const [name, kind] = NAMES[i % NAMES.length] as [Pair, string];
  return { id: `SK-${1040 + i * 7}`, name, kind, area: (AREAS[Math.floor(i / NAMES.length)] as [string, Pair])[0], stock: (i * 37 + 11) % 160, reorderAt: 20 + (i % 4) * 10 };
});
const PAGE = 6;

export function DensityExample() {
  const t = useT(), locale = useLocale(), site = useSite(), toast = useToast();
  /* the one value. An app would keep it with the user's settings, or fix it for the screen */
  const [density, setDensity] = useState<Density>('regular');
  const size = density === 'compact' ? 'sm' : 'md';

  const [area, setArea] = useState('a'), [q, setQ] = useState(''), [kind, setKind] = useState('all'), [low, setLow] = useState(false);
  const [page, setPage] = useState(1), [shown, setShown] = useState('');
  const [levels, setLevels] = useState<Record<string, number>>({});
  const levelOf = (i: Item) => levels[i.id] ?? i.reorderAt;
  const nameOf = (list: [string, Pair][], id: string) => t((list.find(([k]) => k === id) as [string, Pair])[1]);

  const inArea = ITEMS.filter((i) => i.area === area);
  const lows = inArea.filter((i) => i.stock <= levelOf(i)).length;
  const found = inArea.filter((i) => (kind === 'all' || i.kind === kind) && (!low || i.stock <= levelOf(i)) && `${t(i.name)} ${i.id}`.toLowerCase().includes(q.trim().toLowerCase()));
  const pages = Math.max(1, Math.ceil(found.length / PAGE)), at = Math.min(page, pages), rows = found.slice((at - 1) * PAGE, at * PAGE);
  /* looked for in the whole area, not in the rows found: an item stays open while its own level is edited, even when the
     new level takes it out of the filtered rows, so the field keeps the focus */
  const item = (inArea.find((i) => i.id === shown) ?? inArea[0]) as Item;
  const clear = () => { setQ(''); setKind('all'); setLow(false); setPage(1); };
  const search = useRef<HTMLInputElement>(null);

  const columns: Column<Item>[] = [
    { key: 'id', header: t({ en: 'Code', ko: '코드' }), width: 96,
      render: (i) => <>{i.id}{i.id === item.id && <VisuallyHidden>{t({ en: ', details below', ko: ', 아래에 상세 정보' })}</VisuallyHidden>}</> },
    { key: 'name', header: t({ en: 'Item', ko: '품목' }), render: (i) => t(i.name) },
    { key: 'stock', header: t({ en: 'In stock', ko: '재고' }), align: 'end', width: 84, render: (i) => (i.stock <= levelOf(i) ? <Tag tone="warning">{i.stock}</Tag> : i.stock) },
    { key: 'kind', header: t({ en: 'Kind', ko: '종류' }), render: (i) => nameOf(KINDS, i.kind) },
  ];

  return (
    <Page title={t({ en: 'Density', ko: '밀도' })}
      intro={<L en={<>A made-up stockroom screen at two densities. The app holds one value and passes it to the parts that change; <Link href={site('reference', '#/guide/density')}>the Density guide</Link> lists what to set and the heights it gives.</>}
        ko={<>가상의 자재 관리 화면을 두 가지 밀도로 보여 줍니다. 앱은 값 하나만 정해 밀도가 바뀌는 컴포넌트에 넘깁니다. 무엇을 지정하고 높이가 얼마가 되는지는 <Link href={site('reference', '#/guide/density')}>밀도 가이드</Link>에 있습니다.</>} />}>
      <Section id="screen" refs={['DataTable', 'KeyValueList', 'List', 'FilterBar', 'NumberField']} title={t({ en: 'One screen, two densities', ko: '한 화면, 두 가지 밀도' })} intro={<L
        en={<>Switch the density: the rows and the order button change. The filters and the pagination stay at 32 px, and the field you fill in stays at 44 px.</>}
        ko={<>밀도를 바꾸면 행과 주문 버튼의 높이가 달라집니다. 필터와 페이지 버튼은 32px, 값을 입력하는 필드는 44px 그대로입니다.</>} />}>
        <div className="density" data-demo="density" data-density={density}>
          <div className="density__head">
            <SegmentedControl size="sm" data-case="density" aria-label={t({ en: 'Density', ko: '밀도' })} value={density} onChange={setDensity}
              options={[{ value: 'regular', label: t({ en: 'Regular', ko: '보통' }), dataAttributes: { 'data-case': 'regular' } }, { value: 'compact', label: t({ en: 'Compact', ko: '촘촘하게' }), dataAttributes: { 'data-case': 'compact' } }]} />
          </div>
          <div className="density__screen">
            <List density={density} className="density__areas" aria-label={t({ en: 'Areas', ko: '구역' })}>
              {AREAS.map(([id, name]) => (
                <ListItem key={id} title={t(name)} selected={id === area} onClick={() => { setArea(id); setPage(1); }} />
              ))}
            </List>
            <Card className="density__main">
              <CardBody className="density__table">
                <div className="density__tools">
                  <FilterBar className="density__filters" aria-label={t({ en: 'Item filters', ko: '품목 필터' })} count={(q.trim() ? 1 : 0) + (kind !== 'all' ? 1 : 0) + (low ? 1 : 0)} onClear={clear}>
                    <SearchField ref={search} aria-label={t({ en: 'Find an item', ko: '품목 찾기' })} placeholder={t({ en: 'Name or code', ko: '이름이나 코드' })} value={q} onChange={(e) => { setQ(e.currentTarget.value); setPage(1); }} style={{ width: 180 }} />
                    <Select variant="filter" label={t({ en: 'Kind', ko: '종류' })} value={kind} onChange={(k) => { setKind(k); setPage(1); }}
                      options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, ...KINDS.map(([value, label]) => ({ value, label: t(label) }))]} />
                    <Chip selected={low} onSelectedChange={(on) => { setLow(on); setPage(1); }}>{t({ en: 'Low stock', ko: '재고 부족' })}</Chip>
                  </FilterBar>
                  <Button size={size} data-case="order" startIcon={<ShoppingCart />} disabled={lows === 0}
                    onClick={() => toast({ title: t({ en: `${nameOf(AREAS, area)}: order list made for ${lows} ${lows === 1 ? 'item' : 'items'}`, ko: `${nameOf(AREAS, area)}: 품목 ${lows}개로 주문 목록을 만들었습니다` }), tone: 'success' })}>{t({ en: 'Order low stock', ko: '부족분 주문' })}</Button>
                </div>
                <DataTable<Item> aria-label={t({ en: 'Items', ko: '품목' })} density={density} rows={rows} rowKey="id" columns={columns}
                  onRowClick={(i) => setShown(i.id)} rowState={(i) => ({ highlighted: i.id === item.id })} rowCount={found.length} rowOffset={(at - 1) * PAGE}
                  empty={<EmptyState size={size} title={t({ en: 'No items match', ko: '조건에 맞는 품목이 없습니다' })} actions={<Button size={size} variant="neutral" onClick={() => { clear(); search.current?.focus(); }}>{t({ en: 'Clear filters', ko: '필터 초기화' })}</Button>} />} />
                <div className="density__pager">
                  <Text variant="footnote" tone="secondary" as="span">{t({ en: found.length === 1 ? '1 item' : `${found.length} items`, ko: `${found.length}개` })}</Text>
                  <Pagination page={at} pageCount={pages} onPageChange={setPage} aria-label={t({ en: 'Item pages', ko: '품목 페이지' })} />
                </div>
              </CardBody>
            </Card>
              <Card className="density__detail">
                <CardHeader title={t(item.name)} />
                <CardBody className="density__detail-body">
                  <KeyValueList plain density={density} style={{ '--sg-kv-inset': '0px' } as CSSProperties} aria-label={t({ en: 'Item details', ko: '품목 정보' })} items={[
                    { id: 'code', label: t({ en: 'Code', ko: '코드' }), value: item.id },
                    { id: 'area', label: t({ en: 'Area', ko: '구역' }), value: nameOf(AREAS, item.area) },
                    { id: 'kind', label: t({ en: 'Kind', ko: '종류' }), value: nameOf(KINDS, item.kind) },
                    { id: 'stock', label: t({ en: 'In stock', ko: '재고' }), value: item.stock },
                  ]} />
                  <NumberField key={item.id} data-case="reorder" label={t({ en: 'Reorder at', ko: '재주문 기준' })} min={0} max={999} locale={locale}
                    value={levelOf(item)} onChange={(v) => setLevels((l) => ({ ...l, [item.id]: v ?? 0 }))} />
                </CardBody>
              </Card>
          </div>
        </div>
      </Section>
      <Section id="code" title={t({ en: 'How the value is passed', ko: '값을 넘기는 방법' })}>
        <div className="guide">
          <p><L en={<><Code>density</Code> goes as it is to the List, the DataTable and the KeyValueList. The Button and the EmptyState take a <Code>size</Code>, which is <Code>sm</Code> when the density is compact and <Code>md</Code> otherwise.</>}
            ko={<>List, DataTable, KeyValueList에는 <Code>density</Code>를 그대로 넘깁니다. Button과 EmptyState는 <Code>size</Code>를 받으므로, 밀도가 compact이면 <Code>sm</Code>, 아니면 <Code>md</Code>를 넘깁니다.</>} /></p>
        </div>
      </Section>
      <PageSource file="pages/density-example.tsx" />
    </Page>
  );
}
