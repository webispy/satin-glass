/* The Clear button of the date and time pickers (#607 R-089). A picker's field is one button, so what empties it sits
   in the open panel: under a calendar, or at the start of the row with Cancel and Done. */
import { useState } from 'react';
import { useIsoLayoutEffect } from './utils';
import { fallbackLang, isSupplied } from './messages';
import type { Messages } from './words';
import { Button } from './controls';

/** Whether the panel shows Clear: decided as it opens (the picker offers it and has a value) and kept until it opens
    again, so the button does not vanish from under the focus when the value goes, and the panel does not change its
    size as a value is chosen or while it closes. Whether Clear can act is checked when it is pressed (`can` below) */
export function useOffersClear(open: boolean, offers: boolean) {
  const [at, setAt] = useState({ open: false, shows: false });
  if (at.open === open) return at.shows;
  const next = { open, shows: open ? offers : at.shows };
  setAt(next);
  return next.shows;
}
/** A picker's field disabled while its panel is open: the panel closes, and what was being chosen goes with it. (What is
    still pressed as the panel leaves is refused where it is taken) */
export function useShutWhenDisabled(disabled: boolean | undefined, shut: () => void) {
  useIsoLayoutEffect(() => { if (disabled) shut(); }, [disabled]);   // eslint-disable-line react-hooks/exhaustive-deps
}
/** `can`: there is a value now, and the picker still offers to clear it; when false, Clear is unavailable but keeps the
    focus */
export function PickerClear({ words, locale, can, onClick, row }: { words: Messages; locale: string; can: boolean; onClick: () => void; row?: boolean }) {
  const button = <Button size="sm" variant="plain" className="sg-picker-clear" aria-disabled={!can || undefined} onClick={() => { if (can) onClick(); }} lang={fallbackLang(locale, isSupplied(words, 'clear'))}>{words.clear}</Button>;
  return row ? <div className="sg-picker-clear__row">{button}</div> : button;
}
