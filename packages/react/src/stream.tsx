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
import { Children, forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { loop, motionFor, prefersReducedMotion, Spring } from '@satin-glass/core';
import { cx, mergeRefs, useControllable, useIsoLayoutEffect, useStableId } from './utils';
import { ChevronDownIcon } from './icons';
import { INERT } from './inert';
import { messagesFor, useLocaleOf } from './messages';

/* the language the built-in words are written in: Korean for 'ko', English for anything else (messagesFor) */
const wordsLocale = (loc: string) => (/^(ko|en)$/i.test(loc.split(/[-_]/)[0]) ? loc : 'en-US');


/* the element that has the focus in `el`'s own tree: its root's active element, so a focused shadow host or a frame
   counts as the element inside it */
const activeIn = (el: Element) => {
  const r = el.getRootNode() as Document | ShadowRoot;
  return 'activeElement' in r ? r.activeElement : null;
};

/* the longest delay setTimeout takes (2^31 − 1 ms); a longer one fires at once */
const MAX_DELAY = 2_147_483_647;

/* ================================================================================================ StreamingCaret */
export type StreamingCaretProps = {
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
export const StreamingCaret = /* @__PURE__ */ forwardRef<HTMLSpanElement, StreamingCaretProps>(function StreamingCaret({ className, style }, ref) {
  return <span ref={ref} className={cx('sg-streaming-caret', className)} style={style} aria-hidden="true" />;
});

/* ================================================================================================ StreamStatus */
/** The state of a streamed answer: none in progress, being written, finished, stopped by the reader, or failed. */
export type StreamState = 'idle' | 'streaming' | 'done' | 'stopped' | 'error';

export type StreamStatusProps = {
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
export function StreamStatus({ state = 'idle', answerId, labels = {}, locale }: StreamStatusProps) {
  const loc = useLocaleOf(locale);
  const words = messagesFor(loc).stream, builtIn = wordsLocale(loc);
  /* the words, and the language of the built-in ones (the app's own words take the page's) */
  const own = (w: string | undefined, d: string): [string, string | undefined] => (w === undefined ? [d, builtIn] : [w, undefined]);
  const text: Record<Exclude<StreamState, 'idle'>, [string, string | undefined]> = {
    streaming: own(labels.answering, words.answering), done: own(labels.done, words.done),
    stopped: own(labels.stopped, words.stopped), error: own(labels.error, words.error),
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
    <div role="status" aria-atomic="true" className="sg-visually-hidden">
      {/* a new node for every message, so the same words are said again for a new answer */}
      {said && <span key={said.n} lang={said.lang}>{said.text}</span>}
    </div>
  );
}

/* ================================================================================================ Thinking */
export type ThinkingProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** the model is thinking now (for a turn's status line: the turn is running): the header says so, with a clock
      from `startedAt` (default false) */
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
      and the finished header around a formatted duration ("Thought for 12 seconds") */
  labels?: { thinking?: string; complete?: string; thoughtFor?: (duration: string) => string };
  /** the locale of the built-in words and of the durations (default: the theme's, else 'en-US') */
  locale?: string;
};

const usable = (n: number | undefined): n is number => typeof n === 'number' && Number.isFinite(n);

/* a whole number of seconds as words, each unit in the locale's own writing ("1 minute 5 seconds", "1분 5초"):
   unit by unit with Intl.NumberFormat, not Intl.DurationFormat, so the server and the browser write the same */
function formatDuration(seconds: number, locale: string): string {
  const s = Math.max(0, Math.floor(seconds));
  const parts: [number, 'hour' | 'minute' | 'second'][] = [[Math.floor(s / 3600), 'hour'], [Math.floor((s % 3600) / 60), 'minute'], [s % 60, 'second']];
  const shown = parts.filter(([n]) => n > 0);
  return (shown.length ? shown : [parts[2]]).map(([n, unit]) => new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' }).format(n)).join(' ');
}

/* the clock while thinking: m:ss from startedAt, recomputed from the timestamps at every tick (a background tab whose
   timers were held back shows the right time when it ticks again), on the second; empty on the server and at
   hydration. Its own leaf, so only it renders every second */
function ThinkingClock({ startedAt, locale }: { startedAt?: number; locale: string }) {
  const [secs, setSecs] = useState<number | null>(null);
  useEffect(() => {
    if (!usable(startedAt)) { setSecs(null); return; }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const tick = () => {
      const ms = Date.now() - startedAt;
      /* a start in the future counts as now */
      setSecs(Math.max(0, Math.floor(ms / 1000)));
      timer = setTimeout(tick, Math.min(MAX_DELAY, ms < 0 ? -ms : 1000 - (ms % 1000)));
    };
    tick();
    return () => clearTimeout(timer);
  }, [startedAt]);
  const [mins, two] = useMemo(() => [new Intl.NumberFormat(locale, { useGrouping: false }), new Intl.NumberFormat(locale, { useGrouping: false, minimumIntegerDigits: 2 })], [locale]);
  return (
    /* a timer that is not announced: the header's name stays the same while the seconds go by */
    <time className="sg-thinking__clock" role="timer" aria-live="off" dateTime={secs === null ? undefined : `PT${secs}S`}>
      {/* m:ss left to right in a right-to-left row too, isolated from it; the element itself follows the row */}
      <bdi dir="ltr">{secs === null ? '' : `${mins.format(Math.floor(secs / 60))}:${two.format(secs % 60)}`}</bdi>
    </time>
  );
}

type Run = { s: Spring; P: Spring; stop: (() => void) | null; open: boolean; rest: (() => void) | null };

/* a motion stopped where it was going: the springs at their targets, the loop gone, the styles back to the sheet */
function settle(r: Run) {
  r.stop?.(); r.stop = null;
  r.s.jump(r.s.target); r.P.jump(r.P.target);
  r.rest?.(); r.rest = null;
}

/** A model's reasoning, folded under a header: "Thinking…" with a clock while it thinks, then how long it thought
    (or the app's `summary`). Closed by default, even while thinking; finishing changes the header in place and does not
    close a panel the reader opened. Without details, it is a status line that cannot be opened: a row, or with
    `plain` a line in the run of the text (for a turn's step, with `labels.thinking`). */
export const Thinking = /* @__PURE__ */ forwardRef<HTMLDivElement, ThinkingProps>(function Thinking(
  { active = false, startedAt, endedAt, summary, open: openProp, defaultOpen = false, onOpenChange, children, plain = false, labels = {}, locale, className, ...rest }, ref,
) {
  const loc = useLocaleOf(locale), builtIn = wordsLocale(loc);
  const words = messagesFor(loc).thinking;
  const [open, setOpen] = useControllable(openProp, defaultOpen, onOpenChange);
  /* the panel turns inert a commit after it closes, once the focus has left it (below); it is inert from the first
     render when it starts closed, server markup included */
  const [shut, setShut] = useState(!open);
  const id = useStableId('sg-thinking');
  const root = useRef<HTMLDivElement | null>(null), trigger = useRef<HTMLButtonElement>(null);
  const run = useRef<Run | null>(null);
  const hasDetails = Children.toArray(children).length > 0;

  /* the header's words, and their language when they are the built-in ones (the app's take the page's); a duration
     is written in the words' language ("1 minute 5 seconds" in an English phrase under a French locale) */
  const timed = usable(startedAt) && usable(endedAt) && endedAt >= startedAt;
  const [title, titleLang] = active ? (labels.thinking !== undefined ? [labels.thinking] : [words.active, builtIn])
    : summary !== undefined ? [summary]
    : timed ? (labels.thoughtFor ? [labels.thoughtFor(formatDuration((endedAt - startedAt) / 1000, builtIn))] : [words.thoughtFor(formatDuration((endedAt - startedAt) / 1000, builtIn)), builtIn])
    : labels.complete !== undefined ? [labels.complete] : [words.complete, builtIn];

  /* opened or closed: the accordion's motion. The panel's height runs on the smooth spring from where it is, the
     details come out from behind the header on the pop spring (from 28 px up and a little small, by the personality's
     squash) and the chevron turns with the height; closing folds them back and lands as soon as it is shut. Reduced
     motion: the height changes at once and the details fade in (stylesheet). Details that grow while the panel
     opens (still being written) are followed, so the height does not jump when it rests at auto */
  useIsoLayoutEffect(() => {
    const item = root.current;
    if (!item) return;
    const region = item.querySelector<HTMLElement>(':scope > .sg-thinking__panel');
    /* closed by the app while the reader was in the details (a shadow host or a frame in them counts): the focus
       goes to the header before the panel turns inert, not to the page */
    if (!open && region) {
      const at = activeIn(region);
      if (at && region.contains(at)) trigger.current?.focus({ preventScroll: true });
    }
    setShut(!open);
    const r = run.current;
    if (!r) { run.current = { s: new Spring(0, 'smooth', item), P: new Spring(open ? 1 : 0, 'pop', item), stop: null, open, rest: null }; return; }
    if (r.open === open) return;
    r.open = open;
    const chev = item.querySelector<HTMLElement>(':scope > .sg-thinking__head .sg-thinking__chevron');
    const con = region?.querySelector<HTMLElement>(':scope > .sg-thinking__content');
    if (!region || !con) { settle(r); return; }
    let full = con.offsetHeight || 1;
    const sq = motionFor(item).squash;
    const sx0 = 0.98 - sq * 0.15, sy0 = 0.92 - sq * 0.75;
    /* the styles the motion owns, given back to the stylesheet */
    r.rest = () => { region.style.height = ''; if (chev) chev.style.transform = ''; con.style.transform = ''; con.style.transformOrigin = ''; };
    if (prefersReducedMotion(item)) { settle(r); return; }
    if (!r.stop) { r.s.set('smooth', item); r.s.jump(open ? 0 : full); r.P.set('pop', item); r.P.jump(open ? 0 : 1); }
    r.s.target = open ? full : 0;
    r.P.target = open ? 1 : 0;
    const paint = () => {
      region.style.height = `${Math.max(0, r.s.value).toFixed(2)}px`;
      /* the chevron turns with the height, overshooting with it, as the accordion's */
      if (chev) chev.style.transform = `rotate(${((r.s.value / full) * 180).toFixed(2)}deg)`;
      const q = 1 - r.P.value;
      con.style.transformOrigin = '50% 0';
      con.style.transform = `translateY(${(-28 * q).toFixed(2)}px) scale(${(1 - q * (1 - sx0)).toFixed(4)}, ${(1 - q * (1 - sy0)).toFixed(4)})`;
    };
    paint();
    r.stop ??= loop((dt) => {
      /* motion reduced while it runs: it lands at once */
      if (prefersReducedMotion(item)) { settle(r); return false; }
      /* read before this frame writes: the details' height, which streaming text can grow while the panel opens */
      if (r.s.target !== 0) { const h = con.offsetHeight; if (h > 0 && h !== full) { full = h; r.s.target = h; } }
      r.s.step(dt); r.P.step(dt);
      const landed = r.s.target === 0 && r.s.value <= 0.5;
      if (landed) r.s.jump(0);
      paint();
      if (!landed && !(r.s.settled && r.P.settled)) return;
      /* at rest the stylesheet holds it: auto height when open, none when closed */
      settle(r);
      return false;
    });
  }, [open]);
  /* unmounted, or hidden by Suspense or Activity: a motion under way lands where it was going and gives its styles
     back, so the part shown again is at rest in the state it has */
  useIsoLayoutEffect(() => () => { if (run.current) settle(run.current); }, []);

  return (
    <div ref={mergeRefs(root, ref)} className={cx('sg-thinking', plain && !hasDetails && 'sg-thinking--plain', className)} data-open={(hasDetails && open) || undefined} data-active={active || undefined} {...rest}>
      <div className="sg-thinking__head">
        {hasDetails ? (
          <button ref={trigger} type="button" id={`${id}-b`} className="sg-thinking__line sg-thinking__trigger" aria-expanded={open} aria-controls={`${id}-p`} onClick={() => setOpen(!open)}>
            <span className="sg-thinking__title" lang={titleLang}>{title}</span>
            <ChevronDownIcon className="sg-thinking__chevron" />
          </button>
        ) : (
          <div className="sg-thinking__line"><span className="sg-thinking__title" lang={titleLang}>{title}</span></div>
        )}
        {active && <ThinkingClock startedAt={startedAt} locale={loc} />}
      </div>
      {hasDetails && (
        <div id={`${id}-p`} className="sg-thinking__panel" inert={(!open && shut) ? INERT : undefined}>
          <div className="sg-thinking__content">{children}</div>
        </div>
      )}
    </div>
  );
});
