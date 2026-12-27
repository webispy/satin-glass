/* the rows of a DataTable as text (#33): sorting, the cells' text and CSV; shared by tableToCSV and copying */
import type { Column, SortState } from './table';

/* text sorts the locale's way, digits by value ("item 2" before "item 10"), ignoring case and accents */
const collators = new Map<string, Intl.Collator>();
export const collatorFor = (locale: string) => {
  let c = collators.get(locale);
  if (!c) { c = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }); collators.set(locale, c); }
  return c;
};
export const isEmpty = (v: unknown) => v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v)) || (v instanceof Date && isNaN(v.getTime()));
function compareValues(a: unknown, b: unknown, collator: Intl.Collator): number {
  const ea = isEmpty(a), eb = isEmpty(b);
  if (ea || eb) return ea === eb ? 0 : ea ? 1 : -1;   /* handled again below so empties stay last in both directions */
  /* one order across types (numbers, then dates by time — as text they sorted by weekday name — then the rest as
     text), so a mixed column sorts the same whatever order its rows come in */
  const rank = (v: unknown) => (typeof v === 'number' ? 0 : v instanceof Date ? 1 : 2), ra = rank(a), rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (ra === 0) return (a as number) - (b as number);
  if (ra === 1) return (a as Date).getTime() - (b as Date).getTime();
  return collator.compare(String(a), String(b));
}

/* ---- the rows as text (#33), shared by tableToCSV and copying */
export const shownColumns = <T,>(all: readonly Column<T>[], hidden?: readonly string[]): Column<T>[] => {
  if (!hidden?.length) return all as Column<T>[];
  const off = new Set(hidden);
  return all.filter((c) => !off.has(c.key));
};
/* stable; empty values last whichever the direction; a sort by a column not shown leaves the rows' own order */
export function sortRows<T>(rows: readonly T[], columns: readonly Column<T>[], sort: SortState, locale: string): T[] {
  if (!sort) return rows as T[];
  const col = columns.find((c) => c.key === sort.key);
  if (!col) return rows as T[];
  const get = col.value ?? (col.meter ? (r: T) => meterAmount(col, r) : (r: T) => (r as Record<string, unknown>)[col.key]);
  const sign = sort.dir === 'asc' ? 1 : -1, collator = collatorFor(locale);
  return rows.map((r, i) => ({ r, i, v: get(r) })).sort((a, b) => {
    const ea = isEmpty(a.v), eb = isEmpty(b.v);
    if (ea || eb) return ea === eb ? a.i - b.i : ea ? 1 : -1;
    return sign * compareValues(a.v, b.v, collator) || a.i - b.i;
  }).map((x) => x.r);
}
/* (#715) every row given and every row under them, each before its own, open or not; `order` sorts siblings */
export function eachRow<T>(rows: readonly T[], under: ((row: T) => readonly T[] | undefined) | undefined, see: (row: T) => void, order: (rows: readonly T[]) => readonly T[] = (r) => r): void {
  /* (a list of what is left at each level, not a call: a chain of thousands would overflow the stack) */
  const left = [{ rows: order(rows), i: 0 }];
  for (let at = left[0]; at; at = left[left.length - 1]) {
    if (at.i === at.rows.length) { left.pop(); continue; }
    const r = at.rows[at.i++];
    see(r);
    const kids = under?.(r);
    if (kids?.length) left.push({ rows: order(kids), i: 0 });
  }
}
/* (#715) the rows by group: those in none (`groupBy` gives undefined), then the groups in the order their first rows come in
   `rows`, whatever the sort; each group's rows in the order given */
export function groupRows<T>(rows: readonly T[], groupBy: (row: T) => string | undefined): { loose: T[]; groups: Map<string, T[]> } {
  const loose: T[] = [], groups = new Map<string, T[]>();
  for (const r of rows) {
    const k = groupBy(r), g = k === undefined ? loose : groups.get(k);
    if (g) g.push(r); else groups.set(k!, [r]);
  }
  return { loose, groups };
}
export const headerTextOf = <T,>(c: Column<T> | undefined, key: string): string =>
  c?.headerText ?? (typeof c?.header === 'string' || typeof c?.header === 'number' ? String(c.header) : key);
/* (#563) where an amount sits between min and max, from 0 to 1: clamped at both ends first, and halved before the
   subtraction when the range is too wide for a double (min −1e308, max 1e308), so it is never NaN */
export function meterShare(v: number, min: number, max: number): number {
  if (!(max > min) || v <= min) return 0;
  if (v >= max) return 1;
  const range = max - min;
  return Number.isFinite(range) ? (v - min) / range : (v / 2 - min / 2) / (max / 2 - min / 2);
}
/* (#563) a meter column's amount: its `value`, else the row's field; a finite number, or null */
export function meterAmount<T>(c: Column<T>, row: T): number | null {
  const v = c.meter?.value ? c.meter.value(row) : (row as Record<string, unknown>)[c.key];
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}
/* a meter column's number as shown, copied and written: its `format`, else the row's field (undefined: none) */
export function meterNumber<T>(c: Column<T>, row: T, pinned: boolean, locale: string): unknown {
  return c.meter?.format ? c.meter.format(row, { pinned, locale }) : (row as Record<string, unknown>)[c.key];
}
/* a cell's text, or a number kept as one (it is never taken for a formula) */
export function cellText<T>(c: Column<T>, row: T, pinned: boolean, locale: string): string | number {
  if (c.textValue) { const v = c.textValue(row, { pinned, locale }); return typeof v === 'number' && !Number.isFinite(v) ? '' : v; }
  if (c.render) return '';
  if (c.meter) {
    /* the number's text and the secondary text, the empty ones left out, joined by a space; a number alone stays one */
    const n = valueText(meterNumber(c, row, pinned, locale));
    const s = c.meter.secondary ? valueText(c.meter.secondary(row, { pinned, locale })) : '';
    if (s === '') return n;
    return n === '' ? s : `${n} ${s}`;
  }
  return valueText((row as Record<string, unknown>)[c.key]);
}
/* a value as text, or a finite number kept as one: the one rule for what a cell shows (a meter's number and secondary
   text) and what copying and CSV write; anything else (non-finite numbers, objects) is empty */
export function valueText(v: unknown): string | number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : '';
  if (v instanceof Date) return isNaN(v.getTime()) ? '' : v.toISOString();
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return String(v);
  return '';
}
/* (#600) what a cell with no `render` shows of its field: a date as the locale writes it in the device's time zone
   (`timeZone`, read by the table once per render), with its time unless it is midnight on the device's clock: a
   convention for dates kept as local midnight (a Date cannot say whether it means a day or an instant: a column that
   must always show the time, or never, uses `render`); true and false as copying and CSV write them (React draws
   neither a Date, which threw and took the table down, nor a boolean); anything else as it is, for React to draw.
   Formatters are kept per locale and zone */
const dateFormats = new Map<string, [Intl.DateTimeFormat, Intl.DateTimeFormat]>();
export function shownValue(v: unknown, locale: string, timeZone?: string): unknown {
  if (typeof v === 'boolean') return valueText(v);
  if (!(v instanceof Date)) return v;
  if (isNaN(v.getTime())) return '';
  const key = `${locale} ${timeZone ?? ''}`;
  let f = dateFormats.get(key);
  if (!f) { f = [new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone }), new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone })]; dateFormats.set(key, f); }
  const midnight = v.getHours() === 0 && v.getMinutes() === 0 && v.getSeconds() === 0 && v.getMilliseconds() === 0;
  return f[midnight ? 0 : 1].format(v);
}
/* text a spreadsheet would run as a formula (=, +, -, @, their full-width forms, after any spaces or control
   characters, or a leading tab or carriage return): an apostrophe in front keeps it text */
const FORMULA = /^(?:[\t\r]|[\s\u0000-\u001f]*[=+\-@\uFF1D\uFF0B\uFF0D\uFF20])/;
/* one record; a record of one empty field is written "" (else it reads as no record, or a trailing line break) */
export const record = (fields: string[], sep: string) => (fields.length === 1 && fields[0] === '' ? '""' : fields.join(sep));
export function field(v: string | number, sep: string, guard: boolean): string {
  let t = typeof v === 'number' ? String(v) : guard && FORMULA.test(v) ? `'${v}` : v;
  if (t.includes(sep) || /["\r\n]/.test(t)) t = `"${t.replace(/"/g, '""')}"`;
  return t;
}

/** what tableToCSV writes */
export type TableCSVOptions<T> = {
  /** keys of columns left out, as in the table's `hiddenColumns` */
  hiddenColumns?: readonly string[];
  /** the table's sort (default: the rows' own order); a sort by a hidden column is ignored, as in the table */
  sort?: SortState;
  /** treats the rows as already sorted (by a server, say), so `sort` is not applied (default: false) */
  manualSort?: boolean;
  /** the pinned summary rows, written before the data in their order, as the table shows them */
  pinnedRows?: readonly T[];
  /** the rows under a row, as the table's `childRows`: each is written after its row, sorted among its siblings, whether its
      row is open or not. The level is not written: add a column whose `textValue` gives it, if the file needs it */
  childRows?: (row: T) => readonly T[] | undefined;
  /** the row's group, as the table's `groupBy`: the rows are written in the table's order, those in no group first, then
      group by group, each sorted within itself, with the rows of folded groups. The headings are not written: add a column
      for the group, if the file needs it */
  groupBy?: (row: T) => string | undefined;
  /** BCP 47 locale for sorting text, and passed to each column's `textValue` and a meter's `format` and `secondary`
      (default: 'en-US') */
  locale?: string;
  /** the delimiter between fields (default: ','); ';' for spreadsheets set to a decimal comma (numbers are still
      written with a decimal point), '\t' for tab-separated text */
  separator?: ',' | ';' | '\t';
  /** writes the column headers first (default: true) */
  header?: boolean;
  /** starts with a byte order mark, for spreadsheets that otherwise misread UTF-8 (default: false) */
  bom?: boolean;
  /** puts an apostrophe before text a spreadsheet would run as a formula (starting with =, +, - or an at sign) to
      guard against CSV injection; a best effort, not a guarantee for every spreadsheet. Numbers are left as they are. Turn it off for
      exact text between programs (default: true) */
  escapeFormulas?: boolean;
};
/** The rows as CSV (RFC 4180: quoted where needed, CRLF between records, no trailing CRLF), as a DataTable shows
    them: the visible columns in order, the pinned rows, then the data rows in the table's sort order. It reads the
    data, not the rendered DOM, so rows a virtualised table has not rendered are included; filter the rows first, as
    for the table. Pass the sort and locale the table uses (a controlled `sort`) to match what is on screen. Returns
    an empty string when there are no columns. The app makes the file (a Blob, a download, a server response).
    @param rows the rows, filtered as for the table, in their original order
    @param columns the table's columns (all of them; `hiddenColumns` leaves some out)
    @param options the view to match and the CSV's format (see TableCSVOptions)
    @returns the CSV text */
export function tableToCSV<T>(rows: readonly T[], columns: readonly Column<T>[], options: TableCSVOptions<T> = {}): string {
  const { hiddenColumns, sort = null, manualSort, pinnedRows = [], childRows, groupBy, locale = 'en-US', separator = ',', header = true, bom = false, escapeFormulas = true } = options;
  const cols = shownColumns(columns, hiddenColumns);
  if (!cols.length) return '';
  const line = (row: T, pinned: boolean) => record(cols.map((c) => field(cellText(c, row, pinned, locale), separator, escapeFormulas)), separator);
  const out: string[] = [];
  if (header) out.push(record(cols.map((c) => field(headerTextOf(c, c.key), separator, escapeFormulas)), separator));
  for (const r of pinnedRows) out.push(line(r, true));
  const parts = groupBy ? groupRows(rows, groupBy) : null;
  for (const part of parts ? [parts.loose, ...parts.groups.values()] : [rows]) eachRow(part, childRows, (r) => out.push(line(r, false)), (r) => (manualSort ? r : sortRows(r, cols, sort, locale)));
  return (bom ? '\uFEFF' : '') + out.join('\r\n');
}
