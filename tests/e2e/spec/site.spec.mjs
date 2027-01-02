// The docs site as three documents: the introduction at the root, the gallery (gallery/) and the reference
// (reference/), with one header across them.
//   · an old link (#/page or #page, from when the docs were one app at the root) goes on to where the same thing is
//     now, keeping its query; #/ and #/overview stay on the introduction; a gallery section's hash (#/page/section)
//     brings the section into view on opening, on another section's hash and on Back
//   · the header: the open document marked; its links carry the language and display settings; fixed on wide
//     screens, at every width (the page scrolls under it), in the same place on the three documents and across 900/901
//     px; nothing scrolls sideways; its shadow falls under the sidebar, not on it
//   · the document takes the theme's background and colour scheme (what shows past the page's ends), and follows it
//   · the site can be installed as an app: its manifest, linked from the three documents, and its icons
//   · the page frame: the reading column starts in the same place on every page, with a contents rail or without,
//     and never jumps back or narrows as the window widens, also with a scrollbar that takes room; the rail comes in
//     beside it without moving it
//   · the reference's rail: its search narrows the entries, says when nothing matches, the open entry is marked and
//     brought into view as entries open; a former API tab's list starts whole
//   · the gallery's sidebar: the open page's row comes into the list's view as a page opens, and a row in view that is
//     pressed leaves the list where it was
//   · the reference's index: components, types, hooks and functions, each a section; its search and category narrow
//     them all; Back from an entry puts the focus on its row; a hook, a type alias and a declarative child (Tab) open
//     directly with what their kind has; on a phone a long signature or definition wraps inside its block
//   · an address that names no page says so (404.html for one outside the three documents), an unknown section opens
//     its page; a page that throws, as it loads or as it draws, shows its error; Back, Forward and a reload return to
//     the place, each history entry to its own; the display settings are kept, the address first, and only a choice
//     writes it; the introduction is drawn before the app's code, and with JavaScript off
//   · the first Tab stop skips to the page; the window's title names the page; a contents link is the section's own
//     address; on a phone a reference entry's options are a list and its other tables stay
//   · the introduction says which release the site is, or that it is main past one, with that release's notes
//   · the gallery's search: components by name with the page that shows each, pages by name, nothing found, Escape,
//     a row chosen (wide and in the drawer); its text is not kept
//   · narrow screens: the header's menu opens the document's pages in a drawer that starts with the documents, modal
//     (Tab stays in it), which says whose pages they are and closes with Escape, focus back on the menu button; one
//     left open while the window widens stays closed when it narrows again. The introduction has no menu: it keeps
//     the links to the other documents and GitHub, and a focused one keeps the focus across 900 px
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/site.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/site -g 'drawer, gallery'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own language, as the suite did; the old links keep
//   Q's other settings in the query they expect, and a test that names its theme, or reads painted colours, leaves
//   Q's theme (and transparency) out)
// covers: navigation, controls   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Sidebar, SearchField, SegmentedControl, Select, Glass, Link   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own; the old links' block is two: the redirects, and the gallery's hashes (a section's, the former
// API tab, a section of the same name on the next page), which went on in one document; the header's places are a test
// for each width (its three documents in it, compared at its end), its shadow one for each width and theme, the
// introduction on a phone one for each language and width, the drawer one for each document, the first Tab stop
// one for each document. The checks are the suite's own lines, with the same names. Fixed waits removed: after
// opening a page (700 ms, 500 ms, 800 ms) it waits for the header and then for the page to be still (pw.quiet,
// which also waits for a docs page's own code); after a scroll, a resize, a stylesheet put in, a search typed or
// a right-to-left switch (80 to 500 ms), for the page to be still; the polls every 100 ms that waited for a
// section in place or for the drawer and the focus (5 s at most) are waitForFunction on the same condition, polled
// as often, as long; a hash that opens another entry or page (400, 500, 600, 700 ms) waits for that entry marked in
// the rail, that hash, or that list drawn; the theme switched (400 ms twice) waits for the popover's choice and then
// for the document's colour scheme to change; a section chosen from the contents menu (1200 ms) and the rail taking
// the place of the contents button (900 ms) wait for the focus to land, the heading below the header (5 s at most),
// and the page still; the skip
// link pressed (100 ms) waits for the focus to leave it; the focus on the brand as the introduction narrows (300 ms)
// waits for it there (3 s at most). No fixed wait is left. The page errors of every test are checked together at
// the end of the run (line-reporter.mjs), in place of the suite's own "no page errors" line.
import { test, check, withQ, engine, pw, hook } from '../fixtures.mjs';
import { GUIDES, GUIDE_NAMES } from '../pages.mjs';
import { siteVersion } from '../../../apps/docs/version.mjs';

const THEME = ['mode', 'hc'], PAINT = ['mode', 'hc', 'rt'];
/* WebKit moves to buttons and links with Alt+Tab, as Safari does with Option+Tab (its Tab skips them by default) */
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
/* a reference entry, once its title and its first part are drawn (up to 10 s): whether it opened, for the check that
   reads it to fail on */
const entry = (p, name) => p.waitForFunction((n) => document.querySelector('.docs__content header')?.firstElementChild?.textContent === n && document.querySelector('.docs__page .api, .docs__page .api__code'), name, { timeout: 10000 }).then(() => true, () => false);
/* a page opened: its header drawn, then nothing moving (pw.quiet also waits for the docs page's own code) */
/* the page an address shows has mounted: the introduction's bar, or a gallery or reference page that is not the
   error page (10 s at most) */
const mounted = (p) => p.waitForFunction(() => (location.pathname === '/' ? !!document.querySelector('.site-head__bar') : !!document.querySelector('main .docs__page:not([role="alert"]):not(:empty)')), null, { timeout: 10000 }).then(() => true, () => false);
const loaded = async (p) => { await p.locator('.site-head__bar').waitFor(); await pw.quiet(p); };
const open = async (newPage, url, viewport = { width: 1280, height: 900 }) => {
  const p = await newPage({ viewport });
  await p.goto(url); await loaded(p);
  return p;
};
/* `fn(arg)` in the page, polled every 100 ms for `ms` at most: whether it came true */
const poll = (p, fn, arg, ms = 5000) => p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }).then(() => true, () => false);
const at = (p) => { const u = new URL(p.url()); return `${u.pathname}${u.search}${u.hash}`; };

/* ---- old links ---- */
/* the query of a link here, with Q's settings in it (the redirect keeps it as it is): its theme the link's own */
const withQs = (u) => u.replace(/\?([^#]*)/, (_, own) => withQ(own, THEME));
test('old links: on to where the same thing is now, from outside and on the introduction', async ({ newPage }) => {
  const cases = [
    ['/?lang=ko&mode=dark#/buttons', '/gallery/?lang=ko&mode=dark#/buttons'],
    ['/?lang=ko#/table/api', '/reference/?lang=ko#/page/table'],
    ['/?lang=ko#/start', '/reference/?lang=ko#/guide/start'],
    ['/?lang=ko#/spec/Button', '/reference/?lang=ko#/Button'],
    ['/?lang=ko#/spec', '/reference/?lang=ko#/'],
    ['/?lang=ko#/overview', '/?lang=ko'],
    /* without the slash, as the old router also took them */
    ['/?lang=ko#buttons', '/gallery/?lang=ko#/buttons'],
    ['/?lang=ko#table/api', '/reference/?lang=ko#/page/table'],
  ];
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  for (const [from, to] of cases) {
    await p.goto(`${pw.ORIGIN}${withQs(from)}`);
    const there = await p.waitForURL((u) => `${u.pathname}${u.search}${u.hash}` === withQs(to), { timeout: 5000 }).then(() => true, () => false);
    /* and its page mounted (10 s at most) before the next goto, which may otherwise cut its module import off half
       way (a page error, "Importing a module script failed", was seen once: FLAKES.md) */
    const drawn = there && await mounted(p);
    check(`old link ${from} → ${to}`, there && drawn, `${at(p)}${there && !drawn ? ' (not mounted in 10 s)' : ''}`);
  }
  /* an old link followed from the introduction itself (only the hash changes); its listener is set before it draws */
  await p.goto(`${pw.ORIGIN}/${withQ('lang=ko')}`); await p.locator('.site-head__bar').waitFor();
  await p.evaluate(() => { location.hash = '#/charts'; });
  const charts = await p.waitForURL((u) => u.pathname === '/gallery/' && u.hash === '#/charts', { timeout: 5000 }).then(() => true, () => false);
  check('old link followed on the introduction: #/charts → the gallery', charts && await mounted(p), at(p));
});

/* a section of a gallery page: whenever the hash names one (opening, another section, Back), not only on opening */
test('gallery #/page/section: on opening, another section\'s hash, Back; the former API tab; a section of the same name', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  /* where the section is, and whether the page is scrolled as far as it goes (a section near the end can come no higher) */
  const top = (id = 'demo-icon-buttons') => p.evaluate((id) => ({ t: Math.round(document.getElementById(id)?.getBoundingClientRect().top ?? -9999), end: Math.abs(scrollY - (document.documentElement.scrollHeight - innerHeight)) < 2, vh: innerHeight }), id);
  /* below the fixed header (its bar ends at 64 px), not under it, and in the upper part of the window; a section near
     the end can come no higher than the page scrolled to its end, still in view */
  const near = (x) => x.t >= 64 && (x.t < 260 || (x.end && x.t < x.vh - 80));
  /* read once the section is in place, or after 5 s: the page finds it on a frame, and a slow runner's WebKit gives an
     idle page a frame or two a second (it scrolled 1.6 s after opening, where a fixed 900 ms wait read it unscrolled) */
  const settled = async (id = 'demo-icon-buttons') => {
    await poll(p, (id) => {
      const t = Math.round(document.getElementById(id)?.getBoundingClientRect().top ?? -9999), end = Math.abs(scrollY - (document.documentElement.scrollHeight - innerHeight)) < 2;
      return t >= 64 && (t < 260 || (end && t < innerHeight - 80));
    }, id);
    return top(id);
  };
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/buttons/icon-buttons`);
  /* the gallery's own handling of the hash on Back, not the browser restoring where the page was */
  await p.evaluate(() => { history.scrollRestoration = 'manual'; });
  const t1 = await settled();
  await p.evaluate(() => { location.hash = '#/buttons/variants'; });
  const t2 = await settled('demo-variants');
  await p.goBack();
  const t3 = await settled();
  check('gallery #/page/section: the section comes into view on opening, on another section\'s hash and on Back', near(t1) && near(t2) && near(t3), JSON.stringify([t1, t2, t3]));
  /* a gallery page's former API tab: the page's demos (on the same document, only the hash changing, as before) */
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/buttons/api`);
  await p.waitForURL((u) => u.hash === '#/buttons', { timeout: 5000 }).catch(() => {});
  await loaded(p);
  check('gallery #/buttons/api: the page itself', new URL(p.url()).hash === '#/buttons' && (await p.locator('.docs__page').count()) === 1, at(p));
  /* the same old link followed again: replaced again (the hash it kept was told of the first replacement) */
  await p.evaluate(() => { location.hash = '#/buttons/api'; });
  await p.waitForURL((u) => u.hash === '#/buttons', { timeout: 5000 }).catch(() => {});
  check('gallery #/buttons/api twice: replaced each time', new URL(p.url()).hash === '#/buttons', at(p));
  /* another page's section of the same name (material and buttons both have "variants"): the new page's, not the last
     page's, which stays hidden in the document while the new one loads */
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/material/variants`);
  await p.locator('#demo-variants').first().waitFor(); await loaded(p);
  await p.evaluate(() => { location.hash = '#/buttons/variants'; });
  const shownVariants = () => p.evaluate(() => { const els = [...document.querySelectorAll('[id="demo-variants"]')].filter((e) => e.getClientRects().length); return { shown: els.length, top: els[0] ? Math.round(els[0].getBoundingClientRect().top) : null, y: scrollY }; });
  /* as above: once it is in place, up to 5 s */
  await poll(p, () => { const els = [...document.querySelectorAll('[id="demo-variants"]')].filter((e) => e.getClientRects().length), top = els[0]?.getBoundingClientRect().top; return els.length === 1 && Math.round(top) > 60 && Math.round(top) < 260; });
  const v = await shownVariants();
  check('gallery: a section of the same name on the next page is the one brought into view', v.shown === 1 && v.top > 60 && v.top < 260, JSON.stringify(v));
});

/* ---- the header ---- */
test('header: the documents, the settings carried, the brand', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko&mode=dark&hc=1', THEME)}#/buttons`);
  const nav = await p.$$eval('.site-head__nav a', (as) => as.map((a) => ({ text: a.textContent, href: a.getAttribute('href'), current: a.getAttribute('aria-current') })));
  check('header: home, gallery, reference and GitHub, the gallery marked', nav.map((n) => n.text).join() === '홈,갤러리,레퍼런스,GitHub' && nav.filter((n) => n.current === 'page').map((n) => n.text).join() === '갤러리', JSON.stringify(nav));
  const ref = nav.find((n) => n.text === '레퍼런스')?.href ?? '';
  check('header: a link to another document carries the language and display settings', /[?&]lang=ko/.test(ref) && /[?&]mode=dark/.test(ref) && /[?&]hc=1/.test(ref), ref);
  await hook(p.locator('.site-head__nav'), 'link', 'reference').click();
  await p.waitForURL((u) => u.pathname === '/reference/', { timeout: 5000 }).catch(() => {});
  await p.waitForSelector('.docs__page header', { timeout: 10000 });
  const th = await p.evaluate(() => ({ theme: document.querySelector('#root > .sg-root')?.dataset.sgTheme, lang: document.documentElement.lang, cur: document.querySelector('.site-head__nav a[aria-current="page"]')?.textContent }));
  check('header: the reference opens in the same language and theme, marked as open', th.theme === 'dark-hc' && th.lang === 'ko' && th.cur === '레퍼런스', JSON.stringify(th));
  /* the brand goes home */
  await p.locator('.site-head__brand').click();
  await p.waitForURL((u) => u.pathname === '/', { timeout: 5000 }).catch(() => {});
  check('header: the brand opens the introduction', new URL(p.url()).pathname === '/' && /[?&]mode=dark/.test(new URL(p.url()).search), at(p));
});

for (const w of [1280, 901, 900, 390]) {
  test(`header at ${w} px: fixed, nothing sideways, the same on the three documents`, async ({ newPage }) => {
    const places = [];
    for (const doc of ['/', '/gallery/#/buttons', '/reference/#/Button']) {
      const [path, hash = ''] = doc.split('#');
      const p = await open(newPage, `${pw.ORIGIN}${path}${withQ('lang=ko')}${hash ? `#${hash}` : ''}`, { width: w, height: 800 });
      const top0 = await p.locator('.site-head__bar').evaluate((e) => e.getBoundingClientRect().top);
      await p.evaluate(() => scrollTo(0, 400)); await pw.quiet(p);
      const r = await p.evaluate(() => ({ top: document.querySelector('.site-head__bar').getBoundingClientRect().top, sw: document.documentElement.scrollWidth, vw: innerWidth, y: scrollY }));
      places.push(await p.evaluate(() => ['.site-head__bar', '.site-head__brand img', '.site-head__menu', '.docs__settings-btn'].map((s) => { const e = document.querySelector(s), r = e?.getBoundingClientRect(); return r && r.width ? [r.left, r.top, r.width, r.height].map(Math.round).join(' ') : '-'; }).join(' | ')));
      check(`header at ${w} px (${doc}): the page scrolled (so the next check means something)`, r.y >= 300, `scrollY ${r.y}`);
      check(`header at ${w} px (${doc}): stays put while the page scrolls`, r.top === top0, `${top0} → ${r.top}`);
      check(`header at ${w} px (${doc}): nothing scrolls sideways`, r.sw <= r.vw, `${r.sw} > ${r.vw}`);
      await p.close();
    }
    /* moving between documents moves nothing in it: the bar, the brand and the settings in the same places, and the menu
       where there is one (the introduction has none: it keeps its links to the others on a phone) */
    const keep = (x) => x.split(' | ').filter((_, i) => i !== 2).join(' | ');
    check(`header at ${w} px: the same on the three documents`, places.every((x) => keep(x) === keep(places[0])) && places[1] === places[2], places.join(' / '));
  });
}

/* nor across the 900/901 px boundary: the bar, the brand and the settings stay put while the menu gives way to the
   document links */
test('header across 900/901 px', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`, { width: 900, height: 800 });
  const at = () => p.evaluate(() => ['.site-head__bar', '.site-head__brand img'].map((s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.top, r.height].map(Math.round).join(' '); }).join(' | ') + ` | settings ${Math.round(innerWidth - document.querySelector('.docs__settings-btn').getBoundingClientRect().right)} from the end`);
  const a = await at(); await p.setViewportSize({ width: 901, height: 800 }); await pw.quiet(p); const c = await at();
  const menu = await p.evaluate(() => !!document.querySelector('.site-head__menu')?.getBoundingClientRect().width);
  check('header across 900/901 px: nothing moves but the menu giving way to the document links', a === c && !menu, `${a} → ${c}${menu ? ' (menu still shown)' : ''}`);
});

/* the header's shadow falls under the sidebar, not on it: the two float at one height, 12 px apart, and the header's
   shadow reaches some 20 px down. The order they are painted in, read at the sidebar's top with the header's shadow
   and without it, the sidebar made opaque white for the reads (its glass would show what is under it, blurred). And, so the
   check can fail, the same with the sidebar put under the header: there the shadow shows */
for (const [w, mode] of [[1280, 'light'], [901, 'dark']]) {
  test(`header at ${w} px, ${mode}: its shadow under the sidebar`, async ({ newPage }) => {
    const p = await open(newPage, `${pw.GALLERY}/${withQ(`lang=ko&mode=${mode}`, PAINT)}#/buttons`, { width: w, height: 800 });
    /* the stylesheet put in, then the page still (a transition it starts ended) */
    const css = async (text) => { await p.evaluate((text) => { let e = document.getElementById('e2e-layer'); if (!e) { e = document.createElement('style'); e.id = 'e2e-layer'; document.head.append(e); } e.textContent = text; }, text); await pw.quiet(p); };
    const OPAQUE = '.docs__nav .sg-sidebar { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; background: #fff !important; }';   /* white in either theme: the most a shadow can show on */
    const NO_SHADOW = '.site-head__bar { box-shadow: none !important; }';
    const UNDER = '.docs__nav { z-index: 39 !important; }';
    await css(OPAQUE);
    const at = await p.evaluate(() => {
      const bar = document.querySelector('.site-head__bar').getBoundingClientRect(), sb = document.querySelector('.docs__nav .sg-sidebar'), r = sb.getBoundingClientRect();
      const x = Math.round(r.left + r.width * 0.7), y = Math.ceil(r.top) + 1;
      return { x, y, gap: Math.round(r.top - bar.bottom), seen: sb.contains(document.elementFromPoint(x, y + 2)) && sb.contains(document.elementFromPoint(x, y + 20)), inside: y + 24 <= innerHeight };
    });
    const column = async () => {
      const png = await p.screenshot({ clip: { x: at.x, y: at.y, width: 1, height: 24 } });
      return p.evaluate(async (src) => {
        const img = new Image(); img.src = src; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, 1, img.height).data;
        return Array.from({ length: img.height }, (_, i) => d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]);
      }, `data:image/png;base64,${png.toString('base64')}`);
    };
    const differ = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    const lit = await column();
    await css(OPAQUE + NO_SHADOW);
    const off = await column();
    await css(OPAQUE + UNDER);
    const under = await column();
    await css(OPAQUE + UNDER + NO_SHADOW);
    const underOff = await column();
    const on = differ(lit, off), control = differ(under, underOff);
    check(`header at ${w} px, ${mode}: its shadow falls under the sidebar, not on it`, at.seen && at.inside && at.gap === 12 && on <= 3 && control >= 12,
      `sidebar ${at.gap} px below the bar, read where it is shown ${at.seen}; its top ${on} darker with the header's shadow (sum of RGB), ${control} with the sidebar put under the header`);
  });
}

/* the introduction on a phone: no menu (it has no pages to list), the links to the other documents and GitHub where
   the others have their menu, its own left to the brand; clear of the settings, in both languages. A link focused
   keeps the focus as the window crosses 900 px, as it is the same link on both sides */
for (const [lang, w] of [['ko', 390], ['en', 390], ['ko', 320], ['en', 320]]) {
  test(`introduction at ${w} px, ${lang}: no menu, the links`, async ({ newPage }) => {
    const p = await open(newPage, `${pw.ORIGIN}/${withQ(`lang=${lang}`)}`, { width: w, height: 844 });
    const h = await p.evaluate(() => {
      const shown = [...document.querySelectorAll('.site-head__nav a')].filter((a) => a.getClientRects().length);
      const end = document.querySelector('.site-head__end').getBoundingClientRect().left;
      /* the settings button inside the bar (the bar clips what spills), as far from its end as on the other documents */
      const bar = document.querySelector('.site-head__bar').getBoundingClientRect(), set = document.querySelector('.docs__settings-btn').getBoundingClientRect();
      return { menu: !!document.querySelector('.site-head__menu')?.getClientRects().length, links: shown.map((a) => a.textContent), right: Math.round(Math.max(...shown.map((a) => a.getBoundingClientRect().right))), end: Math.round(end), inBar: set.right <= bar.right, gap: Math.round(bar.right - set.right), sw: document.documentElement.scrollWidth - innerWidth };
    });
    const want = (lang === 'ko' ? ['갤러리', '레퍼런스'] : ['Gallery', 'Reference']).concat(w >= 360 ? ['GitHub'] : []).join();
    check(`introduction at ${w} px (${lang}): no menu; the links to the other documents${w >= 360 ? ' and GitHub' : ''}, clear of the settings, which fit the bar`, !h.menu && h.links.join() === want && h.right <= h.end - 8 && h.inBar && h.sw <= 0, JSON.stringify(h));
    if (lang === 'ko' && w === 390) {
      /* Tab from the brand: the links, then the settings */
      await p.locator('.site-head__brand').focus();
      const order = [];
      for (let i = 0; i < 4; i++) { await p.keyboard.press(TAB); order.push(await p.evaluate(() => document.activeElement?.textContent || document.activeElement?.getAttribute('aria-label'))); }
      check('introduction at 390 px: Tab from the brand goes through the links to the settings', order.join() === '갤러리,레퍼런스,GitHub,표시 설정', order.join());
      /* the open document's link, focused on a wide window, hidden as it narrows: the focus goes to the brand */
      await p.setViewportSize({ width: 1000, height: 844 }); await pw.quiet(p);
      await p.locator('.site-head__nav a[aria-current]').focus();
      await p.setViewportSize({ width: 390, height: 844 });
      await pw.until(p, () => !!document.activeElement?.classList.contains('site-head__brand'));
      check('introduction: the open document\'s link focused as the window narrows past 900 px: the focus on the brand', await p.evaluate(() => !!document.activeElement?.classList.contains('site-head__brand')));
      await hook(p.locator('.site-head__nav'), 'link', 'gallery').focus();
      const kept = [];
      for (const w of [1000, 390]) { await p.setViewportSize({ width: w, height: 844 }); await pw.quiet(p); kept.push(await p.evaluate(() => document.activeElement?.textContent)); }
      check('introduction: a focused link keeps the focus as the window widens past 900 px and narrows again', kept.join() === '갤러리,갤러리', kept.join());
    }
  });
}

/* ---- the document's own colours: the theme's background, and its colour scheme ---- */
test('page colours: the theme\'s background and colour scheme, followed', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko&mode=dark', PAINT)}#/buttons`);
  const read = () => p.evaluate(() => {
    const el = document.querySelector('#root > .sg-root'), probe = document.createElement('div');
    probe.style.color = getComputedStyle(el).getPropertyValue('--sg-bg'); document.body.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    probe.style.color = document.querySelector('meta[name="theme-color"]')?.content ?? ''; document.body.append(probe);
    const bars = getComputedStyle(probe).color; probe.remove();
    return { bars, html: getComputedStyle(document.documentElement).backgroundColor, want, scheme: getComputedStyle(document.documentElement).colorScheme };
  });
  const dark = await read();
  check('page colours: dark — the document takes the theme\'s background and a dark colour scheme', dark.html === dark.want && dark.bars === dark.want && dark.scheme === 'dark', JSON.stringify(dark));
  await p.locator('.site-head .docs__settings-btn').click();
  /* the appearance choice (data-case="mode"), its light option by its name (a SegmentedControl's options take no hook;
     the test is in Korean) */
  const light = hook(p.locator('.sg-popover'), 'radiogroup', 'mode').getByRole('radio', { name: '라이트', exact: true });
  await light.waitFor(); await pw.quiet(p);
  await light.click();
  /* the document's scheme changed (3 s at most), then whatever it starts at rest */
  await pw.until(p, () => getComputedStyle(document.documentElement).colorScheme !== 'dark'); await pw.quiet(p);
  const after = await read();
  check('page colours: switched to light — the document follows', after.html === after.want && after.bars === after.want && after.scheme === 'light' && after.html !== dark.html, JSON.stringify(after));
});

/* ---- installing the site as an app ---- */
test('manifest: linked from the three documents, its icons as declared', async ({ newPage }) => {
  const p = await newPage(), at = new URL('manifest.webmanifest', `${pw.ORIGIN}/`).href, links = [];
  for (const url of [`${pw.ORIGIN}/`, `${pw.GALLERY}/`, `${pw.REFERENCE}/`]) { await p.goto(url); links.push(await p.evaluate(() => document.querySelector('link[rel="manifest"]')?.href)); }
  check('manifest: the three documents link the same one, at the root', links.every((l) => l === at), links.join(' '));
  const got = await p.evaluate(async (url) => {
    const m = await (await fetch(url)).json();
    const icons = await Promise.all(m.icons.map(async (i) => { const img = new Image(); img.src = new URL(i.src, url).href; await img.decode().catch(() => {}); return { ...i, real: `${img.naturalWidth}x${img.naturalHeight}` }; }));
    return { name: m.name, display: m.display, start: new URL(m.start_url, url).href, icons };
  }, at);
  const has = (size, purpose) => got.icons.some((i) => i.sizes === size && (i.purpose ?? 'any') === purpose);
  check('manifest: a name, an app window, a start at the introduction', !!got.name && got.display === 'standalone' && got.start === `${pw.ORIGIN}/`, JSON.stringify(got));
  check('manifest: icons of 192 and 512 px and one to be masked, each the size it says', has('192x192', 'any') && has('512x512', 'any') && has('512x512', 'maskable') && got.icons.every((i) => i.real === i.sizes), JSON.stringify(got.icons));
  /* (whether a browser would install it is not asked here: the headless shell the suites run in answers
     Page.getInstallabilityErrors with an empty list, whatever the site has) */
});

/* ---- the page frame ---- */
test('page frame: the column as the window widens, on three pages', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`, { width: 902, height: 900 });
  const pages = [['gallery', `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`, true], ['gallery', `${pw.GALLERY}/${withQ('lang=ko')}#/dashboard`, false], ['reference', `${pw.REFERENCE}/${withQ('lang=ko')}#/Button`, true]];
  const col = () => p.evaluate(() => { const c = document.querySelector('.docs__content').getBoundingClientRect(), t = document.querySelector('.docs__toc'); return { left: Math.round(c.left), width: Math.round(c.width), right: Math.round(c.right), rail: !!t && getComputedStyle(t).display !== 'none' ? Math.round(t.getBoundingClientRect().left) : null }; });
  const widths = [902, 1000, 1100, 1200, 1267, 1268, 1300, 1400, 1514, 1515, 1516, 1517, 1600, 1800, 2200];
  const seen = {};
  for (const [doc, url, rail] of pages) {
    await p.goto(url); await p.waitForSelector('.docs__content header'); await pw.quiet(p);
    let prev = null; const back = [];
    for (const w of widths) {
      await p.setViewportSize({ width: w, height: 900 }); await pw.quiet(p);
      const m = await col();
      (seen[w] ??= []).push(`${url.split('#')[1]} ${m.left}/${m.width}`);
      if (prev && (m.left < prev.left || m.width < prev.width)) back.push(`${prev.w} → ${w}: left ${prev.left} → ${m.left}, width ${prev.width} → ${m.width}`);
      if (rail && w >= 1516 && (m.rail === null || m.rail < m.right + 40)) back.push(`${w}: rail ${m.rail} against the column's end ${m.right}`);
      if (w < 1516 && m.rail !== null) back.push(`${w}: rail shown`);
      prev = { ...m, w };
    }
    check(`page frame (${doc} ${url.split('#')[1]}): the column never moves back or narrows as the window widens${rail ? '; the rail comes in at 1516 px, 40 px clear' : ''}`, back.length === 0, back.slice(0, 4).join('; '));
  }
  const differ = Object.entries(seen).filter(([, xs]) => new Set(xs.map((x) => x.split(' ')[1])).size > 1);
  check('page frame: the column is in the same place on every page, with a rail or without', differ.length === 0, differ.slice(0, 3).map(([w, xs]) => `${w}: ${xs.join(', ')}`).join('; '));
});

/* a scrollbar that takes room (15 px, as on Windows or with macOS's scrollbars always shown) leaves the page that much
   narrower than the window: the rail waits until its place fits beside the full column, measured on the main column,
   so the column never narrows for it. The test browsers draw overlay scrollbars here, so the page gives up the 15 px
   itself */
test('page frame with a scrollbar that takes room', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1500, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/buttons`); await p.waitForSelector('.docs__content header'); await pw.quiet(p);
  await p.addStyleTag({ content: '.docs { margin-inline-end: 15px; }' });
  const bar = 15;
  const seen = [];
  for (const w of [1500, 1516, 1520, 1531, 1532, 1560]) {
    await p.setViewportSize({ width: w, height: 900 }); await pw.quiet(p);
    seen.push(await p.evaluate((w) => { const c = document.querySelector('.docs__content').getBoundingClientRect(), t = document.querySelector('.docs__toc'); return { w, col: Math.round(c.width), rail: !!t && getComputedStyle(t).display !== 'none', button: !!document.querySelector('.site-head .docs__contents-btn') }; }, w));
  }
  const narrowed = seen.some((x, i) => i && x.col < seen[i - 1].col);
  check(`page frame with ${bar} px taken by a scrollbar: the column never narrows as the rail comes in; the rail or the contents button, never both or neither`, !seen[1].rail && !narrowed && seen.every((x) => x.rail !== x.button) && seen.at(-1).rail, JSON.stringify(seen));
});

/* ---- the reference's rail ---- */
test('reference rail: search, the open entry, a former API tab', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/DatePicker`);
  const rail = () => p.evaluate(() => ({
    names: [...document.querySelectorAll('.docs__nav .ref__name')].map((e) => e.textContent),
    guides: !!document.querySelector('.docs__nav a[href="#/guide/start"]'),
    current: document.querySelector('.docs__nav [aria-current="page"]')?.textContent ?? null,
    none: document.querySelector('.docs__nav .ref__none')?.textContent ?? null,
  }));
  const r0 = await rail();
  check('reference rail: every entry, the guides, the open entry marked', r0.names.length > 100 && r0.guides && r0.current === 'DatePicker', `${r0.names.length} names, current ${r0.current}`);
  const inView = await p.evaluate(() => { const e = document.querySelector('.docs__nav [aria-current="page"]').getBoundingClientRect(), n = document.querySelector('.docs__nav nav').getBoundingClientRect(); return e.top >= n.top && e.bottom <= n.bottom; });
  check('reference rail: the open entry is scrolled into view', inView);
  const search = p.locator('.docs__nav .ref__search input');
  check('reference rail: the search sits in the sidebar\'s head, outside the list', (await p.locator('.docs__nav .sg-sidebar__header .ref__search').count()) === 1 && (await p.locator('.docs__nav nav .ref__search').count()) === 0);
  await search.fill('date'); await pw.quiet(p);
  const r1 = await rail();
  check('reference rail: a search narrows the entries (case aside), the guides out of the way', r1.names.length >= 2 && r1.names.every((n) => /date/i.test(n)) && !r1.guides, r1.names.join(', '));
  await search.fill('zzzz'); await pw.quiet(p);
  const r2 = await rail();
  check('reference rail: nothing matching says so', r2.names.length === 0 && r2.none === '맞는 항목이 없습니다.', JSON.stringify(r2));
  await search.fill(''); await pw.quiet(p);
  check('reference rail: an empty search brings everything back', (await rail()).names.length === r0.names.length);
  /* another entry opened (here by its hash, as the index, Back or the next link do): its row comes into the list's view */
  const visible = () => p.evaluate(() => { const e = document.querySelector('.docs__nav [aria-current="page"]'); if (!e) return null; const r = e.getBoundingClientRect(), n = e.closest('nav').getBoundingClientRect(); return { name: e.textContent, inView: r.top >= n.top && r.bottom <= n.bottom }; });
  for (const name of ['Accordion', 'WeekdayPicker', 'Button']) {
    await p.evaluate((h) => { location.hash = h; }, `#/${name}`);
    /* its row marked (3 s at most), then the list still (its scroll ended) */
    await pw.until(p, (n) => document.querySelector('.docs__nav [aria-current="page"]')?.textContent === n, name); await pw.quiet(p);
    const v = await visible();
    check(`reference rail: opening ${name} brings its row into view`, v?.name === name && v.inView, JSON.stringify(v));
  }
  /* a former API tab's list starts whole, whatever the index was last filtered to, and no row of the rail is marked */
  await p.evaluate(() => { location.hash = '#/'; }); await p.waitForSelector('.specs__tools input');
  await p.locator('.specs__tools input').fill('Button'); await pw.quiet(p);
  await p.evaluate(() => { location.hash = '#/page/table'; });
  /* its list drawn (a row the filtered index did not have; 5 s at most), then the page still */
  await pw.until(p, () => location.hash === '#/page/table' && [...document.querySelectorAll('.docs__page .specs__list .specs__name')].some((e) => e.textContent === 'DataTable'), null, { max: 5000 }); await pw.quiet(p);
  const legacy = await p.evaluate(() => ({ rows: [...document.querySelectorAll('.docs__page .specs__list .specs__name')].map((e) => e.textContent), marked: document.querySelector('.docs__nav [aria-current="page"]')?.textContent ?? null }));
  check('reference #/page/table: the former API tab\'s entries, whole, with no rail row marked', ['DataTable', 'Column', 'ColumnChooser', 'FilterBar'].every((n) => legacy.rows.includes(n)) && legacy.marked === null, JSON.stringify(legacy));
});

/* ---- the reference's index: the components, the types, the hooks and the functions, each a section; its search and
   its category narrow them all; Back from an entry of any kind puts the focus on its row ---- */
/* the gallery's list is taller than a 720 px window: the open page's row comes into its view (#892, R-553) */
test('gallery sidebar: the open page\'s row is in the list\'s view', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/dashboard`, { width: 1280, height: 720 });
  const SEL = '.docs__nav .sg-sidebar__item[aria-current="page"]';
  const row = () => p.evaluate((sel) => { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(), n = e.closest('nav'), b = n.getBoundingClientRect(); return { href: e.getAttribute('href'), inView: r.top >= b.top && r.bottom <= b.bottom, top: Math.round(n.scrollTop), more: n.scrollHeight > n.clientHeight }; }, SEL);
  await pw.until(p, (sel) => document.querySelector(sel)?.getAttribute('href')?.endsWith('/dashboard'), SEL); await pw.quiet(p);
  const v0 = await row();
  check('gallery sidebar: opened on a page far down a list that scrolls, its row is in view', v0?.href === '#/dashboard' && v0.more && v0.inView && v0.top > 0, JSON.stringify(v0));
  /* another page opened by its address, as a link in a page, Back and Forward do: the first, then the last */
  for (const id of ['material', 'a2ui']) {
    await p.evaluate((h) => { location.hash = h; }, `#/${id}`);
    await pw.until(p, ([sel, id]) => document.querySelector(sel)?.getAttribute('href')?.endsWith(`/${id}`), [SEL, id]); await pw.quiet(p);
    const v = await row();
    check(`gallery sidebar: opening ${id} brings its row into view`, v?.href === `#/${id}` && v.inView, JSON.stringify(v));
  }
  /* a row in view, pressed: the list stays where the reader had it */
  const at = await p.evaluate(() => { const n = document.querySelector('.docs__nav nav'), b = n.getBoundingClientRect(); const e = [...n.querySelectorAll('.sg-sidebar__item:not([aria-current])')].find((x) => { const r = x.getBoundingClientRect(); return r.top >= b.top + 40 && r.bottom <= b.bottom - 40; }); e?.setAttribute('data-fx-row', ''); return e ? { href: e.getAttribute('href'), top: Math.round(n.scrollTop) } : null; });
  check('gallery sidebar: a row in view, other than the open page\'s, to press', at !== null, JSON.stringify(at));
  await p.locator('[data-fx-row]').click();
  await pw.until(p, ([sel, href]) => document.querySelector(sel)?.getAttribute('href') === href, [SEL, at?.href]); await pw.quiet(p);
  const v1 = await row();
  check('gallery sidebar: pressing a row in view does not move the list', at && v1?.href === at.href && v1.top === at.top && v1.inView, JSON.stringify({ at, v1 }));
  /* the window made shorter: the row is still in view */
  await p.evaluate((h) => { location.hash = h; }, '#/a2ui');
  await pw.until(p, (sel) => document.querySelector(sel)?.getAttribute('href') === '#/a2ui', SEL); await pw.quiet(p);
  await p.setViewportSize({ width: 1280, height: 560 }); await pw.quiet(p);
  const v2 = await row();
  check('gallery sidebar: in a window made shorter the row is still in view', v2?.href === '#/a2ui' && v2.inView, JSON.stringify(v2));
});

/* the gallery's search (#892, R-551): a component by its name, with the page that shows it working; the pages by
   their names in the language shown. Its text is not kept; a row chosen clears it */
test('gallery search: components and pages by name, nothing found, Escape, a row chosen', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/inputs`, { width: 1280, height: 720 });
  const field = p.locator('.docs__nav .sg-sidebar__header .ref__search input');
  const LIST = '.docs__nav .sg-sidebar__scroll';
  const rows = () => p.$$eval(`${LIST} .sg-sidebar__item`, (as) => as.map((a) => `${a.querySelector('.ref__name')?.textContent ?? a.textContent} ${a.getAttribute('href').replace(/^.*(?=#)/, (u) => (u.includes('/reference/') ? 'reference' : u))}`));
  /* the rows once a search has settled on `first` as its first row (none: no row at all) */
  const search = async (text, first) => {
    await field.fill(text);
    await pw.until(p, ([sel, first]) => { const a = document.querySelector(`${sel} .sg-sidebar__item`); return first === null ? !a : (a?.querySelector('.ref__name')?.textContent ?? a?.textContent) === first; }, [LIST, first]);
    return rows();
  };
  const pages = await rows();
  check('gallery search: a field named for what it finds, in the sidebar\'s head, with the pages below as they were', (await field.getAttribute('aria-label')) === '컴포넌트나 페이지 찾기' && pages.some((r) => r.endsWith(' #/inputs')) && pages.length >= 20, JSON.stringify(pages.slice(0, 3)));
  const too = await search('too', 'ToolCall');
  check('gallery search: "too" finds ToolCall and Tooltip, each to the section that shows it', too.length === 2 && too[1] === 'Tooltip #/feedback/tooltip' && too[0].startsWith('ToolCall #/conversation'), JSON.stringify(too));
  const sub = await p.$eval(`${LIST} .sg-sidebar__item[href="#/feedback/tooltip"]`, (a) => a.textContent);
  check('gallery search: a component\'s row names its page', sub === 'Tooltip상태와 피드백', sub);
  const chk = await search('check', 'Checkbox');
  check('gallery search: a component\'s own section comes before an example page\'s, and those with no demo last, to the reference', chk[0] === 'Checkbox #/selection/checkbox' && chk.at(-1) === 'CheckIcon reference#/CheckIcon' && chk.length === 2, JSON.stringify(chk));
  const table = await search(' TA ble ', 'DataTable');
  check('gallery search: case and spaces are ignored', table[0].startsWith('DataTable #/table'), JSON.stringify(table));
  const pyo = await search('표', '목록과 표시');
  check('gallery search: pages by their names in the language shown', pyo.join() === '목록과 표시 #/lists,표 #/table,차트와 지표 #/charts', JSON.stringify(pyo));
  const own = await search('입력', '입력');
  check('gallery search: the open page among the matches is marked', own.join() === '입력 #/inputs' && (await p.locator(`${LIST} [aria-current="page"]`).getAttribute('href')) === '#/inputs', JSON.stringify(own));
  const time = await search('time', 'DateTimePicker');
  check('gallery search: A to Z whatever the case', time.map((r) => r.split(' ')[0]).join() === 'DateTimePicker,Timeline,TimelineItem,TimePicker,TimeWheel', JSON.stringify(time));
  const none = await search('zzz', null);
  const said = await poll(p, () => /^맞는 항목이 없습니다\./.test(document.querySelector('.docs__nav [role="status"]')?.textContent ?? ''));
  const link = await p.locator('.docs__nav [role="status"] a').getAttribute('href').catch(() => null);
  check('gallery search: nothing found is said in a status region, with a link to the reference', none.length === 0 && said && /\/reference\/.*#\/$/.test(link ?? ''), JSON.stringify({ none, said, link }));
  /* from a match as from the field */
  await search('too', 'ToolCall');
  await p.locator(`${LIST} .sg-sidebar__item`).first().focus();
  await p.keyboard.press('Escape');
  await pw.until(p, (sel) => document.querySelectorAll(`${sel} .sg-sidebar__item`).length > 5, LIST);
  const back = await rows(), status = await p.$eval('.docs__nav [role="status"]', (e) => e.textContent);
  check('gallery search: Escape on a match clears it; the pages are back, the focus is in the field', (await field.inputValue()) === '' && back.join() === pages.join() && status === '' && (await field.evaluate((e) => e === document.activeElement)), JSON.stringify({ n: back.length, status }));
  /* a row chosen from the keyboard: there, the field cleared, the focus on the open page's row */
  /* a page whose row is far down the list, out of its view from the top */
  await search('datatable', 'DataTable');
  await field.press('Enter');
  check('gallery search: Enter in the field goes nowhere', (await p.evaluate(() => location.hash)) === '#/inputs');
  await p.locator(`${LIST} .sg-sidebar__item`).first().focus();
  await p.keyboard.press('Enter');
  await pw.until(p, () => location.hash === '#/table/sorting' && document.querySelector('.docs__nav .sg-sidebar__item[aria-current="page"]')?.getAttribute('href') === '#/table');
  const there = await poll(p, () => { const d = document.getElementById('demo-sorting')?.getBoundingClientRect(); return !!d && d.top >= 0 && d.top < innerHeight / 2; });
  await pw.quiet(p);
  const after = await p.evaluate((sel) => { const row = document.querySelector(`${sel} [aria-current="page"]`), r = row.getBoundingClientRect(), b = row.closest('nav').getBoundingClientRect(); return { q: document.querySelector('.docs__nav .ref__search input').value, focus: document.activeElement === row, inView: r.top >= b.top && r.bottom <= b.bottom, top: row.closest('nav').scrollTop, n: document.querySelectorAll(`${sel} .sg-sidebar__item`).length }; }, LIST);
  check('gallery search: a row chosen opens its section and clears the search; the open page\'s row is in view and has the focus', there && after.q === '' && after.focus && after.inView && after.top > 0 && after.n === pages.length, JSON.stringify({ there, after }));
  /* not kept: a reload starts empty */
  await field.fill('step'); await p.reload(); await mounted(p);
  check('gallery search: its text is not in the address and a reload starts empty', (await field.inputValue()) === '' && !/step/.test(p.url()), p.url());
});

test('gallery search at 390 px: in the drawer; Escape clears first; a row chosen closes it', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/inputs`, { width: 390, height: 844 });
  const field = p.locator('#docs-nav .ref__search input'), isOpen = (v) => poll(p, (v) => document.querySelector('.docs')?.dataset.navOpen === v, v);
  await p.locator('.site-head__menu').click();
  const opened = await isOpen('true');
  await field.fill('stepper');
  await pw.until(p, () => document.querySelector('#docs-nav .sg-sidebar__scroll .sg-sidebar__item .ref__name')?.textContent === 'Stepper');
  await p.locator('#docs-nav .sg-sidebar__scroll .sg-sidebar__item').first().focus();
  await p.keyboard.press('Escape');
  const cleared = (await field.inputValue()) === '' && (await p.evaluate(() => document.querySelector('.docs')?.dataset.navOpen)) === 'true';
  check('gallery search in the drawer: Escape on a match clears the search and leaves the drawer open', opened && cleared, JSON.stringify({ opened, cleared }));
  await field.fill('stepper');
  await pw.until(p, () => document.querySelector('#docs-nav .sg-sidebar__scroll .sg-sidebar__item .ref__name')?.textContent === 'Stepper');
  /* from the keyboard: WebKit gives a link pressed with the pointer no focus, in this drawer as in any */
  await p.locator('#docs-nav .sg-sidebar__scroll .sg-sidebar__item').first().focus();
  await p.keyboard.press('Enter');
  const closed = await isOpen('false');
  const there = await poll(p, () => { const d = document.getElementById('demo-switch-slider-stepper')?.getBoundingClientRect(); return location.hash === '#/inputs/switch-slider-stepper' && !!d && d.top >= 0 && d.top < innerHeight / 2; });
  const menu = await poll(p, () => document.activeElement?.classList.contains('site-head__menu'));
  check('gallery search in the drawer: a row chosen closes the drawer, opens the section and clears the search; the focus is on the menu button', closed && there && menu && (await field.inputValue()) === '', JSON.stringify({ closed, there, hash: await p.evaluate(() => location.hash) }));
});

test('reference index: sections, search, category, Back to the row', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/`);
  const index = () => p.evaluate(() => ({
    sections: [...document.querySelectorAll('.docs__page section:not([class*="sg-"]) > h2')].map((h) => ({ title: h.textContent, names: [...h.parentElement.querySelectorAll('.specs__name')].map((e) => e.textContent) })),
    count: document.querySelector('.specs__count')?.textContent,
  }));
  const titles = (x) => x.sections.map((s) => s.title).join();
  const all = await index(), hooks = all.sections[2]?.names ?? [];
  check('reference index: the components, types, hooks and functions, each a section in that order; the hooks are use…', titles(all) === '컴포넌트,타입,훅,함수' && all.sections.every((s) => s.names.length > 0) && hooks.every((n) => /^use[A-Z]/.test(n)) && all.sections[3].names.every((n) => !/^use[A-Z]/.test(n)), JSON.stringify({ titles: titles(all), count: all.count }));
  const search = p.locator('.specs__tools input');
  /* each change of the search or the category, read once the count under it has changed (up to 5 s) */
  const count = () => p.evaluate(() => document.querySelector('.specs__count')?.textContent);
  const after = async (act) => { const was = await count(); await act(); await p.waitForFunction((b) => document.querySelector('.specs__count')?.textContent !== b, was, { timeout: 5000 }).catch(() => {}); };
  /* "useT", not "use": MenuSeparator has "use" in it */
  await after(() => search.fill('useT'));
  const h = await index();
  check('reference index: a search that finds only hooks shows them alone, and the count says so', titles(h) === '훅' && h.sections[0].names.join() === 'useTheme,useToast' && h.count === '컴포넌트 0개, 타입 0개, 훅 2개, 함수 0개', JSON.stringify(h));
  await after(() => search.fill('tick'));
  const f = await index();
  check('reference index: a search that finds only a function shows it alone', titles(f) === '함수' && f.sections[0].names.join() === 'niceTicks', JSON.stringify(f));
  await after(() => search.fill(''));
  /* the sections' headings keep one id each, from their kind, however often the search hides and shows them (the
     contents button finds a heading by its id) */
  const ids = await p.evaluate(() => [...document.querySelectorAll('.docs__page section:not([class*="sg-"]) > h2')].map((h) => h.id));
  check('reference index: after a search and its clearing, each section heading has its own id, from its kind', ids.join() === 'index-components,index-types,index-hooks,index-functions', ids.join());
  const pick = (name) => after(async () => { await p.locator('.specs__tools').getByRole('combobox').click(); await p.getByRole('option', { name }).click(); });
  await pick('데이터');
  const d = await index(), of = (t) => d.sections.find((s) => s.title === t)?.names ?? [];
  check('reference index: a category narrows every section (data: no hooks; its types and functions)', titles(d) === '컴포넌트,타입,함수' && of('타입').includes('ChartSeries') && !of('타입').includes('ToastOptions') && of('함수').join() === 'diffLines,meterTone,niceTicks,summarizeToolCallStatuses,tableToCSV' && of('컴포넌트').includes('DataTable'), JSON.stringify({ titles: titles(d), types: of('타입'), functions: of('함수') }));
  await pick('전체');
  /* Back from a hook's entry: the index as it was, the focus on the hook's row */
  await p.locator('.docs__page .specs__list a[href="#/useToast"]').click();
  const opened = await entry(p, 'useToast');
  await p.waitForFunction(() => document.title.startsWith('useToast · '), null, { timeout: 5000 }).catch(() => {});
  const title = await p.title();
  await p.goBack();
  await p.waitForFunction(() => document.activeElement?.getAttribute('href') === '#/useToast', null, { timeout: 5000 }).catch(() => {});
  const back = await p.evaluate(() => ({ href: document.activeElement?.getAttribute('href') ?? null, row: !!document.activeElement?.closest('.docs__page .specs__list'), hash: location.hash }));
  check('reference: a hook\'s entry names itself in the window\'s title; Back to the index puts the focus on its row', opened && title === 'useToast · 레퍼런스 · Satin Glass' && back.href === '#/useToast' && back.row && back.hash === '#/', JSON.stringify({ title, ...back }));
});

/* opened directly: a hook (its signature, a link to the type it takes, what it returns, no parameter table), a type
   alias (its definition) and a declarative child (its options and a link to the component that reads it), each marked
   in the rail */
test('reference entries opened directly: a hook, a type alias, a declarative child', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/useToast`);
  const read = () => p.evaluate(() => ({
    title: document.querySelector('.docs__content header')?.firstElementChild?.textContent,
    kind: document.querySelector('.docs__content header .specs__kind')?.textContent,
    code: [...document.querySelectorAll('.docs__page .api__code')].map((c) => c.textContent),
    links: [...document.querySelectorAll('.docs__page .api__code .api__ref, .docs__page .api__returns .api__ref')].map((a) => a.getAttribute('href')),
    returns: !!document.querySelector('.docs__page .api__returns .api__desc'),
    options: [...document.querySelectorAll('.docs__page .api__table tbody th code')].map((c) => c.textContent),
    parent: document.querySelector('.docs__page .specs__child a')?.getAttribute('href') ?? null,
    rail: document.querySelector('.docs__nav [aria-current="page"]')?.textContent ?? null,
  }));
  const hook = { opened: await entry(p, 'useToast'), ...await read() };
  check('reference #/useToast: a hook — its signature, ToastOptions linked, what it returns, no parameter table, marked in the rail', hook.opened && hook.title === 'useToast' && hook.kind === '훅' && hook.code.length === 1 && hook.code[0].startsWith('useToast(): ') && hook.links.includes('#/ToastOptions') && hook.returns && hook.options.length === 0 && hook.rail === 'useToast', JSON.stringify(hook));
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko')}#/CloseReason`);
  const alias = { opened: await entry(p, 'CloseReason'), ...await read() };
  check('reference #/CloseReason: a type alias — its definition, no table', alias.opened && alias.title === 'CloseReason' && alias.kind === '타입' && alias.code.length === 1 && alias.code[0].startsWith("type CloseReason = 'escape' | ") && alias.options.length === 0 && alias.rail === 'CloseReason', JSON.stringify(alias));
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko')}#/Tab`);
  const tab = { opened: await entry(p, 'Tab'), ...await read() };
  check('reference #/Tab: a declarative child — its options, and a link to TabBar, which reads them', tab.opened && tab.title === 'Tab' && tab.kind === '컴포넌트' && ['dataAttributes', 'value', 'label', 'icon', 'badge', 'disabled'].every((n) => tab.options.includes(n)) && tab.parent === '#/TabBar' && tab.rail === 'Tab', JSON.stringify(tab));
});

/* a component's entry: an example that works, its code and the style tables folded; an address that names a section
   opens it there, the folded ones too, and Back returns to the place left (#940) */
test('reference entry: the example, what is folded, and links to a section', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/Button`);
  const heads = () => p.$$eval('.docs__page .section > h2', (hs) => hs.map((h) => h.parentElement.id.slice(5)));
  check('reference #/Button: the example first, then options, states, accessibility, the style details', (await entry(p, 'Button')) && (await heads()).join() === 'example,options,comparison,accessibility,style', (await heads()).join());
  check('reference #/Button: no style table drawn until it is asked for', (await p.locator('.spec__part').count()) === 0);
  const live = p.locator('#demo-example .usage__live').getByRole('button', { name: 'Save' });
  await live.click();
  check('reference #/Button: its example works', await poll(p, () => document.querySelector('#demo-example .usage__live button')?.getAttribute('aria-busy') === 'true'));
  const code = p.locator('#demo-example').getByRole('button', { name: '코드', exact: true });
  const was = await code.getAttribute('aria-expanded'); await code.click(); await pw.quiet(p);
  check('reference #/Button: its code is folded, and opens', was === 'false' && await p.locator('#demo-example .sg-accordion__region').evaluate((r) => r.offsetHeight > 100 && !r.inert && r.textContent.includes("from '@satin-glass/react'")));

  /* to a section, by a link: the same entry, the tables open, the heading below the header with the focus */
  const top = () => p.evaluate(() => { const a = document.activeElement; return { id: a.closest('section')?.id, h: a.tagName, y: Math.round(a.getBoundingClientRect().top), head: Math.round(document.querySelector('.site-head__bar').getBoundingClientRect().bottom) }; });
  await p.evaluate(() => scrollTo(0, 120)); await pw.quiet(p);
  await p.evaluate(() => { location.hash = '#/Button/states'; });
  await pw.until(p, () => document.activeElement.closest('#demo-states')); await pw.quiet(p);
  const s = await top();
  check('reference #/Button/states: opened at that table, below the header', s.id === 'demo-states' && s.h === 'H4' && s.y >= s.head && s.y < s.head + 80, JSON.stringify(s));
  check('reference #/Button/states: the rail still marks the entry', (await p.locator('.docs__nav [aria-current="page"]').textContent()) === 'Button');
  await p.goBack(); await pw.quiet(p);
  const folded = () => p.locator('#demo-style .sg-accordion__trigger').getAttribute('aria-expanded');
  check('reference: Back from a section, the place left, the style details folded as they were', await poll(p, () => location.hash === '#/Button' && Math.abs(scrollY - 120) <= 2) && (await folded()) === 'false', `${await p.evaluate(() => scrollY)} ${await folded()}`);
  /* and on: they are open, as left there */
  await p.goForward(); await pw.quiet(p);
  check('reference: Forward to the section, open', await poll(p, () => location.hash === '#/Button/states' && scrollY > 1000) && (await folded()) === 'true', `${await p.evaluate(() => scrollY)} ${await folded()}`);

  /* the style details opened by hand, a place far down in them, another entry: Back finds both */
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko&d=5')}#/Button`); await entry(p, 'Button');
  await p.locator('#demo-style .sg-accordion__trigger').click(); await pw.quiet(p);
  await p.evaluate(() => document.querySelector('#demo-motion').scrollIntoView()); await pw.quiet(p);
  const far = await p.evaluate(() => scrollY);
  await p.evaluate(() => { location.hash = '#/ButtonGroup'; }); await entry(p, 'ButtonGroup'); await pw.quiet(p);
  await p.goBack(); await entry(p, 'Button');
  check('reference: Back to an entry whose style details were open, the place left in them', far > 3000 && await poll(p, (y) => Math.abs(scrollY - y) <= 2, far), `${far} ${await p.evaluate(() => scrollY)}`);

  /* a section's own link, again from elsewhere on the page; then the entry's row in the rail: its top */
  const parts = p.locator('#demo-parts > h4 > a');
  for (const n of [1, 2]) {
    await parts.click(); await pw.until(p, () => document.activeElement.closest('#demo-parts')); await pw.quiet(p);
    const r = await top();
    check(`reference: a section's own link, followed ${n === 1 ? 'once' : 'again'}`, r.id === 'demo-parts' && r.y >= r.head && r.y < r.head + 80 && new URL(p.url()).hash === '#/Button/parts', JSON.stringify(r));
    await p.evaluate(() => { document.activeElement.blur(); document.querySelector('#demo-motion').scrollIntoView(); }); await pw.quiet(p);
  }
  await p.locator('.docs__nav a[href="#/Button"]').click(); await pw.quiet(p);
  check('reference: the entry\'s row in the rail, from a section: its top', await poll(p, () => scrollY === 0 && location.hash === '#/Button'), String(await p.evaluate(() => scrollY)));

  /* opened directly, and closed again */
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko&d=1')}#/Switch/parts`); await entry(p, 'Switch');
  await pw.until(p, () => document.activeElement.closest('#demo-parts')); await pw.quiet(p);
  const d = await top();
  check('reference #/Switch/parts, opened directly: at its parts', d.id === 'demo-parts' && d.y >= d.head && d.y < d.head + 80, JSON.stringify(d));
  const fold = p.locator('#demo-style .sg-accordion__trigger');
  await fold.click(); await pw.quiet(p);
  check('reference: the style details close again', (await fold.getAttribute('aria-expanded')) === 'false' && await p.locator('#demo-style .sg-accordion__region').evaluate((r) => r.offsetHeight === 0 && r.inert));

  /* the language changed there, come back to from another section: the reader stays, the focus too */
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko&d=3')}#/Switch/parts`); await entry(p, 'Switch');
  await pw.until(p, () => document.activeElement.closest('#demo-parts')); await pw.quiet(p);
  await p.locator('#demo-motion > h4 > a').click(); await pw.until(p, () => document.activeElement.closest('#demo-motion')); await pw.quiet(p);
  await p.goBack(); await pw.until(p, () => location.hash === '#/Switch/parts'); await pw.quiet(p);
  await p.locator('.site-head').getByRole('radio', { name: 'English' }).click(); await pw.until(p, () => document.documentElement.lang === 'en'); await pw.quiet(p);
  check('reference: another language at a section keeps the focus on its control', await p.evaluate(() => !!document.activeElement.closest('.site-head') && !!document.querySelector('#demo-parts')));

  /* an example's links go nowhere here */
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko&d=4')}#/Tag`); await entry(p, 'Tag');
  await p.locator('#demo-example .usage__live a[href^="#"]').first().click(); await pw.quiet(p);
  check('reference #/Tag: a link in the example keeps the entry', new URL(p.url()).hash === '#/Tag');

  /* one with no example starts at its options; one without the section named opens at its top */
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko&d=2')}#/VisuallyHidden/variants`);
  check('reference #/VisuallyHidden/variants: no example, no such table: its top', (await entry(p, 'VisuallyHidden')) && (await heads())[0] === 'options' && (await p.evaluate(() => scrollY)) === 0, (await heads()).join());
});

/* an example whose code does not come: the entry is whole without it, and says so */
test('reference entry: an example that does not load', async ({ newPage, pageErrors }) => {
  const before = pageErrors.length;
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.route(/assets\/overlays-sheet[^/]*\.js/, (r) => r.abort());
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko')}#/Sheet`);
  check('reference #/Sheet: its options are there', await entry(p, 'Sheet'));
  check('reference #/Sheet: the example could not be loaded, and a way to try again', (await p.locator('#demo-example').textContent()).includes('예제를 불러오지 못했습니다.') && await p.locator('#demo-example').getByRole('button', { name: '다시 불러오기' }).count() === 1);
  pageErrors.splice(before);   /* the requests stopped here */
});

/* ---- the gallery's sections link to the reference's entries ---- */
test('gallery and reference link to each other', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`);
  const link = p.locator('.docs__page a[href*="reference/"]', { hasText: 'IconButton' }).first();
  check('gallery: a section names its components, each a link to its reference entry', (await link.count()) === 1);
  await link.click();
  await p.waitForURL((u) => u.pathname === '/reference/' && u.hash === '#/IconButton', { timeout: 5000 }).catch(() => {});
  await p.waitForSelector('.api__table', { timeout: 10000 }).catch(() => {});
  check('gallery: the link opens the entry', new URL(p.url()).hash === '#/IconButton' && (await p.locator('.api__table').count()) > 0, at(p));
  /* and back: the entry's link to its demo names the gallery's page and section by their titles, in the reader's
     language (#300) */
  const demo = await p.locator('.specs__demos a').first().evaluate((a) => ({ text: a.textContent, href: a.getAttribute('href') }));
  check('reference: an entry\'s link to its demo names the page and the section by their titles', demo.text === '갤러리 › 버튼 › 아이콘 버튼과 그룹' && /gallery\/.*#\/buttons\/icon-buttons$/.test(demo.href), JSON.stringify(demo));
});

/* ---- the contents button in the header ---- */
/* on a phone: a section chosen from its menu lands below the header, its heading focused */
test('contents at 390 px: a section from the menu', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`, { width: 390, height: 844 });
  await p.locator('.site-head .docs__contents-btn').click();
  const items = p.locator('.docs__contents-menu [role="menuitem"]');
  await items.nth(1).waitFor(); await pw.quiet(p);
  /* the second section: the last one sits too near the page's end to come up to the header */
  const name = (await items.nth(1).textContent()).trim();
  await items.nth(1).click();
  /* the heading focused (5 s at most), then the page still (its scroll ended) */
  /* the heading focused and below the header (5 s at most: the focus comes as a smooth scroll is asked for, which may
     start a frame or more later), then the page still */
  await pw.until(p, () => { const h = document.activeElement, t = h?.getBoundingClientRect().top ?? -1; return h?.tagName === 'H2' && t >= 64 && t < 200; }, null, { max: 5000 }); await pw.quiet(p);
  const r = await p.evaluate(() => { const h = document.activeElement; return { tag: h?.tagName, text: h?.textContent?.trim(), top: Math.round(h?.getBoundingClientRect().top ?? -1) }; });
  check('contents at 390 px: a section chosen from the menu lands below the header, its heading focused', r.tag === 'H2' && r.text === name && r.top >= 64 && r.top < 200, JSON.stringify(r));
});
/* as the window widens until the rail shows, focus on the button goes to the rail, at the section in view */
test('contents: the focus goes to the rail as it takes the button\'s place', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`, { width: 1400, height: 900 });
  await p.locator('.site-head .docs__contents-btn').focus();
  await p.setViewportSize({ width: 1700, height: 900 });
  await pw.until(p, () => !!document.activeElement?.closest('.docs__toc'), null, { max: 5000 }); await pw.quiet(p);
  const r = await p.evaluate(() => ({ button: !!document.querySelector('.site-head .docs__contents-btn'), inRail: !!document.activeElement?.closest('.docs__toc'), at: document.activeElement?.textContent }));
  check('contents: focus on the header\'s button goes to the rail when the rail takes its place', !r.button && r.inRail, JSON.stringify(r));
});
/* the reader who goes elsewhere as the rail comes in keeps the focus they chose (#733 R-394) */
test('contents: a control focused as the rail comes in keeps the focus', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/buttons`, { width: 1400, height: 900 });
  await p.locator('.site-head .docs__contents-btn').focus();
  /* in the page, in the frame the button goes: a move made by hand can come later than the 400 ms it is about */
  await p.evaluate(() => {
    const to = document.querySelector('main .docs__page button');
    new MutationObserver((_, o) => { if (document.querySelector('.site-head .docs__contents-btn')) return; o.disconnect(); to.focus(); window.__to = to; window.__at = performance.now(); }).observe(document.querySelector('.site-head'), { childList: true, subtree: true });
  });
  await p.setViewportSize({ width: 1700, height: 900 });
  const past = await p.waitForFunction(() => window.__at && performance.now() - window.__at > 600, null, { timeout: 5000 }).then(() => true, () => false);
  check('contents: a control focused as the rail comes in keeps the focus', past && await p.evaluate(() => document.activeElement === window.__to), await p.evaluate(() => document.activeElement?.outerHTML.slice(0, 120)));
});

/* Back to an address with another language: the page is in it again, and so are its links (#733 R-393) */
test('language: Back to an earlier address brings its language back', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=en')}#/buttons`, { width: 1400, height: 900 });
  const at = () => p.evaluate(() => ({ html: document.documentElement.lang, q: new URLSearchParams(location.search).get('lang'), link: new URL(document.querySelector('.site-head a[href*="/reference/"]').href).searchParams.get('lang') }));
  await p.locator('.docs__nav a[href="#/inputs"]').click();
  await p.waitForFunction(() => location.hash === '#/inputs');
  await p.locator('.site-head .docs__lang [role="radio"]:not([aria-checked="true"])').click();
  await p.waitForFunction(() => document.documentElement.lang === 'ko', null, { timeout: 5000 });
  await p.goBack();
  await p.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 5000 }).catch(() => {});
  const r = await at();
  check('language: Back to an earlier address brings its language back', r.html === 'en' && r.q === 'en' && r.link === 'en', JSON.stringify(r));
});

/* a guide whose code does not come (offline, a new release): the reference stays, and says so (#733 R-392) */
test('reference: a guide that cannot be loaded leaves the rest in place', async ({ newPage, pageErrors }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=en')}#/`, { width: 1400, height: 900 });
  await p.route(/guides[^/]*\.js/, (r) => r.abort());
  const before = pageErrors.length;
  await p.locator('.docs__nav a[href="#/guide/start"]').click();
  const alert = p.locator('.docs__page[role="alert"]');
  await alert.getByRole('button', { name: 'Reload' }).waitFor({ timeout: 5000 }).catch(() => {});
  const said = await alert.locator('header').innerText().catch(() => '');
  const nav = await p.locator('.docs__nav a[href="#/Button"]').count();
  /* the state of a page not fetched, not that of one that threw: its words are what is checked */
  check('reference: a guide that cannot be loaded says so, as a matter of the connection, with the list beside it', /^Couldn’t load this page\n/.test(said) && /Check your connection/.test(said) && nav === 1, `${said.replace(/\n/g, ' / ')}, rail ${nav}`);
  /* what the browser and React write of the import made to fail is not an error of the page (Firefox gives it no words) */
  await pw.quiet(p); pageErrors.splice(before);
  await p.locator('.docs__nav a[href="#/Button"]').click();
  check('reference: and another page opens as usual', await entry(p, 'Button'));
});

/* a reader who leaves for another document while a page's code loads: Firefox drops the code at once and its import()
   fails with the page still shown, which is not a page that could not be loaded */
test('gallery: leaving while a page loads does not say it could not be loaded', async ({ newPage, pageErrors }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.addInitScript(() => { new MutationObserver(() => { const a = document.querySelector('main .docs__page[role="alert"]'); if (a) sessionStorage.setItem('test-alert', a.innerText); }).observe(document, { childList: true, subtree: true }); });
  let release, asked; const held = new Promise((r) => { release = r; }), loading = new Promise((r) => { asked = r; });
  await p.route(/assets\/table-[^/]*\.js/, async (r) => { asked(); await held; await r.continue().catch(() => {}); });
  /* the next document answers late, so that this one is still there when its code is dropped */
  await p.route((u) => u.pathname === '/reference/', async (r) => { await new Promise((d) => { setTimeout(d, 500); }); await r.continue(); });
  const before = pageErrors.length;
  await p.goto(`${pw.GALLERY}/${withQ('lang=en')}#/table`); await loading; await p.locator('.site-head__nav a[data-case="reference"]').click();
  await p.waitForURL((u) => u.pathname === '/reference/'); release(); await loaded(p);
  const said = await p.evaluate(() => sessionStorage.getItem('test-alert'));
  check('gallery: left for another document while a page loads: no word of a page that could not be loaded, and no error', said === null && pageErrors.length === before, JSON.stringify({ said, errors: pageErrors.slice(before) }));
});

/* a page's code that came but threw as it ran: import() fails as it does for a file not fetched, but the connection is
   not to blame, and the error is there to read (R-560) */
test('gallery: a page whose code throws as it loads says so, with the error', async ({ newPage, pageErrors }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.route(/assets\/dashboard-[^/]*\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: 'throw new RangeError("e2e: broken at its top"); export const Dashboard = null;' }));
  const before = pageErrors.length;
  await p.goto(`${pw.GALLERY}/${withQ('lang=en')}#/dashboard`);
  const alert = p.locator('main .docs__page[role="alert"]');
  await alert.locator('summary').click({ timeout: 10000 });
  const said = await alert.locator('header').innerText(), error = await alert.locator('details pre').innerText();
  check('gallery: code that threw as it loaded: could not be loaded, nothing about the connection, the error in the details', /^Couldn’t load this page\n/.test(said) && !/connection/i.test(said) && error.startsWith('RangeError: e2e: broken at its top') && /dashboard-/.test(error), JSON.stringify({ said, error: error.slice(0, 160) }));
  await pw.quiet(p); pageErrors.splice(before);
});

/* a page that throws as it draws is told from one that did not load, and shows its error (R-560) */
test('gallery: a page that throws says so, with the error; Try again draws it', async ({ newPage, pageErrors }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  /* the page's own module, its component made to throw until told not to */
  await p.route(/assets\/dashboard-[^/]*\.js/, async (r) => {
    const from = await r.fetch(), code = await from.text();
    const body = code.replace(/([\w$]+) as Dashboard\b/, 'Broken__ as Dashboard') + `;function Broken__(p) { if (!globalThis.__mended) throw new Error("e2e: broken on purpose"); return ${/([\w$]+) as Dashboard\b/.exec(code)?.[1]}(p); }`;
    await r.fulfill({ response: from, body });
  });
  const before = pageErrors.length;
  await p.goto(`${pw.GALLERY}/${withQ('lang=en')}#/dashboard`);
  const alert = p.locator('main .docs__page[role="alert"]');
  await alert.locator('details').waitFor({ timeout: 10000 });
  const said = await alert.locator('header').innerText(), closed = !(await alert.locator('details pre').isVisible());
  await alert.locator('summary').click();
  const text = await alert.locator('details pre').innerText();
  check('gallery: a page that throws says it stopped, with the error\'s message and the component stack, folded', /^This page stopped working\n/.test(said) && closed && text.startsWith('Error: e2e: broken on purpose') && /\bat Broken__\b|\bBroken__@/.test(text), JSON.stringify({ said, closed, text: text.slice(0, 160) }));
  await p.evaluate(() => { globalThis.__mended = true; });
  await alert.getByRole('button', { name: 'Try again' }).click();
  /* the page itself, drawn: its title and its demos */
  const back = await p.locator('main .docs__page:not([role="alert"]) header h1').waitFor({ timeout: 5000 }).then(() => true, () => false);
  const drawn = await p.evaluate(() => ({ alert: !!document.querySelector('main [role="alert"].docs__page'), h1: document.querySelector('main h1')?.textContent, buttons: document.querySelectorAll('main .docs__page button').length, focus: document.activeElement?.id }));
  check('gallery: Try again draws the page, the focus in it', back && !drawn.alert && drawn.h1 === 'Dashboard' && drawn.buttons > 3 && drawn.focus === 'content', JSON.stringify(drawn));
  /* what React writes of the error made on purpose is not one of the page's */
  await pw.quiet(p); pageErrors.splice(before);
});

/* an address that names no page: said so, with the name and a way on (R-556) */
for (const [doc, base, hash, name] of [['gallery', pw.GALLERY, '#/nope', 'nope'], ['gallery', pw.GALLERY, '#/Buttons', 'Buttons'], ['gallery', pw.GALLERY, '#/buttons/icon-buttons/more', 'buttons/icon-buttons/more'], ['gallery', pw.GALLERY, '#/%ZZ', '%ZZ'], ['reference', pw.REFERENCE, '#/NoSuchComponent', 'NoSuchComponent'], ['reference', pw.REFERENCE, '#/guide/nope', 'guide/nope'], ['reference', pw.REFERENCE, '#/Button/more', 'Button/more'], ['reference', pw.REFERENCE, '#/Button/%ZZ', 'Button/%ZZ']]) for (const lang of ['en', 'ko']) test(`${doc} ${hash}, ${lang}: not found`, async ({ newPage }) => {
  const p = await open(newPage, `${base}/${withQ(`lang=${lang}`)}${hash}`);
  const r = await p.evaluate(() => { const a = document.querySelector('main .docs__page'); return { role: a?.getAttribute('role'), h1: a?.querySelector('h1')?.textContent, name: a?.querySelector('code')?.textContent, title: document.title, marked: document.querySelectorAll('.docs__nav .sg-sidebar__item[aria-current="page"]').length }; });
  const title = { gallery: ['Page not found · Gallery', '페이지를 찾을 수 없음 · 갤러리'], reference: ['Entry not found · Reference', '항목을 찾을 수 없음 · 레퍼런스'] }[doc][lang === 'en' ? 0 : 1];
  check(`${doc} ${hash} (${lang}): an alert with a heading and the name asked for, the window's title, no row marked`, r.role === 'alert' && !!r.h1 && r.name === name && r.title === `${title} · Satin Glass` && r.marked === 0, JSON.stringify(r));
  await p.locator('main .docs__page').getByRole('link').click();
  check(`${doc} ${hash} (${lang}): its link opens the overview, the focus on the page it opens`, await poll(p, () => location.hash === '#/' && !!document.querySelector('main .docs__page:not([role="alert"]) .specs__list') && !!document.activeElement?.closest('main')), `${at(p)}, focus ${await p.evaluate(() => document.activeElement?.tagName)}`);
});
/* an address written another way for a page there is, and a section the page does not have: the page, at its top */
test('gallery: an encoded address, and an unknown section, open their page at its top', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  for (const hash of ['#/%62uttons', '#/buttons/', '#/buttons/no-such-section']) {
    await p.goto('about:blank'); await p.goto(`${pw.GALLERY}/${withQ('lang=en')}${hash}`); await loaded(p);
    const r = await p.evaluate(() => ({ h1: document.querySelector('main h1')?.textContent, alert: !!document.querySelector('main .docs__page[role="alert"]'), marked: document.querySelector('.docs__nav .sg-sidebar__item[aria-current="page"]')?.getAttribute('href'), y: scrollY }));
    check(`gallery ${hash}: Buttons, at its top`, r.h1 === 'Buttons' && !r.alert && r.marked === '#/buttons' && r.y === 0, JSON.stringify(r));
  }
  /* a section is looked for while the page's code loads, not for ten seconds after */
  const asked = await p.evaluate(async () => {
    const get = Document.prototype.getElementById; let n = 0;
    document.getElementById = function (id) { if (id === 'demo-nor-this') n++; return get.call(this, id); };
    location.hash = '#/buttons/nor-this';
    await new Promise((r) => { setTimeout(r, 500); });   // fixed: some thirty frames, in each of which it was looked for
    delete document.getElementById; return n;
  });
  check('gallery: an unknown section is looked for once the page is drawn, not over and over', asked >= 1 && asked <= 4, `${asked} times in 500 ms`);
});
test('gallery: a demo\'s tag links keep the page', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/feedback`);
  const links = p.locator('[data-demo="tags-link"] a:not([target])'), n = await links.count();
  for (let i = 0; i < n; i++) await links.nth(i).click();
  const r = await p.evaluate(() => ({ hash: location.hash, demo: !!document.querySelector('[data-demo="tags-link"]'), focus: document.activeElement?.id }));
  check('gallery: a demo\'s tag links keep the page, the focus on what they link to', n > 1 && r.hash === '#/feedback' && r.demo && r.focus === 'tags-subject', JSON.stringify({ n, ...r }));
  /* with a modifier the click is the browser's (a new tab): left to it, and stopped here once that is known */
  const left = await links.first().evaluate((a) => ['ctrlKey', 'metaKey', 'shiftKey'].map((key) => {
    let own = null; const see = (e) => { own = e.defaultPrevented; e.preventDefault(); };
    addEventListener('click', see, { once: true });
    a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, [key]: true })); return own;
  }));
  check('gallery: a tag link clicked with Ctrl, Cmd or Shift is left to the browser', left.every((x) => x === false), JSON.stringify(left));
});
/* GitHub Pages serves 404.html at any path: its links are absolute, from the path the site was built for (DOCS_BASE in
   apps/docs/vite.config.ts; the root here, where the run serves the site), and are followed as they are */
test('404.html: both languages, the three documents, no script', async ({ newPage }) => {
  const p = await newPage({ javaScriptEnabled: false });
  await p.goto(`${pw.ORIGIN}/404.html`);
  const heads = await p.getByRole('heading').allTextContents(), n = await p.getByRole('link').count(), ko = await p.locator('[lang="ko"]').getByRole('link').count();
  check('404.html: a heading and three links in each language', heads.length === 2 && n === 6 && ko === 3, JSON.stringify({ heads, n, ko }));
  const seen = [], hrefs = await p.getByRole('link').evaluateAll((l) => l.map((a) => a.getAttribute('href')));
  for (let i = 0; i < n; i++) {
    await p.goto(`${pw.ORIGIN}/404.html`); await p.getByRole('link').nth(i).click();
    await p.waitForURL((u) => u.pathname !== '/404.html', { timeout: 5000 }).catch(() => {});
    seen.push(`${await p.locator('html').getAttribute('data-doc')} ${new URL(p.url()).searchParams.get('lang')}`);
  }
  check('404.html: each link opens its document in its language, from any depth', seen.join() === 'home en,gallery en,reference en,home ko,gallery ko,reference ko' && hrefs.every((h) => h.startsWith('/')), JSON.stringify({ seen, hrefs }));
});

/* Back and Forward go to where the reader was; a link opens a page at its top (R-557) */
test('scroll: Back, Forward and a reload return to the place, a link starts at the top', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/inputs`);
  const to = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await pw.quiet(p); };
  const is = (hash, y) => poll(p, ([hash, y]) => location.hash === hash && !!document.querySelector(`.docs__nav a[aria-current="page"][href="${hash}"]`) && Math.abs(scrollY - y) <= 1, [hash, y]);
  const y = () => p.evaluate(() => `${location.hash} ${Math.round(scrollY)}`);
  await to(1200);
  await p.locator('.docs__nav a[href="#/table"]').click();
  check('scroll: a link opens a page at its top', await is('#/table', 0), await y());
  await pw.quiet(p); await to(700);
  await p.goBack();
  check('scroll: Back returns to the place', await is('#/inputs', 1200), await y());
  await pw.quiet(p); await p.goForward();
  check('scroll: Forward too', await is('#/table', 700), await y());
  await pw.quiet(p); await p.goBack(); await is('#/inputs', 1200); await pw.quiet(p);
  await p.reload();
  check('scroll: and a reload', await is('#/inputs', 1200), await y());
  /* a reader who scrolls while the place is being held is left where they go: still there after the page would have
     settled. Interrupted in the very frame it is seen held (scroll.ts turns scroll anchoring off as long as it holds) */
  await pw.quiet(p); await p.goForward();
  const held = await p.waitForFunction(() => {
    if (location.hash !== '#/table' || document.documentElement.style.overflowAnchor !== 'none' || Math.abs(scrollY - 700) > 1) return false;
    scrollTo(0, 300); return true;
  }, null, { timeout: 5000, polling: 'raf' }).then(() => true, () => false);
  await p.waitForTimeout(800);   // fixed: longer than the page holds a place it has reached (300 ms still, scroll.ts)
  check('scroll: a reader who scrolls while Forward holds its place is not pulled back', held && (await y()) === '#/table 300', `held at 700: ${held}, then ${await y()}`);
});
/* two entries of one address: from one to the other no hash changes, and each has its own place */
test('scroll: two entries with the same address each keep their place', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/inputs`);
  const to = async (y) => { await p.evaluate((y) => scrollTo(0, y), y); await pw.quiet(p); };
  const link = async (id) => { await p.locator(`.docs__nav a[href="#/${id}"]`).click(); await poll(p, (id) => !!document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && scrollY === 0, id); await pw.quiet(p); };
  const is = (y) => poll(p, (y) => location.hash === '#/inputs' && Math.abs(scrollY - y) <= 1, y);
  const y = () => p.evaluate(() => `${location.hash} ${Math.round(scrollY)}`);
  await to(1200); await link('table'); await link('inputs'); await to(400);
  await p.evaluate(() => history.go(-2));
  check('scroll: two entries back, to the same page: where it was left there', await is(1200), await y());
  await pw.quiet(p); await to(900);
  await p.evaluate(() => history.go(2));
  check('scroll: and two forward', await is(400), await y());
  await pw.quiet(p); await p.evaluate(() => history.go(-2));
  check('scroll: the place is kept again after it was restored', await is(900), await y());
});
/* a reader who leaves before the page has come back does not lose its place: a press and a key that scrolls nothing are
   not a scroll */
test('scroll: a page left before its place was restored keeps it', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/table`);
  await p.evaluate(() => scrollTo(0, 1200)); await pw.quiet(p);
  /* the place it has is where the page stands as it goes: text above that is laid out again after the scroll moves it a
     few px with what the reader sees (scroll anchoring), so not always the 1200 asked for */
  await p.evaluate(() => addEventListener('pagehide', () => sessionStorage.setItem('test-left', String(scrollY))));
  /* its code held back over a reload, so its place cannot be reached yet */
  let release; const wait = new Promise((r) => { release = r; });
  await p.route(/assets\/table-[^/]*\.js/, async (r) => { await wait; await r.continue(); });
  await p.reload(); await p.locator('.docs__nav a[href="#/charts"]').waitFor();
  const before = await p.evaluate(() => `${scrollY} ${document.documentElement.style.overflowAnchor}`);
  const left = await p.evaluate(() => Number(sessionStorage.getItem('test-left')));
  await p.keyboard.press('Shift');
  await p.locator('.docs__nav a[href="#/charts"]').click();
  await poll(p, () => location.hash === '#/charts'); release(); await pw.quiet(p);
  await p.goBack();
  const back = await poll(p, (left) => location.hash === '#/table' && Math.abs(scrollY - left) <= 1, left, 10000);
  check('scroll: a page left while it loads, by a link, comes back to the place it had', left > 1000 && before === '0 none' && back, `reloaded at ${left}, before leaving: ${before}, then ${await p.evaluate(() => `${location.hash} ${Math.round(scrollY)}`)}`);
});

/* the places of sixty entries are kept, the one used longest ago dropped first: an entry reopened is in use again,
   though left before its place was restored */
test('scroll: an entry reopened is not the one a full list drops', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/table`);
  /* the oldest of a full list, put there as the page leaves */
  await p.evaluate(() => { const id = history.state.sgEntry; addEventListener('pagehide', () => sessionStorage.setItem('sg-docs-scroll', JSON.stringify([[id, 1200], ...Array.from({ length: 59 }, (_, i) => [`other-${i}`, i])]))); });
  /* the page's code comes but never finishes running, so its place cannot be reached. Not a request held back, as in the
     test above: this one leaves the document, which cuts such a request off, and where the next document is slow to come
     Firefox tells the page being left, which logs that its code did not load */
  const code = /assets\/table-[^/]*\.js/;
  await p.route(code, (r) => r.fulfill({ contentType: 'text/javascript', headers: { 'cache-control': 'no-store' }, body: 'await new Promise(() => {}); export const TablePage = null;' }));
  await p.reload(); await p.locator('.site-head__nav a[data-case="reference"]').click();
  await p.waitForURL((u) => u.pathname === '/reference/'); await p.unroute(code); await loaded(p);
  await p.goBack(); await p.waitForURL((u) => u.pathname === '/gallery/');
  const back = await poll(p, () => location.hash === '#/table' && Math.abs(scrollY - 1200) <= 1, null, 10000);
  check('scroll: an entry reopened, then left at once, is not the one a full list drops', back, await p.evaluate(() => `${location.hash} ${Math.round(scrollY)}, ${JSON.parse(sessionStorage.getItem('sg-docs-scroll')).length} kept`));
});

/* the display settings are kept as the language is; the address wins (R-558) */
test('settings: a choice is kept across documents with no query; the address wins and is not kept; the default is no choice', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/?lang=ko#/buttons`);
  const theme = () => p.evaluate(() => document.querySelector('#root > .sg-root')?.dataset.sgTheme), kept = () => p.evaluate(() => localStorage.getItem('sg-docs-mode'));
  const mode = (name) => hook(p.locator('.sg-popover'), 'radiogroup', 'mode').getByRole('radio', { name, exact: true });
  await p.locator('.site-head .docs__settings-btn').click(); await mode('다크').waitFor(); await pw.quiet(p);
  await mode('다크').click(); await poll(p, () => document.querySelector('#root > .sg-root').dataset.sgTheme === 'dark');
  const seen = [];
  for (const url of [`${pw.REFERENCE}/#/Button`, `${pw.ORIGIN}/`, `${pw.GALLERY}/#/inputs`]) { await p.goto(url); await loaded(p); seen.push(await theme()); }
  check('settings: dark chosen in the gallery holds on the three documents, with no query', seen.join() === 'dark,dark,dark', seen.join());
  await p.goto(`${pw.REFERENCE}/?mode=light#/Button`); await loaded(p);
  check('settings: the address wins, and is not kept', (await theme()) === 'light' && (await kept()) === 'dark', `${await theme()}, kept ${await kept()}`);
  await p.locator('.site-head .docs__settings-btn').click(); await mode('시스템').waitFor(); await pw.quiet(p);
  await mode('시스템').click(); await poll(p, () => localStorage.getItem('sg-docs-mode') === null);
  check('settings: System is no choice: nothing kept, nothing in the address', (await kept()) === null && !new URL(p.url()).searchParams.has('mode'), `kept ${await kept()}, ${at(p)}`);
});
/* only a choice writes the address: an entry Back returns to keeps its own, whatever is saved since; and another tab's
   choice holds here where the address says nothing */
test('settings: reading them never writes the address; another tab\'s choice is taken up', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/?lang=ko#/buttons`);
  const theme = () => p.evaluate(() => { const d = document.querySelector('#root > .sg-root').dataset; return d.sgMode ?? d.sgTheme; });
  const is = (mode) => poll(p, (mode) => { const d = document.querySelector('#root > .sg-root').dataset; return (d.sgMode ?? d.sgTheme) === mode; }, mode);
  const search = () => new URL(p.url()).search;
  const settings = async () => { await p.locator('.site-head .docs__settings-btn').click(); await p.locator('.sg-popover').waitFor(); await pw.quiet(p); };
  /* a second tab of the same browser: what it saves */
  const other = await p.context().newPage(); await other.goto(`${pw.ORIGIN}/404.html`);
  const saves = (mode) => other.evaluate((mode) => localStorage.setItem('sg-docs-mode', mode), mode);
  await p.locator('.docs__nav a[href="#/inputs"]').click(); await poll(p, () => location.hash === '#/inputs'); await pw.quiet(p);
  await settings(); await hook(p.locator('.sg-popover'), 'radiogroup', 'mode').getByRole('radio', { name: '라이트', exact: true }).click(); await is('light');
  const chosen = search();
  await saves('dark'); await pw.quiet(p);
  check('settings: what the address says holds over another tab\'s choice', chosen === '?lang=ko&mode=light' && (await theme()) === 'light', `${chosen}, ${await theme()}`);
  await p.goBack(); await poll(p, () => location.hash === '#/buttons');
  const dark = await is('dark'); await pw.quiet(p);
  check('settings: an entry before it, which says nothing, shows what is saved, its address as it was', dark && search() === '?lang=ko', `${await theme()}, ${at(p)}`);
  await saves('light');
  check('settings: another tab\'s choice shows at once where the address says nothing', await is('light') && search() === '?lang=ko', `${await theme()}, ${at(p)}`);
  /* a default the address gives outright stays in it when another setting is chosen */
  await other.evaluate(() => localStorage.clear());
  await p.goto(`${pw.GALLERY}/?lang=ko&mode=system&hc=0#/buttons`); await loaded(p);
  await settings(); await p.locator('.sg-popover').getByRole('switch').last().click();
  await poll(p, () => /[?&](rm|rt)=1/.test(location.search)); await pw.quiet(p);
  check('settings: a choice writes its own setting alone, and leaves a default the address gives', /^\?lang=ko&mode=system&hc=0&r[mt]=1$/.test(search()), at(p));
});
/* storage the browser refuses (a private window, a blocked site): nothing throws, the address carries the choice */
test('settings: with storage refused, the address still carries a choice', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.addInitScript(() => { for (const k of ['localStorage', 'sessionStorage']) Object.defineProperty(window, k, { get() { throw new DOMException('refused', 'SecurityError'); } }); });
  await p.goto(`${pw.GALLERY}/?lang=ko#/buttons`); await loaded(p);
  await p.locator('.site-head .docs__settings-btn').click();
  const dark = hook(p.locator('.sg-popover'), 'radiogroup', 'mode').getByRole('radio', { name: '다크', exact: true });
  await dark.waitFor(); await pw.quiet(p); await dark.click();
  await p.waitForURL((u) => u.searchParams.get('mode') === 'dark', { timeout: 5000 }).catch(() => {});
  await p.reload(); await loaded(p);
  check('settings: storage refused, a choice holds across a reload', (await p.evaluate(() => document.querySelector('#root > .sg-root')?.dataset.sgTheme)) === 'dark', at(p));
});

/* the introduction comes drawn: its text without the app's code, in the reader's language and theme from the first
   frame, and taken over without a change (R-561) */
test('introduction: drawn before the app\'s code, in the saved language and theme, and taken over as it is', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'light' });
  await p.addInitScript(() => {
    localStorage.setItem('sg-docs-lang', 'ko'); localStorage.setItem('sg-docs-mode', 'dark'); localStorage.setItem('sg-docs-hc', '1');
    window.__looks = [];
    const look = () => { const r = document.querySelector('#root > .sg-root'); if (r && getComputedStyle(r).visibility === 'visible') { const v = `${r.lang} ${r.dataset.sgTheme}`; if (window.__looks.at(-1) !== v) window.__looks.push(v); } requestAnimationFrame(look); };
    requestAnimationFrame(look);
  });
  let release; const held = new Promise((r) => { release = r; });
  await p.route(/assets\/[^/]*\.js/, async (r) => { await held; await r.continue(); });
  await p.goto(`${pw.ORIGIN}/`, { waitUntil: 'commit' });
  await p.locator('.home__foot').waitFor();
  const lede = await p.locator('.home__lede').innerText();
  await poll(p, () => window.__looks.length > 0);
  await p.evaluate(() => { window.__drawn = ['.home', '.home__lede', '.site-head__bar', '#root > .sg-root'].map((s) => [s, document.querySelector(s)]); });
  release();
  /* the app has painted the document's background: it has taken the page over */
  const taken = await poll(p, () => !!document.documentElement.style.backgroundColor, null, 10000); await pw.quiet(p);
  const looks = await p.evaluate(() => window.__looks);
  check('introduction: Korean and dark, high contrast, before any of the app\'s code, and the same after', /[가-힣]/.test(lede) && taken && looks.join() === 'ko-KR dark-hc', JSON.stringify({ taken, looks, lede: lede.slice(0, 30) }));
  /* taken over, not drawn again: the same nodes, and they answer */
  const gone = await p.evaluate(() => window.__drawn.filter(([s, el]) => !el?.isConnected || document.querySelector(s) !== el).map(([s]) => s));
  await p.locator('.home__try').getByRole('switch').click();
  const answers = await poll(p, () => document.querySelector('.home__try [role="switch"]').getAttribute('aria-checked') === 'false');
  check('introduction: the app keeps the nodes the page came with, and its controls work', taken && gone.length === 0 && answers, `drawn again: ${gone.join(', ') || 'none'}, switch ${answers}`);
});
/* what another tab saves between the drawing and the app's first render is taken up after it, not mixed in: React keeps
   an attribute it finds other than it expects, and draws the page again over a text that is */
for (const [what, to, end] of [['theme', { mode: 'light' }, 'en-US light en'], ['language', { lang: 'ko' }, 'ko-KR dark ko']]) test(`introduction: a ${what} saved while the app's code loads is taken up`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, colorScheme: 'light', locale: 'en-US' });
  const save = (all) => p.evaluate((all) => { for (const k in all) localStorage.setItem(`sg-docs-${k}`, all[k]); }, all);
  await p.goto(`${pw.ORIGIN}/404.html`); await save({ mode: 'dark', hc: '0', lang: 'en' });
  let release; const held = new Promise((r) => { release = r; });
  await p.route(/assets\/[^/]*\.js/, async (r) => { await held; await r.continue(); });
  await p.goto(`${pw.ORIGIN}/`, { waitUntil: 'commit' }); await p.locator('.home__foot').waitFor();
  const look = () => p.evaluate(() => { const r = document.querySelector('#root > .sg-root'); return `${r.lang} ${r.dataset.sgTheme} ${/[가-힣]/.test(document.querySelector('.home__lede').textContent) ? 'ko' : 'en'}`; });
  const before = await look();
  await p.evaluate(() => { window.__root = document.querySelector('#root > .sg-root'); });
  await save(to); release();
  await poll(p, () => !!document.documentElement.style.backgroundColor, null, 10000); await pw.quiet(p);
  const after = await look(), same = await p.evaluate(() => document.querySelector('#root > .sg-root') === window.__root);
  check(`introduction: drawn in the ${what} saved then, taken over, then in the one saved now`, before === 'en-US dark en' && after === end && same, `${before}, then ${after}, ${same ? 'the same' : 'another'} node`);
});
/* an address of the introduction's own is no old link: the page stays, with no help from the app's code */
/* what the site says it describes (#892, R-554): built past the last release's tag, `main` and a line that leads to
   that release's notes; built from a release's commit, or where git could not say (a clone without tags, as CI's), the
   version alone. What this checkout is, is asked of the build's own reader (its cases are in
   scripts/site-version.test.mjs): the page, built from it, says the same, in both languages, as it is drawn (the
   prerendered markup, with JavaScript off) and once the app has taken it over */
test('introduction: the version, and past a release that the site is main', async ({ newPage }) => {
  const { version: v, ahead } = siteVersion();
  const read = () => { const a = document.querySelector('.home__ahead'); return { meta: document.querySelector('.home__meta').textContent, line: a?.textContent ?? null, link: a?.querySelector('a')?.getAttribute('href') ?? null, code: a?.querySelector('code')?.textContent ?? null }; };
  const seen = {};
  for (const lang of ['ko', 'en']) {
    const p = await open(newPage, `${pw.ORIGIN}/${withQ(`lang=${lang}`)}`);
    seen[lang] = await p.evaluate(read);
  }
  /* as drawn: English, before any script */
  const still = await newPage({ javaScriptEnabled: false });
  await still.goto(`${pw.ORIGIN}/`); seen.drawn = await still.evaluate(read);
  const { ko, en, drawn } = seen;
  const ok = ahead
    ? en.meta === `React · TypeScript · main (after ${v}) · Apache-2.0` && ko.meta === `React · TypeScript · main (${v} 이후) · Apache-2.0`
      && [ko, en].every((s) => s.link === `https://github.com/webispy/satin-glass/releases/tag/v${v}` && s.code === 'main' && s.line.includes(v))
      && /릴리스 노트/.test(ko.line) && /release notes/.test(en.line)
    : en.meta === `React · TypeScript · ${v} · Apache-2.0` && ko.meta === en.meta && ko.line === null && en.line === null;
  check(`introduction: ${ahead ? `past ${v} it says main, after which version, and leads to that release's notes` : `the version alone (${v}), and no line about main`}`, ok, JSON.stringify({ ko, en }));
  check('introduction: the drawn page says the same as the app', JSON.stringify(drawn) === JSON.stringify(en), JSON.stringify(drawn));
});

test('introduction: its own anchors and unknown words keep the drawn page', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.route(/assets\/[^/]*\.js/, (r) => new Promise((done) => { setTimeout(() => { done(r.abort().catch(() => {})); }, 3000); }));
  for (const hash of ['#home-install', '#typo', '#/nope']) {
    await p.goto('about:blank'); await p.goto(`${pw.ORIGIN}/${withQ('lang=en')}${hash}`, { waitUntil: 'commit' });
    const there = await p.locator('.home__lede').waitFor({ timeout: 2000 }).then(() => true, () => false);
    check(`introduction ${hash}: the page is there before the app's code`, there, at(p));
  }
});
test('with JavaScript off: the introduction reads, in the system\'s theme, the others say what they need', async ({ newPage }) => {
  const p = await newPage({ javaScriptEnabled: false }), seen = [];
  for (const url of [`${pw.ORIGIN}/`, `${pw.GALLERY}/`, `${pw.REFERENCE}/`]) {
    await p.goto(url);
    seen.push({ lang: await p.locator('html').getAttribute('lang'), title: await p.title(), h1: await p.locator('h1').count(), notes: await p.locator('noscript p').count(), ko: await p.locator('noscript p[lang="ko"]').count() });
  }
  check('with JavaScript off: the introduction is there, and each document has its line in both languages, lang as its title', seen[0].h1 === 1 && seen.every((s) => s.lang === 'en' && !/[가-힣]/.test(s.title) && s.notes === 2 && s.ko === 1), JSON.stringify(seen));
  /* its theme is left to the system in the markup, and the stylesheet answers: dark on a dark system, with no script */
  const drawn = [];
  for (const colorScheme of ['light', 'dark']) {
    await p.emulateMedia({ colorScheme }); await p.goto(`${pw.ORIGIN}/`);
    drawn.push(await p.locator('#root > .sg-root').evaluate((e) => { const c = getComputedStyle(e); return `${e.dataset.sgTheme} ${c.colorScheme} ${c.getPropertyValue('--sg-bg').trim()}`; }));
  }
  check('with JavaScript off: the introduction follows the system, light or dark', /^system light /.test(drawn[0]) && /^system dark /.test(drawn[1]) && drawn[0].split(' ')[2] !== drawn[1].split(' ')[2], drawn.join(', '));
});

/* nothing scrolls sideways where two columns of small marks are narrowest, nor at an entry whose neighbours have long
   names (R-559) */
for (const [what, url, widths] of [['charts', (l) => `${pw.GALLERY}/${withQ(`lang=${l}`)}#/charts`, [390, 561, 600, 640, 700, 768, 901, 960, 1000]], ['tableToCSV', (l) => `${pw.REFERENCE}/${withQ(`lang=${l}`)}#/tableToCSV`, [320, 390, 420]]]) for (const lang of ['en', 'ko']) test(`nothing sideways: ${what}, ${lang}`, async ({ newPage }) => {
  /* opened at each width, not resized to it: WebKit can keep the last width's overflow until something is laid out again */
  const wide = [];
  for (const width of widths) { const p = await open(newPage, url(lang), { width, height: 900 }); const [s, c] = await p.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]); if (s > c) wide.push(`${s}/${c}`); await p.close(); }
  check(`nothing sideways: ${what} (${lang}) from ${widths[0]} to ${widths.at(-1)} px`, wide.length === 0, wide.join(' '));
});

/* a demo's right-to-left setting flips the frame's grid: the fixed sidebar goes with it, never over the page */
test('right to left: the fixed sidebar', async ({ newPage }) => {
  const p = await open(newPage, `${pw.GALLERY}/${withQ('lang=ko')}#/conversation`, { width: 1280, height: 800 });
  await p.evaluate(() => { document.documentElement.dir = 'rtl'; }); await pw.quiet(p);
  const r = await p.evaluate(() => { const n = document.querySelector('.docs__nav').getBoundingClientRect(), m = document.querySelector('.docs__main').getBoundingClientRect(); return { nav: [n.left, n.right], main: [m.left, m.right] }; });
  check('right to left: the fixed sidebar on the grid\'s start side, clear of the page', r.nav[1] === 1280 && r.main[1] <= r.nav[0], JSON.stringify(r));
});

/* ---- narrow screens: the document's pages in a drawer ---- */
/* where the drawer and the focus are */
const STATE = () => {
  const a = document.activeElement, nav = document.getElementById('docs-nav');
  return { open: document.querySelector('.docs')?.dataset.navOpen, at: a?.closest('#docs-nav') ? 'drawer' : a?.closest('.site-head') ? 'header' : a?.closest('main') ? 'page' : a?.tagName ?? 'none', close: !!a?.classList.contains('docs__nav-close'), menu: !!a?.classList.contains('site-head__menu'), end: a?.matches('.docs__nav .docs__github') ? 'first' : a && a === [...document.querySelectorAll('.docs__nav .sg-sidebar__item')].at(-1) ? 'last' : null, head: document.querySelector('.site-head').inert, main: document.querySelector('.docs__main').inert, inert: nav.inert, role: nav.getAttribute('role'), modal: nav.getAttribute('aria-modal'), current: document.querySelector('.docs__nav .sg-sidebar__item[aria-current="page"]')?.textContent ?? null, href: document.querySelector('.docs__nav .sg-sidebar__item[aria-current="page"]')?.getAttribute('href') ?? null, narrow: !!document.querySelector('.site-head__menu')?.getClientRects().length };
};
for (const [doc, base, hash, title] of [['gallery', pw.GALLERY, '#/buttons', '갤러리'], ['reference', pw.REFERENCE, '#/Button', '레퍼런스']]) {
  test(`drawer, ${doc}, at 390 px: the documents, modal, Escape, a resize, Back`, async ({ newPage }) => {
    const p = await open(newPage, `${base}/${withQ('lang=ko')}${hash}`, { width: 390, height: 844 });
    const menu = p.locator('.site-head__menu');
    /* where the drawer and the focus are, read once they are where they should be, polled every 100 ms up to 5 s: on a
       slow runner the drawer's entry and exit, and a resize, take longer than any fixed wait (#298). `done(state, arg)`
       runs in the page */
    const state = () => p.evaluate(STATE);
    const until = async (done, arg = null) => { await p.waitForFunction(`(${done})((${STATE})(), ${JSON.stringify(arg)})`, null, { timeout: 5000, polling: 100 }).catch(() => {}); return state(); };
    await menu.click();
    const opened = await until((x) => x.open === 'true' && x.close);
    const d = await p.evaluate(() => ({ docs: [...document.querySelectorAll('.docs__nav .docs__sites a')].map((a) => a.textContent), current: document.querySelector('.docs__nav .docs__sites a[aria-current="page"]')?.textContent, github: !!document.querySelector('.docs__nav .docs__github') }));
    check(`${doc} at 390 px: the header's menu opens a drawer that starts with the documents, this one marked, and GitHub; focus on its close button`, opened.open === 'true' && opened.close && d.docs.join() === '홈,갤러리,레퍼런스' && d.current === title && d.github, JSON.stringify({ ...d, focus: opened.close }));
    /* modal (#297): Tab from its last control (the last page in its list) goes to its first (GitHub), and Shift+Tab from
       the first to the last, never to the header, the page behind or the browser's toolbar */
    await p.locator('.docs__nav .sg-sidebar__item').last().focus(); await p.keyboard.press(TAB);
    const fwd = await until((x) => x.end === 'first');
    await p.locator('.docs__nav .docs__github').focus(); await p.keyboard.press(`Shift+${TAB}`);
    const back = await until((x) => x.end === 'last');
    check(`${doc} at 390 px: the open drawer is a modal dialog — Tab from its last control goes to its first, Shift+Tab back to the last; the header and the page are inert`, fwd.end === 'first' && back.end === 'last' && fwd.head && fwd.main && fwd.role === 'dialog' && fwd.modal === 'true', JSON.stringify({ fwd: fwd.end ?? fwd.at, back: back.end ?? back.at, head: fwd.head, main: fwd.main, role: fwd.role, modal: fwd.modal }));
    await p.locator('.docs__nav-close').focus();
    await p.keyboard.press('Escape');
    const c = await until((x) => x.open === 'false' && x.menu && x.inert);
    check(`${doc} at 390 px: Escape closes it, focus back on the menu button, its links out of reach`, c.open === 'false' && c.menu && c.inert, JSON.stringify(c));
    /* left open while the window widens past it, it does not come back when the window narrows again */
    await menu.click();
    const reopened = await until((x) => x.open === 'true' && x.close);
    await p.setViewportSize({ width: 1280, height: 844 });
    const wide = await until((x) => !x.narrow && x.open === 'false');
    await p.setViewportSize({ width: 390, height: 844 });
    const again = await until((x) => x.narrow && x.inert && !x.head);
    check(`${doc}: a drawer left open while the window widened stays closed when it narrows again`, reopened.open === 'true' && !wide.narrow && wide.open === 'false' && again.narrow && again.inert && again.open === 'false' && !again.head, JSON.stringify({ reopened: reopened.open, wide: wide.open, ...again }));
    /* Back while it is open (another page): it closes, and focus goes back to the menu button, not lost behind it */
    const there = doc === 'gallery' ? '#/inputs' : '#/Switch';
    const home = (await state()).current;
    await p.evaluate((h) => { location.hash = h; }, there);
    const moved = await until((x, there) => x.href === there, there);
    await menu.click();
    const openThere = await until((x) => x.open === 'true' && x.close);
    await p.goBack();
    const backed = await until((x, home) => x.open === 'false' && x.menu && x.current === home, home);
    check(`${doc}: Back with the drawer open closes it, focus on the menu button`, home != null && moved.href === there && openThere.open === 'true' && backed.open === 'false' && backed.menu && backed.current === home, JSON.stringify({ home, moved: moved.href, open: openThere.open, ...backed }));
  });
}

/* ---- the first Tab stop: past the header to the page, on each document, the address kept ---- */
for (const [base, hash] of [[pw.ORIGIN, ''], [pw.GALLERY, '#/buttons'], [pw.REFERENCE, '#/Button']]) {
  const path = new URL(`${base}/`).pathname;
  test(`the first Tab stop on ${path}`, async ({ newPage }) => {
    const p = await open(newPage, `${base}/${withQ('lang=ko')}${hash}`, { width: 390, height: 844 });
    const hidden = await p.evaluate(() => document.querySelector('.skip-link').getBoundingClientRect().bottom <= 0);
    await p.keyboard.press(TAB);
    const first = await p.evaluate(() => { const e = document.activeElement, r = e.getBoundingClientRect(); return { skip: e.classList.contains('skip-link'), text: e.textContent, inView: r.top >= 0 && r.bottom <= innerHeight }; });
    const before = at(p);
    await p.keyboard.press('Enter');
    await pw.until(p, () => !document.activeElement?.classList.contains('skip-link'));
    await p.keyboard.press(TAB);
    const next = await p.evaluate(() => !!document.activeElement?.closest('main') && !document.activeElement.closest('.site-head'));
    check(`${path}: the first Tab stop, out of sight until then, skips to the page: the next Tab is in it, the address unchanged`,
      hidden && first.skip && first.inView && first.text === '본문으로 건너뛰기' && next && at(p) === before, JSON.stringify({ hidden, first, next, before, after: at(p) }));
  });
}

/* ---- the window's title: the page, then the document, in the reader's language ---- */
test('the window\'s title; a contents link\'s address', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/Button`);
  const ref = await p.title();
  await p.goto(`${pw.GALLERY}/${withQ('lang=en')}#/inputs`); await loaded(p);
  const gal = await p.title();
  check('the window\'s title names the page, then the document', ref === 'Button · 레퍼런스 · Satin Glass' && gal === 'Inputs · Gallery · Satin Glass', JSON.stringify([ref, gal]));
  /* a contents link's address opens the gallery at that section, in a new tab too */
  await p.setViewportSize({ width: 1600, height: 900 }); await pw.quiet(p);
  const href = await p.evaluate(() => document.querySelectorAll('.docs__toc a')[2]?.getAttribute('href'));
  await p.goto(`${pw.GALLERY}/${withQ('lang=en')}${href}`); await loaded(p);
  /* the section brought up (polled every 100 ms, 5 s at most), as the gallery's section links above */
  await poll(p, (h) => { const t = Math.round(document.getElementById(`demo-${h.split('/')[2]}`)?.getBoundingClientRect().top ?? -1); return t > 0 && t < 200; }, href ?? '#//');
  const top = await p.evaluate((h) => Math.round(document.getElementById(`demo-${h.split('/')[2]}`)?.getBoundingClientRect().top ?? -1), href);
  check('gallery: a contents link is the section\'s own address, which opens there', /^#\/inputs\/[\w-]+$/.test(href ?? '') && top > 0 && top < 200, JSON.stringify({ href, top }));
});

/* ---- a function's entry on a phone: its signature, whose longest written line is wider than its block, wraps inside
   the block (more lines drawn than written), its parameters one under another; a type's one-line definition wraps
   likewise; nothing scrolls sideways ---- */
test('reference at 390 px: a long signature and a long definition wrap', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/describeWeekdays`, { width: 390, height: 844 });
  const read = (name) => entry(p, name).then((opened) => p.evaluate((opened) => {
    const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    const api = document.querySelector('.docs__page .api'), main = document.querySelector('.docs__content').getBoundingClientRect();
    return {
      opened,
      code: [...document.querySelectorAll('.docs__page .api__code')].map((c) => {
        const r = c.getBoundingClientRect(), cs = getComputedStyle(c);
        /* lines drawn: the text's height (padding aside) over the line height */
        const drawn = Math.round((c.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) / parseFloat(cs.lineHeight));
        return { written: c.textContent.split('\n').length, drawn, inside: r.left >= main.left - 0.5 && r.right <= main.right + 0.5, fits: c.scrollWidth <= c.clientWidth };
      }),
      list: shown(api?.querySelector('.api__list')), table: shown(api?.querySelector('.api__scroll')),
      wide: document.documentElement.scrollWidth > innerWidth,
    };
  }, opened));
  const sig = await read('describeWeekdays');
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko')}#/CloseReason`);
  const def = await read('CloseReason');
  const wraps = (x) => x.opened && x.code.length === 1 && x.code[0].inside && x.code[0].fits && x.code[0].drawn > x.code[0].written && !x.wide;
  check('reference at 390 px: a long signature and a long definition wrap inside their blocks (more lines drawn than written), the parameters a list, nothing sideways',
    wraps(sig) && sig.list && !sig.table && wraps(def), JSON.stringify({ sig, def }));
});

/* ---- a reference entry on a phone: its options one under another (no sideways table), its spec tables and the theming
   guide's settings still there; the entry's description said once ---- */
test('reference entry at 390 px and at 1280 px: the options', async ({ newPage }) => {
  const p = await open(newPage, `${pw.REFERENCE}/${withQ('lang=ko')}#/Slider/parts`, { width: 390, height: 844 });
  const e = await p.evaluate(() => {
    const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0;
    const api = document.querySelector('.docs__page .api');
    return { list: shown(api.querySelector('.api__list')), items: api.querySelectorAll('.api__list > li').length, table: shown(api.querySelector('.api__scroll')),
      specs: [...document.querySelectorAll('.docs__page .api__scroll')].filter((x) => !x.closest('.api')).map(shown), descs: api.querySelectorAll('.api__desc').length,
      wide: document.documentElement.scrollWidth > innerWidth };
  });
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko')}#/guide/theming`);
  await p.locator('.docs__page .api__scroll').first().waitFor(); await loaded(p);
  const guide = await p.evaluate(() => [...document.querySelectorAll('.docs__page .api__scroll')].map((x) => getComputedStyle(x).display !== 'none'));
  check('reference at 390 px: an entry\'s options are a list, its spec tables and the theming settings table shown, nothing sideways, the description once',
    e.list && e.items > 5 && !e.table && e.specs.length > 0 && e.specs.every(Boolean) && guide.length > 0 && guide.every(Boolean) && !e.wide && e.descs === 0, JSON.stringify({ e, guide }));
  await p.setViewportSize({ width: 1280, height: 900 }); await p.goto(`${pw.REFERENCE}/${withQ('lang=ko')}#/Slider`);
  await entry(p, 'Slider'); await loaded(p);
  const wide = await p.evaluate(() => { const api = document.querySelector('.docs__page .api'); return [getComputedStyle(api.querySelector('.api__scroll')).display !== 'none', getComputedStyle(api.querySelector('.api__list')).display !== 'none']; });
  check('reference at 1280 px: the options are the table', wide[0] && !wide[1], JSON.stringify(wide));
});

/* every guide opens at its address in both languages, under the name it has in the reference's list, and its tables scroll in
   their own regions, not the page. The page before may still be drawn when the address changes (the guides load on
   demand), so a guide is waited for by its own heading */
for (const lang of ['en', 'ko']) test(`the guides open, ${lang}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 390, height: 844 } }), bad = []; let scrolled = 0;
  await p.goto(`${pw.REFERENCE}/${withQ(`lang=${lang}`)}#/guide/${GUIDES[0]}`);
  for (const g of GUIDES) {
    await p.evaluate((id) => { location.hash = `#/guide/${id}`; }, g);
    const name = GUIDE_NAMES[g][lang], title = p.locator('main').getByRole('heading', { level: 1, name, exact: true });
    const open = await title.waitFor({ timeout: 10_000 }).then(() => true, () => false);
    if (!open) { bad.push(`${g}: no heading “${name}”`); continue; }
    await pw.quiet(p);
    const r = await p.evaluate(() => {
      const d = document.documentElement, regions = [...document.querySelectorAll('main .api__scroll')];
      return { wide: d.scrollWidth - d.clientWidth, sections: document.querySelectorAll('main .docs__page section').length, over: regions.filter((x) => x.scrollWidth > x.clientWidth).length, closed: regions.filter((x) => x.scrollWidth > x.clientWidth && (x.tabIndex !== 0 || !x.getAttribute('aria-label') || !/auto|scroll/.test(getComputedStyle(x).overflowX))).length };
    });
    scrolled += r.over;
    if (r.wide > 0 || !r.sections || r.closed) bad.push(`${g}: ${JSON.stringify(r)}`);
  }
  check('each guide opens under its own name, with its sections, and nothing sideways at 390 px', bad.length === 0, bad.join(', '));
  check('the tables wider than the screen scroll in regions the keyboard reaches', scrolled > 0, String(scrolled));
});

/* Getting started's table of stylesheets: what is drawn, against the package's own exports and what the suites load.
   A category's sheet lists its exports; data's five sheets list its components between them (#819) */
for (const lang of ['en', 'ko']) test(`the guide's table of stylesheets, ${lang}`, async ({ newPage }) => {
  const { SHEETS, SHEET_DEPS, sheetsOf } = await import('../categories.mjs'), { readFileSync } = await import('node:fs');
  const has = JSON.parse(readFileSync(new URL('../../../packages/react/test/exports.json', import.meta.url), 'utf8'));
  const p = await newPage({ viewport: { width: 1280, height: 900 } }); await p.goto(`${pw.REFERENCE}/?lang=${lang}#/guide/start`);
  await p.locator('.guide__categories').waitFor(); await pw.quiet(p);
  const rows = await p.locator('.guide__categories tbody tr').evaluateAll((l) => l.map((r) => ({ s: r.dataset.sheet, c: r.dataset.category, css: [...r.cells[1].querySelectorAll('code')].map((x) => x.textContent), names: [...r.cells[2].querySelectorAll('a')].map((a) => (a.getAttribute('href') === `#/${a.textContent}` ? a.textContent : `? ${a.textContent}`)) })));
  check('every stylesheet, in order', JSON.stringify(rows.map((r) => r.s)) === JSON.stringify(SHEETS), JSON.stringify(rows.map((r) => r.s)));
  const wrong = [...new Set(rows.map((r) => r.c))].flatMap((c) => {
    const split = sheetsOf(c).length > 1, want = has[`./${c}`].values.filter((n) => !/Icon$/.test(n) && (!split || /^[A-Z]/.test(n))), mine = rows.filter((r) => r.c === c), names = mine.flatMap((r) => r.names);
    return [...want.filter((n) => !names.includes(n)).map((n) => `${c}: no ${n}`), ...names.filter((n) => !want.includes(n)).map((n) => `${c}: ${n}?`),
      ...mine.flatMap((r) => { const css = r.s === 'foundation' ? ['overlays', 'Portal'] : SHEET_DEPS[r.s]; return JSON.stringify([...css].sort()) === JSON.stringify([...r.css].sort()) ? [] : [`${r.s}: css ${r.css}`]; })];
  });
  check('each with its exports and the stylesheets it needs', wrong.length === 0, wrong.join(', '));
});
