/* Type-ahead for a widget whose rows take the focus themselves (TreeView). Select and Menu keep their own buffers for
   now and move to this one later, each with its own review. The rules:
   - what is typed within 600 ms of the last key is one search; a longer pause starts a new one;
   - a search matches a row whose text starts with it, case-folded (toLocaleLowerCase), through startsWithTyped (NFC,
     and a bare Hangul consonant matching a syllable that begins with it: ㅈ finds 자료);
   - one letter, or the same letter repeated (a, aa, aaa), moves on from the current row to the next match, so pressing
     a letter again cycles through the rows that start with it; a longer search may stay on the current row ("new" →
     "new y" stays on New York);
   - the search runs on from the current row and wraps round to the first;
   - a search that finds nothing starts again from its last key alone;
   - Space while a search is active is part of it (the caller asks `active` before taking Space as a gesture);
   - the caller leaves out keys with Ctrl, Alt or Meta, and keys during IME composition. */
import { startsWithTyped } from './utils';

/** the window in which keys make one search, in ms */
export const TYPEAHEAD_MS = 600;

export type TypeAhead = {
  /** whether a search typed now would continue the last one (Space is then part of it) */
  active: (now: number) => boolean;
  /** adds `ch` to the search and finds the row to move to: an index in 0 … count − 1, or −1 when none matches.
      `from` is the current row (−1 for none); `text` gives a row's text (an empty text never matches) */
  find: (ch: string, now: number, count: number, from: number, text: (i: number) => string) => number;
  /** forgets the search */
  reset: () => void;
};

export function createTypeAhead(): TypeAhead {
  let buf = '', last = -Infinity;
  const search = (typed: string, count: number, from: number, text: (i: number) => string) => {
    const q = typed.toLocaleLowerCase();
    const chars = [...q];
    /* a repeated single letter cycles through the matches */
    const single = chars.length > 1 && chars.every((c) => c === chars[0]) ? chars[0] : q;
    const start = single.length > 1 ? Math.max(0, from) : from + 1;
    for (let n = 0; n < count; n++) {
      const i = (((start + n) % count) + count) % count;
      const t = text(i);
      if (t && startsWithTyped(t.toLocaleLowerCase(), single)) return i;
    }
    return -1;
  };
  return {
    active: (now) => buf !== '' && now - last <= TYPEAHEAD_MS,
    find(ch, now, count, from, text) {
      buf = now - last > TYPEAHEAD_MS ? ch : buf + ch;
      last = now;
      let i = search(buf, count, from, text);
      if (i < 0 && buf !== ch) { buf = ch; i = search(ch, count, from, text); }
      return i;
    },
    reset() { buf = ''; last = -Infinity; },
  };
}
