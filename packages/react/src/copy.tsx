/* Copying a text to the clipboard, for the copy buttons of KeyValueList (and CodeBlock, #10): which target was
   copied last and whether it worked, a check that shows for 1.5 s, and words for a status region that says so
   every time, the same target twice included. A newer copy always wins: an older write that settles late, or its
   timer, never changes what a newer one shows. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckIcon, CopyIcon } from './icons';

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
export function CopyStatus({ state, done, failed }: { state: CopyState; done: string; failed: string }) {
  return (
    <div role="status" aria-atomic="true" className="sg-visually-hidden">
      {state && <span key={state.n}>{state.ok ? done : failed}</span>}
    </div>
  );
}
