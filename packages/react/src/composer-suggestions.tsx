/* ComposerSuggestions (#23): commands and mentions in the Composer. A character typed in the field ("/", "@") opens a
   list over the card; what is picked stands in the draft as plain text with a mark behind it, is removed whole by one
   Backspace, and is given to the app with its id on send. The field stays the browser's own textarea: the marks are
   drawn by a copy of its text behind it, so they add no width, and the IME, Undo, selection and spelling stay native.
   Which text is a token is followed through every edit (composer-tokens.ts); where it is not certain, it is text. */
import { useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { dataAttrs, mergeRefs, useIsoLayoutEffect, useLatest, useStableId, type DataAttributes } from './utils';
import { useShutWhenDisabled } from './fieldset';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useAnchored } from './overlay-hooks';
import { useMessages, useWordLang } from './messages';
import { cx } from './utils';
import { ComposerSlot } from './composer-slot';
import { createTokenHistory, findTrigger, followEdit, matchItems, opensAt, spliceOf, tokenAt, validTokens, type ComposerToken, type EditKind, type TriggerMatch } from './composer-tokens';

/** one row of a trigger's list */
export type ComposerItem = {
  /** given back on send with the token: the command's name, the person's id. Unique in its list: later rows with
      the same id are left out */
  id: string;
  /** the row's text; the draft gets the trigger's character and this */
  label: string;
  /** a second line under the label */
  description?: string;
  /** a glyph before the label (decorative: hidden from a screen reader, so nothing to press in it) */
  icon?: ReactNode;
  /** the heading the row stands under; rows with the same one are kept together */
  group?: string;
  /** other words the row is found by */
  keywords?: readonly string[];
  /** shown, but cannot be picked */
  disabled?: boolean;
  /** the text put in the draft after the character, in place of `label` */
  insert?: string;
  /** `data-*` attributes for the row */
  dataAttributes?: DataAttributes;
};
/** a character that opens a list, and what the list offers */
export type ComposerTrigger = {
  /** the character: "/", "@", "#". Not a letter, a digit or a space */
  char: string;
  /** the list's name: "People", "Commands" */
  label: string;
  /** where the character opens the list: 'word' (default), at the start of a word; 'start', only as the draft's first
      character */
  at?: 'word' | 'start';
  /** the rows: a list, searched by label and keywords; or a function given what was typed after the character, whose
      rows are shown as returned, without further filtering. It is called again when the query changes, not when the
      function does: when the rows come from another source (another workspace), give the Composer a different `key`. The signal is aborted once the answer
      is no longer wanted */
  items: readonly ComposerItem[] | ((query: string, signal: AbortSignal) => readonly ComposerItem[] | Promise<readonly ComposerItem[]>);
};
export type ComposerSuggestionsProps = {
  /** the characters that open a list, and their rows */
  triggers: readonly ComposerTrigger[];
  /** the tokens in the starting draft, as `onTokensChange` gave them: with the text (`value` or `defaultValue`), they
      bring a saved draft back. Read once: to show another conversation's draft, give the Composer that conversation's
      `key`. A token whose range does not hold its text is left out */
  defaultTokens?: readonly ComposerToken[];
  /** called with the tokens when they change, or move with the text before them (not for `defaultTokens` themselves). An
      app that keeps drafts saves them with the text. Text the app itself puts in the field has no tokens, so with
      `value`, set the text `onChange` gives at once and unchanged: set later, or to other text, tokens can be lost */
  onTokensChange?: (tokens: ComposerToken[]) => void;
  /** words of its own, over the locale's: the list's status with nothing to show, while its rows are on their way, and
      when they could not be loaded */
  labels?: { empty?: string; loading?: string; failed?: string };
};

type Draft = { text: string; tokens: readonly ComposerToken[] };
/* `turn` counts the openings and the queries: the active row is one's */
type Open = Omit<TriggerMatch, 'index'> & { char: string; turn: number };
const copy = (x: readonly ComposerToken[]) => x.map((t) => ({ ...t }));
const KINDS: Record<string, EditKind | undefined> = {
  insertText: 'insert', insertLineBreak: 'insert', insertParagraph: 'insert', insertFromPaste: 'insert', insertFromDrop: 'insert', insertFromYank: 'insert', insertReplacementText: 'insert',
};
const kindOf = (type: string): EditKind | undefined => KINDS[type] ?? (type.startsWith('delete') ? 'delete' : undefined);
const sameTokens = (a: readonly ComposerToken[], b: readonly ComposerToken[]) => a.length === b.length && a.every((t, i) => t.id === b[i]!.id && t.char === b[i]!.char && t.start === b[i]!.start && t.text === b[i]!.text);
/* in a shadow root, the root's own */
const focused = (el: HTMLElement) => (el.getRootNode() as Document | ShadowRoot).activeElement === el;
const BLEED = 2;
const COPIED = ['font', 'letterSpacing', 'wordSpacing', 'lineHeight', 'padding', 'textIndent', 'textTransform', 'tabSize', 'wordBreak', 'lineBreak', 'direction', 'unicodeBidi', 'textAlign', 'whiteSpace', 'overflowWrap'] as const;
/* a card this narrow (a phone) gives the list its whole width */
const NARROW = 480;
/* the list's least width on a wider one: the anchor is as wide, and the panel at least as wide as its anchor */
const LIST = 280;

export function ComposerSuggestions({ triggers, defaultTokens, onTokensChange, labels = {} }: ComposerSuggestionsProps) {
  const slot = useContext(ComposerSlot);
  if (!slot) throw new Error('ComposerSuggestions goes in a Composer: <Composer suggestions={<ComposerSuggestions triggers={…} />} />');
  const { area, plug, editable, catchUp, setAria, hintId, locale } = slot;
  /* as the field has it: a textarea's line breaks are all \n */
  const text = slot.text.replace(/\r\n?/g, '\n');
  const m = useMessages(locale).composer;
  const lang = useWordLang(locale);
  const listId = useStableId('sg-composer-list');

  /* the draft and its tokens as the field now holds them: ahead of the render while an edit is being handled */
  const [begun] = useState<Draft>(() => ({ text, tokens: validTokens(text, copy(defaultTokens ?? [])) }));
  const now = useRef(begun);
  const [marks, setMarks] = useState(begun);
  const history = useRef<ReturnType<typeof createTokenHistory>>(undefined);
  history.current ??= createTokenHistory(now.current);
  const told = useRef(now.current.tokens);
  const [opened, setOpen] = useState<Open | null>(null), turns = useRef(0);
  /* its rule may have changed since it opened: a list its place no longer allows is closed */
  const rule = editable && opened ? triggers.find((x) => x.char === opened.char) : undefined;
  const trigger = rule && opensAt(now.current.text, opened!.start, rule, now.current.tokens) ? rule : undefined, open = trigger ? opened : null;
  const lost = opened !== null && !trigger;
  useEffect(() => { if (lost) setOpen(null); }, [lost]);
  const barred = useShutWhenDisabled(area, !!opened, !editable, () => setOpen(null));
  /* the character whose list was closed (Escape, Enter with nothing to pick): it stays closed until the caret leaves */
  const shut = useRef(-1);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const mirror = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  /* An edit is followed at once (`now`) and settled in the render it causes, once the app has taken the text, changed it
     or refused it: only then is the app told. `kept` is the draft last settled; `asked`, an edit waits */
  const first = useRef(now.current.tokens), kept = useRef(now.current), asked = useRef(false);
  const [edits, setEdits] = useState(0);
  const changed = () => setEdits((n) => n + 1);
  const settle = (next: Draft) => {
    /* the browser's Undo does not go back past what the app put there */
    if (next.text !== now.current.text || !sameTokens(next.tokens, now.current.tokens)) history.current = createTokenHistory(next);
    now.current = kept.current = next; asked.current = false;
    setMarks((d) => (d.text === next.text && sameTokens(d.tokens, next.tokens) ? d : next));
    if (!sameTokens(told.current, next.tokens)) { told.current = next.tokens; onTokensChange?.(copy(next.tokens)); }
  };
  useIsoLayoutEffect(() => {
    const was = now.current, mine = text === was.text;
    /* the app's own text (another conversation's, a sent draft emptied) has no tokens: the same name in it can be another
       person. Its answer to an edit is that edit's: refused, the draft before; changed, followed */
    const tokens = mine ? was.tokens : !asked.current ? [] : text === kept.current.text ? kept.current.tokens : followEdit(was.tokens, was.text, text, null);
    if (!mine) { setOpen(null); shut.current = -1; }
    settle({ text, tokens });
    if (!mine && composing.current) composing.current.from = now.current;
  }, [text, edits]);
  const reset = (edited = false) => {
    const el = area.current!, value = edited ? el.defaultValue.replace(/\r\n?/g, '\n') : el.value;
    settle({ text: value, tokens: edited ? [] : validTokens(value, first.current) });
    shut.current = -1;
    if (composing.current) composing.current = { from: now.current, sel: selOf(el) };   /* what goes on being composed is of this text */
    setOpen(null);
  };

  /* ---- the rows ---- */
  const query = open?.query ?? '';
  const source = trigger?.items, remote = typeof source === 'function';
  const ask = useLatest(source);
  const [answer, setAnswer] = useState<{ key: string; signal: AbortSignal; items?: readonly ComposerItem[]; failed?: boolean } | null>(null);
  const key = open ? `${open.char} ${query}` : '';
  useEffect(() => {
    const f = ask.current;
    if (!key || typeof f !== 'function') { setAnswer(null); return; }
    const stop = new AbortController();
    const settle = (a: { items?: readonly ComposerItem[]; failed?: boolean }) => { if (!stop.signal.aborted) setAnswer({ key, signal: stop.signal, ...a }); };
    try {
      const got = f(query, stop.signal);
      if ('then' in got) got.then((items) => settle({ items }), () => settle({ failed: true })); else settle({ items: got });
    } catch { settle({ failed: true }); }
    return () => stop.abort();
  }, [key, remote]);
  /* only this query's answer, and not an earlier one to the same query: a row that answered the last one could be picked by an Enter meant for this one */
  const found = remote ? (answer?.key === key && !answer.signal.aborted ? answer : null) : null;
  const rows = useMemo(() => {
    /* the first row of an id, as the app gave them: before the search, which moves rows */
    const ids = new Set<string>(), unique = (xs: readonly ComposerItem[]) => xs.filter((x) => !ids.has(x.id) && ids.add(x.id));
    const list = typeof source === 'function' ? unique(found?.items ?? []) : source ? matchItems(unique(source), query) : [];
    const groups = new Map<string, ComposerItem[]>();
    for (const x of list) { const g = groups.get(x.group ?? ''); if (g) g.push(x); else groups.set(x.group ?? '', [x]); }
    return [...groups];
  }, [remote ? found : source, query]);
  const flat = rows.flatMap(([, xs]) => xs);
  const [own, word] = found?.failed ? [labels.failed, 'suggestionsFailed'] as const : remote && !found ? [labels.loading, 'suggestionsLoading'] as const : [labels.empty, 'suggestionsEmpty'] as const;
  const status = flat.length ? null : <span lang={lang(own, m, word)}>{own ?? m[word]}</span>;
  /* the active row belongs to the rows it was chosen among: other rows start again, at the first match once something
     is typed, at none while there is only the character */
  const shown = JSON.stringify([open?.turn, query, flat.map((x) => x.id)]);
  const [act, setAct] = useState<{ of: string; i: number; keys: boolean } | null>(null);
  const active = act?.of === shown && !flat[act.i]?.disabled ? act.i : query ? flat.findIndex((x) => !x.disabled) : -1;
  const keys = act?.of === shown ? act.keys : true;

  /* ---- edits ---- */
  const composing = useRef<{ from: Draft; sel: { start: number; end: number } } | null>(null);
  const before = useRef<{ text: string; sel: { start: number; end: number } } | null>(null);
  const adding = useRef<{ start: number; text: string; item: ComposerItem; char: string } | null>(null);
  const selOf = (el: HTMLTextAreaElement) => ({ start: el.selectionStart, end: el.selectionEnd });

  const look = (el: HTMLTextAreaElement, typed: boolean) => {
    const caret = el.selectionStart;
    const hit = focused(el) && caret === el.selectionEnd ? findTrigger(el.value, caret, triggers, now.current.tokens) : null;
    if (!hit) { shut.current = -1; setOpen(null); return; }
    if (hit.start === shut.current) return;
    shut.current = -1;
    const { index, ...at } = hit, char = triggers[index]!.char;
    setOpen((o) => (o && o.start === at.start && o.char === char ? (o.query === at.query ? o : { ...at, char, turn: ++turns.current }) : typed ? { ...at, char, turn: ++turns.current } : null));
  };

  const edited = (e: Event) => {
    const el = area.current;
    if (!el) return;
    catchUp(true);
    const type = (e as InputEvent).inputType ?? '', was = now.current, value = el.value, hint = before.current, add = adding.current;
    before.current = null; adding.current = null;
    const same = value === was.text, caret = el.selectionStart === el.selectionEnd ? el.selectionEnd : -1;
    let next: readonly ComposerToken[];
    if (type === 'historyUndo' || type === 'historyRedo') next = history.current!.step(value, type === 'historyUndo' ? -1 : 1);
    else {
      const c = composing.current, from = c?.from ?? was;
      const kind = c ? 'compose' : kindOf(type), sel = c?.sel ?? (hint?.text === was.text ? hint.sel : null);
      /* what was selected may have been written over, whatever the texts say */
      const held = sel && !c && sel.end > sel.start ? from.tokens.filter((t) => t.end <= sel.start || t.start >= sel.end) : from.tokens;
      next = followEdit(held, from.text, value, kind && sel ? spliceOf(kind, from.text, value, sel, caret) : null);
      if (add && value.startsWith(add.text, add.start))
        next = validTokens(value, [...next, { char: add.char, id: add.item.id, text: add.text, start: add.start, end: add.start + add.text.length }]);
      if (!same || !sameTokens(was.tokens, next)) history.current!.edit(was, { text: value, tokens: next });
    }
    now.current = { text: value, tokens: next }; asked.current = true;
    /* only what is typed opens a list: not a paste, a drop or an Undo */
    look(el, composing.current !== null || type === 'insertText' || type.startsWith('deleteContent') || type === 'insertCompositionText');
    /* the text the same, React reports no change; else the app hears of the text first (Composer's onChange) */
    if (same) changed();
  };

  /** replaces a part of the field's text as the person's own edit: with Undo, and an input event */
  const write = (start: number, end: number, put: string) => {
    const el = area.current!;
    el.focus({ preventScroll: true });
    el.setSelectionRange(start, end);
    /* said here: Chromium and Firefox send no beforeinput for it */
    before.current = { text: el.value, sel: { start, end } };
    /* deprecated, and the one way that keeps the browser's Undo; where it is refused, the text is set without */
    let done = false;
    try { done = put ? document.execCommand('insertText', false, put) : document.execCommand('delete'); } catch { /* not there */ }
    if (done) return;
    el.setRangeText(put, start, end, 'end');
    el.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: put ? 'insertText' : 'deleteContentBackward' }));
  };
  /* applies a form reset not followed yet and closes the list, which was of the text before it; whether there was one */
  const turned = () => { const was = now.current; catchUp(); if (now.current === was) return false; setOpen(null); return true; };
  const pick = (x: ComposerItem | undefined) => {
    const el = area.current;
    if (!open || !trigger || !el || !x || x.disabled || el.readOnly || barred() || turned()) return;
    /* its line breaks as the field keeps them */
    const put = (trigger.char + (x.insert ?? x.label)).replace(/\r\n?/g, '\n'), after = el.value.slice(open.end), rest = el.value.length - (open.end - open.start);
    /* within the field's maxLength, as what is typed: the space after it is left out first; a token that does not fit
       whole is not put, and the list closes, so that the next Enter sends */
    const fits = (n: number) => el.maxLength < 0 || rest + n <= el.maxLength;
    if (!fits(put.length)) { close(); return; }
    adding.current = { start: open.start, text: put, item: x, char: trigger.char };
    setOpen(null);
    write(open.start, open.end, put + (/^[\s,.!?;:)\]}]/.test(after) || !fits(put.length + 1) ? '' : ' '));
    adding.current = null;
  };
  const close = () => { if (open) { shut.current = open.start; setOpen(null); } };
  const move = (by: 1 | -1) => {
    let i = active < 0 && by < 0 ? flat.length : active;
    do i += by; while (flat[i]?.disabled);
    if (flat[i]) setAct({ of: shown, i, keys: true });
  };

  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>): boolean => {
    const el = e.currentTarget, bare = !e.ctrlKey && !e.metaKey && !e.altKey;
    /* (not for another key: a send of a draft put back a moment ago has no tokens, below) */
    const plain = bare && !e.shiftKey;
    if (((open && plain) || e.key === 'Backspace' || e.key === 'Delete') && turned()) {
      if (open && plain && e.key === 'Enter') { e.preventDefault(); return true; }
    } else if (open && bare && !e.shiftKey) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); return true; }
      /* never a send while the list is open; a held Enter picks nothing */
      if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); if (flat[active]) pick(flat[active]); else close(); return true; }
      if (e.key === 'Tab') close();
    }
    if (bare && !e.shiftKey && (e.key === 'Backspace' || e.key === 'Delete') && !el.readOnly && !barred() && el.selectionStart === el.selectionEnd) {
      const t = tokenAt(now.current.tokens, el.selectionStart, e.key);
      if (t) { e.preventDefault(); write(t.start, t.end, ''); return true; }
    }
    return false;
  };

  const latest = useLatest({
    keyDown, changed, edited, look, reset,
    /* text not followed yet (a form reset a moment ago) has none that are certain */
    tokens: () => (area.current?.value === now.current.text ? copy(now.current.tokens) : []),
  });
  useIsoLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    setHost(el.parentElement);
    plug.current = { keyDown: (e) => latest.current.keyDown(e), changed: () => latest.current.changed(), tokens: () => latest.current.tokens(), reset: (edited) => latest.current.reset(edited) };
    /* the browser's own events: React's onBeforeInput is made from others and carries no inputType */
    const say = () => { catchUp(); before.current = { text: el.value, sel: selOf(el) }; };
    const input = (e: Event) => latest.current.edited(e);
    const start = () => { catchUp(); composing.current = { from: now.current, sel: selOf(el) }; };
    const end = () => { composing.current = null; };
    const moved = () => { if (focused(el)) latest.current.look(el, false); };
    const left = () => { composing.current = null; setOpen(null); };
    const scroll = () => { if (mirror.current) { mirror.current.scrollTop = el.scrollTop; mirror.current.scrollLeft = el.scrollLeft; } };
    const on: [EventTarget, string, (e: Event) => void][] = [
      [el, 'beforeinput', say], [el, 'input', input], [el, 'compositionstart', start], [el, 'compositionend', end],
      [el, 'blur', left], [el, 'scroll', scroll], [el, 'selectionchange', moved], [document, 'selectionchange', moved],
    ];
    for (const [t, k, f] of on) t.addEventListener(k, f);
    return () => { plug.current = null; composing.current = null; before.current = null; for (const [t, k, f] of on) t.removeEventListener(k, f); };
  }, []);

  /* ---- the marks: a copy of the field's text behind it ---- */
  const fit = () => {
    const el = area.current, p = mirror.current;
    if (!el || !p) return;
    const cs = getComputedStyle(el);
    for (const k of COPIED) p.style[k] = cs[k];
    /* wider than the field's text by what a mark spreads past it, or the first and last of a line are cut */
    for (const side of ['paddingLeft', 'paddingRight'] as const) p.style[side] = `${parseFloat(cs[side]) + BLEED || BLEED}px`;
    /* clientWidth is rounded: with the fraction it lost, or a line that just fits breaks in one of the two */
    const whole = parseFloat(cs.width) + (cs.boxSizing === 'border-box' ? 0 : parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight)), over = whole - el.clientWidth;
    /* only the fraction: whether a scrollbar and a border are in it differs, and they are whole pixels */
    const inner = el.clientWidth + (over - Math.round(over) || 0);
    p.style.left = `${el.offsetLeft + el.clientLeft - BLEED}px`; p.style.top = `${el.offsetTop + el.clientTop}px`;
    p.style.width = `${inner + 2 * BLEED}px`; p.style.height = `${el.clientHeight}px`;
    p.scrollTop = el.scrollTop; p.scrollLeft = el.scrollLeft;
    /* the list's place: along the card at the character, over the whole of a narrow card */
    const card = anchor?.parentElement, at = p.querySelector('[data-sg-at]');
    if (!anchor || !card || !at) return;
    const c = card.getBoundingClientRect(), k = c.width / card.offsetWidth || 1, wide = card.offsetWidth > NARROW;
    const rtl = cs.direction === 'rtl', r = at.getBoundingClientRect();
    anchor.style.left = wide ? `${((rtl ? r.right : r.left) - c.left) / k - card.clientLeft - (rtl ? LIST : 0)}px` : '0';
    anchor.style.width = wide ? `${LIST}px` : '100%';
  };
  const refit = useLatest(fit);
  const drawn = marks.tokens.length > 0 || open !== null;
  useIsoLayoutEffect(() => {
    if (!drawn) return;
    fit();
    const el = area.current!;
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => refit.current());
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawn, host]);
  useIsoLayoutEffect(fit);
  const { panel, mounted } = useAnchored(open !== null && anchor !== null, anchor, 'top-start', close, null, { matchWidth: true });
  const lightRef = useGlassLight(mounted);
  /* the rows stay as they were while the panel leaves */
  const last = useRef({ rows, status, label: '' });
  if (open) last.current = { rows, status, label: trigger?.label ?? '' };
  const view = last.current;

  /* the field's own attributes while the list is open; it stays a text box (aria-expanded is not one's) */
  const rowId = (i: number) => `${listId}-${i}`;
  useIsoLayoutEffect(() => {
    setAria(open ? { 'aria-autocomplete': 'list', 'aria-haspopup': 'listbox', 'aria-controls': listId, 'aria-activedescendant': active < 0 ? undefined : rowId(active) } : null);
  }, [open !== null, active, listId]);
  useIsoLayoutEffect(() => () => setAria(null), []);
  useIsoLayoutEffect(() => {
    if (!open || active < 0 || !keys) return;
    /* the list only, never its ancestors (as the Combobox's) */
    const list = panel.current?.querySelector<HTMLElement>(':scope > [data-sg-content]'), row = panel.current?.querySelector<HTMLElement>('.sg-option[data-active]');
    if (!list || !row) return;
    const edge = 6, top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top - edge < list.scrollTop) list.scrollTop = top - edge;
    else if (bottom + edge > list.scrollTop + list.clientHeight) list.scrollTop = bottom + edge - list.clientHeight;
  }, [open !== null, active, shown]);

  /* the copy: the tokens as marks, and the open character, for where it stands */
  const pieces: ReactNode[] = [];
  let i = 0;
  const upTo = (n: number) => { if (n > i) pieces.push(marks.text.slice(i, n)); i = n; };
  const at = open && open.start < marks.text.length ? open.start : -1;
  const place = () => { upTo(at); pieces.push(<span key="at" data-sg-at="">{marks.text[at]}</span>); i = at + 1; };
  for (const [k, t] of marks.tokens.entries()) {
    if (at >= i && at < t.start) place();
    /* both of a pair: which is on the left is the text's direction */
    const touches = marks.tokens[k - 1]?.end === t.start || marks.tokens[k + 1]?.start === t.end;
    upTo(t.start);
    pieces.push(<mark key={t.start} className="sg-composer__token" data-sg-touches={touches ? '' : undefined}>{t.text}</mark>);
    i = t.end;
  }
  if (at >= i) place();
  upTo(marks.text.length);

  let n = -1;
  return (<>
    <span id={hintId} hidden lang={lang(undefined, m, 'suggestionsHint')}>{triggers.map((t) => m.suggestionsHint(t.char, t.label)).join(' ')}</span>
    <span ref={setAnchor} className="sg-composer__at" aria-hidden="true" />
    {/* a zero-width space ends the copy, so that a last empty line has its height */}
    {host && drawn && createPortal(<div ref={mirror} className="sg-composer__marks" aria-hidden="true">{pieces}{'\u200b'}</div>, host)}
    {mounted && (
      <Portal className="sg-portal--passthrough sg-portal--anchored">
        {/* a press on the panel leaves the focus in the field */}
        <div ref={mergeRefs(panel, lightRef)} className={cx('sg-listbox sg-combobox__panel sg-composer__suggestions', glassClass('strong'))} onMouseDown={(e) => e.preventDefault()}>
          <div data-sg-content>
            <div id={listId} role="listbox" aria-label={view.label}>
              {view.rows.map(([group, xs], g) => {
                const items = xs.map((x) => {
                  const k = ++n;
                  return (
                    <div {...dataAttrs(x.dataAttributes)} key={x.id} id={rowId(k)} role="option" aria-selected={k === active} aria-disabled={x.disabled || undefined}
                      data-active={open && k === active ? (keys ? 'keys' : '') : undefined} className="sg-option"
                      onPointerMove={() => { if (!x.disabled && (active !== k || keys)) setAct({ of: shown, i: k, keys: false }); }}
                      onClick={() => pick(x)}>
                      {x.icon != null && x.icon !== false && <span aria-hidden="true" style={{ display: 'contents' }}>{x.icon}</span>}
                      <span className="sg-option__text">
                        <span className="sg-option__label">{x.label}</span>
                        {x.description && <span className="sg-option__desc">{x.description}</span>}
                      </span>
                    </div>
                  );
                });
                return group ? (
                  <div key={group} role="group" aria-labelledby={`${listId}-g${g}`}>
                    <div id={`${listId}-g${g}`} className="sg-listbox__group" role="presentation">{group}</div>{items}
                  </div>
                ) : items;
              })}
            </div>
            <div role="status" className="sg-combobox__status" data-hidden={view.status ? undefined : ''}>{view.status}</div>
          </div>
        </div>
      </Portal>
    )}
  </>);
}
