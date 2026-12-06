/* WeekdayPicker's names (#303): each button shows the day's narrow label, and its name starts with that label as a word
   of its own and adds the full name when it differs, so two "T"s have two names. */
import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { WeekdayPicker } from '../src';

afterEach(cleanup);
const days = () => screen.getAllByRole('button').map((b) => [b.textContent, b.getAttribute('aria-label')]);

describe('WeekdayPicker names', () => {
  it('the letters, each name the letter then the day; seven different names', () => {
    render(<WeekdayPicker aria-label="Repeat" locale="en-US" />);
    expect(days()).toEqual([['S', 'S (Sunday)'], ['M', 'M (Monday)'], ['T', 'T (Tuesday)'], ['W', 'W (Wednesday)'], ['T', 'T (Thursday)'], ['F', 'F (Friday)'], ['S', 'S (Saturday)']]);
    expect(new Set(days().map(([, n]) => n)).size).toBe(7);
  });
  it('in Korean, from Monday', () => {
    render(<WeekdayPicker aria-label="반복" locale="ko-KR" weekStartsOn={1} />);
    expect(days().slice(0, 2)).toEqual([['월', '월 (월요일)'], ['화', '화 (화요일)']]);
  });
  it('the visible label is a word of the name, at its start, in any locale', () => {
    for (const locale of ['en-GB', 'de-DE', 'fr-FR', 'ja-JP', 'ar', 'he', 'sw']) {
      render(<WeekdayPicker aria-label="r" locale={locale} />);
      for (const [label, name] of days()) expect(name === label || name!.startsWith(`${label} (`)).toBe(true);
      cleanup();
    }
  });
});
