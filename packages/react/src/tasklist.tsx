/* TaskList (#21): an agent's plan, step by step, with each step's live state. A plan has several steps running at
   once, failures, skips, waits for the user, and a selection (the step whose details the app shows) apart from the
   state: Timeline keeps one current step and its travelling dot, so this is its own list.
   An <ol>; each step is a row of its status mark, its title, then a clock while it runs or waits, or the time it took.
   The title wraps (#380), with the status mark, the time and the check staying on its first line; `wrap={false}` keeps it to one
   line, ending in an ellipsis. A plan that nothing tracks is a plain <ol>, not a TaskList (#379).
   A neutral line joins the marks (no accent for a way travelled: several steps can run at once). With `onClick` the
   row is a native button (Tab moves between them, Enter or Space selects; focus alone selects nothing), and with
   `selected` it keeps ListItem's end check room, the check showing on the selected step (aria-current="true").
   The row's name is its title; the state and the time taken are its description, then the step's own description, so
   the name stays the same as the step runs and ends (as ToolCall's). The running clock is outside the button (a timer,
   not announced), as Thinking's. What the step did (its tool calls) goes in `children`, always shown, under the row:
   each ToolCall opens and folds on its own. Steps added open and removed fold away as Timeline's (useRows). The status is the app's.
   Versions of a list (#412, #413): a step says how it changed since the version before (`change`, a quiet Tag after
   its title; a removed step stays, struck through, with no clock or pulse) and its status in that version
   (`previousStatus`, "Previous: Running", shown only when it differs). The change mark is drawn here, not with Tag,
   so the data stylesheet alone draws it. Both describe the step, as its state does, so the
   name stays its title. Stepping between versions is the app's: a VariantPager above a TaskList keyed by the version,
   so a switch shows the other version at once rather than folding and opening its rows. */
import { forwardRef, useContext, useMemo, useRef, type LiHTMLAttributes, type OlHTMLAttributes, type ReactNode } from 'react';
import { createContext } from './context';
import { cx, mergeRefs, useStableId } from './utils';
import { CheckIcon } from './icons';
import { isSupplied, useLocaleOf, useMessages } from './messages';
import { StatusDot } from './controls';
import { ElapsedClock, formatSpan, spanOf, usable, wordsLocale } from './elapsed';
import { useRows, type RowPhase } from './rows';

/** a step's state: not started yet, running, waiting for the user, done, failed, skipped (it never ran: skipped, or
    cancelled before it started), stopped (it ran but stopped before it finished: stopped by a person or the agent,
    or by the run around it ending), or unknown (the record does not say how it ended) */
export type TaskStatus = 'pending' | 'running' | 'waiting' | 'done' | 'failed' | 'skipped' | 'stopped' | 'unknown';

/** how a step changed since the list's version before: added, removed (it stays in this version, struck through) or
    edited (its title or description) */
export type TaskChange = 'added' | 'removed' | 'edited';

type Words = { labels?: TaskListProps['labels']; locale?: string; wrap?: boolean };
const WordsCtx = /* @__PURE__ */ createContext<Words>({});

export type TaskListProps = Omit<OlHTMLAttributes<HTMLOListElement>, 'children'> & {
  /** the steps: TaskItems, each with its own `key` (a step added opens, one removed folds away) */
  children: ReactNode;
  /** words of its own over the locale's built-in ones (each key left out keeps the built-in word): each state (heard
      by a screen reader after a step's title and its change, and used for its status in the version before); each
      change ("Added"); and the phrase for a step's status in the version before, given that state's word (built in:
      "Previous: Running") */
  labels?: { status?: Partial<Record<TaskStatus, string>>; change?: Partial<Record<TaskChange, string>>; was?: (status: string) => string };
  /** the locale of the built-in words and of the times (default: the theme's, else 'en-US') */
  locale?: string;
  /** whether the steps' titles wrap (default true); false keeps each to one line, ending in an ellipsis, for a compact
      list whose full titles are shown elsewhere. A step's own `wrap` comes first; a TaskList inside a step does not
      inherit this list's */
  wrap?: boolean;
  /** the list's accessible name (or `aria-labelledby`, the id of a heading that names it) */
  'aria-label'?: string;
  'aria-labelledby'?: string;
};

/** An agent's plan: its steps in order, each with a live state, the time it took, and what it did under it. For the
    versions of a plan, set `change` and `previousStatus` on its steps, and put a VariantPager above a TaskList with
    the version as its `key`. */
export const TaskList = /* @__PURE__ */ forwardRef<HTMLOListElement, TaskListProps>(function TaskList({ children, labels, locale, wrap = true, role = 'list', className, ...rest }, ref) {
  const list = useRef<HTMLOListElement>(null);
  const refs = useMemo(() => mergeRefs(ref, list), [ref]);
  const shown = useRows(children, list, 'sg-tasklist__item', '.sg-statusdot');
  return (
    <WordsCtx.Provider value={{ labels, locale, wrap }}>
      {/* role="list": Safari stops exposing a list whose markers are taken away */}
      <ol ref={refs} role={role} className={cx('sg-tasklist', className)} {...rest}>{shown}</ol>
    </WordsCtx.Provider>
  );
});

export type TaskItemProps = Omit<LiHTMLAttributes<HTMLLIElement>, 'children' | 'title' | 'onClick'> & {
  /** what the step does, as the row's name */
  title: string;
  /** whether this step's title wraps; left out, it follows its TaskList's `wrap` (default true) */
  wrap?: boolean;
  /** the step's state (default 'pending', a step known not to have started; 'unknown' for a record that does not
      say how it ended). 'stopped' and 'unknown' are the app's to give: the row does not infer them from its times */
  status?: TaskStatus;
  /** more about the step, in a line under the row (read after its state and time); none when left out */
  description?: string;
  /** when it started, in Unix epoch milliseconds; while running or waiting, the row's clock counts from it (no clock
      when left out: leave it out on a step running in an earlier version, whose clock would count to now) */
  startedAt?: number;
  /** when it ended, in Unix epoch milliseconds; with `startedAt`, the time it took is shown while the step is done,
      failed, stopped or unknown (no time when either is left out or not a finite number, or when `endedAt` is before
      `startedAt`) */
  endedAt?: number;
  /** the server's clock minus this device's, in milliseconds (default 0), for a `startedAt` from the server: the
      clock reads the same after a reload on a device whose clock is off */
  clockOffset?: number;
  /** how the step changed since the list's version before: a quiet mark after its title ("Added", "Removed",
      "Edited"), read first in its description. A removed step stays in this version, its title struck through and
      secondary, its status mark dimmed and still, with no clock (its time taken stays); with `onClick` it can still
      be selected. None when left out */
  change?: TaskChange;
  /** the step's status in the list's version before: shown after its title ("Previous: Running") and read after its
      state, when it differs from `status`; nothing when it is the same, left out or not a status */
  previousStatus?: TaskStatus;
  /** whether this is the step the app shows (true on it, false on the others): every step that can be selected keeps
      room for the check, which shows on the selected one (aria-current="true"); left out, no room is kept */
  selected?: boolean;
  /** makes the row a button, called when it is pressed (Enter, Space or a click); without it the row is text */
  onClick?: () => void;
  /** what the step did, always shown under the row: its ToolCalls (each opening and folding on its own), a note, a
      request */
  children?: ReactNode;
};

/** One step of a TaskList. */
export const TaskItem = /* @__PURE__ */ forwardRef<HTMLLIElement, TaskItemProps>(function TaskItem(props, ref) {
  /* itemKey and phase are the list's (useRows), not options */
  const { title, wrap: ownWrap, status = 'pending', change, previousStatus, description, startedAt, endedAt, clockOffset, selected, onClick, children, itemKey, phase, className, ...rest } = props as TaskItemProps & RowPhase;
  const { labels, locale, wrap: listWrap } = useContext(WordsCtx);
  const wrap = ownWrap ?? listWrap ?? true;
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).agent;
  /* built-in words are marked with the language they are written in; an app's (labels, or the theme's messages) are
     in the page's. The time taken is written in the language of the state's word beside it, and marked with it */
  const builtIn = wordsLocale(loc);
  const lang = (own: unknown, key: string, section: object) => (own !== undefined || isSupplied(section, key) ? undefined : builtIn);
  const id = useStableId('sg-tasklist');
  const removed = change === 'removed';
  const live = status === 'running' || status === 'waiting', clock = live && !removed && usable(startedAt);
  const span = status === 'done' || status === 'failed' || status === 'stopped' || status === 'unknown' ? spanOf(startedAt, endedAt) : null;
  const own = labels?.status?.[status];
  const statusLang = lang(own, status, words.status), timeLoc = statusLang ?? loc;
  /* beside the app's word, the time is in the locale: marked with it when the list's own locale may differ from the
     page's, and Intl writes in it (not in a fallback) */
  const timeLang = statusLang ?? (locale !== undefined && Intl.NumberFormat.supportedLocalesOf(loc).length ? loc : undefined);
  const changed = change === 'added' || change === 'removed' || change === 'edited' ? change : undefined;
  const ownChange = changed && labels?.change?.[changed];
  const changeWord = changed ? ownChange ?? words.change[changed] : '';
  const was = typeof previousStatus === 'string' && previousStatus !== status && Object.prototype.hasOwnProperty.call(words.status, previousStatus) ? previousStatus : undefined;
  /* the status before: the app's whole phrase when it gives one; otherwise the built-in words before the state's
     word, each part marked with the language it is written in (the app's own word for the state keeps its casing) */
  const wasWord = was ? labels?.status?.[was] ?? words.status[was] : '';
  const wasNode = !was ? null : labels?.was ? <span>{labels.was(wasWord)}</span>
    : <><span lang={lang(undefined, 'previous', words)}>{words.previous}</span>{' '}<span lang={lang(labels?.status?.[was], was, words.status)}>{wasWord}</span></>;
  /* the description: the change, the state, its status in the version before, and the time taken (in words), each
     in the language of the words it is written in */
  const said = (
    <>
      {changed && <><span lang={changed && lang(ownChange, changed, words.change)}>{changeWord}</span>, </>}
      <span lang={statusLang}>{own ?? words.status[status]}</span>
      {was && <>, {wasNode}</>}
      {span !== null && <>, <span lang={timeLang}>{formatSpan(span, timeLoc, 'long')}</span></>}
    </>
  );
  const current = selected ? 'true' as const : undefined;
  /* spaced in the markup, as ToolCall's; the time taken is hidden from screen readers (the description says it in
     words), so the name stays what it was while the step ran */
  const head = (
    <>
      <span className="sg-tasklist__title">
        <StatusDot status={status === 'pending' ? 'idle' : status} />{' '}
        {/* the title and how it changed: one flow of text while the title wraps, the marks after its last word;
            flex items of the line on one line (display: contents) */}
        <span className="sg-tasklist__text">
          <span className="sg-tasklist__name">{title}</span>
          {/* said in the description (the change first, the status before after the state), hidden here so the name
              stays the title */}
          {(changed || was) && <>{' '}<span className="sg-tasklist__meta" aria-hidden="true">
            {changed && <span className="sg-tasklist__change" lang={changed && lang(ownChange, changed, words.change)}>{changeWord}</span>}
            {changed && was && ' '}
            {was && <span className="sg-tasklist__was">{wasNode}</span>}
          </span></>}
        </span>
      </span>
      {span !== null && <span className="sg-tasklist__time" aria-hidden="true" lang={timeLang}>{formatSpan(span, timeLoc)}</span>}
      {selected !== undefined && <CheckIcon className="sg-tasklist__check" data-on={selected || undefined} />}
    </>
  );
  return (
    /* a step that is not a button is current itself (the list item, as ListItem's row) */
    <li ref={ref} {...rest} className={cx('sg-tasklist__item', className)} data-key={itemKey} data-phase={phase} data-status={status} data-change={changed}
      data-truncate={!wrap || undefined} data-selectable={selected !== undefined || undefined} data-clock={clock || undefined} aria-current={onClick ? undefined : current}>
      <div className="sg-tasklist__head">
        {onClick ? (
          <button type="button" className="sg-tasklist__line sg-tasklist__trigger" aria-current={current}
            aria-describedby={description ? `${id}-s ${id}-d` : `${id}-s`} onClick={onClick}>{head}</button>
        ) : (
          <div className="sg-tasklist__line">{head}<span className="sg-visually-hidden">, {said}</span></div>
        )}
        {/* the clock while it runs or waits: a timer outside the button, as Thinking's; none without a start */}
        {clock && <ElapsedClock className="sg-tasklist__time" startedAt={startedAt} offset={clockOffset} locale={loc} />}
      </div>
      {onClick && <span id={`${id}-s`} hidden>{said}</span>}
      {description && <p id={`${id}-d`} className="sg-tasklist__desc">{description}</p>}
      {children !== undefined && children !== null && children !== false && <div className="sg-tasklist__children">{children}</div>}
    </li>
  );
});
