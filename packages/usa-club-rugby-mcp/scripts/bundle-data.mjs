// Copies the Locked Seasons' published files into this package's data/ directory, so the
// npm package carries them. A Locked Season is final, so it is the one part of the data
// that never needs downloading. Run after `bun run data` has built public/data:
//   node scripts/bundle-data.mjs [published-dir]   (default ../../public/data)
import { cp, mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(process.argv[2] ?? path.join(here, '../../../public/data'));
const target = path.join(here, '../data');

const seasons = (await readdir(path.join(source, 'seasons'))).filter((name) => name.endsWith('.json'));
if (seasons.length === 0) throw new Error(`No Locked Seasons in ${source}/seasons. Run \`bun run data\` first.`);

await rm(target, { recursive: true, force: true });
await mkdir(path.join(target, 'seasons'), { recursive: true });
for (const name of seasons) await cp(path.join(source, 'seasons', name), path.join(target, 'seasons', name));
await writeFile(
  path.join(target, 'manifest.json'),
  `${JSON.stringify({ seasons: seasons.filter((name) => !name.includes('.players.')).map((name) => name.replace('.json', '')).sort() }, null, 1)}\n`,
);
console.log(`Bundled ${seasons.length} files from ${source}`);
