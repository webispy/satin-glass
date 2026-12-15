// Text links (#6) on the docs Typography page ("링크") and in the Getting started prose.
// In the four themes: the link colour is --sg-link-text and reaches 4.5:1 (7:1 in high contrast) on the card it sits
// on; it is underlined at rest (2 px in high contrast); `tone="inherit"` takes the surrounding colour; the external
// link has its arrow, opens in a new tab with rel noopener, and carries the new-tab notice as its description, not in
// its name. Hovering thickens the underline and moves nothing. With forced colours (Chromium) the link is LinkText.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/link.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/link -g 'dark-hc' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read a theme's colours or underline leave Q's theme out)
// covers: foundation, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme it went through); the checks are the suite's own lines, with the same names.
// Each test names its language, as the suite did, whatever E2E_LANG says. The suite had no fixed waits: it waits for
// what it reads. The page errors of every test are checked together at the end of the run (line-reporter.mjs), in
// place of the suite's own "no page errors" lines.
import { test, check, engine, skip, pw } from '../fixtures.mjs';

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1', less its motion and language (each test sets
   its own) and, for a test that names its theme, its theme (`drop`) */
const withQ = (own, drop = []) => { const q = new URLSearchParams(process.env.Q || ''); for (const k of [...drop, 'lang', 'rm', 'motion']) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); return `?${q}`; };
const THEME = ['mode', 'hc'];

const THEMES = [['light', 'mode=light', 4.5], ['dark', 'mode=dark', 4.5], ['light-hc', 'mode=light&hc=1', 7], ['dark-hc', 'mode=dark&hc=1', 7]];
for (const [name, q, min] of THEMES) {
  test(`theme ${name}: colour, underline, tone, the external link, hover`, async ({ newPage }) => {
    const p = await newPage({ viewport: { width: 1280, height: 900 } });
    await p.goto(`${pw.GALLERY}/${withQ(`lang=ko&rm=1&${q}`, THEME)}#/type`);
    const links = p.locator('.docs__page .demo .sg-link');
    await links.first().waitFor();
    /* geometry and wrapping read after the web font is in */
    await p.evaluate(() => document.fonts.ready);
    const r = await links.evaluateAll((as) => {
      const rgb = (c) => { const m = c.match(/[\d.]+/g).map(Number); return c.startsWith('color(') ? m.slice(0, 3).map((x) => x * 255) : m.slice(0, 3); };
      const lum = (c) => { const v = rgb(c).map((x) => x / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
      const ratio = (a, c) => { const [x, y] = [lum(a), lum(c)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      const ground = (e) => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) return c; } return 'rgb(255, 255, 255)'; };
      /* the token itself, resolved to a colour by a probe */
      const probe = document.createElement('span'); probe.style.color = 'var(--sg-link-text)'; as[0].parentElement.appendChild(probe);
      const token = getComputedStyle(probe).color; probe.remove();
      return as.map((a) => {
        const cs = getComputedStyle(a), parent = getComputedStyle(a.parentElement);
        const ids = (a.getAttribute('aria-describedby') ?? '').split(' ').filter(Boolean);
        return { color: cs.color, token, parent: parent.color, ratio: ratio(cs.color, ground(a)), line: cs.textDecorationLine, thick: parseFloat(cs.textDecorationThickness),
          inherit: a.classList.contains('sg-link--inherit'), arrow: !!a.querySelector('svg.sg-link__arrow[aria-hidden="true"]'), target: a.getAttribute('target'), rel: a.getAttribute('rel'),
          description: ids.map((id) => document.getElementById(id)?.textContent).join(' ') };
      });
    });
    const [plain, ext] = r;
    check(`link · ${name}: the link colour, ${plain.ratio.toFixed(2)}:1 on its card (≥ ${min})`, plain.color === plain.token && plain.ratio >= min, JSON.stringify(plain));
    check(`link · ${name}: underlined at rest (${plain.thick}px)`, plain.line.includes('underline') && plain.thick >= (name.endsWith('hc') ? 2 : 1) - 0.01, JSON.stringify(plain));
    check(`link · ${name}: tone="inherit" takes the surrounding colour`, ext.inherit && ext.color === ext.parent, JSON.stringify(ext));
    /* the accessible name (Playwright's computation): the visible text alone, the notice left out. In Chromium the
       browser's own accessibility tree is read as well, for the name and the description */
    const named = await p.getByRole('link', { name: 'Lucide', exact: true }).count();
    if (engine === 'chromium') {
      const cdp = await p.context().newCDPSession(p);
      const { nodes } = await cdp.send('Accessibility.getFullAXTree');
      const node = nodes.find((n) => n.role?.value === 'link' && n.name?.value === 'Lucide');
      const desc = node?.description?.value;
      check(`link · ${name}: the browser's accessibility tree names it "Lucide" and describes it as opening a new tab`, desc === '새 탭 또는 창에서 열림', JSON.stringify({ found: !!node, desc }));
      await cdp.detach();
    }
    check(`link · ${name}: external, new tab — arrow, rel noopener, the notice as a description, not in the name`,
      ext.arrow && ext.target === '_blank' && /\bnoopener\b/.test(ext.rel) && ext.description === '새 탭 또는 창에서 열림' && named === 1, JSON.stringify({ ...ext, named }));
    /* hover thickens the underline and moves nothing */
    const first = links.first();
    await first.scrollIntoViewIfNeeded();
    const before = await first.boundingBox();
    await first.hover();
    const hovered = await first.evaluate((a) => parseFloat(getComputedStyle(a).textDecorationThickness));
    const after = await first.boundingBox();
    check(`link · ${name}: hover thickens the underline in place`, hovered >= 2 - 0.01 && Math.abs(after.x - before.x) < 0.5 && Math.abs(after.y - before.y) < 0.5, `${hovered}px, ${JSON.stringify([before, after])}`);
  });
}

/* the prose links of Getting started are links now, and a link wrapped over two lines keeps its focus ring */
test('Getting started: the prose links, a link over two lines takes focus', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 390, height: 844 } });
  await p.goto(`${pw.REFERENCE}/${withQ('lang=ko&rm=1', THEME)}#/guide/start`);
  const a = p.locator('.docs__page .sg-link').first();
  await a.waitFor();
  check('link · Getting started: the prose links are Links', (await p.locator('.docs__page .sg-link').count()) >= 5);
  await a.evaluate(async (el) => { el.textContent = '아주 긴 이름의 링크가 두 줄로 넘어가는지 보는 문장입니다 한 번 더 길게 늘여 둡니다'; await document.fonts.ready; el.scrollIntoView({ block: 'center' }); });
  await a.focus();
  const mod = engine === 'webkit' ? 'Alt+' : '';
  await p.keyboard.press(`${mod}Shift+Tab`); await p.keyboard.press(`${mod}Tab`);
  const f = await a.evaluate((el) => ({ focused: document.activeElement === el, lines: new Set([...el.getClientRects()].map((r) => Math.round(r.top))).size, outline: getComputedStyle(el).outlineStyle, width: parseFloat(getComputedStyle(el).outlineWidth), underline: parseFloat(getComputedStyle(el).textDecorationThickness) }));
  check('link · 390 px: a link over two lines or more takes keyboard focus with a 2 px outline and a 2 px underline', f.focused && f.lines >= 2 && f.outline === 'solid' && f.width === 2 && f.underline >= 1.99, JSON.stringify(f));
});

test('forced colours: LinkText', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('link · forced colours', `${engine} does not emulate forced colours here`);
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.emulateMedia({ forcedColors: 'active' });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1&mode=light', THEME)}#/type`);
  const a = p.locator('.docs__page .demo .sg-link').first();
  await a.waitFor();
  const c = await a.evaluate((el) => { const s = document.createElement('span'); s.style.color = 'LinkText'; document.body.appendChild(s); const want = getComputedStyle(s).color; s.remove(); return { got: getComputedStyle(el).color, want, line: getComputedStyle(el).textDecorationLine }; });
  check('link · forced colours: LinkText, still underlined', c.got === c.want && c.line.includes('underline'), JSON.stringify(c));
});

/* the underline width follows the nearest theme boundary: a standard theme inside a high-contrast page is 1 px again,
   and a plain .sg-link outside any provider follows the system's high contrast */
test('underline width by the nearest theme', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('link · underline width by the nearest theme', 'the suite read it in Chromium only');
  const q = await newPage({ viewport: { width: 1280, height: 900 } });
  await q.emulateMedia({ contrast: 'more' });
  await q.goto(`${pw.GALLERY}/${withQ('lang=ko&rm=1&mode=light&hc=1', THEME)}#/type`);
  await q.locator('.docs__page .demo .sg-link').first().waitFor();
  const w = await q.evaluate(() => {
    const put = (host) => { const a = document.createElement('a'); a.className = 'sg-link'; a.href = '#/type'; a.textContent = 'x'; host.appendChild(a); return parseFloat(getComputedStyle(a).textDecorationThickness); };
    const island = document.createElement('div'); island.setAttribute('data-sg-theme', 'light'); document.querySelector('.docs__page').appendChild(island);
    return { island: put(island), bare: put(document.body), hc: parseFloat(getComputedStyle(document.querySelector('.docs__page .demo .sg-link')).textDecorationThickness) };
  });
  check('link · underline width by the nearest theme: 2 px in high contrast, 1 px in a standard island, 2 px bare under the system setting', w.hc === 2 && w.island < 1.5 && w.bare === 2, JSON.stringify(w));
});
