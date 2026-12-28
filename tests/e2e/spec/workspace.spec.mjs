// The agent workspace example (#30): the sidebar beside the split view while the split view keeps its breakpoint's
// width, in a drawer below that; the inspector beside the conversation down to the split view's breakpoint, a sheet
// below it, crossing both ways with the focus carried along; each conversation with its own messages, and an
// inspector with nothing to show in one without a run; the inspector's tab kept as it moves into its sheet; the run's
// last step asks in the conversation, the status bar says so, and the answer becomes the reader's message with the
// focus on the composer (said in a toast too when it arrives under the drawer); a draft per conversation; the composer
// floating over the list's bottom (ComposerDock) when chosen; the log filling the inspector before it scrolls; the
// panes attached or as rounded panels, the breakpoints at the same widths; full screen on a phone: the window filled, the page
// behind inert and still, and back where it was afterwards; at phone width, in both languages, nothing scrolls
// sideways and no status text is cut off.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/workspace.spec.mjs; or by hand against a served docs build:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/workspace -g 'the run' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did: the
//   docs' default motion, Korean or English)
// covers: data, controls, overlays, feedback, navigation
// components: Sidebar, SidebarItem, SplitView, StatusBar, StatusItem, Drawer, MessageList, TaskList, TaskItem, Tabs, Composer, ComposerDock, SegmentedControl   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each language at phone width); the checks are the suite's own lines, with the same
// names. Each test names its language, as the suite did, whatever E2E_LANG says. The browser is launched as the suite
// launched it (in Firefox, the docs' port let through), one per worker. Fixed waits replaced: after opening (300 ms),
// a change of the workspace's width (400 ms), a click, a key, a sheet or drawer opening or closing, the inspector
// hidden or shown, the layout chosen and full screen entered or left (200 to 800 ms), until the page is still
// (pw.quiet: no animation, write or scroll for two frames, 3 s at most; the run's tick, every 1.4 s, lets it be);
// after the drawer closes on widening (400 ms more), until the focus is in the sidebar, and after a new conversation,
// until a timer has put the focus in the composer (3 s at most each). Kept: 4.5 s
// after the answer, three of the run's ticks, in which nothing may move: the wait is what is checked. The page errors
// of every test are checked together at the end of the run (line-reporter.mjs).
import { test as base, check, withQ, engine, launch, pw, hook } from '../fixtures.mjs';
import { words } from '../words.mjs';

/* the browser as the suite launched it: in Firefox the docs' port let through, whatever port run.mjs serves on */
const test = base.extend({
  browser: [async ({}, use) => {
    const b = await launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
    await use(b);
    await b.close();
  }, { scope: 'worker', timeout: 0 }],
});

const WS = '[data-demo="workspace"]';
/* a conversation's row, by the id the workspace gives it (data-conversation), in the sidebar or the drawer */
const row = (scope, id) => scope.getByRole('button').and(scope.locator(`[data-conversation="${id}"]`));
/* the sidebar's drawer (portalled), by its panel's class; the inspector's sheet (portalled), by what it holds */
const drawerOf = (p) => p.getByRole('dialog').and(p.locator('.ws__drawer-panel'));
const sheetOf = (p) => p.getByRole('dialog').filter({ has: p.locator('.ws__inspector') });
/* the inspector's tabs (data-case="plan", "log"), each by its hook within the hooked Tabs */
const tabOf = (p, which) => hook(p.locator(`${WS} [data-case="inspector"]`), 'tab', which);
/* until the page is still (pw.quiet, 3 s at most) */
const settle = (p) => pw.quiet(p);
const open = async (newPage, q = 'lang=ko', viewport = { width: 1600, height: 1000 }) => {
  const p = await newPage({ viewport });
  await p.goto(`${pw.GALLERY}/${withQ(q)}#/workspace`);
  await p.locator(WS).waitFor();
  await p.locator(WS).scrollIntoViewIfNeeded();
  await settle(p);
  return p;
};
const state = (p) => p.locator(WS).evaluate((el) => {
  const s = el.querySelector('.sg-splitview');
  return { sidebar: !!el.querySelector('.ws__sidebar'), split: Math.round(s.getBoundingClientRect().width), narrow: s.hasAttribute('data-narrow'),
    opener: !!el.querySelector('.ws__bar [aria-haspopup="dialog"][data-case="conversations"]'), focus: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim().slice(0, 20) };
});
const width = async (p, w) => { await p.locator(WS).evaluate((el, w) => { el.style.width = `${w}px`; }, w); await settle(p); };

/* ---- the breakpoints, both ways: the sidebar leaves first, then the inspector becomes a sheet */
test('the breakpoints, both ways, the focus carried across', async ({ newPage }) => {
  const p = await open(newPage);
  const seen = [];
  for (const w of [1000, 888, 887, 640, 639, 640, 887, 888, 1000]) { await width(p, w); seen.push([w, await state(p)]); }
  const at = (w, i) => seen.filter(([x]) => x === w)[i][1];
  check('at 888 px the sidebar sits beside a split view of exactly 640 px, the inspector beside the conversation', at(888, 0).sidebar && at(888, 0).split === 640 && !at(888, 0).narrow, JSON.stringify(at(888, 0)));
  check('at 887 px the sidebar is in its drawer, behind a button in the app bar; the inspector still beside', !at(887, 0).sidebar && at(887, 0).opener && !at(887, 0).narrow, JSON.stringify(at(887, 0)));
  check('at 639 px the inspector is a sheet', at(639, 0).narrow && !at(640, 0).narrow, JSON.stringify([at(640, 0), at(639, 0)]));
  check('widening again restores each in turn', !at(640, 1).narrow && !at(887, 1).sidebar && at(888, 1).sidebar && at(1000, 1).sidebar, seen.map(([w, s]) => `${w}:${+s.sidebar}${+s.narrow}`).join(' '));

  /* the sidebar leaving takes nothing from the inspector: a focused tab keeps the focus as the split view never goes
     narrow on the way (it did for a frame before the sidebar left: the focus moved to the conversation) */
  await width(p, 889);
  await tabOf(p, 'log').focus();
  await width(p, 887);
  const kept = await p.evaluate(() => ({ role: document.activeElement?.getAttribute('role'), case: document.activeElement?.dataset.case }));
  check('crossing the sidebar’s breakpoint leaves the focus on the inspector’s tab', kept.role === 'tab' && kept.case === 'log', JSON.stringify(kept));
  await tabOf(p, 'plan').click();

  /* the focus carried across: from a row in the sidebar to the drawer's button, and from the drawer to the same row */
  await width(p, 1000);
  await row(p.locator(`${WS} .ws__sidebar`), 'search').focus();
  await width(p, 800);
  const toOpener = await state(p);
  check('narrowing with a sidebar row focused moves the focus to the drawer’s button', toOpener.focus === '대화 목록', JSON.stringify(toOpener));
  await p.keyboard.press('Enter');
  const drawer = drawerOf(p);
  await drawer.waitFor();
  await row(drawer, 'images').focus();
  await width(p, 1000);
  /* the drawer closed and the focus moved on: until it is in the sidebar (3 s at most) */
  await pw.until(p, () => !!document.activeElement?.closest('.ws__sidebar'));
  const back = await p.evaluate(() => ({ focus: document.activeElement?.textContent?.trim(), current: document.activeElement?.getAttribute('aria-current'), inSidebar: !!document.activeElement?.closest('.ws__sidebar') }));
  check('widening with the drawer open closes it and moves the focus to the same row in the sidebar', back.inSidebar && /사진 용량 줄이기/.test(back.focus ?? '') && await drawerOf(p).count() === 0, JSON.stringify(back));
  /* from the drawer's button: to the chosen row */
  await width(p, 800);
  await hook(p.locator(WS), 'button', 'conversations').focus();
  await width(p, 1000);
  const fromOpener = await p.evaluate(() => ({ current: document.activeElement?.getAttribute('aria-current'), inSidebar: !!document.activeElement?.closest('.ws__sidebar') }));
  check('widening with the drawer’s button focused moves the focus to the chosen row', fromOpener.inSidebar && fromOpener.current === 'page', JSON.stringify(fromOpener));
  /* from the drawer's Close button (in its header, outside its list): to the chosen row */
  await width(p, 800);
  await hook(p.locator(WS), 'button', 'conversations').click();
  await drawerOf(p).getByRole('button', { name: words('ko-KR').close, exact: true }).focus();
  await width(p, 1000);
  const fromClose = await p.evaluate(() => ({ current: document.activeElement?.getAttribute('aria-current'), inSidebar: !!document.activeElement?.closest('.ws__sidebar') }));
  check('widening with the drawer’s Close button focused moves the focus to the chosen row', fromClose.inSidebar && fromClose.current === 'page', JSON.stringify(fromClose));
});

/* ---- conversations: each its own messages; an inspector with nothing to show in one without a run; a new one */
test('conversations: their own messages, drafts, a new one', async ({ newPage }) => {
  const p = await open(newPage);
  const messages = () => p.locator(`${WS} .sg-message`).allTextContents();
  const units = await messages();
  await row(p.locator(`${WS} .ws__sidebar`), 'images').click();
  await settle(p);
  const photos = await messages();
  check('another conversation shows its own messages and title', photos.length === 2 && /사진/.test(photos.join('')) && !/미터법/.test(photos.join('')) && (await p.locator(`${WS} .ws__bar h2`).textContent()) === '사진 용량 줄이기', `${units.length} → ${photos.join(' | ').slice(0, 80)}`);
  check('its inspector says there is no run', await p.locator(`${WS} .sg-splitview__side`).getByText('이 대화에는 실행 기록이 없습니다').isVisible());
  /* a draft stays with its conversation */
  await p.locator(`${WS} textarea`).fill('사진 형식은?');
  await row(p.locator(`${WS} .ws__sidebar`), 'search').click(); await settle(p);
  const elsewhere = await p.locator(`${WS} textarea`).inputValue();
  await row(p.locator(`${WS} .ws__sidebar`), 'images').click(); await settle(p);
  check('an unsent draft stays with its conversation', elsewhere === '' && await p.locator(`${WS} textarea`).inputValue() === '사진 형식은?', `“${elsewhere}”`);
  await hook(p.locator(`${WS} .ws__sidebar`), 'button', 'new-conversation').click();
  /* the composer focused by the handler's timer (3 s at most), then the page still */
  await pw.until(p, () => document.activeElement?.tagName === 'TEXTAREA'); await settle(p);
  const fresh = await p.evaluate(() => ({ focus: document.activeElement?.tagName, selected: document.querySelector('.ws__sidebar [aria-current="page"]')?.textContent }));
  check('a new conversation is added, chosen, empty, with the focus in the composer', (await messages()).length === 0 && fresh.focus === 'TEXTAREA' && /새 대화/.test(fresh.selected ?? ''), JSON.stringify(fresh));
});

/* ---- the inspector's tab survives its move into the sheet */
test('the inspector: its tab into the sheet, the wide toggle', async ({ newPage }) => {
  const p = await open(newPage);
  await tabOf(p, 'log').click();
  await width(p, 600);
  await hook(p.locator(WS), 'button', 'show-inspector').click();
  const sheet = sheetOf(p);
  await sheet.waitFor(); await settle(p);
  check('the log tab chosen beside the conversation is still chosen in the sheet', (await sheet.getByRole('tab', { selected: true }).getAttribute('data-case')) === 'log');
  /* the agent's notes in the log read in Korean (the commands as they are) */
  await sheet.getByText('레시피 14개, 단위 4가지 확인').waitFor({ timeout: 15000 });
  check('the log’s notes are in Korean', true);
  await p.keyboard.press('Escape'); await settle(p);
  check('Escape closes the sheet and the focus goes back to its button', await sheet.count() === 0 && await p.evaluate(() => document.activeElement?.getAttribute('aria-label')) === '인스펙터 보기');
  /* wide again: the toggle names the pane it shows and hides */
  await width(p, 1000);
  const toggle = p.locator(WS).getByRole('button', { name: '인스펙터 숨기기' });
  const controls = await toggle.getAttribute('aria-controls');
  check('the wide toggle is aria-expanded and controls the inspector pane', (await toggle.getAttribute('aria-expanded')) === 'true' && await p.locator(`[id="${controls}"].sg-splitview__side`).count() === 1, controls);
  await toggle.click(); await settle(p);
  const hidden = await p.locator(`${WS} .sg-splitview__side`).evaluate((e) => e.hidden);
  const show = p.locator(WS).getByRole('button', { name: '인스펙터 보기' });
  check('hiding collapses the inspector; the button says show, not expanded', hidden && (await show.getAttribute('aria-expanded')) === 'false', String(hidden));
  await show.click(); await settle(p);
  check('showing brings it back', !(await p.locator(`${WS} .sg-splitview__side`).evaluate((e) => e.hidden)));
});

/* ---- the run: the plan advances, the last step asks, the status bar says so; the answer */
test('the run: the plan, the question, the answer', async ({ newPage }) => {
  const p = await open(newPage, 'lang=en');
  const status = () => p.locator(`${WS} .sg-statusbar__item[aria-live]`).textContent();
  check('the run starts at step 1, its step running', (await status()) === 'Step 1 of 5' && await p.locator(`${WS} .sg-tasklist__item[data-status="running"]`).count() === 1, await status());
  /* the question arriving under the drawer: said in a toast, which the drawer does not hide */
  await p.locator(`${WS} .sg-statusbar__item[aria-live]`).getByText('Step 4 of 5').waitFor({ timeout: 40000 });
  await width(p, 800);
  await hook(p.locator(WS), 'button', 'conversations').click();
  const toast = p.getByText('The agent is waiting for your answer');
  await toast.first().waitFor({ timeout: 20000 });
  /* (the toast's text, and its copy in the announcer) */
  check('a question arriving under the drawer is said in a toast, not hidden with the page', (await toast.evaluateAll((es) => es.filter((e) => !e.closest('[aria-hidden="true"]')).length)) > 0);
  await p.keyboard.press('Escape'); await settle(p);
  await width(p, 1000);
  const ask = p.locator(`${WS} .ws__ask`);
  await ask.waitFor({ timeout: 10000 });
  check('the last step asks in the conversation; the status bar says the run waits; the plan shows it waiting', (await status()) === 'Waiting for you' && await p.locator(`${WS} .sg-tasklist__item[data-status="waiting"]`).count() === 1 && await p.locator(`${WS} .sg-tasklist__item[data-status="done"]`).count() === 4, await status());
  const durations = await p.locator(`${WS} .sg-tasklist__item[data-status="done"] .sg-tasklist__time`).allTextContents();
  /* each its own: 4, 3, 2 and 4 log lines, one tick each and one to move on, 1.4 s a tick */
  const secs = durations.map((d) => parseFloat(d)), want = [7, 5.6, 4.2, 7];
  check('each step done shows its own time', secs.length === 4 && secs.every((s, i) => Math.abs(s - want[i]) <= 0.8), durations.join(' '));
  await hook(ask, 'button', 'open').click();
  await settle(p);
  const after = await p.evaluate((WS) => ({ buttons: document.querySelectorAll(`${WS} .ws__ask button`).length, focus: document.activeElement?.tagName, last: [...document.querySelectorAll(`${WS} .sg-message`)].at(-1)?.textContent }), WS);
  check('the answer becomes the reader’s message; the buttons go and the focus is in the composer', after.buttons === 0 && after.focus === 'TEXTAREA' && /Open it/.test(after.last ?? ''), JSON.stringify(after));
  check('the status bar says the run finished', (await status()) === 'Finished');
  /* the run is over: three ticks later nothing has moved */
  const snap = () => p.locator(WS).evaluate((el) => [el.querySelectorAll('.sg-message').length, el.querySelector('.sg-statusbar').textContent, [...el.querySelectorAll('.sg-tasklist__item')].map((i) => i.dataset.status).join()].join('|'));
  const s1 = await snap(); await p.waitForTimeout(4500);   // fixed: three ticks in which nothing may move
  check('after the answer, the run stays still', (await snap()) === s1, s1);
});

/* ---- the composer floating over the list's bottom, and back under it */
test('the composer floating, and under the list', async ({ newPage }) => {
  const p = await open(newPage);
  const place = () => p.locator(WS).evaluate((el) => {
    const c = el.querySelector('.sg-composer').getBoundingClientRect(), l = el.querySelector('.ws__list').getBoundingClientRect();
    return { dock: !!el.querySelector('.ws__dock'), under: Math.round(l.bottom - c.top), inside: c.top > l.top && c.bottom <= l.bottom + 1 };
  });
  await hook(hook(p.locator('.ws-layout'), 'radiogroup', 'composer-layout'), 'radio', 'float').click(); await settle(p);
  const float = await place();
  await hook(hook(p.locator('.ws-layout'), 'radiogroup', 'composer-layout'), 'radio', 'flow').click(); await settle(p);
  const flow = await place();
  check('floating: the composer over the list\'s bottom (the list runs on under it); under the list: below it', float.dock && float.under > 0 && float.inside && !flow.dock && flow.under <= 0, JSON.stringify({ float, flow }));
});

/* ---- the log fills the inspector: it scrolls only once the panel has no more room */
test('the log wrapped: it grows into the panel before it scrolls', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1600, height: 1000 } });
  /* the run's tick (1.4 s) shortened, so the whole log is there at once */
  await p.addInitScript(() => { const every = window.setInterval; window.setInterval = (fn, ms, ...a) => every(fn, ms === 1400 ? 20 : ms, ...a); });
  await p.goto(`${pw.GALLERY}/${withQ('lang=ko')}#/workspace`);
  await p.locator(`${WS} .ws__ask`).waitFor();
  await tabOf(p, 'log').click(); await settle(p);
  const log = p.locator(`${WS} .ws__log`);
  await log.getByRole('button', { name: words('ko-KR').logView.wrap, exact: true }).click(); await settle(p);
  const box = () => log.evaluate((el) => { const s = el.querySelector('.sg-logview__scroll'), r = s.getBoundingClientRect(), c = el.getBoundingClientRect(), panel = el.closest('.ws__panel').getBoundingClientRect();
    return { content: s.scrollHeight, view: s.clientHeight, spare: Math.round(c.bottom - r.bottom), under: Math.round(panel.bottom - c.bottom) }; });
  const tall = await box();
  check('wrapped lines with room below them: every line in view, nothing to scroll', tall.view > 308 && tall.content <= tall.view + 1, JSON.stringify(tall));
  await p.locator(WS).evaluate((el) => { el.style.minHeight = '0'; el.style.height = '400px'; }); await settle(p);
  const short = await box();
  check('in a panel too short for them: the log scrolls, its scroller down to the card’s bottom and the card to the panel’s (12 px in)', short.content > short.view + 1 && short.spare >= 0 && short.spare <= 8 && short.under === 12, JSON.stringify(short));
});

/* ---- the split view's look: attached panes or rounded panels, crossing the breakpoints at the same widths */
test('the panes attached, and as rounded panels', async ({ newPage }) => {
  const p = await open(newPage);
  const look = () => p.locator(WS).evaluate((el) => {
    const s = el.querySelector('.sg-splitview'), r = s.getBoundingClientRect(), o = el.querySelector('.ws__panes').getBoundingClientRect();
    const main = s.querySelector('.sg-splitview__main').getBoundingClientRect(), side = s.querySelector('.sg-splitview__side')?.getBoundingClientRect();
    return { variant: s.dataset.variant, inset: [r.left - o.left, r.top - o.top, o.right - r.right, o.bottom - r.bottom].map(Math.round).join(), gap: side ? Math.round(side.left - main.right) : null };
  });
  const pick = async (which) => { await hook(hook(p.locator('.ws-layout'), 'radiogroup', 'panes'), 'radio', which).click(); await settle(p); };
  await width(p, 1000);
  await tabOf(p, 'log').click();
  const attached = await look();
  await pick('panels');
  const panels = await look();
  check('attached: the panes to the edges, no gap; panels: 12 px round them and between them', attached.variant === 'attached' && attached.inset === '0,0,0,0' && attached.gap === 0
    && panels.variant === 'panels' && panels.inset === '12,12,12,12' && panels.gap === 12, JSON.stringify({ attached, panels }));
  check('the inspector keeps its tab as the look changes', (await tabOf(p, 'log').getAttribute('aria-selected')) === 'true');
  const seen = [];
  for (const w of [888, 887, 640, 639, 640, 888]) { await width(p, w); const s = await state(p); seen.push(`${w}:${+s.sidebar}${+s.narrow}`); }
  check('panels cross both breakpoints at the attached panes’ widths', seen.join(' ') === '888:10 887:00 640:00 639:01 640:00 888:10', seen.join(' '));
  await pick('attached');
  check('and back to attached', (await look()).variant === 'attached');
});

/* ---- full screen on a phone: the window filled, the page behind inert and still, and back where it was */
test('full screen on a phone', async ({ newPage }) => {
  const p = await open(newPage, 'lang=ko', { width: 390, height: 844 });
  await p.locator(WS).scrollIntoViewIfNeeded(); await settle(p);
  const y0 = await p.evaluate(() => scrollY);
  const btn = p.locator(WS).getByRole('button').and(p.locator('[data-full-button]'));
  await btn.click(); await settle(p);
  const on = await p.evaluate(() => {
    const el = document.querySelector('[data-demo="workspace"]'), r = el.getBoundingClientRect();
    return { box: [r.left, r.top, r.width, r.height].map(Math.round), pressed: el.querySelector('[data-full-button]').getAttribute('aria-pressed'), headInert: !!document.querySelector('.site-head__brand')?.closest('[inert]'), overflow: document.documentElement.style.overflow };
  });
  check('full screen at 390 px: the workspace fills the window, the button pressed, the page behind inert and not scrolling', on.box.join() === '0,0,390,844' && on.pressed === 'true' && on.headInert && on.overflow === 'hidden', JSON.stringify(on));
  /* Tab goes round the workspace, never to the page behind (past its last control, out to the browser's own, as at a
     page's end: the body) */
  const stops = [];
  for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const a = document.activeElement; return a?.closest('[data-demo="workspace"]') || a?.closest('.sg-portal') ? 'in' : `${a?.tagName}.${a?.className}`; })); }
  check('full screen: Tab stays in the workspace (or leaves for the browser), never on the page behind', stops.every((x) => x === 'in' || x === 'BODY.') && stops.includes('in'), [...new Set(stops)].join(' '));
  await btn.click(); await settle(p);
  const off = await p.evaluate(() => ({ full: document.querySelector('[data-demo="workspace"]').hasAttribute('data-full'), y: Math.round(scrollY), headInert: !!document.querySelector('.site-head__brand')?.closest('[inert]') }));
  check('leaving full screen: back in the page where it was, nothing left inert', !off.full && Math.abs(off.y - y0) <= 1 && !off.headInert, JSON.stringify({ y0, ...off }));
});

/* ---- phone width, both languages: nothing sideways, no status text cut, the tokens left out */
for (const lang of ['ko', 'en']) {
  test(`${lang} at 390 px: nothing sideways, no status text cut`, async ({ newPage }) => {
    const p = await open(newPage, `lang=${lang}`, { width: 390, height: 844 });
    const m = await p.locator(WS).evaluate((el) => { const t = el.querySelector('.sg-statusbar__track');
      return { page: document.documentElement.scrollWidth - innerWidth, bar: t.scrollWidth - t.clientWidth, items: el.querySelectorAll('.sg-statusbar__item').length,
        cut: [...el.querySelectorAll('.sg-statusbar__text')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.clientWidth <= 1).map((x) => x.textContent) }; });
    check(`${lang} at 390 px: no sideways scroll on the page or in the status bar, no status text cut, the token count left out`, m.page === 0 && m.bar === 0 && m.cut.length === 0 && m.items === 2, JSON.stringify(m));
  });
}
