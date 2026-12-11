/* The Satin catalog v1 (#407, #408) as models: what an agent may write for each component, which web_core checks before
   anything is drawn, and from which the catalog document is computed. No React here. Once released, v1 is frozen: its
   schema, defaults, units and interaction rules. Any change to what goes over the wire, an addition included, takes
   the next ID (v2). */
import { z } from 'zod';
import { spec, specDef, type CatalogOptions } from '@a2ui/web_core';
import { DataBindingSchema, DynamicNumberSchema, DynamicStringSchema } from '@a2ui/web_core/v1_0';
import { parseDay } from './format';

/** The Satin catalog v1's ID: the URL its document is served at, and what `capabilities()` lists under `1.0` once
    the catalog is added. It never changes meaning. */
export const SATIN_CATALOG_V1_ID = 'https://webispy.github.io/satin-glass/a2ui/catalogs/satin/v1/catalog.json';
const COMMON = 'https://a2ui.org/specification/v1_0/common_types.json';

/* ---- formats: one rule for every value. `date` is a calendar day with no time zone; `datetime` is an instant */
const FormatNumber = z.object({ kind: z.literal('number') }).strict();
const FormatCurrency = z.object({
  kind: z.literal('currency'),
  currency: z.string().regex(/^[A-Z]{3}$/).describe('The ISO 4217 code of the currency, such as "EUR".'),
}).strict();
const FormatPercent = z.object({
  kind: z.literal('percent'),
  percentOf: z.enum(['fraction', 'whole']).describe('What the value is a percentage of: "fraction" writes 0.12 as 12%, "whole" writes 12 as 12%.'),
}).strict();
const FormatDate = z.object({ kind: z.literal('date') }).strict()
  .describe('A calendar day with no time zone, written "YYYY-MM-DD".');
const FormatDateTime = z.object({
  kind: z.literal('datetime'),
  timeZone: z.string().min(1).optional().describe('The IANA time zone the instant is shown in, such as "Europe/Lisbon". Default: the session\'s.'),
}).strict().describe('An instant, written in ISO 8601 with its offset or "Z".');
const FormatText = z.object({ kind: z.literal('text') }).strict();

/** how a value is written, in the session's locale */
export const FormatSchema = specDef('Format', z.discriminatedUnion('kind', [FormatNumber, FormatCurrency, FormatPercent, FormatDate, FormatDateTime, FormatText])
  .describe('How a value is written, in the session\'s locale (the one the renderer was given, even where the page\'s differs).'));
/** how a number is written: the formats a number takes */
export const NumberFormatSchema = specDef('NumberFormat', z.discriminatedUnion('kind', [FormatNumber, FormatCurrency, FormatPercent])
  .describe('How a number is written, in the session\'s locale.'));
export type Format = z.infer<typeof FormatSchema>;

/* ---- record lists: a typed literal array, or a binding to one in the data model. A field's name cannot start with
   "@", which A2UI keeps for its own keys */
const Scalar = z.union([z.string(), z.number().finite(), z.null()]);
const FIELD = /^[^@]/;
/* the wire's rules for a field, as predicates: its name (RecordSchema's key pattern) not empty and not starting with
   "@"; its value (Scalar) a string, a finite number or null */
const isFieldName = (k: string) => FIELD.test(k);
const isScalar = (v: unknown) => v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));
/* what Zod's record parser takes for an object: not a list, a promise (anything with `then` and `catch` functions), a
   map, a set or a date, whatever fields they carry */
const isPlainObject = (v: Record<string, unknown>) =>
  !Array.isArray(v) && !(typeof v.then === 'function' && typeof v.catch === 'function') && !(v instanceof Map) && !(v instanceof Set) && !(v instanceof Date);
/**
 * What is wrong with a record by RecordSchema's rules, or undefined: the same answer as `RecordSchema.safeParse`, from a
 * scan that makes nothing per record, for bound lists of thousands of rows. It takes for an object what Zod's record
 * parser takes, and visits the fields that parser visits (`for … in`: the record's enumerable fields, inherited ones
 * included).
 */
export function recordProblem(row: Record<string, unknown>): { shape: 'object' | 'field-name' | 'field-value'; why: string } | undefined {
  if (!isPlainObject(row)) return { shape: 'object', why: 'it is a list, a promise, a map, a set or a date, not a record' };
  for (const k in row) {
    if (!isFieldName(k)) return { shape: 'field-name', why: 'a field\'s name is empty or starts with "@"' };
    if (!isScalar(row[k])) return { shape: 'field-value', why: 'a field is not a string, a finite number or null' };
  }
  return undefined;
}
/** one record (a table's row), as the wire takes it: fields with a name not empty and not starting with "@", each a
    string, a finite number or null. A bound list of rows is checked against it too. */
export const RecordSchema = spec(z.record(z.string().regex(FIELD), Scalar).describe('One row: its fields by name, each a string, a number or null (missing).'),
  { keywords: { propertyNames: { pattern: '^[^@]' } } });
/** one fact, as the wire takes it; a bound list of facts is checked against it too */
export const FactItemSchema = z.object({
  label: z.string().describe('The term.'),
  value: Scalar.describe('The value: a string, a number or null (missing).'),
  format: FormatSchema.optional(),
}).strict();

const Column = z.object({
  key: z.string().regex(FIELD).describe('The field of each row this column shows.'),
  label: DynamicStringSchema.describe('REF:#/$defs/DynamicString|The column\'s header.'),
  format: FormatSchema.optional(),
}).strict();

const uniqueKeys = (columns: { key: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  columns.forEach((c, i) => {
    if (seen.has(c.key)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'key'], message: `The column key "${c.key}" is used twice.` });
    seen.add(c.key);
  });
};

export const TableApi = {
  name: 'Table',
  schema: spec(z.object({
    caption: DynamicStringSchema.describe('REF:#/$defs/DynamicString|The table\'s visible name, shown above it.'),
    columns: z.array(Column).min(1).superRefine(uniqueKeys)
      .describe('The columns, in order. Each key is used once. A column aligns its values by its format: numbers at the end.'),
    rows: z.union([z.array(RecordSchema), DataBindingSchema])
      .describe('The rows: a list of records, or a binding to one. A table of more than 50 rows scrolls inside a fixed height; past 5,000 rows only the first 5,000 are drawn, and the table says so.'),
    rowKey: z.string().regex(FIELD).describe('The field that identifies each row: unique, a string or a number. Sorting and focus follow it.'),
    sortable: z.boolean().default(false).describe('The headers sort the rows by their raw values: ascending, descending, then the rows\' own order. A missing value sorts last.').optional(),
  }).strict().describe('A table of records the user can read and sort. Sorting is local: it writes nothing back.'), { mixins: [] }),
};

export const FactsApi = {
  name: 'Facts',
  schema: spec(z.object({
    label: DynamicStringSchema.describe('REF:#/$defs/DynamicString|The list\'s visible name, if any.').optional(),
    items: z.union([z.array(FactItemSchema), DataBindingSchema])
      .describe('The facts, in order: a list of { label, value, format? }, or a binding to one. Each value can be copied.'),
  }).strict().describe('Labelled facts, such as a booking or an order. The renderer chooses the layout.'), { mixins: [] }),
};

export const StatApi = {
  name: 'Stat',
  schema: spec(z.object({
    label: DynamicStringSchema.describe('REF:#/$defs/DynamicString|What the number is.'),
    value: DynamicNumberSchema.describe('REF:#/$defs/DynamicNumber|The number.'),
    format: NumberFormatSchema,
    delta: DynamicNumberSchema.describe('REF:#/$defs/DynamicNumber|The change against the comparison, signed. Its direction comes from its sign.').optional(),
    deltaFormat: NumberFormatSchema.optional(),
    comparison: DynamicStringSchema.describe('REF:#/$defs/DynamicString|What the change is measured against, such as "vs last week".').optional(),
    deltaMeaning: z.enum(['increase-is-good', 'decrease-is-good', 'neutral']).default('neutral')
      .describe('Whether a rise is good, bad or neither. Without it, a rise is not shown as good.').optional(),
  }).strict().describe('One number that matters, and how it moved. The change is written in `deltaFormat`, by default the value\'s format.'), { mixins: [] }),
};

/* ---- the agent's own work (#408): a plan, the sources of an answer, a log. Each record a list holds has an `id`,
   unique in its list: a step's status change, or a reorder of the sources, keeps its row (and the focus in it) */
const uniqueIds = (what: string) => (list: { id: string }[], ctx: z.RefinementCtx) => {
  const seen = new Set<string>();
  list.forEach((x, i) => {
    if (seen.has(x.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [i, 'id'], message: `The ${what} ID "${x.id}" is used twice.` });
    seen.add(x.id);
  });
};

/** the states a step is drawn in; any other string is drawn as `unknown` */
export const STEP_STATUSES = ['pending', 'running', 'waiting', 'done', 'failed', 'skipped', 'stopped', 'unknown'] as const;
/** one step of a plan, as the wire takes it; a bound list of steps is checked against the same rules */
export const StepSchema = z.object({
  id: z.string().min(1).describe('What identifies the step, unique among the plan\'s steps: its row stays the same as its status changes.'),
  title: z.string().min(1).describe('What the step does: its row\'s name.'),
  status: z.string().describe('The step\'s state: "pending" (not started; the default), "running", "waiting" (for the user), "done", "failed", "skipped" (it never ran), "stopped" (it ran but did not finish) or "unknown" (the record does not say how it ended). Any other string is drawn as "unknown".').optional(),
  description: z.string().describe('More about the step, in a line under it.').optional(),
  startedAt: z.number().finite().describe('When it started, in Unix epoch milliseconds on the agent\'s clock: while it runs or waits, a clock counts from it.').optional(),
  endedAt: z.number().finite().describe('When it ended, in Unix epoch milliseconds on the same clock: with startedAt, the time it took is shown once it is done, failed, stopped or unknown.').optional(),
}).strict();

/** one source of an answer, as the wire takes it; a bound list of sources is checked against the same rules */
export const SourceSchema = z.object({
  id: z.string().min(1).describe('What identifies the source, unique among the sources: a citation names it, and its row follows it when the list is reordered.'),
  title: z.string().min(1).describe('The source\'s title: its link\'s text.'),
  url: z.string().describe('Where it is: an http or https address, which opens in a new tab. The app may refuse it; the title is then shown as text.').optional(),
  site: z.string().describe('The site\'s or the publisher\'s name; left out, the address\'s host.').optional(),
  snippet: z.string().describe('The passage the answer drew on, shown in the citation\'s card.').optional(),
  /* a day that exists (2026-02-30 does not): a literal that names none rejects its batch, as the bound check refuses it */
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => Number.isFinite(parseDay(d)), 'a calendar day that exists')
    .describe('When it was published or changed: a calendar day, written "YYYY-MM-DD", shown in the session\'s locale.').optional(),
}).strict();
const Sources = z.union([z.array(SourceSchema).superRefine(uniqueIds('source')), DataBindingSchema]);

/** the most lines a Log takes */
export const MAX_LOG_LINES = 10000;
/** a log's lines, as the wire takes them; a bound frame is checked against the same rules */
export const LogFrameSchema = z.object({
  firstLine: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).describe('The number of the first line in `lines` (default 1). Trimming lines from the start replaces the whole frame once, with firstLine raised by as many lines as were dropped.').optional(),
  lines: z.array(z.string().regex(/^[^\r\n]*$/)).max(MAX_LOG_LINES).describe('The lines, oldest first, each without a line break, at most 10,000. Append by writing the next index (/run/log/lines/<length>). Escapes such as ANSI colours are shown as text.'),
}).strict().superRefine((f, ctx) => {
  if (f.lines.length - 1 > Number.MAX_SAFE_INTEGER - (f.firstLine ?? 1)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['firstLine'], message: 'The last line\'s number is past the largest safe integer.' });
});

export const PlanApi = {
  name: 'Plan',
  schema: spec(z.object({
    label: DynamicStringSchema.describe('REF:#/$defs/DynamicString|The plan\'s visible heading, which names its list of steps.'),
    steps: z.union([z.array(StepSchema).superRefine(uniqueIds('step')), DataBindingSchema])
      .describe('The steps, in order: a list of { id, title, status?, description?, startedAt?, endedAt? }, or a binding to one. A status change writes the step\'s status at its place in the list (/plan/steps/2/status); a reorder replaces the whole list.'),
  }).strict().describe('An agent\'s plan, step by step, with each step\'s state and the time it took. It is read-only: nothing in it can be pressed.'), { mixins: [] }),
};

export const SourcesApi = {
  name: 'Sources',
  schema: spec(z.object({
    sources: Sources.describe('The sources, in the order of their numbers: a list of { id, title, url?, site?, snippet?, date? }, or a binding to one. An empty list shows nothing.'),
  }).strict().describe('The numbered sources of an answer, under a heading the renderer writes in the session\'s language. A CitedText bound to the same data numbers its citations by their place here.'), { mixins: [] }),
};

export const CitedTextApi = {
  name: 'CitedText',
  schema: spec(z.object({
    sources: Sources.describe('The sources the citations name: the same data as the answer\'s Sources (bind both to one path), or a list for an answer that shows none.'),
    runs: z.array(z.union([z.string(), z.object({ sourceId: z.string().min(1).describe('The ID of the source cited.') }).strict()]))
      .describe('The answer\'s text, in order: plain text, and { sourceId } where a source is cited. A citation is drawn as a numbered chip (its number is the source\'s place in `sources`) whose card shows the source; while the sources have not arrived, or when none has that ID, as "[?]". The same source may be cited more than once.'),
  }).strict().describe('A paragraph of an answer with numbered citations of its sources. The text is plain: no markdown, HTML or links.'), { mixins: [] }),
};

export const LogApi = {
  name: 'Log',
  schema: spec(z.object({
    label: DynamicStringSchema.describe('REF:#/$defs/DynamicString|The log\'s visible title; left out, the renderer\'s word for a log, in the session\'s language.').optional(),
    log: z.union([LogFrameSchema, DataBindingSchema])
      .describe('The lines: { firstLine?, lines }, or a binding to one. The agent keeps them: it appends to stream and trims from the start. A frame of more than 10,000 lines is refused. A new run takes a new component ID.'),
  }).strict().describe('Long monospace output, such as a build log or a tool\'s output: it follows the last line as lines arrive, and the user can search, wrap and copy it. Nothing in it is sent back.'), { mixins: [] }),
};

/** the document-level fields of the catalog document */
export const SATIN_DOCUMENT_OPTIONS: CatalogOptions = {
  schemaUri: 'https://json-schema.org/draft/2020-12/schema',
  schemaId: SATIN_CATALOG_V1_ID,
  title: 'Satin Glass catalog, v1',
  description: 'Components drawn with Satin Glass controls beside the A2UI basic catalog, on protocol v1.0: Table, Facts, Stat, Plan, Sources, CitedText and Log. A component names this catalog with "@catalogId"; a function call in it runs in the surface\'s default catalog.',
  declaredProtocolVersion: '1.0',
  commonTypesUri: COMMON,
  defModels: [FormatSchema, NumberFormatSchema],
};
