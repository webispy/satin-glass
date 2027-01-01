// DateTimePicker (#36): the keyboard path through the calendar and the wheels, the bounds of min and max, and the
// two tabs a phone-wide window shows.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/datetime.spec.mjs; or by hand against a served docs build:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/datetime --trace on
// components: Calendar, DateTimePicker, Tabs   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: selection   (categories, for `pnpm e2e:changed`)
//
// Playwright Test (#60), as pickers.spec.mjs: each block is a test on a page of its own; the waits are until the page
// is still (pw.quiet), and for a wheel until its rows and the field stop changing (it chooses 140 ms after it stops).
// The days and the words are the page's locale's or the built-in words (words()), so the suite reads the docs in
// either language (#39).
import { test, check, engine, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';

const Q = process.env.Q || '';
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
const go = async (p) => {
  await p.goto(`${pw.GALLERY}/${Q}#/selection`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 });
  await settle(p, 900);
};
const gone = async (p, loc) => {
  const left = await loc.first().waitFor({ state: 'detached', timeout: 1500 }).then(() => true, () => false);
  if (left) await settle(p, 300);
  return left;
};
const still = async (p, read, ms = 2500) => { let last = await read(), same = 0; const t0 = Date.now(); while (Date.now() - t0 < ms) { await p.waitForTimeout(60); const v = await read(); same = v === last ? same + 1 : 0; last = v; if (same >= 4) break; } return last; };
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
const W = words();
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';   /* Option+Tab in Safari: its Tab skips buttons */
const PANEL = '.sg-datetimepicker-panel';

test.describe('wide', () => {
  test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

  test('date and time: keyboard, bounds and the form', async ({ newPage }) => {
    const p = await newPage();
    await go(p);
    const d = demo(p, 'datetime-more'), field = hook(d, 'button', 'datetime-bounds'), panel = p.locator(PANEL);
    await field.scrollIntoViewIfNeeded(); await settle(p, 300);
    const done = panel.getByRole('button', { name: W.time.done, exact: true });
    await field.click(); await settle(p, 500);
    const focusDay = () => p.evaluate(() => document.activeElement?.getAttribute('data-date'));
    const side = await panel.getAttribute('data-layout');
    check('date and time: a wide window shows the calendar and the wheels side by side, no tabs', side === 'side' && (await panel.getByRole('tab').count()) === 0, side);
    check('date and time: an empty field opens with Done disabled and focus on a day', await done.isDisabled() && /^2026-12-/.test(await focusDay() ?? ''), await focusDay());
    /* the first day the bounds allow, from the keyboard: the 23rd is before min */
    const disabled23 = await panel.locator('.sg-day[data-date="2026-12-23"]').evaluate((b) => b.disabled || b.getAttribute('aria-disabled') === 'true');
    await panel.locator('.sg-day[data-date="2026-12-24"]').focus();
    await p.keyboard.press('Enter'); await settle(p, 300);
    const hour = panel.getByRole('spinbutton', { name: W.time.hour, exact: true });
    const hv = await still(p, () => hour.getAttribute('aria-valuenow'));
    check('date and time: days before min are disabled; Enter on min\'s day picks it, keeps the focus there and moves the time up to min (15:00)',
      disabled23 && (await focusDay()) === '2026-12-24' && hv === '3' && !(await done.isDisabled()), `${disabled23} / ${await focusDay()} / hour ${hv}`);
    /* on to the wheels and down an hour: 14 o'clock is before min, so the wheel stays */
    await hour.focus();
    await p.keyboard.press('ArrowDown'); await settle(p, 300);
    const hv2 = await still(p, () => hour.getAttribute('aria-valuenow'));
    check('date and time: an hour before min is passed over', hv2 === '3', hv2);
    await p.keyboard.press('ArrowUp'); await settle(p, 300);
    await still(p, () => field.textContent());
    await p.keyboard.press('Enter'); await gone(p, panel);
    const shown = (await field.textContent()).trim();
    const want = await p.evaluate((l) => new Intl.DateTimeFormat(l, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 24, 16, 0)), L('en-US', 'ko-KR'));
    check('date and time: Enter on a wheel takes the draft, writes it in the locale\'s format and gives the focus back',
      (await panel.count()) === 0 && shown === want && (await field.evaluate((e) => e === document.activeElement)), `${shown} / ${want}`);
    /* Escape drops a draft */
    await field.click(); await settle(p, 500);
    await hour.focus(); await p.keyboard.press('ArrowUp'); await settle(p, 300);
    const drafted = await still(p, () => field.textContent());
    await p.keyboard.press('Escape'); await gone(p, panel);
    check('date and time: Escape drops the draft', drafted.trim() !== shown && (await field.textContent()).trim() === shown, `${drafted} → ${await field.textContent()}`);
    /* Tab past Done takes a turned draft */
    await field.click(); await settle(p, 500);
    await hour.focus(); await p.keyboard.press('ArrowUp'); await settle(p, 300);
    const drafted2 = (await still(p, () => field.textContent())).trim();
    for (let i = 0; i < 6 && (await panel.count()) > 0; i++) { await p.keyboard.press(TAB); await settle(p, 150); }
    await gone(p, panel);
    check('date and time: Tab out of the panel takes the turned draft', (await panel.count()) === 0 && (await field.textContent()).trim() === drafted2 && drafted2 !== shown, `${shown} → ${drafted2}`);
    /* the form's value */
    const value = await p.evaluate(() => document.querySelector('[data-demo="datetime"] input[name="departure"]')?.value ?? null);
    check('date and time: an untouched field submits nothing', value === '', String(value));
    check('date and time: 24-hour field writes its default value', /18:30/.test(await hook(d, 'button', 'datetime-24h').textContent()));
  });
});

test.describe('phone', () => {
  test.use({ pageOptions: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } });

  /* #610 R-124: a phone on its side */
  test('date and time: a window too low for the panel', async ({ newPage }) => {
    const p = await newPage({ viewport: { width: 640, height: 320 } });
    await go(p);
    const field = hook(demo(p, 'datetime-more'), 'button', 'datetime-bounds'), panel = p.locator(PANEL);
    await field.scrollIntoViewIfNeeded(); await settle(p, 300);
    await field.click(); await settle(p, 500);
    const read = () => panel.evaluate((d) => {
      const r = d.getBoundingClientRect(), a = d.querySelector('.sg-timepicker-panel__actions').getBoundingClientRect(), sc = d.querySelector('.sg-datetimepicker-panel__parts, .sg-datetimepicker-panel__tabs');
      return { top: r.top, bottom: r.bottom, actions: [a.top, a.bottom], over: sc.scrollHeight - sc.clientHeight, side: sc.scrollWidth - sc.clientWidth, area: sc.getBoundingClientRect().bottom };
    });
    const g = await read();
    check('a low window: the panel stands inside it, Cancel and Done in sight', g.top >= 11 && g.bottom <= 309 && g.actions[0] > g.top && g.actions[1] <= g.bottom, JSON.stringify(g));
    check('a low window: the calendar and the wheels scroll above them, not sideways', g.over > 20 && g.side <= 0, JSON.stringify(g));
    /* opened on a day: it is in sight, above the actions; and the head is there at the top of the scroll */
    const day = await p.evaluate(() => { const r = document.activeElement.getBoundingClientRect(); return { day: document.activeElement.getAttribute('data-date'), t: r.top, b: r.bottom }; });
    check('a low window: the day with the focus is in sight', !!day.day && day.t >= g.top && day.b <= g.actions[0] + 12, JSON.stringify({ day, g }));
    const head = await panel.evaluate((d) => { const sc = d.querySelector('.sg-datetimepicker-panel__parts'); if (!sc) return null; sc.scrollTop = 0; return d.querySelector('.sg-calendar__head').getBoundingClientRect().top - d.getBoundingClientRect().top; });
    check('a low window: scrolled to the top, the month and the year are whole', head !== null && head >= 8, String(head));
    const last = panel.locator('.sg-day').last();
    await last.scrollIntoViewIfNeeded(); await settle(p, 200);
    const l = await last.boundingBox(), h = await read();
    check('a low window: the last day can be reached, above the actions', l.y > h.top && l.y + l.height <= h.actions[0] + 12, JSON.stringify({ l, h }));
    await p.keyboard.press('Escape'); await settle(p, 300);
  });

  /* with a mouse: a narrow touch screen opens a sheet instead (picker-sheet.spec.mjs) */
  test('date and time: two tabs at a phone\'s width', async ({ newPage }) => {
    const p = await newPage({ hasTouch: false, isMobile: false });
    await go(p);
    const d = demo(p, 'datetime-more'), field = hook(d, 'button', 'datetime-24h'), panel = p.locator(PANEL);
    await field.scrollIntoViewIfNeeded(); await settle(p, 300);
    await field.click(); await settle(p, 500);
    const tabs = await panel.getByRole('tab').allTextContents();
    const box = await panel.boundingBox();
    check('date and time: the panel shows the date and the time as two tabs and fits the window',
      JSON.stringify(tabs) === JSON.stringify([W.dateTime.date, W.dateTime.time]) && box && box.x >= 0 && box.x + box.width <= 390 && box.y + box.height <= 844,
      `${JSON.stringify(tabs)} ${JSON.stringify(box)}`);
    await panel.getByRole('tab', { name: W.dateTime.time, exact: true }).click(); await settle(p, 300);
    const hour = panel.getByRole('spinbutton', { name: W.time.hour, exact: true });
    const visible = await hour.isVisible(), calendarHidden = !(await panel.locator('.sg-calendar').isVisible());
    check('date and time: the time tab shows the wheels at the value (18), the calendar out of sight', visible && calendarHidden && (await hour.getAttribute('aria-valuenow')) === '18', `${visible} / ${calendarHidden}`);
    await hour.focus(); await p.keyboard.press('ArrowUp'); await settle(p, 300);
    await still(p, () => field.textContent());
    await panel.getByRole('button', { name: W.time.done, exact: true }).click(); await gone(p, panel);
    check('date and time: Done in the time tab takes the time with the day kept', /19:30/.test(await field.textContent()) && (await panel.count()) === 0, await field.textContent());
    /* the minutes turned four rows (30 to 34) and the tab changed before they settle */
    await field.click(); await settle(p, 500);
    await panel.getByRole('tab', { name: W.dateTime.time, exact: true }).click(); await settle(p, 300);
    const minute = panel.getByRole('spinbutton', { name: W.time.minute, exact: true });
    /* in one go: a frame in between could let the wheel settle first */
    const date = await panel.getByRole('tab', { name: W.dateTime.date, exact: true }).elementHandle();
    const at = await minute.evaluate((el, tab) => {
      el.dispatchEvent(new WheelEvent('wheel', { deltaY: 144, bubbles: true }));
      el.scrollTop += 144;
      const row = Math.round(el.scrollTop / 36);
      tab.click();
      return row;
    }, date);
    await settle(p, 300);
    await panel.getByRole('button', { name: W.time.done, exact: true }).click(); await gone(p, panel);
    check('date and time: the minute turned to is taken when the tab changes before the wheel settles', at === 34 && /19:34/.test(await field.textContent()), `${at} / ${await field.textContent()}`);
  });
});
