/* Pagination (0.3): pages with first / last always in reach and the neighbourhood of the current one; gaps
   fold into "…". Narrow containers switch to "3 / 20" between the arrows (a container query, no measuring). */
import { forwardRef, type CSSProperties, type HTMLAttributes } from 'react';
import { cx } from './utils';
import { ChevronLeftIcon, ChevronRightIcon } from './icons';
import { useMessages } from './messages';

export type PaginationProps = Omit<HTMLAttributes<HTMLElement>, 'children' | 'onChange'> & {
  /** the current page, from 1 (controlled; use with `onChange`) */
  page: number;
  /** how many pages there are (at least 1) */
  pageCount: number;
  onChange: (page: number) => void;
  /** pages shown on each side of the current one */
  siblings?: number;
  /** name of the landmark (default "Pagination") */
  'aria-label'?: string;
  labels?: { previous?: string; next?: string; page?: (n: number) => string };
};

/** The page numbers to show: 1 … 4 5 [6] 7 8 … 20 (gaps as null). Always the same length while the current page
    moves through the middle, so the buttons do not jump around under the pointer. Pagination uses it; it is exported
    for a pager drawn another way.
    @param page the current page, counted from 1
    @param count how many pages there are
    @param siblings how many pages to show on each side of the current one
    @returns the page numbers in order, with null where a gap (…) goes; every page when they all fit */
export function pageWindow(page: number, count: number, siblings = 1): (number | null)[] {
  const slots = siblings * 2 + 5;   /* first, last, current, siblings, two gaps */
  if (count <= slots) return Array.from({ length: count }, (_, i) => i + 1);
  const left = Math.max(page - siblings, 3), right = Math.min(page + siblings, count - 2);
  if (page - siblings <= 3) return [...Array.from({ length: slots - 2 }, (_, i) => i + 1), null, count];
  if (page + siblings >= count - 2) return [1, null, ...Array.from({ length: slots - 2 }, (_, i) => count - (slots - 3) + i)];
  return [1, null, ...Array.from({ length: right - left + 1 }, (_, i) => left + i), null, count];
}

export const Pagination = /* @__PURE__ */ forwardRef<HTMLElement, PaginationProps>(function Pagination({ page, pageCount, onChange, siblings = 1, 'aria-label': labelProp, labels = {}, className, style, ...rest }, ref) {
  const words = useMessages(), m = words.pagination, label = labelProp ?? m.nav;
  const count = Math.max(1, pageCount), cur = Math.min(Math.max(1, page), count);
  const pageLabel = labels.page ?? m.page;
  const go = (n: number) => { if (n >= 1 && n <= count && n !== cur) onChange(n); };
  /* longer numbers widen every slot, so the switch to the compact form moves out with them (the stylesheet has one
     width for each count of digits from 3 to 7) */
  const digits = String(count).length;
  return (
    /* --_digits: every slot as wide as the widest page number, so nothing shifts while the window moves */
    <nav ref={ref} {...rest} aria-label={label} className={cx('sg-pagination', className)} data-wide={siblings > 1 || undefined} data-digits={digits > 2 ? Math.min(digits, 7) : undefined} style={{ ...style, ['--_digits' as string]: digits } as CSSProperties}>
      <button type="button" className="sg-pagination__step" aria-label={labels.previous ?? m.previous} disabled={cur <= 1} onClick={() => go(cur - 1)}><ChevronLeftIcon /></button>
      <ol className="sg-pagination__pages">
        {pageWindow(cur, count, siblings).map((n, i) => (
          <li key={n ?? `gap${i}`}>
            {n === null ? <span className="sg-pagination__gap" aria-hidden="true">…</span> : (
              <button type="button" className="sg-pagination__page" aria-label={pageLabel(n)} aria-current={n === cur ? 'page' : undefined} onClick={() => go(n)}>{n}</button>
            )}
          </li>
        ))}
      </ol>
      {/* narrow: the page list is hidden, so the current page is said here ("Page 3 of 20"), with the same numbers
          as the visible "3 / 20"; an app's own `labels.page` names the page, before the visible count */}
      <span className="sg-pagination__compact"><span aria-hidden="true">{cur} / {count}</span><span className="sg-visually-hidden">{labels.page ? `${labels.page(cur)} / ${count}` : words.pageOf(words.page, cur, count)}</span></span>
      <button type="button" className="sg-pagination__step" aria-label={labels.next ?? m.next} disabled={cur >= count} onClick={() => go(cur + 1)}><ChevronRightIcon /></button>
    </nav>
  );
});
