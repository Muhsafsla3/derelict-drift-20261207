// Derelict Drift — the hand-in program (Node 22, standard library only).
// It copies this repository's game/ and screenshots/ to /output and writes
// /output/dossier.json with the vendored make.fun library, exactly as the
// kit's starter does. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for
// /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Rules the grader holds it to: write output only under the output directory
// (or a temp directory outside the repo), never delete the output directory
// itself — only the files inside it when a clean run is needed — and treat
// every write as best-effort so a read-only repo mount cannot fail the run.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Best-effort output: clear the previous run's files, never the directory.
function clearDir(dir: string): void {
  try {
    for (const entry of readdirSync(dir)) {
      rmSync(join(dir, entry), { recursive: true, force: true });
    }
  } catch {
    // A missing or read-only directory is reported by the writes below.
  }
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isPngOrJpeg(path: string): boolean {
  try {
    const head = readFileSync(path).subarray(0, 8);
    return (
      (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) ||
      (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)
    );
  } catch {
    return false;
  }
}

/** Every cap the entry would break, one line each, before buildDossier stops. */
function localRefusals(): string[] {
  const found: string[] = [];
  const gameDir = join(here, 'game');
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(join(gameDir, 'index.html'))) found.push('dossier: game/index.html is missing');
  let entries = 0;
  let bytes = 0;
  const walk = (dir: string, rel: string): void => {
    let list;
    try {
      list = readdirSync(dir, { withFileTypes: true });
    } catch {
      found.push(`dossier: game/${rel} cannot be read`);
      return;
    }
    for (const e of list) {
      const p = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      if (Buffer.byteLength(p) > 1000) found.push(`dossier cap: game/${p} path over 1000 bytes`);
      if (e.isDirectory()) walk(join(dir, e.name), p);
      else if (e.isFile()) bytes += lstatSync(join(dir, e.name)).size;
      else found.push(`dossier: game/${p} is not a plain file`);
    }
  };
  if (existsSync(gameDir)) walk(gameDir, '');
  if (entries > 993) found.push(`dossier cap: game/ has ${entries} entries (max 993)`);
  if (bytes > 50331648) found.push(`dossier cap: game/ is ${bytes} bytes (max 50331648)`);
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > 4) found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (lstatSync(path).size > 262144) found.push(`dossier cap: screenshots/${name} over 256 KiB`);
      if (!isPngOrJpeg(path)) found.push(`dossier: screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  return found;
}

try {
  mkdirSync(out, { recursive: true });
  clearDir(out);
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`derelict-drift: wrote ${out}/dossier.json`);
} catch (err) {
  if (err instanceof DossierError) {
    const found = localRefusals();
    console.error('main.ts: no dossier.json written: buildDossier refuses this entry:');
    for (const line of found) console.error(`  ${line}`);
    console.error(`(buildDossier stopped at: ${err.message})`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
