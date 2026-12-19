/* What ContextMenu puts around its child (#606 R-187): nothing around an HTML element, so that a table row and a list
   item stay where HTML takes them; a wrapper around a component's element, which may not pass a ref on. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef, StrictMode, type ReactElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { ContextMenu, MenuItem } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const menu = (child: ReactElement) => <ContextMenu menu={<MenuItem>copy</MenuItem>} aria-label="actions">{child}</ContextMenu>;
const opens = async (el: Element) => { fireEvent.contextMenu(el); expect(await screen.findByRole('menu')).toBeTruthy(); };

describe('the child of a ContextMenu', () => {
  it('a table row and a list item are direct children of their table and list, and open the menu', async () => {
    const { container, unmount } = render(<table><tbody>{menu(<tr><td>a</td></tr>)}</tbody></table>);
    expect(container.querySelector('tbody')!.firstElementChild!.tagName).toBe('TR');
    await opens(screen.getByText('a'));
    unmount();
    const list = render(<ul>{menu(<li>b</li>)}</ul>);
    expect(list.container.querySelector('ul')!.firstElementChild!.tagName).toBe('LI');
    await opens(screen.getByText('b'));
  });
  it('a server-rendered table row hydrates as it is', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const ui = <table><tbody>{menu(<tr tabIndex={0}><td>a</td></tr>)}</tbody></table>;
    const host = document.createElement('div');
    document.body.append(host);
    host.innerHTML = renderToString(ui);   /* parsed as a browser parses the page */
    error.mockClear();   /* React 18 warns of layout effects on the server */
    const row = host.querySelector('tr')!;
    let root!: ReturnType<typeof hydrateRoot>;
    await act(async () => { root = hydrateRoot(host, ui); });
    expect(host.querySelector('tr')).toBe(row);
    expect(error).not.toHaveBeenCalled();
    expect(row.getAttribute('aria-keyshortcuts')).toBe('Shift+F10 ContextMenu');
    await opens(row);
    await act(async () => { root.unmount(); });
    host.remove();
  });
  it('keeps the child’s own ref, and lets go of an element that is replaced', async () => {
    const ref = createRef<HTMLElement>();
    const { rerender } = render(<StrictMode>{menu(<button ref={ref as never}>x</button>)}</StrictMode>);
    const first = screen.getByText('x');
    expect(ref.current).toBe(first);
    rerender(<StrictMode>{menu(<div ref={ref as never} tabIndex={0}>y</div>)}</StrictMode>);
    expect(ref.current).toBe(screen.getByText('y'));
    document.body.append(first);
    fireEvent.contextMenu(first);
    expect(screen.queryByRole('menu')).toBeNull();
    first.remove();
    await opens(screen.getByText('y'));
  });
  it('a component that passes no ref on still opens the menu', async () => {
    const Row = () => <div>row</div>;
    render(menu(<Row />));
    await opens(screen.getByText('row'));
  });
  it('an element in place of a component, and back', async () => {
    const Row = () => <div>row</div>;
    const { rerender } = render(menu(<Row />));
    rerender(menu(<p>plain</p>));
    await opens(screen.getByText('plain'));
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
    rerender(menu(<Row />));
    expect(screen.getByText('row').parentElement!.style.display).toBe('contents');
    await opens(screen.getByText('row'));
  });
});
