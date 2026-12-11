/* Message (#13): one turn in a conversation. The person's own message is a bubble at the inline end; an
   assistant's answer is open text across the column (answers hold tables, code and long paragraphs); a system notice
   ("Conversation renamed") is a centred line. Each is an <article> named by who spoke and when, so a screen reader can
   move from message to message; its actions (copy, edit, feedback: the app's buttons) are always shown, after the
   content, in the Tab order (never only on hover). A message the person sent can be sending or not sent, with Retry.
   Announcements belong to the conversation (MessageList, StreamStatus), not to each message. */
import { forwardRef, useCallback, useRef, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useMergedRefs, useIsoLayoutEffect, useStableId } from './utils';
import { Button, IconButton } from './controls';
import { CheckIcon, ErrorIcon } from './icons';
import { useMessages } from './messages';
import { CopyGlyph, CopyStatus, ManualCopy, focusIn, useCopy } from './copy';
import { isFocused } from '@satin-glass/core';

type MessageWords = { you?: string; assistant?: string; system?: string; sending?: string; notSent?: string; retry?: string; actions?: string };

type MessageCommon = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the content: a string (or number) keeps its line breaks and is laid out in its own direction; anything else (the
      app's rich text, such as Prose, or attachments) is placed as it is */
  children?: ReactNode;
  /** when it was said, shown with the message and part of its name: pass a `<time dateTime="…">` with the text formatted
      by the app (the same text on the server and the client) */
  time?: ReactNode;
  /** words of its own, over the locale's: who spoke when there is no author ("You", "Assistant", "System"), the delivery
      line ("Sending", "Not sent"), its Retry button, and the actions group's name */
  labels?: MessageWords;
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

type Speaking = {
  /** who said it, shown above the message and its name; without one, the message is named "You" or "Assistant" */
  author?: string;
  /** a picture beside the author (decorative; an `<Avatar size={24} />`, without a `name`) */
  avatar?: ReactNode;
  /** the app's buttons for the message (copy, edit, feedback), after the content: always shown, in the Tab order; a
      MessageCopyButton copies the text the app gives it */
  actions?: ReactNode;
  /** a line from the app after the content, before the actions: what the turn took (model calls, time), or a stop
      reason as a `Tag`; not part of the message's name */
  meta?: ReactNode;
  /** this is the turn the app shows in detail (its calls in a side panel, say): `aria-current="true"` and a check at
      the end of the author line; without an author line, at the end of the line under the content (time, delivery,
      `meta`); without either, beside the actions (level with a first line of the small buttons Message actions use)
      on the side away from the aligned edge (after an answer's actions, before the person's), in room kept for it
      whether selected or not, so selecting moves no button; under the content when there are no actions or they
      render nothing. The app tracks which turn is selected; a button in `actions` ("Show calls") opens it from the
      keyboard. For a request and its answer, set `selected` on the answer (or on the request until the answer
      arrives) */
  selected?: boolean;
};

export type MessageProps = MessageCommon & (
  | (Speaking & {
      /** 'user': the person's own message, a bubble at the inline end */
      speaker: 'user';
      /** the delivery state ('sent', the default, shows nothing; 'sending'; 'failed', with a Retry button when
          `onRetry` is given) */
      status?: 'sending' | 'sent' | 'failed';
      /** called when Retry is pressed on a message that was not sent */
      onRetry?: () => void;
    })
  | (Speaking & {
      /** 'assistant': an answer, open text across the column */
      speaker: 'assistant';
      status?: never; onRetry?: never;
    })
  | {
      /** 'system': a notice about the conversation, a centred line */
      speaker: 'system';
      author?: never; avatar?: never; actions?: never; meta?: never; selected?: never; status?: never; onRetry?: never;
    }
);

/* a clock face, for a message still being sent (decorative) */
const ClockGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <circle cx="12" cy="12" r="8" /><path d="M12 7.5V12l3 2" />
  </svg>
);

/** One turn in a conversation: the person's own message (a bubble), an assistant's answer (open text) or a system
    notice (a centred line), named by who spoke and when, with the app's actions after it. */
export const Message = /* @__PURE__ */ forwardRef<HTMLElement, MessageProps>(function Message(props, ref) {
  const { speaker, children, time, author, avatar, actions, meta, selected, status = 'sent', onRetry, labels = {}, locale, className,
    'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledby, ...rest } = props as MessageCommon & Speaking & {
    speaker: 'user' | 'assistant' | 'system'; status?: 'sending' | 'sent' | 'failed'; onRetry?: () => void;
  };
  const words = useMessages(locale).message;
  const nameId = useStableId('sg-message-name'), timeId = useStableId('sg-message-time');
  const system = speaker === 'system', user = speaker === 'user';
  /* a blank author is no author: the speaker word names the message */
  const named = author?.trim() ? author : undefined;
  const who = named || (labels[speaker === 'user' ? 'you' : speaker] ?? words[speaker === 'user' ? 'you' : speaker]);
  const plain = typeof children === 'string' || typeof children === 'number';
  const body = plain ? <div className="sg-message__text" dir="auto">{children}</div> : children;
  /* the author line: an author or an avatar; without one, "who" is only in the name, and the time goes in the meta line */
  const head = !system && Boolean(named || avatar);
  /* the name: the app's own (a non-blank aria-labelledby, then aria-label), else who and when */
  const own = ariaLabelledby?.trim() ? { 'aria-labelledby': ariaLabelledby } : ariaLabel?.trim() ? { 'aria-label': ariaLabel } : null;
  const timeEl = time != null && time !== false ? <span id={timeId} className="sg-message__time">{time}</span> : null;
  const delivery = user && status !== 'sent';
  const hasMeta = !system && meta != null && meta !== false;
  const hasActions = !system && actions != null && actions !== false;
  /* the line under the content, when it has something of its own */
  const metaLine = delivery || (!head && Boolean(timeEl)) || hasMeta;
  /* the shown turn's mark (aria-current says it to assistive technology): on the author line, else on the line under
     the content, else beside the actions rather than on a line of its own (#197), else under the content. Beside the
     actions it is a sibling of the group, placed by the stylesheet alone in room the row keeps whether selected or
     not, so selecting never wraps the row or moves a button; when the actions render nothing (a MessageCopyButton with
     no text yet), the stylesheet puts it on a line of its own under the content, the same on the server, before
     hydration and when an action appears or goes through its own state */
  const check = <CheckIcon className="sg-message__check" aria-hidden="true" />;
  const markRoom = hasActions && !head && !metaLine;
  const checkAt = system || !selected ? null : head ? 'head' : markRoom ? 'actions' : 'meta';
  /* Retry pressed by the keyboard goes with the 'failed' state: if it held the focus as it was removed (read while it is
     still in the document), the focus moves on once the new state is drawn, to the first action, else to the message
     itself (a programmatic stop, out of the Tab order), unless the focus has gone somewhere already */
  const article = useRef<HTMLElement>(null), retryEl = useRef<HTMLButtonElement | null>(null), retryHadFocus = useRef(false);
  const retryRef = useCallback((node: HTMLButtonElement | null) => {
    if (node) { retryEl.current = node; retryHadFocus.current = false; return; }
    const el = retryEl.current;
    retryHadFocus.current = isFocused(el);
    retryEl.current = null;
  }, []);
  useIsoLayoutEffect(() => {
    if (!retryHadFocus.current) return;
    retryHadFocus.current = false;
    const box = article.current, doc = box?.ownerDocument;
    if (!box || !doc || (doc.activeElement && doc.activeElement !== doc.body)) return;
    const next = box.querySelector<HTMLElement>('.sg-message__actions button:not(:disabled), .sg-message__actions a[href]');
    if (next) { next.focus(); return; }
    if (!box.hasAttribute('tabindex')) box.tabIndex = -1;
    box.focus();
  }, [status, onRetry]);
  const forwarded = useMergedRefs(ref, article);
  return (
    <article
      ref={forwarded}
      className={cx('sg-message', `sg-message--${speaker}`, className)}
      data-status={user && status !== 'sent' ? status : undefined}
      aria-current={!system && selected ? true : undefined}
      {...rest}
      {...(own ?? { 'aria-labelledby': timeEl ? `${nameId} ${timeId}` : nameId })}
    >
      {system ? (
        /* a block, so rich children are allowed (a <p> would be split by the HTML parser around a block child) */
        <div className="sg-message__notice">
          <span id={nameId} className="sg-visually-hidden">{who}</span>
          <div className={cx('sg-message__notice-text', plain && 'sg-message__text')} dir={plain ? 'auto' : undefined}>{children}</div>
          {timeEl && <div className="sg-message__notice-time">{timeEl}</div>}
        </div>
      ) : (
        <>
          {head ? (
            <div className="sg-message__head">
              {avatar && <span className="sg-message__avatar" aria-hidden="true">{avatar}</span>}
              <bdi id={nameId} className="sg-message__author">{who}</bdi>
              {timeEl}
              {checkAt === 'head' && check}
            </div>
          ) : <span id={nameId} className="sg-visually-hidden">{who}</span>}
          <div className={cx('sg-message__body', user && 'sg-message__bubble')}>{body}</div>
          {(metaLine || checkAt === 'meta') && (
            <div className="sg-message__meta">
              {!head && timeEl}
              {delivery && (
                <span className="sg-message__status">
                  {status === 'sending' ? <ClockGlyph /> : <ErrorIcon className="sg-message__alert" />}
                  <span>{status === 'sending' ? labels.sending ?? words.sending : labels.notSent ?? words.notSent}</span>
                </span>
              )}
              {status === 'failed' && onRetry && (
                <Button ref={retryRef} size="sm" variant="plain" className="sg-message__retry" onClick={() => onRetry()}>{labels.retry ?? words.retry}</Button>
              )}
              {hasMeta && <span className="sg-message__extra">{meta}</span>}
              {checkAt === 'meta' && check}
            </div>
          )}
          {hasActions && (
            /* the row is always there, so the app's actions keep their state when the lines around them change; the
               check (hidden from assistive technology) is outside the named group */
            <div className={cx('sg-message__actions-row', markRoom && 'sg-message__actions-row--mark')}>
              <div role="group" aria-label={labels.actions ?? words.actions} className="sg-message__actions">{actions}</div>
              {checkAt === 'actions' && check}
            </div>
          )}
        </>
      )}
    </article>
  );
});

export type MessageCopyButtonProps = Omit<HTMLAttributes<HTMLSpanElement>, 'children'> & {
  /** the text to copy, exactly (the answer's Markdown, say; never read from what is shown); when empty, no button
      is rendered */
  copyText: string;
  /** words of its own, over the locale's: the button's name, what is said after a copy and after a refused one, and the
      name of the field that offers the text when the browser refuses */
  labels?: { copy?: string; copied?: string; copyFailed?: string; field?: string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

/** A button for a Message's actions that copies the text it is given: a check for 1.5 s and "Copied"; when the browser
    refuses, it says so and offers the text in a field, selected, to copy by hand. */
export const MessageCopyButton = /* @__PURE__ */ forwardRef<HTMLSpanElement, MessageCopyButtonProps>(function MessageCopyButton({ copyText, labels = {}, locale, className, ...rest }, ref) {
  const words = useMessages(locale);
  const { state, copy, dismiss } = useCopy();
  const button = useRef<HTMLButtonElement>(null), pressedFrom = useRef<Element | null>(null);
  /* the check shows only for the text now given (an answer still streaming moves on); a refused copy's field keeps the
     text that was refused until it is left (blur or Escape), so new text never takes a focused field away, and a field
     once left does not come back when the text returns */
  const done = Boolean(state?.ok && state.text === copyText);
  const refused = state && !state.ok ? state : null;
  if (!copyText && !refused) return null;
  return (
    <span ref={ref} {...rest} className={cx('sg-message-copy', className)}>
      {copyText && (
        <IconButton ref={button} size="sm" label={labels.copy ?? words.message.copy} icon={<CopyGlyph done={done} />}
          onClick={(e) => { pressedFrom.current = focusIn(e.currentTarget); copy('message', copyText); }} />
      )}
      {refused && (
        <ManualCopy key={refused.n} className="sg-message-copy__field" text={refused.text} name={labels.field ?? words.message.copyField} from={pressedFrom}
          onDone={(back) => { dismiss(refused.n); if (back) button.current?.focus(); }} />
      )}
      <CopyStatus state={state} done={labels.copied ?? words.copy.done} failed={labels.copyFailed ?? words.message.copyFailed} />
    </span>
  );
});
