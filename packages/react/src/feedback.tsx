/* Tooltip, Banner, EmptyState (0.3). */
import {
  cloneElement, forwardRef, isValidElement, useEffect, useMemo, useRef, useState,
  type CSSProperties, type HTMLAttributes, type ReactElement, type ReactNode, type Ref,
} from 'react';
import { animate, dirOf, easing, fade, focusables, place, prefersReducedMotion, pushLayer, type Placement, timing, holdsFocus, closestDeep, composedParent, containsDeep, deepActive, shadowRootsOf } from '@satin-glass/core';
import { cx, InTooltip, mergeRefs, refOf, useIsoLayoutEffect, useLatest, usePresence, useStableId } from './utils';
import { Portal } from './foundation';
import { useMessages, useWordLang } from './messages';
import { IconButton } from './controls';
import { AlertIcon, CloseIcon, ErrorIcon, InfoIcon, SuccessIcon } from './icons';
import { shownSlot } from './badge-slot';
import { play, animationsOf } from './waapi';

/* ================================================================================================ Tooltip */
/* scanning a toolbar: while a tooltip is open, or within 400 ms of one closing, the next one shows at once — and
   the one before closes at once, so two never overlap. (The open one counts too: it lingers 120 ms after the pointer
   leaves, so moving straight onto a neighbour would otherwise find nothing "just closed" and wait the full delay.) */
let warmUntil = 0;
let shown: (() => void) | null = null;
/* the one fading out, if any: the next one to open clears it at once (keyboard focus moves by blur, then focus, so the
   one before has already begun to fade when the next one opens) */
let fading: (() => void) | null = null;

export type TooltipProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'content' | 'id' | 'role'> & {
  /** the tooltip's text; it becomes the trigger's description (aria-describedby), so keep it short and not the only
      name an icon-only control has */
  content: ReactNode;
  /** the trigger: one element that takes a ref and pointer and focus handlers. An IconButton or TabBarAction here
      leaves out the `title` it would show its label in, so the browser's own tooltip does not appear beside this
      one; a `title` the app gives is kept */
  children: ReactElement;
  placement?: Placement;
  /** the wait in ms before it appears on hover (instant when another tooltip was just open) */
  delay?: number;
  /** shows no tooltip, without disabling the trigger. Setting it ends a wait to open and closes an open tooltip;
      once it is false or unset again, the tooltip opens only on a new hover or keyboard focus */
  disabled?: boolean;
};

/** A short label for a control, on hover and on keyboard focus. It describes the control (aria-describedby),
    stays open while the pointer moves onto it, closes on Escape, and never takes focus. Not for touch. */
export const Tooltip = /* @__PURE__ */ forwardRef<HTMLDivElement, TooltipProps>(function Tooltip({ content, children, placement = 'top', delay = 500, disabled, className, onPointerEnter: tipEnter, onPointerLeave: tipLeave, ...rest }, ref) {
  const [open, setOpen] = useState(false);
  /* `disabled` shows none, whenever it is set: one that is open, or opens late, is closed as it renders, before
     anything of it is committed (it leaves the trigger's description at once, and fades as any other close), and it
     stays closed once enabled again. As it renders, not in an effect: hidden by an Activity it still renders, with
     its effects taken down */
  if (disabled && open) setOpen(false);
  const off = useLatest(disabled);
  /* it fades out (110 ms, as the other overlays' quick exits) — except when the next tooltip takes over */
  const { mounted, closing, done } = usePresence(open);
  const instant = useRef(false);
  const myFade = useRef<(() => void) | null>(null);
  const trigger = useRef<HTMLElement | null>(null), tip = useRef<HTMLDivElement>(null);
  const tipRef = useMemo(() => mergeRefs(ref, tip), [ref]);
  const timer = useRef(0);
  /* the trigger last hovered or focused: what the tip opens by */
  const anchor = useRef<HTMLElement | null>(null);
  const id = useStableId('sg-tip');
  const wanted = useRef(open); wanted.current = open;
  /* taken down while open: set up again, it was already shown */
  const kept = useRef(false);
  /* `at`: the trigger as the event came, before the app's own handler ran: not another that took its place */
  const show = (now: boolean, at: HTMLElement | null) => {
    /* as committed now: the trigger's own handler, which runs first, may have disabled it (flushSync) */
    if (off.current || trigger.current !== at) return;
    anchor.current = at;
    clearTimeout(timer.current);
    if (now || shown || performance.now() < warmUntil) setOpen(true);
    else timer.current = window.setTimeout(() => { if (trigger.current === at) setOpen(true); }, delay);
  };
  const hide = (soon = true) => {
    clearTimeout(timer.current);
    if (soon) timer.current = window.setTimeout(() => setOpen(false), 120);   /* grace: time to move onto the tooltip */
    else setOpen(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  /* disabled: the wait to open ends too, so that it does not open once enabled again with no new hover or focus */
  /* and a close is queued behind an opening the timer has already asked for and React has not yet rendered (React 18
     can render `disabled` set and unset before it) */
  useIsoLayoutEffect(() => { if (disabled) { clearTimeout(timer.current); setOpen(false); } }, [disabled]);
  /* where the trigger was in the document when the tip was last put by it, for which placement, and both sizes then */
  const by = useRef({ x: 0, y: 0, side: placement, tip: '', trigger: '' });
  /* whether that trigger has had a box since the tip opened */
  const boxed = useRef(false);
  /* whether the trigger has been in sight since the tip opened */
  const inSight = useRef(false);
  const sizeOf = (e: HTMLElement) => `${e.offsetWidth} ${e.offsetHeight}`;
  const side = useLatest(placement);
  const put = (t: HTMLElement, a: HTMLElement) => {
    const r = a.getBoundingClientRect();
    const at = place({ width: t.offsetWidth, height: t.offsetHeight }, r, side.current, 6, 8, dirOf(a));
    t.style.left = `${at.x + scrollX}px`; t.style.top = `${at.y + scrollY}px`; t.dataset.side = at.side;
    by.current = { x: r.left + scrollX, y: r.top + scrollY, side: side.current, tip: sizeOf(t), trigger: sizeOf(a) };
    return at;
  };
  useIsoLayoutEffect(() => {
    const t = tip.current, a = trigger.current;
    if (!open || !mounted || !t || !a) return;   /* the tip mounts one render after open (it stays for its exit) */
    /* another trigger has taken the place of the one hovered or focused, in the commit that opened it */
    if (a !== anchor.current) { setOpen(false); return; }
    const at = put(t, a);
    inSight.current = boxed.current = false;
    const off = { top: [0, 4], bottom: [0, -4], left: [4, 0], right: [-4, 0] }[at.side];
    /* shown again still open (an Activity hid it): it stays, without appearing again (#104) */
    const again = kept.current; kept.current = false;
    if (!again) {
      animationsOf(t).forEach((x) => x.cancel());
      if (prefersReducedMotion(t)) fade(t, 0, 1, timing.appear);
      else animate(t, [{ opacity: 0, transform: `translate(${off[0]}px, ${off[1]}px)` }, { opacity: 1, transform: 'none' }], 'snappy');
    }
    const pop = pushLayer(() => setOpen(false), false, t);
    const close = () => { clearTimeout(timer.current); instant.current = true; setOpen(false); };
    if (shown) shown();
    /* another one's fade (this one's own, opened again as it faded, turns round instead: its fade is cancelled above) */
    if (fading && fading !== myFade.current) fading();
    shown = close;
    /* taken down while still open (an Activity hiding it, or unmounting) is not a close: shown again, it keeps its
       place; hidden (open false), it was closed, and shown again it is a new opening, above what came meanwhile */
    return () => { kept.current = wanted.current; if (wanted.current) pop.pause(true); pop(); if (shown === close) shown = null; warmUntil = performance.now() + 400; };
  }, [open && mounted]);
  /* while it is open it stays by its trigger (#603 R-154): put again, with no entrance, for another placement, another
     size of either (a label that changes as it is pressed) and another size of the window; carried with the trigger by
     a scroll, on the side it is on; and closed once either has taken the trigger out of sight */
  useIsoLayoutEffect(() => {
    const t = tip.current, a = trigger.current;
    if (!open || !mounted || !t || !a) return;
    /* removed (another may have taken its place) or hidden: there is nothing left to be a tooltip of */
    const lost = (r: DOMRect) => {
      if (a === anchor.current && a.isConnected && (r.width || r.height)) { boxed.current = true; return false; }
      if (boxed.current || a !== anchor.current) { clearTimeout(timer.current); setOpen(false); }
      return true;
    };
    const r0 = a.getBoundingClientRect();
    if (lost(r0) && (boxed.current || a !== anchor.current)) return;
    if (by.current.side !== placement) put(t, a);   /* as it opens, the effect above has put it */
    /* the areas that clip the trigger: none above an element fixed to the view, which they do not */
    const clipsIn = () => {
      const l: { n: Element; x: boolean; y: boolean }[] = [];
      for (let n: Element | null = a; n && n !== document.body && n !== document.documentElement; n = composedParent(n)) {
        const cs = getComputedStyle(n), x = /auto|scroll|hidden|clip/.test(cs.overflowX), y = /auto|scroll|hidden|clip/.test(cs.overflowY);
        if (n !== a && (x || y)) l.push({ n, x, y });
        if (cs.position === 'fixed') break;
      }
      return l;
    };
    let areas = clipsIn();
    const past = (r0: number, r1: number, start: number, length: number) => length <= 0 || r1 <= start || r0 >= start + length;
    const unseen = (r: DOMRect) => past(r.left, r.right, 0, innerWidth) || past(r.top, r.bottom, 0, innerHeight)
      || areas.some(({ n, x, y }) => {
        const b = n.getBoundingClientRect();
        return (x && past(r.left, r.right, b.left + n.clientLeft, n.clientWidth)) || (y && past(r.top, r.bottom, b.top + n.clientTop, n.clientHeight));
      });
    /* closed once the trigger has gone out of sight; not while a smooth scroll is still bringing it in, and then put by
       it as it comes in (until then it was kept in the view, away from it). True when there is no more to do */
    const turned = (r: DOMRect) => {
      const out = unseen(r), was = inSight.current;
      if (out === !was) return false;
      if (!out) { inSight.current = true; put(t, a); } else { clearTimeout(timer.current); setOpen(false); }
      return true;
    };
    if (inSight.current) turned(r0); else inSight.current = !unseen(r0);
    const again = (always = true) => {
      const r = a.getBoundingClientRect();
      if (lost(r) || turned(r)) return;
      if (always || sizeOf(t) !== by.current.tip || sizeOf(a) !== by.current.trigger) put(t, a);
    };
    let frame = 0;
    /* read and written once, in the frame the scroll belongs to */
    const carry = () => {
      frame = 0;
      const r = a.getBoundingClientRect();
      if (turned(r)) return;
      /* the page carries both, unless the trigger is fixed to the view */
      const x = r.left + scrollX, y = r.top + scrollY, dx = x - by.current.x, dy = y - by.current.y;
      if (!dx && !dy) return;
      t.style.left = `${parseFloat(t.style.left) + dx}px`; t.style.top = `${parseFloat(t.style.top) + dy}px`;
      by.current = { ...by.current, x, y };
    };
    /* the page, and what is around the trigger as it is drawn (through the slots it is in) */
    const around = new Set<EventTarget>([document]);
    for (let n = composedParent(a); n; n = composedParent(n)) around.add(n);
    const onScroll = (e: Event) => { if (!frame && e.target && around.has(e.target)) frame = requestAnimationFrame(carry); };
    /* an area of another size may hide the trigger with neither of the two changing */
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => again(false));
    const watch = () => { for (const { n } of areas) ro?.observe(n, { box: 'border-box' }); };
    ro?.observe(t, { box: 'border-box' }); ro?.observe(a, { box: 'border-box' }); watch();
    /* a breakpoint may change what clips */
    const onResize = () => { areas = clipsIn(); watch(); again(); };
    addEventListener('resize', onResize);
    /* a scroll inside a shadow root does not leave it: heard on each root the trigger is in */
    const roots: EventTarget[] = [window, ...shadowRootsOf(a)];
    for (const r of roots) r.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => { cancelAnimationFrame(frame); ro?.disconnect(); removeEventListener('resize', onResize); for (const r of roots) r.removeEventListener('scroll', onScroll, true); };
  }, [open && mounted, placement]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!closing) return;
    const t = tip.current;
    /* another one already open (it opened before this effect ran): this one goes at once, as when it takes over; and
       one closed while hidden (taken down open, not set up again): it goes without a fade that answers nothing */
    if (!t || instant.current || shown || kept.current) { instant.current = false; kept.current = false; done(); return; }
    let alive = true;
    const now = () => { if (!alive) return; alive = false; if (fading === now) fading = null; animationsOf(t).forEach((a) => a.cancel()); done(); };
    fading = myFade.current = now;
    fade(t, 1, 0, timing.leave).then(() => { if (alive) { alive = false; if (fading === now) fading = null; done(); } });
    return () => { alive = false; if (fading === now) fading = null; myFade.current = null; };
  }, [closing]);
  /* one composed trigger ref while the child's own ref stays the same, so a re-render does not detach and attach
     it again */
  const childRef = isValidElement(children) ? refOf<HTMLElement>(children) : undefined;
  const triggerRef = useMemo(() => mergeRefs(trigger, childRef), [childRef]);
  if (!isValidElement(children)) return children;
  const child = children as ReactElement<Record<string, unknown> & { ref?: Ref<HTMLElement> }>;
  const p = child.props;
  const call = (name: string, e: unknown) => (p[name] as ((e: unknown) => void) | undefined)?.(e);
  return (
    <>
      <InTooltip.Provider value={!disabled}>
        {cloneElement(child, {
          ref: triggerRef,
          'aria-describedby': open ? cx(p['aria-describedby'] as string | undefined, id) : p['aria-describedby'],
          onPointerEnter: (e: PointerEvent) => { const at = trigger.current; call('onPointerEnter', e); if (e.pointerType !== 'touch') show(false, at); },
          onPointerLeave: (e: PointerEvent) => { call('onPointerLeave', e); hide(); },
          onPointerDown: (e: PointerEvent) => { call('onPointerDown', e); hide(false); },
          onFocus: (e: FocusEvent) => { const at = trigger.current; call('onFocus', e); const t = e.target as HTMLElement; if (t.matches?.(':focus-visible')) show(true, at); },
          onBlur: (e: FocusEvent) => { call('onBlur', e); hide(false); },
        })}
      </InTooltip.Provider>
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          {/* the app's attributes go to the tip; its id (the trigger's description points to it) and role are its own, and
              staying open under the pointer always runs, the app's handlers as well */}
          <div ref={tipRef} {...rest} id={id} role="tooltip" className={cx('sg-tooltip', className)}
            onPointerEnter={(e) => { clearTimeout(timer.current); tipEnter?.(e); }} onPointerLeave={(e) => { hide(); tipLeave?.(e); }}>{content}</div>
        </Portal>
      )}
    </>
  );
});

/* ================================================================================================ Banner */
/* with `live`, its role (alert or status) is its own; without, an app's role goes through */
export type BannerProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> & {
  /** the colour and the default icon */
  tone?: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
  /** a bold first line */
  title?: ReactNode;
  children?: ReactNode;
  /** replaces the tone's icon; false shows none */
  icon?: ReactNode | false;
  /** buttons on the trailing side (or below on narrow widths) */
  actions?: ReactNode;
  /** shows a close button; called once the banner has folded away (the focus, if it was on the close button, has moved
      on to the next control) */
  onDismiss?: () => void;
  /** words of its own: `dismiss`, the close button's accessible name (default "Dismiss", or 닫기 in Korean) */
  labels?: { dismiss?: string };
  /** deprecated, the old name of `labels.dismiss`, which wins where both are given
      @deprecated use `labels.dismiss` */
  dismissLabel?: string;
  /** announce it when it appears (role alert for danger/warning, status otherwise) */
  live?: boolean;
  className?: string; style?: CSSProperties;
};

const TONE_ICON = { info: <InfoIcon />, success: <SuccessIcon />, warning: <AlertIcon />, danger: <ErrorIcon />, neutral: <InfoIcon /> };

/* the gap closes on a short critically damped spring: a height must not overshoot */
/* dismissed with the focus in it (its close button): the focus goes on to the next control after it, else the one
   before it, within the modal layer it is in (if any), else that layer's panel, so it is not dropped to the page;
   onDismiss, called after, may move it elsewhere */
function giveFocus(d: HTMLElement) {
  if (!holdsFocus(d)) return;
  const modal = closestDeep(d, '[aria-modal="true"]') as HTMLElement | null;
  /* the stops in the order Tab visits them, through shadow roots (the banner's own, and controls in custom elements
     around it), with the focused control among them: the banner's place in that order is where it is */
  const all = focusables(modal ?? document.body);
  /* the focused control's place; the focus on something Tab does not stop on: the banner's first stop's */
  let at = all.indexOf(deepActive() as HTMLElement);
  if (at < 0) at = all.findIndex((e) => containsDeep(d, e));
  const out = (e: HTMLElement) => !containsDeep(d, e);
  const rest = all.filter(out);
  /* (no stop of the banner's left either: placed by the document's order) */
  const next = at >= 0 ? all.slice(at + 1).find(out) ?? all.slice(0, at).reverse().find(out)
    : rest.find((e) => d.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) ?? rest.reverse().find((e) => d.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_PRECEDING);
  (next ?? modal)?.focus();
}
const CLOSE = { response: 0.26, damping: 1 };

/** An inline message in the flow of the page. Dismissing folds it away (the content below closes the gap). Not for
    use inside clear glass (`<Glass variant="clear">`): the banner has a translucent fill and uses the theme's label
    colours instead of inheriting clear glass's white text, so in a light theme its text stays dark over the dark glass
    (and over a solid dark surface with reduced transparency). */
export const Banner = /* @__PURE__ */ forwardRef<HTMLDivElement, BannerProps>(function Banner({ tone = 'info', title, children, icon, actions, onDismiss, labels, dismissLabel: dismissOld, live, className, style, role: appRole, ...rest }, ref) {
  const words = useMessages(), dismissProp = labels?.dismiss ?? dismissOld, dismissLabel = dismissProp ?? words.dismiss, dismissLang = useWordLang()(dismissProp, words, 'dismiss');
  const el = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => mergeRefs(ref, el), [ref]);
  const [gone, setGone] = useState(false);
  /* once only: a second click during the fade must not call onDismiss again */
  const leaving = useRef(false);
  const dismiss = () => {
    if (leaving.current) return;
    leaving.current = true;
    const d = el.current;
    if (!d) { setGone(true); onDismiss?.(); return; }
    const done = () => { giveFocus(d); setGone(true); onDismiss?.(); };
    if (prefersReducedMotion(d)) { fade(d, 1, 0, timing.leave).then(done); return; }
    /* fade first, then close the gap (height is the one layout property animated here: one short-lived element). The
       whole box goes to nothing, its padding too (border-box: a height alone stops at the padding). What is left once
       it is folded (its parent's gap, sibling margins it keeps apart) is measured, against the layout without it, and
       taken back by a negative margin on the side it shares with what follows, so nothing moves when it unmounts. A
       grid's row gap cannot be taken back this way (a track does not shrink below zero) and closes then */
    /* measured after the fade, just before the fold (the text may have wrapped since the click), in layout pixels (an
       ancestor's scale divided out); the next box in the flow, past hidden or positioned siblings; scroll positions the
       probe may clamp are put back */
    const measure = () => {
      const cs = getComputedStyle(d), h = d.offsetHeight, scale = d.getBoundingClientRect().height / (h || 1) || 1;
      let next = d.nextElementSibling;
      while (next && (() => { const n = getComputedStyle(next); return n.display === 'none' || n.position === 'absolute' || n.position === 'fixed'; })()) next = next.nextElementSibling;
      const edge = () => next ? next.getBoundingClientRect().top : d.parentElement ? d.parentElement.getBoundingClientRect().bottom : 0;
      const scrolled: [Element, number][] = [];
      for (let a = d.parentElement; a; a = a.parentElement) if (a.scrollHeight > a.clientHeight) scrolled.push([a, a.scrollTop]);
      const root = document.scrollingElement; if (root) scrolled.push([root, root.scrollTop]);
      const prev = d.getAttribute('style');
      Object.assign(d.style, folded); const atFold = edge();
      d.style.display = 'none'; const without = edge();
      if (prev === null) d.removeAttribute('style'); else d.setAttribute('style', prev);
      for (const [a, top] of scrolled) if (a.scrollTop !== top) a.scrollTop = top;
      const left = (atFold - without) / scale, side = next ? 'marginBottom' : 'marginTop';
      const from = { height: `${h}px`, paddingTop: cs.paddingTop, paddingBottom: cs.paddingBottom, marginTop: cs.marginTop, marginBottom: cs.marginBottom };
      return [from, { ...folded, [side]: Math.abs(left) >= 0.5 ? `${-left}px` : '0px' }];
    };
    const folded = { height: '0px', paddingTop: '0px', paddingBottom: '0px', marginTop: '0px', marginBottom: '0px' };
    play(d, [{ opacity: 1 }, { opacity: 0 }], { duration: timing.leave, easing: easing.exit, fill: 'forwards' }).finished
      .then(() => animate(d, measure(), CLOSE, { fill: 'forwards' }).finished)
      .then(done, done);
  };
  if (gone) return null;
  const role = live ? (tone === 'danger' || tone === 'warning' ? 'alert' : 'status') : appRole;
  return (
    <div ref={refs} {...rest} role={role} className={cx('sg-banner', `sg-banner--${tone}`, className)} style={style}>
      {icon !== false && <span className="sg-banner__icon" aria-hidden="true">{icon ?? TONE_ICON[tone]}</span>}
      {/* text and actions share a box whose width decides when the actions drop below the text */}
      <div className="sg-banner__main">
        <div className="sg-banner__text">
          {shownSlot(title) && <div className="sg-banner__title">{title}</div>}
          {shownSlot(children) && <div className="sg-banner__body">{children}</div>}
        </div>
        {shownSlot(actions) && <div className="sg-banner__actions">{actions}</div>}
      </div>
      {onDismiss && <IconButton className="sg-banner__close" size="sm" icon={<CloseIcon />} label={dismissLabel} lang={dismissLang} onClick={dismiss} />}
    </div>
  );
});

/* ================================================================================================ EmptyState */
export type EmptyStateProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'> & {
  /** a large icon above the title (decorative) */
  icon?: ReactNode;
  /** what is missing: "No results" */
  title: ReactNode;
  /** the title's heading level, when the empty state stands for a page, a pane or a section of its own (2 under the
      page's h1). Left out, the title is not a heading: inside a table cell, a list or a card that already has a title,
      a heading would add a level that is not there. With a level, `title` is text (phrasing content), not a heading
      of its own */
  level?: 2 | 3 | 4 | 5 | 6;
  /** why, or what to do about it */
  description?: ReactNode;
  /** buttons that fix it: create the first item, clear the filters */
  actions?: ReactNode;
  /** 'sm': less padding, for an empty state inside a table or a card */
  size?: 'sm' | 'md';
  className?: string; style?: CSSProperties;
};

/** What to show where content would be: what is missing and what to do about it. */
export const EmptyState = /* @__PURE__ */ forwardRef<HTMLDivElement, EmptyStateProps>(function EmptyState({ icon, title, level, description, actions, size = 'md', className, ...rest }, ref) {
  const T = level ? (`h${level}` as 'h2') : 'div';
  return (
    <div ref={ref} {...rest} className={cx('sg-empty', size === 'sm' && 'sg-empty--sm', className)}>
      {shownSlot(icon) && <div className="sg-empty__icon" aria-hidden="true">{icon}</div>}
      <T className="sg-empty__title">{title}</T>
      {shownSlot(description) && <div className="sg-empty__desc">{description}</div>}
      {shownSlot(actions) && <div className="sg-empty__actions">{actions}</div>}
    </div>
  );
});
