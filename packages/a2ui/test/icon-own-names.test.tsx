/* R-197: an Icon's name is looked up among the icons the app gave, never on their prototype chain. A literal name is
   one of the catalog's; a bound one may be any text */
import { screen } from '@testing-library/react';
import { components, create, data, mount, path, type V, type Mounted } from './helpers';
import type { A2uiReport } from '../src';

describe.each<V>(['1.0', '0.9'])('an Icon in v%s', (v) => {
  const draw = (name: string, m: Mounted) => m.feed(create(v), data(v, { icon: name }), components(v, [
    { id: 'root', component: 'Row', children: ['i', 't'] }, { id: 'i', component: 'Icon', name: path(v, '/icon') }, { id: 't', component: 'Text', text: 'Beside it' },
  ]));
  it.each(['__proto__', 'constructor', 'toString', 'hasOwnProperty'])('named "%s" draws the neutral glyph and says no icon was given', (name) => {
    const reports: A2uiReport[] = [];
    const m = mount({ icons: { send: <svg data-icon="send" /> }, onReport: (r) => reports.push(r) });
    expect(() => draw(name, m)).not.toThrow();
    expect(screen.getByText('Beside it')).toBeTruthy();
    expect(document.querySelector('circle')).not.toBeNull();   /* the neutral glyph */
    expect(reports.some((r) => r.kind === 'diagnostic' && r.code === 'missing-icon')).toBe(true);
  });
  it('still draws an icon the app gave', () => {
    const m = mount({ icons: { send: <svg data-icon="send" /> } });
    draw('send', m);
    expect(document.querySelector('[data-icon="send"]')).not.toBeNull();
  });
});
