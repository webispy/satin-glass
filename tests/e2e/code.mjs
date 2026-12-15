// Code and CodeBlock (#10) on the docs "Typography" page ("코드"): inline code is 0.9 of the text around it and in its
// colour; a labelled block's head is 36 px with its buttons in it, never over the code, and a long label wraps clear of
// them; with no label there is no head and the button stands beside the code, level with its first line;
// the code area keeps to maxHeight, scrolls by keyboard, and its last line clears the scrollbar; it stops short of
// the figure's rounded corners, so the curve cuts no scrollbar's thumb (#250); the wrap toggle wraps
// long lines (no sideways scroll) and back; the copy button copies the code exactly and says so (or, refused, selects
// the code where it is); at 390 px nothing runs out of the card; the edge and the head's line in the four themes and
// with forced colours.
// usage: node tests/e2e/code.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: data, foundation, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = '', width = 1280) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...(engine === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}) });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(`${pw.GALLERY}/?rm=1&${q}#/type`);
  const inline = p.locator('[data-demo="code"]'), block = p.locator('[data-demo="code-block"] figure');
  await block.waitFor();
  await p.evaluate(() => document.fonts.ready);
  await block.scrollIntoViewIfNeeded();
  return { p, ctx, inline, block, errs };
};

{
  const { p, ctx, inline, block, errs } = await open('lang=ko');
  /* inline: 0.9 of the surrounding font size, the surrounding colour */
  const ic = await inline.evaluate((d) => [...d.querySelectorAll('.sg-code')].map((c) => {
    const s = getComputedStyle(c), o = getComputedStyle(c.parentElement);
    return [parseFloat(s.fontSize) / parseFloat(o.fontSize), s.color === o.color];
  }));
  ok('inline code: 0.9 of the text around it, in its colour', ic.length >= 3 && ic.every(([r, c]) => Math.abs(r - 0.9) < 0.01 && c), JSON.stringify(ic));

  /* the head: 36 px and its 1 px line (the label's, #250), the label and both buttons in it, nothing over the code */
  const head = await block.evaluate((f) => {
    const r = (e) => e.getBoundingClientRect(), pre = f.querySelector('pre'), cap = f.querySelector('figcaption');
    const buttons = [...f.querySelectorAll('button')];
    return {
      head: Math.round(r(pre).top - r(f).top),
      inRow: buttons.every((x) => r(x).top >= r(f).top && r(x).bottom <= r(pre).top + 0.5),
      /* the label's text ends before the first button */
      beside: (() => { const range = document.createRange(); range.selectNodeContents(cap); return range.getBoundingClientRect().right <= r(buttons[0]).left + 0.5; })(),
      names: buttons.map((x) => x.getAttribute('aria-label')),
    };
  });
  ok('head: 36 px (and its line), label and buttons in it, none over the code', head.head === 37 && head.inRow && head.beside && head.names.join('|') === '줄바꿈|코드 복사', JSON.stringify(head));
  /* a long label wraps in the room the buttons leave, and the head grows with it */
  const long = await block.evaluate((f) => new Promise((done) => {
    const cap = f.querySelector('figcaption'), text = cap.lastChild, was = text.textContent;
    text.textContent = 'packages/react/src/a-rather-long-directory-name/and-a-longer-file-name-still-for-the-head.json '.repeat(2);
    requestAnimationFrame(() => {
      const r = (e) => e.getBoundingClientRect(), range = document.createRange(), first = f.querySelector('button');
      range.selectNodeContents(cap);
      const rects = [...range.getClientRects()], res = [rects.every((x) => x.right <= r(first).left + 0.5), Math.round(r(f.querySelector('pre')).top - r(f).top)];
      text.textContent = was; done(res);
    });
  }));
  ok('a long label wraps clear of the buttons, the head growing', long[0] && long[1] > 36, JSON.stringify(long));

  /* the code area: within maxHeight (260), scrolls both ways, by keyboard too */
  const pre = block.locator('pre');
  /* the code area, with its rims and the head's line (#250): the figure less the head, 260 px when capped */
  const box = await pre.evaluate((x) => { const f = x.closest('figure'); return [f.getBoundingClientRect().height - f.querySelector('figcaption').clientHeight, x.scrollHeight > x.clientHeight, x.scrollWidth > x.clientWidth, x.getAttribute('aria-labelledby') && document.getElementById(x.getAttribute('aria-labelledby')).textContent]; });
  ok('code area: 260 px when capped (the rims and the head\'s line included), scrolls down and sideways, named by the label', Math.abs(box[0] - 260) <= 0.5 && box[1] && box[2] && box[3] === '요청 본문', JSON.stringify(box));
  await pre.focus();
  for (let i = 0; i < 3; i++) await p.keyboard.press('ArrowDown');
  await p.keyboard.press('End');
  /* until it moves (or 3 s): WebKit scrolls by the keys smoothly, so two frames under load can still read 0 */
  await pre.evaluate((x) => new Promise((done) => { const t0 = performance.now(); const tick = () => (x.scrollTop > 0 || performance.now() - t0 > 3000 ? done() : requestAnimationFrame(tick)); tick(); }));
  const keyed = await pre.evaluate((x) => [document.activeElement === x, x.scrollTop]);
  ok('code area: focused by keyboard, it scrolls with the keys', keyed[0] && keyed[1] > 0, JSON.stringify(keyed));
  /* at the end, the last line clears the sideways scrollbar */
  const end = await pre.evaluate((x) => {
    x.scrollTop = x.scrollHeight;
    const range = document.createRange(), code = x.querySelector('code'), last = code.lastChild;
    range.setStart(last, Math.max(0, last.textContent.length - 1)); range.setEnd(last, last.textContent.length);
    const bar = x.offsetHeight - x.clientHeight - parseFloat(getComputedStyle(x).borderTopWidth);
    return [range.getBoundingClientRect().bottom, x.getBoundingClientRect().bottom - bar, bar];
  });
  ok('code area: the last line clears the scrollbar', end[0] <= end[1] + 0.5, JSON.stringify(end.map((n) => Math.round(n * 10) / 10)));

  /* wrap: no sideways scroll, more height of text; and back */
  const toggle = block.getByRole('button', { name: '줄바꿈' });
  const lines = () => pre.evaluate((x) => [x.scrollWidth > x.clientWidth + 0.5, x.scrollHeight]);
  const before = await lines();
  await toggle.click();
  const wrapped = await lines(), pressed = await toggle.getAttribute('aria-pressed');
  await toggle.click();
  const back = await lines();
  ok('wrap: no sideways scroll, longer text; pressed again, back as it was', before[0] && !wrapped[0] && wrapped[1] > before[1] && pressed === 'true' && back[0] === before[0] && back[1] === before[1], JSON.stringify({ before, wrapped, back, pressed }));

  /* copy: the exact code (Chromium reads it back), a check, said; by keyboard (WebKit does not focus a clicked button) */
  const code = await pre.evaluate((x) => x.textContent);
  const btn = block.getByRole('button', { name: '코드 복사' });
  await btn.focus(); await p.keyboard.press('Enter');
  await p.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some((s) => s.textContent));
  const said = await p.evaluate(() => [...document.querySelectorAll('[role=status]')].map((s) => s.textContent).filter(Boolean).join('|'));
  const done = await btn.evaluate((x) => x.querySelector('.sg-copy-glyph').hasAttribute('data-done'));
  if (engine === 'chromium') {
    const got = await p.evaluate(() => navigator.clipboard.readText());
    ok('copy: the exact code, a check, and said', got === code && done && said === '복사했습니다', `${got.length}/${code.length} chars · ${done} · ${said}`);
  } else if (said === '복사했습니다') {
    ok('copy: a check, and said', done);
  } else {
    ok('copy refused: said, the code selected', said.startsWith('복사하지 못했습니다') && (await p.evaluate(() => getSelection().toString())) === code, said);
  }
  /* refused, in every engine: the code area takes the focus and the code is selected, all of it */
  await p.evaluate(() => { Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: () => Promise.reject(new Error('denied')) } }); });
  const term = p.locator('[data-demo="code"] figure');
  await term.getByRole('button', { name: '코드 복사' }).focus(); await p.keyboard.press('Enter');
  await p.waitForFunction(() => [...document.querySelectorAll('[role=status]')].some((s) => s.textContent.startsWith('복사하지 못했습니다')));
  const refused = await term.evaluate((f) => [document.activeElement === f.querySelector('pre'), getSelection().toString()]);
  ok('refused: the code area focused, the code selected', refused[0] && refused[1] === 'npm i @satin-glass/react', JSON.stringify(refused));
  /* the call with nothing set: no label and no head; the copy button at the end beside the code area (which narrows
     for it), its middle level with the first line's, inside the figure */
  const bare = await term.evaluate((f) => {
    const r = (e) => e.getBoundingClientRect(), pre = f.querySelector('pre'), btn = f.querySelector('button');
    const range = document.createRange(); range.selectNodeContents(pre.firstChild); const line = range.getClientRects()[0];
    return [f.querySelector('figcaption'), Math.round(r(pre).top - r(f).top), r(btn).left >= r(pre).right - 0.5, r(btn).right <= r(f).right, Math.abs((r(btn).top + r(btn).bottom) / 2 - (line.top + line.bottom) / 2) <= 1, Math.round(r(f).height)];
  });
  ok('nothing set: no head, the copy button beside the code at its first line', bare[0] === null && bare[1] === 6 && bare[2] && bare[3] && bare[4] && bare[5] === 46, JSON.stringify(bare));
  /* a larger small-control size (a theme token): the head grows with the buttons; with no head, the block grows to
     hold them; no button over the code either way */
  const big = await p.evaluate(() => [...document.querySelectorAll('[data-demo^="code"] figure')].map((f) => {
    f.style.setProperty('--sg-size-control-sm', '48px');
    const r = (e) => e.getBoundingClientRect(), pre = r(f.querySelector('pre')), fr = r(f);
    const res = [...f.querySelectorAll('button')].every((b) => { const x = r(b); return x.height === 48 && x.top >= fr.top && x.bottom <= fr.bottom && (x.bottom <= pre.top + 0.5 || x.left >= pre.right - 0.5 || x.right <= pre.left + 0.5); });
    f.style.removeProperty('--sg-size-control-sm');
    return res;
  }));
  ok('small controls of 48 px: the buttons grow, none over the code', big.length === 2 && big.every(Boolean), JSON.stringify(big));
  /* the head's focus rings are inside the buttons (the figure clips) */
  /* by keyboard (WebKit's Tab skips buttons: there the focus is moved by script, which it shows as keyboard focus) */
  await block.getByRole('button', { name: '코드 복사' }).focus(); await p.keyboard.press('Shift+Tab');
  const toggleRing = await block.getByRole('button', { name: '줄바꿈' }).evaluate((x) => { if (document.activeElement !== x) x.focus(); const s = getComputedStyle(x); return [x.matches(':focus-visible'), s.outlineStyle, parseFloat(s.outlineOffset), parseFloat(s.outlineWidth)]; });
  ok('head buttons: the focus ring inside the button', toggleRing[0] && toggleRing[1] === 'solid' && toggleRing[2] === -toggleRing[3], JSON.stringify(toggleRing));
  /* pressed and not differ under the pointer too: each fill read once the button's transitions end (the hover fill
     eases in from the idle one, and the pressed fill from the hover one: read straight after the click, a busy
     machine still showed the hover fill) */
  const tg = block.getByRole('button', { name: '줄바꿈' });
  /* (2 s at most: one still running then is reported, not waited on) */
  const fill = (x) => Promise.race([Promise.all(x.getAnimations().map((a) => a.finished.catch(() => {}))), new Promise((r) => setTimeout(r, 2000))])
    .then(() => [getComputedStyle(x).backgroundColor, x.getAttribute('aria-pressed'), x.getAnimations().length === 0]);
  await tg.hover();
  const hoverOff = await tg.evaluate(fill);
  await tg.click(); await tg.hover();
  const hoverOn = await tg.evaluate(fill);
  await tg.click();
  ok('wrap toggle: pressed and not differ under the pointer', hoverOff[1] === 'false' && hoverOn[1] === 'true' && hoverOff[2] && hoverOn[2] && hoverOn[0] !== hoverOff[0], JSON.stringify([hoverOff, hoverOn]));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

{
  const { p, ctx, inline, block, errs } = await open('lang=ko', 390);
  const fit = await Promise.all([inline, block].map((d) => d.evaluate((e) => {
    const card = e.closest('.demo').getBoundingClientRect();
    return [...e.querySelectorAll('figure, .sg-code')].concat(e.matches('figure') ? [e] : []).every((x) => { const r = x.getBoundingClientRect(); return r.left >= card.left - 0.5 && r.right <= card.right + 0.5; });
  })));
  ok('390 px: blocks and inline code inside the card', fit.every(Boolean), JSON.stringify(fit));
  ok('390 px: no horizontal page scroll', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth));
  ok('390 px: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* the edge and the head's line: the separator, the strong one in high contrast; the pressed toggle filled */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { ctx, block, errs } = await open(`lang=en&${q}`);
  const c = await block.evaluate((f, hc) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${hc ? '--sg-separator-strong' : '--sg-separator'})`; f.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    const toggle = f.querySelector('button[aria-pressed]'), idle = getComputedStyle(toggle).backgroundColor;
    toggle.click();
    /* the fill moves off the idle one within 1 s (its transition runs on its own: on a busy runner two frames can still
       show its start) */
    const start = performance.now();
    return new Promise((r) => {
      const check = () => {
        const filled = toggle.getAttribute('aria-pressed') === 'true' && idle !== getComputedStyle(toggle).backgroundColor;
        if (!filled && performance.now() - start < 1000) { requestAnimationFrame(check); return; }
        const res = [getComputedStyle(f).boxShadow.includes(want), getComputedStyle(f.querySelector('figcaption')).borderBottomColor === want, filled];
        toggle.click(); r(res);
      };
      requestAnimationFrame(check);
    });
  }, q.includes('hc'));
  ok(`${q}: the edge and the head's line in the separator colour; the pressed toggle filled`, c.every(Boolean), JSON.stringify(c));
  ok(`${q}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* right to left: the head mirrors (buttons at the inline end, the left), the code still runs left to right */
{
  const { p, ctx, block, errs } = await open('lang=ko');
  const rtl = await block.evaluate((f) => new Promise((done) => {
    f.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => {
      const r = (e) => e.getBoundingClientRect(), pre = f.querySelector('pre'), cap = f.querySelector('figcaption'), btns = [...f.querySelectorAll('button')];
      const range = document.createRange(); range.selectNodeContents(cap);
      const res = [getComputedStyle(pre).direction, getComputedStyle(cap).direction, btns.every((b) => r(b).left < r(f).left + 100), range.getBoundingClientRect().left >= Math.max(...btns.map((b) => r(b).right)) - 0.5];
      f.removeAttribute('dir'); done(res);
    });
  }));
  ok('right to left: the head mirrored, clear of the label; the code left to right', rtl[0] === 'ltr' && rtl[1] === 'rtl' && rtl[2] && rtl[3], JSON.stringify(rtl));
  /* with no head, the button moves to the left of the code */
  const bareRtl = await p.locator('[data-demo="code"] figure').evaluate((f) => new Promise((done) => {
    f.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => { const r = (e) => e.getBoundingClientRect(), b = r(f.querySelector('button')), pre = r(f.querySelector('pre')); const res = [b.left >= r(f).left, b.right <= pre.left + 0.5]; f.removeAttribute('dir'); done(res); });
  }));
  ok('right to left, no head: the button left of the code', bareRtl.every(Boolean), JSON.stringify(bareRtl));
  ok('right to left: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (engine === 'chromium') {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, forcedColors: 'active' });
  const p = await ctx.newPage();
  await p.goto(`${pw.GALLERY}/?rm=1&lang=ko#/type`);
  const f = p.locator('[data-demo="code-block"] figure');
  await f.waitFor();
  const fc = await f.evaluate((x) => [getComputedStyle(x).outlineWidth, getComputedStyle(x.querySelector('figcaption')).borderBottomColor, getComputedStyle(x).color]);
  ok('forced colours: the block outlined, the head’s line in the text colour', fc[0] === '1px' && fc[1] === fc[2], JSON.stringify(fc));
  /* the pressed toggle in the system's selection colours, and its focus ring still a ring over them */
  const tg = f.getByRole('button', { name: '줄바꿈' });
  /* read once the button's colour transition is over */
  const settle = () => p.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => {}))));
  await tg.click(); await p.mouse.move(0, 0); await settle();
  const unfocused = await tg.evaluate((x) => { x.blur(); const s = getComputedStyle(x); return [s.backgroundColor, s.color, s.outlineStyle]; });
  await tg.focus(); await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Tab');
  const focused = await tg.evaluate((x) => { const s = getComputedStyle(x); return [document.activeElement === x, s.outlineStyle, s.outlineColor, s.backgroundColor]; });
  /* the system's Highlight and HighlightText, to compare with: hovered and not, the pressed toggle shows them */
  const sys = await p.evaluate(() => { const s = document.createElement('span'); s.style.cssText = 'background: Highlight; color: HighlightText; forced-color-adjust: none'; document.body.append(s); const c = getComputedStyle(s); const r = [c.backgroundColor, c.color]; s.remove(); return r; });
  await tg.hover(); await settle();
  const hovered = await tg.evaluate((x) => [getComputedStyle(x).backgroundColor, getComputedStyle(x).color]);
  ok('forced colours: pressed in Highlight and HighlightText, hovered too', unfocused[0] === sys[0] && unfocused[1] === sys[1] && hovered[0] === sys[0] && hovered[1] === sys[1], JSON.stringify({ sys, unfocused, hovered }));
  /* held down by the keyboard (Space), still the system's colours */
  await p.mouse.move(0, 0); await tg.focus(); await p.keyboard.down(' '); await settle();
  const held = await tg.evaluate((x) => [getComputedStyle(x).backgroundColor, getComputedStyle(x).color, x.matches(':active'), x.matches(':hover')]);
  await p.keyboard.up(' '); await settle();
  ok('forced colours: pressed and held by the keyboard (pointer away), still Highlight and HighlightText', held[0] === sys[0] && held[1] === sys[1] && held[2] && !held[3], JSON.stringify({ sys, held }));
  ok('forced colours: the pressed toggle’s focus ring distinct from its fill', unfocused[2] === 'none' && focused[0] && focused[1] === 'solid' && focused[2] !== focused[3], JSON.stringify({ unfocused, focused }));
  await ctx.close();
}

/* no label, both buttons, at 320 px: the labelled block made label-less in place (its caption and head class taken
   away; React writes neither again on a wrap change), with long lines and maxHeight. The buttons stay inside the
   figure, beside the code (never over it) and level with its first line, before and after wrapping; the code still
   scrolls down inside maxHeight */
{
  const { p, ctx, block, errs } = await open('lang=ko');
  const measure = () => block.evaluate((f) => {
    const r = (e) => e.getBoundingClientRect(), fr = r(f), pre = f.querySelector('pre'), pr = r(pre);
    const range = document.createRange(); range.selectNodeContents(pre.querySelector('code')); const line = range.getClientRects()[0];
    const btns = [...f.querySelectorAll('button')].map(r);
    return { inside: btns.every((x) => x.left >= fr.left && x.right <= fr.right && x.top >= fr.top && x.bottom <= fr.bottom),
      beside: btns.every((x) => x.left >= pr.right - 0.5), level: btns.every((x) => Math.abs((x.top + x.bottom) / 2 - (line.top + line.bottom) / 2) <= 1),
      preTop: Math.round(pr.top - fr.top), scrolls: pre.scrollHeight > pre.clientHeight + 1, wrap: f.hasAttribute('data-wrap'), width: Math.round(fr.width) };
  });
  await block.evaluate((f) => { f.querySelector('figcaption').remove(); f.classList.remove('sg-codeblock--head'); f.style.width = '320px'; });
  const before = await measure();
  await block.getByRole('button', { name: '줄바꿈' }).click();
  const after = await measure();
  ok('no label, two buttons, 320 px: inside the figure, beside the code at its first line, before and after wrapping',
    [before, after].every((m) => m.inside && m.beside && m.level && m.preTop === 6 && m.scrolls && m.width === 320) && !before.wrap && after.wrap, JSON.stringify({ before, after }));
  ok('no label at 320 px: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* The code area inside the figure's rounded corners (#250): it stops short of them (the rim, 4 px from the sides, 6 px
   from the rounded ends), so its square corners lie inside the curve, with and without a head, left to right and right
   to left; the code where it was (its box 16 px in and, with a head, 49 px down: 36, the line, 12; with none, 12 px
   down and 20 px from the buttons right to left, their own 4 px and the area's 16). Then, with scrollbars in their own
   gutter (Chromium), the sideways thumb read at the start and at the end: its first columns as tall as its last,
   mirrored (the curve cut the start's cap by 5 px of its middle before), judged on macOS only as composer-dock.spec.mjs
   does. */
const figRoom = (f, s) => {
  const fr = f.getBoundingClientRect(), r = s.getBoundingClientRect(), cs = getComputedStyle(f);
  const one = (rad, dx, dy) => { const R = parseFloat(rad) || 0; return dx >= R || dy >= R ? R : R - Math.hypot(R - dx, R - dy); };
  return Math.min(one(cs.borderTopLeftRadius, r.left - fr.left, r.top - fr.top), one(cs.borderTopRightRadius, fr.right - r.right, r.top - fr.top),
    one(cs.borderBottomLeftRadius, r.left - fr.left, fr.bottom - r.bottom), one(cs.borderBottomRightRadius, fr.right - r.right, fr.bottom - r.bottom));
};
for (const dir of ['ltr', 'rtl']) {
  const { p, ctx, errs } = await open('lang=ko');
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const g = await p.evaluate((room) => {
    const roomF = eval(room);
    return [...document.querySelectorAll('[data-demo="code-block"] figure, [data-demo="code"] figure')].map((f) => {
      /* the code's box: the area's content edge (not a glyph's bounds, which follow the platform's monospace font) */
      const pre = f.querySelector('pre'), fr = f.getBoundingClientRect(), pr = pre.getBoundingClientRect(), cs = getComputedStyle(pre);
      const line = { top: pr.top + pre.clientTop + parseFloat(cs.paddingTop), left: pr.left + pre.clientLeft + parseFloat(cs.paddingLeft) }, btn = f.querySelector('button')?.getBoundingClientRect();
      return { head: !!f.querySelector('figcaption'), room: Math.round(roomF(f, pre) * 100) / 100, top: Math.round(line.top - fr.top), left: Math.round(line.left - fr.left),
        fromButtons: btn && !f.querySelector('figcaption') && getComputedStyle(f).direction === 'rtl' ? Math.round(line.left - btn.right) : null };
    });
  }, String(figRoom));
  ok(`code area (${dir}): inside the figure's rounded corners, the code where it was`, g.length >= 2 && g.some((x) => x.head) && g.some((x) => !x.head)
    && g.every((x) => x.room > 0 && (x.head ? x.top === 49 && x.left === 16 : x.top === 12 && (dir === 'rtl' ? x.fromButtons === 20 : x.left === 16))), JSON.stringify(g));
  ok(`code area (${dir}): no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}
if (engine === 'chromium') {
  const sb = await pw.chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
  const ctx = await sb.newContext({ viewport: { width: 390, height: 900 } }), p = await ctx.newPage();
  await p.goto(`${pw.GALLERY}/?rm=1&lang=ko#/type`);
  const pre = p.locator('[data-demo="code-block"] figure pre');
  await pre.waitFor(); await p.evaluate(() => document.fonts.ready);
  await pre.scrollIntoViewIfNeeded();
  for (const end of ['start', 'end']) {
    const k = await pre.evaluate((x, end) => {
      /* at the bottom too, so the bottom padding (the background read) shows above the bar, not a line of code */
      x.scrollLeft = end === 'start' ? 0 : x.scrollWidth; x.scrollTop = x.scrollHeight;
      const r = x.getBoundingClientRect(), h = x.offsetHeight - x.clientHeight - x.clientTop;
      return { x: r.left, y: r.bottom - h, w: r.width, h };
    }, end);
    if (!k.h) { console.log(`SKIP code area, scrolled to the ${end}: no gutter (overlay scrollbars here)`); continue; }
    await p.mouse.move(k.x + k.w / 2, k.y - 20); await p.waitForTimeout(300);
    const png = await p.screenshot({ clip: { x: k.x, y: k.y - 2, width: k.w, height: k.h + 2 } });
    /* per column of the gutter, how many pixels differ from the code area's background (2 px above the bar, in its
       bottom padding) by 20 or more */
    const cols = await p.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      c.drawImage(bmp, 0, 0);
      const d = c.getImageData(0, 0, bmp.width, bmp.height).data, luma = (x, y) => { const i = (y * bmp.width + x) * 4; return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; };
      const bg = luma(Math.floor(bmp.width / 2), 0), out = [];
      /* not the outermost column and row: the figure's hairline, where the area reached its edge */
      for (let x = 1; x < bmp.width - 1; x++) { let n = 0; for (let y = 2; y < bmp.height - 1; y++) if (Math.abs(luma(x, y) - bg) >= 20) n++; out.push(n); }
      return out;
    }, png.toString('base64'));
    /* the hairline's own pixels at the curve read as one or two per column: the thumb is where 3 or more are */
    const thumb = cols.map((n) => (n >= 3 ? n : 0));
    const first = thumb.findIndex((n) => n > 0), last = thumb.length - 1 - [...thumb].reverse().findIndex((n) => n > 0);
    const head = thumb.slice(first, first + 5), tail = thumb.slice(Math.max(first, last - 4), last + 1).reverse();
    const whole = k.h > 0 && first >= 0 && last - first >= 12 && head.every((n, i) => Math.abs(n - tail[i]) <= 1);
    if (process.platform !== 'darwin') console.log(`INFO code area, scrolled to the ${end}: the thumb's ends are judged on macOS only (here: ${process.platform}) — ${JSON.stringify({ first, last, head, tail })}`);
    else ok(`code area, scrolled to the ${end}: the sideways thumb's two ends alike (the figure's curve cuts neither)`, whole, JSON.stringify({ first, last, head, tail, bar: k.h }));
  }
  await ctx.close(); await sb.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
