/* Every component reads its words through useMessages (messages.ts), so a theme's `messages` reach it (#460 M3).
   The built-in tables (words.ts, messagesFor) are read directly only by the code that builds the words in effect
   and by the plain functions, which take a locale and messages as arguments */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';

const DIR = join(dirname(fileURLToPath(import.meta.url)), '../src');
const ALLOWED = new Set(['words.ts', 'messages.ts', 'foundation.tsx', 'utils.ts', 'weekday-words.ts']);

describe('words come through the theme', () => {
  it('no component reads the built-in tables directly', () => {
    const offenders = readdirSync(DIR).filter((f) => /\.tsx?$/.test(f) && !ALLOWED.has(f))
      .filter((f) => /\bmessagesFor\b/.test(readFileSync(join(DIR, f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')));
    expect(offenders).toEqual([]);
  });
});
