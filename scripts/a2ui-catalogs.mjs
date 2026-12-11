#!/usr/bin/env node
/* After the docs build: each A2UI catalog document the site serves at its ID (#407) is there, and is the frozen copy
   of its released version, byte for byte. Run by the Pages workflow before it uploads the site, and by the e2e jobs
   after their docs build. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
/* [the path on the site (the ID's, under https://webispy.github.io/satin-glass/), the frozen copy] */
const CATALOGS = [['a2ui/catalogs/satin/v1/catalog.json', 'packages/a2ui/test/fixtures/satin/v1/catalog.json']];

const problems = [];
for (const [served, frozen] of CATALOGS) {
  const built = join(root, 'apps/docs/dist', served);
  if (!existsSync(built)) { problems.push(`${served}: not in apps/docs/dist (run pnpm build && pnpm --filter docs build)`); continue; }
  if (!readFileSync(built).equals(readFileSync(join(root, frozen)))) problems.push(`${served}: differs from ${frozen}`);
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`a2ui catalogs: ${CATALOGS.length} served at their IDs, each the frozen copy byte for byte`);
