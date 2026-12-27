/* How much one message may hold. web_core validates a message with zod 3, which keeps every error it finds, at 4 to
   11 KB of memory for each wrong value: a malformed message of 2 MB could use 1 GB and bring the tab down. So the
   values that can be wrong in large numbers have a low limit, which keeps such a message to about 250 MB (more only
   with field names hundreds of characters long, which the errors repeat). The plain cells of a list's records (the
   text, numbers and nulls in a Table's rows) are right wherever the catalogs take records, and count only towards a
   higher limit. The limits leave room for what the catalogs draw: a Table's 5,000 rows of up to 18 fields each, a
   Log's 10,000 lines. They bound one message, not what many small ones build up in the data model. */
/** the most values one message may hold: each string, number, boolean, null, list and object is one */
export const MAX_VALUES = 100_000;
/** the most of them that are not a plain cell of a record in a list */
export const MAX_PARTS = 20_000;

/** the most rows a Satin Table draws; past it, it draws the first ones and says so */
export const MAX_ROWS = 5000;

const nest = (v: unknown): v is object => v !== null && typeof v === 'object';
/* a field every record schema takes: a name not empty and not starting with "@", and text, a finite number or null */
const cell = (k: string, v: unknown) => k !== '' && k[0] !== '@' && (v === null || typeof v === 'string' || Number.isFinite(v));

/** Which limit a message is over, or undefined. The message is a copy, walked as JSON (lists and objects). Counting
    stops once a limit is passed, however much follows, and does not recurse, so a deep message cannot overflow the
    stack. */
export function oversize(message: unknown): string | undefined {
  let parts = 1, cells = 0;
  /* what is still to be read: objects that are a list's items, whose fields may be cells, and the rest */
  const records: object[] = [], others: object[] = [];
  const over = () => parts > MAX_PARTS || parts + cells > MAX_VALUES;
  if (nest(message)) others.push(message);
  while (records.length || others.length) {
    const record = records.length > 0, v = (record ? records : others).pop()!;
    if (Array.isArray(v)) {
      /* by its length: a list's holes are items too, each read as a missing one */
      parts += v.length;
      if (!over()) for (const x of v) if (nest(x)) (Array.isArray(x) ? others : records).push(x);
    } else {
      for (const k in v) {
        const x = (v as Record<string, unknown>)[k];
        if (record && cell(k, x)) cells++; else parts++;
        if (over()) break;
        if (nest(x)) others.push(x);
      }
    }
    if (parts > MAX_PARTS) return `more than ${MAX_PARTS.toLocaleString('en')} values besides the cells of records`;
    if (over()) return `more than ${MAX_VALUES.toLocaleString('en')} values`;
  }
  return undefined;
}
