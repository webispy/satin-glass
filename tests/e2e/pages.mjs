// Every docs page, by its hash, read from the docs' route manifest (apps/docs/src/routes.ts) so that a new page is
// checked by every suite that walks all pages. Guarded: a list that cannot be read must not pass by checking nothing.
//
// E2E_PAGES=charts,lab narrows PAGES to those pages (a pull request's CI sets it to the pages its change can reach:
// tests/e2e/affected.mjs). Unset or empty: every page. An id the router does not know ends the suite here, so a typo
// or a page renamed away fails loudly instead of checking nothing. `reference` names the reference's pages
// (SITE_PAGES below), which the walk otherwise leaves out of a narrowed run.
import { readFileSync } from 'node:fs';

export const ALL_PAGES = [...readFileSync(new URL('../../apps/docs/src/routes.ts', import.meta.url), 'utf8').matchAll(/\{ id: '([a-z0-9-]+)', label:/g)].map((m) => m[1]);
if (ALL_PAGES.length < 15) throw new Error(`found only ${ALL_PAGES.length} docs pages in apps/docs/src/routes.ts`);

/* the reference's guides, from the list its page registers them in */
const LIST = /\bconst GUIDES\b[^=]*=\s*\[([\s\S]*?)\n\];/.exec(readFileSync(new URL('../../apps/docs/src/reference/main.tsx', import.meta.url), 'utf8'))?.[1] ?? '';
export const GUIDES = [...LIST.matchAll(/\bid:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
if (GUIDES.length < 4) throw new Error(`found only ${GUIDES.length} guides in apps/docs/src/reference/main.tsx`);
/* each guide's name in the list, { en, ko }, which its own title says too */
export const GUIDE_NAMES = Object.fromEntries([...LIST.matchAll(/\bid:\s*'([a-z0-9-]+)',\s*label:\s*\{\s*en:\s*'([^']+)',\s*ko:\s*'([^']+)'/g)].map(([, id, en, ko]) => [id, { en, ko }]));
if (GUIDES.some((g) => !GUIDE_NAMES[g])) throw new Error(`no name read for the guides ${GUIDES.filter((g) => !GUIDE_NAMES[g]).join(', ')} in apps/docs/src/reference/main.tsx`);

const asked = (process.env.E2E_PAGES ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const unknown = asked.filter((id) => id !== 'reference' && !ALL_PAGES.includes(id));
if (unknown.length) throw new Error(`E2E_PAGES names pages apps/docs/src/routes.ts does not have: ${unknown.join(', ')} (it has ${ALL_PAGES.join(', ')})`);
/* true when the run checks only some pages: a suite's checks over the whole walk (counts it must reach) read this.
   Every page named is every page: those checks stay */
export const NARROWED = asked.length > 0 && ALL_PAGES.some((id) => !asked.includes(id));
/* in the router's order, each once */
export const PAGES = NARROWED ? ALL_PAGES.filter((id) => asked.includes(id)) : ALL_PAGES;

/* The other two documents, which suites that walk every page (the render matrix, axe) walk too: the introduction,
   and the reference's kinds of page (its index, a component's entry, a type's, the guides). Each with the URL path,
   the hash and what shows once it is up. None when the run is narrowed, but the reference's when E2E_PAGES names
   `reference`. */
const SITE = [
  { id: 'home', path: '/', hash: '', ready: '.home__main' },
  { id: 'reference', path: '/reference/', hash: '#/', ready: 'main .docs__page .specs__list' },
  /* opened at its parts, so that the style tables, folded otherwise, are drawn too */
  { id: 'reference/Button', path: '/reference/', hash: '#/Button/parts', ready: 'main .docs__page .spec__part' },
  { id: 'reference/DataTable', path: '/reference/', hash: '#/DataTable', ready: 'main .docs__page .api' },
  { id: 'reference/Column', path: '/reference/', hash: '#/Column', ready: 'main .docs__page .api' },
  ...GUIDES.map((g) => ({ id: `reference/guide/${g}`, path: '/reference/', hash: `#/guide/${g}`, ready: 'main .docs__page section' })),
];
/* narrowed, only the reference's pages, and only when E2E_PAGES names `reference` (its option tables changed) */
export const SITE_PAGES = !NARROWED ? SITE : asked.includes('reference') ? SITE.filter((pg) => pg.path === '/reference/') : [];
/* every page a whole-site walk opens: the gallery's (by id) and the others; `url(origin, query)`, `ready` (the
   selectors that each match a shown element once it is up: a page still loading keeps the last one, hidden), and
   `fresh` for one to load anew (a reference entry after another changes only the hash, and the last one's parts
   would pass for this one's) */
export const WALK = [
  /* a gallery page is up when the sidebar marks it and its page has drawn: a hash change alone keeps the last page's */
  ...PAGES.map((id) => ({ id, url: (origin, q = '') => `${origin}/gallery/${q}#/${id}`, ready: [`.docs__nav a[aria-current="page"][href="#/${id}"]`, 'main .docs__page:not([role="alert"]) > *'] })),
  ...SITE_PAGES.map((pg) => ({ id: pg.id, url: (origin, q = '') => `${origin}${pg.path}${q}${pg.hash}`, ready: [pg.ready], fresh: true })),
];

/* the foundation specimens, which axe walks past (colour swatches and type samples are shown, not read) */
export const SPECIMENS = ['material', 'colors', 'type', 'motion'];
/* how much of the whole walk (every gallery page, the introduction, the reference's pages) this run's is, leaving out
   the pages a suite skips: the runner scales the estimates of the suites that walk WALK by it (the render matrix,
   axe, which skips SPECIMENS). 0 when every page the suite walks is skipped */
export const walkShare = (skip = []) => WALK.filter((x) => !skip.includes(x.id)).length / [...ALL_PAGES, ...SITE.map((pg) => pg.id)].filter((id) => !skip.includes(id)).length;

/* a suite with a list of its own (spec/focus.spec.mjs): the pages of it the run asks for; none of them asked, the whole list,
   so a suite the runner was told to run never passes having opened nothing */
export const within = (list) => {
  const mine = list.filter((id) => PAGES.includes(id));
  return mine.length ? mine : list;
};
