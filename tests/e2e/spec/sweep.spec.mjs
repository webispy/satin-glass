// Every control on every docs page, operated: buttons pressed, tabs / radios / checkboxes / switches chosen and then
// turned back (another option of the group, or the same toggle again), sliders moved, comboboxes opened and a value
// taken — each followed by Escape. Fails on a page error, a console error from the app, or a page that stops answering.
// It does not judge results or looks (the other suites do); it catches the part that breaks the page on the way there
// and back (a scatter switched to linear and back to log once hung the page this way).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/sweep.spec.mjs (the run deals the pages into shares: SHARD, and
//   WIDTH=390 for the phone width); or by hand against a served docs build, one case:
//   SHARD=2/6 npx playwright test --config tests/e2e/playwright.config.mjs spec/sweep -g 'table'
//   (WIDTH=390 for phone width, SHARD=2/3 for the 2nd of 3 shares, dealt by each page's control count. Q for
//   settings: Q='?mode=dark&hc=1&rt=1'; its motion and language are left out, as the suite set none)
// covers: *   (categories, for `pnpm e2e:changed`; * = any, css = any stylesheet)
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each page of the share, which the
// suite swept on a page of its own, is a test, with a time limit set from its control count (5 s each, 5 minutes at
// least); a share with no page is a test that says so, and fails when the run is not narrowed. The check is the
// suite's own line, with the same name; it keeps its own count of page errors and console errors, which the run's
// page-error check (line-reporter.mjs) also sees. One fixed wait went: on the page loaded afresh, the poll for a
// control to be there again (relinked from node every 150 ms, 2.5 s at most) is now a wait in the page that relinks at
// each poll, as often and as long. Kept: 900 ms after a page mounts, and 700 ms after it is opened again, for the
// demos' late controls (a replay adds its own after a timer), which give no sign to wait for; and 500 ms after the
// last control, the window in which a late error (an exit animation's end) is still the page's.
import { test, check, withQ, pw, launch, watch, docsError } from '../fixtures.mjs';
import { PAGES, NARROWED } from '../pages.mjs';   /* every page (or those E2E_PAGES names); a page missing from WEIGHT counts as 40 */

const width = Number(process.env.WIDTH) || 1280;
/* Q's settings but motion and language; none, the URL the suite opened */
const query = () => { const s = withQ(); return s === '?' ? '' : s; };
/* pages with how many controls each had (2026-11-23): the time goes with the count, so the shares are dealt by it —
   each page to the lightest share so far, heaviest first (a page not listed counts as 40) */
const WEIGHT = { selection: 165, lab: 144, table: 90, navigation: 80, evaluation: 73, motion: 72, display: 56, showcase: 42, dashboard: 34,
  charts: 33, inputs: 32, buttons: 31, material: 27, overlays: 26, feedback: 23, lists: 21, start: 20, theming: 18, a11y: 8, colors: 13, overview: 13, type: 13 };
const [k, n] = (process.env.SHARD || '1/1').split('/').map(Number);
/* a SHARD that is not k/n (k and n whole, from 1) deals nothing: its empty share fails below, not the collection */
const shares = Array.from({ length: Number.isInteger(n) && n > 0 && Number.isInteger(k) && k > 0 ? n : 0 }, () => ({ w: 0, pages: [] }));
if (shares.length) for (const id of [...PAGES].sort((a, c) => (WEIGHT[c] ?? 40) - (WEIGHT[a] ?? 40))) { const s = shares.reduce((m, x) => (x.w < m.w ? x : m)); s.pages.push(id); s.w += WEIGHT[id] ?? 40; }
/* a share past the count (SHARD=7/6) has none either, and fails below as one would */
const mine = shares[k - 1]?.pages ?? [];
/* the page's controls, and the two of the header's that serve the page (the menu of its document's pages and its
   contents), which sat in the page's own top bar until the header took them */
const SEL = [...['button:not([disabled])', '[role=tab]', '[role=radio]', '[role=checkbox]', '[role=switch]', '[role=combobox]', '[role=slider]', 'summary'].map((s) => `main ${s}`), '.site-head__menu', '.site-head .docs__contents-btn'].join(', ');
const TOGGLES = new Set(['tab', 'radio', 'checkbox', 'switch']);
class Hang extends Error {}
/* Firefox under Playwright can stop answering the mouse for good, in every tab, while its pages and the keyboard go on:
   each mouse event waits for the browser's word that it came, with no limit, and the next ones wait behind it. Neither
   a load nor a new tab brings it back, so the sweep goes on in a browser of its own, kept for the share's other pages */
let spare = null;
test.afterAll(async () => { await spare?.close(); });

/* fewer pages asked for (E2E_PAGES) than there are shares: this share has none, and passes saying so; every page
   and still none is a share count gone wrong, which fails */
if (!mine.length) test(`share ${k}/${n}`, () => {
  console.log(`share ${k}/${n}: no pages of the ${PAGES.length} asked for`);
  if (!NARROWED) check(`share ${k}/${n} of every page: holds no page`, false);
});
for (const id of mine) test(`${id} (${width} px)`, async ({ newPage, pageErrors }) => {
  test.setTimeout(Math.max(5 * 60_000, (WEIGHT[id] ?? 40) * 5_000));
  const options = { viewport: { width, height: 900 } };
  /* a page in the spare browser; its context is closed with the test, as the fixture closes its own, so that a late
     error of this page does not fall into the next one's time */
  let held = null;
  const inSpare = async () => { held = await spare.newContext(options); return watch(await held.newPage(), pageErrors); };
  let p = spare ? await inSpare() : await newPage(options);
  const errors = [];
  let where = 'loading';
  const listen = () => {
    p.on('pageerror', (e) => errors.push(`${where}: ${e.message.slice(0, 160)}`));
    /* console errors from the app, as every suite tells them (docsError): a request refused off this machine (a CDN
       font piece) is not the app's, a resource of its own that failed to load is */
    p.on('console', (m) => { if (docsError(m)) errors.push(`${where}: console ${m.text().slice(0, 160)}`); });
    p.on('dialog', (d) => d.dismiss());
  };
  listen();
  const url = `${pw.GALLERY}/${query()}#/${id}`;
  /* a page that never loads, or stops answering before its controls are read, fails alone: the pages after it are
     still swept */
  const loaded = await p.goto(url).then(() => true, () => false);
  if (!loaded) { check(`${id} (${width} px): the page did not load`, false); return; }
  /* until the page itself is in `main` (its chunk loads lazily, and until then an empty placeholder stands there),
     then 900 ms for its demos to come in (a replay adds its controls after mounting): a page that mounts late is
     otherwise scanned as its frame alone, and passes with none of its own controls swept */
  const mount = () => p.waitForFunction(() => document.querySelector('main .docs__page')?.childElementCount > 0, null, { timeout: 10000 }).then(() => true, () => false);
  if (!(await mount())) { check(`${id} (${width} px): the page did not mount in main within 10 s`, false); return; }
  await p.waitForTimeout(900);   // fixed: the demos' late controls come on timers of their own (A2UI's form at 250 ms, its late child at 1600 ms, others elsewhere) with no one sign that all are in
  const answers = () => Promise.race([p.evaluate(() => true), new Promise((r) => setTimeout(() => r(false), 4000))]).catch(() => false);
  /* two frames after each step: React has committed and its effects have run, which is all this suite judges (errors
     and hangs; results and looks are the other suites'). Waiting for animations to end as well (fixed 250 ms pauses,
     later a wait for them to settle) made this the longest suite of the run; the next step now often lands while
     the last one still animates, which exercises the interrupted paths too. Errors thrown when an animation ends
     are still caught: the page is drained before it closes (they may then be named after the next control). A
     renderer that stops producing frames is a hang: the wait gives up after 4 s, as `answers` does */
  const settle = async () => {
    const framed = await Promise.race([p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))), new Promise((r) => setTimeout(() => r(false), 4000))]).catch(() => true);
    if (!framed) throw new Hang();
  };
  /* the controls as the page first shows them, each marked with its index once: a list read live would shift as
     the steps mount and unmount controls, skipping some and visiting others twice. Each also gets a fingerprint (role,
     name, and which of the same it is), so a control replaced by a remount (a dismissed banner shown again, or the
     page loaded again) is found again as the same control. One an earlier step took away is looked for on the page
     loaded afresh; one that cannot be found even there is reported as gone */
  /* the fingerprint names what holds the control too (the nearest labelled region or demo): two tables' "Amount"
     sort buttons are different controls */
  const FP = (sel) => { const seen = {}; return [...document.querySelectorAll(sel)].map((e) => { const box = e.parentElement?.closest('[aria-label], [data-demo]'); const k = `${box ? box.getAttribute('aria-label') || box.getAttribute('data-demo') : ''}>${e.getAttribute('role') || e.tagName}|${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 40)}`; seen[k] = (seen[k] ?? 0) + 1; return [e, `${k}#${seen[k]}`]; }); };
  const bounded = (work) => Promise.race([work, new Promise((r) => setTimeout(() => r(Hang), 4000))]).then((v) => { if (v === Hang) throw new Hang(); return v; });
  /* and whether each is in reach (shown and enabled), read in the same moment as it is marked: read later, a control
     replaced in between would lose its mark, read as out of reach, and leave the count unseen */
  const first = await bounded(p.evaluate(([sel, fp]) => new Function(`return (${fp})`)()(sel).map(([e, f], i) => {
    e.setAttribute('data-sweep', String(i));
    const shown = e.getClientRects().length > 0 && (e.checkVisibility ? e.checkVisibility({ visibilityProperty: true }) : getComputedStyle(e).visibility !== 'hidden');
    return [f, shown && !e.matches(':disabled') && !e.closest('[aria-disabled="true"]')];
  }), [SEL, FP.toString()])).catch((e) => { if (e instanceof Hang) return null; throw e; });
  const prints = first?.map(([f]) => f);
  if (!prints) { check(`${id} (${width} px): the page stopped answering before its controls were read`, false); return; }
  /* the ordinal is counted on the live page, so a kind of control is relinked only while the page shows as many of
     it as the first scan did: with one of two "Remove" buttons gone, or one still behind a placeholder, the other
     would take its index. Those wait for the page loaded afresh, and for all of them to be there */
  const RELINK = ([sel, fp, prints]) => {
    const kind = (f) => f.slice(0, f.lastIndexOf('#'));
    const live = new Function(`return (${fp})`)()(sel);
    const many = (list, k) => list.filter((f) => kind(f) === k).length;
    for (const [e, f] of live) {
      if (e.hasAttribute('data-sweep')) continue;
      if (many(live.map(([, x]) => x), kind(f)) !== many(prints, kind(f))) continue;
      const j = prints.indexOf(f);
      if (j >= 0 && !document.querySelector(`[data-sweep="${j}"]`)) e.setAttribute('data-sweep', String(j));
    }
  };
  const relink = () => bounded(p.evaluate(RELINK, [SEL, FP.toString(), prints]));
  const count = prints.length;
  /* the controls in sight and enabled at the first scan are what the page is judged against: one an earlier step
     disabled or hid (the pagination's Next once page 40 is chosen) is looked at again on the page loaded afresh, and
     counts as not operated if it is still out of reach there, instead of quietly leaving the count */
  const sight = first.map(([, inReach]) => inReach);
  const shown = sight.filter(Boolean).length;
  let operated = 0, hung = false, lost = false, fresh = false;
  const threw = [], gone = [], again = [];
  const afresh = async (el, i) => {
    fresh = true;
    /* afresh: an earlier step may have changed what the docs keep (the language), and the page's names with it */
    await bounded(p.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch { /* none */ } }));
    /* the page's own URL, not the current one: switching the language writes `?lang=` into it, and the query wins
       over storage. Through a blank page, so that it loads again: going to a URL that differs only in the hash
       keeps the document and the app's state */
    await p.goto('about:blank'); await p.goto(url);
    /* the page in main first, as on the first load (one that does not mount again fails, and the rest of it is not
       swept: its controls would be looked for in the frame alone), then 900 ms for its demos; then until the control
       is there again (a page may show placeholders first: the dashboard's skeleton), at most 2.5 s */
    if (!(await mount())) { lost = true; return; }
    await p.waitForTimeout(900);   // fixed: the demos' late controls come on timers of their own (A2UI's form at 250 ms, its late child at 1600 ms, others elsewhere) with no one sign that all are in
    /* relinked every 150 ms until the control is there again, 2.5 s at most, as the suite polled from node; not there
       by then, relinked once more as the suite's last poll was, which is bounded: a page that stopped answering is a
       hang */
    await p.waitForFunction(([relink, args, i]) => { new Function(`return (${relink})`)()(args); return !!document.querySelector(`[data-sweep="${i}"]`); },
      [RELINK.toString(), [SEL, FP.toString(), prints], i], { polling: 150, timeout: 2500 }).catch(async (e) => { if (e.name !== 'TimeoutError') throw e; await relink(); });
  };
  const reach = async (el) => (await el.isVisible()) && (await el.isEnabled());
  let swaps = 0;
  /* whether only the mouse has stopped: a page that does not answer either is a hang, told as one */
  const mouseStopped = async () => (await answers()) && !(await Promise.race([p.mouse.move(1, 1).then(() => true, () => true), new Promise((r) => setTimeout(() => r(false), 2000))]));
  const swap = async () => {
    const before = spare;
    spare = await launch(); swaps++;
    await before?.close().catch(() => {});
    p = await inSpare(); listen();
  };
  /* a control in a panel that an earlier step opened (the copy button of a page's "Usage" card) is inert on the page
     loaded afresh, where the panel is closed: open it there by its own button, and wait until it stands still */
  const unfold = async (el) => {
    const opened = await bounded(el.evaluate((e) => {
      let n = 0;
      for (let x = e; x; x = x.parentElement) {
        const by = x.inert && x.id && document.querySelector(`[aria-controls="${CSS.escape(x.id)}"][aria-expanded="false"]`);
        if (by) { by.click(); n++; }
      }
      return n > 0;
    }));
    if (opened) await bounded(el.evaluate((e) => new Promise((res) => {
      let last = '', still = 0, over = false;
      const stop = setTimeout(() => { over = true; res(); }, 3000);
      const f = () => {
        const b = e.getBoundingClientRect(), at = `${b.top} ${b.left}`;
        still = at === last && !e.closest('[inert]') ? still + 1 : 0; last = at;
        if (still >= 5) { clearTimeout(stop); res(); } else if (!over) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    })));
  };
  /* in reach a moment ago but not clickable now: an earlier step is still taking it away (a page being pushed on a
     navigation stack slides over it, and Escape does not pop it) or left something over it. A trial click
     (actionability only, nothing pressed, with the real click's scrolling and retries) says so, and why */
  const blocked = (el) => el.click({ trial: true, timeout: 1500 }).then(() => '', async (e) => {
    const said = String(e.message).replace(/\x1b\[\d*m/g, '').split('\n').map((l) => l.trim().replace(/^- /, '')).filter(Boolean);
    const why = said.filter((l) => /intercepts|^element is (?!visible, enabled)/.test(l)).pop();
    if (why) return why.slice(0, 100);
    /* no reason given: the last step it was at, and how long the page takes to answer and to draw two frames */
    const took = async (f) => { const t = Date.now(); const ok = await Promise.race([p.evaluate(f).then(() => true, () => false), new Promise((r) => setTimeout(() => r(false), 4000))]); return ok ? `${Date.now() - t} ms` : 'nothing in 4 s'; };
    const answer = await took(() => true), frames = await took(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    return `${said.at(-1)?.slice(0, 100) ?? 'no message'}; the page answers in ${answer}, two frames in ${frames}`;
  });
  for (let i = 0; i < count && !hung && !lost; i++) {
    /* out of reach from the start (in a collapsed section, disabled): not this page's to operate */
    if (!sight[i]) continue;
    let el = p.locator(`[data-sweep="${i}"]`);
    fresh = false;
    try {
      if (!(await el.count())) await relink();
      /* still gone: an earlier step took it away (a tab switched, a month paged): the page as it first was has it */
      if (!(await el.count())) await afresh(el, i);
      if (lost) break;
      if (!(await el.count())) { gone.push(prints[i]); continue; }
      /* in reach at first, out of it now: an earlier step disabled or hid it */
      if (!(await reach(el))) await afresh(el, i);
      if (lost) break;
      if (!(await el.count())) { gone.push(prints[i]); continue; }
      if (!(await reach(el))) { threw.push(`${prints[i]}: ${(await el.isVisible()) ? 'disabled' : 'hidden'} even on the page loaded afresh`); continue; }
      const role = await el.getAttribute('role');
      const label = ((await el.getAttribute('aria-label')) || (await el.textContent()) || '').trim().slice(0, 30);
      where = `${role ?? 'button'} “${label}”`;
      let returned = true;
      /* the trial scrolls to the control itself, as a click does */
      const refused = role === 'slider' ? '' : await blocked(el);
      if (refused) {
        if (await mouseStopped()) {
          /* once or twice is the browser's; again and again on one page would be the page's doing */
          if (swaps === 3) { errors.push(`${where}: the mouse stopped a fourth time, in a new browser each`); break; }
          await swap(); el = p.locator(`[data-sweep="${i}"]`);
        }
        await afresh(el, i);
        if (lost) break;
        if (await el.count()) await unfold(el);
        if (!(await el.count()) || !(await reach(el))) { threw.push(`${prints[i]}: not clickable (${refused}), and out of reach on the page loaded afresh`); continue; }
        const why = await blocked(el);
        if (why) { threw.push(`${prints[i]}: not clickable (${refused}), nor on the page loaded afresh (${why})`); continue; }
      }
      await el.scrollIntoViewIfNeeded({ timeout: 1500 });
      if (role === 'slider') { await el.focus(); for (const key of ['ArrowRight', 'End', 'Home']) await p.keyboard.press(key); }
      else if (role === 'combobox') {
        await el.click({ timeout: 1500 });
        for (let j = 0; j < 2; j++) { await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await settle(); }
      } else {
        /* and back: the same toggle again, or the option of its group chosen before (a tab, a radio, or a pressed
           button that selects rather than toggles: one of a row of category chips, a calendar day); with none chosen
           before, or this one, there is nothing to go back to */
        const pick = role === 'radio' || role === 'tab';
        const pressed = (await el.getAttribute('aria-pressed')) !== null;
        const toggle = TOGGLES.has(role ?? '') || pressed;
        const before = (pick || pressed) && await bounded(el.evaluate((e) => {
          document.querySelectorAll('[data-sweep-back]').forEach((o) => o.removeAttribute('data-sweep-back'));
          const r = e.getAttribute('role');
          const group = r ? e.closest('[role=radiogroup], [role=tablist]') ?? e.parentElement : e.parentElement?.closest('[role=group], [role=toolbar], [role=grid]') ?? e.parentElement;
          const was = [...(group?.querySelectorAll(r ? `[role=${r}]` : '[aria-pressed]') ?? [])].find((o) => o !== e && ['aria-checked', 'aria-selected', 'aria-pressed'].some((a) => o.getAttribute(a) === 'true'));
          if (!was) return false;
          was.setAttribute('data-sweep-back', ''); return true;
        }));
        await el.click({ timeout: 1500 }); await settle();
        if (toggle && (!pick || before)) {
          /* a pressed button whose neighbour stays pressed is a toggle of its own (a filter chip): it goes back by
             itself */
          const mark = p.locator('[data-sweep-back]');
          const back = before && !(pressed && (await mark.getAttribute('aria-pressed', { timeout: 500 }).catch(() => null)) === 'true') ? mark : el;
          /* a way back that cannot be clicked (covered by what the first click opened, or gone with it) means this
             control was not operated there and back */
          if (await back.isVisible().catch(() => false)) { await back.click({ timeout: 1500 }); await settle(); }
          else returned = false;
        }
        if (before) await bounded(p.evaluate(() => document.querySelectorAll('[data-sweep-back]').forEach((o) => o.removeAttribute('data-sweep-back')))).catch((e) => { if (e instanceof Hang) throw e; });
      }
      await p.keyboard.press('Escape'); await settle();
      if (!(await answers())) { hung = true; errors.push(`${where}: the page stopped answering`); break; }
      /* fixed: as after a load, the demos' late controls give no sign to wait for */
      if (!p.url().endsWith(`#/${id}`)) { await p.goto(url); await p.waitForTimeout(700); await relink(); }
      /* listed when it took a fresh page to reach it, for whatever reason */
      if (returned) { operated++; if (fresh) again.push(refused ? `${prints[i]} (${refused})` : prints[i]); } else threw.push(`${where}: no way back after the first click`);
    } catch (e) {
      if (e instanceof Hang) { hung = true; errors.push(`${where}: the page stopped drawing frames`); break; }
      threw.push(`${where}: ${String(e.message).split('\n')[0].slice(0, 120)}`);
      /* clicks time out when the renderer stops drawing (actionability waits for frames): check before going on */
      try { await settle(); } catch { hung = true; errors.push(`${where}: the page stopped drawing frames`); }
    }
  }
  if (lost) errors.push('loaded again, the page did not mount in main within 10 s; the rest was not swept');
  /* errors thrown late (an exit animation's end) still belong to this page, and it must still answer after them */
  await p.waitForTimeout(500);   // fixed: the window in which a late error is still this page's
  if (!hung && !(await answers())) errors.push('after the last control: the page stopped answering');
  /* a control that went away, or is covered by what the last one opened, is not a failure by itself; but a page
     where most of the controls in sight could not be operated was not swept (it used to pass with one of many).
     Controls that were gone and not found again count as not operated, against the controls in reach at the first
     scan. A page with no control in sight (none now: the header's menu or contents button is there on every page that has
     sections, but a page could have neither) has nothing to operate and is judged on its errors and answering */
  check(`${id} (${width} px): ${operated} of ${shown} controls in sight operated, no page errors and no hang`, errors.length === 0 && (shown === 0 || (operated > 0 && operated * 2 >= shown)), [...new Set(errors)].slice(0, 3).join(' | '));
  if (threw.length) console.log(`  not operated: ${threw.slice(0, 5).join(' | ')}${threw.length > 5 ? ` (+${threw.length - 5})` : ''}`);
  if (swaps) console.log(`  the browser's mouse stopped ${swaps}×: went on in a new browser each time`);
  if (again.length) console.log(`  operated only on the page loaded afresh: ${again.slice(0, 5).join(' | ')}${again.length > 5 ? ` (+${again.length - 5})` : ''}`);
  if (gone.length) console.log(`  gone before their turn: ${gone.slice(0, 5).join(' | ')}${gone.length > 5 ? ` (+${gone.length - 5})` : ''}`);
  await held?.close();
});
