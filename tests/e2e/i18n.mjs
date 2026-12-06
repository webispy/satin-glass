// The docs in both languages: every page in English shows no Korean (text, accessible names, titles, placeholders),
// apart from what is Korean on purpose (marked lang="ko", such as the language switch's own name), and renders in
// Korean too. The reference does the same in English, its index lists every component, type, hook and function, and
// every entry has what its kind has (options, fields, a definition, or a signature with its parameters and what it
// returns), described, in both languages; switching the language keeps the entry.
// usage: node tests/e2e/i18n.mjs   (BROWSER=webkit|firefox optional; vite preview on :4173 or E2E_PORT)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
import { readFileSync } from 'node:fs';
import * as pw from './pw.mjs';
import { PAGES } from './pages.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };
const U = (id, lang) => `${pw.GALLERY}/?lang=${lang}#/${id}`;
const errors = [];
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
p.on('pageerror', (e) => errors.push(e.message));

/* Korean text the reader can see or hear on the page, outside elements marked lang="ko" */
const korean = () => p.evaluate(() => {
  const HANGUL = /[ㄱ-ㆎ가-힣]/;
  const inKo = (el) => !!el?.closest('[lang="ko"], [lang^="ko-"]');
  const shown = (el) => { for (let e = el; e; e = e.parentElement) { const s = getComputedStyle(e); if (s.display === 'none' || s.visibility === 'hidden') return false; } return true; };
  const found = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const el = n.parentElement;
    if (!HANGUL.test(n.data) || inKo(el) || el.closest('script, style') || !shown(el)) continue;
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

for (const id of PAGES) {
  await p.goto(U(id, 'en')); await p.waitForSelector('.docs__page header', { timeout: 15000 }); await p.waitForTimeout(500);
  const ko = await korean();
  ok(`${id} (en): no Korean shown`, ko.length === 0, ko.slice(0, 6).join(' | '));
}

for (const id of PAGES) {
  await p.goto(U(id, 'ko')); await p.waitForSelector('.docs__page header', { timeout: 15000 });
  const title = await p.locator('.docs__page header').first().innerText();
  ok(`${id} (ko): renders, with a Korean title`, /[가-힣]/.test(title) || /^[A-Za-z ]+$/.test(title.trim()), title.split('\n')[0]);
}

/* the reference: its index, the guides and entries of each kind in English show no Korean; the index lists every
   entry the generator wrote (every export but a component's own props type); every entry opens with what its kind
   has — a component its option table and a type its fields (a row and a description for every option or field, or a
   line that it has none), any other type its definition, a hook or a function each of its signatures with a row per
   parameter and what it returns (its description, when its JSDoc gives one) — the descriptions marked lang="en" on
   Korean pages. Entries change by hash in one document: each
   waits for its own title. */
{
  /* what to expect comes from the inventory (scripts/docs-props.mjs reads it from the types), not from the spec
     generator whose output the reference shows: an entry the generator drops is missed, and a table short of rows */
  const props = JSON.parse(readFileSync(new URL('../../apps/docs/src/generated/props.json', import.meta.url), 'utf8'));
  const names = Object.keys(props).filter((n) => props[n].kind !== 'props');
  const R = (hash, lang) => `${pw.REFERENCE}/?lang=${lang}${hash}`;
  for (const hash of ['#/', '#/guide/start', '#/guide/theming', '#/guide/a11y', '#/Button', '#/DataTable', '#/ToastOptions', '#/CloseReason', '#/useToast', '#/describeWeekdays']) {
    await p.goto(R(hash, 'en')); await p.waitForSelector('.docs__page header', { timeout: 15000 }); await p.waitForTimeout(500);
    const ko = await korean();
    ok(`reference ${hash} (en): no Korean shown`, ko.length === 0, ko.slice(0, 6).join(' | '));
  }
  for (const lang of ['en', 'ko']) {
    await p.goto(R('#/', lang)); await p.waitForSelector('.specs__list', { timeout: 15000 });
    const listed = await p.$$eval('.docs__page .specs__list a[href^="#/"]', (as) => as.map((a) => a.getAttribute('href').slice(2)));
    ok(`reference index (${lang}): lists every component, type, hook and function`, listed.length === names.length && names.every((n) => listed.includes(n)), `${listed.length} of ${names.length}`);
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
    ok(`reference (${lang}): every entry opens with what its kind has, each part described${lang === 'ko' ? ' (in English, marked so)' : ''}`, bad.length === 0, bad.slice(0, 6).join('; '));
  }
  /* a component's entry has its parts; a type's, a hook's and a function's do not */
  for (const [name, parts] of [['Button', true], ['MenuItem', true], ['Column', false], ['CloseReason', false], ['useToast', false]]) {
    await p.goto(R(`#/${name}`, 'ko'));
    await p.waitForFunction((n) => document.querySelector('.docs__content header')?.firstElementChild?.textContent === n && document.querySelector('.api__table, .api__code'), name, { timeout: 15000 });
    const r = await p.evaluate(() => ({ rows: document.querySelectorAll('.api__table tbody tr').length, code: document.querySelectorAll('.api__code').length, parts: !!document.querySelector('.spec__table--wide') }));
    ok(`reference #/${name} (ko): ${parts ? 'its options and parts' : 'no parts'}`, (r.rows > 0 || r.code > 0) && r.parts === parts, JSON.stringify(r));
  }
}

/* switching the language keeps the entry, and <html lang> follows */
{
  await p.goto(`${pw.REFERENCE}/?lang=en#/DataTable`); await p.waitForSelector('.api__table');
  await p.locator('.site-head .docs__lang').getByRole('radio', { name: '한국어' }).click();
  await p.waitForTimeout(600);
  const s = await p.evaluate(() => ({ hash: location.hash, lang: document.documentElement.lang, api: !!document.querySelector('.api__table'), title: document.querySelector('.docs__content header')?.firstElementChild?.textContent }));
  ok('switching to Korean keeps the reference entry', s.hash === '#/DataTable' && s.lang === 'ko' && s.api && s.title === 'DataTable', JSON.stringify(s));
}

ok('no page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
