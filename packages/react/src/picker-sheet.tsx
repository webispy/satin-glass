/* The date and time pickers' panel as a bottom sheet (#914): on a narrow touch screen a panel beside its field covers
   the field's own help and the one below it, so DatePicker, DateRangePicker, TimePicker and DateTimePicker open in the
   library's Sheet there. What the panel holds is the picker's; here are the choice between the two and the sheet's
   frame. Internal: not exported from the package. */
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { closestDeep, dirOf, openedIn } from '@satin-glass/core';
import { Sheet } from './overlays';
import { Button } from './button';
import { fallbackLang, isSupplied } from './messages';
import type { Messages } from './words';

/** how a picker's panel opens */
export type Presentation = 'auto' | 'popover' | 'sheet';
/* a phone held upright, also in a split screen; on its side it is wider, and too low for a sheet of this height */
const PHONE = '(pointer: coarse) and (width < 600px)';

/* whether `el` is in an open modal: inside one (through shadow roots), or in an overlay opened from one (a popover of a
   sheet is in a portal of its own), at any depth. Or over one: a modal open anywhere in the page while the field can be
   pressed is under it (a popover rendered beside a dialog and anchored in it). One leaving is inert, one kept in the
   page closed is not visible */
function inModal(el: HTMLElement | null): boolean {
  for (let e = el; e; e = openedIn(e)) if (closestDeep(e, '[aria-modal="true"]')) return true;
  return Array.from(document.querySelectorAll('[aria-modal="true"]')).some((m) => {
    if (m.closest('[inert]')) return false;
    if (m.checkVisibility) return m.checkVisibility({ visibilityProperty: true });
    const s = getComputedStyle(m);   /* Safari before 17.4 */
    return s.display !== 'none' && s.visibility !== 'hidden';
  });
}

/** Which of the two the panel is: decided as it opens (`decide`) and kept until the next opening, even if the window is
    resized meanwhile. `popover` is true while the popover is still mounted and leaving: opened again before it (or the
    sheet) has gone, the panel stays what it was, so the two are never mounted together. `opening` changes with each
    opening: the sheet's contents start afresh with it. `dir`: the field's own direction, which the sheet's portal is not
    in. */
export function usePresentation(asked: Presentation) {
  const [at, setAt] = useState<{ sheet: boolean; opening: number; dir?: 'ltr' | 'rtl' }>({ sheet: false, opening: 0 });
  const live = useRef(false);   /* the sheet's contents are in the page */
  const decide = (field: HTMLElement | null, popover: boolean) => {
    const sheet = popover ? false : live.current || asked === 'sheet'
      || (asked === 'auto' && typeof matchMedia === 'function' && matchMedia(PHONE).matches && !inModal(field));
    setAt((was) => ({ opening: was.opening + 1, sheet, dir: dirOf(field) }));
  };
  return { ...at, decide, live };
}

export type PickerSheetProps = {
  open: boolean;
  /** Cancel, Escape, the scrim and a swipe: what was being chosen is dropped */
  onCancel: () => void;
  /** Done, in a picker that has it */
  onDone?: () => void;
  canDone?: boolean;
  /** the panel's names (pickerName): the sheet's visible title is its name */
  names: { attrs: { 'aria-label': string }; title: string | undefined };
  /** the language of what it holds: the picker's own `locale` */
  lang: string | undefined;
  words: Messages; locale: string;
  /** selector of the control the focus starts on */
  first: string;
  at: ReturnType<typeof usePresentation>;
  children: ReactNode;
};

/** A picker's contents in a Sheet, with Cancel and Done in its header. */
export function PickerSheet({ open, onCancel, onDone, canDone = true, names, lang, words, locale, first, at, children }: PickerSheetProps) {
  /* the first focus is the day or the wheel, not Cancel, which comes before it: marked as the contents come into the
     page, before the sheet's focus trap looks for it (refs are set before layout effects run) */
  const live = at.live;
  const mark = useCallback((n: HTMLDivElement | null) => {
    live.current = !!n;
    n?.querySelector(first)?.setAttribute('data-autofocus', '');
  }, [first, live]);
  return (
    <Sheet open={open} onClose={onCancel} adaptive={false} className="sg-picker-sheet" lang={lang} dir={at.dir}
      title={<span lang={names.title}>{names.attrs['aria-label']}</span>}
      leading={<Button variant="plain" onClick={onCancel} lang={fallbackLang(locale, isSupplied(words, 'cancel'))}>{words.cancel}</Button>}
      trailing={onDone && <Button variant="plain" onClick={onDone} disabled={!canDone} lang={fallbackLang(locale, isSupplied(words.time, 'done'))}>{words.time.done}</Button>}>
      <div key={at.opening} ref={mark} className="sg-picker-sheet__content">{children}</div>
    </Sheet>
  );
}
