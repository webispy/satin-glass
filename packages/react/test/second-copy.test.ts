/* A second copy of the package in one page says so once (#460 L5): its tooltips, hover cards, menus and form checks
   do not see the first copy's (second-copy-bundle.test.ts: a bundle that keeps only a hook of a copy) */
import { describe, it, expect, vi } from 'vitest';

describe('a second copy of @satin-glass/react', () => {
  it('warns once, however many copies load after it', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const said = () => warn.mock.calls.filter(([m]) => String(m).includes('second copy')).length;
    vi.resetModules(); await import('../src/context').then((m) => m.createContext(0));
    expect(said()).toBe(0);
    vi.resetModules(); await import('../src/context').then((m) => m.createContext(0));
    vi.resetModules(); await import('../src/context').then((m) => m.createContext(0));
    expect(said()).toBe(1);
    warn.mockRestore();
  });
});
