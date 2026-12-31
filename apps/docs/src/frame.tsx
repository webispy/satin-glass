/* What the three documents share: the display settings (and the theme they make), the links between the documents,
   and the frame of the gallery and the reference — a sidebar (a drawer on narrow screens) beside a page, with the
   floating top bar of display settings. */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { ThemeProvider, createTheme, useTheme, Sidebar, Glass, IconButton, Popover, Toaster } from '@satin-glass/react';
import { ExternalLink, Menu as MenuIcon, SlidersHorizontal, X } from 'lucide-react';
import { DisplaySettingsProvider, DisplaySettingsList, LanguageSwitch, useDisplaySettings, type DisplaySettings } from './settings';
import { intlLocale, useLang, useT } from './i18n';
import { choosePref, firstPrefs, onSavedElsewhere, readPrefs, samePrefs, type Prefs } from './prefs';
import { restoreScroll, useEntry } from './scroll';
import { asset, href, type Doc } from './site';

/* The display settings, read from the address, then the saved choices (prefs.ts). Only a choice the reader makes here
   writes the address; reading never does, so an entry Back returns to keeps the address it had. */
function useDisplayState(): DisplaySettings {
  const [s, setAll] = useState(firstPrefs);
  /* Back and Forward bring an earlier address, with what it says; another tab, or another document while this one was
     kept, may have saved another choice, which holds where the address says nothing. And once on mounting, for a choice
     saved since the introduction was drawn */
  useEffect(() => {
    const on = () => { const now = readPrefs(); setAll((was) => (samePrefs(was, now) ? was : now)); };
    on();
    addEventListener('popstate', on);
    const off = onSavedElsewhere(on);
    return () => { removeEventListener('popstate', on); off(); };
  }, []);
  return useMemo(() => {
    const set = <K extends keyof Prefs>(k: K) => (v: Prefs[K]) => { choosePref(k, v); setAll((was) => ({ ...was, [k]: v })); };
    return { ...s, setMode: set('mode'), setHc: set('hc'), setRt: set('rt'), setRm: set('rm'), setMotion: set('motion'), setGrooves: set('grooves') };
  }, [s]);
}

/* false while the browser takes over the prerendered introduction (prerender.mjs) and in that rendering, which knows
   no address; true from the next render on, and always in a document drawn from nothing */
const never = () => () => {};
const useDrawnHere = () => useSyncExternalStore(never, () => true, () => false);

/** Links to the other documents (or this one) carrying the language, and what this address says: the display settings
    chosen here or that it came with, and whatever else (?prefetch=1). A setting only saved is not in them: the other
    document reads it where it is saved. `site('reference', '#/Button')`. */
export function useSite() {
  const s = useDisplaySettings(), lang = useLang(), here = useDrawnHere();
  return useCallback((doc: Doc, hash = '') => {
    const p = new URLSearchParams(here ? location.search : '');
    p.set('lang', lang);
    return href(doc, hash, p.toString());
  }, [s, lang, here]);   /* `s`: a choice changes the address */
}

/* The theme sits on ThemeProvider's element, so the page's own background (what shows when the page rubber-bands past
   its ends, and the browser's scrollbars and form controls) would stay the browser's default, light grey even in the
   dark theme. Paint the document with the theme's background and colour scheme, and again whenever the theme changes
   (the settings, or the system's appearance under 'system'). */
function usePageColours() {
  const { name } = useTheme();   /* the system's appearance changes no attribute, but the theme drawn */
  useLayoutEffect(() => {
    const el = document.querySelector<HTMLElement>('#root > .sg-root');
    if (!el) return;
    const root = document.documentElement;
    /* and the bars around the page (a phone's status bar, which the installed site has no address bar under) */
    const bars = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]') ?? document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'theme-color' }));
    const paint = () => {
      root.style.backgroundColor = bars.content = getComputedStyle(el).getPropertyValue('--sg-bg').trim();
      root.style.colorScheme = getComputedStyle(el).colorScheme;
    };
    paint();
    const mo = new MutationObserver(paint);
    mo.observe(el, { attributes: true, attributeFilter: ['data-sg-theme', 'data-sg-mode', 'data-sg-contrast', 'style'] });
    return () => mo.disconnect();
  }, [name]);
}
function PageColours() { usePageColours(); return null; }

const TOASTS_AT: 'top' | 'bottom' = typeof location !== 'undefined' && new URLSearchParams(location.search).get('toasts') === 'bottom' ? 'bottom' : 'top';
/** The theme the display settings make (prerender.mjs draws it too, for the settings a reader may come with). `locale`:
    the reader's language, for every component's dates, numbers and built-in words. */
export const themeOf = ({ mode, hc, rt, rm, motion, grooves }: Prefs, locale: string) =>
  createTheme({ mode, contrast: hc ? 'more' : 'standard', reduceTransparency: rt, reduceMotion: rm ? true : 'system', motion, grooves, locale });

/** The display settings and the theme they make, for one document. */
export function Themed({ children }: { children: ReactNode }) {
  const display = useDisplayState();
  const lang = useLang();
  const { mode, hc, rt, rm, motion, grooves } = display;
  const theme = useMemo(() => themeOf({ mode, hc, rt, rm, motion, grooves }, intlLocale(lang)), [mode, hc, rt, rm, motion, grooves, lang]);
  return (
    <DisplaySettingsProvider value={display}>
      <ThemeProvider theme={theme} style={{ minHeight: '100vh' }}>
        <PageColours />
        {/* `?toasts=bottom`: the toasts at the bottom edge, for the e2e suites (spec/toast-clear.spec.mjs). At the top
            they start 8 px under the site's header (SiteHeader, which ends at --site-head): the stack is 12 px from
            the edge otherwise, where the header's bar is. Nothing is at the bottom edge, so no inset there */}
        <Toaster position={TOASTS_AT} style={TOASTS_AT === 'top' ? { '--sg-toaster-inset': 'calc(var(--site-head) + 8px)' } as CSSProperties : undefined}>{children}</Toaster>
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
      <Popover open={open} onClose={() => setOpen(false)} anchor={btn} placement="bottom-end" className="sg-reduce-transparency" data-case="display-settings" aria-label={t({ en: 'Display settings', ko: '표시 설정' })}>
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
    document's sidebar. On narrow screens a menu takes the documents' place (`menu`: the frame's drawer; the
    introduction, with no pages to list, keeps the links to the other documents and GitHub) and the language is among
    the settings. */
export function SiteHeader({ doc, inert, menu }: { doc: Doc; inert?: boolean; menu?: { ref: React.Ref<HTMLButtonElement>; open: boolean; toggle: () => void; label: string } }) {
  const t = useT(), site = useSite();
  /* a link the window hides as it narrows (the open document's at 900 px; GitHub's on the smallest phones, the
     introduction's footer has it) gives the focus to the brand, which is home */
  useEffect(() => {
    let raf = 0;
    const check = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      const a = document.activeElement as HTMLElement | null;
      if (a?.closest('.site-head__nav') && !a.getClientRects().length) document.querySelector<HTMLElement>('.site-head__brand')?.focus();
    }); };
    addEventListener('resize', check);
    return () => { removeEventListener('resize', check); cancelAnimationFrame(raf); };
  }, []);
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
    <header className={doc === 'home' ? 'site-head site-head--home' : 'site-head'} inert={inert || undefined}>
      {/* a glass bar floating 12 px from the edges, as the sidebar is: the page shows through it as it scrolls under */}
      <Glass className="site-head__bar">
      <a className="site-head__brand" href={site('home')}>
        <img src={asset('logo-64.png')} alt="" width={32} height={32} />
        <b>Satin Glass</b>
      </a>
      {/* narrow screens: after the brand, where the document links are on wide ones, the menu: the document's pages
          (and the documents) in a drawer. The introduction has no pages to list: it keeps the document links (all but
          its own, which the brand is) */}
      {menu
        ? <IconButton ref={menu.ref} className="site-head__menu" variant="plain" icon={<MenuIcon />} label={menu.label} aria-expanded={menu.open} aria-controls="docs-nav" onClick={menu.toggle} />
        : null}
      <nav className="site-head__nav" aria-label={t({ en: 'Site', ko: '사이트' })}>
        {docs.map((d) => <a key={d.id} href={site(d.id)} data-case={d.id} aria-current={d.id === doc ? 'page' : undefined}>{d.label}</a>)}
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

/* the top of the drawer on narrow screens, in the gallery and the reference: the site's name and GitHub, then the three documents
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
    page: the drawer closes and the window goes to the top, or, on Back and Forward, to where the reader was (`hash`,
    the whole address of the place, which can change within a page). The place goes by the history entry, as two
    of them can have the same hash. */
export function Frame({ doc, label, title, page, hash, nav, extra, children }: { doc: Exclude<Doc, 'home'>; label: string; title?: string; page: string; hash: string; nav: (close: () => void) => ReactNode; extra?: ReactNode; children: ReactNode }) {
  const t = useT();
  const [navOpen, setNavOpen] = useState(false);
  /* the window's title names the page open, then the document (a tab, the history, a screen reader's announcement of
     the page tell them apart), in the reader's language */
  useEffect(() => { document.title = [title, label, 'Satin Glass'].filter(Boolean).join(' · '); }, [title, label]);
  const was = useRef<string | null>(null), entry = useEntry();
  useEffect(() => {
    /* the browser is on another entry already, whose page the router draws next: this runs again with it */
    if (hash !== location.hash) return;
    if (!restoreScroll() && was.current !== page) scrollTo(0, 0);
    was.current = page;
  }, [page, hash, entry]);
  useEffect(() => { closeNav(); }, [page]);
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
    /* not an Escape that ends a composition (the sidebar's search, typing Korean); WebKit says the composition is over
       already, and tells it by the key code alone */
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); closeNav(); return; }
      /* Tab goes round the drawer, past its last control to its first and back: the header and the page are inert,
         so the browser would leave for its own toolbar. The drawer moves the focus itself, as WebKit's Tab skips
         buttons and links (Option+Tab, Safari's Tab to every control, included); not while an IME is composing in
         the sidebar's search */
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
