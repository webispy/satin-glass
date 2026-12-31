/* The built Next.js app in a browser (#817, R-567): the page is drawn from the server's HTML while its client scripts
   are held back, a reader types into it, then the scripts arrive and React hydrates it. What was typed, the focus and
   its caret, and the theme must come through, and an overlay must open afterwards. jsdom hydrates in one go
   (packages/react/test/number.test.tsx), so the time in between is seen only here. run.mjs calls this after each
   build, on `next start`. */
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { deepStrictEqual, ok } from 'node:assert';
import { chromium } from 'playwright';

const freePort = () => new Promise((done, fail) => { const s = createServer().once('error', fail).listen(0, () => { const { port } = s.address(); s.close(() => done(port)); }); });

export async function hydrates(app, label) {
  const port = await freePort(), url = `http://localhost:${port}/early`;
  /* the app's own copy, not through npx: its process is the one to stop */
  const server = spawn(process.execPath, ['node_modules/next/dist/bin/next', 'start', '-p', String(port)], { cwd: app, stdio: ['ignore', 'pipe', 'pipe'] });
  let said = ''; for (const s of [server.stdout, server.stderr]) s.on('data', (d) => { said += d; });
  let browser;
  try {
    for (let i = 0; ; i++) {
      if (await fetch(url).then((r) => r.ok, () => false)) break;
      if (i > 100 || server.exitCode !== null) throw new Error(`next start did not answer: ${said}`);
      await new Promise((r) => setTimeout(r, 200));
    }
    browser = await chromium.launch();
    /* a light system: a theme lost on the way would show as light */
    const p = await browser.newPage({ colorScheme: 'light', locale: 'en-GB' });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    let release, held = 0;
    const gate = new Promise((r) => { release = r; });
    await p.route(/\/_next\/static\/.*\.js(\?|$)/, async (r) => { held++; await gate; await r.continue(); });
    await p.goto(url, { waitUntil: 'commit' });
    const root = p.locator('[data-early]'), note = p.getByLabel('Note'), name = p.getByLabel('Name'), weight = p.getByRole('spinbutton', { name: 'Weight' });
    await note.waitFor();
    /* the HTML can be read before its stylesheets have come: the theme below is the page's own only with them */
    await p.waitForFunction(() => { const l = [...document.querySelectorAll('link[rel="stylesheet"]')]; return l.length > 0 && l.every((x) => x.sheet); });
    const theme = () => p.evaluate(() => { const r = document.querySelector('[data-early]'), s = getComputedStyle(r); /* the mode asked for: the theme's name when both settings are forced, data-sg-mode when the contrast is left to the system (themeAttrs) */
      return { mode: r.dataset.sgMode ?? r.dataset.sgTheme, background: s.backgroundColor, colour: s.color, scheme: s.colorScheme }; });
    const before = await theme();
    await name.pressSequentially('Ada');
    await weight.pressSequentially('72.5');
    await note.pressSequentially('typed early');
    /* the caret put back into the text, where a script that sets the value again would move it to the end */
    for (let i = 0; i < 5; i++) await p.keyboard.press('ArrowLeft');
    const fields = () => p.evaluate(() => ({ values: [...document.querySelectorAll('input')].map((i) => i.value), focus: document.activeElement?.closest('label, .sg-field')?.textContent ?? document.activeElement?.tagName, caret: document.activeElement?.selectionStart }));
    const typed = await fields();
    deepStrictEqual(typed.values, ['typed early', 'Ada', '72.5'], `${label}: typed before hydration`);
    ok(held > 0 && (await root.getAttribute('data-early')) === 'server', `${label}: the page hydrated before the scripts were let through (held ${held}): nothing was checked`);
    release();
    await p.locator('[data-early="hydrated"]').waitFor();
    await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    const after = await fields();
    /* Name is controlled: React writes the app's value ('') over what was typed, in a plain <input value onChange> as
       here (React 19.3), so only that field and state agree is asked of it, below. The others keep theirs */
    deepStrictEqual({ ...after, values: after.values.toSpliced(1, 1) }, { ...typed, values: typed.values.toSpliced(1, 1) }, `${label}: the values, the focus and the caret after hydration`);
    ok(await note.evaluate((e) => e === document.activeElement), `${label}: the focus stays in Note`);
    deepStrictEqual(await theme(), before, `${label}: the theme after hydration`);
    ok(before.mode === 'dark' && before.scheme === 'dark', `${label}: dark from the server's HTML on: ${JSON.stringify(before)}`);
    /* what is typed next goes in at the caret; a controlled field shows what the app holds, before and after typing */
    await p.keyboard.type('X');
    deepStrictEqual(await note.inputValue(), 'typed Xearly', `${label}: typed after hydration`);
    deepStrictEqual(await p.locator('#name').textContent(), await name.inputValue(), `${label}: the controlled field shows the app's state`);
    await name.fill('Ada Lovelace');
    deepStrictEqual(await p.locator('#name').textContent(), 'Ada Lovelace', `${label}: the app's state follows its field after hydration`);
    /* an overlay: opened, in the page's theme, and closed with the focus back on its button */
    const opener = p.getByRole('button', { name: 'Delete…' }), dialog = p.getByRole('dialog', { name: 'Delete this?' });
    await opener.click(); await dialog.waitFor();
    deepStrictEqual(await dialog.evaluate((e) => getComputedStyle(e).colorScheme), 'dark', `${label}: the dialog in the page's theme`);
    await p.keyboard.press('Escape'); await dialog.waitFor({ state: 'detached' });
    ok(await opener.evaluate((e) => e === document.activeElement), `${label}: the focus returns to the button`);
    deepStrictEqual(errors, [], `${label}: page and console errors`);
  } finally {
    await browser?.close();
    server.kill();
    await new Promise((r) => { if (server.exitCode !== null || server.signalCode) r(); else server.once('exit', r); });
  }
  console.log(`${label}: text typed before hydration, the focus, the caret and the theme came through, and a dialog opened`);
}
