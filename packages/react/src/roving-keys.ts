import type { KeyboardEvent } from 'react';

/** Arrow keys / Home / End move and select, skipping disabled items. Right to left, the left and right arrows swap
    (the next item is to the left), as in ChipGroup and Tabs; up and down do not. `upDown`: whether up and down move
    too, as in a radio group (SegmentedControl); a horizontal tablist (TabBar) leaves them to the page, which then
    scrolls past the bar (APG tabs pattern, #389). They go on from the item in focus, which is not the selected one when
    the app declined it, or has not committed it yet; from `current` when the focus is on none */
export function rovingKeys(e: KeyboardEvent<HTMLElement>, count: number, current: number, select: (i: number) => void, disabled: (i: number) => boolean = () => false, upDown = true) {
  const k = e.key, side = k === 'ArrowRight' ? 1 : k === 'ArrowLeft' ? -1 : 0;
  const dir = side ? (getComputedStyle(e.currentTarget).direction === 'rtl' ? -side : side) : !upDown ? 0 : k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : 0;
  const scan = (from: number, step: number) => {
    for (let n = 0, i = from; n < count; n++, i = (i + step + count) % count) if (!disabled(i)) return i;
    return -1;
  };
  const el = e.currentTarget, items = () => Array.from(el.querySelectorAll<HTMLElement>(':scope > [data-sg-item]'));
  const focused = items().indexOf(e.target as HTMLElement), from = focused < 0 ? current : focused;
  let next = -1;
  if (dir) next = scan((from + dir + count) % count, dir);
  else if (k === 'Home') next = scan(0, 1);
  else if (k === 'End') next = scan(count - 1, -1);
  if (next < 0) return;
  e.preventDefault();
  const to = items()[next];
  select(next);
  /* the app may have changed the items there and then: where that one is gone or disabled, the one selected now */
  (to?.isConnected && !to.matches(':disabled') ? to : items().find((i) => i.matches('[aria-checked="true"], [aria-selected="true"]')))?.focus();
}
