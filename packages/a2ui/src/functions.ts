/* The basic catalogs' functions, per protocol version, from web_core's own implementations. Five changes:
   - the formatting functions read the session's current locale each time they run, so a language change keeps the
     session (its edits, focus and open controls) instead of making new catalogs;
   - `openUrl` goes through the app's URL policy, and needs a user gesture in v0.9.1 too (its declaration there omits
     the flag that makes web_core refuse it in a passive binding);
   - `regex` runs only a pattern whose work is bounded (patterns.ts), on bounded text; another is a failed check;
   - `formatDate` keeps quoted text in its pattern as written (TR35), which web_core formats as fields, and reads a
     date-only value ("2025-12-28") in every engine (web_core appends Z, which WebKit refuses for a date alone). */
import { A2uiExpressionError, createFunctionImplementation, type FunctionImplementation } from '@a2ui/web_core';
import * as v1 from '@a2ui/web_core/catalogs/basic/v1';
import * as v09 from '@a2ui/web_core/v0_9/basic_catalog';
import { openUrl, type AllowUrl } from './urls';
import { matches, MAX_PATTERN, MAX_TEXT, safePattern } from './patterns';
import { asText } from './words';

export type Version = '1.0' | '0.9';
const PATTERNS = 256;
type Env = { locale: () => string; allowUrl: () => AllowUrl; refused?: (pattern: string) => void };

const MADE: Record<Version, (locale: string) => FunctionImplementation[]> = {
  '1.0': (locale) => v1.createBasicCatalogFunctions({ locale }),
  '0.9': (locale) => v09.createV09SpecFunctions({ locale }),
};

export function catalogFunctions(version: Version, env: Env): FunctionImplementation[] {
  const byLocale = new Map<string, Map<string, FunctionImplementation>>();
  const at = (locale: string) => {
    let m = byLocale.get(locale);
    if (!m) { m = new Map(MADE[version](locale).map((f) => [f.name, f])); byLocale.set(locale, m); }
    return m;
  };
  const base = MADE[version]('en');
  const api = (version === '1.0' ? v1.OpenUrlApi : v09.OpenUrlApi) as typeof v1.OpenUrlApi;
  const open = createFunctionImplementation({ ...api, requiresUserActivation: true }, (args: { url?: unknown }) => {
    if (!openUrl(args.url, env.allowUrl())) throw new A2uiExpressionError(`The app's URL policy refused ${asText(args.url) ?? 'a value that is not text'}`, 'openUrl');
  });
  const regexApi = (version === '1.0' ? v1.RegexApi : v09.RegexApi) as typeof v1.RegexApi;
  /* each pattern is judged once, and a refused one reported once, however often its check runs (every keystroke,
     every change of the data it reads). The PATTERNS used last are kept, as an agent may send many: one more lets go of
     the one unused longest, which is judged, and reported, again if it comes back. A pattern too long to run is kept by
     its length and its start, not whole */
  const judged = new Map<string, RegExp | null>();
  const judge = (source: string) => {
    const key = source.length > MAX_PATTERN ? `${source.length}:${source.slice(0, MAX_PATTERN)}` : source;
    let re = judged.get(key);
    if (re === undefined) {
      re = safePattern(source);
      if (judged.size >= PATTERNS) judged.delete(judged.keys().next().value!);
      judged.set(key, re);
      if (!re) env.refused?.(source);   /* once it is kept: the app's report may run the check again, or throw */
    } else { judged.delete(key); judged.set(key, re); }   /* last: the one used last */
    return re;
  };
  const regex = createFunctionImplementation(regexApi, (args: { value?: unknown; pattern?: unknown }) => {
    const re = judge(asText(args.pattern) ?? '');
    const text = asText(args.value) ?? '';
    const ok = !!re && matches(re, text);
    if (version === '0.9') return ok as never;
    return (ok ? { valid: true } : { valid: false, message: !re ? 'The pattern is not one this renderer runs.' : text.length > MAX_TEXT ? 'Value exceeds the maximum length for pattern matching.' : 'Value does not match required pattern.' }) as never;
  });
  return base.map((f) => (f.name === 'openUrl' ? open : f.name === 'regex' ? regex : {
    ...f,
    execute: (args: Record<string, unknown>, context: Parameters<FunctionImplementation['execute']>[1], signal?: AbortSignal) => {
      const run = (a: Record<string, unknown>) => at(env.locale()).get(f.name)!.execute(f.name === 'formatDate' ? { ...a, value: dateValue(a.value) } : a, context, signal);
      /* formatDate: web_core reads every letter of the pattern as a field, quoted text too ("'at'" wrote "'PMt'") */
      /* and with no date to write (empty or unreadable, web_core writes ''), the quoted text is not written alone */
      /* a run that reads "ISO" is letters of the longer pattern: web_core writes a whole ISO timestamp only for the
         pattern "ISO" itself */
      if (f.name === 'formatDate' && typeof args.format === 'string' && args.format.includes("'")) {
        const part = (p: string) => (p === 'ISO' ? [...p].map((c) => String(run({ ...args, format: c }))).join('') : String(run({ ...args, format: p })));
        return (run({ ...args, format: 'yyyy' }) === '' ? '' : keepQuoted(args.format, part)) as never;
      }
      return run(args);
    },
  }));
}

/** A TR35 date pattern with its quoted text kept as written: a run in single quotes is literal, `''` is one quote, and
    every other run is given to `format`. */
/** a date-only value ("2025-12-28") with a midnight time: web_core reads it as `${value}Z`, which WebKit refuses */
export function dateValue<T>(v: T): T | string {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v;
}
export function keepQuoted(pattern: string, format: (part: string) => string): string {
  let out = '', run = '';
  const flush = () => { if (run) { out += format(run); run = ''; } };
  for (let i = 0; i < pattern.length;) {
    if (pattern[i] !== "'") { run += pattern[i++]; continue; }
    flush();
    if (pattern[i + 1] === "'") { out += "'"; i += 2; continue; }
    for (i++; i < pattern.length; i++) {
      if (pattern[i] !== "'") { out += pattern[i]; continue; }
      if (pattern[i + 1] === "'") { out += "'"; i++; continue; }
      i++; break;
    }
  }
  flush();
  return out;
}
