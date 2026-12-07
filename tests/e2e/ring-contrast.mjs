// The keyboard's focus ring keeps 3:1 against what is under it where #286 found it falling short, in the four themes:
// a Stepper button hovered or pressed while focused (its inset ring sat on the darker fill; 2.95 and 2.88 on a grouped
// page), and a DataTable while it loads (the row holding the focus was dimmed with the rest, its ring with it; 1.95 on a
// selected row). Read from screenshots: the ring's middle on the top edge, painted and then with its colour made
// transparent (focus and the state held), so the ratio is what the eye gets, insets, separators and opacity included.
// Also: a keyboard-focused row in a glass menu or action sheet over a black page (light: 2.48 before), at rest, under a
// resting pointer and held down, on an opaque plate.
// And from the first frame: keyboard focus that lands under a resting pointer, or in a dimmed row, shows its ring on
// the final ground at once (no fill or opacity still fading under it).
// usage: node tests/e2e/ring-contrast.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// components: Stepper, DataTable, ContextMenu, ActionSheet   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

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

const THEMES = [['light', 'mode=light'], ['dark', 'mode=dark'], ['light-hc', 'mode=light&hc=1'], ['dark-hc', 'mode=dark&hc=1']];
for (const [name, q] of THEMES) {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));

  /* Stepper, on a grouped page's ground where #286 measured it (the demo's own card is lighter) */
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&${q}#/inputs`);
  const stepper = p.locator('.docs__page .sg-stepper').first(), plus = stepper.locator('.sg-stepper__btn').last(), value = stepper.locator('.sg-stepper__value');
  await plus.scrollIntoViewIfNeeded();
  await plus.evaluate((e) => { e.closest('.demo').style.background = 'var(--sg-bg-grouped)'; });
  await p.waitForTimeout(150);
  /* the pointer rests on the button first; then the keyboard focuses it: the hover fill is gone in that same frame */
  const box = await plus.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(250);
  await p.keyboard.press('Shift');
  const first = await plus.evaluate((e, ring) => { const before = getComputedStyle(e).backgroundColor; e.focus(); return { before, after: getComputedStyle(e).backgroundColor, ring: new Function(`return (${ring})`)()(e), hover: e.matches(':hover') }; }, ringShown.toString());
  const clear = (c) => /rgba\(0, 0, 0, 0\)|transparent/.test(c) || /\/ 0\)$/.test(c);
  ok(`${name}: keyboard focus under a resting pointer drops the Stepper's hover fill in the same frame`, first.hover && first.ring && !clear(first.before) && clear(first.after), JSON.stringify(first));
  const hover = { ...(await ringRatio(p, plus)), state: await plus.evaluate((e, ring) => e.matches(':hover') && new Function(`return (${ring})`)()(e), ringShown.toString()) };
  const v0 = await value.innerText();
  /* held down with Space; Firefox does not make a button :active from the keyboard, so there the pointer holds it
     (the focus and its ring stay: the button already has the focus). Either way it is pressed, and the press counts */
  const held = () => plus.evaluate((e, ring) => ({ active: e.matches(':active'), ring: new Function(`return (${ring})`)()(e) }), ringShown.toString());
  await p.keyboard.down('Space');
  await p.waitForTimeout(250);
  let how = 'Space', hs = await held();
  if (!hs.active) { await p.keyboard.up('Space'); await p.waitForTimeout(250); await p.mouse.down(); await p.waitForTimeout(250); how = 'pointer'; hs = await held(); }
  const press = { ...(await ringRatio(p, plus)), state: hs.active && hs.ring, how };
  if (how === 'Space') await p.keyboard.up('Space'); else await p.mouse.up();
  await p.waitForTimeout(250);
  const v1 = await value.innerText();
  await p.mouse.move(5, 5);
  await p.waitForTimeout(250);
  const rest = await ringRatio(p, plus);
  const fmt = (o) => ({ r: +o.r.toFixed(3), lit: o.lit, under: o.under, ...(o.state !== undefined && { state: o.state }), ...(o.how && { how: o.how }) });
  ok(`${name}: a focused Stepper button keeps its ring at 3:1 at rest, hovered and held down (and the press counts)`,
    hover.state && press.state && rest.r >= 3 && hover.r >= 3 && press.r >= 3 && v1 !== v0, JSON.stringify({ rest: fmt(rest), hover: fmt(hover), press: fmt(press), value: [v0, v1] }));

  /* DataTable while it loads, the focused row selected (the ground #286 measured) */
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&${q}#/table`);
  const st = p.locator('[data-demo="table-states"]');
  await st.scrollIntoViewIfNeeded();
  await p.waitForTimeout(600);
  const rows = st.locator('tbody tr:not([aria-hidden])');
  await st.getByRole('button', { name: '다시 불러오기' }).click();
  await p.waitForTimeout(400);
  /* the keyboard moves into a dimmed row: it is whole in that frame */
  await p.keyboard.press('Shift');
  const landed = await st.evaluate((d) => {
    const rs = [...d.querySelectorAll('tbody tr:not([aria-hidden])')], cell = rs[1].querySelector('[data-r]');
    rs[1].setAttribute('aria-selected', 'true');
    const before = +getComputedStyle(rs[1]).opacity;
    cell.focus();
    return { loading: !!d.querySelector('.sg-table--loading'), before, after: +getComputedStyle(rs[1]).opacity, others: rs.filter((r) => r !== rs[1]).map((r) => +getComputedStyle(r).opacity) };
  });
  ok(`${name}: in a loading DataTable the row the focus lands in is whole from that frame, the others stay dim`,
    landed.loading && landed.before < 0.6 && landed.after === 1 && landed.others.length > 0 && landed.others.every((o) => o < 0.6), JSON.stringify(landed));
  const cell = rows.nth(1).locator('[data-r]').first();
  await p.waitForTimeout(200);
  const t = { ...(await ringRatio(p, cell)), ring: await cell.evaluate((e) => { const s = getComputedStyle(e); return e === document.activeElement && s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2; }) };
  ok(`${name}: the focused, selected cell of a loading DataTable keeps its ring at 3:1`, t.ring && t.r >= 3, JSON.stringify({ ...fmt(t), ring: t.ring }));

  /* glass menu and action sheet over a black page: what shows through the glass no longer reaches the ring (#286), at
     rest, with the pointer resting on the row and while the row is held down. The black layer goes just under the
     portals, which are left where they are */
  await p.goto(`${pw.GALLERY}/?lang=ko&rm=1&${q}#/overlays`);
  await p.waitForTimeout(600);
  const black = () => p.evaluate(() => {
    document.querySelector('[data-e2e-black]')?.remove();
    const z = Math.min(...[...document.querySelectorAll('.sg-portal')].map((e) => +getComputedStyle(e).zIndex || 0));
    const k = document.createElement('div'); k.dataset.e2eBlack = '';
    k.style.cssText = `position:fixed;inset:0;background:#000;pointer-events:none;z-index:${z - 1}`;
    document.body.append(k);
  });
  const photo = p.getByRole('button', { name: '노을 사진' });
  await photo.scrollIntoViewIfNeeded(); await photo.focus();
  await p.keyboard.press('Shift+F10'); await p.waitForTimeout(500); await black();
  /* the pointer rests on the second row; the keys bring the focus there */
  const second = p.locator('.sg-menu__item').nth(1), sb = await second.boundingBox();
  await p.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2); await p.waitForTimeout(250);
  await p.keyboard.press('ArrowDown'); await p.waitForTimeout(250);
  const item = p.locator('.sg-menu__item:focus-visible');
  const m = { ...(await ringRatio(p, item)), ring: await item.evaluate(ringShown), hover: await item.evaluate((e) => e.matches(':hover')) };
  await p.mouse.move(5, 5);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  const share = p.getByRole('button', { name: '공유 옵션…' });
  await share.focus(); await p.keyboard.press('Enter'); await p.waitForTimeout(600); await black();
  await p.keyboard.press('Tab'); await p.waitForTimeout(250);
  const action = p.locator('.sg-actionsheet__action:focus-visible');
  const a = { ...(await ringRatio(p, action)), ring: await action.evaluate(ringShown) };
  /* held down (Space; Firefox does not make it :active from the keyboard, so there the case is skipped) */
  await p.keyboard.down('Space'); await p.waitForTimeout(250);
  const pressed = await action.evaluate((e) => e.matches(':active'));
  const ah = pressed ? { ...(await ringRatio(p, action)), ring: await action.evaluate(ringShown) } : null;
  await p.evaluate(() => document.activeElement.blur());   /* let go without activating it */
  await p.keyboard.up('Space');
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  ok(`${name}: over a black page, the keyboard-focused row of a glass menu (under a resting pointer) and of an action sheet (at rest and held) keeps its ring at 3:1`,
    m.ring && m.hover && a.ring && m.r >= 3 && a.r >= 3 && (!ah || (ah.ring && ah.r >= 3)),
    JSON.stringify({ menu: { ...fmt(m), ring: m.ring, hover: m.hover }, sheet: { ...fmt(a), ring: a.ring }, held: ah ? { ...fmt(ah), ring: ah.ring } : 'not :active from keys here' }));
  ok(`${name}: no page errors`, errs.length === 0, errs.join(' | '));
  await p.close();
}
await b.close();
process.exit(failed ? 1 : 0);
