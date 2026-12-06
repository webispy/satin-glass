/* #33: the rows as text — tableToCSV writes what a DataTable shows; `copyable` copies the chosen or focused rows. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { DataTable, createTheme, tableToCSV, ThemeProvider, type Column } from '../src';

afterEach(cleanup);
type R = { id: string; name: string; score: number | null; at?: Date; note?: string };
const rows: R[] = [
  { id: 'a', name: 'Beta', score: 2, at: new Date(Date.UTC(2026, 0, 2)) },
  { id: 'b', name: 'alpha, "the first"', score: null, note: '=SUM(A1:A9)' },
  { id: 'c', name: 'Gamma\nline two', score: -3 },
];
const cols: Column<R>[] = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'score', header: <b>Score</b>, align: 'end', sortable: true },
  { key: 'at', header: 'When' },
  { key: 'note', header: 'Note', render: (r) => <i>{r.note}</i> },
];

describe('tableToCSV', () => {
  it('with nothing set: every column, the rows in their order, RFC 4180 quoting, CRLF, numbers and dates as data', () => {
    expect(tableToCSV(rows, cols)).toBe([
      'Name,score,When,Note',
      'Beta,2,2026-01-02T00:00:00.000Z,',
      '"alpha, ""the first""",,,',
      '"Gamma\nline two",-3,,',
    ].join('\r\n'));
  });
  it('the table\'s view: hidden columns, its sort (empty last), pinned rows first; manualSort keeps the order', () => {
    const pinned = [{ id: 'p', name: 'Median', score: 1 }];
    const opts = { hiddenColumns: ['at', 'note'], sort: { key: 'score', dir: 'desc' as const }, pinnedRows: pinned };
    expect(tableToCSV(rows, cols, opts).split('\r\n')).toEqual(['Name,score', 'Median,1', 'Beta,2', '"Gamma\nline two",-3', '"alpha, ""the first""",']);
    expect(tableToCSV(rows, cols, { ...opts, manualSort: true }).split('\r\n')).toEqual(['Name,score', 'Median,1', 'Beta,2', '"alpha, ""the first""",', '"Gamma\nline two",-3']);
    /* a sort by a hidden column is ignored, as in the table */
    expect(tableToCSV(rows, cols, { hiddenColumns: ['score'], sort: { key: 'score', dir: 'asc' } }).split('\r\n')[1]).toMatch(/^Beta,/);
  });
  it('headerText and textValue; a render without textValue writes nothing; the formula guard, and turning it off', () => {
    const c2: Column<R>[] = [
      { key: 'name', header: 'Name', headerText: '=Name' },
      { key: 'note', header: 'Note', render: (r) => r.note, textValue: (r, { locale }) => `${r.note ?? ''}|${locale}` },
      { key: 'score', header: 'Score' },
    ];
    const one = [rows[1]];
    expect(tableToCSV(one, c2, { locale: 'ko-KR' })).toBe("'=Name,Note,Score\r\n\"alpha, \"\"the first\"\"\",'=SUM(A1:A9)|ko-KR,");
    expect(tableToCSV(one, c2, { escapeFormulas: false, separator: ';', header: false, bom: true })).toBe('﻿"alpha, ""the first""";=SUM(A1:A9)|en-US;');
    /* typed negative numbers stay numbers; text that looks like one is guarded, also after spaces or full-width */
    expect(tableToCSV([{ id: 'x', name: ' -1', score: -1 }, { id: 'y', name: '＋1', score: 0 }], [cols[0], cols[1]], { header: false })).toBe("' -1,-1\r\n'＋1,0");
  });
  it('no columns: an empty string; no rows: the header alone; a record of one empty field is ""', () => {
    expect(tableToCSV(rows, [])).toBe('');
    expect(tableToCSV([], cols.slice(0, 1))).toBe('Name');
    expect(tableToCSV([{ id: 'e', name: '', score: 0 }, { id: 'f', name: 'x', score: 0 }], cols.slice(0, 1))).toBe('Name\r\n""\r\nx');
    expect(tableToCSV([{ id: 'e', name: '', score: 0 }], cols.slice(0, 1), { header: false })).toBe('""');
  });
  it('the formula guard after Unicode spaces too; text "-1" guarded, the number -1 not; unsupported values (BigInt) empty', () => {
    const c: Column<{ id: string; t: string; n: number; b: bigint }>[] = [{ key: 't', header: 'T' }, { key: 'n', header: 'N' }, { key: 'b', header: 'B' }];
    expect(tableToCSV([{ id: '1', t: '　＝1', n: -1, b: 1n }, { id: '2', t: ' -1', n: 2, b: -1n }], c, { header: false })).toBe("'　＝1,-1,\r\n' -1,2,");
  });
});

describe('DataTable copyable', () => {
  const copy = (el: Element) => {
    const data: Record<string, string> = {};
    const ev = fireEvent.copy(el, { clipboardData: { setData: (k: string, v: string) => { data[k] = v; } } });
    return { data, handled: !ev };
  };
  it('the chosen rows, in the order shown, tab-separated, no header; says how many', () => {
    render(<DataTable aria-label="T" rows={rows} columns={cols} rowKey={(r) => r.id} hiddenColumns={['at']} selectable copyable defaultSelected={['c', 'a']} />);
    const { data, handled } = copy(screen.getByRole('grid'));
    expect(handled).toBe(true);
    expect(data['text/plain']).toBe('Beta\t2\t\r\n"Gamma\nline two"\t-3\t');
    expect(screen.getByRole('status').textContent).toBe('2 rows copied');
  });
  it('none chosen: the focused row (a pinned one too); nothing focused, nothing chosen: the browser\'s own copy', () => {
    render(<ThemeProvider theme={createTheme({ locale: "ko-KR" })}><DataTable aria-label="T" rows={rows} columns={cols.slice(0, 2)} rowKey={(r) => r.id} copyable pinnedRows={[{ id: 'p', name: 'Median', score: 1 }]} /></ThemeProvider>);
    const grid = screen.getByRole('grid');
    expect(copy(grid).handled).toBe(false);
    const pinnedCell = grid.querySelector<HTMLElement>('[data-r="0"][data-c="0"]')!; pinnedCell.focus();
    expect(copy(pinnedCell).data['text/plain']).toBe('Median\t1');
    const cell = grid.querySelector<HTMLElement>('[data-r="2"][data-c="1"]')!; cell.focus();
    expect(copy(cell).data['text/plain']).toBe('"alpha, ""the first"""\t');
    expect(screen.getByRole('status').textContent).toBe('행 1개를 복사했습니다');
  });
  it('chosen rows a filter hides: the browser\'s copy, not the focused row; each copy said again', () => {
    const { rerender } = render(<DataTable aria-label="T" rows={rows} columns={cols.slice(0, 2)} rowKey={(r) => r.id} selectable copyable defaultSelected={['a']} />);
    rerender(<DataTable aria-label="T" rows={rows.slice(1)} columns={cols.slice(0, 2)} rowKey={(r) => r.id} selectable copyable defaultSelected={['a']} />);
    const cell = screen.getByRole('grid').querySelector<HTMLElement>('[data-r="0"][data-c="1"]')!; cell.focus();
    expect(copy(cell).handled).toBe(false);
    rerender(<DataTable aria-label="T" rows={rows} columns={cols.slice(0, 2)} rowKey={(r) => r.id} selectable copyable defaultSelected={['a']} />);
    copy(screen.getByRole('grid'));
    const first = screen.getByRole('status').firstElementChild;
    copy(screen.getByRole('grid'));
    expect(screen.getByRole('status').firstElementChild).not.toBe(first);
    expect(screen.getByRole('status').textContent).toBe('1 row copied');
  });
  it('an editor inside a shadow root in a cell keeps its copy', () => {
    function Shadowed() {
      return <span ref={(el) => { if (el && !el.shadowRoot) { const r = el.attachShadow({ mode: 'open' }); const i = document.createElement('input'); i.setAttribute('aria-label', 'deep'); r.append(i); } }} />;
    }
    const withShadow: Column<R>[] = [cols[0], { key: 'x', header: 'X', render: () => <Shadowed /> }];
    render(<DataTable aria-label="T" rows={rows} columns={withShadow} rowKey={(r) => r.id} copyable />);
    const host = screen.getByRole('grid').querySelector('[data-r="0"] span')!;
    const input = host.shadowRoot!.querySelector('input')!;
    input.focus();
    const data: Record<string, string> = {};
    const ev = new Event('copy', { bubbles: true, composed: true, cancelable: true }) as Event & { clipboardData: unknown };
    ev.clipboardData = { setData: (k: string, v: string) => { data[k] = v; } };
    input.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false); expect(data['text/plain']).toBeUndefined();
  });
  it('off by default; a field being edited keeps its own copy; labels.copied', () => {
    const { rerender } = render(<DataTable aria-label="T" rows={rows} columns={cols} hiddenColumns={['at']} rowKey={(r) => r.id} selectable defaultSelected={['a']} />);
    expect(copy(screen.getByRole('grid')).handled).toBe(false);
    const withField: Column<R>[] = [...cols.slice(0, 1), { key: 'edit', header: 'Edit', render: () => <input aria-label="edit" /> }];
    rerender(<DataTable aria-label="T" rows={rows} columns={withField} rowKey={(r) => r.id} selectable copyable defaultSelected={['a']} labels={{ copied: (n) => `${n} copied` }} />);
    expect(copy(screen.getAllByRole('textbox', { name: 'edit' })[0]).handled).toBe(false);
    copy(screen.getByRole('grid'));
    expect(screen.getByRole('status').textContent).toBe('1 copied');
  });
});
