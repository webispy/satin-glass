/* The gallery (gallery/): every component as it looks and behaves, in demos, by page. Options and specs are in the
   reference (reference/), the introduction at the site's root. */
import { Component, StrictMode, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
/* the font is served with the docs, not from a CDN, so that no page load waits on another site (#170) */
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css';
import '@satin-glass/react/styles.css';
import './docs.css';
import { Button, SidebarItem, SidebarSection } from '@satin-glass/react';
import { ROUTES, GROUPS, routeFor, prefetchPages, type Route } from './routes';
import { LangProvider, useLang, useT } from './i18n';
import { Frame, Themed } from './frame';

/* the pages in sidebar sections, one per group, in the routes' order */
const SECTIONS = ROUTES.reduce<{ group: Route['group']; routes: Route[] }[]>((acc, r) => {
  const last = acc.at(-1);
  if (last && last.group === r.group) last.routes.push(r); else acc.push({ group: r.group, routes: [r] });
  return acc;
}, []);

function useHash() {
  const read = () => location.hash.replace(/^#\/?/, '') || 'overview';
  const [h, setH] = useState(read);
  useEffect(() => { const on = () => setH(read()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  return h;
}

/* a page whose code failed to load (a network error while fetching or prefetching it) says so and offers a reload,
   instead of taking the whole docs app down with it. Another page clears it. Not keyed by the page: a page left while
   the next one loads stays mounted, hidden, and must come back as it was (edge cases check it) */
class PageBoundary extends Component<{ page: string; children: ReactNode }, { failed: boolean; page: string }> {
  state = { failed: false, page: this.props.page };
  static getDerivedStateFromError() { return { failed: true }; }
  static getDerivedStateFromProps(p: { page: string }, s: { failed: boolean; page: string }) { return p.page === s.page ? null : { failed: false, page: p.page }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return <div className="docs__page" role="alert"><p>Couldn’t load this page. · 이 페이지를 불러오지 못했습니다.</p><Button onClick={() => location.reload()}>Reload · 다시 불러오기</Button></div>;
  }
}

function Gallery() {
  const page = useHash();
  const t = useT(), lang = useLang();
  const current = routeFor(page) ?? ROUTES.find((r) => r.id === 'overview')!;
  const Current = current.el;
  useEffect(() => { prefetchPages(); }, []);
  /* #/page/section: the section, whenever the hash names one (a link, Back, Forward), once the page has drawn it — after
     the frame has scrolled a new page to the top (its effect runs before this one). The old API tab (#/page/api) is
     in the reference now: the page's demos. */
  const sub = page.split('/')[1] ?? '';
  useEffect(() => {
    if (!sub) return;
    /* replaced without a hashchange, so the hash it keeps is told: the same link followed again is then a change */
    if (sub === 'api') { history.replaceState(history.state, '', `#/${current.id}`); dispatchEvent(new HashChangeEvent('hashchange')); return; }
    let f = 0;
    const until = performance.now() + 10000;   /* the page's code may still be loading */
    const find = () => {
      /* the shown page's section: while the next page loads, the last one stays in the document, hidden */
      const el = document.getElementById(`demo-${sub}`);
      if (el?.getClientRects().length) el.scrollIntoView({ block: 'start' });
      else if (performance.now() < until) f = requestAnimationFrame(find);
    };
    f = requestAnimationFrame(find);
    return () => cancelAnimationFrame(f);
  }, [page]);
  return (
    <Frame doc="gallery" label={t({ en: 'Gallery', ko: '갤러리' })} title={current.id === 'overview' ? undefined : t(current.label)} page={current.id} nav={(close) => (
      <>
        {SECTIONS.map(({ group, routes }) => (
          <SidebarSection key={group} header={t(GROUPS[group])}>
            {routes.map((p) => <SidebarItem key={p.id} href={`#/${p.id}`} icon={<p.icon />} selected={p.id === current.id} onClick={close}>{t(p.label)}</SidebarItem>)}
          </SidebarSection>
        ))}
      </>
    )}>
      {/* a page loads on first visit; until then its place stays empty (no spinner for a local chunk) */}
      <PageBoundary page={current.id}><Suspense fallback={<div className="docs__page" />}><Current key={lang} /></Suspense></PageBoundary>
    </Frame>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><LangProvider><Themed><Gallery /></Themed></LangProvider></StrictMode>);
