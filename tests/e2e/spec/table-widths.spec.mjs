// Resizing a DataTable's columns (#32): the edge follows the pointer and nothing else moves, in a table that shares its
// room, with checkboxes, frozen and grouped columns, 'auto' widths and thousands of rows; room left over stays empty
// after the last column; Escape puts the width back; the press areas are 24 px and apart from the sort button; the
// panel sets a width without dragging; the keyboard goes header, F2, Tab, Enter and back; a finger drags sideways and
// scrolls the page up and down; right to left it is the left edge.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/table-widths.spec.mjs
// covers: data
// components: DataTable   (for `pnpm e2e:affected`: an export this suite finds by role or text)
import { test, check, withQ, pw } from '../fixtures.mjs';
import { words } from '../words.mjs';

const settle = (p) => pw.quiet(p);
const open = async (newPage, demo, { w = 1280, h = 900, q = '', ...ctx } = {}) => {
  const p = await newPage({ viewport: { width: w, height: h }, ...ctx });
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&resizable=1${q}`)}#/table`);
  const box = p.locator(`[data-demo="${demo}"] .sg-table`);
  await box.waitFor();
  /* the paged table's rows come from a server the demo plays, some 300 ms later, and push what is under it down by 500 px */
  if (!await pw.until(p, () => document.querySelectorAll('[data-demo="table-server"] tbody tr:not([aria-hidden]) th').length > 1, null, { max: 10000 })) throw new Error('the paged table has no rows');
  await box.evaluate((e) => e.scrollIntoView({ block: 'center' })); await settle(p);
  return { p, box };
};
/* each leaf column's end edge, from the table's own start (so a scroll does not count), and what the table is wide */
const read = (box) => box.evaluate((e) => {
  const t = e.querySelector('table'), o = t.getBoundingClientRect(), rtl = getComputedStyle(e).direction === 'rtl';
  const at = (x) => { const r = x.getBoundingClientRect(); return Math.round((rtl ? o.right - r.left : r.right - o.left) * 10) / 10; };
  const heads = [...t.querySelectorAll('thead th[data-c]')].sort((a, z) => a.dataset.c - z.dataset.c);
  const row = [...t.tBodies].at(-1).querySelector('tr:not([aria-hidden])');
  return { edges: heads.map(at), cells: [...row.cells].map(at), table: t.offsetWidth, box: e.clientWidth };
});
const near = (a, b, by = 1) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) <= by);
const mid = async (l) => { const r = await l.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
/* where to press a grip: once it is what lies there */
const aim = async (p, l) => {
  if (!await pw.until(p, (g) => { const r = g.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === g; }, await l.elementHandle())) throw new Error('the grip is covered, or not in the window');
  return mid(l);
};
const grip = (box, i) => box.locator('.sg-table__resize').nth(i);

for (const [demo, n, sel] of [['table-widths', 1, 0], ['table-select', 1, 1], ['table-groups', 1, 0], ['table-auto', 0, 0], ['table-virtual', 1, 1]]) {
  test(`${demo}: the edge follows the pointer, and no other column changes its width`, async ({ newPage }) => {
    const { p, box } = await open(newPage, demo);
    const was = await read(box), [x, y] = await aim(p, grip(box, n)), c = n + sel, off = [];
    /* what the pointer's events land on, for a drag that does not begin */
    await p.evaluate(() => { window.heard = []; for (const t of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'dragstart', 'blur']) addEventListener(t, (e) => { if (heard.length < 12) heard.push(`${t} ${e.target.className ?? ''} ${Math.round(e.clientX ?? 0)}`); }, true); });
    await p.mouse.move(x, y); await p.mouse.down();
    for (const d of [-4, -12, 25, 40]) { await p.mouse.move(x + d, y); off.push(Math.round(((await mid(grip(box, n)))[0] - x - d) * 10) / 10); }
    /* (null: no guide, the drag did not begin or was cut short; said with the edges rather than waited for) */
    const held = await read(box), line = await box.evaluate((e) => { const l = e.querySelector('.sg-table__guide'); return l && l.getBoundingClientRect().left + 1; });
    await p.mouse.up(); await settle(p);
    const end = await read(box), want = was.edges.map((e, i) => (i < c ? e : e + 40));
    check(`${demo}: within a pixel of the pointer at each move, and the guide on the edge`, off.every((o) => Math.abs(o) <= 1) && line !== null && Math.abs(line - x - 40) <= 1, JSON.stringify({ off, line: line && line - x - 40, ...(line === null && { x, heard: await p.evaluate(() => heard) }) }));
    check(`${demo}: only that column is wider, while held and once let go, its cells with it`, near(held.edges, want) && near(end.edges, want) && near(end.cells, end.edges, 0.2) && await box.locator('.sg-table__guide').count() === 0, JSON.stringify({ was, held, end }));
  });
}

test('narrowed: the room left over stays empty after the last column, under the row lines', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  const was = await read(box), last = box.locator('tbody tr').first().locator('td').last();
  const text = () => last.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); return Math.round(r.getBoundingClientRect().right); });
  const t0 = await text(), [x, y] = await aim(p, grip(box, 0));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 60, y, { steps: 6 }); const t1 = await text(); await p.mouse.up(); await settle(p);
  const end = await read(box), t2 = await text();
  check('the table still fills its box, and the last column\'s text moved with its column', end.table === was.table && end.edges.at(-1) === was.edges.at(-1) && Math.abs(t0 - 60 - t1) <= 1 && Math.abs(t2 - t1) <= 1, JSON.stringify({ was, end, t0, t1, t2 }));
  /* the last column's own grip is at its content's end, not at the box's */
  const [lx] = await mid(grip(box, 4));
  check('the last column\'s grip is before the empty room', Math.abs(lx - t2 - 12) <= 1, `${lx} text ${t2}`);
  /* narrower than its minimum it does not go */
  const [x2] = await aim(p, grip(box, 1)); await p.mouse.move(x2, y); await p.mouse.down(); await p.mouse.move(x2 - 400, y, { steps: 6 }); await p.mouse.up(); await settle(p);
  const min = await read(box);
  check('dragged far in, the column stops at 64 px', Math.abs(min.edges[1] - min.edges[0] - 64) <= 0.5, JSON.stringify(min.edges));
});

test('Escape, and a drag that comes back, leave the widths as they were; a drag is not a press', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  const was = await read(box), [x, y] = await aim(p, grip(box, 1)), sorted = () => box.locator('th[aria-sort="ascending"], th[aria-sort="descending"]').count();
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 50, y, { steps: 4 }); await p.keyboard.press('Escape'); await settle(p);
  const esc = await read(box); await p.mouse.move(x + 90, y); const after = await read(box); await p.mouse.up(); await settle(p);
  check('Escape: back as before, and the rest of the drag moves nothing', near(esc.edges, was.edges, 0) && near(after.edges, was.edges, 0), JSON.stringify({ was, esc, after }));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 50, y, { steps: 4 }); await p.mouse.move(x, y, { steps: 4 }); await p.mouse.up(); await settle(p);
  check('back where it began: as before', near((await read(box)).edges, was.edges, 0), JSON.stringify(await read(box)));
  check('no panel opened and nothing was sorted', await p.locator('.sg-table__widths').count() === 0 && await sorted() === 0);
});

test('the press areas: 24 px each, and none over a sort button', async ({ newPage }) => {
  for (const w of [1280, 390]) {
    const { p, box } = await open(newPage, 'table-widths', { w });
    const got = await box.evaluate((e) => [...e.querySelectorAll('thead th')].map((th) => {
      e.scrollLeft = Math.max(0, th.offsetLeft - 60);
      const g = th.querySelector('.sg-table__resize'), r = g.getBoundingClientRect(), y = r.top + r.height / 2, s = th.querySelector('.sg-table__sortbtn').getBoundingClientRect(); let n = 0;
      for (let x = Math.ceil(r.left); x < r.right; x++) if (document.elementFromPoint(x, y) === g) n++;
      return { n, h: r.height, gap: Math.round(r.left - s.right) };
    }));
    check(`${w} px`, got.length === 5 && got.every((g) => g.n >= 23 && g.h >= 24 && g.gap >= 0), JSON.stringify(got));
    await p.close();
  }
});

test('the panel: a width without dragging, steps, the minimum, and back to the columns\' own', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  const was = await read(box), g = grip(box, 1), panel = p.locator('.sg-table__widths'), width = async () => { const e = (await read(box)).edges; return Math.round(e[1] - e[0]); };
  await g.click(); await panel.waitFor(); await settle(p); await g.click(); await panel.waitFor({ state: 'detached' });
  check('a second press on the grip closes the panel', true);
  await g.click(); await panel.waitFor(); await settle(p);
  const field = panel.getByRole('spinbutton'), [narrower, wider, reset] = [0, 1, 2].map((i) => panel.getByRole('button').nth(i));
  const w0 = Math.round(was.edges[1] - was.edges[0]);
  check('it shows the width as drawn, and has nothing to reset', (await field.inputValue()).startsWith(String(w0)) && await reset.getAttribute('aria-disabled') === 'true', `${await field.inputValue()} ${w0}`);
  const at = await wider.boundingBox(); await wider.click(); await wider.click(); await settle(p);
  const now = await wider.boundingBox();
  check('two steps: 32 px wider, the button still under the pointer', await width() === w0 + 32 && Math.abs(now.x - at.x) <= 1, `${await width()} ${at.x} ${now.x}`);
  await field.fill('70'); await field.press('Enter'); await settle(p);
  check('typed: 70 px', await width() === 70, String(await width()));
  const row = async () => JSON.stringify(await Promise.all([narrower, field, wider].map(async (l) => { const r = await l.boundingBox(); return [Math.round(r.x), Math.round(r.y)]; }))), before = await row();
  await field.fill('10'); await field.press('Enter'); await settle(p);
  const note = panel.locator('.sg-field__help'), under = (await note.boundingBox()).y >= (await field.boundingBox()).y + (await field.boundingBox()).height;
  check('typed under the least: 64 px, said on a line under the buttons, which stay where they were', await width() === 64 && await note.textContent() === words().numberClamped('64 px', 'min') && under && await row() === before, `${await width()} ${await note.textContent()} ${before} ${await row()}`);
  await field.fill('70'); await field.press('Enter'); await settle(p);
  await narrower.click(); await settle(p);
  check('a step narrower stops at 64, where the button says so and keeps the focus', await width() === 64 && await narrower.getAttribute('aria-disabled') === 'true' && (process.env.BROWSER === 'webkit' || await narrower.evaluate((e) => e === document.activeElement)), String(await width()));
  await reset.click(); await settle(p);
  check('reset: every column as at first', near((await read(box)).edges, was.edges, 0), JSON.stringify(await read(box)));
  await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
  check('Escape closes it, and the focus is on the grip', await g.evaluate((e) => e === document.activeElement));
});

test('the keyboard: a header\'s arrows go on, F2 goes in, Tab to the grip, Enter opens the panel', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  const where = () => p.evaluate(() => { const a = document.activeElement; return a.matches('th') ? `th${a.dataset.c}` : a.matches('.sg-table__resize') ? 'grip' : a.matches('.sg-table__sortbtn') ? 'sort' : a.localName; });
  await box.locator('thead th').first().focus(); const steps = [await where()];
  for (const k of ['ArrowRight', 'F2', 'Tab', 'Tab', 'Tab']) { await p.keyboard.press(k); await settle(p); steps.push(await where()); }
  await p.keyboard.press('Enter'); await p.locator('.sg-table__widths').waitFor(); await settle(p);
  check('header, next header, sort, grip, sort, grip; Enter: into the panel', steps.join() === 'th0,th1,sort,grip,sort,grip' && await p.evaluate(() => !!document.activeElement.closest('.sg-table__widths')), steps.join());
  const w = async () => { const e = (await read(box)).edges; return Math.round(e[1] - e[0]); }, w0 = await w();
  await p.locator('.sg-table__widths').getByRole('spinbutton').focus(); await p.keyboard.press('ArrowUp'); await settle(p);
  const w1 = await w();
  await p.keyboard.press('Escape'); await settle(p); const back = await where(); await p.keyboard.press('Escape'); await settle(p);
  check('an arrow in the field widens it; Escape: the grip, then the header; one tab stop', w1 > w0 && back === 'grip' && await where() === 'th1' && await box.locator('[tabindex="0"]').count() === 1, `${w0} ${w1} ${back} ${await where()}`);
  const name = await box.locator('thead th').nth(1).evaluate((e) => document.getElementById(e.getAttribute('aria-labelledby')).textContent.trim());
  check('the header is named by its words alone', name === '분류', name);
});

test('frozen columns: the one after a resized frozen column stays against it as the table scrolls', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { w: 900 });
  const [x, y] = await aim(p, grip(box, 0));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 50, y, { steps: 5 }); await p.mouse.up(); await settle(p);
  await box.evaluate((e) => { e.scrollLeft = 120; }); await settle(p);
  const r = await box.evaluate((e) => { const l = e.getBoundingClientRect().left, row = [...e.querySelectorAll('tbody tr:not([aria-hidden])')][0]; return [...row.cells].slice(0, 2).map((c) => { const b = c.getBoundingClientRect(); return [Math.round(b.left - l), Math.round(b.right - l)]; }).concat([[e.style.getPropertyValue('--_stick-w')]]); });
  check('the checkbox column at 0 to 44 and the frozen one right after it, counted in the scroll padding', r[0][0] === 0 && r[0][1] === 44 && r[1][0] === 44 && r[2][0] === `${r[1][1]}px`, JSON.stringify(r));
});

test('scrolled to its end, a table keeps the edge under the pointer as a column narrows; and as it scrolls meanwhile', async ({ newPage }) => {
  for (const [demo, n] of [['table-widths', 3], ['table-auto', 2]]) {
    const { p, box } = await open(newPage, demo, { w: 390, h: 844 });
    await box.evaluate((e) => { e.scrollLeft = 9999; }); await settle(p);
    const [x, y] = await aim(p, grip(box, n)), off = [];
    await p.mouse.move(x, y); await p.mouse.down();
    for (const d of [10, 4]) { await p.mouse.move(x + d, y); off.push((await mid(grip(box, n)))[0] - x - d); }
    await p.mouse.move(x - (demo === 'table-widths' ? 15 : 3), y); off.push((await mid(grip(box, n)))[0] - x + (demo === 'table-widths' ? 15 : 3));
    check(`${demo}: within a pixel, scrolled to the end`, off.every((o) => Math.abs(o) <= 1), JSON.stringify(off));
    await p.mouse.move(x + 20, y); await box.evaluate((e) => { e.scrollLeft -= 8; }); await settle(p);
    const [gx] = await mid(grip(box, n)), line = await box.locator('.sg-table__guide').evaluate((e) => e.getBoundingClientRect().left + 1);
    check(`${demo}: scrolled under the pointer: still there`, Math.abs(gx - x - 20) <= 1 && Math.abs(line - x - 20) <= 1, JSON.stringify({ gx: gx - x - 20, line: line - x - 20 }));
    /* let go: the edge stays; scrolled back, no empty room is left */
    const to = demo === 'table-widths' ? -3 : 6;   /* narrower than at first, and wider than its minimum */
    await p.mouse.move(x + to, y); await p.mouse.up(); await settle(p);
    const [ex] = await mid(grip(box, n));
    check(`${demo}: let go: the edge stays where it was let go`, Math.abs(ex - x - to) <= 1, JSON.stringify({ off: ex - x - to }));
    await box.evaluate((e) => { e.scrollLeft = 0; }); await settle(p);
    check(`${demo}: scrolled back to the start, the table ends at its last column`, await box.evaluate((e) => e.scrollWidth - e.querySelector('table').offsetWidth) === 0, await box.evaluate((e) => `${e.scrollWidth} ${e.querySelector('table').offsetWidth}`));
    await p.close();
  }
});

test('the scroll held after a drag is let go as the box widens: no scroll range is left past the table', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths', { w: 420, h: 844 });
  await box.evaluate((e) => { e.scrollLeft = 9999; }); await settle(p);
  const [x, y] = await aim(p, grip(box, 3));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 18, y, { steps: 4 }); await p.mouse.up(); await settle(p);
  const over = () => box.evaluate((e) => [e.scrollWidth - e.querySelector('table').offsetWidth, Math.round(e.scrollLeft)]);
  const held = await over();
  /* a drag that changes nothing, by coming back or by Escape, leaves it held */
  for (const esc of [false, true]) {
    const [x2, y2] = await aim(p, grip(box, 3));
    await p.mouse.move(x2, y2); await p.mouse.down(); await p.mouse.move(x2 + 12, y2, { steps: 3 }); await settle(p); if (esc) await p.keyboard.press('Escape'); await p.mouse.move(x2, y2, { steps: 3 }); await p.mouse.up(); await settle(p);
    const still = await over(); check(`held after a drag that ${esc ? 'Escape ended' : 'came back'}`, still.join() === held.join(), JSON.stringify({ held, still }));
  }
  /* scrolled back a little past the table's end: no fade over the last column */
  await box.evaluate((e) => { e.scrollLeft = e.querySelector('table').offsetWidth - e.clientWidth; }); await settle(p);
  check('scrolled to the table\'s own end: nothing held, and no fade', (await over())[0] === 0 && !(await box.evaluate((e) => e.hasAttribute('data-sg-more-end'))), JSON.stringify(await over()));
  await box.evaluate((e) => { e.scrollLeft = 9999; }); await settle(p);
  const [x3, y3] = await aim(p, grip(box, 3)); await p.mouse.move(x3, y3); await p.mouse.down(); await p.mouse.move(x3 - 1, y3); await p.mouse.move(x3 - 2, y3); await p.mouse.up(); await settle(p);
  await p.setViewportSize({ width: 1000, height: 844 }); await settle(p); const wide = await over();
  check('held at first, gone in the wider box', held[0] > 0 && held[1] > 0 && wide[0] === 0, JSON.stringify({ held, wide }));
});

test('a table that grows taller as a column that wraps is narrowed', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-groups', { w: 390, h: 844 });
  /* the frozen column wraps here: narrowed, its rows grow, and the guide with them */
  const [x, y] = await aim(p, grip(box, 0));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 50, y, { steps: 5 }); await settle(p);
  const h = await box.evaluate((e) => [e.querySelector('.sg-table__guide').offsetHeight, e.querySelector('table').offsetHeight]);
  await p.mouse.up();
  check('the guide is as tall as the table', h[0] === h[1], h.join());
});

test('an \'auto\' table: no text in any column but the one dragged moves in it, the last column\'s neither', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-auto');
  const texts = () => box.evaluate((e) => [...e.querySelectorAll('tbody:last-of-type tr:first-child > *, thead th')].map((c) => { const r = document.createRange(); r.selectNodeContents(c.querySelector('.sg-table__title') ?? c); const b = r.getBoundingClientRect(); return b.left; }));
  const was = await texts(), [x, y] = await aim(p, grip(box, 0));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 3, y); await p.mouse.move(x, y); const held = await texts(); await p.keyboard.press('Escape'); await p.mouse.up();
  check('begun and back at 0: every text within a pixel of where it was', near(held, was), JSON.stringify({ was, held }));
});

test('a narrowed meter: the bar gives way, and the number stays whole', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-meter');
  const [x, y] = await aim(p, grip(box, 1));
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 300, y, { steps: 5 }); await p.mouse.up(); await settle(p);
  const got = await box.evaluate((e) => [...e.querySelectorAll('tbody td[data-c="1"] .sg-table__meter')].map((m) => ({ num: m.querySelector('.sg-table__meter-num').getBoundingClientRect().width, bar: m.querySelector('.sg-table__meter-bar').getBoundingClientRect().width, w: m.getBoundingClientRect().width })));
  check('at 64 px, the number has all of the cell', got.length > 2 && got.every((g) => g.bar < 1 && g.num >= g.w - 1), JSON.stringify(got));
});

test('the panel open while the window changes: the width shown is the one drawn, and a step starts from it', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  await grip(box, 1).click(); const panel = p.locator('.sg-table__widths'); await panel.waitFor(); await settle(p);
  const shown = async () => (await panel.count()) ? parseInt(await panel.getByRole('spinbutton').inputValue(), 10) : null, w = async () => { const e = (await read(box)).edges; return Math.round(e[1] - e[0]); };
  const before = await shown(); await p.setViewportSize({ width: 1060, height: 900 }); await settle(p);
  if ((await shown()) === null) { await grip(box, 1).click(); await panel.waitFor(); await settle(p); }
  const now = await shown(), drawn = await w(); await panel.getByRole('button').nth(1).click(); await settle(p);
  check('it follows, and widens by 16', before > now + 20 && Math.abs(now - drawn) <= 1 && Math.abs(await w() - now - 16) <= 1, JSON.stringify({ before, now, drawn, after: await w() }));
});

test('a real finger on a grip: up and down scrolls the page, sideways resizes', async ({ newPage }) => {
  if ((process.env.BROWSER ?? 'chromium') !== 'chromium') return check('Chromium only (touch by its protocol)', true);
  const { p, box } = await open(newPage, 'table-widths', { w: 390, h: 844, hasTouch: true, isMobile: true });
  const cdp = await p.context().newCDPSession(p), [x, y] = await aim(p, grip(box, 0)), was = await read(box), top = await p.evaluate(() => scrollY);
  const swipe = async (dx, dy) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] }); for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + dx * i / 8, y: y + dy * i / 8 }] }); await pw.frames?.(p, 1); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(p); };
  await swipe(24, 0); const wide = await read(box);
  check('24 px sideways: 24 px wider', Math.abs(wide.edges[0] - was.edges[0] - 24) <= 1 && await p.evaluate(() => scrollY) === top, JSON.stringify({ was: was.edges, wide: wide.edges }));
  await box.locator('.sg-table__resize').first().evaluate(() => {}); await swipe(0, -120);
  check('120 px up: the page scrolls, and no width changes', await p.evaluate(() => scrollY) > top + 60 && near((await read(box)).edges, wide.edges, 0) && await p.locator('.sg-table__widths').count() === 0, `${top} → ${await p.evaluate(() => scrollY)}`);
});

test('a frozen column made wider than the screen scrolls with the rest, so its grip can be reached; narrowed, it is frozen again', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { w: 390, h: 844 });
  const panel = p.locator('.sg-table__widths'), set = async (v) => { await (await aim(p, grip(box, 0)), grip(box, 0)).click(); await panel.waitFor(); const f = panel.getByRole('spinbutton'); await f.fill(String(v)); await f.press('Enter'); await settle(p); await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' }); await settle(p); };
  await set(500); await box.evaluate((e) => { e.scrollLeft = 400; }); await settle(p);
  const at = () => box.evaluate((e) => { const l = e.getBoundingClientRect().left, c = [...e.querySelectorAll('thead th')].slice(0, 2).map((x) => Math.round(x.getBoundingClientRect().left - l)); return c; });
  const wide = await at(); await set(120); await box.evaluate((e) => { e.scrollLeft = 0; }); await settle(p); await box.evaluate((e) => { e.scrollLeft = 200; }); await settle(p); const back = await at();
  check('500 px: it scrolls, the checkboxes stay; 120 px: frozen after them', wide[0] === 0 && wide[1] < -300 && back[0] === 0 && back[1] === 44, JSON.stringify({ wide, back }));
});

test('a frozen column dragged too wide to stay frozen, in a scrolled table: its edge stays where it was let go', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { w: 390, h: 844 });
  await box.evaluate((e) => { e.scrollLeft = 150; }); await settle(p);
  const g = grip(box, 0), [x, y] = await aim(p, g);
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + 130, y, { steps: 6 }); const [held] = await mid(g); await p.mouse.up(); await settle(p);
  const [end] = await mid(g), s = await box.evaluate((e) => Math.round(e.scrollLeft));
  check('within a pixel of where it was, no longer frozen', Math.abs(held - x - 130) <= 1 && Math.abs(end - held) <= 1 && s === 0, JSON.stringify({ x, held, end, s }));
});

test('a wide column made narrow by its panel while scrolled: the table is in sight, with nothing held past its end', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths', { w: 390, h: 844 });
  const panel = p.locator('.sg-table__widths'), type = async (v) => { const f = panel.getByRole('spinbutton'); await f.fill(String(v)); await f.press('Enter'); await settle(p); };
  await (await aim(p, grip(box, 0)), grip(box, 0)).click(); await panel.waitFor(); await type(1500); await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
  await box.evaluate((e) => { e.scrollLeft = 1300; }); await settle(p);
  await (await aim(p, grip(box, 0)), grip(box, 0)).click(); await panel.waitFor(); await type(64);
  const got = await box.evaluate((e) => ({ past: e.scrollWidth - e.querySelector('table').offsetWidth, s: Math.round(e.scrollLeft), max: e.scrollWidth - e.clientWidth }));
  check('scrolled no further than the table goes', got.past === 0 && got.s <= got.max, JSON.stringify(got));
});

test('…and narrowed again: the edge stays where it is let go, and the column is frozen once the table is back at its start', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { w: 390, h: 844 });
  await grip(box, 0).evaluate(() => {}); await (await aim(p, grip(box, 0)), grip(box, 0)).click(); const panel = p.locator('.sg-table__widths'); await panel.waitFor();
  const f = panel.getByRole('spinbutton'); await f.fill('400'); await f.press('Enter'); await settle(p); await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
  await box.evaluate((e) => { e.scrollLeft = 200; }); await settle(p);
  const g = grip(box, 0), [x, y] = await aim(p, g);
  await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 220, y, { steps: 6 }); const [held] = await mid(g); await p.mouse.up(); await settle(p);
  const [end] = await mid(g), frozen = () => box.evaluate((e) => e.querySelectorAll('thead th')[1].classList.contains('sg-table__sticky'));
  const scrolled = await frozen(); await box.evaluate((e) => { e.scrollLeft = 0; }); await settle(p);
  check('where it was let go; frozen from the start on', Math.abs(held - x + 220) <= 1 && Math.abs(end - held) <= 1 && !scrolled && await frozen(), JSON.stringify({ x, held, end, scrolled }));
});

test('…by its panel, in a scaled table: the header stays where it was, under the panel', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-virtual', { w: 390, h: 844 });
  await p.addStyleTag({ content: '[data-demo="table-virtual"] { transform: scale(0.9); transform-origin: 0 0; }' });
  await box.evaluate((e) => { e.scrollLeft = 150; }); await settle(p);
  const at = () => box.evaluate((e) => { const th = e.querySelectorAll('thead th')[1]; return { l: Math.round(th.getBoundingClientRect().left), frozen: th.classList.contains('sg-table__sticky') }; });
  const was = await at(); await (await aim(p, grip(box, 0)), grip(box, 0)).click(); const panel = p.locator('.sg-table__widths'); await panel.waitFor();
  const f = panel.getByRole('spinbutton'); await f.fill('260'); await f.press('Enter'); await settle(p);
  const now = await at();
  check('it scrolls from now on, and is where it was, the panel open', was.frozen && !now.frozen && Math.abs(now.l - was.l) <= 1 && await panel.count() === 1, JSON.stringify({ was, now }));
});

test('a frozen column too wide from the start, before any resize: it scrolls, its grip in reach', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-auto', { w: 390, h: 844, q: '&frozen=1' });
  await p.addStyleTag({ content: '[data-demo="table-auto"] thead th:first-child .sg-table__title::after { content: ""; display: inline-block; width: 420px; }' }); await settle(p);
  await box.evaluate((e) => { e.scrollLeft = 150; }); await settle(p);
  const l = await box.evaluate((e) => Math.round(e.querySelector('thead th').getBoundingClientRect().left - e.getBoundingClientRect().left));
  check('scrolled with the rest', l === -150, String(l));
});

test('a frozen \'auto\' column wider than the room, once another column has a width: it scrolls, its grip in reach', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-auto', { w: 390, h: 844, q: '&frozen=1' });
  const at = async (x) => { await box.evaluate((e, x) => { e.scrollLeft = x; }, x); await settle(p); return box.evaluate((e) => { const l = e.getBoundingClientRect().left, r = e.querySelector('thead th').getBoundingClientRect(); return [Math.round(r.left - l), Math.round(r.width)]; }); };
  /* a width on the second column; then the first is made wide by its content */
  await (await aim(p, grip(box, 1)), grip(box, 1)).click(); const panel = p.locator('.sg-table__widths'); await panel.waitFor(); await panel.getByRole('button').nth(1).click(); await settle(p); await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
  const narrow = await at(40);
  await p.addStyleTag({ content: '[data-demo="table-auto"] thead th:first-child .sg-table__title::after { content: ""; display: inline-block; width: 420px; }' }); await settle(p);
  const wide = await at(150);
  check('frozen while there is room beside it, not once its content fills the table', narrow[0] === 0 && wide[1] > 390 && wide[0] === -150, JSON.stringify({ narrow, wide }));
});

test('the last column at its narrowest: its sort button keeps 24 px beside the grip', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  const [x, y] = await aim(p, grip(box, 4)); await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x - 400, y, { steps: 5 }); await p.mouse.up(); await settle(p);
  const g = await box.evaluate((e) => { const th = [...e.querySelectorAll('thead th')].at(-1), s = th.querySelector('.sg-table__sortbtn').getBoundingClientRect(), r = th.querySelector('.sg-table__resize').getBoundingClientRect(); return { sort: Math.round(s.width), gap: Math.round(r.left - s.right), title: th.querySelector('.sg-table__title').getBoundingClientRect().width }; });
  check('24 px or more, not under the grip', g.sort >= 24 && g.gap >= 0 && g.title > 0, JSON.stringify(g));
});

test('right to left: the left edge, and a drag to the left widens', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths');
  await box.evaluate((e) => { e.closest('[data-demo]').dir = 'rtl'; }); await settle(p);
  const was = await read(box), [x, y] = await aim(p, grip(box, 1)), off = [];
  await p.mouse.move(x, y); await p.mouse.down();
  for (const d of [-20, -40]) { await p.mouse.move(x + d, y); off.push((await mid(grip(box, 1)))[0] - x - d); }
  const line = await box.locator('.sg-table__guide').evaluate((e) => e.getBoundingClientRect().left + 1);
  await p.mouse.up(); await settle(p); const end = await read(box);
  check('the edge under the pointer, 40 px wider, the columns before it still', off.every((o) => Math.abs(o) <= 1) && Math.abs(line - x + 40) <= 1 && near(end.edges, was.edges.map((e, i) => (i < 1 ? e : e + 40))), JSON.stringify({ off, line: line - x + 40, was, end }));
});

test('a finger: sideways it resizes, a tap opens the panel', async ({ newPage }) => {
  const { p, box } = await open(newPage, 'table-widths', { w: 390, h: 844, hasTouch: true });
  const was = await read(box), g = grip(box, 0);
  const send = (type, x, y) => g.evaluate((e, [type, x, y]) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 5, pointerType: 'touch', isPrimary: true, clientX: x, clientY: y })), [type, x, y]);
  const [x, y] = await mid(g);
  await send('pointerdown', x, y); await send('pointermove', x + 4, y); const small = await read(box);
  await send('pointermove', x + 30, y); const held = await read(box); await send('pointerup', x + 30, y); await settle(p);
  const end = await read(box);
  check('4 px: still a tap; 30 px: 30 px wider', near(small.edges, was.edges, 0) && near(held.edges, was.edges.map((e) => e + 30)) && near(end.edges, held.edges, 0), JSON.stringify({ was, small, held, end }));
  await g.tap(); await settle(p);
  const b = await p.locator('.sg-table__widths').boundingBox();
  check('a tap opens the panel, inside the screen', !!b && b.x >= 11 && b.x + b.width <= 379, JSON.stringify(b));
  check('the grip leaves up and down to the page', await g.evaluate((e) => getComputedStyle(e).touchAction) === 'pan-y');
});
