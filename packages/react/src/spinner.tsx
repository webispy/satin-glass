import { forwardRef, type CSSProperties, type SVGProps } from 'react';
import { cx } from './utils';
import { useMessages } from './messages';

/* a progressbar with no value: its role, the absent value attributes and its size variable are its own; the name
   comes from `label`, else an app's `aria-label`, else the built-in word */
export type SpinnerProps = Omit<SVGProps<SVGSVGElement>, 'role' | 'children' | 'ref' | 'aria-valuenow' | 'aria-valuemin' | 'aria-valuemax' | 'aria-valuetext'> & {
  /** diameter in px */
  size?: number;
  /** the accessible name (it is a progressbar with no value; default "Loading") */
  label?: string;
};
export const Spinner = /* @__PURE__ */ forwardRef<SVGSVGElement, SpinnerProps>(function Spinner({ size = 20, label, className, style, 'aria-label': ariaLabel, ...props }, ref) {
  const words = useMessages();
  /* a value from a caller the type does not check would make it a determinate progressbar: dropped */
  const { 'aria-valuenow': _now, 'aria-valuemin': _min, 'aria-valuemax': _max, 'aria-valuetext': _text, ...rest } = props as typeof props & Record<'aria-valuenow' | 'aria-valuemin' | 'aria-valuemax' | 'aria-valuetext', unknown>;
  return (
    <svg ref={ref} viewBox="0 0 24 24" {...rest} className={cx('sg-spinner', className)} role="progressbar" aria-label={label ?? ariaLabel ?? words.loading} style={{ ...style, '--_s': `${size}px` } as CSSProperties}>
      <circle className="sg-spinner__track" cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="9" strokeDasharray="18 100" />
    </svg>
  );
});
