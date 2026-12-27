/** the siblings asked for, as whole pages (Pagination lays itself out by the same number) */
export const wholeSiblings = (n: number) => (Number.isNaN(n) ? 1 : Math.max(0, Math.floor(n)));

/** The page numbers to show: 1 … 4 5 [6] 7 8 … 20 (gaps as null). Always the same length while the current page
    moves through the middle, so the buttons do not jump around under the pointer. Pagination uses it; it is exported
    for a pager drawn another way.
    @param page the current page, counted from 1
    @param count how many pages there are
    @param siblings how many whole pages to show on each side of the current one (a fraction drops to the whole ones; below 0
    is none, and NaN is the default)
    @returns the page numbers in order, with null where a gap (…) goes; every page when they all fit */
export function pageWindow(page: number, count: number, siblings = 1): (number | null)[] {
  siblings = wholeSiblings(siblings);
  const slots = siblings * 2 + 5;   /* first, last, current, siblings, two gaps */
  if (count <= slots) return Array.from({ length: count }, (_, i) => i + 1);
  const left = Math.max(page - siblings, 3), right = Math.min(page + siblings, count - 2);
  if (page - siblings <= 3) return [...Array.from({ length: slots - 2 }, (_, i) => i + 1), null, count];
  if (page + siblings >= count - 2) return [1, null, ...Array.from({ length: slots - 2 }, (_, i) => count - (slots - 3) + i)];
  return [1, null, ...Array.from({ length: right - left + 1 }, (_, i) => left + i), null, count];
}
