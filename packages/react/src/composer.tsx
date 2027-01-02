/* Composer (#16): the message input of a conversation. An in-flow card (a surface with a hairline, as CodeBlock
   and KeyValueList): a ledge above it, the composer's notice area (why it cannot send, the app's note on its
   attachments, how much of their limit they use), the app's attachments in a tray, the
   multi-line TextField that grows with its text (one row to eight by default), and a row under it with an Attach
   button at the start, the app's controls (`leading`, `trailing`; one line that scrolls sideways, or wraps) and one
   button at the inline end that sends, shows that a send is going, stops the answer, or shows that it is stopping.
   `layout="inline"` puts them on one line with the field.
   That button is the same element in every state: its name and glyph change in the same render (no travelling icon),
   and it stays focusable while it cannot be used (aria-disabled, guarded), so the keyboard keeps its place when it
   turns from Send to Stop, to Stopping and back. Enter sends and Shift+Enter adds a line (`sendKey="mod+enter"`: Ctrl
   or Command with Enter sends, Enter adds a line); nothing is sent while an IME is composing. When the app cannot send
   (`blockedReason`), the reason is shown on the ledge and read as Send's and the field's description. The composer announces nothing: the conversation (StreamStatus, the messages) does. Files are the app's: the tray shows
   what it renders, and pasted or dropped files are handed to `onFiles` (a drop with its DataTransfer, for the folders
   in it). */
import {
  Children, Component, Fragment, forwardRef, isValidElement, memo, useEffect, useMemo, useRef, useState,
  type AriaAttributes, type ChangeEvent, type ClipboardEvent, type CompositionEvent, type CSSProperties, type DragEvent, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type TextareaHTMLAttributes,
} from 'react';
import { createOverflowStrip, easing, glide, motionFor, prefersReducedMotion, springTiming, timing, type OverflowStrip, activeIn } from '@satin-glass/core';
import { ComposerSlot, type ComposerPlug } from './composer-slot';
import type { ComposerToken } from './composer-tokens';
import { cx, mergeRefs, useIsoLayoutEffect, useLatest, useStableId } from './utils';
import { Button, IconButton } from './button';
import { Spinner } from './spinner';
import { TextField, type TextAreaFieldProps } from './textfield';
import { isSupplied, useLocaleOf, useMessages } from './messages';
import { languageOf } from './words';
import { formatBytes, numberFormat } from './number-format';
import { useTheme } from './foundation';
import { anchorsPanelIn } from './overlay-hooks';
import { play } from './waapi';

type ComposerWords = {
  field?: string; send?: string; stop?: string; sending?: string; answering?: string; stopping?: string; attach?: string;
  hintEnter?: string; hintMod?: string; empty?: string; group?: string; attachments?: string; limit?: string;
  limitOver?: string; limitOverNotice?: string;
};

export type ComposerProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'defaultValue' | 'rows' | 'children'> & {
  /** the draft (controlled): the app clears it after a send. Use with `onChange` (the textarea's own change event:
      `e.currentTarget.value`) */
  value?: string;
  /** the starting draft when uncontrolled; the composer empties it after each send (a send is an undo boundary: Undo
      does not bring a sent draft back) */
  defaultValue?: string;
  /** called when the person asks to send (the send key, or the Send button) with the draft exactly as typed, spaces and
      line breaks included. Only when there is something to send: text that is not only spaces, or
      `hasSendableAttachments`. An uncontrolled draft is emptied once it returns (not if it throws); its return value
      means nothing, and a promise is not waited for. `tokens` are the items picked from `suggestions` that
      remain in the draft, with their ids and positions in the text (`[]` when there are none) */
  onSend: (text: string, tokens: ComposerToken[]) => void;
  /** commands and mentions: a `<ComposerSuggestions>`, which opens a list when a character such as "/" or "@" is typed.
      An export of its own, so an app without it does not load the list */
  suggestions?: ReactNode;
  /** which key sends from the field: 'enter' (default), Enter sends and Shift+Enter adds a line; 'mod+enter', Ctrl+Enter
      or Command+Enter sends and Enter adds a line. Never while an IME is composing, and the same on touch screens */
  sendKey?: 'enter' | 'mod+enter';
  /** 'idle' (default): the button sends; 'sending': the app is handing a message off, so the button shows that and
      cannot be used; 'streaming': an answer is coming, and the button stops it (with `onStop`; without one it says
      "Answering" and cannot be used); 'stopping': Stop was pressed and the app is waiting for the answer to end, so
      the button says "Stopping", shows that it is busy and cannot be used (it calls neither `onStop` nor `onSend`);
      set it when Stop is pressed and go back to 'idle' when the request settles. The draft stays editable in every
      state; to stop edits while a turn runs but keep Stop, set `readOnly` with 'streaming' and `onStop` (`disabled`
      disables Stop too), and say why with `blockedReason` (a placeholder shows only while the draft is empty) */
  status?: 'idle' | 'sending' | 'streaming' | 'stopping';
  /** called when the Stop button is pressed while `status` is 'streaming' (Enter in the field never stops); not while
      it is 'stopping' */
  onStop?: () => void;
  /** why the app cannot send now (the chosen configuration cannot run, files still uploading, offline, attachments
      over the limit): shown first on the ledge above the card (the composer's notice area, the card's top edge over
      it), and read as the field's description and Send's; the button stays focusable but does not send. Stop is not
      affected, nor described by it. The ledge sits outside the card's box; the card reserves room for it with its top
      margin, measured (until then, on the server and before hydration, the ledge takes the same room inside the card's
      flow). In a flex or grid column, as a chat screen lays the composer out, nothing moves when it is measured; in
      block flow the margin collapses with a margin above it. A top margin the app sets on the card inline (`style`)
      replaces the room at rest; a card that clips its overflow hides the ledge */
  blockedReason?: string;
  /** the app's attachments (AttachmentCard), in a tray above the field: one row of 240 px cards in reading order that
      scrolls sideways when they do not fit, its ends faded where more wait; a card appended to a tray already shown is
      brought into view (unless the keyboard is on another card). The composer never reads, counts or clears them */
  attachments?: ReactNode;
  /** the app's words about its attachments that the composer cannot show itself (what they take of the context, how
      long they take to read), only when the tray is shown — not their count (the cards and the tray's faded end say
      there are more), nor their size against a limit (`attachmentsLimit`). Shown on the ledge above the card, after
      the reason (at the line's end where both fit, on a line of their own from the text start where not) and before
      the limit. Pass its parts as an array (`['Uses 12% of the context', 'About 2 min to read']`), shown with " · "
      between them, or a string or another node as one part; a long one wraps. Static text, not announced; it describes the tray when the
      tray is a Tab stop. Left out, blank or an empty array, nothing */
  attachmentsSummary?: ReactNode;
  /** the app's limit on attachments, shown on the ledge above the card (the composer's notice area) while `used` is
      above 0 (with nothing attached there is nothing to say): how much of the limit is used, in whole bytes (default;
      written as AttachmentCard writes sizes, "16.4 MB / 20 MB", with more digits where two different sizes would read
      the same) or whole files ("3 / 10 files"), and a short bar; after the reason and the summary. Neutral up to the
      limit; past it in the danger colour, after words that say so: "Over the attachment limit" with no `blockedReason`,
      "Over the limit" beside one (the reason may be about something else). A meter for a screen reader,
      named "Attachment limit", its amount in words, adding "limit reached" or "over the limit" at or past it; not
      announced. It only shows the limit: keeping to it is up to the app, which may compress, split or refuse (block Send
      with `blockedReason`, saying why). Left out, or with a `used` or `max` that is not a whole number, a `used`
      below 0 or a `max` not above 0, nothing */
  attachmentsLimit?: { used: number; max: number; unit?: 'bytes' | 'files' };
  /** at least one attachment is ready to send, so an empty draft can be sent with it (default false); a queued file
      that uploads on send counts */
  hasSendableAttachments?: boolean;
  /** shows an Attach files button (a paperclip), called when it is pressed: open the app's picker. It is at the start
      of the scrolling row, after `leading` in a wrapping row and on one line. For a menu of its own ("Choose files",
      "Choose folder"), leave this out and put the app's IconButton first in `leading` as the menu's anchor, with
      aria-haspopup="menu" and aria-expanded */
  onAttach?: () => void;
  /** takes files pasted into the field or dropped on the composer, in order, once per paste or drop; a drop outline
      shows while files are dragged over it. Text pasted or dropped is left to the field (with files and text on the
      clipboard together, the files come here and the text goes in). A paste of plain text and HTML whose only files
      are images is a text paste, and its images do not come here: Excel, PowerPoint and OneNote put a picture of the
      copied text beside it (to take such a picture anyway, read the clipboard in `onPaste`). A drop also passes its `dataTransfer`, during the
      drop event: to walk a dropped folder and keep relative paths, take each item's entry
      (`item.webkitGetAsEntry()`) before the first `await` (the browser empties `items` once the event is over), then
      walk the entries as long as needed. When `files` is empty but an item has kind `'file'`, it is called with an empty
      `files` (so a handler must accept `[]`): read what it can from the entries, which may be `null`. A drop with
      neither is left to the browser. Tell a folder by its entry (`isDirectory`), not by its size (a file can be empty) */
  onFiles?: (files: File[], source: 'paste' | 'drop', dataTransfer?: DataTransfer) => void;
  /** the app's controls (a configuration chip, a model picker). In the scrolling row under the field (the default),
      after Attach and before `trailing`; in a wrapping row (`controlsOverflow="wrap"`) and on one line
      (`layout="inline"`), before Attach. A Chip or Button placed here directly takes the row's height (40 px, 48 px
      where the pointer is coarse) */
  leading?: ReactNode;
  /** the app's controls after `leading` and Attach, before the send button (on one line: after the field); a Chip or
      Button placed here directly takes the row's height */
  trailing?: ReactNode;
  /** how the controls sit: 'stacked' (default), the field with the row of controls under it; 'inline', one line:
      `leading` and Attach, the field, `trailing` and Send, the buttons centred on the field's last line as it grows.
      Where the field would be narrower than ten of its characters (a narrow screen, many controls), it is stacked.
      The field and Send stay the same elements when it switches (the draft, the selection and the focus stay); the
      app's controls and Attach are mounted again in their new places, so the switch waits while one of them has
      the focus or a menu open, and state an uncontrolled control of the app's keeps is lost */
  layout?: 'stacked' | 'inline';
  /** in the stacked layout, when the app's controls do not fit on one line: 'scroll' pins Attach at the start and
      Send at the end while `leading` and `trailing` between them scroll sideways, their ends faded where more wait;
      'wrap' lays out `leading`, Attach and `trailing` across further lines, with Send at the end of the last.
      Default: the nearest ThemeProvider's `composerControlsOverflow`, else 'scroll' */
  controlsOverflow?: 'scroll' | 'wrap';
  /** a visible label above the field, tied to it with htmlFor (a number is shown as text; an empty or blank string, or
      a boolean, counts as none); without one, or an `aria-label` / `aria-labelledby` (both are passed on), the field
      is named "Message" */
  label?: ReactNode;
  /** shown while the draft is empty (default: with no visible `label`, the built-in "Type a message", in every
      `status` and while the field is disabled or read-only; with a `label`, none). An empty string shows none. It is
      not the field's name */
  placeholder?: string;
  /** the fewest lines the field shows; it grows a line at a time as the text wraps (default 1) */
  minRows?: number;
  /** the most lines it grows to; past them the text scrolls inside the field (default 8) */
  maxRows?: number;
  /** words of its own, over the locale's: the field's name, the button's names ("Send", "Stop answering", "Sending",
      "Answering", "Stopping"), the Attach button's, the shortcut hints read with the field, the description of an
      empty draft's button, the row's group name, the name of the attachment tray (given when it scrolls), the name of
      the attachment limit, and the words shown past it: `limitOverNotice` with no `blockedReason` ("Over the
      attachment limit"), `limitOver` beside one ("Over the limit") */
  labels?: ComposerWords;
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
  /** class names for the composer's card (the other attributes go to the field) */
  className?: string;
  /** inline styles for the composer's card */
  style?: CSSProperties;
};

/* ---- glyphs (decorative): an arrow pointing up (it stays upright right to left), a square, a paperclip ---- */
const SendGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.25} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M12 19V5.5M6 11l6-6 6 6" />
  </svg>
);
const StopGlyph = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" /></svg>
);
const AttachGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M19.5 11.5l-7.6 7.6a4.75 4.75 0 0 1-6.7-6.7l8-8a3.2 3.2 0 0 1 4.5 4.5l-8 8a1.6 1.6 0 0 1-2.3-2.3l7.4-7.4" />
  </svg>
);

/* the field, rendered again only when its own props change (or the uncontrolled draft does, or the card's class and
   style, which can size the field's text: a line height set on the card): a conversation that
   renders the composer for every streamed word leaves the field alone, so where the browser cannot size it itself its
   hidden twin is not measured again for nothing. Its callbacks are stable (they read the composer's latest ones) */
const ComposerField = /* @__PURE__ */ memo(/* @__PURE__ */ forwardRef<HTMLTextAreaElement, Omit<TextAreaFieldProps, 'multiline'> & { draft: string; card: string }>(function ComposerField({ draft: _draft, card: _card, ...props }, ref) {
  return <TextField ref={ref} multiline {...props} />;
}));

/* the field on one line at least this many of its characters wide */
const MIN_FIELD = 10;
/* the summary's parts: an array's items (the blank ones left out), with a " · " between them; anything else is one
   part */
const isPart = (x: ReactNode) => x != null && typeof x !== 'boolean' && (typeof x !== 'string' || x.trim() !== '');
const summaryList = (s: ReactNode): ReactNode[] => (Array.isArray(s) ? s.filter(isPart) : isPart(s) ? [s] : []);
const summaryParts = (parts: ReactNode[]): ReactNode => parts.map((part, i) => (
  <Fragment key={i}>{i > 0 && <span className="sg-composer__summary-sep">{' \u00b7 '}</span>}<span className="sg-composer__summary-part">{part}</span></Fragment>
));

/* the physical Enter keys: an IME may report the key as "Process" (keyCode 229), its code is still Enter */
const isEnter = (e: KeyboardEvent) => e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';

/* a drag that carries files (text and links carry none) */
const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/* Runs `run` just before React commits a change to the cards it watches (their keys: an added, removed or moved card,
   or all of them gone with the tray, which it stays around), while the page still shows them, so the tray reads where they are drawn now (getSnapshotBeforeUpdate is the one
   hook React calls before it changes the DOM). Renders the cards as they are. */
const keysOf = (n: ReactNode): string => Children.toArray(n).map((c) => (!isValidElement(c) ? typeof c
  : c.type === Fragment ? `${String(c.key)}(${keysOf((c.props as { children?: ReactNode }).children)})` : String(c.key))).join('\u0000');
class BeforeCommit extends Component<{ run: { current: (() => void) | undefined }; watch: ReactNode; children: ReactNode }> {
  getSnapshotBeforeUpdate(prev: Readonly<{ watch: ReactNode }>) {
    if (keysOf(prev.watch) !== keysOf(this.props.watch)) this.props.run.current?.();
    return null;
  }
  componentDidUpdate() {}
  render() { return this.props.children; }
}

/** The message input of a conversation: a field that grows with its text, the app's controls and attachments, and
    one button that sends, or stops the answer while it streams. */
export const Composer = /* @__PURE__ */ forwardRef<HTMLTextAreaElement, ComposerProps>(function Composer(
  {
    value, defaultValue, onChange, onSend, suggestions, sendKey = 'enter', status: statusProp = 'idle', onStop, blockedReason,
    attachments, attachmentsSummary, attachmentsLimit, hasSendableAttachments = false,
    onAttach, onFiles, leading, trailing, layout: layoutProp, controlsOverflow: controlsOverflowProp, label, placeholder, minRows = 1, maxRows = 8, labels = {}, locale: localeProp, className, style,
    disabled = false, readOnly = false, onKeyDown, onKeyUp, onBlur, onPaste, onCompositionStart, onCompositionEnd,
    'aria-describedby': describedBy, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, ...rest
  }, ref,
) {
  const locale = useLocaleOf(localeProp);
  const w = useMessages(locale).composer;
  const word = (k: keyof ComposerWords) => labels[k] ?? w[k];
  /* the built-in words' language, on every word taken from the catalogue, whatever the page around says (a Korean page
     with no theme gets the default English words, marked English): the locale's, or English for a language the words
     are not written in. Never on an app's own `labels` (in its language), the draft or the app's controls */
  const sub = languageOf(locale), wordsLang = sub === 'ko' || sub === 'en' ? locale : 'en';
  /* a built-in word is marked with its language; an app's (its labels, or the theme's messages) takes the page's */
  const langOf = (k: keyof ComposerWords) => (labels[k] === undefined && !isSupplied(w, k) ? wordsLang : undefined);
  const status = statusProp === 'sending' || statusProp === 'streaming' || statusProp === 'stopping' ? statusProp : 'idle';

  /* the draft as the composer knows it, for whether there is something to send; the field itself holds it while
     uncontrolled (so a form reset works). A send empties it by assignment, so a send is an undo boundary: Undo does not
     bring the sent draft back */
  const area = useRef<HTMLTextAreaElement>(null);
  const plug = useRef<ComposerPlug | null>(null);
  const [listAria, setListAria] = useState<AriaAttributes | null>(null);
  const [draft, setDraft] = useState(defaultValue ?? '');
  const text = value ?? draft;
  const hasContent = (t: string) => t.trim().length > 0 || hasSendableAttachments;
  /* a blank reason is no reason */
  const reason = blockedReason?.trim() ? blockedReason : undefined;
  const canSend = (t: string) => status === 'idle' && !disabled && !readOnly && !reason && hasContent(t);

  /* text the browser gave the field before React had it (Back, a restored form) is the draft, though no event told */
  useIsoLayoutEffect(() => { const el = area.current; if (el && value === undefined && el.value !== draft) setDraft(el.value); }, []);

  /* an IME composing: its keys and its provisional text are its own */
  const composing = useRef(false);
  /* a send asked for while a syllable is open (a tap on Send): one request, run once the text is committed, by the
     latest committed render (its props, its callback) and the field's text then. Any send that happens first consumes
     it; a new composition, a form reset or unmounting cancels it */
  const pending = useRef<{ timer?: ReturnType<typeof setTimeout> } | null>(null);
  const cancelPending = () => { if (pending.current?.timer !== undefined) clearTimeout(pending.current.timer); pending.current = null; };
  /* the Enter held down, and what its press did: only a fresh press sends. Repeats of one that sent, committed a
     syllable or did nothing do nothing until it is released (no second send, no line in the emptied draft, whatever
     modifiers are still held, whatever changed meanwhile); repeats of one that added a line add lines */
  const held = useRef<'send' | 'ime' | 'none' | 'line' | 'app' | null>(null);

  const send = () => {
    const el = area.current;
    if (!el) return;
    if (composing.current) { pending.current ??= {}; return; }
    cancelPending();
    const now = el.value;
    /* (a fieldset round it disables the field too, and only the element says so) */
    if (!canSend(now) || barred()) return;
    /* a form reset not followed yet: the text may read the same and mean another person */
    onSend(now, (value === undefined && resetDone() ? null : plug.current?.tokens()) ?? []);
    /* after a normal return only: a throw keeps the draft */
    if (value === undefined) { el.value = ''; setDraft(''); }
  };
  /* this render's send, once committed: what a pending request runs */
  const latestSend = useRef(send);
  useIsoLayoutEffect(() => { latestSend.current = send; });
  useEffect(() => cancelPending, []);

  /* a form reset puts the default back without an input event, and so without React knowing. Resets are heard as they
     start (capture: an app that stops the event's propagation cannot hide one) and kept until the task they ran in is
     over, when it is known whether each was cancelled. If any was not, a send asked for while composing is dropped
     (it would send the restored text), and React's record of the value is brought up to the field's value as it now
     is, by writing it through the field's own property (React watches it; nothing is dispatched), so the next edit is
     a change again even if it types what was there before; the draft follows. Two resets in one task end the same.
     They are heard on the field's own root (its shadow root, else the document): a reset does not leave a shadow
     root. The listener moves with the field when its root changes, at the next commit (DOM that an app moves without
     React is not followed: React does not support that either) */
  const resets = useRef<Event[]>([]);
  const resetDone = () => resets.current.some((e) => !e.defaultPrevented);
  const controlled = useLatest(value !== undefined);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const resetListener = useRef<((e: Event) => void) | null>(null);
  const followReset = (el: HTMLTextAreaElement, edited = false) => {
    const done = resetDone();
    clearTimeout(resetTimer.current); resets.current = [];
    if (!done) return;
    cancelPending();
    if (area.current !== el || controlled.current) return;
    const now = el.value;
    if (!edited) el.value = now;
    plug.current?.reset(edited);
    setDraft(now);
  };
  if (!resetListener.current) {
    resetListener.current = (e: Event) => {
      const el = area.current;
      if (!el || e.target !== el.form) return;
      resets.current.push(e);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(followReset, 0, el);
    };
  }
  /* an edit that comes before that: the reset is followed first, so that the edit is one of the text it put back. With no
     word before the edit (`edited`), the field already has the edit's text, which the edit itself tells React of */
  const catchUp = useRef((edited?: boolean) => { /* (a reset still being heard has put nothing back yet) */ if (resets.current.length && area.current && resets.current.every((e) => e.eventPhase === 0)) followReset(area.current, edited); }).current;
  const resetRoot = useRef<Node | null>(null);
  useIsoLayoutEffect(() => {
    const root = area.current?.getRootNode() ?? null;
    if (root === resetRoot.current) return;
    resetRoot.current?.removeEventListener('reset', resetListener.current!, true);
    root?.addEventListener('reset', resetListener.current!, true);
    resetRoot.current = root;
  });
  useEffect(() => () => {
    resetRoot.current?.removeEventListener('reset', resetListener.current!, true);
    resetRoot.current = null;
    clearTimeout(resetTimer.current); resets.current = [];
  }, []);

  /* the app's key handler first; then the rest by the latest committed render (the app may have committed a block in
     its handler, with flushSync) */
  const keyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    onKeyDown?.(e);
    latest.current.afterKeyDown(e);
  };
  const afterKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const ime = composing.current || e.nativeEvent.isComposing || e.keyCode === 229;
    if (!ime && !e.defaultPrevented && plug.current?.keyDown(e)) { if (isEnter(e)) held.current = 'none'; return; }
    if (!isEnter(e)) return;
    /* the IME's Enter (it commits; its key may be "Process"): its event is left to the IME, the press remembered */
    if (ime) { if (!e.repeat || held.current === null) held.current = 'ime'; return; }
    if (e.key !== 'Enter') return;
    if (e.repeat) {
      /* never a send; lines go on only after a press that added one */
      if (held.current !== 'line' && held.current !== 'app') e.preventDefault();
      return;
    }
    if (e.defaultPrevented) { held.current = 'app'; return; }
    held.current = 'line';
    /* AltGr (Level 3 shift, reported apart from Ctrl and Alt on some systems) makes neither chord */
    const altGr = typeof e.nativeEvent.getModifierState === 'function' && e.nativeEvent.getModifierState('AltGraph');
    const plain = !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey && !altGr;
    const isSend = sendKey === 'mod+enter' ? e.ctrlKey !== e.metaKey && !e.shiftKey && !e.altKey && !altGr : plain;
    if (!isSend) return;
    const now = e.currentTarget.value;
    if (canSend(now)) { e.preventDefault(); held.current = 'send'; send(); return; }
    /* Enter cannot send now: in a draft with text it adds a line (the draft stays editable while an answer streams);
       in a blank one it does nothing (Shift+Enter still adds a line) */
    if (sendKey === 'enter' && !now.trim()) { e.preventDefault(); held.current = 'none'; }
  };
  const keyUp = (e: KeyboardEvent<HTMLTextAreaElement>) => { onKeyUp?.(e); if (isEnter(e)) held.current = null; };

  /* ---- files: pasted into the field, dropped on the composer ---- */
  const takesFiles = Boolean(onFiles) && !disabled;
  /* a fieldset round it disables the field, not the card that files are dropped on */
  const barred = () => !!area.current?.matches(':disabled');
  const paste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    onPaste?.(e);
    if (e.defaultPrevented || !takesFiles || barred()) return;
    const files = Array.from(e.clipboardData?.files ?? []);
    if (!files.length) return;
    const types = Array.from(e.clipboardData.types);
    /* text copied from Excel, PowerPoint or OneNote comes with a picture of itself: plain text, HTML and nothing but
       images. That is a text paste, and the picture is not a file the user meant to attach. (With plain text that is
       empty there is nothing to paste but the picture, so it is attached. An image copied from a
       browser has HTML but no plain text; a file copied from a file manager has no HTML) */
    if (types.includes('text/html') && types.includes('text/plain') && e.clipboardData.getData('text/plain').trim() && files.every((f) => f.type.startsWith('image/'))) return;
    /* with text beside the files, the text goes in as the browser pastes it */
    if (!types.includes('text/plain')) e.preventDefault();
    onFiles!(files, 'paste');
  };
  /* a file drag over the card, counted through its children whether or not files are taken now, so the outline
     shows as soon as they are (taking files turned on while a file is already over it) */
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const endDrag = () => { depth.current = 0; setOver(false); };
  /* a drag cancelled or dropped elsewhere can leave without a dragleave here */
  useEffect(() => {
    if (!over) return;
    document.addEventListener('drop', endDrag, true); document.addEventListener('dragend', endDrag, true);
    return () => { document.removeEventListener('drop', endDrag, true); document.removeEventListener('dragend', endDrag, true); };
  }, [over]);
  const drag = {
    onDragEnter: (e: DragEvent<HTMLDivElement>) => { if (!carriesFiles(e) || barred()) return; depth.current++; setOver(true); if (takesFiles) e.preventDefault(); },
    onDragOver: (e: DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(e)) return;
      if (barred()) { endDrag(); return; }
      if (!over) { depth.current = Math.max(depth.current, 1); setOver(true); }
      if (takesFiles) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
    },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => { if (!carriesFiles(e)) return; if (--depth.current <= 0) endDrag(); },
    onDrop: (e: DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(e)) return;
      endDrag();
      /* a drop something inside has handled (a control in a slot, the app's own onDrop on the field) is its own */
      if (!takesFiles || barred() || e.defaultPrevented) return;
      const files = Array.from(e.dataTransfer.files);
      /* an empty files list with file-kind items still goes to the app, which may read the entries; with neither,
         nothing is taken, and the drop is left to the browser */
      if (!files.length && !Array.from(e.dataTransfer.items ?? []).some((i) => i.kind === 'file')) return;
      e.preventDefault();
      /* now, in the drop event: its DataTransfer is readable only until the event is over */
      onFiles!(files, 'drop', e.dataTransfer);
    },
  };

  /* ---- the attachment tray: one row of cards that scrolls sideways (core's overflow strip: the ends fade where more
     cards wait, and a mouse wheel scrolls it). When it scrolls it is a named stop in the Tab order, so it can be
     scrolled from the keyboard (Safari scrolls no area that holds nothing focusable) ---- */
  const hasTray = attachments != null && attachments !== false;
  const hasTrayNow = useRef(hasTray); hasTrayNow.current = hasTray;
  const beforeCommit = useRef<(() => void) | undefined>(undefined);   /* the tray's measure, run by BeforeCommit */   /* read by the tray's cleanup: gone, or the composer unmounting */
  /* the summary, with the tray only; a blank string or a boolean is none */
  const parts = summaryList(attachmentsSummary);
  const hasSummary = hasTray && parts.length > 0;
  /* ---- the notice area: the ledge above the card holds what the app tells about sending — why it cannot (the
     reason), how much of its limit the attachments use (shown once something is attached: with nothing attached there
     is nothing to say), and its own note about them (the summary) ---- */
  const limitValid = !!attachmentsLimit && Number.isInteger(attachmentsLimit.used) && Number.isInteger(attachmentsLimit.max) && attachmentsLimit.used >= 0 && attachmentsLimit.max > 0;
  const limitShown = limitValid && attachmentsLimit!.used > 0;
  const hasNotice = !!reason || limitShown || hasSummary;
  const trayRef = useRef<HTMLDivElement>(null), listRef = useRef<HTMLDivElement>(null), strip = useRef<OverflowStrip | null>(null);
  const [trayScrolls, setTrayScrolls] = useState(false);
  /* a tray that stops scrolling while it has the focus keeps its stop until the focus leaves (so the keyboard keeps its
     place) */
  const [trayFocus, setTrayFocus] = useState(false);
  /* the composer is on the page (set after its first effects): a tray that appears later shows its last card */
  const shown = useRef(false);
  useEffect(() => {
    const t = trayRef.current, l = listRef.current;
    if (!hasTray || !t || !l) { setTrayScrolls(false); setTrayFocus(false); return; }
    const s = strip.current = createOverflowStrip(t, () => Array.from(l.children) as HTMLElement[]);
    /* read after layout, as the observer reports: a card added or removed (the list is as wide as its cards) or the
       tray resized */
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { setTrayScrolls(t.scrollWidth > t.clientWidth); s.refresh(); measure(); }) : null;
    ro?.observe(t); ro?.observe(l);
    /* the cards as they are in the page, not as React children (a fragment or a component of the app's renders
       several): when one is added at the end it is brought into view, clear of the fade (the app adds files there);
       the first and last are watched again whenever the list changes */
    /* a card the keyboard is on keeps its place: a reveal elsewhere would carry its focus ring out of sight */
    const focusIn = () => { const a = (l.getRootNode() as Document | ShadowRoot).activeElement; return !!a && a !== l && l.contains(a); };
    /* the focus on a card that goes (its remove button pressed, by keyboard or pointer) is not dropped on the page: it
       moves to the same control of the card that takes its place (the next one still there, in the order the cards
       had), else of the one before, else to the text field when the tray goes (#312). `held`: the control and its card,
       by identity; let go when the focus leaves for somewhere else (a blur to the page is told from a removal once
       the task is over: a removal is handled in it) */
    let held: { el: HTMLElement; card: Element } | null = null, order: Element[] = Array.from(l.children);
    const STOP = 'a[href], button, input, select, textarea, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';
    /* not `instanceof HTMLElement`: a composer portalled into another frame has that frame's elements */
    const stops = (c: Element) => [c, ...Array.from(c.querySelectorAll(STOP))].filter((e): e is HTMLElement => typeof (e as HTMLElement).focus === 'function' && e.matches(STOP) && e.getAttribute('tabindex') !== '-1' && !e.matches(':disabled'));
    const actionOf = (e: Element) => e.getAttribute('data-sg-action') ?? (e.matches('.sg-attachment__main--action') ? 'open' : null);
    const cardOf = (e: Node | null) => { let c = e as Element | null; while (c && c.parentElement !== l) c = c.parentElement; return c; };
    const onIn = (e: globalThis.FocusEvent) => { const c = cardOf(e.target as Node); held = c ? { el: e.target as HTMLElement, card: c } : null; };
    const onOut = (e: globalThis.FocusEvent) => {
      const to = e.relatedTarget as Node | null, el = e.target;
      if (to) { if (!l.contains(to)) held = null; return; }
      /* this record only: one made since (the control focused again) is kept */
      const rec = held;
      setTimeout(() => { if (rec && held === rec && rec.el === el && rec.el.isConnected && lost()) held = null; }, 0);
    };
    const lost = () => { const a = l.ownerDocument.activeElement; return !a || a === l.ownerDocument.body; };
    const take = (e: HTMLElement | null | undefined) => { if (!e) return false; e.focus(); return (e.getRootNode() as Document | ShadowRoot).activeElement === e; };
    const handOff = () => {
      if (!held || !lost()) return;
      const { el, card } = held;
      if (el.isConnected && l.contains(el) && take(el)) return;   /* moved (a keyed reorder): back to it */
      const was = stops(card), fromEnd = Math.max(0, was.length - 1 - was.indexOf(el)), at = order.indexOf(card), act = actionOf(el);
      const there = (c: Element) => c.parentElement === l;
      /* its own card first, when it is still there (the control moved, then refused the focus) */
      const next = [card, ...order.slice(at + 1), ...order.slice(0, Math.max(0, at)).reverse()].filter(there);
      /* the same control: an AttachmentCard's by what it does (Open, Cancel, Retry, Remove: a card with Retry has one
         more), an app's by its place from the end; else any that takes the focus (one hidden, inert or disabled does
         not) */
      for (const c of next) {
        const all = stops(c), same = act ? all.find((e) => actionOf(e) === act) : undefined;
        if (all.length && ((same && take(same)) || take(all[Math.max(0, all.length - 1 - fromEnd)]) || all.some(take))) return;
      }
      take(area.current);
    };
    l.addEventListener('focusin', onIn); l.addEventListener('focusout', onOut);
    /* a control focused before these listeners (autoFocus, a focus moved in the same commit) */
    { const a = (l.getRootNode() as Document | ShadowRoot).activeElement, c = a && cardOf(a); if (a && c) held = { el: a as HTMLElement, card: c }; }
    /* a card removed: the cards slide to their new places from where they were drawn (smooth, the return to place;
       none under reduced motion), and the card fades where it was, a copy drawn in the composer over the place it
       left (#302). The slide is the personality's smooth response without its overshoot (as the charts' morph): past
       its place a card would run into the one before it, 8 px away. Geometry in the tray's own pixels (a scaled
       sheet draws them smaller): `place`, each card's position in the tray's scrolled frame without its slide, as
       last laid out, and the tray's box in the composer's frame (the last card's copy is placed by it once the tray
       has gone) */
    const place = new Map<Element, { x: number; y: number; w: number; h: number }>(), slides = new Map<Element, { a: Animation; dx: number; batch: number }>(), ghosts = new Set<HTMLElement>();
    let batch = 0, scroll = t.scrollLeft, tray = { x: 0, y: 0, w: 0, h: 0 }, trayAt = { left: 0, top: 0, k: 1 }, hostAt = { left: 0, top: 0 };
    const scaleOf = (r: DOMRect) => (t.offsetWidth && r.width ? r.width / t.offsetWidth : 1);
    /* a card's slide offset as drawn. In the page, its computed transform (read with its box: WebKit's animation
       progress can run ahead of the style the page was drawn with, 1-2 px mid-slide). A removed card has no computed
       style: it is where a card that started sliding with it is, in proportion (the same timing), the nearest such
       card in the order first (the one its copy stands beside: WebKit on Linux gives cards on one slide offsets a step
       of about 1 px apart at the same moment, so a copy placed by a card further off can stand that far from its
       neighbour), else its animation's progress */
    /* read once per card while the places are taken (settle): WebKit's progress moves on between two reads in one task,
       and a copy placed by its neighbour's offset must match the one that neighbour starts its new slide from */
    let readOnce: Map<Element, number> | null = null;
    const txOf = (c: Element) => {
      const v = readOnce?.get(c);
      if (v !== undefined) return v;
      const m = /^matrix\(([^)]+)\)$/.exec(getComputedStyle(c).transform), x = m ? Number(m[1].split(',')[4]) || 0 : 0;
      readOnce?.set(c, x);
      return x;
    };
    const slideOf = (c: Element) => {
      const s = slides.get(c);
      if (!s) return 0;
      if (c.isConnected) return txOf(c);
      const same = (a: Animation, b: Animation) => { const x = a.effect?.getTiming(), y = b.effect?.getTiming(); return !!x && !!y && x.duration === y.duration && x.easing === y.easing; };
      const at = order.indexOf(c), far = (o: Element) => (at < 0 || order.indexOf(o) < 0 ? Infinity : Math.abs(order.indexOf(o) - at));
      const mates = Array.from(slides).filter(([o, v]) => o !== c && o.parentNode === l && v.batch === s.batch && v.dx && same(v.a, s.a)).sort(([a], [b]) => far(a) - far(b));
      if (mates.length) { const [o, v] = mates[0]; return s.dx * (txOf(o) / v.dx); }
      const p = s.a.effect?.getComputedTiming().progress;
      return typeof p === 'number' ? s.dx * (1 - p) : 0;
    };
    const measure = () => {
      const host = cardRef.current, tr = t.getBoundingClientRect(), k = scaleOf(tr);
      place.clear(); scroll = t.scrollLeft; order = Array.from(l.children);
      for (const c of order) { const r = c.getBoundingClientRect(); place.set(c, { x: (r.left - tr.left) / k + scroll - slideOf(c), y: (r.top - tr.top) / k, w: r.width / k, h: r.height / k }); }
      if (host) { const hr = host.getBoundingClientRect(); tray = { x: (tr.left - hr.left) / k - host.clientLeft + host.scrollLeft, y: (tr.top - hr.top) / k - host.clientTop + host.scrollTop, w: t.clientWidth, h: t.clientHeight }; }
      /* and on the page, for a composer that moves as the tray goes (a ComposerDock keeps its bottom: its top comes down) */
      const v = l.ownerDocument.defaultView, sx = v?.scrollX ?? 0, sy = v?.scrollY ?? 0;
      trayAt = { left: tr.left + sx, top: tr.top + sy, k };
      if (host) { const hr = host.getBoundingClientRect(); hostAt = { left: hr.left + sx, top: hr.top + sy }; }
    };
    const onScroll = () => { scroll = t.scrollLeft; };
    /* the tray itself a Tab stop (it scrolls) with the focus: a tray cleared then hands it to the field too. A blur
       while the tray is still there lets go (the next task, as for the cards) */
    let trayHeld = false;
    const onTrayIn = (e: globalThis.FocusEvent) => { trayHeld = e.target === t; };
    const onTrayOut = (e: globalThis.FocusEvent) => { if (e.target === t) setTimeout(() => { if (t.isConnected && !t.contains((t.getRootNode() as Document | ShadowRoot).activeElement)) trayHeld = false; }, 0); };
    t.addEventListener('focusin', onTrayIn); t.addEventListener('focusout', onTrayOut);
    t.addEventListener('scroll', onScroll, { passive: true });
    const protos = new Map<string, object>(), doc = l.ownerDocument, EMBED = 'iframe, object, embed, video, audio, frame';
    const custom = (e: Element) => {
      if (e.namespaceURI !== 'http://www.w3.org/1999/xhtml') return false;
      if (e.localName.includes('-')) return true;
      let p = protos.get(e.localName);
      if (!p) protos.set(e.localName, p = Object.getPrototypeOf(doc.createElement(e.localName)) as object);
      return Object.getPrototypeOf(e) !== p;
    };
    const fadeAway = (g: Element, vx: number) => {
      const host = cardRef.current, was = place.get(g);
      if (!host || !host.isConnected || !was || typeof (g as HTMLElement).animate !== 'function') return;
      /* no copy of a card holding custom elements, autonomous or customised built-ins (<button is>): a copy would
         connect them again, running the app's own code. One is told by its prototype, not its name */
      if ([g, ...Array.from(g.querySelectorAll('*'))].some(custom)) return;
      /* nor of one embedding a page or media: a copy would load it again */
      if (g.matches(EMBED) || g.querySelector(EMBED)) return;
      const ghost = g.cloneNode(true) as HTMLElement;
      ghost.setAttribute('aria-hidden', 'true'); ghost.setAttribute('inert', ''); ghost.removeAttribute('id');
      ghost.querySelectorAll('[id]').forEach((e) => e.removeAttribute('id'));
      /* out of any form: a control in the copy neither adds a value nor holds up a submit. Its form is an id no element
         in its tree has */
      const root = host.getRootNode() as Document | ShadowRoot;
      let none = 'sg-composer-gone';
      while (root.getElementById?.(none)) none += '-';
      /* and nameless, so a copied radio joins no group outside a form (one checked would uncheck the app's own) */
      for (const f of [ghost, ...Array.from(ghost.querySelectorAll('*'))]) if (f.matches('input, select, textarea, button, fieldset, output, object')) { f.setAttribute('form', none); f.removeAttribute('name'); }
      /* as it was drawn in the tray: its corners, its box (frozen: the composer is not the tray), its place, clipped
         to the tray's view */
      Object.assign(ghost.style, {
        position: 'absolute', margin: '0', pointerEvents: 'none', transform: 'none', boxSizing: 'border-box',
        left: `${tray.x + vx}px`, top: `${tray.y + was.y}px`, width: `${was.w}px`, height: `${was.h}px`, minWidth: '0', maxWidth: 'none', maxInlineSize: 'none',
        clipPath: `inset(${Math.max(0, -was.y)}px ${Math.max(0, vx + was.w - tray.w)}px ${Math.max(0, was.y + was.h - tray.h)}px ${Math.max(0, -vx)}px)`,
      });
      ghost.style.setProperty('--_radius', 'var(--_sg-composer-inner)');
      /* first in the composer, so the cards sliding into its place are drawn over it, not under a fading copy */
      host.insertBefore(ghost, host.firstChild); ghosts.add(ghost);
      const a = play(ghost, [{ opacity: 1 }, { opacity: 0 }], { duration: timing.leave, easing: easing.exit, fill: 'forwards' });
      const drop = () => { ghost.remove(); ghosts.delete(ghost); };
      a.finished.then(drop, drop);
    };
    /* the composer moved since the positions were read (a ComposerDock keeps its bottom: a taller card or the whole tray
       gone brings its top down): the tray's old place in the composer as it stands now, and copies still fading moved
       back by as much */
    const rebase = () => {
      const host = cardRef.current, v = l.ownerDocument.defaultView;
      if (!host) return;
      const hr = host.getBoundingClientRect(), k = trayAt.k, sx = v?.scrollX ?? 0, sy = v?.scrollY ?? 0;
      tray = { ...tray, x: (trayAt.left - sx - hr.left) / k - host.clientLeft + host.scrollLeft, y: (trayAt.top - sy - hr.top) / k - host.clientTop + host.scrollTop };
      const dx = (hr.left + sx - hostAt.left) / k, dy = (hr.top + sy - hostAt.top) / k;
      if (dx || dy) for (const g of ghosts) { g.style.left = `${parseFloat(g.style.left) - dx}px`; g.style.top = `${parseFloat(g.style.top) - dy}px`; }
      hostAt = { left: hr.left + sx, top: hr.top + sy };
    };
    const settle = (gone: Element[]) => {
      const still = prefersReducedMotion(l);
      rebase();
      /* where everything was drawn, read before any slide is cancelled; then the slides cancelled together, so the new
         places (the scroll clamped at the tray's end included) are read with none of them */
      const drawn = new Map<Element, number>();
      readOnce = new Map();
      try { for (const c of [...Array.from(l.children), ...gone]) { const was = place.get(c); if (was) drawn.set(c, was.x - scroll + slideOf(c)); } }
      finally { readOnce = null; }
      for (const v of slides.values()) v.a.cancel();
      slides.clear();
      batch++;
      for (const g of gone) { const vx = drawn.get(g); if (vx !== undefined) fadeAway(g, vx); }
      if (still) return;
      const tr = t.getBoundingClientRect(), k = scaleOf(tr);
      const now = Array.from(l.children).map((c) => [c, (c.getBoundingClientRect().left - tr.left) / k] as const);
      for (const [c, x] of now) {
        const from = drawn.get(c);
        if (from === undefined || typeof (c as HTMLElement).animate !== 'function') continue;   /* a card added in the same change */
        const dx = from - x;
        if (Math.abs(dx) < 0.5) continue;
        const a = play(c, [{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { ...springTiming({ response: motionFor(c).smooth.response, damping: 1 }, c), fill: 'backwards' });
        slides.set(c, { a, dx, batch });
        a.finished.then(() => { if (slides.get(c)?.a === a) slides.delete(c); }, () => {});
      }
    };
    const onRecords = (records: MutationRecord[]) => {
      /* a change BeforeCommit did not see (cards an app's own component holds, its keys the same): the tray's place on
         the page read now (it is where it was, unless the change itself moved the composer) */
      if (!fresh && t.isConnected) {
        const v = l.ownerDocument.defaultView, sx = v?.scrollX ?? 0, sy = v?.scrollY ?? 0, tr = t.getBoundingClientRect(), host = cardRef.current;
        trayAt = { left: tr.left + sx, top: tr.top + sy, k: scaleOf(tr) };
        if (host) { const hr = host.getBoundingClientRect(); hostAt = { left: hr.left + sx, top: hr.top + sy }; }
      }
      fresh = false;
      s.refresh();
      /* removed, not moved (a keyed reorder puts it back in the same change) */
      const gone = records.flatMap((r) => Array.from(r.removedNodes)).filter((n): n is Element => n.nodeType === 1 && n.parentNode !== l);
      /* the focus first, while the cards are at their new places, not yet sliding: the tray brings the focused card
         into view by where it ends, not where its slide starts */
      if (records.some((r) => r.removedNodes.length)) handOff();
      if (gone.length) settle(gone);
      measure();
      /* a card moved (removed and inserted again in one change, as a keyed reorder does) is not a new one */
      const removed = new Set(records.flatMap((r) => Array.from(r.removedNodes)));
      const added = records.flatMap((r) => Array.from(r.addedNodes)).filter((n) => !removed.has(n) && n.parentNode === l);
      const last = l.lastElementChild as HTMLElement | null;
      if (last && added.includes(last) && !focusIn()) s.reveal(last);
    };
    const mo = typeof MutationObserver === 'function' ? new MutationObserver(onRecords) : null;
    /* read again just before React commits a new set of cards (BeforeCommit): an ancestor scrolled, or the page moved,
       since the last layout change moves the tray without resizing anything. A change React committed earlier in the
       same task, not yet seen by the observer, is handled first, with the places and order it was made from */
    let fresh = false;
    const before = () => { const r = mo?.takeRecords(); if (r?.length) onRecords(r); measure(); fresh = true; };
    beforeCommit.current = before;
    /* a tray that appears once the composer is on the page (files dropped on an empty one) shows its last card; one
       rendered with the composer starts at the beginning */
    if (shown.current && !focusIn()) s.reveal(l.lastElementChild as HTMLElement | null, false);
    measure();
    mo?.observe(l, { childList: true });
    return () => {
      ro?.disconnect(); mo?.disconnect(); s.destroy(); strip.current = null;
      l.removeEventListener('focusin', onIn); l.removeEventListener('focusout', onOut); t.removeEventListener('scroll', onScroll);
      t.removeEventListener('focusin', onTrayIn); t.removeEventListener('focusout', onTrayOut);
      if (beforeCommit.current === before) beforeCommit.current = undefined;
      /* the tray gone with the composer still there (its last card removed): that card fades where it was, and the
         focus that was on it goes to the text field. A composer going takes its copies with it */
      const gone = !hasTrayNow.current;
      const drawn = new Map(Array.from(l.children).map((c) => [c, (place.get(c)?.x ?? 0) - scroll + slideOf(c)] as const));
      for (const v of slides.values()) v.a.cancel();
      if (gone) {
        rebase();
        for (const [c, vx] of drawn) fadeAway(c, vx);
        if ((held || trayHeld) && lost()) take(area.current);
      }
      else for (const g of ghosts) g.remove();
    };
  }, [hasTray]);
  useEffect(() => { shown.current = true; }, []);
  /* the tray focused (or the row of controls, when it is a stop itself): the arrow keys move it an item at a time, Home
     and End to its ends. WebKit does not scroll a
     focused element sideways from the keyboard at all, and the others move it 40 px a press; the left and right
     arrows move it left and right in either direction, Home and End to the start and the end */
  const stripKey = (e: KeyboardEvent<HTMLDivElement>, list: HTMLElement | null) => {
    const t = e.currentTarget;
    if (e.target !== t || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.scrollWidth <= t.clientWidth) return;
    /* an item and the gap after it (the composer's inset), both read from the layout */
    const first = list && Array.from(list.children).find((c) => !(c as HTMLElement).hidden && c.getClientRects().length > 0);
    const step = (first ? first.getBoundingClientRect().width : 240) + (list ? parseFloat(getComputedStyle(list).columnGap) || 0 : 0);
    /* through core's glide, as the wheel: presses in quick succession add up, eased (at once with reduced motion). Its
       positions are logical, from 0 at the start towards the end, so right to left the right arrow goes back */
    const g = glide(t), at = g.aim(), right = getComputedStyle(t).direction === 'rtl' ? -step : step;
    const to = e.key === 'ArrowRight' ? at + right : e.key === 'ArrowLeft' ? at - right
      : e.key === 'Home' ? 0 : e.key === 'End' ? t.scrollWidth - t.clientWidth : null;
    if (to === null) return;
    e.preventDefault();
    g.by(to - at);
  };
  const trayKey = (e: KeyboardEvent<HTMLDivElement>) => stripKey(e, listRef.current);


  /* ---- the layout: the option, else stacked; the controls' overflow: the option, the nearest theme's, else scroll.
     One line falls back to the stacked layout while the field would be narrower than ten of its characters (measured
     after hydration: the room the card leaves past its controls, which are the same controls at the same widths in
     either layout, so it does not flip back and forth; before that, CSS lets the end controls wrap under a field that
     would be narrower). The field and Send are the same elements in either layout; the app's controls and Attach are
     mounted again in their new places, so the switch waits while the focus is on one of them or a menu of theirs is
     open ---- */
  const theme = useTheme();
  const overflow: 'scroll' | 'wrap' = (controlsOverflowProp ?? theme.composerControlsOverflow) === 'wrap' ? 'wrap' : 'scroll';
  const wantsInline = layoutProp === 'inline';
  const [narrow, setNarrow] = useState(false);
  const inline = wantsInline && !narrow;
  const cardRef = useRef<HTMLDivElement>(null), bodyRef = useRef<HTMLDivElement>(null);
  const blankPress = useRef<{ x: number; y: number; slop: number; picked: string; mouse: boolean } | null>(null);
  useEffect(() => {
    const body = bodyRef.current;
    if (!wantsInline || !body) { setNarrow(false); return; }
    const fit = () => {
      if (!body.clientWidth) return;   /* not laid out (hidden): as it was */
      const field = body.querySelector<HTMLElement>(':scope > .sg-composer__field'), send = body.querySelector<HTMLElement>(':scope > .sg-composer__send');
      if (!field || !send) return;
      const gap = parseFloat(getComputedStyle(body).columnGap) || 0;
      const k = body.offsetWidth ? body.getBoundingClientRect().width / body.offsetWidth || 1 : 1;
      /* an item's width with its margins (an element) or its text's (bare text in a slot, a flex item of its own), in
         layout pixels; hidden ones (the split marker) and blank text take no room */
      const range = body.ownerDocument.createRange();
      const outer = (x: Node) => {
        if (!(x instanceof Element)) { range.selectNodeContents(x); return Array.from(range.getClientRects()).reduce((n, r) => n + r.width, 0) / k; }
        const cs = getComputedStyle(x);
        return x.getBoundingClientRect().width / k + (parseFloat(cs.marginLeft) || 0) + (parseFloat(cs.marginRight) || 0);
      };
      const shown = (x: Node) => (x instanceof Element ? !(x as HTMLElement).hidden && x.getClientRects().length > 0 : x.nodeType === 3 && !!x.textContent?.trim());
      /* the app's start and end controls and Attach, wherever this layout put them (`leading` and `trailing` are
         split by a hidden marker where they share a parent) */
      const attach = body.querySelector('.sg-composer__attach');
      let lead: Node[], trail: Node[];
      const start = body.querySelector(':scope > .sg-composer__bar--start');
      if (start) { lead = Array.from(start.childNodes); trail = Array.from(body.querySelector(':scope > .sg-composer__bar--end')?.childNodes ?? []); }
      else {
        const box = body.querySelector('.sg-composer__controls-list') ?? body.querySelector(':scope > .sg-composer__bar');
        const all = Array.from(box?.childNodes ?? []), at = all.findIndex((x) => x instanceof Element && x.classList.contains('sg-composer__split'));
        lead = at < 0 ? all : all.slice(0, at); trail = at < 0 ? [] : all.slice(at + 1);
      }
      lead = lead.filter((x) => x !== attach && shown(x)); trail = trail.filter(shown);
      const run = (xs: Node[]) => (xs.length ? xs.reduce((n, x) => n + outer(x), 0) + gap * (xs.length - 1) : 0);
      /* one line: [leading, Attach] (the field meets Attach with no gap: its own room is the gap), the field, then
         [trailing] and Send, a gap between each. Send by its own box: its auto margin (the end of its line) is room,
         not its width */
      const head = attach ? [...lead, attach] : lead;
      const need = (head.length ? run(head) + (attach ? 0 : gap) : 0) + gap + (trail.length ? run(trail) + gap : 0) + send.getBoundingClientRect().width / k;
      /* ten of the field's characters: the same 10em the stylesheet keeps for it before this has measured */
      const min = MIN_FIELD * (parseFloat(getComputedStyle(field).fontSize) || 17);
      /* a control that would move (any but the field and Send), focused or with a panel of the library's open from it,
         or an expanded control of the app's, keeps its place until it is let go */
      const root = body.getRootNode() as Document | ShadowRoot, a = root.activeElement;
      const moving = (x: Element | null) => !!x && body.contains(x) && !field.contains(x) && !send.contains(x);
      const bars = Array.from(body.querySelectorAll(':scope > .sg-composer__bar'));
      const busy = moving(a) || bars.some((b) => anchorsPanelIn(b) || !!b.querySelector('[aria-expanded="true"]'));
      clearTimeout(again);
      /* deferred: looked at again shortly (a panel can close with nothing here to hear it) */
      if (busy) again = setTimeout(fit, 500);
      else setNarrow(body.clientWidth - need < min);
    };
    let again: ReturnType<typeof setTimeout> | undefined;
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    const watch = () => {
      if (!ro) return;
      ro.disconnect(); ro.observe(body);
      for (const b of body.querySelectorAll(':scope > .sg-composer__bar, .sg-composer__controls-list, :scope > .sg-composer__bar > *, .sg-composer__controls-list > *')) ro.observe(b);
    };
    watch();
    /* the controls rendered again (the layout changed, one added), or a menu closed: watched and measured again */
    const mo = typeof MutationObserver === 'function' ? new MutationObserver((records) => { if (records.some((r) => r.type === 'childList')) watch(); fit(); }) : null;
    mo?.observe(body, { childList: true, subtree: true, attributes: true, attributeFilter: ['aria-expanded'] });
    /* the focus let go of a control: measured again once it has landed */
    let t: ReturnType<typeof setTimeout> | undefined;
    const out = () => { clearTimeout(t); t = setTimeout(fit); };
    body.addEventListener('focusout', out);
    return () => { ro?.disconnect(); mo?.disconnect(); body.removeEventListener('focusout', out); clearTimeout(t); clearTimeout(again); };
  }, [wantsInline]);

  /* ---- the reason's ledge: above the card's box, so the card keeps its room as its top margin, as tall as the ledge
     shows (CSS: one line until measured). It comes out from behind the card's top edge as the room opens, one
     movement on the smooth spring: the room (the card's top margin) grows from none to the ledge's height while the
     ledge, clipped at the card's edge, slides up by as much, its opacity rising with it, so the card never jumps
     (in a dock the column grows upward with it). It goes back behind the card the same way, on a short ease-in
     (things leave without a spring), and is kept on the page until it has. New words while it shows change in
     place, the room easing to their height. Reduced motion: the room at once, a short fade. Shown with the first
     render (the server's, a hydration): no motion ---- */
  const ledgeRef = useRef<HTMLDivElement>(null);
  /* what the ledge shows while it goes: what it last said (drawn again without the ids its words were read by) */
  const lastLedge = useRef<{ reason?: string; parts: ReactNode[]; limit?: ComposerProps['attachmentsLimit'] }>({ parts: [] });
  const [ledgeLeaving, setLedgeLeaving] = useState(false);
  const [hadNotice, setHadNotice] = useState(hasNotice);
  /* nothing left to say this render: the ledge stays until it has gone back behind the card; something back stops that */
  if (hadNotice !== hasNotice) { setHadNotice(hasNotice); setLedgeLeaving(!hasNotice); }
  const ledgeShown = hasNotice || ledgeLeaving;
  const ledgeMounted = useRef(false);
  /* its words as last fitted: a new height eases only when what it says has changed since (the app said something
     else, whatever prop carried it). A height change of no one's doing (a web font arriving, the width wrapping the
     words again) is taken at once: motion answers what someone did. New words at the same height are taken as
     fitted when they render, so a later font or width change is not mistaken for them */
  const ledgeText = useRef<string | null>(null);
  useIsoLayoutEffect(() => {
    const p = ledgeRef.current;
    if (!p || !hasNotice || ledgeText.current === null) return;
    const t = p.textContent ?? '';
    if (t !== ledgeText.current && p.offsetHeight === ledgeH.current) ledgeText.current = t;
  });
  /* the ledge's height at rest, its running animations, and where it was when an animation was cut short */
  const ledgeH = useRef(0);
  /* the fitting below, for a render to call (null while no notice is shown) */
  const ledgeRefit = useRef<(() => void) | null>(null);
  const ledgeAnims = useRef<Animation[]>([]);
  const ledgeFrozen = useRef<{ room: number; d: number; op: number } | null>(null);
  /* where it is as painted: the room (the card's top margin), how far down behind the card, its opacity */
  const ledgePainted = (c: HTMLElement, p: HTMLElement) => {
    const cs = getComputedStyle(p), tf = cs.transform;
    return { room: parseFloat(getComputedStyle(c).marginTop) || 0, d: tf && tf !== 'none' ? new DOMMatrix(tf).m42 : 0, op: Number(cs.opacity) };
  };
  const ledgeStop = () => { for (const a of ledgeAnims.current) a.cancel(); ledgeAnims.current = []; };
  /* what of the ledge shows when it is `d` down behind the card: what is above the card's top edge and, below it,
     what is outside the card's rounded top corners (the corner cut-outs its fill reaches into), in the ledge's own
     box (w wide, h tall; the card's corner radius r). At d = 0 that is all of it, as at rest */
  const ledgeClip = (w: number, h: number, d: number, r: number) => {
    const y = (h - d).toFixed(2), yr = (h - d + r).toFixed(2);
    return `path('M -48 -48 L ${w + 48} -48 L ${w + 48} ${yr} L ${w} ${yr} A ${r} ${r} 0 0 0 ${w - r} ${y} L ${r} ${y} A ${r} ${r} 0 0 0 0 ${yr} L -48 ${yr} Z')`;
  };
  /* the ledge's keyframes for a movement, at its size now */
  type LedgeAt = { room: number; d: number; op: number };
  const ledgeKeys = useRef<[LedgeAt, LedgeAt] | null>(null);
  const ledgeFrames = (c: HTMLElement, p: HTMLElement, from: LedgeAt, to: LedgeAt) => {
    const w = p.offsetWidth, h = p.offsetHeight, r = parseFloat(getComputedStyle(c).borderTopLeftRadius) || 0;
    return [
      { transform: `translateY(${from.d}px)`, clipPath: ledgeClip(w, h, from.d, r), opacity: from.op },
      { transform: `translateY(${to.d}px)`, clipPath: ledgeClip(w, h, to.d, r), opacity: to.op },
    ];
  };
  /* one movement of the room and the ledge together, from `from` to `to`, on `t` (held at its end) */
  const ledgeMove = (c: HTMLElement, p: HTMLElement, from: LedgeAt, to: LedgeAt, t: KeyframeAnimationOptions) => {
    ledgeStop();
    const o = { ...t, fill: 'forwards' as const };
    ledgeKeys.current = [from, to];
    /* the floating shadow's layer is there in a dock only (its ::before has content) */
    const layer = getComputedStyle(c, '::before').content;
    ledgeAnims.current = [
      play(c, [{ marginTop: `${from.room}px` }, { marginTop: `${to.room}px` }], o),
      play(p, ledgeFrames(c, p, from, to), o),
      /* and how much of the ledge shows (what is above the card's edge, d down behind it; signed, read as 0 below 0, so
         a ledge brought back from wholly behind the card is followed, not led): the floating shadow's top,
         on the card's layer that casts it (::before), so nothing else restyles each frame. An animation of its own:
         WebKit drops a margin animated in the same keyframes as a custom property */
      ...(layer && layer !== 'none' && layer !== 'normal'
        ? [play(c, [{ '--_sg-composer-room': `${p.offsetHeight - from.d}px` }, { '--_sg-composer-room': `${p.offsetHeight - to.d}px` }], { ...o, pseudoElement: '::before' })]
        : []),
    ];
    return ledgeAnims.current;
  };
  /* the ledge resized sideways while it moves: its clip, drawn in pixels, is drawn again at the new width, on the
     same timing (a width change alone is not a movement) */
  const ledgeReclip = (c: HTMLElement, p: HTMLElement) => {
    const e = ledgeAnims.current[1]?.effect, k = ledgeKeys.current;
    if (k && e && 'setKeyframes' in e) (e as KeyframeEffect).setKeyframes(ledgeFrames(c, p, k[0], k[1]));
  };
  /* watches the ledge's width for that (and calls `also` on any resize) */
  const ledgeWidth = (c: HTMLElement, p: HTMLElement, also?: () => void) => {
    if (typeof ResizeObserver !== 'function') return () => {};
    let w = p.offsetWidth;
    const ro = new ResizeObserver(() => { if (p.offsetWidth !== w) { w = p.offsetWidth; ledgeReclip(c, p); } also?.(); });
    ro.observe(p);
    return () => ro.disconnect();
  };
  useIsoLayoutEffect(() => {
    const p = ledgeRef.current, c = cardRef.current;
    if (!c || !hasNotice || !p) return;
    const reduced = () => prefersReducedMotion(c);
    /* measured from here on: out of the card's flow, above it (the server's markup has it in the flow until now) */
    p.setAttribute('data-sg-fit', '');
    /* not laid out (hidden, or no layout at all): the CSS default stands */
    const fit = (first: boolean) => {
      const h = p.offsetHeight, old = ledgeH.current;
      if (!(h > 0) || h === old) return;
      const text = p.textContent ?? '', said = text !== ledgeText.current;
      ledgeText.current = text;
      /* where it starts: where a cut-short movement left it, else where it is painted (none for a new ledge) */
      const at = ledgeFrozen.current ?? (old ? ledgePainted(c, p) : { room: 0, d: h, op: 0 });
      ledgeFrozen.current = null;
      ledgeH.current = h;
      c.style.setProperty('--_sg-composer-ledge', `${h}px`);
      /* there with the first render (the server's, a hydration): still */
      if (first && !ledgeMounted.current) return;
      /* resized while shown with the same words: at once (a movement under way ends where it was going) */
      if (!first && !said) { ledgeStop(); return; }
      if (reduced()) {
        ledgeStop();
        if (at.op < 1) ledgeAnims.current = [play(p, [{ opacity: at.op }, { opacity: 1 }], { duration: timing.appear, easing: easing.settle })];
        return;
      }
      /* taller words while shown: it starts as far down as the room is short of it, so it never covers what is above */
      const run = ledgeMove(c, p, { ...at, d: Math.max(at.d, h - at.room) }, { room: h, d: 0, op: 1 }, springTiming('smooth', c));
      Promise.all(run.map((a) => a.finished)).then(() => { if (ledgeAnims.current === run) ledgeStop(); }, () => {});
    };
    fit(true);
    ledgeRefit.current = () => fit(false);
    const unwatch = ledgeWidth(c, p, () => fit(false));
    return () => { ledgeRefit.current = null; unwatch(); };
  }, [hasNotice]);
  /* new words the app rendered: fitted in the same commit, before paint. Left to the observer, the change reached the
     card's room (--_sg-composer-ledge, the margin above the card) from inside a ResizeObserver callback, after the
     observers of the dock around it had run for the frame: the browser holds their notice to the next frame and
     reports "ResizeObserver loop completed with undelivered notifications" (an upload finishing, its wait message
     going). The observer still answers what no render did (a web font, the width wrapping the words again) */
  useIsoLayoutEffect(() => {
    /* only when the words differ from those last fitted (ledgeText, which the effect above also keeps for new words at
       the same height): a render that leaves them (an upload's progress) reads no layout */
    const p = ledgeRef.current;
    if (!ledgeRefit.current || !p || (p.textContent ?? '') === ledgeText.current) return;
    ledgeRefit.current();
  });
  /* going: back behind the card as the room closes (an exit: a short ease-in), then off the page */
  useIsoLayoutEffect(() => {
    const p = ledgeRef.current, c = cardRef.current;
    if (!ledgeLeaving || !p || !c) return;
    const h = ledgeH.current;
    ledgeH.current = 0;
    /* gone: no room until the ledge is off the page (the stylesheet's one-line default would show for a frame) */
    let ended = false;
    const done = () => { ended = true; c.style.setProperty('--_sg-composer-ledge', '0px'); setLedgeLeaving(false); };
    /* nothing in it can be reached while it goes (the app's note may hold a link); the focus in it goes to the field
       first (its root's: the document's, or a shadow root's) */
    if (p.contains((p.getRootNode() as Document | ShadowRoot).activeElement)) area.current?.focus({ preventScroll: true });
    p.inert = true;
    if (!h) { done(); return () => { p.inert = false; }; }
    const reduced = prefersReducedMotion(c);
    let alive = true, hNow = h;
    /* from where it is to no room, the ledge as far down as it is tall, in `duration`; held at the end until the commit
       that takes the ledge off the page */
    const go = (from: LedgeAt, duration: number) => {
      const run = reduced
        ? (ledgeStop(), ledgeAnims.current = [play(p, [{ opacity: from.op }, { opacity: 0 }], { duration, easing: easing.exit, fill: 'forwards' })])
        : ledgeMove(c, p, { ...from, d: Math.max(from.d, hNow - from.room) }, { room: 0, d: hNow, op: 0 }, { duration, easing: easing.exit });
      Promise.all(run.map((a) => a.finished)).then(() => { if (alive && ledgeAnims.current === run) done(); }, () => {});
    };
    /* reduced motion: it fades where it is, then its room closes */
    const ends = performance.now() + (reduced ? timing.leave : timing.fold);
    go(ledgePainted(c, p), ends - performance.now());
    /* resized so that its words wrap again while it goes: it never stands above its room — the rest of the way from
       where it is, at its new height, by the same end; fading where it is, its room as tall as it is now */
    const unwatch = ledgeWidth(c, p, () => {
      const hh = p.offsetHeight;
      /* gone already (the room closed, the commit that takes it off the page to come): nothing to follow */
      if (ended || !(hh > 0) || hh === hNow) return;
      hNow = hh;
      if (reduced) { c.style.setProperty('--_sg-composer-ledge', `${hh}px`); return; }
      go(ledgePainted(c, p), Math.max(0, ends - performance.now()));
    });
    return () => {
      alive = false;
      p.inert = false;
      unwatch();
      /* a reason back before it has gone: it comes out again from where it is */
      if (p.isConnected) ledgeFrozen.current = ledgePainted(c, p);
      ledgeStop();
    };
  }, [ledgeLeaving]);
  useIsoLayoutEffect(() => { if (!ledgeShown) { cardRef.current?.style.removeProperty('--_sg-composer-ledge'); ledgeFrozen.current = null; } }, [ledgeShown]);
  useEffect(() => { ledgeMounted.current = true; return () => ledgeStop(); }, []);

  /* ---- the row of the app's controls (stacked, 'scroll'): between Attach and Send, one line that scrolls sideways as
     the tray does (core's overflow strip: the wheel, faded ends where more wait). What it brings into view, one
     measured scroll each time: a control that takes the focus (not one the focus comes back to from an overlay: a
     menu closed because its control was scrolled away leaves the row where it is); on a size change the control with
     the focus, else one whose menu or popup is open; a control appended at the end, unless the keyboard is on another
     one or a menu is open. A menu whose control is scrolled out of the row closes (useAnchored, asked by the row's
     data-sg-closes-anchored); the focus it gives back goes to the field, not to the control out of sight. A row that
     scrolls with nothing in it to focus is a Tab stop itself, as the tray, so it can be scrolled from the keyboard ---- */
  const rowShown = !inline && overflow === 'scroll';
  const rowRef = useRef<HTMLDivElement>(null), rowList = useRef<HTMLDivElement>(null), rowStrip = useRef<OverflowStrip | null>(null);
  /* the row's items: its children but hidden ones (the marker between `leading` and `trailing`, an app's) */
  const rowItems = (l: HTMLElement) => Array.from(l.children).filter((c) => !(c as HTMLElement).hidden) as HTMLElement[];
  useEffect(() => {
    const r = rowRef.current, l = rowList.current;
    if (!rowShown || !r || !l) return;
    const s = rowStrip.current = createOverflowStrip(r, () => rowItems(l));
    /* the control itself (a slot's wrapper can hold several, wider than the row), not the row's item */
    const focused = () => { const a = activeIn(l); return a instanceof HTMLElement && a !== l && l.contains(a) ? a : undefined; };
    const open = () => l.querySelector<HTMLElement>('[aria-expanded="true"]') ?? undefined;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { s.refresh(); s.reveal(focused() ?? open(), false); }) : null;
    ro?.observe(r); ro?.observe(l);
    const mo = typeof MutationObserver === 'function' ? new MutationObserver((records) => {
      s.refresh();
      const removed = new Set(records.flatMap((x) => Array.from(x.removedNodes)));
      const added = records.flatMap((x) => Array.from(x.addedNodes)).filter((n) => !removed.has(n) && n.parentNode === l);
      const items = rowItems(l), last = items[items.length - 1];
      if (last && added.includes(last) && !focused() && !open()) s.reveal(last);
    }) : null;
    mo?.observe(l, { childList: true });
    /* a panel closed because the row scrolled its control out of sight (useAnchored): the focus to the field, in
       view, not to the control; the row stays where it was scrolled */
    const out = (e: Event) => {
      const f = area.current;
      f?.focus({ preventScroll: true });
      /* claimed only once the focus is there (a disabled field takes none: the anchor gets it back) */
      if (f && (f.getRootNode() as Document | ShadowRoot).activeElement === f) e.preventDefault();
    };
    r.addEventListener('sg-anchor-out', out);
    return () => { ro?.disconnect(); mo?.disconnect(); s.destroy(); rowStrip.current = null; r.removeEventListener('sg-anchor-out', out); };
  }, [rowShown]);
  const [rowStop, setRowStop] = useState(false), [rowOver, setRowOver] = useState(false);
  useEffect(() => {
    const r = rowRef.current, l = rowList.current;
    if (!rowShown || !r || !l) { setRowStop(false); setRowOver(false); return; }
    /* something in it Tab stops on (a control, a link): not disabled, inert or hidden, and shown where the browser
       can tell (checkVisibility) */
    const any = () => Array.from(l.querySelectorAll<HTMLElement>('*')).some((x) => x.tabIndex >= 0 && !x.matches(':disabled') && !x.closest('[inert], [hidden]')
      && (typeof x.checkVisibility !== 'function' || x.checkVisibility({ visibilityProperty: true })));
    const fit = () => { const over = r.scrollWidth > r.clientWidth + 1; setRowOver(over); setRowStop(over && !any()); };
    fit();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
    ro?.observe(r); ro?.observe(l);
    /* a control disabled, hidden or taken out of the order without changing size */
    const mo = typeof MutationObserver === 'function' ? new MutationObserver(fit) : null;
    mo?.observe(l, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'tabindex', 'inert', 'hidden', 'href'] });
    return () => { ro?.disconnect(); mo?.disconnect(); };
  }, [rowShown]);
  const rowFocus = (e: FocusEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) return;
    const from = e.relatedTarget;
    /* given back by a menu or popover that closed (its control is in view, or the focus went to the field), or the
       window given the focus again: the row stays where it is */
    if (!from || (from instanceof Element && from.closest('.sg-portal'))) return;
    rowStrip.current?.reveal(e.target as HTMLElement);
  };

  /* ---- the one button ---- */
  /* 'stopping': Stop was pressed and the answer has not ended yet; nothing can be pressed, Stop again included */
  const kind = status === 'streaming' ? (onStop ? 'stop' : 'answering') : status === 'stopping' ? 'stopping' : status === 'sending' ? 'sending' : 'send';
  const usable = !disabled && (kind === 'stop' || (kind === 'send' && canSend(text)));
  const busy = kind === 'sending' || kind === 'answering' || kind === 'stopping';
  /* natively disabled only with the whole composer, and never while it has the focus (the focus would fall to the
     page): until it is left it says so with aria-disabled */
  const [buttonFocus, setButtonFocus] = useState(false);
  /* Space acts when it is released: what the button was, and whether it could be used, when Space went down. Released
     on another action, or on one that could not be used then, it does nothing (holding Space on Send never presses the
     Stop it turns into, nor a Send unblocked meanwhile). Tracked apart from Enter, which acts as it goes down; a held
     Enter acts once */
  const spacePress = useRef<{ kind: string; usable: boolean } | null>(null);
  const holdClick = useRef(false);
  /* a pointer press: what the button was, and whether it could be used, when it went down. Its click acts only on
     that action, still usable (a press on Stop released after the answer ended, when the button is Send, does
     nothing). A click with no press before it (the keyboard, assistive technology) is not affected */
  const pointerPress = useRef<{ kind: string; usable: boolean; id: number } | null>(null);
  const releasedOn = useRef<number | null>(null);
  /* stops hearing for the last press's release */
  const unhear = useRef<(() => void) | null>(null);
  useEffect(() => () => unhear.current?.(), []);
  const press = () => {
    if (!usable) return;
    if (kind === 'stop') onStop?.();
    else send();
  };

  const ids = {
    name: useStableId('sg-composer-name'), group: useStableId('sg-composer-group'), tray: useStableId('sg-composer-tray'),
    summary: useStableId('sg-composer-summary'), limit: useStableId('sg-composer-limit'),
    hint: useStableId('sg-composer-hint'), suggest: useStableId('sg-composer-suggest'), reason: useStableId('sg-composer-reason'), empty: useStableId('sg-composer-empty'),
  };
  /* an idle button with nothing to send says why, briefly; a blocked one reads the reason */
  const emptyNote = kind === 'send' && !disabled && !readOnly && !reason && !hasContent(text);
  const hintKey = sendKey === 'mod+enter' ? 'hintMod' : 'hintEnter';
  const fieldDescribed = [describedBy, ids.hint, suggestions && ids.suggest, reason && ids.reason].filter(Boolean).join(' ');
  /* the app's names when they say something (both passed on: the browser takes aria-labelledby when it resolves, else
     aria-label), a visible label (a number is text; a blank string or a boolean is none); else the built-in "Message",
     as text marked with its language */
  const shownLabel = typeof label === 'boolean' ? undefined : typeof label === 'number' ? String(label)
    : typeof label === 'string' ? (label.trim() ? label : undefined) : label ?? undefined;
  const appLabelledBy = ariaLabelledBy?.trim() ? ariaLabelledBy : undefined, appLabel = ariaLabel?.trim() ? ariaLabel : undefined;
  const builtInName = !appLabelledBy && !appLabel && shownLabel == null;

  /* the field's callbacks: stable, each calling this render's own */
  const own = {
    onChange: (e: ChangeEvent<HTMLTextAreaElement>) => { if (value === undefined) setDraft(e.currentTarget.value); onChange?.(e); plug.current?.changed(); },
    onKeyDown: keyDown, afterKeyDown, onKeyUp: keyUp,
    onBlur: (e: FocusEvent<HTMLTextAreaElement>) => { held.current = null; onBlur?.(e); },
    onPaste: paste,
    onCompositionStart: (e: CompositionEvent<HTMLTextAreaElement>) => { composing.current = true; cancelPending(); onCompositionStart?.(e); },
    onCompositionEnd: (e: CompositionEvent<HTMLTextAreaElement>) => {
      composing.current = false;
      onCompositionEnd?.(e);
      /* the committed text is in the field once the browser's own handling of the commit has run, and the app's
         answer to it (a new block, say) is committed by then */
      const req = pending.current;
      if (req && req.timer === undefined) req.timer = setTimeout(() => {
        if (pending.current !== req) return;
        pending.current = null;
        /* a form reset in the meantime (not cancelled) put other text in the field: not what was asked to be sent */
        if (resetDone()) return;
        latestSend.current();
      });
    },
  };
  /* published once committed: a render that is never committed (a suspended transition) must not reach the field */
  const latest = useRef(own);
  useIsoLayoutEffect(() => { latest.current = own; });
  const handlers = useMemo(() => ({
    onChange: (e: ChangeEvent<HTMLTextAreaElement>) => latest.current.onChange(e),
    onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => latest.current.onKeyDown(e),
    onKeyUp: (e: KeyboardEvent<HTMLTextAreaElement>) => latest.current.onKeyUp(e),
    onBlur: (e: FocusEvent<HTMLTextAreaElement>) => latest.current.onBlur(e),
    onPaste: (e: ClipboardEvent<HTMLTextAreaElement>) => latest.current.onPaste(e),
    onCompositionStart: (e: CompositionEvent<HTMLTextAreaElement>) => latest.current.onCompositionStart(e),
    onCompositionEnd: (e: CompositionEvent<HTMLTextAreaElement>) => latest.current.onCompositionEnd(e),
  }), []);
  const fieldRef = useMemo(() => mergeRefs(ref, area), [ref]);
  /* the card's class and style as one string: an inline style object that is new each render but the same is no
     change */
  const cardKey = `${className ?? ''}\u0000${style ? JSON.stringify(style) : ''}`;
  const name = word(kind);
  const editable = !disabled && !readOnly;
  const slot = useMemo(() => ({ area, plug, text, editable, setAria: setListAria, catchUp, hintId: ids.suggest, locale }), [text, editable, ids.suggest, locale]);

  const fieldEl = (
    <ComposerField
      ref={fieldRef}
      draft={draft}
      card={cardKey}
      label={shownLabel}
      fieldClassName={suggestions ? 'sg-composer__field sg-composer__field--marked' : 'sg-composer__field'}
      minRows={minRows}
      maxRows={maxRows}
      placeholder={placeholder ?? (shownLabel == null ? w.placeholder : undefined)}
      dir="auto"
      enterKeyHint={sendKey === 'enter' ? 'send' : 'enter'}
      {...rest}
      /* the built-in name: the language-marked text by reference, and the same word as aria-label, which checkers
         that count only rendered label text (axe's label-title-only) read; a browser takes the reference */
      aria-label={appLabel ?? (builtInName ? word('field') : undefined)}
      aria-labelledby={appLabelledBy ?? (builtInName ? ids.name : undefined)}
      aria-describedby={fieldDescribed}
      {...listAria}
      value={value}
      defaultValue={value === undefined ? defaultValue : undefined}
      disabled={disabled}
      readOnly={readOnly}
      {...handlers}
    />
  );
  const sendButton = (
    <Button
      variant="filled"
      className="sg-button--icon sg-composer__send"
      /* explicit: WebKit gives a clicked button the focus only when it has a tabindex */
      tabIndex={0}
      aria-label={name}
      title={name}
      lang={langOf(kind)}
      data-kind={kind}
      disabled={disabled && !buttonFocus}
      aria-disabled={!usable || undefined}
      aria-busy={busy || undefined}
      data-loading={busy || undefined}
      /* the reason is why it cannot send: Send's description, not Stop's (Stop works) nor a busy button's */
      aria-describedby={kind === 'send' && reason ? ids.reason : emptyNote ? ids.empty : undefined}
      startIcon={kind === 'stop' || kind === 'stopping' ? <StopGlyph /> : <SendGlyph />}
      endIcon={busy ? <span className="sg-button__spinner" aria-hidden="true"><Spinner size={18} /></span> : undefined}
      onFocus={() => setButtonFocus(true)}
      onBlur={() => { setButtonFocus(false); spacePress.current = null; }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.repeat) { e.preventDefault(); return; }
        /* Enter clicks on its keydown: unusable now, no click at all (an ancestor's keydown handler could commit a
           usable state before that click is dispatched) */
        if (e.key === 'Enter' && !usable) e.preventDefault();
        /* a new press: a release held back before is over */
        holdClick.current = false;
        if (e.key === ' ') spacePress.current = { kind, usable };
      }}
      onKeyUp={(e) => {
        if (e.key !== ' ') return;
        const was = spacePress.current;
        spacePress.current = null;
        /* the click this release makes (it follows at once) acts only on the action pressed, still usable */
        if (was && (was.kind !== kind || !was.usable || !usable)) {
          e.preventDefault();
          holdClick.current = true;
          setTimeout(() => { holdClick.current = false; });
        }
      }}
      onPointerDown={(e) => {
        /* only the primary pointer's main button presses; another finger or button leaves the press as it is (it
           must not wipe the record of a press begun while the button could not be used) */
        if (e.button !== 0 || e.isPrimary === false) return;
        const press = { kind, usable, id: e.pointerId };
        pointerPress.current = press;
        releasedOn.current = null;
        /* the same pointer released elsewhere: there is no click to judge, the press is over. Whether it was released
           on the button is known from the button's own pointerup, which comes first (this listens as the event
           bubbles to the window), so a button in a shadow root, where the window sees only the host, is judged
           right; another pointer's release changes nothing */
        const up = (ev: PointerEvent) => {
          if (ev.pointerId !== press.id) return;
          unhear.current?.();
          if (releasedOn.current !== press.id && pointerPress.current === press) pointerPress.current = null;
        };
        unhear.current?.();
        const win = e.currentTarget.ownerDocument.defaultView ?? window;
        win.addEventListener('pointerup', up); win.addEventListener('pointercancel', up);
        unhear.current = () => { win.removeEventListener('pointerup', up); win.removeEventListener('pointercancel', up); unhear.current = null; };
      }}
      onPointerUp={(e) => { releasedOn.current = e.pointerId; }}
      onPointerCancel={(e) => { if (pointerPress.current?.id === e.pointerId) pointerPress.current = null; }}
      onClick={(e) => {
        const held = holdClick.current && e.detail === 0;
        holdClick.current = false;
        /* a pointer click consumes the press; a keyboard click (the mouse perhaps still held) leaves it */
        const byPointer = e.detail > 0 ? pointerPress.current : null;
        if (e.detail > 0) pointerPress.current = null;
        if (!usable || held || (byPointer && (byPointer.kind !== kind || !byPointer.usable))) { e.preventDefault(); return; }
        press();
      }}
    />
  );
  /* the attachments limit: a meter, not focusable, its amount in the locale (sizes as AttachmentCard writes them; two
     sizes that would read the same though they differ get more digits, so the numbers show where the limit is); not
     `live` while the ledge goes (nothing names it then) */
  const limitOf = (lim: ComposerProps['attachmentsLimit'], reason: string | undefined, live: boolean): ReactNode => {
    if (!lim) return null;
    const files = lim.unit === 'files', u = lim.used + 0, m = lim.max;   /* + 0: -0 is 0 */
    /* the two amounts in a locale: sizes with as many digits as tell them apart, else in whole bytes */
    const amounts = (loc: string): [string, string] => {
      if (files) { const f = numberFormat(loc); return [f.format(u), f.format(m)]; }
      for (let d = 3; d <= 12; d++) {
        const a = formatBytes(u, loc, d) ?? '', b = formatBytes(m, loc, d) ?? '';
        if (a !== b || u === m) return [a, b];
      }
      const whole = numberFormat(loc, { style: 'unit', unit: 'byte', unitDisplay: 'long' });
      return [whole.format(u), whole.format(m)];
    };
    const [used, max] = amounts(locale);
    /* each size isolated, so a right-to-left page cannot pull a number away from its unit */
    const shown = files ? w.limitFiles(used, max, m) : <><bdi>{used}</bdi> / <bdi>{max}</bdi></>;
    const state = u > m ? 'over' : u === m ? 'reached' : undefined;
    /* what a screen reader hears: the built-in words' language throughout (the sizes too, not the page locale's units
       inside English words), or the page's when the theme supplies the phrase */
    const saidOwn = isSupplied(w, files ? 'limitFilesOf' : 'limitOf'), saidLang = saidOwn ? locale : wordsLang;
    const [sUsed, sMax] = saidLang === locale ? [used, max] : amounts(wordsLang);
    /* the state after the amount, in the same value when both are in one language; when the app supplied only one
       of them, the state is the meter's description instead, marked with its own language (while live: a leaving
       ledge's copy keeps it in the value, so no two elements share an id) */
    const stateKey = state === 'over' ? 'limitOver' : state === 'reached' ? 'limitReached' : undefined;
    const stateLang = stateKey && (isSupplied(w, stateKey) ? locale : wordsLang);
    const stateApart = live && stateKey !== undefined && stateLang !== saidLang, stateId = `${ids.limit}-state`;
    const said = (files ? w.limitFilesOf(sUsed, sMax, m) : w.limitOf(sUsed, sMax)) + (stateKey && !stateApart ? `, ${w[stateKey]}` : '');
    /* named by a word of its own (its language marked there); what it reads in the built-in words' language; the
       amount written left to right whatever the page's direction. Past the limit, words say so before the amount: a
       sentence with no reason of the app's, a short phrase beside one (the reason may be about something else —
       offline, say — and the colour alone is not enough) */
    const overKey = reason ? 'limitOver' : 'limitOverNotice';
    return (
      <span className="sg-composer__limit" data-state={state}>
        {state === 'over' && <span className="sg-composer__limit-words" aria-hidden="true" lang={labels[overKey]?.trim() || isSupplied(w, reason ? 'limitOverShort' : 'limitOverNotice') ? undefined : wordsLang}>{labels[overKey]?.trim() ? labels[overKey] : reason ? w.limitOverShort : w.limitOverNotice}</span>}
        <span className="sg-composer__limit-meter" role="meter" aria-labelledby={live ? ids.limit : undefined} aria-describedby={stateApart ? stateId : undefined} lang={saidOwn ? undefined : wordsLang}
          aria-valuemin={0} aria-valuemax={m} aria-valuenow={Math.min(u, m)} aria-valuetext={said}>
          {/* a size is written in the locale's units (so in its language); a file count in the words that write it,
              marked on its own (the meter around it takes the spoken phrase's) */}
          <span className="sg-composer__limit-text" aria-hidden="true" dir="ltr" lang={!files ? locale : isSupplied(w, 'limitFiles') ? (saidOwn ? undefined : locale) : saidOwn ? wordsLang : undefined} data-unit={files ? 'files' : undefined}>{shown}</span>
          <span className="sg-composer__limit-track" aria-hidden="true"><span className="sg-composer__limit-fill" style={{ inlineSize: `${Math.min(1, u / m) * 100}%` }} /></span>
        </span>
        {stateApart && <span id={stateId} hidden lang={stateLang}>{w[stateKey!]}</span>}
      </span>
    );
  };
  const attachButton = onAttach && (
    <IconButton className="sg-composer__attach" label={word('attach')} icon={<AttachGlyph />} lang={langOf('attach')} disabled={disabled} onClick={() => onAttach()} />
  );

  /* the ledge's content: the reason (what the field and Send are described by), then the facts — the app's note and
     the limit — at the line's end, on a line of their own where they do not fit beside it */
  const ledgeOf = (o: { reason?: string; parts: ReactNode[]; limit?: ComposerProps['attachmentsLimit'] }, live: boolean) => {
    const lim = limitOf(o.limit, o.reason, live);
    return (<>
      {o.reason && <p id={live ? ids.reason : undefined} className="sg-composer__reason">{o.reason}</p>}
      {(o.parts.length > 0 || lim) && (
        <span className="sg-composer__facts">
          {o.parts.length > 0 && <span id={live ? ids.summary : undefined} className="sg-composer__summary">{summaryParts(o.parts)}</span>}
          {lim}
        </span>
      )}
    </>);
  };
  const notice = { reason, parts: hasSummary ? parts : [], limit: limitShown ? attachmentsLimit : undefined };
  useIsoLayoutEffect(() => { if (hasNotice) lastLedge.current = notice; });
  /* the controls' group: the part of the card that holds the field and the controls, in either layout */
  /* A press on an empty part of the card goes to the field: the card looks like one input, and its rim, its gaps and the
     rest of the controls' row are most of it when the draft is short. Empty is one of the composer's own boxes, hit
     itself: whatever the app puts in (controls, words, cards, a portal's content) is another element and keeps its
     press, as does the ledge, whose words are to be selected. A strip that scrolls (it has a tabindex then) keeps its
     own: its scrollbar is in it. A slot's bare text has no
     element of its own, so a box holding some is left alone. A pointer convenience: no role, key or Tab stop */
  const blank = (t: EventTarget): boolean => {
    const f = area.current, el = t as Element;
    if (!f || f.matches(':disabled')) return false;
    if (el !== cardRef.current && el !== bodyRef.current && el !== rowList.current && el !== listRef.current
      && !((el === rowRef.current || el === trayRef.current) && !el.hasAttribute('tabindex'))
      && el !== f.closest('.sg-composer__field') && el !== f.closest('.sg-field__control')
      && !(el.parentNode === bodyRef.current && el.classList.contains('sg-composer__bar'))) return false;
    return !Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue!.trim());
  };
  const picked = (el: Element) => { const s = el.ownerDocument.getSelection(); return s && !s.isCollapsed ? s.toString() : ''; };
  const pressing = {
    /* the whole press is judged, not the click alone: one that began on a control or in words and ended here clicks
       on the card too. One that moved is a drag, wherever it ends, and so is one that left the card with the button
       down (its click, if any, is not ours). A touch that turns into a scroll is cancelled and never clicks. Every new
       press ends the last one's record, on its way down: a control may stop it on its way up */
    onPointerDownCapture: () => { blankPress.current = null; },
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      blankPress.current = e.button === 0 && e.isPrimary !== false && !e.defaultPrevented && !(e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) && blank(e.target)
        ? { x: e.clientX, y: e.clientY, slop: e.pointerType === 'touch' ? 10 : 4, picked: picked(e.currentTarget), mouse: e.pointerType === 'mouse' } : null;
    },
    onPointerMove: (e: ReactPointerEvent<HTMLDivElement>) => {
      const was = blankPress.current;
      if (was && Math.hypot(e.clientX - was.x, e.clientY - was.y) > was.slop) blankPress.current = null;
    },
    /* (a finger leaves as it is lifted, before its click: no button is down then) */
    onPointerLeave: (e: ReactPointerEvent<HTMLDivElement>) => { if (e.buttons) blankPress.current = null; },
    onPointerCancel: () => { blankPress.current = null; },
    /* while the field has the focus it keeps it, with its selection and a phone's keyboard */
    onMouseDown: (e: MouseEvent<HTMLDivElement>) => {
      if (blankPress.current && !e.defaultPrevented && blank(e.target) && activeIn(area.current!) === area.current) e.preventDefault();
    },
    /* otherwise it takes it as the press ends, in the click itself (iOS opens the keyboard only from there); the caret
       is where the field last had it */
    onClick: (e: MouseEvent<HTMLDivElement>) => {
      const was = blankPress.current;
      blankPress.current = null;
      if (!was || e.defaultPrevented || e.detail === 0 || !blank(e.target)) return;
      if (Math.hypot(e.clientX - was.x, e.clientY - was.y) > was.slop) return;
      const now = picked(e.currentTarget);
      if (now && now !== was.picked) return;
      /* a mouse press moves nothing; after a touch or a pen the browser brings the field above the keyboard it opens, as
         it does for a tap in the field itself, which `preventScroll` would stop (iOS) */
      if (activeIn(area.current!) !== area.current) area.current!.focus({ preventScroll: was.mouse });
    },
  };
  const group = { role: 'group', 'aria-labelledby': ids.group } as const;
  /* where `leading` ends and `trailing` begins, where they share a parent (for measuring the one-line layout) */
  const split = <span className="sg-composer__split" hidden />;
  return (
    <div ref={cardRef} className={cx('sg-composer', className)} style={style} data-sg-layout={inline ? 'inline' : 'stacked'}
      data-sg-controls={inline ? undefined : overflow} data-sg-ledge={ledgeShown ? '' : undefined}
      data-dropping={(over && takesFiles) || undefined} data-disabled={disabled || undefined} {...drag} {...pressing}>
      {/* the notice area first: the ledge above the card (the reason, then the app's note and the limit) */}
      {ledgeShown && (
        <div ref={ledgeRef} className="sg-composer__ledge" aria-hidden={hasNotice ? undefined : true}>
          {ledgeOf(hasNotice ? notice : lastLedge.current, hasNotice)}
        </div>
      )}
      <BeforeCommit run={beforeCommit} watch={attachments}>{hasTray && (
        <div ref={trayRef} className="sg-composer__tray"
          {...(trayScrolls || trayFocus
            ? {
              role: 'group', tabIndex: 0, 'aria-labelledby': ids.tray,
              'aria-describedby': hasSummary ? ids.summary : undefined,
            }
            : {})}
          onFocus={(e) => {
            if (e.target === e.currentTarget) setTrayFocus(true);
            /* a card's control reached by the keyboard: the card is brought into view, clear of the edge */
            else strip.current?.reveal(listRef.current && Array.from(listRef.current.children).find((c) => c.contains(e.target)) as HTMLElement | undefined);
          }} onBlur={(e) => { if (e.target === e.currentTarget) setTrayFocus(false); }}
          onKeyDown={trayKey}>
          <div ref={listRef} className="sg-composer__tray-list">{attachments}</div>
        </div>
      )}</BeforeCommit>
      {/* the field is always this row's second child, so a change of layout never mounts it again (the draft, the
          selection and the focus stay); Send is always its last */}
      <div ref={bodyRef} className="sg-composer__body" {...group}>
        {inline ? <div className="sg-composer__bar sg-composer__bar--start" data-sg-attach={attachButton ? '' : undefined}>{leading}{attachButton}</div> : null}
        {fieldEl}
        {inline ? <div className="sg-composer__bar sg-composer__bar--end">{trailing}</div>
          : overflow === 'scroll' ? (
            <div className="sg-composer__bar">
              {attachButton}
              <div ref={rowRef} className="sg-composer__controls" data-sg-closes-anchored="" onFocus={rowFocus} onKeyDown={(e) => stripKey(e, rowList.current)}
                /* a stop of its own only when nothing in it is; scrolling with controls in it, -1 (Firefox puts a container
                     that scrolls in the Tab order, before the controls in it) */
                {...(rowStop ? { tabIndex: 0, role: 'group', 'aria-labelledby': ids.group } : rowOver ? { tabIndex: -1 } : {})}>
                <div ref={rowList} className="sg-composer__controls-list">{leading}{split}{trailing}</div>
              </div>
            </div>
          ) : <div className="sg-composer__bar">{leading}{attachButton}{split}{trailing}</div>}
        {sendButton}
      </div>
      {/* the built-in names and descriptions, read through the references above, each marked with its language */}
      {/* the names: visually hidden and kept out of reading on their own (aria-hidden; a reference still reads them) */}
      {builtInName && <span id={ids.name} className="sg-visually-hidden" aria-hidden="true" lang={langOf('field')}>{word('field')}</span>}
      <span id={ids.group} className="sg-visually-hidden" aria-hidden="true" lang={langOf('group')}>{word('group')}</span>
      {hasTray && <span id={ids.tray} className="sg-visually-hidden" aria-hidden="true" lang={langOf('attachments')}>{word('attachments')}</span>}
      {limitShown && <span id={ids.limit} className="sg-visually-hidden" aria-hidden="true" lang={labels.limit?.trim() || isSupplied(w, 'limit') ? undefined : wordsLang}>{labels.limit?.trim() ? labels.limit : w.limit}</span>}
      <span id={ids.hint} hidden lang={langOf(hintKey)}>{word(hintKey)}</span>
      {suggestions && <ComposerSlot.Provider value={slot}>{suggestions}</ComposerSlot.Provider>}
      {emptyNote && <span id={ids.empty} hidden lang={langOf('empty')}>{word('empty')}</span>}
    </div>
  );
});
