/* #929: an app's own transform on a centred panel is not a drag's: it stays, and the panel comes in as it does */
import { expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { Dialog } from '../src';

it('a Dialog keeps the transform the app gave it, and fades in from nothing', async () => {
  const played: Keyframe[][] = [], was = Element.prototype.animate;
  const spy = vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element, k, o) { if (this.matches('.sg-dialog')) played.push(k as Keyframe[]); return was.call(this, k, o); });
  await act(async () => { render(<Dialog open onClose={() => {}} title="T" style={{ transform: 'translateY(-20px)' }} />); });
  expect(screen.getByRole('dialog').style.transform).toBe('translateY(-20px)');
  expect(played.some((k) => +(k[0].opacity ?? 1) === 0)).toBe(true);
  spy.mockRestore();
});
