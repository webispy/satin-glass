import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { createRef } from 'react';
import { mergeRefs } from '../src/utils';
import { Glass, NumberField } from '../src';

/* the same under React 18 and 19: React 19 runs the merged ref's cleanup, React 18 calls it with null */
describe('mergeRefs', () => {
  it('runs a ref’s own cleanup, and calls a ref without one with null', () => {
    const cleanup = vi.fn();
    const withCleanup = vi.fn(() => cleanup);
    const plain = vi.fn();
    const obj = createRef<HTMLDivElement>();
    const { unmount, container } = render(<div ref={mergeRefs<HTMLDivElement>(withCleanup, plain, obj, undefined)} />);
    const el = container.firstElementChild;
    expect(withCleanup.mock.calls).toEqual([[el]]);
    expect(plain.mock.calls).toEqual([[el]]);
    expect(obj.current).toBe(el);
    unmount();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(withCleanup.mock.calls).toEqual([[el]]);
    expect(plain.mock.calls).toEqual([[el], [null]]);
    expect(obj.current).toBeNull();
  });

  it('cleans up the old node when the element changes', () => {
    const seen: string[] = [];
    const ref = (n: HTMLElement | null) => { if (!n) return; seen.push(`+${n.tagName}`); return () => { seen.push(`-${n.tagName}`); }; };
    const merged = mergeRefs<HTMLElement>(ref);
    const { rerender, unmount } = render(<div ref={merged} />);
    rerender(<span ref={merged} />);
    unmount();
    expect(seen).toEqual(['+DIV', '-DIV', '+SPAN', '-SPAN']);
  });

  it('runs every cleanup when one throws, then throws its error', () => {
    const boom = new Error('boom');
    const obj = createRef<HTMLDivElement>();
    const after = vi.fn();
    const merged = mergeRefs<HTMLDivElement>(() => () => { throw boom; }, obj, (n) => { if (n) return after; });
    const el = document.createElement('div');
    const cleanup = merged(el) ?? (() => merged(null));
    expect(obj.current).toBe(el);
    expect(() => cleanup()).toThrow(boom);
    expect(obj.current).toBeNull();
    expect(after).toHaveBeenCalledTimes(1);
  });

  it('passes an app’s ref cleanup through a component', () => {
    const cleanups = { glass: vi.fn(), number: vi.fn() };
    const calls: unknown[] = [];
    const glassRef = (n: HTMLElement | null) => { calls.push(n); return cleanups.glass; };
    const numberRef = (n: HTMLInputElement | null) => { calls.push(n); return cleanups.number; };
    const { unmount } = render(<><Glass ref={glassRef}>x</Glass><NumberField label="Count" ref={numberRef} /></>);
    /* a component that re-renders after mounting merges a new callback, which cleans up and attaches again: every
       attach is cleaned up once */
    const attached = calls.length;
    unmount();
    expect(cleanups.glass.mock.calls.length + cleanups.number.mock.calls.length).toBe(attached);
    expect(cleanups.glass).toHaveBeenCalled();
    expect(cleanups.number).toHaveBeenCalled();
    expect(calls).not.toContain(null);
  });
});
