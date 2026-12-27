/* Pagination (0.3): pages with first / last always in reach and the neighbourhood of the current one; gaps
   fold into three dots. Narrow containers switch to "3 / 20" between the arrows (a container query, no measuring). */
import { forwardRef, type CSSProperties, type HTMLAttributes } from 'react';
import { cx } from './utils';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { useLocaleOf, useMessages, useWordLang } from './messages';
export { pageWindow } from './page-window';
import { pageWindow, wholeSiblings } from './page-window';

export type PaginationProps = Omit<HTMLAttributes<HTMLElement>, 'children' | 'onChange'> & {
  /** the current page, from 1 (controlled; use with `onChange`). Held to the pages there are; a fraction is read as the
      page it is in, and NaN as the first */
  page: number;
  /** how many pages there are (at least 1). A fraction drops to the whole pages; a count that is not finite is 1 */
  pageCount: number;
  onChange: (page: number) => void;
  /** pages shown on each side of the current one (whole pages: a fraction drops to them, and below 0 is none) */
  siblings?: number;
  /** name of the landmark (default "Pagination") */
  'aria-label'?: string;
  labels?: { previous?: string; next?: string; page?: (n: number) => string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};


export const Pagination = /* @__PURE__ */ forwardRef<HTMLElement, PaginationProps>(function Pagination({ page, pageCount, onChange, siblings = 1, 'aria-label': labelProp, labels = {}, locale, className, style, ...rest }, ref) {
  const words = useMessages(locale), m = words.pagination, label = labelProp ?? m.nav;
  /* words in another language than the page's say so; inside a landmark marked that way, the app's own keep the page's.
     A landmark the app names by an element of its own is not marked */
  const theme = useLocaleOf(), lang = useWordLang(locale), navLang = rest['aria-labelledby'] ? undefined : lang(labelProp, m, 'nav');
  const langOf = (own: unknown, section: object, key: string) => lang(own, section, key) ?? (navLang && theme);
  /* whole pages only: a count that is not finite is one page, a NaN page the first; a fraction drops to its page */
  const count = Number.isFinite(pageCount) ? Math.max(1, Math.floor(pageCount)) : 1;
  const cur = Number.isNaN(page) ? 1 : Math.min(Math.max(1, Math.floor(page)), count);
  const pageLabel = labels.page ?? m.page;
  const go = (n: number) => { if (n >= 1 && n <= count && n !== cur) onChange(n); };
  /* longer numbers widen every slot, so the switch to the compact form moves out with them (the stylesheet has one
     width for each count of digits from 3 to 7) */
  const digits = String(count).length;
  return (
    /* --_digits: every slot as wide as the widest page number, so nothing shifts while the window moves */
    <nav ref={ref} lang={navLang} {...rest} aria-label={label} className={cx('sg-pagination', className)} data-wide={wholeSiblings(siblings) > 1 || undefined} data-digits={digits > 2 ? Math.min(digits, 7) : undefined} style={{ ...style, ['--_digits' as string]: digits } as CSSProperties}>
      <button type="button" className="sg-pagination__step" lang={langOf(labels.previous, m, 'previous')} aria-label={labels.previous ?? m.previous} disabled={cur <= 1} onClick={() => go(cur - 1)}><ChevronLeftIcon /></button>
      <ol className="sg-pagination__pages">
        {pageWindow(cur, count, siblings).map((n, i) => (
          <li key={n ?? `gap${i}`}>
            {n === null ? <span className="sg-pagination__gap" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><circle cx="6" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="18" cy="12" r="1.6" /></svg></span> : (
              <button type="button" className="sg-pagination__page" lang={langOf(labels.page, m, 'page')} aria-label={pageLabel(n)} aria-current={n === cur ? 'page' : undefined} onClick={() => go(n)}>{n}</button>
            )}
          </li>
        ))}
      </ol>
      {/* narrow: the page list is hidden, so the current page is said here ("Page 3 of 20"), with the same numbers
          as the visible "3 / 20"; an app's own `labels.page` names the page, before the visible count */}
      <span className="sg-pagination__compact"><span aria-hidden="true">{cur} / {count}</span><span className="sg-visually-hidden" lang={langOf(labels.page, words, 'pageOf')}>{labels.page ? `${labels.page(cur)} / ${count}` : words.pageOf(words.page, cur, count)}</span></span>
      <button type="button" className="sg-pagination__step" lang={langOf(labels.next, m, 'next')} aria-label={labels.next ?? m.next} disabled={cur >= count} onClick={() => go(cur + 1)}><ChevronRightIcon /></button>
    </nav>
  );
});
