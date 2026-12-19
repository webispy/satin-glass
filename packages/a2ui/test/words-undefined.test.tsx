/* R-199: an app word given as undefined leaves the built-in word, and its language, in place */
import { screen } from '@testing-library/react';
import { sessionWords, type A2uiWords } from '../src/words';
import { components, create, mount } from './helpers';

describe('an app word given as undefined', () => {
  const own: Partial<A2uiWords> = { close: undefined, fieldsToFix: undefined, filter: 'Search' };
  it('keeps the built-in word, a function word too', () => {
    const { words } = sessionWords('ko', own);
    expect(words.close).toBe('닫기');
    expect(words.fieldsToFix(2)).toBe('확인할 항목이 2개 있습니다.');
    expect(words.filter).toBe('Search');
  });
  it('is in the built-in word\'s language', () => {
    const { wordLang: lang } = sessionWords('fr', own);
    expect(lang('close')).toBe('en');
    expect(lang('filter')).toBe('fr');
  });
  it('reads each word once, for the word and its language', () => {
    let reads = 0;
    const { words, wordLang } = sessionWords('fr', { get close() { return reads++ ? undefined : 'Fermer'; } });
    expect([words.close, wordLang('close'), words.close, reads]).toEqual(['Fermer', 'fr', 'Fermer', 1]);
  });
  it('names a surface\'s region with the built-in word', () => {
    const { feed } = mount({ words: { surface: undefined } });
    feed(create('1.0'), components('1.0', [{ id: 'root', component: 'Text', text: 'Hi' }]));
    expect(screen.getByRole('region', { name: 'Agent content' })).toBeTruthy();
  });
});
