// The 0.3 components on their own pages, then put together in the dashboard example.
//   navigation: tabs (auto / manual activation, many tabs), pagination · feedback: banner, tooltip · selection: filter
//   select · display: accordion · table: sort, selection, keyboard grid, cells with several controls (on the lab
//   page), sticky, states, server mode, 5,000 rows, column titles ·
//   charts: stat, line, bar, donut · dashboard: how the parts work together, axe on every section.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/data.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/data -g 'tooltips' --trace on
//   (Q for settings, as run.mjs sets it for the variants: Q='?rm=1'; a test that takes none of some settings says so,
//   with `pins`, and is left out where the run sets no other: the banner's tinted action names its four themes itself)
// covers: data, navigation, feedback, overlays, layout   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Accordion, Checkbox, Chip, FilterBar, IconButton, SegmentedControl, Sheet, Switch, Tooltip   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each test is one demo's scenario on a
// page of its own; the steps that build on one another (a tooltip hovered, then left, then Escaped) stay one test, in
// the suite's order. The checks are the suite's own lines, with the same names. The waits are until the page is still
// (pw.quiet), or until a demo's pretend load (a timer, which quiet cannot see) has come and gone; the few fixed ones
// left are times the checks are about, each with its reason. The page errors of every test are checked together at
// the end of the run (line-reporter.mjs).
import { test, check, pins, withQ, Q, THEME, MOTION, engine, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';
import { readFileSync } from 'node:fs';
import { motions, springAt } from '../../../packages/core/dist/index.js';

test.use({ pageOptions: { viewport: { width: 1440, height: 1000 } } });

const U = (id) => `${pw.GALLERY}/${Q()}#/${id}`;
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 900) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a docs page, once its demos are there and still */
const go = async (p, id) => { await p.goto(U(id)); await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 }); await settle(p, 900); };
/* a demo's pretend load is a timer (a server's delay, a reload): until its mark (a selector) has gone, then still. A
   load that never ends, or one that never starts, throws: what is read after it would be the rows before */
const idle = async (p, mark) => { if (!await pw.until(p, (s) => !document.querySelector(s), mark, { max: 5000 })) throw new Error(`still loading after 5 s: ${mark}`); await settle(p); };
/* …and, after the action that starts one, until it has come first */
const loads = async (p, mark) => { if (!await pw.until(p, (s) => !!document.querySelector(s), mark, { max: 1000 })) throw new Error(`no load began within 1 s: ${mark}`); await idle(p, mark); };
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
const active = (p) => p.evaluate(() => { const a = document.activeElement; const c = a?.closest('[data-r]'); return { tag: a?.tagName, r: c ? +c.dataset.r : null, c: c ? +c.dataset.c : null, grid: a?.closest('[role=grid]')?.getAttribute('aria-label') ?? null, text: (a?.textContent ?? '').trim().slice(0, 30) }; });
const bodyRows = (grid) => grid.locator('tbody:last-of-type tr:not([aria-hidden])');
const firstCells = (grid) => bodyRows(grid).evaluateAll((trs) => trs.map((tr) => tr.querySelector('th')?.textContent?.trim()));
/* the pagers' names, as the demos give them (their labels), looked up exactly */
const PAGER = { name: (n) => L(`Page ${n}`, `${n} 페이지`), previous: L('Previous page', '이전 페이지'), next: L('Next page', '다음 페이지') };
/* the listbox a select trigger opens (portalled: found through its aria-controls), and one of its options by its hook */
const listOf = async (p, trigger) => p.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);
const option = async (p, trigger, id) => hook(await listOf(p, trigger), 'option', id);
/* a header's sort button, by the column's place in the grid (data-c: the cells' own coordinates) */
const sortButton = (grid, c) => grid.locator(`thead th[data-c="${c}"]`).getByRole('button');
/* where an element's left edge is once it has held still for three frames (or after 3 s): a fixed wait reads a move
   still running on a slow engine (WebKit on a CI runner draws far fewer frames, #113) */
const restingLeft = (loc) => loc.evaluate((e) => new Promise((done) => {
  let last = NaN, same = 0; const t0 = performance.now();
  const f = () => { const v = e.getBoundingClientRect().left; same = Math.abs(v - last) < 0.05 ? same + 1 : 0; last = v; if (same >= 3 || performance.now() - t0 > 3000) done(v); else requestAnimationFrame(f); };
  requestAnimationFrame(f);
}));
/* the morph's spring (the personality's smooth response, critically damped: charts.tsx useMorph), and the most of a
   whole travel it moves in three of loop()'s 50 ms steps */
const morph = () => ({ response: motions[/motion=(\w+)/.exec(Q())?.[1] ?? 'lively'].smooth.response, damping: 1 });
const mostIn = (ms) => { const spring = morph(); let m = 0; for (let t = 0; t < 1500; t++) m = Math.max(m, springAt(spring, (t + ms) / 1000) - springAt(spring, t / 1000)); return m; };

/* ================================================================ navigation: tabs, pagination */
test.describe('navigation', () => {
  test('tabs (automatic activation)', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'navigation');
    const d = demo(p, 'tabs');
    await d.scrollIntoViewIfNeeded();
    const tabs = d.getByRole('tab'), ind = d.locator('.sg-tabs__indicator');
    const x0 = await ind.evaluate((e) => e.getBoundingClientRect().left);
    await test.step('→', async () => {
      await tabs.nth(0).focus(); await p.keyboard.press('ArrowRight'); await settle(p, 700);
      const x1 = await restingLeft(ind), t1 = await tabs.nth(1).boundingBox();
      check('tabs: → selects the next tab and the underline travels under it', (await tabs.nth(1).getAttribute('aria-selected')) === 'true' && x1 > x0 && Math.abs(x1 - t1.x) < 1.5, `${x0.toFixed(0)} → ${x1.toFixed(0)} (tab at ${t1.x.toFixed(0)})`);
      check('tabs: the panel is labelled by its tab and focus stays on the tab', (await d.getByRole('tabpanel').getAttribute('aria-labelledby')) === (await tabs.nth(1).getAttribute('id')) && await tabs.nth(1).evaluate((e) => e === document.activeElement));
    });
    await test.step('End, Home', async () => {
      await p.keyboard.press('End'); await settle(p, 300);
      check('tabs: End skips the disabled last tab', (await tabs.nth(3).getAttribute('aria-selected')) === 'true');
      await p.keyboard.press('Home'); await settle(p, 300);
      check('tabs: Home goes back to the first', (await tabs.nth(0).getAttribute('aria-selected')) === 'true');
    });
  });

  test('tabs (manual activation), many tabs', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'navigation');
    const m = demo(p, 'tabs-many'), list = m.locator('.sg-tabs__list'), mt = m.getByRole('tab');
    const fade = await list.evaluate((e) => ({ end: e.hasAttribute('data-sg-more-end'), scrolls: e.scrollWidth > e.clientWidth }));
    check('tabs: too many for the width — the list scrolls sideways and fades where more tabs wait', fade.scrolls && fade.end, JSON.stringify(fade));
    /* from the tab selected at the start, four to the right */
    const from = await mt.evaluateAll((ts) => ts.findIndex((e) => e.getAttribute('aria-selected') === 'true'));
    await test.step('arrows', async () => {
      await mt.nth(from).focus();
      for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowRight');
      await settle(p, 500);
      const focusedTab = await p.evaluate(() => document.activeElement?.textContent?.trim());
      check('tabs (manual): arrows move focus only; the selection stays', from >= 0 && await mt.nth(from + 4).evaluate((e) => e === document.activeElement) && (await mt.nth(from).getAttribute('aria-selected')) === 'true', `${focusedTab} (tab ${from} → ${from + 4})`);
    });
    await test.step('Enter', async () => {
      await p.keyboard.press('Enter'); await settle(p, 700);
      const seen = await m.evaluate((e) => { const l = e.querySelector('.sg-tabs__list').getBoundingClientRect(), t = e.querySelector('[aria-selected=true]').getBoundingClientRect(); return { inView: t.left >= l.left - 1 && t.right <= l.right + 1, start: e.querySelector('.sg-tabs__list').hasAttribute('data-sg-more-start') }; });
      check('tabs (manual): Enter selects; the far tab is scrolled into view and the start now fades', (await mt.last().getAttribute('aria-selected')) === 'true' && seen.inView && seen.start, JSON.stringify(seen));
    });
  });

  test('pagination', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'navigation');
    const pg = demo(p, 'pagination').locator('nav').first();
    await pg.scrollIntoViewIfNeeded();
    const count0 = await pg.locator('li').count();
    await test.step('a page', async () => {
      await pg.getByRole('button', { name: PAGER.name(7), exact: true }).click(); await settle(p, 100);
      const count1 = await pg.locator('li').count();
      check('pagination: a page becomes current (aria-current) and the number of buttons stays put', (await pg.getByRole('button', { name: PAGER.name(7), exact: true }).getAttribute('aria-current')) === 'page' && count0 === count1, `${count0} → ${count1}`);
    });
    await test.step('the last page', async () => {
      await pg.getByRole('button', { name: PAGER.name(40), exact: true }).click(); await settle(p, 100);
      check('pagination: on the last page Next is disabled', await pg.getByRole('button', { name: PAGER.next, exact: true }).isDisabled());
    });
    const dots = await pg.evaluate((n) => { const mid = (e) => { const r = e.getBoundingClientRect(); return (r.top + r.bottom) / 2; }; return Math.abs(mid(n.querySelector('.sg-pagination__gap circle')) - mid(n.querySelector('.sg-pagination__page'))); });
    check('pagination: the gap\'s dots sit at the numbers\' middle', dots < 0.6, dots.toFixed(2));
    const narrow = demo(p, 'pagination').locator('nav').last();
    check('pagination: in a narrow box it reads "40 / 40" instead of buttons', (await narrow.locator('.sg-pagination__compact').isVisible()) && !(await narrow.locator('.sg-pagination__pages').isVisible()));
    /* the stylesheet hides the pages on its own as the box narrows (400 px with one neighbour a side, 480 with two): the
       focus on one goes to an arrow, not to the page's start */
    for (const [i, wide, less, page, to] of [[0, 440, 380, 40, 'first'], [1, 520, 460, 1, 'last']]) {   /* on the last page the next arrow is disabled, on the first the previous one */
      const nav = demo(p, 'pagination').locator('nav').nth(i);
      await nav.evaluate((e, w) => { e.style.flex = 'none'; e.style.width = `${w}px`; }, wide); await settle(p, 100);
      await nav.getByRole('button', { name: PAGER.name(page), exact: true }).click(); await settle(p, 100);
      const had = await nav.evaluate((e) => { const b = e.querySelector('[aria-current="page"]'); b.focus(); return document.activeElement === b; }); await nav.evaluate((e, w) => { e.style.width = `${w}px`; }, less); await settle(p, 200);
      const at = await nav.evaluate((e) => ({ hidden: getComputedStyle(e.querySelector('.sg-pagination__pages')).display === 'none', on: document.activeElement.className, first: document.activeElement === e.firstElementChild, last: document.activeElement === e.lastElementChild }));
      check(`pagination: narrowed from ${wide} to ${less} px, a focused page hands the focus to the arrow that is not disabled`, had && at.hidden && at[to], JSON.stringify({ had, ...at }));
    }
  });

  /* badges sit true: a tab's count is centred in its pill (the tab's 24 px line used to sink the digits); a tab-bar
     badge keeps the top of its ring (the scrolling track used to clip it) */
  test('badges', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'navigation');
    const tb = p.locator('.docs__page .sg-tabs__badge').first(); await tb.scrollIntoViewIfNeeded();
    const off = await tb.evaluate((e) => { const r = e.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const q = g.getBoundingClientRect(); return (q.top + q.bottom) / 2 - (r.top + r.bottom) / 2; });
    check('tabs: the count sits in the middle of its pill', Math.abs(off) <= 0.75, `text centre ${off.toFixed(2)} px from the pill's`);
    const bar = p.locator('.docs__page .sg-tabbar').first(); await bar.scrollIntoViewIfNeeded();
    const g = await bar.evaluate((t) => { const tr = t.querySelector('.sg-tabbar__track').getBoundingClientRect(), bd = t.querySelector('.sg-tabbar__icon > .sg-badge:not(.sg-badge--dot)').getBoundingClientRect(), ind = t.querySelector('.sg-tabbar__indicator').getBoundingClientRect(), it = t.querySelector('.sg-tabbar__item').getBoundingClientRect(); return { ring: bd.top - 2 - tr.top, ind: [ind.top - it.top, ind.bottom - it.bottom] }; });
    check('tab bar: a badge keeps its whole ring (inside the scrolling track) and the drop still fits the tab', g.ring >= 0 && Math.abs(g.ind[0]) < 0.5 && Math.abs(g.ind[1]) < 0.5, JSON.stringify(g));
  });

  /* (#733) a badge marks a control and is no part of it: a press on it is the control's */
  test('a badge over a button lets the press through', async ({ newPage }) => {
    const p = await newPage(); await go(p, 'lists');
    const b = p.locator('.docs__page button + .sg-badge, .docs__page .sg-badge-anchor:has(button) > .sg-badge').first(); await b.scrollIntoViewIfNeeded();
    const hit = await b.evaluate((e) => { const r = e.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2 - 2, r.top + r.height / 2 + 4)?.closest('button') === e.parentElement.querySelector('button'); });
    check('badge: what is under it, inside the button, takes the press', hit, String(hit));
  });

  /* (#733) the stylesheet alone, with no ThemeProvider around a control: its focus is still seen */
  test('a control outside any theme has its focus ring', async ({ newPage }) => {
    /* (the Buttons page has no [data-demo]: `go` would wait its whole 10 s for one; a page that failed to load has
       buttons too, in an alert) */
    const p = await newPage(); await p.goto(U('buttons'));
    const came = await pw.until(p, () => !!document.querySelector('.docs__page:not([role=alert]) .sg-button'), null, { max: 10000 }); await settle(p, 900);
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'bare'; d.style.cssText = 'position:fixed;top:0;left:0;z-index:99'; d.innerHTML = '<input><button class="sg-button">x</button>'; document.body.prepend(d); d.firstElementChild.focus(); });
    await p.keyboard.press(p.context().browser().browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab');
    const o = await p.evaluate(() => { const e = document.querySelector('#bare button'), c = getComputedStyle(e); return { on: document.activeElement === e, themed: !!e.closest('.sg-root'), style: c.outlineStyle, w: c.outlineWidth }; });
    check('a 2 px outline', came && o.on && !o.themed && o.style === 'solid' && o.w === '2px', JSON.stringify(o));
  });
});

/* ================================================================ feedback: banner, tooltip */
test.describe('feedback', () => {
  /* a one-line banner with a button: icon, title and button share one centre line (the title used to sit high);
     with a body, the button stays level with the title */
  test('banner alignment', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'feedback');
    const mids = (ban) => ban.evaluate((e) => { const c = (s) => { const r = e.querySelector(s).getBoundingClientRect(); return (r.top + r.bottom) / 2; }; const r = e.getBoundingClientRect(); return { banner: (r.top + r.bottom) / 2, icon: c('.sg-banner__icon'), title: c('.sg-banner__title'), button: c('.sg-banner__actions .sg-button') }; });
    const one = await mids(p.locator('.docs__page .sg-banner--warning')), two = await mids(p.locator('.docs__page .sg-banner--danger'));
    const even = (o, keys) => Math.max(...keys.map((k) => o[k])) - Math.min(...keys.map((k) => o[k])) <= 1;
    check('banner: one line — icon, title and button centre on one line, in the middle of the banner', even(one, ['banner', 'icon', 'title', 'button']), JSON.stringify(one));
    check('banner: with a body — the button stays level with the title', even(two, ['icon', 'title', 'button']), JSON.stringify(two));
  });

  /* a tinted action in a toned banner takes the banner's tone (#600): on the accent's translucent fill it turned
     grey-beige on warning and mauve on danger. Its fill is 14 % of the tone, its text the label colour in every
     theme, and under the pointer the fill is mixed with 5 % of the tone. The gallery gives a tinted action
     to the warning and the danger banner: the info and success banners, the neutral banner (which keeps the accent),
     a neutral button, a button with the danger tone, a banner inside a banner and a Banner above a composer are not
     shown with one, and are not read here; nor are forced colours or the system's contrast setting. Colours are read
     as computed, through a canvas, beside probes that compute the expected values in the banner (the same expression
     takes the same path, so the two agree to the channel); the text against its fill is worked out over the banner's
     own background and the demo's ground, both plain colours here */
  test('banner: a tinted action takes the banner\'s tone, in the four themes', pins(...THEME, ...MOTION), async ({ newPage }) => {
    const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
    const near = (a, b) => !!a && !!b && a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= 2) && Math.abs(a[3] - b[3]) <= 0.01;
    const on = (top, under) => top.slice(0, 3).map((v, i) => v * top[3] + under[i] * (1 - top[3])).concat(1);
    /* the action's colours now, and what the banner's tone, the accent and the theme give (probes inside the banner) */
    const read = (action) => action.evaluate((e) => {
      const g = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      /* a colour the canvas cannot read leaves the mark set before it: null, not black */
      const rgba = (col) => { g.clearRect(0, 0, 1, 1); g.fillStyle = '#010203'; g.fillStyle = col; if (g.fillStyle === '#010203') return null; g.fillRect(0, 0, 1, 1); const d = g.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
      const b = e.closest('.sg-banner'), cs = getComputedStyle(e);
      const probe = (prop, value) => { const x = document.createElement('i'); x.style.position = 'absolute'; x.style.setProperty(prop, value); b.appendChild(x); const c = rgba(getComputedStyle(x).getPropertyValue(prop)); x.remove(); return c; };
      /* the opaque ground under the banner, and the nearest theme's name (by its data attribute's property) */
      let ground = null, theme = null;
      for (let up = b.parentElement; up; up = up.parentElement) {
        if (!ground) { const c = rgba(getComputedStyle(up).backgroundColor); if (c && c[3] === 1) ground = c; }
        theme ??= up.dataset.sgTheme ?? null;
      }
      const TINT = 'var(--_hc, color-mix(in srgb, var(--sg-accent-soft), var(--sg-accent-text) var(--_sg-tint)))var(--_std, var(--sg-accent-soft))';   /* a tinted button's own (foundation.css) */
      return { theme, under: e.matches(':hover'), text: rgba(cs.color), fill: rgba(cs.backgroundColor), ground,
        tone: probe('color', 'var(--_fg)'), label: probe('color', 'var(--sg-label)'), tint: rgba(getComputedStyle(b).backgroundColor),
        rest: probe('background-color', 'color-mix(in oklab, var(--_fg) 14%, transparent)'),
        hover: probe('background-color', 'color-mix(in oklab, color-mix(in oklab, var(--_fg) 14%, transparent), var(--_fg) 5%)'),
        accent: probe('background-color', TINT), accentText: probe('color', 'var(--sg-accent-on-soft)'),
        accentHover: probe('background-color', `color-mix(in oklab, ${TINT}, var(--sg-accent) 8%)`) };
    });
    /* until the fill has held one value for three frames (it eases) and its transition is no longer running, 2 s
       at most: with `from`, a value other than that one, so frames before the easing starts do not count. Three equal
       frames alone come 25 ms apart on a 120 Hz display, on the tail of the ease, one step of alpha before its end,
       and a translucent colour read back through a canvas is then several steps off in a channel. A fill that never
       moves is read as it is, and the comparison after it fails */
    const eased = (action, from = null) => action.evaluate((e, from) => new Promise((done) => {
      let last = '', same = 0; const t0 = performance.now();
      const f = () => { const v = getComputedStyle(e).backgroundColor; same = v === last && v !== from ? same + 1 : 0; last = v; if ((same >= 3 && !e.getAnimations().some((a) => a.transitionProperty === 'background-color')) || performance.now() - t0 > 2000) done(); else requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }), from);
    const faults = [], hovered = [], out = {};
    for (const [theme, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light-hc', 'mode=light&hc=1'], ['dark-hc', 'mode=dark&hc=1']]) {
      const hc = theme.endsWith('-hc');
      const p = await newPage();
      await p.goto(`${pw.GALLERY}/${withQ(q, THEME)}#/feedback`);
      await pw.until(p, () => !!document.querySelector('.docs__page [data-demo="banners"]'), null, { max: 10000 }); await settle(p, 900);
      const d = demo(p, 'banners');
      await d.scrollIntoViewIfNeeded();
      out[theme] = {};
      for (const tone of ['warning', 'danger']) {
        /* the one button among the banner's own actions */
        const action = d.locator(`.sg-banner--${tone} > .sg-banner__main > .sg-banner__actions`).getByRole('button'), at = `${theme} ${tone}`;
        const found = await action.count();
        if (found !== 1) { faults.push(`${at}: ${found} buttons among its actions`); continue; }
        if (!await action.evaluate((e) => e.matches('.sg-button--tinted:not([data-tone="danger"])'))) { faults.push(`${at}: its action is not a tinted button`); continue; }
        await p.mouse.move(0, 0); await eased(action);
        const k = await read(action);
        if ([k.text, k.fill, k.ground, k.tone, k.label, k.tint, k.rest, k.hover, k.accent, k.accentText, k.accentHover].some((c) => !c)) { faults.push(`${at}: a colour was not read (${JSON.stringify(k)})`); continue; }
        if (k.theme !== theme) faults.push(`${at}: theme ${k.theme}`);
        /* the probes read the banner's tone: a missing --_fg would leave them the banner's label colour and no fill */
        if (near(k.tone, k.label) || Math.abs(k.rest[3] - 0.14) > 0.01 || Math.abs(k.hover[3] - 0.183) > 0.01 || k.tint[3] === 0) faults.push(`${at}: the probes did not read the tone (${JSON.stringify(k)})`);
        if (k.under) faults.push(`${at}: under the pointer at rest`);
        if (!near(k.text, k.label)) faults.push(`${at}: text ${k.text}, the label colour ${k.label}, the tone ${k.tone}`);
        if (!near(k.fill, k.rest) || near(k.fill, k.accent)) faults.push(`${at}: fill ${k.fill}, 14 % of the tone ${k.rest}, the accent's ${k.accent}`);
        const banner = on(k.tint, k.ground), now = ratio(k.text, on(k.fill, banner)), was = ratio(k.accentText, on(k.accent, banner));
        /* under the pointer */
        const resting = await action.evaluate((e) => getComputedStyle(e).backgroundColor);
        await action.hover(); await eased(action, resting);
        const h = await read(action);
        await p.mouse.move(0, 0);
        const over = h.text && h.fill ? ratio(h.text, on(h.fill, banner)) : 0, wasOver = ratio(k.accentText, on(k.accentHover, banner));
        if (!h.under || !near(h.fill, k.hover) || near(h.fill, k.rest) || !near(h.text, k.text)) hovered.push(`${at}: ${h.under ? '' : 'not under the pointer; '}fill ${h.fill}, expected ${k.hover} (at rest ${k.rest}); text ${h.text}`);
        out[theme][tone] = { hc, now, was, over, wasOver };
      }
      await p.close();
    }
    const each = Object.values(out).flatMap((t) => Object.values(t));
    check('banner: a tinted action\'s fill is 14 % of the banner\'s tone and its text the label colour, not the accent\'s', faults.length === 0 && each.length === 8, faults.join('; ') || `${each.length} of 8 read`);
    check('banner: under the pointer a tinted action\'s fill is mixed with 5 % of the tone, its text unchanged', hovered.length === 0 && each.length === 8, hovered.join('; '));
    /* under the pointer in dark high contrast the two are 0.07 apart (8.20 on 8.13, warning): a translucent colour read
       back in 8 bits can move a ratio by that much, so 0.1 is allowed there. The unit test compares them from the tokens */
    check('banner: a tinted action\'s text on its fill — 7:1 at rest and no less than the accent gave, at rest and (to within 0.1) under the pointer; under the pointer 7:1 in high contrast, 4.5:1 elsewhere',
      each.length === 8 && each.every((r) => r.now >= 7 && r.over >= (r.hc ? 7 : 4.5) && r.now >= r.was && r.over >= r.wasOver - 0.1),
      JSON.stringify(Object.fromEntries(Object.entries(out).map(([t, v]) => [t, Object.fromEntries(Object.entries(v).map(([tone, r]) => [tone, [r.was, r.now, r.wasOver, r.over].map((x) => +x.toFixed(2))]))]))) + ' (at rest: the accent\'s, now; under the pointer: the accent\'s, now)');
  });

  test('banner dismissed', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'feedback');
    const d = demo(p, 'banners'), next = d.locator('.sg-banner--success');
    await d.scrollIntoViewIfNeeded();
    /* in the demo's own coordinates (the click may scroll the page); nothing takes the banner's place (the "show again"
       button waits below the banners), so the content closes the whole of it, its gap to the next included */
    const rel = () => next.evaluate((e) => e.getBoundingClientRect().top - e.closest('[data-demo]').getBoundingClientRect().top);
    const y0 = await rel();
    const bh = await d.locator('.sg-banner--info').evaluate((e) => e.getBoundingClientRect().height + parseFloat(getComputedStyle(e.parentElement).rowGap || '0'));
    /* the content below, every frame, from the click until two frames after the banner unmounts: it moves on smoothly,
       with no stop part way, and nothing moves when the banner goes */
    await next.evaluate((e) => { const top = e.closest('[data-demo]'), bn = top.querySelector('.sg-banner--info'); window.__bf = []; let after = 0;
      const loop = () => { window.__bf.push([performance.now(), e.getBoundingClientRect().top - top.getBoundingClientRect().top, bn.isConnected, bn.isConnected ? bn.getBoundingClientRect().height : 0]); window.__bfDone = after >= 3; if (!bn.isConnected) after++; if (after < 3 && window.__bf.length < 600) requestAnimationFrame(loop); };
      requestAnimationFrame(loop); });
    /* the banner unmounts only after its 110 ms fade and the spring that closes the gap, which a busy runner can stretch
       past a fixed wait: wait for it to go, then measure */
    /* from the keyboard (a click does not focus a button in WebKit): the focus is on the close button as it goes */
    /* the info banner is the dismissible one, its close button its only button */
    await d.locator('.sg-banner--info').getByRole('button').focus(); await p.keyboard.press('Enter');
    const gone = await d.locator('.sg-banner--info').waitFor({ state: 'detached', timeout: 3000 })
      .then(() => true, (e) => { if (e.name === 'TimeoutError') return false; throw e; });
    const y1 = await rel();
    /* the focus was on its close button: it goes on to the next control, not to the page (screen readers lose their place) */
    const after = await p.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? `${a.tagName}:${a.textContent.trim().slice(0, 12)}:${!!a.closest('[data-demo="banners"]')}` : 'BODY'; });
    check('banner: dismissed from the keyboard, the focus goes on to the next control in the page', gone && after.endsWith(':true'), after);
    check('banner: dismissing folds it away and the content below closes the whole gap', gone && Math.abs(y0 - y1 - bh) < 1, `${y0.toFixed(0)} → ${y1.toFixed(0)} (banner and gap ${bh.toFixed(0)})${gone ? '' : ', the banner still there after 3 s'}`);
    await p.waitForFunction(() => window.__bfDone || window.__bf.length >= 600, null, { timeout: 5000 }).catch(() => {});
    const bf = await p.evaluate(() => window.__bf);
    /* when it unmounts: the last frame with the banner and the first without it */
    const gone1 = bf.findIndex((f) => !f[2]), jumpAtUnmount = gone1 > 0 ? Math.abs(bf[gone1][1] - bf[gone1 - 1][1]) : NaN;
    /* judged only when the last frame with the banner drew it folded (a frame missed under load would add the spring's
       last travel to the step); with reduced motion it fades in place and the content closes up at once, by design */
    const foldedAtEnd = gone1 > 0 && bf[gone1 - 1][3] < 0.5;
    if (!/rm=1/.test(Q())) check('banner: nothing moves when it unmounts (the gap closed beforehand)', !foldedAtEnd || jumpAtUnmount < 1, `${jumpAtUnmount.toFixed(2)} px${foldedAtEnd ? '' : ' (the last frame before it went was not folded: not judged)'}`);
    /* with motion: on a spring, at most 20 px for each 16.7 ms of a frame's time (a frame missed under load is not a jump),
       and no stop over 100 ms once it has started; with reduced motion it fades and then closes at once */
    const moving = bf.findIndex((f) => Math.abs(f[1] - bf[0][1]) > 0.5);
    let step = 0, still = 0, since = null;
    for (let i = Math.max(1, moving); i > 0 && i < gone1; i++) {
      step = Math.max(step, Math.abs(bf[i][1] - bf[i - 1][1]) / Math.max(1, (bf[i][0] - bf[i - 1][0]) / 16.7));
      if (Math.abs(bf[i][1] - bf[i - 1][1]) < 0.05 && Math.abs(bf[i][1] - y1) > 0.5) { since ??= bf[i - 1][0]; still = Math.max(still, bf[i][0] - since); } else since = null;
    }
    if (!/rm=1/.test(Q())) check('banner: the content below closes the gap smoothly — no step over 20 px a frame, no stop over 100 ms part way', moving > 0 && step <= 20 && still <= 100, JSON.stringify({ step: +step.toFixed(1), still: Math.round(still), frames: gone1 - moving }));
    check('banner: a live danger banner is an alert; quiet ones have no role', (await d.locator('.sg-banner--danger').getAttribute('role')) === 'alert' && (await d.locator('.sg-banner--success').getAttribute('role')) === null);
  });

  test('tooltips', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'feedback');
    const t = demo(p, 'tooltips'), bold = hook(t, 'button', 'bold'), italic = hook(t, 'button', 'italic');
    /* whether this button's tooltip is up: its aria-describedby names a tooltip in the page */
    const described = (b) => b.evaluate((e) => (e.getAttribute('aria-describedby') ?? '').split(/\s+/).some((id) => id && document.getElementById(id)?.getAttribute('role') === 'tooltip'));
    /* until it is (the tooltip's delay is a timer, which quiet cannot see), then still */
    const shown = async (b) => { await pw.until(p, (e) => (e.getAttribute('aria-describedby') ?? '').split(/\s+/).some((id) => id && document.getElementById(id)?.getAttribute('role') === 'tooltip'), await b.elementHandle()); await settle(p); };
    const tip = p.getByRole('tooltip');
    await test.step('after a delay', async () => {
      await bold.scrollIntoViewIfNeeded();
      await bold.hover(); await p.waitForTimeout(250);   // fixed: within the tooltip's delay, none shows yet (what is checked)
      const early = await p.getByRole('tooltip').count();
      await p.waitForTimeout(500);   // fixed: past the delay, it has shown (what is checked)
      check('tooltip: appears after a short delay on hover and describes the button', early === 0 && (await tip.count()) === 1 && (await bold.getAttribute('aria-describedby'))?.includes(await tip.getAttribute('id')));
    });
    await test.step('hoverable', async () => {
      /* from the button across the gap onto the tooltip. The tooltip waits 120 ms for the pointer (its grace): when the
         pointer took longer than that to get from the button to the tooltip (a CI runner holding its frames, #113), the
         move says nothing about the grace, and it is made again */
      let hover = null;
      for (let tries = 0; tries < 3; tries++) {
        if (tries) { await bold.hover(); await shown(bold); }
        if (!(await tip.count())) break;
        const id = await tip.getAttribute('id');
        /* the leave on this button, and the arrival where its tooltip is (a page-wide pointermove: it is timed even if
           the tooltip has closed by then) */
        await bold.evaluate((b) => {
          const r = document.querySelector('[role="tooltip"]').getBoundingClientRect();
          const at = window.__tipMove = { leave: 0, enter: 0 };
          b.addEventListener('pointerleave', () => { at.leave ||= performance.now(); }, { once: true });
          const move = (e) => { if (at.leave && !at.enter && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { at.enter = performance.now(); document.removeEventListener('pointermove', move, true); } };
          document.addEventListener('pointermove', move, true);
        });
        const tb = await tip.boundingBox(), hb = await bold.boundingBox();
        await p.mouse.move(hb.x + hb.width / 2, hb.y - 2); await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2, { steps: 4 });
        await p.waitForTimeout(300);   // fixed: longer than the 120 ms grace, so a tooltip that did not hold would have closed (what is checked)
        const m = await p.evaluate(() => window.__tipMove);
        /* the same tooltip, still describing this button, after a real crossing (left the button, then reached it) */
        const same = (await tip.count()) === 1 && (await tip.getAttribute('id')) === id && (await bold.getAttribute('aria-describedby'))?.includes(id);
        hover = { open: same, crossed: !!(m.leave && m.enter), crossing: m.leave && m.enter ? Math.round(m.enter - m.leave) : null, tries: tries + 1 };
        if ((hover.open && hover.crossed) || !hover.crossed || hover.crossing <= 120) break;
      }
      check('tooltip: stays open while the pointer moves onto it (hoverable)', !!(hover?.open && hover.crossed), JSON.stringify(hover));
    });
    await test.step('Escape', async () => {
      /* until the tooltip open before Escape has left the page, hidden or not (3 s at most) */
      const id = await tip.evaluateAll((ts) => ts[0]?.id || null);   /* read as it is, without waiting for one */
      await p.keyboard.press('Escape');
      const left = !!id && await pw.until(p, (id) => !document.getElementById(id), id, { max: 3000 }); await settle(p, 200);
      check('tooltip: Escape closes it', left && (await tip.count()) === 0, id ? (left ? '' : `${id} still in the page after 3 s`) : 'no tooltip open before Escape');
    });
    await test.step('warm', async () => {
      await bold.hover(); await shown(bold);
      await italic.hover();
      /* well before the 500 ms delay (the previous tooltip may still be fading out meanwhile, so look for this one: as
         described() reads it) */
      const warm = await p.waitForFunction((e) => (e.getAttribute('aria-describedby') ?? '').split(/\s+/).some((id) => id && document.getElementById(id)?.getAttribute('role') === 'tooltip'), await italic.elementHandle(), { timeout: 300 }).then(() => true, () => false);
      check('tooltip: moving to a neighbour shows its tooltip at once (warm)', warm);
    });
    await test.step('keyboard focus', async () => {
      /* the pointer away: until its tooltip has gone (it closes after its grace, a timer), then still */
      await p.mouse.move(5, 500); await pw.until(p, () => !document.querySelector('[role="tooltip"]')); await settle(p, 400);
      await t.locator('.term').focus(); await p.keyboard.press(TAB); await p.keyboard.press('Shift+' + TAB);
      await p.waitForTimeout(150);   // fixed: well within the 500 ms delay, so a tooltip up by then came at once (what is checked)
      check('tooltip: keyboard focus shows it at once', await described(t.locator('.term')) && (await p.getByRole('tooltip').count()) === 1);
      await p.keyboard.press('Escape');
    });
    await test.step('Tab to the next', async () => {
      /* Tab from one button to the next: the next tooltip takes over, and the one before goes at once (§5), as it does
         for the pointer. It used to fade out for 110 ms over the new one */
      await bold.focus(); await p.keyboard.press(TAB); await p.keyboard.press('Shift+' + TAB); await settle(p, 300);
      const before = await described(bold);
      /* the tooltips shown in each frame, until 400 ms and six frames after the focus has moved: a busy machine draws
         few in a fixed time */
      await p.evaluate(() => {
        const tips = []; let at = null, after = 0; window.__tips = null;
        document.addEventListener('focusin', () => { at = performance.now(); }, { once: true });
        const f = () => {
          tips.push([...document.querySelectorAll('.sg-tooltip')].filter((x) => +getComputedStyle(x).opacity > 0.02).length);
          if (at !== null) after++;
          if (at !== null && after >= 6 && performance.now() - at >= 400) window.__tips = tips; else requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      });
      await p.keyboard.press(TAB);
      await pw.until(p, () => window.__tips !== null, null, { max: 5000 });
      const tips = await p.evaluate(() => window.__tips) ?? [];
      check('tooltip: Tab to the next button — the tooltip before goes at once, the two never show together', before && tips.length > 5 && Math.max(...tips) === 1 && (await p.getByRole('tooltip').count()) === 1 && await described(italic), JSON.stringify(tips));
      await p.keyboard.press('Escape');
    });
  });
});

/* ================================================================ selection: filter select */
test('selection › filter select', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  await test.step('a value', async () => {
    const f = hook(demo(p, 'filter-select'), 'combobox', 'category');
    await f.scrollIntoViewIfNeeded(); await f.click(); await settle(p, 400);
    /* Kitchen: the pill then reads its own label, then that option's */
    const label = await f.locator('.sg-select__prefix').textContent(), kitchen = await option(p, f, 'kitchen'), value = await kitchen.textContent();
    await kitchen.click(); await settle(p, 350);
    check('filter select: reads "label value" and changes', (await f.textContent()).replace(/\s+/g, '') === `${label}${value}`.replace(/\s+/g, ''), `${await f.textContent()} (${label} + ${value})`);
  });
  /* a value longer than the room left: it ends in an ellipsis inside the pill, the label and the chevron stay whole, and
     the open list, which has room for it, shows it in full (#119). The widths before are those the step above left */
  await test.step('a long value', async () => {
    const d = demo(p, 'filter-select'), f = hook(d, 'combobox', 'sort');
    await f.click(); await settle(p, 400);
    /* the longest value */
    const highToLow = () => option(p, f, 'high-to-low');
    await (await highToLow()).click(); await settle(p, 350);
    const parts = (e) => {
      const R = (x) => x.getBoundingClientRect(), s = e.querySelector('.sg-select__value > span'), pre = e.querySelector('.sg-select__prefix');
      return { pill: R(e), value: R(e.querySelector('.sg-select__value')), chev: R(e.querySelector('.sg-select__chevrons')), pre: R(pre),
        clipped: s.scrollWidth > s.clientWidth, ellipsis: getComputedStyle(s).textOverflow === 'ellipsis', shown: R(s).width, preWhole: pre.scrollWidth <= pre.clientWidth };
    };
    /* the label after the 14 px start padding, the value (wide enough to show text and the ellipsis) before the chevron,
       the 16 px chevron before the 10 px end padding */
    const fits = (m) => m.pill.width > 0 && m.shown >= 24 && m.pre.left >= m.pill.left + 13.5 && m.preWhole && m.value.right <= m.chev.left + 0.5
      && m.chev.right <= m.pill.right - 9.5 && Math.abs(m.chev.width - 16) < 0.5;
    const widths = () => d.locator('.sg-select--filter').evaluateAll((es) => es.map((e) => +e.getBoundingClientRect().width.toFixed(2)));
    await p.evaluate(() => document.fonts.ready);   /* the widths compared below are the settled font's */
    const before = await widths(), own = await f.evaluate(parts);
    /* the box around the pills, 30 px narrower than this pill, so the shorter pills still fit (the demo's padding is 28 px a side) */
    await d.evaluate((e, w) => { e.style.width = `${w + 56}px`; }, own.pill.width - 30);
    await settle(p, 100);
    const box = await d.evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left + 28, right: r.right - 28 }; });
    const m = await f.evaluate(parts);
    check('filter select: a long value ends in an ellipsis inside the pill', m.clipped && m.ellipsis && fits(m) && m.pill.right <= box.right + 0.5,
      `pill ${m.pill.left.toFixed(1)}–${m.pill.right.toFixed(1)} in ${box.left.toFixed(1)}–${box.right.toFixed(1)}, value ends ${m.value.right.toFixed(1)}, chevron ${m.chev.left.toFixed(1)}–${m.chev.right.toFixed(1)}, clipped ${m.clipped}`);
    const after = await widths(), room = box.right - box.left;
    check('filter select: a pill whose value fits keeps its width', before.some((w) => w <= room) && after.every((w, i) => (before[i] <= room ? w === before[i] : w <= room + 0.5)),
      `${before} → ${after} in ${room.toFixed(1)}`);
    await f.click(); await settle(p, 400);
    const whole = await (await highToLow()).locator('.sg-option__label').evaluate((e) => e.scrollWidth <= e.clientWidth);
    check('filter select: the open list shows the long value in full', whole);
    await p.keyboard.press('Escape'); await settle(p, 300);
    await d.evaluate((e) => { e.style.width = ''; });
    /* the issue's case: a copy of the pill holding a value far wider than a 200 px box, in a flex row and in a block */
    for (const display of ['flex', 'block']) {
      await f.evaluate((e, display) => {
        const host = document.createElement('div'); host.dataset.e2eBox = ''; host.style.cssText = `display:${display};width:200px`;
        const c = e.cloneNode(true); c.removeAttribute('id');
        c.querySelector('.sg-select__value > span').textContent = 'Turn 3 · compare the second quarter with the one before and explain';
        host.append(c); e.closest('[data-demo]').after(host);
      }, display);
      const host = p.locator('[data-e2e-box]');
      const h = await host.evaluate((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right }; });
      const b = await host.locator('.sg-select--filter').evaluate(parts);
      await host.evaluate((e) => e.remove());
      check(`filter select: in a 200 px ${display} box, the pill stays inside and the value ends in an ellipsis`,
        b.pill.left >= h.left - 0.5 && b.pill.right <= h.right + 0.5 && b.clipped && b.ellipsis && fits(b),
        `pill ${b.pill.left.toFixed(1)}–${b.pill.right.toFixed(1)} in ${h.left.toFixed(1)}–${h.right.toFixed(1)}, value ends ${b.value.right.toFixed(1)}, chevron ${b.chev.left.toFixed(1)}–${b.chev.right.toFixed(1)}`);
    }
  });
});

/* ================================================================ display: accordion */
test.describe('display', () => {
  test('accordion', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'display');
    /* the returns section (its content holds a link), followed by the gift wrapping one */
    const d = demo(p, 'accordion'), returns = d.locator('[data-value="return"]'), acc = returns.getByRole('button');
    /* Tab from a section's title: past a closed section's link to the next title, into an open one's link (#161).
       Where the focus lands: the section it is in and what it is */
    const tabFrom = async () => { await acc.focus(); await p.keyboard.press(TAB); return p.evaluate(() => { const a = document.activeElement; return `${a?.closest('[data-value]')?.getAttribute('data-value')}:${a?.tagName}:${a?.textContent?.trim()}`; }); };
    await acc.scrollIntoViewIfNeeded();
    const region = returns.getByRole('region');
    await test.step('closed', async () => {
      const pastClosed = await tabFrom();
      check('accordion: Tab skips the link in a closed section', pastClosed.startsWith('gift:BUTTON:'), pastClosed);
    });
    await test.step('opened', async () => {
      await acc.click(); await settle(p, 600);
      check('accordion: opens its region', (await acc.getAttribute('aria-expanded')) === 'true' && (await region.boundingBox()).height > 10
        && (await region.getAttribute('aria-labelledby')) === (await acc.getAttribute('id')));
      const intoOpen = await tabFrom();
      check('accordion: Tab reaches the link in an open section', intoOpen.startsWith('return:A:'), intoOpen);
    });
    await test.step('closed again', async () => {
      /* the region folds on a spring, which a busy runner can stretch past a fixed wait: wait for it to be closed */
      const h = await region.elementHandle();
      await acc.click();
      const closed = await p.waitForFunction((e) => e.isConnected && e.getBoundingClientRect().height < 1 && e.inert, h, { timeout: 3000 })
        .then(() => true, (e) => { if (e.name === 'TimeoutError') return false; throw e; });
      const expanded = await acc.getAttribute('aria-expanded');
      check('accordion: closes it again (the region folds to nothing and is inert)', closed && expanded === 'false',
        await h.evaluate((e, x) => `connected ${e.isConnected}, height ${e.getBoundingClientRect().height.toFixed(1)}, inert ${e.inert}, aria-expanded ${x}`, expanded));
      const pastClosedAgain = await tabFrom();
      check('accordion: closed again, Tab skips its link again', pastClosedAgain.startsWith('gift:BUTTON:'), pastClosedAgain);
    });
  });

  test('accordion (single)', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'display');
    const s = demo(p, 'accordion-single'), [a, c] = ['a', 'b'].map((v) => s.locator(`[data-value="${v}"]`).getByRole('button'));
    await a.click(); await settle(p, 200); await c.click(); await settle(p, 200);
    check('accordion (single): opening one closes the other', (await a.getAttribute('aria-expanded')) === 'false' && (await c.getAttribute('aria-expanded')) === 'true');
  });
});

/* ================================================================ table */
test.describe('table', () => {
  test('sort, header, density', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const grid = demo(p, 'table-basic').getByRole('grid');
    const before = await firstCells(grid);
    const sb = sortButton(grid, 0);   /* the product names */
    await test.step('sort', async () => {
      await sb.click(); await settle(p, 150);
      const asc = await firstCells(grid);
      check('table: clicking a header sorts ascending (aria-sort) and announces it', asc.every((n, i, a) => i === 0 || a[i - 1].localeCompare(n, undefined, { numeric: true, sensitivity: 'base' }) <= 0)
        && (await sb.evaluate((e) => e.closest('th').getAttribute('aria-sort'))) === 'ascending' && (await demo(p, 'table-basic').locator('[aria-live]').first().textContent()).includes(L('Sorted ascending', '오름차순 정렬')));
      await sb.click(); await sb.click(); await settle(p, 150);
      check('table: the third click turns sorting off (original order)', JSON.stringify(await firstCells(grid)) === JSON.stringify(before));
      const cleared = await demo(p, 'table-basic').locator('[aria-live]').first().textContent();
      /* the column's header, then the table's own word */
      check('table: turning the sort off is announced too', cleared === `${await sb.locator('.sg-table__title').textContent()} ${words().table.sortCleared}`, cleared);
    });
    const soldBtn = sortButton(grid, 4);   /* units sold */
    await test.step('firstSort', async () => {
      await soldBtn.click(); await settle(p, 150);
      check('table: a "more is better" column sorts high → low first (firstSort)', (await soldBtn.evaluate((e) => e.closest('th').getAttribute('aria-sort'))) === 'descending');
    });
    await test.step('the header and the numbers', async () => {
      /* header text: every column on one line — inline-flex headers used to take their baseline from the sort icon */
      const tops = await grid.evaluate((t) => [...new Set([...t.querySelectorAll('thead .sg-table__title')].map((e) => e.getBoundingClientRect().top.toFixed(1)))]);
      check('table: start- and end-aligned header titles sit on the same line', tops.length === 1, tops.join(' / '));
      const edges = await grid.evaluate((t) => [...t.querySelectorAll('thead th[data-align=end]')].map((th) => { const c = th.dataset.c, cell = t.querySelector(`tbody tr td[data-c="${c}"]`), r = document.createRange(); r.selectNodeContents(cell); return Math.abs(th.querySelector('.sg-table__title').getBoundingClientRect().right - r.getBoundingClientRect().right); }));
      check('table: end-aligned header text ends where the numbers end', edges.every((d) => d < 1), edges.map((d) => d.toFixed(1)).join(','));
      /* the sort direction is drawn by transform + opacity (the CSS d property, used before, does not exist in WebKit);
         read once the chevrons' fades are over (a slow engine is still in them after the clicks above, #113) */
      await grid.evaluate((t) => Promise.all([...t.querySelectorAll('.sg-table__sort-up, .sg-table__sort-down')].flatMap((c) => c.getAnimations().map((a) => a.finished.catch(() => {})))));
      const dir = await grid.evaluate((t) => { const th = t.querySelector('th[aria-sort=descending], th[aria-sort=ascending]'); const op = (s) => +getComputedStyle(th.querySelector(s)).opacity; return { sort: th.getAttribute('aria-sort'), up: op('.sg-table__sort-up'), down: op('.sg-table__sort-down') }; });
      /* within 0.02: the other chevron's fade can still be in its last frames on a loaded machine */
      const on = (v) => v > 0.98, off = (v) => v < 0.02;
      check('table: the sort icon shows one chevron, pointing the sorted way', dir.sort === 'descending' ? on(dir.down) && off(dir.up) : on(dir.up) && off(dir.down), JSON.stringify(dir));
      const digits = await grid.evaluate((t) => { const s = document.createElement('span'); s.style.position = 'absolute'; t.querySelector('tbody td').appendChild(s); const w = (x) => { s.textContent = x; return s.getBoundingClientRect().width; }; const r = [w('1111'), w('8888')]; s.remove(); return r; });
      check('table: numbers use tabular figures (every digit the same width)', Math.abs(digits[0] - digits[1]) < 0.1, digits.map((d) => d.toFixed(2)).join(' vs '));
    });
    await test.step('density', async () => {
      await demo(p, 'table-basic').getByRole('radio').nth(1).click(); await settle(p, 200);   /* compact */
      check('table: density — compact rows are 36 px', Math.round((await bodyRows(grid).first().boundingBox()).height) === 36);
    });
  });

  test('cells', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const cells = demo(p, 'table-cells').getByRole('grid');
    const days = sortButton(cells, 2);   /* runs out in (days) */
    /* what the cell shows (an empty one's dash; its "없음" is for screen readers) */
    const col = async () => bodyRows(cells).evaluateAll((trs) => trs.map((tr) => { const td = tr.querySelectorAll('td')[1]; return (td?.querySelector('.sg-table__none [aria-hidden]') ?? td)?.textContent.trim(); }));
    await days.click(); await settle(p, 150);
    const up = await col(); await days.click(); await settle(p, 150); const down = await col();
    const n = (xs) => xs.filter((v) => v !== '–').map((v) => parseInt(v, 10));
    check('table: empty values go last in both directions', up[up.length - 1] === '–' && down[down.length - 1] === '–' && n(up).every((v, i, a) => i === 0 || a[i - 1] <= v) && n(down).every((v, i, a) => i === 0 || a[i - 1] >= v), `${up.slice(-2)} / ${down.slice(-2)}`);
    check('table: a paused product is a muted row', (await cells.locator('tr[data-muted]').count()) === 1);
    const bars = await cells.evaluate((t) => [...new Set([...t.querySelectorAll('.sg-barmeter')].map((b) => b.getBoundingClientRect().right.toFixed(1)))]);
    check('table: meter bars end at one edge (the value keeps a fixed slot, bold or not)', bars.length === 1, bars.join(' / '));
    const mid = await cells.evaluate((t) => { const tr = t.querySelector('tbody tr'); const c = (el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return (b.top + b.bottom) / 2; }; return [c(tr.querySelector('.sg-cell-meter > :last-child')), c(tr.querySelector('th'))]; });
    check('table: a meter cell\'s number is on the row\'s text line', Math.abs(mid[0] - mid[1]) <= 1, mid.map((v) => v.toFixed(1)).join(' vs '));
  });

  /* (#128) growing and wrapping columns: the value columns share the room the field column leaves; long values wrap
     and the row grows by whole lines, its first line where a one-line row has it */
  test('grow and wrap', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const cmp = demo(p, 'table-compare').getByRole('grid');
    await cmp.scrollIntoViewIfNeeded();
    const geo = await cmp.evaluate((t) => {
      const box = t.closest('.sg-table'), w = [...t.querySelectorAll('thead th')].map((x) => x.getBoundingClientRect().width);
      const rows = [...t.querySelectorAll('tbody tr')], h = rows.map((r) => r.getBoundingClientRect().height);
      /* each cell's text, centred in its row (as one-line rows are) */
      const off = (tr) => Math.max(...[...tr.children].map((c) => { const r = document.createRange(); r.selectNodeContents(c); const b = r.getBoundingClientRect(), t = tr.getBoundingClientRect(); return Math.abs((b.top + b.bottom) / 2 - (t.top + t.bottom) / 2); }));
      return { box: box.clientWidth, w, h, line: rows.map(off), overflow: box.scrollWidth - box.clientWidth };
    });
    check('table: grow — the field column keeps its width, the two value columns share the rest equally, nothing scrolls sideways',
      Math.abs(geo.w[0] - 104) < 1 && Math.abs(geo.w[1] - geo.w[2]) < 1 && Math.abs(geo.w.reduce((a, b) => a + b, 0) - geo.box) < 2 && geo.overflow <= 0, JSON.stringify(geo.w) + ' in ' + geo.box);
    await test.step('odd widths', async () => {
      /* odd widths: the shares in fractions of a pixel must still not overflow the box */
      const vp = p.viewportSize(), over = [];
      for (const w of [997, 1013, 390]) {
        await p.setViewportSize({ width: w, height: vp.height }); await settle(p, 250);
        over.push(await cmp.evaluate((t) => { const b = t.closest('.sg-table'); return [b.clientWidth, b.scrollWidth - b.clientWidth]; }));
      }
      await p.setViewportSize(vp); await settle(p, 250);
      check('table: grow — at odd widths (997, 1013) and at 390 px the columns fit the box, no sideways scroll', over.every(([, o]) => o <= 0), JSON.stringify(over));
    });
    /* as the table was first measured, above */
    check('table: wrap — one-line rows keep 44 px; a row that wraps grows by 20 px lines; every cell\'s text is centred in its row',
      geo.h[0] === 44 && geo.h.every((x) => (x - 44) % 20 === 0) && geo.h.some((x) => x > 44) && geo.line.every((y) => y < 1.5), JSON.stringify(geo.h) + ' ' + JSON.stringify(geo.line.map((y) => +y.toFixed(1))));
  });

  /* (#378) width 'auto': in a 480 px panel the number columns are as wide as their content on one line and the step
     column (grow) takes the rest, filling the box exactly; narrower than the content, the table scrolls sideways
     with the columns as they were. Widened and narrowed again, the widths come back the same */
  test('content-sized columns', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const grid = demo(p, 'table-auto').getByRole('grid');
    await grid.scrollIntoViewIfNeeded(); await settle(p, 250);
    const geo = () => grid.evaluate((t) => {
      const box = t.closest('.sg-table'), w = [...t.querySelectorAll('thead th[data-c]')].map((x) => +x.getBoundingClientRect().width.toFixed(2));
      /* each number cell's text on one line, inside its cell */
      const cut = [...t.querySelectorAll('tbody td')].filter((c) => c.scrollWidth > c.clientWidth + 0.5).length;
      const rows = [...t.querySelectorAll('tbody tr')].map((r) => Math.round(r.getBoundingClientRect().height));
      return { box: box.clientWidth, table: +t.getBoundingClientRect().width.toFixed(2), w, cut, rows, overflow: box.scrollWidth - box.clientWidth };
    });
    const wide = await geo();
    check('table (auto width): the columns fill the 480 px panel, the step column taking the rest, every number on one line uncut',
      wide.box === 480 && Math.abs(wide.table - 480) < 1 && wide.overflow <= 0 && wide.cut === 0 && wide.rows.every((h) => h === 36) && wide.w[0] > Math.max(...wide.w.slice(1)), JSON.stringify(wide));
    const vp = p.viewportSize(), seen = [];
    for (const w of [390, vp.width]) {
      await p.setViewportSize({ width: w, height: vp.height }); await settle(p, 300);
      seen.push(await geo());
    }
    const [narrow, back] = seen;
    check('table (auto width): narrower than its content it scrolls sideways, the step column giving up its share, the number columns as wide as before',
      narrow.overflow > 0 && narrow.cut === 0 && narrow.w[0] < wide.w[0] && narrow.table < wide.table && narrow.rows.every((h) => h === 36) && narrow.w.slice(1).every((x, i) => Math.abs(x - wide.w[i + 1]) < 0.5), JSON.stringify(narrow));
    check('table (auto width): widened again, every column comes back to the same width', back.w.every((x, i) => Math.abs(x - wide.w[i]) < 0.5) && back.overflow <= 0, JSON.stringify(back.w) + ' vs ' + JSON.stringify(wide.w));
    /* the content decides, at one width: a longer number in the tokens column widens it (the step column giving up as
       much) and the table still fills the panel; the number put back, every column is as it was */
    const cell = grid.locator('tbody tr').last().locator('td').nth(1);
    const was = await cell.evaluate((c) => { const w = c.textContent; c.textContent = '1,234,567,890'; return w; }); await settle(p, 300);
    const longer = await geo();
    await cell.evaluate((c, w) => { c.textContent = w; }, was); await settle(p, 300);
    const restored = await geo();
    check('table (auto width): a longer value widens its column and narrows the step column, the table still filling the panel; put back, the widths return',
      longer.w[2] > wide.w[2] + 20 && longer.w[0] < wide.w[0] - 20 && Math.abs(longer.table - 480) < 1 && longer.overflow <= 0 && restored.w.every((x, i) => Math.abs(x - wide.w[i]) < 0.5),
      JSON.stringify({ longer: longer.w, restored: restored.w, wide: wide.w }));
  });

  /* (#563) meter columns: in every row the bar starts, the number ends and the secondary text starts at one x; in a
     width 'auto' column every text is whole; in a 150 px column the secondary text gives way first (clipped, still
     in the cell's name) and only the longest number is cut; a right-to-left table keeps "524.1 s" in its order */
  test('meter columns', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const d = demo(p, 'table-meter'), grid = d.getByRole('grid');
    await grid.scrollIntoViewIfNeeded(); await settle(p, 250);
    const geo = () => grid.evaluate((t) => {
      const cols = {}, clipped = (m) => { const x = m.querySelector('.sg-table__meter-text'); return !!x && getComputedStyle(x).clipPath !== 'none'; };
      for (const m of t.querySelectorAll('tbody .sg-table__meter')) {
        const c = m.closest('td,th').dataset.c, o = (cols[c] ??= { track: [], num: [], sec: [], cut: [], secW: [], clip: 0 });
        const tr = m.querySelector('.sg-table__meter-track'), num = m.querySelector('.sg-table__meter-num'), sec = m.querySelector('.sg-table__meter-text');
        if (tr && getComputedStyle(tr).visibility !== 'hidden') o.track.push(+tr.getBoundingClientRect().left.toFixed(1));
        o.num.push(+num.getBoundingClientRect().right.toFixed(1));
        if (sec) { o.sec.push(+sec.getBoundingClientRect().left.toFixed(1)); o.secW.push(+m.querySelector('.sg-table__meter-sec').getBoundingClientRect().width.toFixed(1)); }
        for (const v of m.querySelectorAll('.sg-table__meter-num .sg-table__meter-val')) if (v.scrollWidth > v.clientWidth + 0.5) o.cut.push(v.textContent);
        if (clipped(m)) o.clip++;
        const st = m.querySelector('.sg-table__meter-sec .sg-table__meter-val'); if (st && !clipped(m) && st.scrollWidth > st.clientWidth + 0.5) o.cut.push(st.textContent);
      }
      const spread = (a) => (a.length ? Math.max(...a) - Math.min(...a) : 0);
      return Object.fromEntries(Object.entries(cols).map(([c, o]) => [c, { track: spread(o.track), num: spread(o.num), sec: spread(o.sec), cut: o.cut, secW: o.secW[0] ?? null, n: o.num.length, tracks: o.track.length, clip: o.clip }]));
    });
    /* seven rows (the summary row among them); five draw a bar (the unfinished run has no amount, the summary row none) */
    const lined = (g) => Object.values(g).every((o) => o.track < 0.5 && o.num < 0.5 && o.sec < 0.5 && o.n === 7 && o.tracks === 5);
    const auto = await geo();
    check('table (meter): bars, numbers and secondary texts line up across rows; in the \'auto\' column every text is whole',
      lined(auto) && Object.values(auto).every((o) => o.cut.length === 0 && o.clip === 0) && Object.values(auto).some((o) => o.secW !== null), JSON.stringify(auto));
    /* (#609) the header of the column with secondary text ends over the numbers; a title that needs the room takes it
       back, so it is not cut or wrapped while the column has room for it */
    const headAt = (long) => grid.evaluate((t, long) => {
      const c = t.querySelector('tbody .sg-table__meter[data-secondary]').closest('td').dataset.c, title = t.querySelector(`thead th[data-c="${c}"] .sg-table__title`), was = title.textContent;
      if (long) title.textContent = long;
      const g = document.createRange(); g.selectNodeContents(title); const r = g.getBoundingClientRect(), th = title.closest('th').getBoundingClientRect();
      const num = t.querySelector(`tbody [data-c="${c}"] .sg-table__meter-num`).getBoundingClientRect();
      title.textContent = was;
      return { off: +(r.right - num.right).toFixed(1), lines: Math.round(r.height / 20), inside: r.left >= th.left && r.right <= th.right };
    }, long);
    const over = await headAt(), long = await headAt('How long this run took in total');
    check('table (meter): the title ends over the numbers', Math.abs(over.off) < 1, JSON.stringify(over));
    check('table (meter): a longer title stays on one line, over the secondary text', long.off > 1 && long.lines === 1 && long.inside, JSON.stringify(long));
    const sizing = (id) => hook(d, 'radio', id);
    await sizing('width-px').click(); await settle(p, 300);
    const px = await geo(), time = Object.values(px).find((o) => o.secW !== null);
    const named = await grid.getByRole('gridcell', { name: /−13/ }).count();
    check('table (meter): at 150 px the secondary text gives way first (clipped in every row yet still in the cell\'s name), the bars stay, only the longest number is cut; all still lined up',
      lined(px) && time.secW < 28 && time.clip === 7 && time.cut.length === 1 && time.cut[0] === L('1,234.5 s', '1,234.5초') && named === 1, JSON.stringify({ px, named }));
    const overPx = await headAt();
    check('table (meter): at 150 px too', Math.abs(overPx.off) < 1, JSON.stringify(overPx));
    await sizing('width-auto').click(); await settle(p, 300);
    /* right to left: each value keeps its own order (its first glyph at its left edge for Latin text and numbers) */
    const order = await grid.evaluate((t) => {
      t.closest('[data-demo]').dir = 'rtl';
      const out = [...t.querySelectorAll('tbody .sg-table__meter-val')].filter((v) => v.textContent.length > 1).map((v) => { const r = document.createRange(), n = v.firstChild; r.setStart(n, 0); r.setEnd(n, 1); const first = r.getBoundingClientRect().left; r.setStart(n, n.length - 1); r.setEnd(n, n.length); return [v.textContent, first < r.getBoundingClientRect().left]; });
      t.closest('[data-demo]').dir = ''; return out;
    });
    check('table (meter): right to left, "524.1 s", "−135 s" and "×2.4" keep their order', [L(/^524\.1 s$/, /^524\.1초$/), /^−135/, /^×2\.4$/].every((x) => order.some(([v]) => x.test(v))) && order.every(([, ok]) => ok), JSON.stringify(order));
  });

  /* (#609) a header with second lines: the select-all box is on the titles' line, not the second lines' */
  test('the select-all box beside two-line headers', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'evaluation');
    const off = await p.locator('.sg-table:has(thead .sg-table__check):has(thead .sg-table__sub)').first().evaluate((t) => {
      const mid = (s) => { const r = t.querySelector(s).getBoundingClientRect(); return (r.top + r.bottom) / 2; };
      return mid('thead .sg-table__check .sg-check__box') - mid('thead .sg-table__title');
    });
    check('table: with second lines in the header, the select-all box is centred on the titles', Math.abs(off) < 1, off.toFixed(1));
  });

  test('selection and copying', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const sg = demo(p, 'table-select').getByRole('grid');
    const boxes = sg.locator('tbody:last-of-type input[type=checkbox]');
    await sg.scrollIntoViewIfNeeded();
    const head = sg.locator('thead').getByRole('checkbox');
    await test.step('a range, all, none', async () => {
      await boxes.nth(0).click(); await boxes.nth(3).click({ modifiers: ['Shift'] }); await settle(p, 150);
      const bar = await demo(p, 'table-select').locator('.table-bar > :first-child').textContent();
      check('table: Shift-click selects a range; the header box goes mixed; the bar counts them', (await sg.locator('tbody:last-of-type tr[aria-selected=true]').count()) === 4 && await head.evaluate((e) => e.indeterminate) && /(^|\D)4(\D|$)/.test(bar), bar);
      await head.click(); await settle(p, 100);
      check('table: the header box selects every row', (await sg.locator('tbody:last-of-type tr[aria-selected=true]').count()) === 8);
      await head.click(); await settle(p, 100);
      check('table: …and clears them', (await sg.locator('tbody:last-of-type tr[aria-selected=true]').count()) === 0);
      check('table: header and row boxes are the library checkbox (same box, drawn tick)', (await sg.locator('.sg-check__box').count()) === 9 && (await sg.locator('tbody .sg-check__tick').count()) === 8);
      /* the header box sits on the header text's line, like the other header cells (it used to sit on the line below) */
      const hb = await sg.evaluate((t) => { const box = t.querySelector('thead .sg-check__box').getBoundingClientRect(), title = t.querySelector('thead .sg-table__title').getBoundingClientRect(); return { box: (box.top + box.bottom) / 2, title: (title.top + title.bottom) / 2 }; });
      check('table: the select-all box is centred on the header text line', Math.abs(hb.box - hb.title) <= 1.5, JSON.stringify(hb));
    });
    await test.step('Space', async () => {
      await sg.locator('tbody:last-of-type tr').nth(2).locator('th').click(); await p.keyboard.press(' '); await settle(p, 80);
      check('table: Space on a row selects it', (await sg.locator('tbody:last-of-type tr[aria-selected=true]').count()) === 1);
      await p.keyboard.press(' ');
    });
    /* copying (#33, copyable): Ctrl/Cmd+C copies the chosen rows as tab-separated text, in the order shown, else the
       focused row; the browser's own copy event, heard at the document after the grid's */
    await test.step('copying', async () => {
      await p.evaluate(() => { window.__copies = []; document.addEventListener('copy', (e) => window.__copies.push({ text: e.clipboardData.getData('text/plain'), done: e.defaultPrevented })); });
      await boxes.nth(4).click(); await boxes.nth(1).click(); await settle(p, 80);
      await sg.locator('tbody:last-of-type tr').nth(6).locator('th').click();
      await p.keyboard.press('ControlOrMeta+c'); await settle(p, 150);
      const chosenRows = await sg.evaluate((t) => [...t.querySelectorAll('tbody:last-of-type tr')].filter((tr) => tr.getAttribute('aria-selected') === 'true').map((tr) => [...tr.querySelectorAll('th, td')].slice(1).map((c) => c.textContent.trim())));
      const c1 = await p.evaluate(() => window.__copies.at(-1));
      const said1 = await demo(p, 'table-select').locator('[role="status"]').textContent();
      const rowsOf = (text) => (text ?? '').split('\r\n').map((l) => l.split('\t'));
      /* the text has the data (numbers bare), the cells their formatted look: compare the name and the category, and that
         the price and the stock are the numbers the cells show */
      const sameRows = (got, exp) => got.length === exp.length && got.every((r, i) => r[0] === exp[i][0] && r[1] === exp[i][1] && exp[i][2].replace(/\D/g, '') === r[2] && exp[i][3].replace(/\D/g, '') === r[3] && r.length === 4);
      check('table: Ctrl/Cmd+C copies the chosen rows, in order, tab-separated, and says so', !!c1?.done && sameRows(rowsOf(c1.text), chosenRows) && said1 === words().table.copied(2), JSON.stringify({ c1, chosenRows, said1 }));
      await hook(demo(p, 'table-select'), 'button', 'clear-selection').click();
      await sg.locator('tbody:last-of-type tr').nth(5).locator('th').click();
      await p.keyboard.press('ControlOrMeta+c'); await settle(p, 150);
      const c2 = await p.evaluate(() => window.__copies.at(-1));
      const focused = await sg.evaluate((t) => [[...t.querySelectorAll('tbody:last-of-type tr')[5].querySelectorAll('th, td')].slice(1).map((c) => c.textContent.trim())]);
      check('table: with none chosen, the focused row', !!c2?.done && sameRows(rowsOf(c2.text), focused) && (await sg.locator('tbody:last-of-type tr[aria-selected=true]').count()) === 0, JSON.stringify({ c2, focused }));
    });
  });

  /* (#600) cells with several controls, a field, a group with its own arrow keys: on the lab page, where a table has them */
  test('cells with several controls: in with F2 or Enter, round with Tab, out with Escape', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await pw.until(p, () => !!document.querySelector('[data-lab="table-cells"] [role=grid]'), null, { max: 10000 }); await settle(p, 900);
    const lab = p.locator('[data-lab="table-cells"]'), g = lab.getByRole('grid'), said = () => p.locator('[data-lab="table-cells-said"]').textContent();
    /* what has the focus: its cell, whether it is the cell itself, and the control's hook, role or tag */
    const at = () => p.evaluate(() => { const a = document.activeElement, c = a?.closest('[data-r]'); return { r: c ? +c.dataset.r : null, c: c ? +c.dataset.c : null, cell: a === c, what: a?.dataset?.case ?? a?.getAttribute('role') ?? a?.tagName.toLowerCase(), checked: a?.getAttribute('aria-checked') }; });
    const stops = () => g.locator('[tabindex="0"]').count();
    /* the first body row's first cell, then along the row with the arrow keys */
    await g.locator('[data-r="0"][data-c="0"]').focus();
    const seen = [await at()];
    for (let i = 0; i < 4; i++) { await p.keyboard.press('ArrowRight'); seen.push(await at()); }
    check('table cells: the arrows pass over a cell of two buttons, one with a field and one with a segmented control (each keeps the focus itself) and hand the focus to a single button',
      seen.map((x) => x.c).join() === '0,1,2,3,4' && seen.slice(0, 4).every((x) => x.cell) && seen[4].what === 'open' && await stops() === 1, JSON.stringify(seen));
    /* two buttons: F2 in, Tab round, the button's own Enter, Escape out */
    await g.locator('[data-r="0"][data-c="1"]').focus();
    await p.keyboard.press('F2'); const in1 = await at();
    await p.keyboard.press(TAB); const in2 = await at();
    await p.keyboard.press(TAB); const in3 = await at();
    await p.keyboard.press(`Shift+${TAB}`); const in4 = await at();
    await p.keyboard.press('Enter'); await settle(p, 100); const pressed = await said();
    await p.keyboard.press('Escape'); const out1 = await at();
    check('table cells: F2 goes into the cell at its first button, Tab and Shift+Tab go round its two and stay in the cell',
      in1.what === 'edit' && in2.what === 'remove' && in3.what === 'edit' && in4.what === 'remove' && [in1, in2, in3, in4].every((x) => x.r === 0 && x.c === 1), JSON.stringify([in1, in2, in3, in4]));
    check('table cells: Enter on a button inside is the button\'s, Escape comes back out to the cell, one tab stop', pressed === L('Remove: Tomatoes', '삭제: 토마토') && out1.cell && out1.c === 1 && await stops() === 1, `${pressed} / ${JSON.stringify(out1)}`);
    /* Enter goes in too: these rows have no action of their own */
    await p.keyboard.press('Enter'); const in5 = await at();
    await p.keyboard.press('F2'); const out2 = await at();
    check('table cells: Enter goes in as F2 does (no onRowClick), and F2 comes back out', in5.what === 'edit' && out2.cell && out2.c === 1, JSON.stringify([in5, out2]));
    /* a text field: its arrow keys are its own; typing, then Escape, then on along the row */
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('F2'); const f1 = await at();
    const caret = () => p.evaluate(() => document.activeElement.selectionStart);
    await p.keyboard.type('dry'); await p.keyboard.press('ArrowLeft'); const c1 = await caret(); await p.keyboard.press('ArrowRight'); const c2 = await caret(); const f2 = await at();
    const typed = await g.locator('[data-r="0"][data-c="2"] input').inputValue();
    await p.keyboard.press('Escape'); const f3 = await at();
    await p.keyboard.press('ArrowRight'); const f4 = await at();
    check('table cells: a field is gone into with F2 and keeps its arrow keys; Escape gives the grid its keys back',
      f1.what === 'input' && f2.what === 'input' && f2.c === 2 && typed === 'dry' && c1 === 2 && c2 === 3 && f3.cell && f3.c === 2 && f4.cell && f4.c === 3, `${JSON.stringify([f1, f2, f3, f4])} "${typed}" caret ${c1} → ${c2}`);
    /* a segmented control: its arrows choose, the grid does not move; one stop when Tab goes round */
    await p.keyboard.press('F2'); const s1 = await at();
    await p.keyboard.press('ArrowRight'); await settle(p, 400); const s2 = await at();
    const chosen = await g.locator('[data-r="0"][data-c="3"] [role=radio][aria-checked=true]').textContent();
    await p.keyboard.press(TAB); const s3 = await at();
    await p.keyboard.press('Escape'); const s4 = await at();
    check('table cells: a segmented control keeps its arrows (the grid stays on the cell), counts as one stop for Tab, and Escape leaves it',
      s1.what === 'radio' && s1.checked === 'true' && s2.what === 'radio' && s2.c === 3 && s2.r === 0 && chosen.trim() === L('Shade', '음지') && s3.c === 3 && s3.r === 0 && s3.what === 'radio' && s3.checked === 'true' && s4.cell && s4.c === 3 && await stops() === 1,
      `${JSON.stringify([s1, s2, s3, s4])} chosen ${chosen}`);
    /* Tab from a cell leaves the grid: the grid is one stop (in Firefox too, where a scroller with no tab stop inside,
       the segmented control's box, would be one of its own in every row) */
    await p.keyboard.press(TAB);
    check('table cells: Tab from a cell leaves the grid', await p.evaluate(() => !document.activeElement.closest('[data-lab="table-cells"] [role=grid]')), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 120)));
  });

  /* keyboard grid (groups, pinned rows, sticky column) */
  test('keyboard grid, column lines, sticky', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const gg = demo(p, 'table-groups').getByRole('grid');
    /* the last column comes from the grid: the demo starts with some columns hidden by its column chooser */
    let lastC;
    await test.step('keys', async () => {
      await demo(p, 'table-groups').locator('.sg-colchooser__button').focus();   /* the column chooser, at the toolbar's end, comes just before the grid */
      await p.keyboard.press(TAB);
      const a0 = await active(p);
      check('table: one Tab stop leads into the grid', a0.grid === (await gg.getAttribute('aria-label')) && a0.r !== null, JSON.stringify(a0));
      await p.keyboard.press('ArrowDown'); const a1 = await active(p);
      await p.keyboard.press('ArrowRight'); const a2 = await active(p);
      check('table: arrows move between cells', a1.r === a0.r + 1 && a1.c === a0.c && a2.c === a1.c + 1, `${JSON.stringify(a0)} → ${JSON.stringify(a1)} → ${JSON.stringify(a2)}`);
      lastC = await gg.evaluate((e) => Math.max(...[...e.querySelectorAll('[data-c]')].map((c) => +c.dataset.c)));
      await p.keyboard.press('End'); const a3 = await active(p);
      await p.keyboard.press('Home'); const a4 = await active(p);
      check('table: End / Home go to the row\'s last / first cell', a3.c === lastC && a4.c === 0, `${a3.c} / ${a4.c} (last ${lastC})`);
      await p.keyboard.press('Control+End'); await settle(p, 100); const a5 = await active(p);
      const lastR = await gg.evaluate((e) => Math.max(...[...e.querySelectorAll('[data-r]')].map((c) => +c.dataset.r)));
      const gLastRow = await p.evaluate(() => document.activeElement.closest('tr')?.getAttribute('aria-rowindex'));
      check('table: Ctrl+End jumps to the last cell', a5.r === lastR && a5.c === lastC && gLastRow === (await gg.getAttribute('aria-rowcount')), `${JSON.stringify(a5)}, row ${gLastRow}`);
      check('table: still exactly one tab stop', (await gg.locator('[tabindex="0"]').count()) === 1);
    });

    /* columnLines: where the group changes / every column / only the frozen seam; found between the columns shown */
    const lineCols = () => gg.evaluate((t) => {
      const row = [...t.querySelectorAll('tbody:last-of-type tr')].find((tr) => tr.querySelector('td'));
      return [...row.children].filter((c) => getComputedStyle(c).getPropertyValue('--_vline').trim() !== 'transparent').map((c) => c.textContent.trim() === '' ? '?' : +c.dataset.c);
    });
    const groupEnds = () => gg.evaluate((t) => {
      /* each column's group from the first header row (an ungrouped column spans both rows and has none); a line
         belongs where the next column's group differs */
      const g = [];
      for (const th of t.querySelectorAll('thead tr:first-child th')) {
        const span = +(th.getAttribute('colspan') || 1);
        for (let k = 0; k < span; k++) g.push(th.classList.contains('sg-table__group') ? th.textContent : '');
      }
      return { ends: g.map((x, i) => (i < g.length - 1 && x !== g[i + 1] ? i : -1)).filter((i) => i >= 0) };
    });
    /* the column lines switch: none, between groups, every column */
    const lineSwitch = demo(p, 'table-groups').getByRole('radiogroup'), lineRadio = (i) => lineSwitch.getByRole('radio').nth(i);
    await test.step('column lines', async () => {
      const gl = await lineCols(), ge = await groupEnds();
      /* default 'groups' in the demo: the frozen name column (0), the column before the sales group, and each group's end
         but the last */
      const want = [...new Set([0, ...ge.ends])].sort((x, y) => x - y);
      check('table lines: \'groups\' draws a line at the frozen seam and wherever the header group changes', JSON.stringify(gl) === JSON.stringify(want), `${JSON.stringify(gl)} vs ${JSON.stringify(want)}`);
      await lineRadio(2).click(); await settle(p, 150);
      const all = await lineCols(), nCols = await gg.evaluate((t) => t.querySelectorAll('thead tr:last-child th').length + t.querySelectorAll('thead tr:first-child th[rowspan]').length);
      check('table lines: \'all\' draws one between every pair of columns (not after the last)', all.length === nCols - 1, `${all.length} lines, ${nCols} columns`);
      const labelWhole = await gg.evaluate((t) => [...t.querySelectorAll('thead tr:first-child .sg-table__group')].every((th) => th.classList.contains('sg-table__vline') || th === t.querySelector('thead tr:first-child th:last-child')));
      check('table lines: …and a group label keeps one line at its end, none through it', labelWhole);
      await lineRadio(0).click(); await settle(p, 150);
      check('table lines: \'none\' keeps only the frozen seam', JSON.stringify(await lineCols()) === '[0]', JSON.stringify(await lineCols()));
      await lineRadio(1).click(); await settle(p, 150);
    });
    await test.step('a column hidden', async () => {
      /* hide the stock group's last column (days until it runs out): the line moves to the column that now ends the
         group, stock: its box in the chooser by its hook, the column by its header as the demo names it (a column
         carries no key in the page) */
      const chooser = demo(p, 'table-groups').locator('.sg-colchooser__button');
      const runsOut = () => hook(p.locator('.sg-colchooser'), 'checkbox', 'runs-out');
      await chooser.click(); await settle(p, 400);
      await runsOut().click(); await settle(p, 150);
      await p.keyboard.press('Escape'); await settle(p, 300);
      const stockEnd = await gg.evaluate((t, name) => +([...t.querySelectorAll('thead th[data-c]')].find((th) => th.querySelector('.sg-table__title')?.textContent === name)?.dataset.c ?? -1), L('In stock', '재고'));
      check('table lines: hiding the column at a group\'s end moves the line with the group', (await lineCols()).includes(stockEnd), `${JSON.stringify(await lineCols())}, stock at ${stockEnd}`);
      await chooser.click(); await settle(p, 400);
      await runsOut().click(); await p.keyboard.press('Escape'); await settle(p, 300);
    });
    await test.step('scrolled both ways', async () => {
      const gbox = demo(p, 'table-groups').locator('.sg-table');
      await gbox.evaluate((e) => { e.scrollTop = 200; e.scrollLeft = 400; }); await settle(p, 200);
      const g = await gbox.evaluate((e) => {
        const t = e.getBoundingClientRect(), th = e.querySelector('thead tr:last-child th').getBoundingClientRect(), td = e.querySelector('tbody:last-of-type tr th').getBoundingClientRect();
        return { headBottom: th.bottom - t.top, firstColLeft: td.left - t.left, headH: e.querySelector('thead').getBoundingClientRect().height };
      });
      check('table: scrolled both ways, the header stays on top and the first column stays on the left', Math.abs(g.headBottom - g.headH) < 1 && Math.abs(g.firstColLeft) < 1, JSON.stringify(g));
      /* summary rows stay under the header when the table scrolls, and keyboard focus is never left behind a frozen column */
      const pinnedAt = await gbox.evaluate((e) => { const b = e.getBoundingClientRect(), h = e.querySelector('thead').getBoundingClientRect(), r = e.querySelector('.sg-table__pinned tr').getBoundingClientRect(); return { head: h.bottom - b.top, pinned: r.top - b.top }; });
      check('table: summary rows stick right under the header while the table scrolls', Math.abs(pinnedAt.head - pinnedAt.pinned) < 1, JSON.stringify(pinnedAt));
    });
    await test.step('the header', async () => {
      /* the arrow sits beside the title, before it in an end-aligned column, however long the second line under it is */
      const arrowGaps = await gg.evaluate((t) => [...t.querySelectorAll('thead .sg-table__sortbtn')].map((b) => { const ti = b.querySelector('.sg-table__title').getBoundingClientRect(), ar = b.querySelector('.sg-table__sort').getBoundingClientRect(), end = b.closest('th').dataset.align === 'end'; return Math.round(end ? ti.left - ar.right : ar.left - ti.right); }));
      check('table: a sort arrow is 4 px from its title, with or without a longer second line', arrowGaps.length >= 5 && arrowGaps.every((g) => g === 4), arrowGaps.join(','));
      const titleTops = await gg.evaluate((t) => [...new Set([...t.querySelectorAll('thead .sg-table__title')].map((e) => e.getBoundingClientRect().top.toFixed(1)))]);
      check('table: with second header lines, every title still sits on one line', titleTops.length === 1, titleTops.join(' / '));
      check('table: grouped columns share a group header (scope colgroup)', (await gg.locator('th[scope=colgroup]').count()) === 3);
      check('table: summary rows are pinned above the data and blank where a value does not apply', (await gg.locator('.sg-table__pinned tr').count()) === 2 && (await gg.locator('.sg-table__pinned .sg-table__none').count()) === 0);
    });
  });

  test('states', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const st = demo(p, 'table-states');
    await st.scrollIntoViewIfNeeded();
    const LOADING = '[data-demo="table-states"] .sg-table--loading';
    await test.step('reloading', async () => {
      /* the reload is a timer (1.6 s): read while it runs, as soon as the rows are dimmed */
      await hook(st, 'button', 'reload').click(); await pw.until(p, (s) => !!document.querySelector(s), LOADING);
      check('table: reloading dims the rows under a progress line', (await st.locator('.sg-table--loading').count()) === 1 && (await st.locator('.sg-table__busy').count()) === 1);
      /* the line is really painted: on the header's bottom edge, above it (it used to be clipped / hidden behind the header) */
      const busyLine = await st.evaluate((d) => { const s = d.querySelector('.sg-table__busy span').getBoundingClientRect(), h = d.querySelector('thead').getBoundingClientRect(); const hit = document.elementFromPoint(s.left + s.width / 2, s.top + s.height / 2); return { onEdge: Math.abs(s.bottom - h.bottom) < 1, h: s.height, top: !!hit?.closest('.sg-table__busy') }; });
      check('table: the progress line is visible on the header\'s bottom edge', busyLine.onEdge && busyLine.h >= 2 && busyLine.top, JSON.stringify(busyLine));
      await idle(p, LOADING);
    });
    await test.step('empty', async () => {
      await st.getByRole('switch').click(); await settle(p, 200);
      check('table: no rows shows the empty state', (await st.locator('.sg-empty').count()) === 1);
      await st.locator('.sg-empty').getByRole('button').click(); await settle(p, 200);
      check('table: its action brings the rows back', (await bodyRows(st.getByRole('grid')).count()) === 5);
    });
  });

  /* server mode: its pretend server answers after 450 ms (a timer) */
  test('server mode', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const sv = demo(p, 'table-server'), srv = sv.getByRole('grid'), svPager = sv.getByRole('navigation');
    const LOADING = '[data-demo="table-server"] .sg-table--loading';
    await sv.scrollIntoViewIfNeeded(); await idle(p, LOADING);
    check('server table: 20 rows; aria-rowcount tells the real total', (await srv.locator('tbody tr').count()) === 20 && (await srv.getAttribute('aria-rowcount')) === '5001');
    await test.step('page 2', async () => {
      /* read while the server is asked, as soon as the rows are dimmed */
      await svPager.getByRole('button', { name: PAGER.name(2), exact: true }).click(); await pw.until(p, (s) => !!document.querySelector(s), LOADING);
      const dim = await sv.locator('.sg-table--loading').count(), line = await sv.locator('.sg-table__busy').count();
      await idle(p, LOADING);
      const range = await sv.locator('.table-pager > :first-child').textContent();
      check('pagination + server: page 2 — the rows dim under a progress line, then the next 20', dim === 1 && line === 1 && (await svPager.getByRole('button', { name: PAGER.name(2), exact: true }).getAttribute('aria-current')) === 'page' && range === L('21–40 of 5,000', '5,000건 중 21–40'), range);
    });
    let amounts;
    await test.step('sorted', async () => {
      await sortButton(srv, 4).click(); await loads(p, LOADING);   /* the amount */
      amounts = await srv.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => +tr.querySelectorAll('td')[3].textContent.replace(/[₩,]/g, '')));
    });
    await test.step('the window of pages moves', async () => {
      const arrowX = async () => (await svPager.getByRole('button', { name: PAGER.previous, exact: true }).boundingBox()).x;
      const xs = [await arrowX()];
      for (const n of [3, 4, 5]) { await svPager.getByRole('button', { name: PAGER.name(n), exact: true }).click(); await loads(p, LOADING); xs.push(await arrowX()); }
      await svPager.getByRole('button', { name: PAGER.name(250), exact: true }).click(); await loads(p, LOADING); xs.push(await arrowX());
      check('pagination: the arrows stay put while the window of pages moves (every slot the same width)', Math.max(...xs) - Math.min(...xs) < 0.5, xs.map((x) => x.toFixed(1)).join(' '));
    });
    await test.step('digits', async () => {
      /* a count of three digits or more widens every slot: the row turns compact before it spills out of its box, at
         every width (it used to switch at 400 px whatever the count, so 250 pages overflowed by 35 px just above it).
         The server table has 250 pages; four and five digits are drawn by setting the digits the component would */
      const spill = await sv.locator('nav.sg-pagination').evaluate((nav) => {
        const out = [], keep = nav.getAttribute('style');
        for (const d of [3, 4, 5]) {
          if (d > 3) { nav.style.setProperty('--_digits', String(d)); nav.dataset.digits = String(d); }
          let worst = -Infinity, switched = null;
          for (let w = 380; w <= 720; w += 2) {
            nav.style.flex = 'none'; nav.style.width = `${w}px`;
            const full = getComputedStyle(nav.querySelector('.sg-pagination__pages')).display !== 'none';
            const r = nav.getBoundingClientRect(), a = nav.firstElementChild.getBoundingClientRect(), z = nav.lastElementChild.getBoundingClientRect();
            if (full) { worst = Math.max(worst, z.right - r.right, r.left - a.left); switched ??= w; }
          }
          out.push({ d, attr: nav.dataset.digits, from: switched, spill: +worst.toFixed(1) });
        }
        nav.setAttribute('style', keep); nav.dataset.digits = '3';
        return out;
      });
      check('pagination: with three to five digits the pages show only where they fit (no spill past the box)', spill[0].attr === '3' && spill.every((x) => x.from !== null && x.spill <= 0.5), JSON.stringify(spill));
    });
    await test.step('back to page 1', async () => {
      await svPager.getByRole('button', { name: PAGER.name(1), exact: true }).click(); await loads(p, LOADING);
      check('server table: sorting goes to the "server" (back to page 1, highest first)', amounts.every((v, i) => i === 0 || amounts[i - 1] >= v) && (await svPager.getByRole('button', { name: PAGER.name(1), exact: true }).getAttribute('aria-current')) === 'page', amounts.slice(0, 4).join(','));
    });
  });

  /* 5,000 rows */
  /* a jump to the end by a script: the rows once, and still (WebKit scrolled back as they took the placeholder's place,
     which counted as the next fling, on and on) */
  test('5,000 rows, scrolled to the end by a script: it comes to rest there', pins(...MOTION), async ({ newPage }) => {
    const p = await newPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/table`);
    const box = demo(p, 'table-virtual').locator('.sg-table'); await box.waitFor(); await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await pw.quiet(p);
    await box.evaluate((e) => { new MutationObserver(() => { if (e.querySelector('.sg-table__fling')) e.dataset.flew = ''; }).observe(e, { childList: true, subtree: true }); e.scrollTop = e.scrollHeight; });
    await pw.until(p, () => { const e = document.querySelector('[data-demo="table-virtual"] .sg-table'); return e.scrollTop > 0 && 'flew' in e.dataset && e.querySelector('tbody:last-of-type tr[aria-rowindex="5001"]'); }, null);
    const seen = await box.evaluate((e) => new Promise((res) => { const out = new Set(); let n = 0; const f = () => { const r = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')].at(-1); out.add(`${Math.round(e.scrollTop - e.scrollHeight + e.clientHeight)} ${r?.getAttribute('aria-rowindex') ?? 'placeholder'}`); if (++n < 45) requestAnimationFrame(f); else res([...out]); }; requestAnimationFrame(f); }));
    check('virtual table: at the end, on the last row, for 45 frames, after a placeholder', seen.join() === '0 5001' && await box.evaluate((e) => 'flew' in e.dataset), seen.join(' | '));
    /* a press while the placeholder is there takes it away at once: the same */
    await box.evaluate((e) => { e.scrollTop = 0; }); await pw.until(p, () => !!document.querySelector('[data-demo="table-virtual"] tr[aria-rowindex="2"]'), null);
    const pressed = await box.evaluate((e) => new Promise((res) => { e.scrollTop = e.scrollHeight; let n = 0; const f = () => { if (e.querySelector('.sg-table__fling')) { e.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); setTimeout(() => res([Math.round(e.scrollTop - e.scrollHeight + e.clientHeight), !e.querySelector('.sg-table__fling')]), 400); } else if (++n < 120) requestAnimationFrame(f); else res('no placeholder'); }; requestAnimationFrame(f); }));
    check('virtual table: a press on the placeholder leaves it at the end', String(pressed) === '0,true', String(pressed));
  });

  test('5,000 rows', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'table');
    const vd = demo(p, 'table-virtual'), big = vd.getByRole('grid'), vbox = vd.locator('.sg-table');
    await vbox.scrollIntoViewIfNeeded();
    const rendered = await big.locator('tbody tr:not([aria-hidden])').count();
    check('virtual table: 5,000 rows, only a window of them in the DOM', rendered < 80 && (await big.getAttribute('aria-rowcount')) === '5001', `${rendered} rows rendered`);
    /* scrolled far, the table draws its window as one still placeholder and the rows that are there a while later,
       with nothing moving in between (quiet can resolve on the placeholder): until the box is at the place scrolled to,
       the placeholder has gone and a row is drawn under the first line below the header (at once if all that holds
       already), then still */
    const scrollTo = async (top) => {
      await vbox.evaluate((e, top) => { e.scrollTop = top; }, top);
      const there = await pw.until(p, (top) => {
        const b = document.querySelector('[data-demo="table-virtual"] .sg-table'), h = b?.querySelector('thead');
        if (!b || !h || Math.abs(b.scrollTop - Math.min(top, b.scrollHeight - b.clientHeight)) > 1 || b.querySelector('.sg-table__fling')) return false;
        /* the header's cells stay at the top, its row group scrolls away: the line is the box's top and the header's height */
        const y = b.getBoundingClientRect().top + h.offsetHeight + 2;
        return [...b.querySelectorAll('tbody tr[aria-rowindex]')].some((tr) => { const r = tr.getBoundingClientRect(); return r.top <= y && r.bottom >= y; });
      }, top);
      if (!there) throw new Error(`no row drawn where the table was scrolled to (${top})`);
      await settle(p, 250);
    };
    /* the same for a key that moves the focus to rows out of the window: until the focus is on the row it goes to
       (`want`, its aria-rowindex; or any other row), then still */
    const keyTo = async (key, want = null) => {
      const from = await p.evaluate(() => document.activeElement?.closest('tr')?.getAttribute('aria-rowindex') ?? null);
      await p.keyboard.press(key);
      const there = await pw.until(p, ([from, want]) => { const r = document.activeElement?.closest('tr')?.getAttribute('aria-rowindex'); return !!r && (want ? r === want : r !== from); }, [from, want]);
      if (!there) throw new Error(`${key}: the focus did not reach ${want ? `row ${want}` : 'another row'}`);
      await settle(p, 300);
    };
    await test.step('scrolled deep', async () => {
      await scrollTo(60000);
      const idx = await big.locator('tbody tr[aria-rowindex]').evaluateAll((trs) => trs.map((t) => +t.getAttribute('aria-rowindex')));
      check('virtual table: scrolling deep renders the rows that are there', idx.length > 5 && idx[0] > 1300 && idx.every((v, i) => i === 0 || v === idx[i - 1] + 1), `rows ${idx[0]}–${idx[idx.length - 1]}`);
    });
    await test.step('keys', async () => {
      await scrollTo(0);
      await big.locator('tbody tr').first().locator('th').click();
      await keyTo('Control+End', '5001');
      const lastCell = await active(p), lastRow = await p.evaluate(() => document.activeElement.closest('tr')?.getAttribute('aria-rowindex'));
      /* in sight inside the scroller (WebKit under the docs' size containers once put the scroll back to the top as the
         rows came in) */
      const lastIn = await vbox.evaluate((b) => { const c = document.activeElement.closest('td, th').getBoundingClientRect(), r = b.getBoundingClientRect(); return c.top >= r.top - 0.5 && c.bottom <= r.top + b.clientHeight + 0.5 && c.left >= r.left - 0.5 && c.right <= r.left + b.clientWidth + 0.5; });
      check('virtual table: Ctrl+End scrolls to the very last row and focuses its last cell, in sight', lastRow === '5001' && lastCell.c === 7 && lastIn, `row ${lastRow}, col ${lastCell.c}, in sight ${lastIn}`);
      await keyTo('Control+Home', '2');
      const ring = await p.evaluate(() => { const a = document.activeElement; return { sticky: a.classList.contains('sg-table__sticky--last'), shadow: getComputedStyle(a).boxShadow }; });
      check('virtual table: a focused cell in the last frozen column shows its focus ring', ring.sticky ? ring.shadow !== 'none' && /inset/.test(ring.shadow) : true, JSON.stringify(ring));
      check('virtual table: Ctrl+Home goes back to the first row', (await p.evaluate(() => document.activeElement.closest('tr')?.getAttribute('aria-rowindex'))) === '2');
      await keyTo('PageDown');
      const pd = +(await p.evaluate(() => document.activeElement.closest('tr')?.getAttribute('aria-rowindex')));
      check('virtual table: PageDown moves a screenful', pd > 6 && pd < 20, String(pd));
    });
  });

  /* (#600) a column's title wraps between words only, and a word too long for its column ends in an ellipsis on its
     line. The order tables' columns are as wide as their titles in both languages ("Customer" in 88 px was
     "Custome / r", and its stray letter made the header a line taller), so the page is opened in each language here,
     whichever the run is in, with the run's other settings (Q). Whether every title fits its column whole is not
     asked: that goes by the machine's font (a runner without the docs' font draws wider letters), and a title that
     does not fit is cut on its line, which is what the checks here hold */
  test('column titles', async ({ newPage }) => {
    const p = await newPage();
    const inLang = (lang) => { const q = new URLSearchParams(Q()); q.set('lang', lang); return `${pw.GALLERY}/?${q}#/table`; };
    /* a title's words, each with the number of lines it is on (one, unless it was broken inside), whether the title
       is cut, and how many lines it takes */
    const read = (grid) => grid.evaluate((t) => [...t.querySelectorAll('thead .sg-table__title')].map((e) => {
      const text = e.textContent, node = e.firstChild;
      const words = [...text.matchAll(/\S+/g)].map((m) => { const r = document.createRange(); r.setStart(node, m.index); r.setEnd(node, m.index + m[0].length); return new Set([...r.getClientRects()].map((c) => Math.round(c.top))).size; });
      return { text, words, cut: e.scrollWidth > e.clientWidth + 1, lines: e.getBoundingClientRect().height / parseFloat(getComputedStyle(e).lineHeight) };
    }));
    for (const lang of ['en', 'ko']) {
      await test.step(lang, async () => {
        await p.goto(inLang(lang)); await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 }); await settle(p, 900);
        for (const id of ['table-server', 'table-virtual']) {
          const grid = demo(p, id).getByRole('grid');
          await grid.scrollIntoViewIfNeeded(); await idle(p, `[data-demo="${id}"] .sg-table--loading`);
          const titles = await read(grid), show = JSON.stringify(titles.map((x) => [x.text, x.words.join('+'), x.cut, +x.lines.toFixed(2)]));
          check(`table: column titles (${id}, ${lang}) — no word of the seven titles is on two lines`, titles.length === 7 && titles.every((x) => x.words.length > 0 && x.words.every((n) => n === 1)), show);
          check(`table: column titles (${id}, ${lang}) — a title of one word is one line high`, titles.some((x) => x.words.length === 1) && titles.filter((x) => x.words.length === 1).every((x) => x.lines > 0.9 && x.lines < 1.5), show);
          if (lang === 'en') {
            /* every English title is one word and fits its column: a header cell's box less its padding, in lines */
            const cells = await grid.evaluate((t) => [...t.querySelectorAll('thead th[scope=col]')].map((th) => { const s = getComputedStyle(th); return (th.clientHeight - parseFloat(s.paddingTop) - parseFloat(s.paddingBottom)) / parseFloat(s.lineHeight); }));
            check(`table: column titles (${id}, en) — the header's cells are one line high`, titles.every((x) => x.words.length === 1) && cells.length === 7 && cells.every((n) => n > 0.9 && n < 1.5), cells.map((n) => n.toFixed(2)).join(','));
          }
        }
      });
    }
    /* whatever the font: a header squeezed (its sort button, the box the title and its arrow are in, held to a width)
       until the title has 20 px, less than its word but room for an ellipsis, keeps the word whole on its one line
       and cuts it at the title's edge, the arrow at its 12 px still beside it; the column header and its button keep
       the whole title as their name. The page is in Korean now (the loop's last), where two titles are of two words:
       with room for one word only, such a title is on two lines, a word on each, and nothing is cut */
    const grid = demo(p, 'table-virtual').getByRole('grid');
    const squeeze = (words, room) => grid.evaluate((t, [words, room]) => {
      const e = [...t.querySelectorAll('thead .sg-table__title')].find((x) => x.textContent.trim().split(/\s+/).length === words), b = e.closest('button'), s = getComputedStyle(e);
      const r = document.createRange(), widths = [...e.textContent.matchAll(/\S+/g)].map((m) => { r.setStart(e.firstChild, m.index); r.setEnd(e.firstChild, m.index + m[0].length); return r.getBoundingClientRect().width; });
      const full = e.getBoundingClientRect().width, around = b.getBoundingClientRect().width - full;   /* the arrow, its gap and the button's padding */
      b.setAttribute('data-squeezed', ''); b.style.maxWidth = `${around + (room ?? Math.ceil(Math.max(...widths)) + 2)}px`;
      const lines = [...e.textContent.matchAll(/\S+/g)].map((m) => { r.setStart(e.firstChild, m.index); r.setEnd(e.firstChild, m.index + m[0].length); return [...new Set([...r.getClientRects()].map((c) => Math.round(c.top)))]; });
      const box = e.getBoundingClientRect(), arrow = b.querySelector('.sg-table__sort').getBoundingClientRect(), inside = b.getBoundingClientRect();
      return { text: e.textContent, full, width: box.width, height: box.height / parseFloat(s.lineHeight), lines, cut: e.scrollWidth > e.clientWidth + 1, arrow: Math.abs(arrow.width - 12) < 0.5 && arrow.left >= inside.left - 0.5 && arrow.right <= inside.right + 0.5 && (arrow.left >= box.right - 0.5 || arrow.right <= box.left + 0.5),
        css: [s.whiteSpaceCollapse ?? s.whiteSpace, s.wordBreak, s.overflowWrap, s.overflowX, s.textOverflow].join(' '), display: s.display };
    }, [words, room]);
    const release = () => grid.evaluate((t) => { for (const b of t.querySelectorAll('[data-squeezed]')) { b.style.maxWidth = ''; b.removeAttribute('data-squeezed'); } });
    await test.step('a word too long for its column', async () => {
      const one = await squeeze(1, 20);
      check('table: a title with 20 px left for its word keeps the word whole on one line and is cut there (ellipsis), the arrow beside it', one.full > 24 && Math.abs(one.width - 20) < 1.5 && one.height > 0.9 && one.height < 1.5 && one.lines.length === 1 && one.lines[0].length === 1 && one.cut && one.arrow
        && /^(collapse|normal) keep-all normal hidden ellipsis$/.test(one.css) && /^(block|flow-root)$/.test(one.display), JSON.stringify(one));
      /* the name is the text, not what is drawn of it */
      const named = [await grid.getByRole('columnheader', { name: one.text, exact: true }).count(), await grid.locator('thead [data-squeezed]').and(grid.getByRole('button', { name: one.text, exact: true })).count()];
      check('table: the cut title is still the whole name of its column header and of its sort button', named.join() === '1,1', `${one.text}: ${named.join()}`);
      await release();
    });
    await test.step('two words, room for one', async () => {
      const two = await squeeze(2, null);
      check('table: a title of two words with room for one is on two lines, a word on each, neither cut', two.width < two.full - 4 && two.height > 1.9 && two.height < 2.5 && two.lines.length === 2 && two.lines.every((l) => l.length === 1) && two.lines[0][0] < two.lines[1][0] && !two.cut && two.arrow, JSON.stringify(two));
      await release();
    });
  });
});

/* ================================================================ charts */
test.describe('charts', () => {
  /* the reload is a timer (1.2 s): read while it runs, as soon as the cards are busy */
  test('stat', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const s = demo(p, 'stats'), BUSY = '[data-demo="stats"] .sg-stat[aria-busy=true]';
    const statH = () => s.locator('.sg-stat').evaluateAll((ss) => ss.map((e) => e.getBoundingClientRect().height));
    const restH = await statH();
    await s.getByRole('button').click(); await pw.until(p, (q) => !!document.querySelector(q), BUSY);   /* reload, the demo's one button */
    const busy = await s.locator('.sg-stat[aria-busy=true]').count();
    const loadH = await statH();
    check('stat: loading keeps each card\'s height (nothing below moves)', loadH.every((h, i) => Math.abs(h - restH[i]) < 0.5), `${restH.join(',')} → ${loadH.join(',')}`);
    await idle(p, BUSY);
    check('stat: skeletons while loading, then the numbers', busy === 4 && (await s.locator('.sg-stat[aria-busy=true]').count()) === 0 && /\d/.test(await s.locator('.sg-stat__value').first().textContent()));
    /* the trend runs from the number's start (its box 2 px early, for the room the svg keeps for the dot) to the
       content's end (#609 R-227) */
    const spark = await s.locator('.sg-stat__spark').first().evaluate((e) => { const c = e.closest('.sg-stat'), r = (x) => x.getBoundingClientRect(), svg = r(e.querySelector('svg')), end = r(c).right - parseFloat(getComputedStyle(c).paddingRight); return [svg.left - r(c.querySelector('.sg-stat__value')).left, end - svg.right]; });
    check('stat: the trend lines up with the number and the content’s end', Math.abs(spark[0] + 2) <= 0.5 && Math.abs(spark[1]) <= 0.5, JSON.stringify(spark));
    const deltas = await s.locator('.sg-stat__delta').evaluateAll((ds) => ds.map((d) => ({ good: d.dataset.good, text: d.textContent })));
    const consistent = deltas.every((d, i) => { const up = d.text.includes(L('Up', '증가')), down = d.text.includes(L('Down', '감소')), invert = i === 3; return (up && d.text.includes('+') && d.good === (invert ? 'bad' : 'good')) || (down && /[-−]/.test(d.text) && d.good === (invert ? 'good' : 'bad')); });
    check('stat: the change is said in words; colour follows whether it is good (returns up = bad)', consistent && deltas[3].good === 'bad', deltas.map((d) => `${d.good}:${d.text}`).join(' | '));
  });

  test('line chart', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const l = demo(p, 'line'), plot = l.locator('.sg-chart__plot');
    await plot.scrollIntoViewIfNeeded(); await settle(p, 400);
    /* the last date is drawn back from the plot's end, so it shows only where it leaves a gap of at least half the others' */
    const xGaps = await l.locator('text[data-xl]').evaluateAll((ts) => { const b = ts.filter((t) => t.getAttribute('display') !== 'none').map((t) => t.getBoundingClientRect()); return b.slice(1).map((r, i) => r.left - b[i].right); });
    check('line chart: the x labels keep their gaps, the last one too', xGaps.length >= 4 && xGaps[xGaps.length - 1] >= Math.max(...xGaps.slice(1, -1)) / 2, xGaps.map((g) => g.toFixed(0)).join(','));
    await test.step('hover', async () => {
      const pr = await plot.boundingBox();
      await p.mouse.move(pr.x + pr.width * 0.5, pr.y + pr.height * 0.5); await settle(p, 200);
      const tipTitle = await l.locator('.sg-chart__tip-title').textContent().catch(() => '');
      check('line chart: hovering shows a crosshair and a tooltip with every series', !!tipTitle && (await l.locator('.sg-chart__tip-row').count()) === 2 && (await l.locator('.sg-chart__cross circle').count()) === 2, tipTitle);
      await p.mouse.move(5, 5); await settle(p, 100);
    });
    await test.step('keyboard', async () => {
      await plot.focus(); await p.keyboard.press('End'); await settle(p, 100);
      const said = await l.locator('[aria-live]').first().textContent();
      check('line chart: focusable; End moves to the last point and announces it', said.startsWith(L('Nov 18', '11/18')) && said.includes(L('Visits', '방문')), said);
    });
    await test.step('legend', async () => {
      /* the legend's keys, in the series' order: visits, return visits */
      const key = l.locator('.sg-chart__key').nth(1);
      await key.click(); await settle(p, 500);
      check('line chart: a legend key hides its series (aria-pressed false)', (await key.getAttribute('aria-pressed')) === 'false' && (await l.locator('.sg-chart__line').count()) === 1);
      const other = l.locator('.sg-chart__key').nth(0);
      await other.click(); await settle(p, 200);
      check('line chart: the last visible series cannot be hidden', (await other.getAttribute('aria-pressed')) === 'true');
      await key.click();
    });
    check('line chart: the full data is there as a table for screen readers', (await l.locator('table tbody tr').count()) === 30);
  });

  test('bar chart', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const bar = demo(p, 'bar');
    await bar.scrollIntoViewIfNeeded(); await settle(p, 300);
    const grouped = await bar.locator('.sg-chart__bar').count();
    await test.step('grouped → stacked', async () => {
      /* switching layouts moves the bars (position, width and height) on one progress: no frame jumps sideways. Read as
         each frame is painted: a ResizeObserver callback runs after the frame's animation callbacks and layout, just
         before paint (a dummy box resized every frame makes it run), and is paired with that frame's own timestamp, the
         clock loop() advances the morph by. A read in an animation callback of its own could run before the chart's and
         see the step before; performance.now() there also counts the work the frame ran first, so a long frame followed by
         a short one measured as a 4 ms frame and made an ordinary step look four times as fast */
      const { base, frames } = await bar.evaluate(async (el) => {
        const read = () => [...el.querySelectorAll('.sg-chart__bar')].map((e) => { const r = e.getBBox(); return [r.x, r.width]; });
        const box = document.createElement('div'); box.style.cssText = 'position: fixed; left: 0; top: 0; height: 1px; opacity: 0; pointer-events: none';
        document.body.append(box);
        const base = read(), out = []; let ts = 0, w = 1;
        const ro = new ResizeObserver(() => { if (ts) out.push([ts, read()]); }); ro.observe(box);
        el.querySelectorAll('[role=radio]')[1].click();
        for (let i = 0; i < 70; i++) { ts = await new Promise(requestAnimationFrame); box.style.width = `${(w = 3 - w)}px`; }
        await new Promise(requestAnimationFrame); ro.disconnect(); box.remove();
        return { base, frames: out };
      });
      /* a jump, three ways. A missed frame: no bar's edge holds still for a frame between two that move it, and no
         painted step of one is faster, for the time its frame covers, than 1.4 times both the step before it and the
         step after it; the spring's own steps change smoothly (from rest they grow frame by frame, so only a step
         larger than both its neighbours counts), while a frame held and then drawn with the next is about twice as
         fast, or 1.5 times for a short frame held into a long one. React's scheduler did this before each frame was
         drawn by its own callback (#85; its unit test in data-robustness.test.tsx holds it on every frame, this the
         drawing in an engine). Such a step must also move more than twice the most the morph's spring can move in the
         time its frame covers (`reach`, below: sampled each millisecond on the spring's curve, for the frame's time
         rounded and capped as loop() caps it). On a CI runner Firefox drew frames 33 to 67 ms apart, and in the traces
         reproduced there (the CI image) a step at the spring's fastest came to 1.4 to 1.6 times both neighbours, which
         failed main, with one write of the bars and one animation callback in every frame drawn. No measurement of the
         spring's own steps came past 1.54 times that most, there or on a Mac; the code before #85, in Firefox on a Mac,
         was caught in each of 8 runs, with 30 to 72 bar measurements a run past twice it (2.4 to 4.1 times at the
         most). A double step at the very start, where the spring is still slow, can stay under twice that most (1.9
         times in a replay of the first update held) and pass here: the unit test is what holds that. Scaled: no step
         larger than about twice a steady frame's (4.3 px), each step scaled to the time its frame covers as loop()
         advances the morph (1 to 50 ms a step: motion.ts), so a frame the machine dropped is not a jump and a faster
         display counts in full. Unscaled: no single painted step, the first from the layout before the click included,
         covers more of a bar's whole travel than the morph's spring (`mostIn(150)`, above) moves in three of loop()'s 50 ms
         steps, while a snap covers all of it */
      /* the most of a bar's whole travel the morph moves in `ms` of its time (each frame's, as loop() steps it: 1 to 50 ms) */
      const reached = new Map(), reach = (ms) => {
        const k = Math.round(ms);
        if (!reached.has(k)) reached.set(k, mostIn(k));
        return reached.get(k);
      };
      let jump = 0, moved = 0, raw = 0, share = 0;
      const first = base, final = frames.length ? frames[frames.length - 1][1] : base;
      const seq = [[null, base], ...frames];
      /* each painted step of each edge, as a speed (px per ms of the frame it was drawn in) */
      const speed = [];
      for (let i = 1; i < seq.length; i++) {
        const [t, bars] = seq[i], [t0, prev] = seq[i - 1];
        const dt = t0 === null ? 0 : Math.min(50, Math.max(1, t - t0)), per = dt ? 16.7 / dt : 0;
        let m = false;
        speed.push(bars.map((bx, k) => bx.map((v, j) => {
          const d = Math.abs(v - (prev[k]?.[j] ?? v)), whole = Math.abs((final[k]?.[j] ?? v) - (first[k]?.[j] ?? v));
          if (d > 0.05) m = true;
          jump = Math.max(jump, d * per); if (per) raw = Math.max(raw, d);
          if (whole > 1) share = Math.max(share, d / whole);
          return dt ? [d, d / dt, whole > 1 ? d / whole / reach(dt) : 0] : [d, 0, 0];
        })));
        if (m) moved++;
      }
      let missed = 0, worst = '';
      for (let i = 1; i < speed.length - 1; i++) speed[i].forEach((bx, k) => bx.forEach(([d, v, past], j) => {
        const [d0, v0] = speed[i - 1][k]?.[j] ?? [0, 0], [d1, v1] = speed[i + 1][k]?.[j] ?? [0, 0], around = Math.max(v0, v1);
        if (d < 0.05 && d0 > 0.5 && d1 > 0.5) { missed++; worst ||= `frame ${i + 1} held between steps of ${d0.toFixed(1)} and ${d1.toFixed(1)} px`; }
        else if (d > 1 && v > 1.4 * around && past > 2) { missed++; worst ||= `frame ${i + 1}: ${d.toFixed(1)} px at ${(v / (around || 1)).toFixed(1)} × its neighbours, ${past.toFixed(1)} × the spring's most`; }
      }));
      if (/rm=1/.test(Q())) check('bar chart (reduced motion): grouped → stacked changes at once', moved <= 1, `${moved} moving frames`);
      else check('bar chart: grouped → stacked slides the bars together and widens them over many frames (no jump)', moved >= 8 && missed === 0 && jump < 9 && share < mostIn(150), `${moved} moving frames, ${missed} missed frames${worst ? ` (${worst})` : ''}, largest step ${jump.toFixed(1)} px per 60 Hz frame (${raw.toFixed(1)} px as drawn, ${(share * 100).toFixed(0)} % of its travel; limit ${(mostIn(150) * 100).toFixed(0)} %)`);
    });
    await test.step('stacked', async () => {
      await settle(p, 600);
      const stacked = await bar.locator('.sg-chart__bar').count();
      check('bar chart: one bar per series and month, grouped and stacked', grouped === 18 && stacked === 18, `${grouped} / ${stacked}`);
      /* a stack is one bar: square on the baseline, only its top rounded, its pieces parted by a 2 px seam, at most 40 px wide */
      const shape = await bar.evaluate((el) => {
        const base = +el.querySelector('.sg-chart__axis').getAttribute('y1');
        return [...el.querySelectorAll('.sg-chart__col')].map((g) => {
          const ps = [...g.querySelectorAll('.sg-chart__bar')].map((e) => { const r = e.getBBox(); return { y: r.y, b: r.y + r.height, w: r.width, arcs: [...e.getAttribute('d').matchAll(/a([\d.]+)/g)].filter((m) => +m[1] > 0.01).length }; }).sort((a, b) => b.b - a.b);
          const seams = ps.slice(1).map((q, i) => ps[i].y - q.b);
          return { foot: ps[0].b - base, seams, w: Math.max(...ps.map((q) => q.w)), roundTop: ps[ps.length - 1].arcs === 2, roundBelow: ps.slice(0, -1).some((q) => q.arcs > 0 && q.y - ps[ps.length - 1].b > 6) };
        });
      });
      check('bar chart: a stack stands square on the baseline with only its top rounded', shape.every((c) => Math.abs(c.foot) < 0.5 && c.roundTop && !c.roundBelow), JSON.stringify(shape[0]));
      check('bar chart: …its pieces parted by 2 px seams, and at most 40 px wide', shape.every((c) => c.seams.every((g) => Math.abs(g - 2) < 0.3) && c.w <= 40.01), JSON.stringify(shape[0]));
    });
    /* stacked, the tooltip reads the bar from the top down, as its pieces are drawn (the legend keeps the series' order) */
    await test.step('stacked tooltip', async () => {
      const col = bar.locator('.sg-chart__col').nth(4), cb = await col.boundingBox();
      await p.mouse.move(cb.x + cb.width / 2, cb.y + cb.height - 4); await settle(p, 250);
      const order = await bar.evaluate((el) => {
        const g = el.querySelectorAll('.sg-chart__col')[4];
        const drawn = [...g.querySelectorAll('.sg-chart__bar')].map((e) => ({ y: e.getBBox().y, c: getComputedStyle(e).fill })).sort((a, b) => a.y - b.y).map((x) => x.c);
        const tip = [...el.querySelectorAll('.sg-chart__tip-row .sg-chart__swatch')].map((e) => getComputedStyle(e).backgroundColor);
        return { drawn, tip };
      });
      check('bar chart, stacked: the tooltip lists the series from the top of the bar down', order.tip.length === 3 && order.tip.join() === order.drawn.join(), JSON.stringify(order));
      await p.mouse.move(2, 2);
    });
  });

  /* values below zero (#156). Each bar as drawn: the end on the zero line (where its path starts), its far end, its
     radius and which end is round (the arcs' sweep: 1 rounds the top, 0 the bottom), and the zero line */
  const drawn = (el) => {
    const zero = +el.querySelector('.sg-chart__axis').getAttribute('y1');
    const bars = [...el.querySelectorAll('path[data-bar]')].flatMap((e) => {
      const m = /^M([-\d.e]+),([-\d.e]+)V([-\d.e]+)a([-\d.e]+),[-\d.e]+ 0 0 ([01])/.exec(e.getAttribute('d') ?? '');
      if (!m) return [];
      const near = +m[2], v = +m[3], r = +m[4], down = m[5] === '0', far = down ? v + r : v - r;
      return [{ k: `${e.dataset.i}|${e.dataset.k}`, i: +e.dataset.i, x: +m[1], near, far, r, down, h: Math.abs(far - near), w: e.getBBox().width }];
    });
    return { zero, bars, ticks: [...el.querySelectorAll('g[data-grid]')].map((g) => [+g.dataset.grid, +g.firstElementChild.getAttribute('y1'), g.lastElementChild.textContent]) };
  };
  const DRAWN = `(${drawn})`;

  /* #610 R-255: a card cuts off what leaves it */
  test('a narrow chart keeps its tooltip inside the plot', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const chart = demo(p, 'bar-signed');
    await chart.scrollIntoViewIfNeeded();
    await chart.locator('.sg-chart').evaluate((c) => { c.style.width = '190px'; });
    await settle(p, 400);
    await chart.locator('.sg-chart__plot').focus();
    const at = [];
    for (let i = 0; i < 6; i++) {
      await p.keyboard.press('ArrowRight'); await settle(p, 150);
      at.push(await chart.evaluate((el) => {
        const t = el.querySelector('.sg-chart__tip').getBoundingClientRect(), b = el.querySelector('.sg-chart__plot').getBoundingClientRect();
        const lines = [...el.querySelectorAll('.sg-chart__tip-row b')].map((n) => Math.round(n.getBoundingClientRect().height));
        return { l: t.left - b.left, r: b.right - t.right, lines };
      }));
    }
    check('a chart 190 px wide: its tooltip stays inside the plot at every column, each number on one line', at.every((v) => v.l >= -0.5 && v.r >= -0.5 && v.lines.every((h) => h < 24)), JSON.stringify(at));
  });

  test('bar chart below zero', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const signed = demo(p, 'bar-signed');
    /* the pointer parked first: a scroll can bring a bar of this chart under it, and a pointermove there (WebKit on
       macOS sends one) makes that bar the active one, so the keys would go on from it */
    await p.mouse.move(2, 2);
    await signed.scrollIntoViewIfNeeded(); await settle(p, 300);
    await test.step('at rest', async () => {
      const still = await signed.evaluate((el, f) => (0, eval)(f)(el), DRAWN);
      const zeroTick = still.ticks.find(([t]) => t === 0);
      check('bar chart below zero: the axis reaches below 0 with 0 a tick on the zero line', still.ticks[0][0] < 0 && zeroTick && Math.abs(zeroTick[1] - still.zero) < 0.01, JSON.stringify(still.ticks));
      check('bar chart below zero: each bar is square on the zero line and rounded at its far end, a negative one below the line',
        still.bars.length === 18 && still.bars.every((q) => Math.abs(q.near - still.zero) < 0.01 && q.r > 0 && q.down === q.far > still.zero),
        JSON.stringify(still.bars.slice(0, 3)));
    });
    await test.step('keyboard', async () => {
      await signed.locator('.sg-chart__plot').focus(); await p.keyboard.press('ArrowRight');
      check('bar chart below zero: the keyboard readout gives the sign', (await signed.locator('[aria-live]').textContent()).includes('−140'), await signed.locator('[aria-live]').textContent());
      await p.keyboard.press('Escape'); await signed.locator('.sg-chart__plot').blur();
    });
    /* a change, frame by frame as painted (as the grouped → stacked check of the bar chart reads it) */
    const film = ([control, nth]) => signed.evaluate(async (el, [control, nth, f]) => {
      const read = (0, eval)(f);
      const box = document.createElement('div'); box.style.cssText = 'position: fixed; left: 0; top: 0; height: 1px; opacity: 0; pointer-events: none';
      document.body.append(box);
      const out = [read(el)]; let ts = 0, w = 1;
      const ro = new ResizeObserver(() => { if (ts) out.push(read(el)); }); ro.observe(box);
      el.querySelectorAll(`[role=radiogroup][data-case="${control}"] [role=radio]`)[nth].click();
      for (let i = 0; i < 70; i++) { ts = await new Promise(requestAnimationFrame); box.style.width = `${(w = 3 - w)}px`; }
      await new Promise(requestAnimationFrame); ro.disconnect(); box.remove();
      return out;
    }, [control, nth, DRAWN]);
    /* what every frame must hold: no bar rounder than it is tall, none on the wrong side of the zero line, and (for a
       change of data in a stack) no piece drawn over another; how many frames it moves in; and the largest step of a
       visible far end or of the zero line as a share of its whole path, against the morph's spring in three of loop()'s
       50 ms steps (a snap covers all of it), leaving out the step where a piece changes stacks (unseen at that size).
       How small a bar is as its round end changes sides depends on how many frames the engine draws, so that is
       measured in the unit tests on a fixed clock; here, that it happens. In a stack whose pieces change stacks, an
       end stands still until the piece under it changes sides and then moves, so its share of a step depends on how
       many frames are drawn (WebKit on a CI runner drew 14): there only what holds in every frame is checked, and the
       steps on a fixed clock in the unit tests */
    const judge = (seq, stack) => {
      let moved = 0, round = 0, side = 0, over = 0, flip = 0, share = 0;
      const paths = new Map(), steps = new Map(), sides = new Map(seq[0].bars.map((q) => [q.k, q.down]));
      for (let n = 1; n < seq.length; n++) {
        const f = seq[n], g = seq[n - 1];
        if (f.zero !== g.zero || f.bars.some((q, j) => q.far !== g.bars[j]?.far || q.x !== g.bars[j]?.x)) moved++;
        const add = (k, d) => { paths.set(k, (paths.get(k) ?? 0) + d); steps.set(k, Math.max(steps.get(k) ?? 0, d)); };
        add('zero', Math.abs(f.zero - g.zero));
        for (const q of f.bars) {
          if (q.r > Math.min(q.h, q.w / 2) + 0.01) round++;
          if (Math.abs(q.near - f.zero) > 0.6 && (q.down ? q.near < f.zero : q.near > f.zero)) side++;
          if (q.h > 0.5 && (q.down ? q.far < f.zero - 0.6 : q.far > f.zero + 0.6)) side++;
          if (stack) for (const c of f.bars) if (c !== q && c.i === q.i && q.h > 0.5 && c.h > 0.5 && Math.abs(c.x - q.x) < 0.5) {
            const ov = Math.min(Math.max(q.near, q.far), Math.max(c.near, c.far)) - Math.max(Math.min(q.near, q.far), Math.min(c.near, c.far));
            if (ov > 0.5) over = Math.max(over, ov);
          }
          /* a side change, against the side the bar was last drawn on (a piece changing stacks may skip frames unseen) */
          if (sides.has(q.k) && sides.get(q.k) !== q.down) flip++;
          sides.set(q.k, q.down);
          const o = g.bars.find((x) => x.k === q.k);
          if (!o || o.down !== q.down) continue;
          if (o.h >= 1 && q.h >= 1) add(q.k, Math.abs(q.far - o.far));
        }
      }
      for (const [k, path] of paths) if (path > 2) share = Math.max(share, steps.get(k) / path);
      return { moved, round, side, over: +over.toFixed(1), flip, share: +share.toFixed(2) };
    };
    /* each move, the option pressed (the comparison: month before, year before; the layout: grouped, stacked), with
       whether bars change sides in it (month → year: four grouped bars do; year → month, stacked: five pieces) */
    const moves = [[['compare', 1], false, true, 'grouped, a change of data: bars cross zero and the zero line moves'], [['layout', 1], false, false, 'grouped → stacked'], [['compare', 0], true, true, 'stacked, a change of data: pieces change stacks']];
    for (const [option, stack, flips, what] of moves) {
      await test.step(what, async () => {
        const j = judge(await film(option), stack);
        if (/rm=1/.test(Q())) check(`bar chart below zero (reduced motion): ${what}, at once`, j.moved <= 1 && j.round === 0 && j.side === 0, JSON.stringify(j));
        else check(`bar chart below zero: ${what}, over many frames; never rounder than tall, never across the zero line${stack ? ', no piece over another' : ''}`,
          j.moved >= 8 && j.round === 0 && j.side === 0 && j.over === 0 && (j.flip > 0) === flips && (stack || j.share < mostIn(150)), `${JSON.stringify(j)}${stack ? '' : ` (limit ${mostIn(150).toFixed(2)})`}`);
        await settle(p, 600);
      });
    }
    await test.step('stacked, at rest', async () => {
      /* the stacks at rest: positive pieces up from the zero line and negative ones down, 2 px seams within a stack, none
         at the zero line, only each stack's outer piece fully round */
      const stacks = await signed.evaluate((el, f) => {
        const { zero, bars } = (0, eval)(f)(el);
        return [...new Set(bars.map((q) => q.i))].map((i) => {
          const col = bars.filter((q) => q.i === i && q.h > 0.5), up = col.filter((q) => !q.down).sort((a, b) => b.near - a.near), dn = col.filter((q) => q.down).sort((a, b) => a.near - b.near);
          const seams = [...up.slice(1).map((q, j) => up[j].far - q.near), ...dn.slice(1).map((q, j) => q.near - dn[j].far)];
          return { feet: [up[0]?.near ?? zero, dn[0]?.near ?? zero].map((y) => +(y - zero).toFixed(2)), seams: seams.map((g) => +g.toFixed(2)), outer: [up.at(-1), dn.at(-1)].filter((q) => q && q.h >= 6).map((q) => q.r) };
        });
      }, DRAWN);
      check('bar chart below zero, stacked: two stacks meet on the zero line, 2 px seams within each, each rounded at its far end',
        stacks.every((c) => c.feet.every((d) => Math.abs(d) < 0.01) && c.seams.every((g) => Math.abs(g - 2) < 0.01) && c.outer.every((r) => r > 3)), JSON.stringify(stacks));
    });
  });

  /* every value below zero: the zero line runs along the top of the plot and every bar hangs from it */
  test('bar chart, all below zero', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const neg = demo(p, 'bar-negative'); await neg.scrollIntoViewIfNeeded(); await settle(p, 300);
    const all = await neg.evaluate((el, f) => (0, eval)(f)(el), DRAWN);
    check('bar chart, all below zero: 0 is the top tick, the zero line along the top, every bar hanging from it',
      all.ticks.at(-1)[0] === 0 && Math.abs(all.zero - 10) < 0.01 && all.bars.length === 12 && all.bars.every((q) => q.down && Math.abs(q.near - all.zero) < 0.01), JSON.stringify({ zero: all.zero, ticks: all.ticks.map((t) => t[2]) }));
  });

  /* horizontal bars (#129): a 48 px row per campaign (two series), the names in a column at the start as wide as the
     longest up to min(40%, 14rem), at most two lines, never over a bar; the value ticks apart. ↓ reads a row with its
     whole name, and the tooltip under or over the row stays inside the plot */
  test('bar chart, horizontal', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const hb = demo(p, 'bar-horizontal'); await hb.scrollIntoViewIfNeeded(); await settle(p, 300);
    const g = await hb.evaluate((el) => {
      const plot = el.querySelector('.sg-chart__plot').getBoundingClientRect(), col = el.querySelector('.sg-chart__cats').getBoundingClientRect();
      const names = [...el.querySelectorAll('.sg-chart__cat')].map((c) => ({ h: c.getBoundingClientRect().height, s: c.firstElementChild.getBoundingClientRect() }));
      const bars = [...el.querySelectorAll('path[data-bar]')].map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0);
      const ticks = [...el.querySelectorAll('text.sg-chart__tick')].map((t) => t.getBoundingClientRect()).sort((a, b) => a.left - b.left);
      return { rows: names.map((n) => n.h), lines: Math.max(...names.map((n) => n.s.height)), col: col.width, cap: Math.min(plot.width * 0.4, 224),
        gap: Math.min(...bars.map((b) => b.left)) - Math.max(...names.map((n) => n.s.right)), tickGap: Math.min(...ticks.slice(1).map((t, i) => t.left - ticks[i].right)) };
    });
    check('bar chart, horizontal: a 48 px row per category, names in a column of at most min(40%, 14rem) on two lines at most, clear of the bars, ticks apart',
      g.rows.length === 10 && g.rows.every((h) => Math.abs(h - 48) < 0.01) && g.col <= g.cap + 0.5 && g.lines <= 36.5 && g.gap >= 11.5 && g.tickGap >= 6, JSON.stringify(g));
    await test.step('keyboard', async () => {
      const hplot = hb.locator('.sg-chart__plot');
      /* the pointer parked off the chart, so no row is picked under it before the keys */
      await p.mouse.move(0, 0); await hplot.focus();
      for (let i = 0; i < 7; i++) await p.keyboard.press('ArrowDown');
      const read = await hb.locator('[aria-live]').textContent();
      const tip = await hb.evaluate((el) => { const a = el.querySelector('.sg-chart__area').getBoundingClientRect(), t = el.querySelector('.sg-chart__tip').getBoundingClientRect(); return { inside: t.left >= a.left - 0.5 && t.right <= a.right + 0.5, title: el.querySelector('.sg-chart__tip-title').textContent }; });
      check('bar chart, horizontal: ↓ reads the row with its whole name and each value; the tooltip names it in full inside the plot',
        read === `spring_sale_2026_retargeting_cart_abandoners: ${L('App 310, Web 470', '앱 310, 웹 470')}` && tip.inside && tip.title === 'spring_sale_2026_retargeting_cart_abandoners', `${read} ${JSON.stringify(tip)}`);
      await p.keyboard.press('Escape'); await hplot.blur();
    });
    /* value labels (#381): each bar's value 6 px past its end, inside the plot and clear of every bar; a negative one
       past its end towards the start; none when stacked or turned off, and back again */
    await test.step('value labels', async () => {
      const labels = () => hb.evaluate((el) => {
        const plot = el.querySelector('path[data-bar]').ownerSVGElement.getBoundingClientRect();
        const bars = [...el.querySelectorAll('path[data-bar]')].map((b) => ({ i: b.dataset.i, k: b.dataset.k, r: b.getBoundingClientRect() })).filter((b) => b.r.width > 0.5);
        /* from where the first figure starts to where the last ends: Firefox's box of an SVG text on macOS is some 3 px
           wider on each side than its figures (#612 R-145) */
        const box = (t) => {
          const m = t.getScreenCTM(), x = (q) => q.matrixTransform(m).x, r = t.getBoundingClientRect();
          return { left: x(t.getStartPositionOfChar(0)), right: x(t.getEndPositionOfChar(t.getNumberOfChars() - 1)), top: r.top, bottom: r.bottom };
        };
        const ts = [...el.querySelectorAll('text[data-val]')].filter((t) => { let o = +(t.getAttribute('opacity') ?? 1); for (let e = t.parentElement; e && e.tagName !== 'svg'; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o > 0.99; }).map((t) => ({ i: t.dataset.i, k: t.dataset.k, text: t.textContent, r: box(t) }));
        /* a value of 0 has no bar to stand past: its label is measured from the zero line */
        const zero = el.querySelector('line[data-axis]').getBoundingClientRect().left;
        let worst = 0, level = 0, inside = true, clear = true, unplaced = 0;
        for (const t of ts) {
          const b = bars.find((x) => x.i === t.i && x.k === t.k), neg = t.text.startsWith('-') || t.text.startsWith('\u2212');
          /* the figures' box: 6 px from the bar's end, give or take the glyphs' side bearings */
          const end = b ? (neg ? b.r.left : b.r.right) : t.text === '0' ? zero : null;
          if (end === null) unplaced++; else worst = Math.max(worst, Math.abs((neg ? end - t.r.right : t.r.left - end) - 6));
          /* on its own bar's row */
          if (b) level = Math.max(level, Math.abs((t.r.top + t.r.bottom) / 2 - (b.r.top + b.r.bottom) / 2));
          if (t.r.left < plot.left - 0.5 || t.r.right > plot.right + 0.5) inside = false;
          if (bars.some((x) => t.r.left < x.r.right - 0.5 && x.r.left < t.r.right - 0.5 && t.r.top < x.r.bottom - 0.5 && x.r.top < t.r.bottom - 0.5)) clear = false;
        }
        return { n: ts.length, worst: +worst.toFixed(2), level: +level.toFixed(2), unplaced, inside, clear, first: ts.find((t) => t.i === '0' && t.k === 'app')?.text };
      });
      const orders = await labels();
      check('bar chart, horizontal (value labels): all 20 written, 6 px past their bars, inside the plot and clear of every bar',
        orders.n === 20 && orders.unplaced === 0 && orders.worst <= 1.5 && orders.level <= 2 && orders.inside && orders.clear && orders.first === '1,240', JSON.stringify(orders));
      await hook(hb, 'radio', 'change').click(); await settle(p, 900);
      const change = await labels();
      check('bar chart, horizontal (value labels): signed values, a negative one past its end towards the start',
        change.n === 20 && change.unplaced === 0 && change.worst <= 1.5 && change.level <= 2 && change.inside && change.clear && change.first === '+310', JSON.stringify(change));
      await hook(hb, 'radio', 'stacked').click(); await settle(p, 900);
      const stacked = await hb.evaluate((el) => el.querySelectorAll('text[data-val]').length);
      await hook(hb, 'radio', 'grouped').click(); await settle(p, 900);
      const back = (await labels()).n;
      await hook(hb, 'checkbox', 'values').click(); await settle(p, 900);
      const off = await hb.evaluate((el) => el.querySelectorAll('text[data-val]').length);
      await hook(hb, 'checkbox', 'values').click(); await settle(p, 900);
      const on = (await labels()).n;
      check('bar chart, horizontal (value labels): none when stacked or turned off (none left mounted), all back after',
        stacked === 0 && back === 20 && off === 0 && on === 20, JSON.stringify({ stacked, back, off, on }));
      await hook(hb, 'radio', 'orders').click(); await settle(p, 600);
    });
  });

  test('donut', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const ring = demo(p, 'donut').locator('.sg-donut__ring');
    await test.step('keyboard', async () => {
      await ring.focus(); await p.keyboard.press('ArrowRight'); await settle(p, 150);
      /* the first slice, named as its legend names it */
      const firstSlice = await demo(p, 'donut').locator('.sg-donut__name').first().textContent();
      check('donut: arrow keys pick a slice; the centre and the announcement say its share', (await demo(p, 'donut').locator('.sg-donut__label').textContent()) === firstSlice && (await demo(p, 'donut').locator('[aria-live]').textContent()).includes(firstSlice), firstSlice);
      await ring.blur();
    });
    /* a mouse resting on a slice — at its middle and right at its inner edge, where the lift moves the slice away from
       the pointer — picks that slice and keeps it (it used to drop and catch it again, bouncing for as long as it rested) */
    await test.step('mouse', async () => {
      const dn = demo(p, 'donut'), label = () => dn.locator('.sg-donut__label').textContent();
      await ring.scrollIntoViewIfNeeded();
      const g = await ring.evaluate((e) => { const b = e.getBoundingClientRect(), c = b.width / 2, r = c - 6;
        return { x: b.left, y: b.top, c, r, ri: r - 22, names: [...e.closest('.sg-donut').querySelectorAll('.sg-donut__name')].map((n) => n.textContent) }; });
      /* each slice's middle angle, from the legend's shares (the default ring: 22 px thick, 6 px in from the edge) */
      const shares = await dn.locator('.sg-donut__pct').evaluateAll((ns) => ns.map((n) => parseFloat(n.textContent)));
      const tot = shares.reduce((a, v) => a + v, 0);
      let acc = 0, wrong = [], bounce = 0;
      for (let i = 0; i < shares.length; i++) {
        const mid = ((acc + shares[i] / 2) / tot) * Math.PI * 2; acc += shares[i];
        for (const rad of [(g.r + g.ri) / 2, g.ri + 1.5]) {
          await p.mouse.move(g.x + g.c + Math.sin(mid) * rad, g.y + g.c - Math.cos(mid) * rad); await settle(p, 80);
          const changes = await dn.evaluate((el) => new Promise((res) => { const lab = el.querySelector('.sg-donut__label'); let n = 0; const o = new MutationObserver(() => n++); o.observe(lab, { childList: true, characterData: true, subtree: true }); setTimeout(() => { o.disconnect(); res(n); }, 500); }));
          bounce = Math.max(bounce, changes);
          const now = await label(); if (now !== g.names[i]) wrong.push(`${g.names[i]}@${rad.toFixed(0)}→${now}`);
        }
      }
      check('donut (mouse): resting on a slice — middle or inner edge — picks it and it stays put', wrong.length === 0 && bounce === 0, `${wrong.join(', ')} / most changes while resting: ${bounce}`);
      await p.mouse.move(5, 5); await settle(p, 200);
    });
  });
});

/* ================================================================ the dashboard example: the parts together */
test('dashboard', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'dashboard');
  const d = demo(p, 'dashboard');
  /* a ring smaller than the default: the total is set smaller to stay in the hole (it lay over the slices), and a
     slice's share and name stay in it too; fitting again gives the same size */
  await test.step('the donut', async () => {
    const dn = d.locator('.sg-donut');
    await dn.scrollIntoViewIfNeeded(); await settle(p, 900);
    /* how far the centre's ink boxes reach from the middle, against the hole's radius (22 px thick, 6 px in) */
    const read = () => dn.evaluate((el) => {
      const b = el.querySelector('.sg-donut__ring').getBoundingClientRect(), hole = b.width / 2 - 28;
      const v = el.querySelector('.sg-donut__value'), l = el.querySelector('.sg-donut__label');
      const half = (e) => e.getBoundingClientRect().width / 2;
      return { hole, value: Math.hypot(half(v), 17), label: Math.hypot(half(l), 19), px: parseFloat(getComputedStyle(v).fontSize), text: v.textContent };
    });
    const inside = (m) => m.value <= m.hole - 2 && m.label <= m.hole - 2;
    const rest = await read(), n = await dn.locator('.sg-donut__name').count(), out = [];
    for (let i = 0; i < n; i++) { await dn.locator('.sg-donut__name').nth(i).hover(); const m = await read(); if (!inside(m) || m.px > rest.px) out.push(JSON.stringify(m)); }
    await p.mouse.move(5, 5); await settle(p, 200);
    const again = await read();
    check('dashboard: the donut\'s total, and each slice\'s share and name, stay inside its hole', inside(rest) && rest.px < 24 && n > 1 && out.length === 0, `${JSON.stringify(rest)} ${out.join(' ')}`);
    check('dashboard: the donut\'s total comes back at the size it had', again.px === rest.px && again.text === rest.text, `${rest.px} → ${again.px}`);
    /* hidden, React fits nothing; shown again, with no render, it is fitted once more (a resize loop error fails the run) */
    const fig = dn.first();
    await fig.evaluate((e) => { e.style.display = 'none'; e.querySelector('.sg-donut__value').style.fontSize = ''; }); await settle(p, 100);
    await fig.evaluate((e) => { e.style.display = ''; }); await settle(p, 200);
    const shown = await read();
    check('dashboard: a donut shown after being hidden fits its total', shown.px === rest.px, `${rest.px} → ${shown.px}`);
  });
  /* a change of period reloads the stats on a timer (0.7 s) */
  const BUSY = '[data-demo="dashboard"] .sg-stat[aria-busy=true]';
  const period = hook(d, 'radiogroup', 'period');
  await test.step('the period', async () => {
    /* controls side by side are one height: the period switch and the download button (default size), the order filters */
    const hOf = (loc) => loc.evaluate((e) => e.getBoundingClientRect().height);
    const head = [await hOf(period), await hOf(hook(d, 'button', 'download'))];
    check('dashboard: the period switch and the download button are the same height (40)', head.every((h) => Math.abs(h - 40) < 0.5), JSON.stringify(head));
    const before = await d.locator('.sg-stat__value').first().textContent();
    await period.getByRole('radio').nth(1).click(); await pw.until(p, (s) => !!document.querySelector(s), BUSY);   /* 30 days */
    const busy = await d.locator('.sg-stat[aria-busy=true]').count();
    await idle(p, BUSY);
    check('dashboard: the period switch reloads the stats (skeletons, then the 30-day numbers)', busy === 4 && (await d.locator('.sg-stat[aria-busy=true]').count()) === 0 && (await d.locator('.sg-stat__value').first().textContent()) !== before);
    check('dashboard: …and redraws the chart with 30 days', (await d.locator('.sg-chart').first().locator('table tbody tr').count()) === 30);
  });
  await test.step('the metric', async () => {
    await hook(d, 'radiogroup', 'metric').getByRole('radio').nth(1).click(); await settle(p, 600);   /* orders */
    check('dashboard: the card\'s segmented control swaps the chart (one series)', (await d.locator('.sg-chart').first().locator('.sg-chart__line').count()) === 1 && (await d.getByRole('heading', { name: L('Daily orders', '일별 주문') }).count()) === 1);
  });

  /* the tabs: overview, orders, products */
  const tab = (i) => d.getByRole('tab').nth(i);
  /* a tab's panel renders deferred, after the tab answers: until the panel shown is the one the tab labels, then still */
  const showTab = async (i, ms) => {
    await tab(i).click();
    const id = await tab(i).getAttribute('id');
    if (!await pw.until(p, (id) => [...document.querySelectorAll('[data-demo="dashboard"] [role=tabpanel]')].some((e) => !e.hidden && e.getAttribute('aria-labelledby') === id), id)) throw new Error(`the panel of tab ${i} was not shown`);
    await settle(p, ms);
  };
  await test.step('products', async () => {
    const pg = d.locator('[data-case="products"]').getByRole('grid');
    await hook(d, 'button', 'view-low-stock').click(); await settle(p, 700);
    const lowChip = hook(d, 'button', 'low-stock-only');
    /* every row low on stock: its status tag the danger one */
    check('dashboard: the banner\'s action opens the products tab filtered to low stock', (await hook(d, 'tab', 'products-tab').getAttribute('aria-selected')) === 'true' && (await lowChip.getAttribute('aria-pressed')) === 'true'
      && (await pg.locator('tbody:last-of-type tr').evaluateAll((trs) => trs.every((tr) => tr.querySelector('.sg-tag[data-tone="danger"]')))));
    await lowChip.click(); await settle(p, 200);
    const paper = hook(d, 'button', 'paper'), paperName = (await paper.textContent()).trim();
    await paper.click(); await settle(p, 200);
    const cats = await pg.locator('tbody:last-of-type tr').evaluateAll((trs) => trs.map((tr) => tr.querySelectorAll('td')[0].textContent));
    check('dashboard: a category chip filters the table', cats.length === 4 && cats.every((c) => c === paperName), `${cats.join(',')} (${paperName})`);
    /* the name cell holds one button: the grid hands focus to it, Enter opens the product sheet */
    await pg.locator('tbody:last-of-type tr').first().locator('td').first().click();
    await p.keyboard.press('ArrowLeft'); await settle(p, 50);
    const a = await active(p);
    check('dashboard: a cell with one control hands focus to it', a.tag === 'BUTTON' && a.c === 0, JSON.stringify(a));
    const product = (await p.evaluate(() => document.activeElement?.textContent?.trim())) ?? '';
    await p.keyboard.press('Enter'); await settle(p, 700);
    const sheet = p.getByRole('dialog');
    check('dashboard: the product sheet opens, titled with the product, with its details', (await sheet.count()) === 1 && (await p.getByRole('dialog', { name: product }).count()) === 1 && (await sheet.locator('.sg-sparkline').count()) === 1 && (await sheet.locator('[data-value="ship"]').getByRole('button').count()) === 1);
    await p.keyboard.press('Escape'); await settle(p, 700);
    check('dashboard: Escape closes it and focus returns to the product', (await sheet.count()) === 0 && (await p.evaluate(() => document.activeElement?.className)) === 'dash__link');
  });

  await test.step('orders', async () => {
    await showTab(1, 500);
    const og = d.locator('[data-case="orders"]').getByRole('grid');
    const fh = await hook(d, 'group', 'order-filters').evaluate((g) => [...g.querySelectorAll('.sg-search, .sg-select')].map((e) => e.getBoundingClientRect().height));
    check('dashboard: the order filters are one height (the filter bar\'s 32)', fh.length === 3 && fh.every((h) => Math.abs(h - 32) < 0.5), JSON.stringify(fh));
    check('dashboard: the orders tab shows the first 15 of 5,000', (await og.locator('tbody tr').count()) === 15 && (await og.getAttribute('aria-rowcount')) === '5001');
    const boxes = og.locator('tbody input[type=checkbox]');
    await boxes.nth(0).click(); await boxes.nth(1).click(); await settle(p, 150);
    const bulk = d.locator('.dash__bulk'), counted = bulk.locator(':scope > :first-child');
    check('dashboard: selecting rows brings up the bulk action', /(^|\D)2(\D|$)/.test(await counted.textContent().catch(() => '')) && (await hook(bulk, 'button', 'ready-to-ship').count()) === 1, await counted.textContent().catch(() => 'no bulk bar'));
    await hook(d, 'button', 'clear-selection').click(); await settle(p, 100);
    const status = hook(d, 'combobox', 'status'), statusAll = await status.textContent();
    /* refunded, by its hook; the rows' tags then read the name the demo gives it */
    await status.click(); await settle(p, 400);
    const refundedName = L('Refunded', '환불');
    await (await option(p, status, 'refunded')).click(); await settle(p, 300);
    const st = await og.locator('tbody tr').evaluateAll((trs) => trs.map((tr) => tr.querySelector('.sg-tag')?.textContent));
    check('dashboard: the status filter narrows the orders', st.length > 0 && st.every((s) => s === refundedName), `${st.length} rows (${refundedName})`);
    /* a query no order matches, in either language */
    await hook(d, 'searchbox', 'order-search').fill('없는주문'); await settle(p, 300);
    const empty = d.locator('[data-case="orders"] .sg-empty');
    check('dashboard: no match shows the empty state, with a way out', (await empty.count()) === 1);
    await empty.getByRole('button').click(); await settle(p, 300);
    check('dashboard: …which clears every filter', (await og.locator('tbody tr').count()) === 15 && (await status.textContent()) === statusAll, `${await status.textContent()} (was ${statusAll})`);
  });

  await test.step('axe', async () => {
    const axe = readFileSync(new URL('../../../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
    const found = [];
    for (const [i, name] of ['overview', 'orders', 'products'].entries()) {
      await showTab(i, 1200);
      /* the overview mounts again and reloads its stats on a timer (0.7 s): scanned once its numbers are there */
      if (name === 'overview' && !await pw.until(p, (s) => !!document.querySelector('[data-demo="dashboard"] .sg-stat__value') && !document.querySelector(s), BUSY, { max: 5000 })) throw new Error('the overview\'s stats still loading after 5 s');
      if (!await settle(p)) throw new Error(`the ${name} tab still busy before the scan`);
      await p.addScriptTag({ content: axe });
      const v = await p.evaluate(async () => (await window.axe.run(document.querySelector('[data-demo=dashboard]'), { resultTypes: ['violations'] })).violations.filter((x) => x.impact === 'serious' || x.impact === 'critical').map((x) => `${x.id} ×${x.nodes.length}: ${x.nodes[0]?.target}`));
      found.push(...v.map((x) => `${name}: ${x}`));
    }
    check('axe: every dashboard tab — no serious or critical violations', found.length === 0, found.join(' | '));
  });
});

/* ================================================================ phone (touch, no hover) */
test.describe('phone', () => {
  const phone = engine === 'firefox' ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: false } : { ...pw.devices['iPhone 13'] };

  test('charts', async ({ newPage }) => {
    const m = await newPage(phone);
    await go(m, 'charts');
    /* hover styles only where there is hover: every :hover rule sits under @media (hover: hover), so a tapped control
       keeps no hover look once the finger lifts */
    const loose = await m.evaluate(() => { const bad = []; const walk = (rules, inHover) => { for (const r of rules) { if (r instanceof CSSMediaRule) walk(r.cssRules, inHover || /hover:\s*hover/.test(r.conditionText ?? r.media.mediaText)); else if (r.selectorText?.includes(':hover') && !inHover) bad.push(r.selectorText); else if (r.cssRules) walk(r.cssRules, inHover); } }; for (const sh of document.styleSheets) { try { walk(sh.cssRules, false); } catch {} } return bad; });
    check('touch: no :hover rule outside @media (hover: hover)', loose.length === 0, loose.slice(0, 4).join(' | '));
    const d = m.locator('[data-demo=donut]'); await d.scrollIntoViewIfNeeded(); await settle(m, 900);
    const slice = (i) => d.locator('.sg-donut__slice').nth(i), center = () => d.locator('.sg-donut__label').textContent();
    const tapSlice = async (i) => { const pt = await slice(i).evaluate((e) => { const r = e.getBoundingClientRect(); let best = null; for (let y = r.top + 2; y < r.bottom - 2; y += 3) for (let x = r.left + 2; x < r.right - 2; x += 3) if (document.elementFromPoint(x, y) === e) { const dd = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2); if (!best || dd < best.d) best = { x, y, d: dd }; } return best; }); await m.touchscreen.tap(pt.x, pt.y); await m.waitForTimeout(350); };   // fixed: read 350 ms after the finger lifts, as the suite had it: that the selection stays is what is checked
    const rest = await center(), names = await d.locator('.sg-donut__name').allTextContents();
    await test.step('taps', async () => {
      await tapSlice(1); const c1 = await center();
      await tapSlice(3); const c2 = await center();
      await tapSlice(3); const c3 = await center();
      check('donut (touch): a tap selects a slice and it stays after the finger lifts; another tap moves it; the same tap clears it', c1 === names[1] && c2 === names[3] && c3 === rest, `${c1} → ${c2} → ${c3}`);
    });
    await test.step('a tap outside', async () => {
      await tapSlice(0); await m.touchscreen.tap(20, 200); await m.waitForTimeout(350);   // fixed, as the taps above
      check('donut (touch): tapping outside the chart clears the selection', (await center()) === rest);
    });
  });

  test('table', async ({ newPage }) => {
    const m = await newPage(phone);
    await go(m, 'table');
    const row = m.locator('[data-demo=table-basic] tbody tr').nth(1); await row.scrollIntoViewIfNeeded(); await row.locator('th').tap(); await settle(m, 300);
    const rowBg = await row.locator('td').first().evaluate((e) => getComputedStyle(e).getPropertyValue('--_row-bg').trim());
    const bodyBg = await row.locator('td').first().evaluate((e) => getComputedStyle(e.closest('.sg-table')).getPropertyValue('--_row-bg').trim());
    check('table (touch): a tapped row keeps no hover tint', rowBg === bodyBg, `${rowBg} vs ${bodyBg}`);
    /* with no hover to bring them out, the sort arrows show at rest: which columns sort is seen before a tap */
    const arrows = await m.locator('[data-demo=table-basic] .sg-table__sort:not([data-dir])').evaluateAll((ss) => ss.map((e) => +getComputedStyle(e).opacity));
    check('table (touch): the sort arrows of unsorted columns show at rest', arrows.length >= 2 && arrows.every((o) => o === 1), arrows.join(','));
  });

  /* a phone-width banner puts its button below the text (the narrow rule used to have no container to measure, so the
     button stayed beside the text and squeezed it into a column) */
  test('banner', async ({ newPage }) => {
    const m = await newPage(phone);
    await go(m, 'feedback');
    const nb = await m.locator('.docs__page .sg-banner--danger').evaluate((e) => { const t = e.querySelector('.sg-banner__text').getBoundingClientRect(), a = e.querySelector('.sg-banner__actions').getBoundingClientRect(); return { below: a.top - t.bottom, left: a.left - t.left, textW: t.width, mainW: e.querySelector('.sg-banner__main').getBoundingClientRect().width }; });
    check('banner (phone): the button goes below the text, which keeps the full width', nb.below >= 6 && Math.abs(nb.left) < 1 && nb.textW >= nb.mainW - 1, JSON.stringify(nb));
  });
});
/* the last check, that no page of any test logged an error, is line-reporter.mjs's: it adds up every test's */
