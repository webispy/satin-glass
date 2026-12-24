/* DiffView (#29): paired rows marked by their change, lines of code or items of an array, side by side or in one
   column. The app gives the rows (from a git diff, a structural compare, or diffLines); the view lays them out, folds
   long unchanged runs on request, and sums them up in its header.

   One DOM for both layouts: a native table in a named, focusable scroller. The table is a grid that CSS lays out:
   side by side, the columns are the before number and text, the after number and text; in one column, a changed
   row's halves stack (before above after). In both, each changed side has its own − or + before its text (#609 R-245). 'auto' picks by a container
   query on the view's width (data.css), so the server's markup is the first paint and nothing is measured; the
   reading order, the open runs and the focus survive the switch.

   Each row reads as its numbers, its kind and its sides: "Line 7, Changed, Before: …, Line 9, After: …". The kind
   is a visually hidden word (the marks are hidden from screen readers); a side's name is read before a changed,
   added or removed side's text (split shows the names as column headers, inline as a legend over the rows). Each
   side's number is read, equal or not. An unchanged row's text is read once: its after cell, shown side by side,
   reads "Same as before". No cell leaves the table in either layout (one column clips the ones it does not show), so
   every cell keeps its column and its header. The hidden words are left out of a text selection, as the numbers
   are. */
import { Fragment, forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { Button, IconButton } from './controls';
import { ChevronDownIcon } from './icons';
import { isSupplied, useLocaleOf, useMessages } from './messages';
import { activeIn, wordsLocale } from './elapsed';
import { deepActive } from '@satin-glass/core';
import { useLocale } from './foundation';
import { cx, useControllable, useIsoLayoutEffect, useStableId } from './utils';
import type { DiffKind, DiffRow } from './diff-lines';
export { diffLines, type DiffKind, type DiffRow } from './diff-lines';

type DiffCounts = { added: number; removed: number; changed: number };
type DiffViewWords = {
  /** the scroller's name when there is no `label` (default "Changes") */
  changes?: string;
  /** the before side's name: a column header side by side, the legend's and read before each before side ("Request 41") */
  before?: string;
  /** the after side's name ("Request 42") */
  after?: string;
  /** the word read for each kind of row, over the built-in ones ("Only in B" for added) */
  kind?: Partial<Record<DiffKind, string>>;
  /** the word read before a row's number (default "Line"; "Position" for an array) */
  position?: string;
  /** a folded run's button: "Show 12 unchanged rows" (the count formatted for the locale) */
  unchanged?: (count: number, formatted: string) => string;
  /** an unfolded run's button: "Hide 12 unchanged rows" */
  hide?: (count: number, formatted: string) => string;
  /** the summary as read: "12 added, 3 removed, 2 changed" (the counts formatted for the locale) */
  summary?: (counts: DiffCounts, formatted: { added: string; removed: string; changed: string }) => string;
  /** the summary when no row changed */
  noChanges?: string;
  /** read in an unchanged row's after cell, whose text is the before cell's (default "Same as before") */
  sameAsBefore?: string;
  /** the wrap toggle's name */
  wrap?: string;
};

export type DiffViewProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the rows, in order: from `diffLines(before, after)`, a git diff, or a comparison the app makes (each item of an
      array by position, say) */
  rows: readonly DiffRow[];
  /** the header's words: a file name ("vite.config.ts") or what is compared ("messages"); it also names the scroller.
      Without it, the scroller is named "Changes" and the header shows only the summary */
  label?: string;
  /** side by side (`'split'`), in one column with a changed row's before above its after (`'inline'`), or whichever
      the view's width suits (`'auto'`, the default: side by side from 640 px, decided in CSS, so the server's markup
      is the first paint) */
  layout?: 'auto' | 'split' | 'inline';
  /** how many unchanged rows to keep on each side of a change; a longer run folds into a button that shows it
      (default Infinity: every row shows, so Find and table navigation reach every row; a code diff passes 3). A run
      at the start or the end keeps as many next to its change; with no change at all, every row folds */
  context?: number;
  /** the number gutters (default true): read as part of the row, left out of a text selection. The − and + stay
      without them */
  lineNumbers?: boolean;
  /** long lines wrap instead of scrolling sideways (controlled; see `defaultWrap`). Not wrapped, the whole table
      scrolls sideways: the gutter at the start (the before side's numbers and − side by side; both numbers and the −
      or + in one column) stays put, side by side the after side's numbers and + travel with their text, and while more lies
      past the end, that edge fades. Wrapped, a line runs on at its own indent */
  wrap?: boolean;
  /** whether long lines wrap at first, when `wrap` is not set (default true, unlike CodeBlock's: side by side, both
      sides then show at once) */
  defaultWrap?: boolean;
  /** called with the new value when the wrap toggle is pressed */
  onWrapChange?: (wrap: boolean) => void;
  /** a "Wrap lines" toggle, in the header or beside the rows when there is no header */
  showWrapToggle?: boolean;
  /** the rows' maximum height (a number is px); more rows scroll inside it, under the column headers, and the header
      stays */
  maxHeight?: number | string;
  /** the counts in the header, "+12 −3 ~2", read as "12 added, 3 removed, 2 changed"; "No changes" when no row
      changed (default true). With neither this nor `label`, there is no header */
  summary?: boolean;
  /** words of its own, over the locale's: the default name (`changes`), the side names (`before`, `after`), each
      kind's word (`kind`), the word before a number (`position`), the fold buttons (`unchanged`, `hide`), the summary
      as read and with nothing changed (`summary`, `noChanges`), what an unchanged row's after cell reads
      (`sameAsBefore`), and the wrap toggle (`wrap`) */
  labels?: DiffViewWords;
  /** the locale of the built-in words and the numbers (default: the theme's, else 'en-US') */
  locale?: string;
};

/* lines that run on to the next: a line, its end bending back under it (CodeBlock's) */
const WrapGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 6.5h16M4 12h13a3 3 0 0 1 0 6h-4M15 15.5l-2.5 2.5 2.5 2.5M4 17.5h5" />
  </svg>
);

const MARK = { before: '−', after: '+' };
/* a row's text with its line ends as LF: the HTML parser reads CR LF and CR in the server's markup as LF, so text from
   an app's own rows that kept them would not match on hydration */
const lf = (t: string) => t.replace(/\r\n?/g, '\n');
/* a line's own indent, in columns, for its wrapped lines to hang at: at most 16, so that a deep line keeps room for its
   text in a narrow view, and whole tab stops (tab-size 4) where it has a tab, so that its tabs stay as wide */
const indentOf = (line: string) => {
  const lead = /^[ \t]*/.exec(line)![0];
  let n = 0;
  for (const c of lead) n += c === '\t' ? 4 - (n % 4) : 1;
  return Math.min(16, lead.includes('\t') ? n - (n % 4) : n);
};
/* a side's text; each indented line in a span of its own that carries its indent (data.css hangs it when lines wrap),
   the line ends left between the spans, so the text and a copy of it are as given */
const lines = (text: string): ReactNode => {
  const t = lf(text);
  if (!/^[ \t]+[^ \t\n]/m.test(t)) return t;
  return t.split('\n').map((l, i) => {
    const n = l.trim() ? indentOf(l) : 0;
    return <Fragment key={i}>{i > 0 && '\n'}{n > 0 ? <span className="sg-diffview__hang" style={{ '--_in': n } as CSSProperties}>{l}</span> : l}</Fragment>;
  });
};
/* whether an item of the app's own runs over several lines */
const tall = (r: DiffRow) => r.kind !== 'same' && [r.kind === 'added' ? '' : r.before, r.kind === 'removed' ? '' : r.after].some((t) => /[\r\n]/.test(t));
const cap = (v: number | string | undefined): CSSProperties | undefined => (v === undefined ? undefined : { maxHeight: v });

/* what the table shows, in order: a row, or a folded run's button (open or not) */
type Item = { row: number } | { fold: string; from: number; to: number; open: boolean };

/* the runs of unchanged rows to fold: longer than 2 × context + 1 between changes, longer than context at the start or
   the end (all of them with no change at all); context 0 folds every unchanged row. A fold is keyed by the first row
   of its whole run (not the first row it hides), so it stays open while that row starts the run */
function plan(rows: readonly DiffRow[], context: number, open: ReadonlySet<string>, keyOf: (i: number) => string): Item[] {
  const out: Item[] = [];
  const c = Number.isFinite(context) ? Math.max(0, Math.floor(context)) : Infinity;
  let i = 0;
  while (i < rows.length) {
    if (rows[i].kind !== 'same' || c === Infinity) { out.push({ row: i++ }); continue; }
    let e = i;
    while (e < rows.length && rows[e].kind === 'same') e++;
    const atStart = i === 0, atEnd = e === rows.length, len = e - i;
    let from = i, to = e;
    if (atStart && atEnd) { /* nothing changed: the whole run */ }
    else if (atStart) to = e - c;
    else if (atEnd) from = i + c;
    else { from = i + c; to = e - c; }
    const fold = (atStart && atEnd) || (atStart || atEnd ? len > c : len > 2 * c + 1 || (c === 0 && len > 0));
    if (!fold || to <= from) { for (let k = i; k < e; k++) out.push({ row: k }); i = e; continue; }
    for (let k = i; k < from; k++) out.push({ row: k });
    const key = keyOf(i), isOpen = open.has(key);
    out.push({ fold: key, from, to, open: isOpen });
    if (isOpen) for (let k = from; k < to; k++) out.push({ row: k });
    for (let k = to; k < e; k++) out.push({ row: k });
    i = e;
  }
  return out;
}

/** Changes between two texts or two lists, as paired rows marked same, changed, added or removed: side by side, or
    in one column where the view is narrow. Long unchanged runs can fold; the header sums the changes up. Give it the
    rows of `diffLines(before, after)`, or rows the app marks itself. */
export const DiffView = /* @__PURE__ */ forwardRef<HTMLDivElement, DiffViewProps>(function DiffView(
  {
    rows, label, layout = 'auto', context = Infinity, lineNumbers = true, wrap: wrapProp, defaultWrap = true, onWrapChange,
    showWrapToggle, maxHeight, summary = true, labels = {}, locale,
    className, style, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, ...rest
  }, ref,
) {
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).diffView;
  const nf = useMemo(() => new Intl.NumberFormat(loc), [loc]);
  /* the gutters' numbers, in the locale's digits and without grouping (line 1200, not 1,200) */
  const gf = useMemo(() => new Intl.NumberFormat(loc, { useGrouping: false }), [loc]);
  const [wrap, setWrap] = useControllable(wrapProp, defaultWrap, onWrapChange);
  const titleId = useStableId('sg-diff');
  const sumId = useStableId('sg-diff-sum');
  const nameId = useStableId('sg-diff-name');
  const scroller = useRef<HTMLDivElement>(null);
  /* the fold button that has the focus: if an update takes it away, the focus goes to the scroller. A blur that
     leaves the button in the page (the reader moved on) forgets it */
  const focusedFold = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  /* the language a word is written in, as SourceList marks its heading: an app's word is the page's (none), a word
     from the theme's messages the theme's, a built-in word its table's (English for a locale without one), so the view
     reads right inside text of another language */
  const themeLoc = useLocale();
  const langOf = (app: boolean, theme: boolean) => (app ? undefined : theme ? themeLoc : wordsLocale(loc));
  const word = <K extends 'changes' | 'before' | 'after' | 'position' | 'noChanges' | 'sameAsBefore' | 'wrap'>(k: K) =>
    ({ text: labels[k] ?? words[k], lang: langOf(labels[k] !== undefined, isSupplied(words, k)) });
  const kindWord = (k: DiffKind) => ({ text: labels.kind?.[k] ?? words.kind[k], lang: langOf(labels.kind?.[k] !== undefined, isSupplied(words.kind, k)) });
  const before = word('before'), after = word('after'), position = word('position'), sameWord = word('sameAsBefore');

  /* an app's id and an index cannot meet: id "3" and the fourth row without one are different keys */
  const keyOf = (i: number) => { const id = rows[i].id; return id !== undefined ? `id:${id}` : `i:${i}`; };
  const items = useMemo(() => plan(rows, context, open, keyOf), [rows, context, open]); // eslint-disable-line react-hooks/exhaustive-deps
  const counts = useMemo(() => {
    const c = { added: 0, removed: 0, changed: 0 };
    for (const r of rows) if (r.kind !== 'same') c[r.kind]++;
    return c;
  }, [rows]);
  /* the gutters are as wide as the longest number */
  const digits = useMemo(() => {
    let d = 1;
    if (lineNumbers) for (const r of rows) {
      if ('beforeNumber' in r && r.beforeNumber !== undefined) d = Math.max(d, gf.format(r.beforeNumber).length);
      if ('afterNumber' in r && r.afterNumber !== undefined) d = Math.max(d, gf.format(r.afterNumber).length);
    }
    return d;
  }, [rows, lineNumbers, gf]);

  useIsoLayoutEffect(() => {
    const b = focusedFold.current, s = scroller.current;
    if (!b || b.isConnected || !s) return;
    focusedFold.current = null;
    /* nothing else has it, in the scroller's own tree (a shadow root's) or anywhere in the page (a control outside the
       shadow root may have taken it in the same task): nothing, the body, the root element or the host */
    const d = s.ownerDocument, host = (s.getRootNode() as ShadowRoot).host;
    const none = (a: Element | null) => !a || a === d.body || a === d.documentElement || a === host;
    if (none(activeIn(s)) && none(deepActive(d))) s.focus({ preventScroll: true });
  });

  /* more of the rows past the end (not wrapped, lines longer than the view): that edge fades (data.css), as a table's
     does (#303), and in the same way. The scroll range and the scrollbars' gutters are read when the scroller or the
     table changes size (first when the observer reports them, so neither the server's markup nor a mount forces a
     layout); a scroll reads only scrollLeft, and only when it moved. The scroller is always left to right */
  useEffect(() => {
    const b = scroller.current, tbl = b?.firstElementChild;
    if (!b || typeof ResizeObserver === 'undefined') return;
    let range = 0, x = NaN;
    const mark = () => {
      const nx = Math.max(0, b.scrollLeft);
      if (nx === x) return;
      x = nx; b.toggleAttribute('data-sg-more-end', x < range - 0.5);
    };
    const size = () => {
      const sw = Math.max(0, b.offsetWidth - b.clientWidth), sh = Math.max(0, b.offsetHeight - b.clientHeight);
      range = b.scrollWidth - b.clientWidth; x = NaN;
      b.style.setProperty('--_sb-w', `${sw}px`); b.style.setProperty('--_sb-h', `${sh}px`);
      mark();
    };
    b.addEventListener('scroll', mark, { passive: true });
    const ro = new ResizeObserver(size); ro.observe(b); if (tbl) ro.observe(tbl);
    return () => { b.removeEventListener('scroll', mark); ro.disconnect(); };
  }, []);

  const changed = counts.added + counts.removed + counts.changed > 0;
  const fmt = { added: nf.format(counts.added), removed: nf.format(counts.removed), changed: nf.format(counts.changed) };
  const said = changed ? (labels.summary ?? words.summary)(counts, fmt) : '';
  const sumLang = langOf(labels.summary !== undefined, isSupplied(words, 'summary'));
  const none = word('noChanges');
  const hasHead = Boolean(label) || summary;
  /* the built-in name is a hidden element's text, so it can carry its language */
  const builtName = !(ariaLabelledby || ariaLabel || label) ? word('changes') : null;
  const name = ariaLabelledby || ariaLabel ? { 'aria-labelledby': ariaLabelledby, 'aria-label': ariaLabel }
    : { 'aria-labelledby': label ? titleId : nameId };
  const numbered = lineNumbers;
  const cols = numbered ? 5 : 3;
  const wrapWord = word('wrap');

  const toggle = (key: string) => setOpen((o) => { const n = new Set(o); if (n.has(key)) n.delete(key); else n.add(key); return n; });
  const sr = (text: ReactNode, lang?: string) => <span className="sg-diffview__sr" lang={lang}>{text}</span>;
  /* a number cell: the word read before it, and the number */
  const num = (side: 'before' | 'after', n: number | undefined, tint: string | undefined) => (
    <td role="cell" className="sg-diffview__num" data-side={side} data-tint={tint}>
      {n !== undefined && <>{sr(`${position.text} `, position.lang)}{gf.format(n)}</>}
    </td>
  );
  /* a side's cell: its − or +, the side's name (read before a changed, added or removed side) and
     its text; `same`: the unchanged row's after side, whose text is shown side by side but read as "Same as before" */
  const side = (s: 'before' | 'after', text: string | undefined, kind: DiffKind, tint: string | undefined, same = false) => {
    const nm = s === 'before' ? before : after;
    return (
      <td role="cell" className="sg-diffview__side" data-side={s} data-tint={tint}>
        {same && sr(sameWord.text, sameWord.lang)}
        {text !== undefined && (
          <span className="sg-diffview__line" aria-hidden={same || undefined}>
            <span className="sg-diffview__mark" aria-hidden="true">{kind === 'same' ? '' : MARK[s]}</span>
            <span className="sg-diffview__text">{kind !== 'same' && sr(`${nm.text}: `, nm.lang)}{lines(text)}</span>
          </span>
        )}
      </td>
    );
  };

  const body = items.map((it, i) => {
    if ('fold' in it) {
      const n = it.to - it.from, f = nf.format(n);
      const app = it.open ? labels.hide !== undefined : labels.unchanged !== undefined, theme = isSupplied(words, it.open ? 'hide' : 'unchanged');
      const text = it.open ? (labels.hide ?? words.hide)(n, f) : (labels.unchanged ?? words.unchanged)(n, f);
      return (
        <tr key={`fold:${it.fold}`} role="row" className="sg-diffview__fold" data-open={it.open || undefined}>
          <td role="cell" colSpan={cols} className="sg-diffview__fold-cell">
            <Button size="sm" variant="plain" className="sg-diffview__fold-button" aria-expanded={it.open} lang={langOf(app, theme)}
              startIcon={<ChevronDownIcon className="sg-diffview__chevron" />}
              onFocus={(e) => { focusedFold.current = e.currentTarget as HTMLButtonElement; }}
              onBlur={(e) => {
                /* still in the page once the blur is over: the reader moved the focus, so its removal later is not ours */
                const b = e.currentTarget as HTMLButtonElement;
                queueMicrotask(() => { if (b.isConnected && focusedFold.current === b && activeIn(b) !== b) focusedFold.current = null; });
              }}
              onClick={() => toggle(it.fold)}>
              {text}
            </Button>
          </td>
        </tr>
      );
    }
    const r = rows[it.row];
    const bn = r.kind === 'added' ? undefined : r.beforeNumber;
    const an = r.kind === 'removed' ? undefined : r.afterNumber;
    const bt = r.kind === 'same' ? r.text : r.kind === 'added' ? undefined : r.before;
    const at = r.kind === 'same' ? r.text : r.kind === 'removed' ? undefined : r.after;
    const bTint = r.kind === 'removed' || r.kind === 'changed' ? 'removed' : undefined;
    const aTint = r.kind === 'added' || r.kind === 'changed' ? 'added' : undefined;
    const k = kindWord(r.kind);
    /* two changed items in a row, either over several lines: a rule tells where one ends (#609 R-245) */
    const above = items[i - 1], prev = above && 'row' in above ? rows[above.row] : undefined;
    const apart = r.kind !== 'same' && prev !== undefined && prev.kind !== 'same' && (tall(r) || tall(prev));
    return (
      <tr key={`row:${keyOf(it.row)}`} role="row" className="sg-diffview__row" data-kind={r.kind} data-sg-apart={apart || undefined}>
        {numbered && num('before', bn, bTint)}
        <td role="cell" className="sg-diffview__kind">{sr(k.text, k.lang)}</td>
        {side('before', bt, r.kind, bTint)}
        {numbered && num('after', an, aTint)}
        {side('after', at, r.kind, aTint, r.kind === 'same')}
      </tr>
    );
  });

  const actions = showWrapToggle ? (
    <div className="sg-diffview__actions">
      <IconButton size="sm" className="sg-diffview__button" label={wrapWord.text} lang={wrapWord.lang} icon={<WrapGlyph />} aria-pressed={wrap} onClick={() => setWrap(!wrap)} />
    </div>
  ) : null;

  return (
    <div ref={ref} className={cx('sg-diffview', hasHead && 'sg-diffview--head', !numbered && 'sg-diffview--plain', className)}
      data-layout={layout} data-wrap={wrap || undefined}
      style={{ ...style, '--_digits': digits } as CSSProperties} {...rest}>
      {hasHead && (
        <div className="sg-diffview__head">
          {label && <div id={titleId} className="sg-diffview__title">{label}</div>}
          {summary && (changed ? (
            <span className="sg-diffview__summary">
              <span className="sg-diffview__counts" aria-hidden="true">
                {counts.added > 0 && <span data-kind="added">+{fmt.added}</span>}
                {counts.removed > 0 && <span data-kind="removed">{MARK.before}{fmt.removed}</span>}
                {counts.changed > 0 && <span data-kind="changed">~{fmt.changed}</span>}
              </span>
              <span id={sumId} className="sg-visually-hidden" lang={sumLang}>{said}</span>
            </span>
          ) : <span id={sumId} className="sg-diffview__summary" lang={none.lang}>{none.text}</span>)}
          {actions}
        </div>
      )}
      {!hasHead && actions}
      {builtName && <span id={nameId} hidden lang={builtName.lang}>{builtName.text}</span>}
      {/* a region a keyboard can scroll; rows run left to right in a right-to-left page too */}
      {/* the frame draws the scroller's focus ring over the sticky cells */}
      <div className="sg-diffview__frame">
        <div ref={scroller} className="sg-diffview__scroll" role="region" tabIndex={0} dir="ltr" {...name}
          aria-describedby={summary ? sumId : undefined} style={cap(maxHeight)}>
          <table role="table" className="sg-diffview__table">
            <thead role="rowgroup" className="sg-diffview__thead">
              <tr role="row" className="sg-diffview__columns">
                {numbered && <th role="columnheader" scope="col" className="sg-diffview__num" data-side="before">{sr(position.text, position.lang)}</th>}
                <td role="cell" className="sg-diffview__kind" />
                <th role="columnheader" scope="col" className="sg-diffview__side" data-side="before" lang={before.lang}>
                  <span className="sg-diffview__mark" aria-hidden="true">{MARK.before}</span>{before.text}
                </th>
                {numbered && <th role="columnheader" scope="col" className="sg-diffview__num" data-side="after">{sr(position.text, position.lang)}</th>}
                <th role="columnheader" scope="col" className="sg-diffview__side" data-side="after" lang={after.lang}>
                  <span className="sg-diffview__mark" aria-hidden="true">{MARK.after}</span>{after.text}
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="sg-diffview__tbody">{body}</tbody>
          </table>
        </div>
      </div>
    </div>
  );
});
