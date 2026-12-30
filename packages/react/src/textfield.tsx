import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties, type InputHTMLAttributes, type ReactNode, type RefObject, type TextareaHTMLAttributes } from 'react';
import { shadowRootsOf } from '@satin-glass/core';
import { cx, useMergedRefs, useIsoLayoutEffect, useStableId } from './utils';
import { glassClass } from './glass-class';
import { useMessages, useWordLang } from './messages';
import { ClearIcon, SearchIcon } from './icons';
import { Button } from './button';

type FieldBase = {
  /** the visible label above the field, tied to it with htmlFor */
  label?: ReactNode;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start */
  'aria-label'?: string | undefined;
  /** a hint under the field, read with it as its description; an `error` message takes its place */
  helperText?: ReactNode;
  /** marks the field invalid (aria-invalid); text is shown under the field in place of `helperText`. An empty string
      counts as no error and keeps `helperText` */
  error?: ReactNode | boolean;
  /** inside the field, before the text: an icon, a currency sign */
  startAdornment?: ReactNode;
  /** inside the field, after the text: a unit, a button */
  endAdornment?: ReactNode;
  /** a clear button while the field has text. Pressing it is an edit like any other: `onChange` is called with the field
      empty, so clear a controlled field there */
  clearable?: boolean;
  /** called when the clear button is pressed, after focus has returned to the field and `onChange` has been called: for
      what belongs to the button alone, not for updating the text */
  onClear?: () => void;
  /** class names for the outer wrapper (label, control and help text); `className` goes on the control */
  fieldClassName?: string;
};
/** `size` here is the native input attribute (the width in characters), not the design scale */
export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'aria-label'> & FieldBase & {
  /** `true` renders a `<textarea>` (taking textarea attributes) instead of an `<input>`; a SearchField is always an input */
  multiline?: false;
  /* never, not just left out: the union would otherwise take them on a single-line field (described as on the
     multi-line field, so the API table shows one description) */
  /** the fewest lines the field shows, empty or not; it grows a line at a time as the text wraps (default: `rows`,
      else 3) */
  minRows?: never;
  /** the most lines it grows to; past them the text scrolls inside the field. Equal to `minRows`, the field keeps one
      height (default: no limit) */
  maxRows?: never;
};
export type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'aria-label'> & FieldBase & {
  /** `true` renders a `<textarea>` (taking textarea attributes) instead of an `<input>`; a SearchField is always an input */
  multiline: true;
  /** the fewest lines the field shows, empty or not; it grows a line at a time as the text wraps (default: `rows`,
      else 3) */
  minRows?: number;
  /** the most lines it grows to; past them the text scrolls inside the field. Equal to `minRows`, the field keeps one
      height (default: no limit) */
  maxRows?: number;
};

/* a row count: a finite number of at least one, floored; anything else counts as left out */
const rowCount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : undefined);
/* a value the field shows as text: 0 does, an empty string or array does not */
const shows = (v: unknown) => v != null && String(v) !== '';
const sizesItself = () => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');

/* Where the browser has no `field-sizing`, size the textarea from a hidden twin: measuring the field itself would
   collapse it for a moment, and a page scrolled to it would jump. The twin is made after mount, so the server and the
   first client render are the same markup. It has the field's class, style, wrapping and border-box width, so its text
   wraps where the field's does. Sizing before paint reads layout in a layout effect, which design language §3.7 keeps
   out of mounts: an exception for these older browsers only (newer ones size the field in CSS and run none of this).
   Returns the function that measures: TextField calls it after input and after writes that fire no input event. */
const TWIN = ';position:absolute;top:0;left:0;box-sizing:border-box;height:0;min-height:0;max-height:none;overflow:hidden;visibility:hidden;pointer-events:none;';
const px = (v: string) => parseFloat(v) || 0;
function useGrowFallback(el: RefObject<HTMLTextAreaElement | null>, on: boolean) {
  const twin = useRef<HTMLTextAreaElement | null>(null);
  const measure = useCallback(() => {
    const t = el.current, w = twin.current;
    if (!t || !w || !t.isConnected) return;
    /* the border box, read before the copied style below briefly makes the twin a flex item again (which would narrow
       the field); fractional, unless a transform (a sheet scaling in) makes the drawn width differ from the laid-out one */
    const drawn = t.getBoundingClientRect().width, width = Math.abs(drawn - t.offsetWidth) < 1 ? drawn : t.offsetWidth;
    w.className = t.className; w.style.cssText = t.style.cssText + TWIN + `width:${width}px`;
    for (const a of ['wrap', 'dir', 'lang']) { const v = t.getAttribute(a); if (v === null) w.removeAttribute(a); else w.setAttribute(a, v); }
    w.value = t.value; w.placeholder = t.placeholder;
    const cs = getComputedStyle(w);
    /* nothing laid out (a hidden field, a document without layout): leave the CSS minimum */
    if (w.scrollHeight <= 0) return;
    /* held at the cap (max-height): no write once there, which would lay the field out again while the browser is
       bringing the caret into view (Firefox then left the last line below the fold) */
    const cap = getComputedStyle(t).maxHeight;   /* a length the CSS resolved to pixels (the rows); a caller's 50% stays the CSS's */
    const next = `${Math.min(w.scrollHeight - px(cs.paddingTop) - px(cs.paddingBottom), cap.endsWith('px') ? parseFloat(cap) : Infinity)}px`;
    if (t.style.height !== next) t.style.height = next;
  }, [el]);
  useIsoLayoutEffect(() => {
    const t = el.current;
    if (!on || !t || sizesItself()) return;
    const w = document.createElement('textarea');
    w.setAttribute('aria-hidden', 'true'); w.tabIndex = -1; w.readOnly = true; w.inert = true; w.style.cssText = TWIN;
    t.parentElement?.appendChild(w);
    twin.current = w;
    /* a new width rewraps the text: measured in the next frame, as writing a height inside the observer's own
       delivery would loop it */
    let width = -1, frame = 0;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(([e]) => {
      if (e.contentRect.width === width) return;
      width = e.contentRect.width; cancelAnimationFrame(frame); frame = requestAnimationFrame(measure);
    }) : undefined;
    ro?.observe(t);
    document.fonts?.addEventListener('loadingdone', measure);
    return () => {
      ro?.disconnect(); cancelAnimationFrame(frame);
      document.fonts?.removeEventListener('loadingdone', measure); w.remove(); twin.current = null; t.style.height = '';
    };
  }, [el, on, measure]);
  /* after every render, the first included: a controlled value, a placeholder or the rows changed */
  useIsoLayoutEffect(() => { measure(); });
  return measure;
}

export const TextField = /* @__PURE__ */ forwardRef<HTMLInputElement | HTMLTextAreaElement, TextFieldProps | TextAreaFieldProps>(function TextField(props, ref) {
  const { label, helperText, error, startAdornment, endAdornment, clearable, onClear, fieldClassName, className, id, multiline, disabled, minRows, maxRows, rows, style, 'aria-describedby': describedBy, ...rest } = props as Omit<TextFieldProps, 'multiline'> & Pick<TextAreaFieldProps, 'minRows' | 'maxRows' | 'rows'> & { multiline?: boolean };
  const auto = useStableId('sg-field');
  const m = useMessages(), wordLang = useWordLang();
  const fid = id ?? auto;
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const remeasure = useGrowFallback(inputRef as RefObject<HTMLTextAreaElement | null>, Boolean(multiline));
  /* the rows: `minRows`, else `rows`, else 3; a smaller `maxRows` is raised to it */
  const min = rowCount(minRows) ?? rowCount(rows) ?? 3, cap = rowCount(maxRows), max = cap === undefined ? undefined : Math.max(min, cap);
  /* whether the field shows text (the clear button shows): an uncontrolled field's from its own events; a controlled
     one's read from `value` as it renders, and kept in the state during that render (no commit between), so that a
     field whose owner lets `value` go starts from the text it shows. Copying `value` into the state in an effect
     instead queued one more render after each keystroke's: typed faster than React reached it, these chained into
     "Maximum update depth exceeded" (#562) */
  const [own, setFilled] = useState(shows(rest.value ?? rest.defaultValue));
  const filled = rest.value !== undefined ? shows(rest.value) : own;
  if (filled !== own) setFilled(filled);
  const invalid = Boolean(error);
  /* '' (a form library's "no error") is no message: the helper text stays */
  const help = error && typeof error !== 'boolean' ? error : helperText;
  const helpId = help ? `${fid}-help` : undefined;
  /* the app's description first, then the helper text or error: added to, not replaced */
  const described = cx(describedBy, helpId) || undefined;
  const common = {
    id: fid, className: 'sg-field__input', disabled, 'aria-invalid': invalid || undefined,
  };
  const userOnInput = (rest as { onInput?: (e: never) => void }).onInput;
  const onInput = (e: { currentTarget: { value: string } }) => {
    setFilled(Boolean(e.currentTarget.value)); userOnInput?.(e as never);
    /* after React's own handling of the event: a controlled field's owner may refuse the edit, and React puts the old
       value back once its handlers have run (a microtask queued by a listener on the field itself would run first) */
    if (multiline) queueMicrotask(remeasure);
  };
  /* text the browser gave the field itself: put back before hydration (Back, a restored form), which no event tells,
     read once the field is there; or filled in by autofill, which may send only a change event. (A controlled field's
     own state is set from `value` as it renders, so reading it here changes nothing for one) */
  useIsoLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const read = () => setFilled(Boolean(el.value));
    read();
    el.addEventListener('change', read);
    return () => el.removeEventListener('change', read);
  }, [multiline]);
  /* a form reset puts the default value back without an input event: the clear button and the height follow it once
     the browser has (reset fires before it does) */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    /* the field read when the reset comes: switching `multiline` swaps the element */
    const reset = (e: Event) => {
      const el = inputRef.current;
      if (!el || e.target !== el.form) return;
      clearTimeout(timer);
      timer = setTimeout(() => { const now = inputRef.current; if (now) { setFilled(Boolean(now.value)); remeasure(); } });
    };
    /* heard on the document, and on the shadow root the field is in: a reset does not leave it */
    const at: EventTarget[] = [document];
    if (inputRef.current) at.push(...shadowRootsOf(inputRef.current).slice(0, 1));
    at.forEach((r) => r.addEventListener('reset', reset, true));
    return () => { at.forEach((r) => r.removeEventListener('reset', reset, true)); clearTimeout(timer); };
  }, [remeasure]);
  /* an edit by the reader, as the browser's own clear button in a search field is: the text goes and an input event
     says so, so that onInput, onChange and a form library's `register` hear of it (#824) */
  const clear = () => {
    /* first, so that a handler below may move the focus on, or take the field away */
    inputRef.current?.focus();
    const el = inputRef.current;   /* read now: none when the app's onFocus took the field away */
    if (!el) return;
    const file = el.type === 'file';
    if (file) el.value = '';
    else {
      /* React calls onChange only for a value it has not seen, and does not see the text a form reset puts back: the
         first write shows it the present one. The second goes past React, by the setter of the element's own realm */
      el.value = el.value;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, '');
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'deleteContentBackward' }));
    if (file) el.dispatchEvent(new Event('change', { bubbles: true }));   /* for a file input React listens to this one */
    if (rest.value === undefined) { setFilled(Boolean(el.value)); remeasure(); }
    onClear?.();
  };
  const forwarded = useMergedRefs(ref as React.Ref<HTMLTextAreaElement>, inputRef as React.Ref<HTMLTextAreaElement>);
  const forwarded2 = useMergedRefs(ref as React.Ref<HTMLInputElement>, inputRef as React.Ref<HTMLInputElement>);
  return (
    <div className={cx('sg-field', fieldClassName)} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
      {label && <label className="sg-field__label" htmlFor={fid}>{label}</label>}
      <div className={cx('sg-field__control', className)}>
        {startAdornment && <span className="sg-field__adorn">{startAdornment}</span>}
        {multiline
          ? <textarea ref={forwarded} {...common} className={cx(common.className, max !== undefined && 'sg-field__input--capped')}
            {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)} aria-describedby={described} rows={min} style={{ '--_rows-min': min, '--_rows-max': max, ...style } as CSSProperties} onInput={onInput} />
          : <input ref={forwarded2} {...common} {...(rest as InputHTMLAttributes<HTMLInputElement>)} aria-describedby={described} style={style} onInput={onInput} />}
        {/* not on a read-only field, whose value is not the reader's to erase */}
        {clearable && !disabled && !rest.readOnly && (filled
          ? <button type="button" className="sg-field__clear" aria-label={m.clear} lang={wordLang(undefined, m, 'clear')} onClick={clear}><ClearIcon /></button>
          /* a multi-line field keeps the button's room while empty, so the first keystroke does not rewrap the text */
          : multiline && <span className="sg-field__clear sg-field__clear--room" aria-hidden="true" />)}
        {endAdornment && <span className="sg-field__adorn">{endAdornment}</span>}
      </div>
      {help && <span id={helpId} className="sg-field__help">{help}</span>}
    </div>
  );
});

export type SearchFieldProps = Omit<TextFieldProps, 'startAdornment' | 'type' | 'label' | 'minRows' | 'maxRows' | 'aria-label'> & Pick<InputHTMLAttributes<HTMLInputElement>, 'aria-label'> & {
  /** the field on glass, for search over content (in a bar, over a photo) */
  glass?: boolean;
  /** shows a Cancel button while the field has focus */
  onCancel?: () => void;
  /** words of its own: `cancel`, the Cancel button's text (default "Cancel") */
  labels?: { cancel?: string };
  /** deprecated, the old name of `labels.cancel`, which wins where both are given
      @deprecated use `labels.cancel` */
  cancelLabel?: string;
  /** the field's accessible name (there is no visible label; default "Search"). An `aria-label` takes its place, and
      an `aria-labelledby` (a visible label elsewhere) the place of both */
  label?: string;
  /** a search landmark around the field, named as the field is (default true), so that it can be reached by landmark
      navigation. Two on a page need different names. Set it to false for a field people need not reach that way (a
      filter over a list beside it, inside a landmark of its own): the field stays, without the landmark */
  landmark?: boolean;
};
export const SearchField = /* @__PURE__ */ forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField({ glass, onCancel, labels, cancelLabel: cancelOld, label, placeholder, landmark = true, className, ...rest }, ref) {
  const m = useMessages(), wordLang = useWordLang(), cancelLabel = labels?.cancel ?? cancelOld;
  const [focused, setFocused] = useState(false);
  /* the landmark takes the field's name, so two search landmarks on a page are told apart by their fields: the app's
     aria-labelledby, else the first non-blank one of aria-label, label and the built-in word (on the field too). The
     string stays beside a labelledby, for when the ids it names are not there. Never by pointing at the input,
     whose value would be read as the name */
  const labelledBy = rest['aria-labelledby']?.trim() || undefined;
  const name = [rest['aria-label'], label].find((s) => s?.trim()) ?? m.search;
  const region = landmark ? { role: 'search', 'aria-labelledby': labelledBy, 'aria-label': name } : {};
  return (
    <div className={cx('sg-search', glass && 'sg-search--glass', className)} {...region} onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false); }}>
      <TextField
        ref={ref as React.Ref<HTMLInputElement>}
        type="search"
        placeholder={placeholder ?? m.search}
        clearable
        startAdornment={<SearchIcon />}
        className={glass ? glassClass('regular') : undefined}
        enterKeyHint="search"
        {...rest}
        aria-label={name}
      />
      {onCancel && (
        <Button variant="plain" className={cx('sg-search__cancel', focused && 'is-shown')} tabIndex={focused ? undefined : -1} aria-hidden={focused ? undefined : true}
          onMouseDown={(e) => e.preventDefault() /* keep focus in the field until the click */} lang={wordLang(cancelLabel, m, 'cancel')} onClick={onCancel}>{cancelLabel ?? m.cancel}</Button>
      )}
    </div>
  );
});
