import type { MouseEvent } from 'react';

/** A click the browser is to follow itself: with a modifier or another button it opens a tab or a window, or saves. */
export const opensElsewhere = (e: MouseEvent) => e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey;
