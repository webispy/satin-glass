import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { shownSlot } from './badge-slot';
import { blank, devWarn, untitled } from './dev-warning';

/* What names a Checkbox's or a Radio's input, or the button of a Switch with words beside it: the app's aria-labelledby,
   then its aria-label, then the label's text alone (blank ones count as absent). The <label> around it would name it by
   all the text in it, the description too, which is its description already; so with both, the control points to the
   label's text. With a description and no name the <label> still names it, by the description: better than no name, and
   said in development, unless the app has a <label> of its own for it */
export function useChoiceName(component: string, box: RefObject<HTMLElement | null>, id: string, label: ReactNode, description: ReactNode, labelledBy: string | undefined, ariaLabel: string | undefined) {
  const own = blank(labelledBy) && blank(ariaLabel), nameless = own && !untitled(description) && untitled(label);
  const seen = useRef(false);
  useEffect(() => {
    /* asked here, and not of DEV, which no bundler works out as it builds: a production bundle leaves the words out.
       Loaded with no bundler at all, there is no `process` to ask, and this one is not said */
    try {
      if (process.env.NODE_ENV !== 'production' && nameless && (box.current?.querySelector<HTMLInputElement | HTMLButtonElement>('input, button')?.labels?.length ?? 1) <= 1) devWarn(seen, component, 'no name', 'it has a `description` and no name of its own, so the description is read as its name: give it a `label`, or an `aria-label`');
    } catch { /* no bundler */ }
  }, [nameless]);
  return {
    'aria-labelledby': blank(labelledBy) ? (own && !untitled(label) && shownSlot(description) ? `${id}-l` : undefined) : labelledBy,
    'aria-label': blank(ariaLabel) ? undefined : ariaLabel,
  };
}
