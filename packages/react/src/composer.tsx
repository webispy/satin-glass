/* Composer (#16): the message input of a conversation. An in-flow card (a surface with a hairline, as CodeBlock
   and KeyValueList): the app's attachments in a tray above (with the app's one-line summary of them over it), the
   multi-line TextField that grows with its text (one row to eight by default), and a row under it with the app's
   controls (`leading`, an Attach button, `trailing`) and one button at the inline end that sends, shows that a send
   is going, stops the answer, or shows that it is stopping.
   That button is the same element in every state: its name and glyph change in the same render (no travelling icon),
   and it stays focusable while it cannot be used (aria-disabled, guarded), so the keyboard keeps its place when it
   turns from Send to Stop, to Stopping and back. Enter sends and Shift+Enter adds a line (`sendKey="mod+enter"`: Ctrl
   or Command with Enter sends, Enter adds a line); nothing is sent while an IME is composing. When the app cannot send
   (`blockedReason`), the reason is shown under the row and read as the button's and the field's description. The
   composer announces nothing: the conversation (StreamStatus, the messages) does. Files are the app's: the tray shows
   what it renders, and pasted or dropped files are handed to `onFiles` (a drop with its DataTransfer, for the folders
   in it). */
import {
  forwardRef, memo, useEffect, useMemo, useRef, useState,
  type ChangeEvent, type ClipboardEvent, type CompositionEvent, type CSSProperties, type DragEvent, type FocusEvent, type KeyboardEvent, type ReactNode, type TextareaHTMLAttributes,
} from 'react';
import { createOverflowStrip, glide, type OverflowStrip } from '@satin-glass/core';
import { cx, mergeRefs, useIsoLayoutEffect, useStableId } from './utils';
import { Button, IconButton, Spinner, TextField, type TextAreaFieldProps } from './controls';
import { messagesFor, useLocaleOf } from './messages';

type ComposerWords = {
  field?: string; send?: string; stop?: string; sending?: string; answering?: string; stopping?: string; attach?: string;
  hintEnter?: string; hintMod?: string; empty?: string; group?: string; attachments?: string;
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
      means nothing, and a promise is not waited for */
  onSend: (text: string) => void;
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
  /** why the app cannot send now (the chosen configuration cannot run, files still uploading): shown under the row and
      read as the button's and the field's description; the button stays focusable but does not send. Stop is not
      affected */
  blockedReason?: string;
  /** the app's attachments (AttachmentCard), in a tray above the field: one row of 240 px cards in reading order that
      scrolls sideways when they do not fit, its ends faded where more wait; a card appended to a tray already shown is
      brought into view (unless the keyboard is on another card). The composer never reads, counts or clears them */
  attachments?: ReactNode;
  /** one line of the app's words about its attachments ("3 files · 1.2 MB · 1 uploading"), above the tray and only
      when the tray is shown; the app counts the files and writes the line (the composer reads no card). Static text,
      not announced; it wraps where it does not fit, and describes the tray when the tray is a Tab stop. Left out or
      blank, no line */
  attachmentsSummary?: ReactNode;
  /** at least one attachment is ready to send, so an empty draft can be sent with it (default false); a queued file
      that uploads on send counts */
  hasSendableAttachments?: boolean;
  /** shows an Attach files button (a paperclip) at the start of the row, called when it is pressed: open the app's
      picker. For a menu of its own ("Choose files", "Choose folder"), leave this out and put the app's IconButton in
      `trailing` as the menu's anchor, with aria-haspopup="menu" and aria-expanded */
  onAttach?: () => void;
  /** takes files pasted into the field or dropped on the composer, in order, once per paste or drop; a drop outline
      shows while files are dragged over it. Text pasted or dropped is left to the field (with files and text on the
      clipboard together, the files come here and the text goes in). A drop also passes its `dataTransfer`, during the
      drop event: to walk a dropped folder and keep relative paths, take each item's entry
      (`item.webkitGetAsEntry()`) before the first `await` (the browser empties `items` once the event is over), then
      walk the entries as long as needed. When `files` is empty but an item has kind `'file'`, it is called with an empty
      `files` (so a handler must accept `[]`): read what it can from the entries, which may be `null`. A drop with
      neither is left to the browser. Tell a folder by its entry (`isDirectory`), not by its size (a file can be empty) */
  onFiles?: (files: File[], source: 'paste' | 'drop', dataTransfer?: DataTransfer) => void;
  /** the app's controls at the start of the row (a configuration chip, a model picker), before Attach; a Chip or
      Button placed here directly takes the row's height (40 px, 48 px where the pointer is coarse) */
  leading?: ReactNode;
  /** the app's controls after Attach, before the send button; a Chip or Button placed here directly takes the row's
      height */
  trailing?: ReactNode;
  /** a visible label above the field, tied to it with htmlFor (a number is shown as text; an empty or blank string, or
      a boolean, counts as none); without one, or an `aria-label` / `aria-labelledby` (both are passed on), the field
      is named "Message" */
  label?: ReactNode;
  /** the fewest lines the field shows; it grows a line at a time as the text wraps (default 1) */
  minRows?: number;
  /** the most lines it grows to; past them the text scrolls inside the field (default 8) */
  maxRows?: number;
  /** words of its own, over the locale's: the field's name, the button's names ("Send", "Stop answering", "Sending",
      "Answering", "Stopping"), the Attach button's, the shortcut hints read with the field, the description of an
      empty draft's button, the row's group name, and the name of the attachment tray (given when it scrolls) */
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

/* the physical Enter keys: an IME may report the key as "Process" (keyCode 229), its code is still Enter */
const isEnter = (e: KeyboardEvent) => e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter';

/* a drag that carries files (text and links carry none) */
const carriesFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

/** The message input of a conversation: a field that grows with its text, the app's controls and attachments, and
    one button that sends, or stops the answer while it streams. */
export const Composer = /* @__PURE__ */ forwardRef<HTMLTextAreaElement, ComposerProps>(function Composer(
  {
    value, defaultValue, onChange, onSend, sendKey = 'enter', status: statusProp = 'idle', onStop, blockedReason,
    attachments, attachmentsSummary, hasSendableAttachments = false,
    onAttach, onFiles, leading, trailing, label, minRows = 1, maxRows = 8, labels = {}, locale: localeProp, className, style,
    disabled = false, readOnly = false, onKeyDown, onKeyUp, onBlur, onPaste, onCompositionStart, onCompositionEnd,
    'aria-describedby': describedBy, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, ...rest
  }, ref,
) {
  const locale = useLocaleOf(localeProp);
  const w = messagesFor(locale).composer;
  const word = (k: keyof ComposerWords) => labels[k] ?? w[k];
  /* the built-in words' language, on every word taken from the catalogue, whatever the page around says (a Korean page
     with no theme gets the default English words, marked English): the locale's, or English for a language the words
     are not written in. Never on an app's own `labels` (in its language), the draft or the app's controls */
  const sub = locale.split(/[-_]/)[0].toLowerCase(), wordsLang = sub === 'ko' || sub === 'en' ? locale : 'en';
  const langOf = (k: keyof ComposerWords) => (labels[k] === undefined ? wordsLang : undefined);
  const status = statusProp === 'sending' || statusProp === 'streaming' || statusProp === 'stopping' ? statusProp : 'idle';

  /* the draft as the composer knows it, for whether there is something to send; the field itself holds it while
     uncontrolled (so a form reset works). A send empties it by assignment, so a send is an undo boundary: Undo does not
     bring the sent draft back */
  const area = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState(defaultValue ?? '');
  const text = value ?? draft;
  const hasContent = (t: string) => t.trim().length > 0 || hasSendableAttachments;
  /* a blank reason is no reason */
  const reason = blockedReason?.trim() ? blockedReason : undefined;
  const canSend = (t: string) => status === 'idle' && !disabled && !readOnly && !reason && hasContent(t);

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
    if (!canSend(now)) return;
    onSend(now);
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
  const controlled = useRef(false);
  controlled.current = value !== undefined;
  const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const resetListener = useRef<((e: Event) => void) | null>(null);
  if (!resetListener.current) {
    resetListener.current = (e: Event) => {
      const el = area.current;
      if (!el || e.target !== el.form) return;
      resets.current.push(e);
      clearTimeout(resetTimer.current);
      resetTimer.current = setTimeout(() => {
        const done = resetDone();
        resets.current = [];
        if (!done) return;
        cancelPending();
        if (area.current !== el || controlled.current) return;
        const now = el.value;
        el.value = now;
        setDraft(now);
      });
    };
  }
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
    if (!isEnter(e)) return;
    /* the IME's Enter (it commits; its key may be "Process"): its event is left to the IME, the press remembered */
    if (composing.current || e.nativeEvent.isComposing || e.keyCode === 229) { if (!e.repeat || held.current === null) held.current = 'ime'; return; }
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
  const paste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    onPaste?.(e);
    if (e.defaultPrevented || !takesFiles) return;
    const files = Array.from(e.clipboardData?.files ?? []);
    if (!files.length) return;
    /* with text beside the files, the text goes in as the browser pastes it */
    if (!Array.from(e.clipboardData.types).includes('text/plain')) e.preventDefault();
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
    onDragEnter: (e: DragEvent<HTMLDivElement>) => { if (!carriesFiles(e)) return; depth.current++; setOver(true); if (takesFiles) e.preventDefault(); },
    onDragOver: (e: DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(e)) return;
      if (!over) { depth.current = Math.max(depth.current, 1); setOver(true); }
      if (takesFiles) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }
    },
    onDragLeave: (e: DragEvent<HTMLDivElement>) => { if (!carriesFiles(e)) return; if (--depth.current <= 0) endDrag(); },
    onDrop: (e: DragEvent<HTMLDivElement>) => {
      if (!carriesFiles(e)) return;
      endDrag();
      /* a drop something inside has handled (a control in a slot, the app's own onDrop on the field) is its own */
      if (!takesFiles || e.defaultPrevented) return;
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
  /* the summary, with the tray only; a blank string or a boolean is none */
  const hasSummary = hasTray && attachmentsSummary != null && typeof attachmentsSummary !== 'boolean'
    && (typeof attachmentsSummary !== 'string' || attachmentsSummary.trim() !== '');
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
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { setTrayScrolls(t.scrollWidth > t.clientWidth); s.refresh(); }) : null;
    ro?.observe(t); ro?.observe(l);
    /* the cards as they are in the page, not as React children (a fragment or a component of the app's renders
       several): when one is added at the end it is brought into view, clear of the fade (the app adds files there);
       the first and last are watched again whenever the list changes */
    /* a card the keyboard is on keeps its place: a reveal elsewhere would carry its focus ring out of sight */
    const focusIn = () => { const a = l.ownerDocument.activeElement; return !!a && a !== l && l.contains(a); };
    const mo = typeof MutationObserver === 'function' ? new MutationObserver((records) => {
      s.refresh();
      /* a card moved (removed and inserted again in one change, as a keyed reorder does) is not a new one */
      const removed = new Set(records.flatMap((r) => Array.from(r.removedNodes)));
      const added = records.flatMap((r) => Array.from(r.addedNodes)).filter((n) => !removed.has(n) && n.parentNode === l);
      const last = l.lastElementChild as HTMLElement | null;
      if (last && added.includes(last) && !focusIn()) s.reveal(last);
    }) : null;
    /* a tray that appears once the composer is on the page (files dropped on an empty one) shows its last card; one
       rendered with the composer starts at the beginning */
    if (shown.current && !focusIn()) s.reveal(l.lastElementChild as HTMLElement | null, false);
    mo?.observe(l, { childList: true });
    return () => { ro?.disconnect(); mo?.disconnect(); s.destroy(); strip.current = null; };
  }, [hasTray]);
  useEffect(() => { shown.current = true; }, []);
  /* the tray focused: the arrow keys move it a card at a time, Home and End to its ends. WebKit does not scroll a
     focused element sideways from the keyboard at all, and the others move it 40 px a press; the left and right
     arrows move it left and right in either direction, Home and End to the start and the end */
  const trayKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.currentTarget;
    if (e.target !== t || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || t.scrollWidth <= t.clientWidth) return;
    /* a card and the gap after it (the composer's inset), both read from the layout */
    const list = listRef.current, first = list?.firstElementChild;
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
  const press = () => {
    if (!usable) return;
    if (kind === 'stop') onStop?.();
    else send();
  };

  const ids = {
    name: useStableId('sg-composer-name'), group: useStableId('sg-composer-group'), tray: useStableId('sg-composer-tray'),
    summary: useStableId('sg-composer-summary'),
    hint: useStableId('sg-composer-hint'), reason: useStableId('sg-composer-reason'), empty: useStableId('sg-composer-empty'),
  };
  /* an idle button with nothing to send says why, briefly; a blocked one reads the reason */
  const emptyNote = kind === 'send' && !disabled && !readOnly && !reason && !hasContent(text);
  const hintKey = sendKey === 'mod+enter' ? 'hintMod' : 'hintEnter';
  const fieldDescribed = [describedBy, ids.hint, reason && ids.reason].filter(Boolean).join(' ');
  /* the app's names when they say something (both passed on: the browser takes aria-labelledby when it resolves, else
     aria-label), a visible label (a number is text; a blank string or a boolean is none); else the built-in "Message",
     as text marked with its language */
  const shownLabel = typeof label === 'boolean' ? undefined : typeof label === 'number' ? String(label)
    : typeof label === 'string' ? (label.trim() ? label : undefined) : label ?? undefined;
  const appLabelledBy = ariaLabelledBy?.trim() ? ariaLabelledBy : undefined, appLabel = ariaLabel?.trim() ? ariaLabel : undefined;
  const builtInName = !appLabelledBy && !appLabel && shownLabel == null;

  /* the field's callbacks: stable, each calling this render's own */
  const own = {
    onChange: (e: ChangeEvent<HTMLTextAreaElement>) => { if (value === undefined) setDraft(e.currentTarget.value); onChange?.(e); },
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

  return (
    <div className={cx('sg-composer', className)} style={style} data-dropping={(over && takesFiles) || undefined} data-disabled={disabled || undefined} {...drag}>
      {hasSummary && <div id={ids.summary} className="sg-composer__summary">{attachmentsSummary}</div>}
      {hasTray && (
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
      )}
      <ComposerField
        ref={fieldRef}
        draft={draft}
        card={cardKey}
        label={shownLabel}
        fieldClassName="sg-composer__field"
        minRows={minRows}
        maxRows={maxRows}
        dir="auto"
        enterKeyHint={sendKey === 'enter' ? 'send' : 'enter'}
        {...rest}
        /* the built-in name: the language-marked text by reference, and the same word as aria-label, which checkers
           that count only rendered label text (axe's label-title-only) read; a browser takes the reference */
        aria-label={appLabel ?? (builtInName ? word('field') : undefined)}
        aria-labelledby={appLabelledBy ?? (builtInName ? ids.name : undefined)}
        aria-describedby={fieldDescribed}
        value={value}
        defaultValue={value === undefined ? defaultValue : undefined}
        disabled={disabled}
        readOnly={readOnly}
        {...handlers}
      />
      <div className="sg-composer__bar" role="group" aria-labelledby={ids.group}>
        {leading}
        {onAttach && (
          <IconButton className="sg-composer__attach" label={word('attach')} icon={<AttachGlyph />} lang={langOf('attach')} disabled={disabled} onClick={() => onAttach()} />
        )}
        {trailing}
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
          aria-describedby={reason ? ids.reason : emptyNote ? ids.empty : undefined}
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
              window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
              if (releasedOn.current !== press.id && pointerPress.current === press) pointerPress.current = null;
            };
            window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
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
      </div>
      {reason && <p id={ids.reason} className="sg-composer__reason">{reason}</p>}
      {/* the built-in names and descriptions, read through the references above, each marked with its language */}
      {/* the names: visually hidden and kept out of reading on their own (aria-hidden; a reference still reads them) */}
      {builtInName && <span id={ids.name} className="sg-visually-hidden" aria-hidden="true" lang={langOf('field')}>{word('field')}</span>}
      <span id={ids.group} className="sg-visually-hidden" aria-hidden="true" lang={langOf('group')}>{word('group')}</span>
      {hasTray && <span id={ids.tray} className="sg-visually-hidden" aria-hidden="true" lang={langOf('attachments')}>{word('attachments')}</span>}
      <span id={ids.hint} hidden lang={langOf(hintKey)}>{word(hintKey)}</span>
      {emptyNote && <span id={ids.empty} hidden lang={langOf('empty')}>{word('empty')}</span>}
    </div>
  );
});
