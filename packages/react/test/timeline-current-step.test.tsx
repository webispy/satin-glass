/* The Timeline's travelling dot when steps come and go with the change of the current step (#604, R-044): the step the
   dot starts from was remembered by its index among the steps, which a step added or removed above it shifts, and
   which is past the end when the current step itself is removed (the last of three removed while the second becomes
   current: the layout effect read the place of a step that was not there and threw, taking the tree down). The dot
   starts from the step that was current, wherever it now is, and with that step gone the marks change in place. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { Suspense, type ReactElement } from 'react';
import { Timeline, TimelineItem, type TimelineStatus } from '../src';

/* animation frames run when a test steps them, 16 ms apart, on a clock of the test's own */
const frames: FrameRequestCallback[] = [];
let clock = 0;
const step = () => act(() => { clock += 16; for (const cb of frames.splice(0)) cb(clock); });
const settle = () => { for (let i = 0; i < 600 && frames.length; i++) step(); expect(frames).toHaveLength(0); };
/* jsdom lays nothing out: each row is 40 px under the one before (the travelling dot's own <li> is not a row), and a
   row's mark is at its top. A test may give a row, by its name, another height (`tall`) */
const ROW = 40, MARK = 24;
const tall: Record<string, number> = {};
const nameOf = (li: Element) => li.querySelector('.sg-timeline__title')!.firstChild!.textContent!;
const high = (li: Element) => tall[nameOf(li)] ?? ROW;
beforeEach(() => {
  frames.length = 0; clock = 1000;
  for (const k of Object.keys(tall)) delete tall[k];
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (this: HTMLElement) {
    if (!this.matches('.sg-timeline__item')) return 0;
    const rows = [...this.parentElement!.querySelectorAll(':scope > .sg-timeline__item')];
    return rows.slice(0, rows.indexOf(this)).reduce((y, li) => y + high(li), 0);
  });
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.matches('.sg-timeline__item') ? high(this) : 0; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/* steps by name; the one named `current` is the current step, those before it done, those after it upcoming */
const steps = (names: string, current: string): ReactElement => {
  const all = names.split(''), at = all.indexOf(current);
  return (
    <Timeline aria-label="Order">
      {all.map((n, i) => <TimelineItem key={n} title={n} status={(at < 0 || i > at ? 'upcoming' : i < at ? 'done' : 'current') as TimelineStatus} />)}
    </Timeline>
  );
};
/* the same, each item given as its name and status (none: an event) */
const items = (...all: [string, TimelineStatus?][]): ReactElement => (
  <Timeline aria-label="Order">
    {all.map(([n, status]) => (status ? <TimelineItem key={n} title={n} status={status} /> : <TimelineItem key={n} title={n} />))}
  </Timeline>
);
const row = (c: HTMLElement, name: string) => [...c.querySelectorAll<HTMLElement>('.sg-timeline__item')].find((li) => nameOf(li) === name)!;
const ol = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-timeline')!;
const bead = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-timeline__bead')!;
/* where the dot is drawn: the y of its centre (it is written 4 px up and left of it) */
const dotY = (c: HTMLElement) => { const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(bead(c).style.transform); return m ? +m[2] + 4 : null; };
const moving = (c: HTMLElement) => 'moving' in ol(c).dataset;
/* the centre of the mark of the row at `index` among the rows in the list (those folding away included) */
const markY = (index: number) => index * ROW + MARK / 2;
/* each step as it looks: its name and the look the marks are drawn with */
const looks = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.sg-timeline__item:not([data-phase="leave"])')].map((li) => `${li.querySelector('.sg-timeline__title')!.firstChild!.textContent}:${li.dataset.look}`).join(' ');
const mount = (ui: ReactElement) => { const r = render(ui); settle(); return r; };

describe('Timeline: the current step changes as steps come and go', () => {
  it('the current step is removed while the one before becomes current: nothing is thrown, the marks change in place', () => {
    const { container: c, rerender } = mount(steps('ABC', 'C'));
    expect(() => rerender(steps('AB', 'B'))).not.toThrow();
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('A:done B:current');
    settle();
    expect(c.querySelector('.sg-timeline')).not.toBeNull();
    expect(looks(c)).toBe('A:done B:current');
  });

  it('the first step is removed while it is current and the next becomes current: the marks change in place', () => {
    const { container: c, rerender } = mount(steps('ABC', 'A'));
    rerender(steps('BC', 'B'));
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('B:current C:upcoming');
    settle();
  });

  it('a step above is removed while the current step moves on: the dot starts from the step that was current', () => {
    const { container: c, rerender } = mount(steps('ABCD', 'B'));
    rerender(steps('BCD', 'D'));
    expect(moving(c)).toBe(true);
    /* A is still in the list, folding away: B is the second row, D the fourth */
    expect(dotY(c)).toBe(markY(1));
    settle();
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('B:done C:done D:current');
  });

  it('a step is added above while the current step moves on: the dot starts from the step that was current', () => {
    const { container: c, rerender } = mount(steps('BCD', 'B'));
    rerender(steps('ABCD', 'D'));
    expect(moving(c)).toBe(true);
    expect(dotY(c)).toBe(markY(1));
    settle();
    expect(looks(c)).toBe('A:done B:done C:done D:current');
  });

  it('a step is added above the current one, which stays current: the dot does not travel', () => {
    const { container: c, rerender } = mount(steps('BC', 'C'));
    rerender(steps('ABC', 'C'));
    expect(moving(c)).toBe(false);
    settle();
    expect(looks(c)).toBe('A:done B:done C:current');
  });

  it('the step the dot is heading for is removed while it travels: it turns to the new one from where it is', () => {
    const { container: c, rerender } = mount(steps('ABCD', 'A'));
    rerender(steps('ABCD', 'D'));
    for (let i = 0; i < 4; i++) step();
    const y = dotY(c)!;
    expect(y).toBeGreaterThan(markY(0));
    expect(y).toBeLessThan(markY(3));
    expect(() => rerender(steps('ABC', 'B'))).not.toThrow();
    expect(moving(c)).toBe(true);
    expect(dotY(c)).toBe(y);
    settle();
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('A:done B:current C:upcoming');
  });

  it('the step the dot is heading for changes places while it travels: it turns to where the step is now', () => {
    const { container: c, rerender } = mount(steps('ABCD', 'A'));
    rerender(steps('ABCD', 'C'));
    for (let i = 0; i < 3; i++) step();
    const y = dotY(c)!;
    rerender(steps('ACBD', 'C'));
    expect(moving(c)).toBe(true);
    expect(dotY(c)).toBe(y);
    let end = y;
    for (let i = 0; i < 600 && frames.length && moving(c); i++) { step(); if (moving(c)) end = dotY(c)!; }
    /* C is the second row now */
    expect(end).toBeCloseTo(markY(1), 0);
    settle();
    expect(moving(c)).toBe(false);
  });

  it('with the steps as they were, the dot travels from the step that was current to the new one', () => {
    const { container: c, rerender } = mount(steps('ABCD', 'B'));
    rerender(steps('ABCD', 'D'));
    expect(moving(c)).toBe(true);
    expect(dotY(c)).toBe(markY(1));
    let last = dotY(c)!;
    for (let i = 0; i < 600 && frames.length && moving(c); i++) { step(); if (moving(c)) { expect(dotY(c)!).toBeGreaterThanOrEqual(last - 1e-9); last = dotY(c)!; } }
    expect(last).toBeCloseTo(markY(3), 0);
    settle();
    expect(looks(c)).toBe('A:done B:done C:done D:current');
    /* and back */
    rerender(steps('ABCD', 'A'));
    expect(dotY(c)).toBe(markY(3));
    settle();
    expect(looks(c)).toBe('A:current B:upcoming C:upcoming D:upcoming');
  });

  it('no current step before, or none after: the marks change in place', () => {
    const { container: c, rerender } = mount(steps('ABC', ''));
    rerender(steps('ABC', 'B'));
    expect(moving(c)).toBe(false);
    rerender(steps('ABC', ''));
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('A:upcoming B:upcoming C:upcoming');
  });
  it('hidden by Suspense while the dot travels: the move ends, and the list shown again stands at rest', () => {
    const never = new Promise<never>(() => {});
    function Gate({ hold }: { hold: boolean }): null { if (hold) throw never; return null; }
    const ui = (current: string, hold: boolean) => <Suspense fallback={null}>{steps('ABC', current)}<Gate hold={hold} /></Suspense>;
    const { container: c, rerender } = mount(ui('A', false));
    rerender(ui('C', false));
    for (let i = 0; i < 3; i++) step();
    expect(moving(c)).toBe(true);
    act(() => rerender(ui('C', true)));
    expect(moving(c)).toBe(false);
    expect(bead(c).style.display).toBe('');
    expect(looks(c)).toBe('A:done B:done C:current');
    expect(row(c, 'C').dataset.arriving).toBeUndefined();
    act(() => rerender(ui('C', false)));
    settle();
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('A:done B:done C:current');
  });

  it('a step removed while the dot holds its look, and given back before it has gone: it has its own look again', () => {
    const { container: c, rerender } = mount(items(['A', 'current'], ['B', 'upcoming'], ['C', 'upcoming']));
    rerender(items(['A', 'done'], ['B', 'done'], ['C', 'current']));
    step();
    /* the dot has not reached B: it is drawn upcoming, though its status is done */
    expect(row(c, 'B').dataset.look).toBe('upcoming');
    rerender(items(['A', 'done'], ['C', 'upcoming']));
    expect(moving(c)).toBe(false);
    rerender(items(['A', 'done'], ['B', 'done'], ['C', 'upcoming']));
    const b = row(c, 'B');
    expect(b.dataset.phase).toBeUndefined();
    expect(b.dataset.look).toBe('done');
    expect(b.dataset.pass).toBeUndefined();
    expect(b.style.getPropertyValue('--_fill')).toBe('');
    settle();
  });

  it('reduced motion turned on while the dot travels: the marks change in place', () => {
    const ui = (current: string, reduce?: boolean) => <div data-sg-reduce-motion={reduce ? 'true' : undefined}>{steps('ABC', current)}</div>;
    const { container: c, rerender } = mount(ui('A'));
    rerender(ui('C'));
    for (let i = 0; i < 3; i++) step();
    expect(moving(c)).toBe(true);
    rerender(ui('C', true));
    expect(moving(c)).toBe(false);
    expect(looks(c)).toBe('A:done B:done C:current');
    settle();
  });

  it('reduced motion turned on once the dot has arrived: the ring it knocked stops too, while the dot lands and after', () => {
    const ui = (current: string, reduce?: boolean) => <div data-sg-reduce-motion={reduce ? 'true' : undefined}>{steps('ABC', current)}</div>;
    const ring = (c: HTMLElement) => row(c, 'C').querySelector<HTMLElement>('.sg-timeline__marker')!;
    for (const landed of [false, true]) {
      const { container: c, rerender, unmount } = mount(ui('A'));
      rerender(ui('C'));
      for (let i = 0; i < 400 && !(ring(c).style.transform && moving(c) !== landed); i++) step();
      expect(ring(c).style.transform).toContain('scale(');
      expect(moving(c)).toBe(!landed);
      rerender(ui('C', true));
      expect(ring(c).style.transform).toBe('');
      expect(moving(c)).toBe(false);
      for (let i = 0; i < 5; i++) step();
      expect(ring(c).style.transform).toBe('');
      expect(looks(c)).toBe('A:done B:done C:current');
      settle();
      unmount();
    }
  });

  it('an event moved above the step the dot is heading for: the dot turns to where the step is now', () => {
    const { container: c, rerender } = mount(items(['A', 'current'], ['B', 'upcoming'], ['C', 'upcoming'], ['note']));
    rerender(items(['A', 'done'], ['B', 'done'], ['C', 'current'], ['note']));
    for (let i = 0; i < 3; i++) step();
    const y = dotY(c)!;
    /* C is still the third step, and now the fourth row */
    rerender(items(['A', 'done'], ['B', 'done'], ['note'], ['C', 'current']));
    expect(dotY(c)).toBe(y);
    let end = y;
    for (let i = 0; i < 600 && frames.length && moving(c); i++) { step(); if (moving(c)) end = dotY(c)!; }
    expect(end).toBeCloseTo(markY(3), 0);
    settle();
  });

  it('a step that opens between the two while the dot travels: the dot goes to its step without a jump', () => {
    const { container: c, rerender } = mount(steps('AC', 'A'));
    /* B comes closed (its row has no height yet), on the spot where C is, and opens as the dot travels */
    tall.B = 0;
    rerender(steps('ABC', 'C'));
    expect(dotY(c)).toBe(markY(0));
    let last = dotY(c)!, worst = 0;
    for (let i = 0; i < 600 && frames.length && moving(c); i++) {
      tall.B = Math.min(ROW, tall.B + 2);
      row(c, 'B').dataset.sgMoving = '';
      step();
      if (!moving(c)) break;
      const y = dotY(c)!, markC = ROW + tall.B + MARK / 2;
      worst = Math.max(worst, Math.abs(y - last)); last = y;
      /* between the mark it left and the one it goes to, as they stand in this frame */
      expect(y).toBeGreaterThanOrEqual(markY(0) - 1e-9);
      expect(y).toBeLessThanOrEqual(markC + 1e-9);
    }
    /* on C's mark when the mark takes over, never having stepped from B's spot to C's (B's height by then) */
    expect(last).toBeCloseTo(ROW + tall.B + MARK / 2, 0);
    expect(tall.B).toBeGreaterThan(20);
    expect(worst).toBeLessThan(12);
    delete row(c, 'B').dataset.sgMoving;
    settle();
  });

  it('another step chosen while the dot is pressed onto the one it reached: it leaves from that step\'s mark', () => {
    const { container: c, rerender } = mount(steps('ABCD', 'A'));
    rerender(steps('ABCD', 'D'));
    /* until the spring is past D (the dot is held on D's mark, pressed flat) */
    const flat = () => { const m = /scale\(([\d.]+), ([\d.]+)\)/.exec(bead(c).style.transform); return !!m && +m[2] < 1; };
    for (let i = 0; i < 600 && moving(c) && !flat(); i++) step();
    expect(moving(c) && flat()).toBe(true);
    expect(dotY(c)).toBe(markY(3));
    rerender(steps('ABCD', 'B'));
    expect(dotY(c)).toBe(markY(3));
    for (let i = 0; i < 600 && frames.length && moving(c); i++) { step(); if (moving(c)) expect(dotY(c)!).toBeLessThanOrEqual(markY(3) + 1e-9); }
    settle();
    expect(looks(c)).toBe('A:done B:current C:upcoming D:upcoming');
  });
  it('two steps the dot has yet to pass change places while it travels: each is drawn by where it now stands', () => {
    const { container: c, rerender } = mount(steps('ABCD', 'A'));
    rerender(steps('ABCD', 'D'));
    /* until the dot is between the second row and the third */
    for (let i = 0; i < 600 && moving(c) && dotY(c)! < markY(1) + 4; i++) step();
    expect(dotY(c)!).toBeLessThan(markY(2) - 4);
    expect(looks(c)).toBe('A:done B:done C:upcoming D:upcoming');
    rerender(items(['A', 'done'], ['C', 'done'], ['B', 'done'], ['D', 'current']));
    /* C is the second row now, above the dot; B the third, below it */
    expect(looks(c)).toBe('A:done C:done B:upcoming D:upcoming');
    settle();
    expect(looks(c)).toBe('A:done C:done B:done D:current');
  });

  it('a step that comes closed just above the current one and is current itself: the marks change in place', () => {
    const { container: c, rerender } = mount(steps('BC', 'B'));
    /* A's row has no height yet: its mark is on the spot where B's is */
    tall.A = 0;
    rerender(steps('ABC', 'A'));
    expect(moving(c)).toBe(false);
    expect(row(c, 'A').querySelector<HTMLElement>('.sg-timeline__marker')!.style.transform).not.toMatch(/scale\(1\./);
    expect(looks(c)).toBe('A:current B:upcoming C:upcoming');
    settle();
  });
});
