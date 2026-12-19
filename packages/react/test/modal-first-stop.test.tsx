/* Where the focus goes as a modal opens on an embedded page (#605 R-075): keys pressed in it, Escape among them, never
   reach the modal, so the first stop after it has the focus; Tab goes to the page. */
import { afterEach, beforeAll, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Dialog, Drawer } from '../src';

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', { configurable: true, get(this: HTMLElement) { return this.isConnected ? this.parentElement : null; } });
});
afterEach(() => { cleanup(); });

it.each([['Dialog', Dialog], ['Drawer', Drawer]] as const)('a %s that starts with an embedded page opens on the control after it', (_, Modal) => {
  render(<Modal open onClose={() => {}} title="t"><iframe title="video" /><button>after</button></Modal>);
  expect(document.activeElement).toBe(screen.getByText('after'));
  fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey: true });
  expect(document.activeElement).toBe(screen.getByTitle('video'));
});
