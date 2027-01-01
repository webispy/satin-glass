// A calendar's month turned by a sideways swipe (#930): the months follow the finger and settle without passing their
// place, the page and the sheet stay where they are, and what is drawn while they move is what the calendar draws.
// The finger is a real one through the DevTools protocol in Chromium; elsewhere, pointer events sent to the days.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/calendar-swipe.spec.mjs
// components: Calendar, DatePicker, RangeCalendar   (for `pnpm e2e:affected`)
// covers: selection   (categories, for `pnpm e2e:changed`)
import { test, check, engine, Q, pw, hook } from '../fixtures.mjs';

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, ...(engine === 'firefox' ? {} : { isMobile: true }) };
const go = async (newPage) => {
  const p = await newPage(PHONE);
  await p.goto(`${pw.GALLERY}/${Q()}#/selection`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo="calendar"] .sg-calendar'), null, { max: 10000 });
  await pw.quiet(p, { max: 3000 });
  const cdp = engine === 'chromium' ? await p.context().newCDPSession(p) : null;
  const send = cdp
    ? (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] })
    : (type, x, y) => p.evaluate(([type, x, y]) => {
      const on = (window.__on = type === 'touchStart' ? document.elementFromPoint(x, y) : window.__on);
      on.dispatchEvent(new PointerEvent({ touchStart: 'pointerdown', touchMove: 'pointermove', touchEnd: 'pointerup' }[type], { pointerId: 9, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
    }, [type, x, y]);
  return { p, send };
};
const calendar = (p, scope) => {
  const c = scope.locator('.sg-calendar');
  return {
    c, title: () => c.locator('h2').textContent(), box: () => c.locator('.sg-calendar__view').boundingBox(),
    still: () => c.locator('.sg-calendar__view:not([data-swiping])').waitFor({ timeout: 3000 }),
  };
};
/* across the days by dx, in steps a frame apart; the finger stays down when `hold` is set */
const drag = async (p, send, b, dx, { dy = 0, steps = 10, hold = false } = {}) => {
  const x = b.x + b.width / 2 - Math.sign(dx) * 40, y = b.y + b.height / 2;
  await send('touchStart', x, y);
  for (let i = 1; i <= steps; i++) { await send('touchMove', x + (dx * i) / steps, y + (dy * i) / steps); await p.waitForTimeout(16); }   // fixed: the gesture's own pace
  if (!hold) await send('touchEnd', x + dx, y + dy);
};
/* a month as read from the days drawn in it */
const month = (c) => c.locator('.sg-calendar__body .sg-day:not([data-outside])').first().getAttribute('data-date').then((d) => d.slice(0, 7));
const next = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };

test('the months follow the finger, settle without passing their place, and the page does not move', async ({ newPage }) => {
  const { p, send } = await go(newPage), k = calendar(p, p.locator('[data-demo="calendar"]'));
  await k.c.scrollIntoViewIfNeeded(); await pw.quiet(p, { max: 3000 });
  const m0 = await month(k.c), t0 = await k.title(), b = await k.box();
  const chosen = () => k.c.locator('.sg-day[data-date][aria-pressed="true"]').evaluateAll((e) => e.map((d) => d.dataset.date).join());
  const c0 = await chosen();
  const wide = () => p.evaluate(() => [document.documentElement.scrollWidth, scrollX, scrollY]);
  const page0 = await wide();
  await p.evaluate(() => {
    const v = document.querySelector('[data-demo="calendar"] .sg-calendar__view'); window.__x = [];
    (function f() { const t = v.querySelector('.sg-calendar__track'); if (t && v.hasAttribute('data-swiping')) window.__x.push(new DOMMatrixReadOnly(getComputedStyle(t).transform).m41); window.__raf = requestAnimationFrame(f); })();
  });
  await drag(p, send, b, -100, { hold: true });
  const held = await p.evaluate(() => { const v = document.querySelector('[data-demo="calendar"] .sg-calendar__view'); return { x: new DOMMatrixReadOnly(getComputedStyle(v.querySelector('.sg-calendar__track')).transform).m41, own: getComputedStyle(v.querySelector('.sg-calendar__body')).opacity }; });
  check('the months are under the finger, and drawn once', held.x < -75 && held.x >= -100 && held.own === '0', JSON.stringify(held));
  check('the page is no wider for the months beside', JSON.stringify(await wide()) === JSON.stringify(page0), `${page0} → ${await wide()}`);
  await send('touchEnd', b.x + b.width / 2 - 60, b.y + b.height / 2);
  await k.still();
  const xs = await p.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__x; });
  const back = xs.slice(1).filter((x, i) => x > xs[i] + 0.5).length, far = Math.min(...xs);
  check('one way all along, and not past the next month', back === 0 && far >= -(b.width + 24) - 0.5 && far < -b.width, JSON.stringify({ back, far, step: b.width + 24 }));
  check('the next month is there, and named', (await month(k.c)) === next(m0, 1) && (await k.title()) !== t0, `${m0} → ${await month(k.c)}, ${await k.title()}`);
  await drag(p, send, b, 100); await k.still();
  check('and back, with the same day chosen', (await month(k.c)) === m0 && (await k.title()) === t0 && (await chosen()) === c0, `${await month(k.c)}: ${await chosen()}, was ${c0}`);
  await drag(p, send, b, -24, { steps: 20 }); await p.waitForTimeout(50); await k.still();
  check('a little way and slowly: it stays', (await month(k.c)) === m0, await month(k.c));
});

test('swipes on end each turn a month, and a tap right after chooses the day under it', async ({ newPage }) => {
  const { p, send } = await go(newPage), k = calendar(p, p.locator('[data-demo="calendar"]'));
  await k.c.scrollIntoViewIfNeeded(); await pw.quiet(p, { max: 3000 });
  const m0 = await month(k.c), b = await k.box();
  for (let i = 0; i < 3; i++) { await drag(p, send, b, -90, { steps: 6 }); await p.waitForTimeout(120); }   // fixed: the next swipe comes while the last one settles
  await k.still();
  check('three swipes, three months', (await month(k.c)) === next(m0, 3), `${m0} → ${await month(k.c)}`);
  /* the strip at the next month, the days not turned yet: a tap there is that month's day */
  const d = k.c.locator('.sg-calendar__body .sg-day:not([data-outside])').nth(9), q = await d.boundingBox(), x = q.x + q.width / 2, y = q.y + q.height / 2;
  await drag(p, send, b, -90, { steps: 6 });
  await pw.until(p, () => { const v = document.querySelector('[data-demo="calendar"] .sg-calendar__view'), t = v.querySelector('.sg-calendar__track'); return v.hasAttribute('data-swiping') && t.getAnimations().length === 0; }, null, { max: 3000 });
  await send('touchStart', x, y); await send('touchEnd', x, y); await k.still();
  const got = await k.c.locator('.sg-day[data-date][aria-pressed="true"]').evaluateAll((e) => e.map((d) => d.dataset.date));
  const under = await p.evaluate(([x, y]) => document.elementFromPoint(x, y).closest('.sg-day')?.dataset.date, [x, y]);
  check('a tap before the days have turned chooses the one under it, once', got.length === 1 && got[0] === under && got[0].slice(0, 7) === next(m0, 4), JSON.stringify({ got, under }));
});

test('over an arrow\'s slide, and resized before the days have turned', async ({ newPage }) => {
  const { p, send } = await go(newPage), k = calendar(p, p.locator('[data-demo="calendar"]'));
  await k.c.scrollIntoViewIfNeeded(); await pw.quiet(p, { max: 3000 });
  const m0 = await month(k.c), b = await k.box(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  /* the arrow and the swipe in one task, so that the slide is surely on */
  const both = await k.c.evaluate((c, [x, y]) => new Promise((done) => {
    const v = c.querySelector('.sg-calendar__view'), fire = (t, x) => v.dispatchEvent(new PointerEvent(t, { pointerId: 9, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
    c.querySelectorAll('.sg-calendar__nav button')[1].click();
    requestAnimationFrame(() => { const e = c.querySelector('.sg-calendar__body'), on = e.getAnimations().length; fire('pointerdown', x + 40); fire('pointermove', x); fire('pointermove', x - 40);
      const r = { on, left: e.getAnimations().length, own: getComputedStyle(e).opacity }; fire('pointercancel', x - 40); done(r); });
  }), [x, y]);
  check('the days sliding in by an arrow are not seen beside the strip', both.on > 0 && both.left === 0 && both.own === '0', JSON.stringify(both));
  await k.still();
  const m1 = await month(k.c);
  await drag(p, send, b, -90, { steps: 6 });
  await k.c.evaluate((c) => { c.style.width = `${c.offsetWidth - 28}px`; });
  await k.c.locator('.sg-calendar__view:not([data-swiping])').waitFor({ timeout: 3000 });
  check('resized, the calendar is at the month at once', m1 === next(m0, 1) && (await month(k.c)) === next(m1, 1), `${m0}, ${m1} → ${await month(k.c)}`);
});

test('in the sheet: December and January and back, in their place; up and down is not a swipe', async ({ newPage }) => {
  const { p, send } = await go(newPage);
  const f = hook(p.locator('[data-demo="date"]'), 'button', 'date-other-locale');
  await f.scrollIntoViewIfNeeded(); await pw.quiet(p, { max: 3000 }); await f.tap();
  const s = p.locator('.sg-picker-sheet'); await s.waitFor({ timeout: 3000 }); await pw.quiet(p, { max: 3000 });
  const k = calendar(p, s), b = await k.box(), m0 = await month(k.c);
  const at = () => s.evaluate((e) => [e.getBoundingClientRect().x, e.querySelector('.sg-calendar__body').getBoundingClientRect().x, e.querySelector('.sg-sheet__body').scrollLeft]);
  const a0 = await at();
  /* back past a January, and on again: the focus is on a day all along */
  const n = Number(m0.slice(5)), moved = [];
  for (const dx of [...Array(n).fill(110), ...Array(n).fill(-110)]) { await drag(p, send, b, dx, { steps: 6 }); await k.still(); moved.push([await month(k.c), ...(await at())]); }
  check('across the year and back, nothing out of its place', moved.every((m) => m.slice(1).every((v, i) => Math.abs(v - a0[i]) < 0.6)) && moved[n - 1][0] === next(m0, -n) && moved.at(-1)[0] === m0, JSON.stringify({ a0, moved }));
  await drag(p, send, b, -6, { dy: -60 }); await k.still();
  check('up: the month stays', (await month(k.c)) === m0, await month(k.c));
});

test('what moves is drawn as the calendar is', async ({ newPage }) => {
  const { p } = await go(newPage);
  /* the strip over the calendar at rest: the same pixels, with and without it */
  for (const demo of ['calendar', 'range-calendar']) {
    const scope = p.locator(`[data-demo="${demo}"]`), v = scope.locator('.sg-calendar__view'); await v.scrollIntoViewIfNeeded();
    const has = await v.locator('.sg-calendar__strip').waitFor({ state: 'attached', timeout: 3000 }).then(() => true, () => false);
    if (!has && engine === 'firefox') continue;   // no coarse pointer in this build: the strip is drawn at the touch
    /* with a day, or a range, chosen: its marks are the strip's too */
    const days = scope.locator('.sg-calendar__body .sg-day:not([data-outside]):not([aria-disabled="true"])'); await days.nth(-3).tap(); if (demo === 'range-calendar') await days.nth(-1).tap();
    await pw.quiet(p, { max: 3000 });
    const geo = await v.evaluate((e) => {
      const R = (d) => { const r = d.getBoundingClientRect(), c = getComputedStyle(d); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join() + c.color + c.backgroundColor + c.fontWeight + ' ' + d.querySelector('span:not([class])').textContent; };
      const own = [...e.querySelectorAll('.sg-calendar__body .sg-day')].map(R), strip = [...e.querySelectorAll('.sg-calendar__strip [data-at="0"] .sg-day')].map(R);
      /* the band's pieces and the two ends' faces, to the pixel */
      const o = e.getBoundingClientRect(), box = (d) => { const r = d.getBoundingClientRect(); return [r.x - o.x, r.y - o.y, r.width, r.height].map(Math.round).join(); };
      const seg = [...e.querySelectorAll('.sg-calendar__seg')].filter((d) => d.style.display === 'block').map(box).sort(), run = [...e.querySelectorAll('.sg-calendar__strip [data-at="0"] .sg-calendar__run')].map(box).sort();
      const face = (q) => [...e.querySelectorAll(`${q} .sg-day__face`)].map((d) => box(d) + getComputedStyle(d).backgroundColor).join(' ');
      return { seg, run, faces: [face('.sg-calendar__body'), face('.sg-calendar__strip [data-at="0"]')], n: own.length, off: own.filter((d, i) => d !== strip[i]).map((d, i) => `${d} | ${strip[i]}`).slice(0, 2) };
    });
    check(`${demo}: each day in its place, its colours and its weight`, geo.n === 42 && geo.off.length === 0, JSON.stringify(geo));
    check(`${demo}: the band and its ends`, JSON.stringify(geo.seg) === JSON.stringify(geo.run) && geo.faces[0] === geo.faces[1] && (demo === 'calendar' || (geo.run.length > 0 && geo.faces[0] !== '')), JSON.stringify(geo));
  }
});
