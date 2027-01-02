// A reference entry's states side by side (#940): Button, Switch and TextField in each state, drawn from an attribute.
//   · hover, pressed and focus are what the pointer and the keyboard draw on the same control, and differ from rest;
//     a hover the grid leaves out draws nothing
//   · the rows and states it says; disabled, invalid and loading where they say so
//   · a loading button shows its spinner, still; a row's name is level with its controls
//   · at 390 px every state fits, named in its cell, in line with the row's name
// usage: node tests/e2e/run.mjs with E2E_FILES=spec/reference-states.spec.mjs
// covers: controls, inputs
// components: Button, Switch, TextField   (for `pnpm e2e:affected`: the components the grids draw)
import { test, check, withQ, pw } from '../fixtures.mjs';

const NAMES = ['Button', 'Switch', 'TextField'];
const open = async (newPage, name, q, viewport = { width: 1280, height: 900 }) => {
  const p = await newPage({ viewport });
  await p.goto(`${pw.REFERENCE}/${withQ(q)}#/${name}/comparison`);
  await p.locator('.spec__states').waitFor(); await pw.quiet(p);
  return p;
};
/* what each grid shows, row by row, and what its controls say of themselves in the states that are options */
const SHOWN = {
  Button: { rows: 5, states: 'rest,hover,pressed,focus,disabled,loading' },
  Switch: { rows: 2, states: 'rest,focus,disabled' },
  TextField: { rows: 2, states: 'rest,hover,focus,invalid,disabled' },
};
/* how every element of one cell is painted, its ::before and ::after too, in one string (no row: the
   control outside the grid); given `want`, whether that is it */
const look = ([row, state, want]) => {
  const keys = ['color', 'backgroundColor', 'backgroundImage', 'boxShadow', 'borderColor', 'outlineStyle', 'outlineColor', 'outlineWidth', 'outlineOffset', 'borderRadius', 'opacity', 'filter', 'transform', 'scale'];
  const now = [...(row === null ? document.querySelectorAll('#used *') : document.querySelectorAll('.spec__states tbody tr')[row].querySelectorAll(`[data-state="${state}"] *`))].flatMap((e) => [null, '::before', '::after'].map((x) => { const c = getComputedStyle(e, x); return x && (c.content === 'none' || c.display === 'none' || c.opacity === '0') ? '' : keys.map((k) => c[k]).join(' ; '); })).join('\n');
  return want === undefined ? now : now === want;
};

for (const [name, theme] of [['Button', 'mode=light'], ['Button', 'mode=dark&hc=1'], ['Switch', 'mode=light'], ['TextField', 'mode=dark']]) test(`${name}, ${theme}: the states drawn are the real ones`, async ({ newPage }) => {
  const p = await open(newPage, name, `lang=ko&${theme}`), bad = [];
  const rows = await p.locator('.spec__states tbody tr').count();
  const has = async (s) => await p.locator(`.spec__states [data-state="${s}"]`).count() > 0;
  let compared = 0;
  for (let r = 0; r < rows; r++) {
    /* the row's control at rest once more, outside the grid: only the library's own rules reach it */
    await p.evaluate((i) => {
      document.querySelector('#used')?.remove();
      const used = document.createElement('div');
      used.id = 'used'; used.style.cssText = 'position: fixed; z-index: 1000; left: 400px; top: 300px; display: flex; width: 200px;';
      used.append(document.querySelectorAll('.spec__states tbody tr')[i].querySelector('[data-state="rest"]').firstElementChild.cloneNode(true));
      document.querySelector('#demo-comparison .usage__preview').append(used);
    }, r);
    const control = p.locator('#used').locator('button, input').first();
    await p.mouse.move(2, 2); await pw.quiet(p);
    const rest = await p.evaluate(look, [null]), b = await control.boundingBox();
    if (await p.evaluate(look, [r, 'rest']) !== rest) bad.push(`row ${r}: at rest not as outside the grid: ${rest} / drawn ${await p.evaluate(look, [r, 'rest'])}`);
    /* used, it comes to look as the one drawn */
    const same = async (s) => {
      const drawn = await p.evaluate(look, [r, s]);
      compared++;
      if (drawn === rest) bad.push(`row ${r}: ${s} drawn as at rest`);
      if (!await pw.until(p, look, [null, null, drawn], { max: 2000 })) bad.push(`row ${r} ${s}: ${await p.evaluate(look, [null])} / drawn ${drawn}`);
    };
    /* the keyboard's focus, said so: after a press, Firefox and WebKit take a script's focus for the pointer's */
    await control.evaluate((c) => c.focus({ focusVisible: true })); await same('focus');
    await control.evaluate((c) => c.blur());
    await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    if (await has('hover')) await same('hover');
    else { await pw.quiet(p); if (await p.evaluate(look, [null]) !== rest) bad.push(`row ${r}: a hover the grid does not show`); }
    if (await has('pressed')) { await p.mouse.down(); await same('pressed'); await p.mouse.move(2, 2); await p.mouse.up(); }
  }
  check(`reference ${name}, ${theme}: hover, pressed and focus as drawn by the pointer and the keyboard`, rows > 0 && compared >= rows && bad.length === 0, `${compared} compared ${bad.slice(0, 2).join(' | ')}`);
});

for (const name of NAMES) test(`${name}: what it shows, level with its name, and at 390 px`, async ({ newPage }) => {
  const p = await open(newPage, name, 'lang=ko');
  const shown = await p.locator('.spec__states tbody tr').evaluateAll((l) => l.map((r) => [...r.querySelectorAll('[data-state]')].map((c) => {
    const e = c.querySelector('button, input');
    return { state: c.dataset.state, disabled: e.disabled, invalid: e.getAttribute('aria-invalid') === 'true', busy: e.getAttribute('aria-busy') === 'true', on: e.getAttribute('aria-checked'), value: e.value, look: [...e.classList].find((k) => k.startsWith('sg-button--')) };
  })));
  /* what shows through glass: the preview's surface, nothing painted between */
  const between = await p.locator('.spec__states').evaluate((e) => { const out = []; for (let x = e; !x.matches('.usage__preview'); x = x.parentElement) out.push(getComputedStyle(x).backgroundColor, getComputedStyle(x).backgroundImage); return out; });
  check(`reference ${name}: the grid on the preview's own surface`, between.every((c) => c === 'rgba(0, 0, 0, 0)' || c === 'none'), between.join(' '));
  const cells = shown.flat();
  check(`reference ${name}: its rows and states, disabled, invalid and loading where they say so and nowhere else`, shown.length === SHOWN[name].rows && shown.every((r) => r.map((c) => c.state).join() === SHOWN[name].states)
    && cells.every((c) => c.disabled === (c.state === 'disabled') && c.invalid === (c.state === 'invalid') && c.busy === (c.state === 'loading')), JSON.stringify(shown[0]));
  const row = (k) => shown.map((r) => [...new Set(r.map((c) => c[k]))].join('+')).join();
  if (name === 'Button') check('reference Button: a row for each variant', row('look') === 'sg-button--filled,sg-button--tinted,sg-button--neutral,sg-button--plain,sg-button--glass', row('look'));
  if (name === 'Switch') check('reference Switch: off, then on', row('on') === 'false,true', row('on'));
  if (name === 'TextField') check('reference TextField: empty, then filled', row('value') === ',회의', row('value'));
  if (name === 'Button') {
    const spin = await p.locator('[data-state="loading"] .sg-button__spinner').evaluateAll((l) => l.map((e) => [getComputedStyle(e).opacity, e.getAnimations({ subtree: true }).length, e.querySelector('svg').getBoundingClientRect().width].join()));
    check('reference Button: the spinner of each loading one, all of it and still', spin.length === 5 && spin.every((s) => s === '1,0,18'), spin.join(' | '));
  }
  const off = await p.locator('.spec__states tbody tr').evaluateAll((l) => l.map((r) => {
    const mid = (e) => { const b = e.getBoundingClientRect(); return b.top + b.height / 2; }, words = document.createRange();
    words.selectNodeContents(r.querySelector('th'));
    return Math.round((mid(words) - mid(r.querySelector('[data-state="rest"]').firstElementChild)) * 10) / 10;
  }));
  check(`reference ${name}: each row's name level with its controls`, off.length > 0 && off.every((d) => Math.abs(d) <= 1), off.join(' '));

  /* the link to the values, twice: also when the address names them already, and when they were folded since */
  const atValues = () => pw.until(p, () => { const h = document.querySelector('#demo-states > h4'); return h && h === document.activeElement && h.getBoundingClientRect().top < innerHeight / 2; }, null, { max: 5000 });
  const link = p.locator('#demo-comparison p a');
  await link.click(); const once = await atValues();
  await link.scrollIntoViewIfNeeded(); await link.click(); const twice = await atValues();
  await p.locator('#demo-style .sg-accordion__trigger').first().click(); await link.click(); const folded = await atValues();
  check(`reference ${name}: the link to the values goes to them, again, and when they are folded`, once && twice && folded, JSON.stringify({ once, twice, folded }));

  await p.setViewportSize({ width: 390, height: 844 }); await pw.quiet(p);
  const phone = await p.evaluate(() => {
    const box = document.querySelector('.spec__states').getBoundingClientRect(), rows = [...document.querySelectorAll('.spec__states tbody tr')];
    return {
      wide: document.documentElement.scrollWidth - innerWidth,
      fit: [...document.querySelectorAll('.spec__states tbody td')].map((c) => { const d = c.querySelector('[data-state]'), x = d.firstElementChild.getBoundingClientRect(); return c.querySelector('.spec__state').offsetHeight > 0 && x.left >= box.left && x.right <= box.right && d.scrollWidth <= c.clientWidth; }),
      names: rows.map((r) => { const words = document.createRange(); words.selectNodeContents(r.querySelector('th')); return Math.round((words.getBoundingClientRect().left - r.querySelector('td').getBoundingClientRect().left) * 10) / 10; }),
      last: Math.round(Math.abs(rows.at(-1).offsetHeight - rows.at(-2).offsetHeight)),
    };
  });
  check(`reference ${name} at 390 px: its states fit, each with its name, in line with the row's`, phone.wide <= 0 && phone.fit.length >= 6 && phone.fit.every(Boolean) && phone.names.every((d) => Math.abs(d) <= 0.5) && phone.last <= 1, JSON.stringify(phone));
});
