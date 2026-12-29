/* The handful of glyphs the components draw themselves (own drawings: 24 grid, 2 px stroke, round caps).
   Apps bring their own icon set for everything else (e.g. lucide-react). Each takes an SVG's attributes and a ref to
   its SVG element. */
import { forwardRef, type SVGProps } from 'react';

/** What every icon takes: an SVG's attributes. */
export type IconProps = SVGProps<SVGSVGElement>;
const base = (p: IconProps): IconProps => ({ viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false, ...p });

export const CopyIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function CopyIcon(p, ref) { return <svg ref={ref} {...base(p)}><rect x="8.5" y="8.5" width="11" height="11" rx="2.5" /><path d="M15.5 8.5V6.75a2.25 2.25 0 0 0-2.25-2.25h-6.5A2.25 2.25 0 0 0 4.5 6.75v6.5a2.25 2.25 0 0 0 2.25 2.25H8.5" /></svg>; });
export const CheckIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function CheckIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>; });
export const ChevronRightIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function ChevronRightIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M9.5 6l6 6-6 6" /></svg>; });
export const ChevronDownIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function ChevronDownIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M6 9.5l6 6 6-6" /></svg>; });
export const ChevronLeftIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function ChevronLeftIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M14.5 6l-6 6 6 6" /></svg>; });
export const CloseIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function CloseIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>; });
export const PlusIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function PlusIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M12 5.5v13M5.5 12h13" /></svg>; });
export const MinusIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function MinusIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M5.5 12h13" /></svg>; });
export const SearchIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function SearchIcon(p, ref) { return <svg ref={ref} {...base(p)}><circle cx="11" cy="11" r="6.25" /><path d="M15.6 15.6L19.5 19.5" /></svg>; });
export const ClearIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function ClearIcon(p, ref) { return (
  <svg ref={ref} {...base({ ...p, stroke: 'none' })}>
    <circle cx="12" cy="12" r="9" fill="currentColor" />
    <path d="M9.2 9.2l5.6 5.6M14.8 9.2l-5.6 5.6" stroke="var(--sg-surface, #fff)" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
); });
/** A circle with an "i", for information. Default for `info` in Banner and Toast. */
export const InfoIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function InfoIcon(p, ref) { return <svg ref={ref} {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8h.01" /></svg>; });
/** A triangle with an exclamation mark, for caution. Default for `warning` in Banner. */
export const AlertIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function AlertIcon(p, ref) { return <svg ref={ref} {...base(p)}><path d="M12 4.5l8.5 15h-17z" /><path d="M12 10v4M12 17h.01" /></svg>; });
/** A circle with a tick, for something done. Default for `success` in Banner and Toast. */
export const SuccessIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function SuccessIcon(p, ref) { return <svg ref={ref} {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M8.3 12.3l2.6 2.6 4.8-5.2" /></svg>; });
/** A circle with an exclamation mark, for something that failed: an attachment that did not upload, a message that
    was not sent, or earlier messages that did not load. Default for `danger` in Banner and Toast. */
export const ErrorIcon = /* @__PURE__ */ forwardRef<SVGSVGElement, IconProps>(function ErrorIcon(p, ref) { return <svg ref={ref} {...base(p)}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5v5.5M12 16.5h.01" /></svg>; });
