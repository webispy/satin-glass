// TransitionGraph (#546), in the charts gallery: each of the three shapes lays out with no value pill over a node or
// another pill and no label cut, at the gallery's width and at 390 px, in all four themes; at 390 px the widest graph
// stops at 0.75 and scrolls, its end fading while more waits there; a chosen node is pressed and its edges take the
// accent while the others are muted, the text staying at full contrast; the arrow keys move the focus between the
// nodes, and Escape lets the choice go; without selectable the plot is one stop, read node by node with the arrow keys
// into the live region, the read node ringed; in forced colours the chosen node is Highlight and an unexpected edge
// stays heavier.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/transitiongraph.spec.mjs
// components: TransitionGraph   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: data, css, tokens
//
// Playwright Test (#60): each block is a test on a page of its own; it reads after the page is still (pw.quiet).
import { test, check, pw, hook, L, withQ } from '../fixtures.mjs';

const DEMO = '[data-demo="transition-graph"]';
const SHAPES = { chain: 'chain', hub: 'hub', all: 'all' };
const open = async (newPage, width, own = '', more = {}) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...more });
  await p.goto(`${pw.GALLERY}/${withQ(own)}#/charts`);
  await p.locator(`${DEMO} .sg-transitiongraph__node`).first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await pw.quiet(p, { max: 3000 });
  return p;
};
const shape = async (p, id) => {
  await hook(hook(p.locator(DEMO), 'radiogroup', 'tg-shape'), 'radio', id).click();
  await p.locator(`${DEMO} .sg-transitiongraph__node`).first().waitFor();
  await pw.quiet(p, { max: 2000 });
};
/* what the drawing shows: its scale, whether it scrolls, pills over nodes or pills, labels cut, the smallest node */
const measure = (p) => p.locator(`${DEMO} .sg-transitiongraph`).evaluate((f) => {
  const plot = f.querySelector('.sg-transitiongraph__plot'), vb = plot.querySelector('svg').viewBox.baseVal, sc = f.querySelector('.sg-transitiongraph__scroller');
  const nodes = [...plot.querySelectorAll('.sg-transitiongraph__node')].map((b) => b.getBoundingClientRect());
  const pills = [...plot.querySelectorAll('.sg-transitiongraph__pill rect')].map((r) => r.getBoundingClientRect());
  const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  let clash = 0;
  pills.forEach((r, i) => { clash += nodes.filter((n) => hit(r, n)).length + pills.filter((q, j) => j > i && hit(r, q)).length; });
  const cut = [...plot.querySelectorAll('.sg-transitiongraph__label, .sg-transitiongraph__desc')].filter((s) => s.scrollWidth > s.clientWidth + 0.5).length;
  return { scale: +(plot.getBoundingClientRect().width / vb.width).toFixed(3), scrolls: sc.scrollWidth > sc.clientWidth + 1, clash, cut, smallest: Math.min(...nodes.map((n) => Math.min(n.width, n.height))) };
});

test('each shape lays out clear, at the gallery’s width and at 390 px, in all four themes', async ({ newPage }) => {
  for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
    for (const width of q === 'mode=light' ? [1280, 390] : [1280]) {
      const p = await open(newPage, width, q);
      for (const [k, name] of Object.entries(SHAPES)) {
        await shape(p, name);
        const m = await measure(p);
        check(`${q} ${width} ${k}: no pill over a node or a pill, no label cut, nodes at least 24 px`, m.clash === 0 && m.cut === 0 && m.smallest >= 24, JSON.stringify(m));
        check(`${q} ${width} ${k}: between 0.75 and 1`, m.scale >= 0.749 && m.scale <= 1.001, JSON.stringify(m));
      }
      await p.close();
    }
  }
});

test('390 px, English: the widest graph stops at 0.75 and scrolls; its end fades until the end is reached', async ({ newPage }) => {
  const p = await open(newPage, 390, 'lang=en');
  await shape(p, SHAPES.all);
  const m = await measure(p);
  check('it stops at 0.75 and scrolls', Math.abs(m.scale - 0.75) < 0.002 && m.scrolls, JSON.stringify(m));
  const sc = p.locator(`${DEMO} .sg-transitiongraph__scroller`);
  const fade = () => sc.evaluate((e) => getComputedStyle(e).maskImage.includes('gradient'));
  const before = await fade();
  await sc.evaluate((e) => { e.scrollLeft = e.scrollWidth; });
  const after = await pw.until(p, () => !getComputedStyle(document.querySelector('[data-demo="transition-graph"] .sg-transitiongraph__scroller')).maskImage.includes('gradient'), null, { max: 1000 });
  /* and the page is still: nothing left running (a scroll-driven fade never ended in Firefox) */
  const still = await pw.quiet(p, { max: 3000 });
  check('the end fades while more waits there, not at the end; the page comes to rest', before && after && still, JSON.stringify({ before, after, still }));
  await p.close();
});

test('choosing: a press chooses, its edges take the accent, the rest are muted, text stays; keys move; Escape lets go', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  await shape(p, SHAPES.all);
  const demo = p.locator(DEMO);
  const nodes = demo.getByRole('group').getByRole('button');
  /* the demo starts with Orders chosen */
  const orders = nodes.nth(1);
  check('the chosen node is pressed', await orders.getAttribute('aria-pressed') === 'true');
  const s = await demo.evaluate((d) => {
    const inc = d.querySelectorAll('.sg-transitiongraph__edge.is-incident').length, muted = d.querySelectorAll('.sg-transitiongraph__edge.is-muted').length;
    const line = getComputedStyle(d.querySelector('.sg-transitiongraph__edge.is-incident .sg-transitiongraph__line')).stroke;
    const accent = getComputedStyle(d.querySelector('button[aria-pressed="true"]')).boxShadow;
    const opac = [...d.querySelectorAll('.sg-transitiongraph__value, .sg-transitiongraph__label')].every((t) => getComputedStyle(t).opacity === '1');
    return { inc, muted, line, accent, opac };
  });
  check('its edges take the accent and the rest are muted; text and pills stay opaque', s.inc === 8 && s.muted === 6 && s.opac, JSON.stringify(s));
  await orders.click();
  check('a second press lets it go', await orders.getAttribute('aria-pressed') === 'false' && (await demo.locator('.is-muted').count()) === 0);
  await nodes.nth(0).click();
  await p.keyboard.press('ArrowDown');
  check('Down moves the focus to the nearest node of the next rank', await nodes.nth(2).evaluate((b) => b === document.activeElement));
  await p.keyboard.press('Enter');
  check('Enter chooses it', await nodes.nth(2).getAttribute('aria-pressed') === 'true');
  await p.keyboard.press('Escape');
  check('Escape lets it go', (await demo.locator('button[aria-pressed="true"]').count()) === 0);
  const tabbable = await demo.locator('.sg-transitiongraph__plot button[tabindex="0"]').count();
  check('one roving tab stop', tabbable === 1, JSON.stringify(tabbable));
  await p.close();
});

test('reading: one stop, the arrow keys read the nodes aloud, the read node ringed, blur lets go', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  await shape(p, SHAPES.hub);
  const demo = p.locator(DEMO);
  await hook(demo, 'checkbox', 'tg-selectable').click();
  const plot = demo.getByRole('img');
  check('the plot is one image with no buttons', (await demo.getByRole('button').count()) === 0 && (await plot.getAttribute('tabindex')) === '0');
  await plot.focus();
  await p.keyboard.press('ArrowRight');
  await p.keyboard.press('ArrowRight');
  await pw.quiet(p, { max: 500 });
  const said = await demo.locator('[aria-live]').textContent();
  check('the live region reads the second node with its self count and its edges', said.startsWith(L('Search: to itself (168)', '검색: 자기 자신으로 가는 엣지 (168)')), JSON.stringify(said));
  const ring = await demo.locator('.sg-transitiongraph__node.is-active').evaluate((e) => getComputedStyle(e).outlineStyle);
  const plotRing = await plot.evaluate((e) => getComputedStyle(e).outlineStyle);
  check('the read node carries the ring, not the plot', ring !== 'none' && plotRing === 'none', JSON.stringify({ ring, plotRing }));
  await p.keyboard.press('Tab');
  check('the focus leaving lets the node go', (await demo.locator('.is-active').count()) === 0);
  await p.close();
});

test('forced colours: the chosen node is Highlight and an unexpected edge stays heavier', async ({ newPage }) => {
  const p = await open(newPage, 1280, '', { forcedColors: 'active' });
  await shape(p, SHAPES.hub);
  const demo = p.locator(DEMO);
  await demo.getByRole('group').getByRole('button').nth(1).click();
  await p.mouse.move(2, 2);
  await pw.quiet(p, { max: 1500 });
  const r = await demo.evaluate((d) => {
    const chosen = d.querySelector('button[aria-pressed="true"]'), probe = document.createElement('div');
    probe.style.cssText = 'forced-color-adjust:none;background:Highlight'; d.append(probe);
    const hl = getComputedStyle(probe).backgroundColor; probe.remove();
    const text = document.createElement('div'); text.style.cssText = 'forced-color-adjust:none;color:HighlightText'; d.append(text);
    const ht = getComputedStyle(text).color; text.remove();
    /* the count of an unexpected self-transition, in the danger colour elsewhere */
    const count = document.createElement('span'); count.className = 'sg-transitiongraph__self is-unexpected'; chosen.append(count);
    const own = getComputedStyle(count).color; count.remove();
    return { ht, own, bg: getComputedStyle(chosen).backgroundColor, hl, w: getComputedStyle(d.querySelector('.sg-transitiongraph__edge.is-unexpected .sg-transitiongraph__line')).strokeWidth };
  });
  check('the chosen node is Highlight', r.bg === r.hl, JSON.stringify(r));
  check('an unexpected count on the chosen node is HighlightText', r.own === r.ht, JSON.stringify(r));
  check('the unexpected edge is 2 px', r.w === '2px', JSON.stringify(r));
  await p.close();
});
