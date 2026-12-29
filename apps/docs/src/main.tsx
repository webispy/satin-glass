/* The gallery (gallery/): every component as it looks and behaves, in demos, by page. Options and specs are in the
   reference (reference/), the introduction at the site's root. */
import { StrictMode, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
/* the font is served with the docs, not from a CDN, so that no page load waits on another site (#170) */
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@satin-glass/react/styles.css';
import './docs.css';
import { SidebarItem, SidebarSection } from '@satin-glass/react';
import { ROUTES, GROUPS, placeOf, prefetchPages, type Route } from './routes';
import { LangProvider, useLang, useT } from './i18n';
import { Frame, Themed } from './frame';
import { PageBoundary } from './boundary';
import { NotFound } from './not-found';
import { LEGACY_API } from './legacy';
import { keepScroll, returning } from './scroll';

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

function Gallery() {
  const hash = useHash();
  const t = useT(), lang = useLang();
  /* none: an address that names no page */
  const place = placeOf(hash), current = place?.route, Current = current?.el;
  useEffect(() => { prefetchPages(); }, []);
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
    <Frame doc="gallery" label={t({ en: 'Gallery', ko: '갤러리' })} title={!current ? t({ en: 'Page not found', ko: '페이지를 찾을 수 없음' }) : current.id === 'overview' ? undefined : t(current.label)} page={current?.id ?? hash} hash={hash} nav={(close) => (
      <>
        {SECTIONS.map(({ group, routes }) => (
          <SidebarSection key={group} header={t(GROUPS[group])}>
            {routes.map((p) => <SidebarItem key={p.id} href={`#/${p.id}`} icon={<p.icon />} selected={p.id === current?.id} onClick={close}>{t(p.label)}</SidebarItem>)}
          </SidebarSection>
        ))}
      </>
    )}>
      {/* a page loads on first visit; until then its place stays empty (no spinner for a local chunk) */}
      <PageBoundary page={current?.id ?? hash}>{Current ? <Suspense fallback={<div className="docs__page" />}><Current key={lang} /></Suspense> : <NotFound doc="gallery" hash={hash} />}</PageBoundary>
    </Frame>
  );
}

keepScroll();
createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Themed><Gallery /></Themed></LangProvider></StrictMode>);
