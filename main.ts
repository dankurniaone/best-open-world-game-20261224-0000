// Saltmere Vale, handed in. The game is the game/ folder beside this file: plain
// static pages and ES modules a desktop browser opens offline, no build step and
// no network. This program copies game/ and screenshots/ to the output folder and
// writes dossier.json there with the vendored make.fun library, which is the
// summary the judge reads.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader, point MAKEFUN_OUTPUT_DIR somewhere writable:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's caps, so a local run refuses exactly what the grader would refuse:
// at most four screenshots of 256 KiB each, a bounded game tree, bounded text.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Saltmere Vale: game, screenshots and dossier.json written to ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Saltmere Vale: dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
