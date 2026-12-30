import { forwardRef, type CSSProperties, type HTMLAttributes } from 'react';
import { cx } from './utils';

/** a row's state, each with its own shape and tone: not run or unset, running, waiting, done, failed, skipped, stopped
    or unknown */
export type StatusDotStatus = 'idle' | 'running' | 'waiting' | 'done' | 'failed' | 'skipped' | 'stopped' | 'unknown';
/* the attributes StatusDot passes on to its root, as Avatar does: not its content, nor the name and role it sets (an
   aria-labelledby, which JSX does not check against the type, is dropped at run time too). A private copy in each file:
   a shared one would be a type their declarations name and no entry exports */
type MarkAttributes = Omit<HTMLAttributes<HTMLSpanElement>, 'children' | 'dangerouslySetInnerHTML' | 'role' | 'aria-label' | 'aria-labelledby' | 'aria-hidden'>;
export type StatusDotProps = MarkAttributes & {
  /** the state: 'idle' an empty ring (not started, or nothing there), 'running' a ring that breathes around a dot,
      'waiting' a still ring with two pause bars (paused for the user's answer), 'done' a disc with a tick, 'failed' a disc with an
      exclamation mark, 'skipped' an empty ring struck through (did not run, or will not), 'stopped' a filled square
      (it ran and was stopped before it finished), 'unknown' a dashed ring (the record does not say how it ended).
      Shape as well as colour sets them apart */
  status: StatusDotStatus;
  /** the state in words, for a mark that stands alone ("Key missing", "Search failed"): it is then an image with that
      name. Left out or blank, the mark is hidden from screen readers, for a row whose text already says the state,
      and is not a tab stop (a `tabIndex` given is ignored) */
  label?: string;
  className?: string;
  style?: CSSProperties;
};
/** A small mark for the state of a row: a tool call running, done or failed; a plan's step waiting for the user or
    skipped; a key set or missing. It sits on the
    text line; the ring of a running mark breathes (stays still under reduced motion). It announces nothing when the
    state changes: the row or a live region reports the new state once. */
export const StatusDot = /* @__PURE__ */ forwardRef<HTMLSpanElement, StatusDotProps>(function StatusDot({ status, label, className, style, ...rest }, ref) {
  const named = typeof label === 'string' && label.trim() !== '';
  return (
    /* hidden, it is not focusable either: a tab stop the reader cannot hear */
    <span ref={ref} {...rest} className={cx('sg-statusdot', className)} data-status={status} style={style} {...(named ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true, tabIndex: undefined })}
      aria-labelledby={undefined}>
      <svg className="sg-statusdot__svg" viewBox="0 0 12 12" focusable="false" aria-hidden="true">
        {status === 'idle' && <circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" />}
        {status === 'running' && <><circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" /><circle className="sg-statusdot__core" cx="6" cy="6" r="2.25" /></>}
        {status === 'done' && <><circle className="sg-statusdot__disc" cx="6" cy="6" r="6" /><path className="sg-statusdot__ink" d="M3.5 6.2l1.7 1.7 3.3-3.6" /></>}
        {status === 'failed' && <><circle className="sg-statusdot__disc" cx="6" cy="6" r="6" /><path className="sg-statusdot__ink" d="M6 3.2v3M6 8.9v.01" /></>}
        {status === 'waiting' && <><circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" /><path className="sg-statusdot__mark" d="M4.6 4v4M7.4 4v4" /></>}
        {status === 'skipped' && <><circle className="sg-statusdot__ring" cx="6" cy="6" r="5.25" /><path className="sg-statusdot__mark" d="M2.6 9.4l6.8-6.8" /></>}
        {/* stopped: a square on its own, the stop symbol; a square inside a ring reads as running's dot at 12 px */}
        {status === 'stopped' && <rect className="sg-statusdot__stop" x="1.25" y="1.25" width="9.5" height="9.5" rx="1.75" />}
        {/* eight dashes, one centred at the top (pathLength makes the pattern exact on any renderer) */}
        {status === 'unknown' && <circle className="sg-statusdot__ring sg-statusdot__ring--dashed" cx="6" cy="6" r="5.25" pathLength="32" transform="rotate(-103.5 6 6)" />}
      </svg>
    </span>
  );
});
