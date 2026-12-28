/* RibbonChart (#575): its cards, the choice, the keyboard and what is read. jsdom lays nothing out; the ribbons' drawing is
   ribbonchart-layout.test.ts and e2e ribbonchart. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { useState } from 'react';
import { Portal, RibbonChart, RibbonHeader, RibbonRow, ThemeProvider, createTheme, type RibbonChartProps } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const lanes = [{ id: 'a', label: 'Main' }, { id: 'b', label: 'Stays' }], columns = [{ id: '1', label: '0 s' }, { id: '2', label: '4 s' }, { id: '3' }];
const items = [['a1', 'Read'], ['b2', 'Search'], ['b3', 'Pick'], ['a3', 'Write']].map(([id, label]) => ({ id, laneId: id[0], columnId: id[1], label }));
const ribbons = [{ id: 'r', from: { itemId: 'a1', rowId: 'out' }, to: { itemId: 'a3', rowId: 'in' }, label: 'The answer', badge: { title: '16 s' } }];
const row = vi.fn();
const chart = (p: Partial<RibbonChartProps<(typeof items)[number]>> = {}) => (
  <RibbonChart aria-label="Plan" lanes={lanes} columns={columns} items={items} ribbons={ribbons}
    renderItem={(x) => <><RibbonHeader>{x.label}</RibbonHeader><RibbonRow rowId="in">in {x.id}</RibbonRow><RibbonRow rowId="out" tone="returned" onClick={row}>out {x.id}</RibbonRow></>} {...p} />
);
const card = (name: string) => screen.getByRole('group', { name });
const at = () => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent;
const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k });

describe('with nothing set', () => {
  it('shows each item\'s label and description, and chooses nothing', () => {
    const on = vi.fn();
    render(<RibbonChart aria-label="Plan" lanes={lanes} columns={columns} items={[{ ...items[0], description: 'the request' }]} onSelectedChange={on} />);
    expect(card('Read').textContent).toContain('the request');
    fireEvent.click(card('Read')); card('Read').focus(); key('Enter');
    expect(on).not.toHaveBeenCalled(); expect(card('Read').getAttribute('aria-current')).toBeNull();
  });
  it('reads every line of a badge, with the cards and in the table', () => {
    render(chart({ ribbons: [{ ...ribbons[0], badge: { title: '16 s', description: ['Search', '', 'Map'], short: '16' } }], detail: 'compact' }));
    expect(screen.getByRole('rowheader', { name: 'The answer (16 s, Search, Map)' })).toBeTruthy();
    for (const name of ['Read', 'Write']) expect(document.getElementById(card(name).getAttribute('aria-describedby')!.split(' ')[0])?.textContent).toContain('The answer (16 s, Search, Map)');
  });
  it('is drawn on the server with its cards and table, without the ribbons, which need their places', () => {
    const html = renderToString(chart());
    expect(html).toContain('aria-label="Write"'); expect(html).toContain('The answer'); expect(html).not.toContain('<svg');
  });
});

describe('the choice', () => {
  it('a press, Enter or Space chooses; a second press keeps it', () => {
    const on = vi.fn(); render(chart({ selectable: true, onSelectedChange: on }));
    fireEvent.click(card('Search')); fireEvent.click(card('Search'));
    expect(on.mock.calls).toEqual([['b2', items[1]]]); expect(card('Search').getAttribute('aria-current')).toBe('true');
    card('Pick').focus(); key('Enter'); expect(on).toHaveBeenLastCalledWith('b3', items[2]);
    card('Write').focus(); key(' '); expect(on).toHaveBeenLastCalledWith('a3', items[3]); expect(on).toHaveBeenCalledTimes(3);
  });
  it('a row\'s press is its own', () => {
    const on = vi.fn(); render(chart({ selectable: true, onSelectedChange: on }));
    fireEvent.click(screen.getByText('out b2')); expect(row).toHaveBeenCalled(); expect(on).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('in b2')); expect(on).toHaveBeenCalledOnce();
  });
  it('nor is a press on a control of the app\'s in the card, or in what the card opened elsewhere, one on the card', () => {
    const on = vi.fn();
    render(chart({ selectable: true, onSelectedChange: on, renderItem: (x) => <><div role="slider" tabIndex={0} aria-valuenow={1}>slide {x.id}</div><div contentEditable suppressContentEditableWarning>edit {x.id}</div><Portal><span>away {x.id}</span></Portal><i>plain {x.id}</i></> }));
    for (const t of ['slide b2', 'edit b2', 'away b2']) fireEvent.click(screen.getByText(t));
    expect(on).not.toHaveBeenCalled(); fireEvent.click(screen.getByText('plain b2')); expect(on).toHaveBeenCalledOnce();
  });
  it('controlled, it is the app\'s, shown without selectable too; one that is not there reads as none', () => {
    const { rerender } = render(chart({ selected: 'b3' })); expect(card('Pick').getAttribute('aria-current')).toBe('true');
    rerender(chart({ selected: 'gone' })); expect(document.querySelector('[aria-current]')).toBeNull();
  });
});

describe('the keyboard', () => {
  it('one stop; left and right along the lane, up and down to the nearest card of the next, Home and End', () => {
    render(chart());
    const stops = () => screen.getAllByRole('group').filter((x) => x.tabIndex === 0).map((x) => x.getAttribute('aria-label'));
    expect(stops()).toEqual(['Read']);
    card('Read').focus(); key('ArrowRight'); expect(at()).toBe('Write'); expect(stops()).toEqual(['Write']);
    key('ArrowDown'); expect(at()).toBe('Pick'); key('ArrowLeft'); expect(at()).toBe('Search'); key('ArrowLeft'); expect(at()).toBe('Search');
    key('ArrowUp'); expect(at()).toBe('Read'); key('End'); expect(at()).toBe('Pick'); key('Home'); expect(at()).toBe('Read');
  });
  it('the rows that can be pressed are stops only in the card that has the stop, and keep their own keys', () => {
    render(chart({ selectable: true }));
    expect(screen.getByText('out a1').tabIndex).toBe(0); expect(screen.getByText('out b2').tabIndex).toBe(-1);
    screen.getByText('out a1').focus(); key('ArrowRight'); expect(at()).toBe('out a1'); key('Enter'); expect(document.querySelector('[aria-current]')).toBeNull();
  });
  it('a focused card taken out passes the focus to the nearest one left', () => {
    let drop = () => {};
    const App = () => { const [xs, set] = useState(items); drop = () => set(items.filter((x) => x.id !== 'b2')); return chart({ items: xs }); };
    render(<App />); card('Search').focus();
    act(drop);
    expect(at()).toBe('Write');
  });
  it('a focused card moved to another column keeps the focus, and a row that can no longer be pressed gives it to its card', () => {
    const { rerender } = render(chart()); card('Search').focus();
    rerender(chart({ items: items.map((x) => (x.id === 'b2' ? { ...x, columnId: '1' } : x)) })); expect(at()).toBe('Search');
    screen.getByText('out b2').focus(); rerender(chart({ renderItem: (x) => <RibbonRow rowId="out">out {x.id}</RibbonRow> })); expect(at()).toBe('Search');
  });
});

describe('what is read', () => {
  it('a card with its lane, its column and its ribbons; the table with every ribbon, those not drawn marked', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(chart({ ribbons: [...ribbons, { id: 'x', from: { itemId: 'a3' }, to: { itemId: 'a1' }, label: 'Back' }] }));
    const about = (n: string) => document.getElementById(card(n).getAttribute('aria-describedby')!.split(' ')[0])!.textContent;
    expect(about('Read')).toBe('Main. 0 s. to Write: The answer (16 s)'); expect(about('Write')).toBe('Main. from Read: The answer (16 s)');
    const rows = within(screen.getByRole('table')).getAllByRole('row').slice(1).map((r) => r.textContent);
    expect(rows).toEqual(['ReadWriteThe answer (16 s)', 'WriteReadBackNot drawn']);
    expect(console.warn).toHaveBeenCalledOnce();
  });
  it('in Korean from the theme, and says so when there is nothing to draw', () => {
    render(<ThemeProvider theme={createTheme({ locale: 'ko-KR' })}>{chart({ items: [], ribbons: [] })}</ThemeProvider>);
    expect(screen.getByRole('figure', { name: 'Plan: 데이터 없음' })).toBeTruthy();
  });
});

it('compact: a row is a bar without its contents, except a returned one and one that can be pressed', () => {
  render(chart({ detail: 'compact', renderItem: (x) => <><RibbonRow rowId="in">in {x.id}</RibbonRow><RibbonRow rowId="out" tone="returned">out {x.id}</RibbonRow><RibbonRow rowId="go" onClick={() => {}}>go {x.id}</RibbonRow></> }));
  expect(screen.queryByText('in a1')).toBeNull(); expect(screen.getByText('out a1').tagName).toBe('DIV'); expect(screen.getByText('go a1').tagName).toBe('BUTTON');
});

it('scrollTo: to a card, again with another key, and nowhere for one that is not there', () => {
  const to = vi.fn(function (this: Element) { return this.getAttribute('aria-label'); }); Element.prototype.scrollIntoView = to as never;
  const { rerender } = render(chart({ scrollTo: { itemId: 'b3', key: 1 } })); rerender(chart({ scrollTo: { itemId: 'b3', key: 1 } })); rerender(chart({ scrollTo: { itemId: 'b3', key: 2 } })); rerender(chart({ scrollTo: { itemId: 'gone' } }));
  expect(to.mock.results.map((r) => r.value)).toEqual(['Pick', 'Pick']);
  /* one that is not there yet, once it is; and not again with the next render */
  rerender(chart({ items: [...items, { id: 'gone', laneId: 'a', columnId: '2', label: 'Late' }], scrollTo: { itemId: 'gone' } })); rerender(chart({ items: [...items, { id: 'gone', laneId: 'a', columnId: '2', label: 'Late' }], scrollTo: { itemId: 'gone' } }));
  expect(to.mock.results.map((r) => r.value)).toEqual(['Pick', 'Pick', 'Late']);
  /* a request that was not met in between does not stand in the way of the one before it */
  rerender(chart({ scrollTo: { itemId: 'nobody' } })); rerender(chart({ scrollTo: { itemId: 'b3', key: 2 } }));
  expect(to.mock.results.at(-1)!.value).toBe('Pick'); expect(to).toHaveBeenCalledTimes(4); delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

it('its scrollbar is not read, is no stop of the keyboard\'s, and is there only while something overflows', () => {
  const w = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(300), all = vi.spyOn(Element.prototype, 'scrollWidth', 'get').mockReturnValue(900);
  const { container, rerender } = render(chart()), bar = () => container.querySelector<HTMLElement>('.sg-ribbonchart__bar');
  expect(bar()!.getAttribute('aria-hidden')).toBe('true'); expect(bar()!.tabIndex).toBe(-1);
  const s = container.querySelector('.sg-ribbonchart__scroller')!;
  s.scrollLeft = 120; fireEvent.scroll(s); expect(bar()!.scrollLeft).toBe(120); fireEvent.scroll(bar()!);
  bar()!.scrollLeft = 40; fireEvent.scroll(bar()!); expect(s.scrollLeft).toBe(40);
  all.mockReturnValue(300); rerender(chart({ detail: 'compact' })); expect(bar()).toBeNull(); w.mockRestore();
});

it('RibbonRow and RibbonHeader stand on their own', () => { render(<><RibbonHeader>h</RibbonHeader><RibbonRow rowId="x" id="mine" onClick={() => {}}>r</RibbonRow></>); expect(screen.getByRole('button', { name: 'r' }).id).toBe('mine'); });
