/* NumberField: a typed number with min, max, step, a unit and the locale's formatting (#8). */
import {
  forwardRef, useEffect, useMemo, useRef, useState, useSyncExternalStore,
  type InputHTMLAttributes, type KeyboardEvent, type ReactNode,
} from 'react';
import { flushSync } from 'react-dom';
import { cx, useMergedRefs, useIsoLayoutEffect, useStableId, useLatest } from './utils';
import { useLocaleOf, useMessages } from './messages';
import { numberSyntax, plain, readOver, shift, stepFrom, type NumberFormatOptions, type NumberSyntax } from './number-format';
import { isFocused, shadowRootsOf } from '@satin-glass/core';

export type { NumberFormatOptions } from './number-format';

type Own = {
  /** the number; `null` is empty. Controlled: the field shows this value, and a commit the parent does not take is
      undone */
  value?: number | null;
  /** the starting number when uncontrolled (default: empty) */
  defaultValue?: number | null;
  /** called with the number when it is committed — on leaving the field, Enter, each step and a form submit — and
      only when it changed; null when emptied. Not on every keystroke: "1." or "-" on the way never reach it. A typed
      number is rounded to the fraction digits the format shows (see `formatOptions`) */
  onChange?: (value: number | null) => void;
  /** the lowest value (default: none). `outOfRange` decides what happens to a lower typed number; the arrow keys stop
      here */
  min?: number;
  /** the highest value (default: none). `outOfRange` decides what happens to a higher typed number; the arrow keys stop
      here */
  max?: number;
  /** what becomes of a typed number below `min` or above `max` when it is committed. 'reject' (default): it stays in the
      field, marked invalid with the range under it; `onChange` is not called, and the form does not submit until it is
      mended, as with text that is not a number. A form or a button that opts out of validation (`noValidate`,
      `formNoValidate`) does submit, with the last number taken. 'clamp': it becomes the limit, and the field says so
      until the next edit; for a setting that applies at once, such as zoom. An Enter that submits sends the limit right
      away. Either way a whole number within the range that is too long to hold exactly is an error, and a value the
      app gives is never moved: out of range, it stops the form with 'reject' */
  outOfRange?: 'reject' | 'clamp';
  /** what an arrow key adds or takes away, landing on the grid `min` + k·step (0 + k·step without `min`); Page Up and
      Page Down move ten steps. In the value's own units: 0.01 is one point of a percent (default 1; 0.01 for a
      percent) */
  step?: number;
  /** the mouse wheel steps the value while the field has focus and the pointer is on it; at a limit the page scrolls
      on (default false: scrolling past the field never changes it) */
  wheel?: boolean;
  /** BCP 47 locale for writing and reading the number (default: the ThemeProvider's `locale`, else 'en-US') */
  locale?: string;
  /** the visible label above the field */
  label?: ReactNode;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start */
  'aria-label'?: string | undefined;
  /** a hint under the field, read with it as its description; an error takes its place */
  helperText?: ReactNode;
  /** marks the field invalid (aria-invalid); text is shown under the field in place of `helperText`. Input that is
      not a number shows the built-in message unless `error` gives one of its own. An empty string counts as no error
      and leaves `helperText`, or the built-in message, in place */
  error?: ReactNode | boolean;
  /** inside the field, before the number: an icon, a currency sign */
  startAdornment?: ReactNode;
  /** inside the field, after the number (and the unit) */
  endAdornment?: ReactNode;
  /** class names for the outer wrapper (label, control and help text); `className` goes on the control */
  fieldClassName?: string;
  /** what a `required` field left empty says when its form is submitted, in the browser's own message; text that is not
      a number says the built-in message, required or not (default: the built-in message, "Enter a number", or "숫자를
      입력하세요" in Korean) */
  requiredMessage?: string;
  /** the name in form data; the submitted value is the plain number ("1234.5", 0.15 for 15%), empty when empty */
  name?: string;
};

type Native = Omit<InputHTMLAttributes<HTMLInputElement>, keyof Own | 'type' | 'size' | 'list' | 'multiple' | 'accept' | 'pattern' | 'maxLength' | 'minLength' | 'children' | 'dangerouslySetInnerHTML'>;

export type NumberFieldProps = Native & Own & {
  /** how the number is written: the Intl options NumberField can also read back — `style` ('decimal', 'percent',
      'currency' with `currency` and `currencyDisplay`, 'unit' with an Intl `unit` and `unitDisplay`),
      `minimumFractionDigits`, `maximumFractionDigits`, `useGrouping`, `signDisplay`. A
      percent's value is the fraction: 0.15 shows as 15%. Default: the locale's plain number at the value's own
      precision, up to 20 fraction digits (the most Intl writes); focused, the field shows it in full. A number the user
      types is rounded to the digits the format shows: with US dollars 1.239 becomes 1.24, for `onChange` and the form
      too. A currency has its own default digits; any other style uses those set here (with none set, nothing is rounded).
      A value the app gives is kept as it is, even when it is typed again; `min`, `max` and a step's result are not
      rounded either. A change while the field has the focus takes effect once the
      field is left */
  formatOptions?: NumberFormatOptions;
  /** a word at the end of the field ("kg", "명"); not part of the value, and typed after the number it is read back.
      For a unit the locale writes, use `formatOptions` with `style: 'unit'` (this is then not shown) */
  unit?: string;
};

/* a text, the number it was read as, and the writing it was read in; `given`: nobody typed it, it is the app's value */
type Typed = { text: string; in: NumberSyntax; given?: boolean } & ReturnType<NumberSyntax['read']>;

const ok = (n: number | undefined) => (typeof n === 'number' && Number.isFinite(n) ? n : undefined);
const subscribe = () => () => {};

/** A number typed into a field: written in the locale's way when not being edited, stepped with the arrow keys,
    held to `min` and `max`. Stepper stays the control for small counts tapped up and down. */
export const NumberField = /* @__PURE__ */ forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(props, ref) {
  const {
    value, defaultValue = null, onChange, min: minProp, max: maxProp, outOfRange = 'reject', step: stepProp, wheel = false, locale: localeProp,
    formatOptions, unit: unitProp, label, helperText, error, startAdornment, endAdornment, fieldClassName, className, name, form,
    id, disabled, readOnly, required, requiredMessage, inputMode, onFocus, onBlur, onKeyDown, onInput, onInvalid, ...rest
  } = props;
  const auto = useStableId('sg-number');
  const fid = id ?? auto;
  const localeNow = useLocaleOf(localeProp);
  /* an edit finishes in the writing it began in: the locale's, the format's (15 typed as a number is not 15%, though the
     field has become a percent meanwhile), its unit and its step. An Intl unit is written by the locale: the word unit is
     not shown as well */
  const [focused, setFocused] = useState(false);
  const now = { locale: localeNow, format: formatOptions, unit: formatOptions?.style === 'unit' ? undefined : unitProp }, editing = useRef(now);
  const { locale, format, unit } = focused ? editing.current : now;
  const m = useMessages(localeProp);
  /* the bounds and step: finite, ordered and positive, or left out */
  let min = ok(minProp), max = ok(maxProp);
  if (min !== undefined && max !== undefined && min > max) min = max = undefined;
  const percent = format?.style === 'percent';
  const step = ok(stepProp) !== undefined && stepProp! > 0 ? stepProp! : percent ? 0.01 : 1;
  const clamp = (n: number) => Math.min(max ?? Infinity, Math.max(min ?? -Infinity, n));

  /* the value: controlled when `value` is given (null is a controlled empty) */
  const controlled = value !== undefined;
  const [inner, setInner] = useState<number | null>(defaultValue);
  /* not a finite number (NaN, Infinity): empty */
  const raw = controlled ? value : inner;
  const current = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;

  const el = useRef<HTMLInputElement>(null);
  /* an IME is composing: its text is provisional (no wheel step, no commit on a submit) */
  const composingRef = useRef(false);
  const syntax = useMemo(() => numberSyntax(locale, format, unit), [locale, JSON.stringify(format), unit]);   // eslint-disable-line react-hooks/exhaustive-deps
  /* server and hydration render a plain number; the locale's writing follows right after (a client render formats at once) */
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);

  /* draft: the text being edited (null: written from the value); left: what was not taken, as it was read when it was
     typed: it is not read again in another writing (1,5 is no number in English and would be 1.5 in German) */
  const [draft, setDraft] = useState<string | null>(null);
  const [left, setLeft] = useState<Typed | null>(null);
  /* the server's text the draft was begun over, before hydration: until it is committed it is read with that in mind */
  const [served, setServed] = useState<string | null>(null);
  /* a number left in one writing and shown in another (the app changed the format) is the same number: 15 is not 15% */
  const bad = left && (left.in !== syntax && left.exact && typeof left.n === 'number' ? syntax.edit(left.n) : left.text);
  /* what the live region says: why the text was not taken, or the limit a number was moved to. The words are written as
     they are shown, in the writing of now */
  const [said, setSaid] = useState<'wrong' | { v: number; bound: 'min' | 'max' } | null>(null);
  /* a correction is dropped once the field does not show it: a parent refused it, or the value or the limit changed */
  const moved = said !== null && said !== 'wrong' ? said : null;
  if (moved && (moved.v !== current || moved.v !== (moved.bound === 'max' ? max : min))) setSaid(null);
  /* a new value (from outside, or the field's own commit) replaces the edit */
  const [prev, setPrev] = useState(current);
  if (prev !== current) { setPrev(current); setDraft(null); setLeft(null); setServed(null); }

  const shownFor = (v: number | null) => (v === null ? '' : !hydrated ? (percent ? `${shift(plain(v), 2)}%` : plain(v)) : focused ? syntax.edit(v) : syntax.display(v));
  const text = focused ? draft ?? bad ?? shownFor(current) : bad ?? shownFor(current);
  /* the number in the field: read from the text only while it is being edited or was left as it was typed; else the
     value itself (the shown text may be rounded, "$1.23" for 1.23456, or written plainly before hydration) */
  const { n: parsed, exact } = left ?? (focused && draft !== null ? (served !== null ? readOver(served, draft, syntax) : syntax.read(draft)) : { n: current, exact: true });
  const unread = parsed === undefined || !exact;
  /* why a number, or the text it was read from, is not taken; the range comes first, as a number too long to hold is
     still past a limit */
  const why = ({ n, exact: whole }: Pick<Typed, 'n' | 'exact'>) => (n === undefined ? 'text' : n !== null && clamp(n) !== n ? (outOfRange === 'clamp' ? null : 'range') : whole ? null : 'long');
  const limitText = (v: number | undefined) => (v === undefined ? undefined : syntax.full(v) + (unit ? ` ${unit}` : ''));
  /* a theme's empty word is no word: the reason still stops the form */
  const wordsOf = (r: ReturnType<typeof why>) => (r === null ? '' : (r === 'range' ? m.numberRange(limitText(min), limitText(max)) : r === 'long' ? m.numberTooLong : '') || m.numberInvalid);
  const reason = why({ n: parsed, exact }), wrong = wordsOf(reason);

  /* the visible input carries what is wrong to the form's own validation, so a submit with "12a" is stopped; a
     required field with only spaces in it is empty too. By the message, so that one takes the other's place */
  const blockedBy = (n: number | null | undefined, words: string) => words || (required && n === null ? requiredMessage?.trim() || m.numberInvalid : '');
  const blocked = blockedBy(parsed, wrong);
  useIsoLayoutEffect(() => { el.current?.setCustomValidity(blocked); }, [blocked]);
  /* text typed before hydration is kept as the edit */
  const first = useRef(true);
  useIsoLayoutEffect(() => {
    if (!first.current) return;
    first.current = false;
    const t = el.current;
    if (!t) return;
    /* focused before hydration: editing from now on (any text typed is the edit); already left with new text: it is
       committed, as leaving would have. Either way it was typed over the server's writing */
    const typed = t.value, over = hydrated || typed === text ? null : text;
    if (isFocused(t)) { editing.current = now; setFocused(true); if (typed !== text) { setServed(over); setDraft(typed); } }
    else if (typed !== text) commit(typed, over);
  });

  /* a fieldset round the field disables it too, and only the element says so */
  const barred = () => disabled || readOnly || !!el.current?.matches(':disabled');
  const commitValue = (v: number | null) => {
    setDraft(null); setLeft(null); setServed(null);
    if (v === current) return;
    if (!controlled) setInner(v);
    onChange?.(v);
  };
  /* what was typed, committed; returns false when it is not taken */
  const take = (r: Typed) => {
    const { n } = r;
    if (why(r) !== null || n === undefined) { setLeft(r); setDraft(null); setServed(null); setSaid('wrong'); return false; }
    if (n === null) { commitValue(null); return true; }
    /* a number out of range becomes the limit ('clamp'), as the app gave it. One within takes the format's fraction
       digits, so that what is shown is what is committed, and never leaves the range by it; the value typed again keeps
       its own */
    const limit = clamp(n), c = limit !== n ? limit : n === current ? n : clamp(syntax.round(n));
    if (limit !== n) setSaid({ v: c, bound: n > c ? 'max' : 'min' });
    commitValue(c);
    return true;
  };
  const commit = (t: string, over = served) => {
    /* a read-only or disabled field keeps its value, whatever Enter or a submit does */
    if (barred()) { setDraft(null); return true; }
    if (draft !== null || t !== text) return take({ text: t, ...(over !== null ? readOver(over, t, syntax) : syntax.read(t)), in: syntax });
    /* nothing was typed: the app's value is not moved into the range, only marked where it is not allowed */
    if (left?.given && reason === null) { setLeft(null); return true; }
    if (left) return take(left);
    return current === null || reason === null || take({ text: syntax.edit(current), n: current, exact: true, in: syntax, given: true });
  };
  /* the value a step would give: from the text being edited (an invalid text takes no step), an empty field starts at
     0 within the bounds; undefined when nothing would change */
  const stepped = (dir: 1 | -1, times = 1) => {
    if (barred() || unread) return undefined;
    const from = parsed ?? null;
    /* from empty: the first step lands on 0 within the bounds, the rest go on from there */
    const next = from === null ? (times > 1 ? clamp(stepFrom(clamp(0), dir, step, min ?? 0, times - 1)) : clamp(0)) : clamp(stepFrom(from, dir, step, min ?? 0, times));
    return !Number.isFinite(next) || (from !== null && next === from) ? undefined : next;
  };
  const stepBy = (dir: 1 | -1, times = 1) => {
    const next = stepped(dir, times);
    if (next === undefined) return false;
    setSaid(null);
    commitValue(next);
    return true;
  };

  /* the wheel, when asked: only with focus and the pointer on the field; trackpads add up to a step */
  const wheelRef = useLatest({ on: wheel, step: stepBy, can: stepped });
  useEffect(() => {
    const t = el.current;
    if (!t) return;
    /* 100 px (one mouse notch, or one line) to a step; a trackpad's small deltas add up, and what is left over
       carries to the next event. While a step can still change the value the field holds the gesture, so the page does
       not jitter between steps; at a limit it lets go and the page scrolls on */
    /* a line- or page-mode event is one step, whatever it counts (Firefox reports a mouse notch as 3 lines) */
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      const w = wheelRef.current;
      if (!w.on || composingRef.current || e.ctrlKey || !isFocused(t) || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const px = e.deltaMode === 0 ? e.deltaY : Math.sign(e.deltaY) * 100;
      const dir = px < 0 ? 1 : -1;
      if (w.can(dir) === undefined) { acc = 0; return; }
      e.preventDefault();
      if (Math.sign(px) !== Math.sign(acc)) acc = 0;
      acc += px;
      const steps = Math.trunc(Math.abs(acc) / 100);
      if (!steps) return;
      acc -= Math.sign(acc) * steps * 100;
      w.step(dir, steps);
    };
    const drop = () => { acc = 0; };
    const start = () => { composingRef.current = true; }, end = () => { composingRef.current = false; };
    t.addEventListener('wheel', onWheel, { passive: false });
    t.addEventListener('blur', drop);
    t.addEventListener('compositionstart', start); t.addEventListener('compositionend', end);
    return () => {
      t.removeEventListener('wheel', onWheel); t.removeEventListener('blur', drop);
      t.removeEventListener('compositionstart', start); t.removeEventListener('compositionend', end);
    };
  }, []);

  /* whether a reset has run that is not acted on yet: the text is the default's then, not the reader's */
  const resetRan = useRef((): boolean => false);
  /* a form submit commits the edit first; a reset goes back to the default */
  useEffect(() => {
    const t = el.current;
    if (!t) return;
    /* the resets not acted on yet: each waits for its event to be over, as the app may cancel it until then */
    const resets = new Map<Event, { timer: ReturnType<typeof setTimeout>; end: () => void; mine: boolean }>();
    resetRan.current = () => [...resets].some(([e, r]) => !e.eventPhase && !e.defaultPrevented && r.mine);
    /* the event is over: back to the default, or, cancelled, as it was. Returns whether it took effect */
    const settle = (e: Event) => {
      const r = resets.get(e);
      if (!r) return false;
      clearTimeout(r.timer); r.end(); resets.delete(e);
      const took = !e.defaultPrevented && r.mine;
      if (took) flushSync(() => { setDraft(null); setLeft(null); setServed(null); setSaid(null); if (!controlledRef.current) setInner(defaultRef.current); });
      /* the browser's reset goes past React, which would miss the next edit back to the number from before it */
      if (took) t.value = t.value;
      /* by hand: what was cleared below may be the very message that stands */
      t.setCustomValidity(blockedRef.current.now);
      return took;
    };
    /* committed before the form reads its data: flushed, so the hidden input holds the value the parent took (a
       refused edit submits the value it kept). If what is left no longer passes (a required field the parent kept
       empty), the submit stops here, before the app's handler, as the browser's own check would have */
    const submit = (e: Event) => {
      const f = t.form;
      if (e.target !== f || !f) return;
      /* a reset just before it: the form reads the default, not what was typed until then */
      const waiting = [...resets.keys()].filter((r) => !r.eventPhase), back = waiting.map(settle).includes(true);
      if (!back && (isFocused(t) || mendedRef.current) && !composingRef.current) flushSync(() => commitRef.current(t.value));
      /* (after a reset, looked at again in any case: the browser looked while it was not known to hold) */
      else if (!waiting.length) return;
      /* the form's own opt-outs (noValidate, a "save draft" button's formNoValidate) are kept; reported once */
      const submitter = (e as SubmitEvent).submitter as HTMLButtonElement | HTMLInputElement | null;
      if (f.noValidate || submitter?.formNoValidate) return;
      if (!t.reportValidity()) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    const reset = (e: Event) => {
      if (e.target !== t.form || resets.has(e)) return;
      /* after the reset has run, unless the app cancelled it; each reset on its own */
      /* the last to hear of it (added now, so after every listener the app has there; where the app stops the event, the
         timer alone is left). One not cancelled by now, to a number that passes, leaves no error behind: the browser
         checks a submit in the same task before any event of it. The native reset that follows puts that number in, too */
      const root = t.getRootNode(), end: EventTarget = root.nodeType === 11 ? root : window;
      const form = t.form!;
      const last = (x: Event) => {
        if (x !== e) return;
        /* whether it is this form's as the browser resets it, whatever form it is moved to before this is acted on */
        const { passes, text: back } = freshRef.current, r = resets.get(e), mine = t.form === form;
        if (r) r.mine = mine;
        if (e.defaultPrevented || !passes || !mine) return;
        t.setCustomValidity('');
        /* (the text shown stays until then: in a field never typed in, it would follow the default) */
        const shown = t.value;
        t.defaultValue = back;
        if (t.value !== shown) t.value = shown;
      };
      end.addEventListener('reset', last);
      resets.set(e, { mine: true, timer: setTimeout(() => settle(e)), end: () => end.removeEventListener('reset', last) });
    };
    /* heard on the document, and on the shadow root the field is in: a form's submit and reset do not leave it */
    const at: EventTarget[] = [document, ...shadowRootsOf(t).slice(0, 1)];
    at.forEach((r) => { r.addEventListener('submit', submit, true); r.addEventListener('reset', reset, true); });
    return () => { at.forEach((r) => { r.removeEventListener('submit', submit, true); r.removeEventListener('reset', reset, true); }); resets.forEach((r) => { clearTimeout(r.timer); r.end(); }); };
  }, []);
  const controlledRef = useLatest(controlled);
  const commitRef = useLatest(commit);
  /* text that was not taken and now would be (the app has changed the range): committed by the submit */
  const mended = left !== null && reason === null, mendedRef = useLatest(mended);
  const defaultRef = useLatest(defaultValue);
  const blockedRef = useLatest({ now: blocked });
  /* what a reset puts back, and whether the form takes it */
  const fresh = controlled ? current : ok(defaultValue ?? undefined) ?? null;
  const freshRef = useLatest({ text: shownFor(fresh), passes: !blockedBy(fresh, wordsOf(why({ n: fresh, exact: true }))) });

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    /* modified keys keep their text editing meaning (Shift+Arrow selects, Ctrl+Home goes to the start) */
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.keyCode === 229 || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    let done = false;
    switch (e.key) {
      case 'ArrowUp': stepBy(1); done = true; break;
      case 'ArrowDown': stepBy(-1); done = true; break;
      case 'PageUp': stepBy(1, 10); done = true; break;
      case 'PageDown': stepBy(-1, 10); done = true; break;
      /* to a limit, when there is one; text that is not a number stays, as for the arrows */
      case 'Home': if (min !== undefined && !barred()) { if (!unread) { setSaid(null); commitValue(min); } done = true; } break;
      case 'End': if (max !== undefined && !barred()) { if (!unread) { setSaid(null); commitValue(max); } done = true; } break;
      case 'Enter': commit(e.currentTarget.value); break;   /* not prevented: Enter still submits a form */
    }
    if (done) e.preventDefault();
  };

  const refused = left !== null ? wrong : '', invalid = Boolean(error) || refused !== '';
  /* 'clamp': what was changed, until the next edit or step */
  const note = moved && moved.v === current ? m.numberClamped(limitText(moved.v)!, moved.bound) : '';
  /* '' (a form library's "no error") is no message: the field's own (the number was not taken, or was changed) or the
     helper text stays, as in TextField */
  const help = error && typeof error !== 'boolean' ? error : refused || note || helperText;
  const helpId = help ? `${fid}-help` : undefined;
  const valueNow = exact && parsed !== undefined && parsed !== null && parsed >= (min ?? -Infinity) && parsed <= (max ?? Infinity) ? parsed : undefined;
  /* value text only where the writing adds meaning (15%, €12.00, 12 kg) */
  const meaning = (format?.style && format.style !== 'decimal') || unit;
  const valueText = valueNow === undefined || !meaning ? undefined : `${hydrated ? syntax.display(valueNow) : shownFor(valueNow)}${unit ? ` ${unit}` : ''}`;
  const machine = current === null ? '' : plain(current);

  const forwarded = useMergedRefs(ref, el);
  return (
    <div className={cx('sg-field', 'sg-number', fieldClassName)} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
      {label && <label className="sg-field__label" htmlFor={fid}>{label}</label>}
      <div className={cx('sg-field__control', className)}>
        {startAdornment && <span className="sg-field__adorn">{startAdornment}</span>}
        <input
          ref={forwarded}
          {...rest}
          id={fid}
          type="text"
          role="spinbutton"
          className="sg-field__input"
          inputMode={inputMode ?? (min !== undefined && min >= 0 ? 'decimal' : 'text')}
          autoComplete={rest.autoComplete ?? 'off'}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          form={form}
          value={text}
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={valueNow}
          aria-valuetext={valueText}
          aria-invalid={invalid || undefined}
          aria-describedby={cx(rest['aria-describedby'], helpId) || undefined}
          /* text still there from an edit that was never left (disabled in the middle of it) keeps its writing */
          onFocus={(e) => { if (draft === null) editing.current = now; setFocused(true); onFocus?.(e); }}
          onBlur={(e) => { setFocused(false); if ((draft !== null || mended) && !resetRan.current()) commit(e.currentTarget.value); onBlur?.(e); }}
          onInput={(e) => { setDraft(e.currentTarget.value); setLeft(null); setSaid(null); onInput?.(e); }}
          onChange={() => {}}
          /* the browser stopped a submit that did not leave the field (requestSubmit), or found the app's own value out
             of range: the field says why, as it would have when left. The browser says it aloud */
          onInvalid={(e) => { if (reason !== null && !left) { commit(e.currentTarget.value); setSaid(null); } onInvalid?.(e); }}
          onKeyDown={keys}
        />
        {unit && <span className="sg-number__unit" aria-hidden="true">{unit}</span>}
        {endAdornment && <span className="sg-field__adorn">{endAdornment}</span>}
        {/* the plain number for the form; the shown text is the locale's */}
        {/* the committed number for the form: a submit commits the edit first */}
        {name !== undefined && <input type="hidden" name={name} form={form} disabled={disabled} value={machine} />}
        <span className="sg-visually-hidden" aria-live="polite">{said === 'wrong' ? refused : note}</span>
      </div>
      {help && <span id={helpId} className="sg-field__help">{help}</span>}
    </div>
  );
});
