/* Every context of the package is made here, so that whichever part of it a bundle keeps (a component, or a hook
   alone), it keeps the check below with it.

   Two copies of this package in one page (an app's own beside another that a dependency resolved, or a bundler that
   reached the package by two paths) each keep their own module state and contexts: the open tooltip and hover
   card, the open anchored panels, a form's checks and resets, a Toaster and the useToast of the other copy. The
   copies' components then do not see each other (two tooltips open at once, a toast that never shows). Core shares
   its layer stack between copies (#395 M4); this state is spread over many modules, so the second copy says so once
   instead (#460 L5). The mark is on the document, not globalThis, so a test runner that gives each file a fresh
   document starts clean. Limits: a copy older than this check leaves no mark, so it goes unnoticed beside a newer
   one; a bundle that keeps no context of a copy (a plain function alone) does not count it; and a development server
   that re-runs this module in place (hot reload of the library's own source) counts it again. Internal: not
   exported from the package. */
import { createContext as reactContext, type Context } from 'react';

const COPY = Symbol.for('satin-glass.react.copy');
let counted = false;
function countCopy() {
  if (counted || typeof document === 'undefined') return;
  counted = true;
  const d = document as unknown as Record<symbol, number | undefined>;
  const n = (d[COPY] ?? 0) + 1;
  d[COPY] = n;
  if (n === 2) console.warn('@satin-glass/react: a second copy of this package is loaded in this page. Tooltips, hover cards, menus, toasts and form checks of one copy do not see those of the other. Install one copy (check with `npm ls @satin-glass/react`, or dedupe it in your bundler).');
}

/** React's createContext, counting this copy of the package as it makes the context */
export function createContext<T>(value: T): Context<T> {
  countCopy();
  return reactContext(value);
}
