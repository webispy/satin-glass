/* Copying a text to the clipboard, for the copy buttons of KeyValueList (and CodeBlock, #10): which target was
   copied last and whether it worked, a check that shows for 1.5 s, and words for a status region that says so
   every time, the same target twice included. A newer copy always wins: an older write that settles late, or its
   timer, never changes what a newer one shows. */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { CheckIcon, CopyIcon } from './icons';
import { useIsoLayoutEffect, useStableId } from './utils';

/* key: the target (a row); text: what was copied, so a target that now holds other text is not marked */
export type CopyState = { key: string; text: string; ok: boolean; n: number } | null;

export function useCopy(doneFor = 1500) {
  const [state, setState] = useState<CopyState>(null);
  /* the write in flight: only the latest one lands, and only while its target is still there */
  const pending = useRef<{ key: string; text: string; n: number } | null>(null);
  const seq = useRef(0), timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  /* unmounted: a write still pending sets nothing, and no check is left to expire */
  useEffect(() => () => { pending.current = null; timers.current.forEach(clearTimeout); timers.current.clear(); }, []);
  const copy = useCallback(async (key: string, text: string) => {
    const n = ++seq.current;
    pending.current = { key, text, n };
    let ok = false;
    try {
      /* read on use: an insecure page, or a browser without the API, has no navigator.clipboard */
      if (!navigator.clipboard?.writeText) throw new Error('no clipboard');
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch { /* refused: the caller offers the text to copy by hand */ }
    if (pending.current?.n !== n) return ok;
    pending.current = null;
    setState({ key, text, ok, n });
    /* each check expires on its own timer, so an earlier one still goes while a newer write waits (a permission
       prompt); a timer clears only its own copy */
    if (ok) {
      const t = setTimeout(() => { timers.current.delete(t); setState((s) => (s?.n === n ? null : s)); }, doneFor);
      timers.current.add(t);
    }
    return ok;
  }, [doneFor]);
  /* take down what copy n shows (its failure field was left); a newer copy, pending or shown, stays */
  const dismiss = useCallback((n: number) => setState((s) => (s?.n === n ? null : s)), []);
  /* targets that went or changed: the copy pending for one lands nowhere, and what one shows goes; copies for the
     targets still there, pending or shown, are left alone */
  const forget = useCallback((there: (key: string, text: string) => boolean) => {
    if (pending.current && !there(pending.current.key, pending.current.text)) pending.current = null;
    setState((s) => (s && !there(s.key, s.text) ? null : s));
  }, []);
  return { state, copy, dismiss, forget };
}

/* the focused element itself: from the element's own root outwards, the nearest root that holds the focus (closed
   shadow roots too), then down through open shadow roots and same-origin frames (document.activeElement alone is a
   shadow root's host or a frame, so a move between two controls inside one would not show). The copy buttons compare
   the focus at the press with the focus when a refusal comes back, wherever the component and the focus are. Shadow
   roots are told by nodeType, not instanceof: one in a same-origin frame is another window's ShadowRoot; a detached
   element's root is an element, so the owner document stands in. (A move inside a closed shadow root outside the
   component's own roots cannot be seen from here.) */
const isShadow = (n: Node): n is ShadowRoot => n.nodeType === 11 && 'host' in n && typeof (n as ShadowRoot).host === 'object';
export const focusIn = (el: Element | null) => {
  let root: Node | undefined = el?.getRootNode();
  while (root && isShadow(root) && !root.activeElement) root = root.host.getRootNode();
  let at: Element | null = root && (isShadow(root) || root.nodeType === 9) ? (root as Document | ShadowRoot).activeElement : (el?.ownerDocument ?? document).activeElement;
  for (;;) {
    const inner: Element | null | undefined = at?.shadowRoot?.activeElement ?? (at?.tagName === 'IFRAME' ? (at as HTMLIFrameElement).contentDocument?.activeElement : undefined);
    if (!inner) return at;
    at = inner;
  }
};

/* the button's glyph: the copy mark, and the check after a copy, cross-faded in place */
export function CopyGlyph({ done }: { done: boolean }) {
  return (
    <span className="sg-copy-glyph" data-done={done || undefined} aria-hidden="true">
      <CopyIcon className="sg-copy-glyph__copy" />
      <CheckIcon className="sg-copy-glyph__check" />
    </span>
  );
}

/* the status region: a new node for every copy, so the same words are said again */
export function CopyStatus({ state, done, failed, lang }: { state: CopyState; done: string; failed: string; lang?: string }) {
  return (
    <div role="status" aria-atomic="true" className="sg-visually-hidden">
      {state && <span key={state.n} lang={lang}>{state.ok ? done : failed}</span>}
    </div>
  );
}

/* (KeyValueList, Message's copy button) the browser refused to copy: the exact text (a text area folds CR and CRLF into LF), focused and selected, to copy
   by hand; it goes when focus leaves it, or with Escape (focus back on the copy button). If the focus moved on while
   the browser decided, it is not taken back: the field is shown, to be picked up (each refusal is a new field, so a
   second one focuses and selects again) */
export function ManualCopy({ text, name, lang, from, held, onDone, className }: { text: string; name: string; lang?: string; held?: RefObject<boolean>; from: RefObject<Element | null>; onDone: (back: boolean) => void; className: string }) {
  const field = useRef<HTMLInputElement & HTMLTextAreaElement>(null), id = useStableId('sg-manual');
  useEffect(() => {
    /* the focus still where it was at the press (the copy button, or wherever Safari left it): take it */
    if (!field.current || focusIn(field.current) !== from.current) return;
    field.current.focus(); field.current.select();
  }, [from]);
  /* `held`: whether the field had the focus as it was taken out, for the component to give it another place */
  useIsoLayoutEffect(() => {
    const el = field.current;
    if (held) held.current = false;
    return () => { if (held) held.current = !!el && focusIn(el) === el; };
  }, [held]);
  const onKeyDown = useCallback((e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); onDone(true); } }, [onDone]);
  const props = { ref: field, className, readOnly: true, value: text, 'aria-label': name, 'aria-labelledby': lang ? id : undefined, onKeyDown, onBlur: () => onDone(false) };
  /* text of several lines in a text area, which keeps its line breaks (an input drops them) */
  const lines = text.split(/\r\n|\r|\n/).length;
  const input = lines > 1 ? <textarea {...props} rows={Math.min(lines, 6)} /> : <input {...props} />;
  /* `lang`: the name is in another language than the page's; it says so in an element of its own, so that the text is not marked */
  return lang ? <>{input}<span id={id} lang={lang} hidden>{name}</span></> : input;
}
