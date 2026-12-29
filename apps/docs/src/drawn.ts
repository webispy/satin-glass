/* What the prerendered introduction was drawn with: the language and the display settings as its inline script read them
   (prerender.mjs), each the address's or the saved word, none where neither says. The app's first render takes these,
   not the storage again, which another tab may have changed since: it takes the page over as it is, and the providers
   read again once it has. Not there in a document the app draws itself. */
declare global { interface Window { sgDrawn?: Record<string, string> } }
export const drawnWith = (k: string): string | null => (typeof window === 'undefined' ? null : window.sgDrawn?.[k] ?? null);
export const wasDrawn = () => typeof window !== 'undefined' && !!window.sgDrawn;
