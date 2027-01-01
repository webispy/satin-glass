/* Combobox (0.5): a text field with a list of suggestions that narrows as you type — a city, a product, a person.
   One value; WAI-ARIA editable combobox with list autocomplete. Focus stays in the input; the list is driven with
   aria-activedescendant. Typing filters and makes the first match active; ↓ ↑ open and move, PageUp / PageDown move
   ten; Enter or a click takes the active suggestion; Escape closes and puts back the text of the value already
   chosen; leaving the field (Tab, a click elsewhere) does the same, and leaving it empty clears the value. Once the text
   has been emptied no suggestion is active until an arrow key, and Enter clears the value and closes the list. Keys are
   left alone while an IME is composing (Korean, Japanese…). Loading and "no results" are said in a status line
   outside the list. The panel is Select's: it blooms from the field and rows look and press the same; filtering
   changes the rows in place.
   multiple (0.6): several values, shown as small removable chips in the field before the text. Choosing toggles an
   option and keeps the list open (the text clears so the whole list comes back); Backspace in an empty field
   removes the last chip; the listbox is multi-selectable and the chips are named in the field's description. */
import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import type { Placement } from '@satin-glass/core';
import { chain, cx, dataAttrs, mergeRefs, popupLabel, useIsoLayoutEffect, useResettable, useStableId } from './utils';
import { useShutWhenDisabled } from './fieldset';
import { useFormField } from './form-field';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useAnchored } from './overlay-hooks';
import { CheckIcon, ChevronDownIcon, ClearIcon, CloseIcon } from './icons';
import type { SelectGroup, SelectOption } from './select';
import { useMessages, useWordLang } from './messages';

/** why a Combobox's text changed (onInputChange): typing ('input'), choosing an option ('select'), clearing the value
    ('clear': the clear button, or pressing Enter or leaving after emptying the text), or a reset to the chosen value's text ('restore') */
export type ComboboxInputReason = 'input' | 'select' | 'clear' | 'restore';
type ComboboxCommon<T extends string> = Omit<InputHTMLAttributes<HTMLInputElement>, 'children' | 'onChange' | 'value' | 'defaultValue' | 'multiple' | 'type' | 'role' | 'form' | 'name' | 'placeholder' | 'disabled' | 'required' | 'autoComplete' | 'spellCheck' | 'aria-labelledby' | 'aria-autocomplete' | 'aria-expanded' | 'aria-controls' | 'aria-activedescendant' | 'aria-invalid' | 'aria-required'> & {
  /** options and named groups, as Select; a rich (non-string) label needs textValue to be typed and matched */
  options: readonly (SelectOption<T> | SelectGroup<T>)[];
  /** the text in the field (control it to search a server) */
  inputValue?: string;
  /** the starting text when uncontrolled (default: the chosen value's text) */
  defaultInputValue?: string;
  /** called with the new text and why it changed: typed ('input'), a choice ('select'), the value cleared ('clear': the
      clear button, or pressing Enter or leaving after emptying the text), or put back to the value's text ('restore') */
  onInputChange?: (text: string, reason: ComboboxInputReason) => void;
  /** which options match the text (default: the text appears in the option's text, ignoring case); 'none' when the
      options already come filtered (a server search) */
  filter?: 'none' | ((option: SelectOption<T>, text: string) => boolean);
  /** the text of a chosen value that is not among the options (results that no longer include it) */
  getOptionText?: (value: T) => string;
  /** results are on their way: the list says so (labels.loading) in place of "No results" */
  loading?: boolean;
  /** a button that clears the value (default true) */
  clearable?: boolean;
  /** the visible label above the field, tied to the input */
  label?: ReactNode; placeholder?: string; helperText?: ReactNode; error?: ReactNode | boolean;
  disabled?: boolean;
  /** the value and the text can be read, focused, selected and submitted, not changed (default false): no list opens, and
      the clear, remove and list buttons are not shown (a disabled field looks as it does without this). As on a native input, `required` does not hold back the form
      then. Text being typed when it turns read-only goes back to the value's */
  readOnly?: boolean;
  /** submits the value with forms (`multiple`: one entry per value) */
  name?: string;
  /** the form will not submit while nothing is chosen (`multiple`: no values): the field then shows `requiredMessage`
      as its error, until a value is chosen or the form is reset. Text typed without choosing an option does not
      count */
  required?: boolean;
  /** what a required field left empty says when its form is submitted (default "Choose an option"; "항목을
      선택하세요" in Korean, from the ThemeProvider's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a field outside its `<form>`
      (the HTML `form` attribute; default: the form it is in). Enter in the field while its list is
      closed submits that form too */
  form?: string;
  placement?: Placement;
  labels?: { empty?: string; loading?: string; clear?: string; toggle?: string; remove?: (text: string) => string; chosen?: (texts: string[]) => string; count?: (n: number) => string };
  id?: string; className?: string; style?: CSSProperties;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start. It also names the open list */
  'aria-label'?: string;
};
export type ComboboxProps<T extends string = string> = ComboboxCommon<T> & (
  | {
      /** several values, shown as removable chips; `value`, `defaultValue` and `onChange` then take an array, and
          choosing toggles an option and keeps the list open */
      multiple?: false; value?: T | null; defaultValue?: T | null; onChange?: (value: T | null) => void }
  | {
      /** several values, shown as removable chips; `value`, `defaultValue` and `onChange` then take an array, and
          choosing toggles an option and keeps the list open */
      multiple: true; value?: readonly T[]; defaultValue?: readonly T[]; onChange?: (values: T[]) => void;
      /** when more than this many are chosen, a count ("3 selected") stands in for the chips, so the field keeps one
          line (a filter bar); a partial row of chips would hide most of the choice anyway. In a FilterBar the count also
          stands in where the chips do not fit on the line, regardless of this limit */
      maxChips?: number }
);

const isGroup = <T extends string>(x: SelectOption<T> | SelectGroup<T>): x is SelectGroup<T> => 'options' in x;
const textOf = <T extends string>(o: SelectOption<T>) => o.textValue ?? (typeof o.label === 'string' ? o.label : String(o.value));
const norm = (s: string) => s.normalize('NFC').toLocaleLowerCase();
const contains = <T extends string>(o: SelectOption<T>, q: string) => norm(textOf(o)).includes(norm(q));

/* the part of a string label that matches the text, emphasised. The label is drawn composed (NFC: the same glyphs),
   and its lower case is built one character at a time, each lower-case unit remembering where its character starts
   and ends in the drawn label, so that the mark covers whole characters even where lower-casing changes a length
   ('İ' becomes two units) or the label came decomposed (NFD) */
function Marked({ text, q }: { text: string; q: string }) {
  const t = text.normalize('NFC');
  const needle = q ? norm(q) : '';
  let each = '';
  const starts: number[] = [], ends: number[] = [];
  if (needle) {
    let at = 0;
    for (const ch of t) {
      const l = ch.toLocaleLowerCase();
      for (let k = 0; k < l.length; k++) { starts.push(at); ends.push(at + ch.length); }
      each += l; at += ch.length;
    }
  }
  /* the text the filter matched: the label lower-cased whole, where a letter's lower case can depend on its neighbours
     (a Greek Σ ending a word is ς). It lines up with the one built character by character unless their lengths differ */
  const whole = needle ? norm(text) : '', low = whole.length === each.length ? whole : each;
  const i = needle ? low.indexOf(needle) : -1;
  if (i < 0) return <>{t}</>;
  const a = starts[i], b = ends[i + needle.length - 1];
  return <>{t.slice(0, a)}<mark className="sg-option__match">{t.slice(a, b)}</mark>{t.slice(b)}</>;
}

const Values = ({ multi, children }: { multi: boolean; children: ReactNode }) => (multi ? <span className="sg-combobox__values">{children}</span> : <>{children}</>);

export const Combobox = /* @__PURE__ */ forwardRef(function Combobox<T extends string = string>(
  { options, multiple, value, defaultValue, onChange, inputValue, defaultInputValue, onInputChange, filter, getOptionText, loading, clearable = true,
    label, placeholder, helperText, error: errorProp, disabled, name, required, requiredMessage, form, placement = 'bottom-start', labels, id, className, style, 'aria-label': ariaLabel, ...props }: ComboboxProps<T>,
  ref: React.Ref<HTMLInputElement>,
) {
  const m = useMessages(), lang = useWordLang();
  const multi = multiple === true;
  /* the input takes the app's other attributes; a name for it goes through the options (`label`, `aria-label`) */
  const { maxChips = Infinity, 'aria-labelledby': _labelledBy, 'aria-describedby': appDescribedBy, onClick, onKeyDown, onBlur, readOnly, ...rest } = props as typeof props & { maxChips?: number; 'aria-labelledby'?: string };
  /* read-only (as on a native input, and as TextField and NumberField take it): the value and the text stay as they are;
     no list opens, Backspace changes nothing, and the buttons that would change it (clear, a chip's remove, the list's)
     are not there. It still takes the focus, and its text can be selected */
  const fixed = Boolean(readOnly);
  const [raw, setRaw, resetRaw] = useResettable<T | null | readonly T[]>(value, defaultValue ?? (multi ? [] : null), onChange as (v: T | null | readonly T[]) => void);
  /* one value (single) or none; the chosen list (multiple) */
  /* a value of the other mode (`multiple` changed under it, or the default was written for the other) is read in this
     one: the one value is the list's only one, a list's first is the one value */
  const v = multi ? null : ((Array.isArray(raw) ? raw[0] : raw) ?? null) as T | null;
  const list: readonly T[] = !multi || raw == null ? [] : Array.isArray(raw) ? raw : [raw];
  const setV = (x: T | null) => setRaw(x);
  /* the text of the values it may still have to name (the chosen ones, and the default a form's reset goes back to),
     and those last picked, so a chosen one keeps its name when a search no longer returns it; the text of other options is dropped once
     they leave the list, so a long-lived search does not keep every result it was ever given */
  const known = useRef(new Map<string, string>());
  /* what the reader chose of late: a controlled parent may take it only after other results have replaced the option,
     and after the next choice */
  const picked = useRef<readonly string[]>([]);
  const propose = (ks: readonly string[]) => { picked.current = [...new Set([...ks, ...picked.current])].slice(0, ks.length + 32); };
  const here = new Map<string, string>();
  for (const x of options) for (const o of isGroup(x) ? x.options : [x]) here.set(o.value, textOf(o));
  /* kept once committed: options of a render that never commits (a suspended transition) are not remembered */
  useIsoLayoutEffect(() => {
    const next = new Map(here);
    const keep = (k: string | null | undefined) => {
      const t = k == null ? undefined : known.current.get(k);
      if (k != null && t !== undefined && !next.has(k)) next.set(k, t);
    };
    for (const k of Array.isArray(raw) ? raw : [raw]) keep(k);   /* all it holds, those one value does not show too */
    for (const k of Array.isArray(defaultValue) ? defaultValue : [defaultValue]) keep(k);
    for (const k of picked.current) keep(k);
    known.current = next;
  });
  const textFor = (val: T | null) => (val == null ? '' : here.get(val) ?? known.current.get(val) ?? getOptionText?.(val) ?? String(val));

  const [ownText, setOwnText] = useState(() => defaultInputValue ?? (multi ? '' : textFor(v)));
  const text = inputValue ?? ownText;
  const setText = (t: string, reason: ComboboxInputReason) => { if (inputValue === undefined) setOwnText(t); onInputChange?.(t, reason); };
  /* editing: the text was typed since the last choice; only then does it narrow the list */
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  /* keys: the active option was last moved by the keyboard (not the pointer), so it carries the focus ring (#355): the
     focus stays on the trigger (aria-activedescendant), and a fill alone is not 3:1. Each opening starts without */
  const [keys, setKeys] = useState(false);
  useEffect(() => { if (!open) setKeys(false); }, [open]);
  /* a value set from outside shows its text (unless someone is typing); so does its name arriving later (options
     loaded after the value), and a choice the (controlled) parent did not take goes back to the value's text.
     lastV / lastT: the value and text last shown, which a choice or a clear sets itself (no second 'restore') */
  const lastV = useRef(v), lastT = useRef(textFor(v));
  /* set below, from the form side: a reset waits to be taken (shown again after hiding), and sets the text itself */
  const resetWaits = useRef<() => boolean>(() => false);
  const input = useRef<HTMLInputElement>(null), control = useRef<HTMLDivElement>(null);
  /* one value to many or back: what was typed was for the other, and the text is the value's, or no search */
  const mode = useRef(multi), typing = useRef(false);
  useIsoLayoutEffect(() => {
    if (mode.current === multi) return;
    mode.current = multi;
    const t = textFor(v);
    lastV.current = v; lastT.current = t;
    setEditing(false); setOpen(false);
    if (text !== t && !resetWaits.current()) setText(t, 'restore');
    /* the input is drawn anew in the other mode: the focus it had goes on in it */
    const el = input.current, at = el?.ownerDocument.activeElement;
    if (typing.current && el && (!at || at === el.ownerDocument.body)) el.focus({ preventScroll: true });
  }, [multi]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (multi || resetWaits.current()) return;
    const t = textFor(v);
    if (lastV.current === v && lastT.current === t) return;
    lastV.current = v; lastT.current = t;
    if (!editing && text !== t) setText(t, 'restore');
  });

  /* multiple: the text is only a search, so it always narrows */
  const q = editing || multi ? text.trim() : '';
  /* one value, its text emptied: nothing is asked for, so no option is active until a key moves to one, and Enter takes
     "nothing" (R-475). The pointer still lights the row under it, but only a click chooses that one */
  const emptied = !multi && editing && !text.trim();
  /* movedAt: the text at which a key moved to the active option (not the pointer, nor a key that leaves the list alone);
     another text, whoever changed it, or a list closed since, and the move counts no more, from that very render.
     takes: Enter takes the option, so it is also the one told to assistive technology */
  const [movedAt, setMovedAt] = useState<string | null>(null);
  if (movedAt !== null && (!open || movedAt !== text)) setMovedAt(null);
  const takes = active >= 0 && (!emptied || (open && movedAt === text));
  const matches = (o: SelectOption<T>) => !q || filter === 'none' || (filter ? filter(o, q) : contains(o, q));
  const shown = useMemo(() => options.map((x) => (isGroup(x) ? { label: x.label, dataAttributes: x.dataAttributes, options: x.options.filter(matches) } : x))
    .filter((x) => (isGroup(x) ? x.options.length > 0 : matches(x))), [options, q, filter]);
  const flat = useMemo(() => shown.flatMap((x) => (isGroup(x) ? x.options : [x])), [shown]);
  const enabled = useMemo(() => flat.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0), [flat]);
  const selectedIndex = multi ? -1 : flat.findIndex((o) => o.value === v);
  const isOn = (val: T) => (multi ? list.includes(val) : val === v);
  /* multiple: after a choice clears the text the list grows back; keep the chosen option active */
  const keep = useRef<T | null>(null);
  /* the one place that decides the active option when the list or the text changes: after a multiple choice, the
     chosen option; typed text, the first match; new options under the same text (async results with filter
     'none', of any length), the active option found again by its value, else (while open) the first enabled one, or
     none where the text was emptied — so Enter never takes whatever now sits at the old index */
  const prev = useRef({ flat, q, text, open, editing });
  useEffect(() => {
    const p = prev.current; prev.current = { flat, q, text, open, editing };
    const first = emptied ? -1 : enabled[0] ?? -1;
    /* the chosen option gone from the new list (results that depend on the text): the first enabled one, not
       the chosen option's old index */
    if (keep.current !== null) { const val = keep.current; keep.current = null; const i = flat.findIndex((o) => o.value === val); setActive(i >= 0 && !flat[i].disabled ? i : enabled[0] ?? -1); return; }
    if (p.q !== q || p.open !== open || p.editing !== editing) { if (open && editing) setActive(first); return; }
    /* emptied again, from spaces (the same query) */
    if (emptied && p.text !== text) { setActive(-1); return; }
    if (p.flat === flat) return;
    setActive((a) => {
      const val = a >= 0 ? p.flat[a]?.value : undefined, i = val === undefined ? -1 : flat.findIndex((o) => o.value === val);
      return i >= 0 && !flat[i].disabled ? i : open ? first : -1;
    });
  }, [flat, q, text, open, editing]);

  /* in a filter bar the field keeps one line, its chips no narrower than 48 px (controls.css): where they do not all
     fit, the count stands in for them, as past `maxChips` (#610 R-125). Settled before anything is painted. The chips
     come back when the room that holds the count is enough for them; a field as wide as what it holds is narrower with the
     count, so they are tried again too when the choice or the bar's width changes */
  const [barW, setBarW] = useState(0), [room, setRoom] = useState(0);
  const chosenKey = multi ? `${barW}|${list.join('\u0000')}` : '';
  const [tightFor, setTightFor] = useState<string | null>(null);
  const tight = multi && list.length > 1 && tightFor === chosenKey;
  const valuesOf = () => (multi && control.current?.closest('.sg-filterbar') ? control.current.querySelector<HTMLElement>('.sg-combobox__values') : null);
  useIsoLayoutEffect(() => {
    const values = valuesOf(), bar = values?.closest<HTMLElement>('.sg-filterbar');
    if (!values || !bar || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { setBarW(bar.clientWidth); setRoom(values.clientWidth); });
    ro.observe(bar); ro.observe(values);
    return () => ro.disconnect();
  }, [multi]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => {
    const w = valuesOf()?.clientWidth ?? 0, fits = list.length * (48 + 6) + 16 <= w;
    if (!w || list.length < 2 || list.length > maxChips) return;
    if (tight && fits) setTightFor(null); else if (!tight && !fits) setTightFor(chosenKey);
  }, [chosenKey, tight, maxChips, room]);   // eslint-disable-line react-hooks/exhaustive-deps
  const inputRef = useMemo(() => mergeRefs(ref, input), [ref]);
  const auto = useStableId('sg-combo');
  const fid = id ?? auto, listId = `${fid}-list`, optId = (i: number) => `${fid}-o${i}`;
  const lightRef = useGlassLight();

  const restore = () => { setText(multi ? '' : textFor(v), 'restore'); setEditing(false); setOpen(false); };
  /* set below, from the form side: a press on the form's reset button is not leaving (the reset puts the text back) */
  const pressingReset = useRef<() => boolean>(() => false);
  const { panel, mounted } = useAnchored(open, control.current, placement, (r) => { if (r === 'escape') restore(); else if (open && !pressingReset.current()) leave(); }, null, { matchWidth: true });

  const choose = (i: number) => {
    const o = flat[i];
    if (!o || o.disabled || fixed || barred()) return;
    if (multi) {
      const next = list.includes(o.value) ? list.filter((x) => x !== o.value) : [...list, o.value];
      propose(next);
      setRaw(next);
      if (text) { setText('', 'select'); keep.current = o.value; }
      setEditing(false); setActive(i);
      input.current?.focus({ preventScroll: true });
      return;
    }
    propose([o.value]);
    lastV.current = o.value; lastT.current = textOf(o);
    setV(o.value); setText(textOf(o), 'select'); setEditing(false); setOpen(false);
    input.current?.focus({ preventScroll: true });
  };
  const remove = (val: T) => { if (barred()) return; setRaw(list.filter((x) => x !== val)); input.current?.focus({ preventScroll: true }); };
  const clear = () => { if (barred()) return; lastV.current = null; lastT.current = ''; setRaw(multi ? [] : null); setText('', 'clear'); setEditing(false); setOpen(false); input.current?.focus({ preventScroll: true }); };
  /* disabled while open or being typed in: an unfinished text goes back to the value's, and nothing is cleared */
  const drop = () => { if (editing || text !== (multi ? '' : textFor(v))) restore(); else setOpen(false); };
  const barred = useShutWhenDisabled(input, open || editing, disabled, drop);
  /* leaving the field: an emptied field clears the value, any other unfinished text goes back to the value's */
  const leave = () => {
    if (fixed) { setEditing(false); setOpen(false); return; }
    if (barred()) { drop(); return; }
    if (multi) { if (text) setText('', 'restore'); setEditing(false); setOpen(false); return; }
    if (editing && !text.trim() && v != null) { lastV.current = null; lastT.current = ''; setV(null); setText('', 'clear'); setEditing(false); setOpen(false); return; }
    if (editing || text !== textFor(v)) restore(); else setOpen(false);
  };
  /* turned read-only while open or being typed in: the list closes in the same commit, and a text half typed goes back
     to the value's */
  if (fixed && open) setOpen(false);
  useEffect(() => { if (fixed && editing) restore(); }, [fixed]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* the button that has the focus (a screen reader can put it there): gone as the field turned read-only, the input takes
     the focus, or it would fall to the page. A button React removes tells it of no blur; one that left for another
     reason is forgotten in that commit */
  const held = useRef<Element | null>(null);
  useIsoLayoutEffect(() => {
    if (!held.current || held.current.isConnected) return;
    held.current = null;
    const c = control.current, a = c && (c.getRootNode() as Document | ShadowRoot).activeElement;
    if (fixed && c && (!a || a === c.ownerDocument.body)) input.current?.focus({ preventScroll: true });
  });
  const openAt = (i: number) => { if (fixed) return; setActive(i); setOpen(true); };
  const move = (from: number, dir: 1 | -1, steps = 1) => {
    if (!enabled.length) return -1;
    let pos = enabled.indexOf(from);
    if (pos < 0) return dir > 0 ? enabled[0] : enabled[enabled.length - 1];
    pos = Math.max(0, Math.min(enabled.length - 1, pos + dir * steps));
    return enabled[pos];
  };

  /* a row only the pointer lit in an emptied field is not where the keys are: they start from none */
  const from = (a: number) => (emptied && !takes ? -1 : a);
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const k = e.key;
    if (!disabled && k !== 'Tab' && k !== 'Escape') setKeys(true);   /* an IME's keys too: what they type moves the active option */
    if (disabled || e.nativeEvent.isComposing || e.keyCode === 229) return;   /* an IME is composing: its keys */
    if (fixed) return;   /* read-only: the keys change nothing (Tab and the browser's own keys go on) */
    if (k === 'ArrowDown' || k === 'ArrowUp') {
      e.preventDefault(); setMovedAt(text);
      if (!open) openAt(selectedIndex >= 0 ? selectedIndex : k === 'ArrowUp' ? enabled[enabled.length - 1] ?? -1 : enabled[0] ?? -1);
      else if (e.altKey && k === 'ArrowUp') { if (takes) choose(active); else if (emptied) leave(); else restore(); }
      else setActive((a) => move(from(a), k === 'ArrowDown' ? 1 : -1));
    } else if (open && (k === 'PageDown' || k === 'PageUp')) { e.preventDefault(); setMovedAt(text); setActive((a) => move(from(a), k === 'PageDown' ? 1 : -1, 10)); }
    else if (k === 'Enter' && open) { e.preventDefault(); if (takes) choose(active); else if (emptied) leave(); }
    else if (k === 'Escape' && !open && editing) { e.preventDefault(); restore(); }
    else if (k === 'Backspace' && multi && !text && list.length) { e.preventDefault(); remove(list[list.length - 1]); }
  };

  /* keep the active option in view (the list scrolls, never the panel: see Select) */
  useEffect(() => {
    if (!open || active < 0) return;
    const o = document.getElementById(optId(active)), list = o?.closest<HTMLElement>('[data-sg-content]');
    if (!o || !list) return;
    const m = parseFloat(getComputedStyle(o).scrollMarginTop) || 0;
    const top = o.offsetTop, bottom = top + o.offsetHeight;
    if (top - m < list.scrollTop) list.scrollTop = top - m;
    else if (bottom + m > list.scrollTop + list.clientHeight) list.scrollTop = bottom + m - list.clientHeight;
  }, [open, active, mounted]);

  const { missing, nodes: formNodes, pressingReset: pressing, resetWaiting } = useFormField({
    control: input, required: required && !fixed, form, disabled, filled: multi ? list.length > 0 : v != null,
    message: requiredMessage?.trim() || m.chooseRequired,
    /* the default value and its text (or the starting text), quietly: the reset event is the app's notice */
    onReset: () => {
      resetRaw();
      /* the value after the reset: the app's (controlled), else the default */
      const given = (value !== undefined ? value : defaultValue ?? null) as T | null | T[], d = (Array.isArray(given) ? given[0] : given) ?? null;
      /* the starting text goes with the default value; a controlled one shows its own */
      if (inputValue === undefined) setOwnText(multi ? defaultInputValue ?? '' : value !== undefined ? textFor(d) : defaultInputValue ?? textFor(d));
      /* what the value's text is, so the starting text stays and no 'restore' follows */
      if (!multi) { lastV.current = d; lastT.current = textFor(d); }
      setEditing(false); setOpen(false);
    },
  });
  pressingReset.current = pressing;
  resetWaits.current = resetWaiting;
  /* the app's error first; else a required field left empty by a submit says so */
  const error = errorProp || missing;
  const invalid = Boolean(error);
  const help = typeof error === 'string' || (error && typeof error !== 'boolean') ? error : helperText;
  const labelId = label ? `${fid}-label` : undefined;
  /* the app's own name (not blank) wins over the visible label, as on a native input (#120) */
  const own = ariaLabel?.trim() ? ariaLabel : undefined;
  const helpLang = !errorProp && missing && !requiredMessage?.trim() ? lang(undefined, m, 'chooseRequired') : undefined;
  const statusLang = loading ? lang(labels?.loading, m.combobox, 'loading') : lang(labels?.empty, m.combobox, 'empty');
  const status = loading ? labels?.loading ?? m.combobox.loading : !flat.length ? labels?.empty ?? m.combobox.empty : null;
  let n = -1;
  const renderOption = (o: SelectOption<T>) => {
    const i = ++n;
    return (
      <div {...dataAttrs(o.dataAttributes)} key={o.value} id={optId(i)} role="option" aria-selected={isOn(o.value)} aria-disabled={o.disabled || undefined}
        data-active={i === active ? (keys && takes ? 'keys' : '') : undefined} className="sg-option"
        onPointerMove={() => { if (!o.disabled && (active !== i || keys)) { setActive(i); setKeys(false); setMovedAt(null); } }}
        onMouseDown={(e) => e.preventDefault() /* focus stays in the input */}
        onClick={() => { setKeys(false); choose(i); }}>
        {o.icon}
        <span className="sg-option__text">
          <span className="sg-option__label">{typeof o.label === 'string' ? <Marked text={o.label} q={q} /> : o.label}</span>
          {o.description && <span className="sg-option__desc">{o.description}</span>}
        </span>
        <CheckIcon className="sg-option__check" />
      </div>
    );
  };

  return (
    <>
      <div className={cx('sg-field sg-combobox', multi && 'sg-combobox--multi', className)} style={style} data-invalid={invalid || undefined} data-disabled={disabled || undefined} data-readonly={(fixed && !disabled) || undefined}>
        {label && <label id={labelId} className="sg-field__label" htmlFor={fid}>{label}</label>}
        <div ref={control} className="sg-field__control" onFocus={(e) => { typing.current = e.target.getAttribute('role') === 'combobox'; held.current = typing.current ? null : e.target; }} onBlur={() => { typing.current = false; held.current = null; }}>
          {/* multiple: the chips and the text wrap together; clear and toggle stay on the first line's end */}
          <Values multi={multi}>
          {multi && !tight && list.length <= maxChips && list.map((val) => {
            const t = textFor(val);
            return (
              <span key={val} className="sg-combobox__chip">
                <span className="sg-combobox__chip-text">{t}</span>
                {!disabled && !fixed && (
                  <button type="button" tabIndex={-1} className="sg-combobox__chip-remove" lang={lang(labels?.remove, m, 'remove')} aria-label={labels?.remove?.(t) ?? m.remove(t)}
                    onMouseDown={(e) => e.preventDefault()} onClick={() => remove(val)}><CloseIcon /></button>
                )}
              </span>
            );
          })}
          {multi && (tight || list.length > maxChips) && <span className="sg-combobox__count" lang={lang(labels?.count, m.combobox, 'count')} aria-hidden="true">{labels?.count?.(list.length) ?? m.combobox.count(list.length)}</span>}
          <input ref={inputRef} {...rest} id={fid} className="sg-field__input" type="text" role="combobox" autoComplete="off" spellCheck={false}
            aria-autocomplete="list" aria-expanded={open} aria-controls={open ? listId : undefined}
            aria-activedescendant={open && takes && active < flat.length ? optId(active) : undefined}
            aria-label={own} aria-invalid={invalid || undefined} aria-required={(required && !fixed) || undefined} form={form} aria-describedby={cx(!!help && `${fid}-help`, multi && list.length > 0 && `${fid}-chosen`, appDescribedBy) || undefined}
            disabled={disabled} placeholder={multi && list.length ? undefined : placeholder} value={text}
            readOnly={readOnly}
            onChange={(e) => { if (fixed) return; setText(e.currentTarget.value, 'input'); setEditing(true); setOpen(true); }}
            onClick={chain(onClick, () => { if (!open) { setKeys(false); openAt(selectedIndex >= 0 ? selectedIndex : enabled[0] ?? -1); } })}
            onKeyDown={chain(onKeyDown, onKey)}
            onBlur={(e) => { if (!pressingReset.current()) leave(); onBlur?.(e); }} />
          </Values>
          {clearable && !disabled && !fixed && (v != null || list.length > 0 || text) && (
            <button type="button" className="sg-field__clear" tabIndex={-1} lang={lang(labels?.clear, m, 'clear')} aria-label={labels?.clear ?? m.clear} onMouseDown={(e) => e.preventDefault()} onClick={clear}><ClearIcon /></button>
          )}
          {(disabled || !fixed) && <button type="button" className="sg-combobox__toggle" tabIndex={-1} disabled={disabled} lang={lang(labels?.toggle, m.combobox, 'toggle')} aria-label={labels?.toggle ?? m.combobox.toggle} aria-expanded={open} aria-controls={open ? listId : undefined}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { if (open) restore(); else { setKeys(false); openAt(selectedIndex >= 0 ? selectedIndex : enabled[0] ?? -1); input.current?.focus({ preventScroll: true }); } }}>
            <ChevronDownIcon />
          </button>}
        </div>
        {help && <span id={`${fid}-help`} className="sg-field__help" lang={helpLang}>{help}</span>}
        {multi && list.length > 0 && <span id={`${fid}-chosen`} hidden>{labels?.chosen?.(list.map(textFor)) ?? list.map(textFor).join(', ')}</span>}
      </div>
      {name && (multi ? list.map((x) => <input key={x} type="hidden" name={name} form={form} value={x} disabled={disabled} />) : <input type="hidden" name={name} form={form} value={v ?? ''} disabled={disabled} />)}
      {formNodes}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          {/* a press anywhere on the panel (a group heading, the gap between rows, the status line) leaves the focus in the
              input, so the list stays open and the typed text stays */}
          <div ref={mergeRefs(panel, lightRef)} className={cx('sg-listbox sg-combobox__panel', glassClass('strong'))} onMouseDown={(e) => e.preventDefault()}>
            <div data-sg-content>
              <div id={listId} role="listbox" aria-multiselectable={multi || undefined} {...(own ? { 'aria-label': own } : popupLabel(label, labelId))}>
                {shown.map((x, gi) => (isGroup(x) ? (
                  <div {...dataAttrs(x.dataAttributes)} key={`g${gi}`} role="group" aria-labelledby={`${fid}-g${gi}`}>
                    <div id={`${fid}-g${gi}`} className="sg-listbox__group" role="presentation">{x.label}</div>
                    {x.options.map(renderOption)}
                  </div>
                ) : renderOption(x)))}
              </div>
              <div role="status" className="sg-combobox__status" data-hidden={status ? undefined : ''}>{status && statusLang ? <span lang={statusLang}>{status}</span> : status}</div>
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}) as {
  /* several values, on their own first: read against the one-value form too, a `value` list would be taken for a T, and
     T be the chosen values rather than every option's */
  <T extends string = string>(p: Extract<ComboboxProps<T>, { multiple: true }> & { ref?: React.Ref<HTMLInputElement> }): React.ReactElement | null;
  <T extends string = string>(p: ComboboxProps<T> & { ref?: React.Ref<HTMLInputElement> }): React.ReactElement | null;
};
