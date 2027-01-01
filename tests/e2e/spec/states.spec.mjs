// One task's states (#891, R-503), on the gallery's States of a task page, and the sizes the Icons guide gives.
//   · table: a refresh keeps the rows, a failure comes over them, Retry keeps the focus, one request at a time
//   · table: an empty list, or a search with no match, stays in view while it is refreshed and when that fails
//   · the card, the composer and what is under them do not move between the states, at 1280 and 390 px
//   · conversation: checking for messages keeps what was sent and loaded, whichever answer comes first
//   · conversation: a send and earlier messages fail and are retried in their own places, a failed send is announced
//   · the answer is the one chosen when it was asked for; choosing a state gives up what was asked
//   · every icon in the Icons guide is drawn at the size in its row
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/states.spec.mjs; or by hand against a served docs build:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/states -g 'table'
// components: Banner, Button, Chip, ChipGroup, Composer, IconButton, List, ListItem, SearchField, SegmentedControl, Skeleton, Stat, TabBar, Tag, TextField   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
// covers: css, data, feedback, conversation
import { test, check, withQ, pw, hook } from '../fixtures.mjs';

const open = async (newPage, which, width = 1280) => {
  const p = await newPage({ viewport: { width, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1')}#/states`);
  const demo = p.locator(`[data-demo="states-${which}"]`);
  await demo.waitFor();
  const at = (m) => p.waitForFunction(([w, x]) => document.querySelector(`[data-demo="states-${w}"]`).dataset.moment === x, [which, m], { timeout: 8000 });
  return {
    p, demo, at,
    answer: (a) => p.locator(`.states__answer [data-case="${a}"]`).click(),
    refresh: hook(demo, 'button', 'refresh'), retry: hook(demo, 'button', 'retry'),
    said: (which_ = 'said') => demo.locator(`[role="status"][data-case="${which_}"]`).textContent(),
    show: async (m) => { await hook(demo, 'radio', `show-${m}`).click(); await at(m); },
  };
};
const rows = (demo) => demo.locator('.sg-table tbody tr:not([aria-hidden])').count();
const focused = (p) => p.evaluate(() => document.activeElement?.dataset.case ?? document.activeElement?.tagName);

test('table: a refresh keeps the rows, then each answer', async ({ newPage }) => {
  const { p, demo, at, answer, refresh, retry, said } = await open(newPage, 'table');
  await answer('fail');
  await refresh.click(); await at('refresh');
  check('the rows stay while it loads, marked busy', await rows(demo) === 6 && await demo.locator('.sg-table[aria-busy="true"]').count() === 1, `${await rows(demo)} rows`);
  check('the live region is outside the busy part', await demo.evaluate((d) => Boolean(d.querySelector('[aria-busy="true"]')) && !d.querySelector('[data-case="said"]').closest('[aria-busy]')));
  check('Refresh says it cannot be pressed', await refresh.getAttribute('aria-disabled') === 'true');
  /* the answer is the one chosen when it was asked for */
  await answer('some');
  await at('stale');
  check('a failed refresh keeps the rows and says so, with the time they are from', await rows(demo) === 6 && await demo.locator('.sg-banner').count() === 1 && (await said()).includes('10:42'), await said());
  check('the result is in one live region', await demo.evaluate((d) => [...d.querySelectorAll('[role="status"], [role="alert"], [aria-live]')].filter((e) => e.textContent.trim()).length === 1));
  await retry.focus(); await p.keyboard.press('Enter');
  await at('refresh');
  check('Retry: the focus is on Refresh, the notice stays until the answer', await focused(p) === 'refresh' && await demo.locator('.sg-banner').count() === 1, await focused(p));
  /* neither asks again, and a Retry that cannot be pressed keeps the focus until the notice goes */
  await p.keyboard.press('Enter'); await retry.focus(); await p.keyboard.press('Enter');
  check('a second Retry does nothing', await focused(p) === 'retry', await focused(p));
  await at('done');
  check('then the notice is gone, the time is one answer later and the focus is on Refresh', await demo.locator('.sg-banner').count() === 0 && (await said()).includes('10:43') && await focused(p) === 'refresh', `${await said()} ${await focused(p)}`);
  await answer('nothing');
  await refresh.click(); await at('none');
  check('nothing came: the empty state', await demo.locator('.sg-empty').count() === 1 && await rows(demo) === 0);
});

test('table: an empty view stays while it is refreshed', async ({ newPage }) => {
  const { p, demo, at, answer, refresh, said, show } = await open(newPage, 'table');
  await show('none');
  await answer('fail');
  const clear = hook(demo, 'button', 'clear'), skeletons = () => demo.locator('.sg-skeleton').count();
  await refresh.click(); await at('refresh');
  check('empty, refreshing: still the empty state, the progress on Refresh', await demo.locator('.sg-empty').count() === 1 && await skeletons() === 0 && await refresh.getAttribute('data-loading') === 'true');
  await at('stale');
  check('empty, the refresh failed: the notice, and not a search to clear', await demo.locator('.sg-banner').count() === 1 && await clear.count() === 0 && await demo.locator('.sg-empty').count() === 1);
  await show('done');
  await demo.getByRole('searchbox').fill('zzz');
  await refresh.click(); await at('refresh');
  check('no match, refreshing: Clear search stays', await clear.count() === 1 && await skeletons() === 0);
  await at('stale');
  /* the failure first, though a search is on; then the search, once it is changed */
  const failure = await said();
  check('a refresh that failed during a search is said', failure.includes('10:42'), failure);
  await demo.getByRole('searchbox').fill('P-2');
  check('a changed search is said after it', await said() !== failure && /\b3\D/.test(await said()) && await rows(demo) === 3, await said());
  await demo.getByRole('searchbox').fill('zzz');
  check('the same search again does not say the old failure again', await said() !== failure && !(await said()).includes('10:42'), await said());
  await answer('fail');
  await refresh.click(); await at('refresh');
  await clear.focus();
  await at('stale');
  check('Clear search stays, and so does the focus on it', await focused(p) === 'clear', await focused(p));
  await answer('nothing');
  await refresh.click(); await at('refresh');
  await clear.focus();
  await at('none');
  check('Clear search gone with the last rows: the focus is in the field', await focused(p) === 'INPUT', await focused(p));
  await show('done');
  await clear.click();
  check('Clear search brings the rows back and focuses the field', await rows(demo) === 6 && await focused(p) === 'INPUT', await focused(p));
});

test('table: a failed first load is retried', async ({ newPage }) => {
  const { p, demo, at, retry, show } = await open(newPage, 'table');
  await show('failed');
  await retry.focus(); await p.keyboard.press('Enter');
  await at('first');
  check('skeleton rows, the focus on Refresh', await focused(p) === 'refresh' && await demo.locator('.sg-table .sg-skeleton').count() > 0, await focused(p));
  await at('done');
  check('then the rows', await rows(demo) === 6);
});

for (const width of [1280, 390]) test(`nothing around the content moves, ${width} px`, async ({ newPage }) => {
  for (const which of ['table', 'conversation']) {
    const { p, demo, show } = await open(newPage, which, width);
    const got = [];
    for (const m of ['first', 'failed', 'none', 'done', 'refresh', 'stale']) {
      await show(m);
      got.push(await demo.evaluate((d) => {
        const top = d.getBoundingClientRect().top, field = d.querySelector('textarea, input[type="search"]');
        const next = [...document.querySelectorAll('main section')].filter((e) => !d.contains(e)).map((e) => e.getBoundingClientRect().top - top).filter((y) => y > 0)[0];
        return [d.querySelector('.sg-card').getBoundingClientRect().height, field.getBoundingClientRect().top - top, next ?? 0].map(Math.round).join('/');
      }));
      const over = await demo.evaluate((d) => { const a = d.querySelector('.states__area'), c = a.firstElementChild; return c.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom; });
      check(`${which}, ${m}: the content ends inside its area`, over <= 1, `${over}px past it`);
    }
    check(`${which}: one card height, one place for the field and for what follows`, new Set(got).size === 1, got.join(' '));
    check(`${which}: nothing wider than the page`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.close();
  }
});

const texts = (demo) => demo.locator('.sg-message').evaluateAll((ms) => ms.map((m) => m.querySelector('.sg-message__text').textContent));
const older = (demo) => demo.locator('.sg-messagelist__load');

test('conversation: checking for messages keeps what was sent and loaded', async ({ newPage }) => {
  /* the earlier messages asked for before the check, and after it */
  for (const first of ['older', 'check']) {
    const { p, demo, at, refresh } = await open(newPage, 'conversation');
    const load = (await older(demo).textContent()).trim(), before = await texts(demo);
    await demo.getByRole('textbox').fill('zebra'); await p.keyboard.press('Enter');
    if (first === 'older') { await older(demo).click(); await refresh.click(); } else { await refresh.click(); await older(demo).click(); }
    await at('refresh');
    await demo.getByRole('textbox').focus();
    await p.waitForFunction(() => document.querySelectorAll('[data-demo="states-conversation"] .sg-message').length === 6, null, { timeout: 8000 }).catch(() => {});
    await at('done');
    const got = await texts(demo), who = (await demo.locator('.sg-message').evaluateAll((ms) => ms.map((m) => (m.classList.contains('sg-message--user') ? 'user' : 'assistant')))).join(' ');
    check(`${first} first: two earlier, two, the one sent and the new one, in order`, got.length === 6 && got[2] === before[0] && got[3] === before[1] && got[4] === 'zebra' && new Set(got).size === 6 && who === 'user assistant user assistant user assistant', got.join(' | '));
    check(`${first} first: the focus stays in the message field`, await focused(p) === 'TEXTAREA', await focused(p));
    check(`${first} first: no earlier messages left to load`, await demo.getByRole('button', { name: load, exact: true }).count() === 0, load);
    await p.close();
  }
});

test('conversation: a send and earlier messages, failed and retried in place', async ({ newPage }) => {
  const { p, demo, answer, said } = await open(newPage, 'conversation');
  await answer('fail');
  await demo.getByRole('textbox').fill('zebra'); await p.keyboard.press('Enter');
  const mine = demo.locator('.sg-message').filter({ hasText: 'zebra' });
  await mine.getByRole('button').waitFor();
  check('the failed message stays with its Retry, and is announced', await mine.count() === 1 && (await said('delivery')) !== '', await said('delivery'));
  await older(demo).click();
  await demo.locator('.sg-messagelist__status > svg').waitFor();
  check('earlier messages failed in the list, the conversation did not', await demo.getAttribute('data-moment') === 'done');
  await answer('some');
  await older(demo).click();
  await p.waitForFunction(() => document.querySelectorAll('[data-demo="states-conversation"] .sg-message').length === 5);
  await mine.getByRole('button').click();
  check('sending again: the last announcement is taken back', await said('delivery') === '');
  await p.waitForFunction(() => document.querySelector('[data-demo="states-conversation"] [data-case="delivery"]').textContent !== '');
  check('sent after the retry, in its place', await mine.locator('.sg-message__status').count() === 0 && (await texts(demo)).at(-1) === 'zebra');
});

test('conversation: two failures are both said, and a long draft leaves the empty view whole', async ({ newPage }) => {
  const { p, demo, answer, at, refresh, said, show } = await open(newPage, 'conversation', 390);
  await answer('fail');
  for (const m of ['one', 'two']) { await demo.getByRole('textbox').fill(m); await p.keyboard.press('Enter'); await p.waitForTimeout(400); }
  const heard = new Set();
  await demo.locator('.sg-message__status svg').first().waitFor();
  for (let i = 0; i < 20; i += 1) { const x = await said('delivery'); if (x) heard.add(x); await p.waitForTimeout(100); }
  check('each failure changes what is said', heard.size === 2, [...heard].join(' | '));
  await show('none');
  await demo.getByRole('textbox').fill('a\nb\nc\nd\ne\nf\ng\nh');
  await refresh.click(); await at('stale');
  const fit = await demo.evaluate((d) => { const a = d.querySelector('.states__area'), r = a.getBoundingClientRect(), b = d.querySelector('.sg-banner').getBoundingClientRect(), c = d.querySelector('.sg-composer').getBoundingClientRect(); return { h: Math.round(r.height), clear: b.bottom <= r.top && r.bottom <= c.top, top: a.firstElementChild.getBoundingClientRect().top >= r.top - 1, card: Math.round(d.querySelector('.states__body').getBoundingClientRect().bottom - c.bottom) }; });
  check('the notice, the empty view and the composer do not overlap', fit.h > 100 && fit.clear && fit.top && fit.card >= 0, JSON.stringify(fit));
});

test('conversation: choosing a state gives up what was asked', async ({ newPage }) => {
  const { p, demo, show, refresh, at } = await open(newPage, 'conversation');
  await demo.getByRole('textbox').fill('zebra'); await p.keyboard.press('Enter');
  await older(demo).click(); await refresh.click(); await at('refresh');
  await show('none');
  await p.waitForTimeout(1800);   /* longer than an answer takes: none may come */
  check('still empty', await demo.getAttribute('data-moment') === 'none' && await demo.locator('.sg-message').count() === 0);
  /* and the page left with a request out: nothing is logged (fixtures.mjs checks each page's errors) */
  await show('done'); await demo.getByRole('textbox').fill('zebra'); await p.keyboard.press('Enter'); await older(demo).click(); await refresh.click();
  await p.evaluate(() => { location.hash = '#/table'; });
  await p.waitForTimeout(1800);
});

test('an answer leaves the focus in the other region alone', async ({ newPage }) => {
  const { p, demo, show, retry } = await open(newPage, 'table');
  const desk = p.locator('[data-demo="states-conversation"]');
  await show('failed');
  await hook(desk, 'button', 'refresh').click();
  await retry.focus();
  await p.waitForFunction(() => document.querySelectorAll('[data-demo="states-conversation"] .sg-message').length === 3, null, { timeout: 8000 });
  check('the focus is still on the table\'s Retry', await p.evaluate(() => document.activeElement.dataset.case === 'retry' && Boolean(document.activeElement.closest('[data-demo="states-table"]'))) && await demo.getAttribute('data-moment') === 'failed', await focused(p));
});

test('icons: each at the size in its row', async ({ newPage }) => {
  const p = await newPage({ viewport: { width: 1280, height: 900 } });
  await p.goto(`${pw.REFERENCE}/${withQ('rm=1')}#/guide/icons`);
  await p.locator('[data-demo="icon-sizes"] .icons__case').first().waitFor();
  const got = await p.evaluate(() => [...document.querySelectorAll('.icons__case')].flatMap((c) => [...c.querySelectorAll('svg')].map((s) => [Number(c.dataset.px), s.getBoundingClientRect().width, s.getBoundingClientRect().height])));
  const empty = await p.locator('.icons__case:not(:has(svg))').count();
  const wrong = got.filter(([px, w, h]) => Math.round(w) !== px || Math.round(h) !== px);
  check('every icon is as large as its row says', got.length >= 18 && empty === 0 && wrong.length === 0, `${got.length} icons; wrong: ${wrong.join(' ')}`);
});
