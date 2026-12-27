/* the calendars that fit a Gregorian grid and its list of years: the same months and days, and one number for each year
   (Thailand's: 2026 is 2569). Not the Japanese one, where a year can hold two eras, nor the Taiwanese, which counts
   backwards before 1912 */
const FITS = /^(gregory|iso8601|buddhist)$/;

/** A formatter for the days the calendar and the pickers work in, which are Gregorian: a locale whose calendar has
    other months or days (Persian, Islamic, Hebrew) would name another day than the grid numbers, so its dates are written
    on the Gregorian calendar, in its own language. A locale Intl does not take ('x-company') is written as en-US is. */
export function dateFormat(locale: string, o: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let f: Intl.DateTimeFormat;
  try { f = new Intl.DateTimeFormat(locale, o); } catch { return new Intl.DateTimeFormat('en-US', o); }
  return FITS.test(f.resolvedOptions().calendar) ? f : new Intl.DateTimeFormat(locale, { ...o, calendar: 'gregory' });
}
