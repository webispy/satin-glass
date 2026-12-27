/* CodeBlock (#10): a block of code to read and copy. The head names what it holds (a language or a file) and
   carries its buttons; with no label there is no head, and the buttons stand beside the code. Either way no button
   sits on the code; the code area is a focusable, named scroller that keeps
   the code exactly as given (whitespace, tabs and a final newline included) and copies that same string. No
   highlighter is bundled: an app passes its own token markup in `highlighted`, which must read as the same text. */
import { forwardRef, useEffect, useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from 'react';
import { cx, useControllable, useIsoLayoutEffect, useStableId } from './utils';
import { IconButton } from './controls';
import { useMessages, useWordLang } from './messages';
import { CopyGlyph, CopyStatus, focusIn, useCopy } from './copy';

export type CodeBlockProps = Omit<HTMLAttributes<HTMLElement>, 'children'> & {
  /** the code, exactly: shown as it is (unless `highlighted`) and written as it is by the copy button */
  code: string;
  /** the same code as token markup from the app's highlighter (inline elements such as spans, inside the block's own
      `<code>`); it must read as exactly the same text as `code`, whitespace and line breaks included (server-rendered
      markup loses carriage returns: give it, and `code`, plain line feeds) */
  highlighted?: ReactNode;
  /** the header's words: a language ("JSON") or a file name ("vite.config.ts"); it also names the code area (without
      one, there is no header) */
  label?: string;
  /** an icon before the label (decorative; shown only with `label`) */
  icon?: ReactNode;
  /** the copy button, in the header or beside the code when there is no label (default true; none for empty code) */
  copyable?: boolean;
  /** long lines wrap instead of scrolling sideways (controlled; see `defaultWrap`) */
  wrap?: boolean;
  /** whether long lines wrap at first, when `wrap` is not set (default false: they scroll sideways) */
  defaultWrap?: boolean;
  /** called with the new value when the wrap toggle is pressed */
  onWrapChange?: (wrap: boolean) => void;
  /** a "Wrap lines" toggle, in the header or beside the code when there is no label */
  showWrapToggle?: boolean;
  /** the code area's maximum height (a number is px); longer code scrolls inside it */
  maxHeight?: number | string;
  /** words of its own, over the locale's: the copy button's name, the wrap toggle's, the code area's name when there
      is no label, and what is said after a copy and after a refused one */
  labels?: { copy?: string; wrap?: string; code?: string; copied?: string; copyFailed?: string };
  /** the locale of the built-in words (default: the theme's, else 'en-US') */
  locale?: string;
};

/* lines that run on to the next: a line, its end bending back under it */
const WrapGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="M4 6.5h16M4 12h13a3 3 0 0 1 0 6h-4M15 15.5l-2.5 2.5 2.5 2.5M4 17.5h5" />
  </svg>
);

/* maxHeight: a length to the stylesheet, which takes the code area's rims (and the head's line) from it, so the area
   with them is as tall as asked (a number is px; a bare zero, which calc() takes for a number, is 0px). Only a plain
   length or a calc(), min(), max() or clamp() of lengths goes there; anything else (a keyword such as none or
   fit-content, a var(), calc-size()), whose value calc() may not take, is max-height itself, as before the rims */
const LENGTH = /^\s*(?:[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?[a-z%]+|(?:calc|min|max|clamp)\((?:(?!var\(|calc-size\()[^;{}])*\))\s*$/i;
const capStyle = (v: number | string | undefined): CSSProperties | undefined => {
  if (v === undefined) return undefined;
  if (typeof v === 'number') return { '--_max-h': `${v}px` } as CSSProperties;
  if (/^\s*[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?\s*$/i.test(v) && Number(v) === 0) return { '--_max-h': '0px' } as CSSProperties;
  return LENGTH.test(v) ? ({ '--_max-h': v } as CSSProperties) : { maxHeight: v };
};

/** A block of code to read and copy: a header naming it, with the copy button (and a wrap toggle), above a code area
    that scrolls; with no label, there is no header and the buttons stand beside the code. The code is shown and copied exactly as given. */
export const CodeBlock = /* @__PURE__ */ forwardRef<HTMLElement, CodeBlockProps>(function CodeBlock(
  { code, highlighted, label, icon, copyable = true, wrap: wrapProp, defaultWrap = false, onWrapChange, showWrapToggle, maxHeight, labels = {}, locale, className, style, ...rest }, ref,
) {
  const words = useMessages(locale), lang = useWordLang(locale);
  const [wrap, setWrap] = useControllable(wrapProp, defaultWrap, onWrapChange);
  const { state, copy, forget } = useCopy();
  const caption = useStableId('sg-code');
  /* the built-in name in another language than the page's: written in an element of its own, so that the code is not marked */
  const nameLang = label ? undefined : lang(labels.code, words.codeBlock, 'code');
  const scroller = useRef<HTMLPreElement>(null), text = useRef<HTMLElement>(null);
  /* where the focus was at the press (Safari does not focus a clicked button) */
  const pressedFrom = useRef<Element | null>(null);
  const canCopy = copyable && code !== '';
  /* feedback belongs to the code it copied: new code, and the check or the refusal goes, and so does a copy still
     pending for the old code (so going back to that code does not bring either back) */
  const live = state && canCopy && state.text === code ? state : null;
  useEffect(() => { forget((_, t) => canCopy && t === code); }, [code, canCopy, forget]);
  /* plain code whose text did not survive HTML parsing (server markup turns a carriage return into a line feed and
     drops a NUL; hydration lets that pass): put the exact text back, so what is shown, and what a refused copy
     selects, is what the copy button writes. React writes a lone string child as the element's text, so this does
     not cut a node from under it */
  useIsoLayoutEffect(() => {
    const el = text.current;
    if (highlighted == null && el && el.textContent !== code) el.textContent = code;
  }, [code, highlighted]);
  /* refused: the code shown is the code copied, so select it where it is; only if the focus is still where it was at
     the press, so a refusal that comes late does not pull the reader back */
  useEffect(() => {
    const pre = scroller.current, el = text.current;
    if (!live || live.ok || !pre || !el || focusIn(pre) !== pressedFrom.current) return;
    const sel = pre.ownerDocument.getSelection();
    if (!sel) return;
    pre.focus({ preventScroll: true });
    /* selectAllChildren, not a range: WebKit drops a range inside a shadow root that addRange is given */
    sel.selectAllChildren(el);
  }, [live]);
  const actions = Number(canCopy) + Number(Boolean(showWrapToggle));
  return (
    <figure
      ref={ref}
      className={cx('sg-codeblock', label && 'sg-codeblock--head', className)}
      data-wrap={wrap || undefined}
      /* the label keeps the buttons' room (the block's own count, over any inherited or passed in) */
      style={{ ...style, '--_actions': actions } as CSSProperties}
      {...rest}
    >
      {label && (
        <figcaption id={caption} className="sg-codeblock__label">
          {icon && <span className="sg-codeblock__icon" aria-hidden="true">{icon}</span>}
          {label}
        </figcaption>
      )}
      {actions > 0 && (
        <div className="sg-codeblock__actions">
          {showWrapToggle && (
            <IconButton size="sm" className="sg-codeblock__button" label={labels.wrap ?? words.codeBlock.wrap} lang={lang(labels.wrap, words.codeBlock, 'wrap')} icon={<WrapGlyph />} aria-pressed={wrap} onClick={() => setWrap(!wrap)} />
          )}
          {canCopy && (
            <IconButton size="sm" className="sg-codeblock__button" label={labels.copy ?? words.codeBlock.copy} lang={lang(labels.copy, words.codeBlock, 'copy')} icon={<CopyGlyph done={Boolean(live?.ok)} />}
              onClick={(e) => { pressedFrom.current = focusIn(e.currentTarget); copy('code', code); }} />
          )}
        </div>
      )}
      {/* a group a keyboard can scroll, named by the label (or "Code"); code runs left to right in a right-to-left page
          too (the head follows the page) */}
      <pre ref={scroller} className="sg-codeblock__scroll" dir="ltr" tabIndex={0} role="group"
        aria-labelledby={label ? caption : nameLang && `${caption}-name`} aria-label={label ? undefined : labels.code ?? words.codeBlock.code}
        style={capStyle(maxHeight)}>
        <code ref={text}>{highlighted ?? code}</code>
      </pre>
      {nameLang && <span id={`${caption}-name`} lang={nameLang} hidden>{words.codeBlock.code}</span>}
      <CopyStatus state={live} done={labels.copied ?? words.copy.done} failed={labels.copyFailed ?? words.codeBlock.failed}
        lang={live?.ok ? lang(labels.copied, words.copy, 'done') : lang(labels.copyFailed, words.codeBlock, 'failed')} />
    </figure>
  );
});
