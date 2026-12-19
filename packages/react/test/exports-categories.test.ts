/// <reference types="node" />
/* R-206: every name the root exports is also exported from one of the category entry points
   (@satin-glass/react/controls, …), so a type can be imported from the entry its component comes from, and the
   reference, which reads the category entries, has an entry for it. Read from the reviewed list, which exports.test.ts
   holds to the code */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const list = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'exports.json'), 'utf8')) as Record<string, { values: string[]; types: string[] }>;

describe('the category entry points', () => {
  it('together export every name the root does', () => {
    const inEntries = new Set(Object.entries(list).filter(([k]) => k !== '.').flatMap(([, v]) => [...v.values, ...v.types]));
    const root = [...list['.'].values, ...list['.'].types];
    expect(root.filter((n) => !inEntries.has(n))).toEqual([]);
  });
  it('the controls entry has the prop types of its components', () => {
    for (const t of ['SpinnerProps', 'BadgeProps', 'BadgeAnchorProps', 'ProgressProps']) expect(list['./controls'].types).toContain(t);
  });
});
