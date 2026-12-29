/* KeyValueList (#9): label–value pairs for inspectors and detail panels, as a description list. The labels
   line up in one column (the rows share the list's grid tracks), long values wrap where a word does not fit or keep
   one line and open in place, and a value can be copied with the button at the end of its row. The rows' text sits
   --sg-kv-inset (default 16 px) inside the list's sides; below 288 px between them (320 px of a list at the default)
   a label sits above its value. */
import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx, dataAttrs, type DataAttributes, useStableId } from './utils';
import { IconButton } from './controls';
import { useMessages, useWordLang } from './messages';
import { CopyGlyph, CopyStatus, ManualCopy, focusIn, useCopy, type CopyState } from './copy';

/** one row of a KeyValueList (its `items`): a term and its value */
export type KeyValueItem = {
  /** `data-*` attributes for the item's row (the term and its value), such as a test's hook */
  dataAttributes?: DataAttributes;
  /** a unique, stable key for the row; give one when rows are added, removed or reordered
      (default: the row's index) */
  id?: string;
  /** the term, as plain text; it also names the row's copy button ("Copy Run ID") */
  label: string;
  /** the description: text, a number or any node (an icon beside its text, a tag). Empty (null, undefined, '' or a
      boolean) shows a dash, read as "None"; 0 is a value */
  value?: ReactNode;
  /** the exact text the copy button writes (default: the value, when it is a non-empty string or a number; a node
      value has no button without it); false: no copy button on this row */
  copyText?: string | false;
  /** this row's value in the monospace font (default: the list's `mono`) */
  mono?: boolean;
  /** this row's long value (default: the list's `overflow`); truncation applies to a string or number value, a node
      always wraps */
  overflow?: 'wrap' | 'truncate';
};

export type KeyValueListProps = Omit<HTMLAttributes<HTMLDListElement>, 'children'> & {
  /** the rows, in order */
  items: readonly KeyValueItem[];
  /** row height and text size: 'regular' (rows from 44 px, 15 px text) or 'compact' (from 36 px, 13 px text) */
  density?: 'regular' | 'compact';
  /** the label column's width: 'auto' (the longest label) or a CSS length (a number is px); at most 40% of the list
      either way, and a longer label wraps */
  labelWidth?: number | string;
  /** values in the monospace font: IDs, URLs, headers */
  mono?: boolean;
  /** a long value: 'wrap' wraps it onto more lines, breaking a word only when it does not fit; 'truncate' keeps a
      string or number value to one line with an ellipsis, and a value that is cut opens in place when pressed (a node
      always wraps) */
  overflow?: 'wrap' | 'truncate';
  /** a copy button at the end of each row with something to copy (see `copyText`). Once any row has one, every row
      keeps the button's column, empty where there is nothing to copy, so the space for every value ends at the same
      edge; in a list where few rows have one, that column still narrows every value */
  copyable?: boolean;
  /** rows without the grouped background, corners and shadow, for a list inside a card or a panel. The rows' text
      keeps its 16 px inset either way; where the card or panel already pads its content, set the CSS variable
      `--sg-kv-inset` to `0px` on the list or its container (it inherits) so the text lines up with the rest. It takes
      a length of zero or more in px or rem. Not em: in browsers without `@property` (Firefox before 128) an em
      resolves against the list's own font size, not the container's where it was set; nor a container unit */
  plain?: boolean;
  /** words of the list's own, over the locale's: the copy button's name, what is said after a copy and after a refused
      one, the empty value, and the hint on a cut value that opens it ("Show in full") */
  labels?: { copy?: (label: string) => string; copied?: string; copyFailed?: string; empty?: string; showAll?: string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

const isEmpty = (v: ReactNode) => v === null || v === undefined || v === '' || typeof v === 'boolean';
const copyTextOf = (it: KeyValueItem): string | undefined => {
  if (it.copyText === false || isEmpty(it.value)) return undefined;
  if (it.copyText !== undefined) return it.copyText || undefined;
  return typeof it.value === 'string' || typeof it.value === 'number' ? String(it.value) : undefined;
};

export const KeyValueList = /* @__PURE__ */ forwardRef<HTMLDListElement, KeyValueListProps>(function KeyValueList(
  { items, density = 'regular', labelWidth = 'auto', mono = false, overflow = 'wrap', copyable = false, plain, labels = {}, locale, className, style, ...rest }, ref,
) {
  /* `lang`: a built-in word in another language than the page's says so; not one written around a row's label ("Copy
     Name"), which would be marked with it */
  const words = useMessages(locale), lang = useWordLang(locale);
  const { state, copy, dismiss, forget } = useCopy();
  /* React keys: an id, or the index, kept apart so id "1" never meets the second row; a copy belongs to the row's
     key, its label and the text it copied, so a row keyed by index that shifts into the place of a removed one takes
     nothing of what the removed row showed */
  const rows = items.map((it, i) => {
    const key = it.id !== undefined ? `id:${it.id}` : `i:${i}`;
    return { it, key, target: JSON.stringify([key, it.label]), text: copyable ? copyTextOf(it) : undefined };
  });
  const actions = rows.some((r) => r.text !== undefined);
  const width = labelWidth === 'auto' ? undefined : typeof labelWidth === 'number' ? `${labelWidth}px` : labelWidth;
  const vars = width ? { '--_label': `minmax(0, min(${width}, 40%))`, '--_label-fb': `minmax(0, min(${width}, 40%))` } : {};
  const there = (key: string, text: string) => rows.some((r) => r.target === key && r.text === text);
  const live = state && there(state.key, state.text) ? state : null;
  /* a row that went or changed: forget its copy, pending or shown, so it does not come back with the row */
  useEffect(() => { forget(there); });
  return (
    <>
      <dl
        ref={ref}
        className={cx('sg-kv', `sg-kv--${density}`, plain && 'sg-kv--plain', !items.length && 'sg-kv--empty', actions && 'sg-kv--actions', className)}
        style={{ ...vars, ...style } as CSSProperties}
        {...rest}
      >
        {rows.map(({ it, key, target, text }) => (
          <Row key={key} target={target} item={it} text={text} state={live} mono={it.mono ?? mono} truncate={(it.overflow ?? overflow) === 'truncate'}
            copyName={(labels.copy ?? words.copy.action)(it.label)} fieldName={words.copy.field(it.label)} empty={labels.empty ?? words.keyValue.empty}
            langs={{ empty: lang(labels.empty, words.keyValue, 'empty'), showAll: lang(labels.showAll, words.keyValue, 'showAll') }}
            showAll={labels.showAll ?? words.keyValue.showAll} onCopy={copy} onDismiss={dismiss} />
        ))}
      </dl>
      <CopyStatus state={live} done={labels.copied ?? words.copy.done} failed={labels.copyFailed ?? words.copy.failed}
        lang={live?.ok ? lang(labels.copied, words.copy, 'done') : lang(labels.copyFailed, words.copy, 'failed')} />
    </>
  );
});

function Row({ target, item, text, state, mono, truncate, copyName, fieldName, empty, showAll, langs, onCopy, onDismiss }: {
  target: string; item: KeyValueItem; text: string | undefined; state: CopyState; mono: boolean; truncate: boolean;
  copyName: string; fieldName: string; empty: string; showAll: string; langs: { empty?: string; showAll?: string }; onCopy: (key: string, text: string) => void; onDismiss: (n: number) => void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  /* where the focus was at the press (Safari does not focus a clicked button) */
  const pressedFrom = useRef<Element | null>(null);
  const mine = state?.key === target ? state : null;
  const { value } = item;
  return (
    <div {...dataAttrs(item.dataAttributes)} className="sg-kv__row">
      <dt className="sg-kv__label">{item.label}</dt>
      <dd className="sg-kv__desc" data-mono={mono || undefined}>
        <div className="sg-kv__main">
          {isEmpty(value)
            ? <span className="sg-kv__value sg-kv__value--empty"><span aria-hidden="true">—</span><span className="sg-visually-hidden" lang={langs.empty}>{empty}</span></span>
            : truncate && (typeof value === 'string' || typeof value === 'number')
              ? <Clipped text={String(value)} showAll={showAll} lang={langs.showAll} />
              : <span className="sg-kv__value">{value}</span>}
          {mine && !mine.ok && text !== undefined && (
            <ManualCopy key={mine.n} className="sg-kv__field" text={text} name={fieldName} from={pressedFrom} onDone={(back) => { onDismiss(mine.n); if (back) button.current?.focus(); }} />
          )}
        </div>
        {text !== undefined && (
          <IconButton ref={button} size="sm" className="sg-kv__copy" label={copyName} icon={<CopyGlyph done={Boolean(mine?.ok)} />} onClick={(e) => { pressedFrom.current = focusIn(e.currentTarget); onCopy(target, text); }} />
        )}
      </dd>
    </div>
  );
}

/* A one-line value. A hidden copy of it, on one line, says whether it fits; when it does not, the value is a button
   that opens it in place (and closes it again), described "Show in full" while closed. The measure goes on while it is
   open, so a value that comes to fit (a wider list, shorter text) closes and is plain text again; a button that has
   the focus stays one until the focus leaves. The whole text is in the DOM either way, for screen readers and for
   selecting it. */
function Clipped({ text, showAll, lang }: { text: string; showAll: string; lang?: string }) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const probe = useRef<HTMLSpanElement>(null);
  const [cut, setCut] = useState(false), [open, setOpen] = useState(false), [focused, setFocused] = useState(false);
  const hint = useStableId('sg-kv-hint');
  const live = cut || open;
  useEffect(() => {
    const p = probe.current;
    if (!box || !p) return;
    /* fractional widths: an ellipsis can take a fraction of a pixel that whole-pixel widths round away */
    const check = () => { const c = p.getBoundingClientRect().width > box.getBoundingClientRect().width + 0.01; setCut(c); if (!c) setOpen(false); };
    check();
    /* without ResizeObserver (an old webview, a test without one) the first check stands, and fonts still recheck */
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(check);
    ro?.observe(box); ro?.observe(p);
    /* a web font arriving changes the text's width */
    const fonts = document.fonts as FontFaceSet | undefined;
    fonts?.addEventListener?.('loadingdone', check);
    return () => { ro?.disconnect(); fonts?.removeEventListener?.('loadingdone', check); };
  }, [box, text]);
  const inner = (
    <>
      <span className="sg-kv__clip">{text}</span>
      <span ref={probe} className="sg-kv__probe" aria-hidden="true">{text}</span>
    </>
  );
  if (!cut && !open && !focused) return <span ref={setBox} className="sg-kv__value sg-kv__value--truncate">{inner}</span>;
  return (
    <>
      {/* fits now but still focused: a button until the focus leaves, which neither opens nor offers to */}
      <button ref={setBox} type="button" className="sg-kv__value sg-kv__value--truncate sg-kv__more" aria-expanded={live ? open : undefined} aria-describedby={cut && !open ? hint : undefined}
        data-open={open || undefined} onClick={() => { if (live) setOpen((o) => !o); }} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
        {inner}
      </button>
      {cut && !open && <span id={hint} className="sg-visually-hidden" lang={lang}>{showAll}</span>}
    </>
  );
}

