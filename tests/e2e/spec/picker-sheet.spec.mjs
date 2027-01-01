// The date and time pickers as a bottom sheet on a narrow touch screen (#914): sizes for a finger, the tabs that say
// what is chosen, a range's band at the larger day, a wheel turned by hand, and the ways out.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/picker-sheet.spec.mjs
// components: DatePicker, DateRangePicker, DateTimePicker, Sheet, TimePicker   (for `pnpm e2e:affected`)
// covers: selection, overlays   (categories, for `pnpm e2e:changed`)
import { test, check, engine, Q, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';

const W = words();
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: true }) };
const SHEET = '.sg-picker-sheet', POPOVER = '.sg-datepicker-panel, .sg-timepicker-panel, .sg-datetimepicker-panel';
const quiet = (p) => pw.quiet(p, { max: 3000 });
const go = async (newPage, o = {}) => {
  const p = await newPage({ ...PHONE, ...o });
  await p.goto(`${pw.GALLERY}/${Q()}#/selection`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo="datetime"]'), null, { max: 10000 });
  await quiet(p);
  return p;
};
const at = (p, demo, id) => (id ? hook(p.locator(`[data-demo="${demo}"]`), 'button', id) : p.locator(`[data-demo="${demo}"] .sg-select`).first());
const open = async (p, f) => { await f.scrollIntoViewIfNeeded(); await quiet(p); await f.tap(); await p.locator(SHEET).waitFor({ timeout: 3000 }); await quiet(p); };
const gone = (p) => p.locator(SHEET).waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false);
const box = (l) => l.evaluate((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const near = (a, b, by = 0.6) => Math.abs(a - b) <= by;

test('sizes for a finger, and nothing cut, at 390 and 320 px', async ({ newPage }) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const p = await go(newPage, { viewport: { width, height } });
    await open(p, at(p, 'datetime', 'departure'));
    const g = await p.locator(SHEET).evaluate((s) => {
      const R = (e) => e.getBoundingClientRect(), r = R(s), sc = s.querySelector('.sg-sheet__body'), d = R(s.querySelector('.sg-day')), c = R(s.querySelector('.sg-calendar__grid td'));
      return { side: [r.left, innerWidth - r.right], bottom: innerHeight - r.bottom, top: r.top, over: sc.scrollWidth - sc.clientWidth, day: [d.width, d.height], cell: [c.width, c.height],
        buttons: [...s.querySelectorAll('.sg-sheet__header .sg-button, .sg-calendar__nav .sg-button')].map((e) => R(e).height), tabs: [...s.querySelectorAll('[role="tab"]')].map((e) => [R(e).width, R(e).height, e.scrollWidth - e.clientWidth]) };
    });
    check(`${width}: the sheet stands 12 px inside the window`, near(g.side[0], 12) && near(g.side[1], 12) && near(g.bottom, 12) && g.top >= 40, JSON.stringify(g));
    check(`${width}: a day is round, within its column, in rows of 44`, near(g.day[0], g.day[1]) && g.day[0] <= g.cell[0] + 0.1 && near(g.day[0], Math.min(42, g.cell[0]), 1.1) && near(g.cell[1], 44), JSON.stringify(g));
    check(`${width}: Cancel, Done and the arrows are 44 high`, g.buttons.length === 4 && g.buttons.every((h) => near(h, 44)), JSON.stringify(g.buttons));
    check(`${width}: two tabs of one width, their words whole, nothing sideways`, g.tabs.length === 2 && near(g.tabs[0][0], g.tabs[1][0], 1) && g.tabs.every((t) => t[1] >= 44 && t[2] <= 0) && g.over <= 0, JSON.stringify(g));
  }
});

test('a date and a time: the tabs say both, the sheet keeps its height, Done takes them', async ({ newPage }) => {
  const p = await go(newPage), f = at(p, 'datetime-more', 'datetime-24h'), s = p.locator(SHEET);
  await open(p, f);
  const tab = (i) => s.getByRole('tab').nth(i), read = (i) => tab(i).textContent();
  check('the tabs carry their names and the value', (await read(0)).startsWith(W.dateTime.date) && /24/.test(await read(0)) && (await read(1)).startsWith(W.dateTime.time) && /18:30/.test(await read(1)), `${await read(0)} | ${await read(1)}`);
  const first = await p.evaluate(() => document.activeElement?.getAttribute('data-date'));
  check('the focus starts on the chosen day', first === '2026-12-24', String(first));
  const before = await box(s);
  await tab(1).tap(); await quiet(p);
  const after = await box(s);
  check('the sheet does not move between the tabs', near(before.y, after.y) && near(before.h, after.h), JSON.stringify({ before, after }));
  await s.getByRole('spinbutton', { name: W.time.hour, exact: true }).press('ArrowUp');
  await pw.until(p, () => /19:30/.test(document.querySelectorAll('.sg-picker-sheet [role="tab"]')[1].textContent), null, { max: 3000 });
  check('a wheel turned is said in its tab', /19:30/.test(await read(1)), await read(1));
  await s.getByRole('button', { name: W.time.done, exact: true }).tap();
  check('Done closes the sheet with the time', await gone(p) && /19:30/.test(await f.textContent()), await f.textContent());
});

test('a swipe down and a tap outside drop the change, and give the focus back', async ({ newPage }) => {
  const p = await go(newPage), f = at(p, 'time', 'hour24'), s = p.locator(SHEET);
  for (const way of ['swipe', 'scrim']) {
    await open(p, f);
    await s.getByRole('spinbutton', { name: W.time.hour, exact: true }).press('ArrowUp'); await quiet(p);
    if (way === 'scrim') await p.touchscreen.tap(195, 20);
    else {
      const b = await box(s.locator('[data-sg-drag]'));
      await p.mouse.move(195, b.y + 12); await p.mouse.down();
      for (let i = 1; i <= 8; i++) { await p.mouse.move(195, b.y + 12 + i * 30); await p.waitForTimeout(16); }
      await p.mouse.up();
    }
    check(`${way}: closed, the time as it was`, await gone(p) && /18:45/.test(await f.textContent()), await f.textContent());
    const back = await f.evaluate((e) => document.activeElement === e);
    check(`${way}: the focus is on the field`, back);
  }
});

test('a wheel scrolled does not move the sheet', async ({ newPage }) => {
  const p = await go(newPage), f = at(p, 'time', 'hour24'), s = p.locator(SHEET);
  await open(p, f);
  const before = await box(s);
  const touch = await s.evaluate((e) => ({ wheel: getComputedStyle(e.querySelector('.sg-wheel__scroller')).touchAction, body: getComputedStyle(e.querySelector('.sg-sheet__body')).touchAction, row: e.querySelector('.sg-wheel__item').offsetHeight }));
  check('the wheel scrolls up and down in rows of 44', touch.wheel === 'pan-y' && touch.body === 'pan-y' && touch.row === 44, JSON.stringify(touch));
  await s.locator('.sg-wheel__scroller').first().evaluate((e) => { e.scrollTop += 44; });
  await pw.until(p, () => document.querySelector('.sg-picker-sheet .sg-wheel__scroller').getAttribute('aria-valuenow') === '19', null, { max: 3000 });
  check('a scroll of one row is the next hour', (await s.locator('.sg-wheel__scroller').first().getAttribute('aria-valuenow')) === '19');
  const after = await box(s);
  check('the sheet stays', near(before.y, after.y), JSON.stringify({ before, after }));
});

test('a range: one month, and the band as high as the days, from circle to circle', async ({ newPage }) => {
  for (const [width, height] of [[390, 844], [320, 568]]) {
    const p = await go(newPage, { viewport: { width, height } }), s = p.locator(SHEET);
    await open(p, p.locator('[data-demo="range"] .sg-select').nth(1));
    check(`${width}: one month`, (await s.getByRole('grid').count()) === 1);
    await s.getByRole('button', { name: W.date.next, exact: true }).tap(); await quiet(p);
    /* two days of one week, both free */
    const row = s.locator('tbody tr').nth(1).locator('.sg-day');
    await row.nth(1).tap(); await quiet(p);
    const from = await box(row.nth(1)), to = await box(row.nth(4));
    /* the last the band was seen at before the sheet left the page; across, the sheet does not move as it leaves */
    const seen = await row.nth(4).evaluate(async (e) => {
      e.click();
      let last = null;
      for (const t0 = performance.now(); performance.now() - t0 < 3000;) {
        await new Promise((r) => requestAnimationFrame(r));
        const b = [...document.querySelectorAll('.sg-picker-sheet .sg-calendar__seg')].find((x) => x.style.display === 'block')?.getBoundingClientRect();
        if (b) last = { x: b.x, w: b.width, h: b.height }; else if (last) break;
      }
      return last;
    });
    check(`${width}: the band is as high as a day and runs from the first circle's edge to the last's`,
      !!seen && near(seen.h, from.h, 1) && near(seen.x, from.x, 1) && near(seen.x + seen.w, to.x + to.w, 1), JSON.stringify({ seen, from, to }));
    check(`${width}: the end closes the sheet`, await gone(p));
  }
});

/* a real finger (CDP): what a scroll set by script cannot show, that the gesture reaches the wheel and not the sheet */
test('a finger turns a wheel and Done takes it at once; the same finger on the handle closes the sheet', async ({ newPage }) => {
  test.skip(engine !== 'chromium', 'touch gestures are sent through CDP');
  const p = await go(newPage), f = at(p, 'time', 'hour24'), s = p.locator(SHEET), cdp = await p.context().newCDPSession(p);
  /* `rest`: the finger stands still before it lifts, so the wheel is not flung: in CI's Chromium (Linux) a
     tap on Done while the fling ran stopped the fling and got no click */
  const finger = async (x, y, dy, rest = 0, n = 8) => {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= n; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y + (dy * i) / n }] }); await p.waitForTimeout(16); }
    if (rest) await p.waitForTimeout(rest);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await open(p, f);
  const before = await box(s), w = await box(s.locator('.sg-wheel__scroller').first());
  let moved = 0;
  await finger(w.x + w.w / 2, w.y + w.h / 2 + 60, -110, 200);
  moved = Math.abs((await box(s)).y - before.y);
  await s.getByRole('button', { name: W.time.done, exact: true }).tap();
  await gone(p);
  const text = await f.textContent(), hour = +(/(\d+):45/.exec(text)?.[1] ?? -1);
  check('the wheel followed the finger, the sheet did not, and Done took the hour', hour > 18 && moved < 1, `${text} / moved ${moved}`);
  await open(p, f);
  const b = await box(s);
  await finger(b.x + b.w / 2, b.y + 12, 240);
  check('from the handle: the sheet closes, the time as it was', await gone(p) && (await f.textContent()) === text, await f.textContent());
});

/* the longest words: September with a year, and a day in another year, in the sheet's tab */
test('long months and dates at 320 px', async ({ newPage }) => {
  const p = await go(newPage, { viewport: { width: 320, height: 568 } }), s = p.locator(SHEET);
  for (const id of ['datetime-24h', 'datetime-other-locale']) {
    const g = at(p, 'datetime-more', id);
    await open(p, g);
    let worst = { gap: 99, cut: 0 };   /* each the worst of the twelve */
    for (let i = 0; i < 12; i++) {
      await s.locator('.sg-calendar__nav .sg-button').nth(1).tap(); await quiet(p);
      const r = await s.evaluate((e) => { const c = [...e.querySelectorAll('.sg-calendar__chip')], n = e.querySelector('.sg-calendar__nav .sg-button').getBoundingClientRect();
        return { gap: n.left - Math.max(...c.map((x) => x.getBoundingClientRect().right)), cut: Math.max(...c.map((x) => x.firstElementChild.scrollWidth - x.firstElementChild.clientWidth)) }; });
      worst = { gap: Math.min(worst.gap, r.gap), cut: Math.max(worst.cut, r.cut) };
    }
    check(`${id}: twelve months, none cut or under the arrows`, worst.gap >= 0 && worst.cut <= 0, JSON.stringify(worst));
    await s.locator('.sg-day:not([aria-disabled="true"])').nth(28).tap(); await quiet(p);
    const tab = await s.locator('.sg-picker-sheet__tab').first().evaluate((e) => { const l = e.closest('.sg-tabs__label'), b = e.querySelector('b').getBoundingClientRect(), r = l.getBoundingClientRect(); return { text: e.textContent, over: l.scrollWidth - l.clientWidth, in: b.left >= r.left - 0.5 && b.right <= r.right + 0.5 }; });
    check(`${id}: a day in another year is whole in its tab`, tab.in && tab.over <= 0, JSON.stringify(tab));
    await s.getByRole('button', { name: id === 'datetime-24h' ? W.cancel : L('취소', 'Cancel'), exact: true }).tap(); await gone(p);
  }
});

test('a mouse, or a wider touch screen, keeps the popover', async ({ newPage }) => {
  for (const [name, o] of [['a narrow window with a mouse', { hasTouch: false, isMobile: false }], ['a touch screen 600 px wide', { viewport: { width: 600, height: 844 } }]]) {
    const p = await go(newPage, o), f = at(p, 'date', 'visit');
    await f.scrollIntoViewIfNeeded(); await quiet(p); await f.click(); await p.locator(POPOVER).waitFor({ timeout: 3000 });
    check(`${name}: a popover`, (await p.locator(SHEET).count()) === 0);
  }
});

/* the name is the app's: a word longer than the room between the buttons */
test('a long name stays between Cancel and Done, in two lines', async ({ newPage }) => {
  const p = await go(newPage, { viewport: { width: 320, height: 568 } }), s = p.locator(SHEET);
  await open(p, at(p, 'datetime', 'departure'));
  const g = await s.evaluate((e) => {
    const t = e.querySelector('.sg-sheet__title'), R = (x) => x.getBoundingClientRect(), [a, b] = e.querySelectorAll('.sg-sheet__header > .sg-button');
    t.firstElementChild.textContent = 'InternationalDepartureTimestampWithATimeZoneThatNobodyAskedFor';
    return { left: R(t).left - R(a).right, right: R(b).left - R(t).right, lines: Math.round(R(t).height / parseFloat(getComputedStyle(t).lineHeight)) };
  });
  check('the name is clear of both buttons', g.left >= 0 && g.right >= 0 && g.lines === 2, JSON.stringify(g));
});
