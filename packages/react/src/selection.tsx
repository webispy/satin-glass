/* Checkbox, Radio / RadioGroup, ChoiceList (0.2). Checkbox and Radio wrap a real <input> so forms, keyboard and
   assistive technology work natively; the box, tick and dot are drawn by CSS (selection.css). */
import {
  forwardRef, useContext, useEffect, useMemo, useRef,
  type CSSProperties, type FieldsetHTMLAttributes, type HTMLAttributes, type InputHTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode, type Ref, type RefObject,
} from 'react';
import { createContext } from './context';
import { chain, cx, mergeRefs, useMergedRefs, useControllable, type UseList, useIsoLayoutEffect, useResettable, useStableId } from './utils';
import { useFormField } from './form-field';
import { blank, devWarn, untitled } from './dev-warning';
import { CheckIcon } from './icons';
import { BadgeSlot, shownSlot } from './badge-slot';
import { activeIn } from '@satin-glass/core';

/* What names a Checkbox's or a Radio's input: the app's aria-labelledby, then its aria-label, then the label's text alone
   (blank ones count as absent). The <label> around it would name it by all the text in it, the description too, which is
   its description already; so with both, the input points to the label's text. With a description and no name the <label>
   still names it, by the description: better than no name, and said in development, unless the app has a <label> of its
   own for it */
function useChoiceName(component: string, box: RefObject<HTMLElement | null>, id: string, label: ReactNode, description: ReactNode, labelledBy: string | undefined, ariaLabel: string | undefined) {
  const own = blank(labelledBy) && blank(ariaLabel), nameless = own && !untitled(description) && untitled(label);
  const seen = useRef(false);
  useEffect(() => {
    /* asked here, and not of DEV, which no bundler works out as it builds: a production bundle leaves the words out.
       Loaded with no bundler at all, there is no `process` to ask, and this one is not said */
    try {
      if (process.env.NODE_ENV !== 'production' && nameless && (box.current?.querySelector('input')?.labels?.length ?? 1) <= 1) devWarn(seen, component, 'no name', 'it has a `description` and no name of its own, so the description is read as its name: give it a `label`, or an `aria-label`');
    } catch { /* no bundler */ }
  }, [nameless]);
  return {
    'aria-labelledby': blank(labelledBy) ? (own && !untitled(label) && shownSlot(description) ? `${id}-l` : undefined) : labelledBy,
    'aria-label': blank(ariaLabel) ? undefined : ariaLabel,
  };
}

/* ================================================================================================ Checkbox */
export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'onChange' | 'checked' | 'defaultChecked'> & {
  checked?: boolean;
  defaultChecked?: boolean;
  /** shows a dash; the checked value is unchanged (e.g. "select all" with some selected) */
  indeterminate?: boolean;
  onChange?: (checked: boolean) => void;
  /** the text beside the box; a click on it toggles the box, and it alone names the checkbox (an `aria-labelledby` or
      `aria-label` of the app's takes its place) */
  label?: ReactNode;
  /** a smaller line under the label, read as the checkbox's description, not as part of its name: a checkbox with a
      description and no `label` needs an `aria-label` */
  description?: ReactNode;
};

export const Checkbox = /* @__PURE__ */ forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ checked, defaultChecked = false, indeterminate = false, onChange, label, description, className, style, disabled, id, 'aria-describedby': describedBy, 'aria-labelledby': labelledBy, 'aria-label': ariaLabel, ...rest }, ref) {
  const [on, setOn, reset] = useResettable(checked, defaultChecked, onChange);
  const input = useRef<HTMLInputElement>(null);
  /* a reset of its form puts `defaultChecked` back (controlled: the app's `checked` again) without calling
     `onChange`, as the choice fields do; the native `required` stays the browser's */
  useFormField({ control: input, filled: true, message: '', onReset: reset });
  const auto = useStableId('sg-check');
  const iid = id ?? auto;
  /* a click clears the DOM's indeterminate; put it back after every render and on change, so an app that keeps it
     (a partly selected group) keeps the dash */
  useEffect(() => { if (input.current) input.current.indeterminate = indeterminate; });
  const forwarded = useMergedRefs(ref, input);
  const box = useRef<HTMLLabelElement>(null), name = useChoiceName('Checkbox', box, iid, label, description, labelledBy, ariaLabel);
  return (
    <label ref={box} className={cx('sg-check', className)} style={style} data-disabled={disabled || undefined}>
      <input ref={forwarded} id={iid} type="checkbox" className="sg-check__input" checked={on} disabled={disabled}
        aria-describedby={cx(describedBy, shownSlot(description) ? `${iid}-d` : undefined) || undefined} onChange={(e) => { e.currentTarget.indeterminate = indeterminate; setOn(e.currentTarget.checked); }} {...rest} {...name} />
      <span className="sg-check__box" aria-hidden="true">
        <svg className="sg-check__mark" viewBox="0 0 16 16"><path className="sg-check__tick" d="M3.5 8.4l3 3 6-6.6" /><path className="sg-check__dash" d="M4 8h8" /></svg>
      </span>
      {(shownSlot(label) || shownSlot(description)) && (
        <span className="sg-check__text">
          {shownSlot(label) && <span id={name['aria-labelledby'] === `${iid}-l` ? `${iid}-l` : undefined}>{label}</span>}
          {shownSlot(description) && <span id={`${iid}-d`} className="sg-check__desc">{description}</span>}
        </span>
      )}
    </label>
  );
});

/* ================================================================================================ Radio */
type RadioCtx = { name: string; value: string | undefined; set: (v: string) => void; disabled?: boolean };
const RadioContext = /* @__PURE__ */ createContext<RadioCtx | null>(null);

export type RadioGroupProps = Omit<FieldsetHTMLAttributes<HTMLFieldSetElement>, 'children' | 'onChange' | 'defaultValue' | 'name'> & {
  value?: string; defaultValue?: string; onChange?: (value: string) => void;
  /** the radios' shared name, submitted with forms (default: a generated one) */
  name?: string;
  /** the id of a form the fieldset belongs to. The radios are submitted and reset with their own form: for a group
      outside its form, give each Radio the `form` as well */
  form?: string;
  /** the group's visible title (a legend); it names the group */
  label?: ReactNode;
  disabled?: boolean;
  /** stacks the radios (default) or puts them in a row */
  direction?: 'column' | 'row';
  children: ReactNode;
  /** the group's accessible name. With `label`, it takes the place of the name the legend gives (the legend stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start */
  'aria-label'?: string;
};
/** Native radios with one name: arrow keys move and select, Tab enters at the checked one. */
export const RadioGroup = /* @__PURE__ */ forwardRef<HTMLFieldSetElement, RadioGroupProps>(function RadioGroup({ value, defaultValue, onChange, name, label, disabled, direction = 'column', children, className, 'aria-label': ariaLabel, ...rest }, ref) {
  const [v, setV, reset] = useResettable<string | undefined>(value, defaultValue, onChange as (v: string | undefined) => void);
  const auto = useStableId('sg-radio');
  /* a reset of its form puts `defaultValue` back (controlled: the app's `value` again) without calling `onChange`.
     The group's form is its first radio's (the radios' `form`, or the form around them), not the fieldset's: that
     radio is what the hook marks. Radios of one group split between forms are not supported */
  const set = useRef<HTMLFieldSetElement>(null);
  const first = useRef<HTMLInputElement | null>(null);
  const setRef = useMemo(() => mergeRefs(ref, set), [ref]);
  /* before the hook's own layout effect reads it; the radios, being children, are in place by then */
  useIsoLayoutEffect(() => { first.current = set.current?.querySelector<HTMLInputElement>('input[type="radio"]') ?? null; });
  useFormField({ control: first, filled: true, message: '', onReset: reset });
  return (
    <RadioContext.Provider value={{ name: name ?? auto, value: v, set: (x) => setV(x), disabled }}>
      <fieldset ref={setRef} {...rest} className={cx('sg-radio-group', direction === 'row' && 'sg-radio-group--row', className)} aria-label={ariaLabel?.trim() ? ariaLabel : undefined} disabled={disabled}>
        {label && <legend className="sg-radio-group__legend">{label}</legend>}
        {children}
      </fieldset>
    </RadioContext.Provider>
  );
});

export type RadioProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'size' | 'name' | 'value' | 'checked' | 'onChange'> & {
  /** what the group's `value` becomes when this radio is chosen; submitted with forms */
  value: string;
  /** the text beside the circle; a click on it selects the radio, and it alone names the radio (an `aria-labelledby` or
      `aria-label` of the app's takes its place) */
  label?: ReactNode;
  /** a smaller line under the label, read as the radio's description, not as part of its name: a radio with a
      description and no `label` needs an `aria-label` */
  description?: ReactNode;
};
export const Radio = /* @__PURE__ */ forwardRef<HTMLInputElement, RadioProps>(function Radio({ value, label, description, className, style, disabled, id, 'aria-describedby': describedBy, 'aria-labelledby': labelledBy, 'aria-label': ariaLabel, ...rest }, ref) {
  const ctx = useContext(RadioContext);
  if (!ctx) throw new Error('Radio must be inside a RadioGroup');
  const auto = useStableId('sg-radio-i');
  const iid = id ?? auto;
  const off = disabled || ctx.disabled;
  const box = useRef<HTMLLabelElement>(null), name = useChoiceName('Radio', box, iid, label, description, labelledBy, ariaLabel);
  return (
    <label ref={box} className={cx('sg-check', 'sg-check--radio', className)} style={style} data-disabled={off || undefined}>
      <input ref={ref} id={iid} type="radio" className="sg-check__input" name={ctx.name} value={value} checked={ctx.value === value} disabled={off}
        aria-describedby={cx(describedBy, shownSlot(description) ? `${iid}-d` : undefined) || undefined} onChange={() => ctx.set(value)} {...rest} {...name} />
      <span className="sg-check__box" aria-hidden="true"><span className="sg-check__dot" /></span>
      {(shownSlot(label) || shownSlot(description)) && (
        <span className="sg-check__text">
          {shownSlot(label) && <span id={name['aria-labelledby'] === `${iid}-l` ? `${iid}-l` : undefined}>{label}</span>}
          {shownSlot(description) && <span id={`${iid}-d`} className="sg-check__desc">{description}</span>}
        </span>
      )}
    </label>
  );
});

/* ================================================================================================ ChoiceList */
/** one row of a ChoiceList (its `options`) */
export type ChoiceOption<T extends string = string> = {
  /** the value this option stands for: what `value` and `onChange` carry when it is chosen */
  value: T;
  /** the row's title; it alone names the option */
  label: ReactNode;
  /** a second, smaller line under the title, read as the option's description */
  description?: ReactNode;
  /** an icon in a coloured tile at the start of the row, or plain with `plainIcon`; 18 px unless the CSS variable
      `--sg-list-leading-icon-size` is set on the list or around it, as for ListItem's `leading` */
  icon?: ReactNode;
  /** the icon tile's colour, any CSS colour (default: the accent) */
  tileColor?: string;
  /** the icon without a tile, in the accent colour (`tileColor` is then ignored) */
  plainIcon?: boolean;
  /** short detail text or a Badge at the end of the row, before the check mark ("12 min", "Coming soon"); read
      after `description` as the option's description, not its name. It keeps its width while the title and the
      description truncate, so keep it short in every language. It sits inside the option's button, so it must not
      contain a control */
  trailing?: ReactNode;
  /** shown, but cannot be chosen; Tab and the arrow keys pass it by */
  disabled?: boolean;
};
type ChoiceBase<T extends string> = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue'> & {
  /** the options, in reading order */
  options: readonly ChoiceOption<T>[];
  /** the largest number of columns the options flow into, row by row (the first row holds the first options); fewer
      where the list is narrow, each column at least as wide as the CSS variable `--sg-choice-min-width` (default
      160 px), down to one (which may be narrower). `columns={options.length}` fits as many as there is room for. A value
      that is not a positive whole number counts as 1 (default 1, a single column) */
  columns?: number;
  /** 'compact' rows are at least 36 px tall with a 15 px title, as in a compact List (default 'regular': at least
      52 px tall with a 16 px title); an icon or a description makes a row taller */
  density?: 'regular' | 'compact';
  /** 'grouped' (default): one rounded card, the options divided by hairlines; 'cells': each option its own rounded
      cell, 8 px apart, in one column or several. The gap counts in the fit: with the default minimum width, two cells
      a row need 328 px and three 496 px. Either way a check mark alone shows what is chosen */
  variant?: 'grouped' | 'cells';
};
export type ChoiceListProps<T extends string = string> =
  | (ChoiceBase<T> & {
      /** several can be chosen (checkboxes, and the value is an array); otherwise one (a radiogroup) */
      multiple?: false; value?: T; defaultValue?: T; onChange?: (value: T) => void })
  | (ChoiceBase<T> & {
      /** several can be chosen (checkboxes, and the value is an array); otherwise one (a radiogroup) */
      multiple: true; value?: readonly T[]; defaultValue?: readonly T[]; onChange?: (value: T[]) => void });

/** Rows of a grouped list are the options; a check mark marks the chosen ones (settings-style). Single choice is a
    radiogroup (arrow keys move and select), multiple choice a group of checkboxes (arrow keys move, Space toggles). */
export const ChoiceList = /* @__PURE__ */ forwardRef(function ChoiceList<T extends string = string>(props: ChoiceListProps<T>, ref: Ref<HTMLDivElement>) {
  /* the value options are read from `props` (by `multiple`); the rest goes to the root */
  const { options, columns: columnsProp, density = 'regular', variant = 'grouped', className, style, multiple: _multiple, value: _value, defaultValue: _defaultValue, onChange: _onChange, onKeyDown, ...rest } = props as ChoiceBase<T> & { multiple?: boolean; value?: unknown; defaultValue?: unknown; onChange?: unknown; role?: string };
  const multiple = props.multiple === true;
  const columns = Number.isInteger(columnsProp) && columnsProp! >= 1 ? columnsProp! : 1;
  const [single, setSingle] = useControllable<T | undefined>(!multiple ? props.value : undefined, !multiple ? props.defaultValue : undefined, !multiple ? (props.onChange as (v: T | undefined) => void) : undefined);
  const [many, setMany] = (useControllable as UseList)<T>(multiple ? props.value : undefined, multiple ? props.defaultValue ?? [] : [], multiple ? (props.onChange as (v: T[]) => void) : undefined);
  const isOn = (v: T) => (multiple ? many.includes(v) : single === v);
  const pick = (o: ChoiceOption<T>) => {
    if (o.disabled) return;
    if (multiple) setMany(many.includes(o.value) ? many.filter((x) => x !== o.value) : [...many, o.value]);
    else setSingle(o.value);
  };
  const enabled = options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0);
  const current = !multiple ? options.findIndex((o) => o.value === single) : -1;
  const tabStop = current >= 0 && !options[current].disabled ? current : enabled[0];
  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-sg-choice]'));
    const at = rows.indexOf(activeIn(e.currentTarget) as HTMLElement);   /* its own root: in a shadow root, document.activeElement is the host */
    /* every arrow moves in reading order, in one column or several (Down from the first option goes to the second,
       beside it); right to left, the left and right arrows swap (the next option is to the left), as in
       SegmentedControl, ChipGroup and Tabs */
    const side = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    const dir = side ? (getComputedStyle(e.currentTarget).direction === 'rtl' ? -side : side) : e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    let next = -1;
    if (dir) {
      const pos = enabled.indexOf(at);
      next = enabled[(pos + dir + enabled.length) % enabled.length];
    } else if (e.key === 'Home') next = enabled[0];
    else if (e.key === 'End') next = enabled[enabled.length - 1];
    if (next < 0 || next === undefined) return;
    e.preventDefault();
    rows[next]?.focus();
    if (!multiple) pick(options[next]);   /* radio semantics: moving selects */
  };
  /* the title alone names an option; the description line and the trailing slot describe it, so a figure or a
     "coming soon" at the end is not repeated as part of the name on every arrow-key move. Ids from useId (the
     same on the server and in the hydrating browser) and the row's place */
  const ids = useStableId('sg-choice');
  return (
    <div ref={ref} {...rest} role={multiple ? 'group' : 'radiogroup'}
      className={cx('sg-list', 'sg-choice-list', density === 'compact' && 'sg-list--compact', columns > 1 && 'sg-choice-list--columns', variant === 'cells' && 'sg-choice-list--cells', className)}
      style={columns > 1 ? ({ '--_cols': columns, ...style } as CSSProperties) : style} onKeyDown={chain(onKeyDown, onKey)}>
      {options.map((o, i) => {
        const id = `${ids}-${i}`;
        const hasDescription = shownSlot(o.description), hasTrailing = shownSlot(o.trailing);
        const described = [hasDescription && `${id}-d`, hasTrailing && `${id}-t`].filter(Boolean).join(' ') || undefined;
        return (
          <div key={o.value} className="sg-list-row" data-has-leading={o.icon ? true : undefined}>
            <button type="button" data-sg-choice role={multiple ? 'checkbox' : 'radio'} aria-checked={isOn(o.value)} aria-disabled={o.disabled || undefined}
              aria-labelledby={`${id}-l`} aria-describedby={described}
              tabIndex={multiple ? (o.disabled ? -1 : 0) : i === tabStop ? 0 : -1}
              className="sg-list-item sg-list-item--action sg-choice" onClick={() => pick(o)}>
              {o.icon && <span className={cx('sg-list-item__leading', o.plainIcon && 'sg-list-item__leading--plain')} style={o.tileColor && !o.plainIcon ? ({ '--_tile': o.tileColor } as CSSProperties) : undefined} aria-hidden="true">{o.icon}</span>}
              <span className="sg-list-item__text">
                <span id={`${id}-l`} className="sg-list-item__title">{o.label}</span>
                {hasDescription && <span id={`${id}-d`} className="sg-list-item__subtitle">{o.description}</span>}
              </span>
              {/* the slot's history is kept for every row, so a Badge arriving in an empty slot pops */}
              <BadgeSlot content={hasTrailing ? o.trailing : null}>
                {hasTrailing && <span id={`${id}-t`} className="sg-list-item__trailing">{o.trailing}</span>}
              </BadgeSlot>
              <CheckIcon className="sg-choice__check" />
            </button>
          </div>
        );
      })}
    </div>
  );
}) as {
  /* several values, on their own first: read against the one-value form too, a `value` list would be taken for a T, and
     T be the chosen values rather than every option's */
  <T extends string = string>(p: Extract<ChoiceListProps<T>, { multiple: true }> & { ref?: Ref<HTMLDivElement> }): ReactElement;
  <T extends string = string>(p: ChoiceListProps<T> & { ref?: Ref<HTMLDivElement> }): ReactElement;
};
