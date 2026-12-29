// Keyboard focus is always visible (design-language.md, 4. 접근성): Tab through the first stops of each component
// page and compare the area around the focused element with the same area once focus is gone — they must differ.
// In the four themes and with forced colours (Windows high contrast), where the browser drops box-shadows: the
// focus mark is an outline, never a shadow (a shadow list with a `none` depth token in it was void, and selected
// states painted over it). And nothing focused is under the docs' fixed header, where the browser's own scrolling put
// it (WCAG 2.4.11): Tab all the way through long pages, in the first theme's share only. Chromium only (forced colours
// are emulated there).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/focus.spec.mjs (SHARD=k/n for a share of the themes: run.mjs runs
//   it in five shares, one theme each); or by hand against a served docs build, one case:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/focus -g 'inputs · dark-hc' --trace on
//   (Q for settings: Q='?rt=1'; every test names its language, theme and reduced motion, as the suite did, and leaves
//   Q's theme and transparency out: it compares painted pixels)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each component page in each theme
// (the suite went from page to page by the hash, on one page per theme) is a test on a page of its own, its 18 stops
// in the suite's order; SHARD picks the themes as it did, and E2E_PAGES the pages (within(), which run.mjs reads from
// this file for its time estimate). Every test skips outside Chromium (the suite ran in Chromium only: forced colours
// are emulated there). The checks are the suite's own lines, with the same names. Waits replaced by what they waited
// for: 0.7 s after opening a page (until the sidebar marks it, its page has drawn and it is still, pw.quiet); 60 ms
// after each Tab and 40 ms before each of the two pictures (until still, 1 s at most: a page with a demo that never
// stops is read then, as the fixed waits read it). The suite had no wait that is its measurement. The page errors of
// every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, skip, engine, withQ, pw } from '../fixtures.mjs';
import { within } from '../pages.mjs';

/* the component pages; with E2E_PAGES, those of them it names (none of them named: all of them) */
const PAGES = within(['type', 'buttons', 'inputs', 'selection', 'navigation', 'lists', 'display', 'feedback', 'table', 'charts']);
const STOPS = 18;
const MODES = [['light', 'mode=light&rm=1', {}], ['dark', 'mode=dark&rm=1', {}], ['light-hc', 'mode=light&hc=1&rm=1', {}], ['dark-hc', 'mode=dark&hc=1&rm=1', {}], ['forced colours', 'mode=light&rm=1', { forcedColors: 'active' }]];
/* pictures are compared: Q's theme and transparency are left out, the test's own theme put in */
const PAINT = ['mode', 'hc', 'rt'];
/* until the page is still, 1 s at most */
const still = (p) => pw.quiet(p, { max: 1000 });

/* SHARD=2/5: only every 5th theme from the 2nd (the run gives each theme its own share) */
const [k, n] = (process.env.SHARD || '1/1').split('/').map(Number);
for (const [mode, qs, media] of MODES.filter((_, i) => i % n === k - 1)) for (const page of PAGES) test(`focus visible · ${page} · ${mode}`, async ({ newPage }) => {
  if (engine !== 'chromium') return skip(`focus visible · ${page} · ${mode}`, 'the suite ran in Chromium only: forced colours are emulated there');
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.emulateMedia({ reducedMotion: 'reduce', ...media });
  /* a page is up when the sidebar marks it and its page has drawn, then still (was: 700 ms) */
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&${qs}`, PAINT)}#/${page}`);
  /* a page that never mounted would give no stop and pass: it ends the test, failed, instead */
  if (!(await pw.until(p, (id) => !!document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && !!document.querySelector('main .docs__page > *'), page, { max: 10000 }))) throw new Error(`${page} never mounted`);
  await pw.quiet(p);
  await p.mouse.move(2, 2);
  /* start from the page's own content, not the docs chrome */
  await p.evaluate(() => { const a = document.querySelector('.docs__page'); a?.setAttribute('tabindex', '-1'); a?.focus(); });
  const missing = [];
  for (let i = 0; i < STOPS; i++) {
    await p.keyboard.press('Tab'); await still(p);
    const box = await p.evaluate(() => {
      const e = document.activeElement; if (!e || e === document.body || !e.closest('.docs__page')) return null;
      e.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return null;
      const pad = 8, x = Math.max(0, r.left - pad), y = Math.max(0, r.top - pad);
      return { x, y, width: Math.min(innerWidth - x, r.width + pad * 2), height: Math.min(innerHeight - y, r.height + pad * 2), name: `${e.tagName.toLowerCase()}${e.getAttribute('class') ? '.' + e.getAttribute('class').split(/\s+/)[0] : ''}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''}`.slice(0, 60) };
    });
    if (!box) continue;
    await still(p);
    const focused = (await p.screenshot({ clip: box })).toString('base64');
    /* the same element without focus: hide the focus mark by moving focus to a neutral spot (no scroll) */
    const mark = await p.evaluate(() => { const e = document.activeElement; e.setAttribute('data-focus-probe', ''); const s = document.createElement('span'); s.tabIndex = -1; s.id = 'focus-probe-sink'; s.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;'; document.body.appendChild(s); s.focus({ preventScroll: true }); return true; });
    await still(p);
    const plain = (await p.screenshot({ clip: box })).toString('base64');
    if (focused === plain) missing.push(box.name);
    /* back to the element, keyboard-style, so Tab continues from it */
    await p.evaluate(() => { document.getElementById('focus-probe-sink')?.remove(); const e = document.querySelector('[data-focus-probe]'); e?.removeAttribute('data-focus-probe'); e?.focus({ preventScroll: true }); });
    void mark;
  }
  check(`focus visible · ${page} · ${mode}`, missing.length === 0, missing.slice(0, 6).join(', '));
});

/* Tab through the page from its top to its end, the browser alone scrolling: no stop is hidden by the header, wholly or in
   part (one taller than the room under it aside). On a wide window and on a phone's */
const LONG = within(['dashboard', 'evaluation', 'workspace', 'type', 'lab']), WINDOWS = [[1280, 900], [390, 844]];
const opened = async (newPage, page, [width, height]) => {
  const p = await newPage({ viewport: { width, height } });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1')}#/${page}`);
  if (!(await pw.until(p, (id) => !!document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && !!document.querySelector('main .docs__page > *'), page, { max: 10000 }))) throw new Error(`${page} never mounted`);
  await pw.quiet(p); return p;
};
/* where the focus is: null out of the page */
const focusAt = (p) => p.evaluate(() => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }).then(() => {
  let e = document.activeElement;
  if (!e?.closest('main')) return null;
  while (e.shadowRoot?.activeElement) e = e.shadowRoot.activeElement;   /* the lab's shadow root */
  const r = e.getBoundingClientRect(), head = document.querySelector('.site-head__bar').getBoundingClientRect().bottom;
  return { hidden: r.top < head && r.height < innerHeight - head, y: scrollY, top: r.top, name: `${e.tagName.toLowerCase()}[${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}] ${Math.round(r.top)}..${Math.round(r.bottom)}` };
}));
const MOST = 200;   /* stops: twice what the longest of these pages has; one that reaches it has not been read to its end */
if (k === 1) for (const size of WINDOWS) for (const page of LONG) test(`focus not under the header · ${page} · ${size[0]} px`, async ({ newPage }) => {
  if (engine !== 'chromium') return skip(`focus not under the header · ${page} · ${size[0]} px`, 'this suite runs in Chromium only');
  const p = await opened(newPage, page, size);
  await p.evaluate(() => document.getElementById('content').focus({ preventScroll: true }));
  const under = [];
  let stops = 0, scrolled = 0, ended = false;
  for (; stops < MOST; stops++) {
    await p.keyboard.press('Tab');
    const at = await focusAt(p);
    if (!at) { ended = true; break; }
    scrolled = Math.max(scrolled, at.y);
    if (at.hidden) under.push(at.name);
  }
  check(`focus not under the header · ${page} · ${size[0]} px`, ended && stops > 0 && scrolled > 0 && under.length === 0, `${stops} stops${ended ? '' : ', the end not reached'}, scrolled to ${Math.round(scrolled)}${under.length ? `: ${under.slice(0, 6).join(', ')}` : ''}`);
});
/* the case itself, put there on purpose: a stop whose place is behind the header, which the browser takes for in view
   and leaves there unless told otherwise. Shift+Tab goes to it from the next one */
if (k === 1 && LONG.includes('type')) for (const size of WINDOWS) test(`focus not under the header · a stop behind it · ${size[0]} px`, async ({ newPage }) => {
  if (engine !== 'chromium') return skip(`focus not under the header · a stop behind it · ${size[0]} px`, 'this suite runs in Chromium only');
  const p = await opened(newPage, 'type', size);
  const put = await p.evaluate(() => {
    const at = document.createElement('div'); at.style.cssText = 'display: grid; gap: 200px; justify-items: start; padding: 1200px 0';
    at.innerHTML = '<button id="behind">A</button><button id="after">B</button>';
    document.querySelector('main .docs__content').append(at);
    const a = document.getElementById('behind');
    document.getElementById('after').focus({ preventScroll: true });
    scrollTo({ top: a.getBoundingClientRect().top + scrollY - 12, behavior: 'instant' });
    return { top: Math.round(a.getBoundingClientRect().top), head: Math.round(document.querySelector('.site-head__bar').getBoundingClientRect().bottom) };
  });
  await p.keyboard.press('Shift+Tab');
  const at = await focusAt(p);
  check(`focus not under the header · a stop behind it · ${size[0]} px: brought out from under it`, put.top === 12 && put.head > 40 && at?.name.startsWith('button[A]') && !at.hidden, `was at ${put.top}, the header ends at ${put.head}; ${at?.name}`);
});
