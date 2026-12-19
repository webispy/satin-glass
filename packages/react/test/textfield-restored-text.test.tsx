/* R-189: an uncontrolled field whose text the browser put back before hydration (Back, a restored form) or filled in
   itself (autofill) shows its clear button */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup, screen } from '@testing-library/react';
import { hydrateRoot, type Root } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { act } from 'react';
import { SearchField, TextField } from '../src';

afterEach(cleanup);
const clearButton = (root: ParentNode) => root.querySelector('.sg-field__clear');

describe('an uncontrolled field with text the browser gave it', () => {
  it('restored before hydration: shows the clear button once hydrated', async () => {
    const el = <SearchField label="Search" />;
    const box = document.createElement('div');
    box.innerHTML = renderToString(el);
    document.body.appendChild(box);
    expect(clearButton(box)).toBeNull();
    box.querySelector('input')!.value = 'restored';
    let root!: Root;
    await act(async () => { root = hydrateRoot(box, el); });
    try { expect(clearButton(box)).not.toBeNull(); } finally { act(() => root.unmount()); box.remove(); }
  });
  it('autofilled with only a change event: shows the clear button', () => {
    render(<TextField label="Email" clearable />);
    const input = screen.getByRole('textbox', { name: 'Email' }) as HTMLInputElement;
    expect(clearButton(document)).toBeNull();
    act(() => { input.value = 'ada@example.com'; input.dispatchEvent(new Event('change', { bubbles: true })); });
    expect(clearButton(document)).not.toBeNull();
  });
});
