/* Agent-supplied regular expressions (v0.9.1 `validationRegexp`, and the basic catalog's `regex` function in both
   versions) run synchronously on the page. A browser's regex engine backtracks, so a pattern that is valid can still
   take exponential (or high polynomial) time. web_core's static check lets some of those through, so this package
   accepts only a subset whose work is bounded:
   - no backreferences, no lookaround;
   - a quantified group may not itself hold a quantifier or an alternation (no nested or ambiguous repetition);
   - a quantifier's bounds are at most 1,000;
   - the bounded quantifiers (`?`, `{m,n}`) and the alternations (as many ways as branches, in a group or in the
     whole pattern) multiply to at most 256 ways;
   - all of these choices are costed together, since any of them may trade characters with any other
     (`a*a*a{0,255}b`) and the engine tries them again from each starting position: their ways multiplied (an
     unbounded quantifier, `*`, `+` or `{m,}`, counting as one way for each character of text), times the steps each
     try may take (one for each choice, and the repeats a quantifier must make beyond the first: 15 for `a{16}`), come
     to at most twice 256². Two unbounded quantifiers alone fit, as in `^[^@\s]+@[^@\s]+$`, but not with any other
     choice or required repeat; one unbounded quantifier leaves room for bounded ones;
   - a pattern not anchored with `^` (in each of its top-level alternatives) may match from any of the text's
     positions, and the engine tries it again from each: that cost, times 256 (the longest text it runs on), comes to
     at most 2²¹: `[^@\s]+@[^@\s]+` is refused, `^[^@\s]+@[^@\s]+$` and `https?://\S+` are not;
   - the pattern is at most 200 characters, and it is run on text of at most 256 characters (longer text fails).
   The cost is an estimate, not a count of the engine's steps (a repeated group's body, say, counts as one atom): its
   ceilings were set by measurement. Of 58,669 random patterns built from ambiguous pieces (`a?`, `a*`, `a{0,16}`,
   `(?:a|a)`, `.`, classes), the slowest of those accepted took under 5 ms on hostile text of 256 characters in V8 (an
   M1, 2026-12-22); without the starting positions counted, 114 ms. Refusing too much is the safe side. */
export const MAX_PATTERN = 200;
export const MAX_TEXT = 256;

/* whether every top-level alternative starts with `^`, so a match can start only at the text's start (a `^` inside
   a group, or after anything else, is not counted: more is refused, never less) */
function anchoredAtStart(source: string): boolean {
  let depth = 0, start = true;
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (start && c !== '^') return false;
    start = false;
    if (c === '\\') { i++; continue; }
    if (c === '[') { for (i++; i < source.length && source[i] !== ']'; i++) if (source[i] === '\\') i++; continue; }
    if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === '|' && depth === 0) start = true;
  }
  return !start;
}

export function safePattern(source: string): RegExp | null {
  if (typeof source !== 'string' || source.length > MAX_PATTERN) return null;
  if (/\\[1-9]|\\k<|\(\?<?[=!]/.test(source)) return null;
  type Group = { quantified: boolean; alternation: boolean; branches: number };
  const groups: Group[] = [];
  let product = 1, ways = 1, steps = 0, branches = 1, lastWasGroup: Group | null = null, atom = false;
  /* a choice of n ways (Infinity: unbounded), and the repeats it must make beyond the first */
  const charge = (n: number, repeats: number) => {
    if (n !== Infinity) product *= n;
    if (n > 1) { ways *= Math.min(n, MAX_TEXT); steps++; }
    steps += repeats;
    return product <= 256 && ways * steps <= 2 * MAX_TEXT ** 2;
  };
  const quantify = (min: number, max: number) => {
    if (!atom) return false;
    if (lastWasGroup && (lastWasGroup.quantified || lastWasGroup.alternation)) return false;
    if (groups.length) groups[groups.length - 1].quantified = true;
    atom = false; lastWasGroup = null;
    return charge(max === Infinity ? Infinity : max - min + 1, Math.max(min - 1, 0));
  };
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '\\') { i++; atom = true; lastWasGroup = null; continue; }
    if (c === '[') {
      /* a character class, to its first unescaped closing bracket: the pattern runs without the u flag, where `[]`
         (no character) and `[^]` (any character) end at once, as everywhere else */
      let j = i + 1;
      for (; j < source.length && source[j] !== ']'; j++) if (source[j] === '\\') j++;
      if (j >= source.length) return null;
      i = j; atom = true; lastWasGroup = null; continue;
    }
    if (c === '(') { if (source[i + 1] === '?') { if (source[i + 2] !== ':') return null; i += 2; } groups.push({ quantified: false, alternation: false, branches: 1 }); atom = false; continue; }
    if (c === ')') { const g = groups.pop(); if (!g) return null; if (g.branches > 1 && !charge(g.branches, 0)) return null; if (groups.length && (g.quantified || g.alternation)) { groups[groups.length - 1].quantified ||= g.quantified; groups[groups.length - 1].alternation ||= g.alternation; } lastWasGroup = g; atom = true; continue; }
    if (c === '|') { if (groups.length) { groups[groups.length - 1].alternation = true; groups[groups.length - 1].branches++; } else branches++; atom = false; lastWasGroup = null; continue; }
    if (c === '*' || c === '+' || c === '?') {
      if (!quantify(c === '+' ? 1 : 0, c === '?' ? 1 : Infinity)) return null;
      if (source[i + 1] === '?') i++;   // a lazy quantifier
      continue;
    }
    if (c === '{') {
      const m = /^\{(\d+)(,(\d*))?\}/.exec(source.slice(i));
      if (m) {
        const min = Number(m[1]), max = m[2] === undefined ? min : m[3] === '' ? Infinity : Number(m[3]);
        if (min > 1000 || (max !== Infinity && (max < min || max > 1000))) return null;
        if (!quantify(min, max)) return null;
        i += m[0].length - 1;
        if (source[i + 1] === '?') i++;
        continue;
      }
    }
    if (c === '^' || c === '$') { atom = false; lastWasGroup = null; continue; }
    atom = true; lastWasGroup = null;
  }
  if (groups.length) return null;
  /* the whole pattern's alternatives, costed as a group's */
  if (branches > 1 && !charge(branches, 0)) return null;
  /* tried again from each starting position unless anchored */
  if (!anchoredAtStart(source) && ways * Math.max(steps, 1) * MAX_TEXT > 2 ** 21) return null;
  try { return new RegExp(source); } catch { return null; }
}

/** whether `text` matches; text longer than MAX_TEXT does not */
export const matches = (re: RegExp, text: string) => text.length <= MAX_TEXT && re.test(text);
