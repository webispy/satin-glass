/* ApprovalRequest and QuestionRequest (#20): the points where an agent stops for the user. Each is a card in the
   conversation (surface, 1 px border, radius 16) while it waits, with a waiting mark, its title or question and how long
   it has waited (from `askedAt`, the server's time, so a reload keeps it); once answered it is a one-line record left in
   the conversation ("Allowed once · Push to main", "Which branch? → main"), also on a reload, from `decision` or
   `response`. What was decided is the app's: answering calls back, and the card shows the record once the app gives the
   decision or response back.
   The root element stays the same from asking to record (an app's ref, its attributes and the focus see one element).
   A card does not take focus when it arrives (the user may be typing elsewhere) and announces nothing: the
   conversation's one announcer says a new request once (the docs show how). The card is a group named by its arrival
   word and its title, so a screen reader moving into it hears what it is. When the decision comes and the focus was in
   the card, it moves to the record (which does not scroll), so it is not lost on the page; the record is a group named
   by its two parts, which is what is heard there.
   While `pending` (the app sending the decision) the mark runs, the pressed button spins and every way to act is held,
   the focus staying where it is; an `error` is shown under the buttons, which work again for a retry.
   A button's words wrap rather than end in an ellipsis: an "always" grant shows all of what it covers before it is
   given. */
import { Component, forwardRef, useInsertionEffect, useRef, useState, type CompositionEvent, type HTMLAttributes, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import { animate, loop, prefersReducedMotion, Spring } from '@satin-glass/core';
import { cx, useMergedRefs, useIsoLayoutEffect, useStableId } from './utils';
import { ErrorIcon } from './icons';
import { isSupplied, useLocaleOf, useMessages } from './messages';
import { Button } from './button';
import { StatusDot } from './statusdot';
import { TextField } from './textfield';
import { ElapsedClock, activeIn, usable, wordsLocale } from './elapsed';

/** what the user decided: allow this once, allow it always (within the `alwaysScope` the app named), or deny it */
export type ApprovalDecision = 'once' | 'always' | 'deny';

/** what the user did with a question: answered it (with a suggestion or their own words), or skipped it */
export type QuestionResponse = { kind: 'answer'; text: string } | { kind: 'skip' };

/* What a commit is about to replace is read just before it (getSnapshotBeforeUpdate, as Breadcrumbs' BeforeCommit), not
   while rendering: a transition can render the record long before it shows it, and the reader may have moved on */
class BeforeCommit extends Component<{ take: () => void }> {
  getSnapshotBeforeUpdate() { this.props.take(); return null; }
  componentDidUpdate() { /* a snapshot needs one */ }
  render() { return null; }
}

/* the text an element shows: what is hidden left out, each line its own; with a clock in it, node by node, the clock's
   aside */
const CLOCK = '[role="timer"]';
const textIn = (el: HTMLElement): string => (!el.querySelector(CLOCK) ? el.innerText ?? el.textContent ?? '' : [...el.childNodes].map((n) => {
  if (n.nodeType !== 1) return n.nodeValue ?? '';
  const e = n as HTMLElement, cs = getComputedStyle(e);
  return e.matches(CLOCK) || cs.display === 'none' ? '' : cs.visibility + textIn(e);
}).join('\0'));
/* A press answers only what the card showed as it began. `asks` is what is asked and whether an answer is being sent, in
   one string; `shown` holds what the app shows of it (the command an approval is for), whose text is watched while a
   press is held. Once any of it changes, there and back too, the press does nothing as it is let go, nor does an Enter
   that repeats. A browser clicks at the Space's release, unless that is prevented (Firefox clicks all the same); a
   pointer's click has a `detail` */
type Press = { asks: string; text: string; gone: boolean; end: () => void };
function usePress(asks: string, shown?: RefObject<HTMLElement | null>) {
  const bySpace = useRef<Press | null>(null), byEnter = useRef<Press | null>(null), byPointer = useRef<Press | null>(null), all = [bySpace, byEnter, byPointer];
  const byKey = (key: string) => (key === ' ' ? bySpace : key === 'Enter' ? byEnter : null);
  const now = () => (shown?.current ? textIn(shown.current) : '');
  const over = (by: { current: Press | null }, p = by.current) => { p?.end(); if (by.current === p) by.current = null; };
  const start = (by: { current: Press | null }, win: Window | null) => {
    over(by);
    const p: Press = { asks, text: now(), gone: false, end: () => { eye?.disconnect(); win?.removeEventListener('pointerup', up, true); win?.removeEventListener('pointercancel', up, true); } };
    const eye = shown?.current ? new MutationObserver(() => { if (now() !== p.text) p.gone = true; }) : null;
    if (shown?.current) eye?.observe(shown.current, { childList: true, characterData: true, attributes: true, subtree: true });
    /* let go anywhere: the click, if there is one, comes first (a while after a touch, in some browsers) */
    const up = () => { setTimeout(() => over(by, p), 1000); };
    if (by === byPointer) { win?.addEventListener('pointerup', up, true); win?.addEventListener('pointercancel', up, true); }
    by.current = p;
  };
  const stale = (p: Press | null) => !!p && (p.gone || p.asks !== asks || p.text !== now());
  useIsoLayoutEffect(() => { for (const { current: p } of all) if (p && stale(p)) p.gone = true; });
  useIsoLayoutEffect(() => () => all.forEach((by) => over(by)), []);
  return {
    on: {
      onKeyDown: (e: KeyboardEvent) => {
        if (e.key === 'Enter' && e.repeat) e.preventDefault();
        const by = byKey(e.key);
        if (by && !e.repeat) start(by, null);
      },
      onKeyUp: (e: KeyboardEvent) => {
        const by = byKey(e.key), p = by?.current;
        if (!by || !p) return;
        if (stale(p)) e.preventDefault();
        setTimeout(() => over(by, p));   /* the click comes first */
      },
      onBlur: () => { over(bySpace); over(byEnter); },
      onPointerDown: (e: PointerEvent) => { if (e.button === 0 && e.isPrimary !== false) start(byPointer, e.currentTarget.ownerDocument.defaultView); },
    },
    /* whether this click is of a press on what is shown now (one with no press, a screen reader's, is) */
    holds: (e: MouseEvent) => (e.detail === 0 ? !stale(bySpace.current) && !stale(byEnter.current) : !stale(byPointer.current)),
  };
}

/* The card becoming its record. It folds from the card's height to the record's (the smooth spring; what was under it
   moves up with it, not at once) as its outline and surface fade, and the record's words pop in; with reduced motion,
   or once the window is resized, it is the record at once. A record that was never a card (loaded with the
   conversation) does not move, nor does a card whose height, overflow or clipping the app sets inline (those are the
   app's).
   The focus moves to the record when it was in the card as the record takes its place: read just before that commit, by
   the `watch` each card and record draws first (a button removed earlier, or the focus moved away, leaves it where it is) */
function useRecord(decided: boolean) {
  const root = useRef<HTMLDivElement>(null);
  /* the card's height as it asks (kept up to date as it resizes): where the fold starts */
  const tall = useRef(0);
  const stop = useRef<(() => void) | null>(null);
  const handoff = useRef(false);
  /* the last commit's: the one after it, if it turns the card into its record, removes the buttons */
  const was = useRef(decided);
  useIsoLayoutEffect(() => { was.current = decided; });
  const watch = <BeforeCommit take={() => {
    const el = root.current, at = el && decided && !was.current ? activeIn(el) : null;
    handoff.current = !!(el && at && el.contains(at) && at !== el);
  }} />;
  /* every commit while asking: the height it has (a fold reversed first gives its height back) */
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (decided || !el) return;
    stop.current?.();
    tall.current = el.getBoundingClientRect().height;
  });
  useIsoLayoutEffect(() => {
    const el = root.current;
    if (decided || !el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => { if (!stop.current) tall.current = el.getBoundingClientRect().height; });
    ro.observe(el);
    return () => ro.disconnect();
  }, [decided]);
  const first = useRef(true);
  useIsoLayoutEffect(() => {
    const el = root.current, mounting = first.current;
    first.current = false;
    if (!el || !decided) return;
    if (handoff.current) {
      handoff.current = false;
      const at = el.ownerDocument.activeElement;
      if (!at || at === el.ownerDocument.body) el.focus({ preventScroll: true });   /* unless something in this commit took it */
    }
    const own = el.style;
    if (mounting || !tall.current || prefersReducedMotion(el) || own.height || own.overflow || own.overflowX || own.overflowY || own.clipPath) return;
    const to = el.getBoundingClientRect().height, s = new Spring(tall.current, 'smooth', el);
    s.target = to;
    let set = '';
    /* what it wrote, as the browser keeps it (85.00px reads back as 85px) */
    const size = (h: number) => { own.height = `${Math.max(0, h).toFixed(2)}px`; set = own.height; };
    own.overflow = 'hidden'; size(tall.current);
    const words = Array.from(el.children).map((c) => animate(c, [{ opacity: 0, transform: 'scale(0.96)' }, { opacity: 1, transform: 'none' }], 'pop'));
    const win = el.ownerDocument.defaultView;
    /* gives back only what it wrote (an app's style set meanwhile stays) */
    const end = () => {
      halt(); win?.removeEventListener('resize', end); for (const a of words) a.finish();
      if (own.height === set) own.removeProperty('height');
      if (own.overflow === 'hidden') own.removeProperty('overflow');
      stop.current = null;
    };
    const halt = loop((dt) => {
      if (prefersReducedMotion(el)) { end(); return false; }
      s.step(dt);
      size(s.value);
      if (!s.settled) return;
      end();
      return false;
    });
    /* a new width changes the record's height: the fold ends where the record now is */
    win?.addEventListener('resize', end);
    stop.current = end;
  }, [decided]);
  useIsoLayoutEffect(() => () => stop.current?.(), []);
  return [root, watch] as const;
}

/* the card's head while it waits: the mark (waiting, running while the answer is sent), the title after its arrival
   word (heard, not shown), and how long it has waited (a timer, not announced) */
function Head({ id, needed, neededLang, title, askedAt, clockOffset, locale, pending }: { id: string; needed: string; neededLang?: string; title: ReactNode; askedAt?: number; clockOffset?: number; locale: string; pending?: boolean }) {
  return (
    <div className="sg-request__head">
      <StatusDot status={pending ? 'running' : 'waiting'} />
      <span id={`${id}-t`} className="sg-request__title"><span className="sg-visually-hidden" lang={neededLang}>{needed}:</span>{' '}{title}</span>
      {usable(askedAt) && <ElapsedClock className="sg-request__time" startedAt={askedAt} offset={clockOffset} locale={locale} />}
    </div>
  );
}

/* the error under the buttons, said once when it appears: a description added to the button that keeps the focus is not
   reliably read, so a press that fails would pass in silence. One element is both the alert and the description, so a
   reader going through the card meets the words once. It is in the document from the start (an alert mounted with its
   words is not said everywhere), empty and out of the layout until there is an error; a retry empties it, so a second
   failure is said again */
const Failure = ({ id, error }: { id: string; error?: string }) => (
  <p id={`${id}-e`} role="alert" className={error ? 'sg-request__error' : 'sg-visually-hidden'}>
    {error && <><ErrorIcon className="sg-request__alert" aria-hidden="true" />{error}</>}
  </p>
);

/* the record's two parts: drawn apart by a mark, heard apart by a pause */
const Apart = ({ mark }: { mark: string }) => <><span className="sg-visually-hidden">, </span><span className="sg-request__sep" aria-hidden="true">{mark}</span></>;

type ApprovalBase = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'title'> & {
  /** what the agent will do, in a few words ("Push to main"): the card's title and, once decided, the record's */
  title: string;
  /** more about what the agent will do, under the title; none when left out */
  description?: string;
  /** what it will do it with: the command or the arguments (a CodeBlock, a KeyValueList), under the description */
  children?: ReactNode;
  /** what an "always" grant covers, as the app words it ("git push in this repository"): the button reads "Always
      allow" with it, in full, and an "always" record names it. Left out or blank, the card offers only Allow once and
      Deny */
  alwaysScope?: string;
  /** when the agent asked, in Unix epoch milliseconds: the card's clock counts from it (no clock when left out) */
  askedAt?: number;
  /** the server's clock minus this device's, in milliseconds (default 0), for an `askedAt` from the server */
  clockOffset?: number;
  /** the app is sending the decision: the status dot turns to running, the pressed button spins, and no button acts
      until it is cleared */
  pending?: boolean;
  /** why the decision could not be sent, under the buttons (which stay, for a retry); not shown while `pending`, and
      none when left out or blank */
  error?: string;
  /** words of its own over the locale's built-in ones (each key left out keeps the built-in word) */
  labels?: { needed?: string; once?: string; always?: (scope: string) => string; deny?: string; decided?: Partial<Record<ApprovalDecision, string>>; decidedAlways?: (scope: string) => string };
  /** the locale of the built-in words and of the clock (default: the theme's, else 'en-US') */
  locale?: string;
};
export type ApprovalRequestProps = ApprovalBase & (
  | {
    /** the decision, once made (from `onDecide`, or loaded with the conversation): the card is then its record. Left
        out, the card asks */
    decision?: undefined;
    /** called with the decision when a button is pressed; the app sends it and gives it back as `decision` (required
        while the card asks) */
    onDecide: (decision: ApprovalDecision) => void;
  }
  | { decision: ApprovalDecision; onDecide?: (decision: ApprovalDecision) => void }
);

/** Asks the user before an agent acts: shows what it will do and with what, offers Allow once, Always allow (when the
    app gives a scope) and Deny, and becomes a one-line record of the decision, left in the conversation. */
export const ApprovalRequest = /* @__PURE__ */ forwardRef<HTMLDivElement, ApprovalRequestProps>(function ApprovalRequest(
  { title, description, children, alwaysScope, askedAt, clockOffset, decision, onDecide, pending, error, labels = {}, locale, className, ...rest }, ref,
) {
  const loc = useLocaleOf(locale), builtIn = wordsLocale(loc);
  const words = useMessages(loc).agent.approval;
  const id = useStableId('sg-request');
  const [root, watch] = useRecord(decision !== undefined);
  /* the button last pressed, which spins while the decision is sent */
  const [pressed, setPressed] = useState<ApprovalDecision | null>(null);
  /* an app's word (its `labels`, or the theme's `messages`) is in the page's language; a built-in one in builtIn's */
  const lang = (own: unknown, key: string, section: object = words) => (own !== undefined || isSupplied(section, key) ? undefined : builtIn);
  const scope = alwaysScope?.trim() ? alwaysScope : undefined;
  const failure = !pending && error?.trim() ? error : undefined;
  const body = useRef<HTMLDivElement>(null);
  const once = labels.once ?? words.once, always = decision === undefined && scope && (labels.always ?? words.always)(scope), deny = labels.deny ?? words.deny;
  const hand = usePress(JSON.stringify([title, description, scope, once, always, deny, !!pending]), body);

  const forwarded = useMergedRefs(root, ref);
  if (decision !== undefined) {
    const own = decision === 'always' && scope ? labels.decidedAlways : labels.decided?.[decision];
    const verdict = decision === 'always' && scope ? (labels.decidedAlways ?? words.decidedAlways)(scope) : labels.decided?.[decision] ?? words.decided[decision];
    return (
      <div ref={forwarded} className={cx('sg-request', 'sg-request--record', className)} data-decision={decision} tabIndex={-1}
        role="group" aria-labelledby={`${id}-v ${id}-s`} {...rest}>
        {watch}
        <StatusDot status={decision === 'deny' ? 'skipped' : 'done'} />
        <span id={`${id}-v`} className="sg-request__verdict" lang={decision === 'always' && scope ? lang(own, 'decidedAlways') : lang(own, decision, words.decided)}>{verdict}</span>
        <span className="sg-request__subject"><Apart mark="·" /><span id={`${id}-s`}>{title}</span></span>
      </div>
    );
  }
  const act = (d: ApprovalDecision) => ({
    loading: pending && pressed === d,
    /* held while the decision is sent: focusable, said to be unavailable, pressing does nothing */
    'aria-disabled': pending || undefined,
    ...hand.on,
    onClick: (e: MouseEvent) => { if (hand.holds(e) && !pending) { setPressed(d); onDecide?.(d); } },
    'aria-describedby': failure ? `${id}-e` : undefined,
  });
  return (
    <div ref={forwarded} className={cx('sg-request', className)} role="group" aria-labelledby={`${id}-t`}
      aria-busy={pending || undefined} {...rest}>
      {watch}
      <Head id={id} needed={labels.needed ?? words.needed} neededLang={lang(labels.needed, 'needed')} title={title} askedAt={askedAt} clockOffset={clockOffset} locale={loc} pending={pending} />
      {description && <p className="sg-request__desc">{description}</p>}
      {children !== undefined && children !== null && children !== false && <div ref={body} className="sg-request__body">{children}</div>}
      <div className="sg-request__actions">
        <Button variant="filled" lang={lang(labels.once, 'once')} {...act('once')}>{once}</Button>
        {scope && <Button variant="tinted" lang={lang(labels.always, 'always')} {...act('always')}>{always}</Button>}
        <Button variant="plain" lang={lang(labels.deny, 'deny')} {...act('deny')}>{deny}</Button>
      </div>
      <Failure id={id} error={failure} />
    </div>
  );
});

type QuestionBase = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** what the agent asks ("Which branch should I push to?"): the card's title and, once answered, the record's */
  question: string;
  /** suggested answers, as buttons that answer at once (blank and repeated ones are ignored); none when left out */
  suggestions?: readonly string[];
  /** when the agent asked, in Unix epoch milliseconds: the card's clock counts from it (no clock when left out) */
  askedAt?: number;
  /** the server's clock minus this device's, in milliseconds (default 0), for an `askedAt` from the server */
  clockOffset?: number;
  /** the app is sending the response: the status dot turns to running, the pressed button (Send, for Enter) spins, and
      no response can be sent until it is cleared (the field keeps its text, read-only) */
  pending?: boolean;
  /** why the response could not be sent, under the buttons (the field and the buttons stay, for a retry); not shown
      while `pending`, and none when left out or blank */
  error?: string;
  /** words of its own over the locale's built-in ones (each key left out keeps the built-in word) */
  labels?: { needed?: string; answer?: string; send?: string; skip?: string; skipped?: string };
  /** the locale of the built-in words and of the clock (default: the theme's, else 'en-US') */
  locale?: string;
};
export type QuestionRequestProps = QuestionBase & (
  | {
    /** the response, once given (from `onRespond`, or loaded with the conversation): the card is then its record. Left
        out, the card asks */
    response?: undefined;
    /** called with the response (required while the card asks): a suggestion pressed, the field's text sent (Send, or
        Enter; Shift+Enter adds a line; nothing is sent while an IME is composing or when the text is blank), or Skip.
        The app sends it and gives it back as `response` */
    onRespond: (response: QuestionResponse) => void;
  }
  | { response: QuestionResponse; onRespond?: (response: QuestionResponse) => void }
);

/** An agent's question to the user: suggested answers as buttons, an answer of their own, or Skip, and a one-line
    record of the question and the response left in the conversation. */
export const QuestionRequest = /* @__PURE__ */ forwardRef<HTMLDivElement, QuestionRequestProps>(function QuestionRequest(
  { question, suggestions, askedAt, clockOffset, response, onRespond, pending, error, labels = {}, locale, className, ...rest }, ref,
) {
  const loc = useLocaleOf(locale), builtIn = wordsLocale(loc);
  const all = useMessages(loc), words = all.agent.question;
  const id = useStableId('sg-request');
  const [root, watch] = useRecord(response !== undefined);
  const [text, setText] = useState('');
  /* what was last pressed (a suggestion by its text, Send, Skip), which spins while the response is sent */
  const [pressed, setPressed] = useState<string | null>(null);
  /* an IME composing: its keys and its provisional text are its own. A Send pressed meanwhile sends once the text is
     committed */
  const composing = useRef(false), later = useRef<{ timer?: ReturnType<typeof setTimeout> } | null>(null);
  const drop = () => { clearTimeout(later.current?.timer); later.current = null; };
  /* the Enter held down and what its press did: repeats of one that sent, that an IME took or that did nothing do
     nothing until it is released; repeats of one that added a line add lines */
  const held = useRef<'send' | 'ime' | 'none' | 'line' | null>(null);
  /* an app's word (its `labels`, or the theme's `messages`) is in the page's language; a built-in one in builtIn's */
  const lang = (own: unknown, key: string, section: object = words) => (own !== undefined || isSupplied(section, key) ? undefined : builtIn);
  const failure = !pending && error?.trim() ? error : undefined;
  /* the Send of the latest commit, for one put off until an IME commits (#498): `sendNow` is set further down, past the
     early return of an answered question, and published in the commit */
  const latest = useRef<() => void>(() => {});
  let sendNow: () => void = () => {};
  useInsertionEffect(() => { latest.current = sendNow; });
  /* a Send put off until an IME commits is dropped once the question is answered, another or gone (hidden too),
     or another answer is being sent. The field
     goes with an answer, and what was being composed in it */
  const answered = response !== undefined;
  useIsoLayoutEffect(() => drop, [question, answered, !!pending]);
  useIsoLayoutEffect(() => { if (answered) composing.current = false; }, [answered]);
  const sendWord = labels.send ?? all.composer.send, skipWord = labels.skip ?? words.skip;
  const hand = usePress(JSON.stringify([question, sendWord, skipWord, !!pending]));

  const forwarded = useMergedRefs(root, ref);
  if (response !== undefined) {
    const skipped = response.kind === 'skip';
    return (
      <div ref={forwarded} className={cx('sg-request', 'sg-request--record', className)} data-response={response.kind} tabIndex={-1}
        role="group" aria-labelledby={`${id}-q ${id}-a`} {...rest}>
        {watch}
        <StatusDot status={skipped ? 'skipped' : 'done'} />
        <span id={`${id}-q`} className="sg-request__question">{question}</span>
        <span className="sg-request__answer"><Apart mark="→" /><span id={`${id}-a`} lang={skipped ? lang(labels.skipped, 'skipped') : undefined}>{skipped ? labels.skipped ?? words.skipped : response.text}</span></span>
      </div>
    );
  }
  /* every way to answer: none while sending, and never a blank answer */
  const respond = (r: QuestionResponse, by: string) => {
    if (pending || (r.kind === 'answer' && !r.text.trim())) return;
    drop();   /* a Send put off gives way to this answer, itself included */
    setPressed(by); onRespond?.(r);
  };
  const send = () => {
    if (pending) return;
    if (composing.current) { later.current ??= {}; return; }
    respond({ kind: 'answer', text }, 'send');
  };
  sendNow = send;
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    /* an IME may report its Enter as Process */
    const enter = e.key === 'Enter' || (e.key === 'Process' && e.code === 'Enter');
    if (!enter) return;
    if (e.repeat) {
      /* a repeat sends nothing: of a press here, it does what the press did; of a press made elsewhere (the focus moved
         here while it was held), nothing */
      if (held.current === null) held.current = 'none';
      if (held.current !== 'line') e.preventDefault();
      return;
    }
    if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229 || e.key === 'Process') { held.current = 'ime'; return; }
    if (e.shiftKey) { held.current = 'line'; return; }
    if (e.altKey || e.ctrlKey || e.metaKey || e.getModifierState?.('AltGraph')) { held.current = 'none'; return; }
    e.preventDefault();
    held.current = 'send';
    send();
  };
  const ime = {
    onCompositionStart: () => { drop(); composing.current = true; },
    onCompositionEnd: (_: CompositionEvent<HTMLTextAreaElement>) => {
      composing.current = false;
      /* the committed text reaches the field with the input event after this one */
      const put = later.current;
      if (put && put.timer === undefined) put.timer = setTimeout(() => { later.current = null; latest.current(); });
    },
    onKeyUp: (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' || e.code === 'Enter') held.current = null; },
  };
  const act = (by: string, does: () => void) => ({
    loading: pending && pressed === by,
    'aria-disabled': pending || undefined,
    'aria-describedby': failure ? `${id}-e` : undefined,
    ...hand.on,
    onClick: (e: MouseEvent) => { if (hand.holds(e)) does(); },
  });
  /* each offered once, kept by its text (a reordered list keeps the pressed button, and its focus) */
  const offered = [...new Set((suggestions ?? []).filter((s) => s.trim()))];
  return (
    <div ref={forwarded} className={cx('sg-request', className)} role="group" aria-labelledby={`${id}-t`}
      aria-busy={pending || undefined} {...rest}>
      {watch}
      <Head id={id} needed={labels.needed ?? words.needed} neededLang={lang(labels.needed, 'needed')} title={question} askedAt={askedAt} clockOffset={clockOffset} locale={loc} pending={pending} />
      {offered.length > 0 && (
        <div className="sg-request__suggestions">
          {offered.map((s) => (
            <Button key={s} variant="tinted" size="sm" {...act(`a:${s}`, () => respond({ kind: 'answer', text: s }, `a:${s}`))}>{s}</Button>
          ))}
        </div>
      )}
      <TextField multiline minRows={1} maxRows={6} label={<span lang={lang(labels.answer, 'answer')}>{labels.answer ?? words.answer}</span>}
        value={text} onChange={(e) => setText(e.currentTarget.value)} onKeyDown={onKeyDown} {...ime} readOnly={pending}
        aria-describedby={failure ? `${id}-h ${id}-e` : `${id}-h`} fieldClassName="sg-request__field" />
      <span id={`${id}-h`} hidden lang={lang(undefined, 'hintEnter', all.composer)}>{all.composer.hintEnter}</span>
      <div className="sg-request__actions">
        <Button variant="filled" lang={lang(labels.send, 'send', all.composer)} {...act('send', send)} disabled={!text.trim()}>{sendWord}</Button>
        <Button variant="plain" lang={lang(labels.skip, 'skip')} {...act('skip', () => respond({ kind: 'skip' }, 'skip'))}>{skipWord}</Button>
      </div>
      <Failure id={id} error={failure} />
    </div>
  );
});
