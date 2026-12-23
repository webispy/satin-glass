/* The panel slides in from the side the selection moved towards: right to left, a later tab is to the left. */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Tabs } from '../src';

afterEach(() => vi.restoreAllMocks());

it.each([['ltr', 12, -12], ['rtl', -12, 12]] as const)('%s: a later tab enters at %i px, an earlier one at %i px', async (dir, later, earlier) => {
  render(<div dir={dir} style={{ direction: dir }}><Tabs aria-label="T" items={['a', 'b', 'c'].map((v) => ({ value: v, label: v, content: `panel ${v}` }))} /></div>);
  const anim = vi.spyOn(Element.prototype, 'animate');
  const slides = () => anim.mock.calls.map(([k]) => (k as Keyframe[])?.[0]?.transform).filter((t) => /^translateX\(-?12px\)$/.test(String(t)));
  await act(async () => { fireEvent.click(screen.getByRole('tab', { name: 'c' })); });
  expect(slides()).toEqual([`translateX(${later}px)`]);
  anim.mockClear();
  await act(async () => { fireEvent.click(screen.getByRole('tab', { name: 'b' })); });
  expect(slides()).toEqual([`translateX(${earlier}px)`]);
});
