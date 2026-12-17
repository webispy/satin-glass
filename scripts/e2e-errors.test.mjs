// node --test scripts/e2e-errors.test.mjs — which console errors the e2e suites count as the docs' own
// (tests/e2e/pw.mjs, ownError; tests/e2e/fixtures.mjs asks it for every page a spec opens). The suites refuse every
// request off this machine but an image's, and an engine reports each refusal as a console error; those are left out
// by the requests the guard refused, not by any address in an error's words, which once hid React's own errors.
// No browser here: the messages are written as the engines word them, and the page is a stand-in.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { ownError, offSite, refuse, refused } from '../tests/e2e/pw.mjs';

const SCRIPT = 'https://cdn.example.com/widget.js', FETCHED = 'https://api.example.com/items?page=2';
const gone = new Set([SCRIPT, FETCHED]);
const at = (url, text, type = 'error') => ({ type, url, text });
const PAGE = 'http://localhost:4173/gallery/#/inputs', CHUNK = 'http://localhost:4173/assets/index-B1x.js';

test('an error with an address in its words is still the docs own', () => {
  /* all a production build says of a render error an error boundary caught */
  assert.equal(ownError(at(CHUNK, 'Error: Minified React error #185; visit https://react.dev/errors/185 for the full message or use the non-minified dev environment'), gone), true);
  assert.equal(ownError(at(PAGE, 'could not save: see https://example.com/help'), gone), true);
  assert.equal(ownError(at(CHUNK, "TypeError: Cannot read properties of undefined (reading 'x')"), gone), true);
  /* another address on a host a request to was refused */
  assert.equal(ownError(at(PAGE, 'see https://cdn.example.com/docs'), gone), true);
});

test('the docs own error that names a refused request counts: it is logged from their script', () => {
  assert.equal(ownError(at(CHUNK, `Preview failed: ${FETCHED}`), gone), true);
  assert.equal(ownError(at('http://localhost:5173/src/pages/inputs.tsx', `Preview failed: ${FETCHED}`), gone), true);
});

test('an engine\'s report of a refused request is not: at the request\'s address, or at the document with the address', () => {
  assert.equal(ownError(at(SCRIPT, 'Failed to load resource: net::ERR_FAILED'), gone), false);
  assert.equal(ownError(at(PAGE, `Loading failed for the <script> with source “${SCRIPT}”.`), gone), false);
  assert.equal(ownError(at(PAGE, `Access to fetch at '${FETCHED}' from origin 'http://localhost:4173' has been blocked by CORS policy`), gone), false);
  assert.equal(ownError(at('http://localhost:4173/reference/', `Fetch API cannot load ${FETCHED} due to access control checks.`), gone), false);
  /* the same words about a request that was not refused on this page: counted */
  assert.equal(ownError(at(PAGE, `Loading failed for the <script> with source “${SCRIPT}”.`)), true);
  assert.equal(ownError(at(PAGE, 'a warning, not an error', 'warning'), gone), false);
  assert.equal(ownError(at(undefined, 'no address at all'), gone), false);
});

test('docs served from another host: that host is the site', () => {
  const site = 'satin-glass.test';
  assert.equal(ownError(at(`http://${site}/assets/a.js`, `Error: could not read http://${site}/gallery/`), gone, site), true);
  assert.equal(ownError(at(`http://${site}/gallery/`, `Loading failed for the <script> with source “${SCRIPT}”.`), gone, site), false);
  assert.equal(ownError(at(CHUNK, 'TypeError: x'), gone, site), false);
});

test('the refused requests are a page\'s, for the document it shows and the one before it', () => {
  /* a page as the guard and the suites use one: its address, its main frame, and the event of a navigation */
  const page = Object.assign(new EventEmitter(), { at: 'http://localhost:4173/gallery/#/inputs', url() { return this.at; }, mainFrame() { return frame; } });
  const frame = { url: () => page.at }, go = (url, f = frame) => { if (f === frame) page.at = url; page.emit('framenavigated', f); };
  const other = Object.assign(new EventEmitter(), { url: () => PAGE, mainFrame: () => ({}) });
  assert.deepEqual([...refused(page)], []);
  assert.deepEqual([...refused(null)], [], 'a message of no page');
  refuse(page, SCRIPT);
  assert.deepEqual([...refused(page)], [SCRIPT]);
  assert.deepEqual([...refused(other)], [], 'another page');
  /* within the document, and in a frame of it: the same document */
  go('http://localhost:4173/gallery/#/overlays'); go('http://localhost:4173/demo.html', { url: () => 'http://localhost:4173/demo.html' });
  assert.deepEqual([...refused(page)], [SCRIPT]);
  /* a new document: its own requests, and the last document's for a report that comes late */
  go('http://localhost:4173/gallery/?mode=dark#/overlays');
  refuse(page, FETCHED);
  assert.deepEqual([...refused(page)].sort(), [FETCHED, SCRIPT].sort());
  go('http://localhost:4173/reference/');
  assert.deepEqual([...refused(page)], [FETCHED]);
  go('http://localhost:4173/');
  assert.deepEqual([...refused(page)], []);
});

test('off this machine: http and https to another host', () => {
  for (const u of ['https://react.dev/errors/185', 'http://example.com/', 'https://fonts.googleapis.com/css2']) assert.equal(offSite(new URL(u)), true, u);
  for (const u of ['http://localhost:4173/gallery/', 'http://127.0.0.1:4173/', 'http://[::1]:4173/', 'data:text/plain,x', 'blob:http://localhost:4173/1', 'about:blank']) assert.equal(offSite(new URL(u)), false, u);
});
