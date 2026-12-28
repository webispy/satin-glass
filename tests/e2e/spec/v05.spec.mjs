// The 0.5 components on their docs pages: Meter, AvatarGroup, Timeline (steps and a growing log), Drawer, Combobox and
// the Accordion's bloom.
// Meter: role, name, value text, fill, and a tone that follows the value's band. AvatarGroup: named by its head count,
// +N as a button that opens the rest and gets focus back. Timeline: one current step that follows prev/next however
// fast they are pressed (every mark ends where its status says, nothing left mid-move); a log that grows and shrinks
// leaves only its rows, at rest. Drawer: modal, named, focus in and back, a Switch's thumb dragged inside it leaves it
// where it is, Escape and the scrim close it, the start drawer comes from the start edge, a bottom drawer's grip sets
// its height by keys and steps it by a press. Combobox: narrows as you
// type, ↓ and Enter choose, Escape goes back to the chosen name, nothing found says so. Accordion: opens and closes to
// rest with no inline styles left; a closed region is inert; a single accordion keeps one open. Panel scroll areas
// (#242), with classic scrollbars: a drawer's text keeps its width as its body starts to overflow; the scrollers in
// the drawer, sheet, dialog, menu and combobox list stay inside their panels' rounded corners.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/v05.spec.mjs (Q for settings); or by hand against a served docs
//   build, one case:   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs -g 'drawer' --trace on
// covers: data, controls, layout, overlays, selection
// components: AvatarGroup, Button, Combobox, Dialog, Drawer, Meter, Select, Slider, Timeline   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), as edge.spec.mjs: each test is one scenario on a page of its own; steps that start from what
// the one before left are one test, in the suite's order. The checks are the suite's own lines (fixtures.mjs's
// `check`); the page errors of every test are checked together at the end of the run (line-reporter.mjs).
import { test, expect, check, engine, launch, watch, pw, hook, L } from '../fixtures.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

const Q = process.env.Q || '';
const reducedMotion = /rm=1/.test(Q);
const U = (route) => `${pw.GALLERY}/${Q}#/${route}`;
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 900) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
const go = async (p, route) => { await p.goto(U(route)); await settle(p, 900); };
const focused = (p) => p.evaluate(() => { const a = document.activeElement; return a ? (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40) : ''; });
/* whether the element has the focus */
const has = (loc) => loc.evaluate((e) => e === document.activeElement);

/* ================================================================ Meter */
test.describe('meter', () => {
  /* reads of the page as it loaded */
  test('as it loads', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const demo = p.locator('[data-demo="meter"]');
    const m = demo.getByRole('meter', { name: L('Storage', '저장 공간'), exact: true });
    check('meter: role, name and value', await m.count() === 1 && await m.getAttribute('aria-valuenow') === '37.4' && await m.getAttribute('aria-valuemax') === '50', `now ${await m.getAttribute('aria-valuenow')}`);
    check('meter: value text from format', await m.getAttribute('aria-valuetext') === '37.4 GB / 50 GB', await m.getAttribute('aria-valuetext'));
    const fill = await m.evaluate((t) => t.querySelector('.sg-meter__fill').getBoundingClientRect().width / t.getBoundingClientRect().width);
    check('meter: the fill is the value\'s share of the range', Math.abs(fill - 37.4 / 50) < 0.01, fill.toFixed(3));
    /* a short fill keeps its round end: it is as wide as its share, not scaled down (a scale squashed the curve to a
       third of a pixel at 18 %) */
    const ends = await p.locator('.sg-meter__fill, .sg-barmeter__fill').evaluateAll((fs) => fs.filter((f) => f.offsetWidth > 0).map((f) => { const cs = getComputedStyle(f); return { scaled: cs.transform !== 'none', rx: Math.min(parseFloat(cs.borderTopRightRadius), f.offsetHeight / 2, f.offsetWidth / 2), h: f.offsetHeight, w: f.offsetWidth }; }));
    check('meter and bar meter: every fill ends in a half circle', ends.length >= 4 && ends.every((e) => !e.scaled && (e.w < e.h || Math.abs(e.rx - e.h / 2) < 0.01)), JSON.stringify(ends.slice(0, 6)));
    /* an unknown value is not a meter (no value to report): its name and "unavailable" (the demo's labels) are plain
       text. Found by its class and the demo's hook: it has no role to find it by */
    const na = demo.locator('.sg-meter[data-case="unknown"]');
    check('meter: an unknown value shows as unavailable, with no meter role', await na.getByRole('meter').count() === 0 && (await na.innerText()).includes(L('Unknown', '알 수 없음')), (await na.innerText()).replace(/\s+/g, ' '));
  });

  /* the band follows the value: drive the slider beside the second storage meter to each end */
  test('bands', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'charts');
    const bands = p.locator('[data-demo="meter-bands"]'), slider = bands.getByRole('slider');
    const tone = () => bands.locator('.sg-meter').getAttribute('data-tone');
    await slider.focus(); await p.keyboard.press('Home'); await settle(p, 150);
    const low = await tone(), lowText = await bands.locator('.sg-meter').innerText();
    await p.keyboard.press('End'); await settle(p, 150);
    const high = await tone(), highText = await bands.locator('.sg-meter').innerText();
    check('meter: the tone follows the value\'s band (low ≠ high)', low && high && low !== high, `${low} → ${high}`);
    check('meter: the status follows too', lowText !== highText && highText.includes(L('Almost full', '거의 다 찼어요')), highText.replace(/\s+/g, ' ').slice(0, 60));
  });
});

/* ================================================================ AvatarGroup */
/* one test: +N is read as the page loaded, then opened and closed */
test('avatar group', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'lists');
  const demo = p.locator('[data-demo="avatar-group"]');
  const g8 = demo.getByRole('group', { name: L('8 people', '참여자 8명'), exact: true }).first();
  check('avatar group: named by its head count', await g8.count() === 1);
  check('avatar group: four faces and +4', await g8.locator('.sg-avatar:not(.sg-avatar-group__more)').count() === 4 && /\+4/.test(await g8.innerText()), (await g8.innerText()).replace(/\s+/g, ' '));
  /* 32 px and up overlap by a fifth; a 24 px group by 2 px, which its two initials stay clear of (#609 R-236) */
  const laps = await demo.locator('.sg-avatar-group').evaluateAll((gs) => gs.map((g) => { const [a, b] = [...g.children].map((c) => c.getBoundingClientRect()); return [Math.round(a.width), Math.round((a.right - b.left) * 10) / 10]; }));
  check('avatar group: a small group overlaps less', [[24, 2], [32, 6.4], [40, 8]].every(([size, lap]) => laps.some(([s, l]) => s === size && Math.abs(l - lap) <= 0.1)), JSON.stringify(laps));
  /* a large rest shows capped (99+) and is named by what it shows, then the real count */
  const more = demo.getByRole('button', { name: new RegExp(L('125 more', '나머지 125명')) });
  const moreName = (await more.innerText()).replace(/\s+/g, ' ').trim();
  check('avatar group: +N is a button named by what it shows, then the rest', await more.count() === 1 && /^99\+/.test(moreName), moreName);
  await test.step('+N opened and closed', async () => {
    await more.click(); await settle(p, 500);
    const panel = p.locator('.sg-portal [role="dialog"], .sg-portal .sg-popover').first();
    check('avatar group: +N opens the rest', await panel.isVisible().catch(() => false));
    await p.keyboard.press('Escape'); await settle(p, 500);
    check('avatar group: Escape closes it and focus is back on +N', await has(more), await focused(p));
  });
});

/* ================================================================ Timeline */
test.describe('timeline', () => {
  test('steps', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'display');
    const demo = p.locator('[data-demo="timeline-steps"]');
    const list = demo.getByRole('list', { name: L('Order progress', '주문 진행'), exact: true });
    const next = hook(demo, 'button', 'next-step'), prev = hook(demo, 'button', 'previous-step');
    const state = () => list.evaluate((ol) => [...ol.querySelectorAll(':scope > li.sg-timeline__item')].map((li) => ({ s: li.dataset.status, look: li.dataset.look, cur: li.getAttribute('aria-current'), pass: li.hasAttribute('data-pass'), fill: li.style.getPropertyValue('--_fill') })));
    const at = async () => (await state()).findIndex((x) => x.cur === 'step');
    await list.scrollIntoViewIfNeeded();
    const i0 = await at();
    await test.step('next and prev', async () => {
      await next.click(); await settle(p, 900);
      check('timeline: next moves the current step on', await at() === i0 + 1, `${i0} → ${await at()}`);
      await prev.click(); await settle(p, 900);
      check('timeline: prev moves it back', await at() === i0);
    });
    await test.step('pressed fast', async () => {
      /* pressed fast, in any order: every mark ends where its status says, and nothing is left mid-move */
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let k = 0; k < 20; k++) {
        const btn = rnd() < 0.5 ? prev : next;
        if (await btn.isEnabled()) await btn.click({ delay: 0 });
        await p.waitForTimeout(40 + Math.round(rnd() * 80));   // fixed: the presses' rhythm, each one landing mid-move, is what is checked
      }
      await settle(p, 1500);
      const s = await state();
      const bad = s.filter((x) => x.look !== x.s || x.pass || x.fill);
      check('timeline: after fast presses every mark matches its status, nothing mid-move', bad.length === 0 && s.filter((x) => x.cur === 'step').length === 1, JSON.stringify(bad).slice(0, 160));
      check('timeline: the last item has no line after it, and the list holds only items', await list.evaluate((ol) => { const it = [...ol.children].filter((c) => c.classList.contains('sg-timeline__item')); const last = it.at(-1); return [...ol.children].every((c) => c.tagName === 'LI') && last === ol.lastElementChild && getComputedStyle(last, '::before').content === 'none'; }));
      check('timeline: the current step is the one between done and upcoming', s.every((x, i) => x.s === (i < (s.findIndex((y) => y.cur === 'step')) ? 'done' : i === s.findIndex((y) => y.cur === 'step') ? 'current' : 'upcoming')));
    });
  });

  /* a log that grows and shrinks */
  test('log', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'display');
    /* the demo's first log, by its own name (the deploy log under it is built the same way); its buttons are in the
       row after it */
    const demo = p.locator('[data-demo="timeline-events"]');
    const list = demo.getByRole('list', { name: L('Document activity', '문서 활동'), exact: true });
    const bar = list.locator('xpath=following-sibling::*[1]'), nextRow = hook(bar, 'button', 'next'), prevRow = hook(bar, 'button', 'previous');
    const approved = L('Review approved', '검토 승인');   /* the entry Next adds first */
    const rows = () => list.evaluate((ol) => [...ol.querySelectorAll(':scope > li.sg-timeline__item')].map((li) => ({ t: li.querySelector('.sg-timeline__title')?.textContent, phase: li.dataset.phase, h: li.hasAttribute('data-sg-moving') ? 'moving' : '', pb: li.style.paddingBottom })));
    await list.scrollIntoViewIfNeeded();
    const n0 = (await rows()).length;
    /* at rest: the entering or leaving rows' inline height and padding are cleared when their motion ends; on a slow
       runner that is later than a fixed wait, so wait for it (up to 5 s) */
    const atRest = async (n, first) => p.waitForFunction(([ol, n, first]) => {
      const it = [...ol.querySelectorAll(':scope > li.sg-timeline__item')];
      return it.length === n && (first == null || it[0]?.querySelector('.sg-timeline__title')?.textContent === first)
        && it.every((li) => !li.hasAttribute('data-sg-moving') && !li.style.paddingBottom && li.dataset.phase !== 'leave');
    }, [await list.elementHandle(), n, first], { timeout: 5000 }).catch(() => {});
    await test.step('next', async () => {
      await nextRow.click(); await atRest(n0 + 1, approved);
      const r = await rows();
      check('timeline log: next adds the newest row at the top, at rest', r.length === n0 + 1 && r[0].t === approved && r.every((x) => !x.h && !x.pb && x.phase !== 'leave'), JSON.stringify(r[0]));
    });
    /* a row added before another, motion on (#387): it opens to its own height, past it only by the spring's overshoot
       (up to about 5 % with the playful personality; a line drawn past its end, read as its height, once made the
       target run away), and comes to rest where its last frame was. Read as laid out */
    if (!reducedMotion) await test.step('a row added before another', async () => {
      await prevRow.click(); await atRest(n0, null);
      const opened = await list.evaluate((ol) => new Promise((res) => {
        const laid = (li) => Math.round(parseFloat(getComputedStyle(li).height) * 10) / 10, out = [], t0 = performance.now();
        ol.nextElementSibling.querySelector('button[data-case="next"]').click();
        const f = () => {
          const li = ol.querySelector(':scope > li.sg-timeline__item');
          if (li && li.hasAttribute('data-sg-moving')) out.push(laid(li));
          if (li && !li.hasAttribute('data-sg-moving') && out.length) { res({ out, rest: laid(li) }); return; }
          if (performance.now() - t0 > 5000) { res({ out, rest: null }); return; }
          requestAnimationFrame(f);
        };
        requestAnimationFrame(f);
      }));
      check('timeline log: a row added before another opens to its own height and rests where its last frame was',
        opened.rest !== null && opened.out.length >= 3 && Math.max(...opened.out) <= opened.rest * 1.08 && Math.abs(opened.out.at(-1) - opened.rest) <= 1.5,
        JSON.stringify({ rest: opened.rest, max: Math.max(...opened.out), last: opened.out.at(-1), n: opened.out.length }));
      await atRest(n0 + 1, approved);
    });
    await test.step('prev', async () => {
      await prevRow.click(); await prevRow.click(); await atRest(n0 - 1, null);
      const r = await rows();
      check('timeline log: prev removes rows completely (no leaving rows left behind)', r.length === n0 - 1 && r.every((x) => !x.h && !x.pb && x.phase !== 'leave'), `${r.length} rows`);
    });
  });
});

/* ================================================================ Accordion */
test.describe('accordion', () => {
  test('opens and closes', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'display');
    const acc = p.locator('[data-demo="accordion"] .sg-accordion');
    await acc.scrollIntoViewIfNeeded();
    const trig = acc.locator('.sg-accordion__trigger');
    const closedIdx = await trig.evaluateAll((ts) => ts.findIndex((t) => t.getAttribute('aria-expanded') === 'false'));
    const t = trig.nth(closedIdx), region = acc.locator('.sg-accordion__region').nth(closedIdx);
    /* at rest once its spring has run (it set an inline height) and handed the height back to the stylesheet (none left):
       waited for, up to 6 s, rather than a fixed 1.5 s, as core's loop() advances a spring at most 50 ms a frame, so on a
       runner drawing a frame every few hundred ms (WebKit on one CPU, #299) the move takes several times its duration.
       With reduced motion it sets none: it opens and closes at once */
    const arm = () => region.evaluate((r) => { window.__acc = { ran: false }; window.__acc.mo = new MutationObserver(() => { if (r.style.height) window.__acc.ran = true; }); window.__acc.mo.observe(r, { attributes: true, attributeFilter: ['style'] }); });
    const rest = () => region.evaluate((r) => new Promise((res) => { const t0 = performance.now(); const f = () => { if (!r.style.height || performance.now() - t0 > 6000) { window.__acc.mo.disconnect(); res(window.__acc.ran); } else requestAnimationFrame(f); }; f(); }));
    await test.step('opens', async () => {
      await arm(); await t.click(); await settle(p, 200); const ranOpen = await rest();
      const open = await region.evaluate((r) => ({ h: r.getBoundingClientRect().height, inl: r.style.height, con: r.querySelector('.sg-accordion__content')?.style.transform ?? '', inert: r.inert }));
      check('accordion: opens to rest — full height, no inline styles, reachable (on its spring; at once with reduced motion)', await t.getAttribute('aria-expanded') === 'true' && open.h > 20 && !open.inl && !open.con && !open.inert && ranOpen !== reducedMotion, JSON.stringify({ ...open, ran: ranOpen }));
    });
    await test.step('closes', async () => {
      await arm(); await t.click(); await settle(p, 200); const ranShut = await rest();
      const shut = await region.evaluate((r) => ({ h: r.getBoundingClientRect().height, inl: r.style.height, inert: r.inert }));
      check('accordion: closes to rest — no height, no inline styles, inert (on its spring; at once with reduced motion)', await t.getAttribute('aria-expanded') === 'false' && shut.h < 1 && !shut.inl && shut.inert && ranShut !== reducedMotion, JSON.stringify({ ...shut, ran: ranShut }));
    });
  });

  test('single, its focus ring, inset', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'display');
    const single = p.locator('[data-demo="accordion-single"] .sg-accordion'), st = single.locator('.sg-accordion__trigger');
    await single.scrollIntoViewIfNeeded();
    await test.step('keeps one open', async () => {
      await st.nth(0).click(); await settle(p, 400); await st.nth(1).click(); await settle(p, 1200);
      const ex = await st.evaluateAll((ts) => ts.map((x) => x.getAttribute('aria-expanded')));
      check('accordion (single): opening one closes the other', ex.filter((x) => x === 'true').length === 1 && ex[1] === 'true', ex.join(','));
    });
    /* the keyboard's ring is drawn inside the row, as on list and sidebar rows: outside, it went past the accordion's
       sides (and a card's clipping would cut it) */
    await test.step('focus ring', async () => {
      /* WebKit's Tab skips buttons unless Alt is held (its default setting) */
      const tab = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
      await st.nth(0).focus(); await p.keyboard.press(`Shift+${tab}`); await p.keyboard.press(tab);
      const ring = await p.evaluate(() => { const t = document.activeElement, cs = getComputedStyle(t), r = t.getBoundingClientRect(), a = t.closest('.sg-accordion').getBoundingClientRect(), o = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
        return { focused: t.matches('.sg-accordion__trigger:focus-visible'), style: cs.outlineStyle, w: parseFloat(cs.outlineWidth), out: [+(a.left - (r.left - o)).toFixed(1), +((r.right + o) - a.right).toFixed(1)] }; });
      check('accordion: the focus ring stays inside the accordion', ring.focused && ring.style !== 'none' && ring.w >= 1 && ring.out.every((x) => x <= 0), JSON.stringify(ring));
    });
    /* inset (#221, the second demo): the tint stands 4 px off each separator with the control radius, and the heading is
       as tall as a flush one with its title in place, on one line and on two. Measured on the same heading with the
       look switched (the class only), so the content is the same; a flush accordion nested inside keeps its own look */
    await test.step('inset', async () => {
      const geo = await p.evaluate(() => {
        const acc = document.querySelector('[data-demo="accordion-single"] .sg-accordion');
        const h = acc.querySelector('.sg-accordion__heading'), b = h.querySelector('.sg-accordion__trigger'), t = b.querySelector('.sg-accordion__title');
        const probe = document.createElement('div'); probe.style.borderRadius = 'var(--sg-radius-md)'; acc.append(probe);
        const radiusMd = getComputedStyle(probe).borderTopLeftRadius; probe.remove();
        const read = () => { const hr = h.getBoundingClientRect(), br = b.getBoundingClientRect(), tr = t.getBoundingClientRect();
          return { h: +hr.height.toFixed(1), gap: [+(br.top - hr.top).toFixed(1), +(hr.bottom - br.bottom).toFixed(1)], text: +(tr.top - hr.top).toFixed(1), radius: getComputedStyle(b).borderTopLeftRadius }; };
        const both = () => { const inset = read(); acc.classList.remove('sg-accordion--inset'); const flush = read(); acc.classList.add('sg-accordion--inset'); return { inset, flush }; };
        const was = acc.classList.contains('sg-accordion--inset'), one = both();
        const text = t.textContent; t.textContent = `${text} ${text} ${text}`; const two = both(); t.textContent = text;
        /* a flush accordion inside (its root class only: it is not one of the outer's own items) */
        const inner = document.createElement('div'); inner.className = 'sg-accordion';
        inner.innerHTML = '<div class="sg-accordion__item"><h4 class="sg-accordion__heading"><button type="button" class="sg-accordion__trigger">x</button></h4></div>';
        acc.querySelector('.sg-accordion__content').append(inner);
        const ih = inner.querySelector('.sg-accordion__heading'), ib = inner.querySelector('.sg-accordion__trigger');
        const nested = { pad: getComputedStyle(ih).paddingTop, radius: getComputedStyle(ib).borderTopLeftRadius }; inner.remove();
        return { was, radiusMd, one, two, lines: [Math.round(t.getBoundingClientRect().height)], nested };
      });
      const same = (g) => Math.abs(g.inset.h - g.flush.h) < 0.6 && Math.abs(g.inset.text - g.flush.text) < 0.6 && g.flush.h >= 47.5
        && g.inset.gap.every((x) => Math.abs(x - 4) < 0.6) && g.flush.gap.every((x) => Math.abs(x) < 0.6) && g.inset.radius === geo.radiusMd && g.flush.radius === '0px';
      check('accordion: inset rows stand 4 px off the separators with the control radius, as tall as flush ones with the title in place (one line and two); a nested flush accordion keeps its look',
        geo.was && same(geo.one) && same(geo.two) && geo.two.flush.h > geo.one.flush.h + 10 && geo.nested.pad === '0px' && geo.nested.radius === '0px', JSON.stringify(geo));
    });
  });
});

/* ================================================================ Drawer */
test.describe('drawer', () => {
  /* hidden elements included: while a drawer is open the page (and its buttons) is hidden from the role tree */
  const buttons = (p) => {
    const drawers = p.locator('[data-demo="drawer"]');
    return { opener: hook(drawers, 'button', 'open-filters', { includeHidden: true }), openLogs: hook(drawers, 'button', 'open-logs', { includeHidden: true }), start: hook(drawers, 'button', 'open-menu', { includeHidden: true }) };
  };
  /* by its exact accessible name too: a drawer that loses its name is not found */
  const filters = (p) => hook(p, 'dialog', 'filters', { name: L('Filters', '필터'), exact: true });

  test('another library\'s panel over it keeps the focus and is not hidden while a list in it opens and closes (#768)', async ({ newPage }) => {
    const p = await newPage(); await open(p, 'overlays'); await buttons(p).opener.click(); await settle(p, 900);
    await p.evaluate(() => { const d = document.createElement('div'); d.id = 'foreign'; d.style.cssText = 'position:fixed;left:8px;top:8px;z-index:2147483647'; d.innerHTML = '<input aria-label="Day">'; document.body.append(d); });
    const at = () => p.evaluate(() => [document.getElementById('foreign').getAttribute('aria-hidden'), document.activeElement.getAttribute('aria-label')]);
    await filters(p).getByRole('combobox').first().click(); await p.getByRole('listbox').waitFor(); await settle(p, 500); const open1 = await at();
    await p.locator('#foreign input').click(); await settle(p, 700); const pressed = await at();
    check('exposed with the list open, and has the focus once pressed', open1[0] === null && pressed[0] === null && pressed[1] === 'Day' && await p.getByRole('listbox').count() === 0, JSON.stringify([open1, pressed]));
    check('the drawer stays open', await filters(p).count() === 1);
  });
  test('end', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'overlays');
    const { opener } = buttons(p), dlg = filters(p);
    let box;
    await test.step('opens', async () => {
      await opener.scrollIntoViewIfNeeded(); await opener.click(); await settle(p, 900);
      check('drawer: opens as a named modal dialog', await dlg.isVisible() && await dlg.getAttribute('aria-modal') === 'true');
      check('drawer: focus goes into it', await dlg.evaluate((d) => d.contains(document.activeElement)));
      /* to the body's first control, not the header's Reset (it clears the filters on Enter) */
      check('drawer: first focus is the body\'s first control, not a header action', await dlg.evaluate((d) => !!document.activeElement?.closest('.sg-drawer__body')) && !(await has(hook(dlg, 'button', 'reset-filters'))), await focused(p));
      /* a click on the header's blank space keeps the focus in the panel */
      const t = await dlg.locator('.sg-drawer__title').boundingBox();
      await p.mouse.click(t.x + 4, t.y + t.height + 3); await settle(p, 50);
      check('drawer: a click on its blank space keeps the focus in it', await dlg.evaluate((d) => d.contains(document.activeElement)), await focused(p));
      check('drawer: the page behind is hidden from assistive technology', await opener.evaluate((o) => !!o.closest('[aria-hidden="true"]')));
      box = await dlg.boundingBox();
      check('drawer: comes in from the end edge', Math.abs(box.x + box.width - 1280) < 24, `x ${Math.round(box.x)} w ${Math.round(box.width)}`);
    });
    /* #211: the Switch's thumb (on) dragged towards the drawer's own edge, then across to off and let go there: the
       drag is the switch's (the thumb follows the pointer and the release turns it off) and the panel stays where it is
       (its swipe would follow the pointer 1:1 towards the edge), and stays open. Reduced motion: no swipe to start */
    await test.step('a Switch dragged inside it', async () => {
      const sw = dlg.getByRole('switch'), knob = sw.locator('.sg-switch__knob');
      const before = await sw.getAttribute('aria-checked'), kb = await knob.boundingBox();
      const cx = kb.x + kb.width / 2, cy = kb.y + kb.height / 2, xs = [], ks = [];
      await p.mouse.move(cx, cy); await p.mouse.down();
      for (const d of [8, 20, 40, 20, 0, -10, -20, -30, -40]) {
        await p.mouse.move(cx + d, cy); await p.waitForTimeout(30);   // fixed: the drag's rhythm, part of the gesture, read at each move
        xs.push((await dlg.boundingBox()).x); ks.push((await knob.boundingBox()).x - kb.x);
      }
      const tf = await dlg.evaluate((d) => d.style.transform);
      await p.mouse.up(); await settle(p, 600);
      const after = await sw.getAttribute('aria-checked');
      const drift = Math.max(...xs.map((x) => Math.abs(x - box.x))), followed = Math.min(...ks);
      check('drawer: dragging a Switch thumb inside it moves the thumb, not the drawer', drift < 0.5 && !tf && await dlg.isVisible(), `drift ${drift.toFixed(1)} px, transform "${tf}"`);
      check('drawer: the Switch keeps its drag: the thumb follows the pointer and the release on the other side turns it off', before === 'true' && after === 'false' && followed < -8, `${before} -> ${after}, thumb moved ${followed.toFixed(1)} px`);
      await sw.press('Space'); await settle(p, 300);   /* back on, as the demo starts (a key's click always toggles) */
    });
    await test.step('Escape', async () => {
      await p.keyboard.press('Escape'); await settle(p, 900);
      check('drawer: Escape closes it and focus goes back to its button', !(await dlg.isVisible().catch(() => false)) && await has(opener), await focused(p));
    });
  });

  test('start, and a closing scrim', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'overlays');
    const { opener, start } = buttons(p), dlg = filters(p);
    const nav = hook(p, 'dialog', 'browse');
    await test.step('the start edge, and the scrim', async () => {
      await opener.scrollIntoViewIfNeeded(); await start.click(); await settle(p, 900);
      const nb = await nav.boundingBox();
      check('drawer (start): comes in from the start edge', nb && nb.x < 24, `x ${nb && Math.round(nb.x)}`);
      await p.mouse.click(1200, 450); await settle(p, 900);
      check('drawer: a click on the scrim closes it', !(await nav.isVisible().catch(() => false)));
    });
    /* closing, the scrim takes no press: a press on the page meanwhile reaches the page (here the other drawer's
       button, which opens it), not the scrim that is going, which would leave the focus on <body>. Armed before Escape
       on this drawer's own scrim: as it loses .is-open, the panel's exit is held, so the press lands while it is still
       closing, and what is under the point is read at that moment; let go after the press */
    await test.step('closing, its scrim takes no press', async () => {
      await start.click(); await settle(p, 900);
      const at = await opener.boundingBox(), x = at.x + at.width / 2, y = at.y + at.height / 2;
      const nbox = await nav.boundingBox(), px = nbox.x + nbox.width / 2, py = nbox.y + nbox.height / 2;
      await opener.evaluate((o, [x, y, px, py]) => {
        const s = document.querySelector('.sg-scrim'), panel = s.parentElement.querySelector('.sg-drawer');
        window.__scrimTest = { s, held: [], seen: new Promise((res) => {
          const mo = new MutationObserver(() => {
            if (s.classList.contains('is-open')) return;
            mo.disconnect();
            window.__scrimTest.held = panel.getAnimations(); window.__scrimTest.held.forEach((a) => a.pause());
            const hit = document.elementFromPoint(x, y), over = document.elementFromPoint(px, py);
            /* #369: the panel itself, still there, takes no press (inert): one over it goes to what is under it */
            res({ hit: hit ? `${hit.tagName.toLowerCase()}.${hit.className}` : 'none', onOpener: !!hit && o.contains(hit), held: window.__scrimTest.held.length,
              inert: panel.hasAttribute('inert'), overPanel: !!over && panel.contains(over), over: over ? `${over.tagName.toLowerCase()}.${over.className}` : 'none' });
          });
          mo.observe(s, { attributes: true, attributeFilter: ['class'] });
        }) };
      }, [x, y, px, py]);
      await p.keyboard.press('Escape');
      const going = await p.evaluate(() => window.__scrimTest.seen);
      const there = await p.evaluate(() => window.__scrimTest.s.isConnected);
      await p.mouse.click(x, y); await p.waitForTimeout(100);   // fixed, as the suite had it: the incoming drawer is still coming in as the outgoing one's exit goes on
      await p.evaluate(() => { window.__scrimTest.held.forEach((a) => a.play()); delete window.__scrimTest; }); await settle(p, 900);
      check('drawer: closing, its scrim takes no press: one on the page meanwhile reaches the page', going.onOpener && going.held > 0 && there && await dlg.isVisible(), `under the point: ${going.hit}, exit held (${going.held} animation(s)), still closing at the press ${there}, filter drawer open ${await dlg.isVisible()}`);
      check('drawer: closing, the panel itself takes no press (inert): one over it reaches what is under it', going.inert && !going.overPanel, `inert ${going.inert}, under its middle: ${going.over}`);
      await p.keyboard.press('Escape'); await settle(p, 900);
    });
  });

  /* #369: a press on a closing panel acts no more. The dialog's Delete closes it and shows a toast; held as it folds
     away (paused as its scrim loses .is-open), a second press where Delete still shows goes to the page under it:
     one toast, not two */
  test('a dialog as it closes', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'overlays');
    const del = hook(p, 'button', 'delete-place');
    /* scrolled as the drawer cases before it leave the page (their opener in view, then Delete's): under Delete, as the
       dialog closes, lies an accordion's row, which turns when the press reaches the page */
    await buttons(p).opener.scrollIntoViewIfNeeded();
    await del.scrollIntoViewIfNeeded(); await del.click(); await settle(p, 900);
    /* the alert dialog and its Delete by their exact names too (the demo's words), so a lost or wrong name fails */
    const dialog = hook(p, 'alertdialog', 'delete-place-dialog', { name: L('Delete this place?', '이 장소를 삭제할까요?'), exact: true });
    /* the toast Delete brings, by its title (the demo's words) */
    const toasts = () => p.locator('.sg-toast', { hasText: L('Deleted', '삭제했어요') }).count();
    const before = await toasts();
    await p.evaluate(() => {
      const panel = document.querySelector('.sg-dialog'), s = panel.closest('.sg-portal').querySelector('.sg-scrim');
      window.__dlgTest = { held: [], seen: new Promise((res) => {
        const mo = new MutationObserver(() => {
          if (s.classList.contains('is-open')) return;
          mo.disconnect();
          window.__dlgTest.held = panel.getAnimations(); window.__dlgTest.held.forEach((a) => a.pause());
          const b = panel.querySelector('button[data-case="confirm-delete"]'), r = b.getBoundingClientRect();
          const x = r.left + r.width / 2, y = r.top + r.height / 2, under = document.elementFromPoint(x, y);
          /* what the press will reach, marked to put it back after (an accordion's trigger: it opens) */
          const t = under?.closest('[aria-expanded]'); if (t) { t.setAttribute('data-test-under', t.getAttribute('aria-expanded')); }
          res({ x, y, inert: panel.hasAttribute('inert'), onButton: !!under && b.contains(under), under: under ? `${under.tagName.toLowerCase()}.${under.className}` : 'none', held: window.__dlgTest.held.length });
        });
        mo.observe(s, { attributes: true, attributeFilter: ['class'] });
      }) };
    });
    await hook(dialog, 'button', 'confirm-delete', { name: L('Delete', '삭제'), exact: true }).click();
    const going = await p.evaluate(() => window.__dlgTest.seen);
    /* fixed, as the suite had it: the press lands while the dialog's exit is held, and the exit goes on 100 ms later */
    await p.mouse.click(going.x, going.y); await p.waitForTimeout(100);
    const there = await p.evaluate(() => !!document.querySelector('.sg-dialog'));
    await p.evaluate(() => { window.__dlgTest.held.forEach((a) => a.play()); delete window.__dlgTest; }); await settle(p, 900);
    const made = (await toasts()) - before;
    /* the press went to the page: what it reached turned (an accordion's row opened), and is put back after */
    const turned = await p.evaluate(() => { const t = document.querySelector('[data-test-under]'); const was = t?.getAttribute('data-test-under'); t?.removeAttribute('data-test-under'); return t ? t.getAttribute('aria-expanded') !== was : null; });
    check('dialog: a second press on it as it closes does nothing more: one Delete, one toast, and the press reaches the page', going.held > 0 && going.inert && !going.onButton && there && made === 1 && turned !== false,
      `exit held (${going.held}), inert ${going.inert}, under Delete: ${going.under}${turned === null ? '' : `, which ${turned ? 'turned' : 'did not turn'}`}, still closing at the press ${there}, toasts ${made}`);
    if (turned) { await p.mouse.click(going.x, going.y); await settle(p, 600); }
  });

  /* top: docked to the edge, the full width, dragged away by the header */
  test('top', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'overlays');
    await p.keyboard.press('Backquote'); await settle(p, 900);
    const con = hook(p, 'dialog', 'console'), cb = await con.boundingBox();
    check('drawer (top): the ` key opens the console at the top edge, the full width, focus in its prompt', cb && cb.y < 24 && cb.width > 1200 && await has(hook(con, 'textbox', 'console-prompt')), `y ${cb && Math.round(cb.y)} w ${cb && Math.round(cb.width)} focus ${await focused(p)}`);
    /* its header is at the top of the screen, with little room to drag up: shrink it to its least height with the grip
       first, then a slow drag of the header past 30 % of that puts it away (no flick speed to depend on; reduced
       motion: no drag) */
    if (!reducedMotion) await test.step('dragged away by its header', async () => {
      await con.getByRole('separator', { name: L('Console size', '콘솔 크기'), exact: true }).focus();   /* its resize grip, by the demo's label */ await p.keyboard.press('Home'); await settle(p, 150);
      const hb = await con.locator('.sg-drawer__header').boundingBox(), small = (await con.boundingBox()).height;
      await p.mouse.move(hb.x + 300, hb.y + hb.height - 4); await p.mouse.down();
      for (let k = 1; k <= 10; k++) { await p.mouse.move(hb.x + 300, hb.y + hb.height - 4 - k * 5); await p.waitForTimeout(40); }   // fixed: a slow drag on purpose, no flick speed to depend on
      await p.mouse.up(); await settle(p, 900);
      check('drawer (top): dragging its header up past a third of its height puts it away', !(await con.isVisible().catch(() => false)), `height ${Math.round(small)}`);
    });
    else { await p.keyboard.press('Escape'); await settle(p, 600); }
  });

  test('bottom, resizable', async ({ newPage }) => {
    const p = await newPage();
    await go(p, 'overlays');
    const { openLogs } = buttons(p);
    const lg = hook(p, 'dialog', 'logs');
    const grip = lg.getByRole('separator', { name: L('Log panel size', '로그 창 크기'), exact: true });
    /* the toast the dialog's Delete leaves, as the suite's earlier step left it on its one page: with an action it
       stays until dismissed (#303), at the top centre where the grip goes at its largest */
    const left0 = p.locator('.sg-toast', { hasText: L('Deleted', '삭제했어요') });
    await hook(p, 'button', 'delete-place').click(); await settle(p, 900);
    await hook(p, 'alertdialog', 'delete-place-dialog').getByRole('button', { name: L('Delete', '삭제'), exact: true }).click(); await settle(p, 900);
    await expect(left0, 'the toast Delete leaves, for the grip presses below').toBeVisible();
    let hiH, loH, left;
    await test.step('opens, the grip by keys', async () => {
      await openLogs.scrollIntoViewIfNeeded(); await openLogs.click(); await settle(p, 900);
      const lb = await lg.boundingBox();
      check('drawer (bottom, resizable): first focus is in its body, not on the resize grip', await lg.evaluate((d) => !!document.activeElement?.closest('.sg-drawer__body')), await focused(p));
      check('drawer (bottom): docked to the bottom edge, the full width, its own height', lb && Math.abs(lb.y + lb.height - (900 - 12)) < 1 && lb.width > 1200 && Math.abs(lb.height - 300) < 2, JSON.stringify(lb && { y: Math.round(lb.y), h: Math.round(lb.height) }));
      /* resizable: the grip is a separator; Home / End take it to its bounds, Up grows a bottom drawer */
      await grip.focus(); await p.keyboard.press('End'); await settle(p, 100);
      hiH = Math.round((await lg.boundingBox()).height);
      await p.keyboard.press('Home'); await settle(p, 100);
      loH = Math.round((await lg.boundingBox()).height);
      await p.keyboard.press('ArrowUp'); await settle(p, 100);
      const upH = Math.round((await lg.boundingBox()).height);
      check('drawer (bottom, resizable): the grip takes it to its bounds and Up grows it, and says so', hiH > 700 && loH < 200 && upH === loH + 16 && await grip.getAttribute('aria-valuenow') === String(upH), `${hiH} / ${loH} / ${upH} (aria ${await grip.getAttribute('aria-valuenow')})`);
    });
    /* pressed without dragging (#467, WCAG 2.5.7): the default (300), the largest, the smallest, round again */
    await test.step('the grip by presses', async () => {
      const steps = [];
      /* at its largest the grip is at the top centre, where the toast left above sits: toasts move clear of it (#469;
         spec/toast-clear.spec.mjs), so the presses reach it with the toast still there */
      await expect(left0, 'the toast is still there as the grip is pressed').toBeVisible();
      for (let k = 0; k < 4; k++) { await grip.click(); await settle(p, 100); steps.push(Math.round((await lg.boundingBox()).height)); }
      check('drawer (bottom, resizable): a press on the grip steps through the default, the largest and the smallest, round again, and says so',
        JSON.stringify(steps) === JSON.stringify([300, hiH, loH, 300]) && await grip.getAttribute('aria-valuenow') === '300', `${steps} (aria ${await grip.getAttribute('aria-valuenow')})`);
      /* leave it at its smallest (not its default) so the reopening below shows a height that was kept */
      await grip.click(); await settle(p, 100); await grip.click(); await settle(p, 100);
      left = Math.round((await lg.boundingBox()).height);
    });
    await test.step('closed, and opened again', async () => {
      await p.keyboard.press('Escape'); await settle(p, 800);
      check('drawer (bottom): Escape closes it', !(await lg.isVisible().catch(() => false)));
      await openLogs.click(); await settle(p, 900);
      check('drawer (bottom, resizable): it opens again at the height it was left', left === loH && Math.round((await lg.boundingBox()).height) === loH, `${left} / ${Math.round((await lg.boundingBox()).height)} (smallest ${loH})`);
      await p.keyboard.press('Escape'); await settle(p, 800);
    });
    /* a drag that takes the grip while the drawer is still coming in: the grip stays under the pointer (the entrance's
       offset goes as the drag begins; reduced motion: no entrance) */
    if (!reducedMotion) await test.step('a drag taken mid-entrance', async () => {
      /* from its default height, with room to give back the entrance's offset above its smallest */
      await openLogs.click(); await settle(p, 900);
      await grip.click(); await settle(p, 100); await p.keyboard.press('Escape'); await settle(p, 800);
      await openLogs.click(); await p.waitForTimeout(100);   // fixed: the entrance is caught while it runs, on purpose (a settle would wait it out)
      /* held still about 40 px short of its place whatever the runner's pace (a slow one had it 16 px short by the time
         it paused), then two frames, so the press is hit-tested where the panel is drawn (Firefox sent a press made at
         once to the scrim, or took the grip with the drag then 5–10 px off) */
      /* (frame waits bounded: a page that stops drawing fails the case rather than hang the suite) */
      const [offset, held] = await lg.evaluate(async (d) => {
        const frames = () => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 1000))]);
        const all = d.getAnimations(); if (!all.length) return [0, 'the entrance had ended'];
        all.forEach((a) => a.pause()); await Promise.race([Promise.all(all.map((a) => a.ready)), new Promise((r) => setTimeout(r, 1000))]);   /* a pause lands on the next frame */
        const y = () => new DOMMatrix(getComputedStyle(d).transform).m42;
        /* from the entrance's start, so the place does not depend on where it was caught */
        for (let t = 0; t < 2000; t += 5) { all.forEach((a) => { a.currentTime = t; }); if (y() <= 40) break; }
        await frames();
        return [y(), 'held'];
      });
      const g0 = await grip.boundingBox(), gx = g0.x + g0.width / 2, gy = g0.y + g0.height / 2;
      await p.mouse.move(gx, gy); await p.mouse.down();
      /* the entrance moves on while the pointer holds still, then the drag takes over */
      await lg.evaluate((d) => d.getAnimations().forEach((a) => { a.currentTime = (a.currentTime ?? 0) + 60; }));
      const moved = await lg.evaluate((d) => new DOMMatrix(getComputedStyle(d).transform).m42);
      for (let k = 1; k <= 5; k++) await p.mouse.move(gx, gy - k * 4);
      await lg.evaluate(() => Promise.race([new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise((r) => setTimeout(r, 1000))]));
      const g1 = await grip.boundingBox(); await p.mouse.up();
      const off = Math.round((g1.y + g1.height / 2) - (gy - 20));
      check('drawer (bottom, resizable): a drag taken mid-entrance keeps the grip under the pointer', offset > 20 && offset - moved > 10 && Math.abs(off) <= 3, `${held}: pressed ${Math.round(offset)} px short of its place, taken ${Math.round(moved)} px short; grip ${off} px from the pointer`);
      await p.keyboard.press('Escape'); await settle(p, 800);
    });
  });
});

/* ================================================================ Combobox */
test('combobox', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'selection');
  const cb = hook(p.locator('[data-demo="combobox"]'), 'combobox', 'city');
  await cb.scrollIntoViewIfNeeded();
  check('combobox: shows the chosen value\'s name', await cb.inputValue() === L('Busan', '부산'), await cb.inputValue());
  let want;
  await test.step('typed, then chosen by keys', async () => {
    const typed = L('Dae', '대');   /* the start of two of the demo's cities */
    await cb.click(); await cb.fill(typed); await settle(p, 600);
    check('combobox: typing opens the list', await cb.getAttribute('aria-expanded') === 'true');
    const opts = await p.getByRole('option').allInnerTexts();
    check('combobox: the list narrows to what matches', opts.length >= 2 && opts.every((o) => o.includes(typed)), opts.join(',').slice(0, 80));
    await p.keyboard.press('ArrowDown'); await settle(p, 150);
    const active = await cb.getAttribute('aria-activedescendant');
    check('combobox: ↓ marks an option while focus stays in the field', !!active && await cb.evaluate((e) => document.activeElement === e), active ?? 'none');
    want = (await p.locator(`[id="${active}"]`).innerText()).split('\n')[0].trim();
    await p.keyboard.press('Enter'); await settle(p, 500);
    check('combobox: Enter chooses it and closes the list', await cb.inputValue() === want && await cb.getAttribute('aria-expanded') === 'false', `${await cb.inputValue()} / ${want}`);
  });
  await test.step('nothing found, then Escape', async () => {
    await cb.fill('없는도시'); await settle(p, 600);
    check('combobox: nothing found says so', await p.getByText(L('No matches', '맞는 항목이 없어요'), { exact: true }).isVisible().catch(() => false));   /* the demo's labels.empty */
    await p.keyboard.press('Escape'); await settle(p, 500);
    if (await cb.getAttribute('aria-expanded') === 'true') { await p.keyboard.press('Escape'); await settle(p, 400); }
    check('combobox: Escape goes back to the chosen name', await cb.inputValue() === want, await cb.inputValue());
  });
});

/* ================================================================ panel scroll areas, classic scrollbars (#242) */
/* A modal panel keeps its scrollbar's room and gives it back from the end padding, so its text does not rewrap when
   the content starts to overflow. Every panel's scroller stops short of the rounded corners it meets (the rim): its
   corners lie inside the panel's curve, so the curve cannot cut its thumb. Headless Chromium hides scrollbars unless
   told not to, and an element screenshot would switch it to overlay scrollbars, so this reads geometry, not pixels.
   A probe of its own, not the panels, tells whether the engine draws classic scrollbars here: the drawer's width
   check needs them; the other checks run either way, a gutter expected as wide as the probe's (0 for overlay
   scrollbars). */
/* these tests' pages come from a browser launched with visible scrollbars, one per worker, as the suite launched a
   second one for them: `scrollbarPage(options)` is a page of its own in it, at 1280 × 900, its errors collected as
   newPage's are, its context closed after the test */
const withScrollbars = test.extend({
  scrollbars: [async ({}, use) => {
    const b = await launch(engine === 'chromium' ? { ignoreDefaultArgs: ['--hide-scrollbars'] } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
  scrollbarPage: async ({ scrollbars, pageErrors }, use) => {
    const made = [];
    await use(async (options = {}) => {
      const ctx = await scrollbars.newContext({ viewport: { width: 1280, height: 900 }, ...options });
      made.push(ctx);
      return watch(await ctx.newPage(), pageErrors);
    });
    /* every one tried, then the first failure reported, as newPage's (fixtures.mjs) */
    const failed = (await Promise.allSettled(made.map((ctx) => ctx.close()))).filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failed.length) throw failed[0];
  },
});
const open = async (q, route, h = 900) => { await q.setViewportSize({ width: 1280, height: h }); await q.goto(U(route)); await settle(q, 900); };
/* the scroller's corners against the panel's rounded rect: the least radial room left at any of them (negative:
   outside the curve), its gutter, and whether it scrolls */
const rim = (q, panel, sc) => q.evaluate(([ps, ss]) => {
  const p = document.querySelector(ps), s = document.querySelector(ss), pr = p.getBoundingClientRect(), r = s.getBoundingClientRect(), cs = getComputedStyle(p);
  const room = (rad, dx, dy) => { const R = parseFloat(rad) || 0; return dx >= R || dy >= R ? R : R - Math.hypot(R - dx, R - dy); };
  return { gutter: s.offsetWidth - s.clientWidth, overflow: s.scrollHeight > s.clientHeight + 1, room: Math.min(room(cs.borderTopLeftRadius, r.left - pr.left, r.top - pr.top), room(cs.borderTopRightRadius, pr.right - r.right, r.top - pr.top),
    room(cs.borderBottomLeftRadius, r.left - pr.left, pr.bottom - r.bottom), room(cs.borderBottomRightRadius, pr.right - r.right, pr.bottom - r.bottom)) };
}, [panel, sc]);
/* the focused control's ring (2 px wide, 2 px out) against its scroller's client area (a horizontal bar excluded);
   `ring`: whether it shows one (Firefox shows none for a focus made by script after pointer use) */
const ringIn = (q, ss) => q.evaluate((ss) => { const a = document.activeElement, sc = a.closest(ss), s = sc.getBoundingClientRect(), r = a.getBoundingClientRect(), top = s.top + sc.clientTop;
  return { name: a.dataset.case ?? (a.textContent || '').trim().slice(0, 12), ring: a.matches(':focus-visible'), scrolled: `${sc.scrollTop}/${sc.scrollHeight - sc.clientHeight}`, below: Math.round((top + sc.clientHeight - r.bottom - 4) * 10) / 10, above: Math.round((r.top - 4 - top) * 10) / 10 }; }, ss);
/* the panels' bar: thin, the system's own in forced colours */
const probe = (q) => q.evaluate(() => { const d = document.createElement('div'); d.style.cssText = `position:absolute;width:100px;height:100px;overflow:scroll;scrollbar-width:${matchMedia('(forced-colors: active)').matches ? 'auto' : 'thin'}`; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; });

test.describe('panel scroll areas, classic scrollbars', () => {
  withScrollbars('drawer', async ({ scrollbarPage }) => {
    const q = await scrollbarPage();
    await open(q, 'overlays');
    const classic = await probe(q);
    /* a SKIP line for the gutter check only: the rest of the test runs, as it did (not fixtures.mjs's skip) */
    if (!classic) console.log(`SKIP panel scroll areas, the gutter checks: ${engine} headless draws overlay scrollbars here`);
    await hook(q.locator('[data-demo="drawer"]'), 'button', 'open-filters').click(); await settle(q, 900);
    /* the text box and its gaps to the panel's inner edges, before and after the body starts to overflow */
    const text = () => q.evaluate(() => { const b = document.querySelector('.sg-drawer__body'), t = b.firstElementChild.getBoundingClientRect(), pr = b.parentElement.getBoundingClientRect(), pc = getComputedStyle(b.parentElement);
      return { width: t.width, start: t.left - pr.left - parseFloat(pc.borderLeftWidth), end: pr.right - t.right - parseFloat(pc.borderRightWidth), overflow: b.scrollHeight > b.clientHeight, gutter: b.offsetWidth - b.clientWidth }; });
    const before = await text();
    await q.evaluate(() => { const d = document.createElement('div'); d.style.height = '2000px'; document.querySelector('.sg-drawer__body').append(d); });
    await settle(q, 200);
    const after = await text();
    if (classic) check(`panel scroll areas — drawer: its ${classic} px gutter is kept before the body overflows, and its text keeps its width when it does, 20 px from the start and max(20, 8 + gutter) from the end`,
      !before.overflow && after.overflow && before.gutter === classic && after.gutter === classic && Math.abs(after.width - before.width) < 0.5 && Math.abs(after.start - 20) < 0.5 && Math.abs(after.end - Math.max(20, 8 + classic)) < 0.5,
      JSON.stringify({ before, after }));
    await q.evaluate(() => { const b = document.querySelector('.sg-drawer__body'); b.scrollTop = b.scrollHeight; });
    const end = await rim(q, '.sg-drawer', '.sg-drawer__body');
    check('panel scroll areas — drawer: its scroller stops short of the rounded corners (the thumb is not cut)', end.room > 0, `room ${end.room.toFixed(2)} px`);
    await q.keyboard.press('Escape'); await settle(q, 800);
  });

  /* the resizable bottom drawer at its least height: inside the curve, and it still scrolls */
  withScrollbars('resizable drawer', async ({ scrollbarPage }) => {
    const q = await scrollbarPage();
    await open(q, 'overlays');
    await hook(q.locator('[data-demo="drawer"]'), 'button', 'open-logs').click(); await settle(q, 900);
    await q.locator('.sg-drawer__grip').focus(); await q.keyboard.press('Home'); await settle(q, 400);
    const low = await rim(q, '.sg-drawer', '.sg-drawer__body'), lowH = await q.locator('.sg-drawer').evaluate((d) => d.offsetHeight);
    const moved = await q.locator('.sg-drawer__body').evaluate((b) => { b.scrollTop = 40; return b.scrollTop; });
    check('panel scroll areas — the resizable drawer at its least height: inside the curve, and it scrolls', low.room > 0 && low.overflow && moved > 0 && lowH < 200, `room ${low.room.toFixed(2)} px, height ${lowH}, scrolled to ${moved}`);
    await q.keyboard.press('Escape'); await settle(q, 800);
  });

  /* the sheet in a short window */
  withScrollbars('sheet', async ({ scrollbarPage }) => {
    const q = await scrollbarPage();
    await open(q, 'overlays', 420);
    const classic = await probe(q);
    await hook(q, 'button', 'edit-place').click(); await settle(q, 900);
    const sh = await rim(q, '.sg-sheet', '.sg-sheet__body');
    check('panel scroll areas — sheet: stops short of the corners, its gutter kept', sh.room > 0 && sh.gutter === classic, JSON.stringify(sh));
    await q.keyboard.press('Escape'); await settle(q, 800);
  });

  /* the dialog in a short window, so it scrolls (its first focus, and each action reached by keys, show their whole
     rings) */
  withScrollbars('dialog', async ({ scrollbarPage }) => {
    const q = await scrollbarPage();
    let classic, roomy;
    await test.step('nothing to scroll', async () => {
      /* the dialog keeps its gutter with nothing to scroll, too (it fits this window) */
      await open(q, 'overlays', 420);
      classic = await probe(q);
      await hook(q, 'button', 'delete-place').click(); await settle(q, 900);
      roomy = await rim(q, '.sg-dialog', '.sg-dialog__scroll');
      await q.keyboard.press('Escape'); await settle(q, 800);
    });
    await test.step('scrolling', async () => {
      await open(q, 'overlays', 230);
      /* the page where it was once the opener has the focus (focusing it scrolls the page to it) */
      await hook(q, 'button', 'delete-place').focus(); const y0 = await q.evaluate(() => scrollY);
      await q.keyboard.press('Enter'); await settle(q, 900);
      const dl = await rim(q, '.sg-dialog', '.sg-dialog__scroll');
      /* its first focus (made without scrolling, then brought into view by the scroller: whole, and its ring whole when
         it shows one), then the actions reached by Shift+Tab: each one's ring whole, the page where it was */
      const rings = [await ringIn(q, '.sg-dialog__scroll')];
      for (let k = 0; k < 2; k++) { await q.keyboard.press('Shift+Tab'); await settle(q, 300); rings.push(await ringIn(q, '.sg-dialog__scroll')); }
      check('panel scroll areas — dialog: keeps its gutter, stops short of all four corners; its first focus and the actions reached by keys show their whole rings',
        !roomy.overflow && roomy.gutter === classic && dl.room > 0 && dl.overflow && dl.gutter === classic && rings.every((r) => r.below >= (r.ring ? -0.5 : -4.5) && r.above >= (r.ring ? -0.5 : -4.5)) && rings.slice(1).every((r) => r.ring)
          && rings.map((r) => r.name).join() === 'keep-place,confirm-delete,keep-place' && await q.evaluate(() => scrollY) === y0, `${JSON.stringify({ roomy, dl })} rings ${JSON.stringify(rings)}`);
      await q.keyboard.press('Escape'); await settle(q, 800);
    });
  });

  /* a menu held short */
  withScrollbars('menu', async ({ scrollbarPage }) => {
    const q = await scrollbarPage();
    await open(q, 'overlays');
    await q.addStyleTag({ content: '.sg-menu { max-height: 150px; }' });
    await hook(q, 'button', 'directions').click(); await settle(q, 700);
    const mn = await rim(q, '.sg-menu', '.sg-menu > [data-sg-content]');
    /* from the glass's inner edges (forced colours give it a 1 px border) */
    const row = await q.evaluate(() => { const g = document.querySelector('.sg-menu'), m = g.getBoundingClientRect(), cs = getComputedStyle(g), i = g.querySelector('.sg-menu__item').getBoundingClientRect(); return [i.left - m.left - parseFloat(cs.borderLeftWidth), m.right - i.right - parseFloat(cs.borderRightWidth)]; });
    check('panel scroll areas — menu: stops short of the corners, its rows still 6 px in from the start (and the bar, then 6 px, from the end)', mn.room > 0 && mn.overflow && Math.abs(row[0] - 6) < 0.5 && Math.abs(row[1] - 6 - mn.gutter) < 0.5, `${JSON.stringify(mn)} row ${row}`);
    await q.keyboard.press('Escape'); await settle(q, 500);
  });

  /* the combobox's list */
  withScrollbars('combobox list', async ({ scrollbarPage }) => {
    const q = await scrollbarPage();
    await open(q, 'selection');
    const city = hook(q.locator('[data-demo="combobox"]'), 'combobox', 'city');
    await city.scrollIntoViewIfNeeded(); await city.click(); await settle(q, 700);
    const lb = await rim(q, '.sg-combobox__panel', '.sg-combobox__panel > [data-sg-content]');
    /* ↓ to a row past the fold: the list scrolls, and the row lands whole at the list's edge, as far in from the glass
       as the first row rests (a scroll margin left over would stop it 6 px short) */
    await q.evaluate(() => { document.querySelector('.sg-combobox__panel > [data-sg-content]').scrollTop = 0; });
    let act = null;
    for (let k = 0; k < 30 && !(act && act.scrolled); k++) {
      await q.keyboard.press('ArrowDown'); await settle(q, 80);
      act = await q.evaluate(() => { const id = document.activeElement.getAttribute('aria-activedescendant'), o = id && document.getElementById(id), sc = o?.closest('[data-sg-content]'); if (!o) return null;
        const s = sc.getBoundingClientRect(), r = o.getBoundingClientRect(); return { id, active: o.hasAttribute('data-active'), scrolled: sc.scrollTop > 0, bottom: Math.round((s.bottom - r.bottom) * 10) / 10, top: r.top - s.top }; });
    }
    check('panel scroll areas — combobox list: stops short of the corners; a row reached by keys past the fold lands whole at the list\'s edge',
      lb.room > 0 && lb.overflow && !!act && act.active && act.scrolled && Math.abs(act.bottom) < 0.5 && act.top > 0, `${JSON.stringify(lb)} active ${JSON.stringify(act)}`);
    await q.keyboard.press('Escape'); await settle(q, 400);
  });

  /* forced colours (Chromium): the system's own, wider bar and the glass's 1 px border */
  if (engine === 'chromium') withScrollbars('forced colours', async ({ scrollbarPage }) => {
    const f = await scrollbarPage({ forcedColors: 'active' });
    await f.goto(U('overlays')); await settle(f, 900);
    const sys = await f.evaluate(() => { const d = document.createElement('div'); d.style.cssText = 'position:absolute;width:100px;height:100px;overflow:scroll'; document.body.append(d); const w = d.offsetWidth - d.clientWidth; d.remove(); return w; });
    /* a Mac whose "Show scroll bars" setting is not "Always" gives a scroller no bar of the system's under forced
       colours either (0 px, where CI's Linux and a Mac set to "Always" give a wide one): there is nothing for the
       drawer to give back, and it is not opened there, which the check's name says */
    let fd = null;
    if (sys > 0) {
      await hook(f.locator('[data-demo="drawer"]'), 'button', 'open-filters').click(); await settle(f, 900);
      fd = await f.evaluate(() => { const b = document.querySelector('.sg-drawer__body'), t = b.firstElementChild.getBoundingClientRect(), pr = b.parentElement.getBoundingClientRect(), pc = getComputedStyle(b.parentElement);
        return { gutter: b.offsetWidth - b.clientWidth, start: t.left - pr.left - parseFloat(pc.borderLeftWidth), end: pr.right - t.right - parseFloat(pc.borderRightWidth) }; });
      await f.keyboard.press('Escape'); await settle(f, 800);
    }
    /* a list held to its least height (the window short, the field in the middle): one 40 px row, seen whole */
    await f.goto(U('selection')); await settle(f, 900);
    const fcity = hook(f.locator('[data-demo="combobox"]'), 'combobox', 'city');
    await f.setViewportSize({ width: 1280, height: 180 });
    await fcity.evaluate((el) => { const r = el.getBoundingClientRect(); scrollBy(0, r.top + r.height / 2 - innerHeight / 2); }); await settle(f, 300);
    await fcity.click(); await settle(f, 700);
    for (let k = 0; k < 4; k++) { await f.keyboard.press('ArrowDown'); await settle(f, 100); }
    const least = await f.evaluate(() => { const pa = document.querySelector('.sg-combobox__panel'), sc = pa.querySelector('[data-sg-content]'), o = document.getElementById(document.activeElement.getAttribute('aria-activedescendant')), s = sc.getBoundingClientRect(), r = o.getBoundingClientRect(), top = s.top + sc.clientTop;
      return { panel: pa.getBoundingClientRect().height, scrollport: sc.clientHeight, row: r.height, above: r.top - top, below: top + sc.clientHeight - r.bottom }; });
    const drawer = !fd || (fd.gutter === sys && Math.abs(fd.start - 20) < 0.5 && Math.abs(fd.end - Math.max(20, 8 + sys)) < 0.5);
    check(`panel scroll areas, forced colours — ${sys > 0 ? `the drawer gives the system's ${sys} px bar back down to the 4 px floor` : 'no bar of the system\'s on this machine, the drawer is not read'}; a list at its least height shows a row whole`,
      drawer && least.panel >= 54 - 0.5 && least.scrollport >= least.row && least.above >= -0.5 && least.below >= -0.5,
      JSON.stringify({ sys, fd, least }));
  });
});
/* the last check, that no page of any test logged an error, is line-reporter.mjs's: it adds up every test's */
