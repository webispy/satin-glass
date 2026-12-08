/* ToolCall (#19): one call an agent made to a tool, as a row in its turn: a status mark, the tool's name (and ×n for
   repeated calls of one tool), its main argument, and a clock while it runs or the time it took. With details (the
   arguments, the result, anything else the app gives) the row is a disclosure, closed by default, even while it runs;
   finishing never closes what the reader opened. It folds with Thinking's motion (useFold).
   The row's name is what it shows (name, ×n, summary); the state, the number of calls, the time taken and an error
   are its description, so the name stays the same as the call runs and ends. The running clock is outside the button
   (a timer, not announced), as Thinking's; the time taken is inside it, hidden from screen readers. The status is the app's: a group's status, count and times are given, not worked
   out from the calls inside it (a status derived from them could hide a failure, and a span from the first start to
   the last end counts the gaps). */
import { Children, forwardRef, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { cx, mergeRefs, useControllable, useStableId } from './utils';
import { ChevronDownIcon } from './icons';
import { INERT } from './inert';
import { messagesFor, useLocaleOf } from './messages';
import { StatusDot } from './controls';
import { ElapsedClock, formatSpan, spanOf, usable, useFold, wordsLocale } from './elapsed';

/* the characters as a reader sees them (an accent and its letter are one), where the browser can tell */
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
  /** the main argument, on the row after the name in one line (an ellipsis when it does not fit); none when left out */
  summary?: string;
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
  /** words of its own over the locale's built-in ones: each state, the two headings, and the number of calls (each
      key left out keeps the built-in word) */
  labels?: { status?: Partial<Record<ToolCallStatus, string>>; input?: string; output?: string; calls?: (n: number) => string };
  /** the locale of the built-in words and of the times (default: the theme's, else 'en-US') */
  locale?: string;
};

/** A call an agent made to a tool: a row with its state, name, main argument and time, folding out its arguments,
    result and other details. Repeated calls of one tool are a ToolCall with `count`, the calls inside it. */
export const ToolCall = /* @__PURE__ */ forwardRef<HTMLDivElement, ToolCallProps>(function ToolCall(
  { name, title, icon, status, count, summary, error, startedAt, endedAt, clockOffset, input, output, children, open: openProp, defaultOpen = false, onOpenChange, labels = {}, locale, className, ...rest }, ref,
) {
  const loc = useLocaleOf(locale), builtIn = wordsLocale(loc);
  const words = messagesFor(loc).agent;
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const id = useStableId('sg-toolcall');
  const root = useRef<HTMLDivElement | null>(null), trigger = useRef<HTMLButtonElement>(null);
  const shut = useFold(root, trigger, open, 'sg-toolcall');
  const hasDetails = Children.toArray(children).length > 0 || input !== undefined || output !== undefined;
  const many = usable(count) && Math.floor(count) > 1 ? Math.floor(count) : 0;
  const span = status === 'running' || status === 'skipped' ? null : spanOf(startedAt, endedAt);
  /* an error belongs to a failure: a call retried (running again) with the old error still set does not show it */
  const failure = status === 'failed' && error ? error : undefined;
  const titled = typeof title === 'string' && title.trim() !== '';
  const hasIcon = icon !== undefined && icon !== null && icon !== false;
  /* after a title, the name keeps its first four characters and an ellipsis (or all of a short name), whatever the
     count and the gaps around it take (#377): a hidden copy of them, in the same grid cell as the name, is the name's
     least width. The name itself stays one piece of text, so it is read and found as one word */
  const chars = titled ? graphemes(name) : [];
  const nameText = titled ? <>
    <span className="sg-toolcall__name-text">{name}</span>
    <span className="sg-toolcall__name-least" aria-hidden="true">{chars.length > 4 ? `${chars.slice(0, 4).join('')}…` : name}</span>
  </> : name;

  /* the description: the state, the number of calls, the time taken (in words), each in the language of the words
     it is written in; the error has its own line and is read after it */
  const said = (
    <>
      <span lang={labels.status?.[status] !== undefined ? undefined : builtIn}>{labels.status?.[status] ?? words.status[status]}</span>
      {many > 0 && <>, <span lang={labels.calls ? undefined : builtIn}>{(labels.calls ?? words.calls)(many)}</span></>}
      {span !== null && <>, <span lang={builtIn}>{formatSpan(span, builtIn, 'long')}</span></>}
    </>
  );
  /* the words are spaced in the markup, so a name worked out without the stylesheet keeps them apart (the spaces
     between the flex items take no room). The time taken is inside the row, hidden from screen readers (the
     description says it in words), so the button's name stays what it was while the call ran */
  const head = (
    <>
      <span className="sg-toolcall__title">
        <StatusDot status={status} />{' '}
        {hasIcon && <span className="sg-toolcall__icon" aria-hidden="true">{icon}</span>}
        {titled && <><span className="sg-toolcall__label">{title}</span>{' '}</>}
        <bdi className="sg-toolcall__name">{nameText}</bdi>
        {many > 0 && <>{' '}<span className="sg-toolcall__count">×{many}</span></>}
        {summary && <>{' '}<span className="sg-toolcall__summary">{summary}</span></>}
      </span>
      {span !== null && <span className="sg-toolcall__time" aria-hidden="true" lang={builtIn}>{formatSpan(span, builtIn)}</span>}
      {hasDetails && <ChevronDownIcon className="sg-toolcall__chevron" />}
    </>
  );
  const section = (s: ToolCallSection | undefined, label: string, own: boolean) => s && (
    <div className="sg-toolcall__section">
      <div className="sg-toolcall__heading">
        <span lang={own ? undefined : builtIn}>{label}</span>
        {usable(s.durationMs) && s.durationMs >= 0 && <>
          <span className="sg-toolcall__took" aria-hidden="true" lang={builtIn}>{formatSpan(s.durationMs, builtIn)}</span>
          <span className="sg-visually-hidden" lang={builtIn}>, {formatSpan(s.durationMs, builtIn, 'long')}</span>
        </>}
      </div>
      {s.content}
    </div>
  );

  return (
    <div ref={mergeRefs(root, ref)} className={cx('sg-toolcall', className)} data-status={status} data-titled={titled || undefined} data-icon={hasIcon || undefined} data-open={(hasDetails && open) || undefined} {...rest}>
      <div className="sg-toolcall__head">
        {hasDetails ? (
          <button ref={trigger} type="button" className="sg-toolcall__line sg-toolcall__trigger" aria-expanded={open} aria-controls={`${id}-p`}
            aria-describedby={failure ? `${id}-s ${id}-e` : `${id}-s`} onClick={() => setOpen(!open)}>{head}</button>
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
            {section(input, labels.input ?? words.input, labels.input !== undefined)}
            {section(output, labels.output ?? words.output, labels.output !== undefined)}
          </div>
        </div>
      )}
    </div>
  );
});
