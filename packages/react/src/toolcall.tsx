/* ToolCall (#19): one call an agent made to a tool, as a row in its turn: a status mark, the tool's name (and ×n for
   repeated calls of one tool), its main argument, and a clock while it runs or the time it took. With details (the
   arguments, the result, anything else the app gives) the row is a disclosure, closed by default, even while it runs;
   finishing never closes what the reader opened. It folds with Thinking's motion (useFold).
   The row's name is what it shows (name, ×n, summary); the state, the number of calls, the time taken and an error
   are its description, so the name stays the same as the call runs and ends. The running clock is outside the button
   (a timer, not announced), as Thinking's; the time taken is inside it, hidden from screen readers. The status is the app's: a group's status, count and times are given, not worked
   out from the calls inside it (a status derived from them could hide a failure, and a span from the first start to
   the last end counts the gaps); summarizeToolCallStatuses() works a status and a failure count out for an app that
   wants a shared rule. The row is one line where its parts fit; by default the summary goes to a second line when there is no
   room for it beside the rest (#858), `wrap={false}` keeps one line and `wrap` lets all the text run onto more (#415),
   the mark, icon, time and chevron staying on the first. `trailing` (#414) and the failure count
   (#417) describe the row: they are hidden from the button's name and read in its description, as ChoiceList's
   trailing slot is, so the name stays the same as the call runs. */
import { Children, Fragment, forwardRef, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useMergedRefs, useControllable, useStableId } from './utils';
import { ChevronDownIcon } from './icons';
import { INERT } from './inert';
import { isSupplied, useLocaleOf, useMessages } from './messages';
import { StatusDot } from './statusdot';
import { ElapsedClock, formatSpan, spanOf, usable, useFold, wordsLocale, timeLangOf } from './elapsed';
export { summarizeToolCallStatuses } from './tool-call-status';

/* the characters as a reader sees them (an accent and its letter are one), where the runtime can tell; by code points
   where it cannot. A server and a browser can then cut a name differently (one without Intl.Segmenter, or with
   older Unicode tables): hydration then takes either cut of the copy below without a warning (#429) */
const graphemes = (s: string) => typeof Intl !== 'undefined' && 'Segmenter' in Intl
  ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(s), (x) => x.segment) : Array.from(s);

/** a tool call's state: running, done, failed, skipped (it never ran: skipped, or cancelled before it started), stopped
    (it ran but stopped before it finished: stopped by a person or the agent, or by the run around it ending), or
    unknown (the record does not say how it ended) */
export type ToolCallStatus = 'running' | 'done' | 'failed' | 'skipped' | 'stopped' | 'unknown';

/** one part of a call's details: what it holds, and how long that part took */
export type ToolCallSection = {
  /** the part itself: a CodeBlock (`<CodeBlock label="JSON" code={text} />`), a KeyValueList or text */
  content: ReactNode;
  /** how long this part took, in milliseconds; shown after its heading (none when left out) */
  durationMs?: number;
};

export type ToolCallProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'> & {
  /** the tool's own name, in the monospace font; after `title` when a title that is not blank is given */
  name: string;
  /** what the call does, in the reader's words ("List folder"), first on the row; the tool's `name` follows it in the
      secondary colour. When it is left out or blank, the row starts with the name. (It replaces HTML's `title`
      attribute: put a tooltip for the row on a wrapper) */
  title?: string;
  /** a small icon for the tool, after the status mark (16 px, in the secondary colour for an icon drawn in
      `currentColor`). Decoration only, hidden from screen readers: it must not hold anything that takes focus */
  icon?: ReactNode;
  /** the call's state (required: a call loaded from history is never shown running by default). 'stopped' and
      'unknown' are the app's to give: the row does not infer them from its times */
  status: ToolCallStatus;
  /** 2 or more: a group of repeated calls of this tool ("read_file ×2"), with the calls nested as children; its
      `status` and times are the group's, given by the app. Left out (or under 2), one call */
  count?: number;
  /** the main argument, after the name, or on a line of its own where the first has no room for it (see `wrap`); none
      when left out */
  summary?: string;
  /** what the row does when its text does not fit. `'auto'` (default): the summary goes to a second line when less than
      72 px, or its own width if that is less, is left for it on the first; text that still does not fit ends in an ellipsis.
      `false`: always one line, the summary giving way first. `true`: all the text runs onto as many lines as it
      needs; set it where the full title or summary must be readable, as in a narrow panel. The mark, the icon, the
      time and the chevron stay on the first line. A group's calls do not inherit it */
  wrap?: boolean | 'auto';
  /** short words after the title, the name and the counts (×n and the failure count), before the summary (after it when `wrap` is true): a `<Tag>`
      such as "Set by code", or text. It describes the call: on a row with details it is read in the button's
      description, after the state and the time (before an error), not in its name; on a row without details it is read where it stands. It keeps its width, up to 160 px (half the line's
      when `wrap` is false), and ends in an ellipsis past that; when `wrap` is true it runs with the text. Text only: it must not hold anything that
      takes focus. None when left out (or empty, or a boolean) */
  trailing?: ReactNode;
  /** for a group (`count` 2 or more): how many of its calls failed, shown after ×n ("1 failed", in the danger colour)
      and read after the number of calls, also while the group runs. A whole number from 1 to `count`; any other
      value, or a single call, shows nothing, nor does a value equal to `count` on a group whose `status` is
      'failed' (the status says it). summarizeToolCallStatuses() works it out from the calls' statuses */
  failedCount?: number;
  /** why it failed, on a line under the row (shown while `status` is 'failed') */
  error?: string;
  /** when it started, in Unix epoch milliseconds; while running, the row's clock counts from it (no clock when left
      out) */
  startedAt?: number;
  /** when it ended, in Unix epoch milliseconds; with `startedAt`, the time it took is shown while the call is done,
      failed, stopped or unknown (no time when either is left out or not a finite number, or when `endedAt` is before
      `startedAt`) */
  endedAt?: number;
  /** the server's clock minus this device's, in milliseconds (default 0), for a `startedAt` from the server: the
      running clock reads the same after a reload on a device whose clock is off */
  clockOffset?: number;
  /** the arguments, under the heading "Arguments", with how long they took when given */
  input?: ToolCallSection;
  /** the result, under the heading "Result", with how long it took when given */
  output?: ToolCallSection;
  /** other details, before the arguments: a compact KeyValueList (the call that asked for it, where it ran), or the
      calls of a group. Without these, `input` and `output`, the row does not open */
  children?: ReactNode;
  /** whether the details are shown (controlled; see `defaultOpen`) */
  open?: boolean;
  /** whether the details are shown at first, when `open` is not set (default false, even while running) */
  defaultOpen?: boolean;
  /** called with the new value when the row is pressed */
  onOpenChange?: (open: boolean) => void;
  /** words of its own over the locale's built-in ones: each state, the two headings, the number of calls and of
      failed calls (each
      key left out keeps the built-in word) */
  labels?: { status?: Partial<Record<ToolCallStatus, string>>; input?: string; output?: string; calls?: (n: number) => string; failed?: (n: number) => string };
  /** the locale of the built-in words and of the times (default: the theme's, else 'en-US') */
  locale?: string;
};

/** A call an agent made to a tool: a row with its state, name, main argument and time, folding out its arguments,
    result and other details. Repeated calls of one tool are a ToolCall with `count`, the calls inside it. */
export const ToolCall = /* @__PURE__ */ forwardRef<HTMLDivElement, ToolCallProps>(function ToolCall(
  { name, title, icon, status, count, summary, wrap = 'auto', trailing, failedCount, error, startedAt, endedAt, clockOffset, input, output, children, open: openProp, defaultOpen = false, onOpenChange, labels = {}, locale, className, ...rest }, ref,
) {
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).agent;
  /* built-in words are marked with the language they are written in; an app's (labels, or the theme's messages) are
     in the page's. A time is written in the language of the word it stands beside (the state, a section's heading),
     and marked with it */
  const builtIn = wordsLocale(loc);
  const lang = (own: unknown, key: string, section: object = words) => (own !== undefined || isSupplied(section, key) ? undefined : builtIn);
  const timeIn = (wordLang: string | undefined) => wordLang ?? loc;
  /* a time beside the app's word is in the locale: marked with it when the component's own locale may differ from
     the page's, and Intl writes in it (not in a fallback) */
  const timeLang = (wordLang: string | undefined) => wordLang ?? timeLangOf(loc, locale !== undefined);
  const statusLang = lang(labels.status?.[status], status, words.status);
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const id = useStableId('sg-toolcall');
  const root = useRef<HTMLDivElement | null>(null), trigger = useRef<HTMLButtonElement>(null);
  const shut = useFold(root, trigger, open, 'sg-toolcall');
  const hasDetails = Children.toArray(children).length > 0 || input !== undefined || output !== undefined;
  const many = usable(count) && Math.floor(count) > 1 ? Math.floor(count) : 0;
  const failedN = many > 0 && Number.isInteger(failedCount) && failedCount! >= 1 && failedCount! <= many
    && !(status === 'failed' && failedCount === many) ? failedCount! : 0;
  const failedWords = failedN > 0 ? (labels.failed ?? words.failed)(failedN) : '';
  const hasTrailing = trailing !== undefined && trailing !== null && typeof trailing !== 'boolean' && trailing !== '';
  const span = status === 'running' || status === 'skipped' ? null : spanOf(startedAt, endedAt);
  /* an error belongs to a failure: a call retried (running again) with the old error still set does not show it */
  const failure = status === 'failed' && error ? error : undefined;
  const titled = typeof title === 'string' && title.trim() !== '';
  const hasIcon = icon !== undefined && icon !== null && icon !== false;
  /* after a title, the name keeps its first four characters and an ellipsis (or all of a short name), whatever the
     count and the gaps around it take (#377): a hidden copy of them, in the same grid cell as the name, is the name's
     least width. The name itself stays one piece of text, so it is read and found as one word */
  /* not when all the text wraps: the name is not cut there, and the copy has no use */
  const flow = wrap === true;
  const chars = titled && !flow ? graphemes(name) : [];
  const nameText = titled && !flow ? <>
    <span className="sg-toolcall__name-text">{name}</span>
    {/* hidden and sizing only, so either cut serves: React 18 puts the browser's in place while hydrating, React 19
        keeps the server's until the copy's text changes, and neither warns */}
    <span className="sg-toolcall__name-least" aria-hidden="true" suppressHydrationWarning>{chars.length > 4 ? `${chars.slice(0, 4).join('')}…` : name}</span>
  </> : name;

  /* the description: the state, the number of calls, how many failed, the time taken (in words), each in the language of the words
     it is written in; the error has its own line and is read after it */
  const said = (
    <>
      <span lang={statusLang}>{labels.status?.[status] ?? words.status[status]}</span>
      {many > 0 && <>, <span lang={lang(labels.calls, 'calls')}>{(labels.calls ?? words.calls)(many)}</span></>}
      {failedN > 0 && <>, <span lang={lang(labels.failed, 'failed')}>{failedWords}</span></>}
      {span !== null && <>, <span lang={timeLang(statusLang)}>{formatSpan(span, timeIn(statusLang), 'long')}</span></>}
    </>
  );
  /* in a button, hidden from its name and read in its description (as ChoiceList's trailing); in a row of text, read
     where it stands. Keyed: turning wrap on moves it, and keeps what the app put in it */
  const trailingNode = hasTrailing && <Fragment key="trailing">{' '}<span id={`${id}-t`} className="sg-toolcall__trailing" aria-hidden={hasDetails || undefined}>{trailing}</span></Fragment>;
  /* the words are spaced in the markup, so a name worked out without the stylesheet keeps them apart (the spaces
     between the flex items take no room). The time taken is inside the row, hidden from screen readers (the
     description says it in words), so the button's name stays what it was while the call ran */
  const summaryNode = summary && <>{' '}<span className="sg-toolcall__summary">{summary}</span></>;
  const head = (
    <>
      <span className="sg-toolcall__title">
        <StatusDot status={status} />{' '}
        {hasIcon && <span className="sg-toolcall__icon" aria-hidden="true">{icon}</span>}
        {/* the lines: the text, then the summary, on a line of its own where the first has no room. When all the text
            wraps, the summary is in it: one flow */}
        <span className="sg-toolcall__lines"><span className="sg-toolcall__text">
        {titled && <><span className="sg-toolcall__label">{title}</span>{' '}</>}
        <bdi className="sg-toolcall__name">{nameText}</bdi>
        {many > 0 && <>{' '}<span className="sg-toolcall__count">×{many}</span></>}
        {/* said in the description (hidden here): the count changes as the group runs, the name does not */}
        {failedN > 0 && <>{' '}<span className="sg-toolcall__failed" aria-hidden="true" lang={lang(labels.failed, 'failed')}>{failedWords}</span></>}
        {/* wrapped, after the summary: between the name and its argument it would split them */}
        {!flow && trailingNode}
        {flow && summaryNode}
        {flow && trailingNode}
        </span>{!flow && summaryNode}</span>
      </span>
      {span !== null && <span className="sg-toolcall__time" aria-hidden="true" lang={timeLang(statusLang)}>{formatSpan(span, timeIn(statusLang))}</span>}
      {hasDetails && <ChevronDownIcon className="sg-toolcall__chevron" />}
    </>
  );
  const section = (s: ToolCallSection | undefined, label: string, own: unknown, key: 'input' | 'output') => s && (() => {
    const headLang = lang(own, key);
    return <div className="sg-toolcall__section">
      <div className="sg-toolcall__heading">
        <span lang={headLang}>{label}</span>
        {usable(s.durationMs) && s.durationMs >= 0 && <>
          <span className="sg-toolcall__took" aria-hidden="true" lang={timeLang(headLang)}>{formatSpan(s.durationMs, timeIn(headLang))}</span>
          <span className="sg-visually-hidden" lang={timeLang(headLang)}>, {formatSpan(s.durationMs, timeIn(headLang), 'long')}</span>
        </>}
      </div>
      {s.content}
    </div>;
  })();

  const forwarded = useMergedRefs(root, ref);
  return (
    <div ref={forwarded} className={cx('sg-toolcall', className)} data-status={status} data-wrap={flow || undefined} data-nowrap={wrap === false || undefined} data-titled={titled || undefined} data-icon={hasIcon || undefined} data-open={(hasDetails && open) || undefined} {...rest}>
      <div className="sg-toolcall__head">
        {hasDetails ? (
          <button ref={trigger} type="button" className="sg-toolcall__line sg-toolcall__trigger" aria-expanded={open} aria-controls={`${id}-p`}
            aria-describedby={[`${id}-s`, hasTrailing && `${id}-t`, failure && `${id}-e`].filter(Boolean).join(' ')} onClick={() => setOpen(!open)}>{head}</button>
        ) : (
          <div className="sg-toolcall__line">{head}<span className="sg-visually-hidden">, {said}</span></div>
        )}
        {/* the running clock: a timer outside the button, as Thinking's; none without a start to count from */}
        {status === 'running' && usable(startedAt) && <ElapsedClock className="sg-toolcall__time" startedAt={startedAt} offset={clockOffset} locale={loc} />}
      </div>
      {hasDetails && <span id={`${id}-s`} hidden>{said}</span>}
      {failure && <p id={`${id}-e`} className="sg-toolcall__error">{failure}</p>}
      {hasDetails && (
        <div id={`${id}-p`} className="sg-toolcall__panel" inert={(!open && shut) ? INERT : undefined}>
          <div className="sg-toolcall__content">
            {children}
            {section(input, labels.input ?? words.input, labels.input, 'input')}
            {section(output, labels.output ?? words.output, labels.output, 'output')}
          </div>
        </div>
      )}
    </div>
  );
});
