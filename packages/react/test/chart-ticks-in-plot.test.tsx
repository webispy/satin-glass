/* A chart's ticks while its scale moves (#600): the scale carried the ticks it was leaving out of the plot, still half
   shown, over the legend and whatever stood above the chart. No tick shows outside the plot now, in any frame of a
   move: one that leaves fades out before the plot's edge, one that comes in fades in from it, and a move turned round
   mid-way fades each tick on from what it shows. Measured on a fixed clock, in the frames the charts' painters draw
   (#85). */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { useLayoutEffect, useState, type ReactElement } from 'react';
import { LineChart, BarChart, ScatterChart, ThemeProvider, createTheme, type LineChartProps } from '../src';

/* the plot measures `W` px (a ResizeObserver that reports it at once) */
const W = 480;
let RO: unknown;
class FixedRO { constructor(private cb: ResizeObserverCallback) {} observe(el: Element) { queueMicrotask(() => this.cb([{ target: el, contentRect: { width: W } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)); } unobserve() {} disconnect() {} }
/* animation frames run when a test steps them, 16 ms apart, on a clock of the test's own (a move's first frame is
   16 ms after it starts, as the others) */
const frames: FrameRequestCallback[] = [];
let clock = 0;
const step = () => act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); });
beforeEach(() => {
  RO = (globalThis as any).ResizeObserver; (globalThis as any).ResizeObserver = FixedRO;
  frames.length = 0; clock = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
});
afterEach(() => { (globalThis as any).ResizeObserver = RO; cleanup(); vi.restoreAllMocks(); });

/* the plot of a chart 240 px high: from 10 px (the room over it for the top label) to 26 px over the bottom (the
   category labels), and how far past either edge a tick may still show while the scale moves */
const TOP = 10, BOTTOM = 240 - 26, IH = BOTTOM - TOP, PAD = 3;
/* one series far above the other: hiding it brings the scale down to the other's, showing it takes it back */
const data = [
  { d: 'Mon', big: 7400, small: 1200 }, { d: 'Tue', big: 5200, small: 2600 }, { d: 'Wed', big: 6100, small: 1900 },
  { d: 'Thu', big: 4800, small: 2200 }, { d: 'Fri', big: 6900, small: 1400 },
];
const series = [{ key: 'big', label: 'Big' }, { key: 'small', label: 'Small' }];

type Tick = { t: number; at: number; label: number; o: number; text: string };
/* the value ticks as drawn: each gridline's place (`at`: y for a scale that runs up the plot, x for one that runs
   along it), its label's, and the opacity the two share */
const ticks = (c: HTMLElement, axis: 'x' | 'y' = 'y'): Tick[] => [...c.querySelectorAll<SVGGElement>('g[data-grid]')].map((g) => {
  const line = g.firstElementChild!, text = g.lastElementChild!;
  return { t: +g.dataset.grid!, at: +line.getAttribute(`${axis}1`)!, label: +text.getAttribute(axis)!, o: g.getAttribute('display') === 'none' ? 0 : +(g.getAttribute('opacity') ?? 1), text: text.textContent ?? '' };
});
const mount = async (ui: ReactElement) => {
  const r = render(ui);
  await act(async () => {});
  await act(async () => {});
  /* (nothing left of the entrance) */
  for (let i = 0; i < 300 && frames.length; i++) step();
  return r;
};
const key = (c: HTMLElement, label: string) => [...c.querySelectorAll<HTMLButtonElement>('.sg-chart__key')].find((b) => b.textContent === label)!;
const press = (c: HTMLElement, label: string) => act(() => { fireEvent.click(key(c, label)); });
/* `n` frames on (fewer when the move ends first): what each drew */
const run = (c: HTMLElement, n: number, axis: 'x' | 'y' = 'y'): Tick[][] => {
  const out: Tick[][] = [];
  for (let k = 0; k < n && frames.length; k++) { step(); out.push(ticks(c, axis)); }
  return out;
};
/* a move from a press of a legend key to its end, frame by frame: what the press drew, then each frame */
const film = (c: HTMLElement, label: string, axis: 'x' | 'y' = 'y'): Tick[][] => {
  press(c, label);
  const out = [ticks(c, axis), ...run(c, 300, axis)];
  expect(frames).toHaveLength(0);   /* it settled */
  return out;
};
/* every tick of every frame is inside the plot (or within PAD of its edge), or not shown at all; and its label is at
   its gridline (`labels`: not for a scale along the plot, whose end labels are held inside it) */
const inPlot = (shots: Tick[][], lo = TOP, hi = BOTTOM, pad = PAD, labels = true) => {
  shots.forEach((shot, n) => {
    for (const k of shot) {
      const where = `frame ${n}: ${k.text} at ${k.at.toFixed(2)}, opacity ${k.o}`;
      if (labels) expect(k.label, `${where}: its label`).toBeCloseTo(k.at, 6);
      if (k.o === 0) continue;
      expect(k.at, where).toBeGreaterThanOrEqual(lo - pad - 1e-6);
      expect(k.at, where).toBeLessThanOrEqual(hi + pad + 1e-6);
    }
  });
};
/* a legend key pressed while a move is running: the frame as it stood and the frame the press draws, before any
   time passes. The scale stands still, and so does every tick: where it is and how much of it shows; no tick comes
   up from nothing or goes at once */
const turn = (c: HTMLElement, label: string): [Tick[], Tick[]] => {
  const before = ticks(c);
  press(c, label);
  const after = ticks(c);
  for (const k of before) {
    if (k.o === 0) continue;
    const now = after.find((a) => a.t === k.t);
    expect(now, `${k.text} is still there`).toBeDefined();
    expect(now!.at, `${k.text} stands still`).toBeCloseTo(k.at, 6);
    expect(Math.abs(now!.o - k.o), `${k.text}: opacity ${k.o} before the turn, ${now!.o} after`).toBeLessThan(0.002);
    expect(now!.text).toBe(k.text);
  }
  for (const a of after) if (a.o > 0.002) expect(before.find((k) => k.t === a.t)?.o ?? 0, `${a.text} shows only if it did`).toBeGreaterThan(0);
  return [before, after];
};
/* a change that is not a press (new options while a move is running): every tick that showed still does, as much of
   it as before, and none comes up from nothing. Where it is may change (a new height is drawn at once) */
const same = (before: Tick[], after: Tick[]) => {
  for (const k of before) {
    if (k.o === 0) continue;
    const now = after.find((a) => a.t === k.t);
    expect(now, `${k.text} is still there`).toBeDefined();
    expect(Math.abs(now!.o - k.o), `${k.text}: opacity ${k.o} before, ${now!.o} after`).toBeLessThan(0.002);
  }
  for (const a of after) if (a.o > 0.002) expect(before.find((k) => k.t === a.t)?.o ?? 0, `${a.text} shows only if it did`).toBeGreaterThan(0);
};
/* one tick's opacity through the frames (0 once it is no longer mounted) */
const fadeOf = (shots: Tick[][], t: number) => shots.map((s) => s.find((k) => k.t === t)?.o ?? 0);
const falls = (os: number[]) => os.every((o, i) => i === 0 || o <= os[i - 1] + 1e-9);
const rises = (os: number[]) => os.every((o, i) => i === 0 || o >= os[i - 1] - 1e-9);
const values = (shot: Tick[]) => shot.map((k) => k.t).sort((a, b) => a - b);
const partShown = (o: number) => o > 0.05 && o < 0.95;

const lines = (area = true) => <LineChart aria-label="Visits" data={data} x="d" series={series} area={area} locale="en-US" />;
/* the top of the area chart's scale in a frame, read from 2,000 (a tick of both scales, which always shows) */
const topOf = (shot: Tick[]) => 2000 / ((BOTTOM - shot.find((k) => k.t === 2000)!.at) / IH);
/* how far through a move each frame is: the same for every move on this clock (one spring from 0 to 1), read from
   the area chart's scale going from 8,000 to 3,000 */
const progress = async (): Promise<number[]> => {
  const { container, unmount } = await mount(lines());
  const ps = film(container, 'Big').map((shot) => (8000 - topOf(shot)) / 5000);
  unmount();
  return ps;
};

describe('LineChart: ticks while the scale moves (#600)', () => {
  it('at rest, the end ticks stand on the plot\'s edges, fully shown', async () => {
    const { container } = await mount(lines());
    const rest = ticks(container);
    expect(values(rest)).toEqual([0, 2000, 4000, 6000, 8000]);
    expect(rest.every((k) => k.o === 1)).toBe(true);
    expect(container.querySelector('g[data-grid][opacity]')).toBeNull();
    expect(rest.find((k) => k.t === 8000)!.at).toBeCloseTo(TOP, 6);
    expect(rest.find((k) => k.t === 0)!.at).toBeCloseTo(BOTTOM, 6);
  });

  it('the scale shrinking: a tick it leaves fades out before the plot\'s edge, and none shows past it', async () => {
    const { container } = await mount(lines());
    const shots = film(container, 'Big');
    expect(shots.length).toBeGreaterThan(12);
    inPlot(shots);
    /* (the scale does carry ticks out: 8,000 ends some 300 px above the plot) */
    expect(shots.some((shot) => shot.some((k) => k.at < TOP - 100))).toBe(true);
    const end = shots[shots.length - 1];
    expect(values(end)).toEqual([0, 1000, 2000, 3000]);
    expect(end.every((k) => k.o === 1)).toBe(true);
    expect(end.find((k) => k.t === 3000)!.at).toBeCloseTo(TOP, 6);
    /* 6,000 and 4,000 leave through the top: each fades all the way down while it is still in the plot, never cut
       there part shown; 8,000, on the edge when the move starts, is gone as it leaves */
    for (const t of [4000, 6000, 8000]) {
      const os = fadeOf(shots, t);
      expect(falls(os), `${t}: ${os.map((o) => o.toFixed(2)).join(' ')}`).toBe(true);
      expect(os[os.length - 1]).toBe(0);
    }
    for (const t of [4000, 6000]) {
      const shown = shots.map((s) => s.find((k) => k.t === t)).filter((k) => k && k.o > 0) as Tick[];
      expect(shown.length, `${t} shows in some frames`).toBeGreaterThan(2);
      expect(shown.some((k) => partShown(k.o)), `${t} fades`).toBe(true);
    }
    /* the fade's own measure: with the scale `p` of the way from 8,000 to 3,000, a leaving tick is at 1 − p / q, q
       being where it stands PAD past the top edge */
    let checked = 0;
    shots.slice(1, -1).forEach((shot, n) => {
      const p = (8000 - topOf(shot)) / 5000;
      for (const t of [4000, 6000]) {
        const q = (8000 - t / (1 + PAD / IH)) / 5000, k = shot.find((x) => x.t === t);
        if (!k) continue;
        expect(k.o, `frame ${n + 1}: ${t} at p ${p.toFixed(3)}`).toBeCloseTo(Math.max(0, 1 - p / q), 2);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(10);
    /* the ticks that come in (1,000 and 3,000 lie inside the old scale) fade in over the whole move, as before */
    expect(rises(fadeOf(shots, 1000))).toBe(true);
    expect(fadeOf(shots, 2000).every((o) => o === 1)).toBe(true);
  });

  it('the scale growing: a tick comes in from the plot\'s edge, and the new top tick ends fully shown on it', async () => {
    const { container } = await mount(lines());
    film(container, 'Big');
    const shots = film(container, 'Big');
    inPlot(shots);
    const end = shots[shots.length - 1];
    expect(values(end)).toEqual([0, 2000, 4000, 6000, 8000]);
    expect(end.every((k) => k.o === 1)).toBe(true);
    expect(container.querySelector('g[data-grid][opacity]')).toBeNull();
    expect(end.find((k) => k.t === 8000)!.at).toBeCloseTo(TOP, 6);
    for (const t of [4000, 6000, 8000]) {
      const os = fadeOf(shots, t);
      expect(rises(os), `${t}: ${os.map((o) => o.toFixed(2)).join(' ')}`).toBe(true);
      /* not shown at the start (it is outside), and part shown on its way in */
      expect(os[0]).toBe(0); expect(os[1]).toBe(0);
      expect(os.some(partShown), `${t} fades in`).toBe(true);
    }
    /* the fade's own measure: with the scale `p` of the way from 3,000 to 8,000, a tick from outside is at 0 until q,
       where it stands PAD past the top edge, and from there at (p − q) / (1 − q): not at p, as one that fades in over
       the whole move */
    let checked = 0;
    shots.slice(1, -1).forEach((shot, n) => {
      const p = (topOf(shot) - 3000) / 5000;
      for (const t of [4000, 6000, 8000]) {
        const q = (t / (1 + PAD / IH) - 3000) / 5000, k = shot.find((x) => x.t === t)!;
        expect(k.o, `frame ${n + 1}: ${t} at p ${p.toFixed(3)}, q ${q.toFixed(3)}`).toBeCloseTo(p > q ? (p - q) / (1 - q) : 0, 2);
        if (k.o > 0) checked++;
      }
    });
    expect(checked).toBeGreaterThan(30);
    /* the ticks the scale leaves here stay inside (it closes up on them): they fade over the whole move, as before */
    for (const t of [1000, 3000]) { const os = fadeOf(shots, t); expect(falls(os)).toBe(true); expect(os.filter(partShown).length).toBeGreaterThan(3); }
  });

  it('a scale whose two ends move: ticks leave through the bottom as well', async () => {
    /* lines without an area start at the least value: 0 to 8,000, then 1,000 to 3,000 */
    const { container } = await mount(lines(false));
    expect(values(ticks(container))).toEqual([0, 2000, 4000, 6000, 8000]);
    const down = film(container, 'Big');
    inPlot(down);
    const end = down[down.length - 1];
    expect(end[0].t).toBeGreaterThan(0);
    expect(fadeOf(down, 0)[down.length - 1]).toBe(0);
    expect(falls(fadeOf(down, 0))).toBe(true);
    expect(end.every((k) => k.o === 1 && k.at >= TOP - 1e-6 && k.at <= BOTTOM + 1e-6)).toBe(true);
    const up = film(container, 'Big');
    inPlot(up);
    expect(values(up[up.length - 1])).toEqual([0, 2000, 4000, 6000, 8000]);
    expect(up[up.length - 1].find((k) => k.t === 0)!.at).toBeCloseTo(BOTTOM, 6);
  });

  it('a move turned round mid-way, twice: every tick fades on from what it shows', async () => {
    const { container } = await mount(lines());
    press(container, 'Big');
    const shots = [ticks(container), ...run(container, 4)];
    /* four frames into the scale shrinking: 1,000 and 3,000 part in, 4,000 and 6,000 part out */
    const mid = shots[shots.length - 1], at = (shot: Tick[], t: number) => shot.find((k) => k.t === t)!;
    for (const t of [1000, 3000, 4000, 6000]) expect(partShown(at(mid, t).o), `${t} at ${at(mid, t).o}`).toBe(true);
    /* back: they turn round where they are (1,000 and 3,000 went to full, 4,000 and 6,000 to nothing) */
    const [, back] = turn(container, 'Big');
    shots.push(back);
    const grown = run(container, 3);
    shots.push(...grown);
    for (const t of [1000, 3000]) expect(falls([at(back, t).o, ...fadeOf(grown, t)]), `${t} fades out from where it was`).toBe(true);
    for (const t of [4000, 6000]) expect(rises([at(back, t).o, ...fadeOf(grown, t)]), `${t} fades in from where it was`).toBe(true);
    expect(at(grown[2], 1000).o).toBeGreaterThan(0);
    /* and away again */
    const [, away] = turn(container, 'Big');
    shots.push(away, ...run(container, 300));
    expect(frames).toHaveLength(0);
    inPlot(shots);
    const end = shots[shots.length - 1];
    expect(values(end)).toEqual([0, 1000, 2000, 3000]);
    expect(end.every((k) => k.o === 1)).toBe(true);
  });

  it('turned round after a tick has come in over the edge: it goes back out from the little it shows', async () => {
    const { container } = await mount(lines());
    film(container, 'Big');
    /* growing: 6,000 comes in through the top edge some 120 ms in */
    press(container, 'Big');
    const shots = [ticks(container)];
    const six = () => shots[shots.length - 1].find((k) => k.t === 6000)!;
    for (let n = 0; n < 40 && !(six().o > 0.02); n++) shots.push(...run(container, 1));
    expect(six().o).toBeGreaterThan(0.02); expect(six().o).toBeLessThan(0.5);
    expect(six().at).toBeGreaterThanOrEqual(TOP - PAD);
    const [before, after] = turn(container, 'Big');
    expect(after.find((k) => k.t === 6000)!.o).toBeCloseTo(before.find((k) => k.t === 6000)!.o, 2);
    const rest = [after, ...run(container, 300)];
    expect(frames).toHaveLength(0);
    inPlot([...shots, ...rest]);
    /* out again, never above what it showed at the turn, and gone by the edge */
    const os = fadeOf(rest, 6000);
    expect(falls(os), os.map((o) => o.toFixed(3)).join(' ')).toBe(true);
    expect(os[os.length - 1]).toBe(0);
    /* 8,000 never came in: it shows in no frame */
    expect(fadeOf([...shots, ...rest], 8000).every((o) => o === 0)).toBe(true);
    expect(values(rest[rest.length - 1])).toEqual([0, 1000, 2000, 3000]);
  });

  it('a leaving tick keeps the label it was drawn with', async () => {
    /* a format of the app's own that reads the scale it is on: the ticks of the scale left behind stay as they read */
    const { container, rerender } = await mount(<LineChart aria-label="Visits" data={data} x="d" series={series} area locale="en-US" yFormat={(v) => `${v}a`} />);
    rerender(<LineChart aria-label="Visits" data={data} x="d" series={series} area locale="en-US" yFormat={(v) => `${v}b`} />);
    press(container, 'Big');
    const shots = [ticks(container), ...run(container, 3)];
    for (const shot of shots) {
      expect(shot.find((k) => k.t === 6000)!.text).toBe('6000b');
      expect(shot.find((k) => k.t === 1000)!.text).toBe('1000b');
    }
    rerender(<LineChart aria-label="Visits" data={data} x="d" series={series} area locale="en-US" yFormat={(v) => `${v}c`} />);
    const now = ticks(container);
    /* still leaving, as it was drawn; the scale's own ticks in the new words */
    expect(now.find((k) => k.t === 6000)!.text).toBe('6000b');
    expect(now.find((k) => k.t === 1000)!.text).toBe('1000c');
  });

  it('with reduced motion the new ticks are there at once, on the new scale', async () => {
    const { container } = await mount(<ThemeProvider theme={createTheme({ reduceMotion: true })}>{lines()}</ThemeProvider>);
    press(container, 'Big');
    const now = ticks(container);
    expect(values(now)).toEqual([0, 1000, 2000, 3000]);
    expect(now.every((k) => k.o === 1 && k.at >= TOP - 1e-6 && k.at <= BOTTOM + 1e-6)).toBe(true);
    expect(frames).toHaveLength(0);
  });

  /* whether a tick shows is decided on the place it is drawn at: at 1e16, where doubles are 2 apart, the same sum done
     another way round put a tick the check had passed 3.1 px past the edge (10% shown) */
  it('a narrow scale far from zero: the check and the drawing agree', async () => {
    const a = 1e16;
    const far = [{ d: 'p', big: a, small: a + 20 }, { d: 'q', big: a + 320, small: a + 220 }];
    const { container } = await mount(<LineChart aria-label="Far" data={far} x="d" series={series} locale="en-US" />);
    for (let turnNo = 0; turnNo < 2; turnNo++) {
      const shots = film(container, 'Big');
      expect(shots.length).toBeGreaterThan(12);
      expect(shots.some((shot) => shot.some((k) => k.at < TOP - PAD || k.at > BOTTOM + PAD))).toBe(true);
      inPlot(shots);
    }
  });

  /* the same mapping draws the lines: a scale over the whole number line (its span is past the largest number) has
     zero in the middle, where it put it at the bottom and its top tick nowhere (not a number) */
  it('a scale over the whole number line is drawn where its values are', async () => {
    const whole = [{ d: 'p', big: -1e308, small: 0 }, { d: 'q', big: 1e308, small: 1 }];
    const { container } = await mount(<LineChart aria-label="Whole" data={whole} x="d" series={series} locale="en-US" />);
    const rest = ticks(container);
    expect(rest.every((k) => Number.isFinite(k.at) && k.at >= TOP - 1e-6 && k.at <= BOTTOM + 1e-6 && k.o === 1)).toBe(true);
    expect(rest.find((k) => k.t === 0)!.at).toBeCloseTo((TOP + BOTTOM) / 2, 6);
    expect(Math.min(...rest.map((k) => k.at))).toBeCloseTo(TOP, 6);
    expect(container.querySelector('.sg-chart__line')!.getAttribute('d')).not.toMatch(/NaN|Infinity/);
    inPlot(film(container, 'Big'));
  });

  /* where a tick crosses the edge is worked out from each end of the move by itself: a scale shrinking by twenty
     orders of magnitude (its new span is lost when taken from the old one) still fades its ticks out by the edge */
  it('a scale shrinking by twenty orders of magnitude fades its ticks out by the edge', async () => {
    const tiny = [{ d: 'p', big: 0.9, small: 4e-21 }, { d: 'q', big: 1, small: 1e-20 }];
    const { container } = await mount(<LineChart aria-label="Tiny" data={tiny} x="d" series={series} area locale="en-US" />);
    expect(values(ticks(container))).toEqual([0, 0.25, 0.5, 0.75, 1]);
    const shots = film(container, 'Big');
    inPlot(shots);
    /* the top of the scale `p` of the way from 1 to (all but) 0, read from where 0.25 is drawn */
    let checked = 0;
    shots.slice(1, -1).forEach((shot, n) => {
      const quarter = shot.find((k) => k.t === 0.25)!, top = 0.25 / ((BOTTOM - quarter.at) / IH), p = 1 - top;
      if (quarter.at < TOP) return;
      for (const t of [0.5, 0.75]) {
        const q = 1 - t / (1 + PAD / IH);
        expect(shot.find((k) => k.t === t)!.o, `frame ${n + 1}: ${t} at p ${p.toFixed(3)}`).toBeCloseTo(Math.max(0, 1 - p / q), 2);
        checked++;
      }
    });
    expect(checked).toBeGreaterThan(10);
    expect(partShown(shots[4].find((k) => k.t === 0.5)!.o)).toBe(true);
  });
});

describe('BarChart: ticks while the scale moves (#600)', () => {
  const bars = (d = data) => <BarChart aria-label="Visits" data={d} x="d" series={series} locale="en-US" />;

  it('upright: no tick shows past the plot\'s edge, shrinking or growing, and a leaving one fades out inside', async () => {
    const { container } = await mount(bars());
    expect(values(ticks(container))).toEqual([0, 2000, 4000, 6000, 8000]);
    const down = film(container, 'Big');
    inPlot(down);
    expect(values(down[down.length - 1])).toEqual([0, 1000, 2000, 3000]);
    for (const t of [4000, 6000, 8000]) { const os = fadeOf(down, t); expect(falls(os)).toBe(true); expect(os[os.length - 1]).toBe(0); }
    expect(fadeOf(down, 4000).some(partShown)).toBe(true);
    const up = film(container, 'Big');
    inPlot(up);
    const end = up[up.length - 1];
    expect(values(end)).toEqual([0, 2000, 4000, 6000, 8000]);
    expect(end.every((k) => k.o === 1)).toBe(true);
    expect(end.find((k) => k.t === 8000)!.at).toBeCloseTo(TOP, 6);
    for (const t of [4000, 6000, 8000]) expect(rises(fadeOf(up, t))).toBe(true);
  });

  it('upright, below zero: a tick leaving through the bottom is gone by the edge too', async () => {
    const { container } = await mount(bars(data.map((d) => ({ ...d, big: -d.big }))));
    expect(ticks(container).some((k) => k.t < 0)).toBe(true);
    const shots = film(container, 'Big');
    inPlot(shots);
    expect(shots[shots.length - 1].every((k) => k.t >= 0 && k.o === 1)).toBe(true);
    inPlot(film(container, 'Big'));
  });

  it('upright: a move turned round mid-way, twice, fades every tick on from what it shows', async () => {
    const { container } = await mount(bars());
    press(container, 'Big');
    const shots = [ticks(container), ...run(container, 4)];
    const mid = shots[shots.length - 1];
    for (const t of [1000, 3000, 4000, 6000]) expect(partShown(mid.find((k) => k.t === t)!.o), `${t}`).toBe(true);
    const [, back] = turn(container, 'Big');
    const grown = run(container, 3);
    for (const t of [1000, 3000]) expect(falls([back.find((k) => k.t === t)!.o, ...fadeOf(grown, t)])).toBe(true);
    for (const t of [4000, 6000]) expect(rises([back.find((k) => k.t === t)!.o, ...fadeOf(grown, t)])).toBe(true);
    const [, away] = turn(container, 'Big');
    shots.push(back, ...grown, away, ...run(container, 300));
    expect(frames).toHaveLength(0);
    inPlot(shots);
    const end = shots[shots.length - 1];
    expect(values(end)).toEqual([0, 1000, 2000, 3000]);
    expect(end.every((k) => k.o === 1)).toBe(true);
  });

  /* from the whole number line to 0–1: the padded edge of such a scale is past the largest number, and a crossing
     worked out there was lost, so the tick above zero kept its plain fade and was cut at the edge, while its twin
     below zero faded out by it */
  it('upright, from the ends of the number line: the ticks on either side of zero fade out alike, by the edge', async () => {
    const ps = await progress();
    const MAX = Number.MAX_VALUE;
    const { container } = await mount(bars([{ d: 'p', big: MAX, small: 1 }, { d: 'q', big: -MAX, small: 0.5 }]));
    const rest = ticks(container), ends = [Math.min(...rest.map((k) => k.t)), Math.max(...rest.map((k) => k.t))];
    expect(ends[0]).toBeLessThan(-1e308); expect(ends[1]).toBeGreaterThan(1e308);
    const pair = [-1e308, 1e308];
    for (const t of pair) expect(rest.find((k) => k.t === t), `a tick at ${t}`).toBeDefined();
    const shots = film(container, 'Big');
    expect(shots).toHaveLength(ps.length);
    inPlot(shots);
    /* where 1e308 stands PAD past the top edge, on a scale from `ends` to 0–1 (in units of 1e300, clear of the largest
       number): its distance past that edge runs in a straight line through the move */
    const c = 1 + PAD / IH, u = 1e-300;
    const past0 = 1e308 * u - ends[0] * u - c * (ends[1] * u - ends[0] * u), past1 = 1e308 * u - c * u;
    const q = past0 / (past0 - past1);
    expect(q).toBeGreaterThan(0.3); expect(q).toBeLessThan(0.7);
    let part = 0;
    shots.forEach((shot, n) => {
      const [dn, up] = pair.map((t) => shot.find((k) => k.t === t)?.o ?? 0);
      expect(Math.abs(up - dn), `frame ${n}: ${dn} below zero, ${up} above`).toBeLessThan(0.002);
      if (n > 0 && n < shots.length - 1) expect(up, `frame ${n} at p ${ps[n].toFixed(3)}`).toBeCloseTo(Math.max(0, 1 - ps[n] / q), 2);
      if (partShown(up)) part++;
    });
    expect(part).toBeGreaterThan(2);
  });

  /* the charts that already kept their ticks inside (a tick past the edge is not drawn) still do */
  it('horizontal: no tick shows past the plot\'s ends', async () => {
    const { container } = await mount(<BarChart aria-label="Visits" orientation="horizontal" data={data} x="d" series={series} locale="en-US" />);
    const down = film(container, 'Big', 'x');
    expect(down.length).toBeGreaterThan(12);
    expect(down.some((shot) => shot.some((k) => k.at > W + 0.5))).toBe(true);   /* the scale does carry some out */
    inPlot(down, 0, W, 0.5, false);
    inPlot(film(container, 'Big', 'x'), 0, W, 0.5, false);
  });
});

/* what else can happen to a chart while its scale moves: both charts, each with the options that make its scale as
   the other's (bars stand on zero; an area does too) */
const charts: [string, (p: Partial<LineChartProps>) => ReactElement][] = [
  ['LineChart', (p) => <LineChart aria-label="Visits" data={data} x="d" series={series} area locale="en-US" {...p} />],
  ['upright BarChart', (p) => <BarChart aria-label="Visits" data={data} x="d" series={series} locale="en-US" {...p} />],
];
describe.each(charts)('%s: a move that meets another change (#600)', (_name, chart) => {
  /* the frames of a move draw with the labels written for its ticks: an app's formatter is not run again on them */
  it('the app\'s formatter is not run on a move\'s frames', async () => {
    const yFormat = vi.fn((v: number) => `${v} u`);
    const { container } = await mount(chart({ yFormat }));
    press(container, 'Big');
    const calls = yFormat.mock.calls.length;
    const shots = run(container, 4);
    expect(shots).toHaveLength(4);
    expect(frames.length).toBeGreaterThan(0);   /* still moving */
    expect(yFormat.mock.calls.length - calls).toBe(0);
    const last = shots[3];
    expect(last.find((k) => k.t === 6000)!.text).toBe('6000 u');
    expect(last.find((k) => k.t === 1000)!.text).toBe('1000 u');
  });

  /* a formatter that keeps its identity and reads what the app keeps beside it (a unit): asked again when the app
     renders, as before the labels were kept for the painter */
  it('the app\'s formatter is asked again when the app renders', async () => {
    let unit = 'a';
    const yFormat = (v: number) => `${v} ${unit}`;
    const { container, rerender } = await mount(chart({ yFormat }));
    expect(ticks(container).find((k) => k.t === 6000)!.text).toBe('6000 a');
    unit = 'b';
    await act(async () => { rerender(chart({ yFormat })); });
    expect(ticks(container).find((k) => k.t === 6000)!.text).toBe('6000 b');
  });

  /* two targets before the first frame (a parent that corrects itself in a layout effect): the second move starts
     from what was on screen, not from the ticks of a target that never reached it (1,000 and 3,000 came up whole and
     4,000 to 8,000 went) */
  it('a second change before the first frame starts from what was on screen', async () => {
    const low = data.map((d) => ({ ...d, big: d.small })), high = data.map((d) => ({ ...d, big: d.big * 2 }));
    /* each press goes two steps on through `path`: the first is replaced in a layout effect, before any frame */
    function Hops({ path }: { path: (typeof data)[] }) {
      const [n, setN] = useState(0);
      useLayoutEffect(() => { if (n % 2) setN(n + 1); }, [n]);
      return <><button type="button" data-go="" onClick={() => setN(n + 1)} />{chart({ data: path[n] })}</>;
    }
    const go = (c: HTMLElement) => act(() => { fireEvent.click(c.querySelector('[data-go]')!); });
    const rest = [0, 2000, 4000, 6000, 8000];
    /* there and back: nothing moves, nothing fades */
    const { container } = await mount(<Hops path={[data, low, data]} />);
    const before = ticks(container);
    expect(values(before)).toEqual(rest);
    go(container);
    const shots = [ticks(container), ...run(container, 300)];
    expect(frames).toHaveLength(0);
    shots.forEach((shot, n) => {
      for (const k of shot) expect(k.o, `frame ${n}: ${k.text}`).toBe(rest.includes(k.t) ? 1 : 0);
      for (const k of before) expect(shot.find((x) => x.t === k.t)!.at, `frame ${n}: ${k.text}`).toBeCloseTo(k.at, 6);
    });
    /* to a third target instead: from the same start, 1,000 and 3,000 fade in from nothing; and the same again while
       that move runs: from what its fourth frame drew */
    const third = await mount(<Hops path={[data, high, low, high, data]} />);
    go(third.container);
    const first = ticks(third.container);
    for (const k of first) expect(k.o, k.text).toBe(rest.includes(k.t) ? 1 : 0);
    const moving = [first, ...run(third.container, 4)];
    const mid = moving[4];
    for (const t of [1000, 3000, 6000]) expect(partShown(mid.find((k) => k.t === t)!.o), `${t}`).toBe(true);
    go(third.container);
    const turned = ticks(third.container);
    same(mid, turned);
    for (const k of mid) if (k.o > 0) expect(turned.find((x) => x.t === k.t)!.at, k.text).toBeCloseTo(k.at, 6);
    const on = [turned, ...run(third.container, 300)];
    expect(frames).toHaveLength(0);
    inPlot([...moving, ...on]);
    for (const t of [1000, 3000]) expect(falls(fadeOf(on, t)), `${t}`).toBe(true);
    expect(rises(fadeOf(on, 6000))).toBe(true);
    expect(on[on.length - 1].filter((k) => k.o > 0).map((k) => k.t)).toEqual(rest);
  });

  /* the plot resized while its scale moves, its ticks the same: where a tick crosses the edge was settled when the move
     began (the 3 px are a share of the height then), so its fade goes on as it was (8,000, three quarters of its way
     in over the edge, dropped from 0.32 to 0.06) */
  it('a new height during a move leaves every tick as shown as it was', async () => {
    const { container, rerender } = await mount(chart({ height: 240 }));
    film(container, 'Big');
    press(container, 'Big');
    run(container, 25);
    const before = ticks(container);
    expect(partShown(before.find((k) => k.t === 8000)!.o)).toBe(true);
    await act(async () => { rerender(chart({ height: 320 })); });
    const after = ticks(container);
    same(before, after);
    expect(after.find((k) => k.t === 8000)!.at).toBeGreaterThanOrEqual(TOP - PAD);
    const rest = run(container, 300);
    expect(frames).toHaveLength(0);
    inPlot([after, ...rest], TOP, 320 - 26);
    expect(rises([after.find((k) => k.t === 8000)!.o, ...fadeOf(rest, 8000)])).toBe(true);
    expect(rest[rest.length - 1].filter((k) => [0, 2000, 4000, 6000, 8000].includes(k.t)).every((k) => k.o === 1)).toBe(true);
  });

  /* a height that changes the ticks, during a move: the ticks the chart no longer has fade on from what they show
     (the line chart dropped 1,000 and 3,000 at once, 29% shown: its ticks were not part of its move) */
  it('a new height that changes the ticks during a move fades the old ones on', async () => {
    const more = data.map((d) => ({ ...d, small: d.small * 1.4 }));
    const { container, rerender } = await mount(chart({ data: more, height: 240 }));
    press(container, 'Big');
    run(container, 4);
    const before = ticks(container);
    expect(values(before).filter((t) => t <= 4000)).toEqual([0, 1000, 2000, 3000, 4000]);
    for (const t of [1000, 3000]) expect(partShown(before.find((k) => k.t === t)!.o), `${t}`).toBe(true);
    await act(async () => { rerender(chart({ data: more, height: 130 })); });
    const after = ticks(container);
    same(before, after);
    const rest = run(container, 300);
    expect(frames).toHaveLength(0);
    inPlot([after, ...rest], TOP, 130 - 26);
    for (const t of [1000, 3000]) { const os = [after.find((k) => k.t === t)!.o, ...fadeOf(rest, t)]; expect(falls(os), `${t}`).toBe(true); expect(os.some((o) => o > 0 && o < os[0])).toBe(true); }
    expect(values(rest[rest.length - 1])).toEqual([0, 2000, 4000]);
  });

  /* a tick the svg still shows at 0.001 is carried too */
  it('turned round with a tick almost gone: it comes back from the 0.001 it shows', async () => {
    /* the last frame at which it reads 0.001 (under 0.001 as computed), found in a first run of the same move */
    const dry = await mount(chart({}));
    film(dry.container, 'Big');
    const last = fadeOf(film(dry.container, 'Big'), 1000).lastIndexOf(0.001);
    expect(last).toBeGreaterThan(0);
    dry.unmount();
    clock = 1000;
    const { container } = await mount(chart({}));
    film(container, 'Big');
    press(container, 'Big');
    run(container, last);
    expect(ticks(container).find((k) => k.t === 1000)!.o).toBe(0.001);
    expect(frames.length).toBeGreaterThan(0);
    const [, after] = turn(container, 'Big');
    expect(after.find((k) => k.t === 1000)!.o).toBe(0.001);
    const rest = run(container, 300);
    expect(rises([0.001, ...fadeOf(rest, 1000)])).toBe(true);
    expect(rest[rest.length - 1].find((k) => k.t === 1000)!.o).toBe(1);
  });

  /* new words for the ticks during a move: the scale's own ticks take them, the leaving ones stay as drawn; when
     they change the gutter too (a new move), every tick fades on from what it shows */
  it('a new locale or formatter during a move: the leaving ticks keep their words', async () => {
    const { container, rerender } = await mount(chart({}));
    press(container, 'Big');
    run(container, 3);
    const before = ticks(container);
    expect(before.find((k) => k.t === 6000)!.text).toBe('6,000');
    await act(async () => { rerender(chart({ locale: 'de-DE' })); });
    const german = ticks(container);
    same(before, german);
    expect(german.find((k) => k.t === 6000)!.text).toBe('6,000');
    expect(german.find((k) => k.t === 1000)!.text).toBe('1.000');
    run(container, 2);
    const mid = ticks(container);
    await act(async () => { rerender(chart({ locale: 'de-DE', yFormat: (v) => `${v} visits a day` })); });
    const worded = ticks(container);
    same(mid, worded);
    expect(worded.find((k) => k.t === 6000)!.text).toBe('6,000');
    expect(worded.find((k) => k.t === 1000)!.text).toBe('1000 visits a day');
    const rest = run(container, 300);
    expect(frames).toHaveLength(0);
    inPlot([worded, ...rest]);
    expect(rest[rest.length - 1].map((k) => k.text)).toEqual(['0 visits a day', '1000 visits a day', '2000 visits a day', '3000 visits a day']);
  });
});

describe('LineChart: its ticks are part of its move (#600)', () => {
  /* a change of ticks with the scale's ends and the gutter as they are (a height that halves the ticks, a formatter
     of one width), while a value moves: the ticks changed under the running move, so 2.5 faded on the move's own
     progress and came back at once (0.46 to 1) */
  it('ticks that change under a running move fade out and back in from what they show', async () => {
    const pts = (v: number) => [{ d: 'p', small: 0 }, { d: 'q', small: v }, { d: 'r', small: 10 }];
    const view = (v: number, height: number) => <LineChart aria-label="Ten" data={pts(v)} x="d" series={series.slice(1)} height={height} yFormat={(n) => n.toFixed(1)} />;
    const { container, rerender } = await mount(view(3, 224));
    expect(values(ticks(container))).toEqual([0, 2.5, 5, 7.5, 10]);
    await act(async () => { rerender(view(7, 224)); });
    run(container, 3);
    let before = ticks(container);
    await act(async () => { rerender(view(7, 112)); });
    same(before, ticks(container));
    const low = run(container, 4);
    expect(partShown(low[3].find((k) => k.t === 2.5)!.o)).toBe(true);
    before = ticks(container);
    await act(async () => { rerender(view(7, 224)); });
    const back = ticks(container);
    same(before, back);
    const rest = run(container, 300);
    expect(frames).toHaveLength(0);
    expect(rises([back.find((k) => k.t === 2.5)!.o, ...fadeOf(rest, 2.5)])).toBe(true);
    const end = rest[rest.length - 1];
    expect(values(end)).toEqual([0, 2.5, 5, 7.5, 10]);
    expect(end.every((k) => k.o === 1)).toBe(true);
  });

  /* the lines are drawn where their values are; an area closes inside the plot (#604: over values far below zero it
     closed on the zero line, some two million px up, and lay over what stood above the chart). With no zero on the
     scale it closes on the plot's edge nearest zero */
  it('an area far from zero, with no zero on its scale, closes on the plot\'s edge and not where zero would be', async () => {
    const deep = [{ d: 'p', small: -10000 }, { d: 'q', small: -9999 }];
    const { container } = await mount(<LineChart aria-label="Deep" data={deep} x="d" series={series.slice(1)} area zero={false} locale="en-US" />);
    const ts = values(ticks(container)), lo = ts[0], hi = ts[ts.length - 1];
    const zero = TOP + IH - ((0 - lo) / (hi - lo)) * IH;
    expect(zero).toBeLessThan(-1e6);
    const d = container.querySelector('path[data-fade]')!.getAttribute('d')!;
    expect(+/L[-\d.e+]+,([-\d.e+]+)Z$/.exec(d)![1]).toBe(TOP);
  });
});

describe('ScatterChart: ticks while the scales move (#600)', () => {
  it('no tick shows past the plot\'s edges when a group is hidden and shown', async () => {
    const points = [
      { n: 'a', g: 'near', x: 10, y: 1200 }, { n: 'b', g: 'near', x: 24, y: 2600 }, { n: 'c', g: 'near', x: 31, y: 1900 },
      { n: 'd', g: 'far', x: 180, y: 7400 }, { n: 'e', g: 'far', x: 240, y: 5200 },
    ];
    const { container } = await mount(<ScatterChart aria-label="Points" data={points} x="x" y="y" pointLabel="n" group="g" xLabel="" yLabel="" height={240}
      groups={[{ key: 'near', label: 'Near' }, { key: 'far', label: 'Far' }]} locale="en-US" />);
    /* a frame's ticks on both axes, each by its own gridline, and the plot's sides in that frame (the gutter moves with
       the scale): the ends of a gridline that runs across it */
    const read = () => {
      const gs = [...container.querySelectorAll<SVGGElement>('g[data-grid]')].map((g) => {
        const axis = g.dataset.grid![0] as 'x' | 'y', line = g.firstElementChild!;
        return { axis, line, k: { t: +g.dataset.grid!.slice(1), at: +line.getAttribute(`${axis}1`)!, label: 0, o: g.getAttribute('display') === 'none' ? 0 : +(g.getAttribute('opacity') ?? 1), text: g.dataset.grid! } };
      });
      const across = gs.find((q) => q.axis === 'y')!.line;
      return { x: gs.filter((q) => q.axis === 'x').map((q) => q.k), y: gs.filter((q) => q.axis === 'y').map((q) => q.k), left: +across.getAttribute('x1')!, right: +across.getAttribute('x2')! };
    };
    for (let n = 0; n < 2; n++) {
      press(container, 'Far');
      const shots = [read()];
      for (let k = 0; k < 300 && frames.length; k++) { step(); shots.push(read()); }
      expect(shots.length).toBeGreaterThan(12);
      inPlot(shots.map((s) => s.y), TOP, BOTTOM, 1, false);
      for (const s of shots) inPlot([s.x], s.left, s.right, 1, false);
    }
  });
});
