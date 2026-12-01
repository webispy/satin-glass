/* Code (#10): a short piece of code in a sentence: the monospace font at 0.9em of the text around it, on a faint
   fill, its colour the surrounding text's (so it stays a link's or a warning's colour inside one). */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from './utils';

export type CodeProps = HTMLAttributes<HTMLElement> & {
  /** the code */
  children?: ReactNode;
};

/** Code in a sentence: the monospace font at 0.9 of the text around it, on a faint fill, in the surrounding colour. */
export const Code = /* @__PURE__ */ forwardRef<HTMLElement, CodeProps>(function Code({ className, ...rest }, ref) {
  return <code ref={ref} className={cx('sg-code', className)} {...rest} />;
});
