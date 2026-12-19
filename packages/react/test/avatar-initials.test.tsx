/* Avatar's initials by code point (R-174): an emoji or a letter beyond the BMP stays whole, where the first UTF-16
   unit was half of it and drew a replacement glyph. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { Avatar } from '../src';

afterEach(cleanup);

const initials = (name: string) => render(<Avatar name={name} />).container.querySelector('.sg-avatar')!.textContent;
const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

describe('Avatar: initials', () => {
  it('an emoji or an astral letter is whole', () => {
    expect(initials('🔥 Team')).toBe('🔥T');
    expect(initials('𝒜da Lovelace')).toBe('𝒜L');
    for (const n of ['🔥 Team', '𝒜da Lovelace', '👩‍💻 Dev']) expect(initials(n)).not.toMatch(lone);
  });
  it('plain names are as before, and the server writes the same', () => {
    expect(initials('ada lovelace')).toBe('AL');
    expect(initials('홍길동')).toBe('홍');
    expect(initials('  ')).toBe('');
    expect(renderToString(<Avatar name="🔥 Team" />)).toContain('🔥T');
  });
});
