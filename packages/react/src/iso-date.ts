/* yyyy-mm-dd, the year in four digits (0042); outside 0–9999, a sign and six digits (-000001: 2 BC), as in ISO 8601's
   expanded years and in what Date parses */
const isoYear = (y: number) => (y >= 0 && y <= 9999 ? String(y).padStart(4, '0') : `${y < 0 ? '-' : '+'}${String(Math.abs(y)).padStart(6, '0')}`);
/** A day as an ISO 8601 date, "2026-12-06", in local time (unlike Date#toISOString, which uses UTC): the value
    DatePicker writes to its hidden form field.
    @param d the day; its time of day is ignored
    @returns a 'YYYY-MM-DD' string; years outside 0–9999 have a sign and six digits ('-000001'), as ISO 8601 expanded
    years do */
export const toISODate = (d: Date) => `${isoYear(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
