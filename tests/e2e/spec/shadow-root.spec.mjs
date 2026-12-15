// Inside an open shadow root (#460 M1), on the lab page's "Inside a shadow root" demo (the stylesheet in the shadow
// root and in the document, a ThemeProvider inside given the page's theme): the components are styled as on the page;
// arrows move within manual Tabs and a ChoiceList; a Menu and a Dialog open in the document's <body>, styled and in the
// theme, and Escape gives the focus back to the button that opened them (the control itself, not the shadow host); a
// second press on the menu's button closes it, and a press outside does too; Tab stays in the dialog; a submit commits
// the number being typed; a SpanChart keeps its focused bar as its lanes are reversed, and a bar taken out by a button
// outside leaves the focus there. In all four themes for the styles, in both languages for the words.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/shadow-root.spec.mjs; or by hand against a served docs build:
//   BROWSER=firefox npx playwright test --config tests/e2e/playwright.config.mjs spec/shadow-root -g 'mode=dark&hc=1'
//   (Q for settings: Q='?rm=1' and the like; every test names its language, and the theme tests their theme, as the
//   suite did; every test compares paint inside and outside the shadow root, so Q's theme, contrast and reduced
//   transparency are left out, as are its motion and language)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: Tabs, ChoiceList, Menu, MenuItem, Dialog, NumberField, Button, ThemeProvider, SpanChart   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each language's walk through the demo
// is a test on a page of its own (its steps go on from what the step before left, as in the suite), and each theme's
// comparison is a test. The checks are the suite's own lines, with the same names. The browser is launched as the
// suite launched it: Firefox told to allow the docs' port (network.security.ports.banned.override), as one in
// Firefox's banned list is otherwise refused. One fixed wait went: the 200 ms after the area inside the shadow root
// was scrolled under an open menu is now a wait for the menu to have moved after its button, or closed (3 s at most),
// then for the page to be still. The page errors of every test are checked together at the end of the run
// (line-reporter.mjs), in place of the suite's own "no page errors" line.
import { test as base, check, withQ, engine, launch, pw } from '../fixtures.mjs';

const PAINT = ['mode', 'hc', 'rt'];
/* the browser as the suite launched it: Firefox allows the docs' port, whatever it is */
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
});
const W = {
  ko: { menu: '메뉴', dialog: '대화상자', close: '닫기', submit: '제출', toggle: '메뉴 토글', panel: '패널 3', sent: (n) => `제출됨: ${n}`, reverse: '레인 순서 뒤집기', main: '메인' },
  en: { menu: 'Menu', dialog: 'Dialog', close: 'Close', submit: 'Submit', toggle: 'Toggle menu', panel: 'Panel 3', sent: (n) => `Submitted: ${n}`, reverse: 'Reverse the lanes', main: 'Main' },
};
const open = async (newPage, q) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ(q, PAINT)}#/lab`);
  const demo = p.locator('[data-lab="shadow-root"]');
  await demo.waitFor();
  await demo.scrollIntoViewIfNeeded();
  await p.locator('[data-lab="shadow-root"] [role="tab"]').first().waitFor();
  await pw.quiet(p, { max: 3000 });
  return p;
};
/* the focused element inside the demo's shadow root (null when the focus is not in it) */
const inner = (p) => p.evaluate(() => { const a = document.querySelector('[data-lab="shadow-root"]').shadowRoot.activeElement; return a ? (a.getAttribute('aria-label') || a.textContent).trim() : null; });
const menuShown = (p) => p.evaluate(() => { const m = document.querySelector('body > .sg-portal [role="menu"]'); return !!m && !m.closest('[inert]') && !m.hasAttribute('inert'); });
const settle = (p) => pw.quiet(p, { max: 3000 });

for (const lang of ['ko', 'en']) test(`${lang}: keys, overlays and focus return, forms, the span chart`, async ({ newPage }) => {
  const w = W[lang], p = await open(newPage, `lang=${lang}`);
  const S = p.locator('[data-lab="shadow-root"]');
  /* styled as on the page: a tinted button inside against the one in the lab's own "rapid presses" demo */
  const look = (loc) => loc.evaluate((e) => { const c = getComputedStyle(e); return [c.fontFamily, c.borderRadius, c.backgroundColor, c.paddingInline, c.height].join(' | '); });
  const mine = await look(S.getByRole('button', { name: w.menu, exact: true })), page = await look(p.locator('[data-lab="spam"]').getByRole('button', { name: w.toggle }));
  check(`${lang}: a button inside looks as one outside`, mine === page, `${mine} vs ${page}`);

  const tabs = S.getByRole('tab');
  await tabs.first().focus();
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  const at = await inner(p);
  await p.keyboard.press('Enter'); await settle(p);
  check(`${lang}: manual Tabs: → → moves to the third tab, Enter selects it`, at === (await tabs.nth(2).textContent()).trim() && (await tabs.nth(2).getAttribute('aria-selected')) === 'true', `focus ${at}`);

  const rows = S.locator('[data-sg-choice]');
  await rows.first().focus(); await p.keyboard.press('ArrowDown'); await settle(p);
  check(`${lang}: ChoiceList: ↓ moves the focus and the choice`, (await rows.nth(1).getAttribute('aria-checked')) === 'true' && (await inner(p)) === (await rows.nth(1).textContent()).trim());

  const mb = S.getByRole('button', { name: w.menu, exact: true });
  await mb.click(); await settle(p);
  check(`${lang}: the menu opens in <body>`, await menuShown(p));
  await p.keyboard.press('Escape'); await settle(p);
  check(`${lang}: Escape closes the menu and gives the focus back to its button`, !(await menuShown(p)) && (await inner(p)) === w.menu, `focus ${await inner(p)}`);
  await mb.click(); await settle(p);
  await mb.click(); await settle(p);
  check(`${lang}: a second press on its button closes the menu`, !(await menuShown(p)));
  await mb.click(); await settle(p);
  await S.getByText(w.panel, { exact: true }).click(); await settle(p);
  check(`${lang}: a press outside it, on the panel beside its button in the same shadow root, closes the menu`, !(await menuShown(p)));

  await S.getByRole('button', { name: w.dialog, exact: true }).click(); await settle(p);
  const dlg = p.locator('body > .sg-portal [role="dialog"]');
  check(`${lang}: the dialog opens in <body>`, await dlg.isVisible());
  const stops = [];
  for (let i = 0; i < 3; i++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const a = document.activeElement; return a?.closest('[role="dialog"]') ? (a.textContent || a.getAttribute('aria-label') || a.tagName).trim() : `outside: ${a?.tagName}`; })); }
  check(`${lang}: Tab stays in the dialog, on its Close button`, stops.every((x) => x === w.close), stops.join(','));
  /* custom elements put into it: a host that hands the focus on (delegatesFocus), a slotted control, two radio
     groups of one name in two shadow roots, each a stop, and a host with tabindex="-1", whose controls are none.
     Tab and Shift+Tab visit them in the order the browser would, round the dialog both ways */
  await p.evaluate(() => {
    const d = document.querySelector('body > .sg-portal [role="dialog"]'), box = document.createElement('div');
    box.dataset.lab = 'shadow-injected';
    const h1 = document.createElement('div'); h1.tabIndex = 0;
    h1.attachShadow({ mode: 'open', delegatesFocus: true }).innerHTML = '<button>d1</button><button>d2</button>';
    const h2 = document.createElement('div'); h2.innerHTML = '<button>l</button>';
    h2.attachShadow({ mode: 'open' }).innerHTML = '<button>s1</button><slot></slot><input type="radio" name="choice" aria-label="p1"><input type="radio" name="choice" aria-label="p2">';
    const h3 = document.createElement('div');
    h3.attachShadow({ mode: 'open' }).innerHTML = '<input type="radio" name="choice" aria-label="q1"><input type="radio" name="choice" aria-label="q2">';
    /* a host taken out of the order: its controls with it */
    const h4 = document.createElement('div'); h4.tabIndex = -1;
    h4.attachShadow({ mode: 'open' }).innerHTML = '<button>skipped</button>';
    box.append(h1, h2, h3, h4); d.prepend(box);
  });
  const where = () => p.evaluate(() => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return (a?.getAttribute('aria-label') || a?.textContent || a?.tagName || '').trim(); });
  const fwd = [], bwd = [];
  for (let i = 0; i < 7; i++) { await p.keyboard.press('Tab'); fwd.push(await where()); }
  for (let i = 0; i < 7; i++) { await p.keyboard.press('Shift+Tab'); bwd.push(await where()); }
  const order = ['d1', 'd2', 's1', 'l', 'p1', 'q1', w.close];
  check(`${lang}: Tab visits custom elements' controls in order, one stop per radio group in each root, and wraps`, fwd.join() === order.join(), fwd.join(','));
  check(`${lang}: Shift+Tab visits them in reverse, and wraps`, bwd.join() === [...order.slice(0, -1).reverse(), w.close].join(), bwd.join(','));
  await p.evaluate(() => document.querySelector('[data-lab="shadow-injected"]')?.remove());
  await p.keyboard.press('Escape'); await settle(p);
  check(`${lang}: Escape closes the dialog and gives the focus back to its button`, (await dlg.count()) === 0 && (await inner(p)) === w.dialog, `focus ${await inner(p)}`);

  const num = S.getByRole('spinbutton');
  await num.click(); await num.fill('7');
  /* submitted from the field, still focused (a click on Submit would commit it on blur anyway) */
  await num.evaluate((e) => e.form.requestSubmit()); await settle(p);
  check(`${lang}: a submit from the field commits the number being typed`, (await S.locator('[data-lab="shadow-sent"]').textContent()).trim() === w.sent(7));
  await num.fill('9'); await num.evaluate((e) => e.form.reset()); await settle(p);
  check(`${lang}: a reset puts the field back to its default`, (await num.inputValue()) === '1', await num.inputValue());

  /* SpanChart: the lanes reversed under a focused bar (by a button that takes no focus): the focus, the tab stop and
     the ring stay on that bar, and the keys go on from it */
  const spans = S.locator('[data-lab="shadow-spans"]'), search = `Search, ${w.main}`, plan = `Plan, ${w.main}`;
  const spanState = () => p.evaluate(() => { const r = document.querySelector('[data-lab="shadow-root"]').shadowRoot, c = r.querySelector('[data-lab="shadow-spans"]');
    return { stops: [...c.querySelectorAll('button.sg-spanchart__hit[tabindex="0"]')].map((b) => b.getAttribute('aria-label')), ring: !!c.querySelector('.sg-spanchart__focus'), page: document.activeElement?.getAttribute('data-lab') ?? document.activeElement?.tagName }; });
  await spans.locator(`button.sg-spanchart__hit[aria-label="${plan}"]`).focus();
  await p.keyboard.press('ArrowRight'); await settle(p);
  const before = await inner(p);
  await spans.getByRole('button', { name: w.reverse }).click(); await settle(p);
  const after = await inner(p), st = await spanState();
  check(`${lang}: SpanChart: the lanes reversed keep the focus, the tab stop and the ring on the focused bar`, before === search && after === search && st.stops.join() === search && st.ring, `focus ${before} → ${after}, ${JSON.stringify(st)}`);
  /* the ring round Search's mark where it is drawn now: its centre line 3 px out on every side (as spec/spanchart.spec.mjs) */
  const sides = await p.evaluate(() => {
    const c = document.querySelector('[data-lab="shadow-root"]').shadowRoot.querySelector('[data-lab="shadow-spans"]');
    const box = (el) => { const bb = el.getBBox(), m = el.getScreenCTM(), pts = [[bb.x, bb.y], [bb.x + bb.width, bb.y + bb.height]].map(([x, y]) => new DOMPoint(x, y).matrixTransform(m)); return { left: Math.min(pts[0].x, pts[1].x), right: Math.max(pts[0].x, pts[1].x), top: Math.min(pts[0].y, pts[1].y), bottom: Math.max(pts[0].y, pts[1].y) }; };
    const ring = c.querySelector('.sg-spanchart__focus'), body = c.querySelector('g[data-sid="search"] [data-part="body"]');
    if (!ring || !body) return null;
    const r = box(ring), b = box(body);
    return [b.left - r.left, r.right - b.right, b.top - r.top, r.bottom - b.bottom];
  });
  check(`${lang}: SpanChart: after the reversal the ring sits round Search's mark`, !!sides && sides.every((d) => d >= 2.5 && d <= 4), JSON.stringify(sides?.map((d) => +d.toFixed(2))));
  await p.keyboard.press('ArrowLeft'); await settle(p);
  check(`${lang}: SpanChart: the keys go on from it`, (await inner(p)) === plan, `focus ${await inner(p)}`);
  /* the focus taken away by the user, then the chart changed (by the button that takes no focus): it is not pulled
     back. A press on the page's background first, then Tab out of the chart */
  const reverse = spans.getByRole('button', { name: w.reverse });
  /* a blank spot: the shadow root's top right corner, beside the tabs */
  const hb = await p.locator('[data-lab="shadow-root"]').boundingBox();
  await p.mouse.click(hb.x + hb.width - 4, hb.y + 4); await settle(p);
  const bgFocus = await p.evaluate(() => document.activeElement?.tagName);
  await reverse.click(); await settle(p);
  const bgAfter = await spanState();
  check(`${lang}: SpanChart: a press on the background, then a chart change: the focus is not pulled back, no ring`, (await inner(p)) === null && bgAfter.page === bgFocus && !bgAfter.ring, `focus was ${bgFocus}, now inside ${await inner(p)}, ${JSON.stringify(bgAfter)}`);
  await spans.locator(`button.sg-spanchart__hit[aria-label="${plan}"]`).focus(); await p.keyboard.press('ArrowRight'); await settle(p);
  await p.keyboard.press('Tab'); await settle(p);
  const tabbed = [await inner(p), await p.evaluate(() => document.activeElement?.getAttribute('data-lab') ?? document.activeElement?.tagName)];
  await reverse.click(); await settle(p);
  const tabAfter = [await inner(p), await p.evaluate(() => document.activeElement?.getAttribute('data-lab') ?? document.activeElement?.tagName)];
  check(`${lang}: SpanChart: Tab out, then a chart change: the focus stays where Tab put it`, JSON.stringify(tabbed) === JSON.stringify(tabAfter) && !(tabAfter[0] ?? '').includes(w.main) && !(tabAfter[0] ?? '').includes('sub-1'), `${JSON.stringify(tabbed)} → ${JSON.stringify(tabAfter)}`);
  await spans.locator(`button.sg-spanchart__hit[aria-label="${plan}"]`).focus(); await settle(p);
  /* a bar taken out by a button outside the shadow root, the focus moved there (by focus and Enter: WebKit on macOS
     gives a pressed button no focus): the focus stays on that button */
  await p.keyboard.press('ArrowRight'); await settle(p);
  await p.locator('[data-lab="shadow-drop"]').focus(); await p.keyboard.press('Enter'); await settle(p);
  const out = await spanState();
  check(`${lang}: SpanChart: a bar taken out from outside leaves the focus outside, and no ring`, (await inner(p)) === null && out.page === 'shadow-drop' && !out.ring && (await spans.locator(`button.sg-spanchart__hit[aria-label="${search}"]`).count()) === 0, `inside ${await inner(p)}, ${JSON.stringify(out)}`);
  if (lang === 'en') {
    /* an anchor in an area that scrolls inside the shadow root: the menu follows it */
    await p.evaluate(() => { const s = document.querySelector('[data-lab="shadow-root"]').shadowRoot.querySelector('.sg-stack'); s.style.maxHeight = '180px'; s.style.overflow = 'auto'; });
    await mb.scrollIntoViewIfNeeded(); await mb.click(); await settle(p);
    const gap = () => p.evaluate(() => { const b = document.querySelector('[data-lab="shadow-root"]').shadowRoot.querySelector('[aria-haspopup="menu"]').getBoundingClientRect(), mm = document.querySelector('body > .sg-portal [role="menu"]'), m = mm ? mm.getBoundingClientRect() : { top: NaN, left: NaN }; return [m.top - b.bottom, m.left - b.left, b.top]; });
    const g0 = await gap();
    const top0 = await p.evaluate(() => document.querySelector('body > .sg-portal [role="menu"]')?.getBoundingClientRect().top ?? NaN);
    await p.evaluate(() => { document.querySelector('[data-lab="shadow-root"]').shadowRoot.querySelector('.sg-stack').scrollTop += 24; });
    /* the menu moved after its button (or closed), where the suite waited 200 ms: 3 s at most, then still */
    await pw.until(p, (t) => { const m = document.querySelector('body > .sg-portal [role="menu"]'); return !m || Math.abs(m.getBoundingClientRect().top - t) > 1; }, top0, { max: 3000 }); await settle(p);
    const g1 = await gap(), shown = await menuShown(p);
    /* the button still wholly inside the area: the menu stays open, at the same gap */
    const inside = await p.evaluate(() => { const r = document.querySelector('[data-lab="shadow-root"]').shadowRoot, s = r.querySelector('.sg-stack').getBoundingClientRect(), b = r.querySelector('[aria-haspopup="menu"]').getBoundingClientRect(); return b.top >= s.top && b.bottom <= s.bottom; });
    check('en: the menu follows its button as the area inside the shadow root scrolls', inside && shown && Math.abs(g1[2] - g0[2]) > 10 && Math.abs(g1[0] - g0[0]) < 1 && Math.abs(g1[1] - g0[1]) < 1, `button moved ${(g1[2] - g0[2]).toFixed(1)} px, inside ${inside}; gap before ${g0.slice(0, 2).map((v) => v.toFixed(1))}, after ${shown ? g1.slice(0, 2).map((v) => v.toFixed(1)) : 'closed'}`);
    if (shown) await p.keyboard.press('Escape');
  }
});

/* the overlays follow the page's theme: a menu opened from inside against the lab's own, in each theme */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`${q}: the menu and a button take the page's theme`, async ({ newPage }) => {
  const p = await open(newPage, `lang=en&${q}`);
  const panel = () => p.evaluate(() => { const m = document.querySelector('body > .sg-portal [role="menu"]'); const c = getComputedStyle(m); return [c.backgroundColor, c.color, c.borderRadius, c.boxShadow].join(' | '); });
  await p.locator('[data-lab="shadow-root"]').getByRole('button', { name: 'Menu', exact: true }).click(); await settle(p);
  const mine = await panel();
  await p.keyboard.press('Escape'); await settle(p);
  await p.locator('[data-lab="spam"]').getByRole('button', { name: 'Toggle menu' }).click(); await settle(p);
  const page = await panel();
  check(`${q}: the menu opened from inside looks as the page's own`, mine === page, `${mine} vs ${page}`);
  const btn = (loc) => loc.evaluate((e) => { const c = getComputedStyle(e); return [c.color, c.backgroundColor, c.boxShadow].join(' | '); });
  const a = await btn(p.locator('[data-lab="shadow-root"]').getByRole('button', { name: 'Dialog', exact: true })), o = await btn(p.locator('[data-lab="spam"]').getByRole('button', { name: 'Dialog', exact: true }));
  check(`${q}: a button inside takes the theme as one outside`, a === o, `${a} vs ${o}`);
});
