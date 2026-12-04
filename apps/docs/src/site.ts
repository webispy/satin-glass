/* The docs site is three documents: the introduction at the root, the gallery (gallery/: how each component looks
   and behaves) and the reference (reference/: each component's options and spec, and the guides). Each HTML file names
   its document on <html data-doc>, and these helpers build links between them that work under any base path (the
   GitHub Pages project path, vite preview, the dev server): relative to the current document, never absolute. */
export type Doc = 'home' | 'gallery' | 'reference';

export const DOC: Doc = ((): Doc => {
  const d = typeof document !== 'undefined' ? document.documentElement.dataset.doc : undefined;
  return d === 'gallery' || d === 'reference' ? d : 'home';
})();

/* the site's root, relative to this document: the gallery and the reference sit one folder down */
export const ROOT = DOC === 'home' ? './' : '../';

/** A file in the site's root (public/): the logo, icons. */
export const asset = (name: string) => `${ROOT}${name}`;

/** A link to another document (or this one), with the given query and hash: `href('reference', '#/Button', q)`. */
export function href(doc: Doc, hash = '', query = '') {
  const path = doc === 'home' ? ROOT : `${ROOT}${doc}/`;
  const q = query && !query.startsWith('?') ? `?${query}` : query;
  return `${path}${q}${hash}`;
}
