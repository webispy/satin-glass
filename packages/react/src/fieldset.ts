/* What a `<fieldset disabled>` around a control does to it. The browser disables the control, and tells no one: not the
   control, nor the React tree below the fieldset. */
import { useCallback, useRef, type RefObject } from 'react';
import { useIsoLayoutEffect } from './utils';

/** Calls `read` when a fieldset around `el` may have changed what it disables: its `disabled`, and which of its legends
    is the first (what is in that one is not disabled). Returns what stops it. */
export function watchFieldsets(el: Element | null, read: () => void): () => void {
  const seen = new MutationObserver(read);
  for (let s = el?.closest('fieldset'); s; s = s.parentElement?.closest('fieldset')) seen.observe(s, { attributes: true, attributeFilter: ['disabled'], childList: true });
  return () => seen.disconnect();
}

/** A field disabled while its panel is open, by its own `disabled` or by a fieldset around it: `shut` closes the panel,
    and what was being chosen goes with it. Returns whether the field is disabled now, for what is still pressed as the
    panel leaves: it is refused where it would be taken. */
export function useShutWhenDisabled(field: RefObject<HTMLButtonElement | HTMLInputElement | HTMLTextAreaElement | null>, open: boolean, disabled: boolean | undefined, shut: () => void): () => boolean {
  const latest = useRef(shut);
  useIsoLayoutEffect(() => { latest.current = shut; });
  useIsoLayoutEffect(() => {
    if (!open) return;
    const read = () => { if (field.current?.matches(':disabled')) latest.current(); };
    read();
    return watchFieldsets(field.current, read);
  }, [open, disabled]);   // eslint-disable-line react-hooks/exhaustive-deps
  return useCallback(() => !!field.current?.matches(':disabled'), [field]);
}
