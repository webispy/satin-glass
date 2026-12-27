/* The Composer's tokens (#23): what was picked from a trigger's list, kept as ranges of the draft's plain text. No
   DOM here: the rules for when a list opens, how ranges follow an edit, what a key removes whole and what Undo gives
   back. Offsets are UTF-16, as the textarea's own. */

/** an item picked from a trigger's list, as it stands in the draft */
export type ComposerToken = {
  /** the character that opened the list */
  char: string;
  /** the picked item's id */
  id: string;
  /** the token's text in the draft, with its character and without the space after it */
  text: string;
  /** where it starts in the draft (UTF-16, as `selectionStart`) */
  start: number;
  /** where it ends, exclusive */
  end: number;
};
export type TriggerRule = { char: string; at?: 'word' | 'start' | undefined };
export type TriggerMatch = { index: number; start: number; end: number; query: string };

const norm = (s: string) => s.normalize('NFC').toLocaleLowerCase();

/** the tokens that lie in the text as they say, in order and apart from each other */
export function validTokens(text: string, tokens: readonly ComposerToken[]): ComposerToken[] {
  let at = 0;
  return [...tokens].sort((a, b) => a.start - b.start).filter((t) => {
    if (!(t.start >= at && t.end > t.start && t.end <= text.length) || text.slice(t.start, t.end) !== t.text) return false;
    at = t.end;
    return true;
  });
}

/** whether a rule's character opens its list where it stands */
export const opensAt = (text: string, s: number, { at = 'word' }: TriggerRule, tokens: readonly ComposerToken[]) =>
  (at === 'start' ? s === 0 : s === 0 || /[\s([{]/.test(text[s - 1]!) || tokens.some((t) => t.end === s));

/** the trigger whose query the caret stands at the end of */
export function findTrigger(text: string, caret: number, rules: readonly TriggerRule[], tokens: readonly ComposerToken[]): TriggerMatch | null {
  /* the nearest character that opens a list, back to the start of the word */
  for (let s = caret - 1; s >= 0 && !/\s/.test(text[s]!); s--) {
    const index = rules.findIndex((r) => text.startsWith(r.char, s));
    if (index < 0) continue;
    const from = s + rules[index]!.char.length;
    if (from > caret) continue;
    if (!opensAt(text, s, rules[index]!, tokens)) continue;
    if (tokens.some((t) => s < t.end && caret > t.start)) return null;
    return { index, start: s, end: caret, query: text.slice(from, caret) };
  }
  return null;
}

/** one edit of a text: what was in [start, end) became `length` units */
export type Splice = { start: number; end: number; length: number };
/** how an input event's edit relates to the selection before it: what is typed or pasted replaces it ('insert'), a
    deletion takes it, or, from a bare caret, text on either side ('delete'), a composition rewrites what it began on,
    wherever its caret is ('compose') */
export type EditKind = 'insert' | 'delete' | 'compose';

/** the edit, where the two texts and the carets bear out what its kind says; null where they do not (a correction of
    a word the caret was not on, say): then nobody knows which part was replaced */
export function spliceOf(kind: EditKind, before: string, after: string, from: { start: number; end: number }, caret: number): Splice | null {
  let { start, end } = from;
  if (kind === 'delete' && start === end) {
    start = caret; end = caret + before.length - after.length;
    if (from.start < start || from.start > end) return null;
  }
  const length = after.length - before.length + end - start;
  if (length < 0 || (kind === 'delete' ? length > 0 || caret !== start : kind === 'insert' && caret !== start + length)) return null;
  return before.slice(0, start) === after.slice(0, start) && before.slice(end) === after.slice(start + length) ? { start, end, length } : null;
}

const once = (text: string, part: string) => { const i = text.indexOf(part); return i >= 0 && text.indexOf(part, i + 1) < 0; };

/** the tokens after an edit: those before it stay, those after it move, and one it reaches into is plain text. Equal
    names can be different people, so where the edit is not known (null) only a token whose text stands once in both
    texts, apart from where they differ, is kept */
export function followEdit(tokens: readonly ComposerToken[], before: string, after: string, edit: Splice | null): ComposerToken[] {
  if (!tokens.length) return [];
  let at = edit, held = tokens;
  if (!at) {
    const most = Math.min(before.length, after.length);
    let head = 0, tail = 0;
    while (head < most && before[head] === after[head]) head++;
    while (tail < most - head && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
    at = { start: head, end: before.length - tail, length: after.length - tail - head };
    held = tokens.filter((t) => once(before, t.text) && once(after, t.text));
  }
  const { start, end } = at, by = at.length - (end - start);
  return held.flatMap((t) => (t.end <= start ? [t] : t.start >= end ? [{ ...t, start: t.start + by, end: t.end + by }] : []))
    /* an accent, a joiner, a second flag letter or a Hangul final typed against the end makes one character with the
       token's last */
    .filter((t) => !/^[\p{M}\p{Emoji_Modifier}\p{Regional_Indicator}\u200d\u1160-\u11ff]/u.test(after.slice(t.end, t.end + 2)));
}

/** the token that Backspace (just after it) or Delete (just before it) removes whole */
export const tokenAt = (tokens: readonly ComposerToken[], caret: number, key: 'Backspace' | 'Delete') =>
  tokens.find((t) => (key === 'Backspace' ? t.end : t.start) === caret);

type Draft = { text: string; tokens: readonly ComposerToken[] };
const same = (a: Draft, b: Draft) => a.text === b.text && a.tokens.length === b.tokens.length
  && a.tokens.every((t, i) => t.id === b.tokens[i]!.id && t.char === b.tokens[i]!.char && t.start === b.tokens[i]!.start && t.end === b.tokens[i]!.end);
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = (h * 33 + s.charCodeAt(i)) | 0; return h; };

/** The drafts in the order the edits made them. Undo and Redo give back text only, one or several edits at a time, so
    the same text can be more than one of them: all it can be are kept, and the tokens come back when they all held the
    same ones. Otherwise, or where it may be a draft no longer kept (known by a hash), none do: a wrong person is worse
    than plain text */
export function createTokenHistory(first: Draft, { drafts = 200, size = 500_000 } = {}) {
  let line = [first], at = [0];
  const dropped = new Set<number>();
  const drop = (n: number) => { for (const d of line.splice(0, n)) dropped.add(hash(d.text)); };
  const restart = (d: Draft) => { drop(line.length); line = [d]; at = [0]; };
  return {
    /** an edit: what was undone before it cannot be redone. `from` is the draft it was made in */
    edit(from: Draft, next: Draft) {
      if (at.length > 1 || !same(line[at[0]!]!, from)) restart(from);
      line = [...line.slice(0, at[0]! + 1), next];
      let held = line.reduce((n, d) => n + d.text.length, 0), n = 0;
      while (n < line.length - 1 && (line.length - n > drafts || held > size)) held -= line[n++]!.text.length;
      if (n) drop(n);
      at = [line.length - 1];
    },
    /** Undo (-1) or Redo (1) left this text: its tokens, or none where that is not certain */
    step(text: string, by: -1 | 1): readonly ComposerToken[] {
      /* the text there already was: WebKit reports one Undo twice, the second time with nothing changed; or it did move,
         to a draft with the same text */
      const stay = text === line[at[0]!]!.text;
      const to = line.flatMap((d, i) => (d.text === text && ((stay && at.includes(i)) || at.some((p) => (by < 0 ? i < p : i > p))) ? [i] : []));
      if (!to.length || (by < 0 && dropped.has(hash(text)))) restart({ text, tokens: [] }); else at = to;
      const held = line[at[0]!]!;
      return at.every((i) => same(line[i]!, held)) ? held.tokens : [];
    },
  };
}

/** the items that match a query: the Combobox's rule (the text appears in it, ignoring case) on the label, then the
    keywords; labels that begin with the query come first */
export function matchItems<T extends { label: string; keywords?: readonly string[] | undefined }>(items: readonly T[], query: string): T[] {
  const q = norm(query);
  if (!q) return [...items];
  const rank = (x: T) => { const l = norm(x.label); return l.startsWith(q) ? 0 : l.includes(q) ? 1 : x.keywords?.some((k) => norm(k).includes(q)) ? 2 : 3; };
  return items.map((x) => [x, rank(x)] as const).filter(([, r]) => r < 3).sort((a, b) => a[1] - b[1]).map(([x]) => x);
}
