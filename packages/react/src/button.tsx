import {
  forwardRef, useContext, useMemo, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ComponentPropsWithRef, type ComponentType, type ElementType, type HTMLAttributes,
  type JSX, type MouseEvent, type ReactElement, type ReactNode, type Ref, type RefAttributes,
} from 'react';
import { cx, InTooltip, mergeRefs, useMergedRefs, useClient } from './utils';
import { useDevWarning } from './dev-warning';
import { useGlassLight } from './foundation';
import { glassClass } from './glass-class';
import { useLinkFor } from './link-component';
import { Spinner } from './spinner';
import { nameless } from './icon-name';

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
