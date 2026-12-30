import {
  forwardRef, useContext, type AnchorHTMLAttributes, type ButtonHTMLAttributes, type ComponentPropsWithRef, type ComponentType, type ElementType, type HTMLAttributes,
  type MouseEventHandler, type ReactElement, type ReactNode, type Ref,
} from 'react';
import { createContext } from './context';
import { cx, relFor, useStableId } from './utils';
import { useLinkFor } from './link-component';
import { useMessages } from './messages';

/* Omit over each member of a union (a private copy: button.tsx) */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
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
