/* ScrollArea (#582): what it renders and when it is a tab stop. jsdom lays nothing out, so sizes are given; the scrollbar, the
   rim, the room it takes and the focus in a popover are in tests/e2e/spec/scroll-area.spec.mjs. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { ScrollArea } from '../src';

let tall = 0;
beforeEach(() => {
  tall = 500;
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-scroll') ? 100 : 0; });
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.classList.contains('sg-scroll') ? Math.max(100, tall) : 0; });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
const area = () => document.querySelector<HTMLElement>('.sg-scroll')!;
const frame = () => act(async () => { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); });

describe('ScrollArea', () => {
  it('options are classes and styles; the rest and the ref go to its element', () => {
    const ref = createRef<HTMLDivElement>();
    const { rerender } = render(<ScrollArea ref={ref} data-x="1" className="mine" style={{ color: 'red' }}>a</ScrollArea>);
    expect(area().className).toBe('sg-scroll mine');
    expect(ref.current).toBe(area()); expect(area().dataset.x).toBe('1');
    expect(area().style.getPropertyValue('--sg-scroll-padding')).toBe('0px');
    expect(area().style.maxHeight).toBe('');
    rerender(<ScrollArea fill scrollbar="hover" padding={16} maxHeight="40vh">a</ScrollArea>);
    expect(area().className).toBe('sg-scroll sg-scroll--hover sg-scroll--fill');
    expect(area().style.getPropertyValue('--sg-scroll-padding')).toBe('16px');
    expect(area().style.maxHeight).toBe('40vh');
  });

  it('named, it is a region; a role of the app\'s wins', () => {
    const { rerender } = render(<ScrollArea>a</ScrollArea>);
    expect(area().hasAttribute('role')).toBe(false);
    rerender(<ScrollArea aria-label="Notes">a</ScrollArea>);
    expect(screen.getByRole('region', { name: 'Notes' })).toBe(area());
    rerender(<ScrollArea aria-label="Notes" role="group">a</ScrollArea>);
    expect(area().getAttribute('role')).toBe('group');
  });

  it('is a tab stop while it scrolls, as its content comes and goes', async () => {
    tall = 80;
    const { rerender } = render(<ScrollArea><p>a</p></ScrollArea>);
    expect(area().hasAttribute('tabindex')).toBe(false);
    tall = 300; rerender(<ScrollArea><p>a</p><p>b</p></ScrollArea>); await frame();
    expect(area().tabIndex).toBe(0);
    tall = 80; rerender(<ScrollArea><p>a</p></ScrollArea>); await frame();
    expect(area().hasAttribute('tabindex')).toBe(false);
    rerender(<ScrollArea><p hidden>a</p></ScrollArea>); await frame();
    tall = 300; rerender(<ScrollArea><p>a</p></ScrollArea>); await frame();
    expect(area().tabIndex).toBe(0);
    rerender(<ScrollArea tabIndex={-1}><p>a</p></ScrollArea>); tall = 300; await frame();
    expect(area().getAttribute('tabindex')).toBe('-1');
  });

  it('on the server: no tab stop yet', () => {
    expect(renderToString(<ScrollArea aria-label="Notes" maxHeight={100}>a</ScrollArea>)).toMatch(/^<div aria-label="Notes" role="region" class="sg-scroll" style="[^"]*max-height:100px"/);
  });
});
