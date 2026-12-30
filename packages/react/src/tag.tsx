/* Tag (0.3): a short status for table cells and cards ("배송 중", "재고 부족"). A tag says something, and may link to
   its subject (#547): with `href`, or a router's link in `component`, it is an <a> that goes there ("Billing" in a
   chat's header, to the project's page). It never does anything else: a control you press to act or to choose is a
   Chip. `onClick` alone does not make a tag a link or a button. Colour backs up the words, never replaces them. Long
   text ends in an ellipsis within the space the tag is given, as in a chip, and the icon keeps its size; the full
   text stays in the DOM, so a linked tag's name is the whole label. A linked tag takes a target of at least 24 × 24 px
   (the visible tag is still drawn 22 px high, centred in it), and opens in a new tab or window as a Link does (new-tab.tsx). */
import { forwardRef, type AnchorHTMLAttributes, type ComponentPropsWithRef, type ComponentType, type ElementType, type HTMLAttributes, type ReactElement, type ReactNode, type Ref, type RefAttributes } from 'react';
import { cx, type Tone } from './utils';
import { useLinkFor } from './link-component';
import { mapState, NewTabArrow, useNewTab } from './new-tab';

type TagOwnProps = {
  /** the colour; it backs up the words and never carries the meaning alone */
  tone?: Tone;
  /** soft fill (default) or a hairline outline (quieter, for many tags side by side) */
  variant?: 'soft' | 'outline';
  /** a small icon before the text, 12 px unless the CSS variable `--sg-tag-icon-size` is set on the tag or around it
      (it inherits; a length above zero in px or rem; at most 16 px is advised, which leaves 3 px above and below it in
      the 22 px tag). An SVG is sized when it is the icon itself or the one SVG in a span; a composed icon (a span
      holding several SVGs) keeps its layers' own sizes. In a linked tag it is hidden from screen readers (the words
      name the link) */
  icon?: ReactNode;
};

/** A tag that only says something: a `<span>`. */
export type TagProps = TagOwnProps & Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  children: ReactNode;
  /** a link to the tag's subject; with it the tag is an `<a>` (TagLinkProps). When neither `href` nor `component` is
      given, the tag is a `<span>` */
  href?: undefined;
  /** a router's link component to render the tag through (TagComponentProps). When neither `href` nor
      `component` is given, the tag is a `<span>` */
  component?: undefined;
};

type TagLinkOwnProps = TagOwnProps & {
  /** words in place of the built-in ones for the theme's locale: `opensInNewTab`, which screen readers announce after
      the name of a linked tag with `target="_blank"` */
  labels?: { opensInNewTab?: string };
};
/* the tag draws its own children (the label, the cue, a hidden notice), so raw inner HTML cannot be given as well */
type NotOwn = keyof TagLinkOwnProps | 'component' | 'dangerouslySetInnerHTML';
type NoInnerHtml = {
  /** not taken: the tag draws its own children (the label, the arrow, the new-tab notice), so the text goes in
      `children` */
  dangerouslySetInnerHTML?: never;
};

/** A tag that links to its subject: an `<a>` with an `href`. It goes there and does nothing else (a Chip is for
    actions). `target="_blank"` adds `rel="noopener"`, the arrow, and a description telling screen readers that it
    opens in a new tab or window, as a Link does. */
export type TagLinkProps = TagLinkOwnProps & NoInnerHtml & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, NotOwn | 'href' | 'children'> & {
  /** the words of the tag; they name the link, the whole label even when it ends in an ellipsis */
  children: ReactNode;
  /** where the tag links to (its subject's page); an empty string is a destination too */
  href: string;
  /** the native `<a>`. Left out, a path is drawn by the ThemeProvider's `linkComponent` when there is one; a router's link component goes in the same option, with that component's own
      options in place of `href` (TagComponentProps) */
  component?: 'a';
};

/* Omit over each member of a union, so an adapter whose props are a union keeps each branch's required props */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/* (a private copy in each file that needs it: one shared between the entries would be a type their declarations name
   and no entry exports) */
/** A linked tag rendered through another component, e.g. a router link: the tag takes that component's options
    (`to`, …), and the component must render an `<a href>` and pass on to it the ref, `className`, children, events and
    ARIA attributes. If `className` or `children` is a function of the component's state (as in a NavLink), it stays
    one. */
export type TagComponentProps<C extends ComponentType<any>> = TagLinkOwnProps & NoInnerHtml & {
  /** the component to render in place of the `<a>`, such as a router's link; the tag also takes that component's own
      options (`to`, …) */
  component: C;
} & OmitEach<ComponentPropsWithRef<C>, NotOwn>;

/* what the function itself sees: the three public signatures below are its contract */
type AnyTagProps = TagLinkOwnProps & Omit<AnchorHTMLAttributes<HTMLElement>, 'className' | 'children'> & {
  component?: ElementType;
  className?: string | ((...state: never[]) => string | undefined);
  children?: ReactNode | ((...state: never[]) => ReactNode);
};

/* the cue after a linked tag's label, there at rest (#547): it goes to a page in the app */
const Chevron = () => (
  <svg className="sg-tag__chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M9.5 6l6 6-6 6" />
  </svg>
);

type AnyTagLinkProps = Omit<AnyTagProps, 'tone' | 'variant'> & { tone: Tone; variant: 'soft' | 'outline'; linkRef: Ref<HTMLAnchorElement> };

/* a linked tag, its own component so that only a link calls the hooks it needs (useId among them): a static tag
   calls none, so the ids React gives to what it holds stay as they were before #547 */
function TagLink({ children, tone, variant, icon, className, component, labels, linkRef, ...rest }: AnyTagLinkProps) {
  const { target, rel, download, 'aria-describedby': describedBy } = rest;
  const { blank, notice, attrs } = useNewTab('sg-tag', { target, rel, download, describedBy, labels });
  const linkFor = useLinkFor();
  const Comp = (component ?? linkFor(rest.href, target, download)) as 'a';
  /* the icon is hidden from screen readers in a span the tag owns (the words name the link), whatever the icon does
     with its props; the stylesheet sizes an SVG in it as it does one in the tag */
  const shownIcon = icon != null && icon !== false && <span className="sg-tag__icon" aria-hidden="true">{icon}</span>;
  /* the cue after the label: the arrow for a new tab or window, else the chevron */
  const after = <>{blank ? <NewTabArrow className="sg-tag__arrow" /> : <Chevron />}{notice}</>;
  return (
    <Comp
      ref={linkRef}
      data-tone={tone}
      {...rest}
      {...attrs}
      /* a router's NavLink may take both as functions of its state: they stay functions */
      className={mapState(className, (c) => cx('sg-tag', variant === 'outline' && 'sg-tag--outline', 'sg-tag--link', c)) as string}
    >
      {mapState(children, (c) => <>{shownIcon}<span className="sg-tag__label">{c}</span>{after}</>) as ReactNode}
    </Comp>
  );
}

export const Tag = /* @__PURE__ */ forwardRef<HTMLElement, AnyTagProps>(function Tag(
  { children, tone = 'neutral', variant = 'soft', icon, className, ...rest },
  ref,
) {
  /* a link when it has somewhere to go: an href (an empty one too), or a router's component, which takes its own
     options (`to`); nothing else, onClick included, turns a tag into a link */
  const { component, href } = rest;
  if ((component !== undefined && component !== 'a') || (href !== undefined && href !== null)) {
    return <TagLink {...rest} tone={tone} variant={variant} icon={icon} className={className} linkRef={ref as Ref<HTMLAnchorElement>}>{children}</TagLink>;
  }
  const { component: _c, labels: _l, ...shown } = rest;
  return <span ref={ref as Ref<HTMLSpanElement>} className={cx('sg-tag', variant === 'outline' && 'sg-tag--outline', className as string | undefined)} data-tone={tone} {...(shown as HTMLAttributes<HTMLSpanElement>)}>{icon}<span className="sg-tag__label">{children as ReactNode}</span></span>;
}) as {
  /* the router signature first, then the native link: a call with neither falls through to the span, which
     createElement and ComponentProps<typeof Tag> (they read the last signature) then see, as before #547 */
  <C extends ComponentType<any>>(p: TagComponentProps<C>): ReactElement | null;
  (p: TagLinkProps & RefAttributes<HTMLAnchorElement>): ReactElement | null;
  (p: TagProps & RefAttributes<HTMLSpanElement>): ReactElement | null;
  /* what forwardRef gave before the signatures were written out: the tag is still a ForwardRefExoticComponent */
  displayName?: string;
  readonly $$typeof: symbol;
};
