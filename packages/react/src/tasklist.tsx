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
   each ToolCall opens and folds on its own. Steps added open and removed fold away as Timeline's (useRows). The status is the app's. */
import { createContext, useContext, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useStableId } from './utils';
import { CheckIcon } from './icons';
import { messagesFor, useLocaleOf } from './messages';
import { StatusDot } from './controls';
import { ElapsedClock, formatSpan, spanOf, usable, wordsLocale } from './elapsed';
import { useRows, type RowPhase } from './rows';

/** a step's state: not started yet, running, waiting for the user, done, failed, skipped (it never ran: skipped, or
    cancelled before it started), stopped (it ran but stopped before it finished: stopped by a person or the agent,
    or by the run around it ending), or unknown (the record does not say how it ended) */
export type TaskStatus = 'pending' | 'running' | 'waiting' | 'done' | 'failed' | 'skipped' | 'stopped' | 'unknown';

type Words = { labels?: TaskListProps['labels']; locale?: string; wrap?: boolean };
const WordsCtx = /* @__PURE__ */ createContext<Words>({});

export type TaskListProps = Omit<HTMLAttributes<HTMLOListElement>, 'children'> & {
  /** the steps: TaskItems, each with its own `key` (a step added opens, one removed folds away) */
  children: ReactNode;
  /** words of its own over the locale's built-in ones for each state, which a screen reader hears after a step's title
      (each key left out keeps the built-in word) */
  labels?: { status?: Partial<Record<TaskStatus, string>> };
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

/** An agent's plan: its steps in order, each with a live state, the time it took, and what it did under it. */
export function TaskList({ children, labels, locale, wrap = true, role = 'list', className, ...rest }: TaskListProps) {
  const list = useRef<HTMLOListElement>(null);
  const shown = useRows(children, list, 'sg-tasklist__item', '.sg-statusdot');
  return (
    <WordsCtx.Provider value={{ labels, locale, wrap }}>
      {/* role="list": Safari stops exposing a list whose markers are taken away */}
      <ol ref={list} role={role} className={cx('sg-tasklist', className)} {...rest}>{shown}</ol>
    </WordsCtx.Provider>
  );
}

export type TaskItemProps = {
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
      when left out) */
  startedAt?: number;
  /** when it ended, in Unix epoch milliseconds; with `startedAt`, the time it took is shown while the step is done,
      failed, stopped or unknown (no time when either is left out or not a finite number, or when `endedAt` is before
      `startedAt`) */
  endedAt?: number;
  /** the server's clock minus this device's, in milliseconds (default 0), for a `startedAt` from the server: the
      clock reads the same after a reload on a device whose clock is off */
  clockOffset?: number;
  /** whether this is the step the app shows (true on it, false on the others): every step that can be selected keeps
      room for the check, which shows on the selected one (aria-current="true"); left out, no room is kept */
  selected?: boolean;
  /** makes the row a button, called when it is pressed (Enter, Space or a click); without it the row is text */
  onClick?: () => void;
  /** what the step did, always shown under the row: its ToolCalls (each opening and folding on its own), a note, a
      request */
  children?: ReactNode;
  className?: string; style?: CSSProperties;
};

/** One step of a TaskList. */
export function TaskItem(props: TaskItemProps) {
  /* itemKey and phase are the list's (useRows), not options */
  const { title, wrap: ownWrap, status = 'pending', description, startedAt, endedAt, clockOffset, selected, onClick, children, itemKey, phase, className, style } = props as TaskItemProps & RowPhase;
  const { labels, locale, wrap: listWrap } = useContext(WordsCtx);
  const wrap = ownWrap ?? listWrap ?? true;
  const loc = useLocaleOf(locale), builtIn = wordsLocale(loc);
  const words = messagesFor(loc).agent;
  const id = useStableId('sg-tasklist');
  const live = status === 'running' || status === 'waiting', clock = live && usable(startedAt);
  const span = status === 'done' || status === 'failed' || status === 'stopped' || status === 'unknown' ? spanOf(startedAt, endedAt) : null;
  const own = labels?.status?.[status];
  /* the description: the state and the time taken (in words), each in the language of the words it is written in */
  const said = (
    <>
      <span lang={own !== undefined ? undefined : builtIn}>{own ?? words.status[status]}</span>
      {span !== null && <>, <span lang={builtIn}>{formatSpan(span, builtIn, 'long')}</span></>}
    </>
  );
  const current = selected ? 'true' as const : undefined;
  /* spaced in the markup, as ToolCall's; the time taken is hidden from screen readers (the description says it in
     words), so the name stays what it was while the step ran */
  const head = (
    <>
      <span className="sg-tasklist__title">
        <StatusDot status={status === 'pending' ? 'idle' : status} />{' '}
        <span className="sg-tasklist__name">{title}</span>
      </span>
      {span !== null && <span className="sg-tasklist__time" aria-hidden="true" lang={builtIn}>{formatSpan(span, builtIn)}</span>}
      {selected !== undefined && <CheckIcon className="sg-tasklist__check" data-on={selected || undefined} />}
    </>
  );
  return (
    /* a step that is not a button is current itself (the list item, as ListItem's row) */
    <li className={cx('sg-tasklist__item', className)} style={style} data-key={itemKey} data-phase={phase} data-status={status}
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
}
