/* Citation and SourceList (#22): the sources of an answer. A Citation is a numbered chip in the answer's text, a
   button whose HoverCard shows the source (on hover, on keyboard focus, and pinned by a press, so on touch too);
   SourceList is the numbered list of them under the answer. Both take the same Source. */
import { forwardRef, useId, type ButtonHTMLAttributes, type HTMLAttributes, type ReactNode } from 'react';
import { cx } from './utils';
import { HoverCard, type HoverCardProps } from './hovercard';
import { Link, type LinkProps } from './link';
import { useMessages } from './messages';

/** one source of an answer: a page, a file, a document */
export type Source = {
  /** the source's title: the link's text */
  title: string;
  /** where it is; without one the source is shown as text only (a file, a document without a link) */
  url?: string;
  /** the site's or the publisher's name, shown with the icon; left out, the host of an absolute http(s) `url` */
  site?: string;
  /** a 16 px favicon or file icon (decorative); left out, a globe for a source with a `url`, else a page */
  icon?: ReactNode;
  /** the passage the answer drew on: in the card (up to 4 lines), not in the list */
  snippet?: ReactNode;
  /** when it was published or changed: a `<time>` the app formats (the same text on the server and the client); in
      the card, not in the list */
  date?: ReactNode;
};

/** native link options for a source's link (`target`, `rel`, `onClick`, …); its address is the source's `url` */
export type SourceLinkProps = Omit<LinkProps, 'href' | 'children' | 'component'>;

const absolute = (url?: string) => !!url && /^https?:\/\//i.test(url);
/* the host of an absolute http(s) address, without a leading www. (the same on the server and the client) */
function hostOf(url?: string): string | undefined {
  if (!absolute(url)) return undefined;
  try { return new URL(url!).hostname.replace(/^www\./i, '') || undefined; } catch { return undefined; }
}
const siteOf = (s: Source) => s.site ?? hostOf(s.url);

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
  <span className="sg-source__icon" aria-hidden="true">{source.icon ?? (source.url ? <GlobeGlyph /> : <PageGlyph />)}</span>
);

/* the title: a Link to the url (with the external arrow for an absolute address, its new-tab notice in the
   component's locale), else text */
function SourceTitle({ source, linkProps, opensInNewTab, id }: { source: Source; linkProps?: SourceLinkProps; opensInNewTab: string; id?: string }) {
  /* the id that names the card is on the title's own text: an `id` in linkProps stays the link's */
  const text = <span id={id}>{source.title}</span>;
  if (!source.url) return <span className="sg-source__title">{text}</span>;
  return (
    <Link href={source.url} external={absolute(source.url)} {...linkProps}
      labels={{ opensInNewTab, ...linkProps?.labels }} className={cx('sg-source__title', linkProps?.className as string | undefined)}>
      {text}
    </Link>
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
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
} & Pick<HoverCardProps, 'placement' | 'open' | 'defaultOpen' | 'onOpenChange'>;

/** A numbered source chip in an answer's text: a button named "Source 1: <title>", whose card shows the source on
    hover, on keyboard focus and on a press (so on touch too). */
export const Citation = /* @__PURE__ */ forwardRef<HTMLButtonElement, CitationProps>(function Citation({ index, source, linkProps, labels, locale, className, placement = 'top', open, defaultOpen, onOpenChange, ...attrs }, ref) {
  /* the chip's name is its number and title: an aria-labelledby from a caller the type does not check would
     replace it */
  const { 'aria-labelledby': _labelledby, ...rest } = attrs as typeof attrs & { 'aria-labelledby'?: string };
  const m = useMessages(locale);
  const name = (labels?.source ?? m.citation.source)(index, source.title);
  const titleId = useId();
  const site = siteOf(source);
  const card = (
    <div className="sg-source-card">
      {(site || source.date) && (
        <div className="sg-source-card__site">
          <SourceIcon source={source} />
          {site && <span className="sg-source-card__site-name">{site}</span>}
          {source.date && <span className="sg-source-card__date">{source.date}</span>}
        </div>
      )}
      <SourceTitle id={titleId} source={source} linkProps={linkProps} opensInNewTab={m.opensInNewTab} />
      {source.snippet != null && <div className="sg-source-card__snippet">{source.snippet}</div>}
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

/** The numbered sources under an answer, one line each: the number, the icon, the title (a link) and the site. */
export const SourceList = /* @__PURE__ */ forwardRef<HTMLElement, SourceListProps>(function SourceList({ sources, start = 1, title, headingLevel = 3, 'aria-label': ariaLabel, linkProps, labels, locale, className, ...rest }, ref) {
  const m = useMessages(locale);
  const headingId = useId();
  if (!sources.length) return null;
  const H = `h${headingLevel}` as 'h3';
  const heading = title === false ? null : title ?? labels?.title ?? m.citation.sources;
  return (
    <section ref={ref} {...rest} className={cx('sg-sources', className)}>
      {heading != null && <H id={headingId} className="sg-sources__title">{heading}</H>}
      {/* role="list": Safari drops a list's role when its markers are hidden, as these are (the number is drawn) */}
      <ol className="sg-sources__list" role="list" start={start} aria-labelledby={heading != null && !ariaLabel ? headingId : undefined} aria-label={ariaLabel}>
        {sources.map((s, i) => {
          const site = siteOf(s);
          return (
            <li key={i} className="sg-sources__row">
              <span className="sg-sources__number">{start + i}</span>
              <SourceIcon source={s} />
              <span className="sg-sources__text">
                <SourceTitle source={s} linkProps={linkProps} opensInNewTab={m.opensInNewTab} />
                {site && <span className="sg-sources__site">{site}</span>}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
});
