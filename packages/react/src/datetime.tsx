/* DateTimePicker (#36): a date and a time in one field. The panel holds the Calendar and hour, minute (and period)
   wheels, side by side where the window has room and as two tabs (date, time) where it does not, with Cancel and Done.

   The value is a wall-clock date and time, "yyyy-mm-ddTHH:mm", with no time zone (the format of the HTML
   datetime-local input): a Date is an instant, so its hour moves with the zone between a server and the browser that
   hydrates it, and a time inside a DST gap does not exist as a local Date. The app turns the value into an instant
   with the zone it means. The field formats it from its fields through a UTC stand-in, so the server and the browser
   write the same text.

   As in TimePicker, the panel edits a draft: picking a day or turning a wheel changes the draft, Done (or Enter on a
   wheel) takes it, Cancel or Escape drops it, and leaving the panel otherwise takes it once it has changed. A field
   with no value takes nothing until a day has been picked: the month shown is only where to look. `min` and `max`
   bound the days and, on their own days, the hours and minutes; a wheel row with no time inside the bounds is passed
   over, and choosing an hour, a period or a day moves the parts below it to the nearest time allowed. */
import { forwardRef, useContext, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { type Placement } from '@satin-glass/core';
import { chain, cx, LangCtx, mergeRefs, pickerName, useLabelText, useResettable, useStableId } from './utils';
import { useFormField } from './form-field';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { Button } from './button';
import { useShutWhenDisabled } from './fieldset';
import { PickerClear, useOffersClear } from './picker-clear';
import { Tabs } from './tabs';
import { Calendar } from './date';
import { Wheel, WheelGroup, type WheelOption } from './wheel';
import { DATE_STOP, focusDate, onPanelTab, useAnchored } from './overlay-hooks';
import { PickerSheet, usePresentation } from './picker-sheet';
import { fallbackLang, isSupplied, useLocaleOf, useMessages } from './messages';
import { minuteStepOf, nextRow, pad, timeLocale, WheelBesideCtx, WheelFlush, type WheelFlushSet } from './wheel-shared';
import { dateFormat } from './date-format';
import { toDateTimeString } from './datetime-string';
export { toDateTimeString };

/* ---------------------------------------------------------------- civil date-times
   A date-time is kept as its civil fields; days as their key yyyymmdd (as the calendar keeps them), times as minutes
   since midnight. Nothing here goes through a local Date but the calendar's own days (built at local noon). */
type Civil = { y: number; mo: number; d: number; h: number; mi: number };
const dayKey = (y: number, mo: number, d: number) => y * 10000 + mo * 100 + d;
/* noon, as the calendar builds its days; setFullYear, not the constructor, which reads years 0–99 as 1900–1999 */
const localDay = (k: number) => { const y = Math.floor(k / 10000), r = k - y * 10000, t = new Date(2000, 0, 1, 12); t.setFullYear(y, Math.floor(r / 100) - 1, r % 100); return t; };
const keyOfDate = (d: Date) => dayKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
/* years 0000–9999 only, as the value format has four digits for them */
const FIRST_DAY = dayKey(0, 1, 1), LAST_DAY = dayKey(9999, 12, 31);
const RE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;
/* the Gregorian month's length, by arithmetic: no Date, so no time zone can move it */
const daysIn = (y: number, mo: number) => (mo === 2 ? ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0 ? 29 : 28) : [4, 6, 9, 11].includes(mo) ? 30 : 31);
/* a real Gregorian date and a time from 00:00 to 23:59 (seconds, when given, 00–59 and dropped); anything else is none */
function parseDateTime(s: string | null | undefined): Civil | null {
  const m = RE.exec(s ?? '');
  if (!m) return null;
  const y = +m[1], mo = +m[2], d = +m[3], h = +m[4], mi = +m[5];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo) || h > 23 || mi > 59 || (m[6] !== undefined && +m[6] > 59)) return null;
  return { y, mo, d, h, mi };
}
const civilKey = (c: Civil) => dayKey(c.y, c.mo, c.d);
const civilMin = (c: Civil) => c.h * 60 + c.mi;
const toCivil = (k: number, t: number): Civil => { const y = Math.floor(k / 10000), r = k - y * 10000; return { y, mo: Math.floor(r / 100), d: r % 100, h: Math.floor(t / 60), mi: t % 60 }; };
/* written from the fields themselves, never through a Date: a day the host's zone skipped (Apia's 30 December 2011)
   would come out as the next */
const write = (c: Civil) => `${String(c.y).padStart(4, '0')}-${pad(c.mo)}-${pad(c.d)}T${pad(c.h)}:${pad(c.mi)}`;

/* ---------------------------------------------------------------- bounds
   The times a day allows, in minutes: lo to hi, inclusive. A day before min's or after max's allows none; min's own
   day starts at min's time and max's ends at max's. `edges` holds those of min's and max's times that fall on the
   day: each is a minute row in its hour, even off the step. */
type Bounds = { lo: Civil | null; hi: Civil | null; empty: boolean };
type Range = { lo: number; hi: number; edges: number[] };
const allowed = (b: Bounds, k: number): Range | null => {
  if (b.empty) return null;
  const lk = b.lo && civilKey(b.lo), hk = b.hi && civilKey(b.hi);
  if ((lk !== null && k < lk) || (hk !== null && k > hk)) return null;
  const edges: number[] = [];
  if (lk === k) edges.push(civilMin(b.lo!));
  if (hk === k) edges.push(civilMin(b.hi!));
  return { lo: lk === k ? civilMin(b.lo!) : 0, hi: hk === k ? civilMin(b.hi!) : 24 * 60 - 1, edges };
};
const inside = (r: Range | null, x: number) => !r || (x >= r.lo && x <= r.hi);
/* an hour's minute rows: every step, the bounds' own minutes in that hour, and the draft's when it is off the step but
   allowed (a value given off the step keeps its row, as TimeWheel's does) */
function minuteRows(h: number, step: number, range: Range | null, keep: number | null) {
  const set = new Set<number>();
  for (let m = 0; m < 60; m += step) set.add(m);
  if (range) for (const edge of range.edges) if (Math.floor(edge / 60) === h) set.add(edge % 60);
  if (keep !== null && Math.floor(keep / 60) === h && inside(range, keep)) set.add(keep % 60);
  return [...set].sort((a, b) => a - b);
}
/* the time nearest to t that the day allows on the rows the wheels show, within [from, to] (the hour or the half-day
   just chosen; the whole day for a new day); ties go earlier. Null when there is none */
function nearest(t: number, step: number, range: Range, from = 0, to = 24 * 60 - 1): number | null {
  let best: number | null = null;
  const lo = Math.max(range.lo, from), hi = Math.min(range.hi, to);
  for (let h = Math.floor(lo / 60); h <= Math.floor(hi / 60); h++) {
    for (const m of minuteRows(h, step, range, null)) {
      const x = h * 60 + m;
      if (x < lo || x > hi) continue;
      if (best === null || Math.abs(x - t) < Math.abs(best - t)) best = x;
    }
  }
  return best;
}

/* ---------------------------------------------------------------- the draft */
type Draft = {
  /* the day picked (its key), or null while none is: an empty field shows a month, not a day */
  day: number | null;
  /* minutes since midnight */
  t: number;
  /* the reader picked a day or turned a wheel since the panel opened (picking the day it opened on counts) */
  moved: boolean;
  /* which opening of the panel it is, and how many rows its wheels have given it (wheel-shared.ts, WheelBeside) */
  opening: number; turns: number;
};

const CalendarClockIcon = () => (
  <svg className="sg-select__chevrons" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11V8.5a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3V17a3 3 0 0 0 3 3h4" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /><circle cx="17.5" cy="17.5" r="4" /><path d="M17.5 15.8v1.7l1.2.8" /></svg>
);

/* the calendar and the wheels side by side need this much: the days (280), the gap, the wheels (room for 216, as a
   locale's longer AM and PM widen them) and the panel's padding, plus the 12 px a placed panel keeps from each edge of the window */
const SIDE_BY_SIDE = 280 + 12 + 216 + 24 + 24;

/* attributes left out of the picker's button: those the picker sets itself and those it takes as options of its own */
type PickerOwned = 'children' | 'type' | 'form' | 'name' | 'value' | 'defaultValue' | 'onChange' | 'placeholder' | 'aria-haspopup' | 'aria-expanded' | 'aria-labelledby' | 'aria-invalid';
export type DateTimePickerProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, PickerOwned> & {
  /** the date and time as "YYYY-MM-DDTHH:mm", local wall-clock time with no time zone (controlled; null for none). Use
      with `onChange`; `toDateTimeString` writes one from a Date. A value that is not a real date and time is shown as
      none */
  value?: string | null;
  /** the date and time it starts with, uncontrolled (default none); a form's reset returns to it */
  defaultValue?: string | null;
  /** called once a new date and time is taken (Done, Enter on a wheel, or leaving the panel after a change), never
      while the reader is still choosing */
  onChange?: (value: string) => void;
  /** the earliest date and time that can be chosen ("YYYY-MM-DDTHH:mm"): earlier days are disabled, and on that day so
      are the earlier hours and minutes. It limits what can be picked; a value given outside it is shown as it is */
  min?: string;
  /** the latest date and time that can be chosen ("YYYY-MM-DDTHH:mm"): later days are disabled, and on that day so are
      the later hours and minutes */
  max?: string;
  /** return true for days that cannot be chosen (weekends, holidays…) */
  isDateDisabled?: (date: Date) => boolean;
  /** minutes between the minute wheel's rows (default 1); a whole number from 1 to 30 */
  minuteStep?: number;
  /** 12-hour clock with a period column, also applied to the field's text; default: what the locale uses */
  hour12?: boolean;
  /** BCP 47 locale for the calendar, the clock, the field's text and the words it writes (default: the
      ThemeProvider's `locale`, else 'en-US'). Months and days are Gregorian: where the locale's calendar has others
      (Persian, Islamic), dates are written on the Gregorian calendar, in the locale's language */
  locale?: string;
  /** 0 = Sunday (default), 1 = Monday */
  weekStartsOn?: 0 | 1;
  /** the month shown while there is no value (default: this month), e.g. when the likely dates are far from today */
  defaultMonth?: Date;
  /** the calendar opens on the days (default), the months or the years */
  openTo?: 'day' | 'month' | 'year';
  /** how the calendar's month and year are picked: grids (default) or wheels */
  monthPicker?: 'grid' | 'wheel';
  /** the time the wheels show when the panel opens with no value, as "HH:mm" (default: now, rounded up to
      `minuteStep`). It does not fill the field by itself: a day still has to be picked */
  defaultTime?: string;
  /** how the chosen date and time are written in the field (default: the locale's medium date and short time,
      "Dec 16, 2026, 9:30 AM"). It receives the value string; return the same text on the server and in the browser */
  format?: (value: string) => string;
  placeholder?: ReactNode;
  /** the visible label above the field; it names the field's button, with the value */
  label?: ReactNode; helperText?: ReactNode; error?: ReactNode | boolean;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3). It also names the open panel. Without `label`
      or `aria-label`, the name is "Choose a date and time" ("날짜와 시간 선택" in Korean). The field's button is named by
      the name, then the date and time or the placeholder it shows; with neither `label` nor `aria-label`, nothing
      chosen and no `placeholder`, by the placeholder alone ("Choose a date and time") */
  'aria-label'?: string;
  /** the language of `label` and `aria-label` when they are not in the picker's language, such as a label in Korean on
      a page in English; the panel's own words keep the picker's language. A BCP 47 tag, such as 'ko' */
  labelLang?: string;
  disabled?: boolean;
  /** shows a Clear button when the panel opens with a value (default false). Pressing it empties the field (a
      controlled one: see `onClear`), closes the panel and calls `onClear`; it is unavailable if the value goes while
      the panel is open. A `required` field can be cleared too, and shows `requiredMessage` when its form is submitted */
  clearable?: boolean;
  /** called when Clear is pressed (`onChange` is not: it only receives chosen values). An uncontrolled field empties
      itself; for a controlled one, set `value` to null here */
  onClear?: () => void;
  /** submits YYYY-MM-DDTHH:mm with forms */
  name?: string;
  /** the form will not submit while no date and time is chosen (a draft in the open panel that was not taken does not
      count): the field then shows `requiredMessage` as its error, until one is chosen or the form is reset */
  required?: boolean;
  /** what a required field left empty says when its form is submitted (default "Choose a date and time"; "날짜와 시간을
      선택하세요" in Korean, from the field's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a field outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  placement?: Placement;
  /** how the panel opens: 'popover' beside the field, 'sheet' from the bottom of the screen (a modal Sheet with Cancel
      and Done), or 'auto' (default): a sheet on a narrow touch screen (under 600 px), a popover elsewhere and for a
      field already inside a Sheet, Dialog or Drawer. Decided as it opens. Escape, a swipe or a tap outside closes the
      sheet and drops the change (leaving the popover takes it); `placement` applies only to the popover */
  presentation?: 'auto' | 'popover' | 'sheet';
  /** the id of the field's button */
  id?: string;
  /** class for the field around the button (the button takes the ref and the other attributes) */
  className?: string;
  /** style for the field around the button */
  style?: CSSProperties;
};

/** A field that opens a calendar and time wheels in an anchored panel, or in a sheet on a narrow touch screen
    (`presentation`). Both edit a draft: Done or Enter on a wheel takes it, Cancel or Escape drops it. Leaving the
    anchored panel (a click outside, Tab past its last stop or Shift+Tab before its first) takes it once it has changed;
    a tap outside the sheet or a swipe down drops it. With no value, nothing is taken until a day is picked. */
export const DateTimePicker = /* @__PURE__ */ forwardRef<HTMLButtonElement, DateTimePickerProps>(function DateTimePicker(
  { value, defaultValue = null, onChange, clearable, onClear, min, max, isDateDisabled, minuteStep = 1, hour12, locale: localeProp, weekStartsOn, defaultMonth, openTo, monthPicker, defaultTime, format,
    placeholder, label, helperText, error: errorProp, 'aria-label': ariaLabel, labelLang, disabled, name, required, requiredMessage, form, placement = 'bottom-start', presentation = 'auto', id, className, style,
    'aria-describedby': appDescribedBy, onClick, ...rest }, ref,
) {
  /* the committed value, as given: shown and submitted only when it is a real date and time */
  const [raw, setRaw, resetRaw] = useResettable<string | null>(value, defaultValue, (x) => { if (x !== null) onChange?.(x); else onClear?.(); });
  const v = useMemo(() => parseDateTime(raw), [raw]);
  const vs = v ? write(v) : null;
  const step = minuteStepOf(minuteStep);
  const locale = useLocaleOf(localeProp), words = useMessages(locale), t = words.dateTime;
  const L = useMemo(() => timeLocale(locale, hour12, words), [locale, hour12, words]);
  const lightRef = useGlassLight();
  const bounds = useMemo<Bounds>(() => {
    const lo = parseDateTime(min), hi = parseDateTime(max);
    return { lo, hi, empty: !!lo && !!hi && (civilKey(lo) > civilKey(hi) || (civilKey(lo) === civilKey(hi) && civilMin(lo) > civilMin(hi))) };
  }, [min, max]);
  const fmt = useMemo(() => {
    if (format) return (c: Civil) => format(write(c));
    const f = dateFormat(locale, { dateStyle: 'medium', timeStyle: 'short', hour12: L.h12, timeZone: 'UTC' });
    return (c: Civil) => { const u = new Date(0); u.setUTCFullYear(c.y, c.mo - 1, c.d); u.setUTCHours(c.h, c.mi, 0, 0); return f.format(u); };
  }, [format, locale, L.h12]);

  const [open, setOpen] = useState(false);
  /* the draft, in a ref so that a commit right after a wheel lands (in the same event) reads what it landed on; the
     state renders it */
  const draft = useRef<Draft>({ day: null, t: 9 * 60, moved: false, opening: 0, turns: 0 });
  const [, render] = useState(0);
  const setDraft = (d: Draft) => { draft.current = d; render((n) => n + 1); };
  /* the wheels' flushes (wheel-shared.ts), one set for this picker's panel */
  const flushes = useMemo<WheelFlushSet>(() => new Set(), []);
  const flush = () => { for (const f of [...flushes]) f(); };

  /* a day can be picked: one the value format can write (years 0000–9999: a day past them would be written as a value
     the picker's own parser refuses), inside the bounds, allowed by the app, and some time on it allowed */
  const dayOk = (k: number) => k >= FIRST_DAY && k <= LAST_DAY && allowed(bounds, k) !== null && !isDateDisabled?.(localDay(k));
  const committable = (d: Draft) => {
    if (d.day === null || !dayOk(d.day)) return false;
    return inside(allowed(bounds, d.day), d.t);
  };
  const trigger = useRef<HTMLButtonElement>(null);
  const triggerRef = useMemo(() => mergeRefs(ref, trigger), [ref]);
  const take = () => {
    flush();
    const d = draft.current;
    /* in a sheet there is no Done to press without a whole date and time: Enter on a wheel waits for one too */
    const off = barred();
    if (at.sheet && !off && !committable(d)) return;
    if (!off && committable(d)) { const s = write(toCivil(d.day!, d.t)); if (s !== vs) setRaw(s); }
    setOpen(false);
  };
  const cancel = () => setOpen(false);
  const barred = useShutWhenDisabled(trigger, open, disabled, cancel);
  /* at once: a wheel still turning is not landed first, and the draft goes with the panel */
  const clear = () => { if (!barred()) setRaw(null); setOpen(false); };
  const canClear = !!clearable && !disabled && v != null, offersClear = useOffersClear(open, canClear);
  const leave = () => { flush(); if (draft.current.moved) take(); else cancel(); };
  const start = () => {
    const opening = { moved: false, opening: draft.current.opening + 1, turns: 0 };
    if (v) { setDraft({ day: civilKey(v), t: civilMin(v), ...opening }); return; }
    const own = /^(\d{2}):(\d{2})$/.exec(defaultTime ?? '');
    let tm: number;
    if (own && +own[1] < 24 && +own[2] < 60) tm = +own[1] * 60 + +own[2];
    else tm = nextRow(step);
    setDraft({ day: null, t: tm, ...opening });
  };
  /* set below, from the form side: a press on the form's reset button (the reset drops the draft) */
  const pressingReset = useRef<() => boolean>(() => false);
  const at = usePresentation(presentation);
  const { panel, mounted } = useAnchored(open && !at.sheet, trigger.current, placement, (r) => (r === 'escape' ? cancel() : pressingReset.current() ? undefined : leave()), (p) => {
    /* the day, the chosen month or year in a grid, or the first wheel — whatever the calendar opened on */
    focusDate(p);
  }, { tab: 'edge' });
  const { missing, nodes: formNodes, pressingReset: pressing } = useFormField({
    control: trigger, required, form, disabled, filled: v != null, message: requiredMessage?.trim() || t.required,
    onReset: () => { resetRaw(); setOpen(false); },
  });
  pressingReset.current = pressing;

  /* side by side where the window holds both: decided as it opens (before the panel is placed and focused), and again
     when the window is resized across it, the wheels first landing what they were turning to */
  const roomy = () => typeof window === 'undefined' || window.innerWidth >= SIDE_BY_SIDE;
  const [wide, setWide] = useState(true);
  const [pane, setPane] = useState<'date' | 'time'>('date');
  useEffect(() => {
    if (!open || at.sheet) return;
    const on = () => { const w = roomy(); if (w !== wideNow.current) { flush(); setWide(w); } };
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, [open, at.sheet]);
  const wideNow = useRef(wide); wideNow.current = wide;
  /* the layout changed under the focus (the part it was in is drawn anew): the panel keeps it, on the day or the wheel
     that layout shows first */
  useEffect(() => {
    const p = panel.current;
    if (!open || !p || document.activeElement !== document.body) return;
    (p.querySelector<HTMLElement>('.sg-day[tabindex="0"], .sg-calendar__cell[tabindex="0"], [role="tab"][aria-selected="true"]') ?? p).focus({ preventScroll: true });
  }, [wide]);

  /* the app's error first; else a required field left empty by a submit says so */
  const error = errorProp || missing;
  const invalid = Boolean(error);
  const auto = useStableId('sg-datetime');
  const fid = id ?? auto;
  const help = typeof error === 'string' || (error && typeof error !== 'boolean') ? error : helperText;
  const describedBy = cx(help ? `${fid}-help` : undefined, required ? `${fid}-req` : undefined) || undefined;
  /* the field shows the draft once it has changed and is a whole date and time; until then the value */
  const d = draft.current;
  const shown = open && d.moved && d.day !== null ? toCivil(d.day, d.t) : v;
  const labelEl = useRef<HTMLSpanElement>(null), drawn = useLabelText(labelEl, label), inherited = useContext(LangCtx);
  const fb = (section: object, key: string) => fallbackLang(locale, isSupplied(section, key));
  const n = pickerName(fid, label, ariaLabel, t.choose, shown != null, placeholder, labelLang, localeProp, inherited, fb(t, 'choose'));
  const names = n.panel(drawn);

  /* ---- the panel's parts */
  const range = d.day === null ? null : allowed(bounds, d.day);
  const keep = d.t;
  /* the day picked: the time stays where that day allows it (off the step too), else moves to the nearest it does */
  const pickDay = (date: Date) => {
    flush();   /* a wheel still turning lands first, so the new day's bounds apply to the time it lands on */
    const k = keyOfDate(date), r = allowed(bounds, k);
    const was = draft.current.t, tm = r && !inside(r, was) ? nearest(was, step, r) ?? was : was;
    setDraft({ ...draft.current, day: k, t: tm, moved: true });
  };
  /* a wheel moved: the time it asks for, moved to the nearest the day allows within the hour or half-day just chosen.
     Each column works from the draft as it is now, not as it was drawn: wheels landing together (a quick Done) each
     change their own part */
  const pickTime = (want: number, from: number, to: number) => {
    const cur = draft.current;
    const r = cur.day === null ? null : allowed(bounds, cur.day);
    const tm = r ? nearest(want, step, r, from, to) ?? nearest(want, step, r) ?? want : want;
    if (tm === cur.t && cur.moved) return;
    setDraft({ ...cur, t: tm, moved: cur.moved || tm !== cur.t, turns: cur.turns + 1 });
  };
  const onHour = (x: number) => {
    const c = draft.current.t, H = L.h12 ? (x % 12) + (c >= 720 ? 12 : 0) : x;
    pickTime(H * 60 + (c % 60), H * 60, H * 60 + 59);
  };
  const onMinute = (x: number) => { const H = Math.floor(draft.current.t / 60); pickTime(H * 60 + x, H * 60, H * 60 + 59); };
  const onPeriod = (p: number) => { const c = draft.current.t, H = (Math.floor(c / 60) % 12) + (p ? 12 : 0); pickTime(H * 60 + (c % 60), p ? 720 : 0, p ? 1439 : 719); };
  const h = Math.floor(d.t / 60), mi = d.t % 60, pm = h >= 12;
  const hourOk = (hh: number) => !range || minuteRows(hh, step, range, null).some((m) => inside(range, hh * 60 + m));
  const hours: WheelOption<number>[] = L.h12
    ? Array.from({ length: 12 }, (_, i) => { const hh = (i + 1) % 12 + (pm ? 12 : 0); return { value: i + 1, label: String(i + 1), disabled: !hourOk(hh) }; })
    : Array.from({ length: 24 }, (_, i) => ({ value: i, label: pad(i), disabled: !hourOk(i) }));
  const minutes: WheelOption<number>[] = minuteRows(h, step, range, keep).map((m) => ({ value: m, label: pad(m), disabled: !inside(range, h * 60 + m) }));
  const halfOk = (p: boolean) => Array.from({ length: 12 }, (_, i) => i + (p ? 12 : 0)).some(hourOk);
  const cols = [
    <Wheel key="h" aria-label={L.labels.hour} lang={fallbackLang(locale, isSupplied(words.time, 'hour'))} options={hours} value={L.h12 ? ((h + 11) % 12) + 1 : h} onCommit={take} pageStep={3} align="end"
      onChange={onHour} />,
    <Wheel key="m" aria-label={L.labels.minute} lang={fallbackLang(locale, isSupplied(words.time, 'minute'))} options={minutes} value={mi} onCommit={take} pageStep={Math.max(1, Math.round(15 / step))} align="start"
      onChange={onMinute} />,
  ];
  if (L.h12) {
    const period = <Wheel key="p" aria-label={L.labels.period} options={[{ value: 0, label: L.periods[0], disabled: !halfOk(false) }, { value: 1, label: L.periods[1], disabled: !halfOk(true) }]} value={pm ? 1 : 0} onCommit={take}
      onChange={onPeriod} className="sg-wheel--period" />;
    if (L.periodFirst) cols.unshift(period); else cols.push(period);
  }
  const beside = useMemo(() => ({ turns: d.turns, from: d.opening }), [d.turns, d.opening]);
  const wheels = (
    /* new wheels for each opening: one opened again while it leaves keeps no turn of the cancelled one */
    <WheelFlush.Provider key={d.opening} value={flushes}><WheelBesideCtx.Provider value={beside}>
      <WheelGroup rows={5} aria-label={L.labels.choose} lang={fb(words.time, 'choose')} className="sg-timewheel">
        {cols.flatMap((c, i) => (i && (c.key === 'm') ? [<span key="sep" className="sg-wheels__sep" aria-hidden="true">:</span>, c] : [c]))}
      </WheelGroup>
    </WheelBesideCtx.Provider></WheelFlush.Provider>
  );
  const calMin = bounds.lo ? localDay(civilKey(bounds.lo)) : undefined, calMax = bounds.hi ? localDay(civilKey(bounds.hi)) : undefined;
  const calendar = (
    <Calendar locale={locale} value={d.day === null ? null : localDay(d.day)} onChange={pickDay} min={calMin} max={calMax}
      isDateDisabled={(date) => !dayOk(keyOfDate(date))} weekStartsOn={weekStartsOn} defaultMonth={defaultMonth} openTo={openTo} monthPicker={monthPicker} />
  );
  /* a day in a tab: short, with its weekday, or with the year when it is not this one (both are too long at 320 px) */
  const dayText = (k: number) => {
    const c = toCivil(k, 0), u = new Date(0); u.setUTCFullYear(c.y, c.mo - 1, c.d);
    return dateFormat(locale, { ...(c.y === new Date().getFullYear() ? { weekday: 'short' } : { year: 'numeric' }), month: 'short', day: 'numeric', timeZone: 'UTC' }).format(u);
  };
  /* (the space keeps the two apart in the tab's name) */
  const chosen = (key: 'date' | 'time', text: string | null) => (
    <span className="sg-picker-sheet__tab"><span lang={fb(t, key) ?? locale}>{t[key]}</span>{' '}<b lang={(text === null ? fb(words.date, 'placeholder') : undefined) ?? locale}>{text ?? words.date.placeholder}</b></span>
  );
  const layout = wide ? 'side' : 'tabs';
  const ok = committable(d);

  return (
    <>
      <div className={cx('sg-field', className)} style={style} lang={localeProp} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
        {label && <span ref={labelEl} id={n.labelId} className="sg-field__label" lang={labelLang}>{label}</span>}
        {n.own !== null && <span id={n.nameId} hidden lang={n.ownLang}>{n.own}</span>}
        <button ref={triggerRef} {...rest} id={fid} type="button" form={form} className="sg-select" disabled={disabled}
          aria-haspopup="dialog" aria-expanded={open} aria-labelledby={n.button}
          aria-invalid={invalid || undefined} aria-describedby={cx(describedBy, appDescribedBy) || undefined}
          onClick={chain(onClick, () => { if (open) leave(); else { at.decide(trigger.current, mounted); start(); setWide(roomy()); setPane('date'); setOpen(true); } })}>
          <span className="sg-select__value" id={n.valueId}>{shown ? <span className="sg-time-value">{fmt(shown)}</span> : <span className="sg-select__placeholder" lang={placeholder == null ? fb(t, 'placeholder') : undefined}>{placeholder ?? t.placeholder}</span>}</span>
          <CalendarClockIcon />
        </button>
        {help && <span id={`${fid}-help`} className="sg-field__help" lang={!errorProp && missing !== undefined && !requiredMessage?.trim() ? fb(t, 'required') : undefined}>{help}</span>}
        {required && <span id={`${fid}-req`} hidden lang={fb(words, 'required')}>{words.required}</span>}
      </div>
      {/* a disabled field submits nothing, as a disabled native control */}
      {name && <input type="hidden" name={name} form={form} value={vs ?? ''} disabled={disabled} />}
      {formNodes}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={mergeRefs(panel, lightRef)} role="dialog" aria-modal="false" {...names.attrs} tabIndex={-1} className={cx('sg-datetimepicker-panel', glassClass('strong'))} data-layout={layout} onKeyDown={onPanelTab}>
            <div data-sg-content {...names.content}>
              {/* the wheels land before their tab is hidden: hidden, they have no place to read */}
              {layout === 'tabs'
                ? <Tabs className="sg-datetimepicker-panel__tabs" variant="pill" keepMounted value={pane} onChange={(x) => { flush(); setPane(x); }} aria-label={t.choose} lang={fb(t, 'date')}
                    items={[{ value: 'date', label: t.date, content: calendar }, { value: 'time', label: t.time, content: wheels }]} />
                : <div className="sg-datetimepicker-panel__parts">{calendar}{wheels}</div>}
              <div className="sg-timepicker-panel__actions">
                {offersClear && <PickerClear words={words} locale={locale} can={canClear} onClick={clear} />}
                <Button size="sm" variant="plain" onClick={cancel} lang={fb(words, 'cancel')}>{L.labels.cancel}</Button>
                <Button size="sm" variant="tinted" onClick={take} disabled={!ok} lang={fb(words.time, 'done')}>{L.labels.done}</Button>
              </div>
            </div>
          </div>
        </Portal>
      )}
      {at.sheet && (
        <PickerSheet open={open} onCancel={cancel} onDone={take} canDone={ok} names={names} lang={localeProp} words={words} locale={locale} first={DATE_STOP} at={at}>
          {/* each tab says what is chosen under its name, so the time shows while the day is picked and the other way round */}
          <Tabs className="sg-picker-sheet__tabs" variant="pill" keepMounted value={pane} onChange={(x) => { flush(); setPane(x); }} aria-label={t.choose} lang={fb(t, 'choose')}
            items={[{ value: 'date', label: chosen('date', d.day === null ? null : dayText(d.day)), content: calendar }, { value: 'time', label: chosen('time', L.format(h, mi)), content: wheels }]} />
          {offersClear && <PickerClear row words={words} locale={locale} can={canClear} onClick={clear} />}
        </PickerSheet>
      )}
    </>
  );
});
