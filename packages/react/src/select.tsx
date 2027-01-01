/* Select (0.2): a "select-only combobox" (WAI-ARIA APG). Focus stays on the button; the listbox is driven with
   aria-activedescendant. Opens with ↓ ↑ Enter Space or by typing; ↑↓ Home End PageUp PageDown move; Enter, Space,
   Tab or Alt+↑ choose; Esc or a click outside closes without change. The panel blooms from the button. */
import { forwardRef, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { Placement } from '@satin-glass/core';
import { chain, cx, dataAttrs, type DataAttributes, mergeRefs, popupLabel, startsWithTyped, useIsoLayoutEffect, useResettable, useStableId } from './utils';
import { useShutWhenDisabled } from './fieldset';
import { devWarn, useDevWarning } from './dev-warning';
import { useFormField } from './form-field';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useAnchored } from './overlay-hooks';
import { CheckIcon, ChevronDownIcon } from './icons';
import { useMessages, useWordLang } from './messages';

/** one choice of a Select or Combobox (in its `options`) */
export type SelectOption<T extends string = string> = {
  /** `data-*` attributes for the option's row in the open list (role option), such as a test's hook; not for the
      field when it is the chosen one */
  dataAttributes?: DataAttributes;
  /** the value this option stands for: what `value` and `onChange` carry when it is chosen. A string, as form data is;
      give a number (a database ID) as `String(id)` */
  value: T;
  /** the option's text, also shown in the field once chosen */
  label: ReactNode;
  /** a second, smaller line under the label, in the list only */
  description?: ReactNode;
  /** an icon before the label, in the list and in the field once chosen */
  icon?: ReactNode;
  /** shown, but cannot be chosen; the arrow keys pass it by */
  disabled?: boolean;
  /** text used for type-to-select when the label is not a string */
  textValue?: string;
};
/** a named group of choices in a Select or Combobox (in its `options`) */
export type SelectGroup<T extends string = string> = {
  /** `data-*` attributes for the group in the open list (role group), such as a test's hook; its options do not get
      them */
  dataAttributes?: DataAttributes;
  /** the group's heading in the list, which names the group */
  label: ReactNode;
  /** the choices in the group, in order */
  options: readonly SelectOption<T>[];
};

export type SelectProps<T extends string = string> = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'onChange' | 'value' | 'defaultValue' | 'name' | 'type' | 'role' | 'form' | 'aria-labelledby' | 'aria-haspopup' | 'aria-expanded' | 'aria-controls' | 'aria-activedescendant' | 'aria-invalid' | 'aria-required'> & {
  /** the choices, in order, and named groups of them ({ label, options }) */
  options: readonly (SelectOption<T> | SelectGroup<T>)[];
  /** the current value (controlled); use with `onChange`. A value not in `options` shows the placeholder and submits
      empty; it is kept, and shown once `options` has it */
  value?: T | null;
  defaultValue?: T | null; onChange?: (value: T) => void;
  /** shown while nothing is chosen (default "Choose…") */
  placeholder?: ReactNode;
  /** the visible label (above the field; inside the pill for 'filter'); it names the select */
  label?: ReactNode;
  /** a hint under the field, read with it as its description; an `error` message takes its place. Not shown by 'filter' */
  helperText?: ReactNode;
  /** marks the select invalid (aria-invalid); a message (anything but `true`) is shown under it in place of
      `helperText`, except by 'filter', which has no room for one */
  error?: ReactNode | boolean;
  disabled?: boolean;
  /** submits with forms */
  name?: string;
  /** the form will not submit while nothing is chosen: the select then shows `requiredMessage` as its error, until a
      value is chosen or the form is reset ('filter', and 'inline' with no label or help, have no room for the
      message: it is only read by screen readers) */
  required?: boolean;
  /** what a required select left empty says when its form is submitted (default "Choose an option"; "항목을
      선택하세요" in Korean, from the ThemeProvider's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a select outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  /** 'field' (default); 'inline' — accent text without field chrome, for a list row's trailing slot;
      'filter' — a compact pill that reads "label value ▾" (toolbars and filter bars); it stays within its container,
      and a value too long for the room the label and the chevron leave ends in an ellipsis (screen readers still read
      all of it) */
  variant?: 'field' | 'inline' | 'filter';
  placement?: Placement;
  id?: string; className?: string; style?: CSSProperties;
  /** the select's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start. It also names the open list. Without either, the select is named "Choose…"
      ("선택…" in Korean). The chosen option is the select's value, not part of its name */
  'aria-label'?: string;
};

const ChevronsIcon = (p: { className?: string }) => (
  <svg className={p.className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 9.5l4-4 4 4M8 14.5l4 4 4-4" /></svg>
);
const isGroup = <T extends string>(x: SelectOption<T> | SelectGroup<T>): x is SelectGroup<T> => 'options' in x;
const textOf = <T extends string>(o: SelectOption<T>) => (o.textValue ?? (typeof o.label === 'string' ? o.label : String(o.value))).toLocaleLowerCase();

export const Select = /* @__PURE__ */ forwardRef(function Select<T extends string = string>(
  { options, value, defaultValue = null, onChange, placeholder: placeholderProp, label, helperText, error: errorProp, disabled, name, required, requiredMessage, form, variant = 'field', placement = 'bottom-start', id, className, style, 'aria-label': ariaLabel, 'aria-describedby': appDescribedBy, onClick, onKeyDown, ...rest }: SelectProps<T>,
  ref: React.Ref<HTMLButtonElement>,
) {
  const [v, setV, resetV] = useResettable<T | null>(value, defaultValue, onChange as (v: T | null) => void);
  const words = useMessages(), lang = useWordLang(), placeholder = placeholderProp ?? words.selectPlaceholder;
  const flat = useMemo(() => options.flatMap((x) => (isGroup(x) ? x.options : [x])), [options]);
  /* two options with one value cannot be told apart */
  useDevWarning('Select', 'repeated value', ({ repeated }) => {
    const twice = repeated(flat.map((o) => o.value));
    return twice !== undefined && `two options have the value "${twice}"; give each its own (in all groups together), or both are marked as chosen and the first is shown`;
  }, [flat]);
  const enabled = useMemo(() => flat.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0), [flat]);
  const selectedIndex = flat.findIndex((o) => o.value === v);
  const selected = selectedIndex >= 0 ? flat[selectedIndex] : null;
  const [open, setOpen] = useState(false);
  /* the active option: its place, in the list it was given for. In a list that has changed since (results that load,
     options another control narrows, an array written inline) it is the option of the same value, worked out as the
     new list renders, so the keys, the highlight and aria-activedescendant agree from that first commit. Gone, or
     disabled since the list before, it is the first that can be chosen (none while closed); one that was disabled
     already (a chosen option the list opened on) keeps its place. What a change of list settled is kept with that
     list, so the next change is read against it and not against the list of the last key or pointer */
  const [at, setAt] = useState({ i: -1, of: flat });
  const settle = (prev: typeof at) => {
    if (prev.of === flat) return prev.i;
    const old = prev.of[prev.i], i = old ? flat.findIndex((o) => o.value === old.value) : -1;
    return i >= 0 && (!flat[i].disabled || old?.disabled) ? i : open ? enabled[0] ?? -1 : -1;
  };
  const active = settle(at);
  /* only when the list changed something for the active option (a list written inline is new at each render, and
     equal each time), and only on to an option: with none to settle on (results that are loading), the one it had
     is kept for the list that comes next. Kept once the list is committed, as an update like any other: set while
     rendering, it was worked out afresh by every render that still had an earlier update to wait for (a pointer's
     move, behind a commit the app forced), and none of those renders could then be skipped. A move already made in
     this list (a key sent as the list was laid out) is the newer word and stays */
  const moved = at.of !== flat && active >= 0 && (() => {
    const old = at.of[at.i], now = flat[active];
    return active !== at.i || now.value !== old?.value || !now.disabled !== !old?.disabled;
  })();
  useIsoLayoutEffect(() => {
    if (!moved) return;
    /* one object, whenever React works the update out again (it does while an earlier update waits): a new one each
       time would be a new state at every render */
    const to = { i: active, of: flat };
    setAt((prev) => (prev.of === flat ? prev : to));
  });
  /* a move from where the active option is by then: two keys in one batch are two moves */
  const setActive = (next: number | ((a: number) => number)) => setAt((prev) => ({ i: typeof next === 'function' ? next(settle(prev)) : next, of: flat }));
  /* keys: the active option was last moved by the keyboard (not the pointer), so it carries the focus ring (#355): the
     focus stays on the trigger (aria-activedescendant), and a fill alone is not 3:1. Each opening starts without */
  const [keys, setKeys] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const triggerRef = useMemo(() => mergeRefs(ref, trigger), [ref]);
  const auto = useStableId('sg-select');
  const fid = id ?? auto, listId = `${fid}-list`, optId = (i: number) => `${fid}-o${i}`;
  const lightRef = useGlassLight();
  /* hit: whether the search so far found an option */
  const typed = useRef({ buf: '', t: 0, hit: false });

  /* set below, from the form side: a press on the form's reset button is not leaving (the reset closes the panel) */
  const pressingReset = useRef<() => boolean>(() => false);
  const { panel, mounted } = useAnchored(open, trigger.current, placement, () => { if (!pressingReset.current()) setOpen(false); }, null, { matchWidth: variant === 'field' });

  const barred = useShutWhenDisabled(trigger, open, disabled, () => setOpen(false));

  const openAt = (i: number) => { setActive(i); setOpen(true); };
  /* a search lasts one opening: closing ends it, and opening by key or click starts none (only typing does) */
  const fresh = () => { typed.current.buf = ''; };
  useEffect(() => { if (!open) { fresh(); setKeys(false); } }, [open]);
  const choose = (i: number) => {
    const o = flat[i];
    if (!o || o.disabled || barred()) return;
    devWarn(typed, 'Select', 'no onChange', () => value !== undefined && !onChange && o.value !== v && 'an option was chosen, but nothing changes: with `value`, give it an `onChange` that sets the value, or use `defaultValue`');
    setV(o.value); setOpen(false);
    /* Safari does not focus a button on click: make sure the select has focus after a choice, so the keyboard
       can carry on from it */
    trigger.current?.focus({ preventScroll: true });
  };
  const move = (from: number, dir: 1 | -1, steps = 1) => {
    if (!enabled.length) return -1;
    let pos = enabled.indexOf(from);
    if (pos < 0) return dir > 0 ? enabled[0] : enabled[enabled.length - 1];
    pos = Math.max(0, Math.min(enabled.length - 1, pos + dir * steps));
    return enabled[pos];
  };
  const typeahead = (ch: string, from: number) => {
    const now = performance.now();
    typed.current.buf = now - typed.current.t > 600 ? ch : typed.current.buf + ch;
    typed.current.t = now;
    const q = typed.current.buf.toLocaleLowerCase();
    /* a repeated single letter cycles through the matches */
    const single = q.length > 1 && q.split('').every((c) => c === q[0]) ? q[0] : q;
    /* a longer search may still match the active option ("new" → "new y" stays on New York); one letter moves on */
    const at = single.length > 1 ? from - 1 : from;
    const order = [...enabled.filter((i) => i > at), ...enabled.filter((i) => i <= at)];
    const i = order.find((i) => startsWithTyped(textOf(flat[i]), single)) ?? -1;
    typed.current.hit = i >= 0;
    return i;
  };

  const onKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    const k = e.key;
    if (k !== 'Tab' && k !== 'Escape') setKeys(true);
    if (!open) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') {
        e.preventDefault(); fresh();
        openAt(selectedIndex >= 0 ? selectedIndex : k === 'ArrowUp' ? enabled[enabled.length - 1] : enabled[0]);
      } else if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        /* closed, a search that found nothing is not kept: "z" then "n" looks for "n" */
        if (!typed.current.hit) fresh();
        const i = typeahead(k, selectedIndex);
        if (i >= 0) openAt(i);
      }
      return;
    }
    if (k === 'ArrowDown') { e.preventDefault(); setActive((a) => move(a, 1)); }
    else if (k === 'ArrowUp' && e.altKey) { e.preventDefault(); choose(active); }
    else if (k === 'ArrowUp') { e.preventDefault(); setActive((a) => move(a, -1)); }
    else if (k === 'Home') { e.preventDefault(); setActive(enabled[0]); }
    else if (k === 'End') { e.preventDefault(); setActive(enabled[enabled.length - 1]); }
    else if (k === 'PageDown') { e.preventDefault(); setActive((a) => move(a, 1, 10)); }
    else if (k === 'PageUp') { e.preventDefault(); setActive((a) => move(a, -1, 10)); }
    /* while a type-ahead search is going on, Space is part of it (WAI-ARIA APG: "new y") */
    else if (k === ' ' && typed.current.buf && performance.now() - typed.current.t <= 600) { e.preventDefault(); const i = typeahead(k, active); if (i >= 0) setActive(i); }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(active); }
    /* focus leaves either way: the list closes even when there is nothing to take (no options, a disabled one) */
    else if (k === 'Tab') { choose(active); setOpen(false); }
    else if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey) { const i = typeahead(k, active); if (i >= 0) setActive(i); }
  };

  /* keep the active option in view */
  useEffect(() => {
    if (!open || active < 0) return;
    /* scroll the list only, never its ancestors: scrollIntoView would also scroll the panel (glass clips with
       overflow: hidden, which makes it a scroll container) while the bloom's 4 px content offset overhangs it — the
       rim and the items then stepped back down as the offset settled. Layout offsets, not rects: the panel is still
       scaled while it blooms. */
    const o = document.getElementById(optId(active)), list = o?.closest<HTMLElement>('[data-sg-content]');
    if (!o || !list) return;
    const m = parseFloat(getComputedStyle(o).scrollMarginTop) || 0;
    const top = o.offsetTop, bottom = top + o.offsetHeight;
    if (top - m < list.scrollTop) list.scrollTop = top - m;
    else if (bottom + m > list.scrollTop + list.clientHeight) list.scrollTop = bottom + m - list.clientHeight;
  }, [open, active, mounted]);

  const { missing, nodes: formNodes, pressingReset: pressing } = useFormField({
    /* what the field shows: a value no option has shows the placeholder, so it is not chosen */
    control: trigger, required, form, disabled, filled: selected != null, message: requiredMessage?.trim() || words.chooseRequired,
    onReset: () => { resetV(); setOpen(false); },
  });
  pressingReset.current = pressing;
  /* the app's error first; else a required select left empty by a submit says so */
  const error = errorProp || missing;
  const invalid = Boolean(error);
  const help = typeof error === 'string' || (error && typeof error !== 'boolean') ? error : helperText;
  const helpLang = !errorProp && missing && !requiredMessage?.trim() ? lang(undefined, words, 'chooseRequired') : undefined;   /* the app's words are in the page's language */
  /* the filter pill, and an inline select with no label or help of its own, have no room under them: they are drawn
     bare and show neither, but the message for a missing value is still read (hidden text) */
  const bare = variant === 'filter' || (variant === 'inline' && !label && !(typeof errorProp === 'string' || (errorProp && typeof errorProp !== 'boolean') ? errorProp : helperText));
  const helpId = help && (!bare || variant !== 'filter' || (missing && !errorProp)) ? `${fid}-help` : undefined;
  const labelId = label ? `${fid}-label` : undefined;
  /* the name: the app's own (not blank), else the visible label, else the built-in word. The chosen option is the
     button's content, and so the combobox's value: the name no longer takes it in (#120) */
  const own = ariaLabel?.trim() ? ariaLabel : undefined;
  const naming = { 'aria-labelledby': own ? undefined : labelId, 'aria-label': own ?? (labelId ? undefined : words.selectPlaceholder) };
  const listNaming = !own && labelId ? popupLabel(label, labelId, words.selectPlaceholder) : naming;
  let n = -1;
  const renderOption = (o: SelectOption<T>) => {
    const i = ++n;
    return (
      <div {...dataAttrs(o.dataAttributes)} key={o.value} id={optId(i)} role="option" aria-selected={o.value === v} aria-disabled={o.disabled || undefined}
        data-active={i === active ? (keys ? 'keys' : '') : undefined} className="sg-option"
        onPointerMove={() => { if (!o.disabled && (active !== i || keys)) { setActive(i); setKeys(false); } }}
        onMouseDown={(e) => e.preventDefault() /* focus stays on the button */}
        onClick={() => { setKeys(false); choose(i); }}>
        {o.icon}
        <span className="sg-option__text"><span className="sg-option__label">{o.label}</span>{o.description && <span className="sg-option__desc">{o.description}</span>}</span>
        <CheckIcon className="sg-option__check" />
      </div>
    );
  };

  const button = (
    <button
      ref={triggerRef}
      {...rest}
      id={fid}
      type="button"
      form={form}
      role="combobox"
      aria-haspopup="listbox"
      aria-expanded={open}
      aria-controls={open ? listId : undefined}
      aria-activedescendant={open && active >= 0 ? optId(active) : undefined}
      {...naming}
      aria-invalid={invalid || undefined}
      aria-required={required || undefined}
      aria-describedby={cx(helpId, appDescribedBy) || undefined}
      disabled={disabled}
      className={cx('sg-select', variant === 'inline' && 'sg-select--inline', variant === 'filter' && 'sg-select--filter', variant !== 'inline' || bare ? className : undefined)}
      /* inline, the field around the button takes them; a bare inline select has none, so its button does */
      style={variant !== 'inline' || bare ? style : undefined}
      onClick={chain(onClick, () => (open ? setOpen(false) : (fresh(), setKeys(false), openAt(selectedIndex >= 0 ? selectedIndex : enabled[0]))))}   /* opened by the pointer (Enter and Space open it from onKey): no ring, whatever key came before */
      onKeyDown={chain(onKeyDown, onKey)}
    >
      {/* the pill's label names it by reference; hidden from the content, it stays out of the value */}
      {variant === 'filter' && label && <span id={labelId} className="sg-select__prefix" aria-hidden="true">{label}</span>}
      <span className="sg-select__value">
        {selected?.icon}
        {selected ? <span>{selected.label}</span> : <span className="sg-select__placeholder" lang={lang(placeholderProp, words, 'selectPlaceholder')}>{placeholder}</span>}
      </span>
      {variant === 'filter' ? <ChevronDownIcon className="sg-select__chevrons" /> : <ChevronsIcon className="sg-select__chevrons" />}
    </button>
  );

  return (
    <>
      {bare ? <>{button}{helpId && <span id={helpId} className="sg-visually-hidden" lang={helpLang}>{help}</span>}</> : (
        <div className={cx('sg-field', variant === 'inline' ? className : undefined)} style={variant === 'inline' ? style : undefined} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
          {label && <span id={labelId} className="sg-field__label">{label}</span>}
          {button}
          {helpId && <span id={helpId} className="sg-field__help" lang={helpLang}>{help}</span>}
        </div>
      )}
      {/* what the field shows is what it submits: a value no option has (the list changed) is kept for when its option
          is back, and submits empty until then. A disabled select submits nothing, as a disabled native control */}
      {name && <input type="hidden" name={name} form={form} value={selected?.value ?? ''} disabled={disabled} />}
      {formNodes}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={mergeRefs(panel, lightRef)} className={cx('sg-listbox', glassClass('strong'))}>
            {/* the box that scrolls is the listbox itself: the one the button controls, whose options its keys bring into view */}
            <div data-sg-content id={listId} role="listbox" {...listNaming} tabIndex={-1}>
              {options.map((x, gi) => (isGroup(x) ? (
                <div {...dataAttrs(x.dataAttributes)} key={`g${gi}`} role="group" aria-labelledby={`${fid}-g${gi}`}>
                  <div id={`${fid}-g${gi}`} className="sg-listbox__group" role="presentation">{x.label}</div>
                  {x.options.map(renderOption)}
                </div>
              ) : renderOption(x)))}
            </div>
          </div>
        </Portal>
      )}
    </>
  );
}) as <T extends string = string>(p: SelectProps<T> & { ref?: React.Ref<HTMLButtonElement> }) => React.ReactElement | null;
