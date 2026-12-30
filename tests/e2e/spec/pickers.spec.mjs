// Wheels, time and weekday pickers, the calendar's month / year wheels, and the navigation stack.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/pickers.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/pickers -g 'time picker' --trace on
//   (Q for settings, as run.mjs sets it for the variants: Q='?rm=1'; a test that takes none of some settings says so,
//   with `pins`, and is left out where the run sets no other)
// components: Button, Calendar, ChoiceList, DatePicker, ListItem, NavigationPage, Switch, TimePicker, TimeWheel, WeekdayPicker   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: selection, navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order; the checks are the suite's own lines, with the same names. The
// waits are until the page is still (pw.quiet); a wheel's choice, which it makes 140 ms after its scrolling stops
// (a timer quiet cannot see), until its rows and the value it shows stop changing; a closed panel until it has left
// the page; the navigation stack until it is no longer marked as moving. Left fixed, each with its reason: the pace
// of a drag's steps and its pause before the release (no fling). The times, the days and the words are the page's
// locale's (Intl, in the page) or the demos' own (L), so the suite reads the docs in either language (#39). The page
// errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, engine, pins, withQ, Q, MOTION, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

const reduced = () => /rm=1/.test(Q());
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
const go = async (p, id) => {
  await p.goto(`${pw.GALLERY}/${Q()}#/${id}`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 });
  await settle(p, 900);
};
/* after a step that closes a panel: until it has left the page (1.5 s at most), then still. A panel still there then
   is read at once by the check after it */
const gone = async (p, loc) => {
  const left = await loc.first().waitFor({ state: 'detached', timeout: 1500 }).then(() => true, () => false);
  if (left) await settle(p, 300);
  return left;
};
/* until a reading stops changing (a wheel settling, a page sliding): four reads 60 ms apart alike, longer than the
   140 ms a wheel waits after its scrolling before it chooses */
const still = async (p, read, ms = 2500) => { let last = await read(), same = 0; const t0 = Date.now(); while (Date.now() - t0 < ms) { await p.waitForTimeout(60); const v = await read(); same = v === last ? same + 1 : 0; last = v; if (same >= 4) break; } return last; };
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
/* the run's locale, for the formats a check reads */
const LOC = L('en-US', 'ko-KR');
/* the built-in words, in the language the run reads the docs in */
const W = words();
/* a day's full name as the weekday picker takes it from the platform (Intl in the page, 0 = Sunday), in the run's language */
const dayName = (p, d) => p.evaluate(([l, d]) => new Intl.DateTimeFormat(l, { weekday: 'long' }).format(new Date(2023, 0, 1 + d)), [LOC, d]);
/* a time as the demos write it (Intl in the page, so that its words and spaces are the page's) */
const clock = (p, h, m, l = LOC) => p.evaluate(([l, h, m]) => new Intl.DateTimeFormat(l, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h, m)), [l, h, m]);
/* the hour and the minutes of a shown time, in either language's order */
const hourOf = (s) => +(s.match(/(\d{1,2}):\d\d/)?.[1] ?? NaN), minOf = (s) => +(s.match(/:(\d\d)/)?.[1] ?? NaN);
/* a 12-hour time on the 5-minute step, as the field shows it: the hour, the minutes and one of the period words
   (PER, the page's), in the run's language's order */
const isTime = (s, PER) => { const t = s.replace(/\s/g, ' ').trim(), per = `(${PER.join('|')})`; return new RegExp(L(`^\\d{1,2}:\\d[05] ${per}$`, `^${per} \\d{1,2}:\\d[05]$`)).test(t); };
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';   /* Option+Tab in Safari: its Tab skips buttons */
/* PageUp / PageDown as plain key events: Playwright on macOS also sends them as scroll-page editing commands, which
   scroll a focused scroller even when the page prevents the key (a real keyboard does not) */
const pageKey = (loc, key) => loc.evaluate((e, key) => e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })), key);
/* the row under the band sits exactly in it */
const aligned = (wheel) => wheel.evaluate((w) => { const sc = w.querySelector('.sg-wheel__scroller'), r = sc.getBoundingClientRect(), h = sc.firstElementChild.offsetHeight; const i = Math.round(sc.scrollTop / h); const row = sc.children[i].getBoundingClientRect(); return Math.abs((row.top + row.bottom) / 2 - (r.top + r.bottom) / 2) <= 1 && Math.abs(sc.scrollTop - i * h) <= 1; });

/* ================================================================ Clear in the open panel (#607) */
/* a value picked, the panel opened again and Clear pressed by keyboard: the field is empty and has the focus, what it
   submits is empty, and Clear is not there in a panel opened without a value. The button is whole inside the panel */
test('pickers cleared', async ({ newPage }) => {
  for (const width of [1280, 390]) {
    const p = await newPage({ viewport: { width, height: 900 } });
    await go(p, 'selection');
    for (const [id, name, cls] of [['visit', 'visit', 'datepicker'], ['meet', 'meet', 'timepicker'], ['departure', 'departure', 'datetimepicker']]) {
      const field = p.locator(`button[data-case="${id}"]`), panel = p.locator(`.sg-${cls}-panel`), clear = panel.locator('.sg-picker-clear');
      const value = () => p.locator(`input[type="hidden"][name="${name}"]`).inputValue();
      await field.scrollIntoViewIfNeeded(); await settle(p, 300);
      const empty = await field.textContent();
      await field.click(); await settle(p, 500);
      const without = await clear.count();
      if (cls === 'timepicker') { const first = await p.evaluate(() => { const w = document.activeElement; return w.getAttribute('aria-valuenow') === w.getAttribute('aria-valuemin'); }); await p.keyboard.press(first ? 'ArrowUp' : 'ArrowDown'); await settle(p, 500); } else await panel.locator('.sg-day:not([disabled]):not([aria-disabled="true"])').last().click();
      if (cls !== 'datepicker') await panel.getByRole('button', { name: W.time.done, exact: true }).click();
      await gone(p, panel);
      const chosen = await value();
      await field.click(); await settle(p, 500);
      const inside = await clear.evaluate((b) => { const r = b.getBoundingClientRect(); let q = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
        /* what is left of the page by everything it is in that clips */
        for (let e = b.parentElement; e; e = e.parentElement) if (getComputedStyle(e).overflowY !== 'visible') { const c = e.getBoundingClientRect(); q = { left: Math.max(q.left, c.left), top: Math.max(q.top, c.top), right: Math.min(q.right, c.right), bottom: Math.min(q.bottom, c.bottom) }; }
        return b.textContent.trim() + (r.height >= 24 && r.width >= 24 && r.left >= q.left && r.top >= q.top && r.right <= q.right && r.bottom <= q.bottom && b.scrollWidth <= b.clientWidth && b.scrollHeight <= b.clientHeight ? '' : ' cut'); });
      await clear.focus(); await p.keyboard.press('Enter');
      const left = await gone(p, panel);
      const end = { value: await value(), text: await field.textContent(), focus: await field.evaluate((e) => e === document.activeElement) };
      check(`${id} at ${width} px: Clear shows with a value only, whole; it empties the field, closes the panel and gives the focus back`,
        without === 0 && chosen !== '' && inside === W.clear && left && end.value === '' && end.text === empty && end.focus, JSON.stringify({ without, chosen, inside, left, ...end }));
    }
    await p.close();
  }
});

/* ================================================================ wheels (the alarm's time wheel) */
test('wheels', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const a = demo(p, 'alarm'); await a.scrollIntoViewIfNeeded(); await settle(p, 300);
  /* the value commits when a wheel comes to rest: wait on the wheels' positions as well as the text */
  const shown = () => a.locator('.alarm-time').textContent();
  const rest = async () => { await settle(p, 300); await still(p, () => a.evaluate((x) => [...x.querySelectorAll('.sg-wheel__scroller')].map((e) => e.scrollTop).join(',') + x.querySelector('.alarm-time').textContent), 4000); await settle(p, 250); };
  const hour = a.getByRole('spinbutton', { name: W.time.hour, exact: true }), minute = a.getByRole('spinbutton', { name: W.time.minute, exact: true }), period = a.getByRole('spinbutton', { name: W.time.period, exact: true });
  /* the hour and minute columns, by their spinbuttons (their order follows the locale: 오전/오후 comes first in Korean) */
  const column = (name) => a.locator('.sg-wheel').filter({ has: p.getByRole('spinbutton', { name, exact: true }) });
  const hourWheel = column(W.time.hour), minuteWheel = column(W.time.minute);
  const t0 = await shown();
  await hour.focus(); await p.keyboard.press('ArrowUp'); await rest();
  check('wheel: ArrowUp raises the value one row (as a spinbutton) and the value follows', (await shown()) === await clock(p, 8, 30) && (await hour.getAttribute('aria-valuetext')) === '8', `${t0} → ${await shown()}`);
  await pageKey(hour, 'PageDown'); await rest();
  check('wheel: PageDown lowers it several rows (3 hours)', (await shown()) === await clock(p, 5, 30), await shown());
  await minute.focus(); await p.keyboard.type('45'); await rest();
  check('wheel: typing digits goes to that row', (await shown()) === await clock(p, 5, 45), await shown());
  /* the mouse wheel scrolls the column; it lands on a row, in the band */
  const mb = await minute.boundingBox();
  await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.wheel(0, 36 * 3);
  /* the wheel's scroll can come after the call returns (the wheel listens for it up to 500 ms): until the minute has
     left :45 (3 s at most), then at rest */
  for (const t0 = Date.now(); Date.now() - t0 < 3000 && minOf(await shown()) === 45;) await p.waitForTimeout(50);
  await rest();
  /* how far one wheel turn goes is the platform's; it moves on and lands on a row */
  const mAfter = minOf(await shown());
  check('wheel: the mouse wheel scrolls it and it comes to rest on a row, in the band', mAfter > 45 && mAfter <= 52 && await aligned(minuteWheel), `${await shown()}, aligned ${await aligned(minuteWheel)}`);
  /* a click on a row brings that row to the band */
  const rows = hourWheel.locator('.sg-wheel__item');
  await rows.filter({ hasText: /^7$/ }).click(); await rest();
  check('wheel: clicking a row brings it to the band', (await shown()) === await clock(p, 7, mAfter), await shown());
  /* a mouse drags the column (slowly: no fling). Fixed: the pace of the hand, 16 ms a step, and a still moment
     before the release, which tells the wheel there is no fling */
  const hb = await hourWheel.boundingBox();
  await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 12; i++) { await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 - i * 6); await p.waitForTimeout(16); }
  await p.waitForTimeout(150); await p.mouse.up(); await rest();
  check('wheel: dragging with the mouse turns it by as many rows as it moved (the release is not a click on the grabbed row)', (await shown()) === await clock(p, 9, mAfter) && await aligned(hourWheel), await shown());
  await period.focus(); await p.keyboard.press('ArrowUp'); await rest();
  check('wheel: the period column turns 오전 into 오후 (same hour)', (await shown()) === await clock(p, 21, mAfter), await shown());
  /* the drum: the row in the band is solid, rows further away fade */
  const op = await hourWheel.evaluate((w) => { const sc = w.querySelector('.sg-wheel__scroller'), h = sc.firstElementChild.offsetHeight, i = Math.round(sc.scrollTop / h); return [0, 1, 2].map((d) => +getComputedStyle(sc.children[i + d].firstElementChild).opacity); });
  check('wheel: rows bend away from the band (solid in it, fading with distance)', op[0] > 0.99 && op[1] < op[0] && op[2] < op[1], JSON.stringify(op));
});

/* ================================================================ the drum's ends (#600): in the default themes a mask fades the rows towards the
   top and the bottom of each column; a high-contrast theme draws no mask, so its outer rows keep the opacity their
   distance from the band leaves them (the mask on top of that left them at about a third of it). Read on the alarm's
   wheels in the page and on a time picker's in its panel, which a portal draws outside the page. Each of the four
   themes on a page of its own, whatever theme Q names (reduced transparency is taken from it) */
for (const [name, q] of [['light', 'mode=light'], ['dark', 'mode=dark'], ['light-hc', 'mode=light&hc=1'], ['dark-hc', 'mode=dark&hc=1']]) test(`wheels: the drum's ends, ${name}`, pins('mode', 'hc', ...MOTION), async ({ newPage }) => {
  const p = await newPage();
  await p.goto(`${pw.GALLERY}/${withQ(q, ['mode', 'hc'])}#/selection`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo="alarm"] .sg-wheel__scroller'), null, { max: 10000 });
  await settle(p, 900);
  /* the theme the columns are drawn in, and each column's mask: the standard property, or the prefixed one where an
     engine computes only that */
  const ends = (cols) => cols.evaluateAll((es) => ({ theme: es[0]?.closest('[data-sg-theme]')?.dataset.sgTheme, masks: es.map((sc) => { const s = getComputedStyle(sc); return s.maskImage || s.webkitMaskImage || ''; }) }));
  const inPage = await ends(demo(p, 'alarm').locator('.sg-wheel__scroller'));
  const field = hook(demo(p, 'time'), 'button', 'meet');
  await field.scrollIntoViewIfNeeded(); await field.click();
  const cols = p.locator('.sg-timepicker-panel .sg-wheel__scroller');
  await cols.first().waitFor({ timeout: 3000 }).catch(() => {}); await settle(p, 500);
  const inPanel = await ends(cols);
  const hc = name.endsWith('-hc'), want = hc ? (m) => m === 'none' : (m) => /^linear-gradient\(/.test(m) && m.includes('22%') && m.includes('78%');
  check(`wheel, ${name}: ${hc ? 'no mask at the drum\'s ends' : 'the drum\'s ends fade by the mask, as before'}, in the page and in a time picker's panel (#600)`,
    [inPage, inPanel].every((e) => e.theme === name && e.masks.length >= 2 && e.masks.every(want)), JSON.stringify({ inPage, inPanel }));
  if (name !== 'light') return;
  /* the time in the middle of the lens: as much room before the first column's widest row as after the last one's, and
     no more than about a letter and a half (#609 R-225) */
  const room = await p.locator('.sg-timepicker-panel .sg-timewheel').evaluate((g) => {
    const box = g.querySelector('.sg-wheels__lens').getBoundingClientRect(), ws = [...g.querySelectorAll('.sg-wheel')];
    const ink = (w) => [...w.querySelectorAll('.sg-wheel__label')].map((l) => { const r = document.createRange(); r.selectNodeContents(l); return r.getBoundingClientRect(); });
    return [Math.min(...ink(ws[0]).map((r) => r.left)) - box.left, box.right - Math.max(...ink(ws.at(-1)).map((r) => r.right))].map((v) => Math.round(v * 10) / 10);
  });
  check('time wheel: the time sits in the middle of the lens', room.every((v) => v >= 14 && v <= 30) && Math.abs(room[0] - room[1]) <= 4, JSON.stringify(room));
});

/* ================================================================ weekdays */
test('weekdays', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const a = demo(p, 'alarm'), foot = () => a.locator('.sg-list-section__footer').textContent();
  await a.scrollIntoViewIfNeeded(); await settle(p, 300);
  /* the footer as the demo writes it: its "Repeat:" and describeWeekdays (the built-in phrases, else the days'
     short names in the page's locale) */
  const says = (what) => `${L('Repeat', '반복')}: ${what}`;
  const shortNames = (days) => p.evaluate(([l, days]) => { const f = new Intl.DateTimeFormat(l, { weekday: 'short' }); return days.map((d) => f.format(new Date(2023, 0, 1 + d))).join(', '); }, [LOC, days]);
  const sat = a.getByRole('button', { name: await dayName(p, 6) }), sun = a.getByRole('button', { name: await dayName(p, 0) });
  check('weekdays: Monday–Friday read as "주중"', (await foot()) === says(W.weekdays.weekdays), await foot());
  /* the fill (the day's ::before) after the click: its scale every frame for 400 ms, and its transitions,
     found once React has committed the click (a microtask after it) or else on a frame, held at chosen times by
     pw.SCRUB with its scale and opacity read at each. On a slow runner (WebKit on one CPU, #299) frames come 50-500 ms
     apart, too few to see a spring of a few hundred ms grow frame by frame */
  const fill = await sat.evaluate((el, src) => new Promise((res) => {
    const scrub = new Function(`return ${src}`)();
    const read = () => { const cs = getComputedStyle(el, '::before'); return [new DOMMatrix(cs.transform).a, +cs.opacity]; };
    const out = []; let held = null;
    /* the ::before's own animations: of this day, not of anything inside it */
    const hold = () => {
      if (held) return;
      const anims = el.getAnimations({ subtree: true }).filter((a) => a.effect.target === el && a.effect.pseudoElement === '::before');
      if (anims.length) held = { anims: anims.map(scrub.describe), ms: Math.round(scrub.end(anims)), at: scrub(anims, read) };
    };
    const t0 = performance.now(); el.click(); queueMicrotask(hold);
    const f = () => { hold(); out.push(read()[0]); if (performance.now() - t0 < 400) requestAnimationFrame(f); else res({ out, held }); };
    requestAnimationFrame(f);
  }), pw.SCRUB);
  /* held along the way: the fill grows from small (0.4) through scales in between to full size (90 % of the way no
     sooner than 80 ms), fading in from clear through opacities in between and fully opaque from halfway; with reduced
     motion it only fades, through opacities in between, at full size all the way */
  const sc = (fill.held?.at ?? []).map(([s]) => s), op = (fill.held?.at ?? []).map(([, o]) => o);
  const grows = sc.length > 0 && sc[0] < 0.45 && Math.abs(sc.at(-1) - 1) < 0.01 && sc.filter((x) => x > 0.45 && x < 0.97).length >= 3 && pw.t90(sc, fill.held.ms) >= 80
    && op[0] < 0.02 && op.filter((o) => o > 0.02 && o < 0.98).length >= 2 && op.at(-1) === 1 && op.slice(Math.ceil(op.length / 2)).every((o) => o === 1);
  const fades = op.length > 0 && op[0] < 0.02 && op.at(-1) === 1 && op.filter((o) => o > 0.02 && o < 0.98).length >= 3 && pw.t90(op, fill.held.ms) >= 50 && sc.every((x) => Math.abs(x - 1) < 0.001);
  check('weekdays: a chosen day is pressed and its fill grows in (reduced motion: fades)', (await sat.getAttribute('aria-pressed')) === 'true' && (reduced() ? fades : grows),
    `held: scale ${sc.map((x) => x.toFixed(2)).join(' ')}; opacity ${op.map((x) => x.toFixed(2)).join(' ')}; ${JSON.stringify(fill.held?.anims.map((a) => [Object.keys(a.props).join(), a.duration, a.delay]))}`);
  check('weekdays: describeWeekdays names the days', (await foot()) === says(await shortNames([1, 2, 3, 4, 5, 6])), await foot());
  await sun.click(); await settle(p, 100);
  check('weekdays: all seven read as "매일"', (await foot()) === says(W.weekdays.every), await foot());
  await sat.click(); await sun.click(); await settle(p, 100);
  check('weekdays: click again to un-choose', (await sat.getAttribute('aria-pressed')) === 'false' && (await foot()) === says(W.weekdays.weekdays), await foot());
});

/* ================================================================ time picker field */
test('time picker', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const t = demo(p, 'time'), field = hook(t, 'button', 'meet'), empty = W.time.placeholder;
  await field.scrollIntoViewIfNeeded(); await settle(p, 300);
  check('time picker: empty shows the placeholder', (await field.textContent()).includes(empty));
  const hidden0 = () => p.locator('input[name=meet]').inputValue();
  const panel = p.locator('.sg-timepicker-panel');
  /* the panel open, then the wheels and the field at rest (a wheel chooses 140 ms after it stops) */
  const opened = () => settle(p, 500);
  const rest = async () => { await settle(p, 300); await still(p, async () => (await field.textContent()) + (await panel.locator('.sg-wheel__scroller').evaluateAll((es) => es.map((e) => e.scrollTop).join(','))), 4000); };
  /* the period's words in the page's locale (오전 / 오후, AM / PM), and how many stops Tab takes from the hour wheel
     out of the panel, or Shift+Tab: the period wheel comes first in Korean and last in English */
  const PER = await p.evaluate((l) => [9, 21].map((h) => new Intl.DateTimeFormat(l, { hour: 'numeric', hour12: true }).formatToParts(new Date(2000, 0, 1, h)).find((x) => x.type === 'dayPeriod')?.value), LOC);
  const outTabs = L(5, 4), backTabs = L(1, 2);
  /* opened and left without turning a wheel, by a click outside or by Tab past Done: the time it opened on is not a
     choice, and the field stays empty (TimePicker-1) */
  await field.click(); await opened();
  const wasOpen = (await panel.count()) === 1;
  await p.mouse.click(5, 300); const leftOutside = await gone(p, panel);
  const outside = (await field.textContent()).trim();
  await field.click(); await opened();
  for (let i = 0; i < outTabs; i++) await p.keyboard.press(TAB);   /* hour (focused) → minute → Cancel → Done → out (English: the period wheel after the minute) */
  const leftTab = await gone(p, panel);
  const tabbed = (await field.textContent()).trim(), next = await p.evaluate(() => document.activeElement?.textContent?.trim());
  check('time picker: opened and left untouched (a click outside, Tab out), an empty field stays empty; Tab goes on to the next field',
    wasOpen && leftOutside && leftTab && outside === empty && tabbed === empty && (await hidden0()) === '' && (await panel.count()) === 0 && next === '18:45', `${outside} / ${tabbed} / focus ${next}, opened ${wasOpen}, closed ${leftOutside}/${leftTab}`);
  await field.click(); await opened();
  /* the wheels start at a time; the field keeps its placeholder until one moves (#301): leaving now would leave it empty */
  const wheels = () => panel.locator('[role=spinbutton]').evaluateAll((es) => Object.fromEntries(es.map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-valuetext')])));
  const w0 = await wheels(), v1 = `${w0[W.time.period]} ${w0[W.time.hour]}:${w0[W.time.minute]}`, held = (await field.textContent()).trim();
  const focused = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  check('time picker: opening starts the wheels at a time (now, on the 5-minute step), the field still showing its placeholder, and focuses the hour wheel, though 오전/오후 comes first',
    PER.includes(w0[W.time.period]) && /^\d{1,2}$/.test(w0[W.time.hour]) && /^\d[05]$/.test(w0[W.time.minute]) && held === empty && focused === W.time.hour && (await panel.count()) === 1, `${v1} / ${held} / ${focused}`);
  const hour0 = +w0[W.time.hour];
  const typedHour = hour0 === 7 ? 8 : 7;
  await p.keyboard.type(String(typedHour)); await rest();
  const typed = (await field.textContent()).trim();
  check('time picker: digits typed at once go to the hour (TimePicker-2)', isTime(typed, PER) && hourOf(typed) === typedHour, `${v1.trim()} → ${typed}`);
  /* each wheel's state, by its name (their order follows the locale) */
  const cols = await panel.locator('[role=spinbutton]').evaluateAll((es) => Object.fromEntries(es.map((e) => [e.getAttribute('aria-label'), [e.getAttribute('aria-valuenow'), `${e.getAttribute('aria-valuemin')}-${e.getAttribute('aria-valuemax')}`, e.getAttribute('aria-valuetext')]])));
  const pm = cols[W.time.period] ?? [], hr = cols[W.time.hour] ?? [], mi = cols[W.time.minute] ?? [];
  check('time picker: each wheel\'s value is the number it shows (hour 1–12, minute 0–55), the period its row with the text',
    hr[0] === String(typedHour) && hr[1] === '1-12' && hr[2] === String(typedHour) && /^\d\d$/.test(mi[2] ?? '') && mi[0] === String(+mi[2]) && mi[1] === '0-55' && pm[1] === '0-1' && PER.includes(pm[2]), JSON.stringify(cols));
  /* step toward the side that has room: the field opens at the current time, which may sit on a wheel's last row
     (12 o'clock, :55) */
  const stepFocused = () => p.evaluate(() => { const a = document.activeElement; return +a.getAttribute('aria-valuenow') < +a.getAttribute('aria-valuemax') ? 'ArrowUp' : 'ArrowDown'; });
  const v1b = await field.textContent();
  await p.keyboard.press(await stepFocused()); await rest();
  const v2 = await field.textContent();
  await p.keyboard.press('Tab'); await p.keyboard.press(await stepFocused()); await rest();
  const v3 = await field.textContent();
  check('time picker: the field follows the wheels (hour, then minute by the step)', v2 !== v1b && v3 !== v2 && isTime(v3, PER), `${v1b} → ${v2} → ${v3}`);
  await p.keyboard.press('Enter'); await gone(p, panel);
  const hidden = await p.locator('input[name=meet]').inputValue();
  check('time picker: Enter closes it, focus goes back to the field, the form gets HH:mm', (await panel.count()) === 0 && (await field.evaluate((e) => e === document.activeElement)) && /^\d\d:\d[05]$/.test(hidden), hidden);
  /* Cancel and Escape put the time back as it was; Done takes the draft */
  const before = (await field.textContent()).trim();
  await field.click(); await opened();
  await p.keyboard.press(await stepFocused()); await rest();   /* the hour wheel */
  const drafted = (await field.textContent()).trim();
  await p.keyboard.press('Escape'); const leftEsc = await gone(p, panel);
  const afterEsc = (await field.textContent()).trim(), hidden2 = await p.locator('input[name=meet]').inputValue();
  check('time picker: Escape restores the time it had before opening (the draft is dropped)', leftEsc && drafted !== before && afterEsc === before && hidden2 === hidden, `${before} → ${drafted} → ${afterEsc}`);
  await field.click(); await opened();
  await p.keyboard.press('Tab'); await p.keyboard.press(await stepFocused()); await rest();
  const drafted2 = (await field.textContent()).trim();
  await panel.getByRole('button', { name: W.cancel, exact: true }).click(); await gone(p, panel);
  check('time picker: Cancel restores it too', (await field.textContent()).trim() === before && drafted2 !== before && (await panel.count()) === 0, `${drafted2} → ${(await field.textContent()).trim()}`);
  await field.click(); await opened();
  await p.keyboard.press('Tab'); await p.keyboard.press(await stepFocused()); await rest();
  const drafted3 = (await field.textContent()).trim();
  await panel.getByRole('button', { name: W.time.done, exact: true }).click(); await gone(p, panel);
  check('time picker: Done takes the draft', (await field.textContent()).trim() === drafted3 && drafted3 !== before && (await panel.count()) === 0, `${before} → ${drafted3}`);
  /* a turned wheel is a choice: Tab out of the panel takes it, like a click outside, and goes on to the next field;
     Shift+Tab before the first wheel closes it and lands on the field (TimePicker-3) */
  await field.click(); await opened();
  await p.keyboard.press(await stepFocused()); await rest();
  const drafted4 = (await field.textContent()).trim();
  for (let i = 0; i < outTabs + 1; i++) await p.keyboard.press(TAB);   /* minute → Clear (there is a value now) → Cancel → Done → out (English: the period wheel after the minute) */
  await gone(p, panel);
  const after4 = (await field.textContent()).trim(), next4 = await p.evaluate(() => document.activeElement?.textContent?.trim());
  check('time picker: Tab past Done closes the panel, takes the turned draft, and goes on to the next field', after4 === drafted4 && drafted4 !== drafted3 && (await panel.count()) === 0 && next4 === '18:45', `${drafted3} → ${drafted4} → ${after4} / focus ${next4}`);
  await field.click(); await opened();
  for (let i = 0; i < backTabs; i++) await p.keyboard.press('Shift+Tab');   /* hour → AM/PM → out (English: hour → out) */
  await gone(p, panel);
  check('time picker: Shift+Tab before the first wheel closes it and focus goes back to the field', (await panel.count()) === 0 && (await field.evaluate((e) => e === document.activeElement)) && (await field.textContent()).trim() === after4, await p.evaluate(() => document.activeElement?.textContent?.trim()));
  check('time picker: 24-hour and English formats', (await hook(t, 'button', 'hour24').textContent()).trim() === '18:45' && (await hook(t, 'button', 'time-other-locale').textContent()).trim() === await clock(p, 21, 15, L('ko-KR', 'en-US')));
});

/* ================================================================ calendar: month / year chips and grids (and the wheel option) */
test('calendar: month and year chips, grids and wheels', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const d = demo(p, 'date'), field = hook(d, 'button', 'birth');
  await field.scrollIntoViewIfNeeded(); await field.click(); await settle(p, 700);
  const panel = p.locator('.sg-datepicker-panel'), chips = panel.locator('.sg-calendar__chip');
  /* the year and month chips by their names ('1990년, 연도 선택'), not by their order, which follows the locale */
  const chipOf = (scope, which) => scope.getByRole('button', { name: new RegExp(`, ${which}$`) }).and(scope.locator('.sg-calendar__chip'));
  const yearChip = chipOf(panel, W.date.pickYear), monthChip = chipOf(panel, W.date.pickMonth);
  const chipText = async () => (await chips.allTextContents()).join(' ');
  const active = () => p.evaluate(() => document.activeElement?.textContent?.trim());
  check('birth date: opens on the year grid (defaultMonth 1990), the year chip open, 1990 chosen and focused',
    (await panel.locator('.sg-calendar__cells--scroll').count()) === 1 && (await yearChip.getAttribute('aria-expanded')) === 'true' && (await active()) === L('1990', '1990년')
    && (await yearChip.textContent()) === L('1990', '1990년') && (await monthChip.textContent()) === L('January', '1월'),
    `${await chipText()} / focus ${await active()}`);
  check('birth date: the chips in the locale\'s order (Korean: year, month; English: month, year)', (await chipText()) === L('January 1990', '1990년 1월'), await chipText());
  const mid = await panel.locator('.sg-calendar__cells--scroll').evaluate((g) => { const c = g.querySelector('[aria-selected="true"]'); return Math.round(c.offsetTop + c.offsetHeight / 2 - g.scrollTop - g.clientHeight / 2); });
  check('birth date: the chosen year opens in the middle of the grid', Math.abs(mid) <= 2, `${mid}px off`);
  /* the grid's bottom corner cells, where they meet the panel's corners (16 px in both ways), are concentric with it:
     22 − 16 = 6 on that corner, the cell's 12 elsewhere (Calendar-1). The year grid's last row reaches them only
     scrolled to its end */
  const corners = () => panel.locator('.sg-calendar__cells').evaluate((g) => {
    const cs = [...g.children], last = cs.length - 1, first = last - (last % 3), pr = g.closest('.sg-datepicker-panel').getBoundingClientRect();
    const at = (c) => { const r = c.getBoundingClientRect(), st = getComputedStyle(c); return `${Math.round(r.left - pr.left)}/${Math.round(pr.bottom - r.bottom)} ${st.borderEndStartRadius} ${st.borderEndEndRadius} ${st.borderStartStartRadius}`; };
    return [at(cs[first]), at(cs[last])];
  });
  const yMid = await corners();
  await panel.locator('.sg-calendar__cells--scroll').evaluate((g) => { g.scrollTop = g.scrollHeight; }); await settle(p, 300);
  const yEnd = await corners();
  check('birth date: the year grid\'s last row, scrolled to the panel\'s bottom, rounds its outer corner concentrically (6), not before',
    yMid.every((c) => / 12px 12px 12px$/.test(c)) && /^16\/16 6px 12px 12px$/.test(yEnd[0]), JSON.stringify({ yMid, yEnd }));
  await p.keyboard.type('1980'); await settle(p, 700);
  check('birth date: typing 1980 in the year grid goes there', (await active()) === L('1980', '1980년'), await active());
  await p.keyboard.press('Enter'); await settle(p, 700);
  check('birth date: choosing a year goes on to the months of that year (month chip open, focus on the month)', (await chipText()) === L('January 1980', '1980년 1월') && (await monthChip.getAttribute('aria-expanded')) === 'true' && (await active()) === L('January', '1월'), `${await chipText()} / ${await active()}`);
  const mc = await corners();
  check('birth date: the month grid\'s bottom corner cells are concentric with the panel (6 on the outer corner)', /^16\/16 6px 12px 12px$/.test(mc[0]) && / 12px 6px 12px$/.test(mc[1]) && /\/16 /.test(mc[1]), JSON.stringify(mc));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await settle(p, 700);
  const focusDay = await p.evaluate(() => document.activeElement?.getAttribute('data-date'));
  check('birth date: choosing a month returns to its days, focus on a day', (await panel.locator('.sg-calendar__grid').count()) === 1 && /^1980-03-/.test(focusDay ?? '') && (await chipText()) === L('March 1980', '1980년 3월'), `${focusDay} / ${await chipText()}`);
  await panel.locator('[data-date="1980-03-15"]').click(); await gone(p, panel);
  check('birth date: picking a day fills the field', (await field.textContent()).includes('1980'), await field.textContent());
  /* max = today: in this year, the months after this one cannot be chosen */
  await field.click(); await settle(p, 600);   /* opens on the years again (openTo) */
  /* today as the page has it (its max), not as the test's machine does */
  const [year0, month0] = await p.evaluate(() => [new Date().getFullYear(), new Date().getMonth()]);
  await p.keyboard.type(String(year0)); await settle(p, 500); await p.keyboard.press('Enter'); await settle(p, 700);
  /* the months that cannot be chosen, by their place in the grid: exactly those after this one (in December none,
     so the twelve months must be there to read) */
  const dis = await panel.locator('.sg-calendar__cell').evaluateAll((cs) => cs.map((c, i) => (c.getAttribute('aria-disabled') === 'true' ? i : -1)).filter((i) => i >= 0));
  const cells = await panel.locator('.sg-calendar__cell').count(), want = Array.from({ length: 11 - month0 }, (_, i) => month0 + 1 + i);
  check('birth date: with max = today, months after this one cannot be chosen', cells === 12 && dis.join() === want.join() && (await yearChip.textContent()) === L(`${year0}`, `${year0}년`), `disabled [${dis}] of ${cells}, want [${want}], ${await chipText()}`);
  await p.keyboard.press('Escape'); await settle(p, 300); await p.keyboard.press('Escape'); await gone(p, panel);

  /* the wheel option: both chips open month and year wheels */
  const wf = hook(d, 'button', 'birth-wheels');
  await wf.scrollIntoViewIfNeeded(); await wf.click(); await settle(p, 700);
  /* the wheels by their names; their order follows the locale (Korean: year, month; English: month, year) */
  const year = panel.getByRole('spinbutton', { name: W.date.year, exact: true }), month = panel.getByRole('spinbutton', { name: W.date.month, exact: true });
  /* the first wheel takes the focus: the year in Korean, the month in English (then Tab reaches the year) */
  check('wheel option: opens on the wheels (1990), the year wheel focused', (await year.getAttribute('aria-valuetext')) === L('1990', '1990년') && (await L(month, year).evaluate((e) => e === document.activeElement)), await year.getAttribute('aria-valuetext'));
  if (pw.LANG === 'en') await p.keyboard.press('Tab');
  const onYear = await year.evaluate((e) => e === document.activeElement);
  /* the wheels and the chips at rest: a wheel chooses 140 ms after it stops */
  const rest = async () => { await settle(p, 300); await still(p, async () => (await chipText()) + (await panel.locator('.sg-wheel__scroller').evaluateAll((es) => es.map((e) => e.scrollTop).join(','))), 4000); };
  await p.keyboard.type('1980'); await rest();
  await p.keyboard.press(L('Shift+Tab', 'Tab'));   /* to the month wheel beside it: after the year in Korean, before it in English */
  const onMonth = await month.evaluate((e) => e === document.activeElement);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await rest();
  check('wheel option: typing a year, then the month wheel beside it (1월 → 3월)', onYear && onMonth && (await month.getAttribute('aria-valuetext')) === L('March', '3월') && (await chipText()) === L('March 1980', '1980년 3월'), `${onMonth} ${await chipText()}`);
  await p.keyboard.press('Enter'); await settle(p, 600);
  check('wheel option: Enter returns to the days of that month', (await panel.locator('.sg-calendar__grid').count()) === 1 && /^1980-03-/.test(await p.evaluate(() => document.activeElement?.getAttribute('data-date') ?? '')));
  await p.keyboard.press('Escape'); await gone(p, panel);

  const cal = demo(p, 'calendar').locator('.sg-calendar');
  await cal.scrollIntoViewIfNeeded(); await settle(p, 300);
  const box = () => cal.evaluate((e) => Math.round(e.getBoundingClientRect().height));
  const cYear = chipOf(cal, W.date.pickYear), cMonth = chipOf(cal, W.date.pickMonth), h0 = await box(), y0 = parseInt(await cYear.textContent());
  await cMonth.click(); await settle(p, 600);
  const h1 = await box(), months = await cal.locator('.sg-calendar__cell').count();
  await cYear.click(); await settle(p, 600);
  const h2 = await box();
  const range = () => cal.locator('.sg-calendar__caption').textContent();
  const r0 = await range(); await cal.getByRole('button', { name: W.date.prevYears, exact: true }).click(); await settle(p, 800); const r1 = await range();
  check('calendar: the month chip opens 12 months and the year chip the years, in place (same size); ‹ pages the years back', h1 === h0 && h2 === h0 && months === 12 && parseInt(r1) < parseInt(r0), `${h0}/${h1}/${h2} px, ${months} months, ${r0} → ${r1}`);
  await cYear.click(); await settle(p, 500);
  check('calendar: the open chip again shows the days', (await cal.locator('.sg-calendar__grid').count()) === 1 && (await cYear.getAttribute('aria-expanded')) === 'false' && parseInt(await cYear.textContent()) === y0);
});

/* ================================================================ navigation stack */
test('navigation stack', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'lists');
  const n = demo(p, 'nav-stack'), title = () => n.locator('.sg-nav__page:not([inert]) .sg-appbar__title').textContent();
  const pages = () => n.locator('.sg-nav__page').count();
  await n.scrollIntoViewIfNeeded(); await settle(p, 300);
  /* until the stack is there and no longer marked as moving (its push or pop over), then still; false if it is
     still moving after 4 s */
  const moved = async () => { const ok = await pw.until(p, () => { const s = document.querySelector('[data-demo="nav-stack"] .sg-nav'); return !!s && !s.hasAttribute('data-moving'); }, null, { max: 4000 }); await settle(p, 300); return ok; };
  /* a click that pushes or pops: until the number of pages has changed (the move has begun: a pushed page comes in at
     once, a popped one leaves at its end), then until the move is over */
  const push = async (loc) => {
    const n0 = await pages(); await loc.click();
    const began = await pw.until(p, (n0) => document.querySelectorAll('[data-demo="nav-stack"] .sg-nav__page').length !== n0, n0, { max: 4000 });
    return (await moved()) && began;
  };
  /* the page on top, by the demo's hook on it */
  const top = () => n.locator('.sg-nav__page:not([inert]) .sg-navpage').getAttribute('data-case');
  const backButton = () => n.getByRole('button').and(n.locator('.sg-nav__page:not([inert]) .sg-nav__back'));
  /* where the focus is: the title inside a page's heading (as the page's hook; not the page itself, which takes the
     title's place when a page has none), else the hook of what has it (a row) */
  const focusAt = () => p.evaluate(() => { const a = document.activeElement; return a?.matches(':is(h1, h2, h3, h4, h5, h6).sg-appbar__title > [data-sg-nav-title]') ? `title ${a.closest('.sg-navpage')?.dataset.case}` : a?.dataset.case ?? (a?.textContent ?? '').slice(0, 20); });
  /* Safari does not focus a clicked button, so there is no row to go back to: the page's title takes focus instead */
  const webkitFocus = (t) => (engine === 'webkit' ? t : '\u0000');
  check('navigation stack: starts on its first page', (await top()) === 'settings-page' && (await pages()) === 1);
  /* the new page's slide, a Web Animation of its transform: held at every 2.5 % of its time (pw.SCRUB) once the push has
     started it, and read there, as a runner drawing a frame every few hundred ms (#299) shows too little of it. It
     comes in from the trailing edge (the stack's width away) to its place through eight or more places in between,
     with no step over 35 % of the way either way, no swing past its place over 6 % of the way (its spring is the
     personality's smooth one: 3.8 % at the most, lively), and 90 % of the way taken in 80 ms or more (not a snap).
     Then, the move over (the stack no longer marked as moving), the page rests in its place. With reduced motion
     there is no transform animation: the page fades in (an opacity animation), in its place in each of its first six observed
     frames */
  const path = await p.evaluate((src) => new Promise((res) => {
    const scrub = new Function(`return ${src}`)(), box = document.querySelector('[data-demo="nav-stack"]'), nav = box.querySelector('.sg-nav');
    const row = box.querySelector('button[data-case="profile-row"]'); row.focus(); row.click();
    const at = (top) => Math.round(top.getBoundingClientRect().left - nav.getBoundingClientRect().left);
    const kind = (top, prop) => top.getAnimations().filter((a) => prop in (a.effect.getKeyframes()[0] ?? {}));
    const width = Math.round(nav.getBoundingClientRect().width), seen = [];
    let frames = 0, faded = false;
    const f = () => {
      const top = box.querySelectorAll('.sg-nav__page')[1];
      if (top) {
        const slide = kind(top, 'transform');
        if (slide.length) { res({ width, ms: scrub.end(slide), xs: scrub(slide, () => at(top)) }); return; }
        faded ||= kind(top, 'opacity').length > 0; seen.push(at(top));
        if (seen.length >= 6) { res({ width, none: true, faded, xs: seen }); return; }
      }
      if (++frames < 30) requestAnimationFrame(f); else res({ width, xs: seen });
    };
    requestAnimationFrame(f);
  }), pw.SCRUB);
  /* the move over: the stack no longer marked as moving, the page at rest in its place */
  const settled = await p.waitForFunction(() => !document.querySelector('[data-demo="nav-stack"] .sg-nav').hasAttribute('data-moving'), null, { timeout: 4000 }).then(() => true, () => false);
  const restsAt = await p.evaluate(() => { const box = document.querySelector('[data-demo="nav-stack"]'), nav = box.querySelector('.sg-nav'), top = box.querySelectorAll('.sg-nav__page')[1]; return top ? Math.round(top.getBoundingClientRect().left - nav.getBoundingClientRect().left) : null; });
  const xs = path.xs, way = Math.abs((xs[0] ?? 0) - (xs.at(-1) ?? 0)) || 1, t90 = path.ms ? pw.t90(xs, path.ms) : 0;
  const slid = xs.length > 2 && Math.abs(xs[0] - path.width) <= 2 && xs.at(-1) === 0 && Math.min(...xs) >= -0.06 * way && new Set(xs.filter((x) => x > 0 && x < xs[0])).size >= 8
    && Math.max(...xs.slice(1).map((x, i) => Math.abs(xs[i] - x) / way)) <= 0.35 && t90 >= 80;
  const faded = path.none && path.faded && xs.length >= 6 && xs.every((x) => x === 0);
  check('navigation stack: push slides the page in from the trailing edge (reduced motion: fades in place)', (await top()) === 'profile-page' && settled && restsAt === 0 && (reduced() ? faded : slid),
    `${xs.filter((_, i) => i % 4 === 0).join(' ')} (width ${path.width}, 90 % in ${Math.round(t90)} ms, at rest ${restsAt}${reduced() ? `, faded ${!!path.faded}` : ''})`);
  await settle(p, 300);
  /* its accessible name as the demo builds it: the stack's back label (labels.back), then the title of the page below */
  const backName = `${L('Back', '뒤로')}: ${L('Settings', '설정')}`;
  check('navigation stack: the back button is named after the page below', (await n.getByRole('button', { name: backName, exact: true }).and(n.locator('.sg-nav__page:not([inert]) .sg-nav__back')).count()) === 1, await backButton().textContent());
  check('navigation stack: focus moves to the new page title', (await focusAt()) === 'title profile-page', await focusAt());
  const into = [await push(hook(n, 'button', 'security-row'))];
  const twoStep = hook(n, 'switch', 'two-step');
  await twoStep.click(); await settle(p, 200);
  into.push(await push(hook(n, 'button', 'password-row')));
  const kept = await n.locator('.sg-nav__page').evaluateAll((ps) => ps.map((x) => `${x.hasAttribute('inert') ? 'i' : '-'}${x.hasAttribute('data-hidden') ? 'h' : '-'}`).join(' '));
  check('navigation stack: four deep; the pages below are kept but hidden and inert', into.every(Boolean) && (await pages()) === 4 && (await top()) === 'password-page' && kept === 'ih ih ih --', `${kept}, the moves over ${into}`);
  /* back, frame by frame: the leaving page only ever moves away (or fades) until it is gone — it must never come
     back over the screen for a frame when its slide ends (that was a visible flash) */
  const leave = await p.evaluate(() => new Promise((res) => {
    const box = document.querySelector('[data-demo="nav-stack"]'), page = box.querySelectorAll('.sg-nav__page')[3];
    box.querySelectorAll('.sg-nav__page')[3].querySelector('.sg-nav__back').click();
    const out = []; const t0 = performance.now();
    const f = () => { out.push(page.isConnected ? `${Math.round(page.getBoundingClientRect().left - box.getBoundingClientRect().left)}/${(+getComputedStyle(page).opacity).toFixed(2)}` : 'gone'); if (performance.now() - t0 < 900) requestAnimationFrame(f); else res(out); };
    requestAnimationFrame(f);
  }));
  const back = leave.filter((x) => x !== 'gone').map((x) => x.split('/').map(Number));
  /* (a spring may sway a little past the edge and back: out of the box, so not seen — only coming back inside counts) */
  const wide = await n.evaluate((e) => e.getBoundingClientRect().width);
  const flash = back.some(([x, o], i) => i > 0 && ((x < back[i - 1][0] - 1 && x < wide - 1) || o > back[i - 1][1] + 0.01));
  check('navigation stack: going back, the page leaves without flashing back over the screen at the end', leave.at(-1) === 'gone' && !flash && back.length > 3, `${back.length} frames: ${leave.filter((x) => x !== 'gone').join(' ')} → gone`);
  const dropped = await moved();
  check('navigation stack: back drops the page; focus returns to the row that opened it; the page below kept its state', dropped && (await top()) === 'security-page' && (await pages()) === 3
    && [webkitFocus('title security-page'), 'password-row'].includes(await focusAt()) && (await twoStep.getAttribute('aria-checked')) === 'false',
    `${await title()} / ${await pages()} pages / focus ${await focusAt()} / 2-step ${await twoStep.getAttribute('aria-checked')}`);
  const toRoot = [await push(hook(n, 'button', 'password-row')), await push(hook(n, 'button', 'password-done'))];
  check('navigation stack: popToRoot goes back to the first page and focus to the row that started it', toRoot.every(Boolean) && (await top()) === 'settings-page' && (await pages()) === 1 && (await focusAt()) === 'profile-row',
    `${await title()} / ${await pages()} pages / focus ${await focusAt()}, the moves over ${toRoot}`);
  /* the value a deeper page sets shows on the page that opened it */
  const dark = L('Dark', '다크');   /* the option, by its name (the page's words), and as the row then shows it */
  const there = [await push(hook(n, 'button', 'appearance-row'))];
  await n.getByRole('radio', { name: dark, exact: true }).click(); await settle(p, 150);
  there.push(await push(backButton()));
  check('navigation stack: a choice made on a deeper page shows on the row that opened it', there.every(Boolean) && (await hook(n, 'button', 'appearance-row').textContent()).includes(dark), `the moves over ${there}`);
  /* rapid: a second push while one is sliding is ignored (no half-pushed pages) */
  await hook(n, 'button', 'profile-row').evaluate((e) => { e.click(); e.click(); });
  const over = await moved();
  check('navigation stack: a double click pushes once', over && (await pages()) === 2, `${await pages()} pages, the move over ${over}`);
  /* a push passes its place before it settles (lively, playful): held where the page is furthest past it, the strip
     it leaves at the stack's end edge is the page's own background, not what is behind it (the stack, painted magenta
     here so that it cannot pass for the page, and the edge shadow) */
  if (!reduced()) {
    const ready = await push(backButton());
    const peak = await p.evaluate(async () => {
      const box = document.querySelector('[data-demo="nav-stack"] .sg-nav');
      box.style.background = 'rgb(255, 0, 255)';
      box.querySelector('button[data-case="profile-row"]').click();
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const top = box.querySelectorAll('.sg-nav__page')[1], all = box.getAnimations({ subtree: true });
      all.forEach((a) => a.pause());
      const end = Math.max(...all.map((a) => a.effect.getComputedTiming().endTime));
      let best = { t: 0, x: 0 };
      for (let t = 0; t <= end; t += 4) { all.forEach((a) => { a.currentTime = t; }); const x = top.getBoundingClientRect().left - box.getBoundingClientRect().left; if (x < best.x) best = { t, x }; }
      all.forEach((a) => { a.currentTime = best.t; });
      const r = box.getBoundingClientRect();
      return { x: +best.x.toFixed(1), bg: getComputedStyle(top).backgroundColor, clip: { x: r.right - 6, y: r.top + r.height / 2, width: 4, height: 1 } };
    });
    const shot = (await p.screenshot({ clip: peak.clip })).toString('base64');
    const px = await p.evaluate(async (b64) => { const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      return [...g.getImageData(Math.floor(img.width / 2), 0, 1, 1).data].slice(0, 3); }, shot);
    await n.evaluate((e) => { e.getAnimations({ subtree: true }).forEach((a) => a.finish()); e.querySelector('.sg-nav').style.background = ''; }); await moved();
    const want = peak.bg.match(/\d+/g).slice(0, 3).map(Number), off = Math.max(...px.map((v, i) => Math.abs(v - want[i])));
    /* (calm has no overshoot: no strip to see; the others must have one, or the check saw nothing) */
    const calm = /motion=calm/.test(Q());
    check('navigation stack: past its place, the pushed page leaves no strip of what is behind it at its end edge', ready && (calm ? peak.x > -4 : peak.x <= -4 && off <= 3), `overshoot ${peak.x} px, end edge rgb(${px.join(',')}) vs page ${peak.bg}`);
  }
});
