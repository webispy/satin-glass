/* R-081: a server's HTML has the value of a Slider and a Progress in it, not their minimum; once scripts run, the
   slider's motor places the thumb in px and a render writes none of it again. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { Progress, Slider } from '../src';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { document.body.innerHTML = ''; vi.restoreAllMocks(); });
const serve = (el: React.ReactElement) => { const d = document.createElement('div'); d.innerHTML = renderToString(el); document.body.append(d); return d; };
const at = (e: Element | null, ...names: string[]) => names.map((n) => (e as HTMLElement).style.getPropertyValue(n));

describe('the HTML a server sends', () => {
  it.each([[75, {}, '0.7500'], [0, {}, '0.0000'], [15, { min: 10, max: 20 }, '0.5000'], [500, {}, '1.0000'], [3, { min: 3, max: 3 }, '0.0000']])('a Slider at %s %j', (value, range, want) => {
    expect(at(serve(<Slider aria-label="x" value={value} {...range} />).firstElementChild, '--_fp', '--_at')).toEqual([want, want]);
  });
  it('a Progress, and none of it while the amount is not known', () => {
    const bar = (el: React.ReactElement) => at(serve(el).querySelector('.sg-progress__bar'), '--_p');
    expect(bar(<Progress value={30} max={40} />)).toEqual(['0.7500']);
    expect(bar(<Progress />)).toEqual(['']);
    expect(bar(<Progress value={1} max={0} />)).toEqual(['']);
  });
});

describe('hydrated', () => {
  it('a Slider: the motor has the thumb, the app its style, and a later render changes neither', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200);
    const el = (value: number, width: number) => <Slider aria-label="x" value={value} style={{ width }} />;
    const d = serve(el(75, 200)), s = d.firstElementChild as HTMLElement;
    /* from here: React 18 warns of a layout effect while it renders the server's HTML in this environment */
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(d, el(75, 200)));
    expect(at(s, '--_fp', '--_at', '--_pos', 'width')).toEqual(['0.7500', '0', '150.00px', '200px']);
    await act(async () => root.render(el(75, 180)));
    expect(at(s, '--_fp', '--_at', '--_pos', 'width')).toEqual(['0.7500', '0', '150.00px', '180px']);
    await act(async () => root.render(el(50, 180)));
    expect(at(s, '--_at')).toEqual(['0']);
    expect(error).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });
  it('a Progress: the bar stays where it was drawn', async () => {
    const d = serve(<Progress value={75} />), bar = d.querySelector('.sg-progress__bar');
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(d, <Progress value={75} />));
    expect(at(bar, '--_p')).toEqual(['0.7500']);
    /* a new value: the spring leaves from where the bar is, and React writes none of it */
    const set = vi.spyOn(CSSStyleDeclaration.prototype, 'setProperty');
    act(() => root.render(<Progress value={25} />));
    expect([at(bar, '--_p')[0], set.mock.calls.filter((c) => c[0] === '--_p' && Number(c[1]) === 0.25)]).toEqual(['0.7500', []]);
    set.mockRestore();
    expect(error).not.toHaveBeenCalled();
    await act(async () => root.unmount());
  });
});
