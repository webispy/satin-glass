/* DataTable (0.3): the workhorse of analytical dashboards.
   - columns with groups ("General / Knowledge / Cost"), a second header line (units, sample size) and an
     explanation on hover / focus; numbers align to the end in tabular figures
   - sort (asc → desc → off; empty values always last), or leave sorting to the server (manualSort)
   - selection with a header checkbox (indeterminate), Shift-click ranges, Space, Ctrl/Cmd+A
   - pinned summary rows above the data (best / median / worst), sticky header and sticky first columns
   - thousands of rows: inside a maxHeight the body is virtualised (fixed row height per density)
   - WAI-ARIA grid: one tab stop, arrow keys between cells, Home/End, Ctrl+Home/End, PageUp/PageDown;
     a cell with a single control (link, button, checkbox) hands focus to it. A cell with several, or with a field,
     keeps the focus itself: F2 (or Enter, when rows have no onRowClick) goes in to its first control, Tab and
     Shift+Tab go round its controls, and Escape or F2 comes back out to the cell (APG's grid, #600)
   - loading (skeleton rows / dimmed rows with a progress line) and an empty state
   - (#31) rows that open: a column of disclosure buttons, and under an open row a detail across the table, in view as the
     columns scroll, one cell to the arrow keys; virtualised with its measured height
   - (#33) the rows as text: tableToCSV writes what the table shows (its columns, sort and pinned rows) as CSV, and with
     `copyable` Ctrl/Cmd+C copies the chosen rows (else the focused one) as tab-separated text */
import {
  Fragment, forwardRef, isValidElement, useEffect, useMemo, useRef, useState,
  type ButtonHTMLAttributes, type ClipboardEvent, type CSSProperties, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode, type Ref, type RefObject,
} from 'react';
import { flushSync } from 'react-dom';
import { chain, cx, dataAttrs, DEV, type DataAttributes, mergeRefs, useClient, useControllable, type UseList, useIsoLayoutEffect, useLatest, useStableId, type Tone } from './utils';
import { blank, repeated, useDevWarning } from './dev-warning';
import { Tooltip } from './feedback';
import { Skeleton } from './skeleton';
import { Checkbox } from './selection';
import { Button, IconButton, type ButtonVariant } from './controls';
import { activeIn, moveFold, moveRows, newFold, settleFold, type FoldRun } from './elapsed';
import { INERT } from './inert';
import { NumberField } from './number';
import { MinusIcon, PlusIcon } from './icons';
import { Popover } from './overlays';
import type { Placement } from '@satin-glass/core';
import { useLocaleOf, useMessages, useWordLang } from './messages';
import { languageOf } from './words';
import { CopyStatus, focusIn, type CopyState } from './copy';
import { cellText, field, headerTextOf, isEmpty, meterAmount, meterNumber, meterShare, record, shownColumns, shownValue, eachRow, groupRows, sortRows, valueText } from './table-text';
import { dirOf, drag, holdsFocus, isFocused } from '@satin-glass/core';
export { tableToCSV, type TableCSVOptions } from './table-text';

/** a sort's direction: ascending or descending */
export type SortDir = 'asc' | 'desc';
/** how a DataTable is sorted: the column's `key` and the direction, or null for the rows' own order */
export type SortState = { key: string; dir: SortDir } | null;

/** one column of a DataTable (its `columns`), for rows of type T */
export type Column<T> = {
  /** identifies the column (sorting, hiding, React keys); also the row field shown when there is no `render` */
  key: string;
  /** the column's title in the header */
  header: ReactNode;
  /** second header line: units, sample size… */
  subheader?: ReactNode;
  /** what the column means (shown on hover / focus of the header) */
  description?: ReactNode;
  /** consecutive columns with the same group share a header above them */
  group?: string;
  /** the column's starting width, unless the table's `columnWidths` has one for it: px (default 120), or 'auto' to fit its widest content on one line plus the cell's
      padding. 'auto' measures the header (title, second line and sort arrow), every row passed in and the summary
      rows; header groups, `groupBy`'s headings, rows not shown (under a closed row or in a folded group), the empty state and
      loading placeholders are left out. An 'auto' column follows its
      content as rows change or are folded away, narrowing when the widest cell is removed or shortened. Any shown 'auto' column turns
      off row virtualisation, so every row is drawn; for thousands of rows with `maxHeight`, set px widths. The table
      is at least as wide as its columns and scrolls sideways when its container is narrower. When the container is
      wider, the columns share the room left over in proportion to their widths, or, if any shown column sets
      `grow`, only the growing columns widen. Server-rendered 'auto' columns are already sized on the first paint;
      the room left over is shared, and sticky columns' offsets are applied, once the page's scripts run */
  width?: number | 'auto';
  /** this column's share of the room left over when the table is wider than its columns: when any shown column has
      a positive, finite `grow`, only those columns widen, in proportion to their `grow` values; the others keep
      their widths (default 0). An 'auto' column grows from its content width */
  grow?: number;
  /** lets the reader resize this column by dragging its end edge in the header (default false). Pressing the grip there
      opens a panel with the width in px, step buttons and a button that resets every width. From the keyboard, the
      grip takes the focus itself when it is the header's only control; otherwise F2 on the header goes in to its
      controls, and Tab to the grip. The changed widths are the table's `columnWidths` */
  resizable?: boolean;
  /** the narrowest a `resizable` column can be made, in px (default 64, never below 60). It limits the
      reader only: the column's own `width`, or one given in `columnWidths`, may be narrower */
  minWidth?: number;
  /** the cell's text wraps onto more lines (breaking long IDs and JSON too) and the row grows to fit; any shown
      column that wraps turns off row virtualisation, so every row is drawn (default false: one line, cut with an
      ellipsis). Summary rows stay on one line. An 'auto' column widens to fit its content on one line, so `wrap` has
      no effect; set a px width to keep the column narrow and wrap long text. A `meter` column stays on one line too,
      and does not turn off virtualisation */
  wrap?: boolean;
  /** where the content sits; numbers usually go at the end, in tabular figures (default 'start', or 'end' for a
      `meter` column) */
  align?: 'start' | 'center' | 'end';
  /** the header as plain text, for CSV, copying and what is announced about the column (default: `header` when it
      is text, else `key`); include the visible header's words */
  headerText?: string;
  /** the cell as plain text for CSV and copying, or a number written as it is (default: the row's field `key`, with
      dates in ISO 8601; for a `meter` column, its `format` and `secondary` text joined by a space). A column with
      `render` and no `textValue` gives an empty field, so a cell that hides its raw value does not leak it */
  textValue?: (row: T, ctx: { pinned: boolean; locale: string }) => string | number;
  /** the header becomes a button that sorts by this column (ascending, descending, off) */
  sortable?: boolean;
  /** first direction when sorting by this column (numbers where higher is better: 'desc') */
  firstSort?: SortDir;
  /** value to sort by (default: `row[key]`, or a `meter` column's amount) */
  value?: (row: T) => unknown;
  /** the cell's content (default: `row[key]`, a date written as the locale writes it in the device's time zone, with
      its time unless it is midnight (a convention: give `render` to always or never show the time), and true or false
      as text; a server-rendered date is written once the page is hydrated). A cell with a single control hands it the
      focus; one with several, or with a field, is entered with F2 (or Enter, without `onRowClick`) and left with
      Escape. In a table that draws only the rows in sight, what is taller than the row is cut. `index` counts from 0
      within the page, whatever `rowOffset` is; `pinned` is true in a summary row */
  render?: (row: T, ctx: { index: number; selected: boolean; pinned: boolean }) => ReactNode;
  /** stays in view when the table scrolls sideways (leading columns only) */
  sticky?: boolean;
  /** can be hidden from a ColumnChooser (default: yes, except sticky columns — they say which row is which) */
  hideable?: boolean;
  /** `data-*` attributes for the column's checkbox in a ColumnChooser, such as a test's hook; not for its cells */
  chooserDataAttributes?: DataAttributes;
  /** shows each row's amount as a short, decorative bar before its number, with optional short text after it (a
      difference from a baseline, say), on one line in slots that line up across the rows. The column sits at
      the end unless `align` is set; `wrap` has no effect on it, and a meter never turns off virtualisation.
      In a fixed-width (px) column the number's slot is 4em and the secondary text's 5em, whatever the column's
      width: a longer number is truncated with an ellipsis even in a wide column (use width 'auto', or a shorter
      `format`). When the column is too narrow, the secondary text is truncated first, then the bar narrows and goes,
      then the number is truncated; at the default 120 px the secondary text can be hidden entirely. With width 'auto'
      the column fits the number and, when `secondary` is given, the secondary text in full, in two equal slots, at
      the cost of a wider column (the table may scroll sideways) and of virtualisation, which any 'auto' column turns
      off for the whole table.
      A missing amount, and a summary row, leave the bar's space blank; an amount at `min` draws an empty track.
      Rows sort by the bar's amount unless `value` is given. Copying to the clipboard and CSV give the number's text
      and the secondary text joined by a space, in full however the cell is truncated; with `render`, they need
      `textValue` */
  meter?: ColumnMeter<T>;
};

/** what a meter column's `format` and `secondary` are given: whether the row is a summary row, and the table's
    locale (or `tableToCSV`'s) */
export type ColumnMeterContext = {
  /** true in a summary row (`pinnedRows`) */
  pinned: boolean;
  /** the table's BCP 47 locale, or the one given to `tableToCSV` */
  locale: string;
};

/** a column's `meter` option: a bar for each row's amount, the number, and optional short text after it */
export type ColumnMeter<T> = {
  /** the row's amount, which the bar shows and the column sorts by (default: the row's field `key`). Only a finite
      number counts: anything else leaves the bar's space empty and sorts last in both directions */
  value?: (row: T) => number | null | undefined;
  /** the amount for an empty bar (default 0) */
  min?: number;
  /** the amount for a full bar (default: the largest finite amount across all `rows`, including those a virtualised
      table has not drawn, but not `pinnedRows`). Set it to keep the scale when the rows are filtered or paged.
      Amounts are clamped to the range; when `max` is not above `min`, every bar is empty. A non-finite value is as
      if left out */
  max?: number;
  /** the bar's colour, or a function returning each row's colour (default 'neutral'); say in words what a colour
      means */
  tone?: Tone | ((row: T) => Tone);
  /** the bar's preferred width in px (default 40), not the column's (that is the column's `width`); in a narrow
      fixed-width (px) column the bar narrows, and goes below 12 px (unless it is set shorter), before the number is
      truncated */
  width?: number;
  /** the primary text (usually the formatted number), shown, copied and written to CSV (default: the row's field
      `key`, as text); a row can show a status here while its amount is missing. A number that is not finite gives
      no text, on screen and in copies alike. A column with `render` shows that instead, and copies and writes only
      its `textValue` (nothing without one), as any column with `render`; `textValue` also wins over this. Keep it
      pure: copying and CSV also call it for rows a virtualised table has not drawn */
  format?: (row: T, ctx: ColumnMeterContext) => string | number | null | undefined;
  /** short text after the number, in the secondary text colour (e.g. a difference from a baseline, "+85 s"), also
      copied and written to CSV; null, undefined or a number that is not finite leaves its slot empty. Its slot is
      kept in every row once this is given, and it is the first part truncated in a narrow column (still read by
      screen readers, and copied in full). Keep it pure */
  secondary?: (row: T, ctx: ColumnMeterContext) => string | number | null | undefined;
};

/* (#808) the fields that can key a row: declared and always there (`{} extends Pick<T, K>` is true of an optional field
   and of an index signature, a pattern's included), and text or a number; of a union of row types, those that are so in
   each. Rows typed `any` take any name */
type KeyField<T> = 0 extends 1 & T ? string : keyof { [K in keyof T as {} extends Pick<T, K> ? never : T[K] extends string | number ? K : never]: K } & string;

export type DataTableProps<T> = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'tabIndex' | 'aria-busy'> & {
  /** the rows, in the order shown when nothing is sorted */
  rows: readonly T[];
  /** the columns, left to right */
  columns: readonly Column<T>[];
  /** keys of columns not shown (a ColumnChooser edits this); a hidden sorted column stops sorting */
  hiddenColumns?: readonly string[];
  /** a stable key per row, unique across rows (selection and focus follow it through sorting and filtering): a function,
      or the name of a field that every row has, whose value is text or a number (numbers are converted to text, so
      `selected` has '7' for 7). A field name can be passed from a React Server Component; a function cannot */
  rowKey: ((row: T) => string) | KeyField<T>;
  /** names the table for assistive technology */
  'aria-label': string;
  /** the ids of elements that describe the table, read after its name: set on the grid itself, not on the box that
      scrolls around it */
  'aria-describedby'?: string;
  /** widths over the columns' own, in px by column `key` (controlled; use with `onColumnWidthsChange`). Store the map
      to restore a reader's widths. A width here wins over the column's `width`, 'auto' included. While any shown
      column has one, no column takes a share of the room left over, `grow` or not: the other columns keep their own
      widths, and a wider table leaves empty space at the end. A hidden column's width is kept until it is shown.
      Leave a key out to give the column its own width back. While they leave less than 64 px of the table beside them,
      frozen (`sticky`) columns scroll with the others. A value that is not a positive, finite number is
      ignored */
  columnWidths?: Record<string, number>;
  /** the widths set at first when uncontrolled (default none) */
  defaultColumnWidths?: Record<string, number>;
  /** called with the whole map when a drag of a `resizable` column ends, and on each change in its panel. The first
      resize also records the columns that had a share of the room left over, at their drawn widths, so that no other
      column moves. Resetting gives an empty map */
  onColumnWidthsChange?: (widths: Record<string, number>) => void;
  /** the sorted column and direction, or null (controlled; use with `onSortChange`) */
  sort?: SortState;
  /** the starting sort when uncontrolled */
  defaultSort?: SortState;
  /** called with the new sort when a header is pressed */
  onSortChange?: (s: SortState) => void;
  /** rows are already sorted (by a server): only report sort changes */
  manualSort?: boolean;
  /** a checkbox column for choosing rows (Shift-click for a range, Space, Ctrl/Cmd+A) */
  selectable?: boolean;
  /** keys of the chosen rows (controlled; use with `onSelectedChange`) */
  selected?: readonly string[];
  /** the keys chosen at first when uncontrolled */
  defaultSelected?: readonly string[];
  /** called with the chosen keys whenever they change */
  onSelectedChange?: (keys: string[]) => void;
  /** vertical lines between columns: where the header group changes, or between every column (default none) */
  columnLines?: 'none' | 'groups' | 'all';
  /** summary rows above the data; not sorted, not selectable */
  pinnedRows?: readonly T[];
  /** row height for repeated rows: 44 px regular, 36 px compact (the minimum height when a column wraps) */
  density?: 'compact' | 'regular';
  /** the table scrolls inside this height (sticky header; beyond ~80 rows only the rows in sight are drawn, unless
      a shown column wraps or has width 'auto') */
  maxHeight?: number | string;
  /** shows skeleton rows when there are none yet, or dims the rows with a progress line over them */
  loading?: boolean;
  /** what to show when there are no rows (an EmptyState, usually) */
  empty?: ReactNode;
  /** makes rows actionable: called on a click or on Enter on a cell of the row (Enter on a control in it is the
      control's); with `onRowClick` set, F2 rather than Enter goes into a cell with several controls or a field */
  onRowClick?: (row: T) => void;
  /** total rows on the server (for screen readers when paging). With `childRows` or `groupBy`, the total is given as
      not known (-1): how many rows are open on the other pages, or headings there, cannot be told */
  rowCount?: number;
  /** how many rows come before the first of `rows` on the server, so screen readers are told each row's position among
      all the rows: 20 for the second page of 20 (default 0). Give the offset of the rows shown now, not of a page still
      loading. The positions are right only when `rows` is a slice in the server's order: sort and filter before slicing,
      with `manualSort` when the server sorts. Used only with `rowCount`; with `childRows` or `groupBy`, positions are
      counted within the page. A value that is not a non-negative whole number, or that puts the last row past
      `rowCount`, counts as 0 */
  rowOffset?: number;
  /** what a row opens to show: any content, across the table under the row. When set, the table adds a column of buttons
      that open and close the rows, frozen before the first column (pressing the row itself opens nothing). The content
      wraps in the table's visible width and stays in view as the columns scroll. Called only for rows that are open;
      copying and CSV leave it out. In a table that draws only the rows in sight, an open row's content is mounted anew
      when it is scrolled back to: keep what must last in the app. From the keyboard, an open row's content is one stop
      for the arrow keys: F2 or Enter moves into its controls, and Escape or F2 comes back out */
  renderDetail?: (row: T) => ReactNode;
  /** whether a row can be opened (default: every row when `renderDetail` is set; never a summary row). Keep it fast: it
      is called for each row drawn */
  canExpand?: (row: T) => boolean;
  /** keys of the open rows (controlled; use with `onExpandedChange`). Keys for rows that are missing or cannot open are
      kept; a row opens once it is present and can open */
  expanded?: readonly string[];
  /** keys of the rows open at first when uncontrolled (default none) */
  defaultExpanded?: readonly string[];
  /** called with the keys of the open rows when a button is pressed; the row just opened comes last. For one open row at
      a time, keep only the last key: `setExpanded(keys.slice(-1))` */
  onExpandedChange?: (keys: string[]) => void;
  /** the rows under a row, of the same type and columns, to any depth (a run and its steps); undefined or an empty array: none.
      When set, a row that has some gets a button before the content of its first shown column, and opens to show them, indented a
      level; Enter on that cell opens and closes it too. Sorting orders the rows under each row among themselves. Choosing a
      row chooses only that row; the header's checkbox and Ctrl/Cmd+A choose the rows shown, and rows chosen stay chosen
      when the row above them closes. Keep it pure, and
      `rowKey` unique among all the rows; for a large table give the same function at each render, as every row is read anew for another; filter here as well as in `rows` */
  childRows?: (row: T) => readonly T[] | undefined;
  /** keys of the rows whose `childRows` are shown (controlled; use with `onOpenRowsChange`); `expanded` is for
      `renderDetail`. Keys of rows that are missing or have none are kept */
  openRows?: readonly string[];
  /** keys of the rows whose `childRows` are shown at first when uncontrolled (default none) */
  defaultOpenRows?: readonly string[];
  /** called with the keys of the open rows when a row is opened or closed */
  onOpenRowsChange?: (keys: string[]) => void;
  /** the key of the group a row is in, or undefined for none ('' is a key like any other). When set, each group's rows come
      together under a heading with its name and the number of its rows. A button there folds and opens the group, as Enter
      on the heading does. Rows in no group come first, then the groups in the order their first rows appear in `rows`; sorting orders the
      rows within each group. Called only for `rows`: `childRows` stay with their row. Headings cannot be chosen, and the
      header's checkbox and Ctrl/Cmd+A leave out the rows of folded groups. Keep it pure, and for a large table give the
      same function at each render. With `rows` paged by a server, the groups are those of the page, and the number of
      rows is left out when `rowCount` is set */
  groupBy?: (row: T) => string | undefined;
  /** a group's name in its heading, given the group's key and its rows in the order of `rows`, folded or not (default: the
      key, or "Unnamed group" for a blank one). It can hold a total, or a link: F2 on the heading goes into its controls. A
      name with no text needs `labels.group` */
  groupLabel?: (key: string, rows: readonly T[]) => ReactNode;
  /** keys of the folded groups (controlled; use with `onCollapsedGroupsChange`). Keys of groups with no rows now are kept */
  collapsedGroups?: readonly string[];
  /** keys of the groups folded at first when uncontrolled (default none: every group is open) */
  defaultCollapsedGroups?: readonly string[];
  /** called with the keys of the folded groups when a group is folded or opened; the one just folded comes last */
  onCollapsedGroupsChange?: (keys: string[]) => void;
  /** per-row state for `rows` (not `pinnedRows`): `muted` dims the row's text (e.g. too few samples); `highlighted`
   * marks it with a tint and a bar at the start of its first data cell (e.g. a row that changed). Selection keeps its
   * own tint over a highlighted row while the bar stays. Neither state is announced: say what it means in a cell
   * too, in words ("Changed") */
  rowState?: (row: T) => { muted?: boolean; highlighted?: boolean } | undefined;
  /** BCP 47 locale for the default text sort and the words the table writes (default: the ThemeProvider's `locale`,
      else 'en-US') */
  locale?: string;
  /** Ctrl/Cmd+C (and the browser's Copy command) copies the selected rows, or the focused row when none are
      selected, as tab-separated text without a header, the visible columns in order, and announces how many were
      copied. A text selection or a field being edited keeps its own copy behaviour (default: false) */
  copyable?: boolean;
  /** words of its own over the locale's built-in ones. `selectRow(row)` is a row checkbox's whole name; blank or
      undefined gives the built-in one, "Select row" with the row's header cell ("Select row Alice"; Korean puts the
      cell first). Give it when the first column shown does not tell the rows apart. In the same way, `detail(row)`
      is the whole name of the button that opens a row ("Details for Alice"), and `childRows(row)` of the one that shows
      the rows under it ("Rows under Alice"); `group(key)` of the one that folds a group (default: the heading's text) */
  labels?: { selectAll?: string; selectRow?: (row: T) => string | undefined; detail?: (row: T) => string | undefined; childRows?: (row: T) => string | undefined; group?: (key: string) => string | undefined; empty?: string; sortedAsc?: string; sortedDesc?: string; copied?: (count: number) => string };
  className?: string; style?: CSSProperties;
};

const ROW_H = { compact: 36, regular: 44 };
const SEL_W = 44, DEFAULT_W = 120, MIN_W = 64, FLOOR_W = 60, WIDTH_STEP = 16, OVERSCAN = 8, VIRTUAL_FROM = 80, FLING_SETTLE = 120, DETAIL_H = 160;
const FOCUSABLE = 'a[href], button:not([disabled]), details > summary:first-child, input:not([disabled]), select, textarea, [tabindex], [contenteditable]:not([contenteditable="false"])';
/* (#600) what keeps the arrow keys (and typing) for itself: a field, a slider or spin button, an editor, or a group
   that moves its own focus; a cell holding one is gone into rather than handing it the focus. The groups' items count
   as one stop when Tab goes round a cell */
const COMPOSITE = '[role=radiogroup], [role=toolbar], [role=tablist], [role=listbox], [role=menu], [role=menubar], [role=tree]';
const KEEPS_KEYS = ['input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=reset]):not([type=image])', 'textarea', 'select',
  '[role=slider]', '[role=spinbutton]', '[role=combobox]', '[role=textbox]', '[role=searchbox]', '[contenteditable]:not([contenteditable="false"])', COMPOSITE].join(', ');
/* controls inside cells that are still in the tab order */
/* a group's own box, in a cell, with no tabindex of its own (restop) */
const UNSTOPPED = 'data-sg-table-unstopped';
/* a cell of the grid (an app's own control in a cell may carry `data-r` too: it is not one) */
const CELL = 'td[data-r], th[data-r]';
/* a grid, or one whose rows have rows under them (#715) */
const GRID = '[role="grid"], [role="treegrid"]';
const GROUP_BOXES = COMPOSITE.split(', ').map((s) => `[data-r] ${s}:not([tabindex])`).join(', ');
const INNER_TABBABLE = ['a[href]', 'button', 'details > summary:first-child', 'input', 'select', 'textarea', '[tabindex]', '[contenteditable]:not([contenteditable="false"])'].map((s) => `[data-r] ${s}:not([tabindex="-1"])`).join(', ');

/* (#378) columns of width 'auto'. With one shown, the table lays itself out (data.css, .sg-table--auto: table-layout
   auto, as wide as its columns' content on one line), so the first paint, on the server too, is content-sized. What
   the browser does not do as the other tables do is share the room left over: this does it, and places the sticky
   columns. Per column of the colgroup (the checkbox column too): `auto` (sized by its content), `base` (px, for the
   others), `weight` (its share of the room: a grow share, or null to share in proportion to its width), `sticky` (a
   leading frozen column) */
type AutoSpec = { auto: boolean[]; base: number[]; weight: (number | null)[]; sticky: boolean[]; held: boolean };
const NO_SPEC: AutoSpec = { auto: [], base: [], weight: [], sticky: [], held: false };
/* ResizeObservers on the box (the room: its content width) and on the leaf header cells (their border boxes:
   fractional, and changed by the padding written below), and no layout read of their own. An 'auto' column's header
   cell is observed by its content box as well: a change of content and a change of share that leave the border box as
   it was (the column widening by as much as its share shrinks, in one frame) still report it, with both boxes measured
   in that layout. A column's width is its base
   (its content's, or its px) plus its share of the room in whole pixels (--_tbl-g<n> on the table: an 'auto' column's
   cells take it as padding, a px column in its <col> and its cells' max-width). An 'auto' column's base is the width
   last measured less the share in effect when it was measured, so it is the same however the room, the rows or the
   options went, and a column narrows again when its widest content leaves. Bases are kept in hundredths of a pixel,
   and one within a hundredth or two of the last is the last: engines measure in fractions of their own (1/60 or 1/64
   px, as floats), and a share's whole pixel must not flip back and forth on such a difference. Shares are written in
   the next frame, not in the callback: a write there resizes the cells and can resize the box (a heading wrapping
   anew), which observers (this table's, or an app's on a box around it) could then only report a frame later, as an
   error. Options that change over the same cells are shared again from the widths last measured: other grow in the
   next frame too, the last ones counting; px widths and columns made 'auto' or px, which change the layout in their
   commit, in the layout effect, before that paint (no layout read, and nothing yet for an observer to report: a new
   setup would start from no shares and paint the table without its room for a frame). Sticky offsets
   (--_tbl-l<n>) and the frozen columns' width (--_stick-w, the box's scroll padding) resize nothing: they are written
   from the widths measured, as they come, and all of them on the first report after each setup (whatever an earlier
   setup left on the box). React renders every one of these at its starting value (0px, `initial`: unset, so the
   cell's fallback holds), so an 'auto' table inside another's cell does not take the outer one's; the observed key
   holds which columns are sticky, so React writing those values anew comes with a new setup */
function useAutoWidths(on: boolean, observed: string, spec: AutoSpec, box: RefObject<HTMLDivElement | null>, head: RefObject<HTMLTableSectionElement | null>) {
  const specRef = useLatest(spec);
  const run = useRef<(() => void) | null>(null);
  useIsoLayoutEffect(() => {
    const b = box.current, h = head.current, t = h?.parentElement;
    if (!on || !b || !h || !t || typeof ResizeObserver === 'undefined') return;
    const cells = new Map<Element, number>();
    h.querySelectorAll<HTMLElement>('th[data-c]').forEach((th) => cells.set(th, Number(th.dataset.c)));
    const n = cells.size;
    /* per column: the width last measured, the share in effect then, whether the column was 'auto' then, the share
       written since, the content's base (hundredths) */
    const widths: number[] = Array(n).fill(NaN), measuredWith: number[] = Array(n).fill(0), applied: number[] = Array(n).fill(0);
    const asAuto: boolean[] = Array(n).fill(false), kept: number[] = Array(n).fill(NaN);
    /* the values on the table, starting from those React rendered */
    const start = new Map<string, string>();
    for (let i = 0; i < n; i++) { start.set(`--_tbl-g${i}`, '0px'); if (specRef.current.sticky[i]) start.set(`--_tbl-l${i}`, 'initial'); }
    /* what this setup wrote (nothing yet: its first report writes every offset, and the frozen columns' width) */
    const vars = new Map<string, string>();
    let room = NaN, stickW: string | null = null, raf = 0;
    const put = (name: string, v: string) => { if (vars.get(name) !== v) { vars.set(name, v); t.style.setProperty(name, v); } };
    const shares = () => {
      const s = specRef.current;
      if (s.auto.length !== n || !(room >= 0) || widths.some((w) => Number.isNaN(w))) return null;
      const bases = widths.map((w, i) => {
        if (!s.auto[i]) return Math.round(s.base[i] * 100);
        /* a column made 'auto' since it was measured: its content's base when it was last 'auto', else its px width,
           until the observer reports it */
        if (!asAuto[i]) return Number.isNaN(kept[i]) ? Math.round((w - measuredWith[i]) * 100) : kept[i];
        const x = Math.round((w - measuredWith[i]) * 100);
        if (!(Math.abs(x - kept[i]) <= 2)) kept[i] = x;
        return kept[i];
      });
      if (bases.some((x) => !(x >= 0))) return null;
      /* in whole hundredths, so the sum and the pixels left are exact */
      const total = Math.max(0, Math.floor((room * 100 - bases.reduce((a, x) => a + x, 0)) / 100));
      const wt = bases.map((x, i) => s.weight[i] ?? x), W = wt.reduce((a, x) => a + x, 0);
      const raw = wt.map((x) => (W > 0 ? (total * x) / W : 0)), out = raw.map(Math.floor);
      /* whole pixels; what the rounding left goes one pixel at a time to the largest fractions, the first column first
         on a tie */
      let left = total - out.reduce((a, x) => a + x, 0);
      raw.map((x, i) => [x - out[i], i]).filter(([, i]) => wt[i] > 0).sort((a, z) => z[0] - a[0] || a[1] - z[1])
        .forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
      return out;
    };
    const write = () => shares()?.forEach((x, i) => { if (x !== applied[i]) { applied[i] = x; put(`--_tbl-g${i}`, `${x}px`); } });
    const update = () => {
      if (widths.some((w) => Number.isNaN(w))) return;
      const s = specRef.current;
      let acc = 0;
      for (let i = 0; i < n && s.sticky[i]; i++) { put(`--_tbl-l${i}`, `${acc}px`); acc += widths[i]; }
      if (stickW !== `${acc}px`) { stickW = `${acc}px`; b.style.setProperty('--_stick-w', stickW); }
      const next = shares();
      if (next && !raf && next.some((x, i) => x !== applied[i])) raf = requestAnimationFrame(() => { raf = 0; write(); });
    };
    const measure = (entries: ResizeObserverEntry[]) => {
      for (const e of entries) {
        if (e.target === b) { room = Math.floor(e.contentRect.width); continue; }
        const i = cells.get(e.target);
        if (i !== undefined) { widths[i] = e.borderBoxSize?.[0]?.inlineSize ?? (e.target as HTMLElement).offsetWidth; measuredWith[i] = applied[i]; asAuto[i] = !!specRef.current.auto[i]; }
      }
      update();
    };
    const ro = new ResizeObserver(measure), content = new ResizeObserver(measure);
    ro.observe(b);
    cells.forEach((_, th) => ro.observe(th, { box: 'border-box' }));
    /* the content boxes of the cells of the columns 'auto' now */
    const byContent = new Set<Element>();
    const watch = () => cells.forEach((i, th) => {
      const want = !!specRef.current.auto[i];
      if (want === byContent.has(th)) return;
      if (want) { byContent.add(th); content.observe(th); } else { byContent.delete(th); content.unobserve(th); }
    });
    watch();
    /* other options over the same cells. Columns made 'auto' or px change the layout in this commit (an 'auto' column
       loses its <col> width, a px one gains it): their shares are written before this paint, from the widths last
       measured. Anything else (grow, other px widths) moves only the shares, in the next frame like the observer's: a
       px width can change with the box in one commit, and shares from the old box's width would overflow the new */
    /* (#32) nor may widths set by the reader wait a frame: the edge is under the hand, and the box has not changed */
    const shape = (s: AutoSpec) => JSON.stringify([s.auto, s.held && s.base]);
    let laid = shape(specRef.current);
    run.current = () => {
      watch();
      const now = shape(specRef.current);
      if (now !== laid) { laid = now; write(); }
      update();
    };
    /* back to the starting values for the next columns; a table no longer 'auto' has had them taken off, and its own
       --_stick-w written, by React (an 'auto' table starts from a unitless 0, never the same text as a fixed table's
       px, so React always writes it over what was measured here) */
    return () => {
      ro.disconnect(); content.disconnect(); cancelAnimationFrame(raf); run.current = null;
      if (b.classList.contains('sg-table--auto')) vars.forEach((v, k) => { if (start.get(k) !== v) t.style.setProperty(k, start.get(k) ?? ''); });
    };
  }, [on, observed]);
  /* other widths, shares, 'auto' columns or frozen columns over the same header cells: shared again from the widths
     last measured (no layout read; the observer follows if the cells' widths change) */
  const sig = JSON.stringify(spec);
  useIsoLayoutEffect(() => { run.current?.(); }, [sig]);
}

/* ---- (#31) rows that open */
const NO_KEYS: string[] = [];
const NONE_OPEN: { at: number[]; keys: Set<string> } = { at: [], keys: new Set() };
/* the row of an open row's detail in the grid: its row's place and a half (`data-r="12.5"`), so that every other row keeps
   the place it has with nothing open, and the row it belongs to is the whole part of it */
const isDetail = (r: number) => r > 0 && r % 1 !== 0;
const DETAIL_CELL = 'sg-table__detail-cell', BAND_CELL = 'sg-table__band-cell';
/* whose detail a cell is, by table and row key: known still once the cell is out of the page */
const detailOf = new WeakMap<Element, { grid: Element | null; key: string }>();
/* the rows' places in px with some of them open: every row `rowH` high, and after those at `at` (ascending) a detail of
   its own height. `top` is where row i starts, `row` which row or its detail is at y; `rows(i)` counts the details above i */
type Geometry = { top: (i: number) => number; row: (y: number) => number; above: (i: number) => number };
function geometry(at: number[], height: (j: number) => number, rowH: number): Geometry {
  const sum = [0];
  at.forEach((_, j) => sum.push(sum[j] + height(j)));
  /* how many of `at` satisfy `ok`, which holds for the first ones only */
  const count = (ok: (j: number) => boolean) => { let lo = 0, hi = at.length; while (lo < hi) { const m = (lo + hi) >> 1; if (ok(m)) lo = m + 1; else hi = m; } return lo; };
  const above = (i: number) => count((j) => at[j] < i);
  return {
    above, top: (i) => i * rowH + sum[above(i)],
    row: (y) => {
      const n = count((j) => at[j] * rowH + sum[j] <= y);
      if (!n) return Math.floor(y / rowH);
      const end = (at[n - 1] + 1) * rowH + sum[n];
      return y < end ? at[n - 1] : at[n - 1] + 1 + Math.floor((y - end) / rowH);
    },
  };
}
/* a control that comes into what an app gave (a detail, a group's name) later, or becomes one or takes a tab stop (loaded,
   or by the content's own state), with no render of the table's. The table's answer is a tabindex of -1, which is no news
   the next time */
function useControlsIn(el: RefObject<HTMLElement | null>, onChange: () => void) {
  const said = useLatest(onChange);
  useEffect(() => {
    const c = el.current;
    if (!c || typeof MutationObserver === 'undefined') return;
    const mo = new MutationObserver(() => said.current());
    mo.observe(c, { childList: true, subtree: true, attributes: true, attributeFilter: ['tabindex', 'href', 'disabled', 'contenteditable', 'hidden', 'inert'] });
    return () => mo.disconnect();
  }, []);
}
/* a group's name in its heading. A link in a name too long for the row is scrolled to within it, clear of the number */
function GroupLabel({ id, children, onChange }: { id: string; children: ReactNode; onChange: () => void }) {
  const el = useRef<HTMLSpanElement>(null);
  useControlsIn(el, onChange);
  return <span ref={el} className="sg-table__band-label" id={id} onBlur={(e) => { e.currentTarget.scrollLeft = 0; }}>{children}</span>;
}
/* an open row's detail. `move`: it was just opened or closed by itself, in sight, and folds as the Accordion's sections do
   (useFold's motion; the chevron is the button's, in the row above). It says its content's height as it changes, and
   when a motion has ended. Closed by the app while the reader was in it, it lets the focus go to the button first */
type DetailRowProps = {
  rowKey: string;
  open: boolean; move: boolean; r: number; index: number; span: number; id: string; children: ReactNode;
  /** its height is wanted before the first paint: rows are placed by it */
  now: boolean;
  onHeight: (h: number, drawn?: boolean) => void; onEnd: () => void; button: () => HTMLElement | null;
  /** gives the focus to the row's button, in sight; and takes a control that came into the content out of the tab order */
  onLeave: () => void; onChange: () => void;
};
function DetailRow({ rowKey, open, move, r, index, span, id, children, now, onHeight, onEnd, button, onLeave, onChange }: DetailRowProps) {
  const row = useRef<HTMLTableRowElement>(null), fold = useRef<HTMLDivElement>(null), content = useRef<HTMLDivElement>(null);
  const run = useRef<(FoldRun & { open: boolean }) | null>(null), said = useLatest({ onHeight, onEnd, onLeave });
  /* closing, it shows what it showed: the row may have no more to show */
  const kept = useRef<ReactNode>(null);
  useIsoLayoutEffect(() => { if (open) kept.current = children; const tr = row.current; if (tr) detailOf.set(tr.cells[0], { grid: tr.closest('table'), key: rowKey }); });
  /* what in it has the focus, also in a popover opened from it (React sends that here from its portal) */
  const inside = useRef<EventTarget | null>(null);
  const [shut, setShut] = useState(false);
  /* opened just now: its content fades in under reduced motion (data.css); one scrolled to or loaded open does not */
  const [entered] = useState(move);
  useIsoLayoutEffect(() => {
    const tr = row.current!, f = fold.current!, c = content.current!;
    const at = activeIn(tr);
    const away = !open && !!at && !tr.contains(at) && inside.current === at;
    if (!open && at && (away || tr.contains(at))) said.current.onLeave();
    setShut(!open);
    const first = !run.current;
    if (first) run.current = { ...newFold(tr, open), open: false };
    const r = run.current!;
    if (r.open === open) {
      if (move && !r.stop) said.current.onEnd();
      /* its rows changed places, or many changed at once, while it moved: it is where it was going */
      if (!move && r.stop) settleFold(r);
      return;
    }
    r.open = open;
    const end = () => said.current.onEnd();
    /* in sight of the reader: of the box, and of the window */
    const y = (tr.previousElementSibling ?? tr).getBoundingClientRect(), b = tr.closest('.sg-table')!.getBoundingClientRect();
    const seen = y.bottom > Math.max(b.top, 0) && y.bottom < Math.min(b.bottom, innerHeight) + 1;
    /* closed with the focus in a popover of its own: gone at once, and the popover with it */
    if (!move || !seen || away) { r.s.target = r.P.target = open ? 1 : 0; settleFold(r); if (move) end(); return; }
    const chev = button()?.querySelector<SVGElement>('svg');
    moveFold(r, tr, f, c, open, chev ? (share) => { chev.style.transform = share === null ? '' : `scaleX(var(--_sg-flip, 1)) rotate(${(share * 90).toFixed(2)}deg)`; } : undefined, end);
  }, [open, move]);
  useIsoLayoutEffect(() => () => { if (run.current) settleFold(run.current); }, []);
  useIsoLayoutEffect(() => {
    const c = content.current;
    if (c && now) said.current.onHeight(c.offsetHeight);
    if (!c || typeof ResizeObserver === 'undefined') return;
    /* the layout's height, whatever the motion's scale */
    const ro = new ResizeObserver(([e]) => said.current.onHeight(e.borderBoxSize?.[0]?.blockSize ?? c.offsetHeight, true));
    ro.observe(c, { box: 'border-box' });
    return () => ro.disconnect();
  }, []);
  useControlsIn(content, onChange);
  return (
    <tr ref={row} onFocus={(e) => { inside.current = e.target; }} className="sg-table__detail" aria-rowindex={shut ? undefined : index} aria-hidden={shut || undefined} data-enter={entered || undefined}>
      <td colSpan={span} className={DETAIL_CELL} id={id} data-r={r} data-c={0} tabIndex={-1}>
        <div className="sg-table__detail-view">
          <div ref={fold} className="sg-table__detail-fold" inert={shut ? INERT : undefined}>
            <div ref={content} className="sg-table__detail-content">{open ? children : kept.current}</div>
          </div>
        </div>
      </td>
    </tr>
  );
}

/* development only (#825). A column whose field no row has is not one of them: an optional field left empty looks the same.
   Rows under a closed row or in a folded group are read once they open: the app's `childRows` is not called before */
const useTableWarnings = DEV ? (label: unknown, rowKeys: readonly string[], pinnedKeys: readonly string[], columns: readonly { key: string }[]) => {
  /* a summary row may share the key of a row, not of another summary row */
  const row = useMemo(() => repeated(rowKeys), [rowKeys]) ?? repeated(pinnedKeys), column = useMemo(() => repeated(columns.map((c) => c.key)), [columns]);
  useDevWarning('DataTable', 'no name', blank(label) && 'it has no `aria-label`: give it one that says what the rows are');
  useDevWarning('DataTable', 'repeated row key', row !== undefined && `two rows have the key "${row}"; \`rowKey\` must give each row its own, for the table to tell them apart`);
  useDevWarning('DataTable', 'repeated column key', column !== undefined && `two columns have the key "${column}"; give each its own, for the table to tell them apart as it sorts, resizes and hides them`);
} : () => {};

/* ---- (#715) rows under rows */
/* a group's heading: a line of its own among the rows, never given to the app as one. `line` is its key among the rows' own,
   set apart from them by characters no key is written with: a group and a row may have the same key */
class Group<T> { constructor(public key: string, public rows: readonly T[], public line = `\0group\0${key}`) {} }
const isGroup = <T,>(x: T | Group<T>): x is Group<T> => x instanceof Group;
/* the rows shown, in order: per line its row (or a group's heading), key, level (from 1), place among its siblings and how many
   they are, whether it has rows under it and is open, the line of the row above it in the tree (-1: none), its indent in
   levels (a heading gives none) and its place among the rows alone, headings not counted */
type Lines<T> = { rows: (T | Group<T>)[]; keys: string[]; level: number[]; pos: number[]; size: number[]; kids: boolean[]; open: boolean[]; up: number[]; indent: number[]; nth: number[] };
function treeLines<T>(top: readonly (T | Group<T>)[], under: ((row: T) => readonly T[] | undefined) | undefined, keyOf: (row: T) => string, open: ReadonlySet<string>, folded: ReadonlySet<string>, order: (rows: readonly T[]) => readonly T[]): Lines<T> {
  const out: Lines<T> = { rows: [], keys: [], level: [], pos: [], size: [], kids: [], open: [], up: [], indent: [], nth: [] };
  const left: { rows: readonly (T | Group<T>)[]; i: number; up: number; indent: number }[] = [{ rows: top, i: 0, up: -1, indent: 0 }];
  let n = 0;
  for (let l = left[0]; l; l = left[left.length - 1]) {
    if (l.i === l.rows.length) { left.pop(); continue; }
    const row = l.rows[l.i++], group = isGroup(row), kids = group ? row.rows : under?.(row), has = !!kids?.length;
    const key = group ? row.line : keyOf(row), on = has && (group ? !folded.has(row.key) : open.has(key)), at = out.rows.push(row) - 1;
    out.keys.push(key); out.level.push(left.length); out.pos.push(l.i); out.size.push(l.rows.length); out.kids.push(has); out.open.push(on); out.up.push(l.up); out.indent.push(l.indent); out.nth.push(n);
    if (!group) n++;
    if (on) left.push({ rows: order(kids!), i: 0, up: at, indent: group ? 0 : l.indent + 1 });
  }
  return out;
}

/* one row opened or closed and nothing else changed: the lines that came or went are one run of lines under it. `at` is its
   line, `from` and `to` the run's, in the lines that have it */
function unfolded(was: string[], now: string[], lines: Lines<unknown>, before: Lines<unknown>): { at: number; open: boolean; from: number; to: number } | null {
  const open = now.length > was.length, long = open ? now : was, short = open ? was : now, by = long.length - short.length;
  if (!by) return null;
  let i = 0;
  while (i < short.length && long[i] === short[i]) i++;
  const l = open ? lines : before, o = open ? before : lines;
  if (!i || l.up[i] !== i - 1 || !l.open[i - 1] || o.open[i - 1]) return null;
  for (let j = i; j < i + by; j++) if (l.level[j] <= l.level[i - 1]) return null;
  for (let j = i; j < short.length; j++) if (long[j + by] !== short[j]) return null;
  return { at: i - 1, open, from: i, to: i + by };
}
/* whether two trees differ only in what is open: the same top rows in the same order, and the rows both show in one order */
function sameTree(a: { keys: string[]; lines: Lines<unknown> }, b: { keys: string[]; lines: Lines<unknown> }): boolean {
  const top = (x: typeof a) => x.keys.filter((_, i) => x.lines.level[i] === 1), t = top(a), u = top(b);
  if (t.length !== u.length || t.some((k, i) => k !== u[i])) return false;
  const at = new Map(b.keys.map((k, i) => [k, i]));
  let last = -1;
  return a.keys.every((k) => { const i = at.get(k); if (i === undefined) return true; const ok = i > last; last = i; return ok; });
}
/* the rows in motion: those under the row `key`, just opened or just closed. Closed, they are no longer lines; `gone` draws
   them (as many as could be in sight) until they have folded away, out of the grid and of reach */
type Unfold<T> = { key: string; open: boolean; gone: { row: T; key: string; index: number; nth: number; indent: number; kids: boolean; open: boolean }[]; count: number };

/* ---- (#32) resizing a column */
const NO_WIDTHS: Record<string, number> = {};
const widthIn = (w: Record<string, number>, k: string) => {
  const v = Object.prototype.hasOwnProperty.call(w, k) ? w[k] : undefined;
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
};
/* a resize in progress: every shown column's width as drawn when it began, in whole px (the table is laid out by them
   until it ends, so nothing but the dragged edge moves), the column dragged, and the room in the box */
type Live = { pins: Record<string, number>; key: string; room: number; edge: number; sign: number; shape: string };
/* `start` says whether the table takes the drag (one at a time); `drop` is for a grip taken away or hidden mid-drag. `by`
   is the drag itself: one the table has ended meanwhile (its columns changed) moves and reports nothing more, whatever
   other drag has begun */
type GripDrag = { start: (by: object) => boolean; move: (by: object, dx: number) => void; end: (by: object, cancelled: boolean) => void; drop: (by: object) => void; holds: (by: object) => boolean };
/* a header's grip: 24 px across the column's end edge (data.css), dragged by the shared gesture. A press that did not
   drag opens the width panel (WCAG 2.5.7: every width without dragging) */
function ResizeGrip({ label, open, on, onPress }: { label: string; open: boolean; on: GripDrag; onPress: (grip: HTMLButtonElement) => void }) {
  const el = useRef<HTMLButtonElement>(null), h = useLatest(on), dragged = useRef(false);
  /* a layout effect: Suspense hiding the table takes it down, and with it a drag whose release would report a width of
     a table no longer in sight */
  useIsoLayoutEffect(() => {
    const g = el.current;
    if (!g) return;
    let live = false, by = {};
    const stop = () => { live = false; removeEventListener('keydown', esc, true); };
    const off = drag(g, {
      axis: 'x', threshold: 2,
      start: () => { dragged.current = false; },
      move: ({ dx, event }) => {
        if (!live) {
          /* a finger's press wanders more than a mouse's */
          if (event.pointerType === 'touch' && Math.abs(dx) < 6) return;
          dragged.current = true;
          if (!h.current.start(by = {})) return;
          live = true;
          addEventListener('keydown', esc, true);
        }
        h.current.move(by, dx);
      },
      /* let go where the last move did not reach: there */
      end: ({ dx }, cancelled) => { if (!live) return; if (!cancelled) h.current.move(by, dx); stop(); h.current.end(by, cancelled); },
    });
    const esc = (e: globalThis.KeyboardEvent) => { if (e.key === 'Escape' && h.current.holds(by)) { e.preventDefault(); e.stopPropagation(); off.cancel(); } };
    return () => { off(); if (live) { stop(); h.current.drop(by); } };
  }, []);
  return <button ref={el} type="button" className="sg-table__resize" tabIndex={-1} aria-label={label} aria-haspopup="dialog" aria-expanded={open} data-sg-nodrag=""
    onClick={(e) => { if (dragged.current && e.detail > 0) { dragged.current = false; return; } onPress(e.currentTarget); }} />;
}

/* the panel a press on a grip opens: the width as a number, a step narrower or wider, and every column back to its own.
   `value` is the width set, or null while the column has none (shown as drawn: read once laid out) */
function WidthPanel({ name, locale, value, cell, read, min, words, langOf, onWidth, onReset }: {
  name: string; locale: string; value: number | null; cell: HTMLElement; read: () => number; min: number; words: { narrower: string; wider: string; resetWidths: string }; langOf: (key: 'narrower' | 'wider' | 'resetWidths') => string | undefined; onWidth: (w: number) => void; onReset?: () => void;
}) {
  const [drawn, setDrawn] = useState(() => read());
  /* drawn with a share of the room, the column changes with the box: read again as it does, and as a step is taken */
  const readNow = useLatest(read);
  useIsoLayoutEffect(() => {
    setDrawn(readNow.current());
    if (value !== null || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setDrawn(readNow.current())); ro.observe(cell);
    return () => ro.disconnect();
  }, [value, cell]);
  const w = value ?? drawn, step = (by: number) => onWidth(Math.max(min, (value ?? read()) + by));
  /* (aria-disabled, not disabled: a step or a reset that ends its own button's use keeps the focus on it) */
  return (
    <div className="sg-table__width">
      <span className="sg-table__width-name" aria-hidden="true">{name}</span>
      <div className="sg-table__width-row">
        <IconButton size="sm" variant="neutral" icon={<MinusIcon />} label={words.narrower} lang={langOf('narrower')} aria-disabled={w <= min || undefined} onClick={() => { if (w > min) step(-WIDTH_STEP); }} />
        <NumberField aria-label={name} locale={locale} value={w} min={min} step={WIDTH_STEP} unit="px" fieldClassName="sg-table__width-field" onChange={(v) => { if (v !== null) onWidth(v); }} />
        <IconButton size="sm" variant="neutral" icon={<PlusIcon />} label={words.wider} lang={langOf('wider')} onClick={() => step(WIDTH_STEP)} />
      </div>
      <Button size="sm" variant="neutral" aria-disabled={!onReset || undefined} onClick={onReset} lang={langOf('resetWidths')}>{words.resetWidths}</Button>
    </div>
  );
}

export const DataTable = /* @__PURE__ */ forwardRef(function DataTable<T>({
  rows, columns: allColumns, hiddenColumns, rowKey: keyBy, 'aria-label': label, 'aria-describedby': describedBy, sort, defaultSort = null, onSortChange, manualSort, selectable,
  selected, defaultSelected = [], onSelectedChange, pinnedRows = [], columnLines = 'none', density = 'regular', maxHeight, loading, empty,
  onRowClick, rowCount, rowOffset = 0, rowState, locale: localeProp, copyable, labels = {}, columnWidths, defaultColumnWidths = NO_WIDTHS, onColumnWidthsChange,
  renderDetail, canExpand, expanded, defaultExpanded = NO_KEYS, onExpandedChange, childRows, openRows, defaultOpenRows = NO_KEYS, onOpenRowsChange,
  groupBy, groupLabel, collapsedGroups, defaultCollapsedGroups = NO_KEYS, onCollapsedGroupsChange, className, style, onScroll: appScroll, onPointerDown: appPointerDown, ...rest
}: DataTableProps<T>, ref: Ref<HTMLDivElement>) {
  const locale = useLocaleOf(localeProp), words = useMessages(locale), t = words.table, none = words.keyValue.empty;
  /* (#733 R-374) a built-in word in another language than the page's says so; not one written around a name of the app's
     ("Resize the Name column"), whose words would be marked with it */
  const wordLang = useWordLang(localeProp), langOf = (key: keyof typeof t, own?: unknown) => wordLang(own, t, key);
  const client = useClient();
  /* (#808) a field's name reads the field, a getter of the row's class included; a function there is no key (`toString`
     and the like, which every object inherits), and counts as a missing field. From here on a row's key is this function's */
  const rowKey = useMemo(() => (typeof keyBy === 'function' ? keyBy : (row: T) => { const v = row[keyBy as keyof T]; return String(typeof v === 'function' ? undefined : v); }), [keyBy]);
  const [sortState, setSort] = useControllable<SortState>(sort, defaultSort, onSortChange);
  const [sel, setSel] = (useControllable as UseList)<string>(selected, defaultSelected, onSelectedChange);
  const selSet = useMemo(() => new Set(sel), [sel]);
  const box = useRef<HTMLDivElement>(null), head = useRef<HTMLTableSectionElement>(null), pin = useRef<HTMLTableSectionElement>(null);
  const boxRef = useMemo(() => mergeRefs(ref, box), [ref]);
  const id = useStableId('sg-table');
  const rowH = ROW_H[density];
  const columns = useMemo(() => shownColumns(allColumns, hiddenColumns), [allColumns, hiddenColumns]);
  /* hiding the sorted column ends that sort (rows would stay ordered by something no longer on screen) */
  const sortHidden = !!sortState && !!hiddenColumns?.includes(sortState.key);
  const ended = useRef<string | null>(null);   /* asked once for each column hidden, in StrictMode's second run too */
  const hiddenSort = sortHidden ? sortState!.key : null;
  useEffect(() => { if (hiddenSort !== null && ended.current !== hiddenSort) setSort(null); ended.current = hiddenSort; }, [hiddenSort]);

  /* ---- sorting (stable; empty values last whichever the direction) */
  /* each list of siblings sorted once for these rows and this sort: opening one does not sort the others again */
  const order = useMemo(() => {
    const done = new WeakMap<readonly T[], readonly T[]>();
    return (r: readonly T[]): readonly T[] => { if (manualSort) return r; let out = done.get(r); if (!out) done.set(r, (out = sortRows(r, columns, sortState, locale))); return out; };
  }, [rows, columns, sortState, manualSort, locale]);
  /* (#715) the groups, from the rows as given; those in none are sorted among themselves, first */
  const parts = useMemo(() => { if (!groupBy) return null; const { loose, groups } = groupRows(rows, groupBy); return { loose, groups: [...groups].map(([k, r]) => new Group(k, r)) }; }, [rows, groupBy]);
  const top = useMemo((): readonly (T | Group<T>)[] => (parts ? [...order(parts.loose), ...parts.groups] : order(rows)), [rows, parts, order]);
  /* (#715) the rows under rows: `lines` is the rows shown, each open row followed by those under it (null: a table with
     neither `childRows` nor `groupBy`), and everything from the selection to the window counts them as it counts rows. A row under a closed
     one is only in `childRows` */
  const [openRowKeys, setOpenRows] = (useControllable as UseList)<string>(openRows, defaultOpenRows, onOpenRowsChange);
  const [folded, setFolded] = (useControllable as UseList)<string>(collapsedGroups, defaultCollapsedGroups, onCollapsedGroupsChange);
  const lines = useMemo(() => (childRows || parts ? treeLines(top, childRows, rowKey, new Set(openRowKeys), new Set(folded), order) : null), [top, parts, childRows, rowKey, openRowKeys, folded, order]);
  const sorted = lines?.rows ?? top;
  /* (#563) each shown meter column's scale: its own min and max, or the largest finite amount in every row passed in
     (not the virtual window, not the summary rows), so scrolling, sorting and selecting never rescale the bars */
  const scales = useMemo(() => {
    const out = new Map<string, { min: number; max: number }>(), open: { c: Column<T>; s: { min: number; max: number } }[] = [];
    for (const c of columns) {
      const m = c.meter;
      if (!m) continue;
      const min = typeof m.min === 'number' && Number.isFinite(m.min) ? m.min : 0;
      const s = { min, max: typeof m.max === 'number' && Number.isFinite(m.max) ? m.max : -Infinity };
      if (s.max === -Infinity) open.push({ c, s });
      out.set(c.key, s);
    }
    if (open.length) eachRow(rows, childRows, (r) => { for (const { c, s } of open) { const v = meterAmount(c, r); if (v !== null && v > s.max) s.max = v; } });
    return out;
  }, [rows, columns, childRows]);
  /* the live region says the sort, or, once it is turned off, that the column sorted last is no longer sorted: the
     last sorted key is kept until another sort (another render must not empty the region before it is read) */
  const wasSorted = useRef<string | null>(null);
  useEffect(() => { if (sortState) wasSorted.current = sortState.key; });
  const headerText = (key: string) => headerTextOf(allColumns.find((c) => c.key === key), key);
  /* one text, or one new element where the word is in another language: said whole each time */
  const sortSaid = (key: string, word: 'sortedAsc' | 'sortedDesc' | 'sortCleared', own?: string) => {
    const lang = langOf(word, own), text = own ?? t[word];
    return lang ? <span key={JSON.stringify([key, text, headerText(key)])}>{headerText(key)} <span lang={lang}>{text}</span></span> : `${headerText(key)} ${text}`;
  };
  const nextSort = (c: Column<T>) => {
    const first = c.firstSort ?? 'asc', other = first === 'asc' ? 'desc' : 'asc';
    if (!sortState || sortState.key !== c.key) return setSort({ key: c.key, dir: first });
    if (sortState.dir === first) return setSort({ key: c.key, dir: other });
    setSort(null);
  };

  /* ---- selection: the range anchor is a row's key, so sorting or filtering cannot move it to another row */
  const anchor = useRef<string | null>(null);
  const keys = useMemo(() => lines?.keys ?? (sorted as T[]).map(rowKey), [lines, sorted, rowKey]);
  /* the rows' alone, without the headings': all there is to choose from */
  const rowKeys = useMemo(() => (parts ? keys.filter((_, i) => !isGroup(sorted[i])) : keys), [parts, keys, sorted]);
  useTableWarnings(label, rowKeys, DEV ? pinnedRows.map(rowKey) : NO_KEYS, allColumns);
  const allOn = rowKeys.length > 0 && rowKeys.every((k) => selSet.has(k));
  const someOn = !allOn && rowKeys.some((k) => selSet.has(k));
  const toggleRow = (i: number, range: boolean) => {
    const k = keys[i], at = anchor.current === null ? -1 : keys.indexOf(anchor.current);
    if (range && at >= 0) {
      const [a, b] = [Math.min(at, i), Math.max(at, i)];
      const on = !selSet.has(k) || selSet.has(anchor.current!);
      const next = new Set(sel);
      for (let j = a; j <= b; j++) if (!isGroup(sorted[j])) on ? next.add(keys[j]) : next.delete(keys[j]);
      setSel([...next]);
    } else setSel(selSet.has(k) ? sel.filter((x) => x !== k) : [...sel, k]);
    anchor.current = k;
  };
  /* a Set: a search of every key per selected key took seconds on large selections */
  const toggleAll = () => { if (!allOn) return setSel([...new Set([...sel, ...rowKeys])]); const off = new Set(rowKeys); setSel(sel.filter((k) => !off.has(k))); };

  /* ---- columns: selection column first; sticky offsets */
  const cols = columns;
  /* the table's own columns come first, 44 px each: the checkboxes, then the buttons that open the rows (#31). Every
     index of a column on the page counts them (`U`); `D` is the buttons' (-1: none) */
  const D = renderDetail ? (selectable ? 1 : 0) : -1, U = (selectable ? 1 : 0) + (renderDetail ? 1 : 0);
  const C = cols.length + U;
  /* (#715) the first column carries the tree. Under headings alone it does where there is no column of the table's own for
     their buttons: the rows then start where the headings' names do */
  const branched = !!childRows || (!!groupBy && !U);
  /* the column at an index of the colgroup (null: one of the table's own) */
  const colAt = (i: number) => (i < U ? null : cols[i - U]);
  const ownClass = (i: number) => `sg-table__sticky ${i === D ? 'sg-table__toggle' : 'sg-table__check'}`;
  /* (#32) the widths set over the columns' own, and a resize in progress. With any (`fixed`), the columns are as wide as
     they are told, none has a share of the room left over, and that room stays empty after the last one */
  const [set, setWidths] = useControllable<Record<string, number>>(columnWidths, defaultColumnWidths, onColumnWidthsChange);
  const [live, setLive] = useState<Live | null>(null);
  /* (60 leaves 24 px for the header's own button in the last column, which ends 12 px further in for its grip; any
     column is the last once those after it are hidden) */
  const minOf = (c: Column<T>) => (typeof c.minWidth === 'number' && Number.isFinite(c.minWidth) ? Math.max(FLOOR_W, Math.ceil(c.minWidth)) : MIN_W);
  const setOf = (c: Column<T>) => widthIn(set, c.key);
  const fixed = !!live || cols.some((c) => setOf(c) !== undefined);
  const widthOf = (c: Column<T>): number | 'auto' => live?.pins[c.key] ?? setOf(c) ?? (c.width === 'auto' ? 'auto' : typeof c.width === 'number' ? c.width : DEFAULT_W);
  const resizable = cols.some((c) => c.resizable), last = C - 1;
  /* (#378) a shown 'auto' column lays the table out by its content (useAutoWidths); without one, the px widths. A
     resize in progress keeps the layout it began in */
  const auto = cols.some((c) => c.width === 'auto' && setOf(c) === undefined);
  const bases = [...Array<number>(U).fill(SEL_W), ...cols.map((c) => { const w = widthOf(c); return w === 'auto' ? DEFAULT_W : w; })];
  const isAuto = (i: number) => { const c = colAt(i); return !!c && widthOf(c) === 'auto'; };
  /* (#128) growing columns share the room left over; the rest keep their widths, the checkbox column its 44 px. The
     server and the first render use the widths (the browser spreads the room over every column then); the room is
     measured before the first paint on the client */
  const growRaw = (c: Column<T>) => (fixed ? 0 : typeof c.grow === 'number' && Number.isFinite(c.grow) && c.grow > 0 ? c.grow : 0);
  /* shares against the largest, so huge weights cannot overflow to Infinity */
  const growMax = cols.reduce((a, c) => Math.max(a, growRaw(c)), 0);
  const growOf = (c: Column<T>) => (growMax ? growRaw(c) / growMax : 0);
  const G = cols.reduce((a, c) => a + growOf(c), 0);
  /* (#32) the checkbox column keeps its 44 px in a table that can be resized, as in one with widths set: it would lose
     its share of the room at the first resize, and every column would move. So do both of the table's own columns in one
     whose rows open: a button in 60 px stood away from its row, and a group's heading (#715) from the names under it */
  const even = !G && !fixed && (resizable || groupBy ? U > 0 : !!renderDetail) && cols.length > 0;
  const baseSum = bases.reduce((a, b) => a + b, 0), shareOf = (c: Column<T>, i: number) => (even ? bases[i] / (baseSum - SEL_W * U) : G ? growOf(c) / G : 0);
  const shared = even || G > 0;
  const [boxW, setBoxW] = useState(0);
  /* also for the frozen columns of a table that can be resized, whose rows open or have rows under them (`crowded`, below), and for the
     details' own width */
  const free = fixed || resizable || !!renderDetail || !!lines, needBox = free || (shared && !auto);
  useIsoLayoutEffect(() => {
    const b = box.current;
    if (!needBox || !b) return;
    /* the content box, rounded down so the columns never overflow by a fraction */
    const cs = getComputedStyle(b);
    /* the unrounded width, less the borders and a classic scrollbar (offsetWidth − clientWidth) and the padding */
    setBoxW(Math.floor(b.getBoundingClientRect().width - (b.offsetWidth - b.clientWidth) - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)));
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => setBoxW(Math.floor(e.contentRect.width)));
    ro.observe(b);
    return () => ro.disconnect();
  }, [needBox]);
  const widths = !auto && shared && boxW > baseSum ? bases.map((w, i) => { const col = colAt(i); return col ? w + (boxW - baseSum) * shareOf(col, i) : w; }) : bases;
  /* what a resize in progress has added to its column (--_tbl-dx, written on the box by the gesture alone: a move
     renders nothing), and the room left over after the last column, which its cells take as padding at the end */
  const liveAt = live ? cols.findIndex((c) => c.key === live.key) + U : -1;
  const dx = (i: number) => (i === liveAt ? ' + var(--_tbl-dx, 0px)' : '');
  const spare = live ? `max(0px, ${live.room - baseSum}px + var(--_tbl-far, 0px) - var(--_tbl-dx, 0px))` : auto ? `var(--_tbl-g${last})` : `${Math.max(0, boxW - baseSum)}px`;
  const endPad = { ...(fixed && { ['--_tbl-rest' as string]: spare }), ...(cols[cols.length - 1]?.resizable && { ['--_tbl-last' as string]: '24px' }) };
  /* a meter column stays on one line whatever its `wrap` */
  const wraps = cols.some((c) => c.wrap && !c.meter);
  const stickyLeft: (number | undefined)[] = [];
  /* (#32) frozen columns as wide as the box, made so by a reader or by a narrower screen, would cover every other column
     however far the table is scrolled, their own grips out of reach: with less than 64 px left beside them, they
     scroll with the rest until there is room again */
  const run = cols.findIndex((c) => !c.sticky), frozen = run < 0 ? cols.length : run;
  const lead = frozen + U;
  /* those sized by their content count as wide as they are drawn, the others as wide as they are told: a width just set
     counts in the render that sets it */
  const byContent = free && auto && bases.slice(0, lead).some((_, i) => isAuto(i));
  const [drawnW, setDrawnW] = useState<Record<number, number>>({});
  useIsoLayoutEffect(() => {
    const h = head.current;
    if (!byContent || !h || typeof ResizeObserver === 'undefined') return;
    const cells = [...h.querySelectorAll<HTMLElement>('th[data-c]')].filter((x) => +x.dataset.c! < lead);
    const ro = new ResizeObserver(() => setDrawnW((was) => { const now = Object.fromEntries(cells.map((x) => [x.dataset.c!, x.offsetWidth])); return JSON.stringify(now) === JSON.stringify(was) ? was : now; }));
    cells.forEach((x) => ro.observe(x, { box: 'border-box' }));
    return () => ro.disconnect();
  }, [byContent, lead, D, JSON.stringify(cols.map((c) => [c.key, c.group ?? null]))]);
  const crowded = free && boxW > 0 && (auto || baseSum > boxW) && widths.slice(0, lead).reduce((a, w, i) => a + (isAuto(i) ? drawnW[i] ?? 0 : w), 0) > boxW - MIN_W;
  /* the drag in progress (see gripDrag) */
  const gesture = useRef<{ by: object; m: ReturnType<typeof readWidths>; from: number; min: number; sign: number; frozen: boolean; at: number; far: number; px: number; dx: number } | null>(null);
  /* let go once, they are frozen again only when the table is back at its start: scrolled, they would jump out over the
     others, and an edge just narrowed would leave the place it was let go at */
  const [loose, setLoose] = useState(false);
  if (crowded && !loose) setLoose(true);
  const refreeze = () => { if (loose && !crowded && !gesture.current && Math.abs(box.current?.scrollLeft ?? 0) < 1) setLoose(false); };
  useIsoLayoutEffect(refreeze);
  { let acc = 0, on = true; widths.forEach((w, i) => { const col = colAt(i); const st = on && (col === null || (col.sticky && !crowded && !loose)); stickyLeft.push(st ? acc : undefined); if (st) acc += w; else on = false; }); }
  /* an 'auto' table's sticky offsets are measured (--_tbl-l<n>); until then, those that only px columns come before */
  const knownLeft: (number | undefined)[] = [];
  { let acc: number | undefined = 0; bases.forEach((w, i) => { knownLeft.push(acc); acc = acc === undefined || isAuto(i) ? undefined : acc + w; }); }
  /* frozen columns hold the inline start: the right edge right to left (#580) */
  const stickAt = (i: number): CSSProperties | undefined => (stickyLeft[i] === undefined ? undefined
    : { insetInlineStart: auto ? `var(--_tbl-l${i}${knownLeft[i] === undefined ? '' : `, ${knownLeft[i]}px`})` : live && i > liveAt ? `calc(${stickyLeft[i]}px + var(--_tbl-dx, 0px))` : stickyLeft[i] });
  const checkStyle: CSSProperties = { insetInlineStart: 0 };
  /* in an 'auto' table, an 'auto' column's cells take its share of the room as padding, and a px column's cells are
     no wider than the column (its own width and share): their content, the header's too, cannot widen it (data.css) */
  const cellStyle = (i: number, c: Column<T> | null): CSSProperties | undefined => {
    if (!auto || !c) return stickAt(i);
    return { ...stickAt(i), ...(isAuto(i) ? { ['--_tbl-gx' as string]: fixed ? '0px' : `var(--_tbl-g${i})` } : { maxWidth: `calc(${bases[i]}px + var(--_tbl-g${i}, 0px)${dx(i)}${live && i === last ? ' + var(--_tbl-rest)' : ''})` }) };
  };
  /* the starting values of what useAutoWidths writes on the table (an 'auto' table inside a cell of another must not
     take the outer one's) */
  const autoStart: Record<string, string> = {};
  if (auto) bases.forEach((_, i) => { autoStart[`--_tbl-g${i}`] = '0px'; if (stickyLeft[i] !== undefined) autoStart[`--_tbl-l${i}`] = 'initial'; });
  const stickyCount = stickyLeft.filter((x) => x !== undefined).length;
  const lastSticky = stickyCount > U ? stickyCount - 1 : -1;
  const groups = cols.some((c) => c.group);
  /* the leaf header cells observed: each column's key and group (a column moving into or out of a group moves its
     header to another row, a new cell) and whether it is sticky (React renders its offset's starting value anew). Not
     whether it is 'auto': the same cells, observed by their content boxes as well from then on, and shared again
     before the paint (a new setup would paint a frame with no shares) */
  useAutoWidths(auto, JSON.stringify([selectable, D, cols.map((c, ci) => [c.key, c.group ?? null, stickyLeft[ci + U] !== undefined])]), auto ? {
    auto: bases.map((_, i) => isAuto(i)), base: bases, held: fixed,
    /* with widths set, all of the room is the last column's, as empty room after it (--_tbl-rest) */
    weight: bases.map((_, i) => { const c = colAt(i); return !c || live ? 0 : fixed ? (i === last ? 1 : 0) : G ? growOf(c) : null; }), sticky: stickyLeft.map((x) => x !== undefined),
  } : NO_SPEC, box, head);
  const anySub = cols.some((c) => c.subheader);
  const stickyW = widths.reduce((a, w, i) => a + (stickyLeft[i] !== undefined ? w : 0), 0);
  /* a line at the end of a column (by data column; from the columns shown, so hiding one moves it) */
  /* where a column's content sits: its own `align`, else the end for a meter column (#563), else the start */
  const alignOf = (c: Column<T>) => c.align ?? (c.meter ? 'end' : 'start');
  const lineAfter = (ci: number) => ci < cols.length - 1 && (columnLines === 'all' || (columnLines === 'groups' && (cols[ci].group || '') !== (cols[ci + 1].group || '')));
  const colClass = (colIdx: number, ci: number) => cx(stickyLeft[colIdx] !== undefined && 'sg-table__sticky', colIdx === lastSticky && 'sg-table__sticky--last', lineAfter(ci) && 'sg-table__vline', colIdx === last && (fixed || cols[ci].resizable) && 'sg-table__last');

  /* ---- (#31) open rows: the keys given that are a row's that can open. The rest are kept in the list and wait */
  const [openKeys, setOpenKeys] = (useControllable as UseList)<string>(expanded, defaultExpanded, onExpandedChange);
  const hasDetail = !!renderDetail;
  const open = useMemo(() => {
    if (!hasDetail || !openKeys.length) return NONE_OPEN;
    const want = new Set(openKeys), at: number[] = [], on = new Set<string>();
    keys.forEach((k, i) => { const row = sorted[i]; if (want.has(k) && !isGroup(row) && (!canExpand || canExpand(row))) { at.push(i); on.add(k); } });
    return at.length ? { at, keys: on } : NONE_OPEN;
  }, [hasDetail, openKeys, keys, sorted, canExpand]);
  const toggleOpen = (k: string) => setOpenKeys(openKeys.includes(k) ? openKeys.filter((x) => x !== k) : [...openKeys, k]);
  /* the details in motion, by key: one row opened, one closed, or both at once (one open row at a time) over the same
     rows fold; more than that, or rows that came, went or changed places meanwhile, are drawn as they are. A closed
     one stays until its motion has ended (state adjusted while rendering, so no frame shows it gone) */
  const [folds, setFolds] = useState<{ of: Set<string>; rows: string[]; run: ReadonlySet<string> }>({ of: open.keys, rows: keys, run: NONE_OPEN.keys });
  if (hasDetail && (folds.of !== open.keys || folds.rows !== keys)) {
    const came = [...open.keys].filter((k) => !folds.of.has(k)), went = [...folds.of].filter((k) => !open.keys.has(k));
    const same = folds.rows === keys || (folds.rows.length === keys.length && folds.rows.every((k, i) => k === keys[i]));
    if (came.length || went.length || !same) {
      /* (a row that can no longer open has nothing left to show as it closes) */
      const few = same && came.length < 2 && went.length < 2 && went.every((k) => !canExpand || canExpand(sorted[keys.indexOf(k)] as T));
      setFolds({ of: open.keys, rows: same ? folds.rows : keys, run: few ? new Set([...folds.run, ...came, ...went]) : NONE_OPEN.keys });
    }
  }
  const toggleKids = (i: number) => { const g = sorted[i]; if (isGroup(g)) return setFolded(folded.includes(g.key) ? folded.filter((x) => x !== g.key) : [...folded, g.key]); const k = keys[i]; setOpenRows(openRowKeys.includes(k) ? openRowKeys.filter((x) => x !== k) : [...openRowKeys, k]); };
  /* (#715) and the rows under a row fold as the details do: one row opened or closed over the same rows moves, anything else
     (a sort, other rows, several at once) is drawn as it is */
  const inRow = useRef<{ key: string; el: HTMLElement; row: HTMLElement } | null>(null);
  /* (what is opened or folded by hand, rows and groups in one list) */
  const turned = useMemo(() => (parts ? [...openRowKeys, ...folded.map((k) => new Group(k, []).line)] : openRowKeys), [parts, openRowKeys, folded]);
  const [tree, setTree] = useState<{ lines: Lines<T> | null; keys: string[]; open: readonly string[]; details: ReadonlySet<string>; move: Unfold<T> | null }>({ lines, keys, open: turned, details: open.keys, move: null });
  if (lines && (tree.lines !== lines || tree.details !== open.keys)) {
    const same = tree.keys === keys || (tree.keys.length === keys.length && tree.keys.every((k, i) => k === keys[i]));
    const by = !same && tree.lines ? unfolded(tree.keys, keys, lines, tree.lines) : null, was = tree.lines;
    /* no other row opened or closed with it, among those under it for one; and a detail that was open among the rows that
       went is not drawn again only to fold away */
    const now = new Set(turned), before = new Set(tree.open);
    const one = by && turned.every((k) => before.has(k) || k === keys[by.at]) && tree.open.every((k) => now.has(k) || k === keys[by.at]);
    /* nor when the focus is in a popover opened from one of them, which would stay until they had folded away */
    const at = inRow.current, held = !!at && !at.row.contains(at.el) && isFocused(at.el) ? at.key : null;
    const plain = by && one && (by.open || !tree.keys.slice(by.from, by.to).some((k) => tree.details.has(k) || folds.run.has(k) || k === held));
    setTree({ lines, keys, open: turned, details: open.keys, move: same ? tree.move : !by || !plain ? null : {
      key: keys[by.at], open: by.open, count: by.to - by.from,
      gone: by.open ? [] : was!.rows.slice(by.from, Math.min(by.to, by.from + Math.ceil(innerHeight / rowH) + 1)).map((row, i) => ({ row: row as T, key: tree.keys[by.from + i], index: by.from + i, nth: was!.nth[by.from + i], indent: was!.indent[by.from + i], kids: was!.kids[by.from + i], open: was!.open[by.from + i] })),
    } });
  }
  const move = lines ? tree.move : null;
  const landed = (k: string) => setFolds((f) => { if (!f.run.has(k)) return f; const run = new Set(f.run); run.delete(k); return { ...f, run }; });

  /* ---- virtual window */
  /* rows of one height only: a column that wraps draws every row; so does an 'auto' column (its width is its widest
     row's, and never changes with the scroll) */
  const virtual = maxHeight !== undefined && sorted.length > VIRTUAL_FROM && !wraps && !auto;
  const [win, setWin] = useState({ start: 0, end: Math.min(sorted.length, 40) });
  /* (#31) with rows open, where each row is: by the details' heights as last measured, by key, and for one not drawn yet
     by the mean of the first ones measured (kept: one that went on changing would move hundreds of rows not drawn at
     every new height). With none open the rows' height says it all, as before */
  const heights = useRef(new Map<string, number>()), guess = useRef<number | null>(null);
  const [measured, setMeasured] = useState(0);
  const geo = useMemo(() => {
    if (!open.at.length) return null;
    const seen = open.at.map((i) => heights.current.get(keys[i])), known = heights.current;
    if (guess.current === null && known.size) guess.current = [...known.values()].reduce((a, h) => a + h, 0) / known.size;
    return geometry(open.at, (j) => seen[j] ?? guess.current ?? DETAIL_H, rowH);
  }, [open, keys, rowH, measured]);
  const topOf = (i: number) => geo?.top(i) ?? i * rowH;
  /* a scroller whose rows can open keeps the row at its top still as one opens or closes out of sight above it, and as
     the heights become known or change (the browser's own anchoring is off there, data.css): the first one in sight, and how far down the content it was */
  const anchored = (virtual && hasDetail) || (!!lines && maxHeight !== undefined);
  /* (with rows under rows or groups also while every row is drawn, whatever their heights: one fold can take the table over the number from which
     only those in sight are, either way) */
  const still = useRef<{ el: HTMLElement | null; r: number; y: number; rows: string[]; tree: { keys: string[]; lines: Lines<T>; i: number; top: number } | null } | null>(null);
  const placeOf = (el: HTMLElement) => el.getBoundingClientRect().top - box.current!.getBoundingClientRect().top + box.current!.scrollTop;
  const note = () => {
    const b = box.current, body = head.current?.parentElement as HTMLTableElement | undefined;
    still.current = null;
    if (!anchored || !b || !body) return;
    const top = b.getBoundingClientRect().top + (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0);
    for (const el of body.tBodies[body.tBodies.length - 1].rows) if (!el.matches('[aria-hidden]') && el.getBoundingClientRect().bottom > top + 0.5) {
      const r = Number([...el.cells].find((c) => c.dataset.r)?.dataset.r);
      still.current = { el, r, y: placeOf(el), rows: folds.rows, tree: lines && { keys, lines, i: Math.floor(r) - pinnedRows.length, top: b.scrollTop } };
      return;
    }
    /* (#715) rows flying past are a placeholder: the row that is at the top is the one the rows' height says */
    const i = Math.floor(b.scrollTop / rowH), y = (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0) + i * rowH;
    if (lines && !geo && i < sorted.length) still.current = { el: null, r: pinnedRows.length + i, y, rows: folds.rows, tree: { keys, lines, i, top: b.scrollTop } };
  };
  /* the scroll at the last frame, for the fling (onScroll, below) */
  const lastTop = useRef(0);
  /* where the box was scrolled to before the commit under way: WebKit, laying out rows just put in under a size container,
     can first take the content for shorter and scroll back (see `want`, below) */
  const scrolled = useRef<number | null>(null);
  const hold = () => {
    const a = still.current;
    if (anchored && box.current && scrolled.current !== null && Math.abs(box.current.scrollTop - scrolled.current) >= 1) box.current.scrollTop = scrolled.current;
    /* the same rows in the same order (`folds.rows` is kept while they are: an app may give new arrays at each render) */
    const t = a?.tree;
    if (a && t && lines && t.keys !== keys && box.current) {
      /* (#715) rows opened or closed over the same top rows: the row at the top, or the nearest above it in the tree still
         shown, stays where it was */
      const from = sameTree(t, { keys, lines }) ? t.i : -1;
      for (let i = from; i >= 0; i = t.lines.up[i]) {
        const now = keys.indexOf(t.keys[i]);
        if (now < 0) continue;
        /* where it is drawn (rows may be higher than theirs with what an app puts in them); not drawn, or moved by a motion,
           where the heights say. Rows folding away above it, if drawn, are on the page until the next commit, which finds it
           higher by them */
        const same = i === t.i && !!a.el?.isConnected, el = rolling.current && !wraps && !auto ? null : same ? a.el : cellEl(P + now, U)?.closest('tr');
        const body = head.current?.parentElement as HTMLTableElement | undefined, going = move && keys.indexOf(move.key) < now ? [...(body?.tBodies[body.tBodies.length - 1].rows ?? [])].filter((x) => x.classList.contains('sg-table__gone')).length * rowH : 0;
        /* (the one above it takes its place, but whole: not as far behind the header as that row was) */
        const y = i === t.i ? a.y : Math.max(a.y, t.top + (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0));
        const at = el ? placeOf(el) : (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0) + topOf(now) + going;
        const by = at + (!(el && same) && i === t.i && isDetail(a.r) && open.keys.has(keys[now]) ? rowH : 0) - y;
        /* (from where it was scrolled then: a shorter table may have been scrolled back already) */
        if (Math.abs(t.top + by - box.current.scrollTop) > 0.5) { box.current.scrollTop = t.top + by; lastTop.current = box.current.scrollTop; }
        break;
      }
    } else if (anchored && a && a.rows === folds.rows && box.current) {
      /* (out of the window in the same commit, it is where the heights say) */
      const by = (a.el?.isConnected ? placeOf(a.el) : (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0) + topOf(Math.floor(a.r) - pinnedRows.length) + (isDetail(a.r) ? rowH : 0)) - a.y;
      /* (nobody scrolled: no fling to draw a placeholder for) */
      if (Math.abs(by) > 0.5) { box.current.scrollTop += by; lastTop.current = box.current.scrollTop; }
    }
    /* for the commits this one's effects bring, which come before anything else */
    if (anchored && box.current) { scrolled.current = box.current.scrollTop; queueMicrotask(() => { scrolled.current = null; }); }
    note();
  };
  const holdNow = useLatest(hold), noteNow = useLatest(note), openNow = useLatest(!!geo), anchoredNow = useLatest(anchored);
  useIsoLayoutEffect(() => { if (anchored || still.current) hold(); });
  const tell = (k: string, h: number, drawn = false) => {
    const was = heights.current.get(k);
    if (was !== undefined && Math.abs(was - h) < 0.5) return;
    heights.current.set(k, h);
    if (!drawn) { setMeasured((n) => n + 1); return; }
    /* changed on the page: the row at the top is put back before this frame is painted */
    holdNow.current();
    flushSync(() => setMeasured((n) => n + 1));
  };
  const measure = () => {
    const b = box.current;
    if (!b || !virtual) return;
    const top = (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0);
    const y = b.scrollTop - top;
    /* a detail opening is not as high yet as it is counted: rows for what it has not taken are drawn as well */
    let short = 0, over = 0;
    /* and one closing still takes room it is no longer counted for: the rows that room pushes down are drawn too */
    if (move) { if (move.open) short += Math.min(move.count * rowH, b.clientHeight); else over += move.gone.length * rowH; }
    for (const k of folds.run) if (open.keys.has(k)) short += heights.current.get(k) ?? DETAIL_H; else over += heights.current.get(k) ?? DETAIL_H;
    const start = Math.max(0, (geo ? geo.row(Math.max(0, y - over)) : Math.floor((y - over) / rowH)) - OVERSCAN);
    const end = Math.min(sorted.length, (geo ? geo.row(y + b.clientHeight + short) + 1 : Math.ceil((y + b.clientHeight + short) / rowH)) + OVERSCAN);
    setWin((w) => (w.start === start && w.end === end ? w : { start, end }));
  };
  useIsoLayoutEffect(measure, [virtual, sorted.length, rowH, geo, folds.run, move]);
  /* the observer calls the latest measure: the first render's kept its row height and row count */
  const measureRef = useLatest(measure);
  useEffect(() => {
    if (!virtual || typeof ResizeObserver === 'undefined' || !box.current) return;
    const ro = new ResizeObserver(() => measureRef.current()); ro.observe(box.current);
    return () => ro.disconnect();
  }, [virtual]);
  const range = virtual ? win : { start: 0, end: sorted.length };
  /* rows flying past are drawn as a placeholder (below) */
  const [flinging, setFlinging] = useState(false);
  /* the placeholder stands for a virtual window: a table that stops being virtual (filtered to a few rows, no
     maxHeight) shows its rows */
  const fling = flinging && virtual && !geo && !loading && range.end > range.start;
  /* (#715) a branch opening longer than the window: the rows after it are drawn too, to be pushed out of sight by it */
  const after = useMemo(() => {
    const i = virtual && move?.open && !fling ? keys.indexOf(move.key) : -1, from = i + 1 + (move?.count ?? 0);
    if (i < range.start || i >= range.end) return null;
    const start = Math.max(range.end, from), end = Math.min(sorted.length, from + range.end - range.start);
    return end > start ? { start, end } : null;
  }, [virtual, move, fling, keys, range.start, range.end, sorted.length]);
  /* a motion for a row that is not drawn ends unseen: scrolled to later, the row is as it is */
  useIsoLayoutEffect(() => { for (const k of folds.run) { const i = keys.indexOf(k); if (i < range.start || i >= range.end) landed(k); } });
  /* heights measured in a box of another width are of no use for the details not drawn */
  useEffect(() => { const near = new Set(keys.slice(range.start, range.end)); let went = 0; for (const k of [...heights.current.keys()]) if (!near.has(k)) { heights.current.delete(k); went++; } if (went) { guess.current = null; setMeasured((n) => n + 1); } }, [boxW]);
  /* the window follows the scroll once per frame, just before the frame is drawn: a fast wheel or fling sends several
     scroll events a frame, and a window rendered for each was replaced before it was seen (three renders a frame on a
     fast wheel). Rendered there rather than left to React's scheduler, which would render it in a task of its own
     after that frame, and the frame would show the old window. */
  const frame = useRef(0);
  /* a fling: a frame that scrolled half the box or more draws the window's rows as one still placeholder (a tall row
     whose cells repeat, every row height, the row's line and a bar where each column's text runs), and the rows are
     rendered once no such frame has come for FLING_SETTLE ms. Rendering a window of rows that will not be read, frame
     after frame, is more than a frame holds on slower machines. Never while the grid holds the focus (the focused cell
     stays), and never in forced colours, which take the placeholder's gradients away and would leave the body blank;
     focus coming in, or a press, ends it at once. */
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const endFling = () => { clearTimeout(settle.current); settle.current = undefined; setFlinging(false); };
  const onScroll = virtual ? () => {
    /* the latest measure when the frame comes: the row height or row count may have changed since the scroll */
    if (!frame.current) frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      flushSync(() => {
        const b = box.current;
        if (b && anchoredNow.current) scrolled.current = b.scrollTop;
        measureRef.current();
        if (!b) return;
        const moved = Math.abs(b.scrollTop - lastTop.current);
        lastTop.current = b.scrollTop;
        noteNow.current();
        /* the placeholder's rows are all of one height: with rows open (#31) the rows themselves are drawn */
        if (moved < b.clientHeight / 2 || holdsFocus(b) || openNow.current) return;
        if (typeof matchMedia === 'function' && matchMedia('(forced-colors: active)').matches) return;
        setFlinging(true);
        clearTimeout(settle.current);
        settle.current = setTimeout(endFling, FLING_SETTLE);
      });
      scrolled.current = null;
    });
  } : anchored ? () => note() : undefined;
  /* the rows take the placeholder's place. WebKit, laying them out, can take the content for shorter at first and scroll
     back by the placeholder's height, at the end of the table: that was read as another fling, and the two went on in
     turns for good. The scroll is put back to where it was as the rows were rendered (after whatever anyone's handlers
     did with it), and is no move of the reader's */
  const flew = useRef(false), restAt = flew.current && !fling ? box.current?.scrollTop ?? null : null;
  useIsoLayoutEffect(() => {
    const b = box.current;
    flew.current = fling;
    if (b && restAt !== null && Math.abs(b.scrollTop - restAt) >= 1) { b.scrollTop = restAt; lastTop.current = b.scrollTop; }
  });
  useEffect(() => () => { cancelAnimationFrame(frame.current); frame.current = 0; clearTimeout(settle.current); settle.current = undefined; }, []);

  /* ---- keyboard grid: rows −1 (header) · pinned · data; one tab stop */
  const P = pinnedRows.length, N = sorted.length;
  /* (#605) the stop is a row's by its key, as the selection's anchor is: `k` is the key of the row of `rows` the stop
     was put on (null on the header and on a summary row, which hold it by their place), and `r` where that row was
     last. Rows sorted, filtered or given in another order, or summary rows added above them, take the stop with the
     row; when the row is gone, the row now in its place holds the stop, and the key is kept until the focus is put on
     a cell, so a row that is only away for a while (a filter, a reload) has the stop again when it is back */
  const [cellState, setCell] = useState<{ r: number; c: number; k: string | null; up?: boolean }>({ r: -1, c: 0, k: null });
  /* the rows as last committed: a place read from the document (a cell's data-r) is a place among those, whatever
     render the function reading it was made in (a handler that commits other rows before the grid's own handler runs
     leaves that one with the rows before) */
  const drawn = useLatest({ keys, P, N, up: lines?.up });
  const stopAt = (r: number, c: number) => { const d = drawn.current; return { r, c, k: r >= d.P && r < d.P + d.N ? d.keys[Math.floor(r) - d.P] : null }; };
  /* where that row is now (-1: gone, or no row's): its place checked first, so a search of every key is only made
     when the rows under the stop have changed */
  const held = useMemo(() => {
    const k = cellState.k;
    if (k === null) return -1;
    const i = Math.floor(cellState.r) - P;
    return i >= 0 && keys[i] === k ? i : keys.indexOf(k);
  }, [keys, cellState, P]);
  /* (#715) its row went as a row above it closed (one filtered out from under an open one is gone like any other): the nearest one still shown takes the stop, on the cell that opens it */
  const above = useMemo(() => {
    const d = drawn.current, k = cellState.k;
    if (held >= 0 || k === null || !lines || !d.up) return -1;
    for (let i = d.up[d.keys.indexOf(k)] ?? -1; i >= 0; i = d.up[i]) { const at = keys.indexOf(d.keys[i]); if (at >= 0) return lines.kids[at] && !lines.open[at] ? at : -1; }
    return -1;
  }, [held, cellState, lines, keys]);
  const stopR = above >= 0 ? P + above : held >= 0 ? P + held + (isDetail(cellState.r) ? 0.5 : 0) : cellState.r;
  /* the row has moved: its new place is kept (state adjusted while rendering, as React allows for its own), so that
     once the row is gone the stop is on the row where it was last, not where it was first focused */
  const aboveC = above >= 0 && isGroup(sorted[above]) ? cellState.c : U;   /* (a heading keeps the column come from) */
  if (above >= 0) setCell({ r: P + above, c: aboveC, k: keys[above], up: true });
  else if (stopR !== cellState.r) setCell({ ...cellState, r: stopR });
  /* the tab stop stays on the grid when rows are filtered away or columns hidden under it */
  const cell = { r: Math.max(-1, Math.min(P + N - 1, Math.floor(stopR))), c: Math.max(0, Math.min(C - 1, above >= 0 ? aboveC : cellState.c)) };
  /* (#31) a row's detail is a stop while the row is open; after, its row's button is, where the detail was opened */
  const opened = (r: number) => r >= P && r < P + N && open.keys.has(keys[r - P]);
  if (isDetail(stopR)) { if (opened(cell.r)) cell.r += 0.5; else if (D >= 0) cell.c = D; }
  /* (#715) one cell across the columns: a detail, or a group's heading */
  const isHeading = (r: number) => r >= P && Number.isInteger(r) && r < P + N && isGroup(sorted[r - P]);
  const spans = (r: number) => isDetail(r) || isHeading(r);
  const lastR = P + N - 1 + (N > 0 && opened(P + N - 1) ? 0.5 : 0);
  /* the grid's next row down or up from r: an open row's detail comes after it */
  const beside = (r: number, dir: 1 | -1) => (dir > 0
    ? (!isDetail(r) && opened(r) ? r + 0.5 : Math.floor(r) + 1)
    : (isDetail(r) ? Math.floor(r) : opened(r - 1) ? r - 0.5 : r - 1));
  /* the stop put on the cell that has taken the focus. A cell where this render's stop is, its row the same one, brings
     no update, as before #605: how the grid hears of the focus, and in what order when a handler of the app's sends it
     on, is not changed here. Two things are new. The place may hold another row than in this render (a control's own
     focus handler gave the rows in another order, at once): that is another cell, and takes the stop if it still has
     the focus (the handler may have sent it on, and the cell it went to has said so already). And where the stop was
     only standing in (the key kept is not the key of the row drawn there: its row is gone, or the place was asked for
     before its row was drawn), it is this row's from now on, unless the stop has been put elsewhere since this render */
  const putStop = (r: number, at: number) => {
    /* a detail, or a heading, is one cell across the columns: the column come from is kept, to go on in */
    const c = spans(r) ? cell.c : at;
    const to = stopAt(r, c), k = cell.r >= P && cell.r < P + N ? keys[Math.floor(cell.r) - P] : null;
    if (r !== cell.r || c !== cell.c || (to.k !== k && holdsFocus(cellEl(r, c)))) setCell(to);
    else if (cellState.k !== k || cellState.up) setCell((s) => (s === cellState ? to : s));
  };
  /* a cell a key asked for that was not rendered: focused once its row is. `top` is where the box was scrolled to reach
     it: WebKit, laying out the new window's rows under a size container (container-type on an ancestor), can clamp
     the box's scroll back to where the rows were, so it is set again once they are there */
  const want = useRef<{ r: number; c: number; top: number | null; up?: boolean } | null>(null);
  /* (#600) this grid's own: not a grid's inside one of its cells, which keeps its own cells, stops and keys */
  const mine = (x: Element) => x.closest(GRID) === head.current?.parentElement;
  /* (#605) a cell of this grid: a td or th of its own table. What an app puts in a cell may carry data-r too (a
     control, or a cell of a plain table of its own), and is no cell of the grid */
  const own = (x: Element) => x.matches(CELL) && x.closest('table') === head.current?.parentElement;
  /* the grid's cell at or around a node; none from inside a grid in a cell, whose cells are its own */
  const cellOf = (n: Element | null) => {
    if (!n || !mine(n)) return null;
    for (let c = n.closest<HTMLElement>(CELL); c; c = c.parentElement?.closest<HTMLElement>(CELL) ?? null) if (own(c)) return c;
    return null;
  };
  const cellEl = (r: number, c: number) => Array.from(box.current?.querySelectorAll<HTMLElement>(`[data-r="${r}"][data-c="${spans(r) ? 0 : c}"]`) ?? []).find(own) ?? null;
  /* (#600) a cell's controls, in order. Left out: what cannot take the focus (disabled; hidden or inert in the cell,
     or not rendered by its styles; only what the cell hides counts, so a table in a hidden panel keeps its stops for
     when it is shown), and a grid inside the cell (its box, and what is in its cells, which are its own) */
  const shown = (x: HTMLElement) => typeof x.checkVisibility !== 'function' || x.checkVisibility({ visibilityProperty: true });
  const controlsIn = (el: HTMLElement) => {
    const grid = el.closest(GRID);
    const all = Array.from(el.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((x) => {
      if (x.matches(':disabled') || x.hasAttribute(UNSTOPPED) || x.closest(GRID) !== grid || x.querySelector(GRID)) return false;
      const h = x.closest('[hidden], [inert]');
      return !h || !el.contains(h);
    });
    return all.length && shown(el) ? all.filter(shown) : all;
  };
  /* a cell whose controls the arrow keys would not pass: several, or one that keeps those keys for itself (a field, a
     slider, a group that moves its own focus). It keeps the focus while the grid is moved through, and is gone into
     (APG's grid: F2, or Enter) */
  const isComplex = (inner: HTMLElement[]) => inner.length > 1 || inner.some((x) => x.matches(KEEPS_KEYS));
  /* where focus goes in a cell: its control when it has one, else the cell itself. A row's detail (#31) is always the
     cell, whatever it holds: it is there to be read. So is a group's heading (#715) */
  const detailCell = (el: HTMLElement) => el.classList.contains(DETAIL_CELL);
  const headingCell = (el: HTMLElement) => el.classList.contains(BAND_CELL);
  const wideCell = (el: HTMLElement) => detailCell(el) || headingCell(el);
  const target = (el: HTMLElement) => { if (wideCell(el)) return el; const inner = controlsIn(el); return inner.length && !isComplex(inner) ? inner[0] : el; };
  /* inside a cell, Tab goes round the cell's stops: each control, but a group that moves its own focus with the arrow
     keys once, at its chosen item (else its first): a composite (SegmentedControl's radios, a toolbar, tabs, a listbox
     that is focused itself with its options), or native radios of one name (RadioGroup) */
  const stopsIn = (el: HTMLElement) => {
    const out: { at: HTMLElement; items: HTMLElement[] }[] = [], groups = new Map<unknown, HTMLElement[]>();
    for (const x of controlsIn(el)) {
      const root = x.matches(COMPOSITE) ? x : x.parentElement?.closest(COMPOSITE);
      const g = root && el.contains(root) ? root : x instanceof HTMLInputElement && x.type === 'radio' && x.name ? `radio ${x.name}` : null;
      if (!g) { out.push({ at: x, items: [x] }); continue; }
      let items = groups.get(g);
      if (!items) { groups.set(g, (items = [])); out.push({ at: x, items }); }
      items.push(x);
    }
    const chosen = (i: HTMLElement) => i.getAttribute('aria-checked') === 'true' || i.getAttribute('aria-selected') === 'true' || (i instanceof HTMLInputElement && i.checked);
    return out.map(({ at, items }) => ({ items, at: items.find(chosen) ?? at }));
  };
  /* (#31) into a detail, or to it: in sight up and down only. It is as wide as the box and stays in it, so the columns
     under it have no reason to move */
  const reveal = (el: HTMLElement) => {
    const b = box.current, x = b?.scrollLeft ?? 0;
    el.focus({ preventScroll: true });
    (wideCell(el) ? el.firstElementChild ?? el : el).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (b && b.scrollLeft !== x) b.scrollLeft = x;
    if (b && scrolled.current !== null) scrolled.current = b.scrollTop;
  };
  /* a detail closed with the focus in it: to its row's button, in sight, which is the stop from then on */
  const leaveDetail = (r: number) => {
    const el = cellEl(r, D)?.querySelector<HTMLElement>('.sg-table__open') ?? cellEl(r, U);
    if (!el) return;
    setCell(stopAt(r, el.matches('.sg-table__open') ? D : U));
    if (el.matches('.sg-table__open')) { reveal(el); return; }
    el.focus({ preventScroll: true }); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };
  const focusCell = (r: number, c: number) => {
    const rr = Math.max(-1, Math.min(lastR, r)), cc = Math.max(0, Math.min(C - 1, c));
    want.current = null;   /* a newer key supersedes a cell still awaited */
    const el = cellEl(rr, cc);
    /* set on every key, also one that leaves the stop where it is (an arrow at the grid's edge): the render it
       brings puts the tab order right after every handler of the key has run */
    if (el) { setCell(stopAt(rr, cc)); if (spans(rr)) { reveal(el); return; } target(el).focus({ preventScroll: false }); el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }); return; }
    /* not rendered (virtualised): scroll it into the window, focus once rendered. Until then the stop is that place's,
       not a row's (#605): the row there now may not be the one drawn there */
    setCell({ r: rr, c: cc, k: null });
    want.current = { r: rr, c: cc, top: null };
    const b = box.current;
    if (b && rr >= P) {
      const top = (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0);
      const y = top + (isDetail(rr) ? topOf(Math.floor(rr) - P) + rowH : topOf(rr - P));
      /* (a detail from its top: it may be higher than the box) */
      if (y < b.scrollTop + top || isDetail(rr)) b.scrollTop = y - top; else if (y > b.scrollTop + b.clientHeight - rowH) b.scrollTop = y - b.clientHeight + rowH;
      want.current.top = b.scrollTop;
      measure();
    }
  };
  useIsoLayoutEffect(() => {
    const w = want.current;
    if (!w) return;
    const el = cellEl(w.r, w.c);
    if (!el) return;
    want.current = null;
    const b = box.current;
    if (b && w.top !== null && Math.abs(b.scrollTop - w.top) >= 1) b.scrollTop = w.top;
    if (b && scrolled.current !== null) scrolled.current = b.scrollTop;
    /* (#605) the stop, the place's until now, is the row's that is drawn there (the rows may have been given in
       another order since the key). The focus event says so as the cell takes the focus; when the cell has it
       already no event comes, so it is said here. A cell that cannot take the focus is not given the stop */
    const to = target(el);
    if (isFocused(to)) putStop(w.r, w.c); else to.focus({ preventScroll: true });
    /* in sight sideways too, and up and down where the details drawn with it were higher or lower than counted */
    if (wideCell(el)) reveal(el); else el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    if (b && scrolled.current !== null) scrolled.current = b.scrollTop;
    if (geo) note();
  });
  /* header rows stick one under another: each header cell's top is the offset of its row (measured; a sticky
     <thead> would not carry the sticky-left cells along in every engine) */
  const stickHead = () => {
    const h = head.current, b = box.current;
    if (!h) return;
    h.querySelectorAll<HTMLTableRowElement>(':scope > tr:not(.sg-table__busy)').forEach((tr) => {
      const top = `${tr.offsetTop}px`;
      tr.querySelectorAll<HTMLElement>(':scope > th, :scope > td').forEach((c) => { if (c.style.top !== top) c.style.top = top; });
    });
    /* the header's height: the busy line sits on its bottom edge, pinned rows stick under it, and focus scrolls clear of it */
    const hh = `${h.offsetHeight}px`;
    if (b && b.style.getPropertyValue('--_head-h') !== hh) b.style.setProperty('--_head-h', hh);
  };
  /* measured from a ResizeObserver — after the browser's own layout, never by forcing one while a dashboard
     mounts (the offsets only matter once the header is stuck, i.e. after scrolling) — and again whenever the
     header's size changes (web fonts arriving, wrapping titles, a resize) */
  /* and for other columns: a header cell that came with one has no offset yet, whatever the sizes (#604 R-164) */
  const headCells = JSON.stringify([selectable, D, cols.map((c) => [c.key, c.group ?? null])]);
  useEffect(() => {
    const h = head.current;
    if (!h) return;
    if (typeof ResizeObserver === 'undefined') { stickHead(); return; }
    const ro = new ResizeObserver(() => stickHead());
    h.querySelectorAll(':scope > tr').forEach((tr) => ro.observe(tr));
    ro.observe(h);
    return () => ro.disconnect();
  }, [groups, headCells]);
  /* the scroll range read again, for a change neither the box nor the table resizes with (#32: the held scroll let go) */
  const remeasure = useRef(() => {});
  /* (#303) more columns past the inline end: that edge fades (data.css; its direction is CSS's). Sticky columns hold
     the start, so only the end. The scroll range and the scrollbars' gutters are read when the box or
     the table changes size (first when the observer reports them, so a mount forces no layout); a scroll reads only
     scrollLeft, and only when it moved. Right to left it is 0 at the start and negative towards the end, so a negative
     one asks the direction (a style read, no layout; it can change with no resize): left to right it is an overscroll
     past the start (Safari), which reads as the start */
  useEffect(() => {
    const b = box.current, tbl = b?.querySelector(':scope > table');
    if (!b || typeof ResizeObserver === 'undefined') return;
    let range = 0, x = NaN;
    const mark = () => {
      const sl = b.scrollLeft, nx = sl >= 0 ? sl : getComputedStyle(b).direction === 'rtl' ? -sl : 0;
      if (nx === x) return;
      x = nx; b.toggleAttribute('data-sg-more-end', x < range - 0.5);
    };
    const size = () => {
      const cs = getComputedStyle(b);
      const bx = (parseFloat(cs.borderLeftWidth) || 0) + (parseFloat(cs.borderRightWidth) || 0), by = (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
      const sw = Math.max(0, b.offsetWidth - b.clientWidth - bx), sh = Math.max(0, b.offsetHeight - b.clientHeight - by);
      range = b.scrollWidth - b.clientWidth; x = NaN;
      b.style.setProperty('--_sb-w', `${sw}px`); b.style.setProperty('--_sb-h', `${sh}px`);
      mark();
    };
    remeasure.current = size;
    b.addEventListener('scroll', mark, { passive: true });
    const ro = new ResizeObserver(size); ro.observe(b); if (tbl) ro.observe(tbl);
    return () => { b.removeEventListener('scroll', mark); ro.disconnect(); };
  }, []);
  const focused = useRef<HTMLElement | null>(null);
  /* the cell gone into with F2 or Enter, until the focus leaves it: its keys are its controls' even when only one of them
     is left, so Escape still comes back out */
  const entered = useRef<HTMLElement | null>(null);
  /* roving tab stop: only the current cell (or its single control) is tabbable. Two native queries per render —
     controls not yet taken out of the tab order, and the previous stop — instead of walking every cell (a 60 × 20
     comparison renders 1,200). Inside a cell, Tab goes round its controls (onKey), so the grid stays one stop */
  /* every control and cell of this grid out of the tab order, the cell given (or its single control) in. Run on each
     render, and again as focus moves in the grid or leaves it: a control in a cell can put itself back in the tab
     order without the table rendering (SegmentedControl's radio, chosen by its arrow keys, inside a cell) */
  const restop = (b: HTMLElement, el: HTMLElement | null) => {
    /* a box unstopped below that has since been given a stop of its own (a listbox that takes the focus itself once
       it is ready) is a control of its cell from then on */
    b.querySelectorAll<HTMLElement>(`[${UNSTOPPED}]:not([tabindex="-1"])`).forEach((x) => { if (mine(x)) x.removeAttribute(UNSTOPPED); });
    b.querySelectorAll<HTMLElement>(INNER_TABBABLE).forEach((x) => { if (mine(x)) x.tabIndex = -1; });
    /* a group whose items have just lost their stops: Firefox gives a scroller with no tab stop inside one of its own
       (SegmentedControl's box scrolls), a stop per row on the way out of the grid. The box is taken out too, and is
       no control of the cell (UNSTOPPED) */
    b.querySelectorAll<HTMLElement>(GROUP_BOXES).forEach((x) => { if (mine(x)) { x.tabIndex = -1; x.setAttribute(UNSTOPPED, ''); } });
    b.querySelectorAll<HTMLElement>('[data-r][tabindex="0"]').forEach((x) => { if (mine(x)) x.tabIndex = -1; });
    if (el) target(el).tabIndex = 0;
  };
  /* (#605) the cell that holds the stop now: the stop's own, or the one standing in for it while it is not drawn.
     Asked on each render and as focus moves in the grid or leaves it, so the stand-in keeps the stop then too (focus
     going into a grid inside a cell, or out of one, had left this grid with no stop) */
  const stopCell = () => {
    const b = box.current;
    /* a virtualised stop scrolled out of the window would leave the grid with none: the nearest row in its column
       that is in sight holds it until then — not the nearest rendered one, which is an overscan row out of sight
       (behind the sticky header and pinned rows, or below the box), where focus would sit unseen and the next
       arrow key scroll the table back */
    let el = cellEl(cell.r, cell.c);
    if (!b) return el;
    if (!el && cell.r >= P && range.end > range.start && !fling) {
      const top = (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0);
      /* rows wholly in sight; when the pinned rows leave room for less than one, the row that shows more */
      const end = b.scrollTop + b.clientHeight - top;
      let first = Math.ceil(b.scrollTop / rowH), last = Math.floor(end / rowH) - 1;
      if (geo) {
        first = geo.row(b.scrollTop); last = geo.row(Math.max(0, end));
        if (topOf(first) < b.scrollTop) first++;
        if (topOf(last) + rowH > end) last--;
        if (last < first) first = last = Math.max(0, geo.row(b.scrollTop));
      } else if (last < first) { const k = Math.floor(b.scrollTop / rowH); first = last = (k + 1) * rowH - b.scrollTop >= end - (k + 1) * rowH ? k : k + 1; }
      const clamp = (i: number) => P + Math.max(range.start, Math.min(range.end - 1, i));
      /* the box is filled by one row's detail: that is what is in sight */
      const filled = !!geo && opened(P + first) && topOf(first) + rowH <= b.scrollTop;
      if (filled) el = cellEl(P + first + 0.5, 0);
      else el = cellEl(Math.floor(cell.r) < P + first ? clamp(first) : clamp(last), cell.c);
    }
    /* rows flying past are placeholders: the column's header holds the stop until they are rendered, so Tab still
       reaches the grid */
    if (!el && fling) el = cellEl(-1, cell.c);
    return el;
  };
  useIsoLayoutEffect(() => {
    const b = box.current;
    if (!b) return;
    const el = stopCell();
    restop(b, el);
    if (!el) return;
    /* the focused cell was taken away (its row scrolled out of the window, or was filtered out): focus went to the
       page and the arrow keys with it, so it moves to the stop */
    const a = document.activeElement;
    /* (#715) one in a row folding away is as good as gone: still on the page, but no longer to be used */
    const went = (x: Element | null) => !!x && (!x.isConnected || !!x.closest('.sg-table__gone') && b.contains(x));
    if (went(focused.current) && (!a || a === document.body || went(a)) && focused.current) {
      /* (#715) to the row above, or the group's heading, that its row was closed under: it may be out of the window, and no
         other row stands in for it */
      if (want.current?.up) return;
      if (cellState.up && !cellEl(cell.r, cell.c)) { focusCell(cell.r, cell.c); if (want.current) want.current.up = true; return; }
      /* (#31) out of a detail that went at once (several closed together): to its row's button, which may be out of sight */
      let was: HTMLElement | null = null;   /* this table's own detail: the focus may have been in a table in it, or this table be in one */
      for (let c = focused.current.closest<HTMLElement>(`.${DETAIL_CELL}`); c; c = c.parentElement?.closest<HTMLElement>(`.${DETAIL_CELL}`) ?? null) if (detailOf.get(c)?.grid === b.querySelector(':scope > table')) was = c;
      const i = was ? keys.indexOf(detailOf.get(was)!.key) : -1, r = P + i;
      if (i >= 0 && cellEl(r, U)) leaveDetail(r); else if (was || headingCell(el)) reveal(target(el)); else target(el).focus({ preventScroll: true });
    }
  });
  /* a control that came or went with a cell's own state, with no render of the table's: the grid may have two stops, or
     none. (Answered only when it has not just the one: the answer changes the tab order too, and is news again) */
  useControlsIn(box, () => {
    const b = box.current;
    if (!b) return;
    const el = stopCell(), stop = el && target(el);
    if ((stop && stop.tabIndex !== 0) || [...b.querySelectorAll(`[data-r][tabindex="0"], ${INNER_TABBABLE}`)].some((x) => x !== stop && mine(x))) restop(b, el);
    /* and one that went with the focus in it: back to its cell (not to another control in it), or the
       keys would be the page's */
    const was = focused.current, a = document.activeElement;
    if (el && was && !was.isConnected && (!a || a === document.body)) el.focus({ preventScroll: true });
  });
  /* read as the key is pressed: the box may have been resized since the last render */
  const pageRows = () => Math.max(1, Math.floor(((box.current?.clientHeight ?? 400) - (head.current?.offsetHeight ?? 0) - (pin.current?.offsetHeight ?? 0)) / rowH) - 1);
  /* ---- copying (#33): the chosen rows, or with none the focused one, as tab-separated text without a header; the
     browser's own copy event (Ctrl/Cmd+C, Edit › Copy), so no clipboard permission is asked for */
  const [copied, setCopied] = useState<CopyState>(null);
  const copies = useRef(0);
  const editing = (t: Element | null) => !!t?.closest('textarea, select, [contenteditable]:not([contenteditable="false"])')
    || (t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'reset'].includes(t.type));
  /* the chosen rows shown, in order; with none chosen at all, the focused row. Chosen rows a filter hides do not let
     the focused row stand in for them: the copy is then the browser's */
  const rowsText = (cell: HTMLElement | null) => {
    let out: [T, boolean][] = [];
    if (selSet.size) sorted.forEach((r, i) => { if (!isGroup(r) && selSet.has(keys[i])) out.push([r, false]); });
    else if (cell) {
      const r = +cell.dataset.r!;
      if (r >= 0 && r < P) out = [[pinnedRows[r], true]];
      else if (r >= P && r - P < sorted.length) { const row = sorted[r - P]; if (!isGroup(row)) out = [[row, false]]; }
    }
    if (!out.length || !cols.length) return null;
    return { count: out.length, text: out.map(([row, pinned]) => record(cols.map((c) => field(cellText(c, row, pinned, locale), '\t', true)), '\t')).join('\r\n') };
  };
  /* this grid's cell around a node, also from inside a shadow root in a cell (its host is in the cell) */
  const ownCell = (grid: HTMLElement, n: Element | null) => {
    for (let el = n; el; el = ((el.getRootNode() as ShadowRoot).host ?? null)) {
      if (grid.contains(el)) return cellOf(el);
    }
    return null;
  };
  const onCopy = (e: ClipboardEvent<HTMLTableElement>) => {
    const grid = e.currentTarget, doc = grid.ownerDocument, sel = doc.getSelection();
    /* the real path (into shadow roots): an editor on it, or a grid inside this one, keeps the copy */
    const path = e.nativeEvent.composedPath().filter((n): n is Element => n instanceof Element);
    const inner = path.slice(0, Math.max(0, path.indexOf(grid)));
    const focused = focusIn(grid);
    if (!copyable || e.defaultPrevented || !path.includes(grid) || (sel && !sel.isCollapsed && sel.toString() !== '') || editing(focused)
      || inner.some((n) => editing(n) || n.matches(GRID))) return;
    const at = ownCell(grid, focused) ?? ownCell(grid, inner[0] ?? null);
    /* in a row's detail (#31), the copy is the browser's */
    if (at && detailCell(at)) return;
    const got = rowsText(at);
    if (!got) return;
    e.clipboardData.setData('text/plain', got.text);
    e.preventDefault();
    setCopied({ key: String(got.count), text: got.text, ok: true, n: ++copies.current });
  };

  /* rows of their own heights (a column wraps, so every row is drawn): from row r (the header is -1), the last row
     that still fits in the view below the header and the pinned rows, going down (dir 1) or up (-1), as the fixed
     rows page; at least one row on, and the end when the rest fits. Grid rows are the pinned rows, then the body's */
  const pageTo = (r: number, dir: 1 | -1) => {
    const b = box.current, t = head.current?.parentElement as HTMLTableElement | undefined;
    if (!b || !t) return r + dir * pageRows();
    const trs = [...(pin.current?.rows ?? []), ...(t.tBodies[t.tBodies.length - 1]?.rows ?? [])].filter((x) => !x.hasAttribute('aria-hidden'));
    const room = b.clientHeight - (head.current?.offsetHeight ?? 0) - (pin.current?.offsetHeight ?? 0);
    if (r < 0 && dir < 0) return r;
    /* (#31) the open rows' details are rows of their own there: by their places, which are the rows' numbers without any */
    const place = (x: HTMLTableRowElement) => Number([...x.cells].find((c) => c.dataset.r !== undefined)?.dataset.r);
    if (geo) {
      const from = trs.findIndex((x) => place(x) === r);
      let to = r, h = 0;
      for (let i = Math.max(0, from); i >= 0 && i < trs.length; i += dir) { const at = place(trs[i]); if (at >= P) h += trs[i].offsetHeight; if (h > room) break; to = at; }
      return to === r ? beside(r, dir) : to;
    }
    let last = r, used = 0;
    /* the pinned rows stay in sight (their height is already out of the room): they cost nothing */
    for (let i = Math.max(0, r); i >= 0 && i < trs.length; i += dir) { if (i >= P) used += trs[i].offsetHeight; if (used > room) break; last = i; }
    return last === r ? r + dir : last;
  };
  /* (#31) a page down or up with rows open: a box's height on, by the rows' places, at least one row. In a detail that goes
     on past the box's edge, it is the detail that pages first */
  const pageOpen = (r: number, dir: 1 | -1) => {
    if (wraps) return pageTo(r, dir);
    const b = box.current!, room = b.clientHeight - (head.current?.offsetHeight ?? 0) - (pin.current?.offsetHeight ?? 0);
    if (r < P) return dir > 0 ? Math.max(P, P + geo!.row(Math.max(0, room - rowH))) : -1;
    const i = Math.floor(r) - P, y = topOf(i) + (isDetail(r) ? rowH : 0) + dir * (room - rowH), to = P + Math.max(0, geo!.row(Math.max(0, y)));
    if (dir > 0) return to > r ? to : beside(r, 1);
    /* up into a detail: to it, from its end, and not over it to its row */
    const up = opened(to) && y >= topOf(to - P) + rowH ? to + 0.5 : to;
    return up < r ? up : beside(r, -1);
  };
  const pageDetail = (el: HTMLElement, dir: 1 | -1) => {
    const b = box.current;
    if (!b || b.scrollHeight - b.clientHeight < 1) return false;
    const e = el.getBoundingClientRect(), v = b.getBoundingClientRect(), top = v.top + (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0), bottom = v.top + b.clientTop + b.clientHeight;
    const more = dir > 0 ? e.bottom - bottom : top - e.top;
    if (more <= 1) return false;
    b.scrollTop += dir * Math.min(more, Math.max(rowH, (bottom - top) - rowH));
    return true;
  };
  const onKey = (e: KeyboardEvent<HTMLTableElement>) => {
    /* a key a control in a cell has handled is its own (SegmentedControl's arrows); so is one in a grid inside a cell */
    if (e.defaultPrevented || (e.target as HTMLElement).closest(GRID) !== e.currentTarget) return;
    const from = cellOf(e.target as HTMLElement);
    if (!from) return;
    const r = +from.dataset.r!, c = +from.dataset.c!;
    const k = e.key, ctrl = e.ctrlKey || e.metaKey, inDetail = detailCell(from), inHead = headingCell(from), wide = inDetail || inHead;
    /* (#600) inside a cell of several controls, or with a field: the keys are the controls', but Tab and Shift+Tab go
       round the cell's controls, and Escape or F2 come back out to the cell */
    if (e.target !== from && (inDetail || entered.current === from || isComplex(controlsIn(from))) && !(ctrl && (k === 'a' || k === 'A') && (e.target as HTMLElement).matches('.sg-table__kids, .sg-table__fold'))
      && !(k === ' ' && selectable && (e.target as HTMLElement).matches('.sg-table__kids'))) {
      if (k === 'Escape' || k === 'F2') { e.preventDefault(); from.focus({ preventScroll: inDetail }); if (box.current) restop(box.current, from); return; }
      /* with Alt too: Safari's Option+Tab is its Tab through buttons and links. From what is not one of the cell's
         controls (Firefox stops on a scroller with no tab stop inside, such as a segmented control's own) Tab is the
         browser's, on out of the grid, not back into the cell */
      if (k === 'Tab' && !ctrl) {
        const stops = stopsIn(from), i = stops.findIndex((x) => x.items.some((y) => y === e.target || y.contains(e.target as Node)));
        const n = stops.length;
        if (i >= 0) { e.preventDefault(); const to = stops[(i + (e.shiftKey ? -1 : 1) + n) % n].at; if (inDetail) reveal(to); else to.focus(); }
      }
      return;
    }
    /* (#715) a group's heading: Enter folds or opens it, F2 goes in to its controls and Escape or F2 comes back out */
    if (inHead && (k === 'F2' || k === 'Escape') && e.target !== from) { e.preventDefault(); reveal(from); return; }
    if (inHead && e.target === from && (k === 'Enter' || k === ' ' || k === 'F2')) {
      e.preventDefault();
      if (k === 'Enter') toggleKids(r - P); else if (k === 'F2') { const to = stopsIn(from)[0]?.at; if (to) reveal(to); }
      return;
    }
    /* (#715) Enter on the cell that holds a row's button opens or closes the row, whatever else is in the cell */
    if (e.target === from && k === 'Enter' && c === U && r >= P && lines?.kids[r - P] && cols.length) { e.preventDefault(); toggleKids(r - P); return; }
    /* F2, or Enter when Enter is not the row's (onRowClick), goes into such a cell, at its first control */
    if (inDetail && (k === 'F2' || k === 'Enter')) { e.preventDefault(); const to = stopsIn(from)[0]?.at; if (to) reveal(to); return; }
    if (e.target === from && (k === 'F2' || (k === 'Enter' && !(onRowClick && r >= P)))) {
      const inner = controlsIn(from);
      if (isComplex(inner)) { e.preventDefault(); entered.current = from; stopsIn(from)[0].at.focus(); return; }
    }
    /* typing in a field inside a cell keeps its keys */
    if ((e.target as HTMLElement).matches(KEEPS_KEYS)) return;
    let n: [number, number] | null = null;
    /* to the cell on that side: right to left, the next column is on the left (#607 R-296) */
    const on = k === 'ArrowRight' || k === 'ArrowLeft' ? ((k === 'ArrowRight') === (dirOf(e.currentTarget) === 'ltr') ? 1 : -1) : 0;
    /* (#31) a detail is one cell: left, right, Home and End stay in it, and up and down go on in the column come from */
    if (wide && (on || ((k === 'Home' || k === 'End') && !ctrl))) { e.preventDefault(); return; }
    if (inDetail && k === ' ') return;
    /* in a table that does not scroll itself, a detail past the edge of the window, or of a panel that scrolls around the
       table, is theirs to scroll: the browser's key */
    if (inDetail && (k === 'PageDown' || k === 'PageUp') && box.current && box.current.scrollHeight - box.current.clientHeight < 1) {
      const d = from.getBoundingClientRect();
      let top = 0, bottom = innerHeight;
      for (let n = box.current.parentElement; n; n = n.parentElement) {
        if (n.scrollHeight - n.clientHeight < 1 || !/auto|scroll/.test(getComputedStyle(n).overflowY) || n === n.ownerDocument.documentElement) continue;
        const v = n.getBoundingClientRect(); top = Math.max(top, v.top); bottom = Math.min(bottom, v.bottom);
      }
      if (k === 'PageDown' ? d.bottom > bottom + 1 : d.top < top - 1) return;
    }
    if (inDetail && (k === 'PageDown' || k === 'PageUp') && pageDetail(from, k === 'PageDown' ? 1 : -1)) { e.preventDefault(); return; }
    const col = wide ? cell.c : c;
    if (on) n = [r, c + on];
    else if (k === 'ArrowDown') n = [beside(r, 1), col];
    else if (k === 'ArrowUp') n = [beside(r, -1), col];
    else if (geo && (k === 'PageDown' || k === 'PageUp')) n = [k === 'PageDown' ? Math.min(lastR, pageOpen(r, 1)) : Math.max(r < P ? -1 : P, pageOpen(r, -1)), col];
    else if (k === 'Home') n = ctrl ? [P > 0 ? 0 : P, 0] : [r, 0];
    else if (k === 'End') n = ctrl ? [lastR, C - 1] : [r, C - 1];
    else if (k === 'PageDown') n = [Math.min(P + N - 1, wraps ? pageTo(r, 1) : Math.max(r, P - 1) + pageRows()), col];
    else if (k === 'PageUp') n = [Math.max(r < P ? -1 : P, wraps ? pageTo(r, -1) : r - pageRows()), col];
    /* Space chooses the row from the cell, its checkbox or the button that opens the rows under it (Enter opens them);
       a control of the app's in a cell keeps it (#600) */
    else if (k === ' ' && selectable && r >= P && (e.target === from || from.classList.contains('sg-table__check') || (e.target as HTMLElement).matches('.sg-table__kids'))) { e.preventDefault(); toggleRow(r - P, e.shiftKey); return; }
    else if (k === 'Enter' && r >= P && onRowClick && (e.target as HTMLElement) === from) { e.preventDefault(); onRowClick(sorted[r - P] as T); return; }
    else if (ctrl && (k === 'a' || k === 'A') && selectable) { e.preventDefault(); setSel([...new Set([...sel, ...rowKeys])]); return; }
    if (!n) return;
    e.preventDefault();
    focusCell(n[0], n[1]);
  };

  /* (#715) the rows under a row, unfolding or folding away: again for each row pressed, and turned round where it is for the
     same one. Rows drawn meanwhile (the window follows the scroll) join in */
  const rolling = useRef<{ key: string; run: ReturnType<typeof moveRows> } | null>(null);
  useIsoLayoutEffect(() => {
    const was = rolling.current;
    if (was && (!move || was.key !== move.key)) { was.run.stop(); rolling.current = null; }
    const b = box.current, i = move ? keys.indexOf(move.key) : -1;
    if (!move || !b || i < 0) return;
    const done = () => setTree((x) => (x.move === move ? { ...x, move: null } : x));
    const end = (drawn = false) => { rolling.current = null; if (drawn) flushSync(done); else done(); };
    const tr = () => cellEl(P + i, U)?.closest('tr') ?? null, row = tr();
    const y = row?.getBoundingClientRect(), v = b.getBoundingClientRect();
    /* (behind the header and the summary rows is out of sight too: what is under them has been held still already) */
    if (!y || y.bottom < Math.min(0.5, y.height) + Math.max(v.top + (head.current?.offsetHeight ?? 0) + (pin.current?.offsetHeight ?? 0), 0) || y.top > Math.min(v.bottom, innerHeight)) { was?.run.stop(); end(); return; }
    /* the rows under it: the lines themselves, or those going */
    const parts = () => {
      const under: HTMLElement[] = [], after: HTMLElement[] = [];
      for (let x = tr()?.nextElementSibling as HTMLElement | null; x; x = x.nextElementSibling as HTMLElement | null) {
        if (x.classList.contains('sg-table__detail') && !under.length && !after.length && x.querySelector(`[data-r="${P + i + 0.5}"]`)) continue;
        const at = [...(x as HTMLTableRowElement).cells].find((c) => c.dataset.r)?.dataset.r;
        const mineNow = move.open ? at !== undefined && Math.floor(+at) <= P + i + move.count : x.classList.contains('sg-table__gone');
        (mineNow ? under : after).push(x);
      }
      return { under, after };
    };
    rolling.current = { key: move.key, run: moveRows({ box: b, row: row!, parts, open: move.open, chevron: () => tr()?.querySelector<SVGElement>('.sg-table__kids svg, .sg-table__fold svg') ?? null, whole: !virtual, from: was?.key === move.key ? was.run.take() : null, onEnd: end }) };
  }, [move]);
  useIsoLayoutEffect(() => { rolling.current?.run.again(); });
  useIsoLayoutEffect(() => () => { rolling.current?.run.stop(); rolling.current = null; }, []);

  const onRowClickCapture = (row: T) => (e: MouseEvent) => {
    /* (nor a press in a popover opened from the row, which React sends here from its portal) */
    if (!onRowClick || !e.currentTarget.contains(e.target as Node)) return;
    if ((e.target as HTMLElement).closest('a, button, summary, input, label, select, textarea, [contenteditable]:not([contenteditable="false"]), [role=button]')) return;
    onRowClick(row);
  };

  /* ---- (#32) resizing a column */
  const [editor, setEditor] = useState<{ key: string; el: HTMLElement } | null>(null);
  /* the shown columns as drawn: each edge in whole px, so that the widths are whole and no edge is more than half a px
     from where it was; less the empty room after the last. `took`: the columns with a share of the room left over */
  const readWidths = () => {
    const tbl = head.current!.parentElement as HTMLTableElement, b = box.current!;
    const scale = tbl.offsetWidth ? tbl.getBoundingClientRect().width / tbl.offsetWidth || 1 : 1;
    /* (no prototype: a column may be called "__proto__") */
    const pins: Record<string, number> = Object.create(null), took: string[] = [], empty = fixed ? parseFloat(getComputedStyle(tbl.querySelector<HTMLElement>(':scope > thead .sg-table__last') ?? tbl).paddingInlineEnd) - (cols[cols.length - 1]?.resizable ? 24 : 12) || 0 : 0;
    let at = 0, was = 0;
    cols.forEach((c, ci) => {
      const i = ci + U, w = cellEl(-1, i)!.getBoundingClientRect().width / scale - (i === last ? empty : 0);
      at += w;
      pins[c.key] = Math.round(at) - was; was = Math.round(at);
      if (!fixed && (auto ? parseFloat(tbl.style.getPropertyValue(`--_tbl-g${i}`)) > 0 : w - bases[i] > 0.05)) took.push(c.key);
    });
    const cs = getComputedStyle(b);
    return { pins, took, scale, room: Math.floor(b.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)) };
  };
  /* the map with this column's new width: the widths already there as they are (a hidden column's too), and with the
     first one, those of the columns that had a share of the room left over, as drawn: they would lose it and move */
  const withWidth = (key: string, w: number, { pins, took }: { pins: Record<string, number>; took: string[] }) =>
    ({ ...set, ...Object.fromEntries(took.map((k) => [k, pins[k]])), [key]: w });
  const resizeTo = (c: Column<T>, w: number) => {
    const m = readWidths(), v = Math.max(minOf(c), Math.round(w));
    if (v !== m.pins[c.key]) inPlace(() => setWidths(withWidth(c.key, v, m)), cols.indexOf(c) + U, 'start');
  };
  /* what a gesture in progress stands on: other columns or widths under it end it */
  const shape = JSON.stringify([cols.map((c) => [c.key, c.width, c.grow, c.sticky, c.group, c.resizable, c.minWidth]), selectable, D, set]);
  /* the column's change, from how far the pointer has gone, and how far the box has scrolled under it since: a column
     that scrolls has gone with it, and a frozen one has not, but the guide has */
  const follow = () => {
    const d = gesture.current, b = box.current;
    if (!d || !b) return;
    const by = b.scrollLeft - d.at;
    /* no narrower than its minimum; a column drawn narrower than that to begin with stays as it is until the pointer has
       gone as far as the minimum */
    const to = (d.px / d.m.scale + (d.frozen ? 0 : by)) * d.sign;
    d.dx = d.from + to < d.min ? Math.min(0, d.min - d.from) : Math.round(to * 100) / 100;
    b.style.setProperty('--_tbl-dx', `${d.dx}px`);
    b.style.setProperty('--_tbl-ds', `${d.frozen ? by : 0}px`);
    /* the farthest it has been scrolled meanwhile: kept wide enough for that as well */
    const far = Math.max(0, Math.abs(b.scrollLeft) - Math.abs(d.at));
    if (far > d.far) { d.far = far; b.style.setProperty('--_tbl-far', `${far}px`); }
  };
  /* widths changed while scrolled sideways: a table now too narrow for that would be scrolled back, and the edge let go
     would leave its place. An empty box over nothing (.sg-table__keep) holds the scroll range as it was. It is no part of
     the table's layout, and goes once the table reaches as far as is scrolled, or the box or the table changes size */
  const spacer = useRef<HTMLDivElement>(null), kept = useRef<string | null>(null);
  const sizes = () => { const b = box.current, tbl = head.current?.parentElement; return `${b?.clientWidth} ${tbl?.offsetWidth}`; };
  const inPlace = (change: () => void, i: number, side: 'start' | 'end') => {
    const b = box.current, x = spacer.current, was = b?.scrollLeft ?? 0;
    const at = () => { const th = cellEl(-1, i), r = th?.getBoundingClientRect(); return { frozen: !!th?.classList.contains('sg-table__sticky'), x: r ? ((dirOf(b!) === 'ltr') === (side === 'end') ? r.right : r.left) : 0 }; };
    if (!b || !x || !was) { flushSync(change); return; }
    /* only for an edge let go by hand, which is in sight; a width typed may leave the whole table short of the scroll */
    if (side === 'end') x.style.width = `${Math.ceil(Math.abs(was) + b.clientWidth)}px`;
    const from = at();
    flushSync(change);
    if (b.scrollLeft !== was) b.scrollLeft = was;
    /* a frozen column now too wide to stay so (`crowded`) has gone back under the scroll: scrolled to where it was, by
       the edge let go, or by the start its panel is opened from */
    const to = at(), tbl = head.current?.parentElement;
    if (from.frozen && !to.frozen && tbl) b.scrollLeft = was + (to.x - from.x) / (tbl.offsetWidth ? tbl.getBoundingClientRect().width / tbl.offsetWidth || 1 : 1);
    if (side === 'end') { kept.current = sizes(); unkeep(); }
  };
  const unkeep = () => {
    const b = box.current, tbl = head.current?.parentElement;
    /* (a gesture's own layout is not the one it is to be measured against) */
    if (kept.current === null || gesture.current || !b || !tbl || (kept.current === sizes() && Math.abs(b.scrollLeft) + b.clientWidth > tbl.offsetWidth + 1)) return;
    kept.current = null;
    spacer.current?.style.removeProperty('width');
    remeasure.current();
  };
  const unkeepNow = useLatest(unkeep);
  useEffect(() => {
    const b = box.current, tbl = head.current?.parentElement;
    if (!resizable || !b || !tbl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => unkeepNow.current()); ro.observe(b); ro.observe(tbl);
    return () => ro.disconnect();
  }, [resizable]);
  const letGo = () => { gesture.current = null; box.current?.style.removeProperty('--_tbl-dx'); for (const v of ['--_tbl-ds', '--_tbl-far']) box.current?.style.removeProperty(v); };
  const gripDrag = (c: Column<T>, i: number): GripDrag => ({
    start: (by) => {
      if (gesture.current) return false;
      if (flinging) endFling();
      setEditor(null);
      const m = readWidths(), b = box.current!, r = cellEl(-1, i)!.getBoundingClientRect(), br = b.getBoundingClientRect(), ltr = dirOf(b) === 'ltr';
      /* the column's end edge as drawn, from the box's own left edge, where the guide is placed */
      const empty = i === last ? r.width / m.scale - m.pins[c.key] : 0;
      const edge = ((ltr ? r.right : r.left) - br.left) / m.scale - b.clientLeft + b.scrollLeft - (empty > 1 ? (ltr ? empty : -empty) : 0);
      const sign = ltr ? 1 : -1;
      gesture.current = { by, m, from: m.pins[c.key], min: minOf(c), sign, frozen: stickyLeft[i] !== undefined, at: b.scrollLeft, far: 0, px: 0, dx: 0 };
      /* scrolled sideways, the table is kept wide enough for that until it is let go: a narrower one would be scrolled
         back, and the edge taken from under the pointer */
      flushSync(() => setLive({ pins: m.pins, key: c.key, room: m.room + Math.abs(b.scrollLeft), edge, sign, shape }));
      return true;
    },
    move: (by, px) => { if (gesture.current?.by === by) { gesture.current.px = px; follow(); } },
    end: (by, cancelled) => {
      const d = gesture.current;
      if (d?.by !== by) return;
      const w = Math.round(d.from + d.dx);
      /* back to the widths the table has, and the new ones over them, in one paint: an app that does not take them
         sees the column go back */
      const same = cancelled || w === d.from, change = () => { letGo(); setLive(null); if (!same) setWidths(withWidth(c.key, w, d.m)); };
      if (!same) inPlace(change, i, 'end');
      /* as it was, a scroll already held with it */
      else { flushSync(change); if (kept.current !== null) { kept.current = sizes(); unkeep(); } }
    },
    holds: (by) => gesture.current?.by === by,
    drop: (by) => { if (gesture.current?.by === by) { letGo(); setLive(null); } },
  });
  /* columns or widths changed by the app during a gesture: it ends as cancelled, and the rest of it moves nothing */
  useIsoLayoutEffect(() => { if (live && live.shape !== shape) { letGo(); setLive(null); } }, [shape]);
  /* the guide is as tall as the table, which a column that wraps changes as it is dragged */
  const guide = useRef<HTMLDivElement>(null);
  useIsoLayoutEffect(() => {
    const tbl = head.current?.parentElement, g = guide.current;
    if (!live || !tbl || !g) return;
    const fit = () => { g.style.height = `${tbl.offsetHeight}px`; };
    fit();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(fit); ro.observe(tbl);
    return () => ro.disconnect();
  }, [live]);
  /* the panel goes with its column */
  const edited = editor && cols.find((c) => c.key === editor.key && c.resizable);
  useEffect(() => { if (editor && !edited) setEditor(null); }, [editor, edited]);

  /* ---- header */
  const sortIcon = (c: Column<T>) => {
    const on = sortState?.key === c.key ? sortState.dir : null;
    /* two chevrons: unsorted shows both (on hover or focus where there is a pointer that hovers, always where there
       is none); a direction keeps its chevron and slides it to the middle (transform and opacity only — the CSS \`d\`
       property, which could morph the path, does not exist in WebKit) */
    return (
      <svg className="sg-table__sort" data-dir={on ?? undefined} viewBox="0 0 12 12" aria-hidden="true">
        <path className="sg-table__sort-up" d="M3.5 5L6 2.5 8.5 5" /><path className="sg-table__sort-down" d="M3.5 7L6 9.5 8.5 7" />
      </svg>
    );
  };
  /* a meter's own bar width, when it is one (else the stylesheet's 40 px) */
  const barWidth = (w: unknown) => (typeof w === 'number' && Number.isFinite(w) && w > 0 ? w : undefined);
  /* a grip reaches 12 px into the next header, which is drawn over this one: a resizable table's headers stack the
     other way, the frozen ones still over the rest */
  const headZ = (i: number) => (stickyLeft[i] !== undefined ? 2 : 1) * (C + 7) - i;
  const th = (c: Column<T>, ci: number, rowSpan?: number) => {
    const colIdx = ci + U;
    const aria = sortState?.key === c.key ? (sortState.dir === 'asc' ? 'ascending' : 'descending') : c.sortable ? 'none' : undefined;
    const title = <span className={cx('sg-table__title', !!c.description && 'sg-table__title--term')}>{c.header}</span>;
    /* (#32) a header with a grip is named by its words alone, and says how its controls are reached when it holds more
       than one */
    const words = c.resizable ? `${id}-c${colIdx}` : undefined;
    const inner = (
      <span className="sg-table__head" id={words}>
        {/* the arrow sits on the title's line, beside the title: beside the whole head it stood off by as much as a
            second line was longer than the title */}
        {c.sortable ? <span className="sg-table__titleline">{title}{sortIcon(c)}</span> : title}
        {/* when any column has a second line, the others keep an empty one, so every title sits on the same line */}
        {c.subheader ? <span className="sg-table__sub">{c.subheader}</span> : anySub && <span className="sg-table__sub" aria-hidden="true">{'\u00a0'}</span>}
      </span>
    );
    const body = c.sortable ? (
      <button type="button" className="sg-table__sortbtn" onClick={() => nextSort(c)}>{inner}</button>
    ) : c.description ? <span tabIndex={-1} className="sg-table__headtxt">{inner}</span> : inner;
    /* a meter's secondary text comes after the numbers: the title keeps its room, to end over the numbers (data.css) */
    const placed = c.description ? <Tooltip content={c.description} placement="top">{body}</Tooltip> : body;
    const w = barWidth(c.meter?.width);
    return (
      <th key={c.key} scope="col" rowSpan={rowSpan} aria-sort={aria} data-r={-1} data-c={colIdx} data-tree={(branched && ci === 0) || undefined} tabIndex={-1} data-align={alignOf(c)} data-auto={c.width === 'auto' || undefined} data-held={(c.width === 'auto' && widthOf(c) !== 'auto') || undefined}
        className={colClass(colIdx, ci)}
        aria-labelledby={words} aria-describedby={c.resizable && (c.sortable || c.description) ? `${id}-keys` : undefined}
        style={resizable ? { ...cellStyle(colIdx, c), zIndex: headZ(colIdx) } : cellStyle(colIdx, c)}>
        {c.meter?.secondary && alignOf(c) === 'end'
          ? <span className="sg-table__meter-head" style={w === undefined ? undefined : ({ '--_mt-b': `${w}px` } as CSSProperties)}>{placed}</span> : placed}
        {c.resizable && <ResizeGrip label={t.resizeColumn(headerTextOf(c, c.key))} open={editor?.key === c.key} on={gripDrag(c, colIdx)} onPress={(el) => setEditor((was) => (was?.key === c.key ? null : { key: c.key, el: el.closest('th')! }))} />}
      </th>
    );
  };
  const toggleHead = (rowSpan?: number) => D >= 0 && (
    <th key="sg:open" scope="col" rowSpan={rowSpan} className={ownClass(D)} style={resizable ? { ...stickAt(D), zIndex: headZ(D) } : stickAt(D)} data-r={-1} data-c={D} tabIndex={-1}><span className="sg-visually-hidden" lang={langOf('details')}>{t.details}</span></th>
  );
  const groupRow = () => {
    const out: ReactNode[] = [];
    if (selectable) out.push(<th key="sel" rowSpan={2} className="sg-table__sticky sg-table__check" style={resizable ? { ...checkStyle, zIndex: headZ(0) } : checkStyle} data-r={-1} data-c={0} tabIndex={-1}>{selectAllBox}</th>);
    if (D >= 0) out.push(toggleHead(2));
    let i = 0;
    while (i < cols.length) {
      const g = cols[i].group;
      if (!g) { out.push(th(cols[i], i, 2)); i++; continue; }
      let j = i; while (j < cols.length && cols[j].group === g) j++;
      /* a group made only of frozen columns stays with them */
      const first = i + U, frozen = cols.slice(i, j).every((_, k) => stickyLeft[first + k] !== undefined);
      out.push(<th key={`g-${g}-${i}`} scope="colgroup" colSpan={j - i} className={cx('sg-table__group', frozen && 'sg-table__sticky', frozen && first + (j - i) - 1 === lastSticky && 'sg-table__sticky--last', lineAfter(j - 1) && 'sg-table__vline', j === cols.length && (fixed || cols[j - 1].resizable) && 'sg-table__last')} style={frozen ? { ...stickAt(first), ...(resizable && { zIndex: headZ(first) }) } : undefined}><span>{g}</span></th>);
      i = j;
    }
    return out;
  };
  /* the selection is the table's, not a form's: `form=""` (no form has that id) keeps its checkboxes out of any form
     around the table, so a reset of it does not untick them while the rows stay selected */
  const selectAllBox = (
    <Checkbox className="sg-table__checkbox" form="" aria-label={labels.selectAll ?? t.selectAll} lang={langOf('selectAll', labels.selectAll)} checked={allOn} indeterminate={someOn} onChange={toggleAll} disabled={!rowKeys.length} />
  );

  /* ---- body */
  /* a row's checkbox: named by the app's words for the row (blank: as if none); else by the built-in words and the
     row's header cell, the first column shown, in the language's order ("Select row Alice", "Alice 행 선택"), so that
     each says which row it selects. The built-in words sit in one hidden span per table */
  const headerFirst = languageOf(locale) === 'ko';
  const selectName = (row: T, ri: number) => {
    const own = labels.selectRow?.(row);
    if (own?.trim()) return { 'aria-label': own };
    return cols.length ? { 'aria-labelledby': headerFirst ? `${id}-h${ri} ${id}-sel` : `${id}-sel ${id}-h${ri}` } : { 'aria-label': t.selectRow, lang: langOf('selectRow') };
  };
  /* (#31) the button that opens a row, named the same way ("Details for Alice", "Alice 상세 정보") */
  const detailName = (row: T, ri: number) => {
    const own = labels.detail?.(row);
    if (own?.trim()) return { 'aria-label': own };
    return cols.length ? { 'aria-labelledby': headerFirst ? `${id}-h${ri} ${id}-det` : `${id}-det ${id}-h${ri}` } : { 'aria-label': t.details, lang: langOf('details') };
  };
  /* (#715) and the one that shows the rows under a row ("Rows under Alice", "Alice 하위 행") */
  const kidsName = (row: T, ri: number) => {
    const own = labels.childRows?.(row);
    return own?.trim() ? { 'aria-label': own } : { 'aria-labelledby': headerFirst ? `${id}-h${ri} ${id}-kid` : `${id}-kid ${id}-h${ri}` };
  };
  /* (#600) the device's time zone, read once per render and only when a date is shown: the zone can change while a
     page is open (travel), and a formatter keeps the one it was made in */
  let zone: string | undefined;
  const zoneOf = () => (zone ??= new Intl.DateTimeFormat().resolvedOptions().timeZone);
  /* a missing value shows "–" and is read as "None" (an aria-label on a span without a role is not read); in a summary
     row an empty cell is "not applicable" and stays blank */
  const noneMark = (pinned: boolean) => (pinned ? null : <span className="sg-table__none"><span aria-hidden="true">–</span><span className="sg-visually-hidden" lang={wordLang(undefined, words.keyValue, 'empty')}>{none}</span></span>);
  /* (#563) a meter cell: [bar][number][secondary] in slots of the column's widths, the same in every row (data.css,
     .sg-table__meter), so they line up with no measuring. The bar is decorative (the number is the content): hidden,
     no role, no focus stop; a summary row or a missing amount keeps its slot, empty. The number is the column's
     `render`, else the meter's `format`, else the field; a space between it and the secondary text is read and
     copied, as the slots' gap is not.
     Text (format, the field, secondary) goes through the same conversion as copying and CSV, and sits in a <bdi> of its
     own direction inside its slot, so "52.4 s" or "−13 s" keeps its order in a right-to-left table: the direction of
     its first strong character, or left to right when it has none ("×2.6"). The slot keeps the alignment; the <bdi>
     is cut with an ellipsis at the end of its own text. A `render` result is the app's markup: it is not wrapped, and
     its slot does not clip it (data-render), so a link or button in it keeps its focus ring */
  const isolated = (v: string | number) => { const s = String(v); return <bdi className="sg-table__meter-val" dir={/\p{L}/u.test(s) ? 'auto' : 'ltr'}>{s}</bdi>; };
  const meterCell = (c: Column<T>, m: ColumnMeter<T>, row: T, ri: number, pinned: boolean, isSel: boolean) => {
    const num = c.render ? c.render(row, { index: ri, selected: isSel, pinned }) : valueText(meterNumber(c, row, pinned, locale));
    const sec = m.secondary ? valueText(m.secondary(row, { pinned, locale })) : '';
    const amount = pinned ? null : meterAmount(c, row), sc = scales.get(c.key);
    let bar: ReactNode = null;
    if (amount !== null && sc) {
      const p = meterShare(amount, sc.min, sc.max);
      const tone = (typeof m.tone === 'function' ? m.tone(row) : m.tone) ?? 'neutral';
      /* BarMeter's look, in classes of the table's own: a table alone does not take BarMeter into an app's bundle */
      bar = <span className="sg-table__meter-track" data-tone={tone}><span className="sg-table__meter-fill" style={{ width: `${(p * 100).toFixed(2)}%` }} /></span>;
    }
    /* a bar set shorter than the sliver it would be hidden at (12 px) is never hidden for being short */
    const w = barWidth(m.width);
    return (
      <span className="sg-table__meter" data-secondary={m.secondary ? '' : undefined} data-short-bar={w !== undefined && w < 12 ? '' : undefined}
        style={w === undefined ? undefined : ({ '--_mt-b': `${w}px` } as CSSProperties)}>
        <span className="sg-table__meter-bar" aria-hidden="true">{bar}</span>
        <span className="sg-table__meter-num" data-render={c.render ? '' : undefined}>{isEmpty(num) ? noneMark(pinned) : c.render ? (num as ReactNode) : isolated(num as string | number)}</span>
        {m.secondary && <span className="sg-table__meter-sec"><span className="sg-table__meter-text">{sec !== '' && <><span className="sg-table__meter-sp"> </span>{isolated(sec)}</>}</span></span>}
      </span>
    );
  };
  const renderCells = (row: T, ri: number, gridRow: number | undefined, pinned: boolean, isSel: boolean, line = lines && !pinned ? { nth: lines.nth[ri], indent: lines.indent[ri], kids: lines.kids[ri], open: lines.open[ri] } : null) => (
    <>
      {selectable && (
        <td className="sg-table__sticky sg-table__check" style={checkStyle} data-r={gridRow} data-c={gridRow === undefined ? undefined : 0} tabIndex={-1}>
          {/* rows: the library checkbox's markup, look and motion (the tick draws in), written out here instead of a
              <Checkbox> per row — no hooks per row while a virtualised table mounts rows by the dozen */}
          {!pinned && (
            <label className="sg-check sg-table__checkbox">
              <input type="checkbox" className="sg-check__input" form="" checked={isSel}
                {...(gridRow === undefined ? null : selectName(row, ri))}
                onChange={() => {}} onClick={(e) => { e.stopPropagation(); toggleRow(ri, e.shiftKey); }} />
              <span className="sg-check__box" aria-hidden="true"><svg className="sg-check__mark" viewBox="0 0 16 16"><path className="sg-check__tick" d="M3.5 8.4l3 3 6-6.6" /></svg></span>
            </label>
          )}
        </td>
      )}
      {D >= 0 && (
        <td className={ownClass(D)} style={stickAt(D)} data-r={gridRow} data-c={gridRow === undefined ? undefined : D} tabIndex={-1}>
          {!pinned && (!canExpand || canExpand(row)) && (
            <button type="button" className="sg-table__open" aria-expanded={gridRow !== undefined && open.keys.has(keys[ri])} aria-controls={gridRow !== undefined && open.keys.has(keys[ri]) ? `${id}-d${ri}` : undefined} {...(gridRow === undefined ? null : detailName(row, ri))}
              onClick={() => toggleOpen(keys[ri])}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5l6.5 6.5L9 18.5" /></svg>
            </button>
          )}
        </td>
      )}
      {cols.map((c, ci) => {
        const colIdx = ci + U;
        /* (#600) a date is written in the device's time zone, which the server's may not be: it waits for the page to
           be hydrated, so the two match (a table rendered in the browser has it at once) */
        let wait = false, v: unknown;
        if (c.meter) v = meterCell(c, c.meter, row, line?.nth ?? ri, pinned, isSel);
        else if (c.render) v = c.render(row, { index: line?.nth ?? ri, selected: isSel, pinned });
        else {
          const own = (row as Record<string, unknown>)[c.key];
          wait = !client && own instanceof Date && !isEmpty(own);
          v = wait ? null : own instanceof Date ? shownValue(own, locale, zoneOf()) : shownValue(own, locale);
        }
        const Tag = ci === 0 ? 'th' : 'td';
        /* (#733 R-302) in a table that draws only the rows in sight, a cell of several blocks is cut to the row as one:
           each cut on its own, they stacked past it, and every row below stood lower than the scroll counted. What a
           component draws is not known here, so it is taken as several too. (By the height given, not by whether only some rows
           are drawn: that may change as columns are shown, and what is in a cell would start again) */
        const held = maxHeight !== undefined && !!c.render && !c.meter && (Array.isArray(v) || (isValidElement(v) && typeof v.type !== 'string'));
        const content = wait ? null : isEmpty(v) ? noneMark(pinned) : held ? <div className="sg-table__fit">{v as ReactNode}</div> : (v as ReactNode);
        /* (#715) the first column shown carries the tree: the row's level, its button (or the button's room), its content */
        const branch = ci === 0 && branched ? line : null;
        return (
          <Tag key={c.key} {...(Tag === 'th' ? { scope: 'row', id: pinned || branch || gridRow === undefined ? undefined : `${id}-h${ri}` } : {})} data-r={gridRow} data-c={gridRow === undefined ? undefined : colIdx} tabIndex={-1} data-align={alignOf(c)} data-wrap={(c.wrap && !pinned && !c.meter) || undefined} data-auto={c.width === 'auto' || undefined} data-held={(c.width === 'auto' && widthOf(c) !== 'auto') || undefined}
            className={colClass(colIdx, ci)}
            style={cellStyle(colIdx, c)}>
            {branch ? (
              <span className="sg-table__branch" style={{ ['--_lvl' as string]: branch.indent } as CSSProperties}>
                {branch.kids
                  ? <button type="button" className="sg-table__open sg-table__kids" aria-expanded={branch.open} {...(gridRow === undefined ? null : kidsName(row, ri))} onClick={() => toggleKids(ri)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5l6.5 6.5L9 18.5" /></svg></button>
                  : <span className="sg-table__kids" />}
                <span className="sg-table__branch-text" data-align={c.meter && alignOf(c)} data-auto={(c.meter && c.width === 'auto') || undefined} data-held={(c.meter && c.width === 'auto' && widthOf(c) !== 'auto') || undefined} id={gridRow === undefined ? undefined : `${id}-h${ri}`}>{content}</span>
              </span>
            ) : content}
          </Tag>
        );
      })}
    </>
  );

  /* folding away, they are the same rows to React as before: what is in their cells keeps its state */
  const goneUnder = (key: string) => (move?.key !== key ? [] : move.gone.map((g) => (
    <Fragment key={g.key}>
      <tr className="sg-table__gone" aria-hidden="true" inert={INERT} aria-selected={selectable ? selSet.has(g.key) : undefined} data-muted={rowState?.(g.row)?.muted || undefined} data-highlighted={rowState?.(g.row)?.highlighted || undefined}>{renderCells(g.row, g.index, undefined, false, selSet.has(g.key), g)}</tr>
    </Fragment>
  )));
  const gapTo = (first: boolean) => (first && after && after.start > range.end ? [<tr key="sg:gap" aria-hidden="true" style={{ height: topOf(after.start) - topOf(range.end) }} />] : []);
  /* (#715) a group's heading: one cell across the table, in view as the columns scroll; its button is named by its text */
  const heading = (g: Group<T>, ri: number, first: boolean) => {
    const own = labels.group?.(g.key), gid = `${id}-g${ri}`;
    return [...gapTo(first), (
      <tr key={g.line} className="sg-table__band" aria-rowindex={(groups ? 3 : 2) + P + ri + (geo ? geo.above(ri) : 0)} aria-level={1} aria-posinset={lines!.pos[ri]} aria-setsize={lines!.size[ri]} aria-expanded={lines!.open[ri]}>
        <td colSpan={Math.max(1, C)} className={BAND_CELL} data-tree={(!!childRows && U > 0) || undefined} data-r={P + ri} data-c={0} tabIndex={-1}>
          <div className="sg-table__band-view">
            <button type="button" className="sg-table__open sg-table__fold" aria-expanded={lines!.open[ri]} {...(own?.trim() ? { 'aria-label': own } : { 'aria-labelledby': gid })} onClick={() => toggleKids(ri)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5.5l6.5 6.5L9 18.5" /></svg></button>
            <GroupLabel id={gid} onChange={() => { if (box.current) restop(box.current, stopCell()); }}>{groupLabel ? groupLabel(g.key, g.rows) : g.key.trim() ? g.key : langOf('unnamedGroup') ? <span lang={langOf('unnamedGroup')}>{t.unnamedGroup}</span> : t.unnamedGroup}</GroupLabel>
            {rowCount === undefined && <span className="sg-table__band-count"><span aria-hidden="true">{g.rows.length.toLocaleString(locale)}</span><span className="sg-visually-hidden" lang={langOf('groupRows')}>{t.groupRows(g.rows.length)}</span></span>}
          </div>
        </td>
      </tr>
    ), ...goneUnder(g.line)];
  };

  const minWidth = baseSum;
  const showSkeleton = loading && N === 0;
  /* (#808) the rows before this page. The details open on the other pages are not known: the total and the places count
     this page's alone. Rows still shown from before the server had fewer count as the total, so that the last row, or its
     detail, is never past it */
  const before = !lines && rowCount !== undefined && Number.isInteger(rowOffset) && rowOffset > 0 && rowOffset + N <= rowCount ? rowOffset : 0;
  const total = lines && rowCount !== undefined ? -1 : Math.max(rowCount ?? N, N) + P + (groups ? 2 : 1) + open.at.length;
  const table = (
    /* tabIndex -1: Firefox makes a scrolling box a tab stop of its own; here the grid's single tab stop scrolls it */
    <div ref={boxRef} {...rest} tabIndex={-1} className={cx('sg-table', `sg-table--${density}`, loading && 'sg-table--loading', resizable && 'sg-table--resizable', virtual && 'sg-table--virtual', maxHeight !== undefined && 'sg-table--scroll-y', auto && 'sg-table--auto', anchored && 'sg-table--anchored', className)} style={{ maxHeight, ...style, ...((hasDetail || !!parts) && { ['--_tbl-own' as string]: U, ...(boxW > 0 && { ['--_tbl-view' as string]: `${boxW}px` }) }), ['--_rh' as string]: `${rowH}px`, ['--_pin-h' as string]: `${P * rowH}px`, ['--_stick-w' as string]: auto ? '0' : live && stickyLeft[liveAt] !== undefined ? `calc(${stickyW}px + var(--_tbl-dx, 0px))` : `${stickyW}px` } as CSSProperties}
      /* the table's own scroll and fling bookkeeping always runs, followed by the app's handlers */
      onScroll={(e) => { onScroll?.(); if (gesture.current) follow(); else unkeep(); refreeze(); appScroll?.(e); }} onPointerDown={(e) => { if (flinging) endFling(); appPointerDown?.(e); }} aria-busy={loading || undefined}>
      {resizable && <span id={`${id}-keys`} lang={langOf('headerKeys')} hidden>{t.headerKeys}</span>}
      {selectable && cols.length > 0 && <span id={`${id}-sel`} lang={langOf('selectRow')} hidden>{t.selectRow}</span>}
      {D >= 0 && cols.length > 0 && <span id={`${id}-det`} lang={langOf('rowDetail')} hidden>{t.rowDetail}</span>}
      {childRows && cols.length > 0 && <span id={`${id}-kid`} lang={langOf('rowsUnder')} hidden>{t.rowsUnder}</span>}
      <table role={lines ? 'treegrid' : 'grid'} aria-label={label} aria-describedby={describedBy} aria-rowcount={total} aria-colcount={C} aria-multiselectable={selectable || undefined} style={{ ...(hasDetail && !cols.length ? { width: baseSum } : null), ...(auto ? autoStart : fixed ? { minWidth: 0, width: `calc(${baseSum}px${live ? ' + var(--_tbl-dx, 0px)' : ''} + var(--_tbl-rest))` } : { minWidth }), ...endPad } as CSSProperties} onKeyDown={onKey} onCopy={onCopy}
        onBlur={(e) => {
          /* focus left the grid (a click elsewhere, Tab away): the grid no longer holds it, and must not take it
             back when that cell scrolls out of the window later. A cell taken out of the document loses focus
             without this mattering, so it is decided once the removal is done */
          const t = e.target as HTMLElement, to = e.relatedTarget as Node | null;
          if (to && e.currentTarget.contains(to)) return;
          if (box.current) restop(box.current, stopCell());
          want.current = null;   /* a cell asked for by a key, not yet rendered, must not pull focus back later */
          queueMicrotask(() => { if (focused.current === t && t.isConnected && !isFocused(t)) focused.current = entered.current = null; });
        }}
        onFocus={(e) => {
          if (flinging) endFling();
          focused.current = e.target as HTMLElement;
          /* focus in a grid inside a cell is that grid's: this one only takes its own controls out of the tab order */
          const el = cellOf(e.target as HTMLElement);
          if (el !== entered.current || e.target === el) entered.current = null;
          if (box.current) restop(box.current, el ?? stopCell());
          if (el) putStop(+el.dataset.r!, +el.dataset.c!);
        }}>
        {/* an 'auto' table: no width on an 'auto' column; a px column's is its own plus its share of the room */}
        <colgroup>{auto
          ? bases.map((w, i) => { const c = colAt(i); return <col key={i} style={isAuto(i) ? undefined : { width: c ? `calc(${w}px + var(--_tbl-g${i}, 0px)${dx(i)}${live && i === last ? ' + var(--_tbl-rest)' : ''})` : w }} />; })
          : widths.map((w, i) => <col key={i} style={{ width: fixed && (i === last || i === liveAt) ? `calc(${w}px${dx(i)}${i === last ? ' + var(--_tbl-rest)' : ''})` : w }} />)}</colgroup>
        <thead ref={head}>
          {groups ? (
            <>
              <tr aria-rowindex={1}>{groupRow()}</tr>
              <tr aria-rowindex={2}>{cols.map((c, ci) => (c.group ? th(c, ci) : null))}</tr>
            </>
          ) : (
            <tr aria-rowindex={1}>
              {selectable && <th className="sg-table__sticky sg-table__check" style={resizable ? { ...checkStyle, zIndex: headZ(0) } : checkStyle} data-r={-1} data-c={0} tabIndex={-1}>{selectAllBox}</th>}
              {toggleHead()}
              {cols.map((c, ci) => th(c, ci))}
            </tr>
          )}
          {loading && N > 0 && <tr className="sg-table__busy" aria-hidden="true"><td colSpan={C}><span /></td></tr>}
        </thead>
        {P > 0 && (
          <tbody ref={pin} className="sg-table__pinned">
            {pinnedRows.map((row, i) => <tr key={rowKey(row)} aria-rowindex={(groups ? 3 : 2) + i} style={{ ['--_pi' as string]: i } as CSSProperties}>{renderCells(row, i, i, true, false)}</tr>)}
          </tbody>
        )}
        <tbody>
          {showSkeleton && Array.from({ length: 6 }, (_, i) => (
            <tr key={`sk${i}`} aria-hidden="true">{Array.from({ length: C }, (_, j) => {
              /* placed like the cells they stand in for: same alignment, same frozen columns */
              const col = colAt(j);
              return (
                <td key={j} data-align={col ? alignOf(col) : 'center'} data-auto={col?.width === 'auto' || undefined} data-held={(col?.width === 'auto' && widthOf(col) !== 'auto') || undefined} className={cx(col ? colClass(j, j - U) : ownClass(j))}
                  style={cellStyle(j, col)}>
                  {j !== D && <Skeleton width={col ? `${50 + ((i * 7 + j * 13) % 40)}%` : 22} height={col ? undefined : 22} radius={col ? undefined : 7} />}
                </td>
              );
            })}</tr>
          ))}
          {!loading && N === 0 && (
            <tr><td colSpan={C} className="sg-table__empty" lang={langOf('empty', empty ?? labels.empty)}>{empty ?? labels.empty ?? t.empty}</td></tr>
          )}
          {virtual && range.start > 0 && <tr aria-hidden="true" style={{ height: topOf(range.start) }} />}
          {fling && (
            <tr aria-hidden="true" className="sg-table__fling" style={{ height: (range.end - range.start) * rowH }}>{Array.from({ length: C }, (_, j) => {
              const col = colAt(j);
              return <td key={j} data-bar={col ? alignOf(col) : undefined}
                className={col ? colClass(j, j - U) : ownClass(j)}
                style={stickAt(j)} />;
            })}</tr>
          )}
          {!fling && [range, ...(after ? [after] : [])].flatMap((part) => sorted.slice(part.start, part.end).flatMap((row, k) => {
            if (isGroup(row)) return heading(row, part.start + k, part === after && !k);
            const ri = part.start + k, key = keys[ri], isSel = selSet.has(key), st = rowState?.(row);
            /* open, or closed and still folding away; its place in the grid counts the details above it */
            const isOpen = open.keys.has(key), index = (groups ? 3 : 2) + P + before + ri + (geo ? geo.above(ri) : 0);
            const drawn = (
              <Fragment key={key}>
                <tr aria-rowindex={index} aria-selected={selectable ? isSel : undefined} {...(lines && { 'aria-level': lines.level[ri], 'aria-posinset': lines.pos[ri], 'aria-setsize': lines.size[ri], 'aria-expanded': lines.kids[ri] ? lines.open[ri] : undefined })} data-muted={st?.muted || undefined} data-highlighted={st?.highlighted || undefined}
                  className={cx(onRowClick && 'sg-table__row--action', (isOpen || folds.run.has(key)) && 'sg-table__row--open')} onClick={onRowClickCapture(row)} onFocusCapture={lines ? (e) => { inRow.current = { key, el: e.target as HTMLElement, row: e.currentTarget }; } : undefined}>
                  {renderCells(row, ri, P + ri, false, isSel)}
                </tr>
                {renderDetail && (isOpen || folds.run.has(key)) && (
                  <DetailRow rowKey={key} open={isOpen} move={folds.run.has(key)} r={P + ri + 0.5} index={index + 1} span={C} id={`${id}-d${ri}`} now={virtual || anchored}
                    onHeight={(h, drawn) => tell(key, h, drawn)} onEnd={() => landed(key)} button={() => { const el = cellEl(P + ri, D); return el?.querySelector<HTMLElement>('.sg-table__open') ?? cellEl(P + ri, U); }}
                    onLeave={() => leaveDetail(P + ri)} onChange={() => { if (box.current) restop(box.current, stopCell()); }}>
                    {isOpen ? renderDetail(row) : null}
                  </DetailRow>
                )}
              </Fragment>
            );
            return [...gapTo(part === after && !k), drawn, ...goneUnder(key)];
          }))}
          {virtual && (after ?? range).end < N && <tr aria-hidden="true" style={{ height: topOf(N) - topOf((after ?? range).end) }} />}
        </tbody>
      </table>
      {copyable && <CopyStatus state={copied} done={copied ? (labels.copied ?? t.copied)(+copied.key) : ''} failed="" lang={langOf('copied', labels.copied)} />}
      <span className="sg-visually-hidden" aria-live="polite">{sortState ? (sortState.dir === 'asc' ? sortSaid(sortState.key, 'sortedAsc', labels.sortedAsc) : sortSaid(sortState.key, 'sortedDesc', labels.sortedDesc)) : wasSorted.current !== null ? sortSaid(wasSorted.current, 'sortCleared') : ''}</span>
      {resizable && <div ref={spacer} className="sg-table__keep" aria-hidden="true" />}
      {live && <div ref={guide} className="sg-table__guide" aria-hidden="true" style={{ left: `calc(${live.edge}px + ${live.sign} * var(--_tbl-dx, 0px) + var(--_tbl-ds, 0px))` }} />}
    </div>
  );
  if (!resizable) return table;
  const editedW = edited && typeof widthOf(edited) === 'number' && fixed ? (widthOf(edited) as number) : null;
  const name = edited ? t.columnWidth(headerTextOf(edited, edited.key)) : '';
  return (
    <>
      {table}
      {/* from the header's start, which a change of its width leaves where it is: at its end, the buttons would leave the
          pointer at every step */}
      <Popover open={!!edited} onClose={() => setEditor(null)} anchor={editor?.el ?? null} placement="bottom-start" aria-label={name} width={248} className="sg-table__widths">
        {edited && <WidthPanel name={name} locale={locale} value={editedW} cell={editor!.el} read={() => readWidths().pins[edited.key]} min={minOf(edited)} words={t} langOf={langOf}
          onWidth={(w) => resizeTo(edited, w)} onReset={Object.keys(set).length ? () => setWidths({}) : undefined} />}
      </Popover>
    </>
  );
}) as <T>(p: DataTableProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;

/* ================================================================================================ ColumnChooser (0.6)
   Which columns a DataTable shows: a button that opens a popover of checkboxes, grouped like the table's header
   (a group's own checkbox shows or hides it whole, indeterminate when partly shown). Columns that are not hideable
   — sticky ones by default, they say which row is which — are listed checked and locked, and the last shown
   column cannot be hidden. The page owns the hidden keys and gives the same list to the table. */
export type ColumnChooserProps<T> = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'hidden' | 'type' | 'aria-haspopup' | 'aria-expanded'> & {
  /** the same columns the table gets (their groups become the panel's sections) */
  columns: readonly Column<T>[];
  /** keys of the hidden columns; pass the same list to the table's `hiddenColumns` */
  hidden: readonly string[];
  /** called with the new hidden keys when a box is changed */
  onHiddenChange: (keys: string[]) => void;
  /** the button's text (default "Columns", or 열 in Korean) */
  label?: ReactNode;
  /** the button's look */
  variant?: ButtonVariant;
  /** the button's size */
  size?: 'sm' | 'md';
  /** an icon before the button's text */
  icon?: ReactNode;
  /** where the panel opens from the button (default `'bottom-end'`: below it, their end edges aligned, mirrored in
      right-to-left layouts); it flips and shifts to stay on screen like any popover */
  placement?: Placement;
  labels?: { panel?: string; showAll?: string; count?: (shown: number, total: number) => string };
};

export const ColumnChooser = /* @__PURE__ */ forwardRef(function ColumnChooser<T>({ columns, hidden, onHiddenChange, label: labelProp, variant = 'neutral', size = 'sm', icon, placement = 'bottom-end', labels = {}, className, 'aria-describedby': appDescribedBy, onClick, ...rest }: ColumnChooserProps<T>, ref: Ref<HTMLButtonElement>) {
  const t = useMessages().table, lang = useWordLang();
  const label = labelProp ?? t.columns, labelLang = lang(labelProp, t, 'columns');
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const btnRef = useMemo(() => mergeRefs(ref, btn), [ref]);
  const can = (c: Column<T>) => c.hideable ?? !c.sticky;
  /* as the table reads them: a column that cannot be hidden here and is hidden all the same (the app's doing, or it was
     hidden before it was frozen) is not shown, and can be put back */
  const off = new Set(hidden.filter((k) => columns.some((c) => c.key === k)));
  const shown = columns.length - off.size;
  const set = (keys: string[], show: boolean) => {
    const next = new Set(off);
    for (const k of keys) show ? next.delete(k) : next.add(k);
    /* never hide everything: keep the first of these on if nothing else would show */
    if (next.size >= columns.length) next.delete(keys[0]);
    onHiddenChange(columns.filter((c) => next.has(c.key)).map((c) => c.key));
  };
  /* sections in column order: a run of one group is one section; ungrouped columns sit in unnamed ones */
  const sections: { group?: string; cols: Column<T>[] }[] = [];
  for (const c of columns) {
    const last = sections[sections.length - 1];
    if (last && last.group === c.group) last.cols.push(c); else sections.push({ group: c.group, cols: [c] });
  }
  const text = (h: ReactNode, key: string) => (typeof h === 'string' || typeof h === 'number' ? h : key);
  const count = labels.count?.(shown, columns.length) ?? `${shown}/${columns.length}`;
  const id = useStableId('sg-colchooser');
  const panelLang = lang(labels.panel ?? (typeof label === 'string' ? labelProp : undefined), t, 'columns');
  return (
    <>
      {/* the count is a word of the name ("Columns 8/10", not "Columns8/10", which a margin alone gave), and what it
          means is the button's description */}
      <Button ref={btnRef} {...rest} type="button" variant={variant} size={size} startIcon={icon} className={cx('sg-colchooser__button', className)}
        aria-haspopup="dialog" aria-expanded={open} aria-describedby={cx(off.size > 0 && `${id}-count`, appDescribedBy) || undefined} onClick={chain(onClick, () => setOpen((o) => !o))}>
        {labelLang ? <span lang={labelLang}>{label}</span> : label}{off.size > 0 && <>{' '}<span className="sg-colchooser__count">{count}</span></>}
      </Button>
      {off.size > 0 && <span id={`${id}-count`} lang={lang(undefined, t, 'columnsShown')} hidden>{t.columnsShown(shown, columns.length)}</span>}
      <Popover open={open} onClose={() => setOpen(false)} anchor={btn.current} placement={placement} aria-label={labels.panel ?? (typeof label === 'string' ? label : t.columns)} aria-labelledby={panelLang && `${id}-panel`} className="sg-colchooser">
        {/* (its own element, so that the columns' names are not marked) */}
        {panelLang && <span id={`${id}-panel`} lang={panelLang} hidden>{t.columns}</span>}
        {sections.map((sec, i) => {
          /* the group's box says how many of all its columns show, and changes those it may */
          const on = sec.cols.filter((c) => !off.has(c.key)).length, all = on === sec.cols.length;
          const keys = sec.cols.filter((c) => (all ? can(c) : off.has(c.key))).map((c) => c.key);
          return (
            <div key={i} className="sg-colchooser__section" role="group" aria-label={sec.group}>
              {sec.group && (
                <Checkbox className="sg-colchooser__group" label={sec.group} checked={all} indeterminate={on > 0 && !all}
                  disabled={!keys.length} onChange={(v) => set(keys, v)} />
              )}
              {sec.cols.map((c) => (
                <Checkbox {...dataAttrs(c.chooserDataAttributes)} key={c.key} className={cx('sg-colchooser__item', !!sec.group && 'sg-colchooser__item--nested')} label={text(c.header, c.key)}
                  checked={!off.has(c.key)} disabled={!off.has(c.key) && (!can(c) || shown === 1)} onChange={(v) => set([c.key], v)} />
              ))}
            </div>
          );
        })}
        {off.size > 0 && (
          <div className="sg-colchooser__foot">
            <Button size="sm" variant="plain" onClick={() => onHiddenChange([])} lang={lang(labels.showAll, t, 'showAll')}>{labels.showAll ?? t.showAll}</Button>
          </div>
        )}
      </Popover>
    </>
  );
}) as <T>(p: ColumnChooserProps<T> & { ref?: Ref<HTMLButtonElement> }) => ReactElement;
