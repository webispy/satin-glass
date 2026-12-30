import { forwardRef, useMemo, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { animate, fade, prefersReducedMotion, timing } from '@satin-glass/core';
import { BadgeSlotProvider, useBadgeSlot, useSlotHistory } from './badge-slot';
import { cx, mergeRefs, useClient, useIsoLayoutEffect } from './utils';

/* the text a badge shows: its text nodes, skipping elements that are not rendered or not visible (hidden, display:
   none, visibility: hidden), with white space collapsed as the browser shows it. A walk, not innerText, which would
   lay the page out; a badge holds a few nodes */
function renderedText(n: Node): string {
  const walk = (n: Node): string => {
    let out = '';
    for (const c of Array.from(n.childNodes)) {
      if (c.nodeType === 3) { if (getComputedStyle(n as Element).visibility !== 'hidden') out += (c as Text).data; }
      else if (c.nodeType === 1) {
        const e = c as HTMLElement;
        if (e.hidden || getComputedStyle(e).display === 'none') continue;
        out += walk(e);
      }
    }
    return out;
  };
  return walk(n).replace(/\s+/g, ' ').trim();
}
export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  /** the colour */
  tone?: 'danger' | 'accent' | 'neutral';
  /** a small dot without the content; it has no text, so name it with `label` or say what it means elsewhere */
  dot?: boolean;
  /** what the badge means, for assistive technology ("3 unread messages", "New"): it is then read as an image with
      this name in place of its text */
  label?: string;
  /** numbers above this show as "99+" */
  max?: number;
  /** whether the badge pops in when it mounts; read once, on mount, and only for that entrance (a change of the shown
      value still bumps). Left out, it pops only when it arrives in a slot that held nothing (null, undefined or a
      boolean, and for a SidebarItem's `count` or a ChoiceOption's `trailing` also ''; 0 is a value) at the host's
      previous commit: a BadgeAnchor's `badge`, a TabBar tab's or a Tabs item's `badge`, a ListItem's or a
      ChoiceOption's `trailing`, or a SidebarItem's `count`. So it stays still when it mounts with the page, a route
      change or a new row, and pops when it arrives while the user is looking. `true` pops on any mount in the browser
      (for a standalone badge you know has just arrived); `false` never pops. Server-rendered badges never pop as they
      hydrate. With reduced motion, that entrance is a short fade and value changes are immediate */
  appear?: boolean;
};
export const Badge = /* @__PURE__ */ forwardRef<HTMLSpanElement, BadgeProps>(function Badge({ children, tone = 'danger', dot, max = 99, label, appear, className, ...rest }, ref) {
  const shown = typeof children === 'number' && children > max ? `${max}+` : children;
  const el = useRef<HTMLSpanElement>(null);
  const slot = useBadgeSlot();
  const client = useClient();
  const entered = useRef(false);
  /* what the badge last showed, as read on the page: nothing for a dot, else its rendered text (so 1 and "1", or a
     new <b>2</b> with the same text, are the same, and hidden text does not count); null until it is first seen, and
     again while it is hidden */
  const seen = useRef<string | null>(null);
  /* arrives: pops in from 0.4× with one overshoot, once, decided on the first commit. Layout effects run inside out,
     so the host's slot still holds what it committed before this one. The guard keeps StrictMode's replay and a
     Suspense or Activity reveal (they run the effect again on the same badge) from popping it twice. A badge mounted
     inside a hidden Activity runs this first when it is shown; its host forgot its history when it was hidden (see
     useSlotHistory), so with `appear` left out it is shown still */
  useIsoLayoutEffect(() => {
    const b = el.current;
    if (entered.current || !b) return;
    entered.current = true;
    if (!client || !(appear ?? slot?.current === true)) return;   /* hydrating, or already there */
    if (prefersReducedMotion(b)) fade(b, 0, 1, timing.appear);
    else animate(b, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], 'bouncy');
  }, []);
  /* what shows changes ("99+" to "99+" does not): a short bump, none with reduced motion. Checked after each of
     the badge's own commits, and when its content changes without it (a stateful child), by a MutationObserver. It
     reads only refs and the page, so the observer can keep the first render's copy */
  const check = () => {
    const b = el.current;
    if (!b) return;
    /* a badge not drawn (display: none on it or above) shows nothing: a change there is not seen */
    for (let a: Element | null = b; a; a = a.parentElement) if (getComputedStyle(a).display === 'none') return;
    const now = b.classList.contains('sg-badge--dot') ? '' : renderedText(b);
    const was = seen.current;
    seen.current = now;
    if (was === null || was === now || prefersReducedMotion(b)) return;
    animate(b, [{ transform: 'scale(1.28)' }, { transform: 'scale(1)' }], 'bouncy');
  };
  useIsoLayoutEffect(check);
  /* hidden (Suspense, Activity) or gone, it stops watching and forgets: what changed meanwhile is not shown changing
     when it comes back */
  useIsoLayoutEffect(() => {
    const b = el.current;
    const watch = b && typeof MutationObserver !== 'undefined' ? new MutationObserver(check) : null;
    watch?.observe(b!, { childList: true, characterData: true, subtree: true, attributes: true });   /* any attribute: a child may show or hide text through its own state attribute and a CSS rule */
    return () => { watch?.disconnect(); seen.current = null; };
  }, []);
  /* a name needs a role: aria-label on a plain span is ignored */
  const name = label ?? rest['aria-label'];
  const refs = useMemo(() => mergeRefs(ref, el), [ref]);
  return <span ref={refs} role={name ? 'img' : undefined} className={cx('sg-badge', tone !== 'danger' && `sg-badge--${tone}`, dot && 'sg-badge--dot', className)} {...rest} aria-label={name}>{dot ? null : shown}</span>;
});
export type BadgeAnchorProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  /** a Badge, pinned to the top-right corner of the children; one that arrives here after the anchor showed none
      pops in (see Badge's `appear`). A 2 px ring in the colour under it separates it from what it marks: the page
      background, or a card's surface inside a Card; elsewhere set `--sg-badge-ring` on a container to its background
      colour */
  badge: ReactNode;
  children: ReactNode;
};
export const BadgeAnchor = /* @__PURE__ */ forwardRef<HTMLSpanElement, BadgeAnchorProps>(function BadgeAnchor({ badge, children, className, ...rest }, ref) {
  const history = useSlotHistory(badge);
  return <span ref={ref} {...rest} className={cx('sg-badge-anchor', className)}>{children}<BadgeSlotProvider value={history}>{badge}</BadgeSlotProvider></span>;
});
