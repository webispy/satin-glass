// The agent workspace example (#30): the sidebar beside the split view while the split view keeps its breakpoint's
// width, in a drawer below that; the inspector beside the conversation down to the split view's breakpoint, a sheet
// below it, crossing both ways with the focus carried along; each conversation with its own messages, and an
// inspector with nothing to show in one without a run; the inspector's tab kept as it moves into its sheet; the run's
// last step asks in the conversation, the status bar says so, and the answer becomes the reader's message with the
// focus on the composer (said in a toast too when it arrives under the drawer); a draft per conversation; the composer
// floating over the list's bottom (ComposerDock) when chosen; full screen on a phone: the window filled, the page
// behind inert and still, and back where it was afterwards; at phone width, in both languages, nothing scrolls
// sideways and no status text is cut off.
// usage: node tests/e2e/workspace.mjs   (BROWSER=webkit|firefox optional; vite preview on :4173 or E2E_PORT)
// covers: data, controls, overlays, feedback, navigation
// components: Sidebar, SidebarItem, SplitView, StatusBar, StatusItem, Drawer, MessageList, TaskList, TaskItem, Tabs, Composer, ComposerDock   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch(engine === 'firefox' ? { firefoxUserPrefs: { 'network.security.ports.banned.override': pw.PORT } } : {});
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const errors = [];
const WS = '[data-demo="workspace"]';
const open = async (q = 'lang=ko', viewport = { width: 1600, height: 1000 }) => {
  const ctx = await b.newContext({ viewport });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(e.message));
  await p.goto(`${pw.GALLERY}/?${q}#/workspace`);
  await p.locator(WS).waitFor();
  await p.locator(WS).scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  return p;
};
const state = (p) => p.locator(WS).evaluate((el) => {
  const s = el.querySelector('.sg-splitview');
  return { sidebar: !!el.querySelector('.ws__sidebar'), split: Math.round(s.getBoundingClientRect().width), narrow: s.hasAttribute('data-narrow'),
    opener: !!el.querySelector('.ws__bar [aria-haspopup="dialog"][aria-label="대화 목록"]'), focus: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent?.trim().slice(0, 20) };
});
const width = async (p, w) => { await p.locator(WS).evaluate((el, w) => { el.style.width = `${w}px`; }, w); await p.waitForTimeout(400); };

/* ---- the breakpoints, both ways: the sidebar leaves first, then the inspector becomes a sheet */
{
  const p = await open();
  const seen = [];
  for (const w of [1000, 888, 887, 640, 639, 640, 887, 888, 1000]) { await width(p, w); seen.push([w, await state(p)]); }
  const at = (w, i) => seen.filter(([x]) => x === w)[i][1];
  ok('at 888 px the sidebar sits beside a split view of exactly 640 px, the inspector beside the conversation', at(888, 0).sidebar && at(888, 0).split === 640 && !at(888, 0).narrow, JSON.stringify(at(888, 0)));
  ok('at 887 px the sidebar is in its drawer, behind a button in the app bar; the inspector still beside', !at(887, 0).sidebar && at(887, 0).opener && !at(887, 0).narrow, JSON.stringify(at(887, 0)));
  ok('at 639 px the inspector is a sheet', at(639, 0).narrow && !at(640, 0).narrow, JSON.stringify([at(640, 0), at(639, 0)]));
  ok('widening again restores each in turn', !at(640, 1).narrow && !at(887, 1).sidebar && at(888, 1).sidebar && at(1000, 1).sidebar, seen.map(([w, s]) => `${w}:${+s.sidebar}${+s.narrow}`).join(' '));

  /* the sidebar leaving takes nothing from the inspector: a focused tab keeps the focus as the split view never goes
     narrow on the way (it did for a frame before the sidebar left: the focus moved to the conversation) */
  await width(p, 889);
  await p.locator(WS).getByRole('tab', { name: '로그' }).focus();
  await width(p, 887);
  const kept = await p.evaluate(() => ({ role: document.activeElement?.getAttribute('role'), name: document.activeElement?.textContent }));
  ok('crossing the sidebar’s breakpoint leaves the focus on the inspector’s tab', kept.role === 'tab' && kept.name === '로그', JSON.stringify(kept));
  await p.locator(WS).getByRole('tab', { name: '계획' }).click();

  /* the focus carried across: from a row in the sidebar to the drawer's button, and from the drawer to the same row */
  await width(p, 1000);
  await p.locator(`${WS} .ws__sidebar`).getByRole('button', { name: '재료로 검색' }).focus();
  await width(p, 800);
  const toOpener = await state(p);
  ok('narrowing with a sidebar row focused moves the focus to the drawer’s button', toOpener.focus === '대화 목록', JSON.stringify(toOpener));
  await p.keyboard.press('Enter');
  const drawer = p.getByRole('dialog', { name: '대화 목록' });
  await drawer.waitFor();
  await drawer.getByRole('button', { name: '사진 용량 줄이기' }).focus();
  await width(p, 1000); await p.waitForTimeout(400);
  const back = await p.evaluate(() => ({ focus: document.activeElement?.textContent?.trim(), current: document.activeElement?.getAttribute('aria-current'), inSidebar: !!document.activeElement?.closest('.ws__sidebar') }));
  ok('widening with the drawer open closes it and moves the focus to the same row in the sidebar', back.inSidebar && /사진 용량 줄이기/.test(back.focus ?? '') && await p.getByRole('dialog', { name: '대화 목록' }).count() === 0, JSON.stringify(back));
  /* from the drawer's button: to the chosen row */
  await width(p, 800);
  await p.locator(WS).getByRole('button', { name: '대화 목록' }).focus();
  await width(p, 1000);
  const fromOpener = await p.evaluate(() => ({ current: document.activeElement?.getAttribute('aria-current'), inSidebar: !!document.activeElement?.closest('.ws__sidebar') }));
  ok('widening with the drawer’s button focused moves the focus to the chosen row', fromOpener.inSidebar && fromOpener.current === 'page', JSON.stringify(fromOpener));
  /* from the drawer's Close button (in its header, outside its list): to the chosen row */
  await width(p, 800);
  await p.locator(WS).getByRole('button', { name: '대화 목록' }).click();
  await p.getByRole('dialog', { name: '대화 목록' }).getByRole('button', { name: '닫기' }).focus();
  await width(p, 1000);
  const fromClose = await p.evaluate(() => ({ current: document.activeElement?.getAttribute('aria-current'), inSidebar: !!document.activeElement?.closest('.ws__sidebar') }));
  ok('widening with the drawer’s Close button focused moves the focus to the chosen row', fromClose.inSidebar && fromClose.current === 'page', JSON.stringify(fromClose));
  await p.context().close();
}

/* ---- conversations: each its own messages; an inspector with nothing to show in one without a run; a new one */
{
  const p = await open();
  const messages = () => p.locator(`${WS} .sg-message`).allTextContents();
  const units = await messages();
  await p.locator(`${WS} .ws__sidebar`).getByRole('button', { name: '사진 용량 줄이기' }).click();
  await p.waitForTimeout(300);
  const photos = await messages();
  ok('another conversation shows its own messages and title', photos.length === 2 && /사진/.test(photos.join('')) && !/미터법/.test(photos.join('')) && (await p.locator(`${WS} .ws__bar h2`).textContent()) === '사진 용량 줄이기', `${units.length} → ${photos.join(' | ').slice(0, 80)}`);
  ok('its inspector says there is no run', await p.locator(`${WS} .sg-splitview__side`).getByText('이 대화에는 실행 기록이 없습니다').isVisible());
  /* a draft stays with its conversation */
  await p.locator(`${WS} textarea`).fill('사진 형식은?');
  await p.locator(`${WS} .ws__sidebar`).getByRole('button', { name: '재료로 검색' }).click(); await p.waitForTimeout(200);
  const elsewhere = await p.locator(`${WS} textarea`).inputValue();
  await p.locator(`${WS} .ws__sidebar`).getByRole('button', { name: '사진 용량 줄이기' }).click(); await p.waitForTimeout(200);
  ok('an unsent draft stays with its conversation', elsewhere === '' && await p.locator(`${WS} textarea`).inputValue() === '사진 형식은?', `“${elsewhere}”`);
  await p.locator(`${WS} .ws__sidebar`).getByRole('button', { name: '새 대화' }).click();
  await p.waitForTimeout(300);
  const fresh = await p.evaluate(() => ({ focus: document.activeElement?.tagName, selected: document.querySelector('.ws__sidebar [aria-current="page"]')?.textContent }));
  ok('a new conversation is added, chosen, empty, with the focus in the composer', (await messages()).length === 0 && fresh.focus === 'TEXTAREA' && /새 대화/.test(fresh.selected ?? ''), JSON.stringify(fresh));
  await p.context().close();
}

/* ---- the inspector's tab survives its move into the sheet */
{
  const p = await open();
  await p.locator(WS).getByRole('tab', { name: '로그' }).click();
  await width(p, 600);
  await p.locator(WS).getByRole('button', { name: '인스펙터 보기' }).click();
  const sheet = p.getByRole('dialog', { name: '인스펙터' });
  await sheet.waitFor(); await p.waitForTimeout(400);
  ok('the log tab chosen beside the conversation is still chosen in the sheet', (await sheet.getByRole('tab', { selected: true }).textContent()) === '로그');
  /* the agent's notes in the log read in Korean (the commands as they are) */
  await sheet.getByText('레시피 14개, 단위 4가지 확인').waitFor({ timeout: 15000 });
  ok('the log’s notes are in Korean', true);
  await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ok('Escape closes the sheet and the focus goes back to its button', await sheet.count() === 0 && await p.evaluate(() => document.activeElement?.getAttribute('aria-label')) === '인스펙터 보기');
  /* wide again: the toggle names the pane it shows and hides */
  await width(p, 1000);
  const toggle = p.locator(WS).getByRole('button', { name: '인스펙터 숨기기' });
  const controls = await toggle.getAttribute('aria-controls');
  ok('the wide toggle is aria-expanded and controls the inspector pane', (await toggle.getAttribute('aria-expanded')) === 'true' && await p.locator(`[id="${controls}"].sg-splitview__side`).count() === 1, controls);
  await toggle.click(); await p.waitForTimeout(800);
  const hidden = await p.locator(`${WS} .sg-splitview__side`).evaluate((e) => e.hidden);
  const show = p.locator(WS).getByRole('button', { name: '인스펙터 보기' });
  ok('hiding collapses the inspector; the button says show, not expanded', hidden && (await show.getAttribute('aria-expanded')) === 'false', String(hidden));
  await show.click(); await p.waitForTimeout(800);
  ok('showing brings it back', !(await p.locator(`${WS} .sg-splitview__side`).evaluate((e) => e.hidden)));
  await p.context().close();
}

/* ---- the run: the plan advances, the last step asks, the status bar says so; the answer */
{
  const p = await open('lang=en');
  const status = () => p.locator(`${WS} .sg-statusbar__item[aria-live]`).textContent();
  ok('the run starts at step 1, its step running', (await status()) === 'Step 1 of 5' && await p.locator(`${WS} .sg-tasklist__item[data-status="running"]`).count() === 1, await status());
  /* the question arriving under the drawer: said in a toast, which the drawer does not hide */
  await p.locator(`${WS} .sg-statusbar__item[aria-live]`).getByText('Step 4 of 5').waitFor({ timeout: 40000 });
  await width(p, 800);
  await p.locator(WS).getByRole('button', { name: 'Conversations' }).click();
  const toast = p.getByText('The agent is waiting for your answer');
  await toast.first().waitFor({ timeout: 20000 });
  /* (the toast's text, and its copy in the announcer) */
  ok('a question arriving under the drawer is said in a toast, not hidden with the page', (await toast.evaluateAll((es) => es.filter((e) => !e.closest('[aria-hidden="true"]')).length)) > 0);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  await width(p, 1000);
  const ask = p.locator(`${WS} .ws__ask`);
  await ask.waitFor({ timeout: 10000 });
  ok('the last step asks in the conversation; the status bar says the run waits; the plan shows it waiting', (await status()) === 'Waiting for you' && await p.locator(`${WS} .sg-tasklist__item[data-status="waiting"]`).count() === 1 && await p.locator(`${WS} .sg-tasklist__item[data-status="done"]`).count() === 4, await status());
  const durations = await p.locator(`${WS} .sg-tasklist__item[data-status="done"] .sg-tasklist__time`).allTextContents();
  /* each its own: 4, 3, 2 and 4 log lines, one tick each and one to move on, 1.4 s a tick */
  const secs = durations.map((d) => parseFloat(d)), want = [7, 5.6, 4.2, 7];
  ok('each step done shows its own time', secs.length === 4 && secs.every((s, i) => Math.abs(s - want[i]) <= 0.8), durations.join(' '));
  await ask.getByRole('button', { name: 'Open it' }).click();
  await p.waitForTimeout(400);
  const after = await p.evaluate((WS) => ({ buttons: document.querySelectorAll(`${WS} .ws__ask button`).length, focus: document.activeElement?.tagName, last: [...document.querySelectorAll(`${WS} .sg-message`)].at(-1)?.textContent }), WS);
  ok('the answer becomes the reader’s message; the buttons go and the focus is in the composer', after.buttons === 0 && after.focus === 'TEXTAREA' && /Open it/.test(after.last ?? ''), JSON.stringify(after));
  ok('the status bar says the run finished', (await status()) === 'Finished');
  /* the run is over: three ticks later nothing has moved */
  const snap = () => p.locator(WS).evaluate((el) => [el.querySelectorAll('.sg-message').length, el.querySelector('.sg-statusbar').textContent, [...el.querySelectorAll('.sg-tasklist__item')].map((i) => i.dataset.status).join()].join('|'));
  const s1 = await snap(); await p.waitForTimeout(4500);
  ok('after the answer, the run stays still', (await snap()) === s1, s1);
  await p.context().close();
}

/* ---- the composer floating over the list's bottom, and back under it */
{
  const p = await open();
  const place = () => p.locator(WS).evaluate((el) => {
    const c = el.querySelector('.sg-composer').getBoundingClientRect(), l = el.querySelector('.ws__list').getBoundingClientRect();
    return { dock: !!el.querySelector('.ws__dock'), under: Math.round(l.bottom - c.top), inside: c.top > l.top && c.bottom <= l.bottom + 1 };
  });
  await p.locator('.ws-layout').getByRole('radio', { name: '떠 있음' }).click(); await p.waitForTimeout(400);
  const float = await place();
  await p.locator('.ws-layout').getByRole('radio', { name: '목록 아래' }).click(); await p.waitForTimeout(400);
  const flow = await place();
  ok('floating: the composer over the list\'s bottom (the list runs on under it); under the list: below it', float.dock && float.under > 0 && float.inside && !flow.dock && flow.under <= 0, JSON.stringify({ float, flow }));
  await p.context().close();
}

/* ---- full screen on a phone: the window filled, the page behind inert and still, and back where it was */
{
  const p = await open('lang=ko', { width: 390, height: 844 });
  await p.locator(WS).scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  const y0 = await p.evaluate(() => scrollY);
  const btn = p.locator(WS).getByRole('button', { name: '전체 화면' });
  await btn.click(); await p.waitForTimeout(500);
  const on = await p.evaluate(() => {
    const el = document.querySelector('[data-demo="workspace"]'), r = el.getBoundingClientRect();
    return { box: [r.left, r.top, r.width, r.height].map(Math.round), pressed: el.querySelector('[data-full-button]').getAttribute('aria-pressed'), headInert: !!document.querySelector('.site-head__brand')?.closest('[inert]'), overflow: document.documentElement.style.overflow };
  });
  ok('full screen at 390 px: the workspace fills the window, the button pressed, the page behind inert and not scrolling', on.box.join() === '0,0,390,844' && on.pressed === 'true' && on.headInert && on.overflow === 'hidden', JSON.stringify(on));
  /* Tab goes round the workspace, never to the page behind (past its last control, out to the browser's own, as at a
     page's end: the body) */
  const stops = [];
  for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); stops.push(await p.evaluate(() => { const a = document.activeElement; return a?.closest('[data-demo="workspace"]') || a?.closest('.sg-portal') ? 'in' : `${a?.tagName}.${a?.className}`; })); }
  ok('full screen: Tab stays in the workspace (or leaves for the browser), never on the page behind', stops.every((x) => x === 'in' || x === 'BODY.') && stops.includes('in'), [...new Set(stops)].join(' '));
  await btn.click(); await p.waitForTimeout(500);
  const off = await p.evaluate(() => ({ full: document.querySelector('[data-demo="workspace"]').hasAttribute('data-full'), y: Math.round(scrollY), headInert: !!document.querySelector('.site-head__brand')?.closest('[inert]') }));
  ok('leaving full screen: back in the page where it was, nothing left inert', !off.full && Math.abs(off.y - y0) <= 1 && !off.headInert, JSON.stringify({ y0, ...off }));
  await p.context().close();
}

/* ---- phone width, both languages: nothing sideways, no status text cut, the tokens left out */
for (const lang of ['ko', 'en']) {
  const p = await open(`lang=${lang}`, { width: 390, height: 844 });
  const m = await p.locator(WS).evaluate((el) => { const t = el.querySelector('.sg-statusbar__track');
    return { page: document.documentElement.scrollWidth - innerWidth, bar: t.scrollWidth - t.clientWidth, items: el.querySelectorAll('.sg-statusbar__item').length,
      cut: [...el.querySelectorAll('.sg-statusbar__text')].filter((x) => x.scrollWidth > x.clientWidth + 1).map((x) => x.textContent) }; });
  ok(`${lang} at 390 px: no sideways scroll on the page or in the status bar, no status text cut, the token count left out`, m.page === 0 && m.bar === 0 && m.cut.length === 0 && m.items === 2, JSON.stringify(m));
  await p.context().close();
}

ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
console.log(failed ? `${failed} FAILED` : 'ALL PASSED');
process.exit(failed ? 1 : 0);
