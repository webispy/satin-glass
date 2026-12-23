/* Streaming and thinking states (#15): the parts of an answer that is still being written.
   - StreamingCaret: a mark the app puts at the end of what has arrived so far. It takes no room (out of flow, standing
     where it would have been in the line), so adding or taking it away moves no text and changes no height; it does
     not blink (the end moving on already shows progress) and is not read or copied.
   - StreamStatus: one hidden status region per conversation that says, once per answer and outcome, that an answer is
     being written, is ready, was stopped or could not be finished. Never on the server or at hydration, and not for
     answers that were already there when it mounted (history).
   - Thinking: a disclosure for a model's reasoning, closed unless the reader opens it, also while it thinks. Its
     header says "Thinking…" with a clock beside it (outside the button's name, so the name does not change every
     second), then how long it thought (or the app's summary), changing in place; it never closes a panel the reader
     opened. It opens and closes with the accordion's motion. Without details it cannot be opened: a row by default,
     so details that arrive later keep its geometry, or with `plain` a status line in the run of the text (#193). */
import { Children, forwardRef, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useMergedRefs, useControllable, useStableId } from './utils';
import { ElapsedClock, formatDuration, spanOf, useFold, wordsLocale } from './elapsed';
import { ChevronDownIcon } from './icons';
import { INERT } from './inert';
import { isSupplied, useLocaleOf, useMessages } from './messages';

/* ================================================================================================ StreamingCaret */
/* aria-hidden is its own: the mark is not read */
export type StreamingCaretProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'aria-hidden'> & {
  /** class names added to the mark */
  className?: string;
  /** inline styles for the mark */
  style?: CSSProperties;
};

/** The end of an answer that is still arriving: put it at the last inline point of what has been rendered (inside the
    last paragraph or list item, after a final link rather than in it, or in a paragraph of its own after a block such
    as a code block or a table), always inside a block of text, not directly in a flex or grid container. It takes no
    room, so text does not move and the height does not change when it comes or goes; an answer with nothing in it
    yet keeps its pending line itself (`min-height: 1lh`). It is hidden from assistive technology and from copied
    text. */
export const StreamingCaret = /* @__PURE__ */ forwardRef<HTMLSpanElement, StreamingCaretProps>(function StreamingCaret({ className, ...rest }, ref) {
  return <span ref={ref} {...rest} className={cx('sg-streaming-caret', className)} aria-hidden="true" />;
});

/* ================================================================================================ StreamStatus */
/** The state of a streamed answer: none in progress, being written, finished, stopped by the reader, or failed. */
export type StreamState = 'idle' | 'streaming' | 'done' | 'stopped' | 'error';

/* its role, aria-atomic, aria-live and its content are its own: it is the live region */
export type StreamStatusProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'role' | 'aria-atomic' | 'aria-live'> & {
  /** where the current answer is (default 'idle'); each change after mount is said once per answer and outcome */
  state?: StreamState;
  /** the answer being generated (a new attempt, a regenerated answer): a change starts a new attempt, whose words
      are said again even when they are the same */
  answerId?: string | number;
  /** words of its own, over the locale's: what is said when an answer starts, is ready, is stopped and fails */
  labels?: { answering?: string; done?: string; stopped?: string; error?: string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

type Said = { text: string; n: number; lang?: string } | null;
type Attempt = { id: string | number | undefined; state: StreamState; told: Set<StreamState> };

/** The status of a conversation's answers, for screen readers: one visually hidden status region, mounted once per
    conversation outside any virtualised list, `aria-busy` area or other live region, and kept mounted for the whole
    conversation (as a copy button keeps its status region): a remount, a new `key` included, is a new region that
    starts again from the state it mounts with (an answer still being written is said again). It says "Answering…" when an
    answer starts, then "Answer ready", "Answer stopped" or "Could not finish the answer", each once per answer. */
export const StreamStatus = /* @__PURE__ */ forwardRef<HTMLDivElement, StreamStatusProps>(function StreamStatus({ state = 'idle', answerId, labels = {}, locale, className, ...rest }, ref) {
  const loc = useLocaleOf(locale);
  const words = useMessages(loc).stream, builtIn = wordsLocale(loc);
  /* the words, and the language of the built-in ones (the app's own words, from its labels or the theme's messages,
     take the page's) */
  const own = (w: string | undefined, key: keyof typeof words): [string, string | undefined] =>
    (w === undefined ? [words[key], isSupplied(words, key) ? undefined : builtIn] : [w, undefined]);
  const text: Record<Exclude<StreamState, 'idle'>, [string, string | undefined]> = {
    streaming: own(labels.answering, 'answering'), done: own(labels.done, 'done'),
    stopped: own(labels.stopped, 'stopped'), error: own(labels.error, 'error'),
  };
  /* the words at the time of a change: a later change of labels does not announce again */
  const latest = useRef(text);
  latest.current = text;
  const [said, setSaid] = useState<Said>(null);
  const attempt = useRef<Attempt | null>(null), count = useRef(0);
  /* after mount only (the server and the hydration render are empty). The attempt is kept in a ref, so a re-render,
     an effect replayed by Strict Mode or a part shown again keeps what it has said */
  useEffect(() => {
    const was = attempt.current;
    const tell = (s: Exclude<StreamState, 'idle'>) => { count.current += 1; const [t, lang] = latest.current[s]; setSaid({ text: t, lang, n: count.current }); };
    if (!was) {
      /* what was there at mount: an answer still being written is said once; one already finished (history), or none,
         is not, and counts as told */
      attempt.current = { id: answerId, state, told: new Set(state === 'idle' ? [] : [state]) };
      if (state === 'streaming') tell('streaming');
      return;
    }
    if (was.id === answerId && was.state === state) return;
    /* a new attempt, whose words are said again: a new answer, none in progress, or writing again after the last
       attempt ended (continued, or regenerated under the same id) */
    if (was.id !== answerId || state === 'idle' || (state === 'streaming' && was.state !== 'idle')) was.told = new Set();
    was.id = answerId; was.state = state;
    if (state === 'idle') { setSaid(null); return; }
    if (was.told.has(state)) return;
    was.told.add(state);
    tell(state);
  }, [state, answerId]);
  return (
    <div ref={ref} {...rest} role="status" aria-atomic="true" aria-live={undefined} className={cx('sg-visually-hidden', className)}>
      {/* a new node for every message, so the same words are said again for a new answer */}
      {said && <span key={said.n} lang={said.lang}>{said.text}</span>}
    </div>
  );
});

/* ================================================================================================ Thinking */
export type ThinkingProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the model is thinking now (for a turn's status line: the turn is running): the header says so, with a clock
      from `startedAt`. Neither is announced as it changes; use
      `StreamStatus` to announce the answer's progress (default false) */
  active?: boolean;
  /** when thinking (or the turn) started, in Unix epoch milliseconds (`Date.now()`), from the same clock as
      `endedAt` */
  startedAt?: number;
  /** when thinking (or the turn) ended, in Unix epoch milliseconds; with `startedAt`, the finished header says how
      long it took */
  endedAt?: number;
  /** the finished header's words, in place of how long it thought */
  summary?: string;
  /** whether the details are shown (controlled; see `defaultOpen`) */
  open?: boolean;
  /** whether the details are shown at first, when `open` is not set (default false, even while thinking) */
  defaultOpen?: boolean;
  /** called with the new value when the header is pressed */
  onOpenChange?: (open: boolean) => void;
  /** the reasoning to show under the header (app content, such as text); without it, the header is a status line
      that cannot be opened, drawn as a row like the others (see `plain`) */
  children?: ReactNode;
  /** without details, a status line in the run of the text (a turn's current step and its clock, in a message)
      rather than a row: no separators, body text in the secondary colour, and while `active` the clock right after
      the words, shown once it has a time (after hydration, with a usable `startedAt`); done, the words are the
      finished header's, as in a row (default false). It has no effect while there are details: a Thinking with them
      is a row, so details that start arriving later turn the line into a row */
  plain?: boolean;
  /** words of its own, over the locale's: the header while thinking, after it when there is no duration to give,
      and the finished header around a duration written in the locale ("Thought for 12 seconds") */
  labels?: { thinking?: string; complete?: string; thoughtFor?: (duration: string) => string };
  /** the locale of the built-in words and of the durations (default: the theme's, else 'en-US') */
  locale?: string;
};

/** A model's reasoning, folded under a header: "Thinking…" with a clock while it thinks, then how long it thought
    (or the app's `summary`). Closed by default, even while thinking; finishing changes the header in place and does not
    close a panel the reader opened. Without details, it is a status line that cannot be opened: a row, or with
    `plain` a line in the run of the text (for a turn's step, with `labels.thinking`). */
export const Thinking = /* @__PURE__ */ forwardRef<HTMLDivElement, ThinkingProps>(function Thinking(
  { active = false, startedAt, endedAt, summary, open: openProp, defaultOpen = false, onOpenChange, children, plain = false, labels = {}, locale, className, ...rest }, ref,
) {
  const loc = useLocaleOf(locale), builtIn = wordsLocale(loc);
  const words = useMessages(loc).thinking;
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  const id = useStableId('sg-thinking');
  const root = useRef<HTMLDivElement | null>(null), trigger = useRef<HTMLButtonElement>(null);
  /* opened or closed: the accordion's motion (useFold); the panel turns inert a commit after it closes */
  const shut = useFold(root, trigger, open, 'sg-thinking');
  const hasDetails = Children.toArray(children).length > 0;

  /* the header's words, and their language when they are the built-in ones (the app's, from its labels or the
     theme's messages, take the page's); a duration is written in the words' language ("1 minute 5 seconds" in an
     English phrase under a French locale), or in the locale for the app's own words */
  const span = spanOf(startedAt, endedAt);
  const lang = (key: keyof typeof words) => (isSupplied(words, key) ? undefined : builtIn);
  const [title, titleLang] = active ? (labels.thinking !== undefined ? [labels.thinking] : [words.active, lang('active')])
    : summary !== undefined ? [summary]
    : span !== null ? (labels.thoughtFor ? [labels.thoughtFor(formatDuration(span / 1000, loc))] : [words.thoughtFor(formatDuration(span / 1000, lang('thoughtFor') ?? loc)), lang('thoughtFor')])
    : labels.complete !== undefined ? [labels.complete] : [words.complete, lang('complete')];

  const forwarded = useMergedRefs(root, ref);
  return (
    <div ref={forwarded} className={cx('sg-thinking', plain && !hasDetails && 'sg-thinking--plain', className)} data-open={(hasDetails && open) || undefined} data-active={active || undefined} {...rest}>
      <div className="sg-thinking__head">
        {hasDetails ? (
          <button ref={trigger} type="button" id={`${id}-b`} className="sg-thinking__line sg-thinking__trigger" aria-expanded={open} aria-controls={`${id}-p`} onClick={() => setOpen(!open)}>
            <span className="sg-thinking__title" lang={titleLang}>{title}</span>
            <ChevronDownIcon className="sg-thinking__chevron" />
          </button>
        ) : (
          <div className="sg-thinking__line"><span className="sg-thinking__title" lang={titleLang}>{title}</span></div>
        )}
        {active && <ElapsedClock className="sg-thinking__clock" startedAt={startedAt} locale={loc} />}
      </div>
      {hasDetails && (
        <div id={`${id}-p`} className="sg-thinking__panel" inert={(!open && shut) ? INERT : undefined}>
          <div className="sg-thinking__content">{children}</div>
        </div>
      )}
    </div>
  );
});
