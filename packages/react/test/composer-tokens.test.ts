import { describe, expect, it } from 'vitest';
import { createTokenHistory, findTrigger, followEdit, matchItems, spliceOf, tokenAt, validTokens, type ComposerToken } from '../src/composer-tokens';

const tok = (text: string, start: number, id = text): ComposerToken => ({ char: text[0]!, id, text, start, end: start + text.length });
const RULES = [{ char: '@' }, { char: '/', at: 'start' as const }];
const find = (text: string, tokens: ComposerToken[] = [], caret = text.length) => findTrigger(text, caret, RULES, tokens);

describe('findTrigger', () => {
  it('opens at the start, after a space, a line break or a bracket', () => {
    for (const t of ['@', 'a @', 'a\n@', '(@']) expect(find(t)?.query, JSON.stringify(t)).toBe('');
    expect(find('hi @김다')).toEqual({ index: 0, start: 3, end: 6, query: '김다' });
  });
  it('stays shut inside a word, an address and a path', () => {
    for (const t of ['me@home', 'a/b', 'hi /x', 'http://x']) expect(find(t), t).toBeNull();
  });
  it('opens a command only as the first character', () => expect(find('/sum')?.query).toBe('sum'));
  it('ends the query at a space', () => expect(find('@Dana Kim')).toBeNull());
  it('reads the query up to the caret', () => expect(find('@dana', [], 3)?.query).toBe('da'));
  it('does not open inside or at the end of a token, and does right after one', () => {
    expect(find('@Dana', [tok('@Dana', 0)])).toBeNull();
    expect(find('@Dana@k', [tok('@Dana', 0)])).toMatchObject({ start: 5, query: 'k' });
  });
  it('counts no characters: a long name of emoji still searches', () => expect(find('@' + '😀'.repeat(60))?.query).toHaveLength(120));
});

describe('spliceOf and followEdit', () => {
  const at = (t: ComposerToken[]) => t.map((x) => [x.text, x.start]);
  const two = [tok('@a', 0, 'A'), tok('@a', 2, 'B')];
  const caret = (n: number) => ({ start: n, end: n });
  it('knows an edit from its kind, the selection before and the caret after', () => {
    expect(spliceOf('insert', '@Dana', '@Dx', { start: 2, end: 5 }, 3)).toEqual({ start: 2, end: 5, length: 1 });
    expect(spliceOf('delete', '@Dana Kim', '@Dana ', caret(9), 6)).toEqual({ start: 6, end: 9, length: 0 });
    expect(spliceOf('delete', '@a@a', '@a', caret(0), 0)).toEqual({ start: 0, end: 2, length: 0 });
    expect(spliceOf('compose', '가 나', '가 한나', caret(2), 2)).toEqual({ start: 2, end: 2, length: 1 });
  });
  it('does not take a replacement elsewhere for an edit at the caret', () => {
    expect(spliceOf('insert', '@a@a', '@a', caret(4), 2)).toBeNull();
    expect(spliceOf('delete', '@a@a', '@a', { start: 3, end: 4 }, 2)).toBeNull();
    expect(spliceOf('insert', 'teh ', 'the ', caret(4), 4)).toBeNull();
    expect(spliceOf('delete', 'abcd', 'ab', caret(1), 2)).toBeNull();
  });
  it('tells equal names apart in a known edit, and keeps neither in an unknown one', () => {
    expect(followEdit(two, '@a@a', '@a', { start: 0, end: 2, length: 0 })).toEqual([tok('@a', 0, 'B')]);
    expect(followEdit(two, '@a@a', '@a', { start: 2, end: 4, length: 0 })).toEqual([tok('@a', 0, 'A')]);
    expect(followEdit(two, '@a@a', '@a', null)).toEqual([]);
    expect(followEdit(two, '@a@a', '@a@a', null)).toEqual([]);
  });
  it('keeps a name that stands once when a word beside it is corrected', () => {
    expect(at(followEdit([tok('@Dana', 4)], 'teh @Dana', 'the @Dana ', null))).toEqual([]);
    expect(at(followEdit([tok('@Dana', 4)], 'teh @Dana', 'the @Dana', null))).toEqual([['@Dana', 4]]);
  });
  it('drops a token whose selected part is replaced, by the same text too', () => {
    expect(followEdit([tok('@Dana', 0)], '@Dana', '@Dana', { start: 2, end: 5, length: 3 })).toEqual([]);
    expect(followEdit([tok('@Dana', 0)], '@Dana x', '@Dana y', { start: 4, end: 7, length: 3 })).toEqual([]);
  });
  it('drops a token that the next character grows into', () => {
    for (const [t, more] of [['@e', '\u0301'], ['@e', '\u200d👩'], ['@👍', '🏽'], ['@🇦', '🇧'], ['@가', '\u11a8']] as const)
      expect(followEdit([tok(t, 0)], t, t + more, { start: t.length, end: t.length, length: more.length }), t + more).toEqual([]);
  });
  it('holds for any single edit: a token stays exactly when the edit is outside it', () => {
    const text = 'aa @aa aa', t = tok('@aa', 3);
    for (let s = 0; s <= text.length; s++) for (let e = s; e <= text.length; e++) for (const put of ['', 'a', '@aa', ' ']) {
      if (s === e && !put) continue;
      const by = put.length - (e - s), after = text.slice(0, s) + put + text.slice(e), note = `${s},${e},${put}`;
      const edit = spliceOf(put ? 'insert' : 'delete', text, after, { start: s, end: e }, s + put.length);
      expect(edit, note).toEqual({ start: s, end: e, length: put.length });
      expect(followEdit([t], text, after, edit), note).toEqual(e <= t.start ? [{ ...t, start: t.start + by, end: t.end + by }] : s >= t.end ? [t] : []);
      for (const g of followEdit([t], text, after, null)) expect(after.slice(g.start, g.end)).toBe('@aa');
    }
  });
});

describe('tokens', () => {
  it('drops ranges that do not hold their text, overlap or run past the end', () =>
    expect(validTokens('@a @b', [tok('@b', 3), tok('@a', 0), tok('@a', 1), { ...tok('@b', 3), id: 'again' }, tok('@c', 9)])).toEqual([tok('@a', 0), tok('@b', 3)]));
  it('finds what a key removes whole', () => {
    const t = [tok('@a', 1)];
    expect([tokenAt(t, 3, 'Backspace'), tokenAt(t, 1, 'Delete')]).toEqual([t[0], t[0]]);
    expect([tokenAt(t, 1, 'Backspace'), tokenAt(t, 3, 'Delete'), tokenAt(t, 2, 'Delete')]).toEqual([undefined, undefined, undefined]);
  });
});

describe('createTokenHistory', () => {
  const d = (text: string, ...tokens: ComposerToken[]) => ({ text, tokens });
  const A = tok('@a', 0, 'A'), B = tok('@a', 0, 'B');
  const run = (drafts: ReturnType<typeof d>[], opts?: { drafts: number }) => {
    const h = createTokenHistory(drafts[0]!, opts);
    for (let i = 1; i < drafts.length; i++) h.edit(drafts[i - 1]!, drafts[i]!);
    return h;
  };
  it('gives tokens back through Undo and Redo, several edits at a time too', () => {
    const h = run([d(''), d('@'), d('@a ', A), d('@a x', A), d(' x')]);
    expect([h.step('@a x', -1), h.step('', -1), h.step('@a ', 1)]).toEqual([[A], [], [A]]);
  });
  it('takes a step that changes nothing as none (WebKit reports one Undo twice)', () => {
    const h = run([d(''), d('@a', A), d('@a x', A)]);
    expect([h.step('@a', -1), h.step('@a', -1), h.step('@a x', 1)]).toEqual([[A], [A], [A]]);
  });
  it('does not make hand-typed text a token, whichever came first', () =>
    expect(run([d(''), d('@a'), d('@a!'), d('@a', A), d('@a?', A)]).step('@a', -1)).toEqual([]));
  it('gives nothing back where two drafts differ in who was meant', () =>
    expect(run([d('@a', A), d(''), d('@a', B), d('')]).step('@a', -1)).toEqual([]));
  it('does not lose its place where the text it lands on stood twice', () => {
    const h = run([d('x'), d('@a', A), d('x'), d('@a', B), d('y')]);
    expect([h.step('x', -1), h.step('@a', 1)]).toEqual([[], []]);
    const C = tok('@a', 0, 'C'), X = tok('@x', 0, 'X'), g = run([d('@x', X), d('@a', B), d('@x', X), d('@a', C), d('z')]);
    expect([g.step('@x', -1), g.step('@a', 1)]).toEqual([[X], []]);
  });
  it('starts again with an edit made where its place is not known', () => {
    const h = run([d('x'), d('@a', A), d('x'), d('@a', B), d('y')]);
    h.step('x', -1); h.edit(d('x'), d('xy'));
    expect(h.step('@a', -1)).toEqual([]);
  });
  it('remembers that a dropped draft had the same text', () =>
    expect(run([d('@a', A), d('1'), d('2'), d('3'), d('@a', B), d('')], { drafts: 3 }).step('@a', -1)).toEqual([]));
  it('forgets what was undone once there is a new edit, and everything once it is lost', () => {
    const h = run([d(''), d('@a', A)]);
    h.step('', -1); h.edit(d(''), d('x'));
    expect(h.step('@a', 1)).toEqual([]);
    expect([h.step('nowhere', -1), h.step('x', 1)]).toEqual([[], []]);
  });
  it('never names a wrong person, whatever is undone (every walk over short histories)', () => {
    /* the browser's side: it lands on drafts of its own, any number at a time; it knows which */
    const kinds = [d(''), d('@a'), d('@a', A), d('@a', B)];
    for (let n = 0; n < 4 ** 5; n++) {
      const line = [0, 1, 2, 3, 4].map((k) => kinds[Math.floor(n / 4 ** k) % 4]!);
      if (line.some((x, i) => i > 0 && x === line[i - 1])) continue;
      for (let a = 0; a < 4; a++) for (let b = 0; b < 5; b++) {
        if (b === a) continue;
        const h = run(line);
        for (const [to, by] of [[a, -1], [b, b < a ? -1 : 1]] as const) for (const got of h.step(line[to]!.text, by)) expect(line[to]!.tokens, `${n} ${a} ${b}`).toEqual([got]);
      }
    }
  });
});

describe('matchItems', () => {
  const items = [{ label: '박이준' }, { label: '이서연' }, { label: 'Dana Kim', keywords: ['design'] }, { label: 'Redesign' }];
  const of = (q: string) => matchItems(items, q).map((x) => x.label);
  it('puts labels that begin with the query first, keywords last', () => {
    expect(of('이')).toEqual(['이서연', '박이준']);
    expect(of('design')).toEqual(['Redesign', 'Dana Kim']);
    expect(of('')).toHaveLength(4);
    expect(of('이'.normalize('NFD'))).toEqual(['이서연', '박이준']);
    expect(of('zz')).toEqual([]);
  });
});
