/* #600: what a cell with no `render` shows (dates, true and false). */
import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';
import { DataTable, tableToCSV, type Column } from '../src';
import { shownValue } from '../src/table-text';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('DataTable: a field shown with no render', () => {
  type R = { id: string; when?: Date; on?: boolean };
  const cols: Column<R>[] = [{ key: 'id', header: 'Id' }, { key: 'when', header: 'When', sortable: true }, { key: 'on', header: 'On' }];
  const cells = (c: HTMLElement, i: number) => [...c.querySelectorAll('tbody:last-of-type tr')].map((tr) => tr.children[i].textContent);

  it('a date: written as the locale writes it, the time too unless it is midnight, and nothing thrown', () => {
    const day = new Date(2024, 0, 5), at = new Date(2024, 0, 8, 14, 30);
    const rows: R[] = [{ id: 'a', when: day }, { id: 'b', when: at }, { id: 'c', when: new Date(NaN) }];
    const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} locale="ko-KR" />);
    expect(cells(container, 1)).toEqual([
      new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium' }).format(day),
      new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }).format(at),
      '–없음',
    ]);
  });
  it('dates still sort by time, and CSV still writes ISO 8601', () => {
    const rows: R[] = [{ id: 'a', when: new Date(2024, 0, 8) }, { id: 'b', when: new Date(2024, 0, 5) }];
    const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} defaultSort={{ key: 'when', dir: 'asc' }} />);
    expect(cells(container, 0)).toEqual(['b', 'a']);
    expect(tableToCSV(rows, cols.slice(1, 2), { header: false })).toBe(`${rows[0].when!.toISOString()}\r\n${rows[1].when!.toISOString()}`);
  });
  it('true and false: shown as copying and CSV write them; a missing one is empty', () => {
    const rows: R[] = [{ id: 'a', on: true }, { id: 'b', on: false }, { id: 'c' }];
    const { container } = render(<DataTable<R> aria-label="t" rows={rows} rowKey={(r) => r.id} columns={cols} locale="en-US" />);
    expect(cells(container, 2)).toEqual(['true', 'false', '–None']);
    expect(tableToCSV(rows, cols.slice(2), { header: false })).toBe('true\r\nfalse\r\n""');
  });
  it('on the server, a date is left out until the page is hydrated (the zones may differ); then it is written', async () => {
    const day = new Date(2024, 0, 5);
    const el = <DataTable<R> aria-label="t" rows={[{ id: 'a', when: day }]} rowKey={(r) => r.id} columns={cols} locale="en-US" />;
    const html = renderToString(el);
    const host = document.createElement('div');
    host.innerHTML = html;
    document.body.appendChild(host);
    expect(cells(host, 1)).toEqual(['']);
    const errors: unknown[] = [];
    let root: ReturnType<typeof hydrateRoot> | undefined;
    await act(async () => { root = hydrateRoot(host, el, { onRecoverableError: (e) => errors.push(e) }); });
    expect(errors).toEqual([]);
    expect(cells(host, 1)).toEqual([new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(day)]);
    await act(async () => { root!.unmount(); });
    host.remove();
  });
  it('a column with render or meter does not read the field', () => {
    const row = { id: 'a', get a(): number { throw new Error('read'); }, get b(): number { throw new Error('read'); } };
    expect(() => render(<DataTable<typeof row> aria-label="t" rows={[row]} rowKey={(r) => r.id}
      columns={[{ key: 'id', header: 'Id' }, { key: 'a', header: 'A', render: () => 'kept' }, { key: 'b', header: 'B', meter: { value: () => 1, format: () => '1' } }]} />)).not.toThrow();
  });
  it('the formatters are kept per locale and time zone: a zone met later is not written in an earlier one', () => {
    const at = new Date(Date.UTC(2026, 11, 16, 20, 0, 30));   /* 12:00:30 in Los Angeles, 05:00:30 on the 17th in Seoul */
    const la = shownValue(at, 'en-US', 'America/Los_Angeles'), seoul = shownValue(at, 'en-US', 'Asia/Seoul');
    expect(la).toBe(new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Los_Angeles' }).format(at));
    expect(seoul).toBe(new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(at));
    expect(String(la)).toContain('Dec 16');
    expect(String(seoul)).toContain('Dec 17');
  });
  it('a summary row: a date and false are shown there too', () => {
    const pin: R = { id: 'p', when: new Date(2024, 0, 5), on: false };
    const { container } = render(<DataTable<R> aria-label="t" rows={[]} pinnedRows={[pin]} rowKey={(r) => r.id} columns={cols} locale="en-US" />);
    const tds = [...container.querySelectorAll('.sg-table__pinned tr')[0].children].map((x) => x.textContent);
    expect(tds).toEqual(['p', new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(pin.when!), 'false']);
  });
});
