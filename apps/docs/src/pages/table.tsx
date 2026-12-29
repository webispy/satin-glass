/* Data table: one table component from a plain sortable list up to thousands of rows or server paging. */
import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Link, BarMeter, Button, Chip, Code, ColumnChooser, DataTable, FilterBar, EmptyState, Pagination, SearchField, SegmentedControl, Select, Stack, Switch, Tag, Text, tableToCSV, type Column, type SortState,
} from '@satin-glass/react';
import { CirclePause, Columns3, PackageSearch } from 'lucide-react';
import { Demo, Page, Section, Usage } from '../shared';
import { useNarrow } from '../frame';
import { L, useLocale, useT } from '../i18n';
import { useData, type Order, type Product } from '../data';
import TableBasic from '../examples/table-basic';
import tableBasicSrc from '../examples/table-basic?raw';
import TableColumns from '../examples/table-columns';
import tableColumnsSrc from '../examples/table-columns?raw';
import TableChildren from '../examples/table-children';
import tableChildrenSrc from '../examples/table-children?raw';
import TableGroups from '../examples/table-groups';
import tableGroupsSrc from '../examples/table-groups?raw';
import TableDetails from '../examples/table-details';
import tableDetailsSrc from '../examples/table-details?raw';
import TableWidths from '../examples/table-widths';
import tableWidthsSrc from '../examples/table-widths?raw';
import FilterBarExample from '../examples/filter-bar';
import filterBarSrc from '../examples/filter-bar?raw';

/* text the table writes itself, in the reader's language */
function useTableLabels() {
  const t = useT();
  return {
    selectAll: t({ en: 'Select all rows', ko: '모든 행 선택' }), sortedAsc: t({ en: 'Sorted ascending', ko: '오름차순 정렬' }),
    sortedDesc: t({ en: 'Sorted descending', ko: '내림차순 정렬' }), empty: t({ en: 'No data', ko: '데이터 없음' }),
  };
}

/* `?resizable=1`: every column of these demos can be resized, for the e2e suites (spec/table-widths.spec.mjs): frozen
   and grouped columns, checkboxes, 'auto' widths and thousands of rows */
const RESIZABLE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('resizable');
/* `&frozen=1` with it: the first column of the 'auto' table frozen as well */
/* `?details=1`: rows open in these demos too, for spec/table-details.spec.mjs: checkboxes, frozen and grouped columns, summary
   rows, 'auto' widths and thousands of rows; `?details=open`: of the 5,000, every seventh after the first screens is open from the start */
const DETAILS_OPEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('details') === 'open';
const DETAILS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('details');
/* ?blocks=1, for the suite: cells of several blocks, given as they are and by a component, beside a row's own button too; and with ?details=1 a table of
   the page's own in a detail */
const BLOCKS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('blocks');
const FROZEN = RESIZABLE && new URLSearchParams(location.search).has('frozen');
const maybe = <T,>(cols: Column<T>[]): Column<T>[] => (RESIZABLE ? cols.map((c) => ({ ...c, resizable: true })) : cols);

/* columns shared by the product demos */
function useProductColumns() {
  const t = useT(), d = useData();
  /* on a phone the first two columns leave part of the third in sight, or the table reads as a whole one of two */
  const phone = useNarrow('(max-width: 480px)');
  const name: Column<Product> = { key: 'name', header: t({ en: 'Product', ko: '상품' }), width: phone ? 136 : 200, sortable: true };
  const category: Column<Product> = { key: 'category', header: t({ en: 'Category', ko: '분류' }), width: phone ? t({ en: 80, ko: 72 }) : t({ en: 112, ko: 96 }), sortable: true, value: (p) => d.categoryLabel(p.category), textValue: (p) => d.categoryLabel(p.category), render: (p) => d.categoryLabel(p.category) };
  const price: Column<Product> = { key: 'price', header: t({ en: 'Price', ko: '가격' }), align: 'end', width: 104, sortable: true, textValue: (p) => p.price, render: (p) => d.won(p.price) };
  const stock: Column<Product> = { key: 'stock', header: t({ en: 'Stock', ko: '재고' }), align: 'end', width: 84, sortable: true, textValue: (p) => p.stock, render: (p) => d.num(p.stock) };
  const sold: Column<Product> = { key: 'sold', header: t({ en: 'Units sold', ko: '판매량' }), align: 'end', width: 92, sortable: true, firstSort: 'desc', textValue: (p) => p.sold, render: (p) => d.num(p.sold) };
  /* beside a column of checkboxes the name gives up a little more */
  return { name, pickedName: phone ? { ...name, width: 116 } : name, category, price, stock, sold };
}

export function TablePage() {
  const t = useT();
  return (
    <Page title={t({ en: 'Tables', ko: '표' })} intro={<L
      en="A table for comparing numbers and choosing rows. One component covers a short list, column groups and summary rows, thousands of rows, and a table sorted and paged on a server."
      ko="숫자를 비교하고 행을 선택하는 표입니다. 짧은 목록부터 열 그룹과 요약 행, 수천 행, 서버가 정렬과 페이지네이션을 맡는 표까지 한 컴포넌트로 만듭니다." />}>
      <Basic />
      <Selection />
      <Filters />
      <Groups />
      <Widths />
      <Details />
      <Children />
      <RowGroups />
      <Cells />
      <Meters />
      <Compare />
      <States />
      <Server />
      <Virtual />
    </Page>
  );
}

function Basic() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const [density, setDensity] = useState<'regular' | 'compact'>('regular');
  return (
    <Section id="sorting" refs={['DataTable', 'Column']} title={t({ en: 'Sorting', ko: '정렬' })} intro={<L
      en="Pressing a header sorts ascending, then descending, then not at all. A column read largest first can start descending (firstSort); empty values always sort last."
      ko="헤더를 누르면 오름차순 → 내림차순 → 정렬 해제 순서로 바뀝니다. 큰 값부터 보는 열은 내림차순부터 시작할 수 있고(firstSort), 빈 값은 늘 맨 뒤에 둡니다." />}>
      <Demo col data-demo="table-basic">
        <SegmentedControl size="sm" aria-label={t({ en: 'Row spacing', ko: '행 간격' })} value={density} onChange={setDensity} options={[{ value: 'regular', label: t({ en: 'Regular', ko: '보통' }) }, { value: 'compact', label: t({ en: 'Compact', ko: '촘촘하게' }) }]} style={{ alignSelf: 'flex-start' }} />
        <DataTable<Product> aria-label={t({ en: 'Products', ko: '상품 목록' })} rows={d.PRODUCTS.slice(0, 8)} rowKey={(p) => p.id} columns={[c.name, c.category, c.price, c.stock, c.sold]} density={density} labels={labels} />
      </Demo>
      <Usage example={TableBasic} code={tableBasicSrc} />
    </Section>
  );
}

function Selection() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const [sel, setSel] = useState<string[]>(['p2']);
  /* the sort is held here, so the CSV comes out in the order the table shows */
  const [sort, setSort] = useState<SortState>(null);
  /* the products taken off sale here: dimmed, with a tag after the name. The button puts them back once every chosen one is off */
  const [off, setOff] = useState<string[]>([]);
  const phone = useNarrow('(max-width: 480px)'), paused = t({ en: 'Paused', ko: '판매 중지' });
  const allOff = sel.length > 0 && sel.every((id) => off.includes(id));
  const name: Column<Product> = { ...c.pickedName, textValue: (p) => p.name, render: (p) => (!off.includes(p.id) ? p.name
    /* a phone's narrow column has no room for the tag: a mark before the name */
    : phone ? <><CirclePause role="img" aria-label={paused} size={14} style={{ verticalAlign: '-2px' }} /> {p.name}</> : <>{p.name} <Tag>{paused}</Tag></>) };
  const rows = d.PRODUCTS.slice(0, 8);
  return (
    <Section id="selecting-rows" refs={['tableToCSV', 'TableCSVOptions']} title={t({ en: 'Selecting rows', ko: '행 선택' })} intro={<L
      en={<>Shift-click selects a range, Space selects a row, and Ctrl/Cmd+A selects all rows. With <Code>copyable</Code>, Ctrl/Cmd+C copies rows as text to paste into a spreadsheet. <Code>tableToCSV</Code> writes the rows as CSV.</>}
      ko={<>Shift+클릭으로 범위를 선택하고, 키보드로는 Space로 행을, Ctrl/Cmd+A로 모든 행을 선택합니다. <Code>copyable</Code> 옵션을 켜면 Ctrl/Cmd+C로 행을 스프레드시트에 붙여 넣을 수 있는 텍스트로 복사합니다. <Code>tableToCSV</Code>는 행을 CSV로 변환합니다.</>} />}>
      <Demo col data-demo="table-select">
        <div className="table-bar" data-on={sel.length > 0 || undefined}>
          <Text variant="subhead" as="span">{sel.length ? t({ en: `${sel.length} selected`, ko: `${sel.length}개 선택됨` }) : t({ en: 'Select some products', ko: '상품을 선택해 보세요' })}</Text>
          <span className="table-bar__actions">
            <Button size="sm" variant="tinted" data-case="stop-selling" disabled={!sel.length} onClick={() => setOff((o) => (allOff ? o.filter((id) => !sel.includes(id)) : [...new Set([...o, ...sel])]))}>{allOff ? t({ en: 'Sell again', ko: '판매 재개' }) : t({ en: 'Stop selling', ko: '판매 중지' })}</Button>
            <Button size="sm" variant="plain" data-case="clear-selection" disabled={!sel.length} onClick={() => setSel([])}>{t({ en: 'Clear selection', ko: '선택 해제' })}</Button>
            <Button size="sm" variant="plain" data-case="export" onClick={() => {
              /* the file is the app's to make: here a download of the chosen rows, or of every row while none is chosen */
              const csv = tableToCSV(sel.length ? rows.filter((p) => sel.includes(p.id)) : rows, [c.name, c.category, c.price, c.stock], { sort, locale: d.locale, bom: true });
              const a = document.createElement('a');
              a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = 'products.csv'; a.click();
              setTimeout(() => URL.revokeObjectURL(a.href));
            }}>{sel.length ? t({ en: 'Export selected as CSV', ko: '선택한 행 CSV로 내보내기' }) : t({ en: 'Export all as CSV', ko: '전체 CSV로 내보내기' })}</Button>
          </span>
        </div>
        <DataTable<Product> aria-label={t({ en: 'Products to select from', ko: '선택할 수 있는 상품 목록' })} rows={rows} rowKey={(p) => p.id} rowState={(p) => (off.includes(p.id) ? { muted: true } : undefined)} {...(DETAILS && { renderDetail: (p: Product) => <ProductDetail p={p} /> })} columns={maybe([name, c.category, c.price, c.stock])}
          sort={sort} onSortChange={setSort} selectable copyable selected={sel} onSelectedChange={setSel} labels={{ ...labels, selectRow: (p) => t({ en: `Select ${p.name}`, ko: `${p.name} 선택` }) }} />
      </Demo>
    </Section>
  );
}

function Filters() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('all');
  const [inStock, setInStock] = useState(false);
  const [cheap, setCheap] = useState(false);
  const count = (q ? 1 : 0) + (cat !== 'all' ? 1 : 0) + (inStock ? 1 : 0) + (cheap ? 1 : 0);
  const query = q.toLocaleLowerCase(d.locale);
  const rows = d.PRODUCTS.filter((p) => (!q || p.name.toLocaleLowerCase(d.locale).includes(query)) && (cat === 'all' || p.category === cat) && (!inStock || p.stock > 0) && (!cheap || p.price < 30000));
  const clear = () => { setQ(''); setCat('all'); setInStock(false); setCheap(false); };
  return (
    <Section id="filter-bar" refs={['FilterBar']} title={t({ en: 'Filter bar (FilterBar)', ko: '필터 바 (FilterBar)' })} intro={<L
      en="Search, filters, the applied count and Clear sit in one row above a table or a list. The app owns the filter state, the count and the reset; after Clear, the bar moves focus to the first control."
      ko="표나 목록 위에 검색, 필터, 적용 개수, 초기화를 한 줄로 놓습니다. 필터 상태와 적용 개수, 초기화 동작은 앱이 맡고, 초기화를 누르면 바가 첫 컨트롤로 포커스를 옮깁니다." />}>
      <Demo col data-demo="filterbar">
        <FilterBar aria-label={t({ en: 'Product filters', ko: '상품 필터' })} count={count} onClear={clear}
          labels={{ clear: t({ en: 'Clear', ko: '초기화' }), applied: (n) => t({ en: n === 1 ? '1 filter' : `${n} filters`, ko: `필터 ${n}개` }) }}>
          <SearchField aria-label={t({ en: 'Find a product', ko: '상품 찾기' })} placeholder={t({ en: 'Product name', ko: '상품 이름' })} value={q} onChange={(e) => setQ(e.currentTarget.value)} onClear={() => setQ('')} style={{ width: 200 }} />
          <Select variant="filter" data-case="category" label={t({ en: 'Category', ko: '분류' })} value={cat} onChange={setCat} options={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, ...d.CATEGORIES.map((x) => ({ value: x.key, label: x.label, dataAttributes: { 'data-case': x.key } }))]} />
          <Chip data-case="in-stock" selected={inStock} onSelectedChange={setInStock}>{t({ en: 'In stock', ko: '재고 있음' })}</Chip>
          <Chip data-case="cheap" selected={cheap} onSelectedChange={setCheap}>{t({ en: 'Under ₩30,000', ko: '3만 원 미만' })}</Chip>
        </FilterBar>
        <DataTable<Product> aria-label={t({ en: 'Filtered products', ko: '필터링된 상품' })} rows={rows.slice(0, 6)} rowKey={(r) => r.id} columns={[c.name, c.category, c.price, c.stock]} density="compact" labels={labels}
          empty={<EmptyState size="sm" icon={<PackageSearch />} title={t({ en: 'No products match', ko: '조건에 맞는 상품이 없어요' })} actions={<Button size="sm" variant="neutral" onClick={clear}>{t({ en: 'Clear filters', ko: '필터 초기화' })}</Button>} />} />
        <Text variant="footnote" tone="secondary">{rows.length > 6 ? t({ en: `Showing 6 of ${d.num(rows.length)}.`, ko: `${d.num(rows.length)}개 중 6개만 보여 줘요.` }) : t({ en: `${d.num(rows.length)} products`, ko: `${d.num(rows.length)}개` })}</Text>
      </Demo>
      <Usage example={FilterBarExample} code={filterBarSrc} />
    </Section>
  );
}

function Groups() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const phone = useNarrow('(max-width: 600px)');
  const [hidden, setHidden] = useState<string[]>(['returnRate', 'reviews']);
  const [lines, setLines] = useState<'none' | 'groups' | 'all'>('groups');
  const rows = d.PRODUCTS.filter((p) => !p.paused);
  const total = (k: 'sold' | 'revenue' | 'stock') => rows.reduce((a, p) => a + p[k], 0);
  const avg = (k: 'price' | 'rating' | 'returnRate') => rows.reduce((a, p) => a + p[k], 0) / rows.length;
  const pinned = [
    { id: 'sum', name: t({ en: 'Total', ko: '합계' }), category: 'wear', price: NaN, stock: total('stock'), sold: total('sold'), revenue: total('revenue'), rating: NaN, reviews: 0, returnRate: NaN, daysLeft: null, trend: [], paused: false },
    { id: 'avg', name: t({ en: 'Average', ko: '평균' }), category: 'wear', price: Math.round(avg('price')), stock: Math.round(total('stock') / rows.length), sold: Math.round(total('sold') / rows.length), revenue: Math.round(total('revenue') / rows.length), rating: +avg('rating').toFixed(1), reviews: 0, returnRate: +avg('returnRate').toFixed(1), daysLeft: null, trend: [], paused: false },
  ] as Product[];
  const n = (v: number, f: (v: number) => string) => (Number.isNaN(v) ? '' : f(v));
  const g = { sales: t({ en: 'Sales', ko: '판매' }), stock: t({ en: 'Stock', ko: '재고' }), reviews: t({ en: 'Reviews', ko: '후기' }) };
  const last30 = t({ en: 'last 30 days', ko: '최근 30일' });
  const cols: Column<Product>[] = [
    /* on a phone the frozen column takes 128 px, not 200, and its names wrap rather than being cut: the columns that
       scroll keep more of the screen (#303) */
    { ...c.name, sticky: true, chooserDataAttributes: { 'data-case': 'product' }, ...(phone && { width: 128, wrap: true }), render: (p, { pinned }) => (pinned ? <b>{p.name}</b> : p.name) },
    { ...c.category, render: (p, { pinned }) => (pinned ? '' : d.categoryLabel(p.category)) },
    { ...c.price, render: (p) => n(p.price, d.won) },
    { key: 'sold', header: t({ en: 'Units', ko: '판매량' }), subheader: last30, group: g.sales, align: 'end', width: 100, sortable: true, firstSort: 'desc', render: (p) => d.num(p.sold) },
    { key: 'revenue', header: t({ en: 'Revenue', ko: '매출' }), subheader: last30, group: g.sales, align: 'end', width: 108, sortable: true, firstSort: 'desc', render: (p) => d.wonShort(p.revenue) },
    { key: 'returnRate', header: t({ en: 'Returns', ko: '반품률' }), subheader: '%', group: g.sales, align: 'end', width: 92, sortable: true, description: t({ en: 'The share of orders that came back as returns.', ko: '받은 주문 중 반품으로 돌아온 비율이에요.' }), render: (p) => n(p.returnRate, (v) => v.toFixed(1)) },
    { key: 'stock', header: t({ en: 'In stock', ko: '재고' }), subheader: t({ en: 'units', ko: '개' }), group: g.stock, align: 'end', width: 96, sortable: true, render: (p) => d.num(p.stock) },
    { key: 'daysLeft', header: t({ en: 'Runs out in', ko: '소진 예상' }), subheader: t({ en: 'days', ko: '일' }), group: g.stock, chooserDataAttributes: { 'data-case': 'runs-out' }, align: 'end', width: 116, sortable: true, description: t({ en: 'Days until the stock runs out, selling at the last 30 days\' pace.', ko: '최근 30일 속도로 팔릴 때 재고가 바닥나기까지 남은 날이에요.' }), render: (p) => (p.daysLeft === null ? '' : d.num(p.daysLeft)) },
    { key: 'rating', header: t({ en: 'Rating', ko: '평점' }), subheader: t({ en: 'out of 5', ko: '5점 만점' }), group: g.reviews, chooserDataAttributes: { 'data-case': 'rating' }, align: 'end', width: 92, sortable: true, firstSort: 'desc', render: (p) => n(p.rating, (v) => v.toFixed(1)) },
    { key: 'reviews', header: t({ en: 'Reviews', ko: '후기 수' }), group: g.reviews, align: 'end', width: 84, sortable: true, firstSort: 'desc', render: (p, { pinned }) => (pinned ? '' : d.num(p.reviews)) },
  ];
  return (
    <Section id="column-groups" refs={['ColumnChooser']} title={t({ en: 'Column groups · summary rows · frozen columns · choosing columns', ko: '열 그룹 · 요약 행 · 고정 열 · 열 선택' })} intro={<L
      en={<>Adjacent columns share a group header. Summary rows stay at the top when you sort, and the first column stays in place as you scroll sideways. Use <Code>ColumnChooser</Code> to choose which columns to show. Frozen columns cannot be hidden by default. The last visible column always stays visible.</>}
      ko={<>인접한 열을 그룹으로 묶었습니다. 정렬 순서를 바꿔도 요약 행은 맨 위에 있고, 가로로 스크롤해도 첫 열은 제자리에 있습니다. <Code>ColumnChooser</Code>에서 표시할 열을 고를 수 있습니다. 기본 설정에서는 고정 열을 숨길 수 없으며, 마지막으로 남은 열은 항상 표시됩니다.</>} />}>
      <Demo col data-demo="table-groups">
        <Stack direction="row" gap={2} align="center" wrap>
          <SegmentedControl size="sm" aria-label={t({ en: 'Column lines', ko: '세로줄' })} value={lines} onChange={setLines} options={[{ value: 'none', label: t({ en: 'No lines', ko: '세로줄 없음' }) }, { value: 'groups', label: t({ en: 'Between groups', ko: '그룹 사이' }) }, { value: 'all', label: t({ en: 'Every column', ko: '모든 열' }) }]} />
          {/* at the toolbar's end: its panel opens from the button's end edge, back over the table */}
          <span style={{ marginInlineStart: 'auto' }}><ColumnChooser columns={cols} hidden={hidden} onHiddenChange={setHidden} label={t({ en: 'Columns', ko: '열' })} icon={<Columns3 />} labels={{ panel: t({ en: 'Columns to show', ko: '표시할 열' }), showAll: t({ en: 'Show all', ko: '모두 보기' }) }} /></span>
        </Stack>
        <DataTable<Product> aria-label={t({ en: 'Product sales and stock', ko: '상품 판매와 재고' })} rows={rows} rowKey={(p) => p.id} {...(DETAILS && { renderDetail: (p: Product) => <ProductDetail p={p} /> })} columns={maybe(cols)} hiddenColumns={hidden} columnLines={lines} pinnedRows={pinned} maxHeight={420} labels={labels} />
      </Demo>
      <Usage example={TableColumns} code={tableColumnsSrc} />
    </Section>
  );
}

function Widths() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const cols: Column<Product>[] = [c.name, c.category, c.price, c.stock, c.sold].map((x) => ({ ...x, resizable: true }));
  return (
    <Section id="column-widths" title={t({ en: 'Column widths', ko: '열 너비 조절' })} intro={<L
      en={<>Set <Code>resizable</Code> on a column to let readers drag its edge in the header. Pressing the grip opens a panel for typing the width. To keep the widths, store what <Code>onColumnWidthsChange</Code> receives and pass it back as <Code>columnWidths</Code>.</>}
      ko={<>열에 <Code>resizable</Code>을 지정하면 헤더에서 열 경계를 끌어 너비를 바꿀 수 있습니다. 손잡이를 누르면 너비를 직접 입력하는 패널이 열립니다. 바꾼 너비를 유지하려면 <Code>onColumnWidthsChange</Code>로 받은 값을 저장해 두었다가 <Code>columnWidths</Code>로 넘기세요.</>} />}>
      <Demo col data-demo="table-widths">
        <DataTable<Product> aria-label={t({ en: 'Products with resizable columns', ko: '열 너비를 바꿀 수 있는 상품 목록' })} rows={d.PRODUCTS.slice(0, 6)} rowKey={(p) => p.id} columns={cols} labels={labels} />
      </Demo>
      <Usage example={TableWidths} code={tableWidthsSrc} />
    </Section>
  );
}

/* what a product's row opens to show */
function ProductDetail({ p }: { p: Product }) {
  const t = useT(), d = useData();
  return (
    <Stack gap={2}>
      <Text variant="callout" tone="secondary" style={{ maxWidth: '60ch' }}>{t({
        en: `${d.num(p.sold)} sold in the last 30 days, about twice as many on weekend days as on weekdays. Most returns were due to size.`,
        ko: `최근 30일 동안 ${d.num(p.sold)}개가 팔렸고, 주말에는 평일보다 두 배쯤 많았습니다. 반품은 대부분 크기가 맞지 않아서였습니다.`,
      })}</Text>
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '4px 16px', margin: 0 }}>
        {[
          [t({ en: 'In stock', ko: '재고' }), d.num(p.stock)], [t({ en: 'Returns', ko: '반품률' }), `${p.returnRate.toFixed(1)}%`], [t({ en: 'Reviews', ko: '후기 수' }), d.num(p.reviews)],
        ].map(([k, v]) => <Fragment key={k}><dt style={{ color: 'var(--sg-label-secondary)' }}>{k}</dt><dd style={{ margin: 0 }}>{v}</dd></Fragment>)}
      </dl>
      <span><Link href="#/table">{t({ en: 'See the sales record', ko: '판매 기록 보기' })}</Link></span>
    </Stack>
  );
}
function Details() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  return (
    <Section id="row-details" title={t({ en: 'Rows that open', ko: '행 펼치기' })} intro={<L
      en={<>Pass <Code>renderDetail</Code> to let readers open a row and see more under it. Several rows can be open at once. The content stays in view as the columns scroll, and copying and CSV leave it out. From the keyboard, F2 or Enter moves into its links and buttons, and Escape or F2 comes back out.</>}
      ko={<><Code>renderDetail</Code>을 지정하면 행을 펼쳐 그 아래에서 상세 정보를 볼 수 있습니다. 여러 행을 함께 펼칠 수 있습니다. 열을 가로로 스크롤해도 펼친 내용은 그대로 보이며, 복사와 CSV에는 들어가지 않습니다. 키보드로는 F2나 Enter를 눌러 안의 링크와 버튼으로 이동하고, Escape나 F2로 나옵니다.</>} />}>
      <Demo col data-demo="table-details">
        <DataTable<Product> aria-label={t({ en: 'Products with details', ko: '상세 정보가 있는 상품 목록' })} rows={d.PRODUCTS.slice(0, 8)} rowKey={(p) => p.id} columns={[c.name, c.category, c.price, c.stock, c.sold]} labels={labels}
          renderDetail={(p) => <ProductDetail p={p} />} />
      </Demo>
      <Usage example={TableDetails} code={tableDetailsSrc} />
    </Section>
  );
}

/* an agent's runs and their steps */
type AgentRun = { id: string; name: string; status: 'done' | 'failed' | 'running'; seconds: number; tokens: number; steps?: AgentRun[] };
const stepsOf = (r: AgentRun) => r.steps;
function useRuns(): AgentRun[] {
  const t = useT();
  return useMemo(() => [
    { id: 'r1', name: t({ en: 'Refund policy answer', ko: '환불 정책 답변' }), status: 'done', seconds: 48.2, tokens: 18240, steps: [
      { id: 'r1a', name: t({ en: 'Read the question', ko: '질문 분석' }), status: 'done', seconds: 2.1, tokens: 940 },
      { id: 'r1b', name: t({ en: 'Search the documents', ko: '문서 검색' }), status: 'done', seconds: 31.4, tokens: 12100, steps: [
        { id: 'r1b1', name: t({ en: 'Terms of service', ko: '이용 약관' }), status: 'done', seconds: 12.8, tokens: 5400 },
        { id: 'r1b2', name: t({ en: 'Help centre', ko: '고객센터 도움말' }), status: 'done', seconds: 18.6, tokens: 6700 },
      ] },
      { id: 'r1c', name: t({ en: 'Write the answer', ko: '답변 작성' }), status: 'done', seconds: 14.7, tokens: 5200 },
    ] },
    { id: 'r2', name: t({ en: 'Weekly sales summary', ko: '주간 매출 요약' }), status: 'failed', seconds: 21.6, tokens: 9310, steps: [
      { id: 'r2a', name: t({ en: 'Query the orders', ko: '주문 조회' }), status: 'done', seconds: 6.3, tokens: 1210 },
      { id: 'r2b', name: t({ en: 'Draw the chart', ko: '차트 그리기' }), status: 'failed', seconds: 15.3, tokens: 8100 },
    ] },
    { id: 'r3', name: t({ en: 'Title suggestion', ko: '제목 제안' }), status: 'done', seconds: 3.4, tokens: 620 },
    { id: 'r4', name: t({ en: 'Release notes draft', ko: '릴리스 노트 초안' }), status: 'running', seconds: 12.9, tokens: 4480, steps: [
      { id: 'r4a', name: t({ en: 'Collect the changes', ko: '변경 사항 모으기' }), status: 'done', seconds: 8.8, tokens: 2900 },
      { id: 'r4b', name: t({ en: 'Group by component', ko: '컴포넌트별로 묶기' }), status: 'running', seconds: 4.1, tokens: 1580 },
    ] },
  ], [t]);
}
/* `?tree=1`: a long table of rows under rows, opened by an app as well, and one ten levels deep, for spec/table-children.spec.mjs */
const TREE = typeof location !== 'undefined' && new URLSearchParams(location.search).get('tree') === '1';
type Node = { id: string; name: string; n: number; under?: Node[] };
const NODES: Node[] = Array.from({ length: 300 }, (_, i) => ({ id: `n${i}`, name: `Row ${i}`, n: (i * 37) % 101, under: i % 3 ? undefined : Array.from({ length: i % 2 ? 4 : i === 6 ? 25 : 60 }, (_, j) => ({ id: `n${i}.${j}`, name: `Row ${i}.${j}`, n: (j * 13) % 29, under: j % 4 ? undefined : [{ id: `n${i}.${j}.a`, name: `Row ${i}.${j}.a`, n: 1 }] })) }));
const DEEP: Node[] = [Array.from({ length: 10 }, (_, i) => 9 - i).reduce<Node | undefined>((under, i) => ({ id: `d${i}`, name: `L${i}`, n: i, under: under && [under] }), undefined)!];
function TreeCase() {
  const [open, setOpen] = useState<string[]>([]), [sort, setSort] = useState<SortState>(null);
  return (
    <Demo col data-demo="table-tree">
      <Stack direction="row" gap={2}><Button data-case="flip-0" onClick={() => setOpen((o) => (o.includes('n0') ? o.filter((x) => x !== 'n0') : [...o, 'n0']))}>0</Button><Button data-case="all" onClick={() => setOpen(NODES.map((x) => x.id))}>all</Button><Button data-case="none" onClick={() => setOpen([])}>none</Button></Stack>
      <DataTable<Node> aria-label="Tree" rows={NODES} rowKey={(r) => r.id} columns={[{ key: 'name', header: 'Name', width: 260, sortable: true, sticky: true }, { key: 'n', header: 'Count', align: 'end', width: 160, sortable: true }]} maxHeight={400} selectable copyable
        sort={sort} onSortChange={setSort} childRows={(r) => r.under} openRows={open} onOpenRowsChange={setOpen} />
      <DataTable<Node> aria-label="Deep" rows={DEEP} rowKey={(r) => r.id} columns={[{ key: 'name', header: 'Name', wrap: true, render: (r) => <>{r.name} <Link href="#/table">go</Link></> }, { key: 'n', header: 'Count', align: 'end' }]} selectable
        childRows={(r) => r.under} defaultOpenRows={Array.from({ length: 9 }, (_, i) => `d${i}`)} />
    </Demo>
  );
}
function Children() {
  const t = useT(), d = useData(), labels = useTableLabels(), runs = useRuns();
  const words = { done: t({ en: 'Done', ko: '완료' }), failed: t({ en: 'Failed', ko: '실패' }), running: t({ en: 'Running', ko: '실행 중' }) };
  const cols: Column<AgentRun>[] = [
    { key: 'name', header: t({ en: 'Run', ko: '실행' }), width: 200, grow: 1, sticky: true, sortable: true },
    { key: 'status', header: t({ en: 'Status', ko: '상태' }), width: 110, render: (r) => <Tag tone={r.status === 'failed' ? 'danger' : r.status === 'done' ? 'success' : undefined}>{words[r.status]}</Tag> },
    { key: 'seconds', header: t({ en: 'Time', ko: '걸린 시간' }), width: 170, sortable: true, firstSort: 'desc', meter: { format: (r) => t({ en: `${r.seconds.toFixed(1)} s`, ko: `${r.seconds.toFixed(1)}초` }) } },
    { key: 'tokens', header: t({ en: 'Tokens', ko: '토큰' }), width: 110, align: 'end', sortable: true, firstSort: 'desc', textValue: (r) => r.tokens, render: (r) => d.num(r.tokens) },
  ];
  return (
    <Section id="child-rows" title={t({ en: 'Rows under rows', ko: '하위 행' })} intro={<L
      en={<>Pass <Code>childRows</Code> to show rows under a row, in the same columns and to any depth. Sorting orders the rows under each row among themselves, and choosing a row does not choose those under it.</>}
      ko={<><Code>childRows</Code>를 지정하면 행 아래에 하위 행을 같은 열로 보여 줍니다. 단계 수에는 제한이 없습니다. 정렬은 같은 행 아래의 하위 행끼리 하고, 행을 선택해도 하위 행은 함께 선택되지 않습니다.</>} />}>
      <Demo col data-demo="table-children">
        <DataTable<AgentRun> aria-label={t({ en: 'Agent runs', ko: '에이전트 실행 기록' })} rows={runs} rowKey={(r) => r.id} columns={cols} labels={labels} selectable
          childRows={stepsOf} defaultOpenRows={['r1']} />
      </Demo>
      {TREE && <TreeCase />}
      <Usage example={TableChildren} code={tableChildrenSrc} />
    </Section>
  );
}

/* `?groups=1`: a long table in groups, folded by an app as well, and one with rows under its rows, for spec/table-groups.spec.mjs */
const GROUPS = typeof location !== 'undefined' && new URLSearchParams(location.search).get('groups') === '1';
const groupOf = (r: Node) => (+r.id.slice(1) % 7 === 6 ? undefined : `G${+r.id.slice(1) % 5}`);
const underNode = (r: Node) => r.under;
/* 98 lines, 78 with the first group folded: to either side of the number from which only the rows in sight are drawn. The second group has one row */
const FEW = NODES.slice(0, 95), fewOf = (r: Node) => (+r.id.slice(1) < 20 ? 'G0' : r.id === 'n20' ? 'G2' : 'G1');
function GroupsCase() {
  const [folded, setFolded] = useState<string[]>([]);
  const cols: Column<Node>[] = [{ key: 'name', header: 'Name', width: 260, sortable: true, sticky: true }, { key: 'n', header: 'Count', align: 'end', width: 160, sortable: true }];
  return (
    <Demo col data-demo="table-row-groups-long">
      <Stack direction="row" gap={2}>{['G0', 'G1', 'G2', 'G3', 'G4'].map((g) => <Button key={g} data-case={`only-${g}`} onClick={() => setFolded([g])}>{g}</Button>)}<Button data-case="fold-0" onClick={() => setFolded((o) => (o.includes('G0') ? o.filter((x) => x !== 'G0') : [...o, 'G0']))}>G0</Button><Button data-case="all" onClick={() => setFolded(['G0', 'G1', 'G2', 'G3', 'G4'])}>all</Button><Button data-case="none" onClick={() => setFolded([])}>none</Button></Stack>
      <DataTable<Node> aria-label="Groups" rows={NODES} rowKey={(r) => r.id} columns={cols} maxHeight={400} selectable copyable groupBy={groupOf} collapsedGroups={folded} onCollapsedGroupsChange={setFolded} />
      <DataTable<Node> aria-label="Few in groups" rows={FEW} rowKey={(r) => r.id} columns={cols} maxHeight={300} pinnedRows={[{ id: 'sum', name: 'All', n: 0 }]} groupBy={fewOf} collapsedGroups={folded} onCollapsedGroupsChange={setFolded} />
      <DataTable<Node> aria-label="Long names" rows={NODES.slice(0, 12)} rowKey={(r) => r.id} columns={cols} groupBy={groupOf} groupLabel={(k) => <>{`A long name for the group ${k}, longer than a phone is wide, `}<Link href="#/table">{`more of ${k}`}</Link></>} />
      <DataTable<Node> aria-label="Wrapped in groups" rows={FEW} rowKey={(r) => r.id} columns={[{ ...cols[0], sticky: false, wrap: true, render: (r) => `${r.name} ${'and more words '.repeat(r.n % 9)}` }, cols[1]]} maxHeight={300} groupBy={fewOf} collapsedGroups={folded} onCollapsedGroupsChange={setFolded} />
      <DataTable<Node> aria-label="Groups of trees" selectable rows={NODES.slice(0, 12)} rowKey={(r) => r.id} columns={cols} groupBy={groupOf} childRows={underNode} />
    </Demo>
  );
}
const categoryOf = (p: Product) => p.category;
function RowGroups() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  return (
    <Section id="row-groups" title={t({ en: 'Rows in groups', ko: '행 그룹' })} intro={<L
      en={<>Pass <Code>groupBy</Code> to bring rows together under headings that fold them away. The groups stay in the order they first appear in the rows; sorting orders the rows within each group.</>}
      ko={<><Code>groupBy</Code>를 지정하면 행을 그룹으로 모아 접을 수 있는 제목 아래에 보여 줍니다. 그룹은 데이터에 처음 나온 순서를 따르고, 정렬은 그룹 안에서만 합니다.</>} />}>
      <Demo col data-demo="table-row-groups">
        <DataTable<Product> aria-label={t({ en: 'Products by category', ko: '분류별 상품 목록' })} rows={d.PRODUCTS.slice(0, 12)} rowKey={(p) => p.id} columns={[c.name, c.price, c.stock, c.sold]} labels={labels} selectable
          groupBy={categoryOf} groupLabel={(k) => d.categoryLabel(k as Product['category'])} />
      </Demo>
      {GROUPS && <GroupsCase />}
      <Usage example={TableGroups} code={tableGroupsSrc} />
    </Section>
  );
}

function Cells() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const rows = d.PRODUCTS.slice(0, 14);   /* includes one paused product: its "days left" is empty */
  const best = Math.max(...d.PRODUCTS.map((p) => p.sold));
  const cols: Column<Product>[] = [
    c.name,
    { key: 'sold', header: t({ en: 'Units sold', ko: '판매량' }), align: 'end', width: 150, sortable: true, firstSort: 'desc',
      render: (p) => <span className="sg-cell-meter"><BarMeter value={p.sold} max={best} width={56} /><span className={p.sold === best ? 'sg-cell-strong' : undefined}>{d.num(p.sold)}</span></span> },
    { key: 'daysLeft', header: t({ en: 'Runs out in', ko: '소진 예상' }), align: 'end', width: 110, sortable: true,
      render: (p) => (p.daysLeft === null ? null : <span className={p.daysLeft <= 7 ? 'sg-cell-danger' : p.daysLeft <= 14 ? 'sg-cell-warning' : undefined}>{t({ en: `${p.daysLeft} d`, ko: `${p.daysLeft}일` })}</span>) },
    { key: 'status', header: t({ en: 'Status', ko: '상태' }), width: 110, render: (p) => (p.paused ? <Tag>{t({ en: 'Paused', ko: '판매 중지' })}</Tag> : p.daysLeft !== null && p.daysLeft <= 7 ? <Tag tone="danger">{t({ en: 'Low stock', ko: '재고 부족' })}</Tag> : <Tag tone="success">{t({ en: 'On sale', ko: '판매 중' })}</Tag>) },
  ];
  return (
    <Section id="inside-cells" title={t({ en: 'Inside cells', ko: '셀 안의 표시' })} intro={<L
      en="A short bar beside a number compares sizes, and cell classes mark the best value (sg-cell-strong), values to look at (sg-cell-warning, sg-cell-danger) and values that matter less (sg-cell-muted). Weight or a tag's words change with the colour, so the meaning does not rest on colour alone."
      ko="숫자 옆 짧은 막대로 크기를 비교하고, 셀 클래스로 가장 좋은 값(sg-cell-strong), 살펴볼 값(sg-cell-warning·sg-cell-danger), 덜 중요한 값(sg-cell-muted)을 표시합니다. 색만으로 의미를 전하지 않도록 굵기나 태그 글자가 함께 바뀝니다." />}>
      <Demo col data-demo="table-cells">
        <DataTable<Product> aria-label={t({ en: 'Units sold and stock status', ko: '판매량과 재고 상태' })} rows={rows} rowKey={(p) => p.id} columns={cols} rowState={(p) => (p.paused ? { muted: true } : undefined)} defaultSort={{ key: 'sold', dir: 'desc' }} labels={labels} />
        <Text variant="footnote" tone="secondary"><L
          en={<><span className="sg-cell-strong">Bold</span> sells most · <span className="sg-cell-warning">Orange</span> runs out within 2 weeks · <span className="sg-cell-danger">Red</span> runs out within a week</>}
          ko={<><span className="sg-cell-strong">굵은 값</span> 가장 많이 팔림 · <span className="sg-cell-warning">주황</span> 2주 안에 소진 · <span className="sg-cell-danger">빨강</span> 1주 안에 소진</>} /></Text>
      </Demo>
    </Section>
  );
}

function States() {
  const t = useT(), d = useData(), labels = useTableLabels(), c = useProductColumns();
  const [loading, setLoading] = useState(false);
  const [emptyOn, setEmptyOn] = useState(false);
  useEffect(() => { if (!loading) return; const id = setTimeout(() => setLoading(false), 1600); return () => clearTimeout(id); }, [loading]);
  const rows = emptyOn ? [] : d.PRODUCTS.slice(0, 5);
  return (
    <Section id="loading-and-empty" title={t({ en: 'Loading · empty', ko: '불러오는 중 · 빈 상태' })} intro={<L
      en="The first load shows row-shaped placeholders (skeletons); a reload dims the rows already there under a progress line. With no rows, the table says what is empty and what can be done."
      ko="처음 불러올 때는 행 모양의 스켈레톤을, 다시 불러올 때는 흐려진 행 위에 진행 표시줄을 보여 줍니다. 행이 없으면 무엇이 비었고 무엇을 할 수 있는지 알려 줍니다." />}>
      <Demo col data-demo="table-states">
        <Stack direction="row" gap={3} wrap align="center">
          <Button size="sm" variant="neutral" data-case="reload" onClick={() => setLoading(true)} disabled={loading}>{t({ en: 'Reload', ko: '다시 불러오기' })}</Button>
          <Switch aria-label={t({ en: 'Show no results', ko: '빈 결과 보기' })} checked={emptyOn} onChange={setEmptyOn} /><Text variant="subhead" as="span">{t({ en: 'No results', ko: '결과 없음' })}</Text>
        </Stack>
        <DataTable<Product> aria-label={t({ en: 'Products loading', ko: '불러오는 상품 목록' })} rows={rows} rowKey={(p) => p.id} columns={[c.name, c.category, c.price, c.stock]} loading={loading} labels={labels}
          empty={<EmptyState size="sm" icon={<PackageSearch />} title={t({ en: 'No products match', ko: '조건에 맞는 상품이 없어요' })} description={t({ en: 'Use fewer filters or try another name.', ko: '필터를 줄이거나 다른 이름으로 찾아보세요.' })} actions={<Button size="sm" variant="neutral" onClick={() => setEmptyOn(false)}>{t({ en: 'Clear filters', ko: '필터 초기화' })}</Button>} />} />
      </Demo>
    </Section>
  );
}

function useOrderColumns(): Column<Order>[] {
  const t = useT(), d = useData();
  return useMemo(() => [
    { key: 'id', header: t({ en: 'Order', ko: '주문 번호' }), width: 104, sortable: true },
    { key: 'time', header: t({ en: 'Time', ko: '주문 시각' }), width: 112, sortable: true, firstSort: 'desc', value: (o) => o.at },
    { key: 'customer', header: t({ en: 'Customer', ko: '주문자' }), width: 112, sortable: true },
    { key: 'product', header: t({ en: 'Product', ko: '상품' }), width: 180, sortable: true, render: (o) => (o.qty > 1 ? `${o.product} ×${o.qty}` : o.product) },
    { key: 'amount', header: t({ en: 'Amount', ko: '금액' }), align: 'end', width: 108, sortable: true, firstSort: 'desc', render: (o) => d.won(o.amount) },
    { key: 'channel', header: t({ en: 'Channel', ko: '채널' }), width: 96, sortable: true },
    { key: 'status', header: t({ en: 'Status', ko: '상태' }), width: 104, sortable: true, value: (o) => d.STATUS[o.status].label, render: (o) => <Tag tone={d.STATUS[o.status].tone}>{d.STATUS[o.status].label}</Tag> },
  ] as Column<Order>[], [d]);
}

const PAGE = 20;
/* (#128) a small table in a panel of any width: two requests side by side, their long values wrapping, the two value
   columns sharing the room the field column leaves, the changed rows highlighted and said in words */
type Diff = { field: string; a: string; b: string; changed?: boolean };
/* a translation job's steps, totalled: model calls, tokens, seconds and cost per step */
type Step = { id: string; en: string; ko: string; calls: number; tokens: number; seconds: number; cost: number };
const STEPS: Step[] = [
  { id: 'detect', en: 'Detect language', ko: '언어 감지', calls: 1, tokens: 412, seconds: 0.4, cost: 0.0008 },
  { id: 'terms', en: 'Check glossary', ko: '용어집 확인', calls: 3, tokens: 2_960, seconds: 1.9, cost: 0.006 },
  { id: 'translate', en: 'Translate', ko: '번역', calls: 12, tokens: 48_310, seconds: 27.6, cost: 0.214 },
  { id: 'proofread', en: 'Proofread', ko: '교정', calls: 4, tokens: 9_874, seconds: 6.2, cost: 0.041 },
];
function Compare() {
  const t = useT();
  const changed = t({ en: 'changed', ko: '변경됨' });
  const rows: Diff[] = [
    { field: 'model', a: 'gpt-large-2026-11', b: 'gpt-large-2026-11' },
    { field: 'temperature', a: '0.2', b: '0.7', changed: true },
    { field: 'request_id', a: 'req_01J1ZyBcbxPAhzmsYdHZufwT8k2', b: 'req_01J1ZyBe7d6phJ36q179d2Vv4m9', changed: true },
    { field: 'tools', a: '["search", "calculator"]', b: '["search", "calculator", "weather_lookup", "unit_converter"]', changed: true },
    { field: 'max_tokens', a: '1024', b: '1024' },
  ];
  const cols: Column<Diff>[] = [
    { key: 'field', header: t({ en: 'Field', ko: '필드' }), width: 104, hideable: false, wrap: true,
      render: (r) => <>{r.field}{r.changed && <Text variant="footnote" tone="secondary" as="span" style={{ whiteSpace: 'nowrap' }}> · {changed}</Text>}</> },
    { key: 'a', header: t({ en: 'Request A', ko: '요청 A' }), width: 96, grow: 1, wrap: true },
    { key: 'b', header: t({ en: 'Request B', ko: '요청 B' }), width: 96, grow: 1, wrap: true },
  ];
  return (
    <Section id="fitting-a-panel" refs={['Column']} title={t({ en: 'Fitting a panel', ko: '패널에 맞추기' })} intro={<L
      en={<>The table adjusts to the panel's width. The value columns with <Code>grow</Code> share the remaining space, and <Code>wrap</Code> lets long values continue onto another line. Use <Code>highlighted</Code> in <Code>rowState</Code> to mark rows that differ. Screen readers do not announce the highlight, so identify those rows in words too.</>}
      ko={<>패널 너비에 맞춰 크기가 바뀌는 표입니다. <Code>grow</Code>를 지정한 값 열이 남는 너비를 나눠 갖고, <Code>wrap</Code>을 켜면 긴 값이 잘리지 않고 여러 줄에 걸쳐 표시됩니다. <Code>rowState</Code>의 <Code>highlighted</Code>로 달라진 행을 강조할 수 있습니다. 스크린 리더는 이 표시를 읽지 않으므로 어떤 행이 달라졌는지 글로도 알려 주세요.</>} />}>
      <Demo col data-demo="table-compare">
        <DataTable<Diff> aria-label={t({ en: 'Request A and B compared', ko: '요청 A와 B 비교' })} rows={rows} rowKey={(r) => r.field} columns={cols}
          rowState={(r) => (r.changed ? { highlighted: true } : undefined)} />
      </Demo>
      <StepTotals />
    </Section>
  );
}

/* (#563) a meter column: one row per configuration, its time as a bar, the number and how it compares with the
   baseline; an unfinished run shows a status where its time will be. The time column switches between width 'auto'
   (both texts in full) and a fixed 150 px (the secondary text truncated first, a long number truncated too) */
type Run = { id: string; en: string; ko: string; seconds: number | null; tokens: number | null };
const RUNS: Run[] = [
  { id: 'base', en: 'Baseline', ko: '기준 설정', seconds: 524.1, tokens: 52400 },
  { id: 'cache', en: 'Cache on', ko: '캐시 사용', seconds: 389.2, tokens: 41200 },
  { id: 'prefetch', en: 'Cache and prefetch', ko: '캐시와 프리페치', seconds: 312.4, tokens: 36900 },
  { id: 'two', en: 'Two workers', ko: '워커 2개', seconds: 891.3, tokens: 71500 },
  { id: 'cold', en: 'Cold start', ko: '콜드 스타트', seconds: 1234.5, tokens: 98700 },
  { id: 'eight', en: 'Eight workers', ko: '워커 8개', seconds: null, tokens: null },
];
const RUN_MEDIAN: Run = { id: 'median', en: 'Median', ko: '중앙값', seconds: 524.1, tokens: 52400 };
function Meters() {
  const t = useT(), locale = useLocale(), labels = useTableLabels();
  const [sizing, setSizing] = useState<'auto' | 'px'>('auto');
  const n = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const s = useMemo(() => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }), [locale]);
  const secs = (v: number) => t({ en: `${s.format(v)} s`, ko: `${s.format(v)}초` });
  const base = RUNS[0].seconds!;
  const cols: Column<Run>[] = [
    { key: 'run', header: t({ en: 'Configuration', ko: '설정' }), width: 'auto', grow: 1, sticky: true, render: (r) => t({ en: r.en, ko: r.ko }), textValue: (r) => t({ en: r.en, ko: r.ko }) },
    { key: 'seconds', header: t({ en: 'Time', ko: '걸린 시간' }), width: sizing === 'auto' ? 'auto' : 150, sortable: true, meter: {
      format: (r) => (r.seconds === null ? t({ en: 'Running', ko: '실행 중' }) : secs(r.seconds)),
      secondary: (r, { pinned }) => {
        if (pinned || r.seconds === null) return null;
        if (r.id === 'base') return t({ en: 'baseline', ko: '기준' });
        const ratio = r.seconds / base, d = Math.round(r.seconds - base);
        return ratio >= 2 ? `×${s.format(ratio)}` : `${d > 0 ? '+' : '−'}${secs(Math.abs(d))}`;
      },
    } },
    { key: 'tokens', header: t({ en: 'Tokens', ko: '토큰' }), width: 136, sortable: true, firstSort: 'desc', meter: { tone: 'accent', format: (r) => (r.tokens === null ? null : n.format(r.tokens)) } },
  ];
  return (
    <Section id="meter-columns" refs={['ColumnMeter']} title={t({ en: 'Bars in a column', ko: '열의 막대' })} intro={<L
      en={<>A column's <Code>meter</Code> option shows each value as a short bar followed by a number. You can add secondary text after the number. With width <Code>'auto'</Code>, both fit in full. With a fixed width in pixels, the secondary text is truncated first, and a long number can be truncated too.</>}
      ko={<>열에 <Code>meter</Code> 옵션을 지정하면 각 행의 값을 짧은 막대와 숫자로 보여 줍니다. 숫자 뒤에는 보조 텍스트를 덧붙일 수 있습니다. 너비를 <Code>'auto'</Code>로 두면 숫자와 보조 텍스트가 모두 보입니다. 너비를 px로 고정하면 보조 텍스트부터 줄어들고 긴 숫자도 잘릴 수 있습니다.</>} />}>
      <Demo col data-demo="table-meter">
        <SegmentedControl size="sm" style={{ alignSelf: 'flex-start' }} aria-label={t({ en: 'Width of the time column', ko: '걸린 시간 열의 폭' })} value={sizing} onChange={setSizing}
          options={[{ value: 'auto', label: t({ en: "Width 'auto'", ko: "폭 'auto'" }), dataAttributes: { 'data-case': 'width-auto' } }, { value: 'px', label: t({ en: 'Width 150 px', ko: '폭 150px' }), dataAttributes: { 'data-case': 'width-px' } }]} />
        <DataTable<Run> aria-label={t({ en: 'Time and tokens per configuration', ko: '설정별 걸린 시간과 토큰' })} rows={RUNS} rowKey={(r) => r.id} columns={maybe(cols)} pinnedRows={[RUN_MEDIAN]} copyable labels={labels} />
      </Demo>
    </Section>
  );
}

/* (#378) a small table of numbers in a narrow panel: each number column as wide as its content (width 'auto'), the step
   column taking what is left (grow) */
function StepTotals() {
  const t = useT(), locale = useLocale();
  const n = useMemo(() => new Intl.NumberFormat(locale), [locale]);
  const s = useMemo(() => new Intl.NumberFormat(locale, { style: 'unit', unit: 'second', unitDisplay: 'short', minimumFractionDigits: 1, maximumFractionDigits: 1 }), [locale]);
  const usd = useMemo(() => new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: 4, maximumFractionDigits: 4 }), [locale]);
  const total = STEPS.reduce((a, r) => ({ ...a, calls: a.calls + r.calls, tokens: a.tokens + r.tokens, seconds: a.seconds + r.seconds, cost: a.cost + r.cost }),
    { id: 'total', en: 'Total', ko: '합계', calls: 0, tokens: 0, seconds: 0, cost: 0 });
  const cols: Column<Step>[] = [
    { key: 'step', header: t({ en: 'Step', ko: '단계' }), width: 'auto', grow: 1, render: (r) => t({ en: r.en, ko: r.ko }), textValue: (r) => t({ en: r.en, ko: r.ko }) },
    { key: 'calls', header: t({ en: 'Calls', ko: '호출' }), width: 'auto', align: 'end', render: (r) => n.format(r.calls) },
    { key: 'tokens', header: t({ en: 'Tokens', ko: '토큰' }), width: 'auto', align: 'end', render: (r) => n.format(r.tokens) },
    { key: 'seconds', header: t({ en: 'Time', ko: '시간' }), width: 'auto', align: 'end', render: (r) => s.format(r.seconds) },
    { key: 'cost', header: t({ en: 'Cost', ko: '비용' }), width: 'auto', align: 'end', render: (r) => usd.format(r.cost) },
  ];
  return (
    <Demo col data-demo="table-auto" style={{ marginTop: 16 }}>
      <Text variant="subhead" tone="secondary">{t({
        en: "width: 'auto' makes a column as wide as its widest content on one line, so a few short numbers fit in a narrow panel; grow on the step column gives it the room left over. When the panel is narrower than the content, the table scrolls sideways.",
        ko: "width: 'auto'를 지정하면 각 열의 폭이 가장 넓은 내용을 한 줄에 담을 만큼으로 맞춰져, 짧은 숫자 열 몇 개는 좁은 패널에도 들어갑니다. 남는 폭은 grow를 지정한 단계 열이 차지합니다. 패널이 내용보다 좁으면 표가 가로로 스크롤됩니다.",
      })}</Text>
      <div style={{ maxWidth: 480 }}>
        <DataTable<Step> aria-label={t({ en: 'Totals per step', ko: '단계별 합계' })} rows={STEPS} rowKey={(r) => r.id} {...(DETAILS && { renderDetail: (r: Step) => <Text variant="callout">{`${r.id} `.repeat(60)}</Text> })} columns={maybe(cols).map((c, i) => (FROZEN && i === 0 ? { ...c, sticky: true } : c))} pinnedRows={[total]} density="compact" />
      </div>
    </Demo>
  );
}

function Server() {
  const t = useT(), d = useData(), labels = useTableLabels(), orderColumns = useOrderColumns();
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<SortState>({ key: 'time', dir: 'desc' });
  const [loading, setLoading] = useState(true);
  /* the rows shown and how many come before them, kept together: while a page loads, the last one is still there */
  const [{ rows, offset }, setShown] = useState<{ rows: Order[]; offset: number }>({ rows: [], offset: 0 });
  /* a pretend server: sorts (text in the reader's language) and pages after a short delay */
  useEffect(() => {
    setLoading(true);
    const id = setTimeout(() => {
      const s = [...d.ORDERS];
      if (sort) {
        const k = (sort.key === 'time' ? 'at' : sort.key) as keyof Order;
        s.sort((a, b) => { const x = a[k], y = b[k]; const c = typeof x === 'number' ? (x as number) - (y as number) : d.collator.compare(String(x), String(y)); return sort.dir === 'asc' ? c : -c; });
      }
      const offset = (page - 1) * PAGE;
      setShown({ rows: s.slice(offset, offset + PAGE), offset }); setLoading(false);
    }, 450);
    return () => clearTimeout(id);
  }, [page, sort, d]);
  const from = d.num(offset + 1), to = d.num(offset + rows.length), all = d.num(d.ORDERS.length);
  return (
    <Section id="server-sorting-and-paging" title={t({ en: 'Sorted and paged by a server', ko: '서버 정렬과 페이지네이션' })} intro={<L
      en="With manualSort the table only reports that the sort changed and shows the rows it is given. Pagination moves between pages, and the total row count (rowCount) is exposed to screen readers. rowOffset says how many rows come before the current page, so screen readers also read each row's position among all the rows. rowKey can be a field name such as 'id' instead of a function, so a table can be rendered from a Server Component."
      ko="manualSort를 켜면 표는 정렬이 바뀌었다고 알리기만 하고, 받은 행을 그대로 보여 줍니다. 페이지 이동은 Pagination이 맡고, 전체 행 수(rowCount)는 스크린 리더에 알려 줍니다. rowOffset에 현재 페이지 앞에 있는 행 수를 넣으면 스크린 리더가 전체에서 몇 번째 행인지도 읽습니다. rowKey에는 함수 대신 'id' 같은 필드 이름도 쓸 수 있어서 서버 컴포넌트에서 표를 렌더링할 수 있습니다." />}>
      <Demo col data-demo="table-server">
        <DataTable<Order> aria-label={t({ en: 'Orders (server)', ko: '주문 (서버)' })} rows={rows} columns={orderColumns} rowKey="id" manualSort sort={sort} onSortChange={(s) => { setSort(s); setPage(1); }}
          loading={loading} rowCount={d.ORDERS.length} rowOffset={offset} density="compact" labels={labels} />
        <div className="table-pager">
          <Text variant="footnote" tone="secondary" as="span">{rows.length ? t({ en: `${from}–${to} of ${all}`, ko: `${all}건 중 ${from}–${to}` }) : t({ en: `${all} orders`, ko: `${all}건` })}</Text>
          <Pagination page={page} pageCount={Math.ceil(d.ORDERS.length / PAGE)} onPageChange={setPage} aria-label={t({ en: 'Order pages', ko: '주문 페이지' })}
            labels={{ previous: t({ en: 'Previous page', ko: '이전 페이지' }), next: t({ en: 'Next page', ko: '다음 페이지' }), page: (n) => t({ en: `Page ${n}`, ko: `${n} 페이지` }) }} />
        </div>
      </Demo>
    </Section>
  );
}

/* (?details=1) a detail of a height of its own, some higher than the table's box, with controls */
function OrderDetail({ o }: { o: Order }) {
  const lines = 2 + (Number(o.id.replace(/\D/g, '')) % 5) * 5;
  return <Stack gap={1}>{Array.from({ length: lines }, (_, i) => <Text key={i} variant="footnote">{`${o.id} · ${i + 1}`}</Text>)}<span><Link href="#/table">{`${o.id} →`}</Link>{' '}<Button size="sm" variant="neutral">{o.id}</Button></span></Stack>;
}
function TwoBlocks({ o }: { o: Order }) { return <><div style={{ height: 40 }}>{o.id}</div><div style={{ height: 40 }}>{o.id}</div></>; }
function Linked({ o }: { o: Order }) { return <Tag href="#/table">{o.id}</Tag>; }
function OwnTable({ o }: { o: Order }) {
  return <table data-case="own-table"><thead><tr><th>{o.id}</th></tr></thead><tbody><tr data-highlighted=""><th scope="row">{o.id}</th><td>{`${o.id} `.repeat(80)}</td></tr></tbody></table>;
}
function Virtual() {
  const t = useT(), d = useData(), labels = useTableLabels(), orderColumns = useOrderColumns();
  const [sel, setSel] = useState<string[]>([]);
  /* (?details=1) opened and closed by the app too, for the suite: the second row, wherever the table is scrolled */
  const [openRows, setOpenRows] = useState<string[]>(() => (DETAILS_OPEN ? d.ORDERS.filter((_, i) => i > 40 && i % 7 === 0).map((o) => o.id) : []));
  const second = useMemo(() => [...d.ORDERS].sort((a, z) => z.at - a.at)[1].id, [d.ORDERS]);
  const cols = useMemo(() => maybe([...orderColumns.map((c, i) => (i === 0 ? { ...c, sticky: true, ...(BLOCKS && { render: (o: Order) => <TwoBlocks o={o} /> }) } : c)),
    ...(BLOCKS ? [{ key: 'two', header: '2', width: 90, render: (o: Order) => [<div key="a" style={{ height: 40 }}>{o.id}</div>, <div key="b" style={{ height: 40 }}>{o.id}</div>] }, { key: 'three', header: '3', width: 90, render: (o: Order) => <TwoBlocks o={o} /> }, { key: 'tag', header: '4', width: 110, render: (o: Order) => <Linked o={o} /> }] : [])]), [orderColumns]);
  return (
    <Section id="thousands-of-rows" title={t({ en: 'Thousands of rows', ko: '수천 행' })} intro={<L
      en="A table given a maxHeight draws only the rows in view once it has more than 80, showing still placeholders during a fast fling. A key that jumps far (such as Ctrl+End) draws that row first, then moves focus to it."
      ko="maxHeight로 높이를 정한 표는 80행이 넘으면 화면에 보이는 행만 그리고, 빠르게 스크롤하는 동안에는 움직이지 않는 플레이스홀더를 보여 줍니다. Ctrl+End처럼 키보드로 먼 행까지 가면 그 행을 그린 뒤 포커스를 옮깁니다." />}>
      <Demo col data-demo="table-virtual">
        {DETAILS && <div><Button size="sm" variant="neutral" data-case="by-app" onClick={() => setOpenRows((k) => (k.includes(second) ? k.filter((x) => x !== second) : [...k, second]))}>{second}</Button><Button size="sm" variant="neutral" data-case="close-all" onClick={() => setOpenRows([])}>0</Button></div>}
        <DataTable<Order> aria-label={t({ en: '5,000 orders', ko: '주문 5,000건' })} rows={d.ORDERS} columns={cols} rowKey={(r) => r.id} {...(DETAILS && { renderDetail: (o: Order) => (BLOCKS ? <OwnTable o={o} /> : <OrderDetail o={o} />), canExpand: (o: Order) => o.id !== d.ORDERS[3].id, expanded: openRows, onExpandedChange: setOpenRows })} {...(BLOCKS && !DETAILS && { childRows: (o: Order) => (o.id === second ? [{ ...o, id: `${o.id}-1` }] : undefined) })} defaultSort={{ key: 'time', dir: 'desc' }} density="compact" maxHeight={420}
          selectable selected={sel} onSelectedChange={setSel} labels={{ ...labels, selectRow: (o) => t({ en: `Select order ${o.id}`, ko: `주문 ${o.id} 선택` }) }} />
        <Text variant="footnote" tone="secondary">{sel.length ? t({ en: `${d.num(sel.length)} selected`, ko: `${d.num(sel.length)}건 선택됨` }) : t({ en: `${d.num(d.ORDERS.length)} orders`, ko: `${d.num(d.ORDERS.length)}건` })}</Text>
      </Demo>
    </Section>
  );
}
