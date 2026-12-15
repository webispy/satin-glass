/* What Link and a linked Tag (#547) share: where a link opens and what it tells screen readers about it, and the
   router-state functions a NavLink may take. Internal: not exported from the package (index.ts and the entries do
   not re-export this module), so it can change with the two components. */
import { useContext } from 'react';
import { cx, relFor, useStableId } from './utils';
import { useLocale } from './foundation';
import { fallbackLang, isSupplied, NoticeCtx, useMessages } from './messages';

/** the up-right arrow after a link's text: the link leaves the app, or opens in a new tab or window */
export const NewTabArrow = ({ className }: { className: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M7.5 16.5L16.5 7.5M9 7.5h7.5V15" />
  </svg>
);

/** Where a link opens, and the hidden notice for a new tab or window. `target="_blank"` (case-insensitively) opens one:
    `rel` then gets noopener (and loses opener), and the notice is drawn and named in `aria-describedby` after the
    caller's own ids, unless the link is a download, which does not open the file in a new tab. The notice is in the
    first words given: `labels.opensInNewTab`, then an enclosing component's (NoticeCtx), then the theme's
    messages, then the built-in words, marked as English under a locale that has none. Its id is stable across the
    server and the browser. Hooks: call it on every render, whether or not the link has a destination. */
export function useNewTab(prefix: string, p: { target?: unknown; rel?: string; download?: unknown; describedBy?: string; labels?: { opensInNewTab?: string } }) {
  const m = useMessages(), locale = useLocale(), given = useContext(NoticeCtx);
  const id = useStableId(prefix);
  const blank = typeof p.target === 'string' && p.target.toLowerCase() === '_blank';
  /* a download does not open the file in a new tab, whatever the target (React leaves out a null download) */
  const own = blank && (p.download == null || p.download === false) ? `${id}-new` : undefined;
  /* the notice is marked with the language it is written in: the app's wording (labels, or the theme's messages) is
     in the page's; an enclosing component (NoticeCtx) supplies its own; the built-in words fall back to English under a
     locale that has none ('ja-JP') */
  const lang = p.labels?.opensInNewTab !== undefined ? undefined : given ? given.lang : fallbackLang(locale, isSupplied(m, 'opensInNewTab'));
  /* inside the link, so the parent keeps one child; hidden, so it is not part of the name (the visible text stays the
     name, WCAG 2.5.3), yet aria-describedby can still point at it, also when aria-label names the link */
  const notice = own ? <span id={own} hidden lang={lang}>{p.labels?.opensInNewTab ?? given?.text ?? m.opensInNewTab}</span> : null;
  return {
    blank,
    notice,
    /* the attributes for the link itself */
    attrs: { rel: blank ? relFor(p.rel) : p.rel, 'aria-describedby': cx(p.describedBy, own) || undefined },
  };
}

/* every argument the component passes goes on (a NavLink passes its state; another may pass more) */
type Fn<R> = (...state: never[]) => R;
/** a value a router's NavLink may take as a function of its state: a function stays one, its result mapped */
export function mapState<V, R>(v: V | Fn<V>, f: (v: V) => R): R | Fn<R> {
  return typeof v === 'function' ? (...s: never[]) => f((v as Fn<V>)(...s)) : f(v);
}
