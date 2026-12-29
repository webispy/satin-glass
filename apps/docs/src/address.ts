/* A hash read as the parts of an address: `#/buttons/icon-buttons` is ['buttons', 'icon-buttons'], none is [], and
   null is one that cannot be read (a stray %, an empty part). Each part decoded, its case kept; the slash after the #
   may be missing, as the old router took it, and one at the end says nothing. */
export function partsOf(hash: string): string[] | null {
  const path = hash.replace(/^#\/?/, '').replace(/\/$/, '');
  if (!path) return [];
  try {
    const all = path.split('/').map(decodeURIComponent);
    return all.includes('') ? null : all;
  } catch { return null; }
}
