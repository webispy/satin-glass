/* R-210: the part of a Combobox option that matches the typed text is marked on the right characters, whatever the
   label's Unicode form or case mapping */
import { describe, it, expect } from 'vitest';
import { render, fireEvent } from '@testing-library/react';
import { Combobox } from '../src';

const marked = () => Array.from(document.querySelectorAll('mark.sg-option__match')).map((m) => m.textContent);
const type = (text: string) => fireEvent.change(document.querySelector('input[role="combobox"]')!, { target: { value: text } });

describe('a Combobox option\'s match', () => {
  it('marks whole syllables of a label written in decomposed Hangul (NFD)', () => {
    const label = '서울 강남구'.normalize('NFD');
    render(<Combobox label="Place" options={[{ value: 'x', label }]} />);
    type('강남');
    /* the label is drawn composed (NFC: the same glyphs), and both syllables are marked whole */
    expect(marked()).toEqual(['강남']);
    expect(document.querySelector('.sg-option__label')!.textContent).toBe('서울 강남구');
  });
  it('marks the matching letters of a label whose lower case is longer', () => {
    render(<Combobox label="City" options={[{ value: 'x', label: 'İstanbul' }]} />);
    type('stan');
    expect(marked()).toEqual(['stan']);
  });
  it('marks what the filter matched where a letter\'s lower case depends on its place (a final Σ)', () => {
    render(<Combobox label="Name" options={[{ value: 'x', label: 'ΟΔΥΣΣΕΥΣ' }]} />);
    type('ευς');
    expect(marked()).toEqual(['ΕΥΣ']);
  });
  it('marks an ordinary match as before', () => {
    render(<Combobox label="City" options={[{ value: 'x', label: 'Seoul Station' }]} />);
    type('STAT');
    expect(marked()).toEqual(['Stat']);
  });
});
