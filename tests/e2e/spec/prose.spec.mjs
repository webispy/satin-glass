// Prose (#14) on the docs "Typography" page ("리치 텍스트"): the type scale at both sizes (md: body and headings from
// title 2; sm: callout and a step smaller), the outer edges trimmed, inline code and code blocks in the Code and
// CodeBlock looks, links in the Link look, quotes, task lists, tables (header words whole in Korean; a wide one
// scrolls inside its wrapper, which takes a visible focus ring), a library component inside the text left alone, an
// app's own class winning over every rule (zero specificity), the same styles outside a .sg-root, right to left,
// 390 px, the four themes and forced colours; a code block's scrollbars inside its rounded corners (#250).
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/prose.spec.mjs; or by hand on a served docs build, one case:
//   BROWSER=webkit npx playwright test --config tests/e2e/playwright.config.mjs spec/prose -g 'outside' --trace on
//   (Q for settings: Q='?mode=dark&hc=1&rt=1'; every test sets its own motion and language, as the suite did, and the
//   tests that read painted colours or pixels (the looks and the tick, the themes, forced colours, the scrollbar's
//   thumb) leave Q's theme and transparency out)
// covers: foundation, css
//
// Playwright Test (#60), split as edge.spec.mjs is (its header gives the rules): each block of the suite is a test on
// a page of its own (one for each theme and direction it went through); the checks are the suite's own lines, with
// the same names. Each test names its language, as the suite did, whatever E2E_LANG says. Forced colours, emulated in
// Chromium only, skips in the other engines, and so does the sideways thumb, read with scrollbars in their own gutter
// from a browser launched with them drawn (one per worker, in Chromium only), as the suite launched a second one. The
// 390 px check that also said "no page errors" keeps its name and condition, on the errors of that test's own pages
// (the pageErrors fixture); the suite's other "no page errors" lines give way to the run's own check of every test's
// page errors (line-reporter.mjs). One fixed wait, kept: 300 ms with the pointer on the code block before its
// scrollbar's picture is taken, for the bar's hover look, which the browser draws and nothing on the page shows.
import { test, check, skip, withQ, engine, launch, watch, pw } from '../fixtures.mjs';

const PAINT = ['mode', 'hc', 'rt'];

const open = async (newPage, q = '', width = 1280, opts = {}, drop = []) => {
  const p = await newPage({ viewport: { width, height: 900 }, ...opts });
  await p.goto(`${pw.GALLERY}/${withQ(`rm=1&${q}`, drop)}#/type`);
  const md = p.locator('[data-demo="prose"] .sg-prose'), sm = p.locator('[data-demo="prose-sm"] .sg-prose');
  await md.waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, md, sm };
};
/* the thumb's test (Chromium) takes its page from a browser launched with scrollbars drawn, one per worker, as the
   suite launched a second one (none in the other engines, where the test skips): `scrollbarPage(options)` is a page
   of its own in it, its errors collected as newPage's are, its context closed after the test */
const withScrollbars = test.extend({
  scrollbars: [async ({}, use) => {
    const sb = engine === 'chromium' ? await launch({ ignoreDefaultArgs: ['--hide-scrollbars'] }) : null;
    await use(sb);
    await sb?.close();
  }, { scope: 'worker', timeout: 0 }],
  scrollbarPage: async ({ scrollbars, pageErrors }, use) => {
    const made = [];
    await use(async (options = {}) => {
      const ctx = await scrollbars.newContext(options);
      made.push(ctx);
      return watch(await ctx.newPage(), pageErrors);
    });
    /* every one tried, then the first failure reported, as newPage's (fixtures.mjs) */
    const failed = (await Promise.allSettled(made.map((ctx) => ctx.close()))).filter((r) => r.status === 'rejected').map((r) => r.reason);
    if (failed.length) throw failed[0];
  },
});
/* a token's value, resolved where the element is */
const tok = (el, name, prop = 'color') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; el.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };

test('the type scale, the looks, a component inside, zero specificity, task lists, edges, a theme boundary, tables', async ({ newPage }) => {
  const { p, md, sm } = await open(newPage, 'lang=ko', 1280, {}, PAINT);
  const sizes = await Promise.all([md, sm].map((x) => x.evaluate((r) => {
    const cs = (sel) => getComputedStyle(r.querySelector(sel));
    return { p: [cs('p').fontSize, cs('p').lineHeight], h2: [cs('h2').fontSize, cs('h2').fontWeight], h3: [cs('h3').fontSize, cs('h3').fontWeight], first: cs('h2').marginTop, last: getComputedStyle(r.lastElementChild).marginBottom, gap: cs('p').marginBottom };
  })));
  check('md: body 16/24, h2 title 3 (20), h3 headline (17, 620)', JSON.stringify([sizes[0].p, sizes[0].h2[0], sizes[0].h3]) === JSON.stringify([['16px', '24px'], '20px', ['17px', '620']]), JSON.stringify(sizes[0]));
  check('sm: callout 15, h2 headline (17), h3 body (16) at 620', sizes[1].p[0] === '15px' && sizes[1].h2[0] === '17px' && JSON.stringify(sizes[1].h3) === JSON.stringify(['16px', '620']), JSON.stringify(sizes[1]));
  check('edges trimmed: the first heading starts at the top, the last block leaves no space; paragraphs 12 px apart', sizes.every((s) => s.first === '0px' && s.last === '0px' && s.gap === '12px'), JSON.stringify(sizes));

  const looks = await md.evaluate((r, tokSrc) => {
    const tok = new Function(`return (${tokSrc})`)();
    const code = r.querySelector('p code'), pre = r.querySelector('pre'), inPre = pre.querySelector('code'), a = r.querySelector('p a[href^="http"]'), q = r.querySelector('blockquote'), task = r.querySelector('li:has(> input)');
    const s = (e) => getComputedStyle(e);
    return {
      code: [s(code).backgroundColor === tok(r, '--sg-fill', 'backgroundColor'), s(code).fontFamily === tok(r, '--sg-font-mono', 'fontFamily'), parseFloat(s(code).fontSize) / parseFloat(s(code.parentElement).fontSize)],
      pre: [s(pre).backgroundColor === tok(r, '--sg-surface', 'backgroundColor'), s(pre).borderTopLeftRadius, s(pre).fontSize, s(pre).overflowX, s(pre).direction],
      inPre: [s(inPre).paddingLeft, s(inPre).backgroundColor],
      link: [s(a).color === tok(r, '--sg-link-text'), s(a).textDecorationLine],
      quote: [s(q).borderInlineStartWidth, s(q).color === tok(r, '--sg-label-secondary')],
      task: s(task).listStyleType,
    };
  }, tok.toString());
  check('inline code: the Code look (fill, mono, 0.9 of the text)', looks.code[0] && looks.code[1] && Math.abs(looks.code[2] - 0.9) < 0.01, JSON.stringify(looks.code));
  check('code block: a surface, radius 16, 13 px mono, scrolling, left to right; its code plain', looks.pre[0] && JSON.stringify(looks.pre.slice(1)) === JSON.stringify(['16px', '13px', 'auto', 'ltr']) && looks.inPre[0] === '0px' && looks.inPre[1] === 'rgba(0, 0, 0, 0)', JSON.stringify(looks));
  check('links: the link colour and an underline; quote: a 3 px bar and the secondary colour; task items have no bullet', looks.link[0] && looks.link[1] === 'underline' && looks.quote[0] === '3px' && looks.quote[1] && looks.task === 'none', JSON.stringify(looks));

  /* a library component inside the text keeps its own look: CodeBlock's code has no inline-code fill or padding */
  const lib = await md.evaluate((r) => { const c = r.querySelector('.sg-codeblock code'), pre = r.querySelector('.sg-codeblock pre'); return [getComputedStyle(c).paddingLeft, getComputedStyle(c).backgroundColor, getComputedStyle(pre).boxShadow === 'none' || !getComputedStyle(pre).boxShadow.includes('inset')]; });
  check('a CodeBlock inside the text: untouched by the prose rules', lib[0] === '0px' && lib[1] === 'rgba(0, 0, 0, 0)' && lib[2], JSON.stringify(lib));

  /* zero specificity: an app's class on an element wins */
  /* the app's stylesheet loaded before the library's, so only specificity can decide */
  const app = await md.evaluate((r) => {
    const st = document.createElement('style'); st.textContent = '.app-root { font-size: 18px; } .app-p { margin-bottom: 3px; } .app-code { background: rgb(1, 2, 3); }'; document.head.prepend(st);
    const pEl = r.querySelector('p'), c = r.querySelector('p code'); r.classList.add('app-root'); pEl.classList.add('app-p'); c.classList.add('app-code');
    const res = [getComputedStyle(r).fontSize, getComputedStyle(pEl).marginBottom, getComputedStyle(c).backgroundColor];
    r.classList.remove('app-root'); pEl.classList.remove('app-p'); c.classList.remove('app-code'); st.remove(); return res;
  });
  check('an app’s own class wins over the prose rules, on the root too, even loaded first (zero specificity)', app[0] === '18px' && app[1] === '3px' && app[2] === 'rgb(1, 2, 3)', JSON.stringify(app));

  /* task lists as GFM renders them, tight and loose; an ordinary item with a checkbox in its text keeps its bullet */
  const tasks = await md.evaluate((r) => {
    const ul = document.createElement('ul');
    ul.innerHTML = '<li class="task-list-item"><p><input type="checkbox" disabled> Loose</p></li><li>Receive updates <input type="checkbox"></li>';
    r.querySelector('blockquote').before(ul);
    const [loose, plain] = ul.children, tight = r.querySelector('li.task-list-item');
    const at = (li) => li.querySelector('input').getBoundingClientRect().left - li.getBoundingClientRect().left;
    const res = [getComputedStyle(tight).listStyleType, getComputedStyle(loose).listStyleType, getComputedStyle(plain).listStyleType, at(tight) < 0, at(loose) < 0, at(plain) > 0];
    ul.remove(); return res;
  });
  check('task lists: tight and loose items lose the bullet, the box in its place; an ordinary item keeps it', JSON.stringify(tasks) === JSON.stringify(['none', 'none', 'disc', true, true, true]), JSON.stringify(tasks));
  /* the boxes are drawn as the library's checkbox, a text line's size, not the browser's greyed disabled box: done
     in the accent, open with a ring */
  const boxes = await md.evaluate((r) => {
    const probe = document.createElement('span'); probe.style.color = 'var(--sg-accent)'; r.append(probe); const accent = getComputedStyle(probe).color; probe.remove();
    return [...r.querySelectorAll('li.task-list-item > input')].map((i) => { const c = getComputedStyle(i); return { appearance: c.appearance, size: +(i.getBoundingClientRect().width / parseFloat(getComputedStyle(i.parentElement).fontSize)).toFixed(2), done: i.checked, accent: c.backgroundColor === accent, ring: c.boxShadow.includes('inset'), opacity: c.opacity }; });
  });
  check('task lists: the boxes are drawn (1em, accent when done, a ring when open), not dimmed', boxes.length === 2 && boxes.every((x) => x.appearance === 'none' && x.size === 1 && x.ring && x.opacity === '1' && x.accent === x.done), JSON.stringify(boxes));
  /* and the done box shows its tick, as painted: pixels in the box that stand out from its accent fill (an open box has
     none inside its ring) */
  const ticks = [];
  for (const sel of ['li.task-list-item > input:checked', 'li.task-list-item > input:not(:checked)']) {
    const box = md.locator(sel).first();
    await box.scrollIntoViewIfNeeded();
    const png = await box.screenshot({ animations: 'disabled' });
    ticks.push(await p.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d'); c.drawImage(bmp, 0, 0);
      const d = c.getImageData(0, 0, bmp.width, bmp.height).data, luma = (x, y) => { const i = (y * bmp.width + x) * 4; return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; };
      /* the fill read a quarter in from the top left (no tick there); the inside: a quarter in from each edge, clear of
         the ring and its rounded corners */
      const x0 = Math.round(bmp.width / 4), y0 = Math.round(bmp.height / 4), fill = luma(x0, y0);
      let n = 0;
      for (let y = y0; y < bmp.height - y0; y++) for (let x = x0; x < bmp.width - x0; x++) if (Math.abs(luma(x, y) - fill) >= 60) n++;
      return n;
    }, png.toString('base64')));
  }
  check('task lists: the done box shows its tick; the open one is empty inside', ticks[0] >= 6 && ticks[1] === 0, JSON.stringify(ticks));

  /* the last block leaves no space under it: the footnotes (their list inside too), or a table scroller */
  const edge = await md.evaluate((r) => {
    const gap = () => r.getBoundingClientRect().bottom - r.lastElementChild.getBoundingClientRect().bottom;
    const fn = r.querySelector('section[data-footnotes]'), inner = fn.getBoundingClientRect().bottom - fn.querySelector('ol').getBoundingClientRect().bottom;
    const before = gap(), w = r.querySelector('.sg-prose-table-scroll').cloneNode(true); w.removeAttribute('aria-labelledby'); r.append(w);
    const after = gap(); w.remove(); return [before, inner, after];
  });
  check('the last block leaves no space: footnotes and their list, a table scroller', edge.every((x) => Math.abs(x) < 0.5), JSON.stringify(edge));

  /* a theme boundary inside the text switches the lines too */
  const nested = await md.evaluate((r) => {
    const d = document.createElement('div'); d.setAttribute('data-sg-theme', 'dark-hc'); d.innerHTML = '<hr><span style="color: var(--sg-separator-strong)">x</span>'; r.append(d);
    const res = [getComputedStyle(d.querySelector('hr')).backgroundColor, getComputedStyle(d.querySelector('span')).color]; d.remove(); return res;
  });
  check('a high-contrast boundary inside the text: its rules in the strong separator', nested[0] === nested[1], JSON.stringify(nested));

  /* the table: header cells start-aligned and secondary, an align attribute kept */
  const tbl = await md.evaluate((r) => { const th = r.querySelector('th'), num = r.querySelector('td[align="right"]'); return [getComputedStyle(th).textAlign, getComputedStyle(num).textAlign, getComputedStyle(th).fontWeight]; });
  check('table: header cells start-aligned at 600, a right-aligned column kept', ['start', 'left'].includes(tbl[0]) && ['right', '-webkit-right', '-moz-right'].includes(tbl[1]) && tbl[2] === '600', JSON.stringify(tbl));
});

/* 390 px: nothing runs out of the cards; Korean header words stay whole; a wide table scrolls inside its wrapper, which
   the keyboard reaches and which shows an inset ring */
test('390 px: header words, a wide table, its wrapper by Tab', async ({ newPage, pageErrors }) => {
  const { p, md } = await open(newPage, 'lang=ko', 390);
  /* lines of a header's text: the tops of its characters' boxes */
  const th = await md.evaluate((r) => [...r.querySelectorAll('th')].map((h) => {
    const range = document.createRange(), tops = new Set(), t = h.firstChild;
    for (let i = 0; i < t.length; i++) { range.setStart(t, i); range.setEnd(t, i + 1); const box = range.getBoundingClientRect(); if (box.width) tops.add(Math.round(box.top)); }
    return [h.textContent, tops.size];
  }));
  check('390 px: Korean header words stay whole ("크기" on one line; "줄 높이" breaks only between its words)', th.every(([text, n]) => n <= text.split(' ').length), JSON.stringify(th));
  const wide = await md.evaluate((r) => {
    const tr = r.querySelector('tbody tr'), td = document.createElement('td'); td.textContent = 'a_very_long_identifier_that_cannot_wrap_at_all_0123456789'; td.style.whiteSpace = 'nowrap'; tr.append(td);
    const w = r.querySelector('.sg-prose-table-scroll');
    return [w.scrollWidth > w.clientWidth + 1, document.scrollingElement.scrollWidth <= innerWidth];
  });
  const moved = await md.evaluate((r) => { const w = r.querySelector('.sg-prose-table-scroll'); w.scrollLeft = 40; const res = [getComputedStyle(w).overflowX, w.scrollLeft > 0]; w.scrollLeft = 0; return res; });
  check('390 px: a wide table scrolls inside its wrapper (and moves), the page does not', wide.every(Boolean) && moved[0] === 'auto' && moved[1], JSON.stringify({ wide, moved }));
  /* Tab from the element before it lands on the wrapper (the kbd paragraph has no tab stop after its link) */
  const w = md.locator('.sg-prose-table-scroll');
  /* (#609) at rest its corners are square: a radius cut the ends off the table's last line */
  const corner = await w.evaluate((e) => getComputedStyle(e).borderRadius);
  check('table wrapper: square corners at rest, so every line keeps its whole length', corner === '0px', corner);
  await w.evaluate((x) => { const prev = x.previousElementSibling; prev.tabIndex = -1; prev.focus(); });
  await p.keyboard.press('Tab');
  const landed = await w.evaluate((x) => document.activeElement === x || (document.activeElement?.tagName === 'A' && document.activeElement.closest('p') === x.previousElementSibling));
  if (landed && (await w.evaluate((x) => document.activeElement !== x))) await p.keyboard.press('Tab');
  const ring = await w.evaluate((x) => { const s = getComputedStyle(x); return [document.activeElement === x, x.matches(':focus-visible'), s.outlineStyle, s.outlineWidth, s.outlineOffset, s.borderRadius]; });
  check('the table wrapper: reached by Tab, with an inset ring, its corners round while it shows', ring[0] && ring[1] && ring[5] === '6px' && ring[2] === 'solid' && ring[3] === '2px' && ring[4] === '-2px', JSON.stringify(ring));
  check('390 px: nothing wider than the page; no page errors', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth) && pageErrors.length === 0, pageErrors.join(' | '));
});

/* outside a .sg-root (plain HTML with the stylesheet): the same rules, and a focus ring of its own */
test('outside a .sg-root', async ({ newPage }) => {
  const { p } = await open(newPage, 'lang=en');
  const out = await p.evaluate(() => {
    const d = document.createElement('div'); d.className = 'sg-prose'; d.id = 'outside';
    d.innerHTML = '<h2>Outside</h2><p>A <a href="#x">link</a> and <code>code</code>.</p><details><summary>More</summary><p>Hidden</p></details>';
    document.body.prepend(d);
    const s = (e) => getComputedStyle(e);
    return [!!d.closest('.sg-root'), s(d.querySelector('h2')).fontSize, s(d.querySelector('p')).marginBottom, parseFloat(s(d.querySelector('code')).fontSize) / parseFloat(s(d.querySelector('p')).fontSize), s(d.querySelector('summary')).fontWeight];
  });
  check('outside a .sg-root: the same sizes and spacing', out[0] === false && out[1] === '20px' && out[2] === '12px' && Math.abs(out[3] - 0.9) < 0.01 && out[4] === '600', JSON.stringify(out));
  await p.evaluate(() => { document.activeElement?.blur?.(); });
  await p.keyboard.press('Tab');
  const ring = await p.evaluate(() => { const a = document.querySelector('#outside a'); if (document.activeElement !== a) a.focus(); const s = getComputedStyle(a); return [a.matches(':focus-visible'), s.outlineStyle, s.outlineWidth]; });
  check('outside a .sg-root: a link takes a 2 px focus ring by keyboard', ring[1] === 'solid' && ring[2] === '2px', JSON.stringify(ring));
});

/* right to left: the quote bar and list indents on the right; a code block still left to right */
test('right to left', async ({ newPage }) => {
  const { md } = await open(newPage, 'lang=ko');
  const rtl = await md.evaluate((r) => new Promise((done) => {
    r.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => {
      const s = (e) => getComputedStyle(e), q = r.querySelector('blockquote'), ul = r.querySelector('ul'), pre = r.querySelector('pre');
      const res = [s(q).borderRightWidth, s(q).borderLeftWidth, parseFloat(s(ul).paddingRight) > 0, s(pre).direction];
      r.removeAttribute('dir'); done(res);
    });
  }));
  check('right to left: the quote bar and list indent on the right; code still left to right', rtl[0] === '3px' && rtl[1] === '0px' && rtl[2] && rtl[3] === 'ltr', JSON.stringify(rtl));
});

/* the lines (code block edge, table rows): the separator, the strong one in high contrast */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) test(`the theme ${q}`, async ({ newPage }) => {
  const { md } = await open(newPage, `lang=en&${q}`, 1280, {}, PAINT);
  const c = await md.evaluate((r, hc) => {
    const probe = document.createElement('span'); probe.style.color = `var(${hc ? '--sg-separator-strong' : '--sg-separator'})`; r.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    /* the code block's edge: an outline 1 px in (#250: an inset shadow would be drawn inside its rim, a border) */
    const pre = getComputedStyle(r.querySelector('pre'));
    return [pre.outlineColor === want && pre.outlineWidth === '1px' && pre.outlineOffset === '-1px', getComputedStyle(r.querySelector('td')).borderBottomColor === want, want];
  }, q.includes('hc'));
  check(`${q}: code block edge and table lines in the ${q.includes('hc') ? 'strong ' : ''}separator colour`, c[0] && c[1], JSON.stringify(c));
});

test('forced colours', async ({ newPage }) => {
  if (engine !== 'chromium') return skip('forced colours', `${engine} does not emulate forced colours here`);
  const { md } = await open(newPage, 'lang=ko', 1280, { forcedColors: 'active' }, PAINT);
  const fc = await md.evaluate((r) => { const s = getComputedStyle(r.querySelector('pre')); return [s.outlineWidth, s.outlineStyle, s.borderTopColor, s.backgroundColor, s.borderTopWidth]; });
  /* its rim (a border) kept, in the page's colour, not drawn as a frame of the text's */
  check('forced colours: a code block keeps an outline, and its rim in the page\'s colour', fc[0] === '1px' && fc[1] === 'solid' && fc[2] === fc[3] && fc[4] === '6px', JSON.stringify(fc));
});

/* A code block's own scrollbars inside its own rounded corners (#250): its radius does not clip them, so a classic bar
   was drawn square past the curve, over the hairline. A transparent border (6 px at the top and bottom, 4 at the
   sides) is the rim: the padding box, where the bars are drawn, lies inside the curve, and the code is where it was
   (its box 16 px in and 12 px down), left to right and right to left, at 390 px where it scrolls sideways. Then,
   with scrollbars in their own gutter (Chromium), the thumb read at the start and the end: its first columns as tall
   as its last, mirrored, and none of it outside the curve; judged on macOS only, as composer-dock.spec.mjs does. */
for (const dir of ['ltr', 'rtl']) test(`a code block's scrollbars inside its corners, ${dir}`, async ({ newPage }) => {
  const { p, md } = await open(newPage, 'lang=ko', 390);
  await p.evaluate((d) => { document.documentElement.dir = d; }, dir);
  const g = await md.evaluate((r) => {
    const pre = r.querySelector('pre'), cs = getComputedStyle(pre), b = pre.getBoundingClientRect(), R = parseFloat(cs.borderBottomLeftRadius);
    const bt = parseFloat(cs.borderTopWidth), bs = parseFloat(cs.borderLeftWidth);
    const room = R - Math.hypot(R - bs, R - bt);   /* the padding box's corner against the curve (the four alike) */
    /* the code's box: the content edge (not a glyph's bounds, which follow the platform's monospace font) */
    const line = [bs + parseFloat(cs.paddingLeft), bt + parseFloat(cs.paddingTop)];
    return { room: Math.round(room * 100) / 100, borders: cs.borderWidth, scrolls: pre.scrollWidth > pre.clientWidth, line };
  });
  check(`code block (${dir}, 390 px): its scrollbars' box inside its rounded corners, the code where it was`, g.room > 0 && g.scrolls && g.line[0] === 16 && g.line[1] === 12, JSON.stringify(g));
});
withScrollbars('a code block\'s sideways thumb at the start and the end, scrollbars drawn', async ({ scrollbarPage }) => {
  if (engine !== 'chromium') return skip('code block: the sideways thumb\'s two ends', 'scrollbars drawn in a gutter are read in Chromium only, as the suite did');
  const p = await scrollbarPage({ viewport: { width: 390, height: 900 } });
  await p.goto(`${pw.GALLERY}/${withQ('rm=1&lang=ko', PAINT)}#/type`);
  const pre = p.locator('[data-demo="prose"] .sg-prose > pre');
  await pre.waitFor(); await p.evaluate(() => document.fonts.ready);
  await pre.scrollIntoViewIfNeeded();
  for (const end of ['start', 'end']) {
    const k = await pre.evaluate((x, end) => {
      x.scrollLeft = end === 'start' ? 0 : x.scrollWidth;
      const r = x.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height, bar: x.offsetHeight - x.clientHeight - x.clientTop * 2 };
    }, end);
    if (!k.bar) { console.log(`SKIP code block, scrolled to the ${end}: no gutter (overlay scrollbars here)`); continue; }
    await p.mouse.move(k.x + k.w / 2, k.y + 8); await p.waitForTimeout(300);   // fixed: the bar's hover look, drawn by the browser, shows nowhere on the page
    /* the block's bottom 18 px, its rim included: per column, the pixels that differ from its surface by 20 or more
       below the code's padding (the thumb; the hairline excluded: the outermost row and columns) */
    const png = await p.screenshot({ clip: { x: k.x, y: k.y + k.h - 18, width: k.w, height: 18 } });
    const cols = await p.evaluate(async (b64) => {
      const bmp = await createImageBitmap(await (await fetch(`data:image/png;base64,${b64}`)).blob());
      const c = new OffscreenCanvas(bmp.width, bmp.height).getContext('2d');
      c.drawImage(bmp, 0, 0);
      const d = c.getImageData(0, 0, bmp.width, bmp.height).data, luma = (x, y) => { const i = (y * bmp.width + x) * 4; return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; };
      const bg = luma(Math.floor(bmp.width / 2), 0), out = [];
      for (let x = 1; x < bmp.width - 1; x++) { let n = 0; for (let y = 0; y < bmp.height - 1; y++) if (Math.abs(luma(x, y) - bg) >= 20) n++; out.push(n); }
      return out;
    }, png.toString('base64'));
    /* the hairline's own columns at the curve read as a few pixels each: the thumb is where 3 or more are */
    const thumb = cols.map((n) => (n >= 3 ? n : 0));
    const first = thumb.findIndex((n) => n > 0), last = thumb.length - 1 - [...thumb].reverse().findIndex((n) => n > 0);
    const head = thumb.slice(first, first + 5), tail = thumb.slice(Math.max(first, last - 4), last + 1).reverse();
    const whole = k.bar > 0 && first >= 3 && last <= thumb.length - 4 && last - first >= 12 && head.every((n, i) => Math.abs(n - tail[i]) <= 1);
    if (process.platform !== 'darwin') console.log(`INFO code block, scrolled to the ${end}: the thumb's ends are judged on macOS only (here: ${process.platform}) — ${JSON.stringify({ first, last, head, tail })}`);
    else check(`code block, scrolled to the ${end}: the sideways thumb's two ends alike, inside the corners`, whole, JSON.stringify({ first, last, head, tail, bar: k.bar, width: thumb.length }));
  }
});

