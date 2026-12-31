// Interactions in a real browser: the tab bar, buttons, badges, page dots, inputs, menus, popovers, dialogs, sheets,
// action sheets, context menus, toasts, the showcase, the motion of state changes, the motion personalities, the glass
// surfaces' clipping and the display settings.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/interact.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/interact -g 'sheet' --trace on
//   (Q for settings, as run.mjs sets it for the variants: Q='?motion=calm'; a test that sets them all itself says so,
//   with `pins`, and the variants of run.mjs leave it out)
// components: Badge, BadgeAnchor, Button, IconButton, Stepper, Switch, Tabs   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: controls, navigation, overlays, layout   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order; the checks are the suite's own lines, with the same names. The
// waits are until the page is still (pw.quiet); until what a step waits for is there (a panel open, or gone from the
// page; a choice made, a setting applied, a toast come or gone, its words said, a label faded), which quiet alone
// cannot tell from a page that has not begun to answer; and, after a move to another docs page, until that page has
// replaced the one before. Left fixed, each with its reason: the pace of a drag's and a sweep's steps, the still moment
// before a release that tells a sheet there is no fling, a long press's hold, a press held 60 ms, and a toast's time on
// screen (4.6 s, past its 4 s). Readings taken during a motion on purpose (the tab bar's drop as it travels, the
// slider's thumb after a press on the track, the switch's thumb, the springs of the motion personalities) stay as they
// were. The demos' words are the docs pages' own (L, from their t({ en, ko })) and the components' built-in words
// (words.mjs), so the suite reads the docs in either language (#39). The page errors of every test are checked
// together at the end of the run (line-reporter.mjs).
import { test, check, skip, pins, Q, THEME, MOTION, engine, pw, hook, L } from '../fixtures.mjs';
import { words } from '../words.mjs';

test.use({ pageOptions: { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 } });

/* Q(): display settings for the whole run, e.g. Q='?motion=calm' or Q='?mode=dark&hc=1&rt=1' */
const reduced = () => /[?&]rm=1/.test(Q());
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a docs page, loaded: until its own content has replaced the Suspense fallback (an empty .docs__page), then still; it
   says whether it came */
const PAGE_IN = () => !!document.querySelector('.docs__page:not([data-e2e-old]):not(:empty):not([role=alert])');
const go = async (p, id) => {
  await p.goto(`${pw.GALLERY}/${Q()}#/${id}`);
  const came = await pw.until(p, PAGE_IN, null, { max: 10000 });
  await settle(p, 900);
  return came;
};
/* another docs page by its hash, as a link in the app goes there (a client navigation): until that page has replaced
   the one shown before (marked here), then still; it says whether it came */
const navigate = async (p, id) => {
  await p.evaluate((id) => { for (const e of document.querySelectorAll('.docs__page')) e.dataset.e2eOld = ''; location.hash = `#/${id}`; }, id);
  const came = await pw.until(p, PAGE_IN, null, { max: 10000 });
  await settle(p, 900);
  return came;
};
/* until `loc` is on the page (3 s at most), then still; it says whether it came */
const shown = async (p, loc, max = 3000) => { const got = await loc.first().waitFor({ timeout: max }).then(() => true, () => false); await settle(p, 300); return got; };
/* until `loc` has left the page (3 s at most), then still; it says whether it left */
const gone = async (p, loc, max = 3000) => { const left = await loc.first().waitFor({ state: 'detached', timeout: max }).then(() => true, () => false); await settle(p, 300); return left; };
const center = async (loc) => { const r = await loc.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
/* whether the element has the focus */
const has = (loc) => loc.evaluate((e) => e === document.activeElement);
const selectedIn = (tabs) => tabs.evaluateAll((t) => t.findIndex((x) => x.getAttribute('aria-selected') === 'true'));

/* ================================================================ tab bar: tap travels as a stretching drop, drag follows the finger, release selects */
test('tab bar', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'navigation');
  const bar = p.locator('.sg-tabbar__bar').first(), tabs = bar.locator('.sg-tabbar__item');
  const ind = bar.locator('.sg-tabbar__indicator');
  const w0 = (await ind.boundingBox()).width;
  /* its width in every frame the page draws, from the tap's press until 30 frames or 600 ms after the drop starts to
     move, whichever comes first: reading it over the wire every 16 ms missed the peak on a loaded machine, each read
     taking longer than a frame. Movement before the press does not count. The check fails, saying so, when the drop
     never moved within 10 s of the tap */
  await ind.evaluate((e) => {
    const d = window.__drop = { w: [], pressed: false, moved: false, done: false }; let x0 = 0, n0 = 0, t0 = 0; const born = performance.now();
    addEventListener('pointerdown', () => { d.pressed = true; x0 = e.getBoundingClientRect().left; }, { capture: true, once: true });
    const f = () => {
      const r = e.getBoundingClientRect(); d.w.push(r.width);
      if (d.pressed && !d.moved && Math.abs(r.left - x0) > 0.5) { d.moved = true; n0 = d.w.length; t0 = performance.now(); }
      if (d.moved && (d.w.length - n0 >= 30 || performance.now() - t0 >= 600)) d.done = true;
      else if (performance.now() - born < 15000) requestAnimationFrame(f);   /* a drop that never moves stops being read */
    };
    requestAnimationFrame(f);
  });
  await hook(bar, 'tab', 'saved').click();   /* the third */
  await pw.until(p, () => window.__drop.done, null, { max: 10000 });
  const drop = await p.evaluate(() => window.__drop), widths = drop.w.length ? drop.w : [w0];
  await settle(p, 500);
  const end = await ind.boundingBox(), t2 = await tabs.nth(2).boundingBox();
  check('tab tap: the drop stretches while travelling', drop.moved && Math.max(...widths) > w0 * 1.25, `rest ${w0.toFixed(0)}px, peak ${Math.max(...widths).toFixed(0)}px over ${drop.w.length} frames${drop.moved ? '' : ' (it never moved in 10 s after the tap)'}`, { timing: true });
  check('tab tap: settles on the tapped tab', Math.abs(end.x - t2.x) < 1.5 && Math.abs(end.width - t2.width) < 1.5 && (await tabs.nth(2).getAttribute('aria-selected')) === 'true');
  const [x0, y0] = await center(tabs.nth(2)), [x1] = await center(tabs.nth(0));
  /* fixed: the pace of the hand, 16 ms a step; the drop is read half way, on purpose */
  await p.mouse.move(x0, y0); await p.mouse.down();
  for (let i = 1; i <= 10; i++) { await p.mouse.move(x0 + ((x1 - x0) * i) / 20, y0); await p.waitForTimeout(16); }
  const mid = await ind.boundingBox();
  check('tab drag: indicator follows the finger (inside the bar)', mid.x < t2.x - 20 && mid.y >= (await bar.boundingBox()).y, `x ${mid.x.toFixed(0)}`);
  for (let i = 11; i <= 20; i++) { await p.mouse.move(x0 + ((x1 - x0) * i) / 20, y0); await p.waitForTimeout(16); }
  await p.mouse.up(); await settle(p, 600);
  check('tab drag: release selects the tab under it', (await tabs.nth(0).getAttribute('aria-selected')) === 'true');
  /* an image for an icon, as an app may have: the browser's own drag of it (after a short hold on macOS, hence the wait)
     is refused, and the drop is dragged */
  {
    await tabs.nth(0).evaluate((e, src) => { const i = new Image(20, 20); i.src = src; i.id = 'icon-image'; e.prepend(i); window.__native = []; addEventListener('dragstart', (d) => window.__native.push(d.defaultPrevented), { once: true }); return i.decode(); }, `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="100%" height="100%" fill="teal"/></svg>')}`);
    const [ix, iy] = await center(p.locator('#icon-image')), [to] = await center(tabs.nth(2));
    await p.mouse.move(ix, iy); await p.mouse.down(); await p.waitForTimeout(400);
    await p.mouse.move(ix + 3, iy + 8, { steps: 4 }); await p.mouse.move(to, iy, { steps: 10 }); await p.mouse.up(); await settle(p, 600);
    const got = { native: await p.evaluate(() => { document.getElementById('icon-image').remove(); return window.__native; }), third: await tabs.nth(2).getAttribute('aria-selected'), held: await bar.evaluate((e) => !!e.parentElement.querySelector('[data-sg-pressing], [data-sg-dragging]')) };
    check('tab drag: from an image in the tab too, not the browser\'s drag of the image', got.native.length === 1 && got.native[0] && got.third === 'true' && !got.held, JSON.stringify(got));
    await tabs.nth(0).click(); await settle(p, 600);
  }
  /* the arrows step from the tab in focus (the second), not from the selected one (the first, clicked above): the third
     is chosen and focused */
  await tabs.nth(1).focus(); await p.keyboard.press('ArrowRight');
  await pw.until(p, () => document.querySelectorAll('.sg-tabbar__bar')[0]?.querySelectorAll('.sg-tabbar__item')[2]?.getAttribute('aria-selected') === 'true', null);
  await settle(p, 400);
  const keyed = await tabs.evaluateAll((t) => ({ on: t.filter((x) => x.getAttribute('aria-selected') === 'true').length, at: t.findIndex((x) => x.getAttribute('aria-selected') === 'true'), focus: t.indexOf(document.activeElement) }));
  check('tab keyboard: arrow keys move the selection', keyed.on === 1 && keyed.at === 2 && keyed.focus === 2, JSON.stringify(keyed));

  /* the action slot: inside the bar's glass, after a hairline; pressing it is not choosing a tab */
  const act = bar.locator('.sg-tabbar__action'), selBefore = await selectedIn(tabs);
  const inside = await act.evaluate((a) => a.parentElement.classList.contains('sg-tabbar__bar') && a.previousElementSibling?.classList.contains('sg-tabbar__divider'));
  await settle(p, 700);   /* the drop from the previous check has settled */
  const i0 = await ind.boundingBox(); await act.click(); await settle(p, 500); const i1 = await ind.boundingBox();
  const selAfter = await selectedIn(tabs);
  check('tab bar: the action sits inside the bar after a hairline; pressing it leaves the selection where it is', inside && selBefore >= 0 && selAfter === selBefore && Math.abs(i1.x - i0.x) < 1, `inside ${inside}, tab ${selBefore} -> ${selAfter}`);
});

/* ================================================================ button group */
test('button group', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'buttons');
  const gh = (await p.locator('.sg-button-group').first().boundingBox()).height, ih = (await p.locator('.demo--media .sg-button--glass.sg-button--icon').first().boundingBox()).height;
  const gr = await p.locator('.sg-button-group').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius), ir = await p.locator('.demo--media .sg-button--glass.sg-button--icon').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
  check('button group: same height and corner as the buttons beside it', gh === ih && gr === ir, `group ${gh}px/${gr}, button ${ih}px/${ir}`);
});

/* ================================================================ toggle buttons (#382): a plain or neutral button with aria-pressed="true"
   holds the press's fill, with a 1 px line in the tertiary label colour and the text in the label colour, under the
   pointer too; pressed again, it lets go */
test('toggle buttons', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'buttons');
  const look = (x) => {
    const tok = (name, prop = 'backgroundColor') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; x.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };
    const c = getComputedStyle(x);
    /* the line, and in high contrast the selection outline over it: the whole shadow as the rule writes it */
    const s = document.createElement('span'); s.style.boxShadow = 'var(--sg-selection-outline), inset 0 0 0 1px var(--sg-label-tertiary)'; x.append(s);
    const shadow = getComputedStyle(s).boxShadow; s.remove();
    return { pressed: x.getAttribute('aria-pressed'), fill: c.backgroundColor === tok('--sg-fill-strong'), ink: c.color === tok('--sg-label', 'color'), line: c.boxShadow === shadow, clip: c.backgroundClip };
  };
  /* the box, and where what it holds starts and ends in it */
  const size = (x) => { const r = x.getBoundingClientRect(), k = [...x.children].map((c) => c.getBoundingClientRect()); return [r.width, r.height, ...k.flatMap((c) => [c.left - r.left, c.width, c.top - r.top])].map((v) => Math.round(v * 20) / 20); };
  const done = (x) => Promise.all(x.getAnimations().map((a) => a.finished));
  const toggles = p.locator('#demo-toggle-buttons .sg-button[aria-pressed]');
  const n = await toggles.count(), rows = [];
  for (let i = 0; i < n; i++) {
    const t = toggles.nth(i);
    if ((await t.getAttribute('aria-pressed')) !== 'true') { await t.click(); }
    await p.mouse.move(0, 0); await t.evaluate(done);
    const rest = await t.evaluate(look), box = await t.evaluate(size);
    await t.hover(); await t.evaluate(done);
    const hover = await t.evaluate(look);
    await t.click(); await p.mouse.move(0, 0); await t.evaluate(done);
    const off = await t.evaluate(look), same = JSON.stringify(box) === JSON.stringify(await t.evaluate(size));
    rows.push({ same, name: (await t.getAttribute('aria-label')) ?? (await t.innerText()), rest, hover, off });
  }
  check('toggle buttons: pressed, the strong fill with a 1 px line and label text, also under the pointer; pressed again, none (#382)',
    n === 3 && rows.every((r) => r.rest.pressed === 'true' && r.rest.fill && r.rest.ink && r.rest.line && r.hover.fill && r.hover.ink && r.hover.line
      && r.rest.clip === 'padding-box' && r.hover.clip === 'padding-box' && r.off.pressed === 'false' && !r.off.fill && !r.off.line), JSON.stringify(rows));
  check('toggle buttons: on or off, the same size, and what they hold in the same place', rows.every((r) => r.same), JSON.stringify(rows.map((r) => [r.name, r.same])));
});

/* ================================================================ a glass button held down with Space sinks and its light gathers, as
   pressable glass does under a mouse or pen (§1). Where a held Space makes the button :active (Chromium, WebKit;
   Firefox does not, for any pressable glass) */
test('glass button held with Space', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'buttons');
  const g = p.locator('.docs__page .sg-button--glass:not(.sg-button--icon)').first();
  /* read once the transitions (the button's and its light's) have run their course, up to 2 s: the style is read
     first, which starts any still pending (a runner drawing a frame every few hundred ms, WebKit on one CPU, #299, may
     not have started them yet), then those running are waited for. Only the end states are judged */
  const settled = (e) => { getComputedStyle(e).transform; getComputedStyle(e, '::after').opacity; return Promise.race([Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 2000))]); };
  await g.focus(); await p.keyboard.down('Space'); await settle(p, 300);
  await g.evaluate(settled);
  const held = await g.evaluate((e) => ({ active: e.matches(':active'), sheen: getComputedStyle(e, '::after').opacity, scale: new DOMMatrix(getComputedStyle(e).transform).a }));
  await p.keyboard.up('Space'); await settle(p, 300);
  await g.evaluate(settled);
  const rest = await g.evaluate((e) => getComputedStyle(e, '::after').opacity);
  if (held.active || engine !== 'firefox')
    check('glass button: held with Space it sinks and the light gathers, then lets go', +held.sheen > 0.99 && held.scale < 0.97 && +rest < 0.01, JSON.stringify({ ...held, rest }));
});

/* ================================================================ a press from the keyboard that starts loading keeps the focus on the
   button, and Tab goes on from there (#122). The demo loads for 1.5 s. WebKit's Tab skips buttons (a macOS setting):
   there the Tab step is not checked */
test('button loading', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'buttons');
  const dl = hook(p, 'button', 'download'), webkit = engine === 'webkit';
  const idle = async () => p.waitForFunction((e) => !e.hasAttribute('data-loading'), await dl.elementHandle());
  const state = () => dl.evaluate((e) => {
    const s = getComputedStyle(e);
    return { focused: document.activeElement === e, ring: e.matches(':focus-visible'), disabled: e.disabled, ariaDisabled: e.getAttribute('aria-disabled'),
      busy: e.getAttribute('aria-busy'), opacity: s.opacity, label: getComputedStyle(e.querySelector(':scope > span:not(.sg-button__spinner)')).opacity };
  });
  for (const key of ['Enter', 'Space']) {
    await idle();   /* the previous round has ended */
    /* reached as a keyboard user does, from the button before it (Firefox shows no ring for a focus set by script after
       a click); WebKit's Tab skips buttons, so there the script sets it (and the ring comes with the key press) */
    if (webkit) await dl.focus();
    else { await hook(p, 'button', 'large').focus(); await p.keyboard.press('Tab'); }
    const before = await state();
    await p.keyboard.press(key);
    /* until it is loading, dimmed and its label faded, the fade over (3 s at most), then read: under load, as the fade
       ends, WebKit can report the label's opacity near 1 again for a moment, its animation all but done */
    const faded = await pw.until(p, (e) => { const l = e.querySelector(':scope > span:not(.sg-button__spinner)');
      return e.getAttribute('aria-busy') === 'true' && getComputedStyle(e).opacity === '1' && parseFloat(getComputedStyle(l).opacity) < 0.05 && !l.getAnimations().length; }, await dl.elementHandle());
    const s = await state();
    check(`button loading (${key}): keeps the focus and its ring, says aria-disabled and aria-busy, the ring whole, the label hidden`,
      before.focused && (webkit || before.ring) && s.focused && s.ring && !s.disabled && s.ariaDisabled === 'true' && s.busy === 'true' && s.opacity === '1' && faded && parseFloat(s.label) < 0.05, JSON.stringify({ ...s, faded }));
  }
  /* pressing again while loading does nothing (its click is cancelled before the demo's handler could see it); Tab
     moves on to the next control (the disabled button is skipped) */
  await dl.evaluate((e) => { window.__clicks = []; window.addEventListener('click', (ev) => { if (ev.target.closest('button') === e) { window.__clicks.push(ev); } }, { capture: true }); });
  await p.keyboard.press('Enter');
  /* until its click has come (and two frames more, for a second one) */
  await pw.until(p, () => window.__clicks.length > 0, null, { max: 1000 });
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const still = { ...(await state()), clicks: await p.evaluate(() => window.__clicks.map((ev) => ev.defaultPrevented)) };
  check('button loading: a second press is cancelled, and it stays loading and focused', still.focused && still.busy === 'true' && still.clicks.length === 1 && still.clicks[0] === true, JSON.stringify(still));
  if (!webkit) {
    await p.keyboard.press('Tab');
    const next = await p.evaluate(() => document.activeElement?.textContent.trim());
    check('button loading: Tab goes on to the next control, not from the top of the page', await has(hook(p, 'button', 'add')), `next "${next}"`);
    await p.keyboard.press('Shift+Tab');
    const back = await state();
    check('button loading: Shift+Tab comes back onto it while it is still loading', back.focused && back.busy === 'true', JSON.stringify(back));
  }
  await idle();
  check('button loading: ends as a normal button again', await dl.evaluate((e) => !e.hasAttribute('aria-disabled') && !e.hasAttribute('aria-busy') && !e.disabled));
});

/* ================================================================ badges: still when they come with the page, a pop when one arrives while the user looks */
test('badges', async ({ newPage }) => {
  const q = await newPage();
  /* every badge animation, counted from before the page's first script runs (a finished pop cannot slip past) */
  await q.addInitScript(() => {
    const animate = Element.prototype.animate;
    window.__badgeAnims = [];
    Element.prototype.animate = function (frames, opts) {
      if (this.classList?.contains('sg-badge')) window.__badgeAnims.push((Array.isArray(frames) ? frames : []).map((f) => ({ transform: f.transform, opacity: f.opacity })));
      return animate.call(this, frames, opts);
    };
  });
  const anims = () => q.evaluate(() => window.__badgeAnims.splice(0));
  const badges = () => q.locator('.docs__page .sg-badge').count();
  await go(q, 'navigation');
  const load = await anims(), onLoad = await badges();
  check('badges: none pops on a direct load of the page', onLoad >= 2 && load.length === 0, `${load.length} animations of ${onLoad} badges`);
  /* there and back, each page come in its place (the badges counted are the navigation page's, mounted again) */
  const there = await navigate(q, 'inputs'); await anims();
  const back = await navigate(q, 'navigation');
  const nav = await anims(), onNav = await badges();
  check('badges: none pops on a client navigation to the page', there && back && onNav >= 2 && nav.length === 0, `${nav.length} animations of ${onNav} badges${there && back ? '' : `; pages came: inputs ${there}, navigation ${back}`}`);
  /* the live-arrival demo: its count starts empty; the first message brings the badge, the second changes its count */
  const lists = await navigate(q, 'lists'); await anims();
  const demo = q.locator('[data-demo="badge-arrival"]'); await demo.scrollIntoViewIfNeeded();
  const more = hook(demo, 'button', 'new-message');
  /* until an animation has come (one that should not come: until the page is still), then still, so that a second
     one would be counted */
  const after = async (want) => { if (want) await pw.until(q, () => window.__badgeAnims.length > 0, null); await settle(q, 400); return anims(); };
  await more.click();
  const arrive = await after(true);
  check('badges: one that arrives while the user looks pops in once (with reduced motion, a fade)', lists && arrive.length === 1
    && (reduced() ? arrive[0].every((f) => f.transform === undefined) && arrive[0][0].opacity === 0 && arrive[0].at(-1).opacity === 1 : arrive[0][0].transform === 'scale(0.4)'), JSON.stringify(arrive));
  await more.click();
  const bump = await after(!reduced());
  /* the second message counted (a bump not made because the count never changed would pass with reduced motion) */
  const count = await demo.locator('.sg-badge').textContent();
  check('badges: a new count bumps it once (with reduced motion, not at all)', count?.trim() === '2' && (reduced() ? bump.length === 0 : bump.length === 1 && bump[0][0].transform === 'scale(1.28)'), JSON.stringify({ bump, count }));
});

/* ================================================================ tab badge geometry */
test('tab badge', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'navigation');
  const geo = await p.locator('.sg-tabbar__icon:has(.sg-badge)').first().evaluate((ic) => {
    const g = ic.querySelector('svg').getBoundingClientRect(), b = ic.querySelector('.sg-badge').getBoundingClientRect(), bar = ic.closest('.sg-tabbar__bar').getBoundingClientRect();
    return { overlapX: g.right - b.left, overlapY: b.bottom - g.top, insideBar: b.top >= bar.top && b.right <= bar.right, h: b.height };
  });
  check('tab badge: on the glyph corner (small overlap), inside the bar, 16 px', geo.overlapX > 0 && geo.overlapX <= 8 && geo.overlapY > 0 && geo.overlapY <= 12 && geo.insideBar && Math.abs(geo.h - 16) < 0.5, JSON.stringify(geo));
});

/* ================================================================ page dots are drawn 7 px but take the pointer over the control's height
   and up to their neighbours: a press 10 px above a dot, or in the gap beside it, lands on it; Tab reaches the
   current dot, and the arrows move the focus with the page */
test('page control', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'navigation');
  const pc = p.locator('.docs__page .sg-pagecontrol').first(); await pc.scrollIntoViewIfNeeded(); await settle(p, 300);
  const hit = await pc.evaluate((c) => {
    const d = [...c.querySelectorAll('.sg-pagecontrol__dot')], r = d[3].getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const at = (x, y) => d.indexOf(document.elementFromPoint(x, y));
    const box = c.getBoundingClientRect(), row = [];
    for (let px = Math.ceil(box.left) + 1; px < box.right - 1; px++) row.push(at(px, box.top + box.height / 2));
    return { above: at(x, y - 10), below: at(x, y + 10), gap: at(r.right + 2, y), dead: row.filter((i) => i < 0).length, dot: [r.width, r.height] };
  });
  check('page control: a dot takes the pointer above, below and beside it, no dead gaps; it is still drawn 7 px', hit.above === 3 && hit.below === 3 && hit.gap === 3 && hit.dead === 0 && hit.dot[1] === 7, JSON.stringify(hit));
  /* (#600) the other pages' dots, plain and on glass: in a high-contrast theme opaque and in the secondary label
     colour, the plain ones 3:1 or more against the demo's surface (at 0.28 of the label colour they were about 2:1);
     in the default themes faded as before. The current dot is fully opaque and in the accent's text colour in every
     theme. The theme read from the page is the one this run asked for (Q) */
  const paint = await p.locator('.docs__page .sg-pagecontrol:not(.sg-pagecontrol--on-media)').evaluateAll((cs) => cs.slice(0, 2).map((c) => {
    const tok = (name) => { const s = document.createElement('span'); s.style.color = `var(${name})`; c.parentElement.append(s); const v = getComputedStyle(s).color; s.remove(); return v; };
    /* rgb()/rgba() (0–255), or color(srgb r g b / a) (0–1) */
    const rgb = (v) => { const n = v.match(/[\d.]+/g).map(Number), k = /^color\(srgb/.test(v) ? 255 : 1; return [n[0] * k, n[1] * k, n[2] * k, n[3] ?? 1]; };
    const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    /* the first painted background up the tree, if it is opaque (the demo's surface); a glass capsule's is not known */
    let ground = null;
    for (let e = c; e && !ground; e = e.parentElement) { const s = getComputedStyle(e); if (s.backgroundImage !== 'none' || (s.backdropFilter && s.backdropFilter !== 'none')) break; const b = rgb(s.backgroundColor); if (b[3] > 0) { if (b[3] === 1) ground = b; break; } }
    const dots = [...c.querySelectorAll('.sg-pagecontrol__dot')].map((d) => {
      const s = getComputedStyle(d), ink = rgb(s.color), a = +s.opacity * ink[3];
      const seen = ground && ink.slice(0, 3).map((v, i) => v * a + ground[i] * (1 - a)), [hi, lo] = seen ? [lum(seen), lum(ground)].sort((x, y) => y - x) : [];
      return { current: d.getAttribute('aria-current') === 'true', opacity: s.opacity, color: s.color, fill: s.backgroundColor, ratio: seen ? +((hi + 0.05) / (lo + 0.05)).toFixed(2) : null };
    });
    return { hc: !!c.closest('[data-sg-theme]')?.matches(`[data-sg-theme$="-hc"], [data-sg-contrast="more"]${matchMedia('(prefers-contrast: more)').matches ? ', [data-sg-contrast="system"]' : ''}`), glass: c.classList.contains('sg-pagecontrol--glass'), label: tok('--sg-label'), secondary: tok('--sg-label-secondary'), accent: tok('--sg-accent-text'), dots };
  }));
  check('page control: the other pages\' dots are opaque, in the secondary label colour and 3:1 or more on the page in a high-contrast theme, and faded to 0.28 in the default themes; the current dot is fully opaque (#600)',
    paint.length === 2 && paint.some((c) => c.glass) && paint.some((c) => !c.glass) && paint.every((c) => c.hc === /[?&]hc=1/.test(Q())) && paint.every((c) => {
      const others = c.dots.filter((d) => !d.current), current = c.dots.filter((d) => d.current);
      return others.length === 4 && current.length === 1 && current[0].opacity === '1' && current[0].color === c.accent && current[0].fill === c.accent
        && others.every((d) => (c.hc ? d.opacity === '1' && d.color === c.secondary && d.fill === c.secondary && (c.glass || d.ratio >= 3) : d.opacity === '0.28' && d.color === c.label && d.fill === c.label));
    }), JSON.stringify(paint));
  const cur = pc.locator('.sg-pagecontrol__dot[aria-current="true"]');
  await cur.focus(); const from = await cur.getAttribute('aria-label');
  await p.keyboard.press('ArrowRight');
  /* until the focus has left the dot it was on (the control moves it after its page changes) */
  await pw.until(p, (from) => { const a = document.activeElement; return !!a?.classList.contains('sg-pagecontrol__dot') && a.getAttribute('aria-label') !== from; }, from);
  const moved = await p.evaluate(() => { const a = document.activeElement; return { dot: a.classList.contains('sg-pagecontrol__dot'), current: a.getAttribute('aria-current'), name: a.getAttribute('aria-label'), ring: a.matches(':focus-visible') }; });
  check('page control: the focus is on the current dot and moves with the page, named by it', moved.dot && moved.current === 'true' && moved.name !== from && moved.ring, JSON.stringify({ from, ...moved }));
});

/* ================================================================ switch: click, drag, and travel both ways */
test('switch', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const sw = p.locator('.docs__page .sg-switch').first();
  const before = await sw.getAttribute('aria-checked');
  await sw.click();
  await pw.until(p, ([b]) => document.querySelector('.docs__page .sg-switch')?.getAttribute('aria-checked') !== b, [before]); await settle(p, 350);
  check('switch: click toggles', (await sw.getAttribute('aria-checked')) !== before);
  /* from the off side (the click above may have turned it on): a drag that turns it on has to be one */
  if ((await sw.getAttribute('aria-checked')) === 'true') { await sw.click(); await pw.until(p, () => document.querySelector('.docs__page .sg-switch')?.getAttribute('aria-checked') === 'false', null); await settle(p, 350); }
  const offBefore = await sw.getAttribute('aria-checked');
  const sb = await sw.boundingBox();
  const thumbLeft = () => sw.evaluate((e) => e.querySelector('.sg-switch__thumb').getBoundingClientRect().left);
  const left0 = await thumbLeft();
  await p.mouse.move(sb.x + 10, sb.y + sb.height / 2); await p.mouse.down();
  await p.mouse.move(sb.x + sb.width - 6, sb.y + sb.height / 2, { steps: 6 });
  /* held: a drag (not only the click a release would make), the thumb gone along with the hand */
  const held = await sw.evaluate((e) => ({ dragging: e.classList.contains('is-dragging'), drag: e.dataset.drag ?? null }));
  const moved = (await thumbLeft()) - left0;
  await p.mouse.up(); await settle(p, 350);
  check('switch: drag to the on side turns it on', offBefore === 'false' && held.dragging && moved > 4 && (await sw.getAttribute('aria-checked')) === 'true', JSON.stringify({ ...held, moved: +moved.toFixed(1) }));
  /* both directions: the thumb stretches toward travel and never leaves the rail; read every frame for 700 ms on purpose */
  const sw2 = p.locator('.docs__page .sg-switch').nth(1);
  const travel = async () => {
    const frames = await sw2.evaluate((e) => new Promise((res) => {
      const out = [], t0 = performance.now(), tr = e.getBoundingClientRect(), th = e.querySelector('.sg-switch__thumb');
      e.click();
      const f = () => { const r = th.getBoundingClientRect(); out.push([r.left - tr.left, tr.right - r.right, r.width]); if (performance.now() - t0 < 700) requestAnimationFrame(f); else res(out); };
      requestAnimationFrame(f);
    }));
    return { minL: Math.min(...frames.map((f) => f[0])), minR: Math.min(...frames.map((f) => f[1])), maxW: Math.max(...frames.map((f) => f[2])), endW: frames[frames.length - 1][2] };
  };
  const tOn = await travel(), tOff = await travel();
  const went = `on: gap L ${tOn.minL.toFixed(1)} R ${tOn.minR.toFixed(1)} stretch ${(tOn.maxW - tOn.endW).toFixed(1)} · off: gap L ${tOff.minL.toFixed(1)} R ${tOff.minR.toFixed(1)} stretch ${(tOff.maxW - tOff.endW).toFixed(1)}`;
  check('switch: on and off, the thumb stays inside the rail (a lively bounce may use some of the 2 px gap)', tOn.minL >= 0.5 && tOn.minR >= 0.5 && tOff.minL >= 0.5 && tOff.minR >= 0.5, went);
  check('switch: on and off travel alike — stretch toward travel, the same bounce', Math.abs(tOn.minR - tOff.minL) < 0.3 && tOn.maxW > tOn.endW + 2 && tOff.maxW > tOff.endW + 2 && Math.abs((tOn.maxW - tOn.endW) - (tOff.maxW - tOff.endW)) < 1, went, { timing: true });
});

/* ================================================================ switch with words: one toggle for each press */
test('switch with a label', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const sw = hook(p.locator('[data-demo="switch-label"]'), 'switch', 'alerts-sm');
  await sw.scrollIntoViewIfNeeded(); await settle(p, 300);
  await sw.evaluate((e) => { window.__flips = 0; new MutationObserver((m) => { window.__flips += m.length; }).observe(e, { attributes: true, attributeFilter: ['aria-checked'] }); });
  const after = async (act) => { await p.evaluate(() => { window.__flips = 0; }); await act(); await settle(p, 350); return { on: await sw.getAttribute('aria-checked'), flips: await p.evaluate(() => window.__flips) }; };
  const s = await sw.boundingBox(), y = s.y + s.height / 2, words = s.x + s.width + 24;
  const box = await sw.evaluate((e) => { const r = e.closest('label').getBoundingClientRect(); return { w: r.width, h: r.height }; });
  check('switch with a label: what a press toggles is at least 24 px high', box.h >= 24 && box.w > s.width, JSON.stringify(box));
  /* the click that ends a drag let go over the words must not toggle it again, and the next one must */
  const dragged = await after(async () => { await p.mouse.move(s.x + 8, y); await p.mouse.down(); await p.mouse.move(words, y, { steps: 8 }); await p.mouse.up(); });
  check('switch with a label: a drag let go over the words turns it on, once', dragged.on === 'true' && dragged.flips === 1, JSON.stringify(dragged));
  const clicked = await after(() => p.mouse.click(words, y));
  check('switch with a label: the next click on the words toggles it once', clicked.on === 'false' && clicked.flips === 1, JSON.stringify(clicked));
});

test('switch with a label: keys, and a reset in the click on the words', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const sw = hook(p.locator('[data-demo="switch-label"]'), 'switch', 'alerts-sm');
  await sw.scrollIntoViewIfNeeded(); await sw.focus();
  const at = () => sw.getAttribute('aria-checked'), seen = [await at()];
  for (const k of ['Space', 'Enter']) { await p.keyboard.press(k); await settle(p, 350); seen.push(await at()); }
  check('switch with a label: Space and Enter toggle it once each', seen.join() === 'false,true,false', seen.join());
  /* an app that resets the form from a handler further up, on the click on the words alone: the browser clicks the
     switch after it, and that click is of the press the reset came in */
  await sw.evaluate((e) => {
    const f = document.body.appendChild(Object.assign(document.createElement('form'), { id: 'e2e-form' }));
    e.setAttribute('form', f.id);
    window.__reset = (c) => { if (!e.contains(c.target) && e.closest('label').contains(c.target)) f.reset(); };
    document.body.addEventListener('click', window.__reset);
  });
  const r = await sw.boundingBox();
  await p.mouse.click(r.x + r.width + 24, r.y + r.height / 2); await settle(p, 350);
  const reset = await at();
  await p.evaluate(() => { document.body.removeEventListener('click', window.__reset); });
  await p.mouse.click(r.x + r.width + 24, r.y + r.height / 2); await settle(p, 350);
  check('switch with a label: a form reset in the click on its words leaves it at its default; the next click toggles', reset === 'false' && (await at()) === 'true', `${reset} → ${await at()}`);
  /* the handler also clicks the switch itself: that click acts, from the default (off), and the browser's own, of the
     click the reset came in, does not; with the click on the words cancelled there is none of the browser's. Of
     two on the words, one within the other, Firefox passes on the app's alone */
  for (const [name, how, clicks] of [['a reset and a click of the app\'s', 'own', 'acts,refused'], ['a cancelled click, a reset and a click of the app\'s', 'cancelled', 'acts'], ['a reset and a click of the app\'s on the words', 'words', 'acts,refused']]) {
    if ((await at()) === 'true') { await sw.focus(); await p.keyboard.press('Space'); await settle(p, 350); }
    await sw.evaluate((e, kind) => {
      window.__got = [];
      window.addEventListener('click', window.__hear = (c) => { if (c.target === e) window.__got.push(c.defaultPrevented ? 'refused' : 'acts'); });
      let once = true;
      document.body.addEventListener('click', window.__app = (c) => {
        if (!once || e.contains(c.target)) return;
        once = false;
        if (kind === 'cancelled') c.preventDefault();
        e.form.reset(); (kind === 'words' ? e.closest('label') : e).click();
      });
    }, how);
    await p.mouse.click(r.x + r.width + 24, r.y + r.height / 2); await settle(p, 350);
    const got = await p.evaluate(() => { document.body.removeEventListener('click', window.__app); window.removeEventListener('click', window.__hear); return window.__got.join(); });
    check(`switch with a label: ${name} in the click on its words: only the app's acts`, (got === clicks || (engine === 'firefox' && how === 'words' && got === 'acts')) && (await at()) === 'true', `${got} → ${await at()}`);
  }
});

/* ================================================================ controls under a plain disabled fieldset look disabled (#889) */
/* built from the library's classes, as a component writes them with nothing set: each once marked by its own option
   (data-disabled, aria-disabled) and once only disabled by a fieldset around it. What is drawn is dimmed alike, once */
test('controls under a disabled fieldset are dimmed as by their own option', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const kit = (own) => {
    const mark = (a) => (own ? ` ${a}` : ''), dis = own ? ' disabled' : '';
    return `<label class="sg-check"${mark('data-disabled="true"')}><input type="checkbox" class="sg-check__input" checked${dis}><span class="sg-check__box"></span><span class="sg-check__text" data-leaf="check">c</span></label>
      <div class="sg-field"${mark('data-disabled="true"')}><label class="sg-field__label" data-leaf="field label">l</label><div class="sg-field__control" style="width:160px"><input class="sg-field__input" value="v" data-leaf="field"${dis}><button type="button" class="sg-field__clear" data-gone="clear button"${dis}>x</button><span class="sg-field__adorn"><button type="button" class="sg-button sg-button--tinted" data-leaf="button in a field" disabled>go</button></span></div></div>
      <div class="sg-field"${mark('data-disabled="true"')}><label class="sg-field__label" data-leaf="select label">l</label><button type="button" class="sg-select" data-leaf="select" disabled>s</button></div>
      <div class="sg-stepper"${mark('data-disabled')}><button type="button" class="sg-stepper__btn" disabled>-</button><span class="sg-stepper__value" data-leaf="stepper number">2</span><button type="button" class="sg-stepper__btn" data-leaf="stepper button" disabled>+</button></div>
      <button type="button" class="sg-choice"${own ? ' aria-disabled="true"' : ''} data-leaf="choice">o</button>
      <span class="sg-chip sg-chip--removable"${mark('data-disabled="true"')}><span class="sg-chip__label" data-leaf="chip">t</span><button type="button" class="sg-chip__remove"${own ? ' disabled' : ''}>x</button></span>`;
  };
  await p.evaluate(([own, fs]) => document.querySelector('main').insertAdjacentHTML('afterbegin', `<div id="fsx" style="display:grid;gap:12px;padding:16px">
    <div id="fsx-own" style="display:flex;flex-wrap:wrap;gap:12px;align-items:center">${own}</div>
    <fieldset id="fsx-fs" disabled style="border:0;margin:0;padding:0;display:flex;flex-wrap:wrap;gap:12px;align-items:center">${fs}</fieldset>
    <fieldset id="fsx-legend" disabled style="border:0;margin:0;padding:0"><legend><label class="sg-check"><input type="checkbox" class="sg-check__input"><span class="sg-check__box"></span><span class="sg-check__text" data-leaf="check">c</span></label></legend></fieldset>
    <div id="fsx-live" style="display:flex;gap:12px;align-items:center">
      <div class="sg-field"><div class="sg-field__control" style="width:160px"><input class="sg-field__input" value="v" data-leaf="field"><span class="sg-field__adorn"><button type="button" class="sg-button sg-button--tinted" data-leaf="button in a field" disabled>go</button></span></div></div>
      <span class="sg-chip sg-chip--removable"><button type="button" disabled>i</button><span class="sg-chip__label" data-leaf="chip">t</span><button type="button" class="sg-chip__remove">x</button></span>
    </div></div>`), [kit(true), kit(false)]);
  const read = (id) => p.evaluate((id) => {
    const box = document.getElementById(id), o = {};
    for (const e of box.querySelectorAll('[data-leaf]')) { let v = 1; for (let n = e; n !== box; n = n.parentElement) v *= +getComputedStyle(n).opacity; o[e.dataset.leaf] = +v.toFixed(3); }
    for (const e of box.querySelectorAll('[data-gone]')) o[e.dataset.gone] = getComputedStyle(e).display;
    const c = box.querySelector('.sg-check'); if (c) o.cursor = getComputedStyle(c).cursor;
    return o;
  }, id);
  const own = await read('fsx-own'), fs = await read('fsx-fs'), legend = await read('fsx-legend'), live = await read('fsx-live');
  const dim = Object.entries(fs).filter(([k]) => k !== 'cursor' && k !== 'clear button');
  /* a high-contrast theme draws a disabled button and chip in a dashed edge, at full strength: the chip alone here,
     the button being in a field that is dimmed */
  const edged = /[?&]hc=1/.test(p.url()), want = (k) => (edged && k === 'chip' ? 1 : 0.42);
  check('under a disabled fieldset every control is dimmed once (0.42), its label and number too, and the clear button is not drawn', dim.length === 10 && dim.every(([k, v]) => v === want(k)) && fs['clear button'] === 'none' && fs.cursor === 'default', JSON.stringify(fs));
  check('…the same as each marked disabled by its own option', dim.every(([k, v]) => own[k] === v) && own.cursor === fs.cursor, JSON.stringify(own));
  check('a control in the fieldset\'s first legend stays live: not dimmed, a pointer over it', legend.check === 1 && legend.cursor === 'pointer', JSON.stringify(legend));
  check('a disabled button in a live field dims alone, and a disabled icon does not dim a chip that can be removed', live.field === 1 && live['button in a field'] === (edged ? 1 : 0.42) && live.chip === 1, JSON.stringify(live));
  await p.evaluate(() => document.getElementById('fsx').remove());
});

/* ================================================================ slider under a disabled fieldset, and enabled again */
test('slider under a disabled fieldset', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const demo = p.locator('[data-demo="slider-fieldset"]'), sl = hook(demo, 'slider', 'fieldset-slider');
  await sl.scrollIntoViewIfNeeded(); await settle(p, 300);
  const read = () => sl.evaluate((e) => ({ off: e.getAttribute('aria-disabled'), tab: e.tabIndex, faded: ['track', 'thumb'].every((k) => +getComputedStyle(e.querySelector(`.sg-slider__${k}`)).opacity * +getComputedStyle(e).opacity < 1), bubble: +getComputedStyle(e.querySelector('.sg-slider__bubble')).opacity, value: e.getAttribute('aria-valuenow') }));
  const press = async () => { const r = await sl.boundingBox(); await p.mouse.click(r.x + r.width * 0.8, r.y + r.height / 2); await settle(p, 300); return read(); };
  const before = await read(), off = await press();
  check('slider in a disabled fieldset: dimmed, no value shown over it, no tab stop, and a press sets nothing', off.bubble === 0 && off.off === 'true' && off.tab === -1 && off.faded && off.value === before.value, JSON.stringify(off));
  await hook(demo, 'switch', 'fieldset-off').click(); await settle(p, 350);
  const on = await press();
  check('slider: works once the fieldset is enabled', on.off === null && on.tab === 0 && !on.faded && on.value !== before.value, JSON.stringify(on));
  /* disabled while the keyboard is on it: the focus stays, in a ring no part of the dimming reaches, and Tab goes on. It
     is reached by Tab: Firefox draws no ring on what a press focused, a key pressed after it or not */
  const tab = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
  await hook(p.locator('[data-demo="slider-fieldset"]'), 'switch', 'fieldset-off').focus(); await p.keyboard.press(tab); await p.keyboard.press('ArrowRight'); await settle(p, 300);
  await sl.evaluate((e) => { e.closest('fieldset').disabled = true; }); await settle(p, 300);
  const held = await sl.evaluate((e) => {
    const c = getComputedStyle(e, '::after'), th = e.querySelector('.sg-slider__thumb').getBoundingClientRect(), box = e.getBoundingClientRect();
    return { focused: document.activeElement === e, ring: c.outlineStyle, width: parseFloat(c.outlineWidth), opacity: +c.opacity * +getComputedStyle(e).opacity,
      off: +(box.left + parseFloat(c.left) + parseFloat(c.marginLeft) + parseFloat(c.translate) - th.left).toFixed(1), off2: +(box.top + parseFloat(c.top) - th.top).toFixed(1) };
  });
  check('slider disabled while focused by the keyboard: it keeps the focus, in an undimmed ring around the thumb', held.focused && held.ring !== 'none' && held.width >= 2 && held.opacity === 1 && Math.abs(held.off) <= 0.5 && Math.abs(held.off2) <= 0.5, JSON.stringify(held));
  await p.keyboard.press(tab);
  check('slider disabled while focused: Tab goes on from it', !(await sl.evaluate((e) => e === document.activeElement)));
  /* disabled in the middle of a drag, by the fieldset or by its own option: let go of at once, and what is drawn for a
     disabled one (the hole in the track, the ring) sits on the thumb at rest, at both ends and right to left */
  for (const dir of ['ltr', 'rtl']) for (const end of [0, 1]) {
    await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
    await sl.evaluate((e) => { e.closest('fieldset').disabled = false; }); await settle(p, 300); await sl.scrollIntoViewIfNeeded();
    const r = await sl.boundingBox(), y = r.y + r.height / 2;
    await p.mouse.move(r.x + r.width / 2, y); await p.mouse.down(); await p.mouse.move(r.x + r.width * 0.7, y); await p.mouse.move(r.x + (end ? r.width + 20 : -20), y); await settle(p, 100);
    const drag = await sl.evaluate((e) => e.classList.contains('is-active'));
    await sl.evaluate((e) => { e.closest('fieldset').disabled = true; }); await settle(p, 900);
    const rest = await sl.evaluate((e) => {
      const th = e.querySelector('.sg-slider__thumb').getBoundingClientRect(), box = e.getBoundingClientRect(), i = document.createElement('i');
      i.style.cssText = 'position:absolute;top:4px;left:var(--_mid);width:24px;height:24px;margin-left:-12px;translate:var(--_go) 0'; e.append(i);
      const s = i.getBoundingClientRect(); i.remove();
      return { held: e.classList.contains('is-active'), size: [+th.width.toFixed(1), +th.height.toFixed(1)], off: [+(s.left - th.left).toFixed(1), +(s.top - th.top).toFixed(1)], at: +((th.left + th.width / 2 - box.left) / box.width).toFixed(2), bubble: +getComputedStyle(e.querySelector('.sg-slider__bubble')).opacity };
    });
    const was = await sl.getAttribute('aria-valuenow');
    await sl.evaluate((e) => { e.closest('fieldset').disabled = false; }); await settle(p, 100);
    await p.mouse.move(r.x + r.width / 2, y); await p.mouse.up(); await settle(p, 100);
    check(`slider disabled in the middle of a drag, ${dir}, at the ${end ? 'right' : 'left'}: let go of, its thumb at rest where the ring goes; enabled again, the drag does not go on`,
      drag && !rest.held && rest.bubble === 0 && rest.size.every((x) => x === 24) && rest.off.every((x) => Math.abs(x) <= 0.5) && rest.at === end && (await sl.getAttribute('aria-valuenow')) === was, JSON.stringify({ drag, ...rest, was, now: await sl.getAttribute('aria-valuenow') }));
  }
  await p.evaluate(() => { document.documentElement.dir = 'ltr'; });
});

/* ================================================================ slider: drag, End, and the focus ring after a mouse press */
test('slider', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  /* pressed where it is drawn: brought into view first, as the page above it may grow */
  const sl = p.locator('.sg-slider').first();
  await sl.scrollIntoViewIfNeeded(); await settle(p, 300);
  const slb = await sl.boundingBox();
  await p.mouse.move(slb.x + slb.width * 0.2, slb.y + slb.height / 2); await p.mouse.down();
  await p.mouse.move(slb.x + slb.width * 0.8, slb.y + slb.height / 2, { steps: 8 });
  const bubble = sl.locator('.sg-slider__bubble');
  /* the bubble fades in over 140 ms: waited for while held, up to 3 s, as a runner drawing a frame every few hundred ms
     (#299) is slow to start the fade; read in the same frame as the slider's held state */
  const { shown: up, bubbleOp } = await bubble.evaluate((e) => new Promise((res) => {
    const t0 = performance.now();
    const f = () => { const o = +getComputedStyle(e).opacity, held = e.closest('.sg-slider').classList.contains('is-active');
      if (held && o > 0.5) res({ shown: true, bubbleOp: o }); else if (performance.now() - t0 > 3000) res({ shown: false, bubbleOp: o, held }); else requestAnimationFrame(f); };
    f();
  }));
  await p.mouse.up();
  const sv = +(await sl.getAttribute('aria-valuenow'));
  check('slider: drag sets the value, bubble shows while held', sv >= 75 && sv <= 85 && up && +bubbleOp > 0.5, `value ${sv}, bubble ${bubbleOp}, shown within 3 s ${up}`);
  await sl.focus(); await p.keyboard.press('End');
  check('slider: End key → max', (await sl.getAttribute('aria-valuenow')) === '100');
  /* a press with the mouse focuses the slider without the keyboard ring (the press focuses it by script, which reads as
     keyboard focus); the first key brings the ring back, and the bubble shows the value for a moment (1 s) */
  await p.locator('.docs__page h1').first().click();   /* away from the slider (which scrolls the page up) */
  await sl.scrollIntoViewIfNeeded(); await settle(p, 300);
  const r = await sl.boundingBox();
  await p.mouse.click(r.x + r.width * 0.4, r.y + r.height / 2); await settle(p, 250);
  const ring = () => sl.evaluate((e) => ({ focused: document.activeElement === e, outline: getComputedStyle(e.querySelector('.sg-slider__thumb')).outlineStyle, bubble: +getComputedStyle(e.querySelector('.sg-slider__bubble')).opacity }));
  const pressed = await ring(), v0 = await sl.getAttribute('aria-valuenow');
  /* the key's bubble, in the page, in ms after the key: when it has come in, the last frame it was still up, and when
     it has gone again (it stays 1 s: a bubble that only flashed, or lingered, fails) */
  await sl.evaluate((e) => {
    const b = e.querySelector('.sg-slider__bubble'), o = () => +getComputedStyle(b).opacity;
    window.__bubble = null; window.__seen = [];
    e.addEventListener('keydown', () => {
      /* shownAt: the frame before the first that saw it up (it came between the two; a runner that draws late does not
         make it late); goneAt: the first frame that saw it gone */
      const t0 = performance.now(); let shownAt = null, upTo = null, prev = 0;
      const f = () => { const t = performance.now() - t0, v = o(); window.__seen.push([Math.round(t), +v.toFixed(3)]);
        if (v > 0.9) { if (shownAt === null) shownAt = prev; upTo = t; }
        prev = t;
        if (window.__bubble) { /* judged: only recorded on, up to the read after it */ } else if (shownAt !== null && v < 0.01) window.__bubble = { shownAt: Math.round(shownAt), upTo: Math.round(upTo), goneAt: Math.round(t) }; else if (t > 6000) window.__bubble = { shownAt, upTo, goneAt: null }; if (!window.__seenAll) requestAnimationFrame(f); };
      window.__seenAll = false; requestAnimationFrame(f);
    }, { once: true });
  });
  await p.keyboard.press('ArrowLeft');
  /* until the bubble has come in, then read */
  await pw.until(p, () => +getComputedStyle(document.querySelector('.sg-slider .sg-slider__bubble')).opacity > 0.9, null);
  const keyed = { ...(await ring()), value: await sl.getAttribute('aria-valuenow') };
  await pw.until(p, () => window.__bubble !== null, null, { max: 7000 });
  const bubbleTimes = (await p.evaluate(() => window.__bubble)) ?? { shownAt: null, goneAt: null };
  const later = await ring();
  /* the opacity in each frame as it changed, on past that read, for a failure to show (FLAKES.md, 2026-12-18) */
  const seen = await p.evaluate(() => { window.__seenAll = true; return window.__seen.filter(([, v], i, a) => !i || v !== a[i - 1][1] || v !== a[i + 1]?.[1]); });
  /* Firefox keeps a focus that began with the pointer out of :focus-visible when keys follow, for every element: there
     the ring stays off, as the browser decides */
  const ringBack = engine === 'firefox' || (keyed.outline !== 'none' && later.outline !== 'none');
  /* the bubble not up before the key; the key moved the value; the bubble up within 250 ms of it and gone by 1.5 s,
     as the suite read it before (250 ms after the key, then 1.2 s later, and the reads between), and up for 500 ms in between */
  const moment = bubbleTimes.shownAt !== null && bubbleTimes.shownAt < 250 && bubbleTimes.upTo - bubbleTimes.shownAt >= 500 && bubbleTimes.goneAt !== null && bubbleTimes.goneAt <= 1500;
  check('slider: a mouse press shows no focus ring; a key brings it back with the value bubble, which goes after a moment', pressed.focused && pressed.outline === 'none' && pressed.bubble < 0.01 && keyed.value !== v0 && ringBack && keyed.bubble > 0.9 && moment && later.bubble < 0.01, JSON.stringify({ pressed, v0, keyed, bubbleTimes, later, seen }));
});

/* ================================================================ segmented control */
test('segmented control', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const seg = p.locator('.docs__page .sg-segmented').first();
  await seg.locator('.sg-segmented__item').nth(3).click(); await settle(p, 900);
  const si = await seg.locator('.sg-segmented__indicator').boundingBox(), s3 = await seg.locator('.sg-segmented__item').nth(3).boundingBox();
  check('segmented: indicator lands on the chosen segment', Math.abs(si.x - s3.x) < 1.5 && Math.abs(si.width - s3.width) < 1.5);
  /* segments take the small-control text role at both sizes (§2: control-sm is for small buttons, segments and chips); sm
     was 13 px */
  const f = await p.evaluate(() => { const probe = document.createElement('span'); probe.style.fontSize = 'var(--sg-text-control-sm-size)'; document.querySelector('.docs__page').append(probe); const want = getComputedStyle(probe).fontSize; probe.remove();
    return { want, md: getComputedStyle(document.querySelector('.docs__page .sg-segmented:not(.sg-segmented--sm) .sg-segmented__item')).fontSize, sm: getComputedStyle(document.querySelector('.docs__page .sg-segmented--sm .sg-segmented__item')).fontSize }; });
  check('segmented: the text is the control-sm role at both sizes', f.md === f.want && f.sm === f.want, JSON.stringify(f));
});

/* ================================================================ text field */
test('text field', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const field = p.locator('.docs__page input.sg-field__input').first();   /* the page's, not the sidebar's search */
  await field.fill('헤론');
  /* filled (the clear button needs text to clear) before it is pressed */
  const filled = await field.inputValue();
  await p.locator('.docs__page .sg-field__clear').first().click();
  check('text field: clear button empties the field and keeps focus', filled === '헤론' && (await field.inputValue()) === '' && (await field.evaluate((e) => e === document.activeElement)));
});

/* ================================================================ chips: a disabled chip is dimmed, keeps the default cursor, does not
   light up on hover, press in or toggle (its demo would toggle it); a chosen chip keeps its tint under the pointer (#167) */
test('chips', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const off = p.locator('.docs__page .sg-chip:disabled').first(), on = p.locator('.docs__page .sg-chip[aria-pressed="true"]').first();
  await off.scrollIntoViewIfNeeded(); await p.mouse.move(0, 0); await settle(p, 200);
  const bg = (l) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  const look = await off.evaluate((e) => ({ opacity: getComputedStyle(e).opacity, cursor: getComputedStyle(e).cursor }));
  /* in high contrast it is not dimmed: a dashed edge says so (#608 R-100, parts.spec.mjs) */
  check('chip: a disabled chip is dimmed (in high contrast, edged with dashes instead), with the default cursor', look.opacity === (/[?&]hc=1/.test(Q()) ? '1' : '0.42') && look.cursor === 'default', JSON.stringify(look));
  const [offBg, onBg] = [await bg(off), await bg(on)];
  await off.hover(); await settle(p, 250); const offHover = await bg(off);
  await on.hover(); await settle(p, 250); const onHover = await bg(on);
  check('chip: hover — a disabled chip stays as it is, a chosen chip keeps its tint', offHover === offBg && onHover === onBg, JSON.stringify({ offBg, offHover, onBg, onHover }));
  const b = await off.boundingBox();
  /* held down, until any press it began has run (a press in would show at its end) */
  await p.mouse.move(b.x + 10, b.y + 10); await p.mouse.down(); await settle(p, 150);
  const scale = await off.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await p.mouse.up(); await settle(p, 100);
  check('chip: a disabled chip does not press in or toggle', Math.abs(scale - 1) < 0.005 && (await off.getAttribute('aria-pressed')) === 'false', `scale ${scale}, aria-pressed ${await off.getAttribute('aria-pressed')}`);
});

/* ================================================================ pale fills in high contrast (#600): a control drawn by a pale fill alone (a
   tinted or neutral button, a chip, a pill tab, AvatarGroup's "+N") takes the surface's 1 px edge in a high-contrast
   theme, and what is chosen keeps its 1.5 px outline; in the default themes none of them has an edge (the "+N" keeps
   the group's ring, as the portrait before it; a chosen pill its raised face). Each shadow is compared with the same declaration computed beside
   it, so the theme's own colours are what is read. The theme read from the page is the one this run asked for (Q) */
test('pale fills in high contrast', async ({ newPage }) => {
  const p = await newPage();
  const hc = /[?&]hc=1/.test(Q());
  const look = (loc) => loc.evaluateAll((es) => es.filter((e) => e.getClientRects().length).map((e) => {
    const as = (v) => { const s = document.createElement('span'); s.style.boxShadow = v; e.append(s); const r = getComputedStyle(s).boxShadow; s.remove(); return r; };
    return {
      kind: ['sg-button--tinted', 'sg-button--neutral', 'sg-button--filled', 'sg-button--plain'].find((c) => e.classList.contains(c)) ?? '',
      chosen: ['aria-pressed', 'aria-checked', 'aria-selected'].some((a) => e.getAttribute(a) === 'true'),
      shadow: getComputedStyle(e).boxShadow, edge: as('inset 0 0 0 1px var(--sg-separator-strong)'), outline: as('var(--sg-selection-outline)'),
      /* the element before it: for "+N", the last portrait, which wears the group's ring */
      before: e.previousElementSibling ? getComputedStyle(e.previousElementSibling).boxShadow : '',
      hc: !!e.closest('[data-sg-theme]')?.matches('[data-sg-theme$="-hc"], [data-sg-contrast="more"]'),
    };
  }));
  /* a control that is not chosen: the edge in high contrast, no shadow otherwise */
  const pale = (x) => x.hc === hc && x.edge !== 'none' && x.shadow === (hc ? x.edge : 'none');
  /* one that is chosen: the theme's selection outline, a real 1.5 px line, in high contrast */
  const outlined = (x) => /1\.5px/.test(x.outline) && /inset/.test(x.outline) && x.outline !== x.edge && x.shadow === x.outline;
  const brief = (xs) => JSON.stringify(xs.map((x) => ({ kind: x.kind || undefined, chosen: x.chosen || undefined, shadow: x.shadow, hc: x.hc })));

  await go(p, 'buttons');
  const buttons = await look(p.locator('#demo-variants > .demo .sg-button'));
  const of = (kind) => buttons.filter((b) => b.kind === kind);
  check(`buttons: tinted and neutral ${hc ? 'take the 1 px edge in high contrast' : 'have no edge in a default theme'}; filled and plain have none (#600)`,
    of('sg-button--tinted').length === 2 && of('sg-button--neutral').length === 1 && [...of('sg-button--tinted'), ...of('sg-button--neutral')].every(pale)
      && of('sg-button--filled').length === 2 && of('sg-button--plain').length === 1 && [...of('sg-button--filled'), ...of('sg-button--plain')].every((b) => b.hc === hc && b.shadow === 'none'), brief(buttons));

  await go(p, 'inputs');
  /* one that is not available has a dashed edge of its own in high contrast */
  const chips = await look(p.locator(`.docs__page .sg-chip${hc ? ':not(:disabled, [data-disabled])' : ''}`));
  check(`chips: one that is not chosen ${hc ? 'takes the 1 px edge in high contrast, a chosen one keeps its 1.5 px outline' : 'has no edge in a default theme, nor a chosen one'} (#600)`,
    chips.filter((c) => !c.chosen).length >= 6 && chips.filter((c) => c.chosen).length >= 2 && chips.filter((c) => !c.chosen).every(pale)
      && chips.filter((c) => c.chosen).every((c) => c.hc === hc && (hc ? outlined(c) : c.shadow === 'none')), brief(chips));

  await go(p, 'navigation');
  const pills = await look(p.locator('[data-demo="tabs-pill"] .sg-tabs--pill .sg-tabs__tab'));
  check(`pill tabs: the ones not chosen have no edge of their own, their groove has; the chosen one keeps its ${hc ? '1.5 px outline in high contrast' : 'raised face'} (#611)`,
    pills.filter((t) => !t.chosen).length >= 5 && pills.filter((t) => t.chosen).length === 1 && pills.filter((t) => !t.chosen).every((t) => t.shadow === 'none')
      && await p.locator('[data-demo="tabs-pill"] [role="tablist"]').evaluate((e) => getComputedStyle(e).boxShadow !== 'none')
      && pills.filter((t) => t.chosen).every((t) => t.hc === hc && (hc ? outlined(t) : t.shadow !== 'none' && t.shadow !== t.edge)), brief(pills));

  await go(p, 'lists');
  const more = await look(p.locator('[data-demo="avatar-group"] .sg-avatar-group__more'));
  check(`avatar group: "+N" ${hc ? 'takes the 1 px edge in high contrast' : 'keeps the group\'s ring in a default theme'} (#600)`,
    more.length >= 2 && more.every((m) => m.hc === hc && m.before !== 'none' && m.before !== '' && m.edge !== m.before && m.shadow === (hc ? m.edge : m.before)), JSON.stringify(more));
});

/* ================================================================ menu: opened with the arrow key (R-479) */
test('menu: ArrowDown opens it', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const btn = hook(p, 'button', 'directions'), menu = p.locator('.sg-menu'), top = () => p.evaluate(() => document.scrollingElement.scrollTop);
  await btn.focus();
  const was = await top();
  await p.keyboard.press('ArrowDown');
  await shown(p, menu);
  const first = await menu.locator('[role^=menuitem]').first().evaluate((el) => el === document.activeElement);
  check('menu: ArrowDown on its closed button opens it, the focus on the first item, and the page does not scroll', first && await top() === was, `focus on the first ${first}, page ${was} -> ${await top()}`);
});

/* ================================================================ menu: the bloom, the keys */
test('menu', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const dirBtn = hook(p, 'button', 'directions'), menu = p.locator('.sg-menu');
  /* its size as the bloom starts and 16 ms in, read on the bloom's own clock: a fixed 80 ms after the click read 1.01 on
     a busy CI runner, the bloom already past full size */
  const early = await dirBtn.evaluate((btn) => new Promise((res) => {
    btn.click();
    let n = 0;
    const f = () => {
      const m = document.querySelector('.sg-menu'), anims = m ? m.getAnimations().filter((a) => a.playState === 'running') : [];
      if (!anims.length) { if (++n < 10) requestAnimationFrame(f); else res([NaN, NaN]); return; }
      const at = (t) => { anims.forEach((a) => { a.pause(); a.currentTime = t * a.playbackRate; }); return new DOMMatrix(getComputedStyle(m).transform).a; };
      const out = [at(0), at(16)];
      anims.forEach((a) => a.play());
      res(out);
    };
    requestAnimationFrame(f);
  }));
  await settle(p, 600);
  const menuBox = await menu.boundingBox(), btnBox = await dirBtn.boundingBox();
  check('menu: blooms from the anchor (scaled < 1 early, placed below it)', early.every((a) => a < 0.98) && menuBox.y >= btnBox.y + btnBox.height, `early scale ${early.map((a) => a.toFixed(2)).join(', ')}`);
  /* snappy enough, in two parts that do not depend on how fast the runner draws:
     - it starts at once: the panel is there with its bloom running within two frames of the click (what happens before
       the bloom, placing and focusing, would show here);
     - the curve: how long the bloom takes to reach 90 % of the size and full opacity, read on its animations' own clock
       (paused and stepped 2 ms at a time, playback rate included). By wall clock a loaded Firefox runner read 113–176 ms
       for the same curve; frame pacing as such is perf.mjs's */
  await p.keyboard.press('Escape'); await gone(p, menu);
  const bloom = await p.evaluate(() => new Promise((res) => {
    const btn = document.querySelector('button[data-case="directions"]');
    btn.click();
    let n = 0;
    const f = () => {
      n++;
      try {
        const m = document.querySelector('.sg-menu'), anims = m ? m.getAnimations().filter((a) => a.playState === 'running') : [];
        if (!anims.length) { if (n < 10) requestAnimationFrame(f); else res({ onset: n, t90: 9999 }); return; }
        anims.forEach((a) => a.pause());
        let t = 0;
        for (; t <= 1000; t += 2) {
          anims.forEach((a) => { a.currentTime = t * a.playbackRate; });   /* t is time seen; a slowed bloom takes longer */
          if (new DOMMatrix(getComputedStyle(m).transform).d >= 0.9 && +getComputedStyle(m).opacity > 0.95) break;
        }
        anims.forEach((a) => { try { a.finish(); } catch { a.cancel(); } });
        res({ onset: n, t90: t });
      } catch (e) { res({ onset: n, t90: 9999, error: String(e) }); }
    };
    requestAnimationFrame(f);
  }));
  const t90 = bloom.t90;
  check('menu: blooms from the click on: running within two frames', bloom.onset <= 2, `frame ${bloom.onset}${bloom.error ? ` (${bloom.error})` : ''}`, { timing: true });
  check('menu: reaches 90 % size (and full opacity) within ~150 ms', t90 <= 170, `${t90.toFixed(0)} ms`);
  check('menu: focus moves into the menu', await p.evaluate(() => document.activeElement?.classList.contains('sg-menu__item')));
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter');
  const chose = await gone(p, menu);
  check('menu: Enter selects and closes; focus returns to the button', chose && (await menu.count()) === 0 && (await dirBtn.evaluate((e) => e === document.activeElement)));
  await dirBtn.click(); const reopened = await shown(p, menu); await p.keyboard.press('Escape'); const escaped = await gone(p, menu);
  check('menu: Esc closes', reopened && escaped && (await menu.count()) === 0);
});

/* ================================================================ popover width (#132): the demo sets 360 px, past the 340 px a popover
   fitting its content stops at; a screen narrower than that plus the 12 px gutters caps it (at 390 px, one with a
   classic scrollbar: 375 less 24). Gutters measured against the view less a classic scrollbar */
test('popover width', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const infoBtn = hook(p, 'button', 'info');
  const pop = p.locator('.sg-portal .sg-popover');
  await infoBtn.click(); await shown(p, pop);
  const measure = async () => ((await pop.count()) === 1 ? pop.evaluate((e) => { const r = e.getBoundingClientRect(), vw = document.documentElement.clientWidth; return { w: e.offsetWidth, l: Math.round(r.left), r: Math.round(vw - r.right), vw }; }) : null);
  const wide = await measure();
  await p.setViewportSize({ width: 390, height: 900 }); await settle(p, 400);
  const phone = await measure();
  await p.setViewportSize({ width: 300, height: 900 }); await settle(p, 400);
  const narrow = await measure();
  check('popover: width sets its width, past the 340 px of a content-sized one', wide?.w === 360 && !!phone && phone.w === Math.min(360, phone.vw - 24), `1280: ${JSON.stringify(wide)}, 390: ${JSON.stringify(phone)}`);
  check('popover: …never wider than the screen less 12 px each side', narrow && narrow.w === narrow.vw - 24 && narrow.l >= 11 && narrow.r >= 11, JSON.stringify(narrow));
});

/* ================================================================ the visual viewport (#191), Chromium only (no other engine takes a page
   scale here): zoomed to 2× and panned (a wheel over a zoomed page moves the visual viewport inside the window first;
   else a pinch about a point does), then the page scrolled so that the menu's button is 48 px above the bottom of the
   part shown. The window has room below the button, the part shown does not: the menu opens above it, inside the part
   shown and on its button. A pan and a zoom while it is open neither place it again nor take it off its button
   (Chromium measures client boxes from the window, so neither moves the button in the menu's frame: following a moving
   anchor is left to the unit tests). The fixture is checked first (a zoom with no pan, or no page scroll, would not
   tell the origins apart); a spacer above the page gives the page room to scroll */
test('menu in a zoomed visual viewport', async ({ newPage }) => {
  if (engine !== 'chromium') skip('menu, zoomed in', `${engine} takes no page scale here`);
  const p = await newPage();
  await go(p, 'overlays');
  const dirBtn = hook(p, 'button', 'directions'), menu = p.locator('.sg-menu');
  /* the menu's height, opened as it is at rest */
  await dirBtn.click(); const opened = await shown(p, menu);
  const h = opened ? (await menu.boundingBox()).height : NaN;
  await p.keyboard.press('Escape'); await gone(p, menu);
  const cdp = await p.context().newCDPSession(p);
  const frames = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const zoom = async (s) => {
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: s });
    const got = await pw.until(p, (k) => Math.abs(visualViewport.scale - k) < 0.05, s);
    await frames();
    return got;
  };
  const read = () => dirBtn.evaluate((b) => {
    const m = document.querySelector('.sg-portal .sg-menu'), r = b.getBoundingClientRect(), v = visualViewport;
    const box = m?.getBoundingClientRect();
    return {
      a: { top: r.top, bottom: r.bottom }, scrollY, ih: innerHeight,
      v: { l: v.offsetLeft, t: v.offsetTop, r: v.offsetLeft + v.width, b: v.offsetTop + v.height, s: v.scale },
      m: box ? { l: box.left, t: box.top, r: box.right, b: box.bottom, side: m.dataset.side } : null,
    };
  });
  await p.evaluate(() => {
    const d = document.createElement('div'); d.dataset.e2eSpacer = ''; d.style.height = '1200px';
    document.body.prepend(d);
  });
  /* a wheel over the zoomed page, and its pan, which pw.quiet does not see (the visual viewport's own scroll): from
     the wheel, until where the part shown is (the visual viewport's offsets, the page's scroll) has changed and then
     held for 150 ms, or not changed at all within 500 ms (the open menu may lock the page's scroll, below) */
  const wheel = async (dy) => {
    await p.mouse.move(40, 40);
    await p.evaluate(() => { const at = () => [visualViewport.offsetLeft, visualViewport.offsetTop, scrollX, scrollY].join(); window.__vv = { at, k: at(), t: performance.now(), moved: false }; });
    await p.mouse.wheel(0, dy);
    await pw.until(p, () => { const vv = window.__vv, k = vv.at(), now = performance.now(); if (k !== vv.k) { vv.k = k; vv.t = now; vv.moved = true; } return now - vv.t > (vv.moved ? 150 : 500); }, null);
    await settle(p, 300); await frames();
  };
  await dirBtn.scrollIntoViewIfNeeded();
  let zoomed2 = await zoom(2);
  await wheel(200);
  if (await p.evaluate(() => visualViewport.offsetTop < 1)) {
    await zoom(1);
    const pinch = { x: 640, y: 300, scaleFactor: 2, gestureSourceType: 'mouse' };
    await cdp.send('Input.synthesizePinchGesture', pinch).catch(() => {});
    zoomed2 = await pw.until(p, () => visualViewport.scale > 1.9, null);
    await frames();
  }
  /* the button 48 px above the bottom of the part shown, by the page's own scroll */
  const v0 = await read();
  await p.evaluate((dy) => scrollBy(0, dy), v0.a.bottom - (v0.v.b - 48)); await settle(p, 200); await frames();
  const f = await read();
  const fixture = zoomed2 && f.v.t > 0 && f.scrollY > 0 && Math.abs(f.v.b - f.a.bottom - 48) < 3
    && f.ih - f.a.bottom > h + 20;
  await dirBtn.evaluate((b) => b.click()); await shown(p, menu, 3000);
  const o = await read();
  const inside = (q) => !!q.m && q.m.l >= q.v.l + 11 && q.m.r <= q.v.r - 11
    && q.m.t >= q.v.t + 11 && q.m.b <= q.v.b - 11;
  const onIt = (q) => !!q.m && q.m.side === 'top' && Math.abs(q.m.b - (q.a.top - 8)) < 1;
  check('menu, zoomed in and panned: opens above its button, inside the part shown (the window had room below)',
    fixture && inside(o) && onIt(o), JSON.stringify({ fixture: f, open: o }));
  await wheel(-60);
  const panned = await read();
  const zoomed15 = await zoom(1.5);
  const zoomed = await read();
  const moved = panned.v.t !== o.v.t || panned.scrollY !== o.scrollY;
  /* the wheel may not pan while the open menu locks the page's scroll; whether it moved is reported, not required
     (following a pan is covered by the unit tests: Chromium does not move a document anchor in the panel's frame) */
  check('menu, zoomed in: a pan and a zoom while it is open leave it above its button',
    zoomed15 && onIt(panned) && onIt(zoomed), JSON.stringify({ moved, panned, zoomed }));
});

/* ================================================================ dialog */
test('dialog', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const dlg = p.locator('[role=alertdialog]'), within = () => p.evaluate(() => !!document.activeElement?.closest('[role=alertdialog]'));
  await hook(p, 'button', 'delete-place').click(); await shown(p, dlg);
  check('dialog: opens modal with focus inside', (await dlg.count()) === 1 && await within());
  /* inside after every press, not only the last */
  let inside = 0;
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); inside += (await within()) ? 1 : 0; }
  check('dialog: Tab stays inside', inside === 3);
  /* a click on the panel's blank space (beside the title) leaves the focus in the panel, not on the page */
  const d = await p.locator('.sg-dialog').boundingBox(), t = await p.locator('.sg-dialog__title').boundingBox();
  await p.mouse.click(d.x + d.width - 30, t.y + t.height / 2); await settle(p, 50);
  const at = await p.evaluate(() => (document.activeElement?.closest('[role=alertdialog]') ? 'inside' : document.activeElement?.tagName));
  await p.keyboard.press('Tab');
  check('dialog: a click on its blank space keeps the focus in it, and Tab goes on inside', at === 'inside' && await within(), at);
  check('dialog: page scroll locked', await p.evaluate(() => document.body.style.overflow === 'hidden'));
  await p.keyboard.press('Escape');
  /* until the exit animation has finished and the scroll is unlocked (up to 3 s) */
  await pw.until(p, () => !document.querySelector('[role=alertdialog]') && document.body.style.overflow !== 'hidden', null); await settle(p, 300);
  check('dialog: Esc closes and unlocks scroll', (await dlg.count()) === 0 && await p.evaluate(() => document.body.style.overflow !== 'hidden'));
});

/* ================================================================ sheet */
test('sheet', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const sheet = p.locator('.sg-sheet'), edit = hook(p, 'button', 'edit-place');
  /* centred on a wide screen, it is a dialog: no grabber, and its header does not drag it */
  await edit.click(); await shown(p, sheet); await settle(p);
  {
    const at = await sheet.boundingBox(), bar = await p.locator('.sg-sheet__grabber').evaluate((e) => getComputedStyle(e, '::before').content);
    const head = await p.locator('.sg-sheet__header').boundingBox(), x = head.x + head.width / 2, y = head.y + 6;
    await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 300, { steps: 6 });
    const held = await sheet.boundingBox(); await p.mouse.up(); await settle(p, 300);
    check('sheet: centred on a wide screen it has no grabber and does not drag (#611)', bar === 'none' && Math.abs(held.y - at.y) < 1 && (await sheet.count()) === 1, JSON.stringify({ bar, at: at.y, held: held.y }));
  }
  check('sheet: opens', (await sheet.count()) === 1);
  {
    const g = await p.locator('.sg-sheet__grabber').boundingBox();
    await p.mouse.click(g.x + 30, g.y + g.height / 2); await settle(p, 50);
    check('sheet: a click on its blank space keeps the focus in it', await p.evaluate(() => !!document.activeElement?.closest('.sg-sheet')), await p.evaluate(() => document.activeElement?.tagName));
  }
  /* a switch dragged inside the sheet, out to the right, then down past the sheet: it lets go and nothing sticks */
  {
    const s1 = hook(sheet, 'switch', 'pin-to-map'), before1 = await s1.getAttribute('aria-checked');
    const r = await s1.boundingBox(), sb = await sheet.boundingBox();
    await p.mouse.move(r.x + r.width - 8, r.y + r.height / 2); await p.mouse.down();
    await p.mouse.move(sb.x + sb.width + 80, r.y + r.height / 2, { steps: 8 });
    await p.mouse.move(sb.x + sb.width + 80, sb.y + sb.height + 50, { steps: 8 });
    await p.mouse.move(r.x + 6, sb.y + sb.height + 50, { steps: 10 });
    /* where the thumb rests for a state: off → left edge at 2 px, on → right edge 2 px from the end */
    const thumbGap = (e) => { const t = e.querySelector('.sg-switch__thumb').getBoundingClientRect(), r = e.getBoundingClientRect(); return { left: +(t.left - r.left).toFixed(1), right: +(r.right - t.right).toFixed(1) }; };
    /* still held: until the thumb has gone home */
    await settle(p, 300);
    const midDrag = await s1.evaluate((e, g) => ({ dragging: e.classList.contains('is-dragging'), drag: e.dataset.drag ?? null, gap: new Function(`return (${g})`)()(e) }), thumbGap.toString());
    await p.mouse.up(); await settle(p, 700);
    const after1 = await s1.evaluate((e, g) => ({ checked: e.getAttribute('aria-checked'), cls: e.className, drag: e.dataset.drag ?? null, gap: new Function(`return (${g})`)()(e) }), thumbGap.toString());
    const home = (st, gap) => (st === 'true' ? Math.abs(gap.right - 2) < 0.6 : Math.abs(gap.left - 2) < 0.6);
    check('switch in a sheet: far from the switch it lets go (thumb goes home, no tracking) and release changes nothing',
      !midDrag.dragging && midDrag.drag === null && home(before1, midDrag.gap) && after1.checked === before1 && after1.cls === 'sg-switch' && after1.drag === null && home(before1, after1.gap), JSON.stringify({ midDrag, after1 }));
    await p.mouse.move(r.x + r.width - 8, r.y + r.height / 2); await p.mouse.down();
    await p.mouse.move(r.x + 4, r.y + r.height / 2, { steps: 6 }); await p.mouse.up(); await settle(p, 600);
    check('switch in a sheet: still works after that', (await s1.getAttribute('aria-checked')) !== before1);
  }
  /* narrower, it drags; widened past 900 px while held, it goes back to its place and the release closes nothing */
  await p.setViewportSize({ width: 880, height: 900 }); await settle(p);
  {
    const g = await p.locator('.sg-sheet__grabber').boundingBox(), x = g.x + g.width / 2, top = (await sheet.boundingBox()).y;
    await p.mouse.move(x, g.y + 8); await p.mouse.down(); await p.mouse.move(x, g.y + 300, { steps: 6 });
    const held = (await sheet.boundingBox()).y;
    await p.setViewportSize({ width: 1000, height: 900 }); await settle(p);
    const wide = await sheet.evaluate((e) => ({ transform: e.style.transform, top: Math.round(e.getBoundingClientRect().top), mid: Math.round((innerHeight - e.offsetHeight) / 2), scrim: document.querySelector('.sg-scrim').style.opacity }));
    await p.mouse.up(); await settle(p, 300);
    check('sheet: widened mid-drag it returns to its place, and stays open (#611)', held - top > 200 && wide.transform === '' && wide.scrim === '' && Math.abs(wide.top - wide.mid) <= 1 && (await sheet.count()) === 1, JSON.stringify({ top, held, wide }));
  }
  await p.setViewportSize({ width: 880, height: 900 }); await settle(p);
  /* its title selected, a press on it starts the browser's own drag of the text, which would take the pointer (on
     macOS after a short hold, hence the wait) */
  {
    const title = p.locator('.sg-sheet__title'), r = await title.boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, top = (await sheet.boundingBox()).y;
    await title.evaluate((e) => { getSelection().selectAllChildren(e); window.__native = []; addEventListener('dragstart', (d) => window.__native.push(d.defaultPrevented), { once: true }); });
    await p.mouse.move(x, y); await p.mouse.down(); await p.waitForTimeout(400); await p.mouse.move(x, y + 52, { steps: 6 }); await p.waitForTimeout(150);
    const held = (await sheet.boundingBox()).y; await p.mouse.up(); await settle(p, 700);
    const back = (await sheet.count()) === 1 ? (await sheet.boundingBox()).y : NaN;
    /* the browser did begin its own drag, and was refused */
    const native = await p.evaluate(() => { getSelection().removeAllRanges(); return window.__native; });
    check('sheet: dragged by its selected title it follows, and springs back', held - top > 40 && Math.abs(back - top) < 1 && native.length === 1 && native[0], JSON.stringify({ top, held, back, native }));
  }
  /* fixed: a still moment (150 ms) before the release, which tells the sheet there is no fling */
  const grab = await p.locator('.sg-sheet__grabber').boundingBox();
  await p.mouse.move(grab.x + grab.width / 2, grab.y + 8); await p.mouse.down();
  const top0 = (await sheet.boundingBox()).y;
  await p.mouse.move(grab.x + grab.width / 2, grab.y + 60, { steps: 6 }); await p.waitForTimeout(150);
  /* held: the sheet has followed the hand down */
  const heldTop = (await sheet.boundingBox()).y;
  await p.mouse.up(); await settle(p, 700);
  const backTop = (await sheet.count()) === 1 ? (await sheet.boundingBox()).y : NaN;
  check('sheet: a short, slow drag springs back', (await sheet.count()) === 1 && heldTop - top0 > 20 && Math.abs(backTop - top0) < 1, `top ${top0.toFixed(0)}, held ${heldTop.toFixed(0)}, back ${backTop.toFixed(0)}`);
  const g2 = await p.locator('.sg-sheet__grabber').boundingBox();
  await p.mouse.move(g2.x + g2.width / 2, g2.y + 8); await p.mouse.down();
  await p.mouse.move(g2.x + g2.width / 2, g2.y + 420, { steps: 6 }); await p.mouse.up();
  const dragged = await gone(p, sheet);
  check('sheet: a long drag (or a quick flick) dismisses', dragged && (await sheet.count()) === 0);
  await edit.click(); const again = await shown(p, sheet);
  await hook(p.locator('.sg-sheet__header'), 'button', 'sheet-cancel').click();
  const cancelled = await gone(p, sheet);
  check('sheet: header Cancel closes it', again && cancelled && (await sheet.count()) === 0);
  await edit.click(); const third = await shown(p, sheet);
  /* closed once its exit has run: waited for up to 3 s (a slow runner, #299, plays the exit past 600 ms); the toast
     is the one Done shows (its words) */
  await hook(p.locator('.sg-sheet__header'), 'button', 'sheet-done').click();
  const sheetGone = await gone(p, sheet);
  const saved = p.locator('.sg-toast').filter({ hasText: L('Saved', '저장했어요') });
  await saved.first().waitFor({ timeout: 3000 }).catch(() => {});
  check('sheet: header Done closes it (and toasts)', third && sheetGone && (await sheet.count()) === 0 && (await saved.count()) >= 1);
});

/* ================================================================ action sheet */
test('action sheet', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const as = p.locator('.sg-actionsheet'), share = hook(p, 'button', 'share-options');
  await share.click(); const opened = await shown(p, as);
  check('action sheet: opens with focus on Cancel', opened && await p.evaluate(() => document.activeElement?.hasAttribute('data-cancel')));
  await p.keyboard.press('Enter'); const closed = await gone(p, as);
  check('action sheet: Cancel closes', closed && (await as.count()) === 0);
  /* taller than the screen (a phone on its side): it stays inside, the title and the close row in view, and the
     heading and rows scroll together above the close row */
  await p.setViewportSize({ width: 667, height: 250 }); await settle(p, 300);
  await share.click(); await shown(p, as);
  const onCancel = await p.evaluate(() => !!document.activeElement?.hasAttribute('data-cancel'));
  const m = await p.evaluate(() => {
    const a = document.querySelector('.sg-actionsheet'), r = a.getBoundingClientRect(), list = a.querySelector('.sg-actionsheet__list');
    const t = a.querySelector('.sg-actionsheet__title').getBoundingClientRect(), c = a.querySelector('[data-cancel]').getBoundingClientRect();
    const before = list.scrollTop; list.scrollTop = 1e4; const scrolled = list.scrollTop - before; list.scrollTop = before;
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, title: Math.round(t.top), cancel: Math.round(c.bottom), scrolls: list.scrollHeight > list.clientHeight, scrolled };
  });
  /* from the close row (it has the focus), Up goes to the last action, out of view: it is scrolled in */
  await p.keyboard.press('ArrowUp'); await settle(p, 150);
  /* from the close row, the last action that can be chosen, whole in view */
  const last = onCancel && await p.evaluate(() => { const l = document.querySelector('.sg-actionsheet__list'), a = document.activeElement, r = a.getBoundingClientRect(), lr = l.getBoundingClientRect(); return a === [...l.querySelectorAll('.sg-actionsheet__action:not(:disabled)')].at(-1) && r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5; });
  check('action sheet: taller than the screen, it stays in view and its rows scroll (Up from the close row brings the last into view)', m.top >= 0 && m.bottom <= m.vh && m.title >= m.top && m.cancel <= m.bottom && m.scrolls && m.scrolled > 0 && last, JSON.stringify({ ...m, last }));
  /* Home goes to the first action: it comes with the heading above it, not alone at the top of the list (#301) */
  await p.keyboard.press('Home'); await settle(p, 150);
  const first = await p.evaluate(() => { const l = document.querySelector('.sg-actionsheet__list'), a = document.activeElement, h = l.querySelector('.sg-actionsheet__head'), lr = l.getBoundingClientRect(), ar = a.getBoundingClientRect();
    return { first: a === l.querySelector('.sg-actionsheet__action:not(:disabled)'), head: Math.round(h.getBoundingClientRect().top - lr.top), whole: ar.bottom <= lr.bottom + 0.5 }; });
  check('action sheet: on a short screen the first action, reached by Home from the last, brings the heading back with it', first.first && first.head === 0 && first.whole, JSON.stringify(first));
  /* a press is not a keyboard move: scrolled to the first action, the heading out of view, a click near the action's
     top edge still lands on it (the list does not move under the pointer) and chooses it */
  await p.keyboard.press('Escape'); await gone(p, as);
  await share.click(); await shown(p, as);
  const at = await p.evaluate(() => { const l = document.querySelector('.sg-actionsheet__list'), a = l.querySelector('.sg-actionsheet__action'); l.scrollTop = a.offsetTop - l.offsetTop; const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 4, top: l.scrollTop }; });
  await p.mouse.click(at.x, at.y);
  const chose = await gone(p, as);
  check('action sheet: on a short screen a click on the first action, the heading scrolled away, chooses it (the list stays put)', at.top > 0 && chose, JSON.stringify({ ...at, chose }));
});

/* ================================================================ visually hidden text far down a scroll area that is not positioned, its
   containing block an outer box: pinned to that box's corner, inside the scroll area's frame, not 50 000 px down at
   its place in the flow, where it made a page as tall as a long list (#255, #301) */
test('visually hidden text in a long scroll area', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const at = await p.evaluate(() => {
    const outer = document.createElement('div');
    outer.style.cssText = 'position: relative; height: 300px; overflow: auto';
    outer.innerHTML = '<div style="height: 120px; overflow: auto"><div style="height: 50000px"></div><span class="sg-visually-hidden">far down</span></div>';
    document.body.append(outer);
    const top = Math.round(outer.querySelector('span').getBoundingClientRect().top - outer.getBoundingClientRect().top);
    outer.remove();
    return top;
  });
  check('visually hidden text at the end of a long, unpositioned scroll area stays at its containing block\'s corner, inside the scroll area\'s frame', at >= 0 && at <= 120, `${at} px down`);
});

/* ================================================================ context menu: a long press */
test('context menu', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const photo = hook(p, 'button', 'photo'), menu = p.locator('.sg-menu'), lift = p.locator('.sg-lift');
  await photo.scrollIntoViewIfNeeded(); await settle(p, 200);
  const [px, py] = await center(photo);
  /* fixed: the hold of a long press (650 ms, past its threshold) */
  await p.mouse.move(px, py); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); await shown(p, menu);
  check('context menu: long press lifts the item and opens the menu', (await lift.count()) === 1 && (await menu.count()) === 1);
  await p.keyboard.press('Escape'); await gone(p, menu); await gone(p, lift);
  check('context menu: Esc closes and the lift goes away', (await menu.count()) === 0 && (await lift.count()) === 0);
});

/* ================================================================ a panel anchored to a point (the context menu) is kept inside the view
   too (#132): when the view narrows, and when it grows while open near the edge. Without an element there is nothing
   to place it against again */
test('point anchor', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const photo = hook(p, 'button', 'photo'), menu = p.locator('.sg-portal .sg-menu');
  await photo.scrollIntoViewIfNeeded(); await settle(p, 200); await photo.click({ button: 'right' }); await shown(p, menu);
  const measure = async () => ((await menu.count()) === 1 ? menu.evaluate((e) => { const r = e.getBoundingClientRect(), vw = document.documentElement.clientWidth; return { w: e.offsetWidth, l: Math.round(r.left), r: Math.round(vw - r.right), vw }; }) : null);
  const at = await measure();
  /* narrowed so its right edge would be past the view: no narrower than the menu's own width needs */
  const vw1 = at ? Math.max(300, Math.round(at.l + at.w / 2)) : 300;
  await p.setViewportSize({ width: vw1, height: 900 }); await settle(p, 400);
  const narrowed = await measure();
  await p.setViewportSize({ width: 1280, height: 900 }); await settle(p, 400);
  check('point anchor: kept 12 px inside a narrowed view', !!at && at.l + at.w > vw1 - 12 && narrowed && narrowed.l >= 11 && narrowed.r >= 11, `open ${JSON.stringify(at)}, at ${vw1}px ${JSON.stringify(narrowed)}`);
  const before = await measure();
  /* placed against its point again, not kept where the narrow view pushed it */
  check('point anchor: …back where it opened when the view widens again', !!at && before && before.l === at.l && !!narrowed && narrowed.l < at.l, `open ${JSON.stringify(at)}, back ${JSON.stringify(before)}`);
  await menu.evaluate((e) => { e.style.maxWidth = 'none'; e.style.width = `${document.documentElement.clientWidth - 40}px`; }); await settle(p, 300);
  const grown = await measure();
  await menu.evaluate((e) => { e.style.maxWidth = ''; e.style.width = ''; }); await settle(p, 200);
  const shrunk = await measure();
  check('point anchor: …and when it grows while open', !!before && grown && grown.w === grown.vw - 40 && before.l + grown.w > grown.vw - 12 && grown.l >= 11 && grown.r >= 11, `before ${JSON.stringify(before)}, grown ${JSON.stringify(grown)}`);
  check('point anchor: …and back at its point when it narrows again', !!before && shrunk && shrunk.l === before.l, `before ${JSON.stringify(before)}, after ${JSON.stringify(shrunk)}`);
});

/* ================================================================ toasts: what is said, how long they stay, their action and dismiss
   button, and a fourth one */
test('toasts', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  const toasts = p.locator('.sg-toast');
  /* the words a toast says (overlays.tsx: each part a sentence of its own) */
  const OK = `${L('Offline map downloaded', '오프라인 지도를 받았어요')}. ${L('Seoul · 312 MB', '서울 · 312 MB')}.`, LOST = `${L('Connection lost', '연결이 끊겼어요')}. ${L('Try again', '다시 시도')}.`;
  await hook(p, 'button', 'toast').click(); await shown(p, toasts);
  /* said through the Toaster's own status region, there before the toast came (#311), 100 ms after it is shown; the
     toast itself has no role: until it has been said, then still */
  await pw.until(p, () => !!document.querySelector('.sg-portal--toasts > [role="status"]')?.textContent, null); await settle(p, 200);
  const said = await p.evaluate(() => { const r = document.querySelector('.sg-portal--toasts > [role="status"]'); return { text: r?.textContent ?? null, own: document.querySelector('.sg-toast')?.getAttribute('role') ?? null }; });
  check('toast: said once through the Toaster\'s status region, its words in it; the toast has no role of its own', said.text === OK && said.own === null, JSON.stringify(said));
  await hook(p, 'button', 'error-toast').click();
  await pw.until(p, () => !!document.querySelector('.sg-portal--toasts > [role="alert"]')?.textContent, null); await settle(p, 200);
  const alerted = await p.evaluate(() => document.querySelector('.sg-portal--toasts > [role="alert"]')?.textContent ?? null);
  check('error toast: said through the alert region, its action\'s name with it', alerted === LOST, JSON.stringify(alerted));
  /* an action and no duration: it stays until dismissed (#303). Fixed: 4.6 s, past a toast's 4 s on screen */
  await p.mouse.move(5, 600); await p.waitForTimeout(4600);
  const errToast = p.locator('.sg-toast[data-tone="danger"]');
  check('error toast with an action: still there after 4.6 s', (await errToast.count()) === 1);
  const n0 = await toasts.count();
  /* its action, by the demo's label for it: that toast itself leaves (not another one ending its time) */
  await errToast.getByRole('button', { name: L('Try again', '다시 시도'), exact: true }).click();
  const acted = await gone(p, errToast);
  check('toast: its action button works (and dismisses it)', acted && (await errToast.count()) === 0 && (await toasts.count()) < n0);
  /* WCAG 2.2.1: the toasts' 4 s stop while the pointer is over them or the focus is in one; the focus in a toast that
     leaves goes back where it came from, not to the page */
  {
    /* the pointer off the toasts first (it clicked the action of one): they are held under it */
    await p.mouse.move(5, 600);
    await pw.until(p, () => !document.querySelector('.sg-toast'), null, { max: 6000 });
    const err = hook(p, 'button', 'toast');
    await err.click(); const came = await shown(p, toasts);
    const tb = await toasts.first().boundingBox();
    /* fixed: 4.6 s under the pointer, then 4.6 s away from it: past a toast's 4 s on screen each time */
    await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2); await p.waitForTimeout(4600);
    const held = await toasts.count();
    await p.mouse.move(5, 600); await p.waitForTimeout(4600);
    check('toast: held while the pointer is over it, gone once it has left and the rest of its time has run', came && held === 1 && (await toasts.count()) === 0, `${held} after 4.6 s under the pointer`);
    /* its dismiss button: named by the built-in word, described by the toast's title (#303) */
    await err.focus(); await err.press('Enter'); await shown(p, toasts);
    const close = toasts.getByRole('button', { name: words().dismiss, exact: true });
    const desc = await close.evaluate((b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent);
    check('toast: a dismiss button, "닫기", described by the toast\'s title', desc === L('Offline map downloaded', '오프라인 지도를 받았어요'), JSON.stringify(desc));
    /* fixed: 4.6 s with the focus in it, past its 4 s */
    await close.focus(); await p.waitForTimeout(4600);
    const kept = await toasts.count();
    await p.keyboard.press('Enter'); await gone(p, toasts);
    const back = await p.evaluate(() => document.activeElement?.textContent?.trim());
    check('toast: held while the focus is in it; dismissed, it gives the focus back where it came from', kept === 1 && (await toasts.count()) === 0 && await has(err), `${kept} after 4.6 s, focus on "${back}"`);
    /* a fourth: the oldest leaves as a toast leaves (up and away over a few frames), not cut from the stack */
    await p.mouse.move(5, 600);
    await pw.until(p, () => !document.querySelector('.sg-toast'), null, { max: 6000 });
    const plain = hook(p, 'button', 'toast');
    /* the time of each press of the button, in the page: the oldest is sent away by the fourth, well before its own
       4 s from the first would end */
    await plain.evaluate((b) => { window.__presses = []; b.addEventListener('click', () => window.__presses.push(performance.now()), { capture: true }); });
    await plain.click(); await pw.until(p, () => document.querySelectorAll('.sg-toast').length === 1, null);
    await toasts.first().evaluate((e) => { e.dataset.e2eFirst = '1'; });
    for (let i = 0; i < 2; i++) { await plain.click(); await pw.until(p, (n) => document.querySelectorAll('.sg-toast').length === n, i + 2); }
    await settle(p, 600);   /* the three have come in */
    const ids = () => toasts.evaluateAll((l) => l.map((x) => x.dataset.toast));
    const three = await ids();
    /* every frame: the oldest's opacity, and whether an animation of its own takes it to 0 over 100 ms or more (its exit),
       and whether the toast was still there when that animation came to its end (not cut short) */
    await p.evaluate(() => { window.__tf = []; window.__exit = 0; window.__whole = null; window.__exitAt = null; const t0 = performance.now(); const f = () => { const o = [...document.querySelectorAll('.sg-toast')].find((x) => x.dataset.e2eFirst); if (o) { window.__tf.push([Math.round(performance.now() - t0), +getComputedStyle(o).opacity]);
      for (const a of o.getAnimations()) { const k = a.effect?.getKeyframes?.() ?? [], d = +a.effect?.getTiming?.().duration || 0;
        if (k.length && parseFloat(k.at(-1).opacity) === 0 && d >= 100 && !a.__e2e) { a.__e2e = true; window.__exit = Math.max(window.__exit, d); window.__exitAt ??= performance.now(); a.finished.then(() => { window.__whole = o.isConnected; }, () => { window.__whole = false; }); } } }
      if (performance.now() - t0 < 1500) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await plain.click();
    /* until its exit has ended and it has gone (3 s at most) */
    await pw.until(p, () => window.__whole !== null && ![...document.querySelectorAll('.sg-toast')].some((x) => x.dataset.e2eFirst), null);
    /* by its exit, not by frames: an animation of its own fades it out over 100 ms or more, to its end, and then it has gone. A
       runner that draws few frames (Firefox on a CI runner: two in the 200 ms fade) cannot show the fade frame by frame;
       a toast cut from the stack has no exit. The frames part faded are reported */
    const { tf, exit, whole, presses, age, after, left } = await p.evaluate(() => ({ tf: window.__tf, exit: window.__exit, whole: window.__whole, presses: window.__presses.length, age: Math.round(window.__presses[3] - window.__presses[0]), after: window.__exitAt === null || window.__presses.length < 4 ? null : Math.round(window.__exitAt - window.__presses[3]),
      left: window.__exitAt === null ? null : Math.round(window.__exitAt - window.__presses[0]) })), part = tf.filter(([, o]) => o > 0.05 && o < 0.95).length;
    const away = await p.evaluate(() => ![...document.querySelectorAll('.sg-toast')].some((x) => x.dataset.e2eFirst));
    /* the oldest gone for the fourth: the two after it still there, and a new one */
    /* its exit begun by the fourth: after the fourth press and within 1 s of it, and under 4 s from the first press
       (its own time ending would come after that) */
    const sent = presses === 4 && after !== null && after >= 0 && after <= 1000 && left < 4000;
    const now = await ids(), made = sent && three.length === 3 && now.length === 3 && three.slice(1).every((x) => now.includes(x)) && now.some((x) => !three.includes(x));
    check('toasts: a fourth one makes the oldest leave as a toast leaves (an exit that fades it), not vanish', made && exit >= 100 && whole === true && away, `toasts ${three.join(',')} → ${now.join(',')}, ${presses} presses, the fourth ${age} ms after the first, its exit ${after} ms after the fourth (${left} ms after the first); exit ${exit} ms, ${whole ? 'run to its end' : whole === false ? 'cut short' : 'not ended'}, then ${away ? 'gone' : 'still there'}; ${part} frames part faded, last seen at ${tf.at(-1)?.[0]} ms`);
  }
});

/* ================================================================ showcase: the tab bar without draggable */
test('showcase tab bar without draggable', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'showcase');
  /* the showcase's tab bar does not opt in to dragging: a drag across it leaves the selection and the drop alone */
  const sbar = p.locator('.sg-tabbar__bar').first(), stabs = sbar.locator('.sg-tabbar__item'), sind = sbar.locator('.sg-tabbar__indicator');
  const before = await selectedIn(stabs);
  const target = before === 0 ? 2 : 0, i0 = await sind.boundingBox();
  const [ax, ay] = await center(stabs.nth(before)), [bx] = await center(stabs.nth(target));
  /* fixed: the pace of the hand, 16 ms a step; the drop is read before the release, on purpose */
  await p.mouse.move(ax, ay); await p.mouse.down();
  for (let i = 1; i <= 12; i++) { await p.mouse.move(ax + ((bx - ax) * i) / 12, ay); await p.waitForTimeout(16); }
  const i1 = await sind.boundingBox();
  await p.mouse.up(); await settle(p, 500);
  const after = await selectedIn(stabs);
  check('tab bar without draggable: a drag neither moves the drop nor changes the tab', before >= 0 && after === before && Math.abs(i1.x - i0.x) < 1, `tab ${before} -> ${after}, drop moved ${(i1.x - i0.x).toFixed(1)}px`);
});

/* ================================================================ showcase: an open popover, then another ⓘ — the new one must open (it used to get stuck) */
test('showcase popovers', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'showcase');
  const pop = p.locator('.sg-popover');
  const infos = p.locator('.phone .sg-list-item .sg-button--icon');
  await infos.nth(0).scrollIntoViewIfNeeded(); await infos.nth(0).click(); await shown(p, pop);
  const first = await pop.textContent();
  await infos.nth(2).click();
  /* until one popover is open with other words than the first's, then still */
  await pw.until(p, (first) => { const l = document.querySelectorAll('.sg-popover'); return l.length === 1 && l[0].textContent !== first; }, first); await settle(p, 600);
  const second = (await pop.count()) === 1 ? await pop.textContent() : '';
  const vis = (await pop.count()) === 1 ? await pop.evaluate((e) => +getComputedStyle(e).opacity) : 0;
  check('popover: tapping another ⓘ while one is open opens the new one', second && second !== first && vis > 0.95, `${first?.slice(0, 6)} → ${second?.slice(0, 6)}, opacity ${vis}`);
  /* Starlight Lookout's ⓘ (about-3: its scene in showcase.tsx's PLACE_DATA); the popover tells about that place */
  const STAR = L('Starlight Lookout', '별빛 전망대');
  await hook(p.locator('.phone'), 'button', 'about-3').click();
  await pw.until(p, (s) => { const l = document.querySelectorAll('.sg-popover'); return l.length === 1 && l[0].querySelector('.sg-text--headline')?.textContent?.trim() === s; }, STAR); await settle(p, 600);
  const third = (await pop.count()) === 1 ? (await p.locator('.sg-popover .sg-text--headline').textContent())?.trim() : '';
  check('popover: …and again', third === STAR, third);
  /* closed once its exit has run: waited for up to 3 s (a slow runner, #299, plays the exit past 400 ms) */
  await p.keyboard.press('Escape');
  const popGone = await gone(p, pop);
  check('popover: Esc still closes after switching', popGone && (await pop.count()) === 0);
});

/* ================================================================ motion audit: every state change moves, nothing jumps */
/* `act` run in the page, and `read` read every frame for `ms` after it; and the motion itself: all of `el()`'s
   animations (CSS transitions among them), once one of them runs property `prop`, found right after `act` (once its
   event's handlers and React's commit have run, a microtask later) or else on a frame, held at chosen times by
   pw.SCRUB and read with `read` at each. On a slow runner (WebKit on one CPU, #299) frames come 50-500 ms apart, too
   few to see a short motion frame by frame */
const motionAfter = (p, fnSrc, prop, ms = 450) => p.evaluate(({ fnSrc, prop, src, ms }) => new Promise((res) => {
  const { act, read, el, on } = new Function(`return (${fnSrc})`)();
  const scrub = new Function(`return ${src}`)();
  const out = []; let held = null;
  const hold = () => {
    if (held) return;
    const anims = el()?.getAnimations() ?? [];
    if (anims.some((a) => prop in (a.effect.getKeyframes()[0] ?? {}))) held = { anims: anims.map(scrub.describe), ms: Math.round(scrub.end(anims)), at: scrub(anims, read) };
  };
  /* an act whose effect waits on an event the page handles (a scroll): after the page's own listener */
  if (on) on().addEventListener('scroll', () => queueMicrotask(hold), { once: true });
  const t0 = performance.now(); act(); queueMicrotask(hold);
  const f = () => { hold(); out.push(read()); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res({ out, held }); };
  requestAnimationFrame(f);
}), { fnSrc, prop, src: pw.SCRUB, ms });
/* how many held readings lie between the first and the last, and the largest share of the way between two
   consecutive ones */
const between = (xs) => xs.filter((x) => x > Math.min(xs[0], xs.at(-1)) + 0.01 && x < Math.max(xs[0], xs.at(-1)) - 0.01).length;
const leap = (xs) => { const way = Math.abs(xs.at(-1) - xs[0]) || 1; return Math.max(...xs.slice(1).map((x, i) => Math.abs(x - xs[i]) / way)); };

test('motion: a press on the slider\'s track', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  const sl2 = p.locator('.docs__page .sg-slider').first();
  await sl2.scrollIntoViewIfNeeded(); await settle(p, 300);
  const b2 = await sl2.boundingBox();
  const thumbX = () => p.locator('.docs__page .sg-slider__thumb').first().evaluate((e) => e.getBoundingClientRect().left);
  const before = await thumbX();
  await p.mouse.move(b2.x + b2.width * 0.1, b2.y + b2.height / 2);
  /* read while it travels, on purpose: the thumb in every frame the page draws from the press on, until it has moved
     and then held its place for three frames (3 s at most). Its spring takes at most 50 ms a frame (loop(), motion.ts),
     so a slow machine draws it part way too (in one such frame no personality's spring goes over 57 % of the way);
     read from here, 16 ms apart, the frames fell between the readings */
  await sl2.evaluate((s) => {
    const th = s.querySelector('.sg-slider__thumb'), x = () => th.getBoundingClientRect().left, out = [x()]; window.__press = null;
    s.addEventListener('pointerdown', () => {
      const t0 = performance.now(), f = () => {
        out.push(x());
        const still = Math.abs(out.at(-1) - out[0]) > 2 && out.length > 4 && out.slice(-3).every((v) => Math.abs(v - out.at(-4)) < 0.1);
        if (still || performance.now() - t0 > 3000) window.__press = out; else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }, { once: true, capture: true });
  });
  await p.mouse.down();
  await pw.until(p, () => !!window.__press, null, { max: 5000 });
  const xs = (await p.evaluate(() => window.__press)) ?? [];
  await p.mouse.up(); await settle(p, 400);
  const after = await thumbX();
  const mids = new Set(xs.filter((x) => Math.abs(x - before) > 2 && Math.abs(x - after) > 2).map((x) => x.toFixed(1))).size, step = xs.length > 1 ? leap(xs) : 1;
  check('slider: a press on the track takes the thumb there', Math.abs(after - before) > 40, `${before.toFixed(0)} → ${after.toFixed(0)}`);
  check('slider: …and it travels there with motion (not a jump)', mids >= 2 && step <= 0.7, `places in between ${mids} in ${xs.length} frames, at most ${Math.round(step * 100)} % of the way in one, ${before.toFixed(0)} → ${after.toFixed(0)}`, { timing: true });
});

test('motion: the stepper\'s odometer', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  /* the guests stepper's +: named by the built-in word around the demo's label */
  const plus = hook(p.locator('.docs__page'), 'group', 'guests').getByRole('button', { name: words().increase(L('Guests', '인원')), exact: true });
  const box = p.locator('.docs__page .sg-stepper__value').first();
  await plus.click();
  /* read as it rolls, on purpose: once the leaving number is there */
  await pw.until(p, () => !!document.querySelector('.docs__page .sg-stepper__value [data-leave]'), null, { max: 1000 });
  const roll = await box.evaluate((box) => {
    const inn = box.querySelector('[data-roll]'), out = box.querySelector('[data-leave]');
    return { dir: inn?.dataset.roll, inAnim: inn?.getAnimations().length, out: out?.dataset.leave, outText: out?.textContent, inText: inn?.textContent };
  });
  await settle(p, 500);
  const leftover = await box.evaluate((box) => box.querySelectorAll('[data-leave]').length);
  check('stepper: odometer — the old number rolls out up while the new one rolls in from below, then the old one is gone', roll.dir === 'up' && roll.inAnim > 0 && roll.out === 'up' && roll.outText !== roll.inText && leftover === 0, JSON.stringify({ ...roll, leftover }));
});

test('motion: the search field\'s Cancel', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'inputs');
  /* hidden, Cancel takes no room: the search field ends where the notes field beside it ends (it kept a button's
     40 px minimum and was always that much narrower) */
  const rest = await p.evaluate(() => {
    const s = document.querySelector('.docs__page .sg-search'), notes = [...document.querySelectorAll('.docs__page .sg-field__control')].find((c) => c.querySelector('textarea'));
    return { cancel: s.querySelector('.sg-search__cancel').getBoundingClientRect().width, field: s.querySelector('.sg-field__control').getBoundingClientRect().right, notes: notes.getBoundingClientRect().right };
  });
  check('search field: hidden Cancel takes no room (the field ends where the notes field does)', rest.cancel === 0 && Math.abs(rest.field - rest.notes) < 0.5, JSON.stringify(rest));
  const { out: ws, held: ch } = await motionAfter(p, `({ act: () => document.querySelector('.docs__page .sg-search input').focus(), read: () => document.querySelector('.docs__page .sg-search__cancel').getBoundingClientRect().width, el: () => document.querySelector('.docs__page .sg-search__cancel') })`, 'maxWidth');
  const end = ws[ws.length - 1], cw = ch?.at ?? [];
  /* from no width (hidden, it takes none: above), held along its transitions it widens through values in between,
     with no leap over 35 % of the way (a snap or a jump at the start; it grows fastest early, 23 % in one step, as
     its max-width passes the width of its text), 90 % of the way no sooner than 80 ms (not run through at once) */
  check('search field: Cancel slides in from no width (width grows through values in between)', cw.length > 0 && cw[0] < 1 && cw.at(-1) > 40 && between(cw) >= 8 && leap(cw) <= 0.35 && pw.t90(cw, ch.ms) >= 80 && end > 40,
    `widths held ${cw.map((w) => w.toFixed(1)).join(' ')}, leap ${cw.length ? leap(cw).toFixed(2) : '-'}, 90 % at ${cw.length ? pw.t90(cw, ch.ms) : '-'} ms, end ${end.toFixed(0)}, ${JSON.stringify(ch?.anims.map((x) => [Object.keys(x.props).join(), x.duration, x.delay]))}`);
});

test('motion: toasts glide into place', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'overlays');
  /* error toast (with an action) on top, a plain one below; dismissing the top one makes the other glide up */
  await hook(p, 'button', 'error-toast').click(); await pw.until(p, () => document.querySelectorAll('.sg-toast').length === 1, null);
  await hook(p, 'button', 'toast').click(); await pw.until(p, () => document.querySelectorAll('.sg-toast').length === 2, null);
  /* the glide is a Web Animation of the lower toast's translate, which starts once the other has gone: held at chosen
     times (motionAfter) rather than read once a frame, as a runner drawing a frame every few hundred ms (#299) shows
     too little of it. It rises from where it was, more than 20 px, through places in between, with no step over 35 % of
     the way, 90 % of the way no sooner than 80 ms. It starts within 700 ms of the click, plus the longest gap
     between frames until it is seen (a frame drawn late sees it late) */
  /* the toasts at rest first: a toast's entrance (a bouncy spring, longer when playful) still running would be held
     with the glide, back at its start, and move the lower toast by its own offset. Not at rest within 1.5 s fails:
     the lower toast would then be near the end of its 4 s (the upper one, with an action, stays), and the timing
     would no longer be the click's */
  const calm = await p.evaluate(() => Promise.race([Promise.all([...document.querySelectorAll('.sg-toast')].flatMap((e) => e.getAnimations()).map((a) => a.finished.catch(() => {}))).then(() => true), new Promise((r) => setTimeout(() => r(false), 1500))]));
  const { out: ys, held: fh } = await motionAfter(p, `(() => { let lower; return {
    act: () => { const list = [...document.querySelectorAll('.sg-toast')]; lower = list[list.length - 1]; window.__y0 = lower.getBoundingClientRect().top;
      const t0 = performance.now(); let last = t0; window.__glide = null; window.__gap = 0;
      const f = (ts) => { window.__gap = Math.max(window.__gap, ts - last); last = ts;
        if (lower.getAnimations().some((a) => 'translate' in (a.effect.getKeyframes()[0] ?? {}))) window.__glide = { after: ts - t0, gap: window.__gap };
        else if (ts - t0 < 3000) requestAnimationFrame(f); };
      requestAnimationFrame(f);
      list[0].querySelector('button').click(); },
    el: () => lower, read: () => lower.getBoundingClientRect().top }; })()`, 'translate', 2500);
  const [y0, glide] = await p.evaluate(() => [window.__y0, window.__glide]), fy = fh?.at ?? [];
  const flip = { y0: +y0.toFixed(1), from: +(fy[0] ?? NaN).toFixed(1), to: +(fy.at(-1) ?? NaN).toFixed(1), end: +ys.at(-1).toFixed(1), between: fy.length ? between(fy) : 0, leap: fy.length ? +leap(fy).toFixed(2) : null, t90: fy.length ? Math.round(pw.t90(fy, fh.ms)) : null, starts: glide ? Math.round(glide.after) : null, gap: glide ? Math.round(glide.gap) : null };
  check('toasts: when one leaves, the rest glide into place', calm && fy.length > 0 && Math.abs(flip.from - y0) < 2 && flip.to < y0 - 20 && Math.abs(flip.end - flip.to) < 1 && flip.between >= 8 && flip.leap <= 0.35 && flip.t90 >= 80 && glide && glide.after <= 700 + glide.gap, JSON.stringify({ ...flip, calm }));
});

/* the app bar demo that is see-through at the top (the showcase's top bar is attached: one floating bar per screen) */
test('motion: the app bar\'s glass', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'display');
  const alphaOf = (c) => { const i = c.slice(c.indexOf('(') + 1, -1), q = i.includes('/') ? i.split('/')[1] : (i.split(',')[3] ?? (c === 'transparent' ? '0' : '1')); return q.trim().endsWith('%') ? parseFloat(q) / 100 : parseFloat(q); };
  const barAlpha = () => p.evaluate(`(() => { const s = document.querySelector('.phone__screen[data-scroll="largetitle"]'), c = getComputedStyle(s.querySelector('.sg-appbar__bar')).backgroundColor; return [s.scrollTop, (${alphaOf.toString()})(c)]; })()`);
  const atTop = await barAlpha();
  const { out: bgs, held: bh } = await motionAfter(p, `({ act: () => document.querySelector('.phone__screen[data-scroll="largetitle"]').scrollTo(0, 400), on: () => document.querySelector('.phone__screen[data-scroll="largetitle"]'), read: () => { const c = getComputedStyle(document.querySelector('.phone__screen[data-scroll="largetitle"] .sg-appbar__bar')).backgroundColor, i = c.slice(c.indexOf('(') + 1, -1), q = i.includes('/') ? i.split('/')[1] : (i.split(',')[3] ?? (c === 'transparent' ? '0' : '1')); return q.trim().endsWith('%') ? parseFloat(q) / 100 : parseFloat(q); }, el: () => document.querySelector('.phone__screen[data-scroll="largetitle"] .sg-appbar__bar') })`, 'backgroundColor', 500);
  /* reduced transparency (#303): unpainted at the top too, where nothing is under the bar yet; the solid plate comes in
     when content reaches it, where the glass would (the settings suite checks the material: no blur, alpha 0 and 255).
     Both read at rest: the top before the scroll, the plate once its fade has settled */
  if (/rt=1/.test(Q())) {
    await settle(p, 500);
    const settled = await barAlpha();
    check('app bar (reduce transparency): unpainted at the top, solid once content is under it', atTop[0] === 0 && atTop[1] < 0.02 && settled[0] > 0 && settled[1] === 1,
      JSON.stringify({ atTop, settled, alphas: [...new Set(bgs.map((a) => a.toFixed(2)))].join(',') }));
  } else {
    /* held along its transitions, the fill's alpha (read from rgb()/rgba() with a comma or a slash) rises from clear
       through values in between, with no leap over 35 % of the way, 90 % of the way no sooner than 80 ms */
    const al = bh?.at ?? [];
    check('app bar: the glass fades in when content scrolls under it (its fill through values in between)', atTop[0] === 0 && al.length > 0 && al[0] < 0.02 && al.at(-1) > 0.1 && between(al) >= 8 && leap(al) <= 0.35 && pw.t90(al, bh.ms) >= 80 && bgs[bgs.length - 1] > 0.1,
      `alphas held ${al.map((a) => a.toFixed(2)).join(' ')}, 90 % at ${al.length ? pw.t90(al, bh.ms) : '-'} ms, last ${bgs[bgs.length - 1]}, scrolled at first ${atTop[0]}`);
  }
});

/* ================================================================ motion personalities: calm / lively / playful really differ */
test('motion personalities', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'motion');
  const cols = p.locator('.grid--3 > *');
  /* the drop and the knob are JS springs, which core's loop() advances at most 50 ms a frame (motion.ts): their
     recordings run for 600 or 700 ms of a clock that approximates loop()'s (each gap between frames counted as
     1-50 ms), not of wall-clock time, so on a runner drawing a frame every few hundred ms (WebKit on one CPU, #299)
     the window still spans the move */
  const squash = async (i) => cols.nth(i).locator('.sg-segmented').evaluate((seg) => new Promise((res) => {
    const ind = seg.querySelector('.sg-segmented__indicator'); const items = seg.querySelectorAll('.sg-segmented__item');
    let minSy = 1, last = performance.now(), clock = 0; items[items.length - 1].click();
    const f = (ts) => { clock += Math.min(50, Math.max(1, ts - last)); last = ts; setTimeout(() => { const m = new DOMMatrix(getComputedStyle(ind).transform); minSy = Math.min(minSy, m.d); if (clock < 600) requestAnimationFrame(f); else { items[0].click(); res(minSy); } }, 0); };
    requestAnimationFrame(f);
  }));
  const sq = [await squash(0), await squash(1), await squash(2)];
  check('personalities: calm, the segmented drop does not squash', sq[0] > 0.999, sq.map((v) => v.toFixed(3)).join(' / '));
  check('personalities: lively, the segmented drop squashes, and more when playful', sq[1] < 0.97 && sq[2] < sq[1] - 0.02, sq.map((v) => v.toFixed(3)).join(' / '), { timing: true });

  const gel = async (i) => {
    const sl = cols.nth(i).locator('.sg-slider'), b = await sl.boundingBox();
    /* record the stretch every frame in the page while the drag happens (sampling from the test misses peaks) */
    await sl.locator('.sg-slider__thumb').evaluate((t) => { window.__peak = 1; window.__rec = true; const f = () => { window.__peak = Math.max(window.__peak, new DOMMatrix(getComputedStyle(t).transform).a); if (window.__rec) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    /* the press brings the thumb to the hand, which stretches it too: let it come to rest there, then start the record
       again. One move across the track, so that the peak is the personality's own (both reach the most the stretch
       takes) and does not depend on how close together an engine delivers the moves (#570) */
    await p.mouse.move(b.x + 8, b.y + b.height / 2); await p.mouse.down();
    const pressed = await sl.locator('.sg-slider__thumb').evaluate((t) => new Promise((res) => {
      let last = null, still = 0, n = 0;
      const f = () => {
        const m = getComputedStyle(t).transform, at = `${m} ${t.getBoundingClientRect().left}`;
        still = at === last && Math.abs(new DOMMatrix(m).a - 1) < 0.001 ? still + 1 : 0; last = at;
        if (still >= 5) { const peak = window.__peak; window.__peak = 1; res(peak); } else if (++n > 300) res(NaN); else requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }));
    await p.mouse.move(b.x + b.width - 8, b.y + b.height / 2);
    /* read while it is still held: the release has a spring of its own */
    const held = await p.evaluate(() => new Promise((res) => { let n = 0; const f = () => (++n > 5 ? res(window.__peak) : requestAnimationFrame(f)); requestAnimationFrame(f); }));
    /* and back in eight, as a hand moves: a calm thumb does not stretch on the later moves either */
    for (let k = 7; k >= 0; k--) { await p.mouse.move(b.x + 8 + (b.width - 16) * k / 8, b.y + b.height / 2); await p.waitForTimeout(8); }
    /* it comes back with the hand, still held: how far from it (it trails by the personality's lag) */
    const off = await sl.locator('.sg-slider__thumb').evaluate((t, x) => new Promise((res) => { let n = 0; const f = () => { const r = t.getBoundingClientRect(), d = Math.abs(r.left + r.width / 2 - x); if (d <= 1.5 || ++n > 300) res(d); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), b.x + 8);
    /* 700 ms after the release, timed on a clock that approximates loop()'s (each gap between frames counted as
       1-50 ms, from when the wait begins) rather than on wall-clock time, so that even on a runner drawing a frame
       every few hundred ms (#299) the thumb has relaxed by then */
    await p.mouse.up();
    await p.evaluate(() => new Promise((res) => { let last = performance.now(), clock = 0; const f = (ts) => { clock += Math.min(50, Math.max(1, ts - last)); last = ts; if (clock >= 700) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    const peak = await p.evaluate(() => { window.__rec = false; return window.__peak; });
    const rest = await sl.locator('.sg-slider__thumb').evaluate((t) => new DOMMatrix(getComputedStyle(t).transform).a);
    return [held, rest, pressed, peak, off];
  };
  const g = [await gel(0), await gel(1), await gel(2)];
  const gels = g.map(([a, r, at, all, off]) => `pressed ${at.toFixed(3)}, dragged ${a.toFixed(3)}, at most ${all.toFixed(3)}→${r.toFixed(3)}, ${off.toFixed(1)} px off`).join(' / ');
  check('personalities: a fast-dragged slider thumb stays with the hand and relaxes after; calm, it does not stretch (nor as it is pressed)',
    g[0][2] < 1.005 && g[0][3] < 1.005 && g.every(([, r, at, , off]) => at >= 1 && off <= 1.5 && Math.abs(r - 1) < 0.01), gels);
  check('personalities: lively, a fast-dragged slider thumb stretches, and more when playful', g[1][0] > 1.03 && g[2][0] > g[1][0] + 0.06, gels, { timing: true });

  /* switch: the knob squashes against the end on arrival (calm: no squash) */
  const knob = async (i) => cols.nth(i).locator('.sg-switch').evaluate((sw) => new Promise((res) => {
    const k = sw.querySelector('.sg-switch__knob'); let min = 1, last = performance.now(), clock = 0; sw.click();
    const f = (ts) => { clock += Math.min(50, Math.max(1, ts - last)); last = ts; setTimeout(() => { min = Math.min(min, new DOMMatrix(getComputedStyle(k).transform).a); if (clock < 700) requestAnimationFrame(f); else res(min); }, 0); };
    requestAnimationFrame(f);
  }));
  const kn = [await knob(0), await knob(1), await knob(2)];
  check('personalities: calm, the switch knob does not squash against the end', kn[0] > 0.999, kn.map((v) => v.toFixed(3)).join(' / '));
  check('personalities: lively, the switch knob squashes against the end on arrival, and more when playful', kn[1] < 0.9 && kn[2] < kn[1], kn.map((v) => v.toFixed(3)).join(' / '), { timing: true });

  /* lively switch: as quick for its 20 px as the segmented drop is for its 90 — leading edge home ~100 ms after release.
     Timed by the first frame it is there, on a clock that follows loop()'s from the release: each gap between frames
     counted as 1-50 ms, on every frame (a read that is dropped still counts its frame), as core's loop() steps the
     switch's springs (motion.ts). A runner that draws only a few frames a second (Firefox on a CI runner, #113;
     WebKit on one CPU, #299) slows the springs and that clock alike. It approximates loop()'s own: the first step
     after the release is counted from the release, where the spring's may be counted from the frame before. The
     recording runs until 450 ms of that clock have passed (up to 6 s), its last frame the thumb at rest. The frames
     either side of each time bracket it: a bracket past its limit fails. A recording cut short, or a bracket across a
     limit, is made again, three tries in all, and then fails too */
  {
    let res, tries = 0;
    for (; tries < 3; tries++) {
      const sw = cols.nth(1).locator('.sg-switch'), r = await sw.boundingBox();
      if ((await sw.getAttribute('aria-checked')) === 'true') { await sw.click(); await settle(p, 500); }
      await sw.evaluate((s) => { window.__t = []; window.__clock = -1; window.__up = undefined; const th = s.querySelector('.sg-switch__thumb'), tr = s.getBoundingClientRect(); window.__rec = true;
        s.addEventListener('pointerup', () => { window.__up = performance.now(); }, { once: true });
        /* read once the frame's callbacks have run (the switch's springs step in one registered after this, which would
           otherwise be read a frame late), dated by the clock at that frame; a read that comes after the next frame
           has begun is dropped. The clock, from the release, moves on at every frame */
        let n = 0, prev = 0;
        const f = (ts) => {
          const up = window.__up;
          if (up !== undefined && ts > up) { window.__clock = Math.max(0, window.__clock) + Math.min(50, Math.max(1, ts - Math.max(prev, up))); prev = ts; }
          const id = ++n, at = window.__clock;
          setTimeout(() => { if (id !== n) return; const q = th.getBoundingClientRect(); window.__t.push([at, tr.right - q.right, q.left - tr.left, q.width]); }, 0);
          if (window.__rec) requestAnimationFrame(f);
        };
        requestAnimationFrame(f); });
      /* fixed: a press held 60 ms, as a quick click is */
      await p.mouse.move(r.x + 12, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
      await pw.until(p, () => (window.__t.at(-1)?.[0] ?? -1) >= 450, null, { max: 6000 });
      const t = await p.evaluate(() => { window.__rec = false; return window.__t; }), up = 0;
      const full = (t.at(-1)?.[0] ?? -1) >= 450, restW = t.at(-1)?.[3];
      /* [the last frame not there, the first there], in ms after the release; never there: [the last frame, ∞] */
      const bracket = (there) => { const i = t.findIndex((f) => f[0] > up && there(f)), lastBefore = (k) => Math.max(0, (t[k]?.[0] ?? up) - up);
        return i < 0 ? [lastBefore(t.length - 1), Infinity] : [lastBefore(i - 1), t[i][0] - up]; };
      const lead = bracket((f) => f[1] < 2.6), whole = bracket((f) => f[1] < 2.6 && Math.abs(f[3] - restW) < 1.2);
      /* the largest gap between frames read from the release to 300 ms after it, on that clock */
      const at = [up, ...t.map((f) => f[0]).filter((x) => x > up && x < up + 300)], next = t.find((f) => f[0] >= up + 300)?.[0] ?? Infinity;
      const gap = Math.max(...[...at.slice(1), next].map((x, i) => x - at[i]));
      /* where it is once at rest, whatever was recorded on the way, and the state it was asked for */
      await pw.quiet(p);
      const end = await sw.evaluate((s) => { const q = s.querySelector('.sg-switch__thumb').getBoundingClientRect(), t = s.getBoundingClientRect(); return { arrived: t.right - q.right < 2.6 && q.left - t.left > t.right - q.right, changed: s.getAttribute('aria-checked') === 'true' }; });
      res = { lead, whole, gap, full, ...end };
      const across = (b, lim) => b[0] <= lim && b[1] > lim;
      if (full && !across(lead, 130) && !across(whole, 220)) break;
      await settle(p, 300);
    }
    check('switch (lively): the thumb arrives at the other end, and the switch is changed', res.arrived && res.changed, `at the end ${res.arrived}, checked ${res.changed}`);
    const { lead, whole, gap, full } = res, dense = gap <= 50;
    /* there by its limit on a frame drawn by then, on a recording that ran its length */
    const pass = full && lead[1] <= 130 && whole[1] <= 220, late = lead[0] > 130 || whole[0] > 220;
    const ms = (b) => (b[1] === Infinity ? `not by ${b[0].toFixed(0)} ms` : dense ? `${b[1].toFixed(0)} ms` : `${b[0].toFixed(0)}–${b[1].toFixed(0)} ms`);
    check('switch (lively): leading edge home ≤ 130 ms, whole thumb ≤ 220 ms after release', pass,
      `lead ${ms(lead)}, whole ${ms(whole)}, frames up to ${Number.isFinite(gap) ? gap.toFixed(0) : '–'} ms apart${tries ? `, tried ${Math.min(tries + 1, 3)} times` : ''}${full ? '' : ', recording cut short'}${!pass && full && !late ? ': too sparse to tell' : ''}`, { timing: true });
  }

  /* playful segmented: the drop never leaves the track, even with the bigger overshoot */
  const out = await cols.nth(2).locator('.sg-segmented').evaluate((seg) => new Promise((res) => {
    const ind = seg.querySelector('.sg-segmented__indicator'), items = seg.querySelectorAll('.sg-segmented__item');
    const lo = items[0].getBoundingClientRect().left, hi = items[items.length - 1].getBoundingClientRect().right;
    let worst = 0; const t0 = performance.now(); items[items.length - 1].click();
    const f = () => { const r = ind.getBoundingClientRect(); worst = Math.max(worst, r.right - hi, lo - r.left); if (performance.now() - t0 < 900) requestAnimationFrame(f); else res(worst); };
    requestAnimationFrame(f);
  }));
  check('personalities: even playful, the segmented drop stays inside the track', out <= 0.5, `max outside ${out.toFixed(2)}px`);

  await hook(cols.nth(2), 'button', 'menu').click(); await pw.until(p, () => !!document.querySelector('.sg-menu'), null);
  const pm = await p.evaluate(() => document.querySelector('.sg-menu')?.closest('.sg-portal')?.getAttribute('data-sg-motion'));
  check('personalities: a menu opened inside a playful scope blooms with the playful springs (portal carries it)', pm === 'playful', String(pm));
});

/* (#600) each personality's "+30" button shows its whole label, on one line with its progress bar: the bar takes the
   room the button leaves (it was as wide as the row, so the button, shrinking, read "+…" in the three-column layout,
   and went to a line of its own where the row wraps, at 900 px and below). At 1440 px; on each side of the widths
   where the cards go between three columns and two (where scrollbars take no room, the page's column is 760 px in a
   window of 1100 px with the sidebar and of 792 px without it, and the sidebar comes in at 901 px); at 390 px (one a row); and
   back at 1440 px, the window having grown again. A card is found by its personality (its MotionScope) */
test('motion personalities: the +30 button', async ({ newPage }) => {
  const p = await newPage();
  await go(p, 'motion');
  const card = (motion) => p.locator(`.docs__page [data-sg-motion="${motion}"]`);
  /* the label is cut when its box scrolls (by more than a pixel of rounding), or when its text, as a Range's box,
     runs past its box or the button's; the bar is beside the button when they do not overlap sideways and the bar's
     middle is within the button's height */
  const read = async () => {
    const buttons = [];
    for (const motion of ['calm', 'lively', 'playful']) buttons.push(await hook(card(motion), 'button', 'raise').evaluate((b, motion) => {
      const label = b.querySelector(':scope > span:not(.sg-button__spinner)'), bar = b.parentElement.querySelector('[role="progressbar"]').getBoundingClientRect();
      const r = document.createRange(); r.selectNodeContents(label);
      const text = r.getBoundingClientRect(), box = label.getBoundingClientRect(), own = b.getBoundingClientRect(), middle = (bar.top + bar.bottom) / 2;
      /* the card's scope takes no box (display: contents): its parent is the grid */
      return { motion, columns: getComputedStyle(b.closest('[data-sg-motion]').parentElement).gridTemplateColumns.trim().split(/\s+/).length, text: b.textContent, label: [label.scrollWidth, label.clientWidth], whole: label.scrollWidth <= label.clientWidth + 1 && text.width > 0 && text.left >= box.left - 0.5 && text.right <= box.right + 0.5 && box.left >= own.left - 0.5 && box.right <= own.right + 0.5,
        beside: (bar.right <= own.left + 0.5 || bar.left >= own.right - 0.5) && middle > own.top && middle < own.bottom, button: +own.width.toFixed(1), bar: +bar.width.toFixed(1) };
    }, motion));
    return { columns: buttons[0].columns, buttons };
  };
  const seen = [];
  for (const width of [1440, 1100, 1099, 901, 900, 792, 791, 390, 1440]) {
    await p.setViewportSize({ width, height: 900 }); await settle(p, 400);
    const { columns, buttons } = await read();
    seen.push(`${width}:${columns}`);
    /* the button is as wide in every card, and the bar at least the 48 px a progress bar asks for */
    check(`personalities: at ${width} px (${columns} columns) each card's +30 button shows its whole label, on one line with a progress bar at least 48 px wide`,
      buttons.length === 3 && buttons.every((b) => b.columns === columns && b.text === '+30' && b.whole && b.beside && b.bar >= 47.5 && Math.abs(b.button - buttons[0].button) < 0.5), JSON.stringify(buttons));
  }
  check('personalities: those widths show the cards in three columns (1440 px), in two (two of them at least) and in one (390 px, #610 R-130)', seen[0] === '1440:3' && seen.at(-1) === '1440:3' && seen.includes('390:1') && seen.filter((s) => s.endsWith(':2')).length >= 2, seen.join(' '));
});

/* ================================================================ the pointer highlight never creates scrollbars: no glass surface scrolls itself */
/* the pages with glass surfaces of their own (the gallery's overview has only the site's: its header and sidebar) */
const GLASSY = ['material', 'buttons', 'inputs', 'navigation', 'lists', 'overlays', 'motion', 'showcase'];
test('glass surfaces never scroll themselves', async ({ newPage }) => {
  const p = await newPage();
  const offenders = [], seen = {};
  for (const [i, id] of ['overview', 'material', 'buttons', 'inputs', 'navigation', 'lists', 'overlays', 'motion', 'showcase'].entries()) {
    const came = await (i === 0 ? go(p, id) : navigate(p, id));
    /* every glass surface there is (the site's own too); those of the page itself counted apart */
    const found = await p.evaluate((id) => { const all = [...document.querySelectorAll('.sg-glass')]; return { n: all.filter((e) => e.closest('.docs__page:not([data-e2e-old])')).length, bad: all.filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX + getComputedStyle(e).overflowY)).map((e) => `${id}: ${e.className}`) }; }, id);
    seen[id] = came ? found.n : -1; offenders.push(...found.bad);
  }
  /* open a menu and a dialog too (they are rendered on demand) */
  await navigate(p, 'overlays');
  await hook(p, 'button', 'directions').click(); await shown(p, p.locator('.sg-menu'));
  const menus = await p.evaluate(() => [...document.querySelectorAll('.sg-menu')].map((e) => (/auto|scroll/.test(getComputedStyle(e).overflowY) ? 'menu: ' + e.className : null)));
  offenders.push(...menus.filter(Boolean));
  await p.keyboard.press('Escape'); await gone(p, p.locator('.sg-menu'));
  await hook(p, 'button', 'delete-place').click(); await shown(p, p.locator('.sg-dialog'));
  const dialogs = await p.evaluate(() => [...document.querySelectorAll('.sg-dialog')].map((e) => (/auto|scroll/.test(getComputedStyle(e).overflowY) ? 'dialog: ' + e.className : null)));
  offenders.push(...dialogs.filter(Boolean));
  await p.keyboard.press('Escape'); await gone(p, p.locator('.sg-dialog'));
  /* every page came and was read, the component pages with glass of their own, and the menu and the dialog were read */
  const read = Object.values(seen).every((n) => n >= 0) && Object.entries(seen).filter(([id]) => GLASSY.includes(id)).every(([, n]) => n > 0) && menus.length === 1 && dialogs.length === 1;
  check('glass surfaces clip and never scroll themselves (so the light cannot add scrollbars)', read && offenders.length === 0, `${offenders.slice(0, 4).join(' | ')}${read ? '' : ` (read: ${JSON.stringify(seen)}, menus ${menus.length}, dialogs ${dialogs.length})`}`);

  /* sweep the pointer along the docs sidebar's bottom and right edges: its scroll area must not change */
  /* the frame (which scrolls only in a short window) and the list inside it */
  const sc = p.locator('.docs__nav .sg-sidebar__frame');
  const size = () => sc.evaluate((e) => { const n = e.querySelector('.sg-sidebar__scroll'); return [Math.max(e.scrollWidth - e.clientWidth, n.scrollWidth - n.clientWidth), e.scrollHeight, n.scrollHeight]; });
  const before = await size(), box = await p.locator('.docs__nav .sg-sidebar').boundingBox();
  /* fixed: the pace of the pointer, 16 ms a step */
  for (let i = 0; i <= 12; i++) { await p.mouse.move(box.x + box.width - 3, box.y + (box.height * i) / 12); await p.waitForTimeout(16); }
  for (let i = 0; i <= 12; i++) { await p.mouse.move(box.x + (box.width * i) / 12, box.y + box.height - 3); await p.waitForTimeout(16); }
  const after = await size();
  check('sidebar: no scrollbar appears when the pointer light reaches its edges', after[0] <= 0 && after[1] === before[1] && after[2] === before[2], `before ${before} after ${after}`);
});

/* ================================================================ display settings are reachable at every width, and from inside the showcase app */
test('display settings', async ({ newPage }) => {
  const p = await newPage();
  const rootAttr = () => p.evaluate(() => document.querySelector('.sg-root')?.getAttribute('data-sg-reduce-motion'));
  /* until reduce motion is on (the root says 'true'), or off (it says anything else) */
  const rmIs = (on) => pw.until(p, (on) => (document.querySelector('.sg-root')?.getAttribute('data-sg-reduce-motion') === 'true') === on, on);
  await p.setViewportSize({ width: 820, height: 900 });
  await go(p, 'overview');
  /* the site header's settings button (its class), and its switches by their names (the site's settings words) */
  const settings = p.getByRole('button').and(p.locator('.docs__settings-btn')), reduceMotion = L('Reduce motion', '동작 줄이기');
  const pop = p.locator('.sg-popover');
  await settings.click(); await shown(p, pop);
  const inPop = pop.getByRole('switch', { name: reduceMotion, exact: true });
  await inPop.click(); await rmIs(true);
  check('narrow window: the site header\'s settings button opens them all in a popover, and its toggle works', (await rootAttr()) === 'true', `reduce-motion ${await rootAttr()}`);
  /* turned off again (the showcase's switch below must be what turns it on) */
  await inPop.click(); await rmIs(false); const offAgain = await rootAttr();
  await p.keyboard.press('Escape'); await gone(p, pop);
  await p.setViewportSize({ width: 1280, height: 900 });

  await navigate(p, 'showcase');
  const sheet = p.locator('.sg-sheet');
  await hook(p, 'button', 'settings').click(); await shown(p, sheet);
  await sheet.getByRole('switch', { name: reduceMotion, exact: true }).click(); await rmIs(true);
  const applied = await rootAttr();
  await p.keyboard.press('Escape'); await gone(p, sheet);
  /* the site's own settings say the same: the switch in the header's popover is on */
  await settings.click(); await shown(p, pop);
  const headSwitch = pop.getByRole('switch', { name: reduceMotion, exact: true });
  const on = await headSwitch.getAttribute('aria-checked');
  check('showcase settings sheet: 동작 줄이기 applies to the whole app (and the site\'s settings reflect it)', offAgain !== 'true' && applied === 'true' && on === 'true', `before ${offAgain}, root ${applied}, header settings ${on}`);
});

/* ================================================================ #610: lively, and nothing out of place (design language §5) */
/* the animations are held and put at each 8 ms of their time, so what is read is the motion as designed, whatever the
   machine's frames. The pages are opened with settings of their own (LIVELY, the theme as it comes), whatever the run's */
const LIVELY = 'lang=ko&rm=0&motion=lively', ALONE = pins(...THEME, ...MOTION);
const openAt = async (newPage, id) => { const p = await newPage(); await p.goto(`${pw.GALLERY}/?${LIVELY}#/${id}`); await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 }); await pw.quiet(p); return p; };
test('#610: a select\'s list blooms close to its field\'s width and still swings', ALONE, async ({ newPage }) => {
  const p = await openAt(newPage, 'selection');
  const field = p.locator('.docs__page [aria-haspopup="listbox"]').first();
  await field.scrollIntoViewIfNeeded(); await pw.quiet(p);
  const r = await field.evaluate(async (f) => {
    f.click();
    let list; for (let i = 0; i < 60 && !(list = document.querySelector('.sg-listbox'))?.getAnimations().length; i++) await new Promise((k) => requestAnimationFrame(k));
    const as = list.getAnimations(), grow = as.find((a) => a.effect.getKeyframes().some((k) => k.transform && k.transform !== 'none')); as.forEach((a) => a.pause());
    const w = f.getBoundingClientRect().width, out = [];
    for (let t = 0; t < grow.effect.getComputedTiming().duration; t += 8) { grow.currentTime = t; const b = list.getBoundingClientRect(); out.push([b.width - w, b.height]); }
    as.forEach((a) => a.finish());
    return { min: Math.min(...out.map((x) => x[0])), max: Math.max(...out.map((x) => x[0])), tall: Math.max(...out.map((x) => x[1])), h: list.getBoundingClientRect().height, w };
  });
  check('the list is never much narrower than its field, nor more than 3 px wider a side, and swings past its height', r.min > -r.w * 0.1 && r.max > 0 && r.max <= 6 && r.tall > r.h * 1.04, JSON.stringify(r));
});
test('#610: a dialog\'s scrim leaves with it', ALONE, async ({ newPage }) => {
  const p = await openAt(newPage, 'overlays');
  await hook(p.locator('[data-demo="dialogs-sheets"]'), 'button', 'delete-place').click();
  await p.locator('.sg-dialog').waitFor(); await pw.quiet(p);
  const r = await p.evaluate(async () => {
    const d = document.querySelector('.sg-dialog'), s = [...document.querySelectorAll('.sg-scrim.is-open')].at(-1);
    d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    for (let i = 0; i < 60 && !s.getAnimations().length; i++) await new Promise((k) => requestAnimationFrame(k));
    const a = d.getAnimations(), b = s.getAnimations(), t = (x) => x.effect.getComputedTiming().duration;
    [...a, ...b].forEach((x) => x.pause());
    const out = [];
    for (let k = 0; k <= 160; k += 16) { [...a, ...b].forEach((x) => { x.currentTime = k; }); out.push([+getComputedStyle(d).opacity, +getComputedStyle(s).opacity]); }
    [...a, ...b].forEach((x) => x.finish());
    return { panel: a.map(t), scrim: b.map(t), out };
  });
  check('the scrim and the dialog fade together, in the same time and by one curve', r.panel.length > 0 && r.scrim.length > 0 && r.panel[0] === r.scrim[0] && r.out.every(([x, y]) => Math.abs(x - y) < 0.02), JSON.stringify(r));
});
test('#610: a scrim turned round half-way leaves with its panel all the same', ALONE, async ({ newPage }) => {
  const p = await openAt(newPage, 'overlays');
  const open = hook(p.locator('[data-demo="dialogs-sheets"]'), 'button', 'edit-place');
  await p.setViewportSize({ width: 390, height: 844 }); await pw.quiet(p);
  await open.click(); await p.locator('.sg-sheet').waitFor();
  /* closed while it still darkens */
  const r = await p.evaluate(async () => {
    const f = () => new Promise((k) => requestAnimationFrame(k)), d = document.querySelector('.sg-sheet'), s = [...document.querySelectorAll('.sg-scrim')].at(-1);
    for (let i = 0; i < 60 && !(+getComputedStyle(s).opacity > 0.1); i++) await f();
    const at = +getComputedStyle(s).opacity;
    d.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    for (let i = 0; i < 60 && s.classList.contains('is-open'); i++) await f();
    const a = s.getAnimations(), now = +getComputedStyle(s).opacity, time = a.map((x) => x.effect.getComputedTiming().duration), panel = d.getAnimations().map((x) => x.effect.getComputedTiming().duration);
    return { at, now, time, panel };
  });
  check('it takes the whole of the sheet\'s exit, from how dark it was', r.time.length === 1 && r.time[0] === 260 && r.panel.includes(260) && r.now > 0.05, JSON.stringify(r));
});
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* #806: the second press of a double click on what opened a panel fell on the panel's new scrim and dismissed it */
test('#806: a double click on the trigger leaves the panel open', ALONE, async ({ newPage }) => {
  const p = await openAt(newPage, 'overlays');
  /* a point of the scrim well away from the panel and from where the trigger was pressed */
  const far = (sel, [x, y]) => p.evaluate(([sel, x, y]) => {
    const r = document.querySelector(sel).getBoundingClientRect(), at = [[8, 8], [innerWidth - 8, 8], [8, innerHeight - 8], [innerWidth - 8, innerHeight - 8]];
    return at.find(([a, b]) => (a < r.left || a > r.right || b < r.top || b > r.bottom) && Math.hypot(a - x, b - y) > 60 && document.elementFromPoint(a, b)?.classList.contains('sg-scrim')) ?? null;
  }, [sel, x, y]);
  /* (the action sheet, once up, is over its own trigger: its second press falls on the scrim only while it rises) */
  for (const [id, sel, covered] of [['share-options', '.sg-actionsheet', true], ['edit-place', '.sg-sheet'], ['open-filters', '.sg-drawer'], ['open-console', '.sg-drawer'], ['open-logs', '.sg-drawer']]) {
    const btn = hook(p, 'button', id), panel = p.locator(sel);
    await btn.scrollIntoViewIfNeeded();
    const at = await center(btn);
    /* opened once first: the second press of a double click would fall on the scrim, not on the panel or the trigger */
    await p.mouse.click(...at);
    await panel.waitFor(); await settle(p);
    const under = await p.evaluate(([x, y]) => document.elementFromPoint(x, y)?.className ?? '', at);
    if (!covered) check(`${id}: open, the scrim is over the trigger`, /\bsg-scrim\b/.test(under), under);
    await p.keyboard.press('Escape');
    need(await gone(p, panel), `${id} did not close on Escape`);
    await p.waitForTimeout(600);   /* fixed: past the 500 ms in which a press repeats the last */
    await p.mouse.dblclick(...at);
    await p.waitForTimeout(900);
    await settle(p);
    const inside = await panel.evaluateAll((els) => els.length === 1 && els[0].contains(document.activeElement));
    check(`${id}: a double click leaves it open, with the focus inside`, inside, `panels=${await panel.count()}`);
    const spot = await far(sel, at);
    if (!spot) { check(`${id}: a place on the scrim away from the panel`, false); continue; }
    await p.mouse.click(...spot);
    check(`${id}: a press on the scrim after that closes it`, await gone(p, panel));
    /* opened, and the scrim pressed elsewhere straight away: closed, with no wait */
    await p.mouse.click(...at);
    await panel.waitFor();
    const spot2 = await far(sel, at);
    if (spot2) await p.mouse.click(...spot2);
    check(`${id}: a press elsewhere on the scrim just after opening closes it`, !!spot2 && await gone(p, panel));
  }
  /* a trigger that toggles itself is pressed twice: open, then closed */
  for (const [id, sel] of [['info', '.sg-popover'], ['directions', '.sg-menu']]) {
    const btn = hook(p, 'button', id);
    await btn.scrollIntoViewIfNeeded();
    await p.mouse.dblclick(...await center(btn));
    await p.waitForTimeout(900);
    await settle(p);
    check(`${id}, which toggles: a double click opens it and closes it`, (await p.locator(sel).count()) === 0);
  }
});

test('#610: an accordion unfolds from its first line, and swings', ALONE, async ({ newPage }) => {
  const p = await openAt(newPage, 'display');
  const demo = p.locator('[data-demo="accordion"]');
  await demo.scrollIntoViewIfNeeded(); await pw.quiet(p);
  const seen = await demo.evaluate((d) => new Promise((done) => {
    const b = d.querySelector('.sg-accordion__trigger[aria-expanded="false"]:not([disabled])'), item = b.closest('.sg-accordion__item'), region = item.querySelector('.sg-accordion__region'), con = item.querySelector('.sg-accordion__content'), out = [];
    const f = () => { const r = region.getBoundingClientRect(), c = con.getBoundingClientRect(); if (r.height > 0) out.push([c.top - r.top, c.height / con.offsetHeight]); if (out.length < 90) requestAnimationFrame(f); else done(out); };
    b.click(); requestAnimationFrame(f);
  }));
  check('its content stays at the heading\'s edge in every frame', seen.every(([top]) => Math.abs(top) < 0.6), JSON.stringify(seen.slice(0, 8)));
  const unfolds = JSON.stringify([Math.min(...seen.map((x) => x[1])), Math.max(...seen.map((x) => x[1])), seen.at(-1)[1]]);
  check('it comes to rest at its height', Math.abs(seen.at(-1)[1] - 1) < 0.005, unfolds);
  check('it opens from flat, past its height once', Math.min(...seen.map((x) => x[1])) < 0.9 && Math.max(...seen.map((x) => x[1])) > 1.01, unfolds, { timing: true });
});
test('#610: bars never pass their values, stay in their places, and swing in width', ALONE, async ({ newPage }) => {
  const p = await newPage();
  await p.addInitScript(() => {
    window.__rise = []; const o = Element.prototype.animate;
    Element.prototype.animate = function (...a) { const x = o.apply(this, a); if (this.matches?.('g[data-col], .sg-chart__bar')) { x.pause(); window.__rise.push(x); } return x; };
  });
  await p.goto(`${pw.GALLERY}/?${LIVELY}#/charts`);
  /* each of the three drawn and rising: a count of the page's animations was reached by its other charts alone */
  const drawn = await pw.until(p, () => ['bar', 'bar-signed', 'bar-horizontal'].every((id) => { const root = document.querySelector(`[data-demo="${id}"]`); return root?.querySelectorAll('.sg-chart__bar').length > 5 && window.__rise.some((a) => root.contains(a.effect.target)); }), null, { max: 10000 });
  if (!drawn) throw new Error('a bar chart was not drawn');
  const r = await p.evaluate(() => {
    const out = {};
    for (const [id, x, y, w, h] of [['bar', 'left', 'top', 'width', 'height'], ['bar-signed', 'left', 'top', 'width', 'height'], ['bar-horizontal', 'top', 'left', 'height', 'width']]) {
      const root = document.querySelector(`[data-demo="${id}"]`), bars = [...root.querySelectorAll('.sg-chart__bar')], as = window.__rise.filter((a) => root.contains(a.effect.target));
      const read = () => bars.map((b) => { const q = b.getBoundingClientRect(); return { mid: q[x] + q[w] / 2, across: q[w], long: q[h] }; });
      as.forEach((a) => { a.currentTime = a.effect.getComputedTiming().endTime - 0.01; }); const end = read();
      let past = 0, off = 0, wide = 0, thin = 1; const low = end.map(() => 1), swing = end.map(() => 0);
      for (let t = 0; t <= 1200; t += 16) { as.forEach((a) => { a.currentTime = Math.min(t, a.effect.getComputedTiming().endTime - 0.01); }); read().forEach((b, k) => { if (end[k].long < 2) return; past = Math.max(past, b.long - end[k].long); low[k] = Math.min(low[k], b.long / end[k].long); if (b.long > 0) swing[k] = Math.max(swing[k], b.across / end[k].across); if (b.long > 0) { off = Math.max(off, Math.abs(b.mid - end[k].mid)); wide = Math.max(wide, b.across / end[k].across); thin = Math.min(thin, b.across / end[k].across); } }); }
      out[id] = { n: bars.length, anims: as.length, past, off, wide, thin, from: Math.max(...low.filter((_, k) => end[k].long >= 2)), least: Math.min(...swing.filter((_, k) => end[k].long >= 2)) };
    }
    return out;
  });
  for (const [id, b] of Object.entries(r)) check(`${id}: every bar grows from nothing to its value and no further, about its own middle, drawn thin and swinging past its width once`, b.n > 5 && b.past < 0.6 && b.off < 0.6 && b.thin < 0.8 && b.wide > 1.01 && b.wide < 1.1 && b.from < 0.1 && b.least > 1.01, JSON.stringify(b));
});
