// Theme touchSizes (#913): the heights of every part it reaches, off, on and with the pointer's own answer; the rows that
// keep theirs; the hit areas that grow without a neighbour's; a panel in a portal.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/touch-sizes.spec.mjs
// components: Button, Chip, ColumnChooser, Combobox, DataTable, FilterBar, IconButton, KeyValueList, List, Pagination, SearchField, SegmentedControl, Select, Stepper, Tabs, ThemeProvider   (for `pnpm e2e:affected`)
// covers: inputs, selection, data, layout, navigation   (categories, for `pnpm e2e:changed`)
import { test, check, engine, Q, pw } from '../fixtures.mjs';

const open = async (newPage, width = 390, coarse = false) => {
  const p = await newPage({ viewport: { width, height: 900 }, hasTouch: coarse, ...(coarse && engine !== 'firefox' ? { isMobile: true } : {}) });
  await p.goto(`${pw.ORIGIN}/reference/${Q()}#/guide/density`);
  const d = p.locator('[data-demo="touch-sizes"]');
  await d.waitFor({ timeout: 10000 }); await pw.quiet(p, { max: 3000 });
  return { p, d };
};
const set = async (p, d, v) => { await d.locator('[data-case="setting"]').getByRole('radio', { name: v, exact: true }).click(); await pw.quiet(p, { max: 3000 }); };
/* each part's heights, once each */
const PARTS = {
  lg: '.sg-button--lg', md: '.sg-stack > .sg-button:not(.sg-button--lg, .sg-button--sm)', sm: '.sg-stack > .sg-button--sm', stepper: '.sg-stepper', segmented: '.sg-segmented', search: '.sg-search .sg-field__control',
  filters: '.sg-filterbar > :not(.sg-filterbar__applied)', filterFields: '.sg-filterbar .sg-field__control', chips: '[data-case="chips"] .sg-chip', tabs: '.sg-tabs__tab', pages: '.sg-pagination button',
  rows: '[data-case="regular"] tbody tr', rowButton: '[data-case="regular"] tbody .sg-button', compactRows: '[data-case="compact"] tbody tr', compactButton: '[data-case="compact"] tbody .sg-button',
  compactList: '[data-case="compact-list"] .sg-button', compactCopy: '[data-case="compact-kv"] .sg-button',
};
const read = (d) => d.locator('[data-case="themed"]').evaluate((n, parts) => Object.fromEntries(Object.entries(parts).map(([k, s]) => [k,
  [...new Set([...n.querySelectorAll(s)].map((e) => Math.round(e.getBoundingClientRect().height * 10) / 10).filter(Boolean))].join('/')])), PARTS);
const KEPT = { rows: '44', compactRows: '36', compactButton: '32', compactList: '32', compactCopy: '32' };
const OFF = { lg: '48', md: '40', sm: '32', stepper: '40', segmented: '40', search: '40', filters: '32', filterFields: '32', chips: '32', tabs: '32', pages: '32', rowButton: '32', ...KEPT };
const ON = { lg: '52', md: '44', sm: '40', stepper: '44', segmented: '44', search: '44', filters: '40', filterFields: '40', chips: '40', tabs: '40', pages: '40', rowButton: '40', ...KEPT };
const same = (a, b) => Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => `${k} ${a[k]}, not ${b[k]}`).join('; ');

test('every part off and on, at 390 and 320 px', async ({ newPage }) => {
  for (const width of [390, 320]) {
    const { p, d } = await open(newPage, width);
    for (const [v, want] of [['off', OFF], ['on', ON]]) {
      await set(p, d, v);
      const wrong = same(await read(d), want);
      check(`${width}, ${v}: each part has its height, and compact rows keep theirs`, wrong === '', wrong);
      const over = await d.locator('[data-case="themed"]').evaluate((n) => n.scrollWidth - n.clientWidth);
      check(`${width}, ${v}: nothing wider than the screen`, over <= 0, String(over));
    }
  }
});

test('auto follows the pointer', async ({ newPage }) => {
  for (const coarse of [false, true]) {
    const { p, d } = await open(newPage, 390, coarse);
    await set(p, d, 'auto');
    const wrong = same(await read(d), coarse ? ON : OFF);
    check(`auto with a ${coarse ? 'finger: as on' : 'mouse: as off'}`, wrong === '', wrong);
  }
});

test('small buttons inside a control take its whole height, and not their neighbour', async ({ newPage }) => {
  const { p, d } = await open(newPage);
  /* how far a press still reaches a button, as a box, and whether all of each neighbour's own box is its own */
  const reach = (sel) => d.locator(sel).first().evaluate((e) => {
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2, field = e.parentElement.getBoundingClientRect();
    const at = (px, py) => document.elementFromPoint(px, py);
    const go = (dx, dy) => { let n = 0; while (n < 60 && e.contains(at(x + dx * (n + 1), y + dy * (n + 1)))) n++; return n; };
    const c = e.parentElement.querySelector('.sg-field__clear'), q = c?.getBoundingClientRect();
    /* how far the button stands from its control's inline end, its padding taken */
    const s = getComputedStyle(e.parentElement), end = (s.direction === 'rtl' ? r.left - field.left : field.right - r.right) - parseFloat(s.paddingInlineEnd) - parseFloat(s.borderInlineEndWidth);
    const box = (e.closest('.sg-chip, .sg-field__control') ?? e.parentElement).getBoundingClientRect();
    return { end: Math.round(end * 10) / 10, tall: y + go(0, 1) <= box.bottom + 1 && y - go(0, -1) >= box.top - 1, w: go(1, 0) + go(-1, 0) + 1, h: go(0, 1) + go(0, -1) + 1, inside: x + go(1, 0) <= field.right + 1 && x - go(-1, 0) >= field.left - 1,
      clear: c ? [q.left + 0.5, q.right - 0.5].every((px) => c.contains(at(px, q.y + q.height / 2))) : null };
  });
  await set(p, d, 'off');
  for (const dir of ['ltr', 'rtl']) {
    await d.evaluate((n, v) => { n.dir = v; }, dir); await pw.quiet(p, { max: 3000 });
    const t0 = await reach('.sg-combobox__toggle'), r0 = await reach('.sg-chip__remove');
    check(`${dir}, off: as large as they are drawn`, t0.h <= 29 && r0.h <= 25, JSON.stringify({ t0, r0 }));
    check(`${dir}, off: the toggle 6 px into the padding at the field's end, and Clear's edges its own`, t0.end === -6 && t0.clear === true, JSON.stringify(t0));
  }
  await set(p, d, 'on');
  /* a field outside a FilterBar, 44 px */
  await d.locator('[data-case="themed"]').evaluate((n) => n.insertAdjacentHTML('beforeend', '<div class="sg-field__control" data-case="alone"><input class="sg-field__input" aria-label="x"><button class="sg-combobox__toggle" type="button"></button></div>'));
  const alone = await reach('[data-case="alone"] .sg-combobox__toggle');
  check('on: in a 44 px field the toggle reaches all of it', alone.h >= 43 && alone.tall, JSON.stringify(alone));
  for (const dir of ['ltr', 'rtl']) {
    await d.evaluate((n, v) => { n.dir = v; }, dir); await pw.quiet(p, { max: 3000 });
    const t1 = await reach('.sg-combobox__toggle'), r1 = await reach('.sg-chip__remove');
    check(`${dir}: the toggle and the cross reach 40 px of height, inside their control`, t1.h >= 39 && r1.h >= 39 && t1.w >= 34 && r1.w >= 34 && t1.inside && r1.inside && t1.tall && r1.tall, JSON.stringify({ t1, r1 }));
    await d.locator('[data-case="themed"]').evaluate((n) => n.style.setProperty('--sg-size-control-sm', '34px'));
    const t2 = await reach('.sg-combobox__toggle'), r2 = await reach('.sg-chip__remove');
    check(`${dir}: nor past a control the theme's tokens make lower`, t2.tall && r2.tall && t2.h >= 33 && r2.h >= 33, JSON.stringify({ t2, r2 }));
    await d.locator('[data-case="themed"]').evaluate((n) => n.style.removeProperty('--sg-size-control-sm'));
    check(`${dir}: the field's Clear is pressed on both of its edges`, t1.clear === true && t1.end === -6, JSON.stringify(t1));
  }
});

/* the stylesheets alone, on parts put into the page: what an app's own tokens, a density inside another and a theme's
   tokens come to */
test('tokens of the app, and one density inside another', async ({ newPage }) => {
  const { d } = await open(newPage);
  const g = await d.evaluate((n) => {
    const box = document.createElement('div'); n.append(box);
    const parts = '<span class="sg-chip" data-k="chip">x</span><button class="sg-button sg-button--sm" data-k="sm">x</button><button class="sg-button sg-button--lg" data-k="lg">x</button>'
      + '<div class="sg-stepper"><button class="sg-stepper__btn" data-k="step">+</button></div><span class="sg-chip"><button class="sg-chip__remove" data-k="cross">x</button></span>';
    const put = (html) => { box.innerHTML = html.replaceAll('PARTS', parts);
      return Object.fromEntries([...box.querySelectorAll('[data-k]')].map((e) => [e.dataset.k, e.dataset.k === 'step' || e.dataset.k === 'seg' ? getComputedStyle(e)[e.dataset.k === 'seg' ? 'minWidth' : 'width'] : e.dataset.k === 'cross' ? getComputedStyle(e, '::after').content : `${Math.round(e.getBoundingClientRect().height)}px`])); };
    const own = 'style="--sg-size-control-sm: 36px; --sg-size-control-md: 52px"';
    const seg = '<div class="sg-segmented"><button class="sg-segmented__item" data-k="seg">x</button></div><div class="sg-filterbar"><div class="sg-combobox--multi" data-k="multi" style="padding-block: var(--_pad); height: auto; line-height: 26px">x</div></div>';
    const list = (c, x) => `<div class="sg-list${c ? ' sg-list--compact' : ''}">${x}</div>`, kv = (c, x) => `<dl class="sg-kv${c ? ' sg-kv--compact' : ''}"><div>${x}</div></dl>`;
    const row = (x) => `<div class="sg-table sg-table--compact"><table><tbody><tr><td>${x}</td></tr></tbody></table></div>`;
    return {
      ownOff: put(`<div ${own}>${seg}PARTS</div>`),
      themeTokens: put('<div data-sg-touch-sizes="on" style="--sg-size-control-sm: 42px">PARTS</div>'),
      compact: put(`<div data-sg-touch-sizes="on">${list(true, 'PARTS')}</div>`),
      regularInside: put(`<div data-sg-touch-sizes="on">${list(true, list(false, 'PARTS'))}</div>`),
      kvInside: put(`<div data-sg-touch-sizes="on">${list(true, kv(false, 'PARTS'))}</div>`),
      compactInside: put(`<div data-sg-touch-sizes="on">${list(true, list(false, kv(true, 'PARTS')))}</div>`),
      compactOwn: put(`<div ${own}>${list(true, list(false, 'PARTS'))}</div>`),
      localOwn: put(`<style>.x-own { --sg-size-control-sm: 36px }</style>${list(true, list(false, 'PARTS').replace('sg-list"', 'sg-list x-own"'))}`),
      detail: put(`<div data-sg-touch-sizes="on">${list(true, '<div class="sg-table sg-table--compact"><table><tbody><tr class="sg-table__detail"><td>PARTS</td></tr></tbody></table></div>')}</div>`),
      detailOwn: put('<div data-sg-touch-sizes="on"><div class="sg-table sg-table--compact" style="--sg-size-control-sm: 42px"><table><tbody><tr class="sg-table__detail"><td>PARTS</td></tr></tbody></table></div></div>'),
      compactRow: put(`<div data-sg-touch-sizes="on">${row('PARTS')}</div>`),
      tableInside: put(`<div data-sg-touch-sizes="on">${row('<div class="sg-table"><table><tbody><tr><td>PARTS</td></tr></tbody></table></div>')}</div>`),
      composerOwn: (() => { const early = document.createElement('style'); early.textContent = '.x-own { --sg-size-control-sm: 36px }'; document.head.prepend(early); const r = put('<div class="sg-composer x-own">PARTS</div>'); early.remove(); return r; })(),
      composerInside: put(`<div data-sg-touch-sizes="on">${list(true, `<div class="sg-composer">${list(false, 'PARTS')}</div>`)}</div>`),
      composer: put('<div data-sg-touch-sizes="on"><div class="sg-composer">PARTS</div></div>'),
    };
  });
  const ordinary = { chip: '32px', sm: '32px', lg: '48px', step: '36px', cross: 'none' }, touch = { chip: '40px', sm: '40px', lg: '52px', step: '44px', cross: '""' };
  for (const [k, want] of Object.entries({
    ownOff: { ...ordinary, sm: '36px', seg: '36px', multi: '32px' }, themeTokens: { ...touch, chip: '42px', sm: '42px' },
    compact: ordinary, regularInside: touch, kvInside: touch, compactInside: ordinary, compactOwn: { ...ordinary, sm: '36px' }, localOwn: { ...ordinary, sm: '36px' }, detail: touch, detailOwn: { ...touch, chip: '42px', sm: '42px' }, compactRow: ordinary, tableInside: touch, composerOwn: { ...ordinary, sm: '36px' }, composerInside: ordinary, composer: ordinary,
  })) { const wrong = same(g[k], want); check(`${k}: as the contract says`, wrong === '', wrong); }
});

test('a panel in a portal has the setting too, and room for Show all', async ({ newPage }) => {
  const { p, d } = await open(newPage);
  for (const [v, h, room] of [['off', 32, '54px'], ['on', 40, '62px']]) {
    await set(p, d, v);
    await d.locator('.sg-filterbar .sg-button[aria-haspopup="dialog"]').click();
    const panel = p.locator('.sg-popover.sg-colchooser'); await panel.waitFor();
    if (v === 'off') await panel.locator('.sg-check').first().click();   /* a hidden column: Show all is there */
    await panel.locator('.sg-colchooser__foot .sg-button').waitFor(); await pw.quiet(p, { max: 3000 });
    const g = await panel.evaluate((e) => ({ room: getComputedStyle(e).getPropertyValue('--_min-room').trim(), h: [...e.querySelectorAll('.sg-button')].map((b) => b.offsetHeight) }));
    check(`${v}: its buttons are ${h} px, its least height ${room}`, g.room === room && g.h.length > 0 && g.h.every((x) => x === h), JSON.stringify(g));
    await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
  }
});
