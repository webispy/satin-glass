/* Tag (0.3): a short, non-interactive status for table cells and cards ("배송 중", "재고 부족").
   Chips are what you press; a tag only says something. Colour backs up the words, never replaces them. Long text
   ends in an ellipsis within the space the tag is given, as in a chip, and the icon keeps its size; the full text
   stays in the DOM. */
import { forwardRef, type HTMLAttributes, type ReactNode } from 'react';
import { cx, type Tone } from './utils';

export type TagProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  children: ReactNode;
  /** the colour; it backs up the words and never carries the meaning alone */
  tone?: Tone;
  /** soft fill (default) or a hairline outline (quieter, for many tags side by side) */
  variant?: 'soft' | 'outline';
  /** a small icon before the text, 12 px unless the CSS variable `--sg-tag-icon-size` is set on the tag or around it
      (it inherits; a length above zero in px or rem; at most 16 px is advised, which leaves 3 px above and below it in
      the 22 px tag). An SVG is sized when it is the icon itself or the one SVG in a span; a composed icon (a span
      holding several SVGs) keeps its layers' own sizes */
  icon?: ReactNode;
};
export const Tag = /* @__PURE__ */ forwardRef<HTMLSpanElement, TagProps>(function Tag({ children, tone = 'neutral', variant = 'soft', icon, className, ...rest }, ref) {
  return <span ref={ref} className={cx('sg-tag', variant === 'outline' && 'sg-tag--outline', className)} data-tone={tone} {...rest}>{icon}<span className="sg-tag__label">{children}</span></span>;
});
