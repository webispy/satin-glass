/* Link: a text link in prose and table cells (#6). */
import { forwardRef, type AnchorHTMLAttributes, type ComponentPropsWithRef, type ComponentType, type ElementType, type ReactElement, type ReactNode, type Ref } from 'react';
import { cx } from './utils';
import { useLinkFor } from './link-component';
import { mapState, NewTabArrow, useNewTab } from './new-tab';

type LinkOwnProps = {
  /** the text colour: 'accent' (default) uses the link colour; 'inherit' takes the surrounding text's (for a link in
      secondary text or a table cell), so the underline alone marks it and the parent's colour sets the contrast */
  tone?: 'accent' | 'inherit';
  /** the link leaves the app: adds an arrow after the text. It does not change where the link opens (use `target`
      for that) */
  external?: boolean;
  /** words in place of the built-in ones for the theme's locale: `opensInNewTab`, which screen readers announce after
      the name of a link with `target="_blank"` */
  labels?: { opensInNewTab?: string };
};

/* Link draws its own children (an arrow, a hidden notice), so raw inner HTML cannot be given as well */
type NotOwn = keyof LinkOwnProps | 'component' | 'dangerouslySetInnerHTML';
/* never, not just left out: props spread from an object are checked against it too */
type NoInnerHtml = {
  /** not taken: Link draws its own children (the arrow, the new-tab notice), so the text goes in `children` */
  dangerouslySetInnerHTML?: never;
};

/** A native link: an `<a>` with an `href`. */
export type LinkProps = LinkOwnProps & NoInnerHtml & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, NotOwn | 'href'> & {
  /** where the link goes. It is used as given: an address from a model, a tool or a user should be checked first
      (React 18 renders a `javascript:` href, which runs in the app's page when pressed). SourceList, Citation and
      AttachmentCard check theirs */
  href: string;
  /** a router's link component to render in place of the `<a>`; Link then takes that component's options (`to`, …)
      instead of `href`, and the component must render an `<a href>`. Left out, a path is drawn by the ThemeProvider's
      `linkComponent` when there is one, and anything else is an `<a>`; 'a' is always an `<a>` */
  component?: 'a';
};

/* Omit over each member of a union, so an adapter whose props are a union keeps each branch's required props */
type OmitEach<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/* (a private copy in each file that needs it: one shared between the entries would be a type their declarations name
   and no entry exports) */
/** A Link rendered through another component, e.g. a router link: Link takes that component's options (`to`, …), and
    the component must render an `<a href>` and pass on to it the ref, `className`, children, events and ARIA
    attributes. If `className` or `children` is a function of the component's state (as in a NavLink), it stays one. */
export type LinkComponentProps<C extends ComponentType<any>> = LinkOwnProps & NoInnerHtml & {
  /** the component to render in place of the `<a>`, such as a router's link; Link also takes that component's own
      options (`to`, …) */
  component: C;
} & OmitEach<ComponentPropsWithRef<C>, NotOwn>;

/* what the function itself sees: the two public signatures below are its contract */
type AnyLinkProps = LinkOwnProps & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children'> & {
  component?: ElementType;
  className?: string | ((...state: never[]) => string | undefined);
  children?: ReactNode | ((...state: never[]) => ReactNode);
};

/* attributes taken off a link without a destination, so it neither acts nor counts as a link */
const INERT = new Set(['target', 'rel', 'download', 'role', 'tabIndex', 'href', 'hrefLang', 'ping', 'referrerPolicy']);

/** A text link in a sentence or a table cell: the surrounding text's font, the link colour and an underline that is
    always there. `target="_blank"` adds `rel="noopener"`, the arrow, and a description telling screen readers that it
    opens in a new tab or window. */
export const Link = /* @__PURE__ */ forwardRef<HTMLAnchorElement, AnyLinkProps>(function Link(
  { component, tone = 'accent', external, labels, className, children, ...rest },
  ref,
) {
  const { href, target, rel, download, 'aria-describedby': describedBy } = rest;
  /* called before the placeholder below returns, so the hooks run in the same order on every render */
  const { blank, notice, attrs } = useNewTab('sg-link', { target, rel, download, describedBy, labels });
  const linkFor = useLinkFor();
  const Comp = (component ?? linkFor(href, target, download)) as 'a';
  const cls = (extra: string | undefined) => cx('sg-link', tone === 'inherit' && 'sg-link--inherit', extra);
  /* an <a> with no href is a placeholder, not a link: no role, no tab stop. It shows as plain text and keeps no
     handlers (an empty href="" is still a URL) */
  if (Comp === 'a' && (href === undefined || href === null)) {
    const shown = Object.fromEntries(Object.entries(rest).filter(([k]) => !/^on[A-Z]/.test(k) && !INERT.has(k)));
    return <a ref={ref} {...shown} className={cx('sg-link', typeof className === 'string' ? className : undefined)}>{typeof children === 'function' ? null : children}</a>;
  }
  const extra = external || blank;
  const after = extra && <><NewTabArrow className="sg-link__arrow" />{notice}</>;
  return (
    <Comp
      ref={ref}
      {...rest}
      {...attrs}
      /* a router's NavLink may take both as functions of its state: they stay functions */
      className={mapState(className, cls) as string}
    >
      {/* with nothing to add, the children go on as given (a function stays the component's own) */}
      {(!extra ? children : mapState(children, (c) => <>{c}{after}</>)) as ReactNode}
    </Comp>
  );
}) as {
  /* the router signature first: a call with no `component` falls through to the native one, which createElement and
     ComponentProps<typeof Link> (they read the last signature) then see */
  <C extends ComponentType<any>>(p: LinkComponentProps<C>): ReactElement | null;
  (p: LinkProps & { ref?: Ref<HTMLAnchorElement> }): ReactElement | null;
};
