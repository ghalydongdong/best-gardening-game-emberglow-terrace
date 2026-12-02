// Emberglow Terrace — the hand-in program for the make.fun gardening bounty.
// Node 22, standard library only. It gathers the playable game and its
// screenshots into the output directory and writes dossier.json, the summary
// the judge reads, using the vendored make.fun library.
//
// Run it locally to check the hand-in before submitting:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Serve the game itself with: node serve.ts  (http://localhost:8080)

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const rootDir = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps (from the kit's reference/gate.json): only
// text_max_bytes shapes the dossier's bytes; the rest refuse an entry the
// scorer would refuse — more than 4 screenshots or one over 256 KiB, more
// than 993 files in game/ or 48 MiB of game files in all, or a path under
// game/ over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyDir(src: string, dst: string): void {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const from = join(src, entry.name);
    const to = join(dst, entry.name);
    if (entry.isDirectory()) copyDir(from, to);
    else cpSync(from, to);
  }
}

// Gather the deliverables.
mkdirSync(outDir, { recursive: true });
copyDir(join(rootDir, 'game'), join(outDir, 'game'));
const shotsDir = join(outDir, 'screenshots');
mkdirSync(shotsDir, { recursive: true });
if (existsSync(join(rootDir, 'screenshots'))) {
  copyDir(join(rootDir, 'screenshots'), shotsDir);
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; list every one so a local run
  // shows all of them at once instead of one at a time.
  for (const line of findRefusals(outDir)) console.error(line);
  console.error(`dossier refused: ${err.message}`);
  process.exitCode = 1;
}

// ---- refusal scan: every rule the dossier would break, one line each ----

function findRefusals(dir: string): string[] {
  const bad: string[] = [];
  const shots = join(dir, 'screenshots');
  const game = join(dir, 'game');
  const shotNames = existsSync(shots) ? readdirSync(shots).filter((n) => !n.startsWith('.')) : [];
  if (shotNames.length > DOSSIER_MAX_IMAGES) {
    bad.push(`dossier cap: ${shotNames.length} screenshots, max ${DOSSIER_MAX_IMAGES}`);
  }
  for (const name of shotNames) {
    const size = lstatSync(join(shots, name)).size;
    if (size > caps.screenshots.max_bytes) {
      bad.push(`dossier cap: screenshots/${name} is ${size} bytes, max ${caps.screenshots.max_bytes}`);
    }
  }
  let files = 0;
  let bytes = 0;
  const walk = (d: string, rel: string): void => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, entry.name);
      const r = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        walk(p, r);
        continue;
      }
      files += 1;
      bytes += lstatSync(p).size;
      if (Buffer.byteLength(r, 'utf8') > GAME_PATH_MAX_BYTES) {
        bad.push(`dossier cap: game/${r} path is over ${GAME_PATH_MAX_BYTES} bytes`);
      }
    }
  };
  if (existsSync(game)) walk(game, '');
  if (files > caps.game_max_files) {
    bad.push(`dossier cap: game/ has ${files} files, max ${caps.game_max_files}`);
  }
  if (bytes > caps.game_max_bytes) {
    bad.push(`dossier cap: game/ is ${bytes} bytes, max ${caps.game_max_bytes}`);
  }
  return bad;
}
