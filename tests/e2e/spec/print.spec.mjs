// Print (#890; design-language.md, 4. 접근성, 인쇄): what a page of components is on paper.
//   · light tokens whatever is on screen: a dark page, a dark island, the system's dark, high contrast kept as light
//     high contrast; and dark again on screen
//   · glass is a solid light surface with an outline, without blur or shadow; clear glass has the theme's ink
//   · a table shows every row it has drawn and every column inside the page's width, without the room a virtual table
//     keeps for the rows it has not; a chart measured for the screen is scaled to a narrower column
//   · a chart printed as it mounts has its whole data, not a moment of its entrance
//   · a large title whose bar has been scrolled is whole; what is chosen or done keeps its colour
//   · an open dialog, its scrim and an open menu are not printed, the page is
//   · in Chromium, which writes a PDF: a long table goes on over several sheets, and its room for undrawn rows does not
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/print.spec.mjs; or by hand against a served docs build:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/print -g 'dialog'
// covers: css
// components: DataTable, LineChart, BarChart, Sparkline, DonutChart, AppBar, Dialog, Menu, ThemeProvider   (for `pnpm e2e:affected`: exports this suite finds by a class or a role)
import { test, check, skip, withQ, engine, pw, hook } from '../fixtures.mjs';

const THEME = ['mode', 'hc', 'rt'];
const go = async (p, id, mode = 'light') => {
  await p.goto(`${pw.GALLERY}/${withQ(`mode=${mode}`, THEME)}#/${id}`);
  await pw.until(p, () => !!document.querySelector('.docs__page:not(:empty)'), null, { max: 10000 });
  await pw.quiet(p, { max: 3000 });
};
const print = async (p, width = 718) => { await p.emulateMedia({ media: 'print' }); await p.setViewportSize({ width, height: 900 }); await pw.quiet(p, { max: 3000 }); };

test('light on paper, whatever is on screen', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1000, height: 800 }, colorScheme: 'dark' });
  await go(p, 'overview', 'dark');
  await p.evaluate(() => {
    const d = document.createElement('div'); d.id = 'islands';
    d.innerHTML = `<div data-sg-theme="light" id="light"><div data-sg-theme="dark" id="dark"><div class="sg-glass" id="glass" style="width:40px;height:20px"></div><div class="sg-glass sg-glass--clear" id="clear" style="width:40px;height:20px">a</div></div></div>
      <div data-sg-theme="light-hc" id="lighthc"></div><div data-sg-theme="dark-hc" id="darkhc"></div><div data-sg-theme="system" data-sg-mode="system" data-sg-contrast="standard" id="system"></div>`;
    document.body.append(d);
  });
  const read = () => p.evaluate(() => {
    const of = (id) => { const c = getComputedStyle(document.getElementById(id)); return ['--sg-bg', '--sg-bg-elevated', '--sg-label', '--sg-accent', '--sg-separator'].map((k) => c.getPropertyValue(k).trim()).join(' '); };
    const g = getComputedStyle(document.getElementById('glass')), c = getComputedStyle(document.getElementById('clear'));
    return { ...Object.fromEntries(['light', 'dark', 'lighthc', 'darkhc', 'system'].map((id) => [id, of(id)])), shadow: getComputedStyle(document.getElementById('dark')).getPropertyValue('--sg-shadow-md').trim(),
      glass: { blur: g.backdropFilter ?? g.webkitBackdropFilter, outline: g.outlineStyle, bg: g.backgroundColor, box: g.boxShadow }, ink: c.color, label: getComputedStyle(document.getElementById('light')).getPropertyValue('--sg-label').trim() };
  });
  const screen = await read();
  const rgb = (hex) => { const n = hex.replace('#', ''), l = n.length === 3 ? [...n].map((x) => x + x) : n.match(/../g); return `rgb(${l.slice(0, 3).map((x) => parseInt(x, 16)).join(', ')})`; };
  check('on screen a dark island, a dark system and dark high contrast are dark', screen.dark !== screen.light && screen.system === screen.dark && screen.darkhc !== screen.lighthc);
  await p.emulateMedia({ media: 'print', colorScheme: 'dark' });
  const paper = await read();
  check('printed, each has the light tokens', paper.dark === screen.light && paper.system === screen.light && paper.light === screen.light, JSON.stringify([paper.dark, screen.light]));
  check('printed, high contrast stays, in light', paper.darkhc === screen.lighthc && paper.lighthc === screen.lighthc);
  check('printed, no shadow', /^0 0 0 0 (transparent|rgba\(0, 0, 0, 0\))$/.test(paper.shadow), paper.shadow);
  check('printed, glass is solid, with an outline', (paper.glass.blur ?? 'none') === 'none' && paper.glass.outline === 'solid' && !/rgba|\/ 0?\./.test(paper.glass.bg), JSON.stringify(paper.glass));
  check('printed, clear glass has the light ink', paper.ink === rgb(paper.label), `${paper.ink} ${paper.label}`);
  check('printed, glass has no shadow', /^(none|(rgba\(0, 0, 0, 0\) 0px 0px 0px 0px(, )?)+)$/.test(paper.glass.box), paper.glass.box);
  await p.emulateMedia({ media: 'screen', colorScheme: 'dark' });
  check('on screen again, as before', JSON.stringify(await read()) === JSON.stringify(screen));
});

test('tables and charts fit the sheet', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(p, 'table');
  /* scrolled first, so its rows are not the first ones, and those drawn: rows flying past are a placeholder until the
     scroll settles */
  const first = () => p.evaluate(() => [...document.querySelectorAll('.sg-table--virtual')].map((t) => [...t.querySelectorAll('tbody tr:not([aria-hidden])')].find((r) => r.textContent)?.textContent ?? ''));
  const top = await first();
  await p.evaluate(() => document.querySelectorAll('.sg-table--virtual').forEach((t) => { t.scrollTop = 4000; }));
  for (let i = 0; i < 40 && !(await first()).every((x, k) => x && x !== top[k]); i++) await p.waitForTimeout(100);
  const rows = () => p.evaluate(() => [...document.querySelectorAll('.sg-table--virtual')].map((t) => [...t.querySelectorAll('tbody tr')].map((r) => r.textContent).join('|')));
  const before = await rows();
  await print(p, 1280);
  check('a virtual table keeps the rows it has: its height on paper brings no more', before.length > 0 && JSON.stringify(await rows()) === JSON.stringify(before), `${before.map((x) => x.length)} → ${(await rows()).map((x) => x.length)}`);
  await print(p);
  const tables = await p.evaluate(() => [...document.querySelectorAll('.docs__page .sg-table')].map((t) => {
    const page = t.closest('.docs__page').getBoundingClientRect(), table = t.querySelector('table').getBoundingClientRect(), box = t.getBoundingClientRect();
    return { out: Math.round(table.right - page.right), cut: Math.round(table.height - box.height), kept: [...t.querySelectorAll(':scope > table > tbody > tr[aria-hidden]')].filter((r) => !r.childElementCount && r.getBoundingClientRect().height > 0).length,
      sticky: [...t.querySelectorAll(':scope > table > * > tr > *')].filter((c) => getComputedStyle(c).position === 'sticky').length };
  }));
  check('every table is there', tables.length > 5, String(tables.length));
  check('no table is cut in height, holds room for undrawn rows, or keeps a cell stuck', tables.every((t) => t.cut <= 1 && !t.kept && !t.sticky), JSON.stringify(tables));
  check('no table is wider than the page', tables.every((t) => t.out <= 1), JSON.stringify(tables.map((t) => t.out)));
  const q = await newPage({ viewport: { width: 1280, height: 900 } });
  await go(q, 'dashboard');
  await print(q);
  const charts = await q.evaluate(() => [...document.querySelectorAll('.docs__page .sg-chart svg, .docs__page .sg-sparkline svg')].map((s) => {
    const card = s.closest('.sg-card, .sg-stat').getBoundingClientRect(), r = s.getBoundingClientRect(); return Math.round(Math.max(r.right - card.right, card.left - r.left, r.bottom - card.bottom));
  }));
  check('every chart is inside its card', charts.length > 5 && charts.every((o) => o <= 1), JSON.stringify(charts));
  check('nothing on the dashboard is wider than the sheet', await q.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), String(await q.evaluate(() => document.documentElement.scrollWidth)));
});

for (const reducedMotion of ['no-preference', 'reduce']) test(`a chart printed as it mounts is whole, motion ${reducedMotion}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, reducedMotion });
  await p.emulateMedia({ media: 'print' });
  await p.goto(`${pw.GALLERY}/${withQ('mode=light', THEME)}#/dashboard`);
  /* read in the frame the charts are first drawn in, their entrances still running */
  const seen = await p.evaluate(() => new Promise((done) => {
    const look = () => {
      const bars = [...document.querySelectorAll('.sg-chart__col')], lines = [...document.querySelectorAll('.sg-sparkline [data-draw], .sg-chart [data-draw]')], rings = [...document.querySelectorAll('.sg-donut [data-rings]')];
      if (!bars.length || !lines.length || !rings.length) return requestAnimationFrame(look);
      const running = document.getAnimations().filter((a) => a.playState === 'running').length;
      done({ running, bars: bars.every((b) => getComputedStyle(b).transform === 'none'), lines: lines.every((l) => parseFloat(getComputedStyle(l).strokeDashoffset) === 0), seen: [...bars, ...lines, ...rings].every((e) => { for (let x = e; x && !x.matches('.sg-chart, .sg-sparkline, .sg-donut'); x = x.parentElement) if (getComputedStyle(x).opacity !== '1') return false; return true; }), rings: rings.every((r) => getComputedStyle(r).transform === 'none' && getComputedStyle(r).opacity === '1') });
    };
    look();
  }));
  check('the entrances are running', seen.running > 0, JSON.stringify(seen));
  check('bars at their height, lines to their end, the donut in place', seen.bars && seen.lines && seen.rings && seen.seen, JSON.stringify(seen));
});

test('the bar and what is chosen', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1000, height: 800 }, reducedMotion: 'reduce' });
  await go(p, 'overview');
  await p.evaluate(() => {
    const d = document.createElement('div');
    d.innerHTML = `<header class="sg-appbar" data-large="true" style="--_p:1"><div class="sg-appbar__bar"><h2 class="sg-appbar__title" id="small">Title</h2></div></header><div class="sg-appbar__large" id="large" style="--_p:1">Title</div>
      <button class="sg-pagination__page" aria-current="page" id="page">2</button>`;
    document.body.append(d);
  });
  const read = () => p.evaluate(() => { const c = (id) => getComputedStyle(document.getElementById(id)); return { small: c('small').opacity, large: c('large').opacity, page: c('page').printColorAdjust ?? c('page').webkitPrintColorAdjust }; });
  const screen = await read();
  check('scrolled on screen: the small title is there, the large one gone', screen.small === '1' && screen.large === '0', JSON.stringify(screen));
  await p.emulateMedia({ media: 'print' });
  const paper = await read();
  check('printed: the large title alone', paper.small === '0' && paper.large === '1', JSON.stringify(paper));
  check('printed: the current page keeps its colour', paper.page === 'exact', JSON.stringify(paper));
});

test('an open menu is not printed', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await go(p, 'lab');
  await hook(p, 'button', 'toggle-menu').click();
  await pw.until(p, () => !!document.querySelector('.sg-menu')?.getClientRects().length);
  const shown = () => p.evaluate(() => [...document.querySelectorAll('.sg-menu')].filter((e) => e.getClientRects().length).length);
  check('on screen the menu is there', await shown() > 0);
  await p.emulateMedia({ media: 'print' });
  check('printed, it is not', await shown() === 0);
});

test('an open dialog is not printed, the page is', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await go(p, 'overlays');
  await hook(p, 'button', 'delete-place').click();
  await pw.until(p, () => !!document.querySelector('.sg-dialog-wrap'));
  await pw.quiet(p);
  const shown = () => p.evaluate(() => [...document.querySelectorAll('.sg-scrim, .sg-dialog-wrap')].filter((e) => e.getClientRects().length).length);
  check('on screen the dialog is there', await shown() > 0);
  await p.emulateMedia({ media: 'print' });
  check('printed, neither it nor its scrim', await shown() === 0);
  check('printed, the page is', await p.evaluate(() => { const e = document.querySelector('.docs__page h1'); return !!e?.getClientRects().length && getComputedStyle(e).visibility === 'visible'; }));
});

test('sheets', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('the sheets of a PDF', `${engine} does not write one`);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  const sheets = async (id) => { await go(p, id); const pdf = (await p.pdf({ format: 'A4' })).toString('latin1'); return (pdf.match(/\/Type\s*\/Page\b/g) ?? []).length; };
  const table = await sheets('table'), dashboard = await sheets('dashboard');
  check('the table page takes some sheets, not the room of its undrawn rows', table >= 5 && table <= 30, `${table} sheets`);
  check('the dashboard takes a few', dashboard >= 2 && dashboard <= 4, `${dashboard} sheets`);
});
