import { useContext, useRef, type ReactNode, type RefObject } from 'react';
import { createContext } from './context';
import { useIsoLayoutEffect } from './utils';

/* A badge slot's history, so a Badge can tell arriving from being there (design language §5: a badge pops when it
   arrives while the user is looking, not with the page). A host that shows a badge (BadgeAnchor, a TabBar tab, a Tabs
   item, a ListItem's or a ChoiceOption's trailing slot, SidebarItem's count) keeps whether its slot was empty at its
   last commit, and keeps it while the slot is empty. A Badge reads it on its own first commit: its layout effects run
   before its host's, so the host still holds the previous commit's answer. `undefined` is a host that has not committed
   yet (it arrives with its badge, as on a page load or a route change). */
type SlotHistory = RefObject<boolean | undefined>;
const BadgeSlotContext = /* @__PURE__ */ createContext<SlotHistory | null>(null);

/** Empty: nothing would render (null, undefined or a boolean). A visible 0, a word or an element occupies the slot
    (a host that hides more, as SidebarItem hides '', passes its own `empty`). */
export const emptySlot = (n: ReactNode): boolean => n == null || typeof n === 'boolean';

/** Content worth a part of its own (a span with its class, a line): a 0 is content; null, undefined, booleans and ''
    are not (React draws nothing for them). The guard for a slot, where `x && <span>…</span>` would print a 0 as bare
    text outside the span, and `(x || y) && …` would drop it. */
export const shownSlot = (n: ReactNode): boolean => !emptySlot(n) && n !== '';

/** A host's side: the history of its badge slot, from what the slot holds in this render. Call it where the host is
    always rendered (not inside the part shown only when the slot is full), and hand the result to BadgeSlotProvider
    around the slot alone, so badges elsewhere in the host do not read it. */
export function useSlotHistory(content: ReactNode, empty = emptySlot(content)): SlotHistory {
  const was = useRef<boolean | undefined>(undefined);
  useIsoLayoutEffect(() => { was.current = empty; }, [empty]);
  /* hidden (an Activity or a Suspense fallback) or gone, the host forgets: while hidden its effects do not run, so
     what it held is stale, and a badge mounted meanwhile, first seen on the reveal, did not arrive in view. Only
     this effect's cleanup runs then (it has no dependencies to change); on the reveal the one above records again,
     after the badges inside have read "unknown" */
  useIsoLayoutEffect(() => () => { was.current = undefined; }, []);
  return was;
}
export const BadgeSlotProvider = BadgeSlotContext.Provider;

/** A slot with its own history, for a host that renders one per item (each keyed tab of a TabBar or Tabs). */
export function BadgeSlot({ content, children }: { content: ReactNode; children: ReactNode }) {
  return <BadgeSlotProvider value={useSlotHistory(content)}>{children}</BadgeSlotProvider>;
}

/** For a Badge: whether its nearest slot committed empty before this commit (false without a host, or a new host). */
export function useBadgeSlot(): SlotHistory | null {
  return useContext(BadgeSlotContext);
}
