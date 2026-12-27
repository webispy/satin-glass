/* HoverCard (#22): a card about something on the page (a person, a commit, a source), shown on hover and on keyboard
   focus, and pinned by a press of a button trigger so it works on touch too. It may hold links and buttons, so it is
   a non-modal dialog, not a tooltip: a hover or a focus shows a preview and leaves the focus where it was; a press
   moves the focus into it, as a popover. A preview stays while the pointer or the focus is on the trigger or the card,
   and the pointer may cross the gap between them however slowly (WCAG 1.4.13). */
import {
  cloneElement, forwardRef, isValidElement, useCallback, useEffect, useMemo, useRef, useState,
  type CSSProperties, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent,
  type ReactElement, type ReactNode, type Ref, useInsertionEffect } from 'react';
import { firstStop, openedInside, type Placement, isFocused } from '@satin-glass/core';
import { chain, cx, mergeRefs, refOf, useClient, useIsoLayoutEffect, useStableId, useLatest } from './utils';
import { Portal, useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { onPanelTab, useAnchored } from './overlay-hooks';

export type HoverCardProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'content' | 'id' | 'role' | 'defaultValue'> & {
  /** the trigger: one element that takes a ref and pointer, focus, keyboard and click handlers. A button (or a
      component that renders one) also opens the card on a press, pinning it and moving focus into it; pressing a link
      still follows it */
  children: ReactElement;
  /** the card: what the trigger is about. It may hold links and buttons */
  content: ReactNode;
  /** where it opens against the trigger; it flips to the other side when there is no room */
  placement?: Placement;
  /** how wide it is: a number is px, a string any CSS length; never wider than the screen less 12 px each side.
      Left out, it fits its content, up to 340 px */
  width?: number | string;
  /** the wait in ms before a hover opens it. Instant while another card is open or just after one closes, and on
      keyboard focus or a press */
  delay?: number;
  /** the wait in ms before it closes after the pointer leaves the trigger, the card and the way between them */
  closeDelay?: number;
  /** shown or not, controlled; wins over `defaultOpen` */
  open?: boolean;
  /** shown from the start, uncontrolled (read once; it appears after hydration, without taking focus) */
  defaultOpen?: boolean;
  /** called when the card asks to open or close: on a hover, a keyboard focus or a press (true); on leaving it,
      Escape, a press on a pinned card's trigger or a press outside (false) */
  onOpenChange?: (open: boolean) => void;
  /** the card's name; left out, it takes the trigger's (aria-labelledby the trigger) */
  'aria-label'?: string;
  /** the id of what names the card, in place of the trigger */
  'aria-labelledby'?: string;
  /** shows no card (closing one that is open); the trigger itself is unchanged */
  disabled?: boolean;
};

/* the open card: another card's preview does not take over from it while it is in use (pinned, or with the pointer or
   the focus on it), and takes over at once when it is not. The trigger whose hover it held off, to open once it closes;
   the card folding away, which a new opening takes off at once; and until when a hover opens at once, after a close */
type Open = { busy: () => boolean; closeNow: () => boolean; retry: () => void; passed: () => void; how: Mode | null };
let current: Open | null = null;
let waiting: Open | null = null;
let leaving: HTMLElement | null = null;
let warmUntil = 0;

type Mode = 'hover' | 'focus' | 'pin';

/* an element's name as it is written: by what it points at in its own tree, its label, its words (not those hidden
   from assistive technology), a picture's, or its title */
const words = (n: Node): string => [...n.childNodes].map((c) => (c.nodeType === 3 ? c.nodeValue : c.nodeType === 1 && (c as Element).getAttribute('aria-hidden') !== 'true' ? words(c) : '')).join('');
const textOf = (el: Element | null | undefined) => el?.getAttribute('aria-label')?.trim() || (el && words(el).trim()) || (el?.matches('img') ? el : el?.querySelector('img:not([aria-hidden="true"] *, [aria-hidden="true"])'))?.getAttribute('alt')?.trim() || el?.getAttribute('title')?.trim() || '';
const nameIn = (t: HTMLElement, root: ShadowRoot): string | undefined =>
  (t.getAttribute('aria-labelledby')?.split(/\s+/).map((i) => (i ? textOf(root.getElementById?.(i)) : '')).filter(Boolean).join(' ')
    || textOf(t) || undefined);

/* whether (x, y) is inside the convex hull of the rectangles' corners (Andrew's monotone chain, then a point on the
   inner side of every edge, counter-clockwise) */
function inHull(x: number, y: number, rects: DOMRect[]): boolean {
  const pts = rects.flatMap((r) => [[r.left, r.top], [r.right, r.top], [r.right, r.bottom], [r.left, r.bottom]] as [number, number][])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: [number, number][]) => {
    const h: [number, number][] = [];
    for (const q of list) { while (h.length >= 2 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); }
    h.pop();
    return h;
  };
  const hull = [...half(pts), ...half([...pts].reverse())];
  for (let i = 0; i < hull.length; i++) if (cross(hull[i], hull[(i + 1) % hull.length], [x, y]) < 0) return false;
  return true;
}

/** A card about its trigger, on hover, on keyboard focus and (on a button) on a press. */
export const HoverCard = /* @__PURE__ */ forwardRef<HTMLDivElement, HoverCardProps>(function HoverCard({
  children, content, placement = 'bottom', width, delay = 500, closeDelay = 300, open: openProp, defaultOpen = false,
  onOpenChange, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, disabled = false, className, style, onFocus, onBlur, onKeyDown, ...rest
}, ref) {
  const client = useClient();
  const [own, setOwn] = useState(defaultOpen);
  const controlled = openProp !== undefined;
  /* a child that is not an element (text or nothing, which a loose type lets through) has no trigger: no card, as when
     disabled */
  const valid = isValidElement(children), shut = disabled || !valid;
  const open = client && !shut && (controlled ? !!openProp : own);
  const openRef = useLatest(open);
  const off = useLatest(shut);
  const trigger = useRef<HTMLElement | null>(null), card = useRef<HTMLDivElement | null>(null);
  const mode = useRef<Mode | null>(null);
  /* how the opening asked for was made, taken as the mode once it has opened (a parent may keep it closed) */
  const asked = useRef<Mode | null>(null);
  /* the element this card was drawn in, for the module's state once it has gone */
  const drawn = useRef<HTMLDivElement | null>(null);
  const aria = useRef({
    expanded: false, popup: false,
    apply: (t: HTMLElement | null) => {
      if (!t || t.tagName !== 'BUTTON') return;
      if (aria.current.popup) t.setAttribute('aria-haspopup', 'dialog');
      if (aria.current.expanded) t.setAttribute('aria-expanded', String(openRef.current));
    },
    attach: (t: HTMLElement | null) => aria.current.apply(t),
  });
  /* the pointer inside the trigger and the card's shape (while open), on the trigger itself; a keyboard focus on the
     trigger */
  const hovered = useRef(false), onTrigger = useRef(false), focused = useRef(false);
  /* after Escape: no opening until the pointer and the focus have both left the trigger (or a press) */
  const quiet = useRef(false);
  const timer = useRef(0);
  const cardId = useStableId('sg-hovercard');
  const ownTriggerId = useStableId('sg-hovercard-trigger');
  const lightRef = useGlassLight();
  const keepDrawn = useCallback((el: HTMLDivElement | null) => { if (el) drawn.current = el; }, []);
  const change = useLatest(onOpenChange);
  const me = useRef<Open>({ busy: () => false, closeNow: () => true, retry: () => {}, passed: () => {}, how: null });

  /* asks to show or hide it; what goes with a close (the focus, the pin) is done once it has closed (below), so a
     parent that keeps a controlled card open keeps it as it was */
  const request = (v: boolean) => {
    clearTimeout(timer.current);
    if (v === openRef.current) return;
    if (!controlled) setOwn(v);
    change.current?.(v);
  };
  /* in use: pinned, the pointer on it, or the focus on the trigger (from the keyboard), in the card or in an overlay
     opened from it */
  const holding = () => {
    const a = document.activeElement;
    return mode.current === 'pin' || hovered.current || (isFocused(trigger.current) && focused.current) || inCard(a);
  };
  /* in the card, or in an overlay opened from inside it (not any overlay that happens to be above) */
  function inCard(n: EventTarget | null): boolean {
    const c = card.current;
    return !!c && n instanceof Node && (c.contains(n) || (n instanceof HTMLElement && openedInside(n, c)));
  }
  /* what another card calls, published at commit (#521): a render React throws away does not change how this card
     answers (whether it is controlled, what it closes) */
  const alive = useRef(false);
  useInsertionEffect(() => {
    me.current.busy = () => alive.current && openRef.current && holding();
    /* closes for another card: true when it is closed by that (uncontrolled); a controlled one asks, and the other card
       waits for it to close */
    me.current.closeNow = () => { if (!alive.current) return true; request(false); return !controlled; };
    /* the pointer is on another trigger: it is no longer on this card */
    me.current.passed = () => { hovered.current = false; };
    /* held off by another card, which has closed: open now if the pointer or a keyboard focus is still on the trigger */
    me.current.retry = () => {
      const how = me.current.how; me.current.how = null;
      if (!alive.current) return;
      if (how === 'pin') show('pin', true);
      else if (onTrigger.current) show('hover', true);
      else if (isFocused(trigger.current) && focused.current) show('focus', true);
    };
  });

  /* mounted, as committed: once removed, another card's layout effect in the same commit (before the passive cleanup
     below) finds it closed and asks nothing of it. First among the layout effects, so this card's own see it (#521) */
  useIsoLayoutEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useIsoLayoutEffect(() => { aria.current.apply(trigger.current); });
  /* opened and closed, as committed: before the anchored panel's own effects (it makes a closed card inert) */
  const wasOpen = useRef(false);
  useIsoLayoutEffect(() => {
    const c = card.current;
    if (open) {
      wasOpen.current = true;
      mode.current = mode.current === 'pin' ? 'pin' : asked.current ?? mode.current;
      asked.current = null;
      if (c) c.style.visibility = '';
      if (leaving === c) leaving = null;
      /* the card folding away goes at once when another opens */
      if (leaving && leaving !== c) leaving.style.visibility = 'hidden';
      current = me.current;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    clearTimeout(timer.current);
    mode.current = null;
    asked.current = null;
    /* the focus in the card (or in what it opened) goes back to the trigger; anywhere else (a field the reader is in,
       a control pressed outside, another overlay, nowhere), it stays */
    if (inCard(document.activeElement)) trigger.current?.focus({ preventScroll: true });
    if (current === me.current) current = null;
    if (c) {
      /* another card opened in the same commit: this one goes at once, else it folds away */
      if (current) c.style.visibility = 'hidden';
      else leaving = c;
    }
    warmUntil = performance.now() + 400;
    /* a hover it held off opens now */
    const w = waiting; waiting = null;
    if (w && w !== me.current) w.retry();
  }, [open]);

  const { panel, mounted } = useAnchored(open, trigger.current, placement, (why) => {
    /* until the pointer and the focus have both left the trigger. Neither there, nor the focus on its way back to it from
       the card, there is nothing to wait for: the next hover opens it */
    if (why === 'escape') quiet.current = onTrigger.current || isFocused(trigger.current) || inCard(document.activeElement);
    request(false);
  }, null, { tab: 'edge' });
  /* a press moves the focus in (once the card is there); a preview leaves it where it is. The card gives the focus
     back itself (above): the anchored panel's own would put it on the trigger whenever it was on nothing, and a
     programmatic focus there counts as a keyboard one, which would open the card again */
  useEffect(() => {
    const c = card.current;
    if (open && mounted && c && mode.current === 'pin' && !c.contains(document.activeElement)) (firstStop(c) ?? c).focus({ preventScroll: true });
  }, [open && mounted]);

  function show(how: Mode, now = false) {
    if (off.current || quiet.current) return;
    clearTimeout(timer.current);
    if (openRef.current) {
      /* a press on a preview pins it, without asking to open again */
      if (how === 'pin' && mode.current !== 'pin') {
        mode.current = 'pin';
        const c = card.current;
        if (c) (firstStop(c) ?? c).focus({ preventScroll: true });
      }
      return;
    }
    const go = () => {
      if (off.current || quiet.current || openRef.current) return;
      if (how === 'hover' && !onTrigger.current) return;   /* left while it waited */
      const other = current && current !== me.current ? current : null;
      if (how === 'hover') other?.passed();
      /* a preview replaces only a card no one is using; held off, it opens when that one closes. One a parent controls
         is asked to close, and this one opens once it has */
      if (other?.busy() && how !== 'pin') { waiting = me.current; me.current.how = how; return; }
      /* a controlled one that has not closed (its parent closes it later, or not): this one opens once it has. One that
         closed at once (flushSync) has already given up its place */
      if (other && !other.closeNow() && current === other) { waiting = me.current; me.current.how = how; return; }
      if (how === 'pin') mode.current = null;
      asked.current = how;
      request(true);
    };
    const handover = !!current && current !== me.current;
    if (handover && how === 'hover') current!.passed();
    if (now || how !== 'hover' || handover || performance.now() < warmUntil) go();
    else timer.current = window.setTimeout(go, delay);
  }
  /* a preview no one is using any more closes: once the focus has landed (closing during the blur, with the focus on
     nothing for that moment, would give it back), or after `closeDelay` for the pointer; looked at again then */
  const settle = (soon: boolean) => {
    if (!openRef.current || holding()) return;
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => { if (!holding()) request(false); }, soon ? closeDelay : 0);
  };
  const unquiet = () => { if (!onTrigger.current && !isFocused(trigger.current)) quiet.current = false; };

  useEffect(() => () => {
    clearTimeout(timer.current);
    if (waiting === me.current) waiting = null;
    if (leaving && leaving === drawn.current) leaving = null;
    /* gone while open: a card it held off opens now */
    if (current === me.current) { current = null; const w = waiting; waiting = null; w?.retry(); }
  }, []);
  /* folded away: no longer the card leaving */
  useEffect(() => { if (!mounted && leaving && leaving === drawn.current) leaving = null; }, [mounted]);
  /* `disabled`, or no trigger, drops what was open or about to open (it closes as `open` goes false, above) */
  useEffect(() => {
    if (!shut) return;
    clearTimeout(timer.current);
    mode.current = null;
    if (!controlled) setOwn(false);
    if (waiting === me.current) waiting = null;
  }, [shut]);
  /* the trigger gone for text: no leave or blur comes from it, so what was kept of the pointer, the focus, Escape and an
     ask not taken ends here, and a trigger given later starts afresh */
  useEffect(() => {
    if (valid) return;
    onTrigger.current = hovered.current = focused.current = quiet.current = false;
    asked.current = null;
  }, [valid]);
  /* while open: the pointer is followed across the gap, and out of the window */
  useEffect(() => {
    if (!open) return;
    const within = (x: number, y: number) => {
      const t = trigger.current?.getBoundingClientRect(), c = card.current?.getBoundingClientRect();
      return !!t && !!c && inHull(x, y, [t, c]);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const inside = within(e.clientX, e.clientY);
      if (inside === hovered.current) return;
      hovered.current = inside;
      if (inside) clearTimeout(timer.current);
      else settle(true);
    };
    const onOut = () => { onTrigger.current = false; if (hovered.current) { hovered.current = false; settle(true); } };
    const onCancel = (e: PointerEvent) => { if (e.pointerType !== 'touch') onOut(); };
    const root = document.documentElement;
    document.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointercancel', onCancel);
    root.addEventListener('pointerleave', onOut);
    return () => { document.removeEventListener('pointermove', onMove); document.removeEventListener('pointercancel', onCancel); root.removeEventListener('pointerleave', onOut); hovered.current = false; };
  }, [open]);

  const cardRef = useMemo(() => mergeRefs(ref, panel, card, lightRef, keepDrawn), [ref, panel, lightRef, keepDrawn]);
  /* one composed trigger ref while the child's own ref stays the same, so a re-render does not detach and attach
     it again */
  const childRef = isValidElement(children) ? refOf<HTMLElement>(children) : undefined;
  const triggerRef = useMemo(() => mergeRefs(trigger, aria.current.attach, childRef), [childRef]);
  const child = children as ReactElement<Record<string, unknown> & { ref?: Ref<HTMLElement> }>;
  const p: Record<string, unknown> = valid ? child.props : {};
  const call = (name: string, e: unknown) => (p[name] as ((e: unknown) => void) | undefined)?.(e);
  const triggerId = (p.id as string | undefined) ?? ownTriggerId;
  const isButton = (el: HTMLElement | null) => !!el && el.tagName === 'BUTTON';
  /* a plain <button>: its ARIA from the first render (the server's too); a component that renders one: set on the
     element it rendered (below) */
  const known = valid && child.type === 'button';
  const given = (name: string) => p[name] !== undefined;
  /* a component that renders a <button> (the library's Button): it says it opens a dialog, and whether that is open,
     on the element it rendered, as each one is attached (it may render a new one itself) and after each commit */
  /* published at commit, before the trigger's ref is attached (#521): a render React throws away does not change what
     a button the committed trigger renders again is given */
  const wantExpanded = !known && !given('aria-expanded'), wantPopup = !known && !given('aria-haspopup');
  useInsertionEffect(() => { aria.current.expanded = wantExpanded; aria.current.popup = wantPopup; });

  /* a trigger inside a shadow root is out of reach of an id in the document, where the card is (and that id may
     be another element's there): the card is named by its words instead ('' where it has none) */
  const [farName, setFarName] = useState<string>();
  useIsoLayoutEffect(() => {
    const t = trigger.current;
    if (open && mounted) setFarName(t && t.getRootNode() !== t.ownerDocument ? nameIn(t, t.getRootNode() as ShadowRoot) ?? '' : undefined);
  });
  /* a child that is not an element is drawn as it is, with a card that was open folding away beside it */
  return (
    <>
      {!valid ? children : cloneElement(child, {
        ref: triggerRef,
        id: triggerId,
        'aria-expanded': given('aria-expanded') ? p['aria-expanded'] : known ? open : undefined,
        'aria-haspopup': given('aria-haspopup') ? p['aria-haspopup'] : known ? 'dialog' : undefined,
        'aria-controls': open && mounted ? cx(p['aria-controls'] as string | undefined, cardId) : p['aria-controls'],
        onPointerEnter: (e: ReactPointerEvent) => {
          call('onPointerEnter', e);
          if (e.pointerType === 'touch') return;
          onTrigger.current = true;
          hovered.current = true;
          show('hover');
        },
        onPointerLeave: (e: ReactPointerEvent) => {
          call('onPointerLeave', e);
          if (e.pointerType === 'touch') return;
          onTrigger.current = false;
          unquiet();
          /* open: the pointer is followed across the gap (above); still waiting to open: it is not. An ask a parent did
             not take ends with the interaction */
          if (!openRef.current) {
            hovered.current = false; clearTimeout(timer.current);
            if (!isFocused(trigger.current)) asked.current = null;
            if (waiting === me.current && me.current.how !== 'pin' && !(isFocused(trigger.current) && focused.current)) waiting = null;
          }
        },
        onFocus: (e: FocusEvent<HTMLElement>) => {
          call('onFocus', e);
          /* a keyboard focus holds a preview open; a click's focus does not (the pointer does, while it is there) */
          const keyed = !!(e.target as HTMLElement).matches?.(':focus-visible');
          focused.current = keyed;
          /* back from the card (Shift+Tab from its first stop, Escape): it has just closed, and does not open again */
          if (inCard(e.relatedTarget)) return;
          if (keyed) show('focus', true);
        },
        onBlur: (e: FocusEvent<HTMLElement>) => {
          call('onBlur', e);
          focused.current = false;
          if (inCard(e.relatedTarget)) return;
          if (!openRef.current && !onTrigger.current) asked.current = null;
          unquiet();
          settle(false);
        },
        onClick: (e: MouseEvent<HTMLElement>) => {
          call('onClick', e);
          if (e.defaultPrevented || !isButton(e.currentTarget)) return;
          quiet.current = false;
          if (openRef.current && mode.current === 'pin') request(false);
          else show('pin');
        },
        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
          call('onKeyDown', e);
          /* Tab from the trigger of a preview goes into the card: its first stop, or the card itself, so a card with
             only text can be read too */
          if (e.defaultPrevented || e.key !== 'Tab' || e.shiftKey || !openRef.current) return;
          const c = card.current;
          if (!c) return;
          e.preventDefault();
          (firstStop(c) ?? c).focus({ preventScroll: true });
        },
      })}
      {mounted && (
        <Portal className="sg-portal--passthrough sg-portal--anchored">
          <div ref={cardRef} {...rest} id={cardId} role="dialog" tabIndex={-1}
            aria-label={ariaLabel ?? (ariaLabelledby ? undefined : farName || undefined)} aria-labelledby={ariaLabel ? undefined : ariaLabelledby ?? (farName === undefined ? triggerId : undefined)}
            className={cx('sg-popover sg-hovercard', width != null && 'sg-popover--sized', glassClass('strong'), className)}
            style={width != null ? { ...style, '--_w': typeof width === 'number' ? `${width}px` : width } as CSSProperties : style}
            onFocus={(e) => { clearTimeout(timer.current); onFocus?.(e); }}
            onBlur={(e) => {
              onBlur?.(e);
              const to = e.relatedTarget as Node | null;
              if (to && (to === trigger.current || inCard(to))) return;
              settle(false);
            }}
            onKeyDown={chain(onKeyDown, onPanelTab)}>
            <div data-sg-content>{content}</div>
          </div>
        </Portal>
      )}
    </>
  );
});
