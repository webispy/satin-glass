/* Tooltip's `disabled` inside a hidden Activity (#603, R-031): effects do not run there, so the close is made as the
   tooltip renders. Without it, a tooltip disabled and enabled again while hidden was open when shown again. React 19
   only (listed in react19-only.json). */
import { describe, it, expect } from 'vitest';
import { render, screen, act, fireEvent } from '@testing-library/react';
import { Activity, StrictMode } from 'react';
import { Tooltip } from '../src';

const flush = () => act(async () => {});
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

describe('Tooltip: disabled while an Activity hides it', () => {
  it('disabled and enabled again while hidden, it is closed when shown again', async () => {
    const view = (mode: 'visible' | 'hidden', disabled: boolean) => (
      <StrictMode><Activity mode={mode}><Tooltip content="hint" delay={0} disabled={disabled}><button>tip</button></Tooltip></Activity></StrictMode>
    );
    const { rerender } = render(view('visible', false));
    const b = screen.getByRole('button', { name: 'tip' });
    fireEvent.pointerEnter(b, { pointerType: 'mouse' }); await wait(20);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    rerender(view('hidden', false)); await flush();
    rerender(view('hidden', true)); await flush();
    rerender(view('hidden', false)); await flush();
    rerender(view('visible', false)); await flush(); await wait(200);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(b.hasAttribute('aria-describedby')).toBe(false);
  });
});
