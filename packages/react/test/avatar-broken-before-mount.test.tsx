/* R-188: an Avatar whose image failed before React was there to hear it (a server-rendered page, the error before
   hydration) shows the initials once it mounts */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act } from 'react';
import { Avatar } from '../src';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });
/* an image the browser has finished with: loaded (a width) or failed (none) */
const finished = (width: number) => {
  vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
  vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(width);
};

describe('an Avatar\'s image', () => {
  it('that failed before hydration gives way to the initials', async () => {
    const el = <Avatar name="Ada Lovelace" src="/missing.png" />;
    const box = document.createElement('div');
    box.innerHTML = renderToString(el);
    document.body.appendChild(box);
    finished(0);
    let root!: Root;
    await act(async () => { root = hydrateRoot(box, el); });
    try {
      expect(box.querySelector('img')).toBeNull();
      expect(box.textContent).toBe('AL');
    } finally { act(() => root.unmount()); box.remove(); }
  });
  it('that failed before a client mount gives way too', () => {
    finished(0);
    const { container } = render(<Avatar name="Ada Lovelace" src="/missing.png" />);
    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('AL');
  });
  it('that failed is not brought back by a late answer about the one before it', async () => {
    finished(0);
    const fails: (() => void)[] = [], had = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'decode');
    Object.defineProperty(HTMLImageElement.prototype, 'decode', { configurable: true, value: () => new Promise((_, no) => { fails.push(() => no(new Error('broken'))); }) });
    try {
      const { container, rerender } = render(<Avatar name="Ada Lovelace" src="/a.png" />);
      rerender(<Avatar name="Ada Lovelace" src="/b.png" />);
      fireEvent.error(container.querySelector('img')!);
      expect(container.textContent).toBe('AL');
      await act(async () => { fails[0](); });
      expect(container.querySelector('img')).toBeNull();
    } finally { if (had) Object.defineProperty(HTMLImageElement.prototype, 'decode', had); else delete (HTMLImageElement.prototype as { decode?: unknown }).decode; }
  });
  it('that loaded, or is still loading, stays', () => {
    finished(48);
    const { container, unmount } = render(<Avatar name="Ada Lovelace" src="/me.png" />);
    expect(container.querySelector('img')).not.toBeNull();
    unmount();
    vi.restoreAllMocks();
    const loading = render(<Avatar name="Ada Lovelace" src="/me.png" />);
    expect(loading.container.querySelector('img')).not.toBeNull();
  });
});
