// Wheels, time and weekday pickers, the calendar's month / year wheels, and the navigation stack.
// usage: node tests/e2e/pickers.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173); Q for settings)
// components: Button, Calendar, ChoiceList, DatePicker, ListItem, NavigationPage, Switch, TimePicker, TimeWheel, WeekdayPicker   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: selection, navigation   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import * as pw from './pw.mjs';
import { words } from './words.mjs';
const engine = process.env.BROWSER || 'chromium', Q = process.env.Q || '';
const b = await pw[engine].launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const go = async (id) => { await p.goto(`${pw.GALLERY}/${Q}#/${id}`); await p.waitForTimeout(900); };
const reduced = /rm=1/.test(Q);
const demo = (id) => p.locator(`[data-demo="${id}"]`);
/* a demo's own words, as its page writes them in English and Korean (t({ en, ko })) */
const L = (en, ko) => (pw.LANG === 'en' ? en : ko);
/* an element by a hook of the demo's (data-case) and its role, so that losing either fails */
const hook = (scope, role, id) => scope.getByRole(role).and(scope.locator(`[data-case="${id}"]`));
/* the built-in words, in the language the run reads the docs in */
const W = words();
/* a day's full name as the weekday picker takes it from the platform (Intl, 0 = Sunday), in the run's language */
const dayName = (d) => new Intl.DateTimeFormat(pw.LANG === 'en' ? 'en-US' : 'ko-KR', { weekday: 'long' }).format(new Date(2023, 0, 1 + d));
/* until a reading stops changing (a wheel settling, a page sliding) */
const still = async (read, ms = 2500) => { let last = await read(), same = 0; const t0 = Date.now(); while (Date.now() - t0 < ms) { await p.waitForTimeout(60); const v = await read(); same = v === last ? same + 1 : 0; last = v; if (same >= 4) break; } return last; };
/* the row under the band sits exactly in it */
/* PageUp / PageDown as plain key events: Playwright on macOS also sends them as scroll-page editing commands, which
   scroll a focused scroller even when the page prevents the key (a real keyboard does not) */
const pageKey = (loc, key) => loc.evaluate((e, key) => e.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })), key);
const aligned = (wheel) => wheel.evaluate((w) => { const sc = w.querySelector('.sg-wheel__scroller'), r = sc.getBoundingClientRect(), h = sc.firstElementChild.offsetHeight; const i = Math.round(sc.scrollTop / h); const row = sc.children[i].getBoundingClientRect(); return Math.abs((row.top + row.bottom) / 2 - (r.top + r.bottom) / 2) <= 1 && Math.abs(sc.scrollTop - i * h) <= 1; });

await go('selection');
/* ================================================================ wheels (the alarm's time wheel) */
{
  const a = demo('alarm'); await a.scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  /* the value commits when a wheel comes to rest: wait on the wheels' positions as well as the text */
  const shown = () => a.locator('.alarm-time').textContent();
  const rest = () => still(() => a.evaluate((x) => [...x.querySelectorAll('.sg-wheel__scroller')].map((e) => e.scrollTop).join(',') + x.querySelector('.alarm-time').textContent), 4000).then(() => p.waitForTimeout(250));
  const hour = a.getByRole('spinbutton', { name: W.time.hour, exact: true }), minute = a.getByRole('spinbutton', { name: W.time.minute, exact: true }), period = a.getByRole('spinbutton', { name: W.time.period, exact: true });
  /* the hour and minute columns, by their spinbuttons (their order follows the locale: 오전/오후 comes first in Korean) */
  const column = (name) => a.locator('.sg-wheel').filter({ has: p.getByRole('spinbutton', { name, exact: true }) });
  const hourWheel = column(W.time.hour), minuteWheel = column(W.time.minute);
  const t0 = await shown();
  await hour.focus(); await p.keyboard.press('ArrowUp'); await rest();
  ok('wheel: ArrowUp raises the value one row (as a spinbutton) and the value follows', (await shown()) === '오전 8:30' && (await hour.getAttribute('aria-valuetext')) === '8', `${t0} → ${await shown()}`);
  await pageKey(hour, 'PageDown'); await rest();
  ok('wheel: PageDown lowers it several rows (3 hours)', (await shown()) === '오전 5:30', await shown());
  await minute.focus(); await p.keyboard.type('45'); await rest();
  ok('wheel: typing digits goes to that row', (await shown()) === '오전 5:45', await shown());
  /* the mouse wheel scrolls the column; it lands on a row, in the band */
  const mb = await minute.boundingBox();
  await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.wheel(0, 36 * 3); await p.waitForTimeout(200);
  await rest(); await p.waitForTimeout(200);
  /* how far one wheel turn goes is the platform's; it moves on and lands on a row */
  const mAfter = +(await shown()).split(':')[1];   /* reads the Korean format ('오전 5:48') on purpose: the shown time is locale output, kept Korean */
  ok('wheel: the mouse wheel scrolls it and it comes to rest on a row, in the band', mAfter > 45 && mAfter <= 52 && await aligned(minuteWheel), `${await shown()}, aligned ${await aligned(minuteWheel)}`);
  const mm = `:${mAfter}`;
  /* a click on a row brings that row to the band */
  const rows = hourWheel.locator('.sg-wheel__item');
  await rows.filter({ hasText: /^7$/ }).click(); await rest(); await p.waitForTimeout(150);
  ok('wheel: clicking a row brings it to the band', (await shown()) === `오전 7${mm}`, await shown());
  /* a mouse drags the column (slowly: no fling) */
  const hb = await hourWheel.boundingBox();
  await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await p.mouse.down();
  for (let i = 1; i <= 12; i++) { await p.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2 - i * 6); await p.waitForTimeout(16); }
  await p.waitForTimeout(150); await p.mouse.up(); await rest(); await p.waitForTimeout(150);
  ok('wheel: dragging with the mouse turns it by as many rows as it moved (the release is not a click on the grabbed row)', (await shown()) === `오전 9${mm}` && await aligned(hourWheel), await shown());
  await period.focus(); await p.keyboard.press('ArrowUp'); await rest();
  ok('wheel: the period column turns 오전 into 오후 (same hour)', (await shown()) === `오후 9${mm}`, await shown());
  /* the drum: the row in the band is solid, rows further away fade */
  const op = await hourWheel.evaluate((w) => { const sc = w.querySelector('.sg-wheel__scroller'), h = sc.firstElementChild.offsetHeight, i = Math.round(sc.scrollTop / h); return [0, 1, 2].map((d) => +getComputedStyle(sc.children[i + d].firstElementChild).opacity); });
  ok('wheel: rows bend away from the band (solid in it, fading with distance)', op[0] > 0.99 && op[1] < op[0] && op[2] < op[1], JSON.stringify(op));
}

/* ================================================================ weekdays */
{
  const a = demo('alarm'), foot = () => a.locator('.sg-list-section__footer').textContent();
  const sat = a.getByRole('button', { name: dayName(6) }), sun = a.getByRole('button', { name: dayName(0) });
  ok('weekdays: Monday–Friday read as "주중"', (await foot()) === '반복: 주중', await foot());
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
  ok('weekdays: a chosen day is pressed and its fill grows in (reduced motion: fades)', (await sat.getAttribute('aria-pressed')) === 'true' && (reduced ? fades : grows),
    `held: scale ${sc.map((x) => x.toFixed(2)).join(' ')}; opacity ${op.map((x) => x.toFixed(2)).join(' ')}; ${JSON.stringify(fill.held?.anims.map((a) => [Object.keys(a.props).join(), a.duration, a.delay]))}`);
  ok('weekdays: describeWeekdays names the days', (await foot()) === '반복: 월, 화, 수, 목, 금, 토', await foot());
  await sun.click(); await p.waitForTimeout(100);
  ok('weekdays: all seven read as "매일"', (await foot()) === '반복: 매일', await foot());
  await sat.click(); await sun.click(); await p.waitForTimeout(100);
  ok('weekdays: click again to un-choose', (await sat.getAttribute('aria-pressed')) === 'false' && (await foot()) === '반복: 주중', await foot());
}

/* ================================================================ time picker field */
{
  const t = demo('time'), field = hook(t, 'button', 'meet'), empty = W.time.placeholder;
  await field.scrollIntoViewIfNeeded();
  ok('time picker: empty shows the placeholder', (await field.textContent()).includes(empty));
  const hidden0 = () => p.locator('input[name=meet]').inputValue();
  const panel = p.locator('.sg-timepicker-panel');
  /* opened and left without turning a wheel, by a click outside or by Tab past Done: the time it opened on is not a
     choice, and the field stays empty (TimePicker-1) */
  await field.click(); await p.waitForTimeout(500);
  await p.mouse.click(5, 300); await p.waitForTimeout(500);
  const outside = (await field.textContent()).trim();
  await field.click(); await p.waitForTimeout(500);
  for (let i = 0; i < 4; i++) await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');   /* hour (focused) → minute → Cancel → Done → out; Option+Tab in Safari, whose Tab skips buttons */
  await p.waitForTimeout(500);
  const tabbed = (await field.textContent()).trim(), next = await p.evaluate(() => document.activeElement?.textContent?.trim());
  ok('time picker: opened and left untouched (a click outside, Tab out), an empty field stays empty; Tab goes on to the next field',
    outside === empty && tabbed === empty && (await hidden0()) === '' && (await panel.count()) === 0 && next === '18:45', `${outside} / ${tabbed} / focus ${next}`);
  await field.click(); await p.waitForTimeout(500);
  /* the wheels start at a time; the field keeps its placeholder until one moves (#301): leaving now would leave it empty */
  const wheels = () => panel.locator('[role=spinbutton]').evaluateAll((es) => Object.fromEntries(es.map((e) => [e.getAttribute('aria-label'), e.getAttribute('aria-valuetext')])));
  const w0 = await wheels(), v1 = `${w0[W.time.period]} ${w0[W.time.hour]}:${w0[W.time.minute]}`, held = (await field.textContent()).trim();
  const focused = await p.evaluate(() => document.activeElement?.getAttribute('aria-label'));
  ok('time picker: opening starts the wheels at a time (now, on the 5-minute step), the field still showing its placeholder, and focuses the hour wheel, though 오전/오후 comes first', /^(오전|오후) \d{1,2}:\d[05]$/.test(v1) && held === empty && focused === W.time.hour && (await panel.count()) === 1, `${v1} / ${held} / ${focused}`);
  const hour0 = +w0[W.time.hour];
  const typedHour = hour0 === 7 ? 8 : 7;
  await p.keyboard.type(String(typedHour)); await p.waitForTimeout(600);
  const typed = (await field.textContent()).trim();
  ok('time picker: digits typed at once go to the hour (TimePicker-2)', new RegExp(`^(오전|오후) ${typedHour}:`).test(typed), `${v1.trim()} → ${typed}`);
  const cols = await panel.locator('[role=spinbutton]').evaluateAll((es) => es.map((e) => `${e.getAttribute('aria-label')} ${e.getAttribute('aria-valuenow')} ${e.getAttribute('aria-valuemin')}-${e.getAttribute('aria-valuemax')} ${e.getAttribute('aria-valuetext')}`));
  const [pm, hr, mi] = cols.map((c) => c.split(' '));
  ok('time picker: each wheel\'s value is the number it shows (hour 1–12, minute 0–55), the period its row with the text',
    hr[1] === String(typedHour) && hr[2] === '1-12' && hr[3] === String(typedHour) && mi[1] === String(+mi[3]) && mi[2] === '0-55' && pm[2] === '0-1' && /^오[전후]$/.test(pm[3]), cols.join(' | '));
  /* step toward the side that has room: the field opens at the current time, which may sit on a wheel's last row
     (12 o'clock, :55) */
  const stepFocused = () => p.evaluate(() => { const a = document.activeElement; return +a.getAttribute('aria-valuenow') < +a.getAttribute('aria-valuemax') ? 'ArrowUp' : 'ArrowDown'; });
  const v1b = await field.textContent();
  await p.keyboard.press(await stepFocused()); await p.waitForTimeout(400);
  const v2 = await field.textContent();
  await p.keyboard.press('Tab'); await p.keyboard.press(await stepFocused()); await p.waitForTimeout(400);
  const v3 = await field.textContent();
  ok('time picker: the field follows the wheels (hour, then minute by the step)', v2 !== v1b && v3 !== v2 && /:\d[05]$/.test(v3.trim()), `${v1b} → ${v2} → ${v3}`);
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const hidden = await p.locator('input[name=meet]').inputValue();
  ok('time picker: Enter closes it, focus goes back to the field, the form gets HH:mm', (await panel.count()) === 0 && (await field.evaluate((e) => e === document.activeElement)) && /^\d\d:\d[05]$/.test(hidden), hidden);
  /* Cancel and Escape put the time back as it was; Done takes the draft */
  const before = (await field.textContent()).trim();
  await field.click(); await p.waitForTimeout(500);
  await p.keyboard.press(await stepFocused()); await p.waitForTimeout(600);   /* the hour wheel */
  const drafted = (await field.textContent()).trim();
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const afterEsc = (await field.textContent()).trim(), hidden2 = await p.locator('input[name=meet]').inputValue();
  ok('time picker: Escape restores the time it had before opening (the draft is dropped)', drafted !== before && afterEsc === before && hidden2 === hidden, `${before} → ${drafted} → ${afterEsc}`);
  await field.click(); await p.waitForTimeout(500);
  await p.keyboard.press('Tab'); await p.keyboard.press(await stepFocused()); await p.waitForTimeout(600);
  const drafted2 = (await field.textContent()).trim();
  await p.locator('.sg-timepicker-panel').getByRole('button', { name: W.cancel, exact: true }).click(); await p.waitForTimeout(400);
  ok('time picker: Cancel restores it too', (await field.textContent()).trim() === before && drafted2 !== before, `${drafted2} → ${(await field.textContent()).trim()}`);
  await field.click(); await p.waitForTimeout(500);
  await p.keyboard.press('Tab'); await p.keyboard.press(await stepFocused()); await p.waitForTimeout(600);
  const drafted3 = (await field.textContent()).trim();
  await p.locator('.sg-timepicker-panel').getByRole('button', { name: W.time.done, exact: true }).click(); await p.waitForTimeout(400);
  ok('time picker: Done takes the draft', (await field.textContent()).trim() === drafted3 && drafted3 !== before && (await p.locator('.sg-timepicker-panel').count()) === 0, `${before} → ${drafted3}`);
  /* a turned wheel is a choice: Tab out of the panel takes it, like a click outside, and goes on to the next field;
     Shift+Tab before the first wheel closes it and lands on the field (TimePicker-3) */
  await field.click(); await p.waitForTimeout(500);
  await p.keyboard.press(await stepFocused()); await p.waitForTimeout(600);
  const drafted4 = (await field.textContent()).trim();
  for (let i = 0; i < 4; i++) await p.keyboard.press(engine === 'webkit' ? 'Alt+Tab' : 'Tab');   /* minute → Cancel → Done → out */
  await p.waitForTimeout(500);
  const after4 = (await field.textContent()).trim(), next4 = await p.evaluate(() => document.activeElement?.textContent?.trim());
  ok('time picker: Tab past Done closes the panel, takes the turned draft, and goes on to the next field', after4 === drafted4 && drafted4 !== drafted3 && (await panel.count()) === 0 && next4 === '18:45', `${drafted3} → ${drafted4} → ${after4} / focus ${next4}`);
  await field.click(); await p.waitForTimeout(500);
  await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Shift+Tab'); await p.waitForTimeout(500);   /* hour → AM/PM → out */
  ok('time picker: Shift+Tab before the first wheel closes it and focus goes back to the field', (await panel.count()) === 0 && (await field.evaluate((e) => e === document.activeElement)) && (await field.textContent()).trim() === after4, await p.evaluate(() => document.activeElement?.textContent?.trim()));
  ok('time picker: 24-hour and English formats', (await hook(t, 'button', 'hour24').textContent()).trim() === '18:45' && (await hook(t, 'button', 'time-other-locale').textContent()).trim() === L('오후 9:15', '9:15 PM'));
}

/* ================================================================ calendar: month / year chips and grids (and the wheel option) */
{
  const d = demo('date'), field = hook(d, 'button', 'birth');
  await field.scrollIntoViewIfNeeded(); await field.click(); await p.waitForTimeout(700);
  const panel = p.locator('.sg-datepicker-panel'), chips = panel.locator('.sg-calendar__chip');
  /* the year and month chips by their names ('1990년, 연도 선택'), not by their order, which follows the locale */
  const chipOf = (scope, which) => scope.getByRole('button', { name: new RegExp(`, ${which}$`) }).and(scope.locator('.sg-calendar__chip'));
  const yearChip = chipOf(panel, W.date.pickYear), monthChip = chipOf(panel, W.date.pickMonth);
  const chipText = async () => (await chips.allTextContents()).join(' ');
  const active = () => p.evaluate(() => document.activeElement?.textContent?.trim());
  ok('birth date: opens on the year grid (defaultMonth 1990), the year chip open, 1990 chosen and focused',
    (await panel.locator('.sg-calendar__cells--scroll').count()) === 1 && (await yearChip.getAttribute('aria-expanded')) === 'true' && (await active()) === L('1990', '1990년')
    && (await yearChip.textContent()) === L('1990', '1990년') && (await monthChip.textContent()) === L('January', '1월'),
    `${await chipText()} / focus ${await active()}`);
  ok('birth date: the chips in the locale\'s order (Korean: year, month; English: month, year)', (await chipText()) === L('January 1990', '1990년 1월'), await chipText());
  const mid = await panel.locator('.sg-calendar__cells--scroll').evaluate((g) => { const c = g.querySelector('[aria-selected="true"]'); return Math.round(c.offsetTop + c.offsetHeight / 2 - g.scrollTop - g.clientHeight / 2); });
  ok('birth date: the chosen year opens in the middle of the grid', Math.abs(mid) <= 2, `${mid}px off`);
  /* the grid's bottom corner cells, where they meet the panel's corners (16 px in both ways), are concentric with it:
     22 − 16 = 6 on that corner, the cell's 12 elsewhere (Calendar-1). The year grid's last row reaches them only
     scrolled to its end */
  const corners = () => panel.locator('.sg-calendar__cells').evaluate((g) => {
    const cs = [...g.children], last = cs.length - 1, first = last - (last % 3), pr = g.closest('.sg-datepicker-panel').getBoundingClientRect();
    const at = (c) => { const r = c.getBoundingClientRect(), st = getComputedStyle(c); return `${Math.round(r.left - pr.left)}/${Math.round(pr.bottom - r.bottom)} ${st.borderEndStartRadius} ${st.borderEndEndRadius} ${st.borderStartStartRadius}`; };
    return [at(cs[first]), at(cs[last])];
  });
  const yMid = await corners();
  await panel.locator('.sg-calendar__cells--scroll').evaluate((g) => { g.scrollTop = g.scrollHeight; }); await p.waitForTimeout(300);
  const yEnd = await corners();
  ok('birth date: the year grid\'s last row, scrolled to the panel\'s bottom, rounds its outer corner concentrically (6), not before',
    yMid.every((c) => / 12px 12px 12px$/.test(c)) && /^16\/16 6px 12px 12px$/.test(yEnd[0]), JSON.stringify({ yMid, yEnd }));
  await p.keyboard.type('1980'); await p.waitForTimeout(700);
  ok('birth date: typing 1980 in the year grid goes there', (await active()) === L('1980', '1980년'), await active());
  await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  ok('birth date: choosing a year goes on to the months of that year (month chip open, focus on the month)', (await chipText()) === L('January 1980', '1980년 1월') && (await monthChip.getAttribute('aria-expanded')) === 'true' && (await active()) === L('January', '1월'), `${await chipText()} / ${await active()}`);
  const mc = await corners();
  ok('birth date: the month grid\'s bottom corner cells are concentric with the panel (6 on the outer corner)', /^16\/16 6px 12px 12px$/.test(mc[0]) && / 12px 6px 12px$/.test(mc[1]) && /\/16 /.test(mc[1]), JSON.stringify(mc));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const focusDay = await p.evaluate(() => document.activeElement?.getAttribute('data-date'));
  ok('birth date: choosing a month returns to its days, focus on a day', (await panel.locator('.sg-calendar__grid').count()) === 1 && /^1980-03-/.test(focusDay ?? '') && (await chipText()) === L('March 1980', '1980년 3월'), `${focusDay} / ${await chipText()}`);
  await panel.locator('[data-date="1980-03-15"]').click(); await p.waitForTimeout(500);
  ok('birth date: picking a day fills the field', (await field.textContent()).includes('1980'), await field.textContent());
  /* max = today: in this year, the months after this one cannot be chosen */
  await field.click(); await p.waitForTimeout(600);   /* opens on the years again (openTo) */
  await p.keyboard.type(String(new Date().getFullYear())); await p.waitForTimeout(500); await p.keyboard.press('Enter'); await p.waitForTimeout(700);
  const now = new Date(), dis = await panel.locator('.sg-calendar__cell[aria-disabled="true"]').count();
  ok('birth date: with max = today, months after this one cannot be chosen', dis === 11 - now.getMonth() && (await yearChip.textContent()) === L(`${now.getFullYear()}`, `${now.getFullYear()}년`), `${dis} disabled, ${await chipText()}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  /* the wheel option: both chips open month and year wheels */
  const wf = hook(d, 'button', 'birth-wheels');
  await wf.scrollIntoViewIfNeeded(); await wf.click(); await p.waitForTimeout(700);
  /* the wheels by their names; their order follows the locale (Korean: year, month; English: month, year) */
  const year = panel.getByRole('spinbutton', { name: W.date.year, exact: true }), month = panel.getByRole('spinbutton', { name: W.date.month, exact: true });
  /* the first wheel takes the focus: the year in Korean, the month in English (then Tab reaches the year) */
  ok('wheel option: opens on the wheels (1990), the year wheel focused', (await year.getAttribute('aria-valuetext')) === L('1990', '1990년') && (await L(month, year).evaluate((e) => e === document.activeElement)), await year.getAttribute('aria-valuetext'));
  if (pw.LANG === 'en') await p.keyboard.press('Tab');
  const onYear = await year.evaluate((e) => e === document.activeElement);
  await p.keyboard.type('1980'); await p.waitForTimeout(700);
  await p.keyboard.press(L('Shift+Tab', 'Tab'));   /* to the month wheel beside it: after the year in Korean, before it in English */
  const onMonth = await month.evaluate((e) => e === document.activeElement);
  await p.keyboard.press('ArrowUp'); await p.keyboard.press('ArrowUp'); await p.waitForTimeout(600);
  ok('wheel option: typing a year, then the month wheel beside it (1월 → 3월)', onYear && onMonth && (await month.getAttribute('aria-valuetext')) === L('March', '3월') && (await chipText()) === L('March 1980', '1980년 3월'), `${onMonth} ${await chipText()}`);
  await p.keyboard.press('Enter'); await p.waitForTimeout(600);
  ok('wheel option: Enter returns to the days of that month', (await panel.locator('.sg-calendar__grid').count()) === 1 && /^1980-03-/.test(await p.evaluate(() => document.activeElement?.getAttribute('data-date') ?? '')));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);

  const cal = demo('calendar').locator('.sg-calendar');
  const box = () => cal.evaluate((e) => Math.round(e.getBoundingClientRect().height));
  const cYear = chipOf(cal, W.date.pickYear), cMonth = chipOf(cal, W.date.pickMonth), h0 = await box(), y0 = parseInt(await cYear.textContent());
  await cMonth.click(); await p.waitForTimeout(600);
  const h1 = await box(), months = await cal.locator('.sg-calendar__cell').count();
  await cYear.click(); await p.waitForTimeout(600);
  const h2 = await box();
  const range = () => cal.locator('.sg-calendar__caption').textContent();
  const r0 = await range(); await cal.getByRole('button', { name: W.date.prevYears, exact: true }).click(); await p.waitForTimeout(800); const r1 = await range();
  ok('calendar: the month chip opens 12 months and the year chip the years, in place (same size); ‹ pages the years back', h1 === h0 && h2 === h0 && months === 12 && parseInt(r1) < parseInt(r0), `${h0}/${h1}/${h2} px, ${months} months, ${r0} → ${r1}`);
  await cYear.click(); await p.waitForTimeout(500);
  ok('calendar: the open chip again shows the days', (await cal.locator('.sg-calendar__grid').count()) === 1 && (await cYear.getAttribute('aria-expanded')) === 'false' && parseInt(await cYear.textContent()) === y0);
}

/* ================================================================ navigation stack */
await go('lists');
{
  const n = demo('nav-stack'), title = () => n.locator('.sg-nav__page:not([inert]) .sg-appbar__title').textContent();
  /* the page on top, by the demo's hook on it */
  const top = () => n.locator('.sg-nav__page:not([inert]) .sg-navpage').getAttribute('data-case');
  const pages = () => n.locator('.sg-nav__page').count();
  const backButton = () => n.getByRole('button').and(n.locator('.sg-nav__page:not([inert]) .sg-nav__back'));
  /* where the focus is: the title inside a page's heading (as the page's hook; not the page itself, which takes the
     title's place when a page has none), else the hook of what has it (a row) */
  const focusAt = () => p.evaluate(() => { const a = document.activeElement; return a?.matches(':is(h1, h2, h3, h4, h5, h6).sg-appbar__title > [data-sg-nav-title]') ? `title ${a.closest('.sg-navpage')?.dataset.case}` : a?.dataset.case ?? (a?.textContent ?? '').slice(0, 20); });
  /* Safari does not focus a clicked button, so there is no row to go back to: the page's title takes focus instead */
  const webkitFocus = (t) => (engine === 'webkit' ? t : '\u0000');
  ok('navigation stack: starts on its first page', (await top()) === 'settings-page' && (await pages()) === 1);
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
  ok('navigation stack: push slides the page in from the trailing edge (reduced motion: fades in place)', (await top()) === 'profile-page' && settled && restsAt === 0 && (reduced ? faded : slid),
    `${xs.filter((_, i) => i % 4 === 0).join(' ')} (width ${path.width}, 90 % in ${Math.round(t90)} ms, at rest ${restsAt}${reduced ? `, faded ${!!path.faded}` : ''})`);
  /* its accessible name as the demo builds it: the stack's back label (labels.back), then the title of the page below */
  const backName = `${L('Back', '뒤로')}: ${L('Settings', '설정')}`;
  ok('navigation stack: the back button is named after the page below', (await n.getByRole('button', { name: backName, exact: true }).and(n.locator('.sg-nav__page:not([inert]) .sg-nav__back')).count()) === 1, await backButton().textContent());
  ok('navigation stack: focus moves to the new page title', (await focusAt()) === 'title profile-page', await focusAt());
  await hook(n, 'button', 'security-row').click(); await p.waitForTimeout(800);
  const twoStep = hook(n, 'switch', 'two-step');
  await twoStep.click(); await p.waitForTimeout(200);
  await hook(n, 'button', 'password-row').click(); await p.waitForTimeout(800);
  const kept = await n.locator('.sg-nav__page').evaluateAll((ps) => ps.map((x) => `${x.hasAttribute('inert') ? 'i' : '-'}${x.hasAttribute('data-hidden') ? 'h' : '-'}`).join(' '));
  ok('navigation stack: four deep; the pages below are kept but hidden and inert', (await pages()) === 4 && (await top()) === 'password-page' && kept === 'ih ih ih --', kept);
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
  const W = await n.evaluate((e) => e.getBoundingClientRect().width);
  const flash = back.some(([x, o], i) => i > 0 && ((x < back[i - 1][0] - 1 && x < W - 1) || o > back[i - 1][1] + 0.01));
  ok('navigation stack: going back, the page leaves without flashing back over the screen at the end', leave.at(-1) === 'gone' && !flash && back.length > 3, `${back.length} frames: ${leave.filter((x) => x !== 'gone').join(' ')} → gone`);
  await p.waitForTimeout(200);
  ok('navigation stack: back drops the page; focus returns to the row that opened it; the page below kept its state', (await top()) === 'security-page' && (await pages()) === 3
    && [webkitFocus('title security-page'), 'password-row'].includes(await focusAt()) && (await twoStep.getAttribute('aria-checked')) === 'false',
    `${await title()} / ${await pages()} pages / focus ${await focusAt()} / 2-step ${await twoStep.getAttribute('aria-checked')}`);
  await hook(n, 'button', 'password-row').click(); await p.waitForTimeout(800);
  await hook(n, 'button', 'password-done').click(); await p.waitForTimeout(900);
  ok('navigation stack: popToRoot goes back to the first page and focus to the row that started it', (await top()) === 'settings-page' && (await pages()) === 1 && (await focusAt()) === 'profile-row',
    `${await title()} / ${await pages()} pages / focus ${await focusAt()}`);
  /* the value a deeper page sets shows on the page that opened it */
  const dark = L('Dark', '다크');   /* the option, by its name (the page's words), and as the row then shows it */
  await hook(n, 'button', 'appearance-row').click(); await p.waitForTimeout(800);
  await n.getByRole('radio', { name: dark, exact: true }).click(); await p.waitForTimeout(150);
  await backButton().click(); await p.waitForTimeout(800);
  ok('navigation stack: a choice made on a deeper page shows on the row that opened it', (await hook(n, 'button', 'appearance-row').textContent()).includes(dark));
  /* rapid: a second push while one is sliding is ignored (no half-pushed pages) */
  await hook(n, 'button', 'profile-row').evaluate((e) => { e.click(); e.click(); });
  await p.waitForTimeout(900);
  ok('navigation stack: a double click pushes once', (await pages()) === 2, `${await pages()} pages`);
  /* a push passes its place before it settles (lively, playful): held where the page is furthest past it, the strip
     it leaves at the stack's end edge is the page's own background, not what is behind it (the stack, painted magenta
     here so that it cannot pass for the page, and the edge shadow) */
  if (!reduced) {
    await backButton().click(); await p.waitForTimeout(900);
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
    await n.evaluate((e) => { e.getAnimations({ subtree: true }).forEach((a) => a.finish()); e.querySelector('.sg-nav').style.background = ''; }); await p.waitForTimeout(300);
    const want = peak.bg.match(/\d+/g).slice(0, 3).map(Number), off = Math.max(...px.map((v, i) => Math.abs(v - want[i])));
    /* (calm has no overshoot: no strip to see; the others must have one, or the check saw nothing) */
    const calm = /motion=calm/.test(Q);
    ok('navigation stack: past its place, the pushed page leaves no strip of what is behind it at its end edge', calm ? peak.x > -4 : peak.x <= -4 && off <= 3, `overshoot ${peak.x} px, end edge rgb(${px.join(',')}) vs page ${peak.bg}`);
  }
}

ok('no page errors', errs.length === 0, errs.slice(0, 3).join(' | '));
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await b.close();
process.exitCode = failed ? 1 : 0;
