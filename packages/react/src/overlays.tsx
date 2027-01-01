import {
  Children, Component, cloneElement, forwardRef, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type AnchorHTMLAttributes, type ButtonHTMLAttributes, type CSSProperties, type ForwardRefExoticComponent, type MouseEvent as ReactMouseEvent, type Ref, type RefObject, type ElementType, type FocusEvent, type HTMLAttributes, type KeyboardEvent, type ReactElement, type ReactNode,
} from 'react';
import { createContext } from './context';
import { animate, bloomIn, bloomOut, canFocus, canLand, createLayerOrder, dirOf, drag, fade, firstStop, longPress, place, prefersReducedMotion, pastClosed, pushLayer, springTiming, tabBeside, tabFrom, trapFocus, type Placement, timing, easing, activeIn, isFocused, eventOrigin, containsDeep, deepActive, closestDeep } from '@satin-glass/core';
import { chain, cx, mergeRefs, plainTone, refOf, releaseSeed, resisted, startsWithTyped, useIsoLayoutEffect, usePresence, useStableId, useLatest } from './utils';
import { Portal, useGlassLight } from './foundation';
import { useLinkFor } from './link-component';
import { useNewTab } from './new-tab';
import { glassClass } from './glass-class';
import { PortalOrder, SharedPortalOrder } from './portal-order';
import { Button, IconButton } from './button';
import { CheckIcon, ChevronDownIcon, CloseIcon, ErrorIcon, InfoIcon, SuccessIcon } from './icons';

import { AnchorSource, enterCentre, enterEdge, exitCentre, exitEdge, scrimAt, scrimIn, scrimOut, track, useAnchored, useOverlayLifecycle, usePanelScroll, revealFocus, useRelease, useSwipeAnswer, useSwipeRelease, type Anchor, type CloseReason } from './overlay-hooks';
import { useMessages, useWordLang } from './messages';
import { shownSlot } from './badge-slot';
import { devWarn, useDevWarning } from './dev-warning';
import { play, animationsOf } from './waapi';
export type { CloseReason } from './overlay-hooks';

/* ================================================================================================ Dialog */
export type DialogProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'role' | 'children'> & {
  open: boolean;
  onClose: (reason: CloseReason) => void;
  /** the heading; it names the dialog */
  title: ReactNode;
  children?: ReactNode;
  /** an icon in a tile above the title */
  icon?: ReactNode;
  /** the icon tile's colour: danger for a destructive confirmation */
  tone?: 'accent' | 'danger';
  /** buttons; give each a variant. Stacked automatically when there are three or more. */
  actions?: ReactNode;
  /** a click on the scrim closes it too (leave it off for confirmations); Escape always does */
  dismissible?: boolean;
  /** 'dialog' (the default) for a modal task or a message that does not need an answer at once; 'alertdialog' for a
      confirmation that interrupts and needs one (deleting, discarding) */
  role?: 'dialog' | 'alertdialog';
};

/** A modal dialog over the page. When it opens, focus moves to the element marked `data-autofocus`, otherwise to its
    first control, or to the dialog itself when it has none. Tab stays inside it, and the
    buttons of the toasts shown over it. When it closes, focus goes back to the
    control that had it before, if that can still take it. */
export const Dialog = /* @__PURE__ */ forwardRef<HTMLDivElement, DialogProps>(function Dialog({ open, onClose, title, children, icon, tone = 'accent', actions, dismissible = false, role = 'dialog', className, 'aria-describedby': appDescribedBy, ...rest }, ref) {
  const panel = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null);
  const id = useStableId('sg-dialog');
  const lightRef = useGlassLight();
  const panelRef = useMemo(() => mergeRefs(ref, panel, lightRef), [ref, lightRef]);
  const scroller = usePanelScroll();
  const release = useRelease(panel);
  /* Escape calls the latest onClose, not the one from the render the dialog opened in */
  const close = useLatest(onClose);
  const { mounted, stray, keep } = useOverlayLifecycle(open, (from) => {
    const p = panel.current!;
    scrimIn(scrim.current);
    const pop = pushLayer(() => close.current('escape'), true, p);
    const trap = trapFocus(p, null, from); scroller.reveal(trap.first, true);
    release.set(() => { pop(); trap(); }, { hide: () => pop.pause(true), show: () => { pop.pause(false); scroller.reveal(trap.resume()); } });
    return bloomIn(p, { x: p.offsetWidth / 2, y: p.offsetHeight / 2 }, 0.9);
  }, () => {
    release.run();
    scrimOut(scrim.current, timing.fold, easing.fold);
    return bloomOut(panel.current!, 0.96);
  }, release);
  /* its heading is always there: where that is empty, a browser takes the `aria-label`, if there is one */
  useDevWarning('Dialog', 'no name', ({ blank, untitled }) => open && mounted && untitled(title) && blank(rest['aria-label']) && 'it has no name for a screen reader: give it a `title`');
  if (!mounted) return null;
  const many = Children.count(actions) >= 3;
  return (
    <Portal>
      <div ref={scrim} className="sg-scrim" onMouseDown={(e) => keep(e.nativeEvent)} onClick={(e) => dismissible && !stray(e.nativeEvent) && onClose('backdrop')} />
      <div className="sg-dialog-wrap">
        <div ref={panelRef} {...rest} role={role} aria-modal="true" tabIndex={-1} aria-labelledby={`${id}-t`} aria-describedby={cx(!!children && `${id}-b`, appDescribedBy) || undefined} className={cx('sg-dialog', glassClass('strong', false, 'overlay'), className)}>
          <div ref={scroller.ref} className="sg-dialog__scroll">
            {icon && <div className="sg-dialog__icon" data-tone={tone}>{icon}</div>}
            <h2 id={`${id}-t`} className="sg-dialog__title">{title}</h2>
            {children && <div id={`${id}-b`} className="sg-dialog__body">{children}</div>}
            {actions && <div className={cx('sg-dialog__actions', many && 'sg-dialog__actions--stacked')}>{actions}</div>}
          </div>
        </div>
      </div>
    </Portal>
  );
});

/* ================================================================================================ Sheet */
export type SheetProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'role' | 'children'> & {
  open: boolean;
  onClose: (reason: CloseReason) => void;
  /** the heading in the sheet's header; it names the sheet (without one, give an aria-label) */
  title?: ReactNode;
  /** header buttons at the start: Cancel, Back */
  leading?: ReactNode;
  /** header buttons at the end: Done, Save */
  trailing?: ReactNode;
  children?: ReactNode;
  /** 'auto' fits the content; 'full' takes the available height */
  height?: 'auto' | 'full';
  /** centred, like a dialog, on screens 900 px wide or more: no grabber there, and it does not drag */
  adaptive?: boolean;
  /** a click on the scrim, or a swipe down where it drags, closes it (default true); Escape always does */
  dismissible?: boolean;
  /** names the sheet when it has no `title` */
  'aria-label'?: string;
};

/* from this width an adaptive sheet and an action sheet are centred (overlays.css has the same) */
const wideScreen = () => (typeof matchMedia === 'function' ? matchMedia('(min-width: 900px)') : null);

/** A modal sheet over the page. When it opens, focus moves to the element marked `data-autofocus`, otherwise to its
    first control, or to the sheet itself when it has none. Tab stays inside it, and the
    buttons of the toasts shown over it. When it closes, focus goes back to the
    control that had it before, if that can still take it. */
export const Sheet = /* @__PURE__ */ forwardRef<HTMLDivElement, SheetProps>(function Sheet({ open, onClose, title, leading, trailing, children, height = 'auto', adaptive = true, dismissible = true, className, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, ...rest }, ref) {
  const panel = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null);
  const id = useStableId('sg-sheet');
  const lightRef = useGlassLight();
  const panelRef = useMemo(() => mergeRefs(ref, panel, lightRef), [ref, lightRef]);
  const scroller = usePanelScroll();
  const release = useRelease(panel);
  const swiped = useRef(false);
  const fling = useSwipeRelease(open), ask = useSwipeAnswer(open);
  const close = useLatest(onClose);
  /* read during the drag, so a change while open applies at once (as in the drawer) */
  const canSwipe = useLatest(dismissible);
  const centred = useLatest(adaptive);
  const wide = () => adaptive && !!wideScreen()?.matches;
  /* a bloom (wide) is core's and not tracked: crossing to the edge path mid-bloom (the window resized across 900 px)
     it is cancelled outright, as bloomIn and bloomOut cancel the panel's animations themselves */
  const bloomed = useRef<HTMLElement | null>(null);   /* the panel element that bloomed last (a new mount is a new one) */
  const unbloom = (p: HTMLElement) => { if (bloomed.current === p) { bloomed.current = null; animationsOf(p).forEach((a) => a.cancel()); } };

  const { mounted, stray, keep } = useOverlayLifecycle(open, (from) => {
    const p = panel.current!;
    swiped.current = false;
    fling.clear();
    scrimIn(scrim.current);
    const pop = pushLayer(() => { fling.decline(); close.current('escape'); }, true, p);
    const trap = trapFocus(p, null, from); scroller.reveal(trap.first, true);
    /* drag the grabber or header down to dismiss */
    const handle = p.querySelector<HTMLElement>('[data-sg-drag]') ?? p;
    let y = 0, d = 0, began: Element | null = null;
    const back = (v: number) => {
      p.style.transform = '';
      if (scrim.current) scrim.current.style.opacity = '';
      const seed = releaseSeed(prefersReducedMotion(p) ? 0 : v, y, 0);
      if (seed !== null) track(p, animate(p, [{ transform: `translateY(${y}px)` }, { transform: 'none' }], 'smooth', springTiming('smooth', p, { initialVelocity: seed })));
      y = 0; d = 0;
    };
    /* centred on a wide screen it is a dialog, and stays where it is: also when `adaptive` is set mid-drag */
    const still = () => centred.current && !!wideScreen()?.matches;
    const off = drag(handle, {
      axis: 'y', threshold: 4,
      start: ({ event }) => { if (still()) return false; began = event.target as Element | null; },
      move: ({ dy }) => {
        if (still()) { off.cancel(); return; }
        /* resists upward; a sheet that will not be dismissed resists downward too, so the refusal is felt */
        d = dy;
        y = dy > 0 && canSwipe.current ? dy : Math.sign(dy) * Math.sqrt(Math.abs(dy)) * 2;
        fling.clear();
        animationsOf(p).forEach((a) => a.cancel()); bloomed.current = null;   /* a bloom too: the exit leaves what follows running */
        p.style.transform = `translateY(${y}px)`;
        scrimAt(scrim.current, Math.max(0, 1 - y / (p.offsetHeight * 1.2)));
      },
      /* a cancelled gesture (the system took the pointer) springs back: only a release dismisses. What follows a
         release goes on at the speed the sheet was drawn moving at (after the resistance): the exit opens at it, the
         spring back starts with it; a cancelled one, or reduced motion, starts from rest */
      end: ({ vy }, cancelled) => {
        const v = d > 0 && canSwipe.current ? vy : resisted(vy, d);
        if (still()) cancelled = true;
        if (!cancelled && canSwipe.current && (y > p.offsetHeight * 0.3 || vy > 900)) { swiped.current = true; fling.arm({ x: 0, y: v }, began, handle); ask(() => close.current('swipe'), () => { swiped.current = false; back(v); }); return; }
        back(cancelled ? 0 : v);
      },
    });
    /* the window crosses 900 px mid-drag: the drag is cancelled, and the sheet goes back to its place */
    const screen = wideScreen(), crossed = () => { if (still()) off.cancel(); };
    screen?.addEventListener?.('change', crossed);
    /* hidden mid-drag (#79): the drag is cancelled (its release would land elsewhere) and the sheet shown again at
       rest, not half dismissed */
    release.set(() => { pop(); trap(); off(); screen?.removeEventListener?.('change', crossed); }, { hide: () => { off.cancel(); fling.clear(); pop.pause(true); }, show: () => { y = 0; d = 0; swiped.current = false; p.style.transform = ''; if (scrim.current) scrim.current.style.opacity = ''; pop.pause(false); scroller.reveal(trap.resume()); } });
    if (wide()) { p.style.transform = ''; bloomed.current = p; return bloomIn(p, { x: p.offsetWidth / 2, y: p.offsetHeight / 2 }, 0.94); }
    unbloom(p);
    return enterEdge(p, 'translateY(calc(100% + 24px))', 'gentle');   /* re-opened mid-exit, from where it is (#106); reduced: a fade in place */
  }, () => {
    release.run();
    const p = panel.current!, swipe = fling.take();
    if (wide() && !swiped.current && !swipe) { bloomed.current = p; scrimOut(scrim.current, timing.fold, easing.fold); return bloomOut(p, 0.96); }
    unbloom(p);
    /* from where it is: a release mid-drag (at the speed it was let go at), or closed mid-entrance */
    return exitEdge(p, 'translateY(calc(100% + 24px))', timing.sheetOut, swipe, scrim.current);
  }, release);
  useDevWarning('Sheet', 'no name', ({ namelessPanel }) => namelessPanel(open && mounted, title, labelledBy, ariaLabel));
  if (!mounted) return null;
  return (
    <Portal>
      <div ref={scrim} className="sg-scrim" onMouseDown={(e) => keep(e.nativeEvent)} onClick={(e) => { if (!dismissible || stray(e.nativeEvent)) return; fling.decline(); onClose('backdrop'); }} />
      <div className={cx('sg-sheet-wrap', adaptive && 'sg-sheet-wrap--adaptive')}>
        <div ref={panelRef} {...rest} role="dialog" aria-modal="true" tabIndex={-1} aria-labelledby={shownSlot(title) ? `${id}-t` : labelledBy} aria-label={shownSlot(title) ? undefined : ariaLabel} className={cx('sg-sheet', height === 'full' && 'sg-sheet--full', glassClass('strong', false, 'overlay'), className)}>
          <div data-sg-drag>
            <div className="sg-sheet__grabber" aria-hidden="true" />
            {(shownSlot(title) || shownSlot(leading) || shownSlot(trailing)) && (
              <div className="sg-sheet__header">
                {leading ?? <span />}
                {shownSlot(title) && <h2 id={`${id}-t`} className="sg-sheet__title">{title}</h2>}
                {trailing ?? <span />}
              </div>
            )}
          </div>
          <div ref={scroller.ref} className="sg-sheet__body">{children}</div>
        </div>
      </div>
    </Portal>
  );
});

/* ================================================================================================ Menu */
type MenuCtx = { select: (onSelect?: () => void) => void };
/* outside a Menu nothing is chosen */
const NO_MENU: MenuCtx = { select: () => {} };
const MenuContext = /* @__PURE__ */ createContext<MenuCtx>(NO_MENU);
/* the radio group an item sits in: its items are menuitemradio, and the one whose value is the group's is checked.
   Each Menu resets it, so a menu opened from inside a group does not inherit it through its portal */
type MenuRadioCtx = { value: string | undefined; onChange: ((value: string) => void) | undefined };
const MenuRadioContext = /* @__PURE__ */ createContext<MenuRadioCtx | null>(null);

/* a button's attributes (name, form) apart from its type and popover target: a menu item never submits or resets a
   form, and a disabled one (still focusable) must not open a popover */
/* what both kinds of item take */
type MenuItemOwn = {
  /** an icon before the text */
  icon?: ReactNode;
  /** quiet text at the end, e.g. a keyboard shortcut */
  hint?: ReactNode;
  /** 'danger' colours a destructive item; 'neutral' (the default) is a plain one */
  tone?: 'neutral' | 'danger';
  /** unavailable: it cannot be chosen, and a link item loses its `href` (it cannot be followed) */
  disabled?: boolean;
  /** called when the item is chosen, after the menu has asked to close (and after a radio group's `onChange`) */
  onSelect?: () => void;
};
/* checked, value and href end in a full stop here, and the link item's start with a capital: the reference runs a
   union's texts for one option together, the link item's after these */
/** A menu item that does something: a `<button>`. */
export type MenuItemButtonProps = MenuItemOwn & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect' | 'type' | 'value' | 'disabled' | 'popoverTarget' | 'popoverTargetAction'> & {
  /** set (true or false) to make a checkable item (menuitemcheckbox) with a check mark when true. Inside a
      `MenuRadioGroup` it is ignored: the item is a radio (menuitemradio), checked when its `value` is the group's. */
  checked?: boolean;
  /** inside a `MenuRadioGroup`: what the group's `value` is when this item is the chosen one, and what its
      `onChange` receives when the item is chosen; unique within the group. Outside a group it is ignored. */
  value?: string;
  /** left out, the item is a button. */
  href?: undefined;
};
/** A menu item that goes somewhere: an `<a>`, with a link's own actions (the browser's context menu for a link, a
    middle click, dragging the address, the address shown on hover). It takes a button item's attributes and events
    (one set of types, so a handler written inline is typed either way); they go on the anchor. */
export type MenuItemLinkProps = MenuItemOwn & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect' | 'type' | 'value' | 'disabled' | 'popoverTarget' | 'popoverTargetAction'> & {
  /** With `href`, the item is a link: an `<a>` with the menu item's role, a path's drawn by the ThemeProvider's `linkComponent`. Choosing it (a click, Enter or Space) asks the menu to close and lets the browser follow the link, a modifier key's new
      tab included (with Space, as the browser allows a scripted click: Safari follows it in the same tab); a middle click or the link's context menu leaves the menu open. It is used as given: an address
      from a model, a tool or a user should be checked first (React 18 renders a `javascript:` href). Inside a
      `MenuRadioGroup` the link options are ignored: a choice there is a radio */
  href: string;
  /** with `href`: where the link opens. '_blank' (a new tab or window) adds `noopener` to `rel`, and says in the item's
      description that it opens a new tab (not for a download), as Link does */
  target?: AnchorHTMLAttributes<HTMLAnchorElement>['target'];
  /** with `href`: how the linked page relates to this one, e.g. 'nofollow' */
  rel?: string;
  /** with `href`: download the linked file instead of opening it, optionally under this name */
  download?: boolean | string;
  /** Not with `href`: a link is not a choice. */
  checked?: never;
  /** Not with `href`: a link is not a choice. */
  value?: never;
};
/** A menu item: a button (`MenuItemButtonProps`), or a link with `href` (`MenuItemLinkProps`). Its ref is the element
    rendered: the button, or the anchor. */
export type MenuItemProps = MenuItemButtonProps | MenuItemLinkProps;
/* What a commit is about to replace is read just before it (getSnapshotBeforeUpdate, the one moment React gives before
   it changes the page, as Breadcrumbs' BeforeCommit). Draws only its children. */
class BeforeCommit extends Component<{ take: () => void; children: ReactNode }> {
  getSnapshotBeforeUpdate() { this.props.take(); return null; }
  componentDidUpdate() {}
  render() { return this.props.children; }
}
/* A ref per form, so that a ref written inline is given the element of its form (a button item's, as it has always
   been, or a link item's); one for either element fits both, as a wrapper that passes an href or none needs */
type EitherRef = RefObject<HTMLButtonElement | HTMLAnchorElement | null>;
type MenuItemComponent = ForwardRefExoticComponent<(MenuItemButtonProps & { ref?: Ref<HTMLButtonElement> | EitherRef }) | (MenuItemLinkProps & { ref?: Ref<HTMLAnchorElement> | EitherRef })>;
export const MenuItem = /* @__PURE__ */ forwardRef<HTMLButtonElement | HTMLAnchorElement, MenuItemProps>(function MenuItem({ tone = 'neutral', ...props }, ref) {
  const { icon, hint, disabled, checked: checkedProp, value, onSelect, onClick, onKeyDown, onKeyUp, onAuxClick, onBlur, children, className, href, target, rel, download, ...rest } = props as MenuItemButtonProps & Omit<MenuItemLinkProps, 'href' | 'checked' | 'value' | keyof MenuItemOwn> & { href?: string };
  const menu = useContext(MenuContext);
  const radio = useContext(MenuRadioContext);
  /* a link, unless a radio group makes it a choice */
  const link = href !== undefined && !radio, linkFor = useLinkFor();
  /* what draws it: disabled, a link has no address, for a router's link neither */
  const Comp = (!link ? 'button' : disabled ? 'a' : linkFor(href, target, download)) as ElementType;
  useDevWarning('MenuItem', 'href in a radio group', () => href !== undefined && !!radio && '`href` is ignored inside a MenuRadioGroup, where an item is a radio');
  useDevWarning('MenuItem', 'checked with href', () => link && checkedProp !== undefined && '`checked` is ignored with `href`: a link is not a choice');
  /* in a group, the group's value alone says which item is checked and whether choosing one changes anything */
  const on = radio ? value !== undefined && radio.value === value : link ? undefined : checkedProp;
  const role = radio ? 'menuitemradio' : on === undefined ? 'menuitem' : 'menuitemcheckbox';
  /* choosing a radio item tells its group first (only when it changes the choice), then the item's own onSelect */
  const choose = radio && value !== undefined && !on ? () => { radio.onChange?.(value); onSelect?.(); } : onSelect;
  /* in a group, its role and checked state are the group's: a role or aria-checked passed in would announce a
     choice the check marks do not show; a link's are its own as well */
  const { role: roleProp, 'aria-checked': ariaChecked, ...attrs } = rest as typeof rest & { role?: string; 'aria-checked'?: unknown };
  const own = radio || link ? attrs : rest;
  /* a link to a new tab says so in its description, as Link and Card do (not for a download) */
  const { notice, attrs: linkAttrs } = useNewTab('sg-menu-item', { target: link && !disabled ? target : undefined, rel, download, describedBy: (rest as { 'aria-describedby'?: string })['aria-describedby'] });
  const space = useRef(false);
  /* the app's onClick runs first and can keep the menu open with preventDefault (which also keeps a link from being
     followed); it no longer replaces choosing. A disabled item, still focusable, is inert: no onClick, and no click for
     what is around it (as Button) */
  const click = (e: ReactMouseEvent<HTMLElement>) => { if (disabled) { e.preventDefault(); e.stopPropagation(); return; } (onClick as ((e: ReactMouseEvent<HTMLElement>) => void) | undefined)?.(e); if (e.defaultPrevented) return;
    devWarn(space, 'MenuItem', 'outside a Menu', () => menu === NO_MENU && !!choose && !!(onSelect || radio?.onChange) && `it was chosen, but ${onSelect ? 'its `onSelect`' : 'the `onChange` of its group'} was not called: put it in a Menu or a ContextMenu`);
    menu.select(choose);
  };
  const body = (
    <>
      {icon}
      <span className="sg-menu__item-label">{children}</span>
      {hint && <span className="sg-menu__item-hint">{hint}</span>}
      {on && <CheckIcon className="sg-menu__check" />}
      {link && notice}
    </>
  );
  /* An item that becomes a link, or stops being one, is a new element (an <a> for a <button>, or back), as is a link
     that the app's link component draws and then does not (it is disabled, say): one that had
     the focus gives it to the new one, when it has gone nowhere else (the app's doing) */
  const self = useRef<HTMLElement | null>(null);
  const mine = useMemo(() => mergeRefs<HTMLElement>(ref as Ref<HTMLElement>, self), [ref]);
  const was = useRef(Comp), focusedThen = useRef(false);
  const take = () => { focusedThen.current = was.current !== Comp && !!self.current && isFocused(self.current); };
  useIsoLayoutEffect(() => {
    if (was.current === Comp) return;
    was.current = Comp;
    /* a Space held on the old element is not a press on the new one */
    space.current = false;
    const el = self.current, kept = focusedThen.current;
    focusedThen.current = false;
    if (!kept || !el) return;
    const now = deepActive(el.ownerDocument);
    if (!now || now === el.ownerDocument.body || now === el.ownerDocument.documentElement) el.focus({ preventScroll: true });
  }, [Comp]);
  const keep = (el: ReactElement) => <BeforeCommit take={take}>{el}</BeforeCommit>;
  if (link) {
    /* Space chooses a link item as it does a button item: held, the page does not scroll; let go on the item, it is
       followed once (a held key's repeats do nothing). Enter is the link's own */
    const keyDown = (e: KeyboardEvent<HTMLAnchorElement>) => {
      (onKeyDown as ((e: KeyboardEvent<HTMLAnchorElement>) => void) | undefined)?.(e);
      if (e.key !== ' ') return;
      /* a press the app took is not one: nor is a held key's repeat */
      if (e.defaultPrevented) { space.current = false; return; }
      e.preventDefault();
      if (!e.repeat && !disabled) space.current = true;
    };
    const keyUp = (e: KeyboardEvent<HTMLAnchorElement>) => {
      (onKeyUp as ((e: KeyboardEvent<HTMLAnchorElement>) => void) | undefined)?.(e);
      if (e.key !== ' ' || !space.current) return;
      space.current = false;
      /* a click with the keys held as it is let go, so that a modifier opens a new tab or window as it does with a
         click (and the app's onClick reads them) */
      const { ctrlKey, metaKey, shiftKey, altKey } = e;
      const el = e.currentTarget, view = el.ownerDocument.defaultView;
      if (!e.defaultPrevented && !disabled && view && isFocused(el)) el.dispatchEvent(new view.MouseEvent('click', { bubbles: true, cancelable: true, composed: true, ctrlKey, metaKey, shiftKey, altKey }));
    };
    return keep(
      <Comp ref={mine as Ref<HTMLAnchorElement>} {...(own as AnchorHTMLAttributes<HTMLAnchorElement>)} role="menuitem" aria-disabled={disabled || undefined} tabIndex={-1}
        data-tone={plainTone(tone) ? undefined : tone} className={cx('sg-menu__item', className)}
        /* disabled: no address to follow, by any of a link's ways */
        href={disabled ? undefined : href} target={disabled ? undefined : target} rel={disabled ? undefined : linkAttrs.rel} download={disabled ? undefined : download}
        aria-describedby={linkAttrs['aria-describedby']}
        onClick={click} onKeyDown={keyDown} onKeyUp={keyUp}
        /* a Space let go after the focus has left is not a press on it */
        onBlur={(e: FocusEvent<HTMLAnchorElement>) => { space.current = false; (onBlur as ((e: FocusEvent<HTMLAnchorElement>) => void) | undefined)?.(e); }}
        /* disabled: inert to a middle click too (no onAuxClick, none for what is around it) */
        onAuxClick={(e: ReactMouseEvent<HTMLAnchorElement>) => { if (disabled) { e.preventDefault(); e.stopPropagation(); return; } (onAuxClick as ((e: ReactMouseEvent<HTMLAnchorElement>) => void) | undefined)?.(e); }}>
        {body}
      </Comp>
    );
  }
  return keep(
    <button ref={mine as Ref<HTMLButtonElement>} role={role} aria-checked={on} aria-disabled={disabled || undefined} tabIndex={-1}
      data-tone={plainTone(tone) ? undefined : tone} className={cx('sg-menu__item', className)} {...(own as ButtonHTMLAttributes<HTMLButtonElement>)} type="button"
      onClick={click} onKeyDown={onKeyDown as ButtonHTMLAttributes<HTMLButtonElement>['onKeyDown']} onKeyUp={onKeyUp as ButtonHTMLAttributes<HTMLButtonElement>['onKeyUp']} onAuxClick={onAuxClick as ButtonHTMLAttributes<HTMLButtonElement>['onAuxClick']} onBlur={onBlur as ButtonHTMLAttributes<HTMLButtonElement>['onBlur']}>
      {body}
    </button>
  );
}) as MenuItemComponent;
export type MenuSeparatorProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'>;
/** A line between groups of items in a Menu or ContextMenu (role separator). */
export const MenuSeparator = /* @__PURE__ */ forwardRef<HTMLDivElement, MenuSeparatorProps>(function MenuSeparator({ className, ...rest }, ref) {
  return <div ref={ref} {...rest} className={cx('sg-menu__sep', className)} role="separator" />;
});
export type MenuLabelProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  children: ReactNode;
  /** lets a group in the menu be named by this label (`aria-labelledby`) */
  id?: string;
};
export const MenuLabel = /* @__PURE__ */ forwardRef<HTMLDivElement, MenuLabelProps>(function MenuLabel({ children, className, ...rest }, ref) {
  return <div ref={ref} {...rest} className={cx('sg-menu__label', className)} role="presentation">{children}</div>;
});

export type MenuRadioGroupProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue'> & {
  /** the chosen item's `value`; that item is checked, and it alone (an item's own `checked` is ignored in a group).
      Left out (or matching no item), none is. Each item's `value` is unique within the group */
  value?: string;
  /** called with an item's `value` when it is chosen and is not already the chosen one, after the menu has asked to
      close and before the item's `onSelect` */
  onChange?: (value: string) => void;
  /** a quiet heading above the items (as `MenuLabel`); it names the group */
  label?: ReactNode;
  /** the group's accessible name when it has no `label`, or in place of the name the label gives (then it must
      contain the label's text as a word, WCAG 2.5.3) */
  'aria-label'?: string;
  /** the items, each a `MenuItem` with a `value` */
  children: ReactNode;
};
/** Items where only one is chosen (a model, a sort order, a travel mode): a group (role="group") of menuitemradio
    items, so assistive technology announces them as radios in one set. Controlled only: the menu's content is
    unmounted while it is closed, so the choice lives with the app. */
export const MenuRadioGroup = /* @__PURE__ */ forwardRef<HTMLDivElement, MenuRadioGroupProps>(function MenuRadioGroup({ value, onChange, label, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, children, ...rest }, ref) {
  const id = useStableId('sg-menu-g');
  /* the callback is part of the context value, so it commits together with the value it belongs to */
  const ctx = useMemo<MenuRadioCtx>(() => ({ value, onChange }), [value, onChange]);
  const named = !!ariaLabel?.trim();
  /* a label of 0 is still a label */
  const hasLabel = label != null && label !== false && label !== true && label !== '';
  return (
    <div ref={ref} {...rest} role="group" aria-label={named ? ariaLabel : undefined} aria-labelledby={named ? undefined : hasLabel ? `${id}-l` : labelledBy}>
      {hasLabel && <MenuLabel id={`${id}-l`}>{label}</MenuLabel>}
      <MenuRadioContext.Provider value={ctx}>{children}</MenuRadioContext.Provider>
    </div>
  );
});

/* what was typed into each open menu panel, and when: letters typed within 600 ms make one search, as in a Select.
   Each opening starts afresh (a panel reopened while it is still leaving is the same element) */
/* the items the focus can go to: not a disabled one, nor one the app hides */
const menuItems = (p: HTMLElement) => Array.from(p.querySelectorAll<HTMLElement>('.sg-menu__item:not([aria-disabled="true"])')).filter(canLand);
/* the focus given to an item: false when the item refused it (hidden by what is around it); true also where the app's own
   focus handler sent it on, which keeps its choice */
const took = (x: HTMLElement, options?: FocusOptions) => {
  let got = false;
  const on = () => { got = true; };
  x.addEventListener('focus', on, true); x.focus(options); x.removeEventListener('focus', on, true);
  return isFocused(x) || (got && x.ownerDocument.activeElement !== x.ownerDocument.body);
};
const menuTyped = new WeakMap<HTMLElement, { buf: string; t: number }>();
function menuKeys(e: KeyboardEvent<HTMLElement>) {
  /* not a key from a menu opened inside this one: it bubbles here through its portal, and has moved its own focus */
  if (!e.currentTarget.contains(e.target as Node)) return;
  const items = menuItems(e.currentTarget), at = activeIn(e.currentTarget) as HTMLElement;
  let i = items.indexOf(at), n = -1;
  /* the focus on an item disabled (or hidden) since: its place is between the ones either side of it */
  if (i < 0) {
    const all = [...e.currentTarget.querySelectorAll<HTMLElement>('.sg-menu__item')], from = all.indexOf(at);
    if (from >= 0) i = items.filter((x) => all.indexOf(x) < from).length - 0.5;
  }
  if (e.key === 'ArrowDown') { if (items.length) n = (Math.floor(i) + 1) % items.length; }
  else if (e.key === 'ArrowUp') { n = Math.ceil(i) - 1; if (n < 0) n = items.length - 1; }
  else if (e.key === 'Home') n = 0;
  else if (e.key === 'End') n = items.length - 1;
  else if (e.key.length === 1 && /\S/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
    /* type-ahead as in Select and the wheels (startsWithTyped): a few letters typed quickly find the item that starts
       with them, a repeated letter cycles through the items that start with it, and a Hangul consonant on its own
       finds the syllables it begins (ㅈ finds 저장). An item is matched by its label, not its hint (a shortcut) */
    const now = performance.now(), was = menuTyped.get(e.currentTarget), key = e.key.toLocaleLowerCase();
    const text = (it: HTMLElement) => ((it.querySelector('.sg-menu__item-label') ?? it).textContent ?? '').trim().toLocaleLowerCase();
    const find = (buf: string) => {
      const single = buf.length > 1 && [...buf].every((c) => c === buf[0]) ? buf[0] : buf;
      /* a longer search may still match the focused item; one letter moves on */
      const at = single.length > 1 && Number.isInteger(i) ? i - 1 : i;
      const order = [...items.keys()].filter((j) => j > at).concat([...items.keys()].filter((j) => j <= at));
      return order.find((j) => startsWithTyped(text(items[j]), single)) ?? -1;
    };
    let buf = (was && now - was.t <= 600 ? was.buf : '') + key;
    n = find(buf);
    /* a search that finds nothing is not kept: "x" then "s" looks for "s" */
    if (n < 0 && buf !== key) n = find(buf = key);
    menuTyped.set(e.currentTarget, { buf, t: now });
  }
  if (n < 0) return;
  e.preventDefault();
  if (e.key.length === 1) { items[n].focus(); return; }
  /* on past one that refuses, the way the key goes */
  const by = e.key === 'ArrowUp' || e.key === 'End' ? items.length - 1 : 1;
  for (let k = 0; k < items.length; k++) { if (took(items[(n + k * by) % items.length])) return; }
}

export type MenuProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  /** whether it is open (controlled). Use with `onClose`. The button that opens it is the app's: open it on ArrowDown
      too, not only on a click, and prevent the key's default, so that the page does not scroll */
  open: boolean;
  onClose: (reason: CloseReason) => void;
  /** the element (or a DOMRect in viewport coordinates) the panel opens next to and follows; a click on it does
      not close the panel, and the panel closes when it leaves the layout. Changed from one element to another while
      open, the panel closes; from a point or none, it moves to the new anchor; set to none, it keeps the anchor it
      has (a ref React has let go of, as while Suspense hides the page, reads none). `ref.current` is read when the
      owner renders, and setting a ref does not render: for a panel open from the first render, keep the element in
      state (`ref={setAnchor}`) */
  anchor: Anchor;
  placement?: Placement;
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
  /** keep the page from scrolling while the menu is open (used by ContextMenu, whose lifted item and scrim
      are a moment of focus). Read as the menu opens: a change while it is open counts from the next opening */
  lockScroll?: boolean;
};

/* Tab from inside an anchored panel goes to its layer's own Tab (useAnchored's `tab`); not a Tab the content already
   took (a text area that indents), nor one from a list opened inside it */
function onTab(e: KeyboardEvent<HTMLElement>) {
  if (e.key !== 'Tab' || e.defaultPrevented || !e.currentTarget.contains(e.target as Node)) return;
  if (tabFrom(deepActive() as HTMLElement, e.shiftKey)) e.preventDefault();
}

export const Menu = /* @__PURE__ */ forwardRef<HTMLDivElement, MenuProps>(function Menu({ open, onClose, anchor, placement = 'bottom-start', children, className, lockScroll, onKeyDown, ...rest }, ref) {
  const lightRef = useGlassLight();
  const { panel, mounted } = useAnchored(open, anchor, placement, onClose, (p) => {
    menuTyped.delete(p);
    /* the first that takes it (one can still refuse: hidden by what is around it) */
    const first = menuItems(p).find((x) => took(x, { preventScroll: true })), list = p.querySelector<HTMLElement>(':scope > [data-sg-content]');
    if (!first) p.focus({ preventScroll: true });
    /* into view in the menu's own list, once it is placed (its height is capped then): past disabled items that fill
       it, or where it was scrolled to before it was opened again */
    if (first && list && isFocused(first)) revealFocus(list, first, true);
  }, { lockScroll, tab: 'close' });
  const ctx = useMemo<MenuCtx>(() => ({ select: (fn) => { onClose('select'); fn?.(); } }), [onClose]);
  const panelRef = useMemo(() => mergeRefs(ref, panel, lightRef), [ref, panel, lightRef]);
  if (!mounted) return null;
  return (
    <Portal className="sg-portal--passthrough sg-portal--anchored">
      <MenuContext.Provider value={ctx}>
        <div ref={panelRef} {...rest} role="menu" tabIndex={-1} className={cx('sg-menu', glassClass('strong'), className)}
          onKeyDown={chain(onKeyDown, (e) => (e.key === 'Tab' ? onTab(e) : menuKeys(e)))}>
          {/* a menu opened from inside a radio group starts outside any group */}
          <div data-sg-content><MenuRadioContext.Provider value={null}>{children}</MenuRadioContext.Provider></div>
        </div>
      </MenuContext.Provider>
    </Portal>
  );
});

/* ================================================================================================ Popover */
export type PopoverProps = Omit<MenuProps, 'aria-label' | 'lockScroll' | 'open'> & {
  open: boolean;
  'aria-label'?: string;
  /** the id of a heading inside that names the popover (in place of `aria-label`) */
  'aria-labelledby'?: string;
  /** how wide it is: a number is px, a string any CSS length; never wider than the screen less 12 px each side.
      Left out, it fits its content, up to 340 px */
  width?: number | string;
};
export const Popover = /* @__PURE__ */ forwardRef<HTMLDivElement, PopoverProps>(function Popover({ open, onClose, anchor, placement = 'bottom', width, children, className, style, onKeyDown, ...rest }, ref) {
  const lightRef = useGlassLight();
  /* Tab past the last stop (or Shift+Tab before the first) leaves the popover: its portal sits outside the page's
     order and outside a dialog's focus trap, so the browser's Tab would carry focus off the page */
  const { panel, mounted } = useAnchored(open, anchor, placement, onClose, (p) => { (firstStop(p) ?? p).focus({ preventScroll: true }); }, { tab: 'edge' });
  const panelRef = useMemo(() => mergeRefs(ref, panel, lightRef), [ref, panel, lightRef]);
  if (!mounted) return null;
  return (
    <Portal className="sg-portal--passthrough sg-portal--anchored">
      <div ref={panelRef} {...rest} role="dialog" tabIndex={-1} className={cx('sg-popover', width != null && 'sg-popover--sized', glassClass('strong'), className)}
        style={width != null ? { ...style, '--_w': typeof width === 'number' ? `${width}px` : width } as CSSProperties : style} onKeyDown={chain(onKeyDown, onTab)}>
        <div data-sg-content>{children}</div>
      </div>
    </Portal>
  );
});

/* ================================================================================================ Action sheet */
/** one row of an ActionSheet (its `actions`) */
export type ActionSheetAction = {
  /** the row's text */
  label: ReactNode;
  /** called when the row is chosen, after the sheet has asked to close (onClose with 'action') */
  onSelect?: () => void;
  /** 'danger' draws the row in the danger colour, for a destructive action; 'neutral' (the default) is a plain row */
  tone?: 'neutral' | 'danger';
  /** an icon before the label */
  icon?: ReactNode;
  /** the row cannot be chosen */
  disabled?: boolean;
};
export type ActionSheetProps = Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'role' | 'children'> & {
  open: boolean; onClose: (reason: CloseReason) => void;
  /** a quiet heading above the actions; it names the sheet */
  title?: ReactNode;
  /** a line under the title: what the choice is about */
  message?: ReactNode;
  /** the rows, top to bottom; choosing one closes the sheet (onClose 'action'), then calls its onSelect */
  actions: readonly ActionSheetAction[];
  /** words of its own: `cancel`, the text of the closing row at the foot, which takes focus when the sheet opens
      (default "Cancel") */
  labels?: { cancel?: ReactNode };
  /** deprecated, the old name of `labels.cancel`, which wins where both are given
      @deprecated use `labels.cancel` */
  cancelLabel?: ReactNode;
  /** the sheet's accessible name when it has no `title` */
  'aria-label'?: string;
  /** the id of an element that names the sheet, when it has no `title` (in place of `aria-label`) */
  'aria-labelledby'?: string;
};
/** A heading and a list of actions to choose from, over the page: at the bottom of the screen, or in the centre of one
    900 px wide or more. For actions that belong to a button, use a Menu, which opens beside it. */
export const ActionSheet = /* @__PURE__ */ forwardRef<HTMLDivElement, ActionSheetProps>(function ActionSheet({ open, onClose, title, message, actions, labels, cancelLabel: cancelOld, 'aria-label': ariaLabel, 'aria-labelledby': labelledBy, className, onKeyDown: appKeyDown, ...rest }, ref) {
  const words = useMessages(), cancelProp = labels?.cancel !== undefined ? labels.cancel : cancelOld, cancelLabel = cancelProp ?? words.cancel, lang = useWordLang();
  const box = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null);
  const release = useRelease(box);
  const id = useStableId('sg-as');
  const l1 = useGlassLight();
  const boxRef = useMemo(() => mergeRefs(ref, box, l1), [ref, l1]);
  const close = useLatest(onClose);   /* Escape calls the latest onClose */
  const { mounted, stray, keep } = useOverlayLifecycle(open, (from) => {
    const b = box.current!;
    scrimIn(scrim.current);
    const pop = pushLayer(() => close.current('escape'), true, b);
    const trap = trapFocus(b, b.querySelector<HTMLElement>('[data-cancel]'), from);
    release.set(() => { pop(); trap(); }, { hide: () => pop.pause(true), show: () => { pop.pause(false); trap.resume(); } });
    return wideScreen()?.matches ? enterCentre(b) : enterEdge(b, 'translateY(calc(100% + 24px))', 'smooth');   /* re-opened mid-exit: from where it is (#106) */
  }, () => {
    release.run();
    const b = box.current!, screen = wideScreen();
    const leave = (moved?: boolean) => (screen?.matches ? exitCentre(b, scrim.current, moved) : exitEdge(b, 'translateY(calc(100% + 24px))', timing.actionSheetOut, undefined, scrim.current));
    /* the window taken across 900 px on the way out: its place changes at once, and it leaves as it does from there (the
       slide, from the centre, would end with half of it on the screen). Gone when the last of them ends */
    let out = leave();
    const crossed = () => { if (b.isConnected) out = leave(true); };
    screen?.addEventListener?.('change', crossed);
    const gone = async () => { for (let was; was !== out;) { was = out; await was; } screen?.removeEventListener?.('change', crossed); };
    return gone();
  }, release);
  useDevWarning('ActionSheet', 'no name', ({ namelessPanel }) => namelessPanel(open && mounted, title, labelledBy, labelledBy ? undefined : ariaLabel));
  if (!mounted) return null;
  /* arrows move between the rows like a menu (Tab still works); Home / End go to the ends */
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = Array.from(box.current?.querySelectorAll<HTMLButtonElement>('.sg-actionsheet__action:not(:disabled)') ?? []);
    const i = rows.indexOf(activeIn(box.current) as HTMLButtonElement);
    const t = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? (i < 0 ? rows.length - 1 : i - 1) : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : null;
    if (t === null || !rows.length) return;
    e.preventDefault(); rows[(t + rows.length) % rows.length].focus();
  };
  /* the first row reached from the keyboard (Home, a wrap, Tab) brings the heading back with it on a short screen, as
     much of it as fits with the row whole: the browser's own scroll shows the row alone. Not when a press focuses it:
     the row would move from under the pointer before the click */
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const list = e.currentTarget, first = list.querySelector<HTMLElement>('.sg-actionsheet__action:not(:disabled)');
    if (e.target !== first || !first || !first.matches(':focus-visible')) return;
    const bottom = first.getBoundingClientRect().bottom - list.getBoundingClientRect().top + list.scrollTop;
    list.scrollTop = Math.max(0, bottom - list.clientHeight);
  };
  return (
    <Portal>
      <div ref={scrim} className="sg-scrim" onMouseDown={(e) => keep(e.nativeEvent)} onClick={(e) => { if (!stray(e.nativeEvent)) onClose('backdrop'); }} />
      <div className="sg-actionsheet-wrap">
        {/* one glass panel: a heading, the actions as menu rows, and a quiet close row at the foot. Taller than the screen,
            the heading and the rows scroll together above the close row, which stays */}
        <div ref={boxRef} {...rest} className={cx('sg-actionsheet', glassClass('strong', false, 'overlay'), className)} role="dialog" aria-modal="true" tabIndex={-1}
          aria-labelledby={shownSlot(title) ? `${id}-t` : labelledBy} aria-label={shownSlot(title) || labelledBy ? undefined : ariaLabel} onKeyDown={chain(appKeyDown, onKeyDown)}>
          <div className="sg-actionsheet__list" onFocus={onFocus}>
            {(shownSlot(title) || shownSlot(message)) && (
              <div className="sg-actionsheet__head">
                {shownSlot(title) && <p id={`${id}-t`} className="sg-actionsheet__title">{title}</p>}
                {shownSlot(message) && <p className="sg-actionsheet__message">{message}</p>}
              </div>
            )}
            {actions.map((a, i) => (
              <button key={i} type="button" className="sg-actionsheet__action" data-tone={a.tone === 'danger' ? 'danger' : undefined} disabled={a.disabled} onClick={() => { onClose('action'); a.onSelect?.(); }}>
                {a.icon && <span className="sg-actionsheet__icon" aria-hidden="true">{a.icon}</span>}<span className="sg-actionsheet__label">{a.label}</span>
              </button>
            ))}
          </div>
          <div className="sg-actionsheet__sep" role="presentation" />
          <button type="button" data-cancel className="sg-actionsheet__action sg-actionsheet__action--cancel" lang={lang(cancelProp, words, 'cancel')} onClick={() => onClose('action')}>{cancelLabel}</button>
        </div>
      </div>
    </Portal>
  );
});

/* ================================================================================================ Context menu */
/* The lifted item is a copy of the element's nodes as they are (cloneNode, not its markup read back), so form
   controls show their current values and nothing is parsed from text. The copy is only drawn: it must not act as a
   second instance of what it shows, so it
   - carries no id (an id inside an SVG is renamed, with the url(#…) and href="#…" references to it in the copy's
     attributes, so that gradients, clips and <use> still draw once the original is gone), no name, form or
     autofocus: no duplicate ids, no second member of a radio group or a form;
   - sits in an inert lift (with its aria-hidden: nothing in it takes the focus or is read);
   - loads and plays nothing anew: an <iframe>, <object>, <embed> or <audio> is drawn as an empty box of its size, a
     <video> as its current frame (an empty box before it has one), a <canvas> with its pixels; the item itself may
     be one of these (previewSelector).
   Limits: an image keeps its source, which the browser normally has from showing it; a defined custom element is
   created anew in the copy, as cloneNode does, so one that loads or plays something of its own does so again; an
   SVG reference written in a stylesheet (a <style> element, the page's CSS) still points at the original. Scroll
   offsets are read here and put back once the copy is in the page (scrollers, as copied, start at the top) */
type LiftCopy = { node: Element; scrolls: [Element, number, number][] };
let lifts = 0;
function liftCopy(src: Element): LiftCopy {
  /* in a fragment, so that the item itself can be replaced like any element in it */
  const frag = document.createDocumentFragment();
  frag.append(src.cloneNode(true));
  const from = [src, ...src.querySelectorAll('*')], to = [frag.firstElementChild!, ...frag.firstElementChild!.querySelectorAll('*')];
  const scrolls: LiftCopy['scrolls'] = [], renamed = new Map<string, string>(), suffix = `-sg-lift-${++lifts}`;
  const selects: [HTMLSelectElement, HTMLSelectElement][] = [];
  const box = (s: Element) => {
    const r = s.getBoundingClientRect(), b = document.createElement('span');
    for (const a of ['class', 'style']) { const v = s.getAttribute(a); if (v !== null) b.setAttribute(a, v); }
    const d = getComputedStyle(s).display;
    b.style.display = d === 'inline' ? 'inline-block' : d;
    b.style.width = `${r.width}px`; b.style.height = `${r.height}px`; b.style.background = 'var(--sg-fill)';
    return b;
  };
  /* a video's frame as it is now, in a canvas of the video's box; the box when there is no frame yet */
  const still = (s: HTMLVideoElement): Element => {
    if (s.readyState < 2 || !s.videoWidth) return box(s);
    try {
      const r = s.getBoundingClientRect(), f = document.createElement('canvas');
      f.width = s.videoWidth; f.height = s.videoHeight;
      f.getContext('2d')?.drawImage(s, 0, 0);
      for (const a of ['class', 'style']) { const v = s.getAttribute(a); if (v !== null) f.setAttribute(a, v); }
      f.style.width = `${r.width}px`; f.style.height = `${r.height}px`; f.style.objectFit = getComputedStyle(s).objectFit;
      return f;
    } catch { return box(s); }
  };
  for (let i = 0; i < from.length && i < to.length; i++) {
    const s = from[i], c = to[i];
    if (s.scrollTop || s.scrollLeft) scrolls.push([c, s.scrollTop, s.scrollLeft]);
    const id = c.getAttribute('id');
    if (id !== null) {
      if (c instanceof SVGElement && !(c instanceof SVGSVGElement)) { renamed.set(id, id + suffix); c.setAttribute('id', id + suffix); }
      else c.removeAttribute('id');
    }
    for (const a of ['name', 'form', 'autofocus']) c.removeAttribute(a);
    if (s instanceof HTMLInputElement && c instanceof HTMLInputElement) {
      if (s.type !== 'file') c.value = s.value;
      c.checked = s.checked; c.indeterminate = s.indeterminate;
    } else if (s instanceof HTMLTextAreaElement && c instanceof HTMLTextAreaElement) c.value = s.value;
    else if (s instanceof HTMLSelectElement && c instanceof HTMLSelectElement) selects.push([s, c]);
    else if (s instanceof HTMLVideoElement) c.replaceWith(still(s));
    else if (s instanceof HTMLCanvasElement && c instanceof HTMLCanvasElement) {
      try { if (s.width && s.height) c.getContext('2d')?.drawImage(s, 0, 0); } catch { /* left blank */ }
    } else if (/^(IFRAME|OBJECT|EMBED|AUDIO)$/.test(s.tagName)) c.replaceWith(box(s));
  }
  /* each option as chosen, then a single select's index, which can be -1 (setting options one by one cannot) */
  for (const [s, c] of selects) {
    [...s.options].forEach((o, k) => { if (c.options[k]) c.options[k].selected = o.selected; });
    if (!s.multiple) c.selectedIndex = s.selectedIndex;
  }
  const node = frag.firstElementChild!;
  if (renamed.size) {
    const ids = [...renamed.keys()].map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    const ref = new RegExp(`url\\(\\s*(['"]?)\\s*#(${ids})\\s*\\1\\s*\\)`, 'g');
    for (const c of [node, ...node.querySelectorAll('*')]) {
      for (const a of [...c.attributes]) {
        if (a.localName === 'href' && a.value.startsWith('#') && renamed.has(a.value.slice(1))) a.value = `#${renamed.get(a.value.slice(1))}`;
        else if (a.value.includes('url(')) a.value = a.value.replace(ref, (_m, q: string, k: string) => `url(${q}#${renamed.get(k)}${q})`);
      }
    }
  }
  return { node, scrolls };
}

export type ContextMenuProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  /** the menu's content: MenuItem, MenuLabel and MenuSeparator elements */
  menu: ReactNode;
  /** a single element; a long press, a right-click, Shift+F10 or the Menu key opens the menu. One that can take focus
      (a button, a link, a row with tabIndex) gets aria-keyshortcuts="Shift+F10 ContextMenu" added to its own; one
      that cannot opens the menu by pointer only, so offer its actions on a focusable control as well (an actions
      button, say). An HTML element (a `<tr>`, an `<li>`) is left where it is; a component's element is wrapped in a
      `<span style="display: contents">`, which a table or a list does not take: there, put the HTML element here and
      the component inside it */
  children: ReactElement;
  /** element inside the child to lift (defaults to the whole child) */
  previewSelector?: string;
  'aria-label'?: string;
};

export const ContextMenu = /* @__PURE__ */ forwardRef<HTMLDivElement, ContextMenuProps>(function ContextMenu({ menu, children, previewSelector, ...rest }, ref) {
  const host = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<{ open: boolean; rect: DOMRect | null; clone: LiftCopy | null; radius: string; dir?: 'ltr' | 'rtl' }>({ open: false, rect: null, clone: null, radius: '' });
  const lift = useRef<HTMLDivElement>(null), scrim = useRef<HTMLDivElement>(null);
  /* the scrim and the lifted item have their own portal, under the menu's: one opening for both, so the two stay
     together when another overlay is put above or below the menu (#104) */
  const parent = useContext(PortalOrder);
  const [order] = useState(() => createLayerOrder(parent));
  /* an HTML element is reached by its ref. A component's is found in a wrapper: it may not pass a ref on */
  const direct = isValidElement(children) && typeof children.type === 'string';
  const item = useRef<HTMLElement>(null), childRef = direct ? refOf<HTMLElement>(children) : undefined;
  const itemRef = useMemo(() => mergeRefs(item, childRef), [childRef]);
  const target = () => item.current ?? (host.current?.firstElementChild as HTMLElement | null | undefined) ?? null;
  const openings = useRef(0);
  const openMenu = useCallback(() => {
    openings.current++;
    const t = target();
    if (!t) return;
    const src = (previewSelector ? t.querySelector(previewSelector) : null) ?? t;
    /* the copy keeps the item's own corners (a list row's, a card's), which its clip and shadow follow, and is written the way
       the item is, not the way its portal is */
    setState({ open: true, rect: src.getBoundingClientRect(), clone: liftCopy(src), radius: getComputedStyle(src).borderRadius, dir: dirOf(src) });
  }, [previewSelector]);
  const opener = useLatest(openMenu);
  /* the listeners sit on the child's element, which the child can replace (a re-render with another root element):
     looked for after each render, and by a watch on the wrapper's own children, they move to the new one */
  const bound = useRef<{ el: HTMLElement | null; off: () => void }>({ el: null, off: () => {} });
  const bind = () => {
    const t = target();
    if (t === bound.current.el) return;
    bound.current.off(); bound.current = { el: t, off: () => {} };
    if (!t) return;
    const offLong = longPress(t, () => opener.current());
    const ctx = (e: MouseEvent) => { e.preventDefault(); opener.current(); };
    const key = (e: globalThis.KeyboardEvent) => { if ((e.shiftKey && e.key === 'F10') || e.key === 'ContextMenu') { e.preventDefault(); opener.current(); } };
    t.addEventListener('contextmenu', ctx); t.addEventListener('keydown', key);
    /* a child that can take the focus (tabIndex -1 too: a row of a roving list) announces the keys that open the menu,
       after its own (aria-keyshortcuts), and gets its own back when it leaves; kept up to date as the same element
       is disabled, enabled or given other keys of its own. No aria-haspopup: its ordinary press does something else
       (opens the photo) */
    /* `own`: the child's own keys, as its props last set them; `mine`: the changes this effect made, whose records
       are passed over in order (any other change to the attribute is the child's) */
    let own = t.getAttribute('aria-keyshortcuts'), mine = 0;
    const announce = () => {
      const keys = (own ?? '').split(/\s+/).filter(Boolean);
      const focusable = t.hasAttribute('tabindex') || t.tabIndex >= 0 || (t.isContentEditable ?? /^(|true|plaintext-only)$/i.test(t.getAttribute('contenteditable') ?? 'false'));   /* jsdom has no isContentEditable */
      if (focusable && !t.matches(':disabled')) for (const k of ['Shift+F10', 'ContextMenu']) if (!keys.includes(k)) keys.push(k);
      const next = keys.length ? keys.join(' ') : null;
      if (next === t.getAttribute('aria-keyshortcuts')) return;
      mine++;
      if (next === null) t.removeAttribute('aria-keyshortcuts'); else t.setAttribute('aria-keyshortcuts', next);
    };
    const read = (records: MutationRecord[]) => {
      for (const r of records) {
        if (r.attributeName !== 'aria-keyshortcuts') continue;
        if (mine > 0) mine--; else own = t.getAttribute('aria-keyshortcuts');
      }
    };
    const watch = new MutationObserver((records) => { read(records); announce(); });
    watch.observe(t, { attributes: true, attributeFilter: ['aria-keyshortcuts', 'disabled', 'tabindex', 'contenteditable'] });
    announce();   /* after the watch starts, so that its own first change is among the records it passes over */
    bound.current.off = () => {
      read(watch.takeRecords()); offLong(); watch.disconnect();   /* a change in the same turn as the unbinding counts */ t.removeEventListener('contextmenu', ctx); t.removeEventListener('keydown', key);
      if (own === null) t.removeAttribute('aria-keyshortcuts'); else t.setAttribute('aria-keyshortcuts', own);
    };
  };
  /* in the commit, before a press can reach an element that has just come */
  useIsoLayoutEffect(bind);
  useIsoLayoutEffect(() => {
    if (direct || !host.current) return;
    const mo = new MutationObserver(() => bind());
    mo.observe(host.current, { childList: true });
    return () => mo.disconnect();
  }, [direct]);   // eslint-disable-line react-hooks/exhaustive-deps
  useIsoLayoutEffect(() => () => { bound.current.off(); bound.current = { el: null, off: () => {} }; }, []);
  /* the copy goes into the lift as it is drawn, its scrollers put back where the item's were */
  useIsoLayoutEffect(() => {
    const l = lift.current, c = state.clone;
    if (!l || !c || !state.rect) return;
    l.setAttribute('inert', '');   /* set here, the same in React 18 and 19 */
    if (l.firstChild !== c.node) l.replaceChildren(c.node);
    for (const [e, top, left] of c.scrolls) {
      if (typeof e.scrollTo === 'function') e.scrollTo({ top, left, behavior: 'instant' }); else { e.scrollTop = top; e.scrollLeft = left; }
    }
  }, [state.clone, state.rect]);
  useIsoLayoutEffect(() => {
    if (!state.open || !lift.current) return;
    scrimIn(scrim.current);
    if (scrim.current) scrim.current.style.pointerEvents = 'auto';
    if (!prefersReducedMotion(lift.current)) animate(lift.current, [{ transform: 'scale(1)' }, { transform: 'scale(1.03)' }], 'bouncy', { fill: 'both' });   /* held lifted while open */
  }, [state.open]);
  const close = () => {
    const clear = scrimOut(scrim.current, timing.liftReturn, easing.settle);   /* with the lifted item, settling back */
    /* fading out with the lifted item: no longer a target, so it cannot take a press meant for what is opened above
       meanwhile (its portal is kept by the menu's only while the menu has a layer) */
    if (scrim.current) scrim.current.style.pointerEvents = 'none';
    /* the lifted item gone once it is back, unless the menu was opened again meanwhile (its own lift) */
    const n = openings.current, gone = () => { if (openings.current === n) setState((s) => ({ ...s, rect: null, clone: null })); };   /* the copy let go with it */
    if (lift.current && prefersReducedMotion(lift.current)) clear.then(gone);   /* it never lifted: with the scrim */
    else if (lift.current) {
      play(lift.current, [{ transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: timing.liftReturn, easing: easing.settle, fill: 'both' })
        .finished.then(gone, gone);
    }
    setState((s) => ({ ...s, open: false }));
  };
  const r = state.rect;
  /* the menu anchors below the lifted item, or above it when there is no room */
  const anchorRect = r ? new DOMRect(r.left, r.top - 6, r.width, r.height + 12) : null;
  return (
    <>
      {direct ? cloneElement(children, { ref: itemRef } as object) : <span ref={host} style={{ display: 'contents' }}>{children}</span>}
      {/* not the child's: a tooltip on it is an opening of its own */}
      <SharedPortalOrder.Provider value={order}>
      {r && (
        <Portal className="sg-portal--passthrough">
          <div ref={scrim} className="sg-scrim" style={{ pointerEvents: 'auto' }} />
          <div ref={lift} className="sg-lift" dir={state.dir} style={{ left: r.left, top: r.top, width: r.width, height: r.height, borderRadius: state.radius || undefined }} aria-hidden="true" />
        </Portal>
      )}
      {/* anchored to a point: the item that opened it gives the menu its writing direction */}
      <AnchorSource.Provider value={target}>
        <Menu ref={ref} {...rest} open={state.open} onClose={close} anchor={anchorRect} placement="bottom-start" lockScroll>{menu}</Menu>
      </AnchorSource.Provider>
      </SharedPortalOrder.Provider>
    </>
  );
});

/* ================================================================================================ Toast */
/** What a toast shows and for how long: the argument of the function useToast returns */
export type ToastOptions = {
  /** the main line */
  title: ReactNode;
  /** a smaller line under the title */
  description?: ReactNode;
  /** 'info' (default), 'success' or 'danger', each with its own icon. Once shown, a 'danger' toast is announced
      assertively (the Toaster's alert region) and the others politely (its status region): the title, the
      description, then the action's label */
  tone?: 'info' | 'success' | 'danger';
  /** an icon in place of the tone's own */
  icon?: ReactNode;
  /** a button on the toast: pressing it calls `onClick`, then dismisses the toast. A toast with an action stays
      until it is dismissed unless a finite `duration` is given; with one, make the action reachable another way
      too, as someone may not get to it in time */
  action?: { label: string; onClick: () => void };
  /** how long it stays, in ms (default 4000, or until dismissed for a toast with an action); the timer pauses while
      the pointer is over the toasts or focus is inside one. Infinity keeps it until it is dismissed. At most three
      show at once until the pile is opened, and a new one always does: it sends away the oldest timed toast or, when every one shown stays
      until dismissed, puts the oldest behind the others, where a button at the stack's edge counts them and shows
      them. The toast that holds the focus keeps its place */
  duration?: number;
};
/* out: on its way out (pushed past the three shown, or dismissed), so it leaves as a toast leaves; piled: behind the
   ones shown, still there to be dismissed or acted on; toPile: on its way there (out, for as long as it leaves; it
   turns round where it is when a place comes free meanwhile, or the pile is opened) */
type ToastItem = ToastOptions & { id: number; out?: boolean; piled?: boolean; toPile?: boolean };
const SHOWN = 3;
/* stays until it is dismissed: Infinity, or an action and no duration (#303) */
const stays = (t: ToastOptions) => !Number.isFinite(t.duration ?? (t.action ? Infinity : 4000));
const hasPlace = (t: ToastItem) => !t.out && !t.piled;
/* a new toast always gets a place. With three shown, the oldest timed one leaves for it, or, when they all stay, the
   oldest goes to the pile; never the one that holds the focus (read as the state is updated, not when toast() was
   called). One sent away before it was ever drawn (a burst of toasts in one go) does not come up only to leave, and
   with the pile open one going there is in the same column still, so it leaves nothing */
function admit(l: ToastItem[], t: ToastItem, focused: () => number, drawn: Set<number>, open: boolean): ToastItem[] {
  const shown = l.filter(hasPlace);
  if (shown.length < SHOWN) return [...l, t];
  const held = focused(), free = shown.filter((x) => x.id !== held), v = free.find((x) => !stays(x)) ?? free[0];
  const gone: ToastItem[] = !drawn.has(v.id) || (open && stays(v)) ? (stays(v) ? [{ ...v, piled: true }] : [])
    : [{ ...v, out: true, toPile: stays(v) }];
  return [...l.flatMap((x) => (x.id === v.id ? gone : [x])), t];
}
/* one shown has been closed: the newest of the pile comes back to its place. Only for one that stays, which someone
   closed: when a timed toast leaves by itself nothing else moves. (With none left to show, the pile gives one too.) */
function refill(l: ToastItem[], closed: ToastItem | undefined): ToastItem[] {
  const shown = l.filter(hasPlace), next = l.filter((x) => (x.piled && !x.out) || x.toPile).at(-1);
  if (!next || shown.length >= SHOWN || !closed || closed.piled || (!stays(closed) && shown.length)) return l;
  return l.map((x) => (x.id !== next.id ? x : { ...x, out: false, toPile: false, piled: false }));
}
/* one is leaving for good: dismissed, acted on, or its time is up; also one on its way to the pile (an action that
   shows a toast of its own sends the one it is on there before it is done) */
function closeOne(l: ToastItem[], id: number): ToastItem[] {
  const one = l.find((t) => t.id === id);
  if (!one || (one.out && !one.toPile)) return l;
  return refill(l.map((t) => (t === one ? { ...t, out: true, toPile: false } : t)), one.toPile ? undefined : one);
}
/* with no Toaster the toast is lost: said once for the page, however many places show one */
const unshown = {};
const noToaster = (_: ToastOptions) => { devWarn(unshown, 'useToast', 'no Toaster', () => 'a toast was not shown, as there is no Toaster around the component that shows it: wrap the app in one'); return () => {}; };
const ToastCtx = /* @__PURE__ */ createContext<(t: ToastOptions) => () => void>(noToaster);
/** Shows toasts in the nearest Toaster: `const toast = useToast(); const dismiss = toast({ title: 'Saved' })`.
    @returns a function that shows a toast and returns a function that dismisses that toast. Outside a Toaster both
    do nothing (in development the console says so, once) */
export const useToast = () => useContext(ToastCtx);
/* what a toast needs from its toaster: whether its clock is held (the pointer is over the toasts or the focus is in
   one, WCAG 2.2.1), and where to give the focus back when it leaves with the focus in it */
type ToasterCtx = { held: boolean; giveBack: () => void; announce: (alert: boolean, words: string) => () => void; leaving: (id: number) => void; drawn: Set<number>; pile: () => HTMLElement | null; pressed: { at: number; x: number; y: number } };

/* the element the focus last left, as itself: a focus event names the one it came from (relatedTarget) as seen from
   the toasts, which for a control inside a shadow root is its host, and the host cannot take the focus back */
let lastLeft: EventTarget | null = null, leftHeard = 0;
const onLeft = (e: Event) => { lastLeft = eventOrigin(e); };
const hearLeft = () => {
  if (leftHeard++ === 0 && typeof document !== 'undefined') document.addEventListener('focusout', onLeft, true);
  return () => { if (--leftHeard === 0) { document.removeEventListener('focusout', onLeft, true); lastLeft = null; } };
};
/* ---- the toasts keep clear of the top modal panel's handles (#469): a drawer's header and resize grip, a sheet's
   grabber and header. The stack stays on its edge; where a toast would cover one, the whole stack moves inward until
   it is 8 px past it, measured from the stack's own place each time (so it never chases itself): the place the
   stylesheet gives it, which an app moves with `--sg-toaster-inset` on a screen with a bar at that edge (#600; the
   library does not look for bars: where a screen's bar goes is the app's). Layout boxes, not drawn ones: a panel
   sliding in or dragged to dismiss is measured at rest, and a toast entering where it will sit. While the top drawer
   is resized the stack holds where it is, and is placed again once the drawer is let go. A MediaViewer's are what its
   bar holds (Close, the count, the app's actions), not the bar, which is a shade across the screen with room between
   them (#620). They count while a tap has hidden them as well: they come back where they were, and the toasts do not
   jump at each tap. */
const KEEP_CLEAR = '.sg-drawer__header, .sg-drawer__grip, [data-sg-drag], .sg-media__bar > *';
type Box = { l: number; t: number; r: number; b: number };
/* an element's box in the viewport by layout (offsets, and the borders of the boxes they are measured from;
   transforms left out) */
function layoutBox(e: HTMLElement): Box {
  let l = 0, t = 0;
  for (let n: HTMLElement | null = e; n; ) {
    l += n.offsetLeft; t += n.offsetTop;
    const up = n.offsetParent as HTMLElement | null;
    if (up) { l += up.clientLeft; t += up.clientTop; }
    n = up;
  }
  return { l, t, r: l + e.offsetWidth, b: t + e.offsetHeight };
}
/* the top modal panel the reader sees, if any */
function topModal(doc: Document): HTMLElement | undefined {
  const covered = (e: Element) => !!closestDeep(e, '[inert], [aria-hidden="true"]');
  return [...doc.querySelectorAll<HTMLElement>('[aria-modal="true"]')].reverse()
    .find((m) => !covered(m) && m.offsetWidth > 0 && getComputedStyle(m).visibility !== 'hidden');
}
/* how far (px, inward) the stack moves from where the stylesheet puts it: 0 when it covers none of the top panel's
   handles; and whether it is clear of them there, 8 px past each it would cover (not, when there was no room in
   sight for that and it took the nearest place there was). null to hold it where it is (the panel being resized) */
function clearance(region: HTMLElement, edge: 'top' | 'bottom', now: number): { by: number; clear: boolean } | null {
  const top = topModal(region.ownerDocument);
  if (top?.hasAttribute('data-resizing')) return null;
  const keep = top ? [...top.querySelectorAll<HTMLElement>(KEEP_CLEAR)].filter((e) => e.offsetWidth > 0 && e.offsetHeight > 0).map(layoutBox) : [];
  if (!keep.length) return { by: 0, clear: true };
  /* the cards where they would be with no move (the stack is now `now` px in from its edge) */
  const back = edge === 'top' ? -now : now;
  /* (opened, the stack takes the pointer and scrolls: its whole box counts) */
  const boxes = [...region.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.offsetWidth > 0).filter((c, _, all) => !c.hasAttribute('data-leaving') || all.every((x) => x.hasAttribute('data-leaving'))).map(layoutBox);
  if (boxes.length && region.hasAttribute('data-open')) boxes.splice(0, boxes.length, layoutBox(region));
  const cards = boxes.map((c) => ({ ...c, t: c.t + back, b: c.b + back }));
  if (!cards.length) return { by: 0, clear: true };
  /* moved only where a card covers a handle, then 8 px past it; each move can bring a card onto another handle, so
     until nothing is covered (at most once per card and handle) */
  let shift = 0;
  for (let i = 0; i <= cards.length * keep.length; i++) {
    let more = 0;
    for (const c of cards) {
      const t = c.t + (edge === 'top' ? shift : -shift), b = c.b + (edge === 'top' ? shift : -shift);
      for (const k of keep) {
        if (c.r <= k.l || c.l >= k.r || b <= k.t || t >= k.b) continue;
        more = Math.max(more, edge === 'top' ? k.b + 8 - t : b - (k.t - 8));
      }
    }
    if (more <= 0) break;
    shift += more;
  }
  /* never out of sight: as far as the stack can go and still be in the part of the page the reader sees (less a
     pinch zoom or a phone's keyboard), measured as the boxes are (the layout viewport's coordinates) */
  const vv = region.ownerDocument.defaultView?.visualViewport, vTop = vv ? vv.offsetTop : 0;
  const vBottom = vTop + (vv ? vv.height : region.ownerDocument.defaultView?.innerHeight ?? 0);
  const room = Math.max(0, edge === 'top' ? vBottom - 12 - Math.max(...cards.map((c) => c.b)) : Math.min(...cards.map((c) => c.t)) - (vTop + 12));
  if (shift <= room) return { by: shift, clear: true };
  /* no room for all of it: the least move in sight that covers nothing (just past a handle, or touching it), else as
     far as there is room for */
  const covers = (s: number) => cards.some((c) => keep.some((k) => {
    const t = c.t + (edge === 'top' ? s : -s), b = c.b + (edge === 'top' ? s : -s);
    return !(c.r <= k.l || c.l >= k.r || b <= k.t || t >= k.b);
  }));
  /* (and not short of the part in sight, where a pinch zoom has panned it away from the edge) */
  const least = Math.max(0, edge === 'top' ? vTop + 12 - Math.min(...cards.map((c) => c.t)) : Math.max(...cards.map((c) => c.b)) - (vBottom - 12));
  const tries = [0, ...cards.flatMap((c) => keep.flatMap((k) => (edge === 'top' ? [k.b + 8 - c.t, k.b - c.t] : [c.b - (k.t - 8), c.b - k.t])))]
    .filter((s) => s >= (least <= room ? least : 0) && s <= room).sort((a, b) => a - b);
  return { by: tries.find((s) => !covers(s)) ?? room, clear: false };
}
/* the opened stack scrolls: a card cut by an end of it is closed there (as short as what is in sight, its corners and
   rim at the cut) and its content fades towards the cut, where a flat cut through the glass and the words looked broken.
   Its glass does not fade: the page would show through, over the words. Not a mask on the stack: the cards in one do
   not blur the page. The layout is left as it is (the stylesheet clips by these lengths) */
function closeCuts(r: HTMLElement): () => void {
  const cards = [...r.children].filter((c): c is HTMLElement => c instanceof HTMLElement && c.matches('.sg-toast, .sg-toast-pile'));
  const clear = (c: HTMLElement) => { if (!c.hasAttribute('data-sg-cut')) return; c.removeAttribute('data-sg-cut'); for (const v of ['--_cs', '--_ce', '--_ch', '--_co']) c.style.removeProperty(v); };
  const place = (moved = false) => {
    /* (a scrollbar that takes room takes it from both sides, and the stack is wider by as much; none with nothing to scroll) */
    r.toggleAttribute('data-sg-scrolls', r.scrollHeight > r.clientHeight);
    const bar = r.offsetWidth - r.clientWidth, view = r.clientHeight, at = r.scrollTop;
    const cuts = cards.map((c) => { const y = c.offsetTop - at, h = c.offsetHeight; return { c, h, s: Math.max(0, -y), e: Math.max(0, y + h - view), kids: moved && c.hasAttribute('data-sg-cut') ? [] : [...c.children].map((k) => (k as HTMLElement).offsetTop) }; });
    r.style.setProperty('--_bar', `${bar}px`);
    for (const { c, h, s, e, kids } of cuts) {
      if (s + e < 0.5 || s + e >= h) { clear(c); continue; }
      kids.forEach((y, i) => (c.children[i] as HTMLElement).style.setProperty('--_y', `${y}px`));
      c.style.setProperty('--_cs', `${s}px`); c.style.setProperty('--_ce', `${e}px`); c.style.setProperty('--_ch', `${h}px`);
      c.style.setProperty('--_co', String(Math.min(1, (h - s - e) / (c.matches('.sg-toast') ? 16 : h))));
      c.setAttribute('data-sg-cut', '');
    }
  };
  place();
  const scrolled = () => place(true);
  r.addEventListener('scroll', scrolled, { passive: true });
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => place()) : null;   /* missing in jsdom (#818) */
  ro?.observe(r);
  for (const c of cards) ro?.observe(c, { box: 'border-box' });
  return () => { r.removeEventListener('scroll', scrolled); ro?.disconnect(); cards.forEach(clear); r.removeAttribute('data-sg-scrolls'); r.style.removeProperty('--_bar'); };
}
/* an inline style as the app gave it, compared with the one before: the same declarations, in any order */
function sameStyle(a: CSSProperties | undefined, b: CSSProperties | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && Object.is((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export type ToasterProps = Omit<HTMLAttributes<HTMLDivElement>, 'role'> & {
  children?: ReactNode;
  /** the edge the toasts appear at, and swipe towards to dismiss. When the stack would cover the top modal panel's
      handles (a Drawer's header and resize grip, a Sheet's grabber and header, the controls and the count at the top
      of a MediaViewer), it moves inward just past them, as far as there is room. A bottom stack can cover a composer
      at the bottom of the window: keep `"top"` on such a screen, or set `--sg-toaster-inset` (see ComposerDock) */
  position?: 'top' | 'bottom';
};
/** Wrap the app in it once: `useToast()` then shows toasts from anywhere inside it, in a stack at the top or the
    bottom edge of the window, above every overlay. While a modal is open, Tab goes from its last control to the
    toasts' buttons and on to its first. The stack starts 12 px from the top edge or 16 px from the
    bottom one, or at the safe-area inset where that is larger. A floating bar sits at the same 12 px and an attached
    one at the edge itself, so a toast at a bar's edge covers the bar's buttons: on a screen with a bar at the
    toasts' edge, set the CSS variable `--sg-toaster-inset` to where the stack should start, which is the bar's
    distance from the edge plus its height plus 8 px. It is a CSS length, written with its unit:
    `style={{ '--sg-toaster-inset': '76px' } as CSSProperties}`. One variable serves either `position`, and the stack
    comes no nearer the edge than without it. Set it on the Toaster (`style`, or a class given as `className`) or on
    the page's root: the toasts are drawn in a portal in `<body>`, so a value on an element around the app does not
    reach them. A modal's handles (see `position`) come before the bar: on a screen too short for the stack to be
    clear of them from the inset, the stack is placed as if no inset were set, for as long as that is so. When the
    value changes, the stack follows at once. How far it has moved past a modal's handles is worked out again only
    when the stack is next placed: at once for a change of the Toaster's own `style` or `className`; for a value
    changed anywhere else (a class on the page's root), not until a toast or a panel comes, goes or changes size, or
    the window is resized, and until then a toast may cover a handle it was clear of. While the topmost modal drawer is
    being resized it is not worked out at all: the stack keeps that move until the drawer is let go. */
export const Toaster = /* @__PURE__ */ forwardRef<HTMLDivElement, ToasterProps>(function Toaster({ children, position = 'top', className, 'aria-label': ariaLabel, onPointerEnter, onPointerLeave, onFocus, onBlur, 'aria-labelledby': labelledBy, ...rest }, ref) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const words = useMessages();
  /* its built-in name in the language it is written in, on a label of its own: on the region, the toasts would be read in it */
  const nameLang = useWordLang()(labelledBy ?? (ariaLabel?.trim() ? ariaLabel : undefined), words, 'notifications'), nameId = useStableId('sg-toaster');
  /* the pile opened, by its button; closed again once it is empty */
  const [opened, setOpened] = useState(false);
  const piled = items.some((t) => t.piled || t.toPile), open = opened && piled, openNow = useLatest(open);
  useEffect(() => { if (opened && !piled) setOpened(false); }, [opened, piled]);
  /* it has left: gone, or behind the others */
  const remove = useCallback((id: number) => setItems((l) => l.flatMap((t) => {
    if (t.id !== id || !t.out) return [t];   /* (called back in the same go as its exit ended) */
    if (t.toPile) return [{ ...t, out: false, toPile: false, piled: true }];
    drawn.current.delete(id);
    return [];
  })), []);
  /* dismissing (by the app) lets a shown toast leave as a toast leaves rather than cutting it from the list, and gives
     its place to one of the pile; one out of sight in the pile is taken from it */
  const dismiss = useCallback((id: number) => setItems((l) => {
    const one = l.find((t) => t.id === id);
    if (one?.piled && !one.out && !openNow.current) { drawn.current.delete(id); return l.filter((t) => t !== one); }
    return closeOne(l, id);
  }), []);
  const region = useRef<HTMLDivElement>(null);
  const regionRef = useMemo(() => mergeRefs(ref, region), [ref]);
  /* the toasts drawn and not yet gone (each adds itself as it mounts; remove takes it out) */
  const drawn = useRef(new Set<number>());
  const push = useCallback((t: ToastOptions) => {
    const id = ++seq.current;
    /* the toast the focus is in keeps its place (it is not sent away under the keyboard) */
    const focused = () => {
      const r = region.current, a = r?.ownerDocument.activeElement;
      return r && a && r.contains(a) ? Number((a.closest('[data-toast]') as HTMLElement | null)?.dataset.toast ?? -1) : -1;
    };
    setItems((l) => admit(l, { ...t, id }, focused, drawn.current, openNow.current));
    return () => dismiss(id);
  }, [dismiss]);
  /* one announcer for the toasts, kept on the page (empty until a toast comes): words put into a live region that is
     already there are read; a region added with its words often is not (VoiceOver, #311). Each toast's words are
     added once it is shown, and taken away a while later; the channels are not atomic, so a new line is read alone,
     not with the lines still in it. Returns a function that takes the words back (not yet said, or still there) */
  const polite = useRef<HTMLDivElement>(null), urgent = useRef<HTMLDivElement>(null);
  const pending = useRef(new Set<() => void>());
  const announce = useCallback((alert: boolean, said: string) => {
    const box = (alert ? urgent : polite).current;
    if (!box || !said) return () => {};
    const line = box.ownerDocument.createElement('p');
    let gone = 0;
    const put = window.setTimeout(() => {
      line.textContent = said;
      box.appendChild(line);
      gone = window.setTimeout(drop, 10000);
    }, 100);
    function drop() { clearTimeout(put); clearTimeout(gone); line.remove(); pending.current.delete(drop); }
    pending.current.add(drop);
    return drop;
  }, []);
  useEffect(() => () => { for (const d of [...pending.current]) d(); }, []);
  /* a toast that has begun to leave by itself (its time, its dismiss button, its action, a swipe) gives up its place
     at once, so an arrival during its exit takes that place without sending another away */
  const leavingOne = useCallback((id: number) => setItems((l) => closeOne(l, id)), []);
  /* the clock stops while the pointer is over a toast or the focus is in one, and runs on from where it was after */
  const [hover, setHover] = useState(false), [focusIn, setFocusIn] = useState(false);
  /* where the focus came from into the toasts: it goes back there when the toast that holds it leaves */
  const from = useRef<HTMLElement | null>(null);
  /* and the modal that was in, which says where to go once it has closed and taken that control out with it */
  const fromIn = useRef<HTMLElement | null>(null);
  useEffect(hearLeft, []);
  const giveBack = useCallback(() => {
    /* out of a modal closed meanwhile, to where that one gives the focus back */
    let f = pastClosed(from.current);
    if (!f?.isConnected && fromIn.current) f = pastClosed(fromIn.current);
    from.current = fromIn.current = null;
    /* not one a newer modal has since covered (the layer stack hides what is under it): the top modal panel then */
    const covered = (e: Element) => !!closestDeep(e, '[inert], [aria-hidden="true"]');   /* through the hosts it is in */
    if (f?.isConnected && !covered(f) && (canFocus(f) || f.hasAttribute('tabindex'))) f.focus({ preventScroll: true });
    if (f && isFocused(f)) return;
    const top = [...document.querySelectorAll<HTMLElement>('[aria-modal="true"]')].reverse().find((m) => !covered(m));
    top?.focus({ preventScroll: true });
  }, []);
  /* a toast taken away under the pointer or with the focus leaves no pointerleave or blur behind it: while held, the
     next element the pointer comes over says whether it is still on the toasts, and once the stack changes, the page
     says where the focus is */
  useEffect(() => {
    if (!hover) return;
    const over = (e: PointerEvent) => { if (!region.current?.contains(e.target as Node | null)) setHover(false); };
    document.addEventListener('pointerover', over, true);
    return () => document.removeEventListener('pointerover', over, true);
  }, [hover]);
  useEffect(() => {
    const r = region.current;
    if (!focusIn || !r) return;
    const check = () => { if (!r.contains(document.activeElement)) setFocusIn(false); };
    check();
    const mo = new MutationObserver(check);
    mo.observe(r, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [focusIn]);
  const pile = useRef<HTMLButtonElement>(null), pressed = useRef({ at: -1e9, x: 0, y: 0 });
  const ctx = useMemo<ToasterCtx>(() => ({ held: hover || focusIn, giveBack, announce, leaving: leavingOne, drawn: drawn.current, pile: () => pile.current, pressed: pressed.current }), [hover, focusIn, giveBack, announce, leavingOne]);
  /* clear of the top modal panel's handles (above): placed before paint as the toasts change, and again as the page
     changes under them, while there are toasts */
  const shown = items.length > 0;
  /* open, the stack scrolls once it is taller than its share of the window; a new toast is brought into view */
  const newest = items.at(-1)?.id ?? 0, seen = useRef(0);
  useIsoLayoutEffect(() => {
    const r = region.current, came = newest > seen.current;
    seen.current = Math.max(seen.current, newest);
    const on = r && activeIn(r);
    /* (not from under the keyboard: what has the focus stays in sight) */
    if (came && r && openNow.current && !(on && r.contains(on) && (on.closest('[data-toast]') || on.matches(':focus-visible')))) r.scrollTop = position === 'top' ? r.scrollHeight : -r.scrollHeight;
  }, [newest]);
  /* its button takes the page's focus back with it when it goes. It counts one on its way there too: the others move
     once, to where they are with the button in place */
  const waiting = items.filter((t) => (t.piled && !t.out) || t.toPile);
  useIsoLayoutEffect(() => (open && region.current ? closeCuts(region.current) : undefined), [open, items, position]);
  /* with a modal open, Tab goes from its last control to the toasts', and from there to its first (#605 R-065) */
  useIsoLayoutEffect(() => (shown && region.current ? tabBeside(region.current) : undefined), [shown]);
  const shiftNow = useRef(0);
  /* the top panel's handles come before the app's bar (#600): where the stack cannot be 8 px clear of them from the
     app's inset (a short screen: the room the inset takes is the room it needed), it is placed from its own distance
     from the edge instead, as if no inset were set (`--_toast-inset: 0px`, which the stylesheet reads before the
     app's), and moved from there: never worse than without an inset. Each placing starts from the app's inset again,
     so the stack is back at it once the panel is gone or leaves room, or the last toast has left; the second measure
     is made only when the first found no such place */
  const atEdge = useRef(false);
  const placeStack = useCallback(() => {
    const r = region.current;
    if (!r) return;
    /* held (the panel being resized): as it is, its place from the edge too, with nothing written or measured */
    if (atEdge.current && topModal(r.ownerDocument)?.hasAttribute('data-resizing')) return;
    if (atEdge.current) r.style.removeProperty('--_toast-inset');
    let c = clearance(r, position, shiftNow.current);
    if (c === null) return;
    atEdge.current = !c.clear;
    if (!c.clear) { r.style.setProperty('--_toast-inset', '0px'); c = clearance(r, position, shiftNow.current) ?? c; }
    /* whole pixels, and the same number kept as set (the next measure takes it back off) */
    const px = Math.round(c.by);
    if (px === shiftNow.current) return;
    shiftNow.current = px;
    r.style.setProperty('--_clear', `${px}px`);
  }, [position]);
  /* placed as the toasts change (or the edge), and, while there are toasts, when the app moves the stack through the
     Toaster's own style or class (`--sg-toaster-inset`, #600): what it covers from its new place may differ. The style
     and the class are compared with the ones last committed (the same declarations, not the same object: an inline
     style is a new object at every render); once for a render that changes both the toasts and the style. An inset set
     anywhere else is not watched for */
  const last = useRef<{ items: ToastItem[]; open: boolean; place: () => void; className?: string; style?: CSSProperties } | null>(null);
  useIsoLayoutEffect(() => {
    const was = last.current, style = rest.style;
    last.current = { items, open, place: placeStack, className, style };
    if (!was || was.items !== items || was.open !== open || was.place !== placeStack || (shown && (was.className !== className || !sameStyle(was.style, style)))) placeStack();
  });
  useEffect(() => {
    const r = region.current;
    if (!shown || !r) { if (r && shiftNow.current) { shiftNow.current = 0; r.style.removeProperty('--_clear'); } return; }
    const doc = r.ownerDocument, win = doc.defaultView, vv = win?.visualViewport;
    let raf = 0;
    const soon = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(placeStack); };
    /* what is watched: the toasts' own size, the top panel and its handles (their sizes, a drawer let go, its side
       changed); the page's own content is not (a stream of messages under a toast costs nothing here) */
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(soon) : null;   /* missing in jsdom (#818) */
    let watched: HTMLElement | undefined;
    const observeAll = () => {
      if (!ro) return;
      ro.disconnect();
      ro.observe(r);
      for (const c of r.children) ro.observe(c, { box: 'border-box' });   /* each toast: one can grow sideways without the region changing */
      if (!watched) return;
      ro.observe(watched);
      for (const e of watched.querySelectorAll<HTMLElement>(KEEP_CLEAR)) ro.observe(e);
    };
    /* in the panel: a drawer let go, its side changed, a handle added or taken away (the rest of its content is not
       looked at) */
    const handle = (n: Node) => n instanceof Element && (n.matches(KEEP_CLEAR) || !!n.querySelector(KEEP_CLEAR));
    const inPanel = new MutationObserver((rs) => {
      /* (a node taken out of a viewer's bar no longer matches as its child: the bar it left says so) */
      if (!rs.some((x) => x.type === 'attributes' || (x.target as Element).matches('.sg-media__bar') || [...x.addedNodes, ...x.removedNodes].some(handle))) return;
      observeAll(); soon();
    });
    const watch = () => {
      const m = topModal(doc);
      if (m === watched) return;
      watched = m;
      inPanel.disconnect();
      observeAll();
      if (m) inPanel.observe(m.parentElement ?? m, { attributes: true, childList: true, subtree: true, attributeFilter: ['data-resizing', 'data-side'] });
    };
    watch();
    if (!watched) observeAll();   /* no panel yet: the toasts are watched all the same */
    /* the toasts themselves, as they come and go */
    const cards = new MutationObserver(() => { observeAll(); soon(); });
    cards.observe(r, { childList: true });
    /* panels coming and going (portals are the body's children), covered and uncovered (the layer stack marks the
       body's children inert or hidden) */
    const panels = new MutationObserver(() => { watch(); soon(); });
    panels.observe(doc.body, { childList: true });
    const marks = new MutationObserver(() => { watch(); soon(); });
    const markAll = () => { marks.disconnect(); for (const c of doc.body.children) marks.observe(c, { attributes: true, attributeFilter: ['inert', 'aria-hidden'] }); };
    markAll();
    const rewatch = new MutationObserver(markAll);
    rewatch.observe(doc.body, { childList: true });
    win?.addEventListener('resize', soon);
    vv?.addEventListener('resize', soon); vv?.addEventListener('scroll', soon);
    return () => {
      cancelAnimationFrame(raf); ro?.disconnect(); inPanel.disconnect(); cards.disconnect(); panels.disconnect(); marks.disconnect(); rewatch.disconnect();
      win?.removeEventListener('resize', soon); vv?.removeEventListener('resize', soon); vv?.removeEventListener('scroll', soon);
    };
  }, [shown, placeStack]);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <Portal className="sg-portal--passthrough sg-portal--toasts">
        {/* the pause on hover and focus always runs, followed by the app's handlers */}
        <div ref={regionRef} {...rest} data-open={open || undefined} className={cx('sg-toaster', position === 'bottom' && 'sg-toaster--bottom', open && 'sg-scroll--hover', className)} role="region" aria-label={nameLang ? undefined : ariaLabel?.trim() ? ariaLabel : words.notifications} aria-labelledby={nameLang ? nameId : labelledBy}
          onPointerEnter={(e) => { if (e.pointerType !== 'touch') setHover(true); onPointerEnter?.(e); }} onPointerLeave={(e) => { setHover(false); onPointerLeave?.(e); }}
          onFocus={(e) => { if (e.currentTarget.contains(e.target) && !e.currentTarget.contains(e.relatedTarget as Node | null)) { const rel = e.relatedTarget as HTMLElement | null, deep = lastLeft as HTMLElement | null; from.current = rel && deep && deep !== rel && containsDeep(rel, deep) ? deep : rel; fromIn.current = from.current && closestDeep(from.current, '[aria-modal="true"]') as HTMLElement | null; }
            /* (the pile's button keeps the focus after a press; that is not someone reading) */
            if (e.currentTarget.contains(e.target)) setFocusIn((e.target as Element) !== pile.current || (e.target as Element).matches(':focus-visible')); onFocus?.(e); }}
          onBlur={(e) => { if (e.currentTarget.contains(e.target) && !e.currentTarget.contains(e.relatedTarget as Node | null)) setFocusIn(false); onBlur?.(e); }}>
          {nameLang && <span id={nameId} lang={nameLang} hidden>{words.notifications}</span>}
          {waiting.length > 0 && <PileButton ref={pile} n={waiting.length} errors={waiting.every((t) => t.tone === 'danger')} open={open} onToggle={() => { setOpened(!open); if (!open) setItems((l) => l.map((t) => (t.toPile ? { ...t, out: false, toPile: false, piled: true } : t))); }} onGone={giveBack} />}
          {/* the piled ones too, hidden until the pile is opened: in their own places, so the stack reads in the order it came */}
          {items.map((t) => <ToastView key={t.id} t={t} edge={position} toaster={ctx} hidden={!!t.piled && !open} open={open} onDone={() => remove(t.id)} />)}
        </div>
        <div ref={polite} className="sg-visually-hidden" role="status" aria-atomic="false" />
        <div ref={urgent} className="sg-visually-hidden" role="alert" aria-atomic="false" />
      </Portal>
    </ToastCtx.Provider>
  );
});

/* the words a node says to a screen reader, near enough for an announcement: its text, an image's alt or a label in
   place of the text it covers, nothing from what is hidden */
function spoken(n: Node): string {
  if (n.nodeType === 3) return n.textContent ?? '';
  if (n.nodeType !== 1) return '';
  const e = n as Element;
  if (e.getAttribute('aria-hidden') === 'true' || e.hasAttribute('hidden')) return '';
  const label = e.getAttribute('aria-label');
  if (label) return ` ${label} `;
  if (e.localName === 'img') return ` ${e.getAttribute('alt') ?? ''} `;
  let s = '';
  for (const c of Array.from(e.childNodes)) s += spoken(c);
  return s;
}

/* the older toasts behind the others: the edge of a card past the first one's, with how many there are. Pressed, they
   join the column, oldest at the stack's edge */
const PileButton = /* @__PURE__ */ forwardRef<HTMLButtonElement, { n: number; errors: boolean; open: boolean; onToggle: () => void; onGone: () => void }>(function PileButton({ n, errors, open, onToggle, onGone }, ref) {
  const el = useRef<HTMLButtonElement>(null), refs = useMemo(() => mergeRefs(ref, el), [ref]);
  const words = useMessages(), lang = useWordLang(), gone = useLatest(onGone);
  useIsoLayoutEffect(() => {
    const e = el.current!;
    fade(e, 0, 1, timing.appear);
    /* (before it is taken out of the page, with the focus still in it) */
    return () => { if (isFocused(e)) gone.current(); };
  }, []);
  return (
    <button ref={refs} type="button" className="sg-toast-pile" aria-expanded={open}
      onClick={(e) => { if (open) e.currentTarget.focus({ preventScroll: true }); onToggle(); }}>
      {n > 1 && !open && <span className="sg-toast-pile__next" aria-hidden><span className={cx('sg-toast-pile__edge', glassClass('strong'))} /></span>}
      <span className={cx('sg-toast-pile__card', glassClass('strong'))} lang={lang(undefined, words, open ? 'showLess' : 'earlierToasts')}>
        {open ? words.showLess : words.earlierToasts(n, errors)}<ChevronDownIcon />
      </span>
    </button>
  );
});

/* a toast's place as the card of the pile's button, 6 px in from the stack's edge and 40 px narrower: where it goes as
   it joins the pile, and comes from. A tall one is cut to a card's height, or it would show between the others */
const asPile = (e: HTMLElement, edge: 'top' | 'bottom', from: number): Keyframe =>
  ({ transform: `translateY(${edge === 'top' ? 6 - from : from - 6}px) scale(${1 - 40 / (e.offsetWidth || 400)})`, transformOrigin: edge, ...cutTo(e, edge, 48) });
const cutTo = (e: HTMLElement, edge: 'top' | 'bottom', h: number): Keyframe => {
  const more = e.offsetHeight - h;
  return e.offsetHeight <= 56 ? {} : { clipPath: `inset(${edge === 'top' ? -40 : more || -40}px -40px ${edge === 'top' ? more || -40 : -40}px)` };
};
/* how far a toast's slot is from the edge the stack stands on */
const slotOf = (e: HTMLElement, edge: 'top' | 'bottom') => (edge === 'top' ? e.offsetTop : ((e.offsetParent as HTMLElement | null)?.offsetHeight ?? 0) - e.offsetTop - e.offsetHeight);

function ToastView({ t, edge, toaster, hidden, open, onDone }: { t: ToastItem; edge: 'top' | 'bottom'; toaster: ToasterCtx; hidden: boolean; open: boolean; onDone: () => void }) {
  const el = useRef<HTMLDivElement>(null);
  const lightRef = useGlassLight();
  const leaving = useRef(false), exit = useRef(0);
  const sign = edge === 'top' ? -1 : 1;
  /* its slot when the stack last changed, and the edge that is measured from */
  const last = useRef<{ edge: 'top' | 'bottom'; at: number } | null>(null);
  /* `sent`: by the toaster (pushed out, on its way to the pile, dismissed by the app), which knows already */
  const leave = useCallback((sent = false) => {
    if (leaving.current || !el.current) return;
    leaving.current = true;
    /* it leaves its slot at once and goes from where it is, so the others move once, straight to their new places
       (sent away, the stack has changed already: from the slot it had) */
    const e = el.current, slot = sent && last.current?.edge === edge ? last.current.at : slotOf(e, edge);
    Object.assign(e.style, { width: `${e.offsetWidth}px`, [edge]: `${slot}px` });
    e.setAttribute('data-leaving', '');
    if (!sent) toaster.leaving(t.id);
    /* the focus in it (its action, pressed or not) goes back to where it came from, not with it to the page; leaving,
       it takes no more focus or presses */
    if (el.current.contains(document.activeElement)) {
      /* from one of the opened pile, to the pile's button (in sight, at the start of the stack), not to another toast's:
         a second Enter would act on that one */
      const pile = t.piled ? toaster.pile() : null;
      if (pile) { pile.focus({ preventScroll: true }); (el.current.parentElement as HTMLElement).scrollTop = 0; } else toaster.giveBack();
    }
    el.current.inert = true;
    /* from where it is: part way in (pushed out as it came), dragged, or shown */
    const cs = getComputedStyle(el.current), from = cs.transform || 'none', opacity = cs.opacity === '' ? 1 : Number(cs.opacity);
    const reduced = prefersReducedMotion(el.current);
    /* (one that turned round is not done: its exit is cancelled) */
    const run = ++exit.current, done = () => { if (exit.current === run) onDone(); };
    /* (into the pile, its words go first: the button's come up where they were) */
    if (t.toPile && !reduced) for (const k of e.children) play(k, [{ opacity: 1 }, { opacity: 0 }], { duration: timing.toastOut / 2, fill: 'both' });
    play(el.current, reduced ? [{ opacity }, { opacity: 0 }] : t.toPile ? [{ transform: from, opacity, transformOrigin: edge, ...cutTo(e, edge, e.offsetHeight) }, { opacity, offset: 0.5 }, { ...asPile(e, edge, slot), opacity: 0 }] : [{ transform: from, opacity }, { transform: `translateY(${sign * 24}px) scale(0.96)`, opacity: 0 }], { duration: reduced ? timing.leave : timing.toastOut, easing: easing.exit, fill: 'both' })
      .finished.then(done, done);
  }, [onDone, sign, edge, toaster.giveBack, toaster.leaving, toaster.pile, toaster.pressed, t.id, t.piled, t.toPile]);
  const leaveNow = useLatest(leave), out = useLatest(sign);   /* the toaster may be moved to the other edge while it shows */
  useIsoLayoutEffect(() => {
    const e = el.current!;
    toaster.drawn.add(t.id);
    if (hidden) return;
    if (prefersReducedMotion(e)) fade(e, 0, 1, timing.appear);
    else animate(e, [{ transform: `translateY(${sign * 28}px) scale(0.94)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 'bouncy');
  }, []);
  /* into the pile and out of it: once there (or called back on its way), it lets go of its exit; shown again, it fades
     in at its place */
  const before = useRef({ hidden, out: !!t.out });
  useIsoLayoutEffect(() => {
    const e = el.current!, was = before.current, out = !!t.out;
    before.current = { hidden, out };
    /* given a place and sent away again before it was ever seen, or the pile closed over it as it left: no exit to see */
    if (out && (was.hidden || hidden)) { leaving.current = true; exit.current++; onDone(); return; }
    const returned = was.out && !out;
    let turn: Keyframe | undefined, words = 0;
    if (returned || (hidden && !was.hidden)) {
      if (returned && !hidden) {
        const cs = getComputedStyle(e);
        turn = { transform: cs.transform || 'none', opacity: cs.opacity || '1', transformOrigin: edge, zIndex: -1, ...(cs.clipPath?.startsWith('inset') && { clipPath: cs.clipPath }) };
        words = e.firstElementChild ? Number(getComputedStyle(e.firstElementChild).opacity || 1) : 1;
      }
      exit.current++;
      for (const x of [e, ...e.children]) animationsOf(x).forEach((a) => a.cancel());
      leaving.current = false; e.inert = false; e.removeAttribute('data-leaving');
      for (const p of ['transform', 'width', 'top', 'bottom']) e.style.removeProperty(p);
    }
    if (hidden || out || !(returned || was.hidden)) return;
    /* turned round on its way out: from where it is (the change of slot is glided below, as for the others) */
    if (turn && !prefersReducedMotion(e)) {
      animate(e, [turn, { transform: 'none', opacity: 1, transformOrigin: edge, zIndex: -1, ...(turn.clipPath && cutTo(e, edge, e.offsetHeight)) }], 'smooth');
      for (const k of e.children) play(k, [{ opacity: words }, { opacity: 1 }], { duration: timing.appear });
      return;
    }
    if (t.piled || prefersReducedMotion(e)) { fade(e, 0, 1, timing.appear); return; }
    /* back in the stack: out from behind it, as the button's card coming forward. Under the others until it is there,
       its words only once it is mostly out */
    animate(e, [{ ...asPile(e, edge, slotOf(e, edge)), zIndex: -1 }, { transform: 'none', transformOrigin: edge, zIndex: -1, ...cutTo(e, edge, e.offsetHeight) }], 'smooth');
    for (const k of e.children) play(k, [{ opacity: 0 }, { opacity: 1 }], { duration: timing.appear, delay: 100, fill: 'backwards' });
  }, [hidden, t.out]);
  useIsoLayoutEffect(() => {
    const e = el.current!;
    /* the opened stack scrolls, and one behind it is out of reach: a swipe under way ends, not left where the hand had it */
    if (open || hidden) { e.style.transform = ''; return; }
    if (t.out) return;   /* leaving: it goes from where the hand had it, and is not in that hand if it is called back */
    /* swipe toward the edge to dismiss */
    const off = drag(e, {
      axis: 'y', threshold: 4,
      /* not once it has begun to leave (pushed out mid-drag): the drag would cancel its exit and cut it short */
      move: ({ dy }) => { if (leaving.current) return; const y = dy * out.current > 0 ? dy : dy * 0.25; animationsOf(e).forEach((a) => a.cancel()); e.style.transform = `translateY(${y}px)`; },
      end: ({ dy, vy }, cancelled) => {
        if (leaving.current) return;
        if (!cancelled && (dy * out.current > 30 || vy * out.current > 600)) leaveNow.current();
        else { const from = e.style.transform; e.style.transform = ''; animate(e, [{ transform: from || 'none' }, { transform: 'none' }], 'snappy'); }
      },
    });
    return off;
  }, [open, hidden, t.out]);
  /* its time on screen, counted only while the toaster is not held: held, it keeps what is left */
  const left = useRef(t.duration ?? (t.action ? Infinity : 4000));
  /* said once, as it is shown: its words, then its action's label */
  const words = useMessages(), titleId = useStableId(), lang = useWordLang();
  useEffect(() => {
    const e = el.current;
    if (!e) return;
    const text = (sel: string) => { const n = e.querySelector(sel); return n ? spoken(n).replace(/\s+/g, ' ').trim() : ''; };
    /* each part a sentence of its own, so a screen reader pauses between them; taken back if the toast goes first (and
       not said twice when an effect runs again, as Strict Mode does) */
    return toaster.announce(t.tone === 'danger', [text('.sg-toast__title'), text('.sg-toast__desc'), t.action?.label ?? ''].filter(Boolean).map((x) => (/[.!?。…]$/.test(x) ? x : `${x}.`)).join(' '));
  }, []);
  useEffect(() => {
    if (toaster.held || leaving.current || !Number.isFinite(left.current)) return;
    const at = performance.now(), timer = window.setTimeout(() => leaveNow.current(), Math.max(0, left.current));
    return () => { clearTimeout(timer); left.current -= performance.now() - at; };
  }, [toaster.held]);
  /* pushed out by a newer toast, or dismissed by the app */
  useIsoLayoutEffect(() => { if (t.out) leaveNow.current(true); }, [t.out]);
  /* the stack reflows when a toast arrives or leaves: glide from the old slot instead of jumping */
  useIsoLayoutEffect(() => {
    const e = el.current;
    if (!e) return;
    if (hidden) { last.current = null; return; }
    /* its slot, measured from the edge the stack stands on: a bottom stack grows upwards, so from its top every slot
       changes as a toast comes, and none as the one at the edge leaves */
    if (leaving.current) return;
    const at = slotOf(e, edge), was = last.current;
    /* (scrolled, the stack is held by what is in view: no slot to glide from) */
    if (was && was.edge === edge && was.at !== at && !(open && e.parentElement?.scrollTop) && !prefersReducedMotion(e)) {
      animate(e, [{ translate: `0 ${edge === 'top' ? was.at - at : at - was.at}px` }, { translate: '0 0' }], 'smooth', { composite: 'add' });
    }
    last.current = { edge, at };
  });
  /* the window made narrower, the toasts before it wrap and its slot moves with no change of the stack */
  useEffect(() => {
    const again = () => { if (el.current && last.current && !leaving.current) last.current.at = slotOf(el.current, last.current.edge); };
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, []);
  /* the next toast takes the place of one dismissed at once: the second press of a double click is not meant for it */
  const stray = (e: { detail: number; clientX: number; clientY: number }) => {
    if (!e.detail) return false;   /* from the keyboard, or by a script */
    const at = performance.now(), { clientX: x, clientY: y } = e, was = toaster.pressed;
    if (at - was.at < 300 && Math.hypot(x - was.x, y - was.y) < 16) return true;
    Object.assign(was, { at, x, y });
    return false;
  };
  const icon = t.icon ?? (t.tone === 'success' ? <SuccessIcon /> : t.tone === 'danger' ? <ErrorIcon /> : <InfoIcon />);
  return (
    <div ref={mergeRefs(el, lightRef)} className={cx('sg-toast', glassClass('strong'))} data-tone={t.tone} data-toast={t.id} hidden={hidden}>
      <span className="sg-toast__icon">{icon}</span>
      <div className="sg-toast__text"><span className="sg-toast__title" id={titleId}>{t.title}</span>{t.description != null && t.description !== false && t.description !== '' && <small className="sg-toast__desc">{t.description}</small>}</div>
      {t.action && <Button size="sm" variant="tinted" aria-describedby={titleId} onClick={(e) => { if (leaving.current || stray(e)) return; t.action!.onClick(); /* (sent to the pile by a toast it showed: done with all the same) */ if (leaving.current) toaster.leaving(t.id); else leave(); }}>{t.action.label}</Button>}
      {/* on every toast: also the single-pointer alternative to swiping it away (WCAG 2.5.7) */}
      <IconButton className="sg-toast__close" size="sm" icon={<CloseIcon />} label={words.dismiss} lang={lang(undefined, words, 'dismiss')} aria-describedby={titleId} onClick={(e) => { if (!stray(e)) leave(); }} />
    </div>
  );
}

