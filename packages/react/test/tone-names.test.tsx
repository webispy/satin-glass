/* 'neutral' is the plain tone everywhere since 0.9; MenuItem, ActionSheet, ListItem and Text called it 'default'
   before. The types dropped 'default' in 0.10 (#460 L1); a JavaScript caller that still passes it gets the same
   markup as left out or 'neutral' (#395 L1) */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { List, ListItem, Menu, MenuItem, Text, ActionSheet } from '../src';

const html = (ui: React.ReactElement) => { const { container, unmount } = render(ui); const s = document.body.innerHTML; unmount(); container.remove(); return s.replace(/_(5f|3a)_r(_5f_)?[0-9a-z]+_(5f|3a)_|_r_[0-9a-z]+_|:r[0-9a-z]+:|«r[0-9a-z]+»/g, 'ID'); };
/* 'default' is no longer in the types: cast, as a JavaScript caller would pass it */
const tones = [undefined, 'neutral', 'default' as 'neutral'] as const;
const same = (make: (t: (typeof tones)[number]) => React.ReactElement) => {
  const [a, b, c] = tones.map((t) => html(make(t)));
  expect(b).toBe(a);
  expect(c).toBe(a);
  return a;
};

describe('plain tone names', () => {
  it('Text', () => {
    same((tone) => <Text tone={tone}>Hello</Text>);
    // @ts-expect-error 'default' left the type in 0.10
    render(<Text tone="default">Hello</Text>);
    expect(screen.getByText('Hello').className).not.toMatch(/sg-text--(neutral|default)/);
  });
  it('ListItem, as a row, a button and a link', () => {
    // @ts-expect-error 'default' left the type in 0.10
    expect(html(<List><ListItem title="Row" tone="default" /></List>)).not.toContain('data-tone');
    for (const extra of [{}, { onClick: () => {} }, { href: '#x' }]) {
      const s = same((tone) => <List><ListItem title="Row" tone={tone} {...extra} /></List>);
      expect(s).not.toContain('data-tone');
    }
  });
  it('MenuItem', () => {
    same((tone) => <Menu open onClose={() => {}} anchor={null} aria-label="Menu"><MenuItem tone={tone}>Item</MenuItem></Menu>);
    // @ts-expect-error 'default' left the type in 0.10
    render(<Menu open onClose={() => {}} anchor={null} aria-label="Menu"><MenuItem tone="default">Item</MenuItem></Menu>);
    expect(screen.getByRole('menuitem', { name: 'Item' }).hasAttribute('data-tone')).toBe(false);
  });
  it('ActionSheet', () => {
    same((tone) => <ActionSheet open onClose={() => {}} title="Sheet" actions={[{ label: 'Go', tone }]} />);
    // @ts-expect-error 'default' left the type in 0.10
    render(<ActionSheet open onClose={() => {}} title="Sheet" actions={[{ label: 'Go', tone: 'default' }]} />);
    expect(screen.getByRole('button', { name: 'Go' }).hasAttribute('data-tone')).toBe(false);
  });
});
