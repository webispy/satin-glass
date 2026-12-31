// Density (#891; design-language.md, 4. 접근성, 밀도), on the gallery's Density page: the heights the Density guide gives.
//   · one value moves the list, the table, the details and the button together, there and back
//   · the filter bar and the pages are 32 px and the form's field 44 px at both densities
//   · a changed density keeps the search, the page and the row shown
//   · at 390 px nothing lies over anything else in the toolbar and nothing runs out of the page
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/density.spec.mjs; or by hand against a served docs build:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/density -g 'heights'
// covers: css, data
import { test, check, withQ, pw, hook } from '../fixtures.mjs';

const open = async (newPage, width = 1280) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1')}#/density`);
  const demo = p.locator('[data-demo="density"]');
  await demo.waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, demo };
};
const set = async (p, demo, density) => {
  await hook(demo, 'radio', density).click();
  await p.waitForFunction((d) => document.querySelector('[data-demo="density"]').dataset.density === d, density);
  await pw.quiet(p, { max: 3000 });
};
const heights = (demo) => demo.evaluate((d) => {
  const h = (q) => [...new Set([...d.querySelectorAll(q)].map((e) => Math.round(e.getBoundingClientRect().height)))].join('/');
  return { list: h('.sg-list-item'), table: h('.sg-table tbody tr'), details: h('.sg-kv__row'), button: h('[data-case="order"]'),
    search: h('.sg-filterbar .sg-field__control'), select: h('.sg-filterbar .sg-select'), chip: h('.sg-filterbar .sg-chip'), pages: h('.sg-pagination__step'), field: h('.density__detail .sg-field__control') };
});
const WANT = {
  regular: { list: '52', table: '44', details: '44', button: '40', search: '32', select: '32', chip: '32', pages: '32', field: '44' },
  compact: { list: '36', table: '36', details: '36', button: '32', search: '32', select: '32', chip: '32', pages: '32', field: '44' },
};

test('heights at both densities, there and back', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  for (const d of ['regular', 'compact', 'regular']) {
    await set(p, demo, d);
    const got = await heights(demo);
    check(`${d}: every part at the guide's height`, JSON.stringify(got) === JSON.stringify(WANT[d]), JSON.stringify(got));
  }
});

test('a changed density keeps what the user has set', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  await set(p, demo, 'regular');
  await demo.getByRole('searchbox').fill('SK');
  await demo.locator('.sg-pagination__step').last().click();
  /* page 2: the seventh item of nine is its first row, the eighth is opened */
  await p.waitForFunction(() => document.querySelector('[data-demo="density"] .sg-table tbody tr').textContent.includes('SK-1082'));
  await demo.locator('.sg-table tbody tr').nth(1).locator('td, th').first().click();
  const state = () => demo.evaluate((d) => ({ q: d.querySelector('.sg-filterbar input').value, first: d.querySelector('.sg-table tbody tr').textContent, shown: d.querySelector('.density__detail .sg-kv__value').textContent }));
  const before = await state();
  await set(p, demo, 'compact');
  const after = await state();
  check('the search, the page and the row shown stay', before.q === 'SK' && before.shown === 'SK-1089' && before.first.includes('SK-1082') && JSON.stringify(before) === JSON.stringify(after), JSON.stringify({ before, after }));
});

test('an item leaves the filtered rows while its level is edited', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  await demo.locator('.sg-filterbar .sg-chip').click();
  const field = hook(demo, 'textbox', 'reorder').or(hook(demo, 'spinbutton', 'reorder'));
  await field.fill('0');
  await field.press('Enter');
  await p.waitForFunction(() => !document.querySelector('[data-demo="density"] .sg-table').textContent.includes('SK-1040'));
  const r = await demo.evaluate((d) => ({ focus: document.activeElement === d.querySelector('.density__detail input'), shown: d.querySelector('.density__detail .sg-kv__value').textContent }));
  check('its details stay open and the field keeps the focus', r.focus && r.shown === 'SK-1040', JSON.stringify(r));
});

test('at 390 px', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 390);
  for (const d of ['regular', 'compact']) {
    await set(p, demo, d);
    /* with a filter applied the bar has its count and Clear as well */
    if (d === 'compact') await demo.locator('.sg-filterbar .sg-chip').click();
    const r = await demo.evaluate((e) => {
      const box = [...e.querySelectorAll('.sg-filterbar > *, [data-case="order"]')].map((x) => x.getBoundingClientRect());
      const over = box.some((a, i) => box.slice(i + 1).some((b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5));
      return { over, wide: document.documentElement.scrollWidth - innerWidth };
    });
    check(`${d}: the toolbar's controls are apart and the page does not scroll sideways`, !r.over && r.wide <= 0, JSON.stringify(r));
  }
});
