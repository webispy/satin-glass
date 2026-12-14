// Citation, SourceList and HoverCard (#22) on the docs "Conversation" page ("출처"): each chip is a button named
// "출처 n: title", at least 24 px wide (neighbours never share a hit area), a line tall, and does not change the line's
// height; its card is a dialog named by the source's title. A keyboard focus opens a preview and keeps the focus on
// the chip; Tab goes into the card, past its last stop to the next chip, Shift+Tab from the chip goes back past it;
// Escape closes it and it does not open again until the focus leaves; a press pins it and moves the focus to its link,
// a second press closes it; a hover opens it after the delay, a slow slanting way onto the card keeps it, and leaving
// closes it; on touch a tap pins it and a tap outside closes it. The list is an ordered list named by its heading, one
// line per source. The four themes (the chip's number, the site and the snippet against what is behind them), forced
// colours, right to left and 390 px.
// usage: node tests/e2e/sources.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, overlays, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...ctxOpts });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?${q}#/conversation`);
  const demo = p.locator('[data-demo="sources"]');
  await demo.locator('.sg-citation').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  return { p, ctx, errs, demo };
};
const active = (p) => p.evaluate(() => { const a = document.activeElement; return a?.classList.contains('sg-citation') ? `chip ${a.textContent}` : a?.closest('.sg-hovercard') ? `card ${a.textContent.slice(0, 12)}` : a?.tagName; });
const cards = (p) => p.locator('.sg-hovercard:not([inert])').count();

/* ---- the chips, the card's name, the list ---- */
{
  const { p, ctx, errs, demo } = await open();
  const chips = await demo.locator('.sg-citation').evaluateAll((cs) => cs.map((c) => {
    const r = c.getBoundingClientRect(), pill = c.firstElementChild.getBoundingClientRect(), line = parseFloat(getComputedStyle(c.closest('p')).lineHeight);
    return { w: r.width, h: r.height, line, pillIn: pill.left >= r.left && pill.right <= r.right && pill.top >= r.top - 1, name: c.getAttribute('aria-label'), type: c.getAttribute('type'), popup: c.getAttribute('aria-haspopup'), exp: c.getAttribute('aria-expanded') };
  }));
  ok('chips: buttons named 출처 n: title, aria-haspopup dialog, aria-expanded false',
    chips.length === 3 && chips.every((c) => c.type === 'button' && c.popup === 'dialog' && c.exp === 'false') && chips[0].name === '출처 1: 감쇠 조화 진동자' && chips[2].name === '출처 3: motion-study.pdf', JSON.stringify(chips.map((c) => c.name)));
  ok('chips: at least 24 px wide and a line tall, the pill inside', chips.every((c) => c.w >= 24 && Math.abs(c.h - c.line) < 0.5 && c.pillIn), JSON.stringify(chips));
  /* two chips side by side: their boxes do not overlap */
  const pair = await demo.locator('.sg-citation').evaluateAll((cs) => { const a = cs[1].getBoundingClientRect(), z = cs[2].getBoundingClientRect(); return Math.round((z.left - a.right) * 10) / 10; });
  ok('chips: neighbours do not share a hit area', pair >= 0, `${pair} px apart`);
  /* the line with the chips is as tall as one without */
  const lines = await demo.locator('p').first().evaluate((el) => { const lh = parseFloat(getComputedStyle(el).lineHeight); return Math.round(el.getBoundingClientRect().height / lh * 100) / 100; });
  ok('chips: lines keep their height', Number.isInteger(lines), `${lines} lines`);
  const list = await demo.locator('.sg-sources').evaluate((s) => {
    const ol = s.querySelector('ol'), h = s.querySelector('.sg-sources__title'), rows = [...ol.children].map((li) => Math.round(li.getBoundingClientRect().height));
    return { tag: ol.tagName, named: ol.getAttribute('aria-labelledby') === h.id, heading: h.tagName + ' ' + h.textContent, rows, links: [...ol.querySelectorAll('a')].map((a) => a.textContent.trim()), sites: [...ol.querySelectorAll('.sg-sources__site')].map((x) => x.textContent) };
  });
  ok('list: an ordered list named by its h3 출처, one 28 px line per source', list.tag === 'OL' && list.named && list.heading === 'H3 출처' && list.rows.length === 3 && list.rows.every((h) => h === 28), JSON.stringify(list));
  ok('list: titles with a url are links, the site from the host when not given', list.links.length === 2 && list.sites[0] === 'en.wikipedia.org' && list.sites[1] === 'GitHub', JSON.stringify(list));
  /* the card, from a press: a dialog named by its title, the focus on its link */
  const chip = demo.locator('.sg-citation').nth(0);
  await chip.click();
  await p.locator('.sg-hovercard').waitFor();
  const card = await p.locator('.sg-hovercard').evaluate((c) => ({ role: c.getAttribute('role'), name: document.getElementById(c.getAttribute('aria-labelledby'))?.textContent.trim(), id: c.id, snippet: !!c.querySelector('.sg-source-card__snippet') }));
  ok('card: a dialog named by the source\'s title, with its passage', card.role === 'dialog' && card.name?.startsWith('감쇠 조화 진동자') && card.snippet, JSON.stringify(card));
  ok('card: the chip says it is open and what it controls', await chip.getAttribute('aria-expanded') === 'true' && await chip.getAttribute('aria-controls') === card.id);
  ok('press: pins the card, the focus on its link', (await active(p))?.startsWith('card 감쇠'), await active(p));
  await p.keyboard.press('Escape');
  await p.waitForTimeout(250);
  ok('press: Escape closes it, the focus back on the chip', await cards(p) === 0 && await active(p) === 'chip 1', `${await cards(p)} ${await active(p)}`);
  await chip.click(); await p.waitForTimeout(250); await chip.click({ force: true }); await p.waitForTimeout(250);
  ok('press: a second press closes it', await cards(p) === 0);
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close();
}

/* ---- the keyboard ---- */
{
  const { p, ctx, demo } = await open();
  /* reach the first chip by the keyboard: focus what is before it, then Tab */
  await demo.locator('.sg-citation').nth(0).evaluate((c) => { const d = document.createElement('button'); d.id = 'e2e-before'; d.textContent = 'before'; c.closest('p').prepend(d); d.focus(); });
  await p.keyboard.press(TAB);
  await p.waitForTimeout(250);
  ok('focus: a keyboard focus opens the card and keeps the focus on the chip', await cards(p) === 1 && await active(p) === 'chip 1', `${await cards(p)} ${await active(p)}`);
  await p.keyboard.press(TAB);
  ok('focus: Tab goes into the card, to its link', (await active(p))?.startsWith('card 감쇠'), await active(p));
  await p.keyboard.press(TAB);
  await p.waitForTimeout(250);
  ok('focus: Tab past its last stop goes to the next chip, whose card opens', await active(p) === 'chip 2' && await cards(p) === 1, `${await cards(p)} ${await active(p)}`);
  await p.keyboard.press(`Shift+${TAB}`);
  await p.waitForTimeout(250);
  ok('focus: Shift+Tab from a chip goes back past it', await active(p) === 'chip 1', await active(p));
  await p.keyboard.press(`Shift+${TAB}`);
  await p.waitForTimeout(250);
  ok('focus: leaving closes it', await cards(p) === 0 && await active(p) === 'BUTTON', `${await cards(p)} ${await active(p)}`);
  await p.keyboard.press(TAB);
  await p.waitForTimeout(250);
  await p.keyboard.press('Escape');
  await p.waitForTimeout(250);
  ok('focus: Escape closes it, the focus stays on the chip', await cards(p) === 0 && await active(p) === 'chip 1', `${await cards(p)} ${await active(p)}`);
  await p.waitForTimeout(600);
  ok('focus: after Escape it does not open again by itself', await cards(p) === 0);
  await ctx.close();
}

/* ---- the pointer ---- */
{
  const { p, ctx, demo } = await open();
  const chip = demo.locator('.sg-citation').nth(0), cb = await chip.boundingBox();
  await p.mouse.move(cb.x + 12, cb.y + 12);
  await p.waitForTimeout(250);
  ok('hover: not open before the delay', await cards(p) === 0);
  await p.waitForTimeout(500);
  ok('hover: open after it, the focus left where it was', await cards(p) === 1 && await active(p) === 'BODY', await active(p));
  /* a slow, slanting way to the card's far corner: the chip is left by its side, the card is reached after more than
     the close delay */
  const kb = await p.locator('.sg-hovercard').boundingBox();
  const tx = kb.x + 24, ty = kb.y + kb.height - 6;
  for (let i = 1; i <= 12; i++) { await p.mouse.move(cb.x + 12 + (tx - cb.x - 12) * i / 12, cb.y + 12 + (ty - cb.y - 12) * i / 12); await p.waitForTimeout(60); }
  await p.waitForTimeout(500);
  ok('hover: a slow slanting way onto the card keeps it', await cards(p) === 1);
  /* leaving: the card stays for the close delay (300 ms), then closes. Timed in the page, from the pointer's move off
     the card to the change that closed it: read from the test after a fixed wait, the 50 ms left for the move, the
     wait and the read ran out on a loaded WebKit runner */
  const away = { x: kb.x + kb.width + 80, y: kb.y - 60 };
  await p.evaluate((away) => {
    const t = (window.__leaving = { left: 0, closed: 0 });
    const open = () => !!document.querySelector('.sg-hovercard:not([inert])');
    /* the move off the card, by where it goes (a late move of the way onto the card is not it), the card still open */
    const moved = (e) => {
      if (Math.abs(e.clientX - away.x) > 1 || Math.abs(e.clientY - away.y) > 1) return;
      removeEventListener('pointermove', moved, true);
      if (open()) t.left = performance.now();
    };
    addEventListener('pointermove', moved, true);
    const mo = new MutationObserver(() => { if (t.left && !open()) { t.closed = performance.now(); mo.disconnect(); } });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['inert'] });
  }, away);
  await p.mouse.move(away.x, away.y);
  await p.waitForFunction(() => window.__leaving.closed > 0, null, { timeout: 3000 }).catch(() => {});
  const leaving = await p.evaluate(() => window.__leaving);
  const kept = leaving.left && leaving.closed ? Math.round(leaving.closed - leaving.left) : null;
  ok('hover: leaving keeps it for the close delay', kept !== null && kept >= 290, `${kept} ms`);
  /* by 650 ms, as the read from the test asked before (250 + 400 ms after the move) */
  ok('hover: then it closes', kept !== null && kept <= 650 && await cards(p) === 0, `${kept} ms`);
  /* handover: from one chip's open preview to the next chip, its card at once and the first one gone at once */
  const c2 = await demo.locator('.sg-citation').nth(1).boundingBox();
  await p.mouse.move(cb.x + 12, cb.y + 12);
  await p.waitForTimeout(800);
  await p.mouse.move(c2.x + 12, c2.y + 12);
  await p.waitForTimeout(60);
  /* every card on screen, the one folding away (inert) included */
  const shown = await p.locator('.sg-hovercard').evaluateAll((cs) => cs.filter((c) => getComputedStyle(c).visibility !== 'hidden').map((c) => document.getElementById(c.getAttribute('aria-labelledby'))?.textContent));
  ok('hover: the next chip takes over at once, the card before gone at once', shown.length === 1 && shown[0]?.startsWith('디자인'), JSON.stringify(shown));
  await ctx.close();
}

/* ---- touch, 390 px ---- */
{
  const { p, ctx, demo } = await open('rm=1&lang=ko', 390, { hasTouch: true, isMobile: true });
  await demo.locator('.sg-citation').nth(0).tap();
  await p.waitForTimeout(300);
  const fits = await p.locator('.sg-hovercard').evaluate((c) => { const r = c.getBoundingClientRect(); return r.left >= 11.5 && r.right <= innerWidth - 11.5; });
  ok('touch: a tap pins the card, inside the screen at 390 px', await cards(p) === 1 && fits && (await active(p))?.startsWith('card'));
  await p.touchscreen.tap(5, 5);
  await p.waitForTimeout(300);
  ok('touch: a tap outside closes it', await cards(p) === 0);
  const over = await demo.evaluate((d) => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('.sg-sources *')].filter((e) => e.getBoundingClientRect().right > r.right + 0.5).length; });
  ok('390 px: nothing in the list runs out of the demo', over === 0, `${over}`);
  await ctx.close();
}

/* ---- right to left ---- */
{
  const { p, ctx, demo } = await open();
  await demo.evaluate((d) => { d.dir = 'rtl'; });
  const r = await demo.evaluate((d) => { const row = d.querySelector('.sg-sources__row'), n = row.querySelector('.sg-sources__number').getBoundingClientRect(), t = row.querySelector('.sg-source__title').getBoundingClientRect(); return n.left > t.right; });
  ok('right to left: the number at the start (right), the title after it', r);
  await ctx.close();
}

/* ---- the four themes and forced colours ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { p, ctx, demo } = await open(`rm=1&lang=ko&${q}`);
  await demo.locator('.sg-citation').nth(0).click();
  await p.locator('.sg-hovercard').waitFor();
  await p.waitForTimeout(400);
  const res = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    /* the first opaque background up the tree, the translucent ones laid over it */
    const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; } } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); return base; };
    const ratio = (e, bg = bgOf(e)) => { const f = rgb(getComputedStyle(e).color); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const d = document.querySelector('[data-demo="sources"]');
    return { pill: ratio(d.querySelectorAll('.sg-citation__pill')[1]), site: ratio(d.querySelector('.sg-sources__site')), number: ratio(d.querySelector('.sg-sources__number')) };
  });
  const min = q.includes('hc') ? 7 : 4.5;
  ok(`${q}: the chip's number, a list's number and its site at least ${min}:1`, res.pill >= min && res.site >= min && res.number >= min, JSON.stringify(res));
  await ctx.close();
}
{
  const { p, ctx, demo } = await open('rm=1&lang=ko', 1280, { forcedColors: 'active' });
  const border = await demo.locator('.sg-citation__pill').first().evaluate((e) => getComputedStyle(e).borderTopStyle);
  ok('forced colours: the pill keeps a border', border === 'solid', border);
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
