/* The gallery (gallery/): every component as it looks and behaves, in demos, by page. Options and specs are in the
   reference (reference/), the introduction at the site's root. */
import { StrictMode, Suspense, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
/* the font is served with the docs, not from a CDN, so that no page load waits on another site (#170) */
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@satin-glass/react/styles.css';
import './docs.css';
import { SearchField, SidebarItem, SidebarSection } from '@satin-glass/react';
import { ROUTES, GROUPS, placeOf, prefetchPages, type Route } from './routes';
import { LangProvider, useLang, useT } from './i18n';
import { Frame, Themed } from './frame';
import { PageBoundary } from './boundary';
import { NotFound } from './not-found';
import { LEGACY_API } from './legacy';
import { keepScroll, returning } from './scroll';
import { MatchStatus, Matches } from './find';
import { searchKey } from './search';
import { opensElsewhere } from './keys';

/* the pages in sidebar sections, one per group, in the routes' order */
const SECTIONS = ROUTES.reduce<{ group: Route['group']; routes: Route[] }[]>((acc, r) => {
  const last = acc.at(-1);
  if (last && last.group === r.group) last.routes.push(r); else acc.push({ group: r.group, routes: [r] });
  return acc;
}, []);

function useHash() {
  const [h, setH] = useState(() => location.hash);
  useEffect(() => { const on = () => setH(location.hash); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  return h;
}

const LIST = '.docs__nav .sg-sidebar__scroll';   /* not the drawer's links to the documents, a <nav> above it */

/* The open page's row comes into the sidebar's list as a page opens (on load, by a link in a page, Back or Forward) and
   when the list's height changes (the window made shorter). One out of the list's view goes to its middle, as in the
   reference and in the drawer as it opens; one cut by an edge, or under the fade there (the list's own scroll-padding
   says how far that reaches), moves only as far as it takes to clear it, unless the pointer is on it: a row just
   pressed stays under the hand. One in view stays where it is. The list alone scrolls, never animated. Not in a narrow
   window: the drawer places its row itself as it opens (frame.tsx).
   A search (`k`) shows its matches from the first; when it is cleared the pages come back, in the drawer too, with the
   open one's row in view. */
function useRowInView(page: string | undefined, k: string) {
  const searched = useRef(false);
  useLayoutEffect(() => {
    const list = document.querySelector<HTMLElement>(LIST);
    if (!list) return;
    if (k) { searched.current = true; list.scrollTop = 0; return; }
    const place = (back = false) => {
      const row = list.querySelector<HTMLElement>('.sg-sidebar__item[aria-current="page"]');
      if (!row || (!back && matchMedia('(max-width: 900px)').matches)) return;
      const r = row.getBoundingClientRect(), lr = list.getBoundingClientRect(), cs = getComputedStyle(list);
      const top = lr.top + (parseFloat(cs.scrollPaddingTop) || 0), bottom = lr.bottom - (parseFloat(cs.scrollPaddingBottom) || 0);
      if (r.bottom <= lr.top || r.top >= lr.bottom) list.scrollTop += r.top - lr.top - (lr.height - r.height) / 2;
      else if (row.matches(':hover')) return;
      else if (r.top < top) list.scrollTop -= top - r.top;
      else if (r.bottom > bottom) list.scrollTop += r.bottom - bottom;
    };
    place(searched.current);
    searched.current = false;
    const seen = new ResizeObserver(() => place());
    seen.observe(list);
    return () => seen.disconnect();
  }, [page, k]);
}

/* The sidebar's search. A row chosen in its matches opens first, and the search is cleared as the address changes, so
   the pages come back with the new one's row in view. That row takes the focus the chosen one had (gone with the
   matches), as if the page had been chosen from the list; in the drawer, which closes, the frame gives it to the menu
   button. A row that leads where the address already is changes nothing by itself: the reader is taken there again. */
function useSearch(hash: string) {
  const [q, setQ] = useState('');
  const chosen = useRef<{ to: string; held: boolean } | null>(null), refocus = useRef(false);
  const arrive = () => {
    const c = chosen.current;
    if (!c) return;
    chosen.current = null; refocus.current = c.held;
    setQ('');
    /* a page with no section named: its top, from further down the same page too */
    if (c.to.split('/').length < 3) scrollTo(0, 0);
  };
  useLayoutEffect(arrive, [hash]);
  useLayoutEffect(() => {
    if (q || !refocus.current) return;
    refocus.current = false;
    document.querySelector<HTMLElement>(`${LIST} .sg-sidebar__item[aria-current="page"]`)?.focus({ preventScroll: true });
  }, [q]);
  const choose = (close: () => void) => (e: MouseEvent<HTMLElement>, to: string) => {
    if (opensElsewhere(e)) return;
    const held = e.currentTarget === document.activeElement && !matchMedia('(max-width: 900px)').matches;
    close();
    /* the reference: cleared as this document is left, for a reader who comes back to it as it was */
    if (!to.startsWith('#')) { addEventListener('pagehide', () => setQ(''), { once: true }); return; }
    chosen.current = { to, held };
    if (to !== location.hash) return;
    e.preventDefault();   /* followed, it would lose the entry its place in Firefox (scroll.ts) */
    document.getElementById(`demo-${to.split('/')[2]}`)?.scrollIntoView({ block: 'start' });
    arrive();
  };
  /* what is said of a search that finds nothing waits until the typing rests: a Korean syllable half composed ("ㅍ" on
     the way to "표") matches nothing for a moment, and is not to be announced */
  const k = searchKey(q);
  const [said, say] = useState('');
  useEffect(() => {
    say('');   /* a search come back to within the wait is new again */
    if (!k) return;
    const id = setTimeout(() => say(k), 400);
    return () => clearTimeout(id);
  }, [k]);
  return { q, setQ, k, said: said === k ? k : '', choose };
}

function Gallery() {
  const hash = useHash();
  const t = useT(), lang = useLang();
  /* none: an address that names no page */
  const place = placeOf(hash), current = place?.route, Current = current?.el;
  useEffect(() => { prefetchPages(); }, []);
  const { q, setQ, k, said, choose } = useSearch(hash);
  useRowInView(current?.id, k);
  /* Escape clears in every engine (Firefox leaves the text of a search field), from the field and from a match, whose
     focus goes back to the field; with text there it does not close the drawer as well. The one that ends a
     composition is the input method's. Heard on the sidebar, before the frame hears it for the drawer */
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('.docs__nav');
    if (!q || !nav) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || e.keyCode === 229) return;
      e.preventDefault(); e.stopPropagation(); setQ('');
      nav.querySelector<HTMLElement>('.ref__search input')?.focus();
    };
    nav.addEventListener('keydown', onKey, true);
    return () => nav.removeEventListener('keydown', onKey, true);
  }, [q, setQ]);
  const search = (
    <div className="ref__search">
      <SearchField aria-label={t({ en: 'Find a component or page', ko: '컴포넌트나 페이지 찾기' })} placeholder="Tooltip, Stepper…" value={q}
        onChange={(e) => setQ(e.target.value)} />
    </div>
  );
  /* #/page/section: the section, whenever the hash names one (a link, Back, Forward), once the page has drawn it — after
     the frame has scrolled a new page to the top (its effect runs before this one). One the page does not have leaves it
     at its top. The old API tab (#/page/api, of the pages that had one) is in the reference now: the page's demos. A
     reader who comes back to it (Back, a reload) gets the place they left instead (scroll.ts). */
  const sub = place?.section ?? '';
  useEffect(() => {
    if (!sub || !current) return;
    /* replaced without a hashchange, so the hash it keeps is told: the same link followed again is then a change */
    if (sub === 'api' && Object.hasOwn(LEGACY_API, current.id)) { history.replaceState(history.state, '', `#/${current.id}`); dispatchEvent(new HashChangeEvent('hashchange')); return; }
    if (returning()) return;
    let f = 0;
    const until = performance.now() + 10000;   /* the page's code may still be loading */
    const find = () => {
      /* the shown page's section: while the next page loads, the last one stays in the document, hidden */
      const el = document.getElementById(`demo-${sub}`);
      if (el?.getClientRects().length) el.scrollIntoView({ block: 'start' });
      /* not there: only while the page's code loads (its place stands empty) is there more to come */
      else if (document.querySelector('main .docs__page:empty') && performance.now() < until) f = requestAnimationFrame(find);
    };
    f = requestAnimationFrame(find);
    return () => cancelAnimationFrame(f);
  }, [hash]);
  return (
    <Frame doc="gallery" label={t({ en: 'Gallery', ko: '갤러리' })} title={!current ? t({ en: 'Page not found', ko: '페이지를 찾을 수 없음' }) : current.id === 'overview' ? undefined : t(current.label)} page={current?.id ?? hash} hash={hash} extra={search} nav={(close) => (
      <>
        {k ? <Matches k={k} current={current?.id} choose={choose(close)} /> : SECTIONS.map(({ group, routes }) => (
          <SidebarSection key={group} header={t(GROUPS[group])}>
            {routes.map((p) => <SidebarItem key={p.id} href={`#/${p.id}`} icon={<p.icon />} selected={p.id === current?.id} onClick={close}>{t(p.label)}</SidebarItem>)}
          </SidebarSection>
        ))}
        <div role="status" className="find__status">{said && <MatchStatus k={said} />}</div>
      </>
    )}>
      {/* a page loads on first visit; until then its place stays empty (no spinner for a local chunk) */}
      <PageBoundary page={current?.id ?? hash}>{Current ? <Suspense fallback={<div className="docs__page" />}><Current key={lang} /></Suspense> : <NotFound doc="gallery" hash={hash} />}</PageBoundary>
    </Frame>
  );
}

keepScroll();
createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Themed><Gallery /></Themed></LangProvider></StrictMode>);
