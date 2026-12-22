/* What a value of the stylesheets is by default and in high contrast (foundation.css): `var(--_hc, A)var(--_std, B)` is A
   by default and B in high contrast; `var(--_off-…, C)` (set on a button or chip that is not available) is C otherwise. */
export function resolve(value: string | undefined, hc: boolean): string | undefined {
  if (value === undefined) return undefined;
  let s = value;
  for (;;) {
    const m = /var\(--_(hc|std|off-[\w-]+),\s*/.exec(s);
    if (!m) return s.trim();
    let depth = 1, j = m.index + m[0].length;
    for (; j < s.length && depth; j++) { if (s[j] === '(') depth++; else if (s[j] === ')') depth--; }
    const inner = s.slice(m.index + m[0].length, j - 1), keep = m[1] === 'hc' ? !hc : m[1] === 'std' ? hc : true;
    s = s.slice(0, m.index) + (keep ? inner : '') + s.slice(j);
  }
}
