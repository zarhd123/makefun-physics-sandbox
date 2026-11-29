// Tumbleworks — the make.fun entry program (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop
// browser loads offline (game/index.html and its ES modules, hand-drawn 2D
// canvas art, synthesized WebAudio, no library and no network request). This
// program hands it in: it copies game/ and screenshots/ from beside this file
// to /output and writes /output/dossier.json, the summary the judge reads,
// with the vendored make.fun library (vendor/makefun-game.ts, copied from the
// kit unchanged).
//
// The game: Tumbleworks, a 2D physics sandbox with its own verlet engine — build
// with wood blocks, planks, steel balls, motorised wheels, springs and ropes, drag
// parts to throw them, shake the world with a quake. Free Play is open sand;
// Bridge Run challenges the player to bridge a pit so a cargo ball reaches the
// GOAL; Knockdown gives five cannon balls to topple a block tower off its platform.
// Toolbar, mode tabs, score and goal HUD, title and win screens with restart.
//
// Serve it locally with `node serve.ts`, then open http://localhost:8080.
// Screenshots: `node capture.mjs` serves game/ and captures the four staged
// scenes in shots.json with a headless browser (real renders of this code).
//
// Before it writes the dossier, this program validates the shot manifest:
// every scene in shots.json must have its screenshot on disk, 3 to 4 shots
// in all, each at most 256 KiB, its long side at most 1280 px and its short
// side at least 480 px — the same caps the scorer checks, so a bad capture
// fails loudly here instead of silently handing in an invalid entry.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const MAX_SHOT_BYTES = 262144;
const MAX_LONG_SIDE = 1280;
const MIN_SHORT_SIDE = 480;

// Read an image's pixel size from its header, no decoder needed: PNG keeps
// width and height in the IHDR chunk, JPEG in the first SOF marker.
function imageSize(buf, name) {
  if (buf.length > 24 && buf[0] === 0x89 && buf[1] === 0x50) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let off = 2;
    while (off + 9 < buf.length) {
      if (buf[off] !== 0xff) throw new Error(`${name}: bad JPEG marker at ${off}`);
      const marker = buf[off + 1];
      const len = buf.readUInt16BE(off + 2);
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { width: buf.readUInt16BE(off + 7), height: buf.readUInt16BE(off + 5) };
      }
      off += 2 + len;
    }
    throw new Error(`${name}: no JPEG frame found`);
  }
  throw new Error(`${name}: not a PNG or JPEG`);
}

function validateShots() {
  const manifestPath = join(here, 'shots.json');
  if (!existsSync(manifestPath)) throw new Error('shots.json is missing');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (!Array.isArray(manifest) || manifest.length < 3 || manifest.length > 4) {
    throw new Error(`shots.json must list 3 or 4 scenes, found ${manifest.length}`);
  }
  const dir = join(here, 'screenshots');
  const onDisk = new Set(readdirSync(dir).filter((n) => !n.startsWith('.')));
  for (const shot of manifest) {
    if (!onDisk.has(shot.name)) throw new Error(`shot ${shot.name} is listed in shots.json but missing from screenshots/`);
    const file = join(dir, shot.name);
    const size = statSync(file).size;
    if (size > MAX_SHOT_BYTES) throw new Error(`shot ${shot.name} is ${size} bytes, over the 256 KiB cap`);
    const { width, height } = imageSize(readFileSync(file), shot.name);
    const longSide = Math.max(width, height);
    const shortSide = Math.min(width, height);
    if (longSide > MAX_LONG_SIDE) throw new Error(`shot ${shot.name} is ${width}x${height}, long side over 1280`);
    if (shortSide < MIN_SHORT_SIDE) throw new Error(`shot ${shot.name} is ${width}x${height}, short side under 480`);
  }
  const extra = [...onDisk].filter((n) => !manifest.some((s) => s.name === n));
  if (extra.length > 0) throw new Error(`screenshots/ holds files not in shots.json: ${extra.join(', ')}`);
}

validateShots();

// The entry's own papers: an OSI-approved LICENSE and the owner's wallet must be
// committed beside the game, or the submission is refused upstream — fail here,
// loudly, instead of after the upload.
for (const required of ['LICENSE', '.makefun/owner.json']) {
  if (!existsSync(join(here, required))) throw new Error(`${required} is missing from the repository root`);
}
const owner = JSON.parse(readFileSync(join(here, '.makefun/owner.json'), 'utf8'));
if (typeof owner.wallet !== 'string' || owner.wallet.length < 32) {
  throw new Error('.makefun/owner.json holds no wallet address');
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// The scorer's own caps for this competition: only text_max_bytes shapes the
// bytes; the others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of
// game files, in all, or a path under game/ over 1000 bytes).
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(out, 'dossier.json'), dossier);

// A short report on what was handed in, so a local run shows the entry's shape.
const gameFiles = [];
(function walk(dir, rel) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    const target = rel === '' ? name : `${rel}/${name}`;
    if (statSync(path).isDirectory()) walk(path, target);
    else gameFiles.push({ path: target, bytes: statSync(path).size });
  }
})(join(out, 'game'), '');
const shotRows = readdirSync(join(out, 'screenshots'))
  .filter((n) => !n.startsWith('.'))
  .sort()
  .map((n) => `${n} (${(statSync(join(out, 'screenshots', n)).size / 1024).toFixed(1)} KiB)`);
console.log(
  [
    'Tumbleworks entry written:',
    `  game/: ${gameFiles.length} files, ${(gameFiles.reduce((s, f) => s + f.bytes, 0) / 1024).toFixed(1)} KiB`,
    `  screenshots/: ${shotRows.join(', ')}`,
    `  dossier.json: ${(Buffer.byteLength(dossier) / 1024).toFixed(1)} KiB`,
    `  owner wallet: ${owner.wallet}`,
  ].join('\n'),
);
