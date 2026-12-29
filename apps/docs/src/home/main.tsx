/* The introduction (the site's root): what Satin Glass is, the two ways in — the gallery, to see each component
   working, and the reference, to look up its options and spec — then how to install it and the six principles
   (home/home.tsx). Before anything renders, an old link (from when the docs were one app here, #/page) goes on to
   where the same thing is now, keeping its query (?lang=ko&mode=dark). */
import { createRoot, hydrateRoot } from 'react-dom/client';
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@satin-glass/react/styles.css';
import '../docs.css';
import { LEGACY, legacyLink } from '../legacy';
import { HomeApp } from './home';

const moved = () => legacyLink(location.hash, location.search, LEGACY);

/* the built page's own script has done this already (prerender.mjs), before the page showed */
const to = moved();
if (to) location.replace(to);
else {
  /* an old link followed from this page itself (only the hash changes) */
  addEventListener('hashchange', () => { const next = moved(); if (next) location.replace(next); });
  if (['#/', '#/overview', '#overview'].includes(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
  /* the built page comes drawn, in the reader's language and theme (prerender.mjs), and is taken over; the dev server's
     comes empty */
  const root = document.getElementById('root')!;
  if (root.firstElementChild) hydrateRoot(root, <HomeApp />); else createRoot(root).render(<HomeApp />);
}
