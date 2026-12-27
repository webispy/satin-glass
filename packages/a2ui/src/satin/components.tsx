/* Table, Facts and Stat of the Satin catalog v1, drawn with DataTable, KeyValueList and Stat. Each field reaches Satin
   through the mapping here, and nothing else does: text is plain text, with no HTML, styles, attributes or URLs.
   What a binding resolves to is checked first (format.ts): missing data shows Satin's loading state, data of another
   shape keeps the last good drawing and is reported once per shape, and valid data draws again. Sorting and copying
   are local: they write nothing back to the agent's data. */
import { useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { peekValue, type DataModel } from '@a2ui/web_core';
import { DataTable, KeyValueList, Skeleton, Stat, Text, VisuallyHidden, type Column as TableColumn, type KeyValueItem, type SortState } from '@satin-glass/react';
import { SurfaceIdContext, useAgentName, useEnv, type Env, type Rendered } from '../components/shared';
import { MAX_ROWS } from '../size';
import { isRecord, MISSING, ok, own, text, wrong, write, describe, type Checked, type Place } from './format';
import { FactItemSchema, recordProblem, type Format } from './schema';

/** past this many rows a table scrolls inside a fixed height (DataTable virtualises only with a height bound) */
export const SCROLL_FROM = 50;
export { MAX_ROWS };
/** the fixed height a long table scrolls inside: about ten rows under the header */
const SCROLL_HEIGHT = 480;
const NUMERIC = new Set(['number', 'currency', 'percent']);
/** a datetime column's width before its text is measured (on the server, and in the first render): a medium date and
    a short time in English or Korean, "Dec 10, 2026, 1:05 PM", which DataTable's default 120 px would cut */
const DATETIME_WIDTH = 184;
/** DataTable's own width for a column that sets none: a measured column is never narrower */
const MIN_WIDTH = 120;
export const box: CSSProperties = { display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 };
/** a missing cell: drawn empty (DataTable would show a dash and read "None"), sorted last */
const EMPTY = <></>;
export const placeOf = (env: Env): Place => ({ locale: env.locale, timeZone: env.timeZone });

/** whether the agent wrote a property (an optional one bound to data not there yet is missing, not left out) */
export const written = (r: Rendered<unknown>, key: string) => r.context.componentModel.properties[key] !== undefined;
/** the first part that is not there: a part of another shape first, then a missing one */
export function all(parts: Checked<unknown>[]): Checked<true> {
  return parts.find((p) => p.state === 'wrong') ?? parts.find((p) => p.state === 'missing') ?? ok(true as const);
}

/* A list or a record bound to the data model (a Table's rows, a Plan's steps, a Log's frame). web_core (0.17.0)
   writes an update inside it (`/rows/1/total`, `/run/log/lines/7`) in place, and its resolver then keeps the value it
   had, whose parts are the same objects: the component would not hear of the change. So a bound value is read from the
   data model by its path, through the path's signal, whose value is a new shallow copy (of a list or of a record) at
   every change at the path, above it or under it; a literal value is the resolved one. Only the top level is copied:
   what is nested in it (a frame's `lines`) is the model's own, written in place, so each check below builds its own
   projection and keeps none of it. useSyncExternalStore reads the signal again once it has subscribed, so a change
   between the render and the subscription is not lost. A path the model refuses (a forbidden segment) falls back to
   the resolved value. */
type Store = { subscribe: (on: () => void) => () => void; get: () => unknown };
/* what a store's read gives once the model has failed it: the binder's resolved value is drawn instead */
const FAILED = Symbol('failed');
const UNBOUND: Store = { subscribe: () => () => {}, get: () => FAILED };
function storeOf(model: DataModel | undefined, abs: string | undefined): Store {
  if (!model || abs === undefined) return UNBOUND;
  try { model.getSignal(abs); } catch { return UNBOUND; }
  /* a subscription or a read that throws fails the store for good: its reads give FAILED from then on (and
     useSyncExternalStore, reading again once subscribed, sees the change) */
  let failed = false;
  return {
    subscribe: (on) => {
      try { const sub = model.subscribe(abs, on); return () => sub.unsubscribe(); } catch { failed = true; return () => {}; }
    },
    /* the same copy until the next change (getSignal keeps one signal per path) */
    get: () => {
      if (failed) return FAILED;
      try { return peekValue(model.getSignal(abs)); } catch { failed = true; return FAILED; }
    },
  };
}
export function useBound(r: Rendered<unknown>, key: string, resolved: unknown): unknown {
  const raw = r.context.componentModel.properties[key];
  const rel = isRecord(raw) ? (typeof raw['@path'] === 'string' ? raw['@path'] : typeof raw.path === 'string' ? raw.path : undefined) : undefined;
  const dc = r.context.dataContext, model = rel !== undefined ? dc?.dataModel : undefined;
  let abs: string | undefined;
  if (model && rel !== undefined) { try { abs = dc!.resolvePath(rel); } catch { abs = undefined; } }
  const store = useMemo(() => storeOf(model, abs), [model, abs]);
  const list = useSyncExternalStore(store.subscribe, store.get, store.get);
  return list === FAILED ? resolved : list;
}

/**
 * What to draw from a checked value: the value when it is valid; Satin's loading state while it is missing; the last
 * valid value (committed) while it is of another shape, reported once per shape until it is valid again.
 */
export function useChecked<T>(r: Rendered<unknown>, c: Checked<T>): { value: T | undefined; loading: boolean } {
  const env = useEnv(), surfaceId = useContext(SurfaceIdContext), id = r.context.componentModel.id;
  const last = useRef<T | undefined>(undefined), told = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (c.state === 'ok') { last.current = c.value; told.current.clear(); return; }
    if (c.state !== 'wrong' || told.current.has(c.shape)) return;
    told.current.add(c.shape);
    env.warn({ code: 'invalid-data', surfaceId, componentId: id, message: `The data of component '${id}' is not of the shape it takes: ${c.why}. ${last.current === undefined ? 'It shows its loading state.' : 'Its last good drawing stays.'}` });
  });
  if (c.state === 'ok') return { value: c.value, loading: false };
  if (c.state === 'missing') return { value: undefined, loading: true };
  return { value: last.current, loading: last.current === undefined };
}

/** the loading state of a component whose name has not arrived: lines of skeleton, and the session's word for it */
export function Placeholder({ lines = 3 }: { lines?: number }) {
  const env = useEnv();
  return (
    <div aria-busy="true" style={{ minWidth: 0 }}>
      <VisuallyHidden lang={env.wordLang('loading')}>{env.words.loading}</VisuallyHidden>
      <Skeleton lines={lines} />
    </div>
  );
}

/* ---- Table → DataTable */
type Cell = { text: string | undefined; sort: string | number | undefined };
type Row = { key: string; cells: Map<string, Cell> };
type Col = { key: string; label: string; format?: Format; align: 'start' | 'end' };
type TableModel = { caption: string; columns: Col[]; rows: Row[]; total: number; locale: string };   /* locale: what its cells are written in */
type ColumnIn = { key: string; label?: unknown; format?: Format };
type TableProps = { caption?: unknown; columns?: ColumnIn[]; rows?: unknown; rowKey?: string; sortable?: boolean };

function checkColumns(list: ColumnIn[] | undefined): Checked<Omit<Col, 'align'>[]> {
  const out: Omit<Col, 'align'>[] = [];
  for (const c of list ?? []) {
    const label = text(c.label, `the label of column "${c.key}"`);
    if (label.state !== 'ok') return label;
    out.push({ key: c.key, label: label.value, format: c.format });
  }
  return ok(out);
}
/* a row as it was written: the values it was written from (one per column, in their order), what came of them, and
   which columns it gave a value and a value other than a number. Kept by the row's key, for as long as the columns and
   the place stay and the row is drawn: it is written again when any of its values is not the one it was written from
   (each is a string, a number or null, compared as it is), whether the agent set a field of it or sent the whole list
   again */
type Written = { values: unknown[]; row: Row; present: string[]; other: string[] };
type RowCache = { columns: unknown; place: unknown; rows: Map<string, Written> };
function checkRows(rows: unknown, columns: Omit<Col, 'align'>[], rowKey: string, place: Place, cache?: RowCache): Checked<{ rows: Row[]; total: number; numeric: Set<string> }> {
  if (rows === undefined || rows === null) return MISSING;
  if (!Array.isArray(rows)) return wrong('rows', `its rows must be a list, not ${describe(rows)}`);
  /* the whole list, the rows past the drawn ones too: each keeps to the wire's rule for a record, and has its own
     key, a string or a number, unique in the list */
  /* the keys of the drawn rows only are kept */
  const seen = new Set<string>(), keys: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row: unknown = rows[i];
    if (!isRecord(row)) return wrong('row', `row ${i + 1} is not a record`);
    const bad = recordProblem(row);
    if (bad) return wrong(`row-${bad.shape}`, `row ${i + 1}: ${bad.why}`);
    const k = own(row, rowKey);
    if (!(typeof k === 'string' && k !== '') && !(typeof k === 'number' && Number.isFinite(k))) return wrong('row-key', `row ${i + 1} has no "${rowKey}" (a string or a number)`);
    const key = String(k);
    if (seen.has(key)) return wrong('row-key-twice', `two rows have the "${rowKey}" ${describe(k)}`);
    seen.add(key);
    if (i < MAX_ROWS) keys.push(key);
  }
  const out: Row[] = [], numeric = new Set(columns.map((c) => c.key)), present = new Set<string>();
  const drawn = rows.length > MAX_ROWS ? rows.slice(0, MAX_ROWS) : rows;
  const kept = cache && cache.columns === columns && cache.place === place ? cache.rows : undefined, next = new Map<string, Written>();
  for (let i = 0; i < drawn.length; i++) {
    const row = drawn[i] as Record<string, unknown>, key = keys[i];
    const values = columns.map((c) => own(row, c.key));
    let had = kept?.get(key);
    if (!had || had.values.some((v, j) => !Object.is(v, values[j]))) {
      const cells = new Map<string, Cell>(), mine: string[] = [], other: string[] = [];
      for (let j = 0; j < columns.length; j++) {
        const c = columns[j], v = values[j], w = write(v, c.format, place);
        if (!w.ok) return wrong(`cell:${c.key}:${w.shape}`, `row ${i + 1}, column "${c.key}": ${w.why}`);
        cells.set(c.key, { text: w.text, sort: w.sort });
        if (v !== null && v !== undefined) { mine.push(c.key); if (typeof v !== 'number') other.push(c.key); }
      }
      had = { values, row: { key, cells }, present: mine, other };
    }
    next.set(key, had);
    for (const k of had.present) present.add(k);
    for (const k of had.other) numeric.delete(k);
    out.push(had.row);
  }
  if (cache) Object.assign(cache, { columns, place, rows: next });
  /* a column with no format aligns by its values: at the end when every value it has is a number */
  for (const k of [...numeric]) if (!present.has(k)) numeric.delete(k);
  return ok({ rows: out, total: rows.length, numeric });
}

export function A2uiSatinTable(r: Rendered<TableProps>) {
  const { props } = r;
  const env = useEnv(), surfaceId = useContext(SurfaceIdContext);
  const rowKey = props.rowKey ?? '';
  const caption = useMemo(() => text(props.caption, 'its caption'), [props.caption]);
  /* by what they say: the binder hands over a new list, the same as before, when the whole data model is sent again */
  const read = useMemo(() => checkColumns(props.columns), [props.columns]);
  const columns = useMemo(() => read, [read.state === 'ok' ? JSON.stringify(read.value) : read]);   // eslint-disable-line react-hooks/exhaustive-deps
  const list = useBound(r, 'rows', props.rows);
  const place = useMemo(() => placeOf(env), [env.locale, env.timeZone]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* a row already written is not written again while its values stay: a row that arrives or changes is (R-191) */
  const written = useRef<RowCache>({ columns: null, place: null, rows: new Map() });
  const rows = useMemo(() => (columns.state === 'ok' ? checkRows(list, columns.value, rowKey, place, written.current) : MISSING), [list, columns, rowKey, place]);
  const model: Checked<TableModel> = useMemo(() => {
    const whole = all([caption, columns, rows]);
    if (whole.state !== 'ok' || caption.state !== 'ok' || columns.state !== 'ok' || rows.state !== 'ok') return whole as Checked<never>;
    const cols = columns.value.map((c): Col => ({ ...c, align: (c.format ? NUMERIC.has(c.format.kind) : rows.value.numeric.has(c.key)) ? 'end' : 'start' }));
    return ok({ caption: caption.value, columns: cols, rows: rows.value.rows, total: rows.value.total, locale: place.locale });
  }, [caption, columns, rows, place]);
  const { value, loading } = useChecked(r, model);
  /* while loading, the caption and the columns, when they are there, keep their places over skeleton rows */
  const shownCaption = value?.caption ?? (caption.state === 'ok' ? caption.value : undefined);
  const shownColumns = value?.columns ?? (columns.state === 'ok' ? columns.value.map((c): Col => ({ ...c, align: c.format && NUMERIC.has(c.format.kind) ? 'end' : 'start' })) : undefined);
  const { aria, described, describe: description } = useAgentName<HTMLDivElement>(r, shownCaption ?? '');
  const sortable = props.sortable === true;
  /* the reader's sort, for as long as the table sorts and has the column: after that the rows are the agent's, in its order */
  const [sort, setSort] = useState<SortState>(null);
  if (sort && (!sortable || (shownColumns && !shownColumns.some((c) => c.key === sort.key)))) setSort(null);
  const [measured, sizer] = useDatetimeWidths(shownColumns, value?.rows ?? [], sortable, value?.locale);
  const tableColumns = useMemo(() => (shownColumns ?? []).map((c): TableColumn<Row> => ({
    key: c.key, header: c.label, headerText: c.label, align: c.align, sortable,
    width: c.format?.kind === 'datetime' ? measured.get(c.key) ?? DATETIME_WIDTH : undefined,
    value: (row) => row.cells.get(c.key)?.sort, render: (row) => row.cells.get(c.key)?.text ?? EMPTY, textValue: (row) => row.cells.get(c.key)?.text ?? '',
  })), [shownColumns, sortable, measured]);
  const cut = value && value.total > MAX_ROWS ? value.total : 0;
  const told = useRef(0);
  useLayoutEffect(() => {
    if (!cut) { told.current = 0; return; }
    if (told.current) return;
    told.current = cut;
    env.warn({ code: 'rows-cut', surfaceId, componentId: r.context.componentModel.id, message: `A table of ${cut} rows: only its first ${MAX_ROWS} are drawn.` });
  });
  if (shownCaption === undefined || !shownColumns) return <Placeholder />;
  const count = (n: number) => new Intl.NumberFormat(env.locale).format(n);
  const drawn = value?.rows ?? [];
  return (
    <div style={box}>
      <Text as="div" variant="headline">{shownCaption}</Text>
      <DataTable<Row> rows={loading ? [] : drawn} columns={tableColumns} rowKey={keyOf} sort={sort} onSortChange={setSort} aria-label={aria['aria-label'] ?? shownCaption} aria-describedby={described}
        locale={env.locale} loading={loading} maxHeight={drawn.length > SCROLL_FROM ? SCROLL_HEIGHT : undefined} />
      {sizer}
      {description}
      {cut > 0 && <Text variant="footnote" tone="secondary" lang={env.wordLang('rowsShown')}>{env.words.rowsShown(count(MAX_ROWS), count(cut))}</Text>}
    </div>
  );
}
const keyOf = (row: Row) => row.key;

/* the hidden sizer beside the table: out of the flow, in a box of no size that clips it, so it adds no scroll */
const SIZER: CSSProperties = { position: 'absolute', width: 0, height: 0, overflow: 'hidden', visibility: 'hidden', pointerEvents: 'none' };
const SIZER_TABLE: CSSProperties = { width: 'max-content', tableLayout: 'auto' };
/* the ten digits, 0 to 9, Intl writes in a locale: those of its numbering system (Arabic-Indic in ar-EG, Persian in fa,
   Bengali in bn, 〇一二… with -u-nu-hanidec) */
const digitsOf = (locale: string) => [...new Intl.NumberFormat(locale, { useGrouping: false }).format(9876543210)].reverse();

/* The width each datetime column needs for its longest value and its header, each on one line, laid out by the
   browser: a hidden table beside the DataTable, under the same .sg-table rules, holds for each datetime column its
   header (the title's classes, and the sort button and arrow when the table sorts, as DataTable draws them) and, for
   each distinct shape of its values (digits as "0"), that shape with every digit 0, then 1, … then 9, in the element
   the body cell is (a row header, <th>, in the first column, so the weight matches). Laid out at max-content, a column
   of it is as wide as its widest cell, padding and borders included; offsetWidth reads it, with letter-spacing and
   the real figures, and without the transforms of any ancestor. A ResizeObserver on its header cells' border boxes
   measures again when the typography changes: fonts loading, media queries, an app's settings. Never under
   DataTable's 120 px; DATETIME_WIDTH in the first render, and where nothing is laid out (jsdom). */
function useDatetimeWidths(columns: Col[] | undefined, rows: Row[], sortable: boolean, locale: string | undefined): [Map<string, number>, ReactNode] {
  const [widths, setWidths] = useState<Map<string, number>>(() => new Map());
  const sizer = useRef<HTMLTableElement>(null);
  /* each datetime column's header, and each shape of its values written with each digit */
  const sized = useMemo(() => (columns ?? []).map((c, i) => {
    if (c.format?.kind !== 'datetime') return null;
    const base = { key: c.key, first: i === 0, header: c.label, align: c.align };
    const texts = new Set<string>();
    for (const r of rows) { const s = r.cells.get(c.key)?.text; if (s) texts.add(s); }
    if (!texts.size || locale === undefined) return { ...base, values: [] };   /* no date written: the locale may be one Intl refuses */
    const digits = digitsOf(locale), digit = new RegExp(`[${digits.join('')}]`, 'gu'), zero = new RegExp(digits[0], 'gu');
    const shapes = new Set([...texts].map((s) => s.replace(digit, digits[0])));
    /* each shape written ten times, all its digits 0, then all 1, … then all 9, in the locale's digits: the
       widest of them is at least as wide as any value of that shape, whether the font's figures are tabular or not. A
       shape with no digit is written once */
    const values = [...new Set([...shapes].flatMap((shape) => digits.map((d) => shape.replace(zero, d))))];
    return { ...base, values };
  }).filter((x): x is NonNullable<typeof x> => x !== null), [columns, rows, locale]);
  const measure = useCallback(() => {
    const heads = sizer.current?.tHead?.rows[0]?.cells;
    if (!heads) return;
    const next = new Map<string, number>();
    sized.forEach(({ key }, j) => { const w = (heads[j] as HTMLElement | undefined)?.offsetWidth ?? 0; if (w > 0) next.set(key, Math.max(MIN_WIDTH, w + 1)); });
    setWidths((had) => (had.size === next.size && [...next].every(([k, w]) => had.get(k) === w) ? had : next));
  }, [sized]);
  useLayoutEffect(measure, [measure, sortable]);
  useEffect(() => {
    const heads = sizer.current?.tHead?.rows[0]?.cells;
    if (!heads || typeof ResizeObserver !== 'function') return;
    const watch = new ResizeObserver(measure);
    for (const h of heads) watch.observe(h, { box: 'border-box' });
    return () => watch.disconnect();
  }, [measure, sortable]);
  const depth = Math.max(0, ...sized.map((s) => s.values.length));
  const node = sized.length > 0 && (
    <div className="sg-table" data-a2ui-sizer="" aria-hidden="true" style={SIZER}>
      <table ref={sizer} style={SIZER_TABLE}>
        <thead><tr>{sized.map((s) => {
          const title = <span className="sg-table__title">{s.header}</span>;
          return (
            <th key={s.key} data-align={s.align}>
              {sortable
                ? <button type="button" tabIndex={-1} className="sg-table__sortbtn"><span className="sg-table__head"><span className="sg-table__titleline">{title}<svg className="sg-table__sort" viewBox="0 0 12 12" /></span></span></button>
                : <span className="sg-table__head">{title}</span>}
            </th>
          );
        })}</tr></thead>
        <tbody>{Array.from({ length: depth }, (_, r) => (
          <tr key={r}>{sized.map((s) => { const Cell = s.first ? 'th' : 'td'; return <Cell key={s.key} data-align={s.align}>{s.values[r] ?? ''}</Cell>; })}</tr>
        ))}</tbody>
      </table>
    </div>
  );
  return [widths, node];
}

/* ---- Facts → KeyValueList */
/* each item, bound or literal, by the wire's rule for an item: { label, value, format? } and nothing else */
function checkFacts(items: unknown, place: Place): Checked<KeyValueItem[]> {
  if (items === undefined || items === null) return MISSING;
  if (!Array.isArray(items)) return wrong('items', `its items must be a list, not ${describe(items)}`);
  const out: KeyValueItem[] = [];
  for (let i = 0; i < items.length; i++) {
    const it: unknown = items[i];
    if (!isRecord(it)) return wrong('item', `item ${i + 1} is not a record`);
    const r = FactItemSchema.safeParse(it);
    if (!r.success) {
      const issue = r.error.issues[0], field = issue?.path[0] ?? '';
      const why = field === 'format' ? 'its format is not one this catalog defines' : field === 'label' ? 'its label must be a string'
        : field === 'value' ? 'its value must be a string, a number or null' : `it is not { label, value, format? } (${issue?.message ?? 'invalid'})`;
      return wrong(`item-${String(field) || issue?.code}`, `item ${i + 1}: ${why}`);
    }
    const w = write(r.data.value, r.data.format, place);
    if (!w.ok) return wrong(`item-value:${w.shape}`, `item ${i + 1}: ${w.why}`);
    out.push({ label: r.data.label, value: w.text, copyText: w.text ?? false });
  }
  return ok(out);
}

export function A2uiSatinFacts(r: Rendered<{ label?: unknown; items?: unknown }>) {
  const { props } = r;
  const env = useEnv(), labelId = useId();
  const label = written(r, 'label') ? text(props.label, 'its label') : ok(undefined);
  const list = useBound(r, 'items', props.items);
  const place = useMemo(() => placeOf(env), [env]);
  const items = useMemo(() => checkFacts(list, place), [list, place]);
  const whole = all([label, items]);
  const { value, loading } = useChecked(r, whole.state === 'ok' && label.state === 'ok' && items.state === 'ok' ? ok({ label: label.value, items: items.value }) : whole as Checked<never>);
  const shownLabel = value?.label ?? (label.state === 'ok' ? label.value : undefined);
  const { aria, described, describe: description } = useAgentName<HTMLDivElement>(r, shownLabel ?? '');
  /* a group when it is named, or described (a description needs an element with a role to be read) */
  const grouped = !!shownLabel || !!aria['aria-label'] || !!described;
  return (
    <div role={grouped ? 'group' : undefined} aria-labelledby={shownLabel && !aria['aria-label'] ? labelId : undefined} {...aria}
      aria-describedby={described} aria-busy={loading || undefined} style={box}>
      {shownLabel && <Text id={labelId} as="div" variant="headline">{shownLabel}</Text>}
      {loading || !value ? <Placeholder /> : <KeyValueList items={value.items} copyable locale={env.locale} />}
      {description}
    </div>
  );
}

/* ---- Stat → Stat */
type StatProps = { label?: unknown; value?: unknown; format?: Format; delta?: unknown; deltaFormat?: Format; comparison?: unknown; deltaMeaning?: string };
type StatModel = { label: string; value: string; delta?: string; direction?: 'up' | 'down' | 'flat'; comparison?: string };
function checkNumber(v: unknown, f: Format | undefined, place: Place, what: string, signed = false): Checked<{ text: string; n: number }> {
  if (v === undefined || v === null) return MISSING;
  const w = write(v, f, place, signed);
  return w.ok ? ok({ text: w.text!, n: v as number }) : wrong(`${what}:${w.shape}`, `${what}: ${w.why}`);
}

export function A2uiSatinStat(r: Rendered<StatProps>) {
  const { props } = r;
  const env = useEnv();
  const format = props.format ?? { kind: 'number' as const };
  const label = text(props.label, 'its label');
  const place = placeOf(env);
  const value = checkNumber(props.value, format, place, 'its value');
  const delta = written(r, 'delta') ? checkNumber(props.delta, props.deltaFormat ?? format, place, 'its change', true) : ok(undefined);
  const comparison = written(r, 'comparison') ? text(props.comparison, 'its comparison') : ok(undefined);
  const whole = all([label, value, delta, comparison]);
  const model: Checked<StatModel> = whole.state === 'ok' && label.state === 'ok' && value.state === 'ok' && delta.state === 'ok' && comparison.state === 'ok'
    ? ok({
      label: label.value, value: value.value.text, delta: delta.value?.text, comparison: comparison.value,
      /* the direction comes from the raw change, not from how it is written */
      direction: delta.value ? (delta.value.n > 0 ? 'up' : delta.value.n < 0 ? 'down' : 'flat') : undefined,
    })
    : whole as Checked<never>;
  const { value: shown, loading } = useChecked(r, model);
  const shownLabel = shown?.label ?? (label.state === 'ok' ? label.value : undefined);
  const { aria, described, describe: description } = useAgentName<HTMLDivElement>(r, shownLabel ?? '');
  /* whether a rise is good: only when the agent says so (the catalog's default is neutral, given explicitly: Satin's
     Stat left to itself would colour a rise as good) */
  const meaning = props.deltaMeaning === 'increase-is-good' || props.deltaMeaning === 'decrease-is-good' ? props.deltaMeaning : 'neutral';
  /* the direction words are the session's, read in their own language */
  const labels = useMemo(() => ({
    up: <span lang={env.wordLang('up')}>{env.words.up}</span>, down: <span lang={env.wordLang('down')}>{env.words.down}</span>,
    flat: <span lang={env.wordLang('noChange')}>{env.words.noChange}</span>,
  }), [env]);
  if (shownLabel === undefined) return <Placeholder lines={2} />;
  return (
    <>
      <Stat label={shownLabel} value={shown?.value ?? ''} delta={loading ? undefined : shown?.delta} direction={shown?.direction}
        deltaMeaning={meaning} hint={loading ? undefined : shown?.comparison} loading={loading} labels={labels}
        role={aria['aria-label'] || described ? 'group' : undefined} {...aria} aria-describedby={described} />
      {description}
    </>
  );
}
