// Selection & input components in a real browser: checkbox, radio, choice list, select, calendar, date picker.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/selection.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/selection -g 'select' --trace on
//   (Q for settings, as run.mjs sets it for the variants: Q='?rm=1')
// covers: selection   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Button, Checkbox, ChoiceList, Combobox, ContextMenu, DatePicker, Radio, RadioGroup, Select   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order; the checks are the suite's own lines, with the same names. The
// waits are until the page is still (pw.quiet), and after a step that closes a panel until the panel has gone (with
// reduced motion a picker closes after a timer, which quiet cannot see). Left fixed, each with its reason: the
// frames read on purpose while a motion runs, and the pauses between wheel events, which pace the gesture. The page
// errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, check, skip, engine, pw, hook, L } from '../fixtures.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

const Q = process.env.Q || '';
const reduced = /rm=1/.test(Q);
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a docs page, once its demos are there and still */
const go = async (p, id) => {
  await p.goto(`${pw.GALLERY}/${Q}#/${id}`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 });
  await settle(p, 600);
};
/* after a step that closes a panel (a listbox, a picker's dialog, a menu): until it has left the page, then still.
   1.5 s at most: a picker's close after a choice (260 ms) and the panel's exit, with room for a slow runner, but no
   close that takes seconds. A panel still there then is read at once, by the check after it, with no settling to
   give it more time */
const gone = async (p, loc) => {
  const left = await loc.first().waitFor({ state: 'detached', timeout: 1500 }).then(() => true, () => false);
  if (left) await settle(p, 300);
  return left;
};
/* record a reading every frame in the page while `act` runs */
const frames = (p, act, read, ms = 450) => p.evaluate(({ act, read, ms }) => new Promise((res) => {
  const a = new Function(`return (${act})`)(), r = new Function(`return (${read})`)();
  const out = []; const t0 = performance.now(); a();
  const f = () => { out.push(r()); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(out); };
  requestAnimationFrame(f);
}), { act, read, ms });
/* a mark drawn by a CSS transition as `input` is clicked: `read` (page code, given the mark) at 41 moments spread evenly
   over the transition, held there (pw.SCRUB), so a machine that draws few frames sees the same motion as a fast one.
   { xs, ms }: the readings and the transition's length; no readings when nothing ran on the mark */
const drawnBy = (input, mark, read) => input.evaluate((el, [src, mark, read]) => {
  const scrub = new Function(`return ${src}`)(), r = new Function('m', `return ${read}`), m = el.parentElement.querySelector(mark);
  el.click();
  const anims = m.getAnimations();   /* asks for the styles first, which starts the transition */
  return anims.length ? { xs: scrub(anims, () => r(m)), ms: Math.round(scrub.end(anims)) } : { xs: [], ms: 0 };
}, [pw.SCRUB, mark, read]);
/* from `a` to `z` through eight or more different values in between, no step over 35 % of the way, 90 % of it in 80 ms
   or more: neither a jump, nor steps, nor a flash */
const leap = (xs) => Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i]))) / Math.abs(xs.at(-1) - xs[0]);
const draws = ({ xs, ms }, a, z) => xs.length > 0 && Math.abs(xs[0] - a) < 0.01 && Math.abs(xs.at(-1) - z) < 0.01 && between([...new Set(xs)], a, z) >= 8 && leap(xs) <= 0.35 && pw.t90(xs, ms) >= 80;
const path = ({ xs, ms }) => `${ms} ms: ${xs.filter((_, i) => i % 5 === 0).map((x) => x.toFixed(2)).join(' ')}`;
const between = (xs, a, z) => xs.filter((x) => Math.abs(x - a) > 0.01 && Math.abs(x - z) > 0.01).length;
/* the listbox a select trigger opens (portalled: found through its aria-controls) */
const listOf = async (p, trigger) => p.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';   /* Option+Tab in Safari: its Tab skips buttons */
/* the travel mode's radios and select share one value (the page's): set to Car by its radio, as the radio steps left
   it on the suite's one page, so that choosing Walk in the select changes it, and ㅈ starts on an option it matches */
const startOnCar = async (p, who) => {
  await hook(hook(p, 'group', 'travel-mode'), 'radio', 'car').check(); await settle(p, 300);
  const shown = await hook(p, 'combobox', 'travel-mode-select').textContent();
  check(`${who}: it starts on Car (set by its radio)`, shown.includes(L('Car', '자동차')), shown);
};

/* ---------------- checkbox */
test('checkbox', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const c = hook(p, 'checkbox', 'marketing');
  await c.click();
  const off = !(await c.isChecked());
  await settle(p, 200);
  /* on again: the tick is drawn from nothing (its dash pushed out, 23) to whole (3) */
  const tick = await drawnBy(c, '.sg-check__tick', 'parseFloat(getComputedStyle(m).strokeDashoffset)');
  const on = await c.isChecked();
  check('checkbox: click toggles', off && on, `off ${off}, on again ${on}`);
  if (!reduced) check('checkbox: the tick is drawn, not shown at once', draws(tick, 23, 3), path(tick));
  await c.focus(); await p.keyboard.press('Space');
  check('checkbox: Space toggles', !(await c.isChecked()));
  const parent = hook(p, 'checkbox', 'all-amenities');
  const ind0 = await parent.evaluate((e) => e.indeterminate);
  await parent.click(); await settle(p, 200);
  const allChecked = await p.locator('.sg-check__input').evaluateAll((xs) => xs.slice(1, 5).every((x) => x.checked));
  await hook(p, 'checkbox', 'toilet').click();
  const ind1 = await parent.evaluate((e) => e.indeterminate);
  check('checkbox: "all" shows mixed, checks every child, and goes mixed again when one is cleared', ind0 && allChecked && ind1, `${ind0} → all ${allChecked} → ${ind1}`);
  await settle(p, 300);
  /* drawn as a chosen box is (one of its children still chosen), in whatever theme the page is in */
  const mixed = await parent.evaluate((e) => ({ bg: getComputedStyle(e.nextElementSibling).backgroundColor, dash: +getComputedStyle(e.nextElementSibling.querySelector('.sg-check__dash')).opacity }));
  const chosen = await p.locator('.sg-check__input').evaluateAll((xs) => { const x = xs.slice(1, 5).find((i) => i.checked); return x && getComputedStyle(x.nextElementSibling).backgroundColor; });
  check('checkbox: mixed is drawn filled, with the dash', !!chosen && mixed.bg === chosen && mixed.dash === 1, JSON.stringify({ ...mixed, chosen }));
});

test('checkbox: an error', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const demo = p.locator('[data-demo="checkbox-error"]'), bare = hook(demo, 'checkbox', 'error-bare'), terms = hook(demo, 'checkbox', 'error-terms');
  const ring = () => bare.evaluate((e) => { const c = getComputedStyle(e.nextElementSibling); return { edge: c.boxShadow, focus: c.outlineStyle === 'none' ? null : c.outlineColor }; });
  await bare.scrollIntoViewIfNeeded(); await p.mouse.move(0, 0); await settle(p, 300);
  const rest = await ring();
  await bare.hover(); await settle(p, 300);
  const over = await ring();
  check('checkbox with an error: the same ring on the box under the pointer as at rest', rest.edge !== 'none' && over.edge === rest.edge, JSON.stringify({ rest, over }));
  await hook(demo, 'checkbox', 'error-mixed').focus(); await p.keyboard.press(TAB); await settle(p, 300);
  const focused = await ring();
  check('checkbox with an error: the focus ring is drawn as well, in another colour', focused.edge === rest.edge && !!focused.focus && !rest.edge.startsWith(focused.focus), JSON.stringify(focused));
  await demo.locator('.sg-check-field__error').first().click();
  const pressed = await terms.isChecked();
  await terms.focus(); await p.keyboard.press('Space'); await settle(p, 300);
  const cleared = await terms.evaluate((e) => ({ checked: e.checked, invalid: e.getAttribute('aria-invalid'), focused: e === document.activeElement }));
  check('checkbox with an error: a click on its words toggles nothing; ticked, the error goes and the focus stays', !pressed && cleared.checked && cleared.invalid === null && cleared.focused, JSON.stringify({ pressed, ...cleared }));
});

/* the state is told without the colour (WCAG 1.4.1): an empty box by a heavier edge than one without an error, a filled
   one, ticked or mixed, by a line between the edge and the fill that reads against both */
const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { const x = +v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
const drawn = (loc) => loc.evaluate((e) => {
  const b = e.nextElementSibling, c = getComputedStyle(b), edge = getComputedStyle(b, '::before');
  return { rings: [...c.boxShadow.matchAll(/(rgba?\([^)]*\)) 0px 0px 0px ([\d.]+)px inset/g)].map((m) => ({ colour: m[1], to: +m[2] })), fill: c.backgroundColor, focus: c.outlineStyle === 'none' ? null : c.outlineColor,
    edge: edge.content === 'none' ? null : { colour: edge.borderTopColor, width: parseFloat(edge.borderTopWidth), line: edge.boxShadow }, mark: +getComputedStyle(b.querySelector(e.indeterminate ? '.sg-check__dash' : '.sg-check__tick')).opacity };
});
test('checkbox: an error is told by its shape too', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const demo = p.locator('[data-demo="checkbox-error"]'), plain = await drawn(p.locator('.sg-check__input:not(:checked, :indeterminate, [aria-invalid]):enabled').first());
  await p.mouse.move(0, 0);
  const empty = await drawn(hook(demo, 'checkbox', 'error-bare'));
  check('checkbox with an error, empty: its edge is at least 1 px heavier than without one', empty.rings[0]?.to >= plain.rings[0].to + 1, JSON.stringify({ empty: empty.rings, plain: plain.rings }));
  /* in the value of a KeyValueList, whose own custom properties reach it: nothing is painted inside the edge */
  const kv = await hook(demo, 'checkbox', 'error-bare').evaluate((e) => {
    const list = document.querySelector('.sg-kv') ?? Object.assign(document.createElement('dl'), { className: 'sg-kv' }), wrap = e.closest('label').parentElement;
    wrap.before(list); list.append(wrap);
    return getComputedStyle(e.nextElementSibling).getPropertyValue('--_line').trim();
  }), inKv = (await drawn(hook(demo, 'checkbox', 'error-bare'))).rings.map((r) => r.to);
  check('checkbox with an error, empty, in a KeyValueList: its inside stays empty', kv !== '' && inKv.join() === `${empty.rings[0].to},0`, JSON.stringify({ kv, inKv }));
  for (const [state, id] of [['ticked', 'error-described'], ['mixed', 'error-mixed']]) {
    const box = hook(demo, 'checkbox', id);
    const read = (d) => ({ line: d.rings[1] && contrast(d.rings[1].colour, d.fill), edge: d.rings[1] && contrast(d.rings[1].colour, d.rings[0].colour), wide: d.rings[1] && d.rings[1].to - d.rings[0].to, mark: d.mark });
    const rest = await drawn(box), r = read(rest);
    check(`checkbox with an error, ${state}: a line inside the edge reads against the fill and the edge (3:1), and the mark stays`, r.line >= 3 && r.edge >= 3 && r.wide >= 1.5 && r.mark === 1, JSON.stringify({ ...r, rings: rest.rings, fill: rest.fill }));
    await box.focus(); await p.keyboard.press('Shift'); await settle(p, 300);
    const f = await drawn(box);
    check(`checkbox with an error, ${state} and focused: drawn the same, with the focus ring as well`, !!f.focus && JSON.stringify(f.rings) === JSON.stringify(rest.rings), JSON.stringify(f));
  }
});
test('checkbox: an error in forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('checkbox: an error in forced colours', 'only Chromium emulates them');
  const p = await newPage({ forcedColors: 'active' });
  await go(p, 'selection');
  const demo = p.locator('[data-demo="checkbox-error"]');
  /* read in the demo: Highlight is another colour outside the theme's root */
  const system = await demo.evaluate((d) => { const i = d.appendChild(document.createElement('i')); i.style.forcedColorAdjust = 'none'; const of = (c) => { i.style.color = c; return getComputedStyle(i).color; }; const all = Object.fromEntries(['Canvas', 'CanvasText', 'Highlight', 'HighlightText', 'GrayText'].map((c) => [c, of(c)])); i.remove(); return all; });
  for (const [state, id] of [['empty', 'error-bare'], ['ticked', 'error-described'], ['mixed', 'error-mixed']]) {
    const box = hook(demo, 'checkbox', id), full = state !== 'empty', d = await drawn(box);
    check(`forced colours, ${state} with an error: a heavy edge in the text colour, a line that reads against the fill, no theme colour`,
      d.rings.length === 0 && d.edge?.colour === system.CanvasText && d.edge.width >= (full ? 2 : 3) && (!full || (d.fill === system.Highlight && d.edge.line.startsWith(system.HighlightText))), JSON.stringify(d));
    await box.evaluate((e) => { e.disabled = true; }); await settle(p, 300);
    const off = await drawn(box);
    check(`forced colours, ${state} with an error, disabled: GrayText`, off.edge?.colour === system.GrayText && (!full || (off.fill === system.GrayText && off.edge.line.startsWith(system.Canvas))), JSON.stringify(off));
  }
});

/* ---------------- radio */
test('radio', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const mode = hook(p, 'group', 'travel-mode'), bike = hook(mode, 'radio', 'bike');   /* the choice list below has one too */
  const dot = await drawnBy(bike, '.sg-check__dot', 'new DOMMatrix(getComputedStyle(m).transform).a');
  check('radio: click selects', await bike.isChecked());
  if (!reduced) check('radio: the dot grows, not shown at once', draws(dot, 0, 1), path(dot));
  await bike.focus(); await p.keyboard.press('ArrowDown');
  check('radio: ↓ moves to and selects the next (native radio group)', await hook(mode, 'radio', 'car').isChecked());
  await p.keyboard.press('ArrowDown');
  check('radio: a disabled radio is skipped by the arrows', !(await hook(mode, 'radio', 'boat').isChecked()));
  /* a group with nothing chosen (a RadioGroup with no value): every radio of it is :indeterminate then, and none may
     look chosen. Cleared here in the page, as such a group renders, and put back after. Each box is read once its
     transitions have ended (the arrows above have just moved the choice, and the box they left eases out of the
     chosen colour), in whatever theme the page is in */
  const none = await mode.evaluate(async (g) => {
    /* the group's own finite animations (its transitions), running or about to: none of the page's others */
    const rest = async () => {
      await new Promise(requestAnimationFrame);
      const own = g.getAnimations({ subtree: true }).filter((a) => (a.playState === 'running' || a.pending) && Number.isFinite(a.effect?.getComputedTiming?.().endTime));
      await Promise.all(own.map((a) => a.finished.catch(() => {})));
      await new Promise(requestAnimationFrame);
    };
    const ins = [...g.querySelectorAll('.sg-check__input')], was = ins.find((i) => i.checked);
    await rest();
    const plain = getComputedStyle(ins.find((i) => !i.checked && !i.disabled).nextElementSibling).backgroundColor;
    ins.forEach((i) => { i.checked = false; });
    await rest();
    const out = ins.map((i) => ({ ind: i.matches(':indeterminate'), bg: getComputedStyle(i.nextElementSibling).backgroundColor }));
    if (was) was.checked = true;
    return { plain, out };
  });
  check('radio: with none of its group chosen, no radio looks chosen', none.out.length > 1 && none.out.every((r) => r.ind && r.bg === none.plain), JSON.stringify(none));
});

/* ---------------- choice list */
test('choice list', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const page = p.locator('.docs__page');
  /* the rows by their titles: the options' names, the page's words */
  const appearance = hook(page, 'radiogroup', 'appearance');
  const dark = appearance.getByRole('radio', { name: L('Dark', '다크'), exact: true }), system = appearance.getByRole('radio', { name: L('System', '시스템 설정'), exact: true });
  await dark.click(); await settle(p, 400);
  check('choice list: clicking a row chooses it (checkmark shows)', (await dark.getAttribute('aria-checked')) === 'true' && await dark.locator('.sg-choice__check').evaluate((e) => +getComputedStyle(e).opacity > 0.5));
  await dark.focus(); await p.keyboard.press('ArrowDown'); await settle(p, 150);   /* WebKit does not focus a clicked button */
  check('choice list: ↓ moves focus and selection to the next row', (await system.getAttribute('aria-checked')) === 'true');
  /* #125: the title alone names an option; the line under it and the trailing slot describe it */
  const described = (l) => l.evaluate((e) => (e.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean).map((id) => document.getElementById(id)?.textContent).join(' | '));
  check('choice list: the description line is read as the description, not the name', (await system.count()) === 1 && await described(system) === L('Follows the device setting', '기기 설정을 따라요'), await described(system));
  const route = hook(page, 'radiogroup', 'route');
  const bike = route.getByRole('radio', { name: L('Bike', '자전거'), exact: true }), ferry = route.getByRole('radio', { name: L('Ferry', '배'), exact: true });
  check('choice list (trailing): the time at the end is read after the description; a disabled row still says it is coming', await described(bike) === `${L('Shared bikes at the station', '역 앞 공유 자전거')} | ${L('17 min', '17분')}` && await described(ferry) === L('Coming soon', '준비 중') && (await ferry.getAttribute('aria-disabled')) === 'true', `${await described(bike)} / ${await described(ferry)}`);
  const row = await bike.evaluate((b) => {
    const r = (sel) => b.querySelector(sel).getBoundingClientRect(), lead = b.querySelector('.sg-list-item__leading');
    const t = r('.sg-list-item__text'), tr = r('.sg-list-item__trailing'), ch = r('.sg-choice__check'), bb = b.getBoundingClientRect();
    return { tile: getComputedStyle(lead).backgroundColor, lead: r('.sg-list-item__leading').width, order: t.right <= tr.left + 0.5 && tr.right <= ch.left + 0.5, end: +(bb.right - ch.right).toFixed(1) };
  });
  check('choice list (plainIcon, trailing): the icon has no tile in the same 30 px box; text, trailing and check in that order, the check 16 px from the end', /rgba\(0, 0, 0, 0\)|transparent/.test(row.tile) && row.lead === 30 && row.order && row.end === 16, JSON.stringify(row));
  /* focused first: WebKit does not focus a clicked button */
  const bus = route.getByRole('radio', { name: L('Train and bus', '기차와 버스'), exact: true }), walk = route.getByRole('radio', { name: L('Walk', '도보'), exact: true });
  await bus.click(); await bus.focus(); await p.keyboard.press('ArrowDown'); await settle(p, 150);
  check('choice list (trailing): ↓ from the last enabled row skips the disabled one and wraps to the first', (await walk.getAttribute('aria-checked')) === 'true' && (await walk.evaluate((e) => e === document.activeElement)));
  const weather = hook(page, 'group', 'notify').getByRole('checkbox', { name: L('Weather alerts', '날씨 경보'), exact: true });
  await weather.click(); await weather.press('Space');
  check('choice list (multiple): click and Space toggle independently', (await weather.getAttribute('aria-checked')) === 'false');
  /* columns (#564): the list's own width decides how many columns there are, at most three, each at least 160 px;
     the cells' 8 px gaps count in the fit. Widened and narrowed again across each threshold, both ways */
  const cols = (id, w) => hook(page, 'group', id).evaluate((l, w) => {
    l.style.width = `${w}px`;
    const rows = [...l.querySelectorAll(':scope > .sg-list-row')].map((r) => r.getBoundingClientRect());
    return new Set(rows.map((r) => Math.round(r.left))).size;
  }, w);
  const widths = [319, 320, 327, 328, 479, 480, 495, 496, 700, 496, 495, 480, 479, 328, 327, 320, 319];
  const grouped = [], cells = [];
  for (const w of widths) { grouped.push(await cols('places', w)); cells.push(await cols('places-cells', w)); }
  check('choice list (columns): grouped, 1 → 2 → 3 columns at 320 and 480 px of list, and back', grouped.join('') === '12222333333322221', grouped.join(''));
  check('choice list (columns, cells): the gaps count, 1 → 2 → 3 at 328 and 496 px, and back', cells.join('') === '11122223332222111', cells.join(''));
  /* reading order across the columns: ↓ from the first option goes to the second, beside it (at three columns' width) */
  await cols('places', 700);
  const places = hook(page, 'group', 'places'), first = places.getByRole('checkbox').first();
  await first.focus(); await p.keyboard.press('ArrowDown');
  const beside = await places.evaluate((l) => { const b = [...l.querySelectorAll('[data-sg-choice]')]; const a = b.indexOf(document.activeElement); const r0 = b[0].getBoundingClientRect(), r = b[a].getBoundingClientRect(); return { a, sameRow: Math.abs(r.top - r0.top) < 1 }; });
  check('choice list (columns): ↓ moves in reading order, to the option beside', beside.a === 1 && beside.sameRow, JSON.stringify(beside));
  /* the grouped card: no hairline drawn past its edges (the last row's and column's are clipped); cells: no hairlines */
  const lines = await hook(page, 'group', 'places-cells').evaluate((l) => [...l.querySelectorAll(':scope > .sg-list-row')].every((r) => getComputedStyle(r, '::before').content === 'none'));
  check('choice list (cells): no hairlines between cells', lines);
});

/* ---------------- select */
test('select', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const cb = hook(p, 'combobox', 'travel-mode-select');
  const lists = p.getByRole('listbox');
  /* the options' names, the page's words, as the trigger shows the chosen one's (the options found by their hooks) */
  const walk = L('Walk', '도보'), car = L('Car', '자동차');
  await startOnCar(p, 'select');
  await cb.scrollIntoViewIfNeeded();
  /* bloom: sample the panel's scale while a real click opens it */
  await p.evaluate(() => { window.__sc = []; window.__rec = true; const f = () => { const l = document.querySelector('.sg-listbox'); if (l) window.__sc.push(new DOMMatrix(getComputedStyle(l).transform).d); if (window.__rec) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await cb.click(); await settle(p, 650);
  const sc = await p.evaluate(() => { window.__rec = false; return window.__sc; });
  const lb = p.getByRole('listbox');
  const lr = await p.locator('.sg-listbox').boundingBox(), cr = await cb.boundingBox();
  const beside = lr.y >= cr.y + cr.height - 1 || lr.y + lr.height <= cr.y + 1;   /* below, or flipped above near the bottom */
  check('select: click opens a listbox beside the field, at least as wide', (await lb.count()) === 1 && beside && lr.width >= cr.width - 1, `width ${lr.width.toFixed(0)} vs ${cr.width.toFixed(0)}`);
  if (!reduced) check('select: the listbox blooms in', sc.some((x) => x > 0.05 && x < 0.95), `bloom frames ${sc.filter((x) => x > 0.05 && x < 0.95).length}`, { timing: true });
  await hook(await listOf(p, cb), 'option', 'walk').click(); await gone(p, lists);
  check('select: clicking an option chooses it, closes, focus stays on the field', (await cb.textContent()).includes(walk) && (await p.getByRole('listbox').count()) === 0 && await cb.evaluate((e) => e === document.activeElement), await cb.textContent());
  /* keyboard from a known state (Walk): ↓ opens on it, End → last enabled (Car; Train is disabled), Enter chooses */
  await cb.focus(); await p.keyboard.press('ArrowDown'); await settle(p, 250);
  const act0 = await p.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-activedescendant'))?.textContent);
  await p.keyboard.press('End'); await p.keyboard.press('Enter'); const shut = await gone(p, lists);
  check('select (keyboard): ↓ opens on the current option, End goes to the last enabled one (skips disabled), Enter chooses', act0?.includes(walk) && (await cb.textContent()).includes(car) && shut, `${act0} → ${await cb.textContent()}`);
  await cb.focus(); await p.keyboard.press('Enter'); await settle(p, 250); await p.keyboard.press('Escape'); await gone(p, lists);
  check('select: Escape closes, focus stays on the field', (await p.getByRole('listbox').count()) === 0 && await cb.evaluate((e) => e === document.activeElement));

  const region = hook(p, 'combobox', 'region');
  await region.focus(); await p.keyboard.press('ArrowDown'); await settle(p, 250);
  await p.keyboard.press('End'); await settle(p, 200);
  const vis = await p.evaluate(() => { const lb = document.querySelector('.sg-listbox [data-sg-content]').getBoundingClientRect(); const a = document.querySelector('.sg-option[data-active]').getBoundingClientRect(); return a.top >= lb.top - 1 && a.bottom <= lb.bottom + 1; });
  const groups = await p.locator('.sg-listbox [role=group]').count();
  check('select: long grouped list scrolls inside the panel; the active option is kept in view', vis && groups === 4, `groups ${groups}`);
  /* until the region's own list has left the page, not a fixed wait: a fixed 300 ms failed on busy machines
     (Firefox, #113) */
  const listId = await region.getAttribute('aria-controls');
  await p.mouse.click(1200, 120);
  const closed = await p.waitForFunction((id) => !!id && !document.getElementById(id), listId, { timeout: 5000 }).then(() => true, () => false);
  check('select: a click outside closes it', closed && (await p.getByRole('listbox').count()) === 0, closed ? '' : `list ${listId} still in the page`);

  const inl = hook(p, 'combobox', 'sound');
  await inl.click(); await settle(p, 400);
  const ir = await inl.boundingBox(), il = await p.locator('.sg-listbox').boundingBox();
  check('select (inline, bottom-end): the panel aligns to the field\'s right edge', Math.abs(il.x + il.width - (ir.x + ir.width)) < 2, `${(il.x + il.width).toFixed(0)} vs ${(ir.x + ir.width).toFixed(0)}`);
  await p.keyboard.press('Escape'); await gone(p, lists);
});

/* ---------------- combobox: a press on its panel that is not on an option (its edge, the line that says nothing was
   found) leaves the focus in the field, the list open and the text as typed */
test('combobox: a press on the panel beside its options', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const city = hook(p, 'combobox', 'city');
  await city.scrollIntoViewIfNeeded(); await city.click(); await settle(p, 400);
  const panel = p.locator('.sg-combobox__panel');
  const state = () => city.evaluate((el) => ({ focus: el === document.activeElement, open: el.getAttribute('aria-expanded'), text: el.value }));
  const before = await state(), b = await panel.boundingBox();
  await p.mouse.click(b.x + b.width - 3, b.y + b.height / 2); await settle(p, 300);   /* where a scrollbar would be */
  const edge = await state();
  check('combobox: a press at the panel\'s edge keeps the focus, the list and the text', edge.focus && edge.open === 'true' && edge.text === before.text, JSON.stringify(edge));
  await city.fill('zzz'); await settle(p, 400);
  const none = await panel.boundingBox();
  await p.mouse.click(none.x + none.width / 2, none.y + none.height / 2); await settle(p, 300);
  const empty = await state();
  check('combobox: so does a press on the line that says nothing was found', empty.focus && empty.open === 'true' && empty.text === 'zzz', JSON.stringify(empty));
});

/* ---------------- select: a Korean keyboard on a button can send a bare consonant (there is nothing to compose a
   syllable in): ㅈ finds the options whose first syllable starts with it, a second ㅈ the next one (Select-1). Sent as
   the key event it is. The options are the Korean docs' words: on the English docs there is nothing for ㅈ to find */
test('select: a Korean initial consonant', async ({ newPage }) => {
  if (pw.LANG === 'en') skip('select: a Korean initial consonant', 'the English docs have no Korean options to find');
  const p = await newPage();
  await go(p, 'selection');
  const cb = hook(p, 'combobox', 'travel-mode-select');
  await startOnCar(p, 'select (ㅈ)');
  await cb.scrollIntoViewIfNeeded(); await settle(p, 200);
  const jamo = (k) => cb.evaluate((e, k) => e.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), k);
  const activeOpt = () => p.evaluate(() => document.getElementById(document.activeElement.getAttribute('aria-activedescendant') ?? '')?.textContent ?? '');
  await cb.focus(); await jamo('ㅈ'); await settle(p, 300);
  const j1 = await activeOpt(); await jamo('ㅈ'); await settle(p, 250);
  const j2 = await activeOpt();
  check('select: a Korean initial consonant (ㅈ) opens the list on 자전거, a second ㅈ moves to 자동차', (await p.getByRole('listbox').count()) === 1 && j1.includes('자전거') && j2.includes('자동차'), `${j1} → ${j2}`);
  await p.keyboard.press('Escape'); await gone(p, p.getByRole('listbox'));
});

/* ---------------- regression: a select whose chosen option is the last one (the inline distance unit → miles) must not
   scroll its own panel while it blooms (the glass rim and the items used to step down 4 px) */
test('select: the last option chosen', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const unit = hook(p, 'combobox', 'distance-unit');
  await unit.scrollIntoViewIfNeeded(); await unit.click(); await settle(p, 500);
  await hook(await listOf(p, unit), 'option', 'miles').click(); await gone(p, p.getByRole('listbox'));
  /* read every frame while it opens: the motion is what is checked */
  const st = await p.evaluate(() => new Promise((res) => {
    const out = []; const t0 = performance.now();
    document.querySelector('[role=combobox][data-case="distance-unit"]').click();
    const f = () => { const l = document.querySelector('.sg-listbox'); if (l) out.push(l.scrollTop); if (performance.now() - t0 < 600) requestAnimationFrame(f); else res(out); };
    requestAnimationFrame(f);
  }));
  const shown = await unit.textContent();
  check('select (last option chosen): the panel never scrolls itself while it opens (rim and items stay put)', shown.includes(L('Miles', '마일')) && st.length > 5 && st.every((v) => v === 0), `${shown} · panel scrollTop ${[...new Set(st)].join('→')}`);
  await p.keyboard.press('Escape'); await gone(p, p.getByRole('listbox'));
});

/* ---------------- date picker & calendar */
test('date picker', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const dp = hook(p, 'button', 'visit'), weekends = hook(p, 'button', 'weekends');
  await dp.scrollIntoViewIfNeeded(); await dp.click(); await settle(p, 500);
  const dlg = p.getByRole('dialog');
  const focusDay = () => p.evaluate(() => document.activeElement?.getAttribute('data-date'));
  const f0 = await focusDay();
  check('date picker: opens a calendar dialog with focus on a day', (await dlg.count()) === 1 && !!f0, f0);
  const disabledPast = await p.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 1); const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; const b = document.querySelector(`.sg-datepicker-panel [data-date="${iso}"]`); return b ? b.getAttribute('aria-disabled') === 'true' : true; });
  check('date picker: days before min are disabled', disabledPast);
  await p.keyboard.press('ArrowRight'); const f1 = await focusDay();
  const slide = await frames(p, `() => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }))`, `() => new DOMMatrix(getComputedStyle(document.querySelector('.sg-datepicker-panel .sg-calendar__body')).transform).e`, 500);
  const f2 = await focusDay();
  check('date picker: → moves a day; PageDown moves a month', f1 > f0 && f2.slice(5, 7) !== f1.slice(5, 7), `${f0} → ${f1} → ${f2}`);
  if (!reduced) check('date picker: PageDown slides the grid in', slide.some((x) => Math.abs(x) > 2), `max slide ${Math.max(...slide.map(Math.abs)).toFixed(1)}`, { timing: true });
  await p.keyboard.press('Enter'); await gone(p, dlg);
  check('date picker: Enter chooses, closes, and focus returns to the field', (await dlg.count()) === 0 && await dp.evaluate((e) => e === document.activeElement) && /\d/.test(await dp.textContent()), await dp.textContent());
  await dp.click(); await settle(p, 400); await p.keyboard.press('Escape'); await gone(p, dlg);
  check('date picker: Escape closes and focus returns to the field', (await dlg.count()) === 0 && await dp.evaluate((e) => e === document.activeElement));
  /* Tab leaves the panel as it leaves a popover (DatePicker-1): past the day grid and Clear (#607), its last stop,
     the panel closes and focus goes on from the field to the next one; Shift+Tab before the year chip, its first, closes it onto the field */
  const before = (await dp.textContent()).trim();
  await dp.click(); await settle(p, 500);
  await p.keyboard.press(TAB); const onClear = await p.evaluate(() => document.activeElement?.classList.contains('sg-picker-clear') ?? false);
  await p.keyboard.press(TAB); await gone(p, dlg);
  const nextName = await p.evaluate(() => document.activeElement?.getAttribute('aria-labelledby')?.split(' ').map((id) => document.getElementById(id)?.textContent).join(' '));
  check('date picker: Tab goes from the day grid to Clear; past it, it closes the panel and goes on to the next field', onClear && (await dlg.count()) === 0 && await weekends.evaluate((e) => e === document.activeElement) && (await dp.textContent()).trim() === before, `focus on ${nextName}`);
  await dp.click(); await settle(p, 500);
  /* the stops from the day back: Clear comes after it */
  const stops = await p.evaluate(() => [...document.querySelectorAll('.sg-datepicker-panel button:not(.sg-picker-clear)')].filter((b) => b.tabIndex >= 0 && !b.disabled && b.offsetParent && getComputedStyle(b).visibility !== 'hidden').length);
  for (let i = 0; i < stops; i++) await p.keyboard.press('Shift+Tab');
  /* the panel unmounts once its exit animation has finished: inert while it leaves, it may still be there after
     1.5 s on a loaded machine (Firefox, the field focused and the panel mounted). With the focus already on the field
     and the panel leaving, it is given 5 s more and the time is logged; an exit that never ends still fails. Read by
     the picker's own class in one snapshot (a hidden panel no longer matches the dialog role) */
  const panel = p.locator('.sg-datepicker-panel'), t0 = Date.now();
  const now = () => panel.evaluateAll((ps) => (ps.length === 0 ? 'gone' : ps.every((e) => e.inert) ? 'leaving' : 'there, not leaving'));
  const onField = () => dp.evaluate((e) => e === document.activeElement);
  await gone(p, panel);
  let state = await now();
  const grace = state === 'leaving' && await onField();
  if (grace) { await panel.first().waitFor({ state: 'detached', timeout: 5000 }).catch(() => {}); state = await now(); }
  check('date picker: Shift+Tab before its first stop closes the panel onto the field', state === 'gone' && (await dlg.count()) === 0 && await onField(),
    `${stops} stops, focus ${await p.evaluate(() => document.activeElement?.textContent?.slice(0, 20))}, the panel ${state}${grace ? ` after ${Date.now() - t0} ms` : ''}`);
  await weekends.click(); await settle(p, 400);
  /* and there are weekdays to read: a panel that did not open has none */
  const weekdays = await p.locator('.sg-datepicker-panel .sg-day').evaluateAll((bs) => { const wd = bs.filter((x) => { const d = new Date(x.dataset.date + 'T12:00'); return d.getDay() !== 0 && d.getDay() !== 6; }); return wd.length > 0 && wd.every((x) => x.getAttribute('aria-disabled') === 'true'); });
  check('date picker: isDateDisabled disables weekdays', weekdays);
  await p.keyboard.press('Escape'); await gone(p, dlg);
  /* the demo in the other language from the docs': en-US when they read Korean (Monday first, the month chip before
     the year), ko-KR when they read English (월 first, the year chip before the month) */
  const other = hook(p, 'button', 'date-other-locale');
  await other.click(); await settle(p, 400);
  const head = await p.locator('.sg-datepicker-panel th').allTextContents();
  const chipsEn = await p.locator('.sg-datepicker-panel .sg-calendar__chip').allTextContents();
  check('date picker: locale en-US, Monday first, the month chip before the year', pw.LANG === 'en'
    ? head.join('') === '월화수목금토일' && /^\d{4}년$/.test(chipsEn[0]) && /^\d{1,2}월$/.test(chipsEn[1])
    : head[0] === 'M' && /^[A-Z][a-z]+$/.test(chipsEn[0]) && /^\d{4}$/.test(chipsEn[1]), `${head.join('')} / ${chipsEn.join(' · ')}`);
  await p.keyboard.press('Escape'); await gone(p, dlg);
});

/* ---------------- scrolling the page with a panel open: nothing closes; the panel is glued to its anchor */
/* offset of the panel from its anchor (must not change while scrolling) */
const offset = (panelSel, anchorLoc) => anchorLoc.evaluate((e, sel) => {
  const pr = document.querySelector(sel)?.getBoundingClientRect(); if (!pr) return null;
  const a = e.getBoundingClientRect(); return { dx: pr.left - a.left, dy: pr.top - a.top };
}, panelSel);
const glued = async (p, name, open, panelSel, anchorLoc) => {
  const by = (d) => p.evaluate((d) => scrollBy({ top: d, behavior: 'instant' }), d);
  await p.evaluate(() => scrollTo(0, 0)); await settle(p, 150);
  await anchorLoc.scrollIntoViewIfNeeded(); await settle(p, 150);
  const room = await p.evaluate(() => document.documentElement.scrollHeight - innerHeight - scrollY);
  const way = room > 400 ? 1 : -1;
  if (way < 0 && (await p.evaluate(() => scrollY)) < 400) { await p.setViewportSize({ width: 1280, height: 480 }); await settle(p, 150); }
  await open(); await settle(p, 150);
  /* wait for the bloom to finish (playful overshoots and settles later than the others) */
  await p.evaluate((sel) => Promise.all((document.querySelector(sel)?.getAnimations({ subtree: true }) ?? []).map((a) => a.finished.catch(() => {}))), panelSel);
  await settle(p, 50);
  const o0 = await offset(panelSel, anchorLoc), y0 = await p.evaluate(() => scrollY);
  /* the wheel's notches 50 ms apart: the pace of the gesture */
  for (let i = 0; i < 4; i++) { await p.mouse.move(1180, 300); await p.mouse.wheel(0, way * 50); await p.waitForTimeout(50); }
  await settle(p, 250);
  const o1 = await offset(panelSel, anchorLoc), y1 = await p.evaluate(() => scrollY);
  /* and the page did scroll under it */
  check(`${name}: wheel-scrolling the page keeps it open, glued to its anchor`, !!o0 && !!o1 && Math.abs(o1.dx - o0.dx) < 1 && Math.abs(o1.dy - o0.dy) < 1 && Math.abs(y1 - y0) > 20, `${JSON.stringify(o0)} → ${JSON.stringify(o1)}, scrollY ${y0} → ${y1}`);
  /* out of the window and back: still open, still in place */
  /* whichever way the page has room to carry the anchor out of the window (a short window if neither) */
  const pick = () => anchorLoc.evaluate((e) => {
    const r = e.getBoundingClientRect(), below = document.documentElement.scrollHeight - innerHeight - scrollY;
    const down = r.bottom + 80, up = innerHeight - r.top + 80;
    return below >= down ? down : scrollY >= up ? -up : 0;
  });
  let far = await pick();
  if (!far) { await p.setViewportSize({ width: 1280, height: 300 }); await settle(p, 200); far = await pick(); }
  /* held out of the window for 250 ms (the old suite's wait): a close that the anchor leaving sets off, and its
     coming back would cancel, has that long to show */
  await by(far); await settle(p, 250); await p.waitForTimeout(250);
  const out = await anchorLoc.evaluate((e) => { const r = e.getBoundingClientRect(); return r.bottom < 0 || r.top > innerHeight; });
  const open1 = (await p.locator(panelSel).count()) === 1;
  await by(-far); await settle(p, 250);
  const o2 = await offset(panelSel, anchorLoc);
  check(`${name}: scrolled out of the window and back, still open and in place`, out && open1 && !!o2 && Math.abs(o2.dx - o0.dx) < 1 && Math.abs(o2.dy - o0.dy) < 1, `out ${out}, open ${open1}, ${JSON.stringify(o2)}`);
  await p.keyboard.press('Escape'); await gone(p, p.locator(panelSel));
  check(`${name}: Escape still closes it afterwards`, (await p.locator(panelSel).count()) === 0);
  await p.setViewportSize({ width: 1280, height: 900 });
};

test.describe('page scroll', () => {
  /* every frame while wheel-scrolling, the panel is exactly where the anchor is (no frame of lag) */
  test('no lag', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'selection');
    const dp = hook(p, 'button', 'visit');
    await dp.scrollIntoViewIfNeeded(); await p.evaluate(() => scrollBy(0, 200)); await dp.click(); await settle(p, 600);
    await p.evaluate(() => { window.__g = []; window.__y = []; window.__on = true; const pn = document.querySelector('.sg-datepicker-panel'), a = document.querySelector('[aria-haspopup=dialog]');
      const f = () => { window.__g.push(pn.getBoundingClientRect().top - a.getBoundingClientRect().top); window.__y.push(scrollY); if (window.__on) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await p.mouse.move(1150, 450);
    /* the wheel's notches a frame apart: the pace of the gesture */
    for (let i = 0; i < 20; i++) { await p.mouse.wheel(0, i < 10 ? -80 : 80); await p.waitForTimeout(16); }
    await settle(p, 300);
    const { g, y } = await p.evaluate(() => { window.__on = false; return { g: window.__g, y: window.__y }; });
    const off = g.filter((x) => Math.abs(x - g[0]) > 0.5).length, moved = Math.max(...y) - Math.min(...y);
    /* and the page did scroll under it: otherwise there was nothing to lag */
    check('page scroll: the panel moves with its anchor in every frame (no lag)', off === 0 && g.length > 20 && moved > 40, `${g.length} frames, ${off} off, the page scrolled over ${moved} px`);
    await p.keyboard.press('Escape'); await gone(p, p.getByRole('dialog'));
  });

  test('date picker and select', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'selection');
    const dp = hook(p, 'button', 'visit');
    await glued(p, 'date picker', () => dp.click(), '.sg-datepicker-panel', dp);
    const sel = hook(p, 'combobox', 'travel-mode-select');
    await glued(p, 'select', () => sel.click(), '.sg-listbox', sel);
  });

  test('popover, menu and context menu', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'overlays');
    const page = p.locator('.docs__page');
    const info = hook(page, 'button', 'info');
    await glued(p, 'popover', () => info.click(), '.sg-popover', info);
    const dir = hook(page, 'button', 'directions');
    await glued(p, 'menu', () => dir.click(), '.sg-menu', dir);
    /* context menu: a lifted item over a scrim — the page holds still while it is open */
    await p.setViewportSize({ width: 1280, height: 480 }); await settle(p, 200);
    const item = hook(page, 'button', 'photo');
    if (await item.count()) {
      await item.scrollIntoViewIfNeeded(); await item.click({ button: 'right' }); await settle(p, 500);
      const y0 = await p.evaluate(() => scrollY);
      /* a wheel's scroll can come after the call returns: still, then 300 ms (the old suite's wait) for a scroll that
         leaks past the scrim to show */
      await p.mouse.wheel(0, 200); await settle(p, 300); await p.waitForTimeout(300);
      const y1 = await p.evaluate(() => scrollY), stillOpen = (await p.locator('.sg-menu').count()) === 1;
      check('context menu: the page does not scroll under it, and it stays open', y1 === y0 && stillOpen, `scrollY ${y0} → ${y1}`);
      await p.keyboard.press('Escape'); await gone(p, p.locator('.sg-menu'));
      /* the wheel moves the page again (up if there is room above, else down) */
      const y2 = await p.evaluate(() => scrollY);
      await p.mouse.wheel(0, y2 > 150 ? -100 : 100); await settle(p, 300);
      const y3 = await p.evaluate(() => scrollY);
      check('context menu: after closing, the page scrolls again', (await p.locator('.sg-menu').count()) === 0 && !(await p.evaluate(() => document.body.style.overflow === 'hidden')) && Math.abs(y3 - y2) > 20, `scrollY ${y2} → ${y3}`);
    } else check('context menu demo found on the overlays page', false);
    await p.setViewportSize({ width: 1280, height: 900 });
  });
});

/* ---------------- names (#120): the lab's fields with a short label and a longer aria-label, and with neither. The
   aria-label names the field; the built-in words name it without either; Select's chosen option is its value, not
   part of its name (and the filter pill's prefix is in its name only); a picker's button reads the name, then its
   value. Read in every engine as Playwright computes the tree; in Chromium also from the browser's own tree, value
   included. Both languages, for the built-in words */
for (const lang of ['en', 'ko']) test(`names · ${lang}`, async ({ newPage }) => {
  const p = await newPage();
  const w = lang === 'en'
    ? { own: 'Call to compare (B)', apple: 'Apple', banana: 'Banana', select: 'Choose…', fruit: 'Fruit', date: 'Choose a date', dates: 'Choose dates', days: '3 days', time: 'Choose a time', toggle: 'Show suggestions' }
    : { own: '비교할 호출 (B)', apple: '사과', banana: '바나나', select: '선택…', fruit: '과일', date: '날짜 선택', dates: '기간 선택', days: '3일', time: '시간 선택', toggle: '목록 보기' };
  await p.goto(`${pw.GALLERY}/${Q ? `${Q}&` : '?'}lang=${lang}#/lab`);
  const box = p.locator('[data-lab="names"]');
  await box.waitFor(); await box.scrollIntoViewIfNeeded(); await settle(p, 300);
  const fields = box.locator('button.sg-select');
  const tree = async () => (await box.ariaSnapshot()).split('\n').filter((l) => /^- (combobox|button|group) /.test(l));
  /* the browser's own tree (Chromium): [role, name, value] of every combobox, button and group on the page */
  const native = async () => {
    if (engine !== 'chromium') return null;
    const cdp = await p.context().newCDPSession(p);
    const { nodes } = await cdp.send('Accessibility.getFullAXTree');
    await cdp.detach();
    return nodes.filter((n) => !n.ignored && ['combobox', 'button', 'group'].includes(n.role?.value)).map((n) => [n.role.value, n.name?.value ?? '', n.value?.value ?? '']);
  };
  const missing = (all, want) => want.filter(([r, n, v]) => !all.some(([r2, n2, v2]) => r2 === r && n2 === n && v2 === v));
  const range = `03-05 – 03-07 ${w.days}`;
  const want = (a, fruit) => [
    `- combobox "${w.own}": ${w.apple}`, `- combobox "A": ${a}`, `- combobox "${w.select}"`, `- combobox "${w.fruit}": ${fruit}`,
    `- button "${w.own} 2026-03-05": 2026-03-05`, `- button "${w.date} 2026-03-05": 2026-03-05`, `- button "${w.dates} ${range}": ${range}`, `- button "${w.time} 09:30": 09:30`,
    `- combobox "${w.own}"`, `- button "${w.toggle}"`, `- group "${w.own}":`,
  ];
  const nativeWant = (a, fruit) => [['combobox', w.own, w.apple], ['combobox', 'A', a], ['combobox', w.select, w.select], ['combobox', w.fruit, fruit],
    ['button', `${w.own} 2026-03-05`, ''], ['button', `${w.date} 2026-03-05`, ''], ['button', `${w.dates} ${range}`, ''], ['button', `${w.time} 09:30`, ''], ['group', w.own, '']];
  const lists = p.getByRole('listbox');
  const before = await tree();
  check(`names · ${lang}: aria-label over label, the built-in words without either; Select's option is its value`, JSON.stringify(before) === JSON.stringify(want(w.select, w.apple)), before.join(' | '));
  const n0 = await native();
  if (n0) check(`names · ${lang}: the browser's tree has the same names, and the options as the comboboxes' values`, missing(n0, nativeWant(w.select, w.apple)).length === 0, JSON.stringify(missing(n0, nativeWant(w.select, w.apple))));
  /* the list is named by the label alone; choosing by keyboard changes the value, never the name */
  await fields.nth(1).focus(); await p.keyboard.press('ArrowDown'); await settle(p, 300);
  check(`names · ${lang}: the open list takes the field's name`, (await p.getByRole('listbox', { name: 'A', exact: true }).count()) === 1);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await gone(p, lists);
  await fields.nth(3).focus(); await p.keyboard.press('ArrowDown'); await settle(p, 300);
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await gone(p, lists);
  const after = await tree();
  check(`names · ${lang}: after a keyboard choice the value changes and the name stays`, JSON.stringify(after) === JSON.stringify(want(w.banana, w.banana)), after.join(' | '));
  const n1 = await native();
  if (n1) check(`names · ${lang}: …in the browser's tree too`, missing(n1, nativeWant(w.banana, w.banana)).length === 0, JSON.stringify(missing(n1, nativeWant(w.banana, w.banana))));
  /* the Combobox's list takes its aria-label, not its visible label */
  await box.getByRole('combobox', { name: w.own }).last().focus(); await p.keyboard.press('ArrowDown'); await settle(p, 300);
  check(`names · ${lang}: the Combobox's open list takes its aria-label`, (await p.getByRole('listbox', { name: w.own, exact: true }).count()) === 1);
  await p.keyboard.press('Escape'); await gone(p, lists);
  /* the pickers' panels: the aria-label, else the built-in words; never the value */
  for (const [i, name] of [[4, w.own], [5, w.date], [6, w.dates], [7, w.time]]) {
    await fields.nth(i).click(); await settle(p, 400);
    check(`names · ${lang}: the panel of picker ${i - 3} is named "${name}"`, (await p.getByRole('dialog', { name, exact: true }).count()) === 1);
    await p.keyboard.press('Escape'); await gone(p, p.getByRole('dialog'));
  }
});

/* ---------------- a list that fits neither above nor below its field (#240): a short window, the owner field 170 px
   down, so 150 px are left above it and 66 below (less the gap and the gutter), and its five people need more than
   either. The list opens on the larger side, against the field and not over it, capped to that side's room (12 px
   from the window's edge), and scrolls: its last person can be scrolled into sight. Then the window grows back: it is
   placed again, below now (it fits there), at its full height */
test('combobox, a list that fits neither side', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  await p.setViewportSize({ width: 1280, height: 300 }); await settle(p, 300);
  const owner = hook(p, 'combobox', 'owner');
  await owner.evaluate((el) => { scrollBy(0, el.closest('.sg-field__control').getBoundingClientRect().top - 170); });
  await settle(p, 200);
  await owner.click(); await settle(p, 700);
  const read = () => owner.evaluate((el) => {
    const c = el.closest('.sg-field__control').getBoundingClientRect();
    const list = document.getElementById(el.getAttribute('aria-controls') ?? '')?.closest('.sg-listbox');
    const sc = list?.querySelector('[data-sg-content]'), l = list?.getBoundingClientRect();
    return {
      c: { t: c.top, b: c.bottom }, ih: innerHeight,
      l: l ? { t: l.top, b: l.bottom, side: list.dataset.side } : null,
      scrolls: !!sc && sc.scrollHeight > sc.clientHeight + 1, natural: sc?.scrollHeight ?? 0,
    };
  });
  const o = await read();
  const clear = (q) => !!q.l && (q.l.b <= q.c.t + 0.5 || q.l.t >= q.c.b - 0.5);
  const fixture = Math.abs(o.c.t - 170) < 2 && o.natural > o.c.t - 20 && o.natural > o.ih - o.c.b - 20;
  check('combobox, a list that fits neither side: above (more room there), against its field and not over it',
    fixture && clear(o) && o.l.side === 'top' && Math.abs(o.l.b - (o.c.t - 8)) < 1, JSON.stringify(o));
  check('combobox, …capped to the room above, 12 px from the window\'s edge, and it scrolls',
    !!o.l && Math.abs(o.l.t - 12) < 1 && o.scrolls, JSON.stringify(o));
  const last = await owner.evaluate((el) => {
    const list = document.getElementById(el.getAttribute('aria-controls') ?? '').closest('.sg-listbox');
    const sc = list.querySelector('[data-sg-content]');
    sc.scrollTop = sc.scrollHeight;
    const opts = list.querySelectorAll('[role=option]'), r = opts[opts.length - 1].getBoundingClientRect(), b = sc.getBoundingClientRect();
    return { r: r.bottom, b: b.bottom, t: r.top, top: b.top };
  });
  check('combobox, …its last option can be scrolled into sight', last.r <= last.b + 1 && last.t >= last.top - 1, JSON.stringify(last));
  /* until the list has gone to the other side (a resize goes through an observer and a frame, which quiet may start
     before), then still */
  await p.setViewportSize({ width: 1280, height: 900 });
  await pw.until(p, (id) => document.getElementById(id ?? '')?.closest('.sg-listbox')?.dataset.side === 'bottom', await owner.getAttribute('aria-controls'));
  await settle(p, 500);
  const g = await read();
  check('combobox, …the window taller: placed again below, where it fits, against its field and no longer capped',
    clear(g) && g.l.side === 'bottom' && Math.abs(g.l.t - (g.c.b + 8)) < 1 && !g.scrolls, JSON.stringify(g));
  await p.keyboard.press('Escape'); await gone(p, p.getByRole('listbox'));
});

/* ---------------- a resize that takes the anchor out of the view (a narrower window reflows the page under it): the
   open list and date panel go with their field, below it as they opened, not turned to the other side and pulled into
   the view away from it (Select-2; design-language 3.6). The reflow is made a fixed size: a block is put in above the
   field's section, with scroll anchoring off, so the field lies below the view; then the window is resized by a little.
   The page is laid out between the two: without that, WebKit scrolled by the block's height and left the field where
   it was in the view */
test('a resize that takes the anchor out of the view', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  for (const [name, open, sel] of [
    ['select', () => p.locator('.sg-select').nth(1), '.sg-portal .sg-listbox'],
    ['date picker', () => hook(p, 'button', 'visit'), '.sg-portal .sg-datepicker-panel'],
  ]) {
    await p.setViewportSize({ width: 1280, height: 900 }); await settle(p, 300);
    const field = open(); await field.scrollIntoViewIfNeeded(); await field.click(); await settle(p, 700);
    const read = () => p.evaluate((sel) => { const l = document.querySelector(sel), a = document.querySelector('[aria-expanded="true"]'); if (!l || !a) return null; const r = l.getBoundingClientRect(), c = a.getBoundingClientRect(); return { lt: Math.round(r.top), ll: Math.round(r.left), side: l.dataset.side, ct: Math.round(c.top), cb: Math.round(c.bottom), cl: Math.round(c.left), ih: innerHeight }; }, sel);
    const o = await read();
    await field.evaluate((el) => { document.documentElement.style.overflowAnchor = 'none'; void document.body.offsetHeight; const d = document.createElement('div'); d.id = 'e2e-push'; d.style.height = '1200px'; el.closest('.section').before(d); });
    const pushed = await read();
    /* what is checked is that the panel does not move: still, then a fixed 700 ms (the old suite's wait) for a wrong
       move, which a resize sets off through an observer and a frame, to show */
    await p.setViewportSize({ width: 1270, height: 900 }); await settle(p, 300); await p.waitForTimeout(700);
    const q = await read();
    check(`${name}: the window resized with its field out of the view below, the panel stays below it, against it`,
      !!o && !!pushed && !!q && o.side === 'bottom' && pushed.ct > pushed.ih && q.ct > q.ih && q.side === 'bottom' && Math.abs(q.lt - (q.cb + 8)) <= 1 && q.ll === q.cl, JSON.stringify({ o, pushed, q }));
    await p.evaluate(() => { document.getElementById('e2e-push')?.remove(); document.documentElement.style.overflowAnchor = ''; });
    await p.keyboard.press('Escape'); await gone(p, p.locator(sel));
  }
  await p.setViewportSize({ width: 1280, height: 900 });
});
