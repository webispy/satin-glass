// Citation, SourceList and HoverCard (#22) on the docs "Conversation" page ("출처"): each chip is a button named
// "출처 n: title", at least 24 px wide (neighbours never share a hit area), a line tall, and does not change the
// line's height; its card is a dialog named by the source's title. A keyboard focus opens a preview and keeps the
// focus on the chip; Tab goes into the card, past its last stop to the next chip, Shift+Tab from the chip goes back
// past it; Escape closes it and it does not open again until the focus leaves; a press pins it and moves the focus to
// its link, a second press closes it; a hover opens it after the delay, a slow slanting way onto the card keeps it,
// and leaving closes it; on touch a tap pins it and a tap outside closes it. The list is an ordered list named by its
// heading, one line per source. The four themes (the chip's number, the site and the snippet against what is behind
// them), forced colours, right to left and 390 px.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/sources.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/sources -g 'pointer' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   themes' and forced colours' tests leave Q's theme and transparency out)
// covers: data, overlays, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme); the checks are the suite's own lines, with the same names. Each test names
// its language, as the suite did, whatever E2E_LANG says. Fixed waits that stood for a card opening or closing (250
// and 300 ms after a key, a press or a tap; 800 ms on a chip before moving on) now wait for it (pw.until, 3 s at
// most, then the check reads what is there) and then for its fade in or out to end (pw.quiet); a keyboard focus
// waits for the focused chip's own card, and a tap for the focus in the card; 400 ms before the themes' colours are
// read is now a wait for the page to be still. Kept, each part of what is checked: 600 ms watched for a card that
// must not open again after Escape; the hover's delay (250 ms, not yet open; 500 ms more, open); the slow way onto the
// card (60 ms a step) and 500 ms after it, past the close delay; and 60 ms after moving to the next chip, the bound
// for "at once". The page errors of every test are checked together at the end of the run (line-reporter.mjs), in
// place of the suite's own "no page errors" line.
import { test, check, withQ, engine, pw } from '../fixtures.mjs';

const PAINT = ['mode', 'hc', 'rt'];
const TAB = engine === 'webkit' ? 'Alt+Tab' : 'Tab';

const open = async (newPage, q = 'rm=1&lang=ko', width = 1280, ctxOpts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...ctxOpts });
  await p.goto(`${pw.GALLERY}/${withQ(q, drop)}#/conversation`);
  const demo = p.locator('[data-demo="sources"]');
  await demo.locator('.sg-citation').first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await demo.scrollIntoViewIfNeeded();
  return { p, demo };
};
/* until a card is open; until none is; until the focused chip's own card is the one open (3 s at most each, then the
   check reads what is there); then until the page is still, so a card's entrance or exit fade has ended, as the
   fixed waits let it */
const opened = async (p) => { await pw.until(p, () => !!document.querySelector('.sg-hovercard:not([inert])')); await pw.quiet(p); };
const shut = async (p) => { await pw.until(p, () => !document.querySelector('.sg-hovercard:not([inert])')); await pw.quiet(p); };
const chipCard = async (p) => {
  await pw.until(p, () => {
    const a = document.activeElement, c = document.querySelectorAll('.sg-hovercard:not([inert])');
    return !!a?.classList.contains('sg-citation') && c.length === 1 && c[0].id === a.getAttribute('aria-controls');
  });
  await pw.quiet(p);
};
const active = (p) => p.evaluate(() => { const a = document.activeElement; return a?.classList.contains('sg-citation') ? `chip ${a.textContent}` : a?.closest('.sg-hovercard') ? `card ${a.textContent.slice(0, 12)}` : a?.tagName; });
const cards = (p) => p.locator('.sg-hovercard:not([inert])').count();

/* ---- the chips, the card's name, the list ---- */
test('the chips, the card\'s name, the list', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  const chips = await demo.locator('.sg-citation').evaluateAll((cs) => cs.map((c) => {
    const r = c.getBoundingClientRect(), pill = c.firstElementChild.getBoundingClientRect(), line = parseFloat(getComputedStyle(c.closest('p')).lineHeight);
    return { w: r.width, h: r.height, line, pillIn: pill.left >= r.left && pill.right <= r.right && pill.top >= r.top - 1, name: c.getAttribute('aria-label'), type: c.getAttribute('type'), popup: c.getAttribute('aria-haspopup'), exp: c.getAttribute('aria-expanded') };
  }));
  check('chips: buttons named 출처 n: title, aria-haspopup dialog, aria-expanded false',
    chips.length === 3 && chips.every((c) => c.type === 'button' && c.popup === 'dialog' && c.exp === 'false') && chips[0].name === '출처 1: 감쇠 조화 진동자' && chips[2].name === '출처 3: motion-study.pdf', JSON.stringify(chips.map((c) => c.name)));
  check('chips: at least 24 px wide and a line tall, the pill inside', chips.every((c) => c.w >= 24 && Math.abs(c.h - c.line) < 0.5 && c.pillIn), JSON.stringify(chips));
  /* two chips side by side: their boxes do not overlap */
  const pair = await demo.locator('.sg-citation').evaluateAll((cs) => { const a = cs[1].getBoundingClientRect(), z = cs[2].getBoundingClientRect(); return Math.round((z.left - a.right) * 10) / 10; });
  check('chips: neighbours do not share a hit area', pair >= 0, `${pair} px apart`);
  /* the line with the chips is as tall as one without */
  const lines = await demo.locator('p').first().evaluate((el) => { const lh = parseFloat(getComputedStyle(el).lineHeight); return Math.round(el.getBoundingClientRect().height / lh * 100) / 100; });
  check('chips: lines keep their height', Number.isInteger(lines), `${lines} lines`);
  const list = await demo.locator('.sg-sources').evaluate((s) => {
    const ol = s.querySelector('ol'), h = s.querySelector('.sg-sources__title'), rows = [...ol.children].map((li) => Math.round(li.getBoundingClientRect().height));
    return { tag: ol.tagName, named: ol.getAttribute('aria-labelledby') === h.id, heading: h.tagName + ' ' + h.textContent, rows, links: [...ol.querySelectorAll('a')].map((a) => a.textContent.trim()), sites: [...ol.querySelectorAll('.sg-sources__site')].map((x) => x.textContent) };
  });
  check('list: an ordered list named by its h3 출처, one 28 px line per source', list.tag === 'OL' && list.named && list.heading === 'H3 출처' && list.rows.length === 3 && list.rows.every((h) => h === 28), JSON.stringify(list));
  check('list: titles with a url are links, the site from the host when not given', list.links.length === 2 && list.sites[0] === 'en.wikipedia.org' && list.sites[1] === 'GitHub', JSON.stringify(list));
  /* the card, from a press: a dialog named by its title, the focus on its link */
  const chip = demo.locator('.sg-citation').nth(0);
  await chip.click();
  await p.locator('.sg-hovercard').waitFor();
  const card = await p.locator('.sg-hovercard').evaluate((c) => ({ role: c.getAttribute('role'), name: document.getElementById(c.getAttribute('aria-labelledby'))?.textContent.trim(), id: c.id, snippet: !!c.querySelector('.sg-source-card__snippet') }));
  check('card: a dialog named by the source\'s title, with its passage', card.role === 'dialog' && card.name?.startsWith('감쇠 조화 진동자') && card.snippet, JSON.stringify(card));
  check('card: the chip says it is open and what it controls', await chip.getAttribute('aria-expanded') === 'true' && await chip.getAttribute('aria-controls') === card.id);
  check('press: pins the card, the focus on its link', (await active(p))?.startsWith('card 감쇠'), await active(p));
  await p.keyboard.press('Escape');
  await shut(p);
  check('press: Escape closes it, the focus back on the chip', await cards(p) === 0 && await active(p) === 'chip 1', `${await cards(p)} ${await active(p)}`);
  await chip.click(); await opened(p); await chip.click({ force: true }); await shut(p);
  check('press: a second press closes it', await cards(p) === 0);
});

/* ---- the keyboard ---- */
test('the keyboard', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  /* reach the first chip by the keyboard: focus what is before it, then Tab */
  await demo.locator('.sg-citation').nth(0).evaluate((c) => { const d = document.createElement('button'); d.id = 'e2e-before'; d.textContent = 'before'; c.closest('p').prepend(d); d.focus(); });
  await p.keyboard.press(TAB);
  await chipCard(p);
  check('focus: a keyboard focus opens the card and keeps the focus on the chip', await cards(p) === 1 && await active(p) === 'chip 1', `${await cards(p)} ${await active(p)}`);
  await p.keyboard.press(TAB);
  check('focus: Tab goes into the card, to its link', (await active(p))?.startsWith('card 감쇠'), await active(p));
  await p.keyboard.press(TAB);
  await chipCard(p);
  check('focus: Tab past its last stop goes to the next chip, whose card opens', await active(p) === 'chip 2' && await cards(p) === 1, `${await cards(p)} ${await active(p)}`);
  await p.keyboard.press(`Shift+${TAB}`);
  await chipCard(p);
  check('focus: Shift+Tab from a chip goes back past it', await active(p) === 'chip 1', await active(p));
  await p.keyboard.press(`Shift+${TAB}`);
  await shut(p);
  check('focus: leaving closes it', await cards(p) === 0 && await active(p) === 'BUTTON', `${await cards(p)} ${await active(p)}`);
  await p.keyboard.press(TAB);
  await chipCard(p);
  await p.keyboard.press('Escape');
  await shut(p);
  check('focus: Escape closes it, the focus stays on the chip', await cards(p) === 0 && await active(p) === 'chip 1', `${await cards(p)} ${await active(p)}`);
  await p.waitForTimeout(600);   // fixed: watched for an opening that must not come
  check('focus: after Escape it does not open again by itself', await cards(p) === 0);
});

/* ---- the pointer ---- */
test('the pointer', async ({ newPage }) => {
  const { p, demo } = await open(newPage);
  const chip = demo.locator('.sg-citation').nth(0), cb = await chip.boundingBox();
  await p.mouse.move(cb.x + 12, cb.y + 12);
  await p.waitForTimeout(250);   // fixed: the hover's delay is what is checked: not yet open
  check('hover: not open before the delay', await cards(p) === 0);
  await p.waitForTimeout(500);   // fixed: the hover's delay is what is checked: open by now
  check('hover: open after it, the focus left where it was', await cards(p) === 1 && await active(p) === 'BODY', await active(p));
  /* a slow, slanting way to the card's far corner: the chip is left by its side, the card is reached after more than
     the close delay */
  const kb = await p.locator('.sg-hovercard').boundingBox();
  const tx = kb.x + 24, ty = kb.y + kb.height - 6;
  for (let i = 1; i <= 12; i++) { await p.mouse.move(cb.x + 12 + (tx - cb.x - 12) * i / 12, cb.y + 12 + (ty - cb.y - 12) * i / 12); await p.waitForTimeout(60); }   // fixed: the slow way's pace
  await p.waitForTimeout(500);   // fixed: past the close delay, watched for a close that must not come
  check('hover: a slow slanting way onto the card keeps it', await cards(p) === 1);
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
  check('hover: leaving keeps it for the close delay', kept !== null && kept >= 290, `${kept} ms`);
  /* by 650 ms, as the read from the test asked before (250 + 400 ms after the move) */
  check('hover: then it closes', kept !== null && kept <= 650 && await cards(p) === 0, `${kept} ms`);
  /* handover: from one chip's open preview to the next chip, its card at once and the first one gone at once */
  const c2 = await demo.locator('.sg-citation').nth(1).boundingBox();
  await p.mouse.move(cb.x + 12, cb.y + 12);
  await opened(p);
  await p.mouse.move(c2.x + 12, c2.y + 12);
  await p.waitForTimeout(60);   // fixed: the bound for "at once"
  /* every card on screen, the one folding away (inert) included; found and read in one step, as one removed between
     the two has no style and would pass for a visible one */
  const shown = await p.evaluate(() => [...document.querySelectorAll('.sg-hovercard')].filter((c) => getComputedStyle(c).visibility !== 'hidden').map((c) => document.getElementById(c.getAttribute('aria-labelledby'))?.textContent));
  check('hover: the next chip takes over at once, the card before gone at once', shown.length === 1 && shown[0]?.startsWith('디자인'), JSON.stringify(shown));
});

/* ---- touch, 390 px ---- */
test('touch, 390 px', async ({ newPage }) => {
  const { p, demo } = await open(newPage, 'rm=1&lang=ko', 390, { hasTouch: true, isMobile: true });
  await demo.locator('.sg-citation').nth(0).tap();
  await pw.until(p, () => !!document.activeElement?.closest('.sg-hovercard:not([inert])')); await pw.quiet(p);
  const fits = await p.locator('.sg-hovercard').evaluate((c) => { const r = c.getBoundingClientRect(); return r.left >= 11.5 && r.right <= innerWidth - 11.5; });
  check('touch: a tap pins the card, inside the screen at 390 px', await cards(p) === 1 && fits && (await active(p))?.startsWith('card'));
  await p.touchscreen.tap(5, 5);
  await shut(p);
  check('touch: a tap outside closes it', await cards(p) === 0);
  const over = await demo.evaluate((d) => { const r = d.getBoundingClientRect(); return [...d.querySelectorAll('.sg-sources *')].filter((e) => e.getBoundingClientRect().right > r.right + 0.5).length; });
  check('390 px: nothing in the list runs out of the demo', over === 0, `${over}`);
});

test('the numbers start at the heading\'s edge', async ({ newPage }) => {
  const { demo } = await open(newPage);
  const r = await demo.evaluate((d) => { const at = (e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect().left; }; const t = at(d.querySelector('.sg-sources__title')); return [...d.querySelectorAll('.sg-sources__number')].map((n) => +(at(n) - t).toFixed(2)); });
  check('the numbers start at the heading\'s edge (≤ 0.5 px)', r.length > 0 && r.every((x) => Math.abs(x) <= 0.5), JSON.stringify(r));
});

/* ---- right to left ---- */
test('right to left', async ({ newPage }) => {
  const { demo } = await open(newPage);
  await demo.evaluate((d) => { d.dir = 'rtl'; });
  const r = await demo.evaluate((d) => { const row = d.querySelector('.sg-sources__row'), n = row.querySelector('.sg-sources__number').getBoundingClientRect(), t = row.querySelector('.sg-source__title').getBoundingClientRect(); return n.left > t.right; });
  check('right to left: the number at the start (right), the title after it', r);
});

/* ---- the four themes and forced colours ---- */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`the theme ${q}`, async ({ newPage }) => {
  const { p, demo } = await open(newPage, `rm=1&lang=ko&${q}`, 1280, {}, PAINT);
  await demo.locator('.sg-citation').nth(0).click();
  await p.locator('.sg-hovercard').waitFor();
  await pw.quiet(p);
  const res = await p.evaluate(() => {
    const rgb = (s) => { const m = s.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m[3] ?? 1]; };
    const lum = ([r, gg, bb]) => [r, gg, bb].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
    /* the first opaque background up the tree, the translucent ones laid over it */
    const bgOf = (e) => { const layers = []; for (let n = e; n; n = n.parentElement) { const c = rgb(getComputedStyle(n).backgroundColor); if (c[3] > 0) { layers.push(c); if (c[3] === 1) break; } } let base = [255, 255, 255]; for (const l of layers.reverse()) base = base.map((v, i) => v * (1 - l[3]) + l[i] * l[3]); return base; };
    const ratio = (e, bg = bgOf(e)) => { const f = rgb(getComputedStyle(e).color); const mix = f.map((v, i) => (i < 3 ? v * f[3] + bg[i] * (1 - f[3]) : 1)); const [a, z] = [lum(mix), lum(bg)].sort((x, y) => y - x); return Math.round(((a + 0.05) / (z + 0.05)) * 100) / 100; };
    const d = document.querySelector('[data-demo="sources"]');
    /* (#600) the pill's edge, and the surface's 1 px edge as the theme computes it beside it */
    const pill = d.querySelectorAll('.sg-citation__pill')[1], probe = document.createElement('span');
    probe.style.boxShadow = 'inset 0 0 0 1px var(--sg-separator-strong)'; pill.append(probe);
    const edge = getComputedStyle(probe).boxShadow; probe.remove();
    return { pill: ratio(pill), site: ratio(d.querySelector('.sg-sources__site')), number: ratio(d.querySelector('.sg-sources__number')), shadow: getComputedStyle(pill).boxShadow, edge, theme: d.closest('[data-sg-theme]')?.dataset.sgTheme };
  });
  const hc = q.includes('hc'), min = hc ? 7 : 4.5;
  check(`${q}: the chip's number, a list's number and its site at least ${min}:1`, res.pill >= min && res.site >= min && res.number >= min, JSON.stringify(res));
  check(`${q}: the chip's pill ${hc ? 'takes the surface\'s 1 px edge' : 'has no edge'} (#600)`, res.theme === `${q.includes('dark') ? 'dark' : 'light'}${hc ? '-hc' : ''}` && res.edge !== 'none' && res.shadow === (hc ? res.edge : 'none'), JSON.stringify(res));
});
test('forced colours', async ({ newPage }) => {
  const { demo } = await open(newPage, 'rm=1&lang=ko', 1280, { forcedColors: 'active' }, PAINT);
  const border = await demo.locator('.sg-citation__pill').first().evaluate((e) => getComputedStyle(e).borderTopStyle);
  check('forced colours: the pill keeps a border', border === 'solid', border);
});

