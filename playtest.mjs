// Headless playtest: import the game's own world/physics modules in Node (they are
// DOM-free) and check the challenges are winnable and the simulation stays stable.
// Usage: node --input-type=module -e ... or node playtest.mjs (run from repo root).
import { STEP } from './game/src/config.js';
import { createWorld, setMode, spawnPart, runCargo, dropCannonBall, stepWorld, MODE_BRIDGE, MODE_KNOCK, MODE_FREE } from './game/src/world.js';
import { togglePin } from './game/src/parts.js';

function finite(state) {
  for (const p of state.engine.particles) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return false;
  }
  return true;
}

function maxSpeed(state) {
  let m = 0;
  for (const p of state.engine.particles) {
    m = Math.max(m, Math.hypot(p.x - p.px, p.y - p.py) / STEP);
  }
  return m;
}

// 1. Bridge Run, built exactly as the staged screenshot builds it.
{
  const s = createWorld(7);
  setMode(s, MODE_BRIDGE);
  const a = spawnPart(s, 'plank', 715, 664 - 1, 0.02);
  const c = spawnPart(s, 'plank', 865, 664 - 1, -0.02);
  togglePin(a, 635, 664 - 10);
  togglePin(a, 635, 664 + 8);
  togglePin(a, 790, 664 - 10);
  togglePin(a, 790, 664 + 8);
  togglePin(c, 945, 664 - 10);
  togglePin(c, 945, 664 + 8);
  togglePin(c, 790, 664 - 10);
  togglePin(c, 790, 664 + 8);
  for (let i = 0; i < 45; i += 1) stepWorld(s, STEP);
  const deckY = s.bodies.filter((b) => b.kind === 'plank').map((b) => b.particles.map((p) => p.y.toFixed(0)).join(','));
  console.log('bridge deck after settle (plank corner ys):', JSON.stringify(deckY));
  runCargo(s);
  let wonAt = -1;
  for (let i = 0; i < 900; i += 1) {
    stepWorld(s, STEP);
    if (s.won) { wonAt = i; break; }
    if (s.cargoState === 'lost') break;
  }
  console.log('bridge: won =', s.won, '| wonAt step', wonAt, '| cargoState', s.cargoState, '| score', s.score, '| finite', finite(s), '| maxSpeed', maxSpeed(s).toFixed(0));
}

// 2. Knockdown, five top drops as staged (the same drops the player test uses).
{
  const s = createWorld(7);
  setMode(s, MODE_KNOCK);
  for (const x of [980, 1040, 1100, 1160, 1210]) dropCannonBall(s, x, 80);
  for (let i = 0; i < 150; i += 1) stepWorld(s, STEP);
  console.log('knock-staged: won =', s.won, '| fallen', s.knockFallen, '| score', s.score);
  for (let i = 0; i < 450; i += 1) stepWorld(s, STEP);
  console.log('knock-staged@600: won =', s.won, '| fallen', s.knockFallen, '| score', s.score, '| finite', finite(s));
}

// 4. Knockdown the way a player plays it: five straight drops from above, no throws.
{
  const s = createWorld(7);
  setMode(s, MODE_KNOCK);
  for (const x of [980, 1040, 1100, 1160, 1210]) dropCannonBall(s, x, 80);
  for (let i = 0; i < 600; i += 1) stepWorld(s, STEP);
  console.log('knock-player: won =', s.won, '| fallen', s.knockFallen, '| balls left', s.ballsLeft);
}
{
  const s = createWorld(7);
  setMode(s, MODE_FREE);
  for (let i = 0; i < 300; i += 1) stepWorld(s, STEP);
  const { quake } = await import('./game/src/world.js');
  quake(s);
  for (let i = 0; i < 300; i += 1) stepWorld(s, STEP);
  console.log('free: finite =', finite(s), '| maxSpeed =', maxSpeed(s).toFixed(0), '| bodies =', s.bodies.length);
}
