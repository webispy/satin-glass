import { forwardRef, useRef, type HTMLAttributes } from 'react';
import { drag } from '@satin-glass/core';
import { chain, cx, useMergedRefs, useControllable, useIsoLayoutEffect, useLatest } from './utils';
import { useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useMessages } from './messages';

export type PageControlProps = Omit<HTMLAttributes<HTMLDivElement>, 'onChange'> & {
  /** how many pages (one dot each) */
  count: number;
  /** the current page, from 0 (controlled; use with `onPageChange`). One out of range shows the nearest page */
  page?: number;
  /** the first page shown when uncontrolled, from 0 */
  defaultPage?: number;
  /** called with the new page, from 0, when the user changes it */
  onPageChange?: (page: number) => void;
  /** deprecated, the old name of `onPageChange`; where both are given, only that one is called
      @deprecated use `onPageChange` */
  onChange?: (p: number) => void;
  /** glass capsule behind the dots */
  glass?: boolean;
  /** white dots for use over photos and video; with `glass`, the capsule is clear glass */
  overMedia?: boolean;
  /** deprecated, the old name of `overMedia`, which wins where both are given
      @deprecated use `overMedia` */
  onMedia?: boolean;
  /** names the group and each dot ("{label} 2 of 5") for assistive technology (default "Page") */
  label?: string;
};
export const PageControl = /* @__PURE__ */ forwardRef<HTMLDivElement, PageControlProps>(function PageControl({ count: countProp, page, defaultPage = 0, onPageChange, onChange, glass, overMedia: overProp, onMedia, label: labelProp, className, tabIndex, ...rest }, ref) {
  const m = useMessages(), label = labelProp ?? m.page, overMedia = overProp ?? onMedia;
  const [given, setP] = useControllable(page, defaultPage, onPageChange ?? onChange);
  /* the page shown: the nearest there is, when `count` has fallen below the one given (kept for when it is back) */
  const count = Math.max(0, Math.floor(countProp) || 0), p = Math.max(0, Math.min(Math.round(given) || 0, count - 1));
  const el = useRef<HTMLDivElement>(null);
  const lightRef = useGlassLight(Boolean(glass));
  const pr = useLatest(p);
  const focused = useRef<Element | null>(null);   /* the dot in focus */
  /* scrub: slide along the dots to jump pages. Taken down in a layout effect (as Switch's drag), so a page hidden while
     the next one loads does not measure its hidden dots and change page */
  useIsoLayoutEffect(() => {
    const c = el.current;
    if (!c) return;
    return drag(c, {
      axis: 'x', threshold: 6,
      move: ({ x }) => {
        const dots = Array.from(c.querySelectorAll<HTMLElement>('.sg-pagecontrol__dot'));
        let best = 0, d = Infinity;
        dots.forEach((dt, i) => { const r = dt.getBoundingClientRect(), dd = Math.abs(x - (r.left + r.width / 2)); if (dd < d) { d = dd; best = i; } });
        if (best !== pr.current) setP(best);
      },
    });
  }, [setP]);
  /* the focus is on the current dot (a roving tab stop, as in a tab list), so a screen reader names the page each
     arrow key moves to ("Page 3 of 5", current). It moves once the page has changed: a page the app declines (a
     controlled `page` left as it was) keeps the focus where it is, and the dot it lands on already says it is current */
  useIsoLayoutEffect(() => {
    /* the focus as the control's own root sees it (a document, or a shadow root it is rendered in) */
    const c = el.current, at = (c?.getRootNode() as Document | ShadowRoot | undefined)?.activeElement;
    /* the dot in focus went with its page: the browser has put the focus on the body (in a shadow root, on nothing) */
    const gone = focused.current?.isConnected === false, lost = gone && (!at || at === at.ownerDocument.body);
    if (gone) focused.current = null;   /* said once: pages that come back later do not take the focus */
    if (!c || !(lost || (at && c.contains(at)))) return;
    c.querySelectorAll<HTMLElement>(':scope > .sg-pagecontrol__dot')[p]?.focus();
  }, [p, count]);
  const forwarded = useMergedRefs(ref, el, lightRef);
  return (
    <div ref={forwarded} role="group" aria-label={label} data-sg-nodrag=""
      className={cx('sg-pagecontrol', glass && cx('sg-pagecontrol--glass', glassClass(overMedia ? 'clear' : 'regular')), overMedia && 'sg-pagecontrol--on-media', className)}
      {...rest}
      /* noted before the app's own handlers, which may prevent what follows them */
      onFocus={(e) => { focused.current = e.target; rest.onFocus?.(e); }}
      onBlur={(e) => { focused.current = null; rest.onBlur?.(e); }}
      onKeyDown={chain(rest.onKeyDown, (e) => {
        /* the arrow towards the next dot as drawn: right to left, the row is mirrored */
        const ahead = e.key === 'ArrowRight' || e.key === 'ArrowLeft' ? (e.key === 'ArrowRight') === (getComputedStyle(e.currentTarget).direction !== 'rtl') : null;
        const next = ahead !== null ? p + (ahead ? 1 : -1) : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : -1;
        /* on one of this control's dots (not an element of another window's: an iframe the app renders into) */
        const on = e.target as HTMLElement;
        if (next < 0 || next >= count || on.parentElement !== e.currentTarget || !on.classList.contains('sg-pagecontrol__dot')) return;
        e.preventDefault();
        if (next !== p) setP(next);
      })}>
      {Array.from({ length: count }, (_, i) => (
        <button key={i} type="button" tabIndex={i === p ? tabIndex ?? 0 : -1} className="sg-pagecontrol__dot" aria-current={i === p ? 'true' : undefined} aria-label={m.pageOf(label, i + 1, count)} onClick={() => setP(i)} />
      ))}
    </div>
  );
});
