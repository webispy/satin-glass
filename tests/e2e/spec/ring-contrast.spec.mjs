// The keyboard's focus ring keeps 3:1 against what is under it where #286 found it falling short, in the four themes:
// a Stepper button hovered or pressed while focused (its inset ring sat on the darker fill; 2.95 and 2.88 on a grouped
// page), and a DataTable while it loads (the row holding the focus was dimmed with the rest, its ring with it; 1.95 on a
// selected row). Read from screenshots: the ring's middle on the top edge, painted and then with its colour made
// transparent (focus and the state held), so the ratio is what the eye gets, insets, separators and opacity included.
// Also: a keyboard-focused row in a glass menu or action sheet over a black page (light: 2.48 before), at rest, under a
// resting pointer and held down, on an opaque plate.
// And where the ring lies on glass (#355): a DatePicker day (and a chosen one) and year cell, the focused wheel column, a
// TabBar item (selected or not) and action, a floating Sidebar item (current or not), the glass over black and over
// white: the ring against the pixels on both sides, a band of the raised ground (none in high contrast). And a Select's
// or a Combobox's option the keys moved to (the focus stays on the trigger): ringed on a plate; under the pointer, not.
// And from the first frame: keyboard focus that lands under a resting pointer, or in a dimmed row, shows its ring on
// the final ground at once (no fill or opacity still fading under it).
// And the ring a field draws as a shadow (#600): a text field's and a Select's inner line is the theme's focus colour in
// the high-contrast themes (3:1 or more on the control, by the two colours) and the accent in the default ones; a
// glass search field has the line in the high-contrast themes and its halo alone in the default ones; an invalid
// field's ring stays the error colour.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/ring-contrast.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/ring-contrast -g 'dark-hc: Step'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test names its language, motion and theme, as the suite did, and
//   leaves Q's theme and transparency out: it reads painted pixels)
// components: Stepper, DataTable, ContextMenu, ActionSheet, DatePicker, TabBar, Sidebar, Select, Combobox   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): for each of the four themes, each
// block of the suite is a test on a page of its own: the Stepper, the loading DataTable, the menu and action sheet over
// black, and the rings on glass over black and over white (the suite reloaded the page for each of these two; a page of
// its own is as fresh). The checks are the suite's own lines, with the same names. Waits replaced by what they waited
// for: after loading (until a demo is there and the page is still, pw.quiet); after a pointer move, a key, a menu,
// sheet or picker opened or closed (until the page is still); after the reload in the DataTable (until it is loading
// and its rows dimmed, what the next read needs); 200 ms after focusing the dimmed row (until its ring shows, 600 ms at
// most: the table loads for 1.6 s only); 100 ms after Escape on a Select whose option is held (until its options have
// gone). Left fixed, each with its reason: the holds read while they last (250 ms with a Stepper button held, under the
// 400 ms after which it repeats; 250 ms with an action held; 150 ms with an option held). The page errors of every test
// are checked together at the end of the run (line-reporter.mjs), in place of the suite's own lines.
import { test, check, withQ, pw, hook } from '../fixtures.mjs';

/* every test reads painted pixels: Q's theme and transparency are left out, the test's own theme put in */
const PAINT = ['mode', 'hc', 'rt'];
const go = async (p, q, id) => {
  await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&rm=1&${q}`, PAINT)}#/${id}`);
  await pw.until(p, () => !!document.querySelector('.docs__page [data-demo]'), null, { max: 10000 });
  await pw.quiet(p);
};
/* until the page is still (pw.quiet; `max` caps it, 3 s by default) */
const still = (p, max = 3000) => pw.quiet(p, { max });
/* a demo on the page, to find a control in by role and hook (#39) */
const demo = (p, id) => p.locator(`[data-demo="${id}"]`);
const open1280 = (newPage) => newPage({ viewport: { width: 1280, height: 900 } });

const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (a, c) => { const x = lum(a), y = lum(c); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/* the pixel at the middle of the focused element's top edge, 1 px in (the inset ring is the 2 px inside the edge) */
const pixel = async (p, loc) => {
  const r = await loc.boundingBox();
  const png = await p.screenshot({ clip: { x: Math.round(r.x + r.width / 2) - 1, y: Math.round(r.y), width: 3, height: 3 } });
  return p.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const x = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
    x.drawImage(bmp, 0, 0);
    return [...x.getImageData(1, 1, 1, 1).data].slice(0, 3);
  }, png.toString('base64'));
};
/* the ring against the same pixel without it: focus and state unchanged, only the outline's colour taken away */
const ringRatio = async (p, loc) => {
  const lit = await pixel(p, loc);
  await loc.evaluate((e) => e.style.setProperty('outline-color', 'transparent', 'important'));
  const under = await pixel(p, loc);
  await loc.evaluate((e) => e.style.removeProperty('outline-color'));
  return { r: ratio(lit, under), lit, under };
};
const ringShown = (e) => { const s = getComputedStyle(e); return e.matches(':focus-visible') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; };

/* (#355) the ring against its neighbours on both sides, in a line of pixels across one edge (top, bottom or the end
   side, through its middle; of the element or of its ::after): the run in the ring's colour (antialiased pixels near
   it, no channel more than 48 off), which must be no wider than the 2 px ring and its antialiasing (a run merged with
   another outline is not backed), then the pixel just outside the run on each side. The glass is put over a plain
   colour: a fixed sheet over its box, just before it */
const sheet = (loc, colour) => loc.evaluate((e, colour) => {
  document.querySelectorAll('[data-e2e-ground]').forEach((x) => x.remove());
  const g = e.closest('.sg-glass'), r = g.getBoundingClientRect(), k = document.createElement('div'); k.dataset.e2eGround = '';
  k.style.cssText = `position:fixed;left:${r.left - 20}px;top:${r.top - 20}px;width:${r.width + 40}px;height:${r.height + 40}px;background:${colour};pointer-events:none`;
  g.before(k);
}, colour);
const sides = async (p, loc, { pseudo, edge = 'top' } = {}) => {
  const g = await loc.evaluate((e, [pseudo, edge]) => {
    const r = e.getBoundingClientRect(), s = getComputedStyle(e, pseudo || null);
    const box = pseudo ? { top: r.top + parseFloat(s.top), left: r.left + parseFloat(s.left), w: r.width - parseFloat(s.left) - parseFloat(s.right), h: parseFloat(s.height) } : { top: r.top, left: r.left, w: r.width, h: r.height };
    const color = s.outlineColor.match(/\d+/g).slice(0, 3).map(Number);
    if (edge === 'end') return { x: Math.round(box.left + box.w), y: Math.round(box.top + box.h / 2), across: 'x', color };
    return { x: Math.round(box.left + box.w / 2), y: Math.round(edge === 'top' ? box.top : box.top + box.h), across: 'y', color };
  }, [pseudo, edge]);
  /* 12 px across the edge, from outside to inside */
  const clip = g.across === 'y' ? { x: g.x, y: g.y - 6, width: 1, height: 12 } : { x: g.x - 6, y: g.y, width: 12, height: 1 };
  const raw = await p.evaluate(async (b64) => {
    const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
    const x = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); x.drawImage(bmp, 0, 0);
    const d = x.getImageData(0, 0, bmp.width, bmp.height).data; return [...Array(bmp.width * bmp.height)].map((_, i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]);
  }, (await p.screenshot({ clip })).toString('base64'));
  const px = edge === 'top' ? raw : raw.reverse();   /* outside first */
  const near = (c) => !!c && c.every((v, i) => Math.abs(v - g.color[i]) <= 48);
  /* the ring is 3 px outside the edge to 3 px inside it (3–8 of 12) */
  let lo = [3, 4, 5, 6, 7, 8].find((i) => near(px[i]));
  if (lo === undefined) return { r: 0, ring: 'not found', px: px.map((c) => c.join(',')).join(' ') };
  let hi = lo; while (near(px[hi + 1])) hi++; while (near(px[lo - 1])) lo--;
  if (!px[lo - 1] || !px[hi + 1]) return { r: 0, ring: 'runs off the line' };
  if (hi - lo + 1 > 3) return { r: 0, ring: `${hi - lo + 1} px wide`, px: px.map((c) => c.join(',')).join(' ') };
  const out = ratio(px[lo], px[lo - 1]), inn = ratio(px[hi], px[hi + 1]);
  return { r: Math.min(out, inn), out: +out.toFixed(2), in: +inn.toFixed(2) };   /* r unrounded: it is what is judged */
};

/* a reading as the checks print it */
const fmt = (o) => ({ r: +o.r.toFixed(3), lit: o.lit, under: o.under, ...(o.state !== undefined && { state: o.state }), ...(o.how && { how: o.how }) });

const THEMES = [['light', 'mode=light'], ['dark', 'mode=dark'], ['light-hc', 'mode=light&hc=1'], ['dark-hc', 'mode=dark&hc=1']];
for (const [name, q] of THEMES) {
  test(`${name}: Stepper, focused at rest, hovered and held`, async ({ newPage }) => {
    const p = await open1280(newPage);
    /* Stepper, on a grouped page's ground where #286 measured it (the demo's own card is lighter) */
    await go(p, q, 'inputs');
    const stepper = p.locator('.docs__page .sg-stepper').first(), plus = stepper.locator('.sg-stepper__btn').last(), value = stepper.locator('.sg-stepper__value');
    await plus.scrollIntoViewIfNeeded();
    await plus.evaluate((e) => { e.closest('.demo').style.background = 'var(--sg-bg-grouped)'; });
    await still(p);
    /* the pointer rests on the button first; then the keyboard focuses it: the hover fill is gone in that same frame */
    const box = await plus.boundingBox();
    await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await still(p);
    await p.keyboard.press('Shift');
    const first = await plus.evaluate((e, ring) => { const before = getComputedStyle(e).backgroundColor; e.focus(); return { before, after: getComputedStyle(e).backgroundColor, ring: new Function(`return (${ring})`)()(e), hover: e.matches(':hover') }; }, ringShown.toString());
    const clear = (c) => /rgba\(0, 0, 0, 0\)|transparent/.test(c) || /\/ 0\)$/.test(c);
    check(`${name}: keyboard focus under a resting pointer drops the Stepper's hover fill in the same frame`, first.hover && first.ring && !clear(first.before) && clear(first.after), JSON.stringify(first));
    const hover = { ...(await ringRatio(p, plus)), state: await plus.evaluate((e, ring) => e.matches(':hover') && new Function(`return (${ring})`)()(e), ringShown.toString()) };
    const v0 = await value.innerText();
    /* held down with Space; Firefox does not make a button :active from the keyboard, so there the pointer holds it
       (the focus and its ring stay: the button already has the focus). Either way it is pressed, and the press counts */
    const held = () => plus.evaluate((e, ring) => ({ active: e.matches(':active'), ring: new Function(`return (${ring})`)()(e) }), ringShown.toString());
    await p.keyboard.down('Space');
    await p.waitForTimeout(250);
    let how = 'Space', hs = await held();
    if (!hs.active) { await p.keyboard.up('Space'); await still(p); await p.mouse.down(); await p.waitForTimeout(250); how = 'pointer'; hs = await held(); }
    const press = { ...(await ringRatio(p, plus)), state: hs.active && hs.ring, how };
    if (how === 'Space') await p.keyboard.up('Space'); else await p.mouse.up();
    await still(p);
    const v1 = await value.innerText();
    await p.mouse.move(5, 5);
    await still(p);
    const rest = await ringRatio(p, plus);
    check(`${name}: a focused Stepper button keeps its ring at 3:1 at rest, hovered and held down (and the press counts)`,
      hover.state && press.state && rest.r >= 3 && hover.r >= 3 && press.r >= 3 && v1 !== v0, JSON.stringify({ rest: fmt(rest), hover: fmt(hover), press: fmt(press), value: [v0, v1] }));
  });

  test(`${name}: a loading DataTable`, async ({ newPage }) => {
    const p = await open1280(newPage);
    /* DataTable while it loads, the focused row selected (the ground #286 measured) */
    await go(p, q, 'table');
    const st = p.locator('[data-demo="table-states"]');
    await st.scrollIntoViewIfNeeded();
    await still(p);
    const rows = st.locator('tbody tr:not([aria-hidden])');
    await hook(st, 'button', 'reload').click();
    await pw.until(p, () => { const d = document.querySelector('[data-demo="table-states"]'); return !!d?.querySelector('.sg-table--loading') && [...d.querySelectorAll('tbody tr:not([aria-hidden])')].every((r) => +getComputedStyle(r).opacity < 0.6); });
    /* the keyboard moves into a dimmed row: it is whole in that frame */
    await p.keyboard.press('Shift');
    const landed = await st.evaluate((d) => {
      const rs = [...d.querySelectorAll('tbody tr:not([aria-hidden])')], cell = rs[1].querySelector('[data-r]');
      rs[1].setAttribute('aria-selected', 'true');
      const before = +getComputedStyle(rs[1]).opacity;
      cell.focus();
      return { loading: !!d.querySelector('.sg-table--loading'), before, after: +getComputedStyle(rs[1]).opacity, others: rs.filter((r) => r !== rs[1]).map((r) => +getComputedStyle(r).opacity) };
    });
    check(`${name}: in a loading DataTable the row the focus lands in is whole from that frame, the others stay dim`,
      landed.loading && landed.before < 0.6 && landed.after === 1 && landed.others.length > 0 && landed.others.every((o) => o < 0.6), JSON.stringify(landed));
    const cell = rows.nth(1).locator('[data-r]').first();
    /* until the focused cell shows its ring (600 ms at most: the table loads for 1.6 s only) */
    await pw.until(p, () => { const e = document.activeElement, s = e && getComputedStyle(e); return !!e?.closest('[data-demo="table-states"]') && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; }, null, { max: 600 });
    const t = { ...(await ringRatio(p, cell)), ring: await cell.evaluate((e) => { const s = getComputedStyle(e); return e === document.activeElement && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; }) };
    check(`${name}: the focused, selected cell of a loading DataTable keeps its ring at 3:1`, t.ring && t.r >= 3, JSON.stringify({ ...fmt(t), ring: t.ring }));
  });

  test(`${name}: a glass menu and an action sheet over black`, async ({ newPage }) => {
    const p = await open1280(newPage);
    /* glass menu and action sheet over a black page: what shows through the glass no longer reaches the ring (#286), at
       rest, with the pointer resting on the row and while the row is held down. The black layer goes just under the
       portals, which are left where they are */
    await go(p, q, 'overlays');
    const black = () => p.evaluate(() => {
      document.querySelector('[data-e2e-black]')?.remove();
      const z = Math.min(...[...document.querySelectorAll('.sg-portal')].map((e) => +getComputedStyle(e).zIndex || 0));
      const k = document.createElement('div'); k.dataset.e2eBlack = '';
      k.style.cssText = `position:fixed;inset:0;background:#000;pointer-events:none;z-index:${z - 1}`;
      document.body.append(k);
    });
    const photo = hook(demo(p, 'context-menu-toast'), 'button', 'photo');
    await photo.scrollIntoViewIfNeeded(); await photo.focus();
    await p.keyboard.press('Shift+F10'); await still(p); await black();
    /* the pointer rests on the second row; the keys bring the focus there */
    const second = p.locator('.sg-menu__item').nth(1), sb = await second.boundingBox();
    await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await still(p);
    await p.keyboard.press('ArrowDown'); await still(p);
    const item = p.locator('.sg-menu__item:focus-visible');
    const m = { ...(await ringRatio(p, item)), ring: await item.evaluate(ringShown), hover: await item.evaluate((e) => e.matches(':hover')) };
    await p.mouse.move(5, 5);
    await p.keyboard.press('Escape'); await still(p);
    const share = hook(demo(p, 'dialogs-sheets'), 'button', 'share-options');
    await share.focus(); await p.keyboard.press('Enter'); await still(p); await black();
    await p.keyboard.press('Tab'); await still(p);
    const action = p.locator('.sg-actionsheet__action:focus-visible');
    const a = { ...(await ringRatio(p, action)), ring: await action.evaluate(ringShown) };
    /* held down (Space; Firefox does not make it :active from the keyboard, so there the case is skipped) */
    await p.keyboard.down('Space'); await p.waitForTimeout(250);
    const pressed = await action.evaluate((e) => e.matches(':active'));
    const ah = pressed ? { ...(await ringRatio(p, action)), ring: await action.evaluate(ringShown) } : null;
    await p.evaluate(() => document.activeElement.blur());   /* let go without activating it */
    await p.keyboard.up('Space');
    await p.keyboard.press('Escape'); await still(p);
    check(`${name}: over a black page, the keyboard-focused row of a glass menu (under a resting pointer) and of an action sheet (at rest and held) keeps its ring at 3:1`,
      m.ring && m.hover && a.ring && m.r >= 3 && a.r >= 3 && (!ah || (ah.ring && ah.r >= 3)),
      JSON.stringify({ menu: { ...fmt(m), ring: m.ring, hover: m.hover }, sheet: { ...fmt(a), ring: a.ring }, held: ah ? { ...fmt(ah), ring: ah.ring } : 'not :active from keys here' }));
  });

  /* (#355) rings on glass, the glass over black and over white */
  for (const colour of ['#000', '#fff']) test(`${name}: rings on glass over ${colour === '#000' ? 'black' : 'white'}`, async ({ newPage }) => {
    const p = await open1280(newPage);
    const glass = {};
    await go(p, q, 'selection');
    const open = async (id) => { const f = hook(demo(p, 'date'), 'button', id); await f.scrollIntoViewIfNeeded(); await f.focus(); await p.keyboard.press('Enter'); await still(p); };
    const focused = (sel) => p.locator(`${sel}:focus-visible`);
    /* a day; then the chosen one, from below too (its depth's shadows fall there) */
    await open('visit'); await p.keyboard.press('ArrowRight'); await still(p);
    await sheet(focused('.sg-day'), colour); glass.day = await sides(p, focused('.sg-day'));
    await p.keyboard.press('Enter'); await still(p); await open('visit'); await still(p);
    const chosen = p.locator('.sg-day[aria-pressed="true"]:focus-visible');
    await sheet(chosen, colour); glass['chosen day'] = await sides(p, chosen); glass['chosen day, below'] = await sides(p, chosen, { edge: 'bottom' });
    await p.keyboard.press('Escape'); await still(p);
    /* a year cell, and the chosen one from below */
    await open('birth');
    const cell = focused('.sg-calendar__cell');
    await sheet(cell, colour); glass['chosen cell, below'] = await sides(p, cell, { edge: 'bottom' });
    await p.keyboard.press('ArrowRight'); await still(p);
    glass.cell = await sides(p, cell);
    await p.keyboard.press('Escape'); await still(p);
    /* the last wheel column: across its end side, where the lens stops short and the glass shows */
    await open('birth-wheels'); await p.keyboard.press('Shift'); await p.locator('.sg-wheel__scroller').last().focus(); await still(p);
    const wheel = p.locator('.sg-wheel:has(> .sg-wheel__scroller:focus-visible)');
    await sheet(wheel, colour); glass.wheel = await sides(p, wheel, { pseudo: '::after', edge: 'end' });
    await p.keyboard.press('Escape'); await still(p);
    /* Select and Combobox: the focus stays on the trigger or the input; the option the keys moved to carries the ring,
       on a plate, and one the pointer moved to has the fill alone */
    const select = hook(p, 'combobox', 'travel-mode-select');
    await select.scrollIntoViewIfNeeded(); await select.focus(); await p.keyboard.press('ArrowDown'); await still(p);
    await p.keyboard.press('ArrowDown'); await still(p);
    const keyed = p.locator('.sg-option[data-active="keys"]');
    await sheet(keyed, colour); glass['select option'] = await sides(p, keyed);
    /* the ringed row is the one the trigger names as active */
    if (await keyed.getAttribute('id') !== await select.getAttribute('aria-activedescendant')) glass['select option'].r = 0;
    const at = await p.locator('.sg-option').evaluateAll((os) => os.findIndex((o) => !o.hasAttribute('data-active') && !o.hasAttribute('aria-disabled')));
    const other = p.locator('.sg-option').nth(at), ob = await other.boundingBox();
    await p.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2); await p.mouse.move(ob.x + ob.width / 2 + 4, ob.y + ob.height / 2); await still(p);
    const pointed = await other.evaluate((e) => ({ active: e.getAttribute('data-active'), ring: getComputedStyle(e).outlineColor }));
    glass['pointer option'] = { r: pointed.active === '' && /rgba\(0, 0, 0, 0\)|transparent/.test(pointed.ring) ? 99 : 0, ...pointed };
    /* the keys bring the ring back to the option under the resting pointer, which is then held down: the plate stays */
    await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await still(p);
    await p.mouse.down(); await p.waitForTimeout(150);
    const held = await other.evaluate((e) => ({ keys: e.getAttribute('data-active') === 'keys', pressed: e.matches(':active') }));
    glass['option held down'] = { ...(await sides(p, keyed)), ...held };
    if (!held.keys || !held.pressed) glass['option held down'].r = 0;
    await p.keyboard.press('Escape'); await p.locator('.sg-option').first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); await p.mouse.up(); await p.mouse.move(5, 5); await still(p);
    const combo = hook(demo(p, 'combobox'), 'combobox', 'city');
    await combo.scrollIntoViewIfNeeded(); await combo.focus(); await p.keyboard.press('ArrowDown'); await still(p);
    await p.keyboard.press('ArrowDown'); await still(p);
    await sheet(keyed, colour); glass['combobox option'] = await sides(p, keyed);
    if (await keyed.getAttribute('id') !== await combo.getAttribute('aria-activedescendant')) glass['combobox option'].r = 0;
    await p.keyboard.press('Escape'); await still(p);
    await go(p, q, 'navigation');
    for (const [k, sel] of [['tab', '.sg-tabbar__item:not([aria-selected="true"])'], ['selected tab', '.sg-tabbar__item[aria-selected="true"]'], ['tab bar action', '.sg-tabbar__action'],
      ['sidebar item', '.sg-sidebar.sg-glass .sg-sidebar__item:not([aria-current])'], ['current sidebar item', '.sg-sidebar.sg-glass .sg-sidebar__item[aria-current="page"]']]) {
      const it = p.locator(`.docs__page ${sel}`).first();
      await it.scrollIntoViewIfNeeded(); await p.keyboard.press('Shift'); await it.focus(); await still(p);
      await sheet(it, colour); glass[k] = await sides(p, it);
    }
    await p.evaluate(() => document.querySelectorAll('[data-e2e-ground]').forEach((x) => x.remove()));
    check(`${name}: over ${colour === '#000' ? 'black' : 'white'}, a focused day, month cell, wheel column, tab and floating sidebar item keep their ring at 3:1 on both sides`,
      Object.values(glass).every((g) => g.r >= 3), JSON.stringify(glass));
  });

  /* (#600) a field's and a Select's focus ring is a shadow in the control: a 1.5 px inner line and a 4 px halo. In a
     high-contrast theme the inner line is the theme's focus colour, 3:1 or more on the control's own surface for the
     text field and the Select (the accent was about 1.9:1 there in dark-hc), and the glass search field, which shows
     the halo alone in a default theme, has the line too; the default themes keep the accent. A Select opened with the
     pointer shows the same ring. An invalid field keeps its ring in the error colour in every theme. Each shadow is
     compared with the same declaration computed inside the control, the theme's colours in it */
  test(`${name}: the focus ring of a text field, a Select and a glass search field`, async ({ newPage }) => {
    const p = await open1280(newPage);
    const hc = name.endsWith('-hc'), line = hc ? '--sg-focus-ring' : '--sg-accent';
    const RING = `inset 0 0 0 1.5px var(${line}), 0 0 0 4px var(--sg-accent-soft)`, ERROR = 'inset 0 0 0 1.5px var(--sg-danger), 0 0 0 4px var(--sg-danger-soft)';
    /* `box` (the control that draws the ring) once its transition has run: its shadow, the shadow `want` computes to
       there, and the line's colour against the control's own background */
    const shown = (box, want) => box.evaluate(async (e, [want, line]) => {
      await Promise.all(e.getAnimations().map((a) => a.finished.catch(() => {})));
      const probe = (prop, v) => { const s = document.createElement('span'); s.style[prop] = v; e.append(s); const r = getComputedStyle(s)[prop]; s.remove(); return r; };
      const c = getComputedStyle(e), rgb = (v) => (v.match(/[\d.]+/g) ?? []).map(Number);
      return { theme: e.closest('[data-sg-theme]')?.dataset.sgTheme, focused: e.matches(':focus-within, :focus-visible'), open: e.getAttribute('aria-expanded') === 'true', shadow: c.boxShadow, want: probe('boxShadow', want), line: rgb(probe('color', `var(${line})`)), ground: rgb(c.backgroundColor) };
    }, [want, line]);
    /* the keyboard focuses `target`; then what `box` shows */
    const read = async (target, box, want) => { await target.scrollIntoViewIfNeeded(); await p.keyboard.press('Shift'); await target.focus(); await still(p); return shown(box, want); };
    /* the line on the control's background, when that is opaque */
    const onGround = (x) => (x.ground.length === 3 || x.ground[3] === 1 ? ratio(x.line, x.ground) : 0);
    const right = (x) => x.theme === name && x.focused && x.want !== 'none' && x.shadow === x.want;

    await go(p, q, 'inputs');
    const fields = p.locator('#demo-text-fields');
    /* the first field of the section and its invalid one, each by its control: the input inside takes the focus */
    const plain = fields.locator('.sg-field:not([data-invalid="true"]) > .sg-field__control').first(), invalid = fields.locator('.sg-field[data-invalid="true"] > .sg-field__control').first();
    const field = await read(plain.locator('input.sg-field__input'), plain, RING);
    const fieldError = await read(invalid.locator('input.sg-field__input'), invalid, ERROR);
    /* a glass search field as SearchField draws it (the glass on the control itself), built from the library's classes
       in the demo: no page of the gallery shows one */
    await fields.locator('.demo').first().evaluate((d) => d.insertAdjacentHTML('beforeend', '<div class="sg-search sg-search--glass" style="width: 240px"><div class="sg-field"><div class="sg-field__control sg-glass" data-e2e-glass-search><input class="sg-field__input" type="search" aria-label="find"></div></div></div>'));
    const glassBox = p.locator('[data-e2e-glass-search]');
    const search = await read(glassBox.locator('input'), glassBox, hc ? `${RING}, var(--_shadow)` : '0 0 0 4px var(--sg-accent-soft), var(--_shadow)');
    await p.evaluate(() => document.activeElement?.blur());

    await go(p, q, 'selection');
    const select = hook(p, 'combobox', 'travel-mode-select'), selectInvalid = p.locator('.docs__page .sg-field[data-invalid="true"] .sg-select').first();
    const sel = await read(select, select, RING), selError = await read(selectInvalid, selectInvalid, ERROR);
    /* opened with the pointer (no keyboard focus ring to show): the open state alone draws the same ring */
    await p.evaluate(() => document.activeElement?.blur()); await select.click();
    await p.locator('.sg-option').first().waitFor({ timeout: 3000 }).catch(() => {}); await still(p);
    const selOpen = await shown(select, RING);
    await p.keyboard.press('Escape'); await p.locator('.sg-option').first().waitFor({ state: 'detached', timeout: 3000 }).catch(() => {}); await p.mouse.move(5, 5); await still(p);

    const all = { field, fieldError, search, sel, selError };
    check(`${name}: a focused text field, Select and glass search field show their ring's inner line in ${hc ? 'the theme\'s focus colour, 3:1 or more on the control' : 'the accent, as before'}; an invalid one keeps the error colour (#600)`,
      Object.values(all).every(right) && field.shadow !== fieldError.shadow && sel.shadow !== selError.shadow && (!hc || (onGround(field) >= 3 && onGround(sel) >= 3))
        && selOpen.theme === name && selOpen.open && selOpen.want !== 'none' && selOpen.shadow === selOpen.want,
      JSON.stringify({ ...all, selOpen, ratio: { field: +onGround(field).toFixed(2), select: +onGround(sel).toFixed(2) } }));
  });
}
