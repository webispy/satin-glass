/* The presses of a button at its limit: Stepper's − and +, Pagination's and the Calendar's arrows. Such a button is
   aria-disabled, not disabled: a focused button that becomes disabled drops the focus to the page (R-473). So its
   presses are refused here, and reach nothing around it either (a clickable card or row), as a disabled one's. */
import { useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { eventWithin } from '@satin-glass/core';
import { useIsoLayoutEffect } from './utils';

/* the pointers and keys whose press here is refused. A pointer's record ends at its click, or without one: at once when
   it is cancelled or let go elsewhere, 400 ms after its release here (a click may come that late after a touch) */
const records = () => {
  const pointers = new Map<number, () => void>(), keys = new Set<string>();
  const drop = (id: number) => { pointers.get(id)?.(); return pointers.delete(id); };
  return {
    keys, drop,
    /* the pointer last seen here, for a browser whose click does not say which it is of */
    seen: -1,
    refuse(id: number, el: Element) {
      /* a release can go unheard (a context menu may take it): the oldest record goes */
      if (pointers.size > 9) drop(pointers.keys().next().value!);
      const doc = el.ownerDocument;
      let timer: number | undefined;
      let heard = true;
      const unhear = () => { if (!heard) return; heard = false; doc.removeEventListener('pointerup', end, true); doc.removeEventListener('pointercancel', end, true); };
      /* its first release only: a later press of the same pointer, begun elsewhere, is not this record's */
      const end = (e: globalThis.PointerEvent) => {
        if (e.pointerId !== id) return;
        unhear();
        if (e.type === 'pointerup' && eventWithin(e, el)) timer = window.setTimeout(() => drop(id), 400); else drop(id);
      };
      doc.addEventListener('pointerup', end, true); doc.addEventListener('pointercancel', end, true);
      pointers.set(id, () => { clearTimeout(timer); unhear(); });
    },
    clear() { keys.clear(); for (const id of [...pointers.keys()]) drop(id); },
  };
};

/** Internal: the props of one button (call it once for each), from whether it is at its limit and what its click does.
    A press begun at the limit is refused to its end, though the limit moves before its release: each pointer by its id,
    each key by its name. A click with no press before it (a script's, assistive technology's) goes by the limit as it
    is. The pointer's are capture handlers, so a button may have its own beside them. `now` says it as a press begins,
    where that may be another than the one drawn (a form's reset not acted on yet) */
export function useLimitPress() {
  const [r] = useState(records);
  useIsoLayoutEffect(() => r.clear, [r]);
  return (off: boolean, go: (e: MouseEvent<HTMLButtonElement>) => void, now = () => off) => ({
    'aria-disabled': off || undefined,
    /* only the primary button clicks */
    onPointerDownCapture: (e: PointerEvent) => { r.seen = e.pointerId; r.drop(e.pointerId); if (e.button === 0 && now()) r.refuse(e.pointerId, e.currentTarget); },
    onPointerUpCapture: (e: PointerEvent) => { r.seen = e.pointerId; },
    /* a key's click is the default of its keydown (Enter, repeats included) or of its keyup (Space) */
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      if (!e.repeat) { if (off) r.keys.add(e.key); else r.keys.delete(e.key); }
      if (r.keys.has(e.key)) e.preventDefault();
    },
    onKeyUp: (e: KeyboardEvent) => { if (r.keys.delete(e.key) && e.key === ' ') e.preventDefault(); },
    /* the key may be let go elsewhere */
    onBlur: () => r.keys.clear(),
    onClick: (e: MouseEvent<HTMLButtonElement>) => {
      const id = (e.nativeEvent as Partial<globalThis.PointerEvent>).pointerId ?? (e.detail > 0 ? r.seen : -1);
      if (r.drop(id) || off) { e.preventDefault(); e.stopPropagation(); } else go(e);
    },
  });
}
