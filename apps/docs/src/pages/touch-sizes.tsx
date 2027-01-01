import { useState } from 'react';
import {
  Button, Chip, ColumnChooser, Combobox, DataTable, FilterBar, IconButton, KeyValueList, List, ListItem, Pagination, PlusIcon, SearchField, SegmentedControl, Select, Stack, Stepper,
  Tabs, Text, ThemeProvider, type Column, type TouchSizes,
} from '@satin-glass/react';
import { Demo } from '../shared';
import { useT } from '../i18n';

type Order = { id: string; item: string; count: number };

/* R-495: the same small screen with the theme's touchSizes off, on, or left to the pointer. One of each part the
   setting reaches, and of what keeps its size under it (compact rows), which the e2e suite measures */
export function TouchSizesDemo() {
  const t = useT();
  const [touch, setTouch] = useState<TouchSizes>('on');
  const [view, setView] = useState('list'), [count, setCount] = useState(2), [page, setPage] = useState(2), [tab, setTab] = useState('all');
  const [query, setQuery] = useState(''), [state, setState] = useState('open'), [cities, setCities] = useState<string[]>(['seoul']);
  const [fast, setFast] = useState(true), [tags, setTags] = useState(['A-10', 'B-22']), [hidden, setHidden] = useState<string[]>([]);
  const rows: Order[] = [{ id: 'A-10', item: t({ en: 'Lamp', ko: '조명' }), count: 3 }, { id: 'B-22', item: t({ en: 'Chair', ko: '의자' }), count: 8 }];
  const columns: Column<Order>[] = [
    { key: 'id', header: t({ en: 'Order', ko: '주문' }), width: 84 }, { key: 'item', header: t({ en: 'Item', ko: '상품' }), width: 84 },
    { key: 'open', width: 96, header: t({ en: 'Action', ko: '동작' }), render: (r) => <Button size="sm" variant="plain" aria-label={t({ en: `Open ${r.id}`, ko: `${r.id} 열기` })}>{t({ en: 'Open', ko: '열기' })}</Button> },
  ];
  const small = (v: 'compact' | 'regular') => (
    <DataTable data-case={v} density={v} rows={rows} columns={columns} rowKey="id" hiddenColumns={hidden} aria-label={v === 'compact' ? t({ en: 'Orders, compact', ko: '주문, compact' }) : t({ en: 'Orders, regular', ko: '주문, regular' })} />
  );
  return (
    <Demo col data-demo="touch-sizes">
      <SegmentedControl data-case="setting" aria-label="touchSizes" value={touch} onChange={setTouch} options={[{ value: 'off', label: 'off' }, { value: 'auto', label: 'auto' }, { value: 'on', label: 'on' }]} />
      <ThemeProvider theme={{ touchSizes: touch }} data-case="themed" style={{ display: 'grid', gap: 16, background: 'none', minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
        <Stack direction="row" gap={2} wrap align="center">
          <Button variant="filled" size="lg">{t({ en: 'Order', ko: '주문하기' })}</Button>
          <Button>{t({ en: 'Save', ko: '저장' })}</Button>
          <Button size="sm">{t({ en: 'Edit', ko: '수정' })}</Button>
          <IconButton size="sm" icon={<PlusIcon />} label={t({ en: 'Add', ko: '추가' })} />
          <Stepper label={t({ en: 'Quantity', ko: '수량' })} value={count} onChange={setCount} min={1} max={9} />
          <SegmentedControl aria-label={t({ en: 'View', ko: '보기' })} value={view} onChange={setView} options={[{ value: 'list', label: t({ en: 'List', ko: '목록' }) }, { value: 'map', label: t({ en: 'Map', ko: '지도' }) }]} />
        </Stack>
        <SearchField aria-label={t({ en: 'Search orders', ko: '주문 검색' })} value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t({ en: 'Search', ko: '검색' })} />
        <FilterBar aria-label={t({ en: 'Filters', ko: '필터' })} count={cities.length + (fast ? 1 : 0)} onClear={() => { setCities([]); setFast(false); }}>
          <Select variant="filter" aria-label={t({ en: 'State', ko: '상태' })} value={state} onChange={setState} options={[{ value: 'open', label: t({ en: 'Open', ko: '진행 중' }) }, { value: 'done', label: t({ en: 'Done', ko: '완료' }) }]} />
          <Combobox multiple aria-label={t({ en: 'City', ko: '도시' })} value={cities} onChange={setCities} options={[{ value: 'seoul', label: t({ en: 'Seoul', ko: '서울' }) }, { value: 'busan', label: t({ en: 'Busan', ko: '부산' }) }]} style={{ width: 200 }} />
          <Chip selected={fast} onSelectedChange={setFast}>{t({ en: 'Express', ko: '빠른 배송' })}</Chip>
          <ColumnChooser columns={columns} hidden={hidden} onHiddenChange={setHidden} />
        </FilterBar>
        <Stack direction="row" gap={2} wrap role="group" aria-label={t({ en: 'Watched', ko: '관심 주문' })} data-case="chips">
          {tags.map((x) => <Chip key={x} onRemove={() => setTags((was) => was.filter((y) => y !== x))}>{x}</Chip>)}
        </Stack>
        <Tabs variant="pill" aria-label={t({ en: 'Orders', ko: '주문' })} value={tab} onChange={setTab} items={[{ value: 'all', label: t({ en: 'All', ko: '전체' }) }, { value: 'mine', label: t({ en: 'Mine', ko: '내 주문' }) }]} />
        {small('regular')}
        <Pagination aria-label={t({ en: 'Order pages', ko: '주문 페이지' })} page={page} pageCount={9} onPageChange={setPage} />
        <Text variant="footnote" tone="secondary">{t({ en: 'Compact rows keep their control sizes', ko: 'compact 행의 컨트롤 크기는 그대로입니다' })}</Text>
        {small('compact')}
        <List density="compact" data-case="compact-list"><ListItem title={t({ en: 'Lamp', ko: '조명' })} trailing={<Button size="sm" variant="plain">{t({ en: 'Hide', ko: '숨기기' })}</Button>} /></List>
        <KeyValueList data-case="compact-kv" density="compact" copyable items={[{ label: t({ en: 'Order', ko: '주문' }), value: 'A-10' }]} />
      </ThemeProvider>
    </Demo>
  );
}
