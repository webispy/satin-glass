// Edge cases a user can produce: rapid repeats, changes mid-animation, navigation mid-gesture, bounds, disabled
// and refused (controlled) states, long text, touch, keyboard-only use, 320 px reflow, leftovers after many
// open/close cycles. Uses the docs "lab" page plus the regular pages. The axe scan is spec/axe.spec.mjs.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/edge.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs -g 'dialog' --trace on
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Button, Checkbox, DatePicker, IconButton, NavigationPage, NavigationStack, Select, Stepper, Switch   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60): each test is one scenario on a page of its own, so one that throws ends only itself and the
// rest still run. A test changes the page (presses, keys, navigation, the window's size) as one scenario does. Where
// a step starts from what the one before left (a list or a menu closed with Escape, a choice refused), they are one
// test, in steps, in the order the suite had them; tests part only where the suite went on to another page, or to a
// control the steps before left alone. Reads of a page as it loaded, which change nothing, share one. The checks are
// the suite's own lines (fixtures.mjs's `check`, which goes on after a failure as `ok()` did); a check's name can
// hold a value measured as it runs, a test's title never does. The page errors of every test are checked together at
// the end of the run (line-reporter.mjs).
import { test, check, skip, engine, launchDrawn, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';
import { PAGES } from '../pages.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 } } });

const U = (id, q = '') => `${pw.GALLERY}/${q}#/${id}`;
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 900) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
const lab = (p, sel) => p.locator(`[data-lab="${sel}"]`);
/* the listbox a select trigger opens (portalled: found through its aria-controls) */
const listOf = async (p, trigger) => p.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);
/* the overlays page's openers, by the hooks it gives them (data-case): edit-place (a sheet), delete-place (a dialog),
   directions (a menu), share-options (an action sheet), open-filters (a drawer), photo (a context menu) */
const opener = (p, id) => hook(p, 'button', id);
const portals = (p) => p.evaluate(() => [...document.querySelectorAll('.sg-portal')].filter((x) => !x.querySelector('.sg-toaster')).length);
const bodyLocked = (p) => p.evaluate(() => document.body.style.overflow === 'hidden');
/* where a switch thumb rests: 'on' = 2 px from the right end, 'off' = 2 px from the left */
const thumbSide = (loc) => loc.evaluate((e) => { const t = e.querySelector('.sg-switch__thumb').getBoundingClientRect(), r = e.getBoundingClientRect(); const L = t.left - r.left, R = r.right - t.right; return Math.abs(R - 2) < 0.6 ? 'on' : Math.abs(L - 2) < 0.6 ? 'off' : `mid(${L.toFixed(1)},${R.toFixed(1)})`; });
/* a segmented control's or a tab bar's indicator against its selected item, all within the first `root` on the page:
   how far off it is, how many items are selected, and which (`at`) */
const indicatorOn = (p, root) => p.evaluate((root) => {
  const r = document.querySelector(root), i = r.querySelector('.sg-segmented__indicator, .sg-tabbar__indicator').getBoundingClientRect();
  const t = [...r.querySelectorAll('.sg-segmented__item, .sg-tabbar__item')], on = (x) => x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-checked') === 'true';
  const s = t.find(on)?.getBoundingClientRect() ?? i;
  return { dx: +(i.left - s.left).toFixed(1), dw: +(i.width - s.width).toFixed(1), selected: t.filter(on).length, at: t.findIndex(on) };
}, root);
/* an indicator's spring is drawn frame by frame, and a stalled runner (WebKit on a CI runner, #113) draws none for
   3 s and more, so a wait for stillness alone can end before it has landed. Wait, frame by frame and up to 10 s, for
   it to be on the selected item, then for the page to be still (an overshoot that leaves the item again is read
   off it), then read. How soon it lands is the perf suite's check, not this one's */
const indicatorLands = async (p, root) => {
  await pw.until(p, (root) => {
    const r = document.querySelector(root), i = r?.querySelector('.sg-segmented__indicator, .sg-tabbar__indicator')?.getBoundingClientRect();
    const s = r && [...r.querySelectorAll('.sg-segmented__item, .sg-tabbar__item')].find((x) => x.getAttribute('aria-selected') === 'true' || x.getAttribute('aria-checked') === 'true')?.getBoundingClientRect();
    return !!i && !!s && Math.abs(i.left - s.left) < 1 && Math.abs(i.width - s.width) < 1;
  }, root, { max: 10000 });
  await settle(p);
  return indicatorOn(p, root);
};

/* ================================================================ rapid repeats */
test.describe('rapid repeats', () => {
  test('switch', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('inputs')); await settle(p, 600);
    const sw = p.locator('.docs__page .sg-switch').first();
    const start = await sw.getAttribute('aria-checked');
    for (let i = 0; i < 15; i++) await sw.click({ delay: 0 });
    await settle(p);
    const end = await sw.getAttribute('aria-checked'), side = await thumbSide(sw), cls = await sw.getAttribute('class');
    check('switch: 15 rapid clicks → state follows parity, thumb rests on the right side, no stuck press', end !== start && side === (end === 'true' ? 'on' : 'off') && cls === 'sg-switch', `${start}→${end}, thumb ${side}, class "${cls}"`);
  });

  test('segmented', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('inputs')); await settle(p, 600);
    const SEG = '.docs__page .sg-segmented', items = p.locator(SEG).first().locator('.sg-segmented__item');
    const n = await items.count();
    for (let i = 0; i < 20; i++) await items.nth((i * 7) % n).click({ delay: 0 });
    const segOn = await indicatorLands(p, SEG);
    check('segmented: 20 rapid taps → the last one selected, indicator exactly on it', segOn.selected === 1 && segOn.at === (19 * 7) % n && Math.abs(segOn.dx) < 1 && Math.abs(segOn.dw) < 1, JSON.stringify(segOn));
  });

  test('tab bar', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('navigation')); await settle(p, 600);
    /* the Tab bar section's bar: the Scroll fade demo's tab bar keeps its own selection */
    const TABS = '.docs__page .sg-tabbar__bar:not(.fade-demo *)', tabs = p.locator(TABS).first().locator('.sg-tabbar__item');
    for (let i = 0; i < 20; i++) await tabs.nth((i * 3) % 4).click({ delay: 0 });
    const tabOn = await indicatorLands(p, TABS);
    check('tab bar: 20 rapid taps → the last one selected, indicator exactly on it', tabOn.selected === 1 && tabOn.at === (19 * 3) % 4 && Math.abs(tabOn.dx) < 1 && Math.abs(tabOn.dw) < 1, JSON.stringify(tabOn));
  });

  /* one page: the dialog opens where the menu has just been toggled shut, and its portals are counted against the
     page before either */
  test('menu, then dialog', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await settle(p, 600);
    const base = await portals(p);
    await test.step('menu', async () => {
      const tog = hook(lab(p, 'spam'), 'button', 'toggle-menu');
      for (let i = 0; i < 9; i++) await tog.click({ delay: 0 });
      await settle(p, 700);
      const menus9 = await p.locator('.sg-menu').count();
      await p.keyboard.press('Escape'); await settle(p, 500);
      for (let i = 0; i < 10; i++) await tog.click({ delay: 0 });
      await settle(p, 700);
      const menus10 = await p.locator('.sg-menu').count(), left = await portals(p);
      check('menu: 9 rapid toggles → exactly one menu; 10 → none; nothing left behind', menus9 === 1 && menus10 === 0 && left === base, `after 9: ${menus9}, after 10: ${menus10}, portals ${left} (base ${base})`);
    });
    const openD = hook(lab(p, 'spam'), 'button', 'open-dialog');
    await test.step('dialog: open, Esc, open', async () => {
      await openD.click(); await p.waitForTimeout(40); await p.keyboard.press('Escape'); await p.waitForTimeout(40); await openD.click(); await settle(p, 700);
      const dialogs = await p.locator('.sg-dialog[role=dialog]').count(), inside = await p.evaluate(() => !!document.activeElement?.closest('.sg-dialog[role=dialog]'));
      check('dialog: open → Esc → open within 80 ms ends with one open dialog, focus inside', dialogs === 1 && inside && await bodyLocked(p), `dialogs ${dialogs}, focus inside ${inside}`);
    });
    await test.step('dialog: closed', async () => {
      /* the dialog's exit can outlast a fixed wait on a loaded machine: wait until the page is unlocked and the dialog's
         portal has gone (3 s), then read both */
      await p.keyboard.press('Escape');
      await p.waitForFunction((base) => document.body.style.overflow !== 'hidden' && [...document.querySelectorAll('.sg-portal')].filter((x) => !x.querySelector('.sg-toaster')).length === base, base, { timeout: 3000 }).catch(() => {});
      const locked = await bodyLocked(p), after = await portals(p);
      check('dialog: after closing, the page scrolls again', !locked && after === base, `locked ${locked}, portals ${after} (base ${base})`);
    });
  });
});

/* ================================================================ changes mid-animation / navigation mid-gesture */
/* a drag still held when the page changes, and the pointer moves on while the next page loads: the next page's
   module is held back until the hand has let go, so the moves fall while the docs show the loading page and the
   old page is hidden (its layout effects cleaned up, not yet its passive ones). A drag torn down in a passive
   effect read its component's state after the layout cleanup had cleared it (a page error every run). Each case
   takes a page module its page has not loaded yet, so the loading page shows */
/* hold a page module back; `open()` lets it through and says whether it was asked for (the case proves nothing if
   the loading page came from anything else). Idempotent, so a case can call it again in `finally` */
const holdModule = async (p, chunk) => {
  let release, passed, asked = false, opened = false; const held = new Promise((res) => { release = res; }), through = new Promise((res) => { passed = res; });
  await p.route(chunk, async (route) => { asked = true; await held; await route.continue().catch(() => {}); passed(); });
  /* a module that was never asked for must not hang the suite */
  return async () => { if (!opened) { opened = true; release(); if (asked) await Promise.race([through, p.waitForTimeout(5000)]); await p.unroute(chunk); } return asked; };
};
const toLoading = async (p, hash) => {
  await p.evaluate((h) => { location.hash = h; }, hash);
  return p.waitForFunction(() => !!document.querySelector('main .docs__page:empty'), null, { timeout: 3000 }).then(() => true, () => false);
};
/* the drag must have taken hold before the page changes, or the case proves nothing */
const grab = async (p, locate, fx, holdClass) => {
  const el = p.locator(locate).first(); await el.scrollIntoViewIfNeeded(); const r = await el.boundingBox();
  const [x0, x1, x2] = fx.map((f) => r.x + r.width * f), y = r.y + r.height / 2;
  await p.mouse.move(x0, y); await p.mouse.down(); await p.mouse.move(x1, y, { steps: 4 });
  const held = await el.evaluate((e, c) => e.classList.contains(c), holdClass);
  return { el, x2, y, held };
};
const midDrag = async (p, errors, name, locate, fx, holdClass, hash, chunk) => {
  await p.goto(U('inputs')); await settle(p, 600);
  const e0 = errors.length, open = await holdModule(p, chunk);
  let held, loading, asked;
  try {
    const g = await grab(p, locate, fx, holdClass); held = g.held;
    loading = await toLoading(p, hash);
    await p.mouse.move(g.x2, g.y, { steps: 3 }); await p.mouse.move(g.x2, g.y + 40, { steps: 2 }); await p.mouse.up();
    await p.waitForTimeout(200);   // fixed: the next page is held back on purpose, so the loading page never settles
  } finally { asked = await open(); }
  await settle(p, 400);
  check(`${name}: navigating away mid-drag, moving and releasing while the next page loads → no errors`, held && loading && asked && errors.length === e0,
    !held ? 'the drag never took hold' : !(loading && asked) ? `the page module was not held back (loading page ${loading}, asked ${asked})` : errors.slice(e0).join(' | '));
};
/* hidden mid-drag and shown again (the hand comes back before the next page has loaded): the drag ended with the
   hiding, so nothing of it is left on the control, and the next key works */
const hiddenMidDrag = async (p, errors, name, route, locate, fx, holdClass, hash, chunk, after) => {
  await p.goto(U(route)); await settle(p, 600);
  const e0 = errors.length, open = await holdModule(p, chunk);
  let held, loading, left, asked;
  try {
    const before = await after.read();
    const g = await grab(p, locate, fx, holdClass); held = g.held;
    loading = await toLoading(p, hash);
    await p.mouse.move(0, 0, { steps: 2 }); await p.mouse.up();
    await p.evaluate((h) => { location.hash = h; }, `#/${route}`);
    await g.el.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {}); await settle(p, 300);
    left = await after.check(g.el, before);
  } finally { asked = await open(); }
  await settle(p, 300);
  check(`${name}: hidden mid-drag and shown again → nothing of the drag left`, held && loading && asked && left.ok && errors.length === e0,
    !held ? 'the drag never took hold' : !(loading && asked) ? `the page module was not held back (loading page ${loading}, asked ${asked})` : JSON.stringify(left) + errors.slice(e0).join(' | '));
};

test.describe('changes mid-animation', () => {
  test('tab bar resized mid-travel', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('navigation')); await settle(p, 600);
    const TABS = '.docs__page .sg-tabbar__bar:not(.fade-demo *)';
    await p.locator(TABS).first().locator('.sg-tabbar__item').nth(3).click();
    await p.setViewportSize({ width: 980, height: 900 });
    const on = await indicatorLands(p, TABS);
    check('tab bar: window resized mid-travel → indicator still lands on the tab', on.selected === 1 && on.at === 3 && Math.abs(on.dx) < 1 && Math.abs(on.dw) < 1, JSON.stringify(on));
  });

  test('sheet left while it opens', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('overlays')); await settle(p, 600);
    await opener(p, 'edit-place').click(); await p.waitForTimeout(60);
    await p.evaluate(() => { location.hash = '#/buttons'; }); await settle(p, 800);
    check('sheet: navigating away while it opens → no sheet left, page unlocked', (await p.locator('.sg-sheet').count()) === 0 && !(await bodyLocked(p)));
  });

  test('switch left mid-drag', async ({ newPage, pageErrors }) => {
    await midDrag(await newPage(), pageErrors, 'switch', '.docs__page .sg-switch', [0.25, 0.7, 1.4], 'is-dragging', '#/charts', /\/assets\/charts-[\w-]+\.js/);
  });

  test('slider left mid-drag', async ({ newPage, pageErrors }) => {
    await midDrag(await newPage(), pageErrors, 'slider', '.docs__page .sg-slider', [0.3, 0.5, 0.7], 'is-active', '#/table', /\/assets\/table-[\w-]+\.js/);
  });

  test('switch hidden mid-drag', async ({ newPage, pageErrors }) => {
    const p = await newPage();
    await hiddenMidDrag(p, pageErrors, 'switch', 'inputs', '.docs__page .sg-switch', [0.25, 0.7], 'is-dragging', '#/dashboard', /\/assets\/dashboard-[\w-]+\.js/, {
      read: () => p.locator('.docs__page .sg-switch').first().getAttribute('aria-checked'),
      check: async (el, before) => {
        const look = await el.evaluate((e) => ({ pressed: e.classList.contains('is-pressed'), dragging: e.classList.contains('is-dragging'), drag: e.dataset.drag ?? null, checked: e.getAttribute('aria-checked') }));
        await el.focus(); await p.keyboard.press('Space'); await settle(p, 300);
        const toggled = await el.getAttribute('aria-checked');
        await p.keyboard.press('Space'); await settle(p, 300);
        return { ...look, toggled, ok: !look.pressed && !look.dragging && look.drag === null && look.checked === before && toggled !== before };
      },
    });
  });

  test('slider hidden mid-drag', async ({ newPage, pageErrors }) => {
    await hiddenMidDrag(await newPage(), pageErrors, 'slider', 'inputs', '.docs__page .sg-slider', [0.3, 0.5], 'is-active', '#/evaluation', /\/assets\/evaluation-[\w-]+\.js/, {
      read: async () => null,
      check: async (el) => { const active = await el.evaluate((e) => e.classList.contains('is-active')); return { active, ok: !active }; },
    });
  });

  /* PageControl's scrub picks the dot nearest the pointer: hidden, every dot measured at 0 and the page went to the
     first */
  test('page control hidden mid-scrub', async ({ newPage, pageErrors: errors }) => {
    const p = await newPage();
    await p.goto(U('navigation')); await settle(p, 600);
    const pc = p.locator('.docs__page .sg-pagecontrol').first(); await pc.scrollIntoViewIfNeeded();
    const dots = pc.locator('.sg-pagecontrol__dot');
    const current = () => dots.evaluateAll((l) => l.findIndex((d) => d.getAttribute('aria-current') === 'true'));
    await dots.nth(3).click(); await settle(p, 300);
    const e0 = errors.length, open = await holdModule(p, /\/assets\/a2ui-[\w-]+\.js/);
    let scrubbed, loading, after, asked;
    try {
      /* scrub from the fourth dot to the third and wait for it to take. Under load in Firefox the page could still shift
         after the dots were measured, and the press missed the control: let go, measure again and try once more */
      let d2;
      for (let attempt = 0; attempt < 2; attempt++) {
        await pc.scrollIntoViewIfNeeded(); await settle(p, 200);
        const d3 = await dots.nth(3).boundingBox(); d2 = await dots.nth(2).boundingBox();
        await p.mouse.move(d3.x + d3.width / 2, d3.y + d3.height / 2); await p.mouse.down();
        await p.mouse.move(d2.x + d2.width / 2, d2.y + d2.height / 2, { steps: 6 });
        const took = await p.waitForFunction(() => document.querySelectorAll('.docs__page .sg-pagecontrol')[0]?.querySelectorAll('.sg-pagecontrol__dot')[2]?.getAttribute('aria-current') === 'true', null, { timeout: 2000 }).then(() => true, () => false);
        if (took) break;
        await p.mouse.up(); await dots.nth(3).click(); await settle(p, 300);
      }
      scrubbed = await current();
      loading = await toLoading(p, '#/a2ui');
      await p.mouse.move(d2.x + 200, d2.y, { steps: 4 }); await p.mouse.up();
      await p.evaluate(() => { location.hash = '#/navigation'; });
      await pc.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {}); await settle(p, 300);
      after = await current();
    } finally { asked = await open(); }
    await settle(p, 300);
    check('page control: hidden mid-scrub and shown again → the page stays where the scrub left it', scrubbed === 2 && loading && asked && after === 2 && errors.length === e0,
      JSON.stringify({ scrubbed, loading, asked, after }));
  });
});

/* ================================================================ bounds, disabled, refused, long text */
test.describe('bounds, disabled, refused, long text', () => {
  test('slider past its ends', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('inputs')); await settle(p, 600);
    const sl = p.locator('.docs__page .sg-slider').first(); await sl.scrollIntoViewIfNeeded(); const sb = await sl.boundingBox();
    /* far past the ends, but inside the window (automation cannot move the mouse outside it) */
    const vw = p.viewportSize().width;
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.mouse.down(); await p.mouse.move(Math.min(vw - 2, sb.x + sb.width + 300), sb.y + sb.height / 2, { steps: 6 }); await p.mouse.up();
    const hi = await sl.getAttribute('aria-valuenow');
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.mouse.down(); await p.mouse.move(Math.max(2, sb.x - 300), sb.y + sb.height / 2, { steps: 6 }); await p.mouse.up();
    const lo = await sl.getAttribute('aria-valuenow');
    check('slider: dragged far past either end → exactly max / min', hi === '100' && lo === '0', `${hi} / ${lo}`);
  });

  test('disabled', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await settle(p, 700);
    const dis = lab(p, 'disabled');
    const dsw = hook(dis, 'switch', 'disabled-switch'); await dsw.click({ force: true });
    const dsl = dis.getByRole('slider'); await dsl.scrollIntoViewIfNeeded(); const db = await dsl.boundingBox();
    await p.mouse.move(db.x + 4, db.y + db.height / 2); await p.mouse.down(); await p.mouse.move(db.x + db.width, db.y + db.height / 2, { steps: 5 }); await p.mouse.up();
    await dsl.focus(); await p.keyboard.press('End');
    /* scroll the disabled segment into view and click its centre with the mouse: click({ force: true }) still checks
       that the target is in the viewport, and on a loaded machine the page could still be scrolling from pressing End
       on the disabled slider above ("outside of the viewport", tests/e2e/FLAKES.md) */
    const segB = hook(dis, 'radio', 'b');
    /* the press must land on B, or a missed press would pass for one ignored. On a CI runner's Firefox the point once
       held something else after the scroll (main 90489db): centre B in view (its own scroller too), wait until its box
       holds still for two frames, and look again before pressing, up to four times; otherwise say what is there */
    const segHit = await (async () => {
      let at = null, x = 0, y = 0;
      /* this B itself at the point (the page has other segments named B), its box still, before and after the press */
      const look = () => segB.evaluate((el, [x, y]) => {
        const e = document.elementFromPoint(x, y);
        if (e && el.contains(e)) return 'B';
        return `${e ? `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}` : 'nothing'} at ${x.toFixed(0)},${y.toFixed(0)} of ${innerWidth}×${innerHeight}`;
      }, [x, y]);
      for (let i = 0; i < 4 && at !== 'B'; i++) {
        await segB.evaluate((e) => e.scrollIntoView({ block: 'center', inline: 'center' }));
        /* until its box holds still for two frames, or a second has passed (a page that stops drawing must not hang) */
        await segB.evaluate((el) => new Promise((done) => {
          let last = '', still = 0;
          const give = setTimeout(done, 1000);
          const step = () => { const r = el.getBoundingClientRect(), k = `${r.x},${r.y}`; still = k === last ? still + 1 : 0; last = k; if (still >= 2) { clearTimeout(give); done(); } else requestAnimationFrame(step); };
          requestAnimationFrame(step);
        }));
        const bb = await segB.boundingBox(); [x, y] = [bb.x + bb.width / 2, bb.y + bb.height / 2];
        at = await look();
      }
      if (at !== 'B') return at;   /* no press: the check fails, saying what was there */
      await p.mouse.click(x, y);
      const after = await look();
      return after === 'B' ? 'B' : `B, then ${after} (it moved under the press)`;
    })();
    check('disabled: switch, slider (drag and keys) and a disabled segment ignore input', (await dsw.getAttribute('aria-checked')) === 'false' && (await dsl.getAttribute('aria-valuenow')) === '40' && segHit === 'B' && (await segB.getAttribute('aria-checked')) === 'false',
      `switch ${await dsw.getAttribute('aria-checked')}, slider ${await dsl.getAttribute('aria-valuenow')}, pressed on ${segHit}, B ${await segB.getAttribute('aria-checked')}`);
    check('disabled: not focusable by Tab (slider tabindex -1, native disabled elsewhere)', (await dsl.getAttribute('tabindex')) === '-1' && await dsw.isDisabled());
    /* and it looks it: a disabled segment greys its label and takes no pointer cursor (it looked like the others, an
       enabled one beside it unchosen); a disabled field dims as much as a disabled button (it was 0.5, the rest 0.42) */
    const dimmed = await dis.evaluate((d) => {
      const c = (e) => getComputedStyle(e), seg = [...d.querySelectorAll('.sg-segmented__item')];
      const probe = document.createElement('span'); probe.style.color = 'var(--sg-label-disabled)'; d.append(probe);
      const want = c(probe).color; probe.remove();
      return { off: [c(seg[1]).color === want, c(seg[1]).cursor], on: [c(seg[2]).color !== want, c(seg[2]).cursor], field: c(d.querySelector('.sg-field')).opacity, button: c(d.querySelector('.sg-button')).opacity };
    });
    check('disabled: a segment greys its label and loses the pointer cursor; a field dims as a button does', dimmed.off[0] && dimmed.off[1] === 'default' && dimmed.on[0] && dimmed.on[1] === 'pointer' && dimmed.field === dimmed.button, JSON.stringify(dimmed));
  });

  test('refused', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await settle(p, 700);
    const ref = lab(p, 'refused');
    const rsw = ref.getByRole('switch'); await rsw.click(); await settle(p, 600);
    const rsl = ref.getByRole('slider'); await rsl.scrollIntoViewIfNeeded(); const rb = await rsl.boundingBox();
    await p.mouse.move(rb.x + rb.width * 0.3, rb.y + rb.height / 2); await p.mouse.down(); await p.mouse.move(rb.x + rb.width * 0.9, rb.y + rb.height / 2, { steps: 6 }); await p.mouse.up(); await settle(p, 700);
    const thumbAt = await rsl.evaluate((s) => { const t = s.querySelector('.sg-slider__thumb').getBoundingClientRect(), r = s.getBoundingClientRect(); return (t.left + t.width / 2 - r.left) / r.width; });
    const tries0 = await ref.locator('[data-lab="tries"]').textContent();
    await hook(ref, 'radio', 'b').click(); await settle(p, 800);
    const segR = await indicatorLands(p, '[data-lab="refused"] .sg-segmented');
    const tries = `${tries0} → ${await ref.locator('[data-lab="tries"]').textContent()}`;
    check('refused (controlled) switch: stays off and the thumb goes home', (await rsw.getAttribute('aria-checked')) === 'false' && (await thumbSide(rsw)) === 'off');
    check('refused (controlled) slider: value stays, thumb returns to it', (await rsl.getAttribute('aria-valuenow')) === '30' && Math.abs(thumbAt - 0.3) < 0.03, `thumb at ${(thumbAt * 100).toFixed(1)} %`);
    check('refused (controlled) segmented: selection and indicator stay on A; the parent was asked each time', segR.selected === 1 && segR.at === 0 && Math.abs(segR.dx) < 1 && Math.abs(segR.dw) < 1 && (await hook(ref, 'radio', 'a').getAttribute('aria-checked')) === 'true' && tries.split(' → ')[0] !== tries.split(' → ')[1], `${JSON.stringify(segR)} ${tries}`);
  });

  test('stepper held to its max', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await settle(p, 700);
    const bnd = lab(p, 'bounds');
    /* the stepper (data-case="bounded"), its buttons by the built-in words they are named with, from its own label */
    const stepper = hook(bnd, 'group', 'bounded'), named = await stepper.getAttribute('aria-label');
    const plus = stepper.getByRole('button', { name: words().increase(named), exact: true }), minus = stepper.getByRole('button', { name: words().decrease(named), exact: true });
    await test.step('held', async () => {
      await plus.scrollIntoViewIfNeeded(); const pb = await plus.boundingBox();
      await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.mouse.down(); await p.waitForTimeout(1400); await p.mouse.up(); await settle(p, 300);
      const top = await bnd.locator('.sg-stepper__value [data-roll], .sg-stepper__value > span:last-child').last().textContent();
      check('stepper: holding + repeats up to the max and stops (+ disabled), − is enabled', top?.trim() === '3' && await plus.isDisabled() && !(await minus.isDisabled()), `value ${top}`);
    });
    await test.step('said', async () => {
      /* the hold ended at the max: the value's live region is on again, and the number it stopped at was put in once more,
         without a roll, to be said once (#395, L6) */
      await settle(p, 600);
      const said = await bnd.locator('.sg-stepper__value').first().evaluate((r) => ({ live: r.getAttribute('aria-live'), now: [...r.children].filter((c) => !c.hasAttribute('data-leave')).map((c) => [c.textContent, c.getAttribute('data-roll')]) }));
      check('stepper: a hold that reaches the max is said once, there', said.live === 'polite' && said.now.length === 1 && said.now[0][0] === '3' && said.now[0][1] === null, JSON.stringify(said));
    });
  });

  /* reads of the page as it loaded: nothing in them changes it */
  test('progress and long text', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await settle(p, 700);
    const bnd = lab(p, 'bounds');
    /* the share shown: how far the bar's leading end is along the track */
    const pr = await bnd.locator('.sg-progress__bar').evaluateAll((bars) => bars.map((x) => { const a = x.getBoundingClientRect(), b = x.parentElement.getBoundingClientRect(); return +Math.min(1, Math.max(0, (a.right - b.left) / b.width)).toFixed(2); }));
    check('progress: out-of-range values are clamped (150 → full, −20 → empty)', pr[0] === 1 && pr[1] === 0, JSON.stringify(pr));

    /* long text: everything stays inside its box (or inside a track that scrolls) and truncates with an ellipsis */
    const spill = await p.evaluate(() => {
      const out = [];
      for (const box of document.querySelectorAll('[data-lab^="long-"]')) {
        const br = box.getBoundingClientRect();
        /* content of a strip that scrolls sideways (many / long segments) is clipped by its track: the track itself
           must fit, what lies beyond it is scrolled to, not spilled */
        const clipped = (e) => { for (let a = e.parentElement; a && a !== box; a = a.parentElement) if (/auto|scroll/.test(getComputedStyle(a).overflowX)) return true; return false; };
        for (const e of box.querySelectorAll('*')) { const r = e.getBoundingClientRect(); if (r.width && (r.right > br.right + 1 || r.left < br.left - 1) && !clipped(e)) out.push(`${box.dataset.lab}: ${e.tagName}.${(e.className?.baseVal ?? e.className ?? '').toString().split(' ')[0]}`); }
      }
      const ell = ['.sg-button > span', '.sg-tabbar__label', '.sg-segmented__label', '.sg-chip__label', '.sg-tag__label', '.sg-list-item__title'].map((sel) => {
        const e = document.querySelector(`[data-lab^="long-"] ${sel}`); if (!e) return `${sel}: missing`;
        const cs = getComputedStyle(e); return cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth ? null : `${sel}: ${cs.textOverflow} ${e.scrollWidth}/${e.clientWidth}`;
      }).filter(Boolean);
      return { spill: out.slice(0, 5), ell };
    });
    check('long text: nothing spills out of its box; labels truncate with an ellipsis', spill.spill.length === 0 && spill.ell.length === 0, JSON.stringify(spill));
    /* three long tags in a 120 px box (two alone, one in a flex row beside a fixed 32 px item; #123), in left-to-right
       and right-to-left: each fits, its text ends in an ellipsis with the line tall enough for accents and descenders,
       and the first tag's icon keeps its 12 px width at the start */
    const tags = await p.evaluate(() => {
      const box = document.querySelector('[data-lab="long-tags"]'), bad = [];
      for (const dir of ['ltr', 'rtl']) {
        box.dir = dir; const br = box.getBoundingClientRect();
        for (const [i, t] of [...box.querySelectorAll('.sg-tag')].entries()) {
          const tr = t.getBoundingClientRect(), l = t.querySelector(':scope > .sg-tag__label'), svg = t.querySelector(':scope > svg');
          if (!l) { bad.push(`${dir} ${i}: no label`); continue; }
          const lr = l.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(l); const rr = range.getBoundingClientRect();
          if (tr.left < br.left - 0.5 || tr.right > br.right + 0.5) bad.push(`${dir} ${i}: tag ${tr.left.toFixed(1)}–${tr.right.toFixed(1)} outside ${br.left}–${br.right}`);
          const lcs = getComputedStyle(l);
          if (lcs.textOverflow !== 'ellipsis' || lcs.overflowX !== 'hidden' || l.scrollWidth <= l.clientWidth) bad.push(`${dir} ${i}: label ${lcs.overflowX} ${lcs.textOverflow} ${l.scrollWidth}/${l.clientWidth} not cut with an ellipsis`);
          if (rr.top < lr.top - 0.5 || rr.bottom > lr.bottom + 0.5) bad.push(`${dir} ${i}: text ${rr.top.toFixed(1)}–${rr.bottom.toFixed(1)} taller than its label ${lr.top.toFixed(1)}–${lr.bottom.toFixed(1)}`);
          if (i === 0 && !svg) bad.push(`${dir} ${i}: no icon`);
          if (svg) {
            const sr = svg.getBoundingClientRect();
            if (Math.abs(sr.width - 12) > 0.5 || sr.left < tr.left || sr.right > tr.right) bad.push(`${dir} ${i}: icon ${sr.width.toFixed(1)} wide at ${sr.left.toFixed(1)}`);
            if (dir === 'ltr' ? sr.right > lr.left + 0.5 : sr.left < lr.right - 0.5) bad.push(`${dir} ${i}: icon not before the text`);
          }
        }
      }
      box.removeAttribute('dir');
      return { n: box.querySelectorAll('.sg-tag').length, bad };
    });
    check('long tag (120 px box, alone and in a row, both directions): fits, ends in an ellipsis, the icon kept whole at the start', tags.n === 3 && tags.bad.length === 0, JSON.stringify(tags));
    const badge = await lab(p, 'long-tabs').locator('.sg-badge').textContent();
    check('badge: 1234 shows as 99+', badge === '99+', badge);
  });
});

/* ================================================================ icon sizes (#131)
   Tag icons are 12 px and list leading icons 18 px in a 30 px box unless --sg-tag-icon-size or
   --sg-list-leading-icon-size is set around them. The slots size an svg that is their child or the one svg in a span
   (wrapped, in a BadgeAnchor); a composed icon (a span of two svgs, 16 and 8 px) keeps its sizes; an svg in a tag's
   text stays 12 px; an Avatar keeps its 28 px. A leading icon larger than 30 px grows the box, and the separator
   above a row starts at its text (16 + box + 12), on plain, pressable and link rows alike. Then the docs demos as
   written. */
test.describe('icon sizes', () => {
  test('lab', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lab')); await p.locator('[data-lab="icon-list-32px"]').waitFor(); await settle(p, 300);
    const measure = (sel) => p.evaluate((sel) => {
      const box = document.querySelector(sel), out = {};
      for (const c of box.querySelectorAll('[data-case]')) {
        const row = c.closest('.sg-list-row'), slot = row ? row.querySelector('.sg-list-item__leading') : c;
        /* a square's side, or width×height when it is not square */
        const w = (e) => { if (!e) return null; const b = e.getBoundingClientRect(), x = +b.width.toFixed(1), y = +b.height.toFixed(1); return x === y ? x : `${x}x${y}`; };
        /* icon: a bare or wrapped svg (not a composed icon's layers, not one in the tag's text); label: an svg in the text;
           start: where the title starts in the row; sep: where the separator above the row starts, if it has one */
        const r = { icon: w(slot.querySelector(':scope > svg:not([data-layer]), :scope > span:not(.sg-tag__label) > svg:not([data-layer])')), base: w(slot.querySelector('[data-layer="base"]')),
          over: w(slot.querySelector('[data-layer="over"]')), label: w(slot.querySelector('.sg-tag__label svg')), avatar: w(slot.querySelector('.sg-avatar')) };
        if (row) {
          const rr = row.getBoundingClientRect(), title = row.querySelector('.sg-list-item__title').getBoundingClientRect();
          const line = getComputedStyle(row, '::before');
          Object.assign(r, { box: w(slot), start: +(title.left - rr.left).toFixed(1), sep: line.content !== 'none' ? parseFloat(line.left) : null,
            tile: getComputedStyle(slot).backgroundColor !== 'rgba(0, 0, 0, 0)' });
        }
        out[c.dataset.case] = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null).sort(([a], [b]) => a.localeCompare(b)));
      }
      return out;
    }, sel);
    const tags = await measure('[data-lab="icon-tags-default"]'), tags16 = await measure('[data-lab="icon-tags-16px"]');
    /* keys in alphabetical order, as measured */
    const tagWant = (n) => ({ bare: { icon: n }, wrapped: { icon: n }, badge: { icon: n }, composed: { base: 16, over: 8 }, text: { label: 12 } });
    check('tag icons: 12 px bare, wrapped and in a BadgeAnchor; a composed icon keeps 16 and 8; an svg in the text 12', JSON.stringify(tags) === JSON.stringify(tagWant(12)), JSON.stringify(tags));
    check('tag icons with --sg-tag-icon-size: 16px around them: 16 px; the composed icon and the text\'s svg unchanged', JSON.stringify(tags16) === JSON.stringify(tagWant(16)), JSON.stringify(tags16));
    const list = await measure('[data-lab="icon-list-default"]'), list32 = await measure('[data-lab="icon-list-32px"]');
    /* tiled: every row of the default list but the Avatar's, and the first row of the 32 px one */
    const listWant = (n, b, plain) => ({ bare: { box: b, icon: n, start: 28 + b, tile: true }, wrapped: { box: b, icon: n, sep: 28 + b, start: 28 + b, tile: !plain },
      composed: { base: 16, box: b, over: 8, sep: 28 + b, start: 28 + b, tile: !plain }, avatar: { avatar: 28, box: b, sep: 28 + b, start: 28 + b, tile: false } });
    check('list leading: 18 px icons in a 30 px box, a composed icon and an Avatar keep their sizes, separators from 58 px', JSON.stringify(list) === JSON.stringify(listWant(18, 30, false)), JSON.stringify(list));
    check('list leading with --sg-list-leading-icon-size: 32px on a container: 32 px icons in a 32 px box (a tile too), separators from 60 px (plain, button and link rows)', JSON.stringify(list32) === JSON.stringify(listWant(32, 32, true)), JSON.stringify(list32));
  });

  /* the docs demos as written: 16 px pixel tags on the feedback page, 32 px pixel icons on the lists page; the
     composed icon's folder takes the slot's size and its lock half of it */
  test('feedback demo', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('feedback')); await p.locator('[data-demo="tags-icon-size"]').waitFor(); await settle(p, 300);
    /* the pixel icons' own size is 24 px, so these fail if the slot stops sizing them; a side, or width×height when not square */
    const docTags = await p.evaluate(() => {
      const side = (e) => { const b = e.getBoundingClientRect(), x = +b.width.toFixed(1), y = +b.height.toFixed(1); return x === y ? x : `${x}x${y}`; };
      return [...document.querySelectorAll('[data-demo="tags-icon-size"] .sg-tag')].map((t) => [...t.querySelectorAll('svg')].map(side));
    });
    check('docs: pixel tags at 16 px, the composed one 16 and 8', JSON.stringify(docTags) === JSON.stringify([[16], [16], [16, 8]]), JSON.stringify(docTags));
  });

  test('lists demo', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('lists')); await p.locator('[data-demo="list-icon-size"]').waitFor(); await settle(p, 300);
    const docList = await p.evaluate(() => [...document.querySelectorAll('[data-demo="list-icon-size"] .sg-list-row')].map((row) => {
      const side = (e) => { const b = e.getBoundingClientRect(), x = +b.width.toFixed(1), y = +b.height.toFixed(1); return x === y ? x : `${x}x${y}`; };
      const rr = row.getBoundingClientRect(), lead = row.querySelector('.sg-list-item__leading');
      return { svgs: [...lead.querySelectorAll('svg')].map(side), box: side(lead),
        text: +(row.querySelector('.sg-list-item__title').getBoundingClientRect().left - rr.left).toFixed(1), sep: getComputedStyle(row, '::before').content !== 'none' ? parseFloat(getComputedStyle(row, '::before').left) : null };
    }));
    check('docs: pixel list icons at 32 px in a 32 px box, the composed one 32 and 16, separators at the text (60 px)',
      JSON.stringify(docList) === JSON.stringify([{ svgs: [32], box: 32, text: 60, sep: null }, { svgs: [32], box: 32, text: 60, sep: 60 }, { svgs: [32, 16], box: 32, text: 60, sep: 60 }]), JSON.stringify(docList));
    const docDefault = await p.evaluate(() => [...document.querySelectorAll('[data-demo="list-icon-default"] .sg-list-item__leading > svg')].map((e) => { const b = e.getBoundingClientRect(); return b.width === b.height ? +b.width.toFixed(1) : `${b.width}x${b.height}`; }));
    check('docs: the default list beside it keeps 18 px icons', JSON.stringify(docDefault) === JSON.stringify([18, 18, 18]), JSON.stringify(docDefault));
  });
});

/* ================================================================ selection components */
/* one page, in this order: each step starts where the one before left the page (a list closed with Escape, the
   refused select just chosen in, the date picker opened before) */
test('selection components', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(U('lab')); await settle(p, 700);
  const box = lab(p, 'select');
  await test.step('select: rapid clicks, its list, the arrows', async () => {
    const long = hook(box, 'combobox', 'long');
    await long.scrollIntoViewIfNeeded();
    for (let i = 0; i < 7; i++) await long.click({ delay: 0 });
    await settle(p, 700);
    check('select: 7 rapid clicks → exactly one list', (await p.getByRole('listbox').count()) === 1);
    const fit = await p.evaluate(() => { const r = document.querySelector('.sg-listbox').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth; });
    /* within the list this select opens: the first long option's label, then the active option */
    const list = await long.getAttribute('aria-controls');
    const ell = await p.evaluate((list) => { const e = document.getElementById(list).querySelector('.sg-option[data-case="item-4"] .sg-option__label'); const cs = getComputedStyle(e); return cs.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth; }, list);
    check('select: a 40-option list stays inside the window; long labels truncate', fit && ell);
    await p.keyboard.press('Home'); for (let i = 0; i < 6; i++) await p.keyboard.press('ArrowDown');
    const active = await p.evaluate((list) => document.getElementById(list).querySelector('.sg-option[data-active]')?.dataset.case, list);
    check('select: arrows skip the disabled option (item 6 is disabled)', !!active && active !== 'item-6', active);
    await p.keyboard.press('Escape'); await settle(p, 400);
  });
  await test.step('select refused, then the disabled one', async () => {
    const ref = hook(box, 'combobox', 'refused');
    await ref.click(); await hook(await listOf(p, ref), 'option', 'b').click(); await settle(p, 400);
    check('select (refused, controlled): stays on its value', (await ref.textContent()).includes(L('A', '가')));
    const dis = hook(box, 'combobox', 'disabled');
    await dis.click({ force: true }); await settle(p, 300);
    check('select (disabled): does not open', (await p.getByRole('listbox').count()) === 0 && await dis.isDisabled());
  });
  const dp = hook(box, 'button', 'this-month');
  await test.step('date picker within this month', async () => {
    await dp.click(); await settle(p, 500);
    const navOff = await p.locator('.sg-datepicker-panel .sg-calendar__nav button').evaluateAll((bs) => bs.map((x) => x.getAttribute('aria-disabled') === 'true' && !x.disabled));
    await p.keyboard.press('PageDown'); await settle(p, 300);
    const stillHere = await p.evaluate(() => document.activeElement?.getAttribute('data-date'));
    const lastDay = await p.evaluate(() => { const n = new Date(); const l = new Date(n.getFullYear(), n.getMonth() + 1, 0); return `${l.getFullYear()}-${String(l.getMonth() + 1).padStart(2, '0')}-${String(l.getDate()).padStart(2, '0')}`; });
    check('date picker (min/max = this month): month buttons unavailable, and still focusable; PageDown stops at the last allowed day, focus kept', navOff.every(Boolean) && stillHere === lastDay, `${navOff} ${stillHere} (max ${lastDay})`);
    await p.keyboard.press('Escape'); await settle(p, 300);
  });
  /* an anchor inside an inner scroll area: the panel follows that scrolling too */
  await test.step('inner scroll area', async () => {
    const area = p.locator('[data-lab="inner-scroll"]');
    await area.scrollIntoViewIfNeeded();
    const cb = area.getByRole('combobox');
    await area.evaluate((e) => { e.scrollTop = 40; }); await settle(p, 200);
    /* until the list is open and done blooming in (a gap read mid-bloom was 92 px off, #113), then still */
    await cb.click(); const opened = await p.locator('.sg-listbox').waitFor({ timeout: 3000 }).then(() => true, () => false);
    const bloomed = opened && await pw.until(p, () => { const l = document.querySelector('.sg-listbox'); return !!l && [l, ...l.querySelectorAll('*')].every((e) => e.getAnimations().every((a) => a.playState !== 'running')); }, null, { max: 3000 });
    await settle(p, 600);
    const gap = () => p.evaluate(() => { const l = document.querySelector('.sg-listbox')?.getBoundingClientRect(), a = document.querySelector('[data-lab="inner-scroll"] [role=combobox]').getBoundingClientRect(); return l ? +(l.top - a.top).toFixed(1) : null; });
    const g0 = await gap();
    /* the wheel goes to whatever is under the pointer: put it on a corner of the area the open list does not cover
       (its middle may be under the list, depending on fonts and layout) */
    const ab = await area.boundingBox(), lb = await p.locator('.sg-listbox').boundingBox();
    const inList = (x, y) => lb && x >= lb.x && x <= lb.x + lb.width && y >= lb.y && y <= lb.y + lb.height;
    const spot = [[ab.x + 6, ab.y + 6], [ab.x + ab.width - 6, ab.y + 6], [ab.x + 6, ab.y + ab.height - 6], [ab.x + ab.width - 6, ab.y + ab.height - 6]].find(([x, y]) => !inList(x, y)) ?? [ab.x + 6, ab.y + 6];
    /* until the wheel has scrolled the area (2 s at most: a loaded Firefox applied it late, and the read saw the 40 the
       case starts from), then still */
    await p.mouse.move(spot[0], spot[1]); await p.mouse.wheel(0, 60);
    const scrolled = await pw.until(p, () => document.querySelector('[data-lab="inner-scroll"]').scrollTop > 40, null, { max: 2000 }); await settle(p, 300);
    const moved = await area.evaluate((e) => e.scrollTop), g1 = await gap(), still = (await p.getByRole('listbox').count()) === 1;
    /* within a pixel: the two are placed on whole pixels each, and a scroll by a fraction can round them apart by one
       (WebKit on a CI runner, -139 → -140 rounded, #113) */
    check('inner scroll area: scrolling it keeps the select open and its list glued to the field', bloomed && scrolled && still && moved > 40 && g0 !== null && g1 !== null && Math.abs(g0 - g1) <= 1, `scrollTop ${moved}, gap ${g0} → ${g1}${bloomed ? '' : ' (the list not done opening in 3 s)'}${scrolled ? '' : ' (not scrolled 2 s after the wheel)'}`);
    await p.keyboard.press('Escape'); await settle(p, 400);
  });
  await test.step('date picker: rapid clicks', async () => {
    for (let i = 0; i < 6; i++) { await dp.click({ delay: 0 }); }
    /* until no panel is left (5 s at most: the last one's exit can outlast a quiet page on a loaded machine), then still */
    const left = await pw.until(p, () => !document.querySelector('.sg-datepicker-panel'), null, { max: 5000 }); await settle(p, 700);
    check('date picker: 6 rapid clicks → closed again, nothing left', left && (await p.locator('.sg-datepicker-panel').count()) === 0);
  });
});

/* a phone: 390 px, touch (and a mobile viewport where the engine has one) */
const phone = () => ({ hasTouch: true, isMobile: engine !== 'firefox', viewport: { width: 390, height: 844 } });
/* one page, as for the mouse: the list is left open to be measured and closed with Escape before the checkbox */
test('selection by touch', async ({ newPage }) => {
  const p = await newPage(phone());
  await p.goto(U('selection')); await settle(p, 700);
  await test.step('select', async () => {
    const cb = hook(p, 'combobox', 'travel-mode-select'); await cb.scrollIntoViewIfNeeded(); await cb.tap();
    /* the list open and done moving in, then the tap; then until it has closed (each can outlast a fixed wait on a
       busy CI runner, #113) */
    await p.getByRole('listbox').waitFor();
    await p.waitForFunction(() => { const l = document.querySelector('.sg-listbox'); return !!l && [l, ...l.querySelectorAll('*')].every((e) => e.getAnimations().every((a) => a.playState !== 'running')); }, null, { timeout: 5000 }).catch(() => {});
    await hook(await listOf(p, cb), 'option', 'bike').tap();
    await p.waitForFunction(() => !document.querySelector('[role="listbox"]'), null, { timeout: 5000 }).catch(() => {});
    check('touch: tap a select, tap an option', (await cb.textContent()).includes(L('Bike', '자전거')) && (await p.getByRole('listbox').count()) === 0);
    const fit = await (async () => { await cb.tap(); await settle(p, 600); return p.evaluate(() => { const r = document.querySelector('.sg-listbox').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }); })();
    check('touch (390 px): the list fits the phone screen', fit);
    await p.keyboard.press('Escape'); await settle(p, 300);
  });
  await test.step('checkbox', async () => {
    const box = hook(p, 'checkbox', 'toilet'); await box.scrollIntoViewIfNeeded(); await box.tap();
    check('touch: tap a checkbox', await box.isChecked());
  });
  await test.step('date picker', async () => {
    const dp = hook(p, 'button', 'visit'); await dp.scrollIntoViewIfNeeded(); await dp.tap();
    /* as for the list above: the panel open and done moving in, then the tap; then until it has closed (#113) */
    await p.locator('.sg-picker-sheet').waitFor({ timeout: 5000 });
    const still = await p.waitForFunction(() => { const l = document.querySelector('.sg-picker-sheet'); return !!l && [l, ...l.querySelectorAll('*')].every((e) => e.getAnimations().every((a) => a.playState !== 'running')); }, null, { timeout: 5000 }).then(() => true, () => false);
    const inView = await p.evaluate(() => { const r = document.querySelector('.sg-picker-sheet').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; });
    /* the first day that can be chosen (the fourth was missing on the month's last three days: the days before today
       cannot be chosen) */
    await p.locator('.sg-picker-sheet .sg-day:not([aria-disabled="true"]):not([data-outside])').first().tap();
    await p.waitForFunction(() => !document.querySelector('.sg-picker-sheet'), null, { timeout: 5000 }).catch(() => {});
    const shut = (await p.locator('.sg-picker-sheet').count()) === 0, shown = await dp.textContent();
    check('touch (390 px): the date sheet fits; tapping a day chooses it', still && inView && shut && /\d/.test(shown), JSON.stringify({ still, inView, shut, shown }));
  });
});

/* ================================================================ touch */
test.describe('touch', () => {
  test('switch', async ({ newPage }) => {
    const p = await newPage(phone());
    await p.goto(U('inputs')); await settle(p, 700);
    const sw = p.locator('.docs__page .sg-switch').first(); await sw.scrollIntoViewIfNeeded();
    const before = await sw.getAttribute('aria-checked'); await sw.tap(); await settle(p, 500);
    check('touch: tapping a switch toggles it', (await sw.getAttribute('aria-checked')) !== before);
  });

  test('tab', async ({ newPage }) => {
    const p = await newPage(phone());
    await p.goto(U('navigation')); await settle(p, 700);
    const t2 = p.locator('.docs__page .sg-tabbar__bar .sg-tabbar__item').nth(2); await t2.scrollIntoViewIfNeeded(); await t2.tap(); await settle(p, 700);
    check('touch: tapping a tab selects it', (await t2.getAttribute('aria-selected')) === 'true');
  });

  test('menu', async ({ newPage }) => {
    const p = await newPage(phone());
    await p.goto(U('overlays')); await settle(p, 700);
    const dir = opener(p, 'directions'); await dir.scrollIntoViewIfNeeded(); await dir.tap(); await settle(p, 600);
    const menuOpen = await p.locator('.sg-menu').count();
    await p.locator('.sg-menu__item').nth(1).tap(); await settle(p, 500);
    check('touch: a menu opens on tap and closes when an item is tapped', menuOpen === 1 && (await p.locator('.sg-menu').count()) === 0);
  });
});

/* a real touch (CDP), so Chromium only: declared there alone, so another engine neither runs nor lists it (the suite
   printed nothing for it there). One page: the sheet is opened after the context menu was closed with Escape */
if (engine === 'chromium') test.describe('touch through CDP', () => {
  test('long-press, then a sheet swiped down', async ({ newPage }) => {
    const p = await newPage(phone());
    await p.goto(U('overlays')); await settle(p, 700);
    const cdp = await p.context().newCDPSession(p);
    await test.step('long-press', async () => {
      /* a real touch long-press (CDP): the context menu opens, and the click that follows the lift does not fire */
      const ph = opener(p, 'photo'); await ph.scrollIntoViewIfNeeded(); const r = await ph.boundingBox();
      const pt = [{ x: r.x + r.width / 2, y: r.y + r.height / 2 }];
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }); await p.waitForTimeout(600);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(p, 500);
      check('touch: long-press opens the context menu', (await p.locator('.sg-menu').count()) === 1 && (await p.locator('.sg-lift').count()) === 1);
      await p.keyboard.press('Escape'); await settle(p, 400);
    });
    await test.step('sheet swiped down', async () => {
      /* swipe a sheet down with a finger */
      await opener(p, 'edit-place').tap(); await settle(p, 800);
      const g = await p.locator('.sg-sheet__grabber').boundingBox();
      const x = g.x + g.width / 2;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y: g.y + 8 }] });
      for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: g.y + 8 + i * 50 }] }); await p.waitForTimeout(16); }
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await settle(p, 700);
      check('touch: swiping the sheet down dismisses it', (await p.locator('.sg-sheet').count()) === 0);
    });
  });
});

/* ================================================================ edge panels turned round mid-motion (#106) */
/* On a phone, a sheet, a drawer or an action sheet re-opened while its exit still moves it out turns round from
   where it is, the same element, and ends open on screen and opaque: the exit held its end state, so once the
   entrance let go the open panel sat offscreen again (or transparent, after reduced motion's fade). Closed
   mid-entrance, the exit leaves from where the panel is, without first jumping back to fully open. Each case holds
   the motion as the first press starts it (its animations paused, set part way: no frame is waited for, as a
   stalled runner may draw none while a short fade runs), presses again, and once React has handled the press (a microtask), before any frame, reads where the new motion
   starts: the held motions are cancelled and a new one, not yet drawn, starts exactly where they were held. Read
   in the press's own task, a frame held after the press (64-71 ms after every click on a CI runner's WebKit, #113)
   cannot run the turn on unseen; held, the old motion cannot move on while React renders (WebKit's animation clock
   runs on within a task). The three panels on one page, each closed with Escape before the next; again with reduced
   motion. */
test.describe('edge panels turned round mid-motion', () => {
  for (const reduced of [false, true]) {
    const tag = reduced ? ' (reduced motion)' : '';
    test(`sheet, action sheet, drawer${tag}`, async ({ newPage }) => {
      const p = await newPage({ viewport: { width: 390, height: 844 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
      await p.goto(U('overlays')); await settle(p, 700);
      for (const [name, opens, panelSel] of [['sheet', 'edit-place', '.sg-sheet'], ['action sheet', 'share-options', '.sg-actionsheet'], ['drawer', 'open-filters', '.sg-drawer']]) await test.step(name, async () => {
        await opener(p, opens).scrollIntoViewIfNeeded();
        /* this case's values, handed to the page as data (the code below takes none in its text) */
        await p.evaluate((v) => { window.__edgeCase = v; }, { opener: opens, panelSel, prop: reduced ? 'opacity' : 'transform' });
        /* in the page: the opener (clicked from the page, as the scrim covers it while open), a frame, the panel's box */
        const page = `const btn = () => document.querySelector('.docs__page button[data-case="' + window.__edgeCase.opener + '"]');
          const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
          const panel = () => document.querySelector(window.__edgeCase.panelSel);
          const box = (el) => { const r = el.getBoundingClientRect(); return { top: r.top, left: r.left, opacity: +getComputedStyle(el).opacity, transform: getComputedStyle(el).transform, inline: el.style.transform }; };
          const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
          /* moves(a): an animation of the panel's place (its opacity, under reduced motion); live(el): those running.
             hold(el): the panel's motions paused where they are now (pinned to their current time, as a
             pause waits for the next frame); the motions held. After a press, handled(): React's render and effects
             (queued as a microtask) have run, no frame yet. handedOver(el, held): a held motion of the panel's place was
             cancelled, as all of them were, and a new one, not yet drawn, has started: what is read now is its start */
          const moves = (a) => a.effect?.getKeyframes?.().some((k) => window.__edgeCase.prop in k);
          const live = (el) => el.getAnimations().filter((a) => moves(a) && a.playState === 'running');
          const hold = (el) => { const held = el.getAnimations(); for (const a of held) { const t = a.currentTime; a.pause(); a.currentTime = t; } return held; };
          const handled = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
          const handedOver = (el, held) => held.some(moves) && held.filter(moves).every((a) => a.playState === 'idle') && el.getAnimations().some((a) => !held.includes(a) && a.pending && moves(a));
          /* after a close: the next frames, the panel's box while it is there (null once it has gone) */
          /* part(el, first, want): the panel's motions held part way without waiting for a frame. The press starts them
             in its own task (pending, not yet drawn; should one start a frame later, it is waited for); they are paused
             and set to a point where want(box) holds: \`first\` of the way, then every 5 % from the start. Each case
             holds at its own point, so a turn that starts from a fixed place, not from where the motion was, fails one.
             null when no motion of the panel's place started, false when no point will do (the motions are let go) */
          const part = async (el, first, want) => {
            for (let i = 0; i < 30 && el?.isConnected && !live(el).length; i++) await frame();
            if (!el?.isConnected || !live(el).length) return null;
            const held = hold(el);
            for (const f of [first, ...Array.from({ length: 19 }, (_, i) => (i + 1) / 20)]) {
              for (const a of held.filter(moves)) a.currentTime = (a.effect.getTiming().delay || 0) + a.effect.getComputedTiming().activeDuration * f;
              if (want(box(el))) return held;
            }
            for (const a of held) a.play();
            return false;
          };
          const after = async (el, n) => { const out = []; for (let i = 0; i < n; i++) { await frame(); out.push(el.isConnected ? box(el) : null); } return out; };`;
        const run = (body) => p.evaluate(`(async () => { ${page} ${body} })()`);
        /* re-opened, the panel's spring is drawn frame by frame, and a stalled runner (WebKit on a CI runner, #113) draws
           none for 3 s and more: wait, frame by frame and up to 10 s, for the panel to have no motion of its own left
           (none running, about to start, or held: a held exit should have been cancelled by the press), then for the page
           to be still. Whether it came to rest is part of the check: '' when it did, else what never ended */
        const restOpen = async () => {
          const ended = await pw.until(p, (sel) => { const el = document.querySelector(sel); return !el || !el.getAnimations().some((a) => a.pending || a.playState === 'running' || a.playState === 'paused'); }, panelSel, { max: 10000 });
          const still = await settle(p);
          return !ended ? 'the panel still moving, or held, after 10 s' : !still ? 'the page never settled' : '';
        };
        await run('btn().click();'); await settle(p, 900);
        const rest = await run('return box(panel());');
        const away = (a) => Math.abs(a.top - rest.top) + Math.abs(a.left - rest.left);
        /* the new motion starts where the old one was held: within 1 px each way, or 0.01 of opacity */
        const same = (a, b) => (reduced ? Math.abs(a.opacity - b.opacity) <= 0.01 : Math.abs(a.top - b.top) <= 1 && Math.abs(a.left - b.left) <= 1);

        await test.step('re-opened mid-exit', async () => {
          /* re-opened mid-exit: the exit held part way out (60 px, or between 0.05 and 0.7 opacity), then the opener. The
             exit is held as the Escape starts it, not looked for frame by frame: reduced motion's fade is 110 ms, and a CI
             runner's WebKit can draw no frame for longer than that (#113), so a frame part way may never come */
          const turn = await run(`const el = panel(), r0 = box(el); esc(); await handled();
            const held = await part(el, 0.35, (b) => ${reduced} ? b.opacity > 0.05 && b.opacity < 0.7 : Math.abs(b.top - r0.top) + Math.abs(b.left - r0.left) > 60);
            if (!held) return { missed: held === null ? 'no exit started' : 'no point of the exit part way' };
            const at = box(el);
            btn().click(); await handled(); const s0 = box(el), handed = handedOver(el, held), path = [];
            for (let i = 0; i < 10; i++) { await frame(); path.push(box(el)); }
            return { at, s0, handed, path, same: panel() === el };`);
          const unrested = await restOpen();
          const back = await run('const el = panel(); return el && box(el);');
          /* it starts where it was (not back offscreen, not at rest at once), and the ten frames after go its way: never
             further out than the spring's carry past where it turned, and nearer rest (or more opaque) by the tenth */
          const last = turn.path?.at(-1);
          const handoff = turn.at && turn.same && turn.handed && same(turn.s0, turn.at) && (reduced
            ? last.opacity > turn.s0.opacity
            : Math.max(...turn.path.map(away)) <= away(turn.s0) * 1.3 + 2 && away(last) < away(turn.s0));
          const rests = !unrested && back && Math.abs(back.top - rest.top) <= 1 && Math.abs(back.left - rest.left) <= 1 && back.opacity === 1 && back.transform === 'none' && !back.inline;
          const show = (b) => b && +(reduced ? b.opacity : away(b)).toFixed(2);
          check(`${name}: re-opened mid-exit it turns round from where it is and ends open${tag}`, handoff && rests,
            JSON.stringify(turn.missed ? { missed: turn.missed, back } : { at: show(turn.at), start: show(turn.s0), handed: turn.handed, path: turn.path?.map(show), same: turn.same, back, ...(unrested && { unrested }) }));
          if (back) { await p.keyboard.press('Escape'); await settle(p, 900); }
        });
        if (reduced) {
          await test.step('closed mid-fade-in', async () => {
            /* closed mid-fade-in: the fade out goes on from the opacity it had reached, not from full */
            /* the fade in is held part way as the press starts it (140 ms: a stalled runner may draw none of it) */
            const fadeCut = await run(`btn().click(); await handled();
              const el = panel(), held = await part(el, 0.6, (b) => b.opacity > 0.02 && b.opacity < 0.97);
              if (!held) return { at: null, missed: held === null ? 'no fade started' : 'no point of the fade part way' };
              const at = +getComputedStyle(el).opacity; esc(); await handled();
              const l0 = +getComputedStyle(el).opacity, handed = handedOver(el, held), same = panel() === el;
              return { at, l0, handed, same, next: (await after(el, 10)).map((b) => b && b.opacity) };`);
            /* and it goes on fading: fainter within ten frames, or gone */
            const fadeNext = fadeCut.next?.at(-1);
            check(`${name}: closed mid-fade-in it fades out from where it was${tag}`, fadeCut.at !== null && fadeCut.same && fadeCut.handed && Math.abs(fadeCut.l0 - fadeCut.at) <= 0.01 && (fadeNext == null || fadeNext < fadeCut.l0), JSON.stringify(fadeCut));
            await settle(p, 900);
          });
          /* swiped away with reduced motion (the sheet still takes the swipe): it fades where it was let go, not back
             at rest under the finger */
          if (name !== 'sheet') return;
          await test.step('swiped away with reduced motion', async () => {
            await run('btn().click();'); await settle(p, 900);
            const g = await p.locator('.sg-sheet__grabber').boundingBox();
            const x0 = g.x + g.width / 2, y0 = g.y + 8;
            await p.mouse.move(x0, y0); await p.mouse.down();
            for (let i = 1; i <= 8; i++) { await p.mouse.move(x0, y0 + i * 40); await p.waitForTimeout(16); }
            await p.mouse.up();
            /* frame by frame until the fade has begun (the release reaches the exit through a render and an effect, a frame
               or two later on a slow runner): it begins where it was let go, and no frame before it is back near rest */
            const fading = await run(`const seen = [];
              for (let i = 0; i < 20; i++) { await frame(); const el = panel(); if (!el) break; const b = box(el); seen.push(b); if (b.opacity < 1) break; }
              return seen;`);
            const fadeAt = fading.find((b) => b.opacity < 1), before = fading.slice(0, fading.indexOf(fadeAt));
            check('sheet: swiped away with reduced motion, it fades where it was let go', fadeAt && away(fadeAt) > 200 && before.every((b) => away(b) > 50),
              JSON.stringify({ frames: fading.length, away: fadeAt && away(fadeAt), opacity: fadeAt?.opacity, before: before.map((b) => Math.round(away(b))) }));
            await settle(p, 900);
          });
          return;
        }

        await test.step('closed mid-entrance', async () => {
          /* closed mid-entrance: the exit starts where the entrance had come, not back at rest */
          /* the entrance held part way in (more than 40 px from rest) as the press starts it; then it goes on out: further
             from rest within ten frames, or gone */
          const cut = await run(`const d = (b) => Math.abs(b.top - ${rest.top}) + Math.abs(b.left - ${rest.left});
            btn().click(); await handled();
            const el = panel(), held = await part(el, 0.3, (b) => d(b) > 40);
            if (!held) return { missed: held === null ? 'no entrance started' : 'no point of the entrance part way' };
            const at = box(el); esc(); await handled();
            const l0 = panel() && box(panel()), handed = handedOver(el, held), same = panel() === el;
            return { at, l0, handed, same, next: await after(el, 10) };`);
          const cutNext = cut.next?.at(-1);
          check(`${name}: closed mid-entrance it leaves from where it is`, !cut.missed && cut.same && cut.handed && cut.l0 && away(cut.at) > 40 && same(cut.l0, cut.at) && (cutNext == null || away(cutNext) > away(cut.l0)),
            JSON.stringify(cut.missed ? { missed: cut.missed } : { entering: +away(cut.at).toFixed(2), leaving: cut.l0 && +away(cut.l0).toFixed(2), next: cut.next.map((b) => b && Math.round(away(b))), handed: cut.handed, same: cut.same }));
          await settle(p, 900);
        });

        /* swiped away (a mouse drag: the sheet by its grabber, the drawer sideways) and re-opened as it leaves: the
           drag's last transform, left inline for the exit to start from, does not hold the panel part way. The exit is
           caught as it is made: from just before the release, each animation made on the panel is paused as it starts
           (Element.animate), so a runner that stops drawing (WebKit on a CI runner, #113) cannot run it to its end
           before the press, as it could while Playwright went back and forth. It is then set 30 % of the way and the
           panel re-opened. No exit made on the panel within 30 frames (3 s at most) of the release fails, as does a panel that never
           left its rest */
        const grabber = name === 'sheet' ? '.sg-sheet__grabber' : name === 'drawer' ? '.sg-drawer__header' : null;
        if (!grabber) return;
        await test.step('swiped away and re-opened as it leaves', async () => {
          await run('btn().click();'); await settle(p, 900);
          await run('panel().dataset.probe = "1";');
          const g = await p.locator(grabber).boundingBox();
          const x0 = g.x + g.width / 2, y0 = g.y + Math.min(8, g.height / 2);
          await p.mouse.move(x0, y0); await p.mouse.down();
          /* within the viewport: Playwright's Firefox reports a pointer moved past it at the wrong place */
          for (let i = 1; i <= 8; i++) { await p.mouse.move(name === 'sheet' ? x0 : x0 + i * 20, name === 'sheet' ? y0 + i * 40 : y0); await p.waitForTimeout(16); }   // fixed: the drag's rhythm, part of the gesture
          /* the exit: an animation of this panel's place (not a part's) that ends away from rest, made once it is closing
             (inert, #369); a snap back to rest is not it */
          await run(`const made = window.__sgMade = [], own = Element.prototype.animate, el = panel(); window.__sgOwn = own;
            Element.prototype.animate = function (...args) { const a = own.apply(this, args); if (this === el) { a.pause(); made.push(a); } return a; };`);
          let going;
          try {
            await p.mouse.up();
            going = await run(`const made = window.__sgMade, t0 = performance.now(), el = panel();
              const exits = () => made.filter((a) => moves(a) && el?.closest('[inert]') && !['none', ''].includes(a.effect.getKeyframes().at(-1).transform ?? 'none'));
              try { for (let i = 0; i < 30 && el?.isConnected && !exits().length && performance.now() - t0 < 3000; i++) await Promise.race([frame(), new Promise((r) => setTimeout(r, 200))]); } finally { Element.prototype.animate = window.__sgOwn; }
              if (!el?.isConnected) return { missed: 'gone' };
              const exit = exits();
              if (!exit.length) { for (const a of made) a.play(); return { missed: 'no exit', ...box(el) }; }
              for (const a of exit) a.currentTime = (a.effect.getTiming().delay || 0) + a.effect.getComputedTiming().activeDuration * 0.3;
              const b = box(el), anims = exit.map((a) => [a.playState, +(a.effect.getComputedTiming().progress ?? -1).toFixed(2)]);
              hold(el); btn().click(); return { ...b, anims };`);
          } finally {
            await run('if (window.__sgOwn) Element.prototype.animate = window.__sgOwn;').catch(() => {});
          }
          if (going.missed === 'no exit' && away(going) <= 40) going = { ...going, missed: null, stayed: true };
          const swipeRest = going.missed ? '' : await restOpen();
          const swiped = going.missed ? null : await run('return { ...box(panel()), probe: panel().dataset.probe };');
          check(`${name}: swiped away and re-opened as it leaves, it ends open where it rests`,
            !going.missed && !going.stayed && !swipeRest && away(going) > 100 && swiped.probe === '1' && Math.abs(swiped.top - rest.top) <= 1 && Math.abs(swiped.left - rest.left) <= 1 && swiped.transform === 'none' && !swiped.inline,
            JSON.stringify(going.stayed ? { stayed: 'no exit started after the release', going: away(going) } : going.missed ? { missed: `${going.missed} after the release`, going: going.top == null ? null : away(going) } : { going: away(going), anims: going.anims, swiped, ...(swipeRest && { unrested: swipeRest }) }));
          await p.keyboard.press('Escape'); await settle(p, 900);
        });
      });
    });
  }

  /* a sheet closed wide (folding into its bloom) and re-opened on a phone before that ends: the bloom is not left
     holding the panel transparent (#106) */
  test('sheet re-opened on a phone mid-fold', async ({ newPage }) => {
    const p = await newPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(U('overlays')); await settle(p, 700);
    const edit = opener(p, 'edit-place');
    await edit.scrollIntoViewIfNeeded(); await edit.click(); await settle(p, 900);
    await p.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    await p.waitForTimeout(40);
    await p.setViewportSize({ width: 390, height: 844 });
    await p.evaluate(() => document.querySelector('.docs__page button[data-case="edit-place"]').click());
    await settle(p, 1200);
    const s = await p.evaluate(() => { const el = document.querySelector('.sg-sheet'); if (!el) return null; const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return { top: Math.round(r.top), bottom: Math.round(r.bottom), opacity: +cs.opacity, transform: cs.transform }; });
    check('sheet: closed wide and re-opened on a phone mid-fold, it ends open and opaque', s && s.opacity === 1 && s.transform === 'none' && s.bottom <= 844 && s.top > 0, JSON.stringify(s));
  });
});

/* ================================================================ keyboard only */
test.describe('keyboard only', () => {
  test('Tab and focus rings', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('inputs')); await settle(p, 700);
    await p.locator('.docs__page h1').click();
    const seen = new Map();
    /* Safari's default: Tab skips buttons, Option+Tab reaches everything */
    const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
    for (let i = 0; i < 40; i++) {
      await p.keyboard.press(TAB);
      const info = await p.evaluate(() => {
        const e = document.activeElement; if (!e || e === document.body) return null;
        const cs = getComputedStyle(e);
        const host = e.closest('.sg-field__control') ?? e;
        const hs = getComputedStyle(host);
        /* the mark may sit on the part that shows the value: the slider's thumb */
        const part = e.querySelector(':scope > .sg-slider__thumb, :scope .sg-slider__thumb'), ps = part ? getComputedStyle(part) : null;
        const outlined = (x) => x && x.outlineStyle !== 'none' && parseFloat(x.outlineWidth) > 0;
        const ring = outlined(cs) || outlined(ps) || outlined(hs) || cs.boxShadow !== 'none' || hs.boxShadow !== 'none';
        return { kind: e.getAttribute('role') || e.tagName.toLowerCase(), cls: (e.className || '').toString().split(' ')[0], ring, inPage: !!e.closest('.docs__page') };
      });
      if (info?.inPage) seen.set(`${info.kind}/${info.cls}`, info.ring);
    }
    const missing = [...seen].filter(([, r]) => !r).map(([k]) => k);
    check('keyboard: Tab reaches the page controls and each shows a focus ring', seen.size >= 6 && missing.length === 0, `kinds ${[...seen.keys()].join(', ')}${missing.length ? ' · no ring: ' + missing.join(', ') : ''}`);
  });

  test('Space and Enter on a switch', async ({ newPage }) => {
    const p = await newPage();
    await p.goto(U('inputs')); await settle(p, 700);
    const sw = p.locator('.docs__page .sg-switch').first(); await sw.focus(); const s0 = await sw.getAttribute('aria-checked');
    await p.keyboard.press('Space'); await settle(p, 300); const s1 = await sw.getAttribute('aria-checked');
    await p.keyboard.press('Enter'); await settle(p, 300); const s2 = await sw.getAttribute('aria-checked');
    check('keyboard: Space and Enter toggle a switch', s1 !== s0 && s2 === s0);
  });
});

/* ================================================================ classic scrollbars: nothing jumps when the page lock comes and goes */
/* one test: the four checks share the browser launched with visible scrollbars */
test('classic scrollbars', async () => {
  /* headless browsers hide scrollbars by default; a visible 15 px scrollbar is what exposes the jump */
  const sb = await launchDrawn();
  try {
    const p = await sb.newPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(U('overlays')); await p.waitForTimeout(700);
    const width = await p.evaluate(() => innerWidth - document.documentElement.clientWidth);
    if (!width) skip('classic scrollbars', `${engine} headless shows no scrollbar here`);
    /* centre of the panel in every frame while it closes */
    /* [centre while open, …centres in every frame while it closes] */
    const closing = (sel) => p.evaluate((sel) => new Promise((res) => {
      const o = document.querySelector(sel).getBoundingClientRect();
      const out = [o.left + o.width / 2]; const t0 = performance.now();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      const f = () => { const el = document.querySelector(sel); if (el && +getComputedStyle(el).opacity > 0.02) { const r = el.getBoundingClientRect(); out.push(r.left + r.width / 2); } if (performance.now() - t0 < 500) requestAnimationFrame(f); else res(out); };
      requestAnimationFrame(f);
    }), sel);
    const pageX = () => p.evaluate(() => document.querySelector('.docs__page h1, .docs__page header').getBoundingClientRect().left);
    for (const [name, open, sel] of [
      ['sheet (dialog on wide screens)', () => opener(p, 'edit-place').click(), '.sg-sheet'],
      ['dialog', () => opener(p, 'delete-place').click(), '[role=alertdialog]'],
    ]) {
      await test.step(name, async () => {
        const x0 = await pageX();
        await open(); await p.waitForTimeout(800);
        const x1 = await pageX();
        const xs = await closing(sel); await p.waitForTimeout(500);
        const spread = Math.max(...xs.map((x) => Math.abs(x - xs[0])));
        check(`classic ${width} px scrollbar — ${name}: the page behind does not shift when it opens, and the panel does not slide sideways while it closes`, Math.abs(x1 - x0) < 0.5 && xs.length >= 4 && spread < 0.5, `page ${x0.toFixed(1)} → ${x1.toFixed(1)}, panel centre moves up to ${spread.toFixed(1)} px from where it was open (${xs.length - 1} frames)`);
      });
    }
    /* what is fixed to the window (#600): the body's padding holds the page, not these; they add the scrollbar's
       width to their right inset while it is hidden (--sg-scroll-lock-gap), the toasts by themselves and the docs'
       header by its own rule. In every frame from before a dialog opens until after it has closed: the header's and
       the toast's edges are where they were, and the gap and the scrollbar together are one scrollbar's width (the
       gap is there exactly while the scrollbar is not). Open, the scrim covers the whole window */
    await test.step('fixed to the window', async () => {
      await p.locator('[data-demo="context-menu-toast"] [data-case="error-toast"]').click(); await p.waitForTimeout(600);
      const lock = () => p.evaluate(() => [parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sg-scroll-lock-gap')) || 0, innerWidth - document.documentElement.clientWidth]);
      const closed = await lock();
      await p.evaluate(() => {
        const edges = () => ['.site-head__bar', '.sg-toast'].flatMap((s) => { const q = document.querySelector(s).getBoundingClientRect(); return [q.left, q.right]; });
        const at = edges(), w = window.__lock = { worst: 0, frames: 0, sums: new Set(), gaps: new Set(), on: true };
        const f = () => { if (!w.on) return; w.frames++; edges().forEach((x, i) => { w.worst = Math.max(w.worst, Math.abs(x - at[i])); });
          const gap = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--sg-scroll-lock-gap')) || 0; w.gaps.add(gap); w.sums.add(gap + innerWidth - document.documentElement.clientWidth);
          requestAnimationFrame(f); };
        requestAnimationFrame(f);
      });
      await opener(p, 'delete-place').click(); await p.waitForTimeout(900);
      const scrim = await p.evaluate(() => { const q = document.querySelector('.sg-scrim')?.getBoundingClientRect(); return q ? [q.left, q.right, innerWidth] : null; });
      const open = await lock();
      await p.keyboard.press('Escape'); await p.waitForTimeout(1000);
      const after = await lock();
      const seen = await p.evaluate(() => { const w = window.__lock; w.on = false; return { worst: w.worst, frames: w.frames, sums: [...w.sums], gaps: [...w.gaps].sort((a, b) => a - b) }; });
      check(`classic ${width} px scrollbar — a dialog opens and closes: the fixed header and a toast stay where they are in every frame, the gap is the scrollbar's width exactly while the scrollbar is hidden, and the scrim covers the window`,
        seen.worst < 0.5 && seen.frames >= 20 && seen.sums.length === 1 && seen.sums[0] === width && seen.gaps.join() === `0,${width}` && `${closed}` === `0,${width}` && `${open}` === `${width},0` && `${after}` === `0,${width}` && !!scrim && scrim[0] === 0 && scrim[1] === scrim[2],
        JSON.stringify({ seen, closed, open, after, scrim }));
    });
    await test.step('media viewer', async () => {
      await p.goto(U('display')); await p.waitForTimeout(700);
      await p.locator('[data-demo=media] button').nth(0).scrollIntoViewIfNeeded(); await p.locator('[data-demo=media] button').nth(0).click(); await p.waitForTimeout(800);
      const cx = await p.evaluate(() => new Promise((res) => { const out = [document.querySelector('.sg-media__stage').getBoundingClientRect().width]; const t0 = performance.now(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        const f = () => { const s = document.querySelector('.sg-media__stage'); if (s) out.push(s.getBoundingClientRect().width); if (performance.now() - t0 < 400) requestAnimationFrame(f); else res(out); }; requestAnimationFrame(f); }));
      check(`classic scrollbar — media viewer: its stage keeps its width while it closes`, new Set(cx.map((w) => Math.round(w))).size <= 1, [...new Set(cx.map((w) => Math.round(w)))].join(', '));
      check('classic scrollbar: afterwards the page scrolls again and its scrollbar is back', await p.evaluate(() => getComputedStyle(document.body).overflow !== 'hidden' && innerWidth - document.documentElement.clientWidth > 0));
    });
  } finally { await sb.close(); }
});

/* ================================================================ a pushed page with a large title (#600) */
/* A push moves the focus to the new page's title, the span in the bar's heading. On a page with a large title that
   heading is see-through at the top, so the ring is drawn round the large title while it is the one in view, whole
   (the titles clip their text), and round the small one once the page has scrolled past the hand-over. What has the
   focus, and so what is read, is the heading either way. */
test('large title pushed', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(U('lab')); await settle(p, 700);
  const box = lab(p, 'nav-large');
  await box.scrollIntoViewIfNeeded(); await settle(p, 300);
  await hook(box, 'button', 'walks-row').focus();
  await p.keyboard.press('Enter');
  /* up to 10 s for the push to end (a stalled runner): a page that is not there by then is reported, not read */
  const moved = await pw.until(p, () => { const s = document.querySelector('[data-lab="nav-large"] .sg-nav'); return !!s?.querySelector('[data-case="walks-page"]') && !s.hasAttribute('data-moving'); }, null, { max: 10000 });
  if (!moved) { check('large title pushed: the pushed page is there and at rest', false, 'not within 10 s'); return; }
  const read = async () => ({ still: await settle(p, 400), ...await box.evaluate((b) => {
    const page = b.querySelector('[data-case="walks-page"]'), bar = page.querySelector('.sg-appbar'), small = bar.querySelector('.sg-appbar__title > [data-sg-nav-title]'), large = bar.parentElement.querySelector(':scope > .sg-appbar__large'), copy = large?.querySelector('[data-sg-nav-copy]');
    if (!small || !large || !copy) return { parts: false };
    /* a ring that is drawn: its width, 0 when there is none or it has no colour to show */
    const alpha = (c) => { const m = /rgba?\(([^)]+)\)/.exec(c)?.[1].split(/[,/\s]+/).filter(Boolean); return !m ? 1 : m.length > 3 ? parseFloat(m[3]) : 1; };
    const ring = (e) => { const cs = getComputedStyle(e); return cs.outlineStyle === 'none' || alpha(cs.outlineColor) === 0 ? 0 : parseFloat(cs.outlineWidth); }, out = (e) => { const cs = getComputedStyle(e); return (cs.outlineStyle === 'none' ? 0 : parseFloat(cs.outlineWidth)) + parseFloat(cs.outlineOffset); };
    /* how opaque an element is drawn within the page: its own opacity and that of all it is in */
    const seen = (e) => { let o = 1; for (; e && e !== page; e = e.parentElement) o *= +getComputedStyle(e).opacity; return +o.toFixed(3); };
    const sc = page.closest('.sg-nav__scroll'), box = (e) => e.getBoundingClientRect();
    const c = box(copy), s = box(small);
    /* how much of a ring is cut off: by the box that clips the title, by the page, and by the stack's own scroller
       and frame, which are what the reader sees through */
    const cut = (r, o, clip) => Math.max(0, clip.left - (r.left - o), (r.right + o) - clip.right, clip.top - (r.top - o), (r.bottom + o) - clip.bottom);
    const cuts = (r, o, own) => +Math.max(...[own, page, sc, b.querySelector('.sg-nav')].map((e) => cut(r, o, box(e)))).toFixed(1);
    return { parts: true, at: sc.scrollTop, focus: document.activeElement === small && small.matches(':focus-visible'), heading: /^H[1-6]$/.test(small.parentElement.tagName), shown: bar.hasAttribute('data-large-shown'), small: ring(small), large: ring(copy),
      largeOpacity: seen(copy.firstElementChild), smallOpacity: seen(small.firstElementChild), ringOpacity: seen(bar.hasAttribute('data-large-shown') ? copy : small), p: +bar.style.getPropertyValue('--_p'), cutShort: [copy, small].map((e) => e.firstElementChild).every((e) => e.scrollWidth > e.clientWidth && getComputedStyle(e).textOverflow === 'ellipsis'), hidden: copy.closest('[aria-hidden="true"]') !== null && !copy.hasAttribute('tabindex'),
      cutLarge: cuts(c, out(copy), large), cutSmall: cuts(s, out(small), small.parentElement) };
  }) });
  const top = await read();
  check('large title pushed: the focus is on the new page\'s heading; at the top its ring is drawn round the large title, whole, and not round the small one the bar does not show',
    top.parts && top.still && top.at === 0 && top.focus && top.heading && top.shown && top.small === 0 && top.large >= 2 && top.largeOpacity === 1 && top.smallOpacity === 0 && top.cutLarge === 0 && top.hidden, JSON.stringify(top));
  /* scrolled past the hand-over: the bar holds the title, and the ring with it */
  const scroll = (y) => box.evaluate((b, y) => { const sc = b.querySelector('[data-case="walks-page"]').closest('.sg-nav__scroll'); sc.scrollTop = y; return sc.scrollTop; }, y);
  const went = await scroll(240);
  const past = await read();
  check('large title pushed: scrolled past the large title, the ring is round the small title in the bar, whole', went > 100 && past.still && past.focus && !past.shown && past.small >= 2 && past.large === 0 && past.smallOpacity === 1 && past.cutSmall === 0, JSON.stringify({ went, ...past }));
  await scroll(0);
  const again = await read();
  check('large title pushed: back at the top, the ring is round the large title again, whole', again.still && again.at === 0 && again.focus && again.shown && again.small === 0 && again.large >= 2 && again.largeOpacity === 1 && again.cutLarge === 0, JSON.stringify(again));
  /* on the way (#605): the words fade as they did, 1 - 1.6 p and (p - 0.45) / 0.55, and the ring round them does not */
  const way = [];
  for (let y = 20; y <= 44; y += 4) { await scroll(y); way.push(await read()); }
  const fades = (w) => Math.abs(w.largeOpacity - Math.min(1, Math.max(0, 1 - w.p * 1.6))) < 0.01 && Math.abs(w.smallOpacity - Math.min(1, Math.max(0, (w.p - 0.45) / 0.55))) < 0.01;
  check('large title pushed: through the hand-over the words fade and the ring stays fully drawn round the title that shows more',
    way.some((w) => w.shown && w.largeOpacity < 0.4) && way.some((w) => !w.shown && w.smallOpacity < 0.6) && way.every((w) => w.still && w.focus && w.ringOpacity === 1 && (w.shown ? w.large >= 2 && w.small === 0 : w.small >= 2 && w.large === 0) && fades(w) && (w.shown ? w.largeOpacity >= w.smallOpacity - 0.02 : w.smallOpacity >= w.largeOpacity - 0.02)), JSON.stringify(way.map((w) => [w.p, w.shown, w.ringOpacity, w.largeOpacity, w.smallOpacity])));
  /* a title cut with an ellipsis: the ring is whole round what shows */
  await box.evaluate((b) => { for (const e of b.querySelectorAll('[data-case="walks-page"] :is([data-sg-nav-title], [data-sg-nav-copy]) > span')) e.textContent = 'Autumn walks along the river and through the old town'; });
  await scroll(0); const longTop = await read(); await scroll(240); const longPast = await read();
  check('large title pushed: a title too long for its room has a whole ring round what shows, large and small', longTop.cutShort && longPast.cutShort && longTop.shown && longTop.large >= 2 && longTop.cutLarge === 0 && !longPast.shown && longPast.small >= 2 && longPast.cutSmall === 0, JSON.stringify({ short: [longTop.cutShort, longPast.cutShort], top: longTop.cutLarge, past: longPast.cutSmall }));
});

/* ================================================================ 320 px reflow (≈ 400 % zoom) */
/* #922: where an action sheet stands at each width, and the window taken across 900 px */
test('action sheet by width', async ({ newPage }) => {
  const at = async (width, name, sel) => {
    const p = await newPage({ viewport: { width, height: 800 } }); await p.goto(U('overlays')); await settle(p);
    await opener(p, name).click(); const panel = p.locator(sel); await panel.waitFor(); await settle(p);
    return { p, panel, box: await panel.boundingBox() };
  };
  const mid = (b, w) => Math.abs(b.x + b.width / 2 - w / 2) < 1;
  for (const [w, centred] of [[390, false], [899, false], [900, true], [1440, true]]) {
    const { p, panel, box: b } = await at(w, 'share-options', '.sg-actionsheet');
    const ok = (x, width, c) => mid(x, width) && (c ? Math.abs(x.y + x.height / 2 - 400) < 1 : Math.abs(x.y + x.height - 788) < 1);
    check(`action sheet at ${w}: ${centred ? 'in the centre' : '12 px from the bottom'}`, ok(b, w, centred), JSON.stringify(b));
    if (w === 899 || w === 900) {
      await p.setViewportSize({ width: 1799 - w, height: 800 }); await settle(p);
      const c = await panel.boundingBox();
      check(`open at ${w} and taken to ${1799 - w}: where that width has it`, ok(c, 1799 - w, !centred), JSON.stringify(c));
      await p.keyboard.press('Escape'); await panel.waitFor({ state: 'detached' });
      check(`and closed there: nothing is left over the page`, await pw.until(p, () => ![...document.querySelectorAll('.sg-portal')].some((x) => !x.querySelector('.sg-toaster')) && document.body.style.overflow !== 'hidden', null, { max: 3000 }));
    }
  }
});

/* #922: closed, and the window taken across 900 px while it is on its way out: it has left the screen, or faded, by the
   time it goes */
for (const [name, opens, sel] of [['action sheet', 'share-options', '.sg-actionsheet'], ['sheet', 'edit-place', '.sg-sheet']]) test(`${name} closed across 900 px`, async ({ newPage }) => {
  /* closed before the width changes, or after it, while still opening */
  for (const [from, to, first] of [[899, 900, 'close'], [900, 899, 'close'], [899, 900, 'widen']]) {
    const p = await newPage({ viewport: { width: from, height: 800 } }); await p.goto(U('overlays')); await settle(p);
    if (first === 'close') { await opener(p, opens).click(); await p.locator(sel).waitFor(); await settle(p); }
    /* the exit (or the entrance) held part way, until the window has its new width */
    await p.evaluate(async ([opens, sel, first]) => {
      const handled = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
      const close = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      if (first === 'close') close(); else document.querySelector(`.docs__page button[data-case="${opens}"]`).click();
      await handled();
      const el = document.querySelector(sel), log = (window.__out = []);
      for (const a of el.getAnimations()) { a.pause(); a.currentTime = first === 'close' ? a.effect.getComputedTiming().activeDuration * 0.7 : 60; }
      if (first === 'widen') matchMedia('(min-width: 900px)').addEventListener('change', close, { once: true });
      const see = () => { if (!el.isConnected) return log.push('gone'); const r = el.getBoundingClientRect(); log.push({ top: Math.round(r.top), o: +(+getComputedStyle(el).opacity).toFixed(2) }); requestAnimationFrame(see); };
      see();
    }, [opens, sel, first]);
    await p.setViewportSize({ width: to, height: 800 });
    const gone = await pw.until(p, () => window.__out.at(-1) === 'gone', null, { max: 5000 });
    const out = await p.evaluate(() => window.__out.filter((x) => x !== 'gone')), last = out.slice(-8), end = last.at(-1);
    check(`${first === 'close' ? 'closing' : 'opening'} at ${from}, taken to ${to}: it goes, out of sight`, gone && !!end && (end.top > 640 || end.o < 0.5), JSON.stringify(last));
    /* in the centre it fades where it stands (its top, as it ends), not back up from the slide */
    if (to === 900) check('and not back up from the slide it had begun', last.filter((x) => x.o < 1).every((x) => Math.abs(x.top - end.top) < 14), JSON.stringify(last));
  }
});

/* #922, #929: in the centre a panel grows in place, and a motion turned round part way goes on from where it was */
for (const [name, opens, sel] of [['action sheet', 'share-options', '.sg-actionsheet'], ['sheet', 'edit-place', '.sg-sheet'], ['dialog', 'delete-place', '.sg-dialog']])
  for (const reduced of [false, true]) test(`${name} in the centre, turned round${reduced ? ' (reduced motion)' : ''}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await p.goto(U('overlays')); await settle(p);
  const r = await p.evaluate(async ([opens, sel]) => {
    const btn = document.querySelector(`.docs__page button[data-case="${opens}"]`), el = () => document.querySelector(sel);
    const handled = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
    const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const read = () => { const c = getComputedStyle(el()), m = new DOMMatrixReadOnly(c.transform === 'none' ? undefined : c.transform); return { o: +c.opacity, s: m.a, x: m.e, y: m.f }; };
    /* the panel's motions and the scrim's, held at a time */
    const scrim = () => document.querySelector('.sg-scrim');
    const hold = (ms) => { for (const a of [...el().getAnimations(), ...scrim().getAnimations()]) { a.pause(); a.currentTime = ms; } return { ...read(), scrim: +getComputedStyle(scrim()).opacity }; };
    const rest = async () => { await Promise.all(el().getAnimations().map((a) => a.finished.catch(() => {}))); return read(); };
    btn.click(); await handled();
    const first = hold(0), midIn = hold(50); esc(); await handled(); const outFrom = hold(0);
    const midOut = hold(60); btn.click(); await handled(); const inFrom = read(), open = await rest();
    return { first, midIn, outFrom, midOut, inFrom, open };
  }, [opens, sel]);
  const near = (a, b) => Math.abs(a.o - b.o) <= 0.02 && Math.abs(a.s - b.s) <= 0.002 && Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 0.5;
  const part = (a) => a.o > 0.05 && a.o < 0.98;
  check('it starts unseen, in its place, a little smaller (not under reduced motion)', r.first.o < 0.02 && r.first.x === 0 && r.first.y === 0 && (reduced ? r.first.s === 1 : r.first.s > 0.85 && r.first.s < 0.99), JSON.stringify(r.first));
  check('closed part way in, it leaves from where it was', part(r.midIn) && near(r.midIn, r.outFrom), JSON.stringify(r));
  check('on the way out it stays in its place and fades, towards 0.96 of its size, and the scrim with it', Math.abs(r.midOut.x) + Math.abs(r.midOut.y) < 0.5 && r.midOut.o < r.outFrom.o && (reduced || Math.abs(r.midOut.s - 0.96) < Math.abs(r.outFrom.s - 0.96)) && r.midOut.scrim < r.outFrom.scrim, JSON.stringify(r));
  check('opened again part way out, it comes back from where it was, to its place', part(r.midOut) && near(r.midOut, r.inFrom) && r.open.o === 1 && r.open.s === 1, JSON.stringify(r));
});

/* #929: a transform the app gave the panel is not a drag's: closed and opened again part way, both times, it is still there */
for (const reduced of [false, true]) test(`dialog with a transform of its own${reduced ? ' (reduced motion)' : ''}`, async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1200, height: 800 }, reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await p.goto(U('overlays')); await settle(p);
  const r = await p.evaluate(async () => {
    const btn = document.querySelector('.docs__page button[data-case="delete-place"]'), el = () => document.querySelector('.sg-dialog');
    const handled = async () => { for (let i = 0; i < 5; i++) await Promise.resolve(); };
    const esc = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    const hold = () => { for (const a of el().getAnimations()) { a.pause(); a.currentTime = 50; } return new DOMMatrixReadOnly(getComputedStyle(el()).transform).m42; };
    btn.click(); await handled(); el().style.transform = 'translateY(-20px)'; const opening = hold();
    esc(); await handled(); const closing = hold();
    btn.click(); await handled();
    await Promise.all(el().getAnimations().map((a) => a.finished.catch(() => {})));
    return { opening, closing, own: el().style.transform, y: new DOMMatrixReadOnly(getComputedStyle(el()).transform).m42 };
  });
  check('it is kept through both, and where it stands at rest', r.own === 'translateY(-20px)' && r.y === -20 && (!reduced || (r.opening === -20 && r.closing === -20)), JSON.stringify(r));
});

/* #928: a fieldset disabled around a field whose panel is open closes it, where the focus is in the field or the panel */
test('field disabled by a fieldset while open', async ({ newPage }) => {
  for (const [page, sel, panel] of [['lab', 'button[data-case="this-month"]', '.sg-portal [role=dialog]'], ['selection', 'button[data-case="region"]', '.sg-portal [role=listbox]'], ['selection', 'input[role=combobox]', '.sg-portal [role=listbox]']]) {
    const p = await newPage(); await p.goto(U(page)); await settle(p);
    const field = p.locator(`.docs__page ${sel}`).first();
    await field.evaluate((e) => { const f = e.closest('.sg-field'), s = document.createElement('fieldset'); s.id = 'around'; f.before(s); s.append(f); });
    await field.click(); await p.locator(panel).first().waitFor(); await settle(p);
    const was = await field.evaluate((e) => e.value || e.textContent);
    await p.evaluate(() => { document.querySelector('#around').disabled = true; });
    const gone = await pw.until(p, (x) => !document.querySelector(x), panel, { max: 3000 });
    check(`${page} ${sel}: its panel closes, its value stays`, gone && (await field.evaluate((e) => e.value || e.textContent)) === was);
  }
});

/* #923: the strip of page a side drawer leaves at each width */
test('drawer by width', async ({ newPage }) => {
  const at = async (width, name, sel) => {
    const p = await newPage({ viewport: { width, height: 800 } }); await p.goto(U('overlays')); await settle(p);
    await opener(p, name).click(); const panel = p.locator(sel); await panel.waitFor(); await settle(p);
    return { p, panel, box: await panel.boundingBox() };
  };
  /* 360 px of its own: [screen, the strip of page beside it, its width] */
  for (const [w, strip, width] of [[360, 12, 336], [390, 12, 366], [415, 12, 391], [416, 44, 360], [430, 58, 360], [900, 528, 360]]) {
    const { box: b } = await at(w, 'open-filters', '.sg-drawer');
    check(`drawer at ${w}: ${strip} px beside it, ${width} wide`, Math.abs(b.x - strip) < 0.6 && Math.abs(b.width - width) < 0.6, JSON.stringify(b));
  }
  /* a width that leaves a hair less than 44 px, and one that leaves a hair more */
  for (const [w, cases] of [[423, [['92%', 399], ['calc(100% - 31.9px)', 399], ['calc(100% - 32.1px)', 366.9]]], [1600, [['calc(100% - 31.984375px)', 1576], ['calc(100% - 32.015625px)', 1543.984]]]]) {
    const { panel } = await at(w, 'open-filters', '.sg-drawer');
    for (const [v, width] of cases) {
      await panel.evaluate((e, x) => e.style.setProperty('--_w', x), v);
      const b = await panel.boundingBox();
      check(`drawer ${v} wide at ${w}: ${width} px`, Math.abs(b.width - width) < 0.1, JSON.stringify(b));
    }
  }
});

test('320 px reflow', async ({ newPage }) => {
  /* each page may take 30 s to load, 10 s to mount and 10 s to settle: the test may take all of that for every page */
  test.setTimeout(60_000 + PAGES.length * 50_000);
  const p = await newPage({ viewport: { width: 320, height: 640 } });
  const wide = [];
  for (const id of PAGES) {
    await p.goto(U(id));
    /* measured once the page's own content is there: the loading page (an empty .docs__page) is never too wide */
    if (!(await pw.until(p, () => !!document.querySelector('.docs__page:not(:empty)'), null, { max: 10000 }))) { wide.push(`${id} (never mounted)`); continue; }
    /* up to 10 s: a heavy page (the dashboard's charts) on a stalled runner draws no frame for 3 s and more (WebKit on
       a CI runner, #113); one that is still moving by then is reported, not measured */
    if (!(await pw.quiet(p, { max: 10000 }))) { wide.push(`${id} (never settled)`); continue; }
    const o = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (o > 1) wide.push(`${id} +${o}`);
  }
  check('320 px wide (400 % zoom): no page scrolls sideways', wide.length === 0, wide.join(', '));
});

/* ================================================================ many open/close cycles leave nothing behind */
test('many open/close cycles', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(U('overlays')); await settle(p, 600);
  const base = await portals(p);
  /* few enough for every run: it checks that a close takes everything with it. What only many rounds show, a heap that
     grows, is the soak test's (tests/e2e/soak.mjs) */
  const MENU = 12, SHEET = 6, DIALOG = 6, cycles = MENU + SHEET + DIALOG;
  await test.step(`${cycles} cycles`, async () => {
    for (let i = 0; i < MENU; i++) { await opener(p, 'directions').click(); await p.waitForTimeout(60); await p.keyboard.press('Escape'); await p.waitForTimeout(60); }
    for (let i = 0; i < SHEET; i++) { await opener(p, 'edit-place').click(); await p.waitForTimeout(120); await p.keyboard.press('Escape'); await p.waitForTimeout(120); }
    for (let i = 0; i < DIALOG; i++) { await opener(p, 'delete-place').click(); await p.waitForTimeout(80); await p.keyboard.press('Escape'); await p.waitForTimeout(80); }
    await settle(p, 900);
    const after = { portals: await portals(p), locked: await bodyLocked(p), menus: await p.locator('.sg-menu, .sg-sheet, [role=alertdialog]').count() };
    check(`${cycles} open/close cycles (menu, sheet, dialog) leave no overlay, portal or scroll lock behind`, after.portals === base && !after.locked && after.menus === 0, JSON.stringify({ ...after, base }));
  });
  await test.step('afterwards', async () => {
    const btn = opener(p, 'directions'); await btn.click(); await settle(p, 500);
    check('…and everything still works afterwards', (await p.locator('.sg-menu').count()) === 1);
    await p.keyboard.press('Escape');
  });
});

/* the axe scan is a suite of its own (spec/axe.spec.mjs), so it can run in English too */

/* ---------------------------------------------------------------- a panel in a scroll area is clipped like its anchor */
test('popover in a scrolling phone screen', async ({ browser }) => {
  /* a page of the browser's own, as it was: 1100 px tall, its errors not collected */
  const q = await browser.newPage({ viewport: { width: 1280, height: 1100 } });
  try {
    /* the showcase mounted (up to 10 s: a stalled runner, #113, can take longer than the 800 ms slept here before) */
    /* what it needs missing (the page, the popover): one failed check, and the test ends there */
    await q.goto(`${pw.GALLERY}/?mode=light#/showcase`);
    if (!(await pw.until(q, () => !!document.querySelector('.phone .phone__screen'), null, { max: 10000 }))) { check('a popover in a scrolling phone screen: the showcase page mounts', false, 'no .phone__screen in 10 s'); return; }
    await pw.quiet(q);
    await q.evaluate(() => document.querySelector('.phone').scrollIntoView({ block: 'center' }));
    const scr = q.locator('.phone__screen');
    await scr.evaluate((e) => { e.scrollTop = e.scrollHeight; }); await pw.quiet(q);
    await hook(q, 'button', 'about-4').click();   /* Sky Lake's info button, by its hook (data-case="about-<scene>") */
    if (!(await pw.until(q, () => !!document.querySelector('.sg-portal .sg-popover'), null, { max: 5000 }))) { check('a popover in a scrolling phone screen: it opens', false, 'no popover in 5 s'); return; }
    await pw.quiet(q);
    const look = () => q.evaluate(() => {
      const sr = document.querySelector('.phone__screen').getBoundingClientRect(), pop = document.querySelector('.sg-portal .sg-popover');
      const r = pop.getBoundingClientRect(), cs = getComputedStyle(pop), v = (/inset\(([^)]*)\)/.exec(cs.clipPath)?.[1] ?? '0px').split(/\s+/).map(parseFloat);
      const top = r.top + v[0], bottom = r.bottom - (v[2] ?? v[0]);
      return { hidden: cs.visibility === 'hidden', top, bottom, sTop: sr.top, sBottom: sr.bottom, inside: cs.visibility === 'hidden' || (top >= sr.top - 1 && bottom <= sr.bottom + 1) };
    });
    const seen = [];
    await test.step('scrolled out of view', async () => {
      /* each step read once the popover has followed the scroll (it moves and clips in the frames after) */
      for (const f of [0.66, 0.33, 0]) { await scr.evaluate((e, f) => { e.scrollTop = (e.scrollHeight - e.clientHeight) * f; }, f); await pw.quiet(q); seen.push(await look()); }
      /* all out of view: hidden once the popover has followed the scroll, which a stalled runner (WebKit on CI, #113) can
         take longer than 150 ms to do; up to 2 s */
      await q.waitForFunction(() => getComputedStyle(document.querySelector('.sg-portal .sg-popover')).visibility === 'hidden', null, { timeout: 2000 }).catch(() => {});
      seen.push(await look());
      check('a popover in a scrolling phone screen goes under its edge, never out of the frame', seen.every((x) => x.inside) && seen.some((x) => !x.hidden && x.bottom < x.sBottom + 1 && x.bottom > x.sBottom - 200), JSON.stringify(seen.map((x) => [Math.round(x.top), Math.round(x.bottom), x.hidden])));
      check('…and is hidden (no invisible clicks) once it is all out of view', seen.at(-1).hidden, JSON.stringify(seen.at(-1)));
    });
    await test.step('scrolled back', async () => {
      await scr.evaluate((e) => { e.scrollTop = e.scrollHeight; });
      await pw.until(q, () => { const pop = document.querySelector('.sg-portal .sg-popover'); return !pop || getComputedStyle(pop).visibility !== 'hidden'; }, null, { max: 5000 }); await pw.quiet(q);
      if (!(await q.evaluate(() => !!document.querySelector('.sg-portal .sg-popover')))) { check('…and comes back whole when its anchor scrolls back', false, 'the popover closed'); return; }
      const back = await look();
      check('…and comes back whole when its anchor scrolls back', !back.hidden && back.inside, JSON.stringify(back));
    });
  } finally { await q.close(); }
});

/* ---------------------------------------------------------------- no width of their own: a divider and a slider fill a
   column that centres its items, and a slider beside a label in a row takes the rest of it, not 0 px */
test('no width of their own', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(U('lab')); await settle(p, 600);
  const m = await p.evaluate(() => {
    const w = (e) => e.getBoundingClientRect().width;
    const col = document.querySelector('[data-lab="fill-column"]'), row = document.querySelector('[data-lab="fill-row"]');
    const label = row.querySelector('.sg-text, p, span');
    return { col: w(col), divider: w(col.querySelector('.sg-divider')), slider: w(col.querySelector('.sg-slider')),
      row: w(row), label: w(row.firstElementChild), gap: parseFloat(getComputedStyle(row).columnGap) || 0, rowSlider: w(row.querySelector('.sg-slider')),
      /* given 16 px margins, each takes the width left after them and stays inside the column */
      inset: [...col.querySelectorAll('[data-lab="fill-inset"]')].map((e) => { const r = e.getBoundingClientRect(), c = col.getBoundingClientRect(); return [+(r.left - c.left).toFixed(1), +(c.right - r.right).toFixed(1)]; }) };
  });
  check('a divider and a slider in a centred column span it', Math.abs(m.divider - m.col) < 0.5 && Math.abs(m.slider - m.col) < 0.5, JSON.stringify(m));
  check('a divider and a slider with 16 px margins in a centred column span it inside their margins', m.inset.length === 2 && m.inset.every(([l, r]) => Math.abs(l - 16) < 0.5 && Math.abs(r - 16) < 0.5), JSON.stringify(m.inset));
  check('a slider beside a label in a row takes the rest of the row', Math.abs(m.rowSlider - (m.row - m.label - m.gap)) < 0.5 && m.rowSlider >= 120, JSON.stringify(m));
  /* a vertical divider is as tall as the row it stands in; where nothing stretches it (not a flex or grid item) a line
     of text, not 0 px */
  const v = await p.evaluate(() => {
    const host = document.createElement('div'); host.className = 'sg-root'; host.style.fontSize = '20px';
    host.innerHTML = '<hr class="sg-divider sg-divider--vertical"><div style="display: flex; align-items: center; height: 40px"><span>a</span><hr class="sg-divider sg-divider--vertical"><span>b</span></div>';
    document.querySelector('.docs__page').append(host);
    const [alone, inRow] = [...host.querySelectorAll('hr')].map((e) => e.getBoundingClientRect().height); host.remove(); return { alone, inRow };
  });
  check('a vertical divider: the row\'s height in a row, a line of text (1em) where nothing stretches it', Math.abs(v.inRow - 40) < 0.5 && Math.abs(v.alone - 20) < 0.5, JSON.stringify(v));
});
/* ---------------------------------------------------------------- a Timeline's dot while a row above it folds away or
   opens (#604): it leaves from the mark of the step that was current and is on the new one's mark when the mark takes
   over, wherever the rows have carried them (worked out once from the rows at the start, it ended a row's height from
   the mark and jumped there). Read each frame: the dot's centre against the two marks' */
test('timeline dot while a step goes', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(U('lab')); await settle(p, 600);
  const demo = lab(p, 'timeline-steps');
  await demo.scrollIntoViewIfNeeded();
  const run = () => demo.evaluate((d) => new Promise((done) => {
    const ol = d.querySelector('.sg-timeline'), bead = ol.querySelector('.sg-timeline__bead');
    const cur = () => ol.querySelector('.sg-timeline__item[aria-current="step"]:not([data-phase="leave"])');
    const mid = (li) => { const r = li.querySelector('.sg-timeline__marker').getBoundingClientRect(); return r.top + r.height / 2; };
    const midX = (r) => r.left + r.width / 2;
    const from = cur();
    d.querySelector('[data-case="move"]').click();
    /* (the new current step is read in the first frame: React has rendered the press by then) */
    const frames = [];
    let n = 0, to = null;
    const tick = () => {
      to ??= cur();
      const on = 'moving' in ol.dataset && getComputedStyle(bead).display !== 'none', r = bead.getBoundingClientRect();
      if (on) frames.push({ dot: r.top + r.height / 2, from: from.isConnected ? mid(from) : null, to: mid(to), dx: midX(r) - midX(to.querySelector('.sg-timeline__marker').getBoundingClientRect()) });
      if ((frames.length && !on) || ++n > 300) done({ frames, same: from === to, over: !on, look: to.dataset.look });
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }));
  for (const [name, rows] of [['a step above folds away', 3], ['a step above opens', 4]]) {
    const m = await run();
    const a = m.frames[0], z = m.frames.at(-1);
    check(`timeline, ${name}: the dot travels`, !m.same && m.frames.length > 3, `${m.frames.length} frames`);
    check(`timeline, ${name}: the dot starts on the mark of the step that was current`, !!a && a.from !== null && Math.abs(a.dot - a.from) <= 1, a && `${a.dot.toFixed(1)} against ${a.from?.toFixed(1)}`);
    check(`timeline, ${name}: the dot is on the new current step's mark when it hands over`, !!z && Math.abs(z.dot - z.to) <= 1, z && `${z.dot.toFixed(1)} against ${z.to.toFixed(1)}`);
    /* in every frame between: on the line (the marks' x), and between the two marks as they stand in that frame */
    const out = m.frames.filter((f) => f.from === null || Math.abs(f.dx) > 1 || f.dot < Math.min(f.from, f.to) - 1 || f.dot > Math.max(f.from, f.to) + 1);
    check(`timeline, ${name}: the dot stays on the line, between the two marks, in every frame`, out.length === 0, JSON.stringify(out.slice(0, 2)));
    /* and it goes there by degrees: never further from the mark than the frame before, with frames on the way */
    const left = m.frames.map((f) => Math.abs(f.dot - f.to)), back = left.findIndex((d, i) => i > 0 && d > left[i - 1] + 1);
    const way = left.filter((d) => d > left[0] * 0.1 && d < left[0] * 0.9).length;
    check(`timeline, ${name}: the dot nears the mark frame by frame, with no jump to it`, back < 0 && way >= 2, `${way} frames on the way${back < 0 ? '' : `, further at frame ${back}`}`);
    check(`timeline, ${name}: the mark takes over (the dot gone, the step drawn current)`, m.over && m.look === 'current', `${m.over} ${m.look}`);
    await settle(p, 900);
    check(`timeline, ${name}: ${rows} steps at rest`, await demo.locator('.sg-timeline__item').count() === rows);
  }
});
/* the last check, that no page of any test logged an error, is line-reporter.mjs's: it adds up every test's */

/* charts at their limits (#604): a group's bars with under 2 px each are all drawn and apart (the 2 px between them,
   taken whole, left none), and an area's fill stays in the plot and closes on the zero line, in every frame, as its
   values go from below zero to across it and above (it closed on a zero line far above the plot) */
test('dense grouped bars; an area either side of zero', async ({ newPage }) => {
  const p = await newPage();
  await p.goto(U('lab')); await settle(p, 600);
  const demo = lab(p, 'chart-limits');
  await demo.scrollIntoViewIfNeeded(); await settle(p, 900);
  const bars = await demo.locator('[data-case="dense"]').evaluate((d) => {
    const r = [...d.querySelectorAll('path[data-bar]')].map((b) => b.getBoundingClientRect()).sort((a, b) => a.left - b.left);
    return { n: r.length, least: Math.min(...r.map((x) => x.width)), most: Math.max(...r.map((x) => x.width)), gap: Math.min(...r.slice(1).map((x, i) => x.left - r[i].right)) };
  });
  check(`dense groups: all 120 bars drawn, each over 1 px and under 2, none touching the next — ${JSON.stringify(bars)}`,
    bars.n === 120 && bars.least > 1 && bars.most < 2 && bars.gap > 0.2);
  /* the plot, from the gridlines of the chart at rest (the scale's two ends): its top and bottom do not move */
  const plot = await demo.locator('[data-case="area"]').evaluate((d) => { const ys = [...d.querySelectorAll('g[data-grid] line')].map((l) => l.getBoundingClientRect().top - d.querySelector('svg').getBoundingClientRect().top); return [Math.min(...ys), Math.max(...ys)]; });
  /* the fill against the plot, and where its fade is clear against the zero gridline, read in every frame of a move:
     from the press on the nth choice of values (in the page, so no frame is missed), until the fill has stood still */
  const watch = (nth = null) => demo.evaluate((demo, nth) => new Promise((done) => {
    const d = demo.querySelector('[data-case="area"]');
    const out = []; let quiet = 0, last = '';
    if (nth !== null) demo.querySelectorAll('[data-case="side"] [role="radio"]')[nth].click();
    const f = () => {
      const svg = d.querySelector('svg').getBoundingClientRect(), fill = d.querySelector('path[data-fade]'), r = fill.getBoundingClientRect();
      const zero = [...d.querySelectorAll('g[data-grid]')].find((x) => x.dataset.grid === '0');
      const g = d.querySelector('linearGradient'), st = [...g.children], y1 = +g.getAttribute('y1'), y2 = +g.getAttribute('y2');
      out.push({ top: r.top - svg.top, bottom: r.bottom - svg.top, clear: y1 + +st[1].getAttribute('offset') * (y2 - y1), zero: zero ? +zero.querySelector('line').getAttribute('y1') : null, st: st.map((x) => +x.getAttribute('stop-opacity')) });
      const d0 = fill.getAttribute('d'); quiet = d0 === last ? quiet + 1 : 0; last = d0;
      if (quiet > 20 || out.length > 400) done(out); else requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  }), nth);
  const judge = (name, frames, ends) => {
    const out = frames.filter((x) => x.top < plot[0] - 1 || x.bottom > plot[1] + 1 || !x.st.every(Number.isFinite)), end = frames.at(-1);
    check(`area ${name}: the fill is inside the plot (${plot.map((v) => v.toFixed(1))}) in all ${frames.length} frames — worst ${JSON.stringify(out[0] ?? null)}`, frames.length > 3 && out.length === 0);
    /* (across zero: both sides fade to it, the one that reaches further at full strength) */
    check(`area ${name}: at rest the fill is clear on the zero line and strongest at the line — ${JSON.stringify(end)}`,
      end.zero !== null && Math.abs(end.clear - end.zero) < 1 && end.st[1] === 0 && (ends ? Math.abs(end.st[0] - ends[0]) < 0.005 && Math.abs(end.st[2] - ends[1]) < 0.005 : Math.min(end.st[0], end.st[2]) > 0.1 && Math.abs(Math.max(end.st[0], end.st[2]) - 0.22) < 0.005));
  };
  judge('below zero', await watch(), [0, 0.22]);
  judge('across zero', await watch(1), null);
  judge('above zero', await watch(2), [0.22, 0]);
});
