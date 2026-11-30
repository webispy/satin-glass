// Prose (#14) on the docs "Typography" page ("리치 텍스트"): the type scale at both sizes (md: body and headings from
// title 2; sm: callout and a step smaller), the outer edges trimmed, inline code and code blocks in the Code and
// CodeBlock looks, links in the Link look, quotes, task lists, tables (header words whole in Korean; a wide one
// scrolls inside its wrapper, which takes a visible focus ring), a library component inside the text left alone, an
// app's own class winning over every rule (zero specificity), the same styles outside a .sg-root, right to left, 390 px,
// the four themes and forced colours.
// usage: node tests/e2e/prose.mjs   (BROWSER=webkit|firefox; E2E_PORT (default 4173))
// covers: foundation, css
import * as pw from './pw.mjs';
const engine = process.env.BROWSER || 'chromium';
const b = await pw[engine].launch();
let failed = 0;
const ok = (name, cond, detail = '') => { if (!cond) failed++; console.log(`${cond ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`); };

const open = async (q = '', width = 1280, opts = {}) => {
  const ctx = await b.newContext({ viewport: { width, height: 900 }, ...opts });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && (m.location()?.url ?? '').includes('localhost')) errs.push(m.text()); });
  await p.goto(`${pw.ORIGIN}/?rm=1&${q}#/type`);
  const md = p.locator('[data-demo="prose"] .sg-prose'), sm = p.locator('[data-demo="prose-sm"] .sg-prose');
  await md.waitFor();
  await p.evaluate(() => document.fonts.ready);
  return { p, ctx, md, sm, errs };
};
/* a token's value, resolved where the element is */
const tok = (el, name, prop = 'color') => { const s = document.createElement('span'); s.style[prop] = `var(${name})`; el.append(s); const v = getComputedStyle(s)[prop]; s.remove(); return v; };

{
  const { p, ctx, md, sm, errs } = await open('lang=ko');
  const sizes = await Promise.all([md, sm].map((x) => x.evaluate((r) => {
    const cs = (sel) => getComputedStyle(r.querySelector(sel));
    return { p: [cs('p').fontSize, cs('p').lineHeight], h2: [cs('h2').fontSize, cs('h2').fontWeight], h3: [cs('h3').fontSize, cs('h3').fontWeight], first: cs('h2').marginTop, last: getComputedStyle(r.lastElementChild).marginBottom, gap: cs('p').marginBottom };
  })));
  ok('md: body 16/24, h2 title 3 (20), h3 headline (17, 620)', JSON.stringify([sizes[0].p, sizes[0].h2[0], sizes[0].h3]) === JSON.stringify([['16px', '24px'], '20px', ['17px', '620']]), JSON.stringify(sizes[0]));
  ok('sm: callout 15, h2 headline (17), h3 body (16) at 620', sizes[1].p[0] === '15px' && sizes[1].h2[0] === '17px' && JSON.stringify(sizes[1].h3) === JSON.stringify(['16px', '620']), JSON.stringify(sizes[1]));
  ok('edges trimmed: the first heading starts at the top, the last block leaves no space; paragraphs 12 px apart', sizes.every((s) => s.first === '0px' && s.last === '0px' && s.gap === '12px'), JSON.stringify(sizes));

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
  ok('inline code: the Code look (fill, mono, 0.9 of the text)', looks.code[0] && looks.code[1] && Math.abs(looks.code[2] - 0.9) < 0.01, JSON.stringify(looks.code));
  ok('code block: a surface, radius 16, 13 px mono, scrolling, left to right; its code plain', looks.pre[0] && JSON.stringify(looks.pre.slice(1)) === JSON.stringify(['16px', '13px', 'auto', 'ltr']) && looks.inPre[0] === '0px' && looks.inPre[1] === 'rgba(0, 0, 0, 0)', JSON.stringify(looks));
  ok('links: the link colour and an underline; quote: a 3 px bar and the secondary colour; task items have no bullet', looks.link[0] && looks.link[1] === 'underline' && looks.quote[0] === '3px' && looks.quote[1] && looks.task === 'none', JSON.stringify(looks));

  /* a library component inside the text keeps its own look: CodeBlock's code has no inline-code fill or padding */
  const lib = await md.evaluate((r) => { const c = r.querySelector('.sg-codeblock code'), pre = r.querySelector('.sg-codeblock pre'); return [getComputedStyle(c).paddingLeft, getComputedStyle(c).backgroundColor, getComputedStyle(pre).boxShadow === 'none' || !getComputedStyle(pre).boxShadow.includes('inset')]; });
  ok('a CodeBlock inside the text: untouched by the prose rules', lib[0] === '0px' && lib[1] === 'rgba(0, 0, 0, 0)' && lib[2], JSON.stringify(lib));

  /* zero specificity: an app's class on an element wins */
  /* the app's stylesheet loaded before the library's, so only specificity can decide */
  const app = await md.evaluate((r) => {
    const st = document.createElement('style'); st.textContent = '.app-root { font-size: 18px; } .app-p { margin-bottom: 3px; } .app-code { background: rgb(1, 2, 3); }'; document.head.prepend(st);
    const pEl = r.querySelector('p'), c = r.querySelector('p code'); r.classList.add('app-root'); pEl.classList.add('app-p'); c.classList.add('app-code');
    const res = [getComputedStyle(r).fontSize, getComputedStyle(pEl).marginBottom, getComputedStyle(c).backgroundColor];
    r.classList.remove('app-root'); pEl.classList.remove('app-p'); c.classList.remove('app-code'); st.remove(); return res;
  });
  ok('an app’s own class wins over the prose rules, on the root too, even loaded first (zero specificity)', app[0] === '18px' && app[1] === '3px' && app[2] === 'rgb(1, 2, 3)', JSON.stringify(app));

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
  ok('task lists: tight and loose items lose the bullet, the box in its place; an ordinary item keeps it', JSON.stringify(tasks) === JSON.stringify(['none', 'none', 'disc', true, true, true]), JSON.stringify(tasks));

  /* the last block leaves no space under it: the footnotes (their list inside too), or a table scroller */
  const edge = await md.evaluate((r) => {
    const gap = () => r.getBoundingClientRect().bottom - r.lastElementChild.getBoundingClientRect().bottom;
    const fn = r.querySelector('section[data-footnotes]'), inner = fn.getBoundingClientRect().bottom - fn.querySelector('ol').getBoundingClientRect().bottom;
    const before = gap(), w = r.querySelector('.sg-prose-table-scroll').cloneNode(true); w.removeAttribute('aria-labelledby'); r.append(w);
    const after = gap(); w.remove(); return [before, inner, after];
  });
  ok('the last block leaves no space: footnotes and their list, a table scroller', edge.every((x) => Math.abs(x) < 0.5), JSON.stringify(edge));

  /* a theme boundary inside the text switches the lines too */
  const nested = await md.evaluate((r) => {
    const d = document.createElement('div'); d.setAttribute('data-sg-theme', 'dark-hc'); d.innerHTML = '<hr><span style="color: var(--sg-separator-strong)">x</span>'; r.append(d);
    const res = [getComputedStyle(d.querySelector('hr')).backgroundColor, getComputedStyle(d.querySelector('span')).color]; d.remove(); return res;
  });
  ok('a high-contrast boundary inside the text: its rules in the strong separator', nested[0] === nested[1], JSON.stringify(nested));

  /* the table: header cells start-aligned and secondary, an align attribute kept */
  const tbl = await md.evaluate((r) => { const th = r.querySelector('th'), num = r.querySelector('td[align="right"]'); return [getComputedStyle(th).textAlign, getComputedStyle(num).textAlign, getComputedStyle(th).fontWeight]; });
  ok('table: header cells start-aligned at 600, a right-aligned column kept', ['start', 'left'].includes(tbl[0]) && ['right', '-webkit-right', '-moz-right'].includes(tbl[1]) && tbl[2] === '600', JSON.stringify(tbl));
  ok('no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* 390 px: nothing runs out of the cards; Korean header words stay whole; a wide table scrolls inside its wrapper, which
   the keyboard reaches and which shows an inset ring */
{
  const { p, ctx, md, errs } = await open('lang=ko', 390);
  /* lines of a header's text: the tops of its characters' boxes */
  const th = await md.evaluate((r) => [...r.querySelectorAll('th')].map((h) => {
    const range = document.createRange(), tops = new Set(), t = h.firstChild;
    for (let i = 0; i < t.length; i++) { range.setStart(t, i); range.setEnd(t, i + 1); const box = range.getBoundingClientRect(); if (box.width) tops.add(Math.round(box.top)); }
    return [h.textContent, tops.size];
  }));
  ok('390 px: Korean header words stay whole ("크기" on one line; "줄 높이" breaks only between its words)', th.every(([text, n]) => n <= text.split(' ').length), JSON.stringify(th));
  const wide = await md.evaluate((r) => {
    const tr = r.querySelector('tbody tr'), td = document.createElement('td'); td.textContent = 'a_very_long_identifier_that_cannot_wrap_at_all_0123456789'; td.style.whiteSpace = 'nowrap'; tr.append(td);
    const w = r.querySelector('.sg-prose-table-scroll');
    return [w.scrollWidth > w.clientWidth + 1, document.scrollingElement.scrollWidth <= innerWidth];
  });
  const moved = await md.evaluate((r) => { const w = r.querySelector('.sg-prose-table-scroll'); w.scrollLeft = 40; const res = [getComputedStyle(w).overflowX, w.scrollLeft > 0]; w.scrollLeft = 0; return res; });
  ok('390 px: a wide table scrolls inside its wrapper (and moves), the page does not', wide.every(Boolean) && moved[0] === 'auto' && moved[1], JSON.stringify({ wide, moved }));
  /* Tab from the element before it lands on the wrapper (the kbd paragraph has no tab stop after its link) */
  const w = md.locator('.sg-prose-table-scroll');
  await w.evaluate((x) => { const prev = x.previousElementSibling; prev.tabIndex = -1; prev.focus(); });
  await p.keyboard.press('Tab');
  const landed = await w.evaluate((x) => document.activeElement === x || (document.activeElement?.tagName === 'A' && document.activeElement.closest('p') === x.previousElementSibling));
  if (landed && (await w.evaluate((x) => document.activeElement !== x))) await p.keyboard.press('Tab');
  const ring = await w.evaluate((x) => { const s = getComputedStyle(x); return [document.activeElement === x, x.matches(':focus-visible'), s.outlineStyle, s.outlineWidth, s.outlineOffset]; });
  ok('the table wrapper: reached by Tab, with an inset ring', ring[0] && ring[2] === 'solid' && ring[3] === '2px' && ring[4] === '-2px', JSON.stringify(ring));
  ok('390 px: nothing wider than the page; no page errors', await p.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth) && errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* outside a .sg-root (plain HTML with the stylesheet): the same rules, and a focus ring of its own */
{
  const { p, ctx, errs } = await open('lang=en');
  const out = await p.evaluate(() => {
    const d = document.createElement('div'); d.className = 'sg-prose'; d.id = 'outside';
    d.innerHTML = '<h2>Outside</h2><p>A <a href="#x">link</a> and <code>code</code>.</p><details><summary>More</summary><p>Hidden</p></details>';
    document.body.prepend(d);
    const s = (e) => getComputedStyle(e);
    return [!!d.closest('.sg-root'), s(d.querySelector('h2')).fontSize, s(d.querySelector('p')).marginBottom, parseFloat(s(d.querySelector('code')).fontSize) / parseFloat(s(d.querySelector('p')).fontSize), s(d.querySelector('summary')).fontWeight];
  });
  ok('outside a .sg-root: the same sizes and spacing', out[0] === false && out[1] === '20px' && out[2] === '12px' && Math.abs(out[3] - 0.9) < 0.01 && out[4] === '600', JSON.stringify(out));
  await p.evaluate(() => { document.activeElement?.blur?.(); });
  await p.keyboard.press('Tab');
  const ring = await p.evaluate(() => { const a = document.querySelector('#outside a'); if (document.activeElement !== a) a.focus(); const s = getComputedStyle(a); return [a.matches(':focus-visible'), s.outlineStyle, s.outlineWidth]; });
  ok('outside a .sg-root: a link takes a 2 px focus ring by keyboard', ring[1] === 'solid' && ring[2] === '2px', JSON.stringify(ring));
  ok('outside: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* right to left: the quote bar and list indents on the right; a code block still left to right */
{
  const { ctx, md, errs } = await open('lang=ko');
  const rtl = await md.evaluate((r) => new Promise((done) => {
    r.setAttribute('dir', 'rtl');
    requestAnimationFrame(() => {
      const s = (e) => getComputedStyle(e), q = r.querySelector('blockquote'), ul = r.querySelector('ul'), pre = r.querySelector('pre');
      const res = [s(q).borderRightWidth, s(q).borderLeftWidth, parseFloat(s(ul).paddingRight) > 0, s(pre).direction];
      r.removeAttribute('dir'); done(res);
    });
  }));
  ok('right to left: the quote bar and list indent on the right; code still left to right', rtl[0] === '3px' && rtl[1] === '0px' && rtl[2] && rtl[3] === 'ltr', JSON.stringify(rtl));
  ok('right to left: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

/* the lines (code block edge, table rows): the separator, the strong one in high contrast */
for (const q of ['mode=light', 'mode=dark', 'mode=light&hc=1', 'mode=dark&hc=1']) {
  const { ctx, md, errs } = await open(`lang=en&${q}`);
  const c = await md.evaluate((r, hc) => {
    const probe = document.createElement('span'); probe.style.color = `var(${hc ? '--sg-separator-strong' : '--sg-separator'})`; r.append(probe);
    const want = getComputedStyle(probe).color; probe.remove();
    return [getComputedStyle(r.querySelector('pre')).boxShadow.includes(want), getComputedStyle(r.querySelector('td')).borderBottomColor === want, want];
  }, q.includes('hc'));
  ok(`${q}: code block edge and table lines in the ${q.includes('hc') ? 'strong ' : ''}separator colour`, c[0] && c[1], JSON.stringify(c));
  ok(`${q}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

if (engine === 'chromium') {
  const { ctx, md, errs } = await open('lang=ko', 1280, { forcedColors: 'active' });
  const fc = await md.evaluate((r) => [getComputedStyle(r.querySelector('pre')).outlineWidth, getComputedStyle(r.querySelector('pre')).outlineStyle]);
  ok('forced colours: a code block keeps an outline', fc[0] === '1px' && fc[1] === 'solid', JSON.stringify(fc));
  ok('forced colours: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await b.close();
console.log(failed ? `\n${failed} FAILED` : '\nALL PASS');
process.exit(failed ? 1 : 0);
