/* CalendarHeatmap (#591): days placed by weekday and week (leap years, both week starts), the range and what is wrong with
   it, gaps and an empty chart, the scale, month names, the keys, pointer and tap, the table, the server's markup in any
   time zone and its hydration, and the words in Korean. */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { CalendarHeatmap, type CalendarHeatmapProps } from '../src';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); cleanup(); });

/* 2026-01-01 is a Thursday */
const data = [{ date: '2026-01-01', value: 10 }, { date: '2026-01-04', value: 50 }, { date: '2026-01-10', value: null }, { date: '2026-02-01', value: 88 }];
const base: CalendarHeatmapProps = { 'aria-label': 'Runs', data };
const ui = (p: Partial<CalendarHeatmapProps> = {}, dir?: 'rtl') => <div dir={dir}><CalendarHeatmap {...base} {...p} /></div>;
const mount = (p: Partial<CalendarHeatmapProps> = {}, dir?: 'rtl') => render(ui(p, dir)).container;
const cells = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.sg-heatmap__cell')];
const at = (e: HTMLElement) => { const [r, c] = e.style.gridArea.split(' / ').map(Number); return `${r - 2},${c - 2}`; };   /* weekday's row, week */
const plot = (c: HTMLElement) => c.querySelector<HTMLElement>('.sg-heatmap__plot')!;
const live = (c: HTMLElement) => c.querySelector('[aria-live]')!.textContent;
const months = (c: HTMLElement) => [...c.querySelectorAll<HTMLElement>('.sg-heatmap__month')].map((m) => m.textContent);
const key = (c: HTMLElement, k: string, o = {}) => { fireEvent.keyDown(plot(c), { key: k, ...o }); return live(c)!.replace(/\u00a0$/, ''); };
const said = () => warn.mock.calls.map((x: unknown[]) => String(x[0]));

describe('CalendarHeatmap: the days', () => {
  it('a cell for each day of the data\'s range, by weekday and week from Sunday', () => {
    const c = mount(), all = cells(c);
    expect(all).toHaveLength(32);
    expect(at(all[0])).toBe('4,0');       /* Thursday 1 January */
    expect(at(all[3])).toBe('0,1');       /* Sunday 4 January */
    expect(at(all[31])).toBe('0,5');      /* Sunday 1 February */
    expect(all[0].style.gridArea).toBe('6 / 2');
    /* 10 … 88 on classes of 20 from 0; a day with null, or with none given, is a gap */
    expect([0, 3, 9, 1, 31].map((i) => all[i].dataset.step ?? 'gap')).toEqual(['1', '3', 'gap', 'gap', '5']);
    expect(said()).toEqual([]);
  });
  it('from Monday', () => {
    const all = cells(mount({ weekStartsOn: 1 }));
    expect([at(all[0]), at(all[3]), at(all[4])]).toEqual(['3,0', '6,0', '0,1']);
  });
  it('leap years, a year of 54 weeks, and days before 1970', () => {
    expect(cells(mount({ data: [], start: '2028-02-28', end: '2028-03-01' }))).toHaveLength(3);
    expect(cells(mount({ data: [], start: '1900-02-28', end: '1900-03-01' }))).toHaveLength(2);
    const y = cells(mount({ data: [], start: '2000-01-01', end: '2000-12-31' }));   /* a Saturday to a Sunday */
    expect([y.length, at(y[0]), at(y[365])]).toEqual([366, '6,0', '0,53']);
    expect(at(cells(mount({ data: [], start: '1969-12-31', end: '1970-01-01' }))[0])).toBe('3,0');   /* a Wednesday */
  });
  it('start and end: each on its own, and values outside are out of the scale', () => {
    const c = mount({ end: '2026-01-04' }), all = cells(c);
    expect(all).toHaveLength(4);
    expect(c.querySelector('.sg-heatmap__bounds')!.textContent).toBe('102030405060');
    expect(cells(mount({ start: '2026-01-30' }))).toHaveLength(3);
    expect(cells(mount({ data: [], start: '2026-01-30' }))).toHaveLength(1);
  });
  it('what is wrong is left out and said once', () => {
    const p = { data: [...data, { date: '2026-02-30', value: 1 }, { date: '2026-1-5', value: 2 }, { date: '0000-01-01', value: 2 }, { date: '2026-01-01', value: 70 }] };
    const r = render(ui(p));
    r.rerender(ui({ ...p, data: [...p.data] }));
    expect(cells(r.container)).toHaveLength(32);
    expect(cells(r.container)[0].dataset.step).toBe('3');   /* the later of two: 70 on 50 … 100 */
    expect(said()).toHaveLength(4);
    warn.mockClear();
    expect(cells(mount({ start: '2026-03-01', end: '2026-01-01' }))).toHaveLength(32);
    expect(cells(mount({ start: 'soon' }))).toHaveLength(32);
    expect(said()).toHaveLength(2);
  });
  it('ten years at most, the latest', () => {
    const c = mount({ data: [], start: '0001-01-01', end: '2026-12-31' });
    expect(cells(c)).toHaveLength(3660);
    expect(key(c, 'End', { ctrlKey: true })).toContain('December 31, 2026');
    expect(said()).toHaveLength(1);
  });
  it('no data: "No data" and no tab stop; a range with no value: its days, no scale', () => {
    const c = mount({ data: [] });
    expect(c.querySelector('.sg-heatmap__none')!.textContent).toBe('No data');
    expect(plot(c).hasAttribute('tabindex')).toBe(false);
    expect(plot(c).getAttribute('aria-label')).toBe('Runs: no data');
    expect(c.querySelector('table')).toBeNull();
    const g = mount({ data: [], start: '2026-01-01', end: '2026-01-31' });
    expect(cells(g).every((e) => e.hasAttribute('data-gap'))).toBe(true);
    expect(plot(g).tabIndex).toBe(0);
    expect(plot(g).getAttribute('aria-label')).toBe('Runs: no data');
    expect([!!g.querySelector('.sg-heatmap__legend'), g.querySelector('.sg-heatmap__key')!.textContent]).toEqual([false, 'No value']);
  });
  it('the key for days without a value only where there are some; no legend at all with legend={false}', () => {
    expect(mount({ data: [{ date: '2026-01-01', value: 0 }] }).querySelector('.sg-heatmap__key')).toBeNull();
    expect(mount({ legend: false }).querySelector('.sg-heatmap__legends')).toBeNull();
  });
  it('a diverging scale about its centre', () => {
    const all = cells(mount({ scale: 'diverging', center: 50 }));
    expect([0, 3, 31].map((i) => all[i].dataset.step)).toEqual(['1', '3', '5']);
  });
});

describe('CalendarHeatmap: month names', () => {
  const year = (start: string, end: string, locale?: string) => months(mount({ data: [], start, end, locale }));
  it('each month at its first week, the year with the first one and with January', () => {
    expect(year('2026-01-01', '2026-06-30')).toEqual(['Jan 2026', 'Feb', 'Mar', 'Apr', 'May', 'Jun']);
    expect(year('2025-11-01', '2026-03-31')).toEqual(['Nov 2025', 'Dec', 'Jan 2026', 'Feb', 'Mar']);
  });
  it('a first month with no room for its name goes without; the year moves to the next', () => {
    expect(year('2026-01-28', '2026-04-30')).toEqual(['Feb 2026', 'Mar', 'Apr']);
  });
  it('one day has its month and year', () => { expect(year('2026-05-13', '2026-05-13')).toEqual(['May 2026']); });
  it('no two names share a column, whatever the range starts with', () => {
    for (let d = 1; d <= 31; d++) for (const locale of ['en-US', 'ko-KR', 'fr-FR']) {
      const c = mount({ data: [], start: `2026-08-${String(d).padStart(2, '0')}`, end: '2027-08-31', locale });
      const ms = [...c.querySelectorAll<HTMLElement>('.sg-heatmap__month')].map((m) => m.style.gridColumn.match(/(\d+) \/ span (\d+)/)!.slice(1).map(Number));
      for (let i = 1; i < ms.length; i++) expect(ms[i][0]).toBeGreaterThanOrEqual(ms[i - 1][0] + ms[i - 1][1]);
      expect(months(c).join(' ')).toMatch(/26/);
      expect(months(c).join(' ')).toMatch(/27/);
      cleanup();
    }
  });
});

describe('CalendarHeatmap: the keys', () => {
  const year = { data: [], start: '2026-01-01', end: '2026-12-31' };
  it('the first arrow reads the latest day; then a day up and down, a week left and right', () => {
    const c = mount(year);
    expect(key(c, 'ArrowRight')).toBe('Thursday, December 31, 2026: No value');
    expect(key(c, 'ArrowUp')).toContain('December 30');
    expect(key(c, 'ArrowLeft')).toContain('December 23');
    expect(key(c, 'ArrowRight')).toContain('December 30');
    expect(key(c, 'ArrowRight')).toContain('December 30');   /* no such weekday later in the range */
    expect(key(c, 'ArrowDown')).toContain('December 31');
    expect(c.querySelectorAll('.sg-heatmap__cell[data-active]')).toHaveLength(1);
    expect(at(c.querySelector('.sg-heatmap__cell[data-active]')!)).toBe('4,52');
    expect(c.querySelector('.sg-heatmap__tip')!.textContent).toContain('December 31');
  });
  it('Home and End in the week and the range, months and years by page, kept in the range', () => {
    const c = mount(year);
    key(c, 'ArrowUp');
    expect(key(c, 'Home')).toContain('Sunday, December 27');
    expect(key(c, 'End')).toContain('Thursday, December 31');
    expect(key(c, 'PageUp')).toContain('November 30');
    expect(key(c, 'PageDown')).toContain('December 30');
    expect(key(c, 'PageUp', { shiftKey: true })).toContain('January 1');
    expect(key(c, 'End', { metaKey: true })).toContain('December 31');
    expect(key(c, 'Home', { ctrlKey: true })).toContain('January 1');
    expect(key(c, 'Home')).toContain('January 1');
    expect(key(c, 'Escape')).toBe('');
    expect(c.querySelector('[data-active]')).toBeNull();
  });
  it('right to left: the left arrow goes a week on', () => {
    const c = mount(year, 'rtl');
    key(c, 'ArrowUp'); key(c, 'Home', { ctrlKey: true });
    expect(key(c, 'ArrowLeft')).toContain('January 8');
    expect(key(c, 'ArrowRight')).toContain('January 1');
  });
});

describe('CalendarHeatmap: while a day is active', () => {
  const long = [{ date: '2026-01-01', value: 1 }, { date: '2026-02-28', value: 5 }];
  const on = (c: HTMLElement) => c.querySelector('.sg-heatmap__tip')?.textContent ?? null;
  it('it stays the same day when the range or the week\'s first day changes, and goes with its announcement when it leaves', () => {
    const r = render(ui({ data: long })), c = r.container;
    key(c, 'Home', { ctrlKey: true });
    for (let i = 0; i < 10; i++) key(c, 'ArrowDown');
    for (const p of [{ start: '2026-01-08' }, { start: '2026-01-08', weekStartsOn: 1 as const }]) {
      r.rerender(ui({ data: long, ...p }));
      expect(on(c)).toContain('January 11');
      expect(live(c)).toContain('January 11');
      expect(at(c.querySelector('.sg-heatmap__cell[data-active]')!)).toBe('weekStartsOn' in p ? '6,0' : '0,1');
    }
    r.rerender(ui({ data: long, start: '2026-02-01' }));
    expect([on(c), live(c)]).toEqual([null, '']);
  });
  it('a new format rewrites the texts, keeps the days\' elements and does not scroll back to it', () => {
    const into = vi.fn(); Element.prototype.scrollIntoView = into;
    const r = render(ui({ data: long, format: (v) => `${v}a` })), c = r.container;
    key(c, 'ArrowUp');
    expect(into).toHaveBeenCalledTimes(1);
    const el = cells(c)[0];
    r.rerender(ui({ data: long, format: (v) => `${v}b` }));
    expect(into).toHaveBeenCalledTimes(1);
    expect(cells(c)[0]).toBe(el);
    expect(on(c)).toContain('5b');
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });
});

describe('CalendarHeatmap: pointer', () => {
  it('a point off the days, in a table cell with coordinates of its own, is no day', () => {
    const c = render(<div data-r="0" data-c="20454">{ui()}</div>).container;
    fireEvent.pointerMove(c.querySelector('.sg-heatmap__month')!, { pointerType: 'mouse' });
    expect(c.querySelector('.sg-heatmap__tip')).toBeNull();
  });
  it('hover shows a day, saying nothing; a tap shows it and a second one hides it', () => {
    const c = mount(), first = cells(c)[0];
    fireEvent.pointerMove(first, { pointerType: 'mouse' });
    expect(c.querySelector('.sg-heatmap__tip')!.textContent).toBe('Thursday, January 1, 202610');
    expect(live(c)).toBe('');
    fireEvent.pointerLeave(plot(c), { pointerType: 'mouse' });
    expect(c.querySelector('.sg-heatmap__tip')).toBeNull();
    const tap = () => { fireEvent.pointerDown(first, { pointerType: 'touch' }); fireEvent.click(first); };
    tap(); expect(c.querySelector('.sg-heatmap__tip')).not.toBeNull();
    tap(); expect(c.querySelector('.sg-heatmap__tip')).toBeNull();
    /* a mouse on the tapped day: its details are the hover's now, and Escape anywhere puts them away */
    tap(); fireEvent.pointerMove(first, { pointerType: 'mouse' });
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(c.querySelector('.sg-heatmap__tip')).toBeNull();
  });
});

describe('CalendarHeatmap: words', () => {
  it('the table: a row a week by its first day, a column a weekday, the date and value in each day of the range', () => {
    const c = mount(), rows = [...c.querySelectorAll('tbody tr')].map((r) => [...r.children].map((x) => x.textContent));
    expect([...c.querySelectorAll('thead th')].map((x) => x.textContent)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    expect(rows).toHaveLength(6);
    expect(rows[0]).toEqual(['Week of December 28, 2025', '', '', '', '', 'Thursday, January 1, 2026: 10', 'Friday, January 2, 2026: No value', 'Saturday, January 3, 2026: No value']);
  });
  it('format and dateFormat', () => {
    const c = mount({ format: (v) => `${v} runs`, dateFormat: (d) => `<${d}>` });
    expect(key(c, 'Home', { ctrlKey: true })).toBe('<2026-01-01>: 10 runs');
  });
  it('Korean', () => {
    const c = mount({ locale: 'ko-KR' });
    expect(key(c, 'Home', { ctrlKey: true })).toBe('2026년 1월 1일 목요일: 10');
    expect(months(c)).toEqual(['2026년 1월', '2월']);
    expect(c.querySelector('tbody th')!.textContent).toBe('2025년 12월 28일부터 한 주');
  });
  it('a locale whose calendar is another writes the same days', () => { expect(key(mount({ locale: 'th-TH' }), 'Home', { ctrlKey: true })).toContain('2026'); });
});

describe('CalendarHeatmap: the server', () => {
  it('writes every day, the same in any time zone, and hydrates without a word', async () => {
    const tz = process.env.TZ, out: string[] = [];
    try { for (const z of ['UTC', 'Pacific/Kiritimati', 'America/Los_Angeles']) { process.env.TZ = z; out.push(renderToString(ui())); } } finally { if (tz === undefined) delete process.env.TZ; else process.env.TZ = tz; }
    expect(new Set(out).size).toBe(1);
    expect(out[0].match(/sg-heatmap__cell/g)).toHaveLength(32);
    const div = document.createElement('div'); div.innerHTML = out[0]; document.body.append(div);
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const root = await act(async () => hydrateRoot(div, ui()));
    expect(err.mock.calls).toEqual([]);
    err.mockRestore();
    await act(async () => root.unmount()); div.remove();
  });
});
