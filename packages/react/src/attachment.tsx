/* AttachmentCard (#17): a file attached to a message or a form, as a two-line card: a tile (a document glyph or the
   file's thumbnail), the file name on the first line and what it is on the second (its type and size, that it uploads
   when sent, the upload's progress, or why it failed), and its own buttons at the end (Cancel while uploading, Retry
   and Remove after a failure, Remove when done or queued). The name keeps its extension in sight: the stem is cut with
   an ellipsis, never the ".pdf". The tile and the name are one target, a link (`href`) or a button (`onOpen`) that
   opens the file; a picture viewer is the app's (MediaViewer, with `thumbnailRef` as the place it opens out of). It is
   a card, not a capsule: capsules are for chips, toggles and badges (design language §1, §9), and this holds two lines
   and several controls. */
import { forwardRef, useCallback, useEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type MouseEvent, type ReactNode, type Ref } from 'react';
import { cx, mergeRefs, useIsoLayoutEffect, useStableId } from './utils';
import { IconButton } from './controls';
import { AlertIcon, ChevronDownIcon, CloseIcon } from './icons';
import { messagesFor, useLocaleOf } from './messages';
import { focusIn } from './copy';
import { useSpringFollow } from './use-spring-follow';
import { easing, timing } from '@satin-glass/core';

type Status = 'done' | 'queued' | 'uploading' | 'error';
type Kind = 'file' | 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'archive' | 'spreadsheet';

type AttachmentOwn = {
  /** the file name, as the reader knows it ("report.pdf"); it names the card, its buttons and its progress bar. The
      stem is cut with an ellipsis where it does not fit and the final extension stays in sight (it is cut only when it
      leaves no room for a character and an ellipsis before it); the whole name is read by screen readers and shown as the tooltip */
  name: string;
  /** the file's size in bytes, written in decimal units ("482 kB", "1.5 MB"); left out, negative, fractional or not
      finite, no size is shown */
  bytes?: number;
  /** the file's MIME type ("application/pdf"), for the type word on the second line ("PDF"); left out, generic
      (application/octet-stream) or not one it knows, the type comes from the name's extension, else "File" */
  mimeType?: string;
  /** a small picture of the file (an image's thumbnail) for the tile, decorative; if it fails to load, the document
      glyph stands in its place */
  thumbnailSrc?: string;
  /** a ref to the tile, for a MediaViewer opening the picture to grow out of and close back into (pass it to
      `getOrigin`) */
  thumbnailRef?: Ref<HTMLElement>;
  /** 'done' (default): the type and size; 'queued': "Uploads when sent" and the size, for a file waiting to upload
      (when the message is sent, or put back after a failure); 'uploading': the progress, with a bar along the bottom
      edge; 'error': the failure, with a danger icon and edge */
  status?: Status;
  /** how much of the upload is done, from 0 to 1 (clamped); left out or not finite, the bar shows activity without an
      amount. Only while uploading. When an amount is given, the bar follows it on the smooth spring, keeping its speed
      from one value to the next; on 'done' it fills to the end before fading out, and on 'error' or 'queued' (or
      without an amount) it fades out where it is */
  progress?: number;
  /** why the upload failed, on the second line (default "Upload failed"). Only with status 'error' */
  error?: string;
  /** called when the Cancel button is pressed; while uploading, the button is shown only when this is set. A focused
      Remove or Retry that goes as an upload starts hands the focus to Cancel (else to `href` or `onOpen`); with none
      of them, the focus is left to the app */
  onCancel?: () => void;
  /** called when the Retry button is pressed; after a failure, the button is shown only when this is set */
  onRetry?: () => void;
  /** called when the Remove button is pressed; when done, queued or failed, the button is shown only when this is
      set */
  onRemove?: () => void;
  /** words of the card's own, over the locale's: the buttons' names, the second line while queued, while uploading
      and after a failure, the progress bar's name, what is said when an upload ends, and the type words */
  labels?: {
    remove?: (name: string) => string; cancel?: (name: string) => string; retry?: (name: string) => string;
    queued?: string; uploading?: string; uploadingPercent?: (percent: string) => string;
    progressName?: (name: string) => string;
    failed?: string; announceDone?: (name: string) => string; announceFailed?: (name: string) => string;
    types?: { file?: string; image?: string; video?: string; audio?: string; pdf?: string; text?: string; archive?: string; spreadsheet?: string };
  };
  /** the locale of the size, the percentage and the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

/* the primary action: a link or a button, never both (a link wins if both are passed anyway); neither, and the card
   is static */
type AttachmentLink = {
  /** the file's URL: the tile and the name are a link to it */
  href?: string;
  /** with `href`: download the file instead of opening it (a string is the name to save it under) */
  download?: boolean | string;
  onOpen?: never; expanded?: never; controls?: never;
};
type AttachmentOpen = {
  /** called when the tile or the name is pressed (to open a viewer, say): they are a button */
  onOpen?: (event: MouseEvent<HTMLButtonElement>) => void;
  /** with `onOpen`, when pressing it shows and hides a preview the app renders in place (a disclosure): whether the
      preview is shown, as `aria-expanded` on the button and a chevron that turns; left out, the button just opens */
  expanded?: boolean;
  /** with `expanded`: the id of the preview it shows (`aria-controls`) */
  controls?: string;
  href?: never;
  download?: never;
};

export type AttachmentCardProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & AttachmentOwn & (AttachmentLink | AttachmentOpen);

/* ---- what the file is ---- */
/* the stem and the final extension: ".env", "README" and "report." have none, and neither has a name whose last dot
   is followed by a space ("v2. final notes") */
const splitName = (name: string): [string, string] => {
  const i = name.lastIndexOf('.'), ext = name.slice(i);
  return i > 0 && /^\.[^\s.]+$/u.test(ext) ? [name.slice(0, i), ext] : [name, ''];
};
const set = (s: string) => new Set(s.split(' '));
/* a Map, not an object: "report.constructor" is no type. The tables are made in calls marked pure, so an app that
   does not use AttachmentCard does not carry them */
const BY_EXT = /* @__PURE__ */ (() => {
  const m = new Map<string, Kind>();
  for (const [kind, exts] of [
    ['image', 'png jpg jpeg gif webp avif heic heif bmp svg tif tiff ico'],
    ['video', 'mp4 m4v mov webm mkv avi'],
    ['audio', 'mp3 m4a aac wav ogg oga opus flac'],
    ['pdf', 'pdf'],
    ['text', 'txt text md markdown log json xml yaml yml'],
    ['archive', 'zip gz tgz tar 7z rar bz2 xz zst'],
    ['spreadsheet', 'xls xlsx ods numbers csv tsv'],
  ] as const) for (const e of exts.split(' ')) m.set(e, kind);
  return m;
})();
const SHEETS = /* @__PURE__ */ set('text/csv text/tab-separated-values application/vnd.ms-excel application/vnd.openxmlformats-officedocument.spreadsheetml.sheet application/vnd.oasis.opendocument.spreadsheet application/vnd.apple.numbers');
const ARCHIVES = /* @__PURE__ */ set('application/zip application/x-zip-compressed application/gzip application/x-gzip application/x-tar application/x-7z-compressed application/vnd.rar application/x-rar-compressed application/x-bzip2 application/x-xz application/zstd');
const TEXTS = /* @__PURE__ */ set('application/json application/xml application/yaml application/x-yaml');
const byMime = (m: string): Kind | undefined =>
  m.startsWith('image/') ? 'image' : m.startsWith('video/') ? 'video' : m.startsWith('audio/') ? 'audio' : m === 'application/pdf' ? 'pdf'
    : SHEETS.has(m) ? 'spreadsheet' : ARCHIVES.has(m) ? 'archive' : m.startsWith('text/') || TEXTS.has(m) ? 'text' : undefined;
/* a MIME type it knows wins (case and parameters aside); otherwise the extension, otherwise "File" */
const kindOf = (mimeType: string | undefined, ext: string): Kind => {
  const m = mimeType?.split(';')[0].trim().toLowerCase();
  return (m && m !== 'application/octet-stream' ? byMime(m) : undefined) ?? BY_EXT.get(ext.slice(1).toLowerCase()) ?? 'file';
};

/* ---- numbers in the locale ---- */
const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;
/* decimal units (1 kB = 1000 bytes), three significant digits, promoted when the rounding reaches 1000 (999,500 bytes
   is "1 MB", not "1,000 kB"); whole bytes below 1000; nothing for a size that is not a whole number of bytes */
const formatBytes = (bytes: number | undefined, locale: string): string | undefined => {
  if (typeof bytes !== 'number' || !Number.isInteger(bytes) || bytes < 0) return undefined;
  bytes += 0;   /* -0 is 0 ("0 bytes", not "-0 bytes") */
  /* bytes in full ("999 bytes", "999바이트"): the short form is "byte" in English */
  if (bytes < 1000) return new Intl.NumberFormat(locale, { style: 'unit', unit: 'byte', unitDisplay: 'long' }).format(bytes);
  let i = 0, v = bytes;
  while (v >= 1000 && i < UNITS.length - 1) { v /= 1000; i++; }
  if (i < UNITS.length - 1 && Number(v.toPrecision(3)) >= 1000) { v /= 1000; i++; }
  return new Intl.NumberFormat(locale, { style: 'unit', unit: UNITS[i], unitDisplay: 'short', maximumSignificantDigits: 3 }).format(v);
};

/* ---- glyphs (decorative) ---- */
/* a page with a folded corner */
const DocGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M13.5 3.5h-6A1.5 1.5 0 0 0 6 5v14a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 19V8z" /><path d="M13.5 3.5V8H18" />
  </svg>
);
/* an arrow coming round again */
const RetryGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M18.5 12a6.5 6.5 0 1 1-1.9-4.6" /><path d="M17 3.5v4h-4" />
  </svg>
);

/* ---- the upload's bar ----
   The contract (no option of its own; it follows `status` and `progress`):
   - while uploading, a progressbar (named, 0–100, the whole percent); its fill follows the amount along the smooth
     spring of the personality (the reduced-motion spring where motion is reduced), keeping its speed when the next
     amount arrives mid-flight (design language §7, rule 1, as Progress). The first amount is in the markup (server
     rendering included) and is drawn without motion. No amount: a part of it travels (as before);
   - when the upload ends it leaves, as things leave (§5: a short ease-in, `timing.leave`, `easing.exit`), and is no
     longer a progressbar from that render on (hidden; the end is said by the card's status region):
     - 'done': it first runs on to the end along the same spring, and fades once it is full (at once if it already
       is, or if it had no amount);
     - 'error', or 'queued' (put back to upload later): it stops where it was drawn and fades there (not to the end:
       the upload did not get there);
     - how it ended is fixed as it leaves 'uploading': a later change between 'done', 'queued' and 'error' does not
       change it;
     - it goes when the fade ends, or when the fade is cancelled;
   - a new upload while it leaves: it goes at once, and the new upload's bar starts from its own amount;
   - it is out of the flow (absolute, at the bottom edge), so nothing moves when it goes. */
/* full enough to fade: 0.2 % short, under a pixel on the widest card (280 px) */
const FULL = 0.998;
/* how an upload left 'uploading': only 'done' reached the end */
type Ended = Exclude<Status, 'uploading'>;
function UploadBar({ amount, whole, label, end, onGone }: {
  amount: number | undefined; whole: number | undefined; label: string; end: Ended | null; onGone: () => void;
}) {
  const track = useRef<HTMLDivElement>(null), fill = useRef<HTMLSpanElement>(null);
  /* the amount at mounting, in the markup; later ones are drawn by the spring, which React does not overwrite */
  const [first] = useState(amount);
  /* whether it had an amount when the upload ended (the props carry none from then on) */
  const unknownWhile = useRef(amount === undefined);
  const unknown = end ? unknownWhile.current : amount === undefined;
  const gone = useRef(onGone);
  useIsoLayoutEffect(() => { gone.current = onGone; });
  const leaving = useRef(false);
  const leave = () => {
    if (leaving.current) return;
    leaving.current = true;
    if (end === 'done' && !unknown) fill.current?.style.setProperty('--_p', '1');
    const t = track.current;
    if (!t || typeof t.animate !== 'function') { gone.current(); return; }
    /* gone when the fade ends, and when it is cancelled too (it would otherwise stay, latched as leaving); a bar that
       has already been replaced by a new upload's is let alone by the card (each run has its own number) */
    Promise.resolve(t.animate([{ opacity: 1 }, { opacity: 0 }], { duration: timing.leave, easing: easing.exit, fill: 'forwards' }).finished)
      .then(() => gone.current(), () => gone.current());
  };
  const filling = end === 'done' && !unknown;
  const value = useSpringFollow(track, filling ? 1 : amount ?? 0, filling || (!end && !unknown), (v) => {
    /* fading out after a finished upload, the bar stays full: a spring still settling (an overshoot, or a correction
       downward just before the end) does not draw it back */
    if (filling && leaving.current) { fill.current?.style.setProperty('--_p', '1'); return; }
    fill.current?.style.setProperty('--_p', Math.min(1, Math.max(0, v)).toFixed(4));
    if (filling && v >= FULL) leave();
  });
  useIsoLayoutEffect(() => {
    if (!end) { unknownWhile.current = amount === undefined; return; }
    if (!filling) { leave(); return; }
    const v = value();
    if (v === undefined || v >= FULL) leave();
  });
  return (
    <div ref={track} className="sg-attachment__track" data-indeterminate={unknown || undefined} data-leaving={end ?? undefined}
      {...(end
        ? { 'aria-hidden': true }
        : { role: 'progressbar', 'aria-label': label, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': whole })}>
      <span ref={fill} className="sg-attachment__fill" style={first === undefined ? undefined : { '--_p': first.toFixed(4) } as CSSProperties} />
    </div>
  );
}

/** A file attached to a message or a form: a tile and the file name over its type and size (or the upload's progress,
    or why it failed), with the card's own buttons at the end. The tile and the name open the file when given `href`
    or `onOpen`. */
export const AttachmentCard = /* @__PURE__ */ forwardRef<HTMLDivElement, AttachmentCardProps>(function AttachmentCard(
  { name, bytes, mimeType, thumbnailSrc, thumbnailRef, href, download, onOpen, expanded, controls, status: statusProp = 'done', progress, error, onCancel, onRetry, onRemove,
    labels = {}, locale: localeProp, className, style, 'aria-label': ariaLabel, 'aria-labelledby': ariaLabelledBy, ...rest }, ref,
) {
  const locale = useLocaleOf(localeProp);
  const w = messagesFor(locale).attachment;
  const status: Status = statusProp === 'uploading' || statusProp === 'error' || statusProp === 'queued'
    ? statusProp : 'done';
  const [stem, ext] = splitName(name);
  const kind = kindOf(mimeType, ext);
  const typeWord = labels.types?.[kind] ?? w.types[kind];
  /* a blank name (one is expected) still leaves the card and its buttons a name: the type word */
  const blank = !name.trim();
  const label = blank ? typeWord : name;
  const nameId = useStableId('sg-attachment-name'), metaId = useStableId('sg-attachment-meta');

  /* the upload's amount, clamped; none (indeterminate) when not a finite number */
  const amount = status === 'uploading' && typeof progress === 'number' && Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : undefined;
  /* one rounding for the words and the bar's value: a whole percent, then written the locale's way */
  const whole = amount === undefined ? undefined : Math.round(amount * 100);
  const percent = whole === undefined ? undefined : new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 }).format(whole / 100);
  const size = formatBytes(bytes, locale);
  const meta = status === 'uploading'
    ? percent === undefined ? labels.uploading ?? w.uploading : (labels.uploadingPercent ?? w.uploadingPercent)(percent)
    : status === 'error' ? error || (labels.failed ?? w.failed)
      /* queued: the state first (the type is in the name's extension), then the size */
      : status === 'queued' ? size ? `${labels.queued ?? w.queued} · ${size}` : labels.queued ?? w.queued
        : size ? `${typeWord} · ${size}` : typeWord;

  /* the thumbnail, until it fails to load (an error before hydration is found by decoding it once mounted). The failure
     belongs to the source that failed: a new source is tried afresh (the old one too, when it comes back), and a late
     answer for a source no longer shown changes nothing */
  const [broken, setBroken] = useState<string>();
  const [tried, setTried] = useState(thumbnailSrc);
  if (tried !== thumbnailSrc) { setTried(thumbnailSrc); setBroken(undefined); }
  const shownSrc = useRef(thumbnailSrc);
  shownSrc.current = thumbnailSrc;
  const fail = useCallback((src: string) => { if (shownSrc.current === src) setBroken(src); }, []);
  const img = useRef<HTMLImageElement>(null);
  const showThumb = Boolean(thumbnailSrc) && broken !== thumbnailSrc;
  useEffect(() => {
    const el = img.current, src = thumbnailSrc;
    if (!el || !src || !el.complete || typeof el.decode !== 'function') return;
    el.decode().catch(() => { if (img.current === el) fail(src); });
  }, [thumbnailSrc, fail]);

  /* an upload that ends is said once, done or failed (a retry that ends is said again), from uploading or straight
     from queued; mounting in any state is silent, and so are the progress ticks and a file queued again */
  /* the words are fixed when the upload ends: a later name, locale or labels do not rewrite them */
  const [said, setSaid] = useState<{ text: string; n: number } | null>(null);
  const was = useRef(status);
  useEffect(() => {
    const before = was.current;
    was.current = status;
    if (before === status) return;
    const text = before !== 'uploading' && before !== 'queued' ? null
      : status === 'done' ? (labels.announceDone ?? w.announceDone)(label) : status === 'error' ? (labels.announceFailed ?? w.announceFailed)(label) : null;
    setSaid((s) => (text === null ? null : { text, n: (s?.n ?? 0) + 1 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said at the transition only, in the words of that render
  }, [status]);

  /* a button that goes with its status (Retry once the upload starts, Cancel when it ends) while it has the focus
     hands the focus on, so the keyboard keeps its place: to the card's first button now, else the primary action.
     Whether it had the focus is read as React lets go of it (its ref is cleared before the node leaves the page), and
     the focus is moved only if it fell to the page with it (not if it had moved on, or moves on, anywhere else) */
  const root = useRef<HTMLDivElement>(null), held = useRef<HTMLElement | null>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  const refFor = (key: string) => {
    let r = refs.current.get(key);
    if (!r) {
      r = (el) => {
        const was = nodes.current.get(key);
        if (el) { nodes.current.set(key, el); return; }
        nodes.current.delete(key);
        if (was && focusIn(was) === was) held.current = was;
      };
      refs.current.set(key, r);
    }
    return r;
  };
  useIsoLayoutEffect(() => {
    const el = held.current, box = root.current;
    held.current = null;
    if (!el || el.isConnected || !box) return;
    const doc = box.ownerDocument, active = doc.activeElement;
    if (active && active !== doc.body) return;
    (box.querySelector<HTMLElement>('.sg-attachment__actions button') ?? box.querySelector<HTMLElement>('.sg-attachment__main--action'))?.focus();
  });

  /* the upload's bar: one run per upload (a new one starts afresh); when the upload ends, the run is kept, marked with
     how it ended, until the bar has left */
  const [run, setRun] = useState<{ n: number; end: Ended | null } | null>(
    () => (status === 'uploading' ? { n: 0, end: null } : null));
  const [runFor, setRunFor] = useState(status);
  /* every run its own number, so a bar that has gone cannot end a later one */
  const runs = useRef(0);
  if (runFor !== status) {
    setRunFor(status);
    if (status === 'uploading') setRun({ n: ++runs.current, end: null });
    /* how the upload ended is recorded once, as it leaves 'uploading': done → error (or back) while the bar leaves
       does not change how it leaves; put back in the queue, it stopped short, as a failure */
    else if (run && runFor === 'uploading') setRun({ n: run.n, end: status });
  }
  const runGone = useCallback((n: number) => setRun((r) => (r?.n === n ? null : r)), []);

  const buttons: ReactNode[] = [];
  if (status === 'uploading' && onCancel) buttons.push(<IconButton key="cancel" ref={refFor('cancel')} size="sm" className="sg-attachment__button" label={(labels.cancel ?? w.cancel)(label)} icon={<CloseIcon />} onClick={() => onCancel()} />);
  if (status === 'error' && onRetry) buttons.push(<IconButton key="retry" ref={refFor('retry')} size="sm" className="sg-attachment__button" label={(labels.retry ?? w.retry)(label)} icon={<RetryGlyph />} onClick={() => onRetry()} />);
  if (status !== 'uploading' && onRemove) buttons.push(<IconButton key="remove" ref={refFor('remove')} size="sm" className="sg-attachment__button" label={(labels.remove ?? w.remove)(label)} icon={<CloseIcon />} onClick={() => onRemove()} />);

  /* a disclosure: the button shows and hides the app's preview (only with onOpen and a link not taking its place) */
  const disclosure = href == null && Boolean(onOpen) && typeof expanded === 'boolean';
  const body = (
    <>
      <span ref={thumbnailRef as Ref<HTMLSpanElement>} className="sg-attachment__tile" aria-hidden="true">
        {showThumb ? <img key={thumbnailSrc} ref={img} src={thumbnailSrc} alt="" decoding="async" onError={() => fail(thumbnailSrc!)} /> : <DocGlyph />}
      </span>
      <span className="sg-attachment__text">
        <span id={nameId} className="sg-attachment__name">
          {/* the whole name, one string, for screen readers; what is seen is the stem (cut to fit) and the extension */}
          <bdi dir="auto" className="sg-visually-hidden">{label}</bdi>
          <span className="sg-attachment__shown" dir="auto" aria-hidden="true">
            <span className="sg-attachment__stem">{blank ? label : stem}</span>
            {!blank && ext && <span className="sg-attachment__ext" dir="auto">{ext}</span>}
          </span>
        </span>
        {/* a space between the two lines' words, as the name has one (label-in-name compares the text as read) */}
        {' '}
        <span id={metaId} className="sg-attachment__meta">
          {status === 'error' && <AlertIcon />}
          <span className="sg-attachment__meta-text">{meta}</span>
        </span>
      </span>
      {disclosure && <ChevronDownIcon className="sg-attachment__chevron" />}
    </>
  );
  /* the action is named by all it shows, the file name and the second line ("report.pdf, PDF · 482 kB"): a name that
     left out visible words would fail label-in-name (WCAG 2.5.3) */
  const own = { title: label, 'aria-labelledby': `${nameId} ${metaId}` };
  return (
    <div
      ref={mergeRefs(ref, root)}
      role="group"
      /* the app's names win when they say something: aria-labelledby, then aria-label, else the file name */
      aria-labelledby={ariaLabelledBy?.trim() ? ariaLabelledBy : ariaLabel?.trim() ? undefined : nameId}
      aria-label={ariaLabelledBy?.trim() || !ariaLabel?.trim() ? undefined : ariaLabel}
      className={cx('sg-attachment', className)}
      data-status={status}
      /* the buttons' room at the end (the card's own count, over any inherited or passed in) */
      style={{ ...style, '--_actions': buttons.length } as CSSProperties}
      {...rest}
    >
      {href != null
        ? <a href={href} download={download === true ? '' : typeof download === 'string' ? download : undefined} className="sg-attachment__main sg-attachment__main--action" {...own}>{body}</a>
        : onOpen
          ? <button type="button" className="sg-attachment__main sg-attachment__main--action" onClick={onOpen} aria-expanded={disclosure ? expanded : undefined} aria-controls={disclosure ? controls : undefined} {...own}>{body}</button>
          : <div className="sg-attachment__main" title={label}>{body}</div>}
      {buttons.length > 0 && (
        <div className="sg-attachment__actions">{buttons}</div>
      )}
      {run && (
        <UploadBar key={run.n} amount={amount} whole={whole} label={status === 'uploading' ? (labels.progressName ?? w.progressName)(label) : ''} end={run.end} onGone={() => runGone(run.n)} />
      )}
      <div role="status" aria-atomic="true" className="sg-visually-hidden">
        {said && <span key={said.n}>{said.text}</span>}
      </div>
    </div>
  );
});
