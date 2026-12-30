import { forwardRef, useMemo, useRef, type HTMLAttributes, type ReactElement, type ReactNode, type Ref } from 'react';
import { chain, cx, dataAttrs, DEV, type DataAttributes, mergeRefs, tabStop, useResettable } from './utils';
import { useDevWarning } from './dev-warning';
import { useBridge } from './use-bridge';
import { usePressReset } from './press-reset';
import { named } from './icon-name';
import { rovingKeys } from './roving-keys';

/** one segment of a SegmentedControl (its `options`) */
export type SegmentOption<T extends string> = {
  /** `data-*` attributes for the option's radio button, such as a test's hook */
  dataAttributes?: DataAttributes;
  /** the value this option stands for: what `value` and `onChange` carry when it is chosen */
  value: T;
  /** the segment's text; with `iconOnly` it names the segment for assistive technology, and a string label is also
      its tooltip */
  label: ReactNode;
  /** an icon before the label (required on every option with `iconOnly`) */
  icon?: ReactNode;
  /** the segment cannot be chosen: a press, a drag and the arrow keys pass it by */
  disabled?: boolean;
};
export type SegmentedControlProps<T extends string> = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue' | 'aria-label' | 'children'> & {
  /** the segments, in order; without a value the first enabled one is selected. A `value` none of them has yet (they
      are still loading, say) shows the first as selected, and adds nothing to a form until its option is there */
  options: readonly SegmentOption<T>[];
  value?: T; defaultValue?: T; onChange?: (v: T) => void;
  /** 'sm' is shorter, for toolbars and card headers */
  size?: 'sm' | 'md';
  /** only the icons show (each option needs one); the labels still name the options for assistive technology, and a
      string label is also the option's tooltip, as an IconButton's label is */
  iconOnly?: boolean;
  /** no segment can be chosen, by a press, a drag or a key; the chosen one is kept, and the group takes no focus */
  disabled?: boolean;
  /** submitted with forms as `name=value`: the chosen option's value; nothing while the group or that option is
      disabled, or while no option has the `value`. An empty name counts as none */
  name?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a control outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
  /** the radio group's name; when visible text names the group, point to it with `aria-labelledby` instead (no
      built-in name) */
  'aria-label'?: string;
};

export const SegmentedControl = /* @__PURE__ */ forwardRef(function SegmentedControl<T extends string>({ options, value, defaultValue, onChange, size = 'md', iconOnly, disabled, name, form, className, ...rest }: SegmentedControlProps<T>, ref: Ref<HTMLDivElement>) {
  const [v, setV, reset] = useResettable<T | undefined>(value, defaultValue ?? options.find((o) => !o.disabled)?.value, onChange as (v: T | undefined) => void);
  const box = useRef<HTMLDivElement>(null), ind = useRef<HTMLSpanElement>(null);
  const refs = useMemo(() => mergeRefs(ref, box), [ref]);
  const mute = DEV && iconOnly && options.find(({ label: l, icon }) => (l === undefined || l === null || typeof l === 'boolean' || (typeof l === 'string' && !l.trim())) && !named(icon));
  useDevWarning('SegmentedControl', 'option without a label', !!mute && `the option "${mute.value}" has no name: with \`iconOnly\` its \`label\` is not shown, but is still read`);
  /* given no value, the first enabled option, one that comes or is enabled later too: drawn, focused and submitted alike */
  const index = Math.max(0, options.findIndex((o) => (v === undefined ? !o.disabled : o.value === v)));
  const off = (i: number) => !!disabled || !!options[i]?.disabled;
  /* its form element: what it submits, the form it belongs to, and whether a fieldset around it is disabled */
  const field = useRef<HTMLInputElement>(null);
  const barred = () => !!field.current?.matches(':disabled');
  const letGo = useBridge(box, ind, index, (i) => !off(i) && !barred() && setV(options[i].value), !disabled);
  /* a form's reset ends a press, a drag or a pan; the click its release brings chooses nothing */
  const settle = usePressReset(box, field, () => { letGo(); reset(); });
  const stop = tabStop(index, options.length, off);
  /* a value no option has is not replaced by the one drawn as chosen: what is saved would change unasked (#811) */
  const chosen = options[index] && !off(index) && (v === undefined || options[index].value === v) ? options[index] : undefined;
  return (
    /* the indicator is dragged across the segments: a surface that is swiped away (Drawer) leaves the drag to it */
    <div ref={refs} role="radiogroup" data-sg-nodrag={disabled ? undefined : ''} className={cx('sg-segmented', size === 'sm' && 'sg-segmented--sm', iconOnly && 'sg-segmented--icons', className)} {...rest}
      aria-disabled={disabled || rest['aria-disabled']}
      onKeyDown={chain(rest.onKeyDown, (e) => { if (!settle() && !barred()) rovingKeys(e, options.length, index, (i) => setV(options[i].value), off); })}>
      <span ref={ind} className="sg-segmented__indicator" aria-hidden="true" />
      {options.map((o, i) => (
        <button {...dataAttrs(o.dataAttributes)} key={o.value} type="button" role="radio" data-sg-item aria-checked={i === index} tabIndex={i === stop ? 0 : -1} disabled={off(i)} className="sg-segmented__item"
          onClick={(e) => { if (!e.defaultPrevented && !barred()) setV(o.value); }}
          title={iconOnly && typeof o.label === 'string' ? o.label : undefined}>
          {o.icon}{iconOnly ? <span className="sg-visually-hidden">{o.label}</span> : <span className="sg-segmented__label" data-label={typeof o.label === 'string' ? o.label : undefined}>{o.label}</span>}
        </button>
      ))}
      <input ref={field} type="hidden" name={(chosen && name) || undefined} form={form} value={chosen?.value ?? ''} disabled={disabled} />
    </div>
  );
}) as <T extends string>(p: SegmentedControlProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;
