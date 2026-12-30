/* DataTable's selection: which rows are chosen, and what a row's checkbox and the header's do. */
import { useMemo, useRef } from 'react';
import { useControllable, type UseList } from './utils';
import { isGroup, type Group } from './table-tree';

/** `keys` are the lines' in `sorted`, headings included; `rowKeys` the rows' alone, all there is to choose from. The
    range anchor is a row's key, so sorting or filtering cannot move it to another row. */
export function useTableSelection<T>({ selected, defaultSelected, onSelectedChange, sorted, keys, rowKeys }: {
  selected: readonly string[] | undefined; defaultSelected: readonly string[]; onSelectedChange: ((keys: string[]) => void) | undefined;
  sorted: readonly (T | Group<T>)[]; keys: readonly string[]; rowKeys: readonly string[];
}) {
  const [sel, setSel] = (useControllable as UseList)<string>(selected, defaultSelected, onSelectedChange);
  const selSet = useMemo(() => new Set(sel), [sel]);
  const anchor = useRef<string | null>(null);
  const allOn = rowKeys.length > 0 && rowKeys.every((k) => selSet.has(k));
  const someOn = !allOn && rowKeys.some((k) => selSet.has(k));
  const toggleRow = (i: number, range: boolean) => {
    const k = keys[i], at = anchor.current === null ? -1 : keys.indexOf(anchor.current);
    if (range && at >= 0) {
      const [a, b] = [Math.min(at, i), Math.max(at, i)];
      const on = !selSet.has(k) || selSet.has(anchor.current!);
      const next = new Set(sel);
      for (let j = a; j <= b; j++) if (!isGroup(sorted[j])) on ? next.add(keys[j]) : next.delete(keys[j]);
      setSel([...next]);
    } else setSel(selSet.has(k) ? sel.filter((x) => x !== k) : [...sel, k]);
    anchor.current = k;
  };
  /* a Set: a search of every key per selected key took seconds on large selections */
  const toggleAll = () => { if (!allOn) return setSel([...new Set([...sel, ...rowKeys])]); const off = new Set(rowKeys); setSel(sel.filter((k) => !off.has(k))); };
  return { sel, setSel, selSet, allOn, someOn, toggleRow, toggleAll };
}
