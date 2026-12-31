/* TreeView (#28): nested items as the ARIA tree pattern (APG). A tree opens and closes its branches, keeps one Tab
   stop with the arrow keys moving within it, and finds a row by its first letters as you type. It can select items,
   load a branch's children when the branch first opens, and stay usable with thousands of open rows.

   The DOM nests as APG's: a ul[role=tree] holds the rows; each row is an li[role=treeitem]; an open branch's children
   sit in its own ul[role=group]; a closed branch's group is not rendered. So only what the reader opened is in the
   DOM, every open row stays in the accessibility tree, and each row skips its layout and paint while off screen
   (content-visibility in data.css). No windowing.

   Rendering: each row is a memoised TreeNode that renders its own children, so opening one branch, selecting one row
   or finishing one load re-renders only the rows whose state changed and their ancestors, not every open row: each
   row's own state is a key, compared exactly with the key its row last committed; a row whose key changed, or with a
   changed row below it, gets a new token, and the token is its memo prop. Moving the focus renders nothing: the Tab stop is moved on the DOM
   (as DataTable's), and the first render's stop comes from the data alone, so the server's markup is the first
   client render. */
import {
  forwardRef, memo, useEffect, useMemo, useReducer, useRef, useState,
  type CSSProperties, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode,
} from 'react';
import { animate, deepActive, dirOf, fade, place, prefersReducedMotion, pushLayer, timing } from '@satin-glass/core';
import { CheckIcon, ChevronRightIcon, ErrorIcon } from './icons';
import { isSupplied, useLocaleOf, useMessages } from './messages';
import { activeIn, wordsLocale } from './elapsed';
import { Portal, useLocale } from './foundation';
import { cx, dataAttrs, type DataAttributes, useControllable, type UseList, useIsoLayoutEffect, useMergedRefs, useStableId } from './utils';
import { inDev, useDataWarnings, useDevWarning } from './dev-warning';
import { createTypeAhead } from './typeahead';
import { animationsOf } from './waapi';

/** One item of a TreeView, a branch when it has children (loaded or still to load) */
export type TreeItem = {
  /** `data-*` attributes for the item (role treeitem), such as a test's hook; its children do not get them */
  dataAttributes?: DataAttributes;
  /** unique in the whole tree; selection, expansion and focus follow it */
  id: string;
  /** what the row shows */
  label: ReactNode;
  /** the accessible name and the type-ahead text when `label` is not a string (required then); include the visible
      label's words */
  textValue?: string;
  /** decorative, 18 px, before the label (hidden from screen readers) */
  icon?: ReactNode;
  /** the children, loaded; an empty array makes the item a leaf (no chevron, nothing to open) */
  children?: readonly TreeItem[];
  /** a branch whose children are not loaded yet: opening it calls the tree's `onLoadChildren` */
  hasChildren?: boolean;
  /** false: no selection state on this row in a tree with `selectable` (a folder in a file picker; default true).
      A press or Enter on such a branch only opens or closes it; on such a leaf, a press or Enter activates it (the
      only outcome it has). In a tree without `selectable` it changes nothing */
  selectable?: boolean;
  /** unavailable, and so is everything below it: focusable and drawn as unavailable, never selected or activated. A
      disabled branch still opens and closes */
  disabled?: boolean;
  /** after the label: a count, a size, a Badge; read as the row's description. No controls */
  trailing?: ReactNode;
};

type TreeViewWords = {
  /** a branch loading its children: called with the branch's label for the status line that is read ("Loading
      src"), and without one for the line shown under the branch ("Loading…") */
  loading?: (label?: string) => string;
  /** a load that failed: with the label for the status line ("Could not load src"), without for the row shown under
      the branch ("Could not load"), which retries */
  loadFailed?: (label?: string) => string;
  /** the failed row's action, after its words ("Retry") */
  retry?: string;
  /** shown when the tree has no items, unless `empty` is given ("No items") */
  empty?: string;
};

export type TreeViewProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onSelect' | 'defaultValue'> & {
  /** the top level, in order; authoritative for children: a branch's children are what its item holds. Update it as
      immutable data: a changed item is a new object, and so is every item and array on its way up to the top (a row
      whose item and state are unchanged is not drawn again, so an item changed in place does not show) */
  items: readonly TreeItem[];
  /** the tree's accessible name; required unless `aria-labelledby` is given, which wins over it */
  label?: string;
  /** the ids of the open branches (controlled; use with `onExpandedChange`). An id of a leaf or of an unknown item
      is kept and ignored */
  expanded?: readonly string[];
  /** the branches open at first when uncontrolled (default none); a branch that loads its children starts loading
      once the tree has mounted (on the server it renders open and loading) */
  defaultExpanded?: readonly string[];
  /** called with the open branches' ids whenever a branch is opened or closed from the tree */
  onExpandedChange?: (ids: string[]) => void;
  /** rows can be chosen: one (`'single'`, the item the app shows, marked by a check at the end) or a set
      (`'multiple'`, a checkbox at the start and a tint). Without it nothing is selected and no selection state is
      exposed */
  selectable?: 'single' | 'multiple';
  /** the chosen ids (controlled; use with `onSelectedChange`). An id may name an item not loaded or not shown; with
      `'single'` only the first is kept, and a repeated id counts once */
  selected?: readonly string[];
  /** the ids chosen at first when uncontrolled (default none) */
  defaultSelected?: readonly string[];
  /** called with the chosen ids whenever the reader changes them; closing a branch keeps the ones inside it */
  onSelectedChange?: (ids: string[]) => void;
  /** called when a row is activated: a press or Enter on a row of a tree without `selectable` (after a branch
      toggles), a press or Enter in `'single'` (after selecting), Enter in `'multiple'`, and a press or Enter on a leaf
      with `selectable: false`. Never for a branch with `selectable: false` in a tree with `selectable` (it only opens
      and closes), nor for a disabled row or a row below one. No double-click */
  onItemActivate?: (item: TreeItem) => void;
  /** loads a branch's children when a branch with `hasChildren` and no `children` opens (after the opening has
      rendered, in the browser only): the app puts the children into `items`, and the promise says when it is done.
      One call at a time per id; a rejection (or a throw) shows a row that retries */
  onLoadChildren?: (item: TreeItem) => Promise<unknown>;
  /** lines that show the nesting (default false: the indent alone). `true`: one line under each open branch's
      chevron, down to its last row. `'connectors'`: a terminal tree's ├── and └──, joining each child to its
      parent's line. Drawing only: the markup, names and keyboard are the same */
  indentGuides?: boolean | 'connectors';
  /** long labels wrap in 20 px lines instead of truncating (default false: one line with an ellipsis, the full label
      in a tooltip on hover or keyboard focus). On touch, where there is no tooltip, wrap or show the full name
      elsewhere */
  wrap?: boolean;
  /** the tree's maximum height (a number is px); more rows scroll inside it */
  maxHeight?: number | string;
  /** shown in place of the tree when `items` is empty (default `labels.empty`, then "No items") */
  empty?: ReactNode;
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
  /** words of its own, over the locale's: the loading and failed lines (`loading`, `loadFailed`, each read with the
      branch's label and shown without), the failed line's action (`retry`) and the empty tree's words (`empty`) */
  labels?: TreeViewWords;
};

/* ------------------------------------------------------------------ the shape of the data */
const isBranch = (it: TreeItem) => (it.children ? it.children.length > 0 : !!it.hasChildren);
const toLoad = (it: TreeItem) => !it.children && !!it.hasChildren;
const textOf = (it: TreeItem) => (typeof it.label === 'string' ? it.label : it.textValue ?? '');
/* an item id as part of an element id: letters, digits and '-' kept, anything else as "_<hex>_" (so ids never meet) */
const enc = (s: string) => s.replace(/[^A-Za-z0-9-]/gu, (c) => `_${c.codePointAt(0)!.toString(16)}_`);
const RETRY = '\u0000retry:';

/* a visible row, in tree order: an item, or a failed branch's retry row (item null, id the branch's) */
type Row = { key: string; id: string; item: TreeItem | null; parent: string | null; level: number; branch: boolean; open: boolean; disabled: boolean };
type Index = Map<string, { item: TreeItem; parent: string | null }>;

function indexItems(items: readonly TreeItem[]): Index {
  const m: Index = new Map();
  const walk = (list: readonly TreeItem[], parent: string | null) => {
    for (const it of list) { m.set(it.id, { item: it, parent }); if (it.children) walk(it.children, it.id); }
  };
  walk(items, null);
  return m;
}

/* the rows shown, in tree order, the Tab stop the data gives (the first selected row shown, else the first row) and
   each item row's own state as a key: open, selected, the stop, a failed load, and the loading or failed line's words
   while it shows one. A row below a disabled one is disabled too. Pure: computed from its arguments alone */
type Flat = { rows: Row[]; keys: Map<string, string>; failed: ReadonlySet<string>; stop: string | null };
function flatten(items: readonly TreeItem[], open: ReadonlySet<string>, sel: ReadonlySet<string>, mode: Mode, isFailed: (id: string) => boolean, words: string): Flat {
  const rows: Row[] = [], failed = new Set<string>();
  let stop: string | null = null;
  const walk = (list: readonly TreeItem[], level: number, parent: string | null, off: boolean) => {
    for (const it of list) {
      const branch = isBranch(it), o = branch && open.has(it.id), disabled = off || !!it.disabled;
      rows.push({ key: it.id, id: it.id, item: it, parent, level, branch, open: o, disabled });
      if (stop === null && selectedIn(it, sel, mode, disabled)) stop = it.id;
      if (!o) continue;
      if (it.children?.length) walk(it.children, level + 1, it.id, disabled);
      else if (toLoad(it) && isFailed(it.id)) { failed.add(it.id); rows.push({ key: RETRY + it.id, id: it.id, item: null, parent: it.id, level: level + 1, branch: false, open: false, disabled }); }
    }
  };
  walk(items, 1, null, false);
  if (stop === null && rows.length) stop = rows[0].key;
  const keys = new Map<string, string>();
  for (const r of rows) {
    if (!r.item) continue;
    const f = failed.has(r.id), lines = r.open && toLoad(r.item);
    keys.set(r.id, `${r.open ? 1 : 0}${selectedIn(r.item, sel, mode, r.disabled) ? 1 : 0}${stop === r.id ? 1 : 0}${f ? 1 : 0}${lines ? `\u0000${words}` : ''}`);
  }
  return { rows, keys, failed, stop };
}
/* each row's memo token: a row whose key differs from the one it committed, that was not shown before, or that has
   such a row below it (a row renders its children) gets a new token; the others keep theirs. `salt` (the element
   ids' base, the mode) changed renders every row. Reads what was committed and writes nothing, so a render React
   throws away (a transition that suspends) leaves the next one comparing with what is on screen */
type Committed = { salt: string; rows: ReadonlyMap<string, { key: string; token: object }> };
function tokensOf(flat: Flat, salt: string, prev: Committed): Map<string, { key: string; token: object }> {
  const out = new Map<string, { key: string; token: object }>(), dirty = new Set<string>();
  const all = prev.salt !== salt;
  /* in reverse: a row's children come after it, so they are settled first */
  for (let i = flat.rows.length - 1; i >= 0; i--) {
    const r = flat.rows[i];
    if (!r.item) continue;
    const key = flat.keys.get(r.id)!, was = prev.rows.get(r.id);
    const d = all || !was || was.key !== key || dirty.has(r.id);
    if (d && r.parent !== null) dirty.add(r.parent);
    out.set(r.id, { key, token: d ? {} : was!.token });
  }
  return out;
}
/* selected as the row shows it: an eligible row (not `selectable: false`) that is not disabled (nor below a disabled
   one: `disabled` is the row's, inherited) */
const selectedIn = (it: TreeItem, sel: ReadonlySet<string>, mode: Mode, disabled: boolean) => mode !== undefined && it.selectable !== false && !disabled && sel.has(it.id);
type Mode = 'single' | 'multiple' | undefined;

/* ------------------------------------------------------------------ what the rows read while rendering */
type Load = { status: 'pending' | 'resolved' | 'failed'; token: object; reader: boolean };
type Word = { text: string; lang: string | undefined };
type Shared = {
  base: string;
  mode: 'single' | 'multiple' | undefined;
  open: ReadonlySet<string>;
  sel: ReadonlySet<string>;
  failed: ReadonlySet<string>;
  stop: string | null;
  tokens: ReadonlyMap<string, { key: string; token: object }>;
  words: { loading: Word; failed: Word; retry: Word };
};
/* each kind of element its own prefix after the base, so a row's id never meets another row's label or description
   ("file" and "file-l") */
const itemId = (base: string, id: string) => `${base}-i-${enc(id)}`;
const labelId = (base: string, id: string) => `${base}-l-${enc(id)}`;
const trailId = (base: string, id: string) => `${base}-t-${enc(id)}`;
const retryId = (base: string, id: string) => `${base}-r-${enc(id)}`;

/* `c`: the render's values, a new object each render; the comparison leaves it out, so a row renders only when its
   token (or its item or place) changed, and then with the values of the render it is part of */
/* `off`: below a disabled row (so disabled too) */
type NodeProps = { item: TreeItem; level: number; pos: number; size: number; off: boolean; token: object; c: Shared };
const sameNode = (a: NodeProps, b: NodeProps) => a.item === b.item && a.level === b.level && a.pos === b.pos && a.size === b.size && a.off === b.off && a.token === b.token;
/* the inner function has its own name: inside a named function expression its name is the function itself, so a
   `<TreeNode>` written in it would bypass the memo and render every open row below */
const TreeNode = /* @__PURE__ */ memo(function TreeRow({ item, level, pos, size, off, c }: NodeProps) {
  const id = item.id, el = itemId(c.base, id);
  const branch = isBranch(item), open = branch && c.open.has(id);
  const eligible = c.mode !== undefined && item.selectable !== false;
  /* a disabled row (or one below it) is never shown as selected, whatever the selection holds */
  const disabled = off || !!item.disabled;
  const sel = eligible && !disabled && c.sel.has(id);
  const pending = open && toLoad(item);
  const failed = pending && c.failed.has(id);
  const loading = pending && !failed;
  const hasTrail = item.trailing != null && item.trailing !== false && item.trailing !== '';
  /* the name: a string label by reference; a JSX label by its textValue */
  const name = typeof item.label !== 'string' && item.textValue ? { 'aria-label': item.textValue } : { 'aria-labelledby': labelId(c.base, id) };
  return (
    <li {...dataAttrs(item.dataAttributes)} role="treeitem" id={el} className="sg-tree__item" style={{ '--_lvl': level - 1 } as CSSProperties} tabIndex={c.stop === id ? 0 : -1}
      aria-level={level} aria-setsize={size} aria-posinset={pos} aria-expanded={branch ? open : undefined}
      aria-selected={eligible ? sel : undefined} aria-disabled={disabled || undefined} aria-busy={loading || undefined}
      {...name} aria-describedby={hasTrail ? trailId(c.base, id) : undefined}>
      <div className="sg-tree__row">
        <span className="sg-tree__toggle" aria-hidden="true">{branch && <ChevronRightIcon className="sg-tree__chevron" />}</span>
        {c.mode === 'multiple' && (eligible ? (
          <span className="sg-check__box sg-tree__box" aria-hidden="true">
            <svg className="sg-check__mark" viewBox="0 0 16 16"><path className="sg-check__tick" d="M3.5 8.4l3 3 6-6.6" /></svg>
          </span>
        ) : !branch && <span className="sg-tree__box" aria-hidden="true" />)}
        {item.icon != null && <span className="sg-tree__icon" aria-hidden="true">{item.icon}</span>}
        <span id={labelId(c.base, id)} className="sg-tree__label">{item.label}</span>
        {hasTrail && <span id={trailId(c.base, id)} className="sg-tree__trailing">{item.trailing}</span>}
        {c.mode === 'single' && eligible && <CheckIcon className="sg-tree__check" />}
      </div>
      {open && (
        <ul role="group" className="sg-tree__group">
          {item.children?.length ? item.children.map((ch, i, all) => (
            <TreeNode key={ch.id} item={ch} level={level + 1} pos={i + 1} size={all.length} off={disabled} token={c.tokens.get(ch.id)?.token ?? c} c={c} />
          )) : failed ? (
            <li key="retry" role="treeitem" id={retryId(c.base, id)} className="sg-tree__item sg-tree__retry" style={{ '--_lvl': level } as CSSProperties} tabIndex={c.stop === RETRY + id ? 0 : -1}
              aria-level={level + 1} aria-setsize={1} aria-posinset={1} aria-disabled={disabled || undefined} aria-label={disabled ? c.words.failed.text : `${c.words.failed.text}. ${c.words.retry.text}`} lang={c.words.failed.lang}>
              <div className="sg-tree__row">
                <span className="sg-tree__toggle" aria-hidden="true" />
                <ErrorIcon className="sg-tree__error" />
                {/* the action runs on in the words' line, so a narrow row wraps them as one sentence, never with a gap */}
                <span className="sg-tree__label">{c.words.failed.text}{!disabled && <>{' '}<span className="sg-tree__action" lang={c.words.retry.lang !== c.words.failed.lang ? c.words.retry.lang : undefined}>{c.words.retry.text}</span></>}</span>
              </div>
            </li>
          ) : (
            <li key="loading" role="none" aria-hidden="true" className="sg-tree__loading" style={{ '--_lvl': level } as CSSProperties} lang={c.words.loading.lang}>{c.words.loading.text}</li>
          )}
        </ul>
      )}
    </li>
  );
}, sameNode);


/** Nested items as an outline that opens and closes, following the ARIA tree pattern: a workspace's files, an
    attachment picker, an agent run's steps, a JSON inspector. One Tab stop; the arrow keys move, open and close;
    typing finds a row by its first letters. It can select one item or a set, and load a branch's children when the
    branch first opens. */
export const TreeView = /* @__PURE__ */ forwardRef<HTMLDivElement, TreeViewProps>(function TreeView(
  {
    items, label, expanded, defaultExpanded = [], onExpandedChange, selectable, selected, defaultSelected = [], onSelectedChange,
    onItemActivate, onLoadChildren, indentGuides = false, wrap = false, maxHeight, empty, locale, labels = {},
    className, style, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, 'aria-describedby': ariaDescribedby,
    onFocus, onBlur, ...rest
  }, ref,
) {
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).treeView;
  const themeLoc = useLocale();
  const langOf = (app: boolean, theme: boolean) => (app ? undefined : theme ? themeLoc : wordsLocale(loc));
  const wordOf = <K extends keyof TreeViewWords>(k: K) => ({ app: labels[k] !== undefined, lang: langOf(labels[k] !== undefined, isSupplied(words, k)) });
  const say = {
    loading: (l?: string) => (labels.loading ?? words.loading)(l),
    failed: (l?: string) => (labels.loadFailed ?? words.loadFailed)(l),
  };
  const base = useStableId('sg-tree');
  const mode = selectable === 'single' || selectable === 'multiple' ? selectable : undefined;

  /* useControllable calls the app's callbacks as committed: a render React throws away does not swap them (#488) */
  const [exp, setExp] = (useControllable as UseList)<string>(expanded, defaultExpanded, onExpandedChange);
  const [rawSel, setSel] = (useControllable as UseList)<string>(selected, defaultSelected, onSelectedChange);
  const openSet = useMemo(() => new Set(exp), [exp]);
  /* single keeps the first id, and a repeated id counts once; without selectable nothing is selected */
  const sel = useMemo(() => {
    if (!mode) return [] as string[];
    const out: string[] = [], seen = new Set<string>();
    for (const id of rawSel) { if (seen.has(id)) continue; seen.add(id); out.push(id); if (mode === 'single') break; }
    return out;
  }, [rawSel, mode]);
  const selSet = useMemo(() => new Set(sel), [sel]);

  /* loads: one record per id, kept while pending (so closing and reopening, or Strict Mode's second effects, do not
     call again) and after a failure (the retry row); a token tells a completion that is no longer awaited */
  const loads = useRef(new Map<string, Load>()).current;
  const [loadRev, bumpLoads] = useReducer((n: number) => n + 1, 0);
  const index = useMemo(() => indexItems(items), [items]);
  const loadingWord = say.loading(), failedWord = say.failed();
  const retryWord = labels.retry ?? words.retry;
  const shownWords = {
    loading: { text: loadingWord, lang: wordOf('loading').lang },
    failed: { text: failedWord, lang: wordOf('loadFailed').lang },
    retry: { text: retryWord, lang: wordOf('retry').lang },
  };
  const wordsKey = `${loadingWord}\u0000${failedWord}\u0000${retryWord}\u0000${shownWords.loading.lang}\u0000${shownWords.failed.lang}\u0000${shownWords.retry.lang}`;
  const salt = `${base}\u0000${mode ?? ''}`;
  const flat = useMemo(
    () => flatten(items, openSet, selSet, mode, (id) => loads.get(id)?.status === 'failed', wordsKey),
    [items, openSet, selSet, mode, loadRev, wordsKey], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const { rows, stop } = flat;
  /* the rows' memo tokens against the committed ones (written after commit only) */
  const committed = useRef<Committed>({ salt: '', rows: new Map() });
  const tokens = useMemo(() => tokensOf(flat, salt, committed.current), [flat, salt]);
  /* each shown row's place, and its key by its element's id (the events find the row by its element) */
  const [posOf, byDom] = useMemo(() => {
    const m = new Map<string, number>(), d = new Map<string, string>();
    rows.forEach((r, i) => { m.set(r.key, i); d.set(r.item ? itemId(base, r.key) : retryId(base, r.id), r.key); });
    return [m, d] as const;
  }, [rows, base]);

  /* what the rows read, this render's (a prop each row takes, left out of its comparison) */
  const c: Shared = { base, mode, open: openSet, sel: selSet, failed: flat.failed, stop, tokens, words: shownWords };

  /* ---- the latest committed values, for the handlers and effects: published after commit (a render React throws
     away, as a transition that suspends, must not change what the shown rows' handlers read) */
  const live = useRef({ rows, posOf, byDom, index, exp, sel, selSet, openSet, mode });
  const voiceNow = { say, lang: { loading: wordOf('loading').lang, failed: wordOf('loadFailed').lang } };
  const voice = useRef(voiceNow);
  const activateRef = useRef(onItemActivate);
  const loadRef = useRef(onLoadChildren);
  useIsoLayoutEffect(() => {
    live.current = { rows, posOf, byDom, index, exp, sel, selSet, openSet, mode };
    activateRef.current = onItemActivate; loadRef.current = onLoadChildren;
    committed.current = { salt, rows: tokens };
    voice.current = voiceNow;
    /* the selection as committed is not the one the anchor's gesture left (the app changed it, even to come back to
       the same ids later): the next range starts again */
    if (anchor.current && !same(anchor.current.left, sel)) anchor.current = null;
  });

  const rootRef = useRef<HTMLDivElement | null>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  const setRoot = useMergedRefs(ref, rootRef);

  /* ---- focus: real focus on the rows, one Tab stop moved on the DOM */
  const holds = useRef(false);            /* the tree has the focus (a row or the empty region) */
  const focusKey = useRef<string | null>(null);
  const focusedEl = useRef<HTMLElement | null>(null);
  const lastFocused = useRef<string | null>(null);
  const stopEl = useRef<HTMLElement | null>(null);
  const prevRows = useRef<Row[]>(rows);
  const domId = (k: string) => (k.startsWith(RETRY) ? retryId(base, k.slice(RETRY.length)) : itemId(base, k));
  const elOf = (k: string): HTMLElement | null => {
    const root = rootRef.current;
    if (!root) return null;
    const r = root.getRootNode() as Document | ShadowRoot;
    const el = 'getElementById' in r ? r.getElementById(domId(k)) : null;
    return el && root.contains(el) ? el : null;
  };
  const keyOfEl = (el: Element | null): string | null => (el && el.id ? live.current.byDom.get(el.id) ?? null : null);
  const putStop = (el: HTMLElement | null) => {
    const prev = stopEl.current;
    if (prev && prev !== el) prev.tabIndex = -1;
    if (el) el.tabIndex = 0;
    stopEl.current = el;
  };
  /* the stop when the focus is elsewhere: the first selected row shown, the last focused row, the first row */
  const restingStop = () => {
    const { rows: rs, posOf: p } = live.current;
    const s = firstSelOf(rs, live.current.selSet, live.current.mode);
    if (s !== null) return s;
    if (lastFocused.current !== null && p.has(lastFocused.current)) return lastFocused.current;
    return rs[0]?.key ?? null;
  };
  const focusRow = (k: string) => {
    const el = elOf(k);
    if (!el) return;
    putStop(el);
    focusKey.current = k; lastFocused.current = k; focusedEl.current = el;
    /* the reader moved on: a request to open another row that has not opened (the app declined it) is no longer theirs */
    for (const id of readerOpened.current) if (id !== k) readerOpened.current.delete(id);
    el.focus({ preventScroll: true });
    (el.firstElementChild as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  };

  /* after every render: the focused row gone (its branch closed, or the item removed) moves the focus, only while the
     tree held it and nothing else has taken it; then the stop is set where it belongs */
  useIsoLayoutEffect(() => {
    const root = rootRef.current;
    const fe = focusedEl.current;
    if (root && holds.current && fe && !fe.isConnected) {
      const d = root.ownerDocument, host = (root.getRootNode() as ShadowRoot).host;
      const none = (a: Element | null) => !a || a === d.body || a === d.documentElement || a === host;
      if (none(activeIn(root)) && none(deepActive(d))) {
        const k = focusKey.current !== null ? replacement(prevRows.current, rows, posOf, index, focusKey.current) : rows[0]?.key ?? null;
        if (k !== null) focusRow(k);
        else if (emptyRef.current) { focusKey.current = null; focusedEl.current = emptyRef.current; emptyRef.current.focus({ preventScroll: true }); }
      }
    }
    prevRows.current = rows;
    const list = listRef.current;
    if (!list) { stopEl.current = null; return; }
    const want = holds.current && focusKey.current !== null && posOf.has(focusKey.current) ? focusKey.current : restingStop();
    const el = want !== null ? elOf(want) : null;
    list.querySelectorAll<HTMLElement>('li[tabindex="0"]').forEach((x) => { if (x !== el) x.tabIndex = -1; });
    stopEl.current = null;
    putStop(el);
  });

  /* ---- expansion and selection */
  const readerOpened = useRef(new Set<string>());
  const toggle = (id: string, want?: boolean) => {
    const { exp: e, openSet: o } = live.current;
    const isOpen = o.has(id), next = want ?? !isOpen;
    if (next === isOpen) return;
    if (next) readerOpened.current.add(id);
    setExp(next ? [...e, id] : e.filter((x) => x !== id));
  };
  const choose = (ids: string[]) => {
    const { sel: s } = live.current;
    if (ids.length === s.length && ids.every((x, i) => x === s[i])) return;
    setSel(ids);
  };
  /* the range anchor (multiple): its row, the selection a range from it adds to, and the selection its last gesture
     left. It holds only while the selection is still that: changed by anything else (Ctrl+A, the app through
     `selected`), the next range starts again from the selection as it is and the focused row */
  const anchor = useRef<{ key: string; base: string[]; left: string[] } | null>(null);
  const same = (a: readonly string[], b: readonly string[]) => { if (a.length !== b.length) return false; const x = new Set(a); return b.every((id) => x.has(id)); };
  const eligibleRow = (r: Row | undefined): r is Row & { item: TreeItem } => !!r && !!r.item && r.item.selectable !== false && !r.disabled;
  const toggleSel = (k: string) => {
    const { sel: s, selSet: ss } = live.current;
    const next = ss.has(k) ? s.filter((x) => x !== k) : [...s, k];
    anchor.current = { key: k, base: next, left: next };
    choose(next);
  };
  const range = (target: string, from: string | null) => {
    const { rows: rs, posOf: p, sel: s } = live.current;
    let a = anchor.current;
    if (!a || !p.has(a.key) || !same(a.left, s)) a = { key: from !== null && p.has(from) ? from : target, base: s, left: s };
    const i = p.get(a.key)!, j = p.get(target);
    if (j === undefined) return;
    const out = [...a.base], has = new Set(out);
    for (let x = Math.min(i, j); x <= Math.max(i, j); x++) { const r = rs[x]; if (eligibleRow(r) && !has.has(r.id)) { has.add(r.id); out.push(r.id); } }
    anchor.current = { ...a, left: out };
    choose(out);
  };
  const activate = (it: TreeItem) => activateRef.current?.(it);

  /* ---- loading on demand */
  const mounted = useRef(false);
  /* development only: the items whose load has resolved, as they did, until they are looked at for the children */
  const toWarn = useRef<Set<string> | null>(null);
  /* the status line, and the load it speaks for (cleared when that load succeeds: the rows say the rest) */
  const [said, setSaid] = useState<{ text: string; lang: string | undefined; id: string | null }>({ text: '', lang: undefined, id: null });
  const nameOf = (it: TreeItem) => textOf(it) || it.id;
  /* the words as committed when the announcement is made: a load that ends after the locale or labels changed speaks
     the new ones */
  const speak = (kind: 'loading' | 'failed', it: TreeItem) => {
    const v = voice.current;
    setSaid({ text: v.say[kind](nameOf(it)), lang: v.lang[kind], id: it.id });
  };
  /* the load it spoke for is over (done, or its children came with the data): the rows say the rest */
  const unsay = (id: string) => setSaid((w) => (w.id === id && w.text ? { text: '', lang: undefined, id: null } : w));
  const start = (id: string, reader: boolean) => {
    const it = live.current.index.get(id)?.item;
    const load = loadRef.current;
    if (!it || !load) return;
    const token = {};
    /* said when the reader asked for it or the branch is the focused row, whatever opened it; a load the app started
       on a row the focus is not on is not */
    const heard = reader || (holds.current && focusKey.current === id);
    loads.set(id, { status: 'pending', token, reader: heard });
    if (heard) speak('loading', it);
    let p: Promise<unknown>;
    try { p = Promise.resolve(load(it)); } catch (err) { p = Promise.reject(err); }
    /* still awaited, and the committed item still waits for its children: else (gone, its children arrived, or no
       longer hasChildren) the record goes and the completion says nothing. The committed items, not the effect's
       clean-up: a completion can land after a commit and before its effects run */
    /* while unmounted for a time (a hidden Activity) the record still takes the outcome, so the tree shown again has
       its children or its retry row rather than a load that never ends; it only says nothing then */
    const ours = () => {
      const r = loads.get(id);
      if (r?.token !== token) return null;
      const now = live.current.index.get(id)?.item;
      if (!now || !toLoad(now)) { loads.delete(id); unsay(id); bumpLoads(); return null; }
      return { r, now };
    };
    p.then(() => {
      const o = ours();
      if (!o) return;
      o.r.status = 'resolved'; inDev(() => { (toWarn.current ??= new Set()).add(id); }); bumpLoads();
      unsay(id);
    }, () => {
      const o = ours();
      if (!o) return;
      o.r.status = 'failed';
      /* hidden meanwhile: nothing is said, and the loading words do not stay (the retry row says the rest) */
      if (mounted.current && (o.r.reader || holds.current)) speak('failed', o.now); else unsay(id);
      bumpLoads();
    });
    bumpLoads();
  };
  const retry = (id: string) => { readerOpened.current.delete(id); start(id, true); };
  /* a layout effect: hidden in an Activity, it is let go in the commit that hides the tree, before any completion can
     run after it (a passive clean-up would come later) */
  useIsoLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  /* after the opening has committed: every open branch with children still to load starts once; records of items
     that are gone, now have their children or no longer have any to load are let go, a pending one too (the app's children are authoritative:
     the load's completion, or its rejection, is then ignored and says nothing) */
  useEffect(() => {
    let changed = false;
    for (const [id] of loads) {
      const it = index.get(id)?.item;
      if (!it || !toLoad(it)) { loads.delete(id); unsay(id); changed = true; }
    }
    /* a request to open that the app declined (controlled) leaves no mark for a later opening of its own */
    for (const id of readerOpened.current) if (!openSet.has(id)) readerOpened.current.delete(id);
    for (const r of rows) {
      if (!r.item || !r.open || !toLoad(r.item) || loads.has(r.id)) continue;
      const reader = readerOpened.current.has(r.id);
      readerOpened.current.delete(r.id);
      start(r.id, reader);
    }
    if (changed) bumpLoads();
  });
  useDataWarnings('TreeView', () => {
    const all: string[] = [];
    for (const id of toWarn.current ?? []) {
      const it = index.get(id)?.item;
      if (it && toLoad(it)) all.push(`onLoadChildren for "${id}" resolved, but the item still has no children; give it \`children\` (an empty array for none)`);
    }
    toWarn.current?.clear();
    return all;
  });

  /* a JSX label without textValue has no name to type to and is named by its content */
  useDataWarnings('TreeView', (_, { blank }) => {
    const all: string[] = [];
    for (const [id, { item }] of index) {
      if (typeof item.label !== 'string' && blank(item.textValue)) all.push(`item "${id}" has a label that is not a string; give it a \`textValue\``);
    }
    return all;
  }, [index]);
  useDevWarning('TreeView', 'no name', ({ blank }) => blank(ariaLabelledby || (label ?? ariaLabel)) && 'it has no name: give it a `label` or `aria-labelledby`');

  /* ---- the tooltip for a truncated label: one per tree, shown for the row under the pointer (after 500 ms) or with
     the keyboard focus (at once); the full label is already the row's name, so it is hidden from screen readers. As
     Tooltip: it stays open while the pointer is on it, Escape closes it wherever the focus is (a layer), and it fades
     out. It goes when its row leaves the page (its branch closed, the item removed), on scroll and on resize */
  type Tip = { key: string; anchor: HTMLElement; out?: boolean };
  const [tip, setTip] = useState<Tip | null>(null);
  const tipTimer = useRef(0);
  const tipEl = useRef<HTMLDivElement>(null);
  const truncated = (lab: Element | null): lab is HTMLElement => !!lab && (lab as HTMLElement).scrollWidth > (lab as HTMLElement).clientWidth + 0.5;
  const labelOfRow = (li: Element | null) => li?.firstElementChild?.querySelector(':scope > .sg-tree__label') ?? null;
  const closeTip = () => setTip((t) => (t && !t.out ? { ...t, out: true } : t));
  /* soon: the 120 ms grace to move onto the tip */
  const hideTip = (soon = false) => {
    clearTimeout(tipTimer.current);
    if (soon) tipTimer.current = window.setTimeout(closeTip, 120);
    else closeTip();
  };
  const showTip = (key: string, anchor: HTMLElement) => { clearTimeout(tipTimer.current); setTip({ key, anchor }); };
  useEffect(() => () => clearTimeout(tipTimer.current), []);
  const tipIn = tip && !tip.out ? tip : null;
  const placeTip = (t: HTMLElement, a: HTMLElement) => {
    const at = place({ width: t.offsetWidth, height: t.offsetHeight }, a.getBoundingClientRect(), 'top-start', 6, 8, dirOf(a));
    t.style.left = `${at.x + scrollX}px`; t.style.top = `${at.y + scrollY}px`; t.dataset.side = at.side;
  };
  /* gone at once, not faded: its label is no longer cut, or no longer laid out */
  const dropTip = (k: Tip) => { clearTimeout(tipTimer.current); setTip((t) => (t === k ? null : t)); };
  /* placed after every render while it is open: a branch opening or closing above its row moves it with the row */
  useIsoLayoutEffect(() => {
    const t = tipEl.current;
    if (!tipIn || !t || !tipIn.anchor.isConnected) return;
    placeTip(t, tipIn.anchor);
  });
  useIsoLayoutEffect(() => {
    const t = tipEl.current;
    if (!tipIn || !t) return;
    animationsOf(t).forEach((x) => x.cancel());
    if (prefersReducedMotion(t)) fade(t, 0, 1, timing.appear);
    else animate(t, [{ opacity: 0, transform: `translateY(${t.dataset.side === 'bottom' ? -4 : 4}px)` }, { opacity: 1, transform: 'none' }], 'snappy');
    const pop = pushLayer(() => hideTip(), false, t);
    const off = () => hideTip();
    /* a scroll anywhere: the document's reach the window; a shadow root's do not leave it, so it is asked too */
    const a = tipIn.anchor, root = a.getRootNode();
    const inShadow = root.nodeType === 11;   /* a shadow root (a document fragment) */
    addEventListener('scroll', off, true);
    if (inShadow) root.addEventListener('scroll', off, true);
    addEventListener('resize', off);
    /* the label resized without a render of the tree (its column narrowed or widened, an ancestor hidden): placed
       again while it is still cut and laid out, else gone */
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
      if (!a.isConnected || !a.getClientRects().length || !truncated(a)) dropTip(tipIn);
      else placeTip(t, a);
    }) : null;
    ro?.observe(a);
    return () => {
      pop(); ro?.disconnect();
      removeEventListener('scroll', off, true); removeEventListener('resize', off);
      if (inShadow) root.removeEventListener('scroll', off, true);
    };
  }, [tipIn]);
  /* closing: it fades out over the overlays' quick exit, then leaves; shown again meanwhile, it turns round */
  useEffect(() => {
    const t = tipEl.current;
    if (!tip?.out) return;
    const gone = () => setTip((x) => (x === tip ? null : x));
    if (!t) { gone(); return; }
    let alive = true;
    animationsOf(t).forEach((x) => x.cancel());
    fade(t, 1, 0, timing.leave).then(() => { if (alive) gone(); });
    return () => { alive = false; };
  }, [tip]);
  /* its row gone from the page, or labels wrapping now (shown in full): it goes, at once */
  useIsoLayoutEffect(() => {
    /* only this tip: one the focus recovery has just opened for another row stays */
    if (tip && (wrap || !tip.anchor.isConnected || !posOf.has(tip.key) || (!tip.out && !truncated(tip.anchor)))) dropTip(tip);
  });
  const tipItem = tip ? index.get(tip.key)?.item : undefined;

  /* ---- the reader's gestures: one outcome each (the contract's table) */
  const act = (k: string, how: 'press' | 'enter' | 'space', shift = false, from: string | null = focusKey.current) => {
    const { rows: rs, posOf: p, mode: m } = live.current;
    const r = rs[p.get(k) ?? -1];
    if (!r) return;
    /* under a disabled branch the failure is read, and there is nothing to run */
    if (!r.item) { if (how !== 'space' && !r.disabled) retry(r.id); return; }
    const it = r.item;
    if (r.disabled) { if (r.branch) toggle(it.id); return; }
    if (!m) { if (r.branch) toggle(it.id); if (how !== 'space') activate(it); return; }
    /* in a tree that selects, a row with nothing to choose: a branch only opens and closes, a leaf activates */
    if (it.selectable === false) { if (r.branch) toggle(it.id); else if (how !== 'space') activate(it); return; }
    if (m === 'single') { choose([it.id]); if (how !== 'space') activate(it); return; }
    if (how === 'enter') { activate(it); return; }
    if (shift && how === 'press') { range(k, from); return; }
    toggleSel(k);
  };

  const typeAhead = useRef<ReturnType<typeof createTypeAhead> | null>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const li = (e.target as Element).closest?.('li[role="treeitem"]');
    if (!li || li !== e.target) return;
    const k = keyOfEl(li);
    if (k === null) return;
    const { rows: rs, posOf: p, mode: m } = live.current;
    const i = p.get(k)!, r = rs[i];
    const ctrl = e.ctrlKey || e.metaKey;
    const key = e.key;
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    const rtl = dirOf(e.currentTarget) === 'rtl';
    const inward = rtl ? 'ArrowLeft' : 'ArrowRight', outward = rtl ? 'ArrowRight' : 'ArrowLeft';
    const move = (to: number) => {
      e.preventDefault(); hideTip();
      const t = rs[Math.max(0, Math.min(rs.length - 1, to))];
      if (!t) return;
      if (e.shiftKey && m === 'multiple' && (key === 'ArrowDown' || key === 'ArrowUp')) range(t.key, k);
      focusRow(t.key);
    };
    if (key === 'ArrowDown' && !ctrl && !e.altKey) return move(i + 1);
    if (key === 'ArrowUp' && !ctrl && !e.altKey) return move(i - 1);
    if (key === 'Home' && !e.shiftKey) return move(0);
    if (key === 'End' && !e.shiftKey) return move(rs.length - 1);
    if (key === inward && !ctrl && !e.altKey) {
      e.preventDefault();
      if (!r.item || !r.branch) return;
      if (!r.open) { toggle(r.id, true); return; }
      const nx = rs[i + 1];
      if (nx && nx.parent === r.id) { hideTip(); focusRow(nx.key); }
      return;
    }
    if (key === outward && !ctrl && !e.altKey) {
      e.preventDefault();
      if (r.item && r.branch && r.open) { toggle(r.id, false); return; }
      if (r.parent !== null) { hideTip(); focusRow(r.parent); }
      return;
    }
    if (ctrl && !e.altKey && (key === 'a' || key === 'A') && m === 'multiple') {
      e.preventDefault();
      const { sel: s } = live.current, out = [...s], has = new Set(s);
      for (const x of rs) if (eligibleRow(x) && !has.has(x.id)) { has.add(x.id); out.push(x.id); }
      choose(out);
      return;
    }
    if (ctrl || e.altKey) return;
    const ta = (typeAhead.current ??= createTypeAhead());
    const now = performance.now();
    if (key === ' ' && !ta.active(now)) { e.preventDefault(); act(k, 'space', e.shiftKey); return; }
    if (key === 'Enter') { e.preventDefault(); act(k, 'enter'); return; }
    if (([...key].length === 1 && key.trim() !== '') || key === ' ') {
      e.preventDefault();
      const j = ta.find(key, now, rs.length, i, (x) => (rs[x].item ? textOf(rs[x].item!) : ''));
      if (j >= 0 && j !== i) { hideTip(); focusRow(rs[j].key); }
    }
  };

  /* the focused row before a press moved the focus (pointerdown comes before the focus, the click after it): a Shift
     press's range starts there. Undefined: no press began in the tree (a click() from script) */
  const pressFrom = useRef<string | null | undefined>(undefined);
  const onPointerDown = () => { hideTip(); pressFrom.current = holds.current ? focusKey.current : null; };
  const onClick = (e: MouseEvent<HTMLUListElement>) => {
    const t = e.target as Element;
    const row = t.closest?.('.sg-tree__row');
    const li = row?.parentElement;
    if (!row || !li || li.getAttribute('role') !== 'treeitem' || !e.currentTarget.contains(li)) return;
    const k = keyOfEl(li);
    if (k === null) return;
    hideTip();
    const was = pressFrom.current !== undefined ? pressFrom.current : holds.current ? focusKey.current : null;
    pressFrom.current = undefined;
    focusRow(k);
    const { rows: rs, posOf: p } = live.current;
    const r = rs[p.get(k)!];
    /* the chevron toggles only */
    if (r.item && r.branch && t.closest('.sg-tree__toggle')) { toggle(r.id); return; }
    act(k, 'press', e.shiftKey, was);
  };

  const onPointerOver = (e: PointerEvent<HTMLUListElement>) => {
    if (wrap || e.pointerType === 'touch') return;
    const lab = (e.target as Element).closest?.('.sg-tree__label');
    const li = lab?.parentElement?.parentElement ?? null;
    const k = li && lab?.parentElement?.classList.contains('sg-tree__row') ? keyOfEl(li) : null;
    if (k === null || k.startsWith(RETRY)) return;
    if (tipIn?.key === k) { clearTimeout(tipTimer.current); return; }
    /* onto a label shown in full: the open tip goes (after the grace), and a pending one does not come */
    if (!truncated(lab)) { leave(); return; }
    clearTimeout(tipTimer.current);
    /* one open or fading: the next shows at once, as Tooltip's */
    if (tip) showTip(k, lab); else tipTimer.current = window.setTimeout(() => showTip(k, lab), 500);
  };
  /* the pointer left the label or the tip: it goes after the grace, unless it is the keyboard's (the focused row's) */
  const leave = () => {
    clearTimeout(tipTimer.current);
    if (tipIn && (!focusedEl.current || !holds.current || focusKey.current !== tipIn.key)) hideTip(true);
  };
  const onPointerOut = (e: PointerEvent<HTMLUListElement>) => {
    const lab = (e.target as Element).closest?.('.sg-tree__label');
    if (!lab || (e.relatedTarget instanceof Node && lab.contains(e.relatedTarget))) return;
    leave();
  };

  const onRootFocus = (e: FocusEvent<HTMLDivElement>) => {
    onFocus?.(e);
    const t = e.target as HTMLElement;
    if (t === emptyRef.current) { holds.current = true; focusedEl.current = t; focusKey.current = null; return; }
    if (t.getAttribute('role') !== 'treeitem' || !listRef.current?.contains(t)) return;
    const k = keyOfEl(t);
    if (k === null) return;
    holds.current = true; focusKey.current = k; lastFocused.current = k; focusedEl.current = t;
    putStop(t);
    /* keyboard focus on a truncated label shows it in full at once */
    if (!wrap && !k.startsWith(RETRY) && t.matches?.(':focus-visible')) {
      const lab = labelOfRow(t);
      if (truncated(lab)) showTip(k, lab);
      else if (tipIn) hideTip();
    }
  };
  const onRootBlur = (e: FocusEvent<HTMLDivElement>) => {
    onBlur?.(e);
    const t = e.target as HTMLElement, next = e.relatedTarget as Node | null;
    if (next && rootRef.current?.contains(next)) return;
    /* the focus left for a control outside: the tree no longer holds it, and a request to open that has not opened is
       no longer the reader's, before that control's own focus handler can open it (the microtask below covers a blur
       with no next element) */
    if (next) { readerOpened.current.clear(); holds.current = false; }
    hideTip();
    /* still in the page once the blur is over: the reader moved the focus away, and the stop goes back to rest. A row
       taken out of the page is the layout effect's to recover */
    queueMicrotask(() => {
      if (!t.isConnected || activeIn(t) === t) return;
      const root = rootRef.current;
      if (root && root.contains(activeIn(root))) return;
      holds.current = false;
      readerOpened.current.clear();   /* a request to open that has not opened is no longer the reader's */
      const s = restingStop();
      putStop(s !== null ? elOf(s) : null);
    });
  };

  const name = ariaLabelledby ? { 'aria-labelledby': ariaLabelledby } : { 'aria-label': label ?? ariaLabel };
  const emptyWord = { text: labels.empty ?? words.empty, lang: wordOf('empty').lang };
  const scroll = maxHeight !== undefined;

  return (
    <div ref={setRoot} {...rest} className={cx('sg-tree', scroll && 'sg-tree--scroll', indentGuides === 'connectors' ? 'sg-tree--connectors' : indentGuides === true && 'sg-tree--guides', className)} data-wrap={wrap || undefined}
      style={scroll ? { ...style, maxHeight } : style} {...(scroll ? { tabIndex: -1 } : {})} onFocus={onRootFocus} onBlur={onRootBlur}>
      {items.length > 0 ? (
        <ul ref={listRef} role="tree" className="sg-tree__list" {...name} aria-describedby={ariaDescribedby}
          aria-multiselectable={mode === 'multiple' || undefined}
          onKeyDown={onKeyDown} onClick={onClick} onPointerOver={onPointerOver} onPointerOut={onPointerOut} onPointerDown={onPointerDown}>
          {items.map((it, i) => <TreeNode key={it.id} item={it} level={1} pos={i + 1} size={items.length} off={false} token={tokens.get(it.id)?.token ?? c} c={c} />)}
        </ul>
      ) : (
        <div ref={emptyRef} className="sg-tree__empty" tabIndex={-1} lang={empty === undefined ? emptyWord.lang : undefined}>{empty ?? emptyWord.text}</div>
      )}
      {/* outside the busy branch: progress and failure of a load, and nothing while the reader moves */}
      <span role="status" className="sg-visually-hidden" lang={said.lang}>{said.text}</span>
      {tip && tipItem && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={tipEl} className="sg-tooltip sg-tree__tip" aria-hidden="true"
            onPointerEnter={() => clearTimeout(tipTimer.current)} onPointerLeave={leave}>{tipItem.label}</div>
        </Portal>
      )}
    </div>
  );
});

function firstSelOf(rows: Row[], sel: ReadonlySet<string>, mode: Mode): string | null {
  if (!sel.size) return null;
  for (const r of rows) if (r.item && selectedIn(r.item, sel, mode, r.disabled)) return r.key;
  return null;
}

/* where the focus goes when its row left the page: the row itself if it is shown again (moved), the nearest shown
   ancestor when it is still in the items (its branch closed), else the row before it that is still shown, else the
   one after it, else the first row */
function replacement(prev: Row[], rows: Row[], posOf: Map<string, number>, index: Index, k: string): string | null {
  if (posOf.has(k)) return k;
  const id = k.startsWith(RETRY) ? null : k;
  if (id !== null && index.has(id)) {
    for (let x = index.get(id)!.parent; x !== null; x = index.get(x)?.parent ?? null) if (posOf.has(x)) return x;
  }
  const at = prev.findIndex((r) => r.key === k);
  if (at >= 0) {
    for (let j = at - 1; j >= 0; j--) if (posOf.has(prev[j].key)) return prev[j].key;
    for (let j = at + 1; j < prev.length; j++) if (posOf.has(prev[j].key)) return prev[j].key;
  }
  return rows[0]?.key ?? null;
}
