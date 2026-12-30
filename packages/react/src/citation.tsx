/* Citation and SourceList (#22): the sources of an answer. A Citation is a numbered chip in the answer's text, a
   button whose HoverCard shows the source (on hover, on keyboard focus, and pinned by a press, so on touch too);
   SourceList is the numbered list of them under the answer. Both take the same Source. */
import { forwardRef, useId, useMemo, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from './utils';
import { HoverCard, type HoverCardProps } from './hovercard';
import { Link, type LinkProps } from './link';
import { isSupplied, NoticeCtx, useLocaleOf, useMessages, type Messages } from './messages';
import { wordsLocale } from './elapsed';
import { useLocale } from './foundation';
import { shownSlot } from './badge-slot';

/** one source of an answer: a page, a file, a document */
export type Source = {
  /** what identifies the source, unique among the list's sources: SourceList keys its row by it, so a reorder moves the
      row (and a link with the focus in it) with its source; left out, the row is keyed by its place. Its number still
      comes from its place */
  id?: string;
  /** the source's title: the link's text */
  title: string;
  /** where it is; without one the source is shown as text only (a file, a document without a link). Only an http,
      https or mailto address, or one with no scheme (relative), is a link: any other (`javascript:`, `data:`) is
      shown as text, as without one, since a source's address often comes from a model or a tool */
  url?: string;
  /** the site's or the publisher's name, shown with the icon; left out, the host of an absolute http(s) `url` */
  site?: string;
  /** a 16 px favicon or file icon (decorative); left out, a globe for a source with a `url` that is a link, else a
      page */
  icon?: ReactNode;
  /** the passage the answer drew on: in the card (up to 4 lines), not in the list */
  snippet?: ReactNode;
  /** when it was published or changed: a `<time>` the app formats (the same text on the server and the client); in
      the card, not in the list */
  date?: ReactNode;
  /** A BCP 47 language tag for the source's own text (`title`, `site` and `snippet`) when it differs from the language
      around it; it is set as their `lang` attribute. The date and the built-in words keep the component's language. */
  lang?: string;
};

/** native link options for a source's link (`target`, `rel`, `onClick`, …); its address is the source's `url` */
export type SourceLinkProps = Omit<LinkProps, 'href' | 'children' | 'component'>;

const absolute = (url?: string) => !!url && /^https?:\/\//i.test(url);
/* an address that can be a link: http, https or mailto, or one with no scheme (relative, or `//host/…`). A source's
   url often comes from a model or a tool, and React 18 renders a `javascript:` href (with only a warning), which
   would run in the app's page when pressed. Its start is read as the browser reads it: without tabs and line breaks,
   or the spaces and control characters before it */
const linkable = (url: string) => {
  const u = url.replace(/[\t\n\r]/g, '').replace(/^[\u0000-\u0020]+/, '');
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(u)?.[1].toLowerCase();
  return scheme === undefined || scheme === 'http' || scheme === 'https' || scheme === 'mailto';
};
/* the host of an absolute http(s) address, without a leading www. (the same on the server and the client) */
function hostOf(url?: string): string | undefined {
  if (!absolute(url)) return undefined;
  try { return new URL(url!).hostname.replace(/^www\./i, '') || undefined; } catch { return undefined; }
}
const siteOf = (s: Source) => s.site ?? hostOf(s.url);
/* the site's language: the source's for a name it gives, none for a host read from its address */
const siteLang = (s: Source) => (s.site !== undefined ? s.lang : undefined);

const GlobeGlyph = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} aria-hidden="true" focusable="false">
    <circle cx="8" cy="8" r="6.25" /><path d="M1.75 8h12.5M8 1.75c1.7 1.8 2.5 3.9 2.5 6.25S9.7 12.45 8 14.25C6.3 12.45 5.5 10.35 5.5 8S6.3 3.55 8 1.75Z" />
  </svg>
);
const PageGlyph = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.3} strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 1.75h5l3 3v9.5H4z" /><path d="M9 1.75v3h3" />
  </svg>
);
const SourceIcon = ({ source }: { source: Source }) => (
  <span className="sg-source__icon" aria-hidden="true">{source.icon ?? (source.url && linkable(source.url) ? <GlobeGlyph /> : <PageGlyph />)}</span>
);

/* the new-tab notice in the component's words, marked with the language they are written in: the built-in word is
   the component's locale's (English where it has none), an app's word through the theme's messages the theme's (the
   list may sit in text of another language, an agent's, so neither is left to inherit) */
const noticeOf = (m: Messages, loc: string, themeLoc: string) => ({ text: m.opensInNewTab, lang: isSupplied(m, 'opensInNewTab') ? themeLoc : wordsLocale(loc) });

/* the title: a Link to the url (with the external arrow for an absolute address, its new-tab notice in the
   component's words), else text */
function SourceTitle({ source, linkProps, notice, id }: { source: Source; linkProps?: SourceLinkProps; notice: { text: string; lang?: string }; id?: string }) {
  /* the id that names the card is on the title's own text: an `id` in linkProps stays the link's */
  const text = <span id={id} lang={source.lang}>{source.title}</span>;
  if (!source.url || !linkable(source.url)) return <span className="sg-source__title">{text}</span>;
  /* the address after linkProps: an object with an `href` in it (which the type refuses) must not replace the one checked */
  return (
    <NoticeCtx.Provider value={notice}>
      {/* native: an address in the data is not a route of the app's, to load ahead or to resolve as one */}
      <Link external={absolute(source.url)} {...linkProps} component="a" href={source.url} className={cx('sg-source__title', linkProps?.className as string | undefined)}>
        {text}
      </Link>
    </NoticeCtx.Provider>
  );
}

export type CitationProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'type' | 'aria-label' | 'aria-labelledby'> & {
  /** the number shown, 1-based: the source's place in the answer's SourceList */
  index: number;
  /** the source the chip stands for, shown in its card */
  source: Source;
  /** native link options for the card's link (`target="_blank"`, `rel`, `onClick`); its address is `source.url` */
  linkProps?: SourceLinkProps;
  /** words of its own: the chip's name from its number and the source's title, which must keep the number as a word
      (WCAG 2.5.3) */
  labels?: { source?: (n: number, title: string) => string };
  /** the locale of the built-in words (default: the theme's, else 'en-US'). When set, it is also the `lang` of the
      pop-up card, which is shown apart from the text around the chip; the source's own text keeps `source.lang` */
  locale?: string;
} & Pick<HoverCardProps, 'placement' | 'open' | 'defaultOpen' | 'onOpenChange'>;

/** A numbered source chip in an answer's text: a button named "Source 1: <title>", whose card shows the source on
    hover, on keyboard focus and on a press (so on touch too). */
export const Citation = /* @__PURE__ */ forwardRef<HTMLButtonElement, CitationProps>(function Citation({ index, source, linkProps, labels, locale, className, placement = 'top', open, defaultOpen, onOpenChange, ...attrs }, ref) {
  /* the chip's name is its number and title: an aria-labelledby from a caller the type does not check would
     replace it */
  const { 'aria-labelledby': _labelledby, ...rest } = attrs as typeof attrs & { 'aria-labelledby'?: string };
  const m = useMessages(locale), loc = useLocaleOf(locale), themeLoc = useLocale();
  const notice = useMemo(() => noticeOf(m, loc, themeLoc), [m, loc, themeLoc]);
  const name = (labels?.source ?? m.citation.source)(index, source.title);
  const titleId = useId();
  const site = siteOf(source), hasDate = shownSlot(source.date);
  const card = (
    <div className="sg-source-card" lang={locale}>
      {(site || hasDate) && (
        <div className="sg-source-card__site">
          <SourceIcon source={source} />
          {site && <span className="sg-source-card__site-name" lang={siteLang(source)}>{site}</span>}
          {hasDate && <span className="sg-source-card__date">{source.date}</span>}
        </div>
      )}
      <SourceTitle id={titleId} source={source} linkProps={linkProps} notice={notice} />
      {source.snippet != null && <div className="sg-source-card__snippet" lang={source.lang}>{source.snippet}</div>}
    </div>
  );
  return (
    <HoverCard content={card} placement={placement} aria-labelledby={titleId} width={320}
      open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <button ref={ref} {...rest} type="button" className={cx('sg-citation', className)} aria-label={name}>
        <span className="sg-citation__pill">{index}</span>
      </button>
    </HoverCard>
  );
});

export type SourceListProps = Omit<HTMLAttributes<HTMLElement>, 'children' | 'title'> & {
  /** the sources, in the order of their numbers */
  sources: readonly Source[];
  /** the first number (default 1), when the list continues another */
  start?: number;
  /** the heading: left out, "Sources" (출처 in Korean); false shows none, and `aria-label` names the list */
  title?: ReactNode | false;
  /** the heading's level (default 3) */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  /** the list's name when it has no heading */
  'aria-label'?: string;
  /** native link options for every row's link (`target="_blank"`, `rel`, `onClick`); each address is the source's `url` */
  linkProps?: SourceLinkProps;
  /** words of its own: the heading (when `title` is left out) */
  labels?: { title?: string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

/* each row's key: its source's id, or its place when it has none (or when an earlier source has the same id). The two
   kinds are prefixed apart, so a list that mixes them cannot give two rows one key */
function rowKeys(sources: readonly Source[]): string[] {
  const seen = new Set<string>();
  return sources.map((s, i) => {
    if (typeof s.id !== 'string' || seen.has(s.id)) return `at:${i}`;
    seen.add(s.id);
    return `id:${s.id}`;
  });
}

/** The numbered sources under an answer, one line each: the number, the icon, the title (a link) and the site. */
export const SourceList = /* @__PURE__ */ forwardRef<HTMLElement, SourceListProps>(function SourceList({ sources, start = 1, title, headingLevel = 3, 'aria-label': ariaLabel, linkProps, labels, locale, className, ...rest }, ref) {
  const m = useMessages(locale), loc = useLocaleOf(locale), themeLoc = useLocale();
  const headingId = useId();
  const notice = useMemo(() => noticeOf(m, loc, themeLoc), [m, loc, themeLoc]);
  if (!sources.length) return null;
  const H = `h${headingLevel}` as 'h3';
  const keys = rowKeys(sources);
  const heading = title === false ? null : title ?? labels?.title ?? m.citation.sources;
  /* the built-in heading is marked with the language it is written in, as the notice is: the list may sit in text of
     another language (an agent's); a word from the theme's messages is the theme's, an app's heading the page's */
  const headingLang = title != null || labels?.title !== undefined ? undefined : isSupplied(m.citation, 'sources') ? themeLoc : wordsLocale(loc);
  return (
    <section ref={ref} {...rest} className={cx('sg-sources', className)}>
      {heading != null && <H id={headingId} className="sg-sources__title" lang={headingLang}>{heading}</H>}
      {/* role="list": Safari drops a list's role when its markers are hidden, as these are (the number is drawn) */}
      <ol className="sg-sources__list" role="list" start={start} aria-labelledby={heading != null && !ariaLabel ? headingId : undefined} aria-label={ariaLabel}>
        {sources.map((s, i) => {
          const site = siteOf(s);
          return (
            <li key={keys[i]} className="sg-sources__row">
              <span className="sg-sources__number">{start + i}</span>
              <SourceIcon source={s} />
              <span className="sg-sources__text">
                <SourceTitle source={s} linkProps={linkProps} notice={notice} />
                {site && <span className="sg-sources__site" lang={siteLang(s)}>{site}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
});
