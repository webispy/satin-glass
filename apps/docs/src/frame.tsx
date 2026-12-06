/* What the three documents share: the display settings (and the theme they make), the links between the documents,
   and the frame of the gallery and the reference — a sidebar (a drawer on narrow screens) beside a page, with the
   floating top bar of display settings. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ThemeProvider, createTheme, Sidebar, Glass, IconButton, Drawer, Popover, Toaster, type GrooveStyle, type ThemeMode } from '@satin-glass/react';
import type { MotionName } from '@satin-glass/tokens';
import { ExternalLink, Menu as MenuIcon, SlidersHorizontal, X } from 'lucide-react';
import { DisplaySettingsProvider, DisplaySettingsList, LanguageSwitch, useDisplaySettings, type DisplaySettings } from './settings';
import { intlLocale, useLang, useT } from './i18n';
import { asset, href, type Doc } from './site';

/* The display settings come from the URL (?mode=dark&hc=1&rt=1&rm=1&motion=calm&grooves=flat; the test matrix and
   shared links set them) and every change is written back to it (only what differs from the default), so that a
   reload, and a link to another document built from it, keeps what the reader chose. The URL is the only carrier: a
   saved choice would leak from one test into the next in the same browser. The language keeps its own saved choice
   (i18n.tsx). */
const DEFAULTS = { mode: 'system', motion: 'lively', grooves: 'inset' } as const;

function useDisplayState(): DisplaySettings {
  const q = new URLSearchParams(location.search);
  const [mode, setMode] = useState<ThemeMode>(() => (['light', 'dark', 'system'].includes(q.get('mode') ?? '') ? q.get('mode') as ThemeMode : DEFAULTS.mode));
  const [hc, setHc] = useState(q.get('hc') === '1');
  const [rt, setRt] = useState(q.get('rt') === '1');
  const [rm, setRm] = useState(q.get('rm') === '1');
  const [motion, setMotion] = useState<MotionName>(() => (['calm', 'lively', 'playful'].includes(q.get('motion') ?? '') ? q.get('motion') as MotionName : DEFAULTS.motion));
  const [grooves, setGrooves] = useState<GrooveStyle>(q.get('grooves') === 'flat' ? 'flat' : 'inset');
  const first = useRef(true);
  /* Back and Forward bring an earlier URL, with the settings it had: take them up again, so the page and its URL agree */
  useEffect(() => {
    const on = () => {
      const p = new URLSearchParams(location.search);
      setMode(['light', 'dark', 'system'].includes(p.get('mode') ?? '') ? p.get('mode') as ThemeMode : DEFAULTS.mode);
      setHc(p.get('hc') === '1'); setRt(p.get('rt') === '1'); setRm(p.get('rm') === '1');
      setMotion(['calm', 'lively', 'playful'].includes(p.get('motion') ?? '') ? p.get('motion') as MotionName : DEFAULTS.motion);
      setGrooves(p.get('grooves') === 'flat' ? 'flat' : 'inset');
    };
    addEventListener('popstate', on);
    return () => removeEventListener('popstate', on);
  }, []);
  useEffect(() => {
    /* the first render keeps the URL as it came (a link with ?mode=system stays so) */
    if (first.current) { first.current = false; return; }
    const u = new URL(location.href);
    writeSettings(u.searchParams, { mode, hc, rt, rm, motion, grooves });
    history.replaceState(history.state, '', u);
  }, [mode, hc, rt, rm, motion, grooves]);
  return { mode, setMode, motion, setMotion, grooves, setGrooves, hc, setHc, rm, setRm, rt, setRt };
}

type Values = Pick<DisplaySettings, 'mode' | 'hc' | 'rt' | 'rm' | 'motion' | 'grooves'>;
function writeSettings(p: URLSearchParams, s: Values) {
  const put = (k: string, v: string | null) => { if (v === null) p.delete(k); else p.set(k, v); };
  put('mode', s.mode === DEFAULTS.mode ? null : s.mode);
  put('hc', s.hc ? '1' : null);
  put('rt', s.rt ? '1' : null);
  put('rm', s.rm ? '1' : null);
  put('motion', s.motion === DEFAULTS.motion ? null : s.motion);
  put('grooves', s.grooves === DEFAULTS.grooves ? null : s.grooves);
}

/** Links to the other documents (or this one) carrying the language and display settings now in use, and whatever
    else the URL carries (?prefetch=1): `site('reference', '#/Button')`. */
export function useSite() {
  const s = useDisplaySettings(), lang = useLang();
  return useCallback((doc: Doc, hash = '') => {
    const p = new URLSearchParams(location.search);
    p.set('lang', lang);
    writeSettings(p, s);
    return href(doc, hash, p.toString());
  }, [s, lang]);
}

/* The theme sits on ThemeProvider's element, so the page's own background (what shows when the page rubber-bands past
   its ends, and the browser's scrollbars and form controls) would stay the browser's default, light grey even in the
   dark theme. Paint the document with the theme's background and colour scheme, and again whenever the theme changes
   (the settings, or the system's appearance under 'system'). */
function usePageColours() {
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>('#root > .sg-root');
    if (!el) return;
    const root = document.documentElement;
    const paint = () => {
      root.style.backgroundColor = getComputedStyle(el).getPropertyValue('--sg-bg').trim();
      root.style.colorScheme = el.dataset.sgTheme?.startsWith('dark') ? 'dark' : 'light';
    };
    paint();
    const mo = new MutationObserver(paint);
    mo.observe(el, { attributes: true, attributeFilter: ['data-sg-theme', 'style'] });
    return () => mo.disconnect();
  }, []);
}
function PageColours() { usePageColours(); return null; }

/** The display settings and the theme they make, for one document. */
export function Themed({ children }: { children: ReactNode }) {
  const display = useDisplayState();
  const lang = useLang();
  const { mode, hc, rt, rm, motion, grooves } = display;
  /* the reader's language for every component's dates, numbers and built-in words */
  const theme = useMemo(() => createTheme({ mode, contrast: hc ? 'more' : 'standard', reduceTransparency: rt, reduceMotion: rm ? true : 'system', motion, grooves, locale: intlLocale(lang) }), [mode, hc, rt, rm, motion, grooves, lang]);
  return (
    <DisplaySettingsProvider value={display}>
      <ThemeProvider theme={theme} style={{ minHeight: '100vh' }}>
        <PageColours />
        <Toaster>{children}</Toaster>
      </ThemeProvider>
    </DisplaySettingsProvider>
  );
}

/* narrow screens: the navigation is a drawer over the page */
export function useNarrow(query = '(max-width: 900px)') {
  const [m, setM] = useState(() => typeof matchMedia !== 'undefined' && matchMedia(query).matches);
  useEffect(() => { const q = matchMedia(query), on = () => setM(q.matches); q.addEventListener('change', on); return () => q.removeEventListener('change', on); }, [query]);
  return m;
}

/** The display settings: a button in the site's header that opens them all in a popover. */
export function SettingsControls() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [btn, setBtn] = useState<HTMLButtonElement | null>(null);
  const narrow = useNarrow();
  return (
    <>
      <IconButton ref={setBtn} className="docs__settings-btn" variant="plain" icon={<SlidersHorizontal />} label={t({ en: 'Display settings', ko: '표시 설정' })} aria-expanded={open} onClick={() => setOpen((v) => !v)} />
      {/* solid, as reduce transparency draws it: open over a page of glass samples it would be a seventh large blurred
          surface with the header and the sidebar (design-language §3) */}
      <Popover open={open} onClose={() => setOpen(false)} anchor={btn} placement="bottom-end" className="sg-reduce-transparency" aria-label={t({ en: 'Display settings', ko: '표시 설정' })}>
        <div style={{ width: 300 }}>
          <DisplaySettingsList header={t({ en: 'Display settings', ko: '표시 설정' })} />
        </div>
      </Popover>
    </>
  );
}

/** The site's header, the same on all three documents and fixed to the window at every width (when the page
    rubber-bands at its ends, the header stays put): the brand (home), the documents — the open one marked, as a site's
    top navigation marks its section — and GitHub, the page's contents where the rail is hidden, then the language and
    the display settings. Moving between documents changes the whole screen, so it sits above the screen, not inside a
    document's sidebar. On narrow screens a menu takes the documents' place (`menu`: the frame's drawer; without it, on
    the introduction, a drawer of the documents) and the language is among the settings. */
export function SiteHeader({ doc, inert, menu }: { doc: Doc; inert?: boolean; menu?: { ref: React.Ref<HTMLButtonElement>; open: boolean; toggle: () => void; label: string } }) {
  const t = useT(), site = useSite();
  const docs: { id: Doc; label: string }[] = [
    { id: 'home', label: t({ en: 'Home', ko: '홈' }) },
    { id: 'gallery', label: t({ en: 'Gallery', ko: '갤러리' }) },
    { id: 'reference', label: t({ en: 'Reference', ko: '레퍼런스' }) },
  ];
  return (
    <>
    {/* the first stop of Tab, shown only then: past the header and the sidebar's list (a hundred and more entries in the
        reference) to the page. A button, not a link: the documents route by the hash, which a #main would change */}
    <button type="button" className="skip-link" inert={inert || undefined}
      onClick={() => document.getElementById('content')?.focus()}>{t({ en: 'Skip to content', ko: '본문으로 건너뛰기' })}</button>
    <header className="site-head" inert={inert || undefined}>
      {/* a glass bar floating 12 px from the edges, as the sidebar is: the page shows through it as it scrolls under */}
      <Glass className="site-head__bar">
      <a className="site-head__brand" href={site('home')}>
        <img src={asset('logo-64.png')} alt="" width={32} height={32} />
        <b>Satin Glass</b>
      </a>
      {/* narrow screens: after the brand, where the document links are on wide ones, the menu: the document's pages
          (and the documents) in a drawer */}
      {menu
        ? <IconButton ref={menu.ref} className="site-head__menu" variant="plain" icon={<MenuIcon />} label={menu.label} aria-expanded={menu.open} aria-controls="docs-nav" onClick={menu.toggle} />
        : <SiteMenu />}
      <nav className="site-head__nav" aria-label={t({ en: 'Site', ko: '사이트' })}>
        {docs.map((d) => <a key={d.id} href={site(d.id)} aria-current={d.id === doc ? 'page' : undefined}>{d.label}</a>)}
        <a href="https://github.com/webispy/satin-glass">GitHub</a>
      </nav>
      {doc !== 'home' && <div id="docs-contents-head" className="site-head__contents" />}
      <div className="site-head__end"><LanguageSwitch /><SettingsControls /></div>
      </Glass>
    </header>
    <div className="site-head__space" aria-hidden="true" />
    </>
  );
}

/* the introduction's menu on narrow screens: a drawer that holds what the others' drawer starts with (it has no pages
   of its own to list) */
function SiteMenu() {
  const t = useT();
  const [open, setOpen] = useState(false);
  /* left open while the window widens past 900 px, it closes */
  const narrow = useNarrow();
  useEffect(() => { if (!narrow && open) setOpen(false); }, [narrow]);
  /* however it closes, once the drawer has left the page: if the focus went nowhere (the drawer gives it back to its
     button as its exit starts, and the button is hidden on a wide window), it goes to the menu button on a narrow
     window, else to the document links that took its place (the open one). Watched until the drawer has gone, however
     long its exit takes (a fixed 400 ms ran out first on a slow machine and lost the focus); opening it again ends the
     watch */
  const wasOpen = useRef(false);
  useEffect(() => {
    if (open) { wasOpen.current = true; return; }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    const land = () => {
      const a = document.activeElement as HTMLElement | null;
      if (a && a !== document.body && a.isConnected && a.getClientRects().length) return;
      /* where the window is now (it may have narrowed again before the page drew it), and whichever of the two shows */
      const ways = ['.site-head__nav a[aria-current]', '.site-head__menu'];
      if (matchMedia('(max-width: 900px)').matches) ways.reverse();
      for (const w of ways) { const el = document.querySelector<HTMLElement>(w); if (el?.getClientRects().length) { el.focus(); break; } }
    };
    const gone = () => !document.querySelector('.docs__site-drawer');
    if (gone()) { land(); return; }
    const mo = new MutationObserver(() => { if (gone()) { mo.disconnect(); land(); } });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, [open]);
  return (
    <>
      <IconButton className="site-head__menu" variant="plain" icon={<MenuIcon />} label={t({ en: 'Menu', ko: '메뉴' })} aria-expanded={open} onClick={() => setOpen(true)} />
      <Drawer open={open} onClose={() => setOpen(false)} side="start" width={290} title="Satin Glass" trailing={<GitHubLink />} className="docs__site-drawer">
        <DrawerSites doc="home" />
      </Drawer>
    </>
  );
}

/* the top of the drawer on narrow screens, on every document: the site's name and GitHub, then the three documents
   side by side, the open one marked (as the header marks it on wide screens) */
function GitHubLink() {
  return <a className="docs__github" href="https://github.com/webispy/satin-glass">GitHub<ExternalLink aria-hidden="true" /></a>;
}
function DrawerSites({ doc }: { doc: Doc }) {
  const t = useT(), site = useSite();
  const docs: { id: Doc; label: string }[] = [
    { id: 'home', label: t({ en: 'Home', ko: '홈' }) },
    { id: 'gallery', label: t({ en: 'Gallery', ko: '갤러리' }) },
    { id: 'reference', label: t({ en: 'Reference', ko: '레퍼런스' }) },
  ];
  return (
    <nav className="docs__sites" aria-label={t({ en: 'Site', ko: '사이트' })}>
      {docs.map((d) => <a key={d.id} href={site(d.id)} aria-current={d.id === doc ? 'page' : undefined}>{d.label}</a>)}
    </nav>
  );
}

/** The gallery's and the reference's frame: the site's header (SiteHeader), then the document's sidebar of pages (a
    drawer on narrow screens, opened from the header's menu, with the documents at its top) and the page. The `nav`
    gets the function that closes the drawer, for a link chosen in it. `page` changes when the reader moves to another
    page: the drawer closes and the window goes to the top. */
export function Frame({ doc, label, title, page, nav, extra, children }: { doc: Exclude<Doc, 'home'>; label: string; title?: string; page: string; nav: (close: () => void) => ReactNode; extra?: ReactNode; children: ReactNode }) {
  const t = useT();
  const [navOpen, setNavOpen] = useState(false);
  /* the window's title names the page open, then the document (a tab, the history, a screen reader's announcement of
     the page tell them apart), in the reader's language */
  useEffect(() => { document.title = [title, label, 'Satin Glass'].filter(Boolean).join(' · '); }, [title, label]);
  useEffect(() => { scrollTo(0, 0); closeNav(); }, [page]);
  /* the drawer closes from a tap outside it (scrim), its close button, Escape, or choosing a page — including the
     page already shown; focus goes into it on open and back to the menu button on close */
  const narrow = useNarrow();
  const menuBtn = useRef<HTMLButtonElement>(null), closeBtn = useRef<HTMLButtonElement>(null), navEl = useRef<HTMLDivElement>(null);
  /* focus goes back to the menu button once the drawer has closed: until then the page behind it is inert */
  const back = useRef(false);
  const closeNav = () => {
    if (navEl.current?.contains(document.activeElement)) back.current = true;
    setNavOpen(false);
  };
  useEffect(() => { if (!navOpen && back.current) { back.current = false; menuBtn.current?.focus(); } }, [navOpen]);
  /* a drawer left open when the window widens past it does not come back when it narrows again */
  useEffect(() => { if (!narrow) setNavOpen(false); }, [narrow]);
  /* opened, the drawer shows the open page's row in the middle of its list (the reference lists over a hundred), as
     far as the list's ends allow */
  useLayoutEffect(() => {
    if (!navOpen || !narrow) return;
    const row = navEl.current?.querySelector<HTMLElement>('.sg-sidebar__item[aria-current="page"]'), list = row?.closest('nav');
    if (!row || !list) return;
    const r = row.getBoundingClientRect(), lr = list.getBoundingClientRect();
    list.scrollTop += r.top - lr.top - (lr.height - r.height) / 2;
  }, [navOpen, narrow]);
  useEffect(() => {
    if (!navOpen || !narrow) return;
    closeBtn.current?.focus();
    /* not an Escape that ends a composition (the reference's search, typing Korean) */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); closeNav(); return; }
      /* Tab goes round the drawer, past its last control to its first and back: the header and the page are inert,
         so the browser would leave for its own toolbar. The drawer moves the focus itself, as WebKit's Tab skips
         buttons and links (Option+Tab, Safari's Tab to every control, included); not while an IME is composing in
         the reference's filter field */
      if (e.key !== 'Tab' || e.ctrlKey || e.metaKey || e.isComposing || e.keyCode === 229 || !navEl.current) return;
      const nav = navEl.current, a = document.activeElement as HTMLElement | null;
      const stops = [...nav.querySelectorAll<HTMLElement>('a[href], button, input, select, textarea, [tabindex]')]
        .filter((el) => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') && el.getClientRects().length > 0);
      const n = stops.length, dir = e.shiftKey ? -1 : 1;
      if (!n) return;
      e.preventDefault();
      /* from the focused stop, or from where a focused element that is not one (tabindex -1) lies among them */
      let from = stops.indexOf(a!);
      if (from < 0) {
        const before = a && nav.contains(a) ? stops.filter((s) => s.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING).length : 0;
        from = e.shiftKey ? before : before - 1;
      }
      /* the next stop that takes the focus: one that refuses it (hidden a moment ago) is passed over */
      for (let k = 1; k <= n; k++) {
        const c = stops[(((from + dir * k) % n) + n) % n];
        c.focus();
        if (document.activeElement === c) break;
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [navOpen, narrow]);
  return (
    <>
    {/* an open drawer is modal: the header and the page behind its scrim are inert, so Tab and a screen reader's
        cursor stay in it */}
    <SiteHeader doc={doc} inert={narrow && navOpen} menu={{ ref: menuBtn, open: navOpen, toggle: () => setNavOpen((v) => !v), label: t({ en: 'Menu', ko: '메뉴' }) }} />
    <div className="docs" data-nav-open={navOpen} data-doc={doc}>
      {/* a closed drawer is inert: its links are off screen and must not take Tab or a screen reader's cursor */}
      <div ref={navEl} id="docs-nav" className="docs__nav" inert={(narrow && !navOpen) || undefined}
        role={narrow && navOpen ? 'dialog' : undefined} aria-modal={(narrow && navOpen) || undefined} aria-label={narrow ? label : undefined}>
        <Sidebar aria-label={label} header={(narrow || extra) && (
          <div className="docs__head">
            {/* in the drawer, over the page, it says which document's pages these are and closes */}
            {narrow && (
              <div className="docs__title">
                <b>Satin Glass</b>
                <GitHubLink />
                <IconButton ref={closeBtn} className="docs__nav-close" icon={<X />} label={t({ en: 'Close menu', ko: '메뉴 닫기' })} onClick={closeNav} />
              </div>
            )}
            {narrow && <DrawerSites doc={doc} />}
            {extra}
          </div>
        )}>
          {nav(closeNav)}
        </Sidebar>
      </div>
      <div className="docs__scrim" aria-hidden="true" onClick={closeNav} />
      <main id="content" tabIndex={-1} className="docs__main" inert={(narrow && navOpen) || undefined}>
        {children}
      </main>
    </div>
    </>
  );
}
