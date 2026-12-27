/* ScrollArea (#582): a scroll area of the app's own with the scrollbar of the library's (#207), clear of the corners of the
   rounded surface it fills (design-language.md §9). The scrollbar is the browser's, coloured by CSS (foundation.css); the rim
   is CSS too (layout.css). Script does one thing: while there is something to scroll, the area is a tab stop, as the arrow
   keys scroll what has the focus (Safari makes no scroll area one by itself, Chrome only those with no control inside) */
import { forwardRef, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes } from 'react';
import { cx, mergeRefs, useIsoLayoutEffect } from './utils';

export type ScrollAreaProps = HTMLAttributes<HTMLDivElement> & {
  /** when its scrollbar shows: 'always' (as a table's or a code block's), or 'hover' (as a menu's or a sheet's), while the
      pointer is over the area (with `fill`, over the surface it fills) or the focus is inside it; on touch screens and in
      high contrast it always shows. An overlay scrollbar, as macOS draws for a trackpad, is still shown and hidden by the
      system (default 'always') */
  scrollbar?: 'always' | 'hover';
  /** the area fills the rounded surface it is a child of: it takes the room left by the other children of a `Card` (except an
      `interactive` card, which is one control) or of a `SplitView` pane, and stops short of the rounded corners it meets, so
      that they do not cut its scrollbar: at their usual radius of 16 px, by 6 px at each rounded end and 4 px at the sides.
      That comes off `padding`, so the content stays in place when `padding` is at least as large (4 px more leaves room for
      a focus ring). In a rounded frame of the app's own (a flex column), set the CSS variable `--sg-frame-radius` on the
      frame to its radius (default false) */
  fill?: boolean;
  /** the room between the area's edges and its content, on every side: a number is px, a string any CSS length
      (default 0) */
  padding?: number | string;
  /** the height above which it scrolls: a number is px, a string any CSS length. When left out, something
      around it must limit its height: `fill` in a card or a pane, or the app's own layout */
  maxHeight?: number | string;
};

const len = (v: number | string) => (typeof v === 'number' ? `${v}px` : v);

/** An app's own scroll area with the library's scrollbar, on both axes: whatever does not fit scrolls. While there is
    something to scroll it is a tab stop, so that the arrow keys can scroll it (a `tabIndex` given to it wins); give it an
    `aria-label` or `aria-labelledby` and it is a named region too. The class `sg-scroll` gives markup of the app's own the same look
    (`sg-scroll--hover` and `sg-scroll--fill` for the options, and the CSS variable `--sg-scroll-padding` for the padding). */
export const ScrollArea = /* @__PURE__ */ forwardRef<HTMLDivElement, ScrollAreaProps>(function ScrollArea({ scrollbar = 'always', fill, padding = 0, maxHeight, className, style, role, tabIndex, ...rest }, ref) {
  const el = useRef<HTMLDivElement>(null), refs = useMemo(() => mergeRefs(ref, el), [ref]);
  const [over, setOver] = useState(false);
  const own = tabIndex !== undefined;
  /* before the effects of what is around it: a Popover gives the focus to its first stop as it opens, and an area that scrolls is one */
  useIsoLayoutEffect(() => {
    const n = el.current;
    if (!n || own) return;
    const scrolls = () => n.scrollHeight > n.clientHeight + 1 || n.scrollWidth > n.clientWidth + 1;
    if (scrolls()) { n.tabIndex = 0; setOver(true); }
    if (typeof ResizeObserver === 'undefined') return;
    let frame = 0, quiet = 0;
    const soon = () => { frame ||= requestAnimationFrame(() => { frame = 0; setOver(scrolls()); }); };
    /* its own size, its children's, and what comes, goes, loads, is written, shown, hidden, opened or given a class in it. Styles, which a
       motion writes on every frame, a few times a second; and the end of a transition or an animation */
    const ro = new ResizeObserver(soon);
    ro.observe(n);
    for (const c of n.children) ro.observe(c);
    const mo = new MutationObserver((l) => {
      if (l.every((m) => m.attributeName === 'style')) { quiet ||= window.setTimeout(() => { quiet = 0; soon(); }, 200); return; }
      for (const m of l) if (m.target === n && m.type === 'childList') {
        m.removedNodes.forEach((c) => { if (c instanceof Element && c.parentNode !== n) ro.unobserve(c); });
        m.addedNodes.forEach((c) => { if (c instanceof Element && c.parentNode === n) ro.observe(c); });
      }
      soon();
    });
    mo.observe(n, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden', 'open', 'style'] });
    n.addEventListener('load', soon, true);   /* an image's size, which may grow past a box of a set size */
    const ends = ['transitionend', 'animationend'];
    for (const k of ends) n.addEventListener(k, soon);
    return () => { n.removeEventListener('load', soon, true); for (const k of ends) n.removeEventListener(k, soon); clearTimeout(quiet); cancelAnimationFrame(frame); ro.disconnect(); mo.disconnect(); };
  }, [own]);
  const named = !!(rest['aria-label'] || rest['aria-labelledby']);
  return (
    <div ref={refs} {...rest} role={role ?? (named ? 'region' : undefined)} tabIndex={tabIndex ?? (over ? 0 : undefined)}
      className={cx('sg-scroll', scrollbar === 'hover' && 'sg-scroll--hover', fill && 'sg-scroll--fill', className)}
      style={{ /* (always set, for browsers without @property, where it would inherit) */ ['--sg-scroll-padding' as string]: len(padding), ...(maxHeight !== undefined && { maxHeight }), ...style } as CSSProperties} />
  );
});
