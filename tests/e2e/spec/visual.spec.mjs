// Visual baselines (#38): the surfaces whose defects reached the owner before any test caught them (the docs header,
// the display settings and the overlays), and one of each kind of dense content (a table, a date and time, a
// conversation, a chart, a form: #817), captured settled and compared with PNGs kept in the repository.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/visual.spec.mjs (E2E_VISUAL=1 to compare); the baselines are
// made and checked in the CI image by scripts/visual-baselines.sh [--compare].
// covers: css, foundation, navigation, overlays, controls, selection, data   (categories, for `pnpm e2e:changed`; css = any stylesheet)
// components: Glass, IconButton, Button, Popover, Menu, MenuItem, MenuRadioGroup, Dialog, Sheet, ActionSheet, Drawer, Toaster, useToast, Sidebar, SegmentedControl, Switch, List, ListItem, ListSection, MenuSeparator, Select, TextField, ChoiceList, Text, Stack, DataTable, DateTimePicker, Message, Prose, BarChart, NumberField, Checkbox   (for `pnpm e2e:affected`: exports this spec finds by role or text, or that its pictures show)
//
// One set of baselines: Chromium in the image CI runs in (mcr.microsoft.com/playwright:v1.65.1-noble, linux/amd64),
// under tests/e2e/spec/__screenshots__/linux-chromium/ (playwright.config.mjs). Other machines draw text and glass
// a little differently, so the comparison runs only where E2E_VISUAL=1 says it is that image (CI's e2e job and the
// updater set it): elsewhere the spec prints one SKIP and passes. Set, a machine that is not that image (another
// system, architecture, engine or Playwright) fails, and so does one with snapshots ignored. The last test passes only
// when every case listed here matched its baseline, and the folder holds a baseline for each case and nothing else. A
// run never writes a baseline (updateSnapshots 'none'): a missing baseline fails, both times run.mjs runs the spec,
// and stays missing; only the updater writes them (--update-snapshots=changed).
//
// The cases are listed here, each named for its surface, state, width, language and theme (the PNG's name). Their
// gallery routes are checked against the router's (ALL_PAGES); E2E_PAGES, E2E_LANG and Q change none of them: the
// language and the theme are in each case's URL, and checked on the page before the capture. Each case is a test
// with a page of its own, 900 px high at one device pixel per CSS pixel, used with a mouse. It is captured settled:
// the route and the open state shown, the fonts loaded, the pointer gone from the page and no glass lit by it
// ([data-sg-lit], core/light.ts), nothing moving (pw.quiet), then with animations stopped and the caret hidden.
// Motion stays as the reader has it: these are the states the motion comes to rest in.
//
// What a crop shows: the element by default; an anchored panel with its trigger, the smallest box around both (a panel
// that moved off its anchor changes the picture), so that no table cell or heading of the page comes into it; the
// modal dialog once with the whole window, scrim included, and the header once over a scrolled page. Behind an overlay
// and the scrolled header stands a pattern in place of the page (`stage`), so that the page's words do not come through
// the glass. The header's inset from the window's edges and the drawer's end edge are measured as well.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { cpus } from 'node:os';
import { dirname, join } from 'node:path';
import { test, expect, check, skip, engine, pw, hook } from '../fixtures.mjs';
import { ALL_PAGES } from '../pages.mjs';

const ENABLED = process.env.E2E_VISUAL === '1';
/* the image the baselines were made in */
const IMAGE = { platform: 'linux', arch: 'x64', engine: 'chromium', playwright: '1.65.1' };
const HERE = { platform: process.platform, arch: process.arch, engine, playwright: createRequire(import.meta.url)('@playwright/test/package.json').version };
const H = 900;

/* ---- the cases ---- */
const THEMES = { light: { mode: 'light' }, dark: { mode: 'dark' }, 'light-hc': { mode: 'light', hc: 1 }, 'dark-hc': { mode: 'dark', hc: 1 } };
const cell = (surface, width, lang, theme, rt = false) => ({ name: `${surface}-${width}-${lang}-${theme}${rt ? '-rt' : ''}`, surface, width, lang, theme, rt });
const CASES = [
  /* the header on a page with sections (its contents button): 900/901 is where the menu gives way to the documents'
     links, 1515/1516 where the contents button gives way to the rail (docs.css) */
  ...[390, 900, 901, 1280, 1515, 1516].map((w) => cell('header', w, 'ko', 'light')),
  ...[390, 1280].map((w) => cell('header', w, 'ko', 'dark')),
  ...[901, 1280].map((w) => cell('header', w, 'en', 'light')),
  cell('header-scrolled', 1280, 'ko', 'light'),
  /* the site's display settings (a popover at every width), and the Showcase's own settings sheet */
  ...[390, 1280].flatMap((w) => ['light', 'dark'].map((th) => cell('settings-popover', w, 'ko', th))),
  cell('settings-popover', 1280, 'ko', 'dark-hc'),
  cell('settings-popover', 1280, 'ko', 'light', true),
  cell('showcase-settings-sheet', 390, 'ko', 'light-hc'),
  /* the Overlays page */
  cell('overlay-dialog-viewport', 1280, 'ko', 'light'),
  ...['sheet', 'popover', 'menu', 'drawer-end', 'action-sheet', 'toast'].map((o) => cell(`overlay-${o}`, 1280, 'ko', 'light')),
  ...['dialog', 'sheet', 'popover', 'menu', 'drawer-end'].map((o) => cell(`overlay-${o}`, 1280, 'ko', 'dark')),
  ...['sheet', 'popover', 'menu', 'action-sheet'].map((o) => cell(`overlay-${o}`, 390, 'ko', 'light')),
  /* what a check of roles or places cannot see (#817): a frozen column over scrolled cells and the tint of chosen rows,
     a filled date and time open, a conversation of every kind of message, a chart's series over one another, and the
     states of fields */
  ...['table', 'datetime', 'chart', 'fields'].flatMap((o) => ['light', 'dark'].map((th) => cell(`data-${o}`, 1280, 'ko', th))),
  cell('data-conversation', 1280, 'ko', 'light'),
  ...['table', 'conversation'].map((o) => cell(`data-${o}`, 390, 'ko', 'light')),
];
const DATA = { 'data-table': 'lab', 'data-fields': 'lab', 'data-datetime': 'lab', 'data-chart': 'charts', 'data-conversation': 'conversation' };
const ROUTE = (surface) => DATA[surface] ?? (surface.startsWith('header') || surface === 'settings-popover' ? 'table' : surface.startsWith('showcase') ? 'showcase' : 'overlays');

/* ---- settling ---- */
/* the page's address: the language and the settings before the hash, nothing else of the run's */
const url = (c) => {
  const q = new URLSearchParams({ lang: c.lang, ...THEMES[c.theme], ...(c.rt ? { rt: 1 } : {}) });
  return `${pw.GALLERY}/?${q}#/${ROUTE(c.surface)}`;
};
/* the pointer leaves the page: the light engine puts the glass out when the pointer leaves the document
   (core/light.ts, pointerleave). The mouse rests at the window's corner, clear of every control */
const park = async (p) => {
  await p.mouse.move(0, 0);
  await p.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse', clientX: -1, clientY: -1 })));
};
/* a sheet is a layer that moves (`will-change`), and may keep the text it drew on the way, a fraction of a pixel off, once
   it has come to rest: at 390 px its words came out in two or three ways from run to run. Without the hint for two
   frames, it is drawn anew where it stands */
const redraw = async (p) => {
  const off = await p.addStyleTag({ content: '.sg-sheet, .sg-sheet * { will-change: auto !important; }' });
  await p.evaluate(async (e) => { const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); await frames(); e.remove(); await frames(); }, off);
};
const settle = async (p, c) => {
  await p.evaluate(() => document.fonts.ready);
  await park(p);
  check(`${c.name}: no glass lit by the pointer`, await pw.until(p, () => !document.querySelector('[data-sg-lit]'), undefined, { max: 5000 }));
  expect(await pw.quiet(p, { max: 8000 }), `${c.name}: the page settles`).toBe(true);
  if (await p.locator('.sg-sheet').count()) await redraw(p);
};
/* the smallest box around both rectangles, inside the window */
const union = async (p, ...locs) => {
  const rs = await Promise.all(locs.map((l) => l.boundingBox()));
  const vw = p.viewportSize().width;
  const x0 = Math.max(0, Math.floor(Math.min(...rs.map((r) => r.x)))), y0 = Math.max(0, Math.floor(Math.min(...rs.map((r) => r.y))));
  const x1 = Math.min(vw, Math.ceil(Math.max(...rs.map((r) => r.x + r.width)))), y1 = Math.min(H, Math.ceil(Math.max(...rs.map((r) => r.y + r.height))));
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
};
/* what stands behind an overlay: glass shows it, blurred, and the page's words and their lengths would come into every
   picture, so that editing a demo changed the menu's baseline. The page is hidden and a pattern of bars is painted in
   its place, with edges and a colour for the blur to show. `el` stays: seen, when it is part of the picture (an
   anchored panel's trigger; the pattern then starts at it, to the pixel, so that a trigger moved along by the words
   beside it has the same bars around it), or there to be pressed and not seen. The overlays are outside #root and stay as they are.
   Called before the overlay opens, so that it comes in over the pattern */
const stage = async (p, el, seen) => {
  const at = seen ? await el.boundingBox() : { x: 0, y: 0 };
  await el.evaluate((e) => e.setAttribute('data-visual-keep', ''));
  await p.addStyleTag({ content: `
    #root > .sg-root *:not([data-visual-keep], [data-visual-keep] *) { visibility: hidden !important; }
    #root > .sg-root [data-visual-keep] { visibility: visible; }
    ${seen ? '' : '#root > .sg-root [data-visual-keep] { opacity: 0 !important; }'}
    #root > .sg-root { background-image: linear-gradient(90deg, rgb(0 110 230 / .55) 56px, transparent 0), linear-gradient(rgb(128 128 128 / .6) 10px, transparent 0) !important;
      background-size: 176px 100%, 100% 32px !important; background-attachment: fixed !important; background-position: ${Math.round(at.x)}px 0, 0 ${Math.round(at.y)}px !important; }` });
  expect(await pw.quiet(p), 'the page settles over the pattern').toBe(true);
};
/* a trigger scrolled to the middle of the window (the page behind a panel is the same every time), then pressed, over
   the pattern; `seen`: it is in the picture with its panel */
const press = async (p, trigger, seen = false) => {
  await trigger.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  expect(await pw.quiet(p), 'the page settles before the press').toBe(true);
  await stage(p, trigger, seen);
  await trigger.click();
};
/* the bars repeat, so a panel in the wrong place may have the same picture: its place in the window is measured. In the
   middle across; down, in the middle, 12 px off the window's foot, or for a toast 8 px under the docs header's 64 */
const PLACES = { middle: (r) => H / 2 - (r.y + r.height / 2), foot: (r) => H - 12 - (r.y + r.height), 'under the header': (r) => r.y - 72 };
const stands = async (c, panel, place) => {
  const r = await panel.boundingBox();
  check(`${c.name}: in the middle across, and down: ${place}`, Math.abs(c.width / 2 - (r.x + r.width / 2)) < 1 && Math.abs(PLACES[place](r)) < 1, JSON.stringify(r));
};
const COMPARED = () => join(test.info().project.outputDir, '.visual-compared');
const IGNORED = 'E2E_VISUAL=1, but snapshots are ignored (ignoreSnapshots): nothing would be compared';
const shoot = async (target, c, options = {}) => {
  if (test.info().project.ignoreSnapshots) throw new Error(IGNORED);
  /* no baseline: Playwright fails without taking the picture (updateSnapshots 'none'), so take it here, as the
     comparison would have (playwright.config.mjs), for run.mjs to keep in failures/: what to look at before committing
     one made by the updater */
  if (!existsSync(test.info().snapshotPath(`${c.name}.png`, { kind: 'screenshot' }))) {
    await target.screenshot({ path: test.info().outputPath(`${c.name}-actual.png`), animations: 'disabled', caret: 'hide', scale: 'css', ...options });
  }
  await expect(target).toHaveScreenshot(`${c.name}.png`, { timeout: 30_000, ...options });
  /* counted once it matched: the last test wants every case */
  mkdirSync(COMPARED(), { recursive: true });
  writeFileSync(join(COMPARED(), c.name), '');
};

/* ---- each surface: open it, check where it is, capture it ---- */
/* a demo on the page, to find its openers in by role and hook (#39) */
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
/* a demo in the middle of the window, once it is there and still */
const centred = async (p, box) => {
  await box.evaluate((e) => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  expect(await pw.quiet(p), 'the page settles').toBe(true);
  return box;
};
const SURFACE = {
  async header(p, c) {
    const bar = p.locator('.site-head__bar');
    const r = await bar.boundingBox();
    check(`${c.name}: the bar sits 12 px inside the window`, Math.abs(r.x - 12) < 0.5 && Math.abs(r.y - 12) < 0.5 && Math.abs(c.width - 12 - (r.x + r.width)) < 0.5, JSON.stringify(r));
    const s = await p.evaluate(() => ({
      menu: !!document.querySelector('.site-head__menu')?.getClientRects().length,
      links: !!document.querySelector('.site-head__nav')?.getClientRects().length,
      contents: !!document.querySelector('#docs-contents-head .docs__contents-btn'),
      rail: !!document.querySelector('.docs__toc')?.getClientRects().length,
    }));
    check(`${c.name}: ${c.width <= 900 ? 'the menu, not the documents\' links' : 'the documents\' links, not the menu'}`, s.menu === c.width <= 900 && s.links === c.width > 900, JSON.stringify(s));
    check(`${c.name}: ${c.width >= 1516 ? 'the rail, not the contents button' : 'the contents button, not the rail'}`, s.contents === c.width < 1516 && s.rail === c.width >= 1516, JSON.stringify(s));
    await shoot(p.locator('.site-head'), c);
  },
  async 'header-scrolled'(p, c) {
    await p.evaluate(() => scrollTo({ top: 520, behavior: 'instant' }));
    await stage(p, p.locator('.site-head'), true);
    await settle(p, c);
    check(`${c.name}: scrolled 520 px`, (await p.evaluate(() => scrollY)) === 520);
    return SURFACE.header(p, c);
  },
  async 'settings-popover'(p, c) {
    const btn = p.locator('.docs__settings-btn');
    await stage(p, btn, true);
    await btn.click();
    const panel = p.locator('.sg-popover');
    await expect(panel).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await settle(p, c);
    await shoot(p, c, { clip: await union(p, btn, panel) });
  },
  async 'showcase-settings-sheet'(p, c) {
    await press(p, hook(p.locator('.docs__page .sg-appbar'), 'button', 'settings'));
    const sheet = hook(p, 'dialog', 'settings-sheet');
    await expect(sheet).toBeVisible();
    await settle(p, c);
    await stands(c, sheet, 'foot');
    await shoot(sheet, c);
  },
  async 'overlay-menu'(p, c) {
    const btn = p.locator('#demo-menu-popover button[aria-haspopup="menu"]');
    await press(p, btn, true);
    const panel = p.getByRole('menu');
    await expect(panel).toBeVisible();
    await settle(p, c);
    await shoot(p, c, { clip: await union(p, btn, panel) });
  },
  async 'overlay-popover'(p, c) {
    const btn = p.locator('#demo-menu-popover button[aria-haspopup="dialog"]');
    await press(p, btn, true);
    const panel = p.locator('.sg-popover');
    await expect(panel).toBeVisible();
    await settle(p, c);
    await shoot(p, c, { clip: await union(p, btn, panel) });
  },
  async 'overlay-dialog'(p, c, whole = false) {
    await press(p, hook(demo(p, 'dialogs-sheets'), 'button', 'delete-place'));
    const panel = p.getByRole('alertdialog');
    await expect(panel).toBeVisible();
    await settle(p, c);
    await stands(c, panel, 'middle');
    await shoot(whole ? p : panel, c);
  },
  'overlay-dialog-viewport': (p, c) => SURFACE['overlay-dialog'](p, c, true),
  async 'overlay-sheet'(p, c) {
    await press(p, hook(demo(p, 'dialogs-sheets'), 'button', 'edit-place'));
    const panel = hook(p, 'dialog', 'edit-place-sheet');
    await expect(panel).toBeVisible();
    await settle(p, c);
    await stands(c, panel, c.width < 600 ? 'foot' : 'middle');
    await shoot(panel, c);
  },
  async 'overlay-action-sheet'(p, c) {
    await press(p, hook(demo(p, 'dialogs-sheets'), 'button', 'share-options'));
    const panel = p.locator('.sg-actionsheet');
    await expect(panel).toBeVisible();
    await settle(p, c);
    await stands(c, panel, c.width < 900 ? 'foot' : 'middle');
    await shoot(panel, c);
  },
  async 'overlay-drawer-end'(p, c) {
    await press(p, hook(demo(p, 'drawer'), 'button', 'open-filters'));
    const panel = hook(p, 'dialog', 'filters');
    await expect(panel).toBeVisible();
    await settle(p, c);
    /* the end drawer stands on the window's end edge, 12 px in, as its wrap pads it (overlays.css) */
    const r = await panel.boundingBox();
    check(`${c.name}: its end edge 12 px from the window's`, Math.abs(c.width - 12 - (r.x + r.width)) < 0.5 && Math.abs(r.y - 12) < 0.5, JSON.stringify(r));
    await shoot(panel, c);
  },
  async 'overlay-toast'(p, c) {
    await press(p, hook(demo(p, 'context-menu-toast'), 'button', 'toast'));
    const toast = p.locator('.sg-toast');
    await expect(toast).toBeVisible();
    /* focus in the toast holds its timer: it stays for as long as the capture takes */
    const close = toast.locator('.sg-toast__close');
    await close.focus();
    check(`${c.name}: the dismiss button holds the focus`, await close.evaluate((e) => document.activeElement === e));
    await settle(p, c);
    check(`${c.name}: still focused once settled`, await close.evaluate((e) => document.activeElement === e));
    await stands(c, toast, 'under the header');
    await shoot(toast, c);
  },
  async 'data-table'(p, c) {
    const box = await centred(p, demo(p, 'fixed-table'));
    /* scrolled, so that the frozen column has cells under it: as far as the table goes, up to 120 px */
    const at = await box.locator('table').evaluate((t) => { let e = t; while (e && e.scrollWidth <= e.clientWidth) e = e.parentElement; if (e) e.scrollTo({ left: 120, behavior: 'instant' }); return e?.scrollLeft ?? 0; });
    check(`${c.name}: ${c.width < 600 ? 'scrolled under its frozen column' : 'it fits'}, two rows chosen`, (at > 0) === c.width < 600 && (await box.locator('tbody tr[aria-selected="true"]').count()) === 2, `scrolled ${at}`);
    await settle(p, c);
    await shoot(box, c);
  },
  async 'data-fields'(p, c) {
    const box = await centred(p, demo(p, 'fixed-form')), field = hook(box, 'textbox', 'filled');
    await field.focus();
    await settle(p, c);
    check(`${c.name}: a field holds the focus, two are refused, three disabled`, (await field.evaluate((e) => document.activeElement === e))
      && (await box.locator('[aria-invalid="true"]').count()) === 2 && (await box.locator(':disabled').count()) === 3, JSON.stringify([await box.locator('[aria-invalid="true"]').count(), await box.locator(':disabled').count()]));
    await shoot(box, c);
  },
  async 'data-datetime'(p, c) {
    /* the panel is glass, and shows what is behind it, blurred: it opens over its demo's own empty card, so that a change
       elsewhere on the page does not come through */
    const box = await centred(p, demo(p, 'fixed-datetime')), btn = hook(box, 'button', 'filled');
    await btn.click();
    const panel = p.getByRole('dialog');
    await expect(panel).toBeVisible();
    await settle(p, c);
    const [d, b, r] = await Promise.all([box, btn, panel].map((l) => l.boundingBox()));
    check(`${c.name}: the panel is under its field, over the empty card alone`, r.y >= b.y + b.height && r.x >= d.x && r.x + r.width <= d.x + d.width && r.y + r.height <= d.y + d.height, JSON.stringify({ card: d, field: b, panel: r }));
    await shoot(p, c, { clip: await union(p, btn, panel) });
  },
  async 'data-chart'(p, c) {
    const box = await centred(p, demo(p, 'bar'));
    await settle(p, c);
    await shoot(box, c);
  },
  async 'data-conversation'(p, c) {
    const box = await centred(p, demo(p, 'messages'));
    await settle(p, c);
    await shoot(box, c);
  },
};

if (!ENABLED) {
  test('visual baselines', () => skip('visual baselines', 'compared only in the CI image (E2E_VISUAL=1)'));
} else if (Object.keys(IMAGE).some((k) => IMAGE[k] !== HERE[k])) {
  test('visual baselines', () => {
    throw new Error(`E2E_VISUAL=1, but this is not the image the baselines come from: ${Object.keys(IMAGE).filter((k) => IMAGE[k] !== HERE[k]).map((k) => `${k} ${HERE[k]}, not ${IMAGE[k]}`).join('; ')} (scripts/visual-baselines.sh runs it)`);
  });
} else {
  const unknown = [...new Set(CASES.map((c) => ROUTE(c.surface)))].filter((r) => !ALL_PAGES.includes(r));
  if (unknown.length) throw new Error(`visual baselines: routes apps/docs/src/routes.ts does not have: ${unknown.join(', ')}`);
  for (const c of CASES) {
    test(c.name, async ({ newPage }) => {
      const p = await newPage({ viewport: { width: c.width, height: H }, deviceScaleFactor: 1, hasTouch: false, isMobile: false, locale: c.lang === 'en' ? 'en-US' : 'ko-KR' });
      /* one day for every picture that has a date in it: a calendar marks today */
      if (DATA[c.surface]) await p.clock.setFixedTime(new Date('2026-12-15T10:00:00'));
      await p.goto(url(c));
      const route = ROUTE(c.surface);
      await expect(p.locator(`.docs__nav a[aria-current="page"][href="#/${route}"]`)).toBeAttached();
      await expect(p.locator('main .docs__page > *').first()).toBeVisible();
      /* the language and the theme the URL asked for */
      const got = await p.evaluate(() => { const r = document.querySelector('#root > .sg-root'); return { lang: document.documentElement.lang, theme: r?.getAttribute('data-sg-theme'), rt: !!r?.classList.contains('sg-reduce-transparency') }; });
      expect(got, `${c.name}: the page's language and theme`).toEqual({ lang: c.lang, theme: c.theme, rt: c.rt });
      await settle(p, c);
      await SURFACE[c.surface](p, c);
    });
  }
  /* a run with E2E_VISUAL=1 passes only when every case matched (none filtered, skipped or failed), and the folder
     holds a baseline for each case and nothing else (a case taken away takes its baseline with it) */
  /* the runner's CPU, printed with the verdict: CI's runners differ in it, and with it in how they antialias text */
  const runner = () => {
    let flags = null;
    try { flags = /^flags\s*:(.*)$/m.exec(readFileSync('/proc/cpuinfo', 'utf8'))?.[1].trim().split(/\s+/) ?? null; } catch { /* not Linux */ }
    const ext = flags ? ['avx2', 'avx512f'].map((f) => `${f} ${flags.includes(f) ? 'yes' : 'no'}`).join(', ') : 'flags unknown';
    return `${cpus()[0]?.model?.trim() || 'CPU unknown'}; ${ext}`;
  };
  test('visual baselines: every case compared', () => {
    if (test.info().project.ignoreSnapshots) throw new Error(IGNORED);
    const names = CASES.map((c) => c.name).sort();
    let done = [];
    try { done = readdirSync(COMPARED()); } catch { /* none */ }
    const diff = (a, b) => a.filter((x) => !b.includes(x));
    const left = diff(names, done), extra = diff(done, names);
    check('visual baselines: every case matched its baseline', !left.length && !extra.length, `${done.length} of ${names.length} (${runner()})${left.length ? `; not matched: ${left.join(', ')}` : ''}${extra.length ? `; not a case: ${extra.join(', ')}` : ''}`);
    const dir = dirname(test.info().snapshotPath(`${names[0]}.png`, { kind: 'screenshot' }));
    const files = readdirSync(dir).filter((f) => f !== '.DS_Store');
    const orphans = files.filter((f) => !f.endsWith('.png') || !names.includes(f.slice(0, -4))), missing = names.filter((n) => !files.includes(`${n}.png`));
    check(`visual baselines: ${dir.split('/').slice(-3).join('/')} holds one baseline per case`, !orphans.length && !missing.length, `${orphans.length ? `not a case: ${orphans.join(', ')}` : ''}${orphans.length && missing.length ? '; ' : ''}${missing.length ? `missing: ${missing.join(', ')}` : ''}`);
  });
}
