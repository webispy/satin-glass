/* Under reduced motion a key puts the wheel on its row at once, and the app hears of the value once (#603 R-170). */
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider, Wheel, createTheme } from '../src';

afterEach(cleanup);
it.each([true, false])('one key, one onChange (reduced motion: %s)', (reduceMotion) => {
  const on = vi.fn();
  render(<ThemeProvider theme={createTheme({ reduceMotion })}><Wheel aria-label="w" options={[0, 1, 2].map((v) => ({ value: v, label: `r${v}` }))} defaultValue={0} onChange={on} /></ThemeProvider>);
  fireEvent.keyDown(screen.getByRole('spinbutton'), { key: 'End' });
  expect(on.mock.calls.length).toBe(1);
});
