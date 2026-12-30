import {
  cloneElement, forwardRef, isValidElement, useMemo, useRef, useState, type ButtonHTMLAttributes, type HTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode,
  type Ref,
} from 'react';
import { useFormField } from './form-field';
import { cx, dataAttrs, type DataAttributes, mergeRefs, tabStop, useStableId } from './utils';
import { useMessages, useWordLang } from './messages';
import { CloseIcon } from './icons';

export type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & {
  /** set (true or false) to make a toggle chip (aria-pressed); leave unset for an action chip */
  selected?: boolean;
  /** called with the opposite of `selected` on a click (a toggle chip is always controlled) */
  onSelectedChange?: (v: boolean) => void;
  /** an icon before the text */
  icon?: ReactNode;
  /** makes an input chip with a remove button, named "Remove {text}"; the chip itself is then not a button, so
      `selected` and `onClick` do not apply; `ref` and the other attributes go to the chip, and `disabled` to its
      remove button */
  onRemove?: () => void;
};
/* the ref is the chip's root: the button, or with `onRemove` the group around the label and the remove button */
export const Chip = /* @__PURE__ */ forwardRef<HTMLElement, ChipProps>(function Chip({ selected, onSelectedChange, icon, onRemove, className, children, onClick, style, ...rest }, ref) {
  const toggle = selected !== undefined;
  const m = useMessages();
  if (onRemove) {
    /* an input chip: a group with a label and its own remove button (a button may not contain another button) */
    const name = typeof children === 'string' ? children : undefined;
    const { disabled, ...attrs } = rest;
    return (
      <span ref={ref} role="group" aria-label={name} className={cx('sg-chip', 'sg-chip--removable', className)} style={style} data-disabled={disabled || undefined} {...(attrs as HTMLAttributes<HTMLSpanElement>)}>
        {icon}<span className="sg-chip__label">{children}</span>
        <button type="button" className="sg-chip__remove" aria-label={m.remove(name)} onClick={onRemove} disabled={disabled}><CloseIcon width={14} height={14} /></button>
      </span>
    );
  }
  return (
    <button ref={ref as React.Ref<HTMLButtonElement>} type="button" aria-pressed={toggle ? selected : undefined} className={cx('sg-chip', className)} style={style}
      onClick={(e) => { onClick?.(e); if (toggle && !e.defaultPrevented) onSelectedChange?.(!selected); }} {...rest}>
      {icon}<span className="sg-chip__label">{children}</span>
    </button>
  );
});

/** one of a ChipGroup's choices */
export type ChipOption<T extends string = string> = {
  /** `data-*` attributes for the option's chip (its radio button), such as a test's hook */
  dataAttributes?: DataAttributes;
  /** what the group's value becomes when this chip is chosen; submitted with forms */
  value: T;
  /** the chip's text; it names the chip */
  label: ReactNode;
  /** a decorative icon before the text */
  icon?: ReactNode;
  /** shown, but cannot be chosen and is skipped by the arrow keys */
  disabled?: boolean;
};
export type ChipGroupProps<T extends string = string> = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue' | 'tabIndex'> & {
  /** the choices, in order, with unique values */
  options: readonly ChipOption<T>[];
  /** the group's visible title, above the chips; it names the group */
  label?: ReactNode;
  /** the chosen value; `null` for none (controlled), left out for the group to keep its own */
  value?: T | null;
  /** the initial value when the group keeps its own (default: none) */
  defaultValue?: T;
  /** called with the value a click or key chooses, once, and only when it differs from the current value */
  onChange?: (value: T) => void;
  /** submitted with forms as `name=value` while a chip is chosen (and neither it nor the group is disabled) */
  name?: string;
  /** the form will not submit while no chip is chosen: the group then shows `requiredMessage` under the chips, until
      one is chosen or the form is reset. A group with no chip that can be chosen is not checked */
  required?: boolean;
  /** what a required group with no chip chosen says when its form is submitted (default "Choose an option";
      "항목을 선택하세요" in Korean, from the ThemeProvider's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a group outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  /** every chip is shown but cannot be newly chosen, with the chosen one kept; the group takes no focus */
  disabled?: boolean;
};
/** Chips that choose one of many, wrapping across lines: a radio group with one tab stop (the chosen chip, or the
    first when none is), where the arrow keys move and choose (←/→ follow the writing direction; ↑/↓ go back and
    forward in order) and Space or Enter chooses the focused chip. Choosing the chosen chip again keeps it. Give it a
    name: `label`, `aria-label` or `aria-labelledby`. A value not in `options` (one hidden by a filter, say) leaves no
    chip chosen and is kept. */
export const ChipGroup = /* @__PURE__ */ forwardRef(function ChipGroup<T extends string = string>({ options, label, value, defaultValue, onChange, name, required, requiredMessage, form, disabled, className, onKeyDown, ...props }: ChipGroupProps<T>, ref: Ref<HTMLDivElement>) {
  /* the group is never a tab stop of its own (its chips are), whatever a caller the type does not check passes */
  const { tabIndex: _tab, ...rest } = props as typeof props & { tabIndex?: number };
  const controlled = value !== undefined;
  const [inner, setInner] = useState<T | null>(defaultValue ?? null);
  const current = controlled ? value : inner;
  const root = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => mergeRefs(ref, root), [ref]);
  const captionId = useStableId('sg-chip-group');
  const off = (i: number) => !!disabled || !!options[i]?.disabled;
  const at = options.findIndex((o) => o.value === current);
  const stop = disabled ? -1 : tabStop(at, options.length, off);
  const choose = (i: number) => {
    const o = options[i];
    if (!o || off(i) || o.value === current) return;
    if (!controlled) setInner(o.value);
    onChange?.(o.value);
  };
  const chosen = at >= 0 && !off(at) ? options[at] : undefined;
  const m = useMessages(), wordLang = useWordLang();
  const errorId = useStableId('sg-chip-group-e');
  /* the form it belongs to is told by a hidden <output> (it takes `form`), there with or without chips */
  const owner = useRef<HTMLOutputElement>(null);
  const none = options.every((_, i) => off(i));
  /* a reset of the form it belongs to goes back to the default, unless the app cancelled it (controlled: the app's) */
  const { missing, nodes: formNodes } = useFormField({
    control: owner, required, form, disabled: disabled || none, filled: chosen !== undefined, message: requiredMessage?.trim() || m.chooseRequired,
    /* a failed submit focuses the group's tab stop (with no chip to choose, it is not checked: `none` above) */
    focus: () => root.current?.querySelector<HTMLButtonElement>('.sg-chip-group__chips > [role="radio"][tabindex="0"]')?.focus(),
    onReset: () => { if (!controlled) setInner(defaultValue ?? null); },
  });
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || disabled) return;
    const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in step) && e.key !== 'Home' && e.key !== 'End') return;
    const chips = [...(root.current?.querySelectorAll<HTMLElement>('.sg-chip-group__chips > [role="radio"]') ?? [])];
    const from = chips.indexOf(e.target as HTMLElement);
    if (from < 0) return;
    e.preventDefault();
    const n = options.length;
    let i = -1;
    if (e.key === 'Home' || e.key === 'End') {
      const dir = e.key === 'Home' ? 1 : -1;
      for (let k = 0, j = dir > 0 ? 0 : n - 1; k < n; k++, j += dir) if (!off(j)) { i = j; break; }
    } else {
      const rtl = (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && getComputedStyle(e.currentTarget).direction === 'rtl';
      const d = step[e.key] * (rtl ? -1 : 1);
      for (let k = 1; k <= n; k++) { const j = (((from + d * k) % n) + n) % n; if (!off(j)) { i = j; break; } }
    }
    if (i < 0) return;
    chips[i]?.focus();
    choose(i);
  };
  /* the name: the caller's aria-labelledby, then its aria-label, then the caption; blank ones count as absent */
  const by = rest['aria-labelledby']?.trim() ? rest['aria-labelledby'] : undefined;
  const named = by ?? (rest['aria-label']?.trim() ? undefined : label != null && label !== false ? captionId : undefined);
  return (
    <div ref={refs} className={cx('sg-chip-group', className)} {...rest} role="radiogroup"
      aria-label={rest['aria-label']?.trim() ? rest['aria-label'] : undefined} aria-labelledby={named} aria-disabled={disabled || undefined} onKeyDown={keys}
      aria-required={required ? true : rest['aria-required']} aria-invalid={missing ? true : rest['aria-invalid']}
      aria-describedby={cx(rest['aria-describedby'], missing && errorId) || undefined} data-invalid={missing ? true : (rest as { 'data-invalid'?: unknown })['data-invalid'] as boolean | undefined}>
      {label != null && label !== false && <span id={captionId} className="sg-chip-group__label">{label}</span>}
      <div className="sg-chip-group__chips">
        {options.map((o, i) => (
          <Chip {...dataAttrs(o.dataAttributes)} key={o.value} role="radio" aria-checked={o.value === current} tabIndex={i === stop ? 0 : -1} disabled={off(i)} onClick={() => choose(i)}
            icon={o.icon == null || o.icon === false ? undefined : isValidElement<{ 'aria-hidden'?: boolean }>(o.icon) ? cloneElement(o.icon, { 'aria-hidden': true }) : <span aria-hidden="true">{o.icon}</span>}>{o.label}</Chip>
        ))}
      </div>
      {missing && <span id={errorId} className="sg-chip-group__error" lang={requiredMessage?.trim() ? undefined : wordLang(undefined, m, 'chooseRequired')}>{missing}</span>}
      {name !== undefined && chosen && <input type="hidden" name={name} form={form} value={chosen.value} />}
      <output ref={owner} hidden form={form} />
      {formNodes}
    </div>
  );
}) as <T extends string = string>(p: ChipGroupProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;
