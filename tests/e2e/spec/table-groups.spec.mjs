// Rows of a DataTable in groups (#715): a heading's button and name stand over its rows' own; a group folds as rows under a
// row do; what is in sight stays still as groups fold out of sight, also as a fold takes the table over the number of rows
// from which only those in sight are drawn; the focus goes to the heading of the group folded away, however far; ids stay
// one of a kind while rows fold away; a link in a long name is in sight when it has the focus.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/table-groups.spec.mjs
// covers: data
// components: DataTable   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, withQ, pw } from '../fixtures.mjs';

const settle = (p) => pw.quiet(p);
/* table 0: the page's own demo; 1: long; 2: few, with a summary row; 3: long names; 4: names that wrap; 5: with checkboxes and rows under rows */
const open = async (newPage, table, { w = 1280, h = 900, q = '', ...ctx } = {}) => {
  const p = await newPage({ viewport: { width: w, height: h }, ...ctx });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&groups=1${q}`)}#/table`);
  const box = table ? p.locator('[data-demo="table-row-groups-long"] .sg-table').nth(table - 1) : p.locator('[data-demo="table-row-groups"] .sg-table');
  await box.waitFor();
  /* the paged table's rows come some 300 ms later, and push what is under it down */
  if (!await pw.until(p, () => document.querySelectorAll('[data-demo="table-server"] tbody tr:not([aria-hidden]) th').length > 1, null, { max: 10000 })) throw new Error('the paged table has no rows');
  await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settle(p);
  return { p, box };
};
const scroll = async (p, box, y) => {
  await box.evaluate((e, y) => { e.scrollTop = y; }, y); await settle(p);
  await pw.until(p, () => !document.querySelector('.sg-table__fling'), null); await settle(p);
};
const press = async (p, c) => { await p.locator(`[data-demo="table-row-groups-long"] [data-case="${c}"]`).evaluate((b) => b.click()); await settle(p); };
/* the first row in sight under the header and the summary rows, and where it is */
const top = (box) => box.evaluate((e) => {
  const v = e.getBoundingClientRect(), t = v.top + e.querySelector('thead').offsetHeight + (e.querySelector('.sg-table__pinned')?.offsetHeight ?? 0);
  const r = [...e.querySelectorAll('tbody:last-of-type tr[aria-rowindex]')].find((x) => x.getBoundingClientRect().bottom > t + 1);
  return [r.querySelector('.sg-table__band-label, th').textContent, Math.round(r.getBoundingClientRect().top - v.top), e.querySelectorAll('tbody tr').length];
});

for (const [name, table, o] of [['with checkboxes', 0, {}], ['alone', 3, {}], ['with rows under rows', 5, {}], ['a phone', 0, { w: 390 }], ['right to left', 0, { rtl: true }]]) test(`a heading's name and button stand over its rows' (${name})`, async ({ newPage }) => {
  const { p, box } = await open(newPage, table, o);
  if (o.rtl) { await p.evaluate(() => { document.documentElement.dir = 'rtl'; }); await settle(p); }
  const at = await box.evaluate((e) => {
    const rtl = getComputedStyle(e).direction === 'rtl', x = (n) => { const r = document.createRange(); r.selectNodeContents(n); const b = r.getBoundingClientRect(); return rtl ? b.right : b.left; }, mid = (n) => { const b = n.getBoundingClientRect(); return b.left + b.width / 2; };
    const band = e.querySelector('.sg-table__band'), rows = [...e.querySelectorAll('tbody tr')], row = band.nextElementSibling, box = row.querySelector('.sg-check__box');
    return { name: x(band.querySelector('.sg-table__band-label')) - x(row.querySelector('.sg-table__branch-text') ?? row.querySelector('th')), button: box ? mid(band.querySelector('svg')) - mid(box) : 0, h: new Set(rows.map((r) => r.offsetHeight)).size };
  });
  check('within half a pixel, and rows of one height', Math.abs(at.name) <= 0.5 && Math.abs(at.button) <= 0.5 && at.h === 1, JSON.stringify(at));
});

/* per frame from the press of a heading's button: where the next heading is, and ids used twice */
const trace = (box, n = 0) => box.evaluate((e, n) => new Promise((res) => {
  const bands = [...e.querySelectorAll('.sg-table__band')], out = []; let still = 0, twice = 0;
  bands[n].querySelector('.sg-table__fold').click();
  const f = () => {
    const at = Math.round((bands[n + 1].getBoundingClientRect().top - bands[n].getBoundingClientRect().bottom) * 10) / 10, ids = [...e.querySelectorAll('[id]')].map((x) => x.id);
    twice = Math.max(twice, ids.length - new Set(ids).size);
    still = out.at(-1) === at ? still + 1 : 0; out.push(at);
    if (still < 20 && out.length < 160) requestAnimationFrame(f); else res({ out, twice });
  };
  requestAnimationFrame(f);
}), n);
test('a group folds and opens over frames, as rows under a row do; at once under reduced motion', async ({ newPage }) => {
  const { p, box } = await open(newPage, 0);
  const a = await trace(box), b = await trace(box);
  check('folds away', a.out.at(-1) === 0 && a.out[0] > 100 && new Set(a.out.map(Math.round)).size > 4 && a.out.every((x, i) => !i || x <= a.out[i - 1] + 1), JSON.stringify(a.out));
  check('opens, past by a little and back', b.out.at(-1) === 220 && b.out[0] < 100 && Math.max(...b.out) > 220.5 && Math.max(...b.out) <= 238, JSON.stringify(b.out));
  check('no id is used twice on the way', a.twice === 0 && b.twice === 0, JSON.stringify([a.twice, b.twice]));
  await p.close();
  const { box: rm } = await open(newPage, 0, { q: '&rm=1' });
  const c = await trace(rm), d = await trace(rm);
  check('reduced: on the first frame', c.out.every((x) => x === 0) && d.out.every((x) => x === 220), JSON.stringify([c.out.slice(0, 3), d.out.slice(0, 3)]));
});

test('what is in sight stays where it is as groups above fold and open', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  await scroll(p, box, 6010);
  const was = await top(box), out = [];
  for (let i = 0; i < 2; i++) { await press(p, 'fold-0'); out.push(await top(box)); }
  check('in a long table', !was[0].startsWith('G') && out.every(([k, y, n]) => k === was[0] && Math.abs(y - was[1]) <= 1 && n < 60), JSON.stringify({ was, out }));
});

test('and as a fold takes the table over the number of rows from which few are drawn, both ways', async ({ newPage }) => {
  const { p, box } = await open(newPage, 2);
  await scroll(p, box, 2203);
  const was = await top(box);
  await press(p, 'fold-0'); const folded = await top(box);
  await scroll(p, box, await box.evaluate((e) => e.scrollTop) + 90); const on = await top(box);
  await press(p, 'fold-0'); const back = await top(box);
  check('folded: every row drawn, the same at the top', folded[0] === was[0] && Math.abs(folded[1] - was[1]) <= 1 && folded[2] > 70 && was[2] < 60, JSON.stringify({ was, folded }));
  check('scrolled on and opened: few drawn, the same at the top', back[0] === on[0] && on[0] !== was[0] && Math.abs(back[1] - on[1]) <= 1 && back[2] < 60, JSON.stringify({ on, back }));
});

test('also where rows are as high as their text', async ({ newPage }) => {
  const { p, box } = await open(newPage, 4);
  await scroll(p, box, 2700);
  const was = await top(box), out = [];
  for (let i = 0; i < 2; i++) { await press(p, 'fold-0'); out.push(await top(box)); }
  check('the same at the top, folded and opened', !was[0].startsWith('G') && out.every(([k, y]) => k === was[0] && Math.abs(y - was[1]) <= 1), JSON.stringify({ was, out }));
});

test('the group being read is folded: its heading comes to the top, whole', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  await scroll(p, box, 60 * 44 + 30);
  const g = await box.evaluate((e) => { const t = e.getBoundingClientRect().top + e.querySelector('thead').offsetHeight, r = [...e.querySelectorAll('tbody tr[aria-rowindex]')].find((x) => x.getBoundingClientRect().bottom > t + 1); return `G${+r.querySelector('th').textContent.slice(4) % 5}`; });
  await press(p, `only-${g}`);
  const now = await top(box), h = await box.evaluate((e) => e.querySelector('thead').offsetHeight);
  check('under the header', now[0] === g && Math.abs(now[1] - h) <= 1, JSON.stringify({ g, now, h }));
});

test('a group folded behind the header and the summary row moves nothing in sight on any frame', async ({ newPage }) => {
  const { p, box } = await open(newPage, 2);
  /* G0 has 20 rows and G2 one: G1's heading at the top, theirs just above it */
  for (const c of ['only-G2', 'only-G0']) {
    await scroll(p, box, 23 * 44);
    const got = await box.evaluate((e, c) => new Promise((res) => {
      const g1 = [...e.querySelectorAll('.sg-table__band')].at(-1), y0 = g1.getBoundingClientRect().top - e.getBoundingClientRect().top, out = []; let n = 0;
      document.querySelector(`[data-demo="table-row-groups-long"] [data-case="${c}"]`).click();
      const f = () => { out.push(Math.round(g1.getBoundingClientRect().top - e.getBoundingClientRect().top - y0)); if (n++ < 40) requestAnimationFrame(f); else res({ y0, out }); };
      requestAnimationFrame(f);
    }), c);
    check(`${c}: still from the first frame`, got.y0 === 80 && got.out.every((x) => Math.abs(x) <= 1), JSON.stringify(got));
    await press(p, 'none');
  }
});

test('folded by the app with the focus deep in it: the heading has the focus, in sight, and the column is kept', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  /* G1's rows start some 90 lines down, and there are 50 of them: from the far end of it, its heading is not on the page */
  const got = [];
  for (const y of [6010, 5000]) {
    await scroll(p, box, y);
    const from = await box.evaluate((e) => { const v = e.getBoundingClientRect(), r = [...e.querySelectorAll('tbody tr[aria-level="2"]')].filter((x) => { const b = x.getBoundingClientRect(); return b.top > v.top + 60 && b.bottom < v.bottom; }).at(-1); r.querySelectorAll('td')[1].focus(); return +r.querySelector('th').textContent.slice(4) % 5; });
    const group = `G${from}`;
    await press(p, `only-${group}`);
    await pw.until(p, () => document.activeElement?.closest('.sg-table__band'), null);
    got.push(await box.evaluate((e, group) => { const a = document.activeElement, b = a.getBoundingClientRect(), v = e.getBoundingClientRect(); return { group, on: a.querySelector?.('.sg-table__band-label')?.textContent, seen: b.top >= v.top + 30 && b.bottom <= v.bottom + 1 }; }, group));
    await p.keyboard.press('ArrowUp'); await settle(p);
    got.at(-1).c = await p.evaluate(() => document.activeElement.dataset.c);
    await press(p, 'none');
  }
  check('its own group\'s, not another row', got.every((x) => x.on === x.group && x.seen && x.c === '2'), JSON.stringify(got));
});

test('the heading given the focus does not pull a later scroll back to it', async ({ newPage }) => {
  const { p, box } = await open(newPage, 1);
  await scroll(p, box, 44 * 46);
  /* a row of G0's near its heading, which is on the page */
  const on = await box.evaluate((e) => { const h = [...e.querySelectorAll('.sg-table__band')].find((x) => x.textContent.startsWith('G0')); h.nextElementSibling.nextElementSibling.querySelectorAll('td')[1].focus(); return !!h; });
  await press(p, 'only-G0');
  const has = await box.evaluate(() => document.activeElement.closest('.sg-table__band')?.textContent.slice(0, 2));
  await scroll(p, box, 7000);
  const y = await box.evaluate((e) => e.scrollTop);
  check('it stays where it was scrolled to', on && has === 'G0' && Math.abs(y - 7000) <= 1, JSON.stringify({ on, has, y }));
});

test('a link in a name longer than a phone is wide is in sight with the focus, clear of the number', async ({ newPage }) => {
  const { p, box } = await open(newPage, 3, { w: 390 });
  await box.locator('.sg-table__band-cell').first().focus(); await p.keyboard.press('F2'); await p.keyboard.press('Tab'); await settle(p);
  const at = await box.evaluate((e) => { const a = document.activeElement, b = a.getBoundingClientRect(), l = a.closest('.sg-table__band-label'), v = l.getBoundingClientRect(), n = l.nextElementSibling.getBoundingClientRect(); return { a: a.textContent, in: b.left >= v.left - 1 && b.right <= v.right + 1, clear: v.right <= n.left, box: n.right <= e.getBoundingClientRect().right }; });
  check('the whole of it', at.a.startsWith('more of') && at.in && at.clear && at.box, JSON.stringify(at));
  await p.keyboard.press('Escape');
  check('and the name from its start again after', await box.evaluate((e) => e.querySelector('.sg-table__band-label').scrollLeft === 0 && document.activeElement.matches('.sg-table__band-cell')));
});
