// The A2UI page's gallery of the A2UI project's own examples: every example of both protocol versions has a card,
// drawn once it comes near the screen, search finds them by name or component, nothing loads from another site until
// the media switch allows it, an example opens in a sheet beside its JSON, its messages can be stepped through (the
// keyboard stays in the sheet at either end), a press on the drawn screen shows what it sends back, and the sheet
// closes back to the card it opened from. Requests to other sites are refused in this suite; it counts every one
// that was tried, except the docs' own web font. Then what the package makes of the examples in Satin Glass terms, at
// full size in the sheet: surface and outlined cards, button labels in the control text role, an image at a card's top
// running to its sides (photos fulfilled here with a local picture), a cropped one opening whole in the media viewer,
// a short single choice as a segmented control, weighted panels in a narrow row stacking, in the themes and settings
// that change cards, and the nested corners (corners-scan.mjs) of what an example draws. And, in the agent turn
// replayed at the top of the page, a ChoicePicker's and a Slider's label drawn as a TextField's, in each theme.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/a2ui.spec.mjs; or by hand against a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/a2ui -g 'in the sheet' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; the tests named for a theme, or for motion reduced or not, leave Q's
//   theme, or its motion, out)
// components: IconButton, SearchField, Switch, Tabs, TextField   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: controls, layout, navigation, overlays, selection   (the components the gallery and the A2UI renderer draw with; a change to packages/a2ui or the docs frame runs everything)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own, its steps in the suite's order (a block that went through several themes, settings or widths is
// a test for each); the checks are the suite's own lines, with the same names. Each test counts the requests its own
// page made to other sites. The waits are until a page, or what a step changed, is still (pw.quiet); until the cards
// a search leaves are counted, the version or the media switch has changed, a sheet is open and its spring has run
// out or it has gone, the steps' label reads the message stepped to, a tab is chosen, the screen has sent what a press
// sends, a toast is shown, a picture has loaded, the viewer is open or gone, the focus is where a key put it; a wait
// that runs out throws or fails its check rather than reading the page part way. Left fixed, each with its reason:
// the scaled-down table watched for a second, ten readings 100 ms apart (one that resizes itself shows there); a
// trackpad's wheel events 30 ms apart; and a second watched, as the suite did, for a request Movie Card might ask for
// late once drawn again with the switch off. The total of corners compared, which the suite added up over its blocks (only
// Movie Card's poster compared any), is counted where it is checked: the nested-corners test opens Movie Card too.
// The demos' words are the docs pages' own (L, from their t({ en, ko })); what the examples draw, and the words the
// A2UI package writes for them, are English in either language (the gallery's session is in English), so the suite
// reads the docs in either language (#39). The page errors of every test are checked together at the end of the run
// (line-reporter.mjs).
import { test, check, MOTION, engine, pw, L } from '../fixtures.mjs';
import { scan, TOL, MIN } from '../corners-scan.mjs';

/* Q: display settings for the whole run, e.g. Q='?mode=dark&hc=1&rt=1'. A test that names its theme or its motion
   (`drop`: the settings it decides) leaves Q's of those out, so its own name holds: the light case is light */
const Q = process.env.Q || '';
const withQ = (own = '', drop = []) => { const q = new URLSearchParams(Q); for (const k of drop) q.delete(k); for (const [k, v] of new URLSearchParams(own)) q.set(k, v); const s = q.toString(); return s ? `?${s}` : ''; };
const THEME = ['mode', 'hc', 'rt'];
/* until the page has answered (pw.quiet); the time given is now only how long a stalled runner may take, three times it, 3 s at least */
const settle = (p, ms = 600) => pw.quiet(p, { max: Math.max(3000, ms * 3) });
/* a step the rest of a test stands on: when it did not happen, the test ends here */
const need = (ok, what) => { if (!ok) throw new Error(what); };
/* the next frame drawn (100 ms at most, for a page that draws none) */
const frame = (p) => p.evaluate(() => new Promise((r) => { requestAnimationFrame(() => r()); setTimeout(r, 100); }));
/* the value of `f` once it is truthy, read once a frame, or its last value after `ms`; a read still waiting then (a
   locator's text, which waits for its element) counts as nothing */
const until = async (p, f, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await Promise.race([f().catch(() => undefined), new Promise((r) => setTimeout(r, Math.max(0, end - Date.now())))]);
    if (v || Date.now() >= end) return v;
    await frame(p);
  }
};
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const isFocused = (l) => l.evaluate((e) => e === document.activeElement);

/* the gallery's words (apps/docs/src/a2ui/gallery.tsx) */
const MEDIA = L('Load media from other sites', '다른 사이트의 미디어 불러오기');
const FIND = L('Find an example', '예제 찾기');
const PREV = L('Previous message', '이전 메시지'), NEXT = L('Next message', '다음 메시지'), ALL = L('All', '전체');
const CLOSE = L('Close', '닫기');
const OUT = new RegExp(esc(L('Screen → agent', '화면 → 에이전트'))), IN = new RegExp(esc(L('Agent → screen', '에이전트 → 화면')));
/* the screen's note of the media it left out */
const REFUSED = L(/not loaded/, /불러오지 않았습니다/);
const shownOf = (shown, all) => L(`${shown} of ${all}`, `${all}개 중 ${shown}개`);
const appliedAll = (n) => L(`All ${n} messages applied`, `메시지 ${n}개 모두 적용`);
const upTo = (step, n) => L(`Up to message ${step} of ${n}`, `메시지 ${n}개 중 ${step}번째까지`);
/* the words the A2UI package writes (packages/a2ui/src/words.ts), in English: the gallery's session is English */
const WHOLE = 'View the whole image', SCROLL_TABLE = 'Table, scrolls sideways';

/* a picture of the size a photo's URL asks for (`w`, `h`; 600 × 900, taller than 4:5, when it asks for none), served
   for every photo an example asks for when `photos` is set */
const PHOTO = (url) => {
  const u = new URL(url), w = +u.searchParams.get('w') || 600, h = +u.searchParams.get('h') || 900;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="${w}" height="${h}" fill="#7a8fa6"/><circle cx="${w / 2}" cy="${h / 2}" r="${Math.min(w, h) / 3}" fill="#e8d9b5"/></svg>`;
};
/* the gallery, its cards there and still; every request to another site is refused here and counted in `outside`,
   whatever its kind (the docs serve their own font) */
async function open(newPage, outside, width = 1440, { query = '', drop = [], photos = false } = {}) {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.route(/^https?:\/\/(?!localhost)/, (r) => {
    const url = r.request().url();
    outside.push(url);
    return photos && r.request().resourceType() === 'image' ? r.fulfill({ status: 200, contentType: 'image/svg+xml', body: PHOTO(url) }) : r.abort();
  });
  await p.goto(`${pw.GALLERY}/${withQ(query, drop)}#/a2ui`);
  await p.waitForSelector('[data-demo="a2ui-gallery"] .a2ui-thumb');
  await p.locator('[data-demo="a2ui-gallery"]').scrollIntoViewIfNeeded();
  await settle(p);
  return p;
}
const thumbs = (p) => p.locator('.a2ui-thumb').count();
const count = (p) => p.locator('.a2ui-toolbar__find [aria-live]').textContent();
const card = (p, name) => p.locator('.a2ui-thumb', { has: p.locator('.a2ui-thumb__open', { hasText: name }) });
/* the cards whose frame is on the screen, and whether each has drawn its example */
const onScreen = (p) => p.evaluate(() => [...document.querySelectorAll('.a2ui-thumb__frame')].filter((f) => { const r = f.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })
  .map((f) => !!f.querySelector('.a2ui-thumb__surface [data-a2ui-surface]')));
const ALL_ON_SCREEN_DRAWN = () => { const on = [...document.querySelectorAll('.a2ui-thumb__frame')].filter((f) => { const r = f.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; });
  return on.length > 0 && on.every((f) => f.querySelector('.a2ui-thumb__surface [data-a2ui-surface]')); };
/* the open sheet's first JSON panel (openExample waits for a closing sheet to go first) */
const firstJson = (p) => p.locator('[role="dialog"] .a2ui-inspector__panel .a2ui-json').first().textContent();
const SHEET_GONE = () => !document.querySelector('.sg-sheet') && !document.querySelector('[role="dialog"]');
/* Escape, then until the sheet has gone (its exit, or its fold on a wide screen, can run well past 600 ms on a busy CI
   runner) and the page is still; it says whether the sheet went */
async function closeAndWait(p) {
  await p.keyboard.press('Escape');
  const gone = await pw.until(p, SHEET_GONE, null, { max: 5000 });
  await settle(p, 300);
  return gone;
}
const closeSheet = async (p) => need(await closeAndWait(p), 'the sheet did not close');
const search = (p) => p.getByRole('searchbox', { name: FIND });
/* a search typed: until the count says as many cards as are shown, then still */
async function find(p, q) {
  await search(p).fill(q);
  need(await until(p, async () => (await search(p).inputValue()) === q && (await count(p)).includes(`${shownOf(await thumbs(p), 43)}`)), `the search for "${q}" did not take`);
  await settle(p);
}
/* until the open sheet has its example drawn (not only the screen's empty frame) and its spring has run out (it can still run after 700 ms, more so on a
   busy machine, and a table's rows were once read 2 px apart in WebKit while it ran, as if at two of its scales),
   then still */
async function sheetIn(p) {
  await p.getByRole('dialog').waitFor();
  need(await pw.until(p, () => { const s = document.querySelector('.sg-sheet'); return !!s && !!s.querySelector('.a2ui-inspector__surface [data-a2ui-surface] *') && s.getAnimations().every((a) => a.playState !== 'running' && !a.pending); }, null, { max: 5000 }), 'the sheet did not come to rest');
  await settle(p);
}
async function openExample(p, q) {
  /* a sheet still closing from the last example is gone first, so what is read next is the new one's (a sheet that
     never goes is a failure, not something to read past) */
  need(await pw.until(p, () => !document.querySelector('.sg-sheet'), null, { max: 5000 }), 'the last example\'s sheet did not close');
  await find(p, q);
  const opener = p.locator('.a2ui-thumb__open').first();
  await opener.click();
  await sheetIn(p);
  return opener;
}
/* the media switch in the sheet turned on or off: until it says so, then still */
async function media(p, on) {
  const sw = p.getByRole('dialog').getByRole('switch', { name: MEDIA });
  if ((await sw.getAttribute('aria-checked')) !== String(on)) await sw.click();
  need(await until(p, async () => (await sw.getAttribute('aria-checked')) === String(on)), `the media switch did not turn ${on ? 'on' : 'off'}`);
  await settle(p);
}
/* until every picture in the screen has loaded (at least `n`) */
const loaded = (p, n = 1, ms = 5000) => pw.until(p, (n) => { const l = [...document.querySelectorAll('.a2ui-inspector__surface img')]; return l.length >= n && l.every((i) => i.complete && i.naturalWidth > 0); }, n, { max: ms });

/* ---------------------------------------------------------------- the grid, the versions, search */
test('the grid, the versions and search', async ({ newPage }) => {
  const outside = [];
  const p = await open(newPage, outside);
  /* until the cards on the screen have drawn (or 15 s): drawing a dozen examples at once took WebKit on a CI runner
     about 7 s, where Chromium on the same machine took half a second (#113); one never drawn still fails below */
  await pw.until(p, ALL_ON_SCREEN_DRAWN, null, { max: 15000 });
  check('v1.0: all 43 examples in the grid', (await thumbs(p)) === 43 && (await count(p)).includes(shownOf(43, 43)), `${await thumbs(p)} · ${await count(p)}`);
  /* a card is drawn once it comes near the screen, not before; drawn, it stays drawn */
  const seen = await onScreen(p);
  const drawn = await p.locator('.a2ui-thumb__surface').count();
  check('the cards on the screen have drawn their example; the ones far below have not yet', seen.length > 0 && seen.every(Boolean) && drawn < 43, `${seen.filter(Boolean).length}/${seen.length} on screen drawn, ${drawn} of 43 mounted`);
  /* brought on screen first, and drawn: WebKit scrolls the tall gallery to its middle, which leaves the first cards
     well above the view, too far to be drawn (#113) */
  const coffee = card(p, 'Coffee Order').locator('.a2ui-thumb__frame');
  await coffee.scrollIntoViewIfNeeded();
  const coffeeDrawn = coffee.locator('[data-a2ui-surface]');
  const drewCoffee = await coffeeDrawn.waitFor({ timeout: 15000 }).then(() => true, () => false);
  check('a card shows what its example draws (Coffee Order: Sunrise Coffee)', drewCoffee && /Sunrise Coffee/.test(await coffeeDrawn.textContent() ?? ''));
  /* Coffee Order's drawing itself, marked: scrolled far away from it, it is the same node, still in the page, still
     drawn */
  await coffeeDrawn.evaluate((e) => { e.dataset.e2eFirst = ''; });
  await p.locator('.a2ui-thumb').last().scrollIntoViewIfNeeded();
  const end = await pw.until(p, ALL_ON_SCREEN_DRAWN, null, { max: 15000 });
  const first = await p.evaluate(() => { const e = document.querySelector('[data-e2e-first]'); const r = e?.closest('.a2ui-thumb__frame')?.getBoundingClientRect(); return { kept: !!e?.isConnected && /Sunrise Coffee/.test(e.textContent), away: !!r && (r.bottom < 0 || r.top > innerHeight) }; });
  check('scrolled to the last card, the cards there draw; the first card, now out of view, keeps its drawing', drewCoffee && end && first.kept && first.away, JSON.stringify(first));
  /* each card's name is a button named by the example; the drawn picture is inert and hidden from assistive technology */
  const a = await p.evaluate(() => [...document.querySelectorAll('.a2ui-thumb')].map((t) => ({
    name: t.querySelector('.a2ui-thumb__open')?.textContent?.trim(),
    inert: t.querySelector('.a2ui-thumb__frame')?.hasAttribute('inert') && t.querySelector('.a2ui-thumb__frame')?.getAttribute('aria-hidden') === 'true',
  })));
  check('each card is opened by a button with the example\'s name; its picture is inert', a.length === 43 && a.every((x) => x.name && x.inert), JSON.stringify(a.find((x) => !x.name || !x.inert) ?? a.length));
  check('nothing was requested from another site with the media switch off', outside.length === 0, outside.slice(0, 3).join(' '));

  /* the version switched: until its radio is chosen and the grid is the new version's (both have 43 examples and a
     Coffee Order that draws Sunrise Coffee: the old cards, marked, must all have gone), then still */
  const version = async (name) => {
    const radio = p.locator('.a2ui-toolbar').getByRole('radio', { name });
    await p.evaluate(() => { for (const e of document.querySelectorAll('.a2ui-thumb')) e.dataset.e2eOld = ''; });
    await radio.click();
    const got = await until(p, async () => (await radio.getAttribute('aria-checked')) === 'true' && (await p.locator('.a2ui-thumb[data-e2e-old]').count()) === 0 && (await thumbs(p)) > 0);
    await settle(p);
    return !!got;
  };
  const v09 = await version('v0.9.1');
  check('v0.9.1: all 43 examples in the grid', v09 && (await thumbs(p)) === 43 && (await count(p)).includes(shownOf(43, 43)), `${await thumbs(p)} · ${await count(p)}`);
  const coffee09 = card(p, 'Coffee Order').locator('.a2ui-thumb__frame');
  check('v0.9.1: a card draws its example', v09 && await until(p, async () => /Sunrise Coffee/.test(await coffee09.locator('[data-a2ui-surface]').textContent({ timeout: 1000 }) ?? ''), 15000));
  /* the version is really switched: the messages are the v0.9 ones */
  await openExample(p, 'coffee');
  /* read from the sheet named for the example opened */
  const coffeeJson = p.getByRole('dialog', { name: /Coffee Order/ }).locator('.a2ui-inspector__panel .a2ui-json').first();
  const json09 = await until(p, async () => { const t = (await coffeeJson.textContent()) ?? ''; return /"version": "v0\.9"/.test(t) ? t : ''; }, 5000);
  check('v0.9.1: the opened example\'s messages are v0.9 messages', !!json09, ((json09 || await coffeeJson.textContent().catch(() => '')) ?? '').slice(0, 40));
  await closeSheet(p);
  await find(p, '');
  need(await version('v1.0'), 'the version did not go back to v1.0');

  await find(p, 'slider');
  const found = await p.locator('.a2ui-thumb__open').allTextContents();
  check('search finds examples by a component they use (slider)', found.length >= 1 && found.length < 43 && (await count(p)).includes(shownOf(found.length, 43)), found.join(', '));
  /* the card names only the components that set an example apart; search reads all of them */
  await find(p, 'divider');
  check('search finds a component the card does not name (Divider)', (await p.locator('.a2ui-thumb__open').allTextContents()).includes('Coffee Order'));
  await find(p, 'coffee');
  check('search finds an example by its name (coffee)', (await p.locator('.a2ui-thumb__open').allTextContents()).join() === 'Coffee Order');
  await find(p, 'no such example');
  check('a search that matches nothing shows no cards and says 0', (await thumbs(p)) === 0 && (await count(p)).includes(shownOf(0, 43)), await count(p));
  await find(p, '');
  check('clearing the search shows every example again', (await thumbs(p)) === 43);
  check('nothing was requested from another site with the switch off, after all that', outside.length === 0, outside.slice(0, 3).join(' '));

  /* the switch lets the examples load what they link to (refused here, but asked for) */
  const before = outside.length;
  const sw = p.getByRole('switch', { name: MEDIA }).first();
  await sw.click();
  const asked = await until(p, async () => (await sw.getAttribute('aria-checked')) === 'true' && outside.length > before, 5000);
  check('with the media switch on, the examples ask for their media', !!asked, `${outside.length - before} requests`);
});

/* ---------------------------------------------------------------- an example in the sheet */
test('an example in the sheet', async ({ newPage }) => {
  const outside = [];
  const p = await open(newPage, outside);
  const opener = await openExample(p, 'coffee');
  const sheet = p.getByRole('dialog');
  check('the sheet is named by the example', (await p.getByRole('dialog', { name: 'Coffee Order' }).count()) === 1);
  check('v1.0: the messages are v1.0 messages', /"version": "1\.0"/.test(await firstJson(p)), (await firstJson(p)).slice(0, 40));
  /* the region is named in the page's language; only what the example drew is marked as English */
  const langs = await p.evaluate(() => { const r = document.querySelector('.a2ui-inspector__surface'); const label = document.getElementById(r.getAttribute('aria-labelledby')); return { region: r.closest('[lang]')?.getAttribute('lang') ?? '', name: label?.textContent, nameLang: label?.closest('[lang]')?.getAttribute('lang') ?? '', drawn: [...r.querySelectorAll('[data-a2ui-surface]')].map((c) => c.closest('[lang]')?.getAttribute('lang')) }; });
  check('the screen\'s region is in the page\'s language, what it drew in English', langs.region === pw.LANG && langs.nameLang === pw.LANG && langs.name === L('Agent content', '에이전트 콘텐츠') && langs.drawn.length > 0 && langs.drawn.every((l) => l === 'en'), JSON.stringify(langs));
  const label = () => p.locator('.a2ui-steps__label').textContent();
  /* until the steps' label reads `text`: it says whether it did */
  const labelIs = async (text) => !!(await until(p, async () => (await label()).includes(text)));
  const blocks = () => p.locator('.a2ui-inspector__panel .a2ui-code__block').count();
  check('it opens with every message applied, one JSON block per message', (await label()).includes(appliedAll(3)) && (await blocks()) === 3, `${await label()} · ${await blocks()}`);
  check('the drawn screen is there, with its buttons', await p.locator('.a2ui-inspector__surface').getByRole('button', { name: 'Purchase' }).isVisible());

  /* stepping back to the first message with the keyboard: nothing is drawn yet, and the screen says so. At the first
     message the button stays focused: a press does nothing, and focus does not fall out of the sheet */
  const prev = sheet.getByRole('button', { name: PREV });
  await prev.focus();
  let stepped = true;
  for (const step of [2, 1]) { await p.keyboard.press('Enter'); stepped = stepped && await labelIs(upTo(step, 3)); }
  /* the third press, at the first message: nothing to wait for but the page to be still */
  await p.keyboard.press('Enter');
  await settle(p);
  check('stepping back shows the screen up to that message', stepped && (await label()).includes(upTo(1, 3)) && /createSurface/.test(await p.locator('.a2ui-steps__kind').textContent()), await label());
  check('with no components sent yet, the screen says nothing is drawn', await p.locator('.a2ui-inspector__note').first().isVisible()
    && !(await p.locator('.a2ui-inspector__surface').getByRole('button', { name: 'Purchase' }).count()));
  check('at the first message the previous button says it is unavailable, and keeps the focus in the sheet', (await prev.getAttribute('aria-disabled')) === 'true'
    && await prev.evaluate((e) => e === document.activeElement && !!e.closest('[role="dialog"]')), await p.evaluate(() => document.activeElement?.tagName));
  await p.keyboard.press('Tab');
  const next = sheet.getByRole('button', { name: NEXT });
  check('and Tab moves on to the next button', await until(p, () => isFocused(next)));
  /* a message's heading applies the screen up to it */
  await p.locator('.a2ui-code__head').nth(1).click();
  /* up to the components (Purchase drawn), not yet the data (its Sunrise Coffee, in the last message) */
  const purchase = p.locator('.a2ui-inspector__surface').getByRole('button', { name: 'Purchase' });
  const headed = await labelIs(upTo(2, 3)) && !!(await until(p, async () => await purchase.isVisible() && !(await p.locator('.a2ui-inspector__surface').getByText('Sunrise Coffee').count())));
  check('a message heading applies the screen up to it', headed && (await p.locator('.a2ui-code__head[aria-current="step"]').count()) === 1
    && (await p.locator('.a2ui-code__head').nth(1).getAttribute('aria-current')) === 'step', await label());
  /* its marker is on the start edge: the left here, the right when the text runs right to left */
  const marker = (dir) => p.evaluate((dir) => {
    const box = document.querySelector('.a2ui-inspector__panel .a2ui-code__scroll');
    box.dir = dir;
    const w = [...box.querySelectorAll('.a2ui-code__head')].map((h) => { const s = getComputedStyle(h, '::before'); return s.content === 'none' ? '-' : `${s.borderLeftWidth}|${s.borderRightWidth}`; });
    box.removeAttribute('dir');
    return w.join(' ');
  }, dir);
  const ltr = await marker('ltr'), rtl = await marker('rtl');
  check('only the current message has the marker, on the start edge in either direction', ltr === '- 3px|0px -' && rtl === '- 0px|3px -', `ltr ${ltr} · rtl ${rtl}`);
  const all = sheet.getByRole('button', { name: ALL, exact: true });
  await all.focus();
  await p.keyboard.press('Enter');
  const applied = await labelIs(appliedAll(3));
  check('"All" applies every message again; at the end it and the next button say they are unavailable, and it keeps the focus', applied
    && (await next.getAttribute('aria-disabled')) === 'true' && (await all.getAttribute('aria-disabled')) === 'true'
    && await all.evaluate((e) => e === document.activeElement));
  /* a press would also bring back the agent's messages: with the other tab chosen, it stays chosen */
  const outTab = p.getByRole('tab', { name: OUT }), inTab = p.getByRole('tab', { name: IN });
  await outTab.click();
  const chosen = await until(p, async () => (await outTab.getAttribute('aria-selected')) === 'true');
  await all.focus();
  await p.keyboard.press('Enter');
  /* a press that does nothing: nothing to wait for but the page to be still */
  await settle(p);
  check('a press on an unavailable button does nothing', !!chosen && (await label()).includes(appliedAll(3)) && (await outTab.getAttribute('aria-selected')) === 'true');
  await inTab.click();
  need(await until(p, async () => (await inTab.getAttribute('aria-selected')) === 'true'), 'the agent\'s messages\' tab was not chosen');
  await settle(p);

  /* a press on the screen: what it sends back is shown at once */
  await p.locator('.a2ui-inspector__surface').getByRole('button', { name: 'Purchase' }).click();
  const panelText = () => p.locator('.a2ui-inspector__panel [role="region"]').first().textContent();
  const sent = await until(p, async () => (await outTab.getAttribute('aria-selected')) === 'true' && /purchase/.test(await panelText() ?? ''));
  check('a press switches to what the screen sent, with the action in it', !!sent, ((await panelText()) ?? '').slice(0, 80));

  /* the JSON panels scroll, so they take the keyboard */
  const regions = await p.locator('.a2ui-inspector__panel .a2ui-code__scroll').evaluateAll((l) => l.map((e) => e.tabIndex === 0 && e.getAttribute('role') === 'region' && !!e.getAttribute('aria-label')));
  check('the JSON panel is a named region in the Tab order', regions.length > 0 && regions.every(Boolean));

  /* the copy button says it copied (where the engine lets the page write to the clipboard) */
  if (engine === 'chromium') {
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: pw.ORIGIN });
    await inTab.click();
    need(await until(p, async () => (await inTab.getAttribute('aria-selected')) === 'true'), 'the agent\'s messages\' tab was not chosen');
    await p.locator('.a2ui-inspector__panel .a2ui-code__copy').first().click();
    const said = await until(p, () => p.locator('.sg-toaster').getByText(L('Copied', '복사했어요')).isVisible());
    const copied = await p.evaluate(() => navigator.clipboard.readText()).then((t) => { try { return JSON.parse(t); } catch { return null; } });
    check('copying the JSON copies the three messages and says so', !!said
      && Array.isArray(copied) && copied.length === 3 && 'createSurface' in copied[0]);
  }

  const escGone = await closeAndWait(p);
  /* the focus comes back once the exit has ended */
  check('Escape closes the sheet and focus goes back to the card that opened it', escGone && await until(p, () => isFocused(opener)));

  /* the close button in the header: the way out without a keyboard */
  await opener.click();
  await sheetIn(p);
  await sheet.getByRole('button', { name: CLOSE, exact: true }).click();
  const btnGone = await pw.until(p, () => !document.querySelector('.sg-sheet'), null, { max: 5000 });
  check('the close button closes the sheet and focus goes back to the card that opened it', btnGone && await until(p, () => isFocused(opener)));
  check('nothing was requested from another site in the sheet with the switch off', outside.length === 0, outside.slice(0, 3).join(' '));
});

/* ---------------------------------------------------------------- media in the sheet: off, on, off */
test('media in the sheet', async ({ newPage }) => {
  const outside = [];
  /* the photos are served (a refused one is taken out of the screen), and still counted */
  const p = await open(newPage, outside, 1440, { photos: true });
  await openExample(p, 'movie');
  const sheet = p.getByRole('dialog');
  const mediaIn = p.locator('.a2ui-inspector__surface').locator('img[src^="http"], video[src^="http"]');
  const toggle = sheet.getByRole('switch', { name: MEDIA });
  check('Movie Card with the switch off: no media in the screen, nothing requested from another site, and the screen says what it left out', (await mediaIn.count()) === 0
    && outside.length === 0 && REFUSED.test((await p.locator('.a2ui-inspector__note').allTextContents()).join()), outside.slice(0, 3).join(' '));
  await toggle.click();
  const drew = await until(p, async () => (await toggle.getAttribute('aria-checked')) === 'true' && (await mediaIn.count()) > 0 && outside.length > 0, 5000);
  check('switched on in the sheet, the open example draws its media and asks for it', !!drew, `${await mediaIn.count()} in the screen, ${outside.length} requests`);
  await toggle.click();
  const left = await until(p, async () => (await toggle.getAttribute('aria-checked')) === 'false' && (await mediaIn.count()) === 0);
  await settle(p);
  /* counted from here: what the screen asks for with the switch off (the poster's request, made with it on, has been
     answered by now) */
  outside.length = 0;
  check('switched off again, the media leave the screen', !!left && (await mediaIn.count()) === 0);
  /* and the messages applied once more ask for nothing */
  const label = () => p.locator('.a2ui-steps__label').textContent();
  await sheet.getByRole('button', { name: PREV }).click();
  /* the data (its title, its poster's URL) comes in the last message: stepped back, it leaves the screen */
  const title = screen(p).getByText('Interstellar');
  const back = await until(p, async () => !(await label()).includes(L('messages applied', '모두 적용')) && (await title.count()) === 0);
  await sheet.getByRole('button', { name: ALL, exact: true }).click();
  const again = await until(p, async () => (await label()).includes(L('messages applied', '모두 적용')));
  /* drawn again (the session replays in an effect after the label changes), with the last message: its title back */
  const redrawn = await until(p, async () => (await title.count()) > 0, 5000);
  await settle(p);
  /* watched for a second, on purpose, as the suite did: a request asked for late would show here */
  await p.waitForTimeout(1000);
  check('switched off again, the example asks for nothing more', !!back && !!again && !!redrawn && outside.length === 0 && (await mediaIn.count()) === 0, outside.slice(0, 3).join(' '));
  await closeSheet(p);

  /* the switch does not draw the example again: a tab chosen in Recipe Card stays chosen */
  await openExample(p, 'recipe');
  const tabs = p.locator('.a2ui-inspector__surface');
  const ingredients = tabs.getByRole('tab', { name: 'Ingredients' });
  /* not the tab chosen at first, or keeping it would prove nothing */
  const was = await ingredients.getAttribute('aria-selected');
  await ingredients.click();
  need(await until(p, async () => (await ingredients.getAttribute('aria-selected')) === 'true'), 'the Ingredients tab was not chosen');
  /* the switch must have reached the screen each time: its photo (in the Overview tab, not drawn here) refused with
     the switch off, so the screen's note of what it left out goes, then comes back */
  const refusedNote = p.locator('.a2ui-inspector__note').filter({ hasText: REFUSED });
  const noted = (await refusedNote.count()) === 1;
  await media(p, true);
  const went = await until(p, async () => (await refusedNote.count()) === 0);
  const on = await ingredients.getAttribute('aria-selected');
  await media(p, false);
  const came = await until(p, async () => (await refusedNote.count()) === 1);
  const off = await ingredients.getAttribute('aria-selected');
  /* and the switch reaches the screen as drawn (the note follows the switch alone): back on Overview, its photo is
     refused with the switch off and drawn once it is turned on, the tab still chosen */
  const overview = tabs.getByRole('tab', { name: 'Overview' }), photo = screen(p).locator('img[src^="http"]');
  await overview.click();
  const onOverview = await until(p, async () => (await overview.getAttribute('aria-selected')) === 'true');
  await settle(p);
  const shownOff = !!onOverview && (await photo.count()) === 0;
  await media(p, true);
  const shownOn = await until(p, async () => (await photo.count()) > 0 && await photo.first().evaluate((i) => i.complete && i.naturalWidth > 0), 5000);
  const stayed = await overview.getAttribute('aria-selected');
  check('turning the switch on and off keeps the screen\'s state (Recipe Card\'s chosen tab)', was !== 'true' && noted && !!went && !!came && on === 'true' && off === 'true' && shownOff && !!shownOn && stayed === 'true',
    `${was} → ${on} · ${off}; note ${noted}/${!!went}/${!!came}; Overview's photo off ${shownOff}, on ${!!shownOn}, chosen ${stayed}`);
});

/* ---------------------------------------------------------------- Satin Glass's look, at full size in the sheet */
const screen = (p) => p.locator('.a2ui-inspector__surface');
/* the outermost card of the screen and its inner cards: lifted (a shadow, or in high contrast an outline) and outlined */
const cards = (p) => screen(p).evaluate((s) => [...s.querySelectorAll('.sg-card')].map((c) => {
  const cs = getComputedStyle(c);
  return { outer: !c.parentElement.closest('.sg-card'), outlined: c.classList.contains('sg-card--outlined'), shadow: cs.boxShadow !== 'none', border: parseFloat(cs.borderTopWidth) > 0 };
}));
/* the element that draws a button's words */
const words = (button) => button.evaluate((bt) => { let e = bt; for (;;) { const k = [...e.children].find((c) => c.textContent.trim() === bt.textContent.trim()); if (!k) break; e = k; }
  const cs = getComputedStyle(e); return { weight: cs.fontWeight, size: cs.fontSize, tag: e.tagName.toLowerCase() }; });
/* the screen's corners: compared at full size by the corners suite's rules */
const corners = (p) => p.evaluate(scan, { TOL, MIN, root: '.a2ui-inspector__surface' });
/* the segmented controls a reader sees (the picker also draws a hidden one, to measure) */
const segments = (p) => screen(p).locator('.sg-segmented:not([data-a2ui-probe] *)');

test.describe('Satin Glass\'s look', () => {
  for (const query of ['', '?mode=dark', '?mode=dark&hc=1', '?mode=light&hc=1&rt=1']) test(query || 'light', async ({ newPage }) => {
    const where = query || 'light';
    const p = await open(newPage, [], 1440, { query, drop: THEME });
    await openExample(p, 'coffee');
    const cc = await cards(p);
    const outer = cc.find((c) => c.outer);
    check(`${where}: Coffee Order's outermost card is a surface card, lifted`, !!outer && !outer.outlined && (outer.shadow || outer.border), JSON.stringify(cc));
    const buy = screen(p).getByRole('button', { name: 'Purchase' });
    const w = await words(buy);
    check(`${where}: a button's label is in the control text role (Purchase: 620, 15 px), not a paragraph`, w.weight === '620' && w.size === '15px' && w.tag !== 'p', JSON.stringify(w));
    let c = await corners(p);
    check(`${where}: Coffee Order's corners nest (${c.pairs} compared)`, c.bad.length === 0, c.bad.slice(0, 4).join(' ;; '));
    await closeSheet(p);
    await openExample(p, 'incremental dashboard');
    /* no example nests a Card in a Card (the outline of an inner card is in the unit tests): a card in a weighted
       column of a row is still the outermost, and lifted */
    const ic = await cards(p);
    check(`${where}: Incremental Dashboard's card, in a panel of a row, is a surface card too`, ic.length > 0 && ic.every((x) => x.outer && !x.outlined && (x.shadow || x.border)), JSON.stringify(ic));
    c = await corners(p);
    check(`${where}: Incremental Dashboard's corners nest (${c.pairs} compared)`, c.bad.length === 0, c.bad.slice(0, 4).join(' ;; '));
  });
});

/* (#600) the agent turn replayed at the top of the page is one form: a TextField (the alert's name), a ChoicePicker
   (its severity) and a Slider (the sound's volume) among its fields. The picker's and the slider's labels are field
   labels as the text field's is, in every theme: they were subhead text (14 px, 500, the primary label colour) beside
   field labels, and read as headings. Found by role, each the only one of its role in the form; the label is the
   element that names the control, and its words are the form's own (apps/docs/src/pages/a2ui.tsx) */
const FORM = { field: L('Alert name', '알림 이름'), picker: L('Severity', '심각도'), slider: L('Sound volume', '알림음 크기') };
const labelOf = (control) => control.evaluate((e) => {
  const l = e.labels?.[0] ?? document.getElementById((e.getAttribute('aria-labelledby') ?? '').split(' ')[0]);
  if (!l) return null;
  const c = getComputedStyle(l), box = l.getBoundingClientRect();
  return { text: l.textContent.trim(), shown: box.width > 0 && box.height > 0 && c.visibility === 'visible' && (l.checkVisibility?.({ opacityProperty: true }) ?? true), size: c.fontSize, line: c.lineHeight, weight: c.fontWeight, tracking: c.letterSpacing, colour: c.color };
});
test.describe('a form\'s field labels', () => {
  for (const query of ['?mode=light', '?mode=dark', '?mode=light&hc=1', '?mode=dark&hc=1']) test(query, async ({ newPage }) => {
    const where = query;
    const p = await open(newPage, [], 1440, { query, drop: THEME });
    const form = p.locator('[data-demo="a2ui"] .a2ui-replay');
    await form.scrollIntoViewIfNeeded();
    /* the turn arrives message by message (timers): until its last has, and the slider is drawn */
    need(await pw.until(p, () => { const r = document.querySelector('[data-demo="a2ui"] .a2ui-replay'); return !!r && !r.hasAttribute('aria-busy') && !!r.querySelector('.a2ui-replay__surface [role="slider"]'); }, null, { max: 10000 }), 'the agent turn was not replayed to its end');
    await settle(p);
    const surface = form.locator('.a2ui-replay__surface');
    const controls = { field: surface.getByRole('textbox'), picker: surface.getByRole('radiogroup'), slider: surface.getByRole('slider') };
    const counts = [await controls.field.count(), await controls.picker.count(), await controls.slider.count()];
    need(counts.join() === '1,1,1', `the form should have one text field, one single choice and one slider: ${counts.join()}`);
    const field = await labelOf(controls.field), picker = await labelOf(controls.picker), slider = await labelOf(controls.slider);
    const type = (l) => l && [l.size, l.line, l.weight, l.tracking, l.colour].join(' / ');
    check(`${where}: the text field, the choice and the slider are each named by their own label, which is shown`, [field, picker, slider].every((l) => l && l.shown) && field?.text === FORM.field && picker?.text === FORM.picker && slider?.text === FORM.slider, JSON.stringify({ field, picker, slider }));
    check(`${where}: a ChoicePicker's label has the size, line, weight, tracking and colour of a TextField's label`, !!field && type(picker) === type(field), `${type(picker)} vs ${type(field)}`);
    check(`${where}: a Slider's label has the size, line, weight, tracking and colour of a TextField's label`, !!field && type(slider) === type(field), `${type(slider)} vs ${type(field)}`);
  });
});

/* an image at a card's top, and the whole image */
/* Movie Card opened at full size, its media on and its poster loaded: the poster */
const movie = async (p) => {
  await openExample(p, 'movie');
  await media(p, true);
  const img = screen(p).locator('[data-a2ui-edge] img');
  await img.waitFor();
  need(await loaded(p), 'Movie Card\'s poster did not load');
  await settle(p);
  return img;
};
test.describe('an image at a card\'s top', () => {
  for (const query of ['', '?rm=1']) test(query ? 'reduced motion' : 'default', async ({ newPage }) => {
    const where = query ? 'reduced motion' : 'default';
    const p = await open(newPage, [], 1440, { query, drop: MOTION, photos: true });
    const img = await movie(p);
    const m = await img.evaluate((i) => { const r = i.getBoundingClientRect(), c = i.closest('.sg-card').getBoundingClientRect(); return { left: r.left - c.left, right: c.right - r.right, top: r.top - c.top, w: r.width, h: r.height }; });
    check(`${where}: Movie Card's poster runs to the card's sides and top`, Math.abs(m.left) <= 0.5 && Math.abs(m.right) <= 0.5 && Math.abs(m.top) <= 0.5, JSON.stringify(m));
    check(`${where}: a 2:3 poster is cut to a 4:5 portrait of the card's width, at most 400 px`, m.h <= Math.min(1.25 * m.w, 400) + 0.5 && m.h >= Math.min(1.25 * m.w, 400) - 0.5, JSON.stringify(m));
    const whole = screen(p).getByRole('button', { name: new RegExp(`^${esc(WHOLE)}`) });
    check(`${where}: the cropped poster is a button that opens a dialog`, (await whole.count()) === 1 && (await whole.getAttribute('aria-haspopup')) === 'dialog');
    if (await whole.count()) {
      await whole.click();
      const viewer = p.locator('.sg-media[role="dialog"]');
      await viewer.waitFor({ timeout: 3000 }).catch(() => {});
      /* until the viewer's own picture has loaded and it has come to rest */
      await pw.until(p, () => { const i = document.querySelector('.sg-media[role="dialog"] img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { max: 5000 });
      await settle(p);
      const shown = await viewer.locator('img').first().evaluate((i) => ({ w: i.naturalWidth, h: i.naturalHeight, ratio: i.getBoundingClientRect().width / i.getBoundingClientRect().height })).catch(() => null);
      /* the viewer's own picture loaded (not just its frame, which takes the thumbnail's size) and is the whole 2:3 photo */
      check(`${where}: the media viewer shows the whole poster (2:3)`, await viewer.isVisible() && !!shown && shown.w > 0 && shown.h > 0 && Math.abs(shown.w / shown.h - 2 / 3) < 0.02 && Math.abs(shown.ratio - 2 / 3) < 0.02, JSON.stringify(shown));
      await p.keyboard.press('Escape');
      const closed = await viewer.waitFor({ state: 'hidden', timeout: 5000 }).then(() => true, () => false);
      await settle(p, 300);
      check(`${where}: Escape closes the viewer, the sheet stays open, and the focus goes back to the poster`, closed && !(await viewer.isVisible()) && await p.getByRole('dialog', { name: 'Movie Card' }).isVisible()
        && !!(await until(p, () => isFocused(whole))));
      /* reached with the keyboard, it shows the library's focus ring, inside the card's clip */
      await p.keyboard.press('Shift+Tab');
      need(await until(p, async () => !(await isFocused(whole))), 'Shift+Tab did not move the focus off the poster');
      await p.keyboard.press('Tab');
      await until(p, () => isFocused(whole));
      await settle(p, 300);
      const ring = await whole.evaluate((e) => { const cs = getComputedStyle(e); return { focused: e === document.activeElement, style: cs.outlineStyle, width: cs.outlineWidth, offset: cs.outlineOffset }; });
      check(`${where}: Tab onto the poster shows a focus ring drawn inside it`, ring.focused && ring.style !== 'none' && parseFloat(ring.width) > 0 && parseFloat(ring.offset) < 0, JSON.stringify(ring));
    }
    if (!query) {
      const c = await corners(p);
      check(`Movie Card's corners nest, the poster clipped by the card (${c.pairs} compared)`, c.bad.length === 0 && c.pairs > 0, c.bad.slice(0, 4).join(' ;; '));
    }
  });
});

/* ---------------------------------------------------------------- a short single choice */
test('a short single choice', async ({ newPage }) => {
  const p = await open(newPage, []);
  await openExample(p, 'software');
  const seg = segments(p);
  check('Software Purchase: Annual / Monthly is a segmented control, Annual chosen', (await seg.count()) === 1 && (await seg.getByRole('radio', { name: 'Annual' }).getAttribute('aria-checked')) === 'true');
  /* the control shows the bound value (/billingPeriod), so a choice that stays shown was written to the data model
     and read back (the gallery sends no data model with an action, so it cannot be read from what is sent) */
  await seg.getByRole('radio', { name: 'Monthly' }).click();
  await until(p, async () => (await seg.getByRole('radio', { name: 'Monthly' }).getAttribute('aria-checked')) === 'true');
  await settle(p);
  check('choosing Monthly writes it to the data model: it stays chosen, still a segmented control', (await segments(p).count()) === 1
    && (await seg.getByRole('radio', { name: 'Monthly' }).getAttribute('aria-checked')) === 'true' && (await seg.getByRole('radio', { name: 'Annual' }).getAttribute('aria-checked')) === 'false');
  await closeSheet(p);

  /* Live Invitation Builder: weighted panels in a row, its location as a segmented control while it fits */
  await openExample(p, 'invitation');
  /* the row of weighted panels: its inner width (as drawn, not rounded) and whether they stand on one line or two */
  const row = () => screen(p).evaluate((s) => {
    const panels = [...s.querySelectorAll('[data-a2ui-panel]')];
    let r = panels[0]?.parentElement ?? null;
    while (r && getComputedStyle(r).display === 'contents') r = r.parentElement;
    const cs = r && getComputedStyle(r);
    const inner = r ? r.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) : 0;
    return { n: panels.length, inner: Math.round(inner * 100) / 100, gap: r ? parseFloat(cs.columnGap) || 0 : 0, spare: s.getBoundingClientRect().width - inner,
      min: panels.map((x) => getComputedStyle(x).minWidth), lines: panels.length === 2 && Math.abs(panels[0].getBoundingClientRect().top - panels[1].getBoundingClientRect().top) > 1 ? 2 : 1 };
  });
  /* the screen given the width that makes the row's inner width the one asked for: until the row has it, then still */
  const widthTo = async (target) => {
    const { spare } = await row();
    await screen(p).evaluate((s, w) => { s.style.flex = 'none'; s.style.maxWidth = 'none'; s.style.width = `${w}px`; }, target + spare);
    await until(p, async () => (await row()).inner === target);
    await settle(p);
    return row();
  };
  const r0 = await row();
  const edge = 2 * 240 + r0.gap;
  check('Live Invitation Builder: two weighted panels, each at least 15rem or the row', r0.n === 2 && r0.min.every((x) => /^min\(240px, 100%\)$/.test(x)), JSON.stringify(r0));
  const seq = [];
  for (const t of [edge - 1, edge, edge - 1, edge]) { const r = await widthTo(t); seq.push(`${r.inner}:${r.lines}`); }
  check(`the row stacks the panels below ${edge} px and puts them side by side from it, both ways`, seq.join(' ') === `${edge - 1}:2 ${edge}:1 ${edge - 1}:2 ${edge}:1`, seq.join(' '));
  await screen(p).evaluate((s) => { s.style.width = ''; s.style.flex = ''; s.style.maxWidth = ''; });
  await until(p, async () => (await row()).inner === r0.inner);
  await settle(p);
  const loc = () => screen(p).evaluate((s) => [...s.querySelectorAll('.sg-segmented')].some((x) => !x.closest('[data-a2ui-probe]') && /Grand Ballroom/.test(x.textContent)));
  check('at the sheet\'s width the location is a segmented control', await loc());
});

test.describe('a short single choice, narrow', () => {
  for (const width of [390, 320]) test(`${width} px`, async ({ newPage }) => {
    const q = await open(newPage, [], width);
    await openExample(q, 'invitation');
    const o = await q.evaluate(() => { const s = document.querySelector('.a2ui-inspector__surface'); const i = document.querySelector('.a2ui-inspector');
      return { page: document.documentElement.scrollWidth - innerWidth, inspector: i.scrollWidth - i.clientWidth, screen: s.scrollWidth - s.clientWidth,
        seg: [...s.querySelectorAll('.sg-segmented')].some((x) => !x.closest('[data-a2ui-probe]') && /Grand Ballroom/.test(x.textContent)), chips: ([...s.querySelectorAll('[role="radiogroup"]')].find((g) => !g.closest('[data-a2ui-probe]') && /Grand Ballroom/.test(g.textContent))?.querySelectorAll('.sg-chip').length ?? 0) >= 3 }; });
    check(`at ${width} px Live Invitation Builder does not scroll sideways, and the location is chips`, o.page <= 0 && o.inspector <= 1 && o.screen <= 1 && !o.seg && o.chips, JSON.stringify(o));
  });
});

/* the layout as the catalog means it: rows on one line, images at their own size, a table, spread rows, a blocked button */
const rect = (loc) => loc.evaluate((e) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height }; });
test('the layout as the catalog means it', async ({ newPage }) => {
  const p = await open(newPage, [], 1440, { photos: true });
  /* the table in the grid's scaled-down card settles: its width and height hold still (it once measured in screen and
     layout pixels at once, and under the card's 0.58 scale went on resizing) */
  await find(p, 'financial');
  const thumb = p.locator('.a2ui-thumb__frame [data-a2ui-table]').first();
  await thumb.waitFor();
  await settle(p);
  const samples = [];
  /* watched for a second, on purpose: ten readings 100 ms apart, where a table that resizes itself shows */
  for (let i = 0; i < 10; i++) { samples.push(await thumb.evaluate((t) => `${t.style.getPropertyValue('--a2ui-table-min')}/${Math.round(t.getBoundingClientRect().height * 10) / 10}`)); await p.waitForTimeout(100); }
  check('the table in the grid\'s scaled-down card holds still', samples.every((x) => x === samples[0]), samples.join(' '));
  await find(p, '');
  /* Financial Data Grid: one table, its columns in line with its header, no amount split, scrolling sideways */
  await openExample(p, 'financial');
  const grid = await screen(p).evaluate((s) => {
    const t = s.querySelector('[data-a2ui-table]');
    const rows = [...s.querySelectorAll('.sg-stack--row')].filter((r) => r.style.minWidth.includes('table-min'));
    const lefts = rows.map((r) => [...r.children].map((c) => { const x = getComputedStyle(c).display === 'contents' ? c.firstElementChild : c; return Math.round(x.getBoundingClientRect().left * 2) / 2; }));
    /* each amount on one line: its text's line boxes */
    const amounts = [...s.querySelectorAll('p, span')].filter((e) => /^-?\$?[\d,]+\.\d+%?$/.test(e.textContent.trim()) && e.children.length === 0);
    /* each on one line, and drawn: a hidden amount has no line at all */
    const split = amounts.filter((e) => { const r = document.createRange(); r.selectNodeContents(e); return new Set([...r.getClientRects()].filter((x) => x.width).map((x) => Math.round(x.top))).size !== 1; }).map((e) => e.textContent);
    const mask = t ? getComputedStyle(t).maskImage || getComputedStyle(t).webkitMaskImage : '';
    return { table: !!t, scrolls: t ? t.scrollWidth > t.clientWidth + 1 : false, mask, fade: +(/rgb\(0, 0, 0\) calc\(100% - ([\d.]+)px\), rgba\(0, 0, 0, 0\)\)$/.exec(mask)?.[1] ?? 0), rows: rows.length, lefts, amounts: amounts.length, split };
  });
  /* the far edge's fade is there: from opaque to clear, over more than no width */
  check('Financial Data Grid: four rows of one table, scrolling sideways in a 486 px surface, its far edge faded', grid.table && grid.rows === 4 && grid.scrolls && /gradient/.test(grid.mask) && grid.fade > 0, JSON.stringify({ ...grid, lefts: undefined }));
  /* the fixture's four columns in every row, so rows short of some cannot pass as in line */
  check('its columns stay in line from the header through every row', grid.lefts.length === 4 && grid.lefts.every((l) => l.length === 4 && JSON.stringify(l) === JSON.stringify(grid.lefts[0])), JSON.stringify(grid.lefts));
  /* the fixture's nine amounts (three rows of price, change and market value), each read */
  check('no amount is split across lines', grid.amounts === 9 && grid.split.length === 0, `${grid.amounts} amounts; ${grid.split.join(', ')}`);
  /* nothing inside the table scrolls sideways on its own: a gesture would catch on it and stop (its list's padding
     once left the rows 8 px of room to scroll) */
  const inner = await screen(p).locator('[data-a2ui-table]').evaluate((t) => [...t.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1).map((e) => `${e.tagName}:${e.scrollWidth - e.clientWidth}`));
  check('nothing inside the table scrolls sideways on its own', inner.length === 0, inner.join(', '));
  /* scrolling it sideways (a trackpad's run of wheel events) writes nothing to the rows: no measuring, no new render
     (no style written, no row put in or taken out)
     (a write mid-scroll stops the trackpad's momentum), and it moves one way, to the end */
  const table = screen(p).locator('[data-a2ui-table]');
  await table.evaluate((t) => { window.__writes = 0; window.__mo = new MutationObserver((l) => { window.__writes += l.filter((m) => m.type === 'childList' || m.target !== t).length; }); window.__mo.observe(t, { attributes: true, childList: true, subtree: true, attributeFilter: ['style'] }); t.scrollLeft = 0; });
  const tr = await rect(table);
  await p.mouse.move(tr.l + tr.w / 2, tr.t + tr.h / 2);
  const lefts = [];
  /* a trackpad's pace, on purpose: wheel events 30 ms apart */
  for (let i = 0; i < 12; i++) { await p.mouse.wheel(30, 0); await p.waitForTimeout(30); lefts.push(Math.round(await table.evaluate((t) => t.scrollLeft))); }
  /* the last wheel event's scroll and what it led to, done */
  await settle(p, 300);
  const scroll = await table.evaluate((t) => { window.__mo.disconnect(); return { writes: window.__writes, end: t.scrollWidth - t.clientWidth, at: t.scrollLeft }; });
  /* a table that scrolls is a named region in the Tab order; the arrow keys scroll it; a flick past its end stays in it */
  const region = await table.evaluate((t) => ({ role: t.getAttribute('role'), name: t.getAttribute('aria-label'), tab: t.tabIndex, contain: getComputedStyle(t).overscrollBehaviorX }));
  await table.evaluate((t) => { t.scrollLeft = 0; });
  await table.focus(); await p.keyboard.press('ArrowRight');
  /* until the key's scroll has begun, and then run out */
  await until(p, () => table.evaluate((t) => t.scrollLeft > 0));
  await settle(p, 300);
  const keyed = await table.evaluate((t) => t.scrollLeft);
  check('a table that scrolls is a named region in the Tab order, scrolled by the arrow keys, and holds a flick at its end',
    region.role === 'region' && region.name === SCROLL_TABLE && region.tab === 0 && region.contain === 'contain' && keyed > 0, JSON.stringify({ ...region, keyed }));
  await table.evaluate((t) => { t.scrollLeft = t.scrollWidth; });
  check('scrolling the table sideways writes nothing to its rows, and moves one way to its end', scroll.writes === 0 && scroll.end > 0 && lefts.some((x) => x > 0 && x < scroll.end) && lefts.every((x, i) => !i || x >= lefts[i - 1]) && Math.abs(scroll.at - scroll.end) < 1,
    JSON.stringify({ ...scroll, lefts }));
  await closeSheet(p);

  /* Music Player: the track and the times span the card; the glyphs sit in the middle of their buttons */
  await openExample(p, 'music');
  const music = await screen(p).evaluate((s) => {
    const card = s.querySelector('.sg-card__body').getBoundingClientRect(), pad = parseFloat(getComputedStyle(s.querySelector('.sg-card__body')).paddingLeft);
    const slider = s.querySelector('.sg-slider').getBoundingClientRect();
    const times = [...s.querySelectorAll('.sg-stack--row')].find((r) => /\d:\d\d.*\d:\d\d/.test(r.textContent)).getBoundingClientRect();
    const glyphs = [...s.querySelectorAll('.sg-button svg')].map((g) => { const b = g.closest('.sg-button').getBoundingClientRect(), r = g.getBoundingClientRect();
      return Math.max(Math.abs((r.left + r.right) / 2 - (b.left + b.right) / 2), Math.abs((r.top + r.bottom) / 2 - (b.top + b.bottom) / 2)); });
    return { inner: card.width - 2 * pad, slider: slider.width, times: times.width, glyphs: glyphs.length, off: Math.max(...glyphs) };
  });
  check('Music Player: the track and the times span the card', Math.abs(music.slider - music.inner) < 1 && Math.abs(music.times - music.inner) < 1, JSON.stringify(music));
  /* a check over no glyphs proves nothing (Math.max of none is -Infinity) */
  check('its glyphs sit in the middle of their buttons (within 1 px)', music.glyphs >= 3 && music.off <= 1, JSON.stringify(music));
  await closeSheet(p);

  /* Track List: a 50 px cover stays 50 px, beside its title */
  await openExample(p, 'track list');
  await media(p, true);
  const coversIn = await loaded(p, 3);
  await settle(p);
  const covers = await screen(p).locator('img').evaluateAll((l) => l.map((i) => [Math.round(i.getBoundingClientRect().width), Math.round(i.getBoundingClientRect().height)]));
  check('Track List: each 50 px cover stays 50 px', coversIn && covers.length === 3 && covers.every(([w, h]) => w === 50 && h === 50), JSON.stringify(covers));
  await closeSheet(p);

  /* Calendar Day: the date column starts at the top of its row (the catalog's stretch) */
  await openExample(p, 'calendar');
  const day = await screen(p).evaluate((s) => { const d = [...s.querySelectorAll('*')].find((e) => !e.children.length && e.textContent.trim() === '28'); const row = d.closest('.sg-stack--row'); return { col: d.closest('.sg-stack').getBoundingClientRect().top, row: row.getBoundingClientRect().top }; });
  check('Calendar Day: the date column starts at the top of its row', Math.abs(day.col - day.row) < 1, JSON.stringify(day));
  await closeSheet(p);

  /* Countdown: three numbers spread over 3 × 6rem, centred */
  await openExample(p, 'countdown');
  const cd = await screen(p).evaluate((s) => { const r = [...s.querySelectorAll('.sg-stack--row')].find((x) => /Days/.test(x.textContent)).getBoundingClientRect(), c = s.querySelector('.sg-card__body').getBoundingClientRect(); return { w: r.width, off: (r.left + r.right) / 2 - (c.left + c.right) / 2 }; });
  check('Countdown: the numbers spread over 288 px, centred', Math.abs(cd.w - 288) < 1 && Math.abs(cd.off) < 1, JSON.stringify(cd));
  await closeSheet(p);

  /* Contact Card: the contact rows stay a centred block */
  await openExample(p, 'contact');
  const cc = await screen(p).evaluate((s) => { const phone = [...s.querySelectorAll('.sg-stack--row')].find((x) => /\(555\)/.test(x.textContent)); const block = phone.parentElement.closest('.sg-stack').getBoundingClientRect(), c = s.querySelector('.sg-card__body').getBoundingClientRect(); return { off: (block.left + block.right) / 2 - (c.left + c.right) / 2, w: block.width, card: c.width }; });
  check('Contact Card: the contact rows stay a centred block', Math.abs(cc.off) < 1 && cc.w < cc.card - 40, JSON.stringify(cc));
  await closeSheet(p);

  /* Login Form: a blocked Sign in says nothing until pressed; a press sends nothing, says why and goes to Email */
  for (const how of ['pointer', 'keyboard']) {
    await openExample(p, 'login form');
    const signIn = screen(p).getByRole('button', { name: 'Sign in', exact: true });
    /* the reason, as the element that describes the button (its text is in parts, each in its language: #453) */
    const why = (look) => signIn.evaluate((b, look) => { const e = (b.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)).find((x) => x?.textContent === 'Please fix errors before signing in'); return !!e && (look === 'quiet' ? !!e.closest('.sg-visually-hidden') : !e.closest('.sg-visually-hidden') && e.getBoundingClientRect().height > 0); }, look);
    const quiet = await why('quiet');
    /* before the press: the reason not shown, no field's error, nothing sent */
    const outTab = p.getByRole('tab', { name: OUT });
    /* the fields' errors shown (one in the page but hidden counts as none) */
    const fieldErrors = async () => [await screen(p).getByText('Email is required', { exact: false }).filter({ visible: true }).count(), await screen(p).getByText('Password is required', { exact: false }).filter({ visible: true }).count()];
    const before = { shown: await why('shown'), errors: await fieldErrors(), sent: (await outTab.textContent()).trim() };
    const linked = await signIn.evaluate((b) => (b.getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent).join(' '));
    if (how === 'pointer') { const r = await rect(signIn); await p.mouse.click(r.l + r.w / 2, r.t + r.h / 2); } else { await signIn.focus(); await p.keyboard.press('Enter'); }
    /* until the press has moved the focus off the button and the reason is shown, then still */
    await until(p, async () => !(await isFocused(signIn)) && await why('shown'));
    await settle(p);
    const after = await p.evaluate(() => ({ focus: document.activeElement?.id ? document.querySelector(`label[for="${document.activeElement.id}"]`)?.textContent : document.activeElement?.tagName }));
    const shown = await why('shown');
    const errors = await fieldErrors();
    /* and says it, with how many fields need attention, in the live region beside the button */
    const said = await signIn.evaluate((b) => b.parentElement.querySelector('[aria-live="polite"]')?.textContent ?? '');
    /* a press that sends shows what it sent at once (the other tab): this one stays on the agent's messages */
    /* and sends nothing: the tab of what the screen sent counts none (its count is shown from the first) */
    const sent = await outTab.getAttribute('aria-selected'), stream = (await outTab.textContent()).trim();
    check(`Login Form (${how}): a blocked Sign in shows no reason until pressed, but says it to a screen reader`, quiet && /Please fix errors/.test(linked) && (await signIn.getAttribute('aria-disabled')) === 'true', linked);
    check(`Login Form (${how}): a press sends nothing, shows why and the fields' errors, and moves to Email`, !before.shown && before.errors.every((n) => n === 0) && shown && errors.every((n) => n > 0) && after.focus === 'Email' && sent === 'false' && stream === before.sent && !/\d/.test(stream)
      && /Please fix errors before signing in \d+ fields? needs? attention\./.test(said), JSON.stringify({ before, shown, errors, after, sent, stream, said }));
    await closeSheet(p);
  }
});

test('the layout at 390 px', async ({ newPage }) => {
  /* at 390 px: Chat Message's avatar stays beside its name and message */
  const q = await open(newPage, [], 390, { photos: true });
  await openExample(q, 'chat');
  await media(q, true);
  need(await loaded(q), 'Chat Message\'s avatar did not load');
  await settle(q);
  const chat = await screen(q).evaluate((s) => { const a = s.querySelector('img').getBoundingClientRect(), n = [...s.querySelectorAll('p')].find((e) => /Mike Chen/.test(e.textContent)).getBoundingClientRect(); return { beside: a.right <= n.left, sameLine: a.top < n.bottom }; });
  check('Chat Message at 390 px: the avatar stays beside its name and message', chat.beside && chat.sameLine, JSON.stringify(chat));
  await closeSheet(q);
  /* Track List at 390 px: the 50 px cover is a feature image by default, so the title Column beside it may go below
     it under 15rem; at a phone's width it still has room, and each title stays beside its cover (#98 review) */
  await openExample(q, 'track list');
  await media(q, true);
  const coversIn = await loaded(q, 3);
  await settle(q);
  const tracks = await screen(q).evaluate((s) => [...s.querySelectorAll('img')].map((i) => {
    const a = i.getBoundingClientRect(), row = i.closest('.sg-stack--row');
    const texts = [...row.querySelectorAll('p')].map((e) => e.getBoundingClientRect()).filter((r) => r.left >= a.right - 1);
    return { beside: texts.length >= 2, sameLine: texts.every((r) => r.top < a.bottom), surface: Math.round(s.getBoundingClientRect().width) };
  }));
  check('Track List at 390 px: each title and duration stay beside the cover', coversIn && tracks.length === 3 && tracks.every((x) => x.beside && x.sameLine), JSON.stringify(tracks));
});

/* the nested corners of the examples with images, tabs and panels */
test('nested corners at full size', async ({ newPage }) => {
  const p = await open(newPage, [], 1440, { photos: true });
  let compared = 0;
  for (const name of ['recipe', 'invitation']) {
    await openExample(p, name);
    if (name === 'recipe') { await media(p, true); need(await loaded(p), 'Recipe Card\'s photo did not load'); await settle(p); }
    const c = await corners(p);
    compared += c.pairs;
    /* neither example draws a painted box in a card's corner (Recipe Card's photo sits in its tabs, inside the card's
       padding), so each compares no pairs today: this catches a box that comes to sit there. That corners are compared
       at all is held by Movie Card's poster (here and in its own test, more than none) and the total below */
    check(`${name === 'recipe' ? 'Recipe Card' : 'Live Invitation Builder'}: corners nest at full size (${c.pairs} compared)`, c.bad.length === 0, c.bad.slice(0, 4).join(' ;; '));
    if (name === 'recipe') await media(p, false);
    await closeSheet(p);
  }
  /* Movie Card's poster, flush in the card's top corners: the suite added up the pairs of every block, and only it
     compared any, so it is measured here for the total */
  await movie(p);
  compared += (await corners(p)).pairs;
  /* a check that compares nothing proves nothing. Few boxes in these examples sit in a card's corner: most of what a
     card holds is text, and the card's padding (14 / 16 px) is under its radius only where something painted starts
     there; the edge photo, flush in the card's top corners, is compared each time */
  check('corners were compared in the examples at full size', compared >= 2, `${compared} pairs`);
});

/* ---------------------------------------------------------------- phone width */
test('phone width', async ({ newPage }) => {
  const p = await open(newPage, [], 390);
  const cols = await p.evaluate(() => getComputedStyle(document.querySelector('.a2ui-grid')).gridTemplateColumns.split(' ').length);
  const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  check('at 390 px the grid has two columns and the page does not scroll sideways', cols === 2 && over <= 0, `${cols} columns, ${over} px over`);
  const h = await p.locator('.a2ui-thumb__frame').first().evaluate((e) => e.getBoundingClientRect().height);
  check('at 390 px the cards\' pictures are 132 px tall', Math.abs(h - 132) < 0.5, `${h} px`);
  await p.locator('.a2ui-thumb__open').first().click();
  await sheetIn(p);
  const fit = await p.evaluate(() => { const s = document.querySelector('.a2ui-inspector'); return s ? s.scrollWidth <= s.clientWidth + 1 : false; });
  check('at 390 px an opened example fits the sheet\'s width', fit);
});

/* ---------------------------------------------------------------- tokens long for a word (#100) */
/* the lab page's Chat Message and Contact Card, given a long URL, ID and email address, in surfaces of 320 and 390 px:
   nothing runs out of the card, the tokens wrap inside it, and a short label beside a long sentence stays one word
   on one line while the sentence wraps */
test('tokens long for a word', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 1000 } });
  await p.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
  await p.goto(`${pw.GALLERY}/${withQ()}#/lab`); await p.waitForSelector('[data-lab="a2ui-long-390"] [data-a2ui-surface]');
  for (const w of [320, 390]) {
    const box = p.locator(`[data-lab="a2ui-long-${w}"]`);
    await box.scrollIntoViewIfNeeded(); await settle(p);
    const m = await box.evaluate((root) => {
      /* each against its own card (surface): nothing of it outside */
      const surfaces = [...root.querySelectorAll('[data-a2ui-surface]')];
      const out = surfaces.flatMap((sf) => {
        const card = (sf.querySelector('.sg-card') ?? sf).getBoundingClientRect();
        return [...sf.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.right > card.right + 0.5 || r.left < card.left - 0.5); }).map((e) => String(e.className || e.tagName));
      });
      const lines = (el) => { if (!el) return 0; const rg = document.createRange(); rg.selectNodeContents(el); return new Set([...rg.getClientRects()].filter((r) => r.width).map((r) => Math.round(r.top))).size; };
      const find = (re) => [...root.querySelectorAll('*')].find((e) => e.children.length === 0 && re.test(e.textContent));
      const email = find(/konstantinopoulou/), row = email?.closest('.sg-stack--row'), icon = row?.querySelector('svg')?.getBoundingClientRect(), er = email?.getBoundingClientRect();
      return { surfaces: surfaces.length, out: out.slice(0, 3), status: lines(find(/^Status:$/)), sentence: lines(find(/^Waiting for/)), email: lines(email), url: lines(find(/^https:\/\/ci\./)), id: lines(find(/^ORD-2026/)),
        iconBeside: !!icon && !!er && icon.right <= er.left + 0.5 && icon.top < er.bottom };
    });
    /* both examples drawn, or nothing outside a card proves nothing */
    check(`A2UI long tokens at ${w} px: nothing runs out of its card; the URL wraps inside it, the ID and the email fit, the email beside its icon (#100)`,
      m.surfaces >= 2 && m.out.length === 0 && m.url >= 2 && m.id >= 1 && m.email >= 1 && (w > 360 || m.email >= 2) && m.iconBeside, JSON.stringify(m));
    check(`A2UI long tokens at ${w} px: a short label beside a long sentence stays whole on one line (#100)`, m.status === 1 && m.sentence >= 2, JSON.stringify({ status: m.status, sentence: m.sentence }));
  }
});
