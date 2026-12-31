// SequenceChart (#561), in the charts gallery: every label ends above its arrow and inside its row, in a gap of the
// lines it crosses, no head is cut or meets another, and rows are 32 px apart, in all four themes at the gallery's width; at
// 390 px the chart scrolls sideways at full size; the heads stay at the top while the rows scroll under them, and a
// message reached with the keys comes into view below them; choosing presses a whole exchange and its arrows take the
// accent; Escape lets it go; without selectable the plot is one stop, read message by message into the live region, the
// read message ringed; a cut label shows whole in a tooltip, and on a tap; in forced colours the chosen labels are
// Highlight.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/sequencechart.spec.mjs
// components: SequenceChart   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: data, css, tokens
//
// Playwright Test (#60): each block is a test on a page of its own; it reads after the page is still (pw.quiet).
import { test, check, pw, hook, L, withQ } from '../fixtures.mjs';

const DEMO = '[data-demo="sequence-chart"]';
const open = async (newPage, width, own = '', more = {}) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...more });
  await p.goto(`${pw.GALLERY}/${withQ(own)}#/charts`);
  await p.locator(`${DEMO} .sg-sequencechart__item`).first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  await p.locator(DEMO).scrollIntoViewIfNeeded();
  await pw.quiet(p, { max: 3000 });
  return p;
};
/* the drawing's geometry: each label against its arrow and its row, the heads against each other */
const measure = (p) => p.locator(DEMO).evaluate((d) => {
  const sc = d.querySelector('.sg-sequencechart__scroller'), plot = d.querySelector('.sg-sequencechart__plot');
  const items = [...d.querySelectorAll('.sg-sequencechart__item')];
  /* the arrow's own y (getBBox, the path's geometry: Firefox adds the stroke's margin to getBoundingClientRect) */
  const svgTop = d.querySelector('.sg-sequencechart__svg').getBoundingClientRect().top;
  const lines = [...d.querySelectorAll('.sg-sequencechart__line')].map((l) => ({ top: svgTop + l.getBBox().y }));
  let above = Infinity, outside = 0;
  items.forEach((it, i) => {
    const lab = it.querySelector('.sg-sequencechart__label').getBoundingClientRect(), row = it.getBoundingClientRect();
    above = Math.min(above, lines[i].top - lab.bottom);
    if (lab.top < row.top - 0.5 || lab.bottom > row.bottom + 0.5) outside++;
  });
  const tops = items.map((it) => it.getBoundingClientRect().top), steps = tops.slice(1).map((t, i) => +(t - tops[i]).toFixed(1));
  const heads = [...d.querySelectorAll('.sg-sequencechart__head')].map((h) => h.getBoundingClientRect());
  const meet = heads.slice(1).filter((h, i) => h.left < heads[i].right - 0.5).length;
  const cutHeads = [...d.querySelectorAll('.sg-sequencechart__head-label')].filter((s) => s.scrollWidth > s.clientWidth + 0.5).length;
  /* every label's drawn text inside a gap the lifelines and dividers break at, so no line strikes it (#600) */
  const svgBox = d.querySelector('.sg-sequencechart__svg').getBoundingClientRect();
  const holes = [...d.querySelectorAll('.sg-sequencechart__svg mask rect[fill="#000"]')].map((r) => ({ l: svgBox.left + +r.getAttribute('x'), t: svgBox.top + +r.getAttribute('y'), r: svgBox.left + +r.getAttribute('x') + +r.getAttribute('width'), b: svgBox.top + +r.getAttribute('y') + +r.getAttribute('height') }));
  const maskId = d.querySelector('.sg-sequencechart__svg mask')?.id;
  const unmasked = [...d.querySelectorAll('.sg-sequencechart__life, .sg-sequencechart__divider')].filter((l) => l.parentElement.getAttribute('mask') !== `url(#${maskId})`).length;
  const unguarded = items.filter((it) => {
    const g = it.querySelector('.sg-sequencechart__label'), range = document.createRange(); range.selectNodeContents(g);
    /* what shows: the text, clipped to its label where an ellipsis cuts it */
    const r = range.getBoundingClientRect(), box = g.getBoundingClientRect();
    const t = { left: Math.max(r.left, box.left), right: Math.min(r.right, box.right), top: r.top, bottom: r.bottom };
    return !holes.some((h) => h.l <= t.left + 0.5 && h.r >= t.right - 0.5 && h.t <= t.top + 1.5 && h.b >= t.bottom - 1.5);
  }).length;
  return { unguarded, unmasked, holes: holes.length, n: items.length, above: +above.toFixed(2), outside, steps: [...new Set(steps)], meet, cutHeads, plotW: Math.round(plot.getBoundingClientRect().width), scW: sc.clientWidth, scrollsX: sc.scrollWidth > sc.clientWidth + 1 };
});

test('every label above its arrow, heads clear and whole, rows 32 px apart, in all four themes; 390 px scrolls at full size', async ({ newPage }) => {
  let full = 0;
  for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
    const p = await open(newPage, 1280, q);
    const m = await measure(p);
    check(`${q}: each label ends 4 px or more above its arrow, inside its row; rows 32 px apart`, m.above >= 4 && m.outside === 0 && m.steps.length === 1 && m.steps[0] === 32, JSON.stringify(m));
    check(`${q}: no head cut or meeting another; no sideways scroll at the gallery's width`, m.meet === 0 && m.cutHeads === 0 && !m.scrollsX, JSON.stringify(m));
    check(`${q}: every label's text inside a gap in the lifelines and dividers`, m.unguarded === 0 && m.unmasked === 0 && m.holes === m.n, JSON.stringify(m));
    if (q === 'mode=light') full = m.plotW;
    await p.close();
  }
  const p = await open(newPage, 390, 'mode=light&lang=en');
  const m = await measure(p);
  /* narrower than its own width: the drawing keeps it and scrolls (it spreads only into room it has) */
  check('390 px: it scrolls sideways at full size, no head meeting another', m.scrollsX && m.plotW <= full && m.plotW > m.scW && m.meet === 0 && m.above >= 4, JSON.stringify({ ...m, full }));
  await p.close();
});

test('the heads stay at the top while the rows scroll; a message reached with the keys comes into view below them', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  const demo = p.locator(DEMO);
  const sc = demo.locator('.sg-sequencechart__scroller');
  await sc.evaluate((e) => { e.scrollTop = 200; });
  await pw.quiet(p, { max: 1000 });
  const stuck = await demo.evaluate((d) => {
    const s = d.querySelector('.sg-sequencechart__scroller').getBoundingClientRect(), h = d.querySelector('.sg-sequencechart__heads').getBoundingClientRect();
    return { gap: +(h.top - s.top).toFixed(2), scrolled: d.querySelector('.sg-sequencechart__scroller').scrollTop };
  });
  check('scrolled 200 px, the heads are at the scroller\'s top', Math.abs(stuck.gap) < 0.6 && stuck.scrolled > 100, JSON.stringify(stuck));
  /* back to the top, then End with the keys: the last message is in view, clear of the heads */
  await sc.evaluate((e) => { e.scrollTop = 0; });
  const buttons = demo.getByRole('group').getByRole('button');
  await buttons.first().focus();
  await p.keyboard.press('End');
  await pw.quiet(p, { max: 1500 });
  const seen = await demo.evaluate((d) => {
    const s = d.querySelector('.sg-sequencechart__scroller').getBoundingClientRect(), h = d.querySelector('.sg-sequencechart__heads').getBoundingClientRect();
    const f = document.activeElement.getBoundingClientRect();
    return { focusTop: f.top, focusBottom: f.bottom, headBottom: h.bottom, scBottom: s.bottom, last: document.activeElement === [...d.querySelectorAll('.sg-sequencechart__item')].at(-1) };
  });
  check('End focuses the last message, in view below the heads', seen.last && seen.focusTop >= seen.headBottom - 0.5 && seen.focusBottom <= seen.scBottom + 0.5, JSON.stringify(seen));
  await p.close();
});

test('choosing presses a whole exchange, its arrows take the accent; the keys move; Escape lets it go', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  const demo = p.locator(DEMO);
  const buttons = demo.getByRole('group').getByRole('button');
  const pressed = () => demo.evaluate((d) => [...d.querySelectorAll('.sg-sequencechart__item')].map((b) => b.getAttribute('aria-pressed') === 'true'));
  /* the demo starts with the second search chosen: its four legs */
  check('the demo\'s exchange is pressed, four messages', (await pressed()).filter(Boolean).length === 4, JSON.stringify(await pressed()));
  await buttons.first().click();
  await p.mouse.move(0, 0);
  await pw.quiet(p, { max: 1500 });
  const s = await demo.evaluate((d) => {
    const accent = getComputedStyle(d).getPropertyValue('--sg-accent').trim();
    const probe = document.createElement('div'); probe.style.color = accent; d.appendChild(probe); const want = getComputedStyle(probe).color; probe.remove();
    const g = [...d.querySelectorAll('.sg-sequencechart__msg')];
    return { want, first: getComputedStyle(g[0].querySelector('.sg-sequencechart__line')).stroke, other: getComputedStyle(g[2].querySelector('.sg-sequencechart__line')).stroke, chosen: g.filter((x) => x.classList.contains('is-chosen')).length };
  });
  check('a press chooses its exchange (two messages), whose arrows take the accent; the others do not', s.chosen === 2 && s.first === s.want && s.other !== s.want, JSON.stringify(s));
  await p.keyboard.press('ArrowDown');
  const second = await demo.evaluate((d) => document.activeElement === d.querySelectorAll('.sg-sequencechart__item')[1]);
  await p.keyboard.press('Escape');
  await pw.quiet(p, { max: 1000 });
  check('ArrowDown moves the focus; Escape lets the choice go', second && (await pressed()).every((x) => !x), JSON.stringify({ second, pressed: await pressed() }));
  await p.close();
});

test('without selectable: one stop, read message by message into the live region, the read message ringed', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  const demo = p.locator(DEMO);
  await hook(demo, 'checkbox', 'seq-selectable').click();
  await pw.quiet(p, { max: 1500 });
  const plot = demo.getByRole('img', { name: L('Requests in one turn', '한 턴의 요청'), exact: true });
  check('the plot is one image, no buttons', await plot.count() === 1 && await demo.locator('.sg-sequencechart__plot button').count() === 0);
  await plot.focus();
  await p.keyboard.press('ArrowDown');
  await pw.quiet(p, { max: 1000 });
  const r = await demo.evaluate((d) => {
    const act = d.querySelector('.sg-sequencechart__item.is-active');
    return { live: d.querySelector('[aria-live]').textContent, ring: act ? getComputedStyle(act).outlineStyle : null, first: act === d.querySelector('.sg-sequencechart__item') };
  });
  check('ArrowDown reads the first message and rings it', r.first && r.ring !== 'none' && r.live.startsWith('POST /v1/messages'), JSON.stringify(r));
  await p.close();
});

test('a label longer than its arrow is shown whole, centred on it (#609 R-118)', async ({ newPage }) => {
  for (const w of [1280, 390]) {
    const p = await open(newPage, w);
    const r = await p.locator(DEMO).evaluate((d) => {
      const plot = d.querySelector('.sg-sequencechart__plot').getBoundingClientRect(), lines = [...d.querySelectorAll('.sg-sequencechart__line')];
      return [...d.querySelectorAll('.sg-sequencechart__label')].map((l, i) => {
        const b = l.getBoundingClientRect(), a = lines[i].getBoundingClientRect();
        return { text: l.textContent, cut: l.scrollWidth > l.clientWidth, over: b.width - a.width, off: (b.left + b.right - a.left - a.right) / 2, inside: b.left >= plot.left + 7 && b.right <= plot.right - 7 };
      });
    });
    check(`${w} px: no label cut, one longer than its arrow, each centred on it within an arrowhead and inside the drawing`, r.length > 6 && r.every((x) => !x.cut && x.inside && Math.abs(x.off) <= 8) && r.some((x) => x.over > 10), JSON.stringify(r.filter((x) => x.cut || !x.inside || Math.abs(x.off) > 8)));
    await p.close();
  }
});

/* the demo's labels all fit: held to 113 px here, as a label longer than the drawing is cut */
const cutLabels = (p) => p.addStyleTag({ content: '.sg-sequencechart__label { max-width: 113px !important; }' });
test('a cut label shows whole in a tooltip, under the pointer and on keyboard focus', async ({ newPage }) => {
  const p = await open(newPage, 1280);
  await cutLabels(p);
  const demo = p.locator(DEMO);
  const cut = demo.locator('.sg-sequencechart__item').nth(2);
  await cut.hover();
  const tip = p.locator('.sg-sequencechart__tip');
  await tip.waitFor({ timeout: 2000 }).catch(() => {});
  const hovered = await tip.textContent().catch(() => null);
  await p.mouse.move(0, 0);
  await tip.waitFor({ state: 'detached', timeout: 2000 }).catch(() => {});
  await demo.getByRole('group').getByRole('button').first().focus();
  await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
  await tip.waitFor({ timeout: 1000 }).catch(() => {});
  const focused = await tip.textContent().catch(() => null);
  check('the third message (cut) shows its whole label, hovered and focused', hovered === 'GET /search?q=running+shoes' && focused === 'GET /search?q=running+shoes', JSON.stringify({ hovered, focused }));
  await p.close();
});

test('a finger: a tap shows a cut label whole and still chooses; a tap elsewhere puts it away', async ({ newPage }) => {
  const p = await open(newPage, 1280, '', { hasTouch: true });
  await cutLabels(p);
  const demo = p.locator(DEMO);
  const tip = p.locator('.sg-sequencechart__tip');
  await demo.locator('.sg-sequencechart__item').nth(2).tap();
  await tip.waitFor({ timeout: 1500 }).catch(() => {});
  const shown = await tip.textContent().catch(() => null);
  const pressed = await demo.locator('.sg-sequencechart__item').nth(2).getAttribute('aria-pressed');
  await p.locator('h1').first().tap();
  await tip.waitFor({ state: 'detached', timeout: 1500 }).catch(() => {});
  check('a tap shows the whole label and chooses; a tap elsewhere hides it', shown === 'GET /search?q=running+shoes' && pressed === 'true' && await tip.count() === 0, JSON.stringify({ shown, pressed }));
  await p.close();
});

test('forced colours: the chosen labels and arrows are Highlight, under a brand colour too', async ({ newPage }) => {
  const p = await open(newPage, 1280, '', { forcedColors: 'active' });
  const r = await p.locator(DEMO).evaluate((d) => {
    d.style.setProperty('--sg-accent-mark', 'rgb(1, 2, 3)');
    const line = d.querySelector('.sg-sequencechart__msg.is-chosen .sg-sequencechart__line');
    const lab = d.querySelector('.sg-sequencechart__item.is-chosen .sg-sequencechart__label');
    const probe = document.createElement('div'); probe.style.background = 'Highlight'; probe.style.forcedColorAdjust = 'none'; d.appendChild(probe); const want = getComputedStyle(probe).backgroundColor; probe.remove();
    return { got: lab ? getComputedStyle(lab).backgroundColor : null, line: line ? getComputedStyle(line).stroke : null, want };
  });
  check('a chosen label sits on Highlight', r.got === r.want, JSON.stringify(r));
  check('a chosen message\'s arrow is Highlight', r.line === r.want, JSON.stringify(r));
  await p.close();
});
