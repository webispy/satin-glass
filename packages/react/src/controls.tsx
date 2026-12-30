import {
  Children, cloneElement, forwardRef, Fragment, isValidElement, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ComponentPropsWithRef, type ComponentType, type CSSProperties, type ElementType, type FocusEvent, type HTMLAttributes, type InputHTMLAttributes, type JSX,
  type KeyboardEvent, type MouseEvent, type MouseEventHandler, type PointerEvent, type ReactElement, type ReactNode, type Ref, type RefAttributes, type RefObject, type SVGProps, type TextareaHTMLAttributes,
} from 'react';
import { createContext } from './context';
import { animate, drag, fade, isFocused, loop, motionFor, prefersReducedMotion, Spring, springTiming, timing, shadowRootsOf } from '@satin-glass/core';
import { BadgeSlot, BadgeSlotProvider, shownSlot, useBadgeSlot, useSlotHistory } from './badge-slot';
import { useFormField } from './form-field';
import { chain, cx, dataAttrs, DEV, type DataAttributes, InTooltip, mergeRefs, useMergedRefs, relFor, tabStop, useClient, useControllable, useIsoLayoutEffect, useStableId, useLatest, useResettable } from './utils';
import { blank, useDevWarning, untitled } from './dev-warning';
import { useChoiceName } from './choice-name';
import { useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useLinkFor } from './link-component';
import { useBridge } from './use-bridge';
import { useLimitPress } from './limit-press';
import { usePressReset } from './press-reset';
import { useSpringFollow } from './use-spring-follow';
import { decimals, plain, stepFrom } from './number-format';
import { useMessages, useWordLang } from './messages';
import { ClearIcon, MinusIcon, PlusIcon, SearchIcon, CloseIcon } from './icons';

/* ================================================================================================ Spinner */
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

/* ================================================================================================ Button */
/** a button's look, from most to least emphasis: filled, tinted, glass (translucent, over content), neutral, plain (no
    background) */
export type ButtonVariant = 'filled' | 'tinted' | 'glass' | 'plain' | 'neutral';
type ButtonOwnProps = {
  /** the look, from most to least emphasis: filled, tinted, glass (on glass, over content), neutral, plain (no background).
      A button that turns something on and off (`aria-pressed`) is plain or neutral: only those two show the pressed state */
  variant?: ButtonVariant;
  /** the height, and the size of the text and icons */
  size?: 'sm' | 'md' | 'lg';
  /** the colour: accent, danger for destructive actions, or neutral */
  tone?: 'accent' | 'danger' | 'neutral';
  /** 'round' makes the ends fully round (a capsule, or a circle with only an icon) */
  shape?: 'rounded' | 'round';
  /** fills the width of its container */
  block?: boolean;
  /** cannot be pressed. A `<button>` is natively disabled. A link loses its `href`, has aria-disabled, and its click does
      nothing. A component given as `component` has aria-disabled and its click's default prevented */
  disabled?: boolean;
  /** shows a spinner in place of the content and sets aria-busy; while loading it cannot be pressed. A `<button>` stays
      focusable, unless `disabled`, so a keyboard press that starts loading keeps the focus there: it has aria-disabled
      and ignores clicks, Enter and Space (it neither submits nor resets a form, and a React `onClick` around it does not
      see the click), and a server-rendered one is natively disabled until the page hydrates. A link and a component are
      as with `disabled`, on the server too, and a React `onClick` around them still sees the click */
  loading?: boolean;
  /** an icon before the text */
  startIcon?: ReactNode;
  /** an icon after the text */
  endIcon?: ReactNode;
};
/** A button: a `<button>`. With an `href` it is a link (ButtonLinkProps), and with a router's link in `component` it
    takes that component's options (ButtonComponentProps). */
export type ButtonProps = ButtonOwnProps & Omit<ButtonHTMLAttributes<HTMLButtonElement>, keyof ButtonOwnProps | 'dangerouslySetInnerHTML'> & {
  /** the native `<button>` (the default) */
  component?: 'button';
  /** not taken: a button with an `href` is a link (ButtonLinkProps) */
  href?: undefined;
};

/* a link draws its own children and has no `type` (Button passes none on) */
type ButtonLinkNotOwn = keyof ButtonOwnProps | 'component' | 'type' | 'dangerouslySetInnerHTML';
/** A button that is a link: an `<a>` with an `href`, drawn as a button. */
export type ButtonLinkProps = ButtonOwnProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, ButtonLinkNotOwn | 'href' | 'target' | 'rel' | 'download'> & {
  /** the native `<a>`. Left out, a path is drawn by the ThemeProvider's `linkComponent` when there is one */
  component?: 'a';
  /** where the link goes */
  href: string;
  /** where the link opens, e.g. '_blank' (add `rel="noopener"` for another site) */
  target?: AnchorHTMLAttributes<HTMLAnchorElement>['target'];
  /** how the linked page relates to this one, e.g. 'noopener' */
  rel?: string;
  /** download the linked file instead of opening it, optionally under this name */
  download?: boolean | string;
};

/** A button or a link, for an `href` that may be left out: its events and its ref are of either element. It is also what
    `ComponentProps<typeof Button>` gives, for an app's wrapper that takes both. */
export type ButtonOrLinkProps = ButtonOwnProps & Omit<ButtonHTMLAttributes<HTMLButtonElement | HTMLAnchorElement>, keyof ButtonOwnProps | 'dangerouslySetInnerHTML'>
  & Pick<AnchorHTMLAttributes<HTMLAnchorElement>, 'hrefLang' | 'ping' | 'referrerPolicy'> & {
  /** the tag to render: it decides, whatever `href` says (default: 'a' with an `href`, else 'button'). Button itself
      also takes a router's link component here, with that component's own options (`to`, …): that form is
      ButtonComponentProps, not this type */
  component?: keyof JSX.IntrinsicElements;
  /** where the link goes: with it the button is an `<a>`; left out, a `<button>` (unless `component` names a tag) */
  href?: string;
  /** with `href`: where the link opens, e.g. '_blank' (add `rel="noopener"` for another site) */
  target?: AnchorHTMLAttributes<HTMLAnchorElement>['target'];
  /** with `href`: how the linked page relates to this one, e.g. 'noopener' */
  rel?: string;
  /** with `href`: download the linked file instead of opening it, optionally under this name */
  download?: boolean | string;
};

/* Omit over each member of a union, so an adapter whose props are a union keeps each branch's required props */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/* (a private copy in each file that needs it: one shared between the entries would be a type their declarations name
   and no entry exports) */
/** A Button rendered through another component, e.g. a router link: Button takes that component's options (`to`, …),
    and the component must render an `<a href>`, or a button with a `type` of its own, and pass on to it the ref,
    `className`, children, events and ARIA attributes. Disabled or loading, it is given `aria-disabled` (not the native
    `disabled`), a click whose default is prevented, and the `href` as the app gave it. A component with a destination
    should then render none: a middle click or the context menu could still follow it, and so could any click on the
    server's markup, before the page hydrates. */
export type ButtonComponentProps<C extends ComponentType<any>> = ButtonOwnProps & {
  /** the component to render in place of the `<button>`, such as a router's link; Button also takes that component's
      own options (`to`, …) */
  component: C;
  /** class names added to the root element */
  className?: string;
  /** the text of the button; it names it */
  children?: ReactNode;
} & OmitEach<ComponentPropsWithRef<C>, ButtonLinkNotOwn | 'className' | 'children'>;

/* what the function itself sees: the public signatures below are its contract */
type AnyButtonProps = ButtonOwnProps & Omit<ButtonHTMLAttributes<HTMLElement>, keyof ButtonOwnProps> & { component?: ElementType; href?: string };

export const Button = /* @__PURE__ */ forwardRef<HTMLElement, AnyButtonProps>(function Button(
  { variant = 'tinted', size = 'md', tone = 'accent', shape = 'rounded', block, loading, startIcon, endIcon, component, className, children, disabled, type, href, onClick, 'aria-disabled': ariaDisabled, ...rest }, ref,
) {
  /* an href makes a link, as a native button cannot navigate */
  const linkFor = useLinkFor(), { target, download } = rest as AnchorHTMLAttributes<HTMLAnchorElement>;
  /* (disabled or loading it has no address, so none for the app's link component either) */
  const Comp = (component ?? (href === undefined ? 'button' : disabled || loading ? 'a' : linkFor(href, target, download))) as ElementType;
  const native = Comp === 'button';
  /* a link has no disabled state: it loses its href (so it cannot be followed) but keeps its role, says so with
     aria-disabled, and its clicks do nothing — a router link sees the prevented default and stays put */
  const off = !native && (disabled || loading);
  /* a loading button is not natively disabled: a focused button that becomes disabled drops the focus to the page,
     so a keyboard press that starts loading would lose its place (#122). It says it is unavailable with
     aria-disabled, and its clicks (Enter and Space included) do nothing: the prevented default keeps a submit or reset
     button from acting, and the click does not bubble to a React onClick around it (a clickable card or row stays
     put), as a disabled button fires no click at all. That guard needs React's handlers, so the server's markup (and
     the page until it hydrates) keeps native disabled, as before: without it, a click before hydration could submit
     or reset a form. `disabled` stays native and wins */
  const client = useClient();
  const pending = native && loading && !disabled && client;
  const blocked = off || pending;
  const glass = variant === 'glass';
  const lightRef = useGlassLight(glass);
  /* a glass button is pressable glass: pressed (a Space held from the keyboard too) the light gathers in it, as in
     <Glass pressable>. Not while it cannot be pressed: disabled, loading (natively disabled in the server's markup) or
     aria-disabled (sg-pressable sinks on :active, which an aria-disabled button still matches) */
  const pressable = glass && !disabled && !loading && !blocked && ariaDisabled !== true && ariaDisabled !== 'true';
  /* one composed ref while its parts stay the same, so a re-render does not detach and attach it again */
  /* the light ref stays in the merge (it lights only while `glass` is on), so switching glass keeps an app's ref attached */
  const refs = useMemo(() => mergeRefs(ref, lightRef), [ref, lightRef]);
  /* a tag's own attributes. A component is given none of them, not even undefined: a router's link that spreads its
     props after its own `href` would lose it. It has only the `href` the app gave, as given while blocked too (an
     adapter may need it to render). Blocked with none given, it is undefined on purpose, so that such a link loses its own */
  const own = typeof Comp === 'string' ? {
    type: native ? type ?? 'button' : undefined,
    disabled: native ? disabled || (loading && !client) : undefined,
    href: off ? undefined : href,
    role: off && Comp === 'a' && href !== undefined ? 'link' : undefined,
  } : off || href !== undefined ? { href } : undefined;
  return (
    <Comp
      ref={refs}
      {...own}
      aria-disabled={blocked || ariaDisabled}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      data-tone={tone !== 'accent' ? tone : undefined}
      className={cx('sg-button', `sg-button--${variant}`, size !== 'md' && `sg-button--${size}`, shape === 'round' && 'sg-button--round', block && 'sg-button--block', glass && glassClass('regular', pressable), className)}
      onClick={blocked ? (e: MouseEvent<HTMLElement>) => { e.preventDefault(); if (pending) e.stopPropagation(); } : onClick}
      {...rest}
      /* while loading these are the button's own: an app's value (Composer gives its own when idle) cannot
         undo them */
      {...(loading ? { 'aria-busy': true, 'data-loading': true } : null)}
    >
      {startIcon}
      {children !== undefined && children !== null && <span>{children}</span>}
      {endIcon}
      {loading && <span className="sg-button__spinner"><Spinner size={size === 'sm' ? 16 : 18} /></span>}
    </Comp>
  );
}) as {
  /* the router signature first, then the link and the button, each on its own so that a handler or a ref written inline
     is given its element. The last takes either, for an `href` that may be left out, in one type (a union would leave
     such a handler untyped); createElement and ComponentProps<typeof Button> (they read the last signature) see it, and
     so does the reference */
  <C extends ComponentType<any>>(p: ButtonComponentProps<C>): ReactElement | null;
  (p: ButtonLinkProps & RefAttributes<HTMLAnchorElement>): ReactElement | null;
  (p: ButtonProps & RefAttributes<HTMLButtonElement>): ReactElement | null;
  (p: ButtonOrLinkProps & RefAttributes<HTMLButtonElement | HTMLAnchorElement>): ReactElement | null;
  /* what forwardRef gave before the signatures were written out: the button is still a ForwardRefExoticComponent */
  displayName?: string;
  readonly $$typeof: symbol;
};

/* an icon that brings a name of its own: `<img alt>`, or an svg with a label or a `<title>` */
const named = (icon: ReactNode): boolean => {
  if (!isValidElement(icon)) return false;
  const p = icon.props as Record<string, unknown>;
  return ![p['aria-label'], p.alt, p.title].every(blank) || Children.toArray(p.children as ReactNode).some((c) => isValidElement(c) && c.type === 'title');
};
/* development only: what to say of an icon's button that nothing names. Its name as it is drawn: the app's own `aria-label`
   or `title` takes the place of the one `label` gives, undefined too */
const nameless = (own: { 'aria-label'?: string; 'aria-labelledby'?: string; title?: string }, label: unknown, icon: ReactNode, inTooltip: boolean): string | false => {
  if (!DEV || named(icon)) return false;
  const names = ['aria-label' in own ? own['aria-label'] : label, 'title' in own ? own.title : inTooltip ? undefined : label, own['aria-labelledby']];
  return names.every(blank) && 'it has no name for a screen reader: give it a `label` that says what it does (an `aria-label` or a `title` given too takes its place)';
};
type IconButtonOwnProps = {
  /** the icon, the only visible content */
  icon: ReactNode;
  /** the accessible name, also shown as the browser's tooltip (`title`) unless one is given. As a Tooltip's trigger it
      is left out, and the Tooltip shows instead */
  label: string;
};
type IconButtonNotOwn = keyof IconButtonOwnProps | 'startIcon' | 'endIcon' | 'children';
/** An icon's button: a `<button>`. With an `href` it is a link (IconButtonLinkProps), and with a router's link in
    `component` it takes that component's options (IconButtonComponentProps). */
export type IconButtonProps = Omit<ButtonProps, IconButtonNotOwn> & IconButtonOwnProps;
/** An icon's button that is a link: an `<a>` with an `href`. */
export type IconButtonLinkProps = Omit<ButtonLinkProps, IconButtonNotOwn> & IconButtonOwnProps;
/** An icon's button or link, for an `href` that may be left out, as Button's ButtonOrLinkProps; also what
    `ComponentProps<typeof IconButton>` gives. */
export type IconButtonOrLinkProps = Omit<ButtonOrLinkProps, IconButtonNotOwn> & IconButtonOwnProps;
/** An IconButton rendered through another component, e.g. a router link: IconButton takes that component's options
    (`to`, …), and the component must render an `<a href>`, or a button with a `type` of its own, and pass on to it the
    ref, `className`, children, events and ARIA attributes, as for Button (ButtonComponentProps). */
export type IconButtonComponentProps<C extends ComponentType<any>> = IconButtonOwnProps & Omit<ButtonOwnProps, 'startIcon' | 'endIcon'> & {
  /** the component to render in place of the `<button>`, such as a router's link; IconButton also takes that
      component's own options (`to`, …) */
  component: C;
  /** class names added to the root element */
  className?: string;
} & OmitEach<ComponentPropsWithRef<C>, ButtonLinkNotOwn | IconButtonNotOwn | 'className'>;
export const IconButton = /* @__PURE__ */ forwardRef<HTMLElement, Omit<AnyButtonProps, IconButtonNotOwn> & IconButtonOwnProps>(function IconButton({ icon, label, className, variant = 'plain', ...rest }, ref) {
  const inTooltip = useContext(InTooltip);
  /* one drawn by the app's own `component` may be named there */
  useDevWarning('IconButton', 'no name', !rest.component && nameless(rest, label, icon, inTooltip));
  /* a button, a link or a component: Button tells them apart */
  return <Button ref={ref as Ref<HTMLButtonElement>} variant={variant} aria-label={label} title={inTooltip ? undefined : label} className={cx('sg-button--icon', className)} startIcon={icon} {...(rest as Omit<ButtonProps, IconButtonNotOwn>)} />;
}) as {
  /* as Button's */
  <C extends ComponentType<any>>(p: IconButtonComponentProps<C>): ReactElement | null;
  (p: IconButtonLinkProps & RefAttributes<HTMLAnchorElement>): ReactElement | null;
  (p: IconButtonProps & RefAttributes<HTMLButtonElement>): ReactElement | null;
  (p: IconButtonOrLinkProps & RefAttributes<HTMLButtonElement | HTMLAnchorElement>): ReactElement | null;
  displayName?: string;
  readonly $$typeof: symbol;
};

export type ButtonGroupProps = HTMLAttributes<HTMLDivElement> & {
  /** stacks the buttons in a column */
  vertical?: boolean;
  /** the shared glass behind the buttons; false leaves them on their own */
  glass?: boolean;
  /** the group's height and corners; match the buttons' own `size` (it does not set theirs) */
  size?: 'sm' | 'md' | 'lg';
};
/** One glass shared by several buttons; as tall as a standalone button of the same size. */
export const ButtonGroup = /* @__PURE__ */ forwardRef<HTMLDivElement, ButtonGroupProps>(function ButtonGroup({ vertical, glass = true, size = 'md', className, ...rest }, ref) {
  const lightRef = useGlassLight(glass);
  const forwarded = useMergedRefs(ref, lightRef);
  return <div ref={forwarded} role="group" className={cx('sg-button-group', size !== 'md' && `sg-button-group--${size}`, vertical && 'sg-button-group--vertical', glass && glassClass('regular'), className)} {...rest} />;
});

/* ================================================================================================ Switch */
/* always a button of type "button": what makes a button submit or reset a form is not offered */
export type SwitchProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange' | 'value' | 'defaultValue' | 'type' | 'formAction' | 'formMethod' | 'formEncType' | 'formNoValidate' | 'formTarget'> & {
  checked?: boolean;
  defaultChecked?: boolean;
  onChange?: (checked: boolean) => void;
  /** the text beside the switch; a click on it toggles the switch, and it alone names the switch. An `aria-labelledby` or
      `aria-label` of the app's takes its place, and must contain the label's text as a word (WCAG 2.5.3): label "B",
      aria-label "Alerts for call (B)". With a label or a description there is a `<label>` around the switch, so do not
      put the switch inside another one. In a list, a switch at the end of a row is `ListItem`'s `trailing`, with an `aria-label` */
  label?: ReactNode;
  /** a smaller line under the label, read as the switch's description, not as part of its name: a switch with a
      description and no `label` needs an `aria-label` */
  description?: ReactNode;
  /** class names for the `<label>` around the switch and its words, there only with a `label` or a `description`;
      `className` and `style` go on the switch itself */
  fieldClassName?: string;
  /** 'sm' is a smaller switch, for dense rows */
  size?: 'sm' | 'md';
  /** submitted with forms as `name=value` while the switch is on and not disabled; off, it adds nothing, as a native
      checkbox. The hidden input that carries it is on the page only while the switch is on. An empty name counts as
      none */
  name?: string;
  /** what is submitted while the switch is on (default "on"); not its state, which is `checked` */
  value?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a switch outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
};

/* right to left as the styles draw it: the nearest dir="rtl" (foundation.css, --_sg-flip), not CSS direction alone,
   so a drag or an arrow key moves the way the thumb is drawn. Read at each press and move: a dir changed mid-drag
   turns the mapping with the drawing */
const drawnRtl = (n: Element) => getComputedStyle(n).getPropertyValue('--_sg-flip').trim() === '-1';

export const Switch = /* @__PURE__ */ forwardRef<HTMLButtonElement, SwitchProps>(function Switch({ checked, defaultChecked = false, onChange, label, description, fieldClassName, size = 'md', name, value = 'on', form, className, disabled, id, onClick, 'aria-describedby': describedBy, 'aria-labelledby': labelledBy, 'aria-label': ariaLabel, ...rest }, ref) {
  const [on, setOn, reset] = useResettable(checked, defaultChecked, onChange);
  const el = useRef<HTMLButtonElement>(null), box = useRef<HTMLLabelElement>(null);
  /* with words, a <label> holds the button; as the first of them comes, or the last goes, React makes the button anew:
     what is bound to it is bound again (`worded`), and the focus goes to the new one (`held`) */
  /* a 0 is a word, spaces alone are none, as for the name */
  const labelled = !untitled(label), described = !untitled(description), worded = labelled || described;
  const auto = useStableId('sg-switch'), iid = id || auto, names = useChoiceName('Switch', box, iid, label, description, labelledBy, ariaLabel);
  const dragged = useRef(false);
  const onRef = useLatest(on);
  /* press / drag looks live in React state so a re-render never strips them mid-gesture */
  const [pressed, setPressed] = useState(false);
  const pressedRef = useLatest(pressed);
  const [draggingSw, setDraggingSw] = useState(false);
  /* ends the press under way, committing nothing: neither its release nor the click that follows toggles */
  const letGo = useRef<(() => void) | null>(null);
  /* a press on the words is one on the switch: a reset during it ends that too */
  const [root] = useState(() => ({ get current() { return box.current ?? el.current; } }));
  const settle = usePressReset(root, el, () => { letGo.current?.(); dragged.current = false; reset(); }, worded);

  /* ---- the thumb: two edges on JS springs (like the tab bar's drop), so a retarget mid-flight keeps its speed.
     A tap retargets three times (press reach → toggle → release); CSS transitions restarted from rest each time,
     which is what made the switch feel slower than everything else. ---- */
  const eng = useRef<{ L: Spring; R: Spring; W: number; T: number; pad: number; reach: number; c0: number; pull: number; stop: (() => void) | null; squashed: boolean; wall: 'l' | 'r' | null; knock?: (() => void) | null } | null>(null);
  const geom = () => {
    const b = el.current!, cs = getComputedStyle(b), th = b.querySelector<HTMLElement>('.sg-switch__thumb')!;
    return { W: b.clientWidth, T: th.offsetHeight, pad: parseFloat(cs.getPropertyValue('--_pad')) || 2, reach: prefersReducedMotion(b) ? 0 : parseFloat(cs.getPropertyValue('--_reach')) || 6 };
  };
  const render = () => {
    const e = eng.current, b = el.current;
    if (!e || !b) return;
    const lo = e.pad, hi = e.W - e.pad;
    const l = Math.min(hi, Math.max(lo, e.L.value)), r = Math.max(lo, Math.min(hi, e.R.value));
    const th = b.querySelector<HTMLElement>('.sg-switch__thumb')!;
    th.style.setProperty('--sg-sw-l', `${l.toFixed(2)}px`);
    th.style.setProperty('--sg-sw-r', `${Math.max(r, l + 1).toFixed(2)}px`);
    /* the moment the leading edge meets the end of the rail, the knob squashes against it (personality) */
    if (e.wall && !e.squashed && ((e.wall === 'r' && e.R.value >= hi - 0.6) || (e.wall === 'l' && e.L.value <= lo + 0.6))) {
      e.squashed = true;
      squash(e.wall);
    }
  };
  const squash = (side: 'l' | 'r') => {
    const b = el.current, knob = b?.querySelector<HTMLElement>('.sg-switch__knob');
    if (!b || !knob || prefersReducedMotion(b)) return;
    const s = motionFor(b).squash;
    if (s <= 0) return;
    /* one knock on the personality's pop spring: the knob is pressed against the wall (narrower, a little taller)
       and springs back, swinging past round as far as the pop overshoots. Anchored at the wall, so the knob never
       leaves the rail. The push is sized so the deepest press is squash × 1.1 of its width (lively ≈ 15%). */
    const e = eng.current;
    e?.knock?.();
    /* the edges are measured from the inline start, drawn from the right edge right to left (controls.css) */
    knob.style.transformOrigin = (side === 'r') !== drawnRtl(b) ? 'right center' : 'left center';
    const { response, damping: z } = motionFor(b).pop, w = (2 * Math.PI) / response;
    const reachPeak = z < 1 ? Math.exp(-(z / Math.sqrt(1 - z * z)) * Math.atan(Math.sqrt(1 - z * z) / z)) : Math.exp(-1);
    const C = new Spring(0, 'pop', b); C.velocity = (s * 1.1 * w) / reachPeak;
    const paint = () => { knob.style.transform = `scale(${(1 - C.value).toFixed(4)}, ${(1 + C.value * 0.32).toFixed(4)})`; };
    const off = loop((dt) => {
      C.step(dt); paint();
      /* settled in scale units (the spring's own test is for pixels) */
      if (Math.abs(C.value) > 0.001 || Math.abs(C.velocity) > 0.02) return;
      knob.style.transform = ''; if (e) e.knock = null;
      return false;
    });
    if (e) e.knock = () => { off(); knob.style.transform = ''; e.knock = null; };
  };
  const run = () => {
    const e = eng.current;
    if (!e || e.stop) return;
    e.stop = loop((dt) => {
      e.L.step(dt); e.R.step(dt); render();
      if (e.L.settled && e.R.settled) { e.L.jump(e.L.target); e.R.jump(e.R.target); render(); e.stop = null; return false; }
    });
  };
  /* where the two edges belong for the state, a press reaching towards the other end (by nothing under
     reduced motion: geom) */
  const places = () => {
    const e = eng.current!, isOn = onRef.current, reach = pressedRef.current ? e.reach : 0;
    return { tl: isOn ? e.W - e.pad - e.T - reach : e.pad, tr: isOn ? e.W - e.pad : e.pad + e.T + reach };
  };
  /* the switch's size changed: measure again. At rest the edges go where the state says. While the thumb
     moves they keep their place along the rail and their speed, and are sent to the new end; under a finger the thumb
     keeps its place too, and the finger goes on from there */
  const remeasure = () => {
    const e = eng.current;
    if (!e) return;
    const n = geom();
    if (n.W === e.W && n.T === e.T && n.pad === e.pad) return;
    const k = (n.W - 2 * n.pad) / Math.max(1, e.W - 2 * e.pad), at = (x: number) => n.pad + (x - e.pad) * k;
    const to = at((e.L.value + e.R.value) / 2), moving = e.stop !== null;
    if (moving) for (const s of [e.L, e.R]) { s.value = at(s.value); s.velocity *= k; }
    Object.assign(e, n);
    const { tl, tr } = places();
    if (el.current!.dataset.drag !== undefined) {
      const half = (n.T + n.reach) / 2, c = Math.min(n.W - n.pad - half, Math.max(n.pad + half, to));
      e.c0 = c - e.pull; e.L.jump(c - half); e.R.jump(c + half);
    } else if (moving) { e.L.target = tl; e.R.target = tr; } else { e.L.jump(tl); e.R.jump(tr); }
    render();
  };
  /** move the edges to where the state says; the edge on the side of travel leads, the other trails a little */
  const go = (toggle: boolean) => {
    const e = eng.current, b = el.current;
    if (!e || !b) return;
    /* reduced motion: no reach on press and a rigid knob (both edges on the same short spring, no push) —
       it still slides, briefly and without overshoot, rather than snapping in three steps */
    const reduced = prefersReducedMotion(b);
    const isOn = onRef.current, { tl, tr } = places();
    if (reduced) {
      const m = motionFor(b).snappy;
      e.L.set(m); e.R.set(m); e.L.target = tl; e.R.target = tr; run();
      return;
    }
    /* short travel, quick spring: a switch moves ~20 px where a segmented control moves ~90, so it uses the
       personality's snappy spring at 0.62× response (same character, same overshoot) — otherwise it covers a
       quarter of the distance in the same time and reads as sluggish. A toggle also gets an initial push so it
       leaves at once instead of easing out of rest. */
    const snappy = motionFor(b).snappy;
    const lead = { response: snappy.response * 0.62, damping: snappy.damping };
    const trail = { response: snappy.response * 0.82, damping: Math.min(1, snappy.damping + 0.05) };
    const right = tr > e.R.target + 0.01 || tl > e.L.target + 0.01;
    if (right) { e.R.set(lead); e.L.set(trail); } else { e.L.set(lead); e.R.set(trail); }
    if (toggle) {
      e.wall = isOn ? 'r' : 'l'; e.squashed = false;
      const push = (sp: Spring, to: number) => { sp.velocity += (to - sp.value) * 7; };
      push(right ? e.R : e.L, right ? tr : tl);
      push(right ? e.L : e.R, right ? tl : tr);
    }
    e.L.target = tl; e.R.target = tr;
    run();
  };

  useIsoLayoutEffect(() => {
    const b = el.current;
    if (!b) return;
    const g = geom();
    const isOn = onRef.current;
    eng.current = { L: new Spring(isOn ? g.W - g.pad - g.T : g.pad, 'snappy', b), R: new Spring(isOn ? g.W - g.pad : g.pad + g.T, 'snappy', b), ...g, c0: 0, pull: 0, stop: null, squashed: true, wall: null };
    render();
    /* the thumb's edges are pixels measured from the switch: a switch mounted hidden (display: none — a settings bar a
       narrow layout swaps for a menu) measured 0 and kept a sliver of a thumb once shown. When its size changes,
       measure again */
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => remeasure());
    ro?.observe(b);
    return () => { ro?.disconnect(); eng.current?.stop?.(); eng.current?.knock?.(); eng.current = null; };
  }, [worded]);
  const firstOn = useRef(true);
  useIsoLayoutEffect(() => { if (firstOn.current) { firstOn.current = false; return; } go(true); }, [on]);
  useIsoLayoutEffect(() => { go(false); }, [pressed]);

  /* the drag is set up and taken down with the engine, in a layout effect: taken down in a passive one, it outlived the
     engine while the next page loaded (Suspense) or the switch unmounted, and a move in between read the null engine */
  useIsoLayoutEffect(() => {
    const b = el.current;
    if (!b || disabled) return;
    let startOn = false, box: DOMRect | null = null, engaged = false, holding = false, sign = 1;
    /* how far the pointer may stray before the switch lets go of it (the thumb then returns to where it was) */
    const SLOP_Y = 48, SLOP_X = 120;
    const off = drag(b, {
      axis: 'x',
      start: () => {
        /* a fieldset around it is disabled, which tells no one: asked at each step */
        if (b.matches(':disabled')) return false;
        letGo.current = () => { dragged.current = true; off.cancel(); };
        holding = true;
        dragged.current = false; engaged = false; startOn = onRef.current;
        const e = eng.current!;
        Object.assign(e, geom());
        const wide = e.T + e.reach;
        e.pull = 0;
        e.c0 = startOn ? e.W - e.pad - wide / 2 : e.pad + wide / 2;
        /* the edges run from the inline start: right to left, a move to the left is towards on */
        sign = drawnRtl(b) ? -1 : 1;
        box = b.getBoundingClientRect();
        setPressed(true);
      },
      move: ({ x, y, dx }) => {
        if (b.matches(':disabled')) { letGo.current?.(); return; }
        if (!dragged.current && Math.abs(dx) < 4) return;
        const e = eng.current!;
        const far = !box || y < box.top - SLOP_Y || y > box.bottom + SLOP_Y || x < box.left - SLOP_X || x > box.right + SLOP_X;
        dragged.current = true;
        if (far) {
          if (engaged) { engaged = false; setDraggingSw(false); delete b.dataset.drag; go(false); }
          return;
        }
        if (!engaged) { engaged = true; setDraggingSw(true); }
        const wide = e.T + e.reach;
        /* the direction turned mid-drag: carry on from where the thumb is, the other way */
        const now = drawnRtl(b) ? -1 : 1;
        if (now !== sign) { e.c0 += (sign - now) * dx; sign = now; }
        e.pull = sign * dx;
        const c = Math.min(e.W - e.pad - wide / 2, Math.max(e.pad + wide / 2, e.c0 + e.pull));
        /* the finger holds the thumb: both edges follow 1:1 */
        e.stop?.(); e.stop = null;
        e.L.jump(c - wide / 2); e.R.jump(c + wide / 2); render();
        b.dataset.drag = c > e.W / 2 ? 'on' : 'off';
      },
      end: (_i, cancelled) => {
        holding = false; letGo.current = null;
        const next = b.dataset.drag === 'on';
        const commit = dragged.current && engaged && !cancelled && b.dataset.drag !== undefined && !b.matches(':disabled');
        setDraggingSw(false);
        delete b.dataset.drag;
        engaged = false;
        if (commit && next !== startOn) setOn(next);
        else go(false);
        /* keep the press look until the click has toggled, so the thumb never snaps back for a frame */
        requestAnimationFrame(() => requestAnimationFrame(() => setPressed(false)));
      },
    });
    /* taken down mid-drag (hidden while the next page loads, then shown again; or disabled): no release will come here,
       so end the drag as a cancel would; the switch kept its pressed, accent look. `dragged` stays: WebKit still sends
       the hidden switch the release's click, which must not toggle it (a key's click is never swallowed, below). The
       engine is gone by now; it is made again where the state says */
    return () => {
      off(); letGo.current = null;
      if (!holding) return;
      holding = false; engaged = false;
      delete b.dataset.drag;
      setDraggingSw(false); setPressed(false);
    };
  }, [disabled, setOn, worded]);

  /* the focus, as the button is let go of: React detaches the ref while the old one is still in the page */
  const held = useRef<{ ring: boolean } | null>(null);
  const seat = useCallback((b: HTMLButtonElement | null) => {
    const old = el.current;
    if (!b) held.current = isFocused(old) ? { ring: old!.matches(':focus-visible') } : null;
    el.current = b;
  }, []);
  useIsoLayoutEffect(() => {
    const was = held.current;
    held.current = null;
    if (was && !isFocused(el.current)) el.current?.focus({ preventScroll: true, focusVisible: was.ring } as FocusOptions);
  }, [worded]);
  const forwarded = useMergedRefs(ref, seat);
  const control = (
    <>
      <button
        ref={forwarded}
        id={worded ? iid : id}
        role="switch"
        aria-checked={on}
        aria-describedby={cx(describedBy, described && `${iid}-d`) || undefined}
        disabled={disabled}
        form={form}
        /* the thumb is dragged sideways: a surface that is swiped away (Drawer) leaves the drag to it */
        data-sg-nodrag={disabled ? undefined : ''}
        className={cx('sg-switch', size === 'sm' && 'sg-switch--sm', pressed && 'is-pressed', draggingSw && 'is-dragging', className)}
        onClick={(e) => {
          onClick?.(e);
          if (e.defaultPrevented || settle()) return;
          /* the click a drag ends in is the drag's, not a toggle; a click from Space or Enter (detail 0) always toggles,
             so one never waits behind a drag that was cut short */
          if (dragged.current) { dragged.current = false; if (e.detail !== 0) return; }
          /* a click on the thumb of a button a fieldset disables can still arrive here */
          if (e.currentTarget.matches(':disabled')) return;
          setOn(!on);
        }}
        {...rest}
        {...names}
        type="button"
      >
        <span className="sg-switch__thumb"><span className="sg-switch__knob" /></span>
      </button>
      {worded && (
        <span className="sg-switch-field__text">
          {labelled && <span id={names['aria-labelledby'] === `${iid}-l` ? `${iid}-l` : undefined}>{label}</span>}
          {described && <span id={`${iid}-d`} className="sg-switch-field__desc">{description}</span>}
        </span>
      )}
      {name && on && <input type="hidden" name={name} form={form} value={value} disabled={disabled} />}
    </>
  );
  if (!worded) return control;
  const onWords = (e: { target: EventTarget }) => !el.current?.contains(e.target as Node);
  /* `for` as well, though the button is inside: axe looks no further than an input in a <label> for whether what it
     labels is disabled, and would find fault with the contrast of a disabled switch's dimmed words */
  return (
    <label ref={box} htmlFor={iid} className={cx('sg-switch-field', fieldClassName)}
      /* the click a drag ends in goes to the switch, which holds the pointer; once it has let go of it (the button made
         anew in the middle), one let go over the words goes to them, and would toggle it once more: it is the drag's
         still. A press that begins on the words is a new one (a finger's drag ends in no click) */
      onPointerDown={(e) => { if (onWords(e) && !letGo.current) dragged.current = false; }}
      onClick={(e) => { if (onWords(e)) { if (dragged.current && e.detail !== 0) e.preventDefault(); dragged.current = false; } }}>
      {control}
    </label>
  );
});

/* ================================================================================================ Slider */
export type SliderProps = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> & {
  value?: number;
  defaultValue?: number;
  onChange?: (value: number) => void;
  /** fires once when the user lets go (or the system takes over a drag under way), or after a key that asks for another
      value, with the value asked for last (the current one when a press asked for no other). An app that adjusts or
      declines a value in `onChange` does the same here. Not after a vertical swipe that starts on the slider: a finger scrolls the page there, and leaves the value
      as it is */
  onChangeEnd?: (value: number) => void;
  /** the lowest value, at the start of the track */
  min?: number;
  /** the upper bound, at the end of the track: the highest value when it is a whole number of steps from `min` */
  max?: number;
  /** the value moves in multiples of this from `min` (arrow keys move one step; Page Up / Down a tenth of the range).
      A `max` between two multiples is not reached: the top is the last multiple below it (0 to 10 by 3 ends at 9).
      Only a positive finite number is used; any other is treated as 1 (default 1) */
  step?: number;
  disabled?: boolean;
  /** text in the bubble and for screen readers */
  format?: (value: number) => string;
  /** a bubble above the thumb shows the value while it is held, and for a moment after a key changes it */
  showValue?: boolean;
  /** submitted with forms as `name=value`: the number shown, within `min` and `max`, as plain digits (no unit or
      `format`); nothing while disabled. An empty name counts as none */
  name?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a slider outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
};

/* a number as a form sends it: plain digits, empty when it is not a finite one */
const entry = (v: number) => (Number.isFinite(v) ? plain(v) : '');

/* a step that is not a positive finite number (0, negative, NaN, Infinity) is ignored, as a range input ignores it:
   one step is 1. A step of 0 would make every value NaN (Slider) or a press do nothing (Stepper) */
const validStep = (step: number | undefined) => (step !== undefined && Number.isFinite(step) && step > 0 ? step : 1);

/* Whether a fieldset around `field` bars it, for a control the browser does not disable itself (a div). A fieldset's
   change is told to no one below it, so those around are watched: their `disabled`, and which of their legends is the
   first (what is in that one is not barred). False on the server and in the first client render, which have no page to
   ask; the real answer comes before the first paint after hydration (the server's page may have been painted before,
   enabled). The control's own `disabled` (`own`) disables `field` too, so it is
   asked again when that changes */
function useBarred(field: RefObject<HTMLInputElement | null>, own: boolean | undefined): boolean {
  const [barred, setBarred] = useState(false);
  useIsoLayoutEffect(() => {
    const f = field.current;
    if (!f) return;
    const read = () => setBarred(f.matches(':disabled'));
    read();
    const seen = new MutationObserver(read);
    for (let s = f.closest('fieldset'); s; s = s.parentElement?.closest('fieldset') ?? null) seen.observe(s, { attributes: true, attributeFilter: ['disabled'], childList: true });
    return () => seen.disconnect();
  }, [own]);
  return barred;
}

/* how long the value bubble stays after a key changes the value (long enough to read "31 km"; a held key keeps it) */
const KEYED_BUBBLE_MS = 1000;
/* how far a finger moves before the slider knows a drag from a tap or a scroll (as PageControl's) */
const TOUCH_SLOP = 6;
export const Slider = /* @__PURE__ */ forwardRef<HTMLDivElement, SliderProps>(function Slider(
  { value, min = 0, max = 100, defaultValue = min, onChange, onChangeEnd, step: stepProp, disabled, format = (v) => String(v), showValue = true, name, form, className, style, tabIndex = 0, 'aria-disabled': ariaDisabled, ...rest }, ref,
) {
  const step = validStep(stepProp);
  const [given, setV, reset] = useResettable(value, defaultValue, onChange);
  /* shown and announced within min..max, whatever was given (a value of 0 on a 10–20 track sits at 10; one that is not
     a number, an empty input parsed, at min) */
  const v = Math.min(max, Math.max(min, Number.isNaN(given) ? min : given));
  const el = useRef<HTMLDivElement>(null);
  /* its form element: what it submits, the form it belongs to, and whether a fieldset around it is disabled (the slider
     itself, a div, is told of neither) */
  const field = useRef<HTMLInputElement>(null);
  const barred = () => !!field.current?.matches(':disabled');
  /* what it shows and says of that (the handlers ask, at the time) */
  const under = useBarred(field, disabled), off = disabled || under, unusable = !!off;
  /* ends the press under way, setting and saying nothing */
  const letGo = useRef<(() => void) | null>(null);
  const settle = usePressReset(el, field, () => { letGo.current?.(); reset(); });
  const [active, setActive] = useState(false);
  /* a key that changes the value shows the bubble for a moment (the thumb does not swell: nothing is held) */
  const [keyed, setKeyed] = useState(false);
  const keyedTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(keyedTimer.current), []);
  /* the value a key asked for: the bubble shows once the value has become it, in the update the key makes (not for a
     key at the end of the track, nor when a controlled value is left as it was; the request is dropped once the key's
     event is over, so a value set later by other means does not show it) */
  const keyedTo = useRef<number | null>(null);
  useIsoLayoutEffect(() => {
    const to = keyedTo.current;
    if (to === null) return;
    keyedTo.current = null;
    if (to !== v || !showValue) return;
    setKeyed(true); clearTimeout(keyedTimer.current); keyedTimer.current = setTimeout(() => setKeyed(false), KEYED_BUBBLE_MS);
  }, [v, showValue]);
  const vRef = useLatest(v);
  /* the latest callback and range for the long-lived observer and drag handlers */
  const endRef = useLatest(onChangeEnd);
  /* the press under way, and the value asked for last in it, by the pointer or by a key. The next move, and the release,
     may come before React has committed it, so they go by this and not by the committed value */
  const pressed = useRef<{ asked?: number } | null>(null);
  /* the thumb is driven by a JS spring so it can carry character: on a press it travels with the personality's
     snappy spring; while dragged it trails the finger by `lag` and stretches with speed by `gel` (squash & stretch) */
  const motor = useRef<{ pos: Spring; W: number; tracking: boolean; gap: Spring | null; finger: number; stop: (() => void) | null } | null>(null);
  /* the nearest value on the grid from min, never past max: where max is off the grid (0 to 10 by 3) the top is the
     last value on it (9), by key, drag and End alike, as a range input's */
  const snap = (x: number) => {
    /* max is on the grid when the steps add up to it, give or take the error of the sum itself */
    const steps = (max - min) / step, whole = Math.round(steps), sum = whole * step + min;
    const onGrid = Math.abs(sum - max) <= 8 * Number.EPSILON * Math.max(Math.abs(min), Math.abs(max), Math.abs(whole * step));
    const last = onGrid ? whole : Math.floor(steps), k = Math.min(last, Math.round((x - min) / step));
    if (onGrid && k === last) return max;
    if (!(k > 0)) return min;
    /* added up in decimals, with every digit min and the step have. Not where one of them has more digits than a number
       holds for certain (1/3, 0.1 + 0.2: 15), whose error would be added up too: there it is rounded away, at six
       places, past the step's own first digits when it is finer, or at as many as the other one has */
    const sure = [min, step].filter((n) => Number(n.toPrecision(15)) === n);
    if (sure.length === 2 && Number.isSafeInteger(k)) return Math.min(max, stepFrom(min, 1, step, min, k));
    const places = Math.min(100, Math.max(6, 2 - Math.floor(Math.log10(step)), ...sure.map(decimals)));
    return Math.min(max, Math.max(min, Number((k * step + min).toFixed(places))));
  };
  const ratio = (x: number) => (x - min) / (max - min || 1);
  const ratioRef = useLatest(ratio);
  /* where the first render puts the fill, the thumb and the bubble, for the page a server sends: kept as it was then,
     so React writes it once and the motor's own values, from its first frame, are never overwritten */
  const [seed] = useState(() => { const r = Math.min(1, Math.max(0, ratio(v))).toFixed(4); return { '--_fp': r, '--_at': r } as CSSProperties; });

  const render = () => {
    const m = motor.current, s = el.current;
    if (!m || !s) return;
    const W = m.W || 1, pos = Math.min(W, Math.max(0, m.pos.value));
    const mo = motionFor(s);
    const k = mo.gel * Math.min(1.6, Math.abs(m.pos.velocity) / 900);
    s.style.setProperty('--_pos', `${pos.toFixed(2)}px`);
    s.style.setProperty('--_fp', (pos / W).toFixed(4));
    s.style.setProperty('--_gx', (1 + k).toFixed(3));
    s.style.setProperty('--_gy', (1 - k * 0.45).toFixed(3));
  };
  const run = () => {
    const m = motor.current;
    if (!m || m.stop) return;
    m.stop = loop((dt) => {
      if (m.tracking) m.pos.target = m.finger;
      /* 1:1 with the finger but for the gap it took hold across, which closes however fast the finger goes */
      if (m.tracking && m.gap) {
        m.gap.step(dt);
        if (m.gap.settled) m.gap = null;
        m.pos.jump(m.finger + (m.gap?.value ?? 0)); render();
        if (m.gap) return;
        m.stop = null; return false;
      }
      m.pos.step(dt); render();
      if (!m.tracking && m.pos.settled) { m.pos.jump(m.pos.target); render(); m.stop = null; return false; }
    });
  };
  const travelTo = (px: number, how: 'spring' | 'jump') => {
    const m = motor.current, s = el.current;
    /* no place to go to (a range that is not a number yet): the thumb stays, as a spring sent there never comes to rest */
    if (!m || !s || !Number.isFinite(px)) return;
    if (how === 'jump') { m.stop?.(); m.stop = null; m.pos.jump(px); render(); return; }
    m.pos.set('snappy', s); m.pos.target = px; run();
  };

  useIsoLayoutEffect(() => {
    const s = el.current;
    if (!s) return;
    motor.current = { pos: new Spring(0, 'snappy', s), W: s.clientWidth, tracking: false, gap: null, finger: 0, stop: null };
    s.style.setProperty('--_at', '0');   /* the motor places the thumb in px from here (--_pos) */
    travelTo(ratio(vRef.current) * s.clientWidth, 'jump');
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const m = motor.current!; m.W = s.clientWidth; m.gap = null; travelTo(ratioRef.current(vRef.current) * m.W, 'jump'); }) : null;   /* missing in jsdom (#818) */
    ro?.observe(s);
    return () => { ro?.disconnect(); motor.current?.stop?.(); motor.current = null; };
  }, []);
  /* value changes that are not the finger (press, keyboard, a controlled update) travel on the spring */
  useIsoLayoutEffect(() => {
    const m = motor.current;
    if (m && !m.tracking) travelTo(ratio(v) * m.W, 'spring');
  }, [v, min, max]);

  /* with the motor, in a layout effect (as Switch's drag) */
  useIsoLayoutEffect(() => {
    const s = el.current;
    if (!s || unusable) return;
    /* the share of the track from its start: from the right edge right to left (controls.css), read at each press */
    let rtl = false;
    const at = (clientX: number) => {
      const r = s.getBoundingClientRect();
      return Math.min(1, Math.max(0, (rtl ? r.right - clientX : clientX - r.left) / (r.width || 1)));
    };
    /* a finger or a pen on the slider may be scrolling the page (touch-action: pan-y, controls.css), so its press
       waits: sideways for TOUCH_SLOP it takes hold, lifted before that it is a tap, and anything else is not the
       slider's, for as long as the finger is down. The mouse takes hold as it presses */
    let x0 = 0, y0 = 0, holding = false, gone = false, press: 'waits' | 'holds' | 'ignored' = 'holds';
    /* the press is prevented (no text selection, no compatibility mouse events), so the slider takes the focus
       itself; a focus given by script reads as keyboard focus (:focus-visible), so the ring is held back until a
       key is pressed (data-sg-pointer, until the next key or the focus leaves) */
    const takeFocus = () => {
      clearTimeout(keyedTimer.current); setKeyed(false); keyedTo.current = null;
      s.setAttribute('data-sg-pointer', '');
      s.focus({ preventScroll: true });
    };
    let touched = false;
    const takeHold = () => { press = 'holds'; holding = true; setActive(true); takeFocus(); };
    const valueAt = (x: number) => snap(min + at(x) * (max - min));
    const ask = (nv: number) => { const p = pressed.current!; if (nv !== (p.asked ?? vRef.current)) { p.asked = nv; setV(nv); } };
    let dropped = false;
    const off = drag(s, {
      start: ({ x, y, event }) => {
        if (barred()) return false;
        dropped = false; letGo.current = () => { dropped = true; off.cancel(); };
        x0 = x; y0 = y; pressed.current = {};
        rtl = drawnRtl(s);
        event.preventDefault();
        touched = event.pointerType === 'touch' || event.pointerType === 'pen';
        if (touched) { press = 'waits'; return; }
        takeHold();
        if (gone) return false;   /* disabled by the app as it took the focus: no drag begins */
        /* nor where it reset the form, or disabled a fieldset around */
        if (settle() || barred()) { holding = false; setActive(false); pressed.current = null; letGo.current = null; return false; }
        ask(valueAt(x));
        return gone ? false : undefined;   /* or taken down by the app as it heard of the value */
      },
      move: ({ x, y }) => {
        if (barred()) { letGo.current?.(); return; }
        const m = motor.current!;
        if (press === 'waits') {
          const dx = Math.abs(x - x0), dy = Math.abs(y - y0);
          if (Math.max(dx, dy) < TOUCH_SLOP) return;
          if (dx <= dy) { press = 'ignored'; return; }
          takeHold();
          /* the app may disable the slider, or reset the form, as it takes the focus: this drag is over then */
          if (gone || settle()) return;
          if (barred()) { letGo.current?.(); return; }
        }
        if (press === 'ignored') return;
        rtl = drawnRtl(s);
        const p = at(x);
        if (!m.tracking && Math.abs(x - x0) > 3) {
          /* from here the thumb follows the finger itself (not the stepped value), trailing by the personality's lag */
          m.tracking = true;
          const lag = motionFor(s).lag;
          if (lag > 0) m.pos.set({ response: lag, damping: 0.78 }); else { m.stop?.(); m.stop = null; }
          /* with no lag, a finger that took hold away from the thumb has it come over, as to a press, not jump */
          if (!(lag > 0) && touched) { m.gap = new Spring(m.pos.value - p * m.W, 'snappy', s); m.gap.target = 0; }
        }
        if (m.tracking) {
          m.finger = p * m.W;
          if (m.gap || (motionFor(s).lag > 0 && !prefersReducedMotion(s))) run(); else { m.pos.jump(m.finger); render(); }
        }
        ask(snap(min + p * (max - min)));
      },
      end: ({ x, y }, cancelled) => {
        const asked = pressed.current?.asked;
        pressed.current = null; letGo.current = null;
        /* a reset, or a fieldset disabled meanwhile, ended it, not the hand */
        const quiet = dropped || barred();
        if (press === 'ignored') return;
        if (press === 'waits') {
          /* a tap: the value goes to where the finger was lifted. Taken by the browser, or lifted above or below: nothing */
          press = 'ignored';
          const dx = Math.abs(x - x0), dy = Math.abs(y - y0);
          if (cancelled || quiet || (dy >= TOUCH_SLOP && dx <= dy)) return;
          rtl = drawnRtl(s);
          takeFocus();
          if (gone || settle() || barred()) return;
          const nv = valueAt(x); if (nv !== (asked ?? vRef.current)) setV(nv);
          if (!settle()) endRef.current?.(nv);
          return;
        }
        holding = false;
        const m = motor.current!;
        const was = m.tracking;
        /* let go while the thumb was still coming over: it goes on at that speed (from rest with reduced motion, so that
           it does not pass the value) */
        if (m.gap && !prefersReducedMotion(s)) m.pos.velocity = m.gap.velocity;
        m.tracking = false; m.gap = null;
        setActive(false);
        /* settle on the stepped value with the snappy spring (and let the gel relax) */
        if (was) travelTo(ratio(vRef.current) * m.W, 'spring');
        if (!quiet) endRef.current?.(asked ?? vRef.current);
      },
    });
    /* taken down mid-drag (as Switch): no release will come, so the value bubble goes and the thumb stops following the
       finger. Hidden by Suspense, the motor is gone already and is made again at the value; set up again for a new
       disabled (its own or a fieldset's), min, max or step, the motor stays, so it lets go of the finger and travels to the value (left tracking,
       the thumb stayed where the finger was and missed every later change). onChangeEnd is not called: the hand did not
       let go here */
    return () => {
      off(); gone = true; pressed.current = null; letGo.current = null;
      if (!holding) return;
      holding = false;
      setActive(false);
      const m = motor.current;
      if (m?.tracking) { m.tracking = false; m.gap = null; travelTo(ratioRef.current(vRef.current) * m.W, 'spring'); }
    };
  }, [unusable, min, max, step]);

  const onKey = (e: KeyboardEvent) => {
    el.current?.removeAttribute('data-sg-pointer');
    if (disabled || settle() || barred()) return;
    const big = Math.max(step, (max - min) / 10);
    /* ← and → move the thumb the way they point: right to left the values rise to the left (as a range input's, and
       as Chromium's accessibility Increase sends ← there); ↑ and ↓ raise and lower it either way. WebKit sends the
       arrow of the browser's own direction for VoiceOver's increment: an English Safari on a right-to-left page
       lowers the value with it (no event tells that arrow from a key) */
    const ahead = drawnRtl(e.currentTarget) ? -step : step;
    const map: Record<string, number> = { ArrowRight: ahead, ArrowUp: step, ArrowLeft: -ahead, ArrowDown: -step, PageUp: big, PageDown: -big };
    /* during a press a key goes on from what the press asked for last, which React may not have committed yet */
    const p = pressed.current, from = p?.asked ?? v;
    let nv: number | undefined;
    if (e.key in map) nv = snap(from + map[e.key]);
    else if (e.key === 'Home') nv = min;
    else if (e.key === 'End') nv = snap(max);
    if (nv === undefined) return;
    e.preventDefault();
    /* a key that changes nothing (End at the top) ends no change, and leaves the bubble to the key before it */
    if (nv !== from) { keyedTo.current = nv; if (p) p.asked = nv; setV(nv); if (!settle()) onChangeEnd?.(nv); }
    if (keyedTo.current !== null) setTimeout(() => { if (keyedTo.current === nv) keyedTo.current = null; }, 0);
  };
  const onBlur = (e: FocusEvent<HTMLDivElement>) => {
    e.currentTarget.removeAttribute('data-sg-pointer');
    clearTimeout(keyedTimer.current); setKeyed(false); keyedTo.current = null;
    rest.onBlur?.(e);
  };

  const forwarded = useMergedRefs(ref, el);
  return (
    <div
      ref={forwarded}
      role="slider"
      tabIndex={off ? -1 : tabIndex}
      aria-valuemin={min} aria-valuemax={max} aria-valuenow={v} aria-valuetext={format(v)}
      aria-disabled={off || ariaDisabled}
      className={cx('sg-slider', active && 'is-active', keyed && !active && 'is-keyed', className)}
      style={{ ...seed, ...style }}
      {...rest}
      onKeyDown={chain(rest.onKeyDown, onKey)}
      onBlur={onBlur}
    >
      <span className="sg-slider__track"><span className="sg-slider__fill" /></span>
      <span className="sg-slider__thumb" />
      {showValue && <span className={cx('sg-slider__bubble', glassClass('strong'))} aria-hidden="true">{format(v)}</span>}
      <input ref={field} type="hidden" name={name || undefined} form={form} value={entry(v)} disabled={disabled} />
    </div>
  );
});

/* ================================================================================================ Stepper */
export type StepperProps = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue'> & {
  value?: number; defaultValue?: number; onChange?: (v: number) => void;
  /** the lowest value; the − button is unavailable there (it keeps the focus, and pressing it does nothing), and a
      lower `value` or `defaultValue` shows as `min` (default: no limit) */
  min?: number;
  /** the highest value; the + button is unavailable there (it keeps the focus, and pressing it does nothing), and a
      higher `value` or `defaultValue` shows as `max` (default: no limit) */
  max?: number;
  /** how much one press adds or takes away; holding a button repeats it. Only a positive finite number is used; any
      other is treated as 1 (default 1) */
  step?: number;
  /** how the value is shown, e.g. with a unit (default: the number) */
  format?: (v: number) => ReactNode;
  /** names the group and the buttons for assistive technology ("Decrease {label}", "Increase {label}"; default "Value") */
  label?: string;
  /** the stepper cannot be used (default false): both buttons are disabled and out of the tab order, the group has
      `aria-disabled="true"`, the whole control is dimmed, and any press or hold in progress stops. The number shown
      still follows `value`. */
  disabled?: boolean;
  /** submitted with forms as `name=value`: the number shown, within `min` and `max`, as plain digits (no unit or
      `format`), and empty when it is not a number; nothing while disabled. An empty name counts as none */
  name?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a stepper outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
};
export const Stepper = /* @__PURE__ */ forwardRef<HTMLDivElement, StepperProps>(function Stepper({ value, defaultValue = 0, onChange, min = -Infinity, max = Infinity, step: stepProp, format = (v) => v, label: labelProp, disabled = false, name, form, 'aria-disabled': ariaDisabled, className, ...rest }, ref) {
  const m = useMessages(), label = labelProp ?? m.value, step = validStep(stepProp);
  const [given, setV, reset] = useResettable(value, defaultValue, onChange);
  /* kept within min..max when it is shown, announced and stepped from, whatever was given (as in Slider): a default
     of 0 with a min of 1 shows 1 */
  const v = Math.min(max, Math.max(min, given));
  /* the committed value, which a press steps from (a controlled parent that did not take a step leaves it where it was),
     and a hold's own count, which goes on from each step it asked for, whether or not the parent has answered yet. A
     value committed meanwhile that the hold did not ask for (the app's own) is counted from instead */
  const vr = useLatest(v), range = useLatest({ min, max, step });
  const run = useRef(v), base = useRef(v), sent = useRef<number[]>([]);
  /* at each commit, not at the next step: two values may come between steps */
  useIsoLayoutEffect(() => {
    if (v === base.current) return;
    base.current = v;
    /* an answer to a step it asked for, and to those before it; they are asked for once */
    const i = sent.current.indexOf(v);
    if (i < 0) { run.current = v; sent.current = []; } else sent.current.splice(0, i + 1);
  }, [v]);
  /* direction of the last change, for the roll: up when increasing, down when decreasing */
  /* odometer: the new number rolls in from the side it came from, the old one rolls out the other way */
  const shown = useRef(v);
  const [dir, setDir] = useState<'up' | 'down' | undefined>(undefined);
  const [leaving, setLeaving] = useState<{ v: number; dir: 'up' | 'down'; id: number }[]>([]);
  const seq = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  useIsoLayoutEffect(() => {
    if (v === shown.current) return;
    const d = v > shown.current ? 'up' : 'down', old = shown.current;
    shown.current = v;
    /* reduced motion: a number changing is content, not motion — it just changes (two numbers cross-fading
       in one spot read as a blur) */
    if (prefersReducedMotion(root.current)) { setDir(undefined); setLeaving([]); return; }
    setDir(d);
    setLeaving((l) => [...l.slice(-2), { v: old, dir: d, id: ++seq.current }]);
  }, [v]);
  /* the hold's timers: the delay before it repeats (t) and the repeat (i) */
  const timer = useRef<{ t?: number; i?: number }>({});
  /* the sum's error is rounded away: at six places, or as many as the step or the value it steps from has when that is
     more (the value's own error, past its 15th digit, not counted); past the 100 places toFixed takes, at the digits a
     number holds */
  const sum = (from: number, d: number, step: number) => {
    const places = Math.max(6, decimals(step), decimals(Number(from.toPrecision(15))));
    return Number(places > 100 ? (from + d).toPrecision(16) : (from + d).toFixed(places));
  };
  /* one step up or down (dir) from a number, by the options of the moment: a hold goes on through a new min, max or step */
  const bump = (dir: 1 | -1, from: number, holding = false) => {
    const { min, max, step } = range.current;
    const nv = Math.min(max, Math.max(min, sum(from, dir * step, step)));
    /* counted before the app hears of it: it may commit another value there and then */
    run.current = nv;
    if (holding) sent.current.push(nv);
    if (nv !== from) setV(nv);
  };
  /* hold to repeat: after 400 ms, every 80 ms */
  const repeated = useRef(false);
  /* while a hold repeats, the number is not announced at each step (a screen reader would read a queue of numbers it
     has already passed): its live region is turned off, and once the hold ends (the button let go, a limit reached, or
     the stepper disabled) the number it stopped at is put in again, without its roll, once the last roll has ended,
     so it is said once. Only the number shown is rendered: an app's `format` is mounted once. The replay has its own
     timer and generation, so a release or leave after the hold has ended does not cancel it; a new press or step
     does, and it puts in only the number it stopped at (a number changed since is said by its own roll) */
  const [held, setHeld] = useState(false);
  const heldRef = useRef(false);
  const [replay, setReplay] = useState<{ v: number; n: number } | null>(null);
  const now = useRef<HTMLSpanElement>(null), gen = useRef(0), replayTimer = useRef<number | undefined>(undefined);
  const clearHold = () => { clearTimeout(timer.current.t); clearInterval(timer.current.i); timer.current = {}; };
  const cancelReplay = () => { gen.current++; clearTimeout(replayTimer.current); };
  const sayAgain = () => {
    cancelReplay();
    const g = gen.current, el = now.current, asked = run.current, was = vr.current;
    const rolls = el?.getAnimations?.() ?? [];
    void Promise.all(rolls.map((a) => a.finished.catch(() => {}))).then(() => {
      /* in a later commit than the one that turns the region back on, so the region is live when the number arrives */
      if (g === gen.current) replayTimer.current = window.setTimeout(() => { 
        /* the number the parent settled on: the one the hold asked for last, or the one it stayed at, having refused that */
        const at = vr.current;
        if (g === gen.current && (at === asked || at === was)) setReplay({ v: at, n: ++seq.current });
      }, 0);
    });
  };
  /* ends a hold, as often as it is called: only the first call after a repeat puts the number in again */
  const stop = () => {
    clearHold();
    if (!heldRef.current) return;
    heldRef.current = false; setHeld(false); sayAgain(); sent.current = [];
  };
  /* a form's reset ends a hold, and the click its release brings is no step. Its number is said after the commit that
     brings it: one that came as the region was turned on again might not be */
  const field = useRef<HTMLInputElement>(null);
  const settle = usePressReset(root, field, () => {
    clearHold(); repeated.current = false;
    if (heldRef.current) { heldRef.current = false; setHeld(false); sent.current = []; queueMicrotask(sayAgain); }
    reset();
  });
  /* a press the stepper cancelled (disabled while it was down): the click that ends it is not a step, even when the
     stepper is enabled again before the release */
  const cancelled = useRef(false);
  /* the pointer whose press holds (and what it is: a mouse, a finger, a pen): its own release, leaving or cancelling
     ends the hold, not another pointer's */
  const by = useRef<{ id: number; type: string; on: Element | null; dir: 1 | -1 }>({ id: -1, type: '', on: null, dir: 1 });
  /* no step that way from a number: its button there is unavailable (useLimitPress) */
  const spent = (dir: 1 | -1, n: number) => dir > 0 ? n >= range.current.max : n <= range.current.min;
  const hold = (dir: 1 | -1) => (e: PointerEvent<HTMLButtonElement>) => {
    const b = e.currentTarget;
    /* only the primary button starts a hold, as only it clicks: a secondary or middle one (a mouse's, a pen's barrel)
       would step with no click, and a context menu it opens can take the release */
    if (e.button !== 0) return;
    /* a disabled button's press changes nothing, the end of a press cancelled before it included */
    if (b.matches(':disabled')) return;
    /* nor does one at the limit; another finger's hold goes on */
    if (spent(dir, vr.current)) return;
    stop(); cancelReplay(); repeated.current = false; cancelled.current = false; by.current = { id: e.pointerId, type: e.pointerType, on: e.currentTarget, dir };
    run.current = base.current = vr.current; sent.current = [];
    /* a fieldset around the stepper disabled during the press is seen when the hold would start and at each repeat; one
       disabled and enabled again in between is not (nothing tells the stepper), and its release steps as a tap would */
    timer.current.t = window.setTimeout(() => {
      if (b.matches(':disabled')) { cancelled.current = true; clearHold(); return; }
      timer.current.i = window.setInterval(() => {
        if (settle()) return;
        /* disabled since (by the stepper or a fieldset around it): no further step */
        if (b.matches(':disabled')) { cancelled.current = true; stop(); return; }
        repeated.current = true;
        if (!heldRef.current) { heldRef.current = true; setHeld(true); }
        bump(dir, run.current, true);
        /* at a limit the hold is over, before its release */
        if (spent(dir, run.current)) stop();
      }, 80);
    }, 400);
  };
  /* the click that ends a repeat or a cancelled press is not one more step; a keyboard click (detail 0) always is */
  const press = (dir: 1 | -1) => (e: MouseEvent<HTMLButtonElement>) => {
    if (e.defaultPrevented) return;   /* a reset came in its press (press-reset.ts) */
    if (e.detail > 0 && (repeated.current || cancelled.current)) { repeated.current = false; cancelled.current = false; return; }
    /* a click on the icon of a button a fieldset disables can still arrive here */
    if (e.currentTarget.matches(':disabled')) return;
    cancelReplay(); bump(dir, vr.current);
  };
  const letGo = (e: PointerEvent<HTMLButtonElement>) => { if (e.pointerId === by.current.id) stop(); };
  /* a hold whose release may never come ends where it is. A mouse with a second button down sends no pointerup until
     the last one is let go: the primary button's release is seen in a move. A context menu opened under the mouse that
     holds, on the button it holds (Ctrl+click on macOS), can take the release; a finger's long press may fire contextmenu with no menu and goes
     on (where a menu does open, the browser cancels the pointer). And the window losing focus mid-press (the one the
     stepper is in: a frame's own): the release goes elsewhere */
  const moved = (e: PointerEvent<HTMLButtonElement>) => {
    if (by.current.type === 'mouse' && e.pointerId === by.current.id && !(e.buttons & 1) && (timer.current.t ?? timer.current.i) !== undefined) stop();
  };
  const menu = (e: MouseEvent<HTMLButtonElement>) => { if (by.current.type === 'mouse' && e.currentTarget === by.current.on) stop(); };
  const end = useLatest(stop);
  useEffect(() => {
    const w = root.current?.ownerDocument.defaultView ?? window, blur = () => end.current();
    w.addEventListener('blur', blur);
    return () => w.removeEventListener('blur', blur);
  }, []);
  /* disabled: whatever press is under way ends before the next paint (its timers stop, a repeat says its number once) */
  useIsoLayoutEffect(() => {
    if (!disabled) return;
    if (timer.current.t !== undefined || timer.current.i !== undefined || heldRef.current) cancelled.current = true;
    stop();
  }, [disabled]);
  /* a hold ends at the commit that leaves it no step its way (a value or a limit the app gave): by its next repeat the
     app may have left the limit again */
  useIsoLayoutEffect(() => {
    if (timer.current.t !== undefined && spent(by.current.dir, v)) { cancelled.current = true; stop(); }
  }, [v, min, max]);
  const less = useLimitPress(), more = useLimitPress();
  /* heard by React before press-reset.ts hears of it */
  const limited = (dir: 1 | -1) => () => { settle(); return !disabled && spent(dir, vr.current); };
  /* hidden mid-hold (Activity, Suspense), the timers stop and no release comes: shown again, it is not held. The timers
     stop in a layout cleanup, which runs when a Suspense fallback hides the stepper too (a passive one does not) */
  useIsoLayoutEffect(() => { heldRef.current = false; setHeld(false); return () => { clearHold(); cancelReplay(); }; }, []);
  const again = replay !== null && replay.v === v;
  const forwarded = useMergedRefs(ref, root);
  return (
    <div ref={forwarded} role="group" aria-label={label} className={cx('sg-stepper', className)} {...rest} aria-disabled={disabled || ariaDisabled} data-disabled={disabled || undefined}>
      <button type="button" className="sg-stepper__btn" aria-label={m.decrease(label)} disabled={disabled} {...less(!disabled && v <= min, press(-1), limited(-1))} onPointerDown={hold(-1)} onPointerMove={moved} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo} onContextMenu={menu}><MinusIcon /></button>
      <span className="sg-stepper__value" aria-live={held ? 'off' : 'polite'}>
        {leaving.map((l) => (
          <span key={`out-${l.id}`} data-leave={l.dir} aria-hidden="true" onAnimationEnd={() => setLeaving((xs) => xs.filter((x) => x.id !== l.id))}>{format(l.v)}</span>
        ))}
        <span ref={now} key={again ? `${v}:${replay.n}` : v} data-roll={again ? undefined : dir}>{format(v)}</span>
      </span>
      <button type="button" className="sg-stepper__btn" aria-label={m.increase(label)} disabled={disabled} {...more(!disabled && v >= max, press(1), limited(1))} onPointerDown={hold(1)} onPointerMove={moved} onPointerUp={letGo} onPointerLeave={letGo} onPointerCancel={letGo} onContextMenu={menu}><PlusIcon /></button>
      <input ref={field} type="hidden" name={name || undefined} form={form} value={entry(v)} disabled={disabled} />
    </div>
  );
});

/* ================================================================================================ Segmented control */
/** one segment of a SegmentedControl (its `options`) */
export type SegmentOption<T extends string> = {
  /** `data-*` attributes for the option's radio button, such as a test's hook */
  dataAttributes?: DataAttributes;
  /** the value this option stands for: what `value` and `onChange` carry when it is chosen */
  value: T;
  /** the segment's text; with `iconOnly` it names the segment for assistive technology, and a string label is also
      its tooltip */
  label: ReactNode;
  /** an icon before the label (required on every option with `iconOnly`) */
  icon?: ReactNode;
  /** the segment cannot be chosen: a press, a drag and the arrow keys pass it by */
  disabled?: boolean;
};
export type SegmentedControlProps<T extends string> = Omit<HTMLAttributes<HTMLDivElement>, 'onChange' | 'defaultValue' | 'aria-label' | 'children'> & {
  /** the segments, in order; without a value the first enabled one is selected. A `value` none of them has yet (they
      are still loading, say) shows the first as selected, and adds nothing to a form until its option is there */
  options: readonly SegmentOption<T>[];
  value?: T; defaultValue?: T; onChange?: (v: T) => void;
  /** 'sm' is shorter, for toolbars and card headers */
  size?: 'sm' | 'md';
  /** only the icons show (each option needs one); the labels still name the options for assistive technology, and a
      string label is also the option's tooltip, as an IconButton's label is */
  iconOnly?: boolean;
  /** no segment can be chosen, by a press, a drag or a key; the chosen one is kept, and the group takes no focus */
  disabled?: boolean;
  /** submitted with forms as `name=value`: the chosen option's value; nothing while the group or that option is
      disabled, or while no option has the `value`. An empty name counts as none */
  name?: string;
  /** the id of the form it belongs to (it submits and resets with it), for a control outside its `<form>` (the HTML
      `form` attribute; default: the form it is in) */
  form?: string;
  /** the radio group's name; when visible text names the group, point to it with `aria-labelledby` instead (no
      built-in name) */
  'aria-label'?: string;
};

/** Arrow keys / Home / End move and select, skipping disabled items. Right to left, the left and right arrows swap
    (the next item is to the left), as in ChipGroup and Tabs; up and down do not. `upDown`: whether up and down move
    too, as in a radio group (SegmentedControl); a horizontal tablist (TabBar) leaves them to the page, which then
    scrolls past the bar (APG tabs pattern, #389). They go on from the item in focus, which is not the selected one when
    the app declined it, or has not committed it yet; from `current` when the focus is on none */
function rovingKeys(e: KeyboardEvent<HTMLElement>, count: number, current: number, select: (i: number) => void, disabled: (i: number) => boolean = () => false, upDown = true) {
  const k = e.key, side = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
  const dir = side ? (getComputedStyle(e.currentTarget).direction === 'rtl' ? -side : side) : !upDown ? 0 : k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
  const scan = (from: number, step: number) => {
    for (let n = 0, i = from; n < count; n++, i = (i + step + count) % count) if (!disabled(i)) return i;
    return -1;
  };
  const el = e.currentTarget, items = () => Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-sg-item]'));
  const focused = items().indexOf(e.target as HTMLElement), from = focused < 0 ? current : focused;
  let next = -1;
  if (dir) next = scan((from + dir + count) % count, dir);
  else if (k === 'Home') next = scan(0, 1);
  else if (k === 'End') next = scan(count - 1, -1);
  if (next < 0) return;
  e.preventDefault();
  const to = items()[next];
  select(next);
  /* the app may have changed the items there and then: where that one is gone or disabled, the one selected now */
  (to?.isConnected && !to.matches(':disabled') ? to : items().find((i) => i.matches('[aria-checked="true"], [aria-selected="true"]')))?.focus();
}

export const SegmentedControl = /* @__PURE__ */ forwardRef(function SegmentedControl<T extends string>({ options, value, defaultValue, onChange, size = 'md', iconOnly, disabled, name, form, className, ...rest }: SegmentedControlProps<T>, ref: Ref<HTMLDivElement>) {
  const [v, setV, reset] = useResettable<T | undefined>(value, defaultValue ?? options.find((o) => !o.disabled)?.value, onChange as (v: T | undefined) => void);
  const box = useRef<HTMLDivElement>(null), ind = useRef<HTMLSpanElement>(null);
  const refs = useMemo(() => mergeRefs(ref, box), [ref]);
  const mute = DEV && iconOnly && options.find(({ label: l, icon }) => (l === undefined || l === null || typeof l === 'boolean' || (typeof l === 'string' && !l.trim())) && !named(icon));
  useDevWarning('SegmentedControl', 'option without a label', !!mute && `the option "${mute.value}" has no name: with \`iconOnly\` its \`label\` is not shown, but is still read`);
  /* given no value, the first enabled option, one that comes or is enabled later too: drawn, focused and submitted alike */
  const index = Math.max(0, options.findIndex((o) => (v === undefined ? !o.disabled : o.value === v)));
  const off = (i: number) => !!disabled || !!options[i]?.disabled;
  /* its form element: what it submits, the form it belongs to, and whether a fieldset around it is disabled */
  const field = useRef<HTMLInputElement>(null);
  const barred = () => !!field.current?.matches(':disabled');
  const letGo = useBridge(box, ind, index, (i) => !off(i) && !barred() && setV(options[i].value), !disabled);
  /* a form's reset ends a press, a drag or a pan; the click its release brings chooses nothing */
  const settle = usePressReset(box, field, () => { letGo(); reset(); });
  const stop = tabStop(index, options.length, off);
  /* a value no option has is not replaced by the one drawn as chosen: what is saved would change unasked (#811) */
  const chosen = options[index] && !off(index) && (v === undefined || options[index].value === v) ? options[index] : undefined;
  return (
    /* the indicator is dragged across the segments: a surface that is swiped away (Drawer) leaves the drag to it */
    <div ref={refs} role="radiogroup" data-sg-nodrag={disabled ? undefined : ''} className={cx('sg-segmented', size === 'sm' && 'sg-segmented--sm', iconOnly && 'sg-segmented--icons', className)} {...rest}
      aria-disabled={disabled || rest['aria-disabled']}
      onKeyDown={chain(rest.onKeyDown, (e) => { if (!settle() && !barred()) rovingKeys(e, options.length, index, (i) => setV(options[i].value), off); })}>
      <span ref={ind} className="sg-segmented__indicator" aria-hidden="true" />
      {options.map((o, i) => (
        <button {...dataAttrs(o.dataAttributes)} key={o.value} type="button" role="radio" data-sg-item aria-checked={i === index} tabIndex={i === stop ? 0 : -1} disabled={off(i)} className="sg-segmented__item"
          onClick={(e) => { if (!e.defaultPrevented && !barred()) setV(o.value); }}
          title={iconOnly && typeof o.label === 'string' ? o.label : undefined}>
          {o.icon}{iconOnly ? <span className="sg-visually-hidden">{o.label}</span> : <span className="sg-segmented__label" data-label={typeof o.label === 'string' ? o.label : undefined}>{o.label}</span>}
        </button>
      ))}
      <input ref={field} type="hidden" name={(chosen && name) || undefined} form={form} value={chosen?.value ?? ''} disabled={disabled} />
    </div>
  );
}) as <T extends string>(p: SegmentedControlProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;

/* ================================================================================================ TabBar */
export type TabProps = {
  /** `data-*` attributes for the tab's button (role tab), such as a test's hook. A `data-*` prop written straight on
      the Tab (`<Tab data-case="x" />`) is ignored */
  dataAttributes?: DataAttributes;
  /** the value this tab stands for: what TabBar's `value` and `onChange` carry when it is selected */
  value: string;
  /** the tab's text, under its icon; with TabBar's `showLabels={false}` it still names the tab for screen readers */
  label: ReactNode;
  /** the icon above the label */
  icon?: ReactNode;
  /** a mark on the tab's icon, such as a Badge with a count */
  badge?: ReactNode;
  /** the tab cannot be selected: a press, a drag and the arrow keys pass it by */
  disabled?: boolean;
};
/** One tab of a TabBar, written as its child (directly, or in a fragment). TabBar reads its options and draws the
    tab: Tab renders nothing on its own. */
export function Tab(_: TabProps): null {
  /* TabBar reads a Tab's options and never renders it: one that React renders is somewhere else */
  useDevWarning('Tab', 'outside a TabBar', 'it shows nothing here; put it directly in a TabBar, or in a fragment there');
  return null;
}

export type TabBarProps = Omit<HTMLAttributes<HTMLElement>, 'onChange' | 'defaultValue' | 'aria-label' | 'children'> & {
  value?: string; defaultValue?: string; onChange?: (v: string) => void;
  /** the tabs: one or more `Tab` elements, in the order they are shown (TabBar reads their options and draws them; a
      Tab renders nothing on its own) */
  children: ReactElement<TabProps> | readonly ReactElement<TabProps>[];
  /** an action at the end of the bar, after a hairline (e.g. search): a TabBarAction. It is not a tab, so the
      selection never travels to it */
  action?: ReactNode;
  /** the selection can be dragged across the tabs and lands where it is released (off by default: a tap selects) */
  draggable?: boolean;
  /** `false` shows icons only, in a shorter bar; the labels stay for screen readers, and a tab without an icon
      keeps its label visible */
  showLabels?: boolean;
  /** the name of the bar's navigation landmark (default: "Tabs", "탭" in Korean, from the locale) */
  'aria-label'?: string;
};

/* the elements among the children, a fragment's in its place, each keyed by its path. The path is joined with ':',
   which Children.toArray writes as '=2' inside an app's own key: a fragment's child cannot take a direct child's key */
function elements(children: ReactNode, path = ''): ReactElement[] {
  return Children.toArray(children).filter(isValidElement).flatMap((el) =>
    el.type === Fragment ? elements((el.props as { children?: ReactNode }).children, `${path}${String(el.key)}:`) : [path ? cloneElement(el, { key: `${path}${String(el.key)}` }) : el]);
}
/* a Tab, known by the two options every Tab must have and not by its type: one written in a server component may
   arrive as a reference that cannot be compared with Tab, and an app's own component with a Tab's options has always
   been read. A field with a `value`, or a component that makes its label inside, is not one */
const isTab = (el: ReactElement): el is ReactElement<TabProps> => typeof el.type !== 'string' && typeof (el.props as Partial<TabProps>).value === 'string' && 'label' in (el.props as object);
const typeName = ({ type }: ReactElement) => (typeof type === 'string' ? type : (type as { displayName?: string } | undefined)?.displayName || (type as { name?: string } | undefined)?.name || 'Component');

export const TabBar = /* @__PURE__ */ forwardRef<HTMLElement, TabBarProps>(function TabBar({ value, defaultValue, onChange, children, action, draggable = false, showLabels = true, className, 'aria-label': labelProp, ...rest }, ref) {
  const words = useMessages(), label = labelProp ?? words.tabs;
  const kids = elements(children), tabs = kids.filter(isTab).map((c) => c.props);
  /* said once per bar in the browser's console, in development only (never from the server) */
  const stray = kids.find((c) => !isTab(c)), strayName = stray && typeName(stray), warned = useRef(false);
  useEffect(() => {
    if (!DEV || !strayName || warned.current) return;
    warned.current = true;
    console.warn(`@satin-glass/react TabBar: <${strayName}> is not a Tab and is left out; pass \`<Tab>\` elements directly or in a fragment (the options of a Tab that a component returns cannot be read)`);
  }, [strayName]);
  const [v, setV] = useControllable(value, defaultValue ?? (tabs.find((t) => !t.disabled) ?? tabs[0])?.value, onChange);
  const bar = useRef<HTMLDivElement>(null), ind = useRef<HTMLSpanElement>(null);
  const lightRef = useGlassLight();
  const index = Math.max(0, tabs.findIndex((t) => t.value === v));
  useBridge(bar, ind, index, (i) => !tabs[i].disabled && setV(tabs[i].value), draggable);
  const stop = tabStop(index, tabs.length, (i) => !!tabs[i].disabled);
  return (
    <nav ref={ref} className={cx('sg-tabbar', !showLabels && 'sg-tabbar--icons', className)} aria-label={label} {...rest}>
      {/* the glass clips; the track inside scrolls when the tabs do not fit (a scrolling glass would drag its rim along) */}
      <div ref={lightRef} className={cx('sg-tabbar__bar', glassClass('regular'))}>
        {/* draggable: the selection is dragged along the track, so a surface swiped away (Drawer) leaves the drag to it;
            the action beside it does not drag, and a swipe from there still moves the drawer */}
        <div ref={bar} role="tablist" data-sg-nodrag={draggable ? '' : undefined} className="sg-tabbar__track" onKeyDown={(e) => rovingKeys(e, tabs.length, index, (i) => setV(tabs[i].value), (i) => !!tabs[i].disabled, false)}>
          <span ref={ind} className="sg-tabbar__indicator" aria-hidden="true" />
          {tabs.map((t, i) => (
            <button {...dataAttrs(t.dataAttributes)} key={t.value} type="button" role="tab" data-sg-item aria-selected={i === index} tabIndex={i === stop ? 0 : -1} disabled={t.disabled} className={cx('sg-tabbar__item', !t.icon && 'sg-tabbar__item--text')} onClick={() => setV(t.value)}>
              {/* the label comes first, so the name is "Saved 3" (as in Tabs and Sidebar), not "3 Saved"; the
                  stylesheet draws the icon above it */}
              <span className="sg-tabbar__label">{t.label}</span>
              <span className="sg-tabbar__icon">{t.icon}<BadgeSlot content={t.badge}>{t.badge}</BadgeSlot></span>
            </button>
          ))}
        </div>
        {action && <><span className="sg-tabbar__divider" aria-hidden="true" />{action}</>}
      </div>
    </nav>
  );
});

export type TabBarActionProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  /** the icon, the only visible content */
  icon: ReactNode;
  /** the accessible name, also shown as the browser's tooltip (`title`) unless one is given; as a Tooltip's trigger it
      is left out, and the Tooltip shows instead */
  label: string;
};
/** An action in a TabBar's `action` slot: an icon at the end of the bar, on the same glass, pressed like a tab. */
export const TabBarAction = /* @__PURE__ */ forwardRef<HTMLButtonElement, TabBarActionProps>(function TabBarAction({ icon, label, className, ...rest }, ref) {
  const inTooltip = useContext(InTooltip);
  useDevWarning('TabBarAction', 'no name', nameless(rest, label, null, inTooltip));   /* its icon is hidden: no name comes from it */
  return (
    <button ref={ref} type="button" aria-label={label} title={inTooltip ? undefined : label} className={cx('sg-tabbar__action', className)} {...rest}>
      <span className="sg-tabbar__icon" aria-hidden="true">{icon}</span>
    </button>
  );
});

/* ================================================================================================ TextField */
type FieldBase = {
  /** the visible label above the field, tied to it with htmlFor */
  label?: ReactNode;
  /** the field's accessible name. With `label`, it takes the place of the name the label gives (the label stays
      visible) and must contain the label's text as a word (WCAG 2.5.3): label "B", aria-label "Call to compare (B)";
      the label's text is best at the start */
  'aria-label'?: string | undefined;
  /** a hint under the field, read with it as its description; an `error` message takes its place */
  helperText?: ReactNode;
  /** marks the field invalid (aria-invalid); text is shown under the field in place of `helperText`. An empty string
      counts as no error and keeps `helperText` */
  error?: ReactNode | boolean;
  /** inside the field, before the text: an icon, a currency sign */
  startAdornment?: ReactNode;
  /** inside the field, after the text: a unit, a button */
  endAdornment?: ReactNode;
  /** a clear button while the field has text. Pressing it is an edit like any other: `onChange` is called with the field
      empty, so clear a controlled field there */
  clearable?: boolean;
  /** called when the clear button is pressed, after focus has returned to the field and `onChange` has been called: for
      what belongs to the button alone, not for updating the text */
  onClear?: () => void;
  /** class names for the outer wrapper (label, control and help text); `className` goes on the control */
  fieldClassName?: string;
};
/** `size` here is the native input attribute (the width in characters), not the design scale */
export type TextFieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'aria-label'> & FieldBase & {
  /** `true` renders a `<textarea>` (taking textarea attributes) instead of an `<input>`; a SearchField is always an input */
  multiline?: false;
  /* never, not just left out: the union would otherwise take them on a single-line field (described as on the
     multi-line field, so the API table shows one description) */
  /** the fewest lines the field shows, empty or not; it grows a line at a time as the text wraps (default: `rows`,
      else 3) */
  minRows?: never;
  /** the most lines it grows to; past them the text scrolls inside the field. Equal to `minRows`, the field keeps one
      height (default: no limit) */
  maxRows?: never;
};
export type TextAreaFieldProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'aria-label'> & FieldBase & {
  /** `true` renders a `<textarea>` (taking textarea attributes) instead of an `<input>`; a SearchField is always an input */
  multiline: true;
  /** the fewest lines the field shows, empty or not; it grows a line at a time as the text wraps (default: `rows`,
      else 3) */
  minRows?: number;
  /** the most lines it grows to; past them the text scrolls inside the field. Equal to `minRows`, the field keeps one
      height (default: no limit) */
  maxRows?: number;
};

/* a row count: a finite number of at least one, floored; anything else counts as left out */
const rowCount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : undefined);
/* a value the field shows as text: 0 does, an empty string or array does not */
const shows = (v: unknown) => v != null && String(v) !== '';
const sizesItself = () => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('field-sizing', 'content');

/* Where the browser has no `field-sizing`, size the textarea from a hidden twin: measuring the field itself would
   collapse it for a moment, and a page scrolled to it would jump. The twin is made after mount, so the server and the
   first client render are the same markup. It has the field's class, style, wrapping and border-box width, so its text
   wraps where the field's does. Sizing before paint reads layout in a layout effect, which design language §3.7 keeps
   out of mounts: an exception for these older browsers only (newer ones size the field in CSS and run none of this).
   Returns the function that measures: TextField calls it after input and after writes that fire no input event. */
const TWIN = ';position:absolute;top:0;left:0;box-sizing:border-box;height:0;min-height:0;max-height:none;overflow:hidden;visibility:hidden;pointer-events:none;';
const px = (v: string) => parseFloat(v) || 0;
function useGrowFallback(el: RefObject<HTMLTextAreaElement | null>, on: boolean) {
  const twin = useRef<HTMLTextAreaElement | null>(null);
  const measure = useCallback(() => {
    const t = el.current, w = twin.current;
    if (!t || !w || !t.isConnected) return;
    /* the border box, read before the copied style below briefly makes the twin a flex item again (which would narrow
       the field); fractional, unless a transform (a sheet scaling in) makes the drawn width differ from the laid-out one */
    const drawn = t.getBoundingClientRect().width, width = Math.abs(drawn - t.offsetWidth) < 1 ? drawn : t.offsetWidth;
    w.className = t.className; w.style.cssText = t.style.cssText + TWIN + `width:${width}px`;
    for (const a of ['wrap', 'dir', 'lang']) { const v = t.getAttribute(a); if (v === null) w.removeAttribute(a); else w.setAttribute(a, v); }
    w.value = t.value; w.placeholder = t.placeholder;
    const cs = getComputedStyle(w);
    /* nothing laid out (a hidden field, a document without layout): leave the CSS minimum */
    if (w.scrollHeight <= 0) return;
    /* held at the cap (max-height): no write once there, which would lay the field out again while the browser is
       bringing the caret into view (Firefox then left the last line below the fold) */
    const cap = getComputedStyle(t).maxHeight;   /* a length the CSS resolved to pixels (the rows); a caller's 50% stays the CSS's */
    const next = `${Math.min(w.scrollHeight - px(cs.paddingTop) - px(cs.paddingBottom), cap.endsWith('px') ? parseFloat(cap) : Infinity)}px`;
    if (t.style.height !== next) t.style.height = next;
  }, [el]);
  useIsoLayoutEffect(() => {
    const t = el.current;
    if (!on || !t || sizesItself()) return;
    const w = document.createElement('textarea');
    w.setAttribute('aria-hidden', 'true'); w.tabIndex = -1; w.readOnly = true; w.inert = true; w.style.cssText = TWIN;
    t.parentElement?.appendChild(w);
    twin.current = w;
    /* a new width rewraps the text: measured in the next frame, as writing a height inside the observer's own
       delivery would loop it */
    let width = -1, frame = 0;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(([e]) => {
      if (e.contentRect.width === width) return;
      width = e.contentRect.width; cancelAnimationFrame(frame); frame = requestAnimationFrame(measure);
    }) : undefined;
    ro?.observe(t);
    document.fonts?.addEventListener('loadingdone', measure);
    return () => {
      ro?.disconnect(); cancelAnimationFrame(frame);
      document.fonts?.removeEventListener('loadingdone', measure); w.remove(); twin.current = null; t.style.height = '';
    };
  }, [el, on, measure]);
  /* after every render, the first included: a controlled value, a placeholder or the rows changed */
  useIsoLayoutEffect(() => { measure(); });
  return measure;
}

export const TextField = /* @__PURE__ */ forwardRef<HTMLInputElement | HTMLTextAreaElement, TextFieldProps | TextAreaFieldProps>(function TextField(props, ref) {
  const { label, helperText, error, startAdornment, endAdornment, clearable, onClear, fieldClassName, className, id, multiline, disabled, minRows, maxRows, rows, style, 'aria-describedby': describedBy, ...rest } = props as Omit<TextFieldProps, 'multiline'> & Pick<TextAreaFieldProps, 'minRows' | 'maxRows' | 'rows'> & { multiline?: boolean };
  const auto = useStableId('sg-field');
  const m = useMessages(), wordLang = useWordLang();
  const fid = id ?? auto;
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement>(null);
  const remeasure = useGrowFallback(inputRef as RefObject<HTMLTextAreaElement | null>, Boolean(multiline));
  /* the rows: `minRows`, else `rows`, else 3; a smaller `maxRows` is raised to it */
  const min = rowCount(minRows) ?? rowCount(rows) ?? 3, cap = rowCount(maxRows), max = cap === undefined ? undefined : Math.max(min, cap);
  /* whether the field shows text (the clear button shows): an uncontrolled field's from its own events; a controlled
     one's read from `value` as it renders, and kept in the state during that render (no commit between), so that a
     field whose owner lets `value` go starts from the text it shows. Copying `value` into the state in an effect
     instead queued one more render after each keystroke's: typed faster than React reached it, these chained into
     "Maximum update depth exceeded" (#562) */
  const [own, setFilled] = useState(shows(rest.value ?? rest.defaultValue));
  const filled = rest.value !== undefined ? shows(rest.value) : own;
  if (filled !== own) setFilled(filled);
  const invalid = Boolean(error);
  /* '' (a form library's "no error") is no message: the helper text stays */
  const help = error && typeof error !== 'boolean' ? error : helperText;
  const helpId = help ? `${fid}-help` : undefined;
  /* the app's description first, then the helper text or error: added to, not replaced */
  const described = cx(describedBy, helpId) || undefined;
  const common = {
    id: fid, className: 'sg-field__input', disabled, 'aria-invalid': invalid || undefined,
  };
  const userOnInput = (rest as { onInput?: (e: never) => void }).onInput;
  const onInput = (e: { currentTarget: { value: string } }) => {
    setFilled(Boolean(e.currentTarget.value)); userOnInput?.(e as never);
    /* after React's own handling of the event: a controlled field's owner may refuse the edit, and React puts the old
       value back once its handlers have run (a microtask queued by a listener on the field itself would run first) */
    if (multiline) queueMicrotask(remeasure);
  };
  /* text the browser gave the field itself: put back before hydration (Back, a restored form), which no event tells,
     read once the field is there; or filled in by autofill, which may send only a change event. (A controlled field's
     own state is set from `value` as it renders, so reading it here changes nothing for one) */
  useIsoLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const read = () => setFilled(Boolean(el.value));
    read();
    el.addEventListener('change', read);
    return () => el.removeEventListener('change', read);
  }, [multiline]);
  /* a form reset puts the default value back without an input event: the clear button and the height follow it once
     the browser has (reset fires before it does) */
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    /* the field read when the reset comes: switching `multiline` swaps the element */
    const reset = (e: Event) => {
      const el = inputRef.current;
      if (!el || e.target !== el.form) return;
      clearTimeout(timer);
      timer = setTimeout(() => { const now = inputRef.current; if (now) { setFilled(Boolean(now.value)); remeasure(); } });
    };
    /* heard on the document, and on the shadow root the field is in: a reset does not leave it */
    const at: EventTarget[] = [document];
    if (inputRef.current) at.push(...shadowRootsOf(inputRef.current).slice(0, 1));
    at.forEach((r) => r.addEventListener('reset', reset, true));
    return () => { at.forEach((r) => r.removeEventListener('reset', reset, true)); clearTimeout(timer); };
  }, [remeasure]);
  /* an edit by the reader, as the browser's own clear button in a search field is: the text goes and an input event
     says so, so that onInput, onChange and a form library's `register` hear of it (#824) */
  const clear = () => {
    /* first, so that a handler below may move the focus on, or take the field away */
    inputRef.current?.focus();
    const el = inputRef.current;   /* read now: none when the app's onFocus took the field away */
    if (!el) return;
    const file = el.type === 'file';
    if (file) el.value = '';
    else {
      /* React calls onChange only for a value it has not seen, and does not see the text a form reset puts back: the
         first write shows it the present one. The second goes past React, by the setter of the element's own realm */
      el.value = el.value;
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, '');
    }
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'deleteContentBackward' }));
    if (file) el.dispatchEvent(new Event('change', { bubbles: true }));   /* for a file input React listens to this one */
    if (rest.value === undefined) { setFilled(Boolean(el.value)); remeasure(); }
    onClear?.();
  };
  const forwarded = useMergedRefs(ref as React.Ref<HTMLTextAreaElement>, inputRef as React.Ref<HTMLTextAreaElement>);
  const forwarded2 = useMergedRefs(ref as React.Ref<HTMLInputElement>, inputRef as React.Ref<HTMLInputElement>);
  return (
    <div className={cx('sg-field', fieldClassName)} data-invalid={invalid || undefined} data-disabled={disabled || undefined}>
      {label && <label className="sg-field__label" htmlFor={fid}>{label}</label>}
      <div className={cx('sg-field__control', className)}>
        {startAdornment && <span className="sg-field__adorn">{startAdornment}</span>}
        {multiline
          ? <textarea ref={forwarded} {...common} className={cx(common.className, max !== undefined && 'sg-field__input--capped')}
            {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)} aria-describedby={described} rows={min} style={{ '--_rows-min': min, '--_rows-max': max, ...style } as CSSProperties} onInput={onInput} />
          : <input ref={forwarded2} {...common} {...(rest as InputHTMLAttributes<HTMLInputElement>)} aria-describedby={described} style={style} onInput={onInput} />}
        {/* not on a read-only field, whose value is not the reader's to erase */}
        {clearable && !disabled && !rest.readOnly && (filled
          ? <button type="button" className="sg-field__clear" aria-label={m.clear} lang={wordLang(undefined, m, 'clear')} onClick={clear}><ClearIcon /></button>
          /* a multi-line field keeps the button's room while empty, so the first keystroke does not rewrap the text */
          : multiline && <span className="sg-field__clear sg-field__clear--room" aria-hidden="true" />)}
        {endAdornment && <span className="sg-field__adorn">{endAdornment}</span>}
      </div>
      {help && <span id={helpId} className="sg-field__help">{help}</span>}
    </div>
  );
});

export type SearchFieldProps = Omit<TextFieldProps, 'startAdornment' | 'type' | 'label' | 'minRows' | 'maxRows' | 'aria-label'> & Pick<InputHTMLAttributes<HTMLInputElement>, 'aria-label'> & {
  /** the field on glass, for search over content (in a bar, over a photo) */
  glass?: boolean;
  /** shows a Cancel button while the field has focus */
  onCancel?: () => void;
  /** words of its own: `cancel`, the Cancel button's text (default "Cancel") */
  labels?: { cancel?: string };
  /** deprecated, the old name of `labels.cancel`, which wins where both are given
      @deprecated use `labels.cancel` */
  cancelLabel?: string;
  /** the field's accessible name (there is no visible label; default "Search"). An `aria-label` takes its place, and
      an `aria-labelledby` (a visible label elsewhere) the place of both */
  label?: string;
  /** a search landmark around the field, named as the field is (default true), so that it can be reached by landmark
      navigation. Two on a page need different names. Set it to false for a field people need not reach that way (a
      filter over a list beside it, inside a landmark of its own): the field stays, without the landmark */
  landmark?: boolean;
};
export const SearchField = /* @__PURE__ */ forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField({ glass, onCancel, labels, cancelLabel: cancelOld, label, placeholder, landmark = true, className, ...rest }, ref) {
  const m = useMessages(), wordLang = useWordLang(), cancelLabel = labels?.cancel ?? cancelOld;
  const [focused, setFocused] = useState(false);
  /* the landmark takes the field's name, so two search landmarks on a page are told apart by their fields: the app's
     aria-labelledby, else the first non-blank one of aria-label, label and the built-in word (on the field too). The
     string stays beside a labelledby, for when the ids it names are not there. Never by pointing at the input,
     whose value would be read as the name */
  const labelledBy = rest['aria-labelledby']?.trim() || undefined;
  const name = [rest['aria-label'], label].find((s) => s?.trim()) ?? m.search;
  const region = landmark ? { role: 'search', 'aria-labelledby': labelledBy, 'aria-label': name } : {};
  return (
    <div className={cx('sg-search', glass && 'sg-search--glass', className)} {...region} onFocus={() => setFocused(true)} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setFocused(false); }}>
      <TextField
        ref={ref as React.Ref<HTMLInputElement>}
        type="search"
        placeholder={placeholder ?? m.search}
        clearable
        startAdornment={<SearchIcon />}
        className={glass ? glassClass('regular') : undefined}
        enterKeyHint="search"
        {...rest}
        aria-label={name}
      />
      {onCancel && (
        <Button variant="plain" className={cx('sg-search__cancel', focused && 'is-shown')} tabIndex={focused ? undefined : -1} aria-hidden={focused ? undefined : true}
          onMouseDown={(e) => e.preventDefault() /* keep focus in the field until the click */} lang={wordLang(cancelLabel, m, 'cancel')} onClick={onCancel}>{cancelLabel ?? m.cancel}</Button>
      )}
    </div>
  );
});

/* ================================================================================================ Chip, Badge, Avatar */
export type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onChange'> & {
  /** set (true or false) to make a toggle chip (aria-pressed); leave unset for an action chip */
  selected?: boolean;
  /** called with the opposite of `selected` on a click (a toggle chip is always controlled) */
  onSelectedChange?: (v: boolean) => void;
  /** an icon before the text */
  icon?: ReactNode;
  /** makes an input chip with a remove button, named "Remove {text}"; the chip itself is then not a button, so
      `selected` and `onClick` do not apply; `ref` and the other attributes go to the chip, and `disabled` to its
      remove button */
  onRemove?: () => void;
};
/* the ref is the chip's root: the button, or with `onRemove` the group around the label and the remove button */
export const Chip = /* @__PURE__ */ forwardRef<HTMLElement, ChipProps>(function Chip({ selected, onSelectedChange, icon, onRemove, className, children, onClick, style, ...rest }, ref) {
  const toggle = selected !== undefined;
  const m = useMessages();
  if (onRemove) {
    /* an input chip: a group with a label and its own remove button (a button may not contain another button) */
    const name = typeof children === 'string' ? children : undefined;
    const { disabled, ...attrs } = rest;
    return (
      <span ref={ref} role="group" aria-label={name} className={cx('sg-chip', 'sg-chip--removable', className)} style={style} data-disabled={disabled || undefined} {...(attrs as HTMLAttributes<HTMLSpanElement>)}>
        {icon}<span className="sg-chip__label">{children}</span>
        <button type="button" className="sg-chip__remove" aria-label={m.remove(name)} onClick={onRemove} disabled={disabled}><CloseIcon width={14} height={14} /></button>
      </span>
    );
  }
  return (
    <button ref={ref as React.Ref<HTMLButtonElement>} type="button" aria-pressed={toggle ? selected : undefined} className={cx('sg-chip', className)} style={style}
      onClick={(e) => { onClick?.(e); if (toggle && !e.defaultPrevented) onSelectedChange?.(!selected); }} {...rest}>
      {icon}<span className="sg-chip__label">{children}</span>
    </button>
  );
});
/* ================================================================================================ StatusDot (#127) */
/** a row's state, each with its own shape and tone: not run or unset, running, waiting, done, failed, skipped, stopped
    or unknown */
export type StatusDotStatus = 'idle' | 'running' | 'waiting' | 'done' | 'failed' | 'skipped' | 'stopped' | 'unknown';
/* the attributes Avatar and StatusDot pass on to their root: not their content, nor the name and role they set (an
   aria-labelledby, which JSX does not check against the type, is dropped at run time too) */
type MarkAttributes = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'dangerouslySetInnerHTML' | 'role' | 'aria-label' | 'aria-labelledby' | 'aria-hidden'>;
export type StatusDotProps = MarkAttributes & {
  /** the state: 'idle' an empty ring (not started, or nothing there), 'running' a ring that breathes around a dot,
      'waiting' a still ring with two pause bars (paused for the user's answer), 'done' a disc with a tick, 'failed' a disc with an
      exclamation mark, 'skipped' an empty ring struck through (did not run, or will not), 'stopped' a filled square
      (it ran and was stopped before it finished), 'unknown' a dashed ring (the record does not say how it ended).
      Shape as well as colour sets them apart */
  status: StatusDotStatus;
  /** the state in words, for a mark that stands alone ("Key missing", "Search failed"): it is then an image with that
      name. Left out or blank, the mark is hidden from screen readers, for a row whose text already says the state,
      and is not a tab stop (a `tabIndex` given is ignored) */
  label?: string;
  className?: string;
  style?: CSSProperties;
};
/** A small mark for the state of a row: a tool call running, done or failed; a plan's step waiting for the user or
    skipped; a key set or missing. It sits on the
    text line; the ring of a running mark breathes (stays still under reduced motion). It announces nothing when the
    state changes: the row or a live region reports the new state once. */
export const StatusDot = /* @__PURE__ */ forwardRef<HTMLSpanElement, StatusDotProps>(function StatusDot({ status, label, className, style, ...rest }, ref) {
  const named = typeof label === 'string' && label.trim() !== '';
  return (
    /* hidden, it is not focusable either: a tab stop the reader cannot hear */
    <span ref={ref} {...rest} className={cx('sg-statusdot', className)} data-status={status} style={style} {...(named ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, tabIndex: undefined })}
      aria-labelledby={undefined}>
      <svg className="sg-statusdot__svg" viewBox="0 0 12 12" focusable="false" aria-hidden="true">
        {status === 'idle' && <circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" />}
        {status === 'running' && <><circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" /><circle className="sg-statusdot__core" cx="6" cy="6" r="2.25" /></>}
        {status === 'done' && <><circle className="sg-statusdot__disc" cx="6" cy="6" r="6" /><path className="sg-statusdot__ink" d="M3.5 6.2l1.7 1.7 3.3-3.6" /></>}
        {status === 'failed' && <><circle className="sg-statusdot__disc" cx="6" cy="6" r="6" /><path className="sg-statusdot__ink" d="M6 3.2v3M6 8.9v.01" /></>}
        {status === 'waiting' && <><circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" /><path className="sg-statusdot__mark" d="M4.6 4v4M7.4 4v4" /></>}
        {status === 'skipped' && <><circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" /><path className="sg-statusdot__mark" d="M2.6 9.4l6.8-6.8" /></>}
        {/* stopped: a square on its own, the stop symbol; a square inside a ring reads as running's dot at 12 px */}
        {status === 'stopped' && <rect className="sg-statusdot__stop" x="1.25" y="1.25" width="9.5" height="9.5" rx="1.75" />}
        {/* eight dashes, one centred at the top (pathLength makes the pattern exact on any renderer) */}
        {status === 'unknown' && <circle className="sg-statusdot__ring sg-statusdot__ring--dashed" cx="6" cy="6" r="5.25" pathLength="32" transform="rotate(-103.5 6 6)" />}
      </svg>
    </span>
  );
});

/* ================================================================================================ ChipGroup (#126) */
/** one of a ChipGroup's choices */
export type ChipOption<T extends string = string> = {
  /** `data-*` attributes for the option's chip (its radio button), such as a test's hook */
  dataAttributes?: DataAttributes;
  /** what the group's value becomes when this chip is chosen; submitted with forms */
  value: T;
  /** the chip's text; it names the chip */
  label: ReactNode;
  /** a decorative icon before the text */
  icon?: ReactNode;
  /** shown, but cannot be chosen and is skipped by the arrow keys */
  disabled?: boolean;
};
export type ChipGroupProps<T extends string = string> = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'onChange' | 'defaultValue' | 'tabIndex'> & {
  /** the choices, in order, with unique values */
  options: readonly ChipOption<T>[];
  /** the group's visible title, above the chips; it names the group */
  label?: ReactNode;
  /** the chosen value; `null` for none (controlled), left out for the group to keep its own */
  value?: T | null;
  /** the initial value when the group keeps its own (default: none) */
  defaultValue?: T;
  /** called with the value a click or key chooses, once, and only when it differs from the current value */
  onChange?: (value: T) => void;
  /** submitted with forms as `name=value` while a chip is chosen (and neither it nor the group is disabled) */
  name?: string;
  /** the form will not submit while no chip is chosen: the group then shows `requiredMessage` under the chips, until
      one is chosen or the form is reset. A group with no chip that can be chosen is not checked */
  required?: boolean;
  /** what a required group with no chip chosen says when its form is submitted (default "Choose an option";
      "항목을 선택하세요" in Korean, from the ThemeProvider's locale) */
  requiredMessage?: string;
  /** the id of the form it belongs to (it submits, validates and resets with it), for a group outside its `<form>`
      (the HTML `form` attribute; default: the form it is in) */
  form?: string;
  /** every chip is shown but cannot be newly chosen, with the chosen one kept; the group takes no focus */
  disabled?: boolean;
};
/** Chips that choose one of many, wrapping across lines: a radio group with one tab stop (the chosen chip, or the
    first when none is), where the arrow keys move and choose (←/→ follow the writing direction; ↑/↓ go back and
    forward in order) and Space or Enter chooses the focused chip. Choosing the chosen chip again keeps it. Give it a
    name: `label`, `aria-label` or `aria-labelledby`. A value not in `options` (one hidden by a filter, say) leaves no
    chip chosen and is kept. */
export const ChipGroup = /* @__PURE__ */ forwardRef(function ChipGroup<T extends string = string>({ options, label, value, defaultValue, onChange, name, required, requiredMessage, form, disabled, className, onKeyDown, ...props }: ChipGroupProps<T>, ref: Ref<HTMLDivElement>) {
  /* the group is never a tab stop of its own (its chips are), whatever a caller the type does not check passes */
  const { tabIndex: _tab, ...rest } = props as typeof props & { tabIndex?: number };
  const controlled = value !== undefined;
  const [inner, setInner] = useState<T | null>(defaultValue ?? null);
  const current = controlled ? value : inner;
  const root = useRef<HTMLDivElement>(null);
  const refs = useMemo(() => mergeRefs(ref, root), [ref]);
  const captionId = useStableId('sg-chip-group');
  const off = (i: number) => !!disabled || !!options[i]?.disabled;
  const at = options.findIndex((o) => o.value === current);
  const stop = disabled ? -1 : tabStop(at, options.length, off);
  const choose = (i: number) => {
    const o = options[i];
    if (!o || off(i) || o.value === current) return;
    if (!controlled) setInner(o.value);
    onChange?.(o.value);
  };
  const chosen = at >= 0 && !off(at) ? options[at] : undefined;
  const m = useMessages(), wordLang = useWordLang();
  const errorId = useStableId('sg-chip-group-e');
  /* the form it belongs to is told by a hidden <output> (it takes `form`), there with or without chips */
  const owner = useRef<HTMLOutputElement>(null);
  const none = options.every((_, i) => off(i));
  /* a reset of the form it belongs to goes back to the default, unless the app cancelled it (controlled: the app's) */
  const { missing, nodes: formNodes } = useFormField({
    control: owner, required, form, disabled: disabled || none, filled: chosen !== undefined, message: requiredMessage?.trim() || m.chooseRequired,
    /* a failed submit focuses the group's tab stop (with no chip to choose, it is not checked: `none` above) */
    focus: () => root.current?.querySelector<HTMLButtonElement>('.sg-chip-group__chips > [role="radio"][tabindex="0"]')?.focus(),
    onReset: () => { if (!controlled) setInner(defaultValue ?? null); },
  });
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(e);
    if (e.defaultPrevented || disabled) return;
    const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (!(e.key in step) && e.key !== 'Home' && e.key !== 'End') return;
    const chips = [...(root.current?.querySelectorAll<HTMLElement>('.sg-chip-group__chips > [role="radio"]') ?? [])];
    const from = chips.indexOf(e.target as HTMLElement);
    if (from < 0) return;
    e.preventDefault();
    const n = options.length;
    let i = -1;
    if (e.key === 'Home' || e.key === 'End') {
      const dir = e.key === 'Home' ? 1 : -1;
      for (let k = 0, j = dir > 0 ? 0 : n - 1; k < n; k++, j += dir) if (!off(j)) { i = j; break; }
    } else {
      const rtl = (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && getComputedStyle(e.currentTarget).direction === 'rtl';
      const d = step[e.key] * (rtl ? -1 : 1);
      for (let k = 1; k <= n; k++) { const j = (((from + d * k) % n) + n) % n; if (!off(j)) { i = j; break; } }
    }
    if (i < 0) return;
    chips[i]?.focus();
    choose(i);
  };
  /* the name: the caller's aria-labelledby, then its aria-label, then the caption; blank ones count as absent */
  const by = rest['aria-labelledby']?.trim() ? rest['aria-labelledby'] : undefined;
  const named = by ?? (rest['aria-label']?.trim() ? undefined : label != null && label !== false ? captionId : undefined);
  return (
    <div ref={refs} className={cx('sg-chip-group', className)} {...rest} role="radiogroup"
      aria-label={rest['aria-label']?.trim() ? rest['aria-label'] : undefined} aria-labelledby={named} aria-disabled={disabled || undefined} onKeyDown={keys}
      aria-required={required ? true : rest['aria-required']} aria-invalid={missing ? true : rest['aria-invalid']}
      aria-describedby={cx(rest['aria-describedby'], missing && errorId) || undefined} data-invalid={missing ? true : (rest as { 'data-invalid'?: unknown })['data-invalid'] as boolean | undefined}>
      {label != null && label !== false && <span id={captionId} className="sg-chip-group__label">{label}</span>}
      <div className="sg-chip-group__chips">
        {options.map((o, i) => (
          <Chip {...dataAttrs(o.dataAttributes)} key={o.value} role="radio" aria-checked={o.value === current} tabIndex={i === stop ? 0 : -1} disabled={off(i)} onClick={() => choose(i)}
            icon={o.icon == null || o.icon === false ? undefined : isValidElement<{ 'aria-hidden'?: boolean }>(o.icon) ? cloneElement(o.icon, { 'aria-hidden': true }) : <span aria-hidden="true">{o.icon}</span>}>{o.label}</Chip>
        ))}
      </div>
      {missing && <span id={errorId} className="sg-chip-group__error" lang={requiredMessage?.trim() ? undefined : wordLang(undefined, m, 'chooseRequired')}>{missing}</span>}
      {name !== undefined && chosen && <input type="hidden" name={name} form={form} value={chosen.value} />}
      <output ref={owner} hidden form={form} />
      {formNodes}
    </div>
  );
}) as <T extends string = string>(p: ChipGroupProps<T> & { ref?: Ref<HTMLDivElement> }) => ReactElement;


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

const AVATAR_HUES = ['iris', 'azure', 'teal', 'jade', 'amber', 'coral', 'rose', 'orchid'];
export type AvatarProps = MarkAttributes & {
  /** the person's name: the accessible name, the initials (first letters of the first two words) and the colour;
      without one the avatar is decorative, hidden from assistive technology and not a tab stop (a `tabIndex` given is
      ignored) */
  name?: string;
  /** the picture's URL; the initials show when it is missing or fails to load */
  src?: string;
  /** diameter in px */
  size?: number;
  className?: string; style?: CSSProperties;
};
/** A person's picture, or their initials on a colour picked from the name. A picture that fails to load falls back
    to the initials. */
export const Avatar = /* @__PURE__ */ forwardRef<HTMLSpanElement, AvatarProps>(function Avatar({ name = '', src, size = 40, className, style, ...rest }, ref) {
  /* by code point, so an emoji or a letter beyond the BMP is not cut in half; not by grapheme, which a server and a
     browser can cut differently (#429) */
  const initials = name.trim().split(/\s+/).map((w) => Array.from(w)[0] ?? '').slice(0, 2).join('').toUpperCase();
  const hue = AVATAR_HUES[[...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_HUES.length];
  const [broken, setBroken] = useState<string | null>(null);
  const showImg = !!src && broken !== src;
  /* an image that failed before React could hear it (a server-rendered page whose image erred before hydration) sends
     no error event: one the browser has finished with and drew nothing of is checked once mounted. Where decode() is
     there it has the last word (it fails only for a broken image, not for one, such as an SVG, without a size of its
     own) */
  const img = useRef<HTMLImageElement>(null);
  useIsoLayoutEffect(() => {
    const i = img.current;
    if (!src || !i || !i.complete || i.naturalWidth !== 0) return;
    if (typeof i.decode !== 'function') { setBroken(src); return; }
    let live = true;   /* an answer about an image since replaced says nothing of this one */
    i.decode().then(() => {}, () => { if (live) setBroken(src); });
    return () => { live = false; };
  }, [src, showImg]);
  return (
    /* without a name the portrait says nothing, so it is left out rather than read as an unnamed image */
    <span ref={ref} {...rest} className={cx('sg-avatar', className)} role={name ? 'img' : undefined} aria-label={name || undefined} aria-hidden={name ? undefined : true}
      tabIndex={name ? rest.tabIndex : undefined} aria-labelledby={undefined}
      style={{ '--_s': `${size}px`, '--_bg': `var(--sg-${hue}-200)`, '--_fg': `var(--sg-${hue}-800)`, '--_fg-hc': `var(--sg-${hue}-950)`, '--_bg-deep': `var(--sg-${hue}-300)`, ...style } as CSSProperties}>
      {showImg ? <img ref={img} src={src} alt="" onError={() => setBroken(src!)} /> : initials}
    </span>
  );
});

/* AvatarGroup (0.5): overlapping portraits and a "+N" for the rest. Each portrait keeps its name; the group is named
   by the count. +N is text, or a button when there is something to open (a list of everyone in a Popover). The
   portraits are flat and part from each other with a ring in the colour they sit on (--sg-avatar-ring, default the
   surface). Nothing moves: the roster is content. */
/* role="group" is its own; the name comes from aria-label, else `labels.group`, else the built-in words */
export type AvatarGroupProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role'> & {
  /** <Avatar /> elements */
  children: ReactNode;
  /** how many portraits to show before +N (default 4) */
  max?: number;
  /** how many people there are, when that is more than the portraits given (a count from the server) */
  total?: number;
  /** the diameter in px, given to every portrait (default 32) */
  size?: number;
  /** +N becomes a button; anchor a Popover to event.currentTarget */
  onMoreClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  labels?: { group?: (count: number) => string; more?: (hidden: number) => string };
  'aria-label'?: string;
  className?: string; style?: CSSProperties;
};
export const AvatarGroup = /* @__PURE__ */ forwardRef<HTMLDivElement, AvatarGroupProps>(function AvatarGroup({ children, max = 4, total, size = 32, onMoreClick, labels, 'aria-label': ariaLabel, className, style, ...rest }, ref) {
  const portraits = elements(children) as ReactElement<AvatarProps>[];
  const shown = portraits.slice(0, Math.max(0, Math.floor(Number.isFinite(max) ? max : 4)));
  const count = Math.max(Math.floor(Number.isFinite(total) ? total! : 0), portraits.length);
  const hidden = Math.max(0, count - shown.length);
  const m = useMessages();
  const more = labels?.more?.(hidden) ?? m.more(hidden);
  /* the circle holds two digits; the name keeps the real count */
  const shownMore = hidden > 99 ? '99+' : `+${hidden}`;
  return (
    <div ref={ref} {...rest} role="group" aria-label={ariaLabel ?? labels?.group?.(count) ?? m.people(count)}
      className={cx('sg-avatar-group', className)} style={{ '--_s': `${size}px`, ...style } as CSSProperties}>
      {shown.map((a, i) => cloneElement(a, { key: a.key ?? i, size }))}
      {hidden > 0 && (onMoreClick
        /* the name starts with what is shown ("+3", "99+") and goes on with the full count: a name that does not
           contain the visible text fails "label in name" (speech control says what it sees) */
        ? <button type="button" className="sg-avatar-group__more" onClick={onMoreClick}>{shownMore}<span className="sg-visually-hidden">{`, ${more}`}</span></button>
        : <span className="sg-avatar-group__more" role="img" aria-label={more}>{shownMore}</span>)}
    </div>
  );
});

/* ================================================================================================ Card */
type CardBase = {
  /** elevated (a shadow) or outlined (a hairline border, no shadow) */
  variant?: 'elevated' | 'outlined';
};
/* the containers a card without an action can be: an `as` naming a button or a link would make a control the types do
   not describe, so those are the `interactive` and `href` branches */
type CardTag = 'div' | 'article' | 'section' | 'aside' | 'li' | 'figure' | 'header' | 'footer' | 'main' | 'nav';
const CARD_TAGS = new Set<string>(['div', 'article', 'section', 'aside', 'li', 'figure', 'header', 'footer', 'main', 'nav'] satisfies CardTag[]);
/* never, not just left out: props spread from an object are checked against it too */
type CardLinkOwn = CardBase & {
  /** With `href` or `component` it may be `true`, never `false`: a card with a destination is already a link. */
  interactive?: true;
  /** words in place of the built-in ones for the theme's locale: `opensInNewTab`, which screen readers announce after
      the name of a card with `target="_blank"` */
  labels?: { opensInNewTab?: string };
  /** not taken: a link card renders its own hidden new-tab notice, so the content goes in `children` */
  dangerouslySetInnerHTML?: never;
  /** A link card cannot be disabled: render a card without `href` or `component` while the destination is not
      available. */
  disabled?: never;
  /** not taken: see `disabled` */
  'aria-disabled'?: never;
  /** Not with `href` or `component`: a link card is an `<a>`, or the component given. */
  as?: never;
};
type CardLinkNotOwn = keyof CardLinkOwn | 'component';

/** A card without an action: a surface that holds content and its own controls (a menu, a secondary button). */
type CardStaticProps = CardBase & Omit<HTMLAttributes<HTMLElement>, 'onClick'> & {
  /** the element to render on a card without an action (default 'div'): 'article', 'section', 'li' and the like (a
      button card is always a `<button>`). */
  as?: CardTag;
  interactive?: false;
  /* no onClick: a card that does something when pressed is a button (`interactive`) or a link (`href`), so it can be
     reached and pressed from the keyboard; a card that only holds controls keeps them inside. The never guards here
     and below carry no JSDoc, so the reference describes each option by the branch that takes it */
  onClick?: never;
  href?: never;
  component?: never;
  disabled?: never;
  /** a button card's type (default 'button'; pass 'submit' to submit a form); on a link card, the linked resource's
      media type */
  type?: never;
  labels?: never;
};
/** A card that is one button: its text, read as one, is the button's name. Everything inside is phrasing content
    (CardBody renders a span here); put no heading or other control inside. */
type CardButtonProps = CardBase & ButtonHTMLAttributes<HTMLButtonElement> & {
  /** renders the whole card as a button. Its text is read together as the button's name: put no heading or other
      control inside (a heading in a button is not announced as a heading). */
  interactive: true;
  /** runs when a button or link card is pressed. On a link card it runs before the link is followed, and
      `preventDefault()` keeps the page where it is */
  onClick?: MouseEventHandler<HTMLButtonElement>;
  /** disables a button card so it cannot be pressed, dimmed like other controls. */
  disabled?: boolean;
  as?: never;
  href?: never;
  component?: never;
  labels?: never;
};
/** A card that is one link: an `<a href>`, with a link's gestures (open in a new tab, copy the address). Put no other
    control inside. */
type CardLinkProps = CardLinkOwn & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, CardLinkNotOwn | 'href'> & {
  /** where the card goes: the card is then a link, an `<a>` with a link's gestures (open in a new tab, copy the
      address) */
  href: string;
  /** a router's link component to render in place of the `<a>` (left out, the ThemeProvider's `linkComponent`
      draws a path; 'a' is always an `<a>`); Card then takes that
      component's options (`to`, …), and the component must render an `<a href>` */
  component?: 'a';
};
/** A link card rendered through another component, e.g. a router link: Card takes that component's options (`to`, …),
    and the component must render an `<a href>` and pass on to it the ref, `className`, children, events and ARIA
    attributes. */
export type CardComponentProps<C extends ComponentType<any>> = CardLinkOwn & {
  /** the component to render in place of the `<a>`, such as a router's link; Card also takes that component's own
      options (`to`, …) */
  component: C;
  /** ref to the rendered element; typed as `HTMLElement` like other cards, so a ref to the anchor also fits */
  ref?: Ref<HTMLElement>;
} & OmitEach<ComponentPropsWithRef<C>, CardLinkNotOwn | 'ref'>;
/** Card's options: a static card, a button card (`interactive`) or a link card (`href`, or `component`). */
export type CardProps = CardStaticProps | CardButtonProps | CardLinkProps;

/* a button holds phrasing content only, so CardBody inside one is a span */
const CardInButton = /* @__PURE__ */ createContext(false);

/* what the function itself sees: the public signatures below are its contract */
type AnyCardProps = CardBase & Omit<HTMLAttributes<HTMLElement>, 'className'> & AnchorHTMLAttributes<HTMLElement> & {
  as?: ElementType; component?: ElementType; interactive?: boolean; disabled?: boolean; labels?: { opensInNewTab?: string }; type?: string;
  className?: string | ((...state: never[]) => string | undefined);
};

/** A surface that groups content. With `interactive` it is one button, with `href` (or `component`) one link; without
    either it takes no action of its own and holds its controls inside. */
export const Card = /* @__PURE__ */ forwardRef<HTMLElement, AnyCardProps>(function Card(
  { variant = 'elevated', interactive, as, component, labels, className, children, ...rest },
  ref,
) {
  const m = useMessages();
  const id = useStableId('sg-card'), linkFor = useLinkFor();
  /* a link with a destination: a component of its own (a router's, which supplies it), or an href (an empty href=""
     is still a URL). 'a' without an href, or a null component, is no link: an anchor without href has no role and no
     tab stop */
  const link = (component != null && component !== 'a') || rest.href != null;
  const button = !link && !!interactive;
  type Fn<R> = (...state: never[]) => R;
  const cls = (extra: string | undefined) => cx('sg-card', variant === 'outlined' && 'sg-card--outlined', (link || button) && 'sg-card--interactive', extra);
  if (button) {
    /* the button's own type wins over the default; an undefined one is still the default (a button with no type
       attribute submits its form) */
    const { type = 'button', ...props } = rest as ButtonHTMLAttributes<HTMLButtonElement>;
    return (
      <CardInButton.Provider value>
        <button ref={ref as Ref<HTMLButtonElement>} {...props} type={type} className={cls(className as string | undefined)}>{children}</button>
      </CardInButton.Provider>
    );
  }
  if (link) {
    const Comp = (component ?? linkFor(rest.href, rest.target, rest.download)) as 'a';
    const { target, rel, download, 'aria-describedby': describedBy } = rest;
    const blank = typeof target === 'string' && target.toLowerCase() === '_blank';
    /* a download does not open the file in a new tab, whatever the target */
    const own = blank && (download == null || download === false) ? `${id}-new` : undefined;
    /* inside the link and hidden: not part of the name (the visible text stays the name), yet aria-describedby can
       point at it */
    const notice = own && <span id={own} hidden>{labels?.opensInNewTab ?? m.opensInNewTab}</span>;
    return (
      <CardInButton.Provider value={false}>
        <Comp
          ref={ref as Ref<HTMLAnchorElement>}
          {...(rest as AnchorHTMLAttributes<HTMLAnchorElement>)}
          rel={blank ? relFor(rel) : rel}
          aria-describedby={cx(describedBy, own) || undefined}
          /* a router's NavLink may take both as functions of its state: they stay functions */
          className={(typeof className === 'function' ? (...s: never[]) => cls((className as Fn<string | undefined>)(...s)) : cls(className)) as string}
        >
          {(!notice ? children : typeof children === 'function' ? (...s: never[]) => <>{(children as Fn<ReactNode>)(...s)}{notice}</> : <>{children}{notice}</>) as ReactNode}
        </Comp>
      </CardInButton.Provider>
    );
  }
  /* a static card takes no action: an onClick from a caller the type does not check is not passed on (a div is not a control), nor
     is a disabled it cannot honour */
  const { onClick: _drop, disabled: _off, type: _type, ...own } = rest as AnyCardProps & { onClick?: unknown };
  /* the container tags only, also for a caller the type does not check: an `as` naming a control (a button, a link) would make one
     the types do not describe */
  const Comp = (typeof as === 'string' && CARD_TAGS.has(as) ? as : 'div') as 'div';
  return (
    <CardInButton.Provider value={false}>
      <Comp ref={ref as Ref<HTMLDivElement>} {...(own as HTMLAttributes<HTMLDivElement>)} className={cls(className as string | undefined)}>{children as ReactNode}</Comp>
    </CardInButton.Provider>
  );
}) as {
  /* the router signature first: a call with no `component` falls through to the others, the last of which
     createElement and ComponentProps<typeof Card> (they read the last signature) then see */
  <C extends ComponentType<any>>(p: CardComponentProps<C>): ReactElement | null;
  /* one signature for the three, so the reference lists every branch's options. The ref is typed as any card's (an
     HTMLElement), as before the branches: a ref to the exact element also fits */
  (p: CardProps & { ref?: Ref<HTMLElement> }): ReactElement | null;
};
export type CardMediaProps = React.ImgHTMLAttributes<HTMLImageElement>;
/** A picture across the card, edge to edge. It is decorative unless given an `alt` (default ''). An app's className is
    added to its own. */
export const CardMedia = /* @__PURE__ */ forwardRef<HTMLImageElement, CardMediaProps>(function CardMedia({ className, ...p }, ref) {
  return <img ref={ref} alt="" {...p} className={cx('sg-card__media', className)} />;
});
export type CardBodyProps = HTMLAttributes<HTMLElement>;
/** The card's content, padded. Inside a button card it is a span (a button holds phrasing content only), elsewhere a
    div; it lays out the same either way. */
export const CardBody = /* @__PURE__ */ forwardRef<HTMLElement, CardBodyProps>(function CardBody({ className, ...p }, ref) {
  const inButton = useContext(CardInButton);
  const Tag = inButton ? 'span' : 'div';
  return <Tag ref={ref as Ref<HTMLDivElement>} className={cx('sg-card__body', className)} {...p} />;
});
export type CardHeaderProps = Omit<HTMLAttributes<HTMLDivElement>, 'title'> & {
  /** the card's heading (an h3 unless `level` says otherwise) */
  title: ReactNode;
  /** a line under the title: the period, the source, the unit */
  description?: ReactNode;
  /** trailing controls: a segmented control, a filter, a "more" button */
  actions?: ReactNode;
  /** heading level of the title (default 3) */
  level?: 2 | 3 | 4 | 5 | 6;
};
/** A card's title row: what the card shows, and controls that change it. Put a CardBody below. For a link card or a
    card without an action; use `actions` only on a card without an action (a link card holds no other control, and a
    button card no heading). */
export const CardHeader = /* @__PURE__ */ forwardRef<HTMLDivElement, CardHeaderProps>(function CardHeader({ title, description, actions, level = 3, className, ...rest }, ref) {
  const H = `h${level}` as 'h3';
  return (
    <div ref={ref} className={cx('sg-card__header', className)} {...rest}>
      <div className="sg-card__heading"><H className="sg-card__title">{title}</H>{description && <p className="sg-card__desc">{description}</p>}</div>
      {actions && <div className="sg-card__actions">{actions}</div>}
    </div>
  );
});

/* ================================================================================================ Progress */
/* its role and value attributes are its own (no aria-valuenow while indeterminate); the name comes from `label`, else
   an app's aria-label, else the built-in word */
export type ProgressProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'aria-valuemin' | 'aria-valuemax' | 'aria-valuenow'> & {
  /** progress from 0 to `max`; a value below 0 counts as 0, and one above `max` as `max`. Leave unset while the
      amount is not known (an indeterminate bar); NaN is taken as unset */
  value?: number;
  /** the value at which progress is complete (default 100). When `max` is 0, negative or not finite (such as 0
      while a total is not known yet), the bar is indeterminate */
  max?: number;
  /** 'sm' is a thinner bar */
  size?: 'sm' | 'md';
  /** the accessible name: what is in progress (default "Progress") */
  label?: string;
};
export const Progress = /* @__PURE__ */ forwardRef<HTMLDivElement, ProgressProps>(function Progress({ value, max = 100, size = 'md', label, className, 'aria-label': ariaLabel, ...rest }, ref) {
  const words = useMessages();
  /* the amount is known with a value and a finite total above zero. 0 of 0 (a download whose size has not arrived)
     would be NaN, and a spring given NaN keeps it: no later amount moves it or brings it to rest */
  const total = Number.isFinite(max) && max > 0;
  const indeterminate = value === undefined || Number.isNaN(value) || !total;
  const p = indeterminate ? 0 : Math.min(1, Math.max(0, value / max));
  const el = useRef<HTMLDivElement>(null), bar = useRef<HTMLSpanElement>(null);
  /* a JS spring (smooth, of the personality) so frequent updates — a download ticking every 100 ms — keep their
     momentum instead of restarting a CSS transition from rest each time (which reads as stair-steps) */
  /* the bar's place for the page a server sends, kept as the first render had it: React writes it once, and the spring
     has it from then on */
  const [seed] = useState(() => (indeterminate ? undefined : { '--_p': p.toFixed(4) } as CSSProperties));
  useSpringFollow(el, p, !indeterminate, (v) => bar.current?.style.setProperty('--_p', Math.min(1, Math.max(0, v)).toFixed(4)));
  const refs = useMemo(() => mergeRefs(ref, el), [ref]);
  return (
    <div ref={refs} {...rest} role="progressbar" aria-label={label ?? ariaLabel ?? words.progress} aria-valuemin={0} aria-valuemax={total ? max : undefined} aria-valuenow={indeterminate ? undefined : Math.min(max, Math.max(0, value))}
      className={cx('sg-progress', size === 'sm' && 'sg-progress--sm', indeterminate && 'sg-progress--indeterminate', className)}>
      <span ref={bar} className="sg-progress__bar" style={seed} />
    </div>
  );
});

/* ================================================================================================ Page control */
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

