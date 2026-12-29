/* R-483: without a report callback, a refused media URL is said in the console once per session (or A2uiProvider),
   however many of its components draw it */
import { MessageProcessor } from '@a2ui/web_core';
import { A2uiSurface as Surface } from '@a2ui/react';
import { act, render } from '@testing-library/react';
import { A2uiProvider, satinCatalogs, type A2uiReport } from '../src';
import { components, create, mount, type V } from './helpers';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); });
const said = () => warn.mock.calls.map((c: unknown[]) => c.join(' '));
let n = 0;
const url = (file = 'a.png') => `https://refused-${++n}.example/${file}`;
const image = (u: string, id = 'root') => ({ id, component: 'Image', url: u });

describe.each<V>(['1.0', '0.9'])('a refused media URL in v%s', (v) => {
  it('is one warning, drawn again or not', () => {
    const u = url(), { feed } = mount();
    feed(create(v), components(v, [image(u)]));
    feed(components(v, [{ ...image(u), description: 'again' }]));
    expect(said()).toEqual([`[@satin-glass/a2ui] An image URL was refused: ${u}`]);
  });
  it('is one warning for two components of a session, one more for another session', () => {
    const u = url(), line = `[@satin-glass/a2ui] An image URL was refused: ${u}`;
    const pair = () => { mount().feed(create(v), components(v, [{ id: 'root', component: 'Column', children: ['x', 'y'] }, image(u, 'x'), image(u, 'y')])); };
    pair();
    expect(said()).toEqual([line]);
    pair();
    expect(said()).toEqual([line, line]);
  });
  it('is let go of past 500 others, so the memory is bounded', () => {
    const urls = Array.from({ length: 502 }, () => url()), { feed } = mount();
    const draw = (list: string[]) => feed(components(v, [{ id: 'root', component: 'Column', children: list.map((_, i) => `i${i}`) }, ...list.map((u, i) => image(u, `i${i}`))]));
    feed(create(v)); draw(urls);
    expect(said()).toHaveLength(502);
    draw([urls[501], urls[0]]);
    expect(said().slice(502)).toEqual([`[@satin-glass/a2ui] An image URL was refused: ${urls[0]}`]);
  });
  it('two URLs that differ only past what is shown of them are two warnings, each cut', () => {
    const u = url('p'.repeat(150)), { feed } = mount();
    feed(create(v), components(v, [{ id: 'root', component: 'Column', children: ['x', 'y', 'z'] }, image(`${u}1`, 'x'), image(`${u}2`, 'y'), image(`${u}2`, 'z')]));
    expect(said()).toEqual(Array(2).fill(`[@satin-glass/a2ui] An image URL was refused: ${u.slice(0, 120)}`));
  });
  it.each([['in a later update', false], ['in the same one', true]])('after reset(), which starts a new session, it is said again, as is a missing icon: drawn %s', (_, together) => {
    const u = url(), { feed, session } = mount();
    const messages = [create(v), components(v, [{ id: 'root', component: 'Column', children: ['x', 'i'] }, image(u, 'x'), { id: 'i', component: 'Icon', name: 'star' }])];
    feed(...messages);
    expect(said()).toHaveLength(2);
    if (together) act(() => { session().reset(); session().process(messages); });
    else { act(() => { session().reset(); }); feed(...messages); }
    expect(said()).toHaveLength(4);
    expect(said().slice(2)).toEqual(said().slice(0, 2));
  });
  it('another URL, or another use of the same one, is another warning', () => {
    const u = url('clip'), w = url(), { feed } = mount();
    feed(create(v), components(v, [{ id: 'root', component: 'Column', children: ['i', 'j', 'v', 'a'] }, image(u, 'i'), image(w, 'j'),
      { id: 'v', component: 'Video', url: u }, { id: 'a', component: 'AudioPlayer', url: u }]));
    expect(said().map((s: string) => s.replace('[@satin-glass/a2ui] ', '')).sort()).toEqual([
      `A video URL was refused: ${u}`, `An audio URL was refused: ${u}`, `An image URL was refused: ${u}`, `An image URL was refused: ${w}`].sort());
  });
  it('with a report callback the app gets every report, the console none', () => {
    const u = url(), reports: A2uiReport[] = [], onReport = (r: A2uiReport) => { reports.push(r); };
    const { feed } = mount({ onReport });
    feed(create(v), components(v, [{ id: 'root', component: 'Column', children: ['x', 'y'] }, image(u, 'x'), image(u, 'y')]));
    expect(reports.map((r) => r.kind === 'diagnostic' && [r.code, r.componentId, r.message])).toEqual(
      ['x', 'y'].map((id) => ['refused-url', id, `An image URL was refused: ${u}`]));
    expect(said()).toEqual([]);
  });
  it('is one warning too where the app draws its own processor\'s surface in A2uiProvider', () => {
    const u = url(), proc = new MessageProcessor(satinCatalogs({ versions: [v] }));
    proc.processMessages([create(v), components(v, [{ id: 'root', component: 'Column', children: ['x', 'y'] }, image(u, 'x'), image(u, 'y')])] as never);
    const tree = (locale: string) => <A2uiProvider locale={locale}><Surface surface={proc.model.surfacesMap.get('s') as never} /></A2uiProvider>;
    const r = render(tree('en'));
    r.rerender(tree('ko'));
    expect(said()).toEqual([`[@satin-glass/a2ui] An image URL was refused: ${u}`]);
  });
  it('a missing icon is reported once for A2uiProvider\'s lifetime, whatever options change', () => {
    const proc = new MessageProcessor(satinCatalogs({ versions: [v] })), reports: string[] = [];
    proc.processMessages([create(v), components(v, [{ id: 'root', component: 'Icon', name: 'star' }])] as never);
    /* another place the surface is drawn, so the icon is drawn anew */
    const tree = (locale: string) => <A2uiProvider locale={locale} onReport={(d) => { reports.push(d.code); }}><Surface key={locale} surface={proc.model.surfacesMap.get('s') as never} /></A2uiProvider>;
    const r = render(tree('en'));
    r.rerender(tree('ko'));
    expect(reports).toEqual(['missing-icon']);
  });
});
