// Interaction checks on the docs app (vite preview on :4173 or E2E_PORT). usage: node tests/e2e/interact.mjs [shotDir]
// covers: controls, navigation, overlays, layout   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Badge, BadgeAnchor, Button, IconButton, Stepper, Switch, Tabs   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
import * as pw from './pw.mjs';
import { words } from './words.mjs';
const chromium = pw[process.env.BROWSER || 'chromium'];
const out = process.argv[2];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
/* Q: display settings for the whole run, e.g. Q='?motion=calm' or Q='?mode=dark&hc=1&rt=1' */
const Q = process.env.Q || '';
{ const g = p.goto.bind(p); p.goto = (u, o) => g(u.replace(`${pw.GALLERY}/#`, `${pw.GALLERY}/${Q}#`), o); }
const errs = [];
p.on('pageerror', (e) => errs.push(e.message));
/* our own errors only: a third-party resource (the font CDN) failing is reported separately, not as a page error */
const external = [];
p.on('console', (m) => { if (m.type() !== 'error') return; const url = m.location()?.url ?? ''; if (url && !url.includes('localhost')) external.push(`${m.text()} (${url})`); else errs.push(m.text()); });
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const shot = async (n) => out && p.screenshot({ path: `${out}/i-${n}.png` });
const center = async (loc) => { const r = await loc.boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
/* a demo's own words, as its page (or the site's settings) writes them in English and Korean (t({ en, ko })): where
   they are what tells one element from another, or what a check reads */
const L = (en, ko) => (pw.LANG === 'en' ? en : ko);
/* an element by a hook of the demo's (data-case) and its role, so that losing either fails */
const hook = (scope, role, id) => scope.getByRole(role).and(scope.locator(`[data-case="${id}"]`));
/* whether the element has the focus */
const has = (loc) => loc.evaluate((e) => e === document.activeElement);

/* ---------- tab bar: tap travels as a stretching drop, drag follows the finger, release selects ---------- */
await p.goto(`${pw.GALLERY}/#/navigation`); await p.waitForTimeout(600);
const bar = p.locator('.sg-tabbar__bar').first(), tabs = bar.locator('.sg-tabbar__item');
const ind = bar.locator('.sg-tabbar__indicator');
const w0 = (await ind.boundingBox()).width;
await tabs.nth(2).click();
const widths = [];
for (let i = 0; i < 12; i++) { widths.push((await ind.boundingBox()).width); await p.waitForTimeout(16); }
await p.waitForTimeout(500);
const end = await ind.boundingBox(), t2 = await tabs.nth(2).boundingBox();
ok('tab tap: the drop stretches while travelling', Math.max(...widths) > w0 * 1.25, `rest ${w0.toFixed(0)}px, peak ${Math.max(...widths).toFixed(0)}px`);
ok('tab tap: settles on the tapped tab', Math.abs(end.x - t2.x) < 1.5 && Math.abs(end.width - t2.width) < 1.5 && (await tabs.nth(2).getAttribute('aria-selected')) === 'true');
const [x0, y0] = await center(tabs.nth(2)), [x1] = await center(tabs.nth(0));
await p.mouse.move(x0, y0); await p.mouse.down();
for (let i = 1; i <= 10; i++) { await p.mouse.move(x0 + ((x1 - x0) * i) / 20, y0); await p.waitForTimeout(16); }
await shot('tab-drag');
const mid = await ind.boundingBox();
ok('tab drag: indicator follows the finger (inside the bar)', mid.x < t2.x - 20 && mid.y >= (await bar.boundingBox()).y, `x ${mid.x.toFixed(0)}`);
for (let i = 11; i <= 20; i++) { await p.mouse.move(x0 + ((x1 - x0) * i) / 20, y0); await p.waitForTimeout(16); }
await p.mouse.up(); await p.waitForTimeout(600);
ok('tab drag: release selects the tab under it', (await tabs.nth(0).getAttribute('aria-selected')) === 'true');
await tabs.nth(1).focus(); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(400);
ok('tab keyboard: arrow keys move the selection', (await tabs.nth(1).getAttribute('aria-selected')) === 'true' || (await tabs.nth(2).getAttribute('aria-selected')) === 'true');

/* the action slot: inside the bar's glass, after a hairline; pressing it is not choosing a tab */
{
  const act = bar.locator('.sg-tabbar__action'), selBefore = await tabs.evaluateAll((t) => t.findIndex((x) => x.getAttribute('aria-selected') === 'true'));
  const inside = await act.evaluate((a) => a.parentElement.classList.contains('sg-tabbar__bar') && a.previousElementSibling?.classList.contains('sg-tabbar__divider'));
  await p.waitForTimeout(700);   /* the drop from the previous check has settled */
  const i0 = await ind.boundingBox(); await act.click(); await p.waitForTimeout(500); const i1 = await ind.boundingBox();
  const selAfter = await tabs.evaluateAll((t) => t.findIndex((x) => x.getAttribute('aria-selected') === 'true'));
  ok('tab bar: the action sits inside the bar after a hairline; pressing it leaves the selection where it is', inside && selAfter === selBefore && Math.abs(i1.x - i0.x) < 1, `inside ${inside}, tab ${selBefore} -> ${selAfter}`);
}

await p.goto(`${pw.GALLERY}/#/buttons`); await p.waitForTimeout(500);
const gh = (await p.locator('.sg-button-group').first().boundingBox()).height, ih = (await p.locator('.demo--media .sg-button--glass.sg-button--icon').first().boundingBox()).height;
const gr = await p.locator('.sg-button-group').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius), ir = await p.locator('.demo--media .sg-button--glass.sg-button--icon').first().evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
ok('button group: same height and corner as the buttons beside it', gh === ih && gr === ir, `group ${gh}px/${gr}, button ${ih}px/${ir}`);

/* a toggle (#382): a plain or neutral button with aria-pressed="true" holds the press's fill, with a 1 px line in the
   tertiary label colour and the text in the label colour, under the pointer too; pressed again, it lets go */
{
  const look = (x) => {
    const tok = (name, prop = 'backgroundColor') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; x.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };
    const c = getComputedStyle(x);
    /* the line, and in high contrast the selection outline after it: the whole shadow as the rule writes it */
    const s = document.createElement('span'); s.style.boxShadow = 'inset 0 0 0 1px var(--sg-label-tertiary), var(--sg-selection-outline)'; x.append(s);
    const shadow = getComputedStyle(s).boxShadow; s.remove();
    return { pressed: x.getAttribute('aria-pressed'), fill: c.backgroundColor === tok('--sg-fill-strong'), ink: c.color === tok('--sg-label', 'color'), line: c.boxShadow === shadow };
  };
  const done = (x) => Promise.all(x.getAnimations().map((a) => a.finished));
  const toggles = p.locator('#demo-toggle-buttons .sg-button[aria-pressed]');
  const n = await toggles.count(), rows = [];
  for (let i = 0; i < n; i++) {
    const t = toggles.nth(i);
    if ((await t.getAttribute('aria-pressed')) !== 'true') { await t.click(); }
    await p.mouse.move(0, 0); await t.evaluate(done);
    const rest = await t.evaluate(look);
    await t.hover(); await t.evaluate(done);
    const hover = await t.evaluate(look);
    await t.click(); await p.mouse.move(0, 0); await t.evaluate(done);
    const off = await t.evaluate(look);
    rows.push({ name: (await t.getAttribute('aria-label')) ?? (await t.innerText()), rest, hover, off });
  }
  ok('toggle buttons: pressed, the strong fill with a 1 px line and label text, also under the pointer; pressed again, none (#382)',
    n === 3 && rows.every((r) => r.rest.pressed === 'true' && r.rest.fill && r.rest.ink && r.rest.line && r.hover.fill && r.hover.ink && r.hover.line
      && r.off.pressed === 'false' && !r.off.fill && !r.off.line), JSON.stringify(rows));
}

/* a glass button held down with Space sinks and its light gathers, as pressable glass does under a mouse or pen (§1).
   Where a held Space makes the button :active (Chromium, WebKit; Firefox does not, for any pressable glass) */
{
  const g = p.locator('.docs__page .sg-button--glass:not(.sg-button--icon)').first();
  /* read once the transitions (the button's and its light's) have run their course, up to 2 s: the style is read
     first, which starts any still pending (a runner drawing a frame every few hundred ms, WebKit on one CPU, #299, may
     not have started them 150 ms after the key), then those running are waited for. Only the end states are judged,
     as before */
  const settled = (e) => { getComputedStyle(e).transform; getComputedStyle(e, '::after').opacity; return Promise.race([Promise.all(e.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 2000))]); };
  await g.focus(); await p.keyboard.down('Space'); await p.waitForTimeout(150);
  await g.evaluate(settled);
  const held = await g.evaluate((e) => ({ active: e.matches(':active'), sheen: getComputedStyle(e, '::after').opacity, scale: new DOMMatrix(getComputedStyle(e).transform).a }));
  await p.keyboard.up('Space'); await p.waitForTimeout(150);
  await g.evaluate(settled); await p.waitForTimeout(50);
  const rest = await g.evaluate((e) => getComputedStyle(e, '::after').opacity);
  if (held.active || (process.env.BROWSER || 'chromium') !== 'firefox')
    ok('glass button: held with Space it sinks and the light gathers, then lets go', +held.sheen > 0.99 && held.scale < 0.97 && +rest < 0.01, JSON.stringify({ ...held, rest }));
}

/* a press from the keyboard that starts loading keeps the focus on the button, and Tab goes on from there (#122).
   The demo loads for 1.5 s. WebKit's Tab skips buttons (a macOS setting): there the Tab step is not checked */
{
  const dl = hook(p, 'button', 'download'), webkit = (process.env.BROWSER || 'chromium') === 'webkit';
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
    await p.keyboard.press(key); await p.waitForTimeout(350);   /* the label has faded */
    const s = await state();
    ok(`button loading (${key}): keeps the focus and its ring, says aria-disabled and aria-busy, looks as before (dimmed, label hidden)`,
      before.focused && (webkit || before.ring) && s.focused && s.ring && !s.disabled && s.ariaDisabled === 'true' && s.busy === 'true' && Math.abs(parseFloat(s.opacity) - 0.42) < 0.01 && parseFloat(s.label) < 0.05, JSON.stringify(s));
  }
  /* pressing again while loading does nothing (its click is cancelled before the demo's handler could see it); Tab
     moves on to the next control (the disabled button is skipped) */
  await dl.evaluate((e) => { window.__clicks = []; window.addEventListener('click', (ev) => { if (ev.target.closest('button') === e) { window.__clicks.push(ev); } }, { capture: true }); });
  await p.keyboard.press('Enter'); await p.waitForTimeout(50);
  const still = { ...(await state()), clicks: await p.evaluate(() => window.__clicks.map((ev) => ev.defaultPrevented)) };
  ok('button loading: a second press is cancelled, and it stays loading and focused', still.focused && still.busy === 'true' && still.clicks.length === 1 && still.clicks[0] === true, JSON.stringify(still));
  if (!webkit) {
    await p.keyboard.press('Tab');
    const next = await p.evaluate(() => document.activeElement?.textContent.trim());
    ok('button loading: Tab goes on to the next control, not from the top of the page', await has(hook(p, 'button', 'add')), `next "${next}"`);
    await p.keyboard.press('Shift+Tab');
    const back = await state();
    ok('button loading: Shift+Tab comes back onto it while it is still loading', back.focused && back.busy === 'true', JSON.stringify(back));
  }
  await idle();
  ok('button loading: ends as a normal button again', await dl.evaluate((e) => !e.hasAttribute('aria-disabled') && !e.hasAttribute('aria-busy') && !e.disabled));
}

/* ---------- badges: still when they come with the page, a pop when one arrives while the user looks ---------- */
{
  /* every badge animation, counted from before the page's first script runs (a finished pop cannot slip past) */
  const q = await b.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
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
  await q.goto(`${pw.GALLERY}/${Q}#/navigation`); await q.waitForTimeout(600);
  const load = await anims(), onLoad = await badges();
  ok('badges: none pops on a direct load of the page', onLoad >= 2 && load.length === 0, `${load.length} animations of ${onLoad} badges`);
  await q.goto(`${pw.GALLERY}/${Q}#/inputs`); await q.waitForTimeout(400); await anims();
  await q.evaluate(() => { location.hash = '#/navigation'; }); await q.waitForTimeout(600);
  const nav = await anims(), onNav = await badges();
  ok('badges: none pops on a client navigation to the page', onNav >= 2 && nav.length === 0, `${nav.length} animations of ${onNav} badges`);
  /* the live-arrival demo: its count starts empty; the first message brings the badge, the second changes its count */
  await q.evaluate(() => { location.hash = '#/lists'; }); await q.waitForTimeout(600); await anims();
  const demo = q.locator('[data-demo="badge-arrival"]'); await demo.scrollIntoViewIfNeeded();
  const more = hook(demo, 'button', 'new-message');
  const reduced = /[?&]rm=1/.test(Q);   /* the usual matrix runs this suite without rm=1; reduce-motion.mjs checks the fade */
  await more.click(); await q.waitForTimeout(100);
  const arrive = await anims();
  ok('badges: one that arrives while the user looks pops in once (with reduced motion, a fade)', arrive.length === 1
    && (reduced ? arrive[0].every((f) => f.transform === undefined) && arrive[0][0].opacity === 0 && arrive[0].at(-1).opacity === 1 : arrive[0][0].transform === 'scale(0.4)'), JSON.stringify(arrive));
  await more.click(); await q.waitForTimeout(100);
  const bump = await anims();
  ok('badges: a new count bumps it once (with reduced motion, not at all)', reduced ? bump.length === 0 : bump.length === 1 && bump[0][0].transform === 'scale(1.28)', JSON.stringify(bump));
  await q.close();
}

await p.goto(`${pw.GALLERY}/#/navigation`); await p.waitForTimeout(600);
{
  const geo = await p.locator('.sg-tabbar__icon:has(.sg-badge)').first().evaluate((ic) => {
    const g = ic.querySelector('svg').getBoundingClientRect(), b = ic.querySelector('.sg-badge').getBoundingClientRect(), bar = ic.closest('.sg-tabbar__bar').getBoundingClientRect();
    return { overlapX: g.right - b.left, overlapY: b.bottom - g.top, insideBar: b.top >= bar.top && b.right <= bar.right, h: b.height };
  });
  ok('tab badge: on the glyph corner (small overlap), inside the bar, 16 px', geo.overlapX > 0 && geo.overlapX <= 8 && geo.overlapY > 0 && geo.overlapY <= 12 && geo.insideBar && Math.abs(geo.h - 16) < 0.5, JSON.stringify(geo));
}

/* page dots are drawn 7 px but take the pointer over the control's height and up to their neighbours: a press 10 px
   above a dot, or in the gap beside it, lands on it; Tab reaches the current dot, and the arrows move the focus with
   the page */
{
  const pc = p.locator('.docs__page .sg-pagecontrol').first(); await pc.scrollIntoViewIfNeeded();
  const hit = await pc.evaluate((c) => {
    const d = [...c.querySelectorAll('.sg-pagecontrol__dot')], r = d[3].getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    const at = (x, y) => d.indexOf(document.elementFromPoint(x, y));
    const box = c.getBoundingClientRect(), row = [];
    for (let px = Math.ceil(box.left) + 1; px < box.right - 1; px++) row.push(at(px, box.top + box.height / 2));
    return { above: at(x, y - 10), below: at(x, y + 10), gap: at(r.right + 2, y), dead: row.filter((i) => i < 0).length, dot: [r.width, r.height] };
  });
  ok('page control: a dot takes the pointer above, below and beside it, no dead gaps; it is still drawn 7 px', hit.above === 3 && hit.below === 3 && hit.gap === 3 && hit.dead === 0 && hit.dot[1] === 7, JSON.stringify(hit));
  const cur = pc.locator('.sg-pagecontrol__dot[aria-current="true"]');
  await cur.focus(); const from = await cur.getAttribute('aria-label');
  await p.keyboard.press('ArrowRight');
  const moved = await p.evaluate(() => { const a = document.activeElement; return { dot: a.classList.contains('sg-pagecontrol__dot'), current: a.getAttribute('aria-current'), name: a.getAttribute('aria-label'), ring: a.matches(':focus-visible') }; });
  await p.keyboard.press('ArrowLeft');
  ok('page control: the focus is on the current dot and moves with the page, named by it', moved.dot && moved.current === 'true' && moved.name !== from && moved.ring, JSON.stringify({ from, ...moved }));
}

/* ---------- inputs ---------- */
await p.goto(`${pw.GALLERY}/#/inputs`); await p.waitForTimeout(600);
const sw = p.locator('.docs__page .sg-switch').first();
const before = await sw.getAttribute('aria-checked');
await sw.click(); await p.waitForTimeout(350);
ok('switch: click toggles', (await sw.getAttribute('aria-checked')) !== before);
const sb = await sw.boundingBox();
await p.mouse.move(sb.x + 10, sb.y + sb.height / 2); await p.mouse.down();
await p.mouse.move(sb.x + sb.width - 6, sb.y + sb.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(350);
ok('switch: drag to the on side turns it on', (await sw.getAttribute('aria-checked')) === 'true');
/* both directions: the thumb stretches toward travel and never leaves the rail */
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
ok('switch: on and off travel alike — stretch toward travel, stay inside the rail (a lively bounce may use some of the 2 px gap)', tOn.minL >= 0.5 && tOn.minR >= 0.5 && tOff.minL >= 0.5 && tOff.minR >= 0.5 && Math.abs(tOn.minR - tOff.minL) < 0.3 && tOn.maxW > tOn.endW + 2 && tOff.maxW > tOff.endW + 2 && Math.abs((tOn.maxW - tOn.endW) - (tOff.maxW - tOff.endW)) < 1,
  `on: gap L ${tOn.minL.toFixed(1)} R ${tOn.minR.toFixed(1)} stretch ${(tOn.maxW - tOn.endW).toFixed(1)} · off: gap L ${tOff.minL.toFixed(1)} R ${tOff.minR.toFixed(1)} stretch ${(tOff.maxW - tOff.endW).toFixed(1)}`);

/* pressed where it is drawn: brought into view first, as the page above it may grow */
const sl = p.locator('.sg-slider').first();
await sl.scrollIntoViewIfNeeded();
const slb = await sl.boundingBox();
await p.mouse.move(slb.x + slb.width * 0.2, slb.y + slb.height / 2); await p.mouse.down();
await p.mouse.move(slb.x + slb.width * 0.8, slb.y + slb.height / 2, { steps: 8 });
/* the bubble fades in over 140 ms: waited for while held, up to 3 s, as a runner drawing a frame every few hundred ms
   (#299) has not started the fade 220 ms after the drag */
await p.waitForTimeout(220);
const bubble = sl.locator('.sg-slider__bubble');
/* read in the same frame as the slider's held state, before the screenshot (at one CPU a WebKit screenshot took long
   enough for the bubble to be gone by a later read) */
const { shown, bubbleOp } = await bubble.evaluate((e) => new Promise((res) => {
  const t0 = performance.now();
  const f = () => { const o = +getComputedStyle(e).opacity, held = e.closest('.sg-slider').classList.contains('is-active');
    if (held && o > 0.5) res({ shown: true, bubbleOp: o }); else if (performance.now() - t0 > 3000) res({ shown: false, bubbleOp: o, held }); else requestAnimationFrame(f); };
  f();
}));
await shot('slider-drag');
await p.mouse.up();
const sv = +(await sl.getAttribute('aria-valuenow'));
ok('slider: drag sets the value, bubble shows while held', sv >= 75 && sv <= 85 && shown && +bubbleOp > 0.5, `value ${sv}, bubble ${bubbleOp}, shown within 3 s ${shown}`);
await sl.focus(); await p.keyboard.press('End');
ok('slider: End key → max', (await sl.getAttribute('aria-valuenow')) === '100');
/* a press with the mouse focuses the slider without the keyboard ring (the press focuses it by script, which reads as
   keyboard focus); the first key brings the ring back, and the bubble shows the value for a moment */
{
  await p.locator('.docs__page h1').first().click();   /* away from the slider (which scrolls the page up) */
  await sl.scrollIntoViewIfNeeded();
  const r = await sl.boundingBox();
  await p.mouse.click(r.x + r.width * 0.4, r.y + r.height / 2); await p.waitForTimeout(250);
  const ring = () => sl.evaluate((e) => ({ focused: document.activeElement === e, outline: getComputedStyle(e.querySelector('.sg-slider__thumb')).outlineStyle, bubble: +getComputedStyle(e.querySelector('.sg-slider__bubble')).opacity }));
  const pressed = await ring();
  await p.keyboard.press('ArrowLeft'); await p.waitForTimeout(250);
  const keyed = await ring();
  await p.waitForTimeout(1200);
  const later = await ring();
  /* Firefox keeps a focus that began with the pointer out of :focus-visible when keys follow, for every element: there
     the ring stays off, as the browser decides */
  const ringBack = (process.env.BROWSER || 'chromium') === 'firefox' || (keyed.outline !== 'none' && later.outline !== 'none');
  ok('slider: a mouse press shows no focus ring; a key brings it back with the value bubble, which goes after a moment', pressed.focused && pressed.outline === 'none' && ringBack && keyed.bubble > 0.9 && later.bubble < 0.01, JSON.stringify({ pressed, keyed, later }));
}
const seg = p.locator('.docs__page .sg-segmented').first();
await seg.locator('.sg-segmented__item').nth(3).click(); await p.waitForTimeout(900);
const si = await seg.locator('.sg-segmented__indicator').boundingBox(), s3 = await seg.locator('.sg-segmented__item').nth(3).boundingBox();
ok('segmented: indicator lands on the chosen segment', Math.abs(si.x - s3.x) < 1.5 && Math.abs(si.width - s3.width) < 1.5);
/* segments take the small-control text role at both sizes (§2: control-sm is for small buttons, segments and chips); sm
   was 13 px */
{
  const f = await p.evaluate(() => { const probe = document.createElement('span'); probe.style.fontSize = 'var(--sg-text-control-sm-size)'; document.querySelector('.docs__page').append(probe); const want = getComputedStyle(probe).fontSize; probe.remove();
    return { want, md: getComputedStyle(document.querySelector('.docs__page .sg-segmented:not(.sg-segmented--sm) .sg-segmented__item')).fontSize, sm: getComputedStyle(document.querySelector('.docs__page .sg-segmented--sm .sg-segmented__item')).fontSize }; });
  ok('segmented: the text is the control-sm role at both sizes', f.md === f.want && f.sm === f.want, JSON.stringify(f));
}
const field = p.locator('input.sg-field__input').first();
await field.fill('헤론'); await p.locator('.sg-field__clear').first().click();
ok('text field: clear button empties the field and keeps focus', (await field.inputValue()) === '' && (await field.evaluate((e) => e === document.activeElement)));
/* a disabled chip is dimmed, keeps the default cursor, does not light up on hover, press in or toggle (its demo
   would toggle it); a chosen chip keeps its tint under the pointer (#167) */
{
  const off = p.locator('.docs__page .sg-chip:disabled').first(), on = p.locator('.docs__page .sg-chip[aria-pressed="true"]').first();
  await off.scrollIntoViewIfNeeded(); await p.mouse.move(0, 0); await p.waitForTimeout(200);
  const bg = (l) => l.evaluate((e) => getComputedStyle(e).backgroundColor);
  const look = await off.evaluate((e) => ({ opacity: getComputedStyle(e).opacity, cursor: getComputedStyle(e).cursor }));
  ok('chip: a disabled chip is dimmed, with the default cursor', look.opacity === '0.42' && look.cursor === 'default', JSON.stringify(look));
  const [offBg, onBg] = [await bg(off), await bg(on)];
  await off.hover(); await p.waitForTimeout(250); const offHover = await bg(off);
  await on.hover(); await p.waitForTimeout(250); const onHover = await bg(on);
  ok('chip: hover — a disabled chip stays as it is, a chosen chip keeps its tint', offHover === offBg && onHover === onBg, JSON.stringify({ offBg, offHover, onBg, onHover }));
  const b = await off.boundingBox();
  await p.mouse.move(b.x + 10, b.y + 10); await p.mouse.down(); await p.waitForTimeout(150);
  const scale = await off.evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
  await p.mouse.up(); await p.waitForTimeout(100);
  ok('chip: a disabled chip does not press in or toggle', Math.abs(scale - 1) < 0.005 && (await off.getAttribute('aria-pressed')) === 'false', `scale ${scale}, aria-pressed ${await off.getAttribute('aria-pressed')}`);
}

/* ---------- overlays ---------- */
await p.goto(`${pw.GALLERY}/#/overlays`); await p.waitForTimeout(600);
const dirBtn = hook(p, 'button', 'directions');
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
await p.waitForTimeout(600); await shot('menu');
const menuBox = await p.locator('.sg-menu').boundingBox(), btnBox = await dirBtn.boundingBox();
ok('menu: blooms from the anchor (scaled < 1 early, placed below it)', early.every((a) => a < 0.98) && menuBox.y >= btnBox.y + btnBox.height, `early scale ${early.map((a) => a.toFixed(2)).join(', ')}`);
/* snappy enough, in two parts that do not depend on how fast the runner draws:
   - it starts at once: the panel is there with its bloom running within two frames of the click (what happens before
     the bloom, placing and focusing, would show here);
   - the curve: how long the bloom takes to reach 90 % of the size and full opacity, read on its animations' own clock
     (paused and stepped 2 ms at a time, playback rate included). By wall clock a loaded Firefox runner read 113–176 ms
     for the same curve; frame pacing as such is perf.mjs's */
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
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
ok('menu: blooms from the click on: running within two frames', bloom.onset <= 2, `frame ${bloom.onset}${bloom.error ? ` (${bloom.error})` : ''}`);
ok('menu: reaches 90 % size (and full opacity) within ~150 ms', t90 <= 170, `${t90.toFixed(0)} ms`);
ok('menu: focus moves into the menu', await p.evaluate(() => document.activeElement?.classList.contains('sg-menu__item')));
await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
ok('menu: Enter selects and closes; focus returns to the button', (await p.locator('.sg-menu').count()) === 0 && (await dirBtn.evaluate((e) => e === document.activeElement)));
await dirBtn.click(); await p.waitForTimeout(400); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
ok('menu: Esc closes', (await p.locator('.sg-menu').count()) === 0);

/* Popover width (#132): the demo sets 360 px, past the 340 px a popover fitting its content stops at; a screen
   narrower than that plus the 12 px gutters caps it (at 390 px, one with a classic scrollbar: 375 less 24). Gutters
   measured against the view less a classic scrollbar */
{
  const infoBtn = hook(p, 'button', 'info');
  await infoBtn.click(); await p.waitForTimeout(600);
  const pop = p.locator('.sg-portal .sg-popover');
  const measure = async () => ((await pop.count()) === 1 ? pop.evaluate((e) => { const r = e.getBoundingClientRect(), vw = document.documentElement.clientWidth; return { w: e.offsetWidth, l: Math.round(r.left), r: Math.round(vw - r.right), vw }; }) : null);
  const wide = await measure();
  await p.setViewportSize({ width: 390, height: 900 }); await p.waitForTimeout(400);
  const phone = await measure();
  await p.setViewportSize({ width: 300, height: 900 }); await p.waitForTimeout(400);
  const narrow = await measure();
  await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(400);
  ok('popover: width sets its width, past the 340 px of a content-sized one', wide?.w === 360 && !!phone && phone.w === Math.min(360, phone.vw - 24), `1280: ${JSON.stringify(wide)}, 390: ${JSON.stringify(phone)}`);
  ok('popover: …never wider than the screen less 12 px each side', narrow && narrow.w === narrow.vw - 24 && narrow.l >= 11 && narrow.r >= 11, JSON.stringify(narrow));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
}

/* The visual viewport (#191), Chromium only (no other engine takes a page scale here): zoomed to 2× and panned
   (a wheel over a zoomed page moves the visual viewport inside the window first; else a pinch about a point does),
   then the page scrolled so that the menu's button is 48 px above the bottom of the part shown. The window has room
   below the button, the part shown does not: the menu opens above it, inside the part shown and on its button. A pan
   and a zoom while it is open neither place it again nor take it off its button (Chromium measures client boxes from
   the window, so neither moves the button in the menu's frame: following a moving anchor is left to the unit tests).
   The fixture is checked first (a zoom with no pan, or no page scroll, would not tell the origins apart); a spacer
   above the page gives the page room to scroll */
if ((process.env.BROWSER || 'chromium') === 'chromium') {
  const cdp = await p.context().newCDPSession(p);
  const frames = () => p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const zoom = async (s) => {
    await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: s });
    const got = await p.waitForFunction((k) => Math.abs(visualViewport.scale - k) < 0.05, s, { timeout: 3000 })
      .then(() => true, () => false);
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
  const h = menuBox.height;
  await p.evaluate(() => {
    const d = document.createElement('div'); d.dataset.e2eSpacer = ''; d.style.height = '1200px';
    document.body.prepend(d);
  });
  await dirBtn.scrollIntoViewIfNeeded();
  let zoomed2 = await zoom(2);
  await p.mouse.move(40, 40); await p.mouse.wheel(0, 200); await p.waitForTimeout(400); await frames();
  if (await p.evaluate(() => visualViewport.offsetTop < 1)) {
    await zoom(1);
    const pinch = { x: 640, y: 300, scaleFactor: 2, gestureSourceType: 'mouse' };
    await cdp.send('Input.synthesizePinchGesture', pinch).catch(() => {});
    zoomed2 = await p.waitForFunction(() => visualViewport.scale > 1.9, null, { timeout: 3000 })
      .then(() => true, () => false);
    await frames();
  }
  /* the button 48 px above the bottom of the part shown, by the page's own scroll */
  const v0 = await read();
  await p.evaluate((dy) => scrollBy(0, dy), v0.a.bottom - (v0.v.b - 48)); await p.waitForTimeout(200); await frames();
  const f = await read();
  const fixture = zoomed2 && f.v.t > 0 && f.scrollY > 0 && Math.abs(f.v.b - f.a.bottom - 48) < 3
    && f.ih - f.a.bottom > h + 20;
  await dirBtn.evaluate((b) => b.click()); await p.waitForTimeout(600);
  const o = await read();
  const inside = (q) => !!q.m && q.m.l >= q.v.l + 11 && q.m.r <= q.v.r - 11
    && q.m.t >= q.v.t + 11 && q.m.b <= q.v.b - 11;
  const onIt = (q) => !!q.m && q.m.side === 'top' && Math.abs(q.m.b - (q.a.top - 8)) < 1;
  ok('menu, zoomed in and panned: opens above its button, inside the part shown (the window had room below)',
    fixture && inside(o) && onIt(o), JSON.stringify({ fixture: f, open: o }));
  await p.mouse.move(40, 40); await p.mouse.wheel(0, -60); await p.waitForTimeout(300); await frames();
  const panned = await read();
  const zoomed15 = await zoom(1.5);
  const zoomed = await read();
  const moved = panned.v.t !== o.v.t || panned.scrollY !== o.scrollY;
  /* the wheel may not pan while the open menu locks the page's scroll; whether it moved is reported, not required
     (following a pan is covered by the unit tests: Chromium does not move a document anchor in the panel's frame) */
  ok('menu, zoomed in: a pan and a zoom while it is open leave it above its button',
    zoomed15 && onIt(panned) && onIt(zoomed), JSON.stringify({ moved, panned, zoomed }));
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await zoom(1); await cdp.detach();
  await p.evaluate(() => { document.querySelector('[data-e2e-spacer]')?.remove(); scrollTo(0, 0); });
}

await hook(p, 'button', 'delete-place').click(); await p.waitForTimeout(600); await shot('dialog');
ok('dialog: opens modal with focus inside', (await p.locator('[role=alertdialog]').count()) === 1 && await p.evaluate(() => !!document.activeElement?.closest('[role=alertdialog]')));
await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab');
ok('dialog: Tab stays inside', await p.evaluate(() => !!document.activeElement?.closest('[role=alertdialog]')));
/* a click on the panel's blank space (beside the title) leaves the focus in the panel, not on the page */
{
  const d = await p.locator('.sg-dialog').boundingBox(), t = await p.locator('.sg-dialog__title').boundingBox();
  await p.mouse.click(d.x + d.width - 30, t.y + t.height / 2); await p.waitForTimeout(50);
  const at = await p.evaluate(() => (document.activeElement?.closest('[role=alertdialog]') ? 'inside' : document.activeElement?.tagName));
  await p.keyboard.press('Tab');
  ok('dialog: a click on its blank space keeps the focus in it, and Tab goes on inside', at === 'inside' && await p.evaluate(() => !!document.activeElement?.closest('[role=alertdialog]')), at);
}
ok('dialog: page scroll locked', await p.evaluate(() => document.body.style.overflow === 'hidden'));
await p.keyboard.press('Escape');
/* until the exit animation has finished (up to 2 s): on a busy machine (suites run side by side) it can take longer than its nominal length */
await p.waitForFunction(() => !document.querySelector('[role=alertdialog]') && document.body.style.overflow !== 'hidden', null, { timeout: 2000 }).catch(() => {});
ok('dialog: Esc closes and unlocks scroll', (await p.locator('[role=alertdialog]').count()) === 0 && await p.evaluate(() => document.body.style.overflow !== 'hidden'));

await hook(p, 'button', 'edit-place').click(); await p.waitForTimeout(800); await shot('sheet');
const sheet = p.locator('.sg-sheet');
ok('sheet: opens', (await sheet.count()) === 1);
{
  const g = await p.locator('.sg-sheet__grabber').boundingBox();
  await p.mouse.click(g.x + 30, g.y + g.height / 2); await p.waitForTimeout(50);
  ok('sheet: a click on its blank space keeps the focus in it', await p.evaluate(() => !!document.activeElement?.closest('.sg-sheet')), await p.evaluate(() => document.activeElement?.tagName));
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
  await p.waitForTimeout(300);
  const midDrag = await s1.evaluate((e, g) => ({ dragging: e.classList.contains('is-dragging'), drag: e.dataset.drag ?? null, gap: new Function(`return (${g})`)()(e) }), thumbGap.toString());
  await p.mouse.up(); await p.waitForTimeout(700);
  const after1 = await s1.evaluate((e, g) => ({ checked: e.getAttribute('aria-checked'), cls: e.className, drag: e.dataset.drag ?? null, gap: new Function(`return (${g})`)()(e) }), thumbGap.toString());
  const home = (st, gap) => (st === 'true' ? Math.abs(gap.right - 2) < 0.6 : Math.abs(gap.left - 2) < 0.6);
  ok('switch in a sheet: far from the switch it lets go (thumb goes home, no tracking) and release changes nothing',
    !midDrag.dragging && midDrag.drag === null && home(before1, midDrag.gap) && after1.checked === before1 && after1.cls === 'sg-switch' && after1.drag === null && home(before1, after1.gap), JSON.stringify({ midDrag, after1 }));
  await p.mouse.move(r.x + r.width - 8, r.y + r.height / 2); await p.mouse.down();
  await p.mouse.move(r.x + 4, r.y + r.height / 2, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(600);
  ok('switch in a sheet: still works after that', (await s1.getAttribute('aria-checked')) !== before1);
}
const grab = await p.locator('.sg-sheet__grabber').boundingBox();
await p.mouse.move(grab.x + grab.width / 2, grab.y + 8); await p.mouse.down();
await p.mouse.move(grab.x + grab.width / 2, grab.y + 60, { steps: 6 }); await p.waitForTimeout(150); await p.mouse.up(); await p.waitForTimeout(700);
ok('sheet: a short, slow drag springs back', (await sheet.count()) === 1 && Math.abs((await sheet.boundingBox()).y - grab.y + 0) < 30);
const g2 = await p.locator('.sg-sheet__grabber').boundingBox();
await p.mouse.move(g2.x + g2.width / 2, g2.y + 8); await p.mouse.down();
await p.mouse.move(g2.x + g2.width / 2, g2.y + 420, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(700);
ok('sheet: a long drag (or a quick flick) dismisses', (await sheet.count()) === 0);
await hook(p, 'button', 'edit-place').click(); await p.waitForTimeout(700);
await hook(p.locator('.sg-sheet__header'), 'button', 'sheet-cancel').click(); await p.waitForTimeout(600);
ok('sheet: header Cancel closes it', (await sheet.count()) === 0);
await hook(p, 'button', 'edit-place').click(); await p.waitForTimeout(700);
/* closed once its exit has run: waited for up to 3 s (a slow runner, #299, plays the exit past 600 ms) */
await hook(p.locator('.sg-sheet__header'), 'button', 'sheet-done').click(); await p.waitForTimeout(600);
const sheetGone = await sheet.first().waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false);
ok('sheet: header Done closes it (and toasts)', sheetGone && (await sheet.count()) === 0 && (await p.locator('.sg-toast').count()) >= 1);

await hook(p, 'button', 'share-options').click(); await p.waitForTimeout(600); await shot('actionsheet');
ok('action sheet: opens with focus on Cancel', await p.evaluate(() => document.activeElement?.hasAttribute('data-cancel')));
await p.keyboard.press('Enter'); await p.waitForTimeout(500);
ok('action sheet: Cancel closes', (await p.locator('.sg-actionsheet').count()) === 0);
/* taller than the screen (a phone on its side): it stays inside, the title and the close row in view, and the
   heading and rows scroll together above the close row */
{
  await p.setViewportSize({ width: 667, height: 250 }); await p.waitForTimeout(300);
  await hook(p, 'button', 'share-options').click(); await p.waitForTimeout(700);
  const m = await p.evaluate(() => {
    const a = document.querySelector('.sg-actionsheet'), r = a.getBoundingClientRect(), list = a.querySelector('.sg-actionsheet__list');
    const t = a.querySelector('.sg-actionsheet__title').getBoundingClientRect(), c = a.querySelector('[data-cancel]').getBoundingClientRect();
    const before = list.scrollTop; list.scrollTop = 1e4; const scrolled = list.scrollTop - before; list.scrollTop = before;
    return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, title: Math.round(t.top), cancel: Math.round(c.bottom), scrolls: list.scrollHeight > list.clientHeight, scrolled };
  });
  /* from the close row (it has the focus), Up goes to the last action, out of view: it is scrolled in */
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(150);
  const last = await p.evaluate(() => { const l = document.querySelector('.sg-actionsheet__list'), a = document.activeElement, r = a.getBoundingClientRect(), lr = l.getBoundingClientRect(); return a.closest('.sg-actionsheet__list') && r.top >= lr.top - 0.5 && r.bottom <= lr.bottom + 0.5; });
  ok('action sheet: taller than the screen, it stays in view and its rows scroll (Up from the close row brings the last into view)', m.top >= 0 && m.bottom <= m.vh && m.title >= m.top && m.cancel <= m.bottom && m.scrolls && m.scrolled > 0 && last, JSON.stringify({ ...m, last }));
  /* Home goes to the first action: it comes with the heading above it, not alone at the top of the list (#301) */
  await p.keyboard.press('Home'); await p.waitForTimeout(150);
  const first = await p.evaluate(() => { const l = document.querySelector('.sg-actionsheet__list'), a = document.activeElement, h = l.querySelector('.sg-actionsheet__head'), lr = l.getBoundingClientRect(), ar = a.getBoundingClientRect();
    return { first: a === l.querySelector('.sg-actionsheet__action:not(:disabled)'), head: Math.round(h.getBoundingClientRect().top - lr.top), whole: ar.bottom <= lr.bottom + 0.5 }; });
  ok('action sheet: on a short screen the first action, reached by Home from the last, brings the heading back with it', first.first && first.head === 0 && first.whole, JSON.stringify(first));
  /* a press is not a keyboard move: scrolled to the first action, the heading out of view, a click near the action's
     top edge still lands on it (the list does not move under the pointer) and chooses it */
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  await hook(p, 'button', 'share-options').click(); await p.waitForTimeout(700);
  const at = await p.evaluate(() => { const l = document.querySelector('.sg-actionsheet__list'), a = l.querySelector('.sg-actionsheet__action'); l.scrollTop = a.offsetTop - l.offsetTop; const r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + 4, top: l.scrollTop }; });
  await p.mouse.click(at.x, at.y); await p.waitForTimeout(700);
  const chose = await p.evaluate(() => !document.querySelector('.sg-actionsheet'));
  ok('action sheet: on a short screen a click on the first action, the heading scrolled away, chooses it (the list stays put)', at.top > 0 && chose, JSON.stringify({ ...at, chose }));
  await p.keyboard.press('Escape'); await p.waitForTimeout(600);
  await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(300);
}

/* visually hidden text far down a scroll area that is not positioned, its containing block an outer box: pinned to that
   box's corner, inside the scroll area's frame, not 50 000 px down at its place in the flow, where it made a page as
   tall as a long list (#255, #301) */
{
  const at = await p.evaluate(() => {
    const outer = document.createElement('div');
    outer.style.cssText = 'position: relative; height: 300px; overflow: auto';
    outer.innerHTML = '<div style="height: 120px; overflow: auto"><div style="height: 50000px"></div><span class="sg-visually-hidden">far down</span></div>';
    document.body.append(outer);
    const top = Math.round(outer.querySelector('span').getBoundingClientRect().top - outer.getBoundingClientRect().top);
    outer.remove();
    return top;
  });
  ok('visually hidden text at the end of a long, unpositioned scroll area stays at its containing block\'s corner, inside the scroll area\'s frame', at >= 0 && at <= 120, `${at} px down`);
}

const photo = hook(p, 'button', 'photo');
await photo.scrollIntoViewIfNeeded(); await p.waitForTimeout(200);   /* the page grew: it may start below the fold */
const [px, py] = await center(photo);
await p.mouse.move(px, py); await p.mouse.down(); await p.waitForTimeout(650); await p.mouse.up(); await p.waitForTimeout(500); await shot('context');
ok('context menu: long press lifts the item and opens the menu', (await p.locator('.sg-lift').count()) === 1 && (await p.locator('.sg-menu').count()) === 1);
await p.keyboard.press('Escape'); await p.waitForTimeout(500);
ok('context menu: Esc closes and the lift goes away', (await p.locator('.sg-menu').count()) === 0 && (await p.locator('.sg-lift').count()) === 0);

/* A panel anchored to a point (the context menu) is kept inside the view too (#132): when the view narrows, and when
   it grows while open near the edge. Without an element there is nothing to place it against again */
{
  await photo.scrollIntoViewIfNeeded(); await photo.click({ button: 'right' }); await p.waitForTimeout(700);
  const menu = p.locator('.sg-portal .sg-menu');
  const measure = async () => ((await menu.count()) === 1 ? menu.evaluate((e) => { const r = e.getBoundingClientRect(), vw = document.documentElement.clientWidth; return { w: e.offsetWidth, l: Math.round(r.left), r: Math.round(vw - r.right), vw }; }) : null);
  const at = await measure();
  /* narrowed so its right edge would be past the view: no narrower than the menu's own width needs */
  const vw1 = at ? Math.max(300, Math.round(at.l + at.w / 2)) : 300;
  await p.setViewportSize({ width: vw1, height: 900 }); await p.waitForTimeout(400);
  const narrowed = await measure();
  await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(400);
  ok('point anchor: kept 12 px inside a narrowed view', !!at && at.l + at.w > vw1 - 12 && narrowed && narrowed.l >= 11 && narrowed.r >= 11, `open ${JSON.stringify(at)}, at ${vw1}px ${JSON.stringify(narrowed)}`);
  const before = await measure();
  /* placed against its point again, not kept where the narrow view pushed it */
  ok('point anchor: …back where it opened when the view widens again', !!at && before && before.l === at.l && !!narrowed && narrowed.l < at.l, `open ${JSON.stringify(at)}, back ${JSON.stringify(before)}`);
  await menu.evaluate((e) => { e.style.maxWidth = 'none'; e.style.width = `${document.documentElement.clientWidth - 40}px`; }); await p.waitForTimeout(300);
  const grown = await measure();
  await menu.evaluate((e) => { e.style.maxWidth = ''; e.style.width = ''; }); await p.waitForTimeout(200);
  const shrunk = await measure();
  ok('point anchor: …and when it grows while open', !!before && grown && grown.w === grown.vw - 40 && before.l + grown.w > grown.vw - 12 && grown.l >= 11 && grown.r >= 11, `before ${JSON.stringify(before)}, grown ${JSON.stringify(grown)}`);
  ok('point anchor: …and back at its point when it narrows again', !!before && shrunk && shrunk.l === before.l, `before ${JSON.stringify(before)}, after ${JSON.stringify(shrunk)}`);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
}

await hook(p, 'button', 'toast').click(); await p.waitForTimeout(500); await shot('toast');
/* said through the Toaster's own status region, there before the toast came (#311); the toast itself has no role */
await p.waitForTimeout(200);
const said = await p.evaluate(() => { const r = document.querySelector('.sg-portal--toasts > [role="status"]'); return { text: r?.textContent ?? null, own: document.querySelector('.sg-toast')?.getAttribute('role') ?? null }; });
ok('toast: said once through the Toaster\'s status region, its words in it; the toast has no role of its own', said.text === '오프라인 지도를 받았어요. 서울 · 312 MB.' && said.own === null, JSON.stringify(said));
await hook(p, 'button', 'error-toast').click(); await p.waitForTimeout(500);
const alerted = await p.evaluate(() => document.querySelector('.sg-portal--toasts > [role="alert"]')?.textContent ?? null);
ok('error toast: said through the alert region, its action\'s name with it', alerted === '연결이 끊겼어요. 다시 시도.', JSON.stringify(alerted));
/* an action and no duration: it stays until dismissed (#303) */
await p.mouse.move(5, 600); await p.waitForTimeout(4600);
const errToast = p.locator('.sg-toast[data-tone="danger"]');
ok('error toast with an action: still there after 4.6 s', (await errToast.count()) === 1);
const n0 = await p.locator('.sg-toast').count();
/* its action, by the demo's label for it */
await errToast.getByRole('button', { name: L('Try again', '다시 시도'), exact: true }).click(); await p.waitForTimeout(500);
ok('toast: its action button works (and dismisses it)', (await p.locator('.sg-toast').count()) < n0);
/* WCAG 2.2.1: the toasts' 4 s stop while the pointer is over them or the focus is in one; the focus in a toast that
   leaves goes back where it came from, not to the page */
{
  /* the pointer off the toasts first (it clicked the action of one): they are held under it */
  await p.mouse.move(5, 600);
  await p.waitForFunction(() => !document.querySelector('.sg-toast'), null, { timeout: 6000 }).catch(() => {});
  const err = hook(p, 'button', 'toast');
  await err.click(); await p.waitForTimeout(400);
  const t = p.locator('.sg-toast').first(), tb = await t.boundingBox();
  await p.mouse.move(tb.x + tb.width / 2, tb.y + tb.height / 2); await p.waitForTimeout(4600);
  const held = await p.locator('.sg-toast').count();
  await p.mouse.move(5, 600); await p.waitForTimeout(4600);
  ok('toast: held while the pointer is over it, gone once it has left and the rest of its time has run', held === 1 && (await p.locator('.sg-toast').count()) === 0, `${held} after 4.6 s under the pointer`);
  /* its dismiss button: named by the built-in word, described by the toast's title (#303) */
  await err.focus(); await err.press('Enter'); await p.waitForTimeout(400);
  const close = p.locator('.sg-toast').getByRole('button', { name: words().dismiss, exact: true });
  const desc = await close.evaluate((b) => document.getElementById(b.getAttribute('aria-describedby'))?.textContent);
  ok('toast: a dismiss button, "닫기", described by the toast\'s title', desc === L('Offline map downloaded', '오프라인 지도를 받았어요'), JSON.stringify(desc));
  await close.focus(); await p.waitForTimeout(4600);
  const kept = await p.locator('.sg-toast').count();
  await p.keyboard.press('Enter'); await p.waitForTimeout(500);
  const back = await p.evaluate(() => document.activeElement?.textContent?.trim());
  ok('toast: held while the focus is in it; dismissed, it gives the focus back where it came from', kept === 1 && (await p.locator('.sg-toast').count()) === 0 && await has(err), `${kept} after 4.6 s, focus on "${back}"`);
  /* a fourth: the oldest leaves as a toast leaves (up and away over a few frames), not cut from the stack */
  await p.mouse.move(5, 600);
  await p.waitForFunction(() => !document.querySelector('.sg-toast'), null, { timeout: 6000 }).catch(() => {});
  const plain = hook(p, 'button', 'toast');
  await plain.click(); await p.waitForTimeout(100);
  await p.locator('.sg-toast').first().evaluate((e) => { e.dataset.e2eFirst = '1'; });
  for (let i = 0; i < 2; i++) { await plain.click(); await p.waitForTimeout(250); }
  await p.waitForTimeout(600);   /* the three have come in */
  /* every frame: the oldest's opacity, and whether an animation of its own takes it to 0 over 100 ms or more (its exit),
     and whether the toast was still there when that animation came to its end (not cut short) */
  await p.evaluate(() => { window.__tf = []; window.__exit = 0; window.__whole = null; const t0 = performance.now(); const f = () => { const o = [...document.querySelectorAll('.sg-toast')].find((x) => x.dataset.e2eFirst); if (o) { window.__tf.push([Math.round(performance.now() - t0), +getComputedStyle(o).opacity]);
    for (const a of o.getAnimations()) { const k = a.effect?.getKeyframes?.() ?? [], d = +a.effect?.getTiming?.().duration || 0;
      if (k.length && parseFloat(k.at(-1).opacity) === 0 && d >= 100 && !a.__e2e) { a.__e2e = true; window.__exit = Math.max(window.__exit, d); a.finished.then(() => { window.__whole = o.isConnected; }, () => { window.__whole = false; }); } } }
    if (performance.now() - t0 < 1500) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await plain.click(); await p.waitForTimeout(800);
  /* by its exit, not by frames: an animation of its own fades it out over 100 ms or more, to its end, and then it has gone. A
     runner that draws few frames (Firefox on a CI runner: two in the 200 ms fade) cannot show the fade frame by frame;
     a toast cut from the stack has no exit. The frames part faded are reported */
  const { tf, exit, whole } = await p.evaluate(() => ({ tf: window.__tf, exit: window.__exit, whole: window.__whole })), part = tf.filter(([, o]) => o > 0.05 && o < 0.95).length;
  const gone = await p.evaluate(() => ![...document.querySelectorAll('.sg-toast')].some((x) => x.dataset.e2eFirst));
  ok('toasts: a fourth one makes the oldest leave as a toast leaves (an exit that fades it), not vanish', exit >= 100 && whole === true && gone, `exit ${exit} ms, ${whole ? 'run to its end' : whole === false ? 'cut short' : 'not ended'}, then ${gone ? 'gone' : 'still there'}; ${part} frames part faded, last seen at ${tf.at(-1)?.[0]} ms`);
  await p.waitForTimeout(4500);
}

/* ---------- showcase: an open popover, then another ⓘ — the new one must open (it used to get stuck) ---------- */
await p.goto(`${pw.GALLERY}/#/showcase`); await p.waitForTimeout(700);
/* the showcase's tab bar does not opt in to dragging: a drag across it leaves the selection and the drop alone */
{
  const sbar = p.locator('.sg-tabbar__bar').first(), stabs = sbar.locator('.sg-tabbar__item'), sind = sbar.locator('.sg-tabbar__indicator');
  const before = await stabs.evaluateAll((t) => t.findIndex((x) => x.getAttribute('aria-selected') === 'true'));
  const target = before === 0 ? 2 : 0, i0 = await sind.boundingBox();
  const [ax, ay] = await center(stabs.nth(before)), [bx] = await center(stabs.nth(target));
  await p.mouse.move(ax, ay); await p.mouse.down();
  for (let i = 1; i <= 12; i++) { await p.mouse.move(ax + ((bx - ax) * i) / 12, ay); await p.waitForTimeout(16); }
  const i1 = await sind.boundingBox();
  await p.mouse.up(); await p.waitForTimeout(500);
  const after = await stabs.evaluateAll((t) => t.findIndex((x) => x.getAttribute('aria-selected') === 'true'));
  ok('tab bar without draggable: a drag neither moves the drop nor changes the tab', after === before && Math.abs(i1.x - i0.x) < 1, `tab ${before} -> ${after}, drop moved ${(i1.x - i0.x).toFixed(1)}px`);
}
const infos = p.locator('.phone .sg-list-item .sg-button--icon');
await infos.nth(0).scrollIntoViewIfNeeded(); await infos.nth(0).click(); await p.waitForTimeout(500);
const first = await p.locator('.sg-popover').textContent();
await infos.nth(2).click(); await p.waitForTimeout(600);
const second = (await p.locator('.sg-popover').count()) === 1 ? await p.locator('.sg-popover').textContent() : '';
const vis = (await p.locator('.sg-popover').count()) === 1 ? await p.locator('.sg-popover').evaluate((e) => +getComputedStyle(e).opacity) : 0;
await shot('popover-switch');
ok('popover: tapping another ⓘ while one is open opens the new one', second && second !== first && vis > 0.95, `${first?.slice(0, 6)} → ${second?.slice(0, 6)}, opacity ${vis}`);
/* Starlight Lookout's ⓘ (about-3: its scene in showcase.tsx's PLACE_DATA); the popover tells about that place */
await hook(p.locator('.phone'), 'button', 'about-3').click(); await p.waitForTimeout(600);
const third = (await p.locator('.sg-popover').count()) === 1 ? (await p.locator('.sg-popover .sg-text--headline').textContent())?.trim() : '';
ok('popover: …and again', third === L('Starlight Lookout', '별빛 전망대'), third);
/* closed once its exit has run: waited for up to 3 s (a slow runner, #299, plays the exit past 400 ms) */
await p.keyboard.press('Escape'); await p.waitForTimeout(400);
const popGone = await p.locator('.sg-popover').first().waitFor({ state: 'detached', timeout: 3000 }).then(() => true, () => false);
ok('popover: Esc still closes after switching', popGone && (await p.locator('.sg-popover').count()) === 0);

/* ---------- motion audit: every state change moves, nothing jumps ---------- */
/* sample a numeric reading every frame for `ms` after running `act` in the page; returns distinct rounded values */
const sampleAfter = (fnSrc, ms = 450) => p.evaluate(({ fnSrc, ms }) => new Promise((res) => {
  const { act, read } = new Function(`return (${fnSrc})`)();
  const out = []; const t0 = performance.now(); act();
  const f = () => { out.push(read()); if (performance.now() - t0 < ms) requestAnimationFrame(f); else res(out); };
  requestAnimationFrame(f);
}), { fnSrc, ms });
const distinct = (a) => new Set(a.map((v) => Math.round(v))).size;
/* as sampleAfter, and the motion itself: all of `el()`'s animations (CSS transitions among them), once one of them
   runs property `prop`, found right after `act` (once its event's handlers and React's commit have run, a microtask later) or else on
   a frame, held at chosen times by pw.SCRUB and read with `read` at each. On a slow runner (WebKit on one CPU, #299)
   frames come 50-500 ms apart, too few to see a short motion frame by frame */
const motionAfter = (fnSrc, prop, ms = 450) => p.evaluate(({ fnSrc, prop, src, ms }) => new Promise((res) => {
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

await p.goto(`${pw.GALLERY}/#/inputs`); await p.waitForTimeout(600);
{
  const sl2 = p.locator('.docs__page .sg-slider').first();
  await sl2.scrollIntoViewIfNeeded();
  const b2 = await sl2.boundingBox();
  const thumbX = () => p.locator('.docs__page .sg-slider__thumb').first().evaluate((e) => e.getBoundingClientRect().left);
  const before = await thumbX();
  await p.mouse.move(b2.x + b2.width * 0.1, b2.y + b2.height / 2);
  const xs = [];
  await p.mouse.down();
  for (let i = 0; i < 14; i++) { xs.push(await thumbX()); await p.waitForTimeout(16); }
  await p.mouse.up(); await p.waitForTimeout(400);
  const after = await thumbX();
  const mids = xs.filter((x) => Math.abs(x - before) > 2 && Math.abs(x - after) > 2).length;
  ok('slider: a press on the track travels there with motion (not a jump)', mids >= 2 && Math.abs(after - before) > 40, `in-between frames ${mids}, ${before.toFixed(0)} → ${after.toFixed(0)}`);
}
{
  /* the guests stepper's +: named by the built-in word around the demo's label */
  const plus = hook(p.locator('.docs__page'), 'group', 'guests').getByRole('button', { name: words().increase(L('Guests', '인원')), exact: true });
  await plus.click();
  await p.waitForTimeout(30);
  const roll = await p.locator('.docs__page .sg-stepper__value').first().evaluate((box) => {
    const inn = box.querySelector('[data-roll]'), out = box.querySelector('[data-leave]');
    return { dir: inn?.dataset.roll, inAnim: inn?.getAnimations().length, out: out?.dataset.leave, outText: out?.textContent, inText: inn?.textContent };
  });
  await p.waitForTimeout(500);
  const leftover = await p.locator('.docs__page .sg-stepper__value').first().evaluate((box) => box.querySelectorAll('[data-leave]').length);
  ok('stepper: odometer — the old number rolls out up while the new one rolls in from below, then the old one is gone', roll.dir === 'up' && roll.inAnim > 0 && roll.out === 'up' && roll.outText !== roll.inText && leftover === 0, JSON.stringify({ ...roll, leftover }));
}
{
  /* hidden, Cancel takes no room: the search field ends where the notes field beside it ends (it kept a button's
     40 px minimum and was always that much narrower) */
  const rest = await p.evaluate(() => {
    const s = document.querySelector('.docs__page .sg-search'), notes = [...document.querySelectorAll('.docs__page .sg-field__control')].find((c) => c.querySelector('textarea'));
    return { cancel: s.querySelector('.sg-search__cancel').getBoundingClientRect().width, field: s.querySelector('.sg-field__control').getBoundingClientRect().right, notes: notes.getBoundingClientRect().right };
  });
  ok('search field: hidden Cancel takes no room (the field ends where the notes field does)', rest.cancel === 0 && Math.abs(rest.field - rest.notes) < 0.5, JSON.stringify(rest));
  const { out: ws, held: ch } = await motionAfter(`({ act: () => document.querySelector('.docs__page .sg-search input').focus(), read: () => document.querySelector('.docs__page .sg-search__cancel').getBoundingClientRect().width, el: () => document.querySelector('.docs__page .sg-search__cancel') })`, 'maxWidth');
  const end = ws[ws.length - 1], cw = ch?.at ?? [];
  /* from no width (hidden, it takes none: above), held along its transitions it widens through values in between,
     with no leap over 35 % of the way (a snap or a jump at the start; it grows fastest early, 23 % in one step, as
     its max-width passes the width of its text), 90 % of the way no sooner than 80 ms (not run through at once) */
  ok('search field: Cancel slides in from no width (width grows through values in between)', cw.length > 0 && cw[0] < 1 && cw.at(-1) > 40 && between(cw) >= 8 && leap(cw) <= 0.35 && pw.t90(cw, ch.ms) >= 80 && end > 40,
    `widths held ${cw.map((w) => w.toFixed(1)).join(' ')}, leap ${cw.length ? leap(cw).toFixed(2) : '-'}, 90 % at ${cw.length ? pw.t90(cw, ch.ms) : '-'} ms, end ${end.toFixed(0)}, ${JSON.stringify(ch?.anims.map((x) => [Object.keys(x.props).join(), x.duration, x.delay]))}`);
  await p.locator('.docs__page .sg-search input').blur();
}
await p.goto(`${pw.GALLERY}/#/overlays`); await p.waitForTimeout(600);
{
  /* error toast (with an action) on top, a plain one below; dismissing the top one makes the other glide up */
  await hook(p, 'button', 'error-toast').click(); await p.waitForTimeout(120);
  await hook(p, 'button', 'toast').click(); await p.waitForTimeout(600);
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
  const { out: ys, held: fh } = await motionAfter(`(() => { let lower; return {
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
  ok('toasts: when one leaves, the rest glide into place', calm && fy.length > 0 && Math.abs(flip.from - y0) < 2 && flip.to < y0 - 20 && Math.abs(flip.end - flip.to) < 1 && flip.between >= 8 && flip.leap <= 0.35 && flip.t90 >= 80 && glide && glide.after <= 700 + glide.gap, JSON.stringify({ ...flip, calm }));
}
/* the app bar demo that is see-through at the top (the showcase's top bar is attached: one floating bar per screen) */
await p.goto(`${pw.GALLERY}/${Q}#/display`); await p.waitForTimeout(700);
{
  const alphaOf = (c) => { const i = c.slice(c.indexOf('(') + 1, -1), q = i.includes('/') ? i.split('/')[1] : (i.split(',')[3] ?? (c === 'transparent' ? '0' : '1')); return q.trim().endsWith('%') ? parseFloat(q) / 100 : parseFloat(q); };
  const barAlpha = () => p.evaluate(`(() => { const s = document.querySelector('.phone__screen[data-scroll="largetitle"]'), c = getComputedStyle(s.querySelector('.sg-appbar__bar')).backgroundColor; return [s.scrollTop, (${alphaOf.toString()})(c)]; })()`);
  const atTop = await barAlpha();
  const { out: bgs, held: bh } = await motionAfter(`({ act: () => document.querySelector('.phone__screen[data-scroll="largetitle"]').scrollTo(0, 400), on: () => document.querySelector('.phone__screen[data-scroll="largetitle"]'), read: () => { const c = getComputedStyle(document.querySelector('.phone__screen[data-scroll="largetitle"] .sg-appbar__bar')).backgroundColor, i = c.slice(c.indexOf('(') + 1, -1), q = i.includes('/') ? i.split('/')[1] : (i.split(',')[3] ?? (c === 'transparent' ? '0' : '1')); return q.trim().endsWith('%') ? parseFloat(q) / 100 : parseFloat(q); }, el: () => document.querySelector('.phone__screen[data-scroll="largetitle"] .sg-appbar__bar') })`, 'backgroundColor', 500);
  /* reduced transparency (#303): unpainted at the top too, where nothing is under the bar yet; the solid plate comes in
     when content reaches it, where the glass would (the settings suite checks the material: no blur, alpha 0 and 255).
     Both read at rest: the top before the scroll, the plate once its fade has settled */
  if (/rt=1/.test(Q)) {
    await p.waitForTimeout(500);
    const settled = await barAlpha();
    ok('app bar (reduce transparency): unpainted at the top, solid once content is under it', atTop[0] === 0 && atTop[1] < 0.02 && settled[0] > 0 && settled[1] === 1,
      JSON.stringify({ atTop, settled, alphas: [...new Set(bgs.map((a) => a.toFixed(2)))].join(',') }));
  }
  else {
    /* held along its transitions, the fill's alpha (read from rgb()/rgba() with a comma or a slash) rises from clear
       through values in between, with no leap over 35 % of the way, 90 % of the way no sooner than 80 ms */
    const al = bh?.at ?? [];
    ok('app bar: the glass fades in when content scrolls under it (its fill through values in between)', al.length > 0 && al[0] < 0.02 && al.at(-1) > 0.1 && between(al) >= 8 && leap(al) <= 0.35 && pw.t90(al, bh.ms) >= 80 && bgs[bgs.length - 1] > 0.1,
      `alphas held ${al.map((a) => a.toFixed(2)).join(' ')}, 90 % at ${al.length ? pw.t90(al, bh.ms) : '-'} ms, last ${bgs[bgs.length - 1]}`);
  }
}

/* ---------- motion personalities: calm / lively / playful really differ ---------- */
await p.goto(`${pw.GALLERY}/#/motion`); await p.waitForTimeout(900);
{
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
  ok('personalities: the segmented drop squashes — none when calm, more when playful', sq[0] > 0.999 && sq[1] < 0.97 && sq[2] < sq[1] - 0.02, sq.map((v) => v.toFixed(3)).join(' / '));

  const gel = async (i) => {
    const sl = cols.nth(i).locator('.sg-slider'), b = await sl.boundingBox();
    /* record the stretch every frame in the page while the drag happens (sampling from the test misses peaks) */
    await sl.locator('.sg-slider__thumb').evaluate((t) => { window.__peak = 1; window.__rec = true; const f = () => { window.__peak = Math.max(window.__peak, new DOMMatrix(getComputedStyle(t).transform).a); if (window.__rec) requestAnimationFrame(f); }; requestAnimationFrame(f); });
    await p.mouse.move(b.x + 8, b.y + b.height / 2); await p.mouse.down();
    for (let k = 1; k <= 8; k++) { await p.mouse.move(b.x + 8 + (b.width - 16) * k / 8, b.y + b.height / 2); await p.waitForTimeout(8); }
    /* 700 ms after the release, timed on a clock that approximates loop()'s (each gap between frames counted as
       1-50 ms, from when the wait begins) rather than on wall-clock time, so that even on a runner drawing a frame
       every few hundred ms (#299) the thumb has relaxed by then */
    await p.mouse.up();
    await p.evaluate(() => new Promise((res) => { let last = performance.now(), clock = 0; const f = (ts) => { clock += Math.min(50, Math.max(1, ts - last)); last = ts; if (clock >= 700) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
    const peak = await p.evaluate(() => { window.__rec = false; return window.__peak; });
    const rest = await sl.locator('.sg-slider__thumb').evaluate((t) => new DOMMatrix(getComputedStyle(t).transform).a);
    return [peak, rest];
  };
  const g = [await gel(0), await gel(1), await gel(2)];
  ok('personalities: a fast-dragged slider thumb stretches — not when calm, more when playful, and relaxes after', g[0][0] < 1.005 && g[1][0] > 1.03 && g[2][0] > g[1][0] && g.every(([, r]) => Math.abs(r - 1) < 0.01), g.map(([a, r]) => `${a.toFixed(3)}→${r.toFixed(3)}`).join(' / '));

  /* switch: the knob squashes against the end on arrival (calm: no squash) */
  const knob = async (i) => cols.nth(i).locator('.sg-switch').evaluate((sw) => new Promise((res) => {
    const k = sw.querySelector('.sg-switch__knob'); let min = 1, last = performance.now(), clock = 0; sw.click();
    const f = (ts) => { clock += Math.min(50, Math.max(1, ts - last)); last = ts; setTimeout(() => { min = Math.min(min, new DOMMatrix(getComputedStyle(k).transform).a); if (clock < 700) requestAnimationFrame(f); else res(min); }, 0); };
    requestAnimationFrame(f);
  }));
  const kn = [await knob(0), await knob(1), await knob(2)];
  ok('personalities: the switch knob squashes against the end on arrival — none when calm, visible when lively', kn[0] > 0.999 && kn[1] < 0.9 && kn[2] < kn[1], kn.map((v) => v.toFixed(3)).join(' / '));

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
      if ((await sw.getAttribute('aria-checked')) === 'true') { await sw.click(); await p.waitForTimeout(500); }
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
      await p.mouse.move(r.x + 12, r.y + r.height / 2); await p.mouse.down(); await p.waitForTimeout(60); await p.mouse.up();
      await p.waitForFunction(() => (window.__t.at(-1)?.[0] ?? -1) >= 450, null, { timeout: 6000 }).catch(() => {});
      const t = await p.evaluate(() => { window.__rec = false; return window.__t; }), up = 0;
      const full = (t.at(-1)?.[0] ?? -1) >= 450, restW = t.at(-1)?.[3];
      /* [the last frame not there, the first there], in ms after the release; never there: [the last frame, ∞] */
      const bracket = (there) => { const i = t.findIndex((f) => f[0] > up && there(f)), lastBefore = (k) => Math.max(0, (t[k]?.[0] ?? up) - up);
        return i < 0 ? [lastBefore(t.length - 1), Infinity] : [lastBefore(i - 1), t[i][0] - up]; };
      const lead = bracket((f) => f[1] < 2.6), whole = bracket((f) => f[1] < 2.6 && Math.abs(f[3] - restW) < 1.2);
      /* the largest gap between frames read from the release to 300 ms after it, on that clock */
      const at = [up, ...t.map((f) => f[0]).filter((x) => x > up && x < up + 300)], next = t.find((f) => f[0] >= up + 300)?.[0] ?? Infinity;
      const gap = Math.max(...[...at.slice(1), next].map((x, i) => x - at[i]));
      res = { lead, whole, gap, full };
      const across = (b, lim) => b[0] <= lim && b[1] > lim;
      if (full && !across(lead, 130) && !across(whole, 220)) break;
      await p.waitForTimeout(300);
    }
    const { lead, whole, gap, full } = res, dense = gap <= 50;
    /* there by its limit on a frame drawn by then, on a recording that ran its length */
    const pass = full && lead[1] <= 130 && whole[1] <= 220, late = lead[0] > 130 || whole[0] > 220;
    const ms = (b) => (b[1] === Infinity ? `not by ${b[0].toFixed(0)} ms` : dense ? `${b[1].toFixed(0)} ms` : `${b[0].toFixed(0)}–${b[1].toFixed(0)} ms`);
    ok('switch (lively): leading edge home ≤ 130 ms, whole thumb ≤ 220 ms after release', pass,
      `lead ${ms(lead)}, whole ${ms(whole)}, frames up to ${Number.isFinite(gap) ? gap.toFixed(0) : '–'} ms apart${tries ? `, tried ${Math.min(tries + 1, 3)} times` : ''}${full ? '' : ', recording cut short'}${!pass && full && !late ? ': too sparse to tell' : ''}`);
  }

  /* playful segmented: the drop never leaves the track, even with the bigger overshoot */
  const out = await cols.nth(2).locator('.sg-segmented').evaluate((seg) => new Promise((res) => {
    const ind = seg.querySelector('.sg-segmented__indicator'), items = seg.querySelectorAll('.sg-segmented__item');
    const lo = items[0].getBoundingClientRect().left, hi = items[items.length - 1].getBoundingClientRect().right;
    let worst = 0; const t0 = performance.now(); items[items.length - 1].click();
    const f = () => { const r = ind.getBoundingClientRect(); worst = Math.max(worst, r.right - hi, lo - r.left); if (performance.now() - t0 < 900) requestAnimationFrame(f); else res(worst); };
    requestAnimationFrame(f);
  }));
  ok('personalities: even playful, the segmented drop stays inside the track', out <= 0.5, `max outside ${out.toFixed(2)}px`);

  await hook(cols.nth(2), 'button', 'menu').click(); await p.waitForTimeout(100);
  const pm = await p.evaluate(() => document.querySelector('.sg-menu')?.closest('.sg-portal')?.getAttribute('data-sg-motion'));
  ok('personalities: a menu opened inside a playful scope blooms with the playful springs (portal carries it)', pm === 'playful', String(pm));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
}

/* ---------- the pointer highlight never creates scrollbars: no glass surface scrolls itself ---------- */
{
  const offenders = [];
  for (const id of ['overview', 'material', 'buttons', 'inputs', 'navigation', 'lists', 'overlays', 'motion', 'showcase']) {
    await p.goto(`${pw.GALLERY}/#/${id}`); await p.waitForTimeout(400);
    offenders.push(...await p.evaluate((id) => [...document.querySelectorAll('.sg-glass')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX + getComputedStyle(e).overflowY)).map((e) => `${id}: ${e.className}`), id));
  }
  /* open a menu and a dialog too (they are rendered on demand) */
  await p.goto(`${pw.GALLERY}/#/overlays`); await p.waitForTimeout(400);
  await hook(p, 'button', 'directions').click(); await p.waitForTimeout(400);
  offenders.push(...await p.evaluate(() => [...document.querySelectorAll('.sg-menu')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => 'menu: ' + e.className)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await hook(p, 'button', 'delete-place').click(); await p.waitForTimeout(500);
  offenders.push(...await p.evaluate(() => [...document.querySelectorAll('.sg-dialog')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY)).map((e) => 'dialog: ' + e.className)));
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('glass surfaces clip and never scroll themselves (so the light cannot add scrollbars)', offenders.length === 0, offenders.slice(0, 4).join(' | '));

  /* sweep the pointer along the docs sidebar's bottom and right edges: its scroll area must not change */
  /* the frame (which scrolls only in a short window) and the list inside it */
  const sc = p.locator('.docs__nav .sg-sidebar__frame');
  const size = () => sc.evaluate((e) => { const n = e.querySelector('.sg-sidebar__scroll'); return [Math.max(e.scrollWidth - e.clientWidth, n.scrollWidth - n.clientWidth), e.scrollHeight, n.scrollHeight]; });
  const before = await size(), box = await p.locator('.docs__nav .sg-sidebar').boundingBox();
  for (let i = 0; i <= 12; i++) { await p.mouse.move(box.x + box.width - 3, box.y + (box.height * i) / 12); await p.waitForTimeout(16); }
  for (let i = 0; i <= 12; i++) { await p.mouse.move(box.x + (box.width * i) / 12, box.y + box.height - 3); await p.waitForTimeout(16); }
  const after = await size();
  ok('sidebar: no scrollbar appears when the pointer light reaches its edges', after[0] <= 0 && after[1] === before[1] && after[2] === before[2], `before ${before} after ${after}`);
}

/* ---------- display settings are reachable at every width, and from inside the showcase app ---------- */
{
  const rootAttr = () => p.evaluate(() => document.querySelector('.sg-root')?.getAttribute('data-sg-reduce-motion'));
  await p.setViewportSize({ width: 820, height: 900 });
  await p.goto(`${pw.GALLERY}/#/overview`); await p.waitForTimeout(500);
  /* the site header's settings button (its class), and its switches by their names (the site's settings words) */
  const settings = p.getByRole('button').and(p.locator('.docs__settings-btn')), reduceMotion = L('Reduce motion', '동작 줄이기');
  await settings.click(); await p.waitForTimeout(500);
  const inPop = p.locator('.sg-popover').getByRole('switch', { name: reduceMotion, exact: true });
  await inPop.click(); await p.waitForTimeout(200);
  ok('narrow window: the site header\'s settings button opens them all in a popover, and its toggle works', (await rootAttr()) === 'true', `reduce-motion ${await rootAttr()}`);
  await inPop.click(); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  await p.setViewportSize({ width: 1280, height: 900 });

  await p.goto(`${pw.GALLERY}/#/showcase`); await p.waitForTimeout(600);
  await hook(p, 'button', 'settings').click(); await p.waitForTimeout(700);
  await p.locator('.sg-sheet').getByRole('switch', { name: reduceMotion, exact: true }).click(); await p.waitForTimeout(200);
  const applied = await rootAttr();
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  /* the site's own settings say the same: the switch in the header's popover is on, and turns it back off */
  await settings.click(); await p.waitForTimeout(500);
  const headSwitch = p.locator('.sg-popover').getByRole('switch', { name: reduceMotion, exact: true });
  const shown = await headSwitch.getAttribute('aria-checked');
  ok('showcase settings sheet: 동작 줄이기 applies to the whole app (and the site\'s settings reflect it)', applied === 'true' && shown === 'true', `root ${applied}, header settings ${shown}`);
  await headSwitch.click(); await p.keyboard.press('Escape'); await p.waitForTimeout(400);
}

ok('no page or console errors', errs.length === 0, errs.slice(0, 3).join(' | '));
if (external.length) console.log('external resources failed (not counted):', [...new Set(external)].slice(0, 3));
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
await b.close();
process.exitCode = failed ? 1 : 0;
