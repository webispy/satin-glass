/* useImageTint when there is no image to read any more (#602 R-060): `src` left out, an image that does not load, or
   one whose pixels cannot be read. The colour of the image before is kept only until the new one has been read or
   has failed, as the hook's description says; it does not stay for good. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { Activity, Suspense, startTransition, useLayoutEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useImageTint } from '../src';

/* the images the hook made, to load or fail by hand */
type Fake = { src: string; crossOrigin: string | null; asked: string | null; onload: null | (() => void); onerror: null | (() => void) };
let made: Fake[] = [];
/* what a canvas reads for each image: a colour for its left half (the right half is black, so the average is half
   of it), or a throw (a canvas tainted by a cross-origin image) */
let pixels: Record<string, [number, number, number] | 'tainted'> = {};

beforeEach(() => {
  made = []; pixels = {};
  /* `asked`: the CORS mode in force when the URL was set, which is when the request starts */
  vi.stubGlobal('Image', class {
    crossOrigin: string | null = null; asked: string | null = null; onload = null; onerror = null; url = '';
    constructor() { made.push(this as unknown as Fake); }
    get src() { return this.url; }
    set src(v: string) { this.asked = this.crossOrigin; this.url = v; }
  });
  let drawn = '';
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation((() => ({
    drawImage: (img: Fake) => { drawn = img.src; },
    getImageData: () => {
      const p = pixels[drawn];
      if (!p || p === 'tainted') throw new DOMException('The canvas has been tainted by cross-origin data.', 'SecurityError');
      const data = new Uint8ClampedArray(16 * 16 * 4);
      for (let i = 0; i < data.length; i += 4) { const left = (i / 4) % 16 < 8; data[i] = left ? p[0] : 0; data[i + 1] = left ? p[1] : 0; data[i + 2] = left ? p[2] : 0; data[i + 3] = 255; }
      return { data };
    },
  })) as unknown as HTMLCanvasElement['getContext']);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

function Probe({ src }: { src?: string }) { return <output>{useImageTint(src) ?? 'none'}</output>; }
const shown = (c: HTMLElement) => c.querySelector('output')!.textContent;
const image = (src: string) => made.filter((i) => i.src === src).at(-1)!;
const load = (src: string) => act(() => { image(src).onload?.(); });
const fail = (src: string) => act(() => { image(src).onerror?.(); });

describe('useImageTint', () => {
  it('gives the image\'s average colour once it has been read, asking for its pixels with CORS', () => {
    pixels['a.png'] = [200, 100, 50];
    const { container } = render(<Probe src="a.png" />);
    expect(shown(container)).toBe('none');
    expect(image('a.png').asked).toBe('anonymous');
    load('a.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');   /* the mean of the two halves */
  });

  it('another image: the colour before stays until the new one has been read', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30];
    const { container, rerender } = render(<Probe src="a.png" />);
    load('a.png');
    rerender(<Probe src="b.png" />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    load('b.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  it('`src` taken away: no colour, from the first commit without it', () => {
    pixels['a.png'] = [200, 100, 50];
    const seen: string[] = [];   /* what each commit showed */
    function Log({ src }: { src?: string }) { const t = useImageTint(src) ?? 'none'; useLayoutEffect(() => { seen.push(t); }); return <output>{t}</output>; }
    const { container, rerender } = render(<Log src="a.png" />);
    load('a.png');
    seen.length = 0;
    rerender(<Log />);
    expect(seen.length > 0 && seen.every((t) => t === 'none')).toBe(true);   /* not the old colour for one commit, until an effect clears it */
    expect(shown(container)).toBe('none');
    /* and the image that comes next does not start from the colour dropped */
    rerender(<Log src="a.png" />);
    expect(shown(container)).toBe('none');
    load('a.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    rerender(<Log src="" />);
    expect(shown(container)).toBe('none');
  });

  it('an image given as soon as `src` was taken away (from a layout effect) does not start from the colour dropped', () => {
    pixels['a.png'] = [200, 100, 50];
    const seen: string[] = [];
    function Player({ src }: { src?: string }) {
      const [next, setNext] = useState<string>();
      const cur = src ?? next;
      const t = useImageTint(cur) ?? 'none';
      useLayoutEffect(() => { seen.push(`${cur ?? 'no image'}: ${t}`); if (!cur) setNext('b.png'); });
      return <output>{t}</output>;
    }
    const { rerender } = render(<Player src="a.png" />);
    load('a.png');
    seen.length = 0;
    rerender(<Player />);
    expect(seen).toEqual(['no image: none', 'b.png: none']);
  });

  it('a colour read but not yet rendered when `src` is taken away does not come back with the next image', async () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30];
    const seen: string[] = [];   /* what each commit showed */
    let set!: (src: string | undefined) => void;
    function Player() {
      const [src, setSrc] = useState<string | undefined>('a.png');
      set = setSrc;
      const t = useImageTint(src) ?? 'none';
      useLayoutEffect(() => { seen.push(`${src ?? 'no image'}: ${t}`); if (!src) setSrc('c.png'); });
      return <output>{t}</output>;
    }
    const { container } = render(<Player />);
    load('a.png');
    act(() => set('b.png'));
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    seen.length = 0;
    await act(async () => {
      startTransition(() => { image('b.png').onload?.(); });   /* b.png's colour, read inside a transition */
      flushSync(() => set(undefined));                         /* and `src` taken away before React has rendered it */
    });
    /* neither a.png's colour nor b.png's on any commit since, and none once all of it has been rendered */
    expect(seen.filter((x) => !x.endsWith(': none'))).toEqual([]);
    expect(seen.at(-1)).toBe('c.png: none');
    expect(shown(container)).toBe('none');
  });

  it('the new image does not load: the colour before goes when it fails', () => {
    pixels['a.png'] = [200, 100, 50];
    const { container, rerender } = render(<Probe src="a.png" />);
    load('a.png');
    rerender(<Probe src="missing.png" />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    fail('missing.png');
    expect(shown(container)).toBe('none');
  });

  it('the new image loads but its pixels cannot be read: no colour', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['other.png'] = 'tainted';
    const { container, rerender } = render(<Probe src="a.png" />);
    load('a.png');
    rerender(<Probe src="other.png" />);
    load('other.png');
    expect(shown(container)).toBe('none');
  });

  it('an image left behind says nothing: its failure, its unreadable pixels or its late load do not touch the colour of the one shown', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30]; pixels['other.png'] = 'tainted';
    const { container, rerender } = render(<Probe src="slow.png" />);
    rerender(<Probe src="other.png" />);
    rerender(<Probe src="a.png" />);
    load('a.png');
    fail('slow.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    load('other.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    rerender(<Probe src="b.png" />);
    rerender(<Probe src="a.png" />);
    load('b.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
  });

  /* what an image left behind says counts for nothing, also between the commit that replaced it and the clean-up of
     its effect, which comes later: `late` speaks for it from a layout effect of that very commit */
  function Late({ src, late }: { src?: string; late: (src: string | undefined) => void }) {
    const t = useImageTint(src) ?? 'none';
    useLayoutEffect(() => { late(src); }, [src]);
    return <output>{t}</output>;
  }

  it('an image that fails in the commit that replaced it leaves the colour kept for the one now loading', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['c.png'] = [10, 20, 30];
    const late = (src: string | undefined) => { if (src === 'c.png') image('missing.png').onerror?.(); };
    const { container, rerender } = render(<Late src="a.png" late={late} />);
    load('a.png');
    rerender(<Late src="missing.png" late={late} />);
    rerender(<Late src="c.png" late={late} />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    load('c.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  it('an image that loads in the commit that replaced it does not give its colour to the one now loading', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [90, 90, 90]; pixels['c.png'] = [10, 20, 30];
    const late = (src: string | undefined) => { if (src === 'c.png') image('b.png').onload?.(); };
    const { container, rerender } = render(<Late src="a.png" late={late} />);
    load('a.png');
    rerender(<Late src="b.png" late={late} />);
    rerender(<Late src="c.png" late={late} />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    load('c.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  /* a Player whose image the test sets, logging what each commit showed */
  const player = (first: string | undefined = 'a.png') => {
    const seen: string[] = [];
    const ctl = { set: (_: string | undefined) => {} };
    function Player() {
      const [src, setSrc] = useState<string | undefined>(first);
      ctl.set = setSrc;
      const t = useImageTint(src) ?? 'none';
      useLayoutEffect(() => { seen.push(`${src ?? 'no image'}: ${t}`); });
      return <output>{t}</output>;
    }
    return { Player, seen, set: (src: string | undefined) => ctl.set(src) };
  };

  it.each([['fails', false, 'none'], ['loads', true, 'rgb(45, 45, 45)']])('an image that %s just before another is given was the image then: what it said holds while the next one loads', async (_, loads, kept) => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [90, 90, 90]; pixels['c.png'] = [10, 20, 30];
    const p = player();
    const { container } = render(<p.Player />);
    load('a.png');
    act(() => p.set('b.png'));
    p.seen.length = 0;
    await act(async () => {
      startTransition(() => { if (loads) image('b.png').onload?.(); else image('b.png').onerror?.(); });   /* inside a transition */
      flushSync(() => p.set('c.png'));                                                                      /* and c.png given at once */
    });
    /* the same on every commit of c.png, whichever of the two React rendered first */
    expect(p.seen.length > 0 && p.seen.every((x) => x === `c.png: ${kept}`)).toBe(true);
    load('c.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  it('the same image asked for again after `src` was taken away: what the first request says is not the second one\'s', async () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30];
    const p = player();
    const { container } = render(<p.Player />);
    load('a.png');
    act(() => p.set('b.png'));
    const first = image('b.png');
    await act(async () => {
      startTransition(() => { first.onload?.(); });
      flushSync(() => p.set(undefined));
      flushSync(() => p.set('b.png'));
    });
    expect(image('b.png')).not.toBe(first);
    expect(shown(container)).toBe('none');
    act(() => { first.onload?.(); });
    expect(shown(container)).toBe('none');
    load('b.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  it('the same image asked for again after another: the first request, loading or failing late, changes nothing', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30];
    const { container, rerender } = render(<Probe src="a.png" />);
    const first = image('a.png');
    rerender(<Probe src="b.png" />);
    load('b.png');
    rerender(<Probe src="a.png" />);
    expect(image('a.png')).not.toBe(first);
    act(() => { first.onload?.(); });
    expect(shown(container)).toBe('rgb(5, 10, 15)');
    act(() => { first.onerror?.(); });
    expect(shown(container)).toBe('rgb(5, 10, 15)');
    load('a.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
  });

  it.each([['its colour', true, 'rgb(5, 10, 15)'], ['no colour, having failed', false, 'none']])('what an image said is not undone by updates React held back: the next image starts from %s', async (_, loads, kept) => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [90, 90, 90]; pixels['c.png'] = [10, 20, 30];
    const p = player();
    const { container } = render(<p.Player />);
    load('a.png');
    act(() => p.set('b.png'));
    await act(async () => {
      startTransition(() => { image('b.png').onload?.(); });
      flushSync(() => p.set('c.png'));
      flushSync(() => { if (loads) image('c.png').onload?.(); else image('c.png').onerror?.(); });
      p.seen.length = 0;
      flushSync(() => p.set('d.png'));
    });
    expect(p.seen.length > 0 && p.seen.every((x) => x === `d.png: ${kept}`)).toBe(true);
    expect(shown(container)).toBe(kept);
  });

  it('an image that fails in the update in which its component turns to another image and back, while rendering: no colour', () => {
    pixels['a.png'] = [200, 100, 50];
    let poke!: () => void;
    function Player() {
      const [src, setSrc] = useState('a.png');
      const [n, setN] = useState(0);
      poke = () => { setSrc((s) => (s === 'a.png' ? 'b.png' : 'c.png')); setN((x) => x + 1); };
      if (n === 2 && src === 'c.png') { setSrc('b.png'); setN(3); }   /* c.png for one pass of this render only */
      return <output>{useImageTint(src) ?? 'none'}</output>;
    }
    const { container } = render(<Player />);
    load('a.png');
    act(() => poke());
    expect(shown(container)).toBe('rgb(100, 50, 25)');   /* b.png loading, a.png's colour kept */
    act(() => { flushSync(() => { image('b.png').onerror?.(); poke(); }); });
    expect(shown(container)).toBe('none');
  });

  it('an image that fails after its component began a render again on reading the image before: no colour (React 18 kept it)', () => {
    pixels['a.png'] = [200, 100, 50];
    /* a caller that sets state of its own, while rendering, when the colour arrives */
    function Player({ src }: { src: string }) {
      const tint = useImageTint(src);
      const [ready, setReady] = useState(false);
      if (tint && !ready) setReady(true);
      return <output>{tint ?? 'none'}</output>;
    }
    const { container, rerender } = render(<Player src="a.png" />);
    load('a.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    rerender(<Player src="missing.png" />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    fail('missing.png');
    expect(shown(container)).toBe('none');
  });

  it('an image that fails where there is no colour already brings no render', () => {
    let renders = 0;
    function Counted({ src }: { src: string | undefined }) { renders++; return <output>{useImageTint(src) ?? 'none'}</output>; }
    pixels['a.png'] = [200, 100, 50];
    const { container, rerender } = render(<Counted src="missing.png" />);
    let n = renders;
    fail('missing.png');
    expect(renders).toBe(n);
    rerender(<Counted src="gone.png" />);
    n = renders;
    fail('gone.png');
    expect(renders).toBe(n);
    /* nor in a new run, after a colour of the run before */
    rerender(<Counted src="a.png" />);
    load('a.png');
    rerender(<Counted src={undefined} />);
    rerender(<Counted src="missing.png" />);
    n = renders;
    fail('missing.png');
    expect(renders).toBe(n);
    expect(shown(container)).toBe('none');
  });

  it('an image left behind says nothing to a layout effect that runs before the hook\'s own, in the commit that replaced it', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [90, 90, 90]; pixels['c.png'] = [10, 20, 30];
    /* a child's layout effect runs before its parent's */
    function Child({ src, late }: { src: string; late: (src: string) => void }) { useLayoutEffect(() => { late(src); }, [src]); return null; }
    function Parent({ src, late }: { src: string; late: (src: string) => void }) { const t = useImageTint(src) ?? 'none'; return <><Child src={src} late={late} /><output>{t}</output></>; }
    let how: 'load' | 'fail' = 'load';
    const late = (src: string) => { if (src === 'c.png') { if (how === 'load') image('b.png').onload?.(); else image('b.png').onerror?.(); } };
    const { container, rerender } = render(<Parent src="a.png" late={late} />);
    load('a.png');
    rerender(<Parent src="b.png" late={late} />);
    rerender(<Parent src="c.png" late={late} />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    how = 'fail';
    rerender(<Parent src="b.png" late={late} />);
    rerender(<Parent src="c.png" late={late} />);
    expect(shown(container)).toBe('rgb(100, 50, 25)');
  });

  it('an image that loads in the commit that took `src` away gives the next image nothing to start from', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30];
    const late = (src: string | undefined) => { if (!src) image('a.png').onload?.(); };
    const { container, rerender } = render(<Late src="a.png" late={late} />);
    rerender(<Late late={late} />);
    expect(shown(container)).toBe('none');
    rerender(<Late src="b.png" late={late} />);
    expect(shown(container)).toBe('none');
    load('b.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  /* effects do not run in a hidden Activity, so nothing there can be left to one (React 19 only: the two cases are
     listed in react19-only.json) */
  it('`src` taken away while an Activity hides it: shown again with another image, it starts with no colour', () => {
    pixels['a.png'] = [200, 100, 50]; pixels['b.png'] = [10, 20, 30];
    const seen: string[] = [];
    function Log({ src }: { src?: string }) { const t = useImageTint(src) ?? 'none'; useLayoutEffect(() => { seen.push(`${src ?? 'no image'}: ${t}`); }); return <output>{t}</output>; }
    const view = (mode: 'visible' | 'hidden', src?: string) => <Activity mode={mode}><Log src={src} /></Activity>;
    const { container, rerender } = render(view('visible', 'a.png'));
    load('a.png');
    expect(shown(container)).toBe('rgb(100, 50, 25)');
    rerender(view('hidden', 'a.png'));
    rerender(view('hidden'));
    seen.length = 0;
    rerender(view('visible', 'b.png'));
    expect(seen).toEqual(['b.png: none']);
    load('b.png');
    expect(shown(container)).toBe('rgb(5, 10, 15)');
  });

  it('hidden by an Activity and shown again with the same image: its colour is still there', () => {
    pixels['a.png'] = [200, 100, 50];
    const view = (mode: 'visible' | 'hidden') => <Activity mode={mode}><Probe src="a.png" /></Activity>;
    const { container, rerender } = render(view('visible'));
    load('a.png');
    rerender(view('hidden'));
    rerender(view('visible'));
    expect(shown(container)).toBe('rgb(100, 50, 25)');
  });

  /* behind a Suspense fallback the image goes on loading, and what it says is there when the content is shown again */
  describe('behind a Suspense fallback', () => {
    const gate = { p: null as Promise<void> | null, wake: () => {} };
    const Gate = () => { if (gate.p) throw gate.p; return null; };
    const ui = (src: string) => <Suspense fallback={<p>loading</p>}><Probe src={src} /><Gate /></Suspense>;
    const hide = () => { gate.p = new Promise<void>((res) => { gate.wake = res; }); };
    const show = async () => { const wake = gate.wake; gate.p = null; wake(); await act(async () => { await Promise.resolve(); }); };

    it('an image read while it is hidden has its colour when shown', async () => {
      pixels['a.png'] = [200, 100, 50];
      const { container, rerender } = render(ui('a.png'));
      hide(); rerender(ui('a.png'));
      expect(container.querySelector('p')!.textContent).toBe('loading');
      load('a.png');
      await show(); rerender(ui('a.png'));
      expect(container.querySelector('p')).toBeNull();
      expect(shown(container)).toBe('rgb(100, 50, 25)');
    });

    it('an image that fails while it is hidden has no colour when shown, not the one before', async () => {
      pixels['a.png'] = [200, 100, 50];
      const { container, rerender } = render(ui('a.png'));
      load('a.png');
      rerender(ui('missing.png'));
      expect(shown(container)).toBe('rgb(100, 50, 25)');
      hide(); rerender(ui('missing.png'));
      fail('missing.png');
      await show(); rerender(ui('missing.png'));
      expect(container.querySelector('p')).toBeNull();
      expect(shown(container)).toBe('none');
    });
  });
});
