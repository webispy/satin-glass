import { toISODate } from './iso-date';

const pad = (n: number) => String(n).padStart(2, '0');
/** A date and time as DateTimePicker takes and gives it, "2026-12-16T09:30", in local time (its seconds are
    dropped). The value has no time zone: the Date is read in the time zone the code runs in.
    @param d the date and time
    @returns a 'YYYY-MM-DDTHH:mm' string; years outside 0–9999 have a sign and six digits, as toISODate writes them */
export const toDateTimeString = (d: Date) => `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
