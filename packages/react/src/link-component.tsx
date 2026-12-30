/* The app's router link, set once on a ThemeProvider (`linkComponent`), and which of the library's links go through it
   (#823). Internal, but for the two types, which foundation.tsx exports. */
import { useContext, type AnchorHTMLAttributes, type ComponentType, type ElementType, type RefAttributes } from 'react';
import { createContext } from './context';

/** What a ThemeProvider's `linkComponent` is given: the attributes of the `<a>` it takes the place of, with the `href` as the
    app wrote it. Its ref is the anchor's */
export type LinkComponentAttributes = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'dangerouslySetInnerHTML'> & {
  /** the path to go to, as the app wrote it: it starts with one `/` */
  href: string;
};
/** What draws the app's own links (a ThemeProvider's `linkComponent`): a router's link that takes an `href`, an adapter
    around one that does not, or 'a' for native links */
export type LinkComponent = 'a' | ComponentType<LinkComponentAttributes & RefAttributes<HTMLAnchorElement>>;

export const LinkComponentCtx = /* @__PURE__ */ createContext<LinkComponent>('a');

/* A path within the site, as a browser and a router both read it: a browser drops tabs and line breaks anywhere, and
   takes "//host" and "/\host" for another site. The rest means one thing to a browser and
   another to a router ("#part" may drop the query, "./x" start from the route), or is not the app's to route */
const isPath = (href: string) => href[0] === '/' && !/^\/[/\\]/.test(href.replace(/[\t\n\r]/g, ''));

/** Internal. Picks what draws a link that has no `component` of its own: the app's link component for a path that opens
    here, else the native 'a' (another site, a part of this page, a new tab or a named window, a download) */
export function useLinkFor(): (href: unknown, target?: unknown, download?: unknown) => ElementType {
  const link = useContext(LinkComponentCtx);
  return (href, target, download) => (link !== 'a' && typeof href === 'string' && isPath(href)
    && (target == null || target === '_self') && (download == null || download === false) ? link : 'a');
}
