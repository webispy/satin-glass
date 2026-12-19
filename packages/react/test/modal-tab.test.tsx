/* Tab inside a modal is its content's first (#605 R-074): React hears keys at the portal, above the panel the focus trap
   listens on. */
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Dialog, Drawer, Sheet } from '../src';

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; } });
});
afterEach(() => { cleanup(); });
const tab = (shiftKey = false) => fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey });

describe.each([['Dialog', Dialog], ['Sheet', Sheet], ['Drawer', Drawer]] as const)('Tab in a %s', (_, Modal) => {
  const open = (onKeyDown: (e: React.KeyboardEvent) => void) => {
    render(<Modal open onClose={() => {}} title="t"><textarea aria-label="code" data-autofocus onKeyDown={onKeyDown} /><button>after</button></Modal>);
    expect(document.activeElement).toBe(screen.getByLabelText('code'));
  };
  it('a field that takes Tab keeps the focus', () => {
    const on = vi.fn((e: React.KeyboardEvent) => { if (e.key === 'Tab') e.preventDefault(); });
    open(on);
    tab();
    expect(on).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByLabelText('code'));
  });
  it('one that does not, or that stops the key there, leaves the step to the modal', () => {
    open((e) => e.stopPropagation());
    tab();
    expect(document.activeElement).toBe(screen.getByText('after'));
    tab(true);
    expect(document.activeElement).toBe(screen.getByLabelText('code'));
  });
  it('a control its handler mounts is the next stop', () => {
    const add = () => { const b = document.createElement('button'); b.textContent = 'new'; screen.getByLabelText('code').after(b); };
    open(add);
    act(() => { tab(); });
    expect(document.activeElement?.textContent).toBe('new');
  });
});
