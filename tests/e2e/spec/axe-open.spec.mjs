// The axe scan with each popup and expander open: on every gallery page, every control that says it opens something
// (aria-haspopup, aria-expanded="false", a combobox), and every plain button that opens an overlay (PLAIN, by the
// demos' hooks), is opened in turn, the page scanned as it then stands, and the control closed again. Every element axe
// reports that it does not report at rest is a finding, except those the rules EXEMPT passes over (axe.mjs) and those
// KNOWN names, each with its issue. spec/axe.spec.mjs opens one overlay of each kind, in both themes, on every run; this
// one is long, so it runs only when asked for by name: in the nightly axe run (nightly-axe.yml, #817), in Chromium, in
// the light theme and in dark high contrast.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/axe-open.spec.mjs; or by hand against a served docs build, one page:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/axe-open -g 'overlays, light'
//
// Read before opening: a control is known by its place among the page's openers, so the list is read once, at rest, and
// one that appears inside an open panel is not walked (a submenu, a picker in a sheet). Every opener must open, and be
// open still when the scan has ended; one that does not on purpose is named in INERT. EXPECTED names each opener there
// is, by its demo and its hook (or its place there), with the panel it opens: one lost to this walk (an attribute gone),
// or that opens something else, fails it. AXE_NAMES=1 prints what each page has, as EXPECTED holds it.
// A new plain button that opens an overlay says nothing a walk could find it by: it goes into PLAIN with its demo.
// With no `covers:` line, no change picks it (tests/e2e/changed.mjs, affected.mjs).
import { test, check, withQ, pw } from '../fixtures.mjs';
import { ALL_PAGES, PAGES } from '../pages.mjs';
import { scan, still } from '../axe.mjs';

const THEMES = [['light', ''], ['dark high contrast', 'mode=dark&hc=1']], BOTH = THEMES.map(([t]) => t);
/* findings with an issue of their own, passed over until it is closed: remove the entry with the fix. Each is one
   element of one rule, with one opener of one page open: the one `el` matches in the opener (':scope' is the opener) or
   in the panel it opened, the `i`-th there (from 0) where it matches several. `kin`: the elements axe relates to it
   (tag and classes, as scan gives them), none when left out; the same element with another beside it is a finding. One
   that is not seen is printed, so none outlives its fix */
const KNOWN = [
  /* an open Select's value text is 4.44:1 on its tint in the light theme, in a list row (inline) */
  ...['distance-unit', 'map-downloads'].map((c) => ({ rule: 'color-contrast', page: 'selection', themes: ['light'], opener: `demo-select/${c}`, el: '.sg-select__value > span:not(.sg-select__placeholder)', in: 'opener', kin: ['button.sg-select.sg-select--inline', 'ul.sg-list'], issue: '#789, R-481' })),
  /* a Select's list long enough to scroll: the box that scrolls is inside the listbox, not the listbox its button controls,
     which axe would pass over. The arrow keys do bring every option into view */
  { rule: 'scrollable-region-focusable', page: 'selection', themes: BOTH, opener: 'demo-select/region', el: ':scope > [data-sg-content]', in: 'panel', issue: '#858' },
  { rule: 'scrollable-region-focusable', page: 'lab', themes: BOTH, opener: '-/long', el: ':scope > [data-sg-content]', in: 'panel', issue: '#858' },
  /* a tree's open branch is named by its own row, and axe compares the name with the rows nested in it as well; the
     branches open at rest have it too */
  { rule: 'label-content-name-mismatch', page: 'type', themes: BOTH, opener: 'treeview/generated', el: ':scope', in: 'opener', issue: '#858' },
  /* the deploy log in its drawer scrolls, and nothing in it takes the focus */
  { rule: 'scrollable-region-focusable', page: 'overlays', themes: BOTH, opener: '[data-case="open-logs"]', el: '.console__log', in: 'panel', issue: '#858' },
  /* a place's name in its popover is an h4 that skips a level */
  { rule: 'heading-order', page: 'showcase', themes: BOTH, opener: '[data-case="about-0"]', el: 'h4', in: 'panel', kin: ['h2.sg-list-section__header'], issue: '#858' },
  /* A2UI's own examples, drawn as an agent sent them: a surface that starts at h4 or h5 under the sheet's title, icon
     buttons and a slider with no name, a checkbox with an empty label */
  ...[['child-list-template', 'h4.sg-text.sg-text--title-3'], ['coffee-order', 'h5.sg-text.sg-text--headline'], ['live-invitation-builder', 'h4.sg-text.sg-text--title-3'], ['markdown-text', 'h4.sg-text.sg-text--title-3'],
    ['shipping-status', 'h4.sg-text.sg-text--title-3'], ['software-purchase', 'h4.sg-text.sg-text--title-3'], ['step-counter', 'h5.sg-text.sg-text--headline'], ['workout-summary', 'h4.sg-text.sg-text--title-3']].map(([slug, el]) => ({ rule: 'heading-order', slug, el, kin: [slug === 'live-invitation-builder' ? 'h2.sg-text.sg-text--title-1' : 'h2.sg-sheet__title'] })),
    ...Array.from({ length: 3 }, (_, i) => ({ rule: 'button-name', slug: 'music-player', el: 'button.sg-button--tinted', i })), { rule: 'aria-input-field-name', slug: 'music-player', el: 'div.sg-slider' }, { rule: 'label', slug: 'task-card', el: 'input.sg-check__input', kin: ['label.sg-check'] },
  ].map(({ slug, ...x }) => (slug ? { ...x, page: 'a2ui', themes: BOTH, opener: `.a2ui-thumb__open ${slug}`, in: 'panel', issue: '#858' } : x));
/* openers that open nothing, on purpose: `page`, `opener` and why */
const INERT = [
];
/* a page whose tabs each hold openers of their own: it is walked once as it opens, then once with each of these chosen */
const VIEWS = { dashboard: ['orders-tab', 'products-tab'], evaluation: ['compare-tab', 'models-tab'] };
/* plain buttons, with no attribute to find them by: the overlay each opens (`shows`), by its hook. One of a set that is
   the same component with other words stands for it; `every`: each, as each opens other content. `width` where only a
   narrow window has the button; `button`: 'right' for a context menu */
const PLAIN = [
  { page: 'overlays', sel: '[data-case="delete-place"]', shows: '[role="alertdialog"]' },
  { page: 'overlays', sel: '[data-case="share-options"]', shows: '.sg-actionsheet' },
  { page: 'overlays', sel: '[data-case="edit-place"]', shows: '.sg-sheet' },
  { page: 'overlays', sel: '[data-case="open-filters"]', shows: '.sg-drawer' },
  { page: 'overlays', sel: '[data-case="open-menu"]', shows: '.sg-drawer' },
  { page: 'overlays', sel: '[data-case="open-detail"]', shows: '.sg-drawer' },
  { page: 'overlays', sel: '[data-case="open-console"]', shows: '.sg-drawer' },
  { page: 'overlays', sel: '[data-case="open-logs"]', shows: '.sg-drawer' },
  { page: 'overlays', sel: '[data-demo="context-menu-toast"] [data-case="photo"]', button: 'right', shows: '.sg-menu' },
  { page: 'overlays', sel: '[data-case="error-toast"]', shows: '.sg-toast' },   /* one that stays until it is dismissed */
  { page: 'lists', sel: '[data-card="photo"] .sg-attachment__main--action', shows: '.sg-media' },
  { page: 'lists', sel: '[data-case="more-people"] button', shows: '.sg-popover' },
  { page: 'display', sel: '[data-demo="media"] [data-case="photo-0"]', shows: '.sg-media' },
  { page: 'charts', sel: '[data-demo="ribbon-chart"] [role="group"][tabindex]', shows: '.sg-popover' },
  { page: 'charts', sel: '[data-demo="ribbon-lanes"] [role="group"][tabindex]', shows: '.sg-popover' },
  { page: 'showcase', sel: '[data-case="settings"]', shows: '.sg-sheet' },
  { page: 'showcase', sel: '[data-case="search"]', shows: '.sg-sheet' },
  { page: 'showcase', sel: '[data-case="more"]', shows: '.sg-menu' },
  { page: 'showcase', sel: '[data-case="about-0"]', shows: '.sg-popover' },
  { page: 'dashboard', view: 'products-tab', sel: '[data-case="product"]', shows: '.sg-sheet' },
  { page: 'evaluation', sel: '[data-case="model"]', shows: '.sg-drawer' },
  { page: 'conversation-example', sel: '[data-usage-button]', width: 390, shows: '.sg-sheet' },
  { page: 'lab', sel: '[data-case="open-dialog"]', shows: '[role="dialog"]' },
  { page: 'a2ui', sel: '.a2ui-thumb__open', every: true, shows: '.a2ui-sheet' },
];
/* the openers of each page (and view), not counting PLAIN's: by demo (or section), in the page's order, each as
   `hook:panel` (`itself`: it opens in its own place), the hook its data-case, or its place among the demo's openers (from 0) where it has none, and the panel
   the first library class, or the role, of what it controls or, controlling nothing, of the overlay it put up */
const EXPECTED = {
  type: {
    'log': '0:itself',
    'diffview': '0:itself 1:itself',
    'diffview-rows': '0:itself',
    'treeview': 'generated:itself',
  },
  selection: {
    'demo-select': 'travel-mode-select:sg-listbox region:sg-listbox 2:sg-listbox distance-unit:sg-listbox map-downloads:sg-listbox sound:sg-listbox',
    'filter-select': 'category:sg-listbox 1:sg-listbox sort:sg-listbox',
    'date': 'birth:sg-calendar__cells birth-wheels:sg-datepicker-panel visit:sg-datepicker-panel weekends:sg-datepicker-panel date-other-locale:sg-datepicker-panel',
    'calendar': '0:sg-calendar__cells 1:sg-calendar__cells',
    'combobox': 'city:listbox 1:listbox owner:listbox 3:listbox',
    'combobox-server': '0:listbox 1:listbox',
    'combobox-multiple': 'cities:listbox 1:listbox 2:listbox 3:listbox',
    'range': '0:sg-datepicker-panel 1:sg-datepicker-panel 2:sg-datepicker-panel',
    'range-calendar': '0:sg-calendar__cells 1:sg-calendar__cells',
    'range-two': '0:sg-calendar__cells 1:sg-calendar__cells',
    'time': 'meet:sg-timepicker-panel hour24:sg-timepicker-panel time-other-locale:sg-timepicker-panel',
    'datetime': 'departure:sg-datetimepicker-panel',
    'datetime-more': 'datetime-bounds:sg-datetimepicker-panel datetime-24h:sg-datetimepicker-panel datetime-other-locale:sg-datetimepicker-panel',
  },
  navigation: {
    'status-bar': 'model:sg-menu',
  },
  lists: {
    'key-value-inspector': '0:itself',
    'attachment': '0:sg-card',
  },
  feedback: {
    'thinking': '0:sg-thinking__panel 1:sg-thinking__panel 2:sg-thinking__panel',
  },
  conversation: {
    'sources': '0:sg-popover 1:sg-popover 2:sg-popover',
    'tool-call': '0:sg-toolcall__panel 1:sg-toolcall__panel 2:sg-toolcall__panel',
    'tool-call-record': '0:sg-toolcall__panel',
    'tool-call-narrow': '0:sg-toolcall__panel 1:sg-toolcall__panel',
    'task-list': '0:sg-toolcall__panel',
    'composer': 'model:sg-menu tools:sg-popover',
  },
  overlays: {
    'menu-popover': 'directions:sg-menu info:sg-popover',
  },
  display: {
    'breadcrumbs': '0:sg-menu 1:sg-menu',
    'accordion': '0:sg-accordion__region 1:sg-accordion__region 2:sg-accordion__region',
    'accordion-single': '0:sg-accordion__region 1:sg-accordion__region 2:sg-accordion__region',
  },
  table: {
    'filterbar': 'category:sg-listbox',
    'table-groups': '0:sg-popover',
    'table-widths': '0:sg-popover 1:sg-popover 2:sg-popover 3:sg-popover 4:sg-popover',
    'table-details': '0:sg-table__detail-cell 1:sg-table__detail-cell 2:sg-table__detail-cell 3:sg-table__detail-cell 4:sg-table__detail-cell 5:sg-table__detail-cell 6:sg-table__detail-cell 7:sg-table__detail-cell',
    'table-children': '0:itself 1:itself 2:itself 3:itself 4:itself 5:itself',
  },
  charts: {
    'ribbon-chart': 'a1_1:sg-popover a1_2:sg-popover b1_1:sg-popover c1_1:sg-popover c2_4:sg-popover c2_out:sg-popover b2_4:sg-popover b2_out:sg-popover a2_4:sg-popover a2_5:sg-popover a2_out:sg-popover d1_1:sg-popover d1_9:sg-popover d2_11:sg-popover d3_13:sg-popover d3_out:sg-popover',
    'ribbon-lanes': 'k1_1:sg-popover k1_2:sg-popover t2_1:sg-popover',
  },
  'dashboard orders-tab': {
    'dashboard': 'status:sg-listbox 1:sg-listbox',
  },
  evaluation: {
    'evaluation': '0:listbox 1:listbox 2:sg-popover',
  },
  'evaluation models-tab': {
    'evaluation': '0:listbox 1:listbox',
  },
  form: {
    'demo-sign-up': '0:sg-listbox 1:sg-datepicker-panel 2:sg-timepicker-panel 3:listbox 4:listbox',
  },
  'conversation-example': {
    'conversation-example': '0:sg-menu',
  },
  workspace: {
    'workspace': '0:sg-toolcall__panel 1:sg-menu',
  },
  lab: {
    '-': 'long:sg-listbox refused:sg-listbox this-month:sg-datepicker-panel 3:sg-listbox 4:sg-listbox 5:sg-listbox 6:sg-listbox 7:sg-listbox 8:sg-datepicker-panel 9:sg-datepicker-panel 10:sg-datepicker-panel 11:sg-timepicker-panel 12:listbox 13:listbox toggle-menu:sg-menu',
    'mixed-scripts': '0:sg-popover',
    'fixed-form': '0:sg-listbox',
    'fixed-datetime': 'filled:sg-datetimepicker-panel',
  },
  a2ui: {
    'a2ui': '0:sg-datepicker-panel 1:sg-timepicker-panel',
    'a2ui-agent': '0:itself 1:sg-popover 2:sg-popover 3:sg-popover',
  },
};
/* E2E_PAGES may name none of the gallery's (the nightly axe run walks the reference): every page then */
const WALKED = PAGES.length ? PAGES : ALL_PAGES;
const OPENERS = ':is([aria-haspopup]:not([aria-haspopup="false"]), [aria-expanded="false"], [role="combobox"]):not(:disabled, [aria-disabled="true"], [inert] *, .usage *)';
const OVERLAY = '.sg-portal > *, [role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"], [role="tooltip"], .sg-toast';

/* SHARD=1/2, 2/2: one theme each, as run.mjs runs them side by side */
const [K, N] = (process.env.SHARD || '1/1').split('/').map(Number);
for (const id of WALKED) for (const view of ['', ...(VIEWS[id] ?? [])]) for (const [theme, own] of THEMES.filter((_, i) => i % N === K - 1)) test(`${id}${view && ` (${view})`}, ${theme}`, async ({ newPage }) => {
  test.setTimeout(20 * 60_000);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  const load = async (width = 1280) => {
    await p.setViewportSize({ width, height: 900 });
    await p.goto('about:blank');
    const s = withQ(own, ['mode', 'hc', 'rt']);
    await p.goto(`${pw.GALLERY}/${s === '?' ? '' : s}#/${id}`);
    await p.waitForFunction(([lang, id]) => document.documentElement.lang === lang && document.querySelector(`.docs__nav a[aria-current="page"][href="#/${id}"]`) && document.querySelector('main .docs__page > *'), [pw.LANG, id], { timeout: 10000 });
    if (view) await p.locator(`main [data-case="${view}"]`).click();
    await pw.quiet(p); await still(p);
    /* what axe reports of the page at rest, marked for the scans to come */
    await scan(p, { rest: true });
  };
  const page = view ? `${id} ${view}` : id, here = (x) => x.page === id && (x.view ?? '') === view;
  /* each opener that shows, marked by its place; known by its demo (or section) and hook, or its place there where it has none */
  const mark = () => p.evaluate((sel) => { const at = {}; return [...document.querySelectorAll(`main ${sel}`)].filter((e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && e.getClientRects().length)
    .map((e, i) => { e.setAttribute('data-e2e-place', i); const demo = e.closest('[data-demo]')?.dataset.demo ?? (e.closest('section')?.id || '-'), n = at[demo] = (at[demo] ?? -1) + 1;
      return `${demo}/${e.dataset.case?.replace(/\s+/g, '_') ?? n}`; }); }, OPENERS);
  await load();
  const names = await mark(), plain = PLAIN.filter(here);
  /* loaded afresh in the middle of the walk: '' when the openers are the ones it began with, in their order, or how not */
  const again = async () => {
    await load();
    const got = await mark(), i = names.findIndex((n, k) => n !== got[k]);
    return got.length === names.length && i < 0 ? '' : `${got.length} openers for ${names.length}${i < 0 ? '' : `; ${got[i] ?? 'none'} where ${names[i]} was`}; the rest not scanned`;
  };
  const found = new Map(), used = new Set(), mine = KNOWN.filter((k) => here(k) && k.themes.includes(theme));
  const expected = Object.entries(EXPECTED[page] ?? {}).flatMap(([demo, list]) => list.split(' ').map((x) => `${demo}/${x}`)), had = names.map(() => 'nothing');
  /* each opener with its panel, against EXPECTED: what is missing, and what is there without a word of it */
  const same = () => {
    const seen = names.map((n, i) => `${n}:${had[i]}`), not = expected.filter((x) => !seen.includes(x)), extra = seen.filter((x) => !expected.includes(x));
    if (process.env.AXE_NAMES) console.log(`  ${page}: ${JSON.stringify(Object.fromEntries(Object.entries(Object.groupBy(seen, (x) => x.slice(0, x.indexOf('/')))).map(([k, v]) => [k, v.map((x) => x.slice(k.length + 1)).join(' ')])))}`);
    if (not.length || extra.length || seen.length !== expected.length) found.set(`the openers are not those of EXPECTED`, `${not.length ? `not there: ${not.join(', ')}` : ''}${extra.length ? ` not listed: ${extra.join(', ')}` : ''}`);
  };
  if (!names.length && !plain.length) { same(); check(`axe, ${page}, ${theme}: it has no popup or expander`, found.size === 0, [...found].map((x) => x.join(', ')).join(' | ')); return; }

  /* what stands open: the control's own word for it with the panel it controls, and every overlay on the page */
  const state = (loc) => loc.evaluate((e, overlay) => {
    const panel = e.getAttribute('aria-controls')?.split(/\s+/).map((i) => document.getElementById(i)).find(Boolean);
    return { expanded: e.getAttribute('aria-expanded'), panel: panel ? panel.checkVisibility({ opacityProperty: true, visibilityProperty: true }) : null,
      overlays: [...document.querySelectorAll(overlay)].filter((x) => x.checkVisibility({ opacityProperty: true, visibilityProperty: true })).length };
  }, OVERLAY);
  const open = (now, was) => (now.expanded === 'true' && was.expanded !== 'true' ? now.panel !== false : now.overlays > was.overlays);
  /* what the opener marked now opened, marked data-e2e-panel="now": the panel it controls, or the overlay it put up
     (the last one that was not there when it was marked) */
  const panelOf = (loc) => loc.evaluate((e, overlay) => {
    document.querySelector('[data-e2e-panel]')?.removeAttribute('data-e2e-panel');
    const shown = (x) => x.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const mine = e.getAttribute('aria-controls')?.split(/\s+/).map((i) => document.getElementById(i)).find((x) => x && shown(x));
    const up = mine ?? [...document.querySelectorAll(overlay)].filter((x) => shown(x) && !window.__overlays.has(x)).at(-1);
    up?.setAttribute('data-e2e-panel', 'now');
    return up ? [...up.classList].find((c) => c.startsWith('sg-')) ?? up.getAttribute('role') ?? up.tagName.toLowerCase() : 'itself';
  }, OVERLAY);
  /* the page as it stands with `name` open: each element once */
  const read = async (name) => {
    const left = mine.filter((k) => k.opener === name);
    for (const x of await scan(p, { known: left })) for (const n of x.nodes) {
      if (n.rest) continue;
      const as = n.known.map((k) => left[k]).filter((k) => n.kin.every((e) => (k.kin ?? []).includes(e)));
      if (as.length) { for (const k of as) used.add(k); continue; }
      found.set(`${x.id} [${x.impact}] with ${name} open: ${n.at}`, `${n.el}${n.related.length ? `, with ${n.related.join(', ')} (${n.kin.join(', ')})` : ''}`);
    }
  };
  const now = (loc) => loc.evaluate((e, overlay) => { window.__overlays = new Set([...document.querySelectorAll(overlay)].filter((x) => x.checkVisibility({ opacityProperty: true, visibilityProperty: true }))); document.querySelector('[data-e2e-opener]')?.removeAttribute('data-e2e-opener'); e.setAttribute('data-e2e-opener', 'now'); }, OVERLAY);

  let opened = 0;
  for (let i = 0; i < names.length; i++) {
    const name = names[i], opener = p.locator(`[data-e2e-place="${i}"]`);
    if (!(await opener.count())) { const not = await again(); if (not) { found.set(`${name}: the page's openers changed`, not); break; } }
    const was = await state(opener), inert = INERT.find((x) => here(x) && x.opener === name);
    await now(opener);
    await opener.scrollIntoViewIfNeeded().catch(() => {});
    /* a table's row says whether it is open, and its button opens it */
    const pressed = await (await opener.evaluate((e) => e.matches('tr')) ? opener.locator('.sg-table__kids') : opener).click({ timeout: 4000 }).then(() => true, () => false);
    if (pressed && await opener.getAttribute('role').catch(() => null) === 'combobox' && !open(await state(opener), was)) await p.keyboard.press('ArrowDown');
    await pw.quiet(p); await still(p);
    const up = pressed && await opener.count() > 0 && open(await state(opener), was);
    if (inert) { if (up) found.set(`${name}: opens, though INERT says it does not`, 'remove its entry'); }
    else if (!up) found.set(`${name}: ${pressed ? 'opened nothing' : 'could not be pressed'}`, 'not scanned open');
    else {
      opened++; had[i] = await panelOf(opener); if (!process.env.AXE_LIST) await read(name);
      if (!open(await state(opener), was)) found.set(`${name}: closed before the scan ended`, 'not scanned open');
    }
    /* closed as a hand would: Escape, or the control again; what neither closes is loaded afresh */
    const back = async () => { const s = await opener.count() ? await state(opener) : null; return !!s && s.expanded === was.expanded && s.overlays === was.overlays; };
    await p.keyboard.press('Escape'); await pw.quiet(p);
    if (!(await back())) { await (await opener.count() && await opener.evaluate((e) => e.matches('tr')) ? opener.locator('.sg-table__kids') : opener).click({ timeout: 2000 }).catch(() => {}); await pw.quiet(p); }
    if (!(await back())) { const not = await again(); if (not) { found.set(`${name}: the page's openers changed after it`, not); break; } }
  }

  let more = 0, all = 0;
  for (const { sel, shows, width = 1280, button = 'left', every } of plain) {
    await load(width);
    const openers = p.locator(`main ${sel}`), n = every ? await openers.count() : 1, panel = p.locator(shows).filter({ visible: true }).first();
    all += n;
    if (!(await openers.count())) { all += every ? 1 : 0; found.set(`${sel}: not on the page`, 'not scanned open'); continue; }
    for (let i = 0; i < n; i++) {
      const opener = openers.nth(i), name = `${sel}${every ? ` ${await opener.getAttribute('data-slug')}` : ''}`;
      if (await panel.isVisible()) { found.set(`${name}: ${shows} was open before it`, 'not scanned'); await load(width); continue; }
      await now(opener);
      const why = await opener.click({ button, timeout: 4000 }).then(() => panel.waitFor({ state: 'visible', timeout: 5000 })).then(() => '', (e) => e.message.split('\n')[0]);
      await pw.quiet(p); await still(p);
      if (why || !(await panel.isVisible())) { found.set(`${name}: did not open ${shows}`, why || 'gone again'); await load(width); continue; }
      more++; await panel.evaluate((e) => { document.querySelector('[data-e2e-panel]')?.removeAttribute('data-e2e-panel'); e.setAttribute('data-e2e-panel', 'now'); }); await read(name);
      if (!(await panel.isVisible())) found.set(`${name}: ${shows} closed before the scan ended`, 'not scanned open');
      await p.keyboard.press('Escape');
      if (!(await panel.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false))) await load(width);
    }
  }
  for (const k of mine) if (!used.has(k)) console.log(`  known (${k.issue}: ${k.rule} on ${k.el} with ${k.opener}) but not seen: remove its entry`);
  const inert = INERT.filter(here).length;
  same();
  check(`axe, ${page}, ${theme}: no violation with any popup or expander open (${opened} of ${names.length} openers${inert ? `, ${inert} inert on purpose` : ''}, ${more} of ${all} plain buttons)`,
    found.size === 0 && opened === names.length - inert && more === all, [...found].map(([k, v]) => `${k}: ${v}`).join(' | '));
});
/* an entry for a page or a theme that is not there would never be looked for */
test('the lists name pages that exist', () => {
  const bad = [...KNOWN, ...INERT, ...PLAIN].filter((x) => !ALL_PAGES.includes(x.page) || (x.themes ?? BOTH).some((t) => !BOTH.includes(t)));
  check('every entry of KNOWN, INERT and PLAIN names a page and a theme there is', bad.length === 0 && Object.keys(EXPECTED).every((x) => ALL_PAGES.includes(x.split(' ')[0])), JSON.stringify(bad));
});
