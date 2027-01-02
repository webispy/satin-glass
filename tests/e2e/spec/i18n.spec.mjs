// The docs in both languages: every page in English shows no Korean (text, accessible names, titles, placeholders),
// apart from what is Korean on purpose (marked lang="ko", such as the language switch's own name), and renders in
// Korean too. The reference does the same in English, its index lists every component, type, hook and function, and
// every entry has what its kind has (options, fields, a definition, or a signature with its parameters and what it
// returns), described, in both languages; switching the language keeps the entry.
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/i18n.spec.mjs (the run has it in Chromium only); or by hand
//   against a served docs build, one case:
//   npx playwright test --config tests/e2e/playwright.config.mjs spec/i18n -g 'reference entries, ko'
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test names its language, as the suite did, and Q's motion is
//   left out, as the suite set none)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
// components: SegmentedControl   (for `pnpm e2e:affected`: exports this suite finds by role or text, not by a class of theirs)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): the suite read everything on one
// page; each of its walks is now a test on a page of its own (the gallery's pages in English, then in Korean; the
// reference's pages in English; the index and every entry, once in each language; the entries with and without
// parts; the language switch). The checks are the suite's own lines, with the same names. A walk's time limit is set
// from the pages it opens (5 minutes at least). Two fixed waits went: the 500 ms after a page's header showed, for
// the rest of it to draw before its text is read, is now a wait for the page to be still (pw.quiet, 3 s at most, as
// edge.spec.mjs's settle); the 600 ms after the language switch's press is now a wait for <html lang> to turn to
// Korean (3 s at most), then for the page to be still. The page errors of every test are checked together at the
// end of the run (line-reporter.mjs), in place of the suite's own "no page errors" line.
import { readFileSync } from 'node:fs';
import { test, check, withQ, pw } from '../fixtures.mjs';
import { GUIDES, PAGES } from '../pages.mjs';
/* A2UI's replay adds its form 250 ms after the page mounts (apps/docs/src/a2ui/fixtures.ts), which the suite's fixed
   wait covered: its controls are waited for, 5 s at most (a page without the replay passes at once) */
const replayed = (p) => p.waitForFunction(() => { const r = document.querySelector('.a2ui-replay'); return !r || !!r.querySelector('.a2ui-replay__surface :is(input, button, textarea)'); }, null, { timeout: 5000 }).then(() => {}, () => {});

const U = (id, lang) => `${pw.GALLERY}/${withQ(`lang=${lang}`)}#/${id}`;
const R = (hash, lang) => `${pw.REFERENCE}/${withQ(`lang=${lang}`)}${hash}`;
const open = (newPage) => newPage({ viewport: { width: 1440, height: 900 } });
/* until the page has answered (pw.quiet), where the suite waited 500 ms: 3 s at most */
const settle = async (p) => { await replayed(p); return pw.quiet(p, { max: 3000 }); };
/* the time a walk may take: `each` a page, 5 minutes at least */
const limit = (pages, each) => test.setTimeout(Math.max(5 * 60_000, pages * each));

/* Korean text the reader can see or hear on the page, outside elements marked lang="ko". A <noscript> is not shown
   while scripts run, as they do here: its content is then one piece of plain text (its markup unread, a lang="ko" in it
   too), though Chromium computes a display for it */
const korean = (p) => p.evaluate(() => {
  const HANGUL = /[ㄱ-ㆎ가-힣]/;
  const inKo = (el) => !!el?.closest('[lang="ko"], [lang^="ko-"]');
  const shown = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
  const found = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const el = n.parentElement;
    if (!HANGUL.test(n.data) || inKo(el) || el.closest('script, style, noscript') || !shown(el)) continue;
    found.push(n.data.trim().slice(0, 40));
  }
  for (const el of document.querySelectorAll('[aria-label], [title], [placeholder], [alt], [aria-roledescription], [aria-valuetext]')) {
    if (inKo(el)) continue;
    for (const a of ['aria-label', 'title', 'placeholder', 'alt', 'aria-roledescription', 'aria-valuetext']) {
      const v = el.getAttribute(a);
      if (v && HANGUL.test(v)) found.push(`[${a}] ${v.slice(0, 40)}`);
    }
  }
  return [...new Set(found)];
});

test('every page in English', async ({ newPage }) => {
  limit(PAGES.length, 20_000);
  const p = await open(newPage);
  for (const id of PAGES) {
    await p.goto('about:blank'); await p.goto(U(id, 'en')); await p.waitForSelector('.docs__page header', { timeout: 15000 }); await settle(p);
    const ko = await korean(p);
    check(`${id} (en): no Korean shown`, ko.length === 0, ko.slice(0, 6).join(' | '));
  }
});

test('every page in Korean', async ({ newPage }) => {
  limit(PAGES.length, 20_000);
  const p = await open(newPage);
  for (const id of PAGES) {
    await p.goto('about:blank'); await p.goto(U(id, 'ko')); await p.waitForSelector('.docs__page header', { timeout: 15000 });
    const title = await p.locator('.docs__page header').first().innerText();
    check(`${id} (ko): renders, with a Korean title`, /[가-힣]/.test(title) || /^[A-Za-z ]+$/.test(title.trim()), title.split('\n')[0]);
  }
});

/* the reference: its index, the guides and entries of each kind in English show no Korean; the index lists every
   entry the generator wrote (every export but a component's own props type); every entry opens with what its kind
   has — a component its option table and a type its fields (a row and a description for every option or field, or a
   line that it has none), any other type its definition, a hook or a function each of its signatures with a row per
   parameter and what it returns (its description, when its JSDoc gives one) — the descriptions marked lang="en" on
   Korean pages. Entries change by hash in one document: each
   waits for its own title. */
/* what to expect comes from the inventory (scripts/docs-props.mjs reads it from the types), not from the spec
   generator whose output the reference shows: an entry the generator drops is missed, and a table short of rows.
   Read in the test, not as the file is collected */
const inventory = () => {
  const props = JSON.parse(readFileSync(new URL('../../../apps/docs/src/generated/props.json', import.meta.url), 'utf8'));
  return { props, names: Object.keys(props).filter((n) => props[n].kind !== 'props') };
};

test('the reference in English: no Korean shown', async ({ newPage }) => {
  const p = await open(newPage);
  for (const hash of ['#/', ...GUIDES.map((g) => `#/guide/${g}`), '#/Button', '#/DataTable', '#/ToastOptions', '#/CloseReason', '#/useToast', '#/describeWeekdays']) {
    await p.goto('about:blank'); await p.goto(R(hash, 'en')); await p.waitForSelector('.docs__page header', { timeout: 15000 }); await settle(p);
    const ko = await korean(p);
    check(`reference ${hash} (en): no Korean shown`, ko.length === 0, ko.slice(0, 6).join(' | '));
  }
});

for (const lang of ['en', 'ko']) test(`reference index and entries, ${lang}`, async ({ newPage }) => {
  const { props, names } = inventory();
  limit(names.length, 10_000);
  const p = await open(newPage);
  await p.goto(R('#/', lang)); await p.waitForSelector('.specs__list', { timeout: 15000 });
  const listed = await p.$$eval('.docs__page .specs__list a[href^="#/"]', (as) => as.map((a) => a.getAttribute('href').slice(2)));
  check(`reference index (${lang}): lists every component, type, hook and function`, listed.length === names.length && names.every((n) => listed.includes(n)), `${listed.length} of ${names.length}`);
  const bad = [];
  for (const name of names) {
    const e = props[name];
    await p.evaluate((h) => { location.hash = h; }, `#/${name}`);
    /* its title, and the part its kind opens with */
    const part = e.kind === 'alias' || e.kind === 'hook' || e.kind === 'function' ? '.docs__page .api__code' : '.docs__page .api';
    const there = await p.waitForFunction(([n, sel]) => document.querySelector('.docs__content header')?.firstElementChild?.textContent === n && document.querySelector(sel), [name, part], { timeout: 10000 }).then(() => true, () => false);
    if (!there) { bad.push(`${name}: did not open`); continue; }
    const r = await p.evaluate(() => {
      const ko = document.documentElement.lang === 'ko', a = document.querySelector('.docs__page .api');
      const rows = [...document.querySelectorAll('.docs__page .api .api__table tbody tr')];
      const head = document.querySelector('.docs__content header');
      return {
        rows: rows.length, names: rows.map((tr) => tr.querySelector('th code')?.textContent),
        none: !!a && /No options of its own|자체 옵션은 없습니다/.test(a.textContent),
        empty: rows.filter((tr) => !tr.querySelector('td:last-child')?.textContent?.trim()).map((tr) => tr.querySelector('th')?.textContent),
        descLang: rows.every((tr) => tr.querySelector('td:last-child').getAttribute('lang') === (ko ? 'en' : null)),
        /* the entry's own description, in its head */
        desc: [...head.querySelectorAll('span')].filter((s) => s.getAttribute('lang') === (ko ? 'en' : null) && !s.classList.contains('specs__kind')).map((s) => s.textContent.trim()),
        code: [...document.querySelectorAll('.docs__page .api__code')].map((c) => c.textContent),
        /* each parameter table (a signature's), and each signature's return: its type, and its description if shown */
        params: [...document.querySelectorAll('.docs__page .api')].map((t) => [...t.querySelectorAll('.api__table tbody tr th code')].map((c) => c.textContent)),
        returns: [...document.querySelectorAll('.docs__page .api__returns')].map((x) => { const d = x.querySelector('.api__desc'); return { type: x.querySelector('code')?.textContent, about: d ? d.textContent : null, lang: d ? d.getAttribute('lang') : null }; }),
      };
    });
    if (e.description && !r.desc.includes(e.description)) bad.push(`${name}: its description not shown${lang === 'ko' ? ' (marked lang="en")' : ''}`);
    if (e.kind === 'component' || e.kind === 'type') {
      if (!r.rows && !r.none) bad.push(`${name}: no option or field table`);
      const want = e.props.map((o) => o.name);
      if (r.names.join() !== want.join()) bad.push(`${name}: ${r.names.length} rows shown, ${want.length} in the types`);
    } else if (e.kind === 'alias') {
      if (r.code.join() !== e.definition) bad.push(`${name}: its definition not shown as written`);
      if (r.rows) bad.push(`${name}: a table on a definition`);
    } else {
      const sigs = e.signatures;
      if (r.code.join('\n') !== sigs.map((s) => s.code).join('\n')) bad.push(`${name}: its signatures not shown as written`);
      /* one signature with no parameters has no table; with several, each has one (or its line that it takes none) */
      const want = sigs.length === 1 ? (sigs[0].params.length ? [sigs[0].params.map((o) => o.name)] : []) : sigs.map((s) => s.params.map((o) => o.name));
      if (JSON.stringify(r.params) !== JSON.stringify(want)) bad.push(`${name}: parameters shown ${JSON.stringify(r.params)}, in the types ${JSON.stringify(want)}`);
      const back = sigs.map((s) => s.returns);
      if (r.returns.length !== back.length || back.some((b, i) => r.returns[i].type !== b.type || r.returns[i].about !== (b.description || null) || (b.description && r.returns[i].lang !== (lang === 'ko' ? 'en' : null)))) bad.push(`${name}: what it returns not shown, or not marked`);
    }
    if (r.empty.length) bad.push(`${name}: no description for ${r.empty.slice(0, 4).join(' ')}`);
    if (!r.descLang) bad.push(`${name}: descriptions not marked lang="en"`);
  }
  check(`reference (${lang}): every entry opens with what its kind has, each part described${lang === 'ko' ? ' (in English, marked so)' : ''}`, bad.length === 0, bad.slice(0, 6).join('; '));
});

/* a component's entry has its parts; a type's, a hook's and a function's do not */
test('reference entries with and without parts (ko)', async ({ newPage }) => {
  const p = await open(newPage);
  for (const [name, parts] of [['Button', true], ['MenuItem', true], ['Column', false], ['CloseReason', false], ['useToast', false]]) {
    await p.goto(R(`#/${name}${parts ? '/parts' : ''}`, 'ko'));
    await p.waitForFunction((n) => document.querySelector('.docs__content header')?.firstElementChild?.textContent === n && document.querySelector('.api__table, .api__code'), name, { timeout: 15000 });
    const r = await p.evaluate(() => ({ rows: document.querySelectorAll('.api__table tbody tr').length, code: document.querySelectorAll('.api__code').length, parts: !!document.querySelector('.spec__table--wide') }));
    check(`reference #/${name} (ko): ${parts ? 'its options and parts' : 'no parts'}`, (r.rows > 0 || r.code > 0) && r.parts === parts, JSON.stringify(r));
  }
});

/* switching the language keeps the entry, and <html lang> follows */
test('switching the language keeps the reference entry', async ({ newPage }) => {
  const p = await open(newPage);
  await p.goto(R('#/DataTable', 'en')); await p.waitForSelector('.api__table');
  /* the choice written in Korean (lang="ko"), whatever the switch's words */
  await p.locator('.site-head .docs__lang').getByRole('radio').filter({ has: p.locator('[lang="ko"]') }).click();
  /* the switch taken (3 s at most; not taken, the check below says so), then the entry drawn again in Korean */
  await pw.until(p, () => document.documentElement.lang === 'ko', null, { max: 3000 });
  await settle(p);
  const s = await p.evaluate(() => ({ hash: location.hash, lang: document.documentElement.lang, api: !!document.querySelector('.api__table'), title: document.querySelector('.docs__content header')?.firstElementChild?.textContent }));
  check('switching to Korean keeps the reference entry', s.hash === '#/DataTable' && s.lang === 'ko' && s.api && s.title === 'DataTable', JSON.stringify(s));
});
